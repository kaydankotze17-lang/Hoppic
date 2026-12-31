/**
 * @file src/shared/storeCatalog.ts
 * @description Deterministic HopStore catalog (1,120+ unique items across 36 distinct SVG
 * archetypes, including Classic, Super Scary Horror, and Seasonal Christmas drops).
 * Featured sorting strictly interleaves different archetypes so the store never feels repetitive.
 */

export type StoreCategory = 'avatar_decor' | 'banner' | 'effect' | 'title' | 'flair';

export type StoreRarity = 'common' | 'rare' | 'epic' | 'legendary' | 'mythic';

export type StoreThemeTag = 'classic' | 'horror' | 'christmas';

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
  | 'frost'
  | 'cyber_wings'
  | 'samurai_crest'
  | 'neko_ears'
  | 'vinyl_disc'
  // Super Scary Horror Archetypes
  | 'skull_crown'
  | 'blood_moon'
  | 'reaper_scythe'
  | 'spider_web'
  | 'demon_eyes'
  | 'ghost_wisp'
  | 'stitch_mask'
  | 'glitch_corrupt'
  | 'abyss_tentacles'
  | 'razor_halo'
  | 'bone_cage'
  | 'crypt_hands'
  // Seasonal Christmas Archetypes
  | 'santa_hat'
  | 'candy_cane'
  | 'elf_bells'
  | 'winter_garland'
  // Discord-Shop-Style Premium Animated Archetypes
  | 'cat_ears_neon'
  | 'angel_wings'
  | 'void_vortex'
  | 'sakura_branch'
  | 'plasma_orbit'
  | 'glitch_cyber';

export type StoreAnimationKey = 'spin' | 'float' | 'pulse' | 'shimmer';

export interface StoreItem {
  id: string;
  name: string;
  category: StoreCategory;
  rarity: StoreRarity;
  themeTag: StoreThemeTag;
  price: number;
  description: string;
  styleKey: StoreDecorStyleKey;
  primaryHex: string;
  secondaryHex: string;
  accentHex: string;
  animation: StoreAnimationKey;
  badgeText?: string;
}

export const VIDEOS_PER_COIN_REWARD = 250;
export const COINS_PER_WATCH_REWARD = 125;
export const REFERRAL_FRIEND_BONUS_COINS = 75;
export const REFERRAL_INVITER_REWARD_COINS = 200;
export const MAX_FOUNDER_GRANT_AMOUNT = 10_000_000;

export const STORE_CATEGORIES: Array<{ id: StoreCategory; label: string; shortLabel: string }> = [
  { id: 'avatar_decor', label: 'Avatar Decorations', shortLabel: 'Avatar Decor' },
  { id: 'banner', label: 'Profile Banners', shortLabel: 'Banners' },
  { id: 'effect', label: 'Profile Effects', shortLabel: 'Effects' },
  { id: 'title', label: 'Nameplate Titles', shortLabel: 'Titles' },
  { id: 'flair', label: 'Comment Flairs', shortLabel: 'Flairs' },
];

export const STORE_THEMES: Array<{ id: 'all' | StoreThemeTag; label: string }> = [
  { id: 'all', label: 'All Styles' },
  { id: 'horror', label: 'Super Scary' },
  { id: 'christmas', label: 'Christmas' },
  { id: 'classic', label: 'Classic' },
];

export const STORE_RARITY_META: Record<
  StoreRarity,
  { label: string; minPrice: number; maxPrice: number; colorHex: string; bgClass: string; borderClass: string }
> = {
  common: {
    label: 'Common',
    minPrice: 1200,
    maxPrice: 2000,
    colorHex: '#94A3B8',
    bgClass: 'bg-slate-500/15 text-slate-200',
    borderClass: 'border-slate-400/30',
  },
  rare: {
    label: 'Rare',
    minPrice: 2200,
    maxPrice: 4000,
    colorHex: '#38BDF8',
    bgClass: 'bg-sky-500/15 text-sky-200',
    borderClass: 'border-sky-400/40',
  },
  epic: {
    label: 'Epic',
    minPrice: 4500,
    maxPrice: 8000,
    colorHex: '#C084FC',
    bgClass: 'bg-purple-500/15 text-purple-200',
    borderClass: 'border-purple-400/45',
  },
  legendary: {
    label: 'Legendary',
    minPrice: 9000,
    maxPrice: 16000,
    colorHex: '#FBBF24',
    bgClass: 'bg-amber-500/15 text-amber-200',
    borderClass: 'border-amber-400/50',
  },
  mythic: {
    label: 'Mythic',
    minPrice: 18000,
    maxPrice: 32000,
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
  { name: 'Cobalt', primary: '#2563EB', secondary: '#60A5FA', accent: '#DBEAFE' },
];

const HORROR_PALETTES: DecorPalette[] = [
  { name: 'Bloodcurdle', primary: '#DC2626', secondary: '#450A0A', accent: '#FCA5A5' },
  { name: 'Necro', primary: '#84CC16', secondary: '#1A2E05', accent: '#D9F99D' },
  { name: 'Banshee', primary: '#E2E8F0', secondary: '#1E293B', accent: '#94A3B8' },
  { name: 'Abyssal', primary: '#7E22CE', secondary: '#09090B', accent: '#D8B4FE' },
  { name: 'Poltergeist', primary: '#22D3EE', secondary: '#0F172A', accent: '#A5F3FC' },
  { name: 'Cursed Ash', primary: '#F97316', secondary: '#1C1917', accent: '#FED7AA' },
  { name: 'Rotfang', primary: '#BE123C', secondary: '#111827', accent: '#FB7185' },
  { name: 'Nightmare', primary: '#991B1B', secondary: '#020617', accent: '#FFFFFF' },
];

const CHRISTMAS_PALETTES: DecorPalette[] = [
  { name: 'Santa Velvet', primary: '#EF4444', secondary: '#15803D', accent: '#FDE047' },
  { name: 'Peppermint', primary: '#F43F5E', secondary: '#FFFFFF', accent: '#FECDD3' },
  { name: 'North Star', primary: '#FACC15', secondary: '#1E3A8A', accent: '#FEF9C3' },
  { name: 'Evergreen', primary: '#10B981', secondary: '#B91C1C', accent: '#FDE68A' },
  { name: 'Snowglobe', primary: '#BAE6FD', secondary: '#0EA5E9', accent: '#FFFFFF' },
  { name: 'Gingerbread', primary: '#D97706', secondary: '#78350F', accent: '#FDE68A' },
];

interface StyleDef {
  key: StoreDecorStyleKey;
  label: string;
  noun: string;
  animation: StoreAnimationKey;
  themeTag: StoreThemeTag;
  desc: string;
}

const STYLE_KEYS: StyleDef[] = [
  // Classic (20 distinct designs)
  { key: 'halo', label: 'Halo', noun: 'Radiant Halo', animation: 'float', themeTag: 'classic', desc: 'Floating winged halo radiating soft beams above your avatar.' },
  { key: 'crown', label: 'Crown', noun: 'Sovereign Crown', animation: 'pulse', themeTag: 'classic', desc: 'Bejeweled royal crest gleaming above your profile photo.' },
  { key: 'cyber_wings', label: 'Wings', noun: 'Mecha Cyber Wings', animation: 'float', themeTag: 'classic', desc: 'Mechanical plasma wings fanning outward with electric trim.' },
  { key: 'samurai_crest', label: 'Shogun', noun: 'Samurai Crest', animation: 'shimmer', themeTag: 'classic', desc: 'Crescent kabuto crest with twin forged blades flanking the frame.' },
  { key: 'neko_ears', label: 'Neko', noun: 'Neon Neko Ears', animation: 'float', themeTag: 'classic', desc: 'Glowing cyber cat ears perched above a pulsing whisker ring.' },
  { key: 'vinyl_disc', label: 'Vinyl', noun: 'Midnight Vinyl Spin', animation: 'spin', themeTag: 'classic', desc: 'Rotating vinyl grooves with tonearm needle & beat equalizer.' },
  { key: 'sakura', label: 'Sakura', noun: 'Petal Drift', animation: 'spin', themeTag: 'classic', desc: 'Drifting cherry blossom petals sweeping in a gentle spiral.' },
  { key: 'lightning', label: 'Volt', noun: 'Arc Lightning Ring', animation: 'pulse', themeTag: 'classic', desc: 'High-voltage bolts snapping around an energized frame.' },
  { key: 'galaxy', label: 'Orbit', noun: 'Galaxy Saturn Ring', animation: 'spin', themeTag: 'classic', desc: 'Tilted ringed nebula orbiting twin glowing moons.' },
  { key: 'horns', label: 'Drake', noun: 'Spirit Horns', animation: 'float', themeTag: 'classic', desc: 'Curved celestial horns rising with crackling ember wisps.' },
  { key: 'flames', label: 'Ember', noun: 'Inferno Flame Aura', animation: 'pulse', themeTag: 'classic', desc: 'Layered roaring flames flickering wildly around the edges.' },
  { key: 'visor', label: 'Cyber', noun: 'Holo Scanner Visor', animation: 'shimmer', themeTag: 'classic', desc: 'Tactical sci-fi HUD reticle with corner target brackets.' },
  { key: 'crystal', label: 'Shard', noun: 'Crystal Tiara', animation: 'shimmer', themeTag: 'classic', desc: 'Faceted prism spikes refracting sharp starlight highlights.' },
  { key: 'koi', label: 'Koi', noun: 'Twin Spirit Swirl', animation: 'spin', themeTag: 'classic', desc: 'Yin-yang current ring swirling with luminous water ribbons.' },
  { key: 'comet', label: 'Comet', noun: 'Meteor Star Trail', animation: 'spin', themeTag: 'classic', desc: 'Blazing twin comets carving glowing arcs across the ring.' },
  { key: 'headset', label: 'Pulse', noun: 'Bass Neon Headset', animation: 'pulse', themeTag: 'classic', desc: 'Studio gaming earcups with animated audio waveform bars.' },
  { key: 'lotus', label: 'Lotus', noun: 'Sacred Lotus Bloom', animation: 'float', themeTag: 'classic', desc: 'Eight blooming petals pulsing gently like liquid glass.' },
  { key: 'rune', label: 'Sigil', noun: 'Arcane Runes', animation: 'spin', themeTag: 'classic', desc: 'Rotating celestial hexagram etched with ancient glyphs.' },
  { key: 'phoenix', label: 'Aegis', noun: 'Phoenix Crest', animation: 'float', themeTag: 'classic', desc: 'Fiery outstretched pinions rising beneath an ember diamond.' },
  { key: 'frost', label: 'Rime', noun: 'Glacier Frost Wreath', animation: 'spin', themeTag: 'classic', desc: 'Razor-sharp snowflake crystals orbiting a frozen mirror ring.' },

  // Super Scary Horror (12 terrifying distinct designs!)
  { key: 'skull_crown', label: 'Skull', noun: 'Dread Skull Crown', animation: 'pulse', themeTag: 'horror', desc: 'Cracked grinning skulls chained atop jagged bone spikes.' },
  { key: 'blood_moon', label: 'Eclipse', noun: 'Bleeding Blood Moon', animation: 'pulse', themeTag: 'horror', desc: 'Total crimson eclipse dripping thick shadows across your frame.' },
  { key: 'reaper_scythe', label: 'Reaper', noun: 'Grim Reaper Scythe', animation: 'float', themeTag: 'horror', desc: 'Twin curved soul-scythes slicing behind drifting spectral smoke.' },
  { key: 'spider_web', label: 'Widow', noun: 'Widowmaker Web', animation: 'spin', themeTag: 'horror', desc: 'Torn cobweb stretching over your avatar as a glowing spider drops.' },
  { key: 'demon_eyes', label: 'Eyes', noun: 'Watching Demon Eyes', animation: 'pulse', themeTag: 'horror', desc: 'Six sinister glowing eyes blinking out from pure shadow.' },
  { key: 'ghost_wisp', label: 'Wraith', noun: 'Screaming Wraiths', animation: 'float', themeTag: 'horror', desc: 'Hollow-eyed phantoms howling and orbiting your portrait.' },
  { key: 'stitch_mask', label: 'Stitch', noun: 'Cursed Stitch Mask', animation: 'shimmer', themeTag: 'horror', desc: 'Crossed-out glowing X-eyes and jagged stitched horror grin.' },
  { key: 'glitch_corrupt', label: 'Glitch', noun: 'Corrupted VHS Terror', animation: 'shimmer', themeTag: 'horror', desc: 'Broken RGB scanlines ripping violently across the avatar border.' },
  { key: 'abyss_tentacles', label: 'Abyss', noun: 'Eldritch Tentacles', animation: 'float', themeTag: 'horror', desc: 'Writhing ink-black tentacles clawing out of an unknown rift.' },
  { key: 'razor_halo', label: 'Razor', noun: 'Barbed Razor Halo', animation: 'spin', themeTag: 'horror', desc: 'Spinning rusty sawblade ring wrapped in barbed wire & spikes.' },
  { key: 'bone_cage', label: 'Ribs', noun: 'Shattered Bone Cage', animation: 'pulse', themeTag: 'horror', desc: 'Twisted skeletal ribcage clamping tight around your profile.' },
  { key: 'crypt_hands', label: 'Crypt', noun: 'Clawing Crypt Hands', animation: 'float', themeTag: 'horror', desc: 'Pale undead fingers grabbing eagerly from the dark below.' },

  // Seasonal Christmas (4 festive distinct designs!)
  { key: 'santa_hat', label: 'Santa', noun: 'Plush Santa Hat', animation: 'float', themeTag: 'christmas', desc: 'Velvet Santa cap draped across your avatar with fluffy trim & pom-pom.' },
  { key: 'candy_cane', label: 'Candy', noun: 'Peppermint Swirl Ring', animation: 'spin', themeTag: 'christmas', desc: 'Classic red-and-white striped candy cane wreath dusted with frost.' },
  { key: 'elf_bells', label: 'Bells', noun: 'Golden Jingle Bells', animation: 'float', themeTag: 'christmas', desc: 'Ringing holiday brass bells tied with holly leaves & satin ribbon.' },
  { key: 'winter_garland', label: 'Garland', noun: 'Twinkling Fairy Garland', animation: 'pulse', themeTag: 'christmas', desc: 'Lush pine branches strung with glowing red, gold & green bulbs.' },

  // Discord-Shop-Style Flagship Animated Frames (6 showcase designs!)
  { key: 'cat_ears_neon', label: 'Kitty', noun: 'Cyber Kitty Headset', animation: 'float', themeTag: 'classic', desc: 'Discord-style glowing neon cat ears with RGB equalizer earcups & ambient ring.' },
  { key: 'angel_wings', label: 'Seraph', noun: 'Seraphim Halo Wings', animation: 'float', themeTag: 'classic', desc: 'Sweeping luminous angel wings embracing your avatar under a radiant halo.' },
  { key: 'void_vortex', label: 'Singularity', noun: 'Black Hole Vortex', animation: 'spin', themeTag: 'classic', desc: 'Swirling glowing accretion disk & starlight debris spinning around an event horizon.' },
  { key: 'sakura_branch', label: 'Blossom', noun: 'Sakura Canopy Branch', animation: 'float', themeTag: 'classic', desc: 'Draped cherry blossom branch bursting with layered blooms & drifting petals.' },
  { key: 'plasma_orbit', label: 'Quantum', noun: 'Quantum Atom Orbits', animation: 'spin', themeTag: 'classic', desc: 'Triple tilted glowing plasma orbitals with racing starlight electron nodes.' },
  { key: 'glitch_cyber', label: 'Overclock', noun: 'RGB Cyber Glitch Frame', animation: 'shimmer', themeTag: 'classic', desc: 'Split cyan & magenta cyber scanlines with animated HUD corner brackets.' },
];

const HORROR_TITLE_WORDS = [
  'Sleep Paralysis', 'Blood Moon Fiend', 'Nightmare Fuel', 'Soul Collector',
  'Crypt Stalker', 'Void Whisperer', 'Cursed Tape 09', 'Midnight Haunter',
  'Bone Sovereign', 'Abyssal Entity', 'Redacted File', 'Static Phantom',
];

const CHRISTMAS_TITLE_WORDS = [
  'Santa’s MVP', 'North Pole VIP', 'Holiday Legend', 'Snowflake Monarch',
  'Candy Cane Kid', 'Frostbite Elf', 'Jingle Master', 'Winter Solstice',
];

const CLASSIC_TITLE_WORDS = [
  'Night Owl', 'Edit Architect', 'Wave Rider', 'Pixel Sovereign', 'Frame Chaser', 'Sonic Phantom',
  'Neon Dreamer', 'Starlight OG', 'Cloud Runner', 'Vibe Curator', 'Reel Legend', 'Echo Maker',
  'Solar Drift', 'Glitch Artist', 'Tempo Keeper', 'Horizon Chaser', 'Velvet Pulse', 'Zero Gravity',
  'Mythic Editor', 'Apex Viewer', 'Cosmic Wanderer', 'Silent Spark', 'Turbo Creator', 'Day One',
];

const FLAIR_WORDS = [
  'Spark', 'Bloom', 'Bolt', 'Crown', 'Orbit', 'Wave', 'Frost', 'Flare', 'Rune', 'Prism',
  'Pulse', 'Echo', 'Skull', 'Fang', 'Hex', 'Ghost', 'Ash', 'Blight', 'Holly', 'Jingle',
  'Snow', 'Pine', 'Tinsel', 'Star',
];

function computeRarityFromIndex(idx: number, total: number): StoreRarity {
  const ratio = idx / Math.max(1, total - 1);
  if (ratio < 0.30) return 'common';
  if (ratio < 0.56) return 'rare';
  if (ratio < 0.78) return 'epic';
  if (ratio < 0.92) return 'legendary';
  return 'mythic';
}

function deterministicPrice(rarity: StoreRarity, seed: number): number {
  const meta = STORE_RARITY_META[rarity];
  const span = meta.maxPrice - meta.minPrice;
  const raw = meta.minPrice + (((seed * 9301 + 49297) % 233280) / 233280) * span;
  return Math.round(raw / 50) * 50;
}

function buildCatalog(): StoreItem[] {
  const items: StoreItem[] = [];

  // 1. Avatar Decorations: 36 distinct archetypes with themed palettes (432 total)
  let decIdx = 0;
  for (const style of STYLE_KEYS) {
    const palettes =
      style.themeTag === 'horror'
        ? HORROR_PALETTES
        : style.themeTag === 'christmas'
        ? CHRISTMAS_PALETTES
        : DECOR_PALETTES;
    const countPerStyle = style.themeTag === 'classic' ? 12 : style.themeTag === 'horror' ? 10 : 12;
    for (let p = 0; p < countPerStyle; p += 1) {
      const palette = palettes[p % palettes.length];
      const suffix = p >= palettes.length ? ` Mk.${Math.floor(p / palettes.length) + 1}` : '';
      const rarity =
        style.themeTag === 'horror' && p % 3 === 0
          ? 'mythic'
          : style.themeTag === 'christmas' && p % 2 === 0
          ? 'legendary'
          : computeRarityFromIndex((decIdx * 7 + p * 17) % 420, 420);
      const price = deterministicPrice(rarity, decIdx * 13 + 29);
      decIdx += 1;
      items.push({
        id: `st_dec_${String(decIdx).padStart(4, '0')}`,
        name: `${palette.name} ${style.noun}${suffix}`,
        category: 'avatar_decor',
        rarity,
        themeTag: style.themeTag,
        price,
        description: style.desc,
        styleKey: style.key,
        primaryHex: palette.primary,
        secondaryHex: palette.secondary,
        accentHex: palette.accent,
        animation: style.animation,
      });
    }
  }

  // 2. 220 Profile Banners (Classic + Horror + Christmas)
  const bannerStyles = ['Horizon', 'Eclipse', 'Mesh', 'Aura', 'Prism', 'Cataclysm', 'Blizzard', 'Vortex'];
  for (let i = 0; i < 220; i += 1) {
    const themeTag: StoreThemeTag =
      i % 5 === 0 ? 'horror' : i % 9 === 0 ? 'christmas' : 'classic';
    const palettes =
      themeTag === 'horror'
        ? HORROR_PALETTES
        : themeTag === 'christmas'
        ? CHRISTMAS_PALETTES
        : DECOR_PALETTES;
    const palette = palettes[i % palettes.length];
    const themeStyles = STYLE_KEYS.filter((s) => s.themeTag === themeTag);
    const style = themeStyles[i % themeStyles.length];
    const motif =
      themeTag === 'horror'
        ? ['Crypt', 'Blood Mist', 'Nightmare', 'Haunted', 'Abyss'][i % 5]
        : themeTag === 'christmas'
        ? ['Snowfall', 'Fireside', 'North Star', 'Evergreen'][i % 4]
        : bannerStyles[i % bannerStyles.length];
    const rarity = computeRarityFromIndex((i * 11) % 220, 220);
    const price = deterministicPrice(rarity, i + 503);
    items.push({
      id: `st_ban_${String(i + 1).padStart(4, '0')}`,
      name: `${palette.name} ${motif} Banner`,
      category: 'banner',
      rarity,
      themeTag,
      price,
      description:
        themeTag === 'horror'
          ? `Spine-chilling ${motif.toLowerCase()} banner that transforms your profile header.`
          : themeTag === 'christmas'
          ? `Cozy holiday ${motif.toLowerCase()} banner for the winter season.`
          : `Custom ${motif.toLowerCase()} backdrop for your HopPic profile header.`,
      styleKey: style.key,
      primaryHex: palette.primary,
      secondaryHex: palette.secondary,
      accentHex: palette.accent,
      animation: 'shimmer',
    });
  }

  // 3. 180 Profile Effects (Classic + Horror + Christmas)
  for (let i = 0; i < 180; i += 1) {
    const themeTag: StoreThemeTag =
      i % 4 === 0 ? 'horror' : i % 7 === 0 ? 'christmas' : 'classic';
    const palettes =
      themeTag === 'horror'
        ? HORROR_PALETTES
        : themeTag === 'christmas'
        ? CHRISTMAS_PALETTES
        : DECOR_PALETTES;
    const palette = palettes[i % palettes.length];
    const themeStyles = STYLE_KEYS.filter((s) => s.themeTag === themeTag);
    const style = themeStyles[(i + 2) % themeStyles.length];
    const fx =
      themeTag === 'horror'
        ? ['Blood Fog', 'Static Glitch', 'Shadow Creep', 'Haunted Pulse'][i % 4]
        : themeTag === 'christmas'
        ? ['Falling Snow', 'Fairy Glow', 'Frost Sparkle'][i % 3]
        : ['Shimmer', 'Starfall', 'Ripple', 'Vignette', 'Aurora', 'Mirage'][i % 6];
    const rarity = computeRarityFromIndex((i * 9) % 180, 180);
    const price = deterministicPrice(rarity, i + 809);
    items.push({
      id: `st_fx_${String(i + 1).padStart(4, '0')}`,
      name: `${palette.name} ${fx}`,
      category: 'effect',
      rarity,
      themeTag,
      price,
      description: `Ambient ${fx.toLowerCase()} effect overlaid across your profile header.`,
      styleKey: style.key,
      primaryHex: palette.primary,
      secondaryHex: palette.secondary,
      accentHex: palette.accent,
      animation: style.animation,
    });
  }

  // 4. 160 Nameplate Titles (Classic + Horror + Christmas)
  for (let i = 0; i < 160; i += 1) {
    const themeTag: StoreThemeTag =
      i % 4 === 0 ? 'horror' : i % 8 === 0 ? 'christmas' : 'classic';
    const words =
      themeTag === 'horror'
        ? HORROR_TITLE_WORDS
        : themeTag === 'christmas'
        ? CHRISTMAS_TITLE_WORDS
        : CLASSIC_TITLE_WORDS;
    const palettes =
      themeTag === 'horror'
        ? HORROR_PALETTES
        : themeTag === 'christmas'
        ? CHRISTMAS_PALETTES
        : DECOR_PALETTES;
    const base = words[i % words.length];
    const palette = palettes[(i * 3) % palettes.length];
    const themeStyles = STYLE_KEYS.filter((s) => s.themeTag === themeTag);
    const style = themeStyles[i % themeStyles.length];
    const tierSuffix = Math.floor(i / words.length);
    const label = tierSuffix === 0 ? base : `${palette.name} ${base}`;
    const rarity = computeRarityFromIndex((i * 5) % 160, 160);
    const price = deterministicPrice(rarity, i + 1201);
    items.push({
      id: `st_ttl_${String(i + 1).padStart(4, '0')}`,
      name: label,
      category: 'title',
      rarity,
      themeTag,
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
  for (let i = 0; i < 120; i += 1) {
    const word = FLAIR_WORDS[i % FLAIR_WORDS.length];
    const themeTag: StoreThemeTag =
      ['Skull', 'Fang', 'Hex', 'Ghost', 'Ash', 'Blight'].includes(word)
        ? 'horror'
        : ['Holly', 'Jingle', 'Snow', 'Pine', 'Tinsel'].includes(word)
        ? 'christmas'
        : 'classic';
    const palettes =
      themeTag === 'horror'
        ? HORROR_PALETTES
        : themeTag === 'christmas'
        ? CHRISTMAS_PALETTES
        : DECOR_PALETTES;
    const palette = palettes[(i * 2) % palettes.length];
    const themeStyles = STYLE_KEYS.filter((s) => s.themeTag === themeTag);
    const style = themeStyles[(i + 1) % themeStyles.length];
    const tier = Math.floor(i / FLAIR_WORDS.length);
    const name = tier === 0 ? `${word} Tag` : `${palette.name} ${word}`;
    const rarity = computeRarityFromIndex((i * 7) % 120, 120);
    const price = deterministicPrice(rarity, i + 1607);
    items.push({
      id: `st_flr_${String(i + 1).padStart(4, '0')}`,
      name,
      category: 'flair',
      rarity,
      themeTag,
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
  theme?: StoreThemeTag | 'all';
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

/**
 * Round-robin interleaves items by unique styleKey so users NEVER see rows of identical
 * recolored variants on the same shop page.
 */
function diversifyByArchetype(items: StoreItem[]): StoreItem[] {
  const buckets = new Map<string, StoreItem[]>();
  for (const item of items) {
    const key = `${item.category}:${item.styleKey}`;
    const list = buckets.get(key) || [];
    list.push(item);
    buckets.set(key, list);
  }
  const FLAGSHIP_DISCORD_KEYS = new Set<string>([
    'cat_ears_neon',
    'angel_wings',
    'void_vortex',
    'sakura_branch',
    'plasma_orbit',
    'glitch_cyber',
  ]);
  // Order buckets to surface Discord-style flagship decor first, then horror/christmas standouts
  const bucketKeys = Array.from(buckets.keys()).sort((a, b) => {
    const itemA = buckets.get(a)![0];
    const itemB = buckets.get(b)![0];
    const flagA = itemA.category === 'avatar_decor' && FLAGSHIP_DISCORD_KEYS.has(itemA.styleKey) ? 3 : 0;
    const flagB = itemB.category === 'avatar_decor' && FLAGSHIP_DISCORD_KEYS.has(itemB.styleKey) ? 3 : 0;
    if (flagA !== flagB) return flagB - flagA;
    const catA = itemA.category === 'avatar_decor' ? 2 : 0;
    const catB = itemB.category === 'avatar_decor' ? 2 : 0;
    if (catA !== catB) return catB - catA;
    const themeRank = (t: StoreThemeTag) => (t === 'horror' ? 2 : t === 'christmas' ? 1 : 0);
    const ta = themeRank(itemA.themeTag);
    const tb = themeRank(itemB.themeTag);
    if (ta !== tb) return tb - ta;
    return RARITY_ORDER[itemB.rarity] - RARITY_ORDER[itemA.rarity];
  });

  const out: StoreItem[] = [];
  let round = 0;
  while (out.length < items.length) {
    let pushedAny = false;
    for (const k of bucketKeys) {
      const list = buckets.get(k)!;
      if (round < list.length) {
        out.push(list[round]);
        pushedAny = true;
      }
    }
    if (!pushedAny) break;
    round += 1;
  }
  return out;
}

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
  const theme = query.theme && query.theme !== 'all' ? query.theme : null;
  const sort = query.sort || 'featured';
  const pageSize = Math.min(60, Math.max(6, Number(query.pageSize) || 24));

  let filtered = CATALOG_CACHE.filter((item) => {
    if (query.onlyIds && !query.onlyIds.has(item.id)) return false;
    if (category && item.category !== category) return false;
    if (rarity && item.rarity !== rarity) return false;
    if (theme && item.themeTag !== theme) return false;
    if (q) {
      const hay = `${item.name} ${item.category} ${item.rarity} ${item.themeTag} ${item.styleKey} ${item.description}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  if (sort === 'price_asc') {
    filtered = [...filtered].sort((a, b) => a.price - b.price || a.id.localeCompare(b.id));
  } else if (sort === 'price_desc') {
    filtered = [...filtered].sort((a, b) => b.price - a.price || a.id.localeCompare(b.id));
  } else if (sort === 'rarity') {
    const ranked = [...filtered].sort(
      (a, b) => RARITY_ORDER[b.rarity] - RARITY_ORDER[a.rarity] || b.price - a.price,
    );
    filtered = diversifyByArchetype(ranked);
  } else {
    const ranked = [...filtered].sort(
      (a, b) => RARITY_ORDER[b.rarity] - RARITY_ORDER[a.rarity] || a.id.localeCompare(b.id),
    );
    filtered = diversifyByArchetype(ranked);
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

export interface HypeCodeTier {
  id: string;
  name: string;
  badge: string;
  hypeAmount: number;
  priceCoins: number;
  accentHex: string;
  description: string;
}

/**
 * Intentionally high-value, prestigious Hype Promo Codes.
 * Since watching 100 unique videos awards 700 HopCoins, these codes require serious dedication.
 */
export const HYPE_CODE_TIERS: HypeCodeTier[] = [
  {
    id: 'hype_spark',
    name: 'Hype Spark Code',
    badge: 'Rare Boost',
    hypeAmount: 100,
    priceCoins: 50_000,
    accentHex: '#38BDF8',
    description: 'Prestigious single-use code granting +100 Hype to any HopPic community server.',
  },
  {
    id: 'hype_surge',
    name: 'Hype Surge Code',
    badge: 'Epic Boost',
    hypeAmount: 350,
    priceCoins: 150_000,
    accentHex: '#3B82F6',
    description: 'High-tier single-use code granting +350 Hype to unlock higher server perks & upload caps.',
  },
  {
    id: 'hype_overdrive',
    name: 'Hype Overdrive Code',
    badge: 'Legendary Boost',
    hypeAmount: 1_000,
    priceCoins: 420_000,
    accentHex: '#8B5CF6',
    description: 'Ultra-rare +1,000 Hype single-use boost code for elite creator servers.',
  },
  {
    id: 'hype_legend',
    name: 'Hype Sovereign Code',
    badge: 'Mythic Boost',
    hypeAmount: 3_500,
    priceCoins: 1_250_000,
    accentHex: '#F59E0B',
    description: 'The ultimate flex: +3,500 Hype in a single redemption for legendary communities.',
  },
];

