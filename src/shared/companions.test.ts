/**
 * @file src/shared/companions.test.ts
 * @description Unit tests for HopPic view deduplication window, server-verified Account Age
 * badges, and HopPets daily companion evolution logic.
 */

import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  VIEW_DEDUPE_WINDOW_MS,
  computeAccountAgeBadge,
  computePetLevelAndStage,
  sanitizePetName,
  shouldCountVideoView,
} from './companions.ts';

describe('shouldCountVideoView (24h rolling deduplication)', () => {
  const base = Date.UTC(2026, 11, 18, 12, 0, 0);

  it('counts the first view when no prior timestamp exists', () => {
    assert.equal(shouldCountVideoView(undefined, base), true);
    assert.equal(shouldCountVideoView(null, base), true);
  });

  it('blocks duplicate view pings inside the 24-hour rolling window', () => {
    const tenMinutesAgo = new Date(base - 10 * 60_000).toISOString();
    const twentyThreeHoursAgo = new Date(base - (VIEW_DEDUPE_WINDOW_MS - 1_000)).toISOString();
    assert.equal(shouldCountVideoView(tenMinutesAgo, base), false);
    assert.equal(shouldCountVideoView(twentyThreeHoursAgo, base), false);
  });

  it('counts a new view once the 24-hour cooldown expires', () => {
    const expired = new Date(base - VIEW_DEDUPE_WINDOW_MS - 1_000).toISOString();
    assert.equal(shouldCountVideoView(expired, base), true);
  });

  it('recovers gracefully if an invalid timestamp is stored', () => {
    assert.equal(shouldCountVideoView('not-a-date', base), true);
  });
});

describe('computeAccountAgeBadge (immutable createdAt verification)', () => {
  const now = Date.UTC(2026, 11, 18, 12, 0, 0);
  const daysAgo = (days: number) => new Date(now - days * 86_400_000).toISOString();

  it('classifies brand new accounts as Newcomer', () => {
    const badge = computeAccountAgeBadge(daysAgo(2), now);
    assert.equal(badge.id, 'newcomer');
    assert.equal(badge.daysOld, 2);
  });

  it('classifies 7-29 day accounts as week+ member', () => {
    const badge = computeAccountAgeBadge(daysAgo(14), now);
    assert.equal(badge.id, 'week');
  });

  it('classifies 30-89 day accounts as 1+ month regular', () => {
    const badge = computeAccountAgeBadge(daysAgo(45), now);
    assert.equal(badge.id, 'month');
  });

  it('classifies 90-179 day accounts as 3+ months trusted', () => {
    const badge = computeAccountAgeBadge(daysAgo(120), now);
    assert.equal(badge.id, 'quarter');
  });

  it('classifies 180-364 day accounts as 6+ months veteran', () => {
    const badge = computeAccountAgeBadge(daysAgo(240), now);
    assert.equal(badge.id, 'half_year');
  });

  it('classifies 1 year accounts as year pioneer and 2+ years as multi_year', () => {
    assert.equal(computeAccountAgeBadge(daysAgo(400), now).id, 'year');
    assert.equal(computeAccountAgeBadge(daysAgo(800), now).id, 'multi_year');
  });

  it('clamps future createdAt timestamps to 0 days (no negative age exploit)', () => {
    const future = new Date(now + 10 * 86_400_000).toISOString();
    const badge = computeAccountAgeBadge(future, now);
    assert.equal(badge.daysOld, 0);
    assert.equal(badge.id, 'newcomer');
  });
});

describe('HopPets companion helpers', () => {
  it('sanitizes pet names cleanly and enforces length bounds', () => {
    assert.deepEqual(sanitizePetName('  Mochi   Fox!!  '), { ok: true, name: 'Mochi Fox!!' });
    assert.equal(sanitizePetName('').ok, false);
    assert.equal(sanitizePetName('a').ok, false);
    assert.equal(sanitizePetName('SuperLongCompanionNameForTestingPurposes').ok, false);
  });

  it('computes progressive pet level and evolution stage from XP', () => {
    const egg = computePetLevelAndStage(0);
    assert.equal(egg.level, 1);
    assert.equal(egg.stage.id, 'egg');

    const hatchling = computePetLevelAndStage(100);
    assert.ok(hatchling.level >= 2);
    assert.equal(hatchling.stage.id, 'hatchling');

    const legend = computePetLevelAndStage(2000);
    assert.equal(legend.stage.id, 'legend');
    assert.equal(legend.progressPct, 100);
  });
});
