import { describe, expect, it } from "vitest";
import {
  GUEST_IDENTITY_KEY,
  clearGuestIdentity,
  readGuestIdentity,
  saveGuestIdentity,
} from "../src/lib/guest-identity";

describe("remembered guest identity", () => {
  it("round-trips a trimmed name and email", () => {
    saveGuestIdentity({ name: "  River Stone ", email: " river@example.com " });
    expect(readGuestIdentity()).toEqual({ name: "River Stone", email: "river@example.com" });
  });

  it("keeps a known email when a later form only asks for a name", () => {
    saveGuestIdentity({ name: "River", email: "river@example.com" });
    saveGuestIdentity({ name: "River S." });
    expect(readGuestIdentity()).toEqual({ name: "River S.", email: "river@example.com" });
  });

  it("treats blank or corrupt entries as an unknown visitor", () => {
    localStorage.setItem(GUEST_IDENTITY_KEY, "{not json");
    expect(readGuestIdentity()).toBeNull();
    localStorage.setItem(GUEST_IDENTITY_KEY, JSON.stringify({ name: "   " }));
    expect(readGuestIdentity()).toBeNull();
    saveGuestIdentity({ name: "" });
    expect(readGuestIdentity()).toBeNull();
  });

  it("forgets on request", () => {
    saveGuestIdentity({ name: "River" });
    clearGuestIdentity();
    expect(readGuestIdentity()).toBeNull();
  });
});
