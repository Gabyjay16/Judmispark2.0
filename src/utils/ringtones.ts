// In-app ringtones built with the Web Audio API: no audio files to download
// and no autoplay restrictions once the user has interacted with the app.
// "incoming" is a bright two-phrase chime, "outgoing" a warm dual-tone
// ringback, both looping until the call changes state.

type RingtoneKind = 'incoming' | 'outgoing';

class RingtoneService {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private timer: ReturnType<typeof setInterval> | null = null;
  private vibrateTimer: ReturnType<typeof setInterval> | null = null;
  private kind: RingtoneKind | null = null;
  private unlockCleanup: (() => void) | null = null;

  private getContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const Ctor = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctor) return null;
      try {
        this.ctx = new Ctor();
      } catch {
        return null;
      }
    }
    return this.ctx;
  }

  private async ensureRunning(ctx: AudioContext): Promise<boolean> {
    if ((ctx.state as string) === 'running') return true;
    try {
      await ctx.resume();
    } catch {
      // Blocked until a user gesture; the caller retries then.
    }
    return (ctx.state as string) === 'running';
  }

  private ensureMaster(ctx: AudioContext): GainNode {
    if (!this.master) {
      const master = ctx.createGain();
      master.gain.value = 0.85;
      master.connect(ctx.destination);
      this.master = master;
    }
    return this.master;
  }

  private scheduleTone(
    ctx: AudioContext,
    frequency: number,
    start: number,
    duration: number,
    peak: number,
    type: OscillatorType = 'sine'
  ) {
    const target = this.ensureMaster(ctx);
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(frequency, start);
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(peak, start + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    osc.connect(gain);
    gain.connect(target);
    osc.start(start);
    osc.stop(start + duration + 0.03);
  }

  private playPattern(kind: RingtoneKind) {
    const ctx = this.ctx;
    if (!ctx) return;
    const now = ctx.currentTime + 0.02;

    if (kind === 'outgoing') {
      // Standard-style ringback: 440 Hz + 480 Hz for ~1.8 s, then silence.
      this.scheduleTone(ctx, 440, now, 1.8, 0.035);
      this.scheduleTone(ctx, 480, now, 1.8, 0.035);
      return;
    }

    // Incoming: two rising three-note chimes per cycle (marimba-like).
    const notes = [659.25, 830.61, 987.77]; // E5, G#5, B5
    [0, 0.36].forEach((offset) => {
      notes.forEach((frequency, index) => {
        const at = now + offset + index * 0.11;
        this.scheduleTone(ctx, frequency, at, 0.34, 0.05);
        this.scheduleTone(ctx, frequency * 2, at, 0.28, 0.012, 'triangle');
      });
    });
  }

  start(kind: RingtoneKind) {
    if (typeof window === 'undefined') return;
    this.stop();
    this.kind = kind;
    const ctx = this.getContext();
    if (!ctx) return;

    const begin = () => {
      if (this.kind !== kind) return;
      this.playPattern(kind);
      const cycle = kind === 'incoming' ? 2600 : 4200;
      this.timer = setInterval(() => {
        if (this.kind === kind) this.playPattern(kind);
      }, cycle);
      if (kind === 'incoming' && typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
        const buzz = () => {
          try {
            navigator.vibrate([260, 140, 260]);
          } catch {
            // Vibration is a nice-to-have.
          }
        };
        buzz();
        this.vibrateTimer = setInterval(buzz, 2600);
      }
    };

    void this.ensureRunning(ctx).then((running) => {
      if (running) {
        begin();
        return;
      }
      // Autoplay was blocked (common for incoming calls). Start the ring as
      // soon as the person touches or types anywhere in the app.
      const onGesture = () => {
        this.unlockCleanup?.();
        this.unlockCleanup = null;
        void this.ensureRunning(ctx).then((ok) => {
          if (ok) begin();
        });
      };
      window.addEventListener('pointerdown', onGesture, { once: true });
      window.addEventListener('keydown', onGesture, { once: true });
      this.unlockCleanup = () => {
        window.removeEventListener('pointerdown', onGesture);
        window.removeEventListener('keydown', onGesture);
      };
    });
  }

  stop() {
    this.kind = null;
    if (this.timer !== null) {
      clearInterval(this.timer);
      this.timer = null;
    }
    if (this.vibrateTimer !== null) {
      clearInterval(this.vibrateTimer);
      this.vibrateTimer = null;
    }
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      try {
        navigator.vibrate(0);
      } catch {
        // Ignore.
      }
    }
    this.unlockCleanup?.();
    this.unlockCleanup = null;

    // Fade out any tone that is already scheduled so stopping is instant.
    if (this.master && this.ctx) {
      const ctx = this.ctx;
      const master = this.master;
      try {
        const at = ctx.currentTime;
        master.gain.cancelScheduledValues(at);
        master.gain.setValueAtTime(master.gain.value, at);
        master.gain.linearRampToValueAtTime(0.0001, at + 0.05);
        setTimeout(() => {
          try {
            master.disconnect();
          } catch {
            // Ignore.
          }
        }, 90);
      } catch {
        // Ignore.
      }
      this.master = null;
    }
  }
}

export const ringtones = new RingtoneService();
