/**
 * @file src/shared/hopxp.ts
 * @description Server-authoritative HopXP rules, achievable level curve (never regresses),
 * anti-spam safeguards, and multi-category achievement catalog for HopPic.
 */

import type {
  AchievementDefinition,
  HopXpRuleConfig,
  HopXpRuleKey,
  HopXpTransactionRecord,
  UserAchievementProgress,
  UserAchievementState,
} from './types';

export const HOPXP_RULES: Record<HopXpRuleKey, HopXpRuleConfig> = {
  profile_setup: {
    key: 'profile_setup',
    label: 'Profile Customised',
    xpAmount: 45,
    dailyCap: 1,
    description: 'Complete your HopPic profile with display name, bio, or avatar.',
  },
  video_upload: {
    key: 'video_upload',
    label: 'Original Upload Published',
    xpAmount: 60,
    dailyCap: 3,
    description: 'Publish a genuine original video edit or story on HopPic.',
  },
  genuine_like_received: {
    key: 'genuine_like_received',
    label: 'Genuine Engagement Received',
    xpAmount: 10,
    dailyCap: 25,
    description: 'Earn XP when another community member likes your original video.',
  },
  constructive_comment: {
    key: 'constructive_comment',
    label: 'Constructive Comment',
    xpAmount: 12,
    dailyCap: 10,
    description: 'Share thoughtful feedback (12+ chars) on another creator’s video.',
  },
  community_join: {
    key: 'community_join',
    label: 'Community Participation',
    xpAmount: 30,
    dailyCap: 3,
    description: 'Join or host a creator community on HopPic.',
  },
  community_event_rsvp: {
    key: 'community_event_rsvp',
    label: 'Community Meetup RSVP',
    xpAmount: 20,
    dailyCap: 3,
    description: 'RSVP to an upcoming community event.',
  },
  collaboration_action: {
    key: 'collaboration_action',
    label: 'Mutual Creator Connection',
    xpAmount: 35,
    dailyCap: 10,
    description: 'Connect mutually with another creator or co-creator on HopPic.',
  },
  challenge_participation: {
    key: 'challenge_participation',
    label: 'Featured Edit Spotlight',
    xpAmount: 50,
    dailyCap: 2,
    description: 'Submit an edit tagged with a discovery category and original audio.',
  },
  creator_milestone: {
    key: 'creator_milestone',
    label: 'Creator Milestone Unlocked',
    xpAmount: 75,
    dailyCap: null,
    description: 'Reach new HopPic achievement milestones.',
  },
};

/**
 * Achievable progression thresholds: starts welcoming at Level 1 (0 XP) and scales smoothly.
 */
export const LEVEL_XP_THRESHOLDS: number[] = [
  0,     // Level 1
  100,   // Level 2
  240,   // Level 3
  420,   // Level 4
  650,   // Level 5
  930,   // Level 6
  1260,  // Level 7
  1650,  // Level 8
  2100,  // Level 9
  2600,  // Level 10
  3200,  // Level 11
  3900,  // Level 12
  4700,  // Level 13
  5600,  // Level 14
  6600,  // Level 15
];

export function thresholdForLevel(level: number): number {
  const safeLevel = Math.max(1, Math.floor(level));
  if (safeLevel <= LEVEL_XP_THRESHOLDS.length) {
    return LEVEL_XP_THRESHOLDS[safeLevel - 1];
  }
  const lastIdx = LEVEL_XP_THRESHOLDS.length;
  const lastVal = LEVEL_XP_THRESHOLDS[lastIdx - 1];
  return lastVal + (safeLevel - lastIdx) * 1100;
}

export function computeLevelFromXp(xpTotal: number, floorLevel = 1): {
  level: number;
  currentLevelXp: number;
  nextLevelXp: number;
  xpIntoLevel: number;
  xpNeededForNext: number;
  progressPct: number;
} {
  const safeXp = Math.max(0, Math.floor(xpTotal));
  let computedLevel = 1;
  while (thresholdForLevel(computedLevel + 1) <= safeXp && computedLevel < 100) {
    computedLevel += 1;
  }
  // Never remove previously earned levels
  const level = Math.max(Math.max(1, Math.floor(floorLevel)), computedLevel);
  const currentLevelXp = thresholdForLevel(level);
  const nextLevelXp = thresholdForLevel(level + 1);
  const span = Math.max(1, nextLevelXp - currentLevelXp);
  const xpIntoLevel = Math.max(0, safeXp - currentLevelXp);
  const xpNeededForNext = Math.max(0, nextLevelXp - safeXp);
  const progressPct = Math.min(100, Math.max(0, Math.round((xpIntoLevel / span) * 100)));

  return {
    level,
    currentLevelXp,
    nextLevelXp,
    xpIntoLevel,
    xpNeededForNext,
    progressPct,
  };
}

export const HOPPIC_ACHIEVEMENTS: AchievementDefinition[] = [
  {
    id: 'ach_first_edit',
    name: 'First Cut Published',
    description: 'Publish your first video edit on HopPic.',
    category: 'creator',
    iconKey: 'film',
    requirementLabel: '1 video published',
    targetProgress: 1,
    xpReward: 50,
    rarity: 'common',
    rarityBasis: 'Starter milestone open to every creator who publishes one edit.',
  },
  {
    id: 'ach_prolific_editor',
    name: 'Studio Regular',
    description: 'Publish 5 original video edits with clear attribution.',
    category: 'creator',
    iconKey: 'sparkles',
    requirementLabel: '5 videos published',
    targetProgress: 5,
    xpReward: 100,
    rarity: 'rare',
    rarityBasis: 'Requires sustained original creation across multiple edits.',
  },
  {
    id: 'ach_profile_ready',
    name: 'Sapphire Identity',
    description: 'Personalise your HopPic profile with a display name, bio, and avatar.',
    category: 'community',
    iconKey: 'user_check',
    requirementLabel: 'Complete profile setup',
    targetProgress: 1,
    xpReward: 30,
    rarity: 'common',
    rarityBasis: 'Earned once profile essentials are set.',
  },
  {
    id: 'ach_constructive_voice',
    name: 'Constructive Voice',
    description: 'Leave 5 thoughtful comments supporting other creators.',
    category: 'community',
    iconKey: 'message_circle',
    requirementLabel: '5 constructive comments',
    targetProgress: 5,
    xpReward: 60,
    rarity: 'uncommon',
    rarityBasis: 'Based on genuine non-spam commentary across videos.',
  },
  {
    id: 'ach_community_builder',
    name: 'Community Circle',
    description: 'Join or launch a creator community on HopPic.',
    category: 'collaboration',
    iconKey: 'users',
    requirementLabel: '1 community joined',
    targetProgress: 1,
    xpReward: 40,
    rarity: 'common',
    rarityBasis: 'Earned on joining your first creator community.',
  },
  {
    id: 'ach_mutual_ally',
    name: 'Mutual Allies',
    description: 'Build 3 mutual friend connections who follow each other.',
    category: 'collaboration',
    iconKey: 'handshake',
    requirementLabel: '3 mutual friends',
    targetProgress: 3,
    xpReward: 80,
    rarity: 'rare',
    rarityBasis: 'Requires reciprocal two-way friendships.',
  },
  {
    id: 'ach_topic_explorer',
    name: 'Edit Curator',
    description: 'Save 3 edits you appreciate for inspiration.',
    category: 'discovery',
    iconKey: 'bookmark',
    requirementLabel: '3 videos saved',
    targetProgress: 3,
    xpReward: 40,
    rarity: 'uncommon',
    rarityBasis: 'Rewards discovering and bookmarking quality edits.',
  },
  {
    id: 'ach_crowd_applause',
    name: 'Genuine Applause',
    description: 'Receive 10 likes from distinct community members on your edits.',
    category: 'discovery',
    iconKey: 'heart',
    requirementLabel: '10 unique likes received',
    targetProgress: 10,
    xpReward: 90,
    rarity: 'epic',
    rarityBasis: 'Measured only on distinct viewer likes (self-likes excluded).',
  },
  {
    id: 'ach_steady_spark',
    name: 'Steady Momentum',
    description: 'Earn HopXP across at least 3 different days of activity.',
    category: 'consistency',
    iconKey: 'flame',
    requirementLabel: '3 active XP days',
    targetProgress: 3,
    xpReward: 70,
    rarity: 'uncommon',
    rarityBasis: 'Based on unique UTC calendar days with genuine activity.',
  },
  {
    id: 'ach_dedicated_creator',
    name: 'Level 5 Rising Star',
    description: 'Reach HopXP Level 5 through genuine creative participation.',
    category: 'consistency',
    iconKey: 'award',
    requirementLabel: 'Reach Level 5',
    targetProgress: 5,
    xpReward: 100,
    rarity: 'epic',
    rarityBasis: 'Requires sustained progression up to 650+ XP.',
  },
];

export function isConstructiveCommentBody(body: string): boolean {
  const trimmed = body.trim();
  if (trimmed.length < 12) return false;
  // Reject repeated single-character or repeated-emoji spam
  const uniqueChars = new Set(trimmed.toLowerCase().replace(/\s+/g, '').split(''));
  return uniqueChars.size >= 4;
}

export function canAwardRuleToday(
  transactions: HopXpTransactionRecord[],
  userId: string,
  ruleKey: HopXpRuleKey,
  dayIsoPrefix: string,
): boolean {
  const rule = HOPXP_RULES[ruleKey];
  if (!rule || rule.xpAmount <= 0) return false;
  if (rule.dailyCap === null) return true;
  const countToday = transactions.filter(
    (t) =>
      t.userId === userId &&
      t.ruleKey === ruleKey &&
      t.createdAt.startsWith(dayIsoPrefix),
  ).length;
  return countToday < rule.dailyCap;
}

export function mergeUserAchievements(
  userId: string,
  states: UserAchievementState[],
  featuredIds: string[],
): UserAchievementProgress[] {
  const stateMap = new Map(
    states.filter((s) => s.userId === userId).map((s) => [s.achievementId, s]),
  );
  const featuredSet = new Set(featuredIds);
  return HOPPIC_ACHIEVEMENTS.map((def) => {
    const st = stateMap.get(def.id);
    const progress = Math.min(def.targetProgress, Math.max(0, st?.progress ?? 0));
    const unlockedAt = st?.unlockedAt ?? null;
    const unlocked = Boolean(unlockedAt);
    return {
      ...def,
      progress,
      unlocked,
      unlockedAt,
      featured: unlocked && featuredSet.has(def.id),
    };
  });
}
