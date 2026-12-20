import { describe, expect, it } from "vitest";
import { timeline } from "../src/domain/timeline";

describe("timeline", () => {
  const now = new Date("2026-01-01T12:00:00").getTime();

  it("counts days and weeks to a valid due date", () => {
    expect(timeline("2026-01-15", now)).toMatchObject({ days: 14, week: 38 });
  });

  it("returns null for a blank or invalid date instead of NaN", () => {
    expect(timeline("", now)).toBeNull();
    expect(timeline("not-a-date", now)).toBeNull();
    expect(timeline("2026-13-45", now)).toBeNull();
  });
});
