import assert from 'node:assert/strict';
import test from 'node:test';
import worker from '../worker';
import { EXTERNAL_SOURCE_ACCOUNT } from '../shared/feedScrollRules';
import { ensureSeedExternalVideos, SEED_EXTERNAL_VIDEOS } from '../shared/seedExternalVideos';
import type { VideoRecord } from '../shared/types';

test('SEED_EXTERNAL_VIDEOS contains 100 unique balanced native MP4 videos across all 4 categories', () => {
  assert.equal(SEED_EXTERNAL_VIDEOS.length, 100);
  const seenIds = new Set<string>();
  const seenUrls = new Set<string>();
  const counts: Record<string, number> = {};

  for (const item of SEED_EXTERNAL_VIDEOS) {
    assert.ok(item.id.startsWith('vid_ext_'));
    assert.ok(!seenIds.has(item.id), `duplicate id ${item.id}`);
    assert.ok(!seenUrls.has(item.u), `duplicate url ${item.u}`);
    assert.ok(item.v.startsWith('https://'), `videoUrl must be https: ${item.v}`);
    assert.ok(item.p.startsWith('https://'), `posterUrl must be https: ${item.p}`);
    seenIds.add(item.id);
    seenUrls.add(item.u);
    const primary = item.h[0] || 'unknown';
    counts[primary] = (counts[primary] || 0) + 1;
  }

  assert.equal(counts.meme, 25);
  assert.equal(counts.animeedit, 25);
  assert.equal(counts.educational, 25);
  assert.equal(counts.trending, 25);
});

test('ensureSeedExternalVideos populates empty databases and is idempotent', () => {
  const db: { videos: VideoRecord[] } = { videos: [] };
  const addedFirst = ensureSeedExternalVideos(db, {
    id: EXTERNAL_SOURCE_ACCOUNT.id,
    username: EXTERNAL_SOURCE_ACCOUNT.username,
    displayName: EXTERNAL_SOURCE_ACCOUNT.displayName,
    avatarUrl: '',
  }, 20);
  assert.equal(addedFirst, 100);
  assert.equal(db.videos.length, 100);
  assert.equal(db.videos[0]?.playbackMode, 'native_video');
  assert.equal(db.videos[0]?.processingStatus, 'ready');
  assert.equal(db.videos[0]?.visibility, 'public');

  const addedSecond = ensureSeedExternalVideos(db, {
    id: EXTERNAL_SOURCE_ACCOUNT.id,
    username: EXTERNAL_SOURCE_ACCOUNT.username,
    displayName: EXTERNAL_SOURCE_ACCOUNT.displayName,
    avatarUrl: '',
  }, 20);
  assert.equal(addedSecond, 0);
  assert.equal(db.videos.length, 100);
});

test('Cloudflare Worker /api/feed returns real videos immediately without filesystem or Supabase', async () => {
  const req = new Request('https://hoppic.test/api/feed?tab=for_you&limit=20&offset=0');
  const res = await worker.fetch(req, { HOPPIC_ENVIRONMENT: 'production' });
  assert.equal(res.status, 200);
  const body = (await res.json()) as {
    videos: VideoRecord[];
    totalCount: number;
    hasMore: boolean;
  };
  assert.equal(body.videos.length, 20);
  assert.ok(body.totalCount >= 100);
  assert.equal(body.hasMore, true);
  assert.ok(body.videos.every((v) => v.playbackMode === 'native_video' && v.videoUrl.startsWith('https://')));
  // First 4 videos are balanced across distinct categories (meme, animeedit, educational, trending)
  const firstFourCats = new Set(body.videos.slice(0, 4).map((v) => v.hashtags[0]));
  assert.equal(firstFourCats.size, 4);
});
