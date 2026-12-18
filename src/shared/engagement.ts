/**
 * @file src/shared/engagement.ts
 * @description Pure, deterministic domain logic for HopPic Engagement Segments 2–10:
 * timezone/DST-safe HopStreaks, balanced monotonic HopEvolution stages & free cosmetics,
 * Live Reactions/Poll rules, and anti-manipulation Trending scoring.
 */

import type {
  ContentReactionSummary,
  ContentReactionType,
  CreatorKudosSummary,
  CreatorKudosType,
  HopEvolutionCosmetic,
  HopEvolutionSignalBreakdown,
  HopEvolutionStageConfig,
  HopEvolutionStageId,
  HopStreakMilestone,
  InteractivePollRecord,
  UserNotificationPreferences,
  VideoRecord,
} from './types';

// ============================================================================
// SEGMENT 2 — HOPSTREAKS (TIMEZONE & DST-SAFE CALENDAR LOGIC)
// ============================================================================

export const MAX_STREAK_FREEZES = 2;

export const HOP_STREAK_MILESTONES: HopStreakMilestone[] = [
  { days: 3, id: 'streak_3', label: '3-Day Spark', rewardLabel: 'Sapphire Spark Milestone Badge' },
  { days: 7, id: 'streak_7', label: '7-Day Rhythm', rewardLabel: 'Cyan Rhythm Frame Accent' },
  { days: 14, id: 'streak_14', label: '14-Day Momentum', rewardLabel: 'Consistency Achievement Boost' },
  { days: 30, id: 'streak_30', label: '30-Day Creator Flow', rewardLabel: '30-Day Evolution Glow Marker' },
  { days: 60, id: 'streak_60', label: '60-Day Craft', rewardLabel: '60-Day Sapphire Crest' },
  { days: 100, id: 'streak_100', label: '100-Day Evergreen', rewardLabel: 'Evergreen Milestone Distinction' },
];

export function validateTimeZone(tz: string | null | undefined): string {
  const candidate = typeof tz === 'string' ? tz.trim() : '';
  if (!candidate || candidate.length > 64) return 'UTC';
  try {
    new Intl.DateTimeFormat('en-CA', { timeZone: candidate }).format(new Date());
    return candidate;
  } catch {
    return 'UTC';
  }
}

export function getLocalCalendarDay(dateOrIso: Date | string, timeZone = 'UTC'): string {
  const tz = validateTimeZone(timeZone);
  const d = typeof dateOrIso === 'string' ? new Date(dateOrIso) : dateOrIso;
  const safeDate = Number.isNaN(d.getTime()) ? new Date() : d;
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: tz,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(safeDate);
  const year = parts.find((p) => p.type === 'year')?.value || '1970';
  const month = parts.find((p) => p.type === 'month')?.value || '01';
  const day = parts.find((p) => p.type === 'day')?.value || '01';
  return `${year}-${month}-${day}`;
}

/**
 * Pure calendar day shift anchored at UTC noon (12:00 UTC) so DST clock transitions
 * never skip or repeat a day.
 */
export function shiftCalendarDay(dayStr: string, deltaDays: number): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dayStr.trim());
  if (!match) return dayStr;
  const y = Number(match[1]);
  const m = Number(match[2]);
  const d = Number(match[3]);
  const noonMs = Date.UTC(y, m - 1, d, 12, 0, 0) + Math.trunc(deltaDays) * 86_400_000;
  const shifted = new Date(noonMs);
  const yy = shifted.getUTCFullYear();
  const mm = String(shifted.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(shifted.getUTCDate()).padStart(2, '0');
  return `${yy}-${mm}-${dd}`;
}

export function computeStreakMetrics(
  activeDaysInput: string[],
  frozenDaysInput: string[],
  todayLocalDay: string,
): {
  currentStreak: number;
  longestStreak: number;
  activeToday: boolean;
  activeDays: string[];
  frozenDays: string[];
} {
  const activeSet = new Set(
    activeDaysInput.filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d)),
  );
  const frozenSet = new Set(
    frozenDaysInput.filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d) && !activeSet.has(d)),
  );
  const coveredSet = new Set([...activeSet, ...frozenSet]);

  const activeToday = activeSet.has(todayLocalDay);

  // Current streak walks backwards from today if covered, or from yesterday if not yet active today
  let currentStreak = 0;
  let cursor = coveredSet.has(todayLocalDay)
    ? todayLocalDay
    : shiftCalendarDay(todayLocalDay, -1);

  if (coveredSet.has(cursor)) {
    let safety = 0;
    while (coveredSet.has(cursor) && safety < 2000) {
      if (activeSet.has(cursor)) {
        currentStreak += 1;
      }
      cursor = shiftCalendarDay(cursor, -1);
      safety += 1;
    }
  }

  // Compute longest historical streak of active days bridged cleanly by frozen days
  const sortedCovered = Array.from(coveredSet).sort();
  let longestStreak = 0;
  let runActiveCount = 0;
  let prevDay: string | null = null;

  for (const day of sortedCovered) {
    if (prevDay && shiftCalendarDay(prevDay, 1) === day) {
      if (activeSet.has(day)) runActiveCount += 1;
    } else {
      runActiveCount = activeSet.has(day) ? 1 : 0;
    }
    if (runActiveCount > longestStreak) {
      longestStreak = runActiveCount;
    }
    prevDay = day;
  }

  longestStreak = Math.max(longestStreak, currentStreak);

  return {
    currentStreak,
    longestStreak,
    activeToday,
    activeDays: Array.from(activeSet).sort(),
    frozenDays: Array.from(frozenSet).sort(),
  };
}

export function computeSharedFriendStreakDays(
  activeDaysA: string[],
  activeDaysB: string[],
  todayLocalDay: string,
): number {
  const setA = new Set(activeDaysA);
  const setB = new Set(activeDaysB);
  const bothToday = setA.has(todayLocalDay) && setB.has(todayLocalDay);
  let cursor = bothToday ? todayLocalDay : shiftCalendarDay(todayLocalDay, -1);
  let shared = 0;
  let safety = 0;
  while (setA.has(cursor) && setB.has(cursor) && safety < 1000) {
    shared += 1;
    cursor = shiftCalendarDay(cursor, -1);
    safety += 1;
  }
  return shared;
}

// ============================================================================
// SEGMENT 3 — HOPEVOLUTION (CONFIGURABLE STAGES & FREE COSMETICS)
// ============================================================================

export const HOP_EVOLUTION_STAGES: HopEvolutionStageConfig[] = [
  {
    id: 'beginner',
    order: 1,
    name: 'Beginner',
    minScore: 0,
    badgeLabel: 'Spark Initiate',
    description: 'Starting your creative identity on HopPic with your first profile & edits.',
    unlockSummary: 'Unlocks clean Sapphire Ring frame and Explorer Emblem.',
  },
  {
    id: 'rising',
    order: 2,
    name: 'Rising',
    minScore: 180,
    badgeLabel: 'Rising Editor',
    description: 'Building momentum through original edits, helpful comments, and steady participation.',
    unlockSummary: 'Unlocks Cyan Pulse frame and Rising Pulse profile aura.',
  },
  {
    id: 'established',
    order: 3,
    name: 'Established',
    minScore: 500,
    badgeLabel: 'Established Creator',
    description: 'Recognized for sustained craft, community presence, and collaborative spirit.',
    unlockSummary: 'Unlocks Electric Glass frame, Aurora Shimmer effect, and Craft Crest badge.',
  },
  {
    id: 'elite',
    order: 4,
    name: 'Elite',
    minScore: 1100,
    badgeLabel: 'Elite Crafter',
    description: 'Multi-category creative leader across challenges, collaborations, and community rooms.',
    unlockSummary: 'Unlocks Ice Prism frame, Prism Drift effect, and Elite Crown badge.',
  },
  {
    id: 'legendary',
    order: 5,
    name: 'Legendary',
    minScore: 2200,
    badgeLabel: 'Sapphire Legend',
    description: 'Highest non-regressing creative distinction earned through lasting contributions.',
    unlockSummary: 'Unlocks Celestial Sapphire Halo frame, Starlight Drift effect, and Legend Sigil.',
  },
];

export const HOP_EVOLUTION_COSMETICS: HopEvolutionCosmetic[] = [
  {
    id: 'cos_frame_sapphire_ring',
    type: 'frame',
    name: 'Sapphire Ring',
    description: 'Clean electric-blue border framing your profile avatar.',
    requiredStageId: 'beginner',
    previewToken: 'ring-2 ring-[#1677FF]/80 shadow-[0_0_16px_rgba(22,119,255,0.35)]',
  },
  {
    id: 'cos_badge_spark',
    type: 'badge',
    name: 'Spark Emblem',
    description: 'Marks your active creative journey on HopPic.',
    requiredStageId: 'beginner',
    previewToken: 'spark',
  },
  {
    id: 'cos_frame_cyan_pulse',
    type: 'frame',
    name: 'Cyan Rhythm Frame',
    description: 'Dual sapphire-to-cyan border unlocked at Rising stage.',
    requiredStageId: 'rising',
    previewToken: 'ring-2 ring-[#00CFFF] shadow-[0_0_22px_rgba(0,207,255,0.42)]',
  },
  {
    id: 'cos_effect_rising_glow',
    type: 'effect',
    name: 'Cyan Horizon Glow',
    description: 'Subtle cool-toned glass sheen behind your profile header.',
    requiredStageId: 'rising',
    previewToken: 'glow-cyan',
  },
  {
    id: 'cos_frame_electric_glass',
    type: 'frame',
    name: 'Electric Glass Halo',
    description: 'Frosted triple-tone sapphire halo unlocked at Established stage.',
    requiredStageId: 'established',
    previewToken: 'ring-[3px] ring-[#75AFFF] shadow-[0_0_26px_rgba(117,175,255,0.5)]',
  },
  {
    id: 'cos_badge_craft_crest',
    type: 'badge',
    name: 'Creator Craft Crest',
    description: 'Distinguished emblem for Established creators.',
    requiredStageId: 'established',
    previewToken: 'crest',
  },
  {
    id: 'cos_effect_aurora_shimmer',
    type: 'effect',
    name: 'Sapphire Glass Shimmer',
    description: 'Restrained ambient gradient accent that honors reduced-motion.',
    requiredStageId: 'established',
    previewToken: 'shimmer-sapphire',
  },
  {
    id: 'cos_frame_ice_prism',
    type: 'frame',
    name: 'Ice Prism Border',
    description: 'High-contrast ice-blue prism border unlocked at Elite stage.',
    requiredStageId: 'elite',
    previewToken: 'ring-[3px] ring-[#B8E7FF] shadow-[0_0_30px_rgba(184,231,255,0.55)]',
  },
  {
    id: 'cos_badge_elite_crown',
    type: 'badge',
    name: 'Elite Sapphire Seal',
    description: 'Awarded for broad multi-signal creative leadership.',
    requiredStageId: 'elite',
    previewToken: 'elite',
  },
  {
    id: 'cos_frame_legend_halo',
    type: 'frame',
    name: 'Celestial Sapphire Halo',
    description: 'Signature radiant sapphire-cyan halo unlocked at Legendary stage.',
    requiredStageId: 'legendary',
    previewToken: 'ring-[3px] ring-[#00CFFF] shadow-[0_0_36px_rgba(0,207,255,0.68)]',
  },
  {
    id: 'cos_effect_starlight_drift',
    type: 'effect',
    name: 'Ice Starlight Aura',
    description: 'Translucent deep-sapphire radiance across your showcase card.',
    requiredStageId: 'legendary',
    previewToken: 'starlight',
  },
  {
    id: 'cos_badge_legend_sigil',
    type: 'badge',
    name: 'Legendary HopPic Sigil',
    description: 'Permanent free distinction for Legendary contributors.',
    requiredStageId: 'legendary',
    previewToken: 'legend',
  },
];

export function stageOrderForId(stageId: HopEvolutionStageId | string | null | undefined): number {
  const found = HOP_EVOLUTION_STAGES.find((s) => s.id === stageId);
  return found ? found.order : 1;
}

/**
 * Balanced multi-signal HopEvolution score — intentionally excludes raw views or follower count
 * so spam or artificial view inflation cannot push profile evolution.
 */
export function computeEvolutionSignalBreakdown(inputs: {
  xpTotal: number;
  originalEditsCount: number;
  constructiveCommentsCount: number;
  communityMembershipsCount: number;
  collaborationsCount: number;
  achievementsUnlockedCount: number;
  longestStreak: number;
  activeDaysCount: number;
}): HopEvolutionSignalBreakdown {
  const participationScore = Math.min(500, Math.round(Math.max(0, inputs.xpTotal) * 0.25));
  const creatorScore = Math.min(550, Math.max(0, inputs.originalEditsCount) * 45);
  const communityScore = Math.min(
    450,
    Math.max(0, inputs.constructiveCommentsCount) * 18 +
      Math.max(0, inputs.communityMembershipsCount) * 35,
  );
  const collaborationScore = Math.min(400, Math.max(0, inputs.collaborationsCount) * 65);
  const achievementScore = Math.min(450, Math.max(0, inputs.achievementsUnlockedCount) * 45);
  const consistencyScore = Math.min(
    450,
    Math.max(0, inputs.longestStreak) * 14 + Math.max(0, inputs.activeDaysCount) * 8,
  );

  const totalScore =
    participationScore +
    creatorScore +
    communityScore +
    collaborationScore +
    achievementScore +
    consistencyScore;

  return {
    participationScore,
    creatorScore,
    communityScore,
    collaborationScore,
    achievementScore,
    consistencyScore,
    totalScore,
  };
}

export function resolveEvolutionStage(
  totalScore: number,
  floorStageOrder = 1,
): {
  stage: HopEvolutionStageConfig;
  nextStage: HopEvolutionStageConfig | null;
  progressPct: number;
} {
  let computed = HOP_EVOLUTION_STAGES[0];
  for (const s of HOP_EVOLUTION_STAGES) {
    if (totalScore >= s.minScore) {
      computed = s;
    }
  }
  const floorStage =
    HOP_EVOLUTION_STAGES.find((s) => s.order === floorStageOrder) || HOP_EVOLUTION_STAGES[0];
  // Never remove an earned evolution stage
  const stage = computed.order >= floorStage.order ? computed : floorStage;
  const nextStage = HOP_EVOLUTION_STAGES.find((s) => s.order === stage.order + 1) || null;
  if (!nextStage) {
    return { stage, nextStage: null, progressPct: 100 };
  }
  const span = Math.max(1, nextStage.minScore - stage.minScore);
  const progressPct = Math.min(
    100,
    Math.max(0, Math.round(((totalScore - stage.minScore) / span) * 100)),
  );
  return { stage, nextStage, progressPct };
}

export function getUnlockedCosmeticIdsForStage(stageId: HopEvolutionStageId): string[] {
  const order = stageOrderForId(stageId);
  return HOP_EVOLUTION_COSMETICS.filter(
    (c) => stageOrderForId(c.requiredStageId) <= order,
  ).map((c) => c.id);
}

// ============================================================================
// SEGMENT 4 — LIVE REACTIONS & INTERACTIVE POLL HELPERS
// ============================================================================

export const CONTENT_REACTION_TYPES: ContentReactionType[] = [
  'like',
  'love',
  'laugh',
  'surprised',
  'supportive',
];

export const CONTENT_REACTION_META: Record<
  ContentReactionType,
  { label: string; emoji: string; accent: string }
> = {
  like: { label: 'Like', emoji: '👍', accent: '#1677FF' },
  love: { label: 'Love', emoji: '💙', accent: '#00CFFF' },
  laugh: { label: 'Haha', emoji: '😂', accent: '#75AFFF' },
  surprised: { label: 'Whoa', emoji: '😮', accent: '#B8E7FF' },
  supportive: { label: 'Support', emoji: '🙌', accent: '#38BDF8' },
};

export function buildEmptyReactionSummary(): ContentReactionSummary {
  return {
    totalCount: 0,
    counts: {
      like: 0,
      love: 0,
      laugh: 0,
      surprised: 0,
      supportive: 0,
    },
    viewerReaction: null,
  };
}

export function isPollOpen(
  poll: Pick<InteractivePollRecord, 'isClosed' | 'closesAt'>,
  nowMs = Date.now(),
): boolean {
  if (poll.isClosed) return false;
  if (poll.closesAt) {
    const closesMs = Date.parse(poll.closesAt);
    if (Number.isFinite(closesMs) && nowMs >= closesMs) {
      return false;
    }
  }
  return true;
}

// ============================================================================
// SEGMENT 9 — TRENDING NOW ANTI-MANIPULATION RANKING
// ============================================================================

export function scoreTrendingVideo(
  video: VideoRecord,
  signals: {
    distinctReactionsCount: number;
    constructiveCommentsCount: number;
    savesCount: number;
    repostsCount: number;
  },
  nowMs = Date.now(),
): number {
  if (video.duplicateFlagged || video.isArchived || video.availabilityStatus === 'deleted') {
    return -1000;
  }
  const ageHours = Math.max(1, (nowMs - Date.parse(video.publishedAt || video.createdAt || '')) / 3_600_000);
  const recencyMultiplier = 1 / Math.pow(1 + ageHours / 36, 1.15);

  const quality = Math.max(0, Math.min(100, video.editQualityScore || 50));
  const genuineInteractions =
    signals.distinctReactionsCount * 6 +
    signals.constructiveCommentsCount * 9 +
    signals.savesCount * 8 +
    signals.repostsCount * 7;

  // Penalize high raw views with zero genuine engagement (anti-bot / manipulation guard)
  const interactionRatio = video.viewsCount > 50 && genuineInteractions === 0 ? 0.15 : 1;
  const originalBonus = video.rightsBasis === 'original_creator' ? 1.25 : video.rightsBasis === 'authorised_embed' ? 0.55 : 1;

  return Math.round((genuineInteractions * 2 + quality * 0.9) * recencyMultiplier * interactionRatio * originalBonus * 100) / 100;
}

export function createDefaultNotificationPreferences(): UserNotificationPreferences {
  return {
    roomInvites: true,
    eventReminders: true,
    collaborationInvites: true,
    challengeUpdates: true,
    streakRemindersMuted: false,
  };
}

// ============================================================================
// SEGMENT 11 — CREATOR KUDOS, DAILY/WEEKLY HOPQUESTS & YEARLY WRAPPED
// ============================================================================

export const CREATOR_KUDOS_TYPES: CreatorKudosType[] = [
  'craft',
  'transitions',
  'audio_sync',
  'storytelling',
  'inspiring',
];

export const CREATOR_KUDOS_META: Record<
  CreatorKudosType,
  { label: string; emoji: string; description: string }
> = {
  craft: { label: 'Editing Craft', emoji: '🎬', description: 'Precision pacing and polish' },
  transitions: { label: 'Clean Transitions', emoji: '⚡', description: 'Seamless visual flow' },
  audio_sync: { label: 'Audio Sync', emoji: '🎧', description: 'Beat-matched sound & timing' },
  storytelling: { label: 'Storytelling', emoji: '📖', description: 'Emotional arc and narrative' },
  inspiring: { label: 'Inspiring', emoji: '✨', description: 'Creative spark for others' },
};

export function buildEmptyKudosSummary(): CreatorKudosSummary {
  return {
    totalCount: 0,
    counts: {
      craft: 0,
      transitions: 0,
      audio_sync: 0,
      storytelling: 0,
      inspiring: 0,
    },
    viewerKudos: [],
  };
}

export interface HopQuestDefinition {
  id: string;
  period: 'daily' | 'weekly';
  title: string;
  description: string;
  target: number;
  rewardXp: number;
  rewardLabel: string;
}

export const HOP_QUEST_DEFINITIONS: HopQuestDefinition[] = [
  {
    id: 'daily_watch_3',
    period: 'daily',
    title: 'Watch 3 Edits',
    description: 'Explore 3 clips across For You, Trending, or Discover today.',
    target: 3,
    rewardXp: 25,
    rewardLabel: '+25 HopXP · Daily Discovery',
  },
  {
    id: 'daily_react_2',
    period: 'daily',
    title: 'Spread Positive Vibes',
    description: 'Send 2 likes, live reactions, or Creator Kudos today.',
    target: 2,
    rewardXp: 20,
    rewardLabel: '+20 HopXP · Vibe Spark',
  },
  {
    id: 'daily_save_1',
    period: 'daily',
    title: 'Curate a Clip',
    description: 'Bookmark 1 standout edit to your Saved list or a HopCollection today.',
    target: 1,
    rewardXp: 15,
    rewardLabel: '+15 HopXP · Curator Eye',
  },
  {
    id: 'daily_comment_1',
    period: 'daily',
    title: 'Drop Constructive Feedback',
    description: 'Post 1 thoughtful comment or Poll vote today.',
    target: 1,
    rewardXp: 25,
    rewardLabel: '+25 HopXP · Community Voice',
  },
  {
    id: 'weekly_streak_3',
    period: 'weekly',
    title: 'Keep a 3-Day Rhythm',
    description: 'Log genuine creative or community activity on 3 days this week.',
    target: 3,
    rewardXp: 65,
    rewardLabel: '+65 HopXP · Weekly Rhythm',
  },
  {
    id: 'weekly_engagement_8',
    period: 'weekly',
    title: 'All-Around HopPic Supporter',
    description: 'Combine 8 likes, kudos, saves, or challenge votes this week.',
    target: 8,
    rewardXp: 80,
    rewardLabel: '+80 HopXP · Weekly Champion',
  },
];

export function getWeeklyCalendarKey(localDay: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(localDay.trim());
  if (!match) return localDay;
  const dt = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]), 12, 0, 0));
  const dayOfWeek = dt.getUTCDay(); // 0=Sun..6=Sat
  const diffToMonday = dayOfWeek === 0 ? -6 : 1 - dayOfWeek;
  const monday = new Date(dt.getTime() + diffToMonday * 86_400_000);
  const yy = monday.getUTCFullYear();
  const mm = String(monday.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(monday.getUTCDate()).padStart(2, '0');
  return `week:${yy}-${mm}-${dd}`;
}

export function formatPeakHourLabel(hourCounts: Record<string, number>): string {
  let bestHour = -1;
  let bestVal = 0;
  for (const [k, rawVal] of Object.entries(hourCounts || {})) {
    const h = Number(k);
    const val = Number(rawVal) || 0;
    if (Number.isInteger(h) && h >= 0 && h <= 23 && val > bestVal) {
      bestVal = val;
      bestHour = h;
    }
  }
  if (bestHour < 0 || bestVal === 0) return 'Anytime Creator';
  const period = bestHour >= 12 ? 'PM' : 'AM';
  const h12 = bestHour % 12 === 0 ? 12 : bestHour % 12;
  if (bestHour >= 22 || bestHour < 5) return `Late Night (${h12}:00 ${period})`;
  if (bestHour < 12) return `Morning (${h12}:00 ${period})`;
  if (bestHour < 17) return `Afternoon (${h12}:00 ${period})`;
  return `Prime Evening (${h12}:00 ${period})`;
}

export function computeCreatorArchetype(stats: {
  videosUploaded: number;
  kudosGiven: number;
  reactionsGiven: number;
  likesGiven: number;
  savesMade: number;
  streakLongestDays: number;
  challengesJoined: number;
  commentsPosted: number;
  videosWatched: number;
  peakHourLabel: string;
}): { title: string; tagline: string; badgeLabel: string } {
  if (stats.videosUploaded >= 3 && stats.challengesJoined >= 1) {
    return {
      title: 'Frame Architect',
      tagline: 'You do not just watch edits—you ship bold visuals and step into HopChallenges.',
      badgeLabel: 'Creator Architect',
    };
  }
  if (stats.streakLongestDays >= 7) {
    return {
      title: 'Unstoppable Streak Keeper',
      tagline: 'Day after day, your rhythm keeps the HopPic creative pulse alive.',
      badgeLabel: 'Rhythm Keeper',
    };
  }
  if (stats.kudosGiven + stats.commentsPosted >= 5) {
    return {
      title: 'Craft Cheerleader',
      tagline: 'You lift up editors with genuine Kudos, reactions, and thoughtful feedback.',
      badgeLabel: 'Kudos Patron',
    };
  }
  if (stats.savesMade >= 4) {
    return {
      title: 'Midnight Crate Digger',
      tagline: 'You curate standout transitions, audio flips, and hidden-gem edits cleanly.',
      badgeLabel: 'Master Curator',
    };
  }
  if (stats.peakHourLabel.startsWith('Late Night')) {
    return {
      title: 'Neon Night Owl',
      tagline: 'Your cleanest discoveries happen long after midnight.',
      badgeLabel: 'Night Owl',
    };
  }
  if (stats.videosWatched + stats.likesGiven + stats.reactionsGiven > 0) {
    return {
      title: 'Sapphire Explorer',
      tagline: 'Always hunting for fresh cuts, bold sound syncs, and rising creators.',
      badgeLabel: 'Pulse Explorer',
    };
  }
  return {
    title: 'Fresh Spark',
    tagline: 'Your 2026 HopPic story is just starting—watch, react, and upload to unlock your card.',
    badgeLabel: 'New Spark',
  };
}

export function computeWrappedPercentileLabel(activityScore: number): string {
  if (activityScore >= 400) return 'Top 1% HopPic Community Legend';
  if (activityScore >= 180) return 'Top 5% Superfan & Crafter';
  if (activityScore >= 80) return 'Top 15% Active Explorer';
  if (activityScore >= 25) return 'Top 35% Rising Supporter';
  if (activityScore > 0) return 'Active HopPic Member';
  return 'Ready for Launch';
}

export function buildWrappedFunFacts(stats: {
  year: number;
  videosWatched: number;
  estimatedMinutesWatched: number;
  kudosGiven: number;
  kudosReceived: number;
  reactionsGiven: number;
  streakLongestDays: number;
  topTopic?: string | null;
  topSound?: string | null;
  peakHourLabel: string;
}): string[] {
  const facts: string[] = [];
  if (stats.videosWatched > 0) {
    facts.push(
      `You tuned into ${stats.videosWatched} ${stats.videosWatched === 1 ? 'edit' : 'edits'} (~${Math.max(1, stats.estimatedMinutesWatched)} mins) in ${stats.year}.`,
    );
  }
  if (stats.topTopic) {
    facts.push(`Your #1 discovery vibe was ${stats.topTopic}.`);
  }
  if (stats.topSound) {
    facts.push(`"${stats.topSound}" lived rent-free in your HopPic rotation.`);
  }
  if (stats.kudosGiven > 0 || stats.kudosReceived > 0) {
    facts.push(
      `You dropped ${stats.kudosGiven} Creator Kudos and earned ${stats.kudosReceived} Kudos from the community.`,
    );
  }
  if (stats.streakLongestDays >= 2) {
    facts.push(`Your best creative streak hit ${stats.streakLongestDays} consecutive days.`);
  }
  if (stats.peakHourLabel !== 'Anytime Creator') {
    facts.push(`Peak HopPic window: ${stats.peakHourLabel}.`);
  }
  if (facts.length === 0) {
    facts.push(`Watch clips, award Kudos, or enter a HopChallenge to fill your ${stats.year} highlight reel.`);
  }
  return facts.slice(0, 5);
}

