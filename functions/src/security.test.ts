import { describe, expect, it } from "vitest";
import { parsePrice, privateIp } from "./index";
import { hashToken, safeEqual } from "./shared";
import { statusFor } from "./registry";

describe("function security helpers", () => {
  it("hashes reservation tokens before storage", () => {
    expect(hashToken("secret-management-token")).not.toContain("secret-management-token");
    expect(hashToken("secret-management-token")).toHaveLength(64);
  });

  it("uses exact timing-safe password comparison", () => {
    expect(safeEqual("trail", "trail")).toBe(true);
    expect(safeEqual("trail", "trails")).toBe(false);
  });

  it("blocks loopback and private network destinations", () => {
    for (const address of [
      "127.0.0.1",
      "10.2.3.4",
      "172.16.0.2",
      "192.168.1.1",
      "::1",
      "fd00::1",
    ]) {
      expect(privateIp(address)).toBe(true);
    }
    expect(privateIp("8.8.8.8")).toBe(false);
  });

  it("derives public gift status from aggregate quantities", () => {
    expect(statusFor(2, 0, 0)).toBe("available");
    expect(statusFor(2, 2, 0)).toBe("reserved");
    expect(statusFor(2, 0, 2)).toBe("purchased");
  });

  it("reads store prices from Open Graph text", () => {
    expect(parsePrice("24.99")).toBe(24.99);
    expect(parsePrice("$1,299.00")).toBe(1299);
    expect(parsePrice("24,99")).toBe(24.99);
    expect(parsePrice("")).toBeUndefined();
    expect(parsePrice("free")).toBeUndefined();
  });
});
