import React from 'react';

interface HopPicLogoProps {
  size?: 'xs' | 'sm' | 'md' | 'lg';
  showWordmark?: boolean;
  wordmarkTone?: 'theme' | 'light';
  variant?: 'mark' | 'badge';
  className?: string;
}

const SIZE_MAP = {
  xs: { box: 'h-5 w-5', text: 'text-xs', gap: 'gap-1.5', radius: 'rounded-[5px]' },
  sm: { box: 'h-7 w-7', text: 'text-base', gap: 'gap-2', radius: 'rounded-lg' },
  md: { box: 'h-9 w-9', text: 'text-xl', gap: 'gap-2.5', radius: 'rounded-xl' },
  lg: { box: 'h-12 w-12', text: 'text-2xl', gap: 'gap-3', radius: 'rounded-2xl' },
};

export const HopPicLogo: React.FC<HopPicLogoProps> = ({
  size = 'sm',
  showWordmark = false,
  wordmarkTone = 'theme',
  variant = 'badge',
  className = '',
}) => {
  const cfg = SIZE_MAP[size];

  return (
    <span className={`inline-flex items-center ${cfg.gap} select-none ${className}`}>
      {variant === 'badge' ? (
        <span
          className={`inline-flex ${cfg.box} shrink-0 items-center justify-center ${cfg.radius} shadow-sm`}
          style={{
            background: 'linear-gradient(135deg, #7C3AED 0%, #8B5CF6 100%)',
          }}
          aria-hidden="true"
        >
          <svg viewBox="0 0 64 64" fill="none" className="h-[78%] w-[78%]">
            <path
              d="M9 23H14M6.5 32H13.5M10 41H14"
              stroke="#FFFFFF"
              strokeOpacity="0.65"
              strokeWidth="2.8"
              strokeLinecap="round"
            />
            <path
              d="M19 14C19 12.343 20.343 11 22 11H26C27.657 11 29 12.343 29 14V24.8L42.2 32L29 39.2V50C29 51.657 27.657 53 26 53H22C20.343 53 19 51.657 19 50V14Z"
              fill="#FFFFFF"
            />
            <path
              d="M42 14C42 12.343 43.343 11 45 11H49C50.657 11 52 12.343 52 14V50C52 51.657 50.657 53 49 53H45C43.343 53 42 51.657 42 50V37.2L48.4 33.6C49.6 32.9 49.6 31.1 48.4 30.4L42 26.8V14Z"
              fill="#FFFFFF"
            />
          </svg>
        </span>
      ) : (
        <svg viewBox="0 0 64 64" fill="none" className={`${cfg.box} shrink-0`} aria-hidden="true">
          <defs>
            <linearGradient id="hp-mark-grad" x1="8" y1="8" x2="56" y2="56" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#7C3AED" />
              <stop offset="100%" stopColor="#8B5CF6" />
            </linearGradient>
          </defs>
          <path
            d="M8 23H13.5M5.5 32H13M9 41H13.5"
            stroke="#8B5CF6"
            strokeOpacity="0.78"
            strokeWidth="3"
            strokeLinecap="round"
          />
          <path
            d="M18 13C18 11.343 19.343 10 21 10H25.5C27.157 10 28.5 11.343 28.5 13V24.5L42.5 32L28.5 39.5V51C28.5 52.657 27.157 54 25.5 54H21C19.343 54 18 52.657 18 51V13Z"
            fill="url(#hp-mark-grad)"
          />
          <path
            d="M42.5 13C42.5 11.343 43.843 10 45.5 10H50C51.657 10 53 11.343 53 13V51C53 52.657 51.657 54 50 54H45.5C43.843 54 42.5 52.657 42.5 51V37.4L49.2 33.7C50.4 33 50.4 31 49.2 30.3L42.5 26.6V13Z"
            fill="url(#hp-mark-grad)"
          />
        </svg>
      )}

      {showWordmark && (
        <span
          className={`font-bold tracking-[-0.03em] leading-none whitespace-nowrap ${cfg.text} ${
            wordmarkTone === 'light' ? 'text-white' : 'text-[var(--hp-text)]'
          }`}
        >
          <span>Hop</span>
          <span style={{ color: wordmarkTone === 'light' ? '#C4B5FD' : 'var(--hp-brand)' }}>Pic</span>
        </span>
      )}
    </span>
  );
};
