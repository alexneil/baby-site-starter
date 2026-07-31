import type { SiteDataAdapter } from "./adapter";
import { FirebaseProxyDataAdapter } from "./firebase-proxy";
import { LocalDemoDataAdapter } from "./local-demo";

export function createAdapter(): SiteDataAdapter {
  return import.meta.env.VITE_DATA_MODE === "firebase"
    ? new FirebaseProxyDataAdapter()
    : new LocalDemoDataAdapter();
}
