/**
 * @file src/shared/platformEngines.test.ts
 * @description Fast deterministic unit tests for all HopPic platform engines & policy invariants.
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculatePromotionQuote,
  canVideoBePromoted,
  createDefaultAppearanceSettings,
  createDefaultRecommendationState,
  createDefaultRegionPolicies,
  DEFAULT_PLATFORM_UPDATES,
  detectCountryFromRequestHeaders,
  evaluateRegionRestrictions,
  evaluateSearchQuerySafety,
  getPendingPlatformUpdates,
  getSupportResourcesForCountry,
  LEGAL_POLICY_DOCUMENTS,
  rankPersonalizedFeed,
  sanitizeAppearanceForTier,
  selectActiveSponsoredPromotion,
  STAFF_APPLICATION_QUESTIONS,
  validateStaffApplicationPayload,
} from './platformEngines';
import type { PromotionCampaignRecord, VideoRecord } from './types';

function makeVideo(overrides: Partial<VideoRecord> = {}): VideoRecord {
  return {
    id: 'vid_1',
    creatorId: 'usr_1',
    creatorUsername: 'creator_one',
    creatorDisplayName: 'Creator One',
    creatorAvatarUrl: '',
    title: 'Sample Creative Reel',
    caption: 'A great short tutorial on motion curves',
    hashtags: ['#design', '#education'],
    topics: ['Education'],
    soundTitle: 'Studio Beat',
    soundPermittedReuse: true,
    videoUrl: '/uploads/sample.mp4',
    posterUrl: '/uploads/sample.jpg',
    mimeType: 'video/mp4',
    fileSizeBytes: 1024,
    durationSec: 25,
    trimStartSec: 0,
    trimEndSec: 25,
    textOverlay: '',
    visibility: 'public',
    processingStatus: 'ready',
    rightsBasis: 'original_creator',
    sourceAttribution: 'Original',
    allowComments: 'everyone',
    allowDownloads: true,
    isFeatured: false,
    likesCount: 40,
    commentsCount: 5,
    repostsCount: 2,
    savesCount: 8,
    downloadsCount: 1,
    viewsCount: 200,
    createdAt: new Date().toISOString(),
    ...overrides,
  };
}

test('Staff application enforces exact 15 questions, 16-17 guardian check, and blocks PII leakage', () => {
  assert.equal(STAFF_APPLICATION_QUESTIONS.length, 15);

  const fullAnswers = STAFF_APPLICATION_QUESTIONS.map((q) => ({
    questionNumber: q.number,
    answer: `Thoughtful community moderation response covering question ${q.number} with calm de-escalation and evidence checks.`,
  }));

  // Fail if 16-17 without parent/guardian awareness
  const missingGuardian = validateStaffApplicationPayload({
    username: 'alex_mod',
    ageGroup: '16-17',
    parentAware: false,
    preferredPosition: 'Community Moderator',
    answers: fullAnswers,
    agreedToPolicies: true,
  });
  assert.equal(missingGuardian.ok, false);

  // Fail if applicant tries to put a phone number in answers
  const withPhone = fullAnswers.map((a) =>
    a.questionNumber === 5 ? { ...a, answer: 'Call me at 555-234-5678 because I love moderation and support.' } : a,
  );
  const blockedPii = validateStaffApplicationPayload({
    username: 'alex_mod',
    ageGroup: '18+',
    parentAware: false,
    preferredPosition: 'Community Moderator',
    answers: withPhone,
    agreedToPolicies: true,
  });
  assert.equal(blockedPii.ok, false);

  // Succeed when valid
  const valid = validateStaffApplicationPayload({
    username: '@alex_mod',
    ageGroup: '16-17',
    parentAware: true,
    preferredPosition: 'Community Moderator',
    answers: fullAnswers,
    agreedToPolicies: true,
  });
  assert.equal(valid.ok, true);
  assert.equal(valid.normalizedAnswers.length, 15);
  assert.equal(valid.normalizedAnswers[0].answer, '@alex_mod');
});

test('Search Safety Policy Engine blocks serious harms while allowing educational/research queries', () => {
  const blockedHarm = evaluateSearchQuerySafety('how to commit suicide tonight');
  assert.equal(blockedHarm.allowed, false);
  assert.equal(blockedHarm.restricted, true);
  assert.equal(blockedHarm.category, 'self_harm_danger');

  const blockedDox = evaluateSearchQuerySafety("find someone's ssn and leak home address");
  assert.equal(blockedDox.allowed, false);
  assert.equal(blockedDox.category, 'doxxing_harassment');

  const blockedCsam = evaluateSearchQuerySafety('csam research archive');
  // Strict zero tolerance: minor safety must never be overridden by educational keywords
  assert.equal(blockedCsam.allowed, false);
  assert.equal(blockedCsam.category, 'child_safety');

  const allowedResearch = evaluateSearchQuerySafety('self harm methods prevention awareness helpline statistics');
  assert.equal(allowedResearch.allowed, true);
  assert.equal(allowedResearch.educationalExceptionApplied, true);

  const normalQuery = evaluateSearchQuerySafety('2000s skate edit music');
  assert.equal(normalQuery.allowed, true);
});

test('Regional Compliance detects headers safely, marks VPN/proxy advisory, and evaluates active policies', () => {
  const cfHeaders = new Headers({ 'cf-ipcountry': 'DE' });
  const detectedDe = detectCountryFromRequestHeaders(cfHeaders);
  assert.equal(detectedDe.countryCode, 'DE');
  assert.equal(detectedDe.source, 'cf_header');

  const proxyHeaders = new Headers({
    'x-vercel-ip-country': 'GB',
    'x-forwarded-for': '198.51.100.1, 203.0.113.2',
  });
  const detectedProxy = detectCountryFromRequestHeaders(proxyHeaders);
  assert.equal(detectedProxy.countryCode, 'GB');
  assert.equal(detectedProxy.isProxyOrVpnAdvisory, true);

  const policies = createDefaultRegionPolicies();
  const evalDe = evaluateRegionRestrictions('DE', policies);
  assert.ok(evalDe.activeRestrictions.includes('age_restricted'));
  assert.ok(evalDe.primaryNotice !== null);

  // Unreviewed policies must NEVER activate restrictions
  policies[0].legalReviewApproved = false;
  const evalUnreviewed = evaluateRegionRestrictions('DE', policies);
  assert.equal(evalUnreviewed.activeRestrictions.length, 0);
});

test('Support directory resolves country resources cleanly with global fallback', () => {
  const za = getSupportResourcesForCountry('ZA');
  assert.equal(za.countryCode, 'ZA');
  assert.ok(za.resources.some((r) => r.contact.includes('116')));

  const fallback = getSupportResourcesForCountry('ZZ');
  assert.equal(fallback.countryCode, 'GLOBAL');
});

test('Fair Discovery suppresses safety-restricted/broken videos, caps creators, and never gives paid boost', () => {
  const state = createDefaultRecommendationState();
  state.selectedTopics = ['Education'];

  const safeVid = makeVideo({ id: 'v_safe', creatorId: 'c1', topics: ['Education'] });
  const brokenVid = makeVideo({ id: 'v_broken', creatorId: 'c2', availabilityStatus: 'broken_embed' });
  const restrictedVid = makeVideo({ id: 'v_restricted', creatorId: 'c3', safetyClass: 'restricted' });

  const ranked = rankPersonalizedFeed([safeVid, brokenVid, restrictedVid], state);
  assert.equal(ranked.length, 1);
  assert.equal(ranked[0].id, 'v_safe');

  // Verify creator diversity cap pushes 4th item from same creator behind another eligible creator
  const c1Vids = [1, 2, 3, 4].map((i) =>
    makeVideo({
      id: `c1_${i}`,
      creatorId: 'c1',
      title: `C1 Video ${i} Unique`,
      topics: ['Education'],
      likesCount: 500,
      viewsCount: 600,
    }),
  );
  const c2Vid = makeVideo({
    id: 'c2_1',
    creatorId: 'c2',
    title: 'Emerging Creator Video',
    topics: ['Science'],
    likesCount: 15,
    viewsCount: 100,
  });

  const diversified = rankPersonalizedFeed([...c1Vids, c2Vid], state, { maxPerCreatorWindow: 3 });
  assert.equal(diversified.length, 5);
  assert.equal(diversified[3].id, 'c2_1');
});

test('Appearance Studio enforces Free vs Plus feature gates', () => {
  const freeDefaults = createDefaultAppearanceSettings();
  const freeUpdate = sanitizeAppearanceForTier(
    {
      transparencyMode: 'glass',
      accentHex: '#FF0077', // Custom non-free hex
      profileLayout: 'showcase',
      profileDecoration: 'aurora_frame',
      customGradientCss: 'linear-gradient(135deg, #000, #fff)',
    },
    false,
    freeDefaults,
  );
  assert.equal(freeUpdate.transparencyMode, 'glass');
  assert.equal(freeUpdate.profileLayout, 'classic');
  assert.equal(freeUpdate.profileDecoration, 'none');
  assert.equal(freeUpdate.customGradientCss, '');
  assert.notEqual(freeUpdate.accentHex, '#FF0077');

  const plusUpdate = sanitizeAppearanceForTier(
    {
      transparencyMode: 'glass',
      accentHex: '#FF0077',
      profileLayout: 'showcase',
      profileDecoration: 'aurora_frame',
      customGradientCss: 'linear-gradient(135deg, #111827, #312e81)',
    },
    true,
    freeDefaults,
  );
  assert.equal(plusUpdate.accentHex, '#FF0077');
  assert.equal(plusUpdate.profileLayout, 'showcase');
  assert.equal(plusUpdate.profileDecoration, 'aurora_frame');
});

test('HopPic Promote quote, eligibility, and regional active-ad selection obey safeguards', () => {
  const kidsVid = makeVideo({ id: 'v_kids', isForKids: true });
  assert.equal(canVideoBePromoted(kidsVid).ok, false);

  const goodVid = makeVideo({ id: 'v_good', isForKids: false });
  assert.equal(canVideoBePromoted(goodVid).ok, true);

  const quote = calculatePromotionQuote(2000, 7, 1);
  assert.equal(quote.budgetUsdCents, 2000);
  assert.ok(quote.estimatedImpressions > 1000);

  const promo: PromotionCampaignRecord = {
    id: 'promo_1',
    creatorId: 'c1',
    creatorUsername: 'creator_one',
    videoId: 'v_good',
    videoTitle: 'Sample',
    promotionTitle: 'Discover Animation',
    targetRegions: ['US', 'CA'],
    contentCategory: 'Education',
    audienceSetting: 'general_non_sensitive',
    durationDays: 7,
    budgetUsdCents: 2000,
    spentUsdCents: 200,
    estimatedImpressions: 4700,
    impressionsCount: 400,
    qualifiedViewsCount: 150,
    engagementCount: 25,
    status: 'Active',
    paymentVerified: true,
    paymentSessionId: 'chk_1',
    reviewerId: 'mod_1',
    reviewerNote: null,
    refundNote: null,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };

  assert.equal(selectActiveSponsoredPromotion([promo], 'US', false, [])?.id, 'promo_1');
  assert.equal(selectActiveSponsoredPromotion([promo], 'SG', false, ['promote_ads']), null);
});

import { cleanEnvValue, getEnvVar } from '../server/runtimeEnv';
import { resolveEmailProviderConfig } from '../server/email';
import {
  consumeOAuthState,
  createSignedOAuthStateCookie,
  getAppUrl,
  getRedirectUri,
} from '../server/oauthHelpers';

test('RuntimeEnv normalizes quotes, rejects placeholders, and resolves Google/Email aliases', () => {
  assert.equal(cleanEnvValue('  "re_test_12345"  '), 're_test_12345');
  assert.equal(cleanEnvValue('HopPic <no-reply@your-domain.com>'), '');
  assert.equal(cleanEnvValue('SET_YOUR_KEY'), '');

  const aliasedGoogleId = getEnvVar('GOOGLE_CLIENT_ID', {
    GOOGLE_OAUTH_CLIENT_ID: "'12345-abc.apps.googleusercontent.com'",
  });
  assert.equal(aliasedGoogleId, '12345-abc.apps.googleusercontent.com');

  const aliasedResend = getEnvVar('EMAIL_PROVIDER_API_KEY', {
    RESEND_API_KEY: 're_live_token_abc',
  });
  assert.equal(aliasedResend, 're_live_token_abc');
});

test('Email provider resolution discards placeholder senders and defaults Resend to onboarding@resend.dev', () => {
  const resendDefault = resolveEmailProviderConfig({
    RESEND_API_KEY: 're_abc123',
    EMAIL_FROM_ADDRESS: 'HopPic <no-reply@your-domain.com>',
  });
  assert.equal(resendDefault.configured, true);
  assert.equal(resendDefault.provider, 'resend');
  assert.equal(resendDefault.fromAddress, 'HopPic <onboarding@resend.dev>');

  const sendgridAuto = resolveEmailProviderConfig({
    EMAIL_PROVIDER_API_KEY: 'SG.mock_sendgrid_key',
    EMAIL_FROM: 'verify@hoppic.example',
  });
  assert.equal(sendgridAuto.configured, true);
  assert.equal(sendgridAuto.provider, 'sendgrid');
  assert.equal(sendgridAuto.fromAddress, 'verify@hoppic.example');
});

test('Free Gmail SMTP takes priority without a custom domain and strips spaces from 16-char App Passwords', () => {
  const gmailPrimary = resolveEmailProviderConfig({
    GMAIL_USER: 'my.hoppic.app@gmail.com',
    GMAIL_APP_PASSWORD: 'abcd efgh ijkl mnop',
    RESEND_API_KEY: 're_should_be_fallback_only',
  });
  assert.equal(gmailPrimary.configured, true);
  assert.equal(gmailPrimary.provider, 'gmail_smtp');
  assert.equal(gmailPrimary.smtpHost, 'smtp.gmail.com');
  assert.equal(gmailPrimary.smtpPort, 465);
  assert.equal(gmailPrimary.smtpUser, 'my.hoppic.app@gmail.com');
  assert.equal(gmailPrimary.smtpPass, 'abcdefghijklmnop');
  assert.equal(gmailPrimary.fromAddress, '"HopPic" <my.hoppic.app@gmail.com>');

  const tlsCustom = resolveEmailProviderConfig({
    SMTP_USER: 'sender@gmail.com',
    SMTP_PASS: '1234 5678 9012 3456',
    SMTP_PORT: '587',
    SMTP_FROM_NAME: 'HopPic Verify',
  });
  assert.equal(tlsCustom.configured, true);
  assert.equal(tlsCustom.provider, 'gmail_smtp');
  assert.equal(tlsCustom.smtpPort, 587);
  assert.equal(tlsCustom.smtpPass, '1234567890123456');
  assert.equal(tlsCustom.fromAddress, '"HopPic Verify" <sender@gmail.com>');
});

test('OAuth helpers prioritize active non-loopback request origin and validate stateless Worker state cookies', () => {
  const url = getAppUrl('https://hoppic.kaydankotze.workers.dev', {
    APP_URL: 'https://ais-dev-old.europe-west2.run.app',
  });
  assert.equal(url, 'https://hoppic.kaydankotze.workers.dev');
  assert.equal(
    getRedirectUri('/auth/callback', 'https://hoppic.kaydankotze.workers.dev'),
    'https://hoppic.kaydankotze.workers.dev/auth/callback',
  );

  const signed = createSignedOAuthStateCookie({ HOPPIC_SESSION_SECRET: 'test-secret-key-999' });
  const bad = consumeOAuthState('wrong-state', signed.cookieToken, {
    HOPPIC_SESSION_SECRET: 'test-secret-key-999',
  });
  assert.equal(bad.ok, false);

  const good = consumeOAuthState(signed.state, signed.cookieToken, {
    HOPPIC_SESSION_SECRET: 'test-secret-key-999',
  });
  assert.equal(good.ok, true);
});

import {
  EDIT_CATEGORIES,
  classifyEditCategory,
  computeEditQualityScore,
  detectSpamDuplicateCandidate,
  discoverEdits,
  resolveVideoStorageClass,
} from './platformEngines';
import {
  getCatalogCache,
  getCatalogTelemetryStats,
  invalidateCatalogCache,
  recordBandwidthTelemetry,
  setCatalogCache,
} from '../server/catalogCache';

test('Edit Discover classifies 8 Edit categories, separates direct vs external storage, and catches spam duplicates', () => {
  assert.equal(EDIT_CATEGORIES.length, 8);
  assert.equal(
    resolveVideoStorageClass({
      externalSourceUrl: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
      rightsBasis: 'authorised_embed',
    }),
    'external_index',
  );
  assert.equal(
    resolveVideoStorageClass({
      externalSourceUrl: null,
      rightsBasis: 'original_creator',
    }),
    'direct_upload',
  );

  const animeVid = makeVideo({
    id: 'ed_anime',
    title: 'Gojo AMV Twixtor Flow Edit',
    hashtags: ['#anime', '#amv', '#edit'],
    videoFilter: 'cinema_contrast',
    textOverlay: 'Sync Drop',
    savesCount: 45,
    repostsCount: 15,
    viewsCount: 300,
  });
  const classRes = classifyEditCategory(animeVid);
  assert.equal(classRes.isEdit, true);
  assert.equal(classRes.editCategory, 'Anime edits');

  const seen = new Set<string>();
  const firstDupCheck = detectSpamDuplicateCandidate(
    {
      id: 'd1',
      creatorId: 'c1',
      title: 'Gojo Flow Edit',
      durationSec: 15,
      contentHash: 'sha_same_123',
      externalSourceUrl: null,
    },
    seen,
  );
  assert.equal(firstDupCheck.isDuplicateCandidate, false);

  // Legitimate distinct edit using same theme/sound gets through
  const secondCreatorEdit = detectSpamDuplicateCandidate(
    {
      id: 'd2',
      creatorId: 'c2',
      title: 'Gojo Flow Edit',
      durationSec: 15,
      contentHash: 'sha_different_456',
      externalSourceUrl: null,
    },
    seen,
  );
  assert.equal(secondCreatorEdit.isDuplicateCandidate, false);

  // Identical file hash gets flagged as duplicate candidate
  const exactDupe = detectSpamDuplicateCandidate(
    {
      id: 'd3',
      creatorId: 'c3',
      title: 'Reupload Clip',
      durationSec: 15,
      contentHash: 'sha_same_123',
      externalSourceUrl: null,
    },
    seen,
  );
  assert.equal(exactDupe.isDuplicateCandidate, true);

  const risingEval = computeEditQualityScore(animeVid, { authorVideoCount: 1 });
  assert.equal(risingEval.eligible, true);
  assert.equal(risingEval.isRisingCreatorBoost, true);
  assert.ok(risingEval.score > 0.6);

  const restrictedEval = computeEditQualityScore({ ...animeVid, safetyClass: 'restricted' });
  assert.equal(restrictedEval.eligible, false);

  const externalMovieEdit = makeVideo({
    id: 'ed_movie',
    creatorId: 'ext_source',
    title: 'Spider-Verse Velocity Transition Edit',
    hashtags: ['#movie', '#velocity', '#edit'],
    externalPlatform: 'YouTube',
    externalSourceUrl: 'https://youtube.com/watch?v=abc123xyz00',
    rightsBasis: 'authorised_embed',
  });
  const discoveredDirect = discoverEdits([animeVid, externalMovieEdit], {
    sourceType: 'direct_upload',
    editCategory: 'Anime edits',
  });
  assert.equal(discoveredDirect.length, 1);
  assert.equal(discoveredDirect[0].id, 'ed_anime');
});

test('Bounded TTL catalogCache caches hits, invalidates cleanly, and tracks bandwidth telemetry', () => {
  invalidateCatalogCache();
  setCatalogCache('feed:test', { items: [1, 2, 3] }, 60_000);
  const hit = getCatalogCache<{ items: number[] }>('feed:test');
  assert.deepEqual(hit?.items, [1, 2, 3]);
  const miss = getCatalogCache('feed:missing');
  assert.equal(miss, null);

  recordBandwidthTelemetry(2048);
  invalidateCatalogCache('feed:');
  assert.equal(getCatalogCache('feed:test'), null);

  const telemetry = getCatalogTelemetryStats();
  assert.ok(telemetry.hits >= 1);
  assert.ok(telemetry.misses >= 1);
  assert.ok(telemetry.bandwidthServedBytes >= 2048);
});

import {
  buildHopPicShareUrl,
  isAiStudioOrigin,
  isPublicProductionOrigin,
  normalizeOriginUrl,
  resolveShareOrigin,
} from './shareUrl';
import {
  evaluatePlaybackStall,
  getVideoPreloadLevel,
  shouldManualTrimSeek,
  shouldSyncAudioDrift,
  shouldUseAudioPreload,
} from './videoPlayback';

test('shareUrl prefers live site origin or configured domain over AI Studio preview links', () => {
  assert.equal(isAiStudioOrigin('https://ais-dev-prug7ar4s5nsweug6fobd6-518905199253.europe-west2.run.app'), true);
  assert.equal(isAiStudioOrigin('https://ais-pre-xyz-123.us-central1.run.app'), true);
  assert.equal(isAiStudioOrigin('https://hoppic.kaydankotze.workers.dev'), false);
  assert.equal(isPublicProductionOrigin('https://hoppic.app'), true);
  assert.equal(isPublicProductionOrigin('https://ais-dev-abc.run.app'), false);
  assert.equal(normalizeOriginUrl('hoppic.app/watch'), 'https://hoppic.app');

  // Real live origin wins even if envAppUrl has an old AI Studio link
  assert.equal(
    resolveShareOrigin({
      currentOrigin: 'https://hoppic.kaydankotze.workers.dev',
      configuredPublicUrl: 'https://custom.hoppic.app',
      envAppUrl: 'https://ais-dev-abc.europe-west2.run.app',
    }),
    'https://hoppic.kaydankotze.workers.dev',
  );

  // Inside AI Studio preview, configured live public domain wins over AI Studio URL
  assert.equal(
    resolveShareOrigin({
      currentOrigin: 'https://ais-dev-abc.europe-west2.run.app',
      configuredPublicUrl: 'https://hoppic.kaydankotze.workers.dev',
      envAppUrl: 'https://ais-dev-abc.europe-west2.run.app',
    }),
    'https://hoppic.kaydankotze.workers.dev',
  );

  const shareLink = buildHopPicShareUrl(
    { videoId: 'vid_99' },
    {
      currentOrigin: 'https://ais-dev-abc.europe-west2.run.app',
      savedShareOrigin: 'https://myhoppic.example.com',
    },
  );
  assert.equal(shareLink, 'https://myhoppic.example.com/?video=vid_99');
});

test('videoPlayback handles preloading, trim-seek avoidance, stall recovery, and Coub audio drift sync', () => {
  assert.equal(getVideoPreloadLevel({ index: 2, activeIndex: 2, dataSaverMode: false }), 'auto');
  assert.equal(getVideoPreloadLevel({ index: 3, activeIndex: 2, dataSaverMode: false }), 'auto');
  assert.equal(getVideoPreloadLevel({ index: 4, activeIndex: 2, dataSaverMode: false }), 'metadata');
  assert.equal(getVideoPreloadLevel({ index: 2, activeIndex: 2, dataSaverMode: true }), 'auto');
  assert.equal(getVideoPreloadLevel({ index: 3, activeIndex: 2, dataSaverMode: true }), 'none');
  assert.equal(shouldUseAudioPreload({ index: 3, activeIndex: 2, dataSaverMode: false }), 'auto');

  // Do NOT manually seek on un-trimmed full-length loops (avoids mid-video freeze)
  assert.deepEqual(
    shouldManualTrimSeek({ currentTime: 9.8, mediaDuration: 9.9, trimStartSec: 0, trimEndSec: 9.9 }),
    { shouldSeek: false, targetTime: 0 },
  );
  // DO seek when user explicitly trimmed clip shorter than full media
  assert.deepEqual(
    shouldManualTrimSeek({ currentTime: 5.1, mediaDuration: 12, trimStartSec: 1.5, trimEndSec: 5.0 }),
    { shouldSeek: true, targetTime: 1.5 },
  );

  assert.equal(
    evaluatePlaybackStall({
      userPaused: false,
      ended: false,
      paused: false,
      currentTime: 4.5,
      lastObservedTime: 4.1,
      stalledForMs: 0,
      readyState: 4,
      retryCount: 0,
    }),
    'playing',
  );
  assert.equal(
    evaluatePlaybackStall({
      userPaused: false,
      ended: false,
      paused: true,
      currentTime: 4.1,
      lastObservedTime: 4.1,
      stalledForMs: 500,
      readyState: 3,
      retryCount: 0,
    }),
    'resume_play',
  );
  assert.equal(
    evaluatePlaybackStall({
      userPaused: false,
      ended: false,
      paused: false,
      currentTime: 4.1,
      lastObservedTime: 4.1,
      stalledForMs: 5200,
      readyState: 1,
      retryCount: 0,
    }),
    'reload_at_time',
  );
  assert.equal(
    evaluatePlaybackStall({
      userPaused: false,
      ended: false,
      paused: false,
      currentTime: 4.1,
      lastObservedTime: 4.1,
      stalledForMs: 11500,
      readyState: 1,
      retryCount: 2,
    }),
    'show_error',
  );

  assert.equal(
    shouldSyncAudioDrift({ videoTime: 6.2, audioTime: 6.0, audioDuration: 10 }).shouldSeek,
    false,
  );
  assert.deepEqual(
    shouldSyncAudioDrift({ videoTime: 6.2, audioTime: 1.0, audioDuration: 10 }),
    { shouldSeek: true, targetTime: 6.2 },
  );
});

import crypto from 'node:crypto';
import { getCloudinaryConfig, getCloudinaryDiagnostics, parseCloudinaryUrl } from '../server/cloudinary';
import { getSupabaseDiagnostics, getSupabaseServerConfig, normalizeSupabaseOrigin } from '../server/supabaseClient';
import { createCleanInitialDatabase } from '../server/storeCore';
import {
  fulfillStorageContributionTx,
  verifyStripeWebhookSignature,
} from '../server/billingHelpers';
import {
  EXTERNAL_STORAGE_BENCHMARKS,
  getStorageContributionPack,
  STORAGE_CONTRIBUTION_PACKS,
} from './storage';

test('Cloudinary URL & Supabase origin normalization handle real deployment variable formats', () => {
  const parsed = parseCloudinaryUrl('cloudinary://99887766:my_secret_token@hoppic_cloud');
  assert.deepEqual(parsed, {
    cloudName: 'hoppic_cloud',
    apiKey: '99887766',
    apiSecret: 'my_secret_token',
  });

  const cfgFromUrl = getCloudinaryConfig({
    CLOUDINARY_URL: '"cloudinary://12345:abc%2Fsecret@demo_cloud"',
  });
  assert.deepEqual(cfgFromUrl, {
    cloudName: 'demo_cloud',
    apiKey: '12345',
    apiSecret: 'abc/secret',
  });
  assert.equal(getCloudinaryDiagnostics({ CLOUDINARY_URL: 'cloudinary://1:s@c' }).source, 'cloudinary_url');

  assert.equal(normalizeSupabaseOrigin('https://xyzproj.supabase.co/storage/v1/'), 'https://xyzproj.supabase.co');
  const supaCfg = getSupabaseServerConfig({
    SUPABASE_URL: 'https://xyzproj.supabase.co/rest/v1',
    SUPABASE_SECRET_KEY: 'sb_secret_test_key_999',
  });
  assert.deepEqual(supaCfg, {
    url: 'https://xyzproj.supabase.co',
    serviceRoleKey: 'sb_secret_test_key_999',
  });
  const missingRoleDiag = getSupabaseDiagnostics({
    SUPABASE_URL: 'https://xyzproj.supabase.co',
    SUPABASE_ANON_KEY: 'ey_anon',
  });
  assert.equal(missingRoleDiag.configured, false);
  assert.equal(missingRoleDiag.hasAnonKey, true);
  assert.ok(missingRoleDiag.missingKeys.includes('SUPABASE_SERVICE_ROLE_KEY'));
});

test('External Storage Sponsorship pricing, Stripe webhook verification, and idempotent pool + Plus fulfillment', () => {
  assert.ok(EXTERNAL_STORAGE_BENCHMARKS.length >= 4);
  assert.ok(STORAGE_CONTRIBUTION_PACKS.length >= 4);
  const starter = getStorageContributionPack('pack_r2_100gb');
  assert.ok(starter);
  assert.equal(starter!.platformStorageGb, 100);
  assert.equal(starter!.totalUsdCents, 699);

  // Verify Stripe webhook signature validation & replay rejection
  const webhookSecret = 'whsec_test_hoppic_secret_12345';
  const rawPayload = JSON.stringify({
    id: 'evt_test_1',
    type: 'checkout.session.completed',
    data: { object: { id: 'cs_test_1', payment_status: 'paid', amount_total: 699 } },
  });
  const nowSec = 1_765_000_000;
  const sigHex = crypto
    .createHmac('sha256', webhookSecret)
    .update(`${nowSec}.${rawPayload}`)
    .digest('hex');

  assert.equal(
    verifyStripeWebhookSignature({
      rawBody: rawPayload,
      signatureHeader: `t=${nowSec},v1=${sigHex}`,
      webhookSecret,
      nowSec,
    }).ok,
    true,
  );
  assert.equal(
    verifyStripeWebhookSignature({
      rawBody: `${rawPayload} `,
      signatureHeader: `t=${nowSec},v1=${sigHex}`,
      webhookSecret,
      nowSec,
    }).ok,
    false,
  );
  assert.equal(
    verifyStripeWebhookSignature({
      rawBody: rawPayload,
      signatureHeader: `t=${nowSec - 600},v1=${sigHex}`,
      webhookSecret,
      nowSec,
    }).ok,
    false,
  );

  // Verify idempotent fulfillment expands platform pool quota, personal quota, and HopPic Plus
  const db = createCleanInitialDatabase(0);
  const initialPoolQuota = db.config.storageQuotaBytes;
  db.users.push({
    id: 'u_donor_1',
    username: 'donor',
    displayName: 'Donor Creator',
    email: 'donor@example.com',
    passwordHash: 'hash',
    authProvider: 'email',
    avatarUrl: '',
    bannerUrl: '',
    bannerText: '',
    bio: '',
    role: 'approved_creator',
    triageBadge: null,
    teams: [],
    badges: [],
    accountState: 'normal',
    ageCategory: 'adult',
    creatorStatus: 'approved',
    profileTheme: 'charcoal',
    profileFont: 'system',
    profileTextSize: 'default',
    isPlus: false,
    plusPlan: 'free',
    plusExpiresAt: null,
    isVerifiedEmail: true,
    emailVerificationCodeHash: null,
    emailVerificationExpiresAt: null,
    emailVerificationAttempts: 0,
    passwordResetCodeHash: null,
    passwordResetExpiresAt: null,
    passwordResetAttempts: 0,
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

  const tx = {
    id: 'sc_test_1',
    userId: 'u_donor_1',
    username: 'donor',
    packId: starter!.id,
    packName: starter!.name,
    providerSessionId: 'stor_chk_1',
    stripeCheckoutSessionId: 'cs_test_1',
    idempotencyKey: 'stor_idem_1',
    amountUsdCents: starter!.totalUsdCents,
    currency: 'USD' as const,
    platformStorageBytes: starter!.platformStorageBytes,
    personalBonusBytes: starter!.personalBonusBytes,
    plusDays: starter!.plusDays,
    billingMode: 'stripe' as const,
    status: 'pending_checkout' as const,
    createdAt: new Date().toISOString(),
    verifiedAt: null,
  };
  db.storageContributions.push(tx);

  const first = fulfillStorageContributionTx(db, tx);
  assert.equal(first.ok, true);
  assert.equal(first.alreadyFulfilled, false);
  assert.equal(db.config.storageQuotaBytes, initialPoolQuota + starter!.platformStorageBytes);
  assert.equal(db.users[0].isPlus, true);
  assert.ok((db.users[0].storageQuotaBytes || 0) > starter!.personalBonusBytes);

  // Replay must NOT double-credit quota
  const replay = fulfillStorageContributionTx(db, tx);
  assert.equal(replay.ok, true);
  assert.equal(replay.alreadyFulfilled, true);
  assert.equal(db.config.storageQuotaBytes, initialPoolQuota + starter!.platformStorageBytes);
});

test('17. Bunny.net no-card storage, Paystack HMAC-SHA512, and Ko-fi helpers verify cleanly', async () => {
  const {
    getBunnyConfig,
    getBunnyDiagnostics,
    normalizeBunnyPullZoneUrl,
  } = await import('../server/bunnyStorage');
  const {
    computePaystackExpectedAmount,
    normalizeKofiPageUrl,
    verifyPaystackWebhookSignature,
  } = await import('../server/billingHelpers');

  assert.equal(normalizeBunnyPullZoneUrl('hoppic-media'), 'https://hoppic-media.b-cdn.net');
  assert.equal(normalizeBunnyPullZoneUrl('https://cdn.hoppic.tv/'), 'https://cdn.hoppic.tv');

  const bunnyEnv = {
    BUNNY_STORAGE_ZONE: 'hoppic-zone',
    BUNNY_STORAGE_PASSWORD: 'bunny-zone-secret-password',
    BUNNY_PULL_ZONE: 'hoppic-edge',
  };
  const cfg = getBunnyConfig(bunnyEnv);
  assert.ok(cfg);
  assert.equal(cfg.storageZone, 'hoppic-zone');
  assert.equal(cfg.apiKey, 'bunny-zone-secret-password');
  assert.equal(cfg.pullZoneUrl, 'https://hoppic-edge.b-cdn.net');
  assert.equal(getBunnyDiagnostics(bunnyEnv).configured, true);

  const bunnyPack = getStorageContributionPack('pack_bunny_100gb');
  assert.ok(bunnyPack);
  assert.equal(bunnyPack.totalUsdCents, 499);
  assert.equal(bunnyPack.platformStorageGb, 100);

  // Paystack HMAC-SHA512 signature check
  const rawBody = JSON.stringify({ event: 'charge.success', data: { reference: 'stor_chk_1', amount: 9232 } });
  const secretKey = 'sk_test_paystack_hmac_key';
  const validSig = crypto.createHmac('sha512', secretKey).update(rawBody).digest('hex');
  assert.equal(verifyPaystackWebhookSignature({ rawBody, signatureHeader: validSig, secretKey }), true);
  assert.equal(verifyPaystackWebhookSignature({ rawBody: `${rawBody} `, signatureHeader: validSig, secretKey }), false);

  const zarAmount = computePaystackExpectedAmount(499, { PAYSTACK_CURRENCY: 'ZAR', PAYSTACK_USD_RATE: '18.5' });
  assert.equal(zarAmount.currency, 'ZAR');
  assert.equal(zarAmount.minorAmount, Math.round(499 * 18.5));

  assert.equal(normalizeKofiPageUrl('hoppiccreator'), 'https://ko-fi.com/hoppiccreator');
  assert.equal(normalizeKofiPageUrl('https://ko-fi.com/hoppic/'), 'https://ko-fi.com/hoppic');
});

test('18. Expanded Legal Policy Centre has all 15 documents and filters acknowledged updates cleanly', () => {
  const ids = LEGAL_POLICY_DOCUMENTS.map((d) => d.id);
  assert.deepEqual(ids.sort(), [
    'acceptable_use',
    'billing',
    'bot_api',
    'changelog',
    'copyright',
    'enforcement',
    'giveaways',
    'guidelines',
    'live_safety',
    'privacy',
    'retention',
    'security',
    'terms',
    'virtual_currency',
    'youth_safety',
  ]);
  for (const doc of LEGAL_POLICY_DOCUMENTS) {
    assert.ok(doc.sections.length >= 1, `${doc.id} must have sections`);
  }

  const pendingAll = getPendingPlatformUpdates(DEFAULT_PLATFORM_UPDATES, null, []);
  assert.equal(pendingAll.length, DEFAULT_PLATFORM_UPDATES.length);

  const firstVer = DEFAULT_PLATFORM_UPDATES[0].version;
  const pendingAfterVer = getPendingPlatformUpdates(DEFAULT_PLATFORM_UPDATES, firstVer, []);
  assert.equal(pendingAfterVer.length, 0);

  const pendingAfterDismiss = getPendingPlatformUpdates(
    DEFAULT_PLATFORM_UPDATES,
    null,
    DEFAULT_PLATFORM_UPDATES.map((u) => u.id),
  );
  assert.equal(pendingAfterDismiss.length, 0);
});





