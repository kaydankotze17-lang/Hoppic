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
  detectCountryFromRequestHeaders,
  evaluateRegionRestrictions,
  evaluateSearchQuerySafety,
  getSupportResourcesForCountry,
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


