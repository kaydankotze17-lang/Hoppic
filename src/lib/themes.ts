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
  charcoal: {
    id: 'charcoal',
    name: 'Graphite & White (Default)',
    description: 'Deep matte graphite surfaces with crisp white typography and accents.',
    bg: '#121315',
    surface: '#18191C',
    surface2: '#23262B',
    border: 'rgba(255, 255, 255, 0.09)',
    borderStrong: 'rgba(255, 255, 255, 0.18)',
    accent: '#F5F6F7',
    accentText: '#121315',
    text: '#F5F6F7',
    muted: '#9EA3AE',
    dangerText: '#F28B82',
    dangerBg: 'rgba(242, 139, 130, 0.12)',
    dangerBorder: 'rgba(242, 139, 130, 0.30)',
    warnText: '#FDD663',
  },
  white: {
    id: 'white',
    name: 'White',
    description: 'Clean bright white & soft grey light mode.',
    bg: '#FFFFFF',
    surface: '#F4F5F6',
    surface2: '#E7E9EC',
    border: 'rgba(24, 25, 27, 0.11)',
    borderStrong: 'rgba(24, 25, 27, 0.22)',
    accent: '#18191B',
    accentText: '#FFFFFF',
    text: '#18191B',
    muted: '#5F6672',
    dangerText: '#C5221F',
    dangerBg: 'rgba(197, 34, 31, 0.08)',
    dangerBorder: 'rgba(197, 34, 31, 0.30)',
    warnText: '#B06000',
  },
  sapphire: {
    id: 'sapphire',
    name: 'Electric Sapphire',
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
  return 'charcoal';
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
  const mode = appearance?.transparencyMode || 'glass';
  const blurPx = Math.min(32, Math.max(6, Number(appearance?.glassIntensity || 22)));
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
      ? 'rgba(255, 255, 255, 0.56)'
      : theme.id === 'sapphire'
      ? 'rgba(13, 34, 62, 0.48)'
      : theme.id === 'forest'
      ? 'rgba(24, 38, 32, 0.52)'
      : 'rgba(26, 28, 34, 0.52)'
    : isLight
    ? 'rgba(248, 249, 250, 0.78)'
    : theme.id === 'sapphire'
    ? 'rgba(13, 34, 62, 0.70)'
    : theme.id === 'forest'
    ? 'rgba(24, 38, 32, 0.72)'
    : 'rgba(28, 30, 35, 0.74)';

  const glassChromeBg = mode === 'solid'
    ? (buyable ? buyable.surface : theme.surface)
    : mode === 'glass'
    ? isLight
      ? 'rgba(250, 251, 253, 0.62)'
      : theme.id === 'sapphire'
      ? 'rgba(9, 24, 46, 0.56)'
      : theme.id === 'forest'
      ? 'rgba(19, 30, 25, 0.58)'
      : 'rgba(19, 21, 25, 0.54)'
    : isLight
    ? 'rgba(248, 249, 250, 0.84)'
    : theme.id === 'sapphire'
    ? 'rgba(9, 24, 46, 0.76)'
    : theme.id === 'forest'
    ? 'rgba(19, 30, 25, 0.78)'
    : 'rgba(22, 23, 27, 0.78)';

  const glassElevatedBg = mode === 'solid'
    ? (buyable ? buyable.surface2 : theme.surface2)
    : mode === 'glass'
    ? isLight
      ? 'rgba(255, 255, 255, 0.66)'
      : theme.id === 'sapphire'
      ? 'rgba(22, 54, 96, 0.50)'
      : theme.id === 'forest'
      ? 'rgba(36, 56, 47, 0.52)'
      : 'rgba(42, 46, 54, 0.48)'
    : isLight
    ? 'rgba(255, 255, 255, 0.86)'
    : 'rgba(42, 46, 54, 0.76)';

  const glassStrongBg = mode === 'solid'
    ? (buyable ? buyable.surface : theme.surface)
    : mode === 'glass'
    ? isLight
      ? 'rgba(255, 255, 255, 0.76)'
      : theme.id === 'sapphire'
      ? 'rgba(10, 26, 50, 0.72)'
      : theme.id === 'forest'
      ? 'rgba(20, 32, 27, 0.74)'
      : 'rgba(18, 20, 25, 0.72)'
    : isLight
    ? 'rgba(255, 255, 255, 0.90)'
    : 'rgba(20, 22, 26, 0.88)';

  const ambientBg = buyable
    ? 'none'
    : theme.id === 'white'
    ? 'radial-gradient(62% 52% at 14% 8%, rgba(24, 25, 27, 0.06) 0%, transparent 66%), radial-gradient(50% 45% at 88% 12%, rgba(95, 102, 114, 0.08) 0%, transparent 64%), radial-gradient(55% 48% at 50% 94%, rgba(24, 25, 27, 0.045) 0%, transparent 70%)'
    : theme.id === 'forest'
    ? 'radial-gradient(60% 50% at 14% 8%, rgba(129, 201, 149, 0.14) 0%, transparent 66%), radial-gradient(48% 44% at 86% 18%, rgba(163, 184, 172, 0.10) 0%, transparent 62%), radial-gradient(58% 48% at 50% 96%, rgba(129, 201, 149, 0.08) 0%, transparent 70%)'
    : theme.id === 'sapphire'
    ? 'radial-gradient(60% 50% at 14% 8%, rgba(22, 119, 255, 0.24) 0%, transparent 65%), radial-gradient(48% 44% at 88% 14%, rgba(0, 207, 255, 0.18) 0%, transparent 64%), radial-gradient(58% 48% at 50% 96%, rgba(22, 119, 255, 0.12) 0%, transparent 72%)'
    : 'radial-gradient(62% 52% at 14% 6%, rgba(255, 255, 255, 0.09) 0%, rgba(255, 255, 255, 0.02) 42%, transparent 72%), radial-gradient(50% 44% at 88% 12%, rgba(212, 215, 221, 0.075) 0%, transparent 66%), radial-gradient(56% 48% at 52% 96%, rgba(168, 174, 186, 0.065) 0%, transparent 70%)';

  const brandColor = buyable
    ? buyable.brand
    : appearance?.accentHex && /^#[0-9a-fA-F]{6}$/.test(appearance.accentHex)
    ? appearance.accentHex
    : theme.id === 'charcoal'
    ? '#E5E7EB'
    : theme.id === 'white'
    ? '#18191B'
    : theme.id === 'forest'
    ? '#81C995'
    : '#1677FF';

  const resolvedBg = buyable ? buyable.bg : theme.bg;
  const resolvedSurface = buyable ? buyable.surface : theme.surface;
  const resolvedSurface2 = buyable ? buyable.surface2 : theme.surface2;
  const resolvedBgDeep = buyable
    ? isLight
      ? `color-mix(in srgb, ${buyable.bg} 94%, #000000)`
      : `color-mix(in srgb, ${buyable.bg} 78%, #000000)`
    : theme.id === 'white'
    ? '#ECEEF0'
    : theme.id === 'charcoal'
    ? '#0C0D0F'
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
    buyable
      ? buyable.brandStrong
      : theme.id === 'sapphire'
      ? '#00CFFF'
      : theme.id === 'charcoal'
      ? '#FFFFFF'
      : brandColor,
  );
  root.style.setProperty(
    '--hp-brand-soft',
    buyable
      ? buyable.brandSoft
      : theme.id === 'white'
      ? 'rgba(24, 25, 27, 0.08)'
      : theme.id === 'charcoal'
      ? 'rgba(255, 255, 255, 0.10)'
      : theme.id === 'forest'
      ? 'rgba(129, 201, 149, 0.16)'
      : 'rgba(22, 119, 255, 0.18)',
  );
  root.style.setProperty(
    '--hp-cyan',
    buyable
      ? buyable.cyan
      : theme.id === 'sapphire'
      ? '#00CFFF'
      : theme.id === 'forest'
      ? '#81C995'
      : theme.muted,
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
  root.style.setProperty('--hp-glass-bg', glassChromeBg);
  root.style.setProperty('--hp-glass-bg-elevated', glassElevatedBg);
  root.style.setProperty('--hp-glass-bg-strong', glassStrongBg);
  root.style.setProperty(
    '--hp-glass-border',
    isLight ? 'rgba(24, 25, 27, 0.11)' : 'rgba(255, 255, 255, 0.13)',
  );
  root.style.setProperty(
    '--hp-glass-border-strong',
    isLight ? 'rgba(24, 25, 27, 0.20)' : 'rgba(255, 255, 255, 0.24)',
  );
  root.style.setProperty(
    '--hp-glass-specular',
    isLight
      ? 'inset 0 1px 0 rgba(255, 255, 255, 0.92), inset 0 -1px 0 rgba(0, 0, 0, 0.04)'
      : 'inset 0 1px 0 rgba(255, 255, 255, 0.20), inset 0 -1px 0 rgba(255, 255, 255, 0.04)',
  );
  root.style.setProperty(
    '--hp-glass-saturate',
    mode === 'glass' ? '160%' : '135%',
  );
  root.style.setProperty(
    '--hp-panel-blur',
    mode === 'solid' || reducedMotion
      ? '0px'
      : `${mode === 'glass' ? blurPx : Math.round(blurPx * 0.65)}px`,
  );
  root.style.setProperty('--hp-ambient-bg', ambientBg);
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
