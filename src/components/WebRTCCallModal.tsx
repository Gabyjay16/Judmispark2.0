import React, { useEffect, useRef, useState } from 'react';
import { UserProfile } from '../types';
import { realtime, CallSignalMessage } from '../utils/realtime';
import { ringtones } from '../utils/ringtones';
import { storage } from '../utils/storage';
import { useTranslation } from '../utils/i18n';
import {
  Mic,
  MicOff,
  Phone,
  PhoneOff,
  Video,
  VideoOff,
  Volume2,
  UserPlus,
  X,
  AlertCircle
} from 'lucide-react';

interface WebRTCCallModalProps {
  currentUser: UserProfile;
  peerUser: UserProfile;
  callType: 'audio' | 'video';
  mode: 'outgoing' | 'incoming';
  callId: string;
  conversationId: string;
  initialOffer?: RTCSessionDescriptionInit;
  autoAnswer?: boolean;
  onClose: () => void;
}

interface PeerInfo {
  userId: string;
  displayName: string;
  profilePicture: string;
  status: 'ringing' | 'connecting' | 'connected' | 'failed';
}

interface PeerSession {
  userId: string;
  pairCallId: string;
  displayName: string;
  profilePicture: string;
  isPrimary: boolean;
  pc: RTCPeerConnection | null;
  pendingIce: RTCIceCandidateInit[];
  connectTimer: ReturnType<typeof setTimeout> | null;
}

type OfferSignal = Extract<CallSignalMessage, { type: 'call:offer' }>;

const DEFAULT_ICE_SERVERS: RTCIceServer[] = [
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun1.l.google.com:19302' }
];

// Voice processing that makes phone mics usable in a browser call. Without
// echo cancellation/noise suppression many Android devices feed back or sound
// garbled, which reads as "the call connected but nothing can be heard".
const AUDIO_CONSTRAINTS: MediaStreamConstraints['audio'] = {
  echoCancellation: true,
  noiseSuppression: true,
  autoGainControl: true
};

let iceServersPromise: Promise<RTCIceServer[]> | null = null;

// Prefer server-configured ICE servers (STUN + TURN when TURN_* secrets are
// set) so mobile/CGNAT peers can connect; fall back to public STUN.
async function fetchIceServers(): Promise<RTCIceServer[]> {
  if (!iceServersPromise) {
    iceServersPromise = (async () => {
      try {
        const response = await fetch('/api/calls/ice', { credentials: 'same-origin', cache: 'no-store' });
        if (response.ok) {
          const data = await response.json().catch(() => ({}));
          if (Array.isArray(data?.iceServers) && data.iceServers.length) return data.iceServers;
        }
      } catch {
        // Fall back to default STUN below.
      }
      return DEFAULT_ICE_SERVERS;
    })();
  }
  return iceServersPromise;
}

function newPairCallId() {
  return `call_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
}

export const WebRTCCallModal: React.FC<WebRTCCallModalProps> = ({
  currentUser,
  peerUser,
  callType,
  mode,
  callId,
  conversationId,
  initialOffer,
  autoAnswer,
  onClose
}) => {
  const { lang } = useTranslation();
  const isFr = lang === 'fr';
  const txText = (en: string, fr: string) => (isFr ? fr : en);

  const [status, setStatus] = useState<'ringing' | 'connecting' | 'connected' | 'ended' | 'error'>('ringing');
  // Offer can arrive after this modal mounts (e.g. the app was woken from an
  // Answer notification and only got the offer on the next signaling poll).
  const [offer, setOffer] = useState<RTCSessionDescriptionInit | undefined>(initialOffer);
  const autoAnsweredRef = useRef(false);
  const [statusNote, setStatusNote] = useState<string>(
    mode === 'incoming'
      ? txText(
          `Incoming ${callType === 'video' ? 'Video' : 'Voice'} Call...`,
          `Appel ${callType === 'video' ? 'vidéo' : 'audio'} entrant...`
        )
      : txText(`Calling ${peerUser.displayName}...`, `Appel de ${peerUser.displayName}...`)
  );
  const [isMuted, setIsMuted] = useState(false);
  const [isCameraOff, setIsCameraOff] = useState(callType === 'audio');
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  // Effective media type can upgrade mid-call (audio -> video switch).
  const [effectiveCallType, setEffectiveCallType] = useState<'audio' | 'video'>(callType);
  const [isSpeakerOn, setIsSpeakerOn] = useState(false);
  const [showAddPicker, setShowAddPicker] = useState(false);
  const [primaryLeft, setPrimaryLeft] = useState(false);
  const [peers, setPeers] = useState<PeerInfo[]>([
    { userId: peerUser.id, displayName: peerUser.displayName, profilePicture: peerUser.profilePicture, status: 'ringing' }
  ]);

  const pcRef = useRef<RTCPeerConnection | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  const localVideoRef = useRef<HTMLVideoElement | null>(null);
  const remoteVideoRef = useRef<HTMLVideoElement | null>(null);
  const remoteAudioRef = useRef<HTMLAudioElement | null>(null);
  const cleanedUpRef = useRef(false);
  // True once the callee has answered. The no-answer timer and the media
  // watchdog need this to tell "never picked up" apart from "picked up but
  // the network path never formed" (previously both showed "No answer").
  const answeredRef = useRef(false);
  const iceRestartAttemptedRef = useRef(false);
  const mediaWatchdogRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const endNotifiedRef = useRef(false);

  // Multi-peer (mesh) bookkeeping. Each pair of participants has its own
  // RTCPeerConnection + pair call id; the primary (original) peer keeps the
  // prop callId and the classic single-peer UI path.
  const sessionsRef = useRef(new Map<string, PeerSession>());
  const sessionsByCallRef = useRef(new Map<string, PeerSession>());
  const peersRef = useRef<PeerInfo[]>(peers);
  const peerStreamsRef = useRef(new Map<string, MediaStream>());
  const tileVideoRefs = useRef(new Map<string, HTMLVideoElement | null>());
  const tileAudioRefs = useRef(new Map<string, HTMLAudioElement | null>());
  const queuedJoinOffersRef = useRef<OfferSignal[]>([]);
  const orphanIceRef = useRef(new Map<string, RTCIceCandidateInit[]>());
  const effectiveCallTypeRef = useRef<'audio' | 'video'>(callType);
  const isSpeakerRef = useRef(false);
  const showGridRef = useRef(false);

  const clearMediaWatchdog = () => {
    if (mediaWatchdogRef.current) {
      clearTimeout(mediaWatchdogRef.current);
      mediaWatchdogRef.current = null;
    }
  };

  const setPeersBoth = (updater: (prev: PeerInfo[]) => PeerInfo[]) => {
    setPeers((prev) => {
      const next = updater(prev);
      peersRef.current = next;
      return next;
    });
  };

  const upsertPeer = (info: PeerInfo) => {
    setPeersBoth((prev) => {
      const existing = prev.find((p) => p.userId === info.userId);
      if (!existing) return [...prev, info];
      return prev.map((p) => (p.userId === info.userId ? { ...p, ...info } : p));
    });
  };

  const updatePeerStatus = (userId: string, status: PeerInfo['status']) => {
    setPeersBoth((prev) => prev.map((p) => (p.userId === userId ? { ...p, status } : p)));
  };

  const removePeer = (userId: string) => {
    setPeersBoth((prev) => prev.filter((p) => p.userId !== userId));
  };

  const getOrCreateSession = (info: { userId: string; displayName: string; profilePicture: string }, pairCallId: string, isPrimary: boolean): PeerSession => {
    const existing = sessionsRef.current.get(info.userId);
    if (existing) return existing;
    const orphaned = orphanIceRef.current.get(pairCallId) || [];
    orphanIceRef.current.delete(pairCallId);
    const session: PeerSession = {
      userId: info.userId,
      pairCallId,
      displayName: info.displayName,
      profilePicture: info.profilePicture,
      isPrimary,
      pc: null,
      pendingIce: [...orphaned],
      connectTimer: null
    };
    sessionsRef.current.set(info.userId, session);
    sessionsByCallRef.current.set(pairCallId, session);
    return session;
  };

  const primarySession = () =>
    getOrCreateSession(
      { userId: peerUser.id, displayName: peerUser.displayName, profilePicture: peerUser.profilePicture },
      callId,
      true
    );

  const closeSessionPc = (session: PeerSession) => {
    if (session.connectTimer) {
      clearTimeout(session.connectTimer);
      session.connectTimer = null;
    }
    try {
      session.pc?.close();
    } catch {
      // Ignore
    }
    session.pc = null;
    if (session.isPrimary) pcRef.current = null;
    sessionsRef.current.delete(session.userId);
    sessionsByCallRef.current.delete(session.pairCallId);
    peerStreamsRef.current.delete(session.userId);
  };

  const cleanupMediaAndPc = () => {
    ringtones.stop();
    clearMediaWatchdog();
    if (cleanedUpRef.current) return;
    cleanedUpRef.current = true;
    for (const session of Array.from(sessionsRef.current.values())) {
      closeSessionPc(session);
    }
    sessionsRef.current.clear();
    sessionsByCallRef.current.clear();
    pcRef.current = null;
    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach((track) => track.stop());
      localStreamRef.current = null;
    }
  };

  const attachLocalPreview = (stream: MediaStream) => {
    if (localVideoRef.current) {
      localVideoRef.current.srcObject = stream;
    }
  };

  // --- Speaker routing (best effort via setSinkId) -------------------------
  // Default is the earpiece. Some browsers expose a named "speaker" output;
  // where they don't, setSinkId('') leaves the platform default routing.
  const applySinkToEl = async (el: HTMLAudioElement | HTMLVideoElement | null | undefined, deviceId: string) => {
    if (!el) return;
    const anyEl = el as unknown as { setSinkId?: (id: string) => Promise<void> };
    if (typeof anyEl.setSinkId !== 'function') return;
    try {
      await anyEl.setSinkId(deviceId);
    } catch {
      // Routing control is best-effort across browsers.
    }
  };

  const applySpeaker = async (on: boolean) => {
    let deviceId = '';
    if (on) {
      try {
        const devices = await navigator.mediaDevices.enumerateDevices();
        const outputs = devices.filter((d) => d.kind === 'audiooutput');
        const speaker = outputs.find((d) => /speaker/i.test(d.label || ''));
        const chosen = speaker || outputs.find((d) => d.deviceId);
        if (chosen) deviceId = chosen.deviceId;
      } catch {
        // Keep default routing.
      }
    }
    const els: Array<HTMLAudioElement | HTMLVideoElement | null | undefined> = [
      remoteAudioRef.current,
      ...Array.from(tileAudioRefs.current.values())
    ];
    for (const el of els) void applySinkToEl(el, deviceId);
  };

  const playEl = (el: HTMLMediaElement | null | undefined) => {
    if (!el) return;
    el.muted = false;
    if ('volume' in el) (el as HTMLAudioElement).volume = 1;
    void el.play().catch(() => {
      // Retried on the next track / when the connection completes.
    });
  };

  const playPeerAudio = (userId: string) => {
    if (showGridRef.current) {
      playEl(tileAudioRefs.current.get(userId));
    } else {
      playEl(remoteAudioRef.current);
    }
  };

  const attachStreamToElements = (userId: string, stream: MediaStream) => {
    if (showGridRef.current) {
      const videoEl = tileVideoRefs.current.get(userId);
      if (videoEl) {
        videoEl.srcObject = stream;
        void videoEl.play().catch(() => undefined);
      }
      const audioEl = tileAudioRefs.current.get(userId);
      if (audioEl) {
        audioEl.srcObject = stream;
        playEl(audioEl);
        void applySpeaker(isSpeakerRef.current);
      }
      return;
    }
    if (userId !== peerUser.id) return;
    if (remoteVideoRef.current) {
      remoteVideoRef.current.srcObject = stream;
      void remoteVideoRef.current.play().catch(() => undefined);
    }
    if (remoteAudioRef.current) {
      remoteAudioRef.current.srcObject = stream;
      playEl(remoteAudioRef.current);
      void applySpeaker(isSpeakerRef.current);
    }
  };

  // Some browsers (notably mobile Safari/Chrome with unified-plan) can fire
  // ontrack with an empty event.streams array. The previous code returned
  // early in that case, so the remote audio track was never attached to any
  // element and the call looked connected but was silent. Always build a
  // stream from the track itself and explicitly play it.
  const attachRemoteTrack = (userId: string, track: MediaStreamTrack) => {
    let stream = peerStreamsRef.current.get(userId);
    if (!stream) {
      stream = new MediaStream();
      peerStreamsRef.current.set(userId, stream);
    }
    if (!stream.getTracks().includes(track)) stream.addTrack(track);

    track.onunmute = () => playPeerAudio(userId);

    if (track.kind === 'audio') {
      // Real media is arriving — any ringing must be over.
      ringtones.stop();
    }
    attachStreamToElements(userId, stream);
  };

  const createPcForSession = async (session: PeerSession, stream: MediaStream) => {
    const iceServers = await fetchIceServers();
    const pc = new RTCPeerConnection({ iceServers });
    session.pc = pc;
    if (session.isPrimary) pcRef.current = pc;

    stream.getTracks().forEach((track) => pc.addTrack(track, stream));

    pc.onicecandidate = (event) => {
      if (event.candidate) {
        void realtime.sendCallSignal({
          type: 'call:ice',
          callId: session.pairCallId,
          fromUserId: currentUser.id,
          toUserId: session.userId,
          candidate: event.candidate.toJSON()
        });
      }
    };

    pc.ontrack = (event) => {
      // Prefer the event stream when present, but never drop the track.
      const eventStream = event.streams && event.streams[0];
      if (eventStream && event.track) {
        const existing = peerStreamsRef.current.get(session.userId);
        if (!existing) peerStreamsRef.current.set(session.userId, eventStream);
        else if (!existing.getTracks().includes(event.track)) existing.addTrack(event.track);
      }
      attachRemoteTrack(session.userId, event.track);
    };

    pc.onconnectionstatechange = () => {
      if (pc.connectionState === 'connected') {
        if (session.connectTimer) {
          clearTimeout(session.connectTimer);
          session.connectTimer = null;
        }
        updatePeerStatus(session.userId, 'connected');
        ringtones.stop();
        playPeerAudio(session.userId);
        if (session.isPrimary) {
          clearMediaWatchdog();
          setStatus('connected');
          setStatusNote(txText('Connected', 'Connecté'));
        }
      } else if (pc.connectionState === 'failed' || pc.connectionState === 'disconnected') {
        updatePeerStatus(session.userId, 'failed');
        if (session.isPrimary) {
          setStatusNote(txText('Connection lost', 'Connexion perdue'));
        }
        // Failsafe: if the peer vanished without (or before) their end
        // signal lands, a permanently failed connection still ends the call
        // screen instead of leaving the other phone stuck "in call". The
        // outgoing caller's ICE restart gets its chance first (watchdog).
        const canRestart = session.isPrimary && mode === 'outgoing' && answeredRef.current && !iceRestartAttemptedRef.current;
        if (pc.connectionState === 'failed' && !canRestart) {
          if (session.connectTimer) clearTimeout(session.connectTimer);
          session.connectTimer = setTimeout(() => {
            session.connectTimer = null;
            if (pc.connectionState === 'failed' || pc.connectionState === 'closed') {
              handlePeerGone(session, 'left');
            }
          }, 2500);
        }
      } else if (pc.connectionState === 'connecting') {
        updatePeerStatus(session.userId, 'connecting');
      }
    };

    pc.oniceconnectionstatechange = () => {
      // Surface a dead network path instead of a silent "connected" screen
      // (primary peer only — added peers show their own tile status).
      if (!session.isPrimary) return;
      if (pc.iceConnectionState === 'failed') {
        setStatusNote(
          txText(
            'Network connection failed. Both phones need internet, then call again.',
            'Échec de la connexion réseau. Les deux téléphones ont besoin d’Internet, puis rappelez.'
          )
        );
      } else if (pc.iceConnectionState === 'connected' || pc.iceConnectionState === 'completed') {
        playPeerAudio(session.userId);
      }
    };

    return pc;
  };

  const createPeerConnection = async (stream: MediaStream) => createPcForSession(primarySession(), stream);

  const flushSessionIce = async (session: PeerSession) => {
    const pc = session.pc;
    if (!pc) return;
    while (session.pendingIce.length > 0) {
      const candidate = session.pendingIce.shift();
      if (candidate) {
        try {
          await pc.addIceCandidate(new RTCIceCandidate(candidate));
        } catch {
          // Ignore stale ICE
        }
      }
    }
  };

  const flushPendingIce = async (pc: RTCPeerConnection) => {
    const session = primarySession();
    session.pc = pc;
    await flushSessionIce(session);
  };

  const sendOfferTo = async (session: PeerSession, offerCallType: 'audio' | 'video') => {
    const pc = session.pc;
    if (!pc) return false;
    const offer = await pc.createOffer();
    await pc.setLocalDescription(offer);
    return realtime.sendCallSignal({
      type: 'call:offer',
      callId: session.pairCallId,
      conversationId,
      fromUserId: currentUser.id,
      fromUserName: currentUser.displayName,
      fromUserPhoto: currentUser.profilePicture,
      toUserId: session.userId,
      callType: offerCallType,
      sdp: offer
    });
  };

  const startJoinConnectTimer = (session: PeerSession) => {
    if (session.connectTimer) clearTimeout(session.connectTimer);
    session.connectTimer = setTimeout(() => {
      session.connectTimer = null;
      const pc = session.pc;
      if (!pc || pc.connectionState === 'connected' || pc.connectionState === 'closed') return;
      setStatusNote(txText(`${session.displayName} couldn't join (network).`, `${session.displayName} n’a pas pu rejoindre (réseau).`));
      closeSessionPc(session);
      removePeer(session.userId);
    }, 45_000);
  };

  const ensureCameraTrack = async (): Promise<boolean> => {
    const stream = localStreamRef.current;
    if (!stream) return false;
    if (stream.getVideoTracks().length > 0) return true;
    try {
      const camStream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user' }, audio: false });
      const track = camStream.getVideoTracks()[0];
      if (!track) return false;
      stream.addTrack(track);
      for (const session of sessionsRef.current.values()) {
        if (session.pc && !session.pc.getSenders().some((s) => s.track === track)) {
          try {
            session.pc.addTrack(track, stream);
          } catch {
            // PC may be closed; renegotiation will surface it.
          }
        }
      }
      attachLocalPreview(stream);
      return true;
    } catch {
      return false;
    }
  };

  const setVideoMode = () => {
    effectiveCallTypeRef.current = 'video';
    setEffectiveCallType('video');
    setIsCameraOff(false);
  };

  // If the call was answered but no media path forms (no 'connected' state),
  // the caller tries ONE ICE restart (fresh candidates, e.g. via TURN relay)
  // and otherwise ends the call with an honest network message instead of
  // the old behavior: fake "connected" UI, then a "No answer" kill at 45s.
  const giveUpConnecting = () => {
    clearMediaWatchdog();
    for (const session of Array.from(sessionsRef.current.values())) {
      void realtime.sendCallSignal({
        type: 'call:end',
        callId: session.pairCallId,
        fromUserId: currentUser.id,
        toUserId: session.userId
      });
    }
    setStatus('ended');
    setStatusNote(
      txText(
        'Could not connect the call (network). Both phones need internet — then call again.',
        'Impossible de connecter l’appel (réseau). Les deux téléphones ont besoin d’Internet, puis rappelez.'
      )
    );
    cleanupMediaAndPc();
    setTimeout(onClose, 2000);
  };

  const restartIceAsCaller = async () => {
    const session = primarySession();
    const pc = session.pc;
    if (!pc || pc.signalingState === 'closed') return;
    try {
      pc.restartIce();
      const offer = await pc.createOffer({ iceRestart: true });
      await pc.setLocalDescription(offer);
      await realtime.sendCallSignal({
        type: 'call:offer',
        callId: session.pairCallId,
        conversationId,
        fromUserId: currentUser.id,
        fromUserName: currentUser.displayName,
        fromUserPhoto: currentUser.profilePicture,
        toUserId: session.userId,
        callType: effectiveCallTypeRef.current,
        sdp: offer
      });
    } catch {
      // The watchdog's next tick gives up honestly.
    }
  };

  const scheduleMediaWatchdog = (delayMs: number) => {
    clearMediaWatchdog();
    mediaWatchdogRef.current = setTimeout(() => {
      mediaWatchdogRef.current = null;
      const pc = pcRef.current;
      if (!pc || pc.connectionState === 'connected' || pc.connectionState === 'closed') return;
      if (mode === 'outgoing' && !iceRestartAttemptedRef.current) {
        iceRestartAttemptedRef.current = true;
        void restartIceAsCaller();
        scheduleMediaWatchdog(20_000);
        return;
      }
      giveUpConnecting();
    }, delayMs);
  };

  const findUser = (userId: string, fallbackName = '', fallbackPhoto = ''): UserProfile => {
    const found = storage.getUsers().find((u) => u.id === userId);
    if (found) return found;
    return {
      id: userId,
      displayName: fallbackName || 'Member',
      profilePicture: fallbackPhoto || ''
    } as UserProfile;
  };

  // Renegotiate an existing pair connection: an ICE-restart offer, or a
  // switch-to-video offer (the receiver adds its camera before answering).
  const renegotiateSession = async (session: PeerSession, signal: OfferSignal) => {
    const pc = session.pc;
    if (!pc || pc.signalingState === 'closed') return;
    try {
      if (signal.callType === 'video' && effectiveCallTypeRef.current !== 'video') {
        const haveCamera = await ensureCameraTrack();
        if (haveCamera) setVideoMode();
      }
      await pc.setRemoteDescription(new RTCSessionDescription(signal.sdp));
      const answer = await pc.createAnswer();
      await pc.setLocalDescription(answer);
      await realtime.sendCallSignal({
        type: 'call:answer',
        callId: session.pairCallId,
        fromUserId: currentUser.id,
        toUserId: session.userId,
        sdp: answer
      });
      await flushSessionIce(session);
      if (session.isPrimary && pc.connectionState !== 'connected') {
        updatePeerStatus(session.userId, 'connecting');
      }
    } catch {
      // Keep the existing connection attempt; the watchdog decides.
    }
  };

  // A new participant joining this (already answered) call sends us their
  // offer directly: create our pair leg to them and answer automatically —
  // consent was given when this call was accepted.
  const joinFromOffer = async (signal: OfferSignal) => {
    const stream = localStreamRef.current;
    if (!stream) return;
    if (sessionsRef.current.has(signal.fromUserId)) {
      // Already connected to this person on another pair leg — a duplicate
      // offer must not renegotiate over the live connection.
      return;
    }
    const person = findUser(signal.fromUserId, signal.fromUserName, signal.fromUserPhoto);
    const session = getOrCreateSession(
      { userId: person.id, displayName: person.displayName, profilePicture: person.profilePicture },
      signal.callId,
      false
    );
    upsertPeer({ userId: person.id, displayName: person.displayName, profilePicture: person.profilePicture, status: 'connecting' });
    try {
      const pc = await createPcForSession(session, stream);
      if (signal.callType === 'video' && effectiveCallTypeRef.current !== 'video') {
        const haveCamera = await ensureCameraTrack();
        if (haveCamera) setVideoMode();
      }
      await pc.setRemoteDescription(new RTCSessionDescription(signal.sdp));
      const answer = await pc.createAnswer();
      await pc.setLocalDescription(answer);
      await realtime.sendCallSignal({
        type: 'call:answer',
        callId: session.pairCallId,
        fromUserId: currentUser.id,
        toUserId: session.userId,
        sdp: answer
      });
      await flushSessionIce(session);
      startJoinConnectTimer(session);
    } catch {
      // The join timer cleans the tile up if media never forms.
    }
  };

  // Another participant added someone new: connect to them as well (mesh).
  const handleAddPeerSignal = async (signal: Extract<CallSignalMessage, { type: 'call:add-peer' }>) => {
    const stream = localStreamRef.current;
    if (!stream || sessionsRef.current.has(signal.newPeerId)) return;
    const person = findUser(signal.newPeerId, signal.newPeerName, signal.newPeerPhoto);
    const session = getOrCreateSession(
      { userId: person.id, displayName: person.displayName, profilePicture: person.profilePicture },
      newPairCallId(),
      false
    );
    upsertPeer({ userId: person.id, displayName: person.displayName, profilePicture: person.profilePicture, status: 'ringing' });
    try {
      await createPcForSession(session, stream);
      await sendOfferTo(session, effectiveCallTypeRef.current);
      startJoinConnectTimer(session);
    } catch {
      // The join timer cleans the tile up if they never answer.
    }
  };

  const addParticipant = async (person: UserProfile) => {
    setShowAddPicker(false);
    const stream = localStreamRef.current;
    if (!stream || sessionsRef.current.has(person.id)) return;
    const others = peersRef.current.filter((p) => p.userId !== person.id);
    const session = getOrCreateSession(
      { userId: person.id, displayName: person.displayName, profilePicture: person.profilePicture },
      newPairCallId(),
      false
    );
    upsertPeer({ userId: person.id, displayName: person.displayName, profilePicture: person.profilePicture, status: 'ringing' });
    try {
      await createPcForSession(session, stream);
      await sendOfferTo(session, effectiveCallTypeRef.current);
      startJoinConnectTimer(session);
    } catch {
      // The join timer cleans the tile up if they never answer.
    }
    // Tell everyone already in the call to connect to the new person too.
    for (const other of others) {
      void realtime.sendCallSignal({
        type: 'call:add-peer',
        callId,
        fromUserId: currentUser.id,
        toUserId: other.userId,
        newPeerId: person.id,
        newPeerName: person.displayName,
        newPeerPhoto: person.profilePicture || ''
      });
    }
    setStatusNote(txText(`Adding ${person.displayName}…`, `Ajout de ${person.displayName}…`));
  };

  const switchToVideo = async () => {
    if (effectiveCallTypeRef.current === 'video') return;
    const haveCamera = await ensureCameraTrack();
    if (!haveCamera) {
      setStatusNote(
        txText('Camera unavailable or permission denied.', 'Caméra indisponible ou autorisation refusée.')
      );
      return;
    }
    setVideoMode();
    for (const session of Array.from(sessionsRef.current.values())) {
      if (!session.pc) continue;
      try {
        const offer = await session.pc.createOffer();
        await session.pc.setLocalDescription(offer);
        void realtime.sendCallSignal({
          type: 'call:offer',
          callId: session.pairCallId,
          conversationId,
          fromUserId: currentUser.id,
          fromUserName: currentUser.displayName,
          fromUserPhoto: currentUser.profilePicture,
          toUserId: session.userId,
          callType: 'video',
          sdp: offer
        });
      } catch {
        // The other side keeps the audio leg if renegotiation fails.
      }
    }
  };

  const handlePeerGone = (session: PeerSession, kind: 'left' | 'declined') => {
    const wasPrimary = session.isPrimary;
    closeSessionPc(session);
    removePeer(session.userId);
    const remaining = peersRef.current;
    if (wasPrimary) {
      if (remaining.length > 0) {
        setPrimaryLeft(true);
        setStatusNote(
          kind === 'declined'
            ? txText(`${session.displayName} declined the call.`, `${session.displayName} a refusé l’appel.`)
            : txText(`${session.displayName} left the call.`, `${session.displayName} a quitté l’appel.`)
        );
        return;
      }
      setStatus('ended');
      setStatusNote(
        kind === 'declined'
          ? txText(`${session.displayName} declined the call.`, `${session.displayName} a refusé l’appel.`)
          : txText('Call ended', 'Appel terminé')
      );
      cleanupMediaAndPc();
      setTimeout(onClose, kind === 'declined' ? 1400 : 900);
      return;
    }
    setStatusNote(
      kind === 'declined'
        ? txText(`${session.displayName} declined.`, `${session.displayName} a refusé.`)
        : txText(`${session.displayName} left the call.`, `${session.displayName} a quitté l’appel.`)
    );
    // Last participant gone (e.g. original peer already left): end here too
    // instead of stranding this phone on an empty call screen.
    if (peersRef.current.length === 0) {
      setStatus('ended');
      cleanupMediaAndPc();
      setTimeout(onClose, 900);
    }
  };

  const processQueuedJoinOffers = () => {
    const queued = queuedJoinOffersRef.current.splice(0);
    for (const offer of queued) void joinFromOffer(offer);
  };

  useEffect(() => {
    if (mode !== 'outgoing') return;
    let cancelled = false;
    let ringTimer: ReturnType<typeof setTimeout> | null = null;

    const startOutgoing = async () => {
      if (!navigator.mediaDevices?.getUserMedia) {
        setStatus('error');
        setStatusNote(txText('Your browser does not support WebRTC audio/video calling.', 'Votre navigateur ne prend pas en charge les appels audio/vidéo.'));
        return;
      }
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: AUDIO_CONSTRAINTS,
          video: callType === 'video' ? { facingMode: 'user' } : false
        });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        localStreamRef.current = stream;
        attachLocalPreview(stream);

        const session = primarySession();
        const pc = await createPcForSession(session, stream);
        if (cancelled) return;
        const sent = await sendOfferTo(session, callType);

        if (!sent) {
          setStatus('error');
          setStatusNote(txText('Could not reach the call server. Please check your connection and retry.', 'Impossible de joindre le serveur d’appel. Vérifiez votre connexion.'));
          return;
        }
        setStatus('ringing');
        setStatusNote(txText(`Ringing ${peerUser.displayName}...`, `Sonnerie chez ${peerUser.displayName}...`));
        ringTimer = setTimeout(() => {
          if (cancelled || !pcRef.current || pcRef.current.connectionState === 'connected') return;
          // Answered but never connected is a NETWORK failure, not "no
          // answer" — the media watchdog normally ends it first with the
          // honest message; this is the backstop with the correct wording.
          if (answeredRef.current) {
            giveUpConnecting();
            return;
          }
          void realtime.sendCallSignal({
            type: 'call:end',
            callId,
            fromUserId: currentUser.id,
            toUserId: peerUser.id
          });
          setStatus('ended');
          setStatusNote(txText(`No answer from ${peerUser.displayName}.`, `Sans réponse de ${peerUser.displayName}.`));
          cleanupMediaAndPc();
          setTimeout(onClose, 1600);
        }, 45_000);
      } catch (err: any) {
        setStatus('error');
        setStatusNote(
          err?.name === 'NotAllowedError'
            ? txText('Microphone/camera permission denied. Allow access in your browser to call.', 'Autorisation micro/caméra refusée. Autorisez l’accès dans votre navigateur.')
            : txText('Unable to access microphone or camera on this device.', 'Impossible d’accéder au micro ou à la caméra.')
        );
      }
    };

    startOutgoing();

    return () => {
      cancelled = true;
      if (ringTimer) clearTimeout(ringTimer);
    };
  }, [mode, callId]);

  useEffect(() => {
    if (initialOffer && !offer) setOffer(initialOffer);
  }, [initialOffer, offer]);

  useEffect(() => {
    // Replay ICE/end/reject signals for the primary call that arrived in the
    // same poll batch as the offer (before this modal mounted). Those
    // candidates are the callee's only path back to the caller; dropping them
    // was the main cause of "connected but silent" calls.
    const unsub = realtime.subscribeCallSignals(async (signal) => {
      if (signal.type === 'call:add-peer') {
        if (signal.toUserId === currentUser.id) void handleAddPeerSignal(signal);
        return;
      }

      if (signal.type === 'call:offer') {
        const session = sessionsByCallRef.current.get(signal.callId);
        if (session) {
          void renegotiateSession(session, signal);
        } else if (signal.callId === callId) {
          // The primary offer itself — never treat it as a join offer. Capture
          // the SDP so an Answer-from-notification can complete even if the
          // offer landed after this modal mounted.
          if (mode === 'incoming' && signal.sdp) setOffer(signal.sdp);
          return;
        } else if (answeredRef.current) {
          void joinFromOffer(signal);
        } else {
          // Offer for an additional pair leg that arrived before we answered
          // our own incoming call (someone added us): answer it right after
          // we accept, instead of rejecting it as "busy".
          queuedJoinOffersRef.current.push(signal);
        }
        return;
      }

      const session = sessionsByCallRef.current.get(signal.callId);

      if (signal.type === 'call:ice') {
        if (session?.pc && session.pc.remoteDescription) {
          try {
            await session.pc.addIceCandidate(new RTCIceCandidate(signal.candidate));
          } catch {
            // Ignore ICE error
          }
        } else if (session) {
          session.pendingIce.push(signal.candidate);
        } else {
          const queued = orphanIceRef.current.get(signal.callId) || [];
          queued.push(signal.candidate);
          orphanIceRef.current.set(signal.callId, queued);
        }
        return;
      }

      if (!session) return;

      if (signal.type === 'call:answer') {
        // The other side picked up: ringback stops NOW, before negotiation,
        // so it can never keep playing over a connecting call.
        ringtones.stop();
        if (!session.isPrimary) {
          try {
            await session.pc?.setRemoteDescription(new RTCSessionDescription(signal.sdp));
            await flushSessionIce(session);
            updatePeerStatus(session.userId, 'connecting');
          } catch {
            // The join timer cleans the tile up.
          }
          return;
        }
        answeredRef.current = true;
        const pc = session.pc;
        if (pc && pc.signalingState !== 'closed') {
          try {
            await pc.setRemoteDescription(new RTCSessionDescription(signal.sdp));
            await flushSessionIce(session);
            // Answered is not the same as connected: only the peer
            // connection reaching 'connected' proves audio can flow.
            if (pc.connectionState !== 'connected') {
              setStatus('connecting');
              setStatusNote(txText('Connecting...', 'Connexion...'));
              scheduleMediaWatchdog(20_000);
            }
          } catch {
            setStatus('error');
            setStatusNote(txText('Failed to negotiate WebRTC call.', 'Échec de connexion à l’appel.'));
          }
        }
      } else if (signal.type === 'call:reject') {
        handlePeerGone(session, 'declined');
      } else if (signal.type === 'call:end') {
        handlePeerGone(session, 'left');
      } else if (signal.type === 'call:unavailable') {
        setStatus('error');
        setStatusNote(txText(`${peerUser.displayName} is currently offline / not connected to chat.`, `${peerUser.displayName} est actuellement hors ligne.`));
        cleanupMediaAndPc();
      }
    }, callId);

    return () => {
      unsub();
    };
  }, [callId, peerUser.displayName]);

  // Ringtone lifecycle: loop while ringing, stop the moment anything else
  // happens (answered, declined, ended, error). The cleanup guarantees the
  // sound can never outlive this screen or a status change.
  useEffect(() => {
    if (status === 'ringing') {
      ringtones.start(mode === 'incoming' ? 'incoming' : 'outgoing');
    } else {
      ringtones.stop();
    }
    return () => {
      ringtones.stop();
    };
  }, [status, mode]);

  useEffect(() => {
    if (status !== 'connected') return;
    const timer = setInterval(() => setElapsedSeconds((s) => s + 1), 1000);
    return () => clearInterval(timer);
  }, [status]);

  // An unanswered incoming call dismisses itself after 60s (e.g. the caller
  // closed their app without hanging up) instead of ringing forever.
  useEffect(() => {
    if (mode !== 'incoming' || status !== 'ringing') return;
    const timer = setTimeout(() => {
      void realtime.sendCallSignal({
        type: 'call:end',
        callId,
        fromUserId: currentUser.id,
        toUserId: peerUser.id
      });
      cleanupMediaAndPc();
      onClose();
    }, 60_000);
    return () => clearTimeout(timer);
  }, [mode, status, callId]);

  // Cleanup on unmount: tell every peer the call is over (once), however we
  // got here — hangup button, remote end, or the app closing this screen.
  useEffect(() => {
    endNotifiedRef.current = false;
    return () => {
      notifyPeersEnded();
      cleanupMediaAndPc();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Grid mode once more than one remote participant (or the original peer
  // left and others remain). Re-attach streams when the layout flips.
  const showGrid = peers.length > 1 || primaryLeft;
  useEffect(() => {
    showGridRef.current = showGrid;
    if (localVideoRef.current && localStreamRef.current) {
      localVideoRef.current.srcObject = localStreamRef.current;
    }
    for (const [userId, stream] of peerStreamsRef.current.entries()) {
      attachStreamToElements(userId, stream);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [showGrid, effectiveCallType]);

  useEffect(() => {
    const onDevicesChange = () => {
      void applySpeaker(isSpeakerRef.current);
    };
    navigator.mediaDevices?.addEventListener?.('devicechange', onDevicesChange);
    return () => {
      navigator.mediaDevices?.removeEventListener?.('devicechange', onDevicesChange);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleAcceptIncoming = async () => {
    ringtones.stop();
    if (!offer) return;
    if (!navigator.mediaDevices?.getUserMedia) {
      setStatus('error');
      setStatusNote(txText('Browser does not support audio/video calling.', 'Votre navigateur ne prend pas en charge les appels audio/vidéo.'));
      return;
    }
    setStatus('connecting');
    setStatusNote(txText('Connecting...', 'Connexion...'));
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: AUDIO_CONSTRAINTS,
        video: callType === 'video' ? { facingMode: 'user' } : false
      });
      localStreamRef.current = stream;
      attachLocalPreview(stream);

      const session = primarySession();
      const pc = await createPcForSession(session, stream);
      await pc.setRemoteDescription(new RTCSessionDescription(offer));
      await flushSessionIce(session);

      const answer = await pc.createAnswer();
      await pc.setLocalDescription(answer);

      await realtime.sendCallSignal({
        type: 'call:answer',
        callId,
        fromUserId: currentUser.id,
        toUserId: session.userId,
        sdp: answer
      });
      answeredRef.current = true;
      // Don't claim "connected" yet: media is only proven when the peer
      // connection reaches 'connected' (onconnectionstatechange). If it
      // never does, the watchdog ends honestly instead of hanging silent.
      if (pc.connectionState !== 'connected') {
        setStatus('connecting');
        setStatusNote(txText('Connecting...', 'Connexion...'));
        scheduleMediaWatchdog(45_000);
      }
      // Additional pair legs that arrived while we were ringing (we were
      // added to an ongoing call): join them now that we've accepted.
      processQueuedJoinOffers();
    } catch (err: any) {
      setStatus('error');
      setStatusNote(
        err?.name === 'NotAllowedError'
          ? txText('Microphone/camera permission denied.', 'Autorisation micro/caméra refusée.')
          : txText('Could not start call media.', 'Impossible de démarrer l’appel.')
      );
    }
  };

  // "Answer" tapped on the OS call notification: auto-accept as soon as the
  // offer and media permissions are available, without another tap.
  useEffect(() => {
    if (!autoAnswer || mode !== 'incoming' || status !== 'ringing') return;
    if (!offer || autoAnsweredRef.current) return;
    autoAnsweredRef.current = true;
    void handleAcceptIncoming();
  }, [autoAnswer, mode, status, offer]);

  const handleRejectIncoming = () => {
    void realtime.sendCallSignal({
      type: 'call:reject',
      callId,
      fromUserId: currentUser.id,
      toUserId: peerUser.id
    });
    cleanupMediaAndPc();
    onClose();
  };

  // Send 'end' to every participant exactly once (hangup button, screen
  // close, unmount). Falls back to the primary peer if the session map was
  // already cleared, so the other phone is never left ringing/in-call.
  const notifyPeersEnded = () => {
    if (endNotifiedRef.current) return;
    endNotifiedRef.current = true;
    const sessions = Array.from(sessionsRef.current.values());
    if (sessions.length === 0) {
      void realtime.sendCallSignal({
        type: 'call:end',
        callId,
        fromUserId: currentUser.id,
        toUserId: peerUser.id
      });
      return;
    }
    for (const session of sessions) {
      void realtime.sendCallSignal({
        type: 'call:end',
        callId: session.pairCallId,
        fromUserId: currentUser.id,
        toUserId: session.userId
      });
    }
  };

  const handleHangUp = () => {
    notifyPeersEnded();
    queuedJoinOffersRef.current = [];
    cleanupMediaAndPc();
    onClose();
  };

  const toggleMute = () => {
    if (!localStreamRef.current) return;
    const nextMuted = !isMuted;
    localStreamRef.current.getAudioTracks().forEach((t) => {
      t.enabled = !nextMuted;
    });
    setIsMuted(nextMuted);
  };

  const toggleCamera = () => {
    if (!localStreamRef.current) return;
    const nextOff = !isCameraOff;
    localStreamRef.current.getVideoTracks().forEach((t) => {
      t.enabled = !nextOff;
    });
    setIsCameraOff(nextOff);
  };

  const toggleSpeaker = () => {
    const next = !isSpeakerOn;
    setIsSpeakerOn(next);
    isSpeakerRef.current = next;
    void applySpeaker(next);
  };

  const formatTimer = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  const addCandidates = storage
    .getUsers()
    .filter((u) => u.id !== currentUser.id && !sessionsRef.current.has(u.id));

  return (
    <div className="fixed inset-0 z-80 flex items-center justify-center p-4 bg-black/85 backdrop-blur-md">
      <div className="relative bg-[#1D1016] text-white border border-white/10 rounded-3xl max-w-md w-full overflow-hidden shadow-2xl flex flex-col">
        {/* Top Bar */}
        <div className="p-4 flex items-center justify-between border-b border-white/10">
          <div className="flex items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 animate-pulse" />
            <span className="text-xs font-extrabold uppercase tracking-wider text-white/80">
              {effectiveCallType === 'video'
                ? txText('Match Video Call', 'Appel Vidéo Match')
                : txText('Match Voice Call', 'Appel Audio Match')}
              {peers.length > 1 && <span className="text-white/50 normal-case"> · {peers.length} {txText('people', 'personnes')}</span>}
            </span>
          </div>
          <button
            type="button"
            onClick={mode === 'incoming' && status === 'ringing' ? handleRejectIncoming : handleHangUp}
            className="p-1.5 rounded-full bg-white/10 hover:bg-white/20 text-white cursor-pointer"
            aria-label={txText('Close call', 'Fermer l’appel')}
          >
            <X size={16} />
          </button>
        </div>

        {/* Media / Avatar Stage */}
        <div className="relative flex-1 min-h-[320px] flex flex-col items-center justify-center p-6 bg-gradient-to-b from-[#2D151E] to-[#170B10]">
          <audio ref={remoteAudioRef} autoPlay playsInline className="absolute w-px h-px opacity-0 pointer-events-none" />

          {showGrid ? (
            <div className="w-full grid grid-cols-2 gap-2">
              {/* Self tile */}
              <div className="relative aspect-[4/3] rounded-2xl overflow-hidden bg-black/60 flex items-center justify-center">
                <img src={currentUser.profilePicture} alt="" className="w-16 h-16 rounded-full object-cover opacity-90" />
                <video
                  ref={localVideoRef}
                  autoPlay
                  muted
                  playsInline
                  className={`absolute inset-0 w-full h-full object-cover ${effectiveCallType === 'video' && !isCameraOff ? 'opacity-100' : 'opacity-0'}`}
                />
                <span className="absolute bottom-1.5 left-1.5 px-2 py-0.5 rounded-full bg-black/60 text-[10px] font-bold">
                  {txText('You', 'Vous')}{isMuted ? ' · 🔇' : ''}
                </span>
              </div>
              {peers.map((peer) => (
                <div key={peer.userId} className="relative aspect-[4/3] rounded-2xl overflow-hidden bg-black/60 flex items-center justify-center">
                  <img src={peer.profilePicture} alt={peer.displayName} className="w-16 h-16 rounded-full object-cover opacity-90" />
                  <video
                    ref={(el) => {
                      tileVideoRefs.current.set(peer.userId, el);
                      const stream = peerStreamsRef.current.get(peer.userId);
                      if (el && stream) {
                        el.srcObject = stream;
                        void el.play().catch(() => undefined);
                      }
                    }}
                    autoPlay
                    playsInline
                    className="absolute inset-0 w-full h-full object-cover"
                  />
                  <audio
                    ref={(el) => {
                      tileAudioRefs.current.set(peer.userId, el);
                      const stream = peerStreamsRef.current.get(peer.userId);
                      if (el && stream) {
                        el.srcObject = stream;
                        playEl(el);
                        void applySpeaker(isSpeakerRef.current);
                      }
                    }}
                    autoPlay
                    playsInline
                    className="absolute w-px h-px opacity-0 pointer-events-none"
                  />
                  <span className="absolute bottom-1.5 left-1.5 px-2 py-0.5 rounded-full bg-black/60 text-[10px] font-bold flex items-center gap-1">
                    <span className={`w-1.5 h-1.5 rounded-full ${peer.status === 'connected' ? 'bg-emerald-400' : peer.status === 'failed' ? 'bg-rose-500' : 'bg-amber-400 animate-pulse'}`} />
                    <span className="max-w-[90px] truncate">{peer.displayName}</span>
                  </span>
                </div>
              ))}
              <div className="col-span-2 text-center">
                <span className="text-xs text-white/75">{statusNote}</span>
                {status === 'connected' && (
                  <span className="ml-2 px-2 py-0.5 rounded-full bg-black/50 text-[11px] font-mono font-bold text-emerald-300">
                    {formatTimer(elapsedSeconds)}
                  </span>
                )}
              </div>
            </div>
          ) : effectiveCallType === 'video' ? (
            <>
              <video
                ref={remoteVideoRef}
                autoPlay
                playsInline
                className={`w-full h-72 object-cover rounded-2xl bg-black ${
                  status === 'connected' ? 'block' : 'hidden'
                }`}
              />
              {status !== 'connected' && (
                <div className="text-center space-y-3">
                  <div className="relative mx-auto w-24 h-24">
                    <img
                      src={peerUser.profilePicture}
                      alt={peerUser.displayName}
                      className="w-24 h-24 rounded-full object-cover border-4 border-[#FF4A70] shadow-xl"
                    />
                    {status === 'ringing' && (
                      <span className="absolute inset-0 rounded-full border-2 border-[#FF4A70] animate-ping" />
                    )}
                  </div>
                  <div>
                    <h3 className="text-lg font-black">{peerUser.displayName}</h3>
                    <p className="text-xs text-white/75 mt-1">{statusNote}</p>
                  </div>
                </div>
              )}

              {/* Picture-in-Picture Local Video */}
              <video
                ref={localVideoRef}
                autoPlay
                muted
                playsInline
                className={`w-24 h-32 object-cover rounded-2xl border-2 border-white/30 shadow-lg absolute bottom-4 right-4 bg-black ${
                  isCameraOff ? 'opacity-30' : 'opacity-100'
                }`}
              />
            </>
          ) : (
            <div className="text-center space-y-4">
              <div className="relative mx-auto w-28 h-28">
                <img
                  src={peerUser.profilePicture}
                  alt={peerUser.displayName}
                  className="w-28 h-28 rounded-full object-cover border-4 border-[#FF4A70] shadow-xl"
                />
                {status === 'ringing' && (
                  <span className="absolute inset-0 rounded-full border-2 border-[#FF4A70] animate-ping" />
                )}
              </div>
              <div>
                <h3 className="text-xl font-black">{peerUser.displayName}</h3>
                <p className="text-xs text-white/75 mt-1 flex items-center justify-center gap-1.5">
                  {status === 'connected' ? (
                    <>
                      <Volume2 size={14} className="text-emerald-400" />
                      <span className="font-mono font-bold text-emerald-300">
                        {formatTimer(elapsedSeconds)}
                      </span>
                    </>
                  ) : (
                    <span>{statusNote}</span>
                  )}
                </p>
              </div>
            </div>
          )}

          {status === 'connected' && effectiveCallType === 'video' && !showGrid && (
            <span className="mt-2 px-3 py-1 rounded-full bg-black/50 text-[11px] font-mono font-bold text-emerald-300">
              {formatTimer(elapsedSeconds)}
            </span>
          )}

          {status === 'error' && (
            <div className="mt-4 p-3 rounded-2xl bg-rose-500/20 border border-rose-400/30 text-rose-200 text-xs flex items-center gap-2 max-w-xs">
              <AlertCircle size={15} className="shrink-0" />
              <span>{statusNote}</span>
            </div>
          )}
        </div>

        {/* Controls Footer */}
        <div className="p-5 bg-[#160B10] border-t border-white/10 flex flex-wrap items-center justify-center gap-3 sm:gap-4">
          {mode === 'incoming' && status === 'ringing' ? (
            <>
              <button
                type="button"
                onClick={handleRejectIncoming}
                className="w-14 h-14 rounded-full bg-rose-600 hover:bg-rose-700 text-white flex items-center justify-center shadow-lg cursor-pointer transition"
                title={txText('Decline Call', 'Refuser l’appel')}
              >
                <PhoneOff size={22} />
              </button>
              <button
                type="button"
                onClick={handleAcceptIncoming}
                className="w-14 h-14 rounded-full bg-emerald-500 hover:bg-emerald-600 text-white flex items-center justify-center shadow-lg cursor-pointer transition animate-bounce"
                title={txText('Answer Call', 'Répondre à l’appel')}
              >
                {effectiveCallType === 'video' ? <Video size={22} /> : <Phone size={22} />}
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={toggleMute}
                className={`w-12 h-12 rounded-full flex items-center justify-center border transition cursor-pointer ${
                  isMuted
                    ? 'bg-amber-500 text-white border-amber-400'
                    : 'bg-white/10 hover:bg-white/20 text-white border-white/15'
                }`}
                title={isMuted ? txText('Unmute Mic', 'Activer le micro') : txText('Mute Mic', 'Couper le micro')}
              >
                {isMuted ? <MicOff size={18} /> : <Mic size={18} />}
              </button>

              <button
                type="button"
                onClick={toggleSpeaker}
                className={`w-12 h-12 rounded-full flex items-center justify-center border transition cursor-pointer ${
                  isSpeakerOn
                    ? 'bg-amber-500 text-white border-amber-400'
                    : 'bg-white/10 hover:bg-white/20 text-white border-white/15'
                }`}
                title={isSpeakerOn ? txText('Loudspeaker on — tap for earpiece', 'Haut-parleur — touchez pour l’écouteur') : txText('Earpiece — tap for loudspeaker', 'Écouteur — touchez pour le haut-parleur')}
                aria-label={txText('Toggle loudspeaker', 'Basculer le haut-parleur')}
              >
                <Volume2 size={18} />
              </button>

              {effectiveCallType === 'video' ? (
                <button
                  type="button"
                  onClick={toggleCamera}
                  className={`w-12 h-12 rounded-full flex items-center justify-center border transition cursor-pointer ${
                    isCameraOff
                      ? 'bg-amber-500 text-white border-amber-400'
                      : 'bg-white/10 hover:bg-white/20 text-white border-white/15'
                  }`}
                  title={isCameraOff ? txText('Turn Camera On', 'Activer la caméra') : txText('Turn Camera Off', 'Couper la caméra')}
                >
                  {isCameraOff ? <VideoOff size={18} /> : <Video size={18} />}
                </button>
              ) : (
                status === 'connected' && (
                  <button
                    type="button"
                    onClick={() => void switchToVideo()}
                    className="h-12 px-4 rounded-full bg-white/10 hover:bg-white/20 text-white border border-white/15 flex items-center justify-center gap-1.5 transition cursor-pointer"
                    title={txText('Switch to video', 'Passer en vidéo')}
                  >
                    <Video size={18} />
                    <span className="text-xs font-bold">{txText('Video', 'Vidéo')}</span>
                  </button>
                )
              )}

              {status === 'connected' && (
                <button
                  type="button"
                  onClick={() => setShowAddPicker(true)}
                  className="w-12 h-12 rounded-full bg-white/10 hover:bg-white/20 text-white border border-white/15 flex items-center justify-center transition cursor-pointer"
                  title={txText('Add someone to the call', 'Ajouter quelqu’un à l’appel')}
                  aria-label={txText('Add someone to the call', 'Ajouter quelqu’un à l’appel')}
                >
                  <UserPlus size={18} />
                </button>
              )}

              <button
                type="button"
                onClick={status === 'error' ? onClose : handleHangUp}
                className="w-14 h-14 rounded-full bg-rose-600 hover:bg-rose-700 text-white flex items-center justify-center shadow-lg cursor-pointer transition"
                title={txText('End Call', 'Raccrocher')}
              >
                <PhoneOff size={22} />
              </button>
            </>
          )}
        </div>

        {/* Add-participant picker */}
        {showAddPicker && (
          <div className="absolute inset-0 z-20 bg-black/80 backdrop-blur-sm flex items-end sm:items-center justify-center p-4">
            <div className="bg-white text-[#2D151E] border border-[#EFE3DB] rounded-3xl p-4 w-full max-w-sm max-h-[75vh] flex flex-col shadow-2xl">
              <div className="flex items-center justify-between pb-3 border-b border-[#EFE3DB]">
                <h3 className="text-sm font-black">{txText('Add to call', 'Ajouter à l’appel')}</h3>
                <button
                  type="button"
                  onClick={() => setShowAddPicker(false)}
                  className="p-1.5 rounded-full hover:bg-[#FAF4F0] text-[#8A767E] cursor-pointer"
                  aria-label={txText('Close', 'Fermer')}
                >
                  <X size={16} />
                </button>
              </div>
              <div className="overflow-y-auto py-2 space-y-1">
                {addCandidates.length === 0 ? (
                  <p className="text-xs text-[#8A767E] py-4 text-center">
                    {txText('No one else to add right now.', 'Personne d’autre à ajouter pour le moment.')}
                  </p>
                ) : (
                  addCandidates.map((person) => (
                    <button
                      key={person.id}
                      type="button"
                      onClick={() => void addParticipant(person)}
                      className="w-full flex items-center gap-3 p-2 rounded-2xl hover:bg-[#FAF4F0] text-left cursor-pointer transition"
                    >
                      <img src={person.profilePicture} alt={person.displayName} className="w-10 h-10 rounded-full object-cover shrink-0" />
                      <span className="min-w-0 flex-1">
                        <span className="block text-sm font-bold truncate">{person.displayName}</span>
                        <span className="block text-[11px] text-[#8A767E] truncate">{person.town || ''}</span>
                      </span>
                      <UserPlus size={16} className="text-[#FF4A70] shrink-0" />
                    </button>
                  ))
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
