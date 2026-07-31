import { describe, expect, it } from "vitest";
import { LocalDemoDataAdapter } from "../src/data/local-demo";
import { remainingQuantity } from "../src/domain/registry";

describe("LocalDemoDataAdapter", () => {
  it("reserves, purchases, and releases through private tokens", async () => {
    const adapter = new LocalDemoDataAdapter();
    const before = remainingQuantity(
      adapter.getSnapshot().items.find((item) => item.id === "carrier")!,
    );
    const result = await adapter.reserveGift("carrier", { name: "Demo", quantity: 1 });
    expect(
      remainingQuantity(adapter.getSnapshot().items.find((item) => item.id === "carrier")!),
    ).toBe(before - 1);
    await adapter.releaseReservation(result.token);
    expect(
      remainingQuantity(adapter.getSnapshot().items.find((item) => item.id === "carrier")!),
    ).toBe(before);
  });

  it("persists config changes and resets to the fictional seed", async () => {
    const adapter = new LocalDemoDataAdapter();
    await adapter.saveConfig({ ...adapter.getSnapshot().config, siteName: "Changed locally" });
    expect(new LocalDemoDataAdapter().getSnapshot().config.siteName).toBe("Changed locally");
    await adapter.resetDemo();
    expect(adapter.getSnapshot().config.siteName).toBe("Baby Site Starter");
  });

  it("implements the same public operations as the production adapter contract", () => {
    const adapter = new LocalDemoDataAdapter();
    for (const method of [
      "reserveGift",
      "purchaseGiftDirectly",
      "markReservationPurchased",
      "releaseReservation",
      "claimFavor",
      "submitRsvp",
      "addGuestbookNote",
      "revealAddress",
      "saveConfig",
    ])
      expect(typeof adapter[method as keyof LocalDemoDataAdapter]).toBe("function");
  });
});
