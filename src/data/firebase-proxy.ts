import { DEFAULT_CONFIG } from "../config/defaults";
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
  RegistryItem,
  ReservationResult,
  RsvpInput,
  SiteConfig,
} from "../domain/types";
import type { SiteDataAdapter } from "./adapter";

export class FirebaseProxyDataAdapter implements SiteDataAdapter {
  readonly mode = "firebase" as const;
  private state: AppState = {
    ready: false,
    configReady: false,
    mode: "firebase",
    role: "anonymous",
    config: DEFAULT_CONFIG,
    items: [],
    reservations: [],
    funds: [],
    favors: [],
    favorClaims: [],
    rsvps: [],
    milestones: [],
    notes: [],
  };
  private listeners = new Set<() => void>();
  private readonly delegate = import("./firebase").then(({ FirebaseDataAdapter }) => {
    const adapter = new FirebaseDataAdapter();
    adapter.subscribe(() => {
      this.state = adapter.getSnapshot();
      this.listeners.forEach((listener) => listener());
    });
    this.state = adapter.getSnapshot();
    return adapter;
  });

  getSnapshot = () => this.state;
  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };
  private run<T>(operation: (adapter: SiteDataAdapter) => Promise<T>): Promise<T> {
    return this.delegate.then(operation);
  }
  unlock(password: string) {
    return this.run((adapter) => adapter.unlock(password));
  }
  signInAdmin(email: string, password: string) {
    return this.run((adapter) => adapter.signInAdmin(email, password));
  }
  signOut() {
    return this.run((adapter) => adapter.signOut());
  }
  reserveGift(itemId: string, input: GiftInput): Promise<ReservationResult> {
    return this.run((adapter) => adapter.reserveGift(itemId, input));
  }
  purchaseGiftDirectly(itemId: string, input: GiftInput): Promise<ReservationResult> {
    return this.run((adapter) => adapter.purchaseGiftDirectly(itemId, input));
  }
  markReservationPurchased(token: string) {
    return this.run((adapter) => adapter.markReservationPurchased(token));
  }
  releaseReservation(token: string) {
    return this.run((adapter) => adapter.releaseReservation(token));
  }
  claimFavor(favorId: string, input: GiftInput) {
    return this.run((adapter) => adapter.claimFavor(favorId, input));
  }
  submitRsvp(input: RsvpInput) {
    return this.run((adapter) => adapter.submitRsvp(input));
  }
  addGuestbookNote(input: Omit<GuestbookNote, "id" | "createdAt">) {
    return this.run((adapter) => adapter.addGuestbookNote(input));
  }
  revealAddress(input: Pick<GiftInput, "name" | "email">): Promise<Address> {
    return this.run((adapter) => adapter.revealAddress(input));
  }
  saveConfig(config: SiteConfig) {
    return this.run((adapter) => adapter.saveConfig(config));
  }
  saveFeatures(features: FeatureFlags) {
    return this.run((adapter) => adapter.saveFeatures(features));
  }
  upsertGift(item: RegistryItem) {
    return this.run((adapter) => adapter.upsertGift(item));
  }
  deleteGift(itemId: string) {
    return this.run((adapter) => adapter.deleteGift(itemId));
  }
  upsertFund(fund: Fund) {
    return this.run((adapter) => adapter.upsertFund(fund));
  }
  deleteFund(fundId: string) {
    return this.run((adapter) => adapter.deleteFund(fundId));
  }
  upsertFavor(favor: Favor) {
    return this.run((adapter) => adapter.upsertFavor(favor));
  }
  deleteFavor(favorId: string) {
    return this.run((adapter) => adapter.deleteFavor(favorId));
  }
  setFavorStatus(favorId: string, status: "open" | "completed", seenClaimId?: string) {
    return this.run((adapter) => adapter.setFavorStatus(favorId, status, seenClaimId));
  }
  upsertMilestone(milestone: Milestone) {
    return this.run((adapter) => adapter.upsertMilestone(milestone));
  }
  deleteMilestone(milestoneId: string) {
    return this.run((adapter) => adapter.deleteMilestone(milestoneId));
  }
  deleteGuestbookNote(noteId: string) {
    return this.run((adapter) => adapter.deleteGuestbookNote(noteId));
  }
  deleteRsvp(rsvpId: string) {
    return this.run((adapter) => adapter.deleteRsvp(rsvpId));
  }
  settleReservation(reservationId: string, outcome: "purchased" | "cancelled") {
    return this.run((adapter) => adapter.settleReservation(reservationId, outcome));
  }
  setReservationThanked(reservationId: string, thanked: boolean) {
    return this.run((adapter) => adapter.setReservationThanked(reservationId, thanked));
  }
  getShippingAddress() {
    return this.run((adapter) => adapter.getShippingAddress());
  }
  saveShippingAddress(address: Address) {
    return this.run((adapter) => adapter.saveShippingAddress(address));
  }
  importProduct(url: string) {
    return this.run((adapter) => adapter.importProduct(url));
  }
  uploadImage(folder: ImageFolder, image: Blob) {
    return this.run((adapter) => adapter.uploadImage(folder, image));
  }
  resolveImage(path: string) {
    return this.run((adapter) => adapter.resolveImage(path));
  }
  resetDemo() {
    return this.run((adapter) => adapter.resetDemo());
  }
}
