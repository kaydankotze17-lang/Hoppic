/**
 * @file src/components/LevelUpCelebration.tsx
 * @description Rewarding animated level-up & evolution milestone overlay powered by motion.
 * Triggers whenever a user's server-verified HopXP level increases.
 */

import React, { useEffect } from 'react';
import { Award, Flame, Sparkles, Star, Trophy, X } from 'lucide-react';

export interface LevelUpEvent {
  previousLevel: number;
  newLevel: number;
  xpTotal: number;
  stageName?: string;
}

interface LevelUpCelebrationProps {
  event: LevelUpEvent | null;
  onDismiss: () => void;
}

const SPARK_OFFSETS = [
  { x: -130, y: -90, delay: '0.02s', color: '#00CFFF' },
  { x: 125, y: -95, delay: '0.06s', color: '#FBBF24' },
  { x: -155, y: 15, delay: '0.10s', color: '#75AFFF' },
  { x: 150, y: 20, delay: '0.14s', color: '#34D399' },
  { x: -95, y: 105, delay: '0.08s', color: '#A78BFA' },
  { x: 105, y: 100, delay: '0.12s', color: '#00CFFF' },
  { x: 0, y: -135, delay: '0.04s', color: '#FDE047' },
  { x: -65, y: -120, delay: '0.16s', color: '#38BDF8' },
  { x: 70, y: -125, delay: '0.18s', color: '#F472B6' },
  { x: -115, y: -45, delay: '0.20s', color: '#FBBF24' },
  { x: 120, y: -40, delay: '0.11s', color: '#60A5FA' },
  { x: 0, y: 125, delay: '0.15s', color: '#00CFFF' },
];

export const LevelUpCelebration: React.FC<LevelUpCelebrationProps> = ({ event, onDismiss }) => {
  useEffect(() => {
    if (!event) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onDismiss();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [event, onDismiss]);

  if (!event) return null;

  return (
    <div
      key={`lvl-${event.newLevel}`}
      className="fixed inset-0 z-[90] flex items-center justify-center bg-black/75 p-4 backdrop-blur-md"
      onClick={onDismiss}
      role="dialog"
      aria-modal="true"
      aria-labelledby="level-up-title"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="hp-level-pop relative w-full max-w-md overflow-hidden rounded-3xl border border-[#00CFFF]/50 bg-gradient-to-b from-[#0C2545] via-[#091A30] to-[#06101F] p-8 text-center text-white shadow-[0_0_80px_rgba(0,207,255,0.28)]"
      >
        {/* Burst rings */}
        <div className="hp-level-ring pointer-events-none absolute left-1/2 top-1/3 h-32 w-32 rounded-full border-2 border-[#00CFFF]" />
        <div
          className="hp-level-ring pointer-events-none absolute left-1/2 top-1/3 h-32 w-32 rounded-full border border-amber-300"
          style={{ animationDelay: '0.12s' }}
        />

        {/* Floating sparkles */}
        {SPARK_OFFSETS.map((s, idx) => (
          <div
            key={idx}
            className="hp-level-spark pointer-events-none absolute left-1/2 top-1/3"
            style={
              {
                color: s.color,
                animationDelay: s.delay,
                '--spark-x': `${s.x}px`,
                '--spark-y': `${s.y}px`,
              } as React.CSSProperties
            }
          >
            {idx % 2 === 0 ? <Star className="h-4 w-4 fill-current" /> : <Sparkles className="h-4 w-4" />}
          </div>
        ))}

        <button
          type="button"
          onClick={onDismiss}
          aria-label="Close level up celebration"
          className="absolute right-4 top-4 flex h-8 w-8 items-center justify-center rounded-lg border border-white/15 bg-black/30 text-white/70 hover:text-white"
        >
          <X className="h-4 w-4" />
        </button>

        <div className="relative mx-auto flex h-24 w-24 items-center justify-center rounded-3xl border border-[#00CFFF]/60 bg-gradient-to-br from-[#1677FF] to-[#00CFFF] shadow-[0_0_40px_rgba(0,207,255,0.45)]">
          <Trophy className="h-12 w-12 text-white drop-shadow-lg" />
        </div>

        <div className="mt-5 inline-flex items-center gap-1.5 rounded-lg border border-amber-300/40 bg-amber-400/15 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-amber-300">
          <Flame className="h-3.5 w-3.5" />
          <span>Level Up Achieved</span>
        </div>

        <h2 id="level-up-title" className="mt-3 font-display text-3xl font-bold tracking-tight">
          Level {event.newLevel}!
        </h2>

        <p className="mt-2 text-sm text-white/80">
          You climbed from{' '}
          <span className="font-mono-nums font-bold text-white">Lv. {event.previousLevel}</span>{' '}
          to{' '}
          <span className="font-mono-nums font-bold text-[#00CFFF]">Lv. {event.newLevel}</span>{' '}
          with <span className="font-mono-nums font-semibold text-[#B8E7FF]">{event.xpTotal} HopXP</span>.
        </p>

        {event.stageName && (
          <div className="mt-4 flex items-center justify-center gap-2 rounded-xl border border-[#00CFFF]/30 bg-[#123B68]/50 px-4 py-2.5 text-xs text-[#B8E7FF]">
            <Award className="h-4 w-4 text-[#00CFFF]" />
            <span>
              Current Evolution Stage: <strong className="text-white">{event.stageName}</strong>
            </span>
          </div>
        )}

        <button
          type="button"
          onClick={onDismiss}
          className="mt-6 inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#1677FF] to-[#00CFFF] px-5 text-sm font-bold text-[#06101F] shadow-lg transition-transform hover:scale-[1.02] active:scale-[0.98]"
        >
          <Sparkles className="h-4 w-4" />
          <span>Awesome — Keep Creating</span>
        </button>
      </div>
    </div>
  );
};
