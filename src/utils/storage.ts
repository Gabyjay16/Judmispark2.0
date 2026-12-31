import {
  UserProfile, 
  Advertisement, 
  MatchConversation, 
  ChatMessage, 
  LinkUpPost, 
  TalkPost, 
  TalkReply, 
  EventItem, 
  EventChatMessage,
  EventTicket,
  WalletTransaction, 
  ReferralRecord, 
  ModerationReport, 
  AdminAuditLog, 
  InAppNotification,
  TownLocation,
  LikeRecord,
  PaymentInfoConfig,
  GatewayConfig,
  KYCSubmission,
  ProfileViewRecord,
  PassedProfileRecord,
  LifestylePost,
  LifestylePostComment,
  LifestyleCommentReply,
  MomentStory,
  SocialPage,
  PageChatThread,
  PageChatMessage,
  JobListing,
  WorkerServiceProfile,
  JobInquiryThread,
  JobInquiryMessage,
  TravelRide,
  TravelRequest,
  TravelRequestAccess,
  RoommateListing,
  OnlineAlertAccess,
  RideBooking,
  TripChatMessage,
  EscrowContract,
  EscrowPlan,
  SavingsVault,
  JointSavingsVault,
  JointSavingsTransaction,
  BroadcastAnnouncement,
  ActivityHeartbeat,
  PageTrafficStat,
  ServiceReview,
  TravelReview,
  PassengerRating,
  TravelRouteAlertSubscription,
  JobNotificationSubscription,
  ScheduledAllowanceGift,
  AllowanceScheduleType,
  AllowanceOverLimitRequest,
  IntlPaymentConfig,
  WelcomeMessageConfig,
  AdminSupportMessage
} from '../types';
import { uploadDataUrlToServer, processAndUploadMediaFile } from './mediaUpload';
import { isDefaultAvatar } from './avatars';

export function hasVipAccess(user?: Partial<UserProfile> | null): boolean {
  return Boolean(user?.isPremium === true);
}

const STORAGE_KEYS = {
  CURRENT_USER: 'judmispark_current_user',
  USERS: 'judmispark_users',
  ADS: 'judmispark_ads',
  MATCHES: 'judmispark_matches',
  MESSAGES: 'judmispark_messages',
  LINKUPS: 'judmispark_linkups',
  TALK_POSTS: 'judmispark_talk_posts',
  TALK_REPLIES: 'judmispark_talk_replies',
  EVENTS: 'judmispark_events',
  EVENT_MESSAGES: 'judmispark_event_messages',
  EVENT_TICKETS: 'judmispark_event_tickets',
  TRANSACTIONS: 'judmispark_transactions',
  REFERRALS: 'judmispark_referrals',
  REPORTS: 'judmispark_reports',
  AUDIT_LOGS: 'judmispark_audit_logs',
  NOTIFICATIONS: 'judmispark_notifications',
  SWIPED_PROFILES: 'judmispark_swiped_profiles',
  PASSED_HISTORY: 'judmispark_passed_history',
  BLOCKED_USERS: 'judmispark_blocked_users',
  LIKES: 'judmispark_likes',
  EVENT_REMINDERS: 'judmispark_event_reminders',
  SEEN_REFERRAL_POPUP: 'judmispark_seen_referral_promo',
  AUTH_LOGGED_IN: 'judmispark_auth_logged_in',
  PAYMENT_INFO: 'judmispark_payment_info',
  GATEWAY_CONFIG: 'judmispark_gateway_config',
  KYC_SUBMISSIONS: 'judmispark_kyc_submissions',
  PROFILE_VIEWS: 'judmispark_profile_views',
  LIFESTYLE_POSTS: 'judmispark_lifestyle_posts',
  LIFESTYLE_VISIBILITY_PREFS: 'judmispark_lifestyle_visibility_prefs',
  MOMENTS: 'judmispark_moments',
  SOCIAL_PAGES: 'judmispark_social_pages',
  PAGE_CHATS: 'judmispark_page_chats',
  PAGE_CHAT_MESSAGES: 'judmispark_page_chat_messages',
  USER_FOLLOWS: 'judmispark_user_follows',
  JOBS: 'judmispark_jobs',
  JOB_ALERT_SUBS: 'judmispark_job_alert_subs',
  WORKER_SERVICES: 'judmispark_worker_services',
  SERVICE_REVIEWS: 'judmispark_service_reviews',
  JOB_INQUIRIES: 'judmispark_job_inquiries',
  JOB_INQUIRY_MESSAGES: 'judmispark_job_inquiry_messages',
  TRAVEL_RIDES: 'judmispark_travel_rides',
  TRAVEL_REQUESTS: 'judmispark_travel_requests',
  TRAVEL_REQUEST_ACCESS: 'judmispark_travel_request_access',
  ROOMMATE_LISTINGS: 'judmispark_roommate_listings',
  ONLINE_ALERT_ACCESS: 'judmispark_online_alert_access',
  TRAVEL_REVIEWS: 'judmispark_travel_reviews',
  PASSENGER_RATINGS: 'judmispark_passenger_ratings',
  TRAVEL_ROUTE_ALERTS: 'judmispark_travel_route_alerts',
  RIDE_BOOKINGS: 'judmispark_ride_bookings',
  TRIP_CHAT_MESSAGES: 'judmispark_trip_chat_messages',
  ESCROWS: 'judmispark_escrows',
  SAVINGS: 'judmispark_savings',
  JOINT_SAVINGS: 'judmispark_joint_savings',
  SCHEDULED_ALLOWANCES: 'judmispark_scheduled_allowances',
  INTL_PAYMENT_CONFIG: 'judmispark_intl_payment_config',
  WELCOME_MESSAGE_CONFIG: 'judmispark_welcome_message_config',
  ADMIN_SUPPORT_MESSAGES: 'judmispark_admin_support_messages',
  BROADCASTS: 'judmispark_broadcasts',
  HEARTBEATS: 'judmispark_heartbeats',
  PAGE_TRAFFIC: 'judmispark_page_traffic',
};

// Chat-like notification types are folded WhatsApp-style into one row per
// conversation; their folded preview lives in `body` (full_body is a JSON list).
const CHAT_NOTIFICATION_TYPES = new Set([
  'message', 'page_message', 'job_inquiry', 'admin_support', 'travel_update', 'talk_reply'
]);

// Only account-private, low-risk preferences are currently persisted through
// /api/app/state. All other domains still require dedicated server APIs.
const SERVER_ACCOUNT_STATE_KEYS = new Set<string>([
  STORAGE_KEYS.SWIPED_PROFILES,
  STORAGE_KEYS.PASSED_HISTORY,
  STORAGE_KEYS.BLOCKED_USERS,
  STORAGE_KEYS.EVENT_REMINDERS,
  STORAGE_KEYS.SEEN_REFERRAL_POPUP,
  STORAGE_KEYS.LIFESTYLE_VISIBILITY_PREFS
]);
const SERVER_MEMORY_ONLY_KEYS = new Set<string>([
  STORAGE_KEYS.CURRENT_USER,
  STORAGE_KEYS.USERS,
  STORAGE_KEYS.AUTH_LOGGED_IN,
  STORAGE_KEYS.KYC_SUBMISSIONS
]);
const SERVER_OWNED_KEYS = new Set<string>([
  ...SERVER_ACCOUNT_STATE_KEYS,
  ...SERVER_MEMORY_ONLY_KEYS
]);

// Payment destinations must be configured server-side; never ship demo numbers.
export const DEFAULT_PAYMENT_INFO: PaymentInfoConfig = {
  mtnMomoNumber: '',
  mtnMomoName: '',
  orangeMoneyNumber: '',
  orangeMoneyName: '',
  instructionsEn: 'Instant mobile money top-up is available in the Wallet Top Up tab.',
  instructionsFr: 'La recharge mobile instantanée est disponible dans l’onglet Recharger du portefeuille.',
  updatedAt: new Date().toISOString(),
  updatedBy: 'system'
};

export const DEFAULT_INTL_PAYMENT_CONFIG: IntlPaymentConfig = {
  bitcoinAddressOrLink: '',
  bitcoinLabel: '',
  instructionsEn: 'International wallet funding is unavailable.',
  instructionsFr: 'Le financement international du portefeuille est indisponible.',
  processingEtaText: 'Unavailable',
  updatedAt: new Date().toISOString(),
  updatedBy: 'system'
};

export const DEFAULT_WELCOME_CONFIG: WelcomeMessageConfig = {
  enabled: true,
  titleEn: 'Welcome to Judmi! 👋',
  messageEn: 'Hi there! Thanks for joining our community. Complete your profile to post Jobs and Services.',
  titleFr: 'Bienvenue sur Judmi ! 👋',
  messageFr: 'Bonjour ! Merci d’avoir rejoint notre communauté. Complétez votre profil pour publier des emplois et des services.',
  updatedAt: new Date().toISOString(),
  updatedBy: 'system'
};

// Initial Registered Current User
const DEFAULT_USER: UserProfile = {
  id: 'guest_visitor',
  username: 'guest',
  fullName: 'Guest Visitor',
  displayName: 'Guest',
  phoneNumber: '',
  role: 'user',
  dateOfBirth: '',
  age: 0,
  gender: 'other',
  genderPreference: 'everyone',
  nationality: '',
  countryCode: 'CM',
  currency: 'XAF',
  preferredLanguage: 'en',
  town: 'Bamenda',
  neighborhood: '',
  profilePicture: '',
  photos: [],
  videos: [],
  bio: '',
  interests: [],
  relationshipIntention: 'Friendship',
  isVerified: false,
  kycStatus: 'unverified',
  status: 'active',
  registrationVoiceUrl: '',
  registrationVoiceDuration: 0,
  registrationVoiceDate: '',
  isPremium: false,
  referralCode: '',
  registrationTier: 'simple',
  walletId: '',
  canApproveWallets: false,
  canSendBroadcasts: false,
  createdAt: ''
};

const INITIAL_USERS: UserProfile[] = [];

const INITIAL_ADS: Advertisement[] = [];
const INITIAL_MATCHES: MatchConversation[] = [];
const INITIAL_MESSAGES: ChatMessage[] = [];
const INITIAL_LINKUPS: LinkUpPost[] = [];
const INITIAL_TALK_POSTS: TalkPost[] = [];
const INITIAL_TALK_REPLIES: TalkReply[] = [];
const INITIAL_EVENTS: EventItem[] = [];
const INITIAL_TRANSACTIONS: WalletTransaction[] = [];
const INITIAL_NOTIFICATIONS: InAppNotification[] = [];
const INITIAL_REPORTS: ModerationReport[] = [];
const INITIAL_AUDIT_LOGS: AdminAuditLog[] = [];

const IDB_NAME = 'judmispark_idb_kv';
const IDB_STORE = 'kv';

class StorageManager {
  private notifListeners: ((notif: InAppNotification) => void)[] = [];
  private memoryStore: Map<string, string> = new Map();
  private dirtyKeys: Set<string> = new Set();
  private offloadingKeys: Set<string> = new Set();
  private idbPromise: Promise<IDBDatabase | null> | null = null;
  private accountStateWrites: Map<string, Promise<void>> = new Map();
  private profileWrite: Promise<void> = Promise.resolve();
  private matchHydrationInFlight = false;
  private matchMigrationDone = false;
  private followsHydrationInFlight = false;
  private followsWriteInFlight = 0;
  private followsMigrationDone = false;
  private communityHydrationInFlight = false;
  private communityMigrationDone = false;
  private sharedHydrationInFlight = false;
  private sharedMigrationDone = false;
  private adminMigrationDone = false;
  private supportMigrationDone = false;
  private syncingMessageIds: Set<string> = new Set();
  private syncedChargeRefs: Set<string> = new Set();
  private serverWalletByUserId: Map<string, {
    walletId: string;
    confirmedTopupsCfa: number;
    receivedTransfersCfa: number;
    sentTransfersCfa: number;
    balanceCfa: number;
    transferIds: Set<string>;
    roommateAccessExpiresAt?: string | null;
  }> = new Map();

  constructor() {
    if (typeof window !== 'undefined') {
      void this.hydrateFromIndexedDb();
      setTimeout(() => this.sweepExistingLargeMediaKeys(), 300);
    }
  }

  async hydrateAccountState(): Promise<void> {
    try {
      const response = await fetch('/api/app/state', {
        credentials: 'same-origin',
        cache: 'no-store'
      });
      if (!response.ok) return;
      const payload = await response.json() as { records?: Array<{ key: string; value: unknown }> };
      const records = Array.isArray(payload.records) ? payload.records : [];

      for (const key of SERVER_ACCOUNT_STATE_KEYS) {
        this.memoryStore.delete(key);
        const record = records.find((entry) => entry.key === key);
        if (record) {
          this.memoryStore.set(key, JSON.stringify(this.fromServerAccountState(key, record.value)));
        }
      }
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('judmispark_storage_hydrated'));
      }
    } catch {
      // Keep the authenticated app usable if preferences are temporarily unavailable.
    }
  }

  async hydrateProfiles(): Promise<void> {
    try {
      const response = await fetch('/api/profiles', {
        credentials: 'same-origin',
        cache: 'no-store'
      });
      if (!response.ok) return;
      const payload = await response.json() as { profiles?: UserProfile[] };
      if (!Array.isArray(payload.profiles)) return;
      // A default/stock/Google avatar can never be a fully registered profile.
      const normalized = payload.profiles.map((p) =>
        p.registrationTier === 'full' && isDefaultAvatar(p.profilePicture)
          ? { ...p, registrationTier: 'simple' as const, registrationVoiceUrl: '', registrationVoiceDuration: 0 }
          : p
      );
      this.setUsers(normalized);

      // Keep the signed-in user's cached copy in sync with the server so a
      // profile-picture (or name/bio) change shows everywhere — including
      // visitor-facing views. Preserve private/local-only fields that the
      // public directory endpoint does not expose.
      const me = this.getCurrentUser();
      const serverMe = payload.profiles.find((p) => p.id === me.id);
      if (serverMe) {
        const merged: UserProfile = {
          ...me,
          ...serverMe,
          // Private fields stay local; public fields come from the server.
          walletId: me.walletId || serverMe.walletId,
          role: me.role || serverMe.role,
          kycStatus: me.kycStatus || serverMe.kycStatus,
          email: me.email,
          phoneNumber: serverMe.phoneNumber || me.phoneNumber,
          photos:
            Array.isArray(serverMe.photos) && serverMe.photos.length
              ? serverMe.photos
              : me.photos,
          videos: Array.isArray(serverMe.videos) ? serverMe.videos : me.videos,
          profilePicture: serverMe.profilePicture || me.profilePicture
        };
        this.setCurrentUser(merged);
      }
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('judmispark_storage_hydrated'));
      }
    } catch {
      // Keep the account profile usable if directory lookup is temporarily unavailable.
    }
  }

  async hydrateMarketplace(): Promise<void> {
    try {
      const [jobsRes, servicesRes] = await Promise.all([
        fetch('/api/marketplace/jobs', { credentials: 'same-origin', cache: 'no-store' }),
        fetch('/api/marketplace/services', { credentials: 'same-origin', cache: 'no-store' })
      ]);
      if (jobsRes.ok) {
        const jobsPayload = await jobsRes.json().catch(() => null) as { jobs?: JobListing[] } | null;
        if (Array.isArray(jobsPayload?.jobs)) {
          this.setJobs(jobsPayload.jobs);
        }
      }
      if (servicesRes.ok) {
        const servicesPayload = await servicesRes.json().catch(() => null) as { services?: WorkerServiceProfile[] } | null;
        if (Array.isArray(servicesPayload?.services)) {
          this.setWorkerServices(servicesPayload.services);
        }
      }
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('judmispark_storage_hydrated'));
      }
    } catch {
      // Keep cached marketplace listings if network fetch fails.
    }
  }

  private toServerAccountState(key: string, value: unknown): unknown {
    if (key === STORAGE_KEYS.PASSED_HISTORY && Array.isArray(value)) {
      return value.map((entry) => {
        const record = entry as Partial<PassedProfileRecord>;
        return { profileId: record.userId, passedAt: record.passedAt };
      });
    }
    return value;
  }

  private fromServerAccountState(key: string, value: unknown): unknown {
    if (key === STORAGE_KEYS.PASSED_HISTORY && Array.isArray(value)) {
      return value.map((entry) => {
        const record = entry as { profileId?: string; passedAt?: string };
        return { userId: record.profileId || '', passedAt: record.passedAt || '' };
      });
    }
    return value;
  }

  private persistAccountState(key: string, value: unknown): void {
    const safeValue = this.toServerAccountState(key, value);
    const previous = this.accountStateWrites.get(key) || Promise.resolve();
    const write = previous.catch(() => undefined).then(async () => {
      const response = await fetch('/api/app/state', {
        method: 'PUT',
        credentials: 'same-origin',
        cache: 'no-store',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ key, value: safeValue })
      });
      if (!response.ok) {
        throw new Error(`Account state write failed (${response.status}).`);
      }
    }).catch((error) => {
      console.warn('Could not save account preference to the server.', error);
    });
    this.accountStateWrites.set(key, write);
  }

  hasVipAccess(user?: Partial<UserProfile> | null): boolean {
    return hasVipAccess(user);
  }

  private openIdb(): Promise<IDBDatabase | null> {
    if (this.idbPromise) return this.idbPromise;
    if (typeof indexedDB === 'undefined') {
      this.idbPromise = Promise.resolve(null);
      return this.idbPromise;
    }
    this.idbPromise = new Promise((resolve) => {
      try {
        const req = indexedDB.open(IDB_NAME, 1);
        req.onupgradeneeded = () => {
          const db = req.result;
          if (!db.objectStoreNames.contains(IDB_STORE)) {
            db.createObjectStore(IDB_STORE);
          }
        };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => resolve(null);
      } catch {
        resolve(null);
      }
    });
    return this.idbPromise;
  }

  private async writeToIdb(key: string, serialized: string): Promise<void> {
    const db = await this.openIdb();
    if (!db) return;
    try {
      await new Promise<void>((resolve) => {
        const tx = db.transaction(IDB_STORE, 'readwrite');
        tx.objectStore(IDB_STORE).put(serialized, key);
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
        tx.onabort = () => resolve();
      });
    } catch {
      // Ignore IDB write failure
    }
  }

  private async hydrateFromIndexedDb(): Promise<void> {
    const db = await this.openIdb();
    if (!db) return;
    try {
      const entries = await new Promise<[string, string][]>((resolve) => {
        const tx = db.transaction(IDB_STORE, 'readonly');
        const store = tx.objectStore(IDB_STORE);
        const keysReq = store.getAllKeys();
        const valsReq = store.getAll();
        tx.oncomplete = () => {
          const keys = (keysReq.result || []) as string[];
          const vals = (valsReq.result || []) as string[];
          const paired: [string, string][] = [];
          for (let i = 0; i < keys.length; i++) {
            if (typeof keys[i] === 'string' && typeof vals[i] === 'string') {
              paired.push([keys[i], vals[i]]);
            }
          }
          resolve(paired);
        };
        tx.onerror = () => resolve([]);
      });

      let hydratedAny = false;
      for (const [key, val] of entries) {
        if (SERVER_OWNED_KEYS.has(key)) continue;
        if (this.dirtyKeys.has(key)) continue;
        const currentLs = this.safeLocalStorageGet(key);
        // Prefer IDB if localStorage was empty or compacted smaller than full IDB record
        if (currentLs === null || val.length > currentLs.length) {
          this.memoryStore.set(key, val);
          hydratedAny = true;
        }
      }
      if (hydratedAny && typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('judmispark_storage_hydrated'));
      }
    } catch {
      // Ignore IDB hydration failure
    }
  }

  private safeLocalStorageGet(key: string): string | null {
    if (SERVER_OWNED_KEYS.has(key)) return null;
    try {
      return localStorage.getItem(key);
    } catch {
      return null;
    }
  }

  private compactValueForLocalStorage(
    value: unknown,
    maxDataLen: number,
    stripVideoAudio: boolean
  ): unknown {
    if (typeof value === 'string') {
      if (value.startsWith('data:')) {
        if (
          stripVideoAudio &&
          (value.startsWith('data:video/') || value.startsWith('data:audio/')) &&
          value.length > 8192
        ) {
          return '';
        }
        if (value.length > maxDataLen) {
          return '';
        }
      }
      return value;
    }
    if (Array.isArray(value)) {
      return value.map((item) =>
        this.compactValueForLocalStorage(item, maxDataLen, stripVideoAudio)
      );
    }
    if (value && typeof value === 'object') {
      const out: Record<string, unknown> = {};
      for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
        out[k] = this.compactValueForLocalStorage(v, maxDataLen, stripVideoAudio);
      }
      return out;
    }
    return value;
  }

  private pruneLocalStorage(excludeKey: string): void {
    try {
      const trimArrayKey = (k: string, maxItems: number) => {
        if (k === excludeKey) return;
        const raw = this.safeLocalStorageGet(k);
        if (!raw) return;
        try {
          const parsed = JSON.parse(raw);
          if (Array.isArray(parsed) && parsed.length > maxItems) {
            localStorage.setItem(k, JSON.stringify(parsed.slice(0, maxItems)));
          }
        } catch {
          // Ignore malformed entry
        }
      };

      trimArrayKey(STORAGE_KEYS.AUDIT_LOGS, 20);
      trimArrayKey(STORAGE_KEYS.NOTIFICATIONS, 25);
      trimArrayKey(STORAGE_KEYS.HEARTBEATS, 10);
      trimArrayKey(STORAGE_KEYS.PAGE_TRAFFIC, 15);

      // Compact any large inline base64 data URLs on other keys in localStorage
      // (Full unclipped copies stay intact in memoryStore and IndexedDB.)
      const allKeys = Object.values(STORAGE_KEYS);
      for (const k of allKeys) {
        if (k === excludeKey || k === STORAGE_KEYS.AUTH_LOGGED_IN) continue;
        const raw = this.safeLocalStorageGet(k);
        if (!raw || raw.length < 40_000 || !raw.includes('"data:')) continue;
        try {
          const parsed = JSON.parse(raw);
          const compacted = this.compactValueForLocalStorage(parsed, 32_000, true);
          const compactRaw = JSON.stringify(compacted);
          if (compactRaw.length < raw.length) {
            localStorage.setItem(k, compactRaw);
          }
        } catch {
          // Ignore individual key failure
        }
      }
    } catch {
      // Ignore pruning errors
    }
  }

  private persistToLocalStorageSafe<T>(key: string, value: T, serialized: string): void {
    if (typeof localStorage === 'undefined') return;
    try {
      localStorage.setItem(key, serialized);
      return;
    } catch {
      // QuotaExceededError or security restriction — recover silently
    }

    this.pruneLocalStorage(key);
    try {
      localStorage.setItem(key, serialized);
      return;
    } catch {
      // Key itself is oversized for 5MB localStorage — store a compacted mirror in localStorage
      // while full unclipped state lives safely in memoryStore + IndexedDB.
    }

    const passes: [number, boolean][] = [
      [64_000, true],
      [16_000, true],
      [2_048, true]
    ];
    for (const [maxLen, stripAv] of passes) {
      try {
        const compacted = this.compactValueForLocalStorage(value, maxLen, stripAv);
        localStorage.setItem(key, JSON.stringify(compacted));
        return;
      } catch {
        // Try tighter compaction
      }
    }
  }

  private async offloadOversizedDataUrls(value: unknown): Promise<{ changed: boolean; next: unknown }> {
    // Do not upload unknown nested data URLs: KYC, payment, chat, and report evidence
    // shares this store. Public assets opt in through mediaUpload.ts at their call site.
    return { changed: false, next: value };
  }

  private scheduleKeyMediaOffload(key: string): void {
    if (typeof window === 'undefined' || this.offloadingKeys.has(key)) return;
    this.offloadingKeys.add(key);
    setTimeout(async () => {
      try {
        const raw = this.memoryStore.get(key) ?? this.safeLocalStorageGet(key);
        if (!raw || raw.length < 48_000 || !raw.includes('"data:')) return;
        const parsed = JSON.parse(raw);
        const { changed, next } = await this.offloadOversizedDataUrls(parsed);
        if (changed) {
          const nextSerialized = JSON.stringify(next);
          this.memoryStore.set(key, nextSerialized);
          void this.writeToIdb(key, nextSerialized);
          this.persistToLocalStorageSafe(key, next, nextSerialized);
        }
      } catch {
        // Ignore background offload failures
      } finally {
        this.offloadingKeys.delete(key);
      }
    }, 60);
  }

  private sweepExistingLargeMediaKeys(): void {
    try {
      for (const key of Object.values(STORAGE_KEYS)) {
        const raw = this.safeLocalStorageGet(key);
        if (raw && raw.length > 48_000 && raw.includes('"data:')) {
          this.scheduleKeyMediaOffload(key);
        }
      }
    } catch {
      // Ignore sweep failure
    }
  }

  public onNotificationAdded(callback: (notif: InAppNotification) => void): () => void {
    this.notifListeners.push(callback);
    return () => {
      this.notifListeners = this.notifListeners.filter(cb => cb !== callback);
    };
  }

  private getItem<T>(key: string, defaultValue: T): T {
    try {
      const memData = this.memoryStore.get(key);
      const data = memData !== undefined
        ? memData
        : SERVER_OWNED_KEYS.has(key)
          ? null
          : this.safeLocalStorageGet(key);
      return data ? JSON.parse(data) : defaultValue;
    } catch {
      return defaultValue;
    }
  }

  private setItem<T>(key: string, value: T): void {
    const serialized = JSON.stringify(value);
    this.dirtyKeys.add(key);
    this.memoryStore.set(key, serialized);
    if (SERVER_ACCOUNT_STATE_KEYS.has(key)) {
      this.persistAccountState(key, value);
      return;
    }
    if (SERVER_MEMORY_ONLY_KEYS.has(key)) return;
    if (typeof window !== 'undefined') {
      void this.writeToIdb(key, serialized);
    }
    this.persistToLocalStorageSafe(key, value, serialized);
    if (serialized.length > 60_000 && serialized.includes('"data:')) {
      this.scheduleKeyMediaOffload(key);
    }
  }

  isUserLoggedIn(): boolean {
    const mem = this.memoryStore.get(STORAGE_KEYS.AUTH_LOGGED_IN);
    const raw = mem;
    if (raw === undefined) return false;
    return raw === 'true';
  }

  setUserLoggedIn(loggedIn: boolean): void {
    const val = loggedIn ? 'true' : 'false';
    this.dirtyKeys.add(STORAGE_KEYS.AUTH_LOGGED_IN);
    this.memoryStore.set(STORAGE_KEYS.AUTH_LOGGED_IN, val);
  }

  logoutUser(): void {
    this.setUserLoggedIn(false);
    for (const key of SERVER_ACCOUNT_STATE_KEYS) this.memoryStore.delete(key);
    this.memoryStore.delete(STORAGE_KEYS.CURRENT_USER);
    this.memoryStore.delete(STORAGE_KEYS.USERS);
    this.serverWalletByUserId.clear();
    this.syncedChargeRefs.clear();
  }

  loginUserWithId(_userId: string): UserProfile | null {
    return null;
  }

  loginUserWithEmail(_email: string, _password?: string): { success: boolean; user?: UserProfile; message?: string } {
    return { success: false, message: 'Sign in through the secure server login form.' };
  }

  loginUserWithPhone(_phoneNumber: string, _pin?: string): { success: boolean; user?: UserProfile; message?: string } {
    return { success: false, message: 'Sign in through the secure server login form.' };
  }

  getCurrentUser(): UserProfile {
    const user = this.getItem<UserProfile>(STORAGE_KEYS.CURRENT_USER, DEFAULT_USER);
    if (!user.username) {
      user.username = (user.displayName || user.fullName || user.id).toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 16);
    }
    if (hasVipAccess(user)) {
      user.isPremium = true;
    }
    if (!user.lastSeenAt) {
      user.lastSeenAt = user.createdAt || new Date(Date.now() - 5 * 60 * 1000).toISOString();
    }
    if (!Array.isArray(user.photos) || user.photos.length === 0) {
      user.photos = user.profilePicture ? [user.profilePicture] : DEFAULT_USER.photos;
    }
    if (!Array.isArray(user.videos)) {
      user.videos = DEFAULT_USER.videos || [];
    }
    return user;
  }

  setCurrentUser(user: UserProfile): void {
    const normalized: UserProfile = {
      ...user,
      isPremium: hasVipAccess(user) ? true : Boolean(user.isPremium)
    };
    this.setItem(STORAGE_KEYS.CURRENT_USER, normalized);
    const users = this.getUsers();
    const idx = users.findIndex(u => u.id === normalized.id);
    if (idx >= 0) {
      users[idx] = normalized;
    } else {
      users.push(normalized);
    }
    this.setItem(STORAGE_KEYS.USERS, users);
  }

  setUsers(users: UserProfile[]): void {
    this.setItem(STORAGE_KEYS.USERS, users);
  }

  getUsers(): UserProfile[] {
    const users = this.getItem<UserProfile[]>(STORAGE_KEYS.USERS, INITIAL_USERS);
    return users.map((u, idx) => {
      const fallbackUsername = (u.displayName || u.fullName || u.id).toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 16);
      const photos = Array.isArray(u.photos) && u.photos.length > 0 
        ? u.photos 
        : (u.profilePicture ? [u.profilePicture] : []);
      const videos = Array.isArray(u.videos) ? u.videos : [];
      const registrationTier = u.registrationTier || 'simple';
      const vip = hasVipAccess({ ...u, registrationTier });
      const fallbackLastSeen =
        u.lastSeenAt ||
        new Date(Date.now() - ((idx + 1) * 17 + 3) * 60 * 1000).toISOString();
      return {
        ...u,
        username: u.username || fallbackUsername,
        kycStatus: u.kycStatus || 'unverified',
        registrationTier,
        isPremium: vip,
        lastSeenAt: fallbackLastSeen,
        photos,
        videos
      };
    });
  }

  getAds(): Advertisement[] {
    return this.getItem(STORAGE_KEYS.ADS, INITIAL_ADS);
  }

  setAds(ads: Advertisement[]): void {
    const before = this.getAds();
    this.setItem(STORAGE_KEYS.ADS, ads);
    this.syncCollectionDiff('ads', before, ads, 'createdBy', () =>
      this.getCurrentUser()?.role === 'admin' || this.getCurrentUser()?.canSendBroadcasts === true
    );
  }

  recordAdImpression(adId: string): void {
    const ads = this.getAds();
    const ad = ads.find(a => a.id === adId);
    if (ad) {
      ad.impressions = (ad.impressions || 0) + 1;
      this.setAds(ads);
    }
  }

  recordAdClick(adId: string): void {
    const ads = this.getAds();
    const ad = ads.find(a => a.id === adId);
    if (ad) {
      ad.clicks = (ad.clicks || 0) + 1;
      this.setAds(ads);
    }
  }

  getMatches(): MatchConversation[] {
    return this.getItem(STORAGE_KEYS.MATCHES, INITIAL_MATCHES);
  }

  setMatches(matches: MatchConversation[]): void {
    const before = this.getMatches();
    this.setItem(STORAGE_KEYS.MATCHES, matches);
    // Server-sync brand-new conversations so matches created on this device
    // also exist on the other person's devices (and this account's others).
    if (typeof window === 'undefined') return;
    const me = this.getCurrentUser()?.id;
    if (!me) return;
    for (const conv of matches) {
      if (before.some((b) => b.id === conv.id)) continue;
      if (!conv.participants.includes(me)) continue;
      const other = conv.participants.find((id) => id !== me);
      if (!other) continue;
      void fetch('/api/match/conversations', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          conversationId: conv.id,
          withUserId: other,
          matchSource: conv.matchSource || 'match',
          lastMessageText: conv.lastMessageText || '',
          lastMessageSenderId: conv.lastMessageSenderId || ''
        })
      }).catch(() => undefined);
    }
  }

  getMessages(): ChatMessage[] {
    return this.getItem(STORAGE_KEYS.MESSAGES, INITIAL_MESSAGES);
  }

  setMessages(messages: ChatMessage[], options?: { skipSync?: boolean }): void {
    const beforeIds = new Set(this.getMessages().map((m) => m.id));
    this.setItem(STORAGE_KEYS.MESSAGES, messages);
    // Server-sync newly appended outgoing messages (idempotent by message id),
    // unless the caller (e.g. ChatModal) is managing the upload+send lifecycle.
    if (options?.skipSync || typeof window === 'undefined') return;
    const me = this.getCurrentUser()?.id;
    if (!me) return;
    for (const msg of messages) {
      if (beforeIds.has(msg.id) || msg.senderId !== me) continue;
      void this.syncChatMessageToServer(msg);
    }
  }

  queueChatMessageSync(msg: ChatMessage): void {
    if (typeof window === 'undefined') return;
    const me = this.getCurrentUser()?.id;
    if (!me || msg.senderId !== me) return;
    void this.syncChatMessageToServer(msg);
  }

  // Ids of messages the server has already accepted. Persisted so a page
  // refresh (which resets every in-memory migration flag) can never re-post
  // an already-sent message and re-notify the other person.
  private getSyncedMessageIds(): Set<string> {
    try {
      const raw = localStorage.getItem('judmispark_synced_message_ids');
      const parsed = raw ? JSON.parse(raw) : [];
      return new Set(Array.isArray(parsed) ? parsed.filter((id): id is string => typeof id === 'string') : []);
    } catch {
      return new Set();
    }
  }

  private markMessageSyncedToServer(id: string): void {
    if (!id || typeof window === 'undefined') return;
    try {
      const ids = this.getSyncedMessageIds();
      ids.add(id);
      localStorage.setItem('judmispark_synced_message_ids', JSON.stringify(Array.from(ids).slice(-1000)));
    } catch { /* storage unavailable: server-side dedupe still protects */ }
  }

  public markChatMessageSyncedToServer(id: string): void {
    this.markMessageSyncedToServer(id);
  }

  private isMessageSyncedToServer(id: string): boolean {
    return Boolean(id) && this.getSyncedMessageIds().has(id);
  }

  private async syncChatMessageToServer(msg: ChatMessage): Promise<void> {
    if (this.syncingMessageIds.has(msg.id) || this.isMessageSyncedToServer(msg.id)) return;
    this.syncingMessageIds.add(msg.id);
    try {
      let imageUrl = msg.imageUrl || '';
      if (imageUrl.startsWith('data:')) {
        const uploaded = await uploadDataUrlToServer(imageUrl, undefined, true);
        if (uploaded.startsWith('/api/media/') || /^https:\/\//.test(uploaded)) {
          imageUrl = uploaded;
        }
      }
      let voiceUrl = msg.voiceUrl || '';
      if (voiceUrl.startsWith('blob:')) {
        try {
          const blob = await (await fetch(voiceUrl)).blob();
          const uploaded = await processAndUploadMediaFile(
            new File([blob], 'voice-note.webm', { type: blob.type || 'audio/webm' }),
            { publicUpload: true }
          );
          if (uploaded.startsWith('/api/media/') || /^https:\/\//.test(uploaded)) {
            voiceUrl = uploaded;
          }
        } catch {
          voiceUrl = '';
        }
      }
      const usableMedia = (url: string) => url.startsWith('/api/media/') || /^https:\/\//.test(url);
      const safeText = (msg.text || '').trim();
      const safeImage = usableMedia(imageUrl) ? imageUrl : '';
      const safeVoice = usableMedia(voiceUrl) ? voiceUrl : '';
      if (!safeText && !safeImage && !safeVoice) {
        return;
      }
      const response = await fetch('/api/match/messages', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: msg.id,
          conversationId: msg.conversationId,
          withUserId: msg.receiverId,
          text: safeText,
          imageUrl: safeImage,
          voiceUrl: safeVoice,
          voiceDuration: msg.voiceDuration,
          isVoiceNote: msg.isVoiceNote,
          replyTo: msg.replyTo,
          createdAt: msg.createdAt
        })
      });
      if (response.ok) {
        this.markMessageSyncedToServer(msg.id);
        const saved = (await response.json().catch(() => null))?.message;
        if (saved?.id && saved.id !== msg.id) {
          this.markMessageSyncedToServer(saved.id);
          this.setItem(
            STORAGE_KEYS.MESSAGES,
            this.getMessages().map((m) => (m.id === msg.id ? saved : m))
          );
        }
      } else if (
        response.status >= 400 &&
        response.status < 500 &&
        response.status !== 408 &&
        response.status !== 425 &&
        response.status !== 429
      ) {
        // Definitively rejected by the server — drop from local storage so it cannot reappear later.
        this.setItem(
          STORAGE_KEYS.MESSAGES,
          this.getMessages().filter((m) => m.id !== msg.id)
        );
      }
    } catch {
      // Offline or transiently unavailable: the local copy remains and a
      // later hydrate migration will retry uploading it.
    } finally {
      this.syncingMessageIds.delete(msg.id);
    }
  }

  private pairKey(participants: string[]): string {
    return [...participants].sort().join('|');
  }

  async hydrateMatchChat(): Promise<boolean> {
    if (this.matchHydrationInFlight || typeof window === 'undefined') return false;
    const me = this.getCurrentUser()?.id;
    if (!me) return false;
    this.matchHydrationInFlight = true;
    try {
      const fetchConversations = async (): Promise<MatchConversation[] | null> => {
        const response = await fetch('/api/match/conversations', { credentials: 'same-origin', cache: 'no-store' });
        if (!response.ok) return null;
        const data = await response.json().catch(() => ({}));
        return Array.isArray(data?.conversations) ? data.conversations : null;
      };

      let serverConvs = await fetchConversations();
      if (!serverConvs) return false;

      // Fetch likes up front so the one-time local migration never re-posts
      // likes the server already knows about (which used to re-notify).
      let likesData: any = null;
      try {
        const likesResponse = await fetch('/api/match/likes', { credentials: 'same-origin', cache: 'no-store' });
        if (likesResponse.ok) likesData = await likesResponse.json().catch(() => null);
      } catch {
        // Keep local likes if the server list is unavailable.
      }
      const serverLikePairs = new Set<string>(
        (Array.isArray(likesData?.likes) ? likesData.likes : [])
          .map((l: any) => `${l.fromUserId}|${l.toUserId}`)
      );

      let migratedAny = false;
      if (!this.matchMigrationDone) {
        this.matchMigrationDone = true;
        const serverIds = new Set(serverConvs.map((c) => c.id));
        const serverPairs = new Set(serverConvs.map((c) => this.pairKey(c.participants)));
        for (const conv of this.getMatches()) {
          if (!conv.participants.includes(me)) continue;
          if (serverIds.has(conv.id) || serverPairs.has(this.pairKey(conv.participants))) continue;
          const other = conv.participants.find((id) => id !== me);
          if (!other) continue;
          try {
            const created = await fetch('/api/match/conversations', {
              method: 'POST',
              credentials: 'same-origin',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ conversationId: conv.id, withUserId: other, matchSource: conv.matchSource || 'match' })
            });
            if (!created.ok) continue;
            migratedAny = true;
            const localMsgs = this.getMessages()
              .filter((m) => m.conversationId === conv.id)
              .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
            for (const msg of localMsgs) {
              if (msg.senderId === me) await this.syncChatMessageToServer(msg);
            }
          } catch {
            // Unknown/demo users fail here and simply stay local-only below.
          }
        }
        // Upload this account's locally recorded likes once. Skip pairs the
        // server already has — re-posting them re-notified the recipient.
        for (const like of this.getLikes().filter((l) => l.fromUserId === me).slice(0, 100)) {
          if (serverLikePairs.has(`${me}|${like.toUserId}`)) continue;
          try {
            await fetch('/api/match/likes', {
              method: 'POST',
              credentials: 'same-origin',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ id: like.id, toUserId: like.toUserId, type: like.type })
            });
          } catch {
            // Best-effort migration only.
          }
        }
        if (migratedAny) {
          serverConvs = (await fetchConversations()) || serverConvs;
        }
      }

      const serverIds = new Set(serverConvs.map((c) => c.id));
      const serverPairs = new Set(serverConvs.map((c) => this.pairKey(c.participants)));
      const local = this.getMatches();
      const localKept = local.filter(
        (m) => m.participants.includes(me) && !serverIds.has(m.id) && !serverPairs.has(this.pairKey(m.participants))
      );
      const othersLocal = local.filter((m) => !m.participants.includes(me));
      const merged = [...serverConvs, ...localKept, ...othersLocal];
      let changed = JSON.stringify(merged) !== JSON.stringify(local);
      if (changed) {
        this.setItem(STORAGE_KEYS.MATCHES, merged);
      }

      // Likes: merge the already-fetched server copies with local-only ones.
      if (Array.isArray(likesData?.likes)) {
        const serverPairsLikes = new Set<string>(likesData.likes.map((l: LikeRecord) => `${l.fromUserId}|${l.toUserId}`));
        const localLikes = this.getLikes();
        const keptLikes = localLikes.filter((l) => !serverPairsLikes.has(`${l.fromUserId}|${l.toUserId}`));
        const mergedLikes = [...likesData.likes, ...keptLikes];
        if (JSON.stringify(mergedLikes) !== JSON.stringify(localLikes)) {
          this.setItem(STORAGE_KEYS.LIKES, mergedLikes);
          changed = true;
        }
      }

      if (changed) {
        window.dispatchEvent(new CustomEvent('judmispark_storage_hydrated'));
      }
      return changed;
    } catch {
      return false;
    } finally {
      this.matchHydrationInFlight = false;
    }
  }

  async hydrateNotifications(): Promise<void> {
    if (typeof window === 'undefined') return;
    const me = this.getCurrentUser()?.id;
    if (!me) return;
    try {
      const response = await fetch('/api/push/notifications', { credentials: 'same-origin', cache: 'no-store' });
      if (!response.ok) return;
      const data = await response.json().catch(() => ({}));
      if (!Array.isArray(data?.notifications)) return;
      // Preserve the server type so support/wallet/system notifications reach
      // their dedicated handlers instead of all becoming generic "match" rows.
      const knownTypes = new Set([
        'match', 'message', 'call', 'voice_requirement', 'talk_reply', 'linkup_reply',
        'event_join', 'spark_received', 'spark_gift', 'withdrawal_status', 'wallet_topup',
        'wallet_update', 'admin_alert', 'premium_unlocked', 'kyc_status', 'escrow_update',
        'travel_update', 'travel_alert', 'travel_route_alert', 'online_alert',
        'online_alert_expiry', 'job_inquiry', 'job_alert', 'saved_listing_alert',
        'savings_invite', 'djangi', 'djangi_contribution', 'djangi_payout', 'djangi_penalty',
        'allowance_due', 'allowance_request', 'admin_support',
        'admin_welcome', 'welcome', 'broadcast', 'page_message', 'follow', 'system'
      ]);
      // WhatsApp-style identity: the person who caused the notification
      // (sender_app_user_id from the server). Legacy rows without it fall back
      // to the like tag, then conversation id, then sender name. Every type
      // from the same person shares one key so they fold under one row.
      // Legacy rows (no sender_app_user_id) still carry a match conversation id;
      // resolve it to the other participant so old likes/calls/messages from one
      // person also fold under that one person's row.
      const matchPeerByConv = new Map<string, string>();
      for (const m of this.getMatches()) {
        if (!Array.isArray(m.participants) || !m.participants.includes(me)) continue;
        const other = m.participants.find((p) => p !== me);
        if (other) matchPeerByConv.set(m.id, other);
      }
      const peerKeyFromRow = (row: any): string => {
        const senderId = String(row.senderAppUserId || '').trim();
        if (senderId) return `peer:${senderId}`;
        const tag = String(row.tag || '');
        const like = tag.match(/^like-([A-Za-z0-9_-]+)-/);
        if (like) return `peer:${like[1]}`;
        const follow = tag.match(/^follow-([A-Za-z0-9_-]+)-/);
        if (follow) return `peer:${follow[1]}`;
        const conv = String(row.conversationId || '').trim();
        if (conv) {
          const matchPeer = matchPeerByConv.get(conv);
          if (matchPeer) return `peer:${matchPeer}`;
          return `peer:${conv}`;
        }
        const sender = String(row.senderName || row.title || '').trim();
        return sender ? `peer:${sender}` : `peer:${row.id}`;
      };
      const serverNotifs: InAppNotification[] = data.notifications.map((row: any) => {
        const t = String(row.type || '');
        const type = t === 'call_missed'
          ? 'call'
          : knownTypes.has(t)
            ? (t as InAppNotification['type'])
            : 'match';
        const senderId = String(row.senderAppUserId || '').trim();
        let message = CHAT_NOTIFICATION_TYPES.has(type)
          ? (row.body || row.fullBody || '')
          : (row.fullBody || row.body || '');
        let extraCount = 0;
        if (CHAT_NOTIFICATION_TYPES.has(type)) {
          // The server stores the folded message list as a JSON array in
          // full_body (latest last). Show the LATEST message as the preview
          // (like the Match page chat list) and keep the rest as a +N badge.
          let parsed: unknown = null;
          try { parsed = JSON.parse(String(row.fullBody || '')); } catch { parsed = null; }
          if (Array.isArray(parsed) && parsed.length) {
            message = String(parsed[parsed.length - 1] || '').trim();
            extraCount = Math.max(0, parsed.length - 1);
          } else {
            const lines = String(row.body || '').split('\n').map((s) => s.trim()).filter(Boolean);
            const tailIdx = lines.length - 1;
            const plus = String(lines[tailIdx] || '').match(/^\+(\d+) other messages?$/);
            if (plus) {
              extraCount = Number(plus[1]);
              lines.pop();
            }
            message = lines[lines.length - 1] || row.body || '';
          }
        }
        return {
          id: row.id,
          userId: me,
          title: row.senderName || row.title || 'JudmiSpark',
          message,
          type,
          relatedId: row.conversationId || '',
          groupKey: peerKeyFromRow(row),
          senderId: senderId || undefined,
          senderPhoto: typeof row.senderPhoto === 'string' && row.senderPhoto ? row.senderPhoto : undefined,
          extraCount,
          read: Boolean(row.readAt),
          createdAt: row.createdAt
        };
      });
      const local = this.getNotifications();
      // Merge, never blindly replace: server rows are the cross-device
      // truth, BUT a locally read notification stays read (read on either
      // side wins), locally generated items (notif_ ids) survive, and rows
      // deleted server-side (clear-all) do not resurrect.
      const localById = new Map(local.map((n) => [n.id, n]));
      const serverIds = new Set(serverNotifs.map((n) => n.id));
      const mergedMine = serverNotifs.map((serverNotif) => {
        const localNotif = localById.get(serverNotif.id);
        return localNotif && !serverNotif.read ? { ...serverNotif, read: localNotif.read } : serverNotif;
      });
      const serverChatConvs = new Set(
        serverNotifs
          .filter((n) => CHAT_NOTIFICATION_TYPES.has(n.type) && n.relatedId)
          .map((n) => String(n.relatedId))
      );
      const localOnlyMine = local.filter(
        (n) =>
          n.userId === me &&
          !serverIds.has(n.id) &&
          String(n.id).startsWith('notif_') &&
          // Never keep a local chat copy when the server already has that
          // conversation — it would show the same thread twice.
          !(CHAT_NOTIFICATION_TYPES.has(n.type) && n.relatedId && serverChatConvs.has(String(n.relatedId)))
      );
      const merged = [...mergedMine, ...localOnlyMine, ...local.filter((n) => n.userId !== me)].sort(
        (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
      );
      if (JSON.stringify(merged) !== JSON.stringify(local)) {
        this.setItem(STORAGE_KEYS.NOTIFICATIONS, merged);
        window.dispatchEvent(new CustomEvent('judmispark_storage_hydrated'));
      }
    } catch {
      // Keep local notifications if the server list is unavailable.
    }
  }

  private async uploadIfNeeded(url: string): Promise<string> {
    if (!url) return '';
    if (url.startsWith('/api/media/') || /^https:\/\//.test(url)) return url;
    if (url.startsWith('data:')) {
      const uploaded = await uploadDataUrlToServer(url, undefined, true).catch(() => '');
      return uploaded.startsWith('/api/media/') ? uploaded : '';
    }
    if (url.startsWith('blob:')) {
      try {
        const blob = await (await fetch(url)).blob();
        const uploaded = await processAndUploadMediaFile(
          new File([blob], 'chat-media.webm', { type: blob.type || 'application/octet-stream' }),
          { publicUpload: true }
        );
        return uploaded.startsWith('/api/media/') ? uploaded : '';
      } catch {
        return '';
      }
    }
    return '';
  }

  private async syncCommunityChatMessage(payload: {
    kind: 'event' | 'page' | 'trip';
    roomId: string;
    id: string;
    text?: string;
    imageUrl?: string;
    voiceUrl?: string;
    voiceDuration?: number;
    isVoiceNote?: boolean;
    channel?: string;
    receiverId?: string;
    replyTo?: ChatMessage['replyTo'];
    createdAt?: string;
    thread?: PageChatThread;
  }): Promise<void> {
    if (!payload.id || this.isMessageSyncedToServer(payload.id)) return;
    try {
      const imageUrl = payload.imageUrl ? await this.uploadIfNeeded(payload.imageUrl) : '';
      const voiceUrl = payload.voiceUrl ? await this.uploadIfNeeded(payload.voiceUrl) : '';
      const response = await fetch('/api/community/messages', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          kind: payload.kind,
          roomId: payload.roomId,
          id: payload.id,
          text: payload.text || '',
          imageUrl,
          voiceUrl,
          voiceDuration: payload.voiceDuration,
          channel: payload.channel,
          receiverId: payload.receiverId,
          replyTo: payload.replyTo,
          createdAt: payload.createdAt,
          thread: payload.thread
        })
      });
      if (response.ok) this.markMessageSyncedToServer(payload.id);
    } catch {
      // Offline: local copy stays and the one-time migration retries it.
    }
  }

  private async postCommunityMessageDelete(kind: 'event' | 'page' | 'trip', roomId: string, messageId: string): Promise<void> {
    try {
      await fetch('/api/community/messages', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'delete', kind, roomId, messageId })
      });
    } catch {
      // Best-effort; local deletion already happened.
    }
  }

  // Content signature lets us collapse the same message that exists locally
  // under a temporary id and on the server under a different id (the job-chat
  // duplicate bug). Ids remain authoritative when they match.
  private messageFingerprint(item: any): string {
    const sender = item?.senderId || item?.sender_app_user_id || '';
    const text = String(item?.text ?? item?.body ?? '').slice(0, 120);
    const created = item?.createdAt ? new Date(item.createdAt).getTime() : 0;
    const rounded = created ? Math.round(created / 2000) : 0; // tolerate ~2s clock skew
    return `${sender}|${rounded}|${text}`;
  }

  private mergeIntoKey<T extends { id: string; createdAt: string }>(key: string, incoming: T[]): void {
    const existing = this.getItem<T[]>(key, []);
    const byId = new Map(existing.map((item) => [item.id, item]));
    for (const item of incoming) byId.set(item.id, item);
    let merged = [...byId.values()];

    // Only de-duplicate across DIFFERENT ids for CHAT MESSAGE collections.
    const isMessageKey = /MESSAGE|MESSAGES|CHAT_MESSAGES/i.test(String(key));
    if (!isMessageKey) {
      this.setItem(key, merged.sort((a, b) => a.createdAt.localeCompare(b.createdAt)));
      return;
    }
    const seen = new Map<string, T>();
    const kept: T[] = [];
    for (const item of merged) {
      const looksLocal = /^(inq_msg|msg_\d|evtm_\d|pg_msg_\d|tchat_\d|sup_\d)/.test(String(item.id));
      const fp = this.messageFingerprint(item);
      const other = seen.get(fp);
      if (other) {
        // Keep the server-shaped id (authoritative), drop the local optimistic copy.
        const otherLocal = /^(inq_msg|evtm_\d|pg_msg_\d|tchat_\d|sup_\d)/.test(String(other.id));
        if (looksLocal && !otherLocal) continue;
        if (!looksLocal && otherLocal) {
          const idx = kept.findIndex((x) => x.id === other.id);
          if (idx >= 0) kept.splice(idx, 1);
          seen.delete(fp);
        } else continue;
      }
      kept.push(item);
      seen.set(fp, item);
    }
    merged = kept.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
    this.setItem(key, merged);
  }

  private async fetchCommunityRoomMessages(kind: 'event' | 'page' | 'trip', roomId: string): Promise<any[]> {
    const response = await fetch(
      `/api/community/messages?kind=${kind}&roomId=${encodeURIComponent(roomId)}`,
      { credentials: 'same-origin', cache: 'no-store' }
    );
    if (!response.ok) return [];
    const data = await response.json().catch(() => ({}));
    return Array.isArray(data?.messages) ? data.messages : [];
  }

  async hydrateEventChat(eventId: string): Promise<EventChatMessage[]> {
    try {
      const rows = await this.fetchCommunityRoomMessages('event', eventId);
      const mapped: EventChatMessage[] = rows.map((row: any) => ({
        id: row.id,
        eventId,
        senderId: row.senderId,
        senderName: row.senderName,
        senderPhoto: row.senderPhoto,
        text: row.text,
        voiceUrl: row.voiceUrl,
        voiceDuration: row.voiceDuration,
        imageUrl: row.imageUrl,
        replyTo: row.replyTo,
        read: Boolean(row.read),
        createdAt: row.createdAt
      }));
      if (mapped.length) this.mergeIntoKey(STORAGE_KEYS.EVENT_MESSAGES, mapped);
    } catch {
      // Keep local event messages.
    }
    return this.getEventMessages(eventId);
  }

  async hydratePageChat(threadId: string): Promise<PageChatMessage[]> {
    try {
      const rows = await this.fetchCommunityRoomMessages('page', threadId);
      const mapped: PageChatMessage[] = rows.map((row: any) => ({
        id: row.id,
        threadId,
        senderId: row.senderId,
        senderName: row.senderName,
        text: row.text || '',
        replyTo: row.replyTo,
        read: Boolean(row.read),
        createdAt: row.createdAt
      }));
      if (mapped.length) this.mergeIntoKey(STORAGE_KEYS.PAGE_CHAT_MESSAGES, mapped);
    } catch {
      // Keep local page messages.
    }
    return this.getPageChatMessages(threadId);
  }

  async hydrateTripChat(rideId: string): Promise<TripChatMessage[]> {
    try {
      const rows = await this.fetchCommunityRoomMessages('trip', rideId);
      const mapped: TripChatMessage[] = rows.map((row: any) => ({
        id: row.id,
        rideId,
        channel: row.channel || 'forum',
        recipientId: row.receiverId,
        senderId: row.senderId,
        senderName: row.senderName,
        text: row.text,
        imageUrl: row.imageUrl,
        voiceUrl: row.voiceUrl,
        voiceDuration: row.voiceDuration,
        isVoiceNote: row.isVoiceNote,
        replyTo: row.replyTo,
        read: Boolean(row.read),
        createdAt: row.createdAt
      }));
      if (mapped.length) this.mergeIntoKey(STORAGE_KEYS.TRIP_CHAT_MESSAGES, mapped);
    } catch {
      // Keep local trip messages.
    }
    return this.getTripChatMessages(rideId);
  }

  async hydrateCommunity(): Promise<void> {
    if (this.communityHydrationInFlight || typeof window === 'undefined') return;
    const me = this.getCurrentUser()?.id;
    if (!me) return;
    this.communityHydrationInFlight = true;
    try {
      const fetchMoments = async (): Promise<MomentStory[] | null> => {
        const response = await fetch('/api/moments', { credentials: 'same-origin', cache: 'no-store' });
        if (!response.ok) return null;
        const data = await response.json().catch(() => ({}));
        return Array.isArray(data?.moments) ? data.moments : null;
      };
      const fetchEvents = async (): Promise<EventItem[] | null> => {
        const response = await fetch('/api/events', { credentials: 'same-origin', cache: 'no-store' });
        if (!response.ok) return null;
        const data = await response.json().catch(() => ({}));
        return Array.isArray(data?.events) ? data.events : null;
      };
      const fetchThreads = async (): Promise<PageChatThread[] | null> => {
        const response = await fetch('/api/community/page-threads', { credentials: 'same-origin', cache: 'no-store' });
        if (!response.ok) return null;
        const data = await response.json().catch(() => ({}));
        return Array.isArray(data?.threads) ? data.threads : null;
      };

      let serverMoments = await fetchMoments();
      let serverEvents = await fetchEvents();
      let serverThreads = await fetchThreads();
      if (!serverMoments && !serverEvents && !serverThreads) return;

      let migrated = false;
      if (!this.communityMigrationDone) {
        this.communityMigrationDone = true;
        if (serverMoments) {
          const serverIds = new Set(serverMoments.map((m) => m.id));
          for (const moment of this.getItem<MomentStory[]>(STORAGE_KEYS.MOMENTS, [])) {
            if (moment.userId !== me || serverIds.has(moment.id)) continue;
            try {
              const res = await fetch('/api/moments', {
                method: 'POST',
                credentials: 'same-origin',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ moment })
              });
              if (res.ok) migrated = true;
            } catch {
              // Best-effort migration.
            }
          }
        }
        if (serverEvents) {
          const serverIds = new Set(serverEvents.map((e) => e.id));
          for (const event of this.getItem<EventItem[]>(STORAGE_KEYS.EVENTS, [])) {
            if (event.creatorId !== me || serverIds.has(event.id)) continue;
            try {
              const res = await fetch('/api/events', {
                method: 'POST',
                credentials: 'same-origin',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ event })
              });
              if (res.ok) migrated = true;
            } catch {
              // Best-effort migration.
            }
          }
        }
        if (serverThreads) {
          const serverIds = new Set(serverThreads.map((t) => t.id));
          for (const thread of this.getPageChatThreads()) {
            if (serverIds.has(thread.id)) continue;
            if (thread.visitorId !== me && thread.ownerId !== me) continue;
            try {
              const res = await fetch('/api/community/page-threads', {
                method: 'POST',
                credentials: 'same-origin',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ thread })
              });
              if (res.ok) migrated = true;
            } catch {
              // Best-effort migration.
            }
          }
          // Upload pre-existing local community messages (bounded).
          const localEventMsgs = this.getItem<EventChatMessage[]>(STORAGE_KEYS.EVENT_MESSAGES, [])
            .filter((m) => m.senderId === me)
            .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
            .slice(0, 200);
          for (const msg of localEventMsgs) {
            await this.syncCommunityChatMessage({
              kind: 'event', roomId: msg.eventId, id: msg.id, text: msg.text || '',
              imageUrl: msg.imageUrl || '', voiceUrl: msg.voiceUrl || '',
              voiceDuration: msg.voiceDuration, replyTo: msg.replyTo, createdAt: msg.createdAt
            });
            migrated = true;
          }
          const localPageMsgs = this.getItem<PageChatMessage[]>(STORAGE_KEYS.PAGE_CHAT_MESSAGES, [])
            .filter((m) => m.senderId === me)
            .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
            .slice(0, 200);
          for (const msg of localPageMsgs) {
            const thread = this.getPageChatThreads().find((t) => t.id === msg.threadId);
            await this.syncCommunityChatMessage({
              kind: 'page', roomId: msg.threadId, id: msg.id, text: msg.text || '',
              replyTo: msg.replyTo, createdAt: msg.createdAt, thread
            });
            migrated = true;
          }
          const localTripMsgs = this.getItem<TripChatMessage[]>(STORAGE_KEYS.TRIP_CHAT_MESSAGES, [])
            .filter((m) => m.senderId === me)
            .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
            .slice(0, 200);
          for (const msg of localTripMsgs) {
            await this.syncCommunityChatMessage({
              kind: 'trip', roomId: msg.rideId, id: msg.id, text: msg.text || '',
              imageUrl: msg.imageUrl || '', voiceUrl: msg.voiceUrl || '',
              voiceDuration: msg.voiceDuration, isVoiceNote: msg.isVoiceNote,
              channel: msg.channel, receiverId: msg.recipientId,
              replyTo: msg.replyTo, createdAt: msg.createdAt
            });
            migrated = true;
          }
        }
        if (migrated) {
          serverMoments = (await fetchMoments()) || serverMoments;
          serverEvents = (await fetchEvents()) || serverEvents;
          serverThreads = (await fetchThreads()) || serverThreads;
        }
      }

      let changed = false;
      if (serverMoments) {
        const serverIds = new Set(serverMoments.map((m) => m.id));
        const local = this.getItem<MomentStory[]>(STORAGE_KEYS.MOMENTS, []);
        const merged = [...serverMoments, ...local.filter((m) => !serverIds.has(m.id))];
        if (JSON.stringify(merged) !== JSON.stringify(local)) {
          this.setItem(STORAGE_KEYS.MOMENTS, merged);
          changed = true;
        }
      }
      if (serverEvents) {
        const serverIds = new Set(serverEvents.map((e) => e.id));
        const local = this.getItem<EventItem[]>(STORAGE_KEYS.EVENTS, []);
        const merged = [...serverEvents, ...local.filter((e) => !serverIds.has(e.id))];
        if (JSON.stringify(merged) !== JSON.stringify(local)) {
          this.setItem(STORAGE_KEYS.EVENTS, merged);
          changed = true;
        }
      }
      if (serverThreads) {
        const serverIds = new Set(serverThreads.map((t) => t.id));
        const local = this.getPageChatThreads();
        const merged = [...serverThreads, ...local.filter((t) => !serverIds.has(t.id))];
        if (JSON.stringify(merged) !== JSON.stringify(local)) {
          this.setItem(STORAGE_KEYS.PAGE_CHATS, merged);
          changed = true;
        }
      }
      if (changed) {
        window.dispatchEvent(new CustomEvent('judmispark_storage_hydrated'));
      }
    } catch {
      // Keep local community data if the server is unavailable.
    } finally {
      this.communityHydrationInFlight = false;
    }
  }

  private syncCollectionItem(collection: string, item: any): void {
    if (typeof window === 'undefined' || !item?.id) return;
    void fetch(`/api/collections/${collection}`, {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ item })
    }).catch(() => undefined);
  }

  private syncCollectionDiff(
    collection: string,
    before: any[],
    after: any[],
    ownerField: string,
    extraPredicate?: (item: any, me: string) => boolean
  ): void {
    if (typeof window === 'undefined') return;
    const me = this.getCurrentUser()?.id;
    if (!me) return;
    const isMine = (item: any) => item?.[ownerField] === me || extraPredicate?.(item, me) === true;
    for (const item of after) {
      if (!isMine(item)) continue;
      const previous = before.find((b) => b.id === item.id);
      if (previous && JSON.stringify(previous) === JSON.stringify(item)) continue;
      this.syncCollectionItem(collection, item);
    }
    const afterIds = new Set(after.map((item) => item.id));
    for (const item of before) {
      if (!isMine(item) || afterIds.has(item.id)) continue;
      void fetch(`/api/collections/${collection}`, {
        method: 'DELETE',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: item.id })
      }).catch(() => undefined);
    }
  }

  collectionInteract(collection: string, id: string, interaction: string, extra: Record<string, unknown> = {}): void {
    if (typeof window === 'undefined') return;
    void fetch(`/api/collections/${collection}`, {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'interact', id, interaction, ...extra })
    }).catch(() => undefined);
  }

  private sharedCollectionDefs(): Array<{ name: string; key: string; ownerField: string; involvesMe?: (item: any, me: string) => boolean }> {
    return [
      { name: 'linkups', key: STORAGE_KEYS.LINKUPS, ownerField: 'userId' },
      { name: 'talk_posts', key: STORAGE_KEYS.TALK_POSTS, ownerField: 'userId' },
      { name: 'talk_replies', key: STORAGE_KEYS.TALK_REPLIES, ownerField: 'userId' },
      { name: 'lifestyle_posts', key: STORAGE_KEYS.LIFESTYLE_POSTS, ownerField: 'authorId' },
      { name: 'social_pages', key: STORAGE_KEYS.SOCIAL_PAGES, ownerField: 'ownerId' },
      { name: 'travel_rides', key: STORAGE_KEYS.TRAVEL_RIDES, ownerField: 'driverId' },
      { name: 'travel_requests', key: STORAGE_KEYS.TRAVEL_REQUESTS, ownerField: 'userId' },
      { name: 'travel_request_access', key: STORAGE_KEYS.TRAVEL_REQUEST_ACCESS, ownerField: 'userId' },
      { name: 'online_alert_access', key: STORAGE_KEYS.ONLINE_ALERT_ACCESS, ownerField: 'userId' },
      { name: 'ride_bookings', key: STORAGE_KEYS.RIDE_BOOKINGS, ownerField: 'passengerId', involvesMe: (item, me) => item.passengerId === me || item.driverId === me },
      { name: 'travel_reviews', key: STORAGE_KEYS.TRAVEL_REVIEWS, ownerField: 'reviewerId' },
      { name: 'passenger_ratings', key: STORAGE_KEYS.PASSENGER_RATINGS, ownerField: 'driverId' },
      { name: 'travel_route_alerts', key: STORAGE_KEYS.TRAVEL_ROUTE_ALERTS, ownerField: 'userId' },
      { name: 'event_tickets', key: STORAGE_KEYS.EVENT_TICKETS, ownerField: 'holderId' },
      { name: 'service_reviews', key: STORAGE_KEYS.SERVICE_REVIEWS, ownerField: 'reviewerId' },
      { name: 'ads', key: STORAGE_KEYS.ADS, ownerField: 'createdBy', involvesMe: () => this.getCurrentUser()?.role === 'admin' || this.getCurrentUser()?.canSendBroadcasts === true },
      { name: 'savings_vaults', key: STORAGE_KEYS.SAVINGS, ownerField: 'userId' },
      { name: 'joint_savings_vaults', key: STORAGE_KEYS.JOINT_SAVINGS, ownerField: 'creatorId', involvesMe: (item, me) => item.creatorId === me || item.partnerId === me || (Array.isArray(item.memberIds) && item.memberIds.includes(me)) },
      { name: 'scheduled_allowances', key: STORAGE_KEYS.SCHEDULED_ALLOWANCES, ownerField: 'gifterId', involvesMe: (item, me) => item.gifterId === me || item.recipientId === me },
      { name: 'roommate_listings', key: STORAGE_KEYS.ROOMMATE_LISTINGS, ownerField: 'ownerId' }
    ];
  }

  async hydrateSharedCollections(): Promise<void> {
    if (this.sharedHydrationInFlight || typeof window === 'undefined') return;
    const me = this.getCurrentUser()?.id;
    if (!me) return;
    this.sharedHydrationInFlight = true;
    try {
      const defs = this.sharedCollectionDefs();
      const fetchCollection = async (name: string): Promise<any[] | null> => {
        const response = await fetch(`/api/collections/${name}`, { credentials: 'same-origin', cache: 'no-store' });
        if (!response.ok) return null;
        const data = await response.json().catch(() => ({}));
        return Array.isArray(data?.items) ? data.items : null;
      };

      const serverByCollection = new Map<string, any[]>();
      for (const def of defs) {
        serverByCollection.set(def.name, (await fetchCollection(def.name)) || []);
      }

      let migrated = false;
      if (!this.sharedMigrationDone) {
        this.sharedMigrationDone = true;
        for (const def of defs) {
          const serverItems = serverByCollection.get(def.name) || [];
          const serverIds = new Set(serverItems.map((item) => item.id));
          const localItems = this.getItem<any[]>(def.key, []);
          for (const item of localItems) {
            const mine = item?.[def.ownerField] === me || def.involvesMe?.(item, me) === true;
            if (!mine || !item?.id || serverIds.has(item.id)) continue;
            try {
              const res = await fetch(`/api/collections/${def.name}`, {
                method: 'POST',
                credentials: 'same-origin',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ item })
              });
              if (res.ok) migrated = true;
            } catch {
              // Best-effort migration.
            }
          }
        }
        if (migrated) {
          for (const def of defs) {
            serverByCollection.set(def.name, (await fetchCollection(def.name)) || serverByCollection.get(def.name) || []);
          }
        }
      }

      let changed = false;
      for (const def of defs) {
        const serverItems = serverByCollection.get(def.name) || [];
        const serverIds = new Set(serverItems.map((item: any) => item.id));
        const local = this.getItem<any[]>(def.key, []);
        const merged = [...serverItems, ...local.filter((item) => !serverIds.has(item.id))];
        if (JSON.stringify(merged) !== JSON.stringify(local)) {
          this.setItem(def.key, merged);
          changed = true;
        }
      }
      if (changed) {
        window.dispatchEvent(new CustomEvent('judmispark_storage_hydrated'));
      }
    } catch {
      // Keep local copies if the server is unavailable.
    } finally {
      this.sharedHydrationInFlight = false;
    }
  }

  private async syncJobInquiryMessageToServer(msg: JobInquiryMessage, thread?: JobInquiryThread): Promise<void> {
    if (!msg.id || this.isMessageSyncedToServer(msg.id)) return;
    try {
      const imageUrl = msg.imageUrl ? await this.uploadIfNeeded(msg.imageUrl) : '';
      const voiceUrl = msg.voiceUrl ? await this.uploadIfNeeded(msg.voiceUrl) : '';
      const attachmentUrl = msg.attachmentUrl ? await this.uploadIfNeeded(msg.attachmentUrl) : '';
      const response = await fetch('/api/job-inquiry-messages', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: msg.id,
          threadId: msg.threadId,
          thread,
          text: msg.text || '',
          imageUrl,
          attachmentUrl,
          attachmentName: msg.attachmentName,
          voiceUrl,
          voiceDuration: msg.voiceDuration,
          isVoiceNote: msg.isVoiceNote,
          replyTo: msg.replyTo,
          createdAt: msg.createdAt
        })
      });
      if (response.ok) this.markMessageSyncedToServer(msg.id);
    } catch {
      // Offline: local copy stays for the next migration/sync.
    }
  }

  async hydrateJobInquiryChat(threadId: string): Promise<JobInquiryMessage[]> {
    try {
      const response = await fetch(
        `/api/job-inquiry-messages?threadId=${encodeURIComponent(threadId)}`,
        { credentials: 'same-origin', cache: 'no-store' }
      );
      if (response.ok) {
        const data = await response.json().catch(() => ({}));
        if (Array.isArray(data?.messages) && data.messages.length) {
          this.mergeIntoKey(STORAGE_KEYS.JOB_INQUIRY_MESSAGES, data.messages);
        }
      }
    } catch {
      // Keep local listing messages.
    }
    return this.getJobInquiryMessages(threadId);
  }

  async hydrateJobInquiries(): Promise<void> {
    if (typeof window === 'undefined') return;
    const me = this.getCurrentUser()?.id;
    if (!me) return;
    try {
      const response = await fetch('/api/job-inquiries', { credentials: 'same-origin', cache: 'no-store' });
      if (!response.ok) return;
      const data = await response.json().catch(() => ({}));
      if (!Array.isArray(data?.threads)) return;
      const serverThreads: JobInquiryThread[] = data.threads;
      const serverIds = new Set(serverThreads.map((t) => t.id));
      const local = this.getJobInquiryThreads();
      const merged = [...serverThreads, ...local.filter((t) => !serverIds.has(t.id))];
      if (JSON.stringify(merged) !== JSON.stringify(local)) {
        this.setItem(STORAGE_KEYS.JOB_INQUIRIES, merged);
        window.dispatchEvent(new CustomEvent('judmispark_storage_hydrated'));
      }
      if (!this.sharedMigrationDone) {
        // One-time upload of pre-existing local inquiry threads/messages.
        for (const thread of local) {
          if (serverIds.has(thread.id)) continue;
          if (thread.ownerId !== me && thread.applicantId !== me) continue;
          try {
            await fetch('/api/job-inquiries', {
              method: 'POST',
              credentials: 'same-origin',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ thread })
            });
          } catch {
            // Best-effort.
          }
        }
        const myMessages = this.getItem<JobInquiryMessage[]>(STORAGE_KEYS.JOB_INQUIRY_MESSAGES, [])
          .filter((m) => m.senderId === me)
          .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
          .slice(0, 200);
        for (const msg of myMessages) {
          const thread = local.find((t) => t.id === msg.threadId);
          await this.syncJobInquiryMessageToServer(msg, thread);
        }
      }
    } catch {
      // Keep local inquiries if the server is unavailable.
    }
  }

  async hydrateAdminTools(): Promise<void> {
    if (typeof window === 'undefined') return;
    const me = this.getCurrentUser()?.id;
    if (!me) return;
    try {
      let changed = false;
      const mergeById = <T extends { id: string }>(key: string, serverItems: T[]) => {
        const local = this.getItem<T[]>(key, []);
        const serverIds = new Set(serverItems.map((item) => item.id));
        const merged = [...serverItems, ...local.filter((item) => !serverIds.has(item.id))];
        if (JSON.stringify(merged) !== JSON.stringify(local)) {
          this.setItem(key, merged);
          changed = true;
        }
      };

      // Traffic + live presence (admin only on the server).
      try {
        const trafficResponse = await fetch('/api/admin/traffic', { credentials: 'same-origin', cache: 'no-store' });
        if (trafficResponse.ok) {
          const traffic = await trafficResponse.json().catch(() => ({}));
          if (Array.isArray(traffic?.stats)) {
            const before = this.getItem<PageTrafficStat[]>(STORAGE_KEYS.PAGE_TRAFFIC, []);
            if (JSON.stringify(traffic.stats) !== JSON.stringify(before)) {
              this.setItem(STORAGE_KEYS.PAGE_TRAFFIC, traffic.stats);
              changed = true;
            }
          }
          if (Array.isArray(traffic?.activeUsers)) {
            const before = this.getItem<ActivityHeartbeat[]>(STORAGE_KEYS.HEARTBEATS, []);
            if (JSON.stringify(traffic.activeUsers) !== JSON.stringify(before)) {
              this.setItem(STORAGE_KEYS.HEARTBEATS, traffic.activeUsers);
              changed = true;
            }
          }
        }
      } catch {
        // Non-admins simply skip traffic.
      }

      try {
        const auditResponse = await fetch('/api/audit-logs', { credentials: 'same-origin', cache: 'no-store' });
        if (auditResponse.ok) {
          const data = await auditResponse.json().catch(() => ({}));
          if (Array.isArray(data?.logs)) mergeById(STORAGE_KEYS.AUDIT_LOGS, data.logs);
        }
      } catch {
        // Non-admins simply skip audit logs.
      }

      try {
        const reportsResponse = await fetch('/api/reports', { credentials: 'same-origin', cache: 'no-store' });
        if (reportsResponse.ok) {
          const data = await reportsResponse.json().catch(() => ({}));
          if (Array.isArray(data?.reports)) mergeById(STORAGE_KEYS.REPORTS, data.reports);
        }
      } catch {
        // Keep local reports.
      }

      try {
        const broadcastsResponse = await fetch('/api/broadcasts', { credentials: 'same-origin', cache: 'no-store' });
        if (broadcastsResponse.ok) {
          const data = await broadcastsResponse.json().catch(() => ({}));
          if (Array.isArray(data?.broadcasts)) mergeById(STORAGE_KEYS.BROADCASTS, data.broadcasts);
        }
      } catch {
        // Keep local broadcasts.
      }

      try {
        const supportResponse = await fetch('/api/support', { credentials: 'same-origin', cache: 'no-store' });
        if (supportResponse.ok) {
          const data = await supportResponse.json().catch(() => ({}));
          if (Array.isArray(data?.messages) && data.messages.length) {
            this.mergeIntoKey(STORAGE_KEYS.ADMIN_SUPPORT_MESSAGES, data.messages);
          }
        }
      } catch {
        // Keep local support messages.
      }

      if (!this.adminMigrationDone) {
        this.adminMigrationDone = true;
        const myReports = this.getReports().filter((r) => r.reporterId === me);
        for (const report of myReports) {
          try {
            await fetch('/api/reports', {
              method: 'POST',
              credentials: 'same-origin',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ report })
            });
          } catch {
            // Best-effort migration.
          }
        }
        const myBroadcasts = this.getBroadcasts().filter((b) => b.senderId === me);
        for (const broadcast of myBroadcasts) {
          try {
            await fetch('/api/broadcasts', {
              method: 'POST',
              credentials: 'same-origin',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ broadcast })
            });
          } catch {
            // Best-effort migration (server enforces broadcast permission).
          }
        }
      }

      if (changed) {
        window.dispatchEvent(new CustomEvent('judmispark_storage_hydrated'));
      }
    } catch {
      // Keep local admin tooling data if the server is unavailable.
    }
  }

  deleteChatMessage(messageId: string, senderId: string): boolean {
    const all = this.getMessages();
    const target = all.find(m => m.id === messageId);
    if (!target || target.senderId !== senderId) return false;
    const remaining = all.filter(m => m.id !== messageId);
    this.setMessages(remaining);

    const convMsgs = remaining.filter(m => m.conversationId === target.conversationId);
    const latest = convMsgs[convMsgs.length - 1];
    const matches = this.getMatches().map(m => {
      if (m.id !== target.conversationId) return m;
      const counts = { ...m.userMessageCounts };
      counts[senderId] = Math.max(0, (counts[senderId] || 0) - 1);
      const hasVoice = convMsgs.some(cm => cm.senderId === senderId && cm.isVoiceNote);
      const voiceNotes = { ...m.userHasSentVoiceNote, [senderId]: hasVoice };
      const otherId = m.participants.find(id => id !== senderId) || '';
      return {
        ...m,
        userMessageCounts: counts,
        userHasSentVoiceNote: voiceNotes,
        isVoiceVerified: Boolean(voiceNotes[senderId] && voiceNotes[otherId]),
        lastMessageAt: latest ? latest.createdAt : m.matchedAt,
        lastMessageSenderId: latest ? latest.senderId : m.lastMessageSenderId,
        lastMessageText: latest
          ? latest.isVoiceNote
            ? '🎙️ Voice note'
            : latest.imageUrl
            ? latest.text
              ? `📷 ${latest.text}`
              : '📷 Photo'
            : latest.text || ''
          : 'Message deleted'
      };
    });
    this.setMatches(matches);
    return true;
  }

  getLinkUps(): LinkUpPost[] {
    // Filter out posts that expired (> 24 hours)
    const all = this.getItem<LinkUpPost[]>(STORAGE_KEYS.LINKUPS, INITIAL_LINKUPS);
    const now = Date.now();
    return all.map(post => {
      const exp = new Date(post.expiresAt).getTime();
      if (now > exp && post.status === 'active') {
        return { ...post, status: 'expired' };
      }
      return post;
    });
  }

  setLinkUps(linkups: LinkUpPost[]): void {
    const before = this.getItem<LinkUpPost[]>(STORAGE_KEYS.LINKUPS, []);
    this.setItem(STORAGE_KEYS.LINKUPS, linkups);
    this.syncCollectionDiff('linkups', before, linkups, 'userId');
  }

  deleteLinkUp(postId: string): void {
    const all = this.getLinkUps();
    const filtered = all.filter(p => p.id !== postId);
    this.setLinkUps(filtered);
  }

  getTalkPosts(): TalkPost[] {
    return this.getItem(STORAGE_KEYS.TALK_POSTS, INITIAL_TALK_POSTS);
  }

  setTalkPosts(posts: TalkPost[]): void {
    const before = this.getItem<TalkPost[]>(STORAGE_KEYS.TALK_POSTS, []);
    this.setItem(STORAGE_KEYS.TALK_POSTS, posts);
    this.syncCollectionDiff('talk_posts', before, posts, 'userId');
  }

  getTalkReplies(): TalkReply[] {
    return this.getItem(STORAGE_KEYS.TALK_REPLIES, INITIAL_TALK_REPLIES);
  }

  setTalkReplies(replies: TalkReply[]): void {
    const before = this.getItem<TalkReply[]>(STORAGE_KEYS.TALK_REPLIES, []);
    this.setItem(STORAGE_KEYS.TALK_REPLIES, replies);
    this.syncCollectionDiff('talk_replies', before, replies, 'userId');
  }

  deleteTalkReply(replyId: string, userId: string): boolean {
    const all = this.getTalkReplies();
    const target = all.find(r => r.id === replyId);
    if (!target || target.userId !== userId) return false;
    this.setTalkReplies(all.filter(r => r.id !== replyId));
    this.collectionInteract('talk_posts', target.talkPostId, 'replies-delta', { delta: -1 });
    const posts = this.getTalkPosts().map(p =>
      p.id === target.talkPostId ? { ...p, repliesCount: Math.max(0, p.repliesCount - 1) } : p
    );
    this.setTalkPosts(posts);
    return true;
  }

  getEvents(): EventItem[] {
    const all = this.getItem<EventItem[]>(STORAGE_KEYS.EVENTS, INITIAL_EVENTS);
    const now = Date.now();
    return all.map(event => {
      const exp = new Date(event.expiresAt).getTime();
      if (now > exp && event.status === 'upcoming') {
        return { ...event, status: 'expired' };
      }
      return event;
    });
  }

  setEvents(events: EventItem[]): void {
    const before = this.getEvents();
    this.setItem(STORAGE_KEYS.EVENTS, events);
    if (typeof window === 'undefined') return;
    const me = this.getCurrentUser()?.id;
    if (!me) return;
    for (const event of events) {
      if (event.creatorId !== me) continue;
      const previous = before.find((e) => e.id === event.id);
      if (previous && JSON.stringify(previous) === JSON.stringify(event)) continue;
      void fetch('/api/events', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ event })
      }).catch(() => undefined);
    }
  }

  joinEventOnServer(eventId: string): void {
    if (typeof window === 'undefined') return;
    void fetch('/api/events', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'join', eventId })
    }).catch(() => undefined);
  }

  getEventMessages(eventId: string): EventChatMessage[] {
    const all = this.getItem<EventChatMessage[]>(STORAGE_KEYS.EVENT_MESSAGES, []);
    return all.filter(m => m.eventId === eventId);
  }

  addEventMessage(msg: EventChatMessage): void {
    const all = this.getItem<EventChatMessage[]>(STORAGE_KEYS.EVENT_MESSAGES, []);
    all.push(msg);
    this.setItem(STORAGE_KEYS.EVENT_MESSAGES, all);
    void this.syncCommunityChatMessage({
      kind: 'event',
      roomId: msg.eventId,
      id: msg.id,
      text: msg.text || '',
      imageUrl: msg.imageUrl || '',
      voiceUrl: msg.voiceUrl || '',
      voiceDuration: msg.voiceDuration,
      replyTo: msg.replyTo,
      createdAt: msg.createdAt
    });
  }

  deleteEventMessage(messageId: string, senderId: string): boolean {
    const all = this.getItem<EventChatMessage[]>(STORAGE_KEYS.EVENT_MESSAGES, []);
    const target = all.find(m => m.id === messageId);
    if (!target || target.senderId !== senderId) return false;
    this.setItem(STORAGE_KEYS.EVENT_MESSAGES, all.filter(m => m.id !== messageId));
    void this.postCommunityMessageDelete('event', target.eventId, messageId);
    return true;
  }

  getTransactions(): WalletTransaction[] {
    return this.getItem(STORAGE_KEYS.TRANSACTIONS, INITIAL_TRANSACTIONS);
  }

  addTransaction(tx: WalletTransaction): void {
    const all = this.getTransactions();
    all.unshift(tx);
    this.setItem(STORAGE_KEYS.TRANSACTIONS, all);
  }

  getReferrals(): ReferralRecord[] {
    return this.getItem(STORAGE_KEYS.REFERRALS, []);
  }

  setReferrals(refs: ReferralRecord[]): void {
    this.setItem(STORAGE_KEYS.REFERRALS, refs);
  }

  getReports(): ModerationReport[] {
    return this.getItem(STORAGE_KEYS.REPORTS, INITIAL_REPORTS);
  }

  setReports(reports: ModerationReport[]): void {
    const before = this.getReports();
    this.setItem(STORAGE_KEYS.REPORTS, reports);
    if (typeof window === 'undefined') return;
    if (this.getCurrentUser()?.role !== 'admin') return;
    for (const report of reports) {
      const previous = before.find((r) => r.id === report.id);
      if (!previous || previous.status === report.status) continue;
      void fetch('/api/reports', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'resolve', id: report.id, status: report.status, outcome: report.outcome, adminNotes: report.adminNotes })
      }).catch(() => undefined);
    }
  }

  getAuditLogs(): AdminAuditLog[] {
    return this.getItem(STORAGE_KEYS.AUDIT_LOGS, INITIAL_AUDIT_LOGS);
  }

  addAuditLog(log: AdminAuditLog): void {
    const logs = this.getAuditLogs();
    logs.unshift(log);
    this.setItem(STORAGE_KEYS.AUDIT_LOGS, logs);
    if (typeof window !== 'undefined') {
      void fetch('/api/audit-logs', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ log })
      }).catch(() => undefined);
    }
  }

  getNotifications(): InAppNotification[] {
    return this.getItem(STORAGE_KEYS.NOTIFICATIONS, INITIAL_NOTIFICATIONS);
  }

  setNotifications(notifs: InAppNotification[]): void {
    this.setItem(STORAGE_KEYS.NOTIFICATIONS, notifs);
  }

  addNotification(notif: InAppNotification): void {
    const list = this.getNotifications();
    // Same notification id can only ever be added (and mirrored) once, so a
    // refresh/hydration replay can never re-send it to the other person.
    if (list.some((n) => n.id === notif.id)) return;
    list.unshift(notif);
    this.setNotifications(list);

    // Mirror locally-generated notifications (non-chat) to the server so they
    // can be Web-Pushed when the recipient's app is closed. Chat messages are
    // ALREADY notified by their dedicated server endpoints, so mirroring them
    // here would create a second row/push for the same message.
    if (
      typeof window !== 'undefined' &&
      notif.userId &&
      String(notif.id || '').includes('notif_') &&
      !CHAT_NOTIFICATION_TYPES.has(notif.type) &&
      notif.type !== 'call'
    ) {
      const current = this.getCurrentUser();
      if (!current || notif.userId !== current.id) {
        const rawMessage = String(notif.message || '');
        const firstLine = rawMessage.split('\n')[0] || '';
        const senderMatch = firstLine.match(/^([^:]{2,60}):\s*/);
        const senderName = senderMatch ? senderMatch[1] : String(notif.title || 'JudmiSpark');
        const preview = (senderMatch ? firstLine.slice(senderMatch[0].length) : firstLine).slice(0, 140) || 'New activity';
        void fetch('/api/push/notify', {
          method: 'POST',
          credentials: 'same-origin',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            userId: notif.userId,
            title: senderName,
            senderName,
            senderUserId: notif.senderId || '',
            preview,
            body: preview,
            fullBody: rawMessage.slice(0, 2000),
            conversationId: notif.relatedId || '',
            tag: `judmi-${notif.type}-${notif.relatedId || ''}`,
            type: notif.type,
            url: '/',
            dedupeKey: notif.id
          })
        }).catch(() => undefined);
      }
    }

    this.notifListeners.forEach(cb => {
      try {
        cb(notif);
      } catch (e) {
        console.warn('Error in notification listener', e);
      }
    });
  }

  getSwipedIds(): string[] {
    return this.getItem(STORAGE_KEYS.SWIPED_PROFILES, []);
  }

  setSwipedIds(ids: string[]): void {
    this.setItem(STORAGE_KEYS.SWIPED_PROFILES, ids);
  }

  addSwipedId(id: string): void {
    const set = new Set(this.getSwipedIds());
    set.add(id);
    this.setItem(STORAGE_KEYS.SWIPED_PROFILES, Array.from(set));
  }

  getBlockedIds(): string[] {
    return this.getItem(STORAGE_KEYS.BLOCKED_USERS, []);
  }

  addBlockedId(id: string): void {
    const set = new Set(this.getBlockedIds());
    set.add(id);
    this.setItem(STORAGE_KEYS.BLOCKED_USERS, Array.from(set));
  }

  blockMatchUser(currentUserId: string, targetUserId: string, conversationId?: string): void {
    this.addBlockedId(targetUserId);
    const updatedMatches = this.getMatches().map((m) => {
      const isMatchConv = conversationId
        ? m.id === conversationId
        : m.participants.includes(currentUserId) && m.participants.includes(targetUserId);
      if (!isMatchConv) return m;
      return {
        ...m,
        status: 'blocked' as const,
        blockedBy: currentUserId
      };
    });
    this.setMatches(updatedMatches);
    if (typeof window !== 'undefined' && this.getCurrentUser()?.id === currentUserId) {
      void fetch('/api/match/conversations', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'block', withUserId: targetUserId })
      }).catch(() => undefined);
    }
  }

  private resolveTxCfa(tx: WalletTransaction): number {
    const rawCfa = tx.cfaAmount && tx.cfaAmount !== 0 ? Math.abs(tx.cfaAmount) : Math.abs(tx.sparks || 0) * 500;
    if (tx.transactionType === 'ADMIN_ADJUSTMENT') {
      return tx.cfaAmount < 0 || tx.sparks < 0 ? -rawCfa : rawCfa;
    }
    if (tx.transactionType === 'WITHDRAWAL' && tx.feeCfa !== undefined && tx.sparks) {
      // Withdrawal deducts gross amount from user ledger (cfaAmount stores net payout in some legacy txs)
      return Math.max(rawCfa + (tx.feeCfa || 0), Math.abs(tx.sparks || 0) * 500);
    }
    return rawCfa;
  }

  setServerWalletSummary(
    userId: string,
    summary: {
      walletId?: string;
      confirmedTopupsCfa?: number;
      receivedTransfersCfa?: number;
      sentTransfersCfa?: number;
      balanceCfa?: number;
      transfers?: Array<{ id?: string }>;
    } | null
  ): void {
    if (!userId) return;
    if (!summary) {
      this.serverWalletByUserId.delete(userId);
      return;
    }
    const confirmedTopupsCfa = Math.max(0, Number(summary.confirmedTopupsCfa) || 0);
    const receivedTransfersCfa = Math.max(0, Number(summary.receivedTransfersCfa) || 0);
    const sentTransfersCfa = Math.max(0, Number(summary.sentTransfersCfa) || 0);
    const computedServerBalance = Math.max(0, confirmedTopupsCfa + receivedTransfersCfa - sentTransfersCfa);
    const balanceCfa =
      typeof summary.balanceCfa === 'number' && Number.isFinite(summary.balanceCfa)
        ? Math.max(0, summary.balanceCfa)
        : computedServerBalance;
    const transferIds = new Set<string>(
      Array.isArray(summary.transfers)
        ? summary.transfers.map((t) => (typeof t?.id === 'string' ? t.id : '')).filter(Boolean)
        : []
    );
    this.serverWalletByUserId.set(userId, {
      walletId: String(summary.walletId || ''),
      confirmedTopupsCfa,
      receivedTransfersCfa,
      sentTransfersCfa,
      balanceCfa,
      transferIds,
      roommateAccessExpiresAt: (summary as any).roommateAccessExpiresAt || null
    });
  }

  getRoommateAccessExpiresAt(): string | null {
    const me = this.getCurrentUser()?.id;
    const expiry = me ? this.serverWalletByUserId.get(me)?.roommateAccessExpiresAt : null;
    if (!expiry) return null;
    return new Date(expiry).getTime() > Date.now() ? expiry : null;
  }

  getRoommateListings(): RoommateListing[] {
    return this.getItem<RoommateListing[]>(STORAGE_KEYS.ROOMMATE_LISTINGS, []);
  }

  setRoommateListings(listings: RoommateListing[]): void {
    const before = this.getRoommateListings();
    this.setItem(STORAGE_KEYS.ROOMMATE_LISTINGS, listings);
    this.syncCollectionDiff('roommate_listings', before, listings, 'ownerId');
  }

  // Persist a local in-app charge to the server ledger so phone and PC agree.
  // Idempotent by reference; failures are swallowed so offline use still works
  // and syncLocalWalletCharges() retries on the next refresh.
  async postWalletCharge(kind: string, amountCfa: number, reference: string): Promise<boolean> {
    try {
      const response = await fetch('/api/wallet/charges', {
        method: 'POST',
        credentials: 'same-origin',
        cache: 'no-store',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ kind, amountCfa, reference })
      });
      return response.ok;
    } catch {
      return false;
    }
  }

  // Uploads legacy device-only purchases made before server charge recording
  // existed (e.g. 500 CFA travel access + 25 CFA online-alert bell), then the
  // caller re-fetches /api/wallet/summary to converge both devices.
  async syncLocalWalletCharges(): Promise<boolean> {
    const charges = this.getTransactions().filter(
      (tx) => tx.status === 'COMPLETED' &&
        tx.transactionType === 'PAYMENT' &&
        typeof tx.reference === 'string' &&
        (tx.reference.startsWith('TRAVACCESS-') ||
         tx.reference.startsWith('ONLINEALERT-') ||
         tx.reference.startsWith('JALERT-') ||
         tx.reference.startsWith('ROOMACCESS-'))
    );
    let synced = false;
    for (const tx of charges) {
      const kind = tx.reference.startsWith('TRAVACCESS-')
        ? 'travel_request_access'
        : tx.reference.startsWith('ONLINEALERT-')
        ? 'online_alert'
        : tx.reference.startsWith('ROOMACCESS-')
        ? 'roommate_access'
        : 'job_alert';
      if (this.syncedChargeRefs.has(tx.reference)) continue;
      const amountCfa = Math.max(1, Math.round(this.resolveTxCfa(tx)));
      if (await this.postWalletCharge(kind, amountCfa, tx.reference)) {
        this.syncedChargeRefs.add(tx.reference);
        synced = true;
      }
    }
    return synced;
  }

  // Calculate current wallet balance in canonical CFA from server ledger + local wallet activity
  calculateCfaBalance(userId: string): number {
    const serverSnapshot = this.serverWalletByUserId.get(userId);
    // Once the server ledger is loaded it is the single source of truth.
    // Device-local transaction mirrors (including PAYMENT charges, escrows,
    // withdrawals and transfers) must never be applied on top of it ? that
    // made the phone subtract purchases the PC never knew about (600 vs 75).
    if (serverSnapshot) return Math.max(0, serverSnapshot.balanceCfa);
    const txs = this.getTransactions();
    let cfa = 0;
    for (const tx of txs) {
      if (tx.status !== 'COMPLETED') continue;
      if (tx.transactionType === 'DEPOSIT' && tx.provider === 'FAPSHI') continue;
      const amt = this.resolveTxCfa(tx);
      if ((tx.transactionType === 'DEPOSIT' || tx.transactionType === 'REFUND' || tx.transactionType === 'ESCROW_RELEASE' || tx.transactionType === 'SAVINGS_WITHDRAWAL') && tx.userId === userId) {
        cfa += amt;
      } else if ((tx.transactionType === 'WITHDRAWAL' || tx.transactionType === 'PAYMENT' || tx.transactionType === 'ESCROW_HOLD' || tx.transactionType === 'SAVINGS_DEPOSIT' || tx.transactionType === 'RIDE_ESCROW' || tx.transactionType === 'TICKET_PURCHASE') && tx.userId === userId) {
        cfa -= amt;
      } else if (tx.transactionType === 'TRANSFER' || tx.transactionType === 'GIFT') {
        if (tx.receiverId === userId) cfa += amt;
        if (tx.senderId === userId) cfa -= amt;
      } else if (tx.transactionType === 'ADMIN_ADJUSTMENT' && tx.userId === userId) {
        cfa += amt;
      }
    }
    return Math.max(0, cfa);
  }

  // Legacy wrapper for any callers still expecting Spark units (1 SPK = 500 CFA)
  calculateSparkBalance(userId: string): number {
    return Math.floor(this.calculateCfaBalance(userId) / 500);
  }

  calculateUserBalance(userId: string): number {
    return this.calculateCfaBalance(userId);
  }

  updateUser(user: UserProfile): void {
    const previous = this.profileWrite;
    this.profileWrite = previous.catch(() => undefined).then(async () => {
      const response = await fetch('/api/auth/profile', {
        method: 'PUT',
        credentials: 'same-origin',
        cache: 'no-store',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ profile: user })
      });
      const payload = await response.json().catch(() => ({})) as { user?: UserProfile; error?: string };
      if (!response.ok || !payload.user) {
        throw new Error(payload.error || 'Could not save profile changes.');
      }
      this.setCurrentUser(payload.user);
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('judmispark_storage_hydrated'));
      }
    }).catch((error) => {
      console.warn('Could not save profile changes to the server.', error);
    });
    this.setCurrentUser(user);
  }

  setTransactions(txs: WalletTransaction[]): void {
    this.setItem(STORAGE_KEYS.TRANSACTIONS, txs);
  }

  getUserTransactions(userId: string): WalletTransaction[] {
    return this.getTransactions().filter(t => 
      t.userId === userId || t.senderId === userId || t.receiverId === userId
    );
  }

  getUserNotifications(userId: string): InAppNotification[] {
    return this.getNotifications().filter(n => n.userId === userId);
  }

  markNotificationAsRead(notifId: string): void {
    const all = this.getNotifications();
    const updated = all.map(n => n.id === notifId ? { ...n, read: true } : n);
    this.setNotifications(updated);
  }

  markNotificationsAsRead(notifIds: string[]): void {
    if (!notifIds.length) return;
    const ids = new Set(notifIds);
    const all = this.getNotifications();
    const updated = all.map(n => (ids.has(n.id) ? { ...n, read: true } : n));
    this.setNotifications(updated);
  }

  markAllNotificationsAsRead(userId: string): void {
    const all = this.getNotifications();
    const updated = all.map(n => (n.userId === userId ? { ...n, read: true } : n));
    this.setNotifications(updated);
  }

  // Opening a conversation clears its message notifications locally (the
  // server rows are marked read by /api/push/read at the same time), so a
  // message that has been seen never lingers as an unread notification.
  markConversationNotificationsAsRead(userId: string, conversationId: string, peerId?: string): void {
    if (!conversationId && !peerId) return;
    const all = this.getNotifications();
    const updated = all.map(n =>
      n.userId === userId &&
      ((conversationId && n.relatedId === conversationId) ||
        (peerId && (n.senderId === peerId || n.relatedId === peerId)))
        ? { ...n, read: true }
        : n
    );
    this.setNotifications(updated);
  }

  clearNotifications(userId: string): void {
    const all = this.getNotifications();
    const remaining = all.filter(n => n.userId !== userId);
    this.setNotifications(remaining);
  }

  getUserReferrals(userId: string): ReferralRecord[] {
    return this.getReferrals().filter(r => r.referrerId === userId);
  }

  // Activate referral and automatically unlock Premium features for the referrer!
  processReferralRegistration(newUserId: string, newUserName: string, referralCodeUsed: string): { referrerFound: boolean; referrerName?: string } {
    if (!referralCodeUsed || !referralCodeUsed.trim()) return { referrerFound: false };
    const cleanCode = referralCodeUsed.trim().toUpperCase();

    // Find user who owns this referral code
    const allUsers = this.getUsers();
    const referrer = allUsers.find(u => u.referralCode && u.referralCode.toUpperCase() === cleanCode && u.id !== newUserId);

    if (!referrer) {
      return { referrerFound: false };
    }

    // 1. Record the referral entry
    const allReferrals = this.getReferrals();
    const newRefRecord: ReferralRecord = {
      id: `ref_${Date.now()}`,
      referrerId: referrer.id,
      referredUserId: newUserId,
      referredUserName: newUserName,
      referralCode: cleanCode,
      status: 'activated',
      createdAt: new Date().toISOString(),
      activatedAt: new Date().toISOString()
    };
    allReferrals.unshift(newRefRecord);
    this.setReferrals(allReferrals);

    // 2. Automatically grant Premium to the referrer!
    referrer.isPremium = true;
    const userIdx = allUsers.findIndex(u => u.id === referrer.id);
    if (userIdx >= 0) {
      allUsers[userIdx] = referrer;
      this.setItem(STORAGE_KEYS.USERS, allUsers);
    }

    // Also update if currentUser is this referrer
    const curr = this.getCurrentUser();
    if (curr.id === referrer.id) {
      curr.isPremium = true;
      this.setItem(STORAGE_KEYS.CURRENT_USER, curr);
    }

    // 3. Send congratulatory In-App notification to the referrer about their new Premium VIP status
    this.addNotification({
      id: `notif_premium_ref_${Date.now()}`,
      userId: referrer.id,
      title: '👑 Judmi VIP Unlocked!',
      message: `${newUserName} just registered with your referral link! You have automatically been granted Judmi VIP with unlimited swipes and priority matches!`,
      type: 'premium_unlocked',
      read: false,
      createdAt: new Date().toISOString()
    });

    return { referrerFound: true, referrerName: referrer.displayName };
  }

  addReport(report: ModerationReport): { autoSuspended?: boolean; targetType?: 'user' | 'social_page' } {
    const all = this.getReports();
    all.unshift(report);
    this.setReports(all);
    if (typeof window !== 'undefined') {
      void fetch('/api/reports', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ report })
      }).catch(() => undefined);
    }

    const now = new Date().toISOString();

    if (report.targetType === 'social_page' && report.targetId) {
      const matching = all.filter(
        (r) => r.targetType === 'social_page' && r.targetId === report.targetId && r.status !== 'resolved'
      );
      const uniqueReporters = new Set(matching.map((r) => r.reporterId).filter(Boolean));
      if (uniqueReporters.size > 8) {
        const pages = this.getSocialPages();
        const targetPage = pages.find((p) => p.id === report.targetId);
        if (targetPage && targetPage.status !== 'suspended' && targetPage.status !== 'banned') {
          const reason = `Auto-suspended after ${uniqueReporters.size} distinct user reports — awaiting admin action`;
          this.setSocialPages(
            pages.map((p) =>
              p.id === targetPage.id
                ? { ...p, status: 'suspended' as const, suspensionReason: reason, suspendedAt: now }
                : p
            )
          );
          this.addAuditLog({
            id: `log_autosusp_pg_${Date.now()}`,
            adminId: 'system',
            adminName: 'Auto-Moderation',
            action: 'AUTO_SUSPEND_PAGE',
            targetType: 'social_page',
            targetId: targetPage.id,
            reason,
            createdAt: now
          });
          this.addNotification({
            id: `notif_autosusp_pg_${Date.now()}`,
            userId: targetPage.ownerId,
            title: '⚠️ Social Page Auto-Suspended',
            message: `Your page "${targetPage.name}" was automatically suspended after receiving reports from ${uniqueReporters.size} users and is awaiting admin review.`,
            type: 'admin_alert',
            relatedId: targetPage.id,
            read: false,
            createdAt: now
          });
          this.notifyAdminsAndApprovers(
            '🚨 Social Page Auto-Suspended',
            `Page "${targetPage.name}" reached ${uniqueReporters.size} unique reports and is suspended awaiting admin action.`,
            targetPage.id
          );
          return { autoSuspended: true, targetType: 'social_page' };
        }
      }
    } else if (report.targetUserId) {
      const matching = all.filter(
        (r) => r.targetType !== 'social_page' && r.targetUserId === report.targetUserId && r.status !== 'resolved'
      );
      const uniqueReporters = new Set(matching.map((r) => r.reporterId).filter(Boolean));
      if (uniqueReporters.size > 8) {
        const users = this.getUsers();
        const targetUser = users.find((u) => u.id === report.targetUserId);
        if (targetUser && targetUser.status !== 'suspended' && targetUser.status !== 'banned') {
          const reason = `Auto-suspended after ${uniqueReporters.size} distinct user reports — awaiting admin action`;
          this.setItem(
            STORAGE_KEYS.USERS,
            users.map((u) =>
              u.id === targetUser.id ? { ...u, status: 'suspended' as const, suspensionReason: reason } : u
            )
          );
          const curr = this.getCurrentUser();
          if (curr.id === targetUser.id) {
            this.setItem(STORAGE_KEYS.CURRENT_USER, { ...curr, status: 'suspended', suspensionReason: reason });
          }
          this.addAuditLog({
            id: `log_autosusp_usr_${Date.now()}`,
            adminId: 'system',
            adminName: 'Auto-Moderation',
            action: 'AUTO_SUSPEND_USER',
            targetType: 'user',
            targetId: targetUser.id,
            reason,
            createdAt: now
          });
          this.addNotification({
            id: `notif_autosusp_usr_${Date.now()}`,
            userId: targetUser.id,
            title: '⚠️ Account Auto-Suspended',
            message: `Your account was automatically suspended after receiving ${uniqueReporters.size} user reports and is awaiting admin action.`,
            type: 'admin_alert',
            relatedId: targetUser.id,
            read: false,
            createdAt: now
          });
          this.notifyAdminsAndApprovers(
            '🚨 User Auto-Suspended',
            `${targetUser.displayName} reached ${uniqueReporters.size} unique reports and is suspended awaiting admin action.`,
            targetUser.id
          );
          return { autoSuspended: true, targetType: 'user' };
        }
      }
    }

    return { autoSuspended: false };
  }

  // LIKES MANAGEMENT
  getLikes(): LikeRecord[] {
    return this.getItem<LikeRecord[]>(STORAGE_KEYS.LIKES, []);
  }

  setLikes(likes: LikeRecord[]): void {
    this.setItem(STORAGE_KEYS.LIKES, likes);
  }

  addLike(fromUserId: string, toUserId: string, type: 'single_tap_like' | 'greeting' | 'super_like' = 'single_tap_like'): LikeRecord {
    const likes = this.getLikes();
    const existing = likes.find(l => l.fromUserId === fromUserId && l.toUserId === toUserId);
    if (existing) {
      existing.createdAt = new Date().toISOString();
      existing.type = type;
      this.setLikes(likes);
      this.syncLikeToServer(existing, fromUserId);
      return existing;
    }

    const newLike: LikeRecord = {
      id: `like_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      fromUserId,
      toUserId,
      createdAt: new Date().toISOString(),
      type
    };

    likes.unshift(newLike);
    this.setLikes(likes);
    this.syncLikeToServer(newLike, fromUserId);
    return newLike;
  }

  private syncLikeToServer(like: LikeRecord, fromUserId: string): void {
    if (typeof window === 'undefined') return;
    if (this.getCurrentUser()?.id !== fromUserId) return;
    void fetch('/api/match/likes', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: like.id, toUserId: like.toUserId, type: like.type })
    }).catch(() => undefined);
  }

  getLikesSentBy(userId: string): LikeRecord[] {
    return this.getLikes().filter(l => l.fromUserId === userId);
  }

  getLikesReceivedBy(userId: string): LikeRecord[] {
    return this.getLikes().filter(l => l.toUserId === userId);
  }

  hasUserLiked(fromUserId: string, toUserId: string): boolean {
    return this.getLikes().some(l => l.fromUserId === fromUserId && l.toUserId === toUserId);
  }

  // EVENT NOTIFICATION REMINDERS
  getEventReminders(userId: string): string[] {
    const map = this.getItem<Record<string, string[]>>(STORAGE_KEYS.EVENT_REMINDERS, {});
    return map[userId] || [];
  }

  setEventReminders(userId: string, eventIds: string[]): void {
    const map = this.getItem<Record<string, string[]>>(STORAGE_KEYS.EVENT_REMINDERS, {});
    map[userId] = eventIds;
    this.setItem(STORAGE_KEYS.EVENT_REMINDERS, map);
  }

  isEventReminderSet(userId: string, eventId: string): boolean {
    const reminders = this.getEventReminders(userId);
    return reminders.includes(eventId);
  }

  toggleEventReminder(userId: string, eventId: string): boolean {
    const reminders = this.getEventReminders(userId);
    const index = reminders.indexOf(eventId);
    let isNowReminded = false;
    if (index >= 0) {
      reminders.splice(index, 1);
      isNowReminded = false;
    } else {
      reminders.push(eventId);
      isNowReminded = true;
    }
    this.setEventReminders(userId, reminders);
    return isNowReminded;
  }

  // FIRST-TIME LOGIN REFERRAL PROMO POPUP
  hasUserSeenReferralPromo(userId: string): boolean {
    const map = this.getItem<Record<string, boolean>>(STORAGE_KEYS.SEEN_REFERRAL_POPUP, {});
    return !!map[userId];
  }

  markUserSeenReferralPromo(userId: string): void {
    const map = this.getItem<Record<string, boolean>>(STORAGE_KEYS.SEEN_REFERRAL_POPUP, {});
    map[userId] = true;
    this.setItem(STORAGE_KEYS.SEEN_REFERRAL_POPUP, map);
  }

  // PAYMENT INFO CONFIGURATION (Admin-managed MoMo / Orange Money instructions)
  getPaymentInfo(): PaymentInfoConfig {
    return this.getItem<PaymentInfoConfig>(STORAGE_KEYS.PAYMENT_INFO, DEFAULT_PAYMENT_INFO);
  }

  setPaymentInfo(info: PaymentInfoConfig): void {
    this.setItem(STORAGE_KEYS.PAYMENT_INFO, info);
  }

  calculateLockedEscrowCfa(userId: string): number {
    const escrows = this.getEscrows();
    return escrows
      .filter(e => e.workerId === userId && e.plan === 'upfront_locked' && (e.status === 'active' || e.status === 'disputed'))
      .reduce((acc, e) => acc + Math.max(0, e.lockedCfa ?? (e.lockedSparks || 0) * 500), 0);
  }

  calculateLockedEscrowBalance(userId: string): number {
    return Math.floor(this.calculateLockedEscrowCfa(userId) / 500);
  }

  calculateAvailableBalanceCfa(userId: string): number {
    const serverSnapshot = this.serverWalletByUserId.get(userId);
    const totalCfa = this.calculateCfaBalance(userId);
    let pendingWithdrawalCfa = 0;
    // The server summary already deducts every non-failed payout, so only
    // subtract local pending withdrawal mirrors when offline / unsynced.
    if (!serverSnapshot) {
      const txs = this.getTransactions();
      for (const tx of txs) {
        if (tx.userId === userId && tx.transactionType === 'WITHDRAWAL' && (tx.status === 'PENDING' || tx.status === 'QUEUED_LOW_FLOAT')) {
          pendingWithdrawalCfa += this.resolveTxCfa(tx);
        }
      }
    }
    // Local escrow mirrors are also included in the server ledger; only apply
    // them in offline/local-only mode to avoid double deductions.
    const lockedEscrowCfa = serverSnapshot ? 0 : this.calculateLockedEscrowCfa(userId);
    return Math.max(0, totalCfa - pendingWithdrawalCfa - lockedEscrowCfa);
  }

  calculateAvailableBalance(userId: string): number {
    return Math.floor(this.calculateAvailableBalanceCfa(userId) / 500);
  }

  getDailyWithdrawnCfa(userId: string): number {
    const startOfDay = new Date();
    startOfDay.setHours(0, 0, 0, 0);
    const cutoff = startOfDay.getTime();
    return this.getTransactions()
      .filter(
        t =>
          t.userId === userId &&
          t.transactionType === 'WITHDRAWAL' &&
          (t.status === 'COMPLETED' || t.status === 'PENDING' || t.status === 'QUEUED_LOW_FLOAT') &&
          new Date(t.createdAt).getTime() >= cutoff
      )
      .reduce((sum, t) => sum + this.resolveTxCfa(t), 0);
  }

  // Check if user has admin or wallet approver access
  canUserApproveWallets(user: UserProfile): boolean {
    if (!user) return false;
    return user.role === 'admin' || Boolean(user.canApproveWallets);
  }

  // Check if user may review KYC submissions (admin or KYC delegate)
  canReviewKyc(user: UserProfile): boolean {
    if (!user) return false;
    return user.role === 'admin' || Boolean(user.canReviewKyc);
  }

  // Grant or revoke wallet top-up and withdrawal approval rights
  toggleWalletApprover(userId: string, adminUser: UserProfile): boolean {
    const users = this.getUsers();
    const target = users.find(u => u.id === userId);
    if (!target) return false;

    const nextVal = !target.canApproveWallets;
    target.canApproveWallets = nextVal;

    const updatedList = users.map(u => u.id === userId ? { ...u, canApproveWallets: nextVal } : u);
    this.setItem(STORAGE_KEYS.USERS, updatedList);

    const currentUser = this.getCurrentUser();
    if (currentUser.id === userId) {
      this.setCurrentUser({ ...currentUser, canApproveWallets: nextVal });
    }

    this.addAuditLog({
      id: `log_perm_${Date.now()}`,
      action: nextVal ? 'GRANT_WALLET_APPROVER' : 'REVOKE_WALLET_APPROVER',
      adminId: adminUser.id,
      adminName: adminUser.displayName,
      targetType: 'user',
      targetId: userId,
      reason: `${nextVal ? 'Granted' : 'Revoked'} wallet top-up & withdrawal approval rights for ${target.displayName}`,
      createdAt: new Date().toISOString()
    });

    this.addNotification({
      id: `notif_${Date.now()}`,
      userId: target.id,
      title: nextVal ? '💰 Wallet Approver Access Granted' : 'Wallet Approver Access Revoked',
      message: nextVal 
        ? 'You have been authorized to review payment screenshots, approve/reject wallet top-ups, and process withdrawals.'
        : 'Your wallet approver permissions have been removed by the administrator.',
      type: 'admin_alert',
      read: false,
      createdAt: new Date().toISOString()
    });

    return nextVal;
  }

  // Notify admins and wallet approvers (in-app + browser notification + sound chime)
  notifyAdminsAndApprovers(title: string, message: string, relatedId?: string): void {
    const users = this.getUsers();
    const approvers = users.filter(u => this.canUserApproveWallets(u));

    approvers.forEach(approver => {
      this.addNotification({
        id: `admin_notif_${Date.now()}_${approver.id}`,
        userId: approver.id,
        title,
        message,
        type: 'admin_alert',
        relatedId,
        read: false,
        createdAt: new Date().toISOString()
      });
    });

    triggerBrowserNotification(title, message);
  }

  // Create a pending top-up deposit request with screenshot proof
  createTopUpRequest(data: {
    userId: string;
    walletId: string;
    sparks: number;
    cfaAmount: number;
    provider: 'MTN_MOMO' | 'ORANGE_MONEY';
    senderPhone: string;
    reference: string;
    screenshotUrl?: string;
    note?: string;
  }): WalletTransaction {
    const newTx: WalletTransaction = {
      id: `tx_topup_${Date.now()}`,
      walletId: data.walletId,
      userId: data.userId,
      transactionType: 'DEPOSIT',
      sparks: data.sparks,
      cfaAmount: data.cfaAmount,
      reference: data.reference,
      provider: data.provider,
      providerReference: data.senderPhone,
      screenshotUrl: data.screenshotUrl,
      momoNumber: data.senderPhone,
      status: 'PENDING',
      createdAt: new Date().toISOString(),
      note: data.note || `Top-up request: ${data.sparks} Sparks (${data.cfaAmount.toLocaleString()} CFA) via ${data.provider === 'ORANGE_MONEY' ? 'Orange Money' : 'MTN MoMo'}`
    };

    this.addTransaction(newTx);

    const user = this.getUsers().find(u => u.id === data.userId);
    const userName = user?.displayName || user?.fullName || 'User';

    this.notifyAdminsAndApprovers(
      '📥 New Manual Deposit Pending Review',
      `${userName} submitted a deposit proof for ${data.cfaAmount.toLocaleString()} CFA. Ref: ${data.reference}`,
      newTx.id
    );

    return newTx;
  }

  // Create an international manual deposit request (BTC / transfer screenshot, ~2h Admin review)
  createIntlDepositRequest(data: {
    userId: string;
    walletId: string;
    cfaAmount: number;
    displayAmountText: string;
    senderRef: string;
    screenshotUrl?: string;
    note?: string;
  }): WalletTransaction {
    const ref = `INTL-DEP-${Date.now().toString().slice(-6)}`;
    const newTx: WalletTransaction = {
      id: `tx_intl_dep_${Date.now()}`,
      walletId: data.walletId,
      userId: data.userId,
      transactionType: 'DEPOSIT',
      sparks: Math.round(data.cfaAmount / 500),
      cfaAmount: data.cfaAmount,
      reference: ref,
      provider: 'INTL_MANUAL',
      providerReference: data.senderRef,
      screenshotUrl: data.screenshotUrl,
      status: 'PENDING',
      createdAt: new Date().toISOString(),
      note: data.note || `International Manual Deposit (${data.displayAmountText} / ${data.cfaAmount.toLocaleString()} CFA)`
    };
    this.addTransaction(newTx);
    const user = this.getUsers().find(u => u.id === data.userId);
    this.notifyAdminsAndApprovers(
      '🌍 International Deposit Pending (2h SLA)',
      `${user?.displayName || 'Member'} submitted proof for ${data.displayAmountText}. Ref: ${ref}`,
      newTx.id
    );
    return newTx;
  }

  // Approve a top-up / deposit request
  approveTopUp(txId: string, reviewerName: string): { success: boolean; message: string } {
    const txs = this.getTransactions();
    const tx = txs.find(t => t.id === txId);
    if (!tx || tx.transactionType !== 'DEPOSIT' || tx.status !== 'PENDING') {
      return { success: false, message: 'Transaction not found or already processed.' };
    }

    const cfa = this.resolveTxCfa(tx);
    tx.status = 'COMPLETED';
    tx.reviewedBy = reviewerName;
    tx.reviewedAt = new Date().toISOString();
    this.setTransactions(txs);

    this.addAuditLog({
      id: `log_topup_appr_${Date.now()}`,
      action: 'APPROVE_TOPUP',
      adminId: 'approver',
      adminName: reviewerName,
      targetType: 'transaction',
      targetId: txId,
      reason: `Approved deposit of ${cfa.toLocaleString()} CFA for user ${tx.userId}`,
      createdAt: new Date().toISOString()
    });

    this.addNotification({
      id: `notif_topup_succ_${Date.now()}`,
      userId: tx.userId,
      title: '✅ Wallet Deposit Approved!',
      message: `Your deposit of ${cfa.toLocaleString()} CFA has been verified and credited to your wallet!`,
      type: 'wallet_topup',
      relatedId: tx.id,
      read: false,
      createdAt: new Date().toISOString()
    });

    return { success: true, message: `Approved and credited ${cfa.toLocaleString()} CFA!` };
  }

  // Reject a top-up request
  rejectTopUp(txId: string, reviewerName: string, reason?: string): { success: boolean; message: string } {
    const txs = this.getTransactions();
    const tx = txs.find(t => t.id === txId);
    if (!tx || tx.transactionType !== 'DEPOSIT' || tx.status !== 'PENDING') {
      return { success: false, message: 'Transaction not found or already processed.' };
    }

    const cfa = this.resolveTxCfa(tx);
    tx.status = 'REJECTED';
    tx.reviewedBy = reviewerName;
    tx.reviewedAt = new Date().toISOString();
    tx.adminRejectionReason = reason || 'Payment could not be verified.';
    this.setTransactions(txs);

    this.addAuditLog({
      id: `log_topup_rej_${Date.now()}`,
      action: 'REJECT_TOPUP',
      adminId: 'approver',
      adminName: reviewerName,
      targetType: 'transaction',
      targetId: txId,
      reason: `Rejected deposit ${txId}: ${tx.adminRejectionReason}`,
      createdAt: new Date().toISOString()
    });

    this.addNotification({
      id: `notif_topup_rej_${Date.now()}`,
      userId: tx.userId,
      title: '❌ Deposit Not Approved',
      message: `Your deposit of ${cfa.toLocaleString()} CFA was not approved. Reason: ${tx.adminRejectionReason}`,
      type: 'system',
      relatedId: tx.id,
      read: false,
      createdAt: new Date().toISOString()
    });

    return { success: true, message: 'Deposit request rejected.' };
  }

  // Create a withdrawal request (KYC only required when daily withdrawals exceed 15,000 CFA)
  createWithdrawalRequest(data: {
    userId: string;
    walletId: string;
    sparks?: number;
    cfaAmount: number;
    feeCfa?: number;
    netCfaAmount?: number;
    provider: 'MTN_MOMO' | 'ORANGE_MONEY' | 'FAPSHI' | 'FLUTTERWAVE' | 'INTL_MANUAL' | 'BITCOIN';
    momoNumber: string;
    momoAccountName: string;
  }): { success: boolean; message?: string; requiresKyc?: boolean; transaction?: WalletTransaction; queuedLowFloat?: boolean } {
    const user = this.getUsers().find(u => u.id === data.userId);
    if (!user) return { success: false, message: 'User account not found.' };

    const grossCfa = data.cfaAmount > 0 ? Math.round(data.cfaAmount) : Math.round((data.sparks || 0) * 500);
    if (grossCfa < 550) {
      return { success: false, message: 'Minimum withdrawal is 550 CFA (or local equivalent).' };
    }

    const todayTotal = this.getDailyWithdrawnCfa(data.userId) + grossCfa;
    if (todayTotal > 15000 && user.kycStatus !== 'approved') {
      return {
        success: false,
        requiresKyc: true,
        message: 'ID Verification (KYC) is required to withdraw more than 15,000 CFA in a single day.'
      };
    }

    const availableCfa = this.calculateAvailableBalanceCfa(data.userId);
    if (availableCfa < grossCfa) {
      return { success: false, message: `Insufficient available balance (${availableCfa.toLocaleString()} CFA available).` };
    }

    const feeCfa = data.feeCfa ?? Math.round(grossCfa * 0.05);
    const netCfa = data.netCfaAmount ?? Math.max(0, grossCfa - feeCfa);

    const gateway = this.getGatewayConfig();
    const isIntl = data.provider === 'INTL_MANUAL' || data.provider === 'BITCOIN';
    const isLowFloat = !isIntl && gateway.fapshiFloatCfa < netCfa;
    const status: WalletTransaction['status'] = isLowFloat ? 'QUEUED_LOW_FLOAT' : 'PENDING';

    const tx: WalletTransaction = {
      id: `tx_wth_${Date.now()}`,
      walletId: data.walletId,
      userId: data.userId,
      transactionType: 'WITHDRAWAL',
      sparks: Math.round(grossCfa / 500),
      cfaAmount: grossCfa,
      feeCfa,
      netCfaAmount: netCfa,
      reference: `WTH-${Date.now().toString().slice(-6)}`,
      provider: data.provider,
      providerReference: data.momoNumber,
      momoNumber: data.momoNumber,
      momoAccountName: data.momoAccountName,
      status,
      createdAt: new Date().toISOString(),
      note: isIntl
        ? `International Manual Withdrawal: ${netCfa.toLocaleString()} CFA net (5% fee: ${feeCfa.toLocaleString()} CFA) to ${data.momoNumber} (${data.momoAccountName}) • Admin processes within 2 hours`
        : isLowFloat
        ? `Queued Payout (Flutterwave): ${netCfa.toLocaleString()} CFA net (5% fee: ${feeCfa.toLocaleString()} CFA) to ${data.momoNumber}`
        : `Flutterwave Withdrawal: ${netCfa.toLocaleString()} CFA net (5% fee: ${feeCfa.toLocaleString()} CFA) to ${data.momoNumber}`
    };

    this.addTransaction(tx);

    const userName = user.displayName || user.fullName || 'User';
    this.notifyAdminsAndApprovers(
      isIntl ? '🌍 International Withdrawal Request (2h SLA)' : isLowFloat ? '⚠️ Low-Float Withdrawal Queued' : '💸 New Cashout Request',
      `${userName} requested withdrawal of ${netCfa.toLocaleString()} CFA net to ${data.momoNumber}.`,
      tx.id
    );

    return { success: true, transaction: tx, queuedLowFloat: isLowFloat };
  }

  // Approve / Retry withdrawal and mark sent
  approveWithdrawal(txId: string, reviewerName: string, providerRef?: string): { success: boolean; message: string } {
    const txs = this.getTransactions();
    const tx = txs.find(t => t.id === txId);
    if (!tx || tx.transactionType !== 'WITHDRAWAL' || (tx.status !== 'PENDING' && tx.status !== 'QUEUED_LOW_FLOAT')) {
      return { success: false, message: 'Transaction not found or already processed.' };
    }

    const payoutNet = tx.netCfaAmount ?? tx.cfaAmount;
    const isIntl = tx.provider === 'INTL_MANUAL' || tx.provider === 'BITCOIN';
    const gateway = this.getGatewayConfig();
    if (!isIntl && tx.status === 'QUEUED_LOW_FLOAT' && gateway.fapshiFloatCfa < payoutNet) {
      return { success: false, message: `Gateway float (${gateway.fapshiFloatCfa.toLocaleString()} CFA) is still below ${payoutNet.toLocaleString()} CFA. Top up float first.` };
    }

    if (!isIntl && gateway.fapshiFloatCfa >= payoutNet) {
      this.setGatewayConfig({ ...gateway, fapshiFloatCfa: gateway.fapshiFloatCfa - payoutNet, updatedAt: new Date().toISOString() });
    }

    tx.status = 'COMPLETED';
    tx.reviewedBy = reviewerName;
    tx.reviewedAt = new Date().toISOString();
    if (providerRef) tx.providerReference = providerRef;
    this.setTransactions(txs);

    this.addAuditLog({
      id: `log_wth_appr_${Date.now()}`,
      action: 'APPROVE_WITHDRAWAL',
      adminId: 'approver',
      adminName: reviewerName,
      targetType: 'transaction',
      targetId: txId,
      reason: `Sent payout of ${payoutNet.toLocaleString()} CFA to ${tx.momoNumber || tx.providerReference}`,
      createdAt: new Date().toISOString()
    });

    this.addNotification({
      id: `notif_wth_succ_${Date.now()}`,
      userId: tx.userId,
      title: '✅ Withdrawal Sent!',
      message: `Your withdrawal of ${payoutNet.toLocaleString()} CFA has been sent to ${tx.momoNumber}.`,
      type: 'withdrawal_status',
      relatedId: tx.id,
      read: false,
      createdAt: new Date().toISOString()
    });

    return { success: true, message: `Withdrawal of ${payoutNet.toLocaleString()} CFA processed!` };
  }

  // Reject or refund queued withdrawal back to user balance
  rejectWithdrawal(txId: string, reviewerName: string, reason?: string): { success: boolean; message: string } {
    const txs = this.getTransactions();
    const tx = txs.find(t => t.id === txId);
    if (!tx || tx.transactionType !== 'WITHDRAWAL' || (tx.status !== 'PENDING' && tx.status !== 'QUEUED_LOW_FLOAT')) {
      return { success: false, message: 'Transaction not found or already processed.' };
    }

    const grossCfa = this.resolveTxCfa(tx);
    tx.status = 'REJECTED';
    tx.reviewedBy = reviewerName;
    tx.reviewedAt = new Date().toISOString();
    tx.adminRejectionReason = reason || 'Could not complete payout; returned to wallet.';
    this.setTransactions(txs);

    this.addAuditLog({
      id: `log_wth_rej_${Date.now()}`,
      action: 'REJECT_WITHDRAWAL',
      adminId: 'approver',
      adminName: reviewerName,
      targetType: 'transaction',
      targetId: txId,
      reason: `Rejected/refunded withdrawal ${txId}: ${tx.adminRejectionReason}`,
      createdAt: new Date().toISOString()
    });

    this.addNotification({
      id: `notif_wth_rej_${Date.now()}`,
      userId: tx.userId,
      title: '↩️ Withdrawal Refunded to Wallet',
      message: `Your withdrawal of ${grossCfa.toLocaleString()} CFA was returned to your available balance. Note: ${tx.adminRejectionReason}`,
      type: 'withdrawal_status',
      relatedId: tx.id,
      read: false,
      createdAt: new Date().toISOString()
    });

    return { success: true, message: 'Withdrawal cancelled and balance unlocked in user wallet.' };
  }

  // Admin manually add or deduct money from any user wallet (International & Support desk)
  adminManualWalletAdjust(params: {
    targetUserId: string;
    direction: 'add' | 'deduct';
    cfaAmount: number;
    reason: string;
    adminUser: UserProfile;
  }): { success: boolean; message: string } {
    const user = this.getUsers().find(u => u.id === params.targetUserId);
    if (!user) return { success: false, message: 'User not found.' };
    const amt = Math.round(params.cfaAmount);
    if (amt <= 0) return { success: false, message: 'Enter an amount greater than 0.' };

    if (params.direction === 'deduct') {
      const available = this.calculateAvailableBalanceCfa(user.id);
      if (available < amt) {
        return { success: false, message: `User only has ${available.toLocaleString()} CFA available.` };
      }
    }

    const signedCfa = params.direction === 'add' ? amt : -amt;
    const now = new Date().toISOString();
    this.addTransaction({
      id: `tx_adm_adj_${Date.now()}`,
      walletId: user.walletId,
      userId: user.id,
      transactionType: 'ADMIN_ADJUSTMENT',
      sparks: Math.round(signedCfa / 500),
      cfaAmount: signedCfa,
      reference: `ADM-${Date.now().toString().slice(-6)}`,
      provider: 'INTL_MANUAL',
      reviewedBy: params.adminUser.displayName,
      reviewedAt: now,
      status: 'COMPLETED',
      note: `Admin ${params.direction === 'add' ? 'credit' : 'debit'}: ${params.reason || 'Manual adjustment'}`,
      createdAt: now
    });

    this.addAuditLog({
      id: `log_adm_adj_${Date.now()}`,
      adminId: params.adminUser.id,
      adminName: params.adminUser.displayName,
      action: params.direction === 'add' ? 'ADMIN_CREDIT_WALLET' : 'ADMIN_DEBIT_WALLET',
      targetType: 'user',
      targetId: user.id,
      reason: `${params.direction === 'add' ? 'Added' : 'Deducted'} ${amt.toLocaleString()} CFA: ${params.reason}`,
      createdAt: now
    });

    this.addNotification({
      id: `notif_adm_adj_${Date.now()}`,
      userId: user.id,
      title: params.direction === 'add' ? '💰 Wallet Credited by Admin' : '💳 Wallet Adjusted by Admin',
      message: `${params.direction === 'add' ? '+' : '-'}${amt.toLocaleString()} CFA processed on your wallet (${params.reason || 'Admin desk'}).`,
      type: 'wallet_topup',
      read: false,
      createdAt: now
    });

    return {
      success: true,
      message: `${params.direction === 'add' ? 'Added' : 'Deducted'} ${amt.toLocaleString()} CFA for ${user.displayName}.`
    };
  }

  // ======================== 1. AUTH, USERNAMES & PASSWORD RECOVERY ========================
  isUsernameAvailable(username: string, excludeUserId?: string): boolean {
    const clean = username.trim().toLowerCase().replace(/^@/, '');
    if (!clean || clean.length < 3) return false;
    return !this.getUsers().some(u => u.id !== excludeUserId && (u.username || '').toLowerCase() === clean);
  }

  findUserByUsernameOrWallet(query: string): UserProfile | undefined {
    const clean = query.trim().toLowerCase().replace(/^@/, '');
    return this.getUsers().find(
      u => (u.username || '').toLowerCase() === clean || u.walletId.toLowerCase() === clean
    );
  }

  resetUserPasswordByEmail(_email: string, _newPassword: string): { success: boolean; message: string } {
    return { success: false, message: 'Secure server-side password recovery is not available yet.' };
  }

  // ======================== 2. PROFILE VIEWS (7D) & 24H REWIND PASS ========================
  recordProfileView(viewerId: string, viewedUserId: string): void {
    if (!viewerId || !viewedUserId || viewerId === viewedUserId) return;
    const views = this.getItem<ProfileViewRecord[]>(STORAGE_KEYS.PROFILE_VIEWS, []);
    const existingIdx = views.findIndex(v => v.viewerId === viewerId && v.viewedUserId === viewedUserId);
    const record: ProfileViewRecord = {
      id: existingIdx >= 0 ? views[existingIdx].id : `pv_${Date.now()}`,
      viewerId,
      viewedUserId,
      viewedAt: new Date().toISOString()
    };
    if (existingIdx >= 0) views[existingIdx] = record;
    else views.unshift(record);
    this.setItem(STORAGE_KEYS.PROFILE_VIEWS, views);
  }

  getWeeklyProfileViews(userId: string): ProfileViewRecord[] {
    const cutoff = Date.now() - 7 * 24 * 3600 * 1000;
    const views = this.getItem<ProfileViewRecord[]>(STORAGE_KEYS.PROFILE_VIEWS, []);
    const uniqueByViewer = new Map<string, ProfileViewRecord>();
    for (const v of views) {
      if (v.viewedUserId === userId && new Date(v.viewedAt).getTime() >= cutoff) {
        if (!uniqueByViewer.has(v.viewerId)) uniqueByViewer.set(v.viewerId, v);
      }
    }
    return Array.from(uniqueByViewer.values());
  }

  recordPass(userId: string): void {
    this.addSwipedId(userId);
    const history = this.getItem<PassedProfileRecord[]>(STORAGE_KEYS.PASSED_HISTORY, []);
    history.unshift({ userId, passedAt: new Date().toISOString() });
    this.setItem(STORAGE_KEYS.PASSED_HISTORY, history.slice(0, 50));
  }

  getLastRewindablePass(): PassedProfileRecord | null {
    const cutoff = Date.now() - 24 * 3600 * 1000;
    const history = this.getItem<PassedProfileRecord[]>(STORAGE_KEYS.PASSED_HISTORY, []);
    return history.find(h => new Date(h.passedAt).getTime() >= cutoff) || null;
  }

  rewindLastPass(): UserProfile | null {
    const last = this.getLastRewindablePass();
    if (!last) return null;
    const history = this.getItem<PassedProfileRecord[]>(STORAGE_KEYS.PASSED_HISTORY, []);
    this.setItem(STORAGE_KEYS.PASSED_HISTORY, history.filter(h => h.userId !== last.userId));
    const swiped = this.getSwipedIds().filter(id => id !== last.userId);
    this.setItem(STORAGE_KEYS.SWIPED_PROFILES, swiped);
    return this.getUsers().find(u => u.id === last.userId) || null;
  }

  // ======================== 3. INSTANT TOP-UP & GATEWAY CONFIG ========================
  getGatewayConfig(): GatewayConfig {
    return this.getItem<GatewayConfig>(STORAGE_KEYS.GATEWAY_CONFIG, {
      fapshiFloatCfa: 0,
      fapshiEnabled: false,
      updatedAt: new Date().toISOString()
    });
  }

  setGatewayConfig(config: GatewayConfig): void {
    this.setItem(STORAGE_KEYS.GATEWAY_CONFIG, config);
  }

  processInstantTopUp(userId: string, walletId: string, cfaAmount: number, channel: 'MTN_MOMO' | 'ORANGE_MONEY'): WalletTransaction {
    void userId;
    void walletId;
    void cfaAmount;
    void channel;
    throw new Error('Client-side top-up crediting is disabled. Use the authenticated server payment flow.');
  }

  completeFapshiTopUp(params: {
    userId: string;
    walletId: string;
    cfaAmount: number;
    transId: string;
    medium?: string;
    financialTransId?: string;
  }): { transaction: WalletTransaction; alreadyCredited: boolean } {
    void params;
    throw new Error('Client-side Fapshi crediting is disabled. Payment confirmation must be recorded by the server.');
  }

  // Legacy wrapper for any caller
  processFapshiTopUp(userId: string, walletId: string, sparks: number, channel: 'MTN_MOMO' | 'ORANGE_MONEY'): WalletTransaction {
    void userId;
    void walletId;
    void sparks;
    void channel;
    throw new Error('Client-side Fapshi top-ups are disabled.');
  }

  // ======================== 4. ESCROW CONTRACTS ========================
  getEscrows(): EscrowContract[] {
    return this.getItem<EscrowContract[]>(STORAGE_KEYS.ESCROWS, []);
  }

  setEscrows(escrows: EscrowContract[]): void {
    this.setItem(STORAGE_KEYS.ESCROWS, escrows);
  }

  createEscrowContract(params: {
    client: UserProfile;
    worker: UserProfile;
    title: string;
    totalSparks?: number;
    totalCfa?: number;
    plan: EscrowPlan;
  }): { success: boolean; message: string; contract?: EscrowContract } {
    if (params.client.id === params.worker.id) {
      return { success: false, message: 'You cannot create an escrow contract with yourself.' };
    }
    const totalCfa = params.totalCfa ? Math.round(params.totalCfa) : Math.round((params.totalSparks || 0) * 500);
    if (totalCfa < 500) {
      return { success: false, message: 'Escrow amount must be at least 500 CFA.' };
    }
    const availableCfa = this.calculateAvailableBalanceCfa(params.client.id);
    if (availableCfa < totalCfa) {
      return { success: false, message: `Insufficient available balance (${availableCfa.toLocaleString()} CFA available).` };
    }

    const now = new Date().toISOString();
    let releasedCfa = 0;
    let lockedCfa = totalCfa;

    if (params.plan === 'split_30_70') {
      releasedCfa = Math.max(100, Math.round(totalCfa * 0.3));
      lockedCfa = totalCfa - releasedCfa;
    }

    const contract: EscrowContract = {
      id: `esc_${Date.now()}`,
      clientId: params.client.id,
      clientName: params.client.displayName,
      workerId: params.worker.id,
      workerName: params.worker.displayName,
      workerWalletId: params.worker.walletId,
      title: params.title,
      totalSparks: Math.round(totalCfa / 500),
      releasedSparks: Math.round(releasedCfa / 500),
      lockedSparks: Math.round(lockedCfa / 500),
      totalCfa,
      releasedCfa,
      lockedCfa,
      plan: params.plan,
      status: params.plan === 'split_30_70' ? 'partially_released' : 'active',
      createdAt: now,
      updatedAt: now
    };

    const escrows = this.getEscrows();
    escrows.unshift(contract);
    this.setEscrows(escrows);

    this.addTransaction({
      id: `tx_esc_hold_${Date.now()}`,
      walletId: params.client.walletId,
      userId: params.client.id,
      transactionType: 'ESCROW_HOLD',
      sparks: Math.round(totalCfa / 500),
      cfaAmount: totalCfa,
      receiverId: params.worker.id,
      receiverWalletId: params.worker.walletId,
      reference: `ESC-${Date.now().toString().slice(-6)}`,
      provider: 'INTERNAL',
      status: 'COMPLETED',
      note: `Escrow funded (${params.plan}): ${params.title}`,
      createdAt: now
    });

    if (params.plan === 'split_30_70' && releasedCfa > 0) {
      this.addTransaction({
        id: `tx_esc_adv_${Date.now()}`,
        walletId: params.worker.walletId,
        userId: params.worker.id,
        transactionType: 'ESCROW_RELEASE',
        sparks: Math.round(releasedCfa / 500),
        cfaAmount: releasedCfa,
        senderId: params.client.id,
        reference: `ESC-ADV-${Date.now().toString().slice(-6)}`,
        provider: 'INTERNAL',
        status: 'COMPLETED',
        note: `30% Escrow Advance from ${params.client.displayName}: ${params.title}`,
        createdAt: now
      });
    } else if (params.plan === 'upfront_locked') {
      this.addTransaction({
        id: `tx_esc_upfront_${Date.now()}`,
        walletId: params.worker.walletId,
        userId: params.worker.id,
        transactionType: 'ESCROW_RELEASE',
        sparks: Math.round(totalCfa / 500),
        cfaAmount: totalCfa,
        senderId: params.client.id,
        reference: `ESC-LCK-${Date.now().toString().slice(-6)}`,
        provider: 'INTERNAL',
        status: 'COMPLETED',
        note: `Upfront Locked Escrow Credit (${params.title}) - unlocks on completion`,
        createdAt: now
      });
    }

    this.addNotification({
      id: `notif_esc_new_${Date.now()}`,
      userId: params.worker.id,
      title: '🛡️ New Escrow Contract Created',
      message: `${params.client.displayName} funded ${totalCfa.toLocaleString()} CFA for "${params.title}" (${params.plan}).`,
      type: 'escrow_update',
      relatedId: contract.id,
      read: false,
      createdAt: now
    });

    return { success: true, message: 'Escrow contract created!', contract };
  }

  releaseEscrowCfa(contractId: string, releaseCfaAmount: number, completeAll = false, actorId?: string): { success: boolean; message: string } {
    const escrows = this.getEscrows();
    const idx = escrows.findIndex(e => e.id === contractId);
    if (idx < 0) return { success: false, message: 'Escrow not found.' };
    const esc = escrows[idx];
    if (actorId && esc.clientId !== actorId) {
      return { success: false, message: 'Only the client who created this escrow can release its funds.' };
    }
    const now = new Date().toISOString();

    const currentLocked = esc.lockedCfa ?? (esc.lockedSparks || 0) * 500;
    const currentReleased = esc.releasedCfa ?? (esc.releasedSparks || 0) * 500;
    const toRelease = completeAll ? currentLocked : Math.min(currentLocked, Math.round(releaseCfaAmount));
    if (toRelease <= 0) return { success: false, message: 'No remaining held funds to release.' };

    esc.lockedCfa = Math.max(0, currentLocked - toRelease);
    esc.releasedCfa = currentReleased + toRelease;
    esc.lockedSparks = Math.round(esc.lockedCfa / 500);
    esc.releasedSparks = Math.round(esc.releasedCfa / 500);
    esc.status = esc.lockedCfa === 0 ? 'completed' : 'partially_released';
    esc.updatedAt = now;

    if (esc.plan !== 'upfront_locked') {
      this.addTransaction({
        id: `tx_esc_rel_${Date.now()}`,
        walletId: esc.workerWalletId,
        userId: esc.workerId,
        transactionType: 'ESCROW_RELEASE',
        sparks: Math.round(toRelease / 500),
        cfaAmount: toRelease,
        senderId: esc.clientId,
        reference: `REL-${Date.now().toString().slice(-6)}`,
        provider: 'INTERNAL',
        status: 'COMPLETED',
        note: `Escrow release for "${esc.title}"`,
        createdAt: now
      });
    }

    escrows[idx] = esc;
    this.setEscrows(escrows);

    this.addNotification({
      id: `notif_esc_rel_${Date.now()}`,
      userId: esc.workerId,
      title: esc.status === 'completed' ? '✅ Escrow Completed & Unlocked!' : '💰 Partial Escrow Released',
      message: `${esc.clientName} released ${toRelease.toLocaleString()} CFA for "${esc.title}".`,
      type: 'escrow_update',
      relatedId: esc.id,
      read: false,
      createdAt: now
    });

    return { success: true, message: esc.status === 'completed' ? 'Escrow completed!' : 'Partial release processed!' };
  }

  releaseEscrowSparks(contractId: string, releaseSparks: number, completeAll = false, actorId?: string): { success: boolean; message: string } {
    return this.releaseEscrowCfa(contractId, releaseSparks * 500, completeAll, actorId);
  }

  disputeEscrow(contractId: string, reason: string, actorId?: string): void {
    const escrows = this.getEscrows();
    if (actorId) {
      const target = escrows.find(e => e.id === contractId);
      if (!target || target.clientId !== actorId) return;
    }
    const updated = escrows.map(e => e.id === contractId ? { ...e, status: 'disputed' as const, disputeReason: reason, updatedAt: new Date().toISOString() } : e);
    this.setEscrows(updated);
    this.notifyAdminsAndApprovers('⚖️ New Escrow Dispute', `Escrow ${contractId} flagged for admin arbitration: ${reason}`, contractId);
  }

  resolveEscrowDispute(contractId: string, workerPercent: number, adminName: string, notes: string): { success: boolean; message: string } {
    const escrows = this.getEscrows();
    const idx = escrows.findIndex(e => e.id === contractId);
    if (idx < 0) return { success: false, message: 'Escrow not found.' };
    const esc = escrows[idx];
    const now = new Date().toISOString();
    const users = this.getUsers();
    const client = users.find(u => u.id === esc.clientId);

    const remainingCfa = esc.lockedCfa ?? (esc.lockedSparks || 0) * 500;
    const workerShareCfa = Math.round((remainingCfa * workerPercent) / 100);
    const clientRefundCfa = remainingCfa - workerShareCfa;

    if (esc.plan === 'upfront_locked') {
      if (clientRefundCfa > 0) {
        this.addTransaction({
          id: `tx_disp_w_${Date.now()}`,
          walletId: esc.workerWalletId,
          userId: esc.workerId,
          transactionType: 'ADMIN_ADJUSTMENT',
          sparks: -Math.round(clientRefundCfa / 500),
          cfaAmount: -clientRefundCfa,
          reference: `DISP-REV-${Date.now().toString().slice(-5)}`,
          provider: 'INTERNAL',
          status: 'COMPLETED',
          note: `Admin dispute split clawback for "${esc.title}"`,
          createdAt: now
        });
        this.addTransaction({
          id: `tx_disp_c_${Date.now()}`,
          walletId: client?.walletId || 'WLT-CLIENT',
          userId: esc.clientId,
          transactionType: 'REFUND',
          sparks: Math.round(clientRefundCfa / 500),
          cfaAmount: clientRefundCfa,
          reference: `DISP-REF-${Date.now().toString().slice(-5)}`,
          provider: 'INTERNAL',
          status: 'COMPLETED',
          note: `Admin dispute refund (${100 - workerPercent}%) for "${esc.title}"`,
          createdAt: now
        });
      }
    } else {
      if (workerShareCfa > 0) {
        this.addTransaction({
          id: `tx_disp_w_${Date.now()}`,
          walletId: esc.workerWalletId,
          userId: esc.workerId,
          transactionType: 'ESCROW_RELEASE',
          sparks: Math.round(workerShareCfa / 500),
          cfaAmount: workerShareCfa,
          reference: `DISP-PAY-${Date.now().toString().slice(-5)}`,
          provider: 'INTERNAL',
          status: 'COMPLETED',
          note: `Admin dispute settlement (${workerPercent}%) for "${esc.title}"`,
          createdAt: now
        });
      }
      if (clientRefundCfa > 0) {
        this.addTransaction({
          id: `tx_disp_c_${Date.now()}`,
          walletId: client?.walletId || 'WLT-CLIENT',
          userId: esc.clientId,
          transactionType: 'REFUND',
          sparks: Math.round(clientRefundCfa / 500),
          cfaAmount: clientRefundCfa,
          reference: `DISP-REF-${Date.now().toString().slice(-5)}`,
          provider: 'INTERNAL',
          status: 'COMPLETED',
          note: `Admin dispute refund (${100 - workerPercent}%) for "${esc.title}"`,
          createdAt: now
        });
      }
    }

    esc.lockedCfa = 0;
    esc.lockedSparks = 0;
    esc.releasedCfa = (esc.releasedCfa ?? (esc.releasedSparks || 0) * 500) + workerShareCfa;
    esc.releasedSparks = Math.round(esc.releasedCfa / 500);
    esc.status = 'completed';
    esc.resolutionNotes = notes || `Admin split: ${workerPercent}% to worker, ${100 - workerPercent}% to client.`;
    esc.updatedAt = now;
    escrows[idx] = esc;
    this.setEscrows(escrows);

    this.addAuditLog({
      id: `log_esc_disp_${Date.now()}`,
      adminId: 'admin',
      adminName,
      action: 'RESOLVE_ESCROW_DISPUTE',
      targetType: 'escrow',
      targetId: contractId,
      reason: esc.resolutionNotes,
      createdAt: now
    });

    [esc.clientId, esc.workerId].forEach(uid => {
      this.addNotification({
        id: `notif_disp_${Date.now()}_${uid}`,
        userId: uid,
        title: '⚖️ Escrow Dispute Resolved',
        message: `Admin settled "${esc.title}": ${workerShareCfa.toLocaleString()} CFA to worker, ${clientRefundCfa.toLocaleString()} CFA refunded to client.`,
        type: 'escrow_update',
        relatedId: esc.id,
        read: false,
        createdAt: now
      });
    });

    return { success: true, message: 'Escrow dispute resolved and funds settled!' };
  }

  // ======================== 5. SAVINGS & JOINT SAVINGS ========================
  getSavingsVaults(): SavingsVault[] {
    return this.getItem<SavingsVault[]>(STORAGE_KEYS.SAVINGS, []);
  }

  setSavingsVaults(vaults: SavingsVault[]): void {
    const before = this.getSavingsVaults();
    this.setItem(STORAGE_KEYS.SAVINGS, vaults);
    this.syncCollectionDiff('savings_vaults', before, vaults, 'userId');
  }

  getJointSavingsVaults(): JointSavingsVault[] {
    return this.getItem<JointSavingsVault[]>(STORAGE_KEYS.JOINT_SAVINGS, []);
  }

  setJointSavingsVaults(vaults: JointSavingsVault[]): void {
    const before = this.getJointSavingsVaults();
    this.setItem(STORAGE_KEYS.JOINT_SAVINGS, vaults);
    this.syncCollectionDiff('joint_savings_vaults', before, vaults, 'creatorId', (item, me) =>
      item.creatorId === me || item.partnerId === me || (Array.isArray(item.memberIds) && item.memberIds.includes(me))
    );
  }

  depositToSavingsCfa(user: UserProfile, vaultId: string, cfaAmount: number, isJoint = false): { success: boolean; message: string } {
    const amt = Math.round(cfaAmount);
    if (amt < 100) return { success: false, message: 'Minimum deposit is 100 CFA.' };
    if (this.calculateAvailableBalanceCfa(user.id) < amt) return { success: false, message: 'Insufficient available balance.' };
    const now = new Date().toISOString();

    if (!isJoint) {
      const list = this.getSavingsVaults();
      const idx = list.findIndex(v => v.id === vaultId);
      if (idx < 0) return { success: false, message: 'Vault not found.' };
      const currCfa = list[idx].currentCfa ?? (list[idx].currentSparks || 0) * 500;
      list[idx].currentCfa = currCfa + amt;
      list[idx].currentSparks = Math.round(list[idx].currentCfa / 500);
      this.setSavingsVaults(list);
    } else {
      const list = this.getJointSavingsVaults();
      const idx = list.findIndex(v => v.id === vaultId);
      if (idx < 0) return { success: false, message: 'Joint vault not found.' };
      const v = list[idx];
      const map = { ...(v.contributionsByUserCfa || {
        [v.creatorId]: (v.creatorContributedSparks || 0) * 500,
        [v.partnerId]: (v.partnerContributedSparks || 0) * 500
      }) };
      map[user.id] = (map[user.id] || 0) + amt;
      v.contributionsByUserCfa = map;
      v.creatorContributedSparks = Math.round((map[v.creatorId] || 0) / 500);
      v.partnerContributedSparks = Math.round((map[v.partnerId] || 0) / 500);
      const jTx: JointSavingsTransaction = {
        id: `js_tx_${Date.now()}`,
        vaultId: v.id,
        userId: user.id,
        userName: user.displayName,
        type: 'deposit',
        cfaAmount: amt,
        createdAt: now
      };
      v.transactions = [jTx, ...(v.transactions || [])];
      // Reset withdrawal approvals when new deposit happens so everyone re-approves
      v.withdrawalApprovals = {};
      list[idx] = v;
      this.setJointSavingsVaults(list);
    }

    this.addTransaction({
      id: `tx_sav_dep_${Date.now()}`,
      walletId: user.walletId,
      userId: user.id,
      transactionType: 'SAVINGS_DEPOSIT',
      sparks: Math.round(amt / 500),
      cfaAmount: amt,
      reference: `SAV-${Date.now().toString().slice(-6)}`,
      provider: 'INTERNAL',
      status: 'COMPLETED',
      note: `${isJoint ? 'Joint ' : ''}Savings Vault Deposit (${amt.toLocaleString()} CFA)`,
      createdAt: now
    });

    return { success: true, message: `Saved ${amt.toLocaleString()} CFA into vault!` };
  }

  depositToSavings(user: UserProfile, vaultId: string, sparks: number, isJoint = false): { success: boolean; message: string } {
    return this.depositToSavingsCfa(user, vaultId, sparks * 500, isJoint);
  }

  withdrawPersonalSavings(user: UserProfile, vaultId: string): { success: boolean; message: string } {
    const list = this.getSavingsVaults();
    const idx = list.findIndex(v => v.id === vaultId && v.userId === user.id);
    if (idx < 0) return { success: false, message: 'Vault not found.' };
    const amtCfa = list[idx].currentCfa ?? (list[idx].currentSparks || 0) * 500;
    if (amtCfa <= 0) return { success: false, message: 'Nothing to withdraw.' };

    list[idx].currentCfa = 0;
    list[idx].currentSparks = 0;
    list[idx].status = 'withdrawn';
    this.setSavingsVaults(list);

    this.addTransaction({
      id: `tx_sav_wth_${Date.now()}`,
      walletId: user.walletId,
      userId: user.id,
      transactionType: 'SAVINGS_WITHDRAWAL',
      sparks: Math.round(amtCfa / 500),
      cfaAmount: amtCfa,
      reference: `SAV-OUT-${Date.now().toString().slice(-5)}`,
      provider: 'INTERNAL',
      status: 'COMPLETED',
      note: `Withdrew ${amtCfa.toLocaleString()} CFA from "${list[idx].title}"`,
      createdAt: new Date().toISOString()
    });
    return { success: true, message: `${amtCfa.toLocaleString()} CFA returned to your wallet!` };
  }

  approveJointSavingsWithdrawal(user: UserProfile, vaultId: string): { success: boolean; message: string } {
    const list = this.getJointSavingsVaults();
    const idx = list.findIndex(v => v.id === vaultId);
    if (idx < 0) return { success: false, message: 'Joint savings vault not found.' };
    const v = list[idx];
    const members = v.memberIds && v.memberIds.length >= 2 ? v.memberIds : [v.creatorId, v.partnerId];
    v.withdrawalApprovals = { ...v.withdrawalApprovals, [user.id]: true };

    const allApproved = members.every(mid => Boolean(v.withdrawalApprovals[mid]));
    if (allApproved) {
      const map = v.contributionsByUserCfa || {
        [v.creatorId]: (v.creatorContributedSparks || 0) * 500,
        [v.partnerId]: (v.partnerContributedSparks || 0) * 500
      };
      const totalCfa = members.reduce((sum, mid) => sum + (map[mid] || 0), 0);
      const perPerson = Math.floor(totalCfa / members.length);
      let rem = totalCfa - perPerson * members.length;

      const users = this.getUsers();
      const now = new Date().toISOString();
      const newJTx: JointSavingsTransaction[] = [];

      members.forEach(mid => {
        const u = users.find(usr => usr.id === mid);
        const share = perPerson + (rem > 0 ? 1 : 0);
        if (rem > 0) rem -= 1;
        if (u && share > 0) {
          this.addTransaction({
            id: `tx_jsav_${Date.now()}_${mid.slice(-4)}`,
            walletId: u.walletId,
            userId: u.id,
            transactionType: 'SAVINGS_WITHDRAWAL',
            sparks: Math.round(share / 500),
            cfaAmount: share,
            reference: `JSAV-${Date.now().toString().slice(-5)}`,
            provider: 'INTERNAL',
            status: 'COMPLETED',
            note: `Joint Savings Equal Payout ("${v.title}")`,
            createdAt: now
          });
          newJTx.push({
            id: `js_wth_${Date.now()}_${mid.slice(-4)}`,
            vaultId: v.id,
            userId: u.id,
            userName: u.displayName,
            type: 'withdrawal',
            cfaAmount: share,
            createdAt: now
          });
        }
        map[mid] = 0;
      });

      v.contributionsByUserCfa = map;
      v.creatorContributedSparks = 0;
      v.partnerContributedSparks = 0;
      v.transactions = [...newJTx, ...(v.transactions || [])];
      v.status = 'withdrawn';
      list[idx] = v;
      this.setJointSavingsVaults(list);
      return { success: true, message: 'All members approved! Equal split paid out to all wallets.' };
    }

    list[idx] = v;
    this.setJointSavingsVaults(list);
    return { success: true, message: 'Approval recorded. Waiting for partner agreement before withdrawal.' };
  }

  getJointVaultTotalCfa(vault: JointSavingsVault): number {
    const map = vault.contributionsByUserCfa || {
      [vault.creatorId]: (vault.creatorContributedSparks || 0) * 500,
      [vault.partnerId]: (vault.partnerContributedSparks || 0) * 500
    };
    const members = vault.memberIds && vault.memberIds.length >= 2 ? vault.memberIds : [vault.creatorId, vault.partnerId];
    const uniqueIds = Array.from(new Set(members));
    return uniqueIds.reduce((sum, id) => sum + Math.max(0, map[id] || 0), 0);
  }

  getMemberWithdrawnTodayCfa(vault: JointSavingsVault, userId: string): number {
    const today = new Date();
    const y = today.getFullYear();
    const m = today.getMonth();
    const d = today.getDate();
    return (vault.transactions || [])
      .filter((t) => {
        if (t.type !== 'withdrawal' || t.userId !== userId) return false;
        const dt = new Date(t.createdAt);
        return dt.getFullYear() === y && dt.getMonth() === m && dt.getDate() === d;
      })
      .reduce((sum, t) => sum + Math.max(0, t.cfaAmount || 0), 0);
  }

  getMemberRemainingDailyAllowanceCfa(vault: JointSavingsVault, userId: string): number {
    const totalBalance = this.getJointVaultTotalCfa(vault);
    if (userId === vault.creatorId) return totalBalance;
    const pct = Math.max(0, Math.min(100, vault.memberDailyPercentLimits?.[userId] ?? 0));
    if (pct <= 0) return 0;
    const withdrawnToday = this.getMemberWithdrawnTodayCfa(vault, userId);
    const dailyCapPool = totalBalance + withdrawnToday;
    const maxToday = Math.floor((dailyCapPool * pct) / 100);
    return Math.max(0, Math.min(totalBalance, maxToday - withdrawnToday));
  }

  addMemberToJointVault(
    creatorId: string,
    vaultId: string,
    newMemberId: string,
    dailyPercentLimit = 5
  ): { success: boolean; message: string } {
    const list = this.getJointSavingsVaults();
    const idx = list.findIndex((v) => v.id === vaultId);
    if (idx < 0) return { success: false, message: 'Joint savings vault not found.' };
    const v = list[idx];
    if (v.creatorId !== creatorId) {
      return { success: false, message: 'Only the contract creator can add members.' };
    }
    const members = Array.from(
      new Set(v.memberIds && v.memberIds.length >= 2 ? v.memberIds : [v.creatorId, v.partnerId])
    );
    if (!members.includes(newMemberId)) {
      members.push(newMemberId);
    }
    const cleanPct = Math.max(0, Math.min(100, Number(dailyPercentLimit) || 0));
    v.memberIds = members;
    v.memberDailyPercentLimits = {
      ...(v.memberDailyPercentLimits || {}),
      [newMemberId]: cleanPct
    };
    v.contributionsByUserCfa = {
      ...(v.contributionsByUserCfa || {}),
      [newMemberId]: v.contributionsByUserCfa?.[newMemberId] || 0
    };
    list[idx] = v;
    this.setJointSavingsVaults(list);

    this.addNotification({
      id: `notif_jsav_add_${Date.now()}`,
      userId: newMemberId,
      title: '🤝 Added to Joint Savings Contract',
      message: `${v.creatorName} added you to "${v.title}" (${cleanPct}% daily withdrawal limit).`,
      type: 'wallet_update',
      relatedId: v.id,
      read: false,
      createdAt: new Date().toISOString()
    });
    return { success: true, message: 'Member added to joint savings contract.' };
  }

  updateControlledJointVaultSettings(
    creatorId: string,
    vaultId: string,
    updates: {
      title?: string;
      targetCfa?: number;
      targetDate?: string;
      contractMode?: 'all_agree' | 'controlled_percentage';
      memberDailyPercentLimits?: Record<string, number>;
    }
  ): { success: boolean; message: string } {
    const list = this.getJointSavingsVaults();
    const idx = list.findIndex((v) => v.id === vaultId);
    if (idx < 0) return { success: false, message: 'Joint savings vault not found.' };
    const v = list[idx];
    if (v.creatorId !== creatorId) {
      return { success: false, message: 'Only the contract creator can modify settings or limits.' };
    }
    if (updates.title && updates.title.trim()) v.title = updates.title.trim();
    if (updates.targetCfa && updates.targetCfa >= 500) {
      v.targetCfa = Math.round(updates.targetCfa);
      v.targetSparks = Math.round(updates.targetCfa / 500);
    }
    if (updates.targetDate) v.targetDate = updates.targetDate;
    if (updates.contractMode) v.contractMode = updates.contractMode;
    if (updates.memberDailyPercentLimits) {
      const cleaned: Record<string, number> = {};
      for (const [uid, pct] of Object.entries(updates.memberDailyPercentLimits)) {
        cleaned[uid] = Math.max(0, Math.min(100, Number(pct) || 0));
      }
      v.memberDailyPercentLimits = { ...(v.memberDailyPercentLimits || {}), ...cleaned };
    }
    list[idx] = v;
    this.setJointSavingsVaults(list);
    return { success: true, message: 'Contract settings updated!' };
  }

  withdrawControlledJointSavings(
    user: UserProfile,
    vaultId: string,
    cfaAmount: number,
    reason: string
  ): { success: boolean; message: string } {
    const list = this.getJointSavingsVaults();
    const idx = list.findIndex((v) => v.id === vaultId);
    if (idx < 0) return { success: false, message: 'Joint savings vault not found.' };
    const v = list[idx];

    const amt = Math.round(cfaAmount);
    if (!amt || amt <= 0) {
      return { success: false, message: 'Enter a valid withdrawal amount.' };
    }
    const cleanReason = reason.trim();
    if (!cleanReason) {
      return { success: false, message: 'Please state a mandatory reason for this withdrawal.' };
    }

    const totalBalance = this.getJointVaultTotalCfa(v);
    if (totalBalance <= 0) {
      return { success: false, message: 'Joint vault balance is currently 0.' };
    }
    if (amt > totalBalance) {
      return {
        success: false,
        message: `Requested amount exceeds joint vault balance (${totalBalance.toLocaleString()} CFA).`
      };
    }

    const isCreator = user.id === v.creatorId;
    if (!isCreator) {
      const remainingDaily = this.getMemberRemainingDailyAllowanceCfa(v, user.id);
      const pct = v.memberDailyPercentLimits?.[user.id] ?? 0;
      if (pct <= 0) {
        return { success: false, message: 'Your daily withdrawal limit is currently 0%.' };
      }
      if (amt > remainingDaily) {
        return {
          success: false,
          message: `Daily limit (${pct}%): you can withdraw up to ${remainingDaily.toLocaleString()} CFA today.`
        };
      }
    }

    const map = {
      ...(v.contributionsByUserCfa || {
        [v.creatorId]: (v.creatorContributedSparks || 0) * 500,
        [v.partnerId]: (v.partnerContributedSparks || 0) * 500
      })
    };
    const keys = Object.keys(map).filter((k) => (map[k] || 0) > 0);
    let remainingToDeduct = amt;
    keys.forEach((k, i) => {
      if (remainingToDeduct <= 0) return;
      if (i === keys.length - 1) {
        const take = Math.min(map[k] || 0, remainingToDeduct);
        map[k] = Math.max(0, (map[k] || 0) - take);
        remainingToDeduct -= take;
      } else {
        const share = Math.min(map[k] || 0, Math.round(((map[k] || 0) / totalBalance) * amt));
        map[k] = Math.max(0, (map[k] || 0) - share);
        remainingToDeduct -= share;
      }
    });
    if (remainingToDeduct > 0) {
      for (const k of keys) {
        if (remainingToDeduct <= 0) break;
        const avail = map[k] || 0;
        const take = Math.min(avail, remainingToDeduct);
        map[k] = avail - take;
        remainingToDeduct -= take;
      }
    }

    const now = new Date().toISOString();
    v.contributionsByUserCfa = map;
    v.creatorContributedSparks = Math.round((map[v.creatorId] || 0) / 500);
    v.partnerContributedSparks = Math.round((map[v.partnerId] || 0) / 500);
    const jTx: JointSavingsTransaction = {
      id: `js_wth_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      vaultId: v.id,
      userId: user.id,
      userName: user.fullName || user.displayName,
      type: 'withdrawal',
      cfaAmount: amt,
      reason: cleanReason,
      createdAt: now
    };
    v.transactions = [jTx, ...(v.transactions || [])];
    list[idx] = v;
    this.setJointSavingsVaults(list);

    this.addTransaction({
      id: `tx_jsav_ctrl_${Date.now()}`,
      walletId: user.walletId,
      userId: user.id,
      transactionType: 'SAVINGS_WITHDRAWAL',
      sparks: Math.round(amt / 500),
      cfaAmount: amt,
      reference: `JSAV-C-${Date.now().toString().slice(-5)}`,
      provider: 'INTERNAL',
      status: 'COMPLETED',
      note: `Joint Savings ("${v.title}"): ${cleanReason}`,
      createdAt: now
    });

    if (!isCreator) {
      this.addNotification({
        id: `notif_jsav_ctrl_${Date.now()}`,
        userId: v.creatorId,
        title: `💸 Joint Savings Withdrawal (${v.title})`,
        message: `${user.fullName || user.displayName} withdrew ${amt.toLocaleString()} CFA. Reason: "${cleanReason}"`,
        type: 'wallet_update',
        relatedId: v.id,
        read: false,
        createdAt: now
      });
    }

    return {
      success: true,
      message: `${amt.toLocaleString()} CFA withdrawn to your wallet (${cleanReason}).`
    };
  }

  // ======================== 5B. SCHEDULED ALLOWANCE GIFTS ========================
  getAllowanceGifts(): ScheduledAllowanceGift[] {
    return this.getItem<ScheduledAllowanceGift[]>(STORAGE_KEYS.SCHEDULED_ALLOWANCES, []);
  }

  setAllowanceGifts(list: ScheduledAllowanceGift[]): void {
    const before = this.getAllowanceGifts();
    this.setItem(STORAGE_KEYS.SCHEDULED_ALLOWANCES, list);
    this.syncCollectionDiff('scheduled_allowances', before, list, 'gifterId', (item, me) =>
      item.gifterId === me || item.recipientId === me
    );
  }

  computeAllowanceStatus(gift: ScheduledAllowanceGift): {
    remainingPoolCfa: number;
    periodsElapsed: number;
    entitledTotalCfa: number;
    withdrawableNowCfa: number;
    nextDueAt: string | null;
  } {
    const remainingPoolCfa = Math.max(0, gift.totalCfa - gift.withdrawnCfa - gift.reclaimedCfa);
    if (gift.status !== 'active' || remainingPoolCfa <= 0) {
      return {
        remainingPoolCfa,
        periodsElapsed: 0,
        entitledTotalCfa: gift.withdrawnCfa,
        withdrawableNowCfa: 0,
        nextDueAt: null
      };
    }

    const createdMs = new Date(gift.createdAt).getTime();
    const nowMs = Date.now();

    if (gift.scheduleType === 'target_date') {
      const targetMs = gift.releaseDate ? new Date(`${gift.releaseDate}T00:00:00`).getTime() : createdMs;
      const isDue = nowMs >= targetMs;
      return {
        remainingPoolCfa,
        periodsElapsed: isDue ? 1 : 0,
        entitledTotalCfa: isDue ? gift.totalCfa - gift.reclaimedCfa : gift.withdrawnCfa,
        withdrawableNowCfa: isDue ? remainingPoolCfa : 0,
        nextDueAt: isDue ? null : (gift.releaseDate || null)
      };
    }

    const periodMs = gift.scheduleType === 'hourly' ? 3600 * 1000 : 24 * 3600 * 1000;
    const periodsElapsed = Math.max(1, Math.floor((nowMs - createdMs) / periodMs) + 1);
    const capCfa = gift.totalCfa - gift.reclaimedCfa;
    const entitledTotalCfa = Math.min(capCfa, periodsElapsed * Math.max(1, gift.allowancePerPeriodCfa));
    const withdrawableNowCfa = Math.min(remainingPoolCfa, Math.max(0, entitledTotalCfa - gift.withdrawnCfa));
    const nextPeriodMs = createdMs + periodsElapsed * periodMs;

    return {
      remainingPoolCfa,
      periodsElapsed,
      entitledTotalCfa,
      withdrawableNowCfa,
      nextDueAt: entitledTotalCfa < capCfa ? new Date(nextPeriodMs).toISOString() : null
    };
  }

  checkAndNotifyDueAllowances(userId: string): void {
    const list = this.getAllowanceGifts();
    let changed = false;
    const now = new Date().toISOString();

    const updated = list.map(g => {
      if (g.recipientId !== userId || g.status !== 'active' || g.notificationsMutedByRecipient) return g;
      const info = this.computeAllowanceStatus(g);
      if (info.withdrawableNowCfa > 0 && info.periodsElapsed > (g.lastDueNotifiedPeriod || 0)) {
        changed = true;
        this.addNotification({
          id: `notif_alw_due_${g.id}_${info.periodsElapsed}`,
          userId: g.recipientId,
          title: '🎁 Allowance Ready to Withdraw!',
          message: `${g.gifterName}'s allowance has ${info.withdrawableNowCfa.toLocaleString()} CFA ready for you to withdraw.`,
          type: 'allowance_due',
          relatedId: g.id,
          read: false,
          createdAt: now
        });
        return { ...g, lastDueNotifiedPeriod: info.periodsElapsed };
      }
      return g;
    });

    if (changed) this.setAllowanceGifts(updated);
  }

  createAllowanceGift(params: {
    gifter: UserProfile;
    recipient: UserProfile;
    totalCfa: number;
    scheduleType: AllowanceScheduleType;
    allowancePerPeriodCfa: number;
    releaseDate?: string;
    note?: string;
  }): { success: boolean; message: string; gift?: ScheduledAllowanceGift } {
    if (params.gifter.id === params.recipient.id) {
      return { success: false, message: 'You cannot send an allowance to yourself.' };
    }
    const total = Math.round(params.totalCfa);
    if (total < 500) {
      return { success: false, message: 'Minimum total gift amount is 500 CFA.' };
    }
    if (this.calculateAvailableBalanceCfa(params.gifter.id) < total) {
      return { success: false, message: 'Insufficient available balance in your wallet.' };
    }
    if (params.scheduleType !== 'target_date' && params.allowancePerPeriodCfa <= 0) {
      return { success: false, message: 'Set a valid withdrawal limit per period.' };
    }
    if (params.scheduleType === 'target_date' && !params.releaseDate) {
      return { success: false, message: 'Please pick a release date.' };
    }

    const now = new Date().toISOString();
    const gift: ScheduledAllowanceGift = {
      id: `alw_${Date.now()}`,
      gifterId: params.gifter.id,
      gifterName: params.gifter.displayName,
      recipientId: params.recipient.id,
      recipientName: params.recipient.displayName,
      recipientWalletId: params.recipient.walletId,
      totalCfa: total,
      withdrawnCfa: 0,
      reclaimedCfa: 0,
      scheduleType: params.scheduleType,
      allowancePerPeriodCfa: params.scheduleType === 'target_date' ? total : Math.round(params.allowancePerPeriodCfa),
      releaseDate: params.releaseDate,
      status: 'active',
      notificationsMutedByRecipient: false,
      lastDueNotifiedPeriod: 1,
      overLimitRequests: [],
      note: params.note?.trim() || undefined,
      createdAt: now,
      updatedAt: now
    };

    const all = this.getAllowanceGifts();
    this.setAllowanceGifts([gift, ...all]);

    // Hold funds from gifter wallet
    this.addTransaction({
      id: `tx_alw_hold_${Date.now()}`,
      walletId: params.gifter.walletId,
      userId: params.gifter.id,
      transactionType: 'ESCROW_HOLD',
      sparks: Math.round(total / 500),
      cfaAmount: total,
      receiverId: params.recipient.id,
      receiverWalletId: params.recipient.walletId,
      reference: `ALW-${Date.now().toString().slice(-6)}`,
      provider: 'INTERNAL',
      status: 'COMPLETED',
      note: `Scheduled Allowance to ${params.recipient.displayName} (${params.scheduleType})`,
      createdAt: now
    });

    this.addNotification({
      id: `notif_alw_new_${Date.now()}`,
      userId: params.recipient.id,
      title: '🎁 Scheduled Allowance Gift Received!',
      message: `${params.gifter.displayName} set up a ${total.toLocaleString()} CFA allowance for you (${
        params.scheduleType === 'hourly'
          ? `${gift.allowancePerPeriodCfa.toLocaleString()} CFA/hr`
          : params.scheduleType === 'daily'
          ? `${gift.allowancePerPeriodCfa.toLocaleString()} CFA/day`
          : `Full on ${params.releaseDate}`
      }).`,
      type: 'allowance_due',
      relatedId: gift.id,
      read: false,
      createdAt: now
    });

    return { success: true, message: `Scheduled ${total.toLocaleString()} CFA allowance sent to ${params.recipient.displayName}!`, gift };
  }

  withdrawAllowance(giftId: string, recipient: UserProfile, amountCfa?: number): { success: boolean; message: string } {
    const list = this.getAllowanceGifts();
    const idx = list.findIndex(g => g.id === giftId && g.recipientId === recipient.id);
    if (idx < 0) return { success: false, message: 'Allowance not found.' };
    const gift = list[idx];
    if (gift.status !== 'active') return { success: false, message: `Allowance is currently ${gift.status}.` };

    const info = this.computeAllowanceStatus(gift);
    if (info.withdrawableNowCfa <= 0) {
      return { success: false, message: 'No due allowance available to withdraw right now.' };
    }

    const take = amountCfa && amountCfa > 0 ? Math.min(info.withdrawableNowCfa, Math.round(amountCfa)) : info.withdrawableNowCfa;
    const now = new Date().toISOString();
    gift.withdrawnCfa += take;
    const left = Math.max(0, gift.totalCfa - gift.withdrawnCfa - gift.reclaimedCfa);
    if (left === 0) gift.status = 'completed';
    gift.updatedAt = now;
    list[idx] = gift;
    this.setAllowanceGifts(list);

    this.addTransaction({
      id: `tx_alw_rel_${Date.now()}`,
      walletId: recipient.walletId,
      userId: recipient.id,
      transactionType: 'ESCROW_RELEASE',
      sparks: Math.round(take / 500),
      cfaAmount: take,
      senderId: gift.gifterId,
      reference: `ALW-WTH-${Date.now().toString().slice(-5)}`,
      provider: 'INTERNAL',
      status: 'COMPLETED',
      note: `Allowance withdrawal from ${gift.gifterName}`,
      createdAt: now
    });

    return { success: true, message: `Withdrew ${take.toLocaleString()} CFA to your main wallet!` };
  }

  requestOverLimitAllowance(giftId: string, recipient: UserProfile, requestedCfa: number, reason?: string): { success: boolean; message: string } {
    const list = this.getAllowanceGifts();
    const idx = list.findIndex(g => g.id === giftId && g.recipientId === recipient.id);
    if (idx < 0) return { success: false, message: 'Allowance not found.' };
    const gift = list[idx];
    const remainingPool = Math.max(0, gift.totalCfa - gift.withdrawnCfa - gift.reclaimedCfa);
    const reqAmt = Math.min(remainingPool, Math.round(requestedCfa));
    if (reqAmt <= 0) return { success: false, message: 'Enter a valid amount.' };

    const now = new Date().toISOString();
    const req: AllowanceOverLimitRequest = {
      id: `alw_req_${Date.now()}`,
      requestedCfa: reqAmt,
      reason: reason?.trim() || undefined,
      status: 'pending',
      createdAt: now
    };
    gift.overLimitRequests = [req, ...(gift.overLimitRequests || [])];
    gift.updatedAt = now;
    list[idx] = gift;
    this.setAllowanceGifts(list);

    this.addNotification({
      id: `notif_alw_req_${Date.now()}`,
      userId: gift.gifterId,
      title: '🔔 Extra Withdrawal Approval Needed',
      message: `${recipient.displayName} requested ${reqAmt.toLocaleString()} CFA from their allowance (${reason || 'Extra funds needed'}).`,
      type: 'allowance_request',
      relatedId: gift.id,
      read: false,
      createdAt: now
    });

    return { success: true, message: `Sent request for ${reqAmt.toLocaleString()} CFA to ${gift.gifterName}.` };
  }

  resolveOverLimitRequest(
    giftId: string,
    requestId: string,
    gifter: UserProfile,
    decision: 'full' | 'partial' | 'reject',
    partialCfa?: number
  ): { success: boolean; message: string } {
    const list = this.getAllowanceGifts();
    const idx = list.findIndex(g => g.id === giftId && g.gifterId === gifter.id);
    if (idx < 0) return { success: false, message: 'Allowance not found.' };
    const gift = list[idx];
    const reqIdx = gift.overLimitRequests.findIndex(r => r.id === requestId && r.status === 'pending');
    if (reqIdx < 0) return { success: false, message: 'Pending request not found.' };

    const req = gift.overLimitRequests[reqIdx];
    const now = new Date().toISOString();
    const remainingPool = Math.max(0, gift.totalCfa - gift.withdrawnCfa - gift.reclaimedCfa);

    if (decision === 'reject') {
      req.status = 'rejected';
      req.approvedCfa = 0;
      req.resolvedAt = now;
      gift.overLimitRequests[reqIdx] = req;
      gift.updatedAt = now;
      list[idx] = gift;
      this.setAllowanceGifts(list);
      this.addNotification({
        id: `notif_alw_rej_${Date.now()}`,
        userId: gift.recipientId,
        title: 'Extra Allowance Request Declined',
        message: `${gifter.displayName} declined your request for ${req.requestedCfa.toLocaleString()} CFA.`,
        type: 'allowance_due',
        relatedId: gift.id,
        read: false,
        createdAt: now
      });
      return { success: true, message: 'Request declined.' };
    }

    const desired = decision === 'full' ? req.requestedCfa : Math.round(partialCfa || 0);
    const payout = Math.min(remainingPool, Math.max(0, desired));
    if (payout <= 0) return { success: false, message: 'Enter a valid partial approval amount.' };

    req.status = decision === 'full' ? 'approved_full' : 'approved_partial';
    req.approvedCfa = payout;
    req.resolvedAt = now;
    gift.overLimitRequests[reqIdx] = req;
    gift.withdrawnCfa += payout;
    if (gift.totalCfa - gift.withdrawnCfa - gift.reclaimedCfa <= 0) {
      gift.status = 'completed';
    }
    gift.updatedAt = now;
    list[idx] = gift;
    this.setAllowanceGifts(list);

    this.addTransaction({
      id: `tx_alw_ovl_${Date.now()}`,
      walletId: gift.recipientWalletId,
      userId: gift.recipientId,
      transactionType: 'ESCROW_RELEASE',
      sparks: Math.round(payout / 500),
      cfaAmount: payout,
      senderId: gifter.id,
      reference: `ALW-OVR-${Date.now().toString().slice(-5)}`,
      provider: 'INTERNAL',
      status: 'COMPLETED',
      note: `Approved extra allowance from ${gifter.displayName}`,
      createdAt: now
    });

    this.addNotification({
      id: `notif_alw_ok_${Date.now()}`,
      userId: gift.recipientId,
      title: '✅ Extra Allowance Approved!',
      message: `${gifter.displayName} approved ${payout.toLocaleString()} CFA and sent it to your wallet.`,
      type: 'allowance_due',
      relatedId: gift.id,
      read: false,
      createdAt: now
    });

    return { success: true, message: `Approved and released ${payout.toLocaleString()} CFA to ${gift.recipientName}!` };
  }

  toggleAllowancePause(giftId: string, gifterId: string): { success: boolean; status?: string } {
    const list = this.getAllowanceGifts();
    const idx = list.findIndex(g => g.id === giftId && g.gifterId === gifterId);
    if (idx < 0) return { success: false };
    const gift = list[idx];
    if (gift.status === 'completed' || gift.status === 'reclaimed') return { success: false };
    gift.status = gift.status === 'paused' ? 'active' : 'paused';
    gift.updatedAt = new Date().toISOString();
    list[idx] = gift;
    this.setAllowanceGifts(list);
    return { success: true, status: gift.status };
  }

  reclaimAllowanceRemaining(giftId: string, gifter: UserProfile): { success: boolean; message: string } {
    const list = this.getAllowanceGifts();
    const idx = list.findIndex(g => g.id === giftId && g.gifterId === gifter.id);
    if (idx < 0) return { success: false, message: 'Allowance not found.' };
    const gift = list[idx];
    const remaining = Math.max(0, gift.totalCfa - gift.withdrawnCfa - gift.reclaimedCfa);
    if (remaining <= 0) return { success: false, message: 'No remaining funds left to reclaim.' };

    const now = new Date().toISOString();
    gift.reclaimedCfa += remaining;
    gift.status = 'reclaimed';
    gift.updatedAt = now;
    list[idx] = gift;
    this.setAllowanceGifts(list);

    this.addTransaction({
      id: `tx_alw_rec_${Date.now()}`,
      walletId: gifter.walletId,
      userId: gifter.id,
      transactionType: 'REFUND',
      sparks: Math.round(remaining / 500),
      cfaAmount: remaining,
      reference: `ALW-REC-${Date.now().toString().slice(-5)}`,
      provider: 'INTERNAL',
      status: 'COMPLETED',
      note: `Reclaimed remaining ${remaining.toLocaleString()} CFA from ${gift.recipientName}'s allowance`,
      createdAt: now
    });

    this.addNotification({
      id: `notif_alw_rec_${Date.now()}`,
      userId: gift.recipientId,
      title: 'Allowance Reclaimed',
      message: `${gifter.displayName} reclaimed the remaining ${remaining.toLocaleString()} CFA from your scheduled allowance.`,
      type: 'allowance_due',
      relatedId: gift.id,
      read: false,
      createdAt: now
    });

    return { success: true, message: `Returned ${remaining.toLocaleString()} CFA back to your main wallet!` };
  }

  toggleAllowanceNotificationMute(giftId: string, recipientId: string): boolean {
    const list = this.getAllowanceGifts();
    const idx = list.findIndex(g => g.id === giftId && g.recipientId === recipientId);
    if (idx < 0) return false;
    const next = !list[idx].notificationsMutedByRecipient;
    list[idx].notificationsMutedByRecipient = next;
    list[idx].updatedAt = new Date().toISOString();
    this.setAllowanceGifts(list);
    return next;
  }

  // ======================== 6. KYC VERIFICATION ========================
  getKYCSubmissions(): KYCSubmission[] {
    return this.getItem<KYCSubmission[]>(STORAGE_KEYS.KYC_SUBMISSIONS, []);
  }

  submitKYC(sub: KYCSubmission): void {
    void sub;
    console.warn('KYC submissions must use the authenticated server API.');
  }

  reviewKYC(subId: string, approved: boolean, reviewerName: string, reason?: string): void {
    void subId;
    void approved;
    void reviewerName;
    void reason;
    console.warn('KYC review is disabled until server-side reviewer authorization is implemented.');
  }

  // ======================== 7. LIFESTYLE, MOMENTS & SOCIAL PAGES ========================
  getFollowedUserIds(userId: string): string[] {
    const map = this.getItem<Record<string, string[]>>(STORAGE_KEYS.USER_FOLLOWS, {});
    return Array.isArray(map[userId]) ? map[userId] : [];
  }

  private writeFollowedUserIds(userId: string, ids: string[]): void {
    const map = this.getItem<Record<string, string[]>>(STORAGE_KEYS.USER_FOLLOWS, {});
    map[userId] = Array.from(new Set(ids.filter(Boolean)));
    this.setItem(STORAGE_KEYS.USER_FOLLOWS, map);
  }

  // Follow/unfollow is server-synced: the server stores the pair and sends the
  // followed member an in-app row + Web Push. Optimistically local, reverted
  // when the server rejects the change.
  async setFollowUser(followerId: string, targetUserId: string, follow: boolean): Promise<boolean> {
    if (!followerId || !targetUserId || followerId === targetUserId) return false;
    const before = this.getFollowedUserIds(followerId);
    const exists = before.includes(targetUserId);
    if (exists === follow) return follow;
    this.writeFollowedUserIds(
      followerId,
      follow ? [...before, targetUserId] : before.filter((id) => id !== targetUserId)
    );
    if (typeof window === 'undefined' || followerId !== this.getCurrentUser()?.id) return follow;
    this.followsWriteInFlight += 1;
    try {
      const response = await fetch('/api/follows', {
        method: follow ? 'POST' : 'DELETE',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId: targetUserId })
      });
      if (!response.ok) {
        this.writeFollowedUserIds(followerId, before);
        return exists;
      }
      return follow;
    } catch {
      this.writeFollowedUserIds(followerId, before);
      return exists;
    } finally {
      this.followsWriteInFlight = Math.max(0, this.followsWriteInFlight - 1);
    }
  }

  toggleFollowUser(followerId: string, targetUserId: string): boolean {
    const exists = this.getFollowedUserIds(followerId).includes(targetUserId);
    void this.setFollowUser(followerId, targetUserId, !exists);
    return !exists;
  }

  async hydrateFollows(): Promise<void> {
    if (this.followsHydrationInFlight || typeof window === 'undefined') return;
    const me = this.getCurrentUser()?.id;
    if (!me) return;
    this.followsHydrationInFlight = true;
    try {
      const response = await fetch('/api/follows', { credentials: 'same-origin', cache: 'no-store' });
      if (!response.ok) return;
      const data = await response.json().catch(() => ({}));
      if (!Array.isArray(data?.following)) return;
      const serverIds: string[] = [];
      const seen = new Set<string>();
      for (const raw of data.following) {
        const id = String(raw || '').trim();
        if (!id || id === me || seen.has(id)) continue;
        seen.add(id);
        serverIds.push(id);
      }
      const localIds = this.getFollowedUserIds(me);
      // One-time upload of follows that only lived on this device before the
      // server list existed. Silent on purpose: these follows are old, so
      // re-sending them must never ping anyone — only a follow made right now
      // (from Discover, Lifestyle or a profile) notifies the followed member.
      if (!this.followsMigrationDone) {
        this.followsMigrationDone = true;
        for (const id of localIds) {
          if (seen.has(id)) continue;
          try {
            const res = await fetch('/api/follows', {
              method: 'POST',
              credentials: 'same-origin',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ userId: id, silent: true })
            });
            if (res.ok) {
              seen.add(id);
              serverIds.push(id);
            }
          } catch {
            // Offline: keep the local follow until the next hydration.
            seen.add(id);
            serverIds.push(id);
          }
        }
      }
      // The server is the source of truth after hydration, so an unfollow made
      // on another device sticks instead of being resurrected from local data.
      // Skip applying a list fetched while a local follow/unfollow is still in
      // flight — that older snapshot would momentarily undo the user's tap.
      if (this.followsWriteInFlight > 0) return;
      if (JSON.stringify(serverIds) !== JSON.stringify(localIds)) {
        this.writeFollowedUserIds(me, serverIds);
        window.dispatchEvent(new CustomEvent('judmispark_storage_hydrated'));
      }
    } catch {
      // Keep local follows when the server is unavailable.
    } finally {
      this.followsHydrationInFlight = false;
    }
  }

  getLifestylePosts(): LifestylePost[] {
    return this.getItem<LifestylePost[]>(STORAGE_KEYS.LIFESTYLE_POSTS, []);
  }

  setLifestylePosts(posts: LifestylePost[]): void {
    const before = this.getLifestylePosts();
    this.setItem(STORAGE_KEYS.LIFESTYLE_POSTS, posts);
    this.syncCollectionDiff('lifestyle_posts', before, posts, 'authorId');
  }

  addLifestyleComment(postId: string, comment: LifestylePostComment): LifestylePost[] {
    const posts = this.getLifestylePosts().map((p) =>
      p.id === postId
        ? { ...p, comments: [...(p.comments || []), comment] }
        : p
    );
    this.setLifestylePosts(posts);
    this.collectionInteract('lifestyle_posts', postId, 'comment', { comment });
    return posts;
  }

  deleteLifestyleComment(postId: string, commentId: string, requesterId: string): LifestylePost[] {
    const posts = this.getLifestylePosts().map((p) => {
      if (p.id !== postId) return p;
      return {
        ...p,
        comments: (p.comments || []).filter(
          (c) => !(c.id === commentId && c.authorId === requesterId)
        )
      };
    });
    this.setLifestylePosts(posts);
    this.collectionInteract('lifestyle_posts', postId, 'delete-comment', { commentId });
    return posts;
  }

  addLifestyleCommentReply(
    postId: string,
    commentId: string,
    reply: LifestyleCommentReply
  ): LifestylePost[] {
    const posts = this.getLifestylePosts().map((p) => {
      if (p.id !== postId) return p;
      return {
        ...p,
        comments: (p.comments || []).map((c) =>
          c.id === commentId
            ? { ...c, replies: [...(c.replies || []), reply] }
            : c
        )
      };
    });
    this.setLifestylePosts(posts);
    this.collectionInteract('lifestyle_posts', postId, 'reply', { commentId, reply });
    return posts;
  }

  deleteLifestyleCommentReply(
    postId: string,
    commentId: string,
    replyId: string,
    requesterId: string
  ): LifestylePost[] {
    const posts = this.getLifestylePosts().map((p) => {
      if (p.id !== postId) return p;
      return {
        ...p,
        comments: (p.comments || []).map((c) => {
          if (c.id !== commentId) return c;
          return {
            ...c,
            replies: (c.replies || []).filter(
              (r) => !(r.id === replyId && r.authorId === requesterId)
            )
          };
        })
      };
    });
    this.setLifestylePosts(posts);
    this.collectionInteract('lifestyle_posts', postId, 'delete-reply', { commentId, replyId });
    return posts;
  }

  incrementLifestyleShareCount(postId: string): LifestylePost[] {
    const posts = this.getLifestylePosts().map((p) =>
      p.id === postId ? { ...p, shareCount: (p.shareCount || 0) + 1 } : p
    );
    this.setLifestylePosts(posts);
    this.collectionInteract('lifestyle_posts', postId, 'share');
    return posts;
  }

  getLifestylePublicVisibilityPref(userId: string): boolean {
    const prefs = this.getItem<Record<string, boolean>>(STORAGE_KEYS.LIFESTYLE_VISIBILITY_PREFS, {});
    return Boolean(prefs[userId]);
  }

  setLifestylePublicVisibilityPref(userId: string, isPublic: boolean): void {
    const prefs = this.getItem<Record<string, boolean>>(STORAGE_KEYS.LIFESTYLE_VISIBILITY_PREFS, {});
    prefs[userId] = isPublic;
    this.setItem(STORAGE_KEYS.LIFESTYLE_VISIBILITY_PREFS, prefs);
  }

  getMoments(): MomentStory[] {
    const now = Date.now();
    const list = this.getItem<MomentStory[]>(STORAGE_KEYS.MOMENTS, []);
    return list.filter(m => new Date(m.expiresAt).getTime() > now);
  }

  setMoments(moments: MomentStory[]): void {
    const before = this.getItem<MomentStory[]>(STORAGE_KEYS.MOMENTS, []);
    this.setItem(STORAGE_KEYS.MOMENTS, moments);
    if (typeof window === 'undefined') return;
    const me = this.getCurrentUser()?.id;
    if (!me) return;
    const afterIds = new Set(moments.map((m) => m.id));
    for (const moment of moments) {
      if (moment.userId !== me || before.some((b) => b.id === moment.id)) continue;
      void fetch('/api/moments', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ moment })
      }).catch(() => undefined);
    }
    for (const moment of before) {
      if (moment.userId !== me || afterIds.has(moment.id)) continue;
      void fetch('/api/moments', {
        method: 'DELETE',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: moment.id })
      }).catch(() => undefined);
    }
  }

  momentInteract(momentId: string, interaction: 'view' | 'like' | 'unlike' | 'comment', comment?: { id: string; text: string; createdAt: string }): void {
    if (typeof window === 'undefined') return;
    void fetch('/api/moments', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'interact', momentId, interaction, comment })
    }).catch(() => undefined);
  }

  getSocialPages(): SocialPage[] {
    return this.getItem<SocialPage[]>(STORAGE_KEYS.SOCIAL_PAGES, []);
  }

  setSocialPages(pages: SocialPage[]): void {
    const before = this.getSocialPages();
    this.setItem(STORAGE_KEYS.SOCIAL_PAGES, pages);
    this.syncCollectionDiff('social_pages', before, pages, 'ownerId', (_item, me) => this.getCurrentUser()?.role === 'admin' && me === this.getCurrentUser()?.id);
  }

  setSocialPageStatus(
    pageId: string,
    status: 'active' | 'suspended' | 'banned',
    adminUser: UserProfile,
    reason?: string
  ): void {
    const pages = this.getSocialPages();
    const target = pages.find((p) => p.id === pageId);
    const now = new Date().toISOString();
    const updated = pages.map((p) =>
      p.id === pageId
        ? {
            ...p,
            status,
            suspensionReason: status === 'active' ? undefined : reason || p.suspensionReason,
            suspendedAt: status === 'active' ? undefined : p.suspendedAt || now
          }
        : p
    );
    this.setSocialPages(updated);
    this.addAuditLog({
      id: `log_pg_stat_${Date.now()}`,
      adminId: adminUser.id,
      adminName: adminUser.displayName,
      action: `SET_PAGE_${status.toUpperCase()}`,
      targetType: 'social_page',
      targetId: pageId,
      reason: reason || `Social page status set to ${status}`,
      createdAt: now
    });
    if (target) {
      this.addNotification({
        id: `notif_pg_stat_${Date.now()}`,
        userId: target.ownerId,
        title: status === 'active' ? '✅ Social Page Reinstated' : `⚠️ Social Page ${status.toUpperCase()}`,
        message:
          status === 'active'
            ? `Your Social Page "${target.name}" has been reinstated by Admin.`
            : `Your Social Page "${target.name}" status was updated to ${status}: ${reason || 'Admin action'}.`,
        type: 'admin_alert',
        relatedId: pageId,
        read: false,
        createdAt: now
      });
    }
  }

  getPageChatThreads(): PageChatThread[] {
    return this.getItem<PageChatThread[]>(STORAGE_KEYS.PAGE_CHATS, []);
  }

  setPageChatThreads(threads: PageChatThread[]): void {
    const before = this.getPageChatThreads();
    this.setItem(STORAGE_KEYS.PAGE_CHATS, threads);
    if (typeof window === 'undefined') return;
    const me = this.getCurrentUser()?.id;
    if (!me) return;
    for (const thread of threads) {
      if (before.some((t) => t.id === thread.id)) continue;
      if (thread.visitorId !== me && thread.ownerId !== me) continue;
      void fetch('/api/community/page-threads', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ thread })
      }).catch(() => undefined);
    }
  }

  getPageChatMessages(threadId: string): PageChatMessage[] {
    return this.getItem<PageChatMessage[]>(STORAGE_KEYS.PAGE_CHAT_MESSAGES, []).filter(m => m.threadId === threadId);
  }

  addPageChatMessage(msg: PageChatMessage): void {
    const all = this.getItem<PageChatMessage[]>(STORAGE_KEYS.PAGE_CHAT_MESSAGES, []);
    all.push(msg);
    this.setItem(STORAGE_KEYS.PAGE_CHAT_MESSAGES, all);
    const thread = this.getPageChatThreads().find((t) => t.id === msg.threadId);
    void this.syncCommunityChatMessage({
      kind: 'page',
      roomId: msg.threadId,
      id: msg.id,
      text: msg.text || '',
      replyTo: msg.replyTo,
      createdAt: msg.createdAt,
      thread
    });
  }

  deletePageChatMessage(messageId: string, senderId: string): boolean {
    const all = this.getItem<PageChatMessage[]>(STORAGE_KEYS.PAGE_CHAT_MESSAGES, []);
    const target = all.find(m => m.id === messageId);
    if (!target || target.senderId !== senderId) return false;
    const remaining = all.filter(m => m.id !== messageId);
    this.setItem(STORAGE_KEYS.PAGE_CHAT_MESSAGES, remaining);
    void this.postCommunityMessageDelete('page', target.threadId, messageId);
    const threadMsgs = remaining.filter(m => m.threadId === target.threadId);
    const latest = threadMsgs[threadMsgs.length - 1];
    const threads = this.getPageChatThreads().map(t =>
      t.id === target.threadId
        ? {
            ...t,
            lastMessageText: latest ? latest.text : 'Message deleted',
            lastMessageAt: latest ? latest.createdAt : t.lastMessageAt
          }
        : t
    );
    this.setPageChatThreads(threads);
    return true;
  }

  // ======================== 8. JOBS & WORKER SERVICES ========================
  // Demo listings seeded by very old app versions (job_1 / svc_1). They are not
  // real posts, so purge them from stored data wherever they still linger.
  private isDemoJob(job: JobListing): boolean {
    return job.id === 'job_1' || job.ownerId === 'usr_junior_douala';
  }

  private isDemoService(service: WorkerServiceProfile): boolean {
    return service.id === 'svc_1' || service.workerId === 'usr_chloe_yaounde';
  }

  getJobs(): JobListing[] {
    const jobs = this.getItem<JobListing[]>(STORAGE_KEYS.JOBS, []);
    const weekAgo = Date.now() - 7 * 24 * 60 * 60 * 1000;
    let changed = false;
    const updated = jobs
      .filter((job) => {
        if (this.isDemoJob(job)) {
          changed = true;
          return false;
        }
        return true;
      })
      .map((job) => {
        if (job.status === 'active' && new Date(job.createdAt).getTime() < weekAgo) {
          changed = true;
          return { ...job, status: 'inactive' as const };
        }
        return job;
      });
    if (changed) this.setJobs(updated);
    return updated;
  }

  setJobs(jobs: JobListing[]): void {
    this.setItem(STORAGE_KEYS.JOBS, jobs.filter((job) => !this.isDemoJob(job)));
  }

  getWorkerServices(): WorkerServiceProfile[] {
    const services = this.getItem<WorkerServiceProfile[]>(STORAGE_KEYS.WORKER_SERVICES, []);
    const cleaned = services.filter((service) => !this.isDemoService(service));
    if (cleaned.length !== services.length) this.setWorkerServices(cleaned);
    return cleaned;
  }

  setWorkerServices(services: WorkerServiceProfile[]): void {
    this.setItem(STORAGE_KEYS.WORKER_SERVICES, services.filter((service) => !this.isDemoService(service)));
  }

  updateWorkerServiceMedia(
    serviceId: string,
    ownerId: string,
    portfolioPhotos: string[],
    portfolioVideos: string[],
    preferredEscrowPlan?: '' | EscrowPlan
  ): boolean {
    const services = this.getWorkerServices();
    const target = services.find(s => s.id === serviceId);
    if (!target || target.workerId !== ownerId) return false;
    this.setWorkerServices(
      services.map(s =>
        s.id === serviceId
          ? {
              ...s,
              portfolioPhotos: portfolioPhotos.slice(0, 12),
              portfolioVideos: portfolioVideos.slice(0, 6),
              ...(preferredEscrowPlan !== undefined
                ? { preferredEscrowPlan: preferredEscrowPlan || undefined }
                : {})
            }
          : s
      )
    );
    return true;
  }

  deleteWorkerService(serviceId: string, ownerId: string): boolean {
    const services = this.getWorkerServices();
    const target = services.find(s => s.id === serviceId);
    if (!target || target.workerId !== ownerId) return false;
    this.setWorkerServices(services.filter(s => s.id !== serviceId));
    const reviews = this.getItem<ServiceReview[]>(STORAGE_KEYS.SERVICE_REVIEWS, []);
    this.setItem(STORAGE_KEYS.SERVICE_REVIEWS, reviews.filter(r => r.serviceId !== serviceId));
    const threads = this.getJobInquiryThreads();
    this.setJobInquiryThreads(
      threads.filter(t => !(t.listingType === 'service' && t.listingId === serviceId))
    );
    return true;
  }

  updateListingStatusWithAlerts(type: 'job' | 'service', listingId: string, status: 'active' | 'inactive' | 'taken'): void {
    if (type === 'job') {
      const jobs = this.getJobs();
      const target = jobs.find(j => j.id === listingId);
      if (!target) return;
      target.status = status;
      this.setJobs(jobs);
      if (status !== 'active') {
        target.favoritedBy.forEach(uid => {
          this.addNotification({
            id: `notif_fav_job_${Date.now()}_${uid}`,
            userId: uid,
            title: '📌 Saved Job Updated',
            message: `"${target.title}" was marked ${status} by the owner.`,
            type: 'saved_listing_alert',
            relatedId: target.id,
            read: false,
            createdAt: new Date().toISOString()
          });
        });
      }
    } else {
      const services = this.getWorkerServices();
      const target = services.find(s => s.id === listingId);
      if (!target) return;
      target.status = status;
      this.setWorkerServices(services);
      if (status !== 'active') {
        target.favoritedBy.forEach(uid => {
          this.addNotification({
            id: `notif_fav_svc_${Date.now()}_${uid}`,
            userId: uid,
            title: '📌 Saved Service Updated',
            message: `"${target.jobTitle}" was marked ${status}.`,
            type: 'saved_listing_alert',
            relatedId: target.id,
            read: false,
            createdAt: new Date().toISOString()
          });
        });
      }
    }
  }

  getJobInquiryThreads(): JobInquiryThread[] {
    return this.getItem<JobInquiryThread[]>(STORAGE_KEYS.JOB_INQUIRIES, []);
  }

  setJobInquiryThreads(threads: JobInquiryThread[]): void {
    const before = this.getJobInquiryThreads();
    this.setItem(STORAGE_KEYS.JOB_INQUIRIES, threads);
    if (typeof window === 'undefined') return;
    const me = this.getCurrentUser()?.id;
    if (!me) return;
    for (const thread of threads) {
      if (before.some((t) => t.id === thread.id)) continue;
      if (thread.ownerId !== me && thread.applicantId !== me) continue;
      void fetch('/api/job-inquiries', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ thread })
      }).catch(() => undefined);
    }
  }

  getJobInquiryMessages(threadId: string): JobInquiryMessage[] {
    return this.getItem<JobInquiryMessage[]>(STORAGE_KEYS.JOB_INQUIRY_MESSAGES, []).filter(m => m.threadId === threadId);
  }

  addJobInquiryMessage(msg: JobInquiryMessage): void {
    const all = this.getItem<JobInquiryMessage[]>(STORAGE_KEYS.JOB_INQUIRY_MESSAGES, []);
    all.push(msg);
    this.setItem(STORAGE_KEYS.JOB_INQUIRY_MESSAGES, all);
    const thread = this.getJobInquiryThreads().find((t) => t.id === msg.threadId);
    void this.syncJobInquiryMessageToServer(msg, thread);
  }

  deleteJobInquiryMessage(messageId: string, senderId: string): boolean {
    const all = this.getItem<JobInquiryMessage[]>(STORAGE_KEYS.JOB_INQUIRY_MESSAGES, []);
    const target = all.find(m => m.id === messageId);
    if (!target || target.senderId !== senderId) return false;
    const remaining = all.filter(m => m.id !== messageId);
    this.setItem(STORAGE_KEYS.JOB_INQUIRY_MESSAGES, remaining);
    if (typeof window !== 'undefined') {
      void fetch('/api/job-inquiry-messages', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'delete', threadId: target.threadId, messageId })
      }).catch(() => undefined);
    }
    const threadMsgs = remaining.filter(m => m.threadId === target.threadId);
    const latest = threadMsgs[threadMsgs.length - 1];
    const threads = this.getJobInquiryThreads().map(t =>
      t.id === target.threadId
        ? {
            ...t,
            lastMessageText: latest
              ? latest.text ||
                (latest.isVoiceNote
                  ? '🎙️ Voice note'
                  : latest.imageUrl
                  ? '📷 Photo'
                  : '📎 Private Attachment')
              : 'Message deleted',
            lastMessageAt: latest ? latest.createdAt : t.lastMessageAt
          }
        : t
    );
    this.setJobInquiryThreads(threads);
    return true;
  }

  // ======================== 8B. SERVICE REVIEWS & PAGE JOB ALERTS ========================
  getServiceReviews(serviceId?: string): ServiceReview[] {
    const all = this.getItem<ServiceReview[]>(STORAGE_KEYS.SERVICE_REVIEWS, []);
    const ownerByService = new Map(this.getWorkerServices().map(s => [s.id, s.workerId]));
    const cleaned = all.filter(r => ownerByService.get(r.serviceId) !== r.reviewerId);
    if (cleaned.length !== all.length) {
      this.setItem(STORAGE_KEYS.SERVICE_REVIEWS, cleaned);
    }
    return serviceId ? cleaned.filter(r => r.serviceId === serviceId) : cleaned;
  }

  addServiceReview(review: ServiceReview): void {
    const service = this.getWorkerServices().find(s => s.id === review.serviceId);
    if (service && service.workerId === review.reviewerId) return; // No self-rating
    const all = this.getServiceReviews();
    const filtered = all.filter(r => !(r.serviceId === review.serviceId && r.reviewerId === review.reviewerId));
    filtered.unshift(review);
    this.setItem(STORAGE_KEYS.SERVICE_REVIEWS, filtered);
    if (review.reviewerId === this.getCurrentUser()?.id) this.syncCollectionItem('service_reviews', review);
  }

  getServiceRatingSummary(serviceId: string): { average: number; count: number } {
    const list = this.getServiceReviews(serviceId);
    if (list.length === 0) return { average: 0, count: 0 };
    const total = list.reduce((sum, r) => sum + r.rating, 0);
    return { average: Number((total / list.length).toFixed(1)), count: list.length };
  }

  getJobNotificationSubscriptions(userId?: string): JobNotificationSubscription[] {
    const all = this.getItem<JobNotificationSubscription[]>(STORAGE_KEYS.JOB_ALERT_SUBS, []);
    return userId ? all.filter(s => s.userId === userId) : all;
  }

  subscribeToPageJobAlerts(
    user: UserProfile,
    page: SocialPage,
    expertise: string,
    feeCfa: number
  ): { success: boolean; message: string; subscription?: JobNotificationSubscription } {
    const cleanFee = Math.max(0, Math.round(feeCfa));
    const existing = this.getJobNotificationSubscriptions(user.id).find(s => s.pageId === page.id && s.active);
    if (existing) {
      return { success: false, message: `You are already subscribed to job alerts from ${page.name}.` };
    }
    if (cleanFee > 0 && this.calculateAvailableBalanceCfa(user.id) < cleanFee) {
      return { success: false, message: `Insufficient balance (${cleanFee.toLocaleString()} CFA required).` };
    }

    const now = new Date().toISOString();
    const sub: JobNotificationSubscription = {
      id: `job_sub_${Date.now()}`,
      pageId: page.id,
      pageName: page.name,
      userId: user.id,
      expertise: expertise.trim() || 'All Expertise',
      feePaidCfa: cleanFee,
      active: true,
      createdAt: now
    };

    const all = this.getJobNotificationSubscriptions();
    all.unshift(sub);
    this.setItem(STORAGE_KEYS.JOB_ALERT_SUBS, all);

    if (cleanFee > 0) {
      this.addTransaction({
        id: `tx_jsub_out_${Date.now()}`,
        walletId: user.walletId,
        userId: user.id,
        transactionType: 'PAYMENT',
        sparks: Math.round(cleanFee / 500),
        cfaAmount: cleanFee,
        receiverId: page.ownerId,
        reference: `JALERT-${Date.now().toString().slice(-5)}`,
        provider: 'INTERNAL',
        status: 'COMPLETED',
        note: `Job alert subscription: ${page.name} (${sub.expertise})`,
        createdAt: now
      });
      const owner = this.getUsers().find(u => u.id === page.ownerId);
      if (owner) {
        this.addTransaction({
          id: `tx_jsub_in_${Date.now()}`,
          walletId: owner.walletId,
          userId: owner.id,
          transactionType: 'DEPOSIT',
          sparks: Math.round(cleanFee / 500),
          cfaAmount: cleanFee,
          senderId: user.id,
          reference: `JALERT-IN-${Date.now().toString().slice(-5)}`,
          provider: 'INTERNAL',
          status: 'COMPLETED',
          note: `Paid job alert subscriber: ${user.displayName} (${sub.expertise})`,
          createdAt: now
        });
      }
    }

    return { success: true, message: `Subscribed to job alerts from ${page.name} for "${sub.expertise}"!`, subscription: sub };
  }

  triggerPageJobAlerts(job: JobListing): void {
    if (!job.pageId) return;
    const subs = this.getJobNotificationSubscriptions().filter(s => s.pageId === job.pageId && s.active);
    const jobText = `${job.title} ${job.category} ${job.description}`.toLowerCase();
    subs.forEach(s => {
      if (s.userId === job.ownerId) return;
      const exp = (s.expertise || '').toLowerCase().trim();
      const matches = !exp || exp === 'all' || exp === 'all expertise' || jobText.includes(exp);
      if (matches) {
        this.addNotification({
          id: `notif_pjob_${Date.now()}_${s.userId}`,
          userId: s.userId,
          title: `💼 New Job Alert from ${job.pageName || 'Page'}`,
          message: `"${job.title}" (${job.town}) matches your "${s.expertise}" alert.`,
          type: 'job_alert',
          relatedId: job.id,
          read: false,
          createdAt: new Date().toISOString()
        });
      }
    });
  }

  subscribeToGeneralJobAlerts(
    user: UserProfile,
    keywords: string
  ): { success: boolean; message: string; subscription?: JobNotificationSubscription } {
    const feeCfa = 500;
    const cleanKeywords = keywords.trim().replace(/\s+/g, ' ').slice(0, 240);
    if (!cleanKeywords) {
      return { success: false, message: 'Enter the job titles or skills you want alerts for.' };
    }
    const existing = this.getJobNotificationSubscriptions(user.id).find(
      (sub) => sub.scope === 'general' && sub.expertise.toLowerCase() === cleanKeywords.toLowerCase() && sub.active
    );
    if (existing) return { success: false, message: 'You already have this job alert.' };
    if (this.calculateAvailableBalanceCfa(user.id) < feeCfa) {
      return { success: false, message: 'You need 500 CFA available to activate job alerts.' };
    }

    const now = new Date().toISOString();
    const sub: JobNotificationSubscription = {
      id: `job_sub_general_${Date.now()}`,
      userId: user.id,
      expertise: cleanKeywords,
      feePaidCfa: feeCfa,
      scope: 'general',
      active: true,
      createdAt: now
    };
    const all = this.getJobNotificationSubscriptions();
    all.unshift(sub);
    this.setItem(STORAGE_KEYS.JOB_ALERT_SUBS, all);
    this.addTransaction({
      id: `tx_gjob_alert_${Date.now()}`,
      walletId: user.walletId,
      userId: user.id,
      transactionType: 'PAYMENT',
      sparks: 1,
      cfaAmount: feeCfa,
      reference: `JALERT-${Date.now().toString().slice(-5)}`,
      provider: 'INTERNAL',
      status: 'COMPLETED',
      note: `Job alerts: ${cleanKeywords}`,
      createdAt: now
    });
    return { success: true, message: `Job alerts activated for "${cleanKeywords}" (500 CFA).` };
  }

  triggerGeneralJobAlerts(job: JobListing): void {
    const subs = this.getJobNotificationSubscriptions().filter((sub) => sub.active && sub.scope === 'general');
    if (!subs.length) return;
    const jobText = `${job.title} ${job.category} ${job.description}`.toLowerCase();
    subs.forEach((sub) => {
      if (sub.userId === job.ownerId) return;
      const terms = sub.expertise
        .split(/[,;]+/)
        .map((term) => term.trim().toLowerCase())
        .filter(Boolean);
      const matches = terms.some(
        (term) => term === 'all' || term === 'all jobs' || jobText.includes(term)
      );
      if (!matches) return;
      this.addNotification({
        id: `notif_gjob_${Date.now()}_${sub.userId}`,
        userId: sub.userId,
        title: '💼 Job Alert Match',
        message: `A new job "${job.title}" (${job.town}) matches your alert "${sub.expertise}".`,
        type: 'job_alert',
        relatedId: job.id,
        read: false,
        createdAt: new Date().toISOString()
      });
    });
  }

  // ======================== 9. TRAVEL RIDE-SHARING ========================
  getTravelReviews(driverId?: string, rideId?: string): TravelReview[] {
    const all = this.getItem<TravelReview[]>(STORAGE_KEYS.TRAVEL_REVIEWS, []);
    const cleaned = all.filter(r => r.reviewerId !== r.driverId);
    if (cleaned.length !== all.length) {
      this.setItem(STORAGE_KEYS.TRAVEL_REVIEWS, cleaned);
    }
    return cleaned.filter(r => {
      if (driverId && r.driverId !== driverId) return false;
      if (rideId && r.rideId !== rideId) return false;
      return true;
    });
  }

  addTravelReview(review: TravelReview): void {
    if (review.reviewerId === review.driverId) return; // No self-rating
    const all = this.getTravelReviews();
    const filtered = all.filter(r => !(r.rideId === review.rideId && r.reviewerId === review.reviewerId));
    filtered.unshift(review);
    this.setItem(STORAGE_KEYS.TRAVEL_REVIEWS, filtered);
    if (review.reviewerId === this.getCurrentUser()?.id) this.syncCollectionItem('travel_reviews', review);
  }

  getDriverRatingSummary(driverId: string): { average: number; count: number } {
    const list = this.getTravelReviews(driverId);
    if (list.length === 0) return { average: 0, count: 0 };
    const total = list.reduce((sum, r) => sum + r.rating, 0);
    return { average: Number((total / list.length).toFixed(1)), count: list.length };
  }

  getPassengerRatings(passengerId?: string, rideId?: string): PassengerRating[] {
    const all = this.getItem<PassengerRating[]>(STORAGE_KEYS.PASSENGER_RATINGS, []);
    const cleaned = all.filter((r) => r.driverId !== r.passengerId);
    if (cleaned.length !== all.length) {
      this.setItem(STORAGE_KEYS.PASSENGER_RATINGS, cleaned);
    }
    return cleaned.filter((r) => {
      if (passengerId && r.passengerId !== passengerId) return false;
      if (rideId && r.rideId !== rideId) return false;
      return true;
    });
  }

  addPassengerRating(rating: PassengerRating): void {
    if (rating.driverId === rating.passengerId) return; // No self-rating
    const all = this.getPassengerRatings();
    const filtered = all.filter(
      (r) => !(r.rideId === rating.rideId && r.driverId === rating.driverId && r.passengerId === rating.passengerId)
    );
    filtered.unshift(rating);
    this.setItem(STORAGE_KEYS.PASSENGER_RATINGS, filtered);
    if (rating.driverId === this.getCurrentUser()?.id) this.syncCollectionItem('passenger_ratings', rating);

    this.addNotification({
      id: `notif_prat_${Date.now()}`,
      userId: rating.passengerId,
      title: `⭐ Driver Rated You ${rating.rating}/5`,
      message: `${rating.driverName} rated your recent trip: "${rating.comment}"`,
      type: 'travel_update',
      relatedId: rating.rideId,
      read: false,
      createdAt: rating.createdAt
    });
  }

  getPassengerRatingSummary(passengerId: string): { average: number; count: number } {
    const list = this.getPassengerRatings(passengerId);
    if (list.length === 0) return { average: 0, count: 0 };
    const total = list.reduce((sum, r) => sum + r.rating, 0);
    return { average: Number((total / list.length).toFixed(1)), count: list.length };
  }

  getPassengerCompletedRideCount(passengerId: string): number {
    return this.getRideBookings().filter((b) => {
      if (b.passengerId !== passengerId || b.status === 'refunded' || b.status === 'cancelled' as any) return false;
      if (b.status === 'completed') return true;
      const escrowCfa = b.escrowCfa ?? b.escrowSparks * 500;
      const paidCfa = b.paidCfa ?? (b.paidSparks !== undefined ? b.paidSparks * 500 : 0);
      return escrowCfa > 0 && paidCfa >= escrowCfa;
    }).length;
  }

  getTravelRouteAlerts(userId?: string): TravelRouteAlertSubscription[] {
    const all = this.getItem<TravelRouteAlertSubscription[]>(STORAGE_KEYS.TRAVEL_ROUTE_ALERTS, []);
    return userId ? all.filter(a => a.userId === userId) : all;
  }

  subscribeTravelRouteAlert(
    user: UserProfile,
    fromTown: string,
    toTown: string,
    dates: string[]
  ): { success: boolean; message: string; alert?: TravelRouteAlertSubscription } {
    const feeCfa = 500;
    if (this.calculateAvailableBalanceCfa(user.id) < feeCfa) {
      return { success: false, message: 'You need 500 CFA available in your wallet to activate route notifications.' };
    }
    const cleanDates = Array.from(new Set(dates.map(d => d.trim()).filter(Boolean)));
    const now = new Date().toISOString();
    const alertObj: TravelRouteAlertSubscription = {
      id: `talert_${Date.now()}`,
      userId: user.id,
      fromTown,
      toTown,
      dates: cleanDates,
      feePaidCfa: feeCfa,
      active: true,
      createdAt: now
    };
    const all = this.getTravelRouteAlerts();
    all.unshift(alertObj);
    this.setItem(STORAGE_KEYS.TRAVEL_ROUTE_ALERTS, all);
    if (alertObj.userId === this.getCurrentUser()?.id) this.syncCollectionItem('travel_route_alerts', alertObj);

    this.addTransaction({
      id: `tx_talert_${Date.now()}`,
      walletId: user.walletId,
      userId: user.id,
      transactionType: 'PAYMENT',
      sparks: 1,
      cfaAmount: feeCfa,
      reference: `RALERT-${Date.now().toString().slice(-5)}`,
      provider: 'INTERNAL',
      status: 'COMPLETED',
      note: `Paid route alert: ${fromTown} → ${toTown}`,
      createdAt: now
    });

    this.addNotification({
      id: `notif_talert_set_${Date.now()}`,
      userId: user.id,
      title: '🚗 Route Alert Activated',
      message: `We will notify you immediately when a ride is posted for ${fromTown} → ${toTown}${cleanDates.length > 0 ? ` on ${cleanDates.join(', ')}` : ''}.`,
      type: 'travel_route_alert',
      relatedId: alertObj.id,
      read: false,
      createdAt: now
    });

    return { success: true, message: 'Route availability alert activated for 500 CFA!', alert: alertObj };
  }

  triggerMatchingTravelAlerts(ride: TravelRide): void {
    const alerts = this.getTravelRouteAlerts().filter(a => a.active);
    alerts.forEach(a => {
      if (a.userId === ride.driverId) return;
      const routeMatch = a.fromTown === ride.fromTown && a.toTown === ride.toTown;
      const dateMatch = a.dates.length === 0 || a.dates.includes(ride.departureDate);
      if (routeMatch && dateMatch) {
        this.addNotification({
          id: `notif_rmatch_${Date.now()}_${a.userId}`,
          userId: a.userId,
          title: `🚗 Ride Match: ${ride.fromTown} → ${ride.toTown}`,
          message: `${ride.driverName} just posted ${ride.availableSeats} seat(s) on ${ride.departureDate} at ${ride.departureTime}.`,
          type: 'travel_route_alert',
          relatedId: ride.id,
          read: false,
          createdAt: new Date().toISOString()
        });
      }
    });
  }

  getTravelRides(): TravelRide[] {
    return this.getItem<TravelRide[]>(STORAGE_KEYS.TRAVEL_RIDES, []);
  }

  // ---- Traveller postings (people looking for a ride) ----
  getTravelRequests(): TravelRequest[] {
    return this.getItem<TravelRequest[]>(STORAGE_KEYS.TRAVEL_REQUESTS, []);
  }

  setTravelRequests(requests: TravelRequest[]): void {
    const before = this.getTravelRequests();
    this.setItem(STORAGE_KEYS.TRAVEL_REQUESTS, requests);
    this.syncCollectionDiff('travel_requests', before, requests, 'userId');
  }

  addTravelRequest(request: TravelRequest): void {
    this.setTravelRequests([request, ...this.getTravelRequests()]);
  }

  // Weekly access pass: 500 CFA grants 7 days of browsing traveller postings.
  getTravelRequestAccess(): TravelRequestAccess[] {
    return this.getItem<TravelRequestAccess[]>(STORAGE_KEYS.TRAVEL_REQUEST_ACCESS, []);
  }

  hasTravelRequestAccess(userId: string): boolean {
    const now = Date.now();
    return this.getTravelRequestAccess().some(
      (a) => a.userId === userId && new Date(a.expiresAt).getTime() > now
    );
  }

  async purchaseTravelRequestAccess(userId: string, walletId: string): Promise<{ ok: boolean; message: string }> {
    if (this.hasTravelRequestAccess(userId)) return { ok: true, message: 'Access already active.' };
    if (this.calculateAvailableBalanceCfa(userId) < 500) {
      return { ok: false, message: 'You need at least 500 CFA in your wallet.' };
    }
    const now = new Date();
    const weekStart = new Date(now.getFullYear(), now.getMonth(), now.getDate()).toISOString().slice(0, 10);
    const expiresAt = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000).toISOString();
    const access: TravelRequestAccess = {
      id: `trav_access_${userId}_${weekStart}`,
      userId,
      weekStart,
      expiresAt,
      createdAt: now.toISOString()
    };
    const reference = `TRAVACCESS-${weekStart}`;
    await this.postWalletCharge('travel_request_access', 500, reference);
    this.addTransaction({
      id: `tx_trav_access_${Date.now()}`,
      walletId,
      userId,
      transactionType: 'PAYMENT',
      sparks: 1,
      cfaAmount: 500,
      provider: 'INTERNAL',
      reference,
      status: 'COMPLETED',
      createdAt: now.toISOString()
    });
    const before = this.getTravelRequestAccess().filter((a) => a.userId !== userId);
    this.setItem(STORAGE_KEYS.TRAVEL_REQUEST_ACCESS, [access, ...before]);
    this.syncCollectionDiff('travel_request_access', before, [access, ...before], 'userId');
    return { ok: true, message: 'Travel requests unlocked for 7 days.' };
  }

  // ---- "Notify me when this contact comes online" bells (25 CFA / 7 days) ----
  getOnlineAlertAccess(): OnlineAlertAccess[] {
    return this.getItem<OnlineAlertAccess[]>(STORAGE_KEYS.ONLINE_ALERT_ACCESS, []);
  }

  getOnlineAlertAccessForUser(userId: string): OnlineAlertAccess | null {
    const now = Date.now();
    return (
      this.getOnlineAlertAccess().find(
        (a) => a.userId === userId && new Date(a.expiresAt).getTime() > now
      ) || null
    );
  }

  hasOnlineAlertAccess(userId: string): boolean {
    return this.getOnlineAlertAccessForUser(userId) !== null;
  }

  isOnlineAlertWatched(userId: string, targetUserId: string): boolean {
    const access = this.getOnlineAlertAccessForUser(userId);
    return Boolean(access && access.watchedUserIds.includes(targetUserId));
  }

  // Pay 25 CFA for a 7-day pass enabling online-alert bells on all chats.
  async purchaseOnlineAlertAccess(userId: string, walletId: string): Promise<{ ok: boolean; message: string }> {
    if (this.hasOnlineAlertAccess(userId)) return { ok: true, message: 'Online alerts already active.' };
    if (this.calculateAvailableBalanceCfa(userId) < 25) {
      return { ok: false, message: 'You need at least 25 CFA in your wallet.' };
    }
    const now = new Date();
    const weekStart = now.toISOString().slice(0, 10);
    const access: OnlineAlertAccess = {
      id: `online_alert_${userId}_${weekStart}_${Date.now()}`,
      userId,
      weekStart,
      expiresAt: new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000).toISOString(),
      createdAt: now.toISOString(),
      feePaidCfa: 25,
      watchedUserIds: []
    };
    const reference = `ONLINEALERT-${weekStart}`;
    await this.postWalletCharge('online_alert', 25, reference);
    this.addTransaction({
      id: `tx_online_alert_${Date.now()}`,
      walletId,
      userId,
      transactionType: 'PAYMENT',
      sparks: 0,
      cfaAmount: 25,
      provider: 'INTERNAL',
      reference,
      status: 'COMPLETED',
      note: 'Online alerts: 25 CFA / 7 days',
      createdAt: now.toISOString()
    });
    const before = this.getOnlineAlertAccess().filter((a) => a.userId !== userId);
    this.setItem(STORAGE_KEYS.ONLINE_ALERT_ACCESS, [access, ...before]);
    this.syncCollectionDiff('online_alert_access', before, [access, ...before], 'userId');
    return { ok: true, message: 'Online alerts enabled for 7 days.' };
  }

  // Manual 30-day Roommate access pass (500 CFA / month), recorded in the
  // server wallet ledger so phone and PC always show the same access state.
  async purchaseRoommateAccess(user: UserProfile): Promise<{ ok: boolean; message: string }> {
    if (this.getRoommateAccessExpiresAt()) {
      return { ok: true, message: 'Roommate access is already active.' };
    }
    if (this.calculateAvailableBalanceCfa(user.id) < 500) {
      return { ok: false, message: 'You need at least 500 CFA in your wallet.' };
    }
    const reference = `ROOMACCESS-${Date.now()}`;
    const saved = await this.postWalletCharge('roommate_access', 500, reference);
    this.addTransaction({
      id: `tx_roommate_access_${Date.now()}`,
      walletId: user.walletId,
      userId: user.id,
      transactionType: 'PAYMENT',
      sparks: 1,
      cfaAmount: 500,
      provider: 'INTERNAL',
      reference,
      status: 'COMPLETED',
      note: 'Roommate access: 500 CFA / 30 days',
      createdAt: new Date().toISOString()
    });
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('judmispark_storage_hydrated'));
    }
    return saved
      ? { ok: true, message: 'Roommate access unlocked for 30 days.' }
      : { ok: true, message: 'Roommate access unlocked (will sync when back online).' };
  }

  // Toggle a bell for one contact. Requires an active (paid, unexpired) pass.
  toggleOnlineAlertForUser(userId: string, targetUserId: string): { ok: boolean; enabled: boolean; message: string } {
    const access = this.getOnlineAlertAccessForUser(userId);
    if (!access) {
      return { ok: false, enabled: false, message: 'Online alerts require a 25 CFA weekly pass.' };
    }
    const enabled = !access.watchedUserIds.includes(targetUserId);
    const updated: OnlineAlertAccess = {
      ...access,
      watchedUserIds: enabled
        ? [...access.watchedUserIds, targetUserId]
        : access.watchedUserIds.filter((id) => id !== targetUserId)
    };
    const all = this.getOnlineAlertAccess().map((a) => (a.id === access.id ? updated : a));
    this.setItem(STORAGE_KEYS.ONLINE_ALERT_ACCESS, all);
    this.syncCollectionDiff('online_alert_access', [access], [updated], 'userId');
    return { ok: true, enabled, message: enabled ? 'Online alert on.' : 'Online alert off.' };
  }

  setOnlineAlertExpiryWarned(userId: string): void {
    const access = this.getOnlineAlertAccessForUser(userId);
    if (!access || access.expiryWarnedAt) return;
    const updated = { ...access, expiryWarnedAt: new Date().toISOString() };
    const all = this.getOnlineAlertAccess().map((a) => (a.id === access.id ? updated : a));
    this.setItem(STORAGE_KEYS.ONLINE_ALERT_ACCESS, all);
    this.syncCollectionDiff('online_alert_access', [access], [updated], 'userId');
  }

  setTravelRides(rides: TravelRide[]): void {
    const before = this.getTravelRides();
    this.setItem(STORAGE_KEYS.TRAVEL_RIDES, rides);
    this.syncCollectionDiff('travel_rides', before, rides, 'driverId');
  }

  getRideBookings(): RideBooking[] {
    return this.getItem<RideBooking[]>(STORAGE_KEYS.RIDE_BOOKINGS, []);
  }

  setRideBookings(bookings: RideBooking[]): void {
    const before = this.getRideBookings();
    this.setItem(STORAGE_KEYS.RIDE_BOOKINGS, bookings);
    this.syncCollectionDiff('ride_bookings', before, bookings, 'passengerId', (item, me) => item.passengerId === me || item.driverId === me);
  }

  isRideCompleted(ride: TravelRide, allBookings?: RideBooking[]): boolean {
    if (ride.status === 'cancelled') return false;
    if (ride.status === 'completed') return true;
    const bookings = (allBookings || this.getRideBookings()).filter(
      b => b.rideId === ride.id && b.status !== 'refunded'
    );
    if (bookings.length === 0) return false;
    return bookings.every(b => (b.paidSparks ?? (b.status === 'completed' ? b.escrowSparks : 0)) >= b.escrowSparks);
  }

  getDriverCompletedRideCount(driverId: string): number {
    const rides = this.getTravelRides();
    const bookings = this.getRideBookings();
    return rides.filter(r => r.driverId === driverId && this.isRideCompleted(r, bookings)).length;
  }

  bookTravelRide(rideId: string, passenger: UserProfile, seats: number): { success: boolean; message: string; booking?: RideBooking } {
    const rides = this.getTravelRides();
    const rIdx = rides.findIndex(r => r.id === rideId);
    if (rIdx < 0) return { success: false, message: 'Ride not found.' };
    const ride = rides[rIdx];
    if (ride.driverId === passenger.id) return { success: false, message: 'You cannot book your own ride.' };
    if (ride.status === 'completed' || ride.status === 'cancelled') {
      return { success: false, message: 'This ride is no longer open for booking.' };
    }
    if (ride.availableSeats < seats) return { success: false, message: `Only ${ride.availableSeats} seat(s) left.` };

    const priceCfaPerSeat = ride.priceCfaPerSeat ?? ride.priceSparksPerSeat * 500;
    const totalCfa = seats * priceCfaPerSeat;
    const totalSparks = Math.round(totalCfa / 500);
    if (this.calculateAvailableBalanceCfa(passenger.id) < totalCfa) {
      return { success: false, message: `Insufficient available balance (${totalCfa.toLocaleString()} CFA needed).` };
    }

    const code = Math.random().toString(36).substring(2, 10).toUpperCase();
    const now = new Date().toISOString();
    const booking: RideBooking = {
      id: `bk_${Date.now()}`,
      rideId: ride.id,
      passengerId: passenger.id,
      passengerName: passenger.displayName,
      driverId: ride.driverId,
      seatsBooked: seats,
      escrowSparks: totalSparks,
      escrowCfa: totalCfa,
      paidSparks: 0,
      paidCfa: 0,
      boardingCode: code,
      boardingVerified: false,
      status: 'escrow_held',
      createdAt: now
    };

    ride.availableSeats -= seats;
    rides[rIdx] = ride;
    this.setTravelRides(rides);

    const bookings = this.getRideBookings();
    bookings.unshift(booking);
    this.setRideBookings(bookings);

    this.addTransaction({
      id: `tx_ride_esc_${Date.now()}`,
      walletId: passenger.walletId,
      userId: passenger.id,
      transactionType: 'RIDE_ESCROW',
      sparks: totalSparks,
      cfaAmount: totalCfa,
      receiverId: ride.driverId,
      reference: `RIDE-${code}`,
      provider: 'INTERNAL',
      status: 'COMPLETED',
      note: `Ride seat escrow (${ride.fromTown} → ${ride.toTown})`,
      createdAt: now
    });

    this.addNotification({
      id: `notif_ride_bk_${Date.now()}`,
      userId: ride.driverId,
      title: '🚗 New Seat Reserved!',
      message: `${passenger.displayName} booked ${seats} seat(s) for ${ride.fromTown} → ${ride.toTown}.`,
      type: 'travel_update',
      relatedId: ride.id,
      read: false,
      createdAt: now
    });

    return { success: true, message: `Seat booked! Boarding Code: ${code}`, booking };
  }

  verifyBoardingCode(rideId: string, code: string): { success: boolean; message: string } {
    const clean = code.trim().toUpperCase();
    const bookings = this.getRideBookings();
    const idx = bookings.findIndex(
      b => b.rideId === rideId && b.boardingCode === clean && !b.boardingVerified && (b.status === 'escrow_held' || b.status === 'completed')
    );
    if (idx < 0) return { success: false, message: 'Invalid or already verified 8-character boarding code.' };

    const now = new Date().toISOString();
    const bk = bookings[idx];
    const escrowTotalCfa = bk.escrowCfa ?? bk.escrowSparks * 500;
    let paidSoFarCfa = bk.paidCfa ?? (bk.paidSparks !== undefined ? bk.paidSparks * 500 : (bk.status === 'completed' ? escrowTotalCfa : 0));

    const rides = this.getTravelRides();
    const rIdx = rides.findIndex(r => r.id === rideId);
    const ride = rIdx >= 0 ? rides[rIdx] : undefined;

    // Auto-release 30% upfront upon boarding when driver chose 30/70 split escrow
    let splitReleasedCfa = 0;
    if (ride?.escrowPlan === 'split_30_70' && paidSoFarCfa === 0 && escrowTotalCfa > 0) {
      splitReleasedCfa = Math.round(escrowTotalCfa * 0.3);
      paidSoFarCfa = splitReleasedCfa;
      bk.escrowCfa = escrowTotalCfa;
      bk.paidCfa = paidSoFarCfa;
      bk.paidSparks = Math.round(paidSoFarCfa / 500);
      const driver = this.getUsers().find(u => u.id === bk.driverId);
      if (driver) {
        this.addTransaction({
          id: `tx_ride_split30_${Date.now()}`,
          walletId: driver.walletId,
          userId: driver.id,
          transactionType: 'ESCROW_RELEASE',
          sparks: Math.round(splitReleasedCfa / 500),
          cfaAmount: splitReleasedCfa,
          senderId: bk.passengerId,
          reference: `BOARD30-${clean}`,
          provider: 'INTERNAL',
          status: 'COMPLETED',
          note: `30% boarding release (${ride.fromTown} → ${ride.toTown})`,
          createdAt: now
        });
      }
    }

    bk.boardingVerified = true;
    bk.boardedAt = bk.boardedAt || now;
    if (paidSoFarCfa < escrowTotalCfa) {
      bk.status = 'boarded';
    }
    bookings[idx] = bk;
    this.setRideBookings(bookings);

    // Mark ride as in_progress and record trip start time
    if (rIdx >= 0) {
      rides[rIdx].startedAt = rides[rIdx].startedAt || now;
      if (rides[rIdx].status === 'scheduled') {
        rides[rIdx].status = 'in_progress';
      }
      this.setTravelRides(rides);
    }

    this.addNotification({
      id: `notif_brd_${Date.now()}`,
      userId: bk.passengerId,
      title: '🎫 Boarding Code Verified',
      message: splitReleasedCfa > 0
        ? `Your boarding code ${clean} was confirmed! 30% (${splitReleasedCfa.toLocaleString()} CFA) unlocked under the 30/70 escrow plan — pay the remaining 70% when you arrive.`
        : `Your boarding code ${clean} was confirmed by the driver! Trip started — pay the driver when your trip is complete.`,
      type: 'travel_update',
      relatedId: rideId,
      read: false,
      createdAt: now
    });

    return {
      success: true,
      message: splitReleasedCfa > 0
        ? `Passenger ${bk.passengerName} boarded! 30% (${splitReleasedCfa.toLocaleString()} CFA) released per 30/70 escrow.`
        : `Passenger ${bk.passengerName} boarded! Ride completes once all ${escrowTotalCfa.toLocaleString()} CFA is paid.`
    };
  }

  setBookingForumPrivacy(bookingId: string, passengerId: string, hideInForum: boolean): void {
    const bookings = this.getRideBookings();
    let targetRideId: string | null = null;
    const updatedBookings = bookings.map((b) => {
      if (b.id === bookingId && b.passengerId === passengerId) {
        targetRideId = b.rideId;
        return { ...b, hideInForum };
      }
      return b;
    });
    this.setRideBookings(updatedBookings);

    if (targetRideId) {
      const rides = this.getTravelRides();
      const updatedRides = rides.map((r) => {
        if (r.id !== targetRideId) return r;
        const set = new Set(r.hiddenForumUserIds || []);
        if (hideInForum) {
          set.add(passengerId);
        } else {
          set.delete(passengerId);
        }
        return { ...r, hiddenForumUserIds: Array.from(set) };
      });
      this.setTravelRides(updatedRides);
    }
  }

  payTravelRide(bookingId: string, payerId: string, amountCfa?: number): { success: boolean; message: string } {
    const bookings = this.getRideBookings();
    const idx = bookings.findIndex(b => b.id === bookingId);
    if (idx < 0) return { success: false, message: 'Booking not found.' };

    const bk = bookings[idx];
    if (bk.passengerId !== payerId) {
      return { success: false, message: 'Only the passenger who booked can pay this ride.' };
    }
    if (bk.status === 'refunded' || bk.status === 'disputed') {
      return { success: false, message: `Cannot pay a booking in ${bk.status} status.` };
    }

    const escrowTotalCfa = bk.escrowCfa ?? bk.escrowSparks * 500;
    const paidSoFarCfa = bk.paidCfa ?? (bk.paidSparks !== undefined ? bk.paidSparks * 500 : (bk.status === 'completed' ? escrowTotalCfa : 0));
    const remainingCfa = Math.max(0, escrowTotalCfa - paidSoFarCfa);
    if (remainingCfa <= 0) {
      return { success: false, message: 'All money has already been paid to the driver.' };
    }

    const releaseCfa =
      amountCfa !== undefined && amountCfa > 0
        ? Math.min(remainingCfa, Math.round(amountCfa))
        : remainingCfa;

    if (releaseCfa <= 0) {
      return { success: false, message: 'Enter a valid amount to pay.' };
    }

    const now = new Date().toISOString();
    const newPaidCfa = paidSoFarCfa + releaseCfa;
    const isFullyPaid = newPaidCfa >= escrowTotalCfa;

    bk.escrowCfa = escrowTotalCfa;
    bk.paidCfa = newPaidCfa;
    bk.paidSparks = Math.round(newPaidCfa / 500);
    if (isFullyPaid) {
      bk.status = 'completed';
      bk.completedAt = now;
    }
    bookings[idx] = bk;
    this.setRideBookings(bookings);

    const rides = this.getTravelRides();
    const rIdx = rides.findIndex(r => r.id === bk.rideId);
    const ride = rIdx >= 0 ? rides[rIdx] : undefined;

    const driver = this.getUsers().find(u => u.id === bk.driverId);
    if (driver) {
      this.addTransaction({
        id: `tx_ride_pay_${Date.now()}`,
        walletId: driver.walletId,
        userId: driver.id,
        transactionType: 'ESCROW_RELEASE',
        sparks: Math.round(releaseCfa / 500),
        cfaAmount: releaseCfa,
        senderId: bk.passengerId,
        reference: `PAY-${bk.boardingCode}`,
        provider: 'INTERNAL',
        status: 'COMPLETED',
        note: ride
          ? `Ride payment (${ride.fromTown} → ${ride.toTown})`
          : `Ride payment (${bk.boardingCode})`,
        createdAt: now
      });
    }

    if (rIdx >= 0 && rides[rIdx]) {
      const rideBookings = bookings.filter(b => b.rideId === bk.rideId && b.status !== 'refunded');
      const allPaid =
        rideBookings.length > 0 &&
        rideBookings.every(b => {
          const e = b.escrowCfa ?? b.escrowSparks * 500;
          const p = b.paidCfa ?? (b.paidSparks !== undefined ? b.paidSparks * 500 : (b.status === 'completed' ? e : 0));
          return p >= e;
        });
      if (allPaid) {
        rides[rIdx].status = 'completed';
        rides[rIdx].startedAt = rides[rIdx].startedAt || bk.boardedAt || bk.createdAt;
        rides[rIdx].completedAt = now;
        this.setTravelRides(rides);
      }
    }

    this.addNotification({
      id: `notif_rpay_${Date.now()}`,
      userId: bk.driverId,
      title: isFullyPaid ? '✅ Ride Completed & Paid in Full!' : '💰 Partial Ride Payment Received',
      message: isFullyPaid
        ? `${bk.passengerName} paid the full ${escrowTotalCfa.toLocaleString()} CFA for ${ride ? `${ride.fromTown} → ${ride.toTown}` : 'your trip'}. Ride marked completed!`
        : `${bk.passengerName} paid ${releaseCfa.toLocaleString()} CFA (${newPaidCfa.toLocaleString()}/${escrowTotalCfa.toLocaleString()} CFA paid).`,
      type: 'travel_update',
      relatedId: bk.rideId,
      read: false,
      createdAt: now
    });

    return {
      success: true,
      message: isFullyPaid
        ? `Paid ${releaseCfa.toLocaleString()} CFA! All ${escrowTotalCfa.toLocaleString()} CFA paid to driver — ride marked completed.`
        : `Paid ${releaseCfa.toLocaleString()} CFA to driver (${(escrowTotalCfa - newPaidCfa).toLocaleString()} CFA remaining).`
    };
  }

  getHoursUntilRideDeparture(ride: TravelRide): number {
    try {
      const timeStr = (ride.departureTime || '08:00').trim();
      const dt = new Date(`${ride.departureDate}T${timeStr.length === 5 ? timeStr : '08:00'}:00`);
      if (Number.isNaN(dt.getTime())) return 48;
      return (dt.getTime() - Date.now()) / (3600 * 1000);
    } catch {
      return 48;
    }
  }

  cancelRideBookingByPassenger(
    bookingId: string,
    passengerId: string
  ): { success: boolean; message: string; refundedCfa?: number } {
    const bookings = this.getRideBookings();
    const bIdx = bookings.findIndex(b => b.id === bookingId && b.passengerId === passengerId);
    if (bIdx < 0) return { success: false, message: 'Booking not found.' };
    const bk = bookings[bIdx];
    if (bk.status === 'refunded') {
      return { success: false, message: 'This booking has already been refunded.' };
    }
    if (bk.status === 'completed') {
      return { success: false, message: 'Completed trips cannot be cancelled.' };
    }

    const rides = this.getTravelRides();
    const rIdx = rides.findIndex(r => r.id === bk.rideId);
    const ride = rIdx >= 0 ? rides[rIdx] : undefined;
    const hoursRemaining = ride ? this.getHoursUntilRideDeparture(ride) : 48;

    if (hoursRemaining < 24) {
      return {
        success: false,
        message: 'Free automatic refund requires cancelling at least 24 hours before departure. Use Dispute or message the driver.'
      };
    }

    const escrowCfa = bk.escrowCfa ?? bk.escrowSparks * 500;
    const paidCfa = bk.paidCfa ?? (bk.paidSparks || 0) * 500;
    const refundCfa = Math.max(0, escrowCfa - paidCfa);
    const now = new Date().toISOString();

    bookings[bIdx] = { ...bk, status: 'refunded', completedAt: now };
    this.setRideBookings(bookings);

    if (rIdx >= 0 && rides[rIdx]) {
      rides[rIdx].availableSeats = Math.min(
        rides[rIdx].totalSeats,
        rides[rIdx].availableSeats + bk.seatsBooked
      );
      this.setTravelRides(rides);
    }

    const passenger = this.getUsers().find(u => u.id === passengerId);
    if (passenger && refundCfa > 0) {
      this.addTransaction({
        id: `tx_pax_ref_${Date.now()}`,
        walletId: passenger.walletId,
        userId: passenger.id,
        transactionType: 'REFUND',
        sparks: Math.round(refundCfa / 500),
        cfaAmount: refundCfa,
        reference: `REF24-${bk.boardingCode}`,
        provider: 'INTERNAL',
        status: 'COMPLETED',
        note: `24h+ Auto-Refund: cancelled trip ${ride ? `${ride.fromTown} → ${ride.toTown}` : bk.rideId}`,
        createdAt: now
      });
      this.addNotification({
        id: `notif_pax_ref_${Date.now()}`,
        userId: passenger.id,
        title: '↩️ 24h+ Cancellation Refund Processed',
        message: `${refundCfa.toLocaleString()} CFA was automatically refunded to your wallet.`,
        type: 'travel_update',
        relatedId: bk.rideId,
        read: false,
        createdAt: now
      });
    }

    if (ride) {
      this.addNotification({
        id: `notif_drv_pax_cxl_${Date.now()}`,
        userId: ride.driverId,
        title: 'Passenger Cancelled (24h+ Before Departure)',
        message: `${bk.passengerName} cancelled ${bk.seatsBooked} seat(s) for ${ride.fromTown} → ${ride.toTown}. Seats restored.`,
        type: 'travel_update',
        relatedId: ride.id,
        read: false,
        createdAt: now
      });
    }

    return {
      success: true,
      refundedCfa: refundCfa,
      message: `Cancelled 24h+ before departure — ${refundCfa.toLocaleString()} CFA automatically refunded to your wallet!`
    };
  }

  cancelRideAndRefund(rideId: string): { success: boolean; message: string } {
    const rides = this.getTravelRides();
    const rIdx = rides.findIndex(r => r.id === rideId);
    if (rIdx < 0) return { success: false, message: 'Ride not found.' };
    rides[rIdx].status = 'cancelled';
    this.setTravelRides(rides);

    const bookings = this.getRideBookings();
    const users = this.getUsers();
    const now = new Date().toISOString();

    const updatedBookings = bookings.map(b => {
      if (b.rideId !== rideId || (b.status !== 'escrow_held' && b.status !== 'boarded')) return b;
      const escrowCfa = b.escrowCfa ?? b.escrowSparks * 500;
      const alreadyPaidCfa = b.paidCfa ?? (b.paidSparks || 0) * 500;
      const refundCfa = Math.max(0, escrowCfa - alreadyPaidCfa);
      const p = users.find(u => u.id === b.passengerId);
      if (p && refundCfa > 0) {
        this.addTransaction({
          id: `tx_ride_ref_${Date.now()}_${p.id}`,
          walletId: p.walletId,
          userId: p.id,
          transactionType: 'REFUND',
          sparks: Math.round(refundCfa / 500),
          cfaAmount: refundCfa,
          reference: `REF-${b.boardingCode}`,
          provider: 'INTERNAL',
          status: 'COMPLETED',
          note: `Auto-refund: trip cancelled (${rides[rIdx].fromTown} → ${rides[rIdx].toTown})`,
          createdAt: now
        });
        this.addNotification({
          id: `notif_ride_ref_${Date.now()}_${p.id}`,
          userId: p.id,
          title: '↩️ Ride Cancelled & Full Escrow Refunded',
          message: `${refundCfa.toLocaleString()} CFA automatically refunded to your wallet.`,
          type: 'travel_update',
          relatedId: rideId,
          read: false,
          createdAt: now
        });
      }
      return { ...b, status: 'refunded' as const, completedAt: now };
    });

    this.setRideBookings(updatedBookings);
    return { success: true, message: 'Ride cancelled and all escrowed passenger funds automatically refunded.' };
  }

  disputeRideBooking(bookingId: string, reason: string): void {
    const bookings = this.getRideBookings();
    const updated = bookings.map(b => b.id === bookingId ? { ...b, status: 'disputed' as const, disputeReason: reason } : b);
    this.setRideBookings(updated);
    this.notifyAdminsAndApprovers('⚖️ New Travel Ride Dispute', `Booking ${bookingId} disputed: ${reason}`, bookingId);
  }

  resolveRideDispute(bookingId: string, driverPercent: number, adminName: string): { success: boolean; message: string } {
    const bookings = this.getRideBookings();
    const idx = bookings.findIndex(b => b.id === bookingId);
    if (idx < 0) return { success: false, message: 'Booking not found.' };
    const bk = bookings[idx];
    const users = this.getUsers();
    const passenger = users.find(u => u.id === bk.passengerId);
    const driver = users.find(u => u.id === bk.driverId);
    const now = new Date().toISOString();

    const escrowTotalCfa = bk.escrowCfa ?? bk.escrowSparks * 500;
    const paidSoFarCfa = bk.paidCfa ?? (bk.paidSparks || 0) * 500;
    const unpaidPoolCfa = Math.max(0, escrowTotalCfa - paidSoFarCfa);
    const driverShareCfa = Math.round((unpaidPoolCfa * driverPercent) / 100);
    const passengerRefundCfa = unpaidPoolCfa - driverShareCfa;

    if (driver && driverShareCfa > 0) {
      this.addTransaction({
        id: `tx_rdisp_d_${Date.now()}`,
        walletId: driver.walletId,
        userId: driver.id,
        transactionType: 'ESCROW_RELEASE',
        sparks: Math.round(driverShareCfa / 500),
        cfaAmount: driverShareCfa,
        reference: `RDISP-D-${Date.now().toString().slice(-5)}`,
        provider: 'INTERNAL',
        status: 'COMPLETED',
        note: `Travel dispute settlement (${driverPercent}%)`,
        createdAt: now
      });
    }
    if (passenger && passengerRefundCfa > 0) {
      this.addTransaction({
        id: `tx_rdisp_p_${Date.now()}`,
        walletId: passenger.walletId,
        userId: passenger.id,
        transactionType: 'REFUND',
        sparks: Math.round(passengerRefundCfa / 500),
        cfaAmount: passengerRefundCfa,
        reference: `RDISP-P-${Date.now().toString().slice(-5)}`,
        provider: 'INTERNAL',
        status: 'COMPLETED',
        note: `Travel dispute refund (${100 - driverPercent}%)`,
        createdAt: now
      });
    }

    bk.paidCfa = paidSoFarCfa + driverShareCfa;
    bk.paidSparks = Math.round(bk.paidCfa / 500);
    bk.status = 'completed';
    bk.completedAt = now;
    bookings[idx] = bk;
    this.setRideBookings(bookings);

    if (driverPercent === 100) {
      const rides = this.getTravelRides();
      const rIdx = rides.findIndex(r => r.id === bk.rideId);
      if (rIdx >= 0) {
        const activeBks = bookings.filter(b => b.rideId === bk.rideId && b.status !== 'refunded');
        if (activeBks.length > 0 && activeBks.every(b => (b.paidCfa ?? (b.paidSparks || 0) * 500) >= (b.escrowCfa ?? b.escrowSparks * 500))) {
          rides[rIdx].status = 'completed';
          rides[rIdx].completedAt = now;
          this.setTravelRides(rides);
        }
      }
    }

    this.addAuditLog({
      id: `log_rdisp_${Date.now()}`,
      adminId: 'admin',
      adminName,
      action: 'RESOLVE_TRAVEL_DISPUTE',
      targetType: 'ride_booking',
      targetId: bookingId,
      reason: `Split booking ${escrowTotalCfa.toLocaleString()} CFA: ${driverPercent}% driver / ${100 - driverPercent}% passenger`,
      createdAt: now
    });

    return { success: true, message: 'Travel dispute settled!' };
  }

  getTripChatMessages(rideId: string): TripChatMessage[] {
    return this.getItem<TripChatMessage[]>(STORAGE_KEYS.TRIP_CHAT_MESSAGES, [])
      .filter(m => m.rideId === rideId)
      .map(m => ({ ...m, channel: m.channel || 'forum' }));
  }

  addTripChatMessage(msg: TripChatMessage): void {
    const all = this.getItem<TripChatMessage[]>(STORAGE_KEYS.TRIP_CHAT_MESSAGES, []);
    const normalized: TripChatMessage = {
      ...msg,
      channel: msg.channel || 'forum'
    };
    all.push(normalized);
    this.setItem(STORAGE_KEYS.TRIP_CHAT_MESSAGES, all);
    void this.syncCommunityChatMessage({
      kind: 'trip',
      roomId: normalized.rideId,
      id: normalized.id,
      text: normalized.text || '',
      imageUrl: normalized.imageUrl || '',
      voiceUrl: normalized.voiceUrl || '',
      voiceDuration: normalized.voiceDuration,
      isVoiceNote: normalized.isVoiceNote,
      channel: normalized.channel,
      receiverId: normalized.recipientId,
      replyTo: normalized.replyTo,
      createdAt: normalized.createdAt
    });

    const ride = this.getTravelRides().find(r => r.id === normalized.rideId);
    const routeLabel = ride ? `${ride.fromTown} → ${ride.toTown}` : 'Ride Chat';
    const preview =
      normalized.text ||
      (normalized.isVoiceNote ? '🎙️ Voice note' : normalized.imageUrl ? '📷 Photo' : 'New message');

    if (normalized.channel === 'private') {
      const targetId =
        normalized.recipientId && normalized.recipientId !== normalized.senderId
          ? normalized.recipientId
          : ride && ride.driverId !== normalized.senderId
          ? ride.driverId
          : undefined;
      if (targetId) {
        this.addNotification({
          id: `notif_tchat_priv_${Date.now()}_${targetId}`,
          userId: targetId,
          title: `💬 Private Ride Inquiry (${routeLabel})`,
          message: `${normalized.senderName}: ${preview}`,
          type: 'travel_update',
          relatedId: normalized.rideId,
          read: false,
          createdAt: normalized.createdAt
        });
      }
    } else {
      const bookings = this.getRideBookings().filter(
        b => b.rideId === normalized.rideId && b.status !== 'refunded'
      );
      const participantIds = new Set<string>();
      if (ride?.driverId) participantIds.add(ride.driverId);
      bookings.forEach(b => participantIds.add(b.passengerId));
      participantIds.delete(normalized.senderId);

      participantIds.forEach((uid, idx) => {
        this.addNotification({
          id: `notif_tchat_frm_${Date.now()}_${idx}_${uid}`,
          userId: uid,
          title: `🚗 Ride Forum (${routeLabel})`,
          message: `${normalized.senderName}: ${preview}`,
          type: 'travel_update',
          relatedId: normalized.rideId,
          read: false,
          createdAt: normalized.createdAt
        });
      });
    }
  }

  deleteTripChatMessage(messageId: string, senderId: string): boolean {
    const all = this.getItem<TripChatMessage[]>(STORAGE_KEYS.TRIP_CHAT_MESSAGES, []);
    const target = all.find(m => m.id === messageId);
    if (!target || target.senderId !== senderId) return false;
    this.setItem(STORAGE_KEYS.TRIP_CHAT_MESSAGES, all.filter(m => m.id !== messageId));
    void this.postCommunityMessageDelete('trip', target.rideId, messageId);
    return true;
  }

  // ======================== 10. EVENT TICKETS & DAILY CREATION LIMITS ========================
  getEventTickets(): EventTicket[] {
    return this.getItem<EventTicket[]>(STORAGE_KEYS.EVENT_TICKETS, []);
  }

  setEventTickets(tickets: EventTicket[]): void {
    const before = this.getEventTickets();
    this.setItem(STORAGE_KEYS.EVENT_TICKETS, tickets);
    this.syncCollectionDiff('event_tickets', before, tickets, 'holderId');
  }

  purchaseEventTicket(event: EventItem, buyer: UserProfile): { success: boolean; message: string; ticket?: EventTicket } {
    const priceCfa = event.ticketPriceCfa ?? (event.ticketPriceSparks || 0) * 500;
    const priceSparks = Math.round(priceCfa / 500);
    if (priceCfa > 0 && this.calculateAvailableBalanceCfa(buyer.id) < priceCfa) {
      return { success: false, message: `You need ${priceCfa.toLocaleString()} CFA to buy this ticket.` };
    }
    const ticketCode = `TCK-${Math.random().toString(36).substring(2, 8).toUpperCase()}`;
    const now = new Date().toISOString();
    const ticket: EventTicket = {
      id: `tkt_${Date.now()}`,
      eventId: event.id,
      eventTitle: event.title,
      eventShareCode: event.shareCode || event.id,
      holderId: buyer.id,
      holderName: buyer.displayName,
      ticketCode,
      priceSparks,
      priceCfa,
      status: 'valid',
      purchasedAt: now
    };
    const tickets = this.getEventTickets();
    tickets.unshift(ticket);
    this.setEventTickets(tickets);

    if (priceCfa > 0) {
      this.addTransaction({
        id: `tx_tkt_buy_${Date.now()}`,
        walletId: buyer.walletId,
        userId: buyer.id,
        transactionType: 'TICKET_PURCHASE',
        sparks: priceSparks,
        cfaAmount: priceCfa,
        receiverId: event.creatorId,
        reference: ticketCode,
        provider: 'INTERNAL',
        status: 'COMPLETED',
        note: `Event ticket for "${event.title}"`,
        createdAt: now
      });
      const creator = this.getUsers().find(u => u.id === event.creatorId);
      if (creator) {
        this.addTransaction({
          id: `tx_tkt_pay_${Date.now()}`,
          walletId: creator.walletId,
          userId: creator.id,
          transactionType: 'DEPOSIT',
          sparks: priceSparks,
          cfaAmount: priceCfa,
          senderId: buyer.id,
          reference: ticketCode,
          provider: 'INTERNAL',
          status: 'COMPLETED',
          note: `Ticket sale: "${event.title}" (${buyer.displayName})`,
          createdAt: now
        });
      }
    }

    return { success: true, message: `Ticket issued: ${ticketCode}`, ticket };
  }

  verifyEventTicketCode(code: string): { valid: boolean; ticket?: EventTicket; message: string } {
    const clean = code.trim().toUpperCase();
    const tickets = this.getEventTickets();
    const idx = tickets.findIndex(t => t.ticketCode.toUpperCase() === clean);
    if (idx < 0) return { valid: false, message: 'Ticket code not found.' };
    const ticket = tickets[idx];
    if (ticket.status === 'checked_in') {
      return { valid: true, ticket, message: `Already checked in (${ticket.holderName}).` };
    }
    ticket.status = 'checked_in';
    ticket.checkedInAt = new Date().toISOString();
    tickets[idx] = ticket;
    this.setEventTickets(tickets);
    this.collectionInteract('event_tickets', ticket.id, 'checkin', { checkedInAt: ticket.checkedInAt });
    return { valid: true, ticket, message: `Valid ticket! Checked in ${ticket.holderName} for "${ticket.eventTitle}".` };
  }

  getDailyCreatedCount(userId: string, type: 'linkup' | 'event'): number {
    const startOfDay = new Date();
    startOfDay.setHours(0, 0, 0, 0);
    const cutoff = startOfDay.getTime();
    if (type === 'linkup') {
      return this.getLinkUps().filter(p => p.userId === userId && new Date(p.createdAt).getTime() >= cutoff).length;
    }
    return this.getEvents().filter(e => e.creatorId === userId && new Date(e.createdAt).getTime() >= cutoff).length;
  }

  // ======================== 11. BROADCASTS, DELEGATION & LIVE ANALYTICS ========================
  getBroadcasts(): BroadcastAnnouncement[] {
    return this.getItem<BroadcastAnnouncement[]>(STORAGE_KEYS.BROADCASTS, []);
  }

  setBroadcasts(list: BroadcastAnnouncement[]): void {
    const before = this.getBroadcasts();
    this.setItem(STORAGE_KEYS.BROADCASTS, list);
    if (typeof window === 'undefined') return;
    const me = this.getCurrentUser()?.id;
    if (!me) return;
    for (const broadcast of list) {
      if (broadcast.senderId !== me || before.some((b) => b.id === broadcast.id)) continue;
      void fetch('/api/broadcasts', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ broadcast })
      }).catch(() => undefined);
    }
  }

  markBroadcastRead(broadcastId: string, userId: string): void {
    const list = this.getBroadcasts();
    const updated = list.map(b => {
      if (b.id !== broadcastId) return b;
      if (b.readByUserIds.includes(userId)) return b;
      return { ...b, readByUserIds: [...b.readByUserIds, userId] };
    });
    this.setBroadcasts(updated);
    if (typeof window !== 'undefined' && this.getCurrentUser()?.id === userId) {
      void fetch('/api/broadcasts', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'read', id: broadcastId })
      }).catch(() => undefined);
    }
  }

  toggleBroadcastDelegate(userId: string, adminUser: UserProfile): boolean {
    const users = this.getUsers();
    const target = users.find(u => u.id === userId);
    if (!target) return false;
    const nextVal = !target.canSendBroadcasts;
    this.setItem(STORAGE_KEYS.USERS, users.map(u => u.id === userId ? { ...u, canSendBroadcasts: nextVal } : u));
    const curr = this.getCurrentUser();
    if (curr.id === userId) this.setCurrentUser({ ...curr, canSendBroadcasts: nextVal });
    this.addAuditLog({
      id: `log_bcast_del_${Date.now()}`,
      adminId: adminUser.id,
      adminName: adminUser.displayName,
      action: nextVal ? 'GRANT_BROADCAST_DELEGATE' : 'REVOKE_BROADCAST_DELEGATE',
      targetType: 'user',
      targetId: userId,
      reason: `${nextVal ? 'Delegated' : 'Revoked'} broadcast announcement permissions`,
      createdAt: new Date().toISOString()
    });
    return nextVal;
  }

  toggleKycReviewer(userId: string, adminUser: UserProfile): boolean {
    const users = this.getUsers();
    const target = users.find(u => u.id === userId);
    if (!target) return false;
    const nextVal = !target.canReviewKyc;
    this.setItem(STORAGE_KEYS.USERS, users.map(u => u.id === userId ? { ...u, canReviewKyc: nextVal } : u));
    const curr = this.getCurrentUser();
    if (curr.id === userId) this.setCurrentUser({ ...curr, canReviewKyc: nextVal });
    this.addAuditLog({
      id: `log_kyc_del_${Date.now()}`,
      adminId: adminUser.id,
      adminName: adminUser.displayName,
      action: nextVal ? 'GRANT_KYC_REVIEWER' : 'REVOKE_KYC_REVIEWER',
      targetType: 'user',
      targetId: userId,
      reason: `${nextVal ? 'Delegated' : 'Revoked'} KYC verification review permissions`,
      createdAt: new Date().toISOString()
    });
    this.addNotification({
      id: `notif_kyc_del_${Date.now()}`,
      userId,
      title: nextVal ? '🔐 KYC Reviewer Access Granted' : 'KYC Reviewer Access Revoked',
      message: nextVal
        ? 'You have been authorized to review identity (KYC) submissions in the Admin dashboard.'
        : 'Your KYC reviewer permissions have been removed by the administrator.',
      type: 'admin_alert',
      read: false,
      createdAt: new Date().toISOString()
    });
    return nextVal;
  }

  setUserAccountStatus(userId: string, status: 'active' | 'suspended' | 'banned', adminUser: UserProfile, reason?: string): void {
    const users = this.getUsers().map(u => u.id === userId ? { ...u, status, suspensionReason: reason } : u);
    this.setItem(STORAGE_KEYS.USERS, users);
    this.addAuditLog({
      id: `log_usr_stat_${Date.now()}`,
      adminId: adminUser.id,
      adminName: adminUser.displayName,
      action: `SET_USER_${status.toUpperCase()}`,
      targetType: 'user',
      targetId: userId,
      reason: reason || `Account status set to ${status}`,
      createdAt: new Date().toISOString()
    });
  }

  recordHeartbeat(userId: string, currentPage: string): void {
    const beats = this.getItem<ActivityHeartbeat[]>(STORAGE_KEYS.HEARTBEATS, []);
    const now = new Date().toISOString();
    const idx = beats.findIndex(b => b.userId === userId);
    if (idx >= 0) {
      beats[idx] = { ...beats[idx], currentPage, lastBeatAt: now };
    } else {
      beats.push({ userId, currentPage, lastBeatAt: now, sessionStartAt: now });
    }
    this.setItem(STORAGE_KEYS.HEARTBEATS, beats);

    // Update persisted lastSeenAt for offline fallback display
    const users = this.getUsers();
    const uIdx = users.findIndex(u => u.id === userId);
    if (uIdx >= 0) {
      const prevSeen = users[uIdx].lastSeenAt ? new Date(users[uIdx].lastSeenAt).getTime() : 0;
      if (Date.now() - prevSeen > 20000) {
        users[uIdx] = { ...users[uIdx], lastSeenAt: now };
        this.setItem(STORAGE_KEYS.USERS, users);
        // Persist server-side too so other devices show the exact last-seen time.
        if (typeof fetch !== 'undefined' && this.getCurrentUser().id === userId) {
          void fetch('/api/presence', {
            method: 'POST',
            credentials: 'same-origin',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ page: currentPage })
          }).catch(() => undefined);
        }
        const curr = this.getCurrentUser();
        if (curr.id === userId) {
          this.setItem(STORAGE_KEYS.CURRENT_USER, { ...curr, lastSeenAt: now });
        }
      }
    }
  }

  recordPageVisit(page: string, durationSeconds: number): void {
    const stats = this.getItem<PageTrafficStat[]>(STORAGE_KEYS.PAGE_TRAFFIC, []);
    const idx = stats.findIndex(s => s.page === page);
    if (idx >= 0) {
      stats[idx] = {
        page,
        visits: stats[idx].visits + 1,
        totalDurationSeconds: stats[idx].totalDurationSeconds + Math.max(1, Math.round(durationSeconds))
      };
    } else {
      stats.push({ page, visits: 1, totalDurationSeconds: Math.max(1, Math.round(durationSeconds)) });
    }
    this.setItem(STORAGE_KEYS.PAGE_TRAFFIC, stats);
    if (typeof window !== 'undefined') {
      void fetch('/api/page-view', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ page, durationSeconds: Math.max(1, Math.round(durationSeconds)) })
      }).catch(() => undefined);
    }
  }

  getLiveAnalytics(): {
    activeUsersLast90s: ActivityHeartbeat[];
    pageTraffic: PageTrafficStat[];
  } {
    const cutoff = Date.now() - 90 * 1000;
    const beats = this.getItem<ActivityHeartbeat[]>(STORAGE_KEYS.HEARTBEATS, []);
    const active = beats.filter(b => new Date(b.lastBeatAt).getTime() >= cutoff);
    const pageTraffic = this.getItem<PageTrafficStat[]>(STORAGE_KEYS.PAGE_TRAFFIC, []);
    return { activeUsersLast90s: active, pageTraffic };
  }

  // ======================== 12. INTL WALLET CONFIG, WELCOME MSG & ADMIN SUPPORT CHAT ========================
  getIntlPaymentConfig(): IntlPaymentConfig {
    return this.getItem<IntlPaymentConfig>(STORAGE_KEYS.INTL_PAYMENT_CONFIG, DEFAULT_INTL_PAYMENT_CONFIG);
  }

  setIntlPaymentConfig(cfg: IntlPaymentConfig): void {
    this.setItem(STORAGE_KEYS.INTL_PAYMENT_CONFIG, cfg);
  }

  getWelcomeMessageConfig(): WelcomeMessageConfig {
    return this.getItem<WelcomeMessageConfig>(STORAGE_KEYS.WELCOME_MESSAGE_CONFIG, DEFAULT_WELCOME_CONFIG);
  }

  setWelcomeMessageConfig(cfg: WelcomeMessageConfig): void {
    this.setItem(STORAGE_KEYS.WELCOME_MESSAGE_CONFIG, cfg);
  }

  deliverWelcomeMessageToNewUser(user: UserProfile): void {
    const cfg = this.getWelcomeMessageConfig();
    if (!cfg.enabled) return;
    const isFr = user.preferredLanguage === 'fr';
    const title = isFr ? cfg.titleFr : cfg.titleEn;
    const body = isFr ? cfg.messageFr : cfg.messageEn;
    const now = new Date().toISOString();

    this.addNotification({
      id: `notif_welcome_${Date.now()}_${user.id}`,
      userId: user.id,
      title,
      message: body,
      type: 'admin_welcome',
      read: false,
      createdAt: now
    });

  }

  getAdminSupportMessages(threadUserId?: string): AdminSupportMessage[] {
    const all = this.getItem<AdminSupportMessage[]>(STORAGE_KEYS.ADMIN_SUPPORT_MESSAGES, []);
    return threadUserId ? all.filter(m => m.threadUserId === threadUserId) : all;
  }

  addAdminSupportMessage(msg: AdminSupportMessage): void {
    const all = this.getAdminSupportMessages();
    all.push(msg);
    this.setItem(STORAGE_KEYS.ADMIN_SUPPORT_MESSAGES, all);
    // Server is the source of truth now (it push-notifies the other side).
    void this.syncSupportMessageToServer(msg);
  }

  private async syncSupportMessageToServer(msg: AdminSupportMessage): Promise<void> {
    try {
      const imageUrl = msg.imageUrl ? await this.uploadIfNeeded(msg.imageUrl) : '';
      const voiceUrl = msg.voiceUrl ? await this.uploadIfNeeded(msg.voiceUrl) : '';
      await fetch('/api/support', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: msg.id,
          threadUserId: msg.threadUserId,
          text: msg.text || '',
          imageUrl,
          voiceUrl,
          voiceDuration: msg.voiceDuration,
          replyTo: msg.replyTo,
          createdAt: msg.createdAt
        })
      });
    } catch {
      // Offline: local copy stays until the next support hydration/migration.
    }
  }

  async hydrateSupportChat(threadUserId: string): Promise<AdminSupportMessage[]> {
    try {
      const response = await fetch(
        `/api/support?threadUserId=${encodeURIComponent(threadUserId)}`,
        { credentials: 'same-origin', cache: 'no-store' }
      );
      if (response.ok) {
        const data = await response.json().catch(() => ({}));
        if (Array.isArray(data?.messages)) {
          if (data.messages.length) this.mergeIntoKey(STORAGE_KEYS.ADMIN_SUPPORT_MESSAGES, data.messages);
          if (!this.supportMigrationDone) {
            this.supportMigrationDone = true;
            const me = this.getCurrentUser()?.id;
            const mine = this.getAdminSupportMessages(threadUserId)
              .filter((m) => m.senderId === me)
              .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
            const serverIds = new Set(data.messages.map((m: AdminSupportMessage) => m.id));
            for (const msg of mine) {
              if (!serverIds.has(msg.id)) await this.syncSupportMessageToServer(msg);
            }
          }
        }
      }
    } catch {
      // Keep local support messages.
    }
    return this.getAdminSupportMessages(threadUserId);
  }

  deleteAdminSupportMessage(messageId: string, requesterId: string): boolean {
    const all = this.getAdminSupportMessages();
    const target = all.find(m => m.id === messageId);
    if (!target || target.senderId !== requesterId) return false;
    this.setItem(STORAGE_KEYS.ADMIN_SUPPORT_MESSAGES, all.filter(m => m.id !== messageId));
    if (typeof window !== 'undefined') {
      void fetch('/api/support', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'delete', messageId })
      }).catch(() => undefined);
    }
    return true;
  }

  getAdminSupportThreads(): { userId: string; userName: string; userPhoto: string; lastMessage: AdminSupportMessage }[] {
    const all = this.getAdminSupportMessages();
    const users = this.getUsers();
    const byThread: Record<string, AdminSupportMessage[]> = {};
    all.forEach(m => {
      if (!byThread[m.threadUserId]) byThread[m.threadUserId] = [];
      byThread[m.threadUserId].push(m);
    });
    return Object.entries(byThread)
      .map(([uid, msgs]) => {
        const sorted = [...msgs].sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
        const u = users.find(usr => usr.id === uid);
        return {
          userId: uid,
          userName: u?.displayName || sorted[0].senderName || 'Member',
          userPhoto: u?.profilePicture || 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=200&auto=format&fit=crop&q=80',
          lastMessage: sorted[0]
        };
      })
      .sort((a, b) => new Date(b.lastMessage.createdAt).getTime() - new Date(a.lastMessage.createdAt).getTime());
  }
}

// Play audio notification chime using Web Audio API
export function playChimeSound(): void {
  try {
    const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;
    
    // First tone
    const osc1 = ctx.createOscillator();
    const gain1 = ctx.createGain();
    osc1.type = 'sine';
    osc1.frequency.setValueAtTime(587.33, now); // D5
    gain1.gain.setValueAtTime(0.18, now);
    gain1.gain.exponentialRampToValueAtTime(0.001, now + 0.25);
    osc1.connect(gain1);
    gain1.connect(ctx.destination);
    osc1.start(now);
    osc1.stop(now + 0.25);

    // Second chime tone
    const osc2 = ctx.createOscillator();
    const gain2 = ctx.createGain();
    osc2.type = 'sine';
    osc2.frequency.setValueAtTime(880, now + 0.12); // A5
    gain2.gain.setValueAtTime(0.22, now + 0.12);
    gain2.gain.exponentialRampToValueAtTime(0.001, now + 0.45);
    osc2.connect(gain2);
    gain2.connect(ctx.destination);
    osc2.start(now + 0.12);
    osc2.stop(now + 0.45);
  } catch (e) {
    // Audio context may require user interaction
  }
}

// Fire system browser desktop notification (works even if user is on another tab/window)
export function triggerBrowserNotification(title: string, body: string): void {
  try {
    playChimeSound();
  } catch (e) {}

  if (typeof window === 'undefined' || !('Notification' in window)) {
    return;
  }

  if (Notification.permission === 'granted') {
    try {
      new Notification(title, {
        body,
        icon: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=100&auto=format&fit=crop&q=80',
        tag: `judmispark-${Date.now()}`
      });
    } catch (e) {
      console.warn('Browser notification error:', e);
    }
  } else if (Notification.permission !== 'denied') {
    Notification.requestPermission().then(perm => {
      if (perm === 'granted') {
        try {
          new Notification(title, {
            body,
            icon: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=100&auto=format&fit=crop&q=80',
            tag: `judmispark-${Date.now()}`
          });
        } catch (e) {}
      }
    });
  }
}

export const storage = new StorageManager();
