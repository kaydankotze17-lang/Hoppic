import assert from 'node:assert/strict';
import test from 'node:test';
import {
  computeSnapScrollTop,
  mergePinnedVideoIntoFeed,
  prependOrMoveVideo,
  resolveTargetSlideIndex,
} from './feedJump';
import type { VideoRecord } from './types';

function makeVideo(id: string, title = id): VideoRecord {
  return {
    id,
    creatorId: 'user_1',
    creatorUsername: 'creator',
    creatorDisplayName: 'Creator',
    creatorAvatarUrl: '',
    title,
    caption: '',
    hashtags: [],
    soundTitle: 'Original Audio',
    soundPermittedReuse: true,
    videoUrl: `https://example.com/${id}.mp4`,
    posterUrl: '',
    durationSeconds: 10,
    viewsCount: 0,
    likesCount: 0,
    commentsCount: 0,
    repostsCount: 0,
    savesCount: 0,
    visibility: 'public',
    allowComments: 'everyone',
    allowDownloads: true,
    watermarkIncludeCreator: true,
    createdAt: '2027-01-01T00:00:00.000Z',
    rightsBasis: 'original_upload',
  } as unknown as VideoRecord;
}

test('prependOrMoveVideo inserts missing video at index 0 without duplicating', () => {
  const list = [makeVideo('a'), makeVideo('b'), makeVideo('c')];
  const next = prependOrMoveVideo(list, makeVideo('outside', 'Outside Video'));
  assert.deepEqual(
    next.map((v) => v.id),
    ['outside', 'a', 'b', 'c'],
  );
  assert.equal(next[0].title, 'Outside Video');
});

test('prependOrMoveVideo moves existing video to front with refreshed metadata', () => {
  const list = [makeVideo('a'), makeVideo('b', 'Old'), makeVideo('c')];
  const next = prependOrMoveVideo(list, makeVideo('b', 'Fresh'));
  assert.deepEqual(
    next.map((v) => v.id),
    ['b', 'a', 'c'],
  );
  assert.equal(next[0].title, 'Fresh');
});

test('resolveTargetSlideIndex finds matching video or returns -1', () => {
  const list = [makeVideo('v1'), makeVideo('v2'), makeVideo('v3')];
  assert.equal(resolveTargetSlideIndex(list, 'v2'), 1);
  assert.equal(resolveTargetSlideIndex(list, '  v3  '), 2);
  assert.equal(resolveTargetSlideIndex(list, 'missing'), -1);
  assert.equal(resolveTargetSlideIndex(list, null), -1);
  assert.equal(resolveTargetSlideIndex([], 'v1'), -1);
});

test('computeSnapScrollTop calculates exact rounded slide offset', () => {
  assert.equal(computeSnapScrollTop(0, 800), 0);
  assert.equal(computeSnapScrollTop(3, 720), 2160);
  assert.equal(computeSnapScrollTop(-2, 720), 0);
  assert.equal(computeSnapScrollTop(2, 0), 0);
});

test('mergePinnedVideoIntoFeed preserves clicked video across racing feed refresh', () => {
  const refreshed = [makeVideo('f1'), makeVideo('f2')];
  const pinned = makeVideo('clicked_999', 'Clicked From Discover');
  const merged = mergePinnedVideoIntoFeed(refreshed, pinned, pinned.id);
  assert.deepEqual(
    merged.map((v) => v.id),
    ['clicked_999', 'f1', 'f2'],
  );
  assert.equal(merged[0].title, 'Clicked From Discover');

  const alreadyInside = [makeVideo('f1'), makeVideo('f2'), makeVideo('clicked_999')];
  const moved = mergePinnedVideoIntoFeed(alreadyInside, null, 'clicked_999');
  assert.deepEqual(
    moved.map((v) => v.id),
    ['clicked_999', 'f1', 'f2'],
  );
});
