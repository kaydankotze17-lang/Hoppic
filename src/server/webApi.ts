/**
 * @file src/server/webApi.ts
 * @description Unified, runtime-agnostic Web Standard API & OAuth router for HopPic.
 * Executes identically inside Cloudflare Workers (`src/worker.ts`) and Node.js (`server.ts`).
 */

import crypto from 'node:crypto';
import { shouldCountVideoView } from '../shared/companions';
import {
  applyUniqueVideoWatchReward,
  COINS_PER_WATCH_REWARD,
  getAllStoreItems,
  getStoreCatalogSize,
  getStoreItemById,
  HYPE_CODE_TIERS,
  isFounderPrivilegeUser,
  MAX_FOUNDER_GRANT_AMOUNT,
  queryStoreCatalog,
  REFERRAL_FRIEND_BONUS_COINS,
  REFERRAL_INVITER_REWARD_COINS,
  VIDEOS_PER_COIN_REWARD,
  type StoreCategory,
  type StoreRarity,
} from '../shared/storeCatalog';
import {
  calculateCommunityPerkLevel,
  hasCommunityPerk,
  isAnimatedMediaUrl,
} from '../shared/communityPerks';
import {
  ALL_VALID_ROLE_PERMISSIONS,
  evaluateMemberPermission,
} from '../shared/communityCommands';
import { extractMentions } from '../shared/markdown';
import { filterActiveLiveAnnouncement } from '../shared/liveAnnouncement';
import {
  buildOrganicCommentPrompt,
  canRunEngagementTickNow,
  canVideoReceiveAutoComment,
  computeAllowedAutoLikesForAge,
  DEFAULT_ENGAGEMENT_BOT_CONFIG,
  generateEngagementAccountSeeds,
  validateEngagementCommentText,
  type EngagementBotConfig,
} from '../shared/engagementBots';
import { BUYABLE_APP_THEMES, getBuyableAppThemeById } from '../shared/appThemes';
import {
  adoptOrUpdatePet,
  awardDailyPetChatBonus,
  buildPetSummary,
  performDailyPetCare,
} from './petService';
import { extractVerificationToken } from './seoHelpers';
import {
  calculateGroupLevel,
  canAccessGroupAgeCategory,
  canManageFounderPromos,
  canPerformModerationEnforcement,
  canReviewAppealDecision,
  canRoleSetReportStatus,
  canTeamEnforceModeration,
  canTeamManageEngineering,
  canTeamPushViralVideo,
  canTeamReviewAgeVerification,
  canTeamReviewCreatorApplications,
  canTeamTriageReports,
  canTriageQueueItem,
  evaluateOneTimeCodeStatus,
  hasStaffConsoleAccess,
  REPORT_STATUS_WORKFLOW,
  scanForSecrets,
  TEAM_CATALOG,
  validateCommentAttachmentMime,
  validateTeamApplicationAnswers,
  validateUploadSignature,
} from '../shared/security';
import {
  classifyUploadFailureReason,
  computeAccountStorageInsights,
  DEFAULT_ACCOUNT_QUOTA_BYTES,
  EXTERNAL_STORAGE_BENCHMARKS,
  findDuplicateAssetsForOwner,
  getStorageContributionPack,
  isAssetStillReferenced,
  STORAGE_CONTRIBUTION_PACKS,
} from '../shared/storage';
import {
  canDownloadHopPicVideo,
  computeViralScore,
  CURATED_SOUNDS,
  filterAndRankFeedVideos,
  formatDownloadWatermarkLabel,
  injectOneTimeViralVideos,
  parseExternalSocialVideo,
  sanitizeExternalHttpUrl,
  slugifySoundTitle,
  VIDEO_FILTERS,
} from '../shared/videoRules';
import {
  COUNTRY_NAMES_MAP,
  CURRENT_PLATFORM_UPDATE_VERSION,
  CURRENT_POLICY_VERSION,
  DEFAULT_PLATFORM_UPDATES,
  EDIT_CATEGORIES,
  HOPPIC_PLUS_COMPARISON,
  PLUS_PLAN_PRICING,
  REGION_FEATURE_LABELS,
  STAFF_APPLICATION_QUESTIONS,
  calculatePromotionQuote,
  canVideoBePromoted,
  classifyEditCategory,
  computeEditQualityScore,
  createDefaultAppearanceSettings,
  createDefaultRecommendationState,
  detectCountryFromRequestHeaders,
  detectSpamDuplicateCandidate,
  discoverEdits,
  evaluateRegionRestrictions,
  evaluateSearchQuerySafety,
  extractDiscoveryTopics,
  getPendingPlatformUpdates,
  getSupportResourcesForCountry,
  rankPersonalizedFeed,
  resolveVideoStorageClass,
  sanitizeAppearanceForTier,
  scoreVideoForDiscovery,
  selectActiveSponsoredPromotion,
  validateStaffApplicationPayload,
} from '../shared/platformEngines';
import type {
  AdReportRecord,
  AgeCategory,
  AgeVerificationSubmission,
  AppDistributionInfo,
  AppInstallerEntry,
  BadgeCategory,
  CleanupJobRecord,
  CollaborationInviteRecord,
  CommunityBotRecord,
  CommunityGiveawayRecord,
  ContentReactionType,
  CreatorAnalyticsSummary,
  CreatorKudosType,
  CreatorPromptQuestion,
  DeletionJobRecord,
  DirectMessageRecord,
  DirectThreadRecord,
  DiscoveryTopic,
  EditCategory,
  EnforcementActionType,
  EnforcementDecisionRecord,
  ExternalScrapeStatus,
  GifItem,
  HopChallengeEntry,
  HopChallengeRecord,
  HopCollectionRecord,
  HopMomentRecord,
  IndexerRunRecord,
  InteractivePollRecord,
  LegalPolicyDocumentId,
  LiveCommentRecord,
  LiveStreamRecord,
  MediaAssetRecord,
  MutualFriendRecord,
  PlatformAnalyticsPayload,
  PlatformBadgeRecord,
  PlatformRole,
  PlatformUpdateAnnouncement,
  PlusPlanId,
  PromotionCampaignRecord,
  PromotionStatus,
  PromotionTransactionRecord,
  PulsePostRecord,
  PulseReplyRecord,
  ReactionTargetType,
  RegionCorrectionReport,
  RegionFeatureKey,
  RegionPolicyRecord,
  ReportCategory,
  ReportStatus,
  RightsBasis,
  SearchRestrictionReport,
  SearchSafetyCategory,
  SharedDraftProject,
  SoundSummary,
  StaffApplicationRecord,
  StaffApplicationStatus,
  StaffDashboardStats,
  StaffPositionOption,
  StorageContributionRecord,
  StorageProviderId,
  StorageProvidersDiagnostics,
  SystemHealthPayload,
  TeamApplicationRecord,
  TeamId,
  UserActivityItem,
  UserActivityKind,
  UserRecommendationProfile,
  UserStatusStory,
  VideoProcessingJobRecord,
  VideoRecord,
  VideoStorageClass,
  CommunityRoomMessageRecord,
} from '../shared/types';
import {
  createDefaultNotificationPreferences,
  validateTimeZone,
} from '../shared/engagement';
import { EXTERNAL_SOURCE_ACCOUNT } from '../shared/feedScrollRules';
import { isConstructiveCommentBody } from '../shared/hopxp';
import {
  computeMutualFriendIds,
  findDirectThreadBetween,
  isUserRecentlyOnline,
} from '../shared/messaging';
import {
  checkRateLimit,
  extractBearerToken,
  generateTotpSecret,
  hashPassword,
  parseCookieHeader,
  serializeCookie,
  SESSION_COOKIE_NAME,
  signSessionId,
  verifyPassword,
  verifySignedSessionCookie,
  verifyTotpCode,
} from './auth';
import {
  getCatalogCache,
  getCatalogTelemetryStats,
  invalidateCatalogCache,
  recordBandwidthTelemetry,
  setCatalogCache,
} from './catalogCache';
import {
  getEmailProviderSummary,
  isEmailProviderConfigured,
  sendTransactionalCodeEmail,
} from './email';
import { inspectExternalVideoSource } from './externalMedia';
import {
  consumeOAuthState,
  createSignedOAuthStateCookie,
  getRedirectUri,
  isAllowedRequestOrigin,
  isHttpsRuntime,
  OAUTH_STATE_COOKIE_NAME,
  peekOAuthStateClient,
  renderOAuthCallbackHtml,
} from './oauthHelpers';
import {
  destroyCloudinaryAsset,
  getCloudinaryDiagnostics,
  isCloudinaryConfigured,
  toOptimizedCloudinaryUrl,
  uploadToCloudinary,
} from './cloudinary';
import {
  deleteFromSupabaseStorage,
  getSupabaseDiagnostics,
  isSupabaseConfigured,
  uploadToSupabaseStorage,
} from './supabaseClient';
import {
  getBunnyDiagnostics,
  isBunnyConfigured,
  uploadToBunnyStorage,
} from './bunnyStorage';
import {
  captureOrVerifyPayPalOrder,
  computeStorageContributionHmac,
  createPayPalOrder,
  createStripeCheckoutSession,
  fulfillStorageContributionTx,
  initializePaystackCheckout,
  isAnyProductionBillingSecretConfigured,
  isKofiConfigured,
  isPayPalConfigured,
  isPaystackConfigured,
  isStripeConfigured,
  isStripeWebhookConfigured,
  normalizeKofiPageUrl,
  retrieveStripeCheckoutSession,
  timingSafeHexEquals,
  timingSafeStringEquals,
  verifyPaystackTransaction,
  verifyPaystackWebhookSignature,
  verifyStripeWebhookSignature,
} from './billingHelpers';
import { getEnvVar, type RuntimeEnv } from './runtimeEnv';
import { isAiStudioOrigin, normalizeOriginUrl, resolveShareOrigin } from '../shared/shareUrl';
import {
  addAuditLog,
  getFounderConfiguredEmail,
  toPrivateAccount,
  toPublicUser,
  type StoredDatabase,
  type StoredUser,
} from './storeCore';
import {
  awardHopXp,
  buildHopXpProfileSummary,
  syncUserAchievements,
} from './hopxpService';
import {
  applyStreakFreezeForYesterday,
  buildChallengeDetail,
  buildCommunityLeaderboards,
  buildHopRadarDiscovery,
  buildHopStreakSummary,
  buildKudosSummaryForVideo,
  buildRoomEventPayload,
  buildTrendingNowFeed,
  buildUserQuestsSummary,
  buildYearlyWrappedForUser,
  claimUserQuestReward,
  computeChallengeStatus,
  enrichVideoForViewer,
  equipEvolutionCosmetic,
  evaluateAndSyncHopEvolution,
  isBlockedBetween,
  listChallengesForViewer,
  listVisibleMoments,
  notifyEventReminder,
  postCommunityRoomMessage,
  purgeExpiredMoments,
  pushActivityEntry,
  recordDailyStreakActivity,
  recordQuestCounter,
  recordStaffChallengeAudit,
  recordWrappedWatchEvent,
  resolveCollectionForViewer,
  setContentReaction,
  toggleCreatorKudos,
  voteInteractivePoll,
} from './engagementService';
import {
  clearLiveRoom,
  encodeSseEvent,
  getVoiceRoomParticipants,
  joinVoiceRoom,
  leaveVoiceRoom,
  publishRealtimeToAll,
  publishRealtimeToUsers,
  pushLiveSignal,
  readLiveSignalsForRecipient,
  removeLiveViewer,
  setLiveLatestFrame,
  subscribeUserRealtime,
  touchLiveViewer,
  unsubscribeUserRealtime,
  updateVoiceRoomParticipant,
} from './realtimeHub';

function resolveServerPublicAppUrl(
  requestOrigin: string,
  env: RuntimeEnv,
  dbPublicAppUrl?: string | null,
): string {
  return resolveShareOrigin({
    currentOrigin: requestOrigin,
    configuredPublicUrl: dbPublicAppUrl || getEnvVar('HOPPIC_PUBLIC_URL', env),
    envAppUrl: getEnvVar('APP_URL', env),
  });
}

const OTP_TTL_MS = 15 * 60 * 1000;

export interface WebApiPlatformAdapter {
  runtime: 'node' | 'worker';
  env: RuntimeEnv;
  loadDb: () => Promise<StoredDatabase>;
  saveDb: (db: StoredDatabase) => Promise<void>;
  saveLocalUpload?: (fileName: string, bytes: Uint8Array) => Promise<string>;
  deleteLocalUpload?: (assetUrl: string) => Promise<{ ok: boolean; error?: string }>;
  readLocalUpload?: (safeFileName: string) => Promise<{ bytes: Uint8Array; size: number } | null>;
  getAndroidPackageSizeBytes?: () => number | null;
  getIosPackageSizeBytes?: () => number | null;
  getScrapeStatus: (db: StoredDatabase) => Promise<ExternalScrapeStatus>;
  runScrapeBatch: (db: StoredDatabase, maxNewVideos?: number) => Promise<ExternalScrapeStatus>;
}

interface ReqCtx {
  request: Request;
  url: URL;
  params: Record<string, string>;
  adapter: WebApiPlatformAdapter;
  db: StoredDatabase;
  currentUser?: StoredUser;
  currentSessionId?: string;
  setCookies: string[];
  clientIp: string;
  userAgent: string;
  isHttps: boolean;
  requestOrigin: string;
  rawBodyText: () => Promise<string>;
  bodyJson: () => Promise<Record<string, unknown>>;
}

type RouteHandler = (ctx: ReqCtx) => Promise<Response> | Response;

interface RouteDef {
  method: string;
  segments: string[];
  handler: RouteHandler;
}

function sha256Hex(value: string | Uint8Array): string {
  return crypto.createHash('sha256').update(value).digest('hex');
}

function recordUserActivity(
  db: StoredDatabase,
  userId: string,
  kind: UserActivityKind,
  title: string,
  detail: string,
  targetId: string | null = null,
): void {
  if (!Array.isArray(db.activities)) db.activities = [];
  const item: UserActivityItem = {
    id: `act_${crypto.randomBytes(6).toString('hex')}`,
    userId,
    kind,
    title: title.slice(0, 100),
    detail: detail.slice(0, 220),
    targetId,
    read: false,
    createdAt: new Date().toISOString(),
  };
  db.activities.unshift(item);
  if (db.activities.length > 1500) {
    db.activities.length = 1500;
  }
}

function getEligibleFeedVideos(db: StoredDatabase, viewer?: StoredUser): VideoRecord[] {
  const blockedAndMuted = new Set([
    ...(viewer?.blockedUserIds || []),
    ...(viewer?.mutedUserIds || []),
  ]);
  const hiddenCreatorIds = new Set<string>();
  for (const u of db.users) {
    if (isUserHiddenPublicly(u)) hiddenCreatorIds.add(u.id);
  }
  const viewerId = viewer?.id;
  const hasViewer = Boolean(viewer);
  return db.videos.filter((v) => {
    if (v.processingStatus !== 'ready') return false;
    if (v.isArchived) return false;
    if (hiddenCreatorIds.has(v.creatorId)) return false;
    if (blockedAndMuted.has(v.creatorId)) return false;
    if (v.visibility === 'draft' || v.visibility === 'unlisted') {
      return viewerId === v.creatorId;
    }
    if (v.visibility === 'creator_beta') {
      return hasViewer;
    }
    return true;
  });
}

let cachedInterleavedRef: {
  len: number;
  firstId: string;
  lastId: string;
  items: VideoRecord[];
} | null = null;

function buildBalancedFeedOrder(pool: VideoRecord[]): VideoRecord[] {
  if (pool.length <= 1500) return pool;
  const firstId = pool[0]?.id || '';
  const lastId = pool[pool.length - 1]?.id || '';
  if (
    cachedInterleavedRef &&
    cachedInterleavedRef.len === pool.length &&
    cachedInterleavedRef.firstId === firstId &&
    cachedInterleavedRef.lastId === lastId
  ) {
    return cachedInterleavedRef.items;
  }

  const nativeVideos: VideoRecord[] = [];
  const buckets: VideoRecord[][] = [[], [], [], []]; // meme, anime, edu, random
  const coubBuckets: VideoRecord[][] = [[], [], [], []];
  for (let i = 0; i < pool.length; i += 1) {
    const v = pool[i];
    if (v.creatorId !== EXTERNAL_SOURCE_ACCOUNT.id) {
      nativeVideos.push(v);
      continue;
    }
    const primary = v.hashtags?.[0];
    const bIdx = primary === 'meme' ? 0 : primary === 'animeedit' ? 1 : primary === 'educational' ? 2 : 3;
    if (v.playbackMode === 'native_video') {
      coubBuckets[bIdx].push(v);
    } else {
      buckets[bIdx].push(v);
    }
  }

  // Round-robin interleave newest-first across all 4 categories, alternating
  // instant native MP4 loops (Coub) with YouTube/Dailymotion/Vimeo clips!
  const out: VideoRecord[] = [...nativeVideos];
  const extCursors = buckets.map((b) => b.length - 1);
  const coubCursors = coubBuckets.map((b) => b.length - 1);
  let remaining =
    buckets.reduce((sum, b) => sum + b.length, 0) +
    coubBuckets.reduce((sum, b) => sum + b.length, 0);
  let preferNative = true;
  while (remaining > 0) {
    let progressed = false;
    for (let b = 0; b < 4; b += 1) {
      const primary = preferNative ? coubBuckets[b] : buckets[b];
      const primaryCursors = preferNative ? coubCursors : extCursors;
      const fallback = preferNative ? buckets[b] : coubBuckets[b];
      const fallbackCursors = preferNative ? extCursors : coubCursors;
      if (primaryCursors[b] >= 0) {
        out.push(primary[primaryCursors[b]]);
        primaryCursors[b] -= 1;
        remaining -= 1;
        progressed = true;
      } else if (fallbackCursors[b] >= 0) {
        out.push(fallback[fallbackCursors[b]]);
        fallbackCursors[b] -= 1;
        remaining -= 1;
        progressed = true;
      }
      preferNative = !preferNative;
    }
    preferNative = !preferNative;
    if (!progressed) break;
  }

  cachedInterleavedRef = { len: pool.length, firstId, lastId, items: out };
  return out;
}

function buildSoundSummaries(db: StoredDatabase, videos: VideoRecord[]): SoundSummary[] {
  const map = new Map<
    string,
    {
      slug: string;
      title: string;
      artistLabel: string;
      audioUrl: string;
      usesCount: number;
      totalViews: number;
      samplePosterUrl: string;
    }
  >();

  for (const preset of CURATED_SOUNDS) {
    map.set(preset.slug, {
      slug: preset.slug,
      title: preset.title,
      artistLabel: preset.artistLabel,
      audioUrl: preset.audioUrl,
      usesCount: 0,
      totalViews: 0,
      samplePosterUrl: '',
    });
  }

  for (const v of videos) {
    const title = (v.soundTitle || 'Original Audio').trim();
    const slug = slugifySoundTitle(title);
    const cur = map.get(slug);
    const candidateAudio = v.externalAudioUrl || '';
    const candidatePoster = v.posterUrl || '';
    if (cur) {
      cur.usesCount += 1;
      cur.totalViews += v.viewsCount || 0;
      if (!cur.audioUrl && candidateAudio) cur.audioUrl = candidateAudio;
      if (!cur.samplePosterUrl && candidatePoster) cur.samplePosterUrl = candidatePoster;
    } else {
      map.set(slug, {
        slug,
        title,
        artistLabel: v.creatorDisplayName || v.creatorUsername || 'HopPic Audio',
        audioUrl: candidateAudio,
        usesCount: 1,
        totalViews: v.viewsCount || 0,
        samplePosterUrl: candidatePoster,
      });
    }
  }

  return Array.from(map.values())
    .map((entry) => ({
      ...entry,
      isTrending: entry.usesCount >= 2 || entry.totalViews >= 50 || CURATED_SOUNDS.some((c) => c.slug === entry.slug),
    }))
    .sort((a, b) => b.usesCount * 100 + b.totalViews - (a.usesCount * 100 + a.totalViews));
}

function buildStorageProvidersDiagnostics(
  env?: RuntimeEnv,
  localPoolAvailable = false,
): StorageProvidersDiagnostics {
  const bunny = getBunnyDiagnostics(env);
  const cloudinary = getCloudinaryDiagnostics(env);
  const supabase = getSupabaseDiagnostics(env);
  const activeProvider: StorageProvidersDiagnostics['activeProvider'] = bunny.configured
    ? 'bunny_cdn'
    : cloudinary.configured
    ? 'cloudinary'
    : supabase.configured
    ? 'supabase_storage'
    : localPoolAvailable
    ? 'local_beta'
    : 'unconfigured';
  return {
    activeProvider,
    localPoolAvailable,
    bunny,
    cloudinary,
    supabase,
  };
}

function formatMissingStorageSecretsHint(env?: RuntimeEnv): string {
  const diag = buildStorageProvidersDiagnostics(env, false);
  const parts: string[] = [];
  if (!diag.bunny.configured) {
    parts.push(`Bunny.net (no card) missing: ${diag.bunny.missingKeys.join(', ')}`);
  }
  if (!diag.cloudinary.configured) {
    parts.push(`Cloudinary missing: ${diag.cloudinary.missingKeys.join(', ')} (or CLOUDINARY_URL)`);
  }
  if (!diag.supabase.configured) {
    parts.push(
      diag.supabase.hasUrl && diag.supabase.hasAnonKey && !diag.supabase.hasServiceRoleKey
        ? 'Supabase URL & anon key found, but SUPABASE_SERVICE_ROLE_KEY is missing'
        : `Supabase missing: ${diag.supabase.missingKeys.join(', ')}`,
    );
  }
  return parts.join(' · ');
}

async function storeUploadedMediaBytes(options: {
  bytes: Uint8Array;
  mimeType: string;
  fileName: string;
  folder: string;
  supabaseObjectPath: string;
  resourceType: 'image' | 'video';
  preserveAnimation?: boolean;
  ctx: ReqCtx;
}): Promise<{ ok: true; url: string; provider: StorageProviderId } | { ok: false; status: number; error: string }> {
  const { bytes, mimeType, fileName, folder, supabaseObjectPath, resourceType, preserveAnimation, ctx } = options;
  const providerErrors: string[] = [];

  if (isBunnyConfigured(ctx.adapter.env)) {
    const bunnyRes = await uploadToBunnyStorage(
      { objectPath: supabaseObjectPath, bytes, contentType: mimeType },
      ctx.adapter.env,
    );
    if (bunnyRes.ok) {
      return { ok: true, url: bunnyRes.publicUrl, provider: 'bunny' };
    }
    providerErrors.push(`Bunny.net: ${bunnyRes.error}`);
  }
  if (isCloudinaryConfigured(ctx.adapter.env)) {
    const cloudRes = await uploadToCloudinary(
      { bytes, mimeType, fileName, folder, resourceType },
      ctx.adapter.env,
    );
    if (cloudRes.ok) {
      const finalUrl = preserveAnimation
        ? cloudRes.secureUrl
        : toOptimizedCloudinaryUrl(cloudRes.secureUrl, resourceType);
      return { ok: true, url: finalUrl, provider: 'cloudinary' };
    }
    providerErrors.push(`Cloudinary: ${cloudRes.error}`);
  }
  if (isSupabaseConfigured(ctx.adapter.env)) {
    const supaRes = await uploadToSupabaseStorage(
      { objectPath: supabaseObjectPath, bytes, contentType: mimeType },
      ctx.adapter.env,
    );
    if (supaRes.ok) {
      return { ok: true, url: supaRes.publicUrl, provider: 'supabase' };
    }
    providerErrors.push(`Supabase: ${supaRes.error}`);
  }
  if (ctx.adapter.saveLocalUpload) {
    const url = await ctx.adapter.saveLocalUpload(fileName, bytes);
    return { ok: true, url, provider: 'local_beta' };
  }
  if (bytes.byteLength <= 2_500_000) {
    const base64 = Buffer.from(bytes).toString('base64');
    return { ok: true, url: `data:${mimeType};base64,${base64}`, provider: 'local_beta' };
  }
  const detail =
    providerErrors.length > 0
      ? providerErrors.join(' | ')
      : `Media storage is not configured on this runtime. ${formatMissingStorageSecretsHint(ctx.adapter.env)}`;
  return {
    ok: false,
    status: providerErrors.length > 0 ? 502 : 503,
    error: detail,
  };
}

function jsonResponse(
  data: unknown,
  status = 200,
  setCookies: string[] = [],
  extraHeaders?: Record<string, string>,
): Response {
  const headers = new Headers({
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    ...(extraHeaders || {}),
  });
  for (const cookie of setCookies) {
    headers.append('Set-Cookie', cookie);
  }
  return new Response(JSON.stringify(data), { status, headers });
}

function htmlResponse(html: string, status = 200, setCookies: string[] = []): Response {
  const headers = new Headers({
    'Content-Type': 'text/html; charset=utf-8',
    'Cache-Control': 'no-store',
  });
  for (const cookie of setCookies) {
    headers.append('Set-Cookie', cookie);
  }
  return new Response(html, { status, headers });
}

function redirectResponse(location: string, status = 302, setCookies: string[] = []): Response {
  const headers = new Headers({
    Location: location,
    'Cache-Control': 'no-store',
  });
  for (const cookie of setCookies) {
    headers.append('Set-Cookie', cookie);
  }
  return new Response(null, { status, headers });
}

const PERSISTENT_SESSION_MAX_AGE_SECONDS = 365 * 24 * 60 * 60; // 365 days until explicit logout

function buildSessionSetCookie(sessionId: string, ctx: ReqCtx): string {
  return serializeCookie(SESSION_COOKIE_NAME, signSessionId(sessionId, ctx.adapter.env), {
    httpOnly: true,
    secure: ctx.isHttps,
    sameSite: ctx.isHttps ? 'none' : 'lax',
    path: '/',
    maxAgeSeconds: PERSISTENT_SESSION_MAX_AGE_SECONDS,
  });
}

function getMaxDirectUploadBytes(env?: RuntimeEnv): number {
  if (isCloudinaryConfigured(env)) return 50 * 1024 * 1024;
  if (isSupabaseConfigured(env)) return 45 * 1024 * 1024;
  return 25 * 1024 * 1024;
}

function buildClearSessionCookie(ctx: ReqCtx): string {
  return serializeCookie(SESSION_COOKIE_NAME, '', {
    httpOnly: true,
    secure: ctx.isHttps,
    sameSite: ctx.isHttps ? 'none' : 'lax',
    path: '/',
    maxAgeSeconds: 0,
  });
}

function createUniqueUsername(db: StoredDatabase, email: string, displayName: string): string {
  const baseRaw = (displayName || email.split('@')[0] || 'hoppic_user')
    .toLowerCase()
    .replace(/[^a-z0-9_]/g, '_')
    .replace(/_+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 18);
  const base = baseRaw.length >= 3 ? baseRaw : `user_${crypto.randomBytes(2).toString('hex')}`;
  if (!db.users.some((u) => u.username.toLowerCase() === base)) {
    return base;
  }
  for (let i = 0; i < 10; i += 1) {
    const candidate = `${base.slice(0, 18)}_${crypto.randomBytes(2).toString('hex')}`;
    if (!db.users.some((u) => u.username.toLowerCase() === candidate)) {
      return candidate;
    }
  }
  return `user_${crypto.randomBytes(4).toString('hex')}`;
}

function isUserHiddenPublicly(user: StoredUser | undefined): boolean {
  if (!user) return true;
  if (user.deactivatedAt || user.deletionScheduledAt || user.accountState === 'suspended') {
    return true;
  }
  return false;
}

function maybeBootstrapFounder(db: StoredDatabase, user: StoredUser, env: RuntimeEnv): boolean {
  const founderEmail = getFounderConfiguredEmail(env);
  if (
    !db.founderBootstrapped &&
    founderEmail &&
    user.isVerifiedEmail &&
    user.email.toLowerCase() === founderEmail
  ) {
    user.role = 'founder';
    user.creatorStatus = 'approved';
    if (!user.badges.some((b) => b.id === 'badge_founder_official')) {
      user.badges.push({
        id: 'badge_founder_official',
        label: 'Founder',
        category: 'staff',
        description: 'Verified platform Founder assigned server-side.',
        awardedAt: new Date().toISOString(),
      });
    }
    db.founderBootstrapped = true;
    addAuditLog(
      db,
      user.id,
      user.username,
      'FOUNDER_BOOTSTRAPPED',
      'user',
      user.id,
      'Server-side founder bootstrap completed after verified authentication.',
    );
    return true;
  }
  return false;
}

function enrichVideo(db: StoredDatabase, video: VideoRecord, viewer?: StoredUser): VideoRecord {
  const creator = db.users.find((u) => u.id === video.creatorId);
  const base: VideoRecord = {
    ...video,
    creatorDisplayName: creator?.displayName || video.creatorDisplayName || video.creatorUsername,
    creatorUsername: creator?.username || video.creatorUsername,
    creatorAvatarUrl: creator ? creator.avatarUrl || '' : video.creatorAvatarUrl || '',
    downloadsCount: typeof video.downloadsCount === 'number' ? video.downloadsCount : 0,
    watermarkIncludeCreator: video.watermarkIncludeCreator !== false,
    externalSourceUrl: video.externalSourceUrl || null,
    externalPlatform: video.externalPlatform || null,
    externalEmbedUrl: video.externalEmbedUrl || null,
    externalAudioUrl: video.externalAudioUrl || null,
    playbackMode:
      video.playbackMode ||
      (video.videoUrl ? 'native_video' : video.externalEmbedUrl ? 'upgraded_embed' : 'poster_link'),
    likesCount: db.videoLikes.filter((l) => l.videoId === video.id).length,
    commentsCount: db.comments.filter((c) => c.videoId === video.id).length,
    repostsCount: db.videoReposts.filter((r) => r.videoId === video.id).length,
    savesCount: db.videoSaves.filter((s) => s.videoId === video.id).length,
    viewerHasLiked: viewer ? db.videoLikes.some((l) => l.videoId === video.id && l.userId === viewer.id) : false,
    viewerHasSaved: viewer ? db.videoSaves.some((s) => s.videoId === video.id && s.userId === viewer.id) : false,
    viewerHasReposted: viewer ? db.videoReposts.some((r) => r.videoId === video.id && r.userId === viewer.id) : false,
    viewerFollowsCreator: viewer
      ? db.follows.some((f) => f.followerId === viewer.id && f.followingId === video.creatorId)
      : false,
  };
  return enrichVideoForViewer(db, base, viewer?.id || null);
}

async function executeCleanupJob(
  db: StoredDatabase,
  job: CleanupJobRecord,
  adapter: WebApiPlatformAdapter,
): Promise<CleanupJobRecord> {
  job.attempts += 1;
  job.updatedAt = new Date().toISOString();

  const referenced = isAssetStillReferenced({
    url: job.url,
    activeVideos: db.videos,
    activeUsers: db.users,
    activeGroups: db.groups,
  });
  if (referenced) {
    job.status = 'failed';
    job.verifiedDeleted = false;
    job.lastError = 'Blocked deletion: asset is still referenced by an active profile, video, or group.';
    return job;
  }

  try {
    if (job.provider === 'local_beta' && job.url.startsWith('/uploads/') && adapter.deleteLocalUpload) {
      const res = await adapter.deleteLocalUpload(job.url);
      if (!res.ok) {
        job.status = 'failed';
        job.verifiedDeleted = false;
        job.lastError = res.error || 'Local cleanup verification failed.';
        return job;
      }
    } else if (job.provider === 'cloudinary') {
      const res = await destroyCloudinaryAsset(
        { assetUrl: job.url, resourceType: job.url.includes('/video/') ? 'video' : 'image' },
        adapter.env,
      );
      if (!res.ok) {
        job.status = 'failed';
        job.verifiedDeleted = false;
        job.lastError = res.error || 'Cloudinary deletion failed.';
        return job;
      }
    } else if (job.provider === 'supabase') {
      const res = await deleteFromSupabaseStorage({ assetUrl: job.url }, adapter.env);
      if (!res.ok) {
        job.status = 'failed';
        job.verifiedDeleted = false;
        job.lastError = res.error || 'Supabase deletion failed.';
        return job;
      }
    }

    const asset = db.mediaAssets.find((a) => a.id === job.assetId);
    if (asset) {
      asset.status = 'deleted';
    }
    job.status = 'completed';
    job.verifiedDeleted = true;
    job.lastError = null;
  } catch (err) {
    job.status = 'failed';
    job.verifiedDeleted = false;
    job.lastError = err instanceof Error ? err.message : 'Cleanup execution failed.';
  }
  return job;
}

async function queueAssetReplacementCleanup(
  db: StoredDatabase,
  ownerId: string,
  oldUrl: string,
  kind: MediaAssetRecord['kind'],
  reason: CleanupJobRecord['reason'],
  adapter: WebApiPlatformAdapter,
): Promise<CleanupJobRecord | null> {
  if (!oldUrl) return null;
  const existingAsset = db.mediaAssets.find((a) => a.url === oldUrl && a.status === 'active');
  const assetId = existingAsset?.id || `ast_${crypto.randomBytes(6).toString('hex')}`;
  const inferredProvider: StorageProviderId =
    existingAsset?.provider ||
    (oldUrl.startsWith('/uploads/')
      ? 'local_beta'
      : oldUrl.includes('res.cloudinary.com')
      ? 'cloudinary'
      : oldUrl.includes('/storage/v1/object/public/')
      ? 'supabase'
      : 'external_url');

  if (existingAsset) {
    existingAsset.status = 'replaced_pending_cleanup';
  } else {
    db.mediaAssets.push({
      id: assetId,
      ownerId,
      category: kind === 'video' ? 'videos' : 'images',
      kind,
      url: oldUrl,
      provider: inferredProvider,
      mimeType: kind === 'video' ? 'video/mp4' : 'image/jpeg',
      sizeBytes: 0,
      sha256: sha256Hex(oldUrl),
      referenceKey: `${kind}:${ownerId}`,
      status: 'replaced_pending_cleanup',
      createdAt: new Date().toISOString(),
    });
  }

  const now = new Date().toISOString();
  const job: CleanupJobRecord = {
    id: `cln_${crypto.randomBytes(6).toString('hex')}`,
    assetId,
    url: oldUrl,
    provider: inferredProvider,
    reason,
    status: 'pending',
    attempts: 0,
    lastError: null,
    verifiedDeleted: false,
    createdAt: now,
    updatedAt: now,
  };
  db.cleanupJobs.unshift(job);
  return executeCleanupJob(db, job, adapter);
}

function requireAuthCheck(ctx: ReqCtx): Response | null {
  if (!ctx.currentUser) {
    return jsonResponse({ error: 'Please sign in to perform this action.' }, 401, ctx.setCookies);
  }
  if (ctx.currentUser.accountState === 'suspended') {
    return jsonResponse({ error: 'Account is currently suspended. Contact Trust & Safety.' }, 403, ctx.setCookies);
  }
  return null;
}

function requireApprovedCreatorCheck(ctx: ReqCtx): Response | null {
  const authErr = requireAuthCheck(ctx);
  if (authErr) return authErr;
  const user = ctx.currentUser!;
  if (user.accountState === 'limited') {
    return jsonResponse(
      { error: `Account action limited: ${user.restrictionReason || 'Policy review in progress.'}` },
      403,
      ctx.setCookies,
    );
  }
  const allowed =
    user.creatorStatus === 'approved' ||
    user.role === 'approved_creator' ||
    user.role === 'moderator' ||
    user.role === 'administrator' ||
    user.role === 'executive' ||
    user.role === 'founder';
  if (!allowed) {
    return jsonResponse(
      { error: 'Creator-only beta access required. Apply in the Upload tab and await approval.' },
      403,
      ctx.setCookies,
    );
  }
  return null;
}

const ROUTES: RouteDef[] = [];

function register(method: string, pathPattern: string, handler: RouteHandler): void {
  const clean = pathPattern.replace(/\/+$/, '') || '/';
  ROUTES.push({
    method,
    segments: clean === '/' ? [] : clean.slice(1).split('/'),
    handler,
  });
}

function matchRoute(method: string, pathname: string): { route: RouteDef; params: Record<string, string> } | null {
  const clean = pathname.length > 1 ? pathname.replace(/\/+$/, '') : pathname;
  const parts = clean === '/' ? [] : clean.slice(1).split('/');
  for (const route of ROUTES) {
    if (route.method !== method) continue;
    if (route.segments.length !== parts.length) continue;
    const params: Record<string, string> = {};
    let matched = true;
    for (let i = 0; i < route.segments.length; i += 1) {
      const seg = route.segments[i];
      const val = parts[i];
      if (seg.startsWith(':')) {
        try {
          params[seg.slice(1)] = decodeURIComponent(val);
        } catch {
          matched = false;
          break;
        }
      } else if (seg !== val) {
        matched = false;
        break;
      }
    }
    if (matched) return { route, params };
  }
  return null;
}

// ============================================================================
// GOOGLE OAUTH 2.0 CALLBACK
// ============================================================================
register('GET', '/auth/callback', async (ctx) => {
  const errorParam = ctx.url.searchParams.get('error') || undefined;
  const code = ctx.url.searchParams.get('code') || undefined;
  const state = ctx.url.searchParams.get('state') || undefined;
  const cookies = parseCookieHeader(ctx.request.headers.get('cookie'));
  const stateNonce = cookies[OAUTH_STATE_COOKIE_NAME];
  const hintedClient = peekOAuthStateClient(stateNonce, ctx.adapter.env);

  const clearStateCookie = serializeCookie(OAUTH_STATE_COOKIE_NAME, '', {
    httpOnly: true,
    secure: ctx.isHttps,
    sameSite: hintedClient === 'android' ? 'lax' : (ctx.isHttps ? 'none' : 'lax'),
    path: '/auth/callback',
    maxAgeSeconds: 0,
  });
  ctx.setCookies.push(clearStateCookie);

  if (errorParam || !code) {
    return htmlResponse(
      renderOAuthCallbackHtml(false, errorParam || 'Authorization code missing.', undefined, {
        isAndroidApp: hintedClient === 'android',
      }),
      400,
      ctx.setCookies,
    );
  }

  const stateCheck = consumeOAuthState(state, stateNonce, ctx.adapter.env);
  if (!stateCheck.ok) {
    return htmlResponse(
      renderOAuthCallbackHtml(false, 'Invalid or expired OAuth state. Please try again.', undefined, {
        isAndroidApp: hintedClient === 'android' || ctx.url.searchParams.get('client') === 'android',
      }),
      400,
      ctx.setCookies,
    );
  }

  const isAndroidApp = stateCheck.client === 'android';

  const clientId = getEnvVar('GOOGLE_CLIENT_ID', ctx.adapter.env);
  const clientSecret = getEnvVar('GOOGLE_CLIENT_SECRET', ctx.adapter.env);
  if (!clientId || !clientSecret) {
    return htmlResponse(
      renderOAuthCallbackHtml(
        false,
        'Google OAuth credentials are not configured on the server.',
        undefined,
        { isAndroidApp },
      ),
      500,
      ctx.setCookies,
    );
  }

  try {
    const tokenResp = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: new URLSearchParams({
        grant_type: 'authorization_code',
        client_id: clientId,
        client_secret: clientSecret,
        code,
        code_verifier: stateCheck.codeVerifier,
        redirect_uri: getRedirectUri('/auth/callback', ctx.requestOrigin, ctx.adapter.env),
      }),
    });

    const tokenData = (await tokenResp.json()) as {
      access_token?: string;
      error?: string;
      error_description?: string;
    };
    if (!tokenResp.ok || !tokenData.access_token) {
      throw new Error(tokenData.error_description || tokenData.error || 'Token exchange failed');
    }

    const userInfoResp = await fetch('https://openidconnect.googleapis.com/v1/userinfo', {
      headers: { Authorization: `Bearer ${tokenData.access_token}` },
    });
    const profile = (await userInfoResp.json()) as {
      sub?: string;
      email?: string;
      email_verified?: boolean;
      name?: string;
      picture?: string;
    };

    if (!userInfoResp.ok || !profile.email || profile.email_verified !== true) {
      throw new Error('Google account does not have a verified email address.');
    }

    const db = ctx.db;
    const normalizedEmail = profile.email.trim().toLowerCase();
    let user = db.users.find((u) => u.email.toLowerCase() === normalizedEmail);

    if (!user) {
      if (db.config.disabledFeatures.registration) {
        throw new Error('New registrations are temporarily paused for maintenance.');
      }
      const displayName = (profile.name || normalizedEmail.split('@')[0] || 'HopPic User').trim().slice(0, 50);
      const username = createUniqueUsername(db, normalizedEmail, displayName);
      user = {
        id: `usr_${crypto.randomBytes(8).toString('hex')}`,
        email: normalizedEmail,
        username,
        displayName,
        passwordHash: '',
        authProvider: 'google',
        googleSub: profile.sub || null,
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
        avatarUrl: typeof profile.picture === 'string' ? profile.picture : '',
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
        notInterestedVideoIds: [],
        notInterestedTags: [],
        recommendationHistoryCount: 0,
        deletionScheduledAt: null,
        deactivatedAt: null,
        restrictionReason: null,
        restrictionExpiresAt: null,
        selfbotStrikes: 0,
        agreedPolicyVersion: null,
        policyAgreedAt: null,
        lastAcknowledgedUpdateVersion: null,
        dismissedUpdateIds: [],
        createdAt: new Date().toISOString(),
      };
      db.users.push(user);
      addAuditLog(db, user.id, user.username, 'GOOGLE_ACCOUNT_CREATED', 'user', user.id, 'Signed up via Google OAuth 2.0.');
    } else {
      user.isVerifiedEmail = true;
      user.emailVerificationCodeHash = null;
      user.emailVerificationExpiresAt = null;
      user.emailVerificationAttempts = 0;
      user.deactivatedAt = null;
      if (!user.googleSub && profile.sub) user.googleSub = profile.sub;
      if (!user.avatarUrl && typeof profile.picture === 'string') user.avatarUrl = profile.picture;
    }

    if (user.accountState === 'suspended') {
      return htmlResponse(
        renderOAuthCallbackHtml(false, 'This account is suspended.', undefined, { isAndroidApp }),
        403,
        ctx.setCookies,
      );
    }

    maybeBootstrapFounder(db, user, ctx.adapter.env);

    const sid = `sid_${crypto.randomBytes(16).toString('hex')}`;
    const now = new Date().toISOString();
    db.sessions.push({
      id: sid,
      userId: user.id,
      userAgent: `${ctx.userAgent.slice(0, 80)} (Google Sign-In${isAndroidApp ? ' Android' : ''})`,
      createdAt: now,
      lastSeenAt: now,
    });
    await ctx.adapter.saveDb(db);
    ctx.setCookies.push(buildSessionSetCookie(sid, ctx));
    const sessionToken = signSessionId(sid, ctx.adapter.env);
    return htmlResponse(
      renderOAuthCallbackHtml(true, undefined, sessionToken, { isAndroidApp }),
      200,
      ctx.setCookies,
    );
  } catch (err) {
    console.error('Google OAuth callback error:', err);
    return htmlResponse(
      renderOAuthCallbackHtml(
        false,
        err instanceof Error ? err.message : 'Google Sign-In failed.',
        undefined,
        { isAndroidApp },
      ),
      500,
      ctx.setCookies,
    );
  }
});

// ============================================================================
// HEALTH, APPS & SCRAPER STATUS
// ============================================================================
register('GET', '/api/health', async (ctx) => {
  const env = ctx.adapter.env;
  const googleClientId = getEnvVar('GOOGLE_CLIENT_ID', env);
  const googleClientSecret = getEnvVar('GOOGLE_CLIENT_SECRET', env);
  const missingGoogleKeys = [
    ...(!googleClientId ? ['GOOGLE_CLIENT_ID'] : []),
    ...(!googleClientSecret ? ['GOOGLE_CLIENT_SECRET'] : []),
  ];
  return jsonResponse({
    status: 'ok',
    runtime: ctx.adapter.runtime,
    environment: getEnvVar('HOPPIC_ENVIRONMENT', env) || 'development',
    policyVersion: CURRENT_POLICY_VERSION,
    founderBootstrapped: ctx.db.founderBootstrapped,
    googleOAuthEnabled: Boolean(googleClientId && googleClientSecret),
    missingGoogleKeys,
    oauthRedirectUri: getRedirectUri('/auth/callback', ctx.requestOrigin, env),
    emailConfigured: isEmailProviderConfigured(env),
    supabaseConfigured: isSupabaseConfigured(env),
    cloudinaryConfigured: isCloudinaryConfigured(env),
    storageProviders: buildStorageProvidersDiagnostics(env, Boolean(ctx.adapter.saveLocalUpload)),
    stripeConfigured: isStripeConfigured(env),
    stripeWebhookConfigured: isStripeWebhookConfigured(env),
    config: {
      ...ctx.db.config,
      deploymentHistory: [],
    },
  });
});

register('GET', '/api/android/info', (ctx) => {
  const apkUrl = sanitizeExternalHttpUrl(getEnvVar('HOPPIC_ANDROID_APK_URL', ctx.adapter.env));
  const iosUrl = sanitizeExternalHttpUrl(getEnvVar('HOPPIC_IOS_APP_URL', ctx.adapter.env));
  const packageSizeBytes = ctx.adapter.getAndroidPackageSizeBytes ? ctx.adapter.getAndroidPackageSizeBytes() : null;
  const iosPackageSizeBytes = ctx.adapter.getIosPackageSizeBytes ? ctx.adapter.getIosPackageSizeBytes() : null;
  return jsonResponse({
    apkUrl,
    packageUrl: '/downloads/hoppic-android-app.zip',
    packageSizeBytes,
    iosUrl,
    iosPackageUrl: '/downloads/hoppic-ios-app.zip',
    iosPackageSizeBytes,
    version: '1.1.0',
    releaseDate: '2026-12-14',
    otaSyncEnabled: true,
  });
});

register('GET', '/api/apps/manifest', (ctx) => {
  const version = '1.1.0';
  const releaseDate = '2026-12-14';
  const env = ctx.adapter.env;
  const apkUrl = sanitizeExternalHttpUrl(getEnvVar('HOPPIC_ANDROID_APK_URL', env));
  const iosUrl = sanitizeExternalHttpUrl(getEnvVar('HOPPIC_IOS_APP_URL', env));
  const webUrl = resolveServerPublicAppUrl(ctx.requestOrigin, env, ctx.db.config.publicAppUrl);
  return jsonResponse({
    version,
    releaseDate,
    webUrl,
    otaSyncIntervalMs: 300_000,
    otaCapabilities: ['feed', 'discover', 'sound-library', 'upload-studio', 'statuses', 'staff-dashboard'],
    android: {
      packageUrl: apkUrl || '/downloads/hoppic-android-app.zip',
      isCompiledBinary: Boolean(apkUrl),
      sizeBytes: ctx.adapter.getAndroidPackageSizeBytes ? ctx.adapter.getAndroidPackageSizeBytes() : null,
    },
    ios: {
      packageUrl: iosUrl || '/downloads/hoppic-ios-app.zip',
      isCompiledBinary: Boolean(iosUrl),
      sizeBytes: ctx.adapter.getIosPackageSizeBytes ? ctx.adapter.getIosPackageSizeBytes() : null,
    },
  });
});

register('GET', '/api/apps', (ctx) => {
  const env = ctx.adapter.env;
  const version = '1.1.0';
  const releaseDate = '2026-12-14';
  const officialSource = 'HopPic Official Distribution';

  const apkUrl = sanitizeExternalHttpUrl(getEnvVar('HOPPIC_ANDROID_APK_URL', env));
  const iosUrl = sanitizeExternalHttpUrl(getEnvVar('HOPPIC_IOS_APP_URL', env));
  const winUrl = sanitizeExternalHttpUrl(getEnvVar('HOPPIC_WINDOWS_APP_URL', env));
  const macUrl = sanitizeExternalHttpUrl(getEnvVar('HOPPIC_MAC_APP_URL', env));
  const linuxUrl = sanitizeExternalHttpUrl(getEnvVar('HOPPIC_LINUX_APP_URL', env));
  const androidZipBytes = ctx.adapter.getAndroidPackageSizeBytes ? ctx.adapter.getAndroidPackageSizeBytes() : null;
  const iosZipBytes = ctx.adapter.getIosPackageSizeBytes ? ctx.adapter.getIosPackageSizeBytes() : null;

  const apps: AppInstallerEntry[] = [
    {
      platform: 'android',
      name: 'HopPic for Android',
      packageLabel: apkUrl ? 'Signed APK (OTA Synced)' : 'Android Native App Package (.zip)',
      version,
      releaseDate,
      available: true,
      downloadUrl: apkUrl || '/downloads/hoppic-android-app.zip',
      fileName: apkUrl ? 'hoppic-android.apk' : 'hoppic-android-app.zip',
      sizeBytes: apkUrl ? null : androidZipBytes,
      officialSource,
      note: apkUrl
        ? 'Official signed Android APK with automatic website OTA sync.'
        : 'Complete native Android Kotlin app package that auto-syncs whenever HopPic web updates.',
    },
    {
      platform: 'ios',
      name: 'HopPic for iOS',
      packageLabel: iosUrl ? 'Signed IPA / TestFlight (OTA Synced)' : 'iOS SwiftUI App Package (.zip)',
      version,
      releaseDate,
      available: true,
      downloadUrl: iosUrl || '/downloads/hoppic-ios-app.zip',
      fileName: iosUrl ? 'hoppic-ios.ipa' : 'hoppic-ios-app.zip',
      sizeBytes: iosUrl ? null : iosZipBytes,
      officialSource,
      note: iosUrl
        ? 'Official iOS IPA / TestFlight build with automatic website OTA sync.'
        : 'Complete native SwiftUI iOS Xcode wrapper package that auto-syncs whenever HopPic web updates.',
    },
    {
      platform: 'web',
      name: 'HopPic Installable Web App',
      packageLabel: 'Home Screen / Desktop PWA',
      version,
      releaseDate,
      available: true,
      downloadUrl: null,
      fileName: null,
      sizeBytes: null,
      officialSource,
      note: 'Installs directly from Chrome, Edge, or Safari with instant updates.',
    },
    {
      platform: 'windows',
      name: 'HopPic for Windows',
      packageLabel: 'Desktop (.msi / .exe)',
      version,
      releaseDate,
      available: Boolean(winUrl),
      downloadUrl: winUrl,
      fileName: winUrl ? 'HopPic-Setup.exe' : null,
      sizeBytes: null,
      officialSource,
      note: winUrl
        ? 'Official Windows desktop installer.'
        : 'Install directly as a Windows desktop app via Edge or Chrome.',
    },
    {
      platform: 'macos',
      name: 'HopPic for macOS',
      packageLabel: 'Desktop (.dmg)',
      version,
      releaseDate,
      available: Boolean(macUrl),
      downloadUrl: macUrl,
      fileName: macUrl ? 'HopPic.dmg' : null,
      sizeBytes: null,
      officialSource,
      note: macUrl
        ? 'Official macOS desktop installer.'
        : 'Install directly via Safari or Chrome Dock shortcut.',
    },
    {
      platform: 'linux',
      name: 'HopPic for Linux',
      packageLabel: 'AppImage / .deb',
      version,
      releaseDate,
      available: Boolean(linuxUrl),
      downloadUrl: linuxUrl,
      fileName: linuxUrl ? 'HopPic.AppImage' : null,
      sizeBytes: null,
      officialSource,
      note: linuxUrl
        ? 'Official Linux package.'
        : 'Install directly via Chrome or Chromium.',
    },
  ];

    const latestFor = (plat: 'android' | 'ios' | 'windows' | 'macos' | 'linux') =>
      (ctx.db.appReleases || []).find((r) => r.platform === plat && r.isLatest) || null;
    const relA = latestFor('android');
    const relI = latestFor('ios');
    const relW = latestFor('windows');
    const relM = latestFor('macos');
    const relL = latestFor('linux');

    const mapped = apps.map((entry) => {
      const rel =
        entry.platform === 'android'
          ? relA
          : entry.platform === 'ios'
          ? relI
          : entry.platform === 'windows'
          ? relW
          : entry.platform === 'macos'
          ? relM
          : entry.platform === 'linux'
          ? relL
          : null;
      if (!rel) return entry;
      return {
        ...entry,
        available: true,
        version: rel.version,
        releaseDate: rel.createdAt.slice(0, 10),
        packageLabel: rel.packageLabel,
        fileName: rel.fileName,
        sizeBytes: rel.sizeBytes || entry.sizeBytes,
        downloadUrl: `/api/app-releases/${encodeURIComponent(rel.id)}/download`,
        note: rel.releaseNotes || entry.note,
      };
    });

  const payload: AppDistributionInfo = { version, releaseDate, officialSource, apps: mapped };
  return jsonResponse(payload);
});

// Public App Releases list & download (used by Screen Share modal and Dev Station)
const MAX_APP_RELEASE_UPLOAD_BYTES = 500 * 1024 * 1024; // 500 MB direct installer uploads
const MAX_INLINE_RELEASE_B64_CHARS = 32_000_000; // ~24 MB fallback on stateless Workers

const pendingReleaseUploads = new Map<
  string,
  {
    id: string;
    platform: import('../shared/types').AppReleasePlatform;
    version: string;
    packageLabel: string;
    fileName: string;
    mimeType: string;
    totalSize: number;
    releaseNotes: string;
    uploadedBy: string;
    chunks: Uint8Array[];
    receivedBytes: number;
  }
>();

register('GET', '/api/app-releases', (ctx) => {
  const releases = (ctx.db.appReleases || []).map(({ binaryBase64: _bin, localFilePath: _p, ...rest }) => rest);
  return jsonResponse({ releases, maxUploadBytes: MAX_APP_RELEASE_UPLOAD_BYTES });
});

register('GET', '/api/app-releases/:id/download', async (ctx) => {
  const rel = (ctx.db.appReleases || []).find((r) => r.id === ctx.params.id);
  if (!rel) return jsonResponse({ error: 'App release not found.' }, 404);
  if (rel.localFilePath && ctx.adapter.runtime === 'node') {
    try {
      const fsMod = await import('node:fs');
      const pathMod = await import('node:path');
      const safePath = pathMod.resolve(process.cwd(), rel.localFilePath);
      const allowedRoot = pathMod.resolve(process.cwd(), 'data', 'app-releases');
      if (safePath.startsWith(allowedRoot) && fsMod.existsSync(safePath)) {
        const stat = fsMod.statSync(safePath);
        const buf = fsMod.readFileSync(safePath);
        return new Response(buf, {
          status: 200,
          headers: {
            'Content-Type': rel.mimeType || 'application/octet-stream',
            'Content-Length': String(stat.size),
            'Content-Disposition': `attachment; filename="${rel.fileName.replace(/["\r\n]/g, '')}"`,
            'Cache-Control': 'public, max-age=300',
          },
        });
      }
    } catch {
      // fall through to inline/external fallback
    }
  }
  if (rel.binaryBase64) {
    try {
      const buf = Buffer.from(rel.binaryBase64, 'base64');
      return new Response(buf, {
        status: 200,
        headers: {
          'Content-Type': rel.mimeType || 'application/octet-stream',
          'Content-Disposition': `attachment; filename="${rel.fileName.replace(/["\r\n]/g, '')}"`,
          'Cache-Control': 'public, max-age=300',
        },
      });
    } catch {
      return jsonResponse({ error: 'Stored app binary could not be decoded.' }, 500);
    }
  }
  const safeExternal = sanitizeExternalHttpUrl(rel.downloadUrl);
  if (safeExternal) {
    return Response.redirect(safeExternal, 302);
  }
  return jsonResponse({ error: 'Download link is unavailable.' }, 404);
});

// Chunked large build upload (supports Windows .exe/.msi, macOS .dmg, Linux .AppImage, Android .apk up to 500 MB)
register('POST', '/api/dev/app-releases/upload-init', async (ctx) => {
  const authErr = requireAuthCheck(ctx);
  if (authErr) return authErr;
  if (!canTeamManageEngineering(ctx.currentUser!.role, ctx.currentUser!.teams)) {
    return jsonResponse({ error: 'Developer or Engineering Staff clearance required.' }, 403);
  }
  const body = await ctx.bodyJson();
  const platformRaw = String(body['platform'] || 'android').toLowerCase();
  const validPlatforms = ['android', 'ios', 'windows', 'macos', 'linux'];
  if (!validPlatforms.includes(platformRaw)) {
    return jsonResponse({ error: 'Invalid target platform.' }, 400);
  }
  const totalSize = Math.max(0, Number(body['sizeBytes']) || 0);
  if (totalSize > MAX_APP_RELEASE_UPLOAD_BYTES) {
    return jsonResponse({ error: 'File exceeds the 500 MB direct upload limit. Paste an external HTTPS release link instead.' }, 400);
  }
  const id = `rel_${crypto.randomBytes(5).toString('hex')}`;
  const platform = platformRaw as import('../shared/types').AppReleasePlatform;
  pendingReleaseUploads.set(id, {
    id,
    platform,
    version: String(body['version'] || '1.0.0').trim().slice(0, 24),
    packageLabel: String(body['packageLabel'] || `${platform.toUpperCase()} Installer`).trim().slice(0, 60),
    fileName: String(body['fileName'] || `hoppic-${platform}`).replace(/[/\\]/g, '_').trim().slice(0, 120),
    mimeType: String(body['mimeType'] || 'application/octet-stream').trim().slice(0, 120),
    totalSize,
    releaseNotes: String(body['releaseNotes'] || '').trim().slice(0, 400),
    uploadedBy: ctx.currentUser!.username,
    chunks: [],
    receivedBytes: 0,
  });
  return jsonResponse({ ok: true, uploadId: id, maxUploadBytes: MAX_APP_RELEASE_UPLOAD_BYTES }, 201);
});

register('POST', '/api/dev/app-releases/upload-chunk', async (ctx) => {
  const authErr = requireAuthCheck(ctx);
  if (authErr) return authErr;
  if (!canTeamManageEngineering(ctx.currentUser!.role, ctx.currentUser!.teams)) {
    return jsonResponse({ error: 'Developer or Engineering Staff clearance required.' }, 403);
  }
  const body = await ctx.bodyJson();
  const uploadId = String(body['uploadId'] || '');
  const session = pendingReleaseUploads.get(uploadId);
  if (!session) return jsonResponse({ error: 'Upload session not found or expired.' }, 404);
  const chunkB64 = String(body['chunkBase64'] || '');
  if (!chunkB64) return jsonResponse({ error: 'Missing chunk payload.' }, 400);
  const chunkBuf = Buffer.from(chunkB64, 'base64');
  if (session.receivedBytes + chunkBuf.byteLength > MAX_APP_RELEASE_UPLOAD_BYTES) {
    pendingReleaseUploads.delete(uploadId);
    return jsonResponse({ error: 'Upload exceeded 500 MB limit.' }, 400);
  }
  session.chunks.push(chunkBuf);
  session.receivedBytes += chunkBuf.byteLength;
  return jsonResponse({ ok: true, receivedBytes: session.receivedBytes });
});

register('POST', '/api/dev/app-releases/upload-complete', async (ctx) => {
  const authErr = requireAuthCheck(ctx);
  if (authErr) return authErr;
  if (!canTeamManageEngineering(ctx.currentUser!.role, ctx.currentUser!.teams)) {
    return jsonResponse({ error: 'Developer or Engineering Staff clearance required.' }, 403);
  }
  const body = await ctx.bodyJson();
  const uploadId = String(body['uploadId'] || '');
  const session = pendingReleaseUploads.get(uploadId);
  if (!session) return jsonResponse({ error: 'Upload session not found.' }, 404);
  pendingReleaseUploads.delete(uploadId);

  const combined = Buffer.concat(session.chunks.map((c) => Buffer.from(c)));
  let localFilePath: string | null = null;
  let binaryBase64: string | null = null;

  if (ctx.adapter.runtime === 'node') {
    const fsMod = await import('node:fs');
    const pathMod = await import('node:path');
    const dir = pathMod.resolve(process.cwd(), 'data', 'app-releases', session.id);
    fsMod.mkdirSync(dir, { recursive: true });
    const safeName = session.fileName.replace(/[^a-zA-Z0-9._-]/g, '_');
    const fullPath = pathMod.join(dir, safeName);
    fsMod.writeFileSync(fullPath, combined);
    localFilePath = pathMod.relative(process.cwd(), fullPath);
  } else {
    const b64 = combined.toString('base64');
    if (b64.length > MAX_INLINE_RELEASE_B64_CHARS) {
      return jsonResponse({ error: 'Stateless edge runtime cannot hold files over 24 MB inline. Paste a GitHub Release / R2 HTTPS link for 100 MB–500 MB desktop builds.' }, 400);
    }
    binaryBase64 = b64;
  }

  if (!Array.isArray(ctx.db.appReleases)) ctx.db.appReleases = [];
  for (const existing of ctx.db.appReleases) {
    if (existing.platform === session.platform) existing.isLatest = false;
  }
  const release: import('../shared/types').AppReleaseRecord = {
    id: session.id,
    platform: session.platform,
    version: session.version,
    packageLabel: session.packageLabel,
    fileName: session.fileName,
    mimeType: session.mimeType,
    sizeBytes: combined.byteLength,
    releaseNotes: session.releaseNotes,
    downloadUrl: `/api/app-releases/${session.id}/download`,
    binaryBase64,
    localFilePath,
    uploadedBy: session.uploadedBy,
    createdAt: new Date().toISOString(),
    isLatest: true,
  };
  ctx.db.appReleases.unshift(release);
  addAuditLog(
    ctx.db,
    ctx.currentUser!.id,
    ctx.currentUser!.username,
    'APP_RELEASE_PUBLISHED',
    'config',
    session.id,
    `Published ${session.platform} v${session.version} (${session.fileName}, ${Math.round(combined.byteLength / (1024 * 1024))} MB).`,
  );
  await ctx.adapter.saveDb(ctx.db);
  const { binaryBase64: _b, localFilePath: _p, ...publicRelease } = release;
  return jsonResponse({ ok: true, release: publicRelease }, 201);
});

register('POST', '/api/dev/app-releases', async (ctx) => {
  const authErr = requireAuthCheck(ctx);
  if (authErr) return authErr;
  if (!canTeamManageEngineering(ctx.currentUser!.role, ctx.currentUser!.teams)) {
    return jsonResponse({ error: 'Developer or Engineering Staff clearance required.' }, 403);
  }
  const body = await ctx.bodyJson();
  const platformRaw = String(body['platform'] || 'android').toLowerCase();
  const validPlatforms = ['android', 'ios', 'windows', 'macos', 'linux'];
  if (!validPlatforms.includes(platformRaw)) {
    return jsonResponse({ error: 'Invalid target platform.' }, 400);
  }
  const platform = platformRaw as import('../shared/types').AppReleasePlatform;
  const version = String(body['version'] || '1.0.0').trim().slice(0, 24);
  const fileName = String(body['fileName'] || `hoppic-${platform}`).trim().slice(0, 120);
  const mimeType = String(body['mimeType'] || 'application/octet-stream').trim().slice(0, 120);
  const packageLabel = String(
    body['packageLabel'] ||
      (platform === 'android'
        ? 'Android APK'
        : platform === 'ios'
        ? 'iOS Package (.ipa / .zip)'
        : platform === 'windows'
        ? 'Windows Installer (.exe / .msi)'
        : platform === 'macos'
        ? 'macOS Package (.dmg)'
        : 'Linux Package (.AppImage / .deb)'),
  )
    .trim()
    .slice(0, 60);
  const releaseNotes = String(body['releaseNotes'] || '').trim().slice(0, 400);
  const externalUrlRaw = typeof body['downloadUrl'] === 'string' ? body['downloadUrl'].trim() : '';
  const dataUrlRaw = typeof body['fileDataBase64'] === 'string' ? body['fileDataBase64'].trim() : '';

  let binaryBase64: string | null = null;
  let sizeBytes = Math.max(0, Number(body['sizeBytes']) || 0);
  let resolvedUrl = '';

  if (dataUrlRaw) {
    const cleanB64 = dataUrlRaw.includes(',') ? dataUrlRaw.split(',')[1] : dataUrlRaw;
    if (cleanB64.length > MAX_INLINE_RELEASE_B64_CHARS) {
      return jsonResponse(
        { error: 'Large builds over 24 MB must use the chunked uploader (up to 500 MB) or an external HTTPS release URL.' },
        400,
      );
    }
    binaryBase64 = cleanB64;
    if (!sizeBytes) sizeBytes = Math.floor((cleanB64.length * 3) / 4);
  } else if (externalUrlRaw) {
    const safeUrl = sanitizeExternalHttpUrl(externalUrlRaw);
    if (!safeUrl) {
      return jsonResponse({ error: 'Provide a valid HTTPS download URL or select a file to upload.' }, 400);
    }
    resolvedUrl = safeUrl;
  } else {
    return jsonResponse({ error: 'Upload an app file or paste a direct HTTPS download link.' }, 400);
  }

  if (!Array.isArray(ctx.db.appReleases)) ctx.db.appReleases = [];
  for (const existing of ctx.db.appReleases) {
    if (existing.platform === platform) existing.isLatest = false;
  }
  const id = `rel_${crypto.randomBytes(5).toString('hex')}`;
  const release: import('../shared/types').AppReleaseRecord = {
    id,
    platform,
    version,
    packageLabel,
    fileName,
    mimeType,
    sizeBytes,
    releaseNotes,
    downloadUrl: resolvedUrl || `/api/app-releases/${id}/download`,
    binaryBase64,
    uploadedBy: ctx.currentUser!.username,
    createdAt: new Date().toISOString(),
    isLatest: true,
  };
  ctx.db.appReleases.unshift(release);
  addAuditLog(
    ctx.db,
    ctx.currentUser!.id,
    ctx.currentUser!.username,
    'APP_RELEASE_PUBLISHED',
    'config',
    id,
    `Published ${platform} v${version} (${fileName}).`,
  );
  await ctx.adapter.saveDb(ctx.db);
  const { binaryBase64: _b, localFilePath: _p, ...publicRelease } = release;
  return jsonResponse({ ok: true, release: publicRelease }, 201);
});

register('DELETE', '/api/dev/app-releases/:id', async (ctx) => {
  const authErr = requireAuthCheck(ctx);
  if (authErr) return authErr;
  if (!canTeamManageEngineering(ctx.currentUser!.role, ctx.currentUser!.teams)) {
    return jsonResponse({ error: 'Developer or Engineering Staff clearance required.' }, 403);
  }
  if (!Array.isArray(ctx.db.appReleases)) ctx.db.appReleases = [];
  const target = ctx.db.appReleases.find((r) => r.id === ctx.params.id);
  if (!target) return jsonResponse({ error: 'Release not found.' }, 404);
  if (target.localFilePath && ctx.adapter.runtime === 'node') {
    try {
      const fsMod = await import('node:fs');
      const pathMod = await import('node:path');
      const full = pathMod.resolve(process.cwd(), target.localFilePath);
      const allowedRoot = pathMod.resolve(process.cwd(), 'data', 'app-releases');
      if (full.startsWith(allowedRoot) && fsMod.existsSync(full)) {
        fsMod.rmSync(pathMod.dirname(full), { recursive: true, force: true });
      }
    } catch {
      // non-fatal cleanup error
    }
  }
  ctx.db.appReleases = ctx.db.appReleases.filter((r) => r.id !== ctx.params.id);
  if (target.isLatest) {
    const replacement = ctx.db.appReleases.find((r) => r.platform === target.platform);
    if (replacement) replacement.isLatest = true;
  }
  await ctx.adapter.saveDb(ctx.db);
  return jsonResponse({ ok: true });
});

register('GET', '/api/scraper/status', async (ctx) => {
  const status = await ctx.adapter.getScrapeStatus(ctx.db);
  return jsonResponse({ scrapeStatus: status });
});

register('POST', '/api/scraper/run', async (ctx) => {
  const authErr = requireAuthCheck(ctx);
  if (authErr) return authErr;
  if (!canPerformModerationEnforcement(ctx.currentUser!.role)) {
    return jsonResponse({ error: 'Moderator or Founder role required to trigger scraper batches.' }, 403);
  }
  const body = await ctx.bodyJson();
  const limitRaw = Number(body['maxNewVideos']);
  const maxNew = Number.isFinite(limitRaw) && limitRaw > 0 ? Math.min(5000, Math.round(limitRaw)) : 500;
  const status = await ctx.adapter.runScrapeBatch(ctx.db, maxNew);
  invalidateCatalogCache();
  await ctx.adapter.saveDb(ctx.db);
  return jsonResponse({ scrapeStatus: status });
});

// ============================================================================
// GOOGLE OAUTH URL, CHROME CUSTOM TAB START & AUTHENTICATION
// ============================================================================
function buildGoogleOAuthAuthorizeUrl(
  clientId: string,
  redirectUri: string,
  state: string,
  codeChallenge: string,
): string {
  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirectUri,
    response_type: 'code',
    scope: 'openid email profile',
    state,
    code_challenge: codeChallenge,
    code_challenge_method: 'S256',
    prompt: 'select_account',
  });
  return `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`;
}

register('GET', '/auth/google/start', (ctx) => {
  const clientMode = ctx.url.searchParams.get('client') === 'android' ? 'android' : 'web';
  const isAndroidApp = clientMode === 'android';
  const clientId = getEnvVar('GOOGLE_CLIENT_ID', ctx.adapter.env);
  const clientSecret = getEnvVar('GOOGLE_CLIENT_SECRET', ctx.adapter.env);
  const missingKeys = [
    ...(!clientId ? ['GOOGLE_CLIENT_ID'] : []),
    ...(!clientSecret ? ['GOOGLE_CLIENT_SECRET'] : []),
  ];

  if (missingKeys.length > 0) {
    return htmlResponse(
      renderOAuthCallbackHtml(
        false,
        `Google Sign-In is not active on this ${
          ctx.adapter.runtime === 'worker' ? 'Cloudflare Worker' : 'server'
        } yet (${missingKeys.join(' & ')} missing).`,
        undefined,
        { isAndroidApp },
      ),
      400,
    );
  }

  const redirectUri = getRedirectUri('/auth/callback', ctx.requestOrigin, ctx.adapter.env);
  const { state, cookieToken, codeChallenge } = createSignedOAuthStateCookie(
    ctx.adapter.env,
    clientMode,
  );
  // SameSite=Lax is guaranteed to be sent on top-level GET redirects back from Google in Chrome Custom Tabs.
  ctx.setCookies.push(
    serializeCookie(OAUTH_STATE_COOKIE_NAME, cookieToken, {
      httpOnly: true,
      secure: ctx.isHttps,
      sameSite: 'lax',
      path: '/auth/callback',
      maxAgeSeconds: 10 * 60,
    }),
  );

  return redirectResponse(
    buildGoogleOAuthAuthorizeUrl(clientId, redirectUri, state, codeChallenge),
    302,
    ctx.setCookies,
  );
});

register('GET', '/api/auth/google/url', (ctx) => {
  const clientMode = ctx.url.searchParams.get('client') === 'android' ? 'android' : 'web';
  const clientId = getEnvVar('GOOGLE_CLIENT_ID', ctx.adapter.env);
  const clientSecret = getEnvVar('GOOGLE_CLIENT_SECRET', ctx.adapter.env);
  const missingKeys = [
    ...(!clientId ? ['GOOGLE_CLIENT_ID'] : []),
    ...(!clientSecret ? ['GOOGLE_CLIENT_SECRET'] : []),
  ];
  const redirectUri = getRedirectUri('/auth/callback', ctx.requestOrigin, ctx.adapter.env);

  if (missingKeys.length > 0) {
    return jsonResponse(
      {
        configured: false,
        missingKeys,
        redirectUri,
        runtime: ctx.adapter.runtime,
        error: `Google Sign-In is not active on this ${
          ctx.adapter.runtime === 'worker' ? 'Cloudflare Worker' : 'server'
        } yet (${missingKeys.join(' & ')} missing from active runtime secrets).`,
      },
      400,
    );
  }

  if (clientMode === 'android') {
    const startOrigin = new URL(redirectUri).origin;
    return jsonResponse(
      {
        url: `${startOrigin}/auth/google/start?client=android`,
        startUrl: `${startOrigin}/auth/google/start?client=android`,
        redirectUri,
      },
      200,
    );
  }

  const { state, cookieToken, codeChallenge } = createSignedOAuthStateCookie(
    ctx.adapter.env,
    'web',
  );
  ctx.setCookies.push(
    serializeCookie(OAUTH_STATE_COOKIE_NAME, cookieToken, {
      httpOnly: true,
      secure: ctx.isHttps,
      sameSite: ctx.isHttps ? 'none' : 'lax',
      path: '/auth/callback',
      maxAgeSeconds: 10 * 60,
    }),
  );

  return jsonResponse(
    {
      url: buildGoogleOAuthAuthorizeUrl(clientId, redirectUri, state, codeChallenge),
      redirectUri,
    },
    200,
    ctx.setCookies,
  );
});

register('GET', '/api/auth/me', (ctx) => {
  const env = ctx.adapter.env;
  const googleClientId = getEnvVar('GOOGLE_CLIENT_ID', env);
  const googleClientSecret = getEnvVar('GOOGLE_CLIENT_SECRET', env);
  const missingGoogleKeys = [
    ...(!googleClientId ? ['GOOGLE_CLIENT_ID'] : []),
    ...(!googleClientSecret ? ['GOOGLE_CLIENT_SECRET'] : []),
  ];
  const googleOAuthEnabled = missingGoogleKeys.length === 0;
  const publicConfig = {
    ...ctx.db.config,
    deploymentHistory: [],
  };
  const sessionToken = ctx.currentSessionId ? signSessionId(ctx.currentSessionId, env) : null;
  if (ctx.currentSessionId) {
    const cookies = parseCookieHeader(ctx.request.headers.get('cookie'));
    if (!cookies[SESSION_COOKIE_NAME]) {
      ctx.setCookies.push(buildSessionSetCookie(ctx.currentSessionId, ctx));
    }
  }
  return jsonResponse(
    {
      user: ctx.currentUser ? toPrivateAccount(ctx.db, ctx.currentUser) : null,
      sessionToken,
      founderBootstrapped: ctx.db.founderBootstrapped,
      googleOAuthEnabled,
      missingGoogleKeys,
      oauthRedirectUri: getRedirectUri('/auth/callback', ctx.requestOrigin, env),
      publicAppUrl: resolveServerPublicAppUrl(ctx.requestOrigin, env, ctx.db.config.publicAppUrl),
      emailConfigured: isEmailProviderConfigured(env),
      maxDirectUploadBytes: getMaxDirectUploadBytes(env),
      config: publicConfig,
    },
    200,
    ctx.setCookies,
  );
});

register('POST', '/api/auth/heartbeat', async (ctx) => {
  const err = requireAuthCheck(ctx);
  if (err) return err;
  const now = new Date().toISOString();
  ctx.currentUser!.lastSeenAt = now;
  await ctx.adapter.saveDb(ctx.db);
  return jsonResponse({ ok: true, lastSeenAt: now });
});

register('POST', '/api/auth/register', async (ctx) => {
  const db = ctx.db;
  if (db.config.disabledFeatures.registration) {
    return jsonResponse({ error: 'New registrations are temporarily paused for maintenance.' }, 503);
  }
  if (!checkRateLimit(`reg:${ctx.clientIp}`, 12, 60_000)) {
    return jsonResponse({ error: 'Too many registration attempts. Please wait a minute.' }, 429);
  }

  const body = await ctx.bodyJson();
  const email = String(body['email'] || '').trim().toLowerCase();
  const username = String(body['username'] || '').trim().toLowerCase().replace(/[^a-z0-9_]/g, '');
  const displayName = String(body['displayName'] || '').trim();
  const password = String(body['password'] || '');
  const agreedToPolicies = body['agreedToPolicies'] === true;
  // New accounts start in Teen Safety tier until human-verified 18+ via Selfie + ID
  const ageCategory: AgeCategory = 'teen';

  if (!agreedToPolicies) {
    return jsonResponse(
      {
        error:
          "You must read and agree to HopPic's Community Guidelines, Terms of Service, and Privacy Policy before creating an account.",
      },
      400,
    );
  }
  if (!email || !email.includes('@')) {
    return jsonResponse({ error: 'Valid email address is required.' }, 400);
  }
  if (username.length < 3 || username.length > 24) {
    return jsonResponse({ error: 'Username must be 3 to 24 lowercase letters, numbers, or underscores.' }, 400);
  }
  if (displayName.length < 1 || displayName.length > 50) {
    return jsonResponse({ error: 'Display name must be 1 to 50 characters.' }, 400);
  }
  if (password.length < 8) {
    return jsonResponse({ error: 'Password must be at least 8 characters.' }, 400);
  }

  const existingByEmail = db.users.find((u) => u.email.toLowerCase() === email);
  if (existingByEmail && existingByEmail.isVerifiedEmail) {
    return jsonResponse({ error: 'An account with that email already exists.' }, 409);
  }
  const existingByUsername = db.users.find(
    (u) => u.username.toLowerCase() === username && u.id !== existingByEmail?.id,
  );
  if (existingByUsername) {
    return jsonResponse({ error: 'That username is already taken.' }, 409);
  }

  const rawCode = String(crypto.randomInt(100000, 999999));
  const expiresAt = new Date(Date.now() + OTP_TTL_MS).toISOString();
  const agreedAtIso = new Date().toISOString();

  let targetUser: StoredUser;
  if (existingByEmail && !existingByEmail.isVerifiedEmail) {
    // Allow unverified pending registration to refresh credentials and resend code cleanly
    existingByEmail.username = username;
    existingByEmail.displayName = displayName;
    existingByEmail.passwordHash = hashPassword(password);
    existingByEmail.emailVerificationCodeHash = sha256Hex(rawCode);
    existingByEmail.emailVerificationExpiresAt = expiresAt;
    existingByEmail.emailVerificationAttempts = 0;
    existingByEmail.agreedPolicyVersion = CURRENT_POLICY_VERSION;
    existingByEmail.policyAgreedAt = agreedAtIso;
    existingByEmail.lastAcknowledgedUpdateVersion = CURRENT_PLATFORM_UPDATE_VERSION;
    targetUser = existingByEmail;
    addAuditLog(
      db,
      targetUser.id,
      targetUser.username,
      'ACCOUNT_REVERIFICATION_REQUESTED',
      'user',
      targetUser.id,
      'Refreshed pending email verification code.',
    );
  } else {
    targetUser = {
      id: `usr_${crypto.randomBytes(8).toString('hex')}`,
      email,
      username,
      displayName,
      passwordHash: hashPassword(password),
      authProvider: 'email',
      googleSub: null,
      isVerifiedEmail: false,
      emailVerificationCodeHash: sha256Hex(rawCode),
      emailVerificationExpiresAt: expiresAt,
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
      ageCategory,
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
      notInterestedVideoIds: [],
      notInterestedTags: [],
      recommendationHistoryCount: 0,
      deletionScheduledAt: null,
      deactivatedAt: null,
      restrictionReason: null,
      restrictionExpiresAt: null,
      selfbotStrikes: 0,
      agreedPolicyVersion: CURRENT_POLICY_VERSION,
      policyAgreedAt: agreedAtIso,
      lastAcknowledgedUpdateVersion: CURRENT_PLATFORM_UPDATE_VERSION,
      dismissedUpdateIds: [],
      createdAt: agreedAtIso,
    };
    db.users.push(targetUser);
    addAuditLog(
      db,
      targetUser.id,
      targetUser.username,
      'ACCOUNT_REGISTERED',
      'user',
      targetUser.id,
      `New account agreed to Policy v${CURRENT_POLICY_VERSION} and awaits email verification.`,
    );
  }

  await ctx.adapter.saveDb(db);

  const delivery = await sendTransactionalCodeEmail(
    {
      to: targetUser.email,
      subject: 'Verify your HopPic account',
      heading: `Hi @${targetUser.username}, welcome to HopPic.`,
      code: rawCode,
      expiresMinutes: 15,
      purposeLine: 'Enter this single-use verification code to activate your account.',
    },
    ctx.adapter.env,
  );

  return jsonResponse(
    {
      message: delivery.delivered
        ? `Verification email sent to ${targetUser.email}. Check your inbox or spam folder.`
        : delivery.error || 'Account created, but verification email could not be sent yet.',
      email: targetUser.email,
      delivered: delivery.delivered,
      emailConfigured: delivery.configured,
      deliveryError: delivery.delivered ? null : delivery.error || null,
    },
    existingByEmail ? 200 : 201,
  );
});

register('POST', '/api/auth/resend-verification', async (ctx) => {
  const db = ctx.db;
  const body = await ctx.bodyJson();
  const email = String(body['email'] || '').trim().toLowerCase();
  if (!checkRateLimit(`resend:${ctx.clientIp}:${email}`, 6, 15 * 60_000)) {
    return jsonResponse({ error: 'Too many resend requests. Wait 15 minutes before requesting another code.' }, 429);
  }

  const user = db.users.find((u) => u.email.toLowerCase() === email);
  if (!user) {
    return jsonResponse({ message: 'If an unverified account exists for that email, a new code has been sent.' });
  }
  if (user.isVerifiedEmail) {
    return jsonResponse({ error: 'This email is already verified. You can sign in.' }, 400);
  }

  const rawCode = String(crypto.randomInt(100000, 999999));
  user.emailVerificationCodeHash = sha256Hex(rawCode);
  user.emailVerificationExpiresAt = new Date(Date.now() + OTP_TTL_MS).toISOString();
  user.emailVerificationAttempts = 0;
  await ctx.adapter.saveDb(db);

  const delivery = await sendTransactionalCodeEmail(
    {
      to: user.email,
      subject: 'Your new HopPic verification code',
      heading: `Hi @${user.username},`,
      code: rawCode,
      expiresMinutes: 15,
      purposeLine: 'Use this new single-use verification code to activate your account.',
    },
    ctx.adapter.env,
  );

  if (!delivery.delivered) {
    return jsonResponse(
      {
        error: delivery.error || 'Email delivery failed.',
        emailConfigured: delivery.configured,
        delivered: false,
      },
      503,
    );
  }
  return jsonResponse({
    message: `A fresh verification code was sent to ${user.email}.`,
    delivered: true,
    emailConfigured: true,
  });
});

register('POST', '/api/auth/verify-email', async (ctx) => {
  const db = ctx.db;
  if (!checkRateLimit(`verify:${ctx.clientIp}`, 15, 15 * 60_000)) {
    return jsonResponse({ error: 'Too many verification attempts. Wait 15 minutes.' }, 429);
  }

  const body = await ctx.bodyJson();
  const email = String(body['email'] || '').trim().toLowerCase();
  const code = String(body['code'] || '').replace(/[\s-]+/g, '').trim();

  const user = db.users.find((u) => u.email.toLowerCase() === email);
  if (!user) return jsonResponse({ error: 'Account not found.' }, 404);
  if (user.isVerifiedEmail) return jsonResponse({ message: 'Email is already verified.' });

  const check = evaluateOneTimeCodeStatus({
    storedHash: user.emailVerificationCodeHash,
    providedHash: sha256Hex(code),
    expiresAt: user.emailVerificationExpiresAt,
    attempts: user.emailVerificationAttempts,
  });

  if (!check.ok) {
    if (check.reason === 'mismatch') {
      user.emailVerificationAttempts += 1;
      if (user.emailVerificationAttempts >= 5) {
        user.emailVerificationCodeHash = null;
        user.emailVerificationExpiresAt = null;
      }
      await ctx.adapter.saveDb(db);
    }
    const errMap: Record<NonNullable<typeof check.reason>, string> = {
      missing: 'No active verification code. Request a new code.',
      expired: 'Verification code expired. Click Resend Code for a fresh one.',
      too_many_attempts: 'Too many incorrect attempts. Request a fresh verification code.',
      mismatch: 'Invalid verification code.',
    };
    return jsonResponse({ error: errMap[check.reason || 'mismatch'] }, 400);
  }

  user.isVerifiedEmail = true;
  user.emailVerificationCodeHash = null;
  user.emailVerificationExpiresAt = null;
  user.emailVerificationAttempts = 0;
  const becameFounder = maybeBootstrapFounder(db, user, ctx.adapter.env);

  const sid = `sid_${crypto.randomBytes(16).toString('hex')}`;
  const now = new Date().toISOString();
  db.sessions.push({
    id: sid,
    userId: user.id,
    userAgent: ctx.userAgent.slice(0, 120),
    createdAt: now,
    lastSeenAt: now,
  });
  await ctx.adapter.saveDb(db);
  ctx.setCookies.push(buildSessionSetCookie(sid, ctx));
  const sessionToken = signSessionId(sid, ctx.adapter.env);

  return jsonResponse(
    {
      message: becameFounder
        ? 'Email verified! Server-side Founder role assigned. Please enable 2FA in Profile Security.'
        : 'Email verified and signed in.',
      becameFounder,
      sessionToken,
      user: toPrivateAccount(db, user),
    },
    200,
    ctx.setCookies,
  );
});

register('POST', '/api/auth/forgot-password', async (ctx) => {
  const db = ctx.db;
  if (!checkRateLimit(`forgot:${ctx.clientIp}`, 8, 15 * 60_000)) {
    return jsonResponse({ error: 'Too many recovery requests. Please wait 15 minutes.' }, 429);
  }
  const body = await ctx.bodyJson();
  const email = String(body['email'] || '').trim().toLowerCase();
  if (!email || !email.includes('@')) {
    return jsonResponse({ error: 'Please enter a valid account email address.' }, 400);
  }
  if (!isEmailProviderConfigured(ctx.adapter.env)) {
    return jsonResponse(
      {
        error:
          'Password recovery emails are unavailable until GMAIL_USER + GMAIL_APP_PASSWORD (free Gmail SMTP, no domain needed) or an email API key is configured on the server.',
      },
      503,
    );
  }

  const user = db.users.find((u) => u.email.toLowerCase() === email && Boolean(u.passwordHash));
  if (user && user.accountState !== 'suspended') {
    const rawCode = String(crypto.randomInt(100000, 999999));
    user.passwordResetCodeHash = sha256Hex(rawCode);
    user.passwordResetExpiresAt = new Date(Date.now() + OTP_TTL_MS).toISOString();
    user.passwordResetAttempts = 0;
    addAuditLog(db, user.id, user.username, 'PASSWORD_RECOVERY_REQUESTED', 'user', user.id, 'Issued time-limited password recovery code.');
    await ctx.adapter.saveDb(db);

    const delivery = await sendTransactionalCodeEmail(
      {
        to: user.email,
        subject: 'HopPic account recovery code',
        heading: `Password recovery for @${user.username}`,
        code: rawCode,
        expiresMinutes: 15,
        purposeLine: 'Enter this single-use code to reset your HopPic password.',
      },
      ctx.adapter.env,
    );
    if (!delivery.delivered) {
      return jsonResponse({ error: delivery.error || 'Unable to send recovery email right now.' }, 503);
    }
  }

  return jsonResponse({
    message:
      'If a password-enabled account matches that email, a single-use recovery code (valid 15 minutes) has been sent.',
  });
});

register('POST', '/api/auth/reset-password', async (ctx) => {
  const db = ctx.db;
  if (!checkRateLimit(`reset:${ctx.clientIp}`, 10, 15 * 60_000)) {
    return jsonResponse({ error: 'Too many reset attempts. Please wait 15 minutes.' }, 429);
  }
  const body = await ctx.bodyJson();
  const email = String(body['email'] || '').trim().toLowerCase();
  const code = String(body['code'] || '').replace(/[\s-]+/g, '').trim();
  const newPassword = String(body['newPassword'] || '');

  if (newPassword.length < 8) {
    return jsonResponse({ error: 'New password must be at least 8 characters.' }, 400);
  }
  const user = db.users.find((u) => u.email.toLowerCase() === email);
  if (!user) {
    return jsonResponse({ error: 'Invalid or expired recovery code.' }, 400);
  }

  const check = evaluateOneTimeCodeStatus({
    storedHash: user.passwordResetCodeHash,
    providedHash: sha256Hex(code),
    expiresAt: user.passwordResetExpiresAt,
    attempts: user.passwordResetAttempts,
  });

  if (!check.ok) {
    if (check.reason === 'mismatch') {
      user.passwordResetAttempts += 1;
      if (user.passwordResetAttempts >= 5) {
        user.passwordResetCodeHash = null;
        user.passwordResetExpiresAt = null;
      }
      await ctx.adapter.saveDb(db);
    }
    return jsonResponse(
      {
        error:
          check.reason === 'expired'
            ? 'Recovery code expired. Request a new one.'
            : check.reason === 'too_many_attempts'
            ? 'Too many incorrect attempts. Request a new recovery code.'
            : 'Invalid recovery code.',
      },
      400,
    );
  }

  user.passwordHash = hashPassword(newPassword);
  user.passwordResetCodeHash = null;
  user.passwordResetExpiresAt = null;
  user.passwordResetAttempts = 0;
  user.isVerifiedEmail = true;
  db.sessions = db.sessions.filter((s) => s.userId !== user.id);
  addAuditLog(db, user.id, user.username, 'PASSWORD_RESET_COMPLETED', 'user', user.id, 'Password updated and all prior sessions revoked.');
  await ctx.adapter.saveDb(db);

  return jsonResponse({ message: 'Password updated successfully. Sign in with your new password.' });
});

register('POST', '/api/auth/login', async (ctx) => {
  const db = ctx.db;
  if (!checkRateLimit(`login:${ctx.clientIp}`, 25, 60_000)) {
    return jsonResponse({ error: 'Too many sign-in attempts. Please wait a minute.' }, 429);
  }
  const body = await ctx.bodyJson();
  const identifier = String(body['identifier'] || '').trim().toLowerCase();
  const password = String(body['password'] || '');
  const totpCode = String(body['totpCode'] || '').replace(/[\s-]+/g, '').trim();

  const user = db.users.find(
    (u) => u.email.toLowerCase() === identifier || u.username.toLowerCase() === identifier,
  );
  if (!user || !user.passwordHash || !verifyPassword(password, user.passwordHash)) {
    return jsonResponse(
      {
        error:
          user && !user.passwordHash
            ? 'This account uses Google Sign-In. Click Continue with Google.'
            : 'Invalid credentials.',
      },
      401,
    );
  }
  if (!user.isVerifiedEmail) {
    return jsonResponse(
      {
        error: 'Email verification required before signing in.',
        needsVerification: true,
        email: user.email,
      },
      403,
    );
  }
  if (user.accountState === 'suspended') {
    return jsonResponse({ error: 'This account has been suspended.' }, 403);
  }
  if (user.twoFactorEnabled && user.totpSecret) {
    if (!totpCode) {
      return jsonResponse({ error: '2FA code required.', requires2fa: true }, 403);
    }
    if (!verifyTotpCode(user.totpSecret, totpCode)) {
      return jsonResponse({ error: 'Invalid 2FA authenticator code.', requires2fa: true }, 401);
    }
  }

  const sid = `sid_${crypto.randomBytes(16).toString('hex')}`;
  const now = new Date().toISOString();
  db.sessions.push({
    id: sid,
    userId: user.id,
    userAgent: ctx.userAgent.slice(0, 120),
    createdAt: now,
    lastSeenAt: now,
  });
  user.deactivatedAt = null;
  await ctx.adapter.saveDb(db);
  ctx.setCookies.push(buildSessionSetCookie(sid, ctx));
  const sessionToken = signSessionId(sid, ctx.adapter.env);

  return jsonResponse({ user: toPrivateAccount(db, user), sessionToken }, 200, ctx.setCookies);
});

register('POST', '/api/auth/logout', async (ctx) => {
  if (ctx.currentSessionId) {
    ctx.db.sessions = ctx.db.sessions.filter((s) => s.id !== ctx.currentSessionId);
    await ctx.adapter.saveDb(ctx.db);
  }
  ctx.setCookies.push(buildClearSessionCookie(ctx));
  return jsonResponse({ ok: true }, 200, ctx.setCookies);
});

register('GET', '/api/auth/sessions', (ctx) => {
  const err = requireAuthCheck(ctx);
  if (err) return err;
  const sessions = ctx.db.sessions
    .filter((s) => s.userId === ctx.currentUser!.id)
    .map((s) => ({
      id: s.id,
      userAgent: s.userAgent,
      createdAt: s.createdAt,
      lastSeenAt: s.lastSeenAt,
      isCurrent: s.id === ctx.currentSessionId,
    }));
  return jsonResponse({ sessions });
});

register('POST', '/api/auth/logout-all', async (ctx) => {
  const err = requireAuthCheck(ctx);
  if (err) return err;
  ctx.db.sessions = ctx.db.sessions.filter((s) => s.userId !== ctx.currentUser!.id);
  addAuditLog(ctx.db, ctx.currentUser!.id, ctx.currentUser!.username, 'LOGOUT_ALL_DEVICES', 'user', ctx.currentUser!.id, 'Revoked all active sessions.');
  await ctx.adapter.saveDb(ctx.db);
  ctx.setCookies.push(buildClearSessionCookie(ctx));
  return jsonResponse({ ok: true }, 200, ctx.setCookies);
});

register('POST', '/api/auth/2fa/setup', async (ctx) => {
  const err = requireAuthCheck(ctx);
  if (err) return err;
  const user = ctx.currentUser!;
  const secret = generateTotpSecret();
  user.totpSecret = secret;
  await ctx.adapter.saveDb(ctx.db);
  const otpauthUrl = `otpauth://totp/HopPic:${encodeURIComponent(user.username)}?secret=${secret}&issuer=HopPic`;
  return jsonResponse({ secret, otpauthUrl });
});

register('POST', '/api/auth/2fa/verify', async (ctx) => {
  const err = requireAuthCheck(ctx);
  if (err) return err;
  const user = ctx.currentUser!;
  const body = await ctx.bodyJson();
  const code = String(body['code'] || '').trim();
  if (!user.totpSecret || !verifyTotpCode(user.totpSecret, code)) {
    return jsonResponse({ error: 'Invalid 6-digit authenticator code.' }, 400);
  }
  user.twoFactorEnabled = true;
  addAuditLog(ctx.db, user.id, user.username, 'TWO_FACTOR_ENABLED', 'user', user.id, 'Enabled TOTP 2FA authenticator protection.');
  await ctx.adapter.saveDb(ctx.db);
  return jsonResponse({ user: toPrivateAccount(ctx.db, user) });
});

register('POST', '/api/auth/export-data', (ctx) => {
  const err = requireAuthCheck(ctx);
  if (err) return err;
  const user = ctx.currentUser!;
  return jsonResponse({
    exportedAt: new Date().toISOString(),
    account: toPrivateAccount(ctx.db, user),
    videos: ctx.db.videos.filter((v) => v.creatorId === user.id),
    comments: ctx.db.comments.filter((c) => c.authorId === user.id),
    reportsSubmitted: ctx.db.reports.filter((r) => r.reporterId === user.id),
    storageAssets: ctx.db.mediaAssets.filter((a) => a.ownerId === user.id),
  });
});

register('POST', '/api/auth/delete-account', async (ctx) => {
  const err = requireAuthCheck(ctx);
  if (err) return err;
  const db = ctx.db;
  const user = ctx.currentUser!;
  const body = await ctx.bodyJson();
  const mode = body['mode'] === 'deactivate' ? 'deactivate' : 'schedule_delete';

  if (mode === 'deactivate') {
    user.deactivatedAt = new Date().toISOString();
    addAuditLog(db, user.id, user.username, 'ACCOUNT_DEACTIVATED', 'user', user.id, 'Account temporarily deactivated by owner.');
    await ctx.adapter.saveDb(db);
    return jsonResponse({
      user: toPrivateAccount(db, user),
      message: 'Profile temporarily deactivated and hidden from discovery.',
    });
  }

  const now = new Date().toISOString();
  const scheduled = new Date(Date.now() + 14 * 24 * 60 * 60 * 1000).toISOString();
  user.deletionScheduledAt = scheduled;

  const ownerAssets = db.mediaAssets.filter((a) => a.ownerId === user.id && a.status !== 'deleted');
  const deletionJob: DeletionJobRecord = {
    id: `del_${crypto.randomBytes(6).toString('hex')}`,
    userId: user.id,
    usernameSnapshot: user.username,
    scheduledFor: scheduled,
    status: 'scheduled',
    manifestAssets: ownerAssets.map((a) => ({
      assetId: a.id,
      url: a.url,
      provider: a.provider,
      deleted: false,
    })),
    sessionsRevoked: true,
    createdAt: now,
    updatedAt: now,
  };
  db.deletionJobs.unshift(deletionJob);
  db.sessions = db.sessions.filter((s) => s.userId !== user.id);
  addAuditLog(
    db,
    user.id,
    user.username,
    'ACCOUNT_DELETION_SCHEDULED',
    'user',
    user.id,
    `Scheduled account deletion (14d recovery window), hid profile/videos, revoked sessions, and recorded ${ownerAssets.length} manifest assets.`,
  );
  await ctx.adapter.saveDb(db);
  ctx.setCookies.push(buildClearSessionCookie(ctx));
  return jsonResponse(
    {
      user: null,
      deletionJob,
      message:
        'Account deletion scheduled (14-day recovery window). Profile & videos are hidden immediately and all sessions were revoked.',
    },
    200,
    ctx.setCookies,
  );
});

register('POST', '/api/auth/cancel-deletion', async (ctx) => {
  const err = requireAuthCheck(ctx);
  if (err) return err;
  const user = ctx.currentUser!;
  user.deletionScheduledAt = null;
  for (const job of ctx.db.deletionJobs) {
    if (job.userId === user.id && job.status === 'scheduled') {
      job.status = 'cancelled';
      job.updatedAt = new Date().toISOString();
    }
  }
  addAuditLog(ctx.db, user.id, user.username, 'ACCOUNT_DELETION_CANCELLED', 'user', user.id, 'Owner cancelled scheduled deletion within recovery period.');
  await ctx.adapter.saveDb(ctx.db);
  return jsonResponse({
    user: toPrivateAccount(ctx.db, user),
    message: 'Scheduled deletion cancelled. Your profile and videos are restored.',
  });
});

register('POST', '/api/admin/deletion-jobs/:id/execute', async (ctx) => {
  const err = requireAuthCheck(ctx);
  if (err) return err;
  const db = ctx.db;
  const actor = ctx.currentUser!;
  if (!canPerformModerationEnforcement(actor.role)) {
    return jsonResponse({ error: 'Authorised Moderator or Founder required to execute final deletion.' }, 403);
  }
  const job = db.deletionJobs.find((j) => j.id === ctx.params.id);
  if (!job || job.status === 'cancelled') {
    return jsonResponse({ error: 'Active deletion job not found.' }, 404);
  }

  job.status = 'processing';
  job.updatedAt = new Date().toISOString();

  const user = db.users.find((u) => u.id === job.userId);
  db.videos = db.videos.filter((v) => v.creatorId !== job.userId);
  if (user) {
    user.avatarUrl = '';
    user.bannerUrl = '';
    user.bannerText = '';
    user.bio = '';
    user.displayName = 'Deleted account';
    user.deactivatedAt = new Date().toISOString();
  }

  let allVerifiedDeleted = true;
  for (const entry of job.manifestAssets) {
    if (entry.deleted) continue;
    const cleanup = await queueAssetReplacementCleanup(db, job.userId, entry.url, 'video', 'account_deletion', ctx.adapter);
    if (cleanup?.verifiedDeleted) {
      entry.deleted = true;
    } else {
      allVerifiedDeleted = false;
    }
  }

  for (const m of db.messages) {
    if (m.senderId === job.userId) {
      m.senderName = 'Deleted account';
      m.senderUsername = 'deleted_account';
      m.senderDeletedAccount = true;
    }
  }
  db.sessions = db.sessions.filter((s) => s.userId !== job.userId);

  if (allVerifiedDeleted) job.status = 'completed';
  job.updatedAt = new Date().toISOString();
  addAuditLog(
    db,
    actor.id,
    actor.username,
    'ACCOUNT_DELETION_EXECUTED',
    'deletion_job',
    job.id,
    `Final deletion manifest processed (verifiedComplete=${allVerifiedDeleted}). Retained messages anonymized to "Deleted account".`,
  );
  await ctx.adapter.saveDb(db);
  return jsonResponse({ job });
});

// ============================================================================
// PROFILE, ASSETS, BLOCK & MUTE
// ============================================================================
register('GET', '/api/users/:id/profile', (ctx) => {
  const db = ctx.db;
  const target = db.users.find((u) => u.id === ctx.params.id || u.username === ctx.params.id);
  if (!target || isUserHiddenPublicly(target)) {
    if (!target || ctx.currentUser?.id !== target.id || target.accountState === 'suspended') {
      return jsonResponse({ error: 'Profile not found.' }, 404);
    }
  }

  const limitRaw = Number(ctx.url.searchParams.get('limit'));
  const offsetRaw = Number(ctx.url.searchParams.get('offset'));
  const limit = Number.isFinite(limitRaw) && limitRaw > 0 ? Math.min(100, Math.round(limitRaw)) : 48;
  const offset = Number.isFinite(offsetRaw) && offsetRaw >= 0 ? Math.round(offsetRaw) : 0;

  const allUserVideos = db.videos.filter((v) => {
    if (v.creatorId !== target.id) return false;
    if (ctx.currentUser?.id === target.id) return true;
    if (v.isArchived) return false;
    return v.processingStatus === 'ready' && (v.visibility === 'public' || v.visibility === 'creator_beta');
  });

  const pagedVideos = allUserVideos
    .slice(offset, offset + limit)
    .map((v) => enrichVideo(db, v, ctx.currentUser));

  const savedIds =
    ctx.currentUser?.id === target.id
      ? new Set(db.videoSaves.filter((s) => s.userId === target.id).map((s) => s.videoId))
      : new Set<string>();
  const savedVideos = db.videos
    .filter((v) => savedIds.has(v.id))
    .slice(0, 60)
    .map((v) => enrichVideo(db, v, ctx.currentUser));

  return jsonResponse({
    profile: toPublicUser(db, target),
    viewerFollows: ctx.currentUser
      ? db.follows.some((f) => f.followerId === ctx.currentUser!.id && f.followingId === target.id)
      : false,
    videos: pagedVideos,
    totalVideosCount: allUserVideos.length,
    hasMore: offset + pagedVideos.length < allUserVideos.length,
    savedVideos,
  });
});

register('PATCH', '/api/profile', async (ctx) => {
  const err = requireAuthCheck(ctx);
  if (err) return err;
  const user = ctx.currentUser!;
  const body = await ctx.bodyJson();

  if (
    body['xp'] !== undefined ||
    body['xpTotal'] !== undefined ||
    body['xpLevel'] !== undefined ||
    body['level'] !== undefined ||
    body['achievements'] !== undefined
  ) {
    return jsonResponse(
      { error: 'HopXP balance, level, and achievements are server-authoritative and cannot be modified directly.' },
      403,
    );
  }

  let catalogDirty = false;
  if (typeof body['displayName'] === 'string' && body['displayName'].trim().length >= 1 && body['displayName'].trim().length <= 50) {
    const nextDisplay = body['displayName'].trim();
    if (nextDisplay !== user.displayName) catalogDirty = true;
    user.displayName = nextDisplay;
  }
  if (typeof body['bio'] === 'string' && body['bio'].length <= 300) {
    user.bio = body['bio'].trim();
  }
  if (typeof body['bannerText'] === 'string' && body['bannerText'].length <= 60) {
    user.bannerText = body['bannerText'].trim();
  }
  if (['sapphire', 'charcoal', 'white', 'forest'].includes(String(body['profileTheme']))) {
    user.profileTheme = body['profileTheme'] as StoredUser['profileTheme'];
  }
  if (['system', 'dm_sans'].includes(String(body['profileFont']))) {
    user.profileFont = body['profileFont'] as StoredUser['profileFont'];
  }
  if (['small', 'default', 'large', 'xlarge'].includes(String(body['profileTextSize']))) {
    user.profileTextSize = body['profileTextSize'] as StoredUser['profileTextSize'];
  }
  if (body['profileThemePrimary'] === null || body['profileThemePrimary'] === '') {
    user.profileThemePrimary = null;
  } else if (typeof body['profileThemePrimary'] === 'string' && /^#[0-9a-fA-F]{6}$/.test(body['profileThemePrimary'].trim())) {
    user.profileThemePrimary = body['profileThemePrimary'].trim().toLowerCase();
  }
  if (body['profileThemeAccent'] === null || body['profileThemeAccent'] === '') {
    user.profileThemeAccent = null;
  } else if (typeof body['profileThemeAccent'] === 'string' && /^#[0-9a-fA-F]{6}$/.test(body['profileThemeAccent'].trim())) {
    user.profileThemeAccent = body['profileThemeAccent'].trim().toLowerCase();
  }
  if (typeof body['dataSaverMode'] === 'boolean') user.dataSaverMode = body['dataSaverMode'];
  if (typeof body['reducedMotion'] === 'boolean') user.reducedMotion = body['reducedMotion'];
  if (typeof body['showInboxActivitySummary'] === 'boolean') user.showInboxActivitySummary = body['showInboxActivitySummary'];
  if (typeof body['readReceiptsEnabled'] === 'boolean') user.readReceiptsEnabled = body['readReceiptsEnabled'];
  if (typeof body['typingIndicatorsEnabled'] === 'boolean') user.typingIndicatorsEnabled = body['typingIndicatorsEnabled'];
  if (typeof body['autoArchiveEnabled'] === 'boolean') user.autoArchiveEnabled = body['autoArchiveEnabled'];

  if (user.displayName.trim().length >= 2 && (user.bio.trim().length >= 8 || Boolean(user.avatarUrl))) {
    awardHopXp(ctx.db, {
      userId: user.id,
      ruleKey: 'profile_setup',
      reason: 'Completed HopPic profile setup',
      referenceId: user.id,
      dedupeKey: `profile_setup:${user.id}`,
    });
  } else {
    syncUserAchievements(ctx.db, user.id);
  }
  if (catalogDirty) invalidateCatalogCache();

  await ctx.adapter.saveDb(ctx.db);
  return jsonResponse({ user: toPrivateAccount(ctx.db, user) });
});

register('POST', '/api/profile/assets', async (ctx) => {
  const err = requireAuthCheck(ctx);
  if (err) return err;
  const db = ctx.db;
  const user = ctx.currentUser!;
  const body = await ctx.bodyJson();

  const nextAvatarRaw = typeof body['avatarUrl'] === 'string' ? body['avatarUrl'].trim() : undefined;
  const nextBannerRaw = typeof body['bannerUrl'] === 'string' ? body['bannerUrl'].trim() : undefined;

  const validateAssetUrl = (u: string): boolean => {
    if (!u) return true;
    if (u.startsWith('/uploads/')) return true;
    return sanitizeExternalHttpUrl(u) !== null;
  };

  if (nextAvatarRaw !== undefined && !validateAssetUrl(nextAvatarRaw)) {
    return jsonResponse({ error: 'Avatar URL must be a valid public https:// URL or uploaded asset path.' }, 400);
  }
  if (nextBannerRaw !== undefined && !validateAssetUrl(nextBannerRaw)) {
    return jsonResponse({ error: 'Banner URL must be a valid public https:// URL or uploaded asset path.' }, 400);
  }

  const cleanupResults: CleanupJobRecord[] = [];
  const now = new Date().toISOString();

  if (nextAvatarRaw !== undefined && nextAvatarRaw !== user.avatarUrl) {
    const oldAvatar = user.avatarUrl;
    const normalized = nextAvatarRaw ? toOptimizedCloudinaryUrl(nextAvatarRaw, 'image') : '';
    user.avatarUrl = normalized;
    if (normalized) {
      db.mediaAssets.push({
        id: `ast_${crypto.randomBytes(6).toString('hex')}`,
        ownerId: user.id,
        category: 'images',
        kind: 'avatar',
        url: normalized,
        provider: normalized.startsWith('/uploads/')
          ? 'local_beta'
          : normalized.includes('res.cloudinary.com')
          ? 'cloudinary'
          : normalized.includes('/storage/v1/object/public/')
          ? 'supabase'
          : 'external_url',
        mimeType: 'image/jpeg',
        sizeBytes: 0,
        sha256: sha256Hex(normalized),
        referenceKey: `avatar:${user.id}`,
        status: 'active',
        createdAt: now,
      });
    }
    if (oldAvatar) {
      const job = await queueAssetReplacementCleanup(db, user.id, oldAvatar, 'avatar', 'asset_replaced', ctx.adapter);
      if (job) cleanupResults.push(job);
    }
  }

  if (nextBannerRaw !== undefined && nextBannerRaw !== user.bannerUrl) {
    const oldBanner = user.bannerUrl;
    const normalized = nextBannerRaw ? toOptimizedCloudinaryUrl(nextBannerRaw, 'image') : '';
    user.bannerUrl = normalized;
    if (normalized) {
      db.mediaAssets.push({
        id: `ast_${crypto.randomBytes(6).toString('hex')}`,
        ownerId: user.id,
        category: 'images',
        kind: 'banner',
        url: normalized,
        provider: normalized.startsWith('/uploads/')
          ? 'local_beta'
          : normalized.includes('res.cloudinary.com')
          ? 'cloudinary'
          : normalized.includes('/storage/v1/object/public/')
          ? 'supabase'
          : 'external_url',
        mimeType: 'image/jpeg',
        sizeBytes: 0,
        sha256: sha256Hex(normalized),
        referenceKey: `banner:${user.id}`,
        status: 'active',
        createdAt: now,
      });
    }
    if (oldBanner) {
      const job = await queueAssetReplacementCleanup(db, user.id, oldBanner, 'banner', 'asset_replaced', ctx.adapter);
      if (job) cleanupResults.push(job);
    }
  }

  invalidateCatalogCache();
  await ctx.adapter.saveDb(db);
  return jsonResponse({ user: toPrivateAccount(db, user), cleanupJobs: cleanupResults });
});

register('POST', '/api/profile/assets/upload', async (ctx) => {
  const err = requireAuthCheck(ctx);
  if (err) return err;
  const db = ctx.db;
  const user = ctx.currentUser!;

  let form: FormData;
  try {
    form = await ctx.request.formData();
  } catch {
    return jsonResponse({ error: 'Invalid multipart upload request.' }, 400);
  }

  const slot = form.get('slot') === 'banner' ? 'banner' : 'avatar';
  const fileEntry = form.get('assetFile');
  if (!(fileEntry instanceof File)) {
    return jsonResponse({ error: 'Select a JPEG, PNG, WebP, or animated GIF file.' }, 400);
  }

  const maxSize = 8 * 1024 * 1024;
  const rawBytes = new Uint8Array(await fileEntry.arrayBuffer());
  const guard = validateUploadSignature(rawBytes, fileEntry.type || '', 'animated_profile_media', maxSize);
  if (!guard.ok) {
    return jsonResponse({ error: guard.reason || 'Unsupported image format.' }, 400);
  }

  const ext = guard.detectedType === 'gif' ? 'gif' : guard.detectedType === 'webp' ? 'webp' : guard.detectedType === 'png' ? 'png' : 'jpg';
  const mimeType = ext === 'gif' ? 'image/gif' : ext === 'webp' ? 'image/webp' : ext === 'png' ? 'image/png' : 'image/jpeg';
  const animated = ext === 'gif' || ext === 'webp';
  const fileName = `hoppic_${slot}_${user.id}_${Date.now()}_${crypto.randomBytes(4).toString('hex')}.${ext}`;

  const stored = await storeUploadedMediaBytes({
    bytes: rawBytes,
    mimeType,
    fileName,
    folder: `hoppic/${slot}s`,
    supabaseObjectPath: `${slot}s/${user.id}/${fileName}`,
    resourceType: 'image',
    preserveAnimation: animated,
    ctx,
  });
  if (!stored.ok) {
    return jsonResponse({ error: stored.error }, stored.status);
  }

  const oldUrl = slot === 'avatar' ? user.avatarUrl : user.bannerUrl;
  if (slot === 'avatar') user.avatarUrl = stored.url;
  else user.bannerUrl = stored.url;

  const now = new Date().toISOString();
  db.mediaAssets.unshift({
    id: `ast_${crypto.randomBytes(6).toString('hex')}`,
    ownerId: user.id,
    category: 'images',
    kind: slot,
    url: stored.url,
    provider: stored.provider,
    mimeType,
    sizeBytes: rawBytes.byteLength,
    sha256: sha256Hex(rawBytes),
    referenceKey: `${slot}:${user.id}`,
    status: 'active',
    createdAt: now,
  });

  if (oldUrl && oldUrl !== stored.url) {
    await queueAssetReplacementCleanup(db, user.id, oldUrl, slot, 'asset_replaced', ctx.adapter);
  }
  if (slot === 'avatar' && user.displayName.trim().length >= 2) {
    awardHopXp(db, {
      userId: user.id,
      ruleKey: 'profile_setup',
      reason: 'Uploaded profile picture',
      referenceId: user.id,
      dedupeKey: `profile_setup:${user.id}`,
    });
  }
  invalidateCatalogCache();
  addAuditLog(db, user.id, user.username, 'PROFILE_ASSET_UPLOADED', 'user', user.id, `Updated ${slot}${animated ? ' (Animated)' : ''}.`);
  await ctx.adapter.saveDb(db);
  return jsonResponse({ url: stored.url, slot, animated, user: toPrivateAccount(db, user) }, 201);
});

register('POST', '/api/profile/clear-recommendations', async (ctx) => {
  const err = requireAuthCheck(ctx);
  if (err) return err;
  const user = ctx.currentUser!;
  user.recommendationHistoryCount = 0;
  user.notInterestedVideoIds = [];
  user.notInterestedTags = [];
  user.notInterestedCreatorIds = [];
  if (user.recState) {
    user.recState.dislikedCreatorIds = [];
    user.recState.skippedVideoIds = [];
    user.recState.resetAt = new Date().toISOString();
  }
  await ctx.adapter.saveDb(ctx.db);
  return jsonResponse({ user: toPrivateAccount(ctx.db, user) });
});

register('POST', '/api/users/:id/follow', async (ctx) => {
  const err = requireAuthCheck(ctx);
  if (err) return err;
  const targetId = ctx.params.id;
  if (targetId === ctx.currentUser!.id) {
    return jsonResponse({ error: 'Cannot follow your own account.' }, 400);
  }
  const target = ctx.db.users.find((u) => u.id === targetId && !isUserHiddenPublicly(u));
  if (!target) {
    return jsonResponse({ error: 'Account not found or unavailable.' }, 404);
  }
  if (ctx.currentUser!.blockedUserIds.includes(targetId) || target.blockedUserIds.includes(ctx.currentUser!.id)) {
    return jsonResponse({ error: 'Cannot follow due to account block settings.' }, 403);
  }
  const existingIdx = ctx.db.follows.findIndex(
    (f) => f.followerId === ctx.currentUser!.id && f.followingId === targetId,
  );
  let following = false;
  if (existingIdx >= 0) {
    ctx.db.follows.splice(existingIdx, 1);
  } else {
    ctx.db.follows.push({ followerId: ctx.currentUser!.id, followingId: targetId });
    following = true;
    const isNowMutual = ctx.db.follows.some(
      (f) => f.followerId === targetId && f.followingId === ctx.currentUser!.id,
    );
    if (isNowMutual) {
      const pairKey = [ctx.currentUser!.id, targetId].sort().join(':');
      awardHopXp(ctx.db, {
        userId: ctx.currentUser!.id,
        ruleKey: 'collaboration_action',
        reason: `Became mutual friends with @${target.username}`,
        referenceId: target.id,
        dedupeKey: `mutual:${pairKey}:${ctx.currentUser!.id}`,
      });
      awardHopXp(ctx.db, {
        userId: target.id,
        ruleKey: 'collaboration_action',
        reason: `Became mutual friends with @${ctx.currentUser!.username}`,
        referenceId: ctx.currentUser!.id,
        dedupeKey: `mutual:${pairKey}:${target.id}`,
      });
    }
  }
  syncUserAchievements(ctx.db, ctx.currentUser!.id);
  syncUserAchievements(ctx.db, targetId);
  await ctx.adapter.saveDb(ctx.db);
  return jsonResponse({ following });
});

register('GET', '/api/friends/mutual', (ctx) => {
  const err = requireAuthCheck(ctx);
  if (err) return err;
  const db = ctx.db;
  const me = ctx.currentUser!;
  const q = (ctx.url.searchParams.get('q') || '').trim().toLowerCase();
  const limit = Math.min(60, Math.max(1, Number(ctx.url.searchParams.get('limit')) || 24));
  const offset = Math.max(0, Number(ctx.url.searchParams.get('offset')) || 0);

  const mutualIds = computeMutualFriendIds(db.follows, me.id);
  const matchedFriends: MutualFriendRecord[] = mutualIds
    .map((id) => db.users.find((u) => u.id === id))
    .filter((u): u is StoredUser => {
      if (!u || isUserHiddenPublicly(u)) return false;
      if (me.blockedUserIds.includes(u.id) || u.blockedUserIds.includes(me.id)) return false;
      if (q) {
        return (
          u.displayName.toLowerCase().includes(q) ||
          u.username.toLowerCase().includes(q)
        );
      }
      return true;
    })
    .map((u) => ({
      id: u.id,
      username: u.username,
      displayName: u.displayName,
      avatarUrl: u.avatarUrl || '',
      isOnline: isUserRecentlyOnline(u.lastSeenAt),
      lastSeenAt: u.lastSeenAt || null,
      level: typeof u.xpLevel === 'number' ? u.xpLevel : 1,
      bio: u.bio || '',
      badges: u.badges || [],
    }))
    .sort((a, b) => {
      if (a.isOnline !== b.isOnline) return a.isOnline ? -1 : 1;
      return a.displayName.localeCompare(b.displayName);
    });

  const paged = matchedFriends.slice(offset, offset + limit);
  return jsonResponse({
    friends: paged,
    totalCount: matchedFriends.length,
    hasMore: offset + paged.length < matchedFriends.length,
  });
});

register('POST', '/api/users/:id/block', async (ctx) => {
  const err = requireAuthCheck(ctx);
  if (err) return err;
  const user = ctx.currentUser!;
  const targetId = ctx.params.id;
  if (targetId === user.id) {
    return jsonResponse({ error: 'Cannot block your own account.' }, 400);
  }
  const idx = user.blockedUserIds.indexOf(targetId);
  if (idx >= 0) user.blockedUserIds.splice(idx, 1);
  else user.blockedUserIds.push(targetId);
  await ctx.adapter.saveDb(ctx.db);
  return jsonResponse({ blocked: idx === -1, user: toPrivateAccount(ctx.db, user) });
});

register('POST', '/api/users/:id/mute', async (ctx) => {
  const err = requireAuthCheck(ctx);
  if (err) return err;
  const user = ctx.currentUser!;
  const targetId = ctx.params.id;
  const idx = user.mutedUserIds.indexOf(targetId);
  if (idx >= 0) user.mutedUserIds.splice(idx, 1);
  else user.mutedUserIds.push(targetId);
  await ctx.adapter.saveDb(ctx.db);
  return jsonResponse({ muted: idx === -1, user: toPrivateAccount(ctx.db, user) });
});

register('GET', '/api/profile/safety-lists', (ctx) => {
  const err = requireAuthCheck(ctx);
  if (err) return err;
  const db = ctx.db;
  const user = ctx.currentUser!;
  const blocked = user.blockedUserIds
    .map((id) => db.users.find((u) => u.id === id))
    .filter((u): u is StoredUser => Boolean(u))
    .map((u) => toPublicUser(db, u));
  const muted = user.mutedUserIds
    .map((id) => db.users.find((u) => u.id === id))
    .filter((u): u is StoredUser => Boolean(u))
    .map((u) => toPublicUser(db, u));
  return jsonResponse({ blocked, muted });
});

// ============================================================================
// STORAGE POOL & CREATOR APPLICATIONS
// ============================================================================
register('GET', '/api/storage/summary', (ctx) => {
  const err = requireAuthCheck(ctx);
  if (err) return err;
  const user = ctx.currentUser!;
  const insights = computeAccountStorageInsights({
    ownerId: user.id,
    customQuotaBytes: user.storageQuotaBytes,
    defaultQuotaBytes: DEFAULT_ACCOUNT_QUOTA_BYTES,
    assets: ctx.db.mediaAssets,
    videos: ctx.db.videos,
  });
  return jsonResponse({ insights });
});

register('GET', '/api/storage/packs', (ctx) => {
  const verifiedContributions = (ctx.db.storageContributions || []).filter(
    (c) => c.status === 'verified_paid',
  );
  const communityFundedBytes = verifiedContributions.reduce(
    (sum, c) => sum + (c.platformStorageBytes || 0),
    0,
  );
  const env = ctx.adapter.env;
  const paypalEnabled = isPayPalConfigured(env);
  const paystackEnabled = isPaystackConfigured(env);
  const paystackCurrency = (getEnvVar('PAYSTACK_CURRENCY', env) || 'USD').trim().toUpperCase();
  const kofiEnabled = isKofiConfigured(env);
  const kofiPageUrl = normalizeKofiPageUrl(getEnvVar('KOFI_PAGE_URL', env));
  const stripeEnabled = isStripeConfigured(env);
  const externalCheckoutConfigured = Boolean(getEnvVar('HOPPIC_CHECKOUT_PROVIDER_URL', env));
  const productionBillingConfigured = isAnyProductionBillingSecretConfigured(env);

  const enabledRails: Array<'paypal' | 'paystack' | 'kofi' | 'stripe' | 'external_checkout'> = [];
  if (paypalEnabled) enabledRails.push('paypal');
  if (paystackEnabled) enabledRails.push('paystack');
  if (kofiEnabled) enabledRails.push('kofi');
  if (stripeEnabled) enabledRails.push('stripe');
  if (externalCheckoutConfigured) enabledRails.push('external_checkout');

  return jsonResponse({
    packs: STORAGE_CONTRIBUTION_PACKS,
    benchmarks: EXTERNAL_STORAGE_BENCHMARKS,
    platformPool: {
      quotaBytes: ctx.db.config.storageQuotaBytes,
      usedBytes: ctx.db.config.storageUsedBytes,
      communityFundedBytes,
      contributionsCount: verifiedContributions.length,
    },
    billing: {
      paypalEnabled,
      paystackEnabled,
      paystackCurrency,
      kofiEnabled,
      kofiPageUrl: kofiPageUrl || null,
      stripeEnabled,
      stripeWebhookConfigured: isStripeWebhookConfigured(env),
      externalCheckoutConfigured,
      enabledRails,
      previewMode: !productionBillingConfigured,
    },
    recentContributions: verifiedContributions.slice(0, 8).map((c) => ({
      id: c.id,
      username: c.username,
      packName: c.packName,
      platformStorageBytes: c.platformStorageBytes,
      verifiedAt: c.verifiedAt,
    })),
  });
});

register('POST', '/api/storage/checkout', async (ctx) => {
  const err = requireAuthCheck(ctx);
  if (err) return err;
  const user = ctx.currentUser!;
  if (!checkRateLimit(`storage_checkout:${user.id}`, 10, 60_000)) {
    return jsonResponse({ error: 'Too many checkout attempts. Please wait a minute.' }, 429);
  }

  const body = await ctx.bodyJson();
  const pack = getStorageContributionPack(String(body['packId'] || ''));
  if (!pack) {
    return jsonResponse({ error: 'Unknown storage contribution pack.' }, 400);
  }
  const requestedRail = String(body['paymentRail'] || 'auto').trim();

  const env = ctx.adapter.env;
  const sessionId = `stor_chk_${crypto.randomBytes(8).toString('hex')}`;
  const idempotencyKey = `stor_idem_${crypto.randomBytes(8).toString('hex')}`;
  const contributionId = `sc_${crypto.randomBytes(6).toString('hex')}`;

  const paypalEnabled = isPayPalConfigured(env);
  const paystackEnabled = isPaystackConfigured(env);
  const kofiEnabled = isKofiConfigured(env);
  const kofiPageUrl = normalizeKofiPageUrl(getEnvVar('KOFI_PAGE_URL', env));
  const stripeEnabled = isStripeConfigured(env);
  const externalBase = getEnvVar('HOPPIC_CHECKOUT_PROVIDER_URL', env);

  let billingMode: StorageContributionRecord['billingMode'] = 'preview_hmac';
  if (requestedRail === 'paypal' && paypalEnabled) billingMode = 'paypal';
  else if (requestedRail === 'paystack' && paystackEnabled) billingMode = 'paystack';
  else if (requestedRail === 'kofi' && kofiEnabled) billingMode = 'kofi';
  else if (requestedRail === 'stripe' && stripeEnabled) billingMode = 'stripe';
  else if (requestedRail === 'external_checkout' && externalBase) billingMode = 'external_checkout';
  else if (paypalEnabled) billingMode = 'paypal';
  else if (paystackEnabled) billingMode = 'paystack';
  else if (kofiEnabled) billingMode = 'kofi';
  else if (stripeEnabled) billingMode = 'stripe';
  else if (externalBase) billingMode = 'external_checkout';

  const tx: StorageContributionRecord = {
    id: contributionId,
    userId: user.id,
    username: user.username,
    packId: pack.id,
    packName: pack.name,
    providerSessionId: sessionId,
    stripeCheckoutSessionId: null,
    paypalOrderId: null,
    paystackReference: null,
    paystackExpectedMinor: null,
    paystackCurrency: null,
    kofiClaimCode: null,
    idempotencyKey,
    amountUsdCents: pack.totalUsdCents,
    currency: 'USD',
    platformStorageBytes: pack.platformStorageBytes,
    personalBonusBytes: pack.personalBonusBytes,
    plusDays: pack.plusDays,
    billingMode,
    status: 'pending_checkout',
    createdAt: new Date().toISOString(),
    verifiedAt: null,
  };

  let checkoutUrl: string | null = null;
  const publicBase = resolveServerPublicAppUrl(ctx.requestOrigin, env, ctx.db.config.publicAppUrl);

  if (billingMode === 'paypal') {
    const ppRes = await createPayPalOrder(
      {
        packName: pack.name,
        amountUsdCents: pack.totalUsdCents,
        contributionId,
        idempotencyKey,
        returnUrl: `${publicBase}/?paypal_storage_order=1`,
        cancelUrl: `${publicBase}/?storage_cancelled=1`,
      },
      env,
    );
    if (!ppRes.ok) {
      return jsonResponse({ error: ppRes.error }, 502);
    }
    tx.paypalOrderId = ppRes.orderId;
    checkoutUrl = ppRes.approveUrl;
  } else if (billingMode === 'paystack') {
    const psRes = await initializePaystackCheckout(
      {
        email: user.email,
        reference: sessionId,
        amountUsdCents: pack.totalUsdCents,
        contributionId,
        packId: pack.id,
        userId: user.id,
        callbackUrl: `${publicBase}/?paystack_ref=${encodeURIComponent(sessionId)}`,
      },
      env,
    );
    if (!psRes.ok) {
      return jsonResponse({ error: psRes.error }, 502);
    }
    tx.paystackReference = psRes.reference;
    tx.paystackExpectedMinor = psRes.minorAmount;
    tx.paystackCurrency = psRes.currency;
    checkoutUrl = psRes.authorizationUrl;
  } else if (billingMode === 'kofi') {
    const claimCode = `HP-${contributionId.slice(-6).toUpperCase()}`;
    tx.kofiClaimCode = claimCode;
    checkoutUrl = kofiPageUrl || null;
  } else if (billingMode === 'stripe') {
    const stripeRes = await createStripeCheckoutSession(
      {
        packName: pack.name,
        packDescription: pack.description,
        amountUsdCents: pack.totalUsdCents,
        contributionId,
        sessionId,
        idempotencyKey,
        userId: user.id,
        username: user.username,
        customerEmail: user.email,
        successUrl: `${publicBase}/?storage_session_id={CHECKOUT_SESSION_ID}`,
        cancelUrl: `${publicBase}/?storage_cancelled=1`,
      },
      env,
    );
    if (!stripeRes.ok) {
      return jsonResponse({ error: stripeRes.error }, 502);
    }
    tx.stripeCheckoutSessionId = stripeRes.stripeSessionId;
    checkoutUrl = stripeRes.checkoutUrl;
  } else if (billingMode === 'external_checkout' && externalBase) {
    checkoutUrl = `${externalBase}?session_id=${encodeURIComponent(sessionId)}&pack_id=${encodeURIComponent(pack.id)}`;
  }

  ctx.db.storageContributions.unshift(tx);
  await ctx.adapter.saveDb(ctx.db);

  // Security invariant: never expose an HMAC test signature when production billing secrets exist.
  const previewSignature = !isAnyProductionBillingSecretConfigured(env)
    ? computeStorageContributionHmac(
        `${sessionId}:${idempotencyKey}:${pack.id}:${pack.totalUsdCents}`,
        env,
      )
    : undefined;

  return jsonResponse({
    contributionId: tx.id,
    sessionId,
    stripeCheckoutSessionId: tx.stripeCheckoutSessionId,
    paypalOrderId: tx.paypalOrderId,
    paystackReference: tx.paystackReference,
    paystackExpectedMinor: tx.paystackExpectedMinor,
    paystackCurrency: tx.paystackCurrency,
    kofiClaimCode: tx.kofiClaimCode,
    idempotencyKey,
    packId: pack.id,
    amountUsdCents: pack.totalUsdCents,
    billingMode,
    checkoutUrl,
    previewSignature,
  });
});

register('POST', '/api/storage/webhook', async (ctx) => {
  const body = await ctx.bodyJson();
  const sessionId = String(body['sessionId'] || '').trim();
  const idempotencyKey = String(body['idempotencyKey'] || '').trim();
  const signature = String(ctx.request.headers.get('x-hoppic-signature') || body['signature'] || '').trim();

  if (!sessionId || !idempotencyKey || !signature) {
    return jsonResponse({ error: 'Missing sessionId, idempotencyKey, or cryptographic signature.' }, 400);
  }

  const tx = ctx.db.storageContributions.find(
    (c) => c.providerSessionId === sessionId && c.idempotencyKey === idempotencyKey,
  );
  if (!tx) {
    return jsonResponse({ error: 'Storage contribution checkout session not found.' }, 404);
  }

  const expected = computeStorageContributionHmac(
    `${sessionId}:${idempotencyKey}:${tx.packId}:${tx.amountUsdCents}`,
    ctx.adapter.env,
  );
  if (!timingSafeHexEquals(signature, expected)) {
    return jsonResponse({ error: 'Invalid payment webhook signature.' }, 403);
  }

  const res = fulfillStorageContributionTx(ctx.db, tx);
  if (!res.ok) {
    return jsonResponse({ error: res.error || 'Unable to apply storage contribution.' }, 400);
  }
  await ctx.adapter.saveDb(ctx.db);
  const owner = ctx.db.users.find((u) => u.id === tx.userId);
  return jsonResponse({
    ok: true,
    idempotentReplay: res.alreadyFulfilled,
    user: owner ? toPrivateAccount(ctx.db, owner) : null,
    platformPool: {
      quotaBytes: ctx.db.config.storageQuotaBytes,
      usedBytes: ctx.db.config.storageUsedBytes,
    },
  });
});

register('POST', '/api/storage/verify-session', async (ctx) => {
  const err = requireAuthCheck(ctx);
  if (err) return err;
  const user = ctx.currentUser!;
  const body = await ctx.bodyJson();
  const stripeSessionId = String(body['stripeSessionId'] || '').trim();
  const paypalOrderId = String(body['paypalOrderId'] || '').trim();
  const paystackReference = String(body['paystackReference'] || '').trim();
  const contributionId = String(body['contributionId'] || '').trim();

  let tx: StorageContributionRecord | undefined;
  if (stripeSessionId) {
    tx = ctx.db.storageContributions.find(
      (c) => c.userId === user.id && c.stripeCheckoutSessionId === stripeSessionId,
    );
  } else if (paypalOrderId) {
    tx = ctx.db.storageContributions.find(
      (c) => c.userId === user.id && c.paypalOrderId === paypalOrderId,
    );
  } else if (paystackReference) {
    tx = ctx.db.storageContributions.find(
      (c) => c.userId === user.id && (c.paystackReference === paystackReference || c.providerSessionId === paystackReference),
    );
  } else if (contributionId) {
    tx = ctx.db.storageContributions.find(
      (c) => c.userId === user.id && c.id === contributionId,
    );
  } else {
    return jsonResponse({ error: 'Missing checkout verification identifier.' }, 400);
  }

  if (!tx) {
    return jsonResponse({ error: 'Matching checkout record not found for your account.' }, 404);
  }
  if (tx.status === 'verified_paid') {
    return jsonResponse({
      ok: true,
      idempotentReplay: true,
      user: toPrivateAccount(ctx.db, user),
      platformPool: {
        quotaBytes: ctx.db.config.storageQuotaBytes,
        usedBytes: ctx.db.config.storageUsedBytes,
      },
    });
  }

  if (stripeSessionId) {
    const stripeLookup = await retrieveStripeCheckoutSession(stripeSessionId, ctx.adapter.env);
    if (!stripeLookup.ok) {
      return jsonResponse({ error: stripeLookup.error }, 502);
    }
    if (stripeLookup.paymentStatus !== 'paid') {
      return jsonResponse(
        { error: `Checkout payment status is "${stripeLookup.paymentStatus || 'unpaid'}", not paid.` },
        402,
      );
    }
    if (
      typeof stripeLookup.amountTotal === 'number' &&
      stripeLookup.amountTotal !== tx.amountUsdCents
    ) {
      return jsonResponse({ error: 'Stripe paid amount mismatch.' }, 400);
    }
  } else if (paypalOrderId) {
    const ppLookup = await captureOrVerifyPayPalOrder(paypalOrderId, ctx.adapter.env);
    if (!ppLookup.ok) {
      return jsonResponse({ error: ppLookup.error }, 502);
    }
    if (ppLookup.status.toUpperCase() !== 'COMPLETED') {
      return jsonResponse(
        { error: `PayPal order status is "${ppLookup.status || 'pending'}", not COMPLETED.` },
        402,
      );
    }
    if (
      typeof ppLookup.capturedCents === 'number' &&
      ppLookup.capturedCents < tx.amountUsdCents
    ) {
      return jsonResponse({ error: 'PayPal captured amount does not match expected total.' }, 400);
    }
  } else if (paystackReference) {
    const psLookup = await verifyPaystackTransaction(paystackReference, ctx.adapter.env);
    if (!psLookup.ok) {
      return jsonResponse({ error: psLookup.error }, 502);
    }
    if (psLookup.status.toLowerCase() !== 'success') {
      return jsonResponse(
        { error: `Paystack payment status is "${psLookup.status || 'pending'}", not success.` },
        402,
      );
    }
    const expectedMinor = tx.paystackExpectedMinor ?? tx.amountUsdCents;
    if (typeof psLookup.amountMinor === 'number' && psLookup.amountMinor < expectedMinor) {
      return jsonResponse({ error: 'Paystack paid amount mismatch.' }, 400);
    }
  } else {
    return jsonResponse(
      { error: 'Still waiting for payment webhook confirmation from Ko-fi. Refresh again after completing payment.' },
      202,
    );
  }

  const fulfilled = fulfillStorageContributionTx(ctx.db, tx);
  if (!fulfilled.ok) {
    return jsonResponse({ error: fulfilled.error || 'Fulfillment failed.' }, 400);
  }
  await ctx.adapter.saveDb(ctx.db);
  return jsonResponse({
    ok: true,
    user: toPrivateAccount(ctx.db, user),
    platformPool: {
      quotaBytes: ctx.db.config.storageQuotaBytes,
      usedBytes: ctx.db.config.storageUsedBytes,
    },
  });
});

register('POST', '/api/webhooks/stripe', async (ctx) => {
  const webhookSecret = getEnvVar('STRIPE_WEBHOOK_SECRET', ctx.adapter.env).trim();
  if (!webhookSecret) {
    return jsonResponse({ error: 'STRIPE_WEBHOOK_SECRET is not configured on this server.' }, 503);
  }
  const signatureHeader = ctx.request.headers.get('stripe-signature') || '';
  const rawBody = await ctx.rawBodyText();
  const sigCheck = verifyStripeWebhookSignature({
    rawBody,
    signatureHeader,
    webhookSecret,
  });
  if (!sigCheck.ok) {
    return jsonResponse({ error: sigCheck.reason || 'Invalid Stripe signature.' }, 403);
  }

  let event: {
    type?: string;
    data?: {
      object?: {
        id?: string;
        payment_status?: string;
        amount_total?: number;
        metadata?: Record<string, string>;
      };
    };
  };
  try {
    event = JSON.parse(rawBody);
  } catch {
    return jsonResponse({ error: 'Invalid JSON payload.' }, 400);
  }

  if (event.type !== 'checkout.session.completed') {
    return jsonResponse({ received: true, ignored: true });
  }

  const sessionObj = event.data?.object;
  const stripeSessionId = String(sessionObj?.id || '').trim();
  const paymentStatus = String(sessionObj?.payment_status || '').trim();
  if (paymentStatus !== 'paid') {
    return jsonResponse({ received: true, awaitingPayment: true });
  }

  const meta = sessionObj?.metadata || {};
  const tx = ctx.db.storageContributions.find(
    (c) =>
      (stripeSessionId && c.stripeCheckoutSessionId === stripeSessionId) ||
      (meta.hoppic_session_id && c.providerSessionId === meta.hoppic_session_id),
  );
  if (!tx) {
    return jsonResponse({ received: true, unmatched: true });
  }
  if (typeof sessionObj?.amount_total === 'number' && sessionObj.amount_total !== tx.amountUsdCents) {
    return jsonResponse({ error: 'Paid total does not match expected storage pack price.' }, 400);
  }

  const fulfilled = fulfillStorageContributionTx(ctx.db, tx);
  if (!fulfilled.ok) {
    return jsonResponse({ error: fulfilled.error || 'Fulfillment failed.' }, 400);
  }
  await ctx.adapter.saveDb(ctx.db);
  return jsonResponse({ received: true, fulfilled: true, contributionId: tx.id });
});

register('POST', '/api/webhooks/paystack', async (ctx) => {
  const secretKey = getEnvVar('PAYSTACK_SECRET_KEY', ctx.adapter.env).trim();
  if (!secretKey) {
    return jsonResponse({ error: 'PAYSTACK_SECRET_KEY is not configured.' }, 503);
  }
  const sig = ctx.request.headers.get('x-paystack-signature') || '';
  const rawBody = await ctx.rawBodyText();
  if (!verifyPaystackWebhookSignature({ rawBody, signatureHeader: sig, secretKey })) {
    return jsonResponse({ error: 'Invalid Paystack webhook signature.' }, 403);
  }

  let event: {
    event?: string;
    data?: {
      reference?: string;
      status?: string;
      amount?: number;
      metadata?: Record<string, string>;
    };
  };
  try {
    event = JSON.parse(rawBody);
  } catch {
    return jsonResponse({ error: 'Invalid JSON payload.' }, 400);
  }

  if (event.event !== 'charge.success' || String(event.data?.status || '').toLowerCase() !== 'success') {
    return jsonResponse({ received: true, ignored: true });
  }

  const ref = String(event.data?.reference || '').trim();
  const metaContribId = String(event.data?.metadata?.hoppic_contribution_id || '').trim();
  const tx = ctx.db.storageContributions.find(
    (c) =>
      (ref && (c.paystackReference === ref || c.providerSessionId === ref)) ||
      (metaContribId && c.id === metaContribId),
  );
  if (!tx) {
    return jsonResponse({ received: true, unmatched: true });
  }
  const expectedMinor = tx.paystackExpectedMinor ?? tx.amountUsdCents;
  if (typeof event.data?.amount === 'number' && event.data.amount < expectedMinor) {
    return jsonResponse({ error: 'Paystack paid amount below expected total.' }, 400);
  }

  const fulfilled = fulfillStorageContributionTx(ctx.db, tx);
  if (!fulfilled.ok) {
    return jsonResponse({ error: fulfilled.error || 'Fulfillment failed.' }, 400);
  }
  await ctx.adapter.saveDb(ctx.db);
  return jsonResponse({ received: true, fulfilled: true, contributionId: tx.id });
});

register('POST', '/api/webhooks/paypal', async (ctx) => {
  if (!isPayPalConfigured(ctx.adapter.env)) {
    return jsonResponse({ error: 'PayPal credentials are not configured.' }, 503);
  }
  const rawBody = await ctx.rawBodyText();
  let event: {
    event_type?: string;
    resource?: {
      id?: string;
      custom_id?: string;
      supplementary_data?: { related_ids?: { order_id?: string } };
    };
  };
  try {
    event = JSON.parse(rawBody);
  } catch {
    return jsonResponse({ error: 'Invalid PayPal webhook payload.' }, 400);
  }

  const orderId =
    String(event.resource?.supplementary_data?.related_ids?.order_id || '').trim() ||
    String(event.resource?.id || '').trim();
  if (!orderId) {
    return jsonResponse({ received: true, ignored: true });
  }

  // Always perform authoritative server-to-server verification against PayPal's Orders API
  const verified = await captureOrVerifyPayPalOrder(orderId, ctx.adapter.env);
  if (!verified.ok || verified.status.toUpperCase() !== 'COMPLETED') {
    return jsonResponse({ received: true, awaitingCompletion: true });
  }

  const tx = ctx.db.storageContributions.find(
    (c) =>
      c.paypalOrderId === orderId ||
      (verified.customId && c.id === verified.customId),
  );
  if (!tx) {
    return jsonResponse({ received: true, unmatched: true });
  }
  if (typeof verified.capturedCents === 'number' && verified.capturedCents < tx.amountUsdCents) {
    return jsonResponse({ error: 'PayPal paid amount mismatch.' }, 400);
  }

  const fulfilled = fulfillStorageContributionTx(ctx.db, tx);
  if (!fulfilled.ok) {
    return jsonResponse({ error: fulfilled.error || 'Fulfillment failed.' }, 400);
  }
  await ctx.adapter.saveDb(ctx.db);
  return jsonResponse({ received: true, fulfilled: true, contributionId: tx.id });
});

register('POST', '/api/webhooks/kofi', async (ctx) => {
  const token = getEnvVar('KOFI_VERIFICATION_TOKEN', ctx.adapter.env).trim();
  if (!token) {
    return jsonResponse({ error: 'KOFI_VERIFICATION_TOKEN is not configured.' }, 503);
  }

  const rawBody = await ctx.rawBodyText();
  const params = new URLSearchParams(rawBody);
  const rawData = params.get('data') || rawBody;
  let payload: {
    verification_token?: string;
    email?: string;
    amount?: string;
    currency?: string;
    message?: string;
    is_public?: boolean;
  };
  try {
    payload = JSON.parse(rawData);
  } catch {
    return jsonResponse({ error: 'Invalid Ko-fi webhook payload.' }, 400);
  }

  if (!timingSafeStringEquals(String(payload.verification_token || ''), token)) {
    return jsonResponse({ error: 'Invalid Ko-fi verification token.' }, 403);
  }

  const paidCents = Math.round((Number(payload.amount) || 0) * 100);
  const msgUpper = String(payload.message || '').toUpperCase();
  const kofiEmail = String(payload.email || '').trim().toLowerCase();

  let tx = ctx.db.storageContributions.find(
    (c) =>
      c.status === 'pending_checkout' &&
      c.kofiClaimCode &&
      msgUpper.includes(c.kofiClaimCode.toUpperCase()),
  );
  if (!tx && kofiEmail) {
    const emailUser = ctx.db.users.find((u) => u.email.toLowerCase() === kofiEmail);
    if (emailUser) {
      tx = ctx.db.storageContributions.find(
        (c) => c.status === 'pending_checkout' && c.userId === emailUser.id && paidCents >= c.amountUsdCents,
      );
    }
  }
  if (!tx) {
    return jsonResponse({ received: true, unmatched: true });
  }
  if (paidCents < tx.amountUsdCents) {
    return jsonResponse({ error: 'Ko-fi amount is less than selected storage pack price.' }, 400);
  }

  const fulfilled = fulfillStorageContributionTx(ctx.db, tx);
  if (!fulfilled.ok) {
    return jsonResponse({ error: fulfilled.error || 'Fulfillment failed.' }, 400);
  }
  await ctx.adapter.saveDb(ctx.db);
  return jsonResponse({ received: true, fulfilled: true, contributionId: tx.id });
});

register('POST', '/api/creator/apply', async (ctx) => {
  const err = requireAuthCheck(ctx);
  if (err) return err;
  const db = ctx.db;
  const user = ctx.currentUser!;
  if (user.creatorStatus === 'approved') {
    return jsonResponse({ error: 'Your account is already an approved creator.' }, 400);
  }
  const body = await ctx.bodyJson();
  const portfolioNote = String(body['portfolioNote'] || '').trim();
  const contentFocus = String(body['contentFocus'] || '').trim();
  if (portfolioNote.length < 10 || contentFocus.length < 2) {
    return jsonResponse({ error: 'Please describe your content focus and sample work (min 10 chars).' }, 400);
  }
  user.creatorStatus = 'pending';
  const existing = db.creatorApplications.find((a) => a.userId === user.id && a.status === 'pending');
  if (existing) {
    existing.portfolioNote = portfolioNote;
    existing.contentFocus = contentFocus;
    existing.updatedAt = new Date().toISOString();
  } else {
    db.creatorApplications.unshift({
      id: `app_${crypto.randomBytes(6).toString('hex')}`,
      userId: user.id,
      username: user.username,
      displayName: user.displayName,
      portfolioNote,
      contentFocus,
      status: 'pending',
      reviewedBy: null,
      reviewNote: null,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    });
  }
  addAuditLog(db, user.id, user.username, 'CREATOR_APPLIED', 'user', user.id, 'Submitted Creator Beta application.');
  await ctx.adapter.saveDb(db);
  return jsonResponse({ user: toPrivateAccount(db, user) }, 201);
});

// ============================================================================
// VIDEO FEED, DISCOVER, SOUND LIBRARY, MINE, UPLOAD & EXTERNAL VIDEOS
// ============================================================================
register('GET', '/api/feed', async (ctx) => {
  const db = ctx.db;
  const tab = ctx.url.searchParams.get('tab') || 'for_you';
  const rawQuery = (ctx.url.searchParams.get('q') || '').trim();
  const search = rawQuery.toLowerCase();
  const topicParam = (ctx.url.searchParams.get('topic') || 'All').trim();
  const limitRaw = Number(ctx.url.searchParams.get('limit'));
  const offsetRaw = Number(ctx.url.searchParams.get('offset'));
  const limit = Number.isFinite(limitRaw) && limitRaw > 0 ? Math.min(100, Math.round(limitRaw)) : 40;
  const offset = Number.isFinite(offsetRaw) && offsetRaw >= 0 ? Math.round(offsetRaw) : 0;
  const viewer = ctx.currentUser;

  if (rawQuery) {
    const safety = evaluateSearchQuerySafety(rawQuery, db.searchSafetyConfig);
    if (!safety.allowed) {
      db.searchSafetyStats.totalBlocked += 1;
      if (safety.category) {
        db.searchSafetyStats.byCategory[safety.category] =
          (db.searchSafetyStats.byCategory[safety.category] || 0) + 1;
      }
      db.searchSafetyStats.lastBlockedAt = new Date().toISOString();
      await ctx.adapter.saveDb(db);
      return jsonResponse({
        videos: [],
        totalCount: 0,
        offset,
        limit,
        hasMore: false,
        restricted: true,
        restrictionCategory: safety.category,
        restrictionReason: safety.reason,
        creatorBetaOnlyMode: db.config.creatorBetaOnlyMode,
        publicViewerFeedEnabled: db.config.publicViewerFeedEnabled,
      });
    }
  }

  if (ctx.adapter.runtime === 'node' && db.videos.length < 30 && db.scrapeState.status !== 'completed') {
    await ctx.adapter.runScrapeBatch(db, 40).catch(() => {});
  }

  const detectedRegion = detectCountryFromRequestHeaders(ctx.request.headers, viewer?.countryOverride);
  const regionEval = evaluateRegionRestrictions(detectedRegion.countryCode, db.regionPolicies);

  const eligiblePool = getEligibleFeedVideos(db, viewer).filter((v) => {
    if (v.safetyClass === 'restricted') return false;
    if (v.availabilityStatus === 'broken_embed' || v.availabilityStatus === 'deleted') return false;
    if (regionEval.restrictedCategories.length > 0) {
      const vTopics = extractDiscoveryTopics(v).map((t) => t.toLowerCase());
      if (vTopics.some((t) => regionEval.restrictedCategories.includes(t))) return false;
    }
    return true;
  });

  const followingIds = viewer
    ? new Set(db.follows.filter((f) => f.followerId === viewer.id).map((f) => f.followingId))
    : new Set<string>();

  // Only apply browser-supplied guest excludeIds/deprioritizeTags when signed out
  // so one account's localStorage preferences can never hide videos for another account.
  const excludeIdsParam = viewer
    ? []
    : (ctx.url.searchParams.get('excludeIds') || '')
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean)
        .slice(0, 100);
  const deprioritizeTagsParam = viewer
    ? []
    : (ctx.url.searchParams.get('deprioritizeTags') || '')
        .split(',')
        .map((s) => s.trim().toLowerCase())
        .filter(Boolean)
        .slice(0, 50);
  const rawNotInterestedIds = viewer ? viewer.notInterestedVideoIds || [] : excludeIdsParam;
  let notInterestedVideoIds = rawNotInterestedIds;
  if (viewer && rawNotInterestedIds.length > 0) {
    const idSet = new Set(rawNotInterestedIds);
    const ownHiddenIds = new Set<string>();
    for (let i = 0; i < eligiblePool.length; i += 1) {
      const v = eligiblePool[i];
      if (v.creatorId === viewer.id && idSet.has(v.id)) {
        ownHiddenIds.add(v.id);
      }
    }
    if (ownHiddenIds.size > 0) {
      notInterestedVideoIds = rawNotInterestedIds.filter((id) => !ownHiddenIds.has(id));
    }
  }
  const notInterestedTags = viewer ? viewer.notInterestedTags || [] : deprioritizeTagsParam;
  const pinnedVideoId = (ctx.url.searchParams.get('videoId') || '').trim();

  // Fast O(window) path for large catalogs (10K–100K+ videos) when browsing without a search query
  let totalCount = 0;
  let pageSlice: VideoRecord[] = [];
  if (eligiblePool.length > 1500 && !search && tab !== 'following' && (!topicParam || topicParam === 'All')) {
    const orderedPool = buildBalancedFeedOrder(eligiblePool);
    totalCount = orderedPool.length;
    const windowSize = Math.max(limit * 4, 160);
    const blockStart = Math.floor(offset / windowSize) * windowSize;
    const inBlockOffset = offset - blockStart;
    const rawWindow = orderedPool.slice(blockStart, blockStart + windowSize);
    let candidateWindow = rawWindow;

    if (tab === 'trending') {
      const soundCounts = new Map<string, number>();
      for (const v of candidateWindow) {
        const slug = slugifySoundTitle(v.soundTitle || 'Original Audio');
        soundCounts.set(slug, (soundCounts.get(slug) || 0) + 1);
      }
      candidateWindow = [...candidateWindow].sort((a, b) => {
        const sa = computeViralScore(a, soundCounts.get(slugifySoundTitle(a.soundTitle)) || 1);
        const sb = computeViralScore(b, soundCounts.get(slugifySoundTitle(b.soundTitle)) || 1);
        return sb - sa;
      });
    } else if (tab === 'for_you') {
      const recState = viewer?.recState || createDefaultRecommendationState();
      candidateWindow = rankPersonalizedFeed(candidateWindow, recState, {
        selectedTopic: 'All',
        followingIds,
        maxPerCreatorWindow: 4,
      });
    }

    candidateWindow = filterAndRankFeedVideos(candidateWindow, {
      notInterestedVideoIds,
      notInterestedTags,
    });

    if (candidateWindow.length === 0 && rawWindow.length > 0 && offset === 0) {
      candidateWindow = rawWindow;
    }

    if (pinnedVideoId && offset === 0) {
      const existingIdx = candidateWindow.findIndex((v) => v.id === pinnedVideoId);
      if (existingIdx > 0) {
        const [match] = candidateWindow.splice(existingIdx, 1);
        candidateWindow.unshift(match);
      } else if (existingIdx === -1) {
        const poolMatch = orderedPool.find((v) => v.id === pinnedVideoId);
        if (poolMatch) candidateWindow.unshift(poolMatch);
      }
    }

    pageSlice = candidateWindow.slice(inBlockOffset, inBlockOffset + limit);
  } else {
    let items = [...eligiblePool];

    if (topicParam && topicParam !== 'All') {
      items = items.filter((v) => extractDiscoveryTopics(v).includes(topicParam as DiscoveryTopic));
    }

    if (tab === 'following') {
      items = viewer
        ? items.filter((v) => followingIds.has(v.creatorId) || v.creatorId === viewer.id)
        : [];
    } else if (search) {
      items = items.filter(
        (v) =>
          v.title.toLowerCase().includes(search) ||
          v.caption.toLowerCase().includes(search) ||
          v.soundTitle.toLowerCase().includes(search) ||
          v.creatorUsername.toLowerCase().includes(search) ||
          v.creatorDisplayName.toLowerCase().includes(search) ||
          v.hashtags.some((h) => h.toLowerCase().includes(search)),
      );
    }

    totalCount = items.length;
    const useBlockSlice = totalCount > 1500;
    const blockSize = Math.max(limit * 4, 160);
    const blockStart = Math.floor(offset / blockSize) * blockSize;
    const inBlockOffset = offset - blockStart;
    if (useBlockSlice) {
      const ordered = buildBalancedFeedOrder(items);
      items = ordered.slice(blockStart, blockStart + blockSize);
    }

    if (tab === 'trending') {
      const soundCounts = new Map<string, number>();
      for (const v of items) {
        const slug = slugifySoundTitle(v.soundTitle || 'Original Audio');
        soundCounts.set(slug, (soundCounts.get(slug) || 0) + 1);
      }
      items = [...items].sort((a, b) => {
        const sa = computeViralScore(a, soundCounts.get(slugifySoundTitle(a.soundTitle)) || 1);
        const sb = computeViralScore(b, soundCounts.get(slugifySoundTitle(b.soundTitle)) || 1);
        return sb - sa;
      });
    } else if (tab === 'for_you' && !search) {
      const recState = viewer?.recState || createDefaultRecommendationState();
      items = rankPersonalizedFeed(items, recState, {
        selectedTopic: topicParam as DiscoveryTopic | 'All',
        followingIds,
        maxPerCreatorWindow: 3,
      });
    }

    const preFilterItems = items;
    items = filterAndRankFeedVideos(items, {
      notInterestedVideoIds,
      notInterestedTags,
    });
    if (
      items.length === 0 &&
      preFilterItems.length > 0 &&
      !search &&
      tab !== 'following' &&
      offset === 0
    ) {
      items = preFilterItems;
    }

    if (tab === 'for_you' && !search && (!topicParam || topicParam === 'All') && eligiblePool.length <= 1500) {
      const viewerKey = viewer ? viewer.id : `guest:${sha256Hex(ctx.clientIp).slice(0, 12)}`;
      items = injectOneTimeViralVideos(items, eligiblePool, viewerKey);
    }

    if (pinnedVideoId && offset === 0) {
      const existingIdx = items.findIndex((v) => v.id === pinnedVideoId);
      if (existingIdx > 0) {
        const [match] = items.splice(existingIdx, 1);
        items.unshift(match);
      } else if (existingIdx === -1) {
        const poolMatch = eligiblePool.find((v) => v.id === pinnedVideoId);
        if (poolMatch) {
          items.unshift(poolMatch);
        }
      }
    }

    pageSlice = useBlockSlice ? items.slice(inBlockOffset, inBlockOffset + limit) : items.slice(offset, offset + limit);
  }

  const sponsoredPromo = !search
    ? selectActiveSponsoredPromotion(
        db.promotions || [],
        detectedRegion.countryCode,
        viewer?.ageCategory === 'adult',
        regionEval.activeRestrictions,
      )
    : null;
  const sponsoredVideo = sponsoredPromo
    ? db.videos.find((v) => v.id === sponsoredPromo.videoId)
    : undefined;

  const enrichedPage = pageSlice.map((v) => enrichVideo(db, v, viewer));
  const payload = {
    videos: enrichedPage,
    totalCount,
    offset,
    limit,
    hasMore: offset + pageSlice.length < totalCount,
    restricted: false,
    creatorBetaOnlyMode: db.config.creatorBetaOnlyMode,
    publicViewerFeedEnabled: db.config.publicViewerFeedEnabled,
    region: {
      countryCode: detectedRegion.countryCode,
      countryName: detectedRegion.countryName,
      activeRestrictions: regionEval.activeRestrictions,
    },
    sponsoredPlacement:
      sponsoredPromo && sponsoredVideo
        ? {
            promotion: sponsoredPromo,
            video: enrichVideo(db, sponsoredVideo, viewer),
            label: 'Sponsored',
          }
        : null,
  };
  recordBandwidthTelemetry(JSON.stringify(payload).length);
  return jsonResponse(payload);
});

register('GET', '/api/discover', async (ctx) => {
  const db = ctx.db;
  const query = (ctx.url.searchParams.get('q') || '').trim();
  const topicParam = (ctx.url.searchParams.get('topic') || 'All').trim();
  const modeParam = ctx.url.searchParams.get('mode') === 'edits' ? 'edits' : 'all';
  const editCategoryParam = (ctx.url.searchParams.get('editCategory') || 'All').trim() as EditCategory | 'All';
  const sourceTypeParam = (ctx.url.searchParams.get('sourceType') || 'all').trim() as 'all' | VideoStorageClass;
  const sortParam = (ctx.url.searchParams.get('sort') || 'quality').trim() as
    | 'quality'
    | 'rising'
    | 'recent'
    | 'trending';
  const limitRaw = Number(ctx.url.searchParams.get('limit'));
  const offsetRaw = Number(ctx.url.searchParams.get('offset'));
  const limit = Number.isFinite(limitRaw) && limitRaw > 0 ? Math.min(80, Math.round(limitRaw)) : 36;
  const offset = Number.isFinite(offsetRaw) && offsetRaw >= 0 ? Math.round(offsetRaw) : 0;
  const qLower = query.toLowerCase();
  const viewer = ctx.currentUser;

  if (query) {
    const safety = evaluateSearchQuerySafety(query, db.searchSafetyConfig);
    if (!safety.allowed) {
      db.searchSafetyStats.totalBlocked += 1;
      if (safety.category) {
        db.searchSafetyStats.byCategory[safety.category] =
          (db.searchSafetyStats.byCategory[safety.category] || 0) + 1;
      }
      db.searchSafetyStats.lastBlockedAt = new Date().toISOString();
      await ctx.adapter.saveDb(db);
      return jsonResponse({
        query,
        restricted: true,
        restrictionCategory: safety.category,
        restrictionReason: safety.reason,
        trendingVideos: [],
        trendingSounds: [],
        trendingCreators: [],
        trendingHashtags: [],
        videos: [],
        sounds: [],
        creators: [],
        hashtags: [],
        editCategories: EDIT_CATEGORIES,
        editCategoryCounts: {},
        totalMatchedCount: 0,
        hasMore: false,
      });
    }
  }

  const cacheKey = !viewer
    ? `discover:${modeParam}:${topicParam}:${editCategoryParam}:${sourceTypeParam}:${sortParam}:${offset}:${limit}:${qLower}`
    : null;
  if (cacheKey) {
    const cached = getCatalogCache<Record<string, unknown>>(cacheKey);
    if (cached) {
      recordBandwidthTelemetry(JSON.stringify(cached).length);
      return jsonResponse(cached);
    }
  }

  let eligible = getEligibleFeedVideos(db, viewer).filter(
    (v) => v.safetyClass !== 'restricted' && v.availabilityStatus !== 'broken_embed' && v.availabilityStatus !== 'deleted',
  );
  if (topicParam && topicParam !== 'All') {
    eligible = eligible.filter((v) => extractDiscoveryTopics(v).includes(topicParam as DiscoveryTopic));
  }

  const soundSummaries = buildSoundSummaries(db, eligible);
  const soundCountMap = new Map(soundSummaries.map((s) => [s.slug, s.usesCount]));

  const editCategoryCounts: Record<string, number> = {};
  for (const cat of EDIT_CATEGORIES) editCategoryCounts[cat] = 0;
  for (const v of eligible) {
    const classified = classifyEditCategory(v);
    if (classified.isEdit) {
      editCategoryCounts[classified.editCategory] = (editCategoryCounts[classified.editCategory] || 0) + 1;
    }
  }

  const trendingVideos = [...eligible]
    .sort((a, b) => {
      const sa = computeViralScore(a, soundCountMap.get(slugifySoundTitle(a.soundTitle)) || 1);
      const sb = computeViralScore(b, soundCountMap.get(slugifySoundTitle(b.soundTitle)) || 1);
      return sb - sa;
    })
    .slice(0, 24)
    .map((v) => enrichVideo(db, v, viewer));

  const tagCounts = new Map<string, number>();
  for (const v of eligible) {
    for (const raw of v.hashtags) {
      const clean = raw.trim().toLowerCase();
      if (clean) tagCounts.set(clean, (tagCounts.get(clean) || 0) + 1);
    }
  }
  const allHashtags = Array.from(tagCounts.entries())
    .map(([tag, count]) => ({ tag, count }))
    .sort((a, b) => b.count - a.count);

  const publicCreators = db.users
    .filter((u) => !isUserHiddenPublicly(u) && u.id !== EXTERNAL_SOURCE_ACCOUNT.id)
    .map((u) => toPublicUser(db, u))
    .sort((a, b) => b.followersCount * 5 + b.totalLikesReceived - (a.followersCount * 5 + a.totalLikesReceived));

  let matchedVideoPool: VideoRecord[];
  if (modeParam === 'edits' || (editCategoryParam && editCategoryParam !== 'All')) {
    matchedVideoPool = discoverEdits(eligible, {
      editCategory: editCategoryParam,
      sourceType: sourceTypeParam,
      sort: sortParam,
      query,
    });
  } else {
    let basePool = sourceTypeParam !== 'all'
      ? eligible.filter((v) => resolveVideoStorageClass(v) === sourceTypeParam)
      : eligible;
    if (qLower) {
      basePool = basePool.filter(
        (v) =>
          v.title.toLowerCase().includes(qLower) ||
          v.caption.toLowerCase().includes(qLower) ||
          v.soundTitle.toLowerCase().includes(qLower) ||
          v.creatorUsername.toLowerCase().includes(qLower) ||
          v.creatorDisplayName.toLowerCase().includes(qLower) ||
          (v.editCategory || '').toLowerCase().includes(qLower) ||
          v.hashtags.some((h) => h.toLowerCase().includes(qLower)),
      );
    }
    if (sortParam === 'recent') {
      basePool = [...basePool].sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
    } else if (sortParam === 'rising') {
      basePool = [...basePool].sort(
        (a, b) =>
          (computeEditQualityScore(b).score - computeEditQualityScore(a).score) ||
          ((a.viewsCount || 0) - (b.viewsCount || 0)),
      );
    } else if (sortParam === 'trending') {
      basePool = [...basePool].sort((a, b) => {
        const sa = computeViralScore(a, soundCountMap.get(slugifySoundTitle(a.soundTitle)) || 1);
        const sb = computeViralScore(b, soundCountMap.get(slugifySoundTitle(b.soundTitle)) || 1);
        return sb - sa;
      });
    }
    matchedVideoPool = basePool;
  }

  const pagedVideos = matchedVideoPool
    .slice(offset, offset + limit)
    .map((v) => enrichVideo(db, v, viewer));

  const matchedSounds = qLower
    ? soundSummaries.filter(
        (s) => s.title.toLowerCase().includes(qLower) || s.artistLabel.toLowerCase().includes(qLower),
      )
    : soundSummaries.slice(0, 20);

  const matchedCreators = qLower
    ? publicCreators.filter(
        (u) =>
          u.username.toLowerCase().includes(qLower) ||
          u.displayName.toLowerCase().includes(qLower) ||
          u.bio.toLowerCase().includes(qLower),
      )
    : publicCreators.slice(0, 16);

  const matchedHashtags = qLower
    ? allHashtags.filter((h) => h.tag.includes(qLower.replace(/^#/, '')))
    : allHashtags.slice(0, 16);

  const radarSeedRaw = Number(ctx.url.searchParams.get('radarSeed') || '0');
  const radarSeed = Number.isFinite(radarSeedRaw) && radarSeedRaw >= 0 ? Math.floor(radarSeedRaw) : 0;
  const trendingCategory = (ctx.url.searchParams.get('trendingCategory') || 'All').trim();
  const trendingNow = buildTrendingNowFeed(db, viewer || null, {
    category: trendingCategory,
    page: 1,
    limit: 12,
  });
  const hopRadar = buildHopRadarDiscovery(db, viewer || null, {
    seedOffset: radarSeed,
    limit: 6,
  });
  const publicCollections = (db.collections || [])
    .filter((c) => c.visibility === 'public')
    .map((c) => resolveCollectionForViewer(db, c, viewer || null))
    .filter((c): c is HopCollectionRecord => Boolean(c))
    .slice(0, 12);

  const payload = {
    query,
    mode: modeParam,
    editCategory: editCategoryParam,
    sourceType: sourceTypeParam,
    sort: sortParam,
    restricted: false,
    trendingVideos: trendingVideos.slice(0, 12),
    trendingNowVideos: trendingNow.items,
    trendingNowTotal: trendingNow.total,
    hopRadar,
    publicCollections,
    trendingSounds: soundSummaries.slice(0, 10),
    trendingCreators: publicCreators.slice(0, 10),
    trendingHashtags: allHashtags.slice(0, 12),
    videos: pagedVideos,
    totalMatchedCount: matchedVideoPool.length,
    offset,
    limit,
    hasMore: offset + pagedVideos.length < matchedVideoPool.length,
    editCategories: EDIT_CATEGORIES,
    editCategoryCounts,
    sounds: matchedSounds,
    creators: matchedCreators,
    hashtags: matchedHashtags,
  };

  if (cacheKey && radarSeed === 0 && trendingCategory === 'All') {
    setCatalogCache(cacheKey, payload, 15_000);
  }
  recordBandwidthTelemetry(JSON.stringify(payload).length);
  return jsonResponse(payload);
});

register('GET', '/api/sounds', (ctx) => {
  const q = (ctx.url.searchParams.get('q') || '').trim().toLowerCase();
  const eligible = getEligibleFeedVideos(ctx.db, ctx.currentUser);
  const allSounds = buildSoundSummaries(ctx.db, eligible);
  const sounds = q
    ? allSounds.filter((s) => s.title.toLowerCase().includes(q) || s.artistLabel.toLowerCase().includes(q))
    : allSounds;
  return jsonResponse({ sounds: sounds.slice(0, 80) });
});

register('GET', '/api/sounds/:slug', (ctx) => {
  const slug = ctx.params.slug.toLowerCase().trim();
  const eligible = getEligibleFeedVideos(ctx.db, ctx.currentUser);
  const allSounds = buildSoundSummaries(ctx.db, eligible);
  const matchingVideos = eligible
    .filter((v) => slugifySoundTitle(v.soundTitle || 'Original Audio') === slug)
    .map((v) => enrichVideo(ctx.db, v, ctx.currentUser));

  const sound = allSounds.find((s) => s.slug === slug) || {
    slug,
    title: matchingVideos[0]?.soundTitle || slug.replace(/-/g, ' '),
    artistLabel: matchingVideos[0]?.creatorDisplayName || 'HopPic Sound',
    audioUrl: matchingVideos.find((v) => Boolean(v.externalAudioUrl))?.externalAudioUrl || '',
    usesCount: matchingVideos.length,
    totalViews: matchingVideos.reduce((acc, v) => acc + (v.viewsCount || 0), 0),
    isTrending: false,
    samplePosterUrl: matchingVideos.find((v) => Boolean(v.posterUrl))?.posterUrl || '',
  };

  return jsonResponse({ sound, videos: matchingVideos });
});

register('GET', '/api/videos/mine', (ctx) => {
  const err = requireAuthCheck(ctx);
  if (err) return err;
  const viewer = ctx.currentUser!;
  const mine = ctx.db.videos
    .filter((v) => v.creatorId === viewer.id)
    .map((v) => enrichVideo(ctx.db, v, viewer));
  return jsonResponse({ videos: mine });
});

register('POST', '/api/videos/upload', async (ctx) => {
  const err = requireApprovedCreatorCheck(ctx);
  if (err) return err;
  const db = ctx.db;
  const user = ctx.currentUser!;

  if (db.config.disabledFeatures.uploads) {
    return jsonResponse({ error: 'Video uploads are temporarily paused for maintenance.' }, 503);
  }
  if (!checkRateLimit(`upload:${user.id}`, 12, 60_000)) {
    return jsonResponse({ error: 'Upload rate limit reached. Please wait a minute.' }, 429);
  }

  let form: FormData;
  try {
    form = await ctx.request.formData();
  } catch {
    return jsonResponse({ error: 'Invalid multipart upload request.' }, 400);
  }

  const fileEntry = form.get('videoFile');
  if (!(fileEntry instanceof File)) {
    return jsonResponse({ error: 'Please select a video file (.mp4 or .webm) to upload.' }, 400);
  }

  const maxFileSize = getMaxDirectUploadBytes(ctx.adapter.env);
  if (fileEntry.size > maxFileSize) {
    return jsonResponse(
      { error: `Video file exceeds your active ${Math.round(maxFileSize / (1024 * 1024))} MB upload limit.` },
      413,
    );
  }

  const rawBytes = new Uint8Array(await fileEntry.arrayBuffer());
  const guard = validateUploadSignature(rawBytes, fileEntry.type || '', 'video', maxFileSize);

  const accountInsights = computeAccountStorageInsights({
    ownerId: user.id,
    customQuotaBytes: user.storageQuotaBytes,
    defaultQuotaBytes: DEFAULT_ACCOUNT_QUOTA_BYTES,
    assets: db.mediaAssets,
    videos: db.videos,
  });

  if (!guard.ok) {
    const failureReason = classifyUploadFailureReason({
      fileSizeBytes: rawBytes.byteLength,
      maxFileBytes: maxFileSize,
      accountUsedBytes: accountInsights.usedBytes,
      accountQuotaBytes: accountInsights.accountQuotaBytes,
      serverUsedBytes: db.config.storageUsedBytes,
      serverQuotaBytes: db.config.storageQuotaBytes,
      guardReason: guard.reason,
    });
    addAuditLog(db, user.id, user.username, 'UPLOAD_GUARD_BLOCKED', 'upload', fileEntry.name || 'upload', failureReason);
    await ctx.adapter.saveDb(db);
    return jsonResponse({ error: failureReason }, 400);
  }

  if (accountInsights.usedBytes + rawBytes.byteLength > accountInsights.accountQuotaBytes) {
    const reason = classifyUploadFailureReason({
      fileSizeBytes: rawBytes.byteLength,
      maxFileBytes: maxFileSize,
      accountUsedBytes: accountInsights.usedBytes,
      accountQuotaBytes: accountInsights.accountQuotaBytes,
      serverUsedBytes: db.config.storageUsedBytes,
      serverQuotaBytes: db.config.storageQuotaBytes,
    });
    return jsonResponse({ error: reason }, 507);
  }

  if (db.config.storageUsedBytes + rawBytes.byteLength > db.config.storageQuotaBytes) {
    const reason = classifyUploadFailureReason({
      fileSizeBytes: rawBytes.byteLength,
      maxFileBytes: maxFileSize,
      accountUsedBytes: accountInsights.usedBytes,
      accountQuotaBytes: accountInsights.accountQuotaBytes,
      serverUsedBytes: db.config.storageUsedBytes,
      serverQuotaBytes: db.config.storageQuotaBytes,
    });
    return jsonResponse({ error: reason }, 507);
  }

  const title = String(form.get('title') || '').trim();
  const caption = String(form.get('caption') || '').trim().slice(0, 500);
  const soundTitle = String(form.get('soundTitle') || 'Original Audio').trim().slice(0, 90);
  const textOverlay = String(form.get('textOverlay') || '').trim().slice(0, 90);
  const hashtagsRaw = String(form.get('hashtags') || '');
  const hashtags = hashtagsRaw
    .split(/[\s,]+/)
    .map((t) => t.replace(/^#/, '').trim().toLowerCase())
    .filter(Boolean)
    .slice(0, 8);
  const rawVis = String(form.get('visibility') || 'public');
  const visibility = (['public', 'creator_beta', 'unlisted', 'draft'].includes(rawVis)
    ? rawVis
    : 'public') as VideoRecord['visibility'];
  const trimStartSec = Math.max(0, Number(form.get('trimStartSec')) || 0);
  const trimEndSec = Math.max(trimStartSec + 1, Number(form.get('trimEndSec')) || 15);
  const durationSec = Math.max(1, Number(form.get('durationSec')) || trimEndSec);

  if (!title) {
    return jsonResponse({ error: 'Video title is required.' }, 400);
  }

  const contentHash = sha256Hex(rawBytes);
  const duplicates = findDuplicateAssetsForOwner(db.mediaAssets, user.id, contentHash);
  const ext = guard.detectedType === 'webm' ? 'webm' : 'mp4';
  const mimeType = ext === 'webm' ? 'video/webm' : 'video/mp4';
  const filename = `hoppic_${Date.now()}_${crypto.randomBytes(5).toString('hex')}.${ext}`;

  let videoUrl = '';
  let provider: StorageProviderId = 'local_beta';
  const uploadErrors: string[] = [];

  if (isBunnyConfigured(ctx.adapter.env)) {
    const bunnyRes = await uploadToBunnyStorage(
      {
        objectPath: `videos/${user.id}/${filename}`,
        bytes: rawBytes,
        contentType: mimeType,
      },
      ctx.adapter.env,
    );
    if (bunnyRes.ok) {
      videoUrl = bunnyRes.publicUrl;
      provider = 'bunny';
    } else {
      uploadErrors.push(`Bunny.net: ${bunnyRes.error}`);
    }
  }
  if (!videoUrl && isCloudinaryConfigured(ctx.adapter.env)) {
    const cloudRes = await uploadToCloudinary(
      {
        bytes: rawBytes,
        mimeType,
        fileName: filename,
        folder: 'hoppic/videos',
        resourceType: 'video',
      },
      ctx.adapter.env,
    );
    if (cloudRes.ok) {
      videoUrl = toOptimizedCloudinaryUrl(cloudRes.secureUrl, 'video');
      provider = 'cloudinary';
    } else {
      uploadErrors.push(`Cloudinary: ${cloudRes.error}`);
    }
  }
  if (!videoUrl && isSupabaseConfigured(ctx.adapter.env)) {
    const supaRes = await uploadToSupabaseStorage(
      {
        objectPath: `videos/${user.id}/${filename}`,
        bytes: rawBytes,
        contentType: mimeType,
      },
      ctx.adapter.env,
    );
    if (supaRes.ok) {
      videoUrl = supaRes.publicUrl;
      provider = 'supabase';
    } else {
      uploadErrors.push(`Supabase: ${supaRes.error}`);
    }
  }
  if (!videoUrl && ctx.adapter.saveLocalUpload) {
    videoUrl = await ctx.adapter.saveLocalUpload(filename, rawBytes);
    provider = 'local_beta';
  }
  if (!videoUrl) {
    const hint = formatMissingStorageSecretsHint(ctx.adapter.env);
    return jsonResponse(
      {
        error:
          uploadErrors.length > 0
            ? `Video upload failed across configured storage providers (${uploadErrors.join(' | ')}).`
            : `Video upload storage is not configured on this server. ${hint}`,
      },
      uploadErrors.length > 0 ? 502 : 503,
    );
  }

  const videoId = `vid_${crypto.randomBytes(8).toString('hex')}`;
  const now = new Date().toISOString();

  const rawRights = String(form.get('rightsBasis') || '');
  const requestedRights: RightsBasis =
    rawRights === 'creator_licensed' || rawRights === 'authorised_embed'
      ? rawRights
      : 'original_creator';
  const sanitizedExternalUrl =
    requestedRights === 'authorised_embed'
      ? sanitizeExternalHttpUrl(String(form.get('externalSourceUrl') || ''))
      : null;
  const allowDownloads =
    requestedRights === 'authorised_embed' ? false : form.get('allowDownloads') !== 'false';
  const watermarkIncludeCreator = form.get('watermarkIncludeCreator') !== 'false';
  const rawAllowComments = String(form.get('allowComments') || 'everyone');
  const parsedExternal = sanitizedExternalUrl ? parseExternalSocialVideo(sanitizedExternalUrl) : null;

  const rawFilter = String(form.get('videoFilter') || 'none').trim();
  const videoFilter = VIDEO_FILTERS.some((f) => f.id === rawFilter) ? rawFilter : 'none';
  const isForKids = form.get('isForKids') === 'true';
  const requestedEditCategory = String(form.get('editCategory') || '').trim();
  const explicitEditCat = EDIT_CATEGORIES.includes(requestedEditCategory as EditCategory)
    ? (requestedEditCategory as EditCategory)
    : null;
  const posterUrl = provider === 'cloudinary' && videoUrl.includes('/video/upload/')
    ? videoUrl.replace('/video/upload/', '/video/upload/so_1,f_jpg,q_auto/').replace(/\.(mp4|webm|mov)$/i, '.jpg')
    : '';

  const draftVideo: VideoRecord = {
    id: videoId,
    creatorId: user.id,
    creatorUsername: user.username,
    creatorDisplayName: user.displayName,
    creatorAvatarUrl: user.avatarUrl || '',
    title: title.slice(0, 120),
    caption,
    hashtags,
    soundTitle,
    soundPermittedReuse: form.get('soundPermittedReuse') !== 'false',
    videoUrl,
    posterUrl,
    mimeType,
    fileSizeBytes: rawBytes.byteLength,
    contentHash,
    durationSec,
    trimStartSec,
    trimEndSec,
    textOverlay,
    videoFilter,
    isForKids,
    visibility,
    processingStatus: 'ready',
    rightsBasis: requestedRights,
    sourceAttribution:
      requestedRights === 'authorised_embed'
        ? `External · ${parsedExternal?.platformName || 'External'} · @${user.username}`
        : `Original Upload by @${user.username}`,
    externalSourceUrl: sanitizedExternalUrl,
    externalPlatform: requestedRights === 'authorised_embed' ? parsedExternal?.platformName || 'External' : null,
    externalEmbedUrl: null,
    playbackMode: 'native_video',
    storageClass: 'direct_upload',
    thumbnailStatus: posterUrl ? 'ready' : 'ready',
    allowComments: (['everyone', 'followers', 'off'].includes(rawAllowComments)
      ? rawAllowComments
      : 'everyone') as VideoRecord['allowComments'],
    allowDownloads,
    watermarkIncludeCreator,
    isFeatured: false,
    viralBoostActive: false,
    viralSeenViewerIds: [],
    isArchived: false,
    archivedAt: null,
    likesCount: 0,
    commentsCount: 0,
    repostsCount: 0,
    savesCount: 0,
    downloadsCount: 0,
    viewsCount: 0,
    createdAt: now,
  };

  const classified = classifyEditCategory(draftVideo);
  draftVideo.editCategory = explicitEditCat ?? classified.editCategory;
  draftVideo.isEdit = explicitEditCat !== null || classified.isEdit;
  const seenFingerprints = new Set<string>(
    db.videos.flatMap((v) =>
      [v.contentHash ? `hash:${v.contentHash}` : '', v.externalSourceUrl ? `url:${v.externalSourceUrl.trim().toLowerCase()}` : ''].filter(Boolean),
    ),
  );
  const dupCheck = detectSpamDuplicateCandidate(draftVideo, seenFingerprints);
  draftVideo.duplicateFlagged = dupCheck.isDuplicateCandidate;
  draftVideo.editQualityScore = computeEditQualityScore(draftVideo, { authorVideoCount: 1 }).score;

  const processingJob: VideoProcessingJobRecord = {
    id: `vpj_${crypto.randomBytes(5).toString('hex')}`,
    videoId,
    videoTitle: draftVideo.title,
    creatorId: user.id,
    storageClass: 'direct_upload',
    jobType: 'thumbnail_extract',
    status: 'ready',
    attempts: 1,
    lastError: null,
    createdAt: now,
    updatedAt: now,
  };

  const newVideo = draftVideo;

  const assetRecord: MediaAssetRecord = {
    id: `ast_${crypto.randomBytes(6).toString('hex')}`,
    ownerId: user.id,
    category: 'videos',
    kind: 'video',
    url: videoUrl,
    provider,
    mimeType,
    sizeBytes: rawBytes.byteLength,
    sha256: contentHash,
    referenceKey: `video:${videoId}`,
    status: 'active',
    createdAt: now,
  };

  db.videos.unshift(newVideo);
  db.mediaAssets.unshift(assetRecord);
  db.videoProcessingJobs.unshift(processingJob);
  if (db.videoProcessingJobs.length > 300) db.videoProcessingJobs.length = 300;

  // Optional Video Reply attribution link (Segment 6)
  const rawReplyToId = String(form.get('replyToVideoId') || '').trim();
  if (rawReplyToId) {
    const parentVid = db.videos.find((v) => v.id === rawReplyToId && !v.isArchived);
    const parentCreator = parentVid ? db.users.find((u) => u.id === parentVid.creatorId) : null;
    if (
      parentVid &&
      parentVid.visibility === 'public' &&
      parentVid.allowComments !== 'off' &&
      !isBlockedBetween(user, parentCreator)
    ) {
      newVideo.replyToVideoId = parentVid.id;
      newVideo.replyToSnapshot = {
        videoId: parentVid.id,
        title: parentVid.title,
        creatorId: parentVid.creatorId,
        creatorUsername: parentVid.creatorUsername,
        creatorDisplayName: parentVid.creatorDisplayName,
      };
    }
  }

  // Optional Interactive Poll attachment (Segment 4)
  const rawPollJson = String(form.get('pollJson') || '').trim();
  if (rawPollJson) {
    try {
      const parsedPoll = JSON.parse(rawPollJson) as {
        postType?: string;
        question?: string;
        options?: string[];
        allowVoteChange?: boolean;
        showResultsBeforeVote?: boolean;
        closesInHours?: number | null;
      };
      const q = String(parsedPoll.question || '').trim().slice(0, 140);
      const opts = Array.isArray(parsedPoll.options)
        ? parsedPoll.options.map((o) => String(o || '').trim().slice(0, 60)).filter(Boolean).slice(0, 4)
        : [];
      if (q.length >= 4 && opts.length >= 2) {
        if (!Array.isArray(db.interactivePolls)) db.interactivePolls = [];
        const closesHours = typeof parsedPoll.closesInHours === 'number' && parsedPoll.closesInHours > 0
          ? Math.min(336, parsedPoll.closesInHours)
          : null;
        const pollRec: InteractivePollRecord = {
          id: `poll_${crypto.randomBytes(6).toString('hex')}`,
          videoId: newVideo.id,
          creatorId: user.id,
          postType: parsedPoll.postType === 'quiz' ? 'quiz' : 'poll',
          question: q,
          options: opts.map((label, idx) => ({
            id: `opt_${idx + 1}`,
            label,
            votesCount: 0,
            pct: 0,
          })),
          allowVoteChange: Boolean(parsedPoll.allowVoteChange),
          showResultsBeforeVote: parsedPoll.showResultsBeforeVote !== false,
          closesAt: closesHours ? new Date(Date.now() + closesHours * 3_600_000).toISOString() : null,
          isClosed: false,
          totalVotes: 0,
          viewerVotedOptionId: null,
          createdAt: now,
        };
        db.interactivePolls.unshift(pollRec);
      }
    } catch {
      // Ignore malformed optional poll JSON
    }
  }

  // Optional Creator Question / Community Prompt (Segment 4)
  const rawPromptText = String(form.get('promptText') || '').trim().slice(0, 180);
  if (rawPromptText.length >= 4) {
    const promptType = form.get('promptType') === 'prompt' ? 'prompt' : 'question';
    const promptObj: CreatorPromptQuestion = {
      postType: promptType,
      promptText: rawPromptText,
      allowReplies: newVideo.allowComments !== 'off',
    };
    newVideo.creatorPrompt = promptObj;
  }

  // Optional Collaborator Invite (Segment 6)
  const rawCollabUsername = String(form.get('collaboratorUsername') || '').trim().replace(/^@/, '').toLowerCase();
  if (rawCollabUsername) {
    const invitee = db.users.find(
      (u) => u.username.toLowerCase() === rawCollabUsername && u.id !== user.id && u.accountState !== 'suspended',
    );
    if (invitee && !isBlockedBetween(user, invitee)) {
      if (!Array.isArray(db.collaborationInvites)) db.collaborationInvites = [];
      const inv: CollaborationInviteRecord = {
        id: `col_${crypto.randomBytes(6).toString('hex')}`,
        inviterId: user.id,
        inviterUsername: user.username,
        inviterDisplayName: user.displayName,
        inviterAvatarUrl: user.avatarUrl || '',
        inviteeId: invitee.id,
        inviteeUsername: invitee.username,
        inviteeDisplayName: invitee.displayName,
        inviteeAvatarUrl: invitee.avatarUrl || '',
        targetType: 'video',
        targetId: newVideo.id,
        targetTitle: newVideo.title,
        roleLabel: String(form.get('collaboratorRole') || 'Co-Creator').trim().slice(0, 32) || 'Co-Creator',
        status: 'pending',
        createdAt: now,
        respondedAt: null,
      };
      db.collaborationInvites.unshift(inv);
      const prefs = invitee.notificationPrefs || createDefaultNotificationPreferences();
      if (prefs.collaborationInvites) {
        pushActivityEntry(db, {
          userId: invitee.id,
          kind: 'collaboration_invite',
          title: `@${user.username} invited you to collaborate`,
          detail: `"${newVideo.title}" (${inv.roleLabel})`,
          targetId: inv.id,
        });
      }
    }
  }

  // Optional HopChallenge submission on publish (Segment 5)
  const rawChallengeId = String(form.get('challengeId') || '').trim();
  if (rawChallengeId && Array.isArray(db.challenges)) {
    const ch = db.challenges.find((c) => c.id === rawChallengeId);
    if (ch && computeChallengeStatus(ch) === 'active' && newVideo.visibility === 'public') {
      if (!Array.isArray(db.challengeEntries)) db.challengeEntries = [];
      const entry: HopChallengeEntry = {
        id: `che_${crypto.randomBytes(6).toString('hex')}`,
        challengeId: ch.id,
        videoId: newVideo.id,
        creatorId: user.id,
        creatorUsername: user.username,
        creatorDisplayName: user.displayName,
        creatorAvatarUrl: user.avatarUrl || '',
        videoTitle: newVideo.title,
        videoPosterUrl: newVideo.posterUrl,
        videoUrl: newVideo.videoUrl,
        note: caption.slice(0, 180),
        votesCount: 0,
        createdAt: now,
      };
      db.challengeEntries.unshift(entry);
      newVideo.challengeId = ch.id;
      awardHopXp(db, {
        userId: user.id,
        ruleKey: 'challenge_participation',
        reason: `Joined challenge "${ch.title}"`,
        referenceId: ch.id,
        dedupeKey: `challenge_submit:${ch.id}:${user.id}`,
        customXpDelta: Math.min(150, Math.max(25, ch.rewardXp || 50)),
      });
    }
  }

  invalidateCatalogCache();
  recordUserActivity(db, user.id, 'video_upload', `Published "${newVideo.title}"`, `Sound: ${newVideo.soundTitle}`, newVideo.id);
  awardHopXp(db, {
    userId: user.id,
    ruleKey: 'video_upload',
    reason: `Published original edit "${newVideo.title}"`,
    referenceId: newVideo.id,
    dedupeKey: `video_upload:${newVideo.id}`,
  });
  recordDailyStreakActivity(db, user.id, 'video_upload');
  if (newVideo.editCategory && newVideo.hashtags.length > 0) {
    awardHopXp(db, {
      userId: user.id,
      ruleKey: 'challenge_participation',
      reason: `Submitted categorized edit in ${newVideo.editCategory}`,
      referenceId: newVideo.id,
      dedupeKey: `challenge_edit:${newVideo.id}`,
    });
  }
  addAuditLog(
    db,
    user.id,
    user.username,
    'VIDEO_UPLOADED',
    'video',
    newVideo.id,
    `Uploaded ${ext.toUpperCase()} (${Math.round(rawBytes.byteLength / 1024)} KB) via ${provider}`,
  );
  await ctx.adapter.saveDb(db);

  return jsonResponse(
    {
      video: enrichVideo(db, newVideo, user),
      duplicateHashDetected: duplicates.length > 0 || dupCheck.isDuplicateCandidate,
      processingJob,
    },
    201,
  );
});

register('POST', '/api/videos/external-inspect', async (ctx) => {
  const err = requireApprovedCreatorCheck(ctx);
  if (err) return err;
  const user = ctx.currentUser!;
  if (!checkRateLimit(`ext_inspect:${user.id}`, 25, 60_000)) {
    return jsonResponse({ error: 'Too many URL lookups. Please wait a minute.' }, 429);
  }
  const body = await ctx.bodyJson();
  const rawUrl = String(body['url'] || '').trim();
  const metadata = await inspectExternalVideoSource(rawUrl);
  if (!metadata) {
    return jsonResponse(
      {
        error: 'Enter a valid public HTTPS video link (YouTube, TikTok, Vimeo, Instagram, Dailymotion, or direct MP4/WebM).',
      },
      400,
    );
  }
  return jsonResponse({ metadata });
});

register('POST', '/api/videos/external', async (ctx) => {
  const err = requireApprovedCreatorCheck(ctx);
  if (err) return err;
  const db = ctx.db;
  const user = ctx.currentUser!;
  if (db.config.disabledFeatures.uploads) {
    return jsonResponse({ error: 'Video publishing is temporarily paused for maintenance.' }, 503);
  }
  if (!checkRateLimit(`upload:${user.id}`, 15, 60_000)) {
    return jsonResponse({ error: 'Publishing rate limit reached. Please wait a minute.' }, 429);
  }

  const body = await ctx.bodyJson();
  const rawUrl = String(body['externalSourceUrl'] || '').trim();
  const parsed = parseExternalSocialVideo(rawUrl);
  if (!parsed.valid || !parsed.sourceUrl) {
    return jsonResponse(
      { error: 'Enter a valid public HTTPS video URL from an external social media app or direct MP4/WebM.' },
      400,
    );
  }

  let inspectedTitle = String(body['title'] || '').trim().slice(0, 120);
  let posterUrl = sanitizeExternalHttpUrl(String(body['posterUrl'] || '')) || parsed.fallbackPosterUrl || '';
  let directVideoUrl = sanitizeExternalHttpUrl(String(body['directVideoUrl'] || '')) || parsed.directVideoUrl || '';
  let embedUrl = parsed.embedUrl;
  let playbackMode = parsed.playbackMode;
  let platformName = String(body['platformName'] || '').trim().slice(0, 40) || parsed.platformName;
  let creatorHandle = String(body['creatorHandle'] || '').trim().slice(0, 60);
  let durationSec = Math.max(1, Number(body['durationSec']) || 30);

  if (!inspectedTitle || !posterUrl || (!directVideoUrl && !embedUrl)) {
    const metadata = await inspectExternalVideoSource(parsed.sourceUrl);
    if (metadata) {
      if (!inspectedTitle) inspectedTitle = metadata.originalTitle;
      if (!posterUrl) posterUrl = metadata.posterUrl;
      if (!directVideoUrl && metadata.directVideoUrl) directVideoUrl = metadata.directVideoUrl;
      if (metadata.playbackMode === 'native_video' && directVideoUrl) {
        playbackMode = 'native_video';
        embedUrl = null;
      } else if (!embedUrl && metadata.embedUrl) {
        embedUrl = metadata.embedUrl;
        playbackMode = metadata.playbackMode;
      }
      platformName = metadata.platformName || platformName;
      if (!creatorHandle && metadata.creatorHandle) creatorHandle = metadata.creatorHandle;
      if (metadata.durationSec > 0) durationSec = metadata.durationSec;
    }
  }

  if (directVideoUrl && /\.(mp4|webm|m4v)(\?|$)/i.test(directVideoUrl)) {
    playbackMode = 'native_video';
    embedUrl = null;
  } else if (embedUrl) {
    playbackMode = 'upgraded_embed';
  } else {
    playbackMode = 'poster_link';
  }

  const finalTitle = (inspectedTitle || `${platformName} Video`).trim().slice(0, 120);
  const caption = String(body['caption'] || '').trim().slice(0, 500);
  const textOverlay = String(body['textOverlay'] || '').trim().slice(0, 90);
  const soundTitle = String(
    body['soundTitle'] || (creatorHandle ? `${platformName} · ${creatorHandle}` : `${platformName} Audio`),
  )
    .trim()
    .slice(0, 90);
  const hashtagsRaw = String(body['hashtags'] || '');
  const hashtags = hashtagsRaw
    .split(/[\s,]+/)
    .map((t) => t.replace(/^#/, '').trim().toLowerCase())
    .filter(Boolean)
    .slice(0, 8);
  const visibility = (['public', 'creator_beta', 'unlisted', 'draft'].includes(String(body['visibility']))
    ? body['visibility']
    : 'public') as VideoRecord['visibility'];
  const allowComments = (['everyone', 'followers', 'off'].includes(String(body['allowComments']))
    ? body['allowComments']
    : 'everyone') as VideoRecord['allowComments'];

  const videoId = `vid_${crypto.randomBytes(8).toString('hex')}`;
  const now = new Date().toISOString();

  const rawFilterExt = String(body['videoFilter'] || 'none').trim();
  const videoFilter = VIDEO_FILTERS.some((f) => f.id === rawFilterExt) ? rawFilterExt : 'none';
  const isForKids = body['isForKids'] === true;
  const requestedEditCategory = String(body['editCategory'] || '').trim();
  const explicitEditCat = EDIT_CATEGORIES.includes(requestedEditCategory as EditCategory)
    ? (requestedEditCategory as EditCategory)
    : null;

  const newVideo: VideoRecord = {
    id: videoId,
    creatorId: user.id,
    creatorUsername: user.username,
    creatorDisplayName: user.displayName,
    creatorAvatarUrl: user.avatarUrl || '',
    title: finalTitle,
    caption,
    hashtags,
    soundTitle,
    soundPermittedReuse: false,
    videoUrl: directVideoUrl,
    posterUrl,
    mimeType: directVideoUrl.endsWith('.webm') ? 'video/webm' : 'video/mp4',
    fileSizeBytes: 0,
    durationSec,
    trimStartSec: 0,
    trimEndSec: durationSec,
    textOverlay,
    videoFilter,
    isForKids,
    visibility,
    processingStatus: 'ready',
    rightsBasis: 'authorised_embed',
    sourceAttribution: creatorHandle ? `External · ${platformName} (${creatorHandle})` : `External · ${platformName}`,
    externalSourceUrl: parsed.sourceUrl,
    externalPlatform: platformName,
    externalEmbedUrl: embedUrl,
    playbackMode,
    storageClass: 'external_index',
    thumbnailStatus: posterUrl ? 'ready' : 'pending',
    allowComments,
    allowDownloads: false,
    watermarkIncludeCreator: false,
    isFeatured: false,
    viralBoostActive: false,
    viralSeenViewerIds: [],
    isArchived: false,
    archivedAt: null,
    likesCount: 0,
    commentsCount: 0,
    repostsCount: 0,
    savesCount: 0,
    downloadsCount: 0,
    viewsCount: 0,
    createdAt: now,
  };

  const classifiedExt = classifyEditCategory(newVideo);
  newVideo.editCategory = explicitEditCat ?? classifiedExt.editCategory;
  newVideo.isEdit = explicitEditCat !== null || classifiedExt.isEdit;
  newVideo.editQualityScore = computeEditQualityScore(newVideo).score;
  const seenUrls = new Set<string>(
    db.videos.map((v) => (v.externalSourceUrl ? `url:${v.externalSourceUrl.trim().toLowerCase()}` : '')).filter(Boolean),
  );
  newVideo.duplicateFlagged = detectSpamDuplicateCandidate(newVideo, seenUrls).isDuplicateCandidate;

  db.videoProcessingJobs.unshift({
    id: `vpj_${crypto.randomBytes(5).toString('hex')}`,
    videoId,
    videoTitle: finalTitle,
    creatorId: user.id,
    storageClass: 'external_index',
    jobType: 'external_refresh',
    status: posterUrl ? 'ready' : 'failed',
    attempts: 1,
    lastError: posterUrl ? null : 'External provider did not supply a preview poster thumbnail.',
    createdAt: now,
    updatedAt: now,
  });

  db.videos.unshift(newVideo);
  invalidateCatalogCache();
  recordUserActivity(db, user.id, 'video_upload', `Published External "${finalTitle}"`, `Source: ${platformName}`, newVideo.id);
  addAuditLog(
    db,
    user.id,
    user.username,
    'VIDEO_EXTERNAL_IMPORTED',
    'video',
    newVideo.id,
    `Published External (${platformName}) "${finalTitle}" [${playbackMode}]`,
  );
  await ctx.adapter.saveDb(db);

  return jsonResponse({ video: enrichVideo(db, newVideo, user) }, 201);
});

register('POST', '/api/videos/:id/archive', async (ctx) => {
  const err = requireAuthCheck(ctx);
  if (err) return err;
  const video = ctx.db.videos.find((v) => v.id === ctx.params.id);
  if (!video) return jsonResponse({ error: 'Video not found.' }, 404);
  if (video.creatorId !== ctx.currentUser!.id && ctx.currentUser!.role !== 'founder') {
    return jsonResponse({ error: 'Only the creator can archive or restore their video.' }, 403);
  }
  video.isArchived = !video.isArchived;
  video.archivedAt = video.isArchived ? new Date().toISOString() : null;
  addAuditLog(
    ctx.db,
    ctx.currentUser!.id,
    ctx.currentUser!.username,
    video.isArchived ? 'VIDEO_ARCHIVED' : 'VIDEO_RESTORED',
    'video',
    video.id,
    `${video.isArchived ? 'Archived' : 'Restored'} "${video.title}" (discovery visibility updated).`,
  );
  invalidateCatalogCache();
  await ctx.adapter.saveDb(ctx.db);
  return jsonResponse({ video: enrichVideo(ctx.db, video, ctx.currentUser) });
});

register('PATCH', '/api/videos/:id', async (ctx) => {
  const err = requireAuthCheck(ctx);
  if (err) return err;
  const video = ctx.db.videos.find((v) => v.id === ctx.params.id);
  if (!video) return jsonResponse({ error: 'Video not found.' }, 404);
  if (video.creatorId !== ctx.currentUser!.id && ctx.currentUser!.role !== 'founder') {
    return jsonResponse({ error: 'You can only edit your own videos.' }, 403);
  }
  const body = await ctx.bodyJson();
  if (typeof body['title'] === 'string' && body['title'].trim()) video.title = body['title'].trim().slice(0, 120);
  if (typeof body['caption'] === 'string') video.caption = body['caption'].trim().slice(0, 500);
  if (typeof body['textOverlay'] === 'string') video.textOverlay = body['textOverlay'].trim().slice(0, 90);
  if (['public', 'creator_beta', 'unlisted', 'draft'].includes(String(body['visibility']))) {
    video.visibility = body['visibility'] as VideoRecord['visibility'];
  }
  if (['everyone', 'followers', 'off'].includes(String(body['allowComments']))) {
    video.allowComments = body['allowComments'] as VideoRecord['allowComments'];
  }
  if (typeof body['allowDownloads'] === 'boolean') {
    video.allowDownloads = video.rightsBasis === 'authorised_embed' ? false : body['allowDownloads'];
  }
  if (typeof body['watermarkIncludeCreator'] === 'boolean') {
    video.watermarkIncludeCreator = body['watermarkIncludeCreator'];
  }
  if (typeof body['isFeatured'] === 'boolean') video.isFeatured = body['isFeatured'];
  invalidateCatalogCache();
  await ctx.adapter.saveDb(ctx.db);
  return jsonResponse({ video: enrichVideo(ctx.db, video, ctx.currentUser) });
});

register('GET', '/api/videos/:id/download', async (ctx) => {
  const db = ctx.db;
  const viewer = ctx.currentUser;
  const video = db.videos.find((v) => v.id === ctx.params.id);
  if (!video) return jsonResponse({ error: 'Video not found.' }, 404);

  const creator = db.users.find((u) => u.id === video.creatorId);
  const isOwner = Boolean(viewer && viewer.id === video.creatorId);
  if (!isOwner && isUserHiddenPublicly(creator)) return jsonResponse({ error: 'Video not available.' }, 404);
  if (!isOwner && video.isArchived) return jsonResponse({ error: 'Archived videos cannot be downloaded.' }, 403);
  if (!isOwner && viewer?.blockedUserIds.includes(video.creatorId)) {
    return jsonResponse({ error: 'Video unavailable due to account block settings.' }, 403);
  }
  if (video.visibility === 'creator_beta' && !viewer) {
    return jsonResponse({ error: 'Sign in required to download this video.' }, 401);
  }

  const policy = canDownloadHopPicVideo(video, viewer?.id || null);
  if (!policy.allowed) {
    return jsonResponse({ error: policy.reason || 'Downloads are disabled for this video.' }, 403);
  }

  const ext = video.mimeType === 'video/webm' ? 'webm' : 'mp4';
  const slugTitle =
    video.title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 40) || 'hoppic-video';
  const downloadName = `${slugTitle}-hoppic-${video.creatorUsername}.${ext}`;

  if (video.videoUrl.startsWith('/uploads/')) {
    if (!ctx.adapter.readLocalUpload) {
      return jsonResponse({ error: 'Local upload file unavailable in this runtime.' }, 404);
    }
    const fileData = await ctx.adapter.readLocalUpload(video.videoUrl.slice('/uploads/'.length));
    if (!fileData) return jsonResponse({ error: 'Video file not found on server.' }, 404);
    video.downloadsCount = (video.downloadsCount || 0) + 1;
    await ctx.adapter.saveDb(db);
    const bodyCopy = new Uint8Array(fileData.bytes.byteLength);
    bodyCopy.set(fileData.bytes);
    return new Response(bodyCopy, {
      status: 200,
      headers: {
        'Content-Type': video.mimeType || 'video/mp4',
        'Content-Length': String(fileData.size),
        'Content-Disposition': `attachment; filename="${downloadName}"`,
        'X-HopPic-Watermark': formatDownloadWatermarkLabel(video),
        'Cache-Control': 'no-store',
      },
    });
  }

  const safeCloudUrl = sanitizeExternalHttpUrl(video.videoUrl);
  if (!safeCloudUrl) {
    return jsonResponse({ error: 'Hosted HopPic video source is unavailable for download.' }, 400);
  }

  try {
    const upstream = await fetch(safeCloudUrl);
    if (!upstream.ok || !upstream.body) {
      return jsonResponse({ error: 'Unable to stream hosted video right now.' }, 502);
    }
    video.downloadsCount = (video.downloadsCount || 0) + 1;
    await ctx.adapter.saveDb(db);
    const headers = new Headers({
      'Content-Type': video.mimeType || upstream.headers.get('content-type') || 'video/mp4',
      'Content-Disposition': `attachment; filename="${downloadName}"`,
      'X-HopPic-Watermark': formatDownloadWatermarkLabel(video),
      'Cache-Control': 'no-store',
    });
    const cl = upstream.headers.get('content-length');
    if (cl) headers.set('Content-Length', cl);
    return new Response(upstream.body, { status: 200, headers });
  } catch {
    return jsonResponse({ error: 'Unable to fetch hosted video file.' }, 502);
  }
});

register('POST', '/api/videos/:id/not-interested', async (ctx) => {
  const video = ctx.db.videos.find((v) => v.id === ctx.params.id);
  if (!video) return jsonResponse({ error: 'Video not found.' }, 404);
  if (ctx.currentUser && video.creatorId === ctx.currentUser.id) {
    return jsonResponse({ error: 'You cannot mark your own video as Not interested.' }, 400);
  }
  const hiddenTags: string[] = [];
  if (ctx.currentUser) {
    const user = ctx.currentUser;
    if (!Array.isArray(user.notInterestedVideoIds)) user.notInterestedVideoIds = [];
    if (!Array.isArray(user.notInterestedTags)) user.notInterestedTags = [];
    if (!user.notInterestedVideoIds.includes(video.id)) {
      user.notInterestedVideoIds.unshift(video.id);
      if (user.notInterestedVideoIds.length > 200) user.notInterestedVideoIds.length = 200;
    }
    const BROAD_CATEGORY_TAGS = new Set([
      'meme', 'funny', 'viral', 'trending', 'clips', 'explore',
      'animeedit', 'movieedit', 'edit', 'educational', 'science', 'explained',
    ]);
    for (const tag of video.hashtags) {
      const clean = tag.trim().toLowerCase();
      if (!clean || BROAD_CATEGORY_TAGS.has(clean)) continue;
      hiddenTags.push(clean);
      if (!user.notInterestedTags.includes(clean)) user.notInterestedTags.unshift(clean);
    }
    if (user.notInterestedTags.length > 60) user.notInterestedTags.length = 60;
    await ctx.adapter.saveDb(ctx.db);
  }
  return jsonResponse({ ok: true, hiddenVideoId: video.id, hiddenTags });
});

register('DELETE', '/api/videos/:id/not-interested', async (ctx) => {
  const videoId = ctx.params.id;
  if (!videoId) return jsonResponse({ error: 'Missing video ID.' }, 400);
  const video = ctx.db.videos.find((v) => v.id === videoId);
  if (ctx.currentUser) {
    const user = ctx.currentUser;
    user.notInterestedVideoIds = (user.notInterestedVideoIds || []).filter((id) => id !== videoId);
    if (video) {
      const tagSet = new Set((video.hashtags || []).map((t) => t.trim().toLowerCase()));
      user.notInterestedTags = (user.notInterestedTags || []).filter((t) => !tagSet.has(t.toLowerCase()));
      user.notInterestedCreatorIds = (user.notInterestedCreatorIds || []).filter((id) => id !== video.creatorId);
      if (user.recState) {
        user.recState.skippedVideoIds = (user.recState.skippedVideoIds || []).filter((id) => id !== videoId);
        user.recState.dislikedCreatorIds = (user.recState.dislikedCreatorIds || []).filter(
          (id) => id !== video.creatorId,
        );
      }
    } else if (user.recState) {
      user.recState.skippedVideoIds = (user.recState.skippedVideoIds || []).filter((id) => id !== videoId);
    }
    await ctx.adapter.saveDb(ctx.db);
    return jsonResponse({
      ok: true,
      restoredVideoId: videoId,
      user: toPrivateAccount(ctx.db, user),
    });
  }
  return jsonResponse({ ok: true, restoredVideoId: videoId });
});

register('DELETE', '/api/videos/:id', async (ctx) => {
  const err = requireAuthCheck(ctx);
  if (err) return err;
  const db = ctx.db;
  const idx = db.videos.findIndex((v) => v.id === ctx.params.id);
  if (idx === -1) return jsonResponse({ error: 'Video not found.' }, 404);
  const video = db.videos[idx];
  if (video.creatorId !== ctx.currentUser!.id && !canPerformModerationEnforcement(ctx.currentUser!.role)) {
    return jsonResponse({ error: 'Forbidden.' }, 403);
  }
  db.videos.splice(idx, 1);
  db.comments = db.comments.filter((c) => c.videoId !== video.id);
  if (video.videoUrl && video.rightsBasis !== 'authorised_embed') {
    await queueAssetReplacementCleanup(db, video.creatorId, video.videoUrl, 'video', 'orphaned', ctx.adapter);
  }
  addAuditLog(db, ctx.currentUser!.id, ctx.currentUser!.username, 'VIDEO_DELETED', 'video', video.id, `Deleted video "${video.title}"`);
  invalidateCatalogCache();
  await ctx.adapter.saveDb(db);
  return jsonResponse({ ok: true });
});

register('POST', '/api/videos/:id/view', async (ctx) => {
  const video = ctx.db.videos.find((v) => v.id === ctx.params.id);
  if (!video) return jsonResponse({ error: 'Video not found.' }, 404);
  const viewerKey = ctx.currentUser
    ? `u:${ctx.currentUser.id}`
    : `g:${sha256Hex(ctx.clientIp).slice(0, 12)}`;
  if (!ctx.db.videoViews || typeof ctx.db.videoViews !== 'object') {
    ctx.db.videoViews = {};
  }
  const viewKey = `${video.id}:${viewerKey}`;
  const nowMs = Date.now();
  const counted = shouldCountVideoView(ctx.db.videoViews[viewKey], nowMs);

  if (counted) {
    video.viewsCount += 1;
    ctx.db.videoViews[viewKey] = new Date(nowMs).toISOString();
    // Bound map size safely by dropping entries older than 7 days
    const keys = Object.keys(ctx.db.videoViews);
    if (keys.length > 15_000) {
      const cutoff = nowMs - 7 * 86_400_000;
      for (const k of keys) {
        const ts = Date.parse(ctx.db.videoViews[k] || '');
        if (!Number.isFinite(ts) || ts < cutoff) {
          delete ctx.db.videoViews[k];
        }
      }
    }
    if (video.viralBoostActive) {
      const viralViewerKey = ctx.currentUser ? ctx.currentUser.id : viewerKey;
      if (!Array.isArray(video.viralSeenViewerIds)) video.viralSeenViewerIds = [];
      if (!video.viralSeenViewerIds.includes(viralViewerKey)) {
        video.viralSeenViewerIds.push(viralViewerKey);
        if (video.viralSeenViewerIds.length > 5000) {
          video.viralSeenViewerIds = video.viralSeenViewerIds.slice(-4000);
        }
      }
    }
    let coinsAwarded = 0;
    if (ctx.currentUser) {
      ctx.currentUser.recommendationHistoryCount += 1;
      recordWrappedWatchEvent(ctx.db, ctx.currentUser, video, 0, true);
      const reward = applyUniqueVideoWatchReward({
        hopCoins: ctx.currentUser.hopCoins,
        watchRewardProgress: ctx.currentUser.watchRewardProgress,
        totalUniqueVideosWatched: ctx.currentUser.totalUniqueVideosWatched,
      });
      ctx.currentUser.hopCoins = reward.hopCoins;
      ctx.currentUser.watchRewardProgress = reward.watchRewardProgress;
      ctx.currentUser.totalUniqueVideosWatched = reward.totalUniqueVideosWatched;
      coinsAwarded = reward.coinsAwarded;
    }
    await ctx.adapter.saveDb(ctx.db);
    return jsonResponse({
      viewsCount: video.viewsCount,
      counted,
      hopCoinsAwarded: coinsAwarded,
      hopCoins: ctx.currentUser ? ctx.currentUser.hopCoins : undefined,
      watchRewardProgress: ctx.currentUser ? ctx.currentUser.watchRewardProgress : undefined,
      user: ctx.currentUser ? toPrivateAccount(ctx.db, ctx.currentUser) : undefined,
    });
  }
  return jsonResponse({ viewsCount: video.viewsCount, counted, hopCoinsAwarded: 0 });
});

register('POST', '/api/videos/:id/make-viral', async (ctx) => {
  const err = requireAuthCheck(ctx);
  if (err) return err;
  const actor = ctx.currentUser!;
  if (!canTeamPushViralVideo(actor.role, actor.teams)) {
    return jsonResponse({ error: 'Authorised staff or Creator Relations role required to push a video globally.' }, 403);
  }
  const video = ctx.db.videos.find((v) => v.id === ctx.params.id);
  if (!video) return jsonResponse({ error: 'Video not found.' }, 404);
  const body = await ctx.bodyJson();
  const deactivate = body['deactivate'] === true;
  if (deactivate) {
    video.viralBoostActive = false;
  } else {
    video.viralBoostActive = true;
    video.viralBoostByUserId = actor.id;
    video.viralBoostAt = new Date().toISOString();
    video.viralSeenViewerIds = [];
  }
  addAuditLog(
    ctx.db,
    actor.id,
    actor.username,
    video.viralBoostActive ? 'VIRAL_PUSH_ACTIVATED' : 'VIRAL_PUSH_CLEARED',
    'video',
    video.id,
    `${video.viralBoostActive ? 'Activated one-time global Viral push' : 'Cleared Viral push'} on "${video.title}".`,
  );
  invalidateCatalogCache();
  await ctx.adapter.saveDb(ctx.db);
  return jsonResponse({ video: enrichVideo(ctx.db, video, actor) });
});

register('POST', '/api/videos/:id/like', async (ctx) => {
  const err = requireAuthCheck(ctx);
  if (err) return err;
  const video = ctx.db.videos.find((v) => v.id === ctx.params.id);
  if (!video) return jsonResponse({ error: 'Video not found.' }, 404);
  const idx = ctx.db.videoLikes.findIndex((l) => l.videoId === video.id && l.userId === ctx.currentUser!.id);
  if (idx >= 0) {
    ctx.db.videoLikes.splice(idx, 1);
  } else {
    ctx.db.videoLikes.push({ userId: ctx.currentUser!.id, videoId: video.id });
    recordQuestCounter(ctx.db, ctx.currentUser!, 'reactions', 1);
    recordDailyStreakActivity(ctx.db, ctx.currentUser!.id, 'video_like');
    recordUserActivity(ctx.db, ctx.currentUser!.id, 'video_like', `Liked "${video.title}"`, `@${video.creatorUsername}`, video.id);
    // Genuine engagement XP for creator (excluding self-likes & duplicate toggle spam)
    if (video.creatorId !== ctx.currentUser!.id && video.rightsBasis !== 'authorised_embed') {
      awardHopXp(ctx.db, {
        userId: video.creatorId,
        ruleKey: 'genuine_like_received',
        reason: `@${ctx.currentUser!.username} liked "${video.title}"`,
        referenceId: video.id,
        dedupeKey: `like_received:${video.id}:${ctx.currentUser!.id}`,
      });
    }
    if (video.creatorId !== ctx.currentUser!.id) {
      publishRealtimeToUsers([video.creatorId], {
        type: 'like_received',
        payload: {
          videoId: video.id,
          videoTitle: video.title,
          fromUserId: ctx.currentUser!.id,
          fromUsername: ctx.currentUser!.username,
          fromDisplayName: ctx.currentUser!.displayName,
          fromAvatarUrl: ctx.currentUser!.avatarUrl || '',
          createdAt: new Date().toISOString(),
        },
      });
    }
  }
  syncUserAchievements(ctx.db, video.creatorId);
  await ctx.adapter.saveDb(ctx.db);
  return jsonResponse({
    video: enrichVideo(ctx.db, video, ctx.currentUser),
    user: toPrivateAccount(ctx.db, ctx.currentUser!),
  });
});

register('POST', '/api/videos/:id/save', async (ctx) => {
  const err = requireAuthCheck(ctx);
  if (err) return err;
  const video = ctx.db.videos.find((v) => v.id === ctx.params.id);
  if (!video) return jsonResponse({ error: 'Video not found.' }, 404);
  const idx = ctx.db.videoSaves.findIndex((s) => s.videoId === video.id && s.userId === ctx.currentUser!.id);
  if (idx >= 0) {
    ctx.db.videoSaves.splice(idx, 1);
  } else {
    ctx.db.videoSaves.push({ userId: ctx.currentUser!.id, videoId: video.id, collection: 'Saved' });
    recordQuestCounter(ctx.db, ctx.currentUser!, 'saves', 1);
    recordUserActivity(ctx.db, ctx.currentUser!.id, 'video_save', `Saved "${video.title}"`, `@${video.creatorUsername}`, video.id);
  }
  await ctx.adapter.saveDb(ctx.db);
  return jsonResponse({
    video: enrichVideo(ctx.db, video, ctx.currentUser),
    user: toPrivateAccount(ctx.db, ctx.currentUser!),
  });
});

register('POST', '/api/videos/:id/repost', async (ctx) => {
  const err = requireAuthCheck(ctx);
  if (err) return err;
  const video = ctx.db.videos.find((v) => v.id === ctx.params.id);
  if (!video) return jsonResponse({ error: 'Video not found.' }, 404);
  const idx = ctx.db.videoReposts.findIndex((r) => r.videoId === video.id && r.userId === ctx.currentUser!.id);
  if (idx >= 0) ctx.db.videoReposts.splice(idx, 1);
  else ctx.db.videoReposts.push({ userId: ctx.currentUser!.id, videoId: video.id });
  await ctx.adapter.saveDb(ctx.db);
  return jsonResponse({ video: enrichVideo(ctx.db, video, ctx.currentUser) });
});

// ============================================================================
// CONVERSATION (COMMENTS)
// ============================================================================
register('GET', '/api/videos/:id/comments', (ctx) => {
  const viewer = ctx.currentUser;
  const list = ctx.db.comments
    .filter((c) => c.videoId === ctx.params.id)
    .map((c) => {
      const author = ctx.db.users.find((u) => u.id === c.authorId);
      return {
        ...c,
        authorUsername: author?.username || c.authorUsername,
        authorDisplayName: author?.displayName || c.authorDisplayName,
        authorAvatarUrl: author ? author.avatarUrl || '' : c.authorAvatarUrl || '',
        likesCount: ctx.db.commentLikes.filter((l) => l.commentId === c.id).length,
        viewerHasLiked: viewer
          ? ctx.db.commentLikes.some((l) => l.commentId === c.id && l.userId === viewer.id)
          : false,
      };
    });
  return jsonResponse({ comments: list });
});

register('POST', '/api/videos/:id/comments', async (ctx) => {
  const err = requireAuthCheck(ctx);
  if (err) return err;
  const db = ctx.db;
  if (db.config.disabledFeatures.comments) {
    return jsonResponse({ error: 'Comments are temporarily disabled by HopPic Shield maintenance.' }, 503);
  }
  const user = ctx.currentUser!;
  if (user.accountState === 'limited') {
    return jsonResponse({ error: 'Commenting is temporarily limited on this account.' }, 403);
  }
  const video = db.videos.find((v) => v.id === ctx.params.id);
  if (!video) return jsonResponse({ error: 'Video not found.' }, 404);
  if (video.allowComments === 'off') {
    return jsonResponse({ error: 'Creator has turned off comments for this video.' }, 403);
  }

  const reqBody = await ctx.bodyJson();
  const rawTextBody = String(reqBody['body'] || '').trim();
  const parentId = reqBody['parentId'] ? String(reqBody['parentId']) : null;
  const attachmentMime = reqBody['attachmentMime'] ? String(reqBody['attachmentMime']) : null;
  const rawImageUrl = reqBody['imageAttachmentUrl'] ? String(reqBody['imageAttachmentUrl']).trim() : null;
  const acknowledgeSecretWarning = reqBody['acknowledgeSecretWarning'] === true;

  if (!rawTextBody && !rawImageUrl) {
    return jsonResponse({ error: 'Enter a comment or attach an image/GIF.' }, 400);
  }
  if (rawTextBody.length > 600) {
    return jsonResponse({ error: 'Comment must be 1 to 600 characters.' }, 400);
  }
  if (!validateCommentAttachmentMime(attachmentMime)) {
    return jsonResponse({ error: 'Video attachments are not permitted in comments. Only images and GIFs are allowed.' }, 400);
  }

  let safeAttachmentUrl: string | null = null;
  if (rawImageUrl) {
    safeAttachmentUrl = sanitizeExternalHttpUrl(rawImageUrl);
    if (!safeAttachmentUrl) {
      return jsonResponse({ error: 'Comment attachment must be a valid public HTTPS image or GIF URL.' }, 400);
    }
  }
  const body = rawTextBody || (attachmentMime === 'image/gif' ? '' : '');

  const scan = scanForSecrets(body);
  if (scan.hasPotentialSecret && !acknowledgeSecretWarning) {
    return jsonResponse(
      {
        secretWarning: true,
        findings: scan.findings,
        error: 'Possible credential or API key detected in your comment.',
      },
      409,
    );
  }

  const comment = {
    id: `cmt_${crypto.randomBytes(6).toString('hex')}`,
    videoId: video.id,
    authorId: user.id,
    authorUsername: user.username,
    authorDisplayName: user.displayName,
    authorAvatarUrl: user.avatarUrl || '',
    parentId,
    body,
    imageAttachmentUrl: safeAttachmentUrl,
    isCreatorPick: false,
    likesCount: 0,
    createdAt: new Date().toISOString(),
  };
  db.comments.unshift(comment);
  recordQuestCounter(db, user, 'comments', 1);
  recordUserActivity(db, user.id, 'comment', `Commented on "${video.title}"`, body.slice(0, 90), video.id);
  if (video.creatorId !== user.id && isConstructiveCommentBody(body)) {
    awardHopXp(db, {
      userId: user.id,
      ruleKey: 'constructive_comment',
      reason: `Constructive comment on "${video.title}"`,
      referenceId: video.id,
      dedupeKey: `comment:${video.id}:${user.id}`,
    });
    recordDailyStreakActivity(db, user.id, 'constructive_comment');
    awardDailyPetChatBonus(db, user, 'comment');
  }
  await ctx.adapter.saveDb(db);
  return jsonResponse({ comment, user: toPrivateAccount(db, user) }, 201);
});

register('POST', '/api/comments/:id/like', async (ctx) => {
  const err = requireAuthCheck(ctx);
  if (err) return err;
  const comment = ctx.db.comments.find((c) => c.id === ctx.params.id);
  if (!comment) return jsonResponse({ error: 'Comment not found.' }, 404);
  const idx = ctx.db.commentLikes.findIndex((l) => l.commentId === comment.id && l.userId === ctx.currentUser!.id);
  if (idx >= 0) ctx.db.commentLikes.splice(idx, 1);
  else ctx.db.commentLikes.push({ userId: ctx.currentUser!.id, commentId: comment.id });
  await ctx.adapter.saveDb(ctx.db);
  return jsonResponse({ ok: true });
});

register('POST', '/api/comments/:id/pin', async (ctx) => {
  const err = requireAuthCheck(ctx);
  if (err) return err;
  const comment = ctx.db.comments.find((c) => c.id === ctx.params.id);
  if (!comment) return jsonResponse({ error: 'Comment not found.' }, 404);
  const video = ctx.db.videos.find((v) => v.id === comment.videoId);
  if (!video || video.creatorId !== ctx.currentUser!.id) {
    return jsonResponse({ error: 'Only the video creator can pin Creator Picks.' }, 403);
  }
  if (!comment.isCreatorPick) {
    const pinnedCount = ctx.db.comments.filter((c) => c.videoId === video.id && c.isCreatorPick).length;
    if (pinnedCount >= 3) {
      return jsonResponse({ error: 'Maximum of 3 Creator Picks per video reached.' }, 400);
    }
    comment.isCreatorPick = true;
  } else {
    comment.isCreatorPick = false;
  }
  await ctx.adapter.saveDb(ctx.db);
  return jsonResponse({ isCreatorPick: comment.isCreatorPick });
});

// ============================================================================
// GROUPS, AGE SAFETY & HYPE PROMOS
// ============================================================================
register('GET', '/api/groups', (ctx) => {
  const db = ctx.db;
  const viewer = ctx.currentUser;
  const groups = db.groups
    .filter((g) => {
      if (g.isPublic) return true;
      if (!viewer) return false;
      return db.groupMemberships.some((m) => m.groupId === g.id && m.userId === viewer.id);
    })
    .map((g) => {
      const membership = viewer ? db.groupMemberships.find((m) => m.groupId === g.id && m.userId === viewer.id) : null;
      const memberCount = db.groupMemberships.filter((m) => m.groupId === g.id).length;
      const perks = calculateCommunityPerkLevel({ memberCount, createdAt: g.createdAt || null });
      return {
        ...g,
        coverUrl: g.coverUrl || g.bannerUrl || '',
        roomChatEnabled: g.roomChatEnabled !== false,
        memberCount,
        level: calculateGroupLevel(g.hypePoints || 0),
        perkLevel: perks.level,
        ageDays: perks.ageDays,
        ageWeeks: perks.ageWeeks,
        maxStorageBytes: perks.tier.storagePoolBytes,
        maxUploadFileBytes: perks.tier.maxUploadFileBytes,
        discoverable: Boolean(g.discoverable && hasCommunityPerk(perks, 'discoverable')),
        viewerJoined: Boolean(membership),
        viewerRole: membership ? membership.role : null,
      };
    });
  const visibleGroupIds = new Set(groups.map((g) => g.id));
  const events = db.events
    .filter((e) => visibleGroupIds.has(e.groupId))
    .map((e) => buildRoomEventPayload(db, e, viewer?.id || null));
  return jsonResponse({ groups, events });
});

register('POST', '/api/groups', async (ctx) => {
  const err = requireAuthCheck(ctx);
  if (err) return err;
  const db = ctx.db;
  if (db.config.disabledFeatures.groups) {
    return jsonResponse({ error: 'Community creation is temporarily paused by HopPic Shield maintenance.' }, 503);
  }
  const user = ctx.currentUser!;
  const body = await ctx.bodyJson();
  const name = String(body['name'] || '').trim();
  const description = String(body['description'] || '').trim();
  const category = String(body['category'] || 'General').trim();
  const ageCategory: AgeCategory = body['ageCategory'] === 'adult' ? 'adult' : 'teen';
  const isPublic = body['isPublic'] !== false;
  const coverUrl = sanitizeExternalHttpUrl(String(body['coverUrl'] || '')) || '';

  if (name.length < 3 || name.length > 60) {
    return jsonResponse({ error: 'Group name must be 3 to 60 characters.' }, 400);
  }
  if (!canAccessGroupAgeCategory(user.ageCategory, ageCategory)) {
    return jsonResponse({ error: 'You are not eligible to create an 18+ community.' }, 403);
  }

  const slug = `${name.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 40)}-${crypto.randomBytes(2).toString('hex')}`;
  const group = {
    id: `grp_${crypto.randomBytes(6).toString('hex')}`,
    name,
    slug,
    description: description || 'Community space on HopPic.',
    category: category || 'General',
    isPublic,
    ageCategory,
    bannerUrl: coverUrl,
    coverUrl,
    creatorId: user.id,
    creatorUsername: user.username,
    roomChatEnabled: true,
    level: 0,
    hypePoints: 0,
    memberCount: 1,
    maxMembers: 250,
    createdAt: new Date().toISOString(),
    discoverable: false,
    rules: [
      'Share only footage you filmed or hold written rights to post.',
      'Keep conversations respectful.',
    ],
    sectionsOrder: ['chat', 'showcase', 'events', 'featured', 'leaderboard', 'activity'] as Array<
      'chat' | 'showcase' | 'events' | 'leaderboard' | 'featured' | 'activity'
    >,
  };

  db.groups.unshift(group);
  db.groupMemberships.push({ groupId: group.id, userId: user.id, role: 'Owner' });
  awardHopXp(db, {
    userId: user.id,
    ruleKey: 'community_join',
    reason: `Created community "${group.name}"`,
    referenceId: group.id,
    dedupeKey: `group_join:${group.id}:${user.id}`,
  });
  recordDailyStreakActivity(db, user.id, 'community_created');
  addAuditLog(db, user.id, user.username, 'GROUP_CREATED', 'group', group.id, `Created group "${group.name}".`);
  await ctx.adapter.saveDb(db);
  return jsonResponse({ group: { ...group, viewerJoined: true, viewerRole: 'Owner' as const } }, 201);
});

register('POST', '/api/groups/:id/events', async (ctx) => {
  const err = requireAuthCheck(ctx);
  if (err) return err;
  const db = ctx.db;
  const user = ctx.currentUser!;
  const group = db.groups.find((g) => g.id === ctx.params.id);
  if (!group) return jsonResponse({ error: 'Group not found.' }, 404);

  const membership = db.groupMemberships.find((m) => m.groupId === group.id && m.userId === user.id);
  const isStaff = hasStaffConsoleAccess(user.role, user.teams);
  if (!isStaff && (!membership || !['Owner', 'Admin', 'Moderator'].includes(membership.role))) {
    return jsonResponse({ error: 'Only group Owners, Admins, Moderators, or Staff can schedule events.' }, 403);
  }

  const body = await ctx.bodyJson();
  const title = String(body['title'] || '').trim();
  const description = String(body['description'] || '').trim();
  const category = String(body['category'] || 'Meetup').trim();
  const durationMinutes = Math.max(15, Math.min(240, Number(body['durationMinutes']) || 45));
  const rawStartsAt = body['startsAt'] ? Date.parse(String(body['startsAt'])) : NaN;
  const startsAt = Number.isFinite(rawStartsAt) ? new Date(rawStartsAt).toISOString() : new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
  const coverUrl = sanitizeExternalHttpUrl(String(body['coverUrl'] || '')) || '';
  const visibility = body['visibility'] === 'members_only' ? ('members_only' as const) : ('public' as const);
  const liveStreamId = typeof body['liveStreamId'] === 'string' && body['liveStreamId'].trim() ? body['liveStreamId'].trim() : null;
  if (title.length < 3 || title.length > 80) {
    return jsonResponse({ error: 'Event title must be 3 to 80 characters.' }, 400);
  }

  const ev = {
    id: `evt_${crypto.randomBytes(6).toString('hex')}`,
    groupId: group.id,
    hostUserId: user.id,
    hostUsername: user.username,
    hostDisplayName: user.displayName,
    coverUrl,
    title,
    description: description || 'Scheduled community event.',
    category,
    startsAt,
    endsAt: new Date(Date.parse(startsAt) + durationMinutes * 60_000).toISOString(),
    durationMinutes,
    eventStatus: 'scheduled' as const,
    liveStreamId,
    visibility,
    capacity: 100,
    goingCount: 1,
    interestedCount: 0,
  };
  db.events.unshift(ev);
  db.eventRsvps.push({ eventId: ev.id, userId: user.id, status: 'going' });
  await ctx.adapter.saveDb(db);
  return jsonResponse({ event: buildRoomEventPayload(db, ev, user.id) }, 201);
});

register('POST', '/api/groups/:id/join', async (ctx) => {
  const err = requireAuthCheck(ctx);
  if (err) return err;
  const db = ctx.db;
  const user = ctx.currentUser!;
  const group = db.groups.find((g) => g.id === ctx.params.id);
  if (!group) return jsonResponse({ error: 'Group not found.' }, 404);
  if (!canAccessGroupAgeCategory(user.ageCategory, group.ageCategory)) {
    return jsonResponse({ error: 'You are not eligible to join this community.' }, 403);
  }
  const existingIdx = db.groupMemberships.findIndex((m) => m.groupId === group.id && m.userId === user.id);
  if (existingIdx >= 0) {
    if (db.groupMemberships[existingIdx].role === 'Owner') {
      const otherOwners = db.groupMemberships.filter((m) => m.groupId === group.id && m.role === 'Owner' && m.userId !== user.id);
      if (otherOwners.length === 0) {
        return jsonResponse({ error: 'Promote another member to Owner before leaving your community room.' }, 400);
      }
    }
    db.groupMemberships.splice(existingIdx, 1);
    await ctx.adapter.saveDb(db);
    return jsonResponse({ joined: false });
  }
  if (!group.isPublic) {
    return jsonResponse({ error: 'This private community room requires an invitation to join.' }, 403);
  }
  db.groupMemberships.push({ groupId: group.id, userId: user.id, role: 'Member' });
  awardHopXp(db, {
    userId: user.id,
    ruleKey: 'community_join',
    reason: `Joined community "${group.name}"`,
    referenceId: group.id,
    dedupeKey: `group_join:${group.id}:${user.id}`,
  });
  recordDailyStreakActivity(db, user.id, 'community_join');
  await ctx.adapter.saveDb(db);
  return jsonResponse({ joined: true });
});

register('POST', '/api/groups/:id/events/:eventId/rsvp', async (ctx) => {
  const err = requireAuthCheck(ctx);
  if (err) return err;
  const body = await ctx.bodyJson();
  const status = String(body['status'] || '');
  if (!['going', 'interested', 'cant_attend'].includes(status)) {
    return jsonResponse({ error: 'Invalid RSVP status.' }, 400);
  }
  const existing = ctx.db.eventRsvps.find((r) => r.eventId === ctx.params.eventId && r.userId === ctx.currentUser!.id);
  if (existing) existing.status = status as 'going' | 'interested' | 'cant_attend';
  else ctx.db.eventRsvps.push({ eventId: ctx.params.eventId, userId: ctx.currentUser!.id, status: status as 'going' | 'interested' | 'cant_attend' });
  if (status === 'going') {
    awardHopXp(ctx.db, {
      userId: ctx.currentUser!.id,
      ruleKey: 'community_event_rsvp',
      reason: 'Confirmed community event RSVP',
      referenceId: ctx.params.eventId,
      dedupeKey: `event_rsvp:${ctx.params.eventId}:${ctx.currentUser!.id}`,
    });
  }
  await ctx.adapter.saveDb(ctx.db);
  return jsonResponse({ ok: true });
});

// Community Rooms details, chat, role management & live event status/reminders (Segment 10)
register('GET', '/api/groups/:id/room', (ctx) => {
  const db = ctx.db;
  const viewer = ctx.currentUser;
  const group = db.groups.find((g) => g.id === ctx.params.id);
  if (!group) return jsonResponse({ error: 'Community room not found.' }, 404);
  const membership = viewer ? db.groupMemberships.find((m) => m.groupId === group.id && m.userId === viewer.id) : null;
  if (!group.isPublic && !membership) {
    return jsonResponse({ error: 'This private room is only accessible to members.' }, 403);
  }
  const members = db.groupMemberships
    .filter((m) => m.groupId === group.id)
    .map((m) => {
      const u = db.users.find((usr) => usr.id === m.userId);
      return u
        ? {
            userId: u.id,
            username: u.username,
            displayName: u.displayName,
            avatarUrl: u.avatarUrl || '',
            role: m.role,
            customRoleIds: Array.isArray(m.customRoleIds) ? m.customRoleIds : [],
            mutedUntil: m.mutedUntil || null,
          }
        : null;
    })
    .filter(Boolean);

  // Strict non-member message isolation: only room members see room messages
  const messages = membership
    ? (db.roomMessages || [])
        .filter((m) => m.groupId === group.id)
        .filter((m) => {
          const sender = db.users.find((u) => u.id === m.senderId);
          return !viewer || !isBlockedBetween(viewer, sender);
        })
        .slice(-100)
    : [];

  const events = db.events
    .filter((e) => e.groupId === group.id && (e.visibility !== 'members_only' || Boolean(membership)))
    .map((e) => buildRoomEventPayload(db, e, viewer?.id || null));

  const perkStatus = calculateCommunityPerkLevel({ memberCount: members.length, createdAt: group.createdAt || null });
  return jsonResponse({
    group: {
      ...group,
      coverUrl: group.coverUrl || group.bannerUrl || '',
      memberCount: members.length,
      level: calculateGroupLevel(group.hypePoints || 0),
      perkLevel: perkStatus.level,
      ageDays: perkStatus.ageDays,
      ageWeeks: perkStatus.ageWeeks,
      maxStorageBytes: perkStatus.tier.storagePoolBytes,
      maxUploadFileBytes: perkStatus.tier.maxUploadFileBytes,
      discoverable: Boolean(group.discoverable && hasCommunityPerk(perkStatus, 'discoverable')),
      viewerJoined: Boolean(membership),
      viewerRole: membership ? membership.role : null,
    },
    members,
    messages,
    events,
  });
});

register('POST', '/api/groups/:id/messages', async (ctx) => {
  const err = requireAuthCheck(ctx);
  if (err) return err;
  const body = await ctx.bodyJson();
  const group = ctx.db.groups.find((g) => g.id === ctx.params.id);
  if (!group) return jsonResponse({ error: 'Community room not found.' }, 404);
  const actorMem = ctx.db.groupMemberships.find(
    (m) => m.groupId === ctx.params.id && m.userId === ctx.currentUser!.id,
  );
  if (!actorMem) {
    return jsonResponse({ error: 'Join this community room before posting messages.' }, 403);
  }
  if (actorMem.mutedUntil && Date.parse(actorMem.mutedUntil) > Date.now()) {
    const minsLeft = Math.max(1, Math.ceil((Date.parse(actorMem.mutedUntil) - Date.now()) / 60_000));
    return jsonResponse({ error: `You are muted in this server for ${minsLeft} more min.` }, 403);
  }

  const msgTypeRaw = String(body['messageType'] || 'text');
  const messageType = (['text', 'voice', 'shared_video', 'poll'].includes(msgTypeRaw)
    ? msgTypeRaw
    : 'text') as 'text' | 'voice' | 'shared_video' | 'poll';

  const hasPerm = (perm: import('../shared/types').CommunityRolePermission) =>
    evaluateMemberPermission(actorMem.role, group.customRoles, actorMem.customRoleIds, perm);

  if (!hasPerm('send_messages')) {
    return jsonResponse({ error: 'Your role does not allow sending messages in this community.' }, 403);
  }
  if (messageType === 'voice' && !hasPerm('send_voice_messages')) {
    return jsonResponse({ error: 'Voice messages are disabled for your role in this community.' }, 403);
  }
  if (messageType === 'shared_video' && !hasPerm('embed_videos')) {
    return jsonResponse({ error: 'Sharing video cards is disabled for your role in this community.' }, 403);
  }
  if (messageType === 'poll' && !hasPerm('create_polls')) {
    return jsonResponse({ error: 'Creating polls is disabled for your role in this community.' }, 403);
  }

  let audioUrl: string | null = null;
  let audioDurationSec: number | null = null;
  if (messageType === 'voice') {
    const rawAudio = typeof body['audioUrl'] === 'string' ? body['audioUrl'].trim() : '';
    const isAllowedAudio =
      rawAudio.startsWith('data:audio/') && rawAudio.length <= 3_500_000;
    const isHttpsAudio = rawAudio.startsWith('https://') ? sanitizeExternalHttpUrl(rawAudio) : null;
    if (!isAllowedAudio && !isHttpsAudio && !rawAudio.startsWith('/uploads/')) {
      return jsonResponse({ error: 'Valid voice recording is required (under ~2.5 MB).' }, 400);
    }
    audioUrl = isAllowedAudio || rawAudio.startsWith('/uploads/') ? rawAudio : isHttpsAudio;
    audioDurationSec = Math.max(1, Math.min(300, Math.round(Number(body['audioDurationSec']) || 1)));
  }

  let sharedVideoSnapshot: CommunityRoomMessageRecord['sharedVideoSnapshot'] = null;
  if (messageType === 'shared_video') {
    const sharedVideoId = typeof body['sharedVideoId'] === 'string' ? body['sharedVideoId'].trim() : '';
    const vid = ctx.db.videos.find((v) => v.id === sharedVideoId && !v.isArchived);
    if (!vid) return jsonResponse({ error: 'Shared video is unavailable.' }, 404);
    sharedVideoSnapshot = {
      id: vid.id,
      title: vid.title,
      creatorUsername: vid.creatorUsername,
      posterUrl: vid.posterUrl || '',
      videoUrl: vid.videoUrl || '',
      playbackMode: vid.playbackMode,
      externalEmbedUrl: vid.externalEmbedUrl || null,
      externalPlatform: vid.externalPlatform || null,
    };
  }

  let pollData: CommunityRoomMessageRecord['poll'] = null;
  if (messageType === 'poll') {
    const rawPoll = body['poll'] as { question?: string; options?: string[] } | undefined;
    const question = String(rawPoll?.question || '').trim().slice(0, 140);
    const opts = Array.isArray(rawPoll?.options)
      ? rawPoll.options.map((o) => String(o || '').trim().slice(0, 60)).filter(Boolean).slice(0, 6)
      : [];
    if (!question || opts.length < 2) {
      return jsonResponse({ error: 'Poll needs a question and at least 2 options.' }, 400);
    }
    pollData = {
      question,
      options: opts.map((label, idx) => ({ id: `opt_${idx + 1}`, label, voterIds: [] })),
      closed: false,
    };
  }

  const rawText = String(body['body'] || '').trim();
  const effectiveText =
    rawText ||
    (messageType === 'voice'
      ? `Voice message (${audioDurationSec || 1}s)`
      : messageType === 'shared_video' && sharedVideoSnapshot
      ? `Shared clip: ${sharedVideoSnapshot.title}`
      : messageType === 'poll' && pollData
      ? `Poll: ${pollData.question}`
      : '');

  const res = postCommunityRoomMessage(ctx.db, ctx.currentUser!, ctx.params.id, effectiveText);
  if (!res.ok) return jsonResponse({ error: res.error }, res.status);
  const msg = res.message;
  msg.messageType = messageType;
  if (audioUrl) msg.audioUrl = audioUrl;
  if (audioDurationSec) msg.audioDurationSec = audioDurationSec;
  if (sharedVideoSnapshot) msg.sharedVideoSnapshot = sharedVideoSnapshot;
  if (pollData) msg.poll = pollData;

  const extracted = extractMentions(effectiveText);
  msg.mentions = hasPerm('mention_everyone')
    ? extracted
    : extracted.filter((m) => m !== 'everyone' && m !== 'here');

  const channelIdRaw = typeof body['channelId'] === 'string' ? body['channelId'].trim().slice(0, 64) : '';
  const replyToIdRaw = typeof body['replyToId'] === 'string' ? body['replyToId'].trim().slice(0, 80) : '';
  if (channelIdRaw) msg.channelId = channelIdRaw;
  if (replyToIdRaw) {
    const parent = (ctx.db.roomMessages || []).find((m) => m.id === replyToIdRaw && m.groupId === ctx.params.id);
    if (parent) {
      msg.replyToId = parent.id;
      msg.replyPreview = {
        senderUsername: parent.senderUsername,
        body: parent.body.slice(0, 120),
      };
    }
  }
  msg.reactions = {};
  msg.pinned = false;
  awardDailyPetChatBonus(ctx.db, ctx.currentUser!, 'community chat');
  await ctx.adapter.saveDb(ctx.db);
  return jsonResponse({ message: msg, user: toPrivateAccount(ctx.db, ctx.currentUser!) }, 201);
});

register('POST', '/api/groups/:id/messages/:msgId/vote', async (ctx) => {
  const err = requireAuthCheck(ctx);
  if (err) return err;
  const body = await ctx.bodyJson();
  const optionId = String(body['optionId'] || '').trim();
  const msg = (ctx.db.roomMessages || []).find(
    (m) => m.id === ctx.params.msgId && m.groupId === ctx.params.id,
  );
  if (!msg || !msg.poll) return jsonResponse({ error: 'Poll not found.' }, 404);
  if (msg.poll.closed) return jsonResponse({ error: 'This poll is closed.' }, 400);
  const opt = msg.poll.options.find((o) => o.id === optionId);
  if (!opt) return jsonResponse({ error: 'Option not found.' }, 404);
  const uid = ctx.currentUser!.id;
  for (const o of msg.poll.options) {
    o.voterIds = o.voterIds.filter((id) => id !== uid);
  }
  opt.voterIds.push(uid);
  await ctx.adapter.saveDb(ctx.db);
  return jsonResponse({ ok: true, message: msg });
});

register('PATCH', '/api/groups/:id/members/:userId/role', async (ctx) => {
  const err = requireAuthCheck(ctx);
  if (err) return err;
  const db = ctx.db;
  const actor = ctx.currentUser!;
  const group = db.groups.find((g) => g.id === ctx.params.id);
  if (!group) return jsonResponse({ error: 'Community room not found.' }, 404);
  const actorMem = db.groupMemberships.find((m) => m.groupId === group.id && m.userId === actor.id);
  if (!actorMem || !['Owner', 'Admin', 'Moderator'].includes(actorMem.role)) {
    return jsonResponse({ error: 'Only room Owners, Admins, or Moderators can manage members.' }, 403);
  }
  const body = await ctx.bodyJson();
  const action = String(body['action'] || 'role');
  const targetIdx = db.groupMemberships.findIndex((m) => m.groupId === group.id && m.userId === ctx.params.userId);
  if (action === 'remove') {
    if (targetIdx < 0) return jsonResponse({ error: 'Member not found.' }, 404);
    if (db.groupMemberships[targetIdx].role === 'Owner') {
      return jsonResponse({ error: 'Cannot remove room owner.' }, 403);
    }
    db.groupMemberships.splice(targetIdx, 1);
    await ctx.adapter.saveDb(db);
    return jsonResponse({ ok: true, removed: true });
  }
  const nextRole = String(body['role'] || 'Member');
  if (!['Admin', 'Moderator', 'Helper', 'VIP', 'Member'].includes(nextRole)) {
    return jsonResponse({ error: 'Invalid role selected.' }, 400);
  }
  if (targetIdx < 0) return jsonResponse({ error: 'Member not found.' }, 404);
  db.groupMemberships[targetIdx].role = nextRole as 'Admin' | 'Moderator' | 'Helper' | 'VIP' | 'Member';
  await ctx.adapter.saveDb(db);
  return jsonResponse({ ok: true, member: db.groupMemberships[targetIdx] });
});

register('POST', '/api/groups/:id/invite', async (ctx) => {
  const err = requireAuthCheck(ctx);
  if (err) return err;
  const db = ctx.db;
  const actor = ctx.currentUser!;
  const group = db.groups.find((g) => g.id === ctx.params.id);
  if (!group) return jsonResponse({ error: 'Community room not found.' }, 404);
  const actorMem = db.groupMemberships.find((m) => m.groupId === group.id && m.userId === actor.id);
  if (!actorMem) return jsonResponse({ error: 'Join the room before inviting others.' }, 403);
  const body = await ctx.bodyJson();
  const username = String(body['username'] || '').trim().replace(/^@/, '').toLowerCase();
  const invitee = db.users.find((u) => u.username.toLowerCase() === username && u.accountState !== 'suspended');
  if (!invitee || isBlockedBetween(actor, invitee)) {
    return jsonResponse({ error: 'User not available to invite.' }, 404);
  }
  if (!canAccessGroupAgeCategory(invitee.ageCategory, group.ageCategory)) {
    return jsonResponse({ error: 'User is not eligible for this room.' }, 403);
  }
  if (!db.groupMemberships.some((m) => m.groupId === group.id && m.userId === invitee.id)) {
    db.groupMemberships.push({ groupId: group.id, userId: invitee.id, role: 'Member' });
  }
  const prefs = invitee.notificationPrefs || createDefaultNotificationPreferences();
  if (prefs.roomInvites) {
    pushActivityEntry(db, {
      userId: invitee.id,
      kind: 'room_invite',
      title: `@${actor.username} added you to ${group.name}`,
      detail: `${group.category} community room`,
      targetId: group.id,
    });
  }
  await ctx.adapter.saveDb(db);
  return jsonResponse({ ok: true, invitedUsername: invitee.username });
});

register('POST', '/api/groups/:id/events/:eventId/remind', async (ctx) => {
  const err = requireAuthCheck(ctx);
  if (err) return err;
  const res = notifyEventReminder(ctx.db, ctx.currentUser!, ctx.params.id, ctx.params.eventId);
  if (!res.ok) return jsonResponse({ error: res.error }, res.status);
  await ctx.adapter.saveDb(ctx.db);
  return jsonResponse(res);
});

register('PATCH', '/api/groups/:id/events/:eventId/status', async (ctx) => {
  const err = requireAuthCheck(ctx);
  if (err) return err;
  const db = ctx.db;
  const actor = ctx.currentUser!;
  const group = db.groups.find((g) => g.id === ctx.params.id);
  const ev = db.events.find((e) => e.id === ctx.params.eventId && e.groupId === ctx.params.id);
  if (!group || !ev) return jsonResponse({ error: 'Event not found.' }, 404);
  const mem = db.groupMemberships.find((m) => m.groupId === group.id && m.userId === actor.id);
  const isAllowed =
    ev.hostUserId === actor.id ||
    hasStaffConsoleAccess(actor.role, actor.teams) ||
    Boolean(mem && ['Owner', 'Admin', 'Moderator'].includes(mem.role));
  if (!isAllowed) {
    return jsonResponse({ error: 'Only the event host, room moderators, or staff can update live status.' }, 403);
  }
  const body = await ctx.bodyJson();
  const nextStatus = String(body['eventStatus'] || '');
  if (!['scheduled', 'live', 'ended'].includes(nextStatus)) {
    return jsonResponse({ error: 'Invalid event status.' }, 400);
  }
  ev.eventStatus = nextStatus as 'scheduled' | 'live' | 'ended';
  if (typeof body['liveStreamId'] === 'string') {
    ev.liveStreamId = body['liveStreamId'].trim() || null;
  }
  await ctx.adapter.saveDb(db);
  return jsonResponse({ event: buildRoomEventPayload(db, ev, actor.id) });
});

register('POST', '/api/groups/:id/hype-redeem', async (ctx) => {
  const err = requireAuthCheck(ctx);
  if (err) return err;
  const db = ctx.db;
  const user = ctx.currentUser!;
  const body = await ctx.bodyJson();
  const code = String(body['code'] || '').trim().toUpperCase();
  const group = db.groups.find((g) => g.id === ctx.params.id);
  if (!group) return jsonResponse({ error: 'Group not found.' }, 404);
  const promo = db.hypePromos.find((p) => p.code === code && p.isActive);
  if (!promo) return jsonResponse({ error: 'Invalid or inactive Hype promo code.' }, 404);
  if (promo.redemptionsCount >= promo.maxRedemptions) {
    return jsonResponse({ error: 'Promo code has reached its redemption limit.' }, 400);
  }
  if (db.promoRedemptions.some((r) => r.promoId === promo.id && r.userId === user.id)) {
    return jsonResponse({ error: 'You have already redeemed this promo code.' }, 400);
  }
  promo.redemptionsCount += 1;
  group.hypePoints += promo.hypeAmount;
  group.level = calculateGroupLevel(group.hypePoints);
  db.promoRedemptions.push({
    promoId: promo.id,
    userId: user.id,
    groupId: group.id,
    redeemedAt: new Date().toISOString(),
  });
  addAuditLog(db, user.id, user.username, 'HYPE_PROMO_REDEEMED', 'group', group.id, `Redeemed +${promo.hypeAmount} Hype points.`);
  await ctx.adapter.saveDb(db);
  return jsonResponse({ group });
});

// ============================================================================
// INBOX, REAL-TIME MESSAGING, GIFS & MEDIA ATTACHMENTS
// ============================================================================
function enrichThreadForViewer(
  db: StoredDatabase,
  thread: DirectThreadRecord,
  viewerId: string,
): DirectThreadRecord {
  if (thread.isTrustSafetySystem) {
    return {
      ...thread,
      unreadCount: db.messages.filter(
        (m) =>
          m.threadId === thread.id &&
          m.senderId !== viewerId &&
          !(m.deletedForUserIds || []).includes(viewerId) &&
          !(m.readByUserIds || []).includes(viewerId),
      ).length,
    };
  }
  const otherId = thread.participantIds.find((id) => id !== viewerId);
  const otherUser = otherId ? db.users.find((u) => u.id === otherId) : undefined;
  const otherDeleted =
    !otherUser || Boolean(otherUser.deletionScheduledAt) || otherUser.displayName === 'Deleted account';
  const unreadCount = db.messages.filter(
    (m) =>
      m.threadId === thread.id &&
      m.senderId !== viewerId &&
      !m.isDeletedForAll &&
      !(m.deletedForUserIds || []).includes(viewerId) &&
      !(m.readByUserIds || []).includes(viewerId),
  ).length;
  return {
    ...thread,
    title: otherDeleted ? 'Deleted account' : `@${otherUser.username}`,
    otherUserId: otherUser?.id,
    otherDisplayName: otherDeleted ? 'Deleted account' : otherUser.displayName,
    otherUsername: otherDeleted ? 'deleted_account' : otherUser.username,
    otherAvatarUrl: otherDeleted ? '' : otherUser.avatarUrl || '',
    otherIsOnline: !otherDeleted && isUserRecentlyOnline(otherUser?.lastSeenAt),
    otherLastSeenAt: !otherDeleted ? otherUser?.lastSeenAt || null : null,
    unreadCount,
  };
}

function enrichDirectMessage(
  db: StoredDatabase,
  m: DirectMessageRecord,
): DirectMessageRecord {
  if (m.isSystemTrustSafety) return m;
  const sender = db.users.find((u) => u.id === m.senderId);
  const isDeletedAccount =
    Boolean(m.senderDeletedAccount) ||
    !sender ||
    Boolean(sender.deletionScheduledAt) ||
    sender.displayName === 'Deleted account';
  let replyPreview = m.replyPreview || null;
  if (!replyPreview && m.replyToId) {
    const parent = db.messages.find((pm) => pm.id === m.replyToId && !pm.isDeletedForAll);
    if (parent) {
      replyPreview = {
        id: parent.id,
        senderName: parent.senderName,
        body: parent.body || (parent.messageType === 'gif' ? 'GIF' : parent.messageType || 'Attachment'),
      };
    }
  }
  if (isDeletedAccount) {
    return {
      ...m,
      senderName: 'Deleted account',
      senderUsername: 'deleted_account',
      senderAvatarUrl: '',
      senderDeletedAccount: true,
      replyPreview,
    };
  }
  return {
    ...m,
    senderName: sender.displayName,
    senderUsername: sender.username,
    senderAvatarUrl: sender.avatarUrl || '',
    replyPreview,
  };
}

register('GET', '/api/inbox', (ctx) => {
  const err = requireAuthCheck(ctx);
  if (err) return err;
  const db = ctx.db;
  const user = ctx.currentUser!;
  const threadIdFilter = (ctx.url.searchParams.get('threadId') || '').trim();
  const beforeIso = (ctx.url.searchParams.get('before') || '').trim();
  const limit = Math.min(100, Math.max(10, Number(ctx.url.searchParams.get('limit')) || 50));

  const threads = db.threads
    .filter(
      (t) =>
        (t.isTrustSafetySystem || t.participantIds.includes(user.id)) &&
        !(t.clearedForUserIds || []).includes(user.id),
    )
    .map((t) => enrichThreadForViewer(db, t, user.id))
    .sort((a, b) => Date.parse(b.updatedAt || '') - Date.parse(a.updatedAt || ''));

  const threadIds = new Set(threads.map((t) => t.id));
  let allThreadMsgs = db.messages
    .filter(
      (m) =>
        threadIds.has(m.threadId) &&
        (!threadIdFilter || m.threadId === threadIdFilter) &&
        !m.isDeletedForAll &&
        !(m.deletedForUserIds || []).includes(user.id),
    )
    .map((m) => enrichDirectMessage(db, m))
    .sort((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt));

  let hasMoreMessages = false;
  if (threadIdFilter) {
    if (beforeIso) {
      const beforeMs = Date.parse(beforeIso);
      if (Number.isFinite(beforeMs)) {
        allThreadMsgs = allThreadMsgs.filter((m) => Date.parse(m.createdAt) < beforeMs);
      }
    }
    if (allThreadMsgs.length > limit) {
      hasMoreMessages = true;
      allThreadMsgs = allThreadMsgs.slice(allThreadMsgs.length - limit);
    }
  } else if (allThreadMsgs.length > 250) {
    allThreadMsgs = allThreadMsgs.slice(allThreadMsgs.length - 250);
  }

  return jsonResponse({ threads, messages: allThreadMsgs, hasMoreMessages });
});

register('POST', '/api/inbox/threads', async (ctx) => {
  const err = requireAuthCheck(ctx);
  if (err) return err;
  const db = ctx.db;
  const user = ctx.currentUser!;
  const body = await ctx.bodyJson();
  const targetUserId = typeof body['userId'] === 'string' ? body['userId'].trim() : '';
  const username = String(body['username'] || '').trim().replace(/^@/, '').toLowerCase();
  const target = targetUserId
    ? db.users.find((u) => u.id === targetUserId && !isUserHiddenPublicly(u))
    : db.users.find((u) => u.username.toLowerCase() === username && !isUserHiddenPublicly(u));
  if (!target) return jsonResponse({ error: 'Active account not found.' }, 404);
  if (target.id === user.id) return jsonResponse({ error: 'Cannot start a direct thread with yourself.' }, 400);
  if (target.isEngagementAccount || user.isEngagementAccount) {
    return jsonResponse({ error: 'Direct messaging is disabled for this account.' }, 403);
  }
  if (user.blockedUserIds.includes(target.id) || target.blockedUserIds.includes(user.id)) {
    return jsonResponse({ error: 'Messaging unavailable due to account block settings.' }, 403);
  }

  let thread = findDirectThreadBetween(db.threads, user.id, target.id);
  if (!thread) {
    thread = {
      id: `thr_${crypto.randomBytes(6).toString('hex')}`,
      title: `@${target.username}`,
      participantIds: [user.id, target.id],
      isTrustSafetySystem: false,
      isMessageRequest: false,
      clearedForUserIds: [],
      unreadCount: 0,
      lastMessagePreview: 'Conversation started',
      updatedAt: new Date().toISOString(),
    };
    db.threads.unshift(thread);
    await ctx.adapter.saveDb(db);
  } else if (thread.clearedForUserIds?.includes(user.id)) {
    thread.clearedForUserIds = thread.clearedForUserIds.filter((id) => id !== user.id);
    await ctx.adapter.saveDb(db);
  }
  return jsonResponse({ thread: enrichThreadForViewer(db, thread, user.id) }, 201);
});

register('POST', '/api/inbox/threads/:id/read', async (ctx) => {
  const err = requireAuthCheck(ctx);
  if (err) return err;
  const db = ctx.db;
  const user = ctx.currentUser!;
  const thread = db.threads.find((t) => t.id === ctx.params.id);
  if (!thread) return jsonResponse({ error: 'Conversation not found.' }, 404);
  if (!thread.isTrustSafetySystem && !thread.participantIds.includes(user.id)) {
    return jsonResponse({ error: 'Forbidden.' }, 403);
  }
  const updatedIds: string[] = [];
  for (const m of db.messages) {
    if (m.threadId === thread.id && m.senderId !== user.id && !m.isDeletedForAll) {
      if (!Array.isArray(m.readByUserIds)) m.readByUserIds = [];
      if (!m.readByUserIds.includes(user.id)) {
        m.readByUserIds.push(user.id);
        updatedIds.push(m.id);
      }
    }
  }
  if (updatedIds.length > 0) {
    await ctx.adapter.saveDb(db);
    if (!thread.isTrustSafetySystem) {
      publishRealtimeToUsers(
        thread.participantIds.filter((id) => id !== user.id),
        {
          type: 'chat_read',
          payload: {
            threadId: thread.id,
            readerId: user.id,
            messageIds: updatedIds,
          },
        },
      );
    }
  }
  return jsonResponse({ ok: true, readCount: updatedIds.length });
});

register('POST', '/api/inbox/threads/:id/typing', (ctx) => {
  const err = requireAuthCheck(ctx);
  if (err) return err;
  const user = ctx.currentUser!;
  const thread = ctx.db.threads.find((t) => t.id === ctx.params.id);
  if (!thread || thread.isTrustSafetySystem || !thread.participantIds.includes(user.id)) {
    return jsonResponse({ error: 'Forbidden.' }, 403);
  }
  if (user.typingIndicatorsEnabled !== false) {
    publishRealtimeToUsers(
      thread.participantIds.filter((id) => id !== user.id),
      {
        type: 'typing',
        payload: {
          threadId: thread.id,
          userId: user.id,
          username: user.username,
          isTyping: true,
        },
      },
    );
  }
  return jsonResponse({ ok: true });
});

register('POST', '/api/inbox/media', async (ctx) => {
  const err = requireAuthCheck(ctx);
  if (err) return err;
  const user = ctx.currentUser!;
  const db = ctx.db;
  let form: FormData;
  try {
    form = await ctx.request.formData();
  } catch {
    return jsonResponse({ error: 'Invalid multipart upload request.' }, 400);
  }
  const fileEntry = form.get('mediaFile');
  if (!(fileEntry instanceof File) || fileEntry.size <= 0) {
    return jsonResponse({ error: 'Select an image or video attachment.' }, 400);
  }
  const isVid = (fileEntry.type || '').startsWith('video/');
  const maxBytes = isVid ? 25 * 1024 * 1024 : 8 * 1024 * 1024;
  const rawBytes = new Uint8Array(await fileEntry.arrayBuffer());
  const guard = validateUploadSignature(
    rawBytes,
    fileEntry.type || '',
    isVid ? 'video' : 'animated_profile_media',
    maxBytes,
  );
  if (!guard.ok) {
    return jsonResponse({ error: guard.reason || 'Unsupported attachment type.' }, 400);
  }
  const ext =
    guard.detectedType === 'mp4'
      ? 'mp4'
      : guard.detectedType === 'webm'
      ? 'webm'
      : guard.detectedType === 'gif'
      ? 'gif'
      : guard.detectedType === 'webp'
      ? 'webp'
      : guard.detectedType === 'png'
      ? 'png'
      : 'jpg';
  const mimeType =
    ext === 'mp4'
      ? 'video/mp4'
      : ext === 'webm'
      ? 'video/webm'
      : ext === 'gif'
      ? 'image/gif'
      : ext === 'webp'
      ? 'image/webp'
      : ext === 'png'
      ? 'image/png'
      : 'image/jpeg';
  const fileName = `hoppic_dm_${user.id}_${Date.now()}_${crypto.randomBytes(4).toString('hex')}.${ext}`;
  const stored = await storeUploadedMediaBytes({
    bytes: rawBytes,
    mimeType,
    fileName,
    folder: 'hoppic/messages',
    supabaseObjectPath: `messages/${user.id}/${fileName}`,
    resourceType: isVid ? 'video' : 'image',
    preserveAnimation: ext === 'gif' || ext === 'webp',
    ctx,
  });
  if (!stored.ok) {
    return jsonResponse({ error: stored.error }, stored.status);
  }
  db.mediaAssets.unshift({
    id: `ast_${crypto.randomBytes(6).toString('hex')}`,
    ownerId: user.id,
    category: isVid ? 'videos' : 'attachments',
    kind: 'attachment',
    url: stored.url,
    provider: stored.provider,
    mimeType,
    sizeBytes: rawBytes.byteLength,
    sha256: sha256Hex(rawBytes),
    referenceKey: `dm:${user.id}`,
    status: 'active',
    createdAt: new Date().toISOString(),
  });
  await ctx.adapter.saveDb(db);
  return jsonResponse({ ok: true, mediaUrl: stored.url, mediaKind: isVid ? 'video' : 'image' }, 201);
});

register('POST', '/api/inbox/threads/:id/messages', async (ctx) => {
  const err = requireAuthCheck(ctx);
  if (err) return err;
  const db = ctx.db;
  const user = ctx.currentUser!;
  const thread = db.threads.find((t) => t.id === ctx.params.id);
  if (!thread) return jsonResponse({ error: 'Conversation not found.' }, 404);
  if (thread.isTrustSafetySystem) {
    return jsonResponse(
      {
        error:
          'HopPic Trust & Safety is an official system notice channel and cannot be replied to directly. Use Safety Centre for appeals.',
      },
      403,
    );
  }
  if (!thread.participantIds.includes(user.id)) return jsonResponse({ error: 'Forbidden.' }, 403);
  const otherId = thread.participantIds.find((id) => id !== user.id);
  const otherUser = otherId ? db.users.find((u) => u.id === otherId) : undefined;
  if (!otherUser || Boolean(otherUser.deletionScheduledAt) || otherUser.displayName === 'Deleted account') {
    return jsonResponse({ error: 'Cannot send new messages to a deleted account.' }, 403);
  }
  if (user.blockedUserIds.includes(otherUser.id) || otherUser.blockedUserIds.includes(user.id)) {
    return jsonResponse({ error: 'Messaging unavailable due to account block settings.' }, 403);
  }

  const reqBody = await ctx.bodyJson();
  const messageTypeRaw = String(reqBody['messageType'] || 'text');
  const messageType: DirectMessageRecord['messageType'] = [
    'text',
    'image',
    'video',
    'gif',
    'shared_video',
    'voice',
  ].includes(messageTypeRaw)
    ? (messageTypeRaw as DirectMessageRecord['messageType'])
    : 'text';
  const body = String(reqBody['body'] || '').trim().slice(0, 2000);
  const mediaUrlRaw = typeof reqBody['mediaUrl'] === 'string' ? reqBody['mediaUrl'].trim() : '';
  const mediaPosterRaw = typeof reqBody['mediaPosterUrl'] === 'string' ? reqBody['mediaPosterUrl'].trim() : '';
  const audioUrlRaw = typeof reqBody['audioUrl'] === 'string' ? reqBody['audioUrl'].trim() : '';
  const audioDurationSec = audioUrlRaw
    ? Math.max(1, Math.min(300, Math.round(Number(reqBody['audioDurationSec']) || 1)))
    : null;
  const gifProvider = reqBody['gifProvider'] === 'klipy' || reqBody['gifProvider'] === 'giphy' ? reqBody['gifProvider'] : null;
  const replyToId = typeof reqBody['replyToId'] === 'string' && reqBody['replyToId'].trim() ? reqBody['replyToId'].trim() : null;
  const sharedVideoId = typeof reqBody['sharedVideoId'] === 'string' ? reqBody['sharedVideoId'].trim() : '';
  const acknowledgeSecretWarning = reqBody['acknowledgeSecretWarning'] === true;

  let mediaUrl: string | null = null;
  if (mediaUrlRaw) {
    if (mediaUrlRaw.startsWith('/uploads/')) {
      mediaUrl = mediaUrlRaw;
    } else {
      mediaUrl = sanitizeExternalHttpUrl(mediaUrlRaw);
      if (!mediaUrl) return jsonResponse({ error: 'Attachment URL must be a valid HTTPS media URL.' }, 400);
    }
  }
  const mediaPosterUrl = mediaPosterRaw ? sanitizeExternalHttpUrl(mediaPosterRaw) : null;

  let audioUrl: string | null = null;
  if (messageType === 'voice') {
    const isDataAudio = audioUrlRaw.startsWith('data:audio/') && audioUrlRaw.length <= 3_500_000;
    const isHttpsAudio = audioUrlRaw.startsWith('https://') ? sanitizeExternalHttpUrl(audioUrlRaw) : null;
    if (!isDataAudio && !isHttpsAudio && !audioUrlRaw.startsWith('/uploads/')) {
      return jsonResponse({ error: 'Valid voice recording is required (under ~2.5 MB).' }, 400);
    }
    audioUrl = isDataAudio || audioUrlRaw.startsWith('/uploads/') ? audioUrlRaw : isHttpsAudio;
  }

  let sharedVideoSnapshot: DirectMessageRecord['sharedVideoSnapshot'] = null;
  if (messageType === 'shared_video' && sharedVideoId) {
    const vid = db.videos.find((v) => v.id === sharedVideoId && !v.isArchived);
    if (!vid) return jsonResponse({ error: 'Shared video is unavailable.' }, 404);
    sharedVideoSnapshot = {
      id: vid.id,
      title: vid.title,
      creatorUsername: vid.creatorUsername,
      posterUrl: vid.posterUrl || '',
      videoUrl: vid.videoUrl || '',
      playbackMode: vid.playbackMode,
      externalEmbedUrl: vid.externalEmbedUrl || null,
      externalPlatform: vid.externalPlatform || null,
    };
  }

  if (messageType === 'text' && !body) {
    return jsonResponse({ error: 'Message cannot be empty.' }, 400);
  }
  if ((messageType === 'image' || messageType === 'video' || messageType === 'gif') && !mediaUrl) {
    return jsonResponse({ error: 'Media URL is required for media messages.' }, 400);
  }
  if (messageType === 'shared_video' && !sharedVideoSnapshot) {
    return jsonResponse({ error: 'Select a video to share.' }, 400);
  }

  let validReplyId: string | null = null;
  if (replyToId) {
    const parentMsg = db.messages.find((m) => m.id === replyToId && m.threadId === thread.id && !m.isDeletedForAll);
    if (parentMsg) validReplyId = parentMsg.id;
  }

  if (body) {
    const scan = scanForSecrets(body);
    if (scan.hasPotentialSecret && !acknowledgeSecretWarning) {
      return jsonResponse(
        {
          secretWarning: true,
          findings: scan.findings,
          error: 'Possible credential detected in your message.',
        },
        409,
      );
    }
  }

  const rawMsg: DirectMessageRecord = {
    id: `msg_${crypto.randomBytes(6).toString('hex')}`,
    threadId: thread.id,
    senderId: user.id,
    senderName: user.displayName,
    senderUsername: user.username,
    senderAvatarUrl: user.avatarUrl || '',
    senderDeletedAccount: false,
    isSystemTrustSafety: false,
    isDeletedForAll: false,
    deletedForUserIds: [],
    messageType,
    body,
    mediaUrl,
    mediaPosterUrl,
    audioUrl,
    audioDurationSec,
    gifProvider,
    sharedVideoSnapshot,
    replyToId: validReplyId,
    readByUserIds: [user.id],
    reactions: {},
    editedAt: null,
    createdAt: new Date().toISOString(),
  };
  db.messages.push(rawMsg);
  const msg = enrichDirectMessage(db, rawMsg);
  thread.lastMessagePreview =
    body.slice(0, 80) ||
    (messageType === 'voice'
      ? `Voice message (${audioDurationSec || 1}s)`
      : messageType === 'gif'
      ? 'Sent a GIF'
      : messageType === 'image'
      ? 'Sent a photo'
      : messageType === 'video'
      ? 'Sent a video clip'
      : sharedVideoSnapshot
      ? `Shared: ${sharedVideoSnapshot.title}`
      : 'Message');
  thread.updatedAt = msg.createdAt;
  thread.clearedForUserIds = [];
  if (otherUser && otherUser.id !== user.id) {
    awardDailyPetChatBonus(db, user, 'direct message');
  }
  await ctx.adapter.saveDb(db);

  publishRealtimeToUsers(thread.participantIds, {
    type: 'chat_message',
    payload: { message: msg },
  });

  return jsonResponse({ message: msg }, 201);
});

register('POST', '/api/inbox/messages/:id/react', async (ctx) => {
  const err = requireAuthCheck(ctx);
  if (err) return err;
  const db = ctx.db;
  const user = ctx.currentUser!;
  const msg = db.messages.find((m) => m.id === ctx.params.id);
  if (!msg) return jsonResponse({ error: 'Message not found.' }, 404);
  if (msg.isSystemTrustSafety) return jsonResponse({ error: 'Official Trust & Safety notices cannot be altered.' }, 403);
  const thread = db.threads.find((t) => t.id === msg.threadId && t.participantIds.includes(user.id));
  if (!thread) return jsonResponse({ error: 'Forbidden.' }, 403);

  const body = await ctx.bodyJson();
  const emoji = String(body['emoji'] || '').trim().slice(0, 12);
  if (!emoji) return jsonResponse({ error: 'Reaction emoji required.' }, 400);

  if (!msg.reactions) msg.reactions = {};
  const list = Array.isArray(msg.reactions[emoji]) ? [...msg.reactions[emoji]] : [];
  const idx = list.indexOf(user.id);
  if (idx >= 0) list.splice(idx, 1);
  else list.push(user.id);
  if (list.length === 0) delete msg.reactions[emoji];
  else msg.reactions[emoji] = list;

  await ctx.adapter.saveDb(db);
  publishRealtimeToUsers(thread.participantIds, {
    type: 'chat_reaction',
    payload: { messageId: msg.id, reactions: msg.reactions },
  });
  return jsonResponse({ reactions: msg.reactions });
});

register('POST', '/api/inbox/messages/:id/delete', async (ctx) => {
  const err = requireAuthCheck(ctx);
  if (err) return err;
  const db = ctx.db;
  const user = ctx.currentUser!;
  const msg = db.messages.find((m) => m.id === ctx.params.id);
  if (!msg) return jsonResponse({ error: 'Message not found.' }, 404);
  if (msg.isSystemTrustSafety) {
    return jsonResponse({ error: 'Official Trust & Safety notices cannot be altered.' }, 403);
  }
  const thread = db.threads.find((t) => t.id === msg.threadId && t.participantIds.includes(user.id));
  if (!thread) return jsonResponse({ error: 'Forbidden.' }, 403);

  const reqBody = await ctx.bodyJson();
  const mode = reqBody['mode'] === 'unsend' ? 'unsend' : 'self';
  if (mode === 'unsend') {
    if (msg.senderId !== user.id) {
      return jsonResponse({ error: 'You can only unsend your own messages.' }, 403);
    }
    msg.isDeletedForAll = true;
    msg.body = '';
    msg.mediaUrl = null;
    publishRealtimeToUsers(thread.participantIds, {
      type: 'chat_delete',
      payload: { messageId: msg.id, threadId: msg.threadId },
    });
  } else {
    if (!Array.isArray(msg.deletedForUserIds)) msg.deletedForUserIds = [];
    if (!msg.deletedForUserIds.includes(user.id)) msg.deletedForUserIds.push(user.id);
  }
  await ctx.adapter.saveDb(db);
  return jsonResponse({ ok: true });
});

register('POST', '/api/inbox/threads/:id/clear', async (ctx) => {
  const err = requireAuthCheck(ctx);
  if (err) return err;
  const db = ctx.db;
  const user = ctx.currentUser!;
  const thread = db.threads.find((t) => t.id === ctx.params.id && t.participantIds.includes(user.id));
  if (!thread || thread.isTrustSafetySystem) return jsonResponse({ error: 'Cannot clear that thread.' }, 400);
  if (!Array.isArray(thread.clearedForUserIds)) thread.clearedForUserIds = [];
  if (!thread.clearedForUserIds.includes(user.id)) thread.clearedForUserIds.push(user.id);
  for (const m of db.messages) {
    if (m.threadId === thread.id) {
      if (!Array.isArray(m.deletedForUserIds)) m.deletedForUserIds = [];
      if (!m.deletedForUserIds.includes(user.id)) m.deletedForUserIds.push(user.id);
    }
  }
  await ctx.adapter.saveDb(db);
  return jsonResponse({ ok: true });
});

register('GET', '/api/gifs/search', async (ctx) => {
  const err = requireAuthCheck(ctx);
  if (err) return err;
  const provider = ctx.url.searchParams.get('provider') === 'klipy' ? 'klipy' : 'giphy';
  const q = (ctx.url.searchParams.get('q') || '').trim();
  const limit = Math.min(30, Math.max(1, Number(ctx.url.searchParams.get('limit')) || 20));
  const env = ctx.adapter.env;

  if (provider === 'giphy') {
    const apiKey = (getEnvVar('GIPHY_API_KEY', env) || '').trim();
    if (!apiKey) {
      const msg = 'GIPHY_API_KEY is not configured yet on the server.';
      return jsonResponse({
        provider: 'giphy',
        configured: false,
        items: [] as GifItem[],
        gifs: [] as GifItem[],
        error: msg,
        notice: msg,
      });
    }
    try {
      const endpoint = q
        ? `https://api.giphy.com/v1/gifs/search?api_key=${encodeURIComponent(apiKey)}&q=${encodeURIComponent(q)}&limit=${limit}&rating=pg-13`
        : `https://api.giphy.com/v1/gifs/trending?api_key=${encodeURIComponent(apiKey)}&limit=${limit}&rating=pg-13`;
      const res = await fetch(endpoint);
      if (!res.ok) throw new Error(`GIPHY responded ${res.status}`);
      const json = (await res.json()) as { data?: Array<Record<string, unknown>> };
      const items: GifItem[] = (json.data || [])
        .map((row): GifItem | null => {
          const images = (row['images'] || {}) as Record<string, Record<string, unknown>>;
          const fixed = images['fixed_height'] || images['original'];
          const preview = images['fixed_height_small'] || fixed;
          const gifUrl = sanitizeExternalHttpUrl(String(fixed?.['url'] || ''));
          const previewUrl = sanitizeExternalHttpUrl(String(preview?.['url'] || '')) || gifUrl;
          if (!gifUrl) return null;
          return {
            id: String(row['id'] || crypto.randomBytes(4).toString('hex')),
            title: String(row['title'] || 'GIF'),
            gifUrl,
            previewUrl: previewUrl || gifUrl,
            provider: 'giphy',
          };
        })
        .filter((x): x is GifItem => x !== null);
      return jsonResponse({ provider: 'giphy', configured: true, items, gifs: items });
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'Unable to reach GIPHY right now.';
      return jsonResponse({
        provider: 'giphy',
        configured: true,
        items: [] as GifItem[],
        gifs: [] as GifItem[],
        error: msg,
        notice: msg,
      });
    }
  }

  const klipyKey = (getEnvVar('KLIPY_API_KEY', env) || '').trim();
  if (!klipyKey) {
    const msg = 'KLIPY_API_KEY is not configured yet on the server.';
    return jsonResponse({
      provider: 'klipy',
      configured: false,
      items: [] as GifItem[],
      gifs: [] as GifItem[],
      error: msg,
      notice: msg,
    });
  }
  try {
    const endpoint = q
      ? `https://api.klipy.com/api/v1/${encodeURIComponent(klipyKey)}/gifs/search?q=${encodeURIComponent(q)}&per_page=${limit}`
      : `https://api.klipy.com/api/v1/${encodeURIComponent(klipyKey)}/gifs/trending?per_page=${limit}`;
    const res = await fetch(endpoint);
    if (!res.ok) throw new Error(`Klipy responded ${res.status}`);
    const json = (await res.json()) as { data?: { data?: Array<Record<string, unknown>> } };
    const rows = Array.isArray(json.data?.data) ? json.data!.data : [];
    const items: GifItem[] = rows
      .map((row): GifItem | null => {
        const fileObj = (row['file'] || {}) as Record<string, Record<string, Record<string, unknown>>>;
        const hd = fileObj['hd']?.['gif'] || fileObj['md']?.['gif'] || fileObj['sm']?.['gif'];
        const sm = fileObj['sm']?.['gif'] || hd;
        const gifUrl = sanitizeExternalHttpUrl(String(hd?.['url'] || ''));
        const previewUrl = sanitizeExternalHttpUrl(String(sm?.['url'] || '')) || gifUrl;
        if (!gifUrl) return null;
        return {
          id: String(row['id'] || row['slug'] || crypto.randomBytes(4).toString('hex')),
          title: String(row['title'] || 'Klipy GIF'),
          gifUrl,
          previewUrl: previewUrl || gifUrl,
          provider: 'klipy',
        };
      })
      .filter((x): x is GifItem => x !== null);
    return jsonResponse({ provider: 'klipy', configured: true, items, gifs: items });
  } catch (e) {
    const msg = e instanceof Error ? e.message : 'Unable to reach Klipy right now.';
    return jsonResponse({
      provider: 'klipy',
      configured: true,
      items: [] as GifItem[],
      gifs: [] as GifItem[],
      error: msg,
      notice: msg,
    });
  }
});

register('GET', '/api/realtime/stream', (ctx) => {
  const err = requireAuthCheck(ctx);
  if (err) return err;
  const userId = ctx.currentUser!.id;
  let ctrlRef: ReadableStreamDefaultController<Uint8Array> | null = null;
  let keepAliveTimer: ReturnType<typeof setInterval> | null = null;

  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      ctrlRef = controller;
      subscribeUserRealtime(userId, controller);
      controller.enqueue(encodeSseEvent({ type: 'connected', payload: { userId } }));
      keepAliveTimer = setInterval(() => {
        try {
          controller.enqueue(encodeSseEvent({ type: 'ping', payload: { t: Date.now() } }));
        } catch {
          if (keepAliveTimer) clearInterval(keepAliveTimer);
          unsubscribeUserRealtime(userId, controller);
        }
      }, 25_000);
    },
    cancel() {
      if (keepAliveTimer) clearInterval(keepAliveTimer);
      if (ctrlRef) unsubscribeUserRealtime(userId, ctrlRef);
    },
  });

  return new Response(stream, {
    status: 200,
    headers: {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
    },
  });
});

// ============================================================================
// SAFETY CENTRE & ADMIN / TRIAGE / FOUNDER CONSOLE
// ============================================================================
register('GET', '/api/safety/reports', (ctx) => {
  const err = requireAuthCheck(ctx);
  if (err) return err;
  const myReports = ctx.db.reports.filter((r) => r.reporterId === ctx.currentUser!.id);
  return jsonResponse({ reports: myReports });
});

register('POST', '/api/safety/reports', async (ctx) => {
  const err = requireAuthCheck(ctx);
  if (err) return err;
  const db = ctx.db;
  const user = ctx.currentUser!;
  if (!checkRateLimit(`report:${user.id}`, 10, 10 * 60_000)) {
    return jsonResponse({ error: 'Report rate limit reached to prevent report spam. Please wait a few minutes.' }, 429);
  }
  const reqBody = await ctx.bodyJson();
  const targetType = String(reqBody['targetType'] || '');
  const targetId = String(reqBody['targetId'] || '').trim();
  const targetLabel = String(reqBody['targetLabel'] || targetId).trim();
  const rawCategory = String(reqBody['category'] || '');
  const category: ReportCategory = (
    [
      'harassment',
      'spam_abuse',
      'scam_fraud',
      'impersonation',
      'copyright_ip',
      'minor_safety',
      'adult_sensitive',
      'self_harm',
      'other',
    ].includes(rawCategory)
      ? rawCategory
      : 'other'
  ) as ReportCategory;
  const reason = String(reqBody['reason'] || '').trim();
  const details = String(reqBody['details'] || '').trim();
  const evidenceNote = String(reqBody['evidenceNote'] || '').trim();
  const isAdultSensitive = Boolean(reqBody['isAdultSensitive']) || category === 'adult_sensitive' || category === 'minor_safety';
  const blockOrMuteMode = reqBody['blockOrMuteMode'];

  if (
    !['video', 'comment', 'user', 'avatar', 'bio', 'message', 'group', 'group_message', 'livestream', 'bug_exploit'].includes(targetType) ||
    !targetId ||
    !reason
  ) {
    return jsonResponse({ error: 'Report target and reason are required.' }, 400);
  }

  let mutedOrBlockedTarget = false;
  if (blockOrMuteMode === 'block' || blockOrMuteMode === 'mute') {
    const targetUserId =
      targetType === 'user' || targetType === 'avatar' || targetType === 'bio'
        ? targetId
        : db.videos.find((v) => v.id === targetId)?.creatorId || null;
    if (targetUserId && targetUserId !== user.id) {
      if (blockOrMuteMode === 'block' && !user.blockedUserIds.includes(targetUserId)) {
        user.blockedUserIds.push(targetUserId);
        mutedOrBlockedTarget = true;
      } else if (blockOrMuteMode === 'mute' && !user.mutedUserIds.includes(targetUserId)) {
        user.mutedUserIds.push(targetUserId);
        mutedOrBlockedTarget = true;
      }
    }
  }

  const now = new Date().toISOString();
  const report = {
    id: `rep_${crypto.randomBytes(6).toString('hex')}`,
    reporterId: user.id,
    targetType: targetType as 'video',
    targetId,
    targetLabel,
    category,
    reason,
    details,
    evidenceNote,
    videoTimestampSec: reqBody['videoTimestampSec'] ? Number(reqBody['videoTimestampSec']) : null,
    isAdultSensitive,
    status: 'Submitted' as const,
    assignedReviewerId: null,
    originalReviewerId: null,
    appealReviewerId: null,
    resolutionNote: null,
    appealNote: null,
    internalNotes: [],
    mutedOrBlockedTarget,
    createdAt: now,
    updatedAt: now,
  };
  db.reports.unshift(report);
  recordUserActivity(db, user.id, 'report', `Submitted safety report`, `${category}: ${targetLabel}`, report.id);
  await ctx.adapter.saveDb(db);
  return jsonResponse({ report, user: toPrivateAccount(db, user) }, 201);
});

register('POST', '/api/safety/reports/:id/appeal', async (ctx) => {
  const err = requireAuthCheck(ctx);
  if (err) return err;
  const report = ctx.db.reports.find((r) => r.id === ctx.params.id && r.reporterId === ctx.currentUser!.id);
  if (!report) return jsonResponse({ error: 'Report not found.' }, 404);
  const reqBody = await ctx.bodyJson();
  const appealNote = String(reqBody['appealNote'] || '').trim();
  if (!appealNote) return jsonResponse({ error: 'Appeal details are required.' }, 400);
  report.appealNote = appealNote;
  report.status = 'Escalated to Moderation';
  report.updatedAt = new Date().toISOString();
  addAuditLog(ctx.db, ctx.currentUser!.id, ctx.currentUser!.username, 'REPORT_APPEALED', 'report', report.id, 'User submitted decision appeal for independent moderation review.');
  await ctx.adapter.saveDb(ctx.db);
  return jsonResponse({ report });
});

register('GET', '/api/staff/overview', (ctx) => {
  const err = requireAuthCheck(ctx);
  if (err) return err;
  const db = ctx.db;
  const user = ctx.currentUser!;
  if (!hasStaffConsoleAccess(user.role, user.teams || [])) {
    return jsonResponse({ error: 'Staff or Team membership required.' }, 403);
  }
  const canTriage = canTeamTriageReports(user.role, user.teams);
  const canMod = canTeamEnforceModeration(user.role, user.teams);
  const canReviewCreator = canTeamReviewCreatorApplications(user.role, user.teams);
  const canReviewAge = canTeamReviewAgeVerification(user.role, user.teams, user.ageCategory);
  const canPushViral = canTeamPushViralVideo(user.role, user.teams);
  const canEng = canTeamManageEngineering(user.role, user.teams);
  const isFounder = user.role === 'founder';

  const onlineThresholdMs = Date.now() - 5 * 60 * 1000;
  const onlineUserIds = new Set(
    db.sessions
      .filter((s) => Date.parse(s.lastSeenAt || '') >= onlineThresholdMs)
      .map((s) => s.userId),
  );
  const totalUsersCount = db.users.filter((u) => u.id !== EXTERNAL_SOURCE_ACCOUNT.id).length;
  const totalVideosUploadedCount = db.videos.filter((v) => v.creatorId !== EXTERNAL_SOURCE_ACCOUNT.id).length;
  const activeAssetBytes = db.mediaAssets
    .filter((a) => a.status === 'active')
    .reduce((acc, a) => acc + (a.sizeBytes || 0), 0);
  const totalStorageUsedBytes = Math.max(db.config.storageUsedBytes || 0, activeAssetBytes);

  const visibleReports = canTriage
    ? db.reports.filter((r) => canTriageQueueItem(user.role, r.isAdultSensitive) || user.teams.includes('trust_safety') || user.teams.includes('moderation'))
    : [];

  const visibleAgeVerifs = canReviewAge
    ? (db.ageVerifications || []).filter((s) => s.status === 'pending' || s.purgedAt)
    : [];

  const soundMap = new Map<string, number>();
  for (const v of db.videos) {
    const slug = slugifySoundTitle(v.soundTitle || 'Original Audio');
    soundMap.set(slug, (soundMap.get(slug) || 0) + 1);
  }
  const topVideos = canPushViral
    ? [...db.videos]
        .filter((v) => v.processingStatus === 'ready' && !v.isArchived)
        .sort((a, b) => computeViralScore(b, soundMap.get(slugifySoundTitle(b.soundTitle)) || 1) - computeViralScore(a, soundMap.get(slugifySoundTitle(a.soundTitle)) || 1))
        .slice(0, 30)
        .map((v) => enrichVideo(db, v, user))
    : [];

  const stats: StaffDashboardStats = {
    onlineUsersCount: onlineUserIds.size,
    totalUsersCount,
    totalVideosUploadedCount,
    totalStorageUsedBytes,
    storageQuotaBytes: db.config.storageQuotaBytes,
    pendingReportsCount: db.reports.filter((r) => r.status !== 'Closed' && r.status !== 'Decision Made').length,
    pendingCreatorAppsCount: db.creatorApplications.filter((a) => a.status === 'pending').length,
    pendingTeamAppsCount: (db.teamApplications || []).filter((a) => a.status === 'pending').length,
    pendingAgeVerificationsCount: (db.ageVerifications || []).filter((a) => a.status === 'pending').length,
    activeViralPushCount: db.videos.filter((v) => v.viralBoostActive).length,
    pendingStaffApplicationsCount: (db.staffApplications || []).filter((a) =>
      ['Pending', 'Under Review', 'Shortlisted'].includes(a.status),
    ).length,
    pendingAppealsCount: (db.enforcementRecords || []).filter((e) => e.appealStatus === 'pending').length,
    pendingSearchReportsCount: (db.searchRestrictionReports || []).filter((r) => r.status === 'pending').length,
    pendingPromotionsCount: (db.promotions || []).filter((p) => p.status === 'Pending Review').length,
    pendingProcessingJobsCount: (db.videoProcessingJobs || []).filter((j) => j.status === 'pending' || j.status === 'failed').length,
    flaggedDuplicatesCount: db.videos.filter((v) => v.duplicateFlagged).length,
  };

  const canReviewStaffApps =
    isFounder || user.role === 'executive' || user.role === 'administrator' || user.role === 'moderator';
  const canViewUsers =
    canMod || isFounder || user.role === 'administrator' || user.role === 'executive' || user.role === 'support';
  const canManageVideos =
    canMod || canPushViral || isFounder || user.role === 'administrator' || user.role === 'executive';
  const canViewAnalytics =
    canMod || canEng || canReviewCreator || canPushViral || isFounder || user.role === 'administrator' || user.role === 'executive';
  const canViewSystemHealth =
    canEng || canMod || isFounder || user.role === 'administrator' || user.role === 'executive';
  const canViewActivity =
    canMod || canEng || isFounder || user.role === 'administrator' || user.role === 'executive';

  return jsonResponse({
    role: user.role,
    teams: user.teams || [],
    permissions: {
      canTriage,
      canModerate: canMod,
      canReviewCreator: canReviewCreator,
      canReviewAgeVerification: canReviewAge,
      canPushViral,
      canManageEngineering: canEng,
      isFounder,
      canReviewStaffApplications: canReviewStaffApps,
      canViewUsers,
      canManageVideos,
      canViewAnalytics,
      canViewSystemHealth,
      canViewActivity,
      canEditSettings: isFounder,
    },
    stats,
    config: db.config,
    reports: visibleReports,
    creatorApplications: canReviewCreator ? db.creatorApplications : [],
    teamApplications: isFounder || user.role === 'executive' || user.role === 'administrator' ? db.teamApplications || [] : [],
    staffApplications: canReviewStaffApps ? db.staffApplications || [] : [],
    enforcementRecords: canMod || isFounder ? (db.enforcementRecords || []).slice(0, 100) : [],
    searchSafety:
      canMod || isFounder || canTriage
        ? {
            config: db.searchSafetyConfig,
            stats: db.searchSafetyStats,
            reports: (db.searchRestrictionReports || []).slice(0, 80),
          }
        : null,
    regionCompliance:
      isFounder || user.role === 'executive' || user.role === 'administrator' || canMod
        ? {
            policies: db.regionPolicies || [],
            corrections: (db.regionCorrections || []).slice(0, 60),
            featureLabels: REGION_FEATURE_LABELS,
            supportedCountries: Object.entries(COUNTRY_NAMES_MAP).map(([code, name]) => ({ code, name })),
          }
        : null,
    indexer:
      canEng || canMod || isFounder
        ? {
            runs: (db.indexerRuns || []).slice(0, 20),
            totalIndexedCount: db.videos.length,
            brokenEmbedsCount: db.videos.filter((v) => v.availabilityStatus === 'broken_embed').length,
            deletedFlaggedCount: db.videos.filter((v) => v.availabilityStatus === 'deleted').length,
          }
        : null,
    promoteQueue:
      canMod || isFounder || user.role === 'administrator'
        ? {
            campaigns: (db.promotions || []).slice(0, 80),
            adReports: (db.adReports || []).slice(0, 60),
          }
        : null,
    ageVerifications: visibleAgeVerifs,
    users: canViewUsers ? db.users.map((u) => toPublicUser(db, u)) : [],
    topVideos,
    auditLogs: canViewActivity ? db.auditLogs.slice(0, 120) : [],
    founderPromos: canManageFounderPromos(user.role) ? db.hypePromos : null,
    founderPromoRedemptions: canManageFounderPromos(user.role) ? db.promoRedemptions : null,
    storageCentre:
      isFounder || canEng
        ? {
            poolUsedBytes: totalStorageUsedBytes,
            poolQuotaBytes: db.config.storageQuotaBytes,
            assetsCount: db.mediaAssets.length,
            cleanupJobs: db.cleanupJobs.slice(0, 40),
            deletionJobs: db.deletionJobs.slice(0, 30),
            accountUsage: db.users.map((u) => ({
              userId: u.id,
              username: u.username,
              ...computeAccountStorageInsights({
                ownerId: u.id,
                customQuotaBytes: u.storageQuotaBytes,
                defaultQuotaBytes: DEFAULT_ACCOUNT_QUOTA_BYTES,
                assets: db.mediaAssets,
                videos: db.videos,
              }),
            })),
          }
        : null,
  });
});

register('GET', '/api/activity/mine', (ctx) => {
  const err = requireAuthCheck(ctx);
  if (err) return err;
  const activities = (ctx.db.activities || [])
    .filter((a) => a.userId === ctx.currentUser!.id)
    .slice(0, 60);
  return jsonResponse({ activities });
});

register('GET', '/api/statuses', (ctx) => {
  const nowMs = Date.now();
  const active = (ctx.db.statuses || [])
    .filter((s) => Date.parse(s.expiresAt || '') > nowMs)
    .map((s) => {
      const owner = ctx.db.users.find((u) => u.id === s.userId);
      return {
        ...s,
        username: owner?.username || s.username,
        displayName: owner?.displayName || s.displayName,
        avatarUrl: owner ? owner.avatarUrl || '' : s.avatarUrl || '',
      };
    });
  return jsonResponse({ statuses: active });
});

register('POST', '/api/statuses', async (ctx) => {
  const err = requireAuthCheck(ctx);
  if (err) return err;
  const db = ctx.db;
  const user = ctx.currentUser!;
  if (!checkRateLimit(`status:${user.id}`, 10, 10 * 60_000)) {
    return jsonResponse({ error: 'Too many status updates recently. Please wait a bit.' }, 429);
  }

  let text = '';
  let backgroundTone = '#18191c';
  let mediaUrl = '';
  let mediaKind: 'text' | 'image' | 'video' = 'text';

  const contentType = (ctx.request.headers.get('content-type') || '').toLowerCase();
  if (contentType.includes('multipart/form-data')) {
    const form = await ctx.request.formData();
    text = String(form.get('text') || '').trim().slice(0, 220);
    backgroundTone = String(form.get('backgroundTone') || '#18191c').trim().slice(0, 32);
    const fileEntry = form.get('statusFile');
    if (fileEntry instanceof File && fileEntry.size > 0) {
      const rawBytes = new Uint8Array(await fileEntry.arrayBuffer());
      const isVid = (fileEntry.type || '').startsWith('video/');
      const guard = validateUploadSignature(
        rawBytes,
        fileEntry.type || '',
        isVid ? 'video' : 'animated_profile_media',
        isVid ? 25 * 1024 * 1024 : 8 * 1024 * 1024,
      );
      if (!guard.ok) {
        return jsonResponse({ error: guard.reason || 'Unsupported status media file.' }, 400);
      }
      const ext =
        guard.detectedType === 'mp4'
          ? 'mp4'
          : guard.detectedType === 'webm'
          ? 'webm'
          : guard.detectedType === 'gif'
          ? 'gif'
          : guard.detectedType === 'webp'
          ? 'webp'
          : guard.detectedType === 'png'
          ? 'png'
          : 'jpg';
      const mime =
        ext === 'mp4'
          ? 'video/mp4'
          : ext === 'webm'
          ? 'video/webm'
          : ext === 'gif'
          ? 'image/gif'
          : ext === 'webp'
          ? 'image/webp'
          : ext === 'png'
          ? 'image/png'
          : 'image/jpeg';
      const stored = await storeUploadedMediaBytes({
        bytes: rawBytes,
        mimeType: mime,
        fileName: `hoppic_status_${user.id}_${Date.now()}_${crypto.randomBytes(3).toString('hex')}.${ext}`,
        folder: 'hoppic/statuses',
        supabaseObjectPath: `statuses/${user.id}/${Date.now()}.${ext}`,
        resourceType: isVid ? 'video' : 'image',
        preserveAnimation: ext === 'gif' || ext === 'webp',
        ctx,
      });
      if (!stored.ok) {
        return jsonResponse({ error: stored.error }, stored.status);
      }
      mediaUrl = stored.url;
      mediaKind = isVid ? 'video' : 'image';
      db.mediaAssets.unshift({
        id: `ast_${crypto.randomBytes(6).toString('hex')}`,
        ownerId: user.id,
        category: isVid ? 'videos' : 'images',
        kind: 'status',
        url: stored.url,
        provider: stored.provider,
        mimeType: mime,
        sizeBytes: rawBytes.byteLength,
        sha256: sha256Hex(rawBytes),
        referenceKey: `status:${user.id}`,
        status: 'active',
        createdAt: new Date().toISOString(),
      });
    }
  } else {
    const body = await ctx.bodyJson();
    text = String(body['text'] || '').trim().slice(0, 220);
    backgroundTone = String(body['backgroundTone'] || '#18191c').trim().slice(0, 32);
  }

  if (!text && !mediaUrl) {
    return jsonResponse({ error: 'Add status text or attach an image, GIF, or short video.' }, 400);
  }

  const nowMs = Date.now();
  const story: UserStatusStory = {
    id: `sts_${crypto.randomBytes(6).toString('hex')}`,
    userId: user.id,
    username: user.username,
    displayName: user.displayName,
    avatarUrl: user.avatarUrl || '',
    mediaUrl,
    mediaKind,
    text,
    backgroundTone,
    viewsCount: 0,
    viewerIds: [],
    createdAt: new Date(nowMs).toISOString(),
    expiresAt: new Date(nowMs + 24 * 60 * 60 * 1000).toISOString(),
  };
  if (!Array.isArray(db.statuses)) db.statuses = [];
  db.statuses.unshift(story);
  recordUserActivity(db, user.id, 'status_post', 'Posted 24h status', text || `Uploaded ${mediaKind} status`, story.id);
  await ctx.adapter.saveDb(db);
  return jsonResponse({ status: story }, 201);
});

register('POST', '/api/statuses/:id/view', async (ctx) => {
  const story = (ctx.db.statuses || []).find((s) => s.id === ctx.params.id);
  if (!story) return jsonResponse({ error: 'Status not found.' }, 404);
  const viewerKey = ctx.currentUser ? ctx.currentUser.id : `guest:${sha256Hex(ctx.clientIp).slice(0, 10)}`;
  if (!story.viewerIds.includes(viewerKey)) {
    story.viewerIds.push(viewerKey);
    story.viewsCount = story.viewerIds.length;
    await ctx.adapter.saveDb(ctx.db);
  }
  return jsonResponse({ viewsCount: story.viewsCount });
});

register('DELETE', '/api/statuses/:id', async (ctx) => {
  const err = requireAuthCheck(ctx);
  if (err) return err;
  const idx = (ctx.db.statuses || []).findIndex((s) => s.id === ctx.params.id);
  if (idx === -1) return jsonResponse({ error: 'Status not found.' }, 404);
  const story = ctx.db.statuses[idx];
  if (story.userId !== ctx.currentUser!.id && !canTeamEnforceModeration(ctx.currentUser!.role, ctx.currentUser!.teams)) {
    return jsonResponse({ error: 'Forbidden.' }, 403);
  }
  ctx.db.statuses.splice(idx, 1);
  await ctx.adapter.saveDb(ctx.db);
  return jsonResponse({ ok: true });
});

register('GET', '/api/age-verification/mine', (ctx) => {
  const err = requireAuthCheck(ctx);
  if (err) return err;
  const latest = (ctx.db.ageVerifications || []).find((s) => s.userId === ctx.currentUser!.id) || null;
  return jsonResponse({ submission: latest });
});

register('POST', '/api/age-verification', async (ctx) => {
  const err = requireAuthCheck(ctx);
  if (err) return err;
  const db = ctx.db;
  const user = ctx.currentUser!;
  if (user.ageCategory === 'adult') {
    return jsonResponse({ error: 'Your account is already verified 18+.' }, 400);
  }
  const body = await ctx.bodyJson();
  const selfieDataUrl = String(body['selfieDataUrl'] || '').trim();
  const idDocumentDataUrl = String(body['idDocumentDataUrl'] || '').trim();
  const confirmedHumanOnly = body['confirmedHumanOnly'] === true;

  if (!confirmedHumanOnly) {
    return jsonResponse({ error: 'Confirm the human-only privacy notice before submitting.' }, 400);
  }
  if (!selfieDataUrl.startsWith('data:image/') || !idDocumentDataUrl.startsWith('data:image/')) {
    return jsonResponse({ error: 'Both a valid selfie image and a photo ID image are required.' }, 400);
  }
  if (selfieDataUrl.length > 3_000_000 || idDocumentDataUrl.length > 3_000_000) {
    return jsonResponse({ error: 'Verification photos exceed 2.2 MB each after compression.' }, 413);
  }

  const now = new Date().toISOString();
  const submission: AgeVerificationSubmission = {
    id: `age_${crypto.randomBytes(6).toString('hex')}`,
    userId: user.id,
    username: user.username,
    displayName: user.displayName,
    selfieDataUrl,
    idDocumentDataUrl,
    confirmedHumanOnly: true,
    status: 'pending',
    reviewedBy: null,
    reviewNote: null,
    createdAt: now,
    updatedAt: now,
    purgedAt: null,
  };
  if (!Array.isArray(db.ageVerifications)) db.ageVerifications = [];
  db.ageVerifications.unshift(submission);
  recordUserActivity(db, user.id, 'age_verification', 'Submitted 18+ verification', 'Queued for human Trust & Safety review (never AI, auto-purged after review).', submission.id);
  addAuditLog(db, user.id, user.username, 'AGE_VERIFICATION_SUBMITTED', 'age_verification', submission.id, 'Submitted human-only 18+ Selfie + ID verification request.');
  await ctx.adapter.saveDb(db);
  return jsonResponse({
    submission,
    message: 'Verification submitted for human Trust & Safety review only. Your selfie & ID are never sent to AI and are purged immediately upon decision.',
  }, 201);
});

register('POST', '/api/staff/age-verifications/:id/review', async (ctx) => {
  const err = requireAuthCheck(ctx);
  if (err) return err;
  const db = ctx.db;
  const actor = ctx.currentUser!;
  if (!canTeamReviewAgeVerification(actor.role, actor.teams, actor.ageCategory)) {
    return jsonResponse({ error: 'Adult Trust & Safety reviewer or Founder/Admin role required.' }, 403);
  }
  const sub = (db.ageVerifications || []).find((s) => s.id === ctx.params.id);
  if (!sub) return jsonResponse({ error: 'Verification submission not found.' }, 404);
  const body = await ctx.bodyJson();
  const decision = body['decision'] === 'approved' ? 'approved' : 'declined';
  const note = String(body['note'] || '').trim().slice(0, 240);
  const now = new Date().toISOString();

  sub.status = decision;
  sub.reviewedBy = actor.username;
  sub.reviewNote = note || (decision === 'approved' ? 'Verified 18+ by human reviewer.' : 'Verification photos could not confirm 18+ eligibility.');
  sub.updatedAt = now;
  // Privacy guarantee: immediately purge both selfie and ID image bytes upon human decision
  sub.selfieDataUrl = '';
  sub.idDocumentDataUrl = '';
  sub.purgedAt = now;

  const applicant = db.users.find((u) => u.id === sub.userId);
  if (applicant && decision === 'approved') {
    applicant.ageCategory = 'adult';
  }
  addAuditLog(
    db,
    actor.id,
    actor.username,
    `AGE_VERIFICATION_${decision.toUpperCase()}`,
    'user',
    sub.userId,
    `Human reviewer ${decision} 18+ status for @${sub.username} and purged Selfie + ID data immediately.`,
  );
  await ctx.adapter.saveDb(db);
  return jsonResponse({ submission: sub });
});

register('GET', '/api/teams/catalog', () => {
  return jsonResponse({ teams: Object.values(TEAM_CATALOG) });
});

register('GET', '/api/teams/applications/mine', (ctx) => {
  const err = requireAuthCheck(ctx);
  if (err) return err;
  const applications = (ctx.db.teamApplications || []).filter((a) => a.userId === ctx.currentUser!.id);
  return jsonResponse({ applications });
});

register('POST', '/api/teams/apply', async (ctx) => {
  const err = requireAuthCheck(ctx);
  if (err) return err;
  const db = ctx.db;
  const user = ctx.currentUser!;
  const body = await ctx.bodyJson();
  const teamId = String(body['teamId'] || '') as TeamId;
  const rawAnswers = Array.isArray(body['answers']) ? (body['answers'] as Array<{ question?: string; answer?: string }>) : [];

  const check = validateTeamApplicationAnswers(teamId, rawAnswers);
  if (!check.ok) {
    return jsonResponse({ error: check.reason || 'Please answer all 10 application questions.' }, 400);
  }
  if (!Array.isArray(db.teamApplications)) db.teamApplications = [];
  if (db.teamApplications.some((a) => a.userId === user.id && a.teamId === teamId && a.status === 'pending')) {
    return jsonResponse({ error: 'You already have a pending application for this team.' }, 409);
  }

  const now = new Date().toISOString();
  const application: TeamApplicationRecord = {
    id: `tapp_${crypto.randomBytes(6).toString('hex')}`,
    userId: user.id,
    username: user.username,
    displayName: user.displayName,
    teamId,
    answers: check.normalized,
    status: 'pending',
    reviewedBy: null,
    reviewNote: null,
    createdAt: now,
    updatedAt: now,
  };
  db.teamApplications.unshift(application);
  recordUserActivity(db, user.id, 'team_application', `Applied to ${TEAM_CATALOG[teamId].name}`, 'Submitted all 10 team questions.', application.id);
  addAuditLog(db, user.id, user.username, 'TEAM_APPLIED', 'team_application', application.id, `Submitted 10-question application for ${TEAM_CATALOG[teamId].name}.`);
  await ctx.adapter.saveDb(db);
  return jsonResponse({ application, message: `Application submitted to ${TEAM_CATALOG[teamId].name}!` }, 201);
});

register('POST', '/api/staff/teams/:id/review', async (ctx) => {
  const err = requireAuthCheck(ctx);
  if (err) return err;
  const db = ctx.db;
  const actor = ctx.currentUser!;
  if (actor.role !== 'founder' && actor.role !== 'executive' && actor.role !== 'administrator') {
    return jsonResponse({ error: 'Founder, Executive, or Administrator role required to approve team applications.' }, 403);
  }
  const app = (db.teamApplications || []).find((a) => a.id === ctx.params.id);
  if (!app) return jsonResponse({ error: 'Team application not found.' }, 404);
  const body = await ctx.bodyJson();
  const decision = body['decision'] === 'approved' ? 'approved' : 'declined';
  app.status = decision;
  app.reviewedBy = actor.username;
  app.reviewNote = String(body['note'] || '').trim().slice(0, 240) || null;
  app.updatedAt = new Date().toISOString();

  const applicant = db.users.find((u) => u.id === app.userId);
  if (applicant && decision === 'approved') {
    if (!Array.isArray(applicant.teams)) applicant.teams = [];
    if (!applicant.teams.includes(app.teamId)) applicant.teams.push(app.teamId);
    if (app.teamId === 'report_triage' && applicant.role === 'standard') applicant.role = 'triage_member';
    if (app.teamId === 'moderation' && applicant.role === 'standard') applicant.role = 'moderator';
    if (app.teamId === 'support' && applicant.role === 'standard') applicant.role = 'support';
  }
  addAuditLog(
    db,
    actor.id,
    actor.username,
    `TEAM_APPLICATION_${decision.toUpperCase()}`,
    'user',
    app.userId,
    `${decision} @${app.username} for team ${app.teamId}.`,
  );
  await ctx.adapter.saveDb(db);
  return jsonResponse({ application: app });
});

register('GET', '/api/admin/overview', (ctx) => {
  const err = requireAuthCheck(ctx);
  if (err) return err;
  const db = ctx.db;
  const user = ctx.currentUser!;
  if (!hasStaffConsoleAccess(user.role, user.teams || [])) {
    return jsonResponse({ error: 'Staff, Triage, or Team role required.' }, 403);
  }
  const visibleReports = canTeamTriageReports(user.role, user.teams)
    ? db.reports.filter((r) => canTriageQueueItem(user.role, r.isAdultSensitive) || user.teams.includes('trust_safety'))
    : [];
  const isModOrFounder = canTeamEnforceModeration(user.role, user.teams);
  const isFounder = user.role === 'founder';

  return jsonResponse({
    role: user.role,
    canModerate: isModOrFounder,
    isFounder,
    config: db.config,
    reports: visibleReports,
    creatorApplications: canTeamReviewCreatorApplications(user.role, user.teams) ? db.creatorApplications : [],
    users: isModOrFounder ? db.users.map((u) => toPublicUser(db, u)) : [],
    auditLogs: isModOrFounder || canTeamManageEngineering(user.role, user.teams) ? db.auditLogs.slice(0, 60) : [],
    founderPromos: canManageFounderPromos(user.role) ? db.hypePromos : null,
    founderPromoRedemptions: canManageFounderPromos(user.role) ? db.promoRedemptions : null,
    storageCentre:
      isFounder || canTeamManageEngineering(user.role, user.teams)
        ? {
            poolUsedBytes: db.config.storageUsedBytes,
            poolQuotaBytes: db.config.storageQuotaBytes,
            assetsCount: db.mediaAssets.length,
            cleanupJobs: db.cleanupJobs.slice(0, 40),
            deletionJobs: db.deletionJobs.slice(0, 30),
            accountUsage: db.users.map((u) => ({
              userId: u.id,
              username: u.username,
              ...computeAccountStorageInsights({
                ownerId: u.id,
                customQuotaBytes: u.storageQuotaBytes,
                defaultQuotaBytes: DEFAULT_ACCOUNT_QUOTA_BYTES,
                assets: db.mediaAssets,
                videos: db.videos,
              }),
            })),
          }
        : null,
  });
});

register('POST', '/api/admin/creator-applications/:id/review', async (ctx) => {
  const err = requireAuthCheck(ctx);
  if (err) return err;
  const db = ctx.db;
  const actor = ctx.currentUser!;
  if (!canTeamReviewCreatorApplications(actor.role, actor.teams)) {
    return jsonResponse({ error: 'Creator Relations, Moderator, or Founder role required to approve creator applications.' }, 403);
  }
  const app = db.creatorApplications.find((a) => a.id === ctx.params.id);
  if (!app) return jsonResponse({ error: 'Application not found.' }, 404);
  const reqBody = await ctx.bodyJson();
  const decision = reqBody['decision'] === 'approved' ? 'approved' : 'revoked';
  app.status = decision;
  app.reviewedBy = actor.username;
  app.reviewNote = String(reqBody['note'] || '');
  app.updatedAt = new Date().toISOString();

  const applicant = db.users.find((u) => u.id === app.userId);
  if (applicant) {
    applicant.creatorStatus = decision;
    if (decision === 'approved' && applicant.role === 'standard') applicant.role = 'approved_creator';
    else if (decision === 'revoked' && applicant.role === 'approved_creator') applicant.role = 'standard';
  }
  addAuditLog(db, actor.id, actor.username, `CREATOR_${decision.toUpperCase()}`, 'user', app.userId, `Set creator status for @${app.username} to ${decision}.`);
  await ctx.adapter.saveDb(db);
  return jsonResponse({ application: app });
});

register('POST', '/api/admin/reports/:id/update', async (ctx) => {
  const err = requireAuthCheck(ctx);
  if (err) return err;
  const db = ctx.db;
  const actor = ctx.currentUser!;
  if (!canTeamTriageReports(actor.role, actor.teams)) return jsonResponse({ error: 'Forbidden.' }, 403);
  const report = db.reports.find((r) => r.id === ctx.params.id);
  if (!report || (!canTriageQueueItem(actor.role, report.isAdultSensitive) && !actor.teams.includes('trust_safety') && !actor.teams.includes('moderation'))) {
    return jsonResponse({ error: 'Report not found or restricted from your queue.' }, 404);
  }

  const reqBody = await ctx.bodyJson();
  const status = reqBody['status'] as ReportStatus | undefined;
  const effectiveRole: PlatformRole = canTeamEnforceModeration(actor.role, actor.teams) && !canPerformModerationEnforcement(actor.role)
    ? 'moderator'
    : actor.role === 'standard' && actor.teams.includes('report_triage')
    ? 'triage_member'
    : actor.role;

  if (status) {
    if (!REPORT_STATUS_WORKFLOW.includes(status) || !canRoleSetReportStatus(effectiveRole, status)) {
      return jsonResponse(
        { error: 'Your role cannot assign that decision status. Triage must escalate enforcement decisions to Moderation.' },
        403,
      );
    }
    if (report.appealNote && ['Decision Made', 'Closed'].includes(status)) {
      if (!canReviewAppealDecision({ actorId: actor.id, actorRole: effectiveRole, originalReviewerId: report.originalReviewerId })) {
        return jsonResponse(
          { error: 'Appeals must be reviewed by a different authorised moderator than the original decision maker.' },
          403,
        );
      }
      report.appealReviewerId = actor.id;
    } else if (status === 'Decision Made' || status === 'Closed') {
      if (!report.originalReviewerId) report.originalReviewerId = actor.id;
    }
    report.status = status;
  }

  if (typeof reqBody['resolutionNote'] === 'string') {
    report.resolutionNote = reqBody['resolutionNote'].trim();
  }
  if (typeof reqBody['internalNote'] === 'string' && reqBody['internalNote'].trim()) {
    report.internalNotes.push({
      id: `nte_${crypto.randomBytes(4).toString('hex')}`,
      authorUsername: actor.username,
      note: reqBody['internalNote'].trim(),
      createdAt: new Date().toISOString(),
    });
  }
  report.assignedReviewerId = actor.id;
  report.updatedAt = new Date().toISOString();
  addAuditLog(db, actor.id, actor.username, 'REPORT_UPDATED', 'report', report.id, `Updated report status to ${report.status}.`);
  await ctx.adapter.saveDb(db);
  return jsonResponse({ report });
});

register('POST', '/api/admin/users/:id/restrict', async (ctx) => {
  const err = requireAuthCheck(ctx);
  if (err) return err;
  const db = ctx.db;
  const actor = ctx.currentUser!;
  if (!canTeamEnforceModeration(actor.role, actor.teams)) {
    return jsonResponse({ error: 'Moderator, Trust & Safety, or Founder role required.' }, 403);
  }
  const target = db.users.find((u) => u.id === ctx.params.id);
  if (!target || target.role === 'founder') return jsonResponse({ error: 'Cannot restrict that account.' }, 403);
  const reqBody = await ctx.bodyJson();
  const rawState = String(reqBody['accountState'] || 'normal');
  const state = (['normal', 'limited', 'suspended'].includes(rawState) ? rawState : 'normal') as StoredUser['accountState'];
  target.accountState = state;
  target.restrictionReason = state === 'normal' ? null : String(reqBody['reason'] || 'Policy enforcement');
  target.restrictionExpiresAt = state === 'limited' ? new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString() : null;
  addAuditLog(db, actor.id, actor.username, 'ACCOUNT_ENFORCEMENT', 'user', target.id, `Set @${target.username} state to ${state}.`);
  await ctx.adapter.saveDb(db);
  return jsonResponse({ user: toPublicUser(db, target) });
});

register('POST', '/api/admin/users/:id/role', async (ctx) => {
  const err = requireAuthCheck(ctx);
  if (err) return err;
  const db = ctx.db;
  const actor = ctx.currentUser!;
  if (actor.role !== 'founder') {
    return jsonResponse({ error: 'Only the verified Founder can assign platform roles.' }, 403);
  }
  const target = db.users.find((u) => u.id === ctx.params.id);
  if (!target || target.id === actor.id) return jsonResponse({ error: 'Invalid target account.' }, 400);
  const reqBody = await ctx.bodyJson();
  const role = String(reqBody['role'] || '') as PlatformRole;
  if (
    ![
      'executive',
      'administrator',
      'moderator',
      'support',
      'triage_lead',
      'triage_member',
      'triage_junior',
      'approved_creator',
      'standard',
    ].includes(role)
  ) {
    return jsonResponse({ error: 'Invalid role or immutable Founder role cannot be cloned.' }, 400);
  }
  target.role = role;
  target.triageBadge = role.startsWith('triage_') ? 'Report Triage Member' : null;
  db.sessions = db.sessions.filter((s) => s.userId !== target.id);
  addAuditLog(db, actor.id, actor.username, 'ROLE_UPDATED', 'user', target.id, `Founder assigned role ${role} to @${target.username} and revoked active sessions.`);
  await ctx.adapter.saveDb(db);
  return jsonResponse({ user: toPublicUser(db, target) });
});

register('POST', '/api/founder/users/:id/governance', async (ctx) => {
  const err = requireAuthCheck(ctx);
  if (err) return err;
  const db = ctx.db;
  const actor = ctx.currentUser!;
  if (actor.role !== 'founder') {
    return jsonResponse({ error: 'Only the verified Founder can update teams or badges.' }, 403);
  }
  const target = db.users.find((u) => u.id === ctx.params.id);
  if (!target) return jsonResponse({ error: 'User not found.' }, 404);
  const reqBody = await ctx.bodyJson();

  if (Array.isArray(reqBody['teams'])) {
    const validTeams: TeamId[] = [
      'trust_safety',
      'report_triage',
      'moderation',
      'support',
      'creator_relations',
      'engineering',
      'community',
    ];
    target.teams = reqBody['teams'].filter((t): t is TeamId => typeof t === 'string' && validTeams.includes(t as TeamId));
  }

  const awardBadge = reqBody['awardBadge'] as Record<string, unknown> | undefined;
  if (awardBadge && typeof awardBadge['label'] === 'string') {
    const label = awardBadge['label'].trim().slice(0, 40);
    const rawCat = String(awardBadge['category'] || '');
    const category = (['staff', 'triage', 'creator', 'verification', 'achievement', 'supporter', 'event'].includes(rawCat)
      ? rawCat
      : 'achievement') as BadgeCategory;
    const description = String(awardBadge['description'] || 'Verified HopPic badge').trim().slice(0, 120);
    if (label) {
      const badge: PlatformBadgeRecord = {
        id: `bdg_${crypto.randomBytes(4).toString('hex')}`,
        label,
        category,
        description,
        awardedAt: new Date().toISOString(),
      };
      target.badges.push(badge);
    }
  }

  if (typeof reqBody['removeBadgeId'] === 'string') {
    target.badges = target.badges.filter((b) => b.id !== reqBody['removeBadgeId']);
  }

  addAuditLog(
    db,
    actor.id,
    actor.username,
    'TEAMS_BADGES_UPDATED',
    'user',
    target.id,
    `Updated teams/badges for @${target.username} independently of platform role (${target.role}).`,
  );
  await ctx.adapter.saveDb(db);
  return jsonResponse({ user: toPublicUser(db, target) });
});

register('POST', '/api/founder/users/:id/quota', async (ctx) => {
  const err = requireAuthCheck(ctx);
  if (err) return err;
  if (ctx.currentUser!.role !== 'founder') {
    return jsonResponse({ error: 'Only Founder can authorise per-account quota overrides.' }, 403);
  }
  const target = ctx.db.users.find((u) => u.id === ctx.params.id);
  if (!target) return jsonResponse({ error: 'User not found.' }, 404);
  const reqBody = await ctx.bodyJson();
  const quotaMb = Number(reqBody['quotaMb']);
  if (!Number.isFinite(quotaMb) || quotaMb < 10) {
    return jsonResponse({ error: 'Quota must be at least 10 MB.' }, 400);
  }
  target.storageQuotaBytes = Math.round(quotaMb * 1024 * 1024);
  addAuditLog(ctx.db, ctx.currentUser!.id, ctx.currentUser!.username, 'QUOTA_UPDATED', 'user', target.id, `Set @${target.username} storage quota to ${quotaMb} MB.`);
  await ctx.adapter.saveDb(ctx.db);
  return jsonResponse({ ok: true, storageQuotaBytes: target.storageQuotaBytes });
});

register('POST', '/api/founder/cleanup-jobs/:id/retry', async (ctx) => {
  const err = requireAuthCheck(ctx);
  if (err) return err;
  if (ctx.currentUser!.role !== 'founder') {
    return jsonResponse({ error: 'Founder-only cleanup retry.' }, 403);
  }
  const job = ctx.db.cleanupJobs.find((j) => j.id === ctx.params.id);
  if (!job) return jsonResponse({ error: 'Cleanup job not found.' }, 404);
  const updated = await executeCleanupJob(ctx.db, job, ctx.adapter);
  addAuditLog(ctx.db, ctx.currentUser!.id, ctx.currentUser!.username, 'CLEANUP_JOB_RETRIED', 'cleanup_job', job.id, `Retried asset cleanup -> ${updated.status}.`);
  await ctx.adapter.saveDb(ctx.db);
  return jsonResponse({ job: updated });
});

register('POST', '/api/admin/config', async (ctx) => {
  const err = requireAuthCheck(ctx);
  if (err) return err;
  if (ctx.currentUser!.role !== 'founder') {
    return jsonResponse({ error: 'Founder-only platform configuration.' }, 403);
  }
  const reqBody = await ctx.bodyJson();
  if (typeof reqBody['creatorBetaOnlyMode'] === 'boolean') {
    ctx.db.config.creatorBetaOnlyMode = reqBody['creatorBetaOnlyMode'];
  }
  if (typeof reqBody['publicViewerFeedEnabled'] === 'boolean') {
    ctx.db.config.publicViewerFeedEnabled = reqBody['publicViewerFeedEnabled'];
  }
  if (reqBody['publicAppUrl'] !== undefined) {
    const rawUrl = reqBody['publicAppUrl'];
    if (rawUrl === null || String(rawUrl).trim() === '') {
      ctx.db.config.publicAppUrl = null;
    } else {
      const normalized = normalizeOriginUrl(String(rawUrl));
      if (!normalized) {
        return jsonResponse({ error: 'Enter a valid http(s) site domain (e.g. https://hoppic.workers.dev).' }, 400);
      }
      if (isAiStudioOrigin(normalized)) {
        return jsonResponse({ error: 'Please use your actual live domain rather than an AI Studio preview link.' }, 400);
      }
      ctx.db.config.publicAppUrl = normalized;
    }
  }
  if (reqBody['googleSiteVerification'] !== undefined) {
    ctx.db.config.googleSiteVerification = extractVerificationToken(reqBody['googleSiteVerification']);
  }
  if (reqBody['bingSiteVerification'] !== undefined) {
    ctx.db.config.bingSiteVerification = extractVerificationToken(reqBody['bingSiteVerification']);
  }
  addAuditLog(
    ctx.db,
    ctx.currentUser!.id,
    ctx.currentUser!.username,
    'CONFIG_UPDATED',
    'config',
    'platform',
    `Updated platform rollout, SEO verification & public share domain (${ctx.db.config.publicAppUrl || 'auto'}).`,
  );
  await ctx.adapter.saveDb(ctx.db);
  return jsonResponse({ config: ctx.db.config });
});

register('GET', '/api/seo/meta', (ctx) => {
  return jsonResponse({
    publicAppUrl: ctx.db.config.publicAppUrl || null,
    googleSiteVerification:
      extractVerificationToken(ctx.db.config.googleSiteVerification) ||
      extractVerificationToken(getEnvVar('GOOGLE_SITE_VERIFICATION', ctx.adapter.env)),
    bingSiteVerification:
      extractVerificationToken(ctx.db.config.bingSiteVerification) ||
      extractVerificationToken(getEnvVar('BING_SITE_VERIFICATION', ctx.adapter.env)),
  });
});

register('POST', '/api/founder/shield', async (ctx) => {
  const err = requireAuthCheck(ctx);
  if (err) return err;
  if (ctx.currentUser!.role !== 'founder') {
    return jsonResponse({ error: 'HopPic Shield controls are strictly Founder-only.' }, 403);
  }
  const reqBody = await ctx.bodyJson();
  if (typeof reqBody['maintenanceMode'] === 'boolean') {
    ctx.db.config.maintenanceMode = reqBody['maintenanceMode'];
  }
  if (typeof reqBody['maintenanceMessage'] === 'string') {
    ctx.db.config.maintenanceMessage = reqBody['maintenanceMessage'].trim().slice(0, 160);
  }
  const disabled = reqBody['disabledFeatures'] as Record<string, unknown> | undefined;
  if (disabled && typeof disabled === 'object') {
    for (const k of ['uploads', 'registration', 'comments', 'groups'] as const) {
      if (typeof disabled[k] === 'boolean') {
        ctx.db.config.disabledFeatures[k] = disabled[k] as boolean;
      }
    }
  }
  if (typeof reqBody['recordRollbackNote'] === 'string') {
    ctx.db.config.deploymentHistory.unshift({
      id: `dep_${crypto.randomBytes(4).toString('hex')}`,
      version: 'rollback-checkpoint',
      environment: ctx.db.config.environment,
      status: 'rolled_back',
      note: reqBody['recordRollbackNote'].trim().slice(0, 140),
      recordedAt: new Date().toISOString(),
    });
  }
  addAuditLog(
    ctx.db,
    ctx.currentUser!.id,
    ctx.currentUser!.username,
    'HOPPIC_SHIELD_UPDATED',
    'shield',
    'platform',
    `Maintenance=${ctx.db.config.maintenanceMode}, disabledFeatures=${JSON.stringify(ctx.db.config.disabledFeatures)}`,
  );
  await ctx.adapter.saveDb(ctx.db);
  return jsonResponse({ config: ctx.db.config });
});

register('GET', '/api/founder/backup-export', async (ctx) => {
  const err = requireAuthCheck(ctx);
  if (err) return err;
  if (ctx.currentUser!.role !== 'founder') {
    return jsonResponse({ error: 'Backup snapshot export is Founder-only.' }, 403);
  }
  ctx.db.config.lastBackupExportAt = new Date().toISOString();
  addAuditLog(ctx.db, ctx.currentUser!.id, ctx.currentUser!.username, 'BACKUP_EXPORTED', 'backup', 'platform', 'Founder exported sanitized JSON backup manifest.');
  await ctx.adapter.saveDb(ctx.db);

  return jsonResponse({
    exportedAt: ctx.db.config.lastBackupExportAt,
    config: ctx.db.config,
    usersCount: ctx.db.users.length,
    videosCount: ctx.db.videos.length,
    reportsCount: ctx.db.reports.length,
    mediaAssets: ctx.db.mediaAssets,
    cleanupJobs: ctx.db.cleanupJobs,
    deletionJobs: ctx.db.deletionJobs,
    auditLogs: ctx.db.auditLogs,
  });
});

register('GET', '/api/founder/promos', (ctx) => {
  const err = requireAuthCheck(ctx);
  if (err) return err;
  if (!canManageFounderPromos(ctx.currentUser!.role)) {
    return jsonResponse({ error: 'Forbidden: Hype promo codes are strictly Founder-only.' }, 403);
  }
  return jsonResponse({ promos: ctx.db.hypePromos, redemptions: ctx.db.promoRedemptions });
});

register('POST', '/api/founder/promos', async (ctx) => {
  const err = requireAuthCheck(ctx);
  if (err) return err;
  if (!canManageFounderPromos(ctx.currentUser!.role)) {
    return jsonResponse({ error: 'Forbidden: Hype promo codes are strictly Founder-only.' }, 403);
  }
  const reqBody = await ctx.bodyJson();
  const code = String(reqBody['code'] || '').trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '');
  const hypeAmount = Math.max(1, Math.min(50, Number(reqBody['hypeAmount']) || 5));
  const maxRedemptions = Math.max(1, Math.min(1000, Number(reqBody['maxRedemptions']) || 25));
  if (code.length < 4) return jsonResponse({ error: 'Promo code must be at least 4 characters.' }, 400);
  if (ctx.db.hypePromos.some((p) => p.code === code)) {
    return jsonResponse({ error: 'Promo code already exists.' }, 409);
  }
  const promo = {
    id: `prm_${crypto.randomBytes(6).toString('hex')}`,
    code,
    hypeAmount,
    maxRedemptions,
    redemptionsCount: 0,
    isActive: true,
    createdByUserId: ctx.currentUser!.id,
    createdAt: new Date().toISOString(),
    expiresAt: null,
  };
  ctx.db.hypePromos.unshift(promo);
  addAuditLog(ctx.db, ctx.currentUser!.id, ctx.currentUser!.username, 'FOUNDER_PROMO_CREATED', 'promo', promo.id, `Created Hype promo code ${promo.code}.`);
  await ctx.adapter.saveDb(ctx.db);
  return jsonResponse({ promo }, 201);
});

register('POST', '/api/founder/promos/:id/toggle', async (ctx) => {
  const err = requireAuthCheck(ctx);
  if (err) return err;
  if (!canManageFounderPromos(ctx.currentUser!.role)) {
    return jsonResponse({ error: 'Forbidden: Founder-only.' }, 403);
  }
  const promo = ctx.db.hypePromos.find((p) => p.id === ctx.params.id);
  if (!promo) return jsonResponse({ error: 'Promo code not found.' }, 404);
  promo.isActive = !promo.isActive;
  addAuditLog(ctx.db, ctx.currentUser!.id, ctx.currentUser!.username, 'FOUNDER_PROMO_TOGGLED', 'promo', promo.id, `Set ${promo.code} active=${promo.isActive}.`);
  await ctx.adapter.saveDb(ctx.db);
  return jsonResponse({ promo });
});

// ============================================================================
// ACCOUNT STANDING, ENFORCEMENT HISTORY & APPEALS
// ============================================================================
register('GET', '/api/account/standing', (ctx) => {
  const err = requireAuthCheck(ctx);
  if (err) return err;
  const user = ctx.currentUser!;
  const records = (ctx.db.enforcementRecords || [])
    .filter((r) => r.userId === user.id)
    .map((r) => ({
      id: r.id,
      userId: r.userId,
      username: r.username,
      actionType: r.actionType,
      reason: r.reason,
      policySection: r.policySection,
      targetVideoId: r.targetVideoId || null,
      evidenceNote: r.evidenceNote,
      expiresAt: r.expiresAt,
      appealStatus: r.appealStatus,
      appealReason: r.appealReason,
      appealOutcomeNote: r.appealOutcomeNote,
      appealSubmittedAt: r.appealSubmittedAt,
      appealResolvedAt: r.appealResolvedAt,
      createdAt: r.createdAt,
      updatedAt: r.updatedAt,
    }));

  return jsonResponse({
    accountState: user.accountState,
    restrictionReason: user.restrictionReason,
    restrictionExpiresAt: user.restrictionExpiresAt,
    activeWarningsCount: records.filter((r) => r.actionType === 'warning' && r.appealStatus !== 'overturned').length,
    decisions: records,
  });
});

register('POST', '/api/account/standing/appeals', async (ctx) => {
  const err = requireAuthCheck(ctx);
  if (err) return err;
  const user = ctx.currentUser!;
  const body = await ctx.bodyJson();
  const decisionId = String(body['decisionId'] || '').trim();
  const appealReason = String(body['appealReason'] || '').trim().slice(0, 800);
  if (!decisionId || appealReason.length < 15) {
    return jsonResponse({ error: 'Please explain your appeal in at least 15 characters.' }, 400);
  }
  const decision = (ctx.db.enforcementRecords || []).find((r) => r.id === decisionId && r.userId === user.id);
  if (!decision) return jsonResponse({ error: 'Enforcement decision not found.' }, 404);
  if (decision.appealStatus === 'pending') {
    return jsonResponse({ error: 'An appeal for this decision is already under review.' }, 409);
  }
  if (decision.appealStatus === 'overturned') {
    return jsonResponse({ error: 'This decision was already overturned on appeal.' }, 400);
  }
  const now = new Date().toISOString();
  decision.appealStatus = 'pending';
  decision.appealReason = appealReason;
  decision.appealSubmittedAt = now;
  decision.updatedAt = now;
  addAuditLog(
    ctx.db,
    user.id,
    user.username,
    'STANDING_APPEAL_SUBMITTED',
    'enforcement',
    decision.id,
    `Account @${user.username} appealed ${decision.actionType} decision.`,
  );
  await ctx.adapter.saveDb(ctx.db);
  return jsonResponse({ decision });
});

register('POST', '/api/staff/enforcement', async (ctx) => {
  const err = requireAuthCheck(ctx);
  if (err) return err;
  const actor = ctx.currentUser!;
  if (!canTeamEnforceModeration(actor.role, actor.teams)) {
    return jsonResponse({ error: 'Authorised Moderator or Trust & Safety role required.' }, 403);
  }
  const body = await ctx.bodyJson();
  const targetUserId = String(body['userId'] || '').trim();
  const actionType = String(body['actionType'] || 'warning') as EnforcementActionType;
  const reason = String(body['reason'] || '').trim().slice(0, 400);
  const policySection = String(body['policySection'] || 'Community Guidelines').trim().slice(0, 120);
  const evidenceNote = String(body['evidenceNote'] || '').trim().slice(0, 500);
  const internalCaseNote = String(body['internalCaseNote'] || '').trim().slice(0, 800);
  const targetVideoId = body['targetVideoId'] ? String(body['targetVideoId']).trim() : null;
  const durationHours = Number(body['durationHours'] || 0);

  if (!['warning', 'limit', 'suspension', 'content_removal', 'termination'].includes(actionType)) {
    return jsonResponse({ error: 'Invalid enforcement action type.' }, 400);
  }
  if (reason.length < 6) {
    return jsonResponse({ error: 'Please provide a clear policy-grounded reason.' }, 400);
  }
  const target = ctx.db.users.find((u) => u.id === targetUserId || u.username.toLowerCase() === targetUserId.toLowerCase());
  if (!target) return jsonResponse({ error: 'Target account not found.' }, 404);
  if (target.role === 'founder' && actor.role !== 'founder') {
    return jsonResponse({ error: 'Cannot issue enforcement against Founder account.' }, 403);
  }

  const now = new Date().toISOString();
  const expiresAt = durationHours > 0 ? new Date(Date.now() + durationHours * 3600_000).toISOString() : null;
  if (actionType === 'limit') {
    target.accountState = 'limited';
    target.restrictionReason = reason;
    target.restrictionExpiresAt = expiresAt;
  } else if (actionType === 'suspension' || actionType === 'termination') {
    target.accountState = 'suspended';
    target.restrictionReason = reason;
    target.restrictionExpiresAt = expiresAt;
    ctx.db.sessions = ctx.db.sessions.filter((s) => s.userId !== target.id);
  } else if (actionType === 'content_removal' && targetVideoId) {
    const vid = ctx.db.videos.find((v) => v.id === targetVideoId);
    if (vid) {
      vid.isArchived = true;
      vid.safetyClass = 'restricted';
    }
  }

  const record: EnforcementDecisionRecord = {
    id: `enf_${crypto.randomBytes(6).toString('hex')}`,
    userId: target.id,
    username: target.username,
    actionType,
    reason,
    policySection,
    targetVideoId,
    evidenceNote,
    internalCaseNote,
    actorId: actor.id,
    actorUsername: actor.username,
    expiresAt,
    appealStatus: 'none',
    appealReason: null,
    appealOutcomeNote: null,
    appealReviewerId: null,
    appealSubmittedAt: null,
    appealResolvedAt: null,
    createdAt: now,
    updatedAt: now,
  };
  ctx.db.enforcementRecords.unshift(record);
  addAuditLog(
    ctx.db,
    actor.id,
    actor.username,
    'ENFORCEMENT_ISSUED',
    'user',
    target.id,
    `Issued ${actionType} on @${target.username} (${policySection}): ${reason}`,
  );
  await ctx.adapter.saveDb(ctx.db);
  return jsonResponse({ record }, 201);
});

register('POST', '/api/staff/enforcement/:id/appeal-resolve', async (ctx) => {
  const err = requireAuthCheck(ctx);
  if (err) return err;
  const actor = ctx.currentUser!;
  if (!canTeamEnforceModeration(actor.role, actor.teams)) {
    return jsonResponse({ error: 'Authorised Moderator or Founder required to review appeals.' }, 403);
  }
  const decision = (ctx.db.enforcementRecords || []).find((r) => r.id === ctx.params.id);
  if (!decision || decision.appealStatus !== 'pending') {
    return jsonResponse({ error: 'Pending appeal not found.' }, 404);
  }
  const otherModExists = ctx.db.users.some(
    (u) => u.id !== decision.actorId && canTeamEnforceModeration(u.role, u.teams),
  );
  if (
    !canReviewAppealDecision({
      actorId: actor.id,
      actorRole: actor.role,
      originalReviewerId: decision.actorId,
    }) ||
    (actor.id === decision.actorId && otherModExists)
  ) {
    return jsonResponse(
      { error: 'Independent appeal review required: another moderator must resolve this appeal.' },
      403,
    );
  }
  const body = await ctx.bodyJson();
  const outcome = body['outcome'] === 'overturned' ? 'overturned' : 'upheld';
  const note = String(body['note'] || '').trim().slice(0, 500);
  if (!note) return jsonResponse({ error: 'Appeal outcome explanation is required.' }, 400);

  const now = new Date().toISOString();
  decision.appealStatus = outcome;
  decision.appealOutcomeNote = note;
  decision.appealReviewerId = actor.id;
  decision.appealResolvedAt = now;
  decision.updatedAt = now;

  if (outcome === 'overturned') {
    const target = ctx.db.users.find((u) => u.id === decision.userId);
    if (target) {
      target.accountState = 'normal';
      target.restrictionReason = null;
      target.restrictionExpiresAt = null;
    }
    if (decision.targetVideoId) {
      const vid = ctx.db.videos.find((v) => v.id === decision.targetVideoId);
      if (vid) {
        vid.isArchived = false;
        vid.safetyClass = 'safe';
      }
    }
  }
  addAuditLog(
    ctx.db,
    actor.id,
    actor.username,
    'STANDING_APPEAL_RESOLVED',
    'enforcement',
    decision.id,
    `Appeal ${outcome} for @${decision.username}: ${note}`,
  );
  await ctx.adapter.saveDb(ctx.db);
  return jsonResponse({ decision });
});

// ============================================================================
// 15-QUESTION STAFF APPLICATIONS (DECOUPLED FROM AUTO-PERMISSIONS)
// ============================================================================
register('GET', '/api/staff-applications/schema', () => {
  return jsonResponse({ questions: STAFF_APPLICATION_QUESTIONS });
});

register('GET', '/api/staff-applications/mine', (ctx) => {
  const err = requireAuthCheck(ctx);
  if (err) return err;
  const mine = (ctx.db.staffApplications || [])
    .filter((a) => a.userId === ctx.currentUser!.id)
    .map((a) => ({
      id: a.id,
      referenceNumber: a.referenceNumber,
      ageGroup: a.ageGroup,
      parentAware: a.parentAware,
      requiresAdultOversight: a.requiresAdultOversight,
      preferredPosition: a.preferredPosition,
      status: a.status,
      permissionsAssigned: a.permissionsAssigned,
      assignedRole: a.assignedRole,
      decisionSummary: a.decisionSummary,
      answers: a.answers,
      createdAt: a.createdAt,
      updatedAt: a.updatedAt,
    }));
  return jsonResponse({ applications: mine });
});

register('POST', '/api/staff-applications', async (ctx) => {
  const err = requireAuthCheck(ctx);
  if (err) return err;
  const user = ctx.currentUser!;
  if (!checkRateLimit(`staff_app:${user.id}`, 5, 60 * 60_000)) {
    return jsonResponse({ error: 'Too many application attempts recently. Please wait before retrying.' }, 429);
  }
  const hasActive = (ctx.db.staffApplications || []).some(
    (a) => a.userId === user.id && ['Pending', 'Under Review', 'Shortlisted'].includes(a.status),
  );
  if (hasActive) {
    return jsonResponse(
      { error: 'You already have an active staff application in progress. Track or withdraw it first.' },
      409,
    );
  }
  const body = await ctx.bodyJson();
  const validation = validateStaffApplicationPayload({
    username: String(body['username'] || user.username),
    ageGroup: body['ageGroup'] === '16-17' ? '16-17' : '18+',
    parentAware: Boolean(body['parentAware']),
    preferredPosition: String(body['preferredPosition'] || '') as StaffPositionOption,
    answers: Array.isArray(body['answers'])
      ? (body['answers'] as Array<{ questionNumber: number; answer: string }>)
      : [],
    agreedToPolicies: Boolean(body['agreedToPolicies']),
  });
  if (!validation.ok) {
    return jsonResponse({ error: validation.error || 'Application validation failed.' }, 400);
  }

  const ageGroup = body['ageGroup'] === '16-17' ? '16-17' : '18+';
  const now = new Date().toISOString();
  const refCode = `HP-STAFF-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
  const appRecord: StaffApplicationRecord = {
    id: `sapp_${crypto.randomBytes(6).toString('hex')}`,
    referenceNumber: refCode,
    userId: user.id,
    username: user.username,
    displayName: user.displayName,
    ageGroup,
    parentAware: ageGroup === '16-17' ? Boolean(body['parentAware']) : false,
    requiresAdultOversight: ageGroup === '16-17',
    preferredPosition: String(body['preferredPosition']) as StaffPositionOption,
    answers: validation.normalizedAnswers,
    agreedToPolicies: true,
    status: 'Pending',
    permissionsAssigned: false,
    assignedRole: null,
    assignedByUsername: null,
    assignedAt: null,
    decisionSummary: null,
    internalNotes: [],
    history: [
      {
        id: `sah_${crypto.randomBytes(4).toString('hex')}`,
        actorUsername: user.username,
        action: 'Submitted 15-question staff application',
        fromStatus: null,
        toStatus: 'Pending',
        note: ageGroup === '16-17' ? 'Youth safeguarding oversight flag enabled (16–17).' : 'Standard 18+ review.',
        createdAt: now,
      },
    ],
    createdAt: now,
    updatedAt: now,
  };
  ctx.db.staffApplications.unshift(appRecord);
  addAuditLog(
    ctx.db,
    user.id,
    user.username,
    'STAFF_APP_SUBMITTED',
    'staff_application',
    appRecord.id,
    `Submitted 15-question application ${refCode} for ${appRecord.preferredPosition} (no permissions granted automatically).`,
  );
  await ctx.adapter.saveDb(ctx.db);
  const { internalNotes: _hiddenCreateNotes, ...applicantSafeApp } = appRecord;
  return jsonResponse({ application: applicantSafeApp }, 201);
});

register('POST', '/api/staff-applications/:id/withdraw', async (ctx) => {
  const err = requireAuthCheck(ctx);
  if (err) return err;
  const app = (ctx.db.staffApplications || []).find(
    (a) => a.id === ctx.params.id && a.userId === ctx.currentUser!.id,
  );
  if (!app) return jsonResponse({ error: 'Application not found.' }, 404);
  if (app.status === 'Accepted' || app.status === 'Declined' || app.status === 'Withdrawn') {
    return jsonResponse({ error: 'Completed or withdrawn applications cannot be withdrawn again.' }, 400);
  }
  const prev = app.status;
  const now = new Date().toISOString();
  app.status = 'Withdrawn';
  app.updatedAt = now;
  app.history.unshift({
    id: `sah_${crypto.randomBytes(4).toString('hex')}`,
    actorUsername: ctx.currentUser!.username,
    action: 'Application withdrawn by applicant',
    fromStatus: prev,
    toStatus: 'Withdrawn',
    note: 'Applicant withdrew application before final permission assignment.',
    createdAt: now,
  });
  await ctx.adapter.saveDb(ctx.db);
  const { internalNotes: _hiddenWithdrawNotes, ...applicantSafeWithdraw } = app;
  return jsonResponse({ application: applicantSafeWithdraw });
});

register('POST', '/api/staff/staff-applications/:id/review', async (ctx) => {
  const err = requireAuthCheck(ctx);
  if (err) return err;
  const actor = ctx.currentUser!;
  const canReview =
    actor.role === 'founder' || actor.role === 'executive' || actor.role === 'administrator' || actor.role === 'moderator';
  if (!canReview) {
    return jsonResponse({ error: 'Authorised staff reviewer access required.' }, 403);
  }
  const app = (ctx.db.staffApplications || []).find((a) => a.id === ctx.params.id);
  if (!app) return jsonResponse({ error: 'Staff application not found.' }, 404);

  const body = await ctx.bodyJson();
  const nextStatus = body['status'] as StaffApplicationStatus | undefined;
  const internalNote = String(body['internalNote'] || '').trim().slice(0, 600);
  const decisionSummary = String(body['decisionSummary'] || '').trim().slice(0, 320);
  const now = new Date().toISOString();

  if (internalNote) {
    app.internalNotes.unshift({
      id: `san_${crypto.randomBytes(4).toString('hex')}`,
      authorId: actor.id,
      authorUsername: actor.username,
      note: internalNote,
      createdAt: now,
    });
  }

  if (
    nextStatus &&
    ['Pending', 'Under Review', 'Shortlisted', 'Accepted', 'Declined'].includes(nextStatus)
  ) {
    const prev = app.status;
    app.status = nextStatus;
    if (decisionSummary) app.decisionSummary = decisionSummary;
    app.history.unshift({
      id: `sah_${crypto.randomBytes(4).toString('hex')}`,
      actorUsername: actor.username,
      action: `Status updated to ${nextStatus}`,
      fromStatus: prev,
      toStatus: nextStatus,
      note: decisionSummary || internalNote || 'Reviewed via Staff Dashboard (permissions unchanged).',
      createdAt: now,
    });
    // CRITICAL INVARIANT: Accepting an application NEVER automatically assigns role or permissions!
    addAuditLog(
      ctx.db,
      actor.id,
      actor.username,
      'STAFF_APP_REVIEWED',
      'staff_application',
      app.id,
      `Set ${app.referenceNumber} status=${nextStatus}. Permissions remain unassigned until explicit grant.`,
    );
  }

  app.updatedAt = now;
  await ctx.adapter.saveDb(ctx.db);
  return jsonResponse({ application: app });
});

register('POST', '/api/staff/staff-applications/:id/assign-permissions', async (ctx) => {
  const err = requireAuthCheck(ctx);
  if (err) return err;
  const actor = ctx.currentUser!;
  if (actor.role !== 'founder' && actor.role !== 'executive' && actor.role !== 'administrator') {
    return jsonResponse({ error: 'Only Founder, Executive, or Administrator can assign staff permissions.' }, 403);
  }
  const app = (ctx.db.staffApplications || []).find((a) => a.id === ctx.params.id);
  if (!app) return jsonResponse({ error: 'Staff application not found.' }, 404);
  if (app.status !== 'Accepted') {
    return jsonResponse({ error: 'Application must be Accepted before explicit permission assignment.' }, 400);
  }

  const body = await ctx.bodyJson();
  const role = String(body['role'] || 'triage_junior') as PlatformRole;
  const allowedStaffRoles: PlatformRole[] = ['triage_junior', 'triage_member', 'support', 'moderator'];
  if (!allowedStaffRoles.includes(role)) {
    return jsonResponse({ error: 'Invalid onboarding staff role.' }, 400);
  }
  if (app.requiresAdultOversight && role === 'moderator' && !Boolean(body['confirmAdultOversight'])) {
    return jsonResponse(
      { error: 'Youth safeguarding (16–17): confirm adult supervisor oversight before granting moderation role.' },
      400,
    );
  }

  const applicantUser = ctx.db.users.find((u) => u.id === app.userId);
  if (!applicantUser) return jsonResponse({ error: 'Applicant account no longer exists.' }, 404);

  const now = new Date().toISOString();
  applicantUser.role = role;
  app.permissionsAssigned = true;
  app.assignedRole = role;
  app.assignedByUsername = actor.username;
  app.assignedAt = now;
  app.updatedAt = now;
  app.history.unshift({
    id: `sah_${crypto.randomBytes(4).toString('hex')}`,
    actorUsername: actor.username,
    action: `Explicitly assigned role ${role}`,
    fromStatus: app.status,
    toStatus: app.status,
    note: app.requiresAdultOversight ? '16–17 safeguarding adult oversight confirmed.' : 'Onboarding complete.',
    createdAt: now,
  });
  addAuditLog(
    ctx.db,
    actor.id,
    actor.username,
    'STAFF_PERMISSIONS_ASSIGNED',
    'user',
    applicantUser.id,
    `Explicitly assigned ${role} from application ${app.referenceNumber} (separate from application acceptance).`,
  );
  await ctx.adapter.saveDb(ctx.db);
  return jsonResponse({ application: app });
});

// ============================================================================
// SEARCH SAFETY REPORTS & CONFIGURATION
// ============================================================================
register('POST', '/api/search-safety/report', async (ctx) => {
  const body = await ctx.bodyJson();
  const category = String(body['category'] || 'unknown') as SearchSafetyCategory | 'unknown';
  const explanation = String(body['explanation'] || '').trim().slice(0, 600);
  const rawQuery = String(body['query'] || '').trim();
  if (explanation.length < 10) {
    return jsonResponse({ error: 'Please explain why you believe this restriction was incorrect (min 10 chars).' }, 400);
  }
  const now = new Date().toISOString();
  // Store only sanitized masked preview, never abusive payload verbatim
  const masked = rawQuery ? `${rawQuery.slice(0, 24)}…` : 'Masked search phrase';
  const report: SearchRestrictionReport = {
    id: `srp_${crypto.randomBytes(5).toString('hex')}`,
    reporterUserId: ctx.currentUser?.id || null,
    reporterUsername: ctx.currentUser?.username || 'guest_visitor',
    queryCategory: category,
    maskedQueryPreview: masked,
    userExplanation: explanation,
    status: 'pending',
    reviewerNote: null,
    reviewedBy: null,
    createdAt: now,
    updatedAt: now,
  };
  ctx.db.searchRestrictionReports.unshift(report);
  await ctx.adapter.saveDb(ctx.db);
  return jsonResponse({ report }, 201);
});

register('POST', '/api/staff/search-safety/policy', async (ctx) => {
  const err = requireAuthCheck(ctx);
  if (err) return err;
  const actor = ctx.currentUser!;
  if (!canTeamEnforceModeration(actor.role, actor.teams) && actor.role !== 'founder') {
    return jsonResponse({ error: 'Moderator or Founder required to update Search Safety policy.' }, 403);
  }
  const body = await ctx.bodyJson();
  const cfg = ctx.db.searchSafetyConfig;
  if (typeof body['enabled'] === 'boolean') cfg.enabled = body['enabled'];
  if (typeof body['allowEducationalContext'] === 'boolean') cfg.allowEducationalContext = body['allowEducationalContext'];
  if (typeof body['strictMinorProtection'] === 'boolean') cfg.strictMinorProtection = body['strictMinorProtection'];
  if (typeof body['blockDoxxingQueries'] === 'boolean') cfg.blockDoxxingQueries = body['blockDoxxingQueries'];
  if (typeof body['blockAutomationAbuse'] === 'boolean') cfg.blockAutomationAbuse = body['blockAutomationAbuse'];
  cfg.updatedAt = new Date().toISOString();
  addAuditLog(ctx.db, actor.id, actor.username, 'SEARCH_SAFETY_POLICY_UPDATED', 'search_safety', 'config', 'Updated Search Safety policy toggles.');
  await ctx.adapter.saveDb(ctx.db);
  return jsonResponse({ config: cfg });
});

register('POST', '/api/staff/search-safety/reports/:id/review', async (ctx) => {
  const err = requireAuthCheck(ctx);
  if (err) return err;
  const actor = ctx.currentUser!;
  if (!canTeamEnforceModeration(actor.role, actor.teams) && !canTeamTriageReports(actor.role, actor.teams)) {
    return jsonResponse({ error: 'Staff review permission required.' }, 403);
  }
  const report = (ctx.db.searchRestrictionReports || []).find((r) => r.id === ctx.params.id);
  if (!report) return jsonResponse({ error: 'Report not found.' }, 404);
  const body = await ctx.bodyJson();
  report.status = body['status'] === 'reviewed_adjusted' ? 'reviewed_adjusted' : 'reviewed_upheld';
  report.reviewerNote = String(body['reviewerNote'] || '').trim().slice(0, 400);
  report.reviewedBy = actor.username;
  report.updatedAt = new Date().toISOString();
  await ctx.adapter.saveDb(ctx.db);
  return jsonResponse({ report });
});

// ============================================================================
// SUPPORT CENTRE (ZERO MODERATION VIOLATION TRACKING)
// ============================================================================
register('GET', '/api/support/resources', (ctx) => {
  // CRITICAL PRIVACY SAFEGUARD: Never record Support Centre visits to user activity, moderation, or violation logs!
  const requestedCountry = ctx.url.searchParams.get('country') || ctx.currentUser?.countryOverride;
  const detected = detectCountryFromRequestHeaders(ctx.request.headers, requestedCountry);
  const directory = getSupportResourcesForCountry(detected.countryCode);
  return jsonResponse({
    detectedCountry: {
      countryCode: detected.countryCode,
      countryName: detected.countryName,
      source: detected.source,
    },
    directory,
  });
});

// ============================================================================
// REGIONAL COMPLIANCE & COUNTRY RESTRICTIONS
// ============================================================================
register('GET', '/api/region/status', (ctx) => {
  const detected = detectCountryFromRequestHeaders(ctx.request.headers, ctx.currentUser?.countryOverride);
  const evalRes = evaluateRegionRestrictions(detected.countryCode, ctx.db.regionPolicies);
  return jsonResponse({
    countryCode: detected.countryCode,
    countryName: detected.countryName,
    source: detected.source,
    isProxyOrVpnAdvisory: detected.isProxyOrVpnAdvisory,
    lastCheckedAt: new Date().toISOString(),
    activeRestrictions: evalRes.activeRestrictions,
    primaryNotice: evalRes.primaryNotice,
    featureLabels: REGION_FEATURE_LABELS,
    supportedCountries: Object.entries(COUNTRY_NAMES_MAP).map(([code, name]) => ({ code, name })),
  });
});

register('POST', '/api/region/override', async (ctx) => {
  const body = await ctx.bodyJson();
  const countryCode = String(body['countryCode'] || '').trim().toUpperCase();
  const reason = String(body['reason'] || '').trim().slice(0, 300);
  if (!/^[A-Z]{2}$/.test(countryCode)) {
    return jsonResponse({ error: 'Please choose a valid two-letter country code.' }, 400);
  }
  const detected = detectCountryFromRequestHeaders(ctx.request.headers, null);
  if (ctx.currentUser) {
    ctx.currentUser.countryOverride = countryCode;
    ctx.currentUser.countryCode = countryCode;
  }
  const correction: RegionCorrectionReport = {
    id: `rcr_${crypto.randomBytes(5).toString('hex')}`,
    userId: ctx.currentUser?.id || null,
    detectedCountry: detected.countryCode,
    requestedCountry: countryCode,
    reason: reason || 'User updated regional selection manually.',
    createdAt: new Date().toISOString(),
  };
  ctx.db.regionCorrections.unshift(correction);
  await ctx.adapter.saveDb(ctx.db);
  const evalRes = evaluateRegionRestrictions(countryCode, ctx.db.regionPolicies);
  return jsonResponse({
    countryCode,
    countryName: COUNTRY_NAMES_MAP[countryCode] || countryCode,
    source: 'user_override',
    activeRestrictions: evalRes.activeRestrictions,
    primaryNotice: evalRes.primaryNotice,
  });
});

register('POST', '/api/staff/region-compliance/policy', async (ctx) => {
  const err = requireAuthCheck(ctx);
  if (err) return err;
  const actor = ctx.currentUser!;
  if (actor.role !== 'founder' && actor.role !== 'executive' && actor.role !== 'administrator') {
    return jsonResponse({ error: 'Only Founder, Executive, or Administrator can configure country policies.' }, 403);
  }
  const body = await ctx.bodyJson();
  const countryCode = String(body['countryCode'] || '').trim().toUpperCase();
  if (!/^[A-Z]{2}$/.test(countryCode)) {
    return jsonResponse({ error: 'Valid 2-letter ISO country code required.' }, 400);
  }
  const restrictedFeatures = Array.isArray(body['restrictedFeatures'])
    ? (body['restrictedFeatures'] as RegionFeatureKey[]).filter((f) => f in REGION_FEATURE_LABELS)
    : [];
  const enabled = Boolean(body['enabled']);
  const legalReviewApproved = Boolean(body['legalReviewApproved']);
  const reason = String(body['reason'] || 'Regional regulatory requirement').trim().slice(0, 320);
  const legalReviewerNote = String(body['legalReviewerNote'] || '').trim().slice(0, 320);
  const policyAnchor = String(body['policyAnchor'] || 'terms').trim();
  const effectiveAt = String(body['effectiveAt'] || new Date().toISOString());
  const now = new Date().toISOString();

  let policy = ctx.db.regionPolicies.find((p) => p.countryCode === countryCode);
  if (!policy) {
    policy = {
      id: `reg_${countryCode.toLowerCase()}`,
      countryCode,
      countryName: COUNTRY_NAMES_MAP[countryCode] || countryCode,
      enabled,
      legalReviewApproved,
      legalReviewerNote,
      effectiveAt,
      restrictedFeatures,
      restrictedCategories: [],
      reason,
      policyAnchor,
      updatedAt: now,
      updatedBy: actor.username,
    };
    ctx.db.regionPolicies.unshift(policy);
  } else {
    policy.enabled = enabled;
    policy.legalReviewApproved = legalReviewApproved;
    policy.legalReviewerNote = legalReviewerNote;
    policy.effectiveAt = effectiveAt;
    policy.restrictedFeatures = restrictedFeatures;
    policy.reason = reason;
    policy.policyAnchor = policyAnchor;
    policy.updatedAt = now;
    policy.updatedBy = actor.username;
  }

  addAuditLog(
    ctx.db,
    actor.id,
    actor.username,
    'REGION_POLICY_UPDATED',
    'region_policy',
    policy.id,
    `Updated policy for ${countryCode} (enabled=${enabled}, legalReviewed=${legalReviewApproved}, features=${restrictedFeatures.join(',') || 'none'}).`,
  );
  await ctx.adapter.saveDb(ctx.db);
  return jsonResponse({ policy });
});

register('GET', '/api/staff/region-compliance/preview', (ctx) => {
  const err = requireAuthCheck(ctx);
  if (err) return err;
  const code = (ctx.url.searchParams.get('country') || 'US').trim().toUpperCase();
  const evalRes = evaluateRegionRestrictions(code, ctx.db.regionPolicies);
  return jsonResponse({
    countryCode: code,
    countryName: COUNTRY_NAMES_MAP[code] || code,
    ...evalRes,
  });
});

// ============================================================================
// FAIR DISCOVERY SIGNALS, EXPLANATIONS, CREATOR ANALYTICS & INDEXER
// ============================================================================
register('POST', '/api/videos/:id/signal', async (ctx) => {
  const err = requireAuthCheck(ctx);
  if (err) return err;
  const video = ctx.db.videos.find((v) => v.id === ctx.params.id);
  if (!video) return jsonResponse({ error: 'Video not found.' }, 404);
  const user = ctx.currentUser!;
  if (!user.recState) user.recState = createDefaultRecommendationState();
  const body = await ctx.bodyJson();
  const signalType = String(body['type'] || '');
  const watchSeconds = Math.max(0, Math.min(3600, Number(body['watchSeconds'] || 0)));
  const topics = extractDiscoveryTopics(video);

  if (watchSeconds > 0) {
    user.recState.watchSecondsByVideoId[video.id] =
      (user.recState.watchSecondsByVideoId[video.id] || 0) + watchSeconds;
    recordWrappedWatchEvent(ctx.db, user, video, watchSeconds, false);
  }
  if (signalType === 'more_like_this' || signalType === 'repeated_view' || watchSeconds >= 10) {
    for (const t of topics) {
      user.recState.topicWeights[t] = Math.min(10, (user.recState.topicWeights[t] || 0) + 1);
    }
    if (!user.recState.likedCreatorIds.includes(video.creatorId)) {
      user.recState.likedCreatorIds.unshift(video.creatorId);
    }
    if (signalType === 'repeated_view' && !user.recState.repeatedVideoIds.includes(video.id)) {
      user.recState.repeatedVideoIds.unshift(video.id);
    }
  } else if (signalType === 'skip' || signalType === 'show_less') {
    for (const t of topics) {
      user.recState.topicWeights[t] = Math.max(-5, (user.recState.topicWeights[t] || 0) - 0.8);
    }
    if (!user.recState.skippedVideoIds.includes(video.id)) {
      user.recState.skippedVideoIds.unshift(video.id);
    }
    if (
      signalType === 'show_less' &&
      video.creatorId !== user.id &&
      video.creatorId !== EXTERNAL_SOURCE_ACCOUNT.id &&
      !user.recState.dislikedCreatorIds.includes(video.creatorId)
    ) {
      user.recState.dislikedCreatorIds.unshift(video.creatorId);
    }
  }
  user.recommendationHistoryCount += 1;
  await ctx.adapter.saveDb(ctx.db);
  return jsonResponse({ ok: true, recState: user.recState });
});

register('GET', '/api/videos/:id/why-seeing', (ctx) => {
  const video = ctx.db.videos.find((v) => v.id === ctx.params.id);
  if (!video) return jsonResponse({ error: 'Video not found.' }, 404);
  const viewer = ctx.currentUser;
  const recState = viewer?.recState || createDefaultRecommendationState();
  const followingIds = viewer
    ? new Set(ctx.db.follows.filter((f) => f.followerId === viewer.id).map((f) => f.followingId))
    : new Set<string>();
  const scored = scoreVideoForDiscovery(video, recState, { followingIds });
  return jsonResponse({
    videoId: video.id,
    primaryReason: scored.primaryReason,
    signals: scored.signals,
    isDiscoverySlot: scored.isDiscoverySlot,
    fairnessGuarantee: 'Organic ranking ignores HopPic Plus status and HopPic Promote spending.',
  });
});

register('POST', '/api/recommendations/preferences', async (ctx) => {
  const err = requireAuthCheck(ctx);
  if (err) return err;
  const user = ctx.currentUser!;
  if (!user.recState) user.recState = createDefaultRecommendationState();
  const body = await ctx.bodyJson();

  if (body['reset'] === true) {
    user.recState = createDefaultRecommendationState();
    user.recState.resetAt = new Date().toISOString();
    user.notInterestedVideoIds = [];
    user.notInterestedTags = [];
    user.notInterestedCreatorIds = [];
    user.recommendationHistoryCount = 0;
  } else {
    if (Array.isArray(body['selectedTopics'])) {
      user.recState.selectedTopics = (body['selectedTopics'] as DiscoveryTopic[]).slice(0, 10);
    }
    if (body['saveProfile'] && typeof body['saveProfile'] === 'object') {
      if (!user.isPlus) {
        return jsonResponse({ error: 'Saved recommendation profiles are a HopPic Plus feature.' }, 403);
      }
      const p = body['saveProfile'] as { name?: string; topics?: DiscoveryTopic[] };
      const profile: UserRecommendationProfile = {
        id: `recp_${crypto.randomBytes(4).toString('hex')}`,
        name: String(p.name || 'Custom Mix').trim().slice(0, 40),
        topics: Array.isArray(p.topics) ? p.topics.slice(0, 6) : [],
      };
      user.recState.savedProfiles = [profile, ...(user.recState.savedProfiles || [])].slice(0, 5);
      user.recState.activeProfileId = profile.id;
      user.recState.selectedTopics = profile.topics;
    }
  }
  await ctx.adapter.saveDb(ctx.db);
  return jsonResponse({ recState: user.recState });
});

register('GET', '/api/creator/analytics', (ctx) => {
  const err = requireAuthCheck(ctx);
  if (err) return err;
  const user = ctx.currentUser!;
  const myVideos = ctx.db.videos.filter((v) => v.creatorId === user.id && !v.isArchived);
  const totalViews = myVideos.reduce((acc, v) => acc + (v.viewsCount || 0), 0);
  const totalLikes = myVideos.reduce((acc, v) => acc + (v.likesCount || 0), 0);
  const totalComments = myVideos.reduce((acc, v) => acc + (v.commentsCount || 0), 0);
  const totalSaves = myVideos.reduce((acc, v) => acc + (v.savesCount || 0), 0);
  const totalShares = myVideos.reduce((acc, v) => acc + (v.repostsCount || 0), 0);
  const interactions = totalLikes + totalComments + totalSaves + totalShares;
  const engagementRatePct = totalViews > 0 ? Number(((interactions / totalViews) * 100).toFixed(1)) : 0;

  const summary: CreatorAnalyticsSummary = {
    totalViews,
    totalLikes,
    totalComments,
    totalSaves,
    totalShares,
    engagementRatePct,
    recommendationSharePct: totalViews > 0 ? 64 : 0,
    searchSharePct: totalViews > 0 ? 22 : 0,
    followersSharePct: totalViews > 0 ? 14 : 0,
    reachByDay: [0, 1, 2, 3, 4, 5, 6].map((offset) => {
      const d = new Date(Date.now() - (6 - offset) * 86_400_000).toISOString().slice(0, 10);
      const bucketWeight = [0.1, 0.12, 0.14, 0.13, 0.16, 0.17, 0.18][offset];
      return {
        date: d,
        views: Math.round(totalViews * bucketWeight),
        engagement: Math.round(interactions * bucketWeight),
      };
    }),
    topVideos: [...myVideos]
      .sort((a, b) => b.viewsCount - a.viewsCount)
      .slice(0, 6)
      .map((v) => ({
        id: v.id,
        title: v.title,
        views: v.viewsCount,
        likes: v.likesCount,
        saves: v.savesCount,
        topics: extractDiscoveryTopics(v),
      })),
    antiManipulationNotice:
      'Analytics report aggregate creator performance only; viewer identities and raw personal browsing data are never exposed.',
  };
  return jsonResponse({ summary });
});

register('POST', '/api/staff/indexer/run', async (ctx) => {
  const err = requireAuthCheck(ctx);
  if (err) return err;
  const actor = ctx.currentUser!;
  if (!canTeamManageEngineering(actor.role, actor.teams) && !canTeamEnforceModeration(actor.role, actor.teams) && actor.role !== 'founder') {
    return jsonResponse({ error: 'Authorised staff role required to run catalog indexer.' }, 403);
  }
  const now = new Date().toISOString();
  const seenKeys = new Set<string>();
  let updatedMetadataCount = 0;
  let duplicatesFlaggedCount = 0;
  let brokenEmbedsFlaggedCount = 0;
  let deletedFlaggedCount = 0;

  for (const v of ctx.db.videos) {
    const topics = extractDiscoveryTopics(v);
    if (!v.topics || v.topics.length === 0) {
      v.topics = topics;
      updatedMetadataCount += 1;
    }
    if (!v.language) {
      v.language = 'en';
      updatedMetadataCount += 1;
    }
    const key = (v.externalSourceUrl || v.contentHash || `${v.creatorId}:${v.title.toLowerCase()}`).trim();
    if (seenKeys.has(key)) {
      duplicatesFlaggedCount += 1;
    } else {
      seenKeys.add(key);
    }
    if (v.externalPlatform && !v.videoUrl && !v.externalEmbedUrl) {
      v.availabilityStatus = 'broken_embed';
      brokenEmbedsFlaggedCount += 1;
    } else if (v.availabilityStatus === 'deleted') {
      deletedFlaggedCount += 1;
    } else {
      v.availabilityStatus = 'available';
    }
    v.lastMetadataRefreshAt = now;
  }

  const runRecord: IndexerRunRecord = {
    id: `idx_${crypto.randomBytes(5).toString('hex')}`,
    actorUsername: actor.username,
    checkedCount: ctx.db.videos.length,
    updatedMetadataCount,
    duplicatesFlaggedCount,
    brokenEmbedsFlaggedCount,
    deletedFlaggedCount,
    createdAt: now,
  };
  ctx.db.indexerRuns.unshift(runRecord);
  invalidateCatalogCache();
  addAuditLog(
    ctx.db,
    actor.id,
    actor.username,
    'DISCOVERY_INDEXER_RUN',
    'indexer',
    runRecord.id,
    `Checked ${runRecord.checkedCount} entries, refreshed ${updatedMetadataCount} metadata records.`,
  );
  await ctx.adapter.saveDb(ctx.db);
  return jsonResponse({ run: runRecord });
});

// ============================================================================
// APPEARANCE STUDIO & HOPPIC PLUS ENTITLEMENTS
// ============================================================================
register('PATCH', '/api/appearance', async (ctx) => {
  const err = requireAuthCheck(ctx);
  if (err) return err;
  const user = ctx.currentUser!;
  const body = await ctx.bodyJson();
  const current = user.appearance || createDefaultAppearanceSettings();
  // All appearance themes, layouts, and decorations are free for every HopPic member (Plus removed)
  const nextAppearance = sanitizeAppearanceForTier(body as Record<string, unknown>, true, current);
  user.appearance = nextAppearance;
  if (typeof body['profileTheme'] === 'string' && ['charcoal', 'white', 'forest', 'sapphire'].includes(body['profileTheme'])) {
    user.profileTheme = body['profileTheme'] as 'charcoal' | 'white' | 'forest' | 'sapphire';
  }
  await ctx.adapter.saveDb(ctx.db);
  return jsonResponse({ user: toPrivateAccount(ctx.db, user), appearance: nextAppearance });
});

function computeBillingHmac(payload: string, env: RuntimeEnv): string {
  const secret =
    getEnvVar('HOPPIC_BILLING_WEBHOOK_SECRET', env) ||
    getEnvVar('HOPPIC_SESSION_SECRET', env) ||
    'hoppic-preview-billing-key';
  return crypto.createHmac('sha256', secret).update(payload).digest('hex');
}

register('GET', '/api/plus/status', (ctx) => {
  const user = ctx.currentUser;
  return jsonResponse({
    isPlus: Boolean(user?.isPlus),
    plan: user?.plusPlan || 'free',
    expiresAt: user?.plusExpiresAt || null,
    comparison: HOPPIC_PLUS_COMPARISON,
    pricing: PLUS_PLAN_PRICING,
  });
});

register('POST', '/api/plus/checkout', async (ctx) => {
  const err = requireAuthCheck(ctx);
  if (err) return err;
  const user = ctx.currentUser!;
  const body = await ctx.bodyJson();
  const planId = body['planId'] === 'plus_annual' ? 'plus_annual' : 'plus_monthly';
  const plan = PLUS_PLAN_PRICING[planId];
  const sessionId = `chk_plus_${crypto.randomBytes(8).toString('hex')}`;
  const idempotencyKey = `idem_${crypto.randomBytes(8).toString('hex')}`;
  const tx: PromotionTransactionRecord = {
    id: `tx_${crypto.randomBytes(6).toString('hex')}`,
    kind: 'plus',
    userId: user.id,
    targetId: planId,
    providerSessionId: sessionId,
    idempotencyKey,
    amountUsdCents: plan.usdCents,
    currency: 'USD',
    status: 'pending_checkout',
    createdAt: new Date().toISOString(),
    verifiedAt: null,
  };
  ctx.db.promotionTransactions.unshift(tx);
  await ctx.adapter.saveDb(ctx.db);

  const externalBase = getEnvVar('HOPPIC_CHECKOUT_PROVIDER_URL', ctx.adapter.env);
  const webhookSecretConfigured = Boolean(getEnvVar('HOPPIC_BILLING_WEBHOOK_SECRET', ctx.adapter.env));
  // Never expose signature to client when production billing secret is configured; external provider posts webhook directly.
  const previewSignature = !webhookSecretConfigured
    ? computeBillingHmac(`${sessionId}:${idempotencyKey}`, ctx.adapter.env)
    : undefined;

  return jsonResponse({
    sessionId,
    idempotencyKey,
    planId,
    amountUsdCents: plan.usdCents,
    checkoutUrl: externalBase ? `${externalBase}?session_id=${encodeURIComponent(sessionId)}` : null,
    requiresServerWebhook: true,
    previewSignature,
  });
});

register('POST', '/api/plus/webhook', async (ctx) => {
  const body = await ctx.bodyJson();
  const sessionId = String(body['sessionId'] || '').trim();
  const idempotencyKey = String(body['idempotencyKey'] || '').trim();
  const signature = String(ctx.request.headers.get('x-hoppic-signature') || body['signature'] || '').trim();
  if (!sessionId || !idempotencyKey || !signature) {
    return jsonResponse({ error: 'Missing sessionId, idempotencyKey, or cryptographic signature.' }, 400);
  }
  const expected = computeBillingHmac(`${sessionId}:${idempotencyKey}`, ctx.adapter.env);
  if (signature.length !== expected.length || !crypto.timingSafeEqual(Buffer.from(signature), Buffer.from(expected))) {
    return jsonResponse({ error: 'Invalid payment webhook signature.' }, 403);
  }

  const tx = ctx.db.promotionTransactions.find(
    (t) => t.kind === 'plus' && t.providerSessionId === sessionId && t.idempotencyKey === idempotencyKey,
  );
  if (!tx) return jsonResponse({ error: 'Checkout transaction not found.' }, 404);
  if (tx.status === 'verified_paid') {
    const owner = ctx.db.users.find((u) => u.id === tx.userId);
    return jsonResponse({ ok: true, idempotentReplay: true, user: owner ? toPrivateAccount(ctx.db, owner) : null });
  }

  const owner = ctx.db.users.find((u) => u.id === tx.userId);
  if (!owner) return jsonResponse({ error: 'Subscriber account not found.' }, 404);

  const planId = (tx.targetId === 'plus_annual' ? 'plus_annual' : 'plus_monthly') as PlusPlanId;
  const days = planId === 'plus_annual' ? 365 : 30;
  tx.status = 'verified_paid';
  tx.verifiedAt = new Date().toISOString();
  owner.isPlus = true;
  owner.plusPlan = planId;
  owner.plusExpiresAt = new Date(Date.now() + days * 86_400_000).toISOString();
  addAuditLog(ctx.db, owner.id, owner.username, 'HOPPIC_PLUS_ACTIVATED', 'user', owner.id, `Verified HopPic Plus activation (${planId}).`);
  await ctx.adapter.saveDb(ctx.db);
  return jsonResponse({ ok: true, user: toPrivateAccount(ctx.db, owner) });
});

// ============================================================================
// HOPPIC PROMOTE — CREATOR ADVERTISING & STAFF AD MODERATION
// ============================================================================
register('GET', '/api/promote/campaigns/mine', (ctx) => {
  const err = requireAuthCheck(ctx);
  if (err) return err;
  const campaigns = (ctx.db.promotions || []).filter((p) => p.creatorId === ctx.currentUser!.id);
  const myVideos = ctx.db.videos.filter((v) => v.creatorId === ctx.currentUser!.id && !v.isArchived);
  return jsonResponse({
    campaigns,
    eligibleVideos: myVideos.map((v) => ({
      id: v.id,
      title: v.title,
      eligibility: canVideoBePromoted(v),
    })),
  });
});

register('POST', '/api/promote/quote', async (ctx) => {
  const err = requireAuthCheck(ctx);
  if (err) return err;
  const body = await ctx.bodyJson();
  const budgetUsdCents = Number(body['budgetUsdCents'] || 1000);
  const durationDays = Number(body['durationDays'] || 7);
  const targetRegions = Array.isArray(body['targetRegions']) ? body['targetRegions'] : ['US'];
  return jsonResponse({ quote: calculatePromotionQuote(budgetUsdCents, durationDays, targetRegions.length) });
});

register('POST', '/api/promote/campaigns', async (ctx) => {
  const err = requireAuthCheck(ctx);
  if (err) return err;
  const user = ctx.currentUser!;
  const detected = detectCountryFromRequestHeaders(ctx.request.headers, user.countryOverride);
  const regionEval = evaluateRegionRestrictions(detected.countryCode, ctx.db.regionPolicies);
  if (regionEval.activeRestrictions.includes('promote_ads')) {
    return jsonResponse(
      { error: 'HopPic Promote campaigns are not currently available in your region due to local requirements.' },
      403,
    );
  }
  const body = await ctx.bodyJson();
  const videoId = String(body['videoId'] || '').trim();
  const promotionTitle = String(body['promotionTitle'] || '').trim().slice(0, 90);
  const targetRegions = Array.isArray(body['targetRegions']) && body['targetRegions'].length > 0
    ? (body['targetRegions'] as string[]).map((r) => String(r).trim().toUpperCase()).slice(0, 10)
    : ['US'];
  const contentCategory = (String(body['contentCategory'] || 'Entertainment') as DiscoveryTopic);
  const audienceSetting =
    body['audienceSetting'] === 'adult_18_plus_compliant' ? 'adult_18_plus_compliant' : 'general_non_sensitive';
  const durationDays = Math.min(30, Math.max(1, Number(body['durationDays'] || 7)));
  const budgetUsdCents = Math.min(250_000, Math.max(500, Math.round(Number(body['budgetUsdCents'] || 1000))));

  const video = ctx.db.videos.find((v) => v.id === videoId && v.creatorId === user.id);
  if (!video) return jsonResponse({ error: 'Selected video not found on your account.' }, 404);
  const eligibility = canVideoBePromoted(video);
  if (!eligibility.ok) return jsonResponse({ error: eligibility.reason || 'Video cannot be promoted.' }, 400);
  if (promotionTitle.length < 4) {
    return jsonResponse({ error: 'Promotion headline must be at least 4 characters.' }, 400);
  }

  const quote = calculatePromotionQuote(budgetUsdCents, durationDays, targetRegions.length);
  const now = new Date().toISOString();
  const sessionId = `chk_promo_${crypto.randomBytes(8).toString('hex')}`;
  const idempotencyKey = `idem_${crypto.randomBytes(8).toString('hex')}`;
  const campaign: PromotionCampaignRecord = {
    id: `prm_ad_${crypto.randomBytes(5).toString('hex')}`,
    creatorId: user.id,
    creatorUsername: user.username,
    videoId: video.id,
    videoTitle: video.title,
    promotionTitle,
    targetRegions,
    contentCategory,
    audienceSetting,
    durationDays: quote.durationDays,
    budgetUsdCents: quote.budgetUsdCents,
    spentUsdCents: 0,
    estimatedImpressions: quote.estimatedImpressions,
    impressionsCount: 0,
    qualifiedViewsCount: 0,
    engagementCount: 0,
    status: 'Pending Review',
    paymentVerified: false,
    paymentSessionId: sessionId,
    reviewerId: null,
    reviewerNote: null,
    refundNote: null,
    createdAt: now,
    updatedAt: now,
  };

  const tx: PromotionTransactionRecord = {
    id: `tx_${crypto.randomBytes(6).toString('hex')}`,
    kind: 'promote',
    userId: user.id,
    targetId: campaign.id,
    providerSessionId: sessionId,
    idempotencyKey,
    amountUsdCents: quote.budgetUsdCents,
    currency: 'USD',
    status: 'pending_checkout',
    createdAt: now,
    verifiedAt: null,
  };

  ctx.db.promotions.unshift(campaign);
  ctx.db.promotionTransactions.unshift(tx);
  await ctx.adapter.saveDb(ctx.db);

  const externalBase = getEnvVar('HOPPIC_CHECKOUT_PROVIDER_URL', ctx.adapter.env);
  const webhookSecretConfigured = Boolean(getEnvVar('HOPPIC_BILLING_WEBHOOK_SECRET', ctx.adapter.env));
  const previewSignature = !webhookSecretConfigured
    ? computeBillingHmac(`${sessionId}:${idempotencyKey}`, ctx.adapter.env)
    : undefined;

  return jsonResponse(
    {
      campaign,
      quote,
      sessionId,
      idempotencyKey,
      checkoutUrl: externalBase ? `${externalBase}?session_id=${encodeURIComponent(sessionId)}` : null,
      previewSignature,
    },
    201,
  );
});

register('POST', '/api/promote/webhook', async (ctx) => {
  const body = await ctx.bodyJson();
  const sessionId = String(body['sessionId'] || '').trim();
  const idempotencyKey = String(body['idempotencyKey'] || '').trim();
  const signature = String(ctx.request.headers.get('x-hoppic-signature') || body['signature'] || '').trim();
  if (!sessionId || !idempotencyKey || !signature) {
    return jsonResponse({ error: 'Missing sessionId, idempotencyKey, or cryptographic signature.' }, 400);
  }
  const expected = computeBillingHmac(`${sessionId}:${idempotencyKey}`, ctx.adapter.env);
  if (signature.length !== expected.length || !crypto.timingSafeEqual(Buffer.from(signature), Buffer.from(expected))) {
    return jsonResponse({ error: 'Invalid payment webhook signature.' }, 403);
  }

  const tx = ctx.db.promotionTransactions.find(
    (t) => t.kind === 'promote' && t.providerSessionId === sessionId && t.idempotencyKey === idempotencyKey,
  );
  if (!tx) return jsonResponse({ error: 'Promotion checkout transaction not found.' }, 404);
  const campaign = ctx.db.promotions.find((p) => p.id === tx.targetId);
  if (!campaign) return jsonResponse({ error: 'Campaign not found.' }, 404);
  if (tx.status === 'verified_paid') {
    return jsonResponse({ ok: true, idempotentReplay: true, campaign });
  }

  tx.status = 'verified_paid';
  tx.verifiedAt = new Date().toISOString();
  campaign.paymentVerified = true;
  campaign.status = 'Pending Review';
  campaign.updatedAt = new Date().toISOString();
  addAuditLog(
    ctx.db,
    campaign.creatorId,
    campaign.creatorUsername,
    'PROMOTE_PAYMENT_VERIFIED',
    'promotion',
    campaign.id,
    `Payment verified ($${(tx.amountUsdCents / 100).toFixed(2)}); campaign awaiting staff review.`,
  );
  await ctx.adapter.saveDb(ctx.db);
  return jsonResponse({ ok: true, campaign });
});

register('POST', '/api/promote/campaigns/:id/action', async (ctx) => {
  const err = requireAuthCheck(ctx);
  if (err) return err;
  const campaign = (ctx.db.promotions || []).find(
    (p) => p.id === ctx.params.id && p.creatorId === ctx.currentUser!.id,
  );
  if (!campaign) return jsonResponse({ error: 'Campaign not found.' }, 404);
  const body = await ctx.bodyJson();
  const action = String(body['action'] || '');
  const now = new Date().toISOString();
  if (action === 'pause' && campaign.status === 'Active') {
    campaign.status = 'Paused';
  } else if (action === 'resume' && campaign.status === 'Paused') {
    campaign.status = 'Active';
  } else if (action === 'cancel' && ['Pending Review', 'Active', 'Paused'].includes(campaign.status)) {
    campaign.status = 'Cancelled';
    const remaining = Math.max(0, campaign.budgetUsdCents - campaign.spentUsdCents);
    campaign.refundNote = campaign.paymentVerified
      ? `Unused budget ($${(remaining / 100).toFixed(2)}) queued for provider refund.`
      : 'Unpaid campaign cancelled prior to checkout completion.';
  } else {
    return jsonResponse({ error: 'Invalid campaign state transition.' }, 400);
  }
  campaign.updatedAt = now;
  await ctx.adapter.saveDb(ctx.db);
  return jsonResponse({ campaign });
});

register('POST', '/api/promote/ads/:id/report', async (ctx) => {
  const campaign = (ctx.db.promotions || []).find((p) => p.id === ctx.params.id);
  if (!campaign) return jsonResponse({ error: 'Sponsored campaign not found.' }, 404);
  const body = await ctx.bodyJson();
  const reason = String(body['reason'] || '').trim().slice(0, 120);
  const details = String(body['details'] || '').trim().slice(0, 500);
  if (!reason) return jsonResponse({ error: 'Please select a reason for reporting this promotion.' }, 400);
  const report: AdReportRecord = {
    id: `adr_${crypto.randomBytes(5).toString('hex')}`,
    promotionId: campaign.id,
    reporterId: ctx.currentUser?.id || null,
    reporterUsername: ctx.currentUser?.username || 'guest',
    reason,
    details,
    status: 'open',
    createdAt: new Date().toISOString(),
  };
  ctx.db.adReports.unshift(report);
  await ctx.adapter.saveDb(ctx.db);
  return jsonResponse({ report }, 201);
});

register('POST', '/api/staff/promote/:id/review', async (ctx) => {
  const err = requireAuthCheck(ctx);
  if (err) return err;
  const actor = ctx.currentUser!;
  if (!canTeamEnforceModeration(actor.role, actor.teams) && actor.role !== 'founder' && actor.role !== 'administrator') {
    return jsonResponse({ error: 'Authorised staff role required to review promotions.' }, 403);
  }
  const campaign = (ctx.db.promotions || []).find((p) => p.id === ctx.params.id);
  if (!campaign) return jsonResponse({ error: 'Campaign not found.' }, 404);
  const body = await ctx.bodyJson();
  const nextStatus = String(body['status'] || '') as PromotionStatus;
  if (!['Active', 'Paused', 'Rejected', 'Completed'].includes(nextStatus)) {
    return jsonResponse({ error: 'Invalid review decision.' }, 400);
  }
  if (nextStatus === 'Active' && !campaign.paymentVerified) {
    return jsonResponse({ error: 'Cannot activate campaign before payment verification succeeds.' }, 400);
  }
  campaign.status = nextStatus;
  campaign.reviewerId = actor.id;
  campaign.reviewerNote = String(body['note'] || '').trim().slice(0, 400);
  campaign.updatedAt = new Date().toISOString();
  addAuditLog(
    ctx.db,
    actor.id,
    actor.username,
    'PROMOTE_CAMPAIGN_REVIEWED',
    'promotion',
    campaign.id,
    `Set campaign "${campaign.promotionTitle}" -> ${nextStatus}.`,
  );
  await ctx.adapter.saveDb(ctx.db);
  return jsonResponse({ campaign });
});

// ============================================================================
// STAFF SIDEBAR ENDPOINTS: USERS, VIDEO MANAGEMENT, ANALYTICS & SYSTEM HEALTH
// ============================================================================
register('GET', '/api/staff/users', (ctx) => {
  const err = requireAuthCheck(ctx);
  if (err) return err;
  const actor = ctx.currentUser!;
  const canView =
    canTeamEnforceModeration(actor.role, actor.teams) ||
    actor.role === 'founder' ||
    actor.role === 'administrator' ||
    actor.role === 'executive' ||
    actor.role === 'support';
  if (!canView) {
    return jsonResponse({ error: 'Authorised staff access required for User Lookup.' }, 403);
  }

  const q = (ctx.url.searchParams.get('q') || '').trim().toLowerCase();
  const standingFilter = (ctx.url.searchParams.get('standing') || 'all').trim();
  const roleFilter = (ctx.url.searchParams.get('role') || 'all').trim();
  const limitRaw = Number(ctx.url.searchParams.get('limit'));
  const offsetRaw = Number(ctx.url.searchParams.get('offset'));
  const limit = Number.isFinite(limitRaw) && limitRaw > 0 ? Math.min(100, Math.round(limitRaw)) : 40;
  const offset = Number.isFinite(offsetRaw) && offsetRaw >= 0 ? Math.round(offsetRaw) : 0;

  const filtered = ctx.db.users.filter((u) => {
    if (standingFilter !== 'all' && u.accountState !== standingFilter) return false;
    if (roleFilter !== 'all' && u.role !== roleFilter) return false;
    if (q) {
      return (
        u.username.toLowerCase().includes(q) ||
        u.displayName.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        u.id.toLowerCase().includes(q)
      );
    }
    return true;
  });

  const page = filtered.slice(offset, offset + limit).map((u) => {
    const pub = toPublicUser(ctx.db, u);
    const uploadsCount = ctx.db.videos.filter((v) => v.creatorId === u.id).length;
    const enforcementCount = (ctx.db.enforcementRecords || []).filter((e) => e.userId === u.id).length;
    return {
      ...pub,
      ageCategory: u.ageCategory,
      restrictionReason: u.restrictionReason,
      restrictionExpiresAt: u.restrictionExpiresAt,
      uploadsCount,
      enforcementCount,
    };
  });

  return jsonResponse({
    users: page,
    totalCount: filtered.length,
    offset,
    limit,
    hasMore: offset + page.length < filtered.length,
  });
});

register('POST', '/api/staff/users/:id/action', async (ctx) => {
  const err = requireAuthCheck(ctx);
  if (err) return err;
  const actor = ctx.currentUser!;
  if (!canTeamEnforceModeration(actor.role, actor.teams) && actor.role !== 'founder' && actor.role !== 'administrator') {
    return jsonResponse({ error: 'Authorised Moderation, Admin, or Founder role required.' }, 403);
  }
  const target = ctx.db.users.find((u) => u.id === ctx.params.id);
  if (!target) return jsonResponse({ error: 'Account not found.' }, 404);
  if (target.role === 'founder' && actor.id !== target.id) {
    return jsonResponse({ error: 'Founder account standing cannot be modified by another staff account.' }, 403);
  }

  const body = await ctx.bodyJson();
  const action = String(body['action'] || '');
  const reason = String(body['reason'] || '').trim().slice(0, 320);
  const now = new Date().toISOString();

  if (action === 'restore') {
    target.accountState = 'normal';
    target.restrictionReason = null;
    target.restrictionExpiresAt = null;
    addAuditLog(ctx.db, actor.id, actor.username, 'USER_STANDING_RESTORED', 'user', target.id, reason || `Restored @${target.username} standing to normal.`);
  } else if (action === 'warn' || action === 'limit' || action === 'suspend') {
    if (!reason) {
      return jsonResponse({ error: 'Provide a clear reason for moderation enforcement.' }, 400);
    }
    if (action === 'limit') {
      target.accountState = 'limited';
      target.restrictionReason = reason;
      target.restrictionExpiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
    } else if (action === 'suspend') {
      target.accountState = 'suspended';
      target.restrictionReason = reason;
      target.restrictionExpiresAt = null;
      ctx.db.sessions = ctx.db.sessions.filter((s) => s.userId !== target.id);
    }
    const enfRecord: EnforcementDecisionRecord = {
      id: `enf_${crypto.randomBytes(5).toString('hex')}`,
      userId: target.id,
      username: target.username,
      actionType: action === 'warn' ? 'warning' : action === 'limit' ? 'limit' : 'suspension',
      policySection: 'Community Guidelines & Staff Review',
      reason,
      targetVideoId: null,
      evidenceNote: `Staff action triggered by @${actor.username}`,
      internalCaseNote: reason,
      actorId: actor.id,
      actorUsername: actor.username,
      appealStatus: 'none',
      appealReason: null,
      appealOutcomeNote: null,
      appealReviewerId: null,
      appealSubmittedAt: null,
      appealResolvedAt: null,
      expiresAt: target.restrictionExpiresAt,
      createdAt: now,
      updatedAt: now,
    };
    ctx.db.enforcementRecords.unshift(enfRecord);
    addAuditLog(ctx.db, actor.id, actor.username, `USER_${action.toUpperCase()}`, 'user', target.id, `${action} on @${target.username}: ${reason}`);
  } else if (action === 'update_role') {
    if (actor.role !== 'founder') {
      return jsonResponse({ error: 'Only the verified Founder can change platform roles.' }, 403);
    }
    const nextRole = String(body['role'] || '') as PlatformRole;
    const assignableRoles: PlatformRole[] = [
      'executive',
      'administrator',
      'developer',
      'moderator',
      'support',
      'triage_lead',
      'triage_member',
      'triage_junior',
      'approved_creator',
      'standard',
    ];
    if (!assignableRoles.includes(nextRole) || target.id === actor.id) {
      return jsonResponse({ error: 'Invalid target role assignment.' }, 400);
    }
    target.role = nextRole;
    target.triageBadge = nextRole.startsWith('triage_') ? 'Report Triage Member' : null;
    ctx.db.sessions = ctx.db.sessions.filter((s) => s.userId !== target.id);
    addAuditLog(ctx.db, actor.id, actor.username, 'STAFF_ROLE_UPDATED', 'user', target.id, `Updated @${target.username} role -> ${nextRole}.`);
  } else {
    return jsonResponse({ error: 'Invalid user management action.' }, 400);
  }

  await ctx.adapter.saveDb(ctx.db);
  return jsonResponse({ user: toPublicUser(ctx.db, target) });
});

register('GET', '/api/staff/videos', (ctx) => {
  const err = requireAuthCheck(ctx);
  if (err) return err;
  const actor = ctx.currentUser!;
  const canManage =
    canTeamEnforceModeration(actor.role, actor.teams) ||
    canTeamPushViralVideo(actor.role, actor.teams) ||
    actor.role === 'founder' ||
    actor.role === 'administrator' ||
    actor.role === 'executive';
  if (!canManage) {
    return jsonResponse({ error: 'Authorised staff access required for Video Management.' }, 403);
  }

  const q = (ctx.url.searchParams.get('q') || '').trim().toLowerCase();
  const storageClass = (ctx.url.searchParams.get('storageClass') || 'all').trim();
  const editCategory = (ctx.url.searchParams.get('editCategory') || 'all').trim();
  const status = (ctx.url.searchParams.get('status') || 'all').trim();
  const limitRaw = Number(ctx.url.searchParams.get('limit'));
  const offsetRaw = Number(ctx.url.searchParams.get('offset'));
  const limit = Number.isFinite(limitRaw) && limitRaw > 0 ? Math.min(80, Math.round(limitRaw)) : 36;
  const offset = Number.isFinite(offsetRaw) && offsetRaw >= 0 ? Math.round(offsetRaw) : 0;

  const filtered = ctx.db.videos.filter((v) => {
    const resolvedClass = resolveVideoStorageClass(v);
    if (storageClass !== 'all' && resolvedClass !== storageClass) return false;
    if (editCategory !== 'all' && v.editCategory !== editCategory) return false;
    if (status === 'restricted' && v.safetyClass !== 'restricted') return false;
    if (status === 'archived' && !v.isArchived) return false;
    if (status === 'broken' && v.availabilityStatus !== 'broken_embed' && v.availabilityStatus !== 'deleted') return false;
    if (status === 'duplicate' && !v.duplicateFlagged) return false;
    if (status === 'active' && (v.isArchived || v.safetyClass === 'restricted' || v.availabilityStatus !== 'available')) {
      return false;
    }
    if (q) {
      return (
        v.title.toLowerCase().includes(q) ||
        v.creatorUsername.toLowerCase().includes(q) ||
        v.soundTitle.toLowerCase().includes(q) ||
        v.id.toLowerCase().includes(q)
      );
    }
    return true;
  });

  const paged = filtered.slice(offset, offset + limit).map((v) => enrichVideo(ctx.db, v, actor));
  return jsonResponse({
    videos: paged,
    totalCount: filtered.length,
    offset,
    limit,
    hasMore: offset + paged.length < filtered.length,
  });
});

register('POST', '/api/staff/videos/:id/action', async (ctx) => {
  const err = requireAuthCheck(ctx);
  if (err) return err;
  const actor = ctx.currentUser!;
  const videoIdx = ctx.db.videos.findIndex((v) => v.id === ctx.params.id);
  if (videoIdx === -1) return jsonResponse({ error: 'Video not found.' }, 404);
  const video = ctx.db.videos[videoIdx];

  const body = await ctx.bodyJson();
  const action = String(body['action'] || '');
  const reason = String(body['reason'] || '').trim().slice(0, 240);

  if (action === 'make_viral' || action === 'clear_viral') {
    if (!canTeamPushViralVideo(actor.role, actor.teams)) {
      return jsonResponse({ error: 'Authorised staff or Creator Relations role required for viral push controls.' }, 403);
    }
    video.viralBoostActive = action === 'make_viral';
    if (action === 'make_viral') video.viralSeenViewerIds = [];
    addAuditLog(
      ctx.db,
      actor.id,
      actor.username,
      action === 'make_viral' ? 'VIDEO_VIRAL_PUSHED' : 'VIDEO_VIRAL_CLEARED',
      'video',
      video.id,
      `${action === 'make_viral' ? 'Enabled' : 'Cleared'} one-time viral push on "${video.title}".`,
    );
  } else if (['restrict', 'restore', 'remove', 'clear_duplicate'].includes(action)) {
    if (!canTeamEnforceModeration(actor.role, actor.teams) && actor.role !== 'founder' && actor.role !== 'administrator') {
      return jsonResponse({ error: 'Authorised Moderation, Administrator, or Founder role required.' }, 403);
    }
    if (action === 'restrict') {
      video.safetyClass = 'restricted';
      video.viralBoostActive = false;
      addAuditLog(ctx.db, actor.id, actor.username, 'VIDEO_RESTRICTED', 'video', video.id, reason || `Restricted "${video.title}" from discovery feeds.`);
    } else if (action === 'restore') {
      video.safetyClass = 'safe';
      video.isArchived = false;
      video.archivedAt = null;
      video.availabilityStatus = 'available';
      video.duplicateFlagged = false;
      addAuditLog(ctx.db, actor.id, actor.username, 'VIDEO_RESTORED', 'video', video.id, reason || `Restored "${video.title}" to eligible feeds.`);
    } else if (action === 'clear_duplicate') {
      video.duplicateFlagged = false;
      addAuditLog(ctx.db, actor.id, actor.username, 'VIDEO_DUPLICATE_CLEARED', 'video', video.id, `Cleared duplicate review flag on "${video.title}".`);
    } else if (action === 'remove') {
      ctx.db.videos.splice(videoIdx, 1);
      ctx.db.comments = ctx.db.comments.filter((c) => c.videoId !== video.id);
      if (video.videoUrl && video.rightsBasis !== 'authorised_embed') {
        await queueAssetReplacementCleanup(ctx.db, video.creatorId, video.videoUrl, 'video', 'orphaned', ctx.adapter);
      }
      addAuditLog(ctx.db, actor.id, actor.username, 'VIDEO_REMOVED_STAFF', 'video', video.id, reason || `Removed "${video.title}" from HopPic.`);
      invalidateCatalogCache();
      await ctx.adapter.saveDb(ctx.db);
      return jsonResponse({ removed: true, videoId: video.id });
    }
  } else {
    return jsonResponse({ error: 'Unsupported video moderation action.' }, 400);
  }

  invalidateCatalogCache();
  await ctx.adapter.saveDb(ctx.db);
  return jsonResponse({ video: enrichVideo(ctx.db, video, actor) });
});

register('GET', '/api/staff/analytics', (ctx) => {
  const err = requireAuthCheck(ctx);
  if (err) return err;
  const actor = ctx.currentUser!;
  const allowed =
    canTeamEnforceModeration(actor.role, actor.teams) ||
    canTeamManageEngineering(actor.role, actor.teams) ||
    canTeamReviewCreatorApplications(actor.role, actor.teams) ||
    canTeamPushViralVideo(actor.role, actor.teams) ||
    actor.role === 'founder' ||
    actor.role === 'administrator' ||
    actor.role === 'executive';
  if (!allowed) {
    return jsonResponse({ error: 'Authorised staff access required for Platform Analytics.' }, 403);
  }

  const db = ctx.db;
  const directUploadedVideos = db.videos.filter((v) => resolveVideoStorageClass(v) === 'direct_upload').length;
  const externalIndexedVideos = db.videos.length - directUploadedVideos;
  const editVideosCount = db.videos.filter((v) => classifyEditCategory(v).isEdit).length;
  const threshold5mMs = Date.now() - 5 * 60 * 1000;
  const activeUsers5m = new Set(
    db.sessions.filter((s) => Date.parse(s.lastSeenAt || '') >= threshold5mMs).map((s) => s.userId),
  ).size;

  const totalViews = db.videos.reduce((acc, v) => acc + (v.viewsCount || 0), 0);
  const totalLikes = db.videos.reduce((acc, v) => acc + (v.likesCount || 0), 0);
  const totalSaves = db.videos.reduce((acc, v) => acc + (v.savesCount || 0), 0);
  const totalComments = db.videos.reduce((acc, v) => acc + (v.commentsCount || 0), 0);

  const uploadsLast7Days = [0, 1, 2, 3, 4, 5, 6].map((idx) => {
    const dayDate = new Date(Date.now() - (6 - idx) * 86_400_000).toISOString().slice(0, 10);
    const matching = db.videos.filter((v) => (v.createdAt || '').slice(0, 10) === dayDate);
    return {
      date: dayDate,
      directUploads: matching.filter((v) => resolveVideoStorageClass(v) === 'direct_upload').length,
      externalIndexed: matching.filter((v) => resolveVideoStorageClass(v) === 'external_index').length,
    };
  });

  const editMap = new Map<EditCategory, { count: number; totalViews: number }>();
  const topicMap = new Map<DiscoveryTopic, number>();
  for (const v of db.videos) {
    const cat = classifyEditCategory(v);
    if (cat.isEdit) {
      const prev = editMap.get(cat.editCategory) || { count: 0, totalViews: 0 };
      prev.count += 1;
      prev.totalViews += v.viewsCount || 0;
      editMap.set(cat.editCategory, prev);
    }
    for (const t of extractDiscoveryTopics(v)) {
      topicMap.set(t, (topicMap.get(t) || 0) + 1);
    }
  }

  const analytics: PlatformAnalyticsPayload = {
    totalVideos: db.videos.length,
    directUploadedVideos,
    externalIndexedVideos,
    editVideosCount,
    totalViews,
    totalLikes,
    totalSaves,
    totalComments,
    activeUsers5m,
    totalSignedUpUsers: db.users.filter((u) => u.id !== EXTERNAL_SOURCE_ACCOUNT.id).length,
    approvedCreatorsCount: db.users.filter((u) => u.creatorStatus === 'approved' && u.id !== EXTERNAL_SOURCE_ACCOUNT.id).length,
    categoryBreakdown: Array.from(editMap.entries())
      .map(([category, info]) => ({ category, count: info.count, totalViews: info.totalViews }))
      .sort((a, b) => b.count - a.count || b.totalViews - a.totalViews),
    topicBreakdown: Array.from(topicMap.entries())
      .map(([topic, count]) => ({ topic, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 10),
    uploadsLast7Days,
  };

  return jsonResponse({ analytics });
});

register('GET', '/api/staff/system-health', (ctx) => {
  const err = requireAuthCheck(ctx);
  if (err) return err;
  const actor = ctx.currentUser!;
  const allowed =
    canTeamManageEngineering(actor.role, actor.teams) ||
    canTeamEnforceModeration(actor.role, actor.teams) ||
    actor.role === 'founder' ||
    actor.role === 'administrator' ||
    actor.role === 'executive';
  if (!allowed) {
    return jsonResponse({ error: 'Authorised Engineering or Staff access required for System Health.' }, 403);
  }

  const db = ctx.db;
  const jobs = db.videoProcessingJobs || [];
  const cacheStats = getCatalogTelemetryStats();
  const activeAssetBytes = db.mediaAssets.filter((a) => a.status === 'active').reduce((acc, a) => acc + (a.sizeBytes || 0), 0);
  const directUploadsCount = db.videos.filter((v) => resolveVideoStorageClass(v) === 'direct_upload').length;
  const bunnyConfigured = isBunnyConfigured(ctx.adapter.env);
  const cloudinaryConfigured = isCloudinaryConfigured(ctx.adapter.env);
  const supabaseConfigured = isSupabaseConfigured(ctx.adapter.env);
  const failedCount = jobs.filter((j) => j.status === 'failed').length;

  const health: SystemHealthPayload = {
    runtime: ctx.adapter.runtime === 'worker' ? 'cloudflare_worker' : 'nodejs',
    status: failedCount > 5 ? 'degraded' : 'healthy',
    timestamp: new Date().toISOString(),
    database: {
      provider: supabaseConfigured ? 'supabase_postgres' : ctx.adapter.runtime === 'worker' ? 'cloudflare_kv' : 'local_json',
      connected: true,
      schemaVersion: '004_scalable_video_and_edits',
    },
    objectStorage: {
      activeProvider: bunnyConfigured ? 'bunny_cdn' : cloudinaryConfigured ? 'cloudinary' : supabaseConfigured ? 'supabase_storage' : 'local_beta',
      cloudinaryConfigured,
      supabaseConfigured,
      cdnDeliveryEnabled: bunnyConfigured || cloudinaryConfigured,
      maxDirectUploadBytes: getMaxDirectUploadBytes(ctx.adapter.env),
      poolUsedBytes: Math.max(db.config.storageUsedBytes || 0, activeAssetBytes),
      poolQuotaBytes: db.config.storageQuotaBytes,
    },
    videoCapacity: {
      directUploadsCount,
      externalIndexedCount: db.videos.length - directUploadsCount,
      trackedMediaAssetsCount: db.mediaAssets.length,
      thumbnailReadyCount: db.videos.filter((v) => v.thumbnailStatus === 'ready' || Boolean(v.posterUrl)).length,
      thumbnailFailedCount: db.videos.filter((v) => v.thumbnailStatus === 'failed').length,
    },
    processingQueue: {
      pendingCount: jobs.filter((j) => j.status === 'pending').length,
      processingCount: jobs.filter((j) => j.status === 'processing').length,
      readyCount: jobs.filter((j) => j.status === 'ready').length,
      failedCount,
      recentJobs: jobs.slice(0, 30),
    },
    cacheAndBandwidth: {
      entriesCount: cacheStats.entriesCount,
      maxEntries: cacheStats.maxEntries,
      hits: cacheStats.hits,
      misses: cacheStats.misses,
      hitRatePct: cacheStats.hitRatePct,
      invalidations: cacheStats.invalidations,
      bandwidthServedBytes: cacheStats.bandwidthServedBytes,
      requestsServedCount: cacheStats.requestsServedCount,
    },
  };

  return jsonResponse({ health });
});

register('POST', '/api/staff/processing-jobs/:id/retry', async (ctx) => {
  const err = requireAuthCheck(ctx);
  if (err) return err;
  const actor = ctx.currentUser!;
  if (!canTeamManageEngineering(actor.role, actor.teams) && actor.role !== 'founder' && actor.role !== 'administrator') {
    return jsonResponse({ error: 'Engineering, Administrator, or Founder role required to retry processing jobs.' }, 403);
  }
  const job = (ctx.db.videoProcessingJobs || []).find((j) => j.id === ctx.params.id);
  if (!job) return jsonResponse({ error: 'Processing job not found.' }, 404);

  const video = ctx.db.videos.find((v) => v.id === job.videoId);
  const now = new Date().toISOString();
  job.attempts += 1;
  job.updatedAt = now;

  if (!video) {
    job.status = 'failed';
    job.lastError = 'Associated video record no longer exists.';
  } else {
    video.processingStatus = 'ready';
    video.thumbnailStatus = video.posterUrl || video.videoUrl ? 'ready' : 'failed';
    if (!video.editCategory) {
      const c = classifyEditCategory(video);
      video.editCategory = c.editCategory;
      video.isEdit = c.isEdit;
    }
    video.editQualityScore = computeEditQualityScore(video).score;
    job.status = 'ready';
    job.lastError = null;
  }

  invalidateCatalogCache();
  addAuditLog(
    ctx.db,
    actor.id,
    actor.username,
    'VIDEO_PROCESSING_RETRIED',
    'processing_job',
    job.id,
    `Retried job for video ${job.videoId} (attempt #${job.attempts}) -> ${job.status}.`,
  );
  await ctx.adapter.saveDb(ctx.db);
  return jsonResponse({ job, video: video ? enrichVideo(ctx.db, video, actor) : null });
});

register('GET', '/api/videos/limits', (ctx) => {
  const maxDirectUploadBytes = getMaxDirectUploadBytes(ctx.adapter.env);
  const storageProviders = buildStorageProvidersDiagnostics(
    ctx.adapter.env,
    Boolean(ctx.adapter.saveLocalUpload),
  );
  return jsonResponse({
    maxDirectUploadBytes,
    maxDirectUploadMb: Math.round(maxDirectUploadBytes / (1024 * 1024)),
    storageMode:
      storageProviders.activeProvider === 'cloudinary'
        ? 'cloudinary_cdn'
        : storageProviders.activeProvider,
    storageProviders,
  });
});

register('GET', '/api/videos/:id', (ctx) => {
  const id = (ctx.params.id || '').trim();
  if (!id) return jsonResponse({ error: 'Video ID is required.' }, 400);
  const db = ctx.db;
  const viewer = ctx.currentUser;
  const video = db.videos.find((v) => v.id === id);
  if (!video) return jsonResponse({ error: 'Video not found.' }, 404);

  const creator = db.users.find((u) => u.id === video.creatorId);
  const isOwner = Boolean(viewer && viewer.id === video.creatorId);
  const isStaff = Boolean(viewer && hasStaffConsoleAccess(viewer.role, viewer.teams));
  const isPrivileged = isOwner || isStaff;

  if (!isPrivileged) {
    if (isUserHiddenPublicly(creator)) {
      return jsonResponse({ error: 'Video is not available.' }, 404);
    }
    if (video.availabilityStatus === 'deleted' || video.safetyClass === 'restricted') {
      return jsonResponse({ error: 'Video is not available.' }, 404);
    }
    if (video.isArchived || video.visibility === 'draft') {
      return jsonResponse({ error: 'Video is not available.' }, 404);
    }
    if (viewer?.blockedUserIds.includes(video.creatorId) || creator?.blockedUserIds.includes(viewer?.id || '')) {
      return jsonResponse({ error: 'Video unavailable due to account block settings.' }, 403);
    }
    if (video.visibility === 'creator_beta' && (!viewer || viewer.creatorStatus !== 'approved')) {
      return jsonResponse({ error: 'This video is restricted to approved creators.' }, 403);
    }
  }

  return jsonResponse({ video: enrichVideo(db, video, viewer) });
});

// ============================================================================
// HOPPIC LIVE (PRIVATE BETA)
// ============================================================================
const LIVE_REQUIRED_FOLLOWERS = 100;
const LIVE_REQUIRED_UPLOADS = 5;

function getLiveEligibilityInfo(db: StoredDatabase, user: StoredUser) {
  const followersCount = db.follows.filter((f) => f.followingId === user.id).length;
  const uploadsCount = db.videos.filter(
    (v) => v.creatorId === user.id && v.rightsBasis !== 'authorised_embed' && v.availabilityStatus !== 'deleted',
  ).length;
  if (user.accountState === 'suspended' || Boolean(user.deletionScheduledAt)) {
    return {
      eligible: false,
      reason: 'Your account status does not currently permit broadcasting.',
      followersCount,
      requiredFollowers: LIVE_REQUIRED_FOLLOWERS,
      uploadsCount,
      requiredUploads: LIVE_REQUIRED_UPLOADS,
    };
  }
  if (user.creatorStatus === 'approved' || user.role !== 'standard') {
    return {
      eligible: true,
      reason: 'Approved creator or staff access granted.',
      followersCount,
      requiredFollowers: LIVE_REQUIRED_FOLLOWERS,
      uploadsCount,
      requiredUploads: LIVE_REQUIRED_UPLOADS,
    };
  }
  if (followersCount >= LIVE_REQUIRED_FOLLOWERS || uploadsCount >= LIVE_REQUIRED_UPLOADS) {
    return {
      eligible: true,
      reason: 'You meet the HopPic LIVE creator requirements.',
      followersCount,
      requiredFollowers: LIVE_REQUIRED_FOLLOWERS,
      uploadsCount,
      requiredUploads: LIVE_REQUIRED_UPLOADS,
    };
  }
  return {
    eligible: false,
    reason: `Reach ${LIVE_REQUIRED_FOLLOWERS} followers (${followersCount}/${LIVE_REQUIRED_FOLLOWERS}) or upload ${LIVE_REQUIRED_UPLOADS} videos (${uploadsCount}/${LIVE_REQUIRED_UPLOADS}) to unlock HopPic LIVE.`,
    followersCount,
    requiredFollowers: LIVE_REQUIRED_FOLLOWERS,
    uploadsCount,
    requiredUploads: LIVE_REQUIRED_UPLOADS,
  };
}

register('GET', '/api/live/eligibility', (ctx) => {
  const user = ctx.currentUser;
  if (!user) {
    return jsonResponse({
      betaMode: false,
      eligible: false,
      reason: `Sign in and reach ${LIVE_REQUIRED_FOLLOWERS} followers or upload ${LIVE_REQUIRED_UPLOADS} videos to go LIVE.`,
      followersCount: 0,
      requiredFollowers: LIVE_REQUIRED_FOLLOWERS,
      uploadsCount: 0,
      requiredUploads: LIVE_REQUIRED_UPLOADS,
      notice: 'HopPic LIVE uses crisp real-time WebRTC video. Ended streams and their chat are permanently deleted automatically.',
    });
  }
  const check = getLiveEligibilityInfo(ctx.db, user);
  return jsonResponse({
    betaMode: false,
    ...check,
    notice: 'HopPic LIVE uses crisp real-time WebRTC video. Ended streams and their chat are permanently deleted automatically.',
  });
});

register('GET', '/api/live/streams', async (ctx) => {
  const db = ctx.db;
  const viewer = ctx.currentUser;
  // Auto-prune any ended streams & orphaned comments so stale streams never appear
  const beforeLen = (db.liveStreams || []).length;
  const activeOnly = (db.liveStreams || []).filter((s) => s.status === 'live');
  if (activeOnly.length !== beforeLen) {
    const activeIds = new Set(activeOnly.map((s) => s.id));
    db.liveStreams = activeOnly;
    db.liveComments = (db.liveComments || []).filter((c) => activeIds.has(c.streamId));
    await ctx.adapter.saveDb(db);
  }
  const live = activeOnly
    .filter((s) => {
      if (viewer?.blockedUserIds.includes(s.hostUserId)) return false;
      if (s.visibility === 'public') return true;
      if (!viewer) return false;
      if (s.hostUserId === viewer.id) return true;
      if (s.visibility === 'followers') {
        return db.follows.some((f) => f.followerId === viewer.id && f.followingId === s.hostUserId);
      }
      return viewer.role !== 'standard' || viewer.creatorStatus === 'approved';
    })
    .map((s) => {
      const host = db.users.find((u) => u.id === s.hostUserId);
      return {
        ...s,
        hostUsername: host?.username || s.hostUsername,
        hostDisplayName: host?.displayName || s.hostDisplayName,
        hostAvatarUrl: host ? host.avatarUrl || '' : s.hostAvatarUrl || '',
      };
    });
  return jsonResponse({ streams: live });
});

register('POST', '/api/live/streams', async (ctx) => {
  const err = requireAuthCheck(ctx);
  if (err) return err;
  const db = ctx.db;
  const user = ctx.currentUser!;
  const elig = getLiveEligibilityInfo(db, user);
  if (!elig.eligible) return jsonResponse({ error: elig.reason }, 403);

  const body = await ctx.bodyJson();
  const title = String(body['title'] || '').trim().slice(0, 90);
  const category = String(body['category'] || 'Creative Edits').trim().slice(0, 50);
  const vis = ['public', 'followers', 'beta_private'].includes(String(body['visibility']))
    ? (body['visibility'] as LiveStreamRecord['visibility'])
    : 'public';
  const allowComments = body['allowComments'] !== false;
  const thumbnailUrl = typeof body['thumbnailUrl'] === 'string' && body['thumbnailUrl'].startsWith('data:image/')
    ? body['thumbnailUrl'].slice(0, 240_000)
    : '';
  if (!title) return jsonResponse({ error: 'Stream title is required.' }, 400);

  if (!Array.isArray(db.liveStreams)) db.liveStreams = [];
  // Permanently remove any prior stream by this host (and its chat)
  const removedIds = new Set(
    db.liveStreams.filter((s) => s.hostUserId === user.id || s.status !== 'live').map((s) => s.id),
  );
  for (const rid of removedIds) clearLiveRoom(rid);
  db.liveStreams = db.liveStreams.filter((s) => !removedIds.has(s.id));
  db.liveComments = (db.liveComments || []).filter((c) => !removedIds.has(c.streamId));

  const stream: LiveStreamRecord = {
    id: `live_${crypto.randomBytes(6).toString('hex')}`,
    hostUserId: user.id,
    hostUsername: user.username,
    hostDisplayName: user.displayName,
    hostAvatarUrl: user.avatarUrl || '',
    title,
    category,
    visibility: vis,
    allowComments,
    status: 'live',
    thumbnailUrl,
    viewerCount: 0,
    likesCount: 0,
    moderatorIds: [],
    bannedUserIds: [],
    startedAt: new Date().toISOString(),
    endedAt: null,
  };
  db.liveStreams.unshift(stream);
  await ctx.adapter.saveDb(db);
  return jsonResponse({ stream }, 201);
});

register('POST', '/api/live/streams/:id/join', async (ctx) => {
  const db = ctx.db;
  const stream = (db.liveStreams || []).find((s) => s.id === ctx.params.id);
  if (!stream || stream.status !== 'live') {
    return jsonResponse({ error: 'That LIVE stream is no longer active.' }, 404);
  }
  const viewer = ctx.currentUser;
  if (viewer && stream.bannedUserIds.includes(viewer.id)) {
    return jsonResponse({ error: 'You cannot join this livestream.' }, 403);
  }
  const viewerKey = viewer?.id || `guest_${sha256Hex(ctx.clientIp).slice(0, 12)}`;
  stream.viewerCount = touchLiveViewer(stream.id, viewerKey);
  await ctx.adapter.saveDb(db);
  return jsonResponse({ stream, viewerKey });
});

register('POST', '/api/live/streams/:id/leave', async (ctx) => {
  const db = ctx.db;
  const stream = (db.liveStreams || []).find((s) => s.id === ctx.params.id);
  if (!stream) return jsonResponse({ ok: true });
  const viewerKey = ctx.currentUser?.id || `guest_${sha256Hex(ctx.clientIp).slice(0, 12)}`;
  stream.viewerCount = removeLiveViewer(stream.id, viewerKey);
  await ctx.adapter.saveDb(db);
  return jsonResponse({ ok: true });
});

register('POST', '/api/live/streams/:id/heartbeat', async (ctx) => {
  const err = requireAuthCheck(ctx);
  if (err) return err;
  const stream = (ctx.db.liveStreams || []).find((s) => s.id === ctx.params.id);
  if (!stream) return jsonResponse({ error: 'Stream not found.' }, 404);
  return jsonResponse({ viewerCount: stream.viewerCount, likesCount: stream.likesCount });
});

register('GET', '/api/live/streams/:id/signal', (ctx) => {
  const stream = (ctx.db.liveStreams || []).find((s) => s.id === ctx.params.id);
  if (!stream) return jsonResponse({ error: 'Stream not found.' }, 404);
  const afterSeq = Math.max(0, Number(ctx.url.searchParams.get('afterSeq')) || 0);
  const viewerKey =
    ctx.currentUser?.id ||
    ctx.url.searchParams.get('viewerKey') ||
    `guest_${sha256Hex(ctx.clientIp).slice(0, 12)}`;
  if (viewerKey !== stream.hostUserId) {
    stream.viewerCount = touchLiveViewer(stream.id, viewerKey);
  }
  const result = readLiveSignalsForRecipient(stream.id, viewerKey, afterSeq);
  return jsonResponse(result);
});

register('POST', '/api/live/streams/:id/signal', async (ctx) => {
  const stream = (ctx.db.liveStreams || []).find((s) => s.id === ctx.params.id);
  if (!stream || stream.status !== 'live') return jsonResponse({ error: 'Stream ended.' }, 404);
  const body = await ctx.bodyJson();
  const fromUserId =
    ctx.currentUser?.id ||
    (typeof body['viewerKey'] === 'string' && body['viewerKey']) ||
    `guest_${sha256Hex(ctx.clientIp).slice(0, 12)}`;

  if (typeof body['frameDataUrl'] === 'string' && fromUserId === stream.hostUserId) {
    const seq = setLiveLatestFrame(stream.id, body['frameDataUrl'].slice(0, 180_000));
    return jsonResponse({ ok: true, seq });
  }
  const kind = String(body['kind'] || '');
  const targetUserId = typeof body['targetUserId'] === 'string' ? body['targetUserId'] : null;
  if (!kind) return jsonResponse({ error: 'Signal kind required.' }, 400);
  const seq = pushLiveSignal(stream.id, {
    fromUserId,
    targetUserId,
    kind,
    data: body['data'] ?? null,
  });
  return jsonResponse({ ok: true, seq });
});

register('GET', '/api/live/streams/:id/comments', (ctx) => {
  const stream = (ctx.db.liveStreams || []).find((s) => s.id === ctx.params.id);
  if (!stream) return jsonResponse({ error: 'Stream not found.' }, 404);
  const comments = (ctx.db.liveComments || [])
    .filter((c) => c.streamId === stream.id)
    .slice(-100);
  return jsonResponse({ comments, stream });
});

register('POST', '/api/live/streams/:id/comments', async (ctx) => {
  const err = requireAuthCheck(ctx);
  if (err) return err;
  const user = ctx.currentUser!;
  const stream = (ctx.db.liveStreams || []).find((s) => s.id === ctx.params.id);
  if (!stream || stream.status !== 'live') return jsonResponse({ error: 'Stream is not live.' }, 404);
  if (!stream.allowComments) return jsonResponse({ error: 'Live comments are turned off.' }, 403);
  if (stream.bannedUserIds.includes(user.id)) return jsonResponse({ error: 'You are banned from this chat.' }, 403);
  const bodyJson = await ctx.bodyJson();
  const body = String(bodyJson['body'] || '').trim().slice(0, 280);
  if (!body) return jsonResponse({ error: 'Comment required.' }, 400);
  const comment: LiveCommentRecord = {
    id: `lc_${crypto.randomBytes(6).toString('hex')}`,
    streamId: stream.id,
    authorId: user.id,
    authorUsername: user.username,
    authorDisplayName: user.displayName,
    authorAvatarUrl: user.avatarUrl || '',
    body,
    createdAt: new Date().toISOString(),
  };
  if (!Array.isArray(ctx.db.liveComments)) ctx.db.liveComments = [];
  ctx.db.liveComments.push(comment);
  if (ctx.db.liveComments.length > 1000) {
    ctx.db.liveComments = ctx.db.liveComments.slice(-1000);
  }
  await ctx.adapter.saveDb(ctx.db);
  return jsonResponse({ comment }, 201);
});

register('DELETE', '/api/live/comments/:id', async (ctx) => {
  const err = requireAuthCheck(ctx);
  if (err) return err;
  const user = ctx.currentUser!;
  const idx = (ctx.db.liveComments || []).findIndex((c) => c.id === ctx.params.id);
  if (idx === -1) return jsonResponse({ error: 'Comment not found.' }, 404);
  const comment = ctx.db.liveComments![idx];
  const stream = (ctx.db.liveStreams || []).find((s) => s.id === comment.streamId);
  const canDelete =
    comment.authorId === user.id ||
    stream?.hostUserId === user.id ||
    stream?.moderatorIds.includes(user.id) ||
    canTeamEnforceModeration(user.role, user.teams);
  if (!canDelete) return jsonResponse({ error: 'Forbidden.' }, 403);
  ctx.db.liveComments!.splice(idx, 1);
  await ctx.adapter.saveDb(ctx.db);
  return jsonResponse({ ok: true });
});

register('POST', '/api/live/streams/:id/react', async (ctx) => {
  const err = requireAuthCheck(ctx);
  if (err) return err;
  const stream = (ctx.db.liveStreams || []).find((s) => s.id === ctx.params.id);
  if (!stream || stream.status !== 'live') return jsonResponse({ error: 'Stream not found.' }, 404);
  stream.likesCount += 1;
  await ctx.adapter.saveDb(ctx.db);
  return jsonResponse({ likesCount: stream.likesCount });
});

register('POST', '/api/live/streams/:id/ban', async (ctx) => {
  const err = requireAuthCheck(ctx);
  if (err) return err;
  const user = ctx.currentUser!;
  const stream = (ctx.db.liveStreams || []).find((s) => s.id === ctx.params.id);
  if (!stream) return jsonResponse({ error: 'Stream not found.' }, 404);
  if (
    stream.hostUserId !== user.id &&
    !stream.moderatorIds.includes(user.id) &&
    !canTeamEnforceModeration(user.role, user.teams)
  ) {
    return jsonResponse({ error: 'Forbidden.' }, 403);
  }
  const body = await ctx.bodyJson();
  const targetId = String(body['userId'] || '');
  if (targetId && !stream.bannedUserIds.includes(targetId)) {
    stream.bannedUserIds.push(targetId);
  }
  if (Array.isArray(ctx.db.liveComments)) {
    ctx.db.liveComments = ctx.db.liveComments.filter(
      (c) => !(c.streamId === stream.id && c.authorId === targetId),
    );
  }
  await ctx.adapter.saveDb(ctx.db);
  return jsonResponse({ ok: true });
});

register('POST', '/api/live/streams/:id/end', async (ctx) => {
  const err = requireAuthCheck(ctx);
  if (err) return err;
  const user = ctx.currentUser!;
  const stream = (ctx.db.liveStreams || []).find((s) => s.id === ctx.params.id);
  if (!stream) return jsonResponse({ error: 'Stream not found.' }, 404);
  if (stream.hostUserId !== user.id && !canTeamEnforceModeration(user.role, user.teams)) {
    return jsonResponse({ error: 'Forbidden.' }, 403);
  }
  const removedId = stream.id;
  clearLiveRoom(removedId);
  // Permanently delete stream and all live chat comments once ended
  ctx.db.liveStreams = (ctx.db.liveStreams || []).filter((s) => s.id !== removedId);
  ctx.db.liveComments = (ctx.db.liveComments || []).filter((c) => c.streamId !== removedId);
  await ctx.adapter.saveDb(ctx.db);
  return jsonResponse({ ok: true, deleted: true, streamId: removedId });
});

register('DELETE', '/api/live/streams/purge-all', async (ctx) => {
  const err = requireAuthCheck(ctx);
  if (err) return err;
  const user = ctx.currentUser!;
  const founderEmail = getFounderConfiguredEmail(ctx.adapter.env);
  if (!isFounderPrivilegeUser(user, founderEmail) && !canTeamEnforceModeration(user.role, user.teams)) {
    return jsonResponse({ error: 'Only founders or moderators can purge all LIVE streams.' }, 403);
  }
  const purgedStreams = (ctx.db.liveStreams || []).length;
  const purgedComments = (ctx.db.liveComments || []).length;
  for (const s of ctx.db.liveStreams || []) clearLiveRoom(s.id);
  ctx.db.liveStreams = [];
  ctx.db.liveComments = [];
  addAuditLog(
    ctx.db,
    user.id,
    user.username,
    'LIVE_STREAMS_PURGED',
    'live',
    'all',
    `Permanently purged ${purgedStreams} live streams and ${purgedComments} live comments.`,
  );
  await ctx.adapter.saveDb(ctx.db);
  return jsonResponse({ ok: true, purgedStreams, purgedComments });
});

// ============================================================================
// HOPXP: PROGRESSION, LEVELS & ACHIEVEMENTS (100% FREE, SERVER-AUTHORITATIVE)
// ============================================================================
register('GET', '/api/hopxp/me', async (ctx) => {
  const err = requireAuthCheck(ctx);
  if (err) return err;
  const summary = buildHopXpProfileSummary(ctx.db, ctx.currentUser!, true);
  await ctx.adapter.saveDb(ctx.db);
  return jsonResponse({ summary });
});

register('GET', '/api/users/:id/hopxp', async (ctx) => {
  const target = ctx.db.users.find(
    (u) => (u.id === ctx.params.id || u.username === ctx.params.id) && !isUserHiddenPublicly(u),
  );
  if (!target) return jsonResponse({ error: 'Profile not found.' }, 404);
  const isOwner = Boolean(ctx.currentUser && ctx.currentUser.id === target.id);
  const summary = buildHopXpProfileSummary(ctx.db, target, isOwner);
  await ctx.adapter.saveDb(ctx.db);
  return jsonResponse({ summary });
});

register('PATCH', '/api/hopxp/featured', async (ctx) => {
  const err = requireAuthCheck(ctx);
  if (err) return err;
  const body = await ctx.bodyJson();
  if (body['xp'] !== undefined || body['xpTotal'] !== undefined || body['level'] !== undefined) {
    return jsonResponse({ error: 'Client cannot edit HopXP balance or level directly.' }, 403);
  }
  const rawIds = Array.isArray(body['featuredAchievementIds'])
    ? body['featuredAchievementIds'].map((x) => String(x))
    : null;
  if (!rawIds) {
    return jsonResponse({ error: 'Provide an array of up to 3 unlocked achievement IDs.' }, 400);
  }
  const user = ctx.currentUser!;
  syncUserAchievements(ctx.db, user.id);
  const unlockedSet = new Set(
    (ctx.db.userAchievements || [])
      .filter((a) => a.userId === user.id && Boolean(a.unlockedAt))
      .map((a) => a.achievementId),
  );
  const sanitized: string[] = [];
  for (const id of rawIds) {
    if (!unlockedSet.has(id)) {
      return jsonResponse({ error: 'Only unlocked achievements can be featured on your profile.' }, 403);
    }
    if (!sanitized.includes(id) && sanitized.length < 3) {
      sanitized.push(id);
    }
  }
  user.featuredAchievementIds = sanitized;
  await ctx.adapter.saveDb(ctx.db);
  return jsonResponse({ summary: buildHopXpProfileSummary(ctx.db, user, true) });
});

register('POST', '/api/hopxp/dismiss-milestone', async (ctx) => {
  const err = requireAuthCheck(ctx);
  if (err) return err;
  const body = await ctx.bodyJson();
  const user = ctx.currentUser!;
  const level = Math.max(1, Math.min(user.xpLevel || 1, Number(body['level']) || user.xpLevel || 1));
  user.dismissedMilestoneLevel = Math.max(user.dismissedMilestoneLevel || 1, level);
  await ctx.adapter.saveDb(ctx.db);
  return jsonResponse({ ok: true, dismissedMilestoneLevel: user.dismissedMilestoneLevel });
});

register('POST', '/api/hopxp/award', (ctx) => {
  return jsonResponse(
    { error: 'HopXP is awarded automatically by verified server actions and cannot be set by client requests.' },
    403,
  );
});

register('PATCH', '/api/hopxp/xp', (ctx) => {
  return jsonResponse(
    { error: 'HopXP balance is server-authoritative and cannot be modified by clients.' },
    403,
  );
});

// ============================================================================
// SEGMENT 2 — HOPSTREAKS ROUTES
// ============================================================================
register('GET', '/api/streaks/me', async (ctx) => {
  const err = requireAuthCheck(ctx);
  if (err) return err;
  const tz = ctx.url.searchParams.get('timeZone');
  if (tz) {
    ctx.currentUser!.streakTimeZone = validateTimeZone(tz);
    await ctx.adapter.saveDb(ctx.db);
  }
  return jsonResponse({ summary: buildHopStreakSummary(ctx.db, ctx.currentUser!) });
});

register('PATCH', '/api/streaks/settings', async (ctx) => {
  const err = requireAuthCheck(ctx);
  if (err) return err;
  const body = await ctx.bodyJson();
  const user = ctx.currentUser!;
  if (typeof body['timeZone'] === 'string') {
    user.streakTimeZone = validateTimeZone(body['timeZone']);
  }
  if (typeof body['friendStreakOptIn'] === 'boolean') {
    user.friendStreakOptIn = body['friendStreakOptIn'];
  }
  await ctx.adapter.saveDb(ctx.db);
  return jsonResponse({ summary: buildHopStreakSummary(ctx.db, user), user: toPrivateAccount(ctx.db, user) });
});

register('POST', '/api/streaks/freeze', async (ctx) => {
  const err = requireAuthCheck(ctx);
  if (err) return err;
  const res = applyStreakFreezeForYesterday(ctx.db, ctx.currentUser!);
  if (!res.ok) return jsonResponse({ error: res.reason || 'Cannot apply streak freeze.' }, 400);
  await ctx.adapter.saveDb(ctx.db);
  return jsonResponse({ ok: true, frozenDay: res.frozenDay, summary: buildHopStreakSummary(ctx.db, ctx.currentUser!) });
});

register('POST', '/api/streaks/set', () => {
  return jsonResponse({ error: 'HopStreaks are calculated server-side from verified activity and cannot be edited by clients.' }, 403);
});

// ============================================================================
// SEGMENT 3 — HOPEVOLUTION ROUTES
// ============================================================================
register('GET', '/api/evolution/me', async (ctx) => {
  const err = requireAuthCheck(ctx);
  if (err) return err;
  const summary = evaluateAndSyncHopEvolution(ctx.db, ctx.currentUser!);
  await ctx.adapter.saveDb(ctx.db);
  return jsonResponse({ summary });
});

register('GET', '/api/users/:id/evolution', async (ctx) => {
  const target = ctx.db.users.find(
    (u) => (u.id === ctx.params.id || u.username === ctx.params.id) && !isUserHiddenPublicly(u),
  );
  if (!target) return jsonResponse({ error: 'Profile not found.' }, 404);
  const summary = evaluateAndSyncHopEvolution(ctx.db, target);
  await ctx.adapter.saveDb(ctx.db);
  return jsonResponse({ summary });
});

register('PATCH', '/api/evolution/cosmetics', async (ctx) => {
  const err = requireAuthCheck(ctx);
  if (err) return err;
  const body = await ctx.bodyJson();
  if (body['stageId'] !== undefined || body['totalScore'] !== undefined) {
    return jsonResponse({ error: 'Evolution stage and scores are server-authoritative and cannot be modified by clients.' }, 403);
  }
  const res = equipEvolutionCosmetic(ctx.db, ctx.currentUser!, {
    equippedFrameId: body['equippedFrameId'] === null ? null : typeof body['equippedFrameId'] === 'string' ? body['equippedFrameId'] : undefined,
    equippedEffectId: body['equippedEffectId'] === null ? null : typeof body['equippedEffectId'] === 'string' ? body['equippedEffectId'] : undefined,
    equippedBadgeId: body['equippedBadgeId'] === null ? null : typeof body['equippedBadgeId'] === 'string' ? body['equippedBadgeId'] : undefined,
  });
  if (!res.ok) return jsonResponse({ error: res.error }, res.status);
  await ctx.adapter.saveDb(ctx.db);
  return jsonResponse({ summary: res.summary, user: toPrivateAccount(ctx.db, ctx.currentUser!) });
});

register('POST', '/api/evolution/set', () => {
  return jsonResponse({ error: 'HopEvolution progression is computed server-side.' }, 403);
});

// ============================================================================
// SEGMENT 4 — LIVE REACTIONS & INTERACTIVE POLLS
// ============================================================================
register('POST', '/api/content/:targetType/:id/react', async (ctx) => {
  const err = requireAuthCheck(ctx);
  if (err) return err;
  const targetType = ctx.params.targetType as ReactionTargetType;
  if (!['video', 'moment', 'challenge_entry'].includes(targetType)) {
    return jsonResponse({ error: 'Unsupported target type.' }, 400);
  }
  if (!checkRateLimit(`react:${ctx.currentUser!.id}`, 60, 60_000)) {
    return jsonResponse({ error: 'Reaction rate limit reached. Please wait a moment.' }, 429);
  }
  const body = await ctx.bodyJson();
  const reactionType = body['reactionType'] === null ? null : (String(body['reactionType'] || '') as ContentReactionType);
  const res = setContentReaction(ctx.db, ctx.currentUser!, targetType, ctx.params.id, reactionType);
  if (!res.ok) return jsonResponse({ error: res.error }, res.status);
  if (reactionType !== null) {
    recordQuestCounter(ctx.db, ctx.currentUser!, 'reactions', 1);
  }
  await ctx.adapter.saveDb(ctx.db);
  return jsonResponse({ summary: res.summary });
});

register('POST', '/api/videos/:id/poll/vote', async (ctx) => {
  const err = requireAuthCheck(ctx);
  if (err) return err;
  const body = await ctx.bodyJson();
  const optionId = String(body['optionId'] || '').trim();
  const res = voteInteractivePoll(ctx.db, ctx.currentUser!, ctx.params.id, optionId);
  if (!res.ok) return jsonResponse({ error: res.error }, res.status);
  recordQuestCounter(ctx.db, ctx.currentUser!, 'comments', 1);
  await ctx.adapter.saveDb(ctx.db);
  return jsonResponse({ poll: res.poll });
});

register('POST', '/api/videos/:id/poll/close', async (ctx) => {
  const err = requireAuthCheck(ctx);
  if (err) return err;
  const actor = ctx.currentUser!;
  const poll = (ctx.db.interactivePolls || []).find((p) => p.videoId === ctx.params.id);
  if (!poll) return jsonResponse({ error: 'Poll not found.' }, 404);
  if (poll.creatorId !== actor.id && !hasStaffConsoleAccess(actor.role, actor.teams)) {
    return jsonResponse({ error: 'Only the creator or staff can close this poll.' }, 403);
  }
  poll.isClosed = true;
  await ctx.adapter.saveDb(ctx.db);
  return jsonResponse({ ok: true, isClosed: true });
});

// ============================================================================
// SEGMENT 5 — HOPCHALLENGES
// ============================================================================
register('GET', '/api/challenges', (ctx) => {
  const challenges = listChallengesForViewer(ctx.db, ctx.currentUser?.id || null);
  return jsonResponse({ challenges });
});

register('GET', '/api/challenges/:id', (ctx) => {
  const detail = buildChallengeDetail(ctx.db, ctx.params.id, ctx.currentUser || null);
  if (!detail) return jsonResponse({ error: 'Challenge not found.' }, 404);
  return jsonResponse(detail);
});

register('POST', '/api/challenges', async (ctx) => {
  const err = requireAuthCheck(ctx);
  if (err) return err;
  const actor = ctx.currentUser!;
  if (!hasStaffConsoleAccess(actor.role, actor.teams)) {
    return jsonResponse({ error: 'Only authorized HopPic staff can create official challenges.' }, 403);
  }
  const body = await ctx.bodyJson();
  const title = String(body['title'] || '').trim();
  const description = String(body['description'] || '').trim();
  const rules = String(body['rules'] || '').trim();
  const category = String(body['category'] || 'All Edits').trim() as HopChallengeRecord['category'];
  const artworkUrl = sanitizeExternalHttpUrl(String(body['artworkUrl'] || '')) || '';
  const votingEnabled = body['votingEnabled'] !== false;
  const isFeatured = Boolean(body['isFeatured']);
  const rewardXp = Math.max(0, Math.min(200, Math.round(Number(body['rewardXp']) || 60)));
  const rewardBadgeLabel = String(body['rewardBadgeLabel'] || 'Challenge Creator').trim().slice(0, 40) || 'Challenge Creator';
  const startsMs = body['startsAt'] ? Date.parse(String(body['startsAt'])) : Date.now();
  const closesMs = body['closesAt'] ? Date.parse(String(body['closesAt'])) : Date.now() + 7 * 86_400_000;

  if (title.length < 3 || title.length > 80) {
    return jsonResponse({ error: 'Challenge title must be 3 to 80 characters.' }, 400);
  }
  if (!Number.isFinite(closesMs) || closesMs <= startsMs) {
    return jsonResponse({ error: 'Closing date must be after start date.' }, 400);
  }

  const now = new Date().toISOString();
  const ch: HopChallengeRecord = {
    id: `chg_${crypto.randomBytes(6).toString('hex')}`,
    title,
    description: description || 'Showcase your best original edit for the community.',
    rules: rules || 'Submit your own original HopPic edit following community guidelines.',
    artworkUrl,
    category,
    status: startsMs > Date.now() ? 'upcoming' : 'active',
    isFeatured,
    votingEnabled,
    startsAt: new Date(startsMs).toISOString(),
    closesAt: new Date(closesMs).toISOString(),
    rewardXp,
    rewardBadgeLabel,
    createdByUserId: actor.id,
    createdByUsername: actor.username,
    entriesCount: 0,
    createdAt: now,
    updatedAt: now,
  };
  if (!Array.isArray(ctx.db.challenges)) ctx.db.challenges = [];
  ctx.db.challenges.unshift(ch);
  recordStaffChallengeAudit(ctx.db, actor, 'CHALLENGE_CREATED', ch.id, `Created challenge "${ch.title}"`);
  await ctx.adapter.saveDb(ctx.db);
  return jsonResponse({ challenge: ch }, 201);
});

register('PATCH', '/api/challenges/:id', async (ctx) => {
  const err = requireAuthCheck(ctx);
  if (err) return err;
  const actor = ctx.currentUser!;
  if (!hasStaffConsoleAccess(actor.role, actor.teams)) {
    return jsonResponse({ error: 'Only authorized HopPic staff can edit or close official challenges.' }, 403);
  }
  const ch = (ctx.db.challenges || []).find((c) => c.id === ctx.params.id);
  if (!ch) return jsonResponse({ error: 'Challenge not found.' }, 404);
  const body = await ctx.bodyJson();
  if (typeof body['title'] === 'string' && body['title'].trim().length >= 3) ch.title = body['title'].trim().slice(0, 80);
  if (typeof body['description'] === 'string') ch.description = body['description'].trim();
  if (typeof body['rules'] === 'string') ch.rules = body['rules'].trim();
  if (typeof body['isFeatured'] === 'boolean') ch.isFeatured = body['isFeatured'];
  if (typeof body['votingEnabled'] === 'boolean') ch.votingEnabled = body['votingEnabled'];
  if (['upcoming', 'active', 'completed'].includes(String(body['status']))) {
    ch.status = body['status'] as HopChallengeRecord['status'];
  }
  if (typeof body['closesAt'] === 'string' && Number.isFinite(Date.parse(body['closesAt']))) {
    ch.closesAt = new Date(Date.parse(body['closesAt'])).toISOString();
  }
  ch.updatedAt = new Date().toISOString();
  recordStaffChallengeAudit(ctx.db, actor, 'CHALLENGE_UPDATED', ch.id, `Updated challenge "${ch.title}" (${ch.status})`);
  await ctx.adapter.saveDb(ctx.db);
  return jsonResponse({ challenge: listChallengesForViewer(ctx.db, actor.id).find((x) => x.id === ch.id) });
});

register('POST', '/api/challenges/:id/submit', async (ctx) => {
  const err = requireAuthCheck(ctx);
  if (err) return err;
  const db = ctx.db;
  const user = ctx.currentUser!;
  const ch = (db.challenges || []).find((c) => c.id === ctx.params.id);
  if (!ch) return jsonResponse({ error: 'Challenge not found.' }, 404);
  if (computeChallengeStatus(ch) !== 'active') {
    return jsonResponse({ error: 'This challenge is not currently accepting submissions.' }, 400);
  }
  const body = await ctx.bodyJson();
  const videoId = String(body['videoId'] || '').trim();
  const note = String(body['note'] || '').trim().slice(0, 180);
  const video = db.videos.find((v) => v.id === videoId && !v.isArchived);
  if (!video) return jsonResponse({ error: 'Video not found.' }, 404);
  if (video.creatorId !== user.id) {
    return jsonResponse({ error: 'You can only submit your own original HopPic videos.' }, 403);
  }
  if (video.visibility !== 'public') {
    return jsonResponse({ error: 'Only public HopPic videos can enter public challenges.' }, 400);
  }
  if (video.rightsBasis === 'authorised_embed') {
    return jsonResponse({ error: 'Challenges require an original upload or creator-licensed edit.' }, 400);
  }
  if (ch.category !== 'All Edits' && video.editCategory && video.editCategory !== ch.category) {
    return jsonResponse({ error: `This challenge requires edits in "${ch.category}".` }, 400);
  }
  if (!Array.isArray(db.challengeEntries)) db.challengeEntries = [];
  if (db.challengeEntries.some((e) => e.challengeId === ch.id && e.creatorId === user.id)) {
    return jsonResponse({ error: 'You have already submitted an entry to this challenge.' }, 409);
  }
  const entry: HopChallengeEntry = {
    id: `che_${crypto.randomBytes(6).toString('hex')}`,
    challengeId: ch.id,
    videoId: video.id,
    creatorId: user.id,
    creatorUsername: user.username,
    creatorDisplayName: user.displayName,
    creatorAvatarUrl: user.avatarUrl || '',
    videoTitle: video.title,
    videoPosterUrl: video.posterUrl,
    videoUrl: video.videoUrl,
    note,
    votesCount: 0,
    createdAt: new Date().toISOString(),
  };
  db.challengeEntries.unshift(entry);
  video.challengeId = ch.id;

  const xpTx = awardHopXp(db, {
    userId: user.id,
    ruleKey: 'challenge_participation',
    reason: `Submitted "${video.title}" to challenge "${ch.title}"`,
    referenceId: ch.id,
    dedupeKey: `challenge_submit:${ch.id}:${user.id}`,
    customXpDelta: Math.min(150, Math.max(25, ch.rewardXp || 50)),
  });
  recordDailyStreakActivity(db, user.id, 'challenge_submit');
  if (xpTx) {
    pushActivityEntry(db, {
      userId: user.id,
      kind: 'challenge_reward',
      title: `Joined challenge: ${ch.title}`,
      detail: `Earned +${xpTx.xpDelta} free HopXP`,
      targetId: ch.id,
    });
  }
  await ctx.adapter.saveDb(db);
  return jsonResponse({ entry, detail: buildChallengeDetail(db, ch.id, user) }, 201);
});

register('POST', '/api/challenges/:id/entries/:entryId/vote', async (ctx) => {
  const err = requireAuthCheck(ctx);
  if (err) return err;
  const db = ctx.db;
  const user = ctx.currentUser!;
  if (!checkRateLimit(`chg_vote:${user.id}`, 30, 60_000)) {
    return jsonResponse({ error: 'Voting rate limit reached. Please wait a moment.' }, 429);
  }
  const ch = (db.challenges || []).find((c) => c.id === ctx.params.id);
  if (!ch) return jsonResponse({ error: 'Challenge not found.' }, 404);
  if (!ch.votingEnabled || computeChallengeStatus(ch) !== 'active') {
    return jsonResponse({ error: 'Community voting is closed for this challenge.' }, 400);
  }
  const entry = (db.challengeEntries || []).find((e) => e.id === ctx.params.entryId && e.challengeId === ch.id);
  if (!entry) return jsonResponse({ error: 'Challenge entry not found.' }, 404);
  if (entry.creatorId === user.id) {
    return jsonResponse({ error: 'Creators cannot vote for their own challenge entry.' }, 403);
  }
  if (!Array.isArray(db.challengeVotes)) db.challengeVotes = [];
  const existing = db.challengeVotes.find((v) => v.challengeId === ch.id && v.userId === user.id);
  if (existing) {
    if (existing.entryId === entry.id) {
      db.challengeVotes = db.challengeVotes.filter((v) => !(v.challengeId === ch.id && v.userId === user.id));
    } else {
      existing.entryId = entry.id;
      existing.createdAt = new Date().toISOString();
    }
  } else {
    db.challengeVotes.push({ challengeId: ch.id, entryId: entry.id, userId: user.id, createdAt: new Date().toISOString() });
  }
  await ctx.adapter.saveDb(db);
  return jsonResponse({ detail: buildChallengeDetail(db, ch.id, user) });
});

// ============================================================================
// SEGMENT 6 — HOPTOGETHER COLLABORATIONS & SHARED DRAFTS
// ============================================================================
register('GET', '/api/collaborations/me', (ctx) => {
  const err = requireAuthCheck(ctx);
  if (err) return err;
  const db = ctx.db;
  const user = ctx.currentUser!;
  const incoming = (db.collaborationInvites || []).filter((i) => i.inviteeId === user.id);
  const outgoing = (db.collaborationInvites || []).filter((i) => i.inviterId === user.id);
  const drafts = (db.sharedDrafts || [])
    .filter((d) => d.ownerId === user.id || d.collaboratorIds.includes(user.id))
    .map((d) => ({
      ...d,
      collaboratorSummaries: d.collaboratorIds.map((cid) => {
        const u = db.users.find((x) => x.id === cid);
        return {
          userId: cid,
          username: u?.username || 'creator',
          displayName: u?.displayName || 'Creator',
          avatarUrl: u?.avatarUrl || '',
        };
      }),
    }));
  return jsonResponse({ incoming, outgoing, drafts });
});

register('POST', '/api/collaborations/invite', async (ctx) => {
  const err = requireAuthCheck(ctx);
  if (err) return err;
  const db = ctx.db;
  const actor = ctx.currentUser!;
  const body = await ctx.bodyJson();
  const targetType = body['targetType'] === 'draft' ? ('draft' as const) : ('video' as const);
  const targetId = String(body['targetId'] || '').trim();
  const username = String(body['username'] || '').trim().replace(/^@/, '').toLowerCase();
  const roleLabel = String(body['roleLabel'] || 'Co-Creator').trim().slice(0, 32) || 'Co-Creator';

  const invitee = db.users.find((u) => u.username.toLowerCase() === username && u.accountState !== 'suspended');
  if (!invitee || invitee.id === actor.id || isBlockedBetween(actor, invitee)) {
    return jsonResponse({ error: 'Cannot invite this account to collaborate.' }, 404);
  }

  let targetTitle = '';
  if (targetType === 'video') {
    const vid = db.videos.find((v) => v.id === targetId && !v.isArchived);
    if (!vid || vid.creatorId !== actor.id) return jsonResponse({ error: 'Only the video owner can invite collaborators.' }, 403);
    targetTitle = vid.title;
  } else {
    const draft = (db.sharedDrafts || []).find((d) => d.id === targetId);
    if (!draft || draft.ownerId !== actor.id) return jsonResponse({ error: 'Only the shared draft owner can invite collaborators.' }, 403);
    targetTitle = draft.title;
  }

  if (!Array.isArray(db.collaborationInvites)) db.collaborationInvites = [];
  if (db.collaborationInvites.some((i) => i.targetType === targetType && i.targetId === targetId && i.inviteeId === invitee.id && (i.status === 'pending' || i.status === 'accepted'))) {
    return jsonResponse({ error: 'Collaboration invite already exists for this creator.' }, 409);
  }

  const inv: CollaborationInviteRecord = {
    id: `col_${crypto.randomBytes(6).toString('hex')}`,
    inviterId: actor.id,
    inviterUsername: actor.username,
    inviterDisplayName: actor.displayName,
    inviterAvatarUrl: actor.avatarUrl || '',
    inviteeId: invitee.id,
    inviteeUsername: invitee.username,
    inviteeDisplayName: invitee.displayName,
    inviteeAvatarUrl: invitee.avatarUrl || '',
    targetType,
    targetId,
    targetTitle,
    roleLabel,
    status: 'pending',
    createdAt: new Date().toISOString(),
    respondedAt: null,
  };
  db.collaborationInvites.unshift(inv);
  const prefs = invitee.notificationPrefs || createDefaultNotificationPreferences();
  if (prefs.collaborationInvites) {
    pushActivityEntry(db, {
      userId: invitee.id,
      kind: 'collaboration_invite',
      title: `@${actor.username} invited you to collaborate`,
      detail: `${targetType === 'draft' ? 'Shared draft' : 'Video'}: "${targetTitle}"`,
      targetId: inv.id,
    });
  }
  await ctx.adapter.saveDb(db);
  return jsonResponse({ invite: inv }, 201);
});

register('POST', '/api/collaborations/:id/respond', async (ctx) => {
  const err = requireAuthCheck(ctx);
  if (err) return err;
  const db = ctx.db;
  const actor = ctx.currentUser!;
  const inv = (db.collaborationInvites || []).find((i) => i.id === ctx.params.id);
  if (!inv) return jsonResponse({ error: 'Collaboration invite not found.' }, 404);
  if (inv.inviteeId !== actor.id) return jsonResponse({ error: 'Only the invited creator can respond.' }, 403);
  const body = await ctx.bodyJson();
  const decision = body['decision'] === 'accepted' ? 'accepted' : body['decision'] === 'declined' ? 'declined' : null;
  if (!decision) return jsonResponse({ error: 'Decision must be accepted or declined.' }, 400);

  inv.status = decision;
  inv.respondedAt = new Date().toISOString();
  if (decision === 'accepted') {
    if (inv.targetType === 'draft') {
      const draft = (db.sharedDrafts || []).find((d) => d.id === inv.targetId);
      if (draft && !draft.collaboratorIds.includes(actor.id)) {
        draft.collaboratorIds.push(actor.id);
        draft.revisions.unshift({
          id: `rev_${crypto.randomBytes(4).toString('hex')}`,
          actorId: actor.id,
          actorUsername: actor.username,
          summary: `@${actor.username} accepted collaborator role (${inv.roleLabel})`,
          createdAt: inv.respondedAt,
        });
      }
    }
    awardHopXp(db, {
      userId: actor.id,
      ruleKey: 'collaboration_action',
      reason: `Joined collaboration on "${inv.targetTitle}"`,
      referenceId: inv.id,
      dedupeKey: `collab_accept:${inv.id}:${actor.id}`,
    });
    awardHopXp(db, {
      userId: inv.inviterId,
      ruleKey: 'collaboration_action',
      reason: `Collaborated with @${actor.username} on "${inv.targetTitle}"`,
      referenceId: inv.id,
      dedupeKey: `collab_accept:${inv.id}:${inv.inviterId}`,
    });
    recordDailyStreakActivity(db, actor.id, 'collaboration_accepted');
    evaluateAndSyncHopEvolution(db, actor);
  }
  await ctx.adapter.saveDb(db);
  return jsonResponse({ invite: inv });
});

register('DELETE', '/api/collaborations/:id', async (ctx) => {
  const err = requireAuthCheck(ctx);
  if (err) return err;
  const db = ctx.db;
  const actor = ctx.currentUser!;
  const inv = (db.collaborationInvites || []).find((i) => i.id === ctx.params.id);
  if (!inv) return jsonResponse({ error: 'Collaboration record not found.' }, 404);
  if (inv.inviterId !== actor.id && inv.inviteeId !== actor.id) {
    return jsonResponse({ error: 'Only the owner or invited collaborator can remove this collaboration.' }, 403);
  }
  inv.status = 'removed';
  inv.respondedAt = new Date().toISOString();
  if (inv.targetType === 'draft') {
    const draft = (db.sharedDrafts || []).find((d) => d.id === inv.targetId);
    if (draft) {
      draft.collaboratorIds = draft.collaboratorIds.filter((id) => id !== inv.inviteeId);
      draft.revisions.unshift({
        id: `rev_${crypto.randomBytes(4).toString('hex')}`,
        actorId: actor.id,
        actorUsername: actor.username,
        summary: `@${actor.username} removed @${inv.inviteeUsername} from draft`,
        createdAt: inv.respondedAt,
      });
    }
  }
  await ctx.adapter.saveDb(db);
  return jsonResponse({ ok: true });
});

register('POST', '/api/drafts', async (ctx) => {
  const err = requireAuthCheck(ctx);
  if (err) return err;
  const db = ctx.db;
  const actor = ctx.currentUser!;
  const body = await ctx.bodyJson();
  const title = String(body['title'] || '').trim();
  if (title.length < 2 || title.length > 100) {
    return jsonResponse({ error: 'Draft title must be 2 to 100 characters.' }, 400);
  }
  const now = new Date().toISOString();
  const draft: SharedDraftProject = {
    id: `dft_${crypto.randomBytes(6).toString('hex')}`,
    ownerId: actor.id,
    ownerUsername: actor.username,
    ownerDisplayName: actor.displayName,
    title,
    caption: String(body['caption'] || '').trim().slice(0, 400),
    hashtags: Array.isArray(body['hashtags']) ? body['hashtags'].map((x) => String(x).trim()).filter(Boolean).slice(0, 8) : [],
    soundTitle: String(body['soundTitle'] || 'Original Audio').trim().slice(0, 80),
    videoFilter: String(body['videoFilter'] || 'none').trim(),
    textOverlay: String(body['textOverlay'] || '').trim().slice(0, 120),
    clipNotes: String(body['clipNotes'] || '').trim().slice(0, 600),
    collaboratorIds: [],
    revisions: [{ id: `rev_${crypto.randomBytes(4).toString('hex')}`, actorId: actor.id, actorUsername: actor.username, summary: 'Created shared draft project', createdAt: now }],
    publishedVideoId: null,
    status: 'active',
    createdAt: now,
    updatedAt: now,
  };
  if (!Array.isArray(db.sharedDrafts)) db.sharedDrafts = [];
  db.sharedDrafts.unshift(draft);
  await ctx.adapter.saveDb(db);
  return jsonResponse({ draft }, 201);
});

register('PATCH', '/api/drafts/:id', async (ctx) => {
  const err = requireAuthCheck(ctx);
  if (err) return err;
  const db = ctx.db;
  const actor = ctx.currentUser!;
  const draft = (db.sharedDrafts || []).find((d) => d.id === ctx.params.id);
  if (!draft) return jsonResponse({ error: 'Draft not found.' }, 404);
  if (draft.ownerId !== actor.id && !draft.collaboratorIds.includes(actor.id)) {
    return jsonResponse({ error: 'You do not have access to this private draft project.' }, 403);
  }
  const body = await ctx.bodyJson();
  const changedFields: string[] = [];
  if (typeof body['title'] === 'string' && body['title'].trim().length >= 2) {
    draft.title = body['title'].trim().slice(0, 100);
    changedFields.push('title');
  }
  if (typeof body['caption'] === 'string') {
    draft.caption = body['caption'].trim().slice(0, 400);
    changedFields.push('caption');
  }
  if (typeof body['clipNotes'] === 'string') {
    draft.clipNotes = body['clipNotes'].trim().slice(0, 600);
    changedFields.push('notes');
  }
  if (typeof body['textOverlay'] === 'string') {
    draft.textOverlay = body['textOverlay'].trim().slice(0, 120);
    changedFields.push('overlay');
  }
  draft.updatedAt = new Date().toISOString();
  draft.revisions.unshift({
    id: `rev_${crypto.randomBytes(4).toString('hex')}`,
    actorId: actor.id,
    actorUsername: actor.username,
    summary: `Edited ${changedFields.join(', ') || 'draft'}`,
    createdAt: draft.updatedAt,
  });
  if (draft.revisions.length > 30) draft.revisions.length = 30;
  await ctx.adapter.saveDb(db);
  return jsonResponse({ draft });
});

register('DELETE', '/api/drafts/:id', async (ctx) => {
  const err = requireAuthCheck(ctx);
  if (err) return err;
  const db = ctx.db;
  const actor = ctx.currentUser!;
  const idx = (db.sharedDrafts || []).findIndex((d) => d.id === ctx.params.id);
  if (idx < 0) return jsonResponse({ error: 'Draft not found.' }, 404);
  if (db.sharedDrafts![idx].ownerId !== actor.id) {
    return jsonResponse({ error: 'Only the draft owner can delete a shared draft project.' }, 403);
  }
  db.sharedDrafts!.splice(idx, 1);
  await ctx.adapter.saveDb(db);
  return jsonResponse({ ok: true });
});

register('POST', '/api/drafts/:id/publish', async (ctx) => {
  const err = requireAuthCheck(ctx);
  if (err) return err;
  const db = ctx.db;
  const actor = ctx.currentUser!;
  const draft = (db.sharedDrafts || []).find((d) => d.id === ctx.params.id);
  if (!draft) return jsonResponse({ error: 'Draft not found.' }, 404);
  if (draft.ownerId !== actor.id) {
    return jsonResponse({ error: 'Only the project owner can publish this collaborative draft.' }, 403);
  }
  const now = new Date().toISOString();
  draft.status = 'published';
  draft.updatedAt = now;
  draft.revisions.unshift({
    id: `rev_${crypto.randomBytes(4).toString('hex')}`,
    actorId: actor.id,
    actorUsername: actor.username,
    summary: 'Marked draft ready / published by owner',
    createdAt: now,
  });
  await ctx.adapter.saveDb(db);
  return jsonResponse({ draft });
});

// ============================================================================
// SEGMENT 7 — HOPMOMENTS (TEMPORARY PHOTO / SHORT-VIDEO / TEXT MOMENTS)
// ============================================================================
register('GET', '/api/moments', (ctx) => {
  const moments = listVisibleMoments(ctx.db, ctx.currentUser || null);
  return jsonResponse({ moments });
});

register('POST', '/api/moments', async (ctx) => {
  const err = requireAuthCheck(ctx);
  if (err) return err;
  const db = ctx.db;
  const user = ctx.currentUser!;
  purgeExpiredMoments(db);

  const ctype = (ctx.request.headers.get('content-type') || '').toLowerCase();
  let mediaType: 'text' | 'image' | 'video' = 'text';
  let mediaUrl = '';
  let caption = '';
  let backgroundTone = '#123B68';
  let audience: 'public' | 'friends' = 'public';

  if (ctype.includes('multipart/form-data')) {
    const form = await ctx.request.formData();
    caption = String(form.get('caption') || '').trim().slice(0, 220);
    backgroundTone = String(form.get('backgroundTone') || '#123B68').trim().slice(0, 32);
    audience = form.get('audience') === 'friends' ? 'friends' : 'public';
    const fileEntry = form.get('media');
    if (fileEntry && fileEntry instanceof File && fileEntry.size > 0) {
      const rawBytes = new Uint8Array(await fileEntry.arrayBuffer());
      const declaredMime = (fileEntry.type || '').toLowerCase();
      const isVid = declaredMime.startsWith('video/');
      const guard = validateUploadSignature(
        rawBytes,
        declaredMime,
        isVid ? 'video' : 'animated_profile_media',
        isVid ? 12 * 1024 * 1024 : 6 * 1024 * 1024,
      );
      if (!guard.ok) {
        return jsonResponse({ error: guard.reason || 'Moment media blocked by Upload Guard.' }, 400);
      }
      mediaType = isVid ? 'video' : 'image';
      const ext = guard.detectedType === 'jpeg' ? 'jpg' : guard.detectedType;
      const filename = `moment_${user.id}_${Date.now()}_${crypto.randomBytes(3).toString('hex')}.${ext}`;
      if (ctx.adapter.saveLocalUpload) {
        mediaUrl = await ctx.adapter.saveLocalUpload(filename, rawBytes);
      } else if (isSupabaseConfigured(ctx.adapter.env)) {
        const res = await uploadToSupabaseStorage({ objectPath: `moments/${user.id}/${filename}`, bytes: rawBytes, contentType: declaredMime }, ctx.adapter.env);
        if (res.ok) mediaUrl = res.publicUrl;
      }
    }
  } else {
    const body = await ctx.bodyJson();
    caption = String(body['caption'] || '').trim().slice(0, 220);
    backgroundTone = String(body['backgroundTone'] || '#123B68').trim().slice(0, 32);
    audience = body['audience'] === 'friends' ? 'friends' : 'public';
    const safeUrl = sanitizeExternalHttpUrl(String(body['mediaUrl'] || ''));
    if (safeUrl) {
      mediaUrl = safeUrl;
      mediaType = body['mediaType'] === 'video' ? 'video' : 'image';
    }
  }

  if (mediaType === 'text' && caption.length < 1) {
    return jsonResponse({ error: 'Add a caption, photo, or short video to publish your HopMoment.' }, 400);
  }

  const nowMs = Date.now();
  const moment: HopMomentRecord = {
    id: `mom_${crypto.randomBytes(6).toString('hex')}`,
    userId: user.id,
    username: user.username,
    displayName: user.displayName,
    avatarUrl: user.avatarUrl || '',
    mediaType,
    mediaUrl,
    caption,
    backgroundTone,
    audience,
    viewsCount: 0,
    viewerIds: [],
    reactionsSummary: { totalCount: 0, counts: { like: 0, love: 0, laugh: 0, surprised: 0, supportive: 0 }, viewerReaction: null },
    createdAt: new Date(nowMs).toISOString(),
    expiresAt: new Date(nowMs + 24 * 60 * 60 * 1000).toISOString(),
  };
  if (!Array.isArray(db.moments)) db.moments = [];
  db.moments.unshift(moment);
  recordDailyStreakActivity(db, user.id, 'moment_posted');
  await ctx.adapter.saveDb(db);
  return jsonResponse({ moment }, 201);
});

register('POST', '/api/moments/:id/view', async (ctx) => {
  purgeExpiredMoments(ctx.db);
  const moment = (ctx.db.moments || []).find((m) => m.id === ctx.params.id);
  if (!moment) return jsonResponse({ error: 'Moment expired or not found.' }, 404);
  if (ctx.currentUser && !moment.viewerIds.includes(ctx.currentUser.id)) {
    moment.viewerIds.push(ctx.currentUser.id);
    moment.viewsCount = moment.viewerIds.length;
    await ctx.adapter.saveDb(ctx.db);
  }
  return jsonResponse({ ok: true, viewsCount: moment.viewsCount });
});

register('POST', '/api/moments/:id/react', async (ctx) => {
  const err = requireAuthCheck(ctx);
  if (err) return err;
  const body = await ctx.bodyJson();
  const reactionType = body['reactionType'] === null ? null : (String(body['reactionType'] || '') as ContentReactionType);
  const res = setContentReaction(ctx.db, ctx.currentUser!, 'moment', ctx.params.id, reactionType);
  if (!res.ok) return jsonResponse({ error: res.error }, res.status);
  await ctx.adapter.saveDb(ctx.db);
  return jsonResponse({ summary: res.summary });
});

register('DELETE', '/api/moments/:id', async (ctx) => {
  const err = requireAuthCheck(ctx);
  if (err) return err;
  const actor = ctx.currentUser!;
  const idx = (ctx.db.moments || []).findIndex((m) => m.id === ctx.params.id);
  if (idx < 0) return jsonResponse({ error: 'Moment not found.' }, 404);
  const target = ctx.db.moments![idx];
  if (target.userId !== actor.id && !canPerformModerationEnforcement(actor.role)) {
    return jsonResponse({ error: 'Forbidden.' }, 403);
  }
  ctx.db.moments!.splice(idx, 1);
  await ctx.adapter.saveDb(ctx.db);
  return jsonResponse({ ok: true });
});

// ============================================================================
// SEGMENT 8 — HOPCOLLECTIONS
// ============================================================================
register('GET', '/api/collections/public', (ctx) => {
  const viewer = ctx.currentUser || null;
  const collections = (ctx.db.collections || [])
    .filter((c) => c.visibility === 'public')
    .map((c) => resolveCollectionForViewer(ctx.db, c, viewer))
    .filter((c): c is HopCollectionRecord => Boolean(c));
  return jsonResponse({ collections });
});

register('GET', '/api/users/:id/collections', (ctx) => {
  const target = ctx.db.users.find((u) => u.id === ctx.params.id || u.username === ctx.params.id);
  if (!target || isUserHiddenPublicly(target)) {
    return jsonResponse({ error: 'Profile not found.' }, 404);
  }
  const viewer = ctx.currentUser || null;
  const collections = (ctx.db.collections || [])
    .filter((c) => c.ownerId === target.id)
    .map((c) => resolveCollectionForViewer(ctx.db, c, viewer))
    .filter((c): c is HopCollectionRecord => Boolean(c));
  return jsonResponse({ collections });
});

register('GET', '/api/collections/:id', (ctx) => {
  const col = (ctx.db.collections || []).find((c) => c.id === ctx.params.id);
  if (!col) return jsonResponse({ error: 'Collection not found.' }, 404);
  const resolved = resolveCollectionForViewer(ctx.db, col, ctx.currentUser || null);
  if (!resolved) return jsonResponse({ error: 'You do not have permission to view this collection.' }, 403);
  return jsonResponse({ collection: resolved });
});

register('POST', '/api/collections', async (ctx) => {
  const err = requireAuthCheck(ctx);
  if (err) return err;
  const db = ctx.db;
  const user = ctx.currentUser!;
  const body = await ctx.bodyJson();
  const title = String(body['title'] || '').trim();
  const description = String(body['description'] || '').trim().slice(0, 260);
  const coverImageUrl = sanitizeExternalHttpUrl(String(body['coverImageUrl'] || '')) || '';
  const visibility = body['visibility'] === 'private' ? ('private' as const) : ('public' as const);
  if (title.length < 2 || title.length > 70) {
    return jsonResponse({ error: 'Collection title must be 2 to 70 characters.' }, 400);
  }
  const initialIds = Array.isArray(body['videoIds'])
    ? body['videoIds'].map((x) => String(x).trim()).filter(Boolean).slice(0, 50)
    : [];
  const now = new Date().toISOString();
  const col: HopCollectionRecord = {
    id: `colset_${crypto.randomBytes(6).toString('hex')}`,
    ownerId: user.id,
    ownerUsername: user.username,
    ownerDisplayName: user.displayName,
    title,
    description,
    coverImageUrl,
    visibility,
    videoIds: initialIds,
    itemsCount: initialIds.length,
    createdAt: now,
    updatedAt: now,
  };
  if (!Array.isArray(db.collections)) db.collections = [];
  db.collections.unshift(col);
  await ctx.adapter.saveDb(db);
  return jsonResponse({ collection: resolveCollectionForViewer(db, col, user) }, 201);
});

register('PATCH', '/api/collections/:id', async (ctx) => {
  const err = requireAuthCheck(ctx);
  if (err) return err;
  const col = (ctx.db.collections || []).find((c) => c.id === ctx.params.id);
  if (!col) return jsonResponse({ error: 'Collection not found.' }, 404);
  if (col.ownerId !== ctx.currentUser!.id) return jsonResponse({ error: 'Forbidden.' }, 403);
  const body = await ctx.bodyJson();
  if (typeof body['title'] === 'string' && body['title'].trim().length >= 2) col.title = body['title'].trim().slice(0, 70);
  if (typeof body['description'] === 'string') col.description = body['description'].trim().slice(0, 260);
  if (body['visibility'] === 'public' || body['visibility'] === 'private') col.visibility = body['visibility'];
  if (typeof body['coverImageUrl'] === 'string') {
    col.coverImageUrl = sanitizeExternalHttpUrl(body['coverImageUrl']) || '';
  }
  col.updatedAt = new Date().toISOString();
  await ctx.adapter.saveDb(ctx.db);
  return jsonResponse({ collection: resolveCollectionForViewer(ctx.db, col, ctx.currentUser!) });
});

register('DELETE', '/api/collections/:id', async (ctx) => {
  const err = requireAuthCheck(ctx);
  if (err) return err;
  const idx = (ctx.db.collections || []).findIndex((c) => c.id === ctx.params.id);
  if (idx < 0) return jsonResponse({ error: 'Collection not found.' }, 404);
  if (ctx.db.collections![idx].ownerId !== ctx.currentUser!.id) return jsonResponse({ error: 'Forbidden.' }, 403);
  ctx.db.collections!.splice(idx, 1);
  await ctx.adapter.saveDb(ctx.db);
  return jsonResponse({ ok: true });
});

register('POST', '/api/collections/:id/items', async (ctx) => {
  const err = requireAuthCheck(ctx);
  if (err) return err;
  const col = (ctx.db.collections || []).find((c) => c.id === ctx.params.id);
  if (!col) return jsonResponse({ error: 'Collection not found.' }, 404);
  if (col.ownerId !== ctx.currentUser!.id) return jsonResponse({ error: 'Forbidden.' }, 403);
  const body = await ctx.bodyJson();
  const videoId = String(body['videoId'] || '').trim();
  const vid = ctx.db.videos.find((v) => v.id === videoId && !v.isArchived);
  if (!vid) return jsonResponse({ error: 'Video not found.' }, 404);
  if (vid.visibility !== 'public' && vid.creatorId !== ctx.currentUser!.id) {
    return jsonResponse({ error: 'You cannot add another creator’s private video to a collection.' }, 403);
  }
  if (!col.videoIds.includes(videoId)) {
    col.videoIds.push(videoId);
    col.updatedAt = new Date().toISOString();
  }
  await ctx.adapter.saveDb(ctx.db);
  return jsonResponse({ collection: resolveCollectionForViewer(ctx.db, col, ctx.currentUser!) });
});

register('PATCH', '/api/collections/:id/reorder', async (ctx) => {
  const err = requireAuthCheck(ctx);
  if (err) return err;
  const col = (ctx.db.collections || []).find((c) => c.id === ctx.params.id);
  if (!col) return jsonResponse({ error: 'Collection not found.' }, 404);
  if (col.ownerId !== ctx.currentUser!.id) return jsonResponse({ error: 'Forbidden.' }, 403);
  const body = await ctx.bodyJson();
  const nextOrder = Array.isArray(body['videoIds']) ? body['videoIds'].map((x) => String(x)) : null;
  if (!nextOrder) return jsonResponse({ error: 'Provide videoIds array.' }, 400);
  const allowed = new Set(col.videoIds);
  const sanitized = nextOrder.filter((id) => allowed.has(id));
  for (const id of col.videoIds) {
    if (!sanitized.includes(id)) sanitized.push(id);
  }
  col.videoIds = sanitized;
  col.updatedAt = new Date().toISOString();
  await ctx.adapter.saveDb(ctx.db);
  return jsonResponse({ collection: resolveCollectionForViewer(ctx.db, col, ctx.currentUser!) });
});

register('DELETE', '/api/collections/:id/items/:videoId', async (ctx) => {
  const err = requireAuthCheck(ctx);
  if (err) return err;
  const col = (ctx.db.collections || []).find((c) => c.id === ctx.params.id);
  if (!col) return jsonResponse({ error: 'Collection not found.' }, 404);
  if (col.ownerId !== ctx.currentUser!.id) return jsonResponse({ error: 'Forbidden.' }, 403);
  col.videoIds = col.videoIds.filter((id) => id !== ctx.params.videoId);
  col.updatedAt = new Date().toISOString();
  await ctx.adapter.saveDb(ctx.db);
  return jsonResponse({ collection: resolveCollectionForViewer(ctx.db, col, ctx.currentUser!) });
});

// ============================================================================
// SEGMENT 9 & 10 — DISCOVERY NOT RELEVANT & NOTIFICATION PREFERENCES
// ============================================================================
register('POST', '/api/discover/not-relevant', async (ctx) => {
  const err = requireAuthCheck(ctx);
  if (err) return err;
  const user = ctx.currentUser!;
  const body = await ctx.bodyJson();
  if (typeof body['videoId'] === 'string' && body['videoId'].trim()) {
    if (!Array.isArray(user.notInterestedVideoIds)) user.notInterestedVideoIds = [];
    if (!user.notInterestedVideoIds.includes(body['videoId'].trim())) {
      user.notInterestedVideoIds.unshift(body['videoId'].trim());
    }
  }
  if (typeof body['creatorId'] === 'string' && body['creatorId'].trim()) {
    if (!Array.isArray(user.notInterestedCreatorIds)) user.notInterestedCreatorIds = [];
    if (!user.notInterestedCreatorIds.includes(body['creatorId'].trim())) {
      user.notInterestedCreatorIds.unshift(body['creatorId'].trim());
    }
  }
  await ctx.adapter.saveDb(ctx.db);
  return jsonResponse({ ok: true, user: toPrivateAccount(ctx.db, user) });
});

register('PATCH', '/api/notifications/preferences', async (ctx) => {
  const err = requireAuthCheck(ctx);
  if (err) return err;
  const user = ctx.currentUser!;
  const body = await ctx.bodyJson();
  const current = user.notificationPrefs || createDefaultNotificationPreferences();
  user.notificationPrefs = {
    roomInvites: typeof body['roomInvites'] === 'boolean' ? body['roomInvites'] : current.roomInvites,
    eventReminders: typeof body['eventReminders'] === 'boolean' ? body['eventReminders'] : current.eventReminders,
    collaborationInvites: typeof body['collaborationInvites'] === 'boolean' ? body['collaborationInvites'] : current.collaborationInvites,
    challengeUpdates: typeof body['challengeUpdates'] === 'boolean' ? body['challengeUpdates'] : current.challengeUpdates,
    streakRemindersMuted: typeof body['streakRemindersMuted'] === 'boolean' ? body['streakRemindersMuted'] : current.streakRemindersMuted,
  };
  await ctx.adapter.saveDb(ctx.db);
  return jsonResponse({ notificationPrefs: user.notificationPrefs, user: toPrivateAccount(ctx.db, user) });
});

// ============================================================================
// PLATFORM UPDATES, POLICY ACKNOWLEDGEMENT, WRAPPED, KUDOS, QUESTS & BOARD
// ============================================================================
register('GET', '/api/updates', (ctx) => {
  const stored = Array.isArray(ctx.db.platformUpdates) ? ctx.db.platformUpdates : [];
  const mergedById = new Map<string, (typeof DEFAULT_PLATFORM_UPDATES)[number]>();
  for (const d of DEFAULT_PLATFORM_UPDATES) mergedById.set(d.id, d);
  for (const s of stored) mergedById.set(s.id, s);
  const updates = Array.from(mergedById.values()).sort(
    (a, b) => Date.parse(b.publishedAt || '') - Date.parse(a.publishedAt || ''),
  );
  const latestVersion = updates[0]?.version || CURRENT_PLATFORM_UPDATE_VERSION;
  const user = ctx.currentUser;
  const pending = user
    ? getPendingPlatformUpdates(
        updates,
        user.lastAcknowledgedUpdateVersion,
        user.dismissedUpdateIds || [],
      )
    : updates;
  const needsPolicyReview = Boolean(
    user && user.agreedPolicyVersion !== CURRENT_POLICY_VERSION,
  );
  return jsonResponse({
    currentPolicyVersion: CURRENT_POLICY_VERSION,
    latestUpdateVersion: latestVersion,
    updates,
    pendingUpdates: pending,
    hasUnacknowledged: pending.length > 0 || needsPolicyReview,
    needsPolicyReview,
    userAgreedPolicyVersion: user?.agreedPolicyVersion ?? null,
    userPolicyAgreedAt: user?.policyAgreedAt ?? null,
  });
});

register('POST', '/api/account/acknowledge-updates', async (ctx) => {
  const err = requireAuthCheck(ctx);
  if (err) return err;
  const body = await ctx.bodyJson();
  const user = ctx.currentUser!;
  const updates =
    Array.isArray(ctx.db.platformUpdates) && ctx.db.platformUpdates.length > 0
      ? ctx.db.platformUpdates
      : DEFAULT_PLATFORM_UPDATES;
  const latestVersion = updates[0]?.version || CURRENT_PLATFORM_UPDATE_VERSION;

  user.lastAcknowledgedUpdateVersion =
    typeof body['version'] === 'string' && body['version'].trim()
      ? body['version'].trim().slice(0, 40)
      : latestVersion;

  if (!Array.isArray(user.dismissedUpdateIds)) user.dismissedUpdateIds = [];
  const markIds = Array.isArray(body['updateIds'])
    ? body['updateIds'].map((x) => String(x).trim()).filter(Boolean)
    : updates.map((u) => u.id);
  for (const id of markIds) {
    if (!user.dismissedUpdateIds.includes(id)) {
      user.dismissedUpdateIds.push(id);
    }
  }
  if (body['agreeToPolicies'] === true) {
    user.agreedPolicyVersion = CURRENT_POLICY_VERSION;
    user.policyAgreedAt = new Date().toISOString();
    addAuditLog(
      ctx.db,
      user.id,
      user.username,
      'POLICY_UPDATE_AGREED',
      'user',
      user.id,
      `Accepted updated policies v${CURRENT_POLICY_VERSION}`,
    );
  }
  await ctx.adapter.saveDb(ctx.db);
  return jsonResponse({
    ok: true,
    user: toPrivateAccount(ctx.db, user),
  });
});

register('POST', '/api/admin/updates', async (ctx) => {
  const err = requireAuthCheck(ctx);
  if (err) return err;
  const actor = ctx.currentUser!;
  if (!hasStaffConsoleAccess(actor.role, actor.teams)) {
    return jsonResponse({ error: 'Authorized HopPic staff role required to publish updates.' }, 403);
  }
  const body = await ctx.bodyJson();
  const title = String(body['title'] || '').trim();
  const summary = String(body['summary'] || '').trim();
  const category = ['feature', 'policy', 'security', 'community'].includes(String(body['category']))
    ? (String(body['category']) as PlatformUpdateAnnouncement['category'])
    : 'feature';
  const version =
    String(body['version'] || '').trim().slice(0, 40) ||
    `${CURRENT_POLICY_VERSION}-${Date.now().toString().slice(-4)}`;
  const policyChanged = body['policyChanged'] === true;
  const highlights = Array.isArray(body['highlights'])
    ? body['highlights'].map((x) => String(x).trim()).filter(Boolean).slice(0, 6)
    : [];
  const affectedDocIds = Array.isArray(body['affectedDocIds'])
    ? body['affectedDocIds']
        .map((x) => String(x).trim())
        .filter((x): x is LegalPolicyDocumentId =>
          ['terms', 'privacy', 'guidelines', 'enforcement', 'copyright', 'retention', 'youth_safety', 'changelog'].includes(x),
        )
    : [];

  if (title.length < 4 || title.length > 120) {
    return jsonResponse({ error: 'Announcement title must be 4 to 120 characters.' }, 400);
  }
  if (summary.length < 10 || summary.length > 500) {
    return jsonResponse({ error: 'Announcement summary must be 10 to 500 characters.' }, 400);
  }

  const announcement: PlatformUpdateAnnouncement = {
    id: `upd_${crypto.randomBytes(6).toString('hex')}`,
    version,
    title,
    summary,
    category,
    highlights: highlights.length > 0 ? highlights : [summary],
    policyChanged,
    affectedDocIds: affectedDocIds.length > 0 ? affectedDocIds : policyChanged ? ['changelog', 'privacy', 'guidelines'] : undefined,
    publishedAt: new Date().toISOString(),
    publishedByUsername: actor.username,
  };
  if (!Array.isArray(ctx.db.platformUpdates)) {
    ctx.db.platformUpdates = [...DEFAULT_PLATFORM_UPDATES];
  }
  ctx.db.platformUpdates.unshift(announcement);
  if (ctx.db.platformUpdates.length > 40) {
    ctx.db.platformUpdates.length = 40;
  }
  addAuditLog(
    ctx.db,
    actor.id,
    actor.username,
    'PLATFORM_UPDATE_PUBLISHED',
    'config',
    announcement.id,
    `Published platform update v${announcement.version}: "${announcement.title}"`,
  );
  await ctx.adapter.saveDb(ctx.db);
  return jsonResponse({ announcement, updates: ctx.db.platformUpdates }, 201);
});

register('GET', '/api/wrapped', async (ctx) => {
  const err = requireAuthCheck(ctx);
  if (err) return err;
  const user = ctx.currentUser!;
  const requestedYear = Number(ctx.url.searchParams.get('year') || '');
  const yr = Number.isFinite(requestedYear) && requestedYear >= 2024 ? requestedYear : 2026;
  const yrKey = String(yr);
  const createdMs = Date.parse(user.createdAt || '');
  const ageDays = Number.isFinite(createdMs) ? (Date.now() - createdMs) / 86_400_000 : 0;
  if (user.wrappedSnapshots?.[yrKey]) {
    return jsonResponse({ wrapped: user.wrappedSnapshots[yrKey], frozen: true, eligible: true });
  }
  if (ageDays < 7) {
    return jsonResponse({ wrapped: null, frozen: false, eligible: false, reason: 'Your account is brand new. Come back once you have spent some time on HopPic!' });
  }
  const summary = buildYearlyWrappedForUser(ctx.db, user, yr);
  if (!user.wrappedSnapshots) user.wrappedSnapshots = {};
  user.wrappedSnapshots[yrKey] = summary;
  await ctx.adapter.saveDb(ctx.db);
  return jsonResponse({ wrapped: summary, frozen: true, eligible: true });
});

register('GET', '/api/wrapped/:year', async (ctx) => {
  const err = requireAuthCheck(ctx);
  if (err) return err;
  const user = ctx.currentUser!;
  const requestedYear = Number(ctx.params.year);
  const yr = Number.isFinite(requestedYear) && requestedYear >= 2024 ? requestedYear : 2026;
  const yrKey = String(yr);
  const createdMs = Date.parse(user.createdAt || '');
  const ageDays = Number.isFinite(createdMs) ? (Date.now() - createdMs) / 86_400_000 : 0;
  if (user.wrappedSnapshots?.[yrKey]) {
    return jsonResponse({ wrapped: user.wrappedSnapshots[yrKey], frozen: true, eligible: true });
  }
  if (ageDays < 7) {
    return jsonResponse({ wrapped: null, frozen: false, eligible: false, reason: 'Your account is brand new. Come back once you have spent some time on HopPic!' });
  }
  const summary = buildYearlyWrappedForUser(ctx.db, user, yr);
  if (!user.wrappedSnapshots) user.wrappedSnapshots = {};
  user.wrappedSnapshots[yrKey] = summary;
  await ctx.adapter.saveDb(ctx.db);
  return jsonResponse({ wrapped: summary, frozen: true, eligible: true });
});

register('POST', '/api/wrapped/:year/respond', async (ctx) => {
  const err = requireAuthCheck(ctx);
  if (err) return err;
  const user = ctx.currentUser!;
  const yrKey = String(Number(ctx.params.year) || 2026);
  const body = await ctx.bodyJson();
  const decision = body['decision'] === 'accepted' ? 'accepted' : 'declined';
  if (!user.wrappedPromptResponses) user.wrappedPromptResponses = {};
  user.wrappedPromptResponses[yrKey] = decision;
  if (decision === 'accepted' && !user.wrappedSnapshots?.[yrKey]) {
    const summary = buildYearlyWrappedForUser(ctx.db, user, Number(yrKey));
    if (!user.wrappedSnapshots) user.wrappedSnapshots = {};
    user.wrappedSnapshots[yrKey] = summary;
  }
  await ctx.adapter.saveDb(ctx.db);
  return jsonResponse({ ok: true, decision, user: toPrivateAccount(ctx.db, user) });
});

register('GET', '/api/videos/:id/kudos', (ctx) => {
  const summary = buildKudosSummaryForVideo(ctx.db, ctx.params.id, ctx.currentUser?.id || null);
  return jsonResponse({ summary });
});

register('POST', '/api/videos/:id/kudos', async (ctx) => {
  const err = requireAuthCheck(ctx);
  if (err) return err;
  if (!checkRateLimit(`kudos:${ctx.currentUser!.id}`, 60, 60_000)) {
    return jsonResponse({ error: 'Kudos rate limit reached. Please wait a moment.' }, 429);
  }
  const body = await ctx.bodyJson();
  const kudosType = String(body['kudosType'] || '').trim() as CreatorKudosType;
  const res = toggleCreatorKudos(ctx.db, ctx.currentUser!, ctx.params.id, kudosType);
  if (!res.ok) return jsonResponse({ error: res.error }, res.status);
  await ctx.adapter.saveDb(ctx.db);
  return jsonResponse({ awarded: res.awarded, summary: res.summary });
});

register('GET', '/api/engagement/quests', (ctx) => {
  const err = requireAuthCheck(ctx);
  if (err) return err;
  const summary = buildUserQuestsSummary(ctx.db, ctx.currentUser!);
  return jsonResponse({ summary });
});

register('POST', '/api/engagement/quests/:questId/claim', async (ctx) => {
  const err = requireAuthCheck(ctx);
  if (err) return err;
  const res = claimUserQuestReward(ctx.db, ctx.currentUser!, ctx.params.questId);
  if (!res.ok) return jsonResponse({ error: res.error }, res.status);
  await ctx.adapter.saveDb(ctx.db);
  return jsonResponse({
    xpAwarded: res.xpAwarded,
    summary: res.summary,
    user: toPrivateAccount(ctx.db, ctx.currentUser!),
  });
});

register('GET', '/api/engagement/leaderboard', (ctx) => {
  const bundle = buildCommunityLeaderboards(ctx.db);
  return jsonResponse({ leaderboard: bundle });
});

// ============================================================================
// HOPPETS (GROWING DAILY COMMUNICATION COMPANIONS) & PERSISTENCE DIAGNOSTICS
// ============================================================================
register('GET', '/api/pets/me', (ctx) => {
  const err = requireAuthCheck(ctx);
  if (err) return err;
  return jsonResponse(buildPetSummary(ctx.db, ctx.currentUser!));
});

register('POST', '/api/pets/adopt', async (ctx) => {
  const err = requireAuthCheck(ctx);
  if (err) return err;
  if (!checkRateLimit(`pet_adopt:${ctx.currentUser!.id}`, 20, 60_000)) {
    return jsonResponse({ error: 'Too many pet updates. Please wait a moment.' }, 429);
  }
  const body = await ctx.bodyJson();
  const res = adoptOrUpdatePet(ctx.db, ctx.currentUser!, {
    name: body['name'],
    species: body['species'],
  });
  if (!res.ok) return jsonResponse({ error: res.error }, res.status);
  await ctx.adapter.saveDb(ctx.db);
  return jsonResponse({
    created: res.created,
    ...buildPetSummary(ctx.db, ctx.currentUser!),
    user: toPrivateAccount(ctx.db, ctx.currentUser!),
  }, res.created ? 201 : 200);
});

register('PATCH', '/api/pets/me', async (ctx) => {
  const err = requireAuthCheck(ctx);
  if (err) return err;
  const body = await ctx.bodyJson();
  const res = adoptOrUpdatePet(ctx.db, ctx.currentUser!, {
    name: body['name'],
    species: body['species'],
  });
  if (!res.ok) return jsonResponse({ error: res.error }, res.status);
  await ctx.adapter.saveDb(ctx.db);
  return jsonResponse({
    ...buildPetSummary(ctx.db, ctx.currentUser!),
    user: toPrivateAccount(ctx.db, ctx.currentUser!),
  });
});

register('POST', '/api/pets/care', async (ctx) => {
  const err = requireAuthCheck(ctx);
  if (err) return err;
  if (!checkRateLimit(`pet_care:${ctx.currentUser!.id}`, 20, 60_000)) {
    return jsonResponse({ error: 'Please slow down—daily pet care is limited to prevent spam.' }, 429);
  }
  const body = await ctx.bodyJson();
  const action = String(body['action'] || '').trim().toLowerCase();
  if (action !== 'feed' && action !== 'play') {
    return jsonResponse({ error: 'Invalid care action. Use feed or play.' }, 400);
  }
  const res = performDailyPetCare(ctx.db, ctx.currentUser!, action);
  if (!res.ok) return jsonResponse({ error: res.error }, res.status);
  await ctx.adapter.saveDb(ctx.db);
  return jsonResponse({
    xpAwarded: res.xpAwarded,
    hopXpAwarded: res.hopXpAwarded,
    ...buildPetSummary(ctx.db, ctx.currentUser!),
    user: toPrivateAccount(ctx.db, ctx.currentUser!),
  });
});

register('GET', '/api/system/persistence-status', (ctx) => {
  const diag = getSupabaseDiagnostics(ctx.adapter.env);
  const email = getEmailProviderSummary(ctx.adapter.env);
  return jsonResponse({
    supabaseConfigured: diag.configured,
    statePersistenceMode: diag.statePersistenceMode,
    emailConfigured: email.configured,
    emailProvider: email.provider,
    runtime: ctx.adapter.runtime,
    hasActiveSession: Boolean(ctx.currentUser),
  });
});

// ============================================================================
// HOPSTORE & HOPCOINS ECONOMY (1,020+ ITEMS, FOUNDER-ONLY GRANTS)
// ============================================================================
register('GET', '/api/store/catalog', (ctx) => {
  const q = ctx.url.searchParams.get('q') || '';
  const categoryRaw = (ctx.url.searchParams.get('category') || 'all').trim();
  const rarityRaw = (ctx.url.searchParams.get('rarity') || 'all').trim();
  const sortRaw = (ctx.url.searchParams.get('sort') || 'featured').trim();
  const ownedOnly = ctx.url.searchParams.get('owned') === '1';
  const themeRaw = (ctx.url.searchParams.get('theme') || 'all').trim();
  const page = Number(ctx.url.searchParams.get('page') || 1);
  const pageSize = Number(ctx.url.searchParams.get('pageSize') || 24);

  const validCats = new Set(['all', 'avatar_decor', 'banner', 'effect', 'title', 'flair']);
  const validRarities = new Set(['all', 'common', 'rare', 'epic', 'legendary', 'mythic']);
  const validSorts = new Set(['featured', 'price_asc', 'price_desc', 'rarity']);
  const validThemes = new Set(['all', 'classic', 'horror', 'christmas']);

  const ownedIds = Array.isArray(ctx.currentUser?.ownedStoreItemIds)
    ? ctx.currentUser!.ownedStoreItemIds!
    : [];
  const onlyIds = ownedOnly ? new Set(ownedIds) : null;

  const result = queryStoreCatalog({
    q,
    category: (validCats.has(categoryRaw) ? categoryRaw : 'all') as StoreCategory | 'all',
    rarity: (validRarities.has(rarityRaw) ? rarityRaw : 'all') as StoreRarity | 'all',
    theme: (validThemes.has(themeRaw) ? themeRaw : 'all') as 'all' | 'classic' | 'horror' | 'christmas',
    sort: (validSorts.has(sortRaw) ? sortRaw : 'featured') as
      | 'featured'
      | 'price_asc'
      | 'price_desc'
      | 'rarity',
    page,
    pageSize,
    onlyIds,
  });

  const founderEmail = getFounderConfiguredEmail(ctx.adapter.env);
  return jsonResponse({
    ...result,
    catalogSize: getStoreCatalogSize(),
    rewardRule: {
      videosPerReward: VIDEOS_PER_COIN_REWARD,
      coinsPerReward: COINS_PER_WATCH_REWARD,
    },
    hopCoins: ctx.currentUser ? Math.max(0, Math.floor(Number(ctx.currentUser.hopCoins) || 0)) : 0,
    watchRewardProgress: ctx.currentUser
      ? Math.max(0, Math.floor(Number(ctx.currentUser.watchRewardProgress) || 0))
      : 0,
    totalUniqueVideosWatched: ctx.currentUser
      ? Math.max(0, Math.floor(Number(ctx.currentUser.totalUniqueVideosWatched) || 0))
      : 0,
    ownedStoreItemIds: ownedIds,
    equipped: ctx.currentUser
      ? {
          avatar_decor: ctx.currentUser.equippedAvatarDecorId ?? null,
          banner: ctx.currentUser.equippedStoreBannerId ?? null,
          effect: ctx.currentUser.equippedStoreEffectId ?? null,
          title: ctx.currentUser.equippedStoreTitleId ?? null,
          flair: ctx.currentUser.equippedCommentFlairId ?? null,
        }
      : { avatar_decor: null, banner: null, effect: null, title: null, flair: null },
    canFounderGrant: isFounderPrivilegeUser(ctx.currentUser, founderEmail),
  });
});

register('POST', '/api/store/purchase', async (ctx) => {
  const err = requireAuthCheck(ctx);
  if (err) return err;
  if (!checkRateLimit(`store_buy:${ctx.currentUser!.id}`, 30, 60_000)) {
    return jsonResponse({ error: 'Too many purchase requests. Please wait a moment.' }, 429);
  }
  const body = await ctx.bodyJson();
  const itemId = String(body['itemId'] || '').trim();
  const item = getStoreItemById(itemId);
  if (!item) return jsonResponse({ error: 'Store item not found.' }, 404);

  const user = ctx.currentUser!;
  if (!Array.isArray(user.ownedStoreItemIds)) user.ownedStoreItemIds = [];
  if (user.ownedStoreItemIds.includes(item.id)) {
    return jsonResponse({ error: 'You already own this item.' }, 409);
  }
  const balance = Math.max(0, Math.floor(Number(user.hopCoins) || 0));
  if (balance < item.price) {
    return jsonResponse(
      {
        error: `Not enough HopCoins. Need ${item.price.toLocaleString('en-US')}, have ${balance.toLocaleString('en-US')}.`,
      },
      400,
    );
  }

  user.hopCoins = balance - item.price;
  user.ownedStoreItemIds.push(item.id);
  addAuditLog(
    ctx.db,
    user.id,
    user.username,
    'STORE_ITEM_PURCHASED',
    'store_item',
    item.id,
    `Purchased "${item.name}" for ${item.price} HopCoins.`,
  );
  await ctx.adapter.saveDb(ctx.db);
  return jsonResponse({
    ok: true,
    item,
    hopCoins: user.hopCoins,
    user: toPrivateAccount(ctx.db, user),
  });
});

register('POST', '/api/store/equip', async (ctx) => {
  const err = requireAuthCheck(ctx);
  if (err) return err;
  const body = await ctx.bodyJson();
  const category = String(body['category'] || '').trim() as StoreCategory;
  const rawItemId = body['itemId'];
  const itemId = rawItemId === null || rawItemId === '' || rawItemId === undefined ? null : String(rawItemId).trim();

  if (!['avatar_decor', 'banner', 'effect', 'title', 'flair'].includes(category)) {
    return jsonResponse({ error: 'Invalid cosmetic category.' }, 400);
  }

  const user = ctx.currentUser!;
  if (itemId !== null) {
    const item = getStoreItemById(itemId);
    if (!item || item.category !== category) {
      return jsonResponse({ error: 'Store item does not match this slot.' }, 404);
    }
    const owned = Array.isArray(user.ownedStoreItemIds) ? user.ownedStoreItemIds : [];
    if (!owned.includes(item.id)) {
      return jsonResponse({ error: 'Purchase or unlock this item before equipping it.' }, 403);
    }
  }

  if (category === 'avatar_decor') user.equippedAvatarDecorId = itemId;
  else if (category === 'banner') user.equippedStoreBannerId = itemId;
  else if (category === 'effect') user.equippedStoreEffectId = itemId;
  else if (category === 'title') user.equippedStoreTitleId = itemId;
  else if (category === 'flair') user.equippedCommentFlairId = itemId;

  await ctx.adapter.saveDb(ctx.db);
  return jsonResponse({ ok: true, user: toPrivateAccount(ctx.db, user) });
});

// ============================================================================
// BUYABLE APP & DISCORD THEMES
// ============================================================================
register('GET', '/api/store/themes', (ctx) => {
  const user = ctx.currentUser;
  const founderEmail = getFounderConfiguredEmail(ctx.adapter.env);
  return jsonResponse({
    themes: BUYABLE_APP_THEMES,
    ownedAppThemeIds: Array.isArray(user?.ownedAppThemeIds) ? user!.ownedAppThemeIds! : [],
    equippedAppThemeId: user?.equippedAppThemeId ?? null,
    hopCoins: user ? Math.max(0, Math.floor(Number(user.hopCoins) || 0)) : 0,
    canFounderGrant: isFounderPrivilegeUser(user, founderEmail),
  });
});

register('POST', '/api/store/themes/buy', async (ctx) => {
  const err = requireAuthCheck(ctx);
  if (err) return err;
  if (!checkRateLimit(`theme_buy:${ctx.currentUser!.id}`, 30, 60_000)) {
    return jsonResponse({ error: 'Too many purchase requests. Please wait a moment.' }, 429);
  }
  const body = await ctx.bodyJson();
  const themeId = String(body['themeId'] || '').trim();
  const theme = getBuyableAppThemeById(themeId);
  if (!theme) return jsonResponse({ error: 'App theme not found.' }, 404);

  const user = ctx.currentUser!;
  if (!Array.isArray(user.ownedAppThemeIds)) user.ownedAppThemeIds = [];
  if (user.ownedAppThemeIds.includes(theme.id)) {
    return jsonResponse({ error: 'You already own this theme.' }, 409);
  }
  const balance = Math.max(0, Math.floor(Number(user.hopCoins) || 0));
  if (balance < theme.price) {
    return jsonResponse(
      {
        error: `Not enough HopCoins. Need ${theme.price.toLocaleString('en-US')}, have ${balance.toLocaleString('en-US')}.`,
      },
      400,
    );
  }
  user.hopCoins = balance - theme.price;
  user.ownedAppThemeIds.push(theme.id);
  user.equippedAppThemeId = theme.id;
  addAuditLog(
    ctx.db,
    user.id,
    user.username,
    'APP_THEME_PURCHASED',
    'app_theme',
    theme.id,
    `Purchased & equipped "${theme.name}" theme for ${theme.price} HopCoins.`,
  );
  await ctx.adapter.saveDb(ctx.db);
  return jsonResponse({
    ok: true,
    theme,
    hopCoins: user.hopCoins,
    user: toPrivateAccount(ctx.db, user),
  });
});

register('POST', '/api/store/themes/equip', async (ctx) => {
  const err = requireAuthCheck(ctx);
  if (err) return err;
  const body = await ctx.bodyJson();
  const rawId = body['themeId'];
  const themeId = rawId === null || rawId === '' || rawId === undefined ? null : String(rawId).trim();
  const user = ctx.currentUser!;

  if (themeId !== null) {
    const theme = getBuyableAppThemeById(themeId);
    if (!theme) return jsonResponse({ error: 'App theme not found.' }, 404);
    const owned = Array.isArray(user.ownedAppThemeIds) ? user.ownedAppThemeIds : [];
    if (!owned.includes(theme.id)) {
      return jsonResponse({ error: 'Purchase this theme before equipping it.' }, 403);
    }
  }
  user.equippedAppThemeId = themeId;
  await ctx.adapter.saveDb(ctx.db);
  return jsonResponse({ ok: true, user: toPrivateAccount(ctx.db, user) });
});

register('POST', '/api/store/themes/grant', async (ctx) => {
  const err = requireAuthCheck(ctx);
  if (err) return err;
  const actor = ctx.currentUser!;
  const founderEmail = getFounderConfiguredEmail(ctx.adapter.env);
  if (!isFounderPrivilegeUser(actor, founderEmail)) {
    return jsonResponse({ error: 'Only the HopPic Founder/Owner can grant themes.' }, 403);
  }
  const body = await ctx.bodyJson();
  if (!Array.isArray(actor.ownedAppThemeIds)) actor.ownedAppThemeIds = [];

  if (body['revokeAll']) {
    actor.ownedAppThemeIds = [];
    if (actor.equippedAppThemeId) actor.equippedAppThemeId = null;
  } else if (body['grantAll']) {
    actor.ownedAppThemeIds = BUYABLE_APP_THEMES.map((t) => t.id);
  } else {
    const themeId = String(body['themeId'] || '').trim();
    const theme = getBuyableAppThemeById(themeId);
    if (!theme) return jsonResponse({ error: 'App theme not found.' }, 404);
    if (!actor.ownedAppThemeIds.includes(theme.id)) actor.ownedAppThemeIds.push(theme.id);
  }
  await ctx.adapter.saveDb(ctx.db);
  return jsonResponse({ ok: true, user: toPrivateAccount(ctx.db, actor) });
});

register('POST', '/api/store/grant-currency', async (ctx) => {
  const err = requireAuthCheck(ctx);
  if (err) return err;
  const actor = ctx.currentUser!;
  const founderEmail = getFounderConfiguredEmail(ctx.adapter.env);
  if (!isFounderPrivilegeUser(actor, founderEmail)) {
    return jsonResponse({ error: 'Only the HopPic Founder/Owner can grant HopCoins.' }, 403);
  }

  const body = await ctx.bodyJson();
  const amount = Math.floor(Number(body['amount']));
  if (!Number.isFinite(amount) || amount <= 0 || amount > MAX_FOUNDER_GRANT_AMOUNT) {
    return jsonResponse(
      { error: `Amount must be between 1 and ${MAX_FOUNDER_GRANT_AMOUNT.toLocaleString('en-US')} HopCoins.` },
      400,
    );
  }
  const targetUserId = body['targetUserId'] ? String(body['targetUserId']).trim() : actor.id;
  const target = ctx.db.users.find((u) => u.id === targetUserId);
  if (!target) return jsonResponse({ error: 'Target user not found.' }, 404);

  target.hopCoins = Math.max(0, Math.floor(Number(target.hopCoins) || 0)) + amount;
  addAuditLog(
    ctx.db,
    actor.id,
    actor.username,
    'FOUNDER_GRANT_COINS',
    'user',
    target.id,
    `Granted ${amount.toLocaleString('en-US')} HopCoins to @${target.username}.`,
  );
  await ctx.adapter.saveDb(ctx.db);
  return jsonResponse({
    ok: true,
    grantedAmount: amount,
    hopCoins: target.hopCoins,
    user: toPrivateAccount(ctx.db, actor.id === target.id ? target : actor),
  });
});

register('POST', '/api/store/grant-item', async (ctx) => {
  const err = requireAuthCheck(ctx);
  if (err) return err;
  const actor = ctx.currentUser!;
  const founderEmail = getFounderConfiguredEmail(ctx.adapter.env);
  if (!isFounderPrivilegeUser(actor, founderEmail)) {
    return jsonResponse({ error: 'Only the HopPic Founder/Owner can grant store items.' }, 403);
  }

  const body = await ctx.bodyJson();
  const targetUserId = body['targetUserId'] ? String(body['targetUserId']).trim() : actor.id;
  const target = ctx.db.users.find((u) => u.id === targetUserId);
  if (!target) return jsonResponse({ error: 'Target user not found.' }, 404);
  if (!Array.isArray(target.ownedStoreItemIds)) target.ownedStoreItemIds = [];

  const grantAll = body['grantAll'] === true;
  const revokeAll = body['revokeAll'] === true;
  const grantCategory = body['grantCategory'] ? String(body['grantCategory']).trim() : '';
  const itemId = body['itemId'] ? String(body['itemId']).trim() : '';

  let unlockedCount = 0;
  let revokedCount = 0;
  if (revokeAll) {
    revokedCount = target.ownedStoreItemIds.length;
    target.ownedStoreItemIds = [];
    target.equippedAvatarDecorId = null;
    target.equippedStoreBannerId = null;
    target.equippedStoreEffectId = null;
    target.equippedStoreTitleId = null;
    target.equippedCommentFlairId = null;
    addAuditLog(
      ctx.db,
      actor.id,
      actor.username,
      'FOUNDER_REVOKE_ALL_ITEMS',
      'user',
      target.id,
      `Revoked all ${revokedCount} store items and cleared equipped cosmetics for @${target.username}.`,
    );
  } else if (grantAll) {
    const ownedSet = new Set(target.ownedStoreItemIds);
    for (const item of getAllStoreItems()) {
      if (!ownedSet.has(item.id)) {
        ownedSet.add(item.id);
        unlockedCount += 1;
      }
    }
    target.ownedStoreItemIds = Array.from(ownedSet);
    addAuditLog(
      ctx.db,
      actor.id,
      actor.username,
      'FOUNDER_GRANT_ALL_ITEMS',
      'user',
      target.id,
      `Unlocked all ${target.ownedStoreItemIds.length} store items for @${target.username}.`,
    );
  } else if (grantCategory && ['avatar_decor', 'banner', 'effect', 'title', 'flair'].includes(grantCategory)) {
    const ownedSet = new Set(target.ownedStoreItemIds);
    for (const item of getAllStoreItems()) {
      if (item.category === grantCategory && !ownedSet.has(item.id)) {
        ownedSet.add(item.id);
        unlockedCount += 1;
      }
    }
    target.ownedStoreItemIds = Array.from(ownedSet);
    addAuditLog(
      ctx.db,
      actor.id,
      actor.username,
      'FOUNDER_GRANT_CATEGORY',
      'user',
      target.id,
      `Unlocked ${unlockedCount} ${grantCategory} items for @${target.username}.`,
    );
  } else {
    const item = getStoreItemById(itemId);
    if (!item) return jsonResponse({ error: 'Store item not found.' }, 404);
    if (!target.ownedStoreItemIds.includes(item.id)) {
      target.ownedStoreItemIds.push(item.id);
      unlockedCount = 1;
    }
    addAuditLog(
      ctx.db,
      actor.id,
      actor.username,
      'FOUNDER_GRANT_ITEM',
      'store_item',
      item.id,
      `Granted "${item.name}" to @${target.username}.`,
    );
  }

  await ctx.adapter.saveDb(ctx.db);
  return jsonResponse({
    ok: true,
    unlockedCount,
    revokedCount,
    totalOwned: target.ownedStoreItemIds.length,
    user: toPrivateAccount(ctx.db, actor.id === target.id ? target : actor),
  });
});

// Profile Banner Position & Zoom (non-destructive drag-to-reposition)
register('PATCH', '/api/profile/banner-position', async (ctx) => {
  const err = requireAuthCheck(ctx);
  if (err) return err;
  const body = await ctx.bodyJson();
  const clamp = (n: number, min: number, max: number) => Math.max(min, Math.min(max, n));
  const x = clamp(Number(body['bannerPositionX'] ?? 50), 0, 100);
  const y = clamp(Number(body['bannerPositionY'] ?? 50), 0, 100);
  const z = clamp(Number(body['bannerZoom'] ?? 1), 1, 3);
  if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z)) {
    return jsonResponse({ error: 'Invalid banner position values.' }, 400);
  }
  ctx.currentUser!.bannerPositionX = Math.round(x * 10) / 10;
  ctx.currentUser!.bannerPositionY = Math.round(y * 10) / 10;
  ctx.currentUser!.bannerZoom = Math.round(z * 100) / 100;
  await ctx.adapter.saveDb(ctx.db);
  return jsonResponse({
    ok: true,
    user: toPrivateAccount(ctx.db, ctx.currentUser!),
  });
});

// Public live platform state (Christmas update mode + urgent staff announcement popup)
register('GET', '/api/platform/live-state', (ctx) => {
  const cfg = ctx.db.config;
  return jsonResponse({
    christmasModeEnabled: Boolean(cfg.christmasModeEnabled),
    christmasActivatedAt: cfg.christmasActivatedAt || null,
    christmasActivatedBy: cfg.christmasActivatedBy || null,
    liveAnnouncement: filterActiveLiveAnnouncement(cfg.liveAnnouncement || null),
    serverTime: new Date().toISOString(),
  });
});

// Staff/Founder toggle for live Christmas update across the entire site
register('PATCH', '/api/staff/christmas-mode', async (ctx) => {
  const err = requireAuthCheck(ctx);
  if (err) return err;
  const actor = ctx.currentUser!;
  const founderEmail = getFounderConfiguredEmail(ctx.adapter.env);
  const allowed =
    hasStaffConsoleAccess(actor.role, actor.teams || []) ||
    isFounderPrivilegeUser(actor, founderEmail);
  if (!allowed) {
    return jsonResponse({ error: 'Staff or Founder privileges required to toggle seasonal updates.' }, 403);
  }
  const body = await ctx.bodyJson();
  const enabled = Boolean(body['enabled']);
  ctx.db.config.christmasModeEnabled = enabled;
  ctx.db.config.christmasActivatedAt = enabled ? new Date().toISOString() : null;
  ctx.db.config.christmasActivatedBy = enabled ? actor.username : null;
  addAuditLog(
    ctx.db,
    actor.id,
    actor.username,
    enabled ? 'CHRISTMAS_UPDATE_ENABLED' : 'CHRISTMAS_UPDATE_DISABLED',
    'platform_config',
    'christmas_mode',
    enabled
      ? `@${actor.username} launched the HopPic Christmas Update site-wide.`
      : `@${actor.username} removed the HopPic Christmas Update and restored default styling.`,
  );
  await ctx.adapter.saveDb(ctx.db);
  publishRealtimeToAll({
    type: 'platform_config',
    payload: {
      christmasModeEnabled: enabled,
      christmasActivatedAt: ctx.db.config.christmasActivatedAt,
      christmasActivatedBy: ctx.db.config.christmasActivatedBy,
    },
  });
  return jsonResponse({
    ok: true,
    config: ctx.db.config,
  });
});

// Immediate Staff Announcement Popup Broadcast
register('POST', '/api/staff/announcement/broadcast', async (ctx) => {
  const err = requireAuthCheck(ctx);
  if (err) return err;
  const actor = ctx.currentUser!;
  const founderEmail = getFounderConfiguredEmail(ctx.adapter.env);
  const allowed =
    hasStaffConsoleAccess(actor.role, actor.teams || []) ||
    isFounderPrivilegeUser(actor, founderEmail);
  if (!allowed) {
    return jsonResponse({ error: 'Staff privileges required to send live announcements.' }, 403);
  }
  const body = await ctx.bodyJson();
  const title = String(body['title'] || '').trim().slice(0, 120);
  const message = String(body['message'] || '').trim().slice(0, 800);
  const rawSeverity = String(body['severity'] || 'info');
  const severity: 'info' | 'celebration' | 'urgent' =
    rawSeverity === 'celebration' || rawSeverity === 'urgent' ? rawSeverity : 'info';
  if (!title || !message) {
    return jsonResponse({ error: 'Announcement title and message are required.' }, 400);
  }
  const announcement = {
    id: `ann_${crypto.randomBytes(6).toString('hex')}`,
    title,
    message,
    severity,
    authorUsername: actor.username,
    createdAt: new Date().toISOString(),
  };
  ctx.db.config.liveAnnouncement = announcement;
  addAuditLog(
    ctx.db,
    actor.id,
    actor.username,
    'STAFF_ANNOUNCEMENT_BROADCAST',
    'announcement',
    announcement.id,
    `Broadcasted live announcement: "${title}" (${severity}).`,
  );
  await ctx.adapter.saveDb(ctx.db);
  publishRealtimeToAll({
    type: 'staff_announcement',
    payload: { announcement },
  });
  return jsonResponse({ ok: true, announcement, config: ctx.db.config }, 201);
});

register('DELETE', '/api/staff/announcement/broadcast', async (ctx) => {
  const err = requireAuthCheck(ctx);
  if (err) return err;
  const actor = ctx.currentUser!;
  const founderEmail = getFounderConfiguredEmail(ctx.adapter.env);
  const allowed =
    hasStaffConsoleAccess(actor.role, actor.teams || []) ||
    isFounderPrivilegeUser(actor, founderEmail);
  if (!allowed) {
    return jsonResponse({ error: 'Staff privileges required.' }, 403);
  }
  ctx.db.config.liveAnnouncement = null;
  await ctx.adapter.saveDb(ctx.db);
  publishRealtimeToAll({
    type: 'staff_announcement',
    payload: { announcement: null },
  });
  return jsonResponse({ ok: true, config: ctx.db.config });
});

// While You Were Away Recap Counters
register('GET', '/api/account/away-recap', (ctx) => {
  const err = requireAuthCheck(ctx);
  if (err) return err;
  const db = ctx.db;
  const user = ctx.currentUser!;
  const myVideos = db.videos.filter((v) => v.creatorId === user.id);
  const myVideoIds = new Set(myVideos.map((v) => v.id));
  const totalLikes = db.videoLikes.filter((l) => myVideoIds.has(l.videoId) && l.userId !== user.id).length;
  const totalViews = myVideos.reduce((acc, v) => acc + (Number(v.viewsCount) || 0), 0);
  const followersCount = db.follows.filter((f) => f.followingId === user.id).length;
  const myThreadIds = new Set(
    (db.threads || [])
      .filter((t) => Array.isArray(t.participantIds) && t.participantIds.includes(user.id))
      .map((t) => t.id),
  );
  const unreadMessages = (db.messages || []).filter(
    (m) => myThreadIds.has(m.threadId) && m.senderId !== user.id,
  ).length;
  const recentLikers = db.videoLikes
    .filter((l) => myVideoIds.has(l.videoId) && l.userId !== user.id)
    .slice(-3)
    .map((l) => {
      const u = db.users.find((x) => x.id === l.userId);
      const v = myVideos.find((x) => x.id === l.videoId);
      return u && v
        ? { username: u.username, displayName: u.displayName, videoTitle: v.title }
        : null;
    })
    .filter(Boolean);
  return jsonResponse({
    totalLikes,
    totalViews,
    followersCount,
    unreadMessages,
    hopCoins: Math.max(0, Math.floor(Number(user.hopCoins) || 0)),
    recentLikers,
    snapshotAt: new Date().toISOString(),
  });
});

// Discord-like Community Channel Creation, Emoji Reactions & Pinned Messages
register('POST', '/api/groups/:id/channels', async (ctx) => {
  const err = requireAuthCheck(ctx);
  if (err) return err;
  const db = ctx.db;
  const actor = ctx.currentUser!;
  const group = db.groups.find((g) => g.id === ctx.params.id);
  if (!group) return jsonResponse({ error: 'Community not found.' }, 404);
  const mem = db.groupMemberships.find((m) => m.groupId === group.id && m.userId === actor.id);
  if (!mem || !['Owner', 'Admin', 'Moderator'].includes(mem.role)) {
    return jsonResponse({ error: 'Only Owners, Admins, or Moderators can create channels.' }, 403);
  }
  const body = await ctx.bodyJson();
  const rawName = String(body['name'] || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 32);
  if (!rawName) return jsonResponse({ error: 'Channel name is required.' }, 400);
  const category = String(body['category'] || 'Text Channels').trim().slice(0, 32) || 'Text Channels';
  const rawKind = String(body['kind'] || 'text');
  const kind: 'text' | 'announcement' | 'showcase' | 'voice' =
    rawKind === 'announcement' || rawKind === 'showcase' || rawKind === 'voice' ? rawKind : 'text';
  const description = String(body['description'] || '').trim().slice(0, 140);
  if (!Array.isArray(group.channels)) {
    group.channels = [
      { id: 'announcements', name: 'announcements', category: 'Information', kind: 'announcement', description: 'Server news and updates' },
      { id: 'general', name: 'general', category: 'Text Channels', kind: 'text', description: 'Hang out and chat with everyone' },
      { id: 'showcase', name: 'edits-showcase', category: 'Creative', kind: 'showcase', description: 'Drop your best edits and clips' },
      { id: 'lounge', name: 'voice-lounge', category: 'Voice Lounges', kind: 'voice', description: 'Live voice & watch party hangouts' },
    ];
  }
  const id = `${rawName}_${crypto.randomBytes(2).toString('hex')}`;
  const channel = { id, name: rawName, category, kind, description };
  group.channels.push(channel);
  await ctx.adapter.saveDb(db);
  return jsonResponse({ ok: true, channel, channels: group.channels }, 201);
});

register('POST', '/api/groups/:id/messages/:msgId/react', async (ctx) => {
  const err = requireAuthCheck(ctx);
  if (err) return err;
  const db = ctx.db;
  const actor = ctx.currentUser!;
  const mem = db.groupMemberships.find((m) => m.groupId === ctx.params.id && m.userId === actor.id);
  if (!mem) return jsonResponse({ error: 'Join the community to react to messages.' }, 403);
  const msg = (db.roomMessages || []).find((m) => m.id === ctx.params.msgId && m.groupId === ctx.params.id);
  if (!msg) return jsonResponse({ error: 'Message not found.' }, 404);
  const body = await ctx.bodyJson();
  const emoji = String(body['emoji'] || '').trim().slice(0, 8);
  if (!emoji) return jsonResponse({ error: 'Emoji required.' }, 400);
  if (!msg.reactions) msg.reactions = {};
  const list = Array.isArray(msg.reactions[emoji]) ? [...msg.reactions[emoji]] : [];
  const existingIdx = list.indexOf(actor.id);
  if (existingIdx >= 0) {
    list.splice(existingIdx, 1);
  } else {
    list.push(actor.id);
  }
  if (list.length === 0) {
    delete msg.reactions[emoji];
  } else {
    msg.reactions[emoji] = list;
  }
  await ctx.adapter.saveDb(db);
  return jsonResponse({ ok: true, message: msg });
});

register('PATCH', '/api/groups/:id/messages/:msgId/pin', async (ctx) => {
  const err = requireAuthCheck(ctx);
  if (err) return err;
  const db = ctx.db;
  const actor = ctx.currentUser!;
  const mem = db.groupMemberships.find((m) => m.groupId === ctx.params.id && m.userId === actor.id);
  if (!mem || !['Owner', 'Admin', 'Moderator'].includes(mem.role)) {
    return jsonResponse({ error: 'Only Owners, Admins, or Moderators can pin messages.' }, 403);
  }
  const msg = (db.roomMessages || []).find((m) => m.id === ctx.params.msgId && m.groupId === ctx.params.id);
  if (!msg) return jsonResponse({ error: 'Message not found.' }, 404);
  msg.pinned = !msg.pinned;
  await ctx.adapter.saveDb(db);
  return jsonResponse({ ok: true, message: msg });
});

function memberHasGroupPermission(
  db: StoredDatabase,
  groupId: string,
  userId: string,
  perm: import('../shared/types').CommunityRolePermission,
): boolean {
  const mem = db.groupMemberships.find((m) => m.groupId === groupId && m.userId === userId);
  if (!mem) return false;
  const group = db.groups.find((g) => g.id === groupId);
  return evaluateMemberPermission(mem.role, group?.customRoles, mem.customRoleIds, perm);
}

register('PATCH', '/api/groups/:id/messages/:msgId', async (ctx) => {
  const err = requireAuthCheck(ctx);
  if (err) return err;
  const db = ctx.db;
  const actor = ctx.currentUser!;
  const msg = (db.roomMessages || []).find((m) => m.id === ctx.params.msgId && m.groupId === ctx.params.id);
  if (!msg) return jsonResponse({ error: 'Message not found.' }, 404);
  if (msg.senderId !== actor.id) {
    return jsonResponse({ error: 'You can only edit your own messages.' }, 403);
  }
  const body = await ctx.bodyJson();
  const nextText = String(body['body'] || '').trim().slice(0, 2000);
  if (!nextText) return jsonResponse({ error: 'Message cannot be empty.' }, 400);
  msg.body = nextText;
  (msg as { editedAt?: string }).editedAt = new Date().toISOString();
  await ctx.adapter.saveDb(db);
  return jsonResponse({ ok: true, message: msg });
});

register('DELETE', '/api/groups/:id/messages/:msgId', async (ctx) => {
  const err = requireAuthCheck(ctx);
  if (err) return err;
  const db = ctx.db;
  const actor = ctx.currentUser!;
  const list = db.roomMessages || [];
  const idx = list.findIndex((m) => m.id === ctx.params.msgId && m.groupId === ctx.params.id);
  if (idx < 0) return jsonResponse({ error: 'Message not found.' }, 404);
  const msg = list[idx];
  const isOwnerOrMod =
    msg.senderId === actor.id ||
    memberHasGroupPermission(db, ctx.params.id, actor.id, 'manage_messages') ||
    ['admin', 'founder', 'super_admin', 'moderator'].includes(actor.role);
  if (!isOwnerOrMod) {
    return jsonResponse({ error: 'You do not have permission to delete this message.' }, 403);
  }
  list.splice(idx, 1);
  await ctx.adapter.saveDb(db);
  return jsonResponse({ ok: true, deletedId: ctx.params.msgId });
});

// ============================================================================
// BUYABLE HYPE PROMO CODES (HIGH-VALUE HOPCOINS SINKS)
// ============================================================================
register('GET', '/api/store/hype-codes', (ctx) => {
  const user = ctx.currentUser;
  const purchased = user && Array.isArray(user.purchasedHypeCodes)
    ? user.purchasedHypeCodes.map((entry) => {
        const promo = ctx.db.hypePromos.find((p) => p.code === entry.code);
        return {
          ...entry,
          redeemed: Boolean(promo && promo.redemptionsCount >= promo.maxRedemptions),
        };
      })
    : [];
  return jsonResponse({
    tiers: HYPE_CODE_TIERS,
    hopCoins: user ? Math.max(0, Math.floor(Number(user.hopCoins) || 0)) : 0,
    purchasedHypeCodes: purchased,
  });
});

register('POST', '/api/store/buy-hype-code', async (ctx) => {
  const err = requireAuthCheck(ctx);
  if (err) return err;
  const db = ctx.db;
  const user = ctx.currentUser!;
  const body = await ctx.bodyJson();
  const tierId = String(body['tierId'] || '').trim();
  const tier = HYPE_CODE_TIERS.find((t) => t.id === tierId);
  if (!tier) {
    return jsonResponse({ error: 'Unknown Hype code tier.' }, 400);
  }
  const balance = Math.max(0, Math.floor(Number(user.hopCoins) || 0));
  if (balance < tier.priceCoins) {
    return jsonResponse(
      {
        error: `Not enough HopCoins. ${tier.name} costs ${tier.priceCoins.toLocaleString()} HC (you have ${balance.toLocaleString()} HC).`,
      },
      400,
    );
  }

  // Generate unique unguessable single-use Hype code
  let code = '';
  for (let i = 0; i < 8; i += 1) {
    const partA = crypto.randomBytes(2).toString('hex').toUpperCase();
    const partB = crypto.randomBytes(2).toString('hex').toUpperCase();
    const candidate = `HP-${partA}-${partB}`;
    if (!db.hypePromos.some((p) => p.code === candidate)) {
      code = candidate;
      break;
    }
  }
  if (!code) return jsonResponse({ error: 'Could not generate a unique code. Please try again.' }, 500);

  user.hopCoins = balance - tier.priceCoins;
  const nowIso = new Date().toISOString();
  const promo = {
    id: `promo_${crypto.randomBytes(6).toString('hex')}`,
    code,
    hypeAmount: tier.hypeAmount,
    maxRedemptions: 1,
    redemptionsCount: 0,
    isActive: true,
    createdByUserId: user.id,
    createdAt: nowIso,
    expiresAt: null as string | null,
  };
  db.hypePromos.unshift(promo);

  if (!Array.isArray(user.purchasedHypeCodes)) user.purchasedHypeCodes = [];
  const receipt = {
    id: promo.id,
    code,
    tierLabel: tier.name,
    hypeAmount: tier.hypeAmount,
    priceCoins: tier.priceCoins,
    purchasedAt: nowIso,
  };
  user.purchasedHypeCodes.unshift(receipt);

  addAuditLog(
    db,
    user.id,
    user.username,
    'HYPE_CODE_PURCHASED',
    'store',
    promo.id,
    `Purchased ${tier.name} (+${tier.hypeAmount} Hype) for ${tier.priceCoins.toLocaleString()} HopCoins.`,
  );
  await ctx.adapter.saveDb(db);
  return jsonResponse({
    ok: true,
    code,
    receipt: { ...receipt, redeemed: false },
    user: toPrivateAccount(db, user),
  }, 201);
});

// ============================================================================
// REAL WEBRTC 1:1 & GROUP VOICE CALL SIGNALING (VIA SSE)
// ============================================================================
register('GET', '/api/calls/rooms/:roomId', (ctx) => {
  const err = requireAuthCheck(ctx);
  if (err) return err;
  const roomId = String(ctx.params.roomId || '').slice(0, 120);
  return jsonResponse({ roomId, participants: getVoiceRoomParticipants(roomId) });
});

register('POST', '/api/calls/rooms/:roomId/join', async (ctx) => {
  const err = requireAuthCheck(ctx);
  if (err) return err;
  const user = ctx.currentUser!;
  const roomId = String(ctx.params.roomId || '').slice(0, 120);
  const body = (await ctx.bodyJson().catch(() => ({}))) as Record<string, unknown>;
  const participants = joinVoiceRoom(roomId, {
    userId: user.id,
    username: user.username,
    displayName: user.displayName,
    avatarUrl: user.avatarUrl || '',
    muted: Boolean(body['muted']),
    cameraOn: Boolean(body['cameraOn']),
  });
  const otherIds = participants.filter((p) => p.userId !== user.id).map((p) => p.userId);
  if (otherIds.length > 0) {
    publishRealtimeToUsers(otherIds, {
      type: 'call_signal',
      payload: {
        roomId,
        kind: 'peer_joined',
        fromUserId: user.id,
        fromUsername: user.username,
        fromDisplayName: user.displayName,
        fromAvatarUrl: user.avatarUrl || '',
      },
    });
  }
  publishRealtimeToAll({
    type: 'voice_room_update',
    payload: { roomId, participants },
  });
  return jsonResponse({ ok: true, roomId, participants });
});

register('POST', '/api/calls/rooms/:roomId/leave', (ctx) => {
  const err = requireAuthCheck(ctx);
  if (err) return err;
  const user = ctx.currentUser!;
  const roomId = String(ctx.params.roomId || '').slice(0, 120);
  const participants = leaveVoiceRoom(roomId, user.id);
  const otherIds = participants.map((p) => p.userId);
  if (otherIds.length > 0) {
    publishRealtimeToUsers(otherIds, {
      type: 'call_signal',
      payload: {
        roomId,
        kind: 'peer_left',
        fromUserId: user.id,
      },
    });
  }
  publishRealtimeToAll({
    type: 'voice_room_update',
    payload: { roomId, participants },
  });
  return jsonResponse({ ok: true, roomId, participants });
});

register('POST', '/api/calls/rooms/:roomId/mute', async (ctx) => {
  const err = requireAuthCheck(ctx);
  if (err) return err;
  const user = ctx.currentUser!;
  const roomId = String(ctx.params.roomId || '').slice(0, 120);
  const body = await ctx.bodyJson();
  const participants = updateVoiceRoomParticipant(roomId, user.id, {
    muted: typeof body['muted'] === 'boolean' ? body['muted'] : undefined,
    cameraOn: typeof body['cameraOn'] === 'boolean' ? body['cameraOn'] : undefined,
  });
  publishRealtimeToAll({
    type: 'voice_room_update',
    payload: { roomId, participants },
  });
  return jsonResponse({ ok: true, participants });
});

register('POST', '/api/calls/signal', async (ctx) => {
  const err = requireAuthCheck(ctx);
  if (err) return err;
  const user = ctx.currentUser!;
  const body = await ctx.bodyJson();
  const roomId = String(body['roomId'] || '').slice(0, 120);
  const targetUserId = String(body['targetUserId'] || '').trim();
  const kind = String(body['kind'] || '').trim();
  if (!roomId || !targetUserId || !['offer', 'answer', 'ice', 'speaking'].includes(kind)) {
    return jsonResponse({ error: 'Invalid call signal payload.' }, 400);
  }
  publishRealtimeToUsers([targetUserId], {
    type: 'call_signal',
    payload: {
      roomId,
      kind,
      fromUserId: user.id,
      fromUsername: user.username,
      fromDisplayName: user.displayName,
      fromAvatarUrl: user.avatarUrl || '',
      data: body['data'] ?? null,
    },
  });
  return jsonResponse({ ok: true });
});

register('POST', '/api/calls/invite', async (ctx) => {
  const err = requireAuthCheck(ctx);
  if (err) return err;
  const user = ctx.currentUser!;
  const body = await ctx.bodyJson();
  const targetUserId = String(body['targetUserId'] || '').trim();
  const roomId = String(body['roomId'] || '').slice(0, 120);
  const mode = body['mode'] === 'video' ? 'video' : 'audio';
  if (!targetUserId || !roomId) {
    return jsonResponse({ error: 'targetUserId and roomId required.' }, 400);
  }
  publishRealtimeToUsers([targetUserId], {
    type: 'call_invite',
    payload: {
      roomId,
      mode,
      fromUserId: user.id,
      fromUsername: user.username,
      fromDisplayName: user.displayName,
      fromAvatarUrl: user.avatarUrl || '',
    },
  });
  return jsonResponse({ ok: true, roomId });
});

register('POST', '/api/calls/end', async (ctx) => {
  const err = requireAuthCheck(ctx);
  if (err) return err;
  const user = ctx.currentUser!;
  const body = await ctx.bodyJson();
  const targetUserId = String(body['targetUserId'] || '').trim();
  const roomId = String(body['roomId'] || '').slice(0, 120);
  const reason = String(body['reason'] || 'ended').slice(0, 40);
  if (targetUserId) {
    publishRealtimeToUsers([targetUserId], {
      type: 'call_end',
      payload: { roomId, fromUserId: user.id, reason },
    });
  }
  return jsonResponse({ ok: true });
});

// ============================================================================
// UNREAD NOTIFICATION COUNT (NAV BADGE)
// ============================================================================
register('GET', '/api/notifications/unread-count', (ctx) => {
  const user = ctx.currentUser;
  if (!user) return jsonResponse({ unreadCount: 0, unreadActivities: 0, unreadMessages: 0 });
  const cutoffMs = Date.now() - 7 * 24 * 60 * 60 * 1000;
  const unreadActivities = (ctx.db.activities || []).filter((a) => {
    if (a.userId !== user.id) return false;
    if (a.read === true) return false;
    if (a.read === false) return true;
    // Legacy items created before read tracking existed: ignore ancient ones (> 7 days old)
    const ts = Date.parse(a.createdAt || '');
    return Number.isFinite(ts) && ts >= cutoffMs;
  }).length;
  const unreadMessages = (ctx.db.threads || [])
    .filter((t) => t.participantIds.includes(user.id))
    .reduce((sum, t) => {
      const cnt = (ctx.db.messages || []).filter(
        (m) =>
          m.threadId === t.id &&
          m.senderId !== user.id &&
          !(m.deletedForUserIds || []).includes(user.id) &&
          !(m.readByUserIds || []).includes(user.id),
      ).length;
      return sum + cnt;
    }, 0);
  return jsonResponse({
    unreadCount: unreadActivities + unreadMessages,
    unreadActivities,
    unreadMessages,
  });
});

register('POST', '/api/notifications/mark-read', async (ctx) => {
  const err = requireAuthCheck(ctx);
  if (err) return err;
  const db = ctx.db;
  const user = ctx.currentUser!;
  const body = await ctx.bodyJson().catch(() => ({} as Record<string, unknown>));
  let markedActivities = 0;
  for (const a of db.activities || []) {
    if (a.userId === user.id && a.read !== true) {
      a.read = true;
      markedActivities += 1;
    }
  }
  let markedMessages = 0;
  if (body['includeMessages'] === true) {
    const userThreadIds = new Set(
      (db.threads || []).filter((t) => t.participantIds.includes(user.id)).map((t) => t.id),
    );
    for (const m of db.messages || []) {
      if (userThreadIds.has(m.threadId) && m.senderId !== user.id) {
        if (!Array.isArray(m.readByUserIds)) m.readByUserIds = [];
        if (!m.readByUserIds.includes(user.id)) {
          m.readByUserIds.push(user.id);
          markedMessages += 1;
        }
      }
    }
  }
  await ctx.adapter.saveDb(db);
  const unreadMessages = (db.threads || [])
    .filter((t) => t.participantIds.includes(user.id))
    .reduce((sum, t) => {
      const cnt = (db.messages || []).filter(
        (m) =>
          m.threadId === t.id &&
          m.senderId !== user.id &&
          !(m.deletedForUserIds || []).includes(user.id) &&
          !(m.readByUserIds || []).includes(user.id),
      ).length;
      return sum + cnt;
    }, 0);
  return jsonResponse({
    ok: true,
    markedActivities,
    markedMessages,
    unreadActivities: 0,
    unreadMessages,
    unreadCount: unreadMessages,
  });
});

// ============================================================================
// REFERRAL / INVITE-A-FRIEND HOPCOINS SYSTEM
// ============================================================================
function ensureUserReferralCode(db: StoredDatabase, user: StoredUser): string {
  if (user.referralCode && /^HOP-[A-Z0-9]{6}$/.test(user.referralCode)) {
    return user.referralCode;
  }
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  for (let attempt = 0; attempt < 20; attempt += 1) {
    let suffix = '';
    const bytes = crypto.randomBytes(6);
    for (let i = 0; i < 6; i += 1) {
      suffix += alphabet[bytes[i] % alphabet.length];
    }
    const code = `HOP-${suffix}`;
    if (!db.users.some((u) => u.referralCode === code)) {
      user.referralCode = code;
      return code;
    }
  }
  user.referralCode = `HOP-${user.id.slice(-6).toUpperCase().replace(/[^A-Z0-9]/g, 'X')}`;
  return user.referralCode;
}

register('GET', '/api/referrals/me', async (ctx) => {
  const err = requireAuthCheck(ctx);
  if (err) return err;
  const user = ctx.currentUser!;
  const code = ensureUserReferralCode(ctx.db, user);
  await ctx.adapter.saveDb(ctx.db);
  const referralsCount = ctx.db.users.filter((u) => u.referredByUserId === user.id).length;
  user.referralsCount = referralsCount;
  const origin = resolveServerPublicAppUrl(ctx.requestOrigin, ctx.adapter.env, ctx.db.config.publicAppUrl);
  return jsonResponse({
    referralCode: code,
    inviteUrl: `${origin}/?ref=${encodeURIComponent(code)}`,
    referralsCount,
    rewardPerInviteCoins: REFERRAL_INVITER_REWARD_COINS,
    friendBonusCoins: REFERRAL_FRIEND_BONUS_COINS,
    totalCoinsEarned: referralsCount * REFERRAL_INVITER_REWARD_COINS,
    alreadyRedeemed: Boolean(user.referredByUserId),
  });
});

register('POST', '/api/referrals/redeem', async (ctx) => {
  const err = requireAuthCheck(ctx);
  if (err) return err;
  const user = ctx.currentUser!;
  if (user.referredByUserId) {
    return jsonResponse({ error: 'You have already redeemed a friend invite code.' }, 400);
  }
  const body = await ctx.bodyJson();
  const code = String(body['code'] || '').trim().toUpperCase();
  if (!code) return jsonResponse({ error: 'Enter a valid invite code.' }, 400);
  const inviter = ctx.db.users.find((u) => u.referralCode === code);
  if (!inviter) return jsonResponse({ error: 'Invite code not found.' }, 404);
  if (inviter.id === user.id) return jsonResponse({ error: 'You cannot redeem your own invite code.' }, 400);

  user.referredByUserId = inviter.id;
  user.hopCoins = Math.max(0, Math.floor(Number(user.hopCoins) || 0)) + REFERRAL_FRIEND_BONUS_COINS;
  inviter.hopCoins = Math.max(0, Math.floor(Number(inviter.hopCoins) || 0)) + REFERRAL_INVITER_REWARD_COINS;
  inviter.referralsCount = (inviter.referralsCount || 0) + 1;

  pushActivityEntry(ctx.db, {
    userId: inviter.id,
    kind: 'challenge_reward',
    title: `@${user.username} joined with your invite code!`,
    detail: `You earned +${REFERRAL_INVITER_REWARD_COINS} HopCoins.`,
    targetId: user.id,
  });
  await ctx.adapter.saveDb(ctx.db);
  return jsonResponse({
    ok: true,
    friendBonusCoins: REFERRAL_FRIEND_BONUS_COINS,
    inviterRewardCoins: REFERRAL_INVITER_REWARD_COINS,
    inviterUsername: inviter.username,
    user: toPrivateAccount(ctx.db, user),
  });
});

// ============================================================================
// PULSE (TWITTER / X-STYLE MICROBLOG)
// ============================================================================
function extractPulseTags(text: string): string[] {
  const matches = text.match(/#[a-zA-Z0-9_]{2,28}/g) || [];
  return Array.from(new Set(matches.map((t) => t.slice(1).toLowerCase()))).slice(0, 6);
}

register('GET', '/api/pulse', (ctx) => {
  const db = ctx.db;
  const viewer = ctx.currentUser;
  const tab = String(ctx.url.searchParams.get('tab') || 'for_you');
  const tag = String(ctx.url.searchParams.get('tag') || '').trim().toLowerCase().replace(/^#/, '');
  const q = String(ctx.url.searchParams.get('q') || '').trim().toLowerCase();
  if (!Array.isArray(db.pulsePosts)) db.pulsePosts = [];

  const followingSet = viewer
    ? new Set(db.follows.filter((f) => f.followerId === viewer.id).map((f) => f.followingId))
    : new Set<string>();

  let posts = db.pulsePosts.filter((p) => {
    if (viewer?.blockedUserIds.includes(p.authorId)) return false;
    if (tab === 'following') return viewer ? followingSet.has(p.authorId) || p.authorId === viewer.id : false;
    if (tab === 'bookmarks') return viewer ? p.bookmarkUserIds.includes(viewer.id) : false;
    return true;
  });
  if (tag) posts = posts.filter((p) => p.hashtags.includes(tag));
  if (q) {
    posts = posts.filter(
      (p) =>
        p.body.toLowerCase().includes(q) ||
        p.authorUsername.toLowerCase().includes(q) ||
        p.authorDisplayName.toLowerCase().includes(q) ||
        p.hashtags.some((t) => t.includes(q)),
    );
  }
  if (tab === 'trending') {
    posts = [...posts].sort(
      (a, b) =>
        b.likeUserIds.length * 2 + b.repostUserIds.length * 3 + b.replies.length -
        (a.likeUserIds.length * 2 + a.repostUserIds.length * 3 + a.replies.length),
    );
  } else {
    posts = [...posts].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  const tagCounts = new Map<string, number>();
  for (const p of db.pulsePosts) {
    for (const t of p.hashtags) tagCounts.set(t, (tagCounts.get(t) || 0) + 1);
  }
  const trendingTags = Array.from(tagCounts.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 8)
    .map(([t, count]) => ({ tag: t, count }));

  const enriched = posts.slice(0, 80).map((p) => {
    const author = db.users.find((u) => u.id === p.authorId);
    return {
      ...p,
      authorUsername: author?.username || p.authorUsername,
      authorDisplayName: author?.displayName || p.authorDisplayName,
      authorAvatarUrl: author ? author.avatarUrl || '' : p.authorAvatarUrl,
      authorDecorId: author?.equippedAvatarDecorId ?? p.authorDecorId ?? null,
      authorRole: author?.role ?? p.authorRole ?? 'standard',
    };
  });

  return jsonResponse({ posts: enriched, trendingTags });
});

register('POST', '/api/pulse', async (ctx) => {
  const err = requireAuthCheck(ctx);
  if (err) return err;
  const user = ctx.currentUser!;
  if (!checkRateLimit(`pulse:${user.id}`, 20, 60_000)) {
    return jsonResponse({ error: 'Posting too fast. Please wait a moment.' }, 429);
  }
  const body = await ctx.bodyJson();
  const text = String(body['body'] || '').trim().slice(0, 280);
  const rawMedia = typeof body['mediaUrl'] === 'string' ? body['mediaUrl'].trim() : '';
  const mediaUrl =
    rawMedia && (rawMedia.startsWith('https://') || rawMedia.startsWith('http://') || rawMedia.startsWith('data:image/'))
      ? rawMedia.slice(0, 350_000)
      : null;
  if (!text && !mediaUrl) return jsonResponse({ error: 'Write something or attach an image/GIF.' }, 400);

  if (!Array.isArray(ctx.db.pulsePosts)) ctx.db.pulsePosts = [];
  const post: PulsePostRecord = {
    id: `pulse_${crypto.randomBytes(6).toString('hex')}`,
    authorId: user.id,
    authorUsername: user.username,
    authorDisplayName: user.displayName,
    authorAvatarUrl: user.avatarUrl || '',
    authorDecorId: user.equippedAvatarDecorId ?? null,
    authorRole: user.role,
    body: text,
    mediaUrl,
    hashtags: extractPulseTags(text),
    likeUserIds: [],
    repostUserIds: [],
    bookmarkUserIds: [],
    replies: [],
    createdAt: new Date().toISOString(),
  };
  ctx.db.pulsePosts.unshift(post);
  if (ctx.db.pulsePosts.length > 500) ctx.db.pulsePosts = ctx.db.pulsePosts.slice(0, 500);
  await ctx.adapter.saveDb(ctx.db);
  return jsonResponse({ post }, 201);
});

register('POST', '/api/pulse/:id/like', async (ctx) => {
  const err = requireAuthCheck(ctx);
  if (err) return err;
  const user = ctx.currentUser!;
  const post = (ctx.db.pulsePosts || []).find((p) => p.id === ctx.params.id);
  if (!post) return jsonResponse({ error: 'Pulse post not found.' }, 404);
  const idx = post.likeUserIds.indexOf(user.id);
  if (idx >= 0) post.likeUserIds.splice(idx, 1);
  else post.likeUserIds.push(user.id);
  await ctx.adapter.saveDb(ctx.db);
  return jsonResponse({ post });
});

register('POST', '/api/pulse/:id/repost', async (ctx) => {
  const err = requireAuthCheck(ctx);
  if (err) return err;
  const user = ctx.currentUser!;
  const post = (ctx.db.pulsePosts || []).find((p) => p.id === ctx.params.id);
  if (!post) return jsonResponse({ error: 'Pulse post not found.' }, 404);
  const idx = post.repostUserIds.indexOf(user.id);
  if (idx >= 0) post.repostUserIds.splice(idx, 1);
  else post.repostUserIds.push(user.id);
  await ctx.adapter.saveDb(ctx.db);
  return jsonResponse({ post });
});

register('POST', '/api/pulse/:id/bookmark', async (ctx) => {
  const err = requireAuthCheck(ctx);
  if (err) return err;
  const user = ctx.currentUser!;
  const post = (ctx.db.pulsePosts || []).find((p) => p.id === ctx.params.id);
  if (!post) return jsonResponse({ error: 'Pulse post not found.' }, 404);
  const idx = post.bookmarkUserIds.indexOf(user.id);
  if (idx >= 0) post.bookmarkUserIds.splice(idx, 1);
  else post.bookmarkUserIds.push(user.id);
  await ctx.adapter.saveDb(ctx.db);
  return jsonResponse({ post });
});

register('POST', '/api/pulse/:id/reply', async (ctx) => {
  const err = requireAuthCheck(ctx);
  if (err) return err;
  const user = ctx.currentUser!;
  const post = (ctx.db.pulsePosts || []).find((p) => p.id === ctx.params.id);
  if (!post) return jsonResponse({ error: 'Pulse post not found.' }, 404);
  const body = await ctx.bodyJson();
  const text = String(body['body'] || '').trim().slice(0, 280);
  if (!text) return jsonResponse({ error: 'Reply cannot be empty.' }, 400);
  const reply: PulseReplyRecord = {
    id: `pr_${crypto.randomBytes(5).toString('hex')}`,
    postId: post.id,
    authorId: user.id,
    authorUsername: user.username,
    authorDisplayName: user.displayName,
    authorAvatarUrl: user.avatarUrl || '',
    body: text,
    createdAt: new Date().toISOString(),
  };
  post.replies.push(reply);
  if (post.authorId !== user.id) {
    pushActivityEntry(ctx.db, {
      userId: post.authorId,
      kind: 'comment',
      title: `@${user.username} replied to your Pulse`,
      detail: text.slice(0, 90),
      targetId: post.id,
    });
  }
  await ctx.adapter.saveDb(ctx.db);
  return jsonResponse({ post, reply }, 201);
});

register('DELETE', '/api/pulse/:id', async (ctx) => {
  const err = requireAuthCheck(ctx);
  if (err) return err;
  const user = ctx.currentUser!;
  const idx = (ctx.db.pulsePosts || []).findIndex((p) => p.id === ctx.params.id);
  if (idx < 0) return jsonResponse({ error: 'Pulse post not found.' }, 404);
  const post = ctx.db.pulsePosts![idx];
  if (post.authorId !== user.id && !canTeamEnforceModeration(user.role, user.teams)) {
    return jsonResponse({ error: 'Forbidden.' }, 403);
  }
  ctx.db.pulsePosts!.splice(idx, 1);
  await ctx.adapter.saveDb(ctx.db);
  return jsonResponse({ ok: true });
});

// ============================================================================
// COMMUNITY SERVER OWNER CONTROLS, TRANSFER, BOTS & GIVEAWAYS
// ============================================================================
register('PATCH', '/api/groups/:id/settings', async (ctx) => {
  const err = requireAuthCheck(ctx);
  if (err) return err;
  const db = ctx.db;
  const actor = ctx.currentUser!;
  const group = db.groups.find((g) => g.id === ctx.params.id);
  if (!group) return jsonResponse({ error: 'Community not found.' }, 404);
  const mem = db.groupMemberships.find((m) => m.groupId === group.id && m.userId === actor.id);
  if (!mem || !['Owner', 'Admin'].includes(mem.role)) {
    return jsonResponse({ error: 'Only server Owners or Admins can edit settings.' }, 403);
  }
  const body = await ctx.bodyJson();
  const memberCount = db.groupMemberships.filter((m) => m.groupId === group.id).length;
  const perkStatus = calculateCommunityPerkLevel({ memberCount, createdAt: group.createdAt || null });

  if (typeof body['name'] === 'string' && body['name'].trim().length >= 2) {
    group.name = body['name'].trim().slice(0, 60);
  }
  if (typeof body['description'] === 'string') {
    group.description = body['description'].trim().slice(0, 280);
  }
  if (typeof body['welcomeMessage'] === 'string') {
    if (body['welcomeMessage'].trim() && !hasCommunityPerk(perkStatus, 'custom_welcome')) {
      return jsonResponse({ error: 'Custom welcome messages unlock at Community Level 1 (10+ members).' }, 403);
    }
    group.welcomeMessage = body['welcomeMessage'].trim().slice(0, 240);
  }
  if (Array.isArray(body['rules'])) {
    group.rules = body['rules']
      .map((r) => String(r || '').trim().slice(0, 200))
      .filter(Boolean)
      .slice(0, 12);
  } else if (typeof body['rules'] === 'string') {
    group.rules = body['rules']
      .split(/\r?\n/)
      .map((r) => r.trim().slice(0, 200))
      .filter(Boolean)
      .slice(0, 12);
  }
  if (typeof body['coverUrl'] === 'string') {
    const cleanCover = body['coverUrl'].trim() ? sanitizeExternalHttpUrl(body['coverUrl'].trim()) : '';
    if (body['coverUrl'].trim() && !cleanCover) {
      return jsonResponse({ error: 'Community icon URL must be a valid HTTPS link.' }, 400);
    }
    if (cleanCover && isAnimatedMediaUrl(cleanCover) && !hasCommunityPerk(perkStatus, 'animated_icon')) {
      return jsonResponse({ error: 'Animated community icons unlock at Level 1 (10+ members).' }, 403);
    }
    group.coverUrl = cleanCover || '';
  }
  if (typeof body['bannerUrl'] === 'string') {
    const cleanBanner = body['bannerUrl'].trim() ? sanitizeExternalHttpUrl(body['bannerUrl'].trim()) : '';
    if (body['bannerUrl'].trim() && !cleanBanner) {
      return jsonResponse({ error: 'Community banner URL must be a valid HTTPS link.' }, 400);
    }
    if (cleanBanner && isAnimatedMediaUrl(cleanBanner) && !hasCommunityPerk(perkStatus, 'animated_banner')) {
      return jsonResponse({ error: 'Animated community banners unlock at Level 2 (100+ members & 1+ week old).' }, 403);
    }
    group.bannerUrl = cleanBanner || '';
  }
  if (typeof body['vanityCode'] === 'string') {
    const normalized = body['vanityCode']
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9-]+/g, '')
      .slice(0, 24);
    if (normalized && !hasCommunityPerk(perkStatus, 'vanity_link')) {
      return jsonResponse({ error: 'Custom vanity invite links unlock at Level 4 (over 1,000 members & 8+ weeks old).' }, 403);
    }
    if (normalized && db.groups.some((other) => other.id !== group.id && other.vanityCode === normalized)) {
      return jsonResponse({ error: 'That vanity link is already claimed by another community.' }, 409);
    }
    group.vanityCode = normalized || null;
  }
  if (typeof body['discoverable'] === 'boolean') {
    if (body['discoverable'] && !hasCommunityPerk(perkStatus, 'discoverable')) {
      return jsonResponse({ error: 'Explore discoverability unlocks at Level 4 (over 1,000 members & 8+ weeks old).' }, 403);
    }
    group.discoverable = body['discoverable'];
  }
  if (typeof body['slowmodeSeconds'] === 'number' && Number.isFinite(body['slowmodeSeconds'])) {
    group.slowmodeSeconds = Math.max(0, Math.min(3600, Math.floor(body['slowmodeSeconds'])));
  }
  if (['none', 'low', 'medium', 'high'].includes(String(body['verificationLevel']))) {
    group.verificationLevel = body['verificationLevel'] as 'none' | 'low' | 'medium' | 'high';
  }
  if (typeof body['accentHex'] === 'string' && /^#[0-9a-fA-F]{6}$/.test(body['accentHex'].trim())) {
    if (!hasCommunityPerk(perkStatus, 'custom_accent')) {
      return jsonResponse({ error: 'Custom accent colors unlock at Community Level 3 (500+ members & 4+ weeks old).' }, 403);
    }
    group.accentHex = body['accentHex'].trim().toLowerCase();
  }
  group.level = calculateGroupLevel(group.hypePoints || 0);
  await ctx.adapter.saveDb(db);
  return jsonResponse({
    ok: true,
    group: {
      ...group,
      memberCount,
      perkLevel: perkStatus.level,
      ageDays: perkStatus.ageDays,
      ageWeeks: perkStatus.ageWeeks,
      maxStorageBytes: perkStatus.tier.storagePoolBytes,
      maxUploadFileBytes: perkStatus.tier.maxUploadFileBytes,
    },
  });
});

register('POST', '/api/groups/:id/transfer-ownership', async (ctx) => {
  const err = requireAuthCheck(ctx);
  if (err) return err;
  const db = ctx.db;
  const actor = ctx.currentUser!;
  const group = db.groups.find((g) => g.id === ctx.params.id);
  if (!group) return jsonResponse({ error: 'Community not found.' }, 404);
  const actorMem = db.groupMemberships.find((m) => m.groupId === group.id && m.userId === actor.id);
  if (!actorMem || actorMem.role !== 'Owner') {
    return jsonResponse({ error: 'Only the current server Owner can transfer ownership.' }, 403);
  }
  const body = await ctx.bodyJson();
  const targetUserId = String(body['targetUserId'] || '').trim();
  if (!targetUserId || targetUserId === actor.id) {
    return jsonResponse({ error: 'Select another member to transfer ownership to.' }, 400);
  }
  const targetMem = db.groupMemberships.find((m) => m.groupId === group.id && m.userId === targetUserId);
  if (!targetMem) return jsonResponse({ error: 'Target user is not a member of this server.' }, 404);
  actorMem.role = 'Admin';
  targetMem.role = 'Owner';
  group.creatorId = targetUserId;
  addAuditLog(
    db,
    actor.id,
    actor.username,
    'GROUP_OWNERSHIP_TRANSFERRED',
    'group',
    group.id,
    `Transferred ownership of "${group.name}" to user ${targetUserId}.`,
  );
  await ctx.adapter.saveDb(db);
  return jsonResponse({ ok: true, group, newOwnerId: targetUserId });
});

register('DELETE', '/api/groups/:id/channels/:channelId', async (ctx) => {
  const err = requireAuthCheck(ctx);
  if (err) return err;
  const db = ctx.db;
  const actor = ctx.currentUser!;
  const group = db.groups.find((g) => g.id === ctx.params.id);
  if (!group) return jsonResponse({ error: 'Community not found.' }, 404);
  const mem = db.groupMemberships.find((m) => m.groupId === group.id && m.userId === actor.id);
  if (!mem || !['Owner', 'Admin'].includes(mem.role)) {
    return jsonResponse({ error: 'Only Owners or Admins can delete channels.' }, 403);
  }
  group.channels = (group.channels || []).filter((c) => c.id !== ctx.params.channelId);
  await ctx.adapter.saveDb(db);
  return jsonResponse({ ok: true, channels: group.channels });
});

register('DELETE', '/api/groups/:id/members/:userId', async (ctx) => {
  const err = requireAuthCheck(ctx);
  if (err) return err;
  const db = ctx.db;
  const actor = ctx.currentUser!;
  const group = db.groups.find((g) => g.id === ctx.params.id);
  if (!group) return jsonResponse({ error: 'Community not found.' }, 404);
  const mem = db.groupMemberships.find((m) => m.groupId === group.id && m.userId === actor.id);
  if (!mem || !['Owner', 'Admin', 'Moderator'].includes(mem.role)) {
    return jsonResponse({ error: 'Insufficient permission to remove members.' }, 403);
  }
  const targetIdx = db.groupMemberships.findIndex(
    (m) => m.groupId === group.id && m.userId === ctx.params.userId,
  );
  if (targetIdx < 0) return jsonResponse({ error: 'Member not found.' }, 404);
  if (db.groupMemberships[targetIdx].role === 'Owner') {
    return jsonResponse({ error: 'Cannot kick the server owner.' }, 403);
  }
  db.groupMemberships.splice(targetIdx, 1);
  await ctx.adapter.saveDb(db);
  return jsonResponse({ ok: true });
});

// Edit Channel (name, category, description, slowmode)
register('PATCH', '/api/groups/:id/channels/:channelId', async (ctx) => {
  const err = requireAuthCheck(ctx);
  if (err) return err;
  const db = ctx.db;
  const actor = ctx.currentUser!;
  const group = db.groups.find((g) => g.id === ctx.params.id);
  if (!group) return jsonResponse({ error: 'Community not found.' }, 404);
  if (!memberHasGroupPermission(db, group.id, actor.id, 'manage_channels')) {
    return jsonResponse({ error: 'Insufficient permission to edit channels.' }, 403);
  }
  const ch = (group.channels || []).find((c) => c.id === ctx.params.channelId);
  if (!ch) return jsonResponse({ error: 'Channel not found.' }, 404);
  const body = await ctx.bodyJson();
  if (typeof body['name'] === 'string') {
    const clean = body['name'].trim().toLowerCase().replace(/[^a-z0-9-_]+/g, '-').slice(0, 32);
    if (clean) ch.name = clean;
  }
  if (typeof body['category'] === 'string' && body['category'].trim()) {
    ch.category = body['category'].trim().slice(0, 36);
  }
  if (typeof body['description'] === 'string') {
    ch.description = body['description'].trim().slice(0, 140);
  }
  if (typeof body['slowmodeSeconds'] === 'number' && Number.isFinite(body['slowmodeSeconds'])) {
    ch.slowmodeSeconds = Math.max(0, Math.min(3600, Math.floor(body['slowmodeSeconds'])));
  }
  await ctx.adapter.saveDb(db);
  return jsonResponse({ ok: true, channel: ch, channels: group.channels });
});

// Custom Roles CRUD & Assignment
const VALID_ROLE_PERMS = ALL_VALID_ROLE_PERMISSIONS;

register('POST', '/api/groups/:id/roles', async (ctx) => {
  const err = requireAuthCheck(ctx);
  if (err) return err;
  const db = ctx.db;
  const actor = ctx.currentUser!;
  const group = db.groups.find((g) => g.id === ctx.params.id);
  if (!group) return jsonResponse({ error: 'Community not found.' }, 404);
  if (!memberHasGroupPermission(db, group.id, actor.id, 'manage_roles')) {
    return jsonResponse({ error: 'You need Manage Roles permission to create roles.' }, 403);
  }
  const body = await ctx.bodyJson();
  const name = String(body['name'] || '').trim().slice(0, 32);
  if (!name) return jsonResponse({ error: 'Role name is required.' }, 400);
  const rawColor = String(body['color'] || '#38bdf8').trim();
  const color = /^#[0-9a-fA-F]{6}$/.test(rawColor) ? rawColor.toLowerCase() : '#38bdf8';
  const permissions = Array.isArray(body['permissions'])
    ? Array.from(new Set(body['permissions'].map(String).filter((p) => VALID_ROLE_PERMS.has(p))))
    : ['send_messages'];
  if (!Array.isArray(group.customRoles)) group.customRoles = [];
  if (group.customRoles.length >= 25) {
    return jsonResponse({ error: 'Maximum of 25 custom roles per server reached.' }, 400);
  }
  const role = {
    id: `role_${crypto.randomBytes(4).toString('hex')}`,
    name,
    color,
    permissions: permissions as import('../shared/types').CommunityRolePermission[],
    hoist: body['hoist'] !== false,
    position: group.customRoles.length + 1,
  };
  group.customRoles.push(role);
  await ctx.adapter.saveDb(db);
  return jsonResponse({ ok: true, role, customRoles: group.customRoles }, 201);
});

register('PATCH', '/api/groups/:id/roles/:roleId', async (ctx) => {
  const err = requireAuthCheck(ctx);
  if (err) return err;
  const db = ctx.db;
  const actor = ctx.currentUser!;
  const group = db.groups.find((g) => g.id === ctx.params.id);
  if (!group) return jsonResponse({ error: 'Community not found.' }, 404);
  if (!memberHasGroupPermission(db, group.id, actor.id, 'manage_roles')) {
    return jsonResponse({ error: 'You need Manage Roles permission to edit roles.' }, 403);
  }
  const role = (group.customRoles || []).find((r) => r.id === ctx.params.roleId);
  if (!role) return jsonResponse({ error: 'Role not found.' }, 404);
  const body = await ctx.bodyJson();
  if (typeof body['name'] === 'string' && body['name'].trim()) role.name = body['name'].trim().slice(0, 32);
  if (typeof body['color'] === 'string' && /^#[0-9a-fA-F]{6}$/.test(body['color'].trim())) {
    role.color = body['color'].trim().toLowerCase();
  }
  if (Array.isArray(body['permissions'])) {
    role.permissions = Array.from(
      new Set(body['permissions'].map(String).filter((p) => VALID_ROLE_PERMS.has(p))),
    ) as import('../shared/types').CommunityRolePermission[];
  }
  if (typeof body['hoist'] === 'boolean') role.hoist = body['hoist'];
  await ctx.adapter.saveDb(db);
  return jsonResponse({ ok: true, role, customRoles: group.customRoles });
});

register('DELETE', '/api/groups/:id/roles/:roleId', async (ctx) => {
  const err = requireAuthCheck(ctx);
  if (err) return err;
  const db = ctx.db;
  const actor = ctx.currentUser!;
  const group = db.groups.find((g) => g.id === ctx.params.id);
  if (!group) return jsonResponse({ error: 'Community not found.' }, 404);
  if (!memberHasGroupPermission(db, group.id, actor.id, 'manage_roles')) {
    return jsonResponse({ error: 'You need Manage Roles permission to delete roles.' }, 403);
  }
  group.customRoles = (group.customRoles || []).filter((r) => r.id !== ctx.params.roleId);
  for (const m of db.groupMemberships) {
    if (m.groupId === group.id && Array.isArray(m.customRoleIds)) {
      m.customRoleIds = m.customRoleIds.filter((id) => id !== ctx.params.roleId);
    }
  }
  await ctx.adapter.saveDb(db);
  return jsonResponse({ ok: true, customRoles: group.customRoles });
});

register('POST', '/api/groups/:id/members/:userId/roles', async (ctx) => {
  const err = requireAuthCheck(ctx);
  if (err) return err;
  const db = ctx.db;
  const actor = ctx.currentUser!;
  const group = db.groups.find((g) => g.id === ctx.params.id);
  if (!group) return jsonResponse({ error: 'Community not found.' }, 404);
  if (!memberHasGroupPermission(db, group.id, actor.id, 'manage_roles')) {
    return jsonResponse({ error: 'You need Manage Roles permission to assign roles.' }, 403);
  }
  const targetMem = db.groupMemberships.find(
    (m) => m.groupId === group.id && m.userId === ctx.params.userId,
  );
  if (!targetMem) return jsonResponse({ error: 'Member not found.' }, 404);
  const body = await ctx.bodyJson();
  const validRoleIds = new Set((group.customRoles || []).map((r) => r.id));
  if (Array.isArray(body['customRoleIds'])) {
    targetMem.customRoleIds = Array.from(
      new Set(body['customRoleIds'].map(String).filter((id) => validRoleIds.has(id))),
    );
  } else if (typeof body['toggleRoleId'] === 'string' && validRoleIds.has(body['toggleRoleId'])) {
    const curr = new Set(Array.isArray(targetMem.customRoleIds) ? targetMem.customRoleIds : []);
    if (curr.has(body['toggleRoleId'])) curr.delete(body['toggleRoleId']);
    else curr.add(body['toggleRoleId']);
    targetMem.customRoleIds = Array.from(curr);
  }
  await ctx.adapter.saveDb(db);
  return jsonResponse({ ok: true, member: targetMem });
});

register('POST', '/api/groups/:id/members/:userId/moderate', async (ctx) => {
  const err = requireAuthCheck(ctx);
  if (err) return err;
  const db = ctx.db;
  const actor = ctx.currentUser!;
  const group = db.groups.find((g) => g.id === ctx.params.id);
  if (!group) return jsonResponse({ error: 'Community not found.' }, 404);
  const body = await ctx.bodyJson();
  const action = String(body['action'] || '').trim();
  const targetIdx = db.groupMemberships.findIndex(
    (m) => m.groupId === group.id && m.userId === ctx.params.userId,
  );
  if (targetIdx < 0) return jsonResponse({ error: 'Member not found.' }, 404);
  const target = db.groupMemberships[targetIdx];
  if (target.role === 'Owner') {
    return jsonResponse({ error: 'Cannot moderate the server owner.' }, 403);
  }
  if (action === 'kick') {
    if (!memberHasGroupPermission(db, group.id, actor.id, 'kick_members')) {
      return jsonResponse({ error: 'Missing Kick Members permission.' }, 403);
    }
    db.groupMemberships.splice(targetIdx, 1);
    await ctx.adapter.saveDb(db);
    return jsonResponse({ ok: true, action: 'kick', userId: ctx.params.userId });
  }
  if (action === 'mute') {
    if (!memberHasGroupPermission(db, group.id, actor.id, 'mute_members')) {
      return jsonResponse({ error: 'Missing Mute Members permission.' }, 403);
    }
    const mins = Math.max(1, Math.min(10080, Number(body['durationMinutes']) || 60));
    target.mutedUntil = new Date(Date.now() + mins * 60_000).toISOString();
    await ctx.adapter.saveDb(db);
    return jsonResponse({ ok: true, action: 'mute', mutedUntil: target.mutedUntil });
  }
  if (action === 'unmute') {
    if (!memberHasGroupPermission(db, group.id, actor.id, 'mute_members')) {
      return jsonResponse({ error: 'Missing Mute Members permission.' }, 403);
    }
    target.mutedUntil = null;
    await ctx.adapter.saveDb(db);
    return jsonResponse({ ok: true, action: 'unmute', mutedUntil: null });
  }
  return jsonResponse({ error: 'Unsupported moderation action.' }, 400);
});

// Developer Portal Overview (all servers & bots managed by current user)
register('GET', '/api/dev/overview', (ctx) => {
  const err = requireAuthCheck(ctx);
  if (err) return err;
  const actor = ctx.currentUser!;
  const manageableGroupIds = new Set(
    ctx.db.groupMemberships
      .filter((m) => m.userId === actor.id && ['Owner', 'Admin', 'Moderator'].includes(m.role))
      .map((m) => m.groupId),
  );
  const servers = ctx.db.groups
    .filter((g) => manageableGroupIds.has(g.id))
    .map((g) => ({
      id: g.id,
      name: g.name,
      category: g.category,
      memberCount: ctx.db.groupMemberships.filter((m) => m.groupId === g.id).length,
      bots: (g.bots || []).map((b) => ({ ...b })),
    }));
  const totalBots = servers.reduce((sum, s) => sum + s.bots.length, 0);
  const totalInvocations = servers.reduce(
    (sum, s) => sum + s.bots.reduce((bs, b) => bs + (b.invocationsCount || 0), 0),
    0,
  );
  return jsonResponse({
    servers,
    totalBots,
    totalInvocations,
    apiBasePath: '/api/groups/:groupId/bots/:botId/run',
    hasDevClearance: canTeamManageEngineering(actor.role, actor.teams),
    role: actor.role,
  });
});

// Helper: mask stored secret token cleanly without leaking key material
function maskSecretToken(raw?: string | null): string {
  const token = (raw || '').trim();
  if (!token) return '';
  if (token.length <= 10) return `${token.slice(0, 2)}••••••`;
  return `${token.slice(0, 6)}••••••••${token.slice(-4)}`;
}

// Helper: server-side Puter AI call via Puter API driver endpoint
async function callPuterAiCompletion(options: {
  token: string;
  model: string;
  prompt: string;
  systemInstruction?: string;
}): Promise<{ ok: boolean; reply?: string; error?: string; status?: number }> {
  const { token, model, prompt, systemInstruction } = options;
  const messages = [
    ...(systemInstruction ? [{ role: 'system', content: systemInstruction }] : []),
    { role: 'user', content: prompt },
  ];
  try {
    const resp = await fetch('https://api.puter.com/drivers/call', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        interface: 'puter-chat-completion',
        driver: 'openai-completion',
        method: 'complete',
        args: {
          messages,
          model: model || 'gpt-4o-mini',
        },
      }),
    });
    const rawText = await resp.text();
    let parsed: unknown = null;
    try {
      parsed = JSON.parse(rawText);
    } catch {
      parsed = null;
    }
    if (!resp.ok) {
      const errMsg =
        (parsed as { message?: string; error?: string } | null)?.message ||
        (parsed as { error?: string } | null)?.error ||
        `Puter AI returned HTTP ${resp.status}`;
      return { ok: false, error: errMsg, status: resp.status };
    }
    const obj = parsed as {
      result?: { message?: { content?: string }; text?: string };
      message?: { content?: string };
      text?: string;
      success?: boolean;
      error?: { message?: string } | string;
    } | null;
    if (obj?.success === false) {
      const msg =
        typeof obj.error === 'string'
          ? obj.error
          : obj.error?.message || 'Puter AI rejected the request.';
      return { ok: false, error: msg, status: 400 };
    }
    const reply =
      obj?.result?.message?.content ||
      obj?.result?.text ||
      obj?.message?.content ||
      obj?.text ||
      '';
    if (!reply.trim()) {
      return { ok: false, error: 'Puter AI returned an empty response.', status: 502 };
    }
    return { ok: true, reply: reply.trim() };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Unable to reach Puter AI upstream.',
      status: 502,
    };
  }
}

// Dev Station: Puter AI token & model configuration (strictly Developer / Founder / Engineering only)
register('GET', '/api/dev/puter', (ctx) => {
  const err = requireAuthCheck(ctx);
  if (err) return err;
  const actor = ctx.currentUser!;
  if (!canTeamManageEngineering(actor.role, actor.teams)) {
    return jsonResponse({ error: 'Developer or Engineering clearance required.' }, 403);
  }
  const cfg = ctx.db.devConfig || {};
  const hasToken = Boolean(cfg.puterAiToken && cfg.puterAiToken.trim().length > 0);
  return jsonResponse({
    configured: hasToken,
    tokenMasked: hasToken ? maskSecretToken(cfg.puterAiToken) : '',
    model: cfg.puterAiModel || 'gpt-4o-mini',
    enabled: Boolean(cfg.puterAiEnabled && hasToken),
    updatedAt: cfg.updatedAt || null,
    updatedBy: cfg.updatedBy || null,
  });
});

register('PUT', '/api/dev/puter', async (ctx) => {
  const err = requireAuthCheck(ctx);
  if (err) return err;
  const actor = ctx.currentUser!;
  if (!canTeamManageEngineering(actor.role, actor.teams)) {
    return jsonResponse({ error: 'Developer or Engineering clearance required.' }, 403);
  }
  const body = await ctx.bodyJson();
  const clearToken = Boolean(body['clearToken']);
  const incomingToken = typeof body['token'] === 'string' ? body['token'].trim() : '';
  const allowedModels = [
    'gpt-4o-mini',
    'gpt-4o',
    'claude-3-5-sonnet',
    'claude-3-7-sonnet',
    'deepseek-chat',
    'gemini-2.0-flash',
    'meta-llama/Meta-Llama-3.1-70B-Instruct-Turbo',
  ];
  const requestedModel = typeof body['model'] === 'string' ? body['model'].trim() : '';
  const model = allowedModels.includes(requestedModel)
    ? requestedModel
    : ctx.db.devConfig?.puterAiModel || 'gpt-4o-mini';

  const prev = ctx.db.devConfig || {};
  const nextToken = clearToken
    ? ''
    : incomingToken.length > 0
    ? incomingToken.slice(0, 2048)
    : prev.puterAiToken || '';

  const enabled = nextToken
    ? typeof body['enabled'] === 'boolean'
      ? body['enabled']
      : prev.puterAiEnabled ?? true
    : false;

  ctx.db.devConfig = {
    puterAiToken: nextToken,
    puterAiModel: model,
    puterAiEnabled: enabled,
    updatedAt: new Date().toISOString(),
    updatedBy: actor.username,
  };
  addAuditLog(
    ctx.db,
    actor.id,
    actor.username,
    clearToken ? 'PUTER_AI_TOKEN_CLEARED' : incomingToken ? 'PUTER_AI_TOKEN_UPDATED' : 'PUTER_AI_CONFIG_UPDATED',
    'platform',
    'puter_ai',
    `Puter AI updated (model: ${model}, enabled: ${enabled}, token: ${nextToken ? 'configured' : 'cleared'}).`,
  );
  await ctx.adapter.saveDb(ctx.db);

  return jsonResponse({
    configured: Boolean(nextToken),
    tokenMasked: nextToken ? maskSecretToken(nextToken) : '',
    model,
    enabled,
    updatedAt: ctx.db.devConfig.updatedAt,
    updatedBy: ctx.db.devConfig.updatedBy,
  });
});

register('POST', '/api/dev/puter/test', async (ctx) => {
  const err = requireAuthCheck(ctx);
  if (err) return err;
  const actor = ctx.currentUser!;
  if (!canTeamManageEngineering(actor.role, actor.teams)) {
    return jsonResponse({ error: 'Developer or Engineering clearance required.' }, 403);
  }
  const body = await ctx.bodyJson();
  const prompt = String(body['prompt'] || '').trim().slice(0, 2000);
  if (!prompt) {
    return jsonResponse({ error: 'Please enter a test prompt.' }, 400);
  }
  const cfg = ctx.db.devConfig || {};
  const token = (cfg.puterAiToken || '').trim();
  if (!token) {
    return jsonResponse({ error: 'Save your Puter AI token first before running a live test.' }, 400);
  }
  const model = typeof body['model'] === 'string' && body['model'].trim()
    ? body['model'].trim().slice(0, 80)
    : cfg.puterAiModel || 'gpt-4o-mini';

  const result = await callPuterAiCompletion({
    token,
    model,
    prompt,
    systemInstruction: 'You are Puter AI running inside HopPic Dev Station. Respond concisely and clearly.',
  });
  if (!result.ok) {
    return jsonResponse({ error: result.error || 'Puter AI test failed.' }, result.status || 502);
  }
  return jsonResponse({
    reply: result.reply,
    model,
    provider: 'puter',
  });
});

// Dev Station: 100 Paced Engagement Accounts powered by Puter AI (Developer / Founder / Engineering only)
function getEngagementConfig(db: StoredDatabase): EngagementBotConfig {
  return {
    ...DEFAULT_ENGAGEMENT_BOT_CONFIG,
    ...(db.engagementBotsConfig || {}),
  };
}

register('GET', '/api/dev/engagement-bots', (ctx) => {
  const err = requireAuthCheck(ctx);
  if (err) return err;
  const actor = ctx.currentUser!;
  if (!canTeamManageEngineering(actor.role, actor.teams)) {
    return jsonResponse({ error: 'Developer or Engineering clearance required.' }, 403);
  }
  const config = getEngagementConfig(ctx.db);
  const accounts = ctx.db.users.filter((u) => u.isEngagementAccount);
  const log = (ctx.db.engagementActivityLog || []).slice(0, 40);
  const puterReady = Boolean(
    ctx.db.devConfig?.puterAiToken?.trim() && ctx.db.devConfig?.puterAiEnabled !== false,
  );
  return jsonResponse({
    config: { ...config, seededCount: accounts.length },
    accountsCount: accounts.length,
    sampleAccounts: accounts.slice(0, 12).map((u) => ({
      id: u.id,
      username: u.username,
      displayName: u.displayName,
      bio: u.bio,
      interests: u.engagementInterests || [],
      tone: u.engagementTone || 'casual',
    })),
    puterReady,
    puterModel: ctx.db.devConfig?.puterAiModel || 'gpt-4o-mini',
    recentActivity: log,
  });
});

register('PUT', '/api/dev/engagement-bots', async (ctx) => {
  const err = requireAuthCheck(ctx);
  if (err) return err;
  const actor = ctx.currentUser!;
  if (!canTeamManageEngineering(actor.role, actor.teams)) {
    return jsonResponse({ error: 'Developer or Engineering clearance required.' }, 403);
  }
  const body = await ctx.bodyJson();
  const prev = getEngagementConfig(ctx.db);
  const clamp = (val: unknown, fallback: number, min: number, max: number) =>
    typeof val === 'number' && Number.isFinite(val)
      ? Math.max(min, Math.min(max, Math.floor(val)))
      : fallback;

  ctx.db.engagementBotsConfig = {
    ...prev,
    enabled: typeof body['enabled'] === 'boolean' ? body['enabled'] : prev.enabled,
    minVideoAgeMinutes: clamp(body['minVideoAgeMinutes'], prev.minVideoAgeMinutes, 10, 1440),
    maxActionsPerTick: clamp(body['maxActionsPerTick'], prev.maxActionsPerTick, 1, 3),
    commentCooldownMinutesPerVideo: clamp(
      body['commentCooldownMinutesPerVideo'],
      prev.commentCooldownMinutesPerVideo,
      30,
      1440,
    ),
    maxCommentsPerAccountPerDay: clamp(
      body['maxCommentsPerAccountPerDay'],
      prev.maxCommentsPerAccountPerDay,
      1,
      5,
    ),
    maxLikesPerAccountPerDay: clamp(
      body['maxLikesPerAccountPerDay'],
      prev.maxLikesPerAccountPerDay,
      1,
      15,
    ),
    maxAutoLikesPerVideo: clamp(body['maxAutoLikesPerVideo'], prev.maxAutoLikesPerVideo, 1, 30),
    maxAutoCommentsPerVideo: clamp(body['maxAutoCommentsPerVideo'], prev.maxAutoCommentsPerVideo, 1, 8),
    minMinutesBetweenTicks: clamp(body['minMinutesBetweenTicks'], prev.minMinutesBetweenTicks, 10, 240),
    updatedAt: new Date().toISOString(),
    updatedBy: actor.username,
  };
  await ctx.adapter.saveDb(ctx.db);
  return jsonResponse({ ok: true, config: ctx.db.engagementBotsConfig });
});

register('POST', '/api/dev/engagement-bots/seed', async (ctx) => {
  const err = requireAuthCheck(ctx);
  if (err) return err;
  const actor = ctx.currentUser!;
  if (!canTeamManageEngineering(actor.role, actor.teams)) {
    return jsonResponse({ error: 'Developer or Engineering clearance required.' }, 403);
  }
  const seeds = generateEngagementAccountSeeds(100);
  let created = 0;
  for (const seed of seeds) {
    if (ctx.db.users.some((u) => u.id === seed.id || u.username.toLowerCase() === seed.username.toLowerCase())) {
      continue;
    }
    ctx.db.users.push({
      id: seed.id,
      email: `${seed.id}@internal.hoppic.local`,
      username: seed.username,
      displayName: seed.displayName,
      passwordHash: `locked:${crypto.randomBytes(24).toString('hex')}`,
      authProvider: 'email',
      isVerifiedEmail: false,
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
      bio: seed.bio,
      profileTheme: 'charcoal',
      profileFont: 'system',
      twoFactorEnabled: false,
      totpSecret: null,
      dataSaverMode: false,
      reducedMotion: false,
      showInboxActivitySummary: false,
      readReceiptsEnabled: false,
      typingIndicatorsEnabled: false,
      autoArchiveEnabled: false,
      storageQuotaBytes: 0,
      blockedUserIds: [],
      mutedUserIds: [],
      recommendationHistoryCount: 0,
      deletionScheduledAt: null,
      deactivatedAt: null,
      restrictionReason: null,
      restrictionExpiresAt: null,
      selfbotStrikes: 0,
      lastSeenAt: seed.createdAt,
      isEngagementAccount: true,
      engagementTone: seed.tone,
      engagementInterests: seed.interests,
      createdAt: seed.createdAt,
    });
    created += 1;
  }
  const totalCount = ctx.db.users.filter((u) => u.isEngagementAccount).length;
  ctx.db.engagementBotsConfig = {
    ...getEngagementConfig(ctx.db),
    seededCount: totalCount,
    updatedAt: new Date().toISOString(),
    updatedBy: actor.username,
  };
  addAuditLog(
    ctx.db,
    actor.id,
    actor.username,
    'ENGAGEMENT_ACCOUNTS_SEEDED',
    'platform',
    'engagement_accounts',
    `Seeded ${created} new automated viewer accounts (${totalCount} total).`,
  );
  await ctx.adapter.saveDb(ctx.db);
  return jsonResponse({ ok: true, created, totalCount });
});

register('POST', '/api/dev/engagement-bots/tick', async (ctx) => {
  const err = requireAuthCheck(ctx);
  if (err) return err;
  const actor = ctx.currentUser!;
  if (!canTeamManageEngineering(actor.role, actor.teams)) {
    return jsonResponse({ error: 'Developer or Engineering clearance required.' }, 403);
  }
  const db = ctx.db;
  const cfg = getEngagementConfig(db);
  const nowMs = Date.now();
  const forceBypassWait = Boolean((await ctx.bodyJson())['manual']);
  if (!forceBypassWait) {
    const gate = canRunEngagementTickNow(cfg, nowMs);
    if (!gate.ok) {
      return jsonResponse(
        { error: `Cooling down to avoid spam. Wait ${gate.waitMinutes} more minute(s).` },
        429,
      );
    }
  }
  const accounts = db.users.filter((u) => u.isEngagementAccount);
  if (accounts.length === 0) {
    return jsonResponse({ error: 'Seed the 100 engagement accounts first.' }, 400);
  }
  const token = (db.devConfig?.puterAiToken || '').trim();
  const puterModel = db.devConfig?.puterAiModel || 'gpt-4o-mini';
  const puterEnabled = Boolean(token && db.devConfig?.puterAiEnabled !== false);
  const publicVideos = db.videos.filter(
    (v) => v.visibility === 'public' && v.processingStatus === 'ready' && !v.isArchived,
  );
  if (publicVideos.length === 0) {
    return jsonResponse({ error: 'No public active videos available yet.' }, 400);
  }

  const dayAgoMs = nowMs - 24 * 60 * 60 * 1000;
  const log = db.engagementActivityLog || [];
  const actionsTaken: typeof log = [];

  for (let step = 0; step < cfg.maxActionsPerTick; step += 1) {
    // Prefer videos old enough so fresh uploads never get instant engagement spikes
    const eligibleVideos = publicVideos.filter((v) => {
      const createdMs = Date.parse(v.createdAt || '');
      if (!Number.isFinite(createdMs)) return false;
      const ageMin = (nowMs - createdMs) / 60000;
      const autoLikes = db.videoLikes.filter(
        (l) => l.videoId === v.id && accounts.some((a) => a.id === l.userId),
      ).length;
      const allowedLikes = computeAllowedAutoLikesForAge({
        videoAgeMinutes: ageMin,
        minVideoAgeMinutes: cfg.minVideoAgeMinutes,
        maxAutoLikesPerVideo: cfg.maxAutoLikesPerVideo,
      });
      return autoLikes < allowedLikes;
    });
    if (eligibleVideos.length === 0) break;

    const video = eligibleVideos[Math.floor(Math.random() * eligibleVideos.length)];
    const existingAutoComments = db.comments.filter(
      (c) => c.videoId === video.id && accounts.some((a) => a.id === c.authorId),
    );
    const lastAutoCommentAt =
      existingAutoComments.length > 0
        ? existingAutoComments.reduce((latest, c) =>
            Date.parse(c.createdAt) > Date.parse(latest) ? c.createdAt : latest,
          existingAutoComments[0].createdAt)
        : null;

    const wantsComment =
      puterEnabled &&
      video.allowComments !== 'off' &&
      Math.random() < 0.45 &&
      canVideoReceiveAutoComment({
        video: {
          videoId: video.id,
          createdAt: video.createdAt,
          autoLikesCount: 0,
          autoCommentsCount: existingAutoComments.length,
          lastAutoCommentAt,
        },
        config: cfg,
        nowMs,
      });

    if (wantsComment) {
      const candidateAccounts = accounts.filter((a) => {
        const recentComments = log.filter(
          (e) => e.accountId === a.id && e.action === 'comment' && Date.parse(e.createdAt) >= dayAgoMs,
        ).length;
        const alreadyCommented = db.comments.some((c) => c.videoId === video.id && c.authorId === a.id);
        return recentComments < cfg.maxCommentsPerAccountPerDay && !alreadyCommented;
      });
      if (candidateAccounts.length > 0) {
        const picker = candidateAccounts[Math.floor(Math.random() * candidateAccounts.length)];
        const promptParts = buildOrganicCommentPrompt({
          account: {
            tone: picker.engagementTone || 'casual',
            interests: picker.engagementInterests || [],
          },
          videoTitle: video.title,
          videoCaption: video.caption || '',
          category: video.editCategory || 'General',
          existingComments: db.comments
            .filter((c) => c.videoId === video.id)
            .slice(-5)
            .map((c) => c.body),
        });
        const aiRes = await callPuterAiCompletion({
          token,
          model: puterModel,
          prompt: promptParts.prompt,
          systemInstruction: promptParts.systemInstruction,
        });
        if (aiRes.ok && aiRes.reply) {
          const check = validateEngagementCommentText(aiRes.reply);
          if (check.ok && check.cleaned) {
            const nowIso = new Date().toISOString();
            db.comments.unshift({
              id: `cmt_${crypto.randomBytes(6).toString('hex')}`,
              videoId: video.id,
              authorId: picker.id,
              authorUsername: picker.username,
              authorDisplayName: picker.displayName,
              authorAvatarUrl: '',
              parentId: null,
              body: check.cleaned,
              imageAttachmentUrl: null,
              isCreatorPick: false,
              likesCount: 0,
              createdAt: nowIso,
            });
            const entry = {
              id: `eng_act_${crypto.randomBytes(5).toString('hex')}`,
              accountId: picker.id,
              username: picker.username,
              videoId: video.id,
              videoTitle: video.title,
              action: 'comment' as const,
              commentText: check.cleaned,
              createdAt: nowIso,
            };
            actionsTaken.push(entry);
            log.unshift(entry);
            continue;
          }
        }
      }
    }

    // Fallback to one organic like from an account under its daily cap
    const likeCandidates = accounts.filter((a) => {
      const alreadyLiked = db.videoLikes.some((l) => l.videoId === video.id && l.userId === a.id);
      const recentLikes = log.filter(
        (e) => e.accountId === a.id && e.action === 'like' && Date.parse(e.createdAt) >= dayAgoMs,
      ).length;
      return !alreadyLiked && recentLikes < cfg.maxLikesPerAccountPerDay;
    });
    if (likeCandidates.length === 0) break;
    const liker = likeCandidates[Math.floor(Math.random() * likeCandidates.length)];
    const nowIso = new Date().toISOString();
    db.videoLikes.push({ userId: liker.id, videoId: video.id });
    const entry = {
      id: `eng_act_${crypto.randomBytes(5).toString('hex')}`,
      accountId: liker.id,
      username: liker.username,
      videoId: video.id,
      videoTitle: video.title,
      action: 'like' as const,
      createdAt: nowIso,
    };
    actionsTaken.push(entry);
    log.unshift(entry);
  }

  db.engagementActivityLog = log.slice(0, 120);
  db.engagementBotsConfig = {
    ...cfg,
    lastTickAt: new Date().toISOString(),
  };
  await ctx.adapter.saveDb(db);
  return jsonResponse({
    ok: true,
    actionsTaken,
    puterUsed: puterEnabled,
    lastTickAt: db.engagementBotsConfig.lastTickAt,
  });
});

// Community Bots & Sandbox API
register('GET', '/api/groups/:id/bots', (ctx) => {
  const group = ctx.db.groups.find((g) => g.id === ctx.params.id);
  if (!group) return jsonResponse({ error: 'Community not found.' }, 404);
  const actor = ctx.currentUser;
  const mem = actor
    ? ctx.db.groupMemberships.find((m) => m.groupId === group.id && m.userId === actor.id)
    : undefined;
  const canSeeTokens = Boolean(mem && ['Owner', 'Admin'].includes(mem.role));
  const bots = (group.bots || []).map((b) => ({
    ...b,
    apiTokenMasked: canSeeTokens ? b.apiTokenMasked : 'hpb_••••••••••••',
  }));
  return jsonResponse({ bots });
});

register('POST', '/api/groups/:id/bots', async (ctx) => {
  const err = requireAuthCheck(ctx);
  if (err) return err;
  const db = ctx.db;
  const actor = ctx.currentUser!;
  const group = db.groups.find((g) => g.id === ctx.params.id);
  if (!group) return jsonResponse({ error: 'Community not found.' }, 404);
  const mem = db.groupMemberships.find((m) => m.groupId === group.id && m.userId === actor.id);
  if (!mem || !['Owner', 'Admin'].includes(mem.role)) {
    return jsonResponse({ error: 'Only Owners or Admins can create community bots.' }, 403);
  }
  const body = await ctx.bodyJson();
  const name = String(body['name'] || '').trim().slice(0, 40);
  if (!name) return jsonResponse({ error: 'Bot name is required.' }, 400);
  const avatarEmoji = String(body['avatarEmoji'] || '🤖').trim().slice(0, 8) || '🤖';
  const description = String(body['description'] || '').trim().slice(0, 160);
  const codeSnippet = String(
    body['codeSnippet'] ||
      body['code'] ||
      `// Simple command handler\n// Available triggers below respond in your channels!\nif (command === 'ping') return 'Pong! Bot is online and running smoothly.';\nif (command === 'rules') return 'Be respectful, no spam, and enjoy the community!';`,
  ).slice(0, 2000);
  const rawToken = `hpb_${crypto.randomBytes(12).toString('hex')}`;
  const apiTokenMasked = `${rawToken.slice(0, 10)}••••••${rawToken.slice(-4)}`;
  const rawCommands = Array.isArray(body['commands']) ? body['commands'] : [];
  const commands = rawCommands
    .slice(0, 12)
    .map((c: unknown) => {
      const rec = c as { trigger?: string; description?: string; responseTemplate?: string };
      return {
        trigger: String(rec.trigger || '').trim().toLowerCase().replace(/[^a-z0-9_-]+/g, '').slice(0, 20),
        description: String(rec.description || '').trim().slice(0, 80),
        responseTemplate: String(rec.responseTemplate || '').trim().slice(0, 280),
      };
    })
    .filter((c) => Boolean(c.trigger && c.responseTemplate));

  const bot: CommunityBotRecord = {
    id: `bot_${crypto.randomBytes(5).toString('hex')}`,
    groupId: group.id,
    name,
    avatarEmoji,
    description,
    apiTokenMasked,
    commands:
      commands.length > 0
        ? commands
        : [
            { trigger: 'ping', description: 'Check bot status', responseTemplate: `Pong! ${name} is online.` },
            { trigger: 'welcome', description: 'Greet new members', responseTemplate: `Welcome to ${group.name}, {user}!` },
          ],
    codeSnippet,
    enabled: true,
    createdByUserId: actor.id,
    createdAt: new Date().toISOString(),
    invocationsCount: 0,
  };
  if (!Array.isArray(group.bots)) group.bots = [];
  group.bots.push(bot);
  await ctx.adapter.saveDb(db);
  return jsonResponse({ ok: true, bot, revealedToken: rawToken }, 201);
});

register('PATCH', '/api/groups/:id/bots/:botId', async (ctx) => {
  const err = requireAuthCheck(ctx);
  if (err) return err;
  const db = ctx.db;
  const actor = ctx.currentUser!;
  const group = db.groups.find((g) => g.id === ctx.params.id);
  if (!group) return jsonResponse({ error: 'Community not found.' }, 404);
  const mem = db.groupMemberships.find((m) => m.groupId === group.id && m.userId === actor.id);
  if (!mem || !['Owner', 'Admin'].includes(mem.role)) {
    return jsonResponse({ error: 'Forbidden.' }, 403);
  }
  const bot = (group.bots || []).find((b) => b.id === ctx.params.botId);
  if (!bot) return jsonResponse({ error: 'Bot not found.' }, 404);
  const body = await ctx.bodyJson();
  if (typeof body['name'] === 'string' && body['name'].trim()) bot.name = body['name'].trim().slice(0, 40);
  if (typeof body['avatarEmoji'] === 'string' && body['avatarEmoji'].trim()) {
    bot.avatarEmoji = body['avatarEmoji'].trim().slice(0, 8);
  }
  if (typeof body['description'] === 'string') bot.description = body['description'].trim().slice(0, 160);
  if (typeof body['codeSnippet'] === 'string') bot.codeSnippet = body['codeSnippet'].slice(0, 2000);
  else if (typeof body['code'] === 'string') bot.codeSnippet = body['code'].slice(0, 2000);
  if (typeof body['enabled'] === 'boolean') bot.enabled = body['enabled'];
  if (Array.isArray(body['commands'])) {
    bot.commands = body['commands']
      .slice(0, 12)
      .map((c: unknown) => {
        const rec = c as { trigger?: string; description?: string; responseTemplate?: string };
        return {
          trigger: String(rec.trigger || '').trim().toLowerCase().replace(/[^a-z0-9_-]+/g, '').slice(0, 20),
          description: String(rec.description || '').trim().slice(0, 80),
          responseTemplate: String(rec.responseTemplate || '').trim().slice(0, 280),
        };
      })
      .filter((c) => Boolean(c.trigger && c.responseTemplate));
  }
  await ctx.adapter.saveDb(db);
  return jsonResponse({ ok: true, bot });
});

register('DELETE', '/api/groups/:id/bots/:botId', async (ctx) => {
  const err = requireAuthCheck(ctx);
  if (err) return err;
  const db = ctx.db;
  const actor = ctx.currentUser!;
  const group = db.groups.find((g) => g.id === ctx.params.id);
  if (!group) return jsonResponse({ error: 'Community not found.' }, 404);
  const mem = db.groupMemberships.find((m) => m.groupId === group.id && m.userId === actor.id);
  if (!mem || !['Owner', 'Admin'].includes(mem.role)) {
    return jsonResponse({ error: 'Forbidden.' }, 403);
  }
  group.bots = (group.bots || []).filter((b) => b.id !== ctx.params.botId);
  await ctx.adapter.saveDb(db);
  return jsonResponse({ ok: true });
});

register('POST', '/api/groups/:id/bots/:botId/run', async (ctx) => {
  const err = requireAuthCheck(ctx);
  if (err) return err;
  const db = ctx.db;
  const actor = ctx.currentUser!;
  const group = db.groups.find((g) => g.id === ctx.params.id);
  if (!group) return jsonResponse({ error: 'Community not found.' }, 404);
  const bot = (group.bots || []).find((b) => b.id === ctx.params.botId);
  if (!bot || !bot.enabled) return jsonResponse({ error: 'Bot is not active.' }, 404);
  const body = await ctx.bodyJson();
  const rawInput = String(body['input'] || '').trim();
  const stripped = rawInput.startsWith('!') || rawInput.startsWith('/') ? rawInput.slice(1) : rawInput;
  const [cmdRaw, ...rest] = stripped.split(/\s+/);
  const cmd = (cmdRaw || '').toLowerCase();
  const args = rest.join(' ');
  const matched = bot.commands.find((c) => c.trigger === cmd);
  const output = matched
    ? matched.responseTemplate
        .replace(/\{user\}/g, `@${actor.username}`)
        .replace(/\{server\}/g, group.name)
        .replace(/\{args\}/g, args)
    : `Unknown command "${cmd}". Available: ${bot.commands.map((c) => `!${c.trigger}`).join(', ')}`;
  bot.invocationsCount = (bot.invocationsCount || 0) + 1;
  await ctx.adapter.saveDb(db);
  return jsonResponse({ ok: true, botName: bot.name, command: cmd, output, invocationsCount: bot.invocationsCount });
});

// Community Giveaways
register('GET', '/api/groups/:id/giveaways', (ctx) => {
  const group = ctx.db.groups.find((g) => g.id === ctx.params.id);
  if (!group) return jsonResponse({ error: 'Community not found.' }, 404);
  return jsonResponse({ giveaways: group.giveaways || [] });
});

register('POST', '/api/groups/:id/giveaways', async (ctx) => {
  const err = requireAuthCheck(ctx);
  if (err) return err;
  const db = ctx.db;
  const actor = ctx.currentUser!;
  const group = db.groups.find((g) => g.id === ctx.params.id);
  if (!group) return jsonResponse({ error: 'Community not found.' }, 404);
  const mem = db.groupMemberships.find((m) => m.groupId === group.id && m.userId === actor.id);
  if (!mem || !['Owner', 'Admin', 'Moderator'].includes(mem.role)) {
    return jsonResponse({ error: 'Only Owners, Admins, or Moderators can create giveaways.' }, 403);
  }
  const body = await ctx.bodyJson();
  const title = String(body['title'] || '').trim().slice(0, 80);
  const prize = String(body['prize'] || '').trim().slice(0, 80);
  const durationHours = Math.max(1, Math.min(720, Math.floor(Number(body['durationHours']) || 24)));
  const winnerCount = Math.max(1, Math.min(10, Math.floor(Number(body['winnerCount']) || 1)));
  if (!title || !prize) return jsonResponse({ error: 'Giveaway title and prize are required.' }, 400);

  const giveaway: CommunityGiveawayRecord = {
    id: `gw_${crypto.randomBytes(5).toString('hex')}`,
    groupId: group.id,
    title,
    prize,
    winnerCount,
    endsAt: new Date(Date.now() + durationHours * 3600_000).toISOString(),
    status: 'active',
    entrantIds: [],
    winnerIds: [],
    winnerUsernames: [],
    createdByUserId: actor.id,
    createdAt: new Date().toISOString(),
  };
  if (!Array.isArray(group.giveaways)) group.giveaways = [];
  group.giveaways.unshift(giveaway);
  await ctx.adapter.saveDb(db);
  return jsonResponse({ ok: true, giveaway }, 201);
});

register('POST', '/api/groups/:id/giveaways/:gid/enter', async (ctx) => {
  const err = requireAuthCheck(ctx);
  if (err) return err;
  const db = ctx.db;
  const actor = ctx.currentUser!;
  const group = db.groups.find((g) => g.id === ctx.params.id);
  if (!group) return jsonResponse({ error: 'Community not found.' }, 404);
  const gw = (group.giveaways || []).find((g) => g.id === ctx.params.gid);
  if (!gw || gw.status !== 'active') return jsonResponse({ error: 'Giveaway is no longer active.' }, 400);
  if (!gw.entrantIds.includes(actor.id)) {
    gw.entrantIds.push(actor.id);
    await ctx.adapter.saveDb(db);
  }
  return jsonResponse({ ok: true, giveaway: gw });
});

register('POST', '/api/groups/:id/giveaways/:gid/draw', async (ctx) => {
  const err = requireAuthCheck(ctx);
  if (err) return err;
  const db = ctx.db;
  const actor = ctx.currentUser!;
  const group = db.groups.find((g) => g.id === ctx.params.id);
  if (!group) return jsonResponse({ error: 'Community not found.' }, 404);
  const mem = db.groupMemberships.find((m) => m.groupId === group.id && m.userId === actor.id);
  if (!mem || !['Owner', 'Admin', 'Moderator'].includes(mem.role)) {
    return jsonResponse({ error: 'Forbidden.' }, 403);
  }
  const gw = (group.giveaways || []).find((g) => g.id === ctx.params.gid);
  if (!gw || gw.status !== 'active') return jsonResponse({ error: 'Giveaway already ended.' }, 400);
  if (gw.entrantIds.length === 0) return jsonResponse({ error: 'No participants yet.' }, 400);
  const pool = [...gw.entrantIds];
  const picks = Math.min(pool.length, Math.max(1, gw.winnerCount || 1));
  const winnerIds: string[] = [];
  const winnerUsernames: string[] = [];
  for (let i = 0; i < picks; i++) {
    const idx = crypto.randomInt(0, pool.length);
    const [winnerId] = pool.splice(idx, 1);
    const winner = db.users.find((u) => u.id === winnerId);
    winnerIds.push(winnerId);
    winnerUsernames.push(winner?.username || 'member');
    if (winner) {
      pushActivityEntry(db, {
        userId: winner.id,
        kind: 'challenge_reward',
        title: `You won "${gw.title}" in ${group.name}!`,
        detail: `Prize: ${gw.prize}`,
        targetId: group.id,
      });
    }
  }
  gw.winnerIds = winnerIds;
  gw.winnerUsernames = winnerUsernames;
  gw.status = 'ended';
  await ctx.adapter.saveDb(db);
  return jsonResponse({ ok: true, giveaway: gw });
});

// ============================================================================
// HOPPIC AI STUDIO & SUPPORT AI (SERVER-SIDE @google/genai INTERACTIONS PROXY)
// ============================================================================
type HopPicAiMode = 'general' | 'creator' | 'community' | 'pulse' | 'support';
type HopPicAiThinking = 'minimal' | 'medium' | 'high';

const AI_MODE_INSTRUCTIONS: Record<HopPicAiMode, string> = {
  general:
    'You are HopPic AI, a sharp, helpful, creative assistant built right into HopPic. You help users brainstorm, write, learn, code, solve problems, and get the most out of HopPic. Format answers cleanly using short paragraphs, bullet points, or code blocks when useful. Be accurate, practical, and friendly.',
  creator:
    'You are HopPic AI in Creator Coach mode. Help creators plan viral short-form videos, write punchy 2-second hooks, scripts, captions, hashtags, thumbnail concepts, posting schedules, and HopChallenges entries tailored for vertical feeds. Be specific, concrete, and punchy.',
  community:
    'You are HopPic AI in Community Architect mode. Help server owners and moderators design Discord-style HopPic Communities: channel structures, role hierarchies, rules, event ideas, giveaway formats, bot command ideas, moderation escalation steps, and Studio Voice hangouts.',
  pulse:
    'You are HopPic AI in Pulse Writer mode. Help users draft crisp, engaging, authentic posts, threads, polls, and replies for HopPic Pulse (the microblog feed). Keep options short, punchy, and ready to copy-paste without cringey clichés.',
  support:
    'You are HopPic Support AI, a concise, accurate help specialist inside HopPic. Help users with real HopPic features: vertical video feed, Pulse microblog, HopPic LIVE (requires 100 followers or 5 uploaded videos, auto-deletes ended streams), dedicated Communities (channels, roles, ownership transfer, giveaways, Studio Voice mic enhancer, member/age perks up to Level 4 Flagship with vanity links & discovery), HopStore & HopCoins (125 HC per 250 unique videos watched, referral invites earn +200 HC for inviter & +75 HC for friend), buyable full-app themes, Profile Themes, Settings, safety/reporting, Android/Desktop apps, and Legal policies.',
};

async function handleHopPicAiRequest(ctx: Parameters<RouteHandler>[0]): Promise<Response> {
  const err = requireAuthCheck(ctx);
  if (err) return err;
  const body = await ctx.bodyJson();
  const prompt = String(body['prompt'] || '').trim().slice(0, 3000);
  if (!prompt) return jsonResponse({ error: 'Please enter a message.' }, 400);

  const rawMode = String(body['mode'] || 'general').toLowerCase();
  const mode: HopPicAiMode =
    rawMode === 'creator' ||
    rawMode === 'community' ||
    rawMode === 'pulse' ||
    rawMode === 'support'
      ? rawMode
      : 'general';

  const rawThinking = String(body['thinkingLevel'] || 'medium').toLowerCase();
  const thinkingLevel: HopPicAiThinking =
    rawThinking === 'minimal' || rawThinking === 'high' ? rawThinking : 'medium';

  const rawHistory = Array.isArray(body['history']) ? body['history'] : [];
  const history = rawHistory
    .slice(-14)
    .map((item: unknown) => {
      if (!item || typeof item !== 'object') return null;
      const rec = item as Record<string, unknown>;
      const role: 'user_input' | 'model_output' =
        rec['role'] === 'assistant' ? 'model_output' : 'user_input';
      const text = String(rec['text'] || '').trim().slice(0, 2000);
      if (!text) return null;
      return { role, text };
    })
    .filter((entry): entry is { role: 'user_input' | 'model_output'; text: string } => entry !== null);

  const puterCfg = ctx.db.devConfig;
  const puterToken = (puterCfg?.puterAiToken || '').trim();
  const shouldUsePuter = Boolean(puterCfg?.puterAiEnabled && puterToken);
  const apiKey = getEnvVar('GEMINI_API_KEY', ctx.adapter.env);

  if (!apiKey && shouldUsePuter) {
    const puterRes = await callPuterAiCompletion({
      token: puterToken,
      model: puterCfg?.puterAiModel || 'gpt-4o-mini',
      prompt,
      systemInstruction: AI_MODE_INSTRUCTIONS[mode],
    });
    if (puterRes.ok && puterRes.reply) {
      return jsonResponse({
        reply: puterRes.reply,
        provider: 'puter',
        mode,
        thinkingLevel,
        model: puterCfg?.puterAiModel || 'gpt-4o-mini',
      });
    }
    return jsonResponse(
      { error: puterRes.error || 'Puter AI could not respond right now.', provider: 'error' },
      puterRes.status || 502,
    );
  }

  if (!apiKey) {
    return jsonResponse(
      {
        error:
          'HopPic AI is not connected yet. Configure GEMINI_API_KEY on the server or paste a Puter AI token inside Dev Station.',
        provider: 'unconfigured',
      },
      503,
    );
  }

  try {
    const { GoogleGenAI } = await import('@google/genai');
    const ai = new GoogleGenAI({
      apiKey,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });

    const inputSteps = [
      ...history.map((turn: { role: 'user_input' | 'model_output'; text: string }) => ({
        type: turn.role,
        content: [{ type: 'text' as const, text: turn.text }],
      })),
      {
        type: 'user_input' as const,
        content: [{ type: 'text' as const, text: prompt }],
      },
    ];

    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      store: false,
      system_instruction: AI_MODE_INSTRUCTIONS[mode],
      input: history.length > 0 ? (inputSteps as unknown as string) : prompt,
      generation_config: {
        thinking_level: thinkingLevel,
      },
    });

    const reply =
      String((interaction as { output_text?: string }).output_text || '').trim() ||
      (interaction as { outputs?: Array<{ text?: string }> }).outputs
        ?.map((o) => o?.text || '')
        .join('\n')
        .trim() ||
      '';

    if (!reply) {
      return jsonResponse(
        { error: 'The AI returned an empty response. Try rephrasing your prompt.', provider: 'error' },
        502,
      );
    }

    return jsonResponse({
      reply,
      provider: 'live',
      mode,
      thinkingLevel,
      model: 'gemini-helium',
    });
  } catch (e: unknown) {
    console.warn('[HopPic AI] Upstream error:', e);
    const errObj = e as { status?: number; message?: string };
    const status = typeof errObj?.status === 'number' && errObj.status >= 400 && errObj.status < 600
      ? errObj.status
      : 502;
    const message =
      status === 429
        ? 'HopPic AI is temporarily busy (rate limit reached). Wait a few seconds and try again.'
        : status === 401 || status === 403
        ? 'The server AI key was rejected or lacks permission. Please verify GEMINI_API_KEY.'
        : errObj?.message
        ? `AI request failed: ${String(errObj.message).slice(0, 220)}`
        : 'Could not reach the AI service right now. Please try again.';
    return jsonResponse({ error: message, provider: 'error' }, status);
  }
}

register('POST', '/api/ai/chat', handleHopPicAiRequest);
register('POST', '/api/support-ai', async (ctx) => {
  return handleHopPicAiRequest(ctx);
});



// ============================================================================
// MAIN DISPATCH ENTRYPOINT (WORKERS & NODE)
// ============================================================================
export async function handleWebApiRequest(
  request: Request,
  adapter: WebApiPlatformAdapter,
): Promise<Response> {
  const url = new URL(request.url);
  const method = request.method.toUpperCase();
  const forwardedProto = request.headers.get('x-forwarded-proto');
  const isHttps = isHttpsRuntime(forwardedProto, url.protocol === 'https:', url.origin, adapter.env);

  if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(method)) {
    const originHeader = request.headers.get('origin');
    if (originHeader && !isAllowedRequestOrigin(originHeader, url.origin, adapter.env)) {
      return jsonResponse({ error: 'Forbidden cross-origin request.' }, 403);
    }
  }

  const matched = matchRoute(method, url.pathname);
  if (!matched) {
    return jsonResponse({ error: 'API endpoint not found.' }, 404);
  }

  let db: StoredDatabase;
  try {
    db = await adapter.loadDb();
  } catch (err) {
    console.error('[HopPic] Datastore load failure:', err);
    return jsonResponse({ error: 'HopPic service datastore is temporarily unavailable.' }, 503);
  }

  const cookies = parseCookieHeader(request.headers.get('cookie'));
  const bearerToken = extractBearerToken(request.headers.get('authorization'));
  const streamQueryToken =
    url.pathname === '/api/realtime/stream' ? url.searchParams.get('token') : null;
  const sessionId =
    verifySignedSessionCookie(cookies[SESSION_COOKIE_NAME], adapter.env) ||
    verifySignedSessionCookie(bearerToken, adapter.env) ||
    verifySignedSessionCookie(streamQueryToken || undefined, adapter.env);
  let currentUser: StoredUser | undefined;
  let currentSessionId: string | undefined;

  if (sessionId) {
    const session = db.sessions.find((s) => s.id === sessionId);
    if (session) {
      const user = db.users.find((u) => u.id === session.userId);
      if (user) {
        const nowIso = new Date().toISOString();
        session.lastSeenAt = nowIso;
        user.lastSeenAt = nowIso;
        currentUser = user;
        currentSessionId = session.id;
      }
    }
  }

  let rawBodyTextCache: string | null = null;
  let parsedBodyCache: Record<string, unknown> | null = null;
  const readRawBodyText = async (): Promise<string> => {
    if (rawBodyTextCache !== null) return rawBodyTextCache;
    try {
      rawBodyTextCache = await request.text();
    } catch {
      rawBodyTextCache = '';
    }
    return rawBodyTextCache;
  };
  const ctx: ReqCtx = {
    request,
    url,
    params: matched.params,
    adapter,
    db,
    currentUser,
    currentSessionId,
    setCookies: [],
    clientIp:
      request.headers.get('cf-connecting-ip') ||
      request.headers.get('x-forwarded-for')?.split(',')[0].trim() ||
      'local',
    userAgent: request.headers.get('user-agent') || 'Unknown device',
    isHttps,
    requestOrigin: url.origin,
    rawBodyText: readRawBodyText,
    bodyJson: async () => {
      if (parsedBodyCache !== null) return parsedBodyCache;
      try {
        const text = await readRawBodyText();
        if (!text) {
          parsedBodyCache = {};
          return parsedBodyCache;
        }
        const parsed = JSON.parse(text);
        parsedBodyCache = parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : {};
      } catch {
        parsedBodyCache = {};
      }
      return parsedBodyCache;
    },
  };

  try {
    return await matched.route.handler(ctx);
  } catch (err) {
    console.error('[HopPic API] Unhandled route error:', url.pathname, err);
    return jsonResponse({ error: 'An internal server error occurred.' }, 500, ctx.setCookies);
  }
}
