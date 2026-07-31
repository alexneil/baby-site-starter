import { DEMO_STATE } from "../config/defaults";
import { deriveRegistryStatus, remainingQuantity } from "../domain/registry";
import type {
  Address,
  AppState,
  FeatureFlags,
  GiftInput,
  GuestbookNote,
  RegistryItem,
  ReservationResult,
  RsvpInput,
  SiteConfig,
} from "../domain/types";
import { validateGiftInput, validateRsvp } from "../domain/validation";
import { AdapterError, type SiteDataAdapter } from "./adapter";

const STORAGE_KEY = "baby-site-starter.demo.v1";
const TOKEN_KEY = "baby-site-starter.tokens.v1";

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

function id(prefix: string): string {
  return `${prefix}-${crypto.randomUUID()}`;
}

function loadState(): AppState {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    return saved
      ? ({ ...clone(DEMO_STATE), ...JSON.parse(saved), ready: true } as AppState)
      : clone(DEMO_STATE);
  } catch {
    return clone(DEMO_STATE);
  }
}

export class LocalDemoDataAdapter implements SiteDataAdapter {
  readonly mode = "demo" as const;
  private state = loadState();
  private listeners = new Set<() => void>();

  getSnapshot = (): AppState => this.state;

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  private commit(next: AppState): void {
    this.state = next;
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    this.listeners.forEach((listener) => listener());
  }

  private rememberToken(itemId: string, token: string): void {
    const tokens = JSON.parse(localStorage.getItem(TOKEN_KEY) || "{}") as Record<string, string>;
    tokens[itemId] = token;
    localStorage.setItem(TOKEN_KEY, JSON.stringify(tokens));
  }

  async unlock(): Promise<void> {
    this.commit({ ...this.state, role: "guest" });
  }

  async signInAdmin(): Promise<void> {
    this.commit({ ...this.state, role: "admin" });
  }

  async signOut(): Promise<void> {
    this.commit({ ...this.state, role: "anonymous" });
  }

  async reserveGift(itemId: string, input: GiftInput): Promise<ReservationResult> {
    return this.changeGift(itemId, input, false);
  }

  async purchaseGiftDirectly(itemId: string, input: GiftInput): Promise<ReservationResult> {
    return this.changeGift(itemId, input, true);
  }

  private async changeGift(
    itemId: string,
    input: GiftInput,
    purchased: boolean,
  ): Promise<ReservationResult> {
    const validation = validateGiftInput(input);
    if (validation) throw new AdapterError(validation, "invalid-argument");
    const quantity = Math.max(1, input.quantity ?? 1);
    const item = this.state.items.find((candidate) => candidate.id === itemId);
    if (!item || remainingQuantity(item) < quantity)
      throw new AdapterError("That gift was just claimed.", "unavailable");

    const token = crypto.randomUUID();
    const reservedUntil = new Date(Date.now() + 7 * 864e5).toISOString();
    const updated = {
      ...item,
      quantityReserved: item.quantityReserved + (purchased ? 0 : quantity),
      quantityPurchased: item.quantityPurchased + (purchased ? quantity : 0),
    };
    updated.status = deriveRegistryStatus(updated);
    const reservation = {
      id: id("reservation"),
      itemId,
      giverName: input.name.trim(),
      giverEmail: input.email?.trim(),
      message: input.message?.trim(),
      status: purchased ? ("purchased" as const) : ("reserved" as const),
      quantity,
      reservedUntil: purchased ? undefined : reservedUntil,
      createdAt: new Date().toISOString(),
    };
    this.rememberToken(itemId, token);
    this.commit({
      ...this.state,
      items: this.state.items.map((candidate) => (candidate.id === itemId ? updated : candidate)),
      reservations: [reservation, ...this.state.reservations],
    });
    return { token, reservedUntil: purchased ? undefined : reservedUntil };
  }

  async markReservationPurchased(token: string): Promise<void> {
    const tokens = JSON.parse(localStorage.getItem(TOKEN_KEY) || "{}") as Record<string, string>;
    const itemId = Object.entries(tokens).find(([, value]) => value === token)?.[0];
    const reservation = this.state.reservations.find(
      (candidate) => candidate.itemId === itemId && candidate.status === "reserved",
    );
    if (!itemId || !reservation)
      throw new AdapterError("That management link is no longer active.", "not-found");
    const item = this.state.items.find((candidate) => candidate.id === itemId)!;
    const updated = {
      ...item,
      quantityReserved: Math.max(0, item.quantityReserved - reservation.quantity),
      quantityPurchased: item.quantityPurchased + reservation.quantity,
    };
    updated.status = deriveRegistryStatus(updated);
    this.commit({
      ...this.state,
      items: this.state.items.map((candidate) => (candidate.id === itemId ? updated : candidate)),
      reservations: this.state.reservations.map((candidate) =>
        candidate.id === reservation.id ? { ...candidate, status: "purchased" } : candidate,
      ),
    });
  }

  async releaseReservation(token: string): Promise<void> {
    const tokens = JSON.parse(localStorage.getItem(TOKEN_KEY) || "{}") as Record<string, string>;
    const itemId = Object.entries(tokens).find(([, value]) => value === token)?.[0];
    const reservation = this.state.reservations.find(
      (candidate) => candidate.itemId === itemId && candidate.status === "reserved",
    );
    if (!itemId || !reservation)
      throw new AdapterError("That management link is no longer active.", "not-found");
    const item = this.state.items.find((candidate) => candidate.id === itemId)!;
    const updated = {
      ...item,
      quantityReserved: Math.max(0, item.quantityReserved - reservation.quantity),
    };
    updated.status = deriveRegistryStatus(updated);
    this.commit({
      ...this.state,
      items: this.state.items.map((candidate) => (candidate.id === itemId ? updated : candidate)),
      reservations: this.state.reservations.map((candidate) =>
        candidate.id === reservation.id ? { ...candidate, status: "cancelled" } : candidate,
      ),
    });
  }

  async claimFavor(favorId: string, input: GiftInput): Promise<void> {
    const validation = validateGiftInput(input);
    if (validation) throw new AdapterError(validation, "invalid-argument");
    const favor = this.state.favors.find((candidate) => candidate.id === favorId);
    if (!favor || favor.status !== "open")
      throw new AdapterError("That favor has already been claimed.", "unavailable");
    this.commit({
      ...this.state,
      favors: this.state.favors.map((candidate) =>
        candidate.id === favorId ? { ...candidate, status: "claimed" } : candidate,
      ),
      favorClaims: [
        {
          id: id("claim"),
          favorId,
          giverName: input.name.trim(),
          giverEmail: input.email?.trim(),
          note: input.message?.trim(),
          status: "claimed",
          createdAt: new Date().toISOString(),
        },
        ...this.state.favorClaims,
      ],
    });
  }

  async submitRsvp(input: RsvpInput): Promise<void> {
    const validation = validateRsvp(input);
    if (validation) throw new AdapterError(validation, "invalid-argument");
    this.commit({
      ...this.state,
      rsvps: [
        { id: id("rsvp"), ...input, createdAt: new Date().toISOString() },
        ...this.state.rsvps,
      ],
    });
  }

  async addGuestbookNote(input: Omit<GuestbookNote, "id" | "createdAt">): Promise<void> {
    if (!input.name.trim() || !input.body.trim())
      throw new AdapterError("Add your name and a short note.", "invalid-argument");
    this.commit({
      ...this.state,
      notes: [
        {
          id: id("note"),
          name: input.name.trim(),
          body: input.body.trim(),
          createdAt: new Date().toISOString(),
        },
        ...this.state.notes,
      ],
    });
  }

  async revealAddress(input: Pick<GiftInput, "name" | "email">): Promise<Address> {
    if (!input.name.trim()) throw new AdapterError("Add your name first.", "invalid-argument");
    return {
      recipient: "The Summit Family",
      lines: ["123 Example Trail", "Summit Valley, CO 80000"],
    };
  }

  async saveConfig(config: SiteConfig): Promise<void> {
    this.commit({ ...this.state, config });
  }

  async saveFeatures(features: FeatureFlags): Promise<void> {
    this.commit({ ...this.state, config: { ...this.state.config, features } });
  }

  async upsertGift(item: RegistryItem): Promise<void> {
    const exists = this.state.items.some((candidate) => candidate.id === item.id);
    this.commit({
      ...this.state,
      items: exists
        ? this.state.items.map((candidate) => (candidate.id === item.id ? item : candidate))
        : [...this.state.items, item],
    });
  }

  async deleteGift(itemId: string): Promise<void> {
    this.commit({ ...this.state, items: this.state.items.filter((item) => item.id !== itemId) });
  }

  async resetDemo(): Promise<void> {
    localStorage.removeItem(STORAGE_KEY);
    localStorage.removeItem(TOKEN_KEY);
    this.state = clone(DEMO_STATE);
    this.listeners.forEach((listener) => listener());
  }
}
