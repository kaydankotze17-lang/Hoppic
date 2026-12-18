/**
 * @file src/components/AppearanceStudioView.tsx
 * @description Theme & Interface Transparency Customisation Studio (Free & HopPic Plus tiers)
 * with live visual preview, reset-to-default, and reduced-motion/WCAG fallback guarantees.
 */

import React, { useState } from 'react';
import { apiRequest } from '../lib/api';
import { applyThemeToDocument } from '../lib/themes';
import {
  FREE_ACCENT_PALETTE,
  createDefaultAppearanceSettings,
  sanitizeAppearanceForTier,
} from '../shared/platformEngines';
import type {
  AppearanceSettings,
  CommentPanelHeightMode,
  PrivateAccountDetails,
  ProfileDecorationId,
  ProfileLayoutStyle,
  ThemeId,
  TransparencyMode,
} from '../shared/types';
import { CustomSelect } from './ui/CustomSelect';

const PLUS_GRADIENTS = [
  { id: 'none', label: 'None (Solid Theme Surface)', css: '' },
  { id: 'twilight', label: 'Twilight Slate Gradient', css: 'radial-gradient(circle at top right, rgba(139,92,246,0.18), transparent 55%)' },
  { id: 'emerald_mist', label: 'Emerald Mist Gradient', css: 'radial-gradient(circle at top left, rgba(129,201,149,0.16), transparent 55%)' },
  { id: 'cobalt_night', label: 'Cobalt Studio Gradient', css: 'radial-gradient(circle at bottom right, rgba(56,189,248,0.16), transparent 60%)' },
];

export interface AppearanceStudioViewProps {
  currentUser: PrivateAccountDetails | null;
  activeTheme: ThemeId;
  onUserUpdated: (user: PrivateAccountDetails) => void;
  onThemePreviewChange?: (theme: ThemeId, appearance: AppearanceSettings) => void;
  onOpenPlus: () => void;
  onRequireAuth: () => void;
}

export const AppearanceStudioView: React.FC<AppearanceStudioViewProps> = ({
  currentUser,
  activeTheme,
  onUserUpdated,
  onThemePreviewChange,
  onOpenPlus,
  onRequireAuth,
}) => {
  const isPlus = Boolean(currentUser?.isPlus);
  const initialAppearance = currentUser?.appearance || createDefaultAppearanceSettings();
  const [themeId, setThemeId] = useState<ThemeId>(currentUser?.profileTheme || activeTheme || 'sapphire');
  const [draft, setDraft] = useState<AppearanceSettings>(initialAppearance);
  const [saving, setSaving] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const previewUpdate = (nextTheme: ThemeId, nextDraft: AppearanceSettings) => {
    setThemeId(nextTheme);
    setDraft(nextDraft);
    applyThemeToDocument(
      nextTheme,
      currentUser?.profileFont || 'system',
      currentUser?.profileTextSize || 'default',
      Boolean(currentUser?.reducedMotion),
      nextDraft,
    );
    onThemePreviewChange?.(nextTheme, nextDraft);
  };

  const handleSave = async () => {
    if (!currentUser) {
      onRequireAuth();
      return;
    }
    setSaving(true);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const sanitized = sanitizeAppearanceForTier(draft, isPlus, currentUser.appearance);
      const res = await apiRequest<{ user: PrivateAccountDetails; appearance: AppearanceSettings }>(
        '/api/appearance',
        {
          method: 'PATCH',
          body: JSON.stringify({ ...sanitized, profileTheme: themeId }),
        },
      );
      onUserUpdated(res.user);
      setStatusMsg('Appearance preferences saved across your HopPic workspace.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to save appearance.');
    } finally {
      setSaving(false);
    }
  };

  const handleReset = () => {
    const defaults = createDefaultAppearanceSettings();
    previewUpdate('sapphire', defaults);
    setStatusMsg('Reset live preview to Electric Sapphire + Balanced defaults. Save to persist.');
  };

  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4 border-b border-[var(--hp-border)] pb-4">
        <div>
          <h1 className="font-display text-2xl font-semibold text-[var(--hp-text)]">
            Appearance Studio
          </h1>
          <p className="mt-1 text-sm text-[var(--hp-muted)]">
            Customize themes, interface transparency, comment dock density, and profile presentation.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={handleReset}
            className="min-h-[44px] rounded-xl border border-[var(--hp-border-strong)] px-4 py-2 text-sm font-medium text-[var(--hp-text)] hover:bg-[var(--hp-surface-2)] whitespace-nowrap"
          >
            Reset to Default
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={() => void handleSave()}
            className="min-h-[44px] rounded-xl bg-[var(--hp-brand)] px-5 py-2 text-sm font-medium text-white hover:opacity-90 disabled:opacity-60 whitespace-nowrap"
          >
            {saving ? 'Saving...' : 'Save Appearance'}
          </button>
        </div>
      </div>

      {statusMsg && (
        <div className="mb-4 rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-300">
          {statusMsg}
        </div>
      )}
      {errorMsg && (
        <div className="mb-4 rounded-xl border border-[var(--hp-danger-border)] bg-[var(--hp-danger-bg)] px-4 py-3 text-sm text-[var(--hp-danger-text)]">
          {errorMsg}
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Controls Column */}
        <div className="space-y-6 lg:col-span-7">
          {/* Free Tier Controls */}
          <section className="hp-panel-surface rounded-2xl border border-[var(--hp-border)] p-6 space-y-5">
            <div>
              <h2 className="text-lg font-semibold text-[var(--hp-text)]">Core Theme & Transparency (Free)</h2>
              <p className="mt-1 text-xs text-[var(--hp-muted)]">
                Available on every account with automatic contrast and Solid mode fallback.
              </p>
            </div>

            <div>
              <label className="mb-2 block text-xs font-medium text-[var(--hp-muted)]">Base Surface Theme</label>
              <div className="grid grid-cols-3 gap-2.5">
                {(['charcoal', 'white', 'forest'] as ThemeId[]).map((id) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => previewUpdate(id, draft)}
                    className={`min-h-[44px] rounded-xl border px-3 py-2 text-sm font-medium capitalize transition-colors ${
                      themeId === id
                        ? 'border-[var(--hp-brand)] bg-[var(--hp-brand)] text-white'
                        : 'border-[var(--hp-border-strong)] text-[var(--hp-text)] hover:bg-[var(--hp-surface-2)]'
                    }`}
                  >
                    {id}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="mb-2 block text-xs font-medium text-[var(--hp-muted)]">
                Interface Transparency Mode
              </label>
              <div className="grid grid-cols-3 gap-2.5">
                {(['solid', 'balanced', 'glass'] as TransparencyMode[]).map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => previewUpdate(themeId, { ...draft, transparencyMode: mode })}
                    className={`min-h-[44px] rounded-xl border px-3 py-2 text-sm font-medium capitalize transition-colors ${
                      draft.transparencyMode === mode
                        ? 'border-[var(--hp-brand)] bg-[var(--hp-brand)] text-white'
                        : 'border-[var(--hp-border-strong)] text-[var(--hp-text)] hover:bg-[var(--hp-surface-2)]'
                    }`}
                  >
                    {mode}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-2 block text-xs font-medium text-[var(--hp-muted)]">Accent Color</label>
                <div className="flex flex-wrap items-center gap-2">
                  {FREE_ACCENT_PALETTE.map((hex) => (
                    <button
                      key={hex}
                      type="button"
                      aria-label={`Select accent color ${hex}`}
                      onClick={() => previewUpdate(themeId, { ...draft, accentHex: hex })}
                      className={`h-10 w-10 rounded-xl border-2 transition-transform ${
                        draft.accentHex.toUpperCase() === hex
                          ? 'scale-105 border-white'
                          : 'border-transparent opacity-80 hover:opacity-100'
                      }`}
                      style={{ backgroundColor: hex }}
                    />
                  ))}
                  {isPlus && (
                    <input
                      type="color"
                      aria-label="Custom Plus accent color picker"
                      value={draft.accentHex}
                      onChange={(e) => previewUpdate(themeId, { ...draft, accentHex: e.target.value })}
                      className="h-10 w-12 cursor-pointer rounded-lg border border-[var(--hp-border-strong)] bg-transparent p-0.5"
                    />
                  )}
                </div>
              </div>

              <CustomSelect
                label="Floating Comments Panel Height"
                value={draft.commentPanelHeight}
                options={[
                  { value: 'compact', label: 'Compact (32% height)' },
                  { value: 'standard', label: 'Standard (50% height)' },
                  { value: 'tall', label: 'Tall (72% height)' },
                ]}
                onChange={(val) =>
                  previewUpdate(themeId, { ...draft, commentPanelHeight: val as CommentPanelHeightMode })
                }
              />
            </div>
          </section>

          {/* HopPic Plus Studio Section */}
          <section className="hp-panel-surface rounded-2xl border border-[var(--hp-border)] p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-lg font-semibold text-[var(--hp-text)]">
                  HopPic Plus Studio {isPlus ? '· Unlocked' : '· Plus Upgrade'}
                </h2>
                <p className="mt-1 text-xs text-[var(--hp-muted)]">
                  Custom backdrop gradients, fine glass intensity, and profile spotlight layouts.
                </p>
              </div>
              {!isPlus && (
                <button
                  type="button"
                  onClick={onOpenPlus}
                  className="min-h-[40px] rounded-xl bg-[var(--hp-brand)] px-4 py-1.5 text-xs font-medium text-white hover:opacity-90"
                >
                  Explore HopPic Plus
                </button>
              )}
            </div>

            <div className={`space-y-4 ${!isPlus ? 'opacity-60' : ''}`}>
              <CustomSelect
                label="Custom Background Gradient"
                value={draft.gradientPreset}
                options={PLUS_GRADIENTS.map((g) => ({ value: g.id, label: g.label }))}
                onChange={(val) => {
                  if (!isPlus) return onOpenPlus();
                  const found = PLUS_GRADIENTS.find((g) => g.id === val);
                  previewUpdate(themeId, {
                    ...draft,
                    gradientPreset: val,
                    customGradientCss: found?.css || '',
                  });
                }}
              />

              <div>
                <label className="mb-1.5 flex items-center justify-between text-xs font-medium text-[var(--hp-muted)]">
                  <span>Glass Blur Strength</span>
                  <span className="font-mono-nums">{draft.glassIntensity}px</span>
                </label>
                <input
                  type="range"
                  min={6}
                  max={28}
                  disabled={!isPlus}
                  value={draft.glassIntensity}
                  onChange={(e) =>
                    previewUpdate(themeId, { ...draft, glassIntensity: Number(e.target.value) })
                  }
                  className="w-full accent-[var(--hp-brand)]"
                />
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <CustomSelect
                  label="Profile Layout Style"
                  value={draft.profileLayout}
                  options={[
                    { value: 'classic', label: 'Classic Grid' },
                    { value: 'spotlight', label: 'Creator Spotlight' },
                    { value: 'showcase', label: 'Cinema Showcase' },
                  ]}
                  onChange={(val) => {
                    if (!isPlus) return onOpenPlus();
                    previewUpdate(themeId, { ...draft, profileLayout: val as ProfileLayoutStyle });
                  }}
                />
                <CustomSelect
                  label="Profile Frame Decoration"
                  value={draft.profileDecoration}
                  options={[
                    { value: 'none', label: 'None' },
                    { value: 'aurora_frame', label: 'Aurora Hairline' },
                    { value: 'editorial_rule', label: 'Editorial Rule' },
                    { value: 'sage_crest', label: 'Sage Crest Border' },
                  ]}
                  onChange={(val) => {
                    if (!isPlus) return onOpenPlus();
                    previewUpdate(themeId, { ...draft, profileDecoration: val as ProfileDecorationId });
                  }}
                />
              </div>
            </div>
          </section>
        </div>

        {/* Live Interactive Preview Column */}
        <div className="lg:col-span-5">
          <div className="sticky top-6 hp-panel-surface rounded-2xl border border-[var(--hp-border-strong)] p-5">
            <div className="flex items-center justify-between text-xs text-[var(--hp-muted)]">
              <span>Live Interface Preview</span>
              <span className="capitalize">
                {themeId} · {draft.transparencyMode}
              </span>
            </div>

            <div className="relative mt-4 overflow-hidden rounded-2xl border border-[var(--hp-border)] bg-gradient-to-br from-slate-900 via-slate-800 to-zinc-900 p-4 text-white">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-white/80">@creator_preview</span>
                <span
                  className="rounded-md px-2 py-0.5 text-[11px] font-medium text-white"
                  style={{ backgroundColor: draft.accentHex }}
                >
                  Follow
                </span>
              </div>

              <div className="mt-12 hp-panel-surface rounded-xl border border-[var(--hp-border-strong)] p-3.5 text-[var(--hp-text)]">
                <div className="text-xs font-semibold">Floating Translucent Comments ({draft.commentPanelHeight})</div>
                <p className="mt-1 text-xs text-[var(--hp-muted)]">
                  WCAG contrast stays readable over video frames in {draft.transparencyMode} mode.
                </p>
                <div className="mt-3 flex items-center gap-2">
                  <div className="h-8 flex-1 rounded-lg border border-[var(--hp-border)] bg-[var(--hp-bg)] px-2.5 text-xs leading-8 text-[var(--hp-muted)]">
                    Add a comment...
                  </div>
                  <span
                    className="rounded-lg px-3 py-1.5 text-xs font-medium text-white"
                    style={{ backgroundColor: draft.accentHex }}
                  >
                    Post
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
