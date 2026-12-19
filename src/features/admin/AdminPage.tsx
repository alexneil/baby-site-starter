import { useState } from "react";
import { Field } from "../../components/Field";
import { useData } from "../../data/context";
import { FavorsPanel, FundsPanel, MilestonesPanel } from "./ContentPanels";
import { GiftsPanel } from "./GiftsPanel";
import { GuestbookPanel, ReservationsPanel, RsvpPanel, ThankYouPanel } from "./RecordsPanels";
import { AddressPanel, SettingsPanel } from "./SettingsPanel";
import { useToast } from "./use-toast";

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

const TABS = [
  { id: "gifts", label: "Gifts" },
  { id: "reservations", label: "Reservations" },
  { id: "thanks", label: "Thank-yous" },
  { id: "funds", label: "Funds & favors" },
  { id: "milestones", label: "Milestones" },
  { id: "guestbook", label: "Guestbook" },
  { id: "rsvps", label: "RSVPs" },
  { id: "settings", label: "Settings" },
] as const;

type TabId = (typeof TABS)[number]["id"];

export function AdminPage() {
  const { adapter, state } = useData();
  const [tab, setTab] = useState<TabId>("gifts");
  const { toast, view: toastView } = useToast();
  if (state.role !== "admin") return <Login />;

  const attending = state.rsvps
    .filter((rsvp) => rsvp.attending)
    .reduce((sum, rsvp) => sum + 1 + rsvp.guestCount, 0);
  const toThank = state.reservations.filter(
    (reservation) => reservation.status === "purchased" && !reservation.thankedAt,
  ).length;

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
          <span>Thank-yous</span>
          <strong>{toThank}</strong>
          <small>still to send</small>
        </article>
        <article>
          <span>Shower guests</span>
          <strong>{attending}</strong>
          <small>{state.rsvps.length} responses</small>
        </article>
      </section>

      <nav className="admin-tabs" aria-label="Dashboard sections">
        {TABS.map((entry) => (
          <button
            key={entry.id}
            type="button"
            className={tab === entry.id ? "active" : ""}
            aria-current={tab === entry.id ? "page" : undefined}
            onClick={() => setTab(entry.id)}
          >
            {entry.label}
          </button>
        ))}
      </nav>

      <div className="admin-grid">
        {tab === "gifts" && <GiftsPanel toast={toast} />}
        {tab === "reservations" && <ReservationsPanel toast={toast} />}
        {tab === "thanks" && <ThankYouPanel toast={toast} />}
        {tab === "funds" && (
          <>
            <FundsPanel toast={toast} />
            <FavorsPanel toast={toast} />
          </>
        )}
        {tab === "milestones" && <MilestonesPanel toast={toast} />}
        {tab === "guestbook" && <GuestbookPanel toast={toast} />}
        {tab === "rsvps" && <RsvpPanel toast={toast} />}
        {tab === "settings" && (
          <>
            <SettingsPanel toast={toast} />
            <AddressPanel toast={toast} />
          </>
        )}
      </div>
      {toastView}
    </main>
  );
}
