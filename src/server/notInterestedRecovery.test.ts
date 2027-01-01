import test from 'node:test';
import assert from 'node:assert/strict';
import { createCleanInitialDatabase } from './storeCore';
import { signSessionId, SESSION_COOKIE_NAME } from './auth';
import { handleWebApiRequest, type WebApiPlatformAdapter } from './webApi';
import { EXTERNAL_SOURCE_ACCOUNT } from '../shared/feedScrollRules';

function makeAdapter(db: ReturnType<typeof createCleanInitialDatabase>): WebApiPlatformAdapter {
  return {
    runtime: 'node',
    env: {},
    loadDb: async () => db,
    saveDb: async () => {},
    getScrapeStatus: async () => ({ ...db.scrapeState }),
    runScrapeBatch: async () => ({ ...db.scrapeState }),
  };
}

function makeAuthCookie(db: ReturnType<typeof createCleanInitialDatabase>, userId: string): string {
  const sessionId = `sess_test_${userId}`;
  const nowIso = new Date().toISOString();
  db.sessions.push({
    id: sessionId,
    userId,
    userAgent: 'hoppic-test-agent',
    createdAt: nowIso,
    lastSeenAt: nowIso,
  });
  const signed = signSessionId(sessionId, {});
  return `${SESSION_COOKIE_NAME}=${encodeURIComponent(signed)}`;
}

test('not-interested blocks hiding own video, ignores guest excludeIds when signed in, and supports DELETE undo + full reset', async () => {
  const db = createCleanInitialDatabase(0);
  const userA = {
    ...db.users[0],
    id: 'usr_owner_a',
    username: 'ownera',
    displayName: 'Owner A',
    email: 'ownera@example.com',
    role: 'standard' as const,
    status: 'active' as const,
    notInterestedVideoIds: [] as string[],
    notInterestedTags: [] as string[],
    notInterestedCreatorIds: [] as string[],
    recommendationHistoryCount: 0,
  };
  const userB = {
    ...userA,
    id: 'usr_other_b',
    username: 'otherb',
    displayName: 'Other B',
    email: 'otherb@example.com',
    notInterestedVideoIds: [] as string[],
    notInterestedTags: [] as string[],
    notInterestedCreatorIds: [] as string[],
  };
  db.users = [userA, userB];

  const ownVideo = {
    id: 'vid_own_1',
    creatorId: userA.id,
    creatorUsername: userA.username,
    creatorDisplayName: userA.displayName,
    creatorAvatarUrl: '',
    title: 'My own clip',
    caption: '',
    hashtags: ['customtag', 'viral'],
    soundTitle: 'Original Audio',
    soundPermittedReuse: false,
    videoUrl: '/uploads/own.mp4',
    posterUrl: '',
    mimeType: 'video/mp4',
    fileSizeBytes: 1000,
    durationSec: 10,
    trimStartSec: 0,
    trimEndSec: 10,
    textOverlay: '',
    visibility: 'public' as const,
    processingStatus: 'ready' as const,
    rightsBasis: 'original_creator' as const,
    sourceAttribution: '',
    allowComments: 'everyone' as const,
    allowDownloads: true,
    watermarkIncludeCreator: false,
    isFeatured: false,
    isArchived: false,
    archivedAt: null,
    likesCount: 0,
    commentsCount: 0,
    repostsCount: 0,
    savesCount: 0,
    downloadsCount: 0,
    viewsCount: 0,
    createdAt: new Date().toISOString(),
  };
  const externalVideo = {
    ...ownVideo,
    id: 'vid_ext_1',
    creatorId: EXTERNAL_SOURCE_ACCOUNT.id,
    creatorUsername: EXTERNAL_SOURCE_ACCOUNT.username,
    creatorDisplayName: EXTERNAL_SOURCE_ACCOUNT.displayName,
    title: 'External clip',
    hashtags: ['meme', 'funny', 'viral', 'cats'],
  };
  db.videos = [ownVideo, externalVideo];

  const adapter = makeAdapter(db);
  const cookieA = makeAuthCookie(db, userA.id);
  const cookieB = makeAuthCookie(db, userB.id);

  // 1. User A cannot mark their own video as Not interested
  const selfRes = await handleWebApiRequest(
    new Request('http://localhost/api/videos/vid_own_1/not-interested', {
      method: 'POST',
      headers: { Cookie: cookieA, Origin: 'http://localhost' },
    }),
    adapter,
  );
  assert.equal(selfRes.status, 400);
  assert.equal(userA.notInterestedVideoIds.length, 0);

  // 2. User A marks external video as Not interested -> broad tags ('meme','funny','viral') are skipped
  const hideRes = await handleWebApiRequest(
    new Request('http://localhost/api/videos/vid_ext_1/not-interested', {
      method: 'POST',
      headers: { Cookie: cookieA, Origin: 'http://localhost' },
    }),
    adapter,
  );
  assert.equal(hideRes.status, 200);
  const hideJson = (await hideRes.json()) as { hiddenTags: string[] };
  assert.deepEqual(hideJson.hiddenTags, ['cats']);
  assert.deepEqual(userA.notInterestedVideoIds, ['vid_ext_1']);

  // 3. show_less signal on external video NEVER adds EXTERNAL_SOURCE_ACCOUNT to dislikedCreatorIds
  const sigRes = await handleWebApiRequest(
    new Request('http://localhost/api/videos/vid_ext_1/signal', {
      method: 'POST',
      headers: {
        Cookie: cookieA,
        Origin: 'http://localhost',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ type: 'show_less' }),
    }),
    adapter,
  );
  assert.equal(sigRes.status, 200);
  assert.equal(
    userA.recState?.dislikedCreatorIds.includes(EXTERNAL_SOURCE_ACCOUNT.id),
    false,
  );

  // 4. Switching to User B ignores stale browser excludeIds query param completely
  const feedB = await handleWebApiRequest(
    new Request('http://localhost/api/feed?tab=for_you&excludeIds=vid_own_1,vid_ext_1', {
      headers: { Cookie: cookieB },
    }),
    adapter,
  );
  const feedBJson = (await feedB.json()) as { videos: Array<{ id: string }> };
  assert.equal(feedBJson.videos.length, 2);

  // 5. Even if User A somehow had their own video ID hidden in DB, GET /api/feed safety net still shows it
  userA.notInterestedVideoIds.push('vid_own_1');
  const feedA = await handleWebApiRequest(
    new Request('http://localhost/api/feed?tab=for_you', {
      headers: { Cookie: cookieA },
    }),
    adapter,
  );
  const feedAJson = (await feedA.json()) as { videos: Array<{ id: string }> };
  assert.deepEqual(feedAJson.videos.map((v) => v.id), ['vid_own_1']);

  // 6. DELETE /api/videos/:id/not-interested restores vid_ext_1 immediately
  const undoRes = await handleWebApiRequest(
    new Request('http://localhost/api/videos/vid_ext_1/not-interested', {
      method: 'DELETE',
      headers: { Cookie: cookieA, Origin: 'http://localhost' },
    }),
    adapter,
  );
  assert.equal(undoRes.status, 200);
  assert.equal(userA.notInterestedVideoIds.includes('vid_ext_1'), false);
  assert.equal(userA.notInterestedTags.includes('cats'), false);

  // 7. POST /api/profile/clear-recommendations clears all hidden lists including creators
  userA.notInterestedCreatorIds = ['usr_someone'];
  const clearRes = await handleWebApiRequest(
    new Request('http://localhost/api/profile/clear-recommendations', {
      method: 'POST',
      headers: { Cookie: cookieA, Origin: 'http://localhost' },
    }),
    adapter,
  );
  assert.equal(clearRes.status, 200);
  assert.deepEqual(userA.notInterestedVideoIds, []);
  assert.deepEqual(userA.notInterestedTags, []);
  assert.deepEqual(userA.notInterestedCreatorIds, []);
});
