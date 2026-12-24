import React, { useState, useRef, useEffect } from 'react';
import { Play, Pause, Volume2 } from 'lucide-react';
import { formatAudioDuration, generateWaveformBars } from '../utils/audio';
import { useTranslation } from '../utils/i18n';

interface AudioPlayerProps {
  audioUrl?: string;
  duration?: number;
  userName?: string;
  isRegistrationVoice?: boolean;
  label?: string;
  seed?: string | number;
  compact?: boolean;
  embedded?: boolean;
}

export const AudioPlayer: React.FC<AudioPlayerProps> = ({
  audioUrl,
  duration = 4,
  userName = 'User',
  isRegistrationVoice = false,
  label,
  seed = 42,
  compact = false,
  embedded = false
}) => {
  const { lang } = useTranslation();
  const txText = (en: string, fr: string) => (lang === 'fr' ? fr : en);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [playbackRate, setPlaybackRate] = useState<number>(1);
  const [realDuration, setRealDuration] = useState<number | null>(null);
  const [playError, setPlayError] = useState<string | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const speechUtteranceRef = useRef<SpeechSynthesisUtterance | null>(null);
  const animIntervalRef = useRef<any>(null);

  const bars = generateWaveformBars(seed, compact ? 16 : 24);

  useEffect(() => {
    return () => {
      if (animIntervalRef.current) clearInterval(animIntervalRef.current);
      if (window.speechSynthesis) window.speechSynthesis.cancel();
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current = null;
      }
    };
  }, []);

  const handlePlayPause = (e: React.MouseEvent) => {
    e.stopPropagation();

    if (isPlaying) {
      stopPlayback();
      return;
    }

    startPlayback();
  };

  const startPlayback = () => {
    setPlayError(null);
    // Play the actual recording whenever one exists — blob:, server media
    // (/api/media/...) or any https URL. The speech-synthesis stand-in is
    // only for registration intros that have no audio file at all.
    if (audioUrl) {
      setIsPlaying(true);
      setCurrentTime(0);
      const audio = new Audio(audioUrl);
      audio.playbackRate = playbackRate;
      audioRef.current = audio;

      audio.onloadedmetadata = () => {
        if (Number.isFinite(audio.duration) && audio.duration > 0) {
          setRealDuration(audio.duration);
        }
      };
      audio.ontimeupdate = () => {
        setCurrentTime(audio.currentTime);
      };
      audio.onended = () => {
        setIsPlaying(false);
        setCurrentTime(0);
      };
      audio.onerror = () => {
        setIsPlaying(false);
        setPlayError(txText('Audio unavailable', 'Audio indisponible'));
      };

      audio.play().catch((err) => {
        console.warn('Audio playback failed', err);
        setIsPlaying(false);
        setPlayError(txText('Could not play this voice note', 'Impossible de lire cette note vocale'));
      });
      return;
    }

    if (!isRegistrationVoice) {
      setPlayError(txText('Audio unavailable', 'Audio indisponible'));
      return;
    }
    setIsPlaying(true);
    setCurrentTime(0);
    fallbackSpeechPlayback();
  };

  const fallbackSpeechPlayback = () => {
    const textToSpeak = isRegistrationVoice
      ? `Hello, my name is ${userName}. I am happy to be on Judmi.`
      : `Voice note from ${userName} on Judmi.`;

    if ('speechSynthesis' in window) {
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(textToSpeak);
      utterance.rate = playbackRate;
      utterance.pitch = 1.05;
      speechUtteranceRef.current = utterance;

      const totalEstimated = Math.max(2, duration);
      const startTime = Date.now();

      animIntervalRef.current = setInterval(() => {
        const elapsed = (Date.now() - startTime) / 1000;
        if (elapsed >= totalEstimated) {
          stopPlayback();
        } else {
          setCurrentTime(elapsed);
        }
      }, 100);

      utterance.onend = () => {
        stopPlayback();
      };
      utterance.onerror = () => {
        stopPlayback();
      };

      window.speechSynthesis.speak(utterance);
    } else {
      // Simulate audio progress
      const totalEstimated = Math.max(2, duration);
      const startTime = Date.now();
      animIntervalRef.current = setInterval(() => {
        const elapsed = (Date.now() - startTime) / 1000;
        if (elapsed >= totalEstimated) {
          stopPlayback();
        } else {
          setCurrentTime(elapsed);
        }
      }, 100);
    }
  };

  const stopPlayback = () => {
    setIsPlaying(false);
    setCurrentTime(0);
    if (animIntervalRef.current) {
      clearInterval(animIntervalRef.current);
      animIntervalRef.current = null;
    }
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
    }
    if (window.speechSynthesis) {
      window.speechSynthesis.cancel();
    }
  };

  const cycleSpeed = (e: React.MouseEvent) => {
    e.stopPropagation();
    const nextRate = playbackRate === 1 ? 1.5 : playbackRate === 1.5 ? 2 : 1;
    setPlaybackRate(nextRate);
    if (audioRef.current) audioRef.current.playbackRate = nextRate;
  };

  const effectiveDuration = realDuration && realDuration > 0 ? realDuration : Math.max(duration, 3);
  const progressPercent = Math.min(100, (currentTime / effectiveDuration) * 100);

  if (embedded) {
    return (
      <div
        id="audio-player-embedded"
        onClick={handlePlayPause}
        className="flex items-center gap-2.5 cursor-pointer select-none min-w-0 flex-1 group"
        title={isPlaying ? txText('Pause voice intro', 'Mettre en pause') : txText('Play voice intro', 'Écouter la présentation vocale')}
      >
        <button
          type="button"
          className="w-8 h-8 rounded-full bg-gradient-to-tr from-[#F73B66] to-[#FF874F] text-white flex items-center justify-center shrink-0 shadow-[0_3px_10px_rgba(247,59,102,0.28)] group-hover:scale-105 group-active:scale-95 transition-transform cursor-pointer"
        >
          {isPlaying ? <Pause size={12} className="fill-current" /> : <Play size={12} className="fill-current ml-0.5" />}
        </button>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            <div className="flex items-center gap-[2px] h-4 flex-1 min-w-0 overflow-hidden">
              {bars.slice(0, 14).map((bar, idx) => {
                const played = (idx / 14) * 100 <= progressPercent && isPlaying;
                return (
                  <span
                    key={idx}
                    className={`w-[2px] rounded-full transition-all duration-150 shrink-0 ${
                      played || isPlaying ? 'bg-[#FF4A70]' : 'bg-[#D6C5CC] group-hover:bg-[#E5A3B2]'
                    }`}
                    style={{ height: `${Math.max(4, bar * 15)}px` }}
                  />
                );
              })}
            </div>
            <span className="text-[11px] font-bold tabular-nums text-[#7A666F] shrink-0">
              {isPlaying ? formatAudioDuration(currentTime) : formatAudioDuration(effectiveDuration)}
            </span>
          </div>
          {playError ? (
            <span className="text-[10px] font-semibold text-rose-600 block truncate leading-tight">
              {playError}
            </span>
          ) : (
            <span className="text-[10px] font-medium text-[#9A848E] block truncate leading-tight tracking-wide">
              {txText('Voice intro', 'Intro vocale')}
            </span>
          )}
        </div>
      </div>
    );
  }

  if (compact) {
    return (
      <div 
        id="audio-player-compact"
        onClick={handlePlayPause}
        className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-[#F2E7DF] border border-[#E9DDD5] text-[#2D151E] hover:bg-[#EBDED6] transition-all cursor-pointer select-none text-xs font-medium max-w-full overflow-hidden"
      >
        <div className="w-5 h-5 rounded-full bg-gradient-to-tr from-[#FF4A70] to-[#FF7B60] text-white flex items-center justify-center shrink-0 shadow-xs">
          {isPlaying ? <Pause size={10} className="fill-current" /> : <Play size={10} className="fill-current ml-0.5" />}
        </div>
        <div className="flex items-center gap-0.5 h-3 shrink-0">
          {bars.slice(0, 8).map((bar, idx) => (
            <div
              key={idx}
              className={`w-0.5 rounded-full transition-all duration-150 ${
                isPlaying ? 'bg-[#FF4A70] animate-pulse' : 'bg-[#D9C8D0]'
              }`}
              style={{ height: `${Math.max(3, bar * 12)}px` }}
            />
          ))}
        </div>
        <span className="text-[#8A767E] text-[11px] font-bold shrink-0">{isPlaying ? formatAudioDuration(currentTime) : formatAudioDuration(effectiveDuration)}</span>
        {playError && <span className="text-rose-600 text-[10px] font-bold truncate min-w-0">{playError}</span>}
      </div>
    );
  }

  return (
    <div 
      id="audio-player-card"
      className={`rounded-2xl p-2.5 sm:p-3 border transition-all ${
        isRegistrationVoice 
          ? 'bg-white/90 border-[#F0E2DA] shadow-xs' 
          : 'bg-[#FAF4F0] border-[#E9DDD5]'
      }`}
    >
      <div className="flex items-center justify-between gap-2 mb-1.5">
        <div className="flex items-center gap-2 text-xs font-semibold tracking-wide">
          {isRegistrationVoice ? (
            <span className="flex items-center gap-1.5 text-[#FF4A70] bg-[#FF4A70]/10 px-2.5 py-0.5 rounded-full border border-[#FF4A70]/20 text-[10px] font-bold">
              <Volume2 size={11} />
              {txText('Voice Intro (Verified)', 'Intro Vocale (Vérifiée)')}
            </span>
          ) : (
            <span className="text-[#8A767E] flex items-center gap-1.5 text-[11px] font-bold">
              <Volume2 size={11} className="text-[#FF4A70]" />
              {label || txText(`Voice note from ${userName}`, `Note vocale de ${userName}`)}
            </span>
          )}
        </div>
        <button
          type="button"
          onClick={cycleSpeed}
          className="text-[10px] font-bold text-[#8A767E] hover:text-[#2D151E] bg-[#F2E7DF] px-1.5 py-0.5 rounded-md border border-[#E9DDD5] transition cursor-pointer"
        >
          {playbackRate}x
        </button>
      </div>

      <div className="flex items-center gap-2.5">
        <button
          id="audio-player-toggle-btn"
          type="button"
          onClick={handlePlayPause}
          className="w-9 h-9 rounded-full bg-gradient-to-tr from-[#FF4A70] to-[#FF7B60] text-white flex items-center justify-center shadow-md shadow-rose-500/20 hover:scale-105 active:scale-95 transition shrink-0 cursor-pointer"
        >
          {isPlaying ? (
            <Pause size={14} className="fill-current" />
          ) : (
            <Play size={14} className="fill-current ml-0.5" />
          )}
        </button>

        <div className="flex-1 min-w-0">
          <div className="flex items-center justify-between gap-1 h-5 px-1 mb-0.5">
            {bars.map((bar, idx) => {
              const barPercent = (idx / bars.length) * 100;
              const hasPassed = barPercent <= progressPercent;
              return (
                <div
                  key={idx}
                  className="flex-1 flex items-center justify-center"
                >
                  <div
                    className={`w-0.75 sm:w-1 rounded-full transition-all duration-150 ${
                      hasPassed
                        ? 'bg-[#FF4A70]'
                        : isPlaying
                        ? 'bg-[#E0CCD6]'
                        : 'bg-[#EBDED6]'
                    }`}
                    style={{
                      height: `${Math.max(3, isPlaying && hasPassed ? bar * 18 : bar * 14)}px`
                    }}
                  />
                </div>
              );
            })}
          </div>

          <div className="flex items-center justify-between text-[10px] font-medium text-[#8A767E] px-1">
            <span>{formatAudioDuration(currentTime)}</span>
            <span>{formatAudioDuration(effectiveDuration)}</span>
          </div>
          {playError && <p className="text-[10px] font-bold text-rose-600 px-1">{playError}</p>}
        </div>
      </div>
    </div>
  );
};
