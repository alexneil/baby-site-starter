import { describe, expect, it } from "vitest";
import { validateGiftInput, validateRsvp } from "../src/domain/validation";

describe("input validation", () => {
  it("accepts a normal gift reservation", () => {
    expect(
      validateGiftInput({ name: "River", email: "river@example.com", quantity: 1 }),
    ).toBeNull();
  });

  it("rejects malformed contact and quantity data", () => {
    expect(validateGiftInput({ name: "River", email: "nope", quantity: 1 })).toMatch(
      /valid email/i,
    );
    expect(validateGiftInput({ name: "River", quantity: 0 })).toMatch(/quantity/i);
  });

  it("validates RSVP guest limits", () => {
    expect(
      validateRsvp({ name: "River", email: "river@example.com", attending: true, guestCount: 6 }),
    ).toBeNull();
    expect(
      validateRsvp({ name: "River", email: "river@example.com", attending: true, guestCount: 7 }),
    ).toMatch(/between 0 and 6/i);
  });
});
