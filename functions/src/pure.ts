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

function privateIpv4(address: string): boolean {
  const [a, b] = address.split(".").map(Number);
  return (
    a === 0 || // "this network"
    a === 10 ||
    a === 127 ||
    (a === 100 && b >= 64 && b <= 127) || // carrier-grade NAT
    (a === 169 && b === 254) || // link-local, cloud metadata
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 0) ||
    (a === 192 && b === 168) ||
    (a === 198 && (b === 18 || b === 19)) || // benchmarking
    a >= 224 // multicast and reserved
  );
}

/** Expands any IPv6 text form (zone id, "::", embedded IPv4) to 16 bytes. */
function ipv6Bytes(address: string): number[] | undefined {
  let text = address.split("%")[0].toLowerCase();
  const dotted = text.match(/(\d+\.\d+\.\d+\.\d+)$/);
  if (dotted) {
    if (!net.isIPv4(dotted[1])) return undefined;
    const [a, b, c, d] = dotted[1].split(".").map(Number);
    text = `${text.slice(0, -dotted[1].length)}${((a << 8) | b).toString(16)}:${((c << 8) | d).toString(16)}`;
  }
  const [head, tail, extra] = text.split("::");
  if (extra !== undefined) return undefined;
  const left = head ? head.split(":") : [];
  const right = tail ? tail.split(":") : [];
  const missing = 8 - left.length - right.length;
  if (tail === undefined ? missing !== 0 : missing < 1) return undefined;
  const groups = [...left, ...Array<string>(tail === undefined ? 0 : missing).fill("0"), ...right];
  const bytes: number[] = [];
  for (const group of groups) {
    if (!/^[0-9a-f]{1,4}$/.test(group)) return undefined;
    const value = parseInt(group, 16);
    bytes.push(value >> 8, value & 0xff);
  }
  return bytes;
}

/**
 * True for any address the product importer must not fetch: private,
 * loopback, link-local, multicast, and IPv6 forms that embed such an IPv4
 * address (mapped, compatible, NAT64, 6to4). Unparseable input counts as private.
 */
export function privateIp(address: string): boolean {
  if (net.isIPv4(address)) return privateIpv4(address);
  const bytes = ipv6Bytes(address);
  if (!bytes) return true;
  const v4 = (offset: number) => bytes.slice(offset, offset + 4).join(".");
  const zeros = (from: number, to: number) => bytes.slice(from, to).every((byte) => byte === 0);
  if (zeros(0, 16)) return true; // ::
  if (zeros(0, 15) && bytes[15] === 1) return true; // ::1
  if (zeros(0, 10) && bytes[10] === 0xff && bytes[11] === 0xff) return privateIpv4(v4(12));
  if (zeros(0, 12)) return privateIpv4(v4(12)); // IPv4-compatible (deprecated)
  if (bytes[0] === 0x00 && bytes[1] === 0x64 && bytes[2] === 0xff && bytes[3] === 0x9b)
    return privateIpv4(v4(12)); // NAT64 64:ff9b::/96
  if (bytes[0] === 0x20 && bytes[1] === 0x02) return privateIpv4(v4(2)); // 6to4
  return (
    (bytes[0] & 0xfe) === 0xfc || // unique local fc00::/7
    (bytes[0] === 0xfe && (bytes[1] & 0xc0) === 0x80) || // link-local fe80::/10
    (bytes[0] === 0xfe && (bytes[1] & 0xc0) === 0xc0) || // site-local fec0::/10
    bytes[0] === 0xff // multicast
  );
}

/**
 * Resolves `raw` against `base` and keeps it only if it is http(s). Empty
 * input stays empty: resolving "" would otherwise return the base itself.
 */
export function httpUrl(raw: string, base?: string | URL): string {
  const trimmed = raw.trim();
  if (!trimmed) return "";
  try {
    const url = new URL(trimmed, base);
    return url.protocol === "https:" || url.protocol === "http:" ? url.toString() : "";
  } catch {
    return "";
  }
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
