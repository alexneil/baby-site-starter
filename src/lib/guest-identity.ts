import { useCallback, useEffect, useState } from "react";

/**
 * The visitor's remembered name and optional email, kept once per browser.
 *
 * Reserving a gift, claiming a favor, viewing the shipping address, signing
 * the guestbook, and RSVPing all ask who the visitor is. Asking once avoids
 * retyping, and it keeps one person from becoming "Sam" on one gift and
 * "Sam R." on the next in the thank-you list.
 *
 * This is a convenience for whoever is at this keyboard, not a record: each
 * reservation, claim, note, and RSVP stores its own copy of the name.
 */
export interface GuestIdentity {
  name: string;
  email?: string;
}

export const GUEST_IDENTITY_KEY = "baby-site-starter.guest.v1";
const CHANGE_EVENT = "guest-identity-change";

export function readGuestIdentity(): GuestIdentity | null {
  try {
    const raw = localStorage.getItem(GUEST_IDENTITY_KEY);
    if (!raw) return null;
    const value = JSON.parse(raw) as Partial<GuestIdentity> | null;
    // A blank or corrupt entry reads as "unknown visitor", never as a guest named "".
    if (!value || typeof value.name !== "string" || !value.name.trim()) return null;
    const name = value.name.trim().slice(0, 80);
    const email = typeof value.email === "string" ? value.email.trim().slice(0, 200) : "";
    return email ? { name, email } : { name };
  } catch {
    return null;
  }
}

export function saveGuestIdentity(identity: GuestIdentity): void {
  const name = identity.name.trim();
  if (!name) return;
  const previous = readGuestIdentity();
  // Keep a known email when a later form (the guestbook) only asks for a name.
  const email = identity.email?.trim() || previous?.email || "";
  try {
    localStorage.setItem(GUEST_IDENTITY_KEY, JSON.stringify(email ? { name, email } : { name }));
    window.dispatchEvent(new Event(CHANGE_EVENT));
  } catch {
    // Private browsing can block storage; the forms still work without it.
  }
}

export function clearGuestIdentity(): void {
  try {
    localStorage.removeItem(GUEST_IDENTITY_KEY);
    window.dispatchEvent(new Event(CHANGE_EVENT));
  } catch {
    // Nothing to clear.
  }
}

export function useGuestIdentity() {
  const [identity, setIdentity] = useState<GuestIdentity | null>(readGuestIdentity);
  useEffect(() => {
    const refresh = () => setIdentity(readGuestIdentity());
    window.addEventListener(CHANGE_EVENT, refresh);
    window.addEventListener("storage", refresh);
    return () => {
      window.removeEventListener(CHANGE_EVENT, refresh);
      window.removeEventListener("storage", refresh);
    };
  }, []);
  const remember = useCallback((next: GuestIdentity) => saveGuestIdentity(next), []);
  const forget = useCallback(() => clearGuestIdentity(), []);
  return { identity, remember, forget };
}
