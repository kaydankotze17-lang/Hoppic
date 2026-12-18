import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  HOPPIC_ACHIEVEMENTS,
  HOPXP_RULES,
  canAwardRuleToday,
  computeLevelFromXp,
  isConstructiveCommentBody,
  mergeUserAchievements,
} from './hopxp';
import type { HopXpTransactionRecord } from './types';

describe('HopXP Engine', () => {
  it('computes level progression cleanly and never removes earned levels', () => {
    const l1 = computeLevelFromXp(0);
    assert.equal(l1.level, 1);
    assert.equal(l1.nextLevelXp, 100);
    assert.equal(l1.xpNeededForNext, 100);

    const l2 = computeLevelFromXp(100);
    assert.equal(l2.level, 2);
    assert.equal(l2.currentLevelXp, 100);
    assert.equal(l2.nextLevelXp, 240);

    // Even if XP were somehow lower than floorLevel, level never regresses
    const preserved = computeLevelFromXp(50, 3);
    assert.equal(preserved.level, 3);
  });

  it('rejects low-effort or repeated-character spam comments from earning XP', () => {
    assert.equal(isConstructiveCommentBody('nice'), false);
    assert.equal(isConstructiveCommentBody('aaaaaaaaaaaaaaa'), false);
    assert.equal(isConstructiveCommentBody('Clean velocity sync on the drop!'), true);
  });

  it('enforces per-rule daily caps to prevent farming', () => {
    const today = '2026-12-17';
    const tx: HopXpTransactionRecord[] = [];
    for (let i = 0; i < (HOPXP_RULES.video_upload.dailyCap || 3); i += 1) {
      assert.equal(canAwardRuleToday(tx, 'u1', 'video_upload', today), true);
      tx.push({
        id: `xp_${i}`,
        userId: 'u1',
        ruleKey: 'video_upload',
        xpDelta: HOPXP_RULES.video_upload.xpAmount,
        reason: 'Upload',
        referenceId: `vid_${i}`,
        dedupeKey: `upload:${i}`,
        createdAt: `${today}T12:00:00.000Z`,
      });
    }
    assert.equal(canAwardRuleToday(tx, 'u1', 'video_upload', today), false);
    // Other users are unaffected
    assert.equal(canAwardRuleToday(tx, 'u2', 'video_upload', today), true);
  });

  it('covers all 5 required achievement categories with rarity basis', () => {
    const categories = new Set(HOPPIC_ACHIEVEMENTS.map((a) => a.category));
    assert.equal(categories.has('creator'), true);
    assert.equal(categories.has('community'), true);
    assert.equal(categories.has('collaboration'), true);
    assert.equal(categories.has('discovery'), true);
    assert.equal(categories.has('consistency'), true);
    for (const a of HOPPIC_ACHIEVEMENTS) {
      assert.ok(a.rarityBasis.length > 5);
    }
  });

  it('only marks featured achievements if actually unlocked by the user', () => {
    const merged = mergeUserAchievements(
      'u1',
      [{ achievementId: 'ach_first_edit', userId: 'u1', progress: 1, unlockedAt: '2026-12-17T00:00:00Z' }],
      ['ach_first_edit', 'ach_dedicated_creator'],
    );
    const unlockedFeatured = merged.find((a) => a.id === 'ach_first_edit');
    const lockedAttemptedFeature = merged.find((a) => a.id === 'ach_dedicated_creator');
    assert.equal(unlockedFeatured?.featured, true);
    assert.equal(lockedAttemptedFeature?.featured, false);
  });
});
