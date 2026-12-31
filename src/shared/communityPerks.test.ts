import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  calculateCommunityPerkLevel,
  formatStorageBytes,
  hasCommunityPerk,
  isAnimatedMediaUrl,
  WEEK_MS,
} from './communityPerks.ts';

const NOW = Date.parse('2026-12-31T00:00:00Z');
const agoWeeks = (weeks: number) => new Date(NOW - weeks * WEEK_MS).toISOString();
const agoDays = (days: number) => new Date(NOW - days * 24 * 60 * 60 * 1000).toISOString();

test('new small community stays at Level 0 with no animated perks', () => {
  const status = calculateCommunityPerkLevel({ memberCount: 3, createdAt: agoDays(2), nowMs: NOW });
  assert.equal(status.level, 0);
  assert.equal(hasCommunityPerk(status, 'animated_icon'), false);
  assert.equal(hasCommunityPerk(status, 'animated_banner'), false);
  assert.equal(hasCommunityPerk(status, 'vanity_link'), false);
  assert.equal(hasCommunityPerk(status, 'discoverable'), false);
  assert.equal(status.membersNeededForNext, 7);
});

test('Level 1 unlocks animated icon at 10 members without needing hype points', () => {
  const status = calculateCommunityPerkLevel({ memberCount: 10, createdAt: agoDays(0), nowMs: NOW });
  assert.equal(status.level, 1);
  assert.equal(hasCommunityPerk(status, 'animated_icon'), true);
  assert.equal(hasCommunityPerk(status, 'animated_banner'), false);
  assert.equal(hasCommunityPerk(status, 'vanity_link'), false);
});

test('Level 2 unlocks animated banner and extra storage at 100 members and 1 week old', () => {
  const tooYoung = calculateCommunityPerkLevel({ memberCount: 120, createdAt: agoDays(3), nowMs: NOW });
  assert.equal(tooYoung.level, 1);
  assert.equal(hasCommunityPerk(tooYoung, 'animated_banner'), false);

  const eligible = calculateCommunityPerkLevel({ memberCount: 120, createdAt: agoWeeks(1), nowMs: NOW });
  assert.equal(eligible.level, 2);
  assert.equal(hasCommunityPerk(eligible, 'animated_icon'), true);
  assert.equal(hasCommunityPerk(eligible, 'animated_banner'), true);
  assert.equal(hasCommunityPerk(eligible, 'extra_storage'), true);
  assert.equal(hasCommunityPerk(eligible, 'vanity_link'), false);
});

test('Level 4 requires strictly above 1,000 members AND at least 8 weeks old', () => {
  const exact1000 = calculateCommunityPerkLevel({ memberCount: 1000, createdAt: agoWeeks(12), nowMs: NOW });
  assert.equal(exact1000.level, 3);
  assert.equal(hasCommunityPerk(exact1000, 'vanity_link'), false);
  assert.equal(hasCommunityPerk(exact1000, 'discoverable'), false);
  assert.equal(exact1000.membersNeededForNext, 1);

  const tooYoung = calculateCommunityPerkLevel({ memberCount: 1500, createdAt: agoDays(55), nowMs: NOW });
  assert.equal(tooYoung.level, 3);
  assert.equal(hasCommunityPerk(tooYoung, 'discoverable'), false);
  assert.equal(tooYoung.daysNeededForNext, 1);

  const maxLevel = calculateCommunityPerkLevel({ memberCount: 1001, createdAt: agoDays(56), nowMs: NOW });
  assert.equal(maxLevel.level, 4);
  assert.equal(maxLevel.maxTierEligible, true);
  assert.equal(hasCommunityPerk(maxLevel, 'animated_icon'), true);
  assert.equal(hasCommunityPerk(maxLevel, 'animated_banner'), true);
  assert.equal(hasCommunityPerk(maxLevel, 'vanity_link'), true);
  assert.equal(hasCommunityPerk(maxLevel, 'discoverable'), true);
  assert.equal(formatStorageBytes(maxLevel.tier.storagePoolBytes), '3 GB');
});

test('isAnimatedMediaUrl detects animated GIF and APNG URLs', () => {
  assert.equal(isAnimatedMediaUrl('https://cdn.example.com/icon.gif?v=1'), true);
  assert.equal(isAnimatedMediaUrl('data:image/gif;base64,R0lGODlh'), true);
  assert.equal(isAnimatedMediaUrl('https://cdn.example.com/icon.png'), false);
});
