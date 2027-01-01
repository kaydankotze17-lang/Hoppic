/**
 * @file src/shared/callThemes.ts
 * @description Customizable per-user call screen themes designed natively for HopPic.
 * Users can pick their own look (background, accent, ring style) for DM calls,
 * incoming call cards, and community voice rooms.
 */

export type CallThemeId =
  | 'hoppic_signature'
  | 'arctic_mist'
  | 'obsidian_studio'
  | 'sunset_horizon'
  | 'pine_breeze'
  | 'cobalt_grid';

export interface CallThemeDef {
  id: CallThemeId;
  name: string;
  tagline: string;
  usesAppVars?: boolean;
  /** CSS background declaration */
  background: string;
  /** Accent ring / equalizer hex */
  accentHex: string;
  /** Secondary highlight hex */
  accentSoftHex: string;
  /** Surface card tint */
  surfaceBg: string;
  /** Preview gradient stops for compact theme chips */
  previewGradient: string;
  /** Optional subtle grid pattern */
  hasGrid?: boolean;
}

export const CALL_THEMES: readonly CallThemeDef[] = [
  {
    id: 'hoppic_signature',
    name: 'HopPic Classic',
    tagline: 'Follows your active HopPic theme',
    usesAppVars: true,
    background: 'radial-gradient(ellipse at 50% 15%, var(--hp-surface-2) 0%, var(--hp-surface) 45%, var(--hp-bg) 100%)',
    accentHex: 'var(--hp-accent)',
    accentSoftHex: 'var(--hp-cyan)',
    surfaceBg: 'var(--hp-surface)',
    previewGradient: 'from-[#1677FF] via-[#0e223d] to-[#06101f]',
  },
  {
    id: 'cobalt_grid',
    name: 'Cobalt Blueprint',
    tagline: 'Clean studio grid with electric blue highlights',
    background: 'radial-gradient(ellipse at 50% 10%, #10325e 0%, #091b34 55%, #050f1d 100%)',
    accentHex: '#2f9dff',
    accentSoftHex: '#7cc4ff',
    surfaceBg: 'rgba(13, 34, 62, 0.88)',
    previewGradient: 'from-[#2f9dff] via-[#0d2d57] to-[#050f1d]',
    hasGrid: true,
  },
  {
    id: 'arctic_mist',
    name: 'Arctic Frost',
    tagline: 'Cool glacier slate with crisp ice accents',
    background: 'radial-gradient(ellipse at 50% 12%, #19384a 0%, #0c1f2b 52%, #061017 100%)',
    accentHex: '#5eead4',
    accentSoftHex: '#a5f3fc',
    surfaceBg: 'rgba(15, 36, 48, 0.86)',
    previewGradient: 'from-[#5eead4] via-[#154153] to-[#061017]',
  },
  {
    id: 'obsidian_studio',
    name: 'Studio Graphite',
    tagline: 'Minimal dark charcoal with crisp white rings',
    background: 'radial-gradient(ellipse at 50% 10%, #24262b 0%, #131519 52%, #090a0c 100%)',
    accentHex: '#e5e7eb',
    accentSoftHex: '#94a3b8',
    surfaceBg: 'rgba(26, 28, 33, 0.9)',
    previewGradient: 'from-[#9ca3af] via-[#27272a] to-[#090a0c]',
  },
  {
    id: 'sunset_horizon',
    name: 'Amber Dusk',
    tagline: 'Warm evening copper over deep espresso',
    background: 'radial-gradient(ellipse at 50% 16%, #4d2619 0%, #241312 52%, #0d0808 100%)',
    accentHex: '#f59e0b',
    accentSoftHex: '#fdba74',
    surfaceBg: 'rgba(42, 23, 20, 0.88)',
    previewGradient: 'from-[#f59e0b] via-[#5a2819] to-[#0d0808]',
  },
  {
    id: 'pine_breeze',
    name: 'Evergreen Lounge',
    tagline: 'Calm forest slate with soft sage accents',
    background: 'radial-gradient(ellipse at 50% 14%, #173c32 0%, #0c221d 52%, #06110e 100%)',
    accentHex: '#34d399',
    accentSoftHex: '#6ee7b7',
    surfaceBg: 'rgba(14, 38, 32, 0.88)',
    previewGradient: 'from-[#34d399] via-[#134e3e] to-[#06110e]',
  },
];

export const CALL_THEME_STORAGE_PREFIX = 'hoppic_call_theme_';

export function getCallThemeById(id: string | null | undefined): CallThemeDef {
  return CALL_THEMES.find((t) => t.id === id) || CALL_THEMES[0];
}

export function getUserCallThemeId(userId?: string | null): CallThemeId {
  if (typeof window === 'undefined') return 'hoppic_signature';
  try {
    const key = userId ? `${CALL_THEME_STORAGE_PREFIX}${userId}` : `${CALL_THEME_STORAGE_PREFIX}default`;
    const raw = window.localStorage.getItem(key) || window.localStorage.getItem(`${CALL_THEME_STORAGE_PREFIX}default`);
    if (raw && CALL_THEMES.some((t) => t.id === raw)) {
      return raw as CallThemeId;
    }
  } catch {
    // ignore storage errors
  }
  return 'hoppic_signature';
}

export function saveUserCallThemeId(themeId: CallThemeId, userId?: string | null): void {
  if (typeof window === 'undefined') return;
  try {
    if (userId) {
      window.localStorage.setItem(`${CALL_THEME_STORAGE_PREFIX}${userId}`, themeId);
    }
    window.localStorage.setItem(`${CALL_THEME_STORAGE_PREFIX}default`, themeId);
  } catch {
    // ignore storage errors
  }
}

export function getUserCallCustomBgUrl(userId?: string | null): string {
  if (typeof window === 'undefined') return '';
  try {
    const key = userId ? `${CALL_THEME_STORAGE_PREFIX}bg_${userId}` : `${CALL_THEME_STORAGE_PREFIX}bg_default`;
    const val = window.localStorage.getItem(key) || '';
    return /^https:\/\//i.test(val) ? val : '';
  } catch {
    return '';
  }
}

export function saveUserCallCustomBgUrl(url: string, userId?: string | null): void {
  if (typeof window === 'undefined') return;
  try {
    const trimmed = url.trim();
    const safe = /^https:\/\//i.test(trimmed) ? trimmed : '';
    const key = userId ? `${CALL_THEME_STORAGE_PREFIX}bg_${userId}` : `${CALL_THEME_STORAGE_PREFIX}bg_default`;
    if (safe) window.localStorage.setItem(key, safe);
    else window.localStorage.removeItem(key);
  } catch {
    // ignore storage errors
  }
}
