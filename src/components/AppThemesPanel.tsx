/**
 * @file src/components/AppThemesPanel.tsx
 * @description Shared storefront & settings gallery for buyable full-app themes,
 * featuring Discord Classic / Nitro-inspired themes and signature HopPic dark & light
 * themes. Supports instant live preview, HopCoins purchase, equip/reset, and Founder unlocks.
 */

import React, { useEffect, useState } from 'react';
import { Check, Coins, Eye, Lock, Palette, RotateCcw, Sparkles, Undo2, Wand2 } from 'lucide-react';
import { apiRequest } from '../lib/api';
import { playPurchaseSound } from '../lib/soundFx';
import { BUYABLE_APP_THEMES, type AppThemeGroup, type BuyableAppTheme } from '../shared/appThemes';
import { formatHopCoins, STORE_RARITY_META } from '../shared/storeCatalog';
import type { PrivateAccountDetails } from '../shared/types';

interface AppThemesPanelProps {
  currentUser: PrivateAccountDetails | null;
  previewThemeId: string | null;
  onPreviewTheme: (themeId: string | null) => void;
  onRequireAuth: () => void;
  onUserUpdated: (user: PrivateAccountDetails) => void;
  compact?: boolean;
}

export const AppThemesPanel: React.FC<AppThemesPanelProps> = ({
  currentUser,
  previewThemeId,
  onPreviewTheme,
  onRequireAuth,
  onUserUpdated,
  compact = false,
}) => {
  const [group, setGroup] = useState<'all' | AppThemeGroup>('all');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [canGrant, setCanGrant] = useState(false);
  const [grantBusy, setGrantBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [serverOwned, setServerOwned] = useState<string[]>([]);
  const [serverCoins, setServerCoins] = useState<number>(0);

  useEffect(() => {
    let cancelled = false;
    apiRequest<{
      ownedAppThemeIds: string[];
      hopCoins: number;
      canFounderGrant: boolean;
    }>('/api/store/themes')
      .then((res) => {
        if (cancelled) return;
        setServerOwned(Array.isArray(res.ownedAppThemeIds) ? res.ownedAppThemeIds : []);
        setServerCoins(Number(res.hopCoins) || 0);
        setCanGrant(Boolean(res.canFounderGrant));
      })
      .catch(() => {
        // Fallback smoothly to currentUser fields
      });
    return () => {
      cancelled = true;
    };
  }, [currentUser?.id]);

  const ownedSet = new Set(currentUser?.ownedAppThemeIds || serverOwned);
  const equippedId = currentUser?.equippedAppThemeId ?? null;
  const coins = currentUser?.hopCoins ?? serverCoins ?? 0;

  const visibleThemes = BUYABLE_APP_THEMES.filter((t) =>
    group === 'all' ? true : t.group === group,
  );

  async function handleBuy(theme: BuyableAppTheme) {
    if (!currentUser) {
      onRequireAuth();
      return;
    }
    setBusyId(theme.id);
    setError(null);
    setNotice(null);
    try {
      const res = await apiRequest<{ user: PrivateAccountDetails }>('/api/store/themes/buy', {
        method: 'POST',
        body: JSON.stringify({ themeId: theme.id }),
      });
      onPreviewTheme(null);
      onUserUpdated(res.user);
      setServerOwned(res.user.ownedAppThemeIds || []);
      setNotice(`Purchased & equipped "${theme.name}"!`);
      playPurchaseSound();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to purchase theme.');
    } finally {
      setBusyId(null);
    }
  }

  async function handleEquip(themeId: string | null) {
    if (!currentUser) {
      onRequireAuth();
      return;
    }
    setBusyId(themeId || '__reset__');
    setError(null);
    setNotice(null);
    try {
      const res = await apiRequest<{ user: PrivateAccountDetails }>('/api/store/themes/equip', {
        method: 'POST',
        body: JSON.stringify({ themeId }),
      });
      onPreviewTheme(null);
      onUserUpdated(res.user);
      setNotice(
        themeId
          ? `Equipped theme "${BUYABLE_APP_THEMES.find((t) => t.id === themeId)?.name || 'Custom'}".`
          : 'Reverted to your default HopPic theme.',
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to switch theme.');
    } finally {
      setBusyId(null);
    }
  }

  async function handleFounderAction(payload: { grantAll?: boolean; revokeAll?: boolean; themeId?: string }) {
    setGrantBusy(true);
    setError(null);
    setNotice(null);
    try {
      const res = await apiRequest<{ user: PrivateAccountDetails }>('/api/store/themes/grant', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      onUserUpdated(res.user);
      setServerOwned(res.user.ownedAppThemeIds || []);
      setNotice(
        payload.revokeAll
          ? 'Revoked all granted app themes.'
          : payload.grantAll
          ? 'Unlocked all Discord & HopPic app themes!'
          : 'Theme unlocked!',
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Founder theme action failed.');
    } finally {
      setGrantBusy(false);
    }
  }

  return (
    <div className="space-y-4">
      {/* Header + Filter Controls */}
      <div className="rounded-2xl border border-[var(--hp-border)] bg-[var(--hp-surface)] p-4 sm:p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2 text-base font-extrabold text-[var(--hp-text)]">
              <Palette className="h-5 w-5" style={{ color: 'var(--hp-accent)' }} />
              <span>App &amp; Discord Themes</span>
            </div>
            <p className="mt-1 text-xs text-[var(--hp-muted)]">
              Preview any theme live across the whole site before buying. Every palette is tuned for crisp text contrast and smooth surfaces.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {equippedId && (
              <button
                type="button"
                disabled={busyId === '__reset__'}
                onClick={() => void handleEquip(null)}
                className="inline-flex min-h-[34px] items-center gap-1.5 rounded-xl border border-[var(--hp-border)] bg-[var(--hp-bg)] px-3 text-xs font-semibold text-[var(--hp-text)] hover:border-[var(--hp-border-strong)]"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>Default Theme</span>
              </button>
            )}
            {compact && (
              <div className="inline-flex min-h-[34px] items-center gap-1.5 rounded-xl border border-amber-500/40 bg-amber-500/15 px-3 font-mono-nums text-xs font-bold text-amber-800 dark:text-amber-300">
                <Coins className="h-3.5 w-3.5" />
                <span>{formatHopCoins(coins)} HC</span>
              </div>
            )}
          </div>
        </div>

        {/* Group Segmented Bar */}
        <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
          <div className="inline-flex rounded-xl border border-[var(--hp-border)] bg-[var(--hp-bg)] p-1 text-xs font-semibold">
            {(
              [
                { id: 'all', label: `All (${BUYABLE_APP_THEMES.length})` },
                { id: 'discord', label: 'Discord & Nitro (8)' },
                { id: 'hoppic', label: 'HopPic Curated (8)' },
              ] as const
            ).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setGroup(item.id)}
                className={`min-h-[32px] rounded-lg px-3 transition-colors ${
                  group === item.id
                    ? 'text-white shadow-sm'
                    : 'text-[var(--hp-muted)] hover:text-[var(--hp-text)]'
                }`}
                style={
                  group === item.id
                    ? { backgroundColor: 'var(--hp-accent)', color: 'var(--hp-accent-text)' }
                    : undefined
                }
              >
                {item.label}
              </button>
            ))}
          </div>

          {canGrant && (
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={grantBusy}
                onClick={() => void handleFounderAction({ grantAll: true })}
                className="inline-flex min-h-[34px] items-center gap-1.5 rounded-xl border border-amber-500/50 bg-amber-500/20 px-3 text-xs font-bold text-amber-800 dark:text-amber-200 hover:bg-amber-500/30 disabled:opacity-50"
              >
                <Wand2 className="h-3.5 w-3.5" />
                <span>Unlock All Themes</span>
              </button>
              <button
                type="button"
                disabled={grantBusy}
                onClick={() => void handleFounderAction({ revokeAll: true })}
                className="inline-flex min-h-[34px] items-center gap-1.5 rounded-xl border border-rose-500/45 bg-rose-500/15 px-3 text-xs font-bold text-rose-800 dark:text-rose-200 hover:bg-rose-500/25 disabled:opacity-50"
              >
                <Undo2 className="h-3.5 w-3.5" />
                <span>Undo Unlock All</span>
              </button>
            </div>
          )}
        </div>

        {notice && (
          <div className="mt-3 rounded-xl border border-emerald-500/35 bg-emerald-500/15 px-3.5 py-2 text-xs font-semibold text-emerald-800 dark:text-emerald-200">
            {notice}
          </div>
        )}
        {error && (
          <div className="mt-3 rounded-xl border border-rose-500/35 bg-rose-500/15 px-3.5 py-2 text-xs font-semibold text-rose-800 dark:text-rose-200">
            {error}
          </div>
        )}
      </div>

      {/* Theme Cards Grid */}
      <div className={`grid grid-cols-1 gap-3.5 ${compact ? 'sm:grid-cols-2' : 'sm:grid-cols-2 xl:grid-cols-3'}`}>
        {visibleThemes.map((theme) => {
          const owned = ownedSet.has(theme.id);
          const isEquipped = equippedId === theme.id;
          const isPreviewing = previewThemeId === theme.id;
          const affordable = coins >= theme.price;
          const rarity = STORE_RARITY_META[theme.rarity];

          return (
            <article
              key={theme.id}
              className={`flex flex-col overflow-hidden rounded-2xl border transition-all ${
                isEquipped || isPreviewing
                  ? 'border-[var(--hp-accent)] ring-1 ring-[var(--hp-accent)]/40'
                  : 'border-[var(--hp-border)] hover:border-[var(--hp-border-strong)]'
              } bg-[var(--hp-surface)]`}
            >
              {/* Live Mini App Mockup Preview */}
              <div
                className="relative h-28 w-full overflow-hidden border-b p-3"
                style={{
                  backgroundColor: theme.bg,
                  backgroundImage: theme.customBg !== 'none' ? theme.customBg : undefined,
                  borderColor: theme.border,
                }}
              >
                <div className="flex h-full gap-2">
                  {/* Mini Sidebar */}
                  <div
                    className="flex w-11 shrink-0 flex-col gap-1.5 rounded-lg border p-1.5"
                    style={{ backgroundColor: theme.surface, borderColor: theme.border }}
                  >
                    <div
                      className="h-2.5 w-full rounded"
                      style={{ backgroundColor: theme.accent }}
                    />
                    <div
                      className="h-1.5 w-4/5 rounded opacity-55"
                      style={{ backgroundColor: theme.muted }}
                    />
                    <div
                      className="h-1.5 w-3/4 rounded opacity-40"
                      style={{ backgroundColor: theme.muted }}
                    />
                    <div
                      className="mt-auto h-2 w-full rounded opacity-35"
                      style={{ backgroundColor: theme.surface2 }}
                    />
                  </div>
                  {/* Mini Content Surface */}
                  <div
                    className="flex flex-1 flex-col justify-between rounded-lg border p-2"
                    style={{ backgroundColor: theme.surface, borderColor: theme.border }}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className="truncate text-[11px] font-extrabold"
                        style={{ color: theme.text }}
                      >
                        {theme.name}
                      </span>
                      <span
                        className="shrink-0 text-[9px] font-bold uppercase tracking-wide"
                        style={{ color: theme.muted }}
                      >
                        {theme.isLight ? 'Light' : 'Dark'}
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <div
                        className="h-2 flex-1 rounded-full opacity-50"
                        style={{ backgroundColor: theme.muted }}
                      />
                      <div
                        className="h-5 rounded-md px-2 text-[9px] font-bold leading-5"
                        style={{ backgroundColor: theme.accent, color: theme.accentText }}
                      >
                        Follow
                      </div>
                    </div>
                  </div>
                </div>

                {/* Swatch bar */}
                <div className="absolute bottom-2 left-3 flex gap-1">
                  {theme.swatches.map((hex, i) => (
                    <span
                      key={i}
                      className="h-2.5 w-2.5 rounded-full border border-black/25"
                      style={{ backgroundColor: hex }}
                    />
                  ))}
                </div>
              </div>

              {/* Metadata + Actions */}
              <div className="flex flex-1 flex-col justify-between p-4">
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-semibold text-[var(--hp-muted)]">
                      {theme.group === 'discord' ? 'Discord Style' : 'HopPic Curated'} ·{' '}
                      <span style={{ color: rarity.colorHex }}>{rarity.label}</span>
                    </span>
                    {!owned && (
                      <span className="inline-flex items-center gap-1 font-mono-nums text-xs font-extrabold text-amber-700 dark:text-amber-400">
                        <Coins className="h-3.5 w-3.5" />
                        {formatHopCoins(theme.price)}
                      </span>
                    )}
                  </div>
                  <h3 className="mt-1 text-sm font-extrabold text-[var(--hp-text)]">
                    {theme.name}
                  </h3>
                  <p className="mt-1 text-xs leading-relaxed text-[var(--hp-muted)]">
                    {theme.tagline}
                  </p>
                </div>

                <div className="mt-4 flex gap-2">
                  <button
                    type="button"
                    onClick={() => onPreviewTheme(isPreviewing ? null : theme.id)}
                    className={`inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-xl border px-3 text-xs font-bold transition ${
                      isPreviewing
                        ? 'border-[var(--hp-accent)] bg-[var(--hp-brand-soft)] text-[var(--hp-text)]'
                        : 'border-[var(--hp-border)] bg-[var(--hp-bg)] text-[var(--hp-text)] hover:border-[var(--hp-border-strong)]'
                    }`}
                  >
                    <Eye className="h-3.5 w-3.5" />
                    <span>{isPreviewing ? 'Stop' : 'Preview'}</span>
                  </button>

                  {isEquipped ? (
                    <button
                      type="button"
                      disabled={busyId === '__reset__'}
                      onClick={() => void handleEquip(null)}
                      className="inline-flex min-h-[38px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-emerald-500/20 px-3 text-xs font-bold text-emerald-800 dark:text-emerald-300 border border-emerald-500/40"
                    >
                      <Check className="h-3.5 w-3.5" />
                      <span>Equipped</span>
                    </button>
                  ) : owned ? (
                    <button
                      type="button"
                      disabled={busyId === theme.id}
                      onClick={() => void handleEquip(theme.id)}
                      className="inline-flex min-h-[38px] flex-1 items-center justify-center gap-1.5 rounded-xl px-3 text-xs font-bold transition hover:brightness-110"
                      style={{
                        backgroundColor: 'var(--hp-accent)',
                        color: 'var(--hp-accent-text)',
                      }}
                    >
                      <Sparkles className="h-3.5 w-3.5" />
                      <span>{busyId === theme.id ? 'Applying…' : 'Equip Theme'}</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={busyId === theme.id}
                      onClick={() => void handleBuy(theme)}
                      className={`inline-flex min-h-[38px] flex-1 items-center justify-center gap-1.5 rounded-xl px-3 text-xs font-bold transition ${
                        affordable
                          ? 'hover:brightness-110'
                          : 'border border-[var(--hp-border)] bg-[var(--hp-bg)] text-[var(--hp-muted)]'
                      }`}
                      style={
                        affordable
                          ? {
                              backgroundColor: 'var(--hp-accent)',
                              color: 'var(--hp-accent-text)',
                            }
                          : undefined
                      }
                    >
                      {!affordable && <Lock className="h-3.5 w-3.5" />}
                      <span>
                        {busyId === theme.id
                          ? 'Buying…'
                          : affordable
                          ? `Buy · ${formatHopCoins(theme.price)}`
                          : `Need ${formatHopCoins(theme.price - coins)}`}
                      </span>
                    </button>
                  )}
                </div>
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
};
