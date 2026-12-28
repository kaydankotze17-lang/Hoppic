/**
 * @file src/lib/soundFx.ts
 * @description Lightweight Web Audio API sound effects synthesizer for HopStore purchases,
 * PayPal transaction completion, notifications, and live reactions (zero external MP3 assets).
 */

let sharedCtx: AudioContext | null = null;

function getAudioCtx(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return null;
  try {
    if (!sharedCtx) {
      sharedCtx = new Ctx();
    }
    if (sharedCtx.state === 'suspended') {
      void sharedCtx.resume().catch(() => {});
    }
    return sharedCtx;
  } catch {
    return null;
  }
}

function playTone(
  ctx: AudioContext,
  freq: number,
  startOffsetSec: number,
  durationSec: number,
  gainPeak: number,
  type: OscillatorType = 'triangle',
) {
  const now = ctx.currentTime + startOffsetSec;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(gainPeak, now + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + durationSec + 0.02);
}

/** Crisp sparkling coin-chime played when buying items in HopStore */
export function playPurchaseSound(): void {
  const ctx = getAudioCtx();
  if (!ctx) return;
  playTone(ctx, 587.33, 0.0, 0.16, 0.11, 'sine');     // D5
  playTone(ctx, 880.0, 0.07, 0.22, 0.12, 'triangle'); // A5
  playTone(ctx, 1174.66, 0.14, 0.34, 0.09, 'sine');   // D6
}

/** Warm ascending harmonic confirmation for completed PayPal transactions */
export function playPayPalSuccessSound(): void {
  const ctx = getAudioCtx();
  if (!ctx) return;
  playTone(ctx, 523.25, 0.0, 0.18, 0.09, 'sine');     // C5
  playTone(ctx, 659.25, 0.08, 0.20, 0.09, 'sine');    // E5
  playTone(ctx, 783.99, 0.16, 0.24, 0.10, 'triangle'); // G5
  playTone(ctx, 1046.5, 0.24, 0.42, 0.11, 'sine');    // C6
}

/** Subtle crisp chime for incoming notifications or bot replies */
export function playNotificationSound(): void {
  const ctx = getAudioCtx();
  if (!ctx) return;
  playTone(ctx, 740.0, 0.0, 0.11, 0.06, 'sine');
  playTone(ctx, 987.77, 0.06, 0.18, 0.05, 'sine');
}

/** Soft playful pop for LIVE heart bursts */
export function playLivePopSound(): void {
  const ctx = getAudioCtx();
  if (!ctx) return;
  playTone(ctx, 420, 0.0, 0.06, 0.04, 'sine');
  playTone(ctx, 660, 0.02, 0.08, 0.03, 'triangle');
}
