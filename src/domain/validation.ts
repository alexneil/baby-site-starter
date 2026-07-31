import type { GiftInput, RsvpInput } from "./types";

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function validateGiftInput(input: GiftInput): string | null {
  if (!input.name.trim()) return "Please add your name.";
  if (input.name.trim().length > 80) return "Please keep your name under 80 characters.";
  if (input.email && !EMAIL.test(input.email.trim())) return "Please use a valid email address.";
  if ((input.message ?? "").length > 500) return "Please keep your note under 500 characters.";
  if ((input.quantity ?? 1) < 1 || (input.quantity ?? 1) > 10) return "Choose a valid quantity.";
  return null;
}

export function validateRsvp(input: RsvpInput): string | null {
  if (!input.name.trim()) return "Please add your name.";
  if (!EMAIL.test(input.email.trim())) return "Please use a valid email address.";
  if (input.guestCount < 0 || input.guestCount > 6) return "Guest count must be between 0 and 6.";
  if ((input.phone ?? "").length > 40) return "Please check the phone number.";
  if ((input.dietary ?? "").length > 300 || (input.note ?? "").length > 500) {
    return "Please shorten your note.";
  }
  return null;
}
