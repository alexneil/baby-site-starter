import { describe, expect, it } from "vitest";
import { safeHref } from "../src/lib/safe-url";

describe("safeHref", () => {
  it("passes absolute http(s) links and drops everything else", () => {
    expect(safeHref("https://shop.example/p")).toBe("https://shop.example/p");
    expect(safeHref("http://shop.example/")).toBe("http://shop.example/");
    expect(safeHref("javascript:alert(1)")).toBeUndefined();
    expect(safeHref(" JavaScript:alert(1)")).toBeUndefined();
    expect(safeHref("data:text/html,hi")).toBeUndefined();
    expect(safeHref("/relative")).toBeUndefined();
    expect(safeHref("")).toBeUndefined();
    expect(safeHref(undefined)).toBeUndefined();
  });
});
