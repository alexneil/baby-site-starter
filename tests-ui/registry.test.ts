import { describe, expect, it } from "vitest";
import { DEMO_STATE } from "../src/config/defaults";
import {
  fundProgress,
  deriveRegistryStatus,
  filterRegistryItems,
  mergeGiftEdit,
  registryProgress,
  remainingQuantity,
  searchRegistryItems,
  sortRegistryItems,
} from "../src/domain/registry";

describe("registry domain", () => {
  it("derives availability from all three quantity fields", () => {
    const item = {
      ...DEMO_STATE.items[1],
      quantityWanted: 3,
      quantityReserved: 1,
      quantityPurchased: 1,
    };
    expect(remainingQuantity(item)).toBe(1);
    expect(deriveRegistryStatus(item)).toBe("available");
    expect(deriveRegistryStatus({ ...item, quantityReserved: 2 })).toBe("reserved");
    expect(deriveRegistryStatus({ ...item, quantityReserved: 0, quantityPurchased: 3 })).toBe(
      "purchased",
    );
  });

  it("filters by category and quick filter", () => {
    expect(filterRegistryItems(DEMO_STATE.items, "must-have")).toHaveLength(2);
    expect(filterRegistryItems(DEMO_STATE.items, "secondhand", "Travel & Car")).toHaveLength(2);
    expect(
      filterRegistryItems(DEMO_STATE.items, "available").every(
        (item) => remainingQuantity(item) > 0,
      ),
    ).toBe(true);
  });

  it("counts quantities rather than cards", () => {
    expect(registryProgress(DEMO_STATE.items)).toEqual({ found: 2, total: 7, percent: 29 });
  });

  it("searches title, store, category, and notes, ignoring case and accents", () => {
    expect(searchRegistryItems(DEMO_STATE.items, "MERINO").map((item) => item.id)).toEqual([
      "sleep-sack",
    ]);
    expect(searchRegistryItems(DEMO_STATE.items, "trail nap").map((item) => item.id)).toEqual([
      "carrier",
    ]);
    const accented = [{ ...DEMO_STATE.items[0], title: "Café blanket" }];
    expect(searchRegistryItems(accented, "cafe")).toHaveLength(1);
    expect(searchRegistryItems(DEMO_STATE.items, "  ")).toHaveLength(DEMO_STATE.items.length);
  });

  it("sorts while keeping fully claimed gifts last", () => {
    const byPrice = sortRegistryItems(DEMO_STATE.items, "price-low").map((item) => item.id);
    expect(byPrice).toEqual(["books", "carrier", "sleep-sack", "stroller"]);
    const highFirst = sortRegistryItems(DEMO_STATE.items, "price-high").map((item) => item.id);
    expect(highFirst.slice(0, 2)).toEqual(["carrier", "books"]);
    const needed = sortRegistryItems(DEMO_STATE.items, "most-needed").map((item) => item.id);
    expect(needed[0]).toBe("carrier");
  });

  it("keeps live claim counts when an admin saves a stale edit", () => {
    const live = { ...DEMO_STATE.items[0], quantityWanted: 2, quantityReserved: 2 };
    const stale = { ...live, title: "Renamed", quantityReserved: 0, status: "available" as const };
    const saved = mergeGiftEdit(live, stale);
    expect(saved.title).toBe("Renamed");
    expect(saved.quantityReserved).toBe(2);
    expect(saved.status).toBe("reserved");
    expect(mergeGiftEdit(live, { ...stale, quantityWanted: 1 }).quantityWanted).toBe(2);
    expect(mergeGiftEdit(live, { ...stale, status: "hidden" }).status).toBe("hidden");
    expect(mergeGiftEdit({ ...live, status: "hidden" }, stale).status).toBe("reserved");
  });
});

describe("fund progress", () => {
  it("caps at 100% and treats a zero goal as open-ended", () => {
    expect(fundProgress({ goalAmount: 200, currentAmount: 50 })).toBe(25);
    expect(fundProgress({ goalAmount: 200, currentAmount: 500 })).toBe(100);
    expect(fundProgress({ goalAmount: 0, currentAmount: 0 })).toBeNull();
    expect(fundProgress({ goalAmount: Number.NaN, currentAmount: 10 })).toBeNull();
  });
});
