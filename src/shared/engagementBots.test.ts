import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  buildOrganicCommentPrompt,
  canRunEngagementTickNow,
  canVideoReceiveAutoComment,
  computeAllowedAutoLikesForAge,
  DEFAULT_ENGAGEMENT_BOT_CONFIG,
  generateEngagementAccountSeeds,
  validateEngagementCommentText,
} from './engagementBots.ts';

test('generates 100 distinct realistic accounts without duplicate usernames', () => {
  const seeds = generateEngagementAccountSeeds(100);
  assert.equal(seeds.length, 100);
  const usernames = new Set(seeds.map((s) => s.username));
  const ids = new Set(seeds.map((s) => s.id));
  assert.equal(usernames.size, 100);
  assert.equal(ids.size, 100);
  for (const s of seeds) {
    assert.ok(s.username.length >= 4 && !s.username.includes('bot'), `Unexpected username: ${s.username}`);
    assert.ok(s.bio.length >= 10);
  }
});

test('safety validator blocks AI slop, DMs, sensitive info requests, links, and hashtags', () => {
  assert.equal(validateEngagementCommentText('Great video! Keep up the great work!').ok, false);
  assert.equal(validateEngagementCommentText('DM me your email so we can collab').ok, false);
  assert.equal(validateEngagementCommentText('how old are you and where do you live').ok, false);
  assert.equal(validateEngagementCommentText('check out https://spam.example.com').ok, false);
  assert.equal(validateEngagementCommentText('clean transition #edits #viral').ok, false);
  assert.equal(validateEngagementCommentText('what song is this? the beat cut landed right').ok, true);
  assert.equal(validateEngagementCommentText('the color grade on that second shot works well').ok, true);
});

test('pacing blocks instant likes on fresh uploads and ramps gradually', () => {
  assert.equal(
    computeAllowedAutoLikesForAge({ videoAgeMinutes: 5, minVideoAgeMinutes: 20, maxAutoLikesPerVideo: 14 }),
    0,
  );
  assert.equal(
    computeAllowedAutoLikesForAge({ videoAgeMinutes: 25, minVideoAgeMinutes: 20, maxAutoLikesPerVideo: 14 }),
    1,
  );
  const atOneDay = computeAllowedAutoLikesForAge({
    videoAgeMinutes: 24 * 60,
    minVideoAgeMinutes: 20,
    maxAutoLikesPerVideo: 14,
  });
  assert.ok(atOneDay >= 4 && atOneDay <= 7, `Expected gradual ramp, got ${atOneDay}`);
  assert.equal(
    computeAllowedAutoLikesForAge({ videoAgeMinutes: 10000, minVideoAgeMinutes: 20, maxAutoLikesPerVideo: 14 }),
    14,
  );
});

test('tick cooldown and comment cooldown prevent spam', () => {
  const now = Date.parse('2026-12-31T12:00:00Z');
  const recentTick = {
    ...DEFAULT_ENGAGEMENT_BOT_CONFIG,
    lastTickAt: new Date(now - 2 * 60000).toISOString(),
  };
  assert.equal(canRunEngagementTickNow(recentTick, now).ok, false);

  const oldTick = {
    ...DEFAULT_ENGAGEMENT_BOT_CONFIG,
    lastTickAt: new Date(now - 20 * 60000).toISOString(),
  };
  assert.equal(canRunEngagementTickNow(oldTick, now).ok, true);

  assert.equal(
    canVideoReceiveAutoComment({
      video: {
        videoId: 'v1',
        createdAt: new Date(now - 10 * 60000).toISOString(),
        autoLikesCount: 0,
        autoCommentsCount: 0,
      },
      config: DEFAULT_ENGAGEMENT_BOT_CONFIG,
      nowMs: now,
    }),
    false,
  );

  assert.equal(
    canVideoReceiveAutoComment({
      video: {
        videoId: 'v1',
        createdAt: new Date(now - 120 * 60000).toISOString(),
        autoLikesCount: 0,
        autoCommentsCount: 1,
        lastAutoCommentAt: new Date(now - 15 * 60000).toISOString(),
      },
      config: DEFAULT_ENGAGEMENT_BOT_CONFIG,
      nowMs: now,
    }),
    false,
  );

  assert.equal(
    canVideoReceiveAutoComment({
      video: {
        videoId: 'v1',
        createdAt: new Date(now - 120 * 60000).toISOString(),
        autoLikesCount: 0,
        autoCommentsCount: 1,
        lastAutoCommentAt: new Date(now - 120 * 60000).toISOString(),
      },
      config: DEFAULT_ENGAGEMENT_BOT_CONFIG,
      nowMs: now,
    }),
    true,
  );
});

test('prompt builder includes anti-DM and anti-slop rules', () => {
  const { systemInstruction, prompt } = buildOrganicCommentPrompt({
    account: { tone: 'observant', interests: ['Anime edits'] },
    videoTitle: 'Midnight train cut',
    videoCaption: 'testing speed ramps',
    category: 'Anime edits',
    existingComments: ['nice timing'],
  });
  assert.match(systemInstruction, /NEVER ask to DM/i);
  assert.match(systemInstruction, /great video/i);
  assert.match(prompt, /Midnight train cut/);
});
