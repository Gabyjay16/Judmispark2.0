import React, { useEffect, useRef, useState } from 'react';
import { UserProfile } from '../types';
import { realtime } from '../utils/realtime';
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

const ICE_SERVERS: RTCConfiguration = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' }
  ]
};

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
  const [status, setStatus] = useState<'ringing' | 'connecting' | 'connected' | 'ended' | 'error'>(
    mode === 'incoming' ? 'ringing' : 'ringing'
  );
  const [statusNote, setStatusNote] = useState<string>(
    mode === 'incoming'
      ? `Incoming ${callType === 'video' ? 'Video' : 'Voice'} Call...`
      : `Calling ${peerUser.displayName}...`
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
  const cleanedUpRef = useRef(false);

  const cleanupMediaAndPc = () => {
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

  const createPeerConnection = (stream: MediaStream) => {
    const pc = new RTCPeerConnection(ICE_SERVERS);
    pcRef.current = pc;

    stream.getTracks().forEach((track) => pc.addTrack(track, stream));

    pc.onicecandidate = (event) => {
      if (event.candidate) {
        realtime.sendCallSignal({
          type: 'call:ice',
          callId,
          fromUserId: currentUser.id,
          toUserId: peerUser.id,
          candidate: event.candidate.toJSON()
        });
      }
    };

    pc.ontrack = (event) => {
      const [remoteStream] = event.streams;
      if (!remoteStream) return;
      if (callType === 'video' && remoteVideoRef.current) {
        remoteVideoRef.current.srcObject = remoteStream;
      }
      if (remoteAudioRef.current) {
        remoteAudioRef.current.srcObject = remoteStream;
      }
    };

    pc.onconnectionstatechange = () => {
      if (pc.connectionState === 'connected') {
        setStatus('connected');
        setStatusNote('Connected');
      } else if (pc.connectionState === 'failed' || pc.connectionState === 'disconnected') {
        setStatusNote('Connection lost');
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

  // Start outgoing call immediately on mount
  useEffect(() => {
    if (mode !== 'outgoing') return;
    let cancelled = false;

    const startOutgoing = async () => {
      if (!navigator.mediaDevices?.getUserMedia) {
        setStatus('error');
        setStatusNote('Your browser does not support WebRTC audio/video calling.');
        return;
      }
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: true,
          video: callType === 'video' ? { facingMode: 'user' } : false
        });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        localStreamRef.current = stream;
        attachLocalPreview(stream);

        const pc = createPeerConnection(stream);
        const offer = await pc.createOffer();
        await pc.setLocalDescription(offer);

        const sent = realtime.sendCallSignal({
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
          setStatusNote('Realtime server connection unavailable. Please wait a moment and retry.');
          return;
        }
        setStatus('ringing');
        setStatusNote(`Ringing ${peerUser.displayName}...`);
      } catch (err: any) {
        setStatus('error');
        setStatusNote(
          err?.name === 'NotAllowedError'
            ? 'Microphone/camera permission denied. Allow access in your browser to call.'
            : 'Unable to access microphone or camera on this device.'
        );
      }
    };

    startOutgoing();

    return () => {
      cancelled = true;
    };
  }, [mode, callId]);

  // Listen for call signals from peer
  useEffect(() => {
    const unsub = realtime.subscribeCallSignals(async (signal) => {
      if (signal.callId !== callId) return;

      if (signal.type === 'call:answer') {
        const pc = pcRef.current;
        if (pc && pc.signalingState !== 'closed') {
          try {
            await pc.setRemoteDescription(new RTCSessionDescription(signal.sdp));
            await flushPendingIce(pc);
            setStatus('connected');
            setStatusNote('Connected');
          } catch {
            setStatus('error');
            setStatusNote('Failed to negotiate WebRTC call.');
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
        setStatusNote(`${peerUser.displayName} declined the call.`);
        cleanupMediaAndPc();
        setTimeout(onClose, 1400);
      } else if (signal.type === 'call:end') {
        setStatus('ended');
        setStatusNote('Call ended');
        cleanupMediaAndPc();
        setTimeout(onClose, 900);
      } else if (signal.type === 'call:unavailable') {
        setStatus('error');
        setStatusNote(`${peerUser.displayName} is currently offline / not connected to chat.`);
        cleanupMediaAndPc();
      }
    });

    return () => {
      unsub();
    };
  }, [callId, peerUser.displayName]);

  // Call duration timer while connected
  useEffect(() => {
    if (status !== 'connected') return;
    const timer = setInterval(() => setElapsedSeconds((s) => s + 1), 1000);
    return () => clearInterval(timer);
  }, [status]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      cleanupMediaAndPc();
    };
  }, []);

  const handleAcceptIncoming = async () => {
    if (!initialOffer) return;
    if (!navigator.mediaDevices?.getUserMedia) {
      setStatus('error');
      setStatusNote('Browser does not support audio/video calling.');
      return;
    }
    setStatus('connecting');
    setStatusNote('Connecting...');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: true,
        video: callType === 'video' ? { facingMode: 'user' } : false
      });
      localStreamRef.current = stream;
      attachLocalPreview(stream);

      const pc = createPeerConnection(stream);
      await pc.setRemoteDescription(new RTCSessionDescription(initialOffer));
      await flushPendingIce(pc);

      const answer = await pc.createAnswer();
      await pc.setLocalDescription(answer);

      realtime.sendCallSignal({
        type: 'call:answer',
        callId,
        fromUserId: currentUser.id,
        toUserId: peerUser.id,
        sdp: answer
      });
      setStatus('connected');
      setStatusNote('Connected');
    } catch (err: any) {
      setStatus('error');
      setStatusNote(
        err?.name === 'NotAllowedError'
          ? 'Microphone/camera permission denied.'
          : 'Could not start call media.'
      );
    }
  };

  const handleRejectIncoming = () => {
    realtime.sendCallSignal({
      type: 'call:reject',
      callId,
      fromUserId: currentUser.id,
      toUserId: peerUser.id
    });
    cleanupMediaAndPc();
    onClose();
  };

  const handleHangUp = () => {
    realtime.sendCallSignal({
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
              {callType === 'video' ? 'Match Video Call' : 'Match Voice Call'}
            </span>
          </div>
          <button
            type="button"
            onClick={mode === 'incoming' && status === 'ringing' ? handleRejectIncoming : handleHangUp}
            className="p-1.5 rounded-full bg-white/10 hover:bg-white/20 text-white cursor-pointer"
            aria-label="Close call"
          >
            <X size={16} />
          </button>
        </div>

        {/* Media / Avatar Stage */}
        <div className="relative flex-1 min-h-[320px] flex flex-col items-center justify-center p-6 bg-gradient-to-b from-[#2D151E] to-[#170B10]">
          <audio ref={remoteAudioRef} autoPlay playsInline className="hidden" />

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
                title="Decline Call"
              >
                <PhoneOff size={22} />
              </button>
              <button
                type="button"
                onClick={handleAcceptIncoming}
                className="w-14 h-14 rounded-full bg-emerald-500 hover:bg-emerald-600 text-white flex items-center justify-center shadow-lg cursor-pointer transition animate-bounce"
                title="Answer Call"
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
                title={isMuted ? 'Unmute Mic' : 'Mute Mic'}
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
                  title={isCameraOff ? 'Turn Camera On' : 'Turn Camera Off'}
                >
                  {isCameraOff ? <VideoOff size={18} /> : <Video size={18} />}
                </button>
              )}

              <button
                type="button"
                onClick={status === 'error' ? onClose : handleHangUp}
                className="w-14 h-14 rounded-full bg-rose-600 hover:bg-rose-700 text-white flex items-center justify-center shadow-lg cursor-pointer transition"
                title="End Call"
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
