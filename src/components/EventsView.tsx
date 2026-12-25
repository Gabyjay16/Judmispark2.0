import React, { useState, useEffect } from 'react';
import {
  UserProfile,
  EventItem,
  EventChatMessage,
  EventTicket,
  TownLocation,
  ChatReplyQuote
} from '../types';
import { storage } from '../utils/storage';
import { useDeepLinkGlow } from '../utils/deepLinkGlow';
import { realtime } from '../utils/realtime';
import { processAndUploadMediaFile } from '../utils/mediaUpload';
import { PresenceBadge } from './PresenceBadge';
import { formatMoney, localToCfaAmount, getCurrencyMeta } from '../utils/currency';
import { useTranslation } from '../utils/i18n';
import { AudioPlayer } from './AudioPlayer';
import { AudioRecorder } from './AudioRecorder';
import { RecordedAudioData } from '../utils/audio';
import {
  SwipeToReplyBubble,
  ReplyQuotePreview,
  ReplyComposerBanner
} from './SwipeToReplyBubble';
import { MessageTicks, markChatRead } from './MessageTicks';
import {
  Calendar,
  MapPin,
  Clock,
  Users,
  Plus,
  Share2,
  MessageSquare,
  Image as ImageIcon,
  Send,
  Mic,
  X,
  Sparkles,
  Lock,
  Bell,
  BellRing,
  Ticket,
  QrCode,
  Copy,
  Trash2,
  Building2,
  Loader2,
  CalendarX
} from 'lucide-react';

interface EventsViewProps {
  currentUser: UserProfile;
  initialEventId?: string | null;
  initialEventCode?: string | null;
  initialTicketCode?: string | null;
  initialEventChatRoomId?: string | null;
  onInitialEventChatHandled?: () => void;
  onClearInitialEvent?: () => void;
  onRefreshUser?: () => void;
}

const CAMEROON_TOWNS: TownLocation[] = [
  'Douala',
  'Bamenda',
  'Yaoundé',
  'Buea',
  'Limbe',
  'Bafoussam'
];

const localDateIso = (offsetDays = 0): string => {
  const date = new Date();
  date.setDate(date.getDate() + offsetDays);
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
};

export const EventsView: React.FC<EventsViewProps> = ({
  currentUser,
  initialEventId,
  initialEventCode,
  initialTicketCode,
  initialEventChatRoomId,
  onInitialEventChatHandled,
  onClearInitialEvent,
  onRefreshUser
}) => {
  const { lang } = useTranslation();
  const { glowProps } = useDeepLinkGlow();
  const txText = (en: string, fr: string) => (lang === 'fr' ? fr : en);

  const [events, setEvents] = useState<EventItem[]>(storage.getEvents());
  const [tickets, setTickets] = useState<EventTicket[]>(storage.getEventTickets());
  const [selectedTown, setSelectedTown] = useState<TownLocation | 'All'>('All');
  const [activeChatEvent, setActiveChatEvent] = useState<EventItem | null>(null);
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [isMyTicketsOpen, setIsMyTicketsOpen] = useState(false);
  const [isVerifyTicketOpen, setIsVerifyTicketOpen] = useState(false);
  const [verifyCodeInput, setVerifyCodeInput] = useState('');
  const [verifyResult, setVerifyResult] = useState<{ valid: boolean; message: string } | null>(null);
  const [shareModalEvent, setShareModalEvent] = useState<EventItem | null>(null);
  const [copySuccess, setCopySuccess] = useState(false);
  const [copiedTicketCode, setCopiedTicketCode] = useState<string | null>(null);
  const [remindedEventIds, setRemindedEventIds] = useState<string[]>(() =>
    storage.getEventReminders(currentUser.id)
  );
  const [reminderToast, setReminderToast] = useState<string | null>(null);
  const [createError, setCreateError] = useState<string | null>(null);
  const [ticketPriceInput, setTicketPriceInput] = useState<string>('0');
  const [ticketConfirmEvent, setTicketConfirmEvent] = useState<EventItem | null>(null);
  const [eventGalleryUploading, setEventGalleryUploading] = useState(false);

  const myOwnedPages = storage.getSocialPages().filter((p) => p.ownerId === currentUser.id);
  const currencyMeta = getCurrencyMeta(currentUser);
  const hasVip = storage.hasVipAccess(currentUser);

  const dailyCreatedCount = storage.getDailyCreatedCount(currentUser.id, 'event');
  const dailyLimit = hasVip ? 10 : 5;

  // Event Chat State
  const [eventMessages, setEventMessages] = useState<EventChatMessage[]>([]);
  const [chatInputText, setChatInputText] = useState('');
  const [eventChatPhoto, setEventChatPhoto] = useState<string | null>(null);
  const [replyingTo, setReplyingTo] = useState<ChatReplyQuote | null>(null);
  const [lightboxImg, setLightboxImg] = useState<string | null>(null);
  const [isEventVoiceOpen, setIsEventVoiceOpen] = useState(false);
  const eventFileInputRef = React.useRef<HTMLInputElement | null>(null);
  const eventGalleryInputRef = React.useRef<HTMLInputElement | null>(null);
  const eventTypingTimerRef = React.useRef<number | null>(null);

  useEffect(() => {
    const activeId = activeChatEvent?.id;
  
  return () => {
      if (eventTypingTimerRef.current) window.clearTimeout(eventTypingTimerRef.current);
      if (activeId) {
        realtime.sendTyping(`event_${activeId}`, currentUser.id, currentUser.displayName, false);
      }
    };
  }, [activeChatEvent?.id, currentUser.id, currentUser.displayName]);

  // Server-sync the open event chat (initial load + live polling).
  useEffect(() => {
    if (!initialEventChatRoomId) return;
    const target = events.find((e) => e.id === initialEventChatRoomId);
    if (target) setActiveChatEvent(target);
    onInitialEventChatHandled?.();
  }, [initialEventChatRoomId, events.length]);

  useEffect(() => {
    const eventId = activeChatEvent?.id;
    if (!eventId) return;
    let cancelled = false;
    const load = () => {
      void storage.hydrateEventChat(eventId).then((msgs) => {
        if (!cancelled) {
          setEventMessages(msgs);
          markChatRead('/api/community/messages', { kind: 'event', roomId: eventId });
        }
      });
    };
    load();
    const timer = setInterval(load, 2500);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [activeChatEvent?.id]);

  // Jump to specific event or ticket if opened from notification or deep link
  useEffect(() => {
    if (initialEventId) {
      const target = events.find((e) => e.id === initialEventId);
      if (target) {
        setSelectedTown('All');
        setActiveChatEvent(target);
        setEventMessages(storage.getEventMessages(target.id));
      }
      onClearInitialEvent?.();
    } else if (initialEventCode) {
      const target = events.find(
        (e) =>
          (e.shareCode || e.id).toLowerCase() === initialEventCode.toLowerCase() ||
          e.id.slice(-6).toLowerCase() === initialEventCode.toLowerCase()
      );
      if (target) {
        setSelectedTown('All');
        setShareModalEvent(target);
      }
      onClearInitialEvent?.();
    } else if (initialTicketCode) {
      setVerifyCodeInput(initialTicketCode.toUpperCase());
      const res = storage.verifyEventTicketCode(initialTicketCode);
      setVerifyResult({ valid: res.valid, message: res.message });
      setIsVerifyTicketOpen(true);
      onClearInitialEvent?.();
    }
  }, [initialEventId, initialEventCode, initialTicketCode, events, onClearInitialEvent]);

  // New Event Form State
  const [newEvent, setNewEvent] = useState({
    title: '',
    description: '',
    startDate: localDateIso(),
    isMultiDay: false,
    endDate: localDateIso(1),
    time: '20:00',
    town: currentUser.town,
    neighborhood: '',
    venue: '',
    ticketPriceLocal: 0,
    authorType: 'user' as 'user' | 'page',
    selectedPageId: myOwnedPages[0]?.id || '',
    useSpotlight: hasVip,
    photos: [] as string[],
    chatMode: 'Open Chat' as 'Open Chat' | 'Creator Only' | 'Disabled'
  });

  const refreshEvents = () => {
    setEvents(storage.getEvents());
    setTickets(storage.getEventTickets());
  };

  const filteredEvents = events
    .filter((e) => {
      if (selectedTown !== 'All' && e.town !== selectedTown) return false;
      return true;
    })
    .sort((a, b) => {
      const aSpot = a.spotlightUntil && new Date(a.spotlightUntil).getTime() > Date.now() ? 1 : 0;
      const bSpot = b.spotlightUntil && new Date(b.spotlightUntil).getTime() > Date.now() ? 1 : 0;
      if (aSpot !== bSpot) return bSpot - aSpot;
      return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
    });

  const handleJoinEvent = (event: EventItem) => {
    if (event.joinedUserIds.includes(currentUser.id)) return;

    const updated = events.map((e) => {
      if (e.id === event.id) {
        return {
          ...e,
          joinedUserIds: [...e.joinedUserIds, currentUser.id]
        };
      }
      return e;
    });

    storage.setEvents(updated);
    setEvents(updated);
    storage.joinEventOnServer(event.id);

    if (event.creatorId !== currentUser.id) {
      storage.addNotification({
        id: `notif_${Date.now()}`,
        userId: event.creatorId,
        title: 'Someone joined your event!',
        message: `${currentUser.displayName} joined "${event.title}".`,
        type: 'event_join',
        relatedId: event.id,
        senderId: currentUser.id,
        groupKey: `peer:${currentUser.id}`,
        read: false,
        createdAt: new Date().toISOString()
      });
    }
  };

  const handleGetTicket = (event: EventItem) => {
    const res = storage.purchaseEventTicket(event, currentUser);
    if (!res.success) {
      setReminderToast(res.message);
      setTimeout(() => setReminderToast(null), 3200);
      return;
    }
    if (!event.joinedUserIds.includes(currentUser.id)) {
      handleJoinEvent(event);
    }
    refreshEvents();
    onRefreshUser?.();
    setReminderToast(txText(`Ticket ready: ${res.ticket?.ticketCode}`, `Billet prêt : ${res.ticket?.ticketCode}`));
    setTimeout(() => setReminderToast(null), 3500);
  };

  const handleCreateEvent = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newEvent.title.trim()) return;

    if (dailyCreatedCount >= dailyLimit) {
      setCreateError(
        txText(
          `Daily limit reached (${dailyLimit}/day). ${hasVip ? 'Try again tomorrow.' : 'Upgrade to VIP for 10/day + 3h Spotlight!'}`,
          `Limite quotidienne atteinte (${dailyLimit}/jour). ${hasVip ? 'Réessayez demain.' : 'Passez au VIP pour 10/jour + projecteur 3h !'}`
        )
      );
      return;
    }
    setCreateError(null);

    const created = new Date();
    const eventTimeIso = new Date(`${newEvent.startDate}T${newEvent.time || '20:00'}:00`);
    const validEventDate = isNaN(eventTimeIso.getTime())
      ? new Date(Date.now() + 5 * 24 * 3600 * 1000)
      : eventTimeIso;
    const expiresIso = new Date(validEventDate.getTime() + 3 * 3600 * 1000);
    const shareCode = `EVT-${Math.random().toString(36).substring(2, 7).toUpperCase()}`;
    const spotlightUntil =
      hasVip && newEvent.useSpotlight
        ? new Date(created.getTime() + 3 * 3600 * 1000).toISOString()
        : undefined;

    const postingPage =
      newEvent.authorType === 'page'
        ? myOwnedPages.find((p) => p.id === newEvent.selectedPageId) || myOwnedPages[0]
        : undefined;

    const parsedTicketLocal = parseFloat(ticketPriceInput) || 0;
    const ticketCfa =
      parsedTicketLocal > 0
        ? localToCfaAmount(parsedTicketLocal, currentUser)
        : 0;

    const createdEvent: EventItem = {
      id: `evt_${Date.now()}`,
      shareCode,
      creatorId: currentUser.id,
      creatorName: postingPage ? postingPage.name : currentUser.displayName,
      creatorPhoto: postingPage ? postingPage.avatarUrl : currentUser.profilePicture,
      authorType: postingPage ? 'page' : 'user',
      pageId: postingPage?.id,
      pageName: postingPage?.name,
      pageAvatar: postingPage?.avatarUrl,
      title: newEvent.title.trim(),
      description: newEvent.description.trim(),
      date: newEvent.startDate,
      startDate: newEvent.startDate,
      endDate: newEvent.isMultiDay && newEvent.endDate ? newEvent.endDate : undefined,
      time: newEvent.time,
      town: newEvent.town,
      neighborhood: newEvent.neighborhood || 'Central',
      venue: newEvent.venue || undefined,
      photos: newEvent.photos.slice(0, 3),
      ticketPriceCfa: ticketCfa,
      spotlightUntil,
      chatMode: newEvent.chatMode,
      joinedUserIds: [currentUser.id],
      createdAt: created.toISOString(),
      eventDateTime: validEventDate.toISOString(),
      expiresAt: expiresIso.toISOString(),
      status: 'upcoming'
    };

    const updated = [createdEvent, ...events];
    storage.setEvents(updated);
    setEvents(updated);
    setIsCreateModalOpen(false);
  };

  const openEventChat = (event: EventItem) => {
    const price = event.ticketPriceCfa ?? (event.ticketPriceSparks || 0) * 500;
    const held = tickets.some(
      (ticket) =>
        ticket.eventId === event.id &&
        (ticket.status === 'valid' || ticket.status === 'checked_in')
    );
    if (price > 0 && event.creatorId !== currentUser.id && !held) {
      setReminderToast(
        txText('Buy a ticket to access this event chat.', 'Achetez un billet pour accéder à la discussion.')
      );
      setTimeout(() => setReminderToast(null), 3200);
      return;
    }
    setActiveChatEvent(event);
    setEventMessages(storage.getEventMessages(event.id));
    setReplyingTo(null);
  };

  const handleEventPhotoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    void processAndUploadMediaFile(file).then((url) => {
      if (url) {
        setEventChatPhoto(url);
      }
    });
    if (e.target) {
      e.target.value = '';
    }
  };

  const handleEventGalleryUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (!files.length) return;
    const slots = 3 - newEvent.photos.length;
    if (slots <= 0) {
      setCreateError(txText('You can add up to 3 event photos.', 'Vous pouvez ajouter jusqu’à 3 photos.'));
      e.target.value = '';
      return;
    }
    setEventGalleryUploading(true);
    try {
      const uploaded = await Promise.all(files.slice(0, slots).map((file) => processAndUploadMediaFile(file)));
      const urls = uploaded.filter((url): url is string => Boolean(url));
      setNewEvent((prev) => ({ ...prev, photos: [...prev.photos, ...urls].slice(0, 3) }));
    } catch {
      setCreateError(txText('Could not upload those photos. Please try again.', 'Impossible de téléverser ces photos. Réessayez.'));
    } finally {
      setEventGalleryUploading(false);
      e.target.value = '';
    }
  };

  const handleSendEventMessage = (voiceData?: RecordedAudioData) => {
    if (!activeChatEvent) return;
    if (!hasPaidEventAccess(activeChatEvent)) return;
    if (!voiceData && !chatInputText.trim() && !eventChatPhoto) return;

    const msg: EventChatMessage = {
      id: `evtm_${Date.now()}`,
      eventId: activeChatEvent.id,
      senderId: currentUser.id,
      senderName: currentUser.displayName,
      senderPhoto: currentUser.profilePicture,
      text: chatInputText.trim() || undefined,
      imageUrl: eventChatPhoto || undefined,
      voiceUrl: voiceData?.blobUrl,
      voiceDuration: voiceData?.duration,
      replyTo: replyingTo || undefined,
      createdAt: new Date().toISOString()
    };

    storage.addEventMessage(msg);
    // Joined members are push-notified by the server when the message syncs.
    if (eventTypingTimerRef.current) window.clearTimeout(eventTypingTimerRef.current);
    realtime.sendTyping(
      `event_${activeChatEvent.id}`,
      currentUser.id,
      currentUser.displayName,
      false
    );
    setEventMessages((prev) => [...prev, msg]);
    setChatInputText('');
    setEventChatPhoto(null);
    setReplyingTo(null);
    setIsEventVoiceOpen(false);
  };

  const getShareUrl = (evt: EventItem) => {
    return `${window.location.origin}/event/${evt.shareCode || evt.id.slice(-6)}`;
  };

  const myTickets = tickets.filter((t) => t.holderId === currentUser.id);

  const hasPaidEventAccess = (event: EventItem): boolean => {
    const price = event.ticketPriceCfa ?? (event.ticketPriceSparks || 0) * 500;
    if (price <= 0 || event.creatorId === currentUser.id) return true;
    return myTickets.some(
      (ticket) =>
        ticket.eventId === event.id &&
        (ticket.status === 'valid' || ticket.status === 'checked_in')
    );
  };

  const handleVerifySubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!verifyCodeInput.trim()) return;
    const res = storage.verifyEventTicketCode(verifyCodeInput);
    setVerifyResult({ valid: res.valid, message: res.message });
    refreshEvents();
  };

  const handleCopyLink = (evt: EventItem) => {
    const url = getShareUrl(evt);
    navigator.clipboard.writeText(url);
    setCopySuccess(true);
    setTimeout(() => setCopySuccess(false), 2000);
  };

  const handleToggleReminder = (event: EventItem) => {
    const isNowReminded = storage.toggleEventReminder(currentUser.id, event.id);
    const updatedReminders = storage.getEventReminders(currentUser.id);
    setRemindedEventIds(updatedReminders);

    if (isNowReminded) {
      setReminderToast(txText(`Reminder set for "${event.title}"!`, `Rappel activé pour « ${event.title} » !`));
      setTimeout(() => setReminderToast(null), 3200);

      storage.addNotification({
        id: `notif_remind_${Date.now()}`,
        userId: currentUser.id,
        title: txText(`Event Reminder: ${event.title}`, `Rappel d’événement : ${event.title}`),
        message: txText(
          `You subscribed to notifications for "${event.title}" in ${event.town} (${event.date} at ${event.time}).`,
          `Vous recevrez des rappels pour « ${event.title} » à ${event.town} (${event.date} à ${event.time}).`
        ),
        type: 'event_join',
        relatedId: event.id,
        read: false,
        createdAt: new Date().toISOString()
      });
    } else {
      setReminderToast(txText(`Reminder turned off for "${event.title}".`, `Rappel désactivé pour « ${event.title} ».`));
      setTimeout(() => setReminderToast(null), 3200);
    }
  };

  return (
    <div id="events-page-view" className="max-w-md mx-auto w-full px-4 py-3 space-y-4 pb-24 relative">
      {/* Reminder / Ticket Action Toast */}
      {reminderToast && (
        <div className="fixed top-16 left-1/2 -translate-x-1/2 z-[120] bg-neutral-900/95 border border-amber-500/40 text-neutral-100 text-xs font-semibold px-4 py-2.5 rounded-2xl shadow-2xl flex items-center gap-2 backdrop-blur-md">
          <Bell className="w-4 h-4 text-amber-400 shrink-0" />
          <span>{reminderToast}</span>
        </div>
      )}

      {/* Header */}
      <div className="flex items-center justify-between gap-2">
        <div>
          <h2 className="text-xl font-black text-[#2D151E] flex items-center gap-2">
            <span>{txText('Community Events', 'Événements')}</span>
          </h2>
          <p className="text-xs text-[#8A767E] mt-0.5">
            {txText('Hangouts, tickets & event chats', 'Sorties, billets et discussions')}
          </p>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setIsMyTicketsOpen(true)}
            className="py-2 px-3 rounded-full bg-white border border-[#E5D7CE] text-[#2D151E] font-bold text-xs flex items-center gap-1 cursor-pointer hover:bg-[#FAF4F0]"
          >
            <Ticket size={14} className="text-[#FF4A70]" />
            <span>{myTickets.length}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setVerifyResult(null);
              setIsVerifyTicketOpen(true);
            }}
            title={txText('Verify Ticket Code', 'Vérifier un billet')}
            className="p-2 rounded-full bg-white border border-[#E5D7CE] text-[#2D151E] hover:bg-[#FAF4F0] cursor-pointer"
          >
            <QrCode size={15} />
          </button>

          <button
            id="create-event-btn"
            type="button"
            onClick={() => {
              setNewEvent((prev) => ({
                ...prev,
                selectedPageId: prev.selectedPageId || myOwnedPages[0]?.id || '',
                startDate: localDateIso(),
                endDate: localDateIso(1),
                isMultiDay: false,
                photos: []
              }));
              setTicketPriceInput('0');
              setIsCreateModalOpen(true);
            }}
            className="py-2 px-3.5 rounded-full bg-gradient-to-r from-[#F73B66] via-[#FF5864] to-[#FF874F] text-white font-extrabold text-xs flex items-center gap-1 shadow-md shadow-rose-500/20 transition hover:opacity-95 active:scale-95 cursor-pointer"
          >
            <Plus size={15} />
            <span>{txText('New', 'Créer')}</span>
          </button>
        </div>
      </div>

      {/* Town filter */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1 text-xs no-scrollbar">
        {(['All', 'Douala', 'Bamenda', 'Yaoundé', 'Buea', 'Limbe'] as const).map((town) => (
          <button
            key={town}
            type="button"
            onClick={() => setSelectedTown(town)}
            className={`px-3.5 py-1.5 rounded-full whitespace-nowrap font-bold transition cursor-pointer ${
              selectedTown === town
                ? 'bg-[#FF4A70] text-white shadow-2xs'
                : 'bg-white text-[#8A767E] hover:text-[#2D151E] border border-[#E5D7CE]'
            }`}
          >
            {town === 'All' ? txText('All Towns', 'Toutes les Villes') : town}
          </button>
        ))}
      </div>

      {/* Events List */}
      <div className="space-y-4">
        {filteredEvents.map((event) => {
          const isJoined = (event.joinedUserIds || []).includes(currentUser.id);
          const isReminded = remindedEventIds.includes(event.id);
          const myEventTicket = myTickets.find((t) => t.eventId === event.id);
          const isSpotlighted = Boolean(
            event.spotlightUntil && new Date(event.spotlightUntil).getTime() > Date.now()
          );
          const ticketCfa = event.ticketPriceCfa ?? (event.ticketPriceSparks || 0) * 500;

          return (
            <div
              key={event.id}
              className={`bg-white border border-[#EFE3DB] hover:border-[#E5D7CE] rounded-3xl overflow-hidden shadow-sm transition group ${glowProps([event.id, (event as any).shareCode, event.id.slice(-6)]).className}`}
              onClickCapture={glowProps([event.id, (event as any).shareCode, event.id.slice(-6)]).onClickCapture}
            >
              {/* Photo Gallery */}
              <div className="grid grid-cols-3 gap-1 h-44 bg-[#FAF4F0] p-1">
                {(event.photos || []).slice(0, 3).map((photo, pIdx) => (
                  <div key={pIdx} className="relative h-full overflow-hidden rounded-xl">
                    <img
                      src={photo}
                      alt={`Event preview ${pIdx + 1}`}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                    />
                  </div>
                ))}
              </div>

              {/* Event Content */}
              <div className="p-4 space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <h3 className="text-base font-extrabold text-[#2D151E]">{event.title}</h3>
                      {event.authorType === 'page' && (
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-200 inline-flex items-center gap-1">
                          <Building2 size={10} /> {event.pageName || event.creatorName}
                        </span>
                      )}
                      {isSpotlighted && (
                        <span className="text-[10px] font-black text-amber-700 bg-amber-100 border border-amber-300 px-2 py-0.5 rounded-full inline-flex items-center gap-0.5">
                          <Sparkles size={9} /> {txText('Spotlight', 'En Vedette')}
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-[#FF4A70] mt-1">
                      <MapPin size={13} className="shrink-0 fill-[#FF4A70]/20" />
                      <span>
                        {event.neighborhood}, {event.town}
                      </span>
                      {event.venue && (
                        <span className="text-[#8A767E] font-normal">({event.venue})</span>
                      )}
                    </div>
                  </div>

                  {/* Actions */}
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleToggleReminder(event)}
                      title={
                        isReminded
                          ? txText('Turn off reminder notifications', 'Désactiver les rappels')
                          : txText('Subscribe to event reminder notifications', 'Activer les rappels d’événement')
                      }
                      className={`py-1.5 px-3 rounded-full border text-xs font-bold flex items-center gap-1.5 transition active:scale-95 cursor-pointer ${
                        isReminded
                          ? 'bg-[#FF4A70]/15 text-[#FF4A70] border-[#FF4A70]/30 shadow-2xs'
                          : 'bg-[#FAF4F0] text-[#8A767E] hover:text-[#2D151E] hover:bg-[#F2E7DF] border-[#E5D7CE]'
                      }`}
                    >
                      {isReminded ? (
                        <>
                          <BellRing size={13} className="text-[#FF4A70] animate-pulse shrink-0" />
                          <span>{txText('Reminded', 'Rappelé')}</span>
                        </>
                      ) : (
                        <>
                          <Bell size={13} className="text-[#8A767E] shrink-0" />
                          <span>{txText('Remind', 'Rappel')}</span>
                        </>
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() => setShareModalEvent(event)}
                      title={txText('Share Event', 'Partager l’événement')}
                      className="p-2 rounded-full bg-[#FAF4F0] text-[#8A767E] hover:text-[#2D151E] border border-[#E5D7CE] transition shrink-0 cursor-pointer"
                    >
                      <Share2 size={15} />
                    </button>
                  </div>
                </div>

                {/* Date & Time */}
                <div className="flex items-center gap-3 text-xs text-[#2D151E] bg-[#FAF4F0] p-2.5 rounded-2xl border border-[#EFE3DB] flex-wrap">
                  <div className="flex items-center gap-1.5">
                    <Calendar size={13} className="text-[#FF4A70]" />
                    <span className="font-semibold">
                      {event.startDate && event.endDate && event.endDate !== event.startDate
                        ? `${event.startDate} → ${event.endDate}`
                        : event.startDate || event.date}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <Clock size={13} className="text-[#FF4A70]" />
                    <span>{event.time}</span>
                  </div>
                  <div className="flex items-center gap-1.5 ml-auto text-[#8A767E] text-[11px]">
                    <Users size={12} className="text-emerald-600" />
                    <span className="tabular-nums">
                      {event.joinedUserIds.length} {txText('joined', 'inscrits')}
                    </span>
                  </div>
                </div>

                <p className="text-xs text-[#8A767E] leading-relaxed">{event.description}</p>

                {/* Ticket Tier */}
                <div className="flex items-center justify-between text-[11px] text-[#8A767E] pt-1">
                  <span>
                    {txText('Entry:', 'Entrée :')}{' '}
                    <strong className="text-[#2D151E]">
                      {ticketCfa > 0 ? formatMoney(ticketCfa, currentUser) : txText('Free Ticket', 'Gratuit')}
                    </strong>
                  </span>
                  <span className="text-[10px] text-[#8A767E]">
                    {txText('Host:', 'Organisateur :')} {event.creatorName}
                  </span>
                </div>

                {/* Action Buttons */}
                <div className="flex items-center gap-2 pt-2 border-t border-[#EFE3DB]">
                  {myEventTicket ? (
                    <button
                      type="button"
                      onClick={() => setIsMyTicketsOpen(true)}
                      className="flex-1 py-2.5 px-3 rounded-full bg-emerald-50 border border-emerald-300 text-emerald-700 font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Ticket size={14} className="text-emerald-600" />
                      <span className="font-mono">{myEventTicket.ticketCode}</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setTicketConfirmEvent(event)}
                      className="flex-1 py-2.5 px-4 rounded-full font-bold text-xs flex items-center justify-center gap-1.5 transition cursor-pointer bg-gradient-to-r from-[#F73B66] via-[#FF5864] to-[#FF874F] text-white shadow-md shadow-rose-500/20"
                    >
                      <Ticket size={14} />
                      <span>
                        {ticketCfa > 0
                          ? `${txText('Buy Ticket', 'Acheter Billet')} (${formatMoney(ticketCfa, currentUser)})`
                          : isJoined
                          ? txText('Issue Free Ticket', 'Obtenir Billet Gratuit')
                          : txText('Get Ticket & Join', 'Prendre un Billet')}
                      </span>
                    </button>
                  )}

                  {event.chatMode !== 'Disabled' &&
                    (hasPaidEventAccess(event) ? (
                      <button
                        type="button"
                        onClick={() => openEventChat(event)}
                        className="py-2.5 px-4 rounded-full bg-[#FAF4F0] hover:bg-[#F2E7DF] text-[#2D151E] font-bold text-xs flex items-center gap-1.5 border border-[#E5D7CE] transition cursor-pointer"
                      >
                        <MessageSquare size={14} />
                        <span>{txText('Event Chat', 'Discussion')}</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setTicketConfirmEvent(event)}
                        className="py-2.5 px-3 rounded-full bg-[#FAF4F0] text-[#8A767E] font-bold text-xs flex items-center gap-1.5 border border-[#E5D7CE] cursor-pointer"
                      >
                        <Lock size={13} />
                        <span>{txText('Ticket required', 'Billet requis')}</span>
                      </button>
                    ))}
                </div>
              </div>
            </div>
          );
        })}

        {filteredEvents.length === 0 && (
          <div className="bg-white border border-dashed border-[#E5D7CE] rounded-3xl p-8 text-center space-y-3">
            <div className="w-16 h-16 rounded-full bg-[#FAF4F0] flex items-center justify-center mx-auto">
              <CalendarX size={26} className="text-[#FF4A70]" />
            </div>
            <h3 className="text-sm font-extrabold text-[#2D151E]">
              {selectedTown === 'All'
                ? txText('No events yet', 'Aucun événement pour le moment')
                : txText(`No events in ${selectedTown}`, `Aucun événement à ${selectedTown}`)}
            </h3>
            <p className="text-xs text-[#8A767E] leading-relaxed max-w-xs mx-auto">
              {selectedTown === 'All'
                ? txText(
                    'New events from members and pages will appear here. Be the first to create one and invite people!',
                    'Les nouveaux événements des membres et des pages apparaîtront ici. Soyez le premier à en créer un et à inviter des gens !'
                  )
                : txText(
                    'There are no events in this town right now. Try another town, or create the first event here.',
                    'Il n’y a aucun événement dans cette ville pour le moment. Essayez une autre ville ou créez le premier événement ici.'
                  )}
            </p>
            <div className="flex items-center justify-center gap-2 flex-wrap pt-1">
              {selectedTown !== 'All' && (
                <button
                  type="button"
                  onClick={() => setSelectedTown('All')}
                  className="px-4 py-2.5 rounded-full bg-[#FAF4F0] border border-[#E5D7CE] text-[#5C454F] text-xs font-bold cursor-pointer"
                >
                  {txText('View all towns', 'Toutes les villes')}
                </button>
              )}
              <button
                type="button"
                onClick={() => setIsCreateModalOpen(true)}
                disabled={dailyCreatedCount >= dailyLimit}
                className="px-4 py-2.5 rounded-full bg-gradient-to-r from-[#F73B66] via-[#FF5864] to-[#FF874F] text-white text-xs font-extrabold inline-flex items-center gap-1.5 shadow-md shadow-rose-500/20 cursor-pointer disabled:opacity-50"
              >
                <Plus size={14} />
                <span>{txText('Create Event', 'Créer un événement')}</span>
              </button>
            </div>
            {dailyCreatedCount >= dailyLimit && (
              <p className="text-[10px] text-[#8A767E]">
                {txText(
                  `Daily creation limit reached (${dailyLimit}/day). Try again tomorrow.`,
                  `Limite quotidienne atteinte (${dailyLimit}/jour). Réessayez demain.`
                )}
              </p>
            )}
          </div>
        )}
      </div>

      {/* EVENT CHAT MODAL */}
      {activeChatEvent && (
        <div className="fixed top-0 left-0 right-0 h-[var(--app-vh,100dvh)] z-50 flex items-center justify-center p-3 bg-black/60 backdrop-blur-sm overflow-y-auto">
          <div className="bg-white border border-[#EFE3DB] rounded-3xl w-full max-w-lg h-[88vh] flex flex-col shadow-2xl overflow-hidden">
            <div className="p-4 border-b border-[#EFE3DB] flex items-center justify-between bg-[#FAF4F0]">
              <div>
                <h3 className="text-sm font-bold text-[#2D151E] truncate max-w-xs">
                  {activeChatEvent.title} — {txText('Chat', 'Discussion')}
                </h3>
                <div className="flex items-center gap-2 flex-wrap">
                  <PresenceBadge
                    roomId={`event_${activeChatEvent.id}`}
                    currentUserId={currentUser.id}
                  />
                  <span className="text-[11px] text-[#8A767E]">
                    · {activeChatEvent.chatMode === 'Open Chat' ? txText('Open Chat', 'Discussion ouverte') : activeChatEvent.chatMode === 'Creator Only' ? txText('Creator Only', 'Organisateur seul') : activeChatEvent.chatMode} • {activeChatEvent.joinedUserIds.length} {txText('members', 'membres')}
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setActiveChatEvent(null)}
                className="text-[#8A767E] hover:text-[#2D151E] text-xs px-3 py-1 rounded-full border border-[#E5D7CE] bg-white cursor-pointer font-bold"
              >
                {txText('Close', 'Fermer')}
              </button>
            </div>

            <input
              type="file"
              ref={eventFileInputRef}
              accept="image/*"
              className="hidden"
              onChange={handleEventPhotoUpload}
            />

            <div className="flex-1 overflow-y-auto p-4 space-y-3 bg-[#FAF4F0]/60">
              {eventMessages.length === 0 ? (
                <div className="text-center py-8 text-xs text-[#8A767E]">
                  {txText('No messages yet in this event chat. Say hello to participants!', 'Aucun message dans ce chat pour le moment. Dites bonjour !')}
                </div>
              ) : (
                eventMessages.map((msg) => {
                  const isMe = msg.senderId === currentUser.id;
                  const quote: ChatReplyQuote = {
                    messageId: msg.id,
                    senderName: msg.senderName,
                    textPreview: msg.text || (msg.voiceUrl ? txText('Voice note', 'Note vocale') : msg.imageUrl ? txText('Photo', 'Photo') : txText('Message', 'Message'))
                  };
                  return (
                    <SwipeToReplyBubble
                      key={msg.id}
                      alignRight={isMe}
                      onReply={() => setReplyingTo(quote)}
                    >
                      <div className={`flex flex-col ${isMe ? 'items-end' : 'items-start'}`}>
                        <div className="flex items-center gap-1.5 mb-0.5 px-1">
                          <span className="text-[10px] text-[#8A767E]">{msg.senderName}</span>
                          {isMe && (
                            <button
                              type="button"
                              onClick={() => {
                                if (storage.deleteEventMessage(msg.id, currentUser.id)) {
                                  setEventMessages(storage.getEventMessages(activeChatEvent.id));
                                }
                              }}
                              title={txText('Delete message', 'Supprimer le message')}
                              className="text-[#8A767E] hover:text-rose-600 transition cursor-pointer"
                            >
                              <Trash2 size={11} />
                            </button>
                          )}
                        </div>
                        <div
                          className={`max-w-[80%] rounded-2xl p-2.5 text-xs space-y-1.5 shadow-2xs ${
                            isMe
                              ? 'bg-gradient-to-r from-[#F73B66] to-[#FF874F] text-white'
                              : 'bg-white border border-[#EFE3DB] text-[#2D151E]'
                          }`}
                        >
                          {msg.replyTo && (
                            <ReplyQuotePreview replyTo={msg.replyTo} onDarkBubble={isMe} />
                          )}
                          {msg.imageUrl && (
                            <div
                              className="rounded-xl overflow-hidden cursor-pointer"
                              onClick={() => setLightboxImg(msg.imageUrl || null)}
                            >
                              <img
                                src={msg.imageUrl}
                                alt="Shared in event"
                                className="max-h-48 w-full object-cover rounded-xl"
                              />
                            </div>
                          )}

                          {msg.voiceUrl ? (
                            <AudioPlayer
                              audioUrl={msg.voiceUrl}
                              duration={msg.voiceDuration || 4}
                              userName={msg.senderName}
                              seed={msg.id}
                            />
                          ) : (
                            msg.text && <span>{msg.text}</span>
                          )}
                          {isMe && <MessageTicks read={msg.read} onDark />}
                        </div>
                      </div>
                    </SwipeToReplyBubble>
                  );
                })
              )}
            </div>

            {replyingTo && (
              <ReplyComposerBanner replyingTo={replyingTo} onCancel={() => setReplyingTo(null)} />
            )}

            {eventChatPhoto && (
              <div className="px-3 py-1.5 bg-[#FAF4F0] border-t border-[#EFE3DB] flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <img
                    src={eventChatPhoto}
                    alt="Preview"
                    className="w-9 h-9 rounded-lg object-cover border border-[#FF4A70]/50"
                  />
                  <span className="text-[11px] text-[#2D151E] font-medium">
                    {txText('Photo attached', 'Photo jointe')}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setEventChatPhoto(null)}
                  className="text-[#8A767E] hover:text-[#2D151E] text-xs p-1 cursor-pointer"
                >
                  <X size={14} />
                </button>
              </div>
            )}

            <div className="p-3 bg-white border-t border-[#EFE3DB]">
              {activeChatEvent.chatMode === 'Creator Only' &&
              activeChatEvent.creatorId !== currentUser.id ? (
                <div className="p-2.5 bg-[#FAF4F0] border border-[#EFE3DB] rounded-xl text-center text-xs text-[#8A767E] flex items-center justify-center gap-2">
                  <Lock size={13} />
                  <span>{txText('Only the event creator can post messages in this chat.', 'Seul l’organisateur peut envoyer des messages ici.')}</span>
                </div>
              ) : (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => eventFileInputRef.current?.click()}
                    title={txText('Send photo', 'Envoyer une photo')}
                    className={`w-10 h-10 rounded-2xl border flex items-center justify-center shrink-0 transition cursor-pointer ${
                      eventChatPhoto
                        ? 'bg-[#FF4A70] text-white border-[#FF4A70]'
                        : 'bg-[#FAF4F0] hover:bg-[#F2E7DF] text-[#8A767E] hover:text-[#2D151E] border-[#E5D7CE]'
                    }`}
                  >
                    <ImageIcon size={16} />
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsEventVoiceOpen(true)}
                    className="w-10 h-10 rounded-2xl bg-[#FAF4F0] hover:bg-[#FF4A70]/15 text-[#8A767E] hover:text-[#FF4A70] border border-[#E5D7CE] flex items-center justify-center shrink-0 cursor-pointer"
                  >
                    <Mic size={16} />
                  </button>
                  <input
                    type="text"
                    value={chatInputText}
                    onChange={(e) => {
                      const val = e.target.value;
                      setChatInputText(val);
                      if (!activeChatEvent) return;
                      const roomId = `event_${activeChatEvent.id}`;
                      if (eventTypingTimerRef.current) window.clearTimeout(eventTypingTimerRef.current);
                      if (val.trim()) {
                        realtime.sendTyping(roomId, currentUser.id, currentUser.displayName, true);
                        eventTypingTimerRef.current = window.setTimeout(() => {
                          realtime.sendTyping(roomId, currentUser.id, currentUser.displayName, false);
                        }, 2000);
                      } else {
                        realtime.sendTyping(roomId, currentUser.id, currentUser.displayName, false);
                      }
                    }}
                    placeholder={
                      eventChatPhoto
                        ? txText('Add a message...', 'Ajouter un message...')
                        : txText('Message event participants...', 'Écrire aux participants...')
                    }
                    className="flex-1 bg-[#FAF4F0] border border-[#E5D7CE] rounded-2xl py-2 px-3 text-xs text-[#2D151E] placeholder-[#8A767E] focus:outline-none focus:border-[#FF4A70]"
                  />
                  <button
                    type="button"
                    disabled={!chatInputText.trim() && !eventChatPhoto}
                    onClick={() => handleSendEventMessage()}
                    className="w-10 h-10 rounded-2xl bg-gradient-to-r from-[#F73B66] to-[#FF874F] disabled:opacity-40 text-white flex items-center justify-center shrink-0 shadow-md shadow-rose-500/20 cursor-pointer"
                  >
                    <Send size={15} />
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Lightbox for Event Images */}
      {lightboxImg && (
        <div
          className="fixed top-0 left-0 right-0 h-[var(--app-vh,100dvh)] z-70 flex items-center justify-center p-4 bg-black/90 backdrop-blur-md overflow-y-auto"
          onClick={() => setLightboxImg(null)}
        >
          <div className="relative max-w-lg max-h-[85vh] w-full flex items-center justify-center">
            <button
              type="button"
              onClick={() => setLightboxImg(null)}
              className="absolute top-2 right-2 p-2 rounded-full bg-black/70 text-white border border-neutral-700"
            >
              <X size={18} />
            </button>
            <img
              src={lightboxImg}
              alt="Enlarged"
              className="max-h-[80vh] w-auto max-w-full rounded-2xl object-contain shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            />
          </div>
        </div>
      )}

      {/* EVENT VOICE RECORDER MODAL */}
      {isEventVoiceOpen && activeChatEvent && (
        <div className="fixed top-0 left-0 right-0 h-[var(--app-vh,100dvh)] z-60 flex items-center justify-center p-4 bg-black/60 backdrop-blur-md overflow-y-auto">
          <AudioRecorder
            isRegistration={false}
            userName={currentUser.displayName}
            onRecordingComplete={(voiceData) => handleSendEventMessage(voiceData)}
            onCancel={() => setIsEventVoiceOpen(false)}
            title={txText('Send Event Voice Note', 'Envoyer une Note Vocale')}
            description={txText('Share a quick voice note with attendees.', 'Partagez une courte note vocale avec les participants.')}
          />
        </div>
      )}

      {/* SHAREABLE EVENT LINK MODAL */}
      {shareModalEvent && (
        <div className="fixed top-0 left-0 right-0 h-[var(--app-vh,100dvh)] z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-md overflow-y-auto">
          <div className="bg-white border border-[#EFE3DB] rounded-3xl max-w-sm w-full p-6 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between border-b border-[#EFE3DB] pb-3">
              <h3 className="text-sm font-bold text-[#2D151E] flex items-center gap-1.5">
                <Share2 size={16} className="text-[#FF4A70]" />
                <span>{txText('Share Event', 'Partager l’événement')}</span>
              </h3>
              <button
                type="button"
                onClick={() => setShareModalEvent(null)}
                className="text-[#8A767E] hover:text-[#2D151E] text-xs font-bold cursor-pointer"
              >
                {txText('Close', 'Fermer')}
              </button>
            </div>

            <div>
              <h4 className="text-xs font-bold text-[#2D151E] mb-1">{shareModalEvent.title}</h4>
              <p className="text-[11px] text-[#8A767E]">
                {shareModalEvent.neighborhood}, {shareModalEvent.town} • {shareModalEvent.date}
              </p>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <a
                href={`https://api.whatsapp.com/send?text=${encodeURIComponent(
                  `Check out "${shareModalEvent.title}" on Judmi in ${shareModalEvent.town}: ${getShareUrl(
                    shareModalEvent
                  )}`
                )}`}
                target="_blank"
                rel="noopener noreferrer"
                className="p-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs font-bold flex items-center justify-center gap-1.5 hover:bg-emerald-100 transition"
              >
                WhatsApp
              </a>
              <a
                href={`https://api.whatsapp.com/send?text=${encodeURIComponent(
                  `Going to "${shareModalEvent.title}" in ${shareModalEvent.town}! Join on Judmi: ${getShareUrl(
                    shareModalEvent
                  )}`
                )}`}
                target="_blank"
                rel="noopener noreferrer"
                className="p-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs font-bold flex items-center justify-center gap-1.5 hover:bg-emerald-100 transition"
              >
                {txText('WhatsApp Status', 'Statut WhatsApp')}
              </a>
              <a
                href={`https://t.me/share/url?url=${encodeURIComponent(
                  getShareUrl(shareModalEvent)
                )}&text=${encodeURIComponent(shareModalEvent.title)}`}
                target="_blank"
                rel="noopener noreferrer"
                className="p-2.5 rounded-xl bg-sky-50 border border-sky-200 text-sky-700 text-xs font-bold flex items-center justify-center gap-1.5 hover:bg-sky-100 transition"
              >
                Telegram
              </a>
              <a
                href={`https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(
                  getShareUrl(shareModalEvent)
                )}`}
                target="_blank"
                rel="noopener noreferrer"
                className="p-2.5 rounded-xl bg-blue-50 border border-blue-200 text-blue-700 text-xs font-bold flex items-center justify-center gap-1.5 hover:bg-blue-100 transition"
              >
                Facebook
              </a>
            </div>

            <div className="pt-2">
              <div className="flex items-center gap-2 bg-[#FAF4F0] p-1.5 rounded-xl border border-[#E5D7CE]">
                <input
                  type="text"
                  readOnly
                  value={getShareUrl(shareModalEvent)}
                  className="bg-transparent text-xs text-[#2D151E] px-2 flex-1 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => handleCopyLink(shareModalEvent)}
                  className="px-3.5 py-1.5 rounded-lg bg-[#FF4A70] text-white text-xs font-bold shrink-0 transition cursor-pointer"
                >
                  {copySuccess ? txText('Copied!', 'Copié !') : txText('Copy', 'Copier')}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* CREATE EVENT MODAL */}
      {isCreateModalOpen && (
        <div className="fixed top-0 left-0 right-0 h-[var(--app-vh,100dvh)] z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm overflow-y-auto">
          <div className="bg-white border border-[#EFE3DB] rounded-3xl max-w-sm w-full p-6 space-y-4 shadow-2xl my-6 max-h-[92vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-[#EFE3DB] pb-3">
              <h3 className="text-sm font-bold text-[#2D151E]">
                {txText('Create New Event', 'Créer un Événement')}
              </h3>
              <button
                type="button"
                onClick={() => setIsCreateModalOpen(false)}
                className="text-[#8A767E] hover:text-[#2D151E] text-xs font-bold cursor-pointer"
              >
                {txText('Cancel', 'Annuler')}
              </button>
            </div>

            <form onSubmit={handleCreateEvent} className="space-y-3">
              <div className="flex items-center justify-between text-[11px] bg-[#FAF4F0] px-3 py-1.5 rounded-xl border border-[#EFE3DB]">
                <span className="text-[#8A767E]">
                  {txText('Daily events created today:', 'Événements créés aujourd’hui :')}
                </span>
                <span className="font-bold text-[#2D151E] tabular-nums">
                  {dailyCreatedCount} / {dailyLimit}
                </span>
              </div>

              {createError && (
                <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold">
                  {createError}
                </div>
              )}

              {/* Post As Self vs Social Page */}
              {myOwnedPages.length > 0 && (
                <div className="p-2.5 rounded-xl bg-[#FAF4F0] border border-[#E5D7CE] space-y-2">
                  <p className="text-[11px] font-bold text-[#2D151E]">
                    {txText('Host Event As:', 'Organiser en tant que :')}
                  </p>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setNewEvent({ ...newEvent, authorType: 'user' })}
                      className={`py-1.5 rounded-xl text-[11px] font-bold border cursor-pointer ${
                        newEvent.authorType === 'user'
                          ? 'bg-[#2D151E] text-white border-[#2D151E]'
                          : 'bg-white text-[#8A767E] border-[#E5D7CE]'
                      }`}
                    >
                      {txText('Myself', 'Moi-même')}
                    </button>
                    <button
                      type="button"
                      onClick={() => setNewEvent({ ...newEvent, authorType: 'page' })}
                      className={`py-1.5 rounded-xl text-[11px] font-bold border cursor-pointer ${
                        newEvent.authorType === 'page'
                          ? 'bg-[#FF4A70] text-white border-[#FF4A70]'
                          : 'bg-white text-[#8A767E] border-[#E5D7CE]'
                      }`}
                    >
                      {txText('My Page', 'Ma Page')}
                    </button>
                  </div>
                  {newEvent.authorType === 'page' && (
                    <select
                      value={newEvent.selectedPageId}
                      onChange={(e) => setNewEvent({ ...newEvent, selectedPageId: e.target.value })}
                      className="w-full bg-white border border-[#E5D7CE] rounded-xl p-2 text-xs text-[#2D151E]"
                    >
                      {myOwnedPages.map((pg) => (
                        <option key={pg.id} value={pg.id}>
                          {pg.name} (@{pg.handle})
                        </option>
                      ))}
                    </select>
                  )}
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-[#2D151E] mb-1">
                  {txText('Event Title', 'Titre de l’événement')}
                </label>
                <input
                  type="text"
                  required
                  value={newEvent.title}
                  onChange={(e) => setNewEvent({ ...newEvent, title: e.target.value })}
                  placeholder={txText('e.g. Friday Night Hangout', 'ex : Soirée Vendredi Détente')}
                  className="w-full bg-[#FAF4F0] border border-[#E5D7CE] rounded-xl p-2.5 text-xs text-[#2D151E] placeholder-[#8A767E] focus:outline-none focus:border-[#FF4A70]"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-xs font-semibold text-[#2D151E] mb-1">
                    {txText('Town / City', 'Ville')}
                  </label>
                  <select
                    value={newEvent.town}
                    onChange={(e) =>
                      setNewEvent({ ...newEvent, town: e.target.value as TownLocation })
                    }
                    className="w-full bg-[#FAF4F0] border border-[#E5D7CE] rounded-xl p-2.5 text-xs text-[#2D151E] focus:outline-none focus:border-[#FF4A70]"
                  >
                    {CAMEROON_TOWNS.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#2D151E] mb-1">
                    {txText('Neighborhood / Area', 'Quartier / Zone')}
                  </label>
                  <input
                    type="text"
                    required
                    value={newEvent.neighborhood}
                    onChange={(e) => setNewEvent({ ...newEvent, neighborhood: e.target.value })}
                    placeholder={txText('e.g. Bonapriso, Molyko', 'ex : Bonapriso, Molyko')}
                    className="w-full bg-[#FAF4F0] border border-[#E5D7CE] rounded-xl p-2.5 text-xs text-[#2D151E] placeholder-[#8A767E] focus:outline-none focus:border-[#FF4A70]"
                  />
                </div>
              </div>

              {/* Calendar Date Picker(s) */}
              <div className="space-y-2">
                <label className="flex items-center gap-2 text-[11px] font-bold text-[#2D151E] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={newEvent.isMultiDay}
                    onChange={(e) => setNewEvent({ ...newEvent, isMultiDay: e.target.checked })}
                    className="accent-[#FF4A70]"
                  />
                  <span>{txText('Event lasts more than 1 day', 'L’événement dure plus d’un jour')}</span>
                </label>

                <div className={newEvent.isMultiDay ? 'grid grid-cols-2 gap-2' : ''}>
                  <div>
                    <label className="block text-xs font-semibold text-[#2D151E] mb-1">
                      {newEvent.isMultiDay ? txText('Start Date', 'Date de début') : txText('Event Date', 'Date de l’événement')}
                    </label>
                    <input
                      type="date"
                      required
                      value={newEvent.startDate}
                      onChange={(e) => setNewEvent({ ...newEvent, startDate: e.target.value })}
                      className="w-full bg-[#FAF4F0] border border-[#E5D7CE] rounded-xl p-2.5 text-xs text-[#2D151E] focus:outline-none focus:border-[#FF4A70]"
                    />
                  </div>
                  {newEvent.isMultiDay && (
                    <div>
                      <label className="block text-xs font-semibold text-[#2D151E] mb-1">
                        {txText('End Date', 'Date de fin')}
                      </label>
                      <input
                        type="date"
                        required
                        min={newEvent.startDate}
                        value={newEvent.endDate}
                        onChange={(e) => setNewEvent({ ...newEvent, endDate: e.target.value })}
                        className="w-full bg-[#FAF4F0] border border-[#E5D7CE] rounded-xl p-2.5 text-xs text-[#2D151E] focus:outline-none focus:border-[#FF4A70]"
                      />
                    </div>
                  )}
                </div>
              </div>

              {/* Native Clock Time Picker + Local Currency Ticket Price */}
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-xs font-semibold text-[#2D151E] mb-1">
                    {txText('Time', 'Heure')}
                  </label>
                  <input
                    type="time"
                    required
                    value={newEvent.time}
                    onChange={(e) => setNewEvent({ ...newEvent, time: e.target.value })}
                    className="w-full bg-[#FAF4F0] border border-[#E5D7CE] rounded-xl p-2.5 text-xs text-[#2D151E] focus:outline-none focus:border-[#FF4A70]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#2D151E] mb-1">
                    {txText(`Ticket (${currencyMeta.label}, 0 = Free)`, `Billet (${currencyMeta.label}, 0 = Gratuit)`)}
                  </label>
                  <input
                    type="text"
                    inputMode="decimal"
                    value={ticketPriceInput}
                    onChange={(e) => {
                      const raw = e.target.value.replace(/[^0-9.]/g, '');
                      setTicketPriceInput(raw);
                      setNewEvent({
                        ...newEvent,
                        ticketPriceLocal: parseFloat(raw) || 0
                      });
                    }}
                    placeholder="0"
                    className="w-full bg-[#FAF4F0] border border-[#E5D7CE] rounded-xl p-2.5 text-xs text-[#2D151E] focus:outline-none focus:border-[#FF4A70]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#2D151E] mb-1">
                  {txText('Optional Venue', 'Lieu (Optionnel)')}
                </label>
                <input
                  type="text"
                  value={newEvent.venue}
                  onChange={(e) => setNewEvent({ ...newEvent, venue: e.target.value })}
                  placeholder={txText('e.g. Green Terrace Lounge', 'ex : Green Terrace Lounge')}
                  className="w-full bg-[#FAF4F0] border border-[#E5D7CE] rounded-xl p-2.5 text-xs text-[#2D151E] placeholder-[#8A767E] focus:outline-none focus:border-[#FF4A70]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#2D151E] mb-1">
                  {txText('Description', 'Description')}
                </label>
                <textarea
                  rows={2}
                  value={newEvent.description}
                  onChange={(e) => setNewEvent({ ...newEvent, description: e.target.value })}
                  placeholder={txText('Come chill and meet new people...', 'Venez passer un bon moment et faire de nouvelles rencontres...')}
                  className="w-full bg-[#FAF4F0] border border-[#E5D7CE] rounded-xl p-2.5 text-xs text-[#2D151E] placeholder-[#8A767E] focus:outline-none focus:border-[#FF4A70] resize-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#2D151E] mb-1">
                  {txText('Event Photos (up to 3)', 'Photos de l’événement (jusqu’à 3)')}
                </label>
                <div className="flex flex-wrap gap-2">
                  {newEvent.photos.map((photo, index) => (
                    <div key={index} className="relative w-20 h-20 rounded-xl overflow-hidden border border-[#E5D7CE]">
                      <img src={photo} alt={`Event photo ${index + 1}`} className="w-full h-full object-cover" />
                      <button
                        type="button"
                        onClick={() =>
                          setNewEvent((prev) => ({
                            ...prev,
                            photos: prev.photos.filter((_, i) => i !== index)
                          }))
                        }
                        className="absolute top-0.5 right-0.5 p-1 rounded-full bg-black/60 text-white cursor-pointer"
                      >
                        <X size={10} />
                      </button>
                    </div>
                  ))}
                  {newEvent.photos.length < 3 && (
                    <button
                      type="button"
                      disabled={eventGalleryUploading}
                      onClick={() => eventGalleryInputRef.current?.click()}
                      className="w-20 h-20 rounded-xl border border-dashed border-[#FF4A70] text-[#FF4A70] flex flex-col items-center justify-center gap-1 cursor-pointer disabled:opacity-50"
                    >
                      {eventGalleryUploading ? (
                        <Loader2 size={16} className="animate-spin" />
                      ) : (
                        <>
                          <ImageIcon size={16} />
                          <span className="text-[9px] font-bold">{txText('Add', 'Ajouter')}</span>
                        </>
                      )}
                    </button>
                  )}
                </div>
                <input
                  ref={eventGalleryInputRef}
                  type="file"
                  accept="image/*"
                  multiple
                  onChange={handleEventGalleryUpload}
                  className="hidden"
                />
                <p className="text-[10px] text-[#8A767E] mt-1">
                  {txText('Only the photos you upload will appear on your event.', 'Seules les photos que vous téléversez apparaîtront sur votre événement.')}
                </p>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#2D151E] mb-1">
                  {txText('Event Chat Mode', 'Mode de Discussion')}
                </label>
                <select
                  value={newEvent.chatMode}
                  onChange={(e) =>
                    setNewEvent({
                      ...newEvent,
                      chatMode: e.target.value as 'Open Chat' | 'Creator Only' | 'Disabled'
                    })
                  }
                  className="w-full bg-[#FAF4F0] border border-[#E5D7CE] rounded-xl p-2.5 text-xs text-[#2D151E] focus:outline-none focus:border-[#FF4A70]"
                >
                  <option value="Open Chat">{txText('Open Chat (Everyone can chat & voice)', 'Discussion ouverte (Tout le monde peut écrire et parler)')}</option>
                  <option value="Creator Only">{txText('Creator Only (Announcements only)', 'Organisateur seul (Annonces uniquement)')}</option>
                  <option value="Disabled">{txText('Disabled (No event chat)', 'Désactivé (Pas de discussion)')}</option>
                </select>
              </div>

              <div className="p-3 bg-amber-50/70 border border-amber-200 rounded-xl flex items-center justify-between">
                <div>
                  <div className="text-xs font-bold text-[#2D151E] flex items-center gap-1.5">
                    <Sparkles size={13} className="text-amber-500" />
                    <span>{txText('3-Hour Spotlight Boost', 'Mise en Avant 3h')}</span>
                  </div>
                  <p className="text-[10px] text-[#8A767E] mt-0.5">
                    {hasVip
                      ? txText('Pin event to top of feed for 3h.', 'Épingler en haut du fil pendant 3h.')
                      : txText('VIP perk: top placement for 3h.', 'Avantage VIP : placement en haut pendant 3h.')}
                  </p>
                </div>
                <button
                  type="button"
                  disabled={!hasVip}
                  onClick={() => setNewEvent({ ...newEvent, useSpotlight: !newEvent.useSpotlight })}
                  className={`w-10 h-6 rounded-full transition-colors relative ${
                    !hasVip
                      ? 'bg-[#E5D7CE] opacity-60 cursor-not-allowed'
                      : newEvent.useSpotlight
                      ? 'bg-amber-500 cursor-pointer'
                      : 'bg-[#E5D7CE] cursor-pointer'
                  }`}
                >
                  <span
                    className={`w-4 h-4 rounded-full bg-white absolute top-1 transition-transform ${
                      hasVip && newEvent.useSpotlight ? 'right-1' : 'left-1'
                    }`}
                  />
                </button>
              </div>

              <button
                type="submit"
                className="w-full py-3 rounded-full bg-gradient-to-r from-[#F73B66] via-[#FF5864] to-[#FF874F] text-white font-extrabold text-xs shadow-md shadow-rose-500/25 transition hover:scale-[1.01] cursor-pointer"
              >
                {txText('Publish Event', 'Publier l’événement')}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* TICKET PURCHASE CONFIRMATION */}
      {ticketConfirmEvent && (
        <div className="fixed top-0 left-0 right-0 h-[var(--app-vh,100dvh)] z-50 flex items-center justify-center p-4 bg-black/65 backdrop-blur-sm overflow-y-auto">
          <div className="bg-white border border-[#EFE3DB] rounded-3xl max-w-sm w-full p-5 space-y-4 shadow-2xl">
            <div className="flex items-center gap-2">
              <Ticket size={18} className="text-[#FF4A70]" />
              <h3 className="text-sm font-black text-[#2D151E]">
                {txText('Confirm Ticket', 'Confirmer le billet')}
              </h3>
            </div>
            <div className="space-y-1.5 text-xs text-[#8A767E]">
              <p>
                <span className="font-bold text-[#2D151E]">{txText('Event:', 'Événement :')} </span>
                {ticketConfirmEvent.title}
              </p>
              <p>
                <span className="font-bold text-[#2D151E]">{txText('Amount:', 'Montant :')} </span>
                {(ticketConfirmEvent.ticketPriceCfa ?? (ticketConfirmEvent.ticketPriceSparks || 0) * 500) > 0
                  ? formatMoney(
                      ticketConfirmEvent.ticketPriceCfa ?? (ticketConfirmEvent.ticketPriceSparks || 0) * 500,
                      currentUser
                    )
                  : txText('Free', 'Gratuit')}
              </p>
              <p>
                <span className="font-bold text-[#2D151E]">{txText('Available balance:', 'Solde disponible :')} </span>
                {formatMoney(storage.calculateAvailableBalanceCfa(currentUser.id), currentUser)}
              </p>
            </div>
            <p className="text-[11px] text-[#8A767E]">
              {txText(
                'Ticket purchases are final. Confirm that the event and amount are correct.',
                'Les achats de billets sont définitifs. Vérifiez l’événement et le montant.'
              )}
            </p>
            <div className="flex gap-2 pt-1">
              <button
                type="button"
                onClick={() => setTicketConfirmEvent(null)}
                className="flex-1 py-2.5 rounded-full border border-[#E5D7CE] bg-[#FAF4F0] text-[#5C454F] font-bold text-xs cursor-pointer"
              >
                {txText('Cancel', 'Annuler')}
              </button>
              <button
                type="button"
                onClick={() => {
                  const target = ticketConfirmEvent;
                  setTicketConfirmEvent(null);
                  handleGetTicket(target);
                }}
                className="flex-1 py-2.5 rounded-full bg-gradient-to-r from-[#F73B66] to-[#FF874F] text-white font-bold text-xs cursor-pointer"
              >
                {txText('Confirm & Pay', 'Confirmer et payer')}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MY TICKETS MODAL */}
      {isMyTicketsOpen && (
        <div className="fixed top-0 left-0 right-0 h-[var(--app-vh,100dvh)] z-50 flex items-center justify-center p-4 bg-black/65 backdrop-blur-sm overflow-y-auto">
          <div className="bg-white border border-[#EFE3DB] rounded-3xl max-w-sm w-full p-5 space-y-4 shadow-2xl max-h-[85vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-[#EFE3DB] pb-3">
              <h3 className="text-sm font-black text-[#2D151E] flex items-center gap-1.5">
                <Ticket size={16} className="text-[#FF4A70]" />
                <span>{txText('My Event Tickets', 'Mes Billets')} ({myTickets.length})</span>
              </h3>
              <button
                type="button"
                onClick={() => setIsMyTicketsOpen(false)}
                className="text-xs font-bold text-[#8A767E] hover:text-[#2D151E] cursor-pointer"
              >
                {txText('Close', 'Fermer')}
              </button>
            </div>

            {myTickets.length === 0 ? (
              <p className="text-xs text-[#8A767E] text-center py-6">
                {txText('No tickets issued yet. Tap "Get Ticket" on any event to receive your unique validation code.', 'Aucun billet pour le moment. Appuyez sur « Prendre un Billet » sur un événement.')}
              </p>
            ) : (
              <div className="space-y-2.5">
                {myTickets.map((tkt) => {
                  const verifyUrl = `${window.location.origin}/ticket/${tkt.ticketCode}`;
                  return (
                    <div
                      key={tkt.id}
                      className="bg-[#FAF4F0] border border-[#E5D7CE] rounded-2xl p-3.5 space-y-2"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <h4 className="text-xs font-bold text-[#2D151E] truncate">
                          {tkt.eventTitle}
                        </h4>
                        <span
                          className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                            tkt.status === 'checked_in'
                              ? 'bg-emerald-100 text-emerald-700'
                              : 'bg-[#FF4A70]/10 text-[#FF4A70]'
                          }`}
                        >
                          {tkt.status === 'checked_in' ? txText('Checked In', 'Validé') : txText('Valid', 'Valide')}
                        </span>
                      </div>
                      <div className="flex items-center justify-between bg-white px-3 py-2 rounded-xl border border-[#EFE3DB]">
                        <span className="font-mono font-black text-sm text-[#2D151E] tracking-wider">
                          {tkt.ticketCode}
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            navigator.clipboard.writeText(verifyUrl);
                            setCopiedTicketCode(tkt.ticketCode);
                            setTimeout(() => setCopiedTicketCode(null), 1800);
                          }}
                          className="text-[11px] font-bold text-[#FF4A70] flex items-center gap-1 cursor-pointer"
                        >
                          <Copy size={12} />
                          <span>{copiedTicketCode === tkt.ticketCode ? txText('Copied', 'Copié') : txText('Share Link', 'Lien')}</span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* HOST VERIFY TICKET CODE MODAL */}
      {isVerifyTicketOpen && (
        <div className="fixed top-0 left-0 right-0 h-[var(--app-vh,100dvh)] z-50 flex items-center justify-center p-4 bg-black/65 backdrop-blur-sm overflow-y-auto">
          <div className="bg-white border border-[#EFE3DB] rounded-3xl max-w-sm w-full p-5 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between border-b border-[#EFE3DB] pb-3">
              <h3 className="text-sm font-black text-[#2D151E] flex items-center gap-1.5">
                <QrCode size={16} className="text-[#FF4A70]" />
                <span>{txText('Verify Event Ticket', 'Vérifier un Billet')}</span>
              </h3>
              <button
                type="button"
                onClick={() => setIsVerifyTicketOpen(false)}
                className="text-xs font-bold text-[#8A767E] hover:text-[#2D151E] cursor-pointer"
              >
                {txText('Close', 'Fermer')}
              </button>
            </div>

            <form onSubmit={handleVerifySubmit} className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-[#2D151E] mb-1">
                  {txText('Enter Ticket Code (e.g. TCK-7F92K8)', 'Saisir le code du billet (ex : TCK-7F92K8)')}
                </label>
                <input
                  type="text"
                  required
                  value={verifyCodeInput}
                  onChange={(e) => setVerifyCodeInput(e.target.value.toUpperCase())}
                  placeholder="TCK-XXXXXX"
                  className="w-full bg-[#FAF4F0] border border-[#E5D7CE] rounded-xl p-2.5 text-xs font-mono uppercase text-[#2D151E] focus:outline-none focus:border-[#FF4A70]"
                />
              </div>

              {verifyResult && (
                <div
                  className={`p-3 rounded-xl text-xs font-semibold border ${
                    verifyResult.valid
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                      : 'bg-rose-50 border-rose-200 text-rose-700'
                  }`}
                >
                  {verifyResult.message}
                </div>
              )}

              <button
                type="submit"
                className="w-full py-2.5 rounded-full bg-gradient-to-r from-[#F73B66] to-[#FF874F] text-white font-extrabold text-xs cursor-pointer shadow-md"
              >
                {txText('Verify & Check In', 'Vérifier et Valider')}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
