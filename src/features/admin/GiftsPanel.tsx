import { useState } from "react";
import { Checkbox, Field, Select, TextArea } from "../../components/Field";
import { ImagePicker, StoredImage } from "../../components/ImagePicker";
import { Modal } from "../../components/Modal";
import { useData } from "../../data/context";
import type { Priority, RegistryItem } from "../../domain/types";
import {
  attempt,
  blankGift,
  draftToGift,
  money,
  nextSortOrder,
  toDraft,
  type GiftDraft,
  type Toast,
} from "./admin-logic";
import { PanelHeading } from "./shared";

const PRIORITIES: { value: Priority; label: string }[] = [
  { value: "must_have", label: "Must-have" },
  { value: "nice_to_have", label: "Nice to have" },
  { value: "optional", label: "Optional" },
];

function GiftEditor({
  initial,
  categories,
  onClose,
  toast,
}: {
  initial: RegistryItem;
  categories: string[];
  onClose: () => void;
  toast: Toast;
}) {
  const { adapter } = useData();
  const [draft, setDraft] = useState<GiftDraft>(() => toDraft(initial));
  const [importing, setImporting] = useState(false);
  const [error, setError] = useState("");
  const set = <K extends keyof GiftDraft>(key: K, value: GiftDraft[K]) =>
    setDraft((current) => ({ ...current, [key]: value }));

  const fillFromLink = async () => {
    if (!draft.productUrl?.trim()) return;
    setImporting(true);
    setError("");
    try {
      const product = await adapter.importProduct(draft.productUrl.trim());
      setDraft((current) => ({
        ...current,
        title: current.title || product.title,
        retailerName: current.retailerName || product.retailerName,
        productUrl: product.canonicalUrl || current.productUrl,
        imageUrl: current.imageUrl || product.imageUrl || undefined,
        price: current.price || (product.price === undefined ? "" : String(product.price)),
      }));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not read that product page.");
    } finally {
      setImporting(false);
    }
  };

  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!draft.title.trim()) return setError("Give the gift a name.");
    const saved = await attempt(toast, () => adapter.upsertGift(draftToGift(draft)), "Gift saved");
    if (saved) onClose();
  };

  return (
    <form className="form-stack" onSubmit={save}>
      <div className="inline-field">
        <Field
          label="Product link"
          type="url"
          placeholder="https://"
          value={draft.productUrl ?? ""}
          onChange={(event) => set("productUrl", event.target.value)}
        />
        <button
          className="button"
          type="button"
          onClick={fillFromLink}
          disabled={importing || !draft.productUrl?.trim()}
        >
          {importing ? "Reading…" : "Fill from link"}
        </button>
      </div>
      <Field
        label="Gift name"
        value={draft.title}
        maxLength={160}
        onChange={(event) => set("title", event.target.value)}
      />
      <div className="form-pair">
        <Field
          label="Store"
          value={draft.retailerName}
          maxLength={120}
          onChange={(event) => set("retailerName", event.target.value)}
        />
        <Field
          label="Price (blank for any amount)"
          type="number"
          min={0}
          step="0.01"
          value={draft.price}
          onChange={(event) => set("price", event.target.value)}
        />
      </div>
      <div className="form-pair">
        <Field
          label="Category"
          list="gift-categories"
          value={draft.category}
          maxLength={60}
          onChange={(event) => set("category", event.target.value)}
        />
        <datalist id="gift-categories">
          {categories.map((category) => (
            <option key={category} value={category} />
          ))}
        </datalist>
        <Select
          label="Priority"
          value={draft.priority}
          options={PRIORITIES}
          onChange={(event) => set("priority", event.target.value as Priority)}
        />
      </div>
      <Field
        label={`Quantity wanted${draft.quantityReserved + draft.quantityPurchased ? ` (${draft.quantityReserved + draft.quantityPurchased} already claimed)` : ""}`}
        type="number"
        min={Math.max(1, draft.quantityReserved + draft.quantityPurchased)}
        max={99}
        value={draft.quantityWanted}
        onChange={(event) => set("quantityWanted", event.target.value)}
      />
      <div className="check-row">
        <Checkbox
          label="Secondhand OK"
          checked={draft.secondhandOk}
          onChange={(event) => set("secondhandOk", event.target.checked)}
        />
        <Checkbox
          label="Group gift"
          checked={draft.groupGift}
          onChange={(event) => set("groupGift", event.target.checked)}
        />
        <Checkbox
          label="Hide from guests"
          checked={draft.hidden}
          onChange={(event) => set("hidden", event.target.checked)}
        />
      </div>
      <TextArea
        label="Note to guests (optional)"
        rows={3}
        maxLength={500}
        value={draft.notes ?? ""}
        onChange={(event) => set("notes", event.target.value)}
      />
      <ImagePicker
        label="Photo"
        folder="registry-items"
        value={draft.imageUrl ? { path: draft.imageUrl, url: draft.imageUrl } : undefined}
        onChange={(image) => set("imageUrl", image?.url)}
      />
      {error && <p className="form-error">{error}</p>}
      <button className="button primary">Save gift</button>
    </form>
  );
}

export function GiftsPanel({ toast }: { toast: Toast }) {
  const { adapter, state } = useData();
  const [editing, setEditing] = useState<RegistryItem>();
  const items = [...state.items].sort((a, b) => a.sortOrder - b.sortOrder);
  const categories = [...new Set(state.items.map((item) => item.category))].sort();

  const move = async (index: number, offset: number) => {
    const other = items[index + offset];
    const item = items[index];
    if (!other) return;
    await attempt(
      toast,
      () =>
        Promise.all([
          adapter.upsertGift({ ...item, sortOrder: other.sortOrder }),
          adapter.upsertGift({ ...other, sortOrder: item.sortOrder }),
        ]),
      "Order saved",
    );
  };

  const remove = (item: RegistryItem) => {
    const claimed = item.quantityReserved + item.quantityPurchased;
    const warning = claimed
      ? `${claimed} already claimed. Their records stay in Reservations.`
      : "This cannot be undone.";
    if (window.confirm(`Delete “${item.title}”? ${warning}`))
      void attempt(toast, () => adapter.deleteGift(item.id), "Gift deleted");
  };

  return (
    <section className="admin-card">
      <PanelHeading eyebrow="inventory" title="Registry gifts">
        <button
          className="button primary"
          type="button"
          onClick={() => setEditing(blankGift(nextSortOrder(state.items)))}
        >
          Add gift
        </button>
      </PanelHeading>
      <div className="admin-table">
        {items.map((item, index) => (
          <article key={item.id} className="admin-row-media">
            <div className="admin-thumb" aria-hidden="true">
              {item.imageUrl ? (
                <StoredImage url={item.imageUrl} alt="" />
              ) : (
                <span>{item.category.slice(0, 1)}</span>
              )}
            </div>
            <div>
              <strong>{item.title}</strong>
              <small>
                {item.retailerName} · {money(item.price)} · {item.status}
              </small>
              <small>
                {item.quantityPurchased} bought · {item.quantityReserved} reserved ·{" "}
                {item.quantityWanted} wanted
              </small>
            </div>
            <div className="row-actions">
              <button
                className="text-button"
                type="button"
                aria-label={`Move ${item.title} up`}
                disabled={index === 0}
                onClick={() => move(index, -1)}
              >
                ↑
              </button>
              <button
                className="text-button"
                type="button"
                aria-label={`Move ${item.title} down`}
                disabled={index === items.length - 1}
                onClick={() => move(index, 1)}
              >
                ↓
              </button>
              <button className="text-button" type="button" onClick={() => setEditing(item)}>
                Edit
              </button>
              <button className="text-button danger" type="button" onClick={() => remove(item)}>
                Delete
              </button>
            </div>
          </article>
        ))}
        {!items.length && <p>No gifts yet. Add the first one.</p>}
      </div>
      {editing && (
        <Modal
          title={editing.title ? `Edit ${editing.title}` : "Add a gift"}
          onClose={() => setEditing(undefined)}
        >
          <GiftEditor
            initial={editing}
            categories={categories}
            onClose={() => setEditing(undefined)}
            toast={toast}
          />
        </Modal>
      )}
    </section>
  );
}
