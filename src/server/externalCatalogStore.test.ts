import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { EXTERNAL_SOURCE_ACCOUNT, SCRAPE_CATEGORY_ORDER } from '../shared/feedScrollRules';
import {
  appendExternalVideosToDisk,
  computeExternalCategoryCounts,
  fromCompactExternalVideo,
  loadExternalCatalogFromDisk,
  rewriteExternalCatalogToDisk,
  setExternalCatalogPathForTests,
  toCompactExternalVideo,
} from './externalCatalogStore';
import {
  COUB_TAG_QUERIES,
  DAILYMOTION_CHANNELS,
  DAILYMOTION_QUERIES,
  YOUTUBE_SEARCH_QUERIES,
  buildDailymotionTimeWindows,
  buildVideoRecordFromScraped,
} from './scraperCore';

const TEST_ACCOUNT = {
  id: EXTERNAL_SOURCE_ACCOUNT.id,
  username: EXTERNAL_SOURCE_ACCOUNT.username,
  displayName: EXTERNAL_SOURCE_ACCOUNT.displayName,
  avatarUrl: '',
};

test('compact external video round-trips cleanly and shrinks payload', () => {
  const full = buildVideoRecordFromScraped(
    {
      sourceUrl: 'https://coub.com/view/test123',
      platformName: 'Coub',
      title: 'Epic funny gaming moment',
      authorHandle: 'Tester',
      posterUrl: 'https://coub-attachments.akamaized.net/test.jpg',
      directVideoUrl: 'https://coub-attachments.akamaized.net/test.mp4',
      embedUrl: null,
      audioUrl: 'https://coub-attachments.akamaized.net/test.mp3',
      playbackMode: 'native_video',
      durationSec: 12,
      tags: ['gaming', 'funny'],
    },
    'meme',
    TEST_ACCOUNT,
  );
  const compact = toCompactExternalVideo(full);
  const restored = fromCompactExternalVideo(compact, TEST_ACCOUNT);

  assert.equal(restored.id, full.id);
  assert.equal(restored.title, full.title);
  assert.equal(restored.creatorId, EXTERNAL_SOURCE_ACCOUNT.id);
  assert.equal(restored.videoUrl, full.videoUrl);
  assert.equal(restored.externalAudioUrl, full.externalAudioUrl);
  assert.equal(restored.playbackMode, 'native_video');
  assert.deepEqual(restored.hashtags, full.hashtags);

  assert.ok(
    JSON.stringify(compact).length < JSON.stringify(full).length * 0.65,
    'compact JSONL format should save at least 35% size per video',
  );
});

test('append-only external catalog persists and deduplicates across all 4 categories', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'hoppic-catalog-test-'));
  const filePath = path.join(tmpDir, 'external-catalog.jsonl');
  setExternalCatalogPathForTests(filePath);
  try {
    const samples = SCRAPE_CATEGORY_ORDER.map((cat, idx) =>
      buildVideoRecordFromScraped(
        {
          sourceUrl: `https://www.dailymotion.com/video/testcat${idx}`,
          platformName: 'Dailymotion',
          title: `Sample ${cat} clip ${idx}`,
          authorHandle: 'Creator',
          posterUrl: 'https://s1.dmcdn.net/thumb.jpg',
          directVideoUrl: '',
          embedUrl: `https://www.dailymotion.com/embed/video/testcat${idx}`,
          playbackMode: 'upgraded_embed',
          durationSec: 45,
          tags: [cat],
        },
        cat,
        TEST_ACCOUNT,
      ),
    );
    const nativeVideo = { ...samples[0], id: 'vid_native_1', creatorId: 'usr_real_user' };

    rewriteExternalCatalogToDisk([...samples, nativeVideo]);
    // Append duplicate + 1 new item
    const extra = buildVideoRecordFromScraped(
      {
        sourceUrl: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
        platformName: 'YouTube Shorts',
        title: 'Fresh viral clip 2026',
        authorHandle: 'CaseOh',
        posterUrl: 'https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg',
        directVideoUrl: '',
        embedUrl: 'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ',
        playbackMode: 'upgraded_embed',
        durationSec: 30,
        tags: ['gaming'],
      },
      'random',
      TEST_ACCOUNT,
    );
    appendExternalVideosToDisk([samples[0], nativeVideo, extra]);

    const loaded = loadExternalCatalogFromDisk(TEST_ACCOUNT);
    assert.equal(loaded.length, 5);
    assert.equal(loaded.some((v) => v.id === 'vid_native_1'), false);
    assert.deepEqual(computeExternalCategoryCounts(loaded), {
      meme: 1,
      anime_movie_edits: 1,
      educational: 1,
      random: 2,
    });
  } finally {
    setExternalCatalogPathForTests(null);
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('scraper source matrices cover 100K-scale real inventory across all 4 categories', () => {
  const totalCoubTags = SCRAPE_CATEGORY_ORDER.reduce((s, c) => s + COUB_TAG_QUERIES[c].length, 0);
  const totalDmQueries = SCRAPE_CATEGORY_ORDER.reduce((s, c) => s + DAILYMOTION_QUERIES[c].length, 0);
  const totalDmChannels = SCRAPE_CATEGORY_ORDER.reduce((s, c) => s + DAILYMOTION_CHANNELS[c].length, 0);
  const totalYtQueries = SCRAPE_CATEGORY_ORDER.reduce((s, c) => s + YOUTUBE_SEARCH_QUERIES[c].length, 0);
  const windows = buildDailymotionTimeWindows();

  assert.ok(totalCoubTags >= 150, `Expected >=150 Coub tags, got ${totalCoubTags}`);
  assert.ok(totalDmQueries >= 100, `Expected >=100 Dailymotion queries, got ${totalDmQueries}`);
  assert.ok(totalDmChannels >= 14, `Expected >=14 Dailymotion channels, got ${totalDmChannels}`);
  assert.ok(totalYtQueries >= 80, `Expected >=80 YouTube queries, got ${totalYtQueries}`);
  assert.ok(windows.length >= 20, `Expected >=20 half-year windows, got ${windows.length}`);
  assert.ok(windows[0].after < windows[0].before);
});
