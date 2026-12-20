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

  // Admin dashboard: content and records.
  upsertFund(fund: Fund): Promise<void>;
  deleteFund(fundId: string): Promise<void>;
  upsertFavor(favor: Favor): Promise<void>;
  deleteFavor(favorId: string): Promise<void>;
  /** Complete a claimed favor, or reopen it and cancel its active claim. */
  /** `seenClaimId` is the claim the admin was shown, so a newer guest claim is never overwritten. */
  setFavorStatus(
    favorId: string,
    status: "open" | "completed",
    seenClaimId?: string,
  ): Promise<void>;
  upsertMilestone(milestone: Milestone): Promise<void>;
  deleteMilestone(milestoneId: string): Promise<void>;
  deleteGuestbookNote(noteId: string): Promise<void>;
  deleteRsvp(rsvpId: string): Promise<void>;
  /** Admin-side purchase or release; adjusts the gift's quantities atomically. */
  settleReservation(reservationId: string, outcome: "purchased" | "cancelled"): Promise<void>;
  setReservationThanked(reservationId: string, thanked: boolean): Promise<void>;
  getShippingAddress(): Promise<Address | null>;
  saveShippingAddress(address: Address): Promise<void>;
  importProduct(url: string): Promise<ProductMetadata>;
  /** Uploads an already-prepared (resized, metadata-free) image. */
  uploadImage(folder: ImageFolder, image: Blob): Promise<UploadedImage>;
  /** Returns a displayable URL for a stored image path, using the visitor's auth. */
  resolveImage(path: string): Promise<string>;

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
