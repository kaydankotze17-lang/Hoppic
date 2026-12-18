/**
 * @file src/shared/companions.ts
 * @description Pure deterministic helpers for HopPets (growing daily-communication companions),
 * verified Account Age Badges, and 24-hour anti-inflation video view deduplication.
 */

import type { AccountAgeBadge, HopPetSpecies, HopPetStageId } from './types';

export const VIEW_DEDUPE_WINDOW_MS = 24 * 60 * 60 * 1000;

export function shouldCountVideoView(
  lastViewedAtIso: string | null | undefined,
  nowMs = Date.now(),
  windowMs = VIEW_DEDUPE_WINDOW_MS,
): boolean {
  if (!lastViewedAtIso) return true;
  const lastMs = Date.parse(lastViewedAtIso);
  if (!Number.isFinite(lastMs)) return true;
  return nowMs - lastMs >= windowMs;
}

export function computeAccountAgeBadge(
  createdAtIso: string | null | undefined,
  nowMs = Date.now(),
): AccountAgeBadge {
  const joinedAt = createdAtIso && Number.isFinite(Date.parse(createdAtIso))
    ? new Date(createdAtIso).toISOString()
    : new Date(nowMs).toISOString();
  const daysOld = Math.max(0, Math.floor((nowMs - Date.parse(joinedAt)) / 86_400_000));

  if (daysOld >= 730) {
    const years = Math.floor(daysOld / 365);
    return {
      id: 'multi_year',
      label: `${years}+ Year Legend`,
      shortLabel: `${years}y+`,
      daysOld,
      colorHex: '#F59E0B',
      iconKey: 'crown',
      joinedAt,
    };
  }
  if (daysOld >= 365) {
    return {
      id: 'year',
      label: '1 Year Pioneer',
      shortLabel: '1y',
      daysOld,
      colorHex: '#F59E0B',
      iconKey: 'crown',
      joinedAt,
    };
  }
  if (daysOld >= 180) {
    return {
      id: 'half_year',
      label: '6+ Months Veteran',
      shortLabel: '6m+',
      daysOld,
      colorHex: '#00CFFF',
      iconKey: 'award',
      joinedAt,
    };
  }
  if (daysOld >= 90) {
    return {
      id: 'quarter',
      label: '3+ Months Trusted',
      shortLabel: '3m+',
      daysOld,
      colorHex: '#38BDF8',
      iconKey: 'shield',
      joinedAt,
    };
  }
  if (daysOld >= 30) {
    return {
      id: 'month',
      label: '1+ Month Regular',
      shortLabel: '1m+',
      daysOld,
      colorHex: '#60A5FA',
      iconKey: 'calendar',
      joinedAt,
    };
  }
  if (daysOld >= 7) {
    const weeks = Math.floor(daysOld / 7);
    return {
      id: 'week',
      label: `${weeks}w+ Member`,
      shortLabel: `${weeks}w`,
      daysOld,
      colorHex: '#34D399',
      iconKey: 'clock',
      joinedAt,
    };
  }
  return {
    id: 'newcomer',
    label: 'Newcomer',
    shortLabel: 'New',
    daysOld,
    colorHex: '#94A3B8',
    iconKey: 'sparkles',
    joinedAt,
  };
}

export interface HopPetSpeciesMeta {
  id: HopPetSpecies;
  label: string;
  tagline: string;
  accentHex: string;
  bgFrom: string;
  bgTo: string;
  favoriteFood: string;
  trait: string;
}

export const HOP_PET_SPECIES_LIST: HopPetSpeciesMeta[] = [
  {
    id: 'hopfox',
    label: 'HopFox',
    tagline: 'Playful spark that thrives on daily chats and quick replies.',
    accentHex: '#FF8A3D',
    bgFrom: '#2C1810',
    bgTo: '#592914',
    favoriteFood: 'Solar Berries',
    trait: 'Chatty & Loyal',
  },
  {
    id: 'pulsecat',
    label: 'PulseCat',
    tagline: 'Chill rhythm buddy that purrs louder with every streak day.',
    accentHex: '#00CFFF',
    bgFrom: '#0B2338',
    bgTo: '#133C5E',
    favoriteFood: 'Neon Tuna',
    trait: 'Smooth & Curious',
  },
  {
    id: 'bytebunny',
    label: 'ByteBunny',
    tagline: 'Bouncy editor pal energized by constructive comments & kudos.',
    accentHex: '#A78BFA',
    bgFrom: '#1E1538',
    bgTo: '#35225F',
    favoriteFood: 'Pixel Carrots',
    trait: 'Energetic & Kind',
  },
  {
    id: 'glowowl',
    label: 'GlowOwl',
    tagline: 'Night-shift companion that watches late-night creative loops.',
    accentHex: '#34D399',
    bgFrom: '#0B2922',
    bgTo: '#134A3B',
    favoriteFood: 'Starlight Seeds',
    trait: 'Wise & Steady',
  },
];

export interface HopPetStageMeta {
  id: HopPetStageId;
  label: string;
  minXp: number;
  description: string;
}

export const HOP_PET_STAGES: HopPetStageMeta[] = [
  { id: 'egg', label: 'Spark Egg', minXp: 0, description: 'Keep chatting daily to crack the shell!' },
  { id: 'hatchling', label: 'Hatchling', minXp: 40, description: 'Freshly hatched and eager for daily care.' },
  { id: 'buddy', label: 'Daily Buddy', minXp: 120, description: 'Growing stronger from your real conversations.' },
  { id: 'companion', label: 'True Companion', minXp: 260, description: 'Radiant bond forged across weeks of check-ins.' },
  { id: 'legend', label: 'Hop Legend', minXp: 500, description: 'Fully evolved sapphire guardian!' },
];

export function computePetLevelAndStage(xp: number): {
  level: number;
  stage: HopPetStageMeta;
  nextStage: HopPetStageMeta | null;
  progressPct: number;
  xpIntoLevel: number;
  xpForNextLevel: number;
} {
  const safeXp = Math.max(0, Math.floor(Number(xp) || 0));
  const level = Math.floor(safeXp / 50) + 1;
  const xpIntoLevel = safeXp % 50;
  const xpForNextLevel = 50;

  let stage = HOP_PET_STAGES[0];
  let nextStage: HopPetStageMeta | null = HOP_PET_STAGES[1] || null;
  for (let i = 0; i < HOP_PET_STAGES.length; i += 1) {
    if (safeXp >= HOP_PET_STAGES[i].minXp) {
      stage = HOP_PET_STAGES[i];
      nextStage = HOP_PET_STAGES[i + 1] || null;
    }
  }
  const progressPct = nextStage
    ? Math.min(
        100,
        Math.round(((safeXp - stage.minXp) / Math.max(1, nextStage.minXp - stage.minXp)) * 100),
      )
    : 100;

  return { level, stage, nextStage, progressPct, xpIntoLevel, xpForNextLevel };
}

export function sanitizePetName(raw: unknown): { ok: true; name: string } | { ok: false; error: string } {
  const cleaned = String(raw ?? '')
    .replace(/\s+/g, ' ')
    .replace(/[<>]/g, '')
    .trim();
  if (cleaned.length < 2) {
    return { ok: false, error: 'Pet name must be at least 2 characters.' };
  }
  if (cleaned.length > 24) {
    return { ok: false, error: 'Pet name must be 24 characters or fewer.' };
  }
  return { ok: true, name: cleaned };
}

export const PET_DAILY_REWARDS = {
  feedXp: 15,
  playXp: 15,
  chatBonusXp: 25,
  hopXpPerFeed: 10,
  hopXpPerPlay: 10,
  hopXpPerChatBonus: 15,
} as const;
