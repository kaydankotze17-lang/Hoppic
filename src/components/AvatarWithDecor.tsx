/**
 * @file src/components/AvatarWithDecor.tsx
 * @description Renders a user avatar framed with genuinely rich, layered animated SVG
 * avatar decorations from the HopStore catalog (halos, crowns, sakura petals, lightning arcs,
 * galaxy orbits, dragon horns, flame auras, cyber visors, crystal tiaras, koi swirls, comet trails,
 * neon headsets, lotus blooms, arcane runes, phoenix crests, and frost wreaths).
 */

import React, { useId } from 'react';
import { getStoreItemById, type StoreItem } from '../shared/storeCatalog';

export type AvatarDecorSize = 'xs' | 'sm' | 'md' | 'lg' | 'xl';

const SIZE_MAP: Record<AvatarDecorSize, { wrapper: string; avatar: string; text: string }> = {
  xs: { wrapper: 'h-9 w-9', avatar: 'h-7 w-7', text: 'text-[10px]' },
  sm: { wrapper: 'h-12 w-12', avatar: 'h-9 w-9', text: 'text-xs' },
  md: { wrapper: 'h-16 w-16', avatar: 'h-12 w-12', text: 'text-sm' },
  lg: { wrapper: 'h-28 w-28', avatar: 'h-20 w-20', text: 'text-xl' },
  xl: { wrapper: 'h-36 w-36', avatar: 'h-24 w-24', text: 'text-2xl' },
};

interface AvatarDecorSvgProps {
  item: StoreItem;
  className?: string;
}

export const AvatarDecorSvg: React.FC<AvatarDecorSvgProps> = ({ item, className = '' }) => {
  const uid = useId().replace(/:/g, '');
  const gradId = `hp-dec-g-${uid}`;
  const glowId = `hp-dec-f-${uid}`;
  const p = item.primaryHex;
  const s = item.secondaryHex;
  const a = item.accentHex;
  const animClass =
    item.animation === 'spin'
      ? 'hp-decor-spin'
      : item.animation === 'float'
      ? 'hp-decor-float'
      : item.animation === 'pulse'
      ? 'hp-decor-pulse'
      : 'hp-decor-pulse';

  return (
    <svg
      viewBox="0 0 140 140"
      fill="none"
      aria-hidden="true"
      className={`pointer-events-none select-none ${className}`}
    >
      <defs>
        <linearGradient id={gradId} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor={a} />
          <stop offset="48%" stopColor={p} />
          <stop offset="100%" stopColor={s} />
        </linearGradient>
        <filter id={glowId} x="-35%" y="-35%" width="170%" height="170%">
          <feGaussianBlur stdDeviation="2.6" result="b" />
          <feMerge>
            <feMergeNode in="b" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
      </defs>

      {/* Shared soft rim glow */}
      <circle cx="70" cy="70" r="49" stroke={`url(#${gradId})`} strokeWidth="2.4" opacity="0.55" />

      {item.styleKey === 'halo' && (
        <g className={animClass} filter={`url(#${glowId})`}>
          <ellipse cx="70" cy="18" rx="34" ry="8.5" stroke={`url(#${gradId})`} strokeWidth="4.2" />
          <ellipse cx="70" cy="18" rx="28" ry="5.5" stroke={a} strokeWidth="1.2" opacity="0.9" />
          <path d="M22 46 Q18 70 22 94" stroke={p} strokeWidth="2.5" strokeLinecap="round" opacity="0.7" />
          <path d="M118 46 Q122 70 118 94" stroke={p} strokeWidth="2.5" strokeLinecap="round" opacity="0.7" />
          <circle cx="33" cy="20" r="2.6" fill={a} />
          <circle cx="107" cy="20" r="2.6" fill={a} />
          <path d="M70 4 L72 9 L77 10 L72 11 L70 16 L68 11 L63 10 L68 9 Z" fill={a} />
          <circle cx="70" cy="120" r="3" fill={p} />
          <path d="M40 118 Q70 128 100 118" stroke={`url(#${gradId})`} strokeWidth="2.2" strokeLinecap="round" />
        </g>
      )}

      {item.styleKey === 'crown' && (
        <g className={animClass} filter={`url(#${glowId})`}>
          <circle cx="70" cy="70" r="49.5" stroke={`url(#${gradId})`} strokeWidth="2.6" strokeDasharray="12 5" opacity="0.88" />
          {/* Sleek low-profile royal crown hugging top arc */}
          <path
            d="M46 27 Q70 33 94 27 L91 14 L80 22 L70 8 L60 22 L49 14 Z"
            fill={`url(#${gradId})`}
            stroke={a}
            strokeWidth="1.2"
            strokeLinejoin="round"
          />
          <path d="M47 26 Q70 31.5 93 26" stroke={a} strokeWidth="1.2" opacity="0.8" fill="none" />
          <circle cx="70" cy="21.5" r="2.2" fill="#FFFFFF" opacity="0.95" />
          <circle cx="57" cy="23.5" r="1.4" fill={a} />
          <circle cx="83" cy="23.5" r="1.4" fill={a} />
          <circle cx="70" cy="7.5" r="1.8" fill="#FFFFFF" />
          <circle cx="49" cy="13.5" r="1.5" fill={a} />
          <circle cx="91" cy="13.5" r="1.5" fill={a} />
          <path d="M56 118.5 Q70 124 84 118.5" stroke={`url(#${gradId})`} strokeWidth="2.4" strokeLinecap="round" fill="none" />
        </g>
      )}

      {item.styleKey === 'sakura' && (
        <g className="hp-decor-spin" filter={`url(#${glowId})`}>
          <circle cx="70" cy="70" r="51" stroke={p} strokeWidth="2.8" strokeDasharray="14 6" opacity="0.75" />
          {[0, 45, 90, 135, 180, 225, 270, 315].map((deg) => (
            <g key={deg} transform={`rotate(${deg} 70 70)`}>
              <path
                d="M70 11 C78 14, 79 24, 70 28 C61 24, 62 14, 70 11 Z"
                fill={deg % 90 === 0 ? p : s}
                stroke={a}
                strokeWidth="0.9"
              />
              <circle cx="70" cy="18" r="2" fill={a} />
            </g>
          ))}
          {[22, 112, 202, 292].map((deg) => (
            <g key={`p-${deg}`} transform={`rotate(${deg} 70 70)`}>
              <ellipse cx="70" cy="9" rx="4.2" ry="2.2" fill={a} opacity="0.9" />
            </g>
          ))}
        </g>
      )}

      {item.styleKey === 'lightning' && (
        <g className={animClass} filter={`url(#${glowId})`}>
          <circle cx="70" cy="70" r="50" stroke={p} strokeWidth="3.5" />
          <circle cx="70" cy="70" r="55" stroke={s} strokeWidth="1.2" strokeDasharray="6 9" opacity="0.8" />
          {[
            'M70 6 L64 20 L73 22 L66 36',
            'M134 70 L118 64 L116 74 L102 68',
            'M70 134 L76 120 L67 118 L74 104',
            'M6 70 L22 76 L24 66 L38 72',
            'M114 24 L102 32 L107 38 L96 44',
            'M26 116 L38 108 L33 102 L44 96',
          ].map((d, idx) => (
            <path
              key={idx}
              d={d}
              stroke={idx % 2 === 0 ? a : p}
              strokeWidth="2.8"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          ))}
        </g>
      )}

      {item.styleKey === 'galaxy' && (
        <g filter={`url(#${glowId})`}>
          <ellipse
            cx="70"
            cy="70"
            rx="62"
            ry="21"
            transform="rotate(-24 70 70)"
            stroke={`url(#${gradId})`}
            strokeWidth="3.2"
          />
          <ellipse
            cx="70"
            cy="70"
            rx="58"
            ry="15"
            transform="rotate(28 70 70)"
            stroke={s}
            strokeWidth="1.6"
            strokeDasharray="6 5"
            opacity="0.85"
          />
          <g className="hp-decor-spin">
            <circle cx="70" cy="14" r="5.5" fill={a} />
            <circle cx="70" cy="14" r="9" stroke={p} strokeWidth="1.2" opacity="0.7" />
            <circle cx="119" cy="96" r="3.6" fill={p} />
            <circle cx="22" cy="96" r="3" fill={s} />
            <path d="M108 26 L110 31 L115 33 L110 35 L108 40 L106 35 L101 33 L106 31 Z" fill={a} />
          </g>
        </g>
      )}

      {item.styleKey === 'horns' && (
        <g className={animClass} filter={`url(#${glowId})`}>
          <path
            d="M44 35 C30 28, 22 14, 28 6 C35 16, 44 21, 52 25 Z"
            fill={`url(#${gradId})`}
            stroke={a}
            strokeWidth="1.4"
          />
          <path
            d="M96 35 C110 28, 118 14, 112 6 C105 16, 96 21, 88 25 Z"
            fill={`url(#${gradId})`}
            stroke={a}
            strokeWidth="1.4"
          />
          <circle cx="70" cy="70" r="50" stroke={`url(#${gradId})`} strokeWidth="4" />
          <path d="M52 120 L70 132 L88 120" stroke={p} strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" />
          <circle cx="70" cy="126" r="2.8" fill={a} />
        </g>
      )}

      {item.styleKey === 'flames' && (
        <g className={animClass} filter={`url(#${glowId})`}>
          <circle cx="70" cy="70" r="49" stroke={`url(#${gradId})`} strokeWidth="4.2" />
          {[0, 30, 60, 90, 120, 150, 180, 210, 240, 270, 300, 330].map((deg, idx) => (
            <g key={deg} transform={`rotate(${deg} 70 70)`}>
              <path
                d={
                  idx % 2 === 0
                    ? 'M70 4 C76 12, 75 20, 70 25 C65 20, 64 12, 70 4 Z'
                    : 'M70 10 C74 16, 73 22, 70 26 C67 22, 66 16, 70 10 Z'
                }
                fill={idx % 2 === 0 ? p : s}
                opacity="0.92"
              />
            </g>
          ))}
          <circle cx="70" cy="70" r="54" stroke={a} strokeWidth="1" strokeDasharray="3 10" opacity="0.65" />
        </g>
      )}

      {item.styleKey === 'visor' && (
        <g className={animClass} filter={`url(#${glowId})`}>
          <rect
            x="16"
            y="50"
            width="108"
            height="12"
            rx="6"
            fill="none"
            stroke={`url(#${gradId})`}
            strokeWidth="2.8"
          />
          <circle cx="70" cy="70" r="51" stroke={p} strokeWidth="3.2" strokeDasharray="24 8" />
          <path d="M12 68 H24 M116 68 H128 M70 10 V22 M70 118 V130" stroke={a} strokeWidth="3" strokeLinecap="round" />
          <path d="M26 26 L36 36 M114 26 L104 36 M26 114 L36 104 M114 114 L104 104" stroke={s} strokeWidth="2.2" strokeLinecap="round" />
          <circle cx="24" cy="56" r="2.6" fill={a} />
          <circle cx="116" cy="56" r="2.6" fill={a} />
        </g>
      )}

      {item.styleKey === 'crystal' && (
        <g className={animClass} filter={`url(#${glowId})`}>
          <circle cx="70" cy="70" r="50" stroke={`url(#${gradId})`} strokeWidth="2.8" />
          {[0, 60, 120, 180, 240, 300].map((deg) => (
            <g key={deg} transform={`rotate(${deg} 70 70)`}>
              <polygon points="70,6 76,20 70,28 64,20" fill={`url(#${gradId})`} stroke={a} strokeWidth="1" />
            </g>
          ))}
          <polygon points="70,13 73,20 70,25 67,20" fill={a} opacity="0.95" />
        </g>
      )}

      {item.styleKey === 'koi' && (
        <g className="hp-decor-spin" filter={`url(#${glowId})`}>
          <path d="M70 16 A54 54 0 0 1 124 70" stroke={p} strokeWidth="7" strokeLinecap="round" />
          <path d="M70 124 A54 54 0 0 1 16 70" stroke={s} strokeWidth="7" strokeLinecap="round" />
          <circle cx="124" cy="70" r="5.5" fill={a} />
          <circle cx="16" cy="70" r="5.5" fill={a} />
          <circle cx="126" cy="68" r="1.4" fill="#071426" />
          <circle cx="14" cy="72" r="1.4" fill="#071426" />
          <path d="M124 76 L133 82 L121 84 Z" fill={p} />
          <path d="M16 64 L7 58 L19 56 Z" fill={s} />
        </g>
      )}

      {item.styleKey === 'comet' && (
        <g className="hp-decor-spin" filter={`url(#${glowId})`}>
          <path d="M70 14 A56 56 0 1 1 20 96" stroke={`url(#${gradId})`} strokeWidth="4.6" strokeLinecap="round" />
          <circle cx="70" cy="14" r="6" fill={a} />
          <path d="M70 4 L72.5 11.5 L80 14 L72.5 16.5 L70 24 L67.5 16.5 L60 14 L67.5 11.5 Z" fill={a} />
          <circle cx="118" cy="48" r="2.2" fill={p} />
          <circle cx="112" cy="108" r="2.6" fill={a} />
          <circle cx="48" cy="122" r="2" fill={s} />
        </g>
      )}

      {item.styleKey === 'headset' && (
        <g className={animClass} filter={`url(#${glowId})`}>
          <path d="M19 72 A51 51 0 0 1 121 72" stroke={`url(#${gradId})`} strokeWidth="6.5" strokeLinecap="round" />
          <rect x="10" y="57" width="13" height="28" rx="6" fill={p} stroke={a} strokeWidth="1.6" />
          <rect x="117" y="57" width="13" height="28" rx="6" fill={p} stroke={a} strokeWidth="1.6" />
          <path d="M22 86 Q28 112 58 118" stroke={s} strokeWidth="3.2" strokeLinecap="round" />
          <circle cx="62" cy="118" r="4.2" fill={a} />
          <circle cx="16.5" cy="71" r="2.5" fill={a} />
          <circle cx="123.5" cy="71" r="2.5" fill={a} />
        </g>
      )}

      {item.styleKey === 'lotus' && (
        <g className={animClass} filter={`url(#${glowId})`}>
          <circle cx="70" cy="70" r="50" stroke={p} strokeWidth="2.8" />
          <path d="M70 108 C56 124, 34 116, 38 98 C50 106, 62 106, 70 108 Z" fill={s} stroke={a} strokeWidth="1" />
          <path d="M70 108 C84 124, 106 116, 102 98 C90 106, 78 106, 70 108 Z" fill={s} stroke={a} strokeWidth="1" />
          <path d="M70 112 C62 128, 70 135, 70 135 C70 135, 78 128, 70 112 Z" fill={p} stroke={a} strokeWidth="1.2" />
          <path d="M56 22 Q70 6 84 22" stroke={a} strokeWidth="2.4" strokeLinecap="round" />
          <circle cx="70" cy="11" r="3.2" fill={a} />
        </g>
      )}

      {item.styleKey === 'rune' && (
        <g className="hp-decor-spin" filter={`url(#${glowId})`}>
          <circle cx="70" cy="70" r="52" stroke={p} strokeWidth="2" />
          <circle cx="70" cy="70" r="58" stroke={s} strokeWidth="1.6" strokeDasharray="3 6" />
          {[0, 45, 90, 135, 180, 225, 270, 315].map((deg) => (
            <g key={deg} transform={`rotate(${deg} 70 70)`}>
              <path d="M68 12 L72 12 L70 19 Z" fill={a} />
              <circle cx="70" cy="24" r="1.4" fill={p} />
            </g>
          ))}
        </g>
      )}

      {item.styleKey === 'phoenix' && (
        <g className={animClass} filter={`url(#${glowId})`}>
          <circle cx="70" cy="70" r="49" stroke={`url(#${gradId})`} strokeWidth="3.2" />
          <path d="M22 72 C6 54, 10 26, 30 20 C24 38, 30 52, 42 60" fill={p} opacity="0.88" stroke={a} strokeWidth="1.1" />
          <path d="M118 72 C134 54, 130 26, 110 20 C116 38, 110 52, 98 60" fill={p} opacity="0.88" stroke={a} strokeWidth="1.1" />
          <path d="M70 8 L78 24 L70 19 L62 24 Z" fill={a} />
          <path d="M52 120 Q70 134 88 120" stroke={s} strokeWidth="3" strokeLinecap="round" />
        </g>
      )}

      {item.styleKey === 'frost' && (
        <g className="hp-decor-spin" filter={`url(#${glowId})`}>
          <circle cx="70" cy="70" r="50" stroke={`url(#${gradId})`} strokeWidth="2.8" />
          {[0, 60, 120, 180, 240, 300].map((deg) => (
            <g key={deg} transform={`rotate(${deg} 70 70)`}>
              <path d="M70 8 V24 M64 14 L70 18 L76 14 M66 10 L70 13 L74 10" stroke={a} strokeWidth="1.8" strokeLinecap="round" />
            </g>
          ))}
        </g>
      )}

      {item.styleKey === 'cyber_wings' && (
        <g className={animClass} filter={`url(#${glowId})`}>
          <path d="M22 66 L4 44 L18 50 L10 34 L28 48 L30 62 Z" fill={`url(#${gradId})`} stroke={a} strokeWidth="1.2" />
          <path d="M118 66 L136 44 L122 50 L130 34 L112 48 L110 62 Z" fill={`url(#${gradId})`} stroke={a} strokeWidth="1.2" />
          <path d="M22 76 L6 82 L20 88 L12 98 L30 88 Z" fill={s} stroke={p} strokeWidth="1" />
          <path d="M118 76 L134 82 L120 88 L128 98 L110 88 Z" fill={s} stroke={p} strokeWidth="1" />
          <circle cx="70" cy="70" r="50" stroke={`url(#${gradId})`} strokeWidth="2.8" strokeDasharray="18 6" />
        </g>
      )}

      {item.styleKey === 'samurai_crest' && (
        <g className={animClass} filter={`url(#${glowId})`}>
          <path d="M36 28 Q70 2 104 28 Q70 16 36 28 Z" fill={`url(#${gradId})`} stroke={a} strokeWidth="1.4" />
          <path d="M70 6 L75 20 L70 25 L65 20 Z" fill={a} />
          <path d="M24 38 L10 100 L18 102 L29 44 Z" fill={s} stroke={p} strokeWidth="1.1" />
          <path d="M116 38 L130 100 L122 102 L111 44 Z" fill={s} stroke={p} strokeWidth="1.1" />
          <circle cx="70" cy="70" r="50" stroke={p} strokeWidth="2.8" />
        </g>
      )}

      {item.styleKey === 'neko_ears' && (
        <g className={animClass} filter={`url(#${glowId})`}>
          <path d="M28 42 L24 10 L52 28 Z" fill={`url(#${gradId})`} stroke={a} strokeWidth="1.8" strokeLinejoin="round" />
          <path d="M32 36 L30 19 L45 29 Z" fill="#FF7EB6" opacity="0.85" />
          <path d="M112 42 L116 10 L88 28 Z" fill={`url(#${gradId})`} stroke={a} strokeWidth="1.8" strokeLinejoin="round" />
          <path d="M108 36 L110 19 L95 29 Z" fill="#FF7EB6" opacity="0.85" />
          <path d="M14 78 L26 82 M14 88 L26 86 M126 78 L114 82 M126 88 L114 86" stroke={a} strokeWidth="2" strokeLinecap="round" />
          <circle cx="70" cy="70" r="50" stroke={p} strokeWidth="3" />
        </g>
      )}

      {item.styleKey === 'vinyl_disc' && (
        <g className="hp-decor-spin" filter={`url(#${glowId})`}>
          <circle cx="70" cy="70" r="56" stroke="#0f172a" strokeWidth="10" />
          <circle cx="70" cy="70" r="59" stroke={p} strokeWidth="1.6" />
          <circle cx="70" cy="70" r="53" stroke={a} strokeWidth="0.9" strokeDasharray="16 12" opacity="0.7" />
          <circle cx="70" cy="70" r="56" stroke={s} strokeWidth="1.2" strokeDasharray="28 18" opacity="0.6" />
          <rect x="114" y="18" width="4" height="44" rx="2" fill={a} transform="rotate(24 116 40)" />
        </g>
      )}

      {/* === SUPER SCARY HORROR ARCHETYPES === */}
      {item.styleKey === 'skull_crown' && (
        <g className={animClass} filter={`url(#${glowId})`}>
          <circle cx="70" cy="70" r="51" stroke={p} strokeWidth="3.5" strokeDasharray="8 3" />
          {/* Three grinning skulls on bone spikes */}
          {[42, 70, 98].map((cx, i) => {
            const cy = i === 1 ? 18 : 26;
            const sc = i === 1 ? 1.15 : 0.85;
            return (
              <g key={cx} transform={`translate(${cx} ${cy}) scale(${sc})`}>
                <path d="M-9 -2 C-9 -12, 9 -12, 9 -2 C9 4, 6 6, 5 10 H-5 C-6 6, -9 4, -9 -2 Z" fill="#E5E7EB" stroke={p} strokeWidth="1.4" />
                <circle cx="-3.5" cy="-1" r="2.2" fill="#09090b" />
                <circle cx="3.5" cy="-1" r="2.2" fill="#09090b" />
                <circle cx="-3.5" cy="-1" r="0.9" fill={p} />
                <circle cx="3.5" cy="-1" r="0.9" fill={p} />
                <path d="M-1.2 4 L0 2 L1.2 4 Z" fill="#09090b" />
                <path d="M-3 7 V10 M0 7 V10 M3 7 V10" stroke="#09090b" strokeWidth="1" />
              </g>
            );
          })}
          <path d="M18 82 L8 78 L16 90 M122 82 L132 78 L124 90" stroke="#E5E7EB" strokeWidth="2.4" strokeLinecap="round" />
        </g>
      )}

      {item.styleKey === 'blood_moon' && (
        <g className={animClass} filter={`url(#${glowId})`}>
          <circle cx="70" cy="70" r="52" stroke="#991B1B" strokeWidth="5" />
          <circle cx="70" cy="70" r="55" stroke={p} strokeWidth="1.5" opacity="0.85" />
          <path d="M26 24 C16 42, 16 98, 28 112" stroke="#DC2626" strokeWidth="4" strokeLinecap="round" opacity="0.8" />
          {/* Dripping blood streaks */}
          {[32, 46, 62, 78, 94, 108].map((x, idx) => (
            <g key={x}>
              <path
                d={`M${x} ${idx % 2 === 0 ? 116 : 112} V${126 + (idx % 3) * 5}`}
                stroke={idx % 2 === 0 ? '#DC2626' : '#7F1D1D'}
                strokeWidth="3.6"
                strokeLinecap="round"
              />
              <circle cx={x} cy={127 + (idx % 3) * 5} r="2.2" fill="#EF4444" />
            </g>
          ))}
          <circle cx="70" cy="18" r="8" fill="#7F1D1D" stroke="#FCA5A5" strokeWidth="1.2" />
          <circle cx="67" cy="16" r="4" fill="#DC2626" opacity="0.8" />
        </g>
      )}

      {item.styleKey === 'reaper_scythe' && (
        <g className={animClass} filter={`url(#${glowId})`}>
          <path d="M20 124 L38 14" stroke="#CBD5E1" strokeWidth="3.5" strokeLinecap="round" />
          <path d="M36 14 C64 4, 96 10, 118 28 C94 22, 66 22, 38 30 Z" fill="#94A3B8" stroke={p} strokeWidth="1.6" />
          <path d="M120 124 L102 14" stroke="#CBD5E1" strokeWidth="3.5" strokeLinecap="round" />
          <path d="M104 14 C76 4, 44 10, 22 28 C46 22, 74 22, 102 30 Z" fill="#64748B" stroke={p} strokeWidth="1.6" />
          <circle cx="70" cy="70" r="50" stroke={p} strokeWidth="2.8" strokeDasharray="10 5" />
        </g>
      )}

      {item.styleKey === 'spider_web' && (
        <g filter={`url(#${glowId})`}>
          <g opacity="0.92">
            {[0, 45, 90, 135].map((deg) => (
              <line key={deg} x1="12" y1="70" x2="128" y2="70" stroke={a} strokeWidth="1.1" transform={`rotate(${deg} 70 70)`} />
            ))}
            <circle cx="70" cy="70" r="52" stroke={a} strokeWidth="1.3" strokeDasharray="7 4" />
            <circle cx="70" cy="70" r="59" stroke={p} strokeWidth="1.1" strokeDasharray="10 7" />
          </g>
          {/* Creeping spider */}
          <g className="hp-decor-float" transform="translate(106 30)">
            <line x1="0" y1="-26" x2="0" y2="0" stroke={a} strokeWidth="1" />
            <ellipse cx="0" cy="4" rx="5.5" ry="7" fill="#09090b" stroke={p} strokeWidth="1.2" />
            <circle cx="-2" cy="1" r="1.2" fill="#EF4444" />
            <circle cx="2" cy="1" r="1.2" fill="#EF4444" />
            <path d="M-5 2 L-11 -2 M-5 5 L-12 6 M-4 8 L-10 13 M5 2 L11 -2 M5 5 L12 6 M4 8 L10 13" stroke={p} strokeWidth="1.4" strokeLinecap="round" />
          </g>
        </g>
      )}

      {item.styleKey === 'demon_eyes' && (
        <g className={animClass} filter={`url(#${glowId})`}>
          <circle cx="70" cy="70" r="52" stroke="#09090b" strokeWidth="6" />
          <circle cx="70" cy="70" r="52" stroke={p} strokeWidth="1.8" strokeDasharray="6 6" />
          {[
            { x: 40, y: 18, r: -14 },
            { x: 100, y: 18, r: 14 },
            { x: 18, y: 58, r: -8 },
            { x: 122, y: 58, r: 8 },
            { x: 46, y: 122, r: 12 },
            { x: 94, y: 122, r: -12 },
          ].map((e, i) => (
            <g key={i} transform={`translate(${e.x} ${e.y}) rotate(${e.r})`}>
              <path d="M-11 0 Q0 -8 11 0 Q0 8 -11 0 Z" fill="#09090b" stroke={p} strokeWidth="1.3" />
              <ellipse cx="0" cy="0" rx="2.2" ry="4.4" fill={p === '#09090b' ? '#EF4444' : p} />
              <circle cx="0" cy="0" r="1.2" fill="#FFFFFF" />
            </g>
          ))}
        </g>
      )}

      {item.styleKey === 'ghost_wisp' && (
        <g className="hp-decor-float" filter={`url(#${glowId})`}>
          <circle cx="70" cy="70" r="50" stroke={a} strokeWidth="2" strokeDasharray="12 8" opacity="0.65" />
          {[
            { x: 24, y: 40, s: 1 },
            { x: 116, y: 48, s: 0.9 },
            { x: 70, y: 122, s: 0.85 },
          ].map((g, i) => (
            <g key={i} transform={`translate(${g.x} ${g.y}) scale(${g.s})`}>
              <path d="M-9 2 C-9 -12, 9 -12, 9 2 V12 L5 8 L0 13 L-5 8 L-9 12 Z" fill={a} opacity="0.92" stroke={p} strokeWidth="1.1" />
              <ellipse cx="-3" cy="-2" rx="1.8" ry="2.8" fill="#09090b" />
              <ellipse cx="3" cy="-2" rx="1.8" ry="2.8" fill="#09090b" />
              <ellipse cx="0" cy="4" rx="2.6" ry="3.2" fill="#09090b" />
            </g>
          ))}
        </g>
      )}

      {item.styleKey === 'stitch_mask' && (
        <g className={animClass} filter={`url(#${glowId})`}>
          <circle cx="70" cy="70" r="51" stroke={s} strokeWidth="5" />
          <circle cx="70" cy="70" r="51" stroke={p} strokeWidth="2" strokeDasharray="4 6" />
          {/* Stitched X eyes */}
          <path d="M22 24 L34 36 M34 24 L22 36" stroke={p} strokeWidth="3.5" strokeLinecap="round" />
          <path d="M106 24 L118 36 M118 24 L106 36" stroke={p} strokeWidth="3.5" strokeLinecap="round" />
          {/* Jagged stitched grin across bottom */}
          <path d="M36 116 Q70 132 104 116" stroke={a} strokeWidth="3.2" strokeLinecap="round" />
          {[46, 58, 70, 82, 94].map((x) => (
            <line key={x} x1={x} y1="115" x2={x} y2="128" stroke={p} strokeWidth="2.4" strokeLinecap="round" />
          ))}
        </g>
      )}

      {item.styleKey === 'glitch_corrupt' && (
        <g className="hp-decor-pulse" filter={`url(#${glowId})`}>
          <circle cx="67" cy="70" r="50" stroke="#EF4444" strokeWidth="3" strokeDasharray="24 8 6 4" opacity="0.9" />
          <circle cx="73" cy="70" r="50" stroke="#06B6D4" strokeWidth="3" strokeDasharray="16 12 8 6" opacity="0.9" />
          <rect x="6" y="42" width="26" height="5" fill="#EF4444" opacity="0.85" />
          <rect x="108" y="88" width="28" height="6" fill="#06B6D4" opacity="0.85" />
          <rect x="18" y="106" width="38" height="4" fill="#A855F7" opacity="0.8" />
          <rect x="86" y="20" width="32" height="5" fill="#EF4444" opacity="0.85" />
          <rect x="26" y="16" width="18" height="3" fill="#FFFFFF" opacity="0.9" />
        </g>
      )}

      {item.styleKey === 'abyss_tentacles' && (
        <g className="hp-decor-float" filter={`url(#${glowId})`}>
          <path d="M26 112 C4 92, 6 56, 22 44 C18 68, 22 86, 36 98" fill="#09090b" stroke={p} strokeWidth="2.2" />
          <path d="M114 112 C136 92, 134 56, 118 44 C122 68, 118 86, 104 98" fill="#09090b" stroke={p} strokeWidth="2.2" />
          <path d="M40 122 C28 134, 16 122, 12 108" stroke={p} strokeWidth="5" strokeLinecap="round" fill="none" />
          <path d="M100 122 C112 134, 124 122, 128 108" stroke={p} strokeWidth="5" strokeLinecap="round" fill="none" />
          {[14, 18, 24, 116, 122, 126].map((x, i) => (
            <circle key={i} cx={x} cy={58 + (i % 3) * 14} r="2" fill={a} />
          ))}
        </g>
      )}

      {item.styleKey === 'razor_halo' && (
        <g className="hp-decor-spin" filter={`url(#${glowId})`}>
          <circle cx="70" cy="70" r="50" stroke="#94A3B8" strokeWidth="4" />
          {[0, 30, 60, 90, 120, 150, 180, 210, 240, 270, 300, 330].map((deg) => (
            <g key={deg} transform={`rotate(${deg} 70 70)`}>
              <polygon points="70,4 78,20 66,20" fill="#CBD5E1" stroke={p} strokeWidth="1.2" />
            </g>
          ))}
        </g>
      )}

      {item.styleKey === 'bone_cage' && (
        <g className={animClass} filter={`url(#${glowId})`}>
          <circle cx="70" cy="70" r="51" stroke={s} strokeWidth="2.5" />
          {[42, 62, 82, 102].map((y) => (
            <g key={y}>
              <path d={`M18 ${y} C26 ${y - 6}, 32 ${y + 4}, 24 ${y + 10}`} stroke="#E5E7EB" strokeWidth="4.2" strokeLinecap="round" fill="none" />
              <path d={`M122 ${y} C114 ${y - 6}, 108 ${y + 4}, 116 ${y + 10}`} stroke="#E5E7EB" strokeWidth="4.2" strokeLinecap="round" fill="none" />
            </g>
          ))}
          <path d="M52 122 L70 132 L88 122" stroke="#E5E7EB" strokeWidth="3.8" strokeLinecap="round" />
        </g>
      )}

      {item.styleKey === 'crypt_hands' && (
        <g className="hp-decor-float" filter={`url(#${glowId})`}>
          {/* Left clawing hand */}
          <path d="M10 100 L14 78 M16 96 L20 66 M23 94 L29 68 M30 98 L36 78" stroke="#CBD5E1" strokeWidth="4" strokeLinecap="round" />
          <path d="M10 102 Q22 114 34 102" fill="#94A3B8" stroke={p} strokeWidth="1.4" />
          {/* Right clawing hand */}
          <path d="M130 100 L126 78 M124 96 L120 66 M117 94 L111 68 M110 98 L104 78" stroke="#CBD5E1" strokeWidth="4" strokeLinecap="round" />
          <path d="M130 102 Q118 114 106 102" fill="#94A3B8" stroke={p} strokeWidth="1.4" />
          <circle cx="70" cy="70" r="50" stroke={p} strokeWidth="2.8" strokeDasharray="10 4" />
        </g>
      )}

      {/* === SEASONAL CHRISTMAS ARCHETYPES === */}
      {item.styleKey === 'santa_hat' && (
        <g className="hp-decor-float" filter={`url(#${glowId})`}>
          <circle cx="70" cy="70" r="49.5" stroke="#15803D" strokeWidth="2.8" opacity="0.9" />
          {/* Tilted velvet cap draping cleanly along upper-right curve */}
          <path
            d="M36 33 C44 10, 74 4, 96 18 C108 26, 114 38, 113 48 C104 40, 96 30, 86 27 C69 22, 50 25, 36 33 Z"
            fill="#DC2626"
            stroke="#991B1B"
            strokeWidth="1.2"
            strokeLinejoin="round"
          />
          {/* Subtle velvet highlight fold */}
          <path
            d="M49 23 C62 12, 82 11, 95 21"
            stroke="#FCA5A5"
            strokeWidth="1.6"
            strokeLinecap="round"
            opacity="0.45"
            fill="none"
          />
          {/* Curved fluffy brim following avatar curvature */}
          <path
            d="M33 34 C48 22, 80 20, 97 29 C100 31, 98 37, 94 37 C79 30, 52 31, 36 40 C32 42, 30 37, 33 34 Z"
            fill="#F8FAFC"
            stroke="#E2E8F0"
            strokeWidth="1"
          />
          {/* Soft pom-pom resting naturally at tip */}
          <circle cx="114" cy="49" r="6.5" fill="#F8FAFC" stroke="#CBD5E1" strokeWidth="1" />
          <circle cx="112" cy="47" r="2.2" fill="#FFFFFF" opacity="0.9" />
          <circle cx="70" cy="119.5" r="2.8" fill="#FACC15" />
        </g>
      )}

      {item.styleKey === 'candy_cane' && (
        <g className="hp-decor-spin" filter={`url(#${glowId})`}>
          <circle cx="70" cy="70" r="51" stroke="#FFFFFF" strokeWidth="5.2" />
          <circle cx="70" cy="70" r="51" stroke="#EF4444" strokeWidth="5.2" strokeDasharray="10 10" />
          <circle cx="70" cy="70" r="54.5" stroke="#FDE047" strokeWidth="1" strokeDasharray="3 12" opacity="0.85" />
        </g>
      )}

      {item.styleKey === 'elf_bells' && (
        <g className="hp-decor-float" filter={`url(#${glowId})`}>
          <circle cx="70" cy="70" r="49.5" stroke="#16A34A" strokeWidth="2.8" />
          {/* Curved holly bow resting lightly on top */}
          <path
            d="M46 25 C54 12, 64 14, 70 22 C76 14, 86 12, 94 25 C84 26, 76 25, 70 23 C64 25, 56 26, 46 25 Z"
            fill="#DC2626"
            stroke="#FCA5A5"
            strokeWidth="0.9"
          />
          <circle cx="57" cy="27" r="6.5" fill="#FACC15" stroke="#B45309" strokeWidth="1.1" />
          <circle cx="83" cy="27" r="6.5" fill="#FACC15" stroke="#B45309" strokeWidth="1.1" />
          <circle cx="57" cy="28.5" r="1.5" fill="#78350F" />
          <circle cx="83" cy="28.5" r="1.5" fill="#78350F" />
          <circle cx="70" cy="22" r="3.4" fill="#EF4444" stroke="#FEF08A" strokeWidth="0.9" />
        </g>
      )}

      {item.styleKey === 'winter_garland' && (
        <g className="hp-decor-pulse" filter={`url(#${glowId})`}>
          <circle cx="70" cy="70" r="51" stroke="#15803D" strokeWidth="7" strokeDasharray="12 4" />
          {[0, 45, 90, 135, 180, 225, 270, 315].map((deg, idx) => (
            <g key={deg} transform={`rotate(${deg} 70 70)`}>
              <circle
                cx="70"
                cy="18"
                r="4.2"
                fill={['#EF4444', '#FACC15', '#38BDF8', '#FFFFFF'][idx % 4]}
                stroke="#09090b"
                strokeWidth="0.9"
              />
            </g>
          ))}
        </g>
      )}

      {/* Discord-Shop-Style Flagship Animated Frames */}
      {item.styleKey === 'cat_ears_neon' && (
        <g className="hp-decor-float" filter={`url(#${glowId})`}>
          {/* Outer glowing band */}
          <path d="M22 66 Q22 18 70 18 Q118 18 118 66" stroke={`url(#${gradId})`} strokeWidth="5.5" strokeLinecap="round" />
          {/* Left neon cat ear */}
          <path d="M28 42 L21 10 L51 28 Z" fill="#0B162C" stroke={p} strokeWidth="3.2" strokeLinejoin="round" />
          <path d="M32 37 L27 17 L45 28 Z" fill={a} opacity="0.88" />
          {/* Right neon cat ear */}
          <path d="M112 42 L119 10 L89 28 Z" fill="#0B162C" stroke={s} strokeWidth="3.2" strokeLinejoin="round" />
          <path d="M108 37 L113 17 L95 28 Z" fill={a} opacity="0.88" />
          {/* RGB Earcups */}
          <rect x="9" y="55" width="14" height="30" rx="7" fill="#071426" stroke={p} strokeWidth="2.8" />
          <rect x="117" y="55" width="14" height="30" rx="7" fill="#071426" stroke={s} strokeWidth="2.8" />
          <path d="M16 62 V78 M124 62 V78" stroke={a} strokeWidth="2.4" strokeLinecap="round" className="hp-decor-pulse" />
          {/* Glowing bottom arc */}
          <circle cx="70" cy="70" r="50" stroke={`url(#${gradId})`} strokeWidth="3" strokeDasharray="18 6" />
          {/* Floating neon sparkles */}
          <path d="M70 4 L72 9 L77 11 L72 13 L70 18 L68 13 L63 11 L68 9 Z" fill={a} />
          <circle cx="15" cy="96" r="2.6" fill={p} />
          <circle cx="125" cy="96" r="2.6" fill={s} />
        </g>
      )}

      {item.styleKey === 'angel_wings' && (
        <g className="hp-decor-float" filter={`url(#${glowId})`}>
          {/* Floating halo */}
          <ellipse cx="70" cy="14" rx="28" ry="6.5" stroke={a} strokeWidth="3.2" />
          <ellipse cx="70" cy="14" rx="22" ry="3.8" stroke={p} strokeWidth="1.2" opacity="0.85" />
          {/* Left layered seraphim wing */}
          <path d="M22 66 C4 54, 4 32, 20 26 C18 38, 22 44, 30 48 Z" fill={`url(#${gradId})`} opacity="0.92" />
          <path d="M21 76 C6 70, 3 52, 16 44 C18 54, 22 62, 28 66 Z" fill={a} opacity="0.85" />
          <path d="M24 88 C12 84, 8 72, 18 64 C21 72, 25 78, 30 82 Z" fill={p} opacity="0.78" />
          {/* Right layered seraphim wing */}
          <path d="M118 66 C136 54, 136 32, 120 26 C122 38, 118 44, 110 48 Z" fill={`url(#${gradId})`} opacity="0.92" />
          <path d="M119 76 C134 70, 137 52, 124 44 C122 54, 118 62, 112 66 Z" fill={a} opacity="0.85" />
          <path d="M116 88 C128 84, 132 72, 122 64 C119 72, 115 78, 110 82 Z" fill={p} opacity="0.78" />
          {/* Radiant inner ring */}
          <circle cx="70" cy="70" r="49" stroke={`url(#${gradId})`} strokeWidth="3.2" />
          <path d="M70 118 L73 125 L80 126 L73 128 L70 135 L67 128 L60 126 L67 125 Z" fill={a} />
        </g>
      )}

      {item.styleKey === 'void_vortex' && (
        <g filter={`url(#${glowId})`}>
          <g className="hp-decor-spin">
            <circle cx="70" cy="70" r="54" stroke={`url(#${gradId})`} strokeWidth="6" strokeDasharray="36 12" opacity="0.85" />
            <circle cx="70" cy="70" r="49" stroke="#09090B" strokeWidth="5" />
            <circle cx="70" cy="70" r="47" stroke={a} strokeWidth="2.2" strokeDasharray="16 24" />
            <path d="M16 48 Q70 10 124 48" stroke={p} strokeWidth="2.5" opacity="0.8" />
            <path d="M124 92 Q70 130 16 92" stroke={s} strokeWidth="2.5" opacity="0.8" />
          </g>
          <g className="hp-decor-spin-reverse">
            <ellipse cx="70" cy="70" rx="64" ry="18" transform="rotate(-18 70 70)" stroke={`url(#${gradId})`} strokeWidth="2.4" opacity="0.9" />
            <circle cx="14" cy="84" r="3.4" fill={a} />
            <circle cx="126" cy="56" r="3.4" fill={p} />
            <circle cx="38" cy="18" r="2.2" fill="#FFFFFF" />
            <circle cx="102" cy="122" r="2.2" fill={a} />
          </g>
        </g>
      )}

      {item.styleKey === 'sakura_branch' && (
        <g className="hp-decor-float" filter={`url(#${glowId})`}>
          <circle cx="70" cy="70" r="50" stroke={`url(#${gradId})`} strokeWidth="2.8" opacity="0.78" />
          {/* Draped dark cherry blossom branch */}
          <path d="M12 42 Q40 18 76 22 Q106 24 128 38" stroke="#451A2B" strokeWidth="5.2" strokeLinecap="round" fill="none" />
          <path d="M40 28 Q52 14 66 12" stroke="#451A2B" strokeWidth="3" strokeLinecap="round" fill="none" />
          {/* Blossom clusters */}
          {[
            { x: 26, y: 31, r: 7.5 },
            { x: 46, y: 19, r: 8.5 },
            { x: 74, y: 20, r: 9 },
            { x: 102, y: 26, r: 7.5 },
            { x: 118, y: 36, r: 6.5 },
          ].map((b, i) => (
            <g key={i} transform={`translate(${b.x} ${b.y})`}>
              {[0, 72, 144, 216, 288].map((deg) => (
                <ellipse key={deg} cx="0" cy={-b.r * 0.58} rx={b.r * 0.42} ry={b.r * 0.62} transform={`rotate(${deg})`} fill={i % 2 === 0 ? p : s} stroke={a} strokeWidth="0.6" />
              ))}
              <circle cx="0" cy="0" r="2.2" fill="#FEF08A" />
            </g>
          ))}
          {/* Drifting loose petals */}
          <g className="hp-decor-spin">
            <ellipse cx="18" cy="86" rx="5.5" ry="2.8" transform="rotate(-32 18 86)" fill={p} />
            <ellipse cx="122" cy="88" rx="5" ry="2.5" transform="rotate(42 122 88)" fill={s} />
            <ellipse cx="72" cy="126" rx="5.2" ry="2.5" transform="rotate(15 72 126)" fill={a} />
          </g>
        </g>
      )}

      {item.styleKey === 'plasma_orbit' && (
        <g filter={`url(#${glowId})`}>
          <circle cx="70" cy="70" r="48" stroke={`url(#${gradId})`} strokeWidth="2.4" opacity="0.65" />
          <g className="hp-decor-spin">
            <ellipse cx="70" cy="70" rx="60" ry="22" stroke={p} strokeWidth="2.6" />
            <circle cx="130" cy="70" r="4.5" fill={a} />
            <circle cx="10" cy="70" r="3.5" fill={p} />
          </g>
          <g className="hp-decor-spin-reverse">
            <ellipse cx="70" cy="70" rx="60" ry="22" transform="rotate(60 70 70)" stroke={s} strokeWidth="2.4" />
            <circle cx="100" cy="18" r="4.2" fill={s} />
            <circle cx="40" cy="122" r="3.6" fill={a} />
          </g>
          <g className="hp-decor-spin">
            <ellipse cx="70" cy="70" rx="60" ry="22" transform="rotate(120 70 70)" stroke={a} strokeWidth="2" opacity="0.9" />
            <circle cx="40" cy="18" r="3.8" fill={p} />
            <circle cx="100" cy="122" r="3.4" fill="#FFFFFF" />
          </g>
        </g>
      )}

      {item.styleKey === 'glitch_cyber' && (
        <g className="hp-decor-glitch" filter={`url(#${glowId})`}>
          {/* Split RGB rings */}
          <circle cx="67" cy="69" r="51" stroke="#00F0FF" strokeWidth="3" strokeDasharray="30 12 10 8" opacity="0.9" />
          <circle cx="73" cy="71" r="51" stroke="#FF2A85" strokeWidth="3" strokeDasharray="24 14 14 10" opacity="0.9" />
          <circle cx="70" cy="70" r="49" stroke={a} strokeWidth="1.6" />
          {/* Cyber HUD corner brackets */}
          <path d="M16 32 V16 H32 M108 16 H124 V32 M124 108 V124 H108 M32 124 H16 V108" stroke="#00F0FF" strokeWidth="3.2" strokeLinecap="square" />
          {/* Glitch slice bars */}
          <rect x="4" y="46" width="24" height="4" rx="1" fill="#FF2A85" opacity="0.9" />
          <rect x="112" y="88" width="24" height="4" rx="1" fill="#00F0FF" opacity="0.9" />
          <rect x="106" y="38" width="16" height="3" rx="1" fill={a} opacity="0.85" />
          <rect x="18" y="96" width="18" height="3" rx="1" fill={p} opacity="0.85" />
        </g>
      )}
    </svg>
  );
};

interface AvatarWithDecorProps {
  avatarUrl?: string | null;
  displayName?: string;
  username?: string;
  decorId?: string | null;
  decorItem?: StoreItem | null;
  size?: AvatarDecorSize;
  ringClassName?: string;
  className?: string;
}

export const AvatarWithDecor: React.FC<AvatarWithDecorProps> = ({
  avatarUrl,
  displayName,
  username,
  decorId,
  decorItem,
  size = 'md',
  ringClassName = '',
  className = '',
}) => {
  const item = decorItem || getStoreItemById(decorId);
  const sz = SIZE_MAP[size];
  const initials = (displayName || username || 'HP').trim().slice(0, 2).toUpperCase();

  return (
    <div className={`relative inline-flex shrink-0 items-center justify-center ${sz.wrapper} ${className}`}>
      <div
        className={`relative flex items-center justify-center overflow-hidden rounded-full border-2 border-[var(--hp-surface)] bg-[var(--hp-surface-2)] font-bold text-[var(--hp-text)] shadow-md ${sz.avatar} ${sz.text} ${ringClassName}`}
      >
        {avatarUrl ? (
          <img
            src={avatarUrl}
            alt={displayName || username || 'Avatar'}
            referrerPolicy="no-referrer"
            className="h-full w-full object-cover"
          />
        ) : (
          <span>{initials}</span>
        )}
      </div>
      {item && (
        <AvatarDecorSvg
          item={item}
          className="absolute inset-0 h-full w-full scale-[1.08]"
        />
      )}
    </div>
  );
};
