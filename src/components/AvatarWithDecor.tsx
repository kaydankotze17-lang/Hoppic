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
          <circle cx="70" cy="70" r="51" stroke={`url(#${gradId})`} strokeWidth="3.5" strokeDasharray="10 4" />
          <path
            d="M42 29 L46 11 L58 21 L70 6 L82 21 L94 11 L98 29 Z"
            fill={`url(#${gradId})`}
            stroke={a}
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
          <circle cx="70" cy="21" r="3.4" fill={a} />
          <circle cx="54" cy="23" r="2.1" fill={s} />
          <circle cx="86" cy="23" r="2.1" fill={s} />
          <circle cx="46" cy="11" r="2.2" fill={a} />
          <circle cx="70" cy="6" r="2.6" fill={a} />
          <circle cx="94" cy="11" r="2.2" fill={a} />
          <path d="M22 86 L15 95 L25 97 Z" fill={p} opacity="0.85" />
          <path d="M118 86 L125 95 L115 97 Z" fill={p} opacity="0.85" />
          <path d="M52 121 L70 129 L88 121 L70 124 Z" fill={`url(#${gradId})`} />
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
