import crypto from "node:crypto";
import dns from "node:dns/promises";
import net from "node:net";
import * as cheerio from "cheerio";
import { FieldValue, Timestamp } from "firebase-admin/firestore";
import { logger } from "firebase-functions";
import { onDocumentCreated, onDocumentUpdated } from "firebase-functions/v2/firestore";
import { HttpsError, onCall } from "firebase-functions/v2/https";
import { onSchedule } from "firebase-functions/v2/scheduler";
import { Resend } from "resend";
import {
  EMAIL_SECRETS,
  PARENT_EMAILS,
  RESEND_API_KEY,
  RESEND_FROM,
  SITE_NAME,
  SITE_PASSWORD,
  SITE_URL,
  auth,
  currentSiteName,
  currentSiteUrl,
  db,
  email,
  esc,
  rateLimit,
  requireAdmin,
  safeEqual,
  text,
} from "./shared";
import {
  addGuestbookNote,
  adminSettleReservation,
  claimFavor,
  markReservationPurchased,
  purchaseGiftDirectly,
  recordAddressView,
  releaseReservation,
  reserveGift,
  submitRsvp,
} from "./registry";

export {
  addGuestbookNote,
  adminSettleReservation,
  claimFavor,
  markReservationPurchased,
  purchaseGiftDirectly,
  recordAddressView,
  releaseReservation,
  reserveGift,
  submitRsvp,
};

export const unlockSite = onCall({ secrets: [SITE_PASSWORD] }, async (request) => {
  await rateLimit(request, "unlock", 8, 15 * 60_000);
  const submitted = text(request.data.password, "Shared word", 120, true).toLowerCase();
  const expected = SITE_PASSWORD.value().trim().toLowerCase();
  if (!expected) throw new HttpsError("failed-precondition", "The shared word is not configured.");
  if (!safeEqual(submitted, expected))
    throw new HttpsError("permission-denied", "That is not the shared word.");
  const uid = request.auth?.uid ?? `guest_${crypto.randomUUID()}`;
  return { token: await auth.createCustomToken(uid, { guest: true }) };
});

export const expireReservations = onSchedule("every 30 minutes", async () => {
  const expired = await db
    .collection("gift_reservations")
    .where("status", "==", "reserved")
    .where("reservedUntil", "<=", Timestamp.now())
    .limit(200)
    .get();
  for (const document of expired.docs) {
    await db.runTransaction(async (transaction) => {
      const reservation = await transaction.get(document.ref);
      if (!reservation.exists || reservation.data()?.status !== "reserved") return;
      const data = reservation.data()!;
      const itemRef = db.collection("registry_items").doc(String(data.itemId));
      const item = await transaction.get(itemRef);
      if (item.exists) {
        const gift = item.data()!;
        const wanted = Number(gift.quantityWanted ?? 1);
        const reserved = Math.max(
          0,
          Number(gift.quantityReserved ?? 0) - Number(data.quantity ?? 1),
        );
        const purchased = Number(gift.quantityPurchased ?? 0);
        transaction.update(itemRef, {
          quantityReserved: reserved,
          status:
            purchased >= wanted
              ? "purchased"
              : reserved + purchased >= wanted
                ? "reserved"
                : "available",
          updatedAt: FieldValue.serverTimestamp(),
        });
      }
      transaction.update(document.ref, {
        status: "expired",
        tokenHash: FieldValue.delete(),
        updatedAt: FieldValue.serverTimestamp(),
      });
    });
  }
  logger.info("Expired reservations released", { count: expired.size });
});

type Mail = { to: string | string[]; subject: string; html: string };

function wrap(title: string, body: string): string {
  return `<div style="font-family:-apple-system,BlinkMacSystemFont,Segoe UI,sans-serif;max-width:560px;margin:auto;color:#27343a;line-height:1.65">
    <h1 style="font-family:Georgia,serif;font-weight:500;color:#557789">${esc(title)}</h1>
    ${body}
    <p style="margin-top:32px;color:#77848a;font-size:12px">${esc(currentSiteName())}</p>
  </div>`;
}

function parents(): string[] {
  return PARENT_EMAILS.value()
    .split(",")
    .map((value) => value.trim())
    .filter(Boolean);
}

async function sendOnce(eventId: string, messages: Mail[]): Promise<void> {
  if (!messages.length) return;
  const ref = db.collection("email_events").doc(eventId);
  const maySend = await db.runTransaction(async (transaction) => {
    const snapshot = await transaction.get(ref);
    const data = snapshot.data();
    if (data?.status === "sent") return false;
    const leaseUntil = Number(data?.leaseUntil ?? 0);
    if (data?.status === "sending" && leaseUntil > Date.now()) return false;
    transaction.set(
      ref,
      {
        status: "sending",
        leaseUntil: Date.now() + 2 * 60_000,
        attempts: FieldValue.increment(1),
        updatedAt: FieldValue.serverTimestamp(),
      },
      { merge: true },
    );
    return true;
  });
  if (!maySend) return;
  try {
    const resend = new Resend(RESEND_API_KEY.value());
    const from = RESEND_FROM.value() || `${currentSiteName()} <onboarding@resend.dev>`;
    for (const message of messages) await resend.emails.send({ from, ...message });
    await ref.set(
      { status: "sent", sentAt: FieldValue.serverTimestamp(), leaseUntil: 0 },
      { merge: true },
    );
  } catch (error) {
    await ref.set(
      { status: "failed", error: String(error).slice(0, 500), leaseUntil: 0 },
      { merge: true },
    );
    throw error;
  }
}

async function itemTitle(itemId: string): Promise<string> {
  const snapshot = await db.collection("registry_items").doc(itemId).get();
  return String(snapshot.data()?.title ?? "a registry gift");
}

export const onReservationCreated = onDocumentCreated(
  { document: "gift_reservations/{reservationId}", secrets: EMAIL_SECRETS },
  async (event) => {
    if (!event.data) return;
    const data = event.data.data();
    const title = await itemTitle(String(data.itemId));
    const messages: Mail[] = [];
    if (parents().length) {
      messages.push({
        to: parents(),
        subject: `Registry update: ${title}`,
        html: wrap(
          "A registry gift was updated",
          `<p><strong>${esc(data.giverName)}</strong> ${data.status === "purchased" ? "purchased" : "reserved"} <strong>${esc(title)}</strong>.</p>`,
        ),
      });
    }
    if (data.giverEmail) {
      messages.push({
        to: String(data.giverEmail),
        subject: `Your registry update: ${title}`,
        html: wrap(
          "Thank you",
          `<p>We saved your ${data.status === "purchased" ? "purchase" : "reservation"} for <strong>${esc(title)}</strong>.</p><p>Use the private controls shown after submitting to manage it.</p>`,
        ),
      });
    }
    await sendOnce(`reservation-${event.params.reservationId}-created`, messages);
  },
);

export const onReservationUpdated = onDocumentUpdated(
  { document: "gift_reservations/{reservationId}", secrets: EMAIL_SECRETS },
  async (event) => {
    if (!event.data) return;
    const before = event.data.before.data();
    const after = event.data.after.data();
    if (before.status === after.status || after.status !== "purchased" || !parents().length) return;
    const title = await itemTitle(String(after.itemId));
    await sendOnce(`reservation-${event.params.reservationId}-purchased`, [
      {
        to: parents(),
        subject: `Gift purchased: ${title}`,
        html: wrap(
          "A gift was purchased",
          `<p><strong>${esc(title)}</strong> was marked purchased by ${esc(after.giverName)}.</p>`,
        ),
      },
    ]);
  },
);

export const onRsvpCreated = onDocumentCreated(
  { document: "rsvps/{rsvpId}", secrets: EMAIL_SECRETS },
  async (event) => {
    if (!event.data) return;
    const data = event.data.data();
    const messages: Mail[] = [];
    if (parents().length)
      messages.push({
        to: parents(),
        subject: `RSVP: ${data.name}`,
        html: wrap(
          "A new RSVP arrived",
          `<p><strong>${esc(data.name)}</strong> ${data.attending ? "will be there" : "cannot make it"}.</p>`,
        ),
      });
    if (data.email)
      messages.push({
        to: String(data.email),
        subject: data.attending ? "Your RSVP is saved" : "Thanks for letting us know",
        html: wrap(
          data.attending ? "You’re on the list" : "We’ll miss you",
          `<p>Thanks, ${esc(data.name)}. Your response is saved.</p>`,
        ),
      });
    await sendOnce(`rsvp-${event.params.rsvpId}-created`, messages);
  },
);

export function privateIp(address: string): boolean {
  if (net.isIPv4(address)) {
    const [a, b] = address.split(".").map(Number);
    return (
      a === 10 ||
      a === 127 ||
      a === 0 ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168)
    );
  }
  const lower = address.toLowerCase();
  return (
    lower === "::1" || lower.startsWith("fc") || lower.startsWith("fd") || lower.startsWith("fe80:")
  );
}

async function assertPublicUrl(url: URL): Promise<void> {
  if (!/^https?:$/.test(url.protocol) || url.username || url.password)
    throw new Error("Only public http/https URLs are supported.");
  const results = await dns.lookup(url.hostname, { all: true });
  if (!results.length || results.some((result) => privateIp(result.address)))
    throw new Error("Private-network URLs are not supported.");
}

/** Reads a store's Open Graph price ("1,299.00", "$24.99") as a number. */
export function parsePrice(raw: string): number | undefined {
  const cleaned = raw.replace(/[^0-9.,]/g, "").replace(/,(?=\d{3}(\D|$))/g, "");
  const value = Number(cleaned.replace(",", "."));
  return Number.isFinite(value) && value > 0 && value < 100_000
    ? Math.round(value * 100) / 100
    : undefined;
}

export async function fetchMetadata(rawUrl: string) {
  let url = new URL(rawUrl);
  for (let redirects = 0; redirects <= 3; redirects += 1) {
    await assertPublicUrl(url);
    const response = await fetch(url, {
      redirect: "manual",
      signal: AbortSignal.timeout(8_000),
      headers: { "user-agent": "BabySiteStarter/1.0", accept: "text/html" },
    });
    if (response.status >= 300 && response.status < 400) {
      const location = response.headers.get("location");
      if (!location) throw new Error("The product page redirected without a destination.");
      url = new URL(location, url);
      continue;
    }
    if (!response.ok) throw new Error(`The product page returned ${response.status}.`);
    const html = await response.text();
    if (html.length > 2_000_000)
      throw new Error("The product page is too large to inspect safely.");
    const $ = cheerio.load(html);
    const meta = (name: string) =>
      $(`meta[property="${name}"],meta[name="${name}"]`).first().attr("content") ?? "";
    return {
      title: text(meta("og:title") || $("title").first().text(), "Title", 240),
      imageUrl: text(meta("og:image"), "Image URL", 1_500),
      retailerName: text(
        meta("og:site_name") || url.hostname.replace(/^www\./, ""),
        "Retailer",
        120,
      ),
      price: parsePrice(meta("product:price:amount") || meta("og:price:amount")),
      canonicalUrl: text(meta("og:url") || url.toString(), "Canonical URL", 1_500),
      description: text(meta("og:description"), "Description", 500),
    };
  }
  throw new Error("The product page redirected too many times.");
}

export const fetchProductMetadata = onCall(async (request) => {
  requireAdmin(request);
  const rawUrl = text(request.data.url, "Product URL", 1_500, true);
  try {
    return await fetchMetadata(rawUrl);
  } catch (error) {
    throw new HttpsError(
      "invalid-argument",
      error instanceof Error ? error.message : "Could not inspect that URL.",
    );
  }
});

// Referencing the secrets here makes their intended runtime role obvious to
// static analysis and keeps setup documentation aligned with deployed code.
void [SITE_URL, SITE_NAME, email, currentSiteUrl];
