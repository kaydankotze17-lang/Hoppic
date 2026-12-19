/**
 * @file src/shared/storeCatalog.ts
 * @description Deterministic HopStore catalog (1,020 unique items across 5 categories),
 * HopCoins currency economy rules (100 unique videos -> 700 HopCoins), and query helpers.
 */

export type StoreCategory = 'avatar_decor' | 'banner' | 'effect' | 'title' | 'flair';

export type StoreRarity = 'common' | 'rare' | 'epic' | 'legendary' | 'mythic';

export type StoreDecorStyleKey =
  | 'halo'
  | 'crown'
  | 'sakura'
  | 'lightning'
  | 'galaxy'
  | 'horns'
  | 'flames'
  | 'visor'
  | 'crystal'
  | 'koi'
  | 'comet'
  | 'headset'
  | 'lotus'
  | 'rune'
  | 'phoenix'
  | 'frost';

export type StoreAnimationKey = 'spin' | 'float' | 'pulse' | 'shimmer';

export interface StoreItem {
  id: string;
  name: string;
  category: StoreCategory;
  rarity: StoreRarity;
  price: number;
  description: string;
  styleKey: StoreDecorStyleKey;
  primaryHex: string;
  secondaryHex: string;
  accentHex: string;
  animation: StoreAnimationKey;
  badgeText?: string;
}

export const VIDEOS_PER_COIN_REWARD = 100;
export const COINS_PER_WATCH_REWARD = 700;
export const MAX_FOUNDER_GRANT_AMOUNT = 10_000_000;

export const STORE_CATEGORIES: Array<{ id: StoreCategory; label: string; shortLabel: string }> = [
  { id: 'avatar_decor', label: 'Avatar Decorations', shortLabel: 'Avatar Decor' },
  { id: 'banner', label: 'Profile Banners', shortLabel: 'Banners' },
  { id: 'effect', label: 'Profile Effects', shortLabel: 'Effects' },
  { id: 'title', label: 'Nameplate Titles', shortLabel: 'Titles' },
  { id: 'flair', label: 'Comment Flairs', shortLabel: 'Flairs' },
];

export const STORE_RARITY_META: Record<
  StoreRarity,
  { label: string; minPrice: number; maxPrice: number; colorHex: string; bgClass: string; borderClass: string }
> = {
  common: {
    label: 'Common',
    minPrice: 1200,
    maxPrice: 2500,
    colorHex: '#94A3B8',
    bgClass: 'bg-slate-500/15 text-slate-200',
    borderClass: 'border-slate-400/30',
  },
  rare: {
    label: 'Rare',
    minPrice: 3200,
    maxPrice: 6500,
    colorHex: '#38BDF8',
    bgClass: 'bg-sky-500/15 text-sky-200',
    borderClass: 'border-sky-400/40',
  },
  epic: {
    label: 'Epic',
    minPrice: 7500,
    maxPrice: 15000,
    colorHex: '#C084FC',
    bgClass: 'bg-purple-500/15 text-purple-200',
    borderClass: 'border-purple-400/45',
  },
  legendary: {
    label: 'Legendary',
    minPrice: 18000,
    maxPrice: 45000,
    colorHex: '#FBBF24',
    bgClass: 'bg-amber-500/15 text-amber-200',
    borderClass: 'border-amber-400/50',
  },
  mythic: {
    label: 'Mythic',
    minPrice: 60000,
    maxPrice: 120000,
    colorHex: '#FB7185',
    bgClass: 'bg-rose-500/15 text-rose-200',
    borderClass: 'border-rose-400/60',
  },
};

export interface DecorPalette {
  name: string;
  primary: string;
  secondary: string;
  accent: string;
}

const DECOR_PALETTES: DecorPalette[] = [
  { name: 'Celestial', primary: '#00CFFF', secondary: '#1677FF', accent: '#E0F7FF' },
  { name: 'Sakura', primary: '#FF7EB6', secondary: '#FFC1DC', accent: '#FFF0F6' },
  { name: 'Solaris', primary: '#FFB703', secondary: '#FB8500', accent: '#FFF3B0' },
  { name: 'Phantom', primary: '#A855F7', secondary: '#6366F1', accent: '#E9D5FF' },
  { name: 'Crimson', primary: '#FF3B5C', secondary: '#FF758F', accent: '#FFD6DF' },
  { name: 'Emerald', primary: '#10B981', secondary: '#34D399', accent: '#D1FAE5' },
  { name: 'Glacier', primary: '#67E8F9', secondary: '#38BDF8', accent: '#F0F9FF' },
  { name: 'Obsidian', primary: '#CBD5E1', secondary: '#475569', accent: '#00CFFF' },
  { name: 'Nova', primary: '#F43F5E', secondary: '#F59E0B', accent: '#FEF08A' },
  { name: 'Void', primary: '#7C3AED', secondary: '#06B6D4', accent: '#DDD6FE' },
  { name: 'Gilded', primary: '#FCD34D', secondary: '#D97706', accent: '#FFFBEB' },
  { name: 'Aurora', primary: '#2DD4BF', secondary: '#818CF8', accent: '#CCFBF1' },
  { name: 'Blaze', primary: '#FF6B35', secondary: '#F7C59F', accent: '#FFE8D6' },
  { name: 'Nebula', primary: '#EC4899', secondary: '#8B5CF6', accent: '#FCE7F3' },
  { name: 'Jade', primary: '#059669', secondary: '#6EE7B7', accent: '#ECFDF5' },
  { name: 'Cobalt', primary: '#2563EB', secondary: '#60A5FA', accent: '#DBEAFE' },
  { name: 'Rosegold', primary: '#F4A261', secondary: '#E76F51', accent: '#FFE5D9' },
  { name: 'Voltage', primary: '#EAB308', secondary: '#22D3EE', accent: '#FEF9C3' },
  { name: 'Twilight', primary: '#6366F1', secondary: '#F472B6', accent: '#E0E7FF' },
  { name: 'Pearl', primary: '#E2E8F0', secondary: '#93C5FD', accent: '#FFFFFF' },
  { name: 'Venom', primary: '#84CC16', secondary: '#14B8A6', accent: '#ECFCCB' },
  { name: 'Monarch', primary: '#F59E0B', secondary: '#EC4899', accent: '#FDE68A' },
  { name: 'Prism', primary: '#38BDF8', secondary: '#E879F9', accent: '#FDE047' },
  { name: 'Eclipse', primary: '#F97316', secondary: '#9333EA', accent: '#FFEDD5' },
  { name: 'Frostbite', primary: '#BAE6FD', secondary: '#0EA5E9', accent: '#FFFFFF' },
];

const STYLE_KEYS: Array<{
  key: StoreDecorStyleKey;
  label: string;
  noun: string;
  animation: StoreAnimationKey;
}> = [
  { key: 'halo', label: 'Halo', noun: 'Radiant Halo', animation: 'float' },
  { key: 'crown', label: 'Crown', noun: 'Sovereign Crown', animation: 'pulse' },
  { key: 'sakura', label: 'Sakura', noun: 'Petal Drift', animation: 'spin' },
  { key: 'lightning', label: 'Volt', noun: 'Arc Ring', animation: 'pulse' },
  { key: 'galaxy', label: 'Orbit', noun: 'Galaxy Ring', animation: 'spin' },
  { key: 'horns', label: 'Drake', noun: 'Spirit Horns', animation: 'float' },
  { key: 'flames', label: 'Ember', noun: 'Flame Aura', animation: 'pulse' },
  { key: 'visor', label: 'Cyber', noun: 'Holo Visor', animation: 'shimmer' },
  { key: 'crystal', label: 'Shard', noun: 'Crystal Tiara', animation: 'shimmer' },
  { key: 'koi', label: 'Koi', noun: 'Twin Swirl', animation: 'spin' },
  { key: 'comet', label: 'Comet', noun: 'Star Trail', animation: 'spin' },
  { key: 'headset', label: 'Pulse', noun: 'Neon Headset', animation: 'pulse' },
  { key: 'lotus', label: 'Lotus', noun: 'Bloom Frame', animation: 'float' },
  { key: 'rune', label: 'Sigil', noun: 'Arcane Runes', animation: 'spin' },
  { key: 'phoenix', label: 'Aegis', noun: 'Phoenix Crest', animation: 'float' },
  { key: 'frost', label: 'Rime', noun: 'Frost Wreath', animation: 'spin' },
];

const TITLE_WORDS = [
  'Night Owl', 'Edit Architect', 'Wave Rider', 'Pixel Sovereign', 'Frame Chaser', 'Sonic Phantom',
  'Neon Dreamer', 'Starlight OG', 'Cloud Runner', 'Vibe Curator', 'Reel Legend', 'Echo Maker',
  'Solar Drift', 'Glitch Artist', 'Tempo Keeper', 'Horizon Chaser', 'Velvet Pulse', 'Zero Gravity',
  'Mythic Editor', 'Apex Viewer', 'Cosmic Wanderer', 'Silent Spark', 'Turbo Creator', 'Day One',
  'Dreamweaver', 'Beat Sculptor', 'Skyline Soul', 'Hyper Focus',
];

const FLAIR_WORDS = [
  'Spark', 'Bloom', 'Bolt', 'Crown', 'Orbit', 'Wave',
  'Frost', 'Flare', 'Rune', 'Prism', 'Pulse', 'Echo',
  'Drift', 'Crest', 'Glint', 'Shiver', 'Aura', 'Nova',
  'Ember', 'Lotus', 'Mist', 'Halo', 'Arc', 'Comet',
];

function computeRarityFromIndex(idx: number, total: number): StoreRarity {
  const ratio = idx / Math.max(1, total - 1);
  if (ratio < 0.34) return 'common';
  if (ratio < 0.62) return 'rare';
  if (ratio < 0.82) return 'epic';
  if (ratio < 0.94) return 'legendary';
  return 'mythic';
}

function deterministicPrice(rarity: StoreRarity, seed: number): number {
  const meta = STORE_RARITY_META[rarity];
  const span = meta.maxPrice - meta.minPrice;
  const raw = meta.minPrice + ((seed * 9301 + 49297) % 233280) / 233280 * span;
  return Math.round(raw / 50) * 50;
}

function buildCatalog(): StoreItem[] {
  const items: StoreItem[] = [];

  // 1. 400 Avatar Decorations (16 rich SVG styles × 25 palettes)
  const decorTotal = 400;
  for (let i = 0; i < decorTotal; i += 1) {
    const style = STYLE_KEYS[i % STYLE_KEYS.length];
    const palette = DECOR_PALETTES[Math.floor(i / STYLE_KEYS.length) % DECOR_PALETTES.length];
    const rarity = computeRarityFromIndex((i * 7 + Math.floor(i / 16) * 13) % decorTotal, decorTotal);
    const price = deterministicPrice(rarity, i + 11);
    const id = `st_dec_${String(i + 1).padStart(4, '0')}`;
    items.push({
      id,
      name: `${palette.name} ${style.noun}`,
      category: 'avatar_decor',
      rarity,
      price,
      description: `Animated ${style.noun.toLowerCase()} in ${palette.name.toLowerCase()} hues that frames your HopPic avatar everywhere.`,
      styleKey: style.key,
      primaryHex: palette.primary,
      secondaryHex: palette.secondary,
      accentHex: palette.accent,
      animation: style.animation,
    });
  }

  // 2. 200 Profile Banners
  const bannerTotal = 200;
  const bannerStyles = ['Horizon', 'Gradient', 'Mesh', 'Aura', 'Prism', 'Cascade', 'Vortex', 'Ridge'];
  for (let i = 0; i < bannerTotal; i += 1) {
    const palette = DECOR_PALETTES[i % DECOR_PALETTES.length];
    const style = STYLE_KEYS[i % STYLE_KEYS.length];
    const motif = bannerStyles[Math.floor(i / DECOR_PALETTES.length) % bannerStyles.length];
    const rarity = computeRarityFromIndex((i * 11) % bannerTotal, bannerTotal);
    const price = deterministicPrice(rarity, i + 503);
    items.push({
      id: `st_ban_${String(i + 1).padStart(4, '0')}`,
      name: `${palette.name} ${motif} Banner`,
      category: 'banner',
      rarity,
      price,
      description: `Custom animated ${motif.toLowerCase()} backdrop for your profile header.`,
      styleKey: style.key,
      primaryHex: palette.primary,
      secondaryHex: palette.secondary,
      accentHex: palette.accent,
      animation: 'shimmer',
    });
  }

  // 3. 160 Profile Effects
  const effectTotal = 160;
  const effectNames = ['Shimmer', 'Starfall', 'Ripple', 'Vignette', 'Glow', 'Pulse', 'Mirage', 'Aurora'];
  for (let i = 0; i < effectTotal; i += 1) {
    const palette = DECOR_PALETTES[i % DECOR_PALETTES.length];
    const style = STYLE_KEYS[(i + 3) % STYLE_KEYS.length];
    const fx = effectNames[Math.floor(i / DECOR_PALETTES.length) % effectNames.length];
    const rarity = computeRarityFromIndex((i * 9) % effectTotal, effectTotal);
    const price = deterministicPrice(rarity, i + 809);
    items.push({
      id: `st_fx_${String(i + 1).padStart(4, '0')}`,
      name: `${palette.name} ${fx} Effect`,
      category: 'effect',
      rarity,
      price,
      description: `Ambient ${fx.toLowerCase()} overlay around your profile card and avatar badge.`,
      styleKey: style.key,
      primaryHex: palette.primary,
      secondaryHex: palette.secondary,
      accentHex: palette.accent,
      animation: style.animation,
    });
  }

  // 4. 140 Nameplate Titles
  const titleTotal = 140;
  for (let i = 0; i < titleTotal; i += 1) {
    const base = TITLE_WORDS[i % TITLE_WORDS.length];
    const palette = DECOR_PALETTES[(i * 3) % DECOR_PALETTES.length];
    const style = STYLE_KEYS[i % STYLE_KEYS.length];
    const tierSuffix = Math.floor(i / TITLE_WORDS.length);
    const label = tierSuffix === 0 ? base : `${palette.name} ${base}`;
    const rarity = computeRarityFromIndex((i * 5) % titleTotal, titleTotal);
    const price = deterministicPrice(rarity, i + 1201);
    items.push({
      id: `st_ttl_${String(i + 1).padStart(4, '0')}`,
      name: label,
      category: 'title',
      rarity,
      price,
      description: `Display the "${label}" nameplate title beneath your HopPic handle.`,
      styleKey: style.key,
      primaryHex: palette.primary,
      secondaryHex: palette.secondary,
      accentHex: palette.accent,
      animation: 'shimmer',
      badgeText: label,
    });
  }

  // 5. 120 Comment Flairs
  const flairTotal = 120;
  for (let i = 0; i < flairTotal; i += 1) {
    const word = FLAIR_WORDS[i % FLAIR_WORDS.length];
    const palette = DECOR_PALETTES[(i * 2) % DECOR_PALETTES.length];
    const style = STYLE_KEYS[(i + 5) % STYLE_KEYS.length];
    const tier = Math.floor(i / FLAIR_WORDS.length);
    const name = tier === 0 ? `${word} Tag` : `${palette.name} ${word}`;
    const rarity = computeRarityFromIndex((i * 7) % flairTotal, flairTotal);
    const price = deterministicPrice(rarity, i + 1607);
    items.push({
      id: `st_flr_${String(i + 1).padStart(4, '0')}`,
      name,
      category: 'flair',
      rarity,
      price,
      description: `Signature "${word}" flair beside your comments and community posts.`,
      styleKey: style.key,
      primaryHex: palette.primary,
      secondaryHex: palette.secondary,
      accentHex: palette.accent,
      animation: 'pulse',
      badgeText: word,
    });
  }

  return items;
}

const CATALOG_CACHE: StoreItem[] = buildCatalog();
const CATALOG_MAP: Map<string, StoreItem> = new Map(CATALOG_CACHE.map((item) => [item.id, item]));

export function getAllStoreItems(): StoreItem[] {
  return CATALOG_CACHE;
}

export function getStoreCatalogSize(): number {
  return CATALOG_CACHE.length;
}

export function getStoreItemById(id: string | null | undefined): StoreItem | null {
  if (!id) return null;
  return CATALOG_MAP.get(id) || null;
}

export interface StoreCatalogQuery {
  q?: string;
  category?: StoreCategory | 'all';
  rarity?: StoreRarity | 'all';
  sort?: 'featured' | 'price_asc' | 'price_desc' | 'rarity';
  page?: number;
  pageSize?: number;
  onlyIds?: Set<string> | null;
}

const RARITY_ORDER: Record<StoreRarity, number> = {
  mythic: 5,
  legendary: 4,
  epic: 3,
  rare: 2,
  common: 1,
};

export function queryStoreCatalog(query: StoreCatalogQuery = {}): {
  items: StoreItem[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
} {
  const q = (query.q || '').trim().toLowerCase();
  const category = query.category && query.category !== 'all' ? query.category : null;
  const rarity = query.rarity && query.rarity !== 'all' ? query.rarity : null;
  const sort = query.sort || 'featured';
  const pageSize = Math.min(60, Math.max(6, Number(query.pageSize) || 24));

  let filtered = CATALOG_CACHE.filter((item) => {
    if (query.onlyIds && !query.onlyIds.has(item.id)) return false;
    if (category && item.category !== category) return false;
    if (rarity && item.rarity !== rarity) return false;
    if (q) {
      const hay = `${item.name} ${item.category} ${item.rarity} ${item.styleKey} ${item.description}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  if (sort === 'price_asc') {
    filtered = [...filtered].sort((a, b) => a.price - b.price || a.id.localeCompare(b.id));
  } else if (sort === 'price_desc') {
    filtered = [...filtered].sort((a, b) => b.price - a.price || a.id.localeCompare(b.id));
  } else if (sort === 'rarity') {
    filtered = [...filtered].sort(
      (a, b) => RARITY_ORDER[b.rarity] - RARITY_ORDER[a.rarity] || b.price - a.price,
    );
  } else {
    // Featured puts visually stunning rare/epic/legendary/mythic avatar decors up front
    filtered = [...filtered].sort((a, b) => {
      const catBoostA = a.category === 'avatar_decor' ? 1 : 0;
      const catBoostB = b.category === 'avatar_decor' ? 1 : 0;
      if (catBoostA !== catBoostB) return catBoostB - catBoostA;
      return RARITY_ORDER[b.rarity] - RARITY_ORDER[a.rarity] || a.id.localeCompare(b.id);
    });
  }

  const total = filtered.length;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const page = Math.min(totalPages, Math.max(1, Math.floor(Number(query.page) || 1)));
  const start = (page - 1) * pageSize;

  return {
    items: filtered.slice(start, start + pageSize),
    total,
    page,
    pageSize,
    totalPages,
  };
}

/**
 * Pure anti-exploit watch reward calculation.
 * Each newly counted unique video view increments progress by 1.
 * Every 100 unique videos awards exactly +700 HopCoins.
 */
export function applyUniqueVideoWatchReward(state: {
  hopCoins?: number;
  watchRewardProgress?: number;
  totalUniqueVideosWatched?: number;
}): {
  hopCoins: number;
  watchRewardProgress: number;
  totalUniqueVideosWatched: number;
  coinsAwarded: number;
} {
  const currentCoins = Math.max(0, Math.floor(Number(state.hopCoins) || 0));
  const currentProgress = Math.max(0, Math.floor(Number(state.watchRewardProgress) || 0));
  const currentTotal = Math.max(0, Math.floor(Number(state.totalUniqueVideosWatched) || 0));

  const nextTotal = currentTotal + 1;
  let nextProgress = currentProgress + 1;
  let coinsAwarded = 0;

  while (nextProgress >= VIDEOS_PER_COIN_REWARD) {
    nextProgress -= VIDEOS_PER_COIN_REWARD;
    coinsAwarded += COINS_PER_WATCH_REWARD;
  }

  return {
    hopCoins: currentCoins + coinsAwarded,
    watchRewardProgress: nextProgress,
    totalUniqueVideosWatched: nextTotal,
    coinsAwarded,
  };
}

export function isFounderPrivilegeUser(
  user: { role?: string | null; email?: string | null } | null | undefined,
  founderEmail?: string | null,
): boolean {
  if (!user) return false;
  if (user.role === 'founder' || user.role === 'owner') return true;
  if (founderEmail && user.email && user.email.trim().toLowerCase() === founderEmail.trim().toLowerCase()) {
    return true;
  }
  return false;
}

export function formatHopCoins(amount: number | null | undefined): string {
  const safe = Math.max(0, Math.floor(Number(amount) || 0));
  return safe.toLocaleString('en-US');
}
