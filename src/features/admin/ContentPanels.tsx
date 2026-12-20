import { useState } from "react";
import { Field, Select, TextArea } from "../../components/Field";
import { ImagePicker, StoredImage } from "../../components/ImagePicker";
import { Modal } from "../../components/Modal";
import { useData } from "../../data/context";
import type { Favor, Fund, Milestone } from "../../domain/types";
import { attempt, money, nextSortOrder, type Toast } from "./admin-logic";
import { PanelHeading } from "./shared";

/** Swaps two entries' sortOrder values; used by every reorderable list. */
async function swapOrder<T extends { sortOrder: number }>(
  list: T[],
  index: number,
  offset: number,
  save: (entry: T) => Promise<void>,
) {
  const item = list[index];
  const other = list[index + offset];
  if (!item || !other) return;
  await Promise.all([
    save({ ...item, sortOrder: other.sortOrder }),
    save({ ...other, sortOrder: item.sortOrder }),
  ]);
}

function OrderButtons({
  label,
  index,
  count,
  onMove,
}: {
  label: string;
  index: number;
  count: number;
  onMove: (offset: number) => void;
}) {
  return (
    <>
      <button
        className="text-button"
        type="button"
        aria-label={`Move ${label} up`}
        disabled={index === 0}
        onClick={() => onMove(-1)}
      >
        ↑
      </button>
      <button
        className="text-button"
        type="button"
        aria-label={`Move ${label} down`}
        disabled={index === count - 1}
        onClick={() => onMove(1)}
      >
        ↓
      </button>
    </>
  );
}

/* ---------- Cash funds ---------- */

function FundEditor({
  initial,
  onDone,
  toast,
}: {
  initial: Fund;
  onDone: () => void;
  toast: Toast;
}) {
  const { adapter } = useData();
  const [fund, setFund] = useState(initial);
  const [error, setError] = useState("");
  const set = <K extends keyof Fund>(key: K, value: Fund[K]) => setFund({ ...fund, [key]: value });
  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!fund.title.trim()) return setError("Give the fund a name.");
    if (!/^https:\/\//i.test(fund.paymentUrl.trim()))
      return setError("Use a payment link that starts with https://.");
    const next = {
      ...fund,
      title: fund.title.trim(),
      paymentUrl: fund.paymentUrl.trim(),
      goalAmount: Math.max(0, fund.goalAmount || 0),
      currentAmount: Math.max(0, fund.currentAmount || 0),
    };
    if (await attempt(toast, () => adapter.upsertFund(next), "Fund saved")) onDone();
  };
  return (
    <form className="form-stack" onSubmit={save}>
      <Field label="Fund name" value={fund.title} onChange={(e) => set("title", e.target.value)} />
      <TextArea
        label="Description"
        rows={3}
        value={fund.description}
        onChange={(e) => set("description", e.target.value)}
      />
      <div className="form-pair">
        <Field
          label="Goal ($, 0 for no goal)"
          type="number"
          min={0}
          value={fund.goalAmount}
          onChange={(e) => set("goalAmount", Number(e.target.value))}
        />
        <Field
          label="Raised so far ($)"
          type="number"
          min={0}
          value={fund.currentAmount}
          onChange={(e) => set("currentAmount", Number(e.target.value))}
        />
      </div>
      <div className="form-pair">
        <Field
          label="Payment link"
          type="url"
          placeholder="https://"
          value={fund.paymentUrl}
          onChange={(e) => set("paymentUrl", e.target.value)}
        />
        <Field
          label="Method shown on the button"
          value={fund.method}
          onChange={(e) => set("method", e.target.value)}
        />
      </div>
      {error && <p className="form-error">{error}</p>}
      <button className="button primary">Save fund</button>
    </form>
  );
}

export function FundsPanel({ toast }: { toast: Toast }) {
  const { adapter, state } = useData();
  const [editing, setEditing] = useState<Fund>();
  const funds = [...state.funds].sort((a, b) => a.sortOrder - b.sortOrder);
  return (
    <section className="admin-card">
      <PanelHeading eyebrow="registry" title="Cash funds">
        <button
          className="button primary"
          type="button"
          onClick={() =>
            setEditing({
              id: `fund-${crypto.randomUUID()}`,
              title: "",
              description: "",
              goalAmount: 0,
              currentAmount: 0,
              paymentUrl: "",
              method: "",
              sortOrder: nextSortOrder(state.funds),
            })
          }
        >
          Add fund
        </button>
      </PanelHeading>
      <p className="admin-lead">
        Guests pay through your own link, so update “raised so far” by hand when money arrives.
      </p>
      <div className="admin-table">
        {funds.map((fund, index) => (
          <article key={fund.id}>
            <div>
              <strong>{fund.title}</strong>
              <small>
                {fund.goalAmount > 0
                  ? `${money(fund.currentAmount)} of ${money(fund.goalAmount)}`
                  : `${money(fund.currentAmount)} raised, no goal`}{" "}
                · {fund.method}
              </small>
            </div>
            <div className="row-actions">
              <OrderButtons
                label={fund.title}
                index={index}
                count={funds.length}
                onMove={(offset) =>
                  attempt(
                    toast,
                    () => swapOrder(funds, index, offset, (f) => adapter.upsertFund(f)),
                    "Order saved",
                  )
                }
              />
              <button className="text-button" type="button" onClick={() => setEditing(fund)}>
                Edit
              </button>
              <button
                className="text-button danger"
                type="button"
                onClick={() => {
                  if (window.confirm(`Delete “${fund.title}”?`))
                    void attempt(toast, () => adapter.deleteFund(fund.id), "Fund deleted");
                }}
              >
                Delete
              </button>
            </div>
          </article>
        ))}
        {!funds.length && <p>No funds yet.</p>}
      </div>
      {editing && (
        <Modal title={editing.title || "Add a fund"} onClose={() => setEditing(undefined)}>
          <FundEditor initial={editing} onDone={() => setEditing(undefined)} toast={toast} />
        </Modal>
      )}
    </section>
  );
}

/* ---------- Help & favors ---------- */

export function FavorsPanel({ toast }: { toast: Toast }) {
  const { adapter, state } = useData();
  const [editing, setEditing] = useState<Favor>();
  const favors = [...state.favors].sort((a, b) => a.sortOrder - b.sortOrder);
  // The newest live claim wins, so a reopened and re-claimed favor shows the
  // current helper rather than whoever completed it last time.
  const claimFor = (favorId: string) =>
    state.favorClaims
      .filter(
        (claim) =>
          claim.favorId === favorId && (claim.status === "claimed" || claim.status === "completed"),
      )
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];
  const saveEdit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!editing?.title.trim()) return;
    const next = {
      ...editing,
      title: editing.title.trim(),
      description: editing.description.trim(),
    };
    if (await attempt(toast, () => adapter.upsertFavor(next), "Favor saved")) setEditing(undefined);
  };
  return (
    <section className="admin-card">
      <PanelHeading eyebrow="registry" title="Help & favors">
        <button
          className="button primary"
          type="button"
          onClick={() =>
            setEditing({
              id: `favor-${crypto.randomUUID()}`,
              title: "",
              description: "",
              status: "open",
              sortOrder: nextSortOrder(state.favors),
            })
          }
        >
          Add favor
        </button>
      </PanelHeading>
      <div className="admin-table">
        {favors.map((favor, index) => {
          const claim = claimFor(favor.id);
          return (
            <article key={favor.id}>
              <div>
                <strong>{favor.title}</strong>
                <small>{favor.description}</small>
                {claim && (
                  <small>
                    {favor.status === "completed" ? "Done by" : "Claimed by"} {claim.giverName}
                    {claim.giverEmail ? ` · ${claim.giverEmail}` : ""}
                    {claim.note ? ` · “${claim.note}”` : ""}
                  </small>
                )}
              </div>
              <span className={`status-pill ${favor.status}`}>{favor.status}</span>
              <div className="row-actions">
                {favor.status === "claimed" && (
                  <button
                    className="text-button"
                    type="button"
                    onClick={() =>
                      attempt(
                        toast,
                        () => adapter.setFavorStatus(favor.id, "completed", claim?.id),
                        "Marked done",
                      )
                    }
                  >
                    Complete
                  </button>
                )}
                {favor.status !== "open" && (
                  <button
                    className="text-button"
                    type="button"
                    onClick={() =>
                      attempt(
                        toast,
                        () => adapter.setFavorStatus(favor.id, "open", claim?.id),
                        "Reopened",
                      )
                    }
                  >
                    Reopen
                  </button>
                )}
                <OrderButtons
                  label={favor.title}
                  index={index}
                  count={favors.length}
                  onMove={(offset) =>
                    attempt(
                      toast,
                      () => swapOrder(favors, index, offset, (f) => adapter.upsertFavor(f)),
                      "Order saved",
                    )
                  }
                />
                <button className="text-button" type="button" onClick={() => setEditing(favor)}>
                  Edit
                </button>
                <button
                  className="text-button danger"
                  type="button"
                  onClick={() => {
                    if (window.confirm(`Delete “${favor.title}”?`))
                      void attempt(toast, () => adapter.deleteFavor(favor.id), "Favor deleted");
                  }}
                >
                  Delete
                </button>
              </div>
            </article>
          );
        })}
        {!favors.length && <p>No favors yet. Add one to offer a way to help.</p>}
      </div>
      {editing && (
        <Modal title={editing.title || "Add a favor"} onClose={() => setEditing(undefined)}>
          <form className="form-stack" onSubmit={saveEdit}>
            <Field
              label="Favor"
              value={editing.title}
              onChange={(e) => setEditing({ ...editing, title: e.target.value })}
            />
            <TextArea
              label="Description"
              rows={3}
              value={editing.description}
              onChange={(e) => setEditing({ ...editing, description: e.target.value })}
            />
            <button className="button primary" disabled={!editing.title.trim()}>
              Save favor
            </button>
          </form>
        </Modal>
      )}
    </section>
  );
}

/* ---------- Milestones ---------- */

function MilestoneEditor({
  initial,
  onDone,
  toast,
}: {
  initial: Milestone;
  onDone: () => void;
  toast: Toast;
}) {
  const { adapter } = useData();
  const [milestone, setMilestone] = useState(initial);
  const set = <K extends keyof Milestone>(key: K, value: Milestone[K]) =>
    setMilestone({ ...milestone, [key]: value });
  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    const next = {
      ...milestone,
      when: milestone.when.trim(),
      title: milestone.title.trim(),
      body: milestone.body.trim(),
    };
    if (await attempt(toast, () => adapter.upsertMilestone(next), "Milestone saved")) onDone();
  };
  return (
    <form className="form-stack" onSubmit={save}>
      <div className="form-pair">
        <Field
          label="When"
          placeholder="Week 20"
          value={milestone.when}
          onChange={(e) => set("when", e.target.value)}
        />
        <Select
          label="State"
          value={milestone.state}
          options={[
            { value: "done", label: "Done" },
            { value: "upcoming", label: "Upcoming" },
          ]}
          onChange={(e) => set("state", e.target.value as Milestone["state"])}
        />
      </div>
      <Field label="Title" value={milestone.title} onChange={(e) => set("title", e.target.value)} />
      <TextArea
        label="Story"
        rows={4}
        value={milestone.body}
        onChange={(e) => set("body", e.target.value)}
      />
      <ImagePicker
        label="Photo (visible only after the family word)"
        folder="milestones"
        value={milestone.imagePath ? { path: milestone.imagePath } : undefined}
        onChange={(image) => set("imagePath", image?.path)}
      />
      <button className="button primary" disabled={!milestone.title.trim()}>
        Save milestone
      </button>
    </form>
  );
}

export function MilestonesPanel({ toast }: { toast: Toast }) {
  const { adapter, state } = useData();
  const [editing, setEditing] = useState<Milestone>();
  const milestones = [...state.milestones].sort((a, b) => a.sortOrder - b.sortOrder);
  return (
    <section className="admin-card">
      <PanelHeading eyebrow="home page" title="Journey milestones">
        <button
          className="button primary"
          type="button"
          onClick={() =>
            setEditing({
              id: `milestone-${crypto.randomUUID()}`,
              when: "",
              title: "",
              body: "",
              state: "upcoming",
              sortOrder: nextSortOrder(state.milestones),
            })
          }
        >
          Add milestone
        </button>
      </PanelHeading>
      <div className="admin-table">
        {milestones.map((milestone, index) => (
          <article key={milestone.id} className="admin-row-media">
            <div className="admin-thumb" aria-hidden="true">
              {milestone.imagePath ? (
                <StoredImage path={milestone.imagePath} alt="" />
              ) : (
                <span>{String(index + 1).padStart(2, "0")}</span>
              )}
            </div>
            <div>
              <strong>{milestone.title}</strong>
              <small>
                {milestone.when} · {milestone.state}
              </small>
            </div>
            <div className="row-actions">
              <OrderButtons
                label={milestone.title}
                index={index}
                count={milestones.length}
                onMove={(offset) =>
                  attempt(
                    toast,
                    () => swapOrder(milestones, index, offset, (m) => adapter.upsertMilestone(m)),
                    "Order saved",
                  )
                }
              />
              <button className="text-button" type="button" onClick={() => setEditing(milestone)}>
                Edit
              </button>
              <button
                className="text-button danger"
                type="button"
                onClick={() => {
                  if (window.confirm(`Delete “${milestone.title}”?`))
                    void attempt(
                      toast,
                      () => adapter.deleteMilestone(milestone.id),
                      "Milestone deleted",
                    );
                }}
              >
                Delete
              </button>
            </div>
          </article>
        ))}
        {!milestones.length && <p>No milestones yet.</p>}
      </div>
      {editing && (
        <Modal title={editing.title || "Add a milestone"} onClose={() => setEditing(undefined)}>
          <MilestoneEditor initial={editing} onDone={() => setEditing(undefined)} toast={toast} />
        </Modal>
      )}
    </section>
  );
}
