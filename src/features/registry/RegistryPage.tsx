import { useEffect, useMemo, useState } from "react";
import { Field, TextArea } from "../../components/Field";
import { Modal } from "../../components/Modal";
import { useData } from "../../data/context";
import {
  REGISTRY_SORTS,
  filterRegistryItems,
  fundProgress,
  registryProgress,
  remainingQuantity,
  searchRegistryItems,
  sortRegistryItems,
  type RegistryFilter,
  type RegistrySort,
} from "../../domain/registry";
import type { Fund, GiftInput, RegistryItem } from "../../domain/types";
import { useGuestIdentity, type GuestIdentity } from "../../lib/guest-identity";
import { safeHref } from "../../lib/safe-url";

const VIEW_KEY = "baby-site-starter.registry-view";
type RegistryView = "grid" | "list";

function readView(): RegistryView {
  try {
    return localStorage.getItem(VIEW_KEY) === "list" ? "list" : "grid";
  } catch {
    return "grid";
  }
}

/**
 * Name and email fields that collapse to "Reserving as Sam" once this browser
 * knows the visitor, with a link to change it.
 */
function IdentityFields({
  value,
  onChange,
  verb,
}: {
  value: GuestIdentity;
  onChange: (next: GuestIdentity) => void;
  verb: string;
}) {
  const { identity, forget } = useGuestIdentity();
  const [editing, setEditing] = useState(!identity);
  if (identity && !editing) {
    return (
      <p className="known-guest">
        {verb} as <strong>{identity.name}</strong>
        {identity.email ? ` (${identity.email})` : ""}.{" "}
        <button
          type="button"
          className="text-button"
          onClick={() => {
            forget();
            onChange({ name: "", email: "" });
            setEditing(true);
          }}
        >
          Not you?
        </button>
      </p>
    );
  }
  return (
    <>
      <Field
        label="Your name"
        value={value.name}
        maxLength={80}
        autoComplete="name"
        onChange={(event) => onChange({ ...value, name: event.target.value })}
      />
      <Field
        label="Email (optional)"
        type="email"
        autoComplete="email"
        value={value.email ?? ""}
        onChange={(event) => onChange({ ...value, email: event.target.value })}
      />
    </>
  );
}

function useIdentityInput<T extends GiftInput>(empty: T) {
  const { identity, remember } = useGuestIdentity();
  const [input, setInput] = useState<T>(() => ({
    ...empty,
    name: identity?.name ?? "",
    email: identity?.email ?? "",
  }));
  return { input, setInput, remember };
}

const FILTERS: { id: RegistryFilter; label: string }[] = [
  { id: "all", label: "All gifts" },
  { id: "available", label: "Available" },
  { id: "must-have", label: "Must-haves" },
  { id: "under-25", label: "Under $25" },
  { id: "under-50", label: "Under $50" },
  { id: "secondhand", label: "Secondhand OK" },
  { id: "group", label: "Group gifts" },
];

function GiftForm({ item, onClose }: { item: RegistryItem; onClose: () => void }) {
  const { adapter } = useData();
  const { input, setInput, remember } = useIdentityInput<GiftInput>({
    name: "",
    email: "",
    message: "",
    quantity: 1,
  });
  const [mode, setMode] = useState<"reserve" | "purchase">("reserve");
  const [result, setResult] = useState<{ token: string; reservedUntil?: string }>();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  // One claim covers at most 10 units, matching validation and the callable.
  const max = Math.min(remainingQuantity(item), 10);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const next =
        mode === "reserve"
          ? await adapter.reserveGift(item.id, input)
          : await adapter.purchaseGiftDirectly(item.id, input);
      remember({ name: input.name, email: input.email });
      setResult(next);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not update this gift.");
    } finally {
      setBusy(false);
    }
  };

  // A reservation can expire or be settled elsewhere; say so instead of
  // failing silently and leaving stale buttons.
  const manage = async (action: (token: string) => Promise<void>, token: string) => {
    setBusy(true);
    setError("");
    try {
      await action(token);
      onClose();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not update this reservation.");
    } finally {
      setBusy(false);
    }
  };

  if (result) {
    return (
      <div className="confirmation">
        <span className="confirmation-mark">✓</span>
        <h3>{mode === "reserve" ? "It’s reserved for you." : "Marked purchased—thank you."}</h3>
        <p>
          {mode === "reserve"
            ? "Save these controls or use the link in your confirmation email. Other visitors cannot manage your reservation."
            : "The family’s thank-you tracker has been updated."}
        </p>
        {mode === "reserve" && (
          <div className="button-row">
            <button
              className="button primary"
              type="button"
              disabled={busy}
              onClick={() =>
                manage((token) => adapter.markReservationPurchased(token), result.token)
              }
            >
              I bought it
            </button>
            <button
              className="button"
              type="button"
              disabled={busy}
              onClick={() => manage((token) => adapter.releaseReservation(token), result.token)}
            >
              Release it
            </button>
          </div>
        )}
        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
        <button className="text-button" type="button" onClick={onClose}>
          Done
        </button>
      </div>
    );
  }

  return (
    <form className="form-stack" onSubmit={submit}>
      <div className="segmented" aria-label="Gift action">
        <button
          type="button"
          className={mode === "reserve" ? "active" : ""}
          onClick={() => setMode("reserve")}
        >
          Reserve first
        </button>
        <button
          type="button"
          className={mode === "purchase" ? "active" : ""}
          onClick={() => setMode("purchase")}
        >
          Already bought it
        </button>
      </div>
      <IdentityFields
        verb={mode === "reserve" ? "Reserving" : "Giving"}
        value={input}
        onChange={(next) => setInput({ ...input, ...next })}
      />
      {max > 1 && (
        <Field
          label={`Quantity (up to ${max})`}
          type="number"
          min={1}
          max={max}
          value={input.quantity}
          onChange={(event) => setInput({ ...input, quantity: Number(event.target.value) })}
        />
      )}
      <TextArea
        label="A note (optional)"
        rows={3}
        value={input.message}
        onChange={(event) => setInput({ ...input, message: event.target.value })}
        maxLength={500}
      />
      {error && <p className="form-error">{error}</p>}
      <button className="button primary" disabled={busy || !input.name.trim()}>
        {busy ? "Saving…" : mode === "reserve" ? "Reserve this gift" : "Mark purchased"}
      </button>
    </form>
  );
}

function AddressForm({ onClose }: { onClose: () => void }) {
  const { adapter } = useData();
  const { input, setInput, remember } = useIdentityInput<GiftInput>({ name: "", email: "" });
  const [address, setAddress] = useState<{ recipient: string; lines: string[] }>();
  const [error, setError] = useState("");
  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    try {
      setAddress(await adapter.revealAddress({ name: input.name, email: input.email }));
      remember({ name: input.name, email: input.email });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not show the address.");
    }
  };
  if (address) {
    return (
      <div className="address-card">
        <strong>{address.recipient}</strong>
        {address.lines.map((line) => (
          <span key={line}>{line}</span>
        ))}
        <button className="button" type="button" onClick={onClose}>
          Done
        </button>
      </div>
    );
  }
  return (
    <form className="form-stack" onSubmit={submit}>
      <p className="modal-note">
        The family logs address views so this private detail is not floating around anonymously.
      </p>
      <IdentityFields
        verb="Asking"
        value={input}
        onChange={(next) => setInput({ ...input, ...next })}
      />
      {error && <p className="form-error">{error}</p>}
      <button className="button primary" disabled={!input.name.trim()}>
        Show the address
      </button>
    </form>
  );
}

function FavorForm({ favorId, onClose }: { favorId: string; onClose: () => void }) {
  const { adapter } = useData();
  const { input, setInput, remember } = useIdentityInput<GiftInput>({
    name: "",
    email: "",
    message: "",
  });
  const [error, setError] = useState("");
  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    try {
      await adapter.claimFavor(favorId, input);
      remember({ name: input.name, email: input.email });
      onClose();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not claim that favor.");
    }
  };
  return (
    <form className="form-stack" onSubmit={submit}>
      <IdentityFields
        verb="Helping"
        value={input}
        onChange={(next) => setInput({ ...input, ...next })}
      />
      <TextArea
        label="A note (optional)"
        rows={3}
        value={input.message}
        onChange={(event) => setInput({ ...input, message: event.target.value })}
      />
      {error && <p className="form-error">{error}</p>}
      <button className="button primary" disabled={!input.name.trim()}>
        Claim this favor
      </button>
    </form>
  );
}

function GiftCard({
  item,
  onSelect,
}: {
  item: RegistryItem;
  onSelect: (item: RegistryItem) => void;
}) {
  const remaining = remainingQuantity(item);
  const claimed = item.quantityReserved + item.quantityPurchased;
  return (
    <article className={`gift-card ${item.status}`}>
      <div className="gift-art" aria-hidden="true">
        {item.imageUrl ? (
          <img src={item.imageUrl} alt="" loading="lazy" decoding="async" />
        ) : (
          <span>{item.category.slice(0, 1)}</span>
        )}
      </div>
      <div className="gift-card-body">
        <div className="gift-kicker">
          <span>{item.category}</span>
          <span>{item.status}</span>
        </div>
        <h3>{item.title}</h3>
        <div className="price-row">
          <span>{item.retailerName}</span>
          <strong>{item.price ? `$${item.price}` : "Any amount"}</strong>
        </div>
        <div className="badge-row">
          {item.priority === "must_have" && <span>Must-have</span>}
          {item.secondhandOk && <span>Secondhand OK</span>}
          {item.groupGift && <span>Group gift</span>}
        </div>
        {item.notes && <p className="gift-note">“{item.notes}”</p>}
        {item.quantityWanted > 1 && (
          <div className="quantity-line">
            <div>
              <span style={{ width: `${Math.min(100, (claimed / item.quantityWanted) * 100)}%` }} />
            </div>
            <small>
              {claimed} of {item.quantityWanted} claimed
            </small>
          </div>
        )}
        <div className="button-row">
          {remaining > 0 ? (
            <button className="button primary" type="button" onClick={() => onSelect(item)}>
              Reserve
            </button>
          ) : (
            <button className="button" type="button" disabled>
              {item.status === "purchased" ? "Purchased—thank you" : "Reserved"}
            </button>
          )}
          {safeHref(item.productUrl) && (
            <a className="button" href={safeHref(item.productUrl)} target="_blank" rel="noreferrer">
              View item ↗
            </a>
          )}
        </div>
      </div>
    </article>
  );
}

export function RegistryPage() {
  const { adapter, state } = useData();
  const [filter, setFilter] = useState<RegistryFilter>("all");
  const [category, setCategory] = useState("all");
  const [search, setSearch] = useState("");
  const [sort, setSort] = useState<RegistrySort>("featured");
  const [view, setView] = useState<RegistryView>(readView);
  const [selected, setSelected] = useState<RegistryItem>();
  const [addressOpen, setAddressOpen] = useState(false);
  const [favorId, setFavorId] = useState<string>();
  const [toast, setToast] = useState("");
  const items = useMemo(
    () =>
      sortRegistryItems(
        searchRegistryItems(filterRegistryItems(state.items, filter, category), search),
        sort,
      ),
    [state.items, filter, category, search, sort],
  );
  const chooseView = (next: RegistryView) => {
    setView(next);
    try {
      localStorage.setItem(VIEW_KEY, next);
    } catch {
      // The toggle still works for this visit.
    }
  };
  const categories = useMemo(
    () => [...new Set(state.items.map((item) => item.category))],
    [state.items],
  );
  const progress = useMemo(() => registryProgress(state.items), [state.items]);

  useEffect(() => {
    const params = new URLSearchParams(location.search);
    const token = params.get("purchase") ?? params.get("release");
    if (!token) return;
    const action = params.has("purchase")
      ? adapter.markReservationPurchased(token)
      : adapter.releaseReservation(token);
    action
      .then(() =>
        setToast(params.has("purchase") ? "Marked purchased—thank you." : "Reservation released."),
      )
      .catch((error: unknown) =>
        setToast(error instanceof Error ? error.message : "That link is no longer active."),
      );
  }, [adapter]);

  return (
    <main>
      <section className="registry-hero topo-panel">
        <div className="hero-inner narrow">
          <span className="eyebrow">{state.config.familyLabel}</span>
          <h1>{state.config.registry.title}</h1>
          <p>{state.config.registry.welcome}</p>
          <div className="progress-block">
            <div>
              <span style={{ width: `${progress.percent}%` }} />
            </div>
            <small>
              {progress.found} of {progress.total} gifts found a home
            </small>
          </div>
          <button className="button" type="button" onClick={() => setAddressOpen(true)}>
            View shipping address
          </button>
        </div>
      </section>

      <section className="registry-layout section-shell wide">
        <aside className="filter-rail">
          <p className="eyebrow">filter</p>
          <div className="filter-chips">
            {FILTERS.map((option) => (
              <button
                key={option.id}
                className={filter === option.id ? "active" : ""}
                onClick={() => setFilter(option.id)}
              >
                {option.label}
              </button>
            ))}
          </div>
          <p className="eyebrow category-label">category</p>
          <div className="filter-chips">
            <button
              className={category === "all" ? "active" : ""}
              onClick={() => setCategory("all")}
            >
              All categories
            </button>
            {categories.map((value) => (
              <button
                key={value}
                className={category === value ? "active" : ""}
                onClick={() => setCategory(value)}
              >
                {value}
              </button>
            ))}
          </div>
        </aside>
        <div>
          <div className="registry-toolbar">
            <label className="search-field">
              <span className="visually-hidden">Search gifts</span>
              <input
                type="search"
                placeholder="Search gifts"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
              />
            </label>
            <label className="sort-field">
              <span className="visually-hidden">Sort gifts</span>
              <select
                value={sort}
                onChange={(event) => setSort(event.target.value as RegistrySort)}
              >
                {REGISTRY_SORTS.map((option) => (
                  <option key={option.id} value={option.id}>
                    {option.label}
                  </option>
                ))}
              </select>
            </label>
            <div className="view-toggle" role="group" aria-label="Layout">
              {(["grid", "list"] as const).map((option) => (
                <button
                  key={option}
                  type="button"
                  aria-pressed={view === option}
                  className={view === option ? "active" : ""}
                  onClick={() => chooseView(option)}
                >
                  {option === "grid" ? "Grid" : "List"}
                </button>
              ))}
            </div>
          </div>
          <p className="results-count" aria-live="polite">
            {items.length} {items.length === 1 ? "gift" : "gifts"}
          </p>
          <div className={`gift-grid ${view === "list" ? "is-list" : ""}`}>
            {items.map((item) => (
              <GiftCard key={item.id} item={item} onSelect={setSelected} />
            ))}
          </div>
          {!items.length && (
            <p className="empty-card">
              {search.trim()
                ? `No gifts match “${search.trim()}”. Try another word.`
                : "Nothing here with those filters. Try another trail."}
            </p>
          )}
        </div>
      </section>

      {state.config.features.funds && state.funds.length > 0 && (
        <section className="soft-section">
          <div className="section-shell">
            <div className="section-heading">
              <span className="eyebrow">funds</span>
              <h2>Less wrapping paper, just as much love.</h2>
            </div>
            <div className="fund-grid">
              {state.funds.map((fund) => (
                <article className="fund-card" key={fund.id}>
                  <h3>{fund.title}</h3>
                  <p>{fund.description}</p>
                  <FundProgress fund={fund} />
                  {safeHref(fund.paymentUrl) && (
                    <a
                      className="button primary"
                      href={safeHref(fund.paymentUrl)}
                      target="_blank"
                      rel="noreferrer"
                    >
                      Give via {fund.method} ↗
                    </a>
                  )}
                </article>
              ))}
            </div>
          </div>
        </section>
      )}

      {state.config.features.favors && state.favors.length > 0 && (
        <section className="section-shell">
          <div className="section-heading">
            <span className="eyebrow">help & favors</span>
            <h2>The gifts that do not fit in a box.</h2>
          </div>
          <div className="favor-list">
            {state.favors.map((favor) => (
              <article key={favor.id}>
                <div>
                  <h3>{favor.title}</h3>
                  <p>{favor.description}</p>
                </div>
                <button
                  className="button"
                  disabled={favor.status !== "open"}
                  onClick={() => setFavorId(favor.id)}
                >
                  {favor.status === "open" ? "I can help" : "Claimed"}
                </button>
              </article>
            ))}
          </div>
        </section>
      )}

      {selected && (
        <Modal title={selected.title} onClose={() => setSelected(undefined)}>
          <GiftForm item={selected} onClose={() => setSelected(undefined)} />
        </Modal>
      )}
      {addressOpen && (
        <Modal title="Shipping address" onClose={() => setAddressOpen(false)}>
          <AddressForm onClose={() => setAddressOpen(false)} />
        </Modal>
      )}
      {favorId && (
        <Modal title="Claim a favor" onClose={() => setFavorId(undefined)}>
          <FavorForm favorId={favorId} onClose={() => setFavorId(undefined)} />
        </Modal>
      )}
      {toast && (
        <div className="toast" role="status" onAnimationEnd={() => setToast("")}>
          {toast}
        </div>
      )}
    </main>
  );
}

function FundProgress({ fund }: { fund: Fund }) {
  const percent = fundProgress(fund);
  return (
    <div className="progress-block">
      {percent !== null && (
        <div>
          <span style={{ width: `${percent}%` }} />
        </div>
      )}
      <small>
        {percent === null
          ? `$${fund.currentAmount} raised so far`
          : `$${fund.currentAmount} of $${fund.goalAmount}`}
      </small>
    </div>
  );
}
