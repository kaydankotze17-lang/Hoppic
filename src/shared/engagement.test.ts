/**
 * @file src/shared/engagement.test.ts
 * @description Unit tests for HopStreaks timezone/DST handling, HopEvolution monotonic stages & unlocks,
 * Live Reactions/Poll boundaries, and anti-manipulation Trending scoring.
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import {
  HOP_EVOLUTION_STAGES,
  buildEmptyKudosSummary,
  buildWrappedFunFacts,
  computeCreatorArchetype,
  computeEvolutionSignalBreakdown,
  computeSharedFriendStreakDays,
  computeStreakMetrics,
  computeWrappedPercentileLabel,
  formatPeakHourLabel,
  getLocalCalendarDay,
  getUnlockedCosmeticIdsForStage,
  getWeeklyCalendarKey,
  isPollOpen,
  resolveEvolutionStage,
  scoreTrendingVideo,
  shiftCalendarDay,
  validateTimeZone,
} from './engagement';
import type { VideoRecord } from './types';

test('HopStreaks: validates timezone safely and shifts calendar days across DST transitions', () => {
  assert.equal(validateTimeZone('America/New_York'), 'America/New_York');
  assert.equal(validateTimeZone('Invalid/Timezone_XYZ'), 'UTC');

  // DST spring-forward date in New York: 2026-03-08 -> 2026-03-09 is still +1 local day
  assert.equal(shiftCalendarDay('2026-03-08', 1), '2026-03-09');
  assert.equal(shiftCalendarDay('2026-03-08', -1), '2026-03-07');

  // Late UTC timestamp should reflect previous local day in America/Los_Angeles
  const utcIso = '2026-07-10T03:30:00.000Z';
  assert.equal(getLocalCalendarDay(utcIso, 'UTC'), '2026-07-10');
  assert.equal(getLocalCalendarDay(utcIso, 'America/Los_Angeles'), '2026-07-09');
});

test('HopStreaks: deduplicates same-day actions, handles freezes without punishment, preserves longest streak', () => {
  const today = '2026-06-10';
  const dup = computeStreakMetrics(
    ['2026-06-08', '2026-06-09', '2026-06-10', '2026-06-10'],
    [],
    today,
  );
  assert.equal(dup.currentStreak, 3);
  assert.equal(dup.longestStreak, 3);
  assert.equal(dup.activeToday, true);

  // Freeze bridges a single missed day (June 8) without losing June 6-7 + 9-10 streak
  const withFreeze = computeStreakMetrics(
    ['2026-06-06', '2026-06-07', '2026-06-09', '2026-06-10'],
    ['2026-06-08'],
    today,
  );
  assert.equal(withFreeze.currentStreak, 4);
  assert.equal(withFreeze.longestStreak, 4);

  // Taking a break does not erase longest historical streak
  const afterBreak = computeStreakMetrics(
    ['2026-05-01', '2026-05-02', '2026-05-03', '2026-05-04', '2026-05-05', '2026-06-10'],
    [],
    today,
  );
  assert.equal(afterBreak.currentStreak, 1);
  assert.equal(afterBreak.longestStreak, 5);
});

test('HopStreaks: shared mutual-friend consistency indicator counts overlapping consecutive days', () => {
  const shared = computeSharedFriendStreakDays(
    ['2026-06-07', '2026-06-08', '2026-06-09', '2026-06-10'],
    ['2026-06-08', '2026-06-09', '2026-06-10'],
    '2026-06-10',
  );
  assert.equal(shared, 3);
});

test('HopEvolution: multi-signal scoring never regresses earned stage and unlocks cumulative free cosmetics', () => {
  const lowSignals = computeEvolutionSignalBreakdown({
    xpTotal: 50,
    originalEditsCount: 1,
    constructiveCommentsCount: 0,
    communityMembershipsCount: 1,
    collaborationsCount: 0,
    achievementsUnlockedCount: 1,
    longestStreak: 1,
    activeDaysCount: 1,
  });
  const risingSignals = computeEvolutionSignalBreakdown({
    xpTotal: 420,
    originalEditsCount: 3,
    constructiveCommentsCount: 4,
    communityMembershipsCount: 2,
    collaborationsCount: 1,
    achievementsUnlockedCount: 3,
    longestStreak: 7,
    activeDaysCount: 7,
  });
  assert.ok(risingSignals.totalScore > lowSignals.totalScore);

  // Floor stage prevents regression even if score passed were lower
  const resolved = resolveEvolutionStage(10, 3);
  assert.equal(resolved.stage.id, HOP_EVOLUTION_STAGES[2].id);

  const unlocked = getUnlockedCosmeticIdsForStage('established');
  assert.ok(unlocked.includes('cos_frame_electric_glass'));
  assert.ok(unlocked.includes('cos_frame_sapphire_ring'));
  assert.ok(!unlocked.includes('cos_frame_legend_halo'));
});

test('Polls & Trending: closing time validation and anti-manipulation ranking', () => {
  const now = Date.parse('2026-06-10T12:00:00.000Z');
  assert.equal(
    isPollOpen({ isClosed: false, closesAt: '2026-06-10T13:00:00.000Z' }, now),
    true,
  );
  assert.equal(
    isPollOpen({ isClosed: false, closesAt: '2026-06-10T11:00:00.000Z' }, now),
    false,
  );
  assert.equal(isPollOpen({ isClosed: true, closesAt: null }, now), false);

  const baseVideo: VideoRecord = {
    id: 'v1',
    creatorId: 'u1',
    creatorUsername: 'editor',
    creatorDisplayName: 'Editor',
    creatorAvatarUrl: '',
    title: 'Original Edit',
    caption: 'Test',
    hashtags: ['edit'],
    soundTitle: 'Original',
    soundPermittedReuse: true,
    videoUrl: '/v.mp4',
    posterUrl: '/p.jpg',
    mimeType: 'video/mp4',
    fileSizeBytes: 1000,
    durationSec: 15,
    trimStartSec: 0,
    trimEndSec: 15,
    textOverlay: '',
    visibility: 'public',
    processingStatus: 'ready',
    rightsBasis: 'original_creator',
    sourceAttribution: 'Self',
    allowComments: 'everyone',
    allowDownloads: true,
    isFeatured: false,
    editQualityScore: 85,
    likesCount: 0,
    commentsCount: 0,
    repostsCount: 0,
    savesCount: 0,
    downloadsCount: 0,
    viewsCount: 120,
    createdAt: '2026-06-10T10:00:00.000Z',
  };

  const genuineScore = scoreTrendingVideo(
    baseVideo,
    { distinctReactionsCount: 12, constructiveCommentsCount: 4, savesCount: 5, repostsCount: 2 },
    now,
  );
  const inflatedViewsOnlyScore = scoreTrendingVideo(
    { ...baseVideo, viewsCount: 500000 },
    { distinctReactionsCount: 0, constructiveCommentsCount: 0, savesCount: 0, repostsCount: 0 },
    now,
  );
  assert.ok(genuineScore > inflatedViewsOnlyScore);
});

test('Creator Kudos, HopQuests week keys & Yearly Wrapped helpers', () => {
  const kudos = buildEmptyKudosSummary();
  assert.equal(kudos.totalCount, 0);
  assert.deepEqual(Object.keys(kudos.counts).sort(), [
    'audio_sync',
    'craft',
    'inspiring',
    'storytelling',
    'transitions',
  ]);
  assert.deepEqual(kudos.viewerKudos, []);

  // Sunday 2026-06-14 belongs to ISO week starting Monday 2026-06-08
  assert.equal(getWeeklyCalendarKey('2026-06-08'), 'week:2026-06-08');
  assert.equal(getWeeklyCalendarKey('2026-06-14'), 'week:2026-06-08');
  assert.equal(getWeeklyCalendarKey('2026-06-15'), 'week:2026-06-15');

  assert.equal(formatPeakHourLabel({}), 'Anytime Creator');
  assert.equal(formatPeakHourLabel({ '23': 9, '10': 2 }), 'Late Night (11:00 PM)');
  assert.equal(formatPeakHourLabel({ '19': 5 }), 'Prime Evening (7:00 PM)');

  const architect = computeCreatorArchetype({
    videosUploaded: 4,
    kudosGiven: 1,
    reactionsGiven: 2,
    likesGiven: 5,
    savesMade: 2,
    streakLongestDays: 4,
    challengesJoined: 2,
    commentsPosted: 1,
    videosWatched: 12,
    peakHourLabel: 'Prime Evening (7:00 PM)',
  });
  assert.equal(architect.title, 'Frame Architect');

  const nightOwl = computeCreatorArchetype({
    videosUploaded: 0,
    kudosGiven: 0,
    reactionsGiven: 1,
    likesGiven: 1,
    savesMade: 0,
    streakLongestDays: 1,
    challengesJoined: 0,
    commentsPosted: 0,
    videosWatched: 3,
    peakHourLabel: 'Late Night (1:00 AM)',
  });
  assert.equal(nightOwl.title, 'Neon Night Owl');

  assert.equal(computeWrappedPercentileLabel(450), 'Top 1% HopPic Community Legend');
  assert.equal(computeWrappedPercentileLabel(0), 'Ready for Launch');

  const facts = buildWrappedFunFacts({
    year: 2026,
    videosWatched: 15,
    estimatedMinutesWatched: 12,
    kudosGiven: 4,
    kudosReceived: 7,
    reactionsGiven: 9,
    streakLongestDays: 5,
    topTopic: 'Editing',
    topSound: 'Pulse Drop',
    peakHourLabel: 'Prime Evening (7:00 PM)',
  });
  assert.equal(facts.length, 5);
  assert.ok(facts[0].includes('15 edits'));

  const emptyFacts = buildWrappedFunFacts({
    year: 2026,
    videosWatched: 0,
    estimatedMinutesWatched: 0,
    kudosGiven: 0,
    kudosReceived: 0,
    reactionsGiven: 0,
    streakLongestDays: 0,
    peakHourLabel: 'Anytime Creator',
  });
  assert.equal(emptyFacts.length, 1);
  assert.ok(emptyFacts[0].includes('2026'));
});
