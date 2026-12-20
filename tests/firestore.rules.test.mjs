import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  initializeTestEnvironment,
  assertFails,
  assertSucceeds,
} from "@firebase/rules-unit-testing";
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  query,
  setDoc,
  updateDoc,
  where,
} from "firebase/firestore";

const dirname = path.dirname(fileURLToPath(import.meta.url));
const rules = fs.readFileSync(path.join(dirname, "..", "firestore.rules"), "utf8");
const env = await initializeTestEnvironment({
  projectId: "rules-test",
  firestore: { rules, host: "127.0.0.1", port: 8080 },
});

await env.withSecurityRulesDisabled(async (context) => {
  const db = context.firestore();
  await setDoc(doc(db, "config/public"), { siteName: "Demo" });
  await setDoc(doc(db, "config/family"), { welcomeMessage: "Private" });
  await setDoc(doc(db, "registry_items/gift"), { title: "Carrier", status: "available" });
  await setDoc(doc(db, "registry_items/secret"), { title: "Unlisted", status: "hidden" });
  await setDoc(doc(db, "gift_reservations/res"), { giverEmail: "private@example.com" });
  await setDoc(doc(db, "rsvps/rsvp"), { email: "private@example.com" });
  await setDoc(doc(db, "private/address"), { lines: ["Private"] });
  await setDoc(doc(db, "milestones/one"), { title: "Private milestone" });
  await setDoc(doc(db, "rate_limits/one"), { count: 3 });
});

const anon = env.unauthenticatedContext().firestore();
const guest = env.authenticatedContext("guest", { guest: true }).firestore();
const admin = env.authenticatedContext("admin", { admin: true }).firestore();

await assertSucceeds(getDoc(doc(anon, "config/public")));
await assertSucceeds(getDoc(doc(anon, "registry_items/gift")));
await assertFails(updateDoc(doc(anon, "registry_items/gift"), { status: "purchased" }));
const visibleGifts = (db) =>
  query(
    collection(db, "registry_items"),
    where("status", "in", ["available", "reserved", "purchased"]),
  );
await assertSucceeds(getDocs(visibleGifts(anon)));
await assertFails(getDocs(collection(anon, "registry_items")));
await assertFails(getDoc(doc(anon, "registry_items/secret")));
await assertFails(getDoc(doc(guest, "registry_items/secret")));
await assertSucceeds(getDoc(doc(admin, "registry_items/secret")));
await assertSucceeds(getDocs(collection(admin, "registry_items")));
await assertFails(addDoc(collection(anon, "gift_reservations"), { giverEmail: "x@example.com" }));
await assertFails(getDoc(doc(anon, "gift_reservations/res")));
await assertFails(getDocs(collection(anon, "gift_reservations")));
await assertFails(getDoc(doc(anon, "rsvps/rsvp")));
await assertFails(getDoc(doc(anon, "config/family")));
await assertFails(getDoc(doc(guest, "gift_reservations/res")));
await assertFails(getDoc(doc(guest, "private/address")));
await assertSucceeds(getDoc(doc(guest, "config/family")));
await assertSucceeds(getDoc(doc(guest, "milestones/one")));
await assertFails(deleteDoc(doc(guest, "milestones/one")));
await assertSucceeds(getDoc(doc(admin, "gift_reservations/res")));
await assertSucceeds(getDoc(doc(admin, "rsvps/rsvp")));
await assertSucceeds(updateDoc(doc(admin, "registry_items/gift"), { status: "hidden" }));
await assertFails(getDoc(doc(admin, "rate_limits/one")));

await env.cleanup();
console.log("Firestore security rules passed.");
