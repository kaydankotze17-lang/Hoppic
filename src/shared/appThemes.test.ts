import test from 'node:test';
import assert from 'node:assert/strict';
import { BUYABLE_APP_THEMES, getBuyableAppThemeById } from './appThemes';

function relLuminance(hex: string): number {
  const clean = hex.replace('#', '');
  const r = parseInt(clean.slice(0, 2), 16) / 255;
  const g = parseInt(clean.slice(2, 4), 16) / 255;
  const b = parseInt(clean.slice(4, 6), 16) / 255;
  const f = (c: number) => (c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
}

function contrastRatio(a: string, b: string): number {
  const l1 = relLuminance(a);
  const l2 = relLuminance(b);
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}

test('All buyable app & Discord themes have unique IDs and WCAG AA contrast', () => {
  assert.ok(BUYABLE_APP_THEMES.length >= 16);
  const discordThemes = BUYABLE_APP_THEMES.filter((t) => t.group === 'discord');
  const hoppicThemes = BUYABLE_APP_THEMES.filter((t) => t.group === 'hoppic');
  assert.ok(discordThemes.length >= 8, 'Expected at least 8 Discord-inspired themes');
  assert.ok(hoppicThemes.length >= 8, 'Expected at least 8 HopPic curated themes');

  const ids = new Set<string>();
  for (const t of BUYABLE_APP_THEMES) {
    assert.ok(!ids.has(t.id), `Duplicate theme ID: ${t.id}`);
    ids.add(t.id);
    assert.ok(t.price >= 1000, `${t.id} should be meaningfully priced`);
    assert.equal(getBuyableAppThemeById(t.id)?.name, t.name);

    const textOnBg = contrastRatio(t.text, t.bg);
    const textOnSurface = contrastRatio(t.text, t.surface);
    const accentTextOnAccent = contrastRatio(t.accentText, t.accent);
    const mutedOnSurface = contrastRatio(t.muted, t.surface);

    assert.ok(textOnBg >= 7, `${t.id} text on bg contrast too low: ${textOnBg.toFixed(2)}`);
    assert.ok(textOnSurface >= 7, `${t.id} text on surface contrast too low: ${textOnSurface.toFixed(2)}`);
    assert.ok(accentTextOnAccent >= 4.2, `${t.id} accent text contrast too low: ${accentTextOnAccent.toFixed(2)}`);
    assert.ok(mutedOnSurface >= 4.2, `${t.id} muted text contrast too low: ${mutedOnSurface.toFixed(2)}`);
  }
});
