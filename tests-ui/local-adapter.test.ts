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

  it("lets the admin settle a reservation and adjusts quantities", async () => {
    const adapter = new LocalDemoDataAdapter();
    await adapter.settleReservation("demo-reservation", "purchased");
    const state = adapter.getSnapshot();
    const stroller = state.items.find((item) => item.id === "stroller")!;
    expect(stroller.quantityReserved).toBe(0);
    expect(stroller.quantityPurchased).toBe(1);
    expect(stroller.status).toBe("purchased");
    expect(state.reservations.find((r) => r.id === "demo-reservation")?.purchasedAt).toBeTruthy();
    await expect(adapter.settleReservation("demo-reservation", "cancelled")).rejects.toThrow(
      /already been handled/,
    );
  });

  it("tracks thank-yous and favor completion", async () => {
    const adapter = new LocalDemoDataAdapter();
    await adapter.setReservationThanked("demo-purchase", true);
    expect(
      adapter.getSnapshot().reservations.find((r) => r.id === "demo-purchase")?.thankedAt,
    ).toBeTruthy();
    await adapter.claimFavor("meal", { name: "Helper" });
    await adapter.setFavorStatus("meal", "open", adapter.getSnapshot().favorClaims[0].id);
    const state = adapter.getSnapshot();
    expect(state.favors.find((favor) => favor.id === "meal")?.status).toBe("open");
    expect(state.favorClaims[0].status).toBe("cancelled");
  });

  it("serves the admin-edited shipping address to guests", async () => {
    const adapter = new LocalDemoDataAdapter();
    await adapter.saveShippingAddress({ recipient: "New Name", lines: ["1 Test Way"] });
    await expect(adapter.revealAddress({ name: "Guest" })).resolves.toEqual({
      recipient: "New Name",
      lines: ["1 Test Way"],
    });
  });

  it("stores demo photos inline and resolves them unchanged", async () => {
    const adapter = new LocalDemoDataAdapter();
    const uploaded = await adapter.uploadImage(
      "milestones",
      new Blob(["pixels"], { type: "image/webp" }),
    );
    expect(uploaded.path.startsWith("data:image/webp")).toBe(true);
    await expect(adapter.resolveImage(uploaded.path)).resolves.toBe(uploaded.path);
  });

  it("refuses claims on hidden gifts", async () => {
    const adapter = new LocalDemoDataAdapter();
    const carrier = adapter.getSnapshot().items.find((item) => item.id === "carrier")!;
    await adapter.upsertGift({ ...carrier, status: "hidden" });
    await expect(adapter.reserveGift("carrier", { name: "Guest" })).rejects.toThrow();
  });

  it("keeps a favor's live status when an admin saves a stale edit", async () => {
    const adapter = new LocalDemoDataAdapter();
    const stale = adapter.getSnapshot().favors.find((favor) => favor.id === "meal")!;
    await adapter.claimFavor("meal", { name: "Helper" });
    await adapter.upsertFavor({ ...stale, title: "Bring soup" });
    const saved = adapter.getSnapshot().favors.find((favor) => favor.id === "meal")!;
    expect(saved.title).toBe("Bring soup");
    expect(saved.status).toBe("claimed");
  });

  it("refuses a stale reopen that would cancel a claim the admin never saw", async () => {
    const adapter = new LocalDemoDataAdapter();
    await adapter.claimFavor("meal", { name: "First" });
    const seen = adapter.getSnapshot().favorClaims[0].id;
    await adapter.setFavorStatus("meal", "open", seen);
    await adapter.claimFavor("meal", { name: "Second" });
    await expect(adapter.setFavorStatus("meal", "open", seen)).rejects.toThrow(/just claimed/);
    const live = adapter.getSnapshot().favorClaims.find((claim) => claim.giverName === "Second");
    expect(live?.status).toBe("claimed");
  });
});
