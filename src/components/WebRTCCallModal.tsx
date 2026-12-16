import React, { useEffect, useRef, useState } from 'react';
import { UserProfile } from '../types';
import { realtime } from '../utils/realtime';
import { ringtones } from '../utils/ringtones';
import { useTranslation } from '../utils/i18n';
import {
  Mic,
  MicOff,
  Phone,
  PhoneOff,
  Video,
  VideoOff,
  Volume2,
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
  onClose: () => void;
}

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

export const WebRTCCallModal: React.FC<WebRTCCallModalProps> = ({
  currentUser,
  peerUser,
  callType,
  mode,
  callId,
  conversationId,
  initialOffer,
  onClose
}) => {
  const { lang } = useTranslation();
  const isFr = lang === 'fr';
  const txText = (en: string, fr: string) => (isFr ? fr : en);

  const [status, setStatus] = useState<'ringing' | 'connecting' | 'connected' | 'ended' | 'error'>(
    mode === 'incoming' ? 'ringing' : 'ringing'
  );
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

  const pcRef = useRef<RTCPeerConnection | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  const pendingIceRef = useRef<RTCIceCandidateInit[]>([]);
  const localVideoRef = useRef<HTMLVideoElement | null>(null);
  const remoteVideoRef = useRef<HTMLVideoElement | null>(null);
  const remoteAudioRef = useRef<HTMLAudioElement | null>(null);
  const remoteStreamRef = useRef<MediaStream | null>(null);
  const cleanedUpRef = useRef(false);
  // True once the callee has answered. The no-answer timer and the media
  // watchdog need this to tell "never picked up" apart from "picked up but
  // the network path never formed" (previously both showed "No answer").
  const answeredRef = useRef(false);
  const iceRestartAttemptedRef = useRef(false);
  const mediaWatchdogRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clearMediaWatchdog = () => {
    if (mediaWatchdogRef.current) {
      clearTimeout(mediaWatchdogRef.current);
      mediaWatchdogRef.current = null;
    }
  };

  const cleanupMediaAndPc = () => {
    ringtones.stop();
    clearMediaWatchdog();
    if (cleanedUpRef.current) return;
    cleanedUpRef.current = true;
    try {
      pcRef.current?.close();
    } catch {
      // Ignore
    }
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

  // Some browsers (notably mobile Safari/Chrome with unified-plan) can fire
  // ontrack with an empty event.streams array. The previous code returned
  // early in that case, so the remote audio track was never attached to any
  // element and the call looked connected but was silent. Always build a
  // stream from the track itself and explicitly play it.
  const playRemoteAudio = () => {
    const el = remoteAudioRef.current;
    if (!el) return;
    el.muted = false;
    el.volume = 1;
    void el.play().catch(() => {
      // Retried on the next track / when the connection completes.
    });
  };

  const attachRemoteTrack = (track: MediaStreamTrack) => {
    if (!remoteStreamRef.current) remoteStreamRef.current = new MediaStream();
    const stream = remoteStreamRef.current;
    if (!stream.getTracks().includes(track)) stream.addTrack(track);

    track.onunmute = () => playRemoteAudio();

    if (track.kind === 'video' && remoteVideoRef.current) {
      remoteVideoRef.current.srcObject = stream;
      void remoteVideoRef.current.play().catch(() => undefined);
    }
    if (track.kind === 'audio') {
      // Real media is arriving — any ringing must be over.
      ringtones.stop();
      // Attach the accumulated stream (not just this event's stream) so both
      // audio and video tracks end up on the right elements.
      if (remoteAudioRef.current) remoteAudioRef.current.srcObject = stream;
      if (callType === 'audio') playRemoteAudio();
    }
  };

  const createPeerConnection = async (stream: MediaStream) => {
    const iceServers = await fetchIceServers();
    const pc = new RTCPeerConnection({ iceServers });
    pcRef.current = pc;

    stream.getTracks().forEach((track) => pc.addTrack(track, stream));

    pc.onicecandidate = (event) => {
      if (event.candidate) {
        void realtime.sendCallSignal({
          type: 'call:ice',
          callId,
          fromUserId: currentUser.id,
          toUserId: peerUser.id,
          candidate: event.candidate.toJSON()
        });
      }
    };

    pc.ontrack = (event) => {
      // Prefer the event stream when present, but never drop the track.
      const eventStream = event.streams && event.streams[0];
      if (eventStream && event.track) {
        if (!remoteStreamRef.current) remoteStreamRef.current = eventStream;
        else if (!remoteStreamRef.current.getTracks().includes(event.track)) {
          remoteStreamRef.current.addTrack(event.track);
        }
      }
      attachRemoteTrack(event.track);
    };

    pc.onconnectionstatechange = () => {
      if (pc.connectionState === 'connected') {
        clearMediaWatchdog();
        ringtones.stop();
        playRemoteAudio();
        setStatus('connected');
        setStatusNote(txText('Connected', 'Connecté'));
      } else if (pc.connectionState === 'failed' || pc.connectionState === 'disconnected') {
        setStatusNote(txText('Connection lost', 'Connexion perdue'));
      }
    };

    pc.oniceconnectionstatechange = () => {
      // Surface a dead network path instead of a silent "connected" screen.
      // Answer alone is not proof of audio: if ICE fails, no media flows.
      if (pc.iceConnectionState === 'failed') {
        setStatusNote(
          txText(
            'Network connection failed. Both phones need internet, then call again.',
            'Échec de la connexion réseau. Les deux téléphones ont besoin d’Internet, puis rappelez.'
          )
        );
      } else if (pc.iceConnectionState === 'connected' || pc.iceConnectionState === 'completed') {
        playRemoteAudio();
      }
    };

    return pc;
  };

  const flushPendingIce = async (pc: RTCPeerConnection) => {
    while (pendingIceRef.current.length > 0) {
      const candidate = pendingIceRef.current.shift();
      if (candidate) {
        try {
          await pc.addIceCandidate(new RTCIceCandidate(candidate));
        } catch {
          // Ignore stale ICE
        }
      }
    }
  };

  // If the call was answered but no media path forms (no 'connected' state),
  // the caller tries ONE ICE restart (fresh candidates, e.g. via TURN relay)
  // and otherwise ends the call with an honest network message instead of
  // the old behavior: fake "connected" UI, then a "No answer" kill at 45s.
  const giveUpConnecting = () => {
    clearMediaWatchdog();
    void realtime.sendCallSignal({
      type: 'call:end',
      callId,
      fromUserId: currentUser.id,
      toUserId: peerUser.id
    });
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
    const pc = pcRef.current;
    if (!pc || pc.signalingState === 'closed') return;
    try {
      pc.restartIce();
      const offer = await pc.createOffer({ iceRestart: true });
      await pc.setLocalDescription(offer);
      await realtime.sendCallSignal({
        type: 'call:offer',
        callId,
        conversationId,
        fromUserId: currentUser.id,
        fromUserName: currentUser.displayName,
        fromUserPhoto: currentUser.profilePicture,
        toUserId: peerUser.id,
        callType,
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

        const pc = await createPeerConnection(stream);
        if (cancelled) return;
        const offer = await pc.createOffer();
        await pc.setLocalDescription(offer);

        const sent = await realtime.sendCallSignal({
          type: 'call:offer',
          callId,
          conversationId,
          fromUserId: currentUser.id,
          fromUserName: currentUser.displayName,
          fromUserPhoto: currentUser.profilePicture,
          toUserId: peerUser.id,
          callType,
          sdp: offer
        });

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
    // Replay ICE/end/reject signals for this call that arrived in the same
    // poll batch as the offer (before this modal mounted). Those candidates
    // are the callee's only path back to the caller; dropping them was the
    // main cause of "connected but silent" calls.
    const unsub = realtime.subscribeCallSignals(async (signal) => {
      if (signal.callId !== callId) return;

      if (signal.type === 'call:answer') {
        // The other side picked up: ringback stops NOW, before negotiation,
        // so it can never keep playing over a connecting call.
        ringtones.stop();
        answeredRef.current = true;
        const pc = pcRef.current;
        if (pc && pc.signalingState !== 'closed') {
          try {
            await pc.setRemoteDescription(new RTCSessionDescription(signal.sdp));
            await flushPendingIce(pc);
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
      } else if (signal.type === 'call:offer' && mode === 'incoming' && 'sdp' in signal) {
        // Renegotiation offer (caller ICE restart) for the call on screen:
        // answer it so fresh candidates can form a media path.
        const pc = pcRef.current;
        if (pc && pc.signalingState !== 'closed') {
          try {
            await pc.setRemoteDescription(new RTCSessionDescription(signal.sdp));
            const answer = await pc.createAnswer();
            await pc.setLocalDescription(answer);
            await realtime.sendCallSignal({
              type: 'call:answer',
              callId,
              fromUserId: currentUser.id,
              toUserId: peerUser.id,
              sdp: answer
            });
            await flushPendingIce(pc);
          } catch {
            // Keep the existing connection attempt; the watchdog decides.
          }
        }
      } else if (signal.type === 'call:ice') {
        const pc = pcRef.current;
        if (pc && pc.remoteDescription) {
          try {
            await pc.addIceCandidate(new RTCIceCandidate(signal.candidate));
          } catch {
            // Ignore ICE error
          }
        } else {
          pendingIceRef.current.push(signal.candidate);
        }
      } else if (signal.type === 'call:reject') {
        setStatus('ended');
        setStatusNote(txText(`${peerUser.displayName} declined the call.`, `${peerUser.displayName} a refusé l’appel.`));
        cleanupMediaAndPc();
        setTimeout(onClose, 1400);
      } else if (signal.type === 'call:end') {
        setStatus('ended');
        setStatusNote(txText('Call ended', 'Appel terminé'));
        cleanupMediaAndPc();
        setTimeout(onClose, 900);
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

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      cleanupMediaAndPc();
    };
  }, []);

  const handleAcceptIncoming = async () => {
    ringtones.stop();
    if (!initialOffer) return;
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

      const pc = await createPeerConnection(stream);
      await pc.setRemoteDescription(new RTCSessionDescription(initialOffer));
      await flushPendingIce(pc);

      const answer = await pc.createAnswer();
      await pc.setLocalDescription(answer);

      await realtime.sendCallSignal({
        type: 'call:answer',
        callId,
        fromUserId: currentUser.id,
        toUserId: peerUser.id,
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
    } catch (err: any) {
      setStatus('error');
      setStatusNote(
        err?.name === 'NotAllowedError'
          ? txText('Microphone/camera permission denied.', 'Autorisation micro/caméra refusée.')
          : txText('Could not start call media.', 'Impossible de démarrer l’appel.')
      );
    }
  };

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

  const handleHangUp = () => {
    void realtime.sendCallSignal({
      type: 'call:end',
      callId,
      fromUserId: currentUser.id,
      toUserId: peerUser.id
    });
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

  const formatTimer = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  return (
    <div className="fixed inset-0 z-80 flex items-center justify-center p-4 bg-black/85 backdrop-blur-md">
      <div className="bg-[#1D1016] text-white border border-white/10 rounded-3xl max-w-md w-full overflow-hidden shadow-2xl flex flex-col">
        {/* Top Bar */}
        <div className="p-4 flex items-center justify-between border-b border-white/10">
          <div className="flex items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 animate-pulse" />
            <span className="text-xs font-extrabold uppercase tracking-wider text-white/80">
              {callType === 'video'
                ? txText('Match Video Call', 'Appel Vidéo Match')
                : txText('Match Voice Call', 'Appel Audio Match')}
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

          {callType === 'video' ? (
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

          {status === 'connected' && callType === 'video' && (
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
        <div className="p-5 bg-[#160B10] border-t border-white/10 flex items-center justify-center gap-4">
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
                {callType === 'video' ? <Video size={22} /> : <Phone size={22} />}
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

              {callType === 'video' && (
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
      </div>
    </div>
  );
};
