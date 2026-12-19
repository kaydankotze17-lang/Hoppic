/**
 * @file src/lib/chillAudio.ts
 * @description Warm, chill ambient lo-fi synth pad engine built with the native Web Audio API.
 * Requires zero external MP3 assets, plays smoothly inside Wrapped, and fades cleanly on stop.
 */

const CHORD_PROGRESSION_HZ: number[][] = [
  // Dmaj9
  [146.83, 220.0, 277.18, 329.63, 369.99],
  // Bm9
  [123.47, 185.0, 220.0, 277.18, 293.66],
  // Gmaj9
  [98.0, 146.83, 185.0, 220.0, 246.94],
  // A13sus4
  [110.0, 164.81, 196.0, 293.66, 369.99],
];

export class ChillMusicPlayer {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private timerId: number | null = null;
  private chordIndex = 0;
  private muted = false;
  private running = false;

  start(): boolean {
    if (this.running) return true;
    try {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return false;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.setValueAtTime(0.0001, this.ctx.currentTime);
      this.masterGain.connect(this.ctx.destination);
      this.masterGain.gain.exponentialRampToValueAtTime(this.muted ? 0.0001 : 0.14, this.ctx.currentTime + 1.4);

      this.running = true;
      this.playChord();
      this.timerId = window.setInterval(() => {
        if (this.running) this.playChord();
      }, 4200);

      if (this.ctx.state === 'suspended') {
        void this.ctx.resume().catch(() => {});
      }
      return true;
    } catch {
      this.running = false;
      return false;
    }
  }

  private playChord() {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const notes = CHORD_PROGRESSION_HZ[this.chordIndex % CHORD_PROGRESSION_HZ.length];
    this.chordIndex += 1;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(620, now);
    filter.frequency.exponentialRampToValueAtTime(1150, now + 1.8);
    filter.frequency.exponentialRampToValueAtTime(480, now + 4.4);
    filter.Q.value = 1.2;
    filter.connect(this.masterGain);

    notes.forEach((freq, idx) => {
      if (!this.ctx) return;
      const osc = this.ctx.createOscillator();
      const noteGain = this.ctx.createGain();
      osc.type = idx === 0 ? 'sine' : 'triangle';
      osc.frequency.setValueAtTime(freq, now);
      // Slight gentle detune for warm lo-fi shimmer
      osc.detune.setValueAtTime((idx - 2) * 3.5, now);

      const peak = idx === 0 ? 0.28 : 0.11;
      noteGain.gain.setValueAtTime(0.0001, now);
      noteGain.gain.linearRampToValueAtTime(peak, now + 0.8 + idx * 0.12);
      noteGain.gain.exponentialRampToValueAtTime(0.0001, now + 4.35);

      osc.connect(noteGain);
      noteGain.connect(filter);
      osc.start(now + idx * 0.06);
      osc.stop(now + 4.5);
    });
  }

  setMuted(nextMuted: boolean) {
    this.muted = nextMuted;
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    this.masterGain.gain.cancelScheduledValues(now);
    this.masterGain.gain.setValueAtTime(Math.max(0.0001, this.masterGain.gain.value), now);
    this.masterGain.gain.exponentialRampToValueAtTime(nextMuted ? 0.0001 : 0.14, now + 0.25);
  }

  isMuted(): boolean {
    return this.muted;
  }

  stop() {
    this.running = false;
    if (this.timerId !== null) {
      window.clearInterval(this.timerId);
      this.timerId = null;
    }
    if (this.ctx && this.masterGain) {
      try {
        const now = this.ctx.currentTime;
        this.masterGain.gain.cancelScheduledValues(now);
        this.masterGain.gain.setValueAtTime(Math.max(0.0001, this.masterGain.gain.value), now);
        this.masterGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.35);
        const ctxToClose = this.ctx;
        window.setTimeout(() => {
          void ctxToClose.close().catch(() => {});
        }, 420);
      } catch {
        // ignore close error
      }
    }
    this.ctx = null;
    this.masterGain = null;
  }
}
