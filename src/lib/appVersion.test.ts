import assert from 'node:assert/strict';
import test from 'node:test';
import { isValidBuildId, shouldTriggerVersionReload } from './appVersion.ts';

test('isValidBuildId validates clean build identifiers and rejects unsafe strings', () => {
  assert.equal(isValidBuildId('20270102105700'), true);
  assert.equal(isValidBuildId('v1.3.1-abc123'), true);
  assert.equal(isValidBuildId(''), false);
  assert.equal(isValidBuildId('a'), false);
  assert.equal(isValidBuildId('../evil'), false);
  assert.equal(isValidBuildId('<script>'), false);
  assert.equal(isValidBuildId(null), false);
});

test('shouldTriggerVersionReload only reloads once per cooldown when buildId changes', () => {
  const now = 1_700_000_000_000;

  assert.equal(
    shouldTriggerVersionReload({
      currentBuildId: 'build-001',
      remoteBuildId: 'build-001',
      lastAttemptAtMs: 0,
      nowMs: now,
    }),
    false,
  );

  assert.equal(
    shouldTriggerVersionReload({
      currentBuildId: 'build-001',
      remoteBuildId: 'build-002',
      lastAttemptAtMs: 0,
      nowMs: now,
    }),
    true,
  );

  assert.equal(
    shouldTriggerVersionReload({
      currentBuildId: 'build-001',
      remoteBuildId: 'build-002',
      lastAttemptAtMs: now - 5_000,
      nowMs: now,
    }),
    false,
  );

  assert.equal(
    shouldTriggerVersionReload({
      currentBuildId: 'build-001',
      remoteBuildId: 'build-002',
      lastAttemptAtMs: now - 45_000,
      nowMs: now,
    }),
    true,
  );
});
