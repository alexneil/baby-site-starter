import { Navigate, Route, Routes } from "react-router-dom";
import { SiteLayout } from "./components/SiteLayout";
import { useData } from "./data/context";
import { AdminPage } from "./features/admin/AdminPage";
import { GatePage } from "./features/gate/GatePage";
import { HomePage } from "./features/home/HomePage";
import { RegistryPage } from "./features/registry/RegistryPage";
import { ShowerPage } from "./features/shower/ShowerPage";

function Protected({ children }: { children: React.ReactNode }) {
  const { state } = useData();
  if (!state.ready) return <main className="loading-screen">Finding the trail…</main>;
  if (state.mode === "firebase" && state.role === "anonymous") return <GatePage />;
  return children;
}

function DisabledPage({ label }: { label: string }) {
  return (
    <main className="page-shell empty-page">
      <span className="eyebrow">taking a breather</span>
      <h1>{label} is not available right now.</h1>
      <a className="button primary" href="/">
        Back home
      </a>
    </main>
  );
}

export function App() {
  const { state } = useData();
  const features = state.config.features;

  return (
    <SiteLayout>
      <Routes>
        <Route
          path="/"
          element={
            features.home ? (
              <Protected>
                <HomePage />
              </Protected>
            ) : (
              <DisabledPage label="Home" />
            )
          }
        />
        <Route
          path="/registry"
          element={features.registry ? <RegistryPage /> : <DisabledPage label="The registry" />}
        />
        <Route
          path="/shower"
          element={
            features.shower ? (
              <Protected>
                <ShowerPage />
              </Protected>
            ) : (
              <DisabledPage label="The shower page" />
            )
          }
        />
        <Route path="/admin" element={<AdminPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </SiteLayout>
  );
}
