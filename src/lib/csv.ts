/**
 * CSV export helpers for the admin dashboard.
 *
 * Guest-supplied text (names, notes, messages) ends up in these files, and
 * spreadsheet apps execute cells that start with `=`, `+`, `-`, `@`, tab, or
 * carriage return as formulas. Every cell is quoted, and any cell whose first
 * non-space character is one of those triggers is prefixed with an apostrophe
 * so it opens as plain text.
 */
const FORMULA_TRIGGER = /^\s*[=+\-@\t\r]/;

export function csvCell(value: unknown): string {
  let text = value === null || value === undefined ? "" : String(value);
  if (FORMULA_TRIGGER.test(text)) text = `'${text}`;
  return `"${text.replace(/"/g, '""')}"`;
}

export function toCsv(rows: unknown[][]): string {
  return rows.map((row) => row.map(csvCell).join(",")).join("\r\n");
}

export function downloadCsv(rows: unknown[][], filename: string): void {
  // A byte-order mark keeps accented names intact when Excel opens the file.
  const blob = new Blob(["\ufeff", toCsv(rows)], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1_000);
}

export function isoDay(value?: string | null): string {
  return value ? value.slice(0, 10) : "";
}
