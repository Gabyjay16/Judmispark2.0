import React, { useState, useEffect, useRef } from 'react';
import {
  UserProfile,
  MatchConversation,
  InAppNotification,
  BroadcastAnnouncement
} from './types';
import { storage, hasVipAccess } from './utils/storage';
import { realtime } from './utils/realtime';
import { pushNotifications } from './utils/pushNotifications';
import { notificationService } from './utils/notificationService';
import { useVisualViewportVar } from './utils/viewport';
import { formatMoney } from './utils/currency';
import { useTranslation } from './utils/i18n';
import { DiscoverView } from './components/DiscoverView';
import { MatchView } from './components/MatchView';
import { LinkUpView } from './components/LinkUpView';
import { TalkView } from './components/TalkView';
import { EventsView } from './components/EventsView';
import { LifestylePagesView } from './components/LifestylePagesView';
import { ProfileCompletionGate } from './components/ProfileCompletionGate';
import { RoommateView } from './components/RoommateView';
import { SharedLinkAuthGate } from './components/SharedLinkAuthGate';
import { NotificationConsentBanner } from './components/NotificationConsentBanner';
import { JobsServicesView } from './components/JobsServicesView';
import { TravelView } from './components/TravelView';
import { WalletView, WalletTabType } from './components/WalletView';
import { DjangiView } from './components/DjangiView';
import { notificationGroupKey, peerIdFromGroupKey } from './utils/notificationGrouping';
import { ProfileView } from './components/ProfileView';
import { AdminView } from './components/AdminView';
import { ChatModal } from './components/ChatModal';
import { WebRTCCallModal } from './components/WebRTCCallModal';
import { RegistrationModal } from './components/RegistrationModal';
import { GoogleRegistrationModal } from './components/GoogleRegistrationModal';
import { VoiceReportModal } from './components/VoiceReportModal';
import { GiftSparkModal } from './components/GiftSparkModal';
import { ProfileDetailModal } from './components/ProfileDetailModal';
import { NotificationsModal } from './components/NotificationsModal';
import { ReferralPromoModal } from './components/ReferralPromoModal';
import { LandingHomeView } from './components/LandingHomeView';
import { KYCVerificationModal } from './components/KYCVerificationModal';
import { PlatformSupportChatModal } from './components/PlatformSupportChatModal';
import {
  Flame,
  MessageCircle,
  Zap,
  HeartHandshake,
  Calendar,
  Bell,
  ShieldAlert,
  Sparkles,
  Briefcase,
  Car,
  X,
  Radio,
  CheckCircle2,
  ArrowLeft,
  Wallet
} from 'lucide-react';

type ActiveTab =
  | 'discover'
  | 'matches'
  | 'linkup'
  | 'talk'
  | 'events'
  | 'lifestyle'
  | 'roommate'
  | 'jobs'
  | 'travel'
  | 'wallet'
  | 'djangi'
  | 'profile'
  | 'admin';

const LIFESTYLE_SUB_TABS: ActiveTab[] = ['linkup', 'travel', 'talk', 'roommate'];

const GUEST_VIEW_USER: UserProfile = {
  id: 'guest_visitor',
  walletId: 'GUEST-000000',
  fullName: 'Guest Visitor',
  displayName: 'Guest',
  username: 'guest',
  phoneNumber: '+237 600000000',
  dateOfBirth: '2000-01-01',
  age: 24,
  gender: 'female',
  genderPreference: 'everyone',
  preferredLanguage: 'en',
  nationality: 'Cameroon',
  countryCode: 'CM',
  currency: 'XAF',
  town: 'Bamenda',
  bio: '',
  interests: [],
  relationshipIntention: 'Friendship',
  registrationVoiceUrl: '',
  registrationVoiceDuration: 0,
  registrationVoiceDate: new Date().toISOString(),
  profilePicture:
    'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=300&auto=format&fit=crop&q=80',
  photos: [],
  isVerified: false,
  isPremium: false,
  referralCode: 'GUEST0',
  registrationTier: 'simple',
  role: 'user',
  status: 'active',
  createdAt: new Date().toISOString()
};

const VALID_ACTIVE_TABS: ActiveTab[] = [
  'discover',
  'matches',
  'linkup',
  'talk',
  'events',
  'lifestyle',
  'roommate',
  'jobs',
  'travel',
  'wallet',
  'djangi',
  'profile',
  'admin'
];

const readSavedActiveTab = (): ActiveTab => {
  if (typeof window === 'undefined') return 'discover';
  const hash = window.location.hash;
  if (hash.startsWith('#tab=')) {
    const candidate = hash.slice(5) as ActiveTab;
    if (VALID_ACTIVE_TABS.includes(candidate)) return candidate;
  }
  return 'discover';
};

const readSavedWalletTab = (): WalletTabType => {
  return 'overview';
};

const readSavedGuestView = (): 'home' | 'travel' | 'jobs' => {
  return 'home';
};

// Shared deep links (jobs, services, events, groups, posts, rides, rooms...)
// require Google sign-up before the linked content is shown to non-members.
function detectSharedLink(): { label: string; href: string } | null {
  if (typeof window === 'undefined') return null;
  const { pathname, search, hash } = window.location;
  const params = new URLSearchParams(search);
  const href = `${pathname}${search}${hash}`;
  if (params.has('job') || params.has('listing')) return { label: 'Shared Job / Service', href };
  if (params.has('group')) return { label: 'Shared Djangi Group', href };
  if (/^\/(event|ticket)\/[A-Za-z0-9_-]+/.test(pathname) || params.has('event') || params.has('ticket')) {
    return { label: 'Shared Event', href };
  }
  if (['post', 'ride', 'trip', 'room', 'page', 'invite'].some((k) => params.has(k))) {
    return { label: 'Shared Content', href };
  }
  return null;
}

export default function App() {
  // Track the visual viewport (keyboard-aware) into --app-vh so pages,
  // chats and form overlays shrink above the on-screen keyboard.
  useVisualViewportVar();
  const { lang, setLanguage, t } = useTranslation();

  const [currentUser, setCurrentUser] = useState<UserProfile>(GUEST_VIEW_USER);
  const [isLoggedIn, setIsLoggedIn] = useState<boolean>(false);
  const [sharedLinkGate, setSharedLinkGate] = useState<{ label: string; href: string } | null>(null);
  const [sharedAuthError, setSharedAuthError] = useState<string | null>(null);
  const [accountStateHydrated, setAccountStateHydrated] = useState(false);
  const pendingShareHrefRef = useRef<string | null>(null);
  // Captured on first render before the tab-routing effect strips query params.
  const initialNotificationUrlRef = useRef<string | null>(
    typeof window !== 'undefined' &&
      /[?&](?:threadId|conversation|eventChat|job|listing|group|post|ride)=/.test(window.location.search)
      ? window.location.href
      : null
  );
  const [guestBrowseView, setGuestBrowseView] = useState<'home' | 'travel' | 'jobs'>(readSavedGuestView);
  const [activeTab, setActiveTabState] = useState<ActiveTab>(readSavedActiveTab);
  const [walletInitialTab, setWalletInitialTabState] = useState<WalletTabType>(readSavedWalletTab);

  // Modals state
  const [registrationModal, setRegistrationModal] = useState(false);
  const [googleRegistrationOpen, setGoogleRegistrationOpen] = useState(false);
  const [isReferralPromoOpen, setIsReferralPromoOpen] = useState(false);
  const [isKYCOpen, setIsKYCOpen] = useState(false);
  const [isSupportChatOpen, setIsSupportChatOpen] = useState(false);
  // Set when an admin taps a "user messaging admin" support notification, so
  // AdminView opens the Support Inbox with that member's thread.
  const [adminSupportThread, setAdminSupportThread] = useState<{ userId: string; userName: string } | null>(null);
  const [activeChat, setActiveChat] = useState<{
    conversation: MatchConversation;
    otherUser: UserProfile;
  } | null>(null);

  const [activeProfileDetail, setActiveProfileDetail] = useState<UserProfile | null>(null);
  const [activeVoiceReport, setActiveVoiceReport] = useState<{
    reportedUser: UserProfile;
    conversation?: MatchConversation;
  } | null>(null);

  const [activeGiftUser, setActiveGiftUser] = useState<UserProfile | null>(null);
  const [isNotificationsOpen, setIsNotificationsOpen] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [activeBroadcast, setActiveBroadcast] = useState<BroadcastAnnouncement | null>(null);
  const [activeCall, setActiveCall] = useState<{
    mode: 'outgoing' | 'incoming';
    peerUser: UserProfile;
    callType: 'audio' | 'video';
    callId: string;
    conversationId: string;
    initialOffer?: RTCSessionDescriptionInit;
    autoAnswer?: boolean;
  } | null>(null);

  // Deep linking state
  const [talkInitialPostId, setTalkInitialPostId] = useState<string | null>(null);
  const [eventsInitialEventId, setEventsInitialEventId] = useState<string | null>(null);
  const [eventsInitialEventCode, setEventsInitialEventCode] = useState<string | null>(null);
  const [eventsInitialTicketCode, setEventsInitialTicketCode] = useState<string | null>(null);
  const [travelInitialRideId, setTravelInitialRideId] = useState<string | null>(null);
  const [jobsInitialJobId, setJobsInitialJobId] = useState<string | null>(null);
  const [jobsInitialThreadId, setJobsInitialThreadId] = useState<string | null>(null);
  const [lifestyleInitialThreadId, setLifestyleInitialThreadId] = useState<string | null>(null);
  const [eventsChatRoomId, setEventsChatRoomId] = useState<string | null>(null);
  const pendingSharedJobIdRef = useRef<string | null>(null);
  const [djangiInitialGroupCode, setDjangiInitialGroupCode] = useState<string | null>(null);
  const pendingGroupCodeRef = useRef<string | null>(null);

  // App metrics
  const [balanceCfa, setBalanceCfa] = useState<number>(0);
  const [notifications, setNotifications] = useState<InAppNotification[]>([]);
  const [unreadCount, setUnreadCount] = useState<number>(0);

  const tabEnterTimeRef = useRef<number>(Date.now());
  const prevTabRef = useRef<ActiveTab>(activeTab);
  const tabHistoryRef = useRef<ActiveTab[]>([activeTab]);
  const isLoggedInRef = useRef<boolean>(isLoggedIn);
  const activeTabRef = useRef<ActiveTab>(activeTab);
  const guestBrowseViewRef = useRef(guestBrowseView);
  const modalsStateRef = useRef({
    activeChat: false,
    activeProfileDetail: false,
    activeVoiceReport: false,
    activeGiftUser: false,
    isNotificationsOpen: false,
    isKYCOpen: false,
    isSupportChatOpen: false,
    isReferralPromoOpen: false,
    registrationOpen: false
  });

  useEffect(() => {
    isLoggedInRef.current = isLoggedIn;
  }, [isLoggedIn]);

  useEffect(() => {
    activeTabRef.current = activeTab;
    if (typeof window !== 'undefined' && isLoggedIn) {
      const targetHash = `#tab=${activeTab}`;
      if (window.location.hash !== targetHash && !window.location.pathname.match(/^\/(event|ticket)\//)) {
        try {
          window.history.replaceState({ judmiApp: true, tab: activeTab }, '', `${window.location.pathname}${window.location.search}${targetHash}`);
        } catch {
          // Ignore history error
        }
      }
    }
  }, [activeTab, isLoggedIn]);

  useEffect(() => {
    guestBrowseViewRef.current = guestBrowseView;
  }, [guestBrowseView]);

  const setActiveTab = (nextTab: ActiveTab) => {
    setActiveTabState((prev) => {
      if (prev !== nextTab) {
        tabHistoryRef.current = [...tabHistoryRef.current.slice(-14), nextTab];
        if (typeof window !== 'undefined' && isLoggedInRef.current) {
          try {
            window.history.pushState({ judmiApp: true, tab: nextTab }, '', `${window.location.pathname}${window.location.search}#tab=${nextTab}`);
          } catch {
            // Ignore
          }
        }
      }
      return nextTab;
    });
  };

  const setWalletInitialTab = (nextWalletTab: WalletTabType) => {
    setWalletInitialTabState(nextWalletTab);
  };

  useEffect(() => {
    modalsStateRef.current = {
      activeChat: Boolean(activeChat),
      activeProfileDetail: Boolean(activeProfileDetail),
      activeVoiceReport: Boolean(activeVoiceReport),
      activeGiftUser: Boolean(activeGiftUser),
      isNotificationsOpen,
      isKYCOpen,
      isSupportChatOpen,
      isReferralPromoOpen,
      registrationOpen: registrationModal || googleRegistrationOpen
    };
  }, [
    activeChat,
    activeProfileDetail,
    activeVoiceReport,
    activeGiftUser,
    isNotificationsOpen,
    isKYCOpen,
    isSupportChatOpen,
    isReferralPromoOpen,
    registrationModal,
    googleRegistrationOpen
  ]);

  // Prevent browser/device Back button from logging out the user
  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      window.history.replaceState({ judmiApp: true, tab: activeTabRef.current }, '');
      window.history.pushState({ judmiApp: true, tab: activeTabRef.current }, '');
    } catch {
      // Ignore
    }

    const handlePopState = () => {
      const m = modalsStateRef.current;
      // Close any open modal first before changing tab, and never log out
      if (m.registrationOpen) {
        setRegistrationModal(false);
      } else if (googleRegistrationOpen) {
        setGoogleRegistrationOpen(false);
      } else if (m.activeVoiceReport) {
        setActiveVoiceReport(null);
      } else if (m.activeGiftUser) {
        setActiveGiftUser(null);
      } else if (m.activeProfileDetail) {
        setActiveProfileDetail(null);
      } else if (m.activeChat) {
        setActiveChat(null);
      } else if (m.isNotificationsOpen) {
        setIsNotificationsOpen(false);
      } else if (m.isKYCOpen) {
        setIsKYCOpen(false);
      } else if (m.isSupportChatOpen) {
        setIsSupportChatOpen(false);
      } else if (m.isReferralPromoOpen) {
        setIsReferralPromoOpen(false);
      } else if (!isLoggedInRef.current && guestBrowseViewRef.current !== 'home') {
        setGuestBrowseView('home');
      } else if (isLoggedInRef.current) {
        if (tabHistoryRef.current.length > 1) {
          tabHistoryRef.current.pop();
          const prevTab = tabHistoryRef.current[tabHistoryRef.current.length - 1] || 'discover';
          setActiveTabState(prevTab);
        }
        setIsLoggedIn(true);
      }

      // Re-anchor history guard so subsequent Back presses also stay safely inside the app
      try {
        window.history.pushState({ judmiApp: true, tab: activeTabRef.current }, '');
      } catch {
        // Ignore
      }
    };

    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage((cur) => (cur === msg ? null : cur)), 3500);
  };

  // Reliably clear server notifications once seen. Failed POSTs are queued and
  // retried on resume/reconnect so a seen notification can never reappear.
  const pendingReadMarksRef = useRef<Record<string, unknown>[]>([]);
  const flushReadMarks = () => {
    const pending = pendingReadMarksRef.current.splice(0);
    for (const body of pending) {
      void fetch('/api/push/read', {
        method: 'POST', credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body)
      }).then((r) => {
        if (!r.ok) pendingReadMarksRef.current.push(body);
      }).catch(() => {
        pendingReadMarksRef.current.push(body);
      });
    }
  };
  const markReadReliable = (body: Record<string, unknown>) => {
    pendingReadMarksRef.current.push(body);
    flushReadMarks();
  };

  const syncWalletBalanceFromServer = async (user: UserProfile) => {
    if (!user?.id || user.id === 'guest_visitor') {
      setBalanceCfa(0);
      return;
    }
    try {
      // Upload any device-only in-app purchases (e.g. 500 CFA travel access,
      // 25 CFA online-alert bell) so the server ledger — and therefore phone
      // and PC — agree on the same available balance.
      await storage.syncLocalWalletCharges();
      const response = await fetch('/api/wallet/summary', {
        credentials: 'same-origin',
        cache: 'no-store'
      });
      if (!response.ok) return;
      const summary = await response.json().catch(() => null);
      if (!summary) return;
      // The session cookie already scopes this endpoint to the signed-in
      // account. A stale local walletId must never make us discard the server
      // ledger â€” that left each device showing its own local arithmetic.
      if (summary.walletId && user.walletId && summary.walletId !== user.walletId) {
        storage.setCurrentUser({ ...user, walletId: summary.walletId });
      }
      storage.setServerWalletSummary(user.id, summary);
      setBalanceCfa(storage.calculateAvailableBalanceCfa(user.id));
    } catch {
      // Keep last known balance if network check fails.
    }
  };

  const refreshData = (suppliedUser?: UserProfile) => {
    const user = suppliedUser || storage.getCurrentUser();
    storage.setCurrentUser(user);
    setCurrentUser(user);
    const loggedIn = Boolean(suppliedUser?.id || isLoggedInRef.current);
    if (loggedIn) {
      storage.checkAndNotifyDueAllowances(user.id);
      setBalanceCfa(storage.calculateAvailableBalanceCfa(user.id));
      void syncWalletBalanceFromServer(user);
    } else {
      setBalanceCfa(0);
    }

    const notifs = storage.getUserNotifications(user.id);
    setNotifications(notifs);
    // Badge counts unread *groups* (Facebook-style): ten messages from one
    // conversation are one notification, not ten.
    const unreadGroups = new Set(
      notifs.filter((n) => !n.read).map(notificationGroupKey)
    );
    setUnreadCount(unreadGroups.size);

    const now = Date.now();
    const unreadBroadcast = storage
      .getBroadcasts()
      .find(
        (b) =>
          new Date(b.expiresAt).getTime() > now &&
          (b.targetTown === 'All' || b.targetTown === user.town) &&
          !b.readByUserIds.includes(user.id)
      );
    if (unreadBroadcast) {
      setActiveBroadcast(unreadBroadcast);
    }
  };

  useEffect(() => {
    let cancelled = false;
    const shared = detectSharedLink();
    if (shared) {
      pendingShareHrefRef.current = shared.href;
      setSharedLinkGate(shared);
    }
    void fetch('/api/auth/session', { credentials: 'same-origin', cache: 'no-store' })
      .then(async (response) => {
        const data = await response.json().catch(() => ({}));
        if (cancelled || !response.ok || !data?.authenticated || !data?.user?.id) return;
        const user = data.user as UserProfile;
        setCurrentUser(user);
        setIsLoggedIn(true);
        setSharedLinkGate(null);
        if (user.preferredLanguage) setLanguage(user.preferredLanguage);
        refreshData(user);

        // Notifications are hydrated by the single authoritative
        // storage.hydrateNotifications() path in the login effect below. This
        // duplicate fetch used different relatedId rules and re-imported rows
        // with read_at=NULL as unread on every refresh.
      })
      .catch(() => {
        // Stay in guest mode if session verification is unavailable.
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const needsProfileCompletion =
    isLoggedIn && Boolean(currentUser.googleSub) && currentUser.profileCompleted !== true;

  const handleSharedGoogleCredential = async (credential: string) => {
    setSharedAuthError(null);
    try {
      const response = await fetch('/api/auth/google', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ credential, language: lang, referralCode: new URLSearchParams(window.location.search).get('ref') || '' })
      });
      const data = await response.json().catch(() => ({}));
      const user = data?.user as UserProfile | undefined;
      if (!response.ok || !user?.id || !data?.authenticated) {
        setSharedAuthError(data?.error || (lang === 'fr' ? 'Connexion Google impossible.' : 'Google sign-in failed.'));
        return;
      }
      setCurrentUser(user);
      setIsLoggedIn(true);
      setSharedLinkGate(null);
      if (user.preferredLanguage) setLanguage(user.preferredLanguage);
      refreshData(user);
      const incomplete = data?.needsProfileCompletion === true ||
        (Boolean(user.googleSub) && user.profileCompleted !== true);
      if (!incomplete && pendingShareHrefRef.current) {
        window.location.replace(pendingShareHrefRef.current);
      }
    } catch {
      setSharedAuthError(lang === 'fr' ? 'Erreur r?seau lors de la connexion Google.' : 'Network error during Google sign-in.');
    }
  };

  // Guest Google signup: auth first, then ProfileCompletionGate collects the
  // required real photo and town. Full registration for Match comes afterwards.
  const handleGuestGoogleCredential = async (credential: string) => {
    try {
      const response = await fetch('/api/auth/google', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          credential,
          language: lang,
          referralCode: new URLSearchParams(window.location.search).get('ref') || ''
        })
      });
      const data = await response.json().catch(() => ({}));
      const user = data?.user as UserProfile | undefined;
      if (!response.ok || !user?.id || !data?.authenticated) return;
      setCurrentUser(user);
      setIsLoggedIn(true);
      setGoogleRegistrationOpen(false);
      if (user.preferredLanguage) setLanguage(user.preferredLanguage);
      refreshData(user);
      if (pendingSharedJobIdRef.current) {
        setJobsInitialJobId(pendingSharedJobIdRef.current);
        pendingSharedJobIdRef.current = null;
        setActiveTab('jobs');
      } else if (pendingGroupCodeRef.current) {
        setDjangiInitialGroupCode(pendingGroupCodeRef.current);
        pendingGroupCodeRef.current = null;
        setActiveTab('djangi');
      } else {
        setActiveTab('discover');
      }
      setGuestBrowseView('home');
    } catch {
      // GoogleRegistrationModal shows the error state on failure.
    }
  };

  const handleProfileCompletion = (user: UserProfile) => {
    storage.setCurrentUser(user);
    setCurrentUser(user);
    refreshData(user);
    if (pendingShareHrefRef.current) {
      window.location.replace(pendingShareHrefRef.current);
    }
  };

  // Show the 150 CFA referral popup once right after a new member registers,
  // only while the admin has the referral payment program switched on.
  useEffect(() => {
    if (!isLoggedIn || !accountStateHydrated || currentUser.id === GUEST_VIEW_USER.id) return;
    const localSeenKey = `judmispark_referral_popup_seen_${currentUser.id}`;
    let locallySeen = false;
    try { locallySeen = localStorage.getItem(localSeenKey) === '1'; } catch { /* ignore */ }
    if (locallySeen || storage.hasUserSeenReferralPromo(currentUser.id)) return;
    const created = new Date(currentUser.createdAt || 0).getTime();
    if (!created || Date.now() - created > 15 * 60 * 1000) return;
    try { localStorage.setItem(localSeenKey, '1'); } catch { /* ignore */ }
    storage.markUserSeenReferralPromo(currentUser.id);
    void fetch('/api/referrals', { credentials: 'same-origin', cache: 'no-store' })
      .then((r) => r.ok ? r.json() : null)
      .then((data) => { if (data?.enabled === true) setIsReferralPromoOpen(true); })
      .catch(() => undefined);
  }, [isLoggedIn, accountStateHydrated, currentUser.id]);

  const logoutFromServer = async () => {
    try {
      const response = await fetch('/api/auth/session', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: '{}'
      });
      if (!response.ok) throw new Error('logout_failed');
      realtime.disconnect();
      storage.logoutUser();
      setIsLoggedIn(false);
      setCurrentUser(GUEST_VIEW_USER);
      setGuestBrowseView('home');
      setBalanceCfa(0);
    } catch {
      showToast(lang === 'fr' ? 'Impossible de terminer la session. RÃ©essayez.' : 'Could not end the session. Please try again.');
    }
  };

  useEffect(() => {
    if (typeof window !== 'undefined') {
      const path = window.location.pathname;
      const params = new URLSearchParams(window.location.search);
      const tabParam = params.get('tab');
      const hasTabDeepLink = Boolean(tabParam && VALID_ACTIVE_TABS.includes(tabParam as ActiveTab));
      if (hasTabDeepLink) {
        // Push/notification links such as /?tab=lifestyle open that tab.
        setActiveTabState(tabParam as ActiveTab);
        try {
          window.history.replaceState(
            { judmiApp: true, tab: tabParam },
            '',
            `${window.location.pathname}#tab=${tabParam}`
          );
        } catch {
          // Ignore history errors
        }
      }
      const evtMatch = path.match(/^\/event\/([A-Za-z0-9_-]+)/);
      const tktMatch = path.match(/^\/ticket\/([A-Za-z0-9_-]+)/);
      const groupCode = params.get('group');
      const jobId = params.get('job') || params.get('listing');
      if (hasTabDeepLink) {
        // Already routed above.
      } else if (groupCode) {
        // Shared Djangi invite: resolve the group by share code; guests see a
        // preview and can register, then return to the same group.
        setDjangiInitialGroupCode(groupCode);
        pendingGroupCodeRef.current = groupCode;
        setActiveTabState('djangi');
        if (isLoggedInRef.current) {
          try {
            window.history.replaceState({ judmiApp: true }, '', window.location.pathname);
          } catch { /* ignore */ }
        }
      } else if (jobId) {
        // Shared job link: guests see the card read-only, signed-in users can
        // apply. The job list hydrates from the public D1 endpoint.
        setJobsInitialJobId(jobId);
        pendingSharedJobIdRef.current = jobId;
        setActiveTabState('jobs');
        setGuestBrowseView('jobs');
        if (isLoggedInRef.current) {
          try {
            window.history.replaceState({ judmiApp: true }, '', window.location.pathname);
          } catch { /* ignore */ }
        }
      } else if (evtMatch) {
        setEventsInitialEventCode(evtMatch[1]);
        setActiveTabState('events');
      } else if (tktMatch) {
        setEventsInitialTicketCode(tktMatch[1]);
        setActiveTabState('events');
      } else if (params.has('transId') || params.has('orderId')) {
        setWalletInitialTabState('buy');
        setActiveTabState('wallet');
        try {
          window.history.replaceState({ judmiApp: true, tab: 'wallet' }, '', `${window.location.pathname}#tab=wallet`);
        } catch {
          // Ignore history error
        }
      }
    }

    refreshData();
    const unsubscribe = storage.onNotificationAdded(() => refreshData());
    const handleHydrated = () => { setAccountStateHydrated(true); refreshData(); };
    window.addEventListener('judmispark_storage_hydrated', handleHydrated);
    window.addEventListener('judmispark_wallet_updated', handleHydrated);

    return () => {
      unsubscribe();
      window.removeEventListener('judmispark_storage_hydrated', handleHydrated);
      window.removeEventListener('judmispark_wallet_updated', handleHydrated);
    };
  }, []);

  useEffect(() => {
    if (isLoggedIn) {
      void notificationService.loadSettings();
      void notificationService.clearStaleDeviceNotifications();
      void storage.hydrateAccountState();
      void storage.hydrateProfiles();
      void storage.hydrateMatchChat();
      void storage.hydrateNotifications();
      void storage.hydrateFollows();
      void storage.hydrateCommunity();
      void storage.hydrateSharedCollections();
      void storage.hydrateMarketplace();
      void storage.hydrateJobInquiries();
      void storage.hydrateAdminTools();
    } else {
      storage.logoutUser();
    }
  }, [isLoggedIn, currentUser.id]);

  // Repair/refresh the background push registration on every login and when
  // the app returns to the foreground. If the browser still holds a push
  // subscription but the server row was never written or was pruned, this
  // re-registers it so out-of-app notifications start working again.
  useEffect(() => {
    if (!isLoggedIn || !currentUser.id) return;
    const sync = () => {
      void pushNotifications.ensureSubscribed();
    };
    sync();
    const onVisible = () => {
      if (document.visibilityState === 'visible') {
        sync();
        flushReadMarks();
        void notificationService.clearStaleDeviceNotifications();
      }
    };
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('online', flushReadMarks);
    return () => {
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('online', flushReadMarks);
    };
  }, [isLoggedIn, currentUser.id]);

  // A push arriving while the app is open: refresh the in-app list/badge
  // immediately instead of waiting for the 20s polling cycle. No banner â€”
  // the OS notification is the out-of-app alert.
  useEffect(() => {
    if (!('serviceWorker' in navigator)) return;
    const onMessage = (event: MessageEvent) => {
      if (event.data?.type !== 'JP_NOTIFICATIONS_CHANGED' || !isLoggedIn || !currentUser.id) return;
      void storage.hydrateNotifications().then(() => {
        refreshData();
      });
    };
    navigator.serviceWorker.addEventListener('message', onMessage);
    return () => navigator.serviceWorker.removeEventListener('message', onMessage);
  }, [isLoggedIn, currentUser.id]);

  // Lightweight live notification poll so Follow/Match alerts and unread
  // badge counts update quickly even when Web Push is blocked or unsupported.
  useEffect(() => {
    if (!isLoggedIn || !currentUser.id) return;
    const pollNotifications = () => {
      if (document.visibilityState !== 'visible') return;
      void storage.hydrateNotifications();
    };
    const notifTimer = setInterval(pollNotifications, 5_000);
    return () => clearInterval(notifTimer);
  }, [isLoggedIn, currentUser.id]);

  // A new build has taken over the service worker: reload once so an open tab
  // or installed PWA never keeps running a stale bundle with broken controls.
  useEffect(() => {
    if (!('serviceWorker' in navigator)) return;
    let reloaded = false;
    const onUpdate = (event: MessageEvent) => {
      if (event.data?.type !== 'JP_APP_UPDATED' || reloaded) return;
      const el = document.activeElement;
      const editing = Boolean(el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || (el as HTMLElement).isContentEditable));
      if (editing) {
        document.addEventListener('focusout', () => window.location.reload(), { once: true });
        return;
      }
      reloaded = true;
      window.location.reload();
    };
    navigator.serviceWorker.addEventListener('message', onUpdate);
    return () => navigator.serviceWorker.removeEventListener('message', onUpdate);
  }, []);

  // Android Chrome / installed PWAs can keep an old service worker in control
  // for days after a deploy, so the old JS bundle (with dead nav buttons)
  // keeps running even when the live site is fixed. Verify the controlling
  // worker's version on startup and force one update + reload when stale.
  useEffect(() => {
    if (!('serviceWorker' in navigator)) return;
    const EXPECTED_SW_VERSION = 'jp-v25';
    const CHECKED_KEY = `jp_sw_version_checked_${EXPECTED_SW_VERSION}`;
    const verifyServiceWorker = async () => {
      const controller = navigator.serviceWorker.controller;
      const alreadyChecked = () => {
        try { return sessionStorage.getItem(CHECKED_KEY) === '1'; } catch { return false; }
      };
      if (!controller || alreadyChecked()) return;
      const reg = await navigator.serviceWorker.getRegistration().catch(() => null);
      if (!reg) return;
      const version = await new Promise<string>((resolve) => {
        const channel = new MessageChannel();
        const timer = window.setTimeout(() => resolve(''), 1500);
        channel.port1.onmessage = (ev: MessageEvent) => {
          window.clearTimeout(timer);
          resolve(String(ev.data?.version || ''));
        };
        try {
          controller.postMessage({ type: 'JP_SW_VERSION' }, [channel.port2]);
        } catch {
          window.clearTimeout(timer);
          resolve('');
        }
      });
      if (version === EXPECTED_SW_VERSION) return;
      try { sessionStorage.setItem(CHECKED_KEY, '1'); } catch { /* ignore */ }
      await reg.update().catch(() => undefined);
      const url = new URL(window.location.href);
      url.searchParams.set('jp_reload', EXPECTED_SW_VERSION);
      window.location.replace(url.toString());
    };
    void verifyServiceWorker();
  }, []);

  // "Answer" on an out-of-app call notification opens the app at /?call=...
  // Auto-accept once the incoming offer is available from call signaling.
  useEffect(() => {
    if (!isLoggedIn || !currentUser.id) return;
    const params = new URLSearchParams(window.location.search);
    const callId = params.get('call');
    if (!callId || params.get('action') !== 'answer') return;
    const fromId = params.get('from') || '';
    const caller = storage.getUsers().find((u) => u.id === fromId);
    if (!caller) return;
    const callType = params.get('callType') === 'video' ? 'video' : 'audio';
    const conversationId = params.get('conv') || `conv_${caller.id}`;
    setActiveCall({
      mode: 'incoming',
      peerUser: caller,
      callType,
      callId,
      conversationId,
      autoAnswer: true
    });
    window.history.replaceState({ judmiApp: true }, '', window.location.pathname + '#tab=matches');
  }, [isLoggedIn, currentUser.id]);

  // Keep Match conversations/likes/notifications current across devices:
  // refresh from the server periodically and whenever the tab regains focus.
  useEffect(() => {
    if (!isLoggedIn || !currentUser.id) return;
    const refresh = () => {
      void storage.hydrateMatchChat();
      void storage.hydrateNotifications();
      void storage.hydrateFollows();
      void storage.hydrateCommunity();
      void storage.hydrateSharedCollections();
      void storage.hydrateMarketplace();
      void storage.hydrateJobInquiries();
      void storage.hydrateAdminTools();
      // Keep the wallet anchored to the server ledger on every device, every
      // 20s and on tab focus â€” local transaction mirrors alone drift over time
      // and produced different balances on phone vs PC for the same account.
      void syncWalletBalanceFromServer(currentUser);
      // Admins: auto-send queued payouts as soon as the Fapshi payout balance
      // can cover them â€” the admin funds Fapshi externally, the app detects it.
      if (storage.canUserApproveWallets(currentUser)) {
        void fetch('/api/admin/payouts', {
          method: 'POST', credentials: 'same-origin',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ auto: true })
        }).then((r) => r.json().catch(() => ({})))
          .then((data: any) => { if (data?.sent > 0) void storage.hydrateAdminTools(); })
          .catch(() => undefined);
      }
    };
    const interval = setInterval(refresh, 20_000);
    const onVisible = () => {
      if (document.visibilityState === 'visible') refresh();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      clearInterval(interval);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [isLoggedIn, currentUser.id]);

  // Real-time WebSocket presence + WebRTC incoming call signaling
  useEffect(() => {
    if (!isLoggedIn || !currentUser.id) {
      realtime.disconnect();
      return;
    }
    realtime.connect(currentUser.id);
    const unsubCall = realtime.subscribeCallSignals((signal) => {
      if (signal.type === 'call:offer' && signal.toUserId === currentUser.id) {
        const createdAt = (signal as any).createdAt as string | undefined;
        if (createdAt && Date.now() - new Date(createdAt).getTime() > 90_000) return;
        const caller = storage.getUsers().find((u) => u.id === signal.fromUserId);
        if (!caller) return;
        // Dismiss the system push ring for this call now that the in-app
        // incoming-call screen is taking over.
        if (typeof navigator !== 'undefined' && navigator.serviceWorker) {
          void navigator.serviceWorker.ready
            .then((registration: any) =>
              typeof registration.getNotifications === 'function'
                ? registration.getNotifications({ tag: `call-${signal.callId}` })
                : []
            )
            .then((notifications: any[]) => notifications.forEach((n) => n.close()))
            .catch(() => undefined);
        }
        setActiveCall((prev) => {
          if (prev && prev.callId !== signal.callId) {
            // Another call leg while one is on screen. Don't reject it as
            // "busy": the call modal queues offers from people adding this
            // user to an ongoing call and joins them once answered. A truly
            // separate caller simply times out unanswered.
            return prev;
          }
          if (prev && prev.callId === signal.callId) {
            // Duplicate/replayed offer for the call already on screen (the
            // poll cursor resets on reconnect). Keep the existing call state
            // untouched so answering/state is never reset mid-call.
            return prev;
          }
          // The call modal's looped ringtone starts when it mounts.
          return {
            mode: 'incoming',
            peerUser: caller,
            callType: signal.callType || 'audio',
            callId: signal.callId,
            conversationId: signal.conversationId || `conv_${caller.id}`,
            initialOffer: signal.sdp
          };
        });
      }
    });
    return () => {
      unsubCall();
    };
  }, [isLoggedIn, currentUser.id]);

  // "Notify me when a contact comes online" bells: show an in-app popup when a
  // watched contact transitions to online. Server push covers the closed-app
  // case via the presence heartbeat (functions/api/presence.js).
  const onlineWatchedPrevRef = useRef<Set<string>>(new Set());
  useEffect(() => {
    if (!isLoggedIn || !currentUser.id) return;
    let active = true;
    const checkOnline = () => {
      const access = storage.getOnlineAlertAccessForUser(currentUser.id);
      if (!access) {
        onlineWatchedPrevRef.current = new Set();
        return;
      }
      const next = new Set<string>();
      const fire = (uid: string) => {
        if (onlineWatchedPrevRef.current.has(uid)) return;
        onlineWatchedPrevRef.current.add(uid);
        const user = storage.getUsers().find((u) => u.id === uid);
        const name = user?.displayName || 'A contact';
        showToast(lang === 'fr' ? `ðŸ”” ${name} est maintenant en ligne` : `ðŸ”” ${name} is now online`);
        storage.addNotification({
          id: `notif_online_${uid}_${Date.now()}`,
          userId: currentUser.id,
          title: lang === 'fr' ? `${name} est en ligne` : `${name} is online`,
          message: lang === 'fr' ? `${name} vient dâ€™arriver en ligne.` : `${name} just came online.`,
          type: 'online_alert',
          relatedId: uid,
          read: false,
          createdAt: new Date().toISOString()
        });
      };
      // WebSocket presence (dev/local) is immediate; D1 presence covers the
      // deployed app. Rebuild `next` each poll so a user who went offline and
      // came back fires again.
      const resolve = (uid: string) => realtime.isUserOnline(uid)
        ? Promise.resolve(true)
        : fetch(`/api/presence?userId=${encodeURIComponent(uid)}`, {
            credentials: 'same-origin', cache: 'no-store'
          }).then((r) => (r.ok ? r.json() : null)).then((d: any) => Boolean(d?.isOnline)).catch(() => false);
      void Promise.all(access.watchedUserIds.map((uid) => resolve(uid).then((online) => {
        if (!online) return;
        next.add(uid);
        if (active) fire(uid);
      }))).then(() => {
        if (active) onlineWatchedPrevRef.current = next;
      });

      // Six hours before expiry, warn once (popup when on the app; the server
      // sends a push for off-app owners on its heartbeat).
      const msLeft = new Date(access.expiresAt).getTime() - Date.now();
      if (msLeft > 0 && msLeft <= 6 * 60 * 60 * 1000 && !access.expiryWarnedAt) {
        showToast(
          lang === 'fr'
            ? 'âš ï¸ Vos alertes en ligne (25 CFA) expirent dans 6 heures.'
            : 'âš ï¸ Your online alerts (25 CFA) expire in 6 hours.'
        );
        storage.addNotification({
          id: `notif_online_expiry_${Date.now()}`,
          userId: currentUser.id,
          title: lang === 'fr' ? 'Alertes en ligne bientÃ´t expirÃ©es' : 'Online alerts expiring soon',
          message: lang === 'fr'
            ? 'Renouvelez pour 25 CFA afin de garder vos alertes en ligne activÃ©es.'
            : 'Renew for 25 CFA to keep your online alerts on.',
          type: 'online_alert_expiry',
          read: false,
          createdAt: new Date().toISOString()
        });
        storage.setOnlineAlertExpiryWarned(currentUser.id);
      }
    };
    const unsub = realtime.subscribe(checkOnline);
    const timer = setInterval(checkOnline, 15_000);
    checkOnline();
    return () => {
      active = false;
      unsub();
      clearInterval(timer);
    };
  }, [isLoggedIn, currentUser.id, lang]);

  // 90-second activity heartbeat & page visit duration tracking
  useEffect(() => {
    if (!isLoggedIn) return;
    storage.recordHeartbeat(currentUser.id, activeTab);
    const interval = setInterval(() => {
      storage.recordHeartbeat(currentUser.id, activeTab);
    }, 30000);
    return () => clearInterval(interval);
  }, [isLoggedIn, currentUser.id, activeTab]);

  useEffect(() => {
    if (prevTabRef.current !== activeTab) {
      const elapsedSec = (Date.now() - tabEnterTimeRef.current) / 1000;
      storage.recordPageVisit(prevTabRef.current, elapsedSec);
      prevTabRef.current = activeTab;
      tabEnterTimeRef.current = Date.now();
    }
  }, [activeTab]);

  const handleCloseReferralPromo = () => {
    storage.markUserSeenReferralPromo(currentUser.id);
    setIsReferralPromoOpen(false);
  };

  const handleDismissBroadcast = () => {
    if (activeBroadcast) {
      storage.markBroadcastRead(activeBroadcast.id, currentUser.id);
      setActiveBroadcast(null);
      refreshData();
    }
  };

  // Liking a profile only records the like (and a like-match) â€” it never
  // sends a chat message or opens the chat automatically.
  const handleLikeFromProfile = (target: UserProfile) => {
    if (target.id === currentUser.id) return;
    if (currentUser.registrationTier !== 'full') {
      showToast(
        lang === 'fr'
          ? 'Terminez lâ€™inscription complÃ¨te pour aimer des profils'
          : 'Complete full registration to like profiles'
      );
      return;
    }
    storage.addLike(currentUser.id, target.id, 'single_tap_like');

    const matches = storage.getMatches();
    const existingMatch = matches.find(
      (m) => m.participants.includes(currentUser.id) && m.participants.includes(target.id)
    );
    if (!existingMatch) {
      const newMatch = {
        id: `match_${currentUser.id}_${target.id}_${Date.now()}`,
        participants: [currentUser.id, target.id] as [string, string],
        matchedAt: new Date().toISOString(),
        lastMessageAt: new Date().toISOString(),
        lastMessageText: lang === 'fr' ? 'Profil aimÃ© â¤ï¸' : 'Liked profile â¤ï¸',
        lastMessageSenderId: currentUser.id,
        userMessageCounts: { [currentUser.id]: 0, [target.id]: 0 },
        userHasSentVoiceNote: { [currentUser.id]: false, [target.id]: false },
        isVoiceVerified: false,
        isIdentityRevealed: { [currentUser.id]: false, [target.id]: false },
        unreadCountByUser: { [currentUser.id]: 0, [target.id]: 0 },
        status: 'active' as const,
        isLikedMatch: true,
        matchSource: 'like' as const
      };
      storage.setMatches([newMatch, ...matches]);
    } else {
      existingMatch.isLikedMatch = true;
      storage.setMatches(matches.map((m) => (m.id === existingMatch.id ? existingMatch : m)));
    }

    // The recipient is notified by the server's /api/match/likes handler
    // (with dedupe). Creating a recipient-addressed row here would double-notify
    // the recipient and, via notificationService, wrongly alert the liker too.

    setActiveProfileDetail(null);
    showToast(
      lang === 'fr' ? `Vous avez aimÃ© le profil de ${target.displayName} â¤ï¸` : `You liked ${target.displayName}'s profile â¤ï¸`
    );
    refreshData();
  };

  const handleStartChatWithUser = (targetUserId: string, initialMessage?: string) => {
    const allUsers = storage.getUsers();
    const otherUser = allUsers.find((u) => u.id === targetUserId);
    if (!otherUser) return;

    const matches = storage.getMatches();
    let conversation = matches.find(
      (m) => m.participants.includes(currentUser.id) && m.participants.includes(otherUser.id)
    );

    if (!conversation) {
      conversation = {
        id: `match_${Date.now()}`,
        participants: [currentUser.id, otherUser.id],
        matchedAt: new Date().toISOString(),
        lastMessageAt: new Date().toISOString(),
        lastMessageText: initialMessage || 'Connected via Judmi',
        lastMessageSenderId: currentUser.id,
        userMessageCounts: { [currentUser.id]: 0, [otherUser.id]: 0 },
        userHasSentVoiceNote: { [currentUser.id]: false, [otherUser.id]: false },
        isVoiceVerified: false,
        isIdentityRevealed: { [currentUser.id]: false, [otherUser.id]: false },
        unreadCountByUser: { [currentUser.id]: 0, [otherUser.id]: 1 },
        status: 'active'
      };
      storage.setMatches([conversation, ...matches]);
    }
    setActiveChat({ conversation, otherUser });
  };

  // Shared target resolver for in-app notification taps and out-of-app Web
  // Push clicks: both land on the exact chat/job/event the notification came
  // from instead of a generic tab.
  // Cold-start deep links arrive before local storage is hydrated from D1.
  // Resolve the conversation through hydration (or a direct server fallback)
  // so tapping a notification always opens the originating chat.
  const resolveConversationTarget = async (conversationId: string, rawUrl?: string): Promise<boolean> => {
    const findConversation = () =>
      storage.getMatches().find((m) => m.id === conversationId && m.participants.includes(currentUser.id));
    let conv = findConversation();
    if (!conv) {
      await storage.hydrateMatchChat().catch(() => false);
      conv = findConversation();
    }
    if (!conv) {
      const res = await fetch('/api/match/conversations', { credentials: 'same-origin', cache: 'no-store' })
        .catch(() => null);
      const data = res && res.ok ? await res.json().catch(() => ({})) : null;
      const serverConv = Array.isArray(data?.conversations)
        ? data.conversations.find((c: MatchConversation) => c.id === conversationId)
        : null;
      if (serverConv) {
        storage.setMatches([serverConv, ...storage.getMatches().filter((m) => m.id !== serverConv.id)]);
        conv = serverConv;
      }
    }
    if (!conv) return false;
    const otherId = conv.participants.find((p) => p !== currentUser.id);
    if (!otherId) return false;
    let other = storage.getUsers().find((u) => u.id === otherId);
    if (!other) {
      await storage.hydrateProfiles().catch(() => false);
      other = storage.getUsers().find((u) => u.id === otherId);
    }
    if (!other) return false;
    setActiveChat({ conversation: conv, otherUser: other });
    storage.markConversationNotificationsAsRead(currentUser.id, conv.id);
    markReadReliable({ conversationId: conv.id });
    try {
      window.history.replaceState({ judmiApp: true }, '', window.location.pathname);
    } catch { /* ignore */ }
    return true;
  };

  const applyNotificationTarget = (rawUrl?: string | null) => {
    if (!rawUrl) return false;
    try {
      const url = new URL(rawUrl, window.location.origin);
      const params = url.searchParams;
      const tab = params.get('tab') as ActiveTab | null;
      const threadId = params.get('threadId');
      const conversationId = params.get('conversation');
      const eventChat = params.get('eventChat');
      const jobId = params.get('job') || params.get('listing');
      const groupCode = params.get('group');
      const postId = params.get('post');
      const rideId = params.get('ride');
      if (threadId) {
        if (storage.getJobInquiryThreads().some((t) => t.id === threadId)) {
          setJobsInitialThreadId(threadId);
          setActiveTab('jobs');
          return true;
        }
        if (storage.getPageChatThreads().some((t) => t.id === threadId)) {
          setLifestyleInitialThreadId(threadId);
          setActiveTab('lifestyle');
          return true;
        }
      }
      if (conversationId) {
        void resolveConversationTarget(conversationId, rawUrl);
        return true;
      }
      if (eventChat) {
        setEventsChatRoomId(eventChat);
        setActiveTab('events');
        return true;
      }
      if (jobId) {
        setJobsInitialJobId(jobId);
        setActiveTab('jobs');
        return true;
      }
      if (groupCode) {
        setDjangiInitialGroupCode(groupCode);
        setActiveTab('djangi');
        return true;
      }
      if (postId) {
        setTalkInitialPostId(postId);
        setActiveTab('talk');
        return true;
      }
      if (rideId) {
        setTravelInitialRideId(rideId);
        setActiveTab('travel');
        return true;
      }
      if (tab && VALID_ACTIVE_TABS.includes(tab)) {
        setActiveTab(tab);
        return true;
      }
      return false;
    } catch {
      return false;
    }
  };

  // Service-worker fallback: when an already-open app tab is focused instead
  // of navigated, apply the exact notification URL from postMessage immediately.
  useEffect(() => {
    if (!('serviceWorker' in navigator)) return;
    const onServiceWorkerMessage = (event: MessageEvent) => {
      const payload = event.data as { type?: string; url?: string } | undefined;
      if (payload?.type === 'JP_NOTIFICATION_CLICK' && payload.url) {
        applyNotificationTarget(payload.url);
      }
    };
    navigator.serviceWorker.addEventListener('message', onServiceWorkerMessage);
    return () => navigator.serviceWorker.removeEventListener('message', onServiceWorkerMessage);
    // applyNotificationTarget is stable for this feature and intentionally closes
    // over the current app state for conversation/user lookup.
  }, [currentUser.id, isLoggedIn]);

  // Out-of-app push click: the service worker opens/navigates to data.url.
  useEffect(() => {
    if (!isLoggedIn) return;
    const rawUrl = initialNotificationUrlRef.current;
    if (rawUrl) applyNotificationTarget(rawUrl);
    // Only on login / fresh navigation, not on every tab change.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isLoggedIn, currentUser.id]);

  const handleNotificationClick = (notif: InAppNotification) => {
    // Opening one notification from a WhatsApp-style group marks the WHOLE
    // group read and deletes only that group's rows server-side (never the
    // entire inbox).
    const targetKey = notificationGroupKey(notif);
    const groupNotifs = storage
      .getUserNotifications(currentUser.id)
      .filter((n) => notificationGroupKey(n) === targetKey && !n.read);
    const groupIds = (groupNotifs.length ? groupNotifs : [notif]).map((n) => n.id);
    storage.markNotificationsAsRead(groupIds);
    // Resolve who this notification is from (peer id or matching display name)
    // so tapping opens the right chat, exactly like the Match page list.
    let peerId = notif.senderId || peerIdFromGroupKey(targetKey);
    if (!peerId || !peerId.startsWith('usr_')) {
      const byName = storage
        .getUsers()
        .find((u) => u.displayName && u.displayName.toLowerCase() === String(notif.title || '').toLowerCase());
      if (byName) peerId = byName.id;
    }
    // Server rows are keyed by their own ids; chat rows also fold by
    // conversation and every notification from this peer sweeps with senderId.
    const groupConversationIds = Array.from(
      new Set(groupNotifs.map((n) => String(n.relatedId || '')).filter(Boolean))
    );
    markReadReliable({
      ids: groupIds,
      ...(peerId && peerId.startsWith('usr_') ? { senderId: peerId } : {}),
      ...(groupNotifs.some((n) => n.type === 'message') && groupConversationIds.length === 1
        ? { conversationId: groupConversationIds[0] }
        : {})
    });
    refreshData();
    setIsNotificationsOpen(false);

    const openPeerChat = (): boolean => {
      const matches = storage.getMatches();
      const users = storage.getUsers();
      const conversation =
        matches.find((m) => m.id === notif.relatedId) ||
        (peerId
          ? matches.find(
              (m) => m.participants.includes(currentUser.id) && m.participants.includes(peerId)
            )
          : undefined);
      if (!conversation) return false;
      const otherId =
        conversation.participants.find((id) => id !== currentUser.id) || conversation.participants[0];
      const otherUser = users.find((u) => u.id === otherId);
      if (!otherUser) return false;
      setActiveChat({ conversation, otherUser });
      return true;
    };

    if (notif.url && applyNotificationTarget(notif.url)) return;

    switch (notif.type) {
      case 'match':
      case 'message':
      case 'call':
      case 'voice_requirement': {
        if (openPeerChat()) return;
        if (peerId && peerId.startsWith('usr_') && peerId !== currentUser.id) {
          handleStartChatWithUser(peerId);
          return;
        }
        setActiveTab('matches');
        break;
      }

      case 'allowance_due':
      case 'allowance_request':
        setWalletInitialTab('allowances');
        setActiveTab('wallet');
        break;

      case 'spark_received':
      case 'spark_gift':
      case 'withdrawal_status':
      case 'escrow_update':
      case 'savings_invite':
        setWalletInitialTab('overview');
        setActiveTab('wallet');
        break;

      case 'kyc_status':
        setIsKYCOpen(true);
        break;

      case 'travel_update':
        setTravelInitialRideId(notif.relatedId || null);
        setActiveTab('travel');
        break;

      case 'travel_route_alert':
        setActiveTab('travel');
        break;

      case 'job_inquiry':
        if (notif.relatedId) {
          setJobsInitialThreadId(notif.relatedId);
        } else {
          setActiveTab('jobs');
        }
        break;

      case 'saved_listing_alert':
      case 'job_alert':
        setActiveTab('jobs');
        break;

      case 'follow': {
        // Someone started following you: open their profile when they are in
        // the directory, otherwise show the following feed in Lifestyle.
        const follower = peerId ? storage.getUsers().find((u) => u.id === peerId) : undefined;
        if (follower) {
          setActiveProfileDetail(follower);
        } else {
          setActiveTab('lifestyle');
        }
        break;
      }

      case 'page_message':
        if (notif.relatedId) {
          setLifestyleInitialThreadId(notif.relatedId);
        } else {
          setActiveTab('lifestyle');
        }
        break;

      case 'talk_reply':
        setTalkInitialPostId(notif.relatedId || null);
        setActiveTab('talk');
        break;

      case 'event_join':
        setEventsInitialEventId(notif.relatedId || null);
        setActiveTab('events');
        break;

      case 'linkup_reply':
        setActiveTab('linkup');
        break;

      case 'premium_unlocked':
        setActiveTab('profile');
        break;

      case 'admin_support':
      case 'admin_welcome':
      case 'welcome':
        if (
          (storage.canUserApproveWallets(currentUser) || currentUser.canSendBroadcasts) &&
          notif.type === 'admin_support' &&
          notif.relatedId &&
          notif.relatedId !== currentUser.id
        ) {
          setAdminSupportThread({ userId: notif.relatedId!, userName: notif.title || 'Member' });
          setActiveTab('admin');
        } else {
          setIsSupportChatOpen(true);
        }
        break;

      case 'djangi':
      case 'djangi_contribution':
      case 'djangi_payout':
      case 'djangi_penalty':
        setActiveTab('djangi');
        break;

      case 'admin_alert':
      case 'wallet_topup':
        if (storage.canUserApproveWallets(currentUser) || currentUser.canSendBroadcasts) {
          setActiveTab('admin');
        } else {
          setWalletInitialTab('overview');
          setActiveTab('wallet');
        }
        break;

      default:
        setActiveTab('discover');
        break;
    }
  };

  if (!isLoggedIn) {
    if (sharedLinkGate) {
      return (
        <div className="min-h-[var(--app-vh,100dvh)] bg-[#FAF4F0] text-[#2D151E] flex flex-col font-['Plus_Jakarta_Sans',sans-serif]">
          <SharedLinkAuthGate
            label={sharedLinkGate.label}
            onGoogleCredential={handleSharedGoogleCredential}
            onExistingMemberSignIn={() => { setSharedLinkGate(null); setGuestBrowseView('home'); }}
            error={sharedAuthError}
          />
        </div>
      );
    }
    return (
      <div className="min-h-[var(--app-vh,100dvh)] bg-[#FAF4F0] text-[#2D151E] flex flex-col font-['Plus_Jakarta_Sans',sans-serif]">
        {guestBrowseView === 'home' ? (
          <LandingHomeView
            onOpenRegister={() => setGoogleRegistrationOpen(true)}
            onLoginSuccess={(user) => {
              setCurrentUser(user);
              if (user.preferredLanguage) {
                setLanguage(user.preferredLanguage);
              }
              setIsLoggedIn(true);
              refreshData(user);
              setActiveTab('discover');
            }}
            onBrowseTravel={() => setGuestBrowseView('travel')}
            onBrowseJobs={() => setGuestBrowseView('jobs')}
          />
        ) : (
          <div className="min-h-[var(--app-vh,100dvh)] flex flex-col bg-[#FAF4F0]">
            <header className="sticky top-0 z-40 bg-[#FAF4F0]/95 backdrop-blur-md border-b border-[#F0E2DA]">
              <div className="max-w-3xl mx-auto px-3 sm:px-4 py-2.5 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setGuestBrowseView('home')}
                    className="py-1.5 px-3 rounded-full bg-white border border-[#E5D7CE] text-xs font-bold text-[#2D151E] flex items-center gap-1 cursor-pointer hover:bg-[#F8EFEA]"
                  >
                    <ArrowLeft size={13} />
                    <span>{lang === 'fr' ? 'Accueil' : 'Home'}</span>
                  </button>

                  <div className="flex items-center gap-1 bg-[#F2E7DF] p-0.5 rounded-full border border-[#E5D7CE]">
                    <button
                      type="button"
                      onClick={() => setGuestBrowseView('travel')}
                      className={`px-3 py-1 rounded-full text-[11px] font-bold flex items-center gap-1 cursor-pointer ${
                        guestBrowseView === 'travel' ? 'bg-[#2D151E] text-white' : 'text-[#8A767E]'
                      }`}
                    >
                      <Car size={12} /> {t.navTravel}
                    </button>
                    <button
                      type="button"
                      onClick={() => setGuestBrowseView('jobs')}
                      className={`px-3 py-1 rounded-full text-[11px] font-bold flex items-center gap-1 cursor-pointer ${
                        guestBrowseView === 'jobs' ? 'bg-[#2D151E] text-white' : 'text-[#8A767E]'
                      }`}
                    >
                      <Briefcase size={12} /> {t.navJobs}
                    </button>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => setGoogleRegistrationOpen(true)}
                    className="py-1.5 px-3.5 rounded-full bg-gradient-to-r from-[#F73B66] to-[#FF874F] text-white text-xs font-extrabold cursor-pointer shadow-xs"
                  >
                    {lang === 'fr' ? 'Inscription Google' : 'Sign up with Google'}
                  </button>
                </div>
              </div>
            </header>

            <main className="flex-1">
              {guestBrowseView === 'travel' ? (
                <TravelView
                  currentUser={GUEST_VIEW_USER}
                  isGuest={true}
                  onRequireRegistration={() => setGoogleRegistrationOpen(true)}
                />
              ) : (
                <JobsServicesView
                  currentUser={GUEST_VIEW_USER}
                  isGuest={true}
                  initialJobId={jobsInitialJobId}
                  onInitialJobHandled={() => setJobsInitialJobId(null)}
                  onRequireRegistration={() => setGoogleRegistrationOpen(true)}
                />
              )}
            </main>
          </div>
        )}

        <GoogleRegistrationModal
          isOpen={googleRegistrationOpen}
          onClose={() => setGoogleRegistrationOpen(false)}
          onRegistered={(user) => {
            setCurrentUser(user);
            if (user.preferredLanguage) setLanguage(user.preferredLanguage);
            setIsLoggedIn(true);
            setGoogleRegistrationOpen(false);
            refreshData(user);
            if (pendingSharedJobIdRef.current) {
              setJobsInitialJobId(pendingSharedJobIdRef.current);
              pendingSharedJobIdRef.current = null;
              setActiveTab('jobs');
            } else if (pendingGroupCodeRef.current) {
              setDjangiInitialGroupCode(pendingGroupCodeRef.current);
              pendingGroupCodeRef.current = null;
              setActiveTab('djangi');
            } else {
              setActiveTab('discover');
            }
            setGuestBrowseView('home');
          }}
        />
      </div>
    );
  }

  const showAdminHubBtn =
    storage.canUserApproveWallets(currentUser) ||
    Boolean(currentUser.canSendBroadcasts) ||
    storage.canReviewKyc(currentUser);
  const isInsideLifestyleBranch =
    activeTab === 'lifestyle' || LIFESTYLE_SUB_TABS.includes(activeTab);

  const activeTabLabelMap: Record<ActiveTab, string> = {
    discover: t.navDiscover,
    matches: t.navMatch,
    linkup: t.navLinkUp,
    talk: t.navTalk,
    events: t.navEvents,
    lifestyle: t.navLifestyle,
    roommate: lang === 'fr' ? 'Colocataire' : 'Roommate',
    jobs: t.navJobs,
    travel: t.navTravel,
    wallet: t.navWallet,
    djangi: lang === 'fr' ? 'Djangi' : 'Djangi',
    profile: t.navProfile,
    admin: t.navAdmin
  };

  if (
    isLoggedIn &&
    (currentUser.status === 'suspended' || currentUser.status === 'banned') &&
    currentUser.role !== 'admin'
  ) {
    return (
      <div className="min-h-[var(--app-vh,100dvh)] bg-[#FAF4F0] text-[#2D151E] flex flex-col items-center justify-center p-4 font-['Plus_Jakarta_Sans',sans-serif]">
        <div className="bg-white border border-amber-300 rounded-3xl max-w-md w-full p-6 space-y-4 shadow-xl text-center">
          <div className="w-14 h-14 rounded-2xl bg-amber-100 text-amber-700 flex items-center justify-center mx-auto">
            <ShieldAlert size={28} />
          </div>
          <h2 className="text-lg font-black text-[#2D151E]">
            {currentUser.status === 'banned'
              ? lang === 'fr'
                ? 'Compte Suspendu DÃ©finitivement'
                : 'Account Permanently Suspended'
              : lang === 'fr'
              ? "Compte Temporairement Suspendu â€” En attente d'une action Admin"
              : 'Account Temporarily Suspended â€” Awaiting Admin Action'}
          </h2>
          <p className="text-xs text-[#8A767E] leading-relaxed">
            {currentUser.suspensionReason ||
              (lang === 'fr'
                ? 'Votre compte a reÃ§u des signalements de la communautÃ© et est temporairement suspendu pendant la vÃ©rification par lâ€™Admin.'
                : 'Your account has received community reports and is temporarily paused while Platform Admin reviews the case.')}
          </p>
          <div className="flex flex-col sm:flex-row gap-2 pt-2">
            <button
              type="button"
              onClick={() => setIsSupportChatOpen(true)}
              className="flex-1 py-2.5 px-4 rounded-full bg-[#FF4A70] text-white text-xs font-extrabold cursor-pointer"
            >
              {lang === 'fr' ? "Contacter l'Admin Plateforme" : 'Contact Platform Admin'}
            </button>
            <button
              type="button"
              onClick={() => {
                void logoutFromServer();
              }}
              className="flex-1 py-2.5 px-4 rounded-full bg-[#FAF4F0] border border-[#E5D7CE] text-[#2D151E] text-xs font-bold cursor-pointer"
            >
              {t.logOut}
            </button>
          </div>
        </div>

        {isSupportChatOpen && (
          <PlatformSupportChatModal
            currentUser={currentUser}
            onClose={() => setIsSupportChatOpen(false)}
            onRefresh={refreshData}
          />
        )}
      </div>
    );
  }

  return (
    <div className="min-h-[var(--app-vh,100dvh)] bg-[#FAF4F0] text-[#2D151E] flex flex-col font-['Plus_Jakarta_Sans',sans-serif]">
      {/* QUICK ACCESS HEADER */}
      <header className="sticky top-0 z-40 bg-[#FAF4F0]/90 backdrop-blur-md border-b border-[#F0E2DA]">
        <div className="max-w-md md:max-w-3xl mx-auto px-3 sm:px-4 py-2.5 flex items-center justify-between gap-2">
          {/* Brand */}
          <div
            onClick={() => setActiveTab('discover')}
            className="flex items-center gap-2 cursor-pointer select-none group shrink-0"
          >
            <div className="w-8 h-8 rounded-full bg-gradient-to-tr from-[#FF4A70] to-[#FF7B60] flex items-center justify-center text-white font-black text-sm shadow-md shadow-rose-500/20 group-hover:scale-105 transition-transform">
              J
            </div>
            <div>
              <span className="text-sm sm:text-base font-black tracking-tight text-[#2D151E] block leading-none">
                Judmispark
              </span>
              <span className="text-[10px] font-bold tracking-wider uppercase text-[#8A767E] block mt-0.5">
                {activeTabLabelMap[activeTab]}
              </span>
            </div>
          </div>

          {/* Right Quick Shortcuts */}
          <div className="flex items-center gap-1.5 sm:gap-2">
            {/* Wallet Quick Shortcut */}
            <button
              type="button"
              onClick={() => {
                setWalletInitialTab('overview');
                setActiveTab('wallet');
              }}
              className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-full border text-xs font-extrabold transition cursor-pointer whitespace-nowrap shrink-0 ${
                activeTab === 'wallet'
                  ? 'bg-[#FF4A70] text-white border-[#FF4A70]'
                  : 'bg-white text-[#2D151E] border-[#E5D7CE] hover:bg-[#F8EFEA]'
              }`}
              title="Open Wallet"
            >
              <Wallet size={14} className={activeTab === 'wallet' ? 'text-white' : 'text-[#FF4A70]'} />
              <span>{formatMoney(balanceCfa, currentUser)}</span>
            </button>

            {showAdminHubBtn && (
              <button
                type="button"
                onClick={() => setActiveTab('admin')}
                className={`flex items-center gap-1 px-2.5 py-1.5 rounded-full border text-xs font-bold transition cursor-pointer shrink-0 ${
                  activeTab === 'admin'
                    ? 'bg-gradient-to-r from-[#F07238] to-[#E56830] text-white border-transparent'
                    : 'bg-[#F2E7DF] text-[#2D151E] border-[#E5D7CE]'
                }`}
                title="Admin & Moderation Hub"
              >
                <ShieldAlert size={13} className={activeTab === 'admin' ? 'text-white' : 'text-[#F07238]'} />
                <span className="hidden sm:inline">{t.navAdmin}</span>
              </button>
            )}

            {/* Notifications Bell */}
            <button
              type="button"
              onClick={() => setIsNotificationsOpen(true)}
              className="relative p-2 rounded-full bg-white text-[#2D151E] hover:bg-[#F8EFEA] border border-[#EADBD2] transition cursor-pointer shrink-0"
              title="Notifications"
            >
              <Bell size={15} />
              {unreadCount > 0 && (
                <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-[#FF4A70] text-white text-[10px] font-bold flex items-center justify-center">
                  {unreadCount}
                </span>
              )}
            </button>

            {/* Profile Quick Shortcut */}
            <button
              type="button"
              onClick={() => setActiveTab('profile')}
              className="w-8 h-8 rounded-full overflow-hidden border-2 border-[#FF4A70]/40 shrink-0 cursor-pointer"
              title={t.navProfile}
            >
              <img
                src={currentUser.profilePicture}
                alt={currentUser.displayName}
                className="w-full h-full object-cover"
              />
            </button>
          </div>
        </div>

        {/* Back-to-Lifestyle & Switcher Bar when inside Link Up, Travel, or Talk */}
        {LIFESTYLE_SUB_TABS.includes(activeTab) && (
          <div className="max-w-md md:max-w-3xl mx-auto px-3 pb-2 flex items-center gap-1.5 overflow-x-auto">
            <button
              type="button"
              onClick={() => setActiveTab('lifestyle')}
              className="px-3 py-1.5 rounded-full text-[11px] font-bold flex items-center gap-1 whitespace-nowrap shrink-0 bg-white border border-[#E5D7CE] text-[#2D151E] hover:bg-[#F8EFEA] cursor-pointer"
            >
              <ArrowLeft size={12} />
              <span>{t.navLifestyle}</span>
            </button>

            {[
              { id: 'linkup', label: t.navLinkUp, icon: Zap },
              { id: 'travel', label: t.navTravel, icon: Car },
              { id: 'talk', label: t.navTalk, icon: HeartHandshake }
            ].map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id as ActiveTab)}
                  className={`px-3 py-1.5 rounded-full text-[11px] font-bold flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer transition ${
                    active
                      ? 'bg-[#2D151E] text-white'
                      : 'bg-white border border-[#E5D7CE] text-[#8A767E] hover:text-[#2D151E]'
                  }`}
                >
                  <Icon size={12} />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </div>
        )}
      </header>

      {/* In-App Toast Banner */}
      {toastMessage && (
        <div className="fixed top-16 left-1/2 -translate-x-1/2 z-[120] bg-[#2D151E] text-white px-4 py-2.5 rounded-full shadow-xl text-xs font-bold flex items-center gap-2">
          <CheckCircle2 size={14} className="text-emerald-400 shrink-0" />
          <span>{toastMessage}</span>
        </div>
      )}

      {/* MAIN CONTENT ROUTE */}
      <main className="flex-1 flex flex-col min-h-0">
        {activeTab === 'discover' && (
          <DiscoverView
            currentUser={currentUser}
            onMatchCreated={(other) => handleStartChatWithUser(other.id)}
            onOpenProfile={(user) => setActiveProfileDetail(user)}
            onReportUser={(user) => setActiveVoiceReport({ reportedUser: user })}
            onBlockUser={(user) => {
              storage.addBlockedId(user.id);
              refreshData();
              showToast(
                lang === 'fr'
                  ? `${user.displayName} bloquÃ©(e). Son profil n'apparaÃ®tra plus.`
                  : `Blocked ${user.displayName}. Their profile will no longer appear.`
              );
            }}
            onGiftSpark={(user) => setActiveGiftUser(user)}
          />
        )}

        {activeTab === 'matches' && (
          <MatchView
            currentUser={currentUser}
            onOpenChat={(conv, other) => setActiveChat({ conversation: conv, otherUser: other })}
            onOpenProfile={(user) => setActiveProfileDetail(user)}
            onOpenPremium={() => setIsReferralPromoOpen(true)}
            onUpgradeFullRegistration={() => setRegistrationModal(true)}
          />
        )}

        {activeTab === 'lifestyle' && (
          <LifestylePagesView
            currentUser={currentUser}
            onOpenProfile={(user) => setActiveProfileDetail(user)}
            onNavigate={(tab) => setActiveTab(tab)}
            onOpenKYC={() => setIsKYCOpen(true)}
            onDiscover={() => setActiveTab('discover')}
            balanceCfa={balanceCfa}
            onPurchaseRoommateAccess={() => storage.purchaseRoommateAccess(currentUser)}
            onOpenChatWithUser={(targetUserId, initialMsg) =>
              handleStartChatWithUser(targetUserId, initialMsg)
            }
            onRefreshBalance={() => refreshData()}
            onOpenRoommate={() => setActiveTab('roommate')}
            initialThreadId={lifestyleInitialThreadId}
            onInitialThreadHandled={() => setLifestyleInitialThreadId(null)}
          />
        )}

        {activeTab === 'roommate' && (
          <RoommateView
            currentUser={currentUser}
            balanceCfa={balanceCfa}
            onPurchaseAccess={() => storage.purchaseRoommateAccess(currentUser)}
            onOpenChatWithUser={(targetUserId, initialMsg) =>
              handleStartChatWithUser(targetUserId, initialMsg)
            }
            onOpenProfile={(user) => setActiveProfileDetail(user)}
            onRefreshBalance={() => refreshData()}
          />
        )}

        {activeTab === 'linkup' && (
          <LinkUpView
            currentUser={currentUser}
            onOpenChatWithUser={(targetUserId, initialMsg) =>
              handleStartChatWithUser(targetUserId, initialMsg)
            }
          />
        )}

        {activeTab === 'talk' && (
          <TalkView
            currentUser={currentUser}
            initialPostId={talkInitialPostId}
            onClearInitialPost={() => setTalkInitialPostId(null)}
            onOpenPrivateTalkChat={(targetUserId, initialMsg) =>
              handleStartChatWithUser(targetUserId, initialMsg)
            }
            onReportContent={(_type, _id, name) => {
              showToast(
                lang === 'fr'
                  ? `Signalement reÃ§u pour "${name}". L'Ã©quipe de modÃ©ration va l'examiner.`
                  : `Report received for "${name}". The moderation team will review it.`
              );
            }}
            onRefreshUser={refreshData}
          />
        )}

        {activeTab === 'events' && (
          <EventsView
            currentUser={currentUser}
            initialEventId={eventsInitialEventId}
            initialEventCode={eventsInitialEventCode}
            initialTicketCode={eventsInitialTicketCode}
            initialEventChatRoomId={eventsChatRoomId}
            onInitialEventChatHandled={() => setEventsChatRoomId(null)}
            onClearInitialEvent={() => {
              setEventsInitialEventId(null);
              setEventsInitialEventCode(null);
              setEventsInitialTicketCode(null);
            }}
            onRefreshUser={refreshData}
          />
        )}

        {activeTab === 'jobs' && (
          <JobsServicesView
            currentUser={currentUser}
            initialJobId={jobsInitialJobId}
            initialThreadId={jobsInitialThreadId}
            onInitialThreadHandled={() => setJobsInitialThreadId(null)}
            onInitialJobHandled={() => setJobsInitialJobId(null)}
            onRequireRegistration={(tier) =>
              setRegistrationModal(true)
            }
            onViewProfile={(user) => setActiveProfileDetail(user)}
            onRefreshUser={refreshData}
          />
        )}

        {activeTab === 'travel' && (
          <TravelView
            currentUser={currentUser}
            initialRideId={travelInitialRideId}
            onClearInitialRide={() => setTravelInitialRideId(null)}
            onRefreshUser={refreshData}
            onOpenKYC={() => setIsKYCOpen(true)}
            onRequireRegistration={(tier) =>
              setRegistrationModal(true)
            }
          />
        )}

        {activeTab === 'wallet' && (
          <WalletView
            currentUser={currentUser}
            initialTab={walletInitialTab}
            onRefreshUser={refreshData}
            onBack={() => setActiveTab('profile')}
            onOpenKYC={() => setIsKYCOpen(true)}
            onOpenDjangi={() => setActiveTab('djangi')}
          />
        )}

        {activeTab === 'djangi' && (
          <DjangiView
            currentUser={currentUser}
            initialGroupCode={djangiInitialGroupCode}
            onInitialGroupHandled={() => setDjangiInitialGroupCode(null)}
            onRequireRegistration={(tier) =>
              setRegistrationModal(true)
            }
            onRefreshUser={refreshData}
          />
        )}

        {activeTab === 'profile' && (
          <ProfileView
            currentUser={currentUser}
            onRefreshUser={refreshData}
            onLogout={() => {
              void logoutFromServer();
            }}
            onNavigateToWallet={() => {
              setWalletInitialTab('overview');
              setActiveTab('wallet');
            }}
            onNavigateToAllowances={() => {
              setWalletInitialTab('allowances');
              setActiveTab('wallet');
            }}
            onNavigateToAdmin={() => setActiveTab('admin')}
            onOpenReferralPromo={() => setIsReferralPromoOpen(true)}
            onOpenKYC={() => setIsKYCOpen(true)}
            onOpenSupportChat={() => setIsSupportChatOpen(true)}
            onUpgradeFullRegistration={() => setRegistrationModal(true)}
          />
        )}

        {activeTab === 'admin' && (
          <AdminView
            currentUser={currentUser}
            onExitAdmin={() => { setAdminSupportThread(null); setActiveTab('profile'); }}
            initialSupportThread={adminSupportThread}
          />
        )}
      </main>

      {/* FLOATING 5-ITEM PILL DOCK: Discover Â· Match Â· Lifestyle Â· Jobs Â· Events
          Anchored to the VISUAL viewport (--app-vh), not the layout viewport:
          on phones with an address bar or keyboard, `fixed bottom-3` alone
          drops the dock below the visible area on non-scrolling pages like
          Discover, so every nav tap appears dead. */}
      <nav
        id="bottom-navigation-bar"
        className="fixed left-1/2 -translate-x-1/2 z-[45] w-[94%] max-w-md bg-white/95 backdrop-blur-md border border-[#E5D7CE] rounded-full shadow-2xl px-2 py-1.5"
      >
        <div className="grid grid-cols-5 items-center">
          <button
            type="button"
            onClick={() => setActiveTab('discover')}
            className={`flex flex-col items-center justify-center py-1.5 px-1 rounded-full transition cursor-pointer whitespace-nowrap shrink-0 ${
              activeTab === 'discover'
                ? 'bg-[#FF4A70]/10 text-[#FF4A70] font-bold'
                : 'text-[#8A767E] hover:text-[#2D151E]'
            }`}
          >
            <Flame size={18} className={activeTab === 'discover' ? 'fill-[#FF4A70]/20' : ''} />
            <span className="text-[10px] mt-0.5">{t.navDiscover}</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('matches')}
            className={`flex flex-col items-center justify-center py-1.5 px-1 rounded-full transition cursor-pointer whitespace-nowrap shrink-0 ${
              activeTab === 'matches'
                ? 'bg-[#FF4A70]/10 text-[#FF4A70] font-bold'
                : 'text-[#8A767E] hover:text-[#2D151E]'
            }`}
          >
            <MessageCircle size={18} />
            <span className="text-[10px] mt-0.5">{t.navMatch}</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('lifestyle')}
            className={`flex flex-col items-center justify-center py-1.5 px-1 rounded-full transition cursor-pointer whitespace-nowrap shrink-0 ${
              isInsideLifestyleBranch
                ? 'bg-[#FF4A70]/10 text-[#FF4A70] font-bold'
                : 'text-[#8A767E] hover:text-[#2D151E]'
            }`}
          >
            <Sparkles size={18} />
            <span className="text-[10px] mt-0.5">{t.navLifestyle}</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('jobs')}
            className={`flex flex-col items-center justify-center py-1.5 px-1 rounded-full transition cursor-pointer whitespace-nowrap shrink-0 ${
              activeTab === 'jobs'
                ? 'bg-[#FF4A70]/10 text-[#FF4A70] font-bold'
                : 'text-[#8A767E] hover:text-[#2D151E]'
            }`}
          >
            <Briefcase size={18} />
            <span className="text-[10px] mt-0.5">{t.navJobs}</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('events')}
            className={`flex flex-col items-center justify-center py-1.5 px-1 rounded-full transition cursor-pointer whitespace-nowrap shrink-0 ${
              activeTab === 'events'
                ? 'bg-[#FF4A70]/10 text-[#FF4A70] font-bold'
                : 'text-[#8A767E] hover:text-[#2D151E]'
            }`}
          >
            <Calendar size={18} />
            <span className="text-[10px] mt-0.5">{t.navEvents}</span>
          </button>
        </div>
      </nav>

      {/* ACTIVE BROADCAST ANNOUNCEMENT POP-UP */}
      {activeBroadcast && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white border border-[#EFE3DB] rounded-3xl max-w-sm w-full p-5 space-y-3 shadow-2xl">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-extrabold px-2.5 py-0.5 rounded-full bg-[#FF4A70]/10 text-[#FF4A70] flex items-center gap-1">
                <Radio size={11} />{' '}
                {lang === 'fr' ? 'ANNONCE SYSTÃˆME' : 'SYSTEM ANNOUNCEMENT'} ({activeBroadcast.targetTown})
              </span>
              <button type="button" onClick={handleDismissBroadcast} className="cursor-pointer">
                <X size={16} />
              </button>
            </div>
            <h3 className="text-base font-black text-[#2D151E]">{activeBroadcast.title}</h3>
            <p className="text-xs text-[#2D151E]/90 leading-relaxed">{activeBroadcast.message}</p>
            <button
              type="button"
              onClick={handleDismissBroadcast}
              className="w-full py-2.5 rounded-full bg-gradient-to-r from-[#F73B66] to-[#FF874F] text-white text-xs font-extrabold cursor-pointer"
            >
              {lang === 'fr' ? 'Compris' : 'Got It'}
            </button>
          </div>
        </div>
      )}

      {/* MODALS */}
      {activeChat && (
        <ChatModal
          currentUser={currentUser}
          conversation={activeChat.conversation}
          otherUser={activeChat.otherUser}
          onClose={() => setActiveChat(null)}
          onOpenProfile={(u) => setActiveProfileDetail(u)}
          onGiftSpark={(recipient) => setActiveGiftUser(recipient)}
          onReportVoiceIdentity={(conv, other) =>
            setActiveVoiceReport({ reportedUser: other, conversation: conv })
          }
          onStartCall={(callType, peerUser, conv) => {
            setActiveCall({
              mode: 'outgoing',
              peerUser,
              callType,
              callId: `call_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
              conversationId: conv.id
            });
          }}
          onRefresh={refreshData}
        />
      )}

      {activeCall && (
        <WebRTCCallModal
          key={activeCall.callId}
          currentUser={currentUser}
          peerUser={activeCall.peerUser}
          callType={activeCall.callType}
          mode={activeCall.mode}
          callId={activeCall.callId}
          conversationId={activeCall.conversationId}
          initialOffer={activeCall.initialOffer}
          autoAnswer={activeCall.autoAnswer}
          onClose={() => setActiveCall(null)}
        />
      )}

      {isSupportChatOpen && (
        <PlatformSupportChatModal
          currentUser={currentUser}
          onClose={() => setIsSupportChatOpen(false)}
          onRefresh={refreshData}
        />
      )}

      <RegistrationModal
        isOpen={registrationModal}
        initialMode="upgrade"
        existingUser={currentUser}
        onClose={() => setRegistrationModal(false)}
        onRegistered={(user) => {
          setCurrentUser(user);
          if (user.preferredLanguage) {
            setLanguage(user.preferredLanguage);
          }
          setIsLoggedIn(true);
          setRegistrationModal(false);
          refreshData(user);
          showToast(
            user.registrationTier === 'full'
              ? lang === 'fr'
                ? 'Inscription complÃ¨te rÃ©ussie !'
                : 'Full Registration complete!'
              : lang === 'fr'
              ? 'Profil mis Ã  jour !'
              : 'Profile updated!'
          );
        }}
      />

      <KYCVerificationModal
        currentUser={currentUser}
        isOpen={isKYCOpen}
        onClose={() => setIsKYCOpen(false)}
        onSubmitted={() => refreshData()}
      />

      {activeVoiceReport && (
        <VoiceReportModal
          currentUser={currentUser}
          reportedUser={activeVoiceReport.reportedUser}
          conversation={activeVoiceReport.conversation}
          onClose={() => setActiveVoiceReport(null)}
          onSubmitted={() => {
            setActiveVoiceReport(null);
            refreshData();
          }}
        />
      )}

      {activeGiftUser && (
        <GiftSparkModal
          currentUser={currentUser}
          recipient={activeGiftUser}
          onClose={() => setActiveGiftUser(null)}
          onGiftSent={() => {
            setActiveGiftUser(null);
            refreshData();
          }}
        />
      )}

      {activeProfileDetail && (
        <ProfileDetailModal
          user={activeProfileDetail}
          onClose={() => setActiveProfileDetail(null)}
          onGift={() => {
            const u = activeProfileDetail;
            setActiveProfileDetail(null);
            setActiveGiftUser(u);
          }}
          onReport={() => {
            const u = activeProfileDetail;
            setActiveProfileDetail(null);
            setActiveVoiceReport({ reportedUser: u });
          }}
          onLike={() => handleLikeFromProfile(activeProfileDetail)}
        />
      )}

      {isNotificationsOpen && (
        <NotificationsModal
          notifications={notifications}
          onClose={() => setIsNotificationsOpen(false)}
          onClearAll={() => {
            storage.clearNotifications(currentUser.id);
            // Persist the clear server-side too, otherwise hydration brings
            // the same rows back as unread on the next sync.
            markReadReliable({ action: 'clear' });
            refreshData();
          }}
          onMarkAllRead={() => {
            storage.markAllNotificationsAsRead(currentUser.id);
            markReadReliable({});
            refreshData();
          }}
          onSelectNotification={handleNotificationClick}
        />
      )}

      <ReferralPromoModal
        isOpen={isReferralPromoOpen}
        currentUser={currentUser}
        onClose={handleCloseReferralPromo}
        onNavigateToProfile={() => {
          handleCloseReferralPromo();
          setActiveTab('profile');
        }}
      />

      {isLoggedIn && !needsProfileCompletion && <NotificationConsentBanner />}

      {needsProfileCompletion && (
        <ProfileCompletionGate
          currentUser={currentUser}
          onCompleted={handleProfileCompletion}
        />
      )}
    </div>
  );
}
