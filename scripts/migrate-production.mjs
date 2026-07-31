import crypto from "node:crypto";
import { applicationDefault, initializeApp } from "firebase-admin/app";
import { FieldValue, getFirestore } from "firebase-admin/firestore";

const apply = process.argv.includes("--apply");
const projectId = process.env.FIREBASE_PROJECT_ID;
if (!projectId) throw new Error("Set FIREBASE_PROJECT_ID before running the migration.");
initializeApp({ credential: applicationDefault(), projectId });
const db = getFirestore();
const [items, reservations, oldFavors] = await Promise.all([
  db.collection("registry_items").get(),
  db.collection("gift_reservations").get(),
  db.collection("favor_claims").get(),
]);

const counts = new Map();
for (const reservation of reservations.docs) {
  const data = reservation.data();
  const current = counts.get(data.itemId) || { reserved: 0, purchased: 0 };
  if (data.status === "reserved") current.reserved += Number(data.quantity || 1);
  if (data.status === "purchased") current.purchased += Number(data.quantity || 1);
  counts.set(data.itemId, current);
}

const operations = [];
for (const item of items.docs) {
  const count = counts.get(item.id) || {
    reserved: 0,
    purchased: Number(item.data().quantityPurchased || 0),
  };
  operations.push({
    type: "item",
    id: item.id,
    patch: { quantityReserved: count.reserved, quantityPurchased: count.purchased },
  });
}
for (const reservation of reservations.docs) {
  const token = reservation.data().reservationToken;
  if (token)
    operations.push({
      type: "reservation",
      id: reservation.id,
      patch: {
        tokenHash: crypto.createHash("sha256").update(`reservation:${token}`).digest("hex"),
        reservationToken: FieldValue.delete(),
      },
    });
}
for (const favor of oldFavors.docs) {
  const data = favor.data();
  if (data.title)
    operations.push({
      type: "favor",
      id: favor.id,
      patch: {
        title: data.title,
        description: data.description || "",
        status: data.status || "open",
        sortOrder: data.sortOrder || 0,
      },
    });
}

console.log(
  `${apply ? "Applying" : "Dry run:"} ${operations.length} migration operations in project ${projectId}.`,
);
if (!apply) {
  console.log("Review the count, take a managed Firestore export, then rerun with --apply.");
  process.exit(0);
}
for (let offset = 0; offset < operations.length; offset += 400) {
  const batch = db.batch();
  for (const operation of operations.slice(offset, offset + 400)) {
    const collection =
      operation.type === "item"
        ? "registry_items"
        : operation.type === "reservation"
          ? "gift_reservations"
          : "favors";
    batch.set(
      db.collection(collection).doc(operation.id),
      { ...operation.patch, updatedAt: FieldValue.serverTimestamp() },
      { merge: true },
    );
  }
  await batch.commit();
}
console.log("Migration applied. Verify counts and token flows before tightening rules.");
