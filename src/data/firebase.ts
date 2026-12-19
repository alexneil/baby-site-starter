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
  deleteField,
  doc,
  getDoc,
  getDocs,
  getFirestore,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type DocumentData,
  type QueryDocumentSnapshot,
  type Unsubscribe,
} from "firebase/firestore";
import { getFunctions, httpsCallable } from "firebase/functions";
import {
  deleteObject,
  getBlob,
  getDownloadURL,
  getStorage,
  ref,
  uploadBytes,
} from "firebase/storage";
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
  ImageFolder,
  Milestone,
  ProductMetadata,
  RegistryItem,
  Reservation,
  ReservationResult,
  Role,
  Rsvp,
  RsvpInput,
  SiteConfig,
  UploadedImage,
} from "../domain/types";
import { mergeGiftEdit } from "../domain/registry";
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

function isTimestamp(value: unknown): value is { toDate(): Date } {
  return Boolean(
    value &&
    typeof value === "object" &&
    "toDate" in value &&
    typeof (value as { toDate: unknown }).toDate === "function",
  );
}

/** Converts every Firestore Timestamp field to an ISO string for the UI. */
function plainDates<T>(entry: T): T {
  if (!entry || typeof entry !== "object") return entry;
  const result: Record<string, unknown> = { ...(entry as Record<string, unknown>) };
  for (const [key, value] of Object.entries(result)) {
    if (isTimestamp(value)) result[key] = value.toDate().toISOString();
  }
  if ("createdAt" in result) result.createdAt = timestamp(result.createdAt);
  return result as T;
}

/**
 * Firestore rejects `undefined`. A cleared optional field (a removed photo, a
 * blank note) becomes deleteField() so a merge write actually clears it.
 */
function forWrite(fields: Record<string, unknown>): Record<string, unknown> {
  return Object.fromEntries(
    Object.entries(fields).map(([key, value]) => [
      key,
      value === undefined ? deleteField() : value,
    ]),
  );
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
  private readonly storage = getStorage(this.app);
  private readonly imageUrls = new Map<string, Promise<string>>();
  private publicConfig?: DocumentData;
  private familyConfig?: DocumentData;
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

  /**
   * Builds the config from both documents whatever order their snapshots
   * arrive in, and marks it ready only once every document this role can read
   * has loaded, so admin forms never start from defaults.
   */
  private composeConfig(role: Role): void {
    const family = (this.familyConfig ?? {}) as Partial<SiteConfig>;
    const config = {
      ...DEFAULT_CONFIG,
      ...(this.publicConfig ?? {}),
      ...family,
      shower: { ...DEFAULT_CONFIG.shower, ...(family.shower ?? {}) },
    } as SiteConfig;
    const configReady =
      this.publicConfig !== undefined && (role === "anonymous" || this.familyConfig !== undefined);
    this.patch({ config, configReady });
  }

  private startSubscriptions(role: Role): void {
    // A role change re-reads the config; until it arrives, forms must wait.
    this.familyConfig = undefined;
    this.patch({ configReady: false });
    this.subscriptions.forEach((unsubscribe) => unsubscribe());
    this.subscriptions = [];
    const listen = <T>(path: string, field: keyof AppState, sort?: string) => {
      const ref = sort
        ? query(collection(this.db, path), orderBy(sort))
        : collection(this.db, path);
      this.subscriptions.push(
        onSnapshot(ref, (snapshot) => {
          const data = rows<T>(snapshot).map(plainDates);
          this.patch({ [field]: data } as Partial<AppState>);
        }),
      );
    };

    if (role === "admin") {
      listen<RegistryItem>("registry_items", "items", "sortOrder");
    } else {
      // Rules hide "hidden" gifts from non-admins, so the query must say so too.
      this.subscriptions.push(
        onSnapshot(
          query(
            collection(this.db, "registry_items"),
            where("status", "in", ["available", "reserved", "purchased"]),
            orderBy("sortOrder"),
          ),
          (snapshot) => this.patch({ items: rows<RegistryItem>(snapshot).map(plainDates) }),
        ),
      );
    }
    listen<Fund>("cash_funds", "funds", "sortOrder");
    listen<Favor>("favors", "favors", "sortOrder");
    this.subscriptions.push(
      onSnapshot(doc(this.db, "config/public"), (snapshot) => {
        this.publicConfig = snapshot.exists() ? snapshot.data() : {};
        this.composeConfig(role);
      }),
    );

    if (role === "guest" || role === "admin") {
      listen<Milestone>("milestones", "milestones", "sortOrder");
      listen<GuestbookNote>("notes", "notes", "createdAt");
      this.subscriptions.push(
        onSnapshot(doc(this.db, "config/family"), (snapshot) => {
          this.familyConfig = snapshot.exists() ? snapshot.data() : {};
          this.composeConfig(role);
        }),
      );
    } else {
      this.familyConfig = undefined;
      this.composeConfig(role);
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
    const target = doc(this.db, "registry_items", item.id);
    // A transaction re-reads the live claim counts, so an edit made while a
    // guest reserves the same gift can't reset its quantities.
    await runTransaction(this.db, async (transaction) => {
      const snapshot = await transaction.get(target);
      const current = snapshot.exists()
        ? ({ id: snapshot.id, ...snapshot.data() } as RegistryItem)
        : undefined;
      const { id: _id, ...fields } = mergeGiftEdit(current, item);
      void _id;
      transaction.set(
        target,
        { ...forWrite(fields), updatedAt: serverTimestamp() },
        { merge: true },
      );
    });
  }

  async deleteGift(itemId: string): Promise<void> {
    await deleteDoc(doc(this.db, "registry_items", itemId));
  }

  private async put(path: string, id: string, data: object): Promise<void> {
    const { id: _ignored, ...fields } = data as { id?: string };
    void _ignored;
    await setDoc(
      doc(this.db, path, id),
      { ...forWrite(fields as Record<string, unknown>), updatedAt: serverTimestamp() },
      { merge: true },
    );
  }

  upsertFund(fund: Fund): Promise<void> {
    return this.put("cash_funds", fund.id, fund);
  }

  async deleteFund(fundId: string): Promise<void> {
    await deleteDoc(doc(this.db, "cash_funds", fundId));
  }

  async upsertFavor(favor: Favor): Promise<void> {
    const target = doc(this.db, "favors", favor.id);
    // Guests change a favor's status through a callable; an edit form opened
    // before that claim must not write the old status back.
    await runTransaction(this.db, async (transaction) => {
      const snapshot = await transaction.get(target);
      const { id: _id, ...fields } = favor;
      void _id;
      transaction.set(
        target,
        {
          ...forWrite(fields as Record<string, unknown>),
          status: snapshot.exists() ? snapshot.data().status : favor.status,
          updatedAt: serverTimestamp(),
        },
        { merge: true },
      );
    });
  }

  async deleteFavor(favorId: string): Promise<void> {
    await deleteDoc(doc(this.db, "favors", favorId));
  }

  async setFavorStatus(favorId: string, status: "open" | "completed"): Promise<void> {
    const claims = await getDocs(
      query(
        collection(this.db, "favor_claims"),
        where("favorId", "==", favorId),
        where("status", "==", "claimed"),
      ),
    );
    const batch = writeBatch(this.db);
    batch.update(doc(this.db, "favors", favorId), { status, updatedAt: serverTimestamp() });
    claims.docs.forEach((claim) =>
      batch.update(claim.ref, {
        status: status === "open" ? "cancelled" : "completed",
        updatedAt: serverTimestamp(),
      }),
    );
    await batch.commit();
  }

  async upsertMilestone(milestone: Milestone): Promise<void> {
    const previous = await this.milestoneImage(milestone.id);
    await this.put("milestones", milestone.id, milestone);
    // A replaced or removed photo would otherwise stay readable to guests.
    if (previous && previous !== milestone.imagePath) await this.removeImage(previous);
  }

  async deleteMilestone(milestoneId: string): Promise<void> {
    const previous = await this.milestoneImage(milestoneId);
    await deleteDoc(doc(this.db, "milestones", milestoneId));
    if (previous) await this.removeImage(previous);
  }

  private async milestoneImage(milestoneId: string): Promise<string | undefined> {
    const snapshot = await getDoc(doc(this.db, "milestones", milestoneId));
    const path: unknown = snapshot.exists() ? snapshot.data().imagePath : undefined;
    return typeof path === "string" && path.startsWith("milestones/") ? path : undefined;
  }

  /**
   * Best-effort cleanup after the record no longer points at the photo. A
   * failure here leaves an orphan but must not undo or fail the save.
   */
  private async removeImage(path: string): Promise<void> {
    this.imageUrls.delete(path);
    try {
      await deleteObject(ref(this.storage, path));
    } catch (error) {
      console.warn(`Could not delete ${path}`, error);
    }
  }

  async deleteGuestbookNote(noteId: string): Promise<void> {
    await deleteDoc(doc(this.db, "notes", noteId));
  }

  async deleteRsvp(rsvpId: string): Promise<void> {
    await deleteDoc(doc(this.db, "rsvps", rsvpId));
  }

  settleReservation(reservationId: string, outcome: "purchased" | "cancelled"): Promise<void> {
    return this.call("adminSettleReservation", { reservationId, outcome });
  }

  async setReservationThanked(reservationId: string, thanked: boolean): Promise<void> {
    await updateDoc(doc(this.db, "gift_reservations", reservationId), {
      thankedAt: thanked ? serverTimestamp() : null,
      updatedAt: serverTimestamp(),
    });
  }

  async getShippingAddress(): Promise<Address | null> {
    const snapshot = await getDoc(doc(this.db, "private", "address"));
    if (!snapshot.exists()) return null;
    const data = snapshot.data();
    return {
      recipient: String(data.recipient ?? ""),
      lines: Array.isArray(data.lines) ? data.lines.map(String) : [],
    };
  }

  async saveShippingAddress(address: Address): Promise<void> {
    await setDoc(doc(this.db, "private", "address"), {
      recipient: address.recipient,
      lines: address.lines,
      updatedAt: serverTimestamp(),
    });
  }

  importProduct(url: string): Promise<ProductMetadata> {
    return this.call("fetchProductMetadata", { url });
  }

  async uploadImage(folder: ImageFolder, image: Blob): Promise<UploadedImage> {
    const extension = image.type === "image/webp" ? "webp" : "jpg";
    const path = `${folder}/${crypto.randomUUID()}.${extension}`;
    const target = ref(this.storage, path);
    try {
      await uploadBytes(target, image, {
        contentType: image.type,
        // Milestone photos are guest-only: a shared cache must never reuse them.
        cacheControl:
          folder === "registry-items"
            ? "public, max-age=31536000, immutable"
            : "private, max-age=31536000, immutable",
      });
    } catch (error) {
      throw new AdapterError(messageFrom(error));
    }
    // Registry photos are public catalog art. Milestone photos stay private:
    // no download URL is minted, so the only way in is an authenticated read.
    return folder === "registry-items" ? { path, url: await getDownloadURL(target) } : { path };
  }

  resolveImage(path: string): Promise<string> {
    let pending = this.imageUrls.get(path);
    if (!pending) {
      pending = getBlob(ref(this.storage, path)).then((blob) => URL.createObjectURL(blob));
      // Forget failures so a later visit (for example after unlocking) can retry.
      pending.catch(() => this.imageUrls.delete(path));
      this.imageUrls.set(path, pending);
    }
    return pending;
  }

  async resetDemo(): Promise<void> {
    throw new AdapterError("Demo reset is only available in demo mode.");
  }
}
