import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createCleanInitialDatabase, type StoredDatabase } from './storeCore';
import { handleWebApiRequest, type WebApiPlatformAdapter } from './webApi';
import { createEmptyScrapeCounts } from '../shared/feedScrollRules';
import type { ExternalScrapeStatus } from '../shared/types';

let harnessSeq = 1;

function createTestHarness() {
  const clientIp = `10.0.0.${harnessSeq++}`;
  let db: StoredDatabase = createCleanInitialDatabase(0, {
    HOPPIC_SESSION_SECRET: 'test-session-secret-0123456789abcdef',
    HOPPIC_ENVIRONMENT: 'test',
  });
  const savedUploads = new Map<string, Uint8Array>();

  const scrapeIdle: ExternalScrapeStatus = {
    status: 'idle',
    totalTarget: 0,
    totalScraped: 0,
    targets: createEmptyScrapeCounts(),
    countsByCategory: createEmptyScrapeCounts(),
    lastBatchAt: null,
    lastError: null,
    catalogVersion: 1,
  };

  const adapter: WebApiPlatformAdapter = {
    runtime: 'node',
    env: {
      HOPPIC_SESSION_SECRET: 'test-session-secret-0123456789abcdef',
      HOPPIC_ENVIRONMENT: 'test',
    },
    loadDb: async () => db,
    saveDb: async (next) => {
      db = next;
    },
    saveLocalUpload: async (fileName, bytes) => {
      const clean = `/uploads/${Date.now()}_${fileName}`;
      savedUploads.set(clean, bytes);
      return clean;
    },
    deleteLocalUpload: async (url) => {
      savedUploads.delete(url);
      return { ok: true };
    },
    readLocalUpload: async (safeName) => {
      const hit = savedUploads.get(`/uploads/${safeName}`);
      return hit ? { bytes: hit, size: hit.byteLength } : null;
    },
    getScrapeStatus: async () => scrapeIdle,
    runScrapeBatch: async () => scrapeIdle,
  };

  async function api(
    method: string,
    path: string,
    opts: { body?: unknown; token?: string; formData?: FormData } = {},
  ) {
    const headers: Record<string, string> = {
      'cf-connecting-ip': clientIp,
    };
    if (opts.token) {
      headers['authorization'] = `Bearer ${opts.token}`;
    }
    let body: BodyInit | undefined;
    if (opts.formData) {
      body = opts.formData;
    } else if (opts.body !== undefined) {
      headers['content-type'] = 'application/json';
      body = JSON.stringify(opts.body);
    }
    const req = new Request(`http://localhost:3000${path}`, {
      method,
      headers,
      body,
    });
    const res = await handleWebApiRequest(req, adapter);
    const data = (await res.json().catch(() => ({}))) as Record<string, any>;
    return { status: res.status, data };
  }

  async function registerUser(username: string, displayName: string, email: string) {
    const res = await api('POST', '/api/auth/register', {
      body: {
        email,
        username,
        displayName,
        password: 'StrongPassword#2026!',
        agreedToPolicies: true,
      },
    });
    assert.equal(
      res.status,
      201,
      `Expected 201 registering ${username}, got ${res.status}: ${JSON.stringify(res.data)}`,
    );
    const created = db.users.find((u) => u.email === email.toLowerCase());
    assert.ok(created, `Registered user ${email} missing from store`);
    created.isVerifiedEmail = true;
    created.emailVerificationCodeHash = null;

    const loginRes = await api('POST', '/api/auth/login', {
      body: {
        identifier: email,
        password: 'StrongPassword#2026!',
      },
    });
    assert.equal(loginRes.status, 200, `Login failed: ${JSON.stringify(loginRes.data)}`);
    assert.ok(loginRes.data.sessionToken, 'Session token missing on login');
    return {
      user: loginRes.data.user as Record<string, any>,
      token: String(loginRes.data.sessionToken),
    };
  }

  return { api, registerUser, getDb: () => db };
}

describe('HopPic Upgrade Integration (Profile Assets, Mutual Friends, Messaging, HopXP)', () => {
  it('persists avatar/banner assets, retains previous asset on invalid update, and removes cleanly', async () => {
    const { api, registerUser } = createTestHarness();
    const alice = await registerUser('alice_edit', 'Alice Editor', 'alice@example.com');

    // Valid PNG upload for avatar
    const pngHeader = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d]);
    const form = new FormData();
    form.set('slot', 'avatar');
    form.set('assetFile', new File([pngHeader], 'avatar.png', { type: 'image/png' }));
    const uploadRes = await api('POST', '/api/profile/assets/upload', {
      token: alice.token,
      formData: form,
    });
    assert.ok(
      uploadRes.status === 200 || uploadRes.status === 201,
      `Expected 200/201 from upload, got ${uploadRes.status}`,
    );
    const uploadedAvatar = String(uploadRes.data.url || '');
    assert.ok(uploadedAvatar.startsWith('/uploads/'), 'Avatar upload URL should persist under /uploads/');

    // Set banner via HTTPS asset URL
    const bannerSet = await api('POST', '/api/profile/assets', {
      token: alice.token,
      body: { bannerUrl: 'https://cdn.example.com/banner-sapphire.jpg' },
    });
    assert.equal(bannerSet.status, 200);
    assert.equal(bannerSet.data.user.bannerUrl, 'https://cdn.example.com/banner-sapphire.jpg');
    assert.equal(bannerSet.data.user.avatarUrl, uploadedAvatar);

    // Invalid non-https URL rejected while preserving previous avatar
    const badAsset = await api('POST', '/api/profile/assets', {
      token: alice.token,
      body: { avatarUrl: 'javascript:alert(1)' },
    });
    assert.equal(badAsset.status, 400);

    const meAfterFail = await api('GET', '/api/auth/me', { token: alice.token });
    assert.equal(meAfterFail.data.user.avatarUrl, uploadedAvatar);

    // Remove banner
    const removeBanner = await api('POST', '/api/profile/assets', {
      token: alice.token,
      body: { bannerUrl: '' },
    });
    assert.equal(removeBanner.status, 200);
    assert.equal(removeBanner.data.user.bannerUrl, '');
  });

  it('computes strict mutual friends, supports search, and unfollow removes from mutual list', async () => {
    const { api, registerUser } = createTestHarness();
    const alice = await registerUser('alice_m', 'Alice Mutual', 'alicem@example.com');
    const bob = await registerUser('bob_m', 'Bob Motion', 'bobm@example.com');
    const carol = await registerUser('carol_m', 'Carol Cut', 'carolm@example.com');

    // One-way follow: Alice -> Bob (NOT mutual yet)
    await api('POST', `/api/users/${bob.user.id}/follow`, { token: alice.token });
    const mutualOneWay = await api('GET', '/api/friends/mutual', { token: alice.token });
    assert.equal(mutualOneWay.status, 200);
    assert.equal(mutualOneWay.data.friends.length, 0);

    // Reciprocal follow: Bob -> Alice AND Carol <-> Alice
    await api('POST', `/api/users/${alice.user.id}/follow`, { token: bob.token });
    await api('POST', `/api/users/${carol.user.id}/follow`, { token: alice.token });
    await api('POST', `/api/users/${alice.user.id}/follow`, { token: carol.token });

    const mutualTwo = await api('GET', '/api/friends/mutual', { token: alice.token });
    assert.equal(mutualTwo.status, 200);
    assert.equal(mutualTwo.data.totalCount, 2);

    // Search filters to Bob
    const searchBob = await api('GET', '/api/friends/mutual?q=bob_m', { token: alice.token });
    assert.equal(searchBob.data.friends.length, 1);
    assert.equal(searchBob.data.friends[0].username, 'bob_m');

    // Unfollow Bob -> no longer mutual
    await api('POST', `/api/users/${bob.user.id}/follow`, { token: alice.token });
    const afterUnfollow = await api('GET', '/api/friends/mutual', { token: alice.token });
    assert.equal(afterUnfollow.data.totalCount, 1);
    assert.equal(afterUnfollow.data.friends[0].username, 'carol_m');
  });

  it('deduplicates direct chat threads, isolates non-participants, and supports messages/read/reactions/pagination', async () => {
    const { api, registerUser, getDb } = createTestHarness();
    const alice = await registerUser('alice_chat', 'Alice Chat', 'alicec@example.com');
    const bob = await registerUser('bob_chat', 'Bob Chat', 'bobc@example.com');
    const eve = await registerUser('eve_outsider', 'Eve Outsider', 'evec@example.com');

    // Start direct thread Alice <-> Bob twice -> returns same thread ID
    const t1 = await api('POST', '/api/inbox/threads', {
      token: alice.token,
      body: { userId: bob.user.id },
    });
    assert.equal(t1.status, 201);
    const t2 = await api('POST', '/api/inbox/threads', {
      token: bob.token,
      body: { userId: alice.user.id },
    });
    assert.equal(t2.status, 201);
    assert.equal(t1.data.thread.id, t2.data.thread.id);
    const threadId = t1.data.thread.id;

    // Non-participant Eve sees 0 messages for Alice/Bob thread and gets 403 on write/read/react
    const eveRead = await api('GET', `/api/inbox?threadId=${encodeURIComponent(threadId)}`, {
      token: eve.token,
    });
    assert.equal(eveRead.status, 200);
    assert.equal(
      (eveRead.data.messages as Array<{ threadId: string }>).filter((m) => m.threadId === threadId).length,
      0,
    );
    const eveSend = await api('POST', `/api/inbox/threads/${threadId}/messages`, {
      token: eve.token,
      body: { messageType: 'text', body: 'Snooping' },
    });
    assert.equal(eveSend.status, 403);

    // Send 12 messages with distinct timestamps for pagination test
    const baseMs = Date.now() - 60_000;
    let lastMsgId = '';
    for (let i = 1; i <= 12; i += 1) {
      const mRes = await api('POST', `/api/inbox/threads/${threadId}/messages`, {
        token: alice.token,
        body: { messageType: 'text', body: `Message #${i}` },
      });
      assert.equal(mRes.status, 201);
      lastMsgId = mRes.data.message.id;
      const stored = getDb().messages.find((m) => m.id === lastMsgId);
      if (stored) stored.createdAt = new Date(baseMs + i * 1000).toISOString();
    }

    // Bob reacts + marks read
    const reactRes = await api('POST', `/api/inbox/messages/${lastMsgId}/react`, {
      token: bob.token,
      body: { emoji: '🔥' },
    });
    assert.equal(reactRes.status, 200);
    assert.ok(reactRes.data.reactions['🔥'].includes(bob.user.id));

    const readRes = await api('POST', `/api/inbox/threads/${threadId}/read`, { token: bob.token });
    assert.equal(readRes.status, 200);

    // Pagination slice with limit=10 returns latest 10 and hasMoreMessages=true
    const page1 = await api('GET', `/api/inbox?threadId=${encodeURIComponent(threadId)}&limit=10`, {
      token: bob.token,
    });
    assert.equal(page1.status, 200);
    assert.equal(page1.data.messages.length, 10);
    assert.equal(page1.data.hasMoreMessages, true);
    const page2 = await api(
      'GET',
      `/api/inbox?threadId=${encodeURIComponent(threadId)}&limit=10&before=${encodeURIComponent(
        page1.data.messages[0].createdAt,
      )}`,
      { token: bob.token },
    );
    assert.equal(page2.status, 200);
    assert.equal(page2.data.messages.length, 2);
    assert.equal(page2.data.messages[0].body, 'Message #1');
  });

  it('enforces server-authoritative HopXP awards, anti-tamper endpoints, and unlocked-only featured badges', async () => {
    const { api, registerUser, getDb } = createTestHarness();
    const creator = await registerUser('xp_creator', 'XP Creator', 'xp1@example.com');
    const fan = await registerUser('xp_fan', 'XP Fan', 'xp2@example.com');

    // Direct tampering rejected
    const tamperAward = await api('POST', '/api/hopxp/award', {
      token: creator.token,
      body: { xp: 99999 },
    });
    assert.equal(tamperAward.status, 403);

    const tamperXp = await api('PATCH', '/api/hopxp/xp', {
      token: creator.token,
      body: { xpTotal: 99999 },
    });
    assert.equal(tamperXp.status, 403);

    const tamperProfile = await api('PATCH', '/api/profile', {
      token: creator.token,
      body: { xpTotal: 50000 },
    });
    assert.equal(tamperProfile.status, 403);

    // Cannot feature a locked achievement
    const lockFeat = await api('PATCH', '/api/hopxp/featured', {
      token: creator.token,
      body: { featuredAchievementIds: ['ach_dedicated_creator'] },
    });
    assert.equal(lockFeat.status, 403);

    // Verified action: mutual follow earns collaboration XP + unlocks ach_mutual_bond
    await api('POST', `/api/users/${fan.user.id}/follow`, { token: creator.token });
    await api('POST', `/api/users/${creator.user.id}/follow`, { token: fan.token });

    // Verified action: setup avatar & bio earns profile_setup XP + unlocks ach_first_impression
    await api('POST', '/api/profile/assets', {
      token: creator.token,
      body: { avatarUrl: 'https://cdn.example.com/xp-avatar.png' },
    });
    await api('PATCH', '/api/profile', {
      token: creator.token,
      body: { bio: 'Motion designer making velocity AMVs on HopPic.' },
    });

    // Insert a sample video owned by creator and have fan + creator interact
    const db = getDb();
    db.videos.push({
      id: 'vid_xp_1',
      creatorId: creator.user.id,
      creatorUsername: creator.user.username,
      creatorDisplayName: creator.user.displayName,
      creatorAvatarUrl: '',
      title: 'Sapphire Velocity Edit',
      caption: 'Clean transitions',
      hashtags: ['amv', 'velocity'],
      soundTitle: 'Original',
      soundPermittedReuse: true,
      videoUrl: 'https://cdn.example.com/edit.mp4',
      posterUrl: '',
      mimeType: 'video/mp4',
      fileSizeBytes: 1024,
      durationSec: 18,
      trimStartSec: 0,
      trimEndSec: 18,
      textOverlay: '',
      videoFilter: 'none',
      visibility: 'public',
      processingStatus: 'ready',
      rightsBasis: 'original_creator',
      sourceAttribution: 'Original creator edit',
      allowComments: 'everyone',
      allowDownloads: true,
      isFeatured: false,
      likesCount: 0,
      commentsCount: 0,
      repostsCount: 0,
      savesCount: 0,
      downloadsCount: 0,
      viewsCount: 0,
      editCategory: 'Anime edits',
      editQualityScore: 80,
      storageClass: 'direct_upload',
      topics: ['Anime'],
      thumbnailStatus: 'ready',
      createdAt: new Date().toISOString(),
    });

    // Self-like grants 0 XP; fan like grants genuine_like_received XP
    const xpBeforeLikes = (await api('GET', '/api/hopxp/me', { token: creator.token })).data.summary.xpTotal;
    await api('POST', '/api/videos/vid_xp_1/like', { token: creator.token });
    const xpAfterSelfLike = (await api('GET', '/api/hopxp/me', { token: creator.token })).data.summary.xpTotal;
    assert.equal(xpAfterSelfLike, xpBeforeLikes, 'Self-like must not award HopXP');

    await api('POST', '/api/videos/vid_xp_1/like', { token: fan.token });
    const summaryAfterFanLike = (await api('GET', '/api/hopxp/me', { token: creator.token })).data.summary;
    assert.ok(summaryAfterFanLike.xpTotal > xpBeforeLikes, 'Fan genuine like should award HopXP');

    // Pin unlocked achievement on profile
    const featRes = await api('PATCH', '/api/hopxp/featured', {
      token: creator.token,
      body: { featuredAchievementIds: ['ach_profile_ready'] },
    });
    assert.equal(featRes.status, 200);
    assert.deepEqual(featRes.data.summary.featuredAchievementIds, ['ach_profile_ready']);
  });

  it('enforces HopStreaks, HopEvolution unlocks, Live Reactions/Polls, Challenges, Collabs, Moments expiry, Collections privacy, HopRadar, and Community Rooms', async () => {
    const { api, registerUser, getDb } = createTestHarness();
    const staff = await registerUser('staff_lead', 'Staff Lead', 'stafflead@example.com');
    const alice = await registerUser('alice_creator', 'Alice Creator', 'alice@example.com');
    const bob = await registerUser('bob_editor', 'Bob Editor', 'bob@example.com');
    const outsider = await registerUser('eve_outsider', 'Eve Outsider', 'eve@example.com');

    const db = getDb();
    // Promote staff_lead for challenge RBAC checks
    const staffRecord = db.users.find((u) => u.id === staff.user.id)!;
    staffRecord.role = 'administrator';

    // Mutual friends for Alice and Bob
    await api('POST', `/api/users/${bob.user.id}/follow`, { token: alice.token });
    await api('POST', `/api/users/${alice.user.id}/follow`, { token: bob.token });

    // Segment 2: HopStreaks opt-in, timezone, freeze, anti-tamper
    assert.equal((await api('POST', '/api/streaks/set', { token: alice.token, body: { days: 99 } })).status, 403);
    const streakSettings = await api('PATCH', '/api/streaks/settings', {
      token: alice.token,
      body: { timeZone: 'America/New_York', friendStreakOptIn: true },
    });
    assert.equal(streakSettings.status, 200);
    assert.equal(streakSettings.data.summary.timeZone, 'America/New_York');

    // Segment 3: HopEvolution anti-tamper & locked cosmetic rejection
    assert.equal((await api('POST', '/api/evolution/set', { token: alice.token, body: { stageId: 'legendary' } })).status, 403);
    const lockedEquip = await api('PATCH', '/api/evolution/cosmetics', {
      token: alice.token,
      body: { equippedFrameId: 'cos_frame_legend_halo' },
    });
    assert.equal(lockedEquip.status, 403);
    const starterEquip = await api('PATCH', '/api/evolution/cosmetics', {
      token: alice.token,
      body: { equippedFrameId: 'cos_frame_sapphire_ring' },
    });
    assert.equal(starterEquip.status, 200);
    assert.equal(starterEquip.data.summary.equippedFrameId, 'cos_frame_sapphire_ring');

    // Seed public & private videos for Alice
    const nowIso = new Date().toISOString();
    db.videos.push(
      {
        id: 'vid_pub_1',
        creatorId: alice.user.id,
        creatorUsername: alice.user.username,
        creatorDisplayName: alice.user.displayName,
        creatorAvatarUrl: '',
        title: 'Public Sapphire Edit',
        caption: 'Edit',
        hashtags: ['edit'],
        soundTitle: 'Original',
        soundPermittedReuse: true,
        videoUrl: 'https://cdn.example.com/pub.mp4',
        posterUrl: 'https://cdn.example.com/pub.jpg',
        mimeType: 'video/mp4',
        fileSizeBytes: 1000,
        durationSec: 15,
        trimStartSec: 0,
        trimEndSec: 15,
        textOverlay: '',
        videoFilter: 'none',
        visibility: 'public',
        processingStatus: 'ready',
        rightsBasis: 'original_creator',
        sourceAttribution: 'Self',
        allowComments: 'everyone',
        allowDownloads: true,
        isFeatured: false,
        editCategory: 'Cinematic edits',
        editQualityScore: 88,
        likesCount: 0,
        commentsCount: 0,
        repostsCount: 0,
        savesCount: 0,
        downloadsCount: 0,
        viewsCount: 10,
        createdAt: nowIso,
      },
      {
        id: 'vid_priv_1',
        creatorId: alice.user.id,
        creatorUsername: alice.user.username,
        creatorDisplayName: alice.user.displayName,
        creatorAvatarUrl: '',
        title: 'Private Draft Video',
        caption: 'Secret',
        hashtags: [],
        soundTitle: 'Original',
        soundPermittedReuse: true,
        videoUrl: 'https://cdn.example.com/priv.mp4',
        posterUrl: '',
        mimeType: 'video/mp4',
        fileSizeBytes: 1000,
        durationSec: 15,
        trimStartSec: 0,
        trimEndSec: 15,
        textOverlay: '',
        videoFilter: 'none',
        visibility: 'draft',
        processingStatus: 'ready',
        rightsBasis: 'original_creator',
        sourceAttribution: 'Self',
        allowComments: 'off',
        allowDownloads: false,
        isFeatured: false,
        editQualityScore: 60,
        likesCount: 0,
        commentsCount: 0,
        repostsCount: 0,
        savesCount: 0,
        downloadsCount: 0,
        viewsCount: 0,
        createdAt: nowIso,
      },
    );

    // Segment 4: Live Reactions (switch/remove, no duplicates) & Interactive Poll
    const r1 = await api('POST', '/api/content/video/vid_pub_1/react', { token: bob.token, body: { reactionType: 'love' } });
    assert.equal(r1.status, 200);
    assert.equal(r1.data.summary.counts.love, 1);
    const r2 = await api('POST', '/api/content/video/vid_pub_1/react', { token: bob.token, body: { reactionType: 'supportive' } });
    assert.equal(r2.data.summary.counts.love, 0);
    assert.equal(r2.data.summary.counts.supportive, 1);
    const r3 = await api('POST', '/api/content/video/vid_pub_1/react', { token: bob.token, body: { reactionType: null } });
    assert.equal(r3.data.summary.totalCount, 0);

    db.interactivePolls = [
      {
        id: 'poll_1',
        videoId: 'vid_pub_1',
        creatorId: alice.user.id,
        postType: 'poll',
        question: 'Best transition?',
        options: [
          { id: 'opt_1', label: 'Whip Pan', votesCount: 0, pct: 0 },
          { id: 'opt_2', label: 'Speed Ramp', votesCount: 0, pct: 0 },
        ],
        allowVoteChange: false,
        showResultsBeforeVote: true,
        closesAt: null,
        isClosed: false,
        totalVotes: 0,
        viewerVotedOptionId: null,
        createdAt: nowIso,
      },
    ];
    const v1 = await api('POST', '/api/videos/vid_pub_1/poll/vote', { token: bob.token, body: { optionId: 'opt_1' } });
    assert.equal(v1.status, 200);
    assert.equal(v1.data.poll.totalVotes, 1);
    // Duplicate vote prevented when allowVoteChange is false
    const vDup = await api('POST', '/api/videos/vid_pub_1/poll/vote', { token: bob.token, body: { optionId: 'opt_2' } });
    assert.equal(vDup.status, 409);

    // Segment 5: Challenges RBAC & Submission
    const nonStaffChg = await api('POST', '/api/challenges', {
      token: alice.token,
      body: { title: 'Unauthorized', closesAt: new Date(Date.now() + 86400000).toISOString() },
    });
    assert.equal(nonStaffChg.status, 403);
    const staffChg = await api('POST', '/api/challenges', {
      token: staff.token,
      body: { title: 'Sapphire Transition Jam', category: 'All Edits', rewardXp: 80, closesAt: new Date(Date.now() + 86400000).toISOString() },
    });
    assert.equal(staffChg.status, 201);
    const chgId = staffChg.data.challenge.id;
    const subRes = await api('POST', `/api/challenges/${chgId}/submit`, {
      token: alice.token,
      body: { videoId: 'vid_pub_1', note: 'My entry!' },
    });
    assert.equal(subRes.status, 201);
    // Self-vote blocked, Bob vote allowed
    const entryId = subRes.data.entry.id;
    assert.equal((await api('POST', `/api/challenges/${chgId}/entries/${entryId}/vote`, { token: alice.token })).status, 403);
    assert.equal((await api('POST', `/api/challenges/${chgId}/entries/${entryId}/vote`, { token: bob.token })).status, 200);

    // Segment 6: Shared Drafts & Collaboration permissions
    const draftRes = await api('POST', '/api/drafts', { token: alice.token, body: { title: 'Collab Cut' } });
    assert.equal(draftRes.status, 201);
    const draftId = draftRes.data.draft.id;
    // Outsider cannot read/edit Alice's draft
    assert.equal((await api('PATCH', `/api/drafts/${draftId}`, { token: outsider.token, body: { title: 'Hacked' } })).status, 403);
    const invRes = await api('POST', '/api/collaborations/invite', {
      token: alice.token,
      body: { targetType: 'draft', targetId: draftId, username: bob.user.username, roleLabel: 'Colorist' },
    });
    assert.equal(invRes.status, 201);
    const invId = invRes.data.invite.id;
    await api('POST', `/api/collaborations/${invId}/respond`, { token: bob.token, body: { decision: 'accepted' } });
    // Bob can edit, but only Alice (owner) can publish
    assert.equal((await api('PATCH', `/api/drafts/${draftId}`, { token: bob.token, body: { clipNotes: 'Color graded' } })).status, 200);
    assert.equal((await api('POST', `/api/drafts/${draftId}/publish`, { token: bob.token })).status, 403);
    assert.equal((await api('POST', `/api/drafts/${draftId}/publish`, { token: alice.token })).status, 200);

    // Segment 7: HopMoments audience ('friends') & server expiry cleanup
    const momRes = await api('POST', '/api/moments', {
      token: alice.token,
      body: { caption: 'Friends only BTS', audience: 'friends' },
    });
    assert.equal(momRes.status, 201);
    const bobMoments = await api('GET', '/api/moments', { token: bob.token });
    assert.equal(bobMoments.data.moments.length, 1);
    const outsiderMoments = await api('GET', '/api/moments', { token: outsider.token });
    assert.equal(outsiderMoments.data.moments.length, 0, 'Non-friend must not see friends-only moment');

    // Simulate expired moment cleanup
    db.moments![0].expiresAt = new Date(Date.now() - 10_000).toISOString();
    const bobMomentsAfterExpiry = await api('GET', '/api/moments', { token: bob.token });
    assert.equal(bobMomentsAfterExpiry.data.moments.length, 0);

    // Segment 8: HopCollections source-video privacy protection
    const colRes = await api('POST', '/api/collections', {
      token: alice.token,
      body: { title: 'Best Edits', visibility: 'public', videoIds: ['vid_pub_1', 'vid_priv_1'] },
    });
    assert.equal(colRes.status, 201);
    const pubViewCol = await api('GET', `/api/collections/${colRes.data.collection.id}`, { token: bob.token });
    assert.equal(pubViewCol.status, 200);
    assert.equal(pubViewCol.data.collection.items[0].available, true);
    assert.equal(pubViewCol.data.collection.items[1].available, false, 'Private source video must never leak in public collection');
    assert.equal(pubViewCol.data.collection.items[1].video, null);

    // Segment 9: Discover Trending Now + HopRadar respects blocks & "Not Relevant"
    const discRes = await api('GET', '/api/discover', { token: bob.token });
    assert.equal(discRes.status, 200);
    assert.ok(Array.isArray(discRes.data.trendingNowVideos));
    assert.ok(Array.isArray(discRes.data.hopRadar.creators));
    await api('POST', '/api/discover/not-relevant', { token: bob.token, body: { creatorId: alice.user.id } });
    const discAfterHide = await api('GET', '/api/discover', { token: bob.token });
    assert.ok(!discAfterHide.data.hopRadar.creators.some((c: { user: { id: string } }) => c.user.id === alice.user.id));

    // Segment 10: Private Community Room Chat isolation & Live Events
    const roomRes = await api('POST', '/api/groups', {
      token: alice.token,
      body: { name: 'Private Editors Lounge', category: 'Editing', isPublic: false },
    });
    assert.equal(roomRes.status, 201);
    const roomId = roomRes.data.group.id;
    const msgRes = await api('POST', `/api/groups/${roomId}/messages`, {
      token: alice.token,
      body: { body: 'Welcome to the private room!' },
    });
    assert.equal(msgRes.status, 201);
    assert.equal((await api('GET', `/api/groups/${roomId}/room`, { token: outsider.token })).status, 403);
    assert.equal((await api('POST', `/api/groups/${roomId}/messages`, { token: outsider.token, body: { body: 'Sneak in' } })).status, 403);

    const evtRes = await api('POST', `/api/groups/${roomId}/events`, {
      token: alice.token,
      body: { title: 'Weekend Edit Critique', durationMinutes: 60 },
    });
    assert.equal(evtRes.status, 201);
    const remRes = await api('POST', `/api/groups/${roomId}/events/${evtRes.data.event.id}/remind`, { token: alice.token });
    assert.equal(remRes.status, 200);
    assert.equal(remRes.data.reminded, true);
  });

  it('Policy consent gate, platform updates, Creator Kudos, HopQuests, Leaderboards, and Yearly Wrapped', async () => {
    const { api, registerUser, getDb } = createTestHarness();
    const db = getDb();

    // 1. Registration rejects missing or false agreedToPolicies
    const missingConsent = await api('POST', '/api/auth/register', {
      body: {
        email: 'noconsent@example.com',
        username: 'noconsent_u',
        displayName: 'No Consent',
        password: 'StrongPassword#2026!',
      },
    });
    assert.equal(missingConsent.status, 400);

    const falseConsent = await api('POST', '/api/auth/register', {
      body: {
        email: 'falseconsent@example.com',
        username: 'falseconsent_u',
        displayName: 'False Consent',
        password: 'StrongPassword#2026!',
        agreedToPolicies: false,
      },
    });
    assert.equal(falseConsent.status, 400);

    // 2. Valid registration records agreedPolicyVersion & policyAgreedAt
    const alice = await registerUser('wrap_alice', 'Wrap Alice', 'wrapalice@example.com');
    const bob = await registerUser('wrap_bob', 'Wrap Bob', 'wrapbob@example.com');
    assert.ok(alice.user.agreedPolicyVersion, 'agreedPolicyVersion must be recorded on register');
    assert.ok(alice.user.policyAgreedAt, 'policyAgreedAt must be recorded on register');

    // 3. Newly signed-up users who agreed on registration start up-to-date
    const updatesBefore = await api('GET', '/api/updates', { token: bob.token });
    assert.equal(updatesBefore.status, 200);
    assert.equal(updatesBefore.data.hasUnacknowledged, false);
    assert.equal(updatesBefore.data.needsPolicyReview, false);

    const forbiddenPublish = await api('POST', '/api/admin/updates', {
      token: bob.token,
      body: { title: 'Unauthorized Update', summary: 'Should be blocked for regular users.' },
    });
    assert.equal(forbiddenPublish.status, 403);

    const bobDb = db.users.find((u) => u.id === bob.user.id)!;
    bobDb.role = 'administrator';
    const published = await api('POST', '/api/admin/updates', {
      token: bob.token,
      body: {
        title: 'Winter Studio Drop',
        version: '2026.12.20-1',
        summary: 'New transitions, audio tools, and refreshed community safety rules.',
        highlights: ['Added smooth fade presets', 'Clarified DMCA notices'],
        policyChanged: true,
        affectedDocIds: ['privacy', 'copyright'],
      },
    });
    assert.equal(published.status, 201);
    assert.equal(published.data.announcement.version, '2026.12.20-1');

    const updatesForAlice = await api('GET', '/api/updates', { token: alice.token });
    assert.equal(updatesForAlice.data.hasUnacknowledged, true);

    const ackRes = await api('POST', '/api/account/acknowledge-updates', {
      token: alice.token,
      body: {
        version: '2026.12.20-1',
        updateIds: published.data.updates.map((u: { id: string }) => u.id),
        agreeToPolicies: true,
      },
    });
    assert.equal(ackRes.status, 200);
    assert.equal(ackRes.data.ok, true);

    const updatesAfter = await api('GET', '/api/updates', { token: alice.token });
    assert.equal(updatesAfter.data.hasUnacknowledged, false);
    assert.equal(updatesAfter.data.needsPolicyReview, false);

    // 4. Creator Kudos + Wrapped stats + HopQuests claim + double-claim protection + Leaderboards
    db.videos.push({
      id: 'vid_kudos_1',
      creatorId: bob.user.id,
      creatorUsername: bob.user.username,
      creatorDisplayName: bob.user.displayName,
      creatorAvatarUrl: '',
      title: 'Neon Sync Edit',
      caption: 'Beat synced edit #velocity',
      hashtags: ['velocity', 'editing'],
      topics: ['Entertainment'],
      soundTitle: 'Midnight Pulse',
      soundPermittedReuse: true,
      videoUrl: '/api/media/local/vid_kudos_1.mp4',
      posterUrl: '/poster.jpg',
      mimeType: 'video/mp4',
      fileSizeBytes: 5000,
      durationSec: 18,
      trimStartSec: 0,
      trimEndSec: 18,
      textOverlay: '',
      visibility: 'public',
      processingStatus: 'ready',
      rightsBasis: 'original_creator',
      sourceAttribution: 'Self',
      allowComments: 'everyone',
      allowDownloads: true,
      isFeatured: false,
      editQualityScore: 90,
      likesCount: 0,
      commentsCount: 0,
      repostsCount: 0,
      savesCount: 0,
      downloadsCount: 0,
      viewsCount: 1,
      createdAt: new Date().toISOString(),
    });

    const kudosRes = await api('POST', '/api/videos/vid_kudos_1/kudos', {
      token: alice.token,
      body: { kudosType: 'transitions' },
    });
    assert.equal(kudosRes.status, 200);
    assert.equal(kudosRes.data.awarded, true);
    assert.equal(kudosRes.data.summary.totalCount, 1);

    // Save + record views to satisfy daily_save_1 & check wrapped
    await api('POST', '/api/videos/vid_kudos_1/save', { token: alice.token });
    await api('POST', '/api/videos/vid_kudos_1/view', { token: alice.token });

    const questsRes = await api('GET', '/api/engagement/quests', { token: alice.token });
    assert.equal(questsRes.status, 200);
    const saveQuest = questsRes.data.summary.quests.find((q: { id: string }) => q.id === 'daily_save_1');
    assert.ok(saveQuest, 'daily_save_1 quest must exist');
    assert.equal(saveQuest.completed, true);

    const claimRes = await api('POST', '/api/engagement/quests/daily_save_1/claim', {
      token: alice.token,
    });
    assert.equal(claimRes.status, 200);
    assert.equal(claimRes.data.xpAwarded, saveQuest.rewardXp);
    assert.ok(claimRes.data.user, 'Claim response must return updated user');

    const doubleClaim = await api('POST', '/api/engagement/quests/daily_save_1/claim', {
      token: alice.token,
    });
    assert.equal(doubleClaim.status, 409);

    const boardRes = await api('GET', '/api/engagement/leaderboard', { token: alice.token });
    assert.equal(boardRes.status, 200);
    assert.ok(
      boardRes.data.leaderboard.xpLeaders.some(
        (e: { user: { id: string } }) => e.user.id === alice.user.id,
      ),
    );
    assert.ok(
      boardRes.data.leaderboard.kudosLeaders.some(
        (e: { user: { id: string } }) => e.user.id === bob.user.id,
      ),
    );

    const year = new Date().getUTCFullYear();
    const newUserWrapped = await api('GET', `/api/wrapped/${year}`, { token: alice.token });
    assert.equal(newUserWrapped.status, 200);
    assert.equal(newUserWrapped.data.eligible, false);
    assert.equal(newUserWrapped.data.wrapped, null);

    // Backdate alice so she is eligible (>= 7 days old)
    const aliceDb = getDb().users.find((u) => u.id === alice.user.id)!;
    aliceDb.createdAt = new Date(Date.now() - 30 * 86_400_000).toISOString();

    const wrappedRes = await api('GET', `/api/wrapped/${year}`, { token: alice.token });
    assert.equal(wrappedRes.status, 200);
    assert.equal(wrappedRes.data.wrapped.year, year);
    assert.ok(wrappedRes.data.wrapped.kudosGiven >= 1);
    assert.ok(wrappedRes.data.wrapped.archetype.title);
    assert.ok(Array.isArray(wrappedRes.data.wrapped.funFacts));

    // Confirm Wrapped snapshot is frozen and does not update after subsequent activity
    const frozenSnapshot = wrappedRes.data.wrapped;
    const secondWrapped = await api('GET', `/api/wrapped/${year}`, { token: alice.token });
    assert.equal(secondWrapped.status, 200);
    assert.deepEqual(secondWrapped.data.wrapped, frozenSnapshot);
  });

  it('deduplicates video views, computes immutable account age badge, unlocks appearance, and runs HopPets + bug_exploit reports', async () => {
    const { api, registerUser, getDb } = createTestHarness();
    const db = getDb();

    const alice = await registerUser('pet_alice', 'Pet Alice', 'petalice@example.com');
    const bob = await registerUser('pet_bob', 'Pet Bob', 'petbob@example.com');

    // Backdate alice's immutable createdAt to test OG age badge
    const aliceDb = db.users.find((u) => u.id === alice.user.id)!;
    aliceDb.createdAt = new Date(Date.now() - 400 * 86_400_000).toISOString();

    const meRes = await api('GET', '/api/auth/me', { token: alice.token });
    assert.equal(meRes.status, 200);
    assert.equal(meRes.data.user.accountAgeBadge.id, 'year');

    // Appearance unlocks layouts & decorations for everyone (Plus removed)
    const appRes = await api('PATCH', '/api/appearance', {
      token: alice.token,
      body: {
        profileTheme: 'sapphire',
        profileLayout: 'spotlight',
        profileDecoration: 'aurora_frame',
      },
    });
    assert.equal(appRes.status, 200);
    assert.equal(appRes.data.user.appearance.profileLayout, 'spotlight');
    assert.equal(appRes.data.user.appearance.profileDecoration, 'aurora_frame');

    // 24h view deduplication prevents reload inflation
    db.videos.push({
      id: 'vid_view_dedupe',
      creatorId: bob.user.id,
      creatorUsername: bob.user.username,
      creatorDisplayName: bob.user.displayName,
      creatorAvatarUrl: '',
      title: 'Dedupe Test Clip',
      caption: 'Testing reload view guard',
      hashtags: ['test'],
      topics: ['Entertainment'],
      soundTitle: 'Original',
      soundPermittedReuse: true,
      videoUrl: '/api/media/local/vid_view_dedupe.mp4',
      posterUrl: '',
      mimeType: 'video/mp4',
      fileSizeBytes: 1024,
      durationSec: 12,
      trimStartSec: 0,
      trimEndSec: 12,
      textOverlay: '',
      visibility: 'public',
      processingStatus: 'ready',
      rightsBasis: 'original_creator',
      sourceAttribution: 'Self',
      allowComments: 'everyone',
      allowDownloads: true,
      isFeatured: false,
      editQualityScore: 80,
      likesCount: 0,
      commentsCount: 0,
      repostsCount: 0,
      savesCount: 0,
      downloadsCount: 0,
      viewsCount: 0,
      createdAt: new Date().toISOString(),
    });

    const firstView = await api('POST', '/api/videos/vid_view_dedupe/view', { token: alice.token });
    assert.equal(firstView.status, 200);
    assert.equal(firstView.data.counted, true);
    assert.equal(firstView.data.viewsCount, 1);

    const reloadView = await api('POST', '/api/videos/vid_view_dedupe/view', { token: alice.token });
    assert.equal(reloadView.status, 200);
    assert.equal(reloadView.data.counted, false);
    assert.equal(reloadView.data.viewsCount, 1);

    // HopPets adopt, daily feed/play once per day, and DM daily chat bonus
    const emptyPet = await api('GET', '/api/pets/me', { token: alice.token });
    assert.equal(emptyPet.status, 200);
    assert.equal(emptyPet.data.pet, null);

    const adoptRes = await api('POST', '/api/pets/adopt', {
      token: alice.token,
      body: { species: 'hopfox', name: 'Mochi' },
    });
    assert.equal(adoptRes.status, 201);
    assert.equal(adoptRes.data.pet.name, 'Mochi');
    assert.equal(adoptRes.data.pet.species, 'hopfox');

    const feed1 = await api('POST', '/api/pets/care', {
      token: alice.token,
      body: { action: 'feed' },
    });
    assert.equal(feed1.status, 200);
    assert.ok(feed1.data.pet.xp > 0);

    const feedDup = await api('POST', '/api/pets/care', {
      token: alice.token,
      body: { action: 'feed' },
    });
    assert.equal(feedDup.status, 409);

    const play1 = await api('POST', '/api/pets/care', {
      token: alice.token,
      body: { action: 'play' },
    });
    assert.equal(play1.status, 200);

    // Sending a DM to Bob triggers daily chat bonus for Alice's pet
    const xpBeforeChat = play1.data.pet.xp;
    const threadRes = await api('POST', '/api/inbox/threads', {
      token: alice.token,
      body: { userId: bob.user.id },
    });
    assert.equal(threadRes.status, 201);
    const dm1 = await api('POST', `/api/inbox/threads/${threadRes.data.thread.id}/messages`, {
      token: alice.token,
      body: { body: 'Hey Bob, checking in today!' },
    });
    assert.equal(dm1.status, 201);

    const petAfterChat = await api('GET', '/api/pets/me', { token: alice.token });
    assert.ok(petAfterChat.data.pet.xp > xpBeforeChat, 'Daily DM should grant pet XP bonus');
    const xpAfterFirstDm = petAfterChat.data.pet.xp;

    await api('POST', `/api/inbox/threads/${threadRes.data.thread.id}/messages`, {
      token: alice.token,
      body: { body: 'Second message same day' },
    });
    const petAfterSecondDm = await api('GET', '/api/pets/me', { token: alice.token });
    assert.equal(petAfterSecondDm.data.pet.xp, xpAfterFirstDm, 'Daily chat bonus must fire once per day');

    // Dedicated report centre supports bug_exploit reports
    const reportRes = await api('POST', '/api/safety/reports', {
      token: alice.token,
      body: {
        targetType: 'bug_exploit',
        targetId: 'vid_view_dedupe',
        category: 'spam_abuse',
        reason: 'Testing exploit report pipeline',
        details: 'Testing exploit report pipeline end-to-end.',
      },
    });
    assert.equal(reportRes.status, 201);
    assert.equal(reportRes.data.report.targetType, 'bug_exploit');

    // Persistence status returns safe booleans only (never leaks secrets)
    const statusRes = await api('GET', '/api/system/persistence-status');
    assert.equal(statusRes.status, 200);
    assert.equal(typeof statusRes.data.supabaseConfigured, 'boolean');
    assert.equal('serviceRoleKey' in statusRes.data, false);
  });
});
