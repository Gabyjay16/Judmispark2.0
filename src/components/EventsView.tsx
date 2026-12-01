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
import { realtime } from '../utils/realtime';
import { processAndUploadMediaFile } from '../utils/mediaUpload';
import { PresenceBadge } from './PresenceBadge';
import { formatMoney, cfaToLocalAmount, localToCfaAmount, getCurrencyMeta } from '../utils/currency';
import { AudioPlayer } from './AudioPlayer';
import { AudioRecorder } from './AudioRecorder';
import { RecordedAudioData } from '../utils/audio';
import {
  SwipeToReplyBubble,
  ReplyQuotePreview,
  ReplyComposerBanner
} from './SwipeToReplyBubble';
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
  Building2
} from 'lucide-react';

interface EventsViewProps {
  currentUser: UserProfile;
  initialEventId?: string | null;
  initialEventCode?: string | null;
  initialTicketCode?: string | null;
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

export const EventsView: React.FC<EventsViewProps> = ({
  currentUser,
  initialEventId,
  initialEventCode,
  initialTicketCode,
  onClearInitialEvent,
  onRefreshUser
}) => {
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

  const myOwnedPages = storage.getSocialPages().filter((p) => p.ownerId === currentUser.id);
  const currencyMeta = getCurrencyMeta(currentUser);

  const dailyCreatedCount = storage.getDailyCreatedCount(currentUser.id, 'event');
  const dailyLimit = currentUser.isPremium ? 10 : 5;

  // Event Chat State
  const [eventMessages, setEventMessages] = useState<EventChatMessage[]>([]);
  const [chatInputText, setChatInputText] = useState('');
  const [eventChatPhoto, setEventChatPhoto] = useState<string | null>(null);
  const [replyingTo, setReplyingTo] = useState<ChatReplyQuote | null>(null);
  const [lightboxImg, setLightboxImg] = useState<string | null>(null);
  const [isEventVoiceOpen, setIsEventVoiceOpen] = useState(false);
  const eventFileInputRef = React.useRef<HTMLInputElement | null>(null);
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
    startDate: '2026-09-25',
    isMultiDay: false,
    endDate: '2026-09-26',
    time: '20:00',
    town: currentUser.town,
    neighborhood: '',
    venue: '',
    ticketPriceLocal: 0,
    authorType: 'user' as 'user' | 'page',
    selectedPageId: myOwnedPages[0]?.id || '',
    useSpotlight: currentUser.isPremium,
    photos: [
      'https://images.unsplash.com/photo-1511671782779-c97d3d27a1d4?w=600&auto=format&fit=crop&q=80',
      'https://images.unsplash.com/photo-1517248135467-4c7edcad34c4?w=600&auto=format&fit=crop&q=80',
      'https://images.unsplash.com/photo-1528605248644-14dd04022da1?w=600&auto=format&fit=crop&q=80'
    ] as string[],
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

    if (event.creatorId !== currentUser.id) {
      storage.addNotification({
        id: `notif_${Date.now()}`,
        userId: event.creatorId,
        title: 'Someone joined your event!',
        message: `${currentUser.displayName} joined "${event.title}".`,
        type: 'event_join',
        relatedId: event.id,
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
    setReminderToast(`Ticket ready: ${res.ticket?.ticketCode}`);
    setTimeout(() => setReminderToast(null), 3500);
  };

  const handleCreateEvent = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newEvent.title.trim()) return;

    if (dailyCreatedCount >= dailyLimit) {
      setCreateError(
        `Daily limit reached (${dailyLimit}/day). ${
          currentUser.isPremium ? 'Try again tomorrow.' : 'Upgrade to VIP for 10/day + 3h Spotlight!'
        }`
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
      currentUser.isPremium && newEvent.useSpotlight
        ? new Date(created.getTime() + 3 * 3600 * 1000).toISOString()
        : undefined;

    const postingPage =
      newEvent.authorType === 'page'
        ? myOwnedPages.find((p) => p.id === newEvent.selectedPageId) || myOwnedPages[0]
        : undefined;

    const ticketCfa =
      Number(newEvent.ticketPriceLocal) > 0
        ? localToCfaAmount(Number(newEvent.ticketPriceLocal), currentUser)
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

  const handleSendEventMessage = (voiceData?: RecordedAudioData) => {
    if (!activeChatEvent) return;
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
      setReminderToast(`Reminder set for "${event.title}"!`);
      setTimeout(() => setReminderToast(null), 3200);

      storage.addNotification({
        id: `notif_remind_${Date.now()}`,
        userId: currentUser.id,
        title: `Event Reminder: ${event.title}`,
        message: `You subscribed to notifications for "${event.title}" in ${event.town} (${event.date} at ${event.time}).`,
        type: 'event_join',
        relatedId: event.id,
        read: false,
        createdAt: new Date().toISOString()
      });
    } else {
      setReminderToast(`Reminder turned off for "${event.title}".`);
      setTimeout(() => setReminderToast(null), 3200);
    }
  };

  return (
    <div id="events-page-view" className="max-w-md mx-auto w-full px-4 py-3 space-y-4 pb-24 relative">
      {/* Reminder / Ticket Action Toast */}
      {reminderToast && (
        <div className="fixed top-16 left-1/2 -translate-x-1/2 z-50 bg-neutral-900/95 border border-amber-500/40 text-neutral-100 text-xs font-semibold px-4 py-2.5 rounded-2xl shadow-2xl flex items-center gap-2 backdrop-blur-md">
          <Bell className="w-4 h-4 text-amber-400 shrink-0" />
          <span>{reminderToast}</span>
        </div>
      )}

      {/* Header */}
      <div className="flex items-center justify-between gap-2">
        <div>
          <h2 className="text-xl font-black text-[#2D151E] flex items-center gap-2">
            <span>Community Events</span>
          </h2>
          <p className="text-xs text-[#8A767E] mt-0.5">
            Hangouts, tickets & event chats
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
            title="Verify Ticket Code"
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
                selectedPageId: prev.selectedPageId || myOwnedPages[0]?.id || ''
              }));
              setIsCreateModalOpen(true);
            }}
            className="py-2 px-3.5 rounded-full bg-gradient-to-r from-[#F73B66] via-[#FF5864] to-[#FF874F] text-white font-extrabold text-xs flex items-center gap-1 shadow-md shadow-rose-500/20 transition hover:opacity-95 active:scale-95 cursor-pointer"
          >
            <Plus size={15} />
            <span>New</span>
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
            {town === 'All' ? 'All Towns' : town}
          </button>
        ))}
      </div>

      {/* Events List */}
      <div className="space-y-4">
        {filteredEvents.map((event) => {
          const isJoined = event.joinedUserIds.includes(currentUser.id);
          const isReminded = remindedEventIds.includes(event.id);
          const myEventTicket = myTickets.find((t) => t.eventId === event.id);
          const isSpotlighted = Boolean(
            event.spotlightUntil && new Date(event.spotlightUntil).getTime() > Date.now()
          );
          const ticketCfa = event.ticketPriceCfa ?? (event.ticketPriceSparks || 0) * 500;

          return (
            <div
              key={event.id}
              className="bg-white border border-[#EFE3DB] hover:border-[#E5D7CE] rounded-3xl overflow-hidden shadow-sm transition group"
            >
              {/* Photo Gallery */}
              <div className="grid grid-cols-3 gap-1 h-44 bg-[#FAF4F0] p-1">
                {event.photos.slice(0, 3).map((photo, pIdx) => (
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
                          <Sparkles size={9} /> Spotlight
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
                          ? 'Turn off reminder notifications'
                          : 'Subscribe to event reminder notifications'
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
                          <span>Reminded</span>
                        </>
                      ) : (
                        <>
                          <Bell size={13} className="text-[#8A767E] shrink-0" />
                          <span>Remind</span>
                        </>
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() => setShareModalEvent(event)}
                      title="Share Event"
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
                    <span className="tabular-nums">{event.joinedUserIds.length} joined</span>
                  </div>
                </div>

                <p className="text-xs text-[#8A767E] leading-relaxed">{event.description}</p>

                {/* Ticket Tier */}
                <div className="flex items-center justify-between text-[11px] text-[#8A767E] pt-1">
                  <span>
                    Entry:{' '}
                    <strong className="text-[#2D151E]">
                      {ticketCfa > 0 ? formatMoney(ticketCfa, currentUser) : 'Free Ticket'}
                    </strong>
                  </span>
                  <span className="text-[10px] text-[#8A767E]">Host: {event.creatorName}</span>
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
                      onClick={() => handleGetTicket(event)}
                      className="flex-1 py-2.5 px-4 rounded-full font-bold text-xs flex items-center justify-center gap-1.5 transition cursor-pointer bg-gradient-to-r from-[#F73B66] via-[#FF5864] to-[#FF874F] text-white shadow-md shadow-rose-500/20"
                    >
                      <Ticket size={14} />
                      <span>
                        {ticketCfa > 0
                          ? `Buy Ticket (${formatMoney(ticketCfa, currentUser)})`
                          : isJoined
                          ? 'Issue Free Ticket'
                          : 'Get Ticket & Join'}
                      </span>
                    </button>
                  )}

                  {event.chatMode !== 'Disabled' && (
                    <button
                      type="button"
                      onClick={() => openEventChat(event)}
                      className="py-2.5 px-4 rounded-full bg-[#FAF4F0] hover:bg-[#F2E7DF] text-[#2D151E] font-bold text-xs flex items-center gap-1.5 border border-[#E5D7CE] transition cursor-pointer"
                    >
                      <MessageSquare size={14} />
                      <span>Event Chat</span>
                    </button>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* EVENT CHAT MODAL */}
      {activeChatEvent && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 bg-black/60 backdrop-blur-sm">
          <div className="bg-white border border-[#EFE3DB] rounded-3xl w-full max-w-lg h-[88vh] flex flex-col shadow-2xl overflow-hidden">
            <div className="p-4 border-b border-[#EFE3DB] flex items-center justify-between bg-[#FAF4F0]">
              <div>
                <h3 className="text-sm font-bold text-[#2D151E] truncate max-w-xs">
                  {activeChatEvent.title} — Chat
                </h3>
                <div className="flex items-center gap-2 flex-wrap">
                  <PresenceBadge
                    roomId={`event_${activeChatEvent.id}`}
                    currentUserId={currentUser.id}
                  />
                  <span className="text-[11px] text-[#8A767E]">
                    · {activeChatEvent.chatMode} • {activeChatEvent.joinedUserIds.length} members
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setActiveChatEvent(null)}
                className="text-[#8A767E] hover:text-[#2D151E] text-xs px-3 py-1 rounded-full border border-[#E5D7CE] bg-white cursor-pointer font-bold"
              >
                Close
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
                  No messages yet in this event chat. Say hello to participants!
                </div>
              ) : (
                eventMessages.map((msg) => {
                  const isMe = msg.senderId === currentUser.id;
                  const quote: ChatReplyQuote = {
                    messageId: msg.id,
                    senderName: msg.senderName,
                    textPreview: msg.text || (msg.voiceUrl ? 'Voice note' : msg.imageUrl ? 'Photo' : 'Message')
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
                              title="Delete message"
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
                  <span className="text-[11px] text-[#2D151E] font-medium">Photo attached</span>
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
                  <span>Only the event creator can post messages in this chat.</span>
                </div>
              ) : (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => eventFileInputRef.current?.click()}
                    title="Send photo"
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
                    placeholder={eventChatPhoto ? 'Add a message...' : 'Message event participants...'}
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
          className="fixed inset-0 z-70 flex items-center justify-center p-4 bg-black/90 backdrop-blur-md"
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
        <div className="fixed inset-0 z-60 flex items-center justify-center p-4 bg-black/60 backdrop-blur-md">
          <AudioRecorder
            isRegistration={false}
            userName={currentUser.displayName}
            onRecordingComplete={(voiceData) => handleSendEventMessage(voiceData)}
            onCancel={() => setIsEventVoiceOpen(false)}
            title="Send Event Voice Note"
            description="Share a quick voice note with attendees."
          />
        </div>
      )}

      {/* SHAREABLE EVENT LINK MODAL */}
      {shareModalEvent && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-md">
          <div className="bg-white border border-[#EFE3DB] rounded-3xl max-w-sm w-full p-6 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between border-b border-[#EFE3DB] pb-3">
              <h3 className="text-sm font-bold text-[#2D151E] flex items-center gap-1.5">
                <Share2 size={16} className="text-[#FF4A70]" />
                <span>Share Event</span>
              </h3>
              <button
                type="button"
                onClick={() => setShareModalEvent(null)}
                className="text-[#8A767E] hover:text-[#2D151E] text-xs font-bold cursor-pointer"
              >
                Close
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
                WhatsApp Status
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
                  {copySuccess ? 'Copied!' : 'Copy'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* CREATE EVENT MODAL */}
      {isCreateModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm overflow-y-auto">
          <div className="bg-white border border-[#EFE3DB] rounded-3xl max-w-sm w-full p-6 space-y-4 shadow-2xl my-6 max-h-[92vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-[#EFE3DB] pb-3">
              <h3 className="text-sm font-bold text-[#2D151E]">Create New Event</h3>
              <button
                type="button"
                onClick={() => setIsCreateModalOpen(false)}
                className="text-[#8A767E] hover:text-[#2D151E] text-xs font-bold cursor-pointer"
              >
                Cancel
              </button>
            </div>

            <form onSubmit={handleCreateEvent} className="space-y-3">
              <div className="flex items-center justify-between text-[11px] bg-[#FAF4F0] px-3 py-1.5 rounded-xl border border-[#EFE3DB]">
                <span className="text-[#8A767E]">Daily events created today:</span>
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
                  <p className="text-[11px] font-bold text-[#2D151E]">Host Event As:</p>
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
                      Myself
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
                      My Page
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
                  Event Title
                </label>
                <input
                  type="text"
                  required
                  value={newEvent.title}
                  onChange={(e) => setNewEvent({ ...newEvent, title: e.target.value })}
                  placeholder="e.g. Friday Night Hangout"
                  className="w-full bg-[#FAF4F0] border border-[#E5D7CE] rounded-xl p-2.5 text-xs text-[#2D151E] placeholder-[#8A767E] focus:outline-none focus:border-[#FF4A70]"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-xs font-semibold text-[#2D151E] mb-1">
                    Town / City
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
                    Neighborhood / Area
                  </label>
                  <input
                    type="text"
                    required
                    value={newEvent.neighborhood}
                    onChange={(e) => setNewEvent({ ...newEvent, neighborhood: e.target.value })}
                    placeholder="e.g. Bonapriso, Molyko"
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
                  <span>Event lasts more than 1 day</span>
                </label>

                <div className={newEvent.isMultiDay ? 'grid grid-cols-2 gap-2' : ''}>
                  <div>
                    <label className="block text-xs font-semibold text-[#2D151E] mb-1">
                      {newEvent.isMultiDay ? 'Start Date' : 'Event Date'}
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
                        End Date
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
                  <label className="block text-xs font-semibold text-[#2D151E] mb-1">Time</label>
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
                    Ticket ({currencyMeta.label}, 0 = Free)
                  </label>
                  <input
                    type="number"
                    min={0}
                    step="any"
                    value={newEvent.ticketPriceLocal}
                    onChange={(e) =>
                      setNewEvent({
                        ...newEvent,
                        ticketPriceLocal: Number(e.target.value) || 0
                      })
                    }
                    className="w-full bg-[#FAF4F0] border border-[#E5D7CE] rounded-xl p-2.5 text-xs text-[#2D151E] focus:outline-none focus:border-[#FF4A70]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#2D151E] mb-1">
                  Optional Venue
                </label>
                <input
                  type="text"
                  value={newEvent.venue}
                  onChange={(e) => setNewEvent({ ...newEvent, venue: e.target.value })}
                  placeholder="e.g. Green Terrace Lounge"
                  className="w-full bg-[#FAF4F0] border border-[#E5D7CE] rounded-xl p-2.5 text-xs text-[#2D151E] placeholder-[#8A767E] focus:outline-none focus:border-[#FF4A70]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#2D151E] mb-1">
                  Description
                </label>
                <textarea
                  rows={2}
                  value={newEvent.description}
                  onChange={(e) => setNewEvent({ ...newEvent, description: e.target.value })}
                  placeholder="Come chill and meet new people..."
                  className="w-full bg-[#FAF4F0] border border-[#E5D7CE] rounded-xl p-2.5 text-xs text-[#2D151E] placeholder-[#8A767E] focus:outline-none focus:border-[#FF4A70] resize-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#2D151E] mb-1">
                  Event Chat Mode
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
                  <option value="Open Chat">Open Chat (Everyone can chat & voice)</option>
                  <option value="Creator Only">Creator Only (Announcements only)</option>
                  <option value="Disabled">Disabled (No event chat)</option>
                </select>
              </div>

              <div className="p-3 bg-amber-50/70 border border-amber-200 rounded-xl flex items-center justify-between">
                <div>
                  <div className="text-xs font-bold text-[#2D151E] flex items-center gap-1.5">
                    <Sparkles size={13} className="text-amber-500" />
                    <span>3-Hour Spotlight Boost</span>
                  </div>
                  <p className="text-[10px] text-[#8A767E] mt-0.5">
                    {currentUser.isPremium
                      ? 'Pin event to top of feed for 3h.'
                      : 'VIP perk: top placement for 3h.'}
                  </p>
                </div>
                <button
                  type="button"
                  disabled={!currentUser.isPremium}
                  onClick={() => setNewEvent({ ...newEvent, useSpotlight: !newEvent.useSpotlight })}
                  className={`w-10 h-6 rounded-full transition-colors relative ${
                    !currentUser.isPremium
                      ? 'bg-[#E5D7CE] opacity-60 cursor-not-allowed'
                      : newEvent.useSpotlight
                      ? 'bg-amber-500 cursor-pointer'
                      : 'bg-[#E5D7CE] cursor-pointer'
                  }`}
                >
                  <span
                    className={`w-4 h-4 rounded-full bg-white absolute top-1 transition-transform ${
                      currentUser.isPremium && newEvent.useSpotlight ? 'right-1' : 'left-1'
                    }`}
                  />
                </button>
              </div>

              <button
                type="submit"
                className="w-full py-3 rounded-full bg-gradient-to-r from-[#F73B66] via-[#FF5864] to-[#FF874F] text-white font-extrabold text-xs shadow-md shadow-rose-500/25 transition hover:scale-[1.01] cursor-pointer"
              >
                Publish Event
              </button>
            </form>
          </div>
        </div>
      )}

      {/* MY TICKETS MODAL */}
      {isMyTicketsOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/65 backdrop-blur-sm">
          <div className="bg-white border border-[#EFE3DB] rounded-3xl max-w-sm w-full p-5 space-y-4 shadow-2xl max-h-[85vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-[#EFE3DB] pb-3">
              <h3 className="text-sm font-black text-[#2D151E] flex items-center gap-1.5">
                <Ticket size={16} className="text-[#FF4A70]" />
                <span>My Event Tickets ({myTickets.length})</span>
              </h3>
              <button
                type="button"
                onClick={() => setIsMyTicketsOpen(false)}
                className="text-xs font-bold text-[#8A767E] hover:text-[#2D151E] cursor-pointer"
              >
                Close
              </button>
            </div>

            {myTickets.length === 0 ? (
              <p className="text-xs text-[#8A767E] text-center py-6">
                No tickets issued yet. Tap "Get Ticket" on any event to receive your unique validation code.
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
                          {tkt.status === 'checked_in' ? 'Checked In' : 'Valid'}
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
                          <span>{copiedTicketCode === tkt.ticketCode ? 'Copied' : 'Share Link'}</span>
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
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/65 backdrop-blur-sm">
          <div className="bg-white border border-[#EFE3DB] rounded-3xl max-w-sm w-full p-5 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between border-b border-[#EFE3DB] pb-3">
              <h3 className="text-sm font-black text-[#2D151E] flex items-center gap-1.5">
                <QrCode size={16} className="text-[#FF4A70]" />
                <span>Verify Event Ticket</span>
              </h3>
              <button
                type="button"
                onClick={() => setIsVerifyTicketOpen(false)}
                className="text-xs font-bold text-[#8A767E] hover:text-[#2D151E] cursor-pointer"
              >
                Close
              </button>
            </div>

            <form onSubmit={handleVerifySubmit} className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-[#2D151E] mb-1">
                  Enter Ticket Code (e.g. TCK-7F92K8)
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
                Verify & Check In
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
