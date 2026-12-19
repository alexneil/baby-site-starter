import { deriveRegistryStatus } from "../../domain/registry";
import type { RegistryItem, Reservation, SiteConfig } from "../../domain/types";
import { isoDay } from "../../lib/csv";

/* Pure helpers behind the admin dashboard, kept separate so they are easy to test. */

export type Toast = (message: string) => void;

/** Runs an admin action and reports success, or the adapter's error message. */
export async function attempt(
  toast: Toast,
  action: () => Promise<unknown>,
  success: string,
): Promise<boolean> {
  try {
    await action();
    toast(success);
    return true;
  } catch (cause) {
    toast(cause instanceof Error ? cause.message : "That did not save. Please try again.");
    return false;
  }
}

export function nextSortOrder(list: { sortOrder: number }[]): number {
  return list.reduce((max, entry) => Math.max(max, entry.sortOrder || 0), 0) + 1;
}

export function money(value?: number): string {
  return value === undefined ? "Any amount" : `$${value.toLocaleString("en-US")}`;
}

/** Parses an optional numeric form field; blank means "not set". */
export function optionalNumber(value: string): number | undefined {
  if (!value.trim()) return undefined;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : undefined;
}

export type GiftDraft = Omit<RegistryItem, "price" | "quantityWanted"> & {
  price: string;
  quantityWanted: string;
  hidden: boolean;
};

export function toDraft(item: RegistryItem): GiftDraft {
  return {
    ...item,
    price: item.price === undefined ? "" : String(item.price),
    quantityWanted: String(item.quantityWanted),
    hidden: item.status === "hidden",
  };
}

export function blankGift(sortOrder: number): RegistryItem {
  return {
    id: `gift-${crypto.randomUUID()}`,
    title: "",
    retailerName: "",
    category: "Nursery",
    priority: "nice_to_have",
    quantityWanted: 1,
    quantityReserved: 0,
    quantityPurchased: 0,
    secondhandOk: false,
    groupGift: false,
    status: "available",
    sortOrder,
  };
}

/** Turns the editor's strings back into a gift, keeping guest-driven counts intact. */
export function draftToGift(draft: GiftDraft): RegistryItem {
  const { hidden, price, quantityWanted, ...rest } = draft;
  const claimed = rest.quantityReserved + rest.quantityPurchased;
  const gift: RegistryItem = {
    ...rest,
    title: rest.title.trim(),
    retailerName: rest.retailerName.trim(),
    category: rest.category.trim() || "Other",
    productUrl: rest.productUrl?.trim() || undefined,
    notes: rest.notes?.trim() || undefined,
    price: optionalNumber(price),
    // Never ask for fewer than guests have already claimed.
    quantityWanted: Math.max(1, claimed, Math.round(Number(quantityWanted) || 1)),
    status: "available",
  };
  gift.status = hidden ? "hidden" : deriveRegistryStatus(gift);
  return gift;
}

export function titleFor(items: RegistryItem[], itemId: string): string {
  return items.find((item) => item.id === itemId)?.title ?? "Deleted gift";
}

export function thankYouRows(items: RegistryItem[], reservations: Reservation[]): string[][] {
  return [
    ["Gift", "Giver", "Email", "Quantity", "Message", "Purchased", "Thanked"],
    ...reservations
      .filter((reservation) => reservation.status === "purchased")
      .map((reservation) => [
        titleFor(items, reservation.itemId),
        reservation.giverName,
        reservation.giverEmail ?? "",
        String(reservation.quantity),
        reservation.message ?? "",
        isoDay(reservation.purchasedAt ?? reservation.createdAt),
        reservation.thankedAt ? isoDay(reservation.thankedAt) : "no",
      ]),
  ];
}

/** Agenda rows are edited as "time | label" lines to keep the form short. */
export function parseAgenda(text: string): SiteConfig["shower"]["agenda"] {
  return text
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      const [time, ...label] = line.split("|");
      return label.length
        ? { time: time.trim(), label: label.join("|").trim() }
        : { time: "", label: time.trim() };
    });
}

export function agendaText(agenda: SiteConfig["shower"]["agenda"]): string {
  return agenda.map((row) => (row.time ? `${row.time} | ${row.label}` : row.label)).join("\n");
}

export function lines(text: string, max: number): string[] {
  return text
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean)
    .slice(0, max);
}
