import { describe, expect, it } from "vitest";
import { csvCell, toCsv } from "../src/lib/csv";

describe("CSV export", () => {
  it("quotes every cell and doubles embedded quotes", () => {
    expect(csvCell('She said "hi"')).toBe('"She said ""hi"""');
    expect(csvCell(undefined)).toBe('""');
    expect(csvCell(3)).toBe('"3"');
  });

  it("neutralizes spreadsheet formulas, including after leading whitespace", () => {
    for (const payload of ["=HYPERLINK(1)", "+1", "-1", "@SUM(A1)", "\t=1", "  =1", "\r=1"]) {
      expect(csvCell(payload).startsWith(`"'`)).toBe(true);
    }
    expect(csvCell("Aunt Sam")).toBe('"Aunt Sam"');
  });

  it("joins rows with CRLF", () => {
    expect(toCsv([["a", "b"], ["c"]])).toBe('"a","b"\r\n"c"');
  });
});
