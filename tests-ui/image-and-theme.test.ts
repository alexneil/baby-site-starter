import { describe, expect, it } from "vitest";
import { checkImageFile, fitWithin } from "../src/lib/image-upload";
import { applyTheme, hasSavedTheme, initialTheme, THEME_KEY } from "../src/lib/theme";

describe("photo preparation", () => {
  it("scales the long edge down and never scales up", () => {
    expect(fitWithin(4032, 3024, 1600)).toEqual({ width: 1600, height: 1200 });
    expect(fitWithin(3024, 4032, 1600)).toEqual({ width: 1200, height: 1600 });
    expect(fitWithin(800, 600, 1600)).toEqual({ width: 800, height: 600 });
  });

  it("rejects unsupported or oversized files before any work", () => {
    expect(checkImageFile({ type: "image/jpeg", size: 1_000 })).toBeNull();
    expect(checkImageFile({ type: "image/heic", size: 1_000 })).toMatch(/JPEG/);
    expect(checkImageFile({ type: "image/png", size: 30 * 1024 * 1024 })).toMatch(/25 MB/);
  });
});

describe("theme preference", () => {
  it("prefers a saved choice, then the operating system", () => {
    expect(initialTheme("light", true)).toBe("light");
    expect(initialTheme("dark", false)).toBe("dark");
    expect(initialTheme(null, true)).toBe("dark");
    expect(initialTheme("bogus", false)).toBe("light");
  });
});

describe("saved theme", () => {
  it("counts only an explicit, persisted choice as saved", () => {
    localStorage.removeItem(THEME_KEY);
    applyTheme("dark", false);
    expect(hasSavedTheme()).toBe(false);
    applyTheme("dark");
    expect(hasSavedTheme()).toBe(true);
    localStorage.removeItem(THEME_KEY);
  });
});
