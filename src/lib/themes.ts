/**
 * @file src/lib/themes.ts
 * @description Android-inspired Charcoal (default), White, and optional Forest theme engine.
 */

import type { FontChoice, ThemeId } from '../shared/types';

export interface HopPicThemeConfig {
  id: ThemeId;
  name: string;
  description: string;
  bg: string;
  surface: string;
  surface2: string;
  border: string;
  borderStrong: string;
  accent: string;
  accentText: string;
  text: string;
  muted: string;
  dangerText: string;
  dangerBg: string;
  dangerBorder: string;
  warnText: string;
}

export const HOPPIC_THEMES: Record<ThemeId, HopPicThemeConfig> = {
  charcoal: {
    id: 'charcoal',
    name: 'Charcoal (Default)',
    description: 'Android-inspired charcoal surface (#202124 / #303134).',
    bg: '#202124',
    surface: '#303134',
    surface2: '#3C4043',
    border: 'rgba(232, 234, 237, 0.12)',
    borderStrong: 'rgba(232, 234, 237, 0.24)',
    accent: '#E8EAED',
    accentText: '#202124',
    text: '#E8EAED',
    muted: '#BDC1C6',
    dangerText: '#F28B82',
    dangerBg: 'rgba(242, 139, 130, 0.14)',
    dangerBorder: 'rgba(242, 139, 130, 0.35)',
    warnText: '#FDD663',
  },
  white: {
    id: 'white',
    name: 'White',
    description: 'Clean light Android-style theme.',
    bg: '#FFFFFF',
    surface: '#F8F9FA',
    surface2: '#E8EAED',
    border: 'rgba(32, 33, 36, 0.12)',
    borderStrong: 'rgba(32, 33, 36, 0.24)',
    accent: '#202124',
    accentText: '#FFFFFF',
    text: '#202124',
    muted: '#5F6368',
    dangerText: '#C5221F',
    dangerBg: 'rgba(197, 34, 31, 0.08)',
    dangerBorder: 'rgba(197, 34, 31, 0.30)',
    warnText: '#B06000',
  },
  forest: {
    id: 'forest',
    name: 'Forest (Optional)',
    description: 'Calm deep moss surface with muted sage accents.',
    bg: '#131C18',
    surface: '#1C2923',
    surface2: '#263730',
    border: 'rgba(226, 238, 231, 0.12)',
    borderStrong: 'rgba(226, 238, 231, 0.24)',
    accent: '#81C995',
    accentText: '#131C18',
    text: '#E6EFE9',
    muted: '#A3B8AC',
    dangerText: '#F28B82',
    dangerBg: 'rgba(242, 139, 130, 0.14)',
    dangerBorder: 'rgba(242, 139, 130, 0.35)',
    warnText: '#FDD663',
  },
};

export const HOPPIC_FONTS: Record<
  FontChoice,
  { id: FontChoice; name: string; displayFamily: string; bodyFamily: string; note: string }
> = {
  system: {
    id: 'system',
    name: 'System Default (Roboto / SF)',
    displayFamily:
      'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif',
    bodyFamily:
      'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif',
    note: 'Native Android & OS typography.',
  },
  dm_sans: {
    id: 'dm_sans',
    name: 'DM Sans',
    displayFamily: "'DM Sans', system-ui, -apple-system, sans-serif",
    bodyFamily: "'DM Sans', system-ui, -apple-system, sans-serif",
    note: 'Clean neutral sans-serif.',
  },
};

export function normalizeThemeId(value: unknown): ThemeId {
  if (value === 'white' || value === 'forest' || value === 'charcoal') {
    return value;
  }
  return 'charcoal';
}

export function applyThemeToDocument(themeId: ThemeId, fontId: FontChoice, reducedMotion: boolean): void {
  const theme = HOPPIC_THEMES[normalizeThemeId(themeId)];
  const font = HOPPIC_FONTS[fontId] || HOPPIC_FONTS.system;
  const root = document.documentElement;

  root.style.setProperty('--hp-bg', theme.bg);
  root.style.setProperty('--hp-surface', theme.surface);
  root.style.setProperty('--hp-surface-2', theme.surface2);
  root.style.setProperty('--hp-border', theme.border);
  root.style.setProperty('--hp-border-strong', theme.borderStrong);
  root.style.setProperty('--hp-accent', theme.accent);
  root.style.setProperty('--hp-accent-text', theme.accentText);
  root.style.setProperty('--hp-text', theme.text);
  root.style.setProperty('--hp-muted', theme.muted);
  root.style.setProperty('--hp-danger-text', theme.dangerText);
  root.style.setProperty('--hp-danger-bg', theme.dangerBg);
  root.style.setProperty('--hp-danger-border', theme.dangerBorder);
  root.style.setProperty('--hp-warn-text', theme.warnText);
  root.style.setProperty('--hp-font-body', font.bodyFamily);
  root.style.setProperty('--hp-font-display', font.displayFamily);
  root.dataset.theme = theme.id;

  if (reducedMotion) {
    root.classList.add('reduced-motion');
  } else {
    root.classList.remove('reduced-motion');
  }
}
