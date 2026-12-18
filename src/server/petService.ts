/**
 * @file src/server/petService.ts
 * @description Server-authoritative HopPets companion engine. Daily care (feed, play)
 * and daily communication growth bonuses (DMs, group room chat, constructive comments)
 * are strictly deduplicated once per local calendar day to prevent XP farming.
 */

import crypto from 'node:crypto';
import {
  HOP_PET_SPECIES_LIST,
  HOP_PET_STAGES,
  PET_DAILY_REWARDS,
  computePetLevelAndStage,
  sanitizePetName,
} from '../shared/companions';
import { getLocalCalendarDay, shiftCalendarDay, validateTimeZone } from '../shared/engagement';
import type { HopPetRecord, HopPetSpecies } from '../shared/types';
import { awardHopXp } from './hopxpService';
import type { StoredDatabase, StoredUser } from './storeCore';

const VALID_SPECIES = new Set<HopPetSpecies>(['hopfox', 'pulsecat', 'bytebunny', 'glowowl']);

function ensurePetsArray(db: StoredDatabase): HopPetRecord[] {
  if (!Array.isArray(db.userPets)) db.userPets = [];
  return db.userPets;
}

function getUserLocalDay(user: StoredUser, now = new Date()): string {
  const tz = validateTimeZone(user.streakTimeZone || 'UTC');
  return getLocalCalendarDay(now, tz);
}

function bumpPetStreak(pet: HopPetRecord, today: string): void {
  if (pet.lastActiveDay === today) return;
  const yesterday = shiftCalendarDay(today, -1);
  if (pet.lastActiveDay === yesterday) {
    pet.dailyStreak = (pet.dailyStreak || 0) + 1;
  } else {
    pet.dailyStreak = 1;
  }
  pet.longestStreak = Math.max(pet.longestStreak || 0, pet.dailyStreak);
  pet.lastActiveDay = today;
}

function addPetXp(pet: HopPetRecord, today: string, action: string, xpDelta: number): void {
  const safeDelta = Math.max(0, Math.min(50, Math.round(xpDelta)));
  if (safeDelta <= 0) return;
  pet.xp = Math.max(0, (pet.xp || 0) + safeDelta);
  const progress = computePetLevelAndStage(pet.xp);
  pet.level = progress.level;
  pet.stageId = progress.stage.id;
  pet.happiness = Math.min(100, Math.max(10, (pet.happiness || 70) + 12));
  pet.updatedAt = new Date().toISOString();
  bumpPetStreak(pet, today);
  if (!Array.isArray(pet.history)) pet.history = [];
  pet.history.unshift({ date: today, action, xpDelta: safeDelta });
  if (pet.history.length > 30) pet.history.length = 30;
}

export function getUserPet(db: StoredDatabase, userId: string): HopPetRecord | null {
  const list = ensurePetsArray(db);
  return list.find((p) => p.userId === userId) || null;
}

export function buildPetSummary(db: StoredDatabase, user: StoredUser) {
  const pet = getUserPet(db, user.id);
  const todayKey = getUserLocalDay(user);
  return {
    pet,
    speciesList: HOP_PET_SPECIES_LIST,
    stages: HOP_PET_STAGES,
    todayKey,
    progress: pet ? computePetLevelAndStage(pet.xp) : null,
    canFeedToday: Boolean(pet && pet.lastFedDay !== todayKey),
    canPlayToday: Boolean(pet && pet.lastPlayedDay !== todayKey),
    gotChatBonusToday: Boolean(pet && pet.lastChatBonusDay === todayKey),
  };
}

export function adoptOrUpdatePet(
  db: StoredDatabase,
  user: StoredUser,
  input: { name?: unknown; species?: unknown },
): { ok: true; pet: HopPetRecord; created: boolean } | { ok: false; error: string; status: number } {
  const list = ensurePetsArray(db);
  let existing = list.find((p) => p.userId === user.id) || null;

  const rawSpecies = String(input.species || '').trim().toLowerCase() as HopPetSpecies;
  const species: HopPetSpecies = VALID_SPECIES.has(rawSpecies)
    ? rawSpecies
    : existing?.species || 'hopfox';

  if (existing && input.name === undefined) {
    existing.species = species;
    existing.updatedAt = new Date().toISOString();
    return { ok: true, pet: existing, created: false };
  }

  const nameRes = sanitizePetName(input.name ?? existing?.name ?? '');
  if (!nameRes.ok) {
    return { ok: false, error: nameRes.error, status: 400 };
  }

  const nowIso = new Date().toISOString();
  if (existing) {
    existing.name = nameRes.name;
    existing.species = species;
    existing.updatedAt = nowIso;
    return { ok: true, pet: existing, created: false };
  }

  const pet: HopPetRecord = {
    id: `pet_${crypto.randomBytes(6).toString('hex')}`,
    userId: user.id,
    name: nameRes.name,
    species,
    xp: 0,
    level: 1,
    stageId: 'egg',
    happiness: 80,
    dailyStreak: 0,
    longestStreak: 0,
    lastActiveDay: null,
    lastFedDay: null,
    lastPlayedDay: null,
    lastChatBonusDay: null,
    totalMessagesFed: 0,
    adoptedAt: nowIso,
    updatedAt: nowIso,
    history: [{ date: getUserLocalDay(user), action: 'Adopted your HopPet!', xpDelta: 0 }],
  };
  list.push(pet);
  return { ok: true, pet, created: true };
}

export function performDailyPetCare(
  db: StoredDatabase,
  user: StoredUser,
  action: 'feed' | 'play',
):
  | { ok: true; pet: HopPetRecord; xpAwarded: number; hopXpAwarded: number }
  | { ok: false; error: string; status: number } {
  const pet = getUserPet(db, user.id);
  if (!pet) {
    return { ok: false, error: 'Adopt a HopPet first before caring for it.', status: 404 };
  }
  const today = getUserLocalDay(user);

  if (action === 'feed') {
    if (pet.lastFedDay === today) {
      return { ok: false, error: `${pet.name} has already been fed today. Come back tomorrow!`, status: 409 };
    }
    pet.lastFedDay = today;
    addPetXp(pet, today, `Fed ${pet.name}`, PET_DAILY_REWARDS.feedXp);
    const tx = awardHopXp(db, {
      userId: user.id,
      ruleKey: 'collaboration_action',
      reason: `Fed HopPet ${pet.name}`,
      referenceId: pet.id,
      dedupeKey: `pet_feed:${user.id}:${today}`,
      customXpDelta: PET_DAILY_REWARDS.hopXpPerFeed,
    });
    return {
      ok: true,
      pet,
      xpAwarded: PET_DAILY_REWARDS.feedXp,
      hopXpAwarded: tx?.xpDelta || 0,
    };
  }

  if (pet.lastPlayedDay === today) {
    return { ok: false, error: `${pet.name} already played today. Check in tomorrow!`, status: 409 };
  }
  pet.lastPlayedDay = today;
  addPetXp(pet, today, `Played with ${pet.name}`, PET_DAILY_REWARDS.playXp);
  const tx = awardHopXp(db, {
    userId: user.id,
    ruleKey: 'collaboration_action',
    reason: `Played with HopPet ${pet.name}`,
    referenceId: pet.id,
    dedupeKey: `pet_play:${user.id}:${today}`,
    customXpDelta: PET_DAILY_REWARDS.hopXpPerPlay,
  });
  return {
    ok: true,
    pet,
    xpAwarded: PET_DAILY_REWARDS.playXp,
    hopXpAwarded: tx?.xpDelta || 0,
  };
}

/**
 * Awards a once-per-day growth boost to the user's HopPet when they genuinely
 * communicate with someone else (DM, group room chat, or comment on another creator's video).
 */
export function awardDailyPetChatBonus(
  db: StoredDatabase,
  user: StoredUser,
  sourceLabel: string,
): boolean {
  const pet = getUserPet(db, user.id);
  if (!pet) return false;
  const today = getUserLocalDay(user);
  pet.totalMessagesFed = (pet.totalMessagesFed || 0) + 1;
  pet.updatedAt = new Date().toISOString();
  if (pet.lastChatBonusDay === today) {
    return false;
  }
  pet.lastChatBonusDay = today;
  addPetXp(pet, today, `Daily chat bonus (${sourceLabel})`, PET_DAILY_REWARDS.chatBonusXp);
  awardHopXp(db, {
    userId: user.id,
    ruleKey: 'collaboration_action',
    reason: `Daily communication grew ${pet.name}`,
    referenceId: pet.id,
    dedupeKey: `pet_chat:${user.id}:${today}`,
    customXpDelta: PET_DAILY_REWARDS.hopXpPerChatBonus,
  });
  return true;
}
