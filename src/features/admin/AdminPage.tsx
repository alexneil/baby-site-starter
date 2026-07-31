import { useState } from "react";
import { Field } from "../../components/Field";
import { useData } from "../../data/context";
import type { RegistryItem, SiteConfig } from "../../domain/types";

function Login() {
  const { adapter, state } = useData();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    try {
      await adapter.signInAdmin(email, password);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not sign in.");
    }
  };
  return (
    <main className="gate-page topo-panel">
      <div className="admin-login">
        <span className="eyebrow">parents only</span>
        <h1>Admin trailhead</h1>
        {state.mode === "demo" ? (
          <button
            className="button primary"
            onClick={() => adapter.signInAdmin("demo@example.com", "demo")}
          >
            Enter the fictional dashboard
          </button>
        ) : (
          <form className="form-stack" onSubmit={submit}>
            <Field
              label="Email"
              type="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
            />
            <Field
              label="Password"
              type="password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
            />
            {error && <p className="form-error">{error}</p>}
            <button className="button primary">Sign in</button>
          </form>
        )}
      </div>
    </main>
  );
}

function SettingsPanel() {
  const { adapter, state } = useData();
  const [config, setConfig] = useState<SiteConfig>(state.config);
  const [saved, setSaved] = useState(false);
  const update = <K extends keyof SiteConfig>(key: K, value: SiteConfig[K]) =>
    setConfig({ ...config, [key]: value });
  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    await adapter.saveConfig(config);
    setSaved(true);
    setTimeout(() => setSaved(false), 1800);
  };
  return (
    <section className="admin-card">
      <div className="admin-section-heading">
        <div>
          <span className="eyebrow">configuration</span>
          <h2>Site settings</h2>
        </div>
        <span className="save-state">{saved ? "Saved" : ""}</span>
      </div>
      <form className="admin-form" onSubmit={save}>
        <Field
          label="Site name"
          value={config.siteName}
          onChange={(event) => update("siteName", event.target.value)}
        />
        <Field
          label="Baby nickname"
          value={config.babyNickname}
          onChange={(event) => update("babyNickname", event.target.value)}
        />
        <Field
          label="Due date"
          type="date"
          value={config.dueDate}
          onChange={(event) => update("dueDate", event.target.value)}
        />
        <Field
          label="Accent color"
          type="color"
          value={config.theme.accent}
          onChange={(event) => update("theme", { ...config.theme, accent: event.target.value })}
        />
        <div className="feature-switches">
          {Object.entries(config.features).map(([key, value]) => (
            <label key={key}>
              <input
                type="checkbox"
                checked={value}
                onChange={(event) =>
                  update("features", { ...config.features, [key]: event.target.checked })
                }
              />
              <span>{key}</span>
            </label>
          ))}
        </div>
        <button className="button primary">Save settings</button>
      </form>
    </section>
  );
}

function GiftsPanel() {
  const { adapter, state } = useData();
  const addGift = async () => {
    const next = state.items.length + 1;
    const gift: RegistryItem = {
      id: `gift-${crypto.randomUUID()}`,
      title: `New registry gift ${next}`,
      retailerName: "Add a retailer",
      category: "Nursery",
      priority: "nice_to_have",
      quantityWanted: 1,
      quantityReserved: 0,
      quantityPurchased: 0,
      secondhandOk: true,
      groupGift: false,
      status: "available",
      sortOrder: next,
    };
    await adapter.upsertGift(gift);
  };
  return (
    <section className="admin-card">
      <div className="admin-section-heading">
        <div>
          <span className="eyebrow">inventory</span>
          <h2>Registry gifts</h2>
        </div>
        <button className="button" onClick={addGift}>
          Add starter gift
        </button>
      </div>
      <div className="admin-table">
        {state.items.map((item) => (
          <article key={item.id}>
            <div>
              <strong>{item.title}</strong>
              <small>
                {item.category} · {item.status}
              </small>
            </div>
            <span>
              {item.quantityPurchased}/{item.quantityWanted} purchased
            </span>
            <button className="text-button danger" onClick={() => adapter.deleteGift(item.id)}>
              Delete
            </button>
          </article>
        ))}
      </div>
    </section>
  );
}

export function AdminPage() {
  const { adapter, state } = useData();
  if (state.role !== "admin") return <Login />;
  const attending = state.rsvps
    .filter((rsvp) => rsvp.attending)
    .reduce((sum, rsvp) => sum + 1 + rsvp.guestCount, 0);
  return (
    <main className="admin-page">
      <div className="admin-header">
        <div>
          <span className="eyebrow">private dashboard</span>
          <h1>Family site admin</h1>
        </div>
        <button className="button" onClick={() => adapter.signOut()}>
          Sign out
        </button>
      </div>
      <section className="stat-grid">
        <article>
          <span>Gifts</span>
          <strong>{state.items.length}</strong>
          <small>
            {state.items.filter((item) => item.status === "purchased").length} purchased
          </small>
        </article>
        <article>
          <span>Reservations</span>
          <strong>
            {state.reservations.filter((reservation) => reservation.status === "reserved").length}
          </strong>
          <small>active now</small>
        </article>
        <article>
          <span>Shower guests</span>
          <strong>{attending}</strong>
          <small>{state.rsvps.length} responses</small>
        </article>
        <article>
          <span>Guestbook</span>
          <strong>{state.notes.length}</strong>
          <small>trail notes</small>
        </article>
      </section>
      <div className="admin-grid">
        <SettingsPanel />
        <GiftsPanel />
        <section className="admin-card">
          <div className="admin-section-heading">
            <div>
              <span className="eyebrow">private records</span>
              <h2>Recent responses</h2>
            </div>
          </div>
          <div className="admin-table">
            {state.rsvps.map((rsvp) => (
              <article key={rsvp.id}>
                <div>
                  <strong>{rsvp.name}</strong>
                  <small>{rsvp.email}</small>
                </div>
                <span>{rsvp.attending ? `Attending +${rsvp.guestCount}` : "Not attending"}</span>
              </article>
            ))}
            {!state.rsvps.length && <p>No RSVPs yet.</p>}
          </div>
        </section>
        <section className="admin-card">
          <div className="admin-section-heading">
            <div>
              <span className="eyebrow">thank-yous</span>
              <h2>Gift reservations</h2>
            </div>
          </div>
          <div className="admin-table">
            {state.reservations.map((reservation) => (
              <article key={reservation.id}>
                <div>
                  <strong>{reservation.giverName}</strong>
                  <small>{reservation.giverEmail || "No email"}</small>
                </div>
                <span>{reservation.status}</span>
              </article>
            ))}
            {!state.reservations.length && <p>No reservations yet.</p>}
          </div>
        </section>
      </div>
    </main>
  );
}
