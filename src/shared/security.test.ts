import test from 'node:test';
import assert from 'node:assert/strict';
import {
  scanForSecrets,
  validateUploadSignature,
  canAccessGroupAgeCategory,
  canTriageQueueItem,
  canPerformModerationEnforcement,
  canAccessTriageQueue,
  canRoleSetReportStatus,
  canReviewAppealDecision,
  evaluateOneTimeCodeStatus,
  canManageFounderPromos,
  validateCommentAttachmentMime,
  calculateGroupLevel,
  getGroupHypeProgress,
  getGroupUploadCapBytes,
  TEAM_CATALOG,
  validateTeamApplicationAnswers,
  hasStaffConsoleAccess,
  canTeamPushViralVideo,
  canTeamReviewAgeVerification,
} from './security';
import {
  buildInactiveMediaRecommendations,
  classifyUploadFailureReason,
  computeAccountStorageInsights,
  findDuplicateAssetsForOwner,
  isAssetStillReferenced,
} from './storage';
import { createOAuthState, consumeOAuthState } from '../server/oauthHelpers';
import { formatRoleLabel, normalizeTextSizeId } from '../lib/themes';
import {
  canDownloadHopPicVideo,
  detectVisitorPlatform,
  filterAndRankFeedVideos,
  formatDownloadWatermarkLabel,
  parseExternalSocialVideo,
  sanitizeExternalHttpUrl,
  computeViralScore,
  injectOneTimeViralVideos,
  shouldDeliverOneTimeViral,
} from './videoRules';
import type { MediaAssetRecord, VideoRecord } from './types';
import { getSessionSecret } from '../server/auth';

test('Secret Send Warning detects API tokens and redacts them', () => {
  const result = scanForSecrets('Here is my key sk_live_99887766554433221100 please check');
  assert.equal(result.hasPotentialSecret, true);
  assert.equal(result.findings.length, 1);
  assert.equal(result.findings[0].redactedPreview.includes('998877665544'), false);
  assert.equal(result.findings[0].redactedPreview.includes('***'), true);

  const safe = scanForSecrets('Loving the clean shot on HopPic!');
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

test('Teen junior triage cannot access adult-sensitive queues and Triage has no moderation enforcement', () => {
  assert.equal(canTriageQueueItem('triage_junior', true), false);
  assert.equal(canTriageQueueItem('triage_junior', false), true);
  assert.equal(canTriageQueueItem('triage_member', true), true);

  assert.equal(canAccessTriageQueue('triage_lead'), true);
  assert.equal(canPerformModerationEnforcement('triage_lead'), false);
  assert.equal(canPerformModerationEnforcement('triage_member'), false);
  assert.equal(canPerformModerationEnforcement('moderator'), true);
  assert.equal(canPerformModerationEnforcement('founder'), true);

  assert.equal(canRoleSetReportStatus('triage_lead', 'Escalated to Moderation'), true);
  assert.equal(canRoleSetReportStatus('triage_lead', 'Decision Made'), false);
  assert.equal(canRoleSetReportStatus('moderator', 'Decision Made'), true);
});

test('Appeals require a different authorised moderator than the original decision maker', () => {
  assert.equal(
    canReviewAppealDecision({
      actorId: 'mod_1',
      actorRole: 'moderator',
      originalReviewerId: 'mod_1',
    }),
    false,
  );
  assert.equal(
    canReviewAppealDecision({
      actorId: 'mod_2',
      actorRole: 'moderator',
      originalReviewerId: 'mod_1',
    }),
    true,
  );
  assert.equal(
    canReviewAppealDecision({
      actorId: 'triage_1',
      actorRole: 'triage_lead',
      originalReviewerId: 'mod_1',
    }),
    false,
  );
});

test('One-time email verification and recovery code checks enforce TTL and 5-attempt lockout', () => {
  const future = new Date(Date.now() + 10 * 60_000).toISOString();
  const past = new Date(Date.now() - 10_000).toISOString();

  assert.deepEqual(
    evaluateOneTimeCodeStatus({
      storedHash: 'abc',
      providedHash: 'abc',
      expiresAt: future,
      attempts: 0,
    }),
    { ok: true },
  );

  assert.equal(
    evaluateOneTimeCodeStatus({
      storedHash: 'abc',
      providedHash: 'wrong',
      expiresAt: future,
      attempts: 1,
    }).reason,
    'mismatch',
  );

  assert.equal(
    evaluateOneTimeCodeStatus({
      storedHash: 'abc',
      providedHash: 'abc',
      expiresAt: future,
      attempts: 5,
    }).reason,
    'too_many_attempts',
  );

  assert.equal(
    evaluateOneTimeCodeStatus({
      storedHash: 'abc',
      providedHash: 'abc',
      expiresAt: past,
      attempts: 0,
    }).reason,
    'expired',
  );

  assert.equal(
    evaluateOneTimeCodeStatus({
      storedHash: null,
      providedHash: 'abc',
      expiresAt: future,
      attempts: 0,
    }).reason,
    'missing',
  );
});

test('Founder-only Hype promo access blocks moderators and other staff', () => {
  assert.equal(canManageFounderPromos('founder'), true);
  assert.equal(canManageFounderPromos('moderator'), false);
  assert.equal(canManageFounderPromos('triage_lead'), false);
  assert.equal(canManageFounderPromos('approved_creator'), false);
});

test('Comments allow GIF, JPEG, and PNG attachments while disallowing video', () => {
  assert.equal(validateCommentAttachmentMime('image/gif'), true);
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

  assert.deepEqual(getGroupHypeProgress(0), {
    level: 0,
    currentMin: 0,
    nextMin: 2,
    progressPct: 0,
    isMaxLevel: false,
  });
  assert.equal(getGroupHypeProgress(1).progressPct, 50);
  assert.equal(getGroupHypeProgress(2).level, 1);
  assert.equal(getGroupHypeProgress(2).progressPct, 0);
  assert.equal(getGroupHypeProgress(15).level, 4);
  assert.equal(getGroupHypeProgress(15).progressPct, 0);
  assert.equal(getGroupHypeProgress(20).level, 4);
  assert.equal(getGroupHypeProgress(20).progressPct, 50);
  assert.deepEqual(getGroupHypeProgress(150), {
    level: 10,
    currentMin: 150,
    nextMin: null,
    progressPct: 100,
    isMaxLevel: true,
  });
});

test('Storage pool classification, duplicate detection, reference checks, and 30/60/90/120d+ advisories behave safely', () => {
  const quotaFailure = classifyUploadFailureReason({
    fileSizeBytes: 20 * 1024 * 1024,
    maxFileBytes: 50 * 1024 * 1024,
    accountUsedBytes: 240 * 1024 * 1024,
    accountQuotaBytes: 250 * 1024 * 1024,
    serverUsedBytes: 300 * 1024 * 1024,
    serverQuotaBytes: 1000 * 1024 * 1024,
  });
  assert.match(quotaFailure, /Account storage quota exceeded/i);

  const now = Date.parse('2026-12-12T00:00:00Z');
  const oldVideo: VideoRecord = {
    id: 'vid_old',
    creatorId: 'u1',
    creatorUsername: 'creator',
    creatorDisplayName: 'Creator',
    creatorAvatarUrl: '',
    title: 'Old Sunset Clip',
    caption: '',
    hashtags: [],
    soundTitle: 'Original',
    soundPermittedReuse: true,
    videoUrl: '/uploads/old.mp4',
    posterUrl: '',
    mimeType: 'video/mp4',
    fileSizeBytes: 4 * 1024 * 1024,
    contentHash: 'hash_1',
    durationSec: 12,
    trimStartSec: 0,
    trimEndSec: 12,
    textOverlay: '',
    visibility: 'public',
    processingStatus: 'ready',
    rightsBasis: 'original_creator',
    sourceAttribution: 'Original',
    allowComments: 'everyone',
    allowDownloads: false,
    isFeatured: false,
    isArchived: false,
    likesCount: 1,
    commentsCount: 0,
    repostsCount: 0,
    savesCount: 0,
    downloadsCount: 0,
    viewsCount: 4,
    createdAt: new Date(now - 125 * 24 * 60 * 60 * 1000).toISOString(),
  };

  const recs = buildInactiveMediaRecommendations([oldVideo], now);
  assert.equal(recs.length, 1);
  assert.equal(recs[0].tier, '120d+');
  assert.match(recs[0].suggestion, /120\+ days inactive/i);

  assert.equal(
    isAssetStillReferenced({
      url: '/uploads/old.mp4',
      activeVideos: [{ videoUrl: '/uploads/old.mp4', posterUrl: '' }],
      activeUsers: [],
      activeGroups: [],
    }),
    true,
  );
  assert.equal(
    isAssetStillReferenced({
      url: '/uploads/old.mp4',
      activeVideos: [],
      activeUsers: [],
      activeGroups: [],
    }),
    false,
  );

  const assets: MediaAssetRecord[] = [
    {
      id: 'a1',
      ownerId: 'u1',
      category: 'videos',
      kind: 'video',
      url: '/uploads/1.mp4',
      provider: 'local_beta',
      mimeType: 'video/mp4',
      sizeBytes: 100 * 1024 * 1024,
      sha256: 'dup_hash',
      referenceKey: 'video:1',
      status: 'active',
      createdAt: new Date(now).toISOString(),
    },
    {
      id: 'a2',
      ownerId: 'u1',
      category: 'videos',
      kind: 'video',
      url: '/uploads/2.mp4',
      provider: 'local_beta',
      mimeType: 'video/mp4',
      sizeBytes: 110 * 1024 * 1024,
      sha256: 'dup_hash',
      referenceKey: 'video:2',
      status: 'active',
      createdAt: new Date(now).toISOString(),
    },
  ];
  assert.equal(findDuplicateAssetsForOwner(assets, 'u1', 'dup_hash').length, 2);

  const insights = computeAccountStorageInsights({
    ownerId: 'u1',
    customQuotaBytes: 250 * 1024 * 1024,
    assets,
    videos: [oldVideo],
    nowMs: now,
  });
  assert.equal(insights.duplicateHintsCount, 1);
  assert.equal(insights.warningLevel, 'approaching');
});

test('Google OAuth CSRF state enforces browser nonce binding and single-use', () => {
  const created = createOAuthState();
  assert.equal(created.state.length, 64);
  assert.equal(created.nonce.length, 64);
  assert.ok(created.codeChallenge.length > 20);

  const wrongNonce = consumeOAuthState(created.state, 'wrong-nonce');
  assert.equal(wrongNonce.ok, false);

  // Consuming with wrong nonce still invalidates single-use state
  const replayAfterFail = consumeOAuthState(created.state, created.nonce);
  assert.equal(replayAfterFail.ok, false);

  const fresh = createOAuthState();
  const okResult = consumeOAuthState(fresh.state, fresh.nonce);
  assert.equal(okResult.ok, true);
  if (okResult.ok) {
    assert.ok(okResult.codeVerifier.length >= 32);
  }
  const replayAfterSuccess = consumeOAuthState(fresh.state, fresh.nonce);
  assert.equal(replayAfterSuccess.ok, false);
});

test('Text size normalization and clean role labels work for all inputs', () => {
  assert.equal(normalizeTextSizeId('small'), 'small');
  assert.equal(normalizeTextSizeId('large'), 'large');
  assert.equal(normalizeTextSizeId('xlarge'), 'xlarge');
  assert.equal(normalizeTextSizeId('invalid'), 'default');
  assert.equal(normalizeTextSizeId(null), 'default');

  assert.equal(formatRoleLabel('standard'), 'Member');
  assert.equal(formatRoleLabel('approved_creator'), 'Creator');
  assert.equal(formatRoleLabel('triage_junior'), 'Junior Triage');
  assert.equal(formatRoleLabel('founder'), 'Founder');
});

test('Download & watermark rules block external embeds, honour creator toggle, and format watermark labels', () => {
  const externalPolicy = canDownloadHopPicVideo(
    {
      creatorId: 'u1',
      processingStatus: 'ready',
      rightsBasis: 'authorised_embed',
      visibility: 'public',
      allowDownloads: true,
      watermarkIncludeCreator: true,
    },
    'u1',
  );
  assert.equal(externalPolicy.allowed, false);
  assert.equal(externalPolicy.isExternal, true);
  assert.equal(externalPolicy.watermarked, false);

  const disabledForGuest = canDownloadHopPicVideo(
    {
      creatorId: 'u1',
      processingStatus: 'ready',
      rightsBasis: 'original_creator',
      visibility: 'public',
      allowDownloads: false,
      watermarkIncludeCreator: true,
    },
    'u2',
  );
  assert.equal(disabledForGuest.allowed, false);

  const allowedOwner = canDownloadHopPicVideo(
    {
      creatorId: 'u1',
      processingStatus: 'ready',
      rightsBasis: 'original_creator',
      visibility: 'public',
      allowDownloads: false,
      watermarkIncludeCreator: false,
    },
    'u1',
  );
  assert.equal(allowedOwner.allowed, true);
  assert.equal(allowedOwner.watermarked, true);
  assert.equal(allowedOwner.includeCreatorHandle, false);

  assert.equal(
    formatDownloadWatermarkLabel({ creatorUsername: 'alex', watermarkIncludeCreator: true }),
    'HopPic · @alex',
  );
  assert.equal(
    formatDownloadWatermarkLabel({ creatorUsername: 'alex', watermarkIncludeCreator: false }),
    'HopPic',
  );
});

test('External URL sanitizer enforces HTTPS and rejects unsafe or local URLs', () => {
  assert.equal(sanitizeExternalHttpUrl('https://vimeo.com/123456'), 'https://vimeo.com/123456');
  assert.equal(sanitizeExternalHttpUrl('http://vimeo.com/123'), null);
  assert.equal(sanitizeExternalHttpUrl('javascript:alert(1)'), null);
  assert.equal(sanitizeExternalHttpUrl('https://localhost:3000/test'), null);
  assert.equal(sanitizeExternalHttpUrl('https://127.0.0.1/test'), null);
});

test('Not interested ranking removes dismissed videos and demotes matching hashtags cleanly', () => {
  const clips = [
    { id: 'v1', hashtags: ['skate', 'tricks'] },
    { id: 'v2', hashtags: ['cooking'] },
    { id: 'v3', hashtags: ['skate'] },
  ];
  const ranked = filterAndRankFeedVideos(clips, {
    notInterestedVideoIds: ['v1'],
    notInterestedTags: ['skate'],
  });
  assert.deepEqual(
    ranked.map((v) => v.id),
    ['v2', 'v3'],
  );
});

test('Platform detector identifies Android, iOS, Windows, macOS, and Linux accurately', () => {
  assert.equal(detectVisitorPlatform('Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36'), 'android');
  assert.equal(detectVisitorPlatform('Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X)'), 'ios');
  assert.equal(detectVisitorPlatform('Mozilla/5.0 (Windows NT 10.0; Win64; x64)'), 'windows');
  assert.equal(detectVisitorPlatform('Mozilla/5.0 (Macintosh; Intel Mac OS X 14_5)'), 'macos');
  assert.equal(detectVisitorPlatform('Mozilla/5.0 (X11; Ubuntu; Linux x86_64)'), 'linux');
});

test('External social video parser upgrades YouTube, Shorts, Vimeo, TikTok, and direct MP4 safely', () => {
  const ytShorts = parseExternalSocialVideo('https://www.youtube.com/shorts/dQw4w9WgXcQ');
  assert.equal(ytShorts.valid, true);
  assert.equal(ytShorts.platformName, 'YouTube Shorts');
  assert.equal(ytShorts.playbackMode, 'upgraded_embed');
  assert.match(ytShorts.embedUrl || '', /^https:\/\/www\.youtube-nocookie\.com\/embed\/dQw4w9WgXcQ\?/);
  assert.match(ytShorts.embedUrl || '', /controls=0/);
  assert.match(ytShorts.embedUrl || '', /enablejsapi=1/);
  assert.equal(ytShorts.fallbackPosterUrl, 'https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg');

  const ytWatch = parseExternalSocialVideo('https://youtu.be/M7lc1UVf-VE');
  assert.equal(ytWatch.valid, true);
  assert.equal(ytWatch.platformName, 'YouTube');
  assert.equal(ytWatch.playbackMode, 'upgraded_embed');
  assert.match(ytWatch.embedUrl || '', /youtube-nocookie\.com\/embed\/M7lc1UVf-VE/);

  const vimeo = parseExternalSocialVideo('https://vimeo.com/76979871');
  assert.equal(vimeo.valid, true);
  assert.equal(vimeo.platformName, 'Vimeo');
  assert.equal(vimeo.playbackMode, 'upgraded_embed');
  assert.match(vimeo.embedUrl || '', /player\.vimeo\.com\/video\/76979871\?.*background=1/);

  const tiktok = parseExternalSocialVideo('https://www.tiktok.com/@scout2015/video/6718335390845095173');
  assert.equal(tiktok.valid, true);
  assert.equal(tiktok.platformName, 'TikTok');
  assert.equal(tiktok.playbackMode, 'upgraded_embed');
  assert.match(tiktok.embedUrl || '', /tiktok\.com\/player\/v1\/6718335390845095173\?.*controls=0/);

  const directMp4 = parseExternalSocialVideo('https://cdn.example.com/clips/skate_line.mp4');
  assert.equal(directMp4.valid, true);
  assert.equal(directMp4.playbackMode, 'native_video');
  assert.equal(directMp4.directVideoUrl, 'https://cdn.example.com/clips/skate_line.mp4');
  assert.equal(directMp4.embedUrl, null);

  const unsafe = parseExternalSocialVideo('http://youtube.com/watch?v=dQw4w9WgXcQ');
  assert.equal(unsafe.valid, false);
});

import {
  SCRAPE_CATEGORY_ORDER,
  SCRAPE_CATEGORY_TARGETS,
  SCRAPE_TOTAL_TARGET,
  computeSnapTargetIndex,
  getNextScrapeCategory,
  getRemainingScrapeQuotas,
  getTotalScrapeCount,
  shouldCommitReleasedSlide,
} from './feedScrollRules';

test('Feed scroll playback only commits when user lets go of gesture', () => {
  assert.equal(computeSnapTargetIndex(0, 800, 10), 0);
  assert.equal(computeSnapTargetIndex(780, 800, 10), 1);
  assert.equal(computeSnapTargetIndex(99999, 800, 10), 9);

  // While user is still holding/dragging past 60% into next video, NEVER switch active video
  const whileHolding = shouldCommitReleasedSlide({
    isUserHolding: true,
    currentIndex: 0,
    scrollTop: 580,
    clientHeight: 800,
    totalCount: 10,
  });
  assert.deepEqual(whileHolding, { commit: false, targetIndex: 0 });

  // As soon as user lets go and slide snaps to next video, commit the switch
  const afterRelease = shouldCommitReleasedSlide({
    isUserHolding: false,
    currentIndex: 0,
    scrollTop: 790,
    clientHeight: 800,
    totalCount: 10,
  });
  assert.deepEqual(afterRelease, { commit: true, targetIndex: 1 });
});

test('100,000-video external scrape quotas follow 25K Meme -> 20K Anime/Movie -> 15K Educational -> 40K Random order', () => {
  assert.equal(SCRAPE_TOTAL_TARGET, 100000);
  assert.deepEqual(SCRAPE_CATEGORY_ORDER, ['meme', 'anime_movie_edits', 'educational', 'random']);
  assert.deepEqual(SCRAPE_CATEGORY_TARGETS, {
    meme: 25000,
    anime_movie_edits: 20000,
    educational: 15000,
    random: 40000,
  });

  assert.equal(getNextScrapeCategory({ meme: 24999, anime_movie_edits: 0, educational: 0, random: 0 }), 'meme');
  assert.equal(getNextScrapeCategory({ meme: 25000, anime_movie_edits: 10, educational: 0, random: 0 }), 'anime_movie_edits');
  assert.equal(getNextScrapeCategory({ meme: 25000, anime_movie_edits: 20000, educational: 5, random: 0 }), 'educational');
  assert.equal(getNextScrapeCategory({ meme: 25000, anime_movie_edits: 20000, educational: 15000, random: 39999 }), 'random');
  assert.equal(getNextScrapeCategory({ meme: 25000, anime_movie_edits: 20000, educational: 15000, random: 40000 }), null);

  const rem = getRemainingScrapeQuotas({ meme: 500, anime_movie_edits: 20000, educational: 1500, random: 100 });
  assert.deepEqual(rem, { meme: 24500, anime_movie_edits: 0, educational: 13500, random: 39900 });
  assert.equal(getTotalScrapeCount({ meme: 500, anime_movie_edits: 20000, educational: 1500, random: 100 }), 22100);
});

import {
  createSignedOAuthStateCookie,
  isAllowedRequestOrigin,
} from '../server/oauthHelpers';
import { signCloudinaryParams, toOptimizedCloudinaryUrl } from '../server/cloudinary';
import { createCleanInitialDatabase, ensureExternalSourceAccount } from '../server/storeCore';
import { handleWebApiRequest, type WebApiPlatformAdapter } from '../server/webApi';
import { signSessionId } from '../server/auth';
import { EXTERNAL_SOURCE_ACCOUNT } from './feedScrollRules';

test('Cross-isolate signed OAuth cookie state verifies across isolates and rejects tampering', () => {
  const env = { HOPPIC_SESSION_SECRET: 'test_worker_secret_hex_1234567890abcdef' };
  const issued = createSignedOAuthStateCookie(env);
  assert.ok(issued.cookieToken.startsWith('v2.'));
  assert.equal(issued.state.length, 64);

  // Tampered signature must fail
  const tampered = issued.cookieToken.slice(0, -4) + '0000';
  assert.equal(consumeOAuthState(issued.state, tampered, env).ok, false);

  // Wrong state parameter must fail
  assert.equal(consumeOAuthState('wrong_state', issued.cookieToken, env).ok, false);

  // Valid token + state succeeds even without any in-memory map entry
  const valid = consumeOAuthState(issued.state, issued.cookieToken, env);
  assert.equal(valid.ok, true);
  if (valid.ok) {
    assert.ok(valid.codeVerifier.length >= 32);
  }
});

test('Cloudinary signing and mobile URL optimization produce deterministic output without exposing secret', async () => {
  const sig = await signCloudinaryParams({ folder: 'hoppic/videos', timestamp: 1700000000 }, 'my_secret');
  assert.equal(sig.length, 40);
  assert.match(sig, /^[a-f0-9]{40}$/);

  const optimized = toOptimizedCloudinaryUrl(
    'https://res.cloudinary.com/demo/video/upload/v1700000000/hoppic/clip.mp4',
    'video',
  );
  assert.equal(
    optimized,
    'https://res.cloudinary.com/demo/video/upload/f_auto:video,q_auto:best/v1700000000/hoppic/clip.mp4',
  );
  assert.equal(toOptimizedCloudinaryUrl(optimized, 'video'), optimized);
});

test('Unified Web API enforces origin, authentication, URL safety, and paginated External Source Videos feed', async () => {
  const env = {
    HOPPIC_ENVIRONMENT: 'production',
    APP_URL: 'https://hoppic.example.workers.dev',
    HOPPIC_SESSION_SECRET: 'worker_test_session_secret_value_0123456789',
  };
  const db = createCleanInitialDatabase(0, env);
  const extAccount = ensureExternalSourceAccount(db);
  db.users.push({
    id: 'usr_tester',
    email: 'tester@example.com',
    username: 'tester',
    displayName: 'Tester',
    passwordHash: '',
    authProvider: 'google',
    isVerifiedEmail: true,
    emailVerificationCodeHash: null,
    emailVerificationExpiresAt: null,
    emailVerificationAttempts: 0,
    passwordResetCodeHash: null,
    passwordResetExpiresAt: null,
    passwordResetAttempts: 0,
    role: 'standard',
    triageBadge: null,
    teams: [],
    badges: [],
    accountState: 'normal',
    creatorStatus: 'none',
    ageCategory: 'adult',
    avatarUrl: '',
    bannerUrl: '',
    bannerText: '',
    bio: '',
    profileTheme: 'charcoal',
    profileFont: 'system',
    profileTextSize: 'default',
    twoFactorEnabled: false,
    totpSecret: null,
    dataSaverMode: false,
    reducedMotion: false,
    showInboxActivitySummary: true,
    readReceiptsEnabled: true,
    typingIndicatorsEnabled: true,
    autoArchiveEnabled: false,
    storageQuotaBytes: null,
    blockedUserIds: [],
    mutedUserIds: [],
    recommendationHistoryCount: 0,
    deletionScheduledAt: null,
    deactivatedAt: null,
    restrictionReason: null,
    restrictionExpiresAt: null,
    selfbotStrikes: 0,
    createdAt: new Date().toISOString(),
  });
  db.sessions.push({
    id: 'sid_test_user',
    userId: 'usr_tester',
    userAgent: 'TestBrowser',
    createdAt: new Date().toISOString(),
    lastSeenAt: new Date().toISOString(),
  });
  db.videos.push({
    id: 'vid_ext_sample',
    creatorId: extAccount.id,
    creatorUsername: extAccount.username,
    creatorDisplayName: EXTERNAL_SOURCE_ACCOUNT.displayName,
    creatorAvatarUrl: '',
    title: 'Sample Meme Clip',
    caption: '',
    hashtags: ['meme'],
    soundTitle: 'Dailymotion · Creator',
    soundPermittedReuse: false,
    videoUrl: '',
    posterUrl: 'https://s1.dmcdn.net/v/test/x720',
    mimeType: 'video/mp4',
    fileSizeBytes: 0,
    durationSec: 20,
    trimStartSec: 0,
    trimEndSec: 20,
    textOverlay: '',
    visibility: 'public',
    processingStatus: 'ready',
    rightsBasis: 'authorised_embed',
    sourceAttribution: 'External · Dailymotion',
    externalSourceUrl: 'https://www.dailymotion.com/video/x8abcde',
    externalPlatform: 'Dailymotion',
    externalEmbedUrl: 'https://www.dailymotion.com/embed/video/x8abcde',
    playbackMode: 'upgraded_embed',
    allowComments: 'everyone',
    allowDownloads: false,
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
  });

  const adapter: WebApiPlatformAdapter = {
    runtime: 'worker',
    env,
    loadDb: async () => db,
    saveDb: async () => undefined,
    getScrapeStatus: async () => db.scrapeState,
    runScrapeBatch: async () => db.scrapeState,
  };

  assert.equal(isAllowedRequestOrigin('https://evil.example.com', 'https://hoppic.example.workers.dev', env), false);
  assert.equal(isAllowedRequestOrigin('https://hoppic.example.workers.dev', 'https://hoppic.example.workers.dev', env), true);

  // 1. Cross-origin POST rejected with 403
  const crossOriginResp = await handleWebApiRequest(
    new Request('https://hoppic.example.workers.dev/api/auth/logout', {
      method: 'POST',
      headers: { Origin: 'https://evil.example.com' },
    }),
    adapter,
  );
  assert.equal(crossOriginResp.status, 403);

  // 2. Unauthenticated write rejected with 401
  const unauthCommentResp = await handleWebApiRequest(
    new Request('https://hoppic.example.workers.dev/api/videos/vid_ext_sample/comments', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Origin: 'https://hoppic.example.workers.dev',
      },
      body: JSON.stringify({ body: 'Nice clip' }),
    }),
    adapter,
  );
  assert.equal(unauthCommentResp.status, 401);

  // 3. Unsafe comment image attachment URL rejected with 400
  const signedCookie = `hoppic_sid=${encodeURIComponent(signSessionId('sid_test_user', env))}`;
  const badCommentResp = await handleWebApiRequest(
    new Request('https://hoppic.example.workers.dev/api/videos/vid_ext_sample/comments', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Origin: 'https://hoppic.example.workers.dev',
        Cookie: signedCookie,
      },
      body: JSON.stringify({
        body: 'Check link',
        attachmentMime: 'image/png',
        imageAttachmentUrl: 'javascript:alert(1)',
      }),
    }),
    adapter,
  );
  assert.equal(badCommentResp.status, 400);

  // 4. Health & paginated feed report Worker runtime and External Source Videos
  const healthResp = await handleWebApiRequest(
    new Request('https://hoppic.example.workers.dev/api/health'),
    adapter,
  );
  assert.equal(healthResp.status, 200);
  const healthJson = (await healthResp.json()) as { runtime: string };
  assert.equal(healthJson.runtime, 'worker');

  const feedResp = await handleWebApiRequest(
    new Request('https://hoppic.example.workers.dev/api/feed?offset=0&limit=5'),
    adapter,
  );
  assert.equal(feedResp.status, 200);
  const feedJson = (await feedResp.json()) as {
    totalCount: number;
    hasMore: boolean;
    videos: Array<{ creatorDisplayName: string }>;
  };
  assert.equal(feedJson.totalCount, 1);
  assert.equal(feedJson.hasMore, false);
  assert.equal(feedJson.videos[0].creatorDisplayName, 'External Source Videos');
});

import { normalizeExistingDb } from '../server/storeCore';
import { buildVideoRecordFromScraped, interleaveScrapedBatches } from '../server/scraperCore';
import { CURRENT_SCRAPE_CATALOG_VERSION } from './feedScrollRules';

test('normalizeExistingDb purges legacy pre-v2 external items while keeping real creator uploads', () => {
  const db = createCleanInitialDatabase(0);
  db.scrapeState.catalogVersion = 1;
  db.scrapeState.totalScraped = 1;
  db.videos.push(
    {
      id: 'vid_ext_legacy_stooges',
      creatorId: EXTERNAL_SOURCE_ACCOUNT.id,
      creatorUsername: EXTERNAL_SOURCE_ACCOUNT.username,
      creatorDisplayName: EXTERNAL_SOURCE_ACCOUNT.displayName,
      creatorAvatarUrl: '',
      title: 'Old 1930s Clip',
      caption: '',
      hashtags: ['meme'],
      soundTitle: 'Internet Archive',
      soundPermittedReuse: false,
      videoUrl: 'https://archive.org/download/old.mp4',
      posterUrl: '',
      mimeType: 'video/mp4',
      fileSizeBytes: 0,
      durationSec: 15,
      trimStartSec: 0,
      trimEndSec: 15,
      textOverlay: '',
      visibility: 'public',
      processingStatus: 'ready',
      rightsBasis: 'authorised_embed',
      sourceAttribution: 'Internet Archive',
      playbackMode: 'native_video',
      allowComments: 'everyone',
      allowDownloads: false,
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
    },
    {
      id: 'vid_real_user_clip',
      creatorId: 'usr_real_1',
      creatorUsername: 'realcreator',
      creatorDisplayName: 'Real Creator',
      creatorAvatarUrl: '',
      title: 'My Own Skate Clip',
      caption: '',
      hashtags: ['skate'],
      soundTitle: 'Original',
      soundPermittedReuse: true,
      videoUrl: '/uploads/skate.mp4',
      posterUrl: '',
      mimeType: 'video/mp4',
      fileSizeBytes: 1200,
      durationSec: 12,
      trimStartSec: 0,
      trimEndSec: 12,
      textOverlay: '',
      visibility: 'public',
      processingStatus: 'ready',
      rightsBasis: 'original_creator',
      sourceAttribution: 'Original',
      playbackMode: 'native_video',
      allowComments: 'everyone',
      allowDownloads: true,
      watermarkIncludeCreator: true,
      isFeatured: false,
      isArchived: false,
      archivedAt: null,
      likesCount: 2,
      commentsCount: 0,
      repostsCount: 0,
      savesCount: 0,
      downloadsCount: 0,
      viewsCount: 10,
      createdAt: new Date().toISOString(),
    },
  );

  const migrated = normalizeExistingDb(db);
  assert.equal(migrated.scrapeState.catalogVersion, CURRENT_SCRAPE_CATALOG_VERSION);
  assert.equal(migrated.scrapeState.totalScraped, 0);
  assert.deepEqual(
    migrated.videos.map((v) => v.id),
    ['vid_real_user_clip'],
  );
});

test('interleaveScrapedBatches round-robins modern providers and preserves Coub audio URLs', () => {
  const coub = [
    {
      sourceUrl: 'https://coub.com/view/abc1',
      platformName: 'Coub',
      title: 'Funny Vine Edit',
      authorHandle: 'meme_editor',
      posterUrl: 'https://coub-anubis-a.akamaized.net/poster1.jpg',
      directVideoUrl: 'https://coub-anubis-a.akamaized.net/video1.mp4',
      embedUrl: null,
      audioUrl: 'https://coub-anubis-a.akamaized.net/audio1.mp3',
      playbackMode: 'native_video' as const,
      durationSec: 10,
      tags: ['vine'],
    },
  ];
  const yt = [
    {
      sourceUrl: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
      platformName: 'YouTube',
      title: 'Iconic 2000s Meme',
      authorHandle: 'Channel',
      posterUrl: 'https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg',
      directVideoUrl: '',
      embedUrl: 'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?autoplay=1&mute=1',
      playbackMode: 'upgraded_embed' as const,
      durationSec: 45,
      tags: ['2000s'],
    },
  ];

  const mixed = interleaveScrapedBatches(coub, yt);
  assert.equal(mixed.length, 2);
  assert.equal(mixed[0].platformName, 'Coub');
  assert.equal(mixed[1].platformName, 'YouTube');

  const record = buildVideoRecordFromScraped(mixed[0], 'meme', {
    id: EXTERNAL_SOURCE_ACCOUNT.id,
    username: EXTERNAL_SOURCE_ACCOUNT.username,
    displayName: EXTERNAL_SOURCE_ACCOUNT.displayName,
    avatarUrl: '',
  });
  assert.equal(record.externalAudioUrl, 'https://coub-anubis-a.akamaized.net/audio1.mp3');
  assert.equal(record.creatorDisplayName, 'External Source Videos');
});

test('Upload Guard allows animated GIF/WebP strictly for profile avatars & banners while keeping comment GIFs blocked', () => {
  const gifBytes = new Uint8Array([0x47, 0x49, 0x46, 0x38, 0x39, 0x61, 0x10, 0x00, 0x10, 0x00, 0x80, 0x00, 0x00]);
  const blockedInComments = validateUploadSignature(gifBytes, 'image/gif', 'image', 5 * 1024 * 1024);
  assert.equal(blockedInComments.ok, false);

  const allowedOnProfile = validateUploadSignature(
    gifBytes,
    'image/gif',
    'animated_profile_media',
    5 * 1024 * 1024,
  );
  assert.equal(allowedOnProfile.ok, true);
  assert.equal(allowedOnProfile.detectedType, 'gif');

  const webpBytes = new Uint8Array([0x52, 0x49, 0x46, 0x46, 0x24, 0x00, 0x00, 0x00, 0x57, 0x45, 0x42, 0x50, 0x56]);
  const allowedWebp = validateUploadSignature(
    webpBytes,
    'image/webp',
    'animated_profile_media',
    5 * 1024 * 1024,
  );
  assert.equal(allowedWebp.ok, true);
  assert.equal(allowedWebp.detectedType, 'webp');
});

test('Worker-safe lazy getSessionSecret works without top-level startup I/O and prefers configured secret', () => {
  const fallbackSecret = getSessionSecret({ HOPPIC_ENVIRONMENT: 'production' });
  assert.ok(fallbackSecret.length >= 32);
  assert.equal(getSessionSecret({ HOPPIC_ENVIRONMENT: 'production' }), fallbackSecret);
  assert.equal(
    getSessionSecret({ HOPPIC_ENVIRONMENT: 'production', HOPPIC_SESSION_SECRET: 'prod_secret_123456' }),
    'prod_secret_123456',
  );
});

test('10-question Team Catalog & RBAC validate all 10 answers and enforce team permissions', () => {
  for (const team of Object.values(TEAM_CATALOG)) {
    assert.equal(team.questions.length, 10);
  }
  const tooShort = validateTeamApplicationAnswers('moderation', [
    { answer: 'a'.repeat(10) },
  ]);
  assert.equal(tooShort.ok, false);

  const valid = validateTeamApplicationAnswers(
    'creator_relations',
    Array.from({ length: 10 }, (_, idx) => ({ answer: `Detailed thoughtful answer number ${idx + 1}` })),
  );
  assert.equal(valid.ok, true);
  assert.equal(valid.normalized.length, 10);

  assert.equal(hasStaffConsoleAccess('standard', []), false);
  assert.equal(hasStaffConsoleAccess('standard', ['creator_relations']), true);
  assert.equal(canTeamPushViralVideo('standard', ['creator_relations']), true);
  assert.equal(canTeamPushViralVideo('standard', ['support']), false);
  assert.equal(canTeamReviewAgeVerification('standard', ['trust_safety'], 'teen'), false);
  assert.equal(canTeamReviewAgeVerification('standard', ['trust_safety'], 'adult'), true);
});

test('Viral momentum score and one-time viral push deliver exactly once per viewer', () => {
  const viralVid = {
    id: 'v_viral',
    likesCount: 50,
    commentsCount: 12,
    repostsCount: 8,
    savesCount: 20,
    viewsCount: 900,
    isFeatured: false,
    viralBoostActive: true,
    viralSeenViewerIds: ['viewer_seen'],
    createdAt: new Date().toISOString(),
  };
  assert.ok(computeViralScore(viralVid, 3) > 100);
  assert.equal(shouldDeliverOneTimeViral(viralVid, 'viewer_new'), true);
  assert.equal(shouldDeliverOneTimeViral(viralVid, 'viewer_seen'), false);

  const normalVid = { id: 'v_norm', viralBoostActive: false, viralSeenViewerIds: [] as string[] };
  assert.deepEqual(
    injectOneTimeViralVideos([normalVid], [viralVid], 'viewer_new').map((v) => v.id),
    ['v_viral', 'v_norm'],
  );
  assert.deepEqual(
    injectOneTimeViralVideos([normalVid], [viralVid], 'viewer_seen').map((v) => v.id),
    ['v_norm'],
  );
});

test('API enforces one-time viral push, Discover & Sound Library, 18+ Selfie+ID immediate purge, and live Staff KPIs', async () => {
  const env = {
    HOPPIC_ENVIRONMENT: 'production',
    APP_URL: 'https://hoppic.example.workers.dev',
    HOPPIC_SESSION_SECRET: 'worker_test_session_secret_value_0123456789',
  };
  const db = createCleanInitialDatabase(0, env);
  db.users.push(
    {
      id: 'usr_founder',
      email: 'kaydankotze17@gmail.com',
      username: 'founder',
      displayName: 'Founder',
      passwordHash: '',
      authProvider: 'google',
      isVerifiedEmail: true,
      emailVerificationCodeHash: null,
      emailVerificationExpiresAt: null,
      emailVerificationAttempts: 0,
      passwordResetCodeHash: null,
      passwordResetExpiresAt: null,
      passwordResetAttempts: 0,
      role: 'founder',
      triageBadge: null,
      teams: ['trust_safety', 'creator_relations'],
      badges: [],
      accountState: 'normal',
      creatorStatus: 'approved',
      ageCategory: 'adult',
      avatarUrl: '',
      bannerUrl: '',
      bannerText: '',
      bio: '',
      profileTheme: 'charcoal',
      profileFont: 'system',
      profileTextSize: 'default',
      twoFactorEnabled: false,
      totpSecret: null,
      dataSaverMode: false,
      reducedMotion: false,
      showInboxActivitySummary: true,
      readReceiptsEnabled: true,
      typingIndicatorsEnabled: true,
      autoArchiveEnabled: false,
      storageQuotaBytes: null,
      blockedUserIds: [],
      mutedUserIds: [],
      recommendationHistoryCount: 0,
      deletionScheduledAt: null,
      deactivatedAt: null,
      restrictionReason: null,
      restrictionExpiresAt: null,
      selfbotStrikes: 0,
      createdAt: new Date().toISOString(),
    },
    {
      id: 'usr_member',
      email: 'member@example.com',
      username: 'memberone',
      displayName: 'Member One',
      passwordHash: '',
      authProvider: 'email',
      isVerifiedEmail: true,
      emailVerificationCodeHash: null,
      emailVerificationExpiresAt: null,
      emailVerificationAttempts: 0,
      passwordResetCodeHash: null,
      passwordResetExpiresAt: null,
      passwordResetAttempts: 0,
      role: 'standard',
      triageBadge: null,
      teams: [],
      badges: [],
      accountState: 'normal',
      creatorStatus: 'none',
      ageCategory: 'teen',
      avatarUrl: '',
      bannerUrl: '',
      bannerText: '',
      bio: '',
      profileTheme: 'charcoal',
      profileFont: 'system',
      profileTextSize: 'default',
      twoFactorEnabled: false,
      totpSecret: null,
      dataSaverMode: false,
      reducedMotion: false,
      showInboxActivitySummary: true,
      readReceiptsEnabled: true,
      typingIndicatorsEnabled: true,
      autoArchiveEnabled: false,
      storageQuotaBytes: null,
      blockedUserIds: [],
      mutedUserIds: [],
      recommendationHistoryCount: 0,
      deletionScheduledAt: null,
      deactivatedAt: null,
      restrictionReason: null,
      restrictionExpiresAt: null,
      selfbotStrikes: 0,
      createdAt: new Date().toISOString(),
    },
  );
  db.sessions.push(
    {
      id: 'sid_founder',
      userId: 'usr_founder',
      userAgent: 'FounderBrowser',
      createdAt: new Date().toISOString(),
      lastSeenAt: new Date().toISOString(),
    },
    {
      id: 'sid_member',
      userId: 'usr_member',
      userAgent: 'MemberBrowser',
      createdAt: new Date().toISOString(),
      lastSeenAt: new Date().toISOString(),
    },
  );
  db.videos.push({
    id: 'vid_push_1',
    creatorId: 'usr_founder',
    creatorUsername: 'founder',
    creatorDisplayName: 'Founder',
    creatorAvatarUrl: '',
    title: 'Skate Trick Edit',
    caption: 'Backside flip',
    hashtags: ['skate', 'tricks'],
    soundTitle: 'Midnight Phonk Drift · HopPic Mix',
    soundPermittedReuse: true,
    videoUrl: '/uploads/clip.mp4',
    posterUrl: '',
    mimeType: 'video/mp4',
    fileSizeBytes: 2048,
    durationSec: 12,
    trimStartSec: 0,
    trimEndSec: 12,
    textOverlay: '',
    videoFilter: 'vivid_hd',
    isForKids: false,
    visibility: 'public',
    processingStatus: 'ready',
    rightsBasis: 'original_creator',
    sourceAttribution: 'Original',
    playbackMode: 'native_video',
    allowComments: 'everyone',
    allowDownloads: true,
    watermarkIncludeCreator: true,
    isFeatured: false,
    viralBoostActive: false,
    isArchived: false,
    archivedAt: null,
    likesCount: 5,
    commentsCount: 0,
    repostsCount: 1,
    savesCount: 2,
    downloadsCount: 0,
    viewsCount: 20,
    createdAt: new Date().toISOString(),
  });

  const adapter: WebApiPlatformAdapter = {
    runtime: 'worker',
    env,
    loadDb: async () => db,
    saveDb: async () => undefined,
    getScrapeStatus: async () => db.scrapeState,
    runScrapeBatch: async () => db.scrapeState,
  };
  const founderCookie = `hoppic_sid=${encodeURIComponent(signSessionId('sid_founder', env))}`;
  const memberCookie = `hoppic_sid=${encodeURIComponent(signSessionId('sid_member', env))}`;

  // Member cannot push a video globally
  const forbiddenPush = await handleWebApiRequest(
    new Request('https://hoppic.example.workers.dev/api/videos/vid_push_1/make-viral', {
      method: 'POST',
      headers: { Origin: 'https://hoppic.example.workers.dev', Cookie: memberCookie },
    }),
    adapter,
  );
  assert.equal(forbiddenPush.status, 403);

  // Founder pushes video globally (everyone sees once)
  const okPush = await handleWebApiRequest(
    new Request('https://hoppic.example.workers.dev/api/videos/vid_push_1/make-viral', {
      method: 'POST',
      headers: { Origin: 'https://hoppic.example.workers.dev', Cookie: founderCookie },
    }),
    adapter,
  );
  assert.equal(okPush.status, 200);
  assert.equal(db.videos[0].viralBoostActive, true);

  // Member marks video viewed -> subsequent feed drops one-time boost priority for them
  const viewResp = await handleWebApiRequest(
    new Request('https://hoppic.example.workers.dev/api/videos/vid_push_1/view', {
      method: 'POST',
      headers: { Origin: 'https://hoppic.example.workers.dev', Cookie: memberCookie },
    }),
    adapter,
  );
  assert.equal(viewResp.status, 200);
  assert.ok(db.videos[0].viralSeenViewerIds?.includes('usr_member'));

  // Discover & Sound Library return matching results
  const discoverResp = await handleWebApiRequest(
    new Request('https://hoppic.example.workers.dev/api/discover?q=skate'),
    adapter,
  );
  assert.equal(discoverResp.status, 200);
  const discoverJson = (await discoverResp.json()) as { videos: VideoRecord[] };
  assert.equal(discoverJson.videos.length, 1);

  const soundResp = await handleWebApiRequest(
    new Request('https://hoppic.example.workers.dev/api/sounds/midnight-phonk-drift-hoppic-mix'),
    adapter,
  );
  assert.equal(soundResp.status, 200);
  const soundJson = (await soundResp.json()) as { videos: VideoRecord[] };
  assert.equal(soundJson.videos.length, 1);

  // Member submits 18+ Selfie + ID verification, then Founder approves -> immediate image purge
  const tinyPng = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+ip1sAAAAASUVORK5CYII=';
  const ageSubmitResp = await handleWebApiRequest(
    new Request('https://hoppic.example.workers.dev/api/age-verification', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Origin: 'https://hoppic.example.workers.dev',
        Cookie: memberCookie,
      },
      body: JSON.stringify({
        selfieDataUrl: tinyPng,
        idDocumentDataUrl: tinyPng,
        confirmedHumanOnly: true,
      }),
    }),
    adapter,
  );
  assert.equal(ageSubmitResp.status, 201);
  const ageJson = (await ageSubmitResp.json()) as { submission: { id: string } };

  const reviewResp = await handleWebApiRequest(
    new Request(`https://hoppic.example.workers.dev/api/staff/age-verifications/${ageJson.submission.id}/review`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Origin: 'https://hoppic.example.workers.dev',
        Cookie: founderCookie,
      },
      body: JSON.stringify({ decision: 'approved', note: 'Verified' }),
    }),
    adapter,
  );
  assert.equal(reviewResp.status, 200);
  assert.equal(db.users.find((u) => u.id === 'usr_member')?.ageCategory, 'adult');
  assert.equal(db.ageVerifications[0].selfieDataUrl, '');
  assert.equal(db.ageVerifications[0].idDocumentDataUrl, '');
  assert.ok(db.ageVerifications[0].purgedAt);

  // Staff Dashboard overview reports live KPIs
  const staffResp = await handleWebApiRequest(
    new Request('https://hoppic.example.workers.dev/api/staff/overview', {
      headers: { Cookie: founderCookie },
    }),
    adapter,
  );
  assert.equal(staffResp.status, 200);
  const staffJson = (await staffResp.json()) as {
    stats: { onlineUsersCount: number; totalUsersCount: number; totalVideosUploadedCount: number };
  };
  assert.equal(staffJson.stats.onlineUsersCount, 2);
  assert.equal(staffJson.stats.totalUsersCount, 2);
  assert.equal(staffJson.stats.totalVideosUploadedCount, 1);
});

import { hashPassword, verifySignedSessionCookie } from '../server/auth';

test('Persistent deterministic sessions survive isolate restarts via Bearer token and self-heal cookies', async () => {
  const isolate1Env = {
    HOPPIC_ENVIRONMENT: 'production',
    APP_URL: 'https://hoppic.example.workers.dev',
    SUPABASE_SERVICE_ROLE_KEY: 'supabase_service_key_stable_for_tests',
  };
  const isolate2Env = {
    HOPPIC_ENVIRONMENT: 'production',
    APP_URL: 'https://hoppic.example.workers.dev',
    SUPABASE_SERVICE_ROLE_KEY: 'supabase_service_key_stable_for_tests',
  };

  // 1. Different isolate env objects without HOPPIC_SESSION_SECRET derive identical secret deterministically
  const secret1 = getSessionSecret(isolate1Env);
  const secret2 = getSessionSecret(isolate2Env);
  assert.equal(secret1, secret2);

  const db = createCleanInitialDatabase(0, isolate1Env);
  db.users.push({
    id: 'usr_persist',
    email: 'persist@example.com',
    username: 'persistuser',
    displayName: 'Persist User',
    passwordHash: hashPassword('StrongPass!2026'),
    authProvider: 'email',
    isVerifiedEmail: true,
    emailVerificationCodeHash: null,
    emailVerificationExpiresAt: null,
    emailVerificationAttempts: 0,
    passwordResetCodeHash: null,
    passwordResetExpiresAt: null,
    passwordResetAttempts: 0,
    role: 'standard',
    triageBadge: null,
    teams: [],
    badges: [],
    accountState: 'normal',
    creatorStatus: 'none',
    ageCategory: 'adult',
    avatarUrl: '',
    bannerUrl: '',
    bannerText: '',
    bio: '',
    profileTheme: 'charcoal',
    profileFont: 'system',
    profileTextSize: 'default',
    twoFactorEnabled: false,
    totpSecret: null,
    dataSaverMode: false,
    reducedMotion: false,
    showInboxActivitySummary: true,
    readReceiptsEnabled: true,
    typingIndicatorsEnabled: true,
    autoArchiveEnabled: false,
    storageQuotaBytes: null,
    blockedUserIds: [],
    mutedUserIds: [],
    recommendationHistoryCount: 0,
    deletionScheduledAt: null,
    deactivatedAt: null,
    restrictionReason: null,
    restrictionExpiresAt: null,
    selfbotStrikes: 0,
    createdAt: new Date().toISOString(),
  });

  const adapter1: WebApiPlatformAdapter = {
    runtime: 'worker',
    env: isolate1Env,
    loadDb: async () => db,
    saveDb: async () => undefined,
    getScrapeStatus: async () => db.scrapeState,
    runScrapeBatch: async () => db.scrapeState,
  };

  // 2. Email login issues persistent sessionToken + long-lived Set-Cookie
  const loginResp = await handleWebApiRequest(
    new Request('https://hoppic.example.workers.dev/api/auth/login', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Origin: 'https://hoppic.example.workers.dev',
      },
      body: JSON.stringify({ identifier: 'persist@example.com', password: 'StrongPass!2026' }),
    }),
    adapter1,
  );
  assert.equal(loginResp.status, 200);
  const loginJson = (await loginResp.json()) as {
    user: { id: string };
    sessionToken?: string;
  };
  assert.equal(loginJson.user.id, 'usr_persist');
  assert.ok(loginJson.sessionToken && loginJson.sessionToken.includes('.'));
  const setCookie = loginResp.headers.get('set-cookie') || '';
  assert.ok(setCookie.includes('Max-Age=31536000'));
  assert.equal(verifySignedSessionCookie(loginJson.sessionToken, isolate2Env), db.sessions[0].id);

  // 3. Simulated browser restart / cookie-blocked iframe on a brand-new Worker isolate using ONLY Bearer token
  const adapter2: WebApiPlatformAdapter = {
    runtime: 'worker',
    env: isolate2Env,
    loadDb: async () => db,
    saveDb: async () => undefined,
    getScrapeStatus: async () => db.scrapeState,
    runScrapeBatch: async () => db.scrapeState,
  };

  const meResp = await handleWebApiRequest(
    new Request('https://hoppic.example.workers.dev/api/auth/me', {
      headers: { Authorization: `Bearer ${loginJson.sessionToken}` },
    }),
    adapter2,
  );
  assert.equal(meResp.status, 200);
  const meJson = (await meResp.json()) as {
    user: { id: string } | null;
    sessionToken?: string;
  };
  assert.equal(meJson.user?.id, 'usr_persist');
  assert.equal(meJson.sessionToken, loginJson.sessionToken);
  assert.ok((meResp.headers.get('set-cookie') || '').includes('hoppic_sid='));

  // 4. Manual logout revokes the session even when invoked with Bearer token
  const logoutResp = await handleWebApiRequest(
    new Request('https://hoppic.example.workers.dev/api/auth/logout', {
      method: 'POST',
      headers: {
        Origin: 'https://hoppic.example.workers.dev',
        Authorization: `Bearer ${loginJson.sessionToken}`,
      },
    }),
    adapter2,
  );
  assert.equal(logoutResp.status, 200);
  assert.equal(db.sessions.length, 0);
});

test('Staff RBAC routes enforce permissions, protect private internalNotes, and log audit actions', async () => {
  const env = {
    HOPPIC_ENVIRONMENT: 'production',
    APP_URL: 'https://hoppic.example.workers.dev',
    HOPPIC_SESSION_SECRET: 'staff_rbac_test_secret_0123456789abcdef',
  };
  const db = createCleanInitialDatabase(0, env);
  const now = new Date().toISOString();
  db.users.push(
    {
      id: 'usr_founder_rbac',
      email: 'kaydankotze17@gmail.com',
      username: 'founderrbac',
      displayName: 'Founder RBAC',
      passwordHash: '',
      authProvider: 'google',
      isVerifiedEmail: true,
      emailVerificationCodeHash: null,
      emailVerificationExpiresAt: null,
      emailVerificationAttempts: 0,
      passwordResetCodeHash: null,
      passwordResetExpiresAt: null,
      passwordResetAttempts: 0,
      role: 'founder',
      triageBadge: null,
      teams: ['trust_safety', 'engineering', 'moderation', 'creator_relations'],
      badges: [],
      accountState: 'normal',
      creatorStatus: 'approved',
      ageCategory: 'adult',
      avatarUrl: '',
      bannerUrl: '',
      bannerText: '',
      bio: '',
      profileTheme: 'charcoal',
      profileFont: 'system',
      profileTextSize: 'default',
      twoFactorEnabled: false,
      totpSecret: null,
      dataSaverMode: false,
      reducedMotion: false,
      showInboxActivitySummary: true,
      readReceiptsEnabled: true,
      typingIndicatorsEnabled: true,
      autoArchiveEnabled: false,
      storageQuotaBytes: null,
      blockedUserIds: [],
      mutedUserIds: [],
      recommendationHistoryCount: 0,
      deletionScheduledAt: null,
      deactivatedAt: null,
      restrictionReason: null,
      restrictionExpiresAt: null,
      selfbotStrikes: 0,
      createdAt: now,
    },
    {
      id: 'usr_applicant',
      email: 'applicant@example.com',
      username: 'applicant',
      displayName: 'Applicant',
      passwordHash: '',
      authProvider: 'email',
      isVerifiedEmail: true,
      emailVerificationCodeHash: null,
      emailVerificationExpiresAt: null,
      emailVerificationAttempts: 0,
      passwordResetCodeHash: null,
      passwordResetExpiresAt: null,
      passwordResetAttempts: 0,
      role: 'standard',
      triageBadge: null,
      teams: [],
      badges: [],
      accountState: 'normal',
      creatorStatus: 'none',
      ageCategory: 'adult',
      avatarUrl: '',
      bannerUrl: '',
      bannerText: '',
      bio: '',
      profileTheme: 'charcoal',
      profileFont: 'system',
      profileTextSize: 'default',
      twoFactorEnabled: false,
      totpSecret: null,
      dataSaverMode: false,
      reducedMotion: false,
      showInboxActivitySummary: true,
      readReceiptsEnabled: true,
      typingIndicatorsEnabled: true,
      autoArchiveEnabled: false,
      storageQuotaBytes: null,
      blockedUserIds: [],
      mutedUserIds: [],
      recommendationHistoryCount: 0,
      deletionScheduledAt: null,
      deactivatedAt: null,
      restrictionReason: null,
      restrictionExpiresAt: null,
      selfbotStrikes: 0,
      createdAt: now,
    },
  );
  db.sessions.push(
    { id: 'sid_f_rbac', userId: 'usr_founder_rbac', userAgent: 'UA', createdAt: now, lastSeenAt: now },
    { id: 'sid_a_rbac', userId: 'usr_applicant', userAgent: 'UA', createdAt: now, lastSeenAt: now },
  );
  db.videos.push({
    id: 'vid_rbac_1',
    creatorId: 'usr_founder_rbac',
    creatorUsername: 'founderrbac',
    creatorDisplayName: 'Founder RBAC',
    creatorAvatarUrl: '',
    title: 'Clean Anime Transition Edit',
    caption: 'AMV transitions #anime #edit',
    hashtags: ['anime', 'edit'],
    soundTitle: 'Original Sound',
    soundPermittedReuse: true,
    videoUrl: '/uploads/edit.mp4',
    posterUrl: '',
    mimeType: 'video/mp4',
    fileSizeBytes: 512_000,
    durationSec: 18,
    trimStartSec: 0,
    trimEndSec: 18,
    textOverlay: '',
    visibility: 'public',
    processingStatus: 'ready',
    rightsBasis: 'original_creator',
    sourceAttribution: 'Original',
    playbackMode: 'native_video',
    storageClass: 'direct_upload',
    thumbnailStatus: 'pending',
    editCategory: 'Anime edits',
    isEdit: true,
    editQualityScore: 84,
    allowComments: 'everyone',
    allowDownloads: true,
    watermarkIncludeCreator: true,
    isFeatured: false,
    isArchived: false,
    archivedAt: null,
    likesCount: 15,
    commentsCount: 3,
    repostsCount: 4,
    savesCount: 9,
    downloadsCount: 0,
    viewsCount: 140,
    createdAt: now,
  });
  db.videoProcessingJobs.push({
    id: 'vpj_failed_1',
    videoId: 'vid_rbac_1',
    videoTitle: 'Clean Anime Transition Edit',
    creatorId: 'usr_founder_rbac',
    storageClass: 'direct_upload',
    jobType: 'thumbnail_extract',
    status: 'failed',
    attempts: 1,
    lastError: 'Simulated timeout',
    createdAt: now,
    updatedAt: now,
  });

  const adapter: WebApiPlatformAdapter = {
    runtime: 'worker',
    env,
    loadDb: async () => db,
    saveDb: async () => undefined,
    getScrapeStatus: async () => db.scrapeState,
    runScrapeBatch: async () => db.scrapeState,
  };
  const founderToken = signSessionId('sid_f_rbac', env);
  const applicantToken = signSessionId('sid_a_rbac', env);

  // 1. Standard user rejected on new Staff RBAC endpoints
  for (const path of ['/api/staff/users', '/api/staff/videos', '/api/staff/analytics', '/api/staff/system-health']) {
    const denied = await handleWebApiRequest(
      new Request(`https://hoppic.example.workers.dev${path}`, {
        headers: { Authorization: `Bearer ${applicantToken}` },
      }),
      adapter,
    );
    assert.equal(denied.status, 403, `Expected 403 for standard user on ${path}`);
  }

  // 2. Applicant submitting 15-Q staff application receives sanitized record without internalNotes
  const answers = Array.from({ length: 15 }, (_, idx) => ({
    questionNumber: idx + 1,
    answer: `Thoughtful community moderation answer number ${idx + 1} with realistic community safety detail.`,
  }));
  const appResp = await handleWebApiRequest(
    new Request('https://hoppic.example.workers.dev/api/staff-applications', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Origin: 'https://hoppic.example.workers.dev',
        Authorization: `Bearer ${applicantToken}`,
      },
      body: JSON.stringify({
        username: 'applicant',
        ageGroup: '18+',
        parentAware: false,
        preferredPosition: 'Community Moderator',
        answers,
        agreedToPolicies: true,
      }),
    }),
    adapter,
  );
  assert.equal(appResp.status, 201);
  const appJson = (await appResp.json()) as { application: Record<string, unknown> };
  assert.equal('internalNotes' in appJson.application, false);

  // 3. Founder accesses Users, Videos, Analytics, System Health, and retries processing job
  const usersResp = await handleWebApiRequest(
    new Request('https://hoppic.example.workers.dev/api/staff/users?q=applicant', {
      headers: { Authorization: `Bearer ${founderToken}` },
    }),
    adapter,
  );
  assert.equal(usersResp.status, 200);
  const usersJson = (await usersResp.json()) as { users: Array<{ username: string }> };
  assert.equal(usersJson.users.length, 1);
  assert.equal(usersJson.users[0].username, 'applicant');

  const videosResp = await handleWebApiRequest(
    new Request('https://hoppic.example.workers.dev/api/staff/videos?storageClass=direct_upload', {
      headers: { Authorization: `Bearer ${founderToken}` },
    }),
    adapter,
  );
  assert.equal(videosResp.status, 200);
  const videosJson = (await videosResp.json()) as { videos: Array<{ id: string }> };
  assert.equal(videosJson.videos.length, 1);

  const actionResp = await handleWebApiRequest(
    new Request('https://hoppic.example.workers.dev/api/staff/videos/vid_rbac_1/action', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Origin: 'https://hoppic.example.workers.dev',
        Authorization: `Bearer ${founderToken}`,
      },
      body: JSON.stringify({ action: 'restrict', reason: 'Manual review check' }),
    }),
    adapter,
  );
  assert.equal(actionResp.status, 200);
  assert.equal(db.videos[0].safetyClass, 'restricted');
  assert.ok(db.auditLogs.some((l) => l.action === 'VIDEO_RESTRICTED'));

  const analyticsResp = await handleWebApiRequest(
    new Request('https://hoppic.example.workers.dev/api/staff/analytics', {
      headers: { Authorization: `Bearer ${founderToken}` },
    }),
    adapter,
  );
  assert.equal(analyticsResp.status, 200);
  const analyticsJson = (await analyticsResp.json()) as { analytics: { directUploadedVideos: number } };
  assert.equal(analyticsJson.analytics.directUploadedVideos, 1);

  const healthResp = await handleWebApiRequest(
    new Request('https://hoppic.example.workers.dev/api/staff/system-health', {
      headers: { Authorization: `Bearer ${founderToken}` },
    }),
    adapter,
  );
  assert.equal(healthResp.status, 200);
  const healthJson = (await healthResp.json()) as { health: { processingQueue: { failedCount: number } } };
  assert.equal(healthJson.health.processingQueue.failedCount, 1);

  const retryResp = await handleWebApiRequest(
    new Request('https://hoppic.example.workers.dev/api/staff/processing-jobs/vpj_failed_1/retry', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Origin: 'https://hoppic.example.workers.dev',
        Authorization: `Bearer ${founderToken}`,
      },
    }),
    adapter,
  );
  assert.equal(retryResp.status, 200);
  assert.equal(db.videoProcessingJobs[0].status, 'ready');
  assert.equal(db.videoProcessingJobs[0].attempts, 2);
});

test('Developer role grants Dev Station clearance and Puter AI endpoints mask tokens & enforce RBAC', async () => {
  const { isStaffOrFounder, canTeamManageEngineering } = await import('./security');
  assert.equal(isStaffOrFounder('developer'), true);
  assert.equal(canTeamManageEngineering('developer', []), true);
  assert.equal(canTeamManageEngineering('standard', []), false);
  assert.equal(formatRoleLabel('developer'), 'Developer');

  const env = {
    HOPPIC_ENVIRONMENT: 'production',
    APP_URL: 'https://hoppic.example.workers.dev',
    HOPPIC_SESSION_SECRET: 'dev_station_test_secret_value_123456789',
  };
  const db = createCleanInitialDatabase(0, env);
  const now = new Date().toISOString();
  db.users.push(
    {
      id: 'usr_dev',
      email: 'dev@example.com',
      username: 'hopdev',
      displayName: 'Hop Dev',
      passwordHash: '',
      authProvider: 'email',
      isVerifiedEmail: true,
      emailVerificationCodeHash: null,
      emailVerificationExpiresAt: null,
      emailVerificationAttempts: 0,
      passwordResetCodeHash: null,
      passwordResetExpiresAt: null,
      passwordResetAttempts: 0,
      role: 'developer',
      triageBadge: null,
      teams: [],
      badges: [],
      accountState: 'normal',
      creatorStatus: 'none',
      ageCategory: 'adult',
      avatarUrl: '',
      bannerUrl: '',
      bannerText: '',
      bio: '',
      profileTheme: 'sapphire',
      profileFont: 'system',
      twoFactorEnabled: false,
      totpSecret: null,
      dataSaverMode: false,
      reducedMotion: false,
      showInboxActivitySummary: true,
      readReceiptsEnabled: true,
      typingIndicatorsEnabled: true,
      autoArchiveEnabled: false,
      storageQuotaBytes: null,
      blockedUserIds: [],
      mutedUserIds: [],
      recommendationHistoryCount: 0,
      deletionScheduledAt: null,
      deactivatedAt: null,
      restrictionReason: null,
      restrictionExpiresAt: null,
      selfbotStrikes: 0,
      createdAt: now,
    },
    {
      id: 'usr_std',
      email: 'std@example.com',
      username: 'stduser',
      displayName: 'Std User',
      passwordHash: '',
      authProvider: 'email',
      isVerifiedEmail: true,
      emailVerificationCodeHash: null,
      emailVerificationExpiresAt: null,
      emailVerificationAttempts: 0,
      passwordResetCodeHash: null,
      passwordResetExpiresAt: null,
      passwordResetAttempts: 0,
      role: 'standard',
      triageBadge: null,
      teams: [],
      badges: [],
      accountState: 'normal',
      creatorStatus: 'none',
      ageCategory: 'adult',
      avatarUrl: '',
      bannerUrl: '',
      bannerText: '',
      bio: '',
      profileTheme: 'sapphire',
      profileFont: 'system',
      twoFactorEnabled: false,
      totpSecret: null,
      dataSaverMode: false,
      reducedMotion: false,
      showInboxActivitySummary: true,
      readReceiptsEnabled: true,
      typingIndicatorsEnabled: true,
      autoArchiveEnabled: false,
      storageQuotaBytes: null,
      blockedUserIds: [],
      mutedUserIds: [],
      recommendationHistoryCount: 0,
      deletionScheduledAt: null,
      deactivatedAt: null,
      restrictionReason: null,
      restrictionExpiresAt: null,
      selfbotStrikes: 0,
      createdAt: now,
    },
  );
  db.sessions.push(
    { id: 'sid_dev', userId: 'usr_dev', userAgent: 'Test', createdAt: now, lastSeenAt: now },
    { id: 'sid_std', userId: 'usr_std', userAgent: 'Test', createdAt: now, lastSeenAt: now },
  );
  const adapter: WebApiPlatformAdapter = {
    runtime: 'worker',
    env,
    loadDb: async () => db,
    saveDb: async () => undefined,
    getScrapeStatus: async () => db.scrapeState,
    runScrapeBatch: async () => db.scrapeState,
  };
  const devCookie = `hoppic_sid=${encodeURIComponent(signSessionId('sid_dev', env))}`;
  const stdCookie = `hoppic_sid=${encodeURIComponent(signSessionId('sid_std', env))}`;

  // Standard user blocked from Puter AI config
  const stdResp = await handleWebApiRequest(
    new Request('https://hoppic.example.workers.dev/api/dev/puter', { headers: { Cookie: stdCookie } }),
    adapter,
  );
  assert.equal(stdResp.status, 403);

  // Developer can save token and read back ONLY masked version
  const secretToken = 'puter_secret_token_998877665544332211';
  const putResp = await handleWebApiRequest(
    new Request('https://hoppic.example.workers.dev/api/dev/puter', {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Origin: 'https://hoppic.example.workers.dev',
        Cookie: devCookie,
      },
      body: JSON.stringify({ token: secretToken, model: 'gpt-4o-mini', enabled: true }),
    }),
    adapter,
  );
  assert.equal(putResp.status, 200);
  const putJson = (await putResp.json()) as { configured: boolean; tokenMasked: string; enabled: boolean };
  assert.equal(putJson.configured, true);
  assert.equal(putJson.enabled, true);
  assert.equal(putJson.tokenMasked.includes('998877665544'), false);
  assert.ok(putJson.tokenMasked.includes('••••'));
  assert.equal(db.devConfig?.puterAiToken, secretToken);
});



