import { useEffect, useState } from 'react';
import { getStoredLanguage, useTranslation, SupportedLanguage } from './i18n';

export interface TypingUserInfo {
  userId: string;
  userName: string;
}

export type CallSignalMessage =
  | {
      type: 'call:offer';
      callId: string;
      conversationId: string;
      fromUserId: string;
      fromUserName: string;
      fromUserPhoto: string;
      toUserId: string;
      callType: 'audio' | 'video';
      sdp: RTCSessionDescriptionInit;
    }
  | {
      type: 'call:answer';
      callId: string;
      fromUserId: string;
      toUserId: string;
      sdp: RTCSessionDescriptionInit;
    }
  | {
      type: 'call:ice';
      callId: string;
      fromUserId: string;
      toUserId: string;
      candidate: RTCIceCandidateInit;
    }
  | {
      type: 'call:end';
      callId: string;
      fromUserId: string;
      toUserId: string;
    }
  | {
      type: 'call:reject';
      callId: string;
      fromUserId: string;
      toUserId: string;
    }
  | {
      type: 'call:unavailable';
      callId: string;
      toUserId: string;
    }
  | {
      // Mid-call invite: "also connect to this person" (mesh conferencing).
      // callId is the original (group) call id.
      type: 'call:add-peer';
      callId: string;
      fromUserId: string;
      toUserId: string;
      newPeerId: string;
      newPeerName: string;
      newPeerPhoto: string;
    };

type Listener = () => void;
type CallSignalListener = (signal: CallSignalMessage) => void;

class RealtimeClient {
  private ws: WebSocket | null = null;
  private currentUserId: string | null = null;
  private onlineUserIds = new Set<string>();
  private lastSeenByUser: Record<string, string> = {};
  private typingByRoom: Record<string, TypingUserInfo[]> = {};
  private listeners = new Set<Listener>();
  private callListeners = new Set<CallSignalListener>();
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private heartbeatTimer: ReturnType<typeof setInterval> | null = null;
  private realtimeAvailable: boolean | null = null;
  private typingSendTimers: Record<string, ReturnType<typeof setTimeout>> = {};
  private callPollTimer: ReturnType<typeof setInterval> | null = null;
  private callPollUserId: string | null = null;
  private callCursor = 0;
  private callPollInFlight = false;
  // Recently delivered signals, replayed to a call modal that mounts a moment
  // after the ring/offer is processed. Without this, the caller's ICE
  // candidates (often arriving in the same poll batch as the offer) are
  // consumed by the app-level listener before the call modal subscribes,
  // leaving the callee without a network path back to the caller.
  private callSignalBuffer: Array<{ signal: CallSignalMessage; at: number }> = [];
  private emitChange() {
    this.listeners.forEach((cb) => {
      try {
        cb();
      } catch {
        // Ignore listener errors
      }
    });
  }

  connect(userId: string) {
    if (typeof window === 'undefined' || !userId) return;
    const isSameUser = this.currentUserId === userId;
    this.currentUserId = userId;
    this.onlineUserIds.add(userId);
    this.lastSeenByUser[userId] = new Date().toISOString();
    this.startCallPolling(userId, !isSameUser);

    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      if (!isSameUser) {
        this.ws.send(JSON.stringify({ type: 'auth', userId }));
      }
      this.emitChange();
      return;
    }

    if (this.ws && this.ws.readyState === WebSocket.CONNECTING) {
      return;
    }

    void this.openSocketIfAvailable();
  }

  disconnect() {
    if (this.currentUserId) {
      this.lastSeenByUser[this.currentUserId] = new Date().toISOString();
      this.onlineUserIds.delete(this.currentUserId);
      }
    this.currentUserId = null;
    this.stopCallPolling();
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.heartbeatTimer) {
      clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }
    if (this.ws) {
      this.ws.close();
      this.ws = null;
    }
    this.emitChange();
  }

  private openSocket() {
    if (typeof window === 'undefined') return;
    try {
      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const ws = new WebSocket(`${protocol}//${window.location.host}/ws`);
      this.ws = ws;

      ws.onopen = () => {
        if (this.currentUserId) {
          ws.send(JSON.stringify({ type: 'auth', userId: this.currentUserId }));
        }
        if (this.heartbeatTimer) clearInterval(this.heartbeatTimer);
        this.heartbeatTimer = setInterval(() => {
          if (ws.readyState === WebSocket.OPEN && this.currentUserId) {
            ws.send(JSON.stringify({ type: 'presence:ping' }));
            this.lastSeenByUser[this.currentUserId] = new Date().toISOString();
                  }
        }, 25000);
      };

      ws.onmessage = (event) => {
        let msg: any;
        try {
          msg = JSON.parse(event.data);
        } catch {
          return;
        }
        if (!msg || typeof msg.type !== 'string') return;

        if (msg.type === 'presence:snapshot') {
          const nextOnline = new Set<string>(Array.isArray(msg.onlineUserIds) ? msg.onlineUserIds : []);
          if (this.currentUserId) nextOnline.add(this.currentUserId);
          this.onlineUserIds = nextOnline;
          if (msg.lastSeenByUser && typeof msg.lastSeenByUser === 'object') {
            this.lastSeenByUser = { ...this.lastSeenByUser, ...msg.lastSeenByUser };
                  }
          if (msg.typingByRoom && typeof msg.typingByRoom === 'object') {
            this.typingByRoom = msg.typingByRoom;
          }
          this.emitChange();
          return;
        }

        if (msg.type === 'presence:update' && typeof msg.userId === 'string') {
          if (msg.online) {
            this.onlineUserIds.add(msg.userId);
          } else {
            this.onlineUserIds.delete(msg.userId);
          }
          if (msg.lastSeenAt) {
            this.lastSeenByUser[msg.userId] = msg.lastSeenAt;
                  }
          this.emitChange();
          return;
        }

        if (msg.type === 'chat:typing' && typeof msg.roomId === 'string' && typeof msg.userId === 'string') {
          const currentList = this.typingByRoom[msg.roomId] || [];
          const filtered = currentList.filter((u) => u.userId !== msg.userId);
          if (msg.isTyping) {
            filtered.push({ userId: msg.userId, userName: msg.userName || 'User' });
          }
          this.typingByRoom = {
            ...this.typingByRoom,
            [msg.roomId]: filtered
          };
          this.emitChange();
          return;
        }

        if (msg.type.startsWith('call:')) {
          this.callListeners.forEach((cb) => {
            try {
              cb(msg as CallSignalMessage);
            } catch {
              // Ignore listener errors
            }
          });
        }
      };

      ws.onclose = () => {
        if (this.heartbeatTimer) {
          clearInterval(this.heartbeatTimer);
          this.heartbeatTimer = null;
        }
        if (this.currentUserId) {
          this.reconnectTimer = setTimeout(() => this.openSocket(), 2500);
        }
      };

      ws.onerror = () => {
        // Handled cleanly via onclose reconnect
      };
    } catch {
      // Fallback gracefully when WS unavailable
    }
  }

  private async openSocketIfAvailable() {
    if (this.realtimeAvailable === null) {
      try {
        const response = await fetch('/api/health', { cache: 'no-store' });
        const health = (await response.json()) as { realtime?: boolean };
        this.realtimeAvailable = health?.realtime !== false;
      } catch {
        this.realtimeAvailable = true;
      }
    }
    if (!this.currentUserId) return;
    if (this.realtimeAvailable) this.openSocket();
    else this.emitChange();
  }

  sendTyping(roomId: string, userId: string, userName: string, isTyping: boolean) {
    if (!roomId || !userId) return;
    if (this.typingSendTimers[roomId]) {
      clearTimeout(this.typingSendTimers[roomId]);
      delete this.typingSendTimers[roomId];
    }

    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(
        JSON.stringify({
          type: 'chat:typing',
          roomId,
          userId,
          userName,
          isTyping
        })
      );
    }

    if (isTyping) {
      this.typingSendTimers[roomId] = setTimeout(() => {
        if (this.ws && this.ws.readyState === WebSocket.OPEN) {
          this.ws.send(
            JSON.stringify({
              type: 'chat:typing',
              roomId,
              userId,
              userName,
              isTyping: false
            })
          );
        }
      }, 3000);
    }
  }

  // Cloudflare Pages cannot host WebSockets, so call signaling runs over
  // authenticated HTTP requests: signals are stored in D1 and the other
  // party polls for them (see functions/api/calls/signals.js). The old
  // WebSocket path above is retained for presence/typing only.
  async sendCallSignal(signal: CallSignalMessage): Promise<boolean> {
    try {
      const response = await fetch('/api/calls/signals', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(signal)
      });
      return response.ok;
    } catch {
      return false;
    }
  }

  private startCallPolling(userId: string, resetCursor: boolean) {
    if (resetCursor) this.callCursor = 0;
    if (this.callPollUserId === userId && this.callPollTimer) return;
    this.stopCallPolling();
    this.callPollUserId = userId;
    void this.pollCallSignals();
    this.callPollTimer = setInterval(() => {
      void this.pollCallSignals();
    }, 1000);
  }

  private stopCallPolling() {
    if (this.callPollTimer) {
      clearInterval(this.callPollTimer);
      this.callPollTimer = null;
    }
    this.callPollUserId = null;
  }

  private async pollCallSignals() {
    if (this.callPollInFlight || !this.callPollUserId) return;
    this.callPollInFlight = true;
    try {
      const response = await fetch(`/api/calls/signals?after=${this.callCursor}`, {
        credentials: 'same-origin',
        cache: 'no-store'
      });
      if (!response.ok) return;
      const data = await response.json().catch(() => ({}));
      const signals: any[] = Array.isArray(data?.signals) ? data.signals : [];
      // If a hang-up/reject for the same call arrived in this batch, drop its
      // offer/answer/ICE — e.g. the caller hung up before this phone opened
      // the app, so the call must not start ringing now.
      const terminatedCallIds = new Set(
        signals.filter((row) => row.type === 'end' || row.type === 'reject').map((row) => row.callId)
      );
      for (const row of signals) {
        if (terminatedCallIds.has(row.callId) && row.type !== 'end' && row.type !== 'reject') {
          if (typeof row.id === 'number' && row.id > this.callCursor) this.callCursor = row.id;
          continue;
        }
        const payload = row.payload && typeof row.payload === 'object' ? row.payload : {};
        const signal = {
          ...payload,
          type: `call:${row.type}`,
          callId: row.callId,
          conversationId: payload.conversationId || '',
          fromUserId: row.fromUserId,
          fromUserName: payload.fromUserName || '',
          fromUserPhoto: payload.fromUserPhoto || '',
          toUserId: row.toUserId,
          createdAt: row.createdAt
        } as CallSignalMessage;
        if (typeof row.id === 'number' && row.id > this.callCursor) this.callCursor = row.id;
        this.callSignalBuffer.push({ signal, at: Date.now() });
        if (this.callSignalBuffer.length > 400) this.callSignalBuffer.shift();
        this.callListeners.forEach((cb) => {
          try {
            cb(signal);
          } catch {
            // Ignore listener errors
          }
        });
      }
      if (typeof data?.latestId === 'number' && data.latestId > this.callCursor) {
        this.callCursor = data.latestId;
      }
      this.pruneCallSignalBuffer();
    } catch {
      // Poll again on the next tick; transient network failures are expected.
    } finally {
      this.callPollInFlight = false;
    }
  }

  private pruneCallSignalBuffer() {
    const cutoff = Date.now() - 2 * 60 * 1000;
    while (this.callSignalBuffer.length && this.callSignalBuffer[0].at < cutoff) {
      this.callSignalBuffer.shift();
    }
  }

  isUserOnline(userId?: string): boolean {
    if (!userId) return false;
    return this.onlineUserIds.has(userId);
  }

  getLastSeen(userId?: string, fallbackLastSeen?: string): string | undefined {
    if (!userId) return fallbackLastSeen;
    return this.lastSeenByUser[userId] || fallbackLastSeen;
  }

  getTypingUsersInRoom(roomId?: string, excludeUserId?: string): TypingUserInfo[] {
    if (!roomId) return [];
    const list = this.typingByRoom[roomId] || [];
    return excludeUserId ? list.filter((u) => u.userId !== excludeUserId) : list;
  }

  isUserTypingInRoom(roomId?: string, userId?: string): boolean {
    if (!roomId || !userId) return false;
    return (this.typingByRoom[roomId] || []).some((u) => u.userId === userId);
  }

  subscribe(listener: Listener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  subscribeCallSignals(listener: CallSignalListener, replayCallId?: string): () => void {
    this.callListeners.add(listener);
    if (replayCallId) {
      // Replay ICE/end/reject signals that were consumed between "offer
      // received" and this modal mounting. Offer/answer are excluded to avoid
      // negotiating the same SDP twice.
      const cutoff = Date.now() - 2 * 60 * 1000;
      for (const entry of this.callSignalBuffer) {
        if (entry.at < cutoff) continue;
        if (entry.signal.callId !== replayCallId) continue;
        if (entry.signal.type === 'call:offer' || entry.signal.type === 'call:answer') continue;
        try {
          listener(entry.signal);
        } catch {
          // Ignore listener errors
        }
      }
    }
    return () => this.callListeners.delete(listener);
  }
}

export const realtime = new RealtimeClient();

export function formatLastSeenLabel(
  lastSeenIso?: string,
  lang: SupportedLanguage = getStoredLanguage()
): string {
  const isFr = lang === 'fr';
  if (!lastSeenIso) {
    return isFr ? 'Dernière vue indisponible' : 'Last seen unavailable';
  }
  const date = new Date(lastSeenIso);
  if (Number.isNaN(date.getTime())) {
    return isFr ? 'Dernière vue indisponible' : 'Last seen unavailable';
  }
  const diffSec = Math.max(0, Math.floor((Date.now() - date.getTime()) / 1000));
  if (diffSec < 60) {
    return isFr ? "Vu à l'instant" : 'Last seen just now';
  }
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) {
    return isFr
      ? `Vu il y a ${diffMin} minute${diffMin > 1 ? 's' : ''}`
      : `Last seen ${diffMin} minute${diffMin > 1 ? 's' : ''} ago`;
  }
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) {
    return isFr
      ? `Vu il y a ${diffHr} heure${diffHr > 1 ? 's' : ''}`
      : `Last seen ${diffHr} hour${diffHr > 1 ? 's' : ''} ago`;
  }
  const diffDays = Math.floor(diffHr / 24);
  if (diffDays === 1) {
    return isFr ? 'Vu hier' : 'Last seen yesterday';
  }
  if (diffDays < 30) {
    return isFr
      ? `Vu il y a ${diffDays} jour${diffDays > 1 ? 's' : ''}`
      : `Last seen ${diffDays} days ago`;
  }
  return isFr
    ? `Vu le ${date.toLocaleDateString('fr-FR', { month: 'short', day: 'numeric' })}`
    : `Last seen on ${date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}`;
}

export function useUserPresence(
  targetUserId?: string,
  roomId?: string,
  fallbackLastSeen?: string,
  currentUserId?: string
) {
  const { lang } = useTranslation();
  const isFr = lang === 'fr';
  const [, setTick] = useState(0);
  const [serverLastSeen, setServerLastSeen] = useState<string | undefined>(undefined);

  useEffect(() => {
    const unsub = realtime.subscribe(() => setTick((n) => n + 1));
    const timer = setInterval(() => setTick((n) => n + 1), 15000);
    return () => {
      unsub();
      clearInterval(timer);
    };
  }, [targetUserId, roomId]);

  // Fetch the exact server-side last-seen time (cross-device accurate).
  useEffect(() => {
    if (!targetUserId) return;
    let active = true;
    fetch(`/api/presence?userId=${encodeURIComponent(targetUserId)}`, {
      credentials: 'same-origin',
      cache: 'no-store'
    })
      .then((response) => response.json().catch(() => ({})))
      .then((data) => {
        if (active && typeof data?.lastSeenAt === 'string') setServerLastSeen(data.lastSeenAt);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [targetUserId]);

  const realtimeLastSeen = realtime.getLastSeen(targetUserId, fallbackLastSeen);
  const candidates = [realtimeLastSeen, serverLastSeen, fallbackLastSeen]
    .filter((value): value is string => Boolean(value))
    .map((value) => new Date(value).getTime())
    .filter((ms) => Number.isFinite(ms));
  const lastSeenAt = candidates.length
    ? new Date(Math.max(...candidates)).toISOString()
    : realtimeLastSeen;
  const serverOnline =
    typeof serverLastSeen === 'string' &&
    Date.now() - new Date(serverLastSeen).getTime() < 90_000;
  const isOnline = realtime.isUserOnline(targetUserId) || serverOnline;
  const typingUsers = realtime.getTypingUsersInRoom(roomId, currentUserId);
  const isTargetTyping = targetUserId
    ? realtime.isUserTypingInRoom(roomId, targetUserId)
    : typingUsers.length > 0;

  let statusText: string;
  if (isTargetTyping) {
    statusText = isFr ? 'écrit...' : 'typing...';
  } else if (typingUsers.length > 0 && !targetUserId) {
    statusText =
      typingUsers.length === 1
        ? isFr
          ? `${typingUsers[0].userName} écrit...`
          : `${typingUsers[0].userName} is typing...`
        : isFr
        ? `${typingUsers.length} personnes écrivent...`
        : `${typingUsers.length} people typing...`;
  } else if (isOnline) {
    statusText = isFr ? 'En ligne' : 'Online';
  } else {
    statusText = formatLastSeenLabel(lastSeenAt, lang);
  }

  return {
    isOnline,
    isTyping: isTargetTyping || typingUsers.length > 0,
    typingUsers,
    lastSeenAt,
    statusText
  };
}
