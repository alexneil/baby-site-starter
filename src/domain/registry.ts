import type { Fund, RegistryItem, RegistryStatus } from "./types";

export function remainingQuantity(item: RegistryItem): number {
  return Math.max(0, item.quantityWanted - item.quantityReserved - item.quantityPurchased);
}

export function deriveRegistryStatus(item: RegistryItem): RegistryStatus {
  if (item.status === "hidden") return "hidden";
  if (item.quantityPurchased >= item.quantityWanted) return "purchased";
  if (remainingQuantity(item) === 0) return "reserved";
  return "available";
}

export type RegistryFilter =
  "all" | "available" | "must-have" | "under-25" | "under-50" | "secondhand" | "group";

export function filterRegistryItems(
  items: RegistryItem[],
  filter: RegistryFilter,
  category = "all",
): RegistryItem[] {
  return items
    .filter((item) => item.status !== "hidden")
    .filter((item) => category === "all" || item.category === category)
    .filter((item) => {
      if (filter === "available") return remainingQuantity(item) > 0;
      if (filter === "must-have") return item.priority === "must_have";
      if (filter === "under-25") return item.price !== undefined && item.price < 25;
      if (filter === "under-50") return item.price !== undefined && item.price < 50;
      if (filter === "secondhand") return item.secondhandOk;
      if (filter === "group") return item.groupGift;
      return true;
    });
}

export function registryProgress(items: RegistryItem[]): {
  found: number;
  total: number;
  percent: number;
} {
  const visible = items.filter((item) => item.status !== "hidden");
  const total = visible.reduce((sum, item) => sum + item.quantityWanted, 0);
  const found = visible.reduce((sum, item) => sum + item.quantityPurchased, 0);
  return { found, total, percent: total ? Math.round((found / total) * 100) : 0 };
}

export type RegistrySort = "featured" | "price-low" | "price-high" | "name" | "most-needed";

export const REGISTRY_SORTS: { id: RegistrySort; label: string }[] = [
  { id: "featured", label: "Featured" },
  { id: "most-needed", label: "Most needed" },
  { id: "price-low", label: "Price: low to high" },
  { id: "price-high", label: "Price: high to low" },
  { id: "name", label: "Name" },
];

function normalize(value: string): string {
  return value
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
}

/** Every word of the query must appear somewhere in the gift's visible text. */
export function searchRegistryItems(items: RegistryItem[], query: string): RegistryItem[] {
  const words = normalize(query).split(/\s+/).filter(Boolean);
  if (!words.length) return items;
  return items.filter((item) => {
    const haystack = normalize(
      [item.title, item.retailerName, item.category, item.notes ?? ""].join(" "),
    );
    return words.every((word) => haystack.includes(word));
  });
}

const PRIORITY_RANK: Record<RegistryItem["priority"], number> = {
  must_have: 0,
  nice_to_have: 1,
  optional: 2,
};

/**
 * Sorts a copy of the list. Gifts that are fully claimed always sink below
 * gifts that still need a giver, whatever the chosen order, so the first
 * screen a guest sees is useful. Gifts without a price sort last by price.
 */
export function sortRegistryItems(items: RegistryItem[], sort: RegistrySort): RegistryItem[] {
  const priced = (item: RegistryItem, missing: number) => item.price ?? missing;
  const compare: Record<RegistrySort, (a: RegistryItem, b: RegistryItem) => number> = {
    featured: (a, b) => a.sortOrder - b.sortOrder,
    "most-needed": (a, b) =>
      PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority] ||
      remainingQuantity(b) - remainingQuantity(a) ||
      a.sortOrder - b.sortOrder,
    "price-low": (a, b) => priced(a, Infinity) - priced(b, Infinity) || a.sortOrder - b.sortOrder,
    "price-high": (a, b) =>
      priced(b, -Infinity) - priced(a, -Infinity) || a.sortOrder - b.sortOrder,
    name: (a, b) => a.title.localeCompare(b.title),
  };
  return [...items].sort((a, b) => {
    const openA = remainingQuantity(a) > 0 ? 0 : 1;
    const openB = remainingQuantity(b) > 0 ? 0 : 1;
    return openA - openB || compare[sort](a, b);
  });
}

/**
 * Applies an admin's edit to a gift without trusting the edit's claim counts.
 *
 * Guests change `quantityReserved` and `quantityPurchased` through server
 * transactions, possibly while the editor is open. The stored counts always
 * win; the wanted quantity can't drop below them; and the status is derived
 * again, keeping "hidden" only when the edit asks for it.
 */
export function mergeGiftEdit(current: RegistryItem | undefined, edit: RegistryItem): RegistryItem {
  const quantityReserved = current?.quantityReserved ?? edit.quantityReserved;
  const quantityPurchased = current?.quantityPurchased ?? edit.quantityPurchased;
  const merged: RegistryItem = {
    ...edit,
    quantityReserved,
    quantityPurchased,
    quantityWanted: Math.max(1, edit.quantityWanted, quantityReserved + quantityPurchased),
  };
  const hidden = edit.status === "hidden";
  merged.status = hidden ? "hidden" : deriveRegistryStatus({ ...merged, status: "available" });
  return merged;
}

/**
 * Percent of a fund's goal raised, 0-100, or null when the fund has no goal
 * (goal 0 means open-ended, so there is nothing to draw a bar against).
 */
export function fundProgress(fund: Pick<Fund, "goalAmount" | "currentAmount">): number | null {
  if (!(fund.goalAmount > 0)) return null;
  const raised = Math.max(0, fund.currentAmount || 0);
  return Math.min(100, (raised / fund.goalAmount) * 100);
}
