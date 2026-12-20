/**
 * Returns the URL only if it is an absolute http(s) link, so stored data
 * (an import, a console edit, a typo) can never render a javascript: href.
 */
export function safeHref(raw: string | undefined): string | undefined {
  if (!raw) return undefined;
  try {
    const url = new URL(raw.trim());
    return url.protocol === "https:" || url.protocol === "http:" ? url.toString() : undefined;
  } catch {
    return undefined;
  }
}
