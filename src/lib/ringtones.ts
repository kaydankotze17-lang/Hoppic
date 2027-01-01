/**
 * @file src/lib/ringtones.ts
 * @description Original groovy procedural Web Audio API ringtones for HopPic calls.
 * Zero external audio assets needed — works instantly offline and on Android WebView.
 */

export interface RingtoneDef {
  id: string;
  name: string;
  vibe: string;
  bpm: number;
}

export const HOPPIC_RINGTONES: RingtoneDef[] = [
  { id: 'hop_groove', name: 'HopGroove', vibe: 'Warm marimba bounce & electric pulse', bpm: 122 },
  { id: 'midnight_pulse', name: 'Midnight Pulse', vibe: 'Deep synth bass with shimmering plucks', bpm: 112 },
  { id: 'sapphire_bell', name: 'Sapphire Bell', vibe: 'Crisp glass chime chord arpeggio', bpm: 128 },
  { id: 'velvet_bounce', name: 'Velvet Bounce', vibe: 'Playful jazzy Rhodes-style riff', bpm: 116 },
  { id: 'starlight_arp', name: 'Starlight Arp', vibe: 'Airy upbeat arcade synth melody', bpm: 134 },
  { id: 'lofi_chime', name: 'Lo-Fi Chime', vibe: 'Chill late-night muted kalimba loop', bpm: 96 },
];

const RINGTONE_STORAGE_KEY = 'hoppic_ringtone_id';

export function getSavedRingtoneId(): string {
  try {
    const saved = window.localStorage.getItem(RINGTONE_STORAGE_KEY);
    if (saved && HOPPIC_RINGTONES.some((r) => r.id === saved)) return saved;
  } catch {
    // ignore storage restrictions
  }
  return 'hop_groove';
}

export function saveRingtoneId(id: string): void {
  try {
    if (HOPPIC_RINGTONES.some((r) => r.id === id)) {
      window.localStorage.setItem(RINGTONE_STORAGE_KEY, id);
    }
  } catch {
    // ignore storage restrictions
  }
}

interface NoteStep {
  freq: number;
  offset: number;
  dur: number;
  gain?: number;
  wave?: OscillatorType;
}

const PATTERNS: Record<string, { loopMs: number; notes: NoteStep[] }> = {
  hop_groove: {
    loopMs: 2200,
    notes: [
      { freq: 392.0, offset: 0.0, dur: 0.14, wave: 'triangle', gain: 0.18 },
      { freq: 493.88, offset: 0.16, dur: 0.14, wave: 'triangle', gain: 0.18 },
      { freq: 587.33, offset: 0.32, dur: 0.18, wave: 'triangle', gain: 0.2 },
      { freq: 783.99, offset: 0.52, dur: 0.28, wave: 'sine', gain: 0.16 },
      { freq: 659.25, offset: 0.84, dur: 0.16, wave: 'triangle', gain: 0.15 },
      { freq: 587.33, offset: 1.04, dur: 0.24, wave: 'sine', gain: 0.15 },
      { freq: 196.0, offset: 0.0, dur: 0.28, wave: 'sine', gain: 0.12 },
      { freq: 246.94, offset: 0.52, dur: 0.28, wave: 'sine', gain: 0.11 },
    ],
  },
  midnight_pulse: {
    loopMs: 2400,
    notes: [
      { freq: 146.83, offset: 0.0, dur: 0.24, wave: 'sawtooth', gain: 0.05 },
      { freq: 293.66, offset: 0.0, dur: 0.22, wave: 'triangle', gain: 0.13 },
      { freq: 440.0, offset: 0.18, dur: 0.16, wave: 'sine', gain: 0.16 },
      { freq: 523.25, offset: 0.36, dur: 0.2, wave: 'triangle', gain: 0.16 },
      { freq: 659.25, offset: 0.62, dur: 0.32, wave: 'sine', gain: 0.15 },
      { freq: 587.33, offset: 1.0, dur: 0.28, wave: 'triangle', gain: 0.12 },
    ],
  },
  sapphire_bell: {
    loopMs: 2100,
    notes: [
      { freq: 523.25, offset: 0.0, dur: 0.45, wave: 'sine', gain: 0.16 },
      { freq: 659.25, offset: 0.12, dur: 0.45, wave: 'sine', gain: 0.14 },
      { freq: 783.99, offset: 0.24, dur: 0.5, wave: 'sine', gain: 0.14 },
      { freq: 1046.5, offset: 0.36, dur: 0.65, wave: 'sine', gain: 0.13 },
      { freq: 987.77, offset: 0.9, dur: 0.32, wave: 'triangle', gain: 0.11 },
    ],
  },
  velvet_bounce: {
    loopMs: 2300,
    notes: [
      { freq: 329.63, offset: 0.0, dur: 0.22, wave: 'triangle', gain: 0.15 },
      { freq: 415.3, offset: 0.0, dur: 0.22, wave: 'sine', gain: 0.11 },
      { freq: 493.88, offset: 0.24, dur: 0.16, wave: 'triangle', gain: 0.16 },
      { freq: 622.25, offset: 0.42, dur: 0.22, wave: 'sine', gain: 0.15 },
      { freq: 739.99, offset: 0.68, dur: 0.34, wave: 'triangle', gain: 0.14 },
      { freq: 659.25, offset: 1.1, dur: 0.26, wave: 'sine', gain: 0.13 },
    ],
  },
  starlight_arp: {
    loopMs: 1950,
    notes: [
      { freq: 523.25, offset: 0.0, dur: 0.11, wave: 'square', gain: 0.05 },
      { freq: 659.25, offset: 0.12, dur: 0.11, wave: 'square', gain: 0.05 },
      { freq: 783.99, offset: 0.24, dur: 0.11, wave: 'square', gain: 0.05 },
      { freq: 1046.5, offset: 0.36, dur: 0.18, wave: 'triangle', gain: 0.15 },
      { freq: 987.77, offset: 0.56, dur: 0.12, wave: 'triangle', gain: 0.13 },
      { freq: 783.99, offset: 0.72, dur: 0.22, wave: 'sine', gain: 0.14 },
    ],
  },
  lofi_chime: {
    loopMs: 2600,
    notes: [
      { freq: 349.23, offset: 0.0, dur: 0.4, wave: 'sine', gain: 0.14 },
      { freq: 440.0, offset: 0.28, dur: 0.42, wave: 'sine', gain: 0.13 },
      { freq: 523.25, offset: 0.56, dur: 0.46, wave: 'triangle', gain: 0.11 },
      { freq: 659.25, offset: 0.88, dur: 0.5, wave: 'sine', gain: 0.12 },
    ],
  },
};

let activeLoopTimer: number | null = null;
let activeCtx: AudioContext | null = null;

function playOnce(id: string) {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    if (!activeCtx || activeCtx.state === 'closed') {
      activeCtx = new AudioCtx();
    }
    if (activeCtx.state === 'suspended') {
      void activeCtx.resume().catch(() => {});
    }
    const pattern = PATTERNS[id] || PATTERNS.hop_groove;
    const now = activeCtx.currentTime;
    const filter = activeCtx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 3400;
    filter.connect(activeCtx.destination);

    for (const step of pattern.notes) {
      const osc = activeCtx.createOscillator();
      const env = activeCtx.createGain();
      osc.type = step.wave || 'triangle';
      osc.frequency.setValueAtTime(step.freq, now + step.offset);
      const peak = step.gain ?? 0.14;
      env.gain.setValueAtTime(0.0001, now + step.offset);
      env.gain.linearRampToValueAtTime(peak, now + step.offset + 0.015);
      env.gain.exponentialRampToValueAtTime(0.0001, now + step.offset + step.dur);
      osc.connect(env);
      env.connect(filter);
      osc.start(now + step.offset);
      osc.stop(now + step.offset + step.dur + 0.04);
    }
  } catch {
    // ignore autoplay restriction errors until user interacts
  }
}

export function stopRingtone(): void {
  if (activeLoopTimer !== null) {
    window.clearInterval(activeLoopTimer);
    activeLoopTimer = null;
  }
}

export function startRingtone(id?: string): void {
  stopRingtone();
  const chosen = id || getSavedRingtoneId();
  const pattern = PATTERNS[chosen] || PATTERNS.hop_groove;
  playOnce(chosen);
  activeLoopTimer = window.setInterval(() => playOnce(chosen), pattern.loopMs);
}

export function previewRingtone(id: string): void {
  stopRingtone();
  playOnce(id);
}
