/**
 * @file src/server/engagementService.ts
 * @description Server-authoritative services for Engagement Segments 2–10:
 * HopStreaks, HopEvolution, Live Reactions & Interactive Polls, HopChallenges,
 * HopTogether Collaborations & Shared Drafts, HopMoments, HopCollections,
 * Trending Now & HopRadar, and Community Rooms & Live Events.
 */

import crypto from 'node:crypto';
import {
  CONTENT_REACTION_TYPES,
  CREATOR_KUDOS_TYPES,
  HOP_EVOLUTION_COSMETICS,
  HOP_EVOLUTION_STAGES,
  HOP_QUEST_DEFINITIONS,
  HOP_STREAK_MILESTONES,
  MAX_STREAK_FREEZES,
  buildEmptyKudosSummary,
  buildEmptyReactionSummary,
  buildWrappedFunFacts,
  computeCreatorArchetype,
  computeEvolutionSignalBreakdown,
  computeSharedFriendStreakDays,
  computeStreakMetrics,
  computeWrappedPercentileLabel,
  createDefaultNotificationPreferences,
  formatPeakHourLabel,
  getLocalCalendarDay,
  getUnlockedCosmeticIdsForStage,
  getWeeklyCalendarKey,
  isPollOpen,
  resolveEvolutionStage,
  scoreTrendingVideo,
  shiftCalendarDay,
  stageOrderForId,
  validateTimeZone,
} from '../shared/engagement';
import { isConstructiveCommentBody } from '../shared/hopxp';
import { computeMutualFriendIds } from '../shared/messaging';
import { hasStaffConsoleAccess } from '../shared/security';
import type {
  ChallengeStatus,
  CommunityGroupRecord,
  CommunityLeaderboardBundle,
  CommunityRoomMessageRecord,
  ContentReactionSummary,
  ContentReactionType,
  CreatorKudosSummary,
  CreatorKudosType,
  GroupEventRecord,
  HopChallengeEntry,
  HopChallengeRecord,
  HopCollectionItemResolved,
  HopCollectionRecord,
  HopEvolutionSummary,
  HopMomentRecord,
  HopQuestRecord,
  HopQuestsSummary,
  HopRadarCommunityItem,
  HopRadarCreatorItem,
  HopStreakSummary,
  InteractivePollRecord,
  LeaderboardEntry,
  ReactionTargetType,
  SharedDraftProject,
  UserActivityItem,
  UserWrappedCounters,
  VideoRecord,
  WrappedYearSummary,
} from '../shared/types';
import { awardHopXp, syncUserAchievements } from './hopxpService';
import { publishRealtimeToUsers } from './realtimeHub';
import { addAuditLog, toPublicUser, type StoredDatabase, type StoredUser } from './storeCore';

function ensureEngagementArrays(db: StoredDatabase): void {
  if (!Array.isArray(db.streakDays)) db.streakDays = [];
  if (!Array.isArray(db.contentReactions)) db.contentReactions = [];
  if (!Array.isArray(db.interactivePolls)) db.interactivePolls = [];
  if (!Array.isArray(db.interactivePollVotes)) db.interactivePollVotes = [];
  if (!Array.isArray(db.challenges)) db.challenges = [];
  if (!Array.isArray(db.challengeEntries)) db.challengeEntries = [];
  if (!Array.isArray(db.challengeVotes)) db.challengeVotes = [];
  if (!Array.isArray(db.collaborationInvites)) db.collaborationInvites = [];
  if (!Array.isArray(db.sharedDrafts)) db.sharedDrafts = [];
  if (!Array.isArray(db.moments)) db.moments = [];
  if (!Array.isArray(db.collections)) db.collections = [];
  if (!Array.isArray(db.roomMessages)) db.roomMessages = [];
  if (!Array.isArray(db.eventReminders)) db.eventReminders = [];
  if (!Array.isArray(db.creatorKudos)) db.creatorKudos = [];
  if (!Array.isArray(db.claimedQuests)) db.claimedQuests = [];
  if (!db.questDailyProgress || typeof db.questDailyProgress !== 'object') {
    db.questDailyProgress = {};
  }
  if (!db.userWrappedCounters || typeof db.userWrappedCounters !== 'object') {
    db.userWrappedCounters = {};
  }
}

export function isBlockedBetween(a: StoredUser | null | undefined, b: StoredUser | null | undefined): boolean {
  if (!a || !b) return false;
  return (
    (a.blockedUserIds || []).includes(b.id) ||
    (b.blockedUserIds || []).includes(a.id)
  );
}

export function pushActivityEntry(
  db: StoredDatabase,
  entry: Omit<UserActivityItem, 'id' | 'createdAt'>,
): void {
  db.activities.unshift({
    id: `act_${crypto.randomBytes(6).toString('hex')}`,
    ...entry,
    createdAt: new Date().toISOString(),
  });
  if (db.activities.length > 2500) {
    db.activities.length = 2500;
  }
}

// ============================================================================
// SEGMENT 2 — HOPSTREAKS
// ============================================================================

export function recordDailyStreakActivity(
  db: StoredDatabase,
  userId: string,
  sourceAction: string,
  explicitTimeZone?: string | null,
): { recorded: boolean; localDay: string } {
  ensureEngagementArrays(db);
  const user = db.users.find((u) => u.id === userId);
  if (!user || user.accountState === 'suspended' || Boolean(user.deletionScheduledAt)) {
    return { recorded: false, localDay: getLocalCalendarDay(new Date(), 'UTC') };
  }
  const tz = validateTimeZone(explicitTimeZone || user.streakTimeZone || 'UTC');
  user.streakTimeZone = tz;
  const localDay = getLocalCalendarDay(new Date(), tz);

  const alreadyRecorded = db.streakDays!.some(
    (s) => s.userId === user.id && s.localDay === localDay && s.kind === 'active',
  );
  if (!alreadyRecorded) {
    // Remove any freeze placeholder for today if the user ended up participating today
    db.streakDays = db.streakDays!.filter(
      (s) => !(s.userId === user.id && s.localDay === localDay && s.kind === 'freeze'),
    );
    db.streakDays!.push({
      userId: user.id,
      localDay,
      kind: 'active',
      sourceAction,
      createdAt: new Date().toISOString(),
    });
  }

  // Evaluate milestone XP + non-punitive free freeze recharge on 7/30-day milestones
  const activeDays = db.streakDays!.filter((s) => s.userId === user.id && s.kind === 'active').map((s) => s.localDay);
  const frozenDays = db.streakDays!.filter((s) => s.userId === user.id && s.kind === 'freeze').map((s) => s.localDay);
  const metrics = computeStreakMetrics(activeDays, frozenDays, localDay);

  for (const ms of HOP_STREAK_MILESTONES) {
    if (metrics.currentStreak >= ms.days) {
      const tx = awardHopXp(db, {
        userId: user.id,
        ruleKey: 'creator_milestone',
        reason: `HopStreak ${ms.label} milestone reached (${ms.days} days)`,
        referenceId: ms.id,
        dedupeKey: `streak_ms:${user.id}:${ms.id}`,
        customXpDelta: ms.days >= 30 ? 80 : 35,
      });
      if (tx && (ms.days === 7 || ms.days === 30)) {
        const curFreezes = typeof user.streakAvailableFreezes === 'number' ? user.streakAvailableFreezes : 1;
        user.streakAvailableFreezes = Math.min(MAX_STREAK_FREEZES, curFreezes + 1);
      }
    }
  }

  evaluateAndSyncHopEvolution(db, user);
  return { recorded: !alreadyRecorded, localDay };
}

export function applyStreakFreezeForYesterday(
  db: StoredDatabase,
  user: StoredUser,
): { ok: boolean; reason?: string; frozenDay?: string } {
  ensureEngagementArrays(db);
  const available = typeof user.streakAvailableFreezes === 'number' ? user.streakAvailableFreezes : 1;
  if (available <= 0) {
    return { ok: false, reason: 'You have used all available free streak freezes for now. Complete a 7-day rhythm to recharge one.' };
  }
  const tz = validateTimeZone(user.streakTimeZone || 'UTC');
  const todayLocalDay = getLocalCalendarDay(new Date(), tz);
  const yesterdayLocalDay = shiftCalendarDay(todayLocalDay, -1);

  const hasYesterday = db.streakDays!.some(
    (s) => s.userId === user.id && s.localDay === yesterdayLocalDay,
  );
  if (hasYesterday) {
    return { ok: false, reason: 'Yesterday is already active or covered on your HopStreak calendar.' };
  }

  const dayBeforeYesterday = shiftCalendarDay(todayLocalDay, -2);
  const hadStreakBefore = db.streakDays!.some(
    (s) => s.userId === user.id && s.localDay === dayBeforeYesterday,
  );
  if (!hadStreakBefore) {
    return { ok: false, reason: 'A free streak freeze bridges a single missed day when you were active right before it.' };
  }

  db.streakDays!.push({
    userId: user.id,
    localDay: yesterdayLocalDay,
    kind: 'freeze',
    sourceAction: 'free_streak_freeze',
    createdAt: new Date().toISOString(),
  });
  user.streakAvailableFreezes = Math.max(0, available - 1);
  user.streakUsedFreezesCount = (user.streakUsedFreezesCount || 0) + 1;
  return { ok: true, frozenDay: yesterdayLocalDay };
}

export function buildHopStreakSummary(db: StoredDatabase, user: StoredUser): HopStreakSummary {
  ensureEngagementArrays(db);
  const tz = validateTimeZone(user.streakTimeZone || 'UTC');
  const todayLocalDay = getLocalCalendarDay(new Date(), tz);

  const activeDaysRaw = db.streakDays!
    .filter((s) => s.userId === user.id && s.kind === 'active')
    .map((s) => s.localDay);
  const frozenDaysRaw = db.streakDays!
    .filter((s) => s.userId === user.id && s.kind === 'freeze')
    .map((s) => s.localDay);

  const metrics = computeStreakMetrics(activeDaysRaw, frozenDaysRaw, todayLocalDay);
  const milestones = HOP_STREAK_MILESTONES.map((ms) => ({
    ...ms,
    reached: metrics.longestStreak >= ms.days,
  }));
  const nextMilestone = milestones.find((m) => !m.reached) || null;

  // Mutual-friend streaks strictly opt-in on BOTH sides and exclude blocked users
  const friendStreaks: HopStreakSummary['friendStreaks'] = [];
  if (user.friendStreakOptIn) {
    const mutualIds = computeMutualFriendIds(db.follows, user.id);
    for (const friendId of mutualIds) {
      const friend = db.users.find((u) => u.id === friendId);
      if (!friend || !friend.friendStreakOptIn || friend.accountState === 'suspended' || friend.deletionScheduledAt) {
        continue;
      }
      if (isBlockedBetween(user, friend)) continue;
      const friendActive = db.streakDays!
        .filter((s) => s.userId === friend.id && s.kind === 'active')
        .map((s) => s.localDay);
      const friendFrozen = db.streakDays!
        .filter((s) => s.userId === friend.id && s.kind === 'freeze')
        .map((s) => s.localDay);
      const friendToday = getLocalCalendarDay(new Date(), validateTimeZone(friend.streakTimeZone || 'UTC'));
      const friendMetrics = computeStreakMetrics(friendActive, friendFrozen, friendToday);
      const sharedDays = computeSharedFriendStreakDays(metrics.activeDays, friendMetrics.activeDays, todayLocalDay);
      friendStreaks.push({
        friendId: friend.id,
        username: friend.username,
        displayName: friend.displayName,
        avatarUrl: friend.avatarUrl || '',
        sharedStreakDays: sharedDays,
        friendCurrentStreak: friendMetrics.currentStreak,
        bothOptedIn: true,
      });
    }
  }

  return {
    userId: user.id,
    timeZone: tz,
    todayLocalDay,
    currentStreak: metrics.currentStreak,
    longestStreak: metrics.longestStreak,
    activeToday: metrics.activeToday,
    availableFreezes: typeof user.streakAvailableFreezes === 'number' ? user.streakAvailableFreezes : 1,
    maxFreezes: MAX_STREAK_FREEZES,
    usedFreezesCount: user.streakUsedFreezesCount || 0,
    friendStreakOptIn: Boolean(user.friendStreakOptIn),
    activeDays: metrics.activeDays,
    frozenDays: metrics.frozenDays,
    milestones,
    nextMilestone,
    friendStreaks,
  };
}

// ============================================================================
// SEGMENT 3 — HOPEVOLUTION
// ============================================================================

export function evaluateAndSyncHopEvolution(db: StoredDatabase, user: StoredUser): HopEvolutionSummary {
  ensureEngagementArrays(db);
  syncUserAchievements(db, user.id);

  const originalEditsCount = db.videos.filter(
    (v) => v.creatorId === user.id && v.rightsBasis !== 'authorised_embed' && !v.isArchived,
  ).length;
  const constructiveCommentsCount = db.comments.filter((c) => {
    if (c.authorId !== user.id || !isConstructiveCommentBody(c.body)) return false;
    const vid = db.videos.find((v) => v.id === c.videoId);
    return Boolean(vid && vid.creatorId !== user.id);
  }).length;
  const communityMembershipsCount = db.groupMemberships.filter((m) => m.userId === user.id).length;
  const collaborationsCount =
    db.collaborationInvites!.filter(
      (i) => i.status === 'accepted' && (i.inviterId === user.id || i.inviteeId === user.id),
    ).length +
    db.videos.filter((v) => v.creatorId === user.id && Boolean(v.replyToVideoId)).length;
  const achievementsUnlockedCount = (db.userAchievements || []).filter(
    (a) => a.userId === user.id && Boolean(a.unlockedAt),
  ).length;

  const activeDays = db.streakDays!.filter((s) => s.userId === user.id && s.kind === 'active').map((s) => s.localDay);
  const frozenDays = db.streakDays!.filter((s) => s.userId === user.id && s.kind === 'freeze').map((s) => s.localDay);
  const streakMetrics = computeStreakMetrics(
    activeDays,
    frozenDays,
    getLocalCalendarDay(new Date(), validateTimeZone(user.streakTimeZone || 'UTC')),
  );

  const signals = computeEvolutionSignalBreakdown({
    xpTotal: user.xpTotal || 0,
    originalEditsCount,
    constructiveCommentsCount,
    communityMembershipsCount,
    collaborationsCount,
    achievementsUnlockedCount,
    longestStreak: streakMetrics.longestStreak,
    activeDaysCount: streakMetrics.activeDays.length,
  });

  const floorOrder = stageOrderForId(user.evolutionStageId || 'beginner');
  const resolved = resolveEvolutionStage(signals.totalScore, floorOrder);
  user.evolutionStageId = resolved.stage.id;

  if (!Array.isArray(user.evolutionHistory)) user.evolutionHistory = [];
  if (user.evolutionHistory.length === 0) {
    user.evolutionHistory.push({
      stageId: 'beginner',
      stageName: 'Beginner',
      reachedAt: user.createdAt,
      scoreAtUnlock: 0,
    });
  }
  const now = new Date().toISOString();
  for (const st of HOP_EVOLUTION_STAGES) {
    if (st.order <= resolved.stage.order && !user.evolutionHistory.some((h) => h.stageId === st.id)) {
      user.evolutionHistory.push({
        stageId: st.id,
        stageName: st.name,
        reachedAt: now,
        scoreAtUnlock: signals.totalScore,
      });
    }
  }

  const unlockedIds = getUnlockedCosmeticIdsForStage(resolved.stage.id);
  const unlockedSet = new Set(unlockedIds);

  // Validate currently equipped IDs belong to unlocked free cosmetics
  const equippedFrameId =
    user.equippedEvolutionFrameId && unlockedSet.has(user.equippedEvolutionFrameId)
      ? user.equippedEvolutionFrameId
      : null;
  const equippedEffectId =
    user.equippedEvolutionEffectId && unlockedSet.has(user.equippedEvolutionEffectId)
      ? user.equippedEvolutionEffectId
      : null;
  const equippedBadgeId =
    user.equippedEvolutionBadgeId && unlockedSet.has(user.equippedEvolutionBadgeId)
      ? user.equippedEvolutionBadgeId
      : null;

  return {
    userId: user.id,
    stage: resolved.stage,
    nextStage: resolved.nextStage,
    progressPct: resolved.progressPct,
    signals,
    unlockedCosmeticIds: unlockedIds,
    availableCosmetics: HOP_EVOLUTION_COSMETICS.map((c) => ({
      ...c,
      unlocked: unlockedSet.has(c.id),
    })),
    equippedFrameId,
    equippedEffectId,
    equippedBadgeId,
    historyMarkers: [...user.evolutionHistory].sort((a, b) => a.reachedAt.localeCompare(b.reachedAt)),
    stagesCatalog: HOP_EVOLUTION_STAGES,
  };
}

export function equipEvolutionCosmetic(
  db: StoredDatabase,
  user: StoredUser,
  patch: {
    equippedFrameId?: string | null;
    equippedEffectId?: string | null;
    equippedBadgeId?: string | null;
  },
): { ok: true; summary: HopEvolutionSummary } | { ok: false; status: number; error: string } {
  const summary = evaluateAndSyncHopEvolution(db, user);
  const unlockedSet = new Set(summary.unlockedCosmeticIds);

  const checkCosmetic = (id: string | null | undefined, expectedType: 'frame' | 'effect' | 'badge'): string | null => {
    if (!id) return null;
    const def = HOP_EVOLUTION_COSMETICS.find((c) => c.id === id && c.type === expectedType);
    if (!def) throw new Error('Invalid cosmetic item requested.');
    if (!unlockedSet.has(def.id)) {
      throw new Error(`Unlock ${def.requiredStageId} stage first to equip "${def.name}". All evolution cosmetics are free.`);
    }
    return def.id;
  };

  try {
    if (patch.equippedFrameId !== undefined) {
      user.equippedEvolutionFrameId = checkCosmetic(patch.equippedFrameId, 'frame');
    }
    if (patch.equippedEffectId !== undefined) {
      user.equippedEvolutionEffectId = checkCosmetic(patch.equippedEffectId, 'effect');
    }
    if (patch.equippedBadgeId !== undefined) {
      user.equippedEvolutionBadgeId = checkCosmetic(patch.equippedBadgeId, 'badge');
    }
  } catch (err) {
    return {
      ok: false,
      status: 403,
      error: err instanceof Error ? err.message : 'Unable to equip locked cosmetic.',
    };
  }

  return { ok: true, summary: evaluateAndSyncHopEvolution(db, user) };
}

// ============================================================================
// SEGMENT 4 — LIVE REACTIONS & INTERACTIVE POLLS
// ============================================================================

export function buildReactionSummaryForTarget(
  db: StoredDatabase,
  targetType: ReactionTargetType,
  targetId: string,
  viewerId: string | null,
): ContentReactionSummary {
  ensureEngagementArrays(db);
  const summary = buildEmptyReactionSummary();
  const rows = db.contentReactions!.filter(
    (r) => r.targetType === targetType && r.targetId === targetId,
  );
  const seenUsers = new Set<string>();
  for (const row of rows) {
    if (seenUsers.has(row.userId)) continue;
    seenUsers.add(row.userId);
    summary.counts[row.reactionType] = (summary.counts[row.reactionType] || 0) + 1;
    summary.totalCount += 1;
    if (viewerId && row.userId === viewerId) {
      summary.viewerReaction = row.reactionType;
    }
  }
  return summary;
}

export function setContentReaction(
  db: StoredDatabase,
  user: StoredUser,
  targetType: ReactionTargetType,
  targetId: string,
  reactionType: ContentReactionType | null,
): { ok: true; summary: ContentReactionSummary } | { ok: false; status: number; error: string } {
  ensureEngagementArrays(db);

  if (reactionType !== null && !CONTENT_REACTION_TYPES.includes(reactionType)) {
    return { ok: false, status: 400, error: 'Unsupported reaction type.' };
  }

  // Validate target exists and respects block/visibility
  let ownerUserId: string | null = null;
  if (targetType === 'video') {
    const vid = db.videos.find((v) => v.id === targetId && !v.isArchived);
    if (!vid) return { ok: false, status: 404, error: 'Video not found.' };
    ownerUserId = vid.creatorId;
  } else if (targetType === 'moment') {
    const moment = db.moments!.find((m) => m.id === targetId && Date.parse(m.expiresAt) > Date.now());
    if (!moment) return { ok: false, status: 404, error: 'Moment expired or not found.' };
    ownerUserId = moment.userId;
  } else if (targetType === 'challenge_entry') {
    const entry = db.challengeEntries!.find((e) => e.id === targetId);
    if (!entry) return { ok: false, status: 404, error: 'Challenge entry not found.' };
    ownerUserId = entry.creatorId;
  }

  const owner = ownerUserId ? db.users.find((u) => u.id === ownerUserId) : null;
  if (isBlockedBetween(user, owner)) {
    return { ok: false, status: 403, error: 'Interaction blocked by privacy settings.' };
  }

  const now = new Date().toISOString();
  const existingIdx = db.contentReactions!.findIndex(
    (r) => r.targetType === targetType && r.targetId === targetId && r.userId === user.id,
  );

  if (reactionType === null || (existingIdx >= 0 && db.contentReactions![existingIdx].reactionType === reactionType && reactionType === null)) {
    if (existingIdx >= 0) db.contentReactions!.splice(existingIdx, 1);
  } else if (existingIdx >= 0) {
    db.contentReactions![existingIdx].reactionType = reactionType;
    db.contentReactions![existingIdx].updatedAt = now;
  } else {
    db.contentReactions!.push({
      id: `cr_${crypto.randomBytes(6).toString('hex')}`,
      targetType,
      targetId,
      userId: user.id,
      reactionType,
      createdAt: now,
      updatedAt: now,
    });
  }

  // Keep legacy videoLikes synced when toggling primary video reaction
  if (targetType === 'video') {
    const video = db.videos.find((v) => v.id === targetId);
    if (video) {
      const hasAnyReaction = reactionType !== null;
      const likeIdx = db.videoLikes.findIndex((l) => l.videoId === video.id && l.userId === user.id);
      if (hasAnyReaction && likeIdx < 0) {
        db.videoLikes.push({ userId: user.id, videoId: video.id });
        video.likesCount = db.videoLikes.filter((l) => l.videoId === video.id).length;
        if (video.creatorId !== user.id) {
          awardHopXp(db, {
            userId: video.creatorId,
            ruleKey: 'genuine_like_received',
            reason: `Reaction on "${video.title}"`,
            referenceId: video.id,
            dedupeKey: `like_rx:${video.id}:${user.id}`,
          });
        }
      } else if (!hasAnyReaction && likeIdx >= 0) {
        db.videoLikes.splice(likeIdx, 1);
        video.likesCount = db.videoLikes.filter((l) => l.videoId === video.id).length;
      }
    }
  }

  const summary = buildReactionSummaryForTarget(db, targetType, targetId, user.id);
  return { ok: true, summary };
}

export function buildPollForViewer(
  db: StoredDatabase,
  videoId: string,
  viewerId: string | null,
): InteractivePollRecord | null {
  ensureEngagementArrays(db);
  const poll = db.interactivePolls!.find((p) => p.videoId === videoId);
  if (!poll) return null;

  const votes = db.interactivePollVotes!.filter((v) => v.pollId === poll.id);
  const viewerVote = viewerId ? votes.find((v) => v.userId === viewerId) || null : null;
  const open = isPollOpen(poll);
  const totalVotes = votes.length;
  const canSeeCounts = !open || poll.showResultsBeforeVote || Boolean(viewerVote) || (viewerId !== null && viewerId === poll.creatorId);

  const options = poll.options.map((opt) => {
    const count = votes.filter((v) => v.optionId === opt.id).length;
    return {
      ...opt,
      votesCount: canSeeCounts ? count : 0,
      pct: canSeeCounts && totalVotes > 0 ? Math.round((count / totalVotes) * 100) : 0,
    };
  });

  return {
    ...poll,
    isClosed: !open,
    totalVotes,
    options,
    viewerVotedOptionId: viewerVote ? viewerVote.optionId : null,
  };
}

export function voteInteractivePoll(
  db: StoredDatabase,
  user: StoredUser,
  videoId: string,
  optionId: string,
): { ok: true; poll: InteractivePollRecord } | { ok: false; status: number; error: string } {
  ensureEngagementArrays(db);
  const poll = db.interactivePolls!.find((p) => p.videoId === videoId);
  if (!poll) return { ok: false, status: 404, error: 'Interactive poll not found for this video.' };
  const owner = db.users.find((u) => u.id === poll.creatorId);
  if (isBlockedBetween(user, owner)) {
    return { ok: false, status: 403, error: 'You cannot vote on this creator’s poll.' };
  }
  if (!isPollOpen(poll)) {
    return { ok: false, status: 400, error: 'This poll is already closed.' };
  }
  if (!poll.options.some((o) => o.id === optionId)) {
    return { ok: false, status: 400, error: 'Invalid poll option.' };
  }

  const existing = db.interactivePollVotes!.find(
    (v) => v.pollId === poll.id && v.userId === user.id,
  );
  if (existing) {
    if (!poll.allowVoteChange) {
      return { ok: false, status: 409, error: 'You have already voted in this poll.' };
    }
    existing.optionId = optionId;
    existing.updatedAt = new Date().toISOString();
  } else {
    db.interactivePollVotes!.push({
      pollId: poll.id,
      userId: user.id,
      optionId,
      updatedAt: new Date().toISOString(),
    });
  }

  const updated = buildPollForViewer(db, videoId, user.id)!;
  return { ok: true, poll: updated };
}

export function buildKudosSummaryForVideo(
  db: StoredDatabase,
  videoId: string,
  viewerId: string | null,
): CreatorKudosSummary {
  ensureEngagementArrays(db);
  const summary = buildEmptyKudosSummary();
  const rows = db.creatorKudos!.filter((k) => k.videoId === videoId);
  for (const row of rows) {
    if (CREATOR_KUDOS_TYPES.includes(row.kudosType)) {
      summary.counts[row.kudosType] += 1;
      summary.totalCount += 1;
      if (viewerId && row.giverId === viewerId && !summary.viewerKudos.includes(row.kudosType)) {
        summary.viewerKudos.push(row.kudosType);
      }
    }
  }
  return summary;
}

export function enrichVideoForViewer(
  db: StoredDatabase,
  video: VideoRecord,
  viewerId: string | null,
): VideoRecord {
  ensureEngagementArrays(db);
  const reactionsSummary = buildReactionSummaryForTarget(db, 'video', video.id, viewerId);
  const kudosSummary = buildKudosSummaryForVideo(db, video.id, viewerId);
  const interactivePoll = buildPollForViewer(db, video.id, viewerId);
  const acceptedCollabs = db.collaborationInvites!
    .filter((i) => i.targetType === 'video' && i.targetId === video.id && i.status === 'accepted')
    .map((i) => {
      const cu = db.users.find((u) => u.id === i.inviteeId);
      return {
        userId: i.inviteeId,
        username: cu?.username || i.inviteeUsername,
        displayName: cu?.displayName || i.inviteeDisplayName,
        avatarUrl: cu?.avatarUrl || i.inviteeAvatarUrl || '',
        roleLabel: i.roleLabel || 'Co-Creator',
      };
    });

  let replyToSnapshot = video.replyToSnapshot || null;
  if (video.replyToVideoId && !replyToSnapshot) {
    const parent = db.videos.find((p) => p.id === video.replyToVideoId);
    if (parent && !parent.isArchived) {
      replyToSnapshot = {
        videoId: parent.id,
        title: parent.title,
        creatorId: parent.creatorId,
        creatorUsername: parent.creatorUsername,
        creatorDisplayName: parent.creatorDisplayName,
      };
    }
  }

  return {
    ...video,
    reactionsSummary,
    kudosSummary,
    interactivePoll,
    collaborators: acceptedCollabs.length > 0 ? acceptedCollabs : video.collaborators || [],
    replyToSnapshot,
  };
}

// ============================================================================
// SEGMENT 5 — HOPCHALLENGES
// ============================================================================

export function computeChallengeStatus(ch: HopChallengeRecord, nowMs = Date.now()): ChallengeStatus {
  if (ch.status === 'completed') return 'completed';
  const startMs = Date.parse(ch.startsAt);
  const closeMs = Date.parse(ch.closesAt);
  if (Number.isFinite(closeMs) && nowMs >= closeMs) return 'completed';
  if (Number.isFinite(startMs) && nowMs < startMs) return 'upcoming';
  return 'active';
}

export function listChallengesForViewer(
  db: StoredDatabase,
  viewerId: string | null,
): HopChallengeRecord[] {
  ensureEngagementArrays(db);
  const nowMs = Date.now();
  return db.challenges!
    .map((ch) => {
      const effectiveStatus = computeChallengeStatus(ch, nowMs);
      const entries = db.challengeEntries!.filter((e) => e.challengeId === ch.id);
      const viewerEntry = viewerId ? entries.find((e) => e.creatorId === viewerId) || null : null;
      return {
        ...ch,
        status: effectiveStatus,
        entriesCount: entries.length,
        viewerSubmittedEntryId: viewerEntry ? viewerEntry.id : null,
      };
    })
    .sort((a, b) => {
      if (a.isFeatured !== b.isFeatured) return a.isFeatured ? -1 : 1;
      return b.createdAt.localeCompare(a.createdAt);
    });
}

export function buildChallengeDetail(
  db: StoredDatabase,
  challengeId: string,
  viewer: StoredUser | null,
): { challenge: HopChallengeRecord; entries: HopChallengeEntry[] } | null {
  ensureEngagementArrays(db);
  const found = db.challenges!.find((c) => c.id === challengeId);
  if (!found) return null;
  const challenge = listChallengesForViewer(db, viewer?.id || null).find((c) => c.id === challengeId)!;
  const entries = db.challengeEntries!
    .filter((e) => e.challengeId === challengeId)
    .filter((e) => {
      const creator = db.users.find((u) => u.id === e.creatorId);
      if (!creator || creator.accountState === 'suspended' || creator.deletionScheduledAt) return false;
      if (viewer && isBlockedBetween(viewer, creator)) return false;
      const vid = db.videos.find((v) => v.id === e.videoId);
      return Boolean(vid && !vid.isArchived && vid.visibility === 'public');
    })
    .map((e) => {
      const votesCount = db.challengeVotes!.filter((v) => v.entryId === e.id).length;
      const viewerHasVoted = viewer
        ? db.challengeVotes!.some((v) => v.challengeId === challengeId && v.entryId === e.id && v.userId === viewer.id)
        : false;
      return {
        ...e,
        votesCount,
        viewerHasVoted,
        reactionsSummary: buildReactionSummaryForTarget(db, 'challenge_entry', e.id, viewer?.id || null),
      };
    })
    .sort((a, b) => b.votesCount - a.votesCount || b.createdAt.localeCompare(a.createdAt));

  return { challenge, entries };
}

// ============================================================================
// SEGMENT 7 — HOPMOMENTS
// ============================================================================

export function purgeExpiredMoments(db: StoredDatabase, nowMs = Date.now()): void {
  ensureEngagementArrays(db);
  db.moments = db.moments!.filter((m) => Date.parse(m.expiresAt || '') > nowMs);
  db.statuses = db.statuses.filter((s) => Date.parse(s.expiresAt || '') > nowMs);
}

export function listVisibleMoments(db: StoredDatabase, viewer: StoredUser | null): HopMomentRecord[] {
  purgeExpiredMoments(db);
  const viewerMutuals = viewer ? new Set(computeMutualFriendIds(db.follows, viewer.id)) : new Set<string>();

  return db.moments!
    .filter((m) => {
      const author = db.users.find((u) => u.id === m.userId);
      if (!author || author.accountState === 'suspended' || author.deletionScheduledAt) return false;
      if (viewer && (viewer.mutedUserIds || []).includes(author.id)) return false;
      if (viewer && isBlockedBetween(viewer, author)) return false;
      if (m.audience === 'friends') {
        if (!viewer) return false;
        if (viewer.id !== m.userId && !viewerMutuals.has(m.userId)) return false;
      }
      return true;
    })
    .map((m) => ({
      ...m,
      reactionsSummary: buildReactionSummaryForTarget(db, 'moment', m.id, viewer?.id || null),
    }))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

// ============================================================================
// SEGMENT 8 — HOPCOLLECTIONS
// ============================================================================

export function resolveCollectionForViewer(
  db: StoredDatabase,
  collection: HopCollectionRecord,
  viewer: StoredUser | null,
): HopCollectionRecord | null {
  ensureEngagementArrays(db);
  const owner = db.users.find((u) => u.id === collection.ownerId);
  if (!owner || owner.accountState === 'suspended' || owner.deletionScheduledAt) return null;
  if (viewer && viewer.id !== owner.id && isBlockedBetween(viewer, owner)) return null;

  const isOwner = viewer?.id === collection.ownerId;
  const isStaff = viewer ? hasStaffConsoleAccess(viewer.role, viewer.teams) : false;
  if (collection.visibility === 'private' && !isOwner && !isStaff) {
    return null;
  }

  let autoCover = collection.coverImageUrl || '';
  const items: HopCollectionItemResolved[] = collection.videoIds.map((vidId, idx) => {
    const src = db.videos.find((v) => v.id === vidId);
    const srcCreator = src ? db.users.find((u) => u.id === src.creatorId) : null;
    const isBlockedSrc = viewer && srcCreator ? isBlockedBetween(viewer, srcCreator) : false;
    const isSourcePubliclyVisible =
      Boolean(src) &&
      !src!.isArchived &&
      src!.availabilityStatus !== 'deleted' &&
      !isBlockedSrc &&
      (src!.visibility === 'public' ||
        (viewer && src!.creatorId === viewer.id && collection.visibility === 'private'));

    // Never expose non-public / private source content inside a public collection
    const canExpose =
      Boolean(src) &&
      !src!.isArchived &&
      src!.availabilityStatus !== 'deleted' &&
      !isBlockedSrc &&
      (collection.visibility === 'public'
        ? src!.visibility === 'public'
        : src!.visibility === 'public' || (isOwner && src!.creatorId === owner.id));

    if (!canExpose || !isSourcePubliclyVisible) {
      return {
        videoId: vidId,
        position: idx,
        addedAt: collection.updatedAt,
        available: false,
        unavailableReason: src?.isArchived
          ? 'Video archived or deleted by creator'
          : src && src.visibility !== 'public'
          ? 'Source video is private or restricted'
          : 'Original video is unavailable',
        video: null,
      };
    }

    if (!autoCover && src!.posterUrl) {
      autoCover = src!.posterUrl;
    }

    return {
      videoId: vidId,
      position: idx,
      addedAt: collection.updatedAt,
      available: true,
      unavailableReason: null,
      video: enrichVideoForViewer(db, src!, viewer?.id || null),
    };
  });

  return {
    ...collection,
    coverImageUrl: autoCover,
    itemsCount: collection.videoIds.length,
    items,
  };
}

// ============================================================================
// SEGMENT 9 — TRENDING NOW & HOPRADAR
// ============================================================================

export function buildTrendingNowFeed(
  db: StoredDatabase,
  viewer: StoredUser | null,
  options: { category?: string | null; page?: number; limit?: number },
): { items: VideoRecord[]; total: number; page: number; hasMore: boolean } {
  ensureEngagementArrays(db);
  const nowMs = Date.now();
  const page = Math.max(1, options.page || 1);
  const limit = Math.max(1, Math.min(24, options.limit || 12));
  const category = options.category && options.category !== 'All' ? options.category : null;

  const eligible = db.videos
    .filter((v) => {
      if (v.visibility !== 'public' || v.isArchived || v.processingStatus !== 'ready') return false;
      if (v.availabilityStatus === 'deleted' || v.duplicateFlagged) return false;
      const creator = db.users.find((u) => u.id === v.creatorId);
      if (!creator || creator.accountState === 'suspended' || creator.deletionScheduledAt) return false;
      if (viewer) {
        if (isBlockedBetween(viewer, creator)) return false;
        if ((viewer.mutedUserIds || []).includes(creator.id)) return false;
        if ((viewer.notInterestedVideoIds || []).includes(v.id)) return false;
        if ((viewer.notInterestedCreatorIds || []).includes(creator.id)) return false;
      }
      if (category && v.editCategory !== category && !(v.topics || []).includes(category as never)) {
        return false;
      }
      return true;
    })
    .map((v) => {
      const distinctRx = new Set(
        db.contentReactions!.filter((r) => r.targetType === 'video' && r.targetId === v.id).map((r) => r.userId),
      );
      for (const l of db.videoLikes) {
        if (l.videoId === v.id) distinctRx.add(l.userId);
      }
      const constructiveCommentsCount = db.comments.filter(
        (c) => c.videoId === v.id && c.authorId !== v.creatorId && isConstructiveCommentBody(c.body),
      ).length;
      const savesCount = db.videoSaves.filter((s) => s.videoId === v.id).length;
      const repostsCount = db.videoReposts.filter((r) => r.videoId === v.id).length;
      const score = scoreTrendingVideo(
        v,
        {
          distinctReactionsCount: distinctRx.size,
          constructiveCommentsCount,
          savesCount,
          repostsCount,
        },
        nowMs,
      );
      return { video: v, score };
    })
    .filter((row) => row.score > -100)
    .sort((a, b) => b.score - a.score || b.video.createdAt.localeCompare(a.video.createdAt));

  const start = (page - 1) * limit;
  const slice = eligible.slice(start, start + limit).map((row) => enrichVideoForViewer(db, row.video, viewer?.id || null));
  return {
    items: slice,
    total: eligible.length,
    page,
    hasMore: start + slice.length < eligible.length,
  };
}

export function buildHopRadarDiscovery(
  db: StoredDatabase,
  viewer: StoredUser | null,
  options: { seedOffset?: number; limit?: number },
): {
  creators: HopRadarCreatorItem[];
  communities: HopRadarCommunityItem[];
  explanation: string;
} {
  ensureEngagementArrays(db);
  const offset = Math.max(0, Math.floor(options.seedOffset || 0));
  const limit = Math.max(1, Math.min(12, options.limit || 6));

  const viewerFollowingIds = viewer
    ? new Set(db.follows.filter((f) => f.followerId === viewer.id).map((f) => f.followingId))
    : new Set<string>();

  const candidateCreators = db.users
    .filter((u) => {
      if (u.accountState === 'suspended' || u.deletionScheduledAt || u.deactivatedAt) return false;
      if (viewer && u.id === viewer.id) return false;
      if (viewer && isBlockedBetween(viewer, u)) return false;
      if (viewer && (viewer.mutedUserIds || []).includes(u.id)) return false;
      if (viewer && (viewer.notInterestedCreatorIds || []).includes(u.id)) return false;
      const pubVideos = db.videos.filter((v) => v.creatorId === u.id && v.visibility === 'public' && !v.isArchived);
      return pubVideos.length > 0 || Boolean(u.bio && u.bio.trim().length > 0);
    })
    .map((u) => {
      const originalEdits = db.videos.filter(
        (v) => v.creatorId === u.id && v.visibility === 'public' && !v.isArchived && v.rightsBasis !== 'authorised_embed',
      );
      const stageCfg =
        HOP_EVOLUTION_STAGES.find((s) => s.id === (u.evolutionStageId || 'beginner')) ||
        HOP_EVOLUTION_STAGES[0];
      const rankWeight =
        originalEdits.length * 10 +
        stageCfg.order * 8 +
        (u.creatorStatus === 'approved' ? 6 : 0) +
        (viewerFollowingIds.has(u.id) ? -5 : 4);
      return {
        user: u,
        originalEditsCount: originalEdits.length,
        stageName: stageCfg.name,
        rankWeight,
      };
    })
    .sort((a, b) => b.rankWeight - a.rankWeight || a.user.id.localeCompare(b.user.id));

  // Rotate slice when user clicks Refresh so the same few accounts don't get stuck at position 1
  const rotatedCreators =
    candidateCreators.length > 1
      ? candidateCreators.map((_, idx) => candidateCreators[(idx + offset) % candidateCreators.length])
      : candidateCreators;

  const creators: HopRadarCreatorItem[] = rotatedCreators.slice(0, limit).map((item) => ({
    user: toPublicUser(db, item.user),
    reason:
      item.originalEditsCount > 0
        ? `${item.originalEditsCount} original edit${item.originalEditsCount === 1 ? '' : 's'} · ${item.stageName} creator`
        : `${item.stageName} contributor on HopPic`,
    originalEditsCount: item.originalEditsCount,
    evolutionStageName: item.stageName,
    viewerFollows: viewerFollowingIds.has(item.user.id),
  }));

  const joinedGroupIds = viewer
    ? new Set(db.groupMemberships.filter((m) => m.userId === viewer.id).map((m) => m.groupId))
    : new Set<string>();

  const candidateCommunities = db.groups
    .filter((g) => {
      if (!g.isPublic) return false;
      if (viewer && g.ageCategory === 'adult' && viewer.ageCategory !== 'adult') return false;
      return true;
    })
    .sort((a, b) => b.hypePoints - a.hypePoints || b.memberCount - a.memberCount);

  const rotatedCommunities =
    candidateCommunities.length > 1
      ? candidateCommunities.map((_, idx) => candidateCommunities[(idx + offset) % candidateCommunities.length])
      : candidateCommunities;

  const communities: HopRadarCommunityItem[] = rotatedCommunities.slice(0, limit).map((g) => ({
    group: {
      ...g,
      viewerJoined: joinedGroupIds.has(g.id),
    } as CommunityGroupRecord,
    reason: `${g.memberCount} member${g.memberCount === 1 ? '' : 's'} · ${g.category}`,
  }));

  return {
    creators,
    communities,
    explanation:
      'Ranked from public profile details, original edits, and community activity—never raw views alone or private profile data.',
  };
}

// ============================================================================
// SEGMENT 10 — COMMUNITY ROOMS & LIVE EVENTS
// ============================================================================

export function buildRoomEventPayload(
  db: StoredDatabase,
  ev: GroupEventRecord,
  viewerId: string | null,
): GroupEventRecord {
  ensureEngagementArrays(db);
  const nowMs = Date.now();
  const startMs = Date.parse(ev.startsAt);
  const endsMs = ev.endsAt ? Date.parse(ev.endsAt) : startMs + (ev.durationMinutes || 45) * 60_000;
  let computedStatus: 'scheduled' | 'live' | 'ended' = ev.eventStatus || 'scheduled';
  if (ev.eventStatus !== 'live' && ev.eventStatus !== 'ended') {
    if (Number.isFinite(endsMs) && nowMs >= endsMs) computedStatus = 'ended';
    else if (Number.isFinite(startMs) && nowMs >= startMs) computedStatus = 'live';
    else computedStatus = 'scheduled';
  }
  const rsvps = db.eventRsvps.filter((r) => r.eventId === ev.id);
  const reminders = db.eventReminders!.filter((r) => r.eventId === ev.id);
  return {
    ...ev,
    eventStatus: computedStatus,
    goingCount: rsvps.filter((r) => r.status === 'going').length,
    interestedCount: rsvps.filter((r) => r.status === 'interested').length,
    reminderCount: reminders.length,
    viewerRsvp: viewerId ? rsvps.find((r) => r.userId === viewerId)?.status || null : null,
    viewerReminded: viewerId ? reminders.some((r) => r.userId === viewerId) : false,
  };
}

export function postCommunityRoomMessage(
  db: StoredDatabase,
  sender: StoredUser,
  groupId: string,
  body: string,
): { ok: true; message: CommunityRoomMessageRecord } | { ok: false; status: number; error: string } {
  ensureEngagementArrays(db);
  const group = db.groups.find((g) => g.id === groupId);
  if (!group) return { ok: false, status: 404, error: 'Community room not found.' };

  const membership = db.groupMemberships.find((m) => m.groupId === groupId && m.userId === sender.id);
  if (!membership) {
    return { ok: false, status: 403, error: 'Join this community room before posting messages.' };
  }

  const trimmed = body.trim();
  if (!trimmed || trimmed.length > 2000) {
    return { ok: false, status: 400, error: 'Message must be between 1 and 2,000 characters.' };
  }

  // Rate limit: max 6 messages per 15 seconds per user in a room
  const cutoff = Date.now() - 15_000;
  const recentCount = db.roomMessages!.filter(
    (m) => m.groupId === groupId && m.senderId === sender.id && Date.parse(m.createdAt) >= cutoff,
  ).length;
  if (recentCount >= 6) {
    return { ok: false, status: 429, error: 'Slow down slightly—room rate limit reached.' };
  }

  const msg: CommunityRoomMessageRecord = {
    id: `rmsg_${crypto.randomBytes(6).toString('hex')}`,
    groupId,
    senderId: sender.id,
    senderUsername: sender.username,
    senderDisplayName: sender.displayName,
    senderAvatarUrl: sender.avatarUrl || '',
    senderRole: membership.role,
    body: trimmed,
    createdAt: new Date().toISOString(),
  };
  db.roomMessages!.push(msg);
  if (db.roomMessages!.length > 4000) {
    db.roomMessages = db.roomMessages!.slice(-4000);
  }

  recordDailyStreakActivity(db, sender.id, 'community_room_message');

  const memberIds = db.groupMemberships
    .filter((m) => m.groupId === groupId)
    .map((m) => m.userId);
  publishRealtimeToUsers(memberIds, {
    type: 'room_message',
    payload: { groupId, message: msg },
  });

  return { ok: true, message: msg };
}

export function notifyEventReminder(
  db: StoredDatabase,
  user: StoredUser,
  groupId: string,
  eventId: string,
): { ok: true; reminded: boolean; reminderCount: number } | { ok: false; status: number; error: string } {
  ensureEngagementArrays(db);
  const group = db.groups.find((g) => g.id === groupId);
  const ev = db.events.find((e) => e.id === eventId && e.groupId === groupId);
  if (!group || !ev) return { ok: false, status: 404, error: 'Community event not found.' };
  if (ev.visibility === 'members_only') {
    const isMember = db.groupMemberships.some((m) => m.groupId === groupId && m.userId === user.id);
    if (!isMember) return { ok: false, status: 403, error: 'Join this room to follow members-only events.' };
  }

  const existingIdx = db.eventReminders!.findIndex((r) => r.eventId === eventId && r.userId === user.id);
  let reminded = false;
  if (existingIdx >= 0) {
    db.eventReminders!.splice(existingIdx, 1);
    reminded = false;
  } else {
    db.eventReminders!.push({ eventId, userId: user.id, createdAt: new Date().toISOString() });
    reminded = true;
    const prefs = user.notificationPrefs || createDefaultNotificationPreferences();
    if (prefs.eventReminders) {
      pushActivityEntry(db, {
        userId: user.id,
        kind: 'event_reminder',
        title: `Reminder set: ${ev.title}`,
        detail: `${group.name} · Starts ${new Date(ev.startsAt).toLocaleString()}`,
        targetId: ev.id,
      });
    }
  }
  const reminderCount = db.eventReminders!.filter((r) => r.eventId === eventId).length;
  return { ok: true, reminded, reminderCount };
}

export function recordStaffChallengeAudit(
  db: StoredDatabase,
  actor: StoredUser,
  action: string,
  challengeId: string,
  summary: string,
): void {
  addAuditLog(db, actor.id, actor.username, action, 'challenge', challengeId, summary);
}

// ============================================================================
// SEGMENT 11 — CREATOR KUDOS, QUESTS, YEARLY WRAPPED & LEADERBOARDS
// ============================================================================

export function recordQuestCounter(
  db: StoredDatabase,
  user: StoredUser,
  metric: 'watches' | 'reactions' | 'saves' | 'comments',
  amount = 1,
): void {
  ensureEngagementArrays(db);
  const tz = validateTimeZone(user.streakTimeZone || 'UTC');
  const today = getLocalCalendarDay(new Date(), tz);
  const key = `${user.id}:${today}`;
  const bucket = db.questDailyProgress![key] || {
    watches: 0,
    reactions: 0,
    saves: 0,
    comments: 0,
  };
  bucket[metric] = Math.min(500, (bucket[metric] || 0) + Math.max(0, Math.round(amount)));
  db.questDailyProgress![key] = bucket;

  // Trim old quest buckets to keep store compact
  const keys = Object.keys(db.questDailyProgress!);
  if (keys.length > 2500) {
    for (const k of keys.slice(0, keys.length - 2000)) {
      delete db.questDailyProgress![k];
    }
  }
}

export function toggleCreatorKudos(
  db: StoredDatabase,
  giver: StoredUser,
  videoId: string,
  kudosType: CreatorKudosType,
): { ok: true; awarded: boolean; summary: CreatorKudosSummary } | { ok: false; status: number; error: string } {
  ensureEngagementArrays(db);
  if (!CREATOR_KUDOS_TYPES.includes(kudosType)) {
    return { ok: false, status: 400, error: 'Unsupported Creator Kudos badge.' };
  }
  const video = db.videos.find((v) => v.id === videoId && !v.isArchived);
  if (!video) {
    return { ok: false, status: 404, error: 'Video not found.' };
  }
  const creator = db.users.find((u) => u.id === video.creatorId);
  if (creator && isBlockedBetween(giver, creator)) {
    return { ok: false, status: 403, error: 'Action unavailable between blocked accounts.' };
  }

  const existingIdx = db.creatorKudos!.findIndex(
    (k) => k.videoId === video.id && k.giverId === giver.id && k.kudosType === kudosType,
  );
  let awarded = false;
  if (existingIdx >= 0) {
    db.creatorKudos!.splice(existingIdx, 1);
    awarded = false;
  } else {
    db.creatorKudos!.push({
      id: `kud_${crypto.randomBytes(6).toString('hex')}`,
      videoId: video.id,
      creatorId: video.creatorId,
      giverId: giver.id,
      kudosType,
      createdAt: new Date().toISOString(),
    });
    awarded = true;
    recordQuestCounter(db, giver, 'reactions', 1);
    recordDailyStreakActivity(db, giver.id, 'creator_kudos');
    if (video.creatorId !== giver.id) {
      awardHopXp(db, {
        userId: video.creatorId,
        ruleKey: 'creator_milestone',
        reason: `@${giver.username} sent "${kudosType.replace('_', ' ')}" Kudos on "${video.title}"`,
        referenceId: video.id,
        dedupeKey: `kudos:${video.id}:${giver.id}:${kudosType}`,
        customXpDelta: 12,
      });
      pushActivityEntry(db, {
        userId: video.creatorId,
        kind: 'achievement_unlocked',
        title: `@${giver.username} awarded you Creator Kudos`,
        detail: `${kudosType.replace('_', ' ')} on "${video.title}"`,
        targetId: video.id,
      });
    }
  }
  return {
    ok: true,
    awarded,
    summary: buildKudosSummaryForVideo(db, video.id, giver.id),
  };
}

export function buildUserQuestsSummary(db: StoredDatabase, user: StoredUser): HopQuestsSummary {
  ensureEngagementArrays(db);
  const tz = validateTimeZone(user.streakTimeZone || 'UTC');
  const today = getLocalCalendarDay(new Date(), tz);
  const weekKey = getWeeklyCalendarKey(today);
  const todayBucket = db.questDailyProgress![`${user.id}:${today}`] || {
    watches: 0,
    reactions: 0,
    saves: 0,
    comments: 0,
  };

  // Aggregate weekly counters across the 7 days of the current week
  let weekWatches = 0;
  let weekReactions = 0;
  let weekSaves = 0;
  let weekComments = 0;
  const mondayStr = weekKey.replace(/^week:/, '');
  const weekDaySet = new Set<string>();
  for (let i = 0; i < 7; i += 1) {
    const dayStr = shiftCalendarDay(mondayStr, i);
    weekDaySet.add(dayStr);
    const b = db.questDailyProgress![`${user.id}:${dayStr}`];
    if (b) {
      weekWatches += b.watches || 0;
      weekReactions += b.reactions || 0;
      weekSaves += b.saves || 0;
      weekComments += b.comments || 0;
    }
  }

  const weekActiveStreakDays = (db.streakDays || []).filter(
    (s) => s.userId === user.id && s.kind === 'active' && weekDaySet.has(s.localDay),
  ).length;
  const weeklyEngagements =
    weekReactions +
    weekSaves +
    weekComments +
    (weekWatches > 0 ? Math.min(2, weekWatches) : 0);

  const quests: HopQuestRecord[] = HOP_QUEST_DEFINITIONS.map((def) => {
    const periodKey = def.period === 'daily' ? today : weekKey;
    let progress = 0;
    if (def.id === 'daily_watch_3') progress = todayBucket.watches || 0;
    else if (def.id === 'daily_react_2') progress = todayBucket.reactions || 0;
    else if (def.id === 'daily_save_1') progress = todayBucket.saves || 0;
    else if (def.id === 'daily_comment_1') progress = todayBucket.comments || 0;
    else if (def.id === 'weekly_streak_3') progress = weekActiveStreakDays;
    else if (def.id === 'weekly_engagement_8') progress = weeklyEngagements;

    const clamped = Math.min(def.target, Math.max(0, progress));
    const claimKey = `quest:${user.id}:${def.id}:${periodKey}`;
    const claimed = db.claimedQuests!.some((q) => q.key === claimKey);
    return {
      id: def.id,
      period: def.period,
      title: def.title,
      description: def.description,
      target: def.target,
      progress: clamped,
      completed: clamped >= def.target,
      claimed,
      rewardXp: def.rewardXp,
      rewardLabel: def.rewardLabel,
    };
  });

  const completedCount = quests.filter((q) => q.completed).length;
  const claimedCount = quests.filter((q) => q.claimed).length;
  const totalXpAvailable = quests
    .filter((q) => q.completed && !q.claimed)
    .reduce((sum, q) => sum + q.rewardXp, 0);

  return {
    dailyKey: today,
    weeklyKey: weekKey,
    quests,
    completedCount,
    claimedCount,
    totalXpAvailable,
  };
}

export function claimUserQuestReward(
  db: StoredDatabase,
  user: StoredUser,
  questId: string,
): { ok: true; xpAwarded: number; summary: HopQuestsSummary } | { ok: false; status: number; error: string } {
  ensureEngagementArrays(db);
  const summaryBefore = buildUserQuestsSummary(db, user);
  const targetQuest = summaryBefore.quests.find((q) => q.id === questId);
  if (!targetQuest) {
    return { ok: false, status: 404, error: 'Quest not found.' };
  }
  if (!targetQuest.completed) {
    return { ok: false, status: 400, error: 'Complete this quest requirement before claiming HopXP.' };
  }
  if (targetQuest.claimed) {
    return { ok: false, status: 409, error: 'Quest reward already claimed for this period.' };
  }

  const periodKey = targetQuest.period === 'daily' ? summaryBefore.dailyKey : summaryBefore.weeklyKey;
  const claimKey = `quest:${user.id}:${targetQuest.id}:${periodKey}`;
  db.claimedQuests!.push({
    key: claimKey,
    userId: user.id,
    questId: targetQuest.id,
    xpAwarded: targetQuest.rewardXp,
    claimedAt: new Date().toISOString(),
  });

  awardHopXp(db, {
    userId: user.id,
    ruleKey: 'creator_milestone',
    reason: `Completed HopQuest: ${targetQuest.title}`,
    referenceId: targetQuest.id,
    dedupeKey: claimKey,
    customXpDelta: targetQuest.rewardXp,
  });
  recordDailyStreakActivity(db, user.id, 'quest_claim');
  syncUserAchievements(db, user.id);

  return {
    ok: true,
    xpAwarded: targetQuest.rewardXp,
    summary: buildUserQuestsSummary(db, user),
  };
}

export function recordWrappedWatchEvent(
  db: StoredDatabase,
  user: StoredUser,
  video: VideoRecord,
  watchSeconds = 0,
  isNewView = true,
): void {
  ensureEngagementArrays(db);
  const now = new Date();
  const year = now.getUTCFullYear();
  const key = `${user.id}:${year}`;
  const current: UserWrappedCounters = db.userWrappedCounters![key] || {
    year,
    userId: user.id,
    videosWatched: 0,
    watchSeconds: 0,
    topicCounts: {},
    categoryCounts: {},
    creatorCounts: {},
    soundCounts: {},
    hourCounts: {},
    lastWatchedAt: null,
  };

  if (isNewView) {
    current.videosWatched += 1;
    recordQuestCounter(db, user, 'watches', 1);
    const estSeconds = watchSeconds > 0 ? watchSeconds : Math.max(8, Math.min(45, video.durationSec || 18));
    current.watchSeconds += Math.round(estSeconds);
  } else if (watchSeconds > 0) {
    current.watchSeconds += Math.min(3600, Math.round(watchSeconds));
  }

  for (const t of video.topics || []) {
    current.topicCounts[t] = (current.topicCounts[t] || 0) + 1;
  }
  if (video.editCategory) {
    current.categoryCounts[video.editCategory] = (current.categoryCounts[video.editCategory] || 0) + 1;
  }
  if (video.creatorId && video.creatorId !== user.id) {
    current.creatorCounts[video.creatorId] = (current.creatorCounts[video.creatorId] || 0) + 1;
  }
  if (video.soundTitle) {
    current.soundCounts[video.soundTitle] = (current.soundCounts[video.soundTitle] || 0) + 1;
  }

  const hour = String(now.getHours());
  current.hourCounts[hour] = (current.hourCounts[hour] || 0) + 1;
  current.lastWatchedAt = now.toISOString();
  db.userWrappedCounters![key] = current;
}

export function buildYearlyWrappedForUser(
  db: StoredDatabase,
  user: StoredUser,
  requestedYear?: number,
): WrappedYearSummary {
  ensureEngagementArrays(db);
  const year =
    Number.isInteger(requestedYear) && requestedYear! >= 2024 && requestedYear! <= 2030
      ? requestedYear!
      : new Date().getUTCFullYear();
  const yearPrefix = `${year}-`;
  const counters: UserWrappedCounters | undefined = db.userWrappedCounters![`${user.id}:${year}`];

  const userLikes = db.videoLikes.filter((l) => l.userId === user.id);
  const userSaves = db.videoSaves.filter((s) => s.userId === user.id);
  const userReactions = (db.contentReactions || []).filter(
    (r) => r.userId === user.id && (r.createdAt || '').startsWith(yearPrefix),
  );
  const userKudosGiven = (db.creatorKudos || []).filter(
    (k) => k.giverId === user.id && (k.createdAt || '').startsWith(yearPrefix),
  );
  const userKudosReceived = (db.creatorKudos || []).filter(
    (k) => k.creatorId === user.id && (k.createdAt || '').startsWith(yearPrefix),
  );
  const userComments = db.comments.filter(
    (c) => c.authorId === user.id && (c.createdAt || '').startsWith(yearPrefix),
  );
  const userUploadedVideos = db.videos.filter(
    (v) => v.creatorId === user.id && !v.isArchived && (v.createdAt || '').startsWith(yearPrefix),
  );
  const userUploadedIds = new Set(userUploadedVideos.map((v) => v.id));
  const likesReceived = db.videoLikes.filter((l) => userUploadedIds.has(l.videoId)).length;
  const challengesJoined = (db.challengeEntries || []).filter(
    (e) => e.creatorId === user.id && (e.createdAt || '').startsWith(yearPrefix),
  ).length;

  const activeDaysInYear = (db.streakDays || [])
    .filter((s) => s.userId === user.id && s.kind === 'active' && s.localDay.startsWith(yearPrefix))
    .map((s) => s.localDay);
  const frozenDaysInYear = (db.streakDays || [])
    .filter((s) => s.userId === user.id && s.kind === 'freeze' && s.localDay.startsWith(yearPrefix))
    .map((s) => s.localDay);
  const streakMetrics = computeStreakMetrics(
    activeDaysInYear,
    frozenDaysInYear,
    getLocalCalendarDay(new Date(), user.streakTimeZone || 'UTC'),
  );

  // Merge topic/sound counts from counters + liked/saved videos for rich accurate signal
  const topicCounts: Record<string, number> = { ...(counters?.topicCounts || {}) };
  const categoryCounts: Record<string, number> = { ...(counters?.categoryCounts || {}) };
  const creatorCounts: Record<string, number> = { ...(counters?.creatorCounts || {}) };
  const soundCounts: Record<string, number> = { ...(counters?.soundCounts || {}) };

  const interactedVideoIds = new Set<string>([
    ...userLikes.map((l) => l.videoId),
    ...userSaves.map((s) => s.videoId),
    ...userReactions.filter((r) => r.targetType === 'video').map((r) => r.targetId),
  ]);
  for (const vidId of interactedVideoIds) {
    const v = db.videos.find((x) => x.id === vidId);
    if (!v) continue;
    for (const t of v.topics || []) {
      topicCounts[t] = (topicCounts[t] || 0) + 1;
    }
    if (v.editCategory) {
      categoryCounts[v.editCategory] = (categoryCounts[v.editCategory] || 0) + 1;
    }
    if (v.creatorId !== user.id) {
      creatorCounts[v.creatorId] = (creatorCounts[v.creatorId] || 0) + 1;
    }
    if (v.soundTitle) {
      soundCounts[v.soundTitle] = (soundCounts[v.soundTitle] || 0) + 1;
    }
  }

  const topTopics = Object.entries(topicCounts)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 4)
    .map(([label, count]) => ({ label, count }));
  const topCategories = Object.entries(categoryCounts)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 4)
    .map(([label, count]) => ({ label, count }));

  const topCreatorEntry = Object.entries(creatorCounts).sort((a, b) => b[1] - a[1])[0] || null;
  let topCreator: WrappedYearSummary['topCreator'] = null;
  if (topCreatorEntry) {
    const creatorUser = db.users.find((u) => u.id === topCreatorEntry[0]);
    if (creatorUser) {
      topCreator = {
        userId: creatorUser.id,
        username: creatorUser.username,
        displayName: creatorUser.displayName,
        avatarUrl: creatorUser.avatarUrl || '',
        watchesCount: topCreatorEntry[1],
      };
    }
  }

  const topSoundEntry = Object.entries(soundCounts).sort((a, b) => b[1] - a[1])[0] || null;
  const topSound = topSoundEntry ? { title: topSoundEntry[0], count: topSoundEntry[1] } : null;

  const videosWatched = Math.max(counters?.videosWatched || 0, interactedVideoIds.size);
  const estimatedMinutesWatched = Math.round(
    Math.max(counters?.watchSeconds || 0, videosWatched * 18) / 60,
  );
  const peakHourLabel = formatPeakHourLabel(counters?.hourCounts || {});
  const stage =
    HOP_EVOLUTION_STAGES.find((s) => s.id === (user.evolutionStageId || 'beginner')) ||
    HOP_EVOLUTION_STAGES[0];

  const activityScore =
    videosWatched * 2 +
    userLikes.length * 3 +
    userReactions.length * 3 +
    userKudosGiven.length * 6 +
    userComments.length * 5 +
    userUploadedVideos.length * 20 +
    streakMetrics.longestStreak * 8 +
    challengesJoined * 15;

  const archetype = computeCreatorArchetype({
    videosUploaded: userUploadedVideos.length,
    kudosGiven: userKudosGiven.length,
    reactionsGiven: userReactions.length,
    likesGiven: userLikes.length,
    savesMade: userSaves.length,
    streakLongestDays: streakMetrics.longestStreak,
    challengesJoined,
    commentsPosted: userComments.length,
    videosWatched,
    peakHourLabel,
  });

  const percentileLabel = computeWrappedPercentileLabel(activityScore);
  const funFacts = buildWrappedFunFacts({
    year,
    videosWatched,
    estimatedMinutesWatched,
    kudosGiven: userKudosGiven.length,
    kudosReceived: userKudosReceived.length,
    reactionsGiven: userReactions.length,
    streakLongestDays: streakMetrics.longestStreak,
    topTopic: topTopics[0]?.label || null,
    topSound: topSound?.title || null,
    peakHourLabel,
  });

  return {
    year,
    generatedAt: new Date().toISOString(),
    username: user.username,
    displayName: user.displayName,
    avatarUrl: user.avatarUrl || '',
    hasRealActivity: activityScore > 0 || (user.xpTotal || 0) > 0,
    videosWatched,
    estimatedMinutesWatched,
    topTopics,
    topCategories,
    topCreator,
    topSound,
    likesGiven: userLikes.length,
    savesMade: userSaves.length,
    reactionsGiven: userReactions.length,
    kudosGiven: userKudosGiven.length,
    commentsPosted: userComments.length,
    videosUploaded: userUploadedVideos.length,
    likesReceived,
    kudosReceived: userKudosReceived.length,
    challengesJoined,
    streakLongestDays: streakMetrics.longestStreak,
    streakActiveDaysInYear: activeDaysInYear.length,
    xpTotal: user.xpTotal || 0,
    xpLevel: user.xpLevel || 1,
    evolutionStageName: stage.name,
    peakHourLabel,
    archetype,
    percentileLabel,
    funFacts,
  };
}

export function buildCommunityLeaderboards(db: StoredDatabase): CommunityLeaderboardBundle {
  ensureEngagementArrays(db);
  const eligibleUsers = db.users.filter(
    (u) =>
      u.accountState !== 'suspended' &&
      !u.deletionScheduledAt &&
      !u.deactivatedAt &&
      u.id !== 'usr_external_source_videos',
  );

  const xpLeaders: LeaderboardEntry[] = [...eligibleUsers]
    .sort((a, b) => (b.xpTotal || 0) - (a.xpTotal || 0))
    .slice(0, 10)
    .map((u, idx) => ({
      rank: idx + 1,
      user: toPublicUser(db, u),
      score: u.xpTotal || 0,
      metricLabel: `${(u.xpTotal || 0).toLocaleString()} HopXP`,
    }));

  const streakLeaders: LeaderboardEntry[] = eligibleUsers
    .map((u) => {
      const today = getLocalCalendarDay(new Date(), u.streakTimeZone || 'UTC');
      const active = db.streakDays!.filter((s) => s.userId === u.id && s.kind === 'active').map((s) => s.localDay);
      const frozen = db.streakDays!.filter((s) => s.userId === u.id && s.kind === 'freeze').map((s) => s.localDay);
      const m = computeStreakMetrics(active, frozen, today);
      return { user: u, score: Math.max(m.currentStreak, m.longestStreak) };
    })
    .filter((row) => row.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, 10)
    .map((row, idx) => ({
      rank: idx + 1,
      user: toPublicUser(db, row.user),
      score: row.score,
      metricLabel: `${row.score}d streak`,
    }));

  const kudosCountsByCreator = new Map<string, number>();
  for (const k of db.creatorKudos || []) {
    kudosCountsByCreator.set(k.creatorId, (kudosCountsByCreator.get(k.creatorId) || 0) + 1);
  }
  const kudosLeaders: LeaderboardEntry[] = eligibleUsers
    .map((u) => ({ user: u, score: kudosCountsByCreator.get(u.id) || 0 }))
    .filter((row) => row.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, 10)
    .map((row, idx) => ({
      rank: idx + 1,
      user: toPublicUser(db, row.user),
      score: row.score,
      metricLabel: `${row.score} Kudos`,
    }));

  const challengeVotesByCreator = new Map<string, number>();
  for (const entry of db.challengeEntries || []) {
    const votes = (db.challengeVotes || []).filter((v) => v.entryId === entry.id).length;
    challengeVotesByCreator.set(
      entry.creatorId,
      (challengeVotesByCreator.get(entry.creatorId) || 0) + votes + 1,
    );
  }
  const challengeLeaders: LeaderboardEntry[] = eligibleUsers
    .map((u) => ({ user: u, score: challengeVotesByCreator.get(u.id) || 0 }))
    .filter((row) => row.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, 10)
    .map((row, idx) => ({
      rank: idx + 1,
      user: toPublicUser(db, row.user),
      score: row.score,
      metricLabel: `${row.score} pts`,
    }));

  return { xpLeaders, streakLeaders, kudosLeaders, challengeLeaders };
}

