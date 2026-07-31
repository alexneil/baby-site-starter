import { describe, expect, it } from "vitest";
import { DEMO_STATE } from "../src/config/defaults";
import {
  deriveRegistryStatus,
  filterRegistryItems,
  registryProgress,
  remainingQuantity,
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
});
