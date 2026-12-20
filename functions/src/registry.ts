import crypto from "node:crypto";
import { FieldValue, Timestamp, type DocumentReference } from "firebase-admin/firestore";
import { HttpsError, onCall, type CallableRequest } from "firebase-functions/v2/https";
import {
  db,
  email,
  hashToken,
  integer,
  rateLimit,
  requireAdmin,
  requireGuest,
  text,
} from "./shared";
import { statusFor } from "./pure";

export { statusFor };

type GiftRequest = {
  itemId?: unknown;
  name?: unknown;
  email?: unknown;
  message?: unknown;
  quantity?: unknown;
};

async function claimGift(request: CallableRequest<GiftRequest>, purchased: boolean) {
  await rateLimit(request, purchased ? "purchase" : "reserve", 20, 15 * 60_000);
  const itemId = text(request.data.itemId, "Gift", 120, true);
  const giverName = text(request.data.name, "Name", 80, true);
  const giverEmail = email(request.data.email);
  const message = text(request.data.message, "Message", 500);
  const quantity = integer(request.data.quantity ?? 1, "Quantity", 1, 10);
  const itemRef = db.collection("registry_items").doc(itemId);
  const reservationRef = db.collection("gift_reservations").doc();
  const token = crypto.randomBytes(32).toString("base64url");
  const reservedUntil = Timestamp.fromMillis(Date.now() + 7 * 864e5);

  await db.runTransaction(async (transaction) => {
    const itemSnapshot = await transaction.get(itemRef);
    const item = itemSnapshot.data();
    // Hidden gifts are unlisted, and their IDs are still public: refuse them here.
    if (!item || item.status === "hidden") throw new HttpsError("not-found", "Gift not found.");
    const wanted = Number(item.quantityWanted ?? 1);
    const reserved = Number(item.quantityReserved ?? 0);
    const alreadyPurchased = Number(item.quantityPurchased ?? 0);
    if (wanted - reserved - alreadyPurchased < quantity) {
      throw new HttpsError("failed-precondition", "That gift was just claimed.");
    }
    const nextReserved = reserved + (purchased ? 0 : quantity);
    const nextPurchased = alreadyPurchased + (purchased ? quantity : 0);
    transaction.update(itemRef, {
      quantityReserved: nextReserved,
      quantityPurchased: nextPurchased,
      status: statusFor(wanted, nextReserved, nextPurchased),
      updatedAt: FieldValue.serverTimestamp(),
    });
    transaction.set(reservationRef, {
      itemId,
      giverName,
      giverEmail,
      message,
      quantity,
      status: purchased ? "purchased" : "reserved",
      tokenHash: hashToken(token),
      reservedUntil: purchased ? null : reservedUntil,
      purchasedAt: purchased ? FieldValue.serverTimestamp() : null,
      createdAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp(),
    });
  });

  return { token, reservedUntil: purchased ? undefined : reservedUntil.toDate().toISOString() };
}

export const reserveGift = onCall((request) => claimGift(request, false));
export const purchaseGiftDirectly = onCall((request) => claimGift(request, true));

async function manageReservation(
  request: CallableRequest<{ token?: unknown }>,
  purchase: boolean,
): Promise<void> {
  await rateLimit(request, purchase ? "manage-purchase" : "manage-release", 30, 15 * 60_000);
  const token = text(request.data.token, "Token", 200, true);
  const snapshot = await db
    .collection("gift_reservations")
    .where("tokenHash", "==", hashToken(token))
    .limit(1)
    .get();
  if (snapshot.empty)
    throw new HttpsError("not-found", "That management link is no longer active.");
  await settleReservation(snapshot.docs[0].ref, purchase);
}

/**
 * Moves a reserved gift to purchased or cancelled and returns its quantity
 * to the gift in the same transaction, so counts never drift. The management
 * token hash is removed because the link has done its job.
 */
async function settleReservation(
  reservationRef: DocumentReference,
  purchase: boolean,
): Promise<void> {
  await db.runTransaction(async (transaction) => {
    const reservationSnapshot = await transaction.get(reservationRef);
    const reservation = reservationSnapshot.data();
    if (!reservation || reservation.status !== "reserved") {
      throw new HttpsError("failed-precondition", "That reservation has already been handled.");
    }
    const itemRef = db.collection("registry_items").doc(String(reservation.itemId));
    const itemSnapshot = await transaction.get(itemRef);
    if (itemSnapshot.exists) {
      const item = itemSnapshot.data()!;
      const quantity = Number(reservation.quantity ?? 1);
      const wanted = Number(item.quantityWanted ?? 1);
      const reserved = Math.max(0, Number(item.quantityReserved ?? 0) - quantity);
      const purchased = Number(item.quantityPurchased ?? 0) + (purchase ? quantity : 0);
      transaction.update(itemRef, {
        quantityReserved: reserved,
        quantityPurchased: purchased,
        status: item.status === "hidden" ? "hidden" : statusFor(wanted, reserved, purchased),
        updatedAt: FieldValue.serverTimestamp(),
      });
    }
    // A deleted gift should not strand its reservation in "reserved" forever.
    transaction.update(reservationRef, {
      status: purchase ? "purchased" : "cancelled",
      purchasedAt: purchase ? FieldValue.serverTimestamp() : null,
      tokenHash: FieldValue.delete(),
      updatedAt: FieldValue.serverTimestamp(),
    });
  });
}

/** The parents' "mark bought" and "release" buttons in the admin dashboard. */
export const adminSettleReservation = onCall(async (request) => {
  requireAdmin(request);
  const reservationId = text(request.data.reservationId, "Reservation", 120, true);
  const outcome = request.data.outcome;
  if (outcome !== "purchased" && outcome !== "cancelled")
    throw new HttpsError("invalid-argument", "Choose purchased or cancelled.");
  await settleReservation(
    db.collection("gift_reservations").doc(reservationId),
    outcome === "purchased",
  );
});

export const adminSetFavorStatus = onCall(async (request) => {
  requireAdmin(request);
  const favorId = text(request.data.favorId, "Favor", 120, true);
  const status = request.data.status;
  if (status !== "open" && status !== "completed")
    throw new HttpsError("invalid-argument", "Choose open or completed.");
  // The claim the admin was looking at. Any other active claim is one they
  // never saw (a guest claimed after a first reopen), so it must not be touched.
  const seenClaimId =
    request.data.claimId == null ? null : text(request.data.claimId, "Claim", 120, true);
  const favorRef = db.collection("favors").doc(favorId);
  const claims = db
    .collection("favor_claims")
    .where("favorId", "==", favorId)
    .where("status", "==", "claimed");
  // One transaction with claimFavor's: both touch the favor doc, so a guest
  // claim can't slip in between reading the claims and reopening the favor.
  await db.runTransaction(async (transaction) => {
    const favor = await transaction.get(favorRef);
    if (!favor.exists) throw new HttpsError("not-found", "That favor no longer exists.");
    const open = await transaction.get(claims);
    if (open.docs.some((claim) => claim.id !== seenClaimId)) {
      throw new HttpsError(
        "failed-precondition",
        "A guest just claimed this favor. Check the new claim before changing it.",
      );
    }
    // A repeated click after the first one landed changes nothing.
    if (favor.data()?.status === status && open.empty) return;
    transaction.update(favorRef, { status, updatedAt: FieldValue.serverTimestamp() });
    open.docs.forEach((claim) =>
      transaction.update(claim.ref, {
        status: status === "open" ? "cancelled" : "completed",
        updatedAt: FieldValue.serverTimestamp(),
      }),
    );
  });
});

export const markReservationPurchased = onCall((request) => manageReservation(request, true));
export const releaseReservation = onCall((request) => manageReservation(request, false));

export const claimFavor = onCall(async (request) => {
  await rateLimit(request, "favor", 12, 15 * 60_000);
  const favorId = text(request.data.favorId, "Favor", 120, true);
  const giverName = text(request.data.name, "Name", 80, true);
  const giverEmail = email(request.data.email);
  const note = text(request.data.message, "Message", 500);
  const favorRef = db.collection("favors").doc(favorId);
  const claimRef = db.collection("favor_claims").doc();
  await db.runTransaction(async (transaction) => {
    const snapshot = await transaction.get(favorRef);
    if (!snapshot.exists || snapshot.data()?.status !== "open") {
      throw new HttpsError("failed-precondition", "That favor has already been claimed.");
    }
    transaction.update(favorRef, { status: "claimed", updatedAt: FieldValue.serverTimestamp() });
    transaction.set(claimRef, {
      favorId,
      giverName,
      giverEmail,
      note,
      status: "claimed",
      createdAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp(),
    });
  });
});

export const submitRsvp = onCall(async (request) => {
  requireGuest(request);
  await rateLimit(request, "rsvp", 10, 30 * 60_000);
  const attending = request.data.attending;
  if (typeof attending !== "boolean")
    throw new HttpsError("invalid-argument", "Choose whether you can attend.");
  await db.collection("rsvps").add({
    name: text(request.data.name, "Name", 80, true),
    email: email(request.data.email, true),
    phone: text(request.data.phone, "Phone", 40),
    attending,
    guestCount: attending ? integer(request.data.guestCount ?? 0, "Guest count", 0, 6) : 0,
    dietary: text(request.data.dietary, "Dietary note", 300),
    note: text(request.data.note, "Note", 500),
    createdAt: FieldValue.serverTimestamp(),
  });
});

export const addGuestbookNote = onCall(async (request) => {
  requireGuest(request);
  await rateLimit(request, "guestbook", 8, 30 * 60_000);
  await db.collection("notes").add({
    name: text(request.data.name, "Name", 80, true),
    body: text(request.data.body, "Note", 500, true),
    createdAt: FieldValue.serverTimestamp(),
  });
});

export const recordAddressView = onCall(async (request) => {
  requireGuest(request);
  await rateLimit(request, "address", 12, 30 * 60_000);
  const giverName = text(request.data.name, "Name", 80, true);
  const giverEmail = email(request.data.email);
  const addressSnapshot = await db.collection("private").doc("address").get();
  if (!addressSnapshot.exists)
    throw new HttpsError("not-found", "The shipping address has not been configured.");
  await db.collection("address_access_logs").add({
    giverName,
    giverEmail,
    viewedAt: FieldValue.serverTimestamp(),
  });
  const address = addressSnapshot.data()!;
  return {
    recipient: text(address.recipient, "Recipient", 120),
    lines: Array.isArray(address.lines)
      ? address.lines.map((line) => text(line, "Address line", 160)).slice(0, 4)
      : [],
  };
});
