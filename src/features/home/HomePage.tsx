import { useMemo, useState } from "react";
import { Field, TextArea } from "../../components/Field";
import { Modal } from "../../components/Modal";
import { StoredImage } from "../../components/ImagePicker";
import { useData } from "../../data/context";
import { useGuestIdentity } from "../../lib/guest-identity";

function timeline(dueDate: string) {
  const due = new Date(`${dueDate}T12:00:00`);
  const days = Math.max(0, Math.ceil((due.getTime() - Date.now()) / 864e5));
  const week = Math.min(40, Math.max(1, 40 - Math.ceil(days / 7)));
  const fruitSizes: Array<[number, string]> = [
    [8, "blueberry"],
    [12, "lime"],
    [16, "avocado"],
    [20, "banana"],
    [24, "ear of corn"],
    [28, "eggplant"],
    [32, "pineapple"],
    [36, "head of romaine"],
    [40, "watermelon"],
  ];
  const fruit = fruitSizes.reverse().find(([number]) => week >= number)?.[1] ?? "poppy seed";
  return { days, week, fruit };
}

function GuestbookForm({ onClose }: { onClose: () => void }) {
  const { adapter } = useData();
  const { identity, remember } = useGuestIdentity();
  const [name, setName] = useState(identity?.name ?? "");
  const [body, setBody] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      await adapter.addGuestbookNote({ name, body });
      remember({ name });
      onClose();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not save your note.");
    } finally {
      setBusy(false);
    }
  };
  return (
    <form className="form-stack" onSubmit={submit}>
      <Field
        label="Your name"
        value={name}
        onChange={(event) => setName(event.target.value)}
        maxLength={80}
      />
      <TextArea
        label="Your note"
        value={body}
        onChange={(event) => setBody(event.target.value)}
        maxLength={500}
        rows={4}
      />
      {error && <p className="form-error">{error}</p>}
      <button className="button primary" disabled={busy || !name.trim() || !body.trim()}>
        {busy ? "Signing…" : "Sign the trail register"}
      </button>
    </form>
  );
}

export function HomePage() {
  const { state } = useData();
  const [guestbookOpen, setGuestbookOpen] = useState(false);
  const config = state.config;
  const progress = useMemo(() => timeline(config.dueDate), [config.dueDate]);

  return (
    <main>
      <section className="home-hero topo-panel">
        <div className="hero-inner">
          <span className="eyebrow">{config.familyLabel} · field notes</span>
          <h1>{config.babyNickname}</h1>
          <p className="hero-subtitle">{config.subtitle}</p>
          <div className="countdown" aria-label={`${progress.days} days until the due date`}>
            <strong>{progress.days}</strong>
            <span>days until the next great adventure</span>
          </div>
          <a className="text-link" href="#this-week">
            See where we are ↓
          </a>
        </div>
      </section>

      <section id="this-week" className="section-shell split-feature">
        <div>
          <span className="eyebrow">week {progress.week}</span>
          <h2>This week, about the size of a {progress.fruit}.</h2>
        </div>
        <p>{config.welcomeMessage}</p>
      </section>

      <section className="section-shell">
        <div className="section-heading">
          <span className="eyebrow">the journey</span>
          <h2>Small moments on the way to hello.</h2>
        </div>
        <div className="timeline">
          {state.milestones.map((milestone, index) => (
            <article className={`timeline-card ${milestone.state}`} key={milestone.id}>
              <span className="timeline-number">{String(index + 1).padStart(2, "0")}</span>
              {milestone.imagePath && (
                <StoredImage
                  className="timeline-photo"
                  path={milestone.imagePath}
                  alt={milestone.title}
                />
              )}
              <p className="eyebrow">{milestone.when}</p>
              <h3>{milestone.title}</h3>
              <p>{milestone.body}</p>
            </article>
          ))}
        </div>
      </section>

      {config.features.guestbook && (
        <section className="guestbook-section">
          <div className="section-shell">
            <div className="section-heading row-heading">
              <div>
                <span className="eyebrow">the trail register</span>
                <h2>Leave a note for the road ahead.</h2>
              </div>
              <button
                className="button primary"
                type="button"
                onClick={() => setGuestbookOpen(true)}
              >
                Add your note
              </button>
            </div>
            <div className="note-grid">
              {state.notes.map((note) => (
                <blockquote key={note.id}>
                  <p>“{note.body}”</p>
                  <cite>— {note.name}</cite>
                </blockquote>
              ))}
            </div>
          </div>
        </section>
      )}

      {guestbookOpen && (
        <Modal title="Leave a little trail note" onClose={() => setGuestbookOpen(false)}>
          <GuestbookForm onClose={() => setGuestbookOpen(false)} />
        </Modal>
      )}
    </main>
  );
}
