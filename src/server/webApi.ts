/**
 * @file src/server/webApi.ts
 * @description Unified, runtime-agnostic Web Standard API & OAuth router for HopPic.
 * Executes identically inside Cloudflare Workers (`src/worker.ts`) and Node.js (`server.ts`).
 */

import crypto from 'node:crypto';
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
  findDuplicateAssetsForOwner,
  isAssetStillReferenced,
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
import type {
  AgeCategory,
  AgeVerificationSubmission,
  AppDistributionInfo,
  AppInstallerEntry,
  BadgeCategory,
  CleanupJobRecord,
  DeletionJobRecord,
  ExternalScrapeStatus,
  MediaAssetRecord,
  PlatformBadgeRecord,
  PlatformRole,
  ReportCategory,
  ReportStatus,
  RightsBasis,
  SoundSummary,
  StaffDashboardStats,
  StorageProviderId,
  TeamApplicationRecord,
  TeamId,
  UserActivityItem,
  UserActivityKind,
  UserStatusStory,
  VideoRecord,
} from '../shared/types';
import { EXTERNAL_SOURCE_ACCOUNT } from '../shared/feedScrollRules';
import {
  checkRateLimit,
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
import { isEmailProviderConfigured, sendTransactionalCodeEmail } from './email';
import { inspectExternalVideoSource } from './externalMedia';
import {
  consumeOAuthState,
  createSignedOAuthStateCookie,
  getRedirectUri,
  isAllowedRequestOrigin,
  isHttpsRuntime,
  OAUTH_STATE_COOKIE_NAME,
  renderOAuthCallbackHtml,
} from './oauthHelpers';
import { destroyCloudinaryAsset, isCloudinaryConfigured, toOptimizedCloudinaryUrl, uploadToCloudinary } from './cloudinary';
import { deleteFromSupabaseStorage, isSupabaseConfigured, uploadToSupabaseStorage } from './supabaseClient';
import { getEnvVar, type RuntimeEnv } from './runtimeEnv';
import {
  addAuditLog,
  getFounderConfiguredEmail,
  toPrivateAccount,
  toPublicUser,
  type StoredDatabase,
  type StoredUser,
} from './storeCore';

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
  return db.videos.filter((v) => {
    if (v.processingStatus !== 'ready') return false;
    if (v.isArchived) return false;
    const creator = db.users.find((u) => u.id === v.creatorId);
    if (isUserHiddenPublicly(creator)) return false;
    if (blockedAndMuted.has(v.creatorId)) return false;
    if (v.visibility === 'draft' || v.visibility === 'unlisted') {
      return viewer?.id === v.creatorId;
    }
    if (v.visibility === 'creator_beta') {
      return Boolean(viewer);
    }
    return true;
  });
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
  if (isCloudinaryConfigured(ctx.adapter.env)) {
    const cloudRes = await uploadToCloudinary(
      { bytes, mimeType, fileName, folder, resourceType },
      ctx.adapter.env,
    );
    if (!cloudRes.ok) {
      return { ok: false, status: 502, error: `Cloudinary upload error: ${cloudRes.error}` };
    }
    const finalUrl = preserveAnimation
      ? cloudRes.secureUrl
      : toOptimizedCloudinaryUrl(cloudRes.secureUrl, resourceType);
    return { ok: true, url: finalUrl, provider: 'cloudinary' };
  }
  if (isSupabaseConfigured(ctx.adapter.env)) {
    const supaRes = await uploadToSupabaseStorage(
      { bucket: 'hoppic-media', objectPath: supabaseObjectPath, bytes, contentType: mimeType },
      ctx.adapter.env,
    );
    if (!supaRes.ok) {
      return { ok: false, status: 502, error: `Supabase storage upload error: ${supaRes.error}` };
    }
    return { ok: true, url: supaRes.publicUrl, provider: 'supabase' };
  }
  if (ctx.adapter.saveLocalUpload) {
    const url = await ctx.adapter.saveLocalUpload(fileName, bytes);
    return { ok: true, url, provider: 'local_beta' };
  }
  if (bytes.byteLength <= 2_500_000) {
    const base64 = Buffer.from(bytes).toString('base64');
    return { ok: true, url: `data:${mimeType};base64,${base64}`, provider: 'local_beta' };
  }
  return {
    ok: false,
    status: 503,
    error: 'Media storage is not configured for large files. Configure Cloudinary or Supabase Storage secrets.',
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

function buildSessionSetCookie(sessionId: string, ctx: ReqCtx): string {
  return serializeCookie(SESSION_COOKIE_NAME, signSessionId(sessionId, ctx.adapter.env), {
    httpOnly: true,
    secure: ctx.isHttps,
    sameSite: ctx.isHttps ? 'none' : 'lax',
    path: '/',
    maxAgeSeconds: 7 * 24 * 60 * 60,
  });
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
  return {
    ...video,
    creatorDisplayName: creator?.displayName || video.creatorDisplayName || video.creatorUsername,
    creatorUsername: creator?.username || video.creatorUsername,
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

  const clearStateCookie = serializeCookie(OAUTH_STATE_COOKIE_NAME, '', {
    httpOnly: true,
    secure: ctx.isHttps,
    sameSite: ctx.isHttps ? 'none' : 'lax',
    path: '/auth/callback',
    maxAgeSeconds: 0,
  });
  ctx.setCookies.push(clearStateCookie);

  if (errorParam || !code) {
    return htmlResponse(
      renderOAuthCallbackHtml(false, errorParam || 'Authorization code missing.'),
      400,
      ctx.setCookies,
    );
  }

  const stateCheck = consumeOAuthState(state, stateNonce, ctx.adapter.env);
  if (!stateCheck.ok) {
    return htmlResponse(
      renderOAuthCallbackHtml(false, 'Invalid or expired OAuth state. Please try again.'),
      400,
      ctx.setCookies,
    );
  }

  const clientId = getEnvVar('GOOGLE_CLIENT_ID', ctx.adapter.env).trim();
  const clientSecret = getEnvVar('GOOGLE_CLIENT_SECRET', ctx.adapter.env).trim();
  if (!clientId || !clientSecret) {
    return htmlResponse(
      renderOAuthCallbackHtml(false, 'Google OAuth credentials are not configured on the server.'),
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
        createdAt: new Date().toISOString(),
      };
      db.users.push(user);
      addAuditLog(db, user.id, user.username, 'GOOGLE_ACCOUNT_CREATED', 'user', user.id, 'Signed up via Google OAuth 2.0.');
    } else {
      user.isVerifiedEmail = true;
      user.deactivatedAt = null;
      if (!user.googleSub && profile.sub) user.googleSub = profile.sub;
      if (!user.avatarUrl && typeof profile.picture === 'string') user.avatarUrl = profile.picture;
    }

    if (user.accountState === 'suspended') {
      return htmlResponse(renderOAuthCallbackHtml(false, 'This account is suspended.'), 403, ctx.setCookies);
    }

    maybeBootstrapFounder(db, user, ctx.adapter.env);

    const sid = `sid_${crypto.randomBytes(16).toString('hex')}`;
    const now = new Date().toISOString();
    db.sessions.push({
      id: sid,
      userId: user.id,
      userAgent: `${ctx.userAgent.slice(0, 80)} (Google Sign-In)`,
      createdAt: now,
      lastSeenAt: now,
    });
    await ctx.adapter.saveDb(db);
    ctx.setCookies.push(buildSessionSetCookie(sid, ctx));
    return htmlResponse(renderOAuthCallbackHtml(true), 200, ctx.setCookies);
  } catch (err) {
    console.error('Google OAuth callback error:', err);
    return htmlResponse(
      renderOAuthCallbackHtml(false, err instanceof Error ? err.message : 'Google Sign-In failed.'),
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
  return jsonResponse({
    status: 'ok',
    runtime: ctx.adapter.runtime,
    environment: getEnvVar('HOPPIC_ENVIRONMENT', env) || 'development',
    founderBootstrapped: ctx.db.founderBootstrapped,
    googleOAuthEnabled: Boolean(
      getEnvVar('GOOGLE_CLIENT_ID', env) && getEnvVar('GOOGLE_CLIENT_SECRET', env),
    ),
    emailConfigured: isEmailProviderConfigured(env),
    supabaseConfigured: isSupabaseConfigured(env),
    cloudinaryConfigured: isCloudinaryConfigured(env),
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
  const webUrl = getEnvVar('APP_URL', env) || ctx.requestOrigin;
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

  const payload: AppDistributionInfo = { version, releaseDate, officialSource, apps };
  return jsonResponse(payload);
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
  const maxNew = Number.isFinite(limitRaw) && limitRaw > 0 ? Math.min(250, Math.round(limitRaw)) : 100;
  const status = await ctx.adapter.runScrapeBatch(ctx.db, maxNew);
  await ctx.adapter.saveDb(ctx.db);
  return jsonResponse({ scrapeStatus: status });
});

// ============================================================================
// GOOGLE OAUTH URL & AUTHENTICATION
// ============================================================================
register('GET', '/api/auth/google/url', (ctx) => {
  const clientId = getEnvVar('GOOGLE_CLIENT_ID', ctx.adapter.env).trim();
  const clientSecret = getEnvVar('GOOGLE_CLIENT_SECRET', ctx.adapter.env).trim();
  if (!clientId || !clientSecret) {
    return jsonResponse({
      configured: false,
      error: 'Google Sign-In is temporarily unavailable right now.',
    }, 400);
  }

  const { state, cookieToken, codeChallenge } = createSignedOAuthStateCookie(ctx.adapter.env);
  ctx.setCookies.push(
    serializeCookie(OAUTH_STATE_COOKIE_NAME, cookieToken, {
      httpOnly: true,
      secure: ctx.isHttps,
      sameSite: ctx.isHttps ? 'none' : 'lax',
      path: '/auth/callback',
      maxAgeSeconds: 10 * 60,
    }),
  );

  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: getRedirectUri('/auth/callback', ctx.requestOrigin, ctx.adapter.env),
    response_type: 'code',
    scope: 'openid email profile',
    state,
    code_challenge: codeChallenge,
    code_challenge_method: 'S256',
    prompt: 'select_account',
  });

  return jsonResponse(
    { url: `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}` },
    200,
    ctx.setCookies,
  );
});

register('GET', '/api/auth/me', (ctx) => {
  const env = ctx.adapter.env;
  const googleOAuthEnabled = Boolean(
    getEnvVar('GOOGLE_CLIENT_ID', env) && getEnvVar('GOOGLE_CLIENT_SECRET', env),
  );
  const publicConfig = {
    ...ctx.db.config,
    deploymentHistory: [],
  };
  return jsonResponse({
    user: ctx.currentUser ? toPrivateAccount(ctx.db, ctx.currentUser) : null,
    founderBootstrapped: ctx.db.founderBootstrapped,
    googleOAuthEnabled,
    emailConfigured: isEmailProviderConfigured(env),
    config: publicConfig,
  });
});

register('POST', '/api/auth/heartbeat', async (ctx) => {
  const err = requireAuthCheck(ctx);
  if (err) return err;
  await ctx.adapter.saveDb(ctx.db);
  return jsonResponse({ ok: true, lastSeenAt: new Date().toISOString() });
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
  // New accounts start in Teen Safety tier until human-verified 18+ via Selfie + ID
  const ageCategory: AgeCategory = 'teen';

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
  if (db.users.some((u) => u.email.toLowerCase() === email)) {
    return jsonResponse({ error: 'An account with that email already exists.' }, 409);
  }
  if (db.users.some((u) => u.username.toLowerCase() === username)) {
    return jsonResponse({ error: 'That username is already taken.' }, 409);
  }

  const rawCode = String(crypto.randomInt(100000, 999999));
  const expiresAt = new Date(Date.now() + OTP_TTL_MS).toISOString();

  const newUser: StoredUser = {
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
    createdAt: new Date().toISOString(),
  };

  db.users.push(newUser);
  addAuditLog(db, newUser.id, newUser.username, 'ACCOUNT_REGISTERED', 'user', newUser.id, 'New account awaiting email verification.');
  await ctx.adapter.saveDb(db);

  const delivery = await sendTransactionalCodeEmail(
    {
      to: newUser.email,
      subject: 'Verify your HopPic account',
      heading: `Hi @${newUser.username}, welcome to HopPic.`,
      code: rawCode,
      expiresMinutes: 15,
      purposeLine: 'Enter this single-use verification code to activate your account.',
    },
    ctx.adapter.env,
  );

  return jsonResponse(
    {
      message: delivery.delivered
        ? `Account created. Verification email sent to ${newUser.email}.`
        : `Account created, but verification email could not be sent yet: ${delivery.error}`,
      email: newUser.email,
      delivered: delivery.delivered,
      emailConfigured: delivery.configured,
    },
    201,
  );
});

register('POST', '/api/auth/resend-verification', async (ctx) => {
  const db = ctx.db;
  const body = await ctx.bodyJson();
  const email = String(body['email'] || '').trim().toLowerCase();
  if (!checkRateLimit(`resend:${ctx.clientIp}:${email}`, 5, 15 * 60_000)) {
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
    return jsonResponse({ error: delivery.error || 'Email delivery failed.' }, 503);
  }
  return jsonResponse({ message: `A fresh verification code was sent to ${user.email}.` });
});

register('POST', '/api/auth/verify-email', async (ctx) => {
  const db = ctx.db;
  if (!checkRateLimit(`verify:${ctx.clientIp}`, 15, 15 * 60_000)) {
    return jsonResponse({ error: 'Too many verification attempts. Wait 15 minutes.' }, 429);
  }

  const body = await ctx.bodyJson();
  const email = String(body['email'] || '').trim().toLowerCase();
  const code = String(body['code'] || '').trim();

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

  return jsonResponse(
    {
      message: becameFounder
        ? 'Email verified! Server-side Founder role assigned. Please enable 2FA in Profile Security.'
        : 'Email verified and signed in.',
      becameFounder,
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
    if (!delivery.delivered && !delivery.configured) {
      return jsonResponse({ error: delivery.error }, 503);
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
  const code = String(body['code'] || '').trim();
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
  const totpCode = String(body['totpCode'] || '').trim();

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

  return jsonResponse({ user: toPrivateAccount(db, user) }, 200, ctx.setCookies);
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

  if (typeof body['displayName'] === 'string' && body['displayName'].trim().length >= 1 && body['displayName'].trim().length <= 50) {
    user.displayName = body['displayName'].trim();
  }
  if (typeof body['bio'] === 'string' && body['bio'].length <= 300) {
    user.bio = body['bio'].trim();
  }
  if (typeof body['bannerText'] === 'string' && body['bannerText'].length <= 60) {
    user.bannerText = body['bannerText'].trim();
  }
  if (['charcoal', 'white', 'forest'].includes(String(body['profileTheme']))) {
    user.profileTheme = body['profileTheme'] as StoredUser['profileTheme'];
  }
  if (['system', 'dm_sans'].includes(String(body['profileFont']))) {
    user.profileFont = body['profileFont'] as StoredUser['profileFont'];
  }
  if (['small', 'default', 'large', 'xlarge'].includes(String(body['profileTextSize']))) {
    user.profileTextSize = body['profileTextSize'] as StoredUser['profileTextSize'];
  }
  if (typeof body['dataSaverMode'] === 'boolean') user.dataSaverMode = body['dataSaverMode'];
  if (typeof body['reducedMotion'] === 'boolean') user.reducedMotion = body['reducedMotion'];
  if (typeof body['showInboxActivitySummary'] === 'boolean') user.showInboxActivitySummary = body['showInboxActivitySummary'];
  if (typeof body['readReceiptsEnabled'] === 'boolean') user.readReceiptsEnabled = body['readReceiptsEnabled'];
  if (typeof body['typingIndicatorsEnabled'] === 'boolean') user.typingIndicatorsEnabled = body['typingIndicatorsEnabled'];
  if (typeof body['autoArchiveEnabled'] === 'boolean') user.autoArchiveEnabled = body['autoArchiveEnabled'];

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
  addAuditLog(db, user.id, user.username, 'PROFILE_ASSET_UPLOADED', 'user', user.id, `Updated ${slot}${animated ? ' (Animated)' : ''}.`);
  await ctx.adapter.saveDb(db);
  return jsonResponse({ url: stored.url, slot, animated, user: toPrivateAccount(db, user) }, 201);
});

register('POST', '/api/profile/clear-recommendations', async (ctx) => {
  const err = requireAuthCheck(ctx);
  if (err) return err;
  ctx.currentUser!.recommendationHistoryCount = 0;
  ctx.currentUser!.notInterestedVideoIds = [];
  ctx.currentUser!.notInterestedTags = [];
  await ctx.adapter.saveDb(ctx.db);
  return jsonResponse({ user: toPrivateAccount(ctx.db, ctx.currentUser!) });
});

register('POST', '/api/users/:id/follow', async (ctx) => {
  const err = requireAuthCheck(ctx);
  if (err) return err;
  const targetId = ctx.params.id;
  if (targetId === ctx.currentUser!.id) {
    return jsonResponse({ error: 'Cannot follow your own account.' }, 400);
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
  }
  await ctx.adapter.saveDb(ctx.db);
  return jsonResponse({ following });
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
  const search = (ctx.url.searchParams.get('q') || '').trim().toLowerCase();
  const limitRaw = Number(ctx.url.searchParams.get('limit'));
  const offsetRaw = Number(ctx.url.searchParams.get('offset'));
  const limit = Number.isFinite(limitRaw) && limitRaw > 0 ? Math.min(100, Math.round(limitRaw)) : 40;
  const offset = Number.isFinite(offsetRaw) && offsetRaw >= 0 ? Math.round(offsetRaw) : 0;
  const viewer = ctx.currentUser;

  if (ctx.adapter.runtime === 'node' && db.videos.length < 30 && db.scrapeState.status !== 'completed') {
    await ctx.adapter.runScrapeBatch(db, 40).catch(() => {});
  }

  const eligiblePool = getEligibleFeedVideos(db, viewer);
  let items = [...eligiblePool];

  const soundCounts = new Map<string, number>();
  for (const v of eligiblePool) {
    const slug = slugifySoundTitle(v.soundTitle || 'Original Audio');
    soundCounts.set(slug, (soundCounts.get(slug) || 0) + 1);
  }

  if (tab === 'following') {
    if (!viewer) {
      items = [];
    } else {
      const followingIds = new Set(db.follows.filter((f) => f.followerId === viewer.id).map((f) => f.followingId));
      items = items.filter((v) => followingIds.has(v.creatorId) || v.creatorId === viewer.id);
    }
  } else if (tab === 'trending') {
    items = [...items].sort((a, b) => {
      const sa = computeViralScore(a, soundCounts.get(slugifySoundTitle(a.soundTitle)) || 1);
      const sb = computeViralScore(b, soundCounts.get(slugifySoundTitle(b.soundTitle)) || 1);
      return sb - sa;
    });
  }

  if (search) {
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

  const excludeIdsParam = (ctx.url.searchParams.get('excludeIds') || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
    .slice(0, 100);
  const deprioritizeTagsParam = (ctx.url.searchParams.get('deprioritizeTags') || '')
    .split(',')
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean)
    .slice(0, 50);

  items = filterAndRankFeedVideos(items, {
    notInterestedVideoIds: [...(viewer?.notInterestedVideoIds || []), ...excludeIdsParam],
    notInterestedTags: [...(viewer?.notInterestedTags || []), ...deprioritizeTagsParam],
  });

  if (tab === 'for_you' && !search) {
    const viewerKey = viewer ? viewer.id : `guest:${sha256Hex(ctx.clientIp).slice(0, 12)}`;
    items = injectOneTimeViralVideos(items, eligiblePool, viewerKey);
  }

  const totalCount = items.length;
  const pageSlice = items.slice(offset, offset + limit);

  return jsonResponse({
    videos: pageSlice.map((v) => enrichVideo(db, v, viewer)),
    totalCount,
    offset,
    limit,
    hasMore: offset + pageSlice.length < totalCount,
    creatorBetaOnlyMode: db.config.creatorBetaOnlyMode,
    publicViewerFeedEnabled: db.config.publicViewerFeedEnabled,
  });
});

register('GET', '/api/discover', (ctx) => {
  const db = ctx.db;
  const query = (ctx.url.searchParams.get('q') || '').trim();
  const qLower = query.toLowerCase();
  const viewer = ctx.currentUser;
  const eligible = getEligibleFeedVideos(db, viewer);

  const soundSummaries = buildSoundSummaries(db, eligible);
  const soundCountMap = new Map(soundSummaries.map((s) => [s.slug, s.usesCount]));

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

  const matchedVideos = qLower
    ? eligible
        .filter(
          (v) =>
            v.title.toLowerCase().includes(qLower) ||
            v.caption.toLowerCase().includes(qLower) ||
            v.soundTitle.toLowerCase().includes(qLower) ||
            v.creatorUsername.toLowerCase().includes(qLower) ||
            v.creatorDisplayName.toLowerCase().includes(qLower) ||
            v.hashtags.some((h) => h.toLowerCase().includes(qLower)),
        )
        .slice(0, 36)
        .map((v) => enrichVideo(db, v, viewer))
    : trendingVideos;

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

  return jsonResponse({
    query,
    trendingVideos: trendingVideos.slice(0, 12),
    trendingSounds: soundSummaries.slice(0, 10),
    trendingCreators: publicCreators.slice(0, 10),
    trendingHashtags: allHashtags.slice(0, 12),
    videos: matchedVideos,
    sounds: matchedSounds,
    creators: matchedCreators,
    hashtags: matchedHashtags,
  });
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

  const maxFileSize = 50 * 1024 * 1024;
  if (fileEntry.size > maxFileSize) {
    return jsonResponse({ error: 'Video file exceeds the 50 MB upload limit.' }, 413);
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

  if (isCloudinaryConfigured(ctx.adapter.env)) {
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
    if (!cloudRes.ok) {
      return jsonResponse({ error: `Cloudinary upload error: ${cloudRes.error}` }, 502);
    }
    videoUrl = toOptimizedCloudinaryUrl(cloudRes.secureUrl, 'video');
    provider = 'cloudinary';
  } else if (isSupabaseConfigured(ctx.adapter.env)) {
    const supaRes = await uploadToSupabaseStorage(
      {
        bucket: 'hoppic-media',
        objectPath: `videos/${user.id}/${filename}`,
        bytes: rawBytes,
        contentType: mimeType,
      },
      ctx.adapter.env,
    );
    if (!supaRes.ok) {
      return jsonResponse({ error: `Supabase storage upload error: ${supaRes.error}` }, 502);
    }
    videoUrl = supaRes.publicUrl;
    provider = 'supabase';
  } else if (ctx.adapter.saveLocalUpload) {
    videoUrl = await ctx.adapter.saveLocalUpload(filename, rawBytes);
    provider = 'local_beta';
  } else {
    return jsonResponse(
      { error: 'Video upload storage is not configured. Configure Cloudinary or Supabase Storage secrets.' },
      503,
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

  const newVideo: VideoRecord = {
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
    posterUrl: '',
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
  recordUserActivity(db, user.id, 'video_upload', `Published "${newVideo.title}"`, `Sound: ${newVideo.soundTitle}`, newVideo.id);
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
      duplicateHashDetected: duplicates.length > 0,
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

  db.videos.unshift(newVideo);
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
  if (ctx.currentUser) {
    const user = ctx.currentUser;
    if (!Array.isArray(user.notInterestedVideoIds)) user.notInterestedVideoIds = [];
    if (!Array.isArray(user.notInterestedTags)) user.notInterestedTags = [];
    if (!user.notInterestedVideoIds.includes(video.id)) {
      user.notInterestedVideoIds.unshift(video.id);
      if (user.notInterestedVideoIds.length > 200) user.notInterestedVideoIds.length = 200;
    }
    for (const tag of video.hashtags) {
      const clean = tag.trim().toLowerCase();
      if (clean && !user.notInterestedTags.includes(clean)) user.notInterestedTags.unshift(clean);
    }
    if (user.notInterestedTags.length > 60) user.notInterestedTags.length = 60;
    await ctx.adapter.saveDb(ctx.db);
  }
  return jsonResponse({ ok: true, hiddenVideoId: video.id, hiddenTags: video.hashtags });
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
  await ctx.adapter.saveDb(db);
  return jsonResponse({ ok: true });
});

register('POST', '/api/videos/:id/view', async (ctx) => {
  const video = ctx.db.videos.find((v) => v.id === ctx.params.id);
  if (!video) return jsonResponse({ error: 'Video not found.' }, 404);
  video.viewsCount += 1;
  const viewerKey = ctx.currentUser
    ? ctx.currentUser.id
    : `guest:${sha256Hex(ctx.clientIp).slice(0, 12)}`;
  if (video.viralBoostActive) {
    if (!Array.isArray(video.viralSeenViewerIds)) video.viralSeenViewerIds = [];
    if (!video.viralSeenViewerIds.includes(viewerKey)) {
      video.viralSeenViewerIds.push(viewerKey);
      if (video.viralSeenViewerIds.length > 5000) {
        video.viralSeenViewerIds = video.viralSeenViewerIds.slice(-4000);
      }
    }
  }
  if (ctx.currentUser) ctx.currentUser.recommendationHistoryCount += 1;
  await ctx.adapter.saveDb(ctx.db);
  return jsonResponse({ viewsCount: video.viewsCount });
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
    recordUserActivity(ctx.db, ctx.currentUser!.id, 'video_like', `Liked "${video.title}"`, `@${video.creatorUsername}`, video.id);
  }
  await ctx.adapter.saveDb(ctx.db);
  return jsonResponse({ video: enrichVideo(ctx.db, video, ctx.currentUser) });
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
    recordUserActivity(ctx.db, ctx.currentUser!.id, 'video_save', `Saved "${video.title}"`, `@${video.creatorUsername}`, video.id);
  }
  await ctx.adapter.saveDb(ctx.db);
  return jsonResponse({ video: enrichVideo(ctx.db, video, ctx.currentUser) });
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
    .map((c) => ({
      ...c,
      likesCount: ctx.db.commentLikes.filter((l) => l.commentId === c.id).length,
      viewerHasLiked: viewer
        ? ctx.db.commentLikes.some((l) => l.commentId === c.id && l.userId === viewer.id)
        : false,
    }));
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
  const body = String(reqBody['body'] || '').trim();
  const parentId = reqBody['parentId'] ? String(reqBody['parentId']) : null;
  const attachmentMime = reqBody['attachmentMime'] ? String(reqBody['attachmentMime']) : null;
  const rawImageUrl = reqBody['imageAttachmentUrl'] ? String(reqBody['imageAttachmentUrl']).trim() : null;
  const acknowledgeSecretWarning = reqBody['acknowledgeSecretWarning'] === true;

  if (!body || body.length > 600) {
    return jsonResponse({ error: 'Comment must be 1 to 600 characters.' }, 400);
  }
  if (!validateCommentAttachmentMime(attachmentMime)) {
    return jsonResponse({ error: 'GIF and video comments are not permitted. Only JPEG/PNG images are allowed.' }, 400);
  }

  let safeAttachmentUrl: string | null = null;
  if (rawImageUrl) {
    safeAttachmentUrl = sanitizeExternalHttpUrl(rawImageUrl);
    if (!safeAttachmentUrl) {
      return jsonResponse({ error: 'Comment attachment must be a valid public HTTPS image URL.' }, 400);
    }
  }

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
  recordUserActivity(db, user.id, 'comment', `Commented on "${video.title}"`, body.slice(0, 90), video.id);
  await ctx.adapter.saveDb(db);
  return jsonResponse({ comment }, 201);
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
  const groups = db.groups.map((g) => {
    const membership = viewer ? db.groupMemberships.find((m) => m.groupId === g.id && m.userId === viewer.id) : null;
    return {
      ...g,
      memberCount: db.groupMemberships.filter((m) => m.groupId === g.id).length,
      viewerJoined: Boolean(membership),
      viewerRole: membership ? membership.role : null,
    };
  });
  const events = db.events.map((e) => {
    const rsvp = viewer ? db.eventRsvps.find((r) => r.eventId === e.id && r.userId === viewer.id) : null;
    return {
      ...e,
      goingCount: db.eventRsvps.filter((r) => r.eventId === e.id && r.status === 'going').length,
      interestedCount: db.eventRsvps.filter((r) => r.eventId === e.id && r.status === 'interested').length,
      viewerRsvp: rsvp ? rsvp.status : null,
    };
  });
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
    isPublic: true,
    ageCategory,
    bannerUrl: '',
    level: 0,
    hypePoints: 0,
    memberCount: 1,
    maxMembers: 250,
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
  if (!membership || !['Owner', 'Admin', 'Moderator'].includes(membership.role)) {
    return jsonResponse({ error: 'Only group Owners, Admins, or Moderators can schedule events.' }, 403);
  }

  const body = await ctx.bodyJson();
  const title = String(body['title'] || '').trim();
  const description = String(body['description'] || '').trim();
  const category = String(body['category'] || 'Meetup').trim();
  const durationMinutes = Math.max(15, Math.min(240, Number(body['durationMinutes']) || 45));
  if (title.length < 3 || title.length > 80) {
    return jsonResponse({ error: 'Event title must be 3 to 80 characters.' }, 400);
  }

  const ev = {
    id: `evt_${crypto.randomBytes(6).toString('hex')}`,
    groupId: group.id,
    title,
    description: description || 'Scheduled community event.',
    category,
    startsAt: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
    durationMinutes,
    visibility: 'public' as const,
    capacity: 100,
    goingCount: 1,
    interestedCount: 0,
  };
  db.events.unshift(ev);
  db.eventRsvps.push({ eventId: ev.id, userId: user.id, status: 'going' });
  await ctx.adapter.saveDb(db);
  return jsonResponse({ event: ev }, 201);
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
    db.groupMemberships.splice(existingIdx, 1);
    await ctx.adapter.saveDb(db);
    return jsonResponse({ joined: false });
  }
  db.groupMemberships.push({ groupId: group.id, userId: user.id, role: 'Member' });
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
  await ctx.adapter.saveDb(ctx.db);
  return jsonResponse({ ok: true });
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
// INBOX & DIRECT MESSAGING
// ============================================================================
register('GET', '/api/inbox', (ctx) => {
  const err = requireAuthCheck(ctx);
  if (err) return err;
  const db = ctx.db;
  const user = ctx.currentUser!;
  const threads = db.threads
    .filter(
      (t) =>
        (t.isTrustSafetySystem || t.participantIds.includes(user.id)) &&
        !(t.clearedForUserIds || []).includes(user.id),
    )
    .map((t) => {
      if (t.isTrustSafetySystem) return t;
      const otherId = t.participantIds.find((id) => id !== user.id);
      const otherUser = otherId ? db.users.find((u) => u.id === otherId) : undefined;
      const otherDeleted = !otherUser || Boolean(otherUser.deletionScheduledAt) || otherUser.displayName === 'Deleted account';
      return {
        ...t,
        title: otherDeleted ? 'Deleted account' : `@${otherUser.username}`,
      };
    });

  const threadIds = new Set(threads.map((t) => t.id));
  const messages = db.messages
    .filter(
      (m) =>
        threadIds.has(m.threadId) &&
        !m.isDeletedForAll &&
        !(m.deletedForUserIds || []).includes(user.id),
    )
    .map((m) => {
      if (m.isSystemTrustSafety) return m;
      const sender = db.users.find((u) => u.id === m.senderId);
      const isDeletedAccount =
        Boolean(m.senderDeletedAccount) ||
        !sender ||
        Boolean(sender.deletionScheduledAt) ||
        sender.displayName === 'Deleted account';
      if (isDeletedAccount) {
        return {
          ...m,
          senderName: 'Deleted account',
          senderUsername: 'deleted_account',
          senderDeletedAccount: true,
        };
      }
      return m;
    });

  return jsonResponse({ threads, messages });
});

register('POST', '/api/inbox/threads', async (ctx) => {
  const err = requireAuthCheck(ctx);
  if (err) return err;
  const db = ctx.db;
  const user = ctx.currentUser!;
  const body = await ctx.bodyJson();
  const username = String(body['username'] || '').trim().replace(/^@/, '').toLowerCase();
  const target = db.users.find((u) => u.username.toLowerCase() === username && !isUserHiddenPublicly(u));
  if (!target) return jsonResponse({ error: 'Active account with that username not found.' }, 404);
  if (target.id === user.id) return jsonResponse({ error: 'Cannot start a direct thread with yourself.' }, 400);
  if (user.blockedUserIds.includes(target.id) || target.blockedUserIds.includes(user.id)) {
    return jsonResponse({ error: 'Messaging unavailable due to account block settings.' }, 403);
  }

  let thread = db.threads.find(
    (t) =>
      !t.isTrustSafetySystem &&
      t.participantIds.length === 2 &&
      t.participantIds.includes(user.id) &&
      t.participantIds.includes(target.id),
  );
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
  return jsonResponse({ thread }, 201);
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

  const reqBody = await ctx.bodyJson();
  const body = String(reqBody['body'] || '').trim();
  const acknowledgeSecretWarning = reqBody['acknowledgeSecretWarning'] === true;
  if (!body) return jsonResponse({ error: 'Message cannot be empty.' }, 400);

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

  const msg = {
    id: `msg_${crypto.randomBytes(6).toString('hex')}`,
    threadId: thread.id,
    senderId: user.id,
    senderName: user.displayName,
    senderUsername: user.username,
    senderDeletedAccount: false,
    isSystemTrustSafety: false,
    isDeletedForAll: false,
    deletedForUserIds: [],
    body,
    replyToId: null,
    reactions: {},
    editedAt: null,
    createdAt: new Date().toISOString(),
  };
  db.messages.push(msg);
  thread.lastMessagePreview = body.slice(0, 80);
  thread.updatedAt = msg.createdAt;
  thread.clearedForUserIds = [];
  await ctx.adapter.saveDb(db);
  return jsonResponse({ message: msg }, 201);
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
  const reqBody = await ctx.bodyJson();
  const mode = reqBody['mode'] === 'unsend' ? 'unsend' : 'self';
  if (mode === 'unsend') {
    if (msg.senderId !== user.id) {
      return jsonResponse({ error: 'You can only unsend your own messages.' }, 403);
    }
    msg.isDeletedForAll = true;
    msg.body = '';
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
    !['video', 'comment', 'user', 'avatar', 'bio', 'message', 'group', 'group_message', 'livestream'].includes(targetType) ||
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
  };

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
    },
    stats,
    config: db.config,
    reports: visibleReports,
    creatorApplications: canReviewCreator ? db.creatorApplications : [],
    teamApplications: isFounder || user.role === 'executive' || user.role === 'administrator' ? db.teamApplications || [] : [],
    ageVerifications: visibleAgeVerifs,
    users: canMod || isFounder ? db.users.map((u) => toPublicUser(db, u)) : [],
    topVideos,
    auditLogs: canMod || canEng || isFounder ? db.auditLogs.slice(0, 80) : [],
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
  const active = (ctx.db.statuses || []).filter((s) => Date.parse(s.expiresAt || '') > nowMs);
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
  addAuditLog(ctx.db, ctx.currentUser!.id, ctx.currentUser!.username, 'CONFIG_UPDATED', 'config', 'platform', 'Updated beta/viewer rollout flags.');
  await ctx.adapter.saveDb(ctx.db);
  return jsonResponse({ config: ctx.db.config });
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
  const sessionId = verifySignedSessionCookie(cookies[SESSION_COOKIE_NAME], adapter.env);
  let currentUser: StoredUser | undefined;
  let currentSessionId: string | undefined;

  if (sessionId) {
    const session = db.sessions.find((s) => s.id === sessionId);
    if (session) {
      const user = db.users.find((u) => u.id === session.userId);
      if (user) {
        session.lastSeenAt = new Date().toISOString();
        currentUser = user;
        currentSessionId = session.id;
      }
    }
  }

  let parsedBodyCache: Record<string, unknown> | null = null;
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
    bodyJson: async () => {
      if (parsedBodyCache !== null) return parsedBodyCache;
      try {
        const text = await request.text();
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
