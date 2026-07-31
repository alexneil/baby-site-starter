import crypto from "node:crypto";
import { initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { FieldValue, getFirestore, Timestamp } from "firebase-admin/firestore";
import { defineSecret } from "firebase-functions/params";
import { HttpsError, type CallableRequest } from "firebase-functions/v2/https";

initializeApp();

export const db = getFirestore();
export const auth = getAuth();
export const SITE_PASSWORD = defineSecret("SITE_PASSWORD");
export const RESEND_API_KEY = defineSecret("RESEND_API_KEY");
export const PARENT_EMAILS = defineSecret("PARENT_EMAILS");
export const RESEND_FROM = defineSecret("RESEND_FROM");
export const SITE_URL = defineSecret("SITE_URL");
export const SITE_NAME = defineSecret("SITE_NAME");
export const EMAIL_SECRETS = [RESEND_API_KEY, PARENT_EMAILS, RESEND_FROM, SITE_URL, SITE_NAME];

export function text(value: unknown, label: string, max: number, required = false): string {
  const result = String(value ?? "").trim();
  if (required && !result) throw new HttpsError("invalid-argument", `${label} is required.`);
  if (result.length > max) throw new HttpsError("invalid-argument", `${label} is too long.`);
  return result;
}

export function email(value: unknown, required = false): string {
  const result = text(value, "Email", 180, required).toLowerCase();
  if (result && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(result)) {
    throw new HttpsError("invalid-argument", "Use a valid email address.");
  }
  return result;
}

export function integer(value: unknown, label: string, min: number, max: number): number {
  const result = Number(value);
  if (!Number.isInteger(result) || result < min || result > max) {
    throw new HttpsError("invalid-argument", `${label} must be between ${min} and ${max}.`);
  }
  return result;
}

export function requireGuest(request: CallableRequest): void {
  if (request.auth?.token.guest !== true && request.auth?.token.admin !== true) {
    throw new HttpsError("unauthenticated", "Enter the shared word first.");
  }
}

export function requireAdmin(request: CallableRequest): void {
  if (request.auth?.token.admin !== true) throw new HttpsError("permission-denied", "Admins only.");
}

export function hashToken(token: string): string {
  return crypto.createHash("sha256").update(`reservation:${token}`).digest("hex");
}

export function safeEqual(left: string, right: string): boolean {
  const a = Buffer.from(left);
  const b = Buffer.from(right);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

function callerKey(request: CallableRequest, action: string): string {
  const forwarded = String(request.rawRequest.headers["x-forwarded-for"] ?? "");
  const ip = forwarded.split(",")[0].trim() || request.rawRequest.ip || "unknown";
  return crypto.createHash("sha256").update(`${action}:${ip}`).digest("hex").slice(0, 32);
}

export async function rateLimit(
  request: CallableRequest,
  action: string,
  maximum: number,
  windowMs: number,
): Promise<void> {
  const ref = db.collection("rate_limits").doc(`${action}-${callerKey(request, action)}`);
  const now = Date.now();
  await db.runTransaction(async (transaction) => {
    const snapshot = await transaction.get(ref);
    const current = snapshot.data() ?? {};
    const start = typeof current.windowStart === "number" ? current.windowStart : now;
    const active = now - start <= windowMs;
    const count = active ? Number(current.count ?? 0) + 1 : 1;
    if (count > maximum)
      throw new HttpsError("resource-exhausted", "Too many attempts. Try again later.");
    transaction.set(
      ref,
      {
        count,
        windowStart: active ? start : now,
        expiresAt: Timestamp.fromMillis(now + windowMs * 2),
        updatedAt: FieldValue.serverTimestamp(),
      },
      { merge: true },
    );
  });
}

export function esc(value: unknown): string {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export function currentSiteName(): string {
  return SITE_NAME.value() || "Baby Site Starter";
}

export function currentSiteUrl(): string {
  return (SITE_URL.value() || "http://localhost:5173").replace(/\/$/, "");
}
