import { describe, expect, it } from "vitest";
import { hashToken, httpUrl, parsePrice, privateIp, safeEqual, statusFor } from "./pure";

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
      "::",
      "fd00::1",
      "fe80::1%eth0",
      "fe90::1",
      "febf::1",
      "fec0::1",
      "ff02::1",
      "100.64.0.1",
      "::ffff:169.254.169.254",
      "::ffff:a9fe:a9fe",
      "::ffff:127.0.0.1",
      "::127.0.0.1",
      "64:ff9b::10.0.0.1",
      "2002:c0a8:0101::1",
      "not-an-ip",
    ]) {
      expect(privateIp(address), address).toBe(true);
    }
    for (const address of [
      "8.8.8.8",
      "2606:4700:4700::1111",
      "::ffff:8.8.8.8",
      "2002:0808:0808::1",
    ]) {
      expect(privateIp(address), address).toBe(false);
    }
  });

  it("keeps only http(s) links from imported page metadata", () => {
    expect(httpUrl("javascript:alert(1)")).toBe("");
    expect(httpUrl(" JAVASCRIPT:alert(1)", "https://shop.example/p")).toBe("");
    expect(httpUrl("data:text/html,hi")).toBe("");
    expect(httpUrl("", "https://shop.example/p")).toBe("");
    expect(httpUrl("  ", "https://shop.example/p")).toBe("");
    expect(httpUrl("/p/1", "https://shop.example/x")).toBe("https://shop.example/p/1");
    expect(httpUrl("https://shop.example/p")).toBe("https://shop.example/p");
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
