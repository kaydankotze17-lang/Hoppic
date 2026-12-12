/**
 * @file src/lib/themes.ts
 * @description Theme Engine & Typography Studio definitions for HopPic.
 *
 * Beginner Note:
 * Separating theme colours and fonts into one configuration file makes it easy
 * to apply consistent CSS variables across the entire app while respecting
 * contrast and accessibility rules.
 */

import type { FontChoice, ThemeId } from '../shared/types';

export interface HopPicThemeConfig {
  id: ThemeId;
  name: string;
  description: string;
  bg: string;
  surface: string;
  surface2: string;
  accent: string;
  accentText: string;
  text: string;
  muted: string;
}

export const HOPPIC_THEMES: Record<ThemeId, HopPicThemeConfig> = {
  forest: {
    id: 'forest',
    name: 'Forest (Default)',
    description: 'Deep pine canvas, mossy slate surfaces, crisp lime accent.',
    bg: '#101411',
    surface: '#202920',
    surface2: '#263329',
    accent: '#B8F36B',
    accentText: '#101411',
    text: '#F4F7F2',
    muted: '#9CB09E',
  },
  midnight: {
    id: 'midnight',
    name: 'Midnight Canopy',
    description: 'Cool nocturnal slate with soft sage-mint highlights.',
    bg: '#0E1318',
    surface: '#19222B',
    surface2: '#222E3A',
    accent: '#8CE99A',
    accentText: '#0E1318',
    text: '#F1F5F9',
    muted: '#94A3B8',
  },
  ember: {
    id: 'ember',
    name: 'Ember Dusk',
    description: 'Warm charcoal timber with toasted amber accents.',
    bg: '#14110F',
    surface: '#231D1A',
    surface2: '#2E2622',
    accent: '#F6AD55',
    accentText: '#14110F',
    text: '#FAF5F0',
    muted: '#B8A89E',
  },
  nightlife: {
    id: 'nightlife',
    name: 'Miami Sunset (Unlicensed Fan Style)',
    description: 'Warm palm-dusk coral palette. Original HopPic palette, unaffiliated with any external brand.',
    bg: '#141016',
    surface: '#221B26',
    surface2: '#2D2433',
    accent: '#FF8A65',
    accentText: '#141016',
    text: '#F9F5FB',
    muted: '#B5A8BE',
  },
};

export const HOPPIC_FONTS: Record<
  FontChoice,
  { id: FontChoice; name: string; displayFamily: string; bodyFamily: string; note: string }
> = {
  jakarta: {
    id: 'jakarta',
    name: 'Plus Jakarta Sans',
    displayFamily: "'Outfit', 'Plus Jakarta Sans', sans-serif",
    bodyFamily: "'Plus Jakarta Sans', system-ui, sans-serif",
    note: 'Balanced everyday legibility for feeds and comments.',
  },
  outfit: {
    id: 'outfit',
    name: 'Outfit Studio',
    displayFamily: "'Outfit', sans-serif",
    bodyFamily: "'Plus Jakarta Sans', system-ui, sans-serif",
    note: 'Clean geometric headlines paired with crisp body text.',
  },
  bricolage: {
    id: 'bricolage',
    name: 'Bricolage Editorial',
    displayFamily: "'Bricolage Grotesque', 'Outfit', sans-serif",
    bodyFamily: "'Plus Jakarta Sans', system-ui, sans-serif",
    note: 'Expressive creator identity typography.',
  },
};

export function applyThemeToDocument(themeId: ThemeId, fontId: FontChoice, reducedMotion: boolean): void {
  const theme = HOPPIC_THEMES[themeId] || HOPPIC_THEMES.forest;
  const font = HOPPIC_FONTS[fontId] || HOPPIC_FONTS.jakarta;
  const root = document.documentElement;

  root.style.setProperty('--hp-bg', theme.bg);
  root.style.setProperty('--hp-surface', theme.surface);
  root.style.setProperty('--hp-surface-2', theme.surface2);
  root.style.setProperty('--hp-accent', theme.accent);
  root.style.setProperty('--hp-accent-text', theme.accentText);
  root.style.setProperty('--hp-text', theme.text);
  root.style.setProperty('--hp-muted', theme.muted);
  root.style.setProperty('--hp-font-body', font.bodyFamily);
  root.style.setProperty('--hp-font-display', font.displayFamily);

  if (reducedMotion) {
    root.classList.add('reduced-motion');
  } else {
    root.classList.remove('reduced-motion');
  }
}
