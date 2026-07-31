import { createContext, useContext, useMemo, useSyncExternalStore, type ReactNode } from "react";
import { createAdapter } from "./create-adapter";
import type { SiteDataAdapter } from "./adapter";

// The adapter is intentionally process-stable so useSyncExternalStore sees a
// single external source across route changes and React Strict Mode remounts.
const adapter = createAdapter();
const DataContext = createContext<SiteDataAdapter>(adapter);

export function DataProvider({ children }: { children: ReactNode }) {
  const value = useMemo(() => adapter, []);
  return <DataContext.Provider value={value}>{children}</DataContext.Provider>;
}

export function useData() {
  const dataAdapter = useContext(DataContext);
  const state = useSyncExternalStore(
    dataAdapter.subscribe,
    dataAdapter.getSnapshot,
    dataAdapter.getSnapshot,
  );
  return { adapter: dataAdapter, state };
}
