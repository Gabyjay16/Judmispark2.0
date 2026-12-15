import React, { useState, useEffect, useRef } from 'react';
import { 
  UserProfile, 
  MatchConversation, 
  ChatMessage, 
  ModerationReport 
} from '../types';
import { storage } from '../utils/storage';
import { realtime, useUserPresence } from '../utils/realtime';
import { processAndUploadMediaFile, uploadDataUrlToServer } from '../utils/mediaUpload';
import { useTranslation } from '../utils/i18n';
import { PresenceBadge } from './PresenceBadge';
import { AudioPlayer } from './AudioPlayer';
import { AudioRecorder } from './AudioRecorder';
import { AudioRecordingService, RecordedAudioData, formatAudioDuration } from '../utils/audio';
import { ChatReplyQuote } from '../types';
import {
  ReplyComposerBanner,
  ReplyQuotePreview,
  SwipeToReplyBubble
} from './SwipeToReplyBubble';
import { 
  Send, 
  Mic, 
  Image as ImageIcon, 
  Camera,
  Lock, 
  ShieldCheck, 
  ShieldAlert, 
  Eye, 
  Flag, 
  X, 
  Sparkles, 
  Check, 
  CheckCheck,
  AlertTriangle,
  Gift,
  Maximize2,
  Ban,
  Trash2,
  Reply,
  Phone,
  Video
} from 'lucide-react';

interface ChatModalProps {
  currentUser: UserProfile;
  conversation: MatchConversation;
  otherUser: UserProfile;
  onClose: () => void;
  onOpenProfile?: (user: UserProfile) => void;
  onGiftSpark: (recipient: UserProfile) => void;
  onReportVoiceIdentity: (conversation: MatchConversation, otherUser: UserProfile) => void;
  onStartCall?: (callType: 'audio' | 'video', otherUser: UserProfile, conv: MatchConversation) => void;
  onRefresh: () => void;
}

export const ChatModal: React.FC<ChatModalProps> = ({
  currentUser,
  conversation,
  otherUser,
  onClose,
  onOpenProfile,
  onGiftSpark,
  onReportVoiceIdentity,
  onStartCall,
  onRefresh
}) => {
  const { lang } = useTranslation();
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [inputText, setInputText] = useState('');
  const [selectedPhotoUrl, setSelectedPhotoUrl] = useState<string | null>(null);
  const [previewLightboxUrl, setPreviewLightboxUrl] = useState<string | null>(null);
  const [isRecordingModalOpen, setIsRecordingModalOpen] = useState(false);
  const [showPhotoPickerModal, setShowPhotoPickerModal] = useState(false);
  const [currentConv, setCurrentConv] = useState<MatchConversation>(conversation);
  const [inlineError, setInlineError] = useState<string | null>(null);
  const [showSafetyDrawer, setShowSafetyDrawer] = useState(false);
  const [replyingTo, setReplyingTo] = useState<ChatReplyQuote | null>(null);
  
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const lastSeqRef = useRef(0);
  const waRecorderRef = useRef<AudioRecordingService | null>(null);
  const waTimerRef = useRef<number | null>(null);
  const waStartRef = useRef({ x: 0, y: 0 });
  const waStartingRef = useRef(false);
  const waAbortRef = useRef(false);
  const [waRecording, setWaRecording] = useState<{ elapsed: number; locked: boolean; cancelled: boolean } | null>(null);

  const roomId = `match_${currentConv.id}`;
  const presence = useUserPresence(otherUser.id, roomId, otherUser.lastSeenAt, currentUser.id);
  const isBlocked =
    currentConv.status === 'blocked' || storage.getBlockedIds().includes(otherUser.id);

  useEffect(() => {
    void loadMessages();
    // Opening this conversation marks its push notifications as read everywhere.
    void fetch('/api/push/read', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ conversationId: conversation.id })
    }).catch(() => undefined);
  }, [conversation.id]);

  // Poll the server for new messages while the chat is open (matches arrive
  // from the other device/account here, not from local storage).
  useEffect(() => {
    const timer = setInterval(() => {
      void (async () => {
        try {
          const response = await fetch(
            `/api/match/messages?conversationId=${encodeURIComponent(conversation.id)}&afterSeq=${lastSeqRef.current}`,
            { credentials: 'same-origin', cache: 'no-store' }
          );
          if (!response.ok) return;
          const data = await response.json().catch(() => ({}));
          const incoming: ChatMessage[] = Array.isArray(data?.messages) ? data.messages : [];
          if (typeof data?.latestSeq === 'number') lastSeqRef.current = data.latestSeq;
          if (!incoming.length) return;
          setMessages((prev) => {
            const byId = new Map(prev.map((m) => [m.id, m]));
            for (const msg of incoming) byId.set(msg.id, msg);
            return [...byId.values()].sort((a, b) => a.createdAt.localeCompare(b.createdAt));
          });
          const localById = new Map(storage.getMessages().map((m) => [m.id, m]));
          for (const msg of incoming) localById.set(msg.id, msg);
          storage.setMessages([...localById.values()]);
          syncConvCountsFromMessages(
            [...localById.values()]
              .filter((m) => m.conversationId === conversation.id)
              .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
          );
          void fetch('/api/match/messages', {
            method: 'POST',
            credentials: 'same-origin',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ action: 'read', conversationId: conversation.id })
          }).catch(() => undefined);
          void storage.hydrateMatchChat();
          onRefresh();
        } catch {
          // Retry on the next tick.
        }
      })();
    }, 2500);
    return () => clearInterval(timer);
  }, [conversation.id]);

  useEffect(() => {
    return () => {
      realtime.sendTyping(roomId, currentUser.id, currentUser.displayName, false);
    };
  }, [roomId, currentUser.id, currentUser.displayName]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  // Keep the stored conversation's per-user counts/last-message in step with
  // the messages on screen, so Match categorization (Awaiting vs Active)
  // updates the moment a reply is sent or received.
  const syncConvCountsFromMessages = (msgs: ChatMessage[]) => {
    const counts: Record<string, number> = {};
    const voices: Record<string, boolean> = {};
    for (const m of msgs) {
      counts[m.senderId] = (counts[m.senderId] || 0) + 1;
      if (m.isVoiceNote) voices[m.senderId] = true;
    }
    const latest = msgs[msgs.length - 1];
    const updated = storage.getMatches().map((m) => {
      if (m.id !== conversation.id) return m;
      const mergedCounts = { ...m.userMessageCounts };
      for (const [senderId, count] of Object.entries(counts)) {
        mergedCounts[senderId] = Math.max(mergedCounts[senderId] || 0, count);
      }
      const mergedVoices = { ...m.userHasSentVoiceNote, ...voices };
      return {
        ...m,
        userMessageCounts: mergedCounts,
        userHasSentVoiceNote: mergedVoices,
        isVoiceVerified: Boolean(mergedVoices[currentUser.id] && mergedVoices[otherUser.id]),
        lastMessageAt: latest ? latest.createdAt : m.lastMessageAt,
        lastMessageSenderId: latest ? latest.senderId : m.lastMessageSenderId,
        lastMessageText: latest
          ? latest.isVoiceNote
            ? '🎙️ Voice note'
            : latest.imageUrl
              ? latest.text ? `📷 ${latest.text}` : '📷 Photo'
              : latest.text || m.lastMessageText
          : m.lastMessageText
      };
    });
    storage.setMatches(updated);
    const upd = updated.find((m) => m.id === conversation.id);
    if (upd) setCurrentConv(upd);
  };

  const loadMessages = async () => {
    const local = storage.getMessages().filter(m => m.conversationId === conversation.id);
    try {
      const response = await fetch(
        `/api/match/messages?conversationId=${encodeURIComponent(conversation.id)}`,
        { credentials: 'same-origin', cache: 'no-store' }
      );
      if (response.ok) {
        const data = await response.json().catch(() => ({}));
        const serverMessages: ChatMessage[] = Array.isArray(data?.messages) ? data.messages : [];
        if (typeof data?.latestSeq === 'number') lastSeqRef.current = data.latestSeq;
        const serverIds = new Set(serverMessages.map(m => m.id));
        const localOnlyMine = local.filter(m => !serverIds.has(m.id) && m.senderId === currentUser.id);
        const mergedMessages = [...serverMessages, ...localOnlyMine].sort((a, b) => a.createdAt.localeCompare(b.createdAt));
        setMessages(mergedMessages);
        syncConvCountsFromMessages(mergedMessages);
        void fetch('/api/match/messages', {
          method: 'POST',
          credentials: 'same-origin',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: 'read', conversationId: conversation.id })
        }).catch(() => undefined);
        const updated = storage.getMatches().find(m => m.id === conversation.id);
        if (updated) setCurrentConv(updated);
        return;
      }
    } catch {
      // Fall through to the on-device copy when the server is unreachable.
    }
    setMessages(local);
    syncConvCountsFromMessages(local);
    const updated = storage.getMatches().find(m => m.id === conversation.id);
    if (updated) setCurrentConv(updated);
  };

  // 5-message voice restriction is strictly per-user: once *I* have sent 5
  // text messages, *my* texting pauses until *I* send a voice note. The other
  // person's quota is entirely separate — they keep texting until their own 5.
  const myMessageCount = currentConv.userMessageCounts[currentUser.id] || 0;
  const myHasSentVoice = currentConv.userHasSentVoiceNote[currentUser.id] || false;
  const otherHasSentVoice = currentConv.userHasSentVoiceNote[otherUser.id] || false;
  const isBothVoiceCompleted = myHasSentVoice && otherHasSentVoice;

  const isLockedForMe = myMessageCount >= 5 && !myHasSentVoice;
  const messagesRemaining = Math.max(0, 5 - myMessageCount);

  // File upload handler
  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    void processAndUploadMediaFile(file).then((url) => {
      if (url) {
        setSelectedPhotoUrl(url);
      }
    });
    if (e.target) {
      e.target.value = '';
    }
  };

  const handleSendTextMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (currentUser.registrationTier !== 'full') {
      setInlineError(
        lang === 'fr'
          ? 'Terminez l’inscription complète pour discuter dans les matchs.'
          : 'Complete full registration to chat in Match.'
      );
      return;
    }
    if (isBlocked) {
      setInlineError('Messaging is disabled because this user is blocked.');
      return;
    }
    if (!inputText.trim() && !selectedPhotoUrl) return;

    if (isLockedForMe) {
      setInlineError('Conversation locked: both users must send a voice note before continuing.');
      return;
    }
    setInlineError(null);
    realtime.sendTyping(roomId, currentUser.id, currentUser.displayName, false);

    let imageUrl = selectedPhotoUrl || undefined;
    if (imageUrl?.startsWith('data:')) {
      const uploaded = await uploadDataUrlToServer(imageUrl, undefined, true);
      if (uploaded.startsWith('/api/media/')) imageUrl = uploaded;
    }

    const newMsg: ChatMessage = {
      id: `msg_${Date.now()}_${Math.random().toString(36).substring(2, 8)}`,
      conversationId: currentConv.id,
      senderId: currentUser.id,
      receiverId: otherUser.id,
      text: inputText.trim() || undefined,
      imageUrl,
      isVoiceNote: false,
      replyTo: replyingTo || undefined,
      createdAt: new Date().toISOString(),
      read: false
    };

    // Server-first: the message must exist in D1 so the other person (and
    // this account on other devices) actually receives it.
    let serverError = '';
    try {
      const response = await fetch('/api/match/messages', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: newMsg.id,
          conversationId: currentConv.id,
          withUserId: otherUser.id,
          text: newMsg.text || '',
          imageUrl: newMsg.imageUrl && !newMsg.imageUrl.startsWith('data:') ? newMsg.imageUrl : '',
          isVoiceNote: false,
          replyTo: newMsg.replyTo,
          createdAt: newMsg.createdAt
        })
      });
      if (response.ok) {
        const data = await response.json().catch(() => ({}));
        const saved = (data?.message || newMsg) as ChatMessage;
        storage.setMessages([...storage.getMessages(), saved]);
        setMessages((prev) => [...prev.filter((m) => m.id !== saved.id), saved].sort((a, b) => a.createdAt.localeCompare(b.createdAt)));
        syncConvCountsFromMessages([...messages.filter((m) => m.id !== saved.id), saved].sort((a, b) => a.createdAt.localeCompare(b.createdAt)));
        setInputText('');
        setSelectedPhotoUrl(null);
        setReplyingTo(null);
        void storage.hydrateMatchChat();
        onRefresh();
        return;
      }
      const data = await response.json().catch(() => ({}));
      serverError = data?.error || 'Could not send this message.';
    } catch {
      serverError = '';
    }
    if (serverError) {
      setInlineError(serverError);
      return;
    }

    // Offline fallback: keep the message on this device; the next server
    // hydration migrates it. The legacy push mirror still notifies.
    const allMatches = storage.getMatches();
    const updatedMatches = allMatches.map(m => {
      if (m.id === currentConv.id) {
        const counts = { ...m.userMessageCounts };
        counts[currentUser.id] = (counts[currentUser.id] || 0) + 1;
        return {
          ...m,
          lastMessageAt: newMsg.createdAt,
          lastMessageText: newMsg.imageUrl ? (newMsg.text ? `📷 ${newMsg.text}` : '📷 Photo') : (newMsg.text || ''),
          lastMessageSenderId: currentUser.id,
          userMessageCounts: counts
        };
      }
      return m;
    });
    storage.setMessages([...storage.getMessages(), newMsg]);
    storage.setMatches(updatedMatches);
    setInputText('');
    setSelectedPhotoUrl(null);
    setReplyingTo(null);
    void loadMessages();
    onRefresh();
    storage.addNotification({
      id: `notif_msg_${Date.now()}`,
      userId: otherUser.id,
      title: currentUser.displayName,
      message: newMsg.text || (newMsg.imageUrl ? '📷 Photo' : 'New message'),
      type: 'message',
      relatedId: currentConv.id,
      read: false,
      createdAt: new Date().toISOString()
    });
  };

  const handleSendVoiceNote = async (voiceData: RecordedAudioData) => {
    if (currentUser.registrationTier !== 'full') {
      setInlineError(
        lang === 'fr'
          ? 'Terminez l’inscription complète pour discuter dans les matchs.'
          : 'Complete full registration to chat in Match.'
      );
      return;
    }

    // A voice note is only useful to the other person once it lives on the
    // server — upload the recording first instead of keeping a blob: URL.
    let voiceUrl = '';
    try {
      const blob = voiceData.blob || (voiceData.blobUrl ? await (await fetch(voiceData.blobUrl)).blob() : null);
      if (blob) {
        const uploaded = await processAndUploadMediaFile(
          new File([blob], 'voice-note.webm', { type: blob.type || 'audio/webm' }),
          { publicUpload: true }
        );
        if (uploaded.startsWith('/api/media/')) voiceUrl = uploaded;
      }
    } catch {
      voiceUrl = '';
    }
    if (!voiceUrl) {
      setInlineError('Could not upload this voice note. Please check your connection and try again.');
      return;
    }

    const newMsg: ChatMessage = {
      id: `msg_voice_${Date.now()}_${Math.random().toString(36).substring(2, 8)}`,
      conversationId: currentConv.id,
      senderId: currentUser.id,
      receiverId: otherUser.id,
      voiceUrl,
      voiceDuration: voiceData.duration,
      isVoiceNote: true,
      replyTo: replyingTo || undefined,
      createdAt: new Date().toISOString(),
      read: false
    };

    let serverError = '';
    try {
      const response = await fetch('/api/match/messages', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: newMsg.id,
          conversationId: currentConv.id,
          withUserId: otherUser.id,
          voiceUrl: newMsg.voiceUrl,
          voiceDuration: newMsg.voiceDuration,
          isVoiceNote: true,
          replyTo: newMsg.replyTo,
          createdAt: newMsg.createdAt
        })
      });
      if (response.ok) {
        const data = await response.json().catch(() => ({}));
        const saved = (data?.message || newMsg) as ChatMessage;
        storage.setMessages([...storage.getMessages(), saved]);
        setMessages((prev) => [...prev.filter((m) => m.id !== saved.id), saved].sort((a, b) => a.createdAt.localeCompare(b.createdAt)));
        syncConvCountsFromMessages([...messages.filter((m) => m.id !== saved.id), saved].sort((a, b) => a.createdAt.localeCompare(b.createdAt)));
        setIsRecordingModalOpen(false);
        setReplyingTo(null);
        void storage.hydrateMatchChat();
        onRefresh();
        return;
      }
      const data = await response.json().catch(() => ({}));
      serverError = data?.error || 'Could not send this voice note.';
    } catch {
      serverError = '';
    }
    if (serverError) {
      setInlineError(serverError);
      return;
    }

    // Offline fallback (voice already uploaded): keep locally, notify legacy.
    const allMatches = storage.getMatches();
    const updatedMatches = allMatches.map(m => {
      if (m.id === currentConv.id) {
        const counts = { ...m.userMessageCounts };
        counts[currentUser.id] = (counts[currentUser.id] || 0) + 1;
        const voiceNotes = { ...m.userHasSentVoiceNote, [currentUser.id]: true };
        const bothVerified = voiceNotes[currentUser.id] && voiceNotes[otherUser.id];
        return {
          ...m,
          lastMessageAt: newMsg.createdAt,
          lastMessageText: '🎙️ Voice note',
          lastMessageSenderId: currentUser.id,
          userMessageCounts: counts,
          userHasSentVoiceNote: voiceNotes,
          isVoiceVerified: bothVerified
        };
      }
      return m;
    });
    storage.setMessages([...storage.getMessages(), newMsg]);
    storage.setMatches(updatedMatches);
    setIsRecordingModalOpen(false);
    setReplyingTo(null);
    void loadMessages();
    onRefresh();
    storage.addNotification({
      id: `notif_${Date.now()}`,
      userId: otherUser.id,
      title: `Voice Note from ${currentUser.displayName}`,
      message: 'Listen to the voice note in your match chat.',
      type: 'message',
      relatedId: currentConv.id,
      read: false,
      createdAt: new Date().toISOString()
    });
  };

  // WhatsApp-style voice recording: hold the mic button to record, release
  // to send, slide left to cancel, slide up (or wait) to lock hands-free.
  const startWhatsAppRecording = async () => {
    if (waRecording || waStartingRef.current || isBlocked) return;
    if (currentUser.registrationTier !== 'full') {
      setInlineError(lang === 'fr' ? 'Terminez l’inscription complète pour discuter dans les matchs.' : 'Complete full registration to chat in Match.');
      return;
    }
    setInlineError(null);
    waStartingRef.current = true;
    waAbortRef.current = false;
    const svc = new AudioRecordingService();
    waRecorderRef.current = svc;
    const startedAt = Date.now();
    const started = await svc.startRecording().catch(() => false);
    waStartingRef.current = false;
    if (!started) {
      waRecorderRef.current = null;
      setInlineError(lang === 'fr' ? 'Microphone indisponible. Autorisez l’accès au microphone.' : 'Microphone unavailable. Please allow microphone access.');
      return;
    }
    if (waAbortRef.current) {
      svc.cancelRecording();
      waRecorderRef.current = null;
      return;
    }
    setWaRecording({ elapsed: 0, locked: false, cancelled: false });
    waTimerRef.current = window.setInterval(() => {
      setWaRecording((prev) => (prev ? { ...prev, elapsed: (Date.now() - startedAt) / 1000 } : prev));
    }, 100);
  };

  const finishWhatsAppRecording = async (send: boolean) => {
    if (waTimerRef.current) {
      clearInterval(waTimerRef.current);
      waTimerRef.current = null;
    }
    const svc = waRecorderRef.current;
    waRecorderRef.current = null;
    setWaRecording(null);
    if (!svc) return;
    if (!send) {
      svc.cancelRecording();
      return;
    }
    try {
      const data = await svc.stopRecording();
      if (data.duration < 1) {
        setInlineError(lang === 'fr' ? 'Note vocale trop courte — maintenez plus longtemps.' : 'Voice note too short — hold the mic longer.');
        return;
      }
      void handleSendVoiceNote(data);
    } catch {
      setInlineError(lang === 'fr' ? 'Échec de l’enregistrement vocal.' : 'Voice recording failed.');
    }
  };

  const handleWaPointerMove = (e: React.PointerEvent) => {
    if (!waRecording || waRecording.locked) return;
    const dx = e.clientX - waStartRef.current.x;
    const dy = e.clientY - waStartRef.current.y;
    if (dy < -60) {
      setWaRecording((prev) => (prev ? { ...prev, locked: true, cancelled: false } : prev));
      return;
    }
    setWaRecording((prev) => (prev ? { ...prev, cancelled: dx < -70 } : prev));
  };

  useEffect(() => {
    return () => {
      if (waTimerRef.current) clearInterval(waTimerRef.current);
      waRecorderRef.current?.cancelRecording();
      waRecorderRef.current = null;
    };
  }, []);

  const SAMPLE_PHOTO_PRESETS = [
    { title: 'Sunset Vibes', url: 'https://images.unsplash.com/photo-1507525428034-b723cf961d3e?w=800&auto=format&fit=crop&q=80' },
    { title: 'Coffee Chill', url: 'https://images.unsplash.com/photo-1501339847302-ac426a4a7cbb?w=800&auto=format&fit=crop&q=80' },
    { title: 'Music Mood', url: 'https://images.unsplash.com/photo-1511671782779-c97d3d27a1d4?w=800&auto=format&fit=crop&q=80' },
    { title: 'Nature Hangout', url: 'https://images.unsplash.com/photo-1470071459604-3b5ec3a7fe05?w=800&auto=format&fit=crop&q=80' },
  ];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-black/75 backdrop-blur-md">
      <div 
        id="chat-modal-container"
        className="bg-white border border-[#EFE3DB] rounded-3xl w-full max-w-lg h-[90vh] flex flex-col shadow-2xl overflow-hidden"
      >
        {/* Hidden Native File Input */}
        <input 
          type="file" 
          ref={fileInputRef} 
          accept="image/*" 
          className="hidden" 
          onChange={handleFileChange} 
        />

        {/* CHAT HEADER */}
        <div className="p-3.5 sm:p-4 border-b border-[#EFE3DB] bg-gradient-to-r from-white to-[#FFF7F3] flex items-center justify-between gap-2 shrink-0">
          <div 
            onClick={() => onOpenProfile && onOpenProfile(otherUser)}
            className="flex items-center gap-2.5 min-w-0 cursor-pointer group"
          >
            <div className="relative shrink-0">
              <img 
                src={otherUser.profilePicture} 
                alt={otherUser.displayName} 
                className="w-11 h-11 rounded-full object-cover border-2 border-[#FF4A70] group-hover:opacity-90 transition"
              />
              <span
                title={presence.isOnline ? 'Online now' : presence.statusText}
                className={`absolute bottom-0 right-0 w-3.5 h-3.5 rounded-full border-2 border-white shadow-xs ${presence.isOnline ? 'bg-emerald-500' : 'bg-[#C8B7AD]'}`}
              />
            </div>

            <div className="min-w-0 flex-1">
              <div className="flex items-baseline gap-1.5 flex-wrap">
                <h3 className="text-sm font-bold text-[#2D151E] break-words leading-snug group-hover:text-[#FF4A70] transition">
                  {otherUser.fullName || otherUser.displayName}
                </h3>
                {isBothVoiceCompleted && (
                  <ShieldCheck size={14} className="text-emerald-600 shrink-0" />
                )}
              </div>
              <div className="flex items-center gap-2 text-[11px] flex-wrap mt-0.5">
                <PresenceBadge
                  userId={otherUser.id}
                  roomId={roomId}
                  fallbackLastSeen={otherUser.lastSeenAt}
                  currentUserId={currentUser.id}
                />
                <span className="text-[11px] text-[#8A767E]">
                  {otherUser.age ? `${otherUser.age} • ` : ''}{otherUser.town}
                </span>
                {isBothVoiceCompleted ? (
                  <span className="text-emerald-700 flex items-center gap-0.5 font-medium text-[10px]">
                    <ShieldCheck size={10} /> {lang === 'fr' ? 'Vérifié' : 'Verified'}
                  </span>
                ) : (
                  <span className="text-[#FF4A70] flex items-center gap-0.5 font-medium text-[10px]">
                    <Mic size={10} /> {lang === 'fr' ? 'Note vocale req.' : 'Voice req.'}
                  </span>
                )}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            {onStartCall && !isBlocked && (
              <>
                <button
                  type="button"
                  onClick={() => onStartCall('audio', otherUser, currentConv)}
                  title="Voice Call"
                  className="p-2 rounded-full bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 transition cursor-pointer"
                >
                  <Phone size={14} />
                </button>
                <button
                  type="button"
                  onClick={() => onStartCall('video', otherUser, currentConv)}
                  title="Video Call"
                  className="p-2 rounded-full bg-rose-50 hover:bg-rose-100 text-[#FF4A70] border border-rose-200 transition cursor-pointer"
                >
                  <Video size={14} />
                </button>
              </>
            )}

            <button
              type="button"
              onClick={() => onGiftSpark(otherUser)}
              title="Send Money Gift"
              className="w-9 h-9 rounded-full bg-[#FAF4F0] text-[#FF4A70] border border-[#E5D7CE] hover:bg-[#F2E7DF] flex items-center justify-center transition cursor-pointer shrink-0"
            >
              <Gift size={14} />
            </button>

            <button
              type="button"
              onClick={() => setShowSafetyDrawer(true)}
              title="Block or Report User"
              className="w-9 h-9 rounded-full text-[#8A767E] hover:text-rose-600 hover:bg-rose-50 border border-[#E5D7CE] flex items-center justify-center transition cursor-pointer shrink-0"
            >
              <Ban size={14} />
            </button>

            <button
              type="button"
              onClick={() => onReportVoiceIdentity(currentConv, otherUser)}
              title="Report Voice Identity"
              className="w-9 h-9 rounded-full text-[#8A767E] hover:text-[#2D151E] hover:bg-[#FAF4F0] border border-[#E5D7CE] hidden sm:flex items-center justify-center transition cursor-pointer shrink-0"
            >
              <Flag size={14} />
            </button>

            <button
              type="button"
              onClick={onClose}
              className="w-8 h-8 rounded-full text-[#8A767E] hover:text-[#2D151E] hover:bg-[#FAF4F0] flex items-center justify-center transition cursor-pointer"
            >
              <X size={18} />
            </button>
          </div>
        </div>

        {inlineError && (
          <div className="fixed top-16 left-1/2 -translate-x-1/2 z-[120] w-[92%] max-w-md shadow-xl rounded-2xl px-4 py-2 bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold flex items-center justify-between">
            <span>{inlineError}</span>
            <button type="button" onClick={() => setInlineError(null)} className="text-rose-600 cursor-pointer">
              <X size={14} />
            </button>
          </div>
        )}

        {/* 5-MESSAGE WARNING & VOICE REQUIREMENT BANNER (per-user) */}
        {!myHasSentVoice && (
          <div className={`px-3 py-2.5 text-xs border-b flex flex-wrap items-center justify-between gap-2 shrink-0 ${
            isLockedForMe 
              ? 'bg-rose-50 border-rose-200 text-rose-700' 
              : messagesRemaining <= 3
              ? 'bg-amber-50 border-amber-200 text-amber-800'
              : 'bg-[#FAF4F0] border-[#EFE3DB] text-[#2D151E]'
          }`}>
            <div className="flex items-start gap-2 min-w-0 flex-1">
              {isLockedForMe ? (
                <Lock size={14} className="text-rose-500 shrink-0 mt-0.5" />
              ) : (
                <AlertTriangle size={14} className="text-amber-500 shrink-0 mt-0.5" />
              )}
              <span className="leading-snug break-words">
                {isLockedForMe ? (
                  <strong>{lang === 'fr' ? 'Discussion verrouillée :' : 'Conversation Locked:'}</strong>
                ) : (
                  <strong>{lang === 'fr' ? 'Règle Note Vocale :' : 'Voice Note Rule:'}</strong>
                )}{' '}
                {isLockedForMe 
                  ? lang === 'fr'
                    ? 'Envoyez une note vocale pour continuer à écrire. (L’autre utilisateur n’est pas bloqué.)'
                    : 'Send a voice note to continue texting. (The other person is not blocked.)'
                  : lang === 'fr'
                  ? `${messagesRemaining} message${messagesRemaining === 1 ? '' : 's'} restant${messagesRemaining === 1 ? '' : 's'} avant la vérification vocale.`
                  : `${messagesRemaining} message${messagesRemaining === 1 ? '' : 's'} left before voice check.`
                }
              </span>
            </div>

            {!myHasSentVoice && (
              <button
                type="button"
                onClick={() => setIsRecordingModalOpen(true)}
                className="px-3 py-1 rounded-full bg-gradient-to-r from-[#F73B66] via-[#FF5864] to-[#FF874F] hover:opacity-95 text-white font-bold text-[11px] shrink-0 transition cursor-pointer shadow-xs"
              >
                {lang === 'fr' ? 'Envoyer Note Vocale' : 'Send Voice Note'}
              </button>
            )}
          </div>
        )}

        {/* MESSAGES & PERMANENTLY OPEN USER PROFILE FEED */}
        <div id="chat-messages-scroll" className="flex-1 overflow-y-auto p-4 space-y-4 bg-[#FAF4F0]">
          {/* PERMANENT OPEN USER PROFILE CARD (CANNOT BE CLOSED) */}
          <div 
            id="chat-open-profile-card"
            className="p-4 bg-white border border-[#EFE3DB] rounded-3xl max-w-sm mx-auto shadow-2xs space-y-3"
          >
            {/* User Header */}
            <div className="flex items-center gap-3">
              <img 
                src={otherUser.profilePicture} 
                alt={otherUser.displayName} 
                className="w-14 h-14 rounded-2xl object-cover border-2 border-[#FF4A70] shadow-xs"
              />
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5">
                  <h4 className="text-base font-black text-[#2D151E] truncate">
                    {otherUser.displayName}
                  </h4>
                  <span className="text-xs text-[#8A767E] font-semibold">
                    {otherUser.age ? `${otherUser.age} yrs` : ''}
                  </span>
                  {otherUser.isVerified && (
                    <ShieldCheck size={16} className="text-emerald-600 shrink-0" />
                  )}
                </div>
                <div className="flex items-center gap-1 text-xs text-[#8A767E] mt-0.5">
                  <span className="truncate">{otherUser.town}</span>
                  {otherUser.neighborhood && <span>• {otherUser.neighborhood}</span>}
                </div>
                {otherUser.relationshipIntention && (
                  <span className="inline-block mt-1 text-[10px] font-bold bg-[#FF4A70]/10 text-[#FF4A70] border border-[#FF4A70]/20 px-2 py-0.5 rounded-full">
                    Looking for: {otherUser.relationshipIntention}
                  </span>
                )}
              </div>
            </div>

            {/* Bio */}
            {otherUser.bio && (
              <p className="text-xs text-[#5C454F] leading-relaxed bg-[#FAF4F0] p-2.5 rounded-2xl border border-[#E5D7CE]">
                {otherUser.bio}
              </p>
            )}

            {/* Interests Chips */}
            {otherUser.interests && otherUser.interests.length > 0 && (
              <div className="flex flex-wrap gap-1">
                {otherUser.interests.map(interest => (
                  <span 
                    key={interest}
                    className="text-[10px] font-medium bg-[#FAF4F0] text-[#8A767E] px-2.5 py-0.5 rounded-full border border-[#E5D7CE]"
                  >
                    {interest}
                  </span>
                ))}
              </div>
            )}
          </div>

          {/* Conversation Messages */}
          {messages.map((msg) => {
            const isMe = msg.senderId === currentUser.id;
            const quote: ChatReplyQuote = {
              messageId: msg.id,
              senderName: isMe ? currentUser.displayName : otherUser.displayName,
              textPreview: msg.text || (msg.isVoiceNote ? '🎙️ Voice note' : msg.imageUrl ? '📷 Photo' : 'Message')
            };
            return (
              <SwipeToReplyBubble
                key={msg.id}
                alignRight={isMe}
                onReply={() => setReplyingTo(quote)}
              >
                <div
                  className={`max-w-[85%] sm:max-w-[78%] rounded-2xl p-2.5 text-xs leading-relaxed space-y-1.5 ${
                    isMe
                      ? 'bg-gradient-to-r from-[#F73B66] via-[#FF5864] to-[#FF874F] text-white rounded-tr-xs shadow-xs'
                      : 'bg-white text-[#2D151E] rounded-tl-xs border border-[#EFE3DB] shadow-2xs'
                  }`}
                >
                  <ReplyQuotePreview replyTo={msg.replyTo} onDarkBubble={isMe} />

                  {/* Photo attachment in message */}
                  {msg.imageUrl && (
                    <div
                      className="relative overflow-hidden rounded-xl cursor-pointer group/img max-w-xs"
                      onClick={() => setPreviewLightboxUrl(msg.imageUrl || null)}
                    >
                      <img
                        src={msg.imageUrl}
                        alt="Shared in chat"
                        className="w-full max-h-60 object-cover rounded-xl transition-transform duration-300 group-hover/img:scale-102"
                        loading="lazy"
                      />
                      <div className="absolute inset-0 bg-black/20 opacity-0 group-hover/img:opacity-100 transition-opacity flex items-center justify-center">
                        <span className="p-2 rounded-full bg-black/60 text-white shadow-md">
                          <Maximize2 size={16} />
                        </span>
                      </div>
                    </div>
                  )}

                  {/* Voice Note */}
                  {msg.isVoiceNote && (
                    <div className="min-w-[200px] p-1">
                      <div className="flex items-center gap-1.5 text-[11px] font-semibold mb-1 opacity-90">
                        <Mic size={12} />
                        <span>Voice Note ({msg.voiceDuration || 4}s)</span>
                      </div>
                      <AudioPlayer
                        audioUrl={msg.voiceUrl}
                        duration={msg.voiceDuration || 4}
                        userName={isMe ? 'You' : otherUser.displayName}
                        seed={msg.id}
                        compact={false}
                      />
                    </div>
                  )}

                  {/* Text */}
                  {msg.text && (
                    <p className={`px-1 ${msg.imageUrl ? 'pt-1 font-medium' : ''}`}>
                      {msg.text}
                    </p>
                  )}
                </div>

                <div className="flex items-center gap-1.5 text-[10px] text-[#8A767E] mt-1 px-1">
                  <span>
                    {new Date(msg.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                  </span>
                  <button
                    type="button"
                    onClick={() => setReplyingTo(quote)}
                    title="Reply to message"
                    className="text-[#8A767E] hover:text-[#FF4A70] inline-flex items-center gap-0.5 cursor-pointer"
                  >
                    <Reply size={11} />
                  </button>
                  {isMe && (
                    <>
                      <span>
                        {msg.read ? <CheckCheck size={11} className="text-[#FF4A70]" /> : <Check size={11} />}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          void (async () => {
                            try {
                              const response = await fetch('/api/match/messages', {
                                method: 'POST',
                                credentials: 'same-origin',
                                headers: { 'Content-Type': 'application/json' },
                                body: JSON.stringify({ action: 'delete', conversationId: currentConv.id, messageId: msg.id })
                              });
                              if (!response.ok && response.status !== 404) {
                                setInlineError('Could not delete this message on the server.');
                                return;
                              }
                            } catch {
                              // Offline: delete locally; server copy (if any) is retried next sync.
                            }
                            if (storage.deleteChatMessage(msg.id, currentUser.id)) {
                              void loadMessages();
                              onRefresh();
                              void storage.hydrateMatchChat();
                            }
                          })();
                        }}
                        title="Delete message"
                        className="text-[#8A767E] hover:text-rose-600 transition cursor-pointer ml-0.5"
                      >
                        <Trash2 size={11} />
                      </button>
                    </>
                  )}
                </div>
              </SwipeToReplyBubble>
            );
          })}
          <div ref={messagesEndRef} />
        </div>

        {/* SELECTED PHOTO PREVIEW STRIP (BEFORE SENDING) */}
        {selectedPhotoUrl && (
          <div className="px-3.5 py-2 bg-[#FAF4F0] border-t border-[#EFE3DB] flex items-center justify-between gap-3 animate-in fade-in duration-200">
            <div className="flex items-center gap-3 min-w-0">
              <div className="relative w-12 h-12 rounded-xl overflow-hidden border border-[#FF4A70] shrink-0">
                <img 
                  src={selectedPhotoUrl} 
                  alt="Selected upload" 
                  className="w-full h-full object-cover" 
                />
              </div>
              <div className="min-w-0">
                <p className="text-xs font-semibold text-[#2D151E]">Photo ready to send</p>
                <p className="text-[10px] text-[#8A767E] truncate">Add an optional message below</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setSelectedPhotoUrl(null)}
              className="p-1.5 rounded-full bg-white hover:bg-[#F2E7DF] text-[#8A767E] hover:text-[#2D151E] border border-[#E5D7CE] transition cursor-pointer"
              title="Remove photo"
            >
              <X size={14} />
            </button>
          </div>
        )}

        <ReplyComposerBanner replyingTo={replyingTo} onCancel={() => setReplyingTo(null)} />

        {/* INPUT STRIP */}
        <div className="p-3 bg-white border-t border-[#EFE3DB] shrink-0">
          {isBlocked ? (
            <div className="p-3 bg-rose-50 border border-rose-200 rounded-2xl text-center text-xs font-semibold text-rose-700">
              This user is blocked from texting in Match.
            </div>
          ) : isLockedForMe ? (
            <div className="p-3 bg-rose-50 border border-rose-200 rounded-2xl text-center space-y-2">
              <p className="text-xs font-semibold text-rose-700">
                {lang === 'fr' ? 'Vous avez envoyé 5 messages. Envoyez une note vocale pour continuer à écrire.' : 'You have sent 5 messages. Send a voice note to continue texting.'}
              </p>
              <button
                type="button"
                onClick={() => setIsRecordingModalOpen(true)}
                className="py-2.5 px-5 rounded-full bg-gradient-to-r from-[#F73B66] via-[#FF5864] to-[#FF874F] hover:opacity-95 text-white text-xs font-bold flex items-center justify-center gap-1.5 mx-auto shadow-md shadow-rose-500/25 transition cursor-pointer"
              >
                <Mic size={14} />
                <span>Record & Send Voice Note</span>
              </button>
            </div>
          ) : (
            <form onSubmit={handleSendTextMessage} className="flex items-center gap-1.5 sm:gap-2">
              {/* Photo upload button */}
              <button
                type="button"
                onClick={() => {
                  if (fileInputRef.current) {
                    fileInputRef.current.click();
                  }
                }}
                title="Attach photo from device"
                className={`w-10 h-10 rounded-full flex items-center justify-center shrink-0 transition border cursor-pointer ${
                  selectedPhotoUrl 
                    ? 'bg-[#FF4A70] text-white border-[#FF4A70]' 
                    : 'bg-[#FAF4F0] hover:bg-[#F2E7DF] text-[#2D151E] border-[#E5D7CE]'
                }`}
              >
                <ImageIcon size={18} />
              </button>

              {/* Sample Photo Pick Modal Trigger */}
              <button
                type="button"
                onClick={() => setShowPhotoPickerModal(true)}
                title="Photo ideas & camera"
                className="w-10 h-10 rounded-full bg-[#FAF4F0] hover:bg-[#F2E7DF] text-[#2D151E] border border-[#E5D7CE] hidden sm:flex items-center justify-center shrink-0 transition cursor-pointer"
              >
                <Camera size={17} />
              </button>

              {/* Voice note button — hold to record, release to send (WhatsApp-style) */}
              <button
                type="button"
                title={lang === 'fr' ? 'Maintenir pour enregistrer une note vocale' : 'Hold to record a voice note'}
                className={`w-10 h-10 rounded-full flex items-center justify-center shrink-0 transition border touch-none select-none ${
                  waRecording
                    ? 'bg-[#FF4A70] text-white border-[#FF4A70] scale-110 shadow-lg'
                    : 'bg-[#FAF4F0] hover:bg-[#F2E7DF] text-[#FF4A70] border-[#E5D7CE] cursor-pointer'
                }`}
                onPointerDown={(e) => {
                  e.preventDefault();
                  waStartRef.current = { x: e.clientX, y: e.clientY };
                  try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* noop */ }
                  void startWhatsAppRecording();
                }}
                onPointerMove={handleWaPointerMove}
                onPointerUp={() => {
                  if (waRecording && !waRecording.locked) {
                    void finishWhatsAppRecording(!waRecording.cancelled);
                  } else if (waStartingRef.current) {
                    waAbortRef.current = true;
                  }
                }}
                onPointerCancel={() => {
                  if (waRecording && !waRecording.locked) void finishWhatsAppRecording(false);
                }}
                onContextMenu={(e) => e.preventDefault()}
              >
                <Mic size={18} />
              </button>

              {/* Recording bar (replaces the input while recording) */}
              {waRecording ? (
                waRecording.locked ? (
                  <div className="flex-1 flex items-center gap-2 bg-[#FFF0F2] border border-[#FF4A70]/40 rounded-full py-1.5 px-3">
                    <button type="button" aria-label={lang === 'fr' ? 'Annuler l’enregistrement' : 'Delete recording'} onClick={() => void finishWhatsAppRecording(false)} className="text-rose-600 cursor-pointer shrink-0">
                      <Trash2 size={17} />
                    </button>
                    <span className="w-2.5 h-2.5 rounded-full bg-[#FF4A70] animate-pulse shrink-0" />
                    <span className="text-xs font-bold text-[#FF4A70] tabular-nums">{formatAudioDuration(waRecording.elapsed)}</span>
                    <span className="flex-1 text-[11px] text-[#8A767E] truncate">{lang === 'fr' ? 'Enregistrement…' : 'Recording…'}</span>
                    <button type="button" aria-label={lang === 'fr' ? 'Envoyer la note vocale' : 'Send voice note'} onClick={() => void finishWhatsAppRecording(true)} className="w-9 h-9 rounded-full bg-gradient-to-r from-[#F73B66] via-[#FF5864] to-[#FF874F] text-white flex items-center justify-center shrink-0 cursor-pointer shadow-md">
                      <Send size={15} />
                    </button>
                  </div>
                ) : (
                  <div className="flex-1 flex items-center gap-2 bg-[#FFF0F2] border border-[#FF4A70]/40 rounded-full py-2.5 px-4">
                    <span className="w-2.5 h-2.5 rounded-full bg-[#FF4A70] animate-pulse shrink-0" />
                    <span className="text-xs font-bold text-[#FF4A70] tabular-nums">{formatAudioDuration(waRecording.elapsed)}</span>
                    <span className={`flex-1 text-[11px] font-semibold truncate ${waRecording.cancelled ? 'text-rose-600' : 'text-[#8A767E]'}`}>
                      {waRecording.cancelled
                        ? lang === 'fr' ? 'Relâchez pour annuler' : 'Release to cancel'
                        : lang === 'fr' ? 'Glissez vers le haut pour verrouiller • vers la gauche pour annuler' : 'Slide up to lock • left to cancel'}
                    </span>
                    {waRecording.elapsed > 1.5 && <Lock size={13} className="text-[#FF4A70] shrink-0" />}
                  </div>
                )
              ) : (
                <>
              {/* Text input */}
              <input
                type="text"
                value={inputText}
                onChange={(e) => {
                  const val = e.target.value;
                  setInputText(val);
                  realtime.sendTyping(roomId, currentUser.id, currentUser.displayName, val.trim().length > 0);
                }}
                placeholder={
                  selectedPhotoUrl
                    ? lang === 'fr'
                      ? 'Ajoutez une légende à votre photo...'
                      : 'Add a caption for your photo...'
                    : lang === 'fr'
                    ? 'Écrire un message...'
                    : 'Type a message...'
                }
                className="flex-1 bg-[#FAF4F0] border border-[#E5D7CE] rounded-full py-2.5 px-4 text-xs text-[#2D151E] placeholder-[#8A767E] focus:outline-none focus:border-[#FF4A70]"
              />

              {/* Submit / Send button */}
              <button
                type="submit"
                disabled={!inputText.trim() && !selectedPhotoUrl}
                className="w-10 h-10 rounded-full bg-gradient-to-r from-[#F73B66] via-[#FF5864] to-[#FF874F] hover:opacity-95 disabled:opacity-40 text-white flex items-center justify-center shrink-0 transition shadow-md shadow-rose-500/20 cursor-pointer"
              >
                <Send size={16} />
              </button>
                </>
              )}
            </form>
          )}
        </div>

        {/* PHOTO PICKER / PRESET MODAL */}
        {showPhotoPickerModal && (
          <div className="fixed inset-0 z-60 flex items-center justify-center p-4 bg-black/75 backdrop-blur-md">
            <div className="bg-white border border-[#EFE3DB] rounded-3xl p-5 max-w-sm w-full space-y-4 shadow-2xl animate-in zoom-in-95 duration-150">
              <div className="flex items-center justify-between border-b border-[#EFE3DB] pb-3">
                <h3 className="text-sm font-bold text-[#2D151E] flex items-center gap-2">
                  <Camera size={16} className="text-[#FF4A70]" />
                  <span>{lang === 'fr' ? 'Envoyer une photo' : 'Send a Photo'}</span>
                </h3>
                <button
                  type="button"
                  onClick={() => setShowPhotoPickerModal(false)}
                  className="text-[#8A767E] hover:text-[#2D151E] cursor-pointer"
                >
                  <X size={16} />
                </button>
              </div>

              {/* Upload from device button */}
              <button
                type="button"
                onClick={() => {
                  setShowPhotoPickerModal(false);
                  fileInputRef.current?.click();
                }}
                className="w-full py-3 px-4 rounded-full bg-gradient-to-r from-[#F73B66] via-[#FF5864] to-[#FF874F] hover:opacity-95 text-white font-extrabold text-xs flex items-center justify-center gap-2 shadow-md shadow-rose-500/20 transition cursor-pointer"
              >
                <ImageIcon size={16} />
                <span>{lang === 'fr' ? 'Importer depuis l’appareil / Caméra' : 'Upload From Device / Camera'}</span>
              </button>

              <div className="space-y-2">
                <p className="text-[11px] font-semibold text-[#8A767E] uppercase tracking-wider">
                  {lang === 'fr' ? 'Ou choisissez un exemple :' : 'Or pick a photo prompt:'}
                </p>
                <div className="grid grid-cols-2 gap-2">
                  {SAMPLE_PHOTO_PRESETS.map((preset, idx) => (
                    <div 
                      key={idx}
                      onClick={() => {
                        setSelectedPhotoUrl(preset.url);
                        setShowPhotoPickerModal(false);
                      }}
                      className="group/p relative h-24 rounded-2xl overflow-hidden border border-[#E5D7CE] hover:border-[#FF4A70] cursor-pointer shadow-xs transition"
                    >
                      <img 
                        src={preset.url} 
                        alt={preset.title}
                        className="w-full h-full object-cover group-hover/p:scale-105 transition duration-300" 
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-transparent flex items-end p-2">
                        <span className="text-[10px] font-bold text-white truncate">{preset.title}</span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* FULLSCREEN LIGHTBOX PHOTO VIEWER */}
        {previewLightboxUrl && (
          <div 
            className="fixed inset-0 z-70 flex items-center justify-center p-4 bg-black/90 backdrop-blur-md animate-in fade-in duration-200"
            onClick={() => setPreviewLightboxUrl(null)}
          >
            <div className="relative max-w-xl max-h-[85vh] w-full flex flex-col items-center">
              <button
                type="button"
                onClick={() => setPreviewLightboxUrl(null)}
                className="absolute top-2 right-2 p-2 rounded-full bg-black/70 hover:bg-black/90 text-white border border-white/20 shadow-xl transition cursor-pointer"
                title={lang === 'fr' ? 'Fermer la photo' : 'Close Photo'}
              >
                <X size={20} />
              </button>
              <img 
                src={previewLightboxUrl} 
                alt="Enlarged shared photo" 
                className="max-h-[80vh] w-auto max-w-full rounded-2xl object-contain shadow-2xl border border-white/20"
                onClick={(e) => e.stopPropagation()}
              />
            </div>
          </div>
        )}

        {/* VOICE RECORDER MODAL */}
        {isRecordingModalOpen && (
          <div className="fixed inset-0 z-60 flex items-center justify-center p-4 bg-black/75 backdrop-blur-md">
            <AudioRecorder
              isRegistration={false}
              userName={currentUser.displayName}
              onRecordingComplete={handleSendVoiceNote}
              onCancel={() => setIsRecordingModalOpen(false)}
              title={lang === 'fr' ? 'Enregistrer une Note Vocale' : 'Record Voice Note'}
              description={
                lang === 'fr'
                  ? `Envoyez une note vocale à ${otherUser.displayName} pour débloquer la discussion illimitée.`
                  : `Send a voice note to ${otherUser.displayName} to unlock unlimited chatting.`
              }
            />
          </div>
        )}

        {/* IN-CHAT SAFETY: BLOCK & REPORT CONFIRMATION MODAL */}
        {showSafetyDrawer && (
          <div
            className="fixed inset-0 z-60 flex items-center justify-center p-4 bg-black/75 backdrop-blur-md"
            onClick={() => setShowSafetyDrawer(false)}
          >
            <div
              className="bg-white border border-[#EFE3DB] rounded-3xl p-5 max-w-xs w-full space-y-4 shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-2xl bg-rose-50 text-rose-600 border border-rose-200 flex items-center justify-center shrink-0">
                  <ShieldAlert size={20} />
                </div>
                <div>
                  <h3 className="text-sm font-black text-[#2D151E]">
                    {lang === 'fr' ? 'Sécurité & Modération' : 'Safety & Moderation'}
                  </h3>
                  <p className="text-[11px] text-[#8A767E]">
                    {lang === 'fr'
                      ? `Gérer la connexion avec ${otherUser.displayName}`
                      : `Manage connection with ${otherUser.displayName}`}
                  </p>
                </div>
              </div>

              <p className="text-xs text-[#5C454F] leading-relaxed">
                {lang === 'fr'
                  ? `Le blocage supprime immédiatement cette conversation et empêche ${otherUser.displayName} de vous contacter ou d'apparaître dans votre fil.`
                  : `Blocking immediately removes this chat connection and prevents ${otherUser.displayName} from appearing in your feed or contacting you again.`}
              </p>

              <div className="space-y-2">
                <button
                  type="button"
                  onClick={() => {
                    storage.blockMatchUser(currentUser.id, otherUser.id, currentConv.id);
                    setShowSafetyDrawer(false);
                    onRefresh();
                    onClose();
                  }}
                  className="w-full py-2.5 rounded-full bg-rose-600 hover:bg-rose-700 text-white text-xs font-extrabold cursor-pointer transition"
                >
                  {lang === 'fr' ? `Bloquer ${otherUser.displayName}` : `Block ${otherUser.displayName}`}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    storage.blockMatchUser(currentUser.id, otherUser.id, currentConv.id);
                    setShowSafetyDrawer(false);
                    onRefresh();
                    onClose();
                    onReportVoiceIdentity(currentConv, otherUser);
                  }}
                  className="w-full py-2.5 rounded-full bg-[#FAF4F0] hover:bg-[#F2E7DF] border border-[#E5D7CE] text-[#2D151E] text-xs font-bold cursor-pointer transition"
                >
                  {lang === 'fr' ? 'Bloquer & Signaler' : 'Block & Submit Report'}
                </button>
                <button
                  type="button"
                  onClick={() => setShowSafetyDrawer(false)}
                  className="w-full py-2 text-xs font-semibold text-[#8A767E] hover:text-[#2D151E] cursor-pointer"
                >
                  {lang === 'fr' ? 'Annuler' : 'Cancel'}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

function CheckCircle2({ size = 16, className = '' }: { size?: number; className?: string }) {
  return (
    <svg 
      width={size} 
      height={size} 
      viewBox="0 0 24 24" 
      fill="none" 
      stroke="currentColor" 
      strokeWidth="2" 
      strokeLinecap="round" 
      strokeLinejoin="round" 
      className={className}
    >
      <circle cx="12" cy="12" r="10" />
      <path d="m9 12 2 2 4-4" />
    </svg>
  );
}
