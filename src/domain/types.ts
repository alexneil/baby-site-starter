export type Role = "anonymous" | "guest" | "admin";
export type Priority = "must_have" | "nice_to_have" | "optional";
export type RegistryStatus = "available" | "reserved" | "purchased" | "hidden";

export interface FeatureFlags {
  home: boolean;
  registry: boolean;
  shower: boolean;
  guestbook: boolean;
  funds: boolean;
  favors: boolean;
  attribution: boolean;
}

export interface SiteConfig {
  siteName: string;
  familyLabel: string;
  babyNickname: string;
  subtitle: string;
  dueDate: string;
  welcomeMessage: string;
  passwordHint: string;
  shower: {
    title: string;
    date: string;
    time: string;
    venueName: string;
    venueLines: string[];
    welcome: string;
    agenda: { time: string; label: string }[];
  };
  registry: {
    title: string;
    welcome: string;
  };
  theme: {
    accent: string;
    palette: "alpine" | "warm" | "minimal";
  };
  features: FeatureFlags;
}

export interface RegistryItem {
  id: string;
  title: string;
  retailerName: string;
  productUrl?: string;
  imageUrl?: string;
  price?: number;
  category: string;
  priority: Priority;
  quantityWanted: number;
  quantityReserved: number;
  quantityPurchased: number;
  secondhandOk: boolean;
  groupGift: boolean;
  notes?: string;
  status: RegistryStatus;
  sortOrder: number;
}

export interface Reservation {
  id: string;
  itemId: string;
  giverName: string;
  giverEmail?: string;
  message?: string;
  status: "reserved" | "purchased" | "cancelled" | "expired";
  quantity: number;
  reservedUntil?: string;
  purchasedAt?: string;
  /** Set by the parents in the thank-you tracker; null once unchecked. */
  thankedAt?: string | null;
  createdAt: string;
}

export interface Fund {
  id: string;
  title: string;
  description: string;
  goalAmount: number;
  currentAmount: number;
  paymentUrl: string;
  method: string;
  sortOrder: number;
}

export interface Favor {
  id: string;
  title: string;
  description: string;
  status: "open" | "claimed" | "completed";
  sortOrder: number;
}

export interface FavorClaim {
  id: string;
  favorId: string;
  giverName: string;
  giverEmail?: string;
  note?: string;
  status: "claimed" | "completed" | "cancelled";
  createdAt: string;
}

export interface Rsvp {
  id: string;
  name: string;
  email: string;
  phone?: string;
  attending: boolean;
  guestCount: number;
  dietary?: string;
  note?: string;
  createdAt: string;
}

export interface Milestone {
  id: string;
  when: string;
  title: string;
  body: string;
  state: "done" | "upcoming";
  /**
   * Storage path of the photo. Milestone photos are guest-only, so the app
   * downloads them with the visitor's auth instead of storing a public
   * download URL that anyone holding the link could open.
   */
  imagePath?: string;
  sortOrder: number;
}

export interface GuestbookNote {
  id: string;
  name: string;
  body: string;
  createdAt: string;
}

export interface Address {
  recipient: string;
  lines: string[];
}

export interface AppState {
  ready: boolean;
  /** True once every config document this visitor can read has loaded. */
  configReady: boolean;
  mode: "demo" | "firebase";
  role: Role;
  config: SiteConfig;
  items: RegistryItem[];
  reservations: Reservation[];
  funds: Fund[];
  favors: Favor[];
  favorClaims: FavorClaim[];
  rsvps: Rsvp[];
  milestones: Milestone[];
  notes: GuestbookNote[];
}

export interface GiftInput {
  name: string;
  email?: string;
  message?: string;
  quantity?: number;
}

export interface RsvpInput {
  name: string;
  email: string;
  phone?: string;
  attending: boolean;
  guestCount: number;
  dietary?: string;
  note?: string;
}

export interface ReservationResult {
  token: string;
  reservedUntil?: string;
}

export interface ProductMetadata {
  title: string;
  imageUrl: string;
  retailerName: string;
  price?: number;
  canonicalUrl: string;
  description: string;
}

export type ImageFolder = "registry-items" | "milestones";

export interface UploadedImage {
  /** Storage path, kept so private images can be downloaded with auth. */
  path: string;
  /** Public URL; only returned for the public registry-items folder. */
  url?: string;
}
