import React, { useState, useEffect, useLayoutEffect, useRef } from 'react';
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
import { AudioPlayer } from './AudioPlayer';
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
  PhoneIncoming,
  PhoneOutgoing,
  PhoneMissed,
  Video,
  ArrowLeft,
  MoreVertical,
  Square,
  Loader2
} from 'lucide-react';

type InlineVoiceState =
  | { phase: 'recording'; startedAt: number; elapsed: number }
  | { phase: 'preview'; data: RecordedAudioData }
  | { phase: 'sending'; data: RecordedAudioData };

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
  const [callLogs, setCallLogs] = useState<ChatMessage[]>([]);
  const [inputText, setInputText] = useState('');
  const [selectedPhotoUrl, setSelectedPhotoUrl] = useState<string | null>(null);
  const [previewLightboxUrl, setPreviewLightboxUrl] = useState<string | null>(null);
  const [voiceState, setVoiceState] = useState<InlineVoiceState | null>(null);
  const [showPhotoPickerModal, setShowPhotoPickerModal] = useState(false);
  const [currentConv, setCurrentConv] = useState<MatchConversation>(conversation);
  const [inlineError, setInlineError] = useState<string | null>(null);
  const [showSafetyDrawer, setShowSafetyDrawer] = useState(false);
  const [replyingTo, setReplyingTo] = useState<ChatReplyQuote | null>(null);
  
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const messagesScrollRef = useRef<HTMLDivElement | null>(null);
  const initialScrollDoneRef = useRef(false);
  const prevMessageCountRef = useRef(0);
  const lastSeqRef = useRef(0);
  const voiceRecorderRef = useRef<AudioRecordingService | null>(null);
  const voiceTimerRef = useRef<number | null>(null);
  const voiceBlobUrlRef = useRef<string | null>(null);

  const roomId = `match_${currentConv.id}`;
  const presence = useUserPresence(otherUser.id, roomId, otherUser.lastSeenAt, currentUser.id);
  // D1-backed typing so "typing…" also works on the deployed app (the WS
  // realtime server is only available in the local/dev Node server).
  const [d1Typing, setD1Typing] = useState(false);
  const d1TypingSentRef = useRef(false);
  const d1TypingClearTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const setD1TypingIn = (conversationId: string, active: boolean) => {
    void fetch('/api/presence', {
      method: 'POST', credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ typingIn: active ? conversationId : '' })
    }).catch(() => undefined);
  };

  useEffect(() => {
    let active = true;
    const poll = () => {
      void fetch(`/api/presence?userId=${encodeURIComponent(otherUser.id)}`, {
        credentials: 'same-origin', cache: 'no-store'
      })
        .then((r) => (r.ok ? r.json() : null))
        .then((data: any) => {
          if (!active) return;
          setD1Typing(Boolean(data?.typingIn && data.typingIn === currentConv.id));
        })
        .catch(() => undefined);
    };
    const timer = setInterval(poll, 1200);
    poll();
    return () => { active = false; clearInterval(timer); };
  }, [otherUser.id, currentConv.id]);

  const isBlocked =
    currentConv.status === 'blocked' || storage.getBlockedIds().includes(otherUser.id);

  useEffect(() => {
    void loadMessages();
    void loadCallHistory();
    // Opening this conversation marks its push notifications as read everywhere
    // — including likes/calls from this same person (one row per peer).
    storage.markConversationNotificationsAsRead(currentUser.id, conversation.id, otherUser.id);
    onRefresh();
    void fetch('/api/push/read', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ conversationId: conversation.id, senderId: otherUser.id })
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
          const readIdSet = new Set<string>(Array.isArray(data?.readIds) ? data.readIds : []);

          // Apply read receipts even when there are no new messages — read_at
          // writes do not advance seq, so this is the only way single ticks
          // become double ticks live on the sender's screen.
          setMessages((prev) => {
            const byId = new Map(prev.map((m) => [m.id, m]));
            for (const msg of incoming) byId.set(msg.id, msg);
            for (const [id, msg] of byId) {
              if (msg.senderId === currentUser.id && readIdSet.has(id) && !msg.read) {
                byId.set(id, { ...msg, read: true });
              }
            }
            return [...byId.values()].sort((a, b) => a.createdAt.localeCompare(b.createdAt));
          });
          const localById = new Map(storage.getMessages().map((m) => [m.id, m]));
          for (const msg of incoming) localById.set(msg.id, msg);
          for (const [id, msg] of localById) {
            if (msg.senderId === currentUser.id && readIdSet.has(id) && !msg.read) {
              localById.set(id, { ...msg, read: true });
            }
          }
          storage.setMessages([...localById.values()], { skipSync: true });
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
          // Seen here = no lingering notification for this conversation.
          storage.markConversationNotificationsAsRead(currentUser.id, conversation.id, otherUser.id);
          void storage.hydrateMatchChat();
          void loadCallHistory();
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
      if (d1TypingSentRef.current) {
        void fetch('/api/presence', {
          method: 'POST', credentials: 'same-origin',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ typingIn: '' })
        }).catch(() => undefined);
      }
      if (d1TypingClearTimerRef.current) clearTimeout(d1TypingClearTimerRef.current);
    };
  }, [roomId, currentUser.id, currentUser.displayName]);

  // Switching conversations re-pins the view to the newest message.
  useEffect(() => {
    initialScrollDoneRef.current = false;
    prevMessageCountRef.current = 0;
  }, [conversation.id]);

  // Open the conversation at the newest message (like WhatsApp), not at the
  // top. Later arrivals only auto-scroll when they are mine or when I am
  // already near the bottom, so reading old messages is never interrupted.
  useLayoutEffect(() => {
    const el = messagesScrollRef.current;
    if (!el) return;
    const timelineCount = messages.length + callLogs.length;
    const previousCount = prevMessageCountRef.current;
    prevMessageCountRef.current = timelineCount;
    if (timelineCount === 0) return;

    if (!initialScrollDoneRef.current) {
      // Pin to the newest message immediately, then keep re-pinning while the
      // layout settles (avatars/media loading can grow scrollHeight after the
      // first paint, which otherwise leaves the view showing older messages
      // and visibly jumping to the bottom a moment later).
      let cancelled = false;
      const pin = () => {
        if (cancelled) return;
        const node = messagesScrollRef.current;
        if (node) node.scrollTop = node.scrollHeight;
      };
      pin();
      const raf1 = requestAnimationFrame(pin);
      const raf2 = requestAnimationFrame(() => requestAnimationFrame(pin));
      const observer = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(pin) : null;
      if (observer) observer.observe(el);
      const timers = [
        window.setTimeout(pin, 120),
        window.setTimeout(pin, 350),
        window.setTimeout(pin, 700),
        window.setTimeout(() => {
          if (cancelled) return;
          pin();
          initialScrollDoneRef.current = true;
          observer?.disconnect();
        }, 900)
      ];
      return () => {
        cancelled = true;
        cancelAnimationFrame(raf1);
        cancelAnimationFrame(raf2);
        timers.forEach(clearTimeout);
        observer?.disconnect();
      };
    }

    if (timelineCount <= previousCount) return;
    const last = messages[messages.length - 1];
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    if (last?.senderId === currentUser.id || distanceFromBottom < 160) {
      el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' });
    }
  }, [messages, callLogs, currentUser.id]);

  useEffect(() => {
    return () => {
      if (voiceTimerRef.current) clearInterval(voiceTimerRef.current);
      voiceRecorderRef.current?.cancelRecording();
      voiceRecorderRef.current = null;
      if (voiceBlobUrlRef.current) {
        URL.revokeObjectURL(voiceBlobUrlRef.current);
        voiceBlobUrlRef.current = null;
      }
    };
  }, []);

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

  const loadCallHistory = async () => {
    try {
      const response = await fetch(
        `/api/calls/history?conversationId=${encodeURIComponent(conversation.id)}`,
        { credentials: 'same-origin', cache: 'no-store' }
      );
      if (!response.ok) return;
      const data = await response.json().catch(() => ({}));
      const calls: any[] = Array.isArray(data?.calls) ? data.calls : [];
      setCallLogs(
        calls.map((call) => ({
          id: `calllog_${call.callId}`,
          conversationId: conversation.id,
          senderId: call.direction === 'outgoing' ? currentUser.id : otherUser.id,
          receiverId: call.direction === 'outgoing' ? otherUser.id : currentUser.id,
          isVoiceNote: false,
          createdAt: call.startedAt,
          read: true,
          isSystemMessage: true,
          isCallLog: true,
          callType: call.callType === 'video' ? 'video' : 'audio',
          callStatus: call.status,
          callDirection: call.direction === 'outgoing' ? 'outgoing' : 'incoming',
          callDurationSeconds: Number(call.durationSeconds || 0)
        }))
      );
    } catch {
      // History stays empty offline; the chat itself still works.
    }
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
        // Persist the server's authoritative `read` flags so the ticks survive
        // a remount or an offline render (hydration alone does not carry them).
        const allById = new Map(storage.getMessages().map((m) => [m.id, m]));
        for (const m of mergedMessages) allById.set(m.id, m);
        storage.setMessages([...allById.values()], { skipSync: true });
        syncConvCountsFromMessages(mergedMessages);
        void fetch('/api/match/messages', {
          method: 'POST',
          credentials: 'same-origin',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: 'read', conversationId: conversation.id })
        }).catch(() => undefined);
        storage.markConversationNotificationsAsRead(currentUser.id, conversation.id, otherUser.id);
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
  const isIncompleteRegistration = currentUser.registrationTier !== 'full';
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

  // Posts a match message with retries. Transient failures (network loss,
  // 5xx, 408, 425, 429) are retried with the SAME message id — the server
  // dedupes by id, so a retry after an ambiguous failure can never double-send.
  // Before reporting any error, checks if the server actually committed the
  // message despite a dropped/timed-out HTTP response.
  const postMessageWithRetry = async (
    payload: Record<string, unknown>
  ): Promise<{ ok: true; data: any } | { ok: false; error: string; definitive: boolean }> => {
    const delays = [0, 900, 2200];
    let lastError = '';
    const messageId = typeof payload.id === 'string' ? payload.id : '';
    const convId = typeof payload.conversationId === 'string' ? payload.conversationId : '';

    const checkIfDeliveredOnServer = async (): Promise<ChatMessage | null> => {
      if (!messageId || !convId) return null;
      try {
        const verifyRes = await fetch(
          `/api/match/messages?conversationId=${encodeURIComponent(convId)}`,
          { credentials: 'same-origin', cache: 'no-store' }
        );
        if (!verifyRes.ok) return null;
        const verifyData = await verifyRes.json().catch(() => ({}));
        const list: ChatMessage[] = Array.isArray(verifyData?.messages) ? verifyData.messages : [];
        return list.find((m) => m.id === messageId) || null;
      } catch {
        return null;
      }
    };

    for (let attempt = 0; attempt < delays.length; attempt += 1) {
      if (delays[attempt] > 0) {
        await new Promise((resolve) => setTimeout(resolve, delays[attempt]));
      }
      try {
        const response = await fetch('/api/match/messages', {
          method: 'POST',
          credentials: 'same-origin',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload)
        });
        if (response.ok) {
          return { ok: true, data: await response.json().catch(() => ({})) };
        }
        const data = await response.json().catch(() => ({}));
        lastError = data?.error || '';
        const isTransient = response.status === 408 || response.status === 425 || response.status === 429 || response.status >= 500;
        if (!isTransient && response.status >= 400 && response.status < 500) {
          // Verify just in case a prior attempt actually landed cleanly.
          const committed = await checkIfDeliveredOnServer();
          if (committed) return { ok: true, data: { message: committed } };
          return { ok: false, error: lastError || 'Could not send this message.', definitive: true };
        }
        // Transient status — check whether the server already saved it before retrying.
        const committed = await checkIfDeliveredOnServer();
        if (committed) return { ok: true, data: { message: committed } };
      } catch {
        lastError = '';
        const committed = await checkIfDeliveredOnServer();
        if (committed) return { ok: true, data: { message: committed } };
      }
    }
    const committedAfter = await checkIfDeliveredOnServer();
    if (committedAfter) return { ok: true, data: { message: committedAfter } };
    return { ok: false, error: lastError, definitive: false };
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
      setInlineError(
        lang === 'fr'
          ? 'Vous avez envoyé 5 messages. Envoyez une note vocale pour continuer à écrire.'
          : 'You have sent 5 messages. Send a voice note to continue texting.'
      );
      return;
    }
    setInlineError(null);
    realtime.sendTyping(roomId, currentUser.id, currentUser.displayName, false);
    d1TypingSentRef.current = false;
    if (d1TypingClearTimerRef.current) clearTimeout(d1TypingClearTimerRef.current);
    setD1TypingIn(currentConv.id, false);

    // Optimistic send: use skipSync so ChatModal owns the single upload+send
    // flow and never races storage.syncChatMessageToServer.
    const draftText = inputText;
    const draftPhoto = selectedPhotoUrl;
    const draftReply = replyingTo;

    const newMsg: ChatMessage = {
      id: `msg_${Date.now()}_${Math.random().toString(36).substring(2, 8)}`,
      conversationId: currentConv.id,
      senderId: currentUser.id,
      receiverId: otherUser.id,
      text: inputText.trim() || undefined,
      imageUrl: selectedPhotoUrl || undefined,
      isVoiceNote: false,
      replyTo: replyingTo || undefined,
      createdAt: new Date().toISOString(),
      read: false
    };
    storage.setMessages(
      [...storage.getMessages().filter((m) => m.id !== newMsg.id), newMsg],
      { skipSync: true }
    );
    setMessages((prev) => [...prev.filter((m) => m.id !== newMsg.id), newMsg].sort((a, b) => a.createdAt.localeCompare(b.createdAt)));
    syncConvCountsFromMessages([...messages.filter((m) => m.id !== newMsg.id), newMsg].sort((a, b) => a.createdAt.localeCompare(b.createdAt)));
    setInputText('');
    setSelectedPhotoUrl(null);
    setReplyingTo(null);

    const rollbackDraft = (errorMsg: string) => {
      storage.setMessages(storage.getMessages().filter((m) => m.id !== newMsg.id), { skipSync: true });
      setMessages((prev) => prev.filter((m) => m.id !== newMsg.id));
      setInputText(draftText);
      setSelectedPhotoUrl(draftPhoto);
      setReplyingTo(draftReply);
      setInlineError(errorMsg);
    };

    let finalImageUrl = newMsg.imageUrl;
    if (finalImageUrl?.startsWith('data:')) {
      let uploaded = '';
      for (let attempt = 0; attempt < 2; attempt += 1) {
        if (attempt > 0) await new Promise((resolve) => setTimeout(resolve, 900));
        const res = await uploadDataUrlToServer(finalImageUrl, undefined, true);
        if (res.startsWith('/api/media/') || res.startsWith('https://')) {
          uploaded = res;
          break;
        }
      }
      if (uploaded) {
        finalImageUrl = uploaded;
        const withServerImage = { ...newMsg, imageUrl: uploaded };
        storage.setMessages(
          [...storage.getMessages().filter((m) => m.id !== newMsg.id), withServerImage],
          { skipSync: true }
        );
        setMessages((prev) => prev.map((m) => (m.id === newMsg.id ? withServerImage : m)));
      } else if (!newMsg.text) {
        // Photo-only message and upload failed: never fire an empty payload
        // (which triggers a 400 error while background sync sends it later).
        if (typeof navigator !== 'undefined' && navigator.onLine === false) {
          storage.queueChatMessageSync({ ...newMsg, imageUrl: finalImageUrl });
          onRefresh();
          return;
        }
        rollbackDraft(
          lang === 'fr'
            ? 'Impossible d’envoyer cette photo. Vérifiez votre connexion et réessayez.'
            : 'Could not upload this photo. Please try again.'
        );
        return;
      }
    }

    // Server-first (with retry & delivery check): ensure D1 receives it cleanly.
    const result = await postMessageWithRetry({
      id: newMsg.id,
      conversationId: currentConv.id,
      withUserId: otherUser.id,
      text: newMsg.text || '',
      imageUrl: finalImageUrl && !finalImageUrl.startsWith('data:') ? finalImageUrl : '',
      isVoiceNote: false,
      replyTo: newMsg.replyTo,
      createdAt: newMsg.createdAt
    });
    if (result.ok) {
      const saved = (result.data?.message || { ...newMsg, imageUrl: finalImageUrl }) as ChatMessage;
      storage.setMessages(
        [...storage.getMessages().filter((m) => m.id !== saved.id && m.id !== newMsg.id), saved],
        { skipSync: true }
      );
      storage.markChatMessageSyncedToServer(newMsg.id);
      storage.markChatMessageSyncedToServer(saved.id);
      setMessages((prev) => [...prev.filter((m) => m.id !== saved.id && m.id !== newMsg.id), saved].sort((a, b) => a.createdAt.localeCompare(b.createdAt)));
      syncConvCountsFromMessages([...messages.filter((m) => m.id !== saved.id && m.id !== newMsg.id), saved].sort((a, b) => a.createdAt.localeCompare(b.createdAt)));
      void storage.hydrateMatchChat();
      onRefresh();
      return;
    }
    if (result.definitive) {
      rollbackDraft(result.error || 'Could not send this message.');
      return;
    }

    // Offline / transient fallback: keep on this device without false error,
    // queue a single clean background sync, and trigger local notification mirror.
    const queuedMsg = { ...newMsg, imageUrl: finalImageUrl };
    storage.setMessages(
      [...storage.getMessages().filter((m) => m.id !== newMsg.id), queuedMsg],
      { skipSync: true }
    );
    storage.queueChatMessageSync(queuedMsg);
    void loadMessages();
    onRefresh();
    storage.addNotification({
      id: `notif_msg_${Date.now()}`,
      userId: otherUser.id,
      title: currentUser.displayName,
      message: newMsg.text || (newMsg.imageUrl ? '📷 Photo' : 'New message'),
      type: 'message',
      relatedId: currentConv.id,
      senderId: currentUser.id,
      groupKey: `peer:${currentUser.id}`,
      read: false,
      createdAt: new Date().toISOString()
    });
  };

  const handleSendVoiceNote = async (voiceData: RecordedAudioData): Promise<boolean> => {
    if (currentUser.registrationTier !== 'full') {
      setInlineError(
        lang === 'fr'
          ? 'Terminez l’inscription complète pour discuter dans les matchs.'
          : 'Complete full registration to chat in Match.'
      );
      return false;
    }

    // Optimistic bubble with skipSync so rolling back an upload error can
    // never race with background storage sync.
    const optimisticMsg: ChatMessage = {
      id: `msg_voice_${Date.now()}_${Math.random().toString(36).substring(2, 8)}`,
      conversationId: currentConv.id,
      senderId: currentUser.id,
      receiverId: otherUser.id,
      voiceUrl: voiceData.blobUrl,
      voiceDuration: voiceData.duration,
      isVoiceNote: true,
      replyTo: replyingTo || undefined,
      createdAt: new Date().toISOString(),
      read: false
    };
    storage.setMessages(
      [...storage.getMessages().filter((m) => m.id !== optimisticMsg.id), optimisticMsg],
      { skipSync: true }
    );
    setMessages((prev) => [...prev.filter((m) => m.id !== optimisticMsg.id), optimisticMsg].sort((a, b) => a.createdAt.localeCompare(b.createdAt)));
    syncConvCountsFromMessages([...messages.filter((m) => m.id !== optimisticMsg.id), optimisticMsg].sort((a, b) => a.createdAt.localeCompare(b.createdAt)));

    const rollbackOptimisticVoice = () => {
      storage.setMessages(
        storage.getMessages().filter((m) => m.id !== optimisticMsg.id),
        { skipSync: true }
      );
      setMessages((prev) => prev.filter((m) => m.id !== optimisticMsg.id));
    };

    // A voice note is only useful to the other person once it lives on the
    // server — upload the recording next instead of keeping a blob: URL.
    let voiceUrl = '';
    try {
      const blob = voiceData.blob || (voiceData.blobUrl ? await (await fetch(voiceData.blobUrl)).blob() : null);
      if (!blob) throw new Error('No recording to send. Please record again.');
      const mime = (blob.type || 'audio/webm').split(';')[0].trim().toLowerCase();
      const extension = mime.includes('mp4') || mime.includes('m4a') || mime.includes('aac')
        ? 'm4a'
        : mime.includes('ogg')
          ? 'ogg'
          : mime.includes('wav')
            ? 'wav'
            : 'webm';
      let uploaded = '';
      let lastUploadError: unknown = null;
      for (let attempt = 0; attempt < 2; attempt += 1) {
        if (attempt > 0) await new Promise((resolve) => setTimeout(resolve, 1000));
        try {
          uploaded = await processAndUploadMediaFile(
            new File([blob], `voice-note.${extension}`, { type: mime }),
            { publicUpload: true, strict: true }
          );
          if (uploaded.startsWith('/api/media/') || uploaded.startsWith('https://')) break;
          lastUploadError = new Error('Voice note upload did not return a media URL.');
          uploaded = '';
        } catch (err) {
          lastUploadError = err;
          uploaded = '';
        }
      }
      if (!uploaded) throw lastUploadError instanceof Error ? lastUploadError : new Error('Voice note upload did not return a media URL.');
      voiceUrl = uploaded;
    } catch (err) {
      rollbackOptimisticVoice();
      setInlineError(
        err instanceof Error && err.message
          ? err.message
          : lang === 'fr'
            ? 'Impossible d’envoyer cette note vocale. Vérifiez votre connexion et réessayez.'
            : 'Could not upload this voice note. Please check your connection and try again.'
      );
      return false;
    }

    const newMsg: ChatMessage = { ...optimisticMsg, voiceUrl };

    const voiceResult = await postMessageWithRetry({
      id: newMsg.id,
      conversationId: currentConv.id,
      withUserId: otherUser.id,
      voiceUrl: newMsg.voiceUrl,
      voiceDuration: newMsg.voiceDuration,
      isVoiceNote: true,
      replyTo: newMsg.replyTo,
      createdAt: newMsg.createdAt
    });
    if (voiceResult.ok) {
      const saved = (voiceResult.data?.message || newMsg) as ChatMessage;
      storage.setMessages(
        [...storage.getMessages().filter((m) => m.id !== saved.id && m.id !== newMsg.id), saved],
        { skipSync: true }
      );
      storage.markChatMessageSyncedToServer(newMsg.id);
      storage.markChatMessageSyncedToServer(saved.id);
      setMessages((prev) => [...prev.filter((m) => m.id !== saved.id && m.id !== newMsg.id), saved].sort((a, b) => a.createdAt.localeCompare(b.createdAt)));
      syncConvCountsFromMessages([...messages.filter((m) => m.id !== saved.id && m.id !== newMsg.id), saved].sort((a, b) => a.createdAt.localeCompare(b.createdAt)));
      setReplyingTo(null);
      void storage.hydrateMatchChat();
      onRefresh();
      return true;
    }
    if (voiceResult.definitive) {
      rollbackOptimisticVoice();
      setInlineError(voiceResult.error || 'Could not send this voice note.');
      return false;
    }

    // Offline fallback (voice already uploaded): queue clean sync once online.
    storage.setMessages(
      [...storage.getMessages().filter((m) => m.id !== newMsg.id), newMsg],
      { skipSync: true }
    );
    storage.queueChatMessageSync(newMsg);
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
      senderId: currentUser.id,
      groupKey: `peer:${currentUser.id}`,
      read: false,
      createdAt: new Date().toISOString()
    });
    return true;
  };

  // Inline WhatsApp-style voice recorder: it lives in the composer (no popup),
  // tap the mic to record, tap the square to stop, preview, then send.
  const stopInlineRecording = async () => {
    if (voiceTimerRef.current) {
      clearInterval(voiceTimerRef.current);
      voiceTimerRef.current = null;
    }
    const svc = voiceRecorderRef.current;
    voiceRecorderRef.current = null;
    if (!svc) {
      setVoiceState(null);
      return;
    }
    try {
      const data = await svc.stopRecording();
      if (data.duration < 1) {
        URL.revokeObjectURL(data.blobUrl);
        setVoiceState(null);
        setInlineError(
          lang === 'fr'
            ? 'Note vocale trop courte. Appuyez sur le micro, parlez puis appuyez sur ■.'
            : 'Voice note too short. Tap the mic, speak, then tap ■.'
        );
        return;
      }
      voiceBlobUrlRef.current = data.blobUrl;
      setVoiceState({ phase: 'preview', data });
    } catch {
      setVoiceState(null);
      setInlineError(
        lang === 'fr'
          ? 'Échec de l’enregistrement. Réessayez.'
          : 'Recording failed. Please try again.'
      );
    }
  };

  const beginInlineRecording = async () => {
    if (voiceState || isBlocked) return;
    if (currentUser.registrationTier !== 'full') {
      setInlineError(
        lang === 'fr'
          ? 'Terminez l’inscription complète pour discuter dans les matchs.'
          : 'Complete full registration to chat in Match.'
      );
      return;
    }
    setInlineError(null);
    if (voiceBlobUrlRef.current) {
      URL.revokeObjectURL(voiceBlobUrlRef.current);
      voiceBlobUrlRef.current = null;
    }
    const svc = new AudioRecordingService();
    voiceRecorderRef.current = svc;
    const started = await svc.startRecording().catch(() => false);
    if (!started) {
      voiceRecorderRef.current = null;
      setInlineError(
        lang === 'fr'
          ? 'Microphone indisponible. Autorisez l’accès au microphone puis réessayez.'
          : 'Microphone unavailable. Allow microphone access and try again.'
      );
      return;
    }
    const startedAt = Date.now();
    setVoiceState({ phase: 'recording', startedAt, elapsed: 0 });
    voiceTimerRef.current = window.setInterval(() => {
      const elapsed = (Date.now() - startedAt) / 1000;
      setVoiceState((prev) => (prev && prev.phase === 'recording' ? { ...prev, elapsed } : prev));
      // Cap recordings at 5 minutes, like a chat voice note.
      if (elapsed >= 300) void stopInlineRecording();
    }, 200);
  };

  const cancelInlineVoice = () => {
    if (voiceTimerRef.current) {
      clearInterval(voiceTimerRef.current);
      voiceTimerRef.current = null;
    }
    voiceRecorderRef.current?.cancelRecording();
    voiceRecorderRef.current = null;
    if (voiceBlobUrlRef.current) {
      URL.revokeObjectURL(voiceBlobUrlRef.current);
      voiceBlobUrlRef.current = null;
    }
    setVoiceState(null);
  };

  const sendInlineVoice = async () => {
    if (!voiceState || voiceState.phase !== 'preview') return;
    const data = voiceState.data;
    // Clear the preview instantly — the optimistic bubble (appended inside
    // handleSendVoiceNote) is the feedback now. On failure it comes back.
    setVoiceState(null);
    const sent = await handleSendVoiceNote(data);
    if (sent) {
      URL.revokeObjectURL(data.blobUrl);
      voiceBlobUrlRef.current = null;
    } else {
      setVoiceState({ phase: 'preview', data });
    }
  };

  const SAMPLE_PHOTO_PRESETS = [
    { title: 'Sunset Vibes', url: 'https://images.unsplash.com/photo-1507525428034-b723cf961d3e?w=800&auto=format&fit=crop&q=80' },
    { title: 'Coffee Chill', url: 'https://images.unsplash.com/photo-1501339847302-ac426a4a7cbb?w=800&auto=format&fit=crop&q=80' },
    { title: 'Music Mood', url: 'https://images.unsplash.com/photo-1511671782779-c97d3d27a1d4?w=800&auto=format&fit=crop&q=80' },
    { title: 'Nature Hangout', url: 'https://images.unsplash.com/photo-1470071459604-3b5ec3a7fe05?w=800&auto=format&fit=crop&q=80' },
  ];

  return (
    /* Full-page chat (not a popup card). Height tracks the visual viewport
       (--app-vh) so the page shrinks above the on-screen keyboard and the
       composer stays visible while typing. */
    <div
      className="fixed top-0 left-0 right-0 z-50 bg-white"
      style={{ height: 'var(--app-vh, 100dvh)' }}
    >
      <div
        id="chat-modal-container"
        className="bg-white w-full max-w-3xl mx-auto h-full flex flex-col overflow-hidden"
      >
        {/* Hidden Native File Input */}
        <input 
          type="file" 
          ref={fileInputRef} 
          accept="image/*" 
          className="hidden" 
          onChange={handleFileChange} 
        />

        {/* CHAT HEADER — clean WhatsApp-style bar */}
        <div className="flex items-center gap-0.5 sm:gap-1 px-1.5 sm:px-2.5 py-2 border-b border-[#EFE3DB] bg-white shrink-0">
          <button
            type="button"
            onClick={onClose}
            aria-label={lang === 'fr' ? 'Retour' : 'Back'}
            className="p-2 rounded-full text-[#2D151E] hover:bg-[#F5EFEA] active:scale-95 transition cursor-pointer shrink-0"
          >
            <ArrowLeft size={20} />
          </button>

          <button
            type="button"
            onClick={() => onOpenProfile && onOpenProfile(otherUser)}
            className="flex items-center gap-2.5 min-w-0 flex-1 text-left cursor-pointer group"
          >
            <span className="relative shrink-0">
              <img
                src={otherUser.profilePicture}
                alt={otherUser.displayName}
                className="w-10 h-10 rounded-full object-cover"
              />
              <span
                title={presence.isOnline ? 'Online now' : presence.statusText}
                className={`absolute bottom-0 right-0 w-3 h-3 rounded-full border-2 border-white shadow-xs ${presence.isOnline ? 'bg-emerald-500' : 'bg-[#C8B7AD]'}`}
              />
            </span>

            <span className="min-w-0 flex-1">
              <span className="flex items-center gap-1.5 min-w-0">
                <span className="text-[15px] font-bold text-[#1F1217] truncate leading-snug group-hover:text-[#FF4A70] transition">
                  {otherUser.fullName || otherUser.displayName}
                </span>
                {isBothVoiceCompleted && <ShieldCheck size={13} className="text-emerald-600 shrink-0" />}
              </span>
              <span
                className={`block text-[11px] truncate mt-0.5 ${
                  presence.isTyping || d1Typing
                    ? 'text-emerald-600 font-semibold'
                    : presence.isOnline
                    ? 'text-emerald-600'
                    : 'text-[#8A767E]'
                }`}
              >
                {presence.isTyping || d1Typing
                  ? (lang === 'fr' ? 'écrit...' : 'typing...')
                  : presence.statusText}
              </span>
            </span>
          </button>

          <div className="flex items-center gap-0.5 shrink-0">
            {onStartCall && !isBlocked && (
              <>
                <button
                  type="button"
                  onClick={() => onStartCall('audio', otherUser, currentConv)}
                  title={lang === 'fr' ? 'Appel vocal' : 'Voice call'}
                  className="p-2 rounded-full text-[#2D151E] hover:bg-[#F5EFEA] transition cursor-pointer"
                >
                  <Phone size={18} />
                </button>
                <button
                  type="button"
                  onClick={() => onStartCall('video', otherUser, currentConv)}
                  title={lang === 'fr' ? 'Appel vidéo' : 'Video call'}
                  className="p-2 rounded-full text-[#2D151E] hover:bg-[#F5EFEA] transition cursor-pointer"
                >
                  <Video size={18} />
                </button>
              </>
            )}

            <button
              type="button"
              onClick={() => setShowSafetyDrawer(true)}
              title={lang === 'fr' ? 'Options de discussion' : 'Chat options'}
              className="p-2 rounded-full text-[#2D151E] hover:bg-[#F5EFEA] transition cursor-pointer"
            >
              <MoreVertical size={19} />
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

        {/* 5-MESSAGE WARNING & VOICE REQUIREMENT BANNER (per-user, full accounts only) */}
        {!myHasSentVoice && !isIncompleteRegistration && (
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
                onClick={() => void beginInlineRecording()}
                className="px-3 py-1 rounded-full bg-gradient-to-r from-[#F73B66] via-[#FF5864] to-[#FF874F] hover:opacity-95 text-white font-bold text-[11px] shrink-0 transition cursor-pointer shadow-xs"
              >
                {lang === 'fr' ? 'Envoyer Note Vocale' : 'Send Voice Note'}
              </button>
            )}
          </div>
        )}

        {/* MESSAGES & PERMANENTLY OPEN USER PROFILE FEED */}
        <div id="chat-messages-scroll" ref={messagesScrollRef} className="flex-1 overflow-y-auto p-4 space-y-4 bg-[#FAF4F0]">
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

          {/* Conversation Messages + call history, oldest first */}
          {[...messages, ...callLogs]
            .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
            .map((msg) => {
            const isMe = msg.senderId === currentUser.id;

            if (msg.isCallLog) {
              const isVideo = msg.callType === 'video';
              const status = msg.callStatus || 'ringing';
              const isMissedLike = status === 'missed' || status === 'declined' || status === 'cancelled' || status === 'failed';
              const kindLabel = isVideo
                ? (lang === 'fr' ? 'appel vidéo' : 'video call')
                : (lang === 'fr' ? 'appel vocal' : 'voice call');
              const duration = Number(msg.callDurationSeconds || 0);
              const durationLabel = duration >= 60
                ? `${Math.floor(duration / 60)}:${String(duration % 60).padStart(2, '0')}`
                : `${duration}s`;
              const label = status === 'missed'
                ? msg.callDirection === 'outgoing'
                  ? (lang === 'fr' ? `Sans réponse · ${kindLabel}` : `No answer · ${kindLabel}`)
                  : (lang === 'fr' ? `Appel manqué · ${kindLabel}` : `Missed ${kindLabel}`)
                : status === 'declined'
                  ? (lang === 'fr' ? `Appel refusé · ${kindLabel}` : `Declined ${kindLabel}`)
                  : status === 'cancelled'
                    ? (lang === 'fr' ? `Appel annulé · ${kindLabel}` : `Cancelled ${kindLabel}`)
                    : status === 'failed'
                      ? (lang === 'fr' ? `Appel échoué · ${kindLabel}` : `Failed ${kindLabel}`)
                      : status === 'ringing'
                        ? (lang === 'fr' ? `Appel… · ${kindLabel}` : `Calling… · ${kindLabel}`)
                        : duration > 0
                          ? `${isVideo ? (lang === 'fr' ? 'Appel vidéo' : 'Video call') : (lang === 'fr' ? 'Appel vocal' : 'Voice call')} · ${durationLabel}`
                          : (isVideo ? (lang === 'fr' ? 'Appel vidéo' : 'Video call') : (lang === 'fr' ? 'Appel vocal' : 'Voice call'));
              const DirectionIcon = status === 'missed'
                ? PhoneMissed
                : msg.callDirection === 'outgoing'
                  ? PhoneOutgoing
                  : PhoneIncoming;
              return (
                <div key={msg.id} className="flex justify-center px-2">
                  <div className={`flex items-center gap-2 rounded-full border pl-1.5 pr-2 py-1 shadow-2xs ${isMissedLike ? 'bg-rose-50 border-rose-200' : 'bg-white border-[#EFE3DB]'}`}>
                    <span className={`w-7 h-7 rounded-full flex items-center justify-center shrink-0 ${isMissedLike ? 'bg-rose-600 text-white' : 'bg-emerald-600 text-white'}`}>
                      {isVideo ? <Video size={13} /> : <DirectionIcon size={13} />}
                    </span>
                    <span className="min-w-0">
                      <span className={`block text-[11px] font-bold leading-tight ${isMissedLike ? 'text-rose-700' : 'text-[#2D151E]'}`}>{label}</span>
                      <span className="block text-[10px] text-[#8A767E] leading-tight">
                        {new Date(msg.createdAt).toLocaleString([], { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}
                      </span>
                    </span>
                    {onStartCall && !isBlocked && (
                      <button
                        type="button"
                        onClick={() => onStartCall(isVideo ? 'video' : 'audio', otherUser, currentConv)}
                        className="ml-1 px-2.5 py-1 rounded-full bg-[#FF4A70] hover:bg-[#F73B66] text-white text-[10px] font-extrabold cursor-pointer transition shrink-0"
                      >
                        {lang === 'fr' ? 'Rappeler' : 'Call back'}
                      </button>
                    )}
                  </div>
                </div>
              );
            }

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
        <div className="px-2.5 py-2.5 sm:px-3 sm:py-3 bg-white border-t border-[#EFE3DB] shrink-0">
          {voiceState ? (
            <div className="flex items-center gap-1.5 sm:gap-2.5">
              <button
                type="button"
                onClick={cancelInlineVoice}
                disabled={voiceState.phase === 'sending'}
                title={lang === 'fr' ? 'Supprimer l’enregistrement' : 'Delete recording'}
                className="p-2 rounded-full text-rose-600 hover:bg-rose-50 disabled:opacity-40 transition cursor-pointer shrink-0"
              >
                <Trash2 size={20} />
              </button>

              {voiceState.phase === 'recording' ? (
                <>
                  <div className="flex-1 min-w-0 flex items-center gap-2 sm:gap-3 bg-[#FAF4F0] border border-[#FF4A70]/30 rounded-full py-2.5 px-3.5">
                    <span className="w-2.5 h-2.5 rounded-full bg-[#FF4A70] animate-pulse shrink-0" />
                    <span className="text-xs font-extrabold text-[#FF4A70] tabular-nums shrink-0">
                      {formatAudioDuration(voiceState.elapsed)}
                    </span>
                    <span className="flex-1 flex items-center justify-center gap-[3px] h-5 overflow-hidden" aria-hidden="true">
                      {Array.from({ length: 12 }).map((_, index) => (
                        <span
                          key={index}
                          className="w-[3px] rounded-full bg-[#FF4A70]/60 animate-pulse"
                          style={{ height: `${5 + ((index * 7) % 15)}px`, animationDelay: `${index * 90}ms` }}
                        />
                      ))}
                    </span>
                    <span className="hidden sm:inline text-[10px] font-semibold text-[#8A767E] shrink-0">
                      {lang === 'fr' ? 'Appuyez sur ■ pour arrêter' : 'Tap ■ to stop'}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => void stopInlineRecording()}
                    title={lang === 'fr' ? 'Arrêter l’enregistrement' : 'Stop recording'}
                    className="w-11 h-11 rounded-full bg-[#FF4A70] hover:bg-rose-600 text-white flex items-center justify-center shadow-md shadow-rose-500/30 active:scale-95 transition shrink-0 cursor-pointer"
                  >
                    <Square size={16} className="fill-current" />
                  </button>
                </>
              ) : (
                <>
                  <div className="flex-1 min-w-0">
                    <AudioPlayer audioUrl={voiceState.data.blobUrl} duration={voiceState.data.duration} compact />
                    <p className="text-[10px] font-medium text-[#8A767E] mt-1 px-1 truncate">
                      {voiceState.phase === 'sending'
                        ? lang === 'fr' ? 'Envoi de la note vocale…' : 'Sending voice note…'
                        : lang === 'fr' ? 'Écoutez, puis envoyez' : 'Listen, then send'}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => void sendInlineVoice()}
                    disabled={voiceState.phase === 'sending'}
                    className="h-11 px-4 rounded-full bg-gradient-to-r from-[#F73B66] via-[#FF5864] to-[#FF874F] text-white flex items-center justify-center gap-1.5 shadow-md shadow-rose-500/25 disabled:opacity-60 active:scale-95 transition shrink-0 cursor-pointer"
                  >
                    {voiceState.phase === 'sending' ? <Loader2 size={16} className="animate-spin" /> : <Send size={15} />}
                    <span className="text-xs font-extrabold">{lang === 'fr' ? 'Envoyer' : 'Send'}</span>
                  </button>
                </>
              )}
            </div>
          ) : isIncompleteRegistration ? (
            <div className="p-3 bg-[#FFF8F5] border border-[#F1D7CB] rounded-2xl text-center space-y-1">
              <p className="text-xs font-extrabold text-[#2D151E]">
                {lang === 'fr' ? 'Terminez votre inscription pour r?pondre' : 'Complete registration to reply'}
              </p>
              <p className="text-[10px] text-[#7A666F] leading-relaxed">
                {lang === 'fr'
                  ? 'Vous pouvez voir le message, mais les r?ponses sont bloqu?es jusqu?? ce que votre profil soit complet.'
                  : 'You can view this message, but replying is locked until your profile is fully completed.'}
              </p>
            </div>
          ) : isBlocked ? (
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
                onClick={() => void beginInlineRecording()}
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

              {/* Voice note button — records inline in the composer */}
              <button
                type="button"
                onClick={() => void beginInlineRecording()}
                title={lang === 'fr' ? 'Enregistrer une note vocale' : 'Record a voice note'}
                className="w-10 h-10 rounded-full bg-[#FAF4F0] hover:bg-[#F2E7DF] text-[#FF4A70] border border-[#E5D7CE] flex items-center justify-center shrink-0 transition cursor-pointer"
              >
                <Mic size={18} />
              </button>

              {/* Text input */}
              <input
                type="text"
                value={inputText}
                onChange={(e) => {
                  const val = e.target.value;
                  setInputText(val);
                  const active = val.trim().length > 0;
                  realtime.sendTyping(roomId, currentUser.id, currentUser.displayName, active);
                  // D1 fallback for the deployed app. Send "typing" once, then
                  // stop after 4s of inactivity (the server also auto-expires).
                  if (active && !d1TypingSentRef.current) {
                    d1TypingSentRef.current = true;
                    setD1TypingIn(currentConv.id, true);
                  } else if (!active) {
                    d1TypingSentRef.current = false;
                    setD1TypingIn(currentConv.id, false);
                  }
                  if (d1TypingClearTimerRef.current) clearTimeout(d1TypingClearTimerRef.current);
                  if (active) {
                    d1TypingClearTimerRef.current = setTimeout(() => {
                      d1TypingSentRef.current = false;
                      setD1TypingIn(currentConv.id, false);
                    }, 4000);
                  }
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
                    {lang === 'fr' ? 'Options de discussion' : 'Chat Options'}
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
                    setShowSafetyDrawer(false);
                    onGiftSpark(otherUser);
                  }}
                  className="w-full py-2.5 rounded-full bg-[#FAF4F0] hover:bg-[#F2E7DF] border border-[#E5D7CE] text-[#2D151E] text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer transition"
                >
                  <Gift size={14} className="text-[#FF4A70]" />
                  {lang === 'fr' ? 'Envoyer un cadeau' : 'Send a gift'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowSafetyDrawer(false);
                    onReportVoiceIdentity(currentConv, otherUser);
                  }}
                  className="w-full py-2.5 rounded-full bg-[#FAF4F0] hover:bg-[#F2E7DF] border border-[#E5D7CE] text-[#2D151E] text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer transition"
                >
                  <Flag size={14} className="text-[#8A767E]" />
                  {lang === 'fr' ? 'Signaler l’identité vocale' : 'Report voice identity'}
                </button>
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
