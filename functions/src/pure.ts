import crypto from "node:crypto";
import net from "node:net";

/*
 * Side-effect-free helpers. They live apart from the function entry points so
 * unit tests can import them without loading the Firebase SDKs.
 */

export function hashToken(token: string): string {
  return crypto.createHash("sha256").update(`reservation:${token}`).digest("hex");
}

export function safeEqual(left: string, right: string): boolean {
  const a = Buffer.from(left);
  const b = Buffer.from(right);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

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

/** Reads a store's Open Graph price ("1,299.00", "$24.99") as a number. */
export function parsePrice(raw: string): number | undefined {
  const cleaned = raw.replace(/[^0-9.,]/g, "").replace(/,(?=\d{3}(\D|$))/g, "");
  const value = Number(cleaned.replace(",", "."));
  return Number.isFinite(value) && value > 0 && value < 100_000
    ? Math.round(value * 100) / 100
    : undefined;
}

export function statusFor(
  wanted: number,
  reserved: number,
  purchased: number,
): "available" | "reserved" | "purchased" {
  if (purchased >= wanted) return "purchased";
  if (reserved + purchased >= wanted) return "reserved";
  return "available";
}
