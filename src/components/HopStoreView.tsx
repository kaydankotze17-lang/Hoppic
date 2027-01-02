/**
 * @file src/components/HopStoreView.tsx
 * @description Dedicated HopStore page with 1,020+ cosmetics, animated SVG avatar decorations,
 * live avatar preview, 100-video -> 700 HopCoins progress tracker, locker/equip management,
 * fast pagination, and server-verified Founder-only grant controls.
 */

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Coins,
  Copy,
  Crown,
  Gift,
  KeyRound,
  Lock,
  Palette,
  Search,
  ShoppingBag,
  Sparkles,
  Tv,
  Wand2,
  Zap,
} from 'lucide-react';
import { apiRequest } from '../lib/api';
import { playPurchaseSound } from '../lib/soundFx';
import {
  COINS_PER_WATCH_REWARD,
  formatHopCoins,
  getStoreItemById,
  HYPE_CODE_TIERS,
  STORE_CATEGORIES,
  STORE_RARITY_META,
  STORE_THEMES,
  VIDEOS_PER_COIN_REWARD,
  type HypeCodeTier,
  type StoreCategory,
  type StoreItem,
  type StoreRarity,
  type StoreThemeTag,
} from '../shared/storeCatalog';
import type { PrivateAccountDetails } from '../shared/types';
import { AvatarDecorSvg, AvatarWithDecor } from './AvatarWithDecor';
import { PayPalCheckoutModal } from './PayPalCheckoutModal';
import { AppThemesPanel } from './AppThemesPanel';

interface HopStoreViewProps {
  currentUser: PrivateAccountDetails | null;
  previewAppThemeId?: string | null;
  onPreviewAppTheme?: (themeId: string | null) => void;
  onRequireAuth: () => void;
  onUserUpdated: (user: PrivateAccountDetails) => void;
  onOpenFeed: () => void;
}

interface CatalogResponse {
  items: StoreItem[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
  catalogSize: number;
  rewardRule: { videosPerReward: number; coinsPerReward: number };
  hopCoins: number;
  watchRewardProgress: number;
  totalUniqueVideosWatched: number;
  ownedStoreItemIds: string[];
  equipped: Record<StoreCategory, string | null>;
  canFounderGrant: boolean;
}

export const HopStoreView: React.FC<HopStoreViewProps> = ({
  currentUser,
  previewAppThemeId = null,
  onPreviewAppTheme,
  onRequireAuth,
  onUserUpdated,
  onOpenFeed,
}) => {
  const [tab, setTab] = useState<'shop' | 'themes' | 'locker' | 'hype_codes'>('shop');
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState<StoreCategory | 'all'>('avatar_decor');
  const [theme, setTheme] = useState<'all' | StoreThemeTag>('all');
  const [rarity, setRarity] = useState<StoreRarity | 'all'>('all');
  const [sort, setSort] = useState<'featured' | 'price_asc' | 'price_desc' | 'rarity'>('featured');
  const [page, setPage] = useState(1);

  const [data, setData] = useState<CatalogResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [busyItemId, setBusyItemId] = useState<string | null>(null);
  const [previewItem, setPreviewItem] = useState<StoreItem | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Hype Codes storefront state
  const [hypeTiers, setHypeTiers] = useState<HypeCodeTier[]>(HYPE_CODE_TIERS);
  const [purchasedCodes, setPurchasedCodes] = useState<
    Array<{
      id?: string;
      code: string;
      tierLabel: string;
      hypeAmount: number;
      priceCoins: number;
      purchasedAt: string;
      redeemed?: boolean;
    }>
  >([]);
  const [buyingTierId, setBuyingTierId] = useState<string | null>(null);
  const [copiedCode, setCopiedCode] = useState<string | null>(null);

  // Founder grant state
  const [customCoins, setCustomCoins] = useState('50000');
  const [grantBusy, setGrantBusy] = useState(false);

  const loadCatalog = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({
        q: search.trim(),
        category,
        theme,
        rarity,
        sort,
        page: String(page),
        pageSize: '24',
      });
      if (tab === 'locker') params.set('owned', '1');
      const res = await apiRequest<CatalogResponse>(`/api/store/catalog?${params.toString()}`);
      setData(res);
      if (!previewItem && res.items.length > 0) {
        setPreviewItem(res.items[0]);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load HopStore catalog.');
    } finally {
      setLoading(false);
    }
  }, [search, category, theme, rarity, sort, page, tab]);

  const loadHypeCodes = useCallback(async () => {
    try {
      const res = await apiRequest<{
        tiers: HypeCodeTier[];
        purchasedCodes: Array<{
          id?: string;
          code: string;
          tierLabel: string;
          hypeAmount: number;
          priceCoins: number;
          purchasedAt: string;
          redeemed?: boolean;
        }>;
      }>('/api/store/hype-codes');
      if (Array.isArray(res.tiers) && res.tiers.length > 0) setHypeTiers(res.tiers);
      if (Array.isArray(res.purchasedCodes)) setPurchasedCodes(res.purchasedCodes);
    } catch {
      // keep default catalog tiers visible
    }
  }, []);

  useEffect(() => {
    if (tab === 'hype_codes') {
      void loadHypeCodes();
    }
  }, [tab, currentUser?.id, loadHypeCodes]);

  const [pendingPayPalTier, setPendingPayPalTier] = useState<HypeCodeTier | null>(null);

  async function handleBuyHypeCode(tier: HypeCodeTier) {
    if (!currentUser) {
      onRequireAuth();
      return;
    }
    setBuyingTierId(tier.id);
    setError(null);
    setNotice(null);
    try {
      const res = await apiRequest<{
        code: string;
        receipt?: {
          id?: string;
          code: string;
          tierLabel: string;
          hypeAmount: number;
          priceCoins: number;
          purchasedAt: string;
          redeemed?: boolean;
        };
        user: PrivateAccountDetails;
      }>('/api/store/buy-hype-code', {
        method: 'POST',
        body: JSON.stringify({ tierId: tier.id }),
      });
      onUserUpdated(res.user);
      if (res.receipt) {
        setPurchasedCodes((prev) => [res.receipt!, ...prev]);
      } else {
        void loadHypeCodes();
      }
      setNotice(`Purchased Hype Code ${res.code} (+${formatHopCoins(tier.hypeAmount)} Hype)!`);
      playPurchaseSound();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to purchase Hype Code.');
    } finally {
      setBuyingTierId(null);
    }
  }

  function handleCopyCode(code: string) {
    navigator.clipboard?.writeText(code).catch(() => {});
    setCopiedCode(code);
    window.setTimeout(() => setCopiedCode((c) => (c === code ? null : c)), 1800);
  }

  useEffect(() => {
    const t = window.setTimeout(() => void loadCatalog(), 120);
    return () => window.clearTimeout(t);
  }, [loadCatalog, currentUser?.id]);

  const ownedSet = useMemo(
    () => new Set(currentUser?.ownedStoreItemIds || data?.ownedStoreItemIds || []),
    [currentUser?.ownedStoreItemIds, data?.ownedStoreItemIds],
  );

  const equippedMap: Record<StoreCategory, string | null> = useMemo(
    () => ({
      avatar_decor: currentUser?.equippedAvatarDecorId ?? data?.equipped.avatar_decor ?? null,
      banner: currentUser?.equippedStoreBannerId ?? data?.equipped.banner ?? null,
      effect: currentUser?.equippedStoreEffectId ?? data?.equipped.effect ?? null,
      title: currentUser?.equippedStoreTitleId ?? data?.equipped.title ?? null,
      flair: currentUser?.equippedCommentFlairId ?? data?.equipped.flair ?? null,
    }),
    [currentUser, data?.equipped],
  );

  const coins = currentUser?.hopCoins ?? data?.hopCoins ?? 0;
  const watchProgress = currentUser?.watchRewardProgress ?? data?.watchRewardProgress ?? 0;
  const totalWatched = currentUser?.totalUniqueVideosWatched ?? data?.totalUniqueVideosWatched ?? 0;
  const progressPct = Math.min(100, Math.round((watchProgress / VIDEOS_PER_COIN_REWARD) * 100));
  const canGrant = Boolean(data?.canFounderGrant);

  const previewDecor = useMemo(() => {
    if (previewItem && previewItem.category === 'avatar_decor') return previewItem;
    return getStoreItemById(equippedMap.avatar_decor);
  }, [previewItem, equippedMap.avatar_decor]);

  const previewBanner = useMemo(() => {
    if (previewItem && previewItem.category === 'banner') return previewItem;
    return getStoreItemById(equippedMap.banner);
  }, [previewItem, equippedMap.banner]);

  async function handleBuy(item: StoreItem) {
    if (!currentUser) {
      onRequireAuth();
      return;
    }
    setBusyItemId(item.id);
    setError(null);
    setNotice(null);
    try {
      const res = await apiRequest<{ user: PrivateAccountDetails }>('/api/store/purchase', {
        method: 'POST',
        body: JSON.stringify({ itemId: item.id }),
      });
      onUserUpdated(res.user);
      setNotice(`Purchased "${item.name}"!`);
      playPurchaseSound();
      await loadCatalog();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Purchase failed.');
    } finally {
      setBusyItemId(null);
    }
  }

  async function handleEquip(item: StoreItem | null, cat: StoreCategory) {
    if (!currentUser) {
      onRequireAuth();
      return;
    }
    setBusyItemId(item?.id || `unequip-${cat}`);
    setError(null);
    setNotice(null);
    try {
      const res = await apiRequest<{ user: PrivateAccountDetails }>('/api/store/equip', {
        method: 'POST',
        body: JSON.stringify({ category: cat, itemId: item ? item.id : null }),
      });
      onUserUpdated(res.user);
      setNotice(item ? `Equipped "${item.name}"!` : 'Item unequipped.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update equipped item.');
    } finally {
      setBusyItemId(null);
    }
  }

  async function handleFounderGrantCoins(amount: number) {
    setGrantBusy(true);
    setError(null);
    setNotice(null);
    try {
      const res = await apiRequest<{ user: PrivateAccountDetails; grantedAmount: number }>(
        '/api/store/grant-currency',
        {
          method: 'POST',
          body: JSON.stringify({ amount }),
        },
      );
      onUserUpdated(res.user);
      setNotice(`Granted +${formatHopCoins(res.grantedAmount)} HopCoins!`);
      await loadCatalog();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Grant failed.');
    } finally {
      setGrantBusy(false);
    }
  }

  async function handleFounderGrantItem(payload: {
    itemId?: string;
    grantCategory?: StoreCategory;
    grantAll?: boolean;
    revokeAll?: boolean;
  }) {
    setGrantBusy(true);
    setError(null);
    setNotice(null);
    try {
      const res = await apiRequest<{
        user: PrivateAccountDetails;
        unlockedCount: number;
        revokedCount?: number;
        totalOwned: number;
      }>('/api/store/grant-item', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      onUserUpdated(res.user);
      setNotice(
        payload.revokeAll
          ? `Revoked ${formatHopCoins(res.revokedCount || 0)} store items and cleared equipped cosmetics.`
          : payload.grantAll
          ? `Unlocked all ${formatHopCoins(res.totalOwned)} store items!`
          : `Unlocked +${res.unlockedCount} item(s). Total owned: ${formatHopCoins(res.totalOwned)}.`,
      );
      await loadCatalog();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Item grant failed.');
    } finally {
      setGrantBusy(false);
    }
  }

  return (
    <div className="mx-auto max-w-6xl px-3 pt-4 pb-24 sm:px-6 lg:py-8 space-y-5">
      {/* Top Hero: Balance + 100-video -> 700 coins bar */}
      <div className="overflow-hidden rounded-2xl border border-[var(--hp-border)] bg-[var(--hp-surface)] p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <ShoppingBag className="h-5 w-5 text-[var(--hp-text)]" />
              <h1 className="font-display text-2xl font-bold tracking-tight text-[var(--hp-text)]">HopStore</h1>
              <span className="rounded-md border border-[var(--hp-border-strong)] bg-[var(--hp-surface-2)] px-2 py-0.5 text-[11px] font-semibold text-[var(--hp-text)]">
                {formatHopCoins(data?.catalogSize || 1020)} Items
              </span>
            </div>
            <p className="text-xs text-[var(--hp-muted)]">
              Collect animated avatar decorations, banners, effects, nameplate titles, and comment flairs.
            </p>
          </div>

          <div className="flex items-center gap-3">
            <div className="flex items-center gap-2.5 rounded-xl border border-amber-400/35 bg-amber-500/10 px-4 py-2.5">
              <Coins className="h-5 w-5 text-amber-300" />
              <div>
                <div className="text-[10px] font-semibold uppercase tracking-wider text-amber-200/80">
                  HopCoins
                </div>
                <div className="font-mono-nums text-lg font-extrabold text-amber-200 leading-none">
                  {formatHopCoins(coins)}
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={onOpenFeed}
              className="hidden sm:inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-[var(--hp-border-strong)] bg-[var(--hp-surface-2)] px-4 text-xs font-semibold text-[var(--hp-text)] hover:opacity-90"
            >
              <Tv className="h-4 w-4 text-[var(--hp-text)]" />
              <span>Earn by Watching</span>
            </button>
          </div>
        </div>

        {/* 100 unique videos -> 700 HopCoins progress bar */}
        <div className="mt-5 rounded-xl border border-[var(--hp-border)] bg-[var(--hp-bg)] p-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="flex items-center gap-1.5 font-semibold text-[var(--hp-text)]">
              <Sparkles className="h-3.5 w-3.5 text-[var(--hp-text)]" />
              Watch {VIDEOS_PER_COIN_REWARD} unique videos to earn{' '}
              <strong className="text-amber-300">+{COINS_PER_WATCH_REWARD} HopCoins</strong>
            </span>
            <span className="font-mono-nums text-[var(--hp-muted)]">
              {watchProgress} / {VIDEOS_PER_COIN_REWARD} · {formatHopCoins(totalWatched)} watched
            </span>
          </div>
          <div className="mt-2 h-2.5 w-full overflow-hidden rounded-full bg-white/10">
            <div
              className="h-full rounded-full bg-[var(--hp-accent)] transition-all duration-300"
              style={{ width: `${progressPct}%` }}
            />
          </div>
        </div>
      </div>

      {/* Feedback */}
      {notice && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-400/40 bg-emerald-500/15 px-4 py-2.5 text-xs font-semibold text-emerald-200">
          <Check className="h-4 w-4" />
          <span>{notice}</span>
        </div>
      )}
      {error && (
        <div
          role="alert"
          className="rounded-xl border border-[var(--hp-danger-border)] bg-[var(--hp-danger-bg)] px-4 py-2.5 text-xs font-semibold text-[var(--hp-danger-text)]"
        >
          {error}
        </div>
      )}

      {/* Founder / Owner Free Grant Panel (Server-Verified) */}
      {canGrant && (
        <div className="rounded-2xl border border-amber-400/50 bg-gradient-to-r from-amber-500/15 via-[#1B2542] to-rose-500/15 p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-sm font-bold text-amber-200">
              <Crown className="h-4 w-4" />
              <span>Founder Vault · Free Grant Controls</span>
            </div>
            <span className="text-[11px] text-amber-100/75">Authorized server-side for Founder/Owner only</span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {[10000, 100000, 1000000].map((amt) => (
              <button
                key={amt}
                type="button"
                disabled={grantBusy}
                onClick={() => void handleFounderGrantCoins(amt)}
                className="min-h-[36px] rounded-lg border border-amber-300/45 bg-amber-400/15 px-3 text-xs font-bold text-amber-100 hover:bg-amber-400/25 disabled:opacity-60"
              >
                +{formatHopCoins(amt)} Coins
              </button>
            ))}
            <div className="flex items-center gap-1.5">
              <input
                type="number"
                min={1}
                max={10000000}
                value={customCoins}
                onChange={(e) => setCustomCoins(e.target.value)}
                aria-label="Custom HopCoins grant amount"
                className="w-28 min-h-[36px] rounded-lg border border-amber-300/40 bg-black/30 px-2.5 font-mono-nums text-xs text-white"
              />
              <button
                type="button"
                disabled={grantBusy}
                onClick={() => void handleFounderGrantCoins(Math.max(1, Math.floor(Number(customCoins) || 0)))}
                className="min-h-[36px] rounded-lg bg-amber-400 px-3 text-xs font-bold text-[#071426] hover:bg-amber-300 disabled:opacity-60"
              >
                Grant
              </button>
            </div>
            <div className="ml-auto flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={grantBusy}
                onClick={() => void handleFounderGrantItem({ grantAll: true })}
                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-gradient-to-r from-amber-400 to-rose-400 px-3.5 text-xs font-bold text-[#071426] hover:opacity-95 disabled:opacity-60"
              >
                <Gift className="h-3.5 w-3.5" />
                <span>Unlock All {formatHopCoins(data?.catalogSize || 1020)} Items</span>
              </button>
              <button
                type="button"
                disabled={grantBusy}
                onClick={() => void handleFounderGrantItem({ revokeAll: true })}
                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-rose-400/50 bg-rose-500/20 px-3 text-xs font-bold text-rose-100 hover:bg-rose-500/30 disabled:opacity-60"
              >
                <span>Undo Give All</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Main Split: Live Avatar Preview + Catalog */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[290px_1fr]">
        {/* Live Preview Sidebar */}
        <aside className="rounded-2xl border border-[var(--hp-border)] bg-[var(--hp-surface)] overflow-hidden lg:sticky lg:top-4 self-start">
          <div
            className="h-24 w-full"
            style={{
              background: previewBanner
                ? `linear-gradient(135deg, ${previewBanner.primaryHex}, ${previewBanner.secondaryHex}, ${previewBanner.accentHex}33)`
                : 'linear-gradient(135deg, #0D223E, #1677FF, #00CFFF55)',
            }}
          />
          <div className="-mt-16 flex flex-col items-center px-4 pb-5 text-center">
            <AvatarWithDecor
              avatarUrl={currentUser?.avatarUrl}
              displayName={currentUser?.displayName || 'Preview'}
              username={currentUser?.username || 'hoppic'}
              decorItem={previewDecor}
              size="xl"
            />
            <div className="mt-2 font-bold text-sm text-[var(--hp-text)]">
              {currentUser?.displayName || 'Your Avatar'}
            </div>
            <div className="text-xs text-[var(--hp-muted)]">@{currentUser?.username || 'guest'}</div>

            {previewItem && (
              <div className="mt-4 w-full rounded-xl border border-[var(--hp-border)] bg-[var(--hp-bg)] p-3 text-left space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span
                    className={`rounded-md border px-2 py-0.5 text-[10px] font-bold uppercase ${
                      STORE_RARITY_META[previewItem.rarity].bgClass
                    } ${STORE_RARITY_META[previewItem.rarity].borderClass}`}
                  >
                    {STORE_RARITY_META[previewItem.rarity].label}
                  </span>
                  <span className="inline-flex items-center gap-1 font-mono-nums text-xs font-bold text-amber-700 dark:text-amber-300">
                    <Coins className="h-3.5 w-3.5" />
                    {formatHopCoins(previewItem.price)}
                  </span>
                </div>
                <div className="text-sm font-bold text-[var(--hp-text)]">{previewItem.name}</div>
                <p className="text-[11px] leading-snug text-[var(--hp-muted)]">{previewItem.description}</p>
                {!ownedSet.has(previewItem.id) && (
                  <div className="rounded-lg border border-[var(--hp-border)] bg-[var(--hp-surface)] p-2 text-[10px]">
                    <div className="flex items-center justify-between text-[var(--hp-muted)]">
                      <span>{coins >= previewItem.price ? 'Ready to unlock!' : `~${Math.max(1, Math.ceil((previewItem.price - coins) / COINS_PER_WATCH_REWARD))} watch cycles left`}</span>
                      <span className="font-mono-nums font-bold" style={{ color: 'var(--hp-accent)' }}>
                        {Math.min(100, Math.round((coins / Math.max(1, previewItem.price)) * 100))}%
                      </span>
                    </div>
                    <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-[var(--hp-border)]">
                      <div
                        className="h-full rounded-full transition-all duration-300"
                        style={{
                          width: `${Math.min(100, Math.round((coins / Math.max(1, previewItem.price)) * 100))}%`,
                          backgroundColor: 'var(--hp-accent)',
                        }}
                      />
                    </div>
                  </div>
                )}

                {ownedSet.has(previewItem.id) ? (
                  <button
                    type="button"
                    disabled={busyItemId === previewItem.id}
                    onClick={() =>
                      void handleEquip(
                        equippedMap[previewItem.category] === previewItem.id ? null : previewItem,
                        previewItem.category,
                      )
                    }
                    className="w-full min-h-[38px] rounded-lg bg-[var(--hp-accent)] text-xs font-bold text-[var(--hp-accent-text)]"
                  >
                    {equippedMap[previewItem.category] === previewItem.id ? 'Unequip' : 'Equip Now'}
                  </button>
                ) : (
                  <div className="flex gap-2">
                    <button
                      type="button"
                      disabled={busyItemId === previewItem.id}
                      onClick={() => void handleBuy(previewItem)}
                      className="flex-1 min-h-[38px] rounded-lg bg-[var(--hp-accent)] text-xs font-bold text-[var(--hp-accent-text)] disabled:opacity-60"
                    >
                      Buy Item
                    </button>
                    {canGrant && (
                      <button
                        type="button"
                        disabled={grantBusy}
                        onClick={() => void handleFounderGrantItem({ itemId: previewItem.id })}
                        title="Founder Free Unlock"
                        className="min-h-[38px] rounded-lg border border-amber-400/50 bg-amber-500/20 px-3 text-xs font-bold text-amber-200"
                      >
                        <Wand2 className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        </aside>

        {/* Catalog Grid & Filters */}
        <section className="space-y-4">
          {/* Tabs + Search */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="inline-flex rounded-xl border border-[var(--hp-border)] bg-[var(--hp-surface)] p-1">
              <button
                type="button"
                onClick={() => {
                  setTab('shop');
                  setPage(1);
                }}
                className={`min-h-[36px] rounded-lg px-4 text-xs font-bold transition-colors ${
                  tab === 'shop' ? 'bg-[var(--hp-accent)] text-[var(--hp-accent-text)]' : 'text-[var(--hp-muted)] hover:text-white'
                }`}
              >
                Shop All
              </button>
              <button
                type="button"
                onClick={() => setTab('themes')}
                className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-lg px-4 text-xs font-bold transition-colors ${
                  tab === 'themes'
                    ? 'bg-[var(--hp-accent)] text-[var(--hp-accent-text)]'
                    : 'text-[var(--hp-muted)] hover:text-[var(--hp-text)]'
                }`}
              >
                <Palette className="h-3.5 w-3.5" />
                <span>App Themes</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setTab('locker');
                  setPage(1);
                }}
                className={`min-h-[36px] rounded-lg px-4 text-xs font-bold transition-colors ${
                  tab === 'locker' ? 'bg-[var(--hp-accent)] text-[var(--hp-accent-text)]' : 'text-[var(--hp-muted)] hover:text-[var(--hp-text)]'
                }`}
              >
                My Locker ({formatHopCoins(ownedSet.size)})
              </button>
              <button
                type="button"
                onClick={() => setTab('hype_codes')}
                className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-lg px-4 text-xs font-bold transition-colors ${
                  tab === 'hype_codes'
                    ? 'bg-[var(--hp-accent)] text-[var(--hp-accent-text)]'
                    : 'text-[var(--hp-muted)] hover:text-[var(--hp-text)]'
                }`}
              >
                <Zap className="h-3.5 w-3.5" />
                <span>Hype Codes</span>
              </button>
            </div>

            {tab !== 'themes' && tab !== 'hype_codes' && (
              <div className="relative flex-1 min-w-[200px] max-w-sm">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--hp-muted)]" />
                <input
                  type="search"
                  value={search}
                  onChange={(e) => {
                    setSearch(e.target.value);
                    setPage(1);
                  }}
                  placeholder="Search halo, crown, sakura..."
                  className="w-full min-h-[40px] rounded-xl border border-[var(--hp-border)] bg-[var(--hp-surface)] pl-9 pr-3 text-xs text-[var(--hp-text)] placeholder:text-[var(--hp-muted)]/70"
                />
              </div>
            )}
          </div>

          {tab === 'themes' ? (
            <AppThemesPanel
              currentUser={currentUser}
              previewThemeId={previewAppThemeId}
              onPreviewTheme={(id) => onPreviewAppTheme?.(id)}
              onRequireAuth={onRequireAuth}
              onUserUpdated={onUserUpdated}
            />
          ) : tab === 'hype_codes' ? (
            <div className="space-y-5">
              <div className="rounded-2xl border border-[var(--hp-border)] bg-[var(--hp-surface)] p-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2 text-base font-extrabold text-[var(--hp-text)]">
                      <Zap className="h-5 w-5 text-[var(--hp-text)]" />
                      <span>Premium Hype Code Vault</span>
                    </div>
                    <p className="mt-1 text-xs text-[var(--hp-muted)]">
                      High-tier single-use promo codes that grant instant Hype points. Deliberately rare &amp; expensive — earned by dedicated viewers.
                    </p>
                  </div>
                  <div className="rounded-xl border border-amber-400/40 bg-amber-500/15 px-3 py-1.5 font-mono-nums text-xs font-bold text-amber-200">
                    Balance: {formatHopCoins(coins)} HC
                  </div>
                </div>

                <div className="mt-4 grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                  {hypeTiers.map((tier) => {
                    const affordable = coins >= tier.priceCoins;
                    return (
                      <div
                        key={tier.id}
                        className="flex flex-col justify-between rounded-2xl border border-[var(--hp-border)] bg-[var(--hp-bg)] p-4 transition hover:border-[var(--hp-border-strong)]"
                      >
                        <div>
                          <div className="flex items-center justify-between gap-2">
                            <span
                              className="rounded-md border px-2 py-0.5 text-[10px] font-bold uppercase text-white"
                              style={{
                                borderColor: `${tier.accentHex}88`,
                                backgroundColor: `${tier.accentHex}28`,
                              }}
                            >
                              {tier.badge}
                            </span>
                            <span className="inline-flex items-center gap-1 font-mono-nums text-sm font-black text-amber-300">
                              <Coins className="h-4 w-4" />
                              {formatHopCoins(tier.priceCoins)}
                            </span>
                          </div>
                          <div className="mt-2.5 text-base font-extrabold text-[var(--hp-text)]">{tier.name}</div>
                          <div className="mt-0.5 text-xs font-bold" style={{ color: tier.accentHex }}>
                            +{formatHopCoins(tier.hypeAmount)} Hype Points
                          </div>
                          <p className="mt-1.5 text-[11px] leading-relaxed text-[var(--hp-muted)]">
                            {tier.description}
                          </p>
                        </div>
                        <button
                          type="button"
                          disabled={buyingTierId === tier.id}
                          onClick={() => setPendingPayPalTier(tier)}
                          className={`mt-4 inline-flex min-h-[40px] w-full items-center justify-center gap-1.5 rounded-xl text-xs font-bold transition ${
                            affordable
                              ? 'bg-[var(--hp-accent)] text-[var(--hp-accent-text)] hover:opacity-90'
                              : 'border border-[var(--hp-border)] bg-[var(--hp-surface-2)] text-[var(--hp-muted)]'
                          } disabled:opacity-60`}
                        >
                          {!affordable && <Lock className="h-3.5 w-3.5" />}
                          <span>
                            {buyingTierId === tier.id
                              ? 'Minting Code...'
                              : affordable
                              ? `Buy Code (${formatHopCoins(tier.priceCoins)} HC)`
                              : `Need ${formatHopCoins(tier.priceCoins - coins)} more HC`}
                          </span>
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* My Purchased Codes */}
              <div className="rounded-2xl border border-[#123B68] bg-[#091b33]/90 p-5">
                <div className="flex items-center gap-2 text-sm font-bold text-white">
                  <KeyRound className="h-4 w-4 text-[#00CFFF]" />
                  <span>My Purchased Hype Codes ({purchasedCodes.length})</span>
                </div>
                {purchasedCodes.length === 0 ? (
                  <p className="mt-2 text-xs text-[#75AFFF]">
                    You haven&apos;t purchased any Hype Codes yet. Once bought, your single-use code appears here with 1-click copy.
                  </p>
                ) : (
                  <div className="mt-3 space-y-2">
                    {purchasedCodes.map((entry) => (
                      <div
                        key={entry.code}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#123B68] bg-[#050f1e] px-3.5 py-2.5"
                      >
                        <div>
                          <div className="flex items-center gap-2">
                            <code className="font-mono-nums text-sm font-extrabold tracking-wider text-[#00CFFF]">
                              {entry.code}
                            </code>
                            <span
                              className={`rounded px-1.5 py-0.5 text-[10px] font-bold uppercase ${
                                entry.redeemed
                                  ? 'bg-slate-600/40 text-slate-300'
                                  : 'bg-emerald-500/20 text-emerald-300'
                              }`}
                            >
                              {entry.redeemed ? 'Redeemed' : 'Ready to Use'}
                            </span>
                          </div>
                          <div className="mt-0.5 text-[11px] text-[#B8E7FF]/75">
                            {entry.tierLabel} · +{formatHopCoins(entry.hypeAmount)} Hype · Paid {formatHopCoins(entry.priceCoins)} HC
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleCopyCode(entry.code)}
                          className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-[#00CFFF]/45 bg-[#00CFFF]/15 px-3 text-xs font-bold text-[#B8E7FF] hover:bg-[#00CFFF]/25"
                        >
                          {copiedCode === entry.code ? <Check className="h-3.5 w-3.5 text-emerald-300" /> : <Copy className="h-3.5 w-3.5" />}
                          <span>{copiedCode === entry.code ? 'Copied' : 'Copy'}</span>
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          ) : (
            <>
          {/* Category Tabs */}
          <div className="flex flex-wrap gap-1.5 pb-1">
            <button
              type="button"
              onClick={() => {
                setCategory('all');
                setPage(1);
              }}
              className={`shrink-0 min-h-[36px] rounded-xl border px-3.5 text-xs font-semibold ${
                category === 'all'
                  ? 'border-[var(--hp-cyan)] bg-[var(--hp-brand-soft)] text-[var(--hp-text)]'
                  : 'border-[var(--hp-border)] bg-[var(--hp-surface)] text-[var(--hp-muted)]'
              }`}
            >
              All
            </button>
            {STORE_CATEGORIES.map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => {
                  setCategory(cat.id);
                  setPage(1);
                }}
                className={`shrink-0 min-h-[36px] rounded-xl border px-3.5 text-xs font-semibold ${
                  category === cat.id
                    ? 'border-[var(--hp-cyan)] bg-[var(--hp-brand-soft)] text-[var(--hp-text)]'
                    : 'border-[var(--hp-border)] bg-[var(--hp-surface)] text-[var(--hp-muted)]'
                }`}
              >
                {cat.shortLabel}
              </button>
            ))}
          </div>

          {/* Theme Filter Chips (All / Super Scary / Christmas / Classic) */}
          <div className="flex flex-wrap gap-1.5">
            {STORE_THEMES.map((t) => {
              const active = theme === t.id;
              const styleClass =
                t.id === 'horror'
                  ? active
                    ? 'border-red-500 bg-red-600/25 text-red-100'
                    : 'border-red-500/35 bg-red-950/30 text-red-200 hover:border-red-400'
                  : t.id === 'christmas'
                  ? active
                    ? 'border-emerald-400 bg-emerald-600/25 text-emerald-100'
                    : 'border-emerald-500/35 bg-emerald-950/30 text-emerald-200 hover:border-emerald-400'
                  : active
                  ? 'border-[var(--hp-cyan)] bg-[var(--hp-brand-soft)] text-[var(--hp-text)]'
                  : 'border-[var(--hp-border)] bg-[var(--hp-surface)] text-[var(--hp-muted)] hover:text-white';
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => {
                    setTheme(t.id);
                    setPage(1);
                  }}
                  className={`rounded-xl border px-3 py-1.5 text-xs font-bold transition-colors ${styleClass}`}
                >
                  {t.label}
                </button>
              );
            })}
          </div>

          {/* Rarity + Sort Row */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap gap-1.5">
              {(['all', 'common', 'rare', 'epic', 'legendary', 'mythic'] as const).map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => {
                    setRarity(r);
                    setPage(1);
                  }}
                  className={`rounded-lg border px-2.5 py-1 text-[11px] font-semibold capitalize ${
                    rarity === r
                      ? 'border-[var(--hp-cyan)] bg-[var(--hp-surface-2)] text-white'
                      : 'border-[var(--hp-border)] bg-[var(--hp-bg)] text-[var(--hp-muted)]'
                  }`}
                >
                  {r}
                </button>
              ))}
            </div>
            <select
              aria-label="Sort store items"
              value={sort}
              onChange={(e) => {
                setSort(e.target.value as typeof sort);
                setPage(1);
              }}
              className="min-h-[34px] rounded-lg border border-[var(--hp-border)] bg-[var(--hp-surface)] px-2.5 text-xs text-[var(--hp-text)]"
            >
              <option value="featured">Featured</option>
              <option value="rarity">Highest Rarity</option>
              <option value="price_asc">Price: Low to High</option>
              <option value="price_desc">Price: High to Low</option>
            </select>
          </div>

          {/* Items Grid */}
          {loading ? (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4">
              {Array.from({ length: 8 }).map((_, i) => (
                <div
                  key={i}
                  className="h-52 animate-pulse rounded-2xl border border-[var(--hp-border)] bg-[var(--hp-surface)]"
                />
              ))}
            </div>
          ) : !data || data.items.length === 0 ? (
            <div className="rounded-2xl border border-[var(--hp-border)] bg-[var(--hp-surface)] p-10 text-center space-y-2">
              <ShoppingBag className="mx-auto h-8 w-8 text-[var(--hp-muted)]" />
              <p className="text-sm font-semibold">
                {tab === 'locker' ? 'No items in your locker yet.' : 'No matching items found.'}
              </p>
              <p className="text-xs text-[var(--hp-muted)]">
                {tab === 'locker'
                  ? 'Watch 100 unique videos to earn 700 HopCoins and unlock cosmetics!'
                  : 'Try another filter or search term.'}
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4">
              {data.items.map((item) => {
                const owned = ownedSet.has(item.id);
                const equipped = equippedMap[item.category] === item.id;
                const meta = STORE_RARITY_META[item.rarity];
                const selected = previewItem?.id === item.id;
                return (
                  <div
                    key={item.id}
                    onClick={() => setPreviewItem(item)}
                    className={`group flex cursor-pointer flex-col overflow-hidden rounded-2xl border transition-all ${
                      selected
                        ? 'border-[var(--hp-cyan)] bg-[var(--hp-surface-2)] shadow-lg'
                        : `${meta.borderClass} bg-[var(--hp-surface)] hover:border-[var(--hp-cyan)]/70`
                    }`}
                  >
                    {/* Rich Visual Preview Box */}
                    <div
                      className={`relative flex h-32 items-center justify-center overflow-hidden p-3 ${
                        item.themeTag === 'horror'
                          ? 'bg-gradient-to-b from-[#1a0505] via-[#2b0909] to-[#09090b]'
                          : item.themeTag === 'christmas'
                          ? 'bg-gradient-to-b from-[#06281c] via-[#1b0c12] to-[#0f172a]'
                          : 'bg-gradient-to-b from-[#071426] to-[#0D223E]'
                      }`}
                    >
                      {item.themeTag === 'horror' && (
                        <span className="absolute right-2 top-2 z-10 rounded bg-red-600/90 px-1.5 py-0.5 text-[9px] font-black uppercase tracking-wider text-white">
                          Scary
                        </span>
                      )}
                      {item.themeTag === 'christmas' && (
                        <span className="absolute right-2 top-2 z-10 rounded bg-emerald-600/90 px-1.5 py-0.5 text-[9px] font-black uppercase tracking-wider text-white">
                          Festive
                        </span>
                      )}
                      {item.themeTag === 'classic' &&
                        ['cat_ears_neon', 'angel_wings', 'void_vortex', 'sakura_branch', 'plasma_orbit', 'glitch_cyber'].includes(
                          item.styleKey,
                        ) && (
                          <span className="absolute right-2 top-2 z-10 rounded bg-gradient-to-r from-[#1677FF] to-[#00CFFF] px-1.5 py-0.5 text-[9px] font-black uppercase tracking-wider text-[#071426] shadow">
                            Animated
                          </span>
                        )}
                      <span
                        className={`absolute left-2 top-2 rounded-md border px-1.5 py-0.5 text-[9px] font-bold uppercase ${meta.bgClass} ${meta.borderClass}`}
                      >
                        {meta.label}
                      </span>
                      {equipped && (
                        <span className="absolute right-2 top-2 rounded-md bg-emerald-500 px-1.5 py-0.5 text-[9px] font-bold text-[#071426]">
                          ON
                        </span>
                      )}

                      {item.category === 'avatar_decor' ? (
                        <div className="relative h-24 w-24">
                          <div className="absolute inset-4 rounded-full border border-white/15 bg-gradient-to-br from-slate-700 to-slate-900" />
                          <AvatarDecorSvg item={item} className="absolute inset-0 h-full w-full" />
                        </div>
                      ) : item.category === 'banner' ? (
                        <div
                          className="h-16 w-full rounded-xl border border-white/20 shadow-inner"
                          style={{
                            background: `linear-gradient(135deg, ${item.primaryHex}, ${item.secondaryHex}, ${item.accentHex}44)`,
                          }}
                        />
                      ) : item.category === 'effect' ? (
                        <div
                          className="relative h-20 w-20 rounded-full border-2 border-white/20 hp-decor-pulse"
                          style={{
                            background: `radial-gradient(circle, ${item.accentHex}66, ${item.primaryHex}44 55%, transparent 72%)`,
                            boxShadow: `0 0 24px ${item.primaryHex}88`,
                          }}
                        />
                      ) : (
                        <span
                          className="rounded-lg border px-2.5 py-1 text-xs font-extrabold text-white shadow"
                          style={{
                            borderColor: item.primaryHex,
                            background: `linear-gradient(135deg, ${item.primaryHex}44, ${item.secondaryHex}55)`,
                          }}
                        >
                          {item.badgeText || item.name}
                        </span>
                      )}
                    </div>

                    {/* Details & Action */}
                    <div className="flex flex-1 flex-col justify-between p-3 gap-2">
                      <div>
                        <div className="truncate text-xs font-bold text-[var(--hp-text)]">{item.name}</div>
                        <div className="mt-0.5 flex items-center justify-between text-[11px]">
                          <span className="capitalize text-[var(--hp-muted)]">
                            {item.category.replace('_', ' ')}
                          </span>
                          <span className="inline-flex items-center gap-0.5 font-mono-nums font-bold text-amber-300">
                            <Coins className="h-3 w-3" />
                            {formatHopCoins(item.price)}
                          </span>
                        </div>
                      </div>

                      {owned ? (
                        <button
                          type="button"
                          disabled={busyItemId === item.id}
                          onClick={(e) => {
                            e.stopPropagation();
                            void handleEquip(equipped ? null : item, item.category);
                          }}
                          className={`min-h-[34px] w-full rounded-lg text-[11px] font-bold transition-colors ${
                            equipped
                              ? 'border border-emerald-400/50 bg-emerald-500/15 text-emerald-200'
                              : 'bg-[var(--hp-accent)] text-[var(--hp-accent-text)] hover:opacity-90'
                          }`}
                        >
                          {equipped ? 'Equipped' : 'Equip'}
                        </button>
                      ) : (
                        <div className="flex gap-1.5">
                          <button
                            type="button"
                            disabled={busyItemId === item.id}
                            onClick={(e) => {
                              e.stopPropagation();
                              void handleBuy(item);
                            }}
                            className="flex-1 min-h-[34px] inline-flex items-center justify-center gap-1 rounded-lg border border-[var(--hp-border-strong)] bg-[var(--hp-bg)] text-[11px] font-bold text-white hover:bg-[var(--hp-accent)] disabled:opacity-50"
                          >
                            {coins < item.price && <Lock className="h-3 w-3 text-[var(--hp-muted)]" />}
                            <span>Buy</span>
                          </button>
                          {canGrant && (
                            <button
                              type="button"
                              disabled={grantBusy}
                              onClick={(e) => {
                                e.stopPropagation();
                                void handleFounderGrantItem({ itemId: item.id });
                              }}
                              title="Founder Unlock Free"
                              className="min-h-[34px] rounded-lg border border-amber-400/45 bg-amber-500/15 px-2.5 text-[11px] font-bold text-amber-200 hover:bg-amber-500/25"
                            >
                              <Wand2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* Pagination */}
          {data && data.totalPages > 1 && (
            <div className="flex items-center justify-between rounded-xl border border-[var(--hp-border)] bg-[var(--hp-surface)] px-4 py-2.5 text-xs">
              <span className="text-[var(--hp-muted)] font-mono-nums">
                Page {data.page} of {data.totalPages} · {formatHopCoins(data.total)} items
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={data.page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-[var(--hp-border)] px-3 font-semibold disabled:opacity-40"
                >
                  <ChevronLeft className="h-4 w-4" />
                  Prev
                </button>
                <button
                  type="button"
                  disabled={data.page >= data.totalPages}
                  onClick={() => setPage((p) => Math.min(data.totalPages, p + 1))}
                  className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-[var(--hp-border)] px-3 font-semibold disabled:opacity-40"
                >
                  Next
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
            </div>
          )}
            </>
          )}
        </section>
      </div>
      <PayPalCheckoutModal
        open={Boolean(pendingPayPalTier)}
        itemName={pendingPayPalTier ? `${pendingPayPalTier.name} Hype Code` : ''}
        amountLabel={pendingPayPalTier ? `${formatHopCoins(pendingPayPalTier.priceCoins)} HC` : ''}
        subtitle={
          pendingPayPalTier
            ? `Unlocks +${formatHopCoins(pendingPayPalTier.hypeAmount)} Server Hype boost`
            : undefined
        }
        onConfirmComplete={async () => {
          if (pendingPayPalTier) {
            await handleBuyHypeCode(pendingPayPalTier);
          }
        }}
        onClose={() => setPendingPayPalTier(null)}
      />
    </div>
  );
};
