/**
 * @file src/server/hopxpService.ts
 * @description Server-authoritative HopXP progression engine, idempotent XP awards,
 * and automatic 5-category achievement evaluation. Never trusts client XP mutations.
 */

import crypto from 'node:crypto';
import {
  HOPPIC_ACHIEVEMENTS,
  HOPXP_RULES,
  canAwardRuleToday,
  computeLevelFromXp,
  mergeUserAchievements,
} from '../shared/hopxp';
import { computeMutualFriendIds } from '../shared/messaging';
import type {
  HopXpProfileSummary,
  HopXpRuleKey,
  HopXpTransactionRecord,
} from '../shared/types';
import type { StoredDatabase, StoredUser } from './storeCore';

function ensureHopXpArrays(db: StoredDatabase, user: StoredUser): void {
  if (!Array.isArray(db.xpTransactions)) db.xpTransactions = [];
  if (!Array.isArray(db.userAchievements)) db.userAchievements = [];
  if (typeof user.xpTotal !== 'number' || user.xpTotal < 0) user.xpTotal = 0;
  if (typeof user.xpLevel !== 'number' || user.xpLevel < 1) user.xpLevel = 1;
  if (!Array.isArray(user.featuredAchievementIds)) user.featuredAchievementIds = [];
}

function insertXpTransaction(
  db: StoredDatabase,
  user: StoredUser,
  params: {
    ruleKey: HopXpRuleKey;
    xpDelta: number;
    reason: string;
    referenceId: string | null;
    dedupeKey: string;
  },
): HopXpTransactionRecord | null {
  ensureHopXpArrays(db, user);
  if (params.xpDelta <= 0) return null;
  if (db.xpTransactions!.some((t) => t.dedupeKey === params.dedupeKey)) {
    return null;
  }
  const now = new Date().toISOString();
  const tx: HopXpTransactionRecord = {
    id: `xp_${crypto.randomBytes(6).toString('hex')}`,
    userId: user.id,
    ruleKey: params.ruleKey,
    xpDelta: params.xpDelta,
    reason: params.reason,
    referenceId: params.referenceId,
    dedupeKey: params.dedupeKey,
    createdAt: now,
  };
  db.xpTransactions!.unshift(tx);
  if (db.xpTransactions!.length > 5000) {
    db.xpTransactions!.length = 5000;
  }
  user.xpTotal = (user.xpTotal || 0) + params.xpDelta;
  const lvl = computeLevelFromXp(user.xpTotal, user.xpLevel || 1);
  user.xpLevel = lvl.level;
  return tx;
}

export function syncUserAchievements(db: StoredDatabase, userId: string): void {
  const user = db.users.find((u) => u.id === userId);
  if (!user || user.accountState === 'suspended' || Boolean(user.deletionScheduledAt)) return;
  ensureHopXpArrays(db, user);

  const userVideos = db.videos.filter(
    (v) => v.creatorId === user.id && v.rightsBasis !== 'authorised_embed' && !v.isArchived,
  );
  const allUserVideoIds = new Set(db.videos.filter((v) => v.creatorId === user.id).map((v) => v.id));
  const distinctLikersCount = new Set(
    db.videoLikes
      .filter((l) => allUserVideoIds.has(l.videoId) && l.userId !== user.id)
      .map((l) => l.userId),
  ).size;

  const constructiveCommentVideos = new Set(
    db.comments
      .filter((c) => {
        if (c.authorId !== user.id) return false;
        const vid = db.videos.find((v) => v.id === c.videoId);
        return Boolean(vid && vid.creatorId !== user.id && c.body.trim().length >= 12);
      })
      .map((c) => c.videoId),
  ).size;

  const communityCount = db.groupMemberships.filter((m) => m.userId === user.id).length;
  const mutualFriendsCount = computeMutualFriendIds(db.follows, user.id).length;
  const savesCount = db.videoSaves.filter((s) => s.userId === user.id).length;
  const profileComplete =
    user.displayName.trim().length >= 2 &&
    (user.bio.trim().length >= 8 || Boolean(user.avatarUrl));
  const activeXpDays = new Set(
    (db.xpTransactions || [])
      .filter((t) => t.userId === user.id)
      .map((t) => t.createdAt.slice(0, 10)),
  ).size;

  const progressMap: Record<string, number> = {
    ach_first_edit: userVideos.length,
    ach_prolific_editor: userVideos.length,
    ach_profile_ready: profileComplete ? 1 : 0,
    ach_constructive_voice: constructiveCommentVideos,
    ach_community_builder: communityCount,
    ach_mutual_ally: mutualFriendsCount,
    ach_topic_explorer: savesCount,
    ach_crowd_applause: distinctLikersCount,
    ach_steady_spark: Math.max(activeXpDays, (user.xpTotal || 0) > 0 ? 1 : 0),
    ach_dedicated_creator: computeLevelFromXp(user.xpTotal || 0, user.xpLevel || 1).level,
  };

  const now = new Date().toISOString();
  for (const def of HOPPIC_ACHIEVEMENTS) {
    const rawProgress = Math.max(0, Math.min(def.targetProgress, progressMap[def.id] || 0));
    let state = db.userAchievements!.find(
      (s) => s.userId === user.id && s.achievementId === def.id,
    );
    let newlyUnlocked = false;
    if (!state) {
      newlyUnlocked = rawProgress >= def.targetProgress;
      state = {
        userId: user.id,
        achievementId: def.id,
        progress: rawProgress,
        unlockedAt: newlyUnlocked ? now : null,
      };
      db.userAchievements!.push(state);
    } else {
      state.progress = Math.max(state.progress, rawProgress);
      if (!state.unlockedAt && state.progress >= def.targetProgress) {
        state.unlockedAt = now;
        newlyUnlocked = true;
      }
    }

    if (state.unlockedAt) {
      if (
        newlyUnlocked &&
        user.featuredAchievementIds!.length < 3 &&
        !user.featuredAchievementIds!.includes(def.id)
      ) {
        user.featuredAchievementIds!.push(def.id);
      }
      if (def.xpReward > 0) {
        insertXpTransaction(db, user, {
          ruleKey: 'creator_milestone',
          xpDelta: def.xpReward,
          reason: `Achievement unlocked: ${def.name}`,
          referenceId: def.id,
          dedupeKey: `ach_unlock:${user.id}:${def.id}`,
        });
      }
    }
  }
}

export function awardHopXp(
  db: StoredDatabase,
  params: {
    userId: string;
    ruleKey: HopXpRuleKey;
    reason?: string;
    referenceId?: string | null;
    dedupeKey: string;
    customXpDelta?: number;
  },
): HopXpTransactionRecord | null {
  const user = db.users.find((u) => u.id === params.userId);
  if (!user || user.accountState === 'suspended' || Boolean(user.deletionScheduledAt)) {
    return null;
  }
  ensureHopXpArrays(db, user);

  const rule = HOPXP_RULES[params.ruleKey];
  if (!rule) return null;

  const todayPrefix = new Date().toISOString().slice(0, 10);
  if (!canAwardRuleToday(db.xpTransactions!, user.id, params.ruleKey, todayPrefix)) {
    // Still sync milestone/achievement progress even if daily XP cap was hit
    syncUserAchievements(db, user.id);
    return null;
  }

  const delta =
    typeof params.customXpDelta === 'number' && params.customXpDelta > 0
      ? Math.min(200, Math.round(params.customXpDelta))
      : rule.xpAmount;

  const tx = insertXpTransaction(db, user, {
    ruleKey: params.ruleKey,
    xpDelta: delta,
    reason: params.reason || rule.label,
    referenceId: params.referenceId ?? null,
    dedupeKey: params.dedupeKey,
  });
  syncUserAchievements(db, user.id);
  return tx;
}

export function buildHopXpProfileSummary(
  db: StoredDatabase,
  user: StoredUser,
  includePrivateHistory: boolean,
): HopXpProfileSummary {
  syncUserAchievements(db, user.id);
  const xpTotal = typeof user.xpTotal === 'number' ? user.xpTotal : 0;
  const lvl = computeLevelFromXp(xpTotal, user.xpLevel || 1);
  user.xpLevel = lvl.level;

  const achievements = mergeUserAchievements(
    user.id,
    db.userAchievements || [],
    user.featuredAchievementIds || [],
  );

  const recentTransactions = includePrivateHistory
    ? (db.xpTransactions || []).filter((t) => t.userId === user.id).slice(0, 60)
    : [];

  const dismissed = typeof user.dismissedMilestoneLevel === 'number' ? user.dismissedMilestoneLevel : 1;
  const latestMilestoneLevel =
    includePrivateHistory && lvl.level > 1 && lvl.level > dismissed ? lvl.level : null;

  return {
    userId: user.id,
    xpTotal,
    level: lvl.level,
    currentLevelXp: lvl.currentLevelXp,
    nextLevelXp: lvl.nextLevelXp,
    progressPct: lvl.progressPct,
    xpIntoLevel: lvl.xpIntoLevel,
    xpNeededForNext: lvl.xpNeededForNext,
    featuredAchievementIds: (user.featuredAchievementIds || []).filter((id) =>
      achievements.some((a) => a.id === id && a.unlocked),
    ),
    achievements,
    recentTransactions,
    rules: Object.values(HOPXP_RULES),
    latestMilestoneLevel,
  };
}
