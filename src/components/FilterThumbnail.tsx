/**
 * @file src/components/FilterThumbnail.tsx
 * @description Crisp illustrated face preview thumbnails for every HopPic camera/video filter,
 * showing the actual AR prop, funny warp, pixel/glitch FX, or color grade instead of flat color boxes.
 */

import React from 'react';
import type { FaceFilterDef } from '../shared/faceFilters';

interface FilterThumbnailProps {
  filter: FaceFilterDef;
  size?: 'sm' | 'md';
}

export const FilterThumbnail: React.FC<FilterThumbnailProps> = ({ filter, size = 'md' }) => {
  const dim = size === 'sm' ? 'h-12 w-12' : 'h-14 w-14';
  const faceTransform =
    filter.kind === 'fisheye'
      ? 'scale(1.16)'
      : filter.kind === 'alien_stretch'
      ? 'scale(0.86, 1.24)'
      : filter.kind === 'wide_mouth'
      ? 'scale(1.22, 0.9)'
      : undefined;

  return (
    <div
      className={`relative ${dim} overflow-hidden rounded-xl bg-gradient-to-b from-[#1e293b] to-[#0f172a]`}
      style={filter.cssFilter !== 'none' ? { filter: filter.cssFilter } : undefined}
    >
      <svg viewBox="0 0 64 64" className="h-full w-full" aria-hidden="true">
        {/* Background studio tint */}
        <rect
          width="64"
          height="64"
          fill={
            filter.kind === 'thermal'
              ? '#1e1b4b'
              : filter.kind === 'vhs'
              ? '#27272a'
              : filter.kind === 'demon_horns'
              ? '#450a0a'
              : filter.kind === 'alien_stretch'
              ? '#052e16'
              : '#1e3a5f'
          }
        />
        {/* Shoulders */}
        <ellipse cx="32" cy="60" rx="22" ry="14" fill="#334155" />
        {/* Head */}
        <g transform={faceTransform ? `translate(32 34) ${faceTransform} translate(-32 -34)` : undefined}>
          <ellipse cx="32" cy="34" rx="14" ry="16" fill="#f3c9a6" />
          {/* Hair */}
          <path d="M18 30c0-10 6-16 14-16s14 6 14 16c-3-4-7-6-14-6s-11 2-14 6z" fill="#1e1b18" />
          {/* Eyes */}
          {filter.kind === 'heart_eyes' ? (
            <>
              <path d="M26 33c-2-2.5-5-1-3.5 1.8L26 38l3.5-3.2C31 32 28 30.5 26 33z" fill="#f43f5e" />
              <path d="M38 33c-2-2.5-5-1-3.5 1.8L38 38l3.5-3.2C43 32 40 30.5 38 33z" fill="#f43f5e" />
            </>
          ) : filter.kind === 'bulge_eyes' ? (
            <>
              <circle cx="26" cy="33" r="4.5" fill="#fff" />
              <circle cx="26" cy="33" r="2.2" fill="#111" />
              <circle cx="38" cy="33" r="4.5" fill="#fff" />
              <circle cx="38" cy="33" r="2.2" fill="#111" />
            </>
          ) : filter.kind === 'alien_stretch' ? (
            <>
              <ellipse cx="26" cy="33" rx="3.5" ry="5" fill="#050811" transform="rotate(-15 26 33)" />
              <ellipse cx="38" cy="33" rx="3.5" ry="5" fill="#050811" transform="rotate(15 38 33)" />
            </>
          ) : (
            <>
              <circle cx="26" cy="33" r="1.9" fill="#1e1b18" />
              <circle cx="38" cy="33" r="1.9" fill="#1e1b18" />
            </>
          )}
          {/* Smile */}
          <path
            d={filter.kind === 'wide_mouth' ? 'M23 41q9 8 18 0' : 'M27 42q5 4 10 0'}
            stroke="#6b2e26"
            strokeWidth="2"
            strokeLinecap="round"
            fill="none"
          />

          {/* AR Overlays */}
          {filter.kind === 'clown_nose' && (
            <>
              <circle cx="32" cy="37" r="4.2" fill="#ef4444" />
              <circle cx="30.6" cy="35.6" r="1.2" fill="#fff" opacity="0.8" />
              <circle cx="21" cy="20" r="4" fill="#ef4444" />
              <circle cx="28" cy="15" r="4" fill="#facc15" />
              <circle cx="36" cy="15" r="4" fill="#22c55e" />
              <circle cx="43" cy="20" r="4" fill="#3b82f6" />
            </>
          )}
          {filter.kind === 'dog_ears' && (
            <>
              <ellipse cx="18" cy="26" rx="5.5" ry="11" fill="#8b5e3c" transform="rotate(-18 18 26)" />
              <ellipse cx="46" cy="26" rx="5.5" ry="11" fill="#8b5e3c" transform="rotate(18 46 26)" />
              <ellipse cx="32" cy="37" rx="3.4" ry="2.4" fill="#1c1917" />
              <ellipse cx="32" cy="45" rx="3" ry="4.5" fill="#fb7185" />
            </>
          )}
          {filter.kind === 'cool_shades' && (
            <>
              <rect x="19" y="29" width="11" height="7" rx="2" fill="#09090b" stroke="#fff" strokeWidth="1" />
              <rect x="34" y="29" width="11" height="7" rx="2" fill="#09090b" stroke="#fff" strokeWidth="1" />
              <rect x="30" y="31" width="4" height="2" fill="#09090b" />
            </>
          )}
          {filter.kind === 'royal_crown' && (
            <path d="M19 20l2-9 6 5 5-7 5 7 6-5 2 9z" fill="#fbbf24" stroke="#92400e" strokeWidth="1.2" />
          )}
          {filter.kind === 'demon_horns' && (
            <>
              <path d="M21 20q-4-9 2-11-1 6 3 10z" fill="#dc2626" />
              <path d="M43 20q4-9-2-11 1 6-3 10z" fill="#dc2626" />
            </>
          )}
          {filter.kind === 'cyber_visor' && (
            <rect x="18" y="29" width="28" height="7" rx="3.5" fill="#00CFFF" opacity="0.9" stroke="#fff" strokeWidth="1" />
          )}
          {filter.kind === 'anime_blush' && (
            <>
              <ellipse cx="22.5" cy="38" rx="4" ry="2" fill="#fb7185" opacity="0.6" />
              <ellipse cx="41.5" cy="38" rx="4" ry="2" fill="#fb7185" opacity="0.6" />
            </>
          )}
          {filter.kind === 'halo_angel' && (
            <ellipse cx="32" cy="11" rx="11" ry="3.2" fill="none" stroke="#fde047" strokeWidth="2.4" />
          )}
        </g>

        {/* Full-frame FX indicators */}
        {filter.kind === 'pixel_face' && (
          <g fill="rgba(255,255,255,0.18)">
            <rect x="8" y="8" width="12" height="12" />
            <rect x="44" y="16" width="12" height="12" />
            <rect x="20" y="44" width="12" height="12" />
          </g>
        )}
        {filter.kind === 'glitch_pop' && (
          <>
            <rect x="0" y="22" width="64" height="3" fill="#00CFFF" opacity="0.55" />
            <rect x="0" y="38" width="64" height="3" fill="#fb7185" opacity="0.55" />
          </>
        )}
        {filter.kind === 'kaleidoscope' && (
          <g stroke="rgba(255,255,255,0.45)" strokeWidth="1" strokeDasharray="3 2">
            <line x1="32" y1="0" x2="32" y2="64" />
            <line x1="0" y1="32" x2="64" y2="32" />
          </g>
        )}
        {filter.kind === 'mirror_twin' && (
          <line x1="32" y1="0" x2="32" y2="64" stroke="rgba(255,255,255,0.65)" strokeWidth="1.4" />
        )}
        {filter.kind === 'vhs' && (
          <text x="8" y="57" fill="#fff" fontSize="8" fontFamily="monospace" fontWeight="bold" opacity="0.9">
            VHS 98
          </text>
        )}
      </svg>
    </div>
  );
};
