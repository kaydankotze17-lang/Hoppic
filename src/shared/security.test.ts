import test from 'node:test';
import assert from 'node:assert/strict';
import {
  scanForSecrets,
  validateUploadSignature,
  canAccessGroupAgeCategory,
  canTriageQueueItem,
  canManageFounderPromos,
  validateCommentAttachmentMime,
  calculateGroupLevel,
  getGroupUploadCapBytes,
} from './security';

test('Secret Send Warning detects API tokens and redacts them', () => {
  const result = scanForSecrets('Here is my key sk_live_99887766554433221100 please check');
  assert.equal(result.hasPotentialSecret, true);
  assert.equal(result.findings.length, 1);
  assert.equal(result.findings[0].redactedPreview.includes('998877665544'), false);
  assert.equal(result.findings[0].redactedPreview.includes('***'), true);

  const safe = scanForSecrets('Loving the misty canopy shot in HopPic Forest!');
  assert.equal(safe.hasPotentialSecret, false);
});

test('Upload Guard rejects spoofed extensions and executable headers', () => {
  const exeBytes = new Uint8Array([0x4d, 0x5a, 0x90, 0x00, 0x03, 0, 0, 0, 0, 0, 0, 0, 0]);
  const exeResult = validateUploadSignature(exeBytes, 'video/mp4', 'video', 50 * 1024 * 1024);
  assert.equal(exeResult.ok, false);

  const validMp4 = new Uint8Array([0, 0, 0, 0x18, 0x66, 0x74, 0x79, 0x70, 0x69, 0x73, 0x6f, 0x6d, 0]);
  const mp4Result = validateUploadSignature(validMp4, 'video/mp4', 'video', 50 * 1024 * 1024);
  assert.equal(mp4Result.ok, true);
  assert.equal(mp4Result.detectedType, 'mp4');
});

test('Age eligibility blocks teen accounts from adult 18+ groups', () => {
  assert.equal(canAccessGroupAgeCategory('teen', 'adult'), false);
  assert.equal(canAccessGroupAgeCategory('teen', 'teen'), true);
  assert.equal(canAccessGroupAgeCategory('adult', 'adult'), true);
  assert.equal(canAccessGroupAgeCategory('adult', 'teen'), true);
});

test('Teen junior triage cannot access adult-sensitive queues', () => {
  assert.equal(canTriageQueueItem('triage_junior', true), false);
  assert.equal(canTriageQueueItem('triage_junior', false), true);
  assert.equal(canTriageQueueItem('triage_member', true), true);
});

test('Founder-only Hype promo access blocks moderators and other staff', () => {
  assert.equal(canManageFounderPromos('founder'), true);
  assert.equal(canManageFounderPromos('moderator'), false);
  assert.equal(canManageFounderPromos('triage_lead'), false);
  assert.equal(canManageFounderPromos('approved_creator'), false);
});

test('Comments disallow GIF and video attachments while permitting JPEG/PNG', () => {
  assert.equal(validateCommentAttachmentMime('image/gif'), false);
  assert.equal(validateCommentAttachmentMime('video/mp4'), false);
  assert.equal(validateCommentAttachmentMime('image/png'), true);
  assert.equal(validateCommentAttachmentMime('image/jpeg'), true);
});

test('Group level and upload cap scale along provisional Hype thresholds', () => {
  assert.equal(calculateGroupLevel(0), 0);
  assert.equal(calculateGroupLevel(15), 4);
  assert.equal(calculateGroupLevel(150), 10);
  assert.equal(getGroupUploadCapBytes(0), 10 * 1024 * 1024);
  assert.equal(getGroupUploadCapBytes(10), 250 * 1024 * 1024);
});
