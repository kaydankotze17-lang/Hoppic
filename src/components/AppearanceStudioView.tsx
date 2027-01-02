/**
 * @file src/components/AppearanceStudioView.tsx
 * @description Clean, spacious Theme, Glass Transparency, Call Ringtone, and Profile Layout
 * studio with hairline section dividers and a live interactive feed + chat Markdown preview.
 */

import React, { useState } from 'react';
import { Bell, Check, Music2, Play, RotateCcw, Square } from 'lucide-react';
import { apiRequest } from '../lib/api';
import {
  getNotificationPermission,
  requestHopPicNotificationPermission,
} from '../lib/notifications';
import {
  HOPPIC_RINGTONES,
  getSavedRingtoneId,
  previewRingtone,
  saveRingtoneId,
  stopRingtone,
} from '../lib/ringtones';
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
import { ChatMarkdown } from './ChatMarkdown';
import { CustomSelect } from './ui/CustomSelect';

const PLUS_GRADIENTS = [
  { id: 'none', label: 'Solid Surface (No Gradient)', css: '' },
  { id: 'twilight', label: 'Twilight Slate', css: 'radial-gradient(circle at top right, rgba(139,92,246,0.18), transparent 55%)' },
  { id: 'emerald_mist', label: 'Emerald Mist', css: 'radial-gradient(circle at top left, rgba(129,201,149,0.16), transparent 55%)' },
  { id: 'cobalt_night', label: 'Cobalt Studio', css: 'radial-gradient(circle at bottom right, rgba(56,189,248,0.16), transparent 60%)' },
];

const THEME_SWATCHES: Array<{ id: ThemeId; label: string; bg: string; accent: string }> = [
  { id: 'charcoal', label: 'Grey & White', bg: '#1F2023', accent: '#F5F6F7' },
  { id: 'white', label: 'White', bg: '#F4F5F6', accent: '#18191B' },
  { id: 'forest', label: 'Forest', bg: '#131C18', accent: '#81C995' },
  { id: 'sapphire', label: 'Sapphire', bg: '#071426', accent: '#1677FF' },
];

export interface AppearanceStudioViewProps {
  currentUser: PrivateAccountDetails | null;
  activeTheme: ThemeId;
  onUserUpdated: (user: PrivateAccountDetails) => void;
  onThemePreviewChange?: (theme: ThemeId, appearance: AppearanceSettings) => void;
  onRequireAuth: () => void;
}

export const AppearanceStudioView: React.FC<AppearanceStudioViewProps> = ({
  currentUser,
  activeTheme,
  onUserUpdated,
  onThemePreviewChange,
  onRequireAuth,
}) => {
  const initialAppearance = currentUser?.appearance || createDefaultAppearanceSettings();
  const [themeId, setThemeId] = useState<ThemeId>(currentUser?.profileTheme || activeTheme || 'charcoal');
  const [draft, setDraft] = useState<AppearanceSettings>(initialAppearance);
  const [saving, setSaving] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [ringtoneId, setRingtoneId] = useState<string>(() => getSavedRingtoneId());
  const [previewingId, setPreviewingId] = useState<string | null>(null);
  const [notifPerm, setNotifPerm] = useState(() => getNotificationPermission());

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
      const sanitized = sanitizeAppearanceForTier(draft, true, currentUser.appearance);
      const res = await apiRequest<{ user: PrivateAccountDetails; appearance: AppearanceSettings }>(
        '/api/appearance',
        {
          method: 'PATCH',
          body: JSON.stringify({ ...sanitized, profileTheme: themeId }),
        },
      );
      onUserUpdated(res.user);
      setStatusMsg('Appearance saved.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to save appearance.');
    } finally {
      setSaving(false);
    }
  };

  const handleReset = () => {
    previewUpdate('charcoal', createDefaultAppearanceSettings());
    setStatusMsg('Preview reset to Grey & White defaults.');
  };

  const handlePreviewRingtone = (id: string) => {
    if (previewingId === id) {
      stopRingtone();
      setPreviewingId(null);
      return;
    }
    setRingtoneId(id);
    saveRingtoneId(id);
    setPreviewingId(id);
    previewRingtone(id);
    window.setTimeout(() => {
      setPreviewingId((cur: string | null) => (cur === id ? null : cur));
    }, 2400);
  };

  const handleRequestNotifications = async () => {
    const result = await requestHopPicNotificationPermission();
    setNotifPerm(result);
  };

  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-6 pb-24 sm:px-6 lg:py-8">
      {/* Clean unboxed studio header */}
      <header className="flex flex-wrap items-end justify-between gap-4 border-b border-[var(--hp-border)] pb-5">
        <div>
          <h1 className="font-display text-2xl font-extrabold tracking-tight text-[var(--hp-text)] sm:text-3xl">
            Appearance Studio
          </h1>
          <p className="mt-1 text-sm text-[var(--hp-muted)]">
            Tune surface theme, glass depth, call ringtones, and profile framing.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleReset}
            className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-[var(--hp-border-strong)] px-3.5 text-xs font-semibold text-[var(--hp-text)] hover:bg-[var(--hp-surface-2)]"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>Reset</span>
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={() => void handleSave()}
            className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-[var(--hp-brand)] px-5 text-xs font-bold text-[var(--hp-accent-text)] transition hover:brightness-110 disabled:opacity-60"
          >
            <Check className="h-3.5 w-3.5" />
            <span>{saving ? 'Saving...' : 'Save Changes'}</span>
          </button>
        </div>
      </header>

      {statusMsg && (
        <div className="mt-4 rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-4 py-2.5 text-xs font-medium text-emerald-300">
          {statusMsg}
        </div>
      )}
      {errorMsg && (
        <div className="mt-4 rounded-xl border border-[var(--hp-danger-border)] bg-[var(--hp-danger-bg)] px-4 py-2.5 text-xs text-[var(--hp-danger-text)]">
          {errorMsg}
        </div>
      )}

      {/* Spacious 2-column hairline layout */}
      <div className="mt-6 grid grid-cols-1 gap-8 lg:grid-cols-12 lg:gap-10">
        {/* Controls Column */}
        <div className="divide-y divide-[var(--hp-border)] lg:col-span-7">
          {/* 1. Theme & Surface */}
          <section className="space-y-5 pb-7">
            <div>
              <h2 className="text-base font-bold text-[var(--hp-text)]">Theme &amp; Accent</h2>
              <p className="mt-0.5 text-xs text-[var(--hp-muted)]">
                Applied across feed, communities, and inbox with automatic contrast.
              </p>
            </div>

            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {THEME_SWATCHES.map((sw) => {
                const active = themeId === sw.id;
                return (
                  <button
                    key={sw.id}
                    type="button"
                    onClick={() => previewUpdate(sw.id, draft)}
                    className={`flex flex-col items-start gap-2.5 rounded-2xl border p-3 text-left transition ${
                      active
                        ? 'border-[var(--hp-brand)] bg-[var(--hp-surface-2)]'
                        : 'border-[var(--hp-border)] hover:border-[var(--hp-border-strong)]'
                    }`}
                  >
                    <div
                      className="flex h-10 w-full items-end justify-end rounded-lg p-1.5"
                      style={{ backgroundColor: sw.bg }}
                    >
                      <span className="h-3 w-3 rounded-full" style={{ backgroundColor: sw.accent }} />
                    </div>
                    <span className="text-xs font-semibold text-[var(--hp-text)]">{sw.label}</span>
                  </button>
                );
              })}
            </div>

            <div>
              <label className="mb-2 block text-xs font-medium text-[var(--hp-muted)]">Accent Color</label>
              <div className="flex flex-wrap items-center gap-2.5">
                {FREE_ACCENT_PALETTE.map((hex) => (
                  <button
                    key={hex}
                    type="button"
                    aria-label={`Select accent color ${hex}`}
                    onClick={() => previewUpdate(themeId, { ...draft, accentHex: hex })}
                    className={`h-9 w-9 rounded-full border-2 transition ${
                      draft.accentHex.toUpperCase() === hex
                        ? 'scale-110 border-white shadow-md'
                        : 'border-transparent opacity-80 hover:opacity-100'
                    }`}
                    style={{ backgroundColor: hex }}
                  />
                ))}
                <input
                  type="color"
                  aria-label="Custom accent color picker"
                  value={draft.accentHex}
                  onChange={(e) => previewUpdate(themeId, { ...draft, accentHex: e.target.value })}
                  className="h-9 w-11 cursor-pointer rounded-lg border border-[var(--hp-border-strong)] bg-transparent p-0.5"
                />
              </div>
            </div>
          </section>

          {/* 2. Glass & Depth */}
          <section className="space-y-5 py-7">
            <div>
              <h2 className="text-base font-bold text-[var(--hp-text)]">Transparency &amp; Backdrop</h2>
              <p className="mt-0.5 text-xs text-[var(--hp-muted)]">
                Switch between solid matte surfaces or layered translucent panels.
              </p>
            </div>

            <div className="grid grid-cols-3 gap-2 rounded-xl bg-[var(--hp-surface)] p-1">
              {(['solid', 'balanced', 'glass'] as TransparencyMode[]).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => previewUpdate(themeId, { ...draft, transparencyMode: mode })}
                  className={`min-h-[38px] rounded-lg text-xs font-semibold capitalize transition ${
                    draft.transparencyMode === mode
                      ? 'bg-[var(--hp-brand)] text-[var(--hp-accent-text)] shadow-sm'
                      : 'text-[var(--hp-muted)] hover:text-[var(--hp-text)]'
                  }`}
                >
                  {mode}
                </button>
              ))}
            </div>

            <div>
              <label className="mb-1.5 flex items-center justify-between text-xs font-medium text-[var(--hp-muted)]">
                <span>Glass Blur Intensity</span>
                <span className="font-mono-nums text-[var(--hp-text)]">{draft.glassIntensity}px</span>
              </label>
              <input
                type="range"
                min={6}
                max={28}
                value={draft.glassIntensity}
                onChange={(e) =>
                  previewUpdate(themeId, { ...draft, glassIntensity: Number(e.target.value) })
                }
                className="w-full accent-[var(--hp-brand)]"
              />
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <CustomSelect
                label="Background Gradient"
                value={draft.gradientPreset}
                options={PLUS_GRADIENTS.map((g) => ({ value: g.id, label: g.label }))}
                onChange={(val) => {
                  const found = PLUS_GRADIENTS.find((g) => g.id === val);
                  previewUpdate(themeId, {
                    ...draft,
                    gradientPreset: val,
                    customGradientCss: found?.css || '',
                  });
                }}
              />
              <CustomSelect
                label="Comments Panel Height"
                value={draft.commentPanelHeight}
                options={[
                  { value: 'compact', label: 'Compact (32%)' },
                  { value: 'standard', label: 'Standard (50%)' },
                  { value: 'tall', label: 'Tall (72%)' },
                ]}
                onChange={(val) =>
                  previewUpdate(themeId, { ...draft, commentPanelHeight: val as CommentPanelHeightMode })
                }
              />
            </div>
          </section>

          {/* 3. Profile Framing */}
          <section className="space-y-4 py-7">
            <div>
              <h2 className="text-base font-bold text-[var(--hp-text)]">Profile Presentation</h2>
              <p className="mt-0.5 text-xs text-[var(--hp-muted)]">
                Choose how your profile showcase and avatar frame render.
              </p>
            </div>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <CustomSelect
                label="Profile Layout"
                value={draft.profileLayout}
                options={[
                  { value: 'classic', label: 'Classic Grid' },
                  { value: 'spotlight', label: 'Creator Spotlight' },
                  { value: 'showcase', label: 'Cinema Showcase' },
                ]}
                onChange={(val) =>
                  previewUpdate(themeId, { ...draft, profileLayout: val as ProfileLayoutStyle })
                }
              />
              <CustomSelect
                label="Frame Style"
                value={draft.profileDecoration}
                options={[
                  { value: 'none', label: 'None' },
                  { value: 'aurora_frame', label: 'Aurora Hairline' },
                  { value: 'editorial_rule', label: 'Editorial Rule' },
                  { value: 'sage_crest', label: 'Sage Crest Border' },
                ]}
                onChange={(val) =>
                  previewUpdate(themeId, { ...draft, profileDecoration: val as ProfileDecorationId })
                }
              />
            </div>
          </section>

          {/* 4. Sound & Notifications */}
          <section className="space-y-4 pt-7">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="flex items-center gap-2 text-base font-bold text-[var(--hp-text)]">
                  <Music2 className="h-4 w-4 text-[var(--hp-brand)]" />
                  <span>Call Ringtone</span>
                </h2>
                <p className="mt-0.5 text-xs text-[var(--hp-muted)]">
                  Original synth loops synthesized live — tap to preview and select.
                </p>
              </div>
              <button
                type="button"
                onClick={() => void handleRequestNotifications()}
                disabled={notifPerm === 'granted'}
                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-[var(--hp-border-strong)] px-3 text-xs font-semibold text-[var(--hp-text)] hover:bg-[var(--hp-surface-2)] disabled:opacity-60"
              >
                <Bell className="h-3.5 w-3.5" />
                <span>
                  {notifPerm === 'granted'
                    ? 'Alerts Enabled'
                    : notifPerm === 'denied'
                    ? 'Alerts Blocked'
                    : 'Enable Alerts'}
                </span>
              </button>
            </div>

            <div className="divide-y divide-[var(--hp-border)]/70 rounded-2xl border border-[var(--hp-border)] bg-[var(--hp-surface)]">
              {HOPPIC_RINGTONES.map((tone) => {
                const selected = ringtoneId === tone.id;
                const playing = previewingId === tone.id;
                return (
                  <div
                    key={tone.id}
                    className={`flex items-center justify-between gap-3 px-4 py-3 ${
                      selected ? 'bg-[var(--hp-brand)]/10' : ''
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setRingtoneId(tone.id);
                        saveRingtoneId(tone.id);
                      }}
                      className="min-w-0 flex-1 text-left"
                    >
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-bold text-[var(--hp-text)]">{tone.name}</span>
                        {selected && <span className="text-[11px] font-semibold text-[var(--hp-brand)]">Active</span>}
                      </div>
                      <p className="truncate text-[11px] text-[var(--hp-muted)]">{tone.vibe}</p>
                    </button>
                    <button
                      type="button"
                      onClick={() => handlePreviewRingtone(tone.id)}
                      aria-label={playing ? `Stop ${tone.name}` : `Preview ${tone.name}`}
                      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-[var(--hp-border-strong)] bg-[var(--hp-bg)] text-[var(--hp-text)] hover:bg-[var(--hp-surface-2)]"
                    >
                      {playing ? <Square className="h-3.5 w-3.5 fill-current" /> : <Play className="ml-0.5 h-3.5 w-3.5 fill-current" />}
                    </button>
                  </div>
                );
              })}
            </div>
          </section>
        </div>

        {/* Sticky Live Preview Column */}
        <aside className="lg:col-span-5">
          <div className="sticky top-6 space-y-4">
            <div className="flex items-center justify-between text-xs text-[var(--hp-muted)]">
              <span className="font-semibold text-[var(--hp-text)]">Live Preview</span>
              <span className="capitalize">
                {themeId} · {draft.transparencyMode}
              </span>
            </div>

            <div
              className="overflow-hidden rounded-3xl border border-[var(--hp-border-strong)] p-5 text-white"
              style={{
                background:
                  draft.customGradientCss
                    ? `${draft.customGradientCss}, linear-gradient(155deg, #0b1428 0%, #070b14 100%)`
                    : 'linear-gradient(155deg, #0b1428 0%, #070b14 100%)',
              }}
            >
              {/* Mock Feed Header */}
              <div className="flex items-center justify-between pb-4">
                <div className="flex items-center gap-2.5">
                  <div
                    className="flex h-9 w-9 items-center justify-center rounded-full text-xs font-extrabold text-white"
                    style={{ backgroundColor: draft.accentHex }}
                  >
                    HP
                  </div>
                  <div>
                    <div className="text-xs font-bold">@studio_preview</div>
                    <div className="text-[11px] text-white/60">2m ago · {draft.profileLayout}</div>
                  </div>
                </div>
                <span
                  className="rounded-lg px-3 py-1 text-[11px] font-bold text-white"
                  style={{ backgroundColor: draft.accentHex }}
                >
                  Follow
                </span>
              </div>

              {/* Chat Markdown Sample inside Translucent Panel */}
              <div className="hp-panel-surface rounded-2xl border border-white/10 p-4 text-[var(--hp-text)] space-y-2">
                <ChatMarkdown
                  text={'# Night Session\nCheck this *clean* Markdown snippet:\n```py\nprint("hello hoppic")\n```'}
                />
                <div className="flex items-center gap-2 pt-2">
                  <div className="h-9 flex-1 rounded-xl border border-[var(--hp-border)] bg-[var(--hp-bg)] px-3 text-xs leading-9 text-[var(--hp-muted)]">
                    Add a comment...
                  </div>
                  <span
                    className="flex h-9 items-center rounded-xl px-3.5 text-xs font-bold text-white"
                    style={{ backgroundColor: draft.accentHex }}
                  >
                    Post
                  </span>
                </div>
              </div>
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
};
