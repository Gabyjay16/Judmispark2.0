import React, { useState, useEffect, useRef } from 'react';
import { 
  UserProfile, 
  Advertisement, 
  TownLocation 
} from '../types';
import { storage } from '../utils/storage';
import { useTranslation } from '../utils/i18n';
import { AudioPlayer } from './AudioPlayer';
import { DiscoverMediaCarousel } from './DiscoverMediaCarousel';
import { DiscoverFilterModal } from './DiscoverFilterModal';
import { 
  DiscoverFilterOptions, 
  DEFAULT_DISCOVER_FILTERS, 
  MatchScoreResult,
  filterAndRankProfiles 
} from '../utils/matchingAlgorithm';
import confetti from 'canvas-confetti';
import { 
  Heart, 
  X, 
  MapPin, 
  ShieldCheck, 
  Flag, 
  Sparkles, 
  ExternalLink,
  ChevronRight, 
  Filter, 
  Repeat,
  Trash2,
  Info,
  Sliders,
  Gift,
  RotateCcw,
  UserPlus,
  UserCheck
} from 'lucide-react';

interface DiscoverViewProps {
  currentUser: UserProfile;
  onMatchCreated: (matchedUser: UserProfile) => void;
  onOpenProfile: (user: UserProfile) => void;
  onReportUser: (user: UserProfile) => void;
  onBlockUser: (user: UserProfile) => void;
  onGiftSpark?: (user: UserProfile) => void;
  onRefreshUser?: () => void;
}

export const DiscoverView: React.FC<DiscoverViewProps> = ({
  currentUser,
  onMatchCreated,
  onOpenProfile,
  onReportUser,
  onBlockUser,
  onGiftSpark,
  onRefreshUser
}) => {
  const { lang } = useTranslation();
  const txText = (en: string, fr: string) => (lang === 'fr' ? fr : en);
  const hasVip = storage.hasVipAccess(currentUser);
  const [rankedProfiles, setRankedProfiles] = useState<{ profile: UserProfile; match: MatchScoreResult }[]>([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [interactionCount, setInteractionCount] = useState(0);
  const [nextAdThreshold, setNextAdThreshold] = useState(3); // 3 or 4
  const [activeAd, setActiveAd] = useState<Advertisement | null>(null);
  const [filters, setFilters] = useState<DiscoverFilterOptions>(DEFAULT_DISCOVER_FILTERS);
  const [isFilterModalOpen, setIsFilterModalOpen] = useState(false);
  const [isMatchPopupOpen, setIsMatchPopupOpen] = useState(false);
  const [lastMatchedUser, setLastMatchedUser] = useState<UserProfile | null>(null);
  const [feedbackToast, setFeedbackToast] = useState<{ id: number; type: 'greeting' | 'like' | 'removed' | 'follow' | 'unfollow'; title: string; subtitle?: string } | null>(null);
  const [likedProfileIds, setLikedProfileIds] = useState<Set<string>>(new Set());
  const [followedIds, setFollowedIds] = useState<string[]>(() => storage.getFollowedUserIds(currentUser.id));
  const [followBusyId, setFollowBusyId] = useState<string | null>(null);
  const hintsSeenKey = `judmispark_discover_hints_seen_${currentUser.id}`;
  const [showOnboardingHints, setShowOnboardingHints] = useState<boolean>(() => {
    try {
      return !currentUser.hasSeenDiscoverHints && localStorage.getItem(hintsSeenKey) !== '1';
    } catch {
      return !currentUser.hasSeenDiscoverHints;
    }
  });

  const clickTimerRef = useRef<NodeJS.Timeout | null>(null);
  const lastTapTimeRef = useRef<number>(0);

  const dismissOnboardingHints = () => {
    if (!showOnboardingHints) return;
    setShowOnboardingHints(false);
    try {
      localStorage.setItem(hintsSeenKey, '1');
    } catch {
      // Ignore storage failures; the server-side flag still persists.
    }
    if (!currentUser.hasSeenDiscoverHints) {
      const updated = { ...currentUser, hasSeenDiscoverHints: true };
      storage.updateUser(updated);
      onRefreshUser?.();
    }
  };

  // Auto-dismiss feedback toast
  useEffect(() => {
    if (feedbackToast) {
      const timer = setTimeout(() => {
        setFeedbackToast(null);
      }, 3500);
      return () => clearTimeout(timer);
    }
  }, [feedbackToast]);

  // Clear pending single-tap like timer if the user switches tabs mid-tap.
  useEffect(() => {
    return () => {
      if (clickTimerRef.current) {
        clearTimeout(clickTimerRef.current);
        clickTimerRef.current = null;
      }
    };
  }, []);

  // Load profiles only when the user or filters change. There is deliberately NO
  // storage-hydration listener: App.tsx dispatches that event every 20s, which made
  // the card change on its own. ONLY explicit user actions change the profile.
  useEffect(() => {
    loadProfiles();
  }, [currentUser.id, filters]);

  const displayedProfileIdRef = useRef<string | null>(null);

  const loadProfiles = () => {
    const allUsers = storage.getUsers();
    const blocked = new Set(storage.getBlockedIds());

    // Never exclude swiped IDs — profiles loop back around instead of disappearing.
    let ranked = filterAndRankProfiles(allUsers, currentUser, filters, new Set(), blocked);
    // Discovery must never be empty: if the active filters exclude everyone, fall
    // back to all eligible members with the default filters, then (last resort) to
    // every other member so there is always someone on screen.
    if (ranked.length === 0) {
      ranked = filterAndRankProfiles(allUsers, currentUser, DEFAULT_DISCOVER_FILTERS, new Set(), blocked);
    }
    if (ranked.length === 0) {
      ranked = filterAndRankProfiles(allUsers, currentUser, DEFAULT_DISCOVER_FILTERS, new Set(), new Set());
    }

    setRankedProfiles(ranked);
    // Refresh the LIST (new members, fresh photos, re-ranked scores) but PIN the
    // profile currently on screen by its id. The displayed profile therefore
    // only changes when the USER presses Next/Prev/Pass — never on hydration.
    const wantedId = displayedProfileIdRef.current;
    if (ranked.length === 0) {
      setCurrentIndex(0);
      return;
    }
    if (wantedId) {
      const idx = ranked.findIndex((r) => r.profile.id === wantedId);
      if (idx >= 0) {
        setCurrentIndex(idx);
        return;
      }
    }
    setCurrentIndex((prev) => Math.min(prev, ranked.length - 1));
  };

  // Re-run loadProfiles whenever storage finishes hydrating from the server so
  // new members appear — without swapping the card the user is looking at.
  useEffect(() => {
    const onHydrated = () => {
      loadProfiles();
      setFollowedIds(storage.getFollowedUserIds(currentUser.id));
    };
    window.addEventListener('judmispark_storage_hydrated', onHydrated);
    return () => window.removeEventListener('judmispark_storage_hydrated', onHydrated);
  }, [currentUser.id, filters]);

  useEffect(() => {
    setFollowedIds(storage.getFollowedUserIds(currentUser.id));
  }, [currentUser.id]);

  // Follow the displayed member (server-synced + they get notified). Unlike
  // Like/Pass, following never changes the displayed profile.
  const handleToggleFollow = async (profile: UserProfile) => {
    if (followBusyId === profile.id) return;
    const wasFollowing = followedIds.includes(profile.id);
    const next = !wasFollowing;
    setFollowBusyId(profile.id);
    setFollowedIds((prev) =>
      next ? Array.from(new Set([...prev, profile.id])) : prev.filter((id) => id !== profile.id)
    );
    const result = await storage.setFollowUser(currentUser.id, profile.id, next);
    setFollowBusyId(null);
    setFollowedIds(storage.getFollowedUserIds(currentUser.id));
    if (result === next) {
      setFeedbackToast({
        id: Date.now(),
        type: next ? 'follow' : 'unfollow',
        title: next
          ? txText(`Following ${profile.displayName}`, `Vous suivez ${profile.displayName}`)
          : txText(`Unfollowed ${profile.displayName}`, `Vous ne suivez plus ${profile.displayName}`),
        subtitle: next
          ? txText('Their 24h feed is now in Lifestyle.', 'Son fil 24h est maintenant dans Lifestyle.')
          : txText('Removed from your Lifestyle 24h feed.', 'Retiré de votre fil 24h Lifestyle.')
      });
    } else {
      setFeedbackToast({
        id: Date.now(),
        type: 'removed',
        title: txText('Could not update follow. Please try again.', 'Impossible de modifier l’abonnement. Réessayez.')
      });
    }
  };

  // Follow pill — sits on the same line as the voice introduction, pinned to
  // the right edge of the card, so the card keeps its compact height.
  const renderFollowPill = (profile: UserProfile) => {
    const isFollowing = followedIds.includes(profile.id);
    const busy = followBusyId === profile.id;
    return (
      <button
        id="discover-follow-btn"
        type="button"
        disabled={busy}
        onClick={() => {
          dismissOnboardingHints();
          void handleToggleFollow(profile);
        }}
        className={`px-3.5 py-1.5 rounded-full text-[11px] font-semibold tracking-wide flex items-center gap-1.5 shrink-0 transition-all active:scale-95 cursor-pointer disabled:opacity-60 ${
          isFollowing
            ? 'bg-[#FF4A70]/10 border border-[#FF4A70]/25 text-[#C93355] hover:bg-[#FF4A70]/15'
            : 'bg-[#2D151E] text-white border border-[#2D151E] hover:bg-[#3F202C] shadow-[0_2px_6px_rgba(45,21,30,0.18)]'
        }`}
        title={isFollowing ? txText('Unfollow', 'Ne plus suivre') : txText('Follow', 'Suivre')}
      >
        {isFollowing ? (
          <UserCheck size={13} className="text-[#FF4A70]" />
        ) : (
          <UserPlus size={13} className="text-[#FF7B60]" />
        )}
        <span>{isFollowing ? txText('Following', 'Abonné') : txText('Follow', 'Suivre')}</span>
      </button>
    );
  };

  // Clamp (never reset to 0) so discovery always shows a member without jumping.
  const safeIndex = rankedProfiles.length > 0
    ? Math.min(currentIndex, rankedProfiles.length - 1)
    : currentIndex;
  const currentScored = rankedProfiles[safeIndex];
  const currentProfile = currentScored?.profile;
  // Remember which profile is currently displayed so the hydration refresh can
  // keep it pinned while the user is browsing.
  displayedProfileIdRef.current = currentProfile?.id ?? displayedProfileIdRef.current;

  // When only one member has a verified uploaded photo, Next/Pass/arrows wrap
  // back to the same person and look broken. Explain why instead of failing
  // silently so the user knows the buttons are working and more members appear
  // as soon as they complete full registration.
  const showNoMoreProfilesToast = () => {
    setFeedbackToast({
      id: Date.now(),
      type: 'removed',
      title: txText("You've seen everyone for now", 'Vous avez vu tout le monde pour le moment'),
      subtitle: txText(
        `${rankedProfiles.length} verified photo profile online — more appear automatically`,
        `${rankedProfiles.length} profil avec photo vérifiée en ligne — d’autres apparaîtront automatiquement`
      )
    });
  };

  // Sync the pinned id the moment the USER navigates (before React re-renders)
  // so a hydration refresh landing in between can never snap back.
  const goToProfileIndex = (next: number) => {
    if (rankedProfiles.length === 0) return;
    if (rankedProfiles.length === 1) {
      showNoMoreProfilesToast();
      return;
    }
    const wrapped = ((next % rankedProfiles.length) + rankedProfiles.length) % rankedProfiles.length;
    displayedProfileIdRef.current = rankedProfiles[wrapped]?.profile.id ?? displayedProfileIdRef.current;
    setCurrentIndex(wrapped);
  };

  const goToNextProfile = () => {
    dismissOnboardingHints();
    if (rankedProfiles.length === 0) return;
    if (rankedProfiles.length === 1) {
      showNoMoreProfilesToast();
      return;
    }
    const newCount = interactionCount + 1;
    setInteractionCount(newCount);

    // Premium members enjoy ad-free browsing
    if (!hasVip && newCount >= nextAdThreshold) {
      const ads = storage.getAds().filter(a => a.active);
      if (ads.length > 0) {
        const randomAd = ads[Math.floor(Math.random() * ads.length)];
        setActiveAd(randomAd);
        storage.recordAdImpression(randomAd.id);
        setNextAdThreshold(Math.random() > 0.5 ? 3 : 4);
        setInteractionCount(0);
        return;
      }
    }

    goToProfileIndex(safeIndex + 1);
  };

  const goToPrevProfile = () => {
    dismissOnboardingHints();
    if (rankedProfiles.length === 0) return;
    if (rankedProfiles.length === 1) {
      showNoMoreProfilesToast();
      return;
    }
    goToProfileIndex(safeIndex - 1);
  };

  const handleStandardLike = (currentProfile: UserProfile) => {
    setLikedProfileIds(prev => new Set(prev).add(currentProfile.id));
    storage.addLike(currentUser.id, currentProfile.id, 'single_tap_like');

    // Ensure match record exists
    const matches = storage.getMatches();
    const existingMatch = matches.find(m => 
      m.participants.includes(currentUser.id) && m.participants.includes(currentProfile.id)
    );

    if (!existingMatch) {
      const matchId = `match_${currentUser.id}_${currentProfile.id}_${Date.now()}`;
      const newMatch = {
        id: matchId,
        participants: [currentUser.id, currentProfile.id] as [string, string],
        matchedAt: new Date().toISOString(),
        lastMessageAt: new Date().toISOString(),
        lastMessageText: lang === 'fr' ? 'Profil aimé ❤️' : 'Liked profile ❤️',
        lastMessageSenderId: currentUser.id,
        userMessageCounts: {
          [currentUser.id]: 0,
          [currentProfile.id]: 0
        },
        userHasSentVoiceNote: {
          [currentUser.id]: false,
          [currentProfile.id]: false
        },
        isVoiceVerified: false,
        isIdentityRevealed: {
          [currentUser.id]: false,
          [currentProfile.id]: false
        },
        unreadCountByUser: {
          [currentUser.id]: 0,
          [currentProfile.id]: 0
        },
        status: 'active' as const,
        isLikedMatch: true,
        matchSource: 'like' as const
      };
      storage.setMatches([newMatch, ...matches]);
    } else {
      existingMatch.isLikedMatch = true;
      storage.setMatches(matches.map(m => m.id === existingMatch.id ? existingMatch : m));
    }

    // Gentle micro celebration
    try {
      confetti({
        particleCount: 15,
        spread: 30,
        origin: { y: 0.85 }
      });
    } catch {
      // ignore
    }

    // Show feedback popup with hint (keep profile card on screen)
    setFeedbackToast({
      id: Date.now(),
      type: 'like',
      title: lang === 'fr' ? `Profil de ${currentProfile.displayName} aimé ❤️` : `Liked ${currentProfile.displayName}'s profile ❤️`,
      subtitle: lang === 'fr'
        ? 'Double-tapez le cœur pour envoyer un Bonjour instantané 👋'
        : 'Double-tap the heart to send instant Hello 👋'
    });
  };

  const handleSendGreetingMessage = (currentProfile: UserProfile) => {
    setLikedProfileIds(prev => new Set(prev).add(currentProfile.id));
    storage.addLike(currentUser.id, currentProfile.id, 'greeting');

    const greetingText = lang === 'fr'
      ? `Bonjour ${currentProfile.displayName} ! 👋`
      : `Hello ${currentProfile.displayName}! 👋`;
    const matches = storage.getMatches();
    const existingMatch = matches.find(m => 
      m.participants.includes(currentUser.id) && m.participants.includes(currentProfile.id)
    );

    const matchId = existingMatch ? existingMatch.id : `match_${currentUser.id}_${currentProfile.id}_${Date.now()}`;

    if (!existingMatch) {
      const newMatch = {
        id: matchId,
        participants: [currentUser.id, currentProfile.id] as [string, string],
        matchedAt: new Date().toISOString(),
        lastMessageAt: new Date().toISOString(),
        lastMessageText: greetingText,
        lastMessageSenderId: currentUser.id,
        userMessageCounts: {
          [currentUser.id]: 1,
          [currentProfile.id]: 0
        },
        userHasSentVoiceNote: {
          [currentUser.id]: false,
          [currentProfile.id]: false
        },
        isVoiceVerified: false,
        isIdentityRevealed: {
          [currentUser.id]: false,
          [currentProfile.id]: false
        },
        unreadCountByUser: {
          [currentUser.id]: 0,
          [currentProfile.id]: 1
        },
        status: 'active' as const,
        matchSource: 'double_tap_greeting' as const
      };

      storage.setMatches([newMatch, ...matches]);
    } else {
      existingMatch.lastMessageAt = new Date().toISOString();
      existingMatch.lastMessageText = greetingText;
      existingMatch.lastMessageSenderId = currentUser.id;
      existingMatch.matchSource = existingMatch.matchSource || 'double_tap_greeting';
      existingMatch.userMessageCounts[currentUser.id] = (existingMatch.userMessageCounts[currentUser.id] || 0) + 1;
      storage.setMatches(matches.map(m => m.id === existingMatch.id ? existingMatch : m));
    }

    // Add the chat message into conversation storage
    const newChatMessage = {
      id: `msg_greet_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      conversationId: matchId,
      senderId: currentUser.id,
      receiverId: currentProfile.id,
      text: greetingText,
      isVoiceNote: false,
      createdAt: new Date().toISOString(),
      read: false
    };
    const messages = storage.getMessages();
    storage.setMessages([...messages, newChatMessage]);

    // Add in-app notification
    storage.addNotification({
      id: `notif_${Date.now()}`,
      userId: currentUser.id,
      title: lang === 'fr'
        ? `Message envoyé à ${currentProfile.displayName} 👋`
        : `Greeting sent to ${currentProfile.displayName} 👋`,
      message: lang === 'fr'
        ? `Envoyé dans Messages en attente : "${greetingText}"`
        : `Sent to Awaiting Messages: "${greetingText}"`,
      type: 'match',
      relatedId: matchId,
      read: false,
      createdAt: new Date().toISOString()
    });

    // Show confirmation pop-up at the bottom — card stays on screen until user advances
    setFeedbackToast({
      id: Date.now(),
      type: 'greeting',
      title: lang === 'fr'
        ? `Salutation envoyée à ${currentProfile.displayName} 👋`
        : `Greeting sent to ${currentProfile.displayName} 👋`,
      subtitle: lang === 'fr'
        ? `"${greetingText}" • En attente de réponse`
        : `"${greetingText}" • Moved to Awaiting Messages`
    });

    // Micro heart confetti celebration
    try {
      confetti({
        particleCount: 35,
        spread: 50,
        origin: { y: 0.8 }
      });
    } catch {
      // ignore
    }
  };

  const handleHeartClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (!currentProfile) return;

    const now = Date.now();
    const timeSinceLastTap = now - lastTapTimeRef.current;

    if (timeSinceLastTap > 0 && timeSinceLastTap < 350) {
      // Double tap detected -> instant greeting
      if (clickTimerRef.current) {
        clearTimeout(clickTimerRef.current);
        clickTimerRef.current = null;
      }
      lastTapTimeRef.current = 0;
      handleSendGreetingMessage(currentProfile);
    } else {
      // First tap -> schedule single tap (standard like)
      lastTapTimeRef.current = now;
      if (clickTimerRef.current) {
        clearTimeout(clickTimerRef.current);
      }
      clickTimerRef.current = setTimeout(() => {
        handleStandardLike(currentProfile);
        clickTimerRef.current = null;
        lastTapTimeRef.current = 0;
      }, 280);
    }
  };

  const handleRewindPass = () => {
    if (!hasVip) {
      setFeedbackToast({
        id: Date.now(),
        type: 'removed',
        title: txText('Premium Rewind Pass', 'Retour en arrière VIP'),
        subtitle: txText(
          'Invite 1 friend or unlock VIP to undo passes within 24h',
          'Invitez 1 ami ou débloquez le VIP pour annuler vos passages sous 24h'
        )
      });
      return;
    }
    const restored = storage.rewindLastPass();
    if (!restored) {
      setFeedbackToast({
        id: Date.now(),
        type: 'removed',
        title: txText('No recent pass to rewind', 'Aucun passage récent à annuler'),
        subtitle: txText(
          'Only passes from the last 24 hours can be rewound',
          'Seuls les passages des dernières 24 heures peuvent être annulés'
        )
      });
      return;
    }
    loadProfiles();
    setFeedbackToast({
      id: Date.now(),
      type: 'like',
      title: txText(`Rewound ${restored.displayName}'s profile ↺`, `Profil de ${restored.displayName} restauré ↺`),
      subtitle: txText('Restored back to your Discover feed', 'Remis dans votre fil Découvrir')
    });
  };

  const handleInteraction = (type: 'like' | 'pass') => {
    dismissOnboardingHints();
    if (!currentProfile) return;

    if (type === 'like' && currentUser.registrationTier !== 'full') {
      setFeedbackToast({
        id: Date.now(),
        type: 'removed',
        title: txText('Full registration required', 'Inscription complète requise'),
        subtitle: txText(
          'Complete full registration to like and match with people',
          'Terminez l’inscription complète pour aimer et matcher avec les gens'
        )
      });
      return;
    }

    if (type === 'pass') {
      if (rankedProfiles.length <= 1) {
        showNoMoreProfilesToast();
        return;
      }
      const passedName = currentProfile.displayName;
      storage.recordPass(currentProfile.id);

      // Keep the card in the list. Discovery loops back to the start once every
      // member has been seen, so the feed is never exhausted or blank.
      goToProfileIndex(safeIndex + 1);

      setFeedbackToast({
        id: Date.now(),
        type: 'removed',
        title: txText('Profile skipped', 'Profil passé'),
        subtitle: txText(
          `${passedName} skipped${hasVip ? ' (Rewind available 24h)' : ''}`,
          `${passedName} passé${hasVip ? ' (Retour disponible 24h)' : ''}`
        )
      });

      return;
    }

    if (type === 'like') {
      handleStandardLike(currentProfile);
    }
  };

  const handleDismissAd = () => {
    setActiveAd(null);
    if (rankedProfiles.length > 0) goToProfileIndex(safeIndex + 1);
  };

  const handleAdClick = () => {
    if (activeAd) {
      storage.recordAdClick(activeAd.id);
    }
  };

  const isCurrentProfileLiked = currentProfile ? likedProfileIds.has(currentProfile.id) : false;

  // Compute a short human-friendly summary of active filter
  const filterSummary = React.useMemo(() => {
    const isDefaultSort = filters.sortMode === 'best_match';
    const isAllTowns = filters.town === 'All';
    const isDefaultAge = filters.minAge === 18 && filters.maxAge === 55;
    const isAllIntentions = filters.intention === 'All';

    if (isDefaultSort && isAllTowns && isDefaultAge && isAllIntentions) {
      return lang === 'fr' ? '⚡ Meilleur match' : '⚡ Best Match';
    }

    const parts: string[] = [];
    if (filters.sortMode === 'best_match') parts.push(lang === 'fr' ? '⚡ Match' : '⚡ Match');
    else if (filters.sortMode === 'same_town') parts.push(lang === 'fr' ? '📍 Ville' : '📍 City');
    else if (filters.sortMode === 'most_recent') parts.push(lang === 'fr' ? '🕒 Récent' : '🕒 New');

    if (!isAllTowns) parts.push(filters.town);
    if (!isDefaultAge) parts.push(`${filters.minAge}-${filters.maxAge}${lang === 'fr' ? ' ans' : 'y'}`);
    if (!isAllIntentions) parts.push(filters.intention);

    return parts.join(' • ');
  }, [filters, lang]);

  return (
    <div id="discover-container" className="max-w-md mx-auto w-full px-3 pt-1 pb-2 h-[calc(var(--app-vh,100dvh)-12.5rem)] sm:h-[calc(var(--app-vh,100dvh)-7.5rem)] overflow-hidden flex flex-col justify-start">
      {/* FILTER & ALGORITHM MODAL */}
      <DiscoverFilterModal
        isOpen={isFilterModalOpen}
        onClose={() => setIsFilterModalOpen(false)}
        currentFilters={filters}
        onApplyFilters={(newFilters) => {
          setFilters(newFilters);
        }}
        currentUserTown={currentUser.town}
        totalMatchingCount={rankedProfiles.length}
      />

      {/* MATCH MODAL POPUP */}
      {isMatchPopupOpen && lastMatchedUser && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in">
          <div className="bg-white border border-[#EFE3DB] rounded-3xl p-6 max-w-sm w-full text-center shadow-2xl">
            <div className="w-14 h-14 rounded-2xl bg-gradient-to-tr from-[#FF4A70] to-[#FF7B60] text-white flex items-center justify-center mx-auto mb-3 shadow-lg shadow-rose-500/25">
              <Sparkles size={28} />
            </div>
            <span className="text-[11px] font-bold text-[#FF4A70] tracking-wider uppercase">
              {txText("It's a Judmi Match!", "C'est un Match Judmi !")}
            </span>
            <h3 className="text-xl font-extrabold text-[#2D151E] mt-1">
              {txText(`You and ${lastMatchedUser.displayName}`, `Vous et ${lastMatchedUser.displayName}`)}
            </h3>
            <p className="text-xs text-[#7A666F] mt-1 mb-4">
              {txText(
                'You both felt a connection! Remember: Match chats require exchanging voice notes within 5 messages.',
                'Vous avez tous les deux ressenti une connexion ! Rappel : les discussions nécessitent un message vocal dans les 5 messages.'
              )}
            </p>

            <div className="flex items-center justify-center gap-3 mb-5">
              <img 
                src={currentUser.profilePicture} 
                alt={txText('You', 'Vous')} 
                className="w-16 h-16 rounded-full object-cover border-2 border-[#FF4A70] shadow-md"
              />
              <div className="w-8 h-8 rounded-full bg-[#FF4A70]/15 border border-[#FF4A70]/30 flex items-center justify-center text-[#FF4A70] font-bold">
                ⚡
              </div>
              <img 
                src={lastMatchedUser.profilePicture} 
                alt={lastMatchedUser.displayName} 
                className="w-16 h-16 rounded-full object-cover border-2 border-[#FF4A70] shadow-md"
              />
            </div>

            <div className="space-y-2">
              <button
                type="button"
                onClick={() => {
                  setIsMatchPopupOpen(false);
                  onMatchCreated(lastMatchedUser);
                }}
                className="w-full py-3.5 rounded-full bg-gradient-to-r from-[#F73B66] via-[#FF5864] to-[#FF874F] text-white font-extrabold text-xs shadow-md shadow-rose-500/25 transition hover:opacity-95"
              >
                {txText('Send Voice Note or Message', 'Envoyer un vocal ou un message')}
              </button>
              <button
                type="button"
                onClick={() => setIsMatchPopupOpen(false)}
                className="w-full py-2 text-xs font-semibold text-[#8A767E] hover:text-[#2D151E] transition cursor-pointer"
              >
                {txText('Keep Discovering', 'Continuer à découvrir')}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ADVERTISEMENT CARD (Inserted every 3-4 profiles) */}
      {activeAd ? (
        <div id="advertisement-card" className="flex-1 min-h-0 flex flex-col bg-white border border-[#EFE3DB] rounded-3xl overflow-hidden shadow-xl relative">
          <div className="relative h-60 sm:h-64 w-full overflow-hidden bg-neutral-950">
            <img 
              src={activeAd.imageUrl} 
              alt={activeAd.title} 
              className="w-full h-full object-cover"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-[#2D151E] via-transparent to-black/40" />
            
            {/* SPONSORED Badge */}
            <div className="absolute top-4 left-4 bg-amber-400 text-neutral-950 text-[10px] font-black tracking-wider uppercase px-2.5 py-1 rounded-full shadow-md flex items-center gap-1">
              <span>{txText('SPONSORED', 'SPONSORISÉ')}</span>
            </div>

            <div className="absolute top-4 right-4 text-xs text-white bg-black/60 backdrop-blur-md px-2.5 py-1 rounded-full border border-white/20">
              {activeAd.advertiserName}
            </div>
          </div>

          <div className="p-4 flex-1 flex flex-col justify-between bg-white">
            <div>
              <h3 className="text-base font-bold text-[#2D151E] mb-1">
                {activeAd.title}
              </h3>
              <p className="text-xs text-[#7A666F] leading-relaxed mb-3">
                {activeAd.description}
              </p>
              <div className="flex items-center gap-2 text-[11px] text-[#8A767E] mb-3">
                <MapPin size={12} className="text-[#FF4A70]" />
                <span>{txText('Featured for:', 'Mis en avant pour :')} {activeAd.targetTowns.join(', ')}</span>
              </div>
            </div>

            <div className="space-y-2 pt-2 border-t border-[#F2E7DF]">
              <a
                href={activeAd.destinationUrl}
                target="_blank"
                rel="noopener noreferrer"
                onClick={handleAdClick}
                className="w-full py-3 rounded-full bg-gradient-to-r from-[#F73B66] via-[#FF5864] to-[#FF874F] text-white font-extrabold text-xs flex items-center justify-center gap-2 shadow-md shadow-rose-500/25 transition"
              >
                <span>{activeAd.ctaButtonText}</span>
                <ExternalLink size={14} />
              </a>

              <button
                type="button"
                onClick={handleDismissAd}
                className="w-full py-1.5 rounded-xl text-[#8A767E] hover:text-[#2D151E] text-xs font-semibold transition cursor-pointer"
              >
                {txText('Continue Discovering', 'Continuer à découvrir')}
              </button>
            </div>
          </div>
        </div>
      ) : currentProfile ? (
        /* MAIN PROFILE CARD */
        <div 
          id={`profile-card-${currentProfile.id}`}
          onClickCapture={showOnboardingHints ? dismissOnboardingHints : undefined}
          className="flex-1 min-h-0 flex flex-col bg-white border border-[#EFE3DB] rounded-3xl overflow-hidden shadow-xl relative group"
        >
          {/* Main Photo & Video Swiper Carousel with In-Card Location & Matching Algorithm Filter */}
          <DiscoverMediaCarousel
            user={currentProfile}
            selectedTownFilter={filters.town}
            filterSummary={filterSummary}
            matchScore={currentScored?.match.matchPercentage}
            matchReasons={currentScored?.match.reasons}
            onOpenFilterModal={() => setIsFilterModalOpen(true)}
            onOpenProfile={() => onOpenProfile(currentProfile)}
            onReportUser={() => onReportUser(currentProfile)}
            onBlockUser={() => onBlockUser(currentProfile)}
            onNextUser={goToNextProfile}
            onPrevUser={goToPrevProfile}
          />

          {/* Compact Card Body with Voice Note & Interests so full card fits on screen */}
          <div className="p-2.5 space-y-1.5 bg-white shrink-0 flex flex-col justify-between">
            {currentProfile.registrationTier === 'full' ? (
              <>
            {/* Voice Introduction + Follow share one line: the player stays
                centred and the Follow pill is pinned to the right edge. */}
            <div className="flex items-center justify-between gap-2 w-full rounded-full bg-[#FAF4F0] border border-[#EAE0D8] p-1 pl-1.5 shadow-[0_1px_2px_rgba(45,21,30,0.04)]">
              <div className="flex-1 min-w-0 flex items-center justify-start">
                <AudioPlayer
                  audioUrl={currentProfile.registrationVoiceUrl}
                  duration={currentProfile.registrationVoiceDuration || 4}
                  userName={currentProfile.displayName}
                  isRegistrationVoice={true}
                  seed={currentProfile.id}
                  compact={true}
                />
              </div>
              {renderFollowPill(currentProfile)}
            </div>

            {/* Interests Chips — show ALL mutual interests so nothing is hidden.
                Shared (mutual) interests are listed first and highlighted. */}
            {(() => {
              const shared = new Set(
                (currentScored?.match.sharedInterests || []).map(s => s.toLowerCase().trim())
              );
              const ordered = [...(currentProfile.interests || [])].sort((a, b) => {
                const aShared = shared.has(a.toLowerCase().trim()) ? 0 : 1;
                const bShared = shared.has(b.toLowerCase().trim()) ? 0 : 1;
                return aShared - bShared;
              });
              return (
                <div className="flex flex-wrap justify-center gap-1">
                  {ordered.map(interest => {
                    const isShared = shared.has(interest.toLowerCase().trim());
                    return (
                      <span
                        key={interest}
                        className={`text-[10px] font-semibold px-2 py-0.5 rounded-full border transition ${
                          isShared
                            ? 'bg-[#FF4A70]/10 text-[#FF4A70] border-[#FF4A70]/30 font-bold'
                            : 'bg-[#FAF4F0] text-[#7A666F] border-[#E9DDD5]'
                        }`}
                      >
                        {isShared ? `⚡ ${interest}` : interest}
                      </span>
                    );
                  })}
                </div>
              );
            })()}

              </>
            ) : (
              <>
                <div className="flex items-center justify-between gap-2 w-full rounded-full bg-amber-50 border border-amber-200 p-1 pl-3 shadow-[0_1px_2px_rgba(45,21,30,0.04)]">
                  <div className="min-w-0 flex-1 truncate text-[10px] text-amber-900"><span className="font-bold">
                    {txText('Not fully registered yet', 'Pas encore inscrit complètement')}
                  </span>
                  <span className="text-amber-800"> · 
                    {txText(
                      'This person has not completed full registration yet, so their voice introduction and other details are not available. You can still like their profile.',
                      'Cette personne n’a pas encore terminé son inscription complète, donc sa présentation vocale et les autres détails ne sont pas disponibles. Vous pouvez toujours aimer son profil.'
                    )}
                  </span>
                  <span className="font-semibold text-[#8A767E]"> · 
                    📍 {currentProfile.town}
                  </span>
                </div>
                
                  {renderFollowPill(currentProfile)}
                </div>
              </>
            )}

            {rankedProfiles.length <= 1 && (
              <p className="text-[10px] text-center text-[#8A767E] font-medium">
                {txText(
                  `${rankedProfiles.length} verified photo member online — others appear once they upload a real photo`,
                  `${rankedProfiles.length} membre avec photo vérifiée en ligne — les autres apparaîtront après avoir téléversé une vraie photo`
                )}
              </p>
            )}

            {/* Action Buttons: Rewind, Pass (X), Next, Gift, Like (Heart) */}
            <div className="flex items-center justify-center gap-2 pt-1 border-t border-[#F2E7DF]">
              {/* Rewind Pass (Premium) */}
              <button
                type="button"
                onClick={handleRewindPass}
                className="w-10 h-10 rounded-full bg-[#FAF4F0] hover:bg-[#F2E7DF] text-[#7A666F] hover:text-amber-600 flex items-center justify-center border border-[#E5D7CE] transition active:scale-95 cursor-pointer"
                title={hasVip ? txText('Rewind Last Pass (24h)', 'Annuler le dernier passage (24h)') : txText('Rewind Pass (VIP)', 'Retour en arrière (VIP)')}
              >
                <RotateCcw size={16} />
              </button>

              {/* Pass Button */}
              <button
                id="discover-pass-btn"
                type="button"
                onClick={() => handleInteraction('pass')}
                className="w-11 h-11 rounded-full bg-[#FAF4F0] hover:bg-[#F2E7DF] text-[#7A666F] hover:text-[#FF4A70] flex items-center justify-center shadow-sm border border-[#E5D7CE] transition hover:scale-105 active:scale-95 group cursor-pointer"
                title={txText('Pass', 'Passer')}
              >
                <X size={20} className="group-hover:rotate-90 transition-transform" />
              </button>

              {/* Swap Button */}
              <button
                id="discover-swap-btn"
                type="button"
                onClick={goToNextProfile}
                className="h-10 px-3.5 rounded-full bg-[#2D151E] hover:bg-black text-white flex items-center gap-1.5 border border-[#2D151E] shadow-md transition active:scale-95 font-bold text-xs cursor-pointer"
                title={lang === 'fr' ? 'Profil suivant' : 'Next Profile'}
              >
                <Repeat size={14} className="text-[#FF7B60]" />
                <span>{lang === 'fr' ? 'Suivant' : 'Next'}</span>
              </button>

              {/* Send Money Gift Directly */}
              {onGiftSpark && (
                <button
                  type="button"
                  onClick={() => onGiftSpark(currentProfile)}
                  className="w-10 h-10 rounded-full bg-amber-50 hover:bg-amber-100 text-amber-600 flex items-center justify-center border border-amber-200 transition hover:scale-105 active:scale-95 cursor-pointer"
                  title={txText('Send Gift', 'Envoyer un cadeau')}
                >
                  <Gift size={17} />
                </button>
              )}

              {/* Like / Love Button */}
              <button
                id="discover-like-btn"
                type="button"
                onClick={(e) => {
                  dismissOnboardingHints();
                  handleHeartClick(e);
                }}
                className={`w-11 h-11 rounded-full bg-gradient-to-r from-[#F73B66] via-[#FF5864] to-[#FF874F] text-white flex items-center justify-center shadow-lg shadow-rose-500/25 hover:shadow-rose-500/40 transition hover:scale-105 active:scale-95 group cursor-pointer ${
                  isCurrentProfileLiked ? 'ring-2 ring-[#FF4A70]' : ''
                }`}
                title={txText('Single tap to Like ❤️ | Double tap to send Hello 👋', '1 clic pour aimer ❤️ | 2 clics pour dire Bonjour 👋')}
              >
                <Heart size={20} className={`fill-current transition-transform ${isCurrentProfileLiked ? 'scale-110' : 'group-hover:scale-110'}`} />
              </button>
            </div>
          </div>

          {/* ONE-TIME ONBOARDING HINTS — display only, never an input trap.
              Keeping the overlay pointer-events-none means photo/card/nav
              buttons are reachable on the very first tap (and dismiss the
              guide as soon as the member acts). */}
          {showOnboardingHints && (
            <div className="absolute inset-0 z-40 bg-black/70 backdrop-blur-[2px] flex flex-col justify-between p-4 text-white animate-in fade-in duration-200 pointer-events-none">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-extrabold uppercase tracking-wider text-amber-300">
                  {txText('Quick Discover Guide', 'Guide rapide Découvrir')}
                </span>
                <button
                  type="button"
                  onClick={dismissOnboardingHints}
                  className="px-3 py-1 rounded-full bg-white text-[#2D151E] text-xs font-extrabold shadow cursor-pointer pointer-events-auto"
                >
                  {txText('Got it', 'Compris')}
                </button>
              </div>

              <div className="space-y-3 my-auto">
                <div className="bg-white/15 border border-white/25 rounded-2xl p-3 flex items-center gap-3 backdrop-blur-md">
                  <span className="text-xl animate-pulse shrink-0">↔️</span>
                  <div>
                    <p className="text-xs font-extrabold">{txText('Swipe Left or Right on Photo', 'Glissez à gauche ou à droite sur la photo')}</p>
                    <p className="text-[11px] text-white/85">{txText("Browse through this person's photos & videos.", 'Parcourez les photos et vidéos de cette personne.')}</p>
                  </div>
                </div>

                <div className="bg-white/15 border border-white/25 rounded-2xl p-3 flex items-center gap-3 backdrop-blur-md">
                  <span className="text-xl animate-bounce shrink-0">👆</span>
                  <div>
                    <p className="text-xs font-extrabold">{txText('Tap Sides to Switch Person', 'Touchez les côtés pour changer de profil')}</p>
                    <p className="text-[11px] text-white/85">{txText('Tap left or right edge to jump to the previous or next profile.', 'Touchez le bord gauche ou droit pour passer au profil précédent ou suivant.')}</p>
                  </div>
                </div>

                <div className="bg-rose-500/35 border border-rose-300/40 rounded-2xl p-3 flex items-center gap-3 backdrop-blur-md">
                  <span className="text-xl animate-pulse shrink-0">❤️</span>
                  <div>
                    <p className="text-xs font-extrabold">{txText('Double-Tap Like to Say Hello', 'Double-tapez le cœur pour dire Bonjour')}</p>
                    <p className="text-[11px] text-white/90">
                      {txText(
                        `Double-tapping Heart sends “Hello ${currentProfile.displayName}! 👋” automatically!`,
                        `Double-taper sur le cœur envoie « Bonjour ${currentProfile.displayName} ! 👋 » automatiquement !`
                      )}
                    </p>
                  </div>
                </div>
              </div>

              <p className="text-[10px] text-center text-white/75">
                {txText('Tap Got it or use Discover · Shown only once', 'Touchez Compris ou utilisez Découvrir · Affiché une seule fois')}
              </p>
            </div>
          )}
        </div>
      ) : (
        /* EMPTY STATE: All profiles swiped or filtered */
        <div id="discover-empty-state" className="flex-1 flex flex-col items-center justify-center text-center p-8 bg-white border border-[#EFE3DB] rounded-3xl my-auto shadow-sm">
          <div className="w-16 h-16 rounded-3xl bg-[#FAF4F0] border border-[#E5D7CE] flex items-center justify-center text-[#FF4A70] mb-4 shadow-sm">
            <Sparkles size={32} />
          </div>
          <h3 className="text-lg font-extrabold text-[#2D151E] mb-1">
            {txText('Finding members for you…', 'Recherche de membres pour vous…')}
          </h3>
          <p className="text-xs text-[#8A767E] max-w-xs mb-4">
            {txText(
              'New members are joining all the time. Refresh to see who is here now — discovery loops back to the start automatically.',
              'De nouveaux membres arrivent tout le temps. Actualisez pour voir qui est là — la découverte recommence automatiquement du début.'
            )}
          </p>

          <div className="flex flex-col sm:flex-row gap-2">
            <button
              type="button"
              onClick={() => setIsFilterModalOpen(true)}
              className="py-2.5 px-5 rounded-full bg-gradient-to-r from-[#F73B66] via-[#FF5864] to-[#FF874F] text-white text-xs font-bold shadow-md shadow-rose-500/20 transition flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Sliders size={14} />
              <span>{txText('Adjust Discovery Filters', 'Ajuster les filtres')}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                // Force a fresh ranking pass (new object identity re-runs the
                // effect even if the filters were already the defaults).
                loadProfiles();
                storage.setSwipedIds([]);
                setFilters({ ...DEFAULT_DISCOVER_FILTERS });
              }}
              className="py-2.5 px-5 rounded-full bg-[#FAF4F0] hover:bg-[#F2E7DF] border border-[#E5D7CE] text-xs font-semibold text-[#2D151E] transition cursor-pointer"
            >
              {txText('Refresh Members', 'Actualiser les membres')}
            </button>
          </div>
        </div>
      )}

      {/* DISCOVER ACTION BOTTOM CONFIRMATION POPUP */}
      {feedbackToast && (
        <div 
          id="discover-action-toast"
          className="fixed bottom-28 sm:bottom-24 left-1/2 -translate-x-1/2 z-[120] max-w-sm w-[90%] bg-[#2D151E]/95 border border-[#482834] text-white px-3.5 py-2.5 rounded-2xl shadow-2xl backdrop-blur-xl flex items-center justify-between gap-3 animate-in fade-in slide-in-from-bottom-2 duration-200 pointer-events-none"
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <div className={`w-8 h-8 rounded-xl flex items-center justify-center text-sm shrink-0 shadow-md ${
              feedbackToast.type === 'removed' || feedbackToast.type === 'unfollow'
                ? 'bg-white/10 text-rose-300 border border-white/15' 
                : feedbackToast.type === 'like'
                ? 'bg-rose-500/20 text-[#FF7B60] border border-rose-500/40'
                : 'bg-gradient-to-tr from-[#FF4A70] to-[#FF7B60] text-white shadow-rose-500/20'
            }`}>
              {feedbackToast.type === 'removed' ? (
                <Trash2 size={15} />
              ) : feedbackToast.type === 'like' ? (
                <Heart size={15} className="fill-[#FF4A70] text-[#FF4A70]" />
              ) : feedbackToast.type === 'follow' ? (
                <UserPlus size={15} />
              ) : feedbackToast.type === 'unfollow' ? (
                <UserCheck size={15} />
              ) : (
                '👋'
              )}
            </div>
            <div className="min-w-0">
              <p className="text-xs font-bold text-white truncate">
                {feedbackToast.title}
              </p>
              {feedbackToast.subtitle && (
                <p className="text-[11px] text-neutral-300 truncate font-medium">
                  {feedbackToast.subtitle}
                </p>
              )}
            </div>
          </div>

          <button 
            type="button" 
            onClick={() => setFeedbackToast(null)}
            className="text-neutral-400 hover:text-white p-1 rounded-lg transition shrink-0 cursor-pointer pointer-events-auto"
            title={txText('Dismiss', 'Fermer')}
          >
            <X size={14} />
          </button>
        </div>
      )}
    </div>
  );
};
