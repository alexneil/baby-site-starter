import { useState } from "react";
import { Field, TextArea } from "../../components/Field";
import { useData } from "../../data/context";
import type { RsvpInput } from "../../domain/types";
import { useGuestIdentity } from "../../lib/guest-identity";

const EMPTY_RSVP: RsvpInput = {
  name: "",
  email: "",
  phone: "",
  attending: true,
  guestCount: 0,
  dietary: "",
  note: "",
};

export function ShowerPage() {
  const { adapter, state } = useData();
  const { identity, remember } = useGuestIdentity();
  // Prefill visible fields rather than hiding them: the RSVP email is required.
  const [input, setInput] = useState<RsvpInput>(() => ({
    ...EMPTY_RSVP,
    name: identity?.name ?? "",
    email: identity?.email ?? "",
  }));
  const [done, setDone] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const shower = state.config.shower;

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      await adapter.submitRsvp(input);
      remember({ name: input.name, email: input.email });
      setDone(true);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not save your RSVP.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <main>
      <section className="shower-hero topo-panel">
        <div className="hero-inner">
          <span className="eyebrow">save the date</span>
          <h1>{shower.title}</h1>
          <p className="hero-subtitle">{shower.welcome}</p>
          <div className="event-meta">
            <article>
              <span className="eyebrow">when</span>
              <strong>{shower.date}</strong>
              <small>{shower.time}</small>
            </article>
            <article>
              <span className="eyebrow">where</span>
              <strong>{shower.venueName}</strong>
              <small>{shower.venueLines.join(" · ")}</small>
            </article>
          </div>
        </div>
      </section>

      <section className="section-shell shower-grid">
        <div>
          <div className="section-heading">
            <span className="eyebrow">the afternoon</span>
            <h2>No formal program. Just a few good moments.</h2>
          </div>
          <ol className="agenda-list">
            {shower.agenda.map((entry) => (
              <li key={`${entry.time}-${entry.label}`}>
                <time>{entry.time}</time>
                <span>{entry.label}</span>
              </li>
            ))}
          </ol>
        </div>
        <div className="rsvp-panel">
          <span className="eyebrow">rsvp</span>
          <h2>{done ? "You’re on the list." : "Will we see you there?"}</h2>
          {done ? (
            <div className="confirmation">
              <span className="confirmation-mark">✓</span>
              <p>
                {input.attending
                  ? `We saved a spot for you${input.guestCount ? ` and ${input.guestCount} guest${input.guestCount > 1 ? "s" : ""}` : ""}.`
                  : "Thanks for letting the hosts know."}
              </p>
              <button
                className="text-button"
                type="button"
                onClick={() => {
                  setInput(EMPTY_RSVP);
                  setDone(false);
                }}
              >
                Send another response
              </button>
            </div>
          ) : (
            <form className="form-stack" onSubmit={submit}>
              <Field
                label="Your name"
                value={input.name}
                onChange={(event) => setInput({ ...input, name: event.target.value })}
              />
              <div className="form-pair">
                <Field
                  label="Email"
                  type="email"
                  value={input.email}
                  onChange={(event) => setInput({ ...input, email: event.target.value })}
                />
                <Field
                  label="Phone (optional)"
                  type="tel"
                  value={input.phone}
                  onChange={(event) => setInput({ ...input, phone: event.target.value })}
                />
              </div>
              <div className="segmented" aria-label="Attendance">
                <button
                  type="button"
                  className={input.attending ? "active" : ""}
                  onClick={() => setInput({ ...input, attending: true })}
                >
                  I’ll be there
                </button>
                <button
                  type="button"
                  className={!input.attending ? "active" : ""}
                  onClick={() => setInput({ ...input, attending: false, guestCount: 0 })}
                >
                  Can’t make it
                </button>
              </div>
              {input.attending && (
                <div className="form-pair">
                  <Field
                    label="Additional guests"
                    type="number"
                    min={0}
                    max={6}
                    value={input.guestCount}
                    onChange={(event) =>
                      setInput({ ...input, guestCount: Number(event.target.value) })
                    }
                  />
                  <Field
                    label="Dietary notes"
                    value={input.dietary}
                    onChange={(event) => setInput({ ...input, dietary: event.target.value })}
                  />
                </div>
              )}
              <TextArea
                label="A note for the hosts (optional)"
                rows={3}
                value={input.note}
                onChange={(event) => setInput({ ...input, note: event.target.value })}
              />
              {error && <p className="form-error">{error}</p>}
              <button
                className="button primary"
                disabled={busy || !input.name.trim() || !input.email.trim()}
              >
                {busy ? "Sending…" : "Send RSVP"}
              </button>
            </form>
          )}
        </div>
      </section>
    </main>
  );
}
