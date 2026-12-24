import React, { useState, useRef, useEffect, useMemo } from 'react';
import { 
  UserProfile, 
  MatchConversation 
} from '../types';
import { storage } from '../utils/storage';
import { useUserPresence } from '../utils/realtime';
import { useTranslation } from '../utils/i18n';
import { PresenceBadge } from './PresenceBadge';
import { 
  Heart, 
  MessageCircle, 
  Clock, 
  Mic, 
  ShieldCheck, 
  ArrowRight,
  Sparkles,
  MapPin,
  Lock,
  Trash2,
  Ban,
  Check,
  CheckSquare,
  Square,
  X,
  ChevronDown,
  AlertTriangle,
  Flame,
  UserCheck,
  Bell,
  BellRing,
  CreditCard
} from 'lucide-react';

interface MatchViewProps {
  currentUser: UserProfile;
  onOpenChat: (conversation: MatchConversation, otherUser: UserProfile) => void;
  onOpenProfile: (user: UserProfile) => void;
  onOpenPremium?: () => void;
  onUpgradeFullRegistration?: () => void;
}

type MatchesFilterTab = 'all' | 'likes' | 'awaiting' | 'active';

export const MatchView: React.FC<MatchViewProps> = ({
  currentUser,
  onOpenChat,
  onOpenProfile,
  onOpenPremium,
  onUpgradeFullRegistration
}) => {
  const needsFullRegistration = currentUser.registrationTier !== 'full';
  const { lang } = useTranslation();
  const txText = (en: string, fr: string) => (lang === 'fr' ? fr : en);
  const [matchesList, setMatchesList] = useState<MatchConversation[]>([]);
  const [filterTab, setFilterTab] = useState<MatchesFilterTab>('all');
  const [isSelectionMode, setIsSelectionMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [swipedOpenId, setSwipedOpenId] = useState<string | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [showConfirmDeleteModal, setShowConfirmDeleteModal] = useState(false);
  const [blockingTarget, setBlockingTarget] = useState<{ conv: MatchConversation; user: UserProfile } | null>(null);
  // Track seen like profiles so they stop bouncing once opened
  const [seenLikeUserIds, setSeenLikeUserIds] = useState<Set<string>>(() => new Set());

  // Per-chat "notify me when they come online" bells. The 25 CFA / 7-day pass
  // is shared across all chats; the watched-user set is mirrored from storage.
  const [watchedBells, setWatchedBells] = useState<Set<string>>(() => {
    return new Set(storage.getOnlineAlertAccessForUser(currentUser.id)?.watchedUserIds || []);
  });
  // The very first bell tap opens a short explanation box; paying there starts
  // the pass, and from then on taps toggle the bell (the mechanism below).
  const bellIntroKey = `judmispark_online_bell_intro_seen_${currentUser.id}`;
  const [onlineBellIntroUser, setOnlineBellIntroUser] = useState<UserProfile | null>(null);

  const syncWatchedBells = () => {
    setWatchedBells(new Set(storage.getOnlineAlertAccessForUser(currentUser.id)?.watchedUserIds || []));
  };

  const handlePayOnlineBellIntro = async () => {
    const target = onlineBellIntroUser;
    const result = await storage.purchaseOnlineAlertAccess(currentUser.id, currentUser.walletId);
    if (!result.ok) {
      setToastMessage(result.message);
      return;
    }
    try { localStorage.setItem(bellIntroKey, '1'); } catch { /* ignore */ }
    // Paying is an explicit "turn this on" for the bell that was tapped — don't
    // leave the watched list empty and make the user hunt for a second tap.
    if (target) storage.toggleOnlineAlertForUser(currentUser.id, target.id);
    syncWatchedBells();
    setOnlineBellIntroUser(null);
    setToastMessage(
      target
        ? (lang === 'fr'
            ? `✅ Alertes en ligne activées : vous serez notifié quand ${target.displayName} sera en ligne.`
            : `✅ Online alerts on — you'll be notified when ${target.displayName} comes online.`)
        : (lang === 'fr'
            ? '✅ Alertes en ligne activées pour 7 jours.'
            : '✅ Online alerts active for 7 days.')
    );
  };

  const handleToggleOnlineBell = async (user: UserProfile) => {
    if (!storage.hasOnlineAlertAccess(currentUser.id)) {
      let seenIntro = false;
      try { seenIntro = localStorage.getItem(bellIntroKey) === '1'; } catch { /* ignore */ }
      if (!seenIntro) {
        // First ever tap: explain how it works before asking for payment.
        setOnlineBellIntroUser(user);
        return;
      }
      // Pass expired but they already know how it works: renew, then watch them.
      const renewed = await storage.purchaseOnlineAlertAccess(currentUser.id, currentUser.walletId);
      if (!renewed.ok) {
        setToastMessage(renewed.message);
        return;
      }
      const enabled = storage.toggleOnlineAlertForUser(currentUser.id, user.id);
      syncWatchedBells();
      setToastMessage(
        lang === 'fr'
          ? 'Alertes en ligne renouvelées pour 7 jours (25 CFA).'
          : 'Online alerts renewed for 7 days (25 CFA).'
      );
      if (!enabled.ok) setToastMessage(enabled.message);
      return;
    }
    // Active pass: toggle this contact's bell.
    const result = storage.toggleOnlineAlertForUser(currentUser.id, user.id);
    if (!result.ok) {
      setToastMessage(result.message);
      return;
    }
    syncWatchedBells();
    setToastMessage(
      result.enabled
        ? (lang === 'fr' ? `🔔 Vous serez alerté quand ${user.displayName} sera en ligne.` : `🔔 You'll be notified when ${user.displayName} comes online.`)
        : (lang === 'fr' ? `🔕 Alerte en ligne désactivée pour ${user.displayName}.` : `🔕 Online alert off for ${user.displayName}.`)
    );
  };

  const markLikeAsSeenAndOpenProfile = (user: UserProfile) => {
    setSeenLikeUserIds(prev => {
      const next = new Set(prev);
      next.add(user.id);
      return next;
    });
    onOpenProfile(user);
  };
  
  // Awaiting Messages Dropdown state (closed automatically by default)
  const [isAwaitingDropdownOpen, setIsAwaitingDropdownOpen] = useState(false);
  const [hasNewAwaitingAlert, setHasNewAwaitingAlert] = useState(false);
  const [lastSeenAwaitingTime, setLastSeenAwaitingTime] = useState(Date.now());

  // Load matches
  const reloadMatches = () => {
    const rawMatches = storage.getMatches();
    const blocked = new Set(storage.getBlockedIds());
    const filtered = rawMatches.filter(m => 
      m.status !== 'blocked' &&
      m.participants.includes(currentUser.id) &&
      !m.participants.some(p => p !== currentUser.id && blocked.has(p))
    );
    setMatchesList(filtered);
  };

  useEffect(() => {
    reloadMatches();
  }, [currentUser]);

  // Reload immediately when server hydration updates conversations (e.g. the
  // other user replied and this thread should move Awaiting -> Active).
  useEffect(() => {
    const handleHydrated = () => reloadMatches();
    window.addEventListener('judmispark_storage_hydrated', handleHydrated);
    return () => window.removeEventListener('judmispark_storage_hydrated', handleHydrated);
  }, [currentUser.id]);

  // Auto-dismiss toast
  useEffect(() => {
    if (toastMessage) {
      const timer = setTimeout(() => setToastMessage(null), 3500);
      return () => clearTimeout(timer);
    }
  }, [toastMessage]);

  const allUsers = storage.getUsers();
  const likesReceived = storage.getLikesReceivedBy(currentUser.id);
  const likesSent = storage.getLikesSentBy(currentUser.id);

  const isAwaitingConversation = (m: MatchConversation) => {
    const otherId = m.participants.find(p => p !== currentUser.id) || '';
    const myCount = m.userMessageCounts[currentUser.id] || 0;
    const otherCount = otherId ? m.userMessageCounts[otherId] || 0 : 0;
    // Awaiting = the conversation is still one-sided: only one side has sent
    // a message so far. The moment the other side replies (both counts > 0)
    // it is an active conversation.
    if (myCount === 0 && otherCount === 0) {
      // No messages yet (e.g. a like): awaiting only if the other side made
      // the first move and I haven't responded.
      return Boolean(m.lastMessageSenderId) && m.lastMessageSenderId !== currentUser.id;
    }
    return (myCount > 0) !== (otherCount > 0);
  };

  // Awaiting Messages - Sorted with the most recent at the top
  const awaitingReplyMatches = useMemo(() => {
    return matchesList
      .filter(m => isAwaitingConversation(m))
      .sort((a, b) => {
        const timeA = new Date(a.lastMessageAt || a.matchedAt || 0).getTime();
        const timeB = new Date(b.lastMessageAt || b.matchedAt || 0).getTime();
        return timeB - timeA; // Descending: newest first
      });
  }, [matchesList, currentUser.id]);

  // Check for new awaiting messages to trigger gentle blinking count badge
  // The seen timestamp is transient; account-level notification state will move to D1.
  useEffect(() => {
    if (awaitingReplyMatches.length === 0) {
      setHasNewAwaitingAlert(false);
      return;
    }

    const lastSeenTime = lastSeenAwaitingTime;

    // If there is ANY awaiting match whose message/match arrived AFTER lastSeenTime:
    const hasUnseenAwaiting = awaitingReplyMatches.some(m => {
      const msgTime = new Date(m.lastMessageAt || m.matchedAt || 0).getTime();
      return msgTime > lastSeenTime;
    });

    if (hasUnseenAwaiting && !isAwaitingDropdownOpen) {
      setHasNewAwaitingAlert(true);
    } else {
      setHasNewAwaitingAlert(false);
    }
  }, [awaitingReplyMatches, isAwaitingDropdownOpen, lastSeenAwaitingTime]);

  const markAwaitingAsSeen = () => {
    setLastSeenAwaitingTime(Date.now());
    setHasNewAwaitingAlert(false);
  };

  const toggleAwaitingDropdown = () => {
    setIsAwaitingDropdownOpen(prev => {
      const next = !prev;
      if (next) {
        // Stops blinking as soon as user opens it
        markAwaitingAsSeen();
      }
      return next;
    });
  };

  // Active Messages (only once both parties have exchanged replies or standard matched non-awaiting)
  const activeConversations = useMemo(() => {
    return matchesList
      .filter(m => !isAwaitingConversation(m))
      .sort((a, b) => {
        const timeA = new Date(a.lastMessageAt || a.matchedAt || 0).getTime();
        const timeB = new Date(b.lastMessageAt || b.matchedAt || 0).getTime();
        return timeB - timeA;
      });
  }, [matchesList, currentUser.id]);

  // Likes & New Matches for the Top Avatar Carousel & Likes filter
  const newMatchesAndLikes = useMemo(() => {
    const list: { user: UserProfile; conv?: MatchConversation; type: 'liked_you' | 'you_liked' | 'match'; time: string }[] = [];
    const addedUserIds = new Set<string>();

    // 1. Matches from matchesList
    for (const match of matchesList) {
      const otherId = match.participants.find(p => p !== currentUser.id);
      if (!otherId || addedUserIds.has(otherId)) continue;
      const user = allUsers.find(u => u.id === otherId);
      if (!user) continue;

      const hasSentLike = likesSent.some(l => l.toUserId === otherId);
      const hasReceivedLike = likesReceived.some(l => l.fromUserId === otherId);

      let type: 'liked_you' | 'you_liked' | 'match' = 'match';
      if (hasReceivedLike && !hasSentLike) {
        type = 'liked_you';
      } else if (hasSentLike && !hasReceivedLike) {
        type = 'you_liked';
      }

      list.push({
        user,
        conv: match,
        type,
        time: match.lastMessageAt || match.matchedAt
      });
      addedUserIds.add(otherId);
    }

    // 2. Incoming likes that may not yet have a conversation
    for (const like of likesReceived) {
      if (addedUserIds.has(like.fromUserId)) continue;
      const user = allUsers.find(u => u.id === like.fromUserId);
      if (!user) continue;

      list.push({
        user,
        type: 'liked_you',
        time: like.createdAt
      });
      addedUserIds.add(like.fromUserId);
    }

    return list;
  }, [matchesList, allUsers, likesReceived, likesSent, currentUser.id]);

  const getOtherUser = (conv: MatchConversation): UserProfile | undefined => {
    const otherId = conv.participants.find(p => p !== currentUser.id);
    return allUsers.find(u => u.id === otherId);
  };

  const handleOpenConversation = (conv: MatchConversation, otherUser: UserProfile) => {
    markAwaitingAsSeen();
    onOpenChat(conv, otherUser);
  };

  // Delete single conversation
  const handleDeleteSingle = (matchId: string) => {
    const currentMatches = storage.getMatches();
    const updated = currentMatches.filter(m => m.id !== matchId);
    storage.setMatches(updated);

    // Clean up messages for this conversation
    const currentMessages = storage.getMessages();
    const updatedMsgs = currentMessages.filter(m => m.conversationId !== matchId);
    storage.setMessages(updatedMsgs);

    setSwipedOpenId(null);
    reloadMatches();
    setToastMessage(txText('Conversation deleted', 'Conversation supprimée'));
  };

  const handleConfirmBlockUser = () => {
    if (!blockingTarget) return;
    storage.blockMatchUser(currentUser.id, blockingTarget.user.id, blockingTarget.conv.id);
    const blockedName = blockingTarget.user.displayName;
    setBlockingTarget(null);
    setSwipedOpenId(null);
    reloadMatches();
    setToastMessage(
      txText(
        `Blocked ${blockedName} from texting you in Match`,
        `${blockedName} ne peut plus vous écrire dans Match`
      )
    );
  };

  // Delete multiple selected conversations
  const handleDeleteMultiple = () => {
    if (selectedIds.size === 0) return;

    const currentMatches = storage.getMatches();
    const updated = currentMatches.filter(m => !selectedIds.has(m.id));
    storage.setMatches(updated);

    const currentMessages = storage.getMessages();
    const updatedMsgs = currentMessages.filter(m => !selectedIds.has(m.conversationId));
    storage.setMessages(updatedMsgs);

    const count = selectedIds.size;
    setSelectedIds(new Set());
    setIsSelectionMode(false);
    setShowConfirmDeleteModal(false);
    reloadMatches();
    setToastMessage(
      txText(
        `${count} ${count === 1 ? 'conversation' : 'conversations'} deleted`,
        `${count} ${count === 1 ? 'conversation supprimée' : 'conversations supprimées'}`
      )
    );
  };

  const toggleSelectAll = () => {
    if (selectedIds.size === matchesList.length) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(matchesList.map(m => m.id)));
    }
  };

  const toggleSelectItem = (id: string) => {
    setSelectedIds(prev => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  };

  // Swipeable Conversation Row Component
  const ConversationCard: React.FC<{
    conv: MatchConversation;
    isAwaiting: boolean;
  }> = ({ conv, isAwaiting }) => {
    const otherUser = getOtherUser(conv);
    if (!otherUser) return null;

    const presence = useUserPresence(otherUser.id, `match_${conv.id}`, otherUser.lastSeenAt, currentUser.id);
    const isSelected = selectedIds.has(conv.id);
    const isOpen = swipedOpenId === conv.id;
    const [offsetX, setOffsetX] = useState(0);
    const [isDragging, setIsDragging] = useState(false);
    const startXRef = useRef<number>(0);
    const currentXRef = useRef<number>(0);
    const longPressTimerRef = useRef<NodeJS.Timeout | null>(null);
    const isLongPressTriggeredRef = useRef<boolean>(false);

    const isVoiceVerified = conv.isVoiceVerified;
    const myCount = conv.userMessageCounts[currentUser.id] || 0;
    const isLocked = myCount >= 5 && !isVoiceVerified;

    // Check if this conversation is from a single-tap profile like
    const isLikeInitiated = Boolean(
      conv.isLikedMatch || 
      (conv.lastMessageText && conv.lastMessageText.toLowerCase().includes('liked'))
    );

    // Long press detection
    const handleTouchStart = (e: React.TouchEvent | React.MouseEvent) => {
      if (isSelectionMode) return;

      const clientX = 'touches' in e ? e.touches[0].clientX : e.clientX;
      startXRef.current = clientX;
      currentXRef.current = clientX;
      isLongPressTriggeredRef.current = false;
      setIsDragging(true);

      longPressTimerRef.current = setTimeout(() => {
        isLongPressTriggeredRef.current = true;
        setIsSelectionMode(true);
        setSelectedIds(new Set([conv.id]));
        setOffsetX(0);
        setSwipedOpenId(null);
        if (navigator.vibrate) {
          navigator.vibrate(50);
        }
      }, 500);
    };

    const handleTouchMove = (e: React.TouchEvent | React.MouseEvent) => {
      if (isSelectionMode) return;
      const clientX = 'touches' in e ? e.touches[0].clientX : e.clientX;
      currentXRef.current = clientX;
      const diff = clientX - startXRef.current;

      // Cancel long press if finger moved more than 8px
      if (Math.abs(diff) > 8 && longPressTimerRef.current) {
        clearTimeout(longPressTimerRef.current);
        longPressTimerRef.current = null;
      }

      // Allow sliding left up to -148px to reveal Block + Delete
      if (diff < 0) {
        setOffsetX(Math.max(-148, diff));
      } else if (isOpen && diff > 0) {
        setOffsetX(Math.min(0, -144 + diff));
      }
    };

    const handleTouchEnd = () => {
      if (longPressTimerRef.current) {
        clearTimeout(longPressTimerRef.current);
        longPressTimerRef.current = null;
      }

      setIsDragging(false);

      if (isLongPressTriggeredRef.current) {
        return;
      }

      if (isSelectionMode) return;

      // Check if swiped enough to snap open or close
      if (offsetX < -60) {
        setOffsetX(-144);
        setSwipedOpenId(conv.id);
      } else {
        setOffsetX(0);
        if (isOpen) {
          setSwipedOpenId(null);
        }
      }
    };

    const handleClick = (e: React.MouseEvent) => {
      if (isLongPressTriggeredRef.current) {
        isLongPressTriggeredRef.current = false;
        return;
      }

      if (isSelectionMode) {
        e.stopPropagation();
        toggleSelectItem(conv.id);
        return;
      }

      if (isOpen) {
        e.stopPropagation();
        setOffsetX(0);
        setSwipedOpenId(null);
        return;
      }

      handleOpenConversation(conv, otherUser);
    };

    return (
      <div 
        className="relative overflow-hidden rounded-[26px] select-none"
        onContextMenu={(e) => isSelectionMode && e.preventDefault()}
      >
        {/* Hidden Block & Delete Actions underneath — rendered only while swiping/open so zero red corners peek through */}
        {!isSelectionMode && (isOpen || offsetX < -1) && (
          <div className="absolute inset-y-0 right-0 flex z-0">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setBlockingTarget({ conv, user: otherUser });
              }}
              className="w-[72px] bg-amber-600 hover:bg-amber-700 flex flex-col items-center justify-center text-white cursor-pointer transition"
              title={txText('Block user from texting', 'Bloquer cet utilisateur')}
            >
              <Ban size={17} />
              <span className="text-[10px] font-bold mt-1">{txText('Block', 'Bloquer')}</span>
            </button>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                handleDeleteSingle(conv.id);
              }}
              className="w-[72px] bg-rose-600 hover:bg-rose-700 flex flex-col items-center justify-center text-white cursor-pointer transition"
              title={txText('Delete Conversation', 'Supprimer la conversation')}
            >
              <Trash2 size={17} />
              <span className="text-[10px] font-bold mt-1">{txText('Delete', 'Supprimer')}</span>
            </button>
          </div>
        )}

        {/* Swipeable Card Content */}
        <div
          onTouchStart={handleTouchStart}
          onTouchMove={handleTouchMove}
          onTouchEnd={handleTouchEnd}
          onMouseDown={handleTouchStart}
          onMouseMove={handleTouchMove}
          onMouseUp={handleTouchEnd}
          onMouseLeave={handleTouchEnd}
          onClick={handleClick}
          style={{
            transform: isSelectionMode ? 'none' : `translateX(${isOpen ? -144 : offsetX}px)`,
            transition: isDragging ? 'none' : 'transform 0.25s cubic-bezier(0.2, 0.8, 0.2, 1)'
          }}
          className={`relative z-10 rounded-[26px] ${
            isAwaiting 
              ? 'bg-[#FFF9F5] border border-[#FF4A70]/30 hover:border-[#FF4A70]' 
              : 'bg-white border border-[#EFE3DB] hover:border-[#E5D7CE]'
          } ${isSelected ? 'ring-2 ring-[#FF4A70] bg-[#FF4A70]/10' : ''} p-3.5 flex items-center justify-between gap-3 shadow-sm transition-colors cursor-pointer group`}
        >
          {/* Multi-Select Checkbox */}
          {isSelectionMode && (
            <div 
              className="shrink-0 text-[#8A767E] hover:text-[#2D151E] transition cursor-pointer"
              onClick={(e) => {
                e.stopPropagation();
                toggleSelectItem(conv.id);
              }}
            >
              {isSelected ? (
                <div className="w-5 h-5 rounded-md bg-[#FF4A70] text-white flex items-center justify-center shadow-xs">
                  <Check size={14} />
                </div>
              ) : (
                <div className="w-5 h-5 rounded-md border-2 border-[#E5D7CE] bg-[#FAF4F0]" />
              )}
            </div>
          )}

          {/* User Info & Avatar */}
          <div className="flex items-center gap-3 min-w-0 flex-1">
            <div className="relative shrink-0">
              <img 
                src={otherUser.profilePicture} 
                alt={otherUser.displayName} 
                className={`w-14 h-14 rounded-full object-cover ring-2 shadow-sm ${
                  isAwaiting 
                    ? 'ring-[#FF4A70]' 
                    : isLikeInitiated 
                    ? 'ring-[#FF4A70]' 
                    : 'ring-[#E5D7CE]'
                }`}
              />
              {presence.isOnline && (
                <span
                  title={txText('Online now', 'En ligne')}
                  className="absolute bottom-0 right-0 w-4 h-4 bg-emerald-500 rounded-full border-[2.5px] border-white shadow-xs"
                />
              )}
            </div>

            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5 flex-wrap">
                <h4 className="text-[15px] font-extrabold text-[#2D151E] truncate group-hover:text-[#FF4A70] transition">
                  {otherUser.displayName}
                </h4>
                <span className="text-[11px] text-[#8A767E]">
                  {otherUser.age ? `${otherUser.age} • ` : ''}{otherUser.town}
                </span>

                {/* Dedicated badge indicating Likes */}
                {isLikeInitiated && (
                  <span className="text-[10px] bg-[#FF4A70]/10 border border-[#FF4A70]/25 text-[#FF4A70] px-1.5 py-0.2 rounded font-bold flex items-center gap-0.5">
                    <Heart size={8} className="fill-[#FF4A70] text-[#FF4A70]" /> 
                    {conv.lastMessageSenderId === currentUser.id ? txText('You Liked', 'Vous avez aimé') : txText('Liked You', 'Vous a aimé')}
                  </span>
                )}

                {isLocked && !isAwaiting && (
                  <span className="text-[10px] bg-[#FAF4F0] border border-[#E5D7CE] text-[#8A767E] px-1.5 py-0.2 rounded font-semibold flex items-center gap-0.5">
                    <Lock size={9} /> {txText('Locked', 'Verrouillé')}
                  </span>
                )}
              </div>

              <div className="mt-0.5">
                <PresenceBadge
                  userId={otherUser.id}
                  roomId={`match_${conv.id}`}
                  fallbackLastSeen={otherUser.lastSeenAt}
                  currentUserId={currentUser.id}
                  compact
                />
              </div>

              <p className={`text-xs truncate mt-0.5 ${
                presence.isTyping
                  ? 'text-[#FF4A70] font-semibold italic'
                  : isAwaiting
                  ? 'text-[#FF4A70] font-semibold'
                  : 'text-[#8A767E]'
              }`}>
                {presence.isTyping
                  ? txText(`${otherUser.displayName} is typing...`, `${otherUser.displayName} écrit...`)
                  : `${!isAwaiting && conv.lastMessageSenderId === currentUser.id ? txText('You: ', 'Vous : ') : ''}${isAwaiting ? `"${conv.lastMessageText}"` : conv.lastMessageText}`}
              </p>
            </div>
          </div>

          {/* Right Action / Timestamp */}
          <div className="flex items-center gap-1.5 shrink-0">
            {isAwaiting ? (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  if (isSelectionMode) {
                    toggleSelectItem(conv.id);
                  } else {
                    handleOpenConversation(conv, otherUser);
                  }
                }}
                className="py-1.5 px-3.5 rounded-full bg-gradient-to-r from-[#F73B66] via-[#FF5864] to-[#FF874F] text-white font-extrabold text-xs shrink-0 flex items-center gap-1 shadow-md shadow-rose-500/20 transition hover:opacity-95 cursor-pointer"
              >
                <span>
                  {conv.lastMessageSenderId === currentUser.id
                    ? txText('Awaiting', 'En attente')
                    : txText('Reply', 'Répondre')}
                </span>
                <ArrowRight size={12} />
              </button>
            ) : (
              <div className="flex flex-col items-end gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    handleToggleOnlineBell(otherUser);
                  }}
                  title={txText('Notify me when they come online (25 CFA / week)', 'M’alerter quand ils sont en ligne (25 CFA / semaine)')}
                  className={`w-7 h-7 rounded-full flex items-center justify-center border cursor-pointer transition ${
                    watchedBells.has(otherUser.id)
                      ? 'bg-[#FF4A70] text-white border-[#FF4A70] shadow-sm'
                      : 'bg-white text-[#8A767E] border-[#E5D7CE] hover:text-[#FF4A70]'
                  }`}
                >
                  {watchedBells.has(otherUser.id) ? <BellRing size={13} className="fill-current" /> : <Bell size={13} />}
                </button>
                <span className="text-[10px] font-semibold text-[#8A767E] block">
                  {new Date(conv.lastMessageAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                </span>
                {isVoiceVerified ? (
                  <span className="inline-flex items-center gap-1 text-[10px] text-emerald-700 bg-emerald-50 border border-emerald-200 font-bold px-2 py-0.5 rounded-full">
                    <ShieldCheck size={10} /> {txText('Verified', 'Vérifié')}
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 text-[10px] text-[#FF4A70] bg-[#FF4A70]/10 border border-[#FF4A70]/25 font-bold px-2 py-0.5 rounded-full">
                    <Mic size={10} /> {txText('Need Voice', 'Vocal requis')}
                  </span>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    );
  };

  if (needsFullRegistration) {
    return (
      <div id="match-page-view" className="max-w-md mx-auto w-full px-4 py-3 pb-28">
        <div className="bg-white border border-[#EFE3DB] rounded-3xl p-6 text-center space-y-3 shadow-sm">
          <div className="w-14 h-14 rounded-full bg-[#FFF0F2] border border-[#FFE0E4] flex items-center justify-center mx-auto">
            <Lock size={22} className="text-[#FF4A70]" />
          </div>
          <h2 className="text-base font-black text-[#2D151E]">
            {txText('Full registration required for Match', 'Inscription complète requise pour les matchs')}
          </h2>
          <p className="text-xs text-[#8A767E] leading-relaxed">
            {txText(
              'Complete full registration to see who liked you and chat with your matches. Other people can still like you and send you messages — you will be notified.',
              'Terminez l’inscription complète pour voir qui vous a aimé et discuter avec vos matchs. Les autres peuvent toujours vous aimer et vous écrire — vous serez notifié.'
            )}
          </p>
          <button
            type="button"
            onClick={onUpgradeFullRegistration}
            className="w-full py-3 rounded-full bg-gradient-to-r from-[#F73B66] to-[#FF874F] text-white font-extrabold text-xs cursor-pointer"
          >
            {txText('Complete Full Registration', 'Terminer l’inscription complète')}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div id="match-page-view" className="max-w-md mx-auto w-full px-4 py-3 space-y-4 pb-28">
      {/* Top Banner & Multi-Select Controls */}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-xl font-black text-[#2D151E] flex items-center gap-2">
            <span>{lang === 'fr' ? 'Matchs & J’aime' : 'Matches & Likes'}</span>
            <span className="text-xs font-bold text-[#FF4A70] bg-[#FF4A70]/10 px-2.5 py-0.5 rounded-full border border-[#FF4A70]/20">
              {matchesList.length}
            </span>
          </h2>
          <p className="text-xs text-[#8A767E] mt-0.5">
            {lang === 'fr'
              ? 'Glisser à gauche pour supprimer • Maintenir pour sélectionner'
              : 'Slide left to delete • Hold to select multiple'}
          </p>
        </div>

        {/* Toggle Select Mode Button */}
        {matchesList.length > 0 && (
          <button
            type="button"
            onClick={() => {
              if (isSelectionMode) {
                setIsSelectionMode(false);
                setSelectedIds(new Set());
              } else {
                setIsSelectionMode(true);
              }
            }}
            className={`text-xs px-3.5 py-1.5 rounded-full font-bold transition border cursor-pointer ${
              isSelectionMode 
                ? 'bg-[#FF4A70]/15 text-[#FF4A70] border-[#FF4A70]/30' 
                : 'bg-white hover:bg-[#FAF4F0] text-[#2D151E] border-[#E5D7CE] shadow-2xs'
            }`}
          >
            {isSelectionMode ? (lang === 'fr' ? 'Terminer' : 'Done') : (lang === 'fr' ? 'Sélectionner' : 'Select')}
          </button>
        )}
      </div>

      {/* NEW MATCHES & LIKES STORY CAROUSEL */}
      {newMatchesAndLikes.length > 0 && !isSelectionMode && (
        <div id="new-likes-stories-carousel" className="space-y-1.5">
          <div className="flex items-center justify-between px-0.5">
            <span className="text-[11px] font-extrabold uppercase tracking-wider text-[#FF4A70] flex items-center gap-1.5">
              <Heart size={12} className="fill-[#FF4A70] text-[#FF4A70] animate-pulse" />
              {lang === 'fr' ? 'Nouveaux Matchs & J’aime' : 'New Matches & Likes'} ({newMatchesAndLikes.length})
            </span>
            <span className="text-[10px] text-[#8A767E] font-medium">
              {lang === 'fr' ? 'Appuyer pour voir & discuter' : 'Tap to view & chat'}
            </span>
          </div>

          <div className="flex items-center gap-3 overflow-x-auto pb-2 pt-1 no-scrollbar -mx-4 px-4">
            {newMatchesAndLikes.map(({ user, conv, type }) => {
              const isUnseenLike = type === 'liked_you' && !seenLikeUserIds.has(user.id);
              const likeRecord = likesReceived.find(l => l.fromUserId === user.id);
              const isSuperLike = likeRecord?.type === 'super_like';
              return (
                <button
                  key={user.id}
                  type="button"
                  id={`like-avatar-${user.id}`}
                  onClick={() => markLikeAsSeenAndOpenProfile(user)}
                  className="flex flex-col items-center gap-1 shrink-0 group focus:outline-none transition active:scale-95 cursor-pointer"
                >
                  <div className="relative">
                    <div className="w-14 h-14 rounded-full p-0.5 bg-gradient-to-tr from-[#F73B66] via-[#FF5864] to-[#FF874F] group-hover:scale-105 transition-transform duration-200 shadow-md shadow-rose-500/20 overflow-hidden">
                      <img 
                        src={user.profilePicture} 
                        alt={user.displayName}
                        className="w-full h-full rounded-full object-cover border-2 border-white" 
                      />
                    </div>

                    {/* Compact Liked badge placed neatly at bottom edge */}
                    <div className={`absolute -bottom-1 left-1/2 -translate-x-1/2 px-1.5 py-[1px] rounded-full text-[8px] font-bold leading-none flex items-center gap-0.5 shadow-xs border border-white whitespace-nowrap ${
                      isSuperLike
                        ? 'bg-amber-400 text-[#2D151E]'
                        : type === 'liked_you'
                        ? isUnseenLike
                          ? 'bg-gradient-to-r from-[#F73B66] to-[#FF874F] text-white animate-pulse'
                          : 'bg-gradient-to-r from-[#F73B66] to-[#FF874F] text-white'
                        : 'bg-white text-[#FF4A70] border border-[#E5D7CE]'
                    }`}>
                      <Heart size={7} className="fill-current shrink-0" />
                      <span>{isSuperLike ? 'Super' : type === 'liked_you' ? txText('Liked You', 'Vous a aimé') : type === 'you_liked' ? txText('You Liked', 'Vous avez aimé') : txText('Liked', 'Aimé')}</span>
                    </div>
                  </div>

                  <div className="text-center w-16">
                    <p className="text-[11px] font-bold text-[#2D151E] truncate group-hover:text-[#FF4A70] transition">
                      {user.displayName}
                    </p>
                    <p className="text-[9px] text-[#8A767E] truncate">
                      {user.town}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Multi-Select Action Bar (when in selection mode) */}
      {isSelectionMode && (
        <div 
          id="multi-select-action-bar"
          className="bg-[#2D151E] border border-black/10 text-white rounded-2xl p-3 flex items-center justify-between gap-2 shadow-xl animate-in fade-in slide-in-from-top-2 duration-200"
        >
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={toggleSelectAll}
              className="text-xs font-semibold text-white/80 hover:text-white flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/20 transition cursor-pointer"
            >
              {selectedIds.size === matchesList.length ? (
                <>
                  <CheckSquare size={14} className="text-[#FF7B60]" />
                  <span>{txText('Deselect All', 'Tout désélectionner')}</span>
                </>
              ) : (
                <>
                  <Square size={14} />
                  <span>{txText('Select All', 'Tout sélectionner')}</span>
                </>
              )}
            </button>
            <span className="text-xs font-bold text-[#FF7B60]">
              {selectedIds.size} {txText('selected', 'sélectionné(s)')}
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={selectedIds.size === 0}
              onClick={() => setShowConfirmDeleteModal(true)}
              className="px-3 py-1.5 rounded-xl bg-[#FF4A70] hover:bg-rose-600 disabled:opacity-40 text-white text-xs font-bold flex items-center gap-1.5 shadow-md shadow-rose-600/30 transition active:scale-95 cursor-pointer"
            >
              <Trash2 size={13} />
              <span>{txText('Delete', 'Supprimer')} ({selectedIds.size})</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setIsSelectionMode(false);
                setSelectedIds(new Set());
              }}
              className="p-1.5 rounded-xl text-white/60 hover:text-white hover:bg-white/10 transition cursor-pointer"
              title={txText('Cancel', 'Annuler')}
            >
              <X size={16} />
            </button>
          </div>
        </div>
      )}

      {/* Awaiting Messages Dropdown (Closed automatically by default) */}
      <div id="awaiting-reply-section" className="space-y-2.5">
        <button
          type="button"
          onClick={toggleAwaitingDropdown}
          className="w-full bg-white hover:bg-[#FAF4F0] border border-[#EFE3DB] hover:border-[#FF4A70]/40 rounded-2xl px-3.5 py-2.5 flex items-center justify-between transition-all group shadow-2xs text-left cursor-pointer"
          title={isAwaitingDropdownOpen ? txText('Collapse Awaiting Messages', 'Réduire les messages en attente') : txText('Expand Awaiting Messages', 'Afficher les messages en attente')}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <div className={`w-2.5 h-2.5 rounded-full shrink-0 ${hasNewAwaitingAlert ? 'bg-[#FF4A70] animate-ping' : 'bg-[#FF4A70]'}`} />
            <h3 className="text-xs font-bold text-[#2D151E] uppercase tracking-wider">
              {lang === 'fr' ? 'Messages en Attente' : 'Awaiting Messages'}
            </h3>
            
            {/* Blinking / highlighted count pill when unseen new messages exist */}
            <span className={`inline-flex items-center justify-center min-w-[22px] h-5 px-1.5 rounded-full text-[11px] font-black transition-all ${
              hasNewAwaitingAlert 
                ? 'bg-[#FF4A70] text-white ring-2 ring-rose-300 animate-pulse shadow-md shadow-rose-400/40 scale-105' 
                : 'bg-[#FF4A70]/15 text-[#FF4A70] border border-[#FF4A70]/30'
            }`}>
              {awaitingReplyMatches.length}
            </span>

            {hasNewAwaitingAlert && (
              <span className="text-[10px] font-bold text-[#FF4A70] animate-pulse tracking-wide uppercase">
                {lang === 'fr' ? 'Nouveau' : 'New'}
              </span>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <span className="text-[10px] text-[#8A767E] font-medium hidden sm:inline">
              {lang === 'fr' ? 'En attente de réponse' : 'Pending reply'}
            </span>
            <div className="w-6 h-6 rounded-full bg-[#FAF4F0] flex items-center justify-center text-[#8A767E] group-hover:text-[#2D151E] transition">
              <ChevronDown 
                size={14} 
                className={`transition-transform duration-300 ${isAwaitingDropdownOpen ? 'rotate-180 text-[#FF4A70]' : ''}`} 
              />
            </div>
          </div>
        </button>

        {/* Dropdown List Content */}
        {isAwaitingDropdownOpen && (
          <div className="space-y-2.5 animate-in fade-in slide-in-from-top-2 duration-200 pt-0.5">
            {awaitingReplyMatches.length === 0 ? (
              <div className="p-4 rounded-2xl bg-white border border-[#EFE3DB] text-center text-xs text-[#8A767E]">
                {lang === 'fr'
                  ? 'Aucune conversation en attente de réponse.'
                  : 'No pending conversations awaiting reply.'}
              </div>
            ) : (
              awaitingReplyMatches.map(conv => (
                <ConversationCard 
                  key={conv.id} 
                  conv={conv} 
                  isAwaiting={true} 
                />
              ))
            )}
          </div>
        )}
      </div>

      {/* Active Messages */}
      <div id="active-conversations-section" className="space-y-3 pt-2">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="w-2.5 h-2.5 rounded-full bg-[#FF4A70]" />
            <h3 className="text-xs font-bold text-[#2D151E] uppercase tracking-wider">
              {lang === 'fr' ? 'Messages Actifs' : 'Active Messages'} ({activeConversations.length})
            </h3>
          </div>
          <span className="text-[10px] text-[#8A767E] font-medium">
            {lang === 'fr' ? 'Conversations actives' : 'Active conversations'}
          </span>
        </div>

        {activeConversations.length === 0 ? (
          <div className="p-8 rounded-2xl bg-white border border-[#EFE3DB] text-center space-y-2 shadow-2xs">
            <div className="w-10 h-10 rounded-full bg-[#FAF4F0] text-[#8A767E] flex items-center justify-center mx-auto">
              <MessageCircle size={20} />
            </div>
            <h4 className="text-xs font-bold text-[#2D151E]">
              {lang === 'fr' ? 'Aucune conversation active' : 'No active conversations yet'}
            </h4>
            <p className="text-[11px] text-[#8A767E] max-w-xs mx-auto">
              {lang === 'fr'
                ? 'Aimez plus de profils dans Découvrir pour créer des matchs et discuter !'
                : 'Like more profiles in Discover to create new matches and start chatting!'}
            </p>
          </div>
        ) : (
          <div className="space-y-2">
            {activeConversations.map(conv => (
              <ConversationCard 
                key={conv.id} 
                conv={conv} 
                isAwaiting={false} 
              />
            ))}
          </div>
        )}
      </div>

      {/* Confirmation Modal for Multiple Deletions */}
      {showConfirmDeleteModal && (
        <div 
          id="confirm-delete-modal"
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setShowConfirmDeleteModal(false)}
        >
          <div 
            className="bg-white border border-[#EFE3DB] rounded-3xl p-5 max-w-xs w-full text-center space-y-4 shadow-2xl animate-in zoom-in-95 duration-150"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-12 h-12 rounded-2xl bg-rose-50 text-rose-500 border border-rose-200 flex items-center justify-center mx-auto">
              <Trash2 size={24} />
            </div>
            <div>
              <h3 className="text-base font-bold text-[#2D151E]">
                {txText(
                  `Delete ${selectedIds.size} ${selectedIds.size === 1 ? 'Conversation' : 'Conversations'}?`,
                  `Supprimer ${selectedIds.size} ${selectedIds.size === 1 ? 'conversation' : 'conversations'} ?`
                )}
              </h3>
              <p className="text-xs text-[#8A767E] mt-1">
                {txText(
                  `This will remove the selected ${selectedIds.size === 1 ? 'conversation' : 'conversations'} and all related messages from your inbox.`,
                  `Cela supprimera ${selectedIds.size === 1 ? 'la conversation sélectionnée' : 'les conversations sélectionnées'} ainsi que tous les messages associés.`
                )}
              </p>
            </div>
            <div className="flex gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => setShowConfirmDeleteModal(false)}
                className="flex-1 py-2.5 rounded-full bg-[#FAF4F0] hover:bg-[#F2E7DF] text-xs font-bold text-[#2D151E] transition cursor-pointer"
              >
                {txText('Cancel', 'Annuler')}
              </button>
              <button
                type="button"
                onClick={handleDeleteMultiple}
                className="flex-1 py-2.5 rounded-full bg-rose-600 hover:bg-rose-700 text-xs font-bold text-white shadow-md shadow-rose-600/25 transition cursor-pointer"
              >
                {txText('Delete', 'Supprimer')}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Confirmation Modal for Blocking User from Match Chat */}
      {blockingTarget && (
        <div
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setBlockingTarget(null)}
        >
          <div
            className="bg-white border border-[#EFE3DB] rounded-3xl p-5 max-w-xs w-full text-center space-y-4 shadow-2xl animate-in zoom-in-95 duration-150"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-12 h-12 rounded-2xl bg-rose-50 text-rose-600 border border-rose-200 flex items-center justify-center mx-auto">
              <Ban size={24} />
            </div>
            <div>
              <h3 className="text-base font-bold text-[#2D151E]">
                {txText(`Block ${blockingTarget.user.displayName}?`, `Bloquer ${blockingTarget.user.displayName} ?`)}
              </h3>
              <p className="text-xs text-[#8A767E] mt-1 leading-relaxed">
                {txText(
                  'They will immediately be blocked from texting you in Match and hidden from your feed.',
                  'Cette personne ne pourra plus vous écrire dans Match et sera masquée de votre fil.'
                )}
              </p>
            </div>
            <div className="flex gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => setBlockingTarget(null)}
                className="flex-1 py-2.5 rounded-full bg-[#FAF4F0] hover:bg-[#F2E7DF] text-xs font-bold text-[#2D151E] transition cursor-pointer"
              >
                {txText('Cancel', 'Annuler')}
              </button>
              <button
                type="button"
                onClick={handleConfirmBlockUser}
                className="flex-1 py-2.5 rounded-full bg-rose-600 hover:bg-rose-700 text-xs font-bold text-white shadow-md shadow-rose-600/25 transition cursor-pointer"
              >
                {txText('Block User', 'Bloquer')}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* First-time "online alert" explanation box */}
      {onlineBellIntroUser && (
        <div
          className="fixed inset-0 z-[110] bg-black/60 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setOnlineBellIntroUser(null)}
        >
          <div
            className="bg-white border border-[#EFE3DB] rounded-3xl p-5 max-w-sm w-full text-center space-y-3.5 shadow-2xl animate-in zoom-in-95 duration-150"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-14 h-14 rounded-2xl bg-[#FF4A70]/10 text-[#FF4A70] border border-[#FF4A70]/25 flex items-center justify-center mx-auto">
              <BellRing size={26} />
            </div>
            <div>
              <h3 className="text-base font-black text-[#2D151E]">
                {txText('Know when a contact comes online', 'Sachez quand un contact est en ligne')}
              </h3>
              <p className="text-xs text-[#8A767E] mt-1.5 leading-relaxed text-left">
                {txText(
                  'Turn on the bell on any chat and we will alert you the moment that person comes online — even if the app is closed.',
                  'Activez la cloche sur n’importe quelle discussion et nous vous alerterons dès que cette personne est en ligne — même si l’application est fermée.'
                )}
              </p>
            </div>
            <div className="bg-[#FAF4F0] border border-[#E5D7CE] rounded-2xl p-3 text-left space-y-1.5">
              <p className="text-[11px] text-[#5C454F] flex items-center gap-1.5">
                <Bell size={12} className="text-[#FF4A70] shrink-0" />
                {txText('One payment works for ALL your chats — switch each bell on/off.', 'Un seul paiement pour TOUTES vos discussions — activez chaque cloche.')}
              </p>
              <p className="text-[11px] text-[#5C454F] flex items-center gap-1.5">
                <Clock size={12} className="text-[#FF4A70] shrink-0" />
                {txText('Valid 7 days, then resets. We warn you 6 hours before it expires.', 'Valable 7 jours, puis réinitialisé. Nous vous prévenons 6 heures avant l’expiration.')}
              </p>
              <p className="text-[11px] font-black text-[#2D151E] flex items-center gap-1.5">
                <CreditCard size={12} className="text-[#FF4A70] shrink-0" />
                {txText('Cost: 25 CFA per week', 'Coût : 25 CFA par semaine')}
              </p>
            </div>
            <div className="flex gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => setOnlineBellIntroUser(null)}
                className="flex-1 py-2.5 rounded-full bg-[#FAF4F0] hover:bg-[#F2E7DF] text-xs font-bold text-[#2D151E] transition cursor-pointer"
              >
                {txText('Cancel', 'Annuler')}
              </button>
              <button
                type="button"
                onClick={handlePayOnlineBellIntro}
                className="flex-1 py-2.5 rounded-full bg-gradient-to-r from-[#F73B66] to-[#FF874F] text-xs font-extrabold text-white shadow-md cursor-pointer"
              >
                {txText('Pay 25 CFA & continue', 'Payer 25 CFA et continuer')}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Action Toast Feedback */}
      {toastMessage && (
        <div 
          id="matches-action-toast"
          className="fixed bottom-16 left-1/2 -translate-x-1/2 z-[120] max-w-sm w-[90%] bg-[#2D151E]/95 border border-[#482834] text-white px-3.5 py-2.5 rounded-2xl shadow-2xl backdrop-blur-xl flex items-center justify-between gap-3 animate-in fade-in slide-in-from-bottom-2 duration-200"
        >
          <div className="flex items-center gap-2.5">
            <div className="w-7 h-7 rounded-lg bg-white/10 text-rose-300 flex items-center justify-center">
              <Trash2 size={14} />
            </div>
            <span className="text-xs font-semibold text-white">
              {toastMessage}
            </span>
          </div>
          <button 
            type="button" 
            onClick={() => setToastMessage(null)}
            className="text-neutral-400 hover:text-white p-1 cursor-pointer"
          >
            <X size={14} />
          </button>
        </div>
      )}
    </div>
  );
};
