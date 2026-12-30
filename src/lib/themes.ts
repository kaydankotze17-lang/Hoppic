/**
 * @file src/lib/themes.ts
 * @description Android-inspired Charcoal (default), White, Forest theme & custom text size engine.
 */

import { getBuyableAppThemeById } from '../shared/appThemes';
import type { AppearanceSettings, FontChoice, PlatformRole, TextSizeId, ThemeId } from '../shared/types';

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
  sapphire: {
    id: 'sapphire',
    name: 'Electric Sapphire (Default)',
    description: 'Deep midnight glassmorphism with electric blue & cyan accents.',
    bg: '#071426',
    surface: '#0D223E',
    surface2: '#123B68',
    border: 'rgba(117, 175, 255, 0.20)',
    borderStrong: 'rgba(0, 207, 255, 0.36)',
    accent: '#1677FF',
    accentText: '#FFFFFF',
    text: '#ECF6FF',
    muted: '#75AFFF',
    dangerText: '#FF8A9B',
    dangerBg: 'rgba(255, 92, 119, 0.15)',
    dangerBorder: 'rgba(255, 138, 155, 0.38)',
    warnText: '#FCD34D',
  },
  charcoal: {
    id: 'charcoal',
    name: 'Charcoal',
    description: 'Clean Android-style dark charcoal surface.',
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
    description: 'Clean bright light mode.',
    bg: '#FFFFFF',
    surface: '#F8F9FA',
    surface2: '#E8EAED',
    border: 'rgba(32, 33, 36, 0.12)',
    borderStrong: 'rgba(32, 33, 36, 0.24)',
    accent: '#1677FF',
    accentText: '#FFFFFF',
    text: '#111827',
    muted: '#4B5563',
    dangerText: '#C5221F',
    dangerBg: 'rgba(197, 34, 31, 0.08)',
    dangerBorder: 'rgba(197, 34, 31, 0.30)',
    warnText: '#B06000',
  },
  forest: {
    id: 'forest',
    name: 'Forest (Optional)',
    description: 'Calm deep moss surface with sage highlights.',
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
    note: 'Matches your device font.',
  },
  dm_sans: {
    id: 'dm_sans',
    name: 'DM Sans',
    displayFamily: "'DM Sans', system-ui, -apple-system, sans-serif",
    bodyFamily: "'DM Sans', system-ui, -apple-system, sans-serif",
    note: 'Rounded modern sans-serif.',
  },
};

export const HOPPIC_TEXT_SIZES: Record<
  TextSizeId,
  { id: TextSizeId; name: string; rootPx: number; description: string }
> = {
  small: {
    id: 'small',
    name: 'Small',
    rootPx: 14,
    description: 'Compact text for fitting more on screen',
  },
  default: {
    id: 'default',
    name: 'Default',
    rootPx: 16,
    description: 'Balanced standard reading size',
  },
  large: {
    id: 'large',
    name: 'Large',
    rootPx: 18,
    description: 'Easier reading across feeds and comments',
  },
  xlarge: {
    id: 'xlarge',
    name: 'Extra Large',
    rootPx: 20,
    description: 'Maximum comfort and clarity',
  },
};

export function normalizeThemeId(value: unknown): ThemeId {
  if (value === 'sapphire' || value === 'white' || value === 'forest' || value === 'charcoal') {
    return value;
  }
  return 'sapphire';
}

export function normalizeTextSizeId(value: unknown): TextSizeId {
  if (value === 'small' || value === 'default' || value === 'large' || value === 'xlarge') {
    return value;
  }
  return 'default';
}

export function formatRoleLabel(role: PlatformRole): string {
  switch (role) {
    case 'founder':
      return 'Founder';
    case 'executive':
      return 'Executive';
    case 'administrator':
      return 'Administrator';
    case 'developer':
      return 'Developer';
    case 'moderator':
      return 'Moderator';
    case 'support':
      return 'Support';
    case 'triage_lead':
      return 'Triage Lead';
    case 'triage_member':
      return 'Triage Team';
    case 'triage_junior':
      return 'Junior Triage';
    case 'approved_creator':
      return 'Creator';
    default:
      return 'Member';
  }
}

export function applyThemeToDocument(
  themeId: ThemeId,
  fontId: FontChoice,
  textSizeId: TextSizeId,
  reducedMotion: boolean,
  appearance?: AppearanceSettings | null,
  equippedAppThemeId?: string | null,
): void {
  const buyable = getBuyableAppThemeById(equippedAppThemeId);
  const theme = HOPPIC_THEMES[normalizeThemeId(themeId)];
  const font = HOPPIC_FONTS[fontId] || HOPPIC_FONTS.dm_sans;
  const textSize = HOPPIC_TEXT_SIZES[normalizeTextSizeId(textSizeId)];
  const root = document.documentElement;
  const mode = appearance?.transparencyMode || 'balanced';
  const blurPx = Math.min(18, Math.max(6, Number(appearance?.glassIntensity || 14)));
  const isLight = buyable ? buyable.isLight : theme.id === 'white';

  const panelBg = buyable
    ? mode === 'solid'
      ? buyable.surface
      : mode === 'glass'
      ? buyable.panelBgGlass
      : buyable.panelBg
    : mode === 'solid'
    ? theme.surface
    : mode === 'glass'
    ? isLight
      ? 'rgba(255, 255, 255, 0.78)'
      : theme.id === 'sapphire'
      ? 'rgba(13, 34, 62, 0.66)'
      : theme.id === 'forest'
      ? 'rgba(28, 41, 35, 0.68)'
      : 'rgba(32, 33, 36, 0.70)'
    : isLight
    ? 'rgba(248, 249, 250, 0.90)'
    : theme.id === 'sapphire'
    ? 'rgba(13, 34, 62, 0.84)'
    : theme.id === 'forest'
    ? 'rgba(28, 41, 35, 0.86)'
    : 'rgba(48, 49, 52, 0.88)';

  const brandColor = buyable
    ? buyable.brand
    : appearance?.accentHex && /^#[0-9a-fA-F]{6}$/.test(appearance.accentHex)
    ? appearance.accentHex
    : '#1677FF';

  const resolvedBg = buyable ? buyable.bg : theme.bg;
  const resolvedSurface = buyable ? buyable.surface : theme.surface;
  const resolvedSurface2 = buyable ? buyable.surface2 : theme.surface2;
  const resolvedBgDeep = buyable
    ? isLight
      ? `color-mix(in srgb, ${buyable.bg} 94%, #000000)`
      : `color-mix(in srgb, ${buyable.bg} 78%, #000000)`
    : theme.id === 'white'
    ? '#F1F3F5'
    : theme.id === 'charcoal'
    ? '#16171A'
    : theme.id === 'forest'
    ? '#0D1411'
    : '#040A14';
  const resolvedElevated = `color-mix(in srgb, ${resolvedSurface} 68%, ${resolvedSurface2})`;

  root.style.setProperty('--hp-bg', resolvedBg);
  root.style.setProperty('--hp-bg-deep', resolvedBgDeep);
  root.style.setProperty('--hp-surface', resolvedSurface);
  root.style.setProperty('--hp-surface-2', resolvedSurface2);
  root.style.setProperty('--hp-surface-elevated', resolvedElevated);
  root.style.setProperty('--hp-border', buyable ? buyable.border : theme.border);
  root.style.setProperty('--hp-border-strong', buyable ? buyable.borderStrong : theme.borderStrong);
  root.style.setProperty('--hp-accent', buyable ? buyable.accent : theme.accent);
  root.style.setProperty('--hp-accent-text', buyable ? buyable.accentText : theme.accentText);
  root.style.setProperty('--hp-brand', brandColor);
  root.style.setProperty(
    '--hp-brand-strong',
    buyable ? buyable.brandStrong : theme.id === 'sapphire' ? '#00CFFF' : brandColor,
  );
  root.style.setProperty(
    '--hp-brand-soft',
    buyable
      ? buyable.brandSoft
      : theme.id === 'white'
      ? 'rgba(22, 119, 255, 0.12)'
      : theme.id === 'sapphire'
      ? 'rgba(22, 119, 255, 0.18)'
      : 'rgba(22, 119, 255, 0.16)',
  );
  root.style.setProperty(
    '--hp-cyan',
    buyable ? buyable.cyan : theme.id === 'sapphire' ? '#00CFFF' : '#38BDF8',
  );
  root.style.setProperty(
    '--hp-ice',
    buyable ? buyable.ice : theme.id === 'sapphire' ? '#B8E7FF' : theme.text,
  );
  root.style.setProperty('--hp-text', buyable ? buyable.text : theme.text);
  root.style.setProperty('--hp-muted', buyable ? buyable.muted : theme.muted);
  root.style.setProperty('--hp-danger-text', buyable ? buyable.dangerText : theme.dangerText);
  root.style.setProperty('--hp-danger-bg', buyable ? buyable.dangerBg : theme.dangerBg);
  root.style.setProperty('--hp-danger-border', buyable ? buyable.dangerBorder : theme.dangerBorder);
  root.style.setProperty('--hp-warn-text', buyable ? buyable.warnText : theme.warnText);
  root.style.setProperty('--hp-font-body', font.bodyFamily);
  root.style.setProperty('--hp-font-display', font.displayFamily);
  root.style.setProperty('--hp-panel-bg', panelBg);
  root.style.setProperty(
    '--hp-panel-blur',
    mode === 'solid' || reducedMotion
      ? '0px'
      : `${mode === 'glass' ? blurPx : Math.round(blurPx * 0.72)}px`,
  );
  root.style.setProperty(
    '--hp-custom-bg',
    buyable
      ? buyable.customBg
      : appearance?.customGradientCss
      ? appearance.customGradientCss
      : theme.id === 'sapphire'
      ? 'radial-gradient(circle at 12% 0%, rgba(22, 119, 255, 0.16), transparent 46%), radial-gradient(circle at 88% 12%, rgba(0, 207, 255, 0.12), transparent 42%)'
      : 'none',
  );
  const themeColorMeta = document.querySelector('meta[name="theme-color"]');
  if (themeColorMeta) {
    themeColorMeta.setAttribute('content', resolvedBg);
  }
  root.style.fontSize = `${textSize.rootPx}px`;
  root.dataset.theme = buyable ? buyable.id : theme.id;
  root.dataset.textSize = textSize.id;
  root.dataset.transparency = reducedMotion ? 'solid' : mode;

  if (isLight) {
    root.classList.remove('dark');
  } else {
    root.classList.add('dark');
  }

  if (reducedMotion) {
    root.classList.add('reduced-motion');
  } else {
    root.classList.remove('reduced-motion');
  }
}
