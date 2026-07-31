import type { RegistryItem, RegistryStatus } from "./types";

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
