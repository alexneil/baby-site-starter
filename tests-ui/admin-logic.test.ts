import { describe, expect, it } from "vitest";
import { DEMO_STATE } from "../src/config/defaults";
import {
  blankGift,
  draftToGift,
  parseAgenda,
  thankYouRows,
  toDraft,
} from "../src/features/admin/admin-logic";

describe("admin gift editor", () => {
  it("never lets the wanted quantity drop below what guests already claimed", () => {
    const gift = { ...blankGift(1), title: "Crib", quantityReserved: 1, quantityPurchased: 2 };
    const saved = draftToGift({ ...toDraft(gift), quantityWanted: "1" });
    expect(saved.quantityWanted).toBe(3);
    expect(saved.status).toBe("reserved");
  });

  it("treats a blank price as any amount and honors the hidden switch", () => {
    const saved = draftToGift({
      ...toDraft({ ...blankGift(1), title: "Gift" }),
      price: "",
      hidden: true,
    });
    expect(saved.price).toBeUndefined();
    expect(saved.status).toBe("hidden");
  });
});

describe("thank-you export", () => {
  it("lists only purchases, with the gift title and thanked state", () => {
    const rows = thankYouRows(DEMO_STATE.items, DEMO_STATE.reservations);
    expect(rows).toHaveLength(2);
    expect(rows[1][0]).toBe("Merino sleep sack");
    expect(rows[1][6]).toBe("no");
  });
});

describe("shower agenda editor", () => {
  it("parses time | label lines and keeps label-only lines", () => {
    expect(parseAgenda("2:00 | Doors open\n\nCake | and | candles\nToast")).toEqual([
      { time: "2:00", label: "Doors open" },
      { time: "Cake", label: "and | candles" },
      { time: "", label: "Toast" },
    ]);
  });
});
