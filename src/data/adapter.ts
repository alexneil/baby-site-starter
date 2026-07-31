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

export interface SiteDataAdapter {
  readonly mode: "demo" | "firebase";
  getSnapshot(): AppState;
  subscribe(listener: () => void): () => void;
  unlock(password: string): Promise<void>;
  signInAdmin(email: string, password: string): Promise<void>;
  signOut(): Promise<void>;
  reserveGift(itemId: string, input: GiftInput): Promise<ReservationResult>;
  purchaseGiftDirectly(itemId: string, input: GiftInput): Promise<ReservationResult>;
  markReservationPurchased(token: string): Promise<void>;
  releaseReservation(token: string): Promise<void>;
  claimFavor(favorId: string, input: GiftInput): Promise<void>;
  submitRsvp(input: RsvpInput): Promise<void>;
  addGuestbookNote(input: Omit<GuestbookNote, "id" | "createdAt">): Promise<void>;
  revealAddress(input: Pick<GiftInput, "name" | "email">): Promise<Address>;
  saveConfig(config: SiteConfig): Promise<void>;
  saveFeatures(features: FeatureFlags): Promise<void>;
  upsertGift(item: RegistryItem): Promise<void>;
  deleteGift(itemId: string): Promise<void>;
  resetDemo(): Promise<void>;
}

export class AdapterError extends Error {
  constructor(
    message: string,
    public readonly code = "unknown",
  ) {
    super(message);
  }
}
