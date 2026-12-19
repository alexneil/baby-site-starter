import { DEMO_STATE } from "../config/defaults";
import { deriveRegistryStatus, mergeGiftEdit, remainingQuantity } from "../domain/registry";
import type {
  Address,
  AppState,
  Favor,
  FeatureFlags,
  Fund,
  GiftInput,
  GuestbookNote,
  ImageFolder,
  Milestone,
  ProductMetadata,
  RegistryItem,
  ReservationResult,
  RsvpInput,
  SiteConfig,
  UploadedImage,
} from "../domain/types";
import { validateGiftInput, validateRsvp } from "../domain/validation";
import { GUEST_IDENTITY_KEY } from "../lib/guest-identity";
import { AdapterError, type SiteDataAdapter } from "./adapter";

const STORAGE_KEY = "baby-site-starter.demo.v1";
const TOKEN_KEY = "baby-site-starter.tokens.v1";
const ADDRESS_KEY = "baby-site-starter.address.v1";
const DEMO_ADDRESS: Address = {
  recipient: "The Summit Family",
  lines: ["123 Example Trail", "Summit Valley, CO 80000"],
};

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new AdapterError("Could not read that image."));
    reader.readAsDataURL(blob);
  });
}

function upsertById<T extends { id: string }>(list: T[], entry: T): T[] {
  return list.some((candidate) => candidate.id === entry.id)
    ? list.map((candidate) => (candidate.id === entry.id ? entry : candidate))
    : [...list, entry];
}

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
    // Persist first so a full browser quota leaves the visible state unchanged.
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
      throw new AdapterError(
        "The demo's browser storage is full. Remove a photo or reset the demo.",
        "resource-exhausted",
      );
    }
    this.state = next;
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
    if (!item || item.status === "hidden" || remainingQuantity(item) < quantity)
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
      purchasedAt: purchased ? new Date().toISOString() : undefined,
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
        candidate.id === reservation.id
          ? { ...candidate, status: "purchased", purchasedAt: new Date().toISOString() }
          : candidate,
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
    const address = await this.getShippingAddress();
    if (!address)
      throw new AdapterError("The shipping address has not been configured.", "not-found");
    return address;
  }

  async saveConfig(config: SiteConfig): Promise<void> {
    this.commit({ ...this.state, config });
  }

  async saveFeatures(features: FeatureFlags): Promise<void> {
    this.commit({ ...this.state, config: { ...this.state.config, features } });
  }

  async upsertGift(item: RegistryItem): Promise<void> {
    const current = this.state.items.find((candidate) => candidate.id === item.id);
    this.commit({
      ...this.state,
      items: upsertById(this.state.items, mergeGiftEdit(current, item)),
    });
  }

  async deleteGift(itemId: string): Promise<void> {
    this.commit({ ...this.state, items: this.state.items.filter((item) => item.id !== itemId) });
  }

  async upsertFund(fund: Fund): Promise<void> {
    this.commit({ ...this.state, funds: upsertById(this.state.funds, fund) });
  }

  async deleteFund(fundId: string): Promise<void> {
    this.commit({ ...this.state, funds: this.state.funds.filter((fund) => fund.id !== fundId) });
  }

  async upsertFavor(favor: Favor): Promise<void> {
    const current = this.state.favors.find((candidate) => candidate.id === favor.id);
    const next = current ? { ...favor, status: current.status } : favor;
    this.commit({ ...this.state, favors: upsertById(this.state.favors, next) });
  }

  async deleteFavor(favorId: string): Promise<void> {
    this.commit({
      ...this.state,
      favors: this.state.favors.filter((favor) => favor.id !== favorId),
    });
  }

  async setFavorStatus(
    favorId: string,
    status: "open" | "completed",
    seenClaimId?: string,
  ): Promise<void> {
    const unseen = this.state.favorClaims.some(
      (claim) =>
        claim.favorId === favorId && claim.status === "claimed" && claim.id !== seenClaimId,
    );
    if (unseen) {
      throw new AdapterError(
        "A guest just claimed this favor. Check the new claim before changing it.",
      );
    }
    const claimStatus = status === "open" ? ("cancelled" as const) : ("completed" as const);
    this.commit({
      ...this.state,
      favors: this.state.favors.map((favor) =>
        favor.id === favorId ? { ...favor, status } : favor,
      ),
      favorClaims: this.state.favorClaims.map((claim) =>
        claim.favorId === favorId && claim.status === "claimed"
          ? { ...claim, status: claimStatus }
          : claim,
      ),
    });
  }

  async upsertMilestone(milestone: Milestone): Promise<void> {
    this.commit({ ...this.state, milestones: upsertById(this.state.milestones, milestone) });
  }

  async deleteMilestone(milestoneId: string): Promise<void> {
    this.commit({
      ...this.state,
      milestones: this.state.milestones.filter((milestone) => milestone.id !== milestoneId),
    });
  }

  async deleteGuestbookNote(noteId: string): Promise<void> {
    this.commit({ ...this.state, notes: this.state.notes.filter((note) => note.id !== noteId) });
  }

  async deleteRsvp(rsvpId: string): Promise<void> {
    this.commit({ ...this.state, rsvps: this.state.rsvps.filter((rsvp) => rsvp.id !== rsvpId) });
  }

  async settleReservation(
    reservationId: string,
    outcome: "purchased" | "cancelled",
  ): Promise<void> {
    const reservation = this.state.reservations.find((candidate) => candidate.id === reservationId);
    if (!reservation || reservation.status !== "reserved")
      throw new AdapterError("That reservation has already been handled.", "failed-precondition");
    const item = this.state.items.find((candidate) => candidate.id === reservation.itemId);
    const items = item
      ? this.state.items.map((candidate) => {
          if (candidate.id !== item.id) return candidate;
          const updated = {
            ...candidate,
            quantityReserved: Math.max(0, candidate.quantityReserved - reservation.quantity),
            quantityPurchased:
              candidate.quantityPurchased + (outcome === "purchased" ? reservation.quantity : 0),
          };
          return { ...updated, status: deriveRegistryStatus(updated) };
        })
      : this.state.items;
    this.commit({
      ...this.state,
      items,
      reservations: this.state.reservations.map((candidate) =>
        candidate.id === reservationId
          ? {
              ...candidate,
              status: outcome,
              purchasedAt: outcome === "purchased" ? new Date().toISOString() : undefined,
            }
          : candidate,
      ),
    });
  }

  async setReservationThanked(reservationId: string, thanked: boolean): Promise<void> {
    this.commit({
      ...this.state,
      reservations: this.state.reservations.map((reservation) =>
        reservation.id === reservationId
          ? { ...reservation, thankedAt: thanked ? new Date().toISOString() : null }
          : reservation,
      ),
    });
  }

  async getShippingAddress(): Promise<Address | null> {
    try {
      const saved = localStorage.getItem(ADDRESS_KEY);
      return saved ? (JSON.parse(saved) as Address) : clone(DEMO_ADDRESS);
    } catch {
      return clone(DEMO_ADDRESS);
    }
  }

  async saveShippingAddress(address: Address): Promise<void> {
    localStorage.setItem(ADDRESS_KEY, JSON.stringify(address));
  }

  async importProduct(url: string): Promise<ProductMetadata> {
    // The demo never makes network requests, so it returns a fictional preview.
    let hostname: string;
    try {
      hostname = new URL(url).hostname.replace(/^www\./, "");
    } catch {
      throw new AdapterError("Paste a full product link, starting with https://.");
    }
    return {
      title: "Imported demo gift",
      imageUrl: "",
      retailerName: hostname,
      canonicalUrl: url,
      description: "The live site reads the title, store, and image from the product page.",
    };
  }

  async uploadImage(_folder: ImageFolder, image: Blob): Promise<UploadedImage> {
    // Demo images live inline in browser storage; the path doubles as the URL.
    const dataUrl = await blobToDataUrl(image);
    return { path: dataUrl, url: dataUrl };
  }

  async resolveImage(path: string): Promise<string> {
    return path;
  }

  async resetDemo(): Promise<void> {
    localStorage.removeItem(STORAGE_KEY);
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(ADDRESS_KEY);
    localStorage.removeItem(GUEST_IDENTITY_KEY);
    this.state = clone(DEMO_STATE);
    this.listeners.forEach((listener) => listener());
  }
}
