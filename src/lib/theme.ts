/**
 * Light/dark preference. index.html runs an inline copy of `initialTheme`
 * before the app loads, so the saved (or OS) theme paints on the first frame.
 */
export type Theme = "light" | "dark";
export const THEME_KEY = "baby-site-theme";

export function initialTheme(stored: string | null, prefersDark: boolean): Theme {
  if (stored === "light" || stored === "dark") return stored;
  return prefersDark ? "dark" : "light";
}

function storedTheme(): string | null {
  try {
    return localStorage.getItem(THEME_KEY);
  } catch {
    // Storage blocked: fall back to the OS preference.
    return null;
  }
}

/** True once the visitor has picked a theme with the toggle. */
export function hasSavedTheme(): boolean {
  const stored = storedTheme();
  return stored === "light" || stored === "dark";
}

export function readTheme(): Theme {
  const stored = storedTheme();
  const prefersDark =
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-color-scheme: dark)").matches;
  return initialTheme(stored, prefersDark);
}

export function applyTheme(theme: Theme, persist = true): void {
  document.documentElement.dataset.theme = theme;
  if (!persist) return;
  try {
    localStorage.setItem(THEME_KEY, theme);
  } catch {
    // Not persisted in private mode; the choice still applies to this visit.
  }
}
