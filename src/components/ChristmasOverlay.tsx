/**
 * @file src/components/ChristmasOverlay.tsx
 * @description Site-wide festive Christmas overlay (falling snow + twinkling garland lights)
 * shown ONLY when an admin/founder enables the Christmas Update in the Staff Dashboard.
 */

import React, { useMemo } from 'react';

interface SnowflakeSpec {
  id: number;
  leftPct: number;
  sizePx: number;
  durationSec: number;
  delaySec: number;
  driftPx: number;
  opacity: number;
}

const BULB_COLORS = ['#ef4444', '#10b981', '#facc15', '#38bdf8', '#fb7185', '#34d399'];

export const ChristmasOverlay: React.FC<{ active: boolean }> = ({ active }) => {
  const flakes = useMemo<SnowflakeSpec[]>(() => {
    const out: SnowflakeSpec[] = [];
    for (let i = 0; i < 34; i += 1) {
      out.push({
        id: i,
        leftPct: (i * 29.7 + 7) % 100,
        sizePx: 3 + (i % 5) * 1.4,
        durationSec: 7 + (i % 6) * 2.1,
        delaySec: -(i * 0.73),
        driftPx: (i % 2 === 0 ? 1 : -1) * (14 + (i % 4) * 9),
        opacity: 0.38 + (i % 4) * 0.14,
      });
    }
    return out;
  }, []);

  if (!active) return null;

  return (
    <div aria-hidden="true" className="pointer-events-none fixed inset-0 z-[35] overflow-hidden">
      {/* Festive Top String Lights Garland */}
      <div className="fixed inset-x-0 top-0 z-[36] flex h-5 items-start justify-around overflow-hidden border-b border-emerald-500/20 bg-gradient-to-b from-[#0b1f1a]/80 to-transparent px-1">
        {Array.from({ length: 24 }).map((_, idx) => {
          const color = BULB_COLORS[idx % BULB_COLORS.length];
          return (
            <div key={idx} className="flex flex-col items-center">
              <div className="h-1 w-0.5 bg-emerald-950" />
              <div
                className="hp-bulb-twinkle h-2.5 w-2.5 rounded-full"
                style={{
                  backgroundColor: color,
                  boxShadow: `0 0 8px 2px ${color}`,
                  animationDelay: `${(idx % 6) * 0.28}s`,
                }}
              />
            </div>
          );
        })}
      </div>

      {/* Pure-CSS Falling Snow */}
      {flakes.map((f) => (
        <span
          key={f.id}
          className="hp-snow-flake absolute top-0 rounded-full bg-white shadow-[0_0_6px_rgba(255,255,255,0.85)]"
          style={
            {
              left: `${f.leftPct}%`,
              width: `${f.sizePx}px`,
              height: `${f.sizePx}px`,
              animationDuration: `${f.durationSec}s`,
              animationDelay: `${f.delaySec}s`,
              '--snow-drift': `${f.driftPx}px`,
              '--snow-opacity': String(f.opacity),
            } as React.CSSProperties
          }
        />
      ))}

      {/* Subtle corner festive accent ribbon */}
      <div className="fixed bottom-16 right-3 hidden items-center gap-1.5 rounded-full border border-emerald-400/40 bg-gradient-to-r from-[#b91c1c]/90 to-[#047857]/90 px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-white shadow-lg backdrop-blur-sm sm:flex lg:bottom-4">
        <span>Christmas Event Live</span>
      </div>
    </div>
  );
};
