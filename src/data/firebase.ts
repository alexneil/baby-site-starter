import { initializeApp } from "firebase/app";
import {
  browserLocalPersistence,
  getAuth,
  onAuthStateChanged,
  setPersistence,
  signInWithCustomToken,
  signInWithEmailAndPassword,
  signOut as firebaseSignOut,
} from "firebase/auth";
import {
  collection,
  deleteDoc,
  doc,
  getFirestore,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  type DocumentData,
  type QueryDocumentSnapshot,
  type Unsubscribe,
} from "firebase/firestore";
import { getFunctions, httpsCallable } from "firebase/functions";
import { DEFAULT_CONFIG } from "../config/defaults";
import type {
  Address,
  AppState,
  Favor,
  FavorClaim,
  FeatureFlags,
  Fund,
  GiftInput,
  GuestbookNote,
  Milestone,
  RegistryItem,
  Reservation,
  ReservationResult,
  Role,
  Rsvp,
  RsvpInput,
  SiteConfig,
} from "../domain/types";
import { AdapterError, type SiteDataAdapter } from "./adapter";

type FirebaseEnv = {
  apiKey: string;
  authDomain: string;
  projectId: string;
  storageBucket: string;
  messagingSenderId: string;
  appId: string;
};

function readFirebaseEnv(): FirebaseEnv {
  const config = {
    apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
    authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
    projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
    storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
    messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
    appId: import.meta.env.VITE_FIREBASE_APP_ID,
  };
  const missing = Object.entries(config)
    .filter(([, value]) => !value)
    .map(([key]) => key);
  if (missing.length) {
    throw new Error(`Firebase mode is missing configuration: ${missing.join(", ")}`);
  }
  return config as FirebaseEnv;
}

function timestamp(value: unknown): string {
  if (
    value &&
    typeof value === "object" &&
    "toDate" in value &&
    typeof value.toDate === "function"
  ) {
    return value.toDate().toISOString();
  }
  return typeof value === "string" ? value : new Date(0).toISOString();
}

function rows<T>(snapshot: { docs: QueryDocumentSnapshot<DocumentData>[] }): T[] {
  return snapshot.docs.map((entry) => ({ id: entry.id, ...entry.data() }) as T);
}

function messageFrom(error: unknown): string {
  if (error instanceof Error) return error.message.replace(/^Firebase:\s*/i, "");
  return "Something went wrong. Please try again.";
}

export class FirebaseDataAdapter implements SiteDataAdapter {
  readonly mode = "firebase" as const;
  private readonly app = initializeApp(readFirebaseEnv());
  private readonly auth = getAuth(this.app);
  private readonly db = getFirestore(this.app);
  private readonly functions = getFunctions(this.app);
  private state: AppState = {
    ready: false,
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
  private subscriptions: Unsubscribe[] = [];

  constructor() {
    void setPersistence(this.auth, browserLocalPersistence);
    onAuthStateChanged(this.auth, async (user) => {
      let role: Role = "anonymous";
      if (user) {
        const token = await user.getIdTokenResult();
        role =
          token.claims.admin === true
            ? "admin"
            : token.claims.guest === true
              ? "guest"
              : "anonymous";
      }
      this.patch({ role, ready: true });
      this.startSubscriptions(role);
    });
    this.startSubscriptions("anonymous");
  }

  getSnapshot = (): AppState => this.state;

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  private patch(patch: Partial<AppState>): void {
    this.state = { ...this.state, ...patch };
    this.listeners.forEach((listener) => listener());
  }

  private startSubscriptions(role: Role): void {
    this.subscriptions.forEach((unsubscribe) => unsubscribe());
    this.subscriptions = [];
    const listen = <T>(path: string, field: keyof AppState, sort?: string) => {
      const ref = sort
        ? query(collection(this.db, path), orderBy(sort))
        : collection(this.db, path);
      this.subscriptions.push(
        onSnapshot(ref, (snapshot) => {
          const data = rows<T>(snapshot).map((entry) => {
            if (entry && typeof entry === "object" && "createdAt" in entry) {
              return { ...entry, createdAt: timestamp(entry.createdAt) } as T;
            }
            return entry;
          });
          this.patch({ [field]: data } as Partial<AppState>);
        }),
      );
    };

    listen<RegistryItem>("registry_items", "items", "sortOrder");
    listen<Fund>("cash_funds", "funds", "sortOrder");
    listen<Favor>("favors", "favors", "sortOrder");
    this.subscriptions.push(
      onSnapshot(doc(this.db, "config/public"), (snapshot) => {
        const publicConfig = snapshot.exists() ? snapshot.data() : {};
        this.patch({ config: { ...DEFAULT_CONFIG, ...publicConfig } as SiteConfig });
      }),
    );

    if (role === "guest" || role === "admin") {
      listen<Milestone>("milestones", "milestones", "sortOrder");
      listen<GuestbookNote>("notes", "notes", "createdAt");
      this.subscriptions.push(
        onSnapshot(doc(this.db, "config/family"), (snapshot) => {
          if (!snapshot.exists()) return;
          const family = snapshot.data();
          this.patch({
            config: {
              ...this.state.config,
              ...family,
              shower: { ...this.state.config.shower, ...(family.shower ?? {}) },
            },
          });
        }),
      );
    } else {
      this.patch({ milestones: [], notes: [] });
    }

    if (role === "admin") {
      listen<Reservation>("gift_reservations", "reservations", "createdAt");
      listen<FavorClaim>("favor_claims", "favorClaims", "createdAt");
      listen<Rsvp>("rsvps", "rsvps", "createdAt");
    } else {
      this.patch({ reservations: [], favorClaims: [], rsvps: [] });
    }
  }

  private async call<TRequest, TResponse>(name: string, data: TRequest): Promise<TResponse> {
    try {
      const result = await httpsCallable<TRequest, TResponse>(this.functions, name)(data);
      return result.data;
    } catch (error) {
      throw new AdapterError(messageFrom(error));
    }
  }

  async unlock(password: string): Promise<void> {
    const { token } = await this.call<{ password: string }, { token: string }>("unlockSite", {
      password,
    });
    await signInWithCustomToken(this.auth, token);
  }

  async signInAdmin(email: string, password: string): Promise<void> {
    await signInWithEmailAndPassword(this.auth, email, password);
    const token = await this.auth.currentUser?.getIdTokenResult(true);
    if (token?.claims.admin !== true) {
      await firebaseSignOut(this.auth);
      throw new AdapterError("This account does not have the admin claim.", "permission-denied");
    }
  }

  async signOut(): Promise<void> {
    await firebaseSignOut(this.auth);
  }

  reserveGift(itemId: string, input: GiftInput): Promise<ReservationResult> {
    return this.call("reserveGift", { itemId, ...input });
  }

  purchaseGiftDirectly(itemId: string, input: GiftInput): Promise<ReservationResult> {
    return this.call("purchaseGiftDirectly", { itemId, ...input });
  }

  markReservationPurchased(token: string): Promise<void> {
    return this.call("markReservationPurchased", { token });
  }

  releaseReservation(token: string): Promise<void> {
    return this.call("releaseReservation", { token });
  }

  claimFavor(favorId: string, input: GiftInput): Promise<void> {
    return this.call("claimFavor", { favorId, ...input });
  }

  submitRsvp(input: RsvpInput): Promise<void> {
    return this.call("submitRsvp", input);
  }

  addGuestbookNote(input: Omit<GuestbookNote, "id" | "createdAt">): Promise<void> {
    return this.call("addGuestbookNote", input);
  }

  revealAddress(input: Pick<GiftInput, "name" | "email">): Promise<Address> {
    return this.call("recordAddressView", input);
  }

  async saveConfig(config: SiteConfig): Promise<void> {
    const publicConfig = {
      siteName: config.siteName,
      familyLabel: config.familyLabel,
      babyNickname: config.babyNickname,
      dueDate: config.dueDate,
      passwordHint: config.passwordHint,
      registry: config.registry,
      theme: config.theme,
      features: config.features,
      updatedAt: serverTimestamp(),
    };
    const familyConfig = {
      subtitle: config.subtitle,
      welcomeMessage: config.welcomeMessage,
      shower: config.shower,
      updatedAt: serverTimestamp(),
    };
    await Promise.all([
      setDoc(doc(this.db, "config/public"), publicConfig, { merge: true }),
      setDoc(doc(this.db, "config/family"), familyConfig, { merge: true }),
    ]);
  }

  async saveFeatures(features: FeatureFlags): Promise<void> {
    await setDoc(
      doc(this.db, "config/public"),
      { features, updatedAt: serverTimestamp() },
      { merge: true },
    );
  }

  async upsertGift(item: RegistryItem): Promise<void> {
    await setDoc(
      doc(this.db, "registry_items", item.id),
      { ...item, updatedAt: serverTimestamp() },
      { merge: true },
    );
  }

  async deleteGift(itemId: string): Promise<void> {
    await deleteDoc(doc(this.db, "registry_items", itemId));
  }

  async resetDemo(): Promise<void> {
    throw new AdapterError("Demo reset is only available in demo mode.");
  }
}
