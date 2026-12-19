import { useEffect, useState, type ReactNode } from "react";
import { NavLink, useLocation } from "react-router-dom";
import { useData } from "../data/context";
import { applyTheme, hasSavedTheme, readTheme, type Theme } from "../lib/theme";

function DemoBanner() {
  const { adapter, state } = useData();
  const [busy, setBusy] = useState(false);
  if (state.mode !== "demo") return null;
  const reset = async () => {
    setBusy(true);
    await adapter.resetDemo();
    setBusy(false);
  };
  return (
    <aside className="demo-banner" aria-label="Demo notice">
      <span>
        <strong>Fictional demo.</strong> Everything stays in this browser; no email is sent.
      </span>
      <button type="button" onClick={reset} disabled={busy}>
        {busy ? "Resetting…" : "Reset demo"}
      </button>
    </aside>
  );
}

export function SiteLayout({ children }: { children: ReactNode }) {
  const { state } = useData();
  const { pathname } = useLocation();
  const sourceUrl = import.meta.env.VITE_SOURCE_URL;
  const [theme, setTheme] = useState<Theme>(readTheme);
  const dark = theme === "dark";
  // Only an explicit click is saved; until then the site keeps following the OS.
  const toggleTheme = () => {
    const next = dark ? "light" : "dark";
    applyTheme(next);
    setTheme(next);
  };

  useEffect(() => {
    applyTheme(theme, false);
  }, [theme]);

  // Keep following the OS (e.g. sunset auto-switch) until the visitor picks one.
  useEffect(() => {
    if (typeof window.matchMedia !== "function") return;
    const query = window.matchMedia("(prefers-color-scheme: dark)");
    const onChange = (event: MediaQueryListEvent) => {
      if (!hasSavedTheme()) setTheme(event.matches ? "dark" : "light");
    };
    query.addEventListener("change", onChange);
    return () => query.removeEventListener("change", onChange);
  }, []);

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);

  const features = state.config.features;
  return (
    <div style={{ "--accent": state.config.theme.accent } as React.CSSProperties}>
      <DemoBanner />
      <header className="site-nav">
        <NavLink className="brand" to="/" aria-label={`${state.config.siteName} home`}>
          <span className="brand-mark">▲</span>
          <span>{state.config.siteName}</span>
        </NavLink>
        <nav aria-label="Primary navigation">
          {features.home && <NavLink to="/">Home</NavLink>}
          {features.shower && <NavLink to="/shower">Shower</NavLink>}
          {features.registry && <NavLink to="/registry">Registry</NavLink>}
          <button
            className="theme-button"
            type="button"
            aria-label={dark ? "Switch to light mode" : "Switch to dark mode"}
            onClick={toggleTheme}
          >
            {dark ? "Light" : "Dark"}
          </button>
        </nav>
      </header>
      {children}
      <footer className="site-footer">
        <div className="mountain-rule" aria-hidden="true">
          <span>△</span>
          <span>⌁</span>
          <span>△</span>
          <span>⌁</span>
          <span>△</span>
        </div>
        <p>
          Built for the people waiting at the trailhead. <span aria-hidden="true">♥</span>
        </p>
        {features.attribution && (
          <p className="credit">
            Open-source template:{" "}
            {sourceUrl ? <a href={sourceUrl}>Baby Site Starter</a> : "Baby Site Starter"}
          </p>
        )}
      </footer>
    </div>
  );
}
