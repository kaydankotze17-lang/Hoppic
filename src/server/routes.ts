/**
 * @file src/server/routes.ts
 * @description Express API router and Google OAuth 2.0 callback for HopPic.
 */

import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import express, { type NextFunction, type Request, type Response } from 'express';
import multer from 'multer';
import {
  calculateGroupLevel,
  canAccessGroupAgeCategory,
  canManageFounderPromos,
  canPerformModerationEnforcement,
  canReviewAppealDecision,
  canRoleSetReportStatus,
  canTriageQueueItem,
  evaluateOneTimeCodeStatus,
  isStaffOrFounder,
  REPORT_STATUS_WORKFLOW,
  scanForSecrets,
  validateCommentAttachmentMime,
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
  filterAndRankFeedVideos,
  formatDownloadWatermarkLabel,
  parseExternalSocialVideo,
  sanitizeExternalHttpUrl,
} from '../shared/videoRules';
import type {
  AgeCategory,
  AppDistributionInfo,
  AppInstallerEntry,
  BadgeCategory,
  CleanupJobRecord,
  DeletionJobRecord,
  MediaAssetRecord,
  PlatformBadgeRecord,
  PlatformRole,
  ReportCategory,
  ReportStatus,
  RightsBasis,
  TeamId,
  VideoRecord,
} from '../shared/types';
import {
  checkRateLimit,
  clearSessionCookie,
  generateTotpSecret,
  hashPassword,
  parseCookies,
  SESSION_COOKIE_NAME,
  setSessionCookie,
  verifyPassword,
  verifySignedSessionCookie,
  verifyTotpCode,
} from './auth';
import { isEmailProviderConfigured, sendTransactionalCodeEmail } from './email';
import { inspectExternalVideoSource } from './externalMedia';
import {
  consumeOAuthState,
  createOAuthState,
  getExpectedOrigin,
  getRedirectUri,
  isHttpsRuntime,
  OAUTH_STATE_COOKIE_NAME,
  renderOAuthCallbackHtml,
} from './oauthHelpers';
import {
  addAuditLog,
  getFounderConfiguredEmail,
  loadDb,
  saveDb,
  toPrivateAccount,
  toPublicUser,
  UPLOADS_DIR,
  type StoredDatabase,
  type StoredUser,
} from './store';

interface AuthenticatedRequest extends Request {
  db?: StoredDatabase;
  currentUser?: StoredUser;
  currentSessionId?: string;
}

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 55 * 1024 * 1024 },
});

const OTP_TTL_MS = 15 * 60 * 1000;

function sha256Hex(value: string | Uint8Array): string {
  return crypto.createHash('sha256').update(value).digest('hex');
}

function isRequestOriginSafe(req: Request): boolean {
  const origin = req.headers.origin;
  if (!origin) return true;
  if (origin === getExpectedOrigin()) return true;
  const host = req.headers.host;
  if (host && (origin === `http://${host}` || origin === `https://${host}`)) {
    return true;
  }
  return false;
}

function attachSession(req: AuthenticatedRequest, _res: Response, next: NextFunction): void {
  const db = loadDb();
  req.db = db;
  const cookies = parseCookies(req);
  const rawSid = cookies[SESSION_COOKIE_NAME];
  const sessionId = verifySignedSessionCookie(rawSid);
  if (sessionId) {
    const session = db.sessions.find((s) => s.id === sessionId);
    if (session) {
      const user = db.users.find((u) => u.id === session.userId);
      if (user) {
        session.lastSeenAt = new Date().toISOString();
        req.currentUser = user;
        req.currentSessionId = session.id;
      }
    }
  }
  next();
}

function enforceOriginOnMutations(req: Request, res: Response, next: NextFunction): void {
  if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method) && !isRequestOriginSafe(req)) {
    res.status(403).json({ error: 'Forbidden cross-origin request.' });
    return;
  }
  next();
}

function requireAuth(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
  if (!req.currentUser) {
    res.status(401).json({ error: 'Please sign in to perform this action.' });
    return;
  }
  if (req.currentUser.accountState === 'suspended') {
    res.status(403).json({ error: 'Account is currently suspended. Contact Trust & Safety.' });
    return;
  }
  next();
}

function requireApprovedCreator(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
  if (!req.currentUser) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }
  if (req.currentUser.accountState === 'limited') {
    res.status(403).json({
      error: `Account action limited: ${req.currentUser.restrictionReason || 'Policy review in progress.'}`,
    });
    return;
  }
  const allowed =
    req.currentUser.creatorStatus === 'approved' ||
    req.currentUser.role === 'approved_creator' ||
    req.currentUser.role === 'moderator' ||
    req.currentUser.role === 'administrator' ||
    req.currentUser.role === 'executive' ||
    req.currentUser.role === 'founder';
  if (!allowed) {
    res.status(403).json({
      error: 'Creator-only beta access required. Apply in the Upload tab and await approval.',
    });
    return;
  }
  next();
}

function maybeBootstrapFounder(db: StoredDatabase, user: StoredUser): boolean {
  const founderEmail = getFounderConfiguredEmail();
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

function enrichVideo(db: StoredDatabase, video: VideoRecord, viewer?: StoredUser): VideoRecord {
  return {
    ...video,
    downloadsCount: typeof video.downloadsCount === 'number' ? video.downloadsCount : 0,
    watermarkIncludeCreator: video.watermarkIncludeCreator !== false,
    externalSourceUrl: video.externalSourceUrl || null,
    externalPlatform: video.externalPlatform || null,
    externalEmbedUrl: video.externalEmbedUrl || null,
    playbackMode:
      video.playbackMode || (video.videoUrl ? 'native_video' : video.externalEmbedUrl ? 'upgraded_embed' : 'poster_link'),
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

function executeCleanupJob(db: StoredDatabase, job: CleanupJobRecord): CleanupJobRecord {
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
    if (job.provider === 'local_beta' && job.url.startsWith('/uploads/')) {
      const diskPath = path.join(UPLOADS_DIR, path.basename(job.url));
      if (fs.existsSync(diskPath)) {
        fs.unlinkSync(diskPath);
      }
      if (fs.existsSync(diskPath)) {
        job.status = 'failed';
        job.verifiedDeleted = false;
        job.lastError = 'File still exists on local disk after unlink verification.';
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

function queueAssetReplacementCleanup(
  db: StoredDatabase,
  ownerId: string,
  oldUrl: string,
  kind: MediaAssetRecord['kind'],
  reason: CleanupJobRecord['reason'],
): CleanupJobRecord | null {
  if (!oldUrl) return null;
  const existingAsset = db.mediaAssets.find((a) => a.url === oldUrl && a.status === 'active');
  const assetId = existingAsset?.id || `ast_${crypto.randomBytes(6).toString('hex')}`;
  if (existingAsset) {
    existingAsset.status = 'replaced_pending_cleanup';
  } else {
    db.mediaAssets.push({
      id: assetId,
      ownerId,
      category: kind === 'video' ? 'videos' : 'images',
      kind,
      url: oldUrl,
      provider: oldUrl.startsWith('/uploads/') ? 'local_beta' : 'external_url',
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
    provider: oldUrl.startsWith('/uploads/') ? 'local_beta' : 'external_url',
    reason,
    status: 'pending',
    attempts: 0,
    lastError: null,
    verifiedDeleted: false,
    createdAt: now,
    updatedAt: now,
  };
  db.cleanupJobs.unshift(job);
  return executeCleanupJob(db, job);
}

/**
 * Google OAuth 2.0 Callback Handler (mounted at /auth/callback and /auth/callback/).
 */
export async function handleGoogleOAuthCallback(req: Request, res: Response): Promise<void> {
  const errorParam = typeof req.query['error'] === 'string' ? req.query['error'] : undefined;
  const code = typeof req.query['code'] === 'string' ? req.query['code'] : undefined;
  const state = typeof req.query['state'] === 'string' ? req.query['state'] : undefined;
  const cookies = parseCookies(req);
  const stateNonce = cookies[OAUTH_STATE_COOKIE_NAME];

  const isHttps = isHttpsRuntime(req.headers['x-forwarded-proto'], req.secure);
  const stateCookieOptions = {
    httpOnly: true,
    secure: isHttps,
    sameSite: (isHttps ? 'none' : 'lax') as 'none' | 'lax',
    path: '/auth/callback',
  };
  res.clearCookie(OAUTH_STATE_COOKIE_NAME, stateCookieOptions);

  if (errorParam || !code) {
    res
      .status(400)
      .type('html')
      .send(renderOAuthCallbackHtml(false, errorParam || 'Authorization code missing.'));
    return;
  }

  const stateCheck = consumeOAuthState(state, stateNonce);
  if (!stateCheck.ok) {
    res
      .status(400)
      .type('html')
      .send(renderOAuthCallbackHtml(false, 'Invalid or expired OAuth state. Please try again.'));
    return;
  }

  const clientId = process.env['GOOGLE_CLIENT_ID'];
  const clientSecret = process.env['GOOGLE_CLIENT_SECRET'];
  if (!clientId || !clientSecret) {
    res
      .status(500)
      .type('html')
      .send(renderOAuthCallbackHtml(false, 'Google OAuth credentials are not configured on the server.'));
    return;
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
        redirect_uri: getRedirectUri('/auth/callback'),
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
      headers: {
        Authorization: `Bearer ${tokenData.access_token}`,
      },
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

    const db = loadDb();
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
        ageCategory: 'adult',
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
      res
        .status(403)
        .type('html')
        .send(renderOAuthCallbackHtml(false, 'This account is suspended.'));
      return;
    }

    maybeBootstrapFounder(db, user);

    const sid = `sid_${crypto.randomBytes(16).toString('hex')}`;
    const now = new Date().toISOString();
    db.sessions.push({
      id: sid,
      userId: user.id,
      userAgent: `${String(req.headers['user-agent'] || 'Browser').slice(0, 80)} (Google Sign-In)`,
      createdAt: now,
      lastSeenAt: now,
    });
    saveDb(db);
    setSessionCookie(res, sid, req);
    res.type('html').send(renderOAuthCallbackHtml(true));
  } catch (err) {
    console.error('Google OAuth callback error:', err);
    res
      .status(500)
      .type('html')
      .send(renderOAuthCallbackHtml(false, err instanceof Error ? err.message : 'Google Sign-In failed.'));
  }
}

export function createApiRouter(): express.Router {
  const router = express.Router();
  router.use(enforceOriginOnMutations);
  router.use(attachSession);

  // ==========================================================================
  // HEALTH & HONEST STATUS LEDGER
  // ==========================================================================
  router.get('/health', (req: AuthenticatedRequest, res: Response) => {
    const db = req.db!;
    res.json({
      status: 'ok',
      environment: process.env['HOPPIC_ENVIRONMENT'] || 'development',
      founderBootstrapped: db.founderBootstrapped,
      googleOAuthEnabled: Boolean(process.env['GOOGLE_CLIENT_ID'] && process.env['GOOGLE_CLIENT_SECRET']),
      emailConfigured: isEmailProviderConfigured(),
      config: db.config,
    });
  });

  router.get('/android/info', (_req: Request, res: Response) => {
    const apkUrl = sanitizeExternalHttpUrl(process.env['HOPPIC_ANDROID_APK_URL']);
    const zipPath = path.resolve(process.cwd(), 'public', 'downloads', 'hoppic-android-app.zip');
    const packageSizeBytes = fs.existsSync(zipPath) ? fs.statSync(zipPath).size : null;
    res.json({
      apkUrl,
      packageUrl: '/downloads/hoppic-android-app.zip',
      packageSizeBytes,
      version: '1.0.0-beta',
      releaseDate: '2026-12-12',
    });
  });

  router.get('/apps', (_req: Request, res: Response) => {
    const version = '1.0.0-beta';
    const releaseDate = '2026-12-12';
    const officialSource = 'HopPic Official Distribution';

    const apkUrl = sanitizeExternalHttpUrl(process.env['HOPPIC_ANDROID_APK_URL']);
    const iosUrl = sanitizeExternalHttpUrl(process.env['HOPPIC_IOS_APP_URL']);
    const winUrl = sanitizeExternalHttpUrl(process.env['HOPPIC_WINDOWS_APP_URL']);
    const macUrl = sanitizeExternalHttpUrl(process.env['HOPPIC_MAC_APP_URL']);
    const linuxUrl = sanitizeExternalHttpUrl(process.env['HOPPIC_LINUX_APP_URL']);

    const androidZipPath = path.resolve(process.cwd(), 'public', 'downloads', 'hoppic-android-app.zip');
    const androidZipBytes = fs.existsSync(androidZipPath) ? fs.statSync(androidZipPath).size : null;

    const apps: AppInstallerEntry[] = [
      {
        platform: 'android',
        name: 'HopPic for Android',
        packageLabel: apkUrl ? 'Signed APK' : 'Android Studio APK Project (.zip)',
        version,
        releaseDate,
        available: Boolean(apkUrl || androidZipBytes !== null),
        downloadUrl: apkUrl || (androidZipBytes !== null ? '/downloads/hoppic-android-app.zip' : null),
        fileName: apkUrl ? 'hoppic-android.apk' : 'hoppic-android-app.zip',
        sizeBytes: apkUrl ? null : androidZipBytes,
        officialSource,
        note: apkUrl
          ? 'Official signed Android APK installer.'
          : 'Complete native Android Kotlin WebView project ready to build into an APK.',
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
        note: 'Installs directly from Chrome, Edge, or Safari with offline shell support.',
      },
      {
        platform: 'ios',
        name: 'HopPic for iOS',
        packageLabel: 'App Store / TestFlight',
        version,
        releaseDate,
        available: Boolean(iosUrl),
        downloadUrl: iosUrl,
        fileName: null,
        sizeBytes: null,
        officialSource,
        note: iosUrl
          ? 'Official iOS TestFlight / App Store release.'
          : 'Native iOS build requires Apple Xcode signing; use Safari Add to Home Screen meanwhile.',
      },
      {
        platform: 'windows',
        name: 'HopPic for Windows',
        packageLabel: 'Tauri Desktop (.msi / .exe)',
        version,
        releaseDate,
        available: Boolean(winUrl),
        downloadUrl: winUrl,
        fileName: winUrl ? 'HopPic-Setup.exe' : null,
        sizeBytes: null,
        officialSource,
        note: winUrl
          ? 'Official Windows desktop installer.'
          : 'Planned Tauri desktop release; install as a desktop app via Edge or Chrome meanwhile.',
      },
      {
        platform: 'macos',
        name: 'HopPic for macOS',
        packageLabel: 'Tauri Desktop (.dmg)',
        version,
        releaseDate,
        available: Boolean(macUrl),
        downloadUrl: macUrl,
        fileName: macUrl ? 'HopPic.dmg' : null,
        sizeBytes: null,
        officialSource,
        note: macUrl
          ? 'Official macOS desktop installer.'
          : 'Planned Tauri desktop release; install via Chrome or Safari meanwhile.',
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
          : 'Planned Tauri desktop release; install via Chrome or Chromium meanwhile.',
      },
    ];

    const payload: AppDistributionInfo = {
      version,
      releaseDate,
      officialSource,
      apps,
    };
    res.json(payload);
  });

  // ==========================================================================
  // GOOGLE OAUTH 2.0 URL & STATUS
  // ==========================================================================
  router.get('/auth/google/url', (req: Request, res: Response) => {
    const clientId = process.env['GOOGLE_CLIENT_ID'];
    const clientSecret = process.env['GOOGLE_CLIENT_SECRET'];
    if (!clientId || !clientSecret) {
      res.status(400).json({
        configured: false,
        error: 'Google Sign-In is temporarily unavailable right now.',
      });
      return;
    }

    const { state, nonce, codeChallenge } = createOAuthState();
    const isHttps = isHttpsRuntime(req.headers['x-forwarded-proto'], req.secure);
    res.cookie(OAUTH_STATE_COOKIE_NAME, nonce, {
      httpOnly: true,
      secure: isHttps,
      sameSite: (isHttps ? 'none' : 'lax') as 'none' | 'lax',
      path: '/auth/callback',
      maxAge: 10 * 60 * 1000,
    });

    const params = new URLSearchParams({
      client_id: clientId,
      redirect_uri: getRedirectUri('/auth/callback'),
      response_type: 'code',
      scope: 'openid email profile',
      state,
      code_challenge: codeChallenge,
      code_challenge_method: 'S256',
      prompt: 'select_account',
    });

    res.json({ url: `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}` });
  });

  // ==========================================================================
  // AUTHENTICATION, HASHED EMAIL CODES, ACCOUNT RECOVERY & FOUNDER BOOTSTRAP
  // ==========================================================================
  router.get('/auth/me', (req: AuthenticatedRequest, res: Response) => {
    const db = req.db!;
    const googleOAuthEnabled = Boolean(process.env['GOOGLE_CLIENT_ID'] && process.env['GOOGLE_CLIENT_SECRET']);
    const publicConfig = {
      ...db.config,
      deploymentHistory: [], // Deployment history stays staff/founder only
    };
    if (!req.currentUser) {
      res.json({
        user: null,
        founderBootstrapped: db.founderBootstrapped,
        googleOAuthEnabled,
        emailConfigured: isEmailProviderConfigured(),
        config: publicConfig,
      });
      return;
    }
    res.json({
      user: toPrivateAccount(db, req.currentUser),
      founderBootstrapped: db.founderBootstrapped,
      googleOAuthEnabled,
      emailConfigured: isEmailProviderConfigured(),
      config: publicConfig,
    });
  });

  router.post('/auth/register', async (req: AuthenticatedRequest, res: Response) => {
    const db = req.db!;
    if (db.config.disabledFeatures.registration) {
      res.status(503).json({ error: 'New registrations are temporarily paused for maintenance.' });
      return;
    }
    const ip = req.ip || 'local';
    if (!checkRateLimit(`reg:${ip}`, 12, 60_000)) {
      res.status(429).json({ error: 'Too many registration attempts. Please wait a minute.' });
      return;
    }

    const email = String(req.body?.email || '').trim().toLowerCase();
    const username = String(req.body?.username || '').trim().toLowerCase().replace(/[^a-z0-9_]/g, '');
    const displayName = String(req.body?.displayName || '').trim();
    const password = String(req.body?.password || '');
    const ageCategory: AgeCategory = req.body?.ageCategory === 'adult' ? 'adult' : 'teen';

    if (!email || !email.includes('@')) {
      res.status(400).json({ error: 'Valid email address is required.' });
      return;
    }
    if (username.length < 3 || username.length > 24) {
      res.status(400).json({ error: 'Username must be 3 to 24 lowercase letters, numbers, or underscores.' });
      return;
    }
    if (displayName.length < 1 || displayName.length > 50) {
      res.status(400).json({ error: 'Display name must be 1 to 50 characters.' });
      return;
    }
    if (password.length < 8) {
      res.status(400).json({ error: 'Password must be at least 8 characters.' });
      return;
    }
    if (db.users.some((u) => u.email.toLowerCase() === email)) {
      res.status(409).json({ error: 'An account with that email already exists.' });
      return;
    }
    if (db.users.some((u) => u.username.toLowerCase() === username)) {
      res.status(409).json({ error: 'That username is already taken.' });
      return;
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
    saveDb(db);

    const delivery = await sendTransactionalCodeEmail({
      to: newUser.email,
      subject: 'Verify your HopPic account',
      heading: `Hi @${newUser.username}, welcome to HopPic.`,
      code: rawCode,
      expiresMinutes: 15,
      purposeLine: 'Enter this single-use verification code to activate your account.',
    });

    // CRITICAL SECURITY RULE: Never include raw verification codes in API responses or logs.
    res.status(201).json({
      message: delivery.delivered
        ? `Account created. Verification email sent to ${newUser.email}.`
        : `Account created, but verification email could not be sent yet: ${delivery.error}`,
      email: newUser.email,
      delivered: delivery.delivered,
      emailConfigured: delivery.configured,
    });
  });

  router.post('/auth/resend-verification', async (req: AuthenticatedRequest, res: Response) => {
    const db = req.db!;
    const email = String(req.body?.email || '').trim().toLowerCase();
    const ip = req.ip || 'local';
    if (!checkRateLimit(`resend:${ip}:${email}`, 5, 15 * 60_000)) {
      res.status(429).json({ error: 'Too many resend requests. Wait 15 minutes before requesting another code.' });
      return;
    }

    const user = db.users.find((u) => u.email.toLowerCase() === email);
    if (!user) {
      res.json({ message: 'If an unverified account exists for that email, a new code has been sent.' });
      return;
    }
    if (user.isVerifiedEmail) {
      res.status(400).json({ error: 'This email is already verified. You can sign in.' });
      return;
    }

    const rawCode = String(crypto.randomInt(100000, 999999));
    user.emailVerificationCodeHash = sha256Hex(rawCode);
    user.emailVerificationExpiresAt = new Date(Date.now() + OTP_TTL_MS).toISOString();
    user.emailVerificationAttempts = 0;
    saveDb(db);

    const delivery = await sendTransactionalCodeEmail({
      to: user.email,
      subject: 'Your new HopPic verification code',
      heading: `Hi @${user.username},`,
      code: rawCode,
      expiresMinutes: 15,
      purposeLine: 'Use this new single-use verification code to activate your account.',
    });

    if (!delivery.delivered) {
      res.status(503).json({ error: delivery.error || 'Email delivery failed.' });
      return;
    }

    res.json({ message: `A fresh verification code was sent to ${user.email}.` });
  });

  router.post('/auth/verify-email', (req: AuthenticatedRequest, res: Response) => {
    const db = req.db!;
    const ip = req.ip || 'local';
    if (!checkRateLimit(`verify:${ip}`, 15, 15 * 60_000)) {
      res.status(429).json({ error: 'Too many verification attempts. Wait 15 minutes.' });
      return;
    }

    const email = String(req.body?.email || '').trim().toLowerCase();
    const code = String(req.body?.code || '').trim();

    const user = db.users.find((u) => u.email.toLowerCase() === email);
    if (!user) {
      res.status(404).json({ error: 'Account not found.' });
      return;
    }
    if (user.isVerifiedEmail) {
      res.json({ message: 'Email is already verified.' });
      return;
    }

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
        saveDb(db);
      }
      const errMap: Record<NonNullable<typeof check.reason>, string> = {
        missing: 'No active verification code. Request a new code.',
        expired: 'Verification code expired. Click Resend Code for a fresh one.',
        too_many_attempts: 'Too many incorrect attempts. Request a fresh verification code.',
        mismatch: 'Invalid verification code.',
      };
      res.status(400).json({ error: errMap[check.reason || 'mismatch'] });
      return;
    }

    user.isVerifiedEmail = true;
    user.emailVerificationCodeHash = null;
    user.emailVerificationExpiresAt = null;
    user.emailVerificationAttempts = 0;
    const becameFounder = maybeBootstrapFounder(db, user);

    const sid = `sid_${crypto.randomBytes(16).toString('hex')}`;
    const now = new Date().toISOString();
    db.sessions.push({
      id: sid,
      userId: user.id,
      userAgent: String(req.headers['user-agent'] || 'Unknown device').slice(0, 120),
      createdAt: now,
      lastSeenAt: now,
    });
    saveDb(db);
    setSessionCookie(res, sid, req);

    res.json({
      message: becameFounder
        ? 'Email verified! Server-side Founder role assigned. Please enable 2FA in Profile Security.'
        : 'Email verified and signed in.',
      becameFounder,
      user: toPrivateAccount(db, user),
    });
  });

  router.post('/auth/forgot-password', async (req: AuthenticatedRequest, res: Response) => {
    const db = req.db!;
    const email = String(req.body?.email || '').trim().toLowerCase();
    const ip = req.ip || 'local';
    if (!checkRateLimit(`forgot:${ip}`, 8, 15 * 60_000)) {
      res.status(429).json({ error: 'Too many recovery requests. Please wait 15 minutes.' });
      return;
    }
    if (!email || !email.includes('@')) {
      res.status(400).json({ error: 'Please enter a valid account email address.' });
      return;
    }

    const user = db.users.find((u) => u.email.toLowerCase() === email && Boolean(u.passwordHash));
    if (user && user.accountState !== 'suspended') {
      const rawCode = String(crypto.randomInt(100000, 999999));
      user.passwordResetCodeHash = sha256Hex(rawCode);
      user.passwordResetExpiresAt = new Date(Date.now() + OTP_TTL_MS).toISOString();
      user.passwordResetAttempts = 0;
      addAuditLog(db, user.id, user.username, 'PASSWORD_RECOVERY_REQUESTED', 'user', user.id, 'Issued time-limited password recovery code.');
      saveDb(db);

      const delivery = await sendTransactionalCodeEmail({
        to: user.email,
        subject: 'HopPic account recovery code',
        heading: `Password recovery for @${user.username}`,
        code: rawCode,
        expiresMinutes: 15,
        purposeLine: 'Enter this single-use code to reset your HopPic password.',
      });
      if (!delivery.delivered && !delivery.configured) {
        res.status(503).json({ error: delivery.error });
        return;
      }
    }

    res.json({
      message:
        'If a password-enabled account matches that email, a single-use recovery code (valid 15 minutes) has been sent.',
    });
  });

  router.post('/auth/reset-password', (req: AuthenticatedRequest, res: Response) => {
    const db = req.db!;
    const ip = req.ip || 'local';
    if (!checkRateLimit(`reset:${ip}`, 10, 15 * 60_000)) {
      res.status(429).json({ error: 'Too many reset attempts. Please wait 15 minutes.' });
      return;
    }

    const email = String(req.body?.email || '').trim().toLowerCase();
    const code = String(req.body?.code || '').trim();
    const newPassword = String(req.body?.newPassword || '');

    if (newPassword.length < 8) {
      res.status(400).json({ error: 'New password must be at least 8 characters.' });
      return;
    }

    const user = db.users.find((u) => u.email.toLowerCase() === email);
    if (!user) {
      res.status(400).json({ error: 'Invalid or expired recovery code.' });
      return;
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
        saveDb(db);
      }
      res.status(400).json({
        error:
          check.reason === 'expired'
            ? 'Recovery code expired. Request a new one.'
            : check.reason === 'too_many_attempts'
            ? 'Too many incorrect attempts. Request a new recovery code.'
            : 'Invalid recovery code.',
      });
      return;
    }

    user.passwordHash = hashPassword(newPassword);
    user.passwordResetCodeHash = null;
    user.passwordResetExpiresAt = null;
    user.passwordResetAttempts = 0;
    user.isVerifiedEmail = true;
    // Revoke all existing sessions on password reset
    db.sessions = db.sessions.filter((s) => s.userId !== user.id);
    addAuditLog(db, user.id, user.username, 'PASSWORD_RESET_COMPLETED', 'user', user.id, 'Password updated and all prior sessions revoked.');
    saveDb(db);

    res.json({ message: 'Password updated successfully. Sign in with your new password.' });
  });

  router.post('/auth/login', (req: AuthenticatedRequest, res: Response) => {
    const db = req.db!;
    const ip = req.ip || 'local';
    if (!checkRateLimit(`login:${ip}`, 25, 60_000)) {
      res.status(429).json({ error: 'Too many sign-in attempts. Please wait a minute.' });
      return;
    }

    const identifier = String(req.body?.identifier || '').trim().toLowerCase();
    const password = String(req.body?.password || '');
    const totpCode = String(req.body?.totpCode || '').trim();

    const user = db.users.find(
      (u) => u.email.toLowerCase() === identifier || u.username.toLowerCase() === identifier,
    );
    if (!user || !user.passwordHash || !verifyPassword(password, user.passwordHash)) {
      res.status(401).json({
        error:
          user && !user.passwordHash
            ? 'This account uses Google Sign-In. Click Continue with Google.'
            : 'Invalid credentials.',
      });
      return;
    }
    if (!user.isVerifiedEmail) {
      res.status(403).json({
        error: 'Email verification required before signing in.',
        needsVerification: true,
        email: user.email,
      });
      return;
    }
    if (user.accountState === 'suspended') {
      res.status(403).json({ error: 'This account has been suspended.' });
      return;
    }
    if (user.twoFactorEnabled && user.totpSecret) {
      if (!totpCode) {
        res.status(403).json({ error: '2FA code required.', requires2fa: true });
        return;
      }
      if (!verifyTotpCode(user.totpSecret, totpCode)) {
        res.status(401).json({ error: 'Invalid 2FA authenticator code.', requires2fa: true });
        return;
      }
    }

    const sid = `sid_${crypto.randomBytes(16).toString('hex')}`;
    const now = new Date().toISOString();
    db.sessions.push({
      id: sid,
      userId: user.id,
      userAgent: String(req.headers['user-agent'] || 'Unknown device').slice(0, 120),
      createdAt: now,
      lastSeenAt: now,
    });
    user.deactivatedAt = null;
    saveDb(db);
    setSessionCookie(res, sid, req);

    res.json({ user: toPrivateAccount(db, user) });
  });

  router.post('/auth/logout', (req: AuthenticatedRequest, res: Response) => {
    const db = req.db!;
    if (req.currentSessionId) {
      db.sessions = db.sessions.filter((s) => s.id !== req.currentSessionId);
      saveDb(db);
    }
    clearSessionCookie(res, req);
    res.json({ ok: true });
  });

  router.get('/auth/sessions', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const db = req.db!;
    const sessions = db.sessions
      .filter((s) => s.userId === req.currentUser!.id)
      .map((s) => ({
        id: s.id,
        userAgent: s.userAgent,
        createdAt: s.createdAt,
        lastSeenAt: s.lastSeenAt,
        isCurrent: s.id === req.currentSessionId,
      }));
    res.json({ sessions });
  });

  router.post('/auth/logout-all', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const db = req.db!;
    db.sessions = db.sessions.filter((s) => s.userId !== req.currentUser!.id);
    addAuditLog(db, req.currentUser!.id, req.currentUser!.username, 'LOGOUT_ALL_DEVICES', 'user', req.currentUser!.id, 'Revoked all active sessions.');
    saveDb(db);
    clearSessionCookie(res, req);
    res.json({ ok: true });
  });

  router.post('/auth/2fa/setup', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const db = req.db!;
    const user = req.currentUser!;
    const secret = generateTotpSecret();
    user.totpSecret = secret;
    saveDb(db);
    const otpauthUrl = `otpauth://totp/HopPic:${encodeURIComponent(user.username)}?secret=${secret}&issuer=HopPic`;
    res.json({ secret, otpauthUrl });
  });

  router.post('/auth/2fa/verify', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const db = req.db!;
    const user = req.currentUser!;
    const code = String(req.body?.code || '').trim();
    if (!user.totpSecret || !verifyTotpCode(user.totpSecret, code)) {
      res.status(400).json({ error: 'Invalid 6-digit authenticator code.' });
      return;
    }
    user.twoFactorEnabled = true;
    addAuditLog(db, user.id, user.username, 'TWO_FACTOR_ENABLED', 'user', user.id, 'Enabled TOTP 2FA authenticator protection.');
    saveDb(db);
    res.json({ user: toPrivateAccount(db, user) });
  });

  router.post('/auth/export-data', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const db = req.db!;
    const user = req.currentUser!;
    res.json({
      exportedAt: new Date().toISOString(),
      account: toPrivateAccount(db, user),
      videos: db.videos.filter((v) => v.creatorId === user.id),
      comments: db.comments.filter((c) => c.authorId === user.id),
      reportsSubmitted: db.reports.filter((r) => r.reporterId === user.id),
      storageAssets: db.mediaAssets.filter((a) => a.ownerId === user.id),
    });
  });

  // Account Deletion Lifecycle (Section 5 & 6)
  router.post('/auth/delete-account', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const db = req.db!;
    const user = req.currentUser!;
    const mode = req.body?.mode === 'deactivate' ? 'deactivate' : 'schedule_delete';
    if (mode === 'deactivate') {
      user.deactivatedAt = new Date().toISOString();
      addAuditLog(db, user.id, user.username, 'ACCOUNT_DEACTIVATED', 'user', user.id, 'Account temporarily deactivated by owner.');
      saveDb(db);
      res.json({ user: toPrivateAccount(db, user), message: 'Profile temporarily deactivated and hidden from discovery.' });
      return;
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

    // Immediately revoke all credentials/sessions and hide profile & videos publicly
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
    saveDb(db);
    clearSessionCookie(res, req);
    res.json({
      user: null,
      deletionJob,
      message:
        'Account deletion scheduled (14-day recovery window). Profile & videos are hidden immediately and all sessions were revoked.',
    });
  });

  router.post('/auth/cancel-deletion', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const db = req.db!;
    const user = req.currentUser!;
    user.deletionScheduledAt = null;
    for (const job of db.deletionJobs) {
      if (job.userId === user.id && job.status === 'scheduled') {
        job.status = 'cancelled';
        job.updatedAt = new Date().toISOString();
      }
    }
    addAuditLog(db, user.id, user.username, 'ACCOUNT_DELETION_CANCELLED', 'user', user.id, 'Owner cancelled scheduled deletion within recovery period.');
    saveDb(db);
    res.json({
      user: toPrivateAccount(db, user),
      message: 'Scheduled deletion cancelled. Your profile and videos are restored.',
    });
  });

  router.post('/admin/deletion-jobs/:id/execute', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const db = req.db!;
    const actor = req.currentUser!;
    if (!canPerformModerationEnforcement(actor.role)) {
      res.status(403).json({ error: 'Authorised Moderator or Founder required to execute final deletion.' });
      return;
    }
    const job = db.deletionJobs.find((j) => j.id === req.params.id);
    if (!job || job.status === 'cancelled') {
      res.status(404).json({ error: 'Active deletion job not found.' });
      return;
    }

    job.status = 'processing';
    job.updatedAt = new Date().toISOString();

    const user = db.users.find((u) => u.id === job.userId);
    // Remove videos & owned media assets from active store so reference checks pass cleanly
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
      const cleanup = queueAssetReplacementCleanup(db, job.userId, entry.url, 'video', 'account_deletion');
      if (cleanup?.verifiedDeleted) {
        entry.deleted = true;
      } else {
        allVerifiedDeleted = false;
      }
    }

    // Retained DMs remain for continuity ONLY with neutral identity ("Deleted account")
    for (const m of db.messages) {
      if (m.senderId === job.userId) {
        m.senderName = 'Deleted account';
        m.senderUsername = 'deleted_account';
        m.senderDeletedAccount = true;
      }
    }
    db.sessions = db.sessions.filter((s) => s.userId !== job.userId);

    if (allVerifiedDeleted) {
      job.status = 'completed';
    }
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
    saveDb(db);
    res.json({ job });
  });

  // ==========================================================================
  // PROFILE, APPEARANCE, REPLACEABLE ASSETS, BLOCK & MUTE
  // ==========================================================================
  router.get('/users/:id/profile', (req: AuthenticatedRequest, res: Response) => {
    const db = req.db!;
    const target = db.users.find((u) => u.id === req.params.id || u.username === req.params.id);
    if (!target || isUserHiddenPublicly(target)) {
      // Allow owner to view own pending-deletion profile if somehow authenticated
      if (!target || req.currentUser?.id !== target.id || target.accountState === 'suspended') {
        res.status(404).json({ error: 'Profile not found.' });
        return;
      }
    }
    const videos = db.videos
      .filter((v) => {
        if (v.creatorId !== target.id) return false;
        if (req.currentUser?.id === target.id) return true;
        if (v.isArchived) return false;
        return v.processingStatus === 'ready' && (v.visibility === 'public' || v.visibility === 'creator_beta');
      })
      .map((v) => enrichVideo(db, v, req.currentUser));

    const savedIds =
      req.currentUser?.id === target.id
        ? new Set(db.videoSaves.filter((s) => s.userId === target.id).map((s) => s.videoId))
        : new Set<string>();
    const savedVideos = db.videos
      .filter((v) => savedIds.has(v.id))
      .map((v) => enrichVideo(db, v, req.currentUser));

    res.json({
      profile: toPublicUser(db, target),
      viewerFollows: req.currentUser
        ? db.follows.some((f) => f.followerId === req.currentUser!.id && f.followingId === target.id)
        : false,
      videos,
      savedVideos,
    });
  });

  router.patch('/profile', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const db = req.db!;
    const user = req.currentUser!;
    const {
      displayName,
      bio,
      bannerText,
      profileTheme,
      profileFont,
      profileTextSize,
      dataSaverMode,
      reducedMotion,
      showInboxActivitySummary,
      readReceiptsEnabled,
      typingIndicatorsEnabled,
      autoArchiveEnabled,
    } = req.body || {};

    if (typeof displayName === 'string' && displayName.trim().length >= 1 && displayName.trim().length <= 50) {
      user.displayName = displayName.trim();
    }
    if (typeof bio === 'string' && bio.length <= 300) {
      user.bio = bio.trim();
    }
    if (typeof bannerText === 'string' && bannerText.length <= 60) {
      user.bannerText = bannerText.trim();
    }
    if (['charcoal', 'white', 'forest'].includes(profileTheme)) {
      user.profileTheme = profileTheme;
    }
    if (['system', 'dm_sans'].includes(profileFont)) {
      user.profileFont = profileFont;
    }
    if (['small', 'default', 'large', 'xlarge'].includes(profileTextSize)) {
      user.profileTextSize = profileTextSize;
    }
    if (typeof dataSaverMode === 'boolean') user.dataSaverMode = dataSaverMode;
    if (typeof reducedMotion === 'boolean') user.reducedMotion = reducedMotion;
    if (typeof showInboxActivitySummary === 'boolean') user.showInboxActivitySummary = showInboxActivitySummary;
    if (typeof readReceiptsEnabled === 'boolean') user.readReceiptsEnabled = readReceiptsEnabled;
    if (typeof typingIndicatorsEnabled === 'boolean') user.typingIndicatorsEnabled = typingIndicatorsEnabled;
    if (typeof autoArchiveEnabled === 'boolean') user.autoArchiveEnabled = autoArchiveEnabled;

    saveDb(db);
    res.json({ user: toPrivateAccount(db, user) });
  });

  /**
   * Automatic Asset Replacement and Cleanup (Section 4):
   * Saves the replacement URL successfully FIRST before queuing old assets for cleanup.
   */
  router.post('/profile/assets', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const db = req.db!;
    const user = req.currentUser!;
    const nextAvatarRaw = typeof req.body?.avatarUrl === 'string' ? req.body.avatarUrl.trim() : undefined;
    const nextBannerRaw = typeof req.body?.bannerUrl === 'string' ? req.body.bannerUrl.trim() : undefined;

    const validateAssetUrl = (u: string): boolean => {
      if (!u) return true;
      return u.startsWith('https://') || u.startsWith('/uploads/');
    };

    if (nextAvatarRaw !== undefined && !validateAssetUrl(nextAvatarRaw)) {
      res.status(400).json({ error: 'Avatar URL must be a valid https:// URL or uploaded asset path.' });
      return;
    }
    if (nextBannerRaw !== undefined && !validateAssetUrl(nextBannerRaw)) {
      res.status(400).json({ error: 'Banner URL must be a valid https:// URL or uploaded asset path.' });
      return;
    }

    const cleanupResults: CleanupJobRecord[] = [];
    const now = new Date().toISOString();

    if (nextAvatarRaw !== undefined && nextAvatarRaw !== user.avatarUrl) {
      const oldAvatar = user.avatarUrl;
      // 1. Save replacement successfully FIRST
      user.avatarUrl = nextAvatarRaw;
      if (nextAvatarRaw) {
        db.mediaAssets.push({
          id: `ast_${crypto.randomBytes(6).toString('hex')}`,
          ownerId: user.id,
          category: 'images',
          kind: 'avatar',
          url: nextAvatarRaw,
          provider: nextAvatarRaw.startsWith('/uploads/') ? 'local_beta' : 'external_url',
          mimeType: 'image/jpeg',
          sizeBytes: 0,
          sha256: sha256Hex(nextAvatarRaw),
          referenceKey: `avatar:${user.id}`,
          status: 'active',
          createdAt: now,
        });
      }
      // 2. Queue obsolete asset for safe cleanup
      if (oldAvatar) {
        const job = queueAssetReplacementCleanup(db, user.id, oldAvatar, 'avatar', 'asset_replaced');
        if (job) cleanupResults.push(job);
      }
    }

    if (nextBannerRaw !== undefined && nextBannerRaw !== user.bannerUrl) {
      const oldBanner = user.bannerUrl;
      user.bannerUrl = nextBannerRaw;
      if (nextBannerRaw) {
        db.mediaAssets.push({
          id: `ast_${crypto.randomBytes(6).toString('hex')}`,
          ownerId: user.id,
          category: 'images',
          kind: 'banner',
          url: nextBannerRaw,
          provider: nextBannerRaw.startsWith('/uploads/') ? 'local_beta' : 'external_url',
          mimeType: 'image/jpeg',
          sizeBytes: 0,
          sha256: sha256Hex(nextBannerRaw),
          referenceKey: `banner:${user.id}`,
          status: 'active',
          createdAt: now,
        });
      }
      if (oldBanner) {
        const job = queueAssetReplacementCleanup(db, user.id, oldBanner, 'banner', 'asset_replaced');
        if (job) cleanupResults.push(job);
      }
    }

    saveDb(db);
    res.json({ user: toPrivateAccount(db, user), cleanupJobs: cleanupResults });
  });

  router.post('/profile/clear-recommendations', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const db = req.db!;
    req.currentUser!.recommendationHistoryCount = 0;
    saveDb(db);
    res.json({ user: toPrivateAccount(db, req.currentUser!) });
  });

  router.post('/users/:id/follow', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const db = req.db!;
    const targetId = String(req.params.id);
    if (targetId === req.currentUser!.id) {
      res.status(400).json({ error: 'Cannot follow your own account.' });
      return;
    }
    const existingIdx = db.follows.findIndex(
      (f) => f.followerId === req.currentUser!.id && f.followingId === targetId,
    );
    let following = false;
    if (existingIdx >= 0) {
      db.follows.splice(existingIdx, 1);
    } else {
      db.follows.push({ followerId: req.currentUser!.id, followingId: targetId });
      following = true;
    }
    saveDb(db);
    res.json({ following });
  });

  router.post('/users/:id/block', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const db = req.db!;
    const user = req.currentUser!;
    const targetId = String(req.params.id);
    if (targetId === user.id) {
      res.status(400).json({ error: 'Cannot block your own account.' });
      return;
    }
    const idx = user.blockedUserIds.indexOf(targetId);
    if (idx >= 0) {
      user.blockedUserIds.splice(idx, 1);
    } else {
      user.blockedUserIds.push(targetId);
    }
    saveDb(db);
    res.json({ blocked: idx === -1, user: toPrivateAccount(db, user) });
  });

  router.post('/users/:id/mute', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const db = req.db!;
    const user = req.currentUser!;
    const targetId = String(req.params.id);
    const idx = user.mutedUserIds.indexOf(targetId);
    if (idx >= 0) {
      user.mutedUserIds.splice(idx, 1);
    } else {
      user.mutedUserIds.push(targetId);
    }
    saveDb(db);
    res.json({ muted: idx === -1, user: toPrivateAccount(db, user) });
  });

  router.get('/profile/safety-lists', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const db = req.db!;
    const user = req.currentUser!;
    const blocked = user.blockedUserIds
      .map((id) => db.users.find((u) => u.id === id))
      .filter((u): u is StoredUser => Boolean(u))
      .map((u) => toPublicUser(db, u));
    const muted = user.mutedUserIds
      .map((id) => db.users.find((u) => u.id === id))
      .filter((u): u is StoredUser => Boolean(u))
      .map((u) => toPublicUser(db, u));
    res.json({ blocked, muted });
  });

  // ==========================================================================
  // STORAGE POOL INSIGHTS & CREATOR BETA GATE
  // ==========================================================================
  router.get('/storage/summary', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const db = req.db!;
    const user = req.currentUser!;
    const insights = computeAccountStorageInsights({
      ownerId: user.id,
      customQuotaBytes: user.storageQuotaBytes,
      defaultQuotaBytes: DEFAULT_ACCOUNT_QUOTA_BYTES,
      assets: db.mediaAssets,
      videos: db.videos,
    });
    res.json({ insights });
  });

  router.post('/creator/apply', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const db = req.db!;
    const user = req.currentUser!;
    if (user.creatorStatus === 'approved') {
      res.status(400).json({ error: 'Your account is already an approved creator.' });
      return;
    }
    const portfolioNote = String(req.body?.portfolioNote || '').trim();
    const contentFocus = String(req.body?.contentFocus || '').trim();
    if (portfolioNote.length < 10 || contentFocus.length < 2) {
      res.status(400).json({ error: 'Please describe your content focus and sample work (min 10 chars).' });
      return;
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
    saveDb(db);
    res.status(201).json({ user: toPrivateAccount(db, user) });
  });

  // ==========================================================================
  // VIDEO FEED, UPLOAD GUARD, QUOTA ENFORCEMENT, ARCHIVAL & INTERACTIONS
  // ==========================================================================
  router.get('/feed', (req: AuthenticatedRequest, res: Response) => {
    const db = req.db!;
    const tab = String(req.query.tab || 'for_you');
    const search = String(req.query.q || '').trim().toLowerCase();
    const viewer = req.currentUser;

    const blockedAndMuted = new Set([
      ...(viewer?.blockedUserIds || []),
      ...(viewer?.mutedUserIds || []),
    ]);

    let items = db.videos.filter((v) => {
      if (v.processingStatus !== 'ready') return false;
      if (v.isArchived) return false;
      const creator = db.users.find((u) => u.id === v.creatorId);
      if (isUserHiddenPublicly(creator)) return false;
      if (blockedAndMuted.has(v.creatorId)) return false;
      return true;
    });

    items = items.filter((v) => {
      if (v.visibility === 'draft' || v.visibility === 'unlisted') {
        return viewer?.id === v.creatorId;
      }
      if (v.visibility === 'creator_beta') {
        return Boolean(viewer);
      }
      return true;
    });

    if (tab === 'following') {
      if (!viewer) {
        items = [];
      } else {
        const followingIds = new Set(db.follows.filter((f) => f.followerId === viewer.id).map((f) => f.followingId));
        items = items.filter((v) => followingIds.has(v.creatorId) || v.creatorId === viewer.id);
      }
    }

    if (search) {
      items = items.filter(
        (v) =>
          v.title.toLowerCase().includes(search) ||
          v.caption.toLowerCase().includes(search) ||
          v.creatorUsername.toLowerCase().includes(search) ||
          v.hashtags.some((h) => h.toLowerCase().includes(search)),
      );
    }

    const excludeIdsParam = String(req.query.excludeIds || '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, 100);
    const deprioritizeTagsParam = String(req.query.deprioritizeTags || '')
      .split(',')
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean)
      .slice(0, 50);

    items = filterAndRankFeedVideos(items, {
      notInterestedVideoIds: [...(viewer?.notInterestedVideoIds || []), ...excludeIdsParam],
      notInterestedTags: [...(viewer?.notInterestedTags || []), ...deprioritizeTagsParam],
    });

    res.json({
      videos: items.map((v) => enrichVideo(db, v, viewer)),
      creatorBetaOnlyMode: db.config.creatorBetaOnlyMode,
      publicViewerFeedEnabled: db.config.publicViewerFeedEnabled,
    });
  });

  router.post(
    '/videos/upload',
    requireAuth,
    requireApprovedCreator,
    upload.single('videoFile'),
    (req: AuthenticatedRequest, res: Response) => {
      const db = req.db!;
      const user = req.currentUser!;
      if (db.config.disabledFeatures.uploads) {
        res.status(503).json({ error: 'Video uploads are temporarily paused for maintenance.' });
        return;
      }
      if (!checkRateLimit(`upload:${user.id}`, 12, 60_000)) {
        res.status(429).json({ error: 'Upload rate limit reached. Please wait a minute.' });
        return;
      }
      if (!req.file) {
        res.status(400).json({ error: 'Please select a video file (.mp4 or .webm) to upload.' });
        return;
      }

      const maxFileSize = 50 * 1024 * 1024;
      const guard = validateUploadSignature(
        new Uint8Array(req.file.buffer),
        req.file.mimetype,
        'video',
        maxFileSize,
      );

      const accountInsights = computeAccountStorageInsights({
        ownerId: user.id,
        customQuotaBytes: user.storageQuotaBytes,
        defaultQuotaBytes: DEFAULT_ACCOUNT_QUOTA_BYTES,
        assets: db.mediaAssets,
        videos: db.videos,
      });

      if (!guard.ok) {
        const failureReason = classifyUploadFailureReason({
          fileSizeBytes: req.file.size,
          maxFileBytes: maxFileSize,
          accountUsedBytes: accountInsights.usedBytes,
          accountQuotaBytes: accountInsights.accountQuotaBytes,
          serverUsedBytes: db.config.storageUsedBytes,
          serverQuotaBytes: db.config.storageQuotaBytes,
          guardReason: guard.reason,
        });
        addAuditLog(db, user.id, user.username, 'UPLOAD_GUARD_BLOCKED', 'upload', req.file.originalname, failureReason);
        saveDb(db);
        res.status(400).json({ error: failureReason });
        return;
      }

      if (accountInsights.usedBytes + req.file.size > accountInsights.accountQuotaBytes) {
        const reason = classifyUploadFailureReason({
          fileSizeBytes: req.file.size,
          maxFileBytes: maxFileSize,
          accountUsedBytes: accountInsights.usedBytes,
          accountQuotaBytes: accountInsights.accountQuotaBytes,
          serverUsedBytes: db.config.storageUsedBytes,
          serverQuotaBytes: db.config.storageQuotaBytes,
        });
        res.status(507).json({ error: reason });
        return;
      }

      if (db.config.storageUsedBytes + req.file.size > db.config.storageQuotaBytes) {
        const reason = classifyUploadFailureReason({
          fileSizeBytes: req.file.size,
          maxFileBytes: maxFileSize,
          accountUsedBytes: accountInsights.usedBytes,
          accountQuotaBytes: accountInsights.accountQuotaBytes,
          serverUsedBytes: db.config.storageUsedBytes,
          serverQuotaBytes: db.config.storageQuotaBytes,
        });
        res.status(507).json({ error: reason });
        return;
      }

      const title = String(req.body?.title || '').trim();
      const caption = String(req.body?.caption || '').trim();
      const soundTitle = String(req.body?.soundTitle || 'Original Audio').trim();
      const textOverlay = String(req.body?.textOverlay || '').trim().slice(0, 90);
      const hashtagsRaw = String(req.body?.hashtags || '');
      const hashtags = hashtagsRaw
        .split(/[\s,]+/)
        .map((t) => t.replace(/^#/, '').trim().toLowerCase())
        .filter(Boolean)
        .slice(0, 8);
      const visibility = ['public', 'creator_beta', 'unlisted', 'draft'].includes(req.body?.visibility)
        ? req.body.visibility
        : 'public';
      const trimStartSec = Math.max(0, Number(req.body?.trimStartSec) || 0);
      const trimEndSec = Math.max(trimStartSec + 1, Number(req.body?.trimEndSec) || 15);
      const durationSec = Math.max(1, Number(req.body?.durationSec) || trimEndSec);

      if (!title) {
        res.status(400).json({ error: 'Video title is required.' });
        return;
      }

      const contentHash = sha256Hex(req.file.buffer);
      const duplicates = findDuplicateAssetsForOwner(db.mediaAssets, user.id, contentHash);

      const ext = guard.detectedType === 'webm' ? 'webm' : 'mp4';
      const filename = `hoppic_${Date.now()}_${crypto.randomBytes(5).toString('hex')}.${ext}`;
      const diskPath = path.join(UPLOADS_DIR, filename);
      fs.writeFileSync(diskPath, req.file.buffer);

      const videoUrl = `/uploads/${filename}`;
      const videoId = `vid_${crypto.randomBytes(8).toString('hex')}`;
      const now = new Date().toISOString();

      const requestedRights: RightsBasis =
        req.body?.rightsBasis === 'creator_licensed' || req.body?.rightsBasis === 'authorised_embed'
          ? req.body.rightsBasis
          : 'original_creator';
      const sanitizedExternalUrl =
        requestedRights === 'authorised_embed' ? sanitizeExternalHttpUrl(req.body?.externalSourceUrl) : null;
      const allowDownloads =
        requestedRights === 'authorised_embed' ? false : req.body?.allowDownloads !== 'false';
      const watermarkIncludeCreator = req.body?.watermarkIncludeCreator !== 'false';

      const parsedExternal = sanitizedExternalUrl ? parseExternalSocialVideo(sanitizedExternalUrl) : null;
      const newVideo: VideoRecord = {
        id: videoId,
        creatorId: user.id,
        creatorUsername: user.username,
        creatorDisplayName: user.displayName,
        creatorAvatarUrl: user.avatarUrl || '',
        title,
        caption,
        hashtags,
        soundTitle,
        soundPermittedReuse: req.body?.soundPermittedReuse !== 'false',
        videoUrl,
        posterUrl: '',
        mimeType: ext === 'webm' ? 'video/webm' : 'video/mp4',
        fileSizeBytes: req.file.size,
        contentHash,
        durationSec,
        trimStartSec,
        trimEndSec,
        textOverlay,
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
        allowComments: ['everyone', 'followers', 'off'].includes(req.body?.allowComments)
          ? req.body.allowComments
          : 'everyone',
        allowDownloads,
        watermarkIncludeCreator,
        isFeatured: false,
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
        provider: 'local_beta',
        mimeType: newVideo.mimeType,
        sizeBytes: req.file.size,
        sha256: contentHash,
        referenceKey: `video:${videoId}`,
        status: 'active',
        createdAt: now,
      };

      db.videos.unshift(newVideo);
      db.mediaAssets.unshift(assetRecord);
      addAuditLog(
        db,
        user.id,
        user.username,
        'VIDEO_UPLOADED',
        'video',
        newVideo.id,
        `Uploaded ${ext.toUpperCase()} (${Math.round(req.file.size / 1024)} KB)`,
      );
      saveDb(db);

      res.status(201).json({
        video: enrichVideo(db, newVideo, user),
        duplicateHashDetected: duplicates.length > 0,
      });
    },
  );

  router.post(
    '/videos/external-inspect',
    requireAuth,
    requireApprovedCreator,
    async (req: AuthenticatedRequest, res: Response) => {
      const user = req.currentUser!;
      if (!checkRateLimit(`ext_inspect:${user.id}`, 25, 60_000)) {
        res.status(429).json({ error: 'Too many URL lookups. Please wait a minute.' });
        return;
      }
      const rawUrl = String(req.body?.url || '').trim();
      const metadata = await inspectExternalVideoSource(rawUrl);
      if (!metadata) {
        res.status(400).json({
          error: 'Enter a valid public HTTPS video link (YouTube, TikTok, Vimeo, Instagram, Dailymotion, or direct MP4/WebM).',
        });
        return;
      }
      res.json({ metadata });
    },
  );

  router.post(
    '/videos/external',
    requireAuth,
    requireApprovedCreator,
    async (req: AuthenticatedRequest, res: Response) => {
      const db = req.db!;
      const user = req.currentUser!;
      if (db.config.disabledFeatures.uploads) {
        res.status(503).json({ error: 'Video publishing is temporarily paused for maintenance.' });
        return;
      }
      if (!checkRateLimit(`upload:${user.id}`, 15, 60_000)) {
        res.status(429).json({ error: 'Publishing rate limit reached. Please wait a minute.' });
        return;
      }

      const rawUrl = String(req.body?.externalSourceUrl || '').trim();
      const parsed = parseExternalSocialVideo(rawUrl);
      if (!parsed.valid || !parsed.sourceUrl) {
        res.status(400).json({
          error: 'Enter a valid public HTTPS video URL from an external social media app or direct MP4/WebM.',
        });
        return;
      }

      let inspectedTitle = String(req.body?.title || '').trim().slice(0, 120);
      let posterUrl = sanitizeExternalHttpUrl(req.body?.posterUrl) || parsed.fallbackPosterUrl || '';
      let directVideoUrl = sanitizeExternalHttpUrl(req.body?.directVideoUrl) || parsed.directVideoUrl || '';
      let embedUrl = parsed.embedUrl;
      let playbackMode = parsed.playbackMode;
      let platformName = String(req.body?.platformName || '').trim().slice(0, 40) || parsed.platformName;
      let creatorHandle = String(req.body?.creatorHandle || '').trim().slice(0, 60);
      let durationSec = Math.max(1, Number(req.body?.durationSec) || 30);

      // Ensure exact social media app title & upgraded playback metadata are always pulled when missing
      if (!inspectedTitle || !posterUrl || (!directVideoUrl && !embedUrl)) {
        const metadata = await inspectExternalVideoSource(parsed.sourceUrl);
        if (metadata) {
          if (!inspectedTitle) inspectedTitle = metadata.originalTitle;
          if (!posterUrl) posterUrl = metadata.posterUrl;
          if (!directVideoUrl && metadata.directVideoUrl) {
            directVideoUrl = metadata.directVideoUrl;
          }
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
      const caption = String(req.body?.caption || '').trim().slice(0, 500);
      const textOverlay = String(req.body?.textOverlay || '').trim().slice(0, 90);
      const soundTitle = String(
        req.body?.soundTitle || (creatorHandle ? `${platformName} · ${creatorHandle}` : `${platformName} Audio`),
      )
        .trim()
        .slice(0, 90);
      const hashtagsRaw = String(req.body?.hashtags || '');
      const hashtags = hashtagsRaw
        .split(/[\s,]+/)
        .map((t) => t.replace(/^#/, '').trim().toLowerCase())
        .filter(Boolean)
        .slice(0, 8);
      const visibility = ['public', 'creator_beta', 'unlisted', 'draft'].includes(req.body?.visibility)
        ? req.body.visibility
        : 'public';
      const allowComments = ['everyone', 'followers', 'off'].includes(req.body?.allowComments)
        ? req.body.allowComments
        : 'everyone';

      const videoId = `vid_${crypto.randomBytes(8).toString('hex')}`;
      const now = new Date().toISOString();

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
        visibility,
        processingStatus: 'ready',
        rightsBasis: 'authorised_embed',
        sourceAttribution: creatorHandle
          ? `External · ${platformName} (${creatorHandle})`
          : `External · ${platformName}`,
        externalSourceUrl: parsed.sourceUrl,
        externalPlatform: platformName,
        externalEmbedUrl: embedUrl,
        playbackMode,
        allowComments,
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
        createdAt: now,
      };

      db.videos.unshift(newVideo);
      addAuditLog(
        db,
        user.id,
        user.username,
        'VIDEO_EXTERNAL_IMPORTED',
        'video',
        newVideo.id,
        `Published External (${platformName}) "${finalTitle}" [${playbackMode}]`,
      );
      saveDb(db);

      res.status(201).json({
        video: enrichVideo(db, newVideo, user),
      });
    },
  );

  router.post('/videos/:id/archive', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const db = req.db!;
    const video = db.videos.find((v) => v.id === req.params.id);
    if (!video) {
      res.status(404).json({ error: 'Video not found.' });
      return;
    }
    if (video.creatorId !== req.currentUser!.id && req.currentUser!.role !== 'founder') {
      res.status(403).json({ error: 'Only the creator can archive or restore their video.' });
      return;
    }
    video.isArchived = !video.isArchived;
    video.archivedAt = video.isArchived ? new Date().toISOString() : null;
    addAuditLog(
      db,
      req.currentUser!.id,
      req.currentUser!.username,
      video.isArchived ? 'VIDEO_ARCHIVED' : 'VIDEO_RESTORED',
      'video',
      video.id,
      `${video.isArchived ? 'Archived' : 'Restored'} "${video.title}" (discovery visibility updated).`,
    );
    saveDb(db);
    res.json({ video: enrichVideo(db, video, req.currentUser) });
  });

  router.patch('/videos/:id', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const db = req.db!;
    const video = db.videos.find((v) => v.id === req.params.id);
    if (!video) {
      res.status(404).json({ error: 'Video not found.' });
      return;
    }
    if (video.creatorId !== req.currentUser!.id && req.currentUser!.role !== 'founder') {
      res.status(403).json({ error: 'You can only edit your own videos.' });
      return;
    }
    if (typeof req.body?.title === 'string' && req.body.title.trim()) video.title = req.body.title.trim().slice(0, 120);
    if (typeof req.body?.caption === 'string') video.caption = req.body.caption.trim().slice(0, 500);
    if (typeof req.body?.textOverlay === 'string') video.textOverlay = req.body.textOverlay.trim().slice(0, 90);
    if (['public', 'creator_beta', 'unlisted', 'draft'].includes(req.body?.visibility)) {
      video.visibility = req.body.visibility;
    }
    if (['everyone', 'followers', 'off'].includes(req.body?.allowComments)) {
      video.allowComments = req.body.allowComments;
    }
    if (typeof req.body?.allowDownloads === 'boolean') {
      video.allowDownloads = video.rightsBasis === 'authorised_embed' ? false : req.body.allowDownloads;
    }
    if (typeof req.body?.watermarkIncludeCreator === 'boolean') {
      video.watermarkIncludeCreator = req.body.watermarkIncludeCreator;
    }
    if (typeof req.body?.isFeatured === 'boolean') video.isFeatured = req.body.isFeatured;
    saveDb(db);
    res.json({ video: enrichVideo(db, video, req.currentUser) });
  });

  router.get('/videos/:id/download', (req: AuthenticatedRequest, res: Response) => {
    const db = req.db!;
    const viewer = req.currentUser;
    const video = db.videos.find((v) => v.id === req.params.id);
    if (!video) {
      res.status(404).json({ error: 'Video not found.' });
      return;
    }
    const creator = db.users.find((u) => u.id === video.creatorId);
    const isOwner = Boolean(viewer && viewer.id === video.creatorId);
    if (!isOwner && isUserHiddenPublicly(creator)) {
      res.status(404).json({ error: 'Video not available.' });
      return;
    }
    if (!isOwner && video.isArchived) {
      res.status(403).json({ error: 'Archived videos cannot be downloaded.' });
      return;
    }
    if (!isOwner && viewer?.blockedUserIds.includes(video.creatorId)) {
      res.status(403).json({ error: 'Video unavailable due to account block settings.' });
      return;
    }
    if (video.visibility === 'creator_beta' && !viewer) {
      res.status(401).json({ error: 'Sign in required to download this video.' });
      return;
    }

    const policy = canDownloadHopPicVideo(video, viewer?.id || null);
    if (!policy.allowed) {
      res.status(403).json({ error: policy.reason || 'Downloads are disabled for this video.' });
      return;
    }

    if (!video.videoUrl.startsWith('/uploads/')) {
      res.status(400).json({ error: 'Local HopPic media file is required for direct download.' });
      return;
    }

    const safeFileName = path.basename(video.videoUrl);
    const resolvedPath = path.resolve(UPLOADS_DIR, safeFileName);
    if (!resolvedPath.startsWith(UPLOADS_DIR + path.sep) || !fs.existsSync(resolvedPath)) {
      res.status(404).json({ error: 'Video file not found on server.' });
      return;
    }

    video.downloadsCount = (video.downloadsCount || 0) + 1;
    saveDb(db);

    const ext = video.mimeType === 'video/webm' ? 'webm' : 'mp4';
    const slugTitle = video.title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 40) || 'hoppic-video';
    const downloadName = `${slugTitle}-hoppic-${video.creatorUsername}.${ext}`;
    const stat = fs.statSync(resolvedPath);

    res.setHeader('Content-Type', video.mimeType || 'video/mp4');
    res.setHeader('Content-Length', String(stat.size));
    res.setHeader('Content-Disposition', `attachment; filename="${downloadName}"`);
    res.setHeader('X-HopPic-Watermark', formatDownloadWatermarkLabel(video));
    res.setHeader('Cache-Control', 'no-store');
    res.sendFile(resolvedPath);
  });

  router.post('/videos/:id/not-interested', (req: AuthenticatedRequest, res: Response) => {
    const db = req.db!;
    const video = db.videos.find((v) => v.id === req.params.id);
    if (!video) {
      res.status(404).json({ error: 'Video not found.' });
      return;
    }

    if (req.currentUser) {
      const user = req.currentUser;
      if (!Array.isArray(user.notInterestedVideoIds)) user.notInterestedVideoIds = [];
      if (!Array.isArray(user.notInterestedTags)) user.notInterestedTags = [];
      if (!user.notInterestedVideoIds.includes(video.id)) {
        user.notInterestedVideoIds.unshift(video.id);
        if (user.notInterestedVideoIds.length > 200) user.notInterestedVideoIds.length = 200;
      }
      for (const tag of video.hashtags) {
        const clean = tag.trim().toLowerCase();
        if (clean && !user.notInterestedTags.includes(clean)) {
          user.notInterestedTags.unshift(clean);
        }
      }
      if (user.notInterestedTags.length > 60) user.notInterestedTags.length = 60;
      saveDb(db);
    }

    res.json({
      ok: true,
      hiddenVideoId: video.id,
      hiddenTags: video.hashtags,
    });
  });

  router.delete('/videos/:id', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const db = req.db!;
    const idx = db.videos.findIndex((v) => v.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'Video not found.' });
      return;
    }
    const video = db.videos[idx];
    if (video.creatorId !== req.currentUser!.id && !canPerformModerationEnforcement(req.currentUser!.role)) {
      res.status(403).json({ error: 'Forbidden.' });
      return;
    }
    db.videos.splice(idx, 1);
    db.comments = db.comments.filter((c) => c.videoId !== video.id);
    if (video.videoUrl) {
      queueAssetReplacementCleanup(db, video.creatorId, video.videoUrl, 'video', 'orphaned');
    }
    addAuditLog(db, req.currentUser!.id, req.currentUser!.username, 'VIDEO_DELETED', 'video', video.id, `Deleted video "${video.title}"`);
    saveDb(db);
    res.json({ ok: true });
  });

  router.post('/videos/:id/view', (req: AuthenticatedRequest, res: Response) => {
    const db = req.db!;
    const video = db.videos.find((v) => v.id === req.params.id);
    if (!video) {
      res.status(404).json({ error: 'Video not found.' });
      return;
    }
    video.viewsCount += 1;
    if (req.currentUser) {
      req.currentUser.recommendationHistoryCount += 1;
    }
    saveDb(db);
    res.json({ viewsCount: video.viewsCount });
  });

  router.post('/videos/:id/like', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const db = req.db!;
    const video = db.videos.find((v) => v.id === req.params.id);
    if (!video) {
      res.status(404).json({ error: 'Video not found.' });
      return;
    }
    const idx = db.videoLikes.findIndex((l) => l.videoId === video.id && l.userId === req.currentUser!.id);
    if (idx >= 0) db.videoLikes.splice(idx, 1);
    else db.videoLikes.push({ userId: req.currentUser!.id, videoId: video.id });
    saveDb(db);
    res.json({ video: enrichVideo(db, video, req.currentUser) });
  });

  router.post('/videos/:id/save', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const db = req.db!;
    const video = db.videos.find((v) => v.id === req.params.id);
    if (!video) {
      res.status(404).json({ error: 'Video not found.' });
      return;
    }
    const idx = db.videoSaves.findIndex((s) => s.videoId === video.id && s.userId === req.currentUser!.id);
    if (idx >= 0) db.videoSaves.splice(idx, 1);
    else db.videoSaves.push({ userId: req.currentUser!.id, videoId: video.id, collection: 'Saved' });
    saveDb(db);
    res.json({ video: enrichVideo(db, video, req.currentUser) });
  });

  router.post('/videos/:id/repost', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const db = req.db!;
    const video = db.videos.find((v) => v.id === req.params.id);
    if (!video) {
      res.status(404).json({ error: 'Video not found.' });
      return;
    }
    const idx = db.videoReposts.findIndex((r) => r.videoId === video.id && r.userId === req.currentUser!.id);
    if (idx >= 0) db.videoReposts.splice(idx, 1);
    else db.videoReposts.push({ userId: req.currentUser!.id, videoId: video.id });
    saveDb(db);
    res.json({ video: enrichVideo(db, video, req.currentUser) });
  });

  // ==========================================================================
  // CONVERSATION (COMMENTS) — IMAGE ATTACHMENTS ONLY, SECRET SEND WARNING
  // ==========================================================================
  router.get('/videos/:id/comments', (req: AuthenticatedRequest, res: Response) => {
    const db = req.db!;
    const viewer = req.currentUser;
    const list = db.comments
      .filter((c) => c.videoId === req.params.id)
      .map((c) => ({
        ...c,
        likesCount: db.commentLikes.filter((l) => l.commentId === c.id).length,
        viewerHasLiked: viewer ? db.commentLikes.some((l) => l.commentId === c.id && l.userId === viewer.id) : false,
      }));
    res.json({ comments: list });
  });

  router.post('/videos/:id/comments', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const db = req.db!;
    if (db.config.disabledFeatures.comments) {
      res.status(503).json({ error: 'Comments are temporarily disabled by HopPic Shield maintenance.' });
      return;
    }
    const user = req.currentUser!;
    if (user.accountState === 'limited') {
      res.status(403).json({ error: 'Commenting is temporarily limited on this account.' });
      return;
    }
    const video = db.videos.find((v) => v.id === req.params.id);
    if (!video) {
      res.status(404).json({ error: 'Video not found.' });
      return;
    }
    if (video.allowComments === 'off') {
      res.status(403).json({ error: 'Creator has turned off comments for this video.' });
      return;
    }
    const body = String(req.body?.body || '').trim();
    const parentId = req.body?.parentId ? String(req.body.parentId) : null;
    const attachmentMime = req.body?.attachmentMime ? String(req.body.attachmentMime) : null;
    const imageAttachmentUrl = req.body?.imageAttachmentUrl ? String(req.body.imageAttachmentUrl) : null;
    const acknowledgeSecretWarning = req.body?.acknowledgeSecretWarning === true;

    if (!body || body.length > 600) {
      res.status(400).json({ error: 'Comment must be 1 to 600 characters.' });
      return;
    }
    if (!validateCommentAttachmentMime(attachmentMime)) {
      res.status(400).json({ error: 'GIF and video comments are not permitted. Only JPEG/PNG images are allowed.' });
      return;
    }

    const scan = scanForSecrets(body);
    if (scan.hasPotentialSecret && !acknowledgeSecretWarning) {
      res.status(409).json({
        secretWarning: true,
        findings: scan.findings,
        error: 'Possible credential or API key detected in your comment.',
      });
      return;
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
      imageAttachmentUrl,
      isCreatorPick: false,
      likesCount: 0,
      createdAt: new Date().toISOString(),
    };
    db.comments.unshift(comment);
    saveDb(db);
    res.status(201).json({ comment });
  });

  router.post('/comments/:id/like', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const db = req.db!;
    const comment = db.comments.find((c) => c.id === req.params.id);
    if (!comment) {
      res.status(404).json({ error: 'Comment not found.' });
      return;
    }
    const idx = db.commentLikes.findIndex((l) => l.commentId === comment.id && l.userId === req.currentUser!.id);
    if (idx >= 0) db.commentLikes.splice(idx, 1);
    else db.commentLikes.push({ userId: req.currentUser!.id, commentId: comment.id });
    saveDb(db);
    res.json({ ok: true });
  });

  router.post('/comments/:id/pin', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const db = req.db!;
    const comment = db.comments.find((c) => c.id === req.params.id);
    if (!comment) {
      res.status(404).json({ error: 'Comment not found.' });
      return;
    }
    const video = db.videos.find((v) => v.id === comment.videoId);
    if (!video || video.creatorId !== req.currentUser!.id) {
      res.status(403).json({ error: 'Only the video creator can pin Creator Picks.' });
      return;
    }
    if (!comment.isCreatorPick) {
      const pinnedCount = db.comments.filter((c) => c.videoId === video.id && c.isCreatorPick).length;
      if (pinnedCount >= 3) {
        res.status(400).json({ error: 'Maximum of 3 Creator Picks per video reached.' });
        return;
      }
      comment.isCreatorPick = true;
    } else {
      comment.isCreatorPick = false;
    }
    saveDb(db);
    res.json({ isCreatorPick: comment.isCreatorPick });
  });

  // ==========================================================================
  // GROUPS, AGE SAFETY & HYPE PROMO REDEMPTION
  // ==========================================================================
  router.get('/groups', (req: AuthenticatedRequest, res: Response) => {
    const db = req.db!;
    const viewer = req.currentUser;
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
    res.json({ groups, events });
  });

  router.post('/groups', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const db = req.db!;
    if (db.config.disabledFeatures.groups) {
      res.status(503).json({ error: 'Community creation is temporarily paused by HopPic Shield maintenance.' });
      return;
    }
    const user = req.currentUser!;
    const name = String(req.body?.name || '').trim();
    const description = String(req.body?.description || '').trim();
    const category = String(req.body?.category || 'General').trim();
    const ageCategory: AgeCategory = req.body?.ageCategory === 'adult' ? 'adult' : 'teen';

    if (name.length < 3 || name.length > 60) {
      res.status(400).json({ error: 'Group name must be 3 to 60 characters.' });
      return;
    }
    if (!canAccessGroupAgeCategory(user.ageCategory, ageCategory)) {
      res.status(403).json({ error: 'You are not eligible to create an 18+ community.' });
      return;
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
    saveDb(db);
    res.status(201).json({ group: { ...group, viewerJoined: true, viewerRole: 'Owner' } });
  });

  router.post('/groups/:id/events', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const db = req.db!;
    const user = req.currentUser!;
    const group = db.groups.find((g) => g.id === req.params.id);
    if (!group) {
      res.status(404).json({ error: 'Group not found.' });
      return;
    }
    const membership = db.groupMemberships.find((m) => m.groupId === group.id && m.userId === user.id);
    if (!membership || !['Owner', 'Admin', 'Moderator'].includes(membership.role)) {
      res.status(403).json({ error: 'Only group Owners, Admins, or Moderators can schedule events.' });
      return;
    }

    const title = String(req.body?.title || '').trim();
    const description = String(req.body?.description || '').trim();
    const category = String(req.body?.category || 'Meetup').trim();
    const durationMinutes = Math.max(15, Math.min(240, Number(req.body?.durationMinutes) || 45));

    if (title.length < 3 || title.length > 80) {
      res.status(400).json({ error: 'Event title must be 3 to 80 characters.' });
      return;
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
    saveDb(db);
    res.status(201).json({ event: ev });
  });

  router.post('/groups/:id/join', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const db = req.db!;
    const user = req.currentUser!;
    const group = db.groups.find((g) => g.id === req.params.id);
    if (!group) {
      res.status(404).json({ error: 'Group not found.' });
      return;
    }
    if (!canAccessGroupAgeCategory(user.ageCategory, group.ageCategory)) {
      res.status(403).json({ error: 'You are not eligible to join this community.' });
      return;
    }
    const existingIdx = db.groupMemberships.findIndex((m) => m.groupId === group.id && m.userId === user.id);
    if (existingIdx >= 0) {
      db.groupMemberships.splice(existingIdx, 1);
      saveDb(db);
      res.json({ joined: false });
      return;
    }
    db.groupMemberships.push({ groupId: group.id, userId: user.id, role: 'Member' });
    saveDb(db);
    res.json({ joined: true });
  });

  router.post('/groups/:id/events/:eventId/rsvp', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const db = req.db!;
    const user = req.currentUser!;
    const status = req.body?.status;
    if (!['going', 'interested', 'cant_attend'].includes(status)) {
      res.status(400).json({ error: 'Invalid RSVP status.' });
      return;
    }
    const existing = db.eventRsvps.find((r) => r.eventId === req.params.eventId && r.userId === user.id);
    if (existing) existing.status = status;
    else db.eventRsvps.push({ eventId: String(req.params.eventId), userId: user.id, status });
    saveDb(db);
    res.json({ ok: true });
  });

  router.post('/groups/:id/hype-redeem', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const db = req.db!;
    const user = req.currentUser!;
    const code = String(req.body?.code || '').trim().toUpperCase();
    const group = db.groups.find((g) => g.id === req.params.id);
    if (!group) {
      res.status(404).json({ error: 'Group not found.' });
      return;
    }
    const promo = db.hypePromos.find((p) => p.code === code && p.isActive);
    if (!promo) {
      res.status(404).json({ error: 'Invalid or inactive Hype promo code.' });
      return;
    }
    if (promo.redemptionsCount >= promo.maxRedemptions) {
      res.status(400).json({ error: 'Promo code has reached its redemption limit.' });
      return;
    }
    if (db.promoRedemptions.some((r) => r.promoId === promo.id && r.userId === user.id)) {
      res.status(400).json({ error: 'You have already redeemed this promo code.' });
      return;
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
    saveDb(db);
    res.json({ group });
  });

  // ==========================================================================
  // INBOX, DELETED-ACCOUNT CONTINUITY, UNSEND/DELETE & SECRET SEND WARNING
  // ==========================================================================
  router.get('/inbox', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const db = req.db!;
    const user = req.currentUser!;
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

    res.json({ threads, messages });
  });

  router.post('/inbox/threads', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const db = req.db!;
    const user = req.currentUser!;
    const username = String(req.body?.username || '').trim().replace(/^@/, '').toLowerCase();
    const target = db.users.find((u) => u.username.toLowerCase() === username && !isUserHiddenPublicly(u));
    if (!target) {
      res.status(404).json({ error: 'Active account with that username not found.' });
      return;
    }
    if (target.id === user.id) {
      res.status(400).json({ error: 'Cannot start a direct thread with yourself.' });
      return;
    }
    if (user.blockedUserIds.includes(target.id) || target.blockedUserIds.includes(user.id)) {
      res.status(403).json({ error: 'Messaging unavailable due to account block settings.' });
      return;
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
      saveDb(db);
    } else if (thread.clearedForUserIds?.includes(user.id)) {
      thread.clearedForUserIds = thread.clearedForUserIds.filter((id) => id !== user.id);
      saveDb(db);
    }
    res.status(201).json({ thread });
  });

  router.post('/inbox/threads/:id/messages', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const db = req.db!;
    const user = req.currentUser!;
    const thread = db.threads.find((t) => t.id === req.params.id);
    if (!thread) {
      res.status(404).json({ error: 'Conversation not found.' });
      return;
    }
    if (thread.isTrustSafetySystem) {
      res.status(403).json({
        error: 'HopPic Trust & Safety is an official system notice channel and cannot be replied to directly. Use Safety Centre for appeals.',
      });
      return;
    }
    if (!thread.participantIds.includes(user.id)) {
      res.status(403).json({ error: 'Forbidden.' });
      return;
    }
    const otherId = thread.participantIds.find((id) => id !== user.id);
    const otherUser = otherId ? db.users.find((u) => u.id === otherId) : undefined;
    if (!otherUser || Boolean(otherUser.deletionScheduledAt) || otherUser.displayName === 'Deleted account') {
      res.status(403).json({ error: 'Cannot send new messages to a deleted account.' });
      return;
    }
    const body = String(req.body?.body || '').trim();
    const acknowledgeSecretWarning = req.body?.acknowledgeSecretWarning === true;
    if (!body) {
      res.status(400).json({ error: 'Message cannot be empty.' });
      return;
    }
    const scan = scanForSecrets(body);
    if (scan.hasPotentialSecret && !acknowledgeSecretWarning) {
      res.status(409).json({
        secretWarning: true,
        findings: scan.findings,
        error: 'Possible credential detected in your message.',
      });
      return;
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
    saveDb(db);
    res.status(201).json({ message: msg });
  });

  router.post('/inbox/messages/:id/delete', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const db = req.db!;
    const user = req.currentUser!;
    const msg = db.messages.find((m) => m.id === req.params.id);
    if (!msg) {
      res.status(404).json({ error: 'Message not found.' });
      return;
    }
    if (msg.isSystemTrustSafety) {
      res.status(403).json({ error: 'Official Trust & Safety notices cannot be altered.' });
      return;
    }
    const mode = req.body?.mode === 'unsend' ? 'unsend' : 'self';
    if (mode === 'unsend') {
      if (msg.senderId !== user.id) {
        res.status(403).json({ error: 'You can only unsend your own messages.' });
        return;
      }
      msg.isDeletedForAll = true;
      msg.body = '';
    } else {
      if (!Array.isArray(msg.deletedForUserIds)) msg.deletedForUserIds = [];
      if (!msg.deletedForUserIds.includes(user.id)) msg.deletedForUserIds.push(user.id);
    }
    saveDb(db);
    res.json({ ok: true });
  });

  router.post('/inbox/threads/:id/clear', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const db = req.db!;
    const user = req.currentUser!;
    const thread = db.threads.find((t) => t.id === req.params.id && t.participantIds.includes(user.id));
    if (!thread || thread.isTrustSafetySystem) {
      res.status(400).json({ error: 'Cannot clear that thread.' });
      return;
    }
    if (!Array.isArray(thread.clearedForUserIds)) thread.clearedForUserIds = [];
    if (!thread.clearedForUserIds.includes(user.id)) {
      thread.clearedForUserIds.push(user.id);
    }
    for (const m of db.messages) {
      if (m.threadId === thread.id) {
        if (!Array.isArray(m.deletedForUserIds)) m.deletedForUserIds = [];
        if (!m.deletedForUserIds.includes(user.id)) m.deletedForUserIds.push(user.id);
      }
    }
    saveDb(db);
    res.json({ ok: true });
  });

  // ==========================================================================
  // SAFETY CENTRE (5-STAGE REPORTS, EVIDENCE, BLOCK/MUTE & APPEALS)
  // ==========================================================================
  router.get('/safety/reports', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const db = req.db!;
    const myReports = db.reports.filter((r) => r.reporterId === req.currentUser!.id);
    res.json({ reports: myReports });
  });

  router.post('/safety/reports', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const db = req.db!;
    const user = req.currentUser!;
    if (!checkRateLimit(`report:${user.id}`, 10, 10 * 60_000)) {
      res.status(429).json({ error: 'Report rate limit reached to prevent report spam. Please wait a few minutes.' });
      return;
    }

    const targetType = req.body?.targetType;
    const targetId = String(req.body?.targetId || '').trim();
    const targetLabel = String(req.body?.targetLabel || targetId).trim();
    const category: ReportCategory = [
      'harassment',
      'spam_abuse',
      'scam_fraud',
      'impersonation',
      'copyright_ip',
      'minor_safety',
      'adult_sensitive',
      'self_harm',
      'other',
    ].includes(req.body?.category)
      ? req.body.category
      : 'other';
    const reason = String(req.body?.reason || '').trim();
    const details = String(req.body?.details || '').trim();
    const evidenceNote = String(req.body?.evidenceNote || '').trim();
    const isAdultSensitive = Boolean(req.body?.isAdultSensitive) || category === 'adult_sensitive' || category === 'minor_safety';
    const blockOrMuteMode = req.body?.blockOrMuteMode;

    if (
      !['video', 'comment', 'user', 'avatar', 'bio', 'message', 'group', 'group_message', 'livestream'].includes(targetType) ||
      !targetId ||
      !reason
    ) {
      res.status(400).json({ error: 'Report target and reason are required.' });
      return;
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
      targetType,
      targetId,
      targetLabel,
      category,
      reason,
      details,
      evidenceNote,
      videoTimestampSec: req.body?.videoTimestampSec ? Number(req.body.videoTimestampSec) : null,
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
    saveDb(db);
    res.status(201).json({ report, user: toPrivateAccount(db, user) });
  });

  router.post('/safety/reports/:id/appeal', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const db = req.db!;
    const report = db.reports.find((r) => r.id === req.params.id && r.reporterId === req.currentUser!.id);
    if (!report) {
      res.status(404).json({ error: 'Report not found.' });
      return;
    }
    const appealNote = String(req.body?.appealNote || '').trim();
    if (!appealNote) {
      res.status(400).json({ error: 'Appeal details are required.' });
      return;
    }
    report.appealNote = appealNote;
    report.status = 'Escalated to Moderation';
    report.updatedAt = new Date().toISOString();
    addAuditLog(db, req.currentUser!.id, req.currentUser!.username, 'REPORT_APPEALED', 'report', report.id, 'User submitted decision appeal for independent moderation review.');
    saveDb(db);
    res.json({ report });
  });

  // ==========================================================================
  // TRIAGE INBOX, MODERATION CONSOLE, TEAMS/BADGES, STORAGE CENTRE & SHIELD
  // ==========================================================================
  router.get('/admin/overview', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const db = req.db!;
    const user = req.currentUser!;
    if (!isStaffOrFounder(user.role)) {
      res.status(403).json({ error: 'Staff, Triage, or Founder role required.' });
      return;
    }

    const visibleReports = db.reports.filter((r) => canTriageQueueItem(user.role, r.isAdultSensitive));
    const isModOrFounder = canPerformModerationEnforcement(user.role);
    const isFounder = user.role === 'founder';

    res.json({
      role: user.role,
      canModerate: isModOrFounder,
      isFounder,
      config: db.config,
      reports: visibleReports,
      creatorApplications: isModOrFounder ? db.creatorApplications : [],
      users: isModOrFounder ? db.users.map((u) => toPublicUser(db, u)) : [],
      auditLogs: isModOrFounder ? db.auditLogs.slice(0, 60) : [],
      founderPromos: canManageFounderPromos(user.role) ? db.hypePromos : null,
      founderPromoRedemptions: canManageFounderPromos(user.role) ? db.promoRedemptions : null,
      storageCentre: isFounder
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

  router.post('/admin/creator-applications/:id/review', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const db = req.db!;
    const actor = req.currentUser!;
    if (!canPerformModerationEnforcement(actor.role)) {
      res.status(403).json({ error: 'Only Founder or Moderators can approve creator applications. Triage cannot approve.' });
      return;
    }
    const app = db.creatorApplications.find((a) => a.id === req.params.id);
    if (!app) {
      res.status(404).json({ error: 'Application not found.' });
      return;
    }
    const decision = req.body?.decision === 'approved' ? 'approved' : 'revoked';
    app.status = decision;
    app.reviewedBy = actor.username;
    app.reviewNote = String(req.body?.note || '');
    app.updatedAt = new Date().toISOString();

    const applicant = db.users.find((u) => u.id === app.userId);
    if (applicant) {
      applicant.creatorStatus = decision;
      if (decision === 'approved' && applicant.role === 'standard') {
        applicant.role = 'approved_creator';
      } else if (decision === 'revoked' && applicant.role === 'approved_creator') {
        applicant.role = 'standard';
      }
    }
    addAuditLog(db, actor.id, actor.username, `CREATOR_${decision.toUpperCase()}`, 'user', app.userId, `Set creator status for @${app.username} to ${decision}.`);
    saveDb(db);
    res.json({ application: app });
  });

  router.post('/admin/reports/:id/update', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const db = req.db!;
    const actor = req.currentUser!;
    if (!isStaffOrFounder(actor.role)) {
      res.status(403).json({ error: 'Forbidden.' });
      return;
    }
    const report = db.reports.find((r) => r.id === req.params.id);
    if (!report || !canTriageQueueItem(actor.role, report.isAdultSensitive)) {
      res.status(404).json({ error: 'Report not found or restricted from your queue.' });
      return;
    }

    const status = req.body?.status as ReportStatus | undefined;
    if (status) {
      if (!REPORT_STATUS_WORKFLOW.includes(status) || !canRoleSetReportStatus(actor.role, status)) {
        res.status(403).json({
          error: 'Your role cannot assign that decision status. Triage must escalate enforcement decisions to Moderation.',
        });
        return;
      }

      if (report.appealNote && ['Decision Made', 'Closed'].includes(status)) {
        if (!canReviewAppealDecision({ actorId: actor.id, actorRole: actor.role, originalReviewerId: report.originalReviewerId })) {
          res.status(403).json({
            error: 'Appeals must be reviewed by a different authorised moderator than the original decision maker.',
          });
          return;
        }
        report.appealReviewerId = actor.id;
      } else if (status === 'Decision Made' || status === 'Closed') {
        if (!report.originalReviewerId) {
          report.originalReviewerId = actor.id;
        }
      }

      report.status = status;
    }

    if (typeof req.body?.resolutionNote === 'string') {
      report.resolutionNote = req.body.resolutionNote.trim();
    }
    if (typeof req.body?.internalNote === 'string' && req.body.internalNote.trim()) {
      report.internalNotes.push({
        id: `nte_${crypto.randomBytes(4).toString('hex')}`,
        authorUsername: actor.username,
        note: req.body.internalNote.trim(),
        createdAt: new Date().toISOString(),
      });
    }
    report.assignedReviewerId = actor.id;
    report.updatedAt = new Date().toISOString();
    addAuditLog(db, actor.id, actor.username, 'REPORT_UPDATED', 'report', report.id, `Updated report status to ${report.status}.`);
    saveDb(db);
    res.json({ report });
  });

  router.post('/admin/users/:id/restrict', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const db = req.db!;
    const actor = req.currentUser!;
    if (!canPerformModerationEnforcement(actor.role)) {
      res.status(403).json({ error: 'Moderator or Founder role required. Triage has no ban or suspension powers.' });
      return;
    }
    const target = db.users.find((u) => u.id === req.params.id);
    if (!target || target.role === 'founder') {
      res.status(403).json({ error: 'Cannot restrict that account.' });
      return;
    }
    const state = ['normal', 'limited', 'suspended'].includes(req.body?.accountState) ? req.body.accountState : 'normal';
    target.accountState = state;
    target.restrictionReason = state === 'normal' ? null : String(req.body?.reason || 'Policy enforcement');
    target.restrictionExpiresAt = state === 'limited' ? new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString() : null;
    addAuditLog(db, actor.id, actor.username, 'ACCOUNT_ENFORCEMENT', 'user', target.id, `Set @${target.username} state to ${state}.`);
    saveDb(db);
    res.json({ user: toPublicUser(db, target) });
  });

  /**
   * Decoupled Staff Roles, Teams & Public Badges Governance (Section 9):
   * Updating teams or awarding badges does not alter platform role permissions unless role is explicitly updated.
   */
  router.post('/admin/users/:id/role', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const db = req.db!;
    const actor = req.currentUser!;
    if (actor.role !== 'founder') {
      res.status(403).json({ error: 'Only the verified Founder can assign platform roles.' });
      return;
    }
    const target = db.users.find((u) => u.id === req.params.id);
    if (!target || target.id === actor.id) {
      res.status(400).json({ error: 'Invalid target account.' });
      return;
    }
    const role = req.body?.role as PlatformRole;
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
      res.status(400).json({ error: 'Invalid role or immutable Founder role cannot be cloned.' });
      return;
    }
    target.role = role;
    target.triageBadge = role.startsWith('triage_') ? 'Report Triage Member' : null;
    db.sessions = db.sessions.filter((s) => s.userId !== target.id);
    addAuditLog(db, actor.id, actor.username, 'ROLE_UPDATED', 'user', target.id, `Founder assigned role ${role} to @${target.username} and revoked active sessions.`);
    saveDb(db);
    res.json({ user: toPublicUser(db, target) });
  });

  router.post('/founder/users/:id/governance', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const db = req.db!;
    const actor = req.currentUser!;
    if (actor.role !== 'founder') {
      res.status(403).json({ error: 'Only the verified Founder can update teams or badges.' });
      return;
    }
    const target = db.users.find((u) => u.id === req.params.id);
    if (!target) {
      res.status(404).json({ error: 'User not found.' });
      return;
    }

    if (Array.isArray(req.body?.teams)) {
      const validTeams: TeamId[] = [
        'trust_safety',
        'report_triage',
        'moderation',
        'support',
        'creator_relations',
        'engineering',
        'community',
      ];
      target.teams = req.body.teams.filter((t: TeamId) => validTeams.includes(t));
    }

    if (req.body?.awardBadge && typeof req.body.awardBadge.label === 'string') {
      const label = req.body.awardBadge.label.trim().slice(0, 40);
      const category = ([
        'staff',
        'triage',
        'creator',
        'verification',
        'achievement',
        'supporter',
        'event',
      ].includes(req.body.awardBadge.category)
        ? req.body.awardBadge.category
        : 'achievement') as BadgeCategory;
      const description = String(req.body.awardBadge.description || 'Verified HopPic badge').trim().slice(0, 120);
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

    if (typeof req.body?.removeBadgeId === 'string') {
      target.badges = target.badges.filter((b) => b.id !== req.body.removeBadgeId);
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
    saveDb(db);
    res.json({ user: toPublicUser(db, target) });
  });

  // Founder Storage Centre & Quotas
  router.post('/founder/users/:id/quota', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const db = req.db!;
    if (req.currentUser!.role !== 'founder') {
      res.status(403).json({ error: 'Only Founder can authorise per-account quota overrides.' });
      return;
    }
    const target = db.users.find((u) => u.id === req.params.id);
    if (!target) {
      res.status(404).json({ error: 'User not found.' });
      return;
    }
    const quotaMb = Number(req.body?.quotaMb);
    if (!Number.isFinite(quotaMb) || quotaMb < 10) {
      res.status(400).json({ error: 'Quota must be at least 10 MB.' });
      return;
    }
    target.storageQuotaBytes = Math.round(quotaMb * 1024 * 1024);
    addAuditLog(db, req.currentUser!.id, req.currentUser!.username, 'QUOTA_UPDATED', 'user', target.id, `Set @${target.username} storage quota to ${quotaMb} MB.`);
    saveDb(db);
    res.json({ ok: true, storageQuotaBytes: target.storageQuotaBytes });
  });

  router.post('/founder/cleanup-jobs/:id/retry', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const db = req.db!;
    if (req.currentUser!.role !== 'founder') {
      res.status(403).json({ error: 'Founder-only cleanup retry.' });
      return;
    }
    const job = db.cleanupJobs.find((j) => j.id === req.params.id);
    if (!job) {
      res.status(404).json({ error: 'Cleanup job not found.' });
      return;
    }
    const updated = executeCleanupJob(db, job);
    addAuditLog(db, req.currentUser!.id, req.currentUser!.username, 'CLEANUP_JOB_RETRIED', 'cleanup_job', job.id, `Retried asset cleanup -> ${updated.status}.`);
    saveDb(db);
    res.json({ job: updated });
  });

  // HopPic Shield — Founder-Only Deployment, Maintenance & Feature Flags (Section 13)
  router.post('/admin/config', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const db = req.db!;
    if (req.currentUser!.role !== 'founder') {
      res.status(403).json({ error: 'Founder-only platform configuration.' });
      return;
    }
    if (typeof req.body?.creatorBetaOnlyMode === 'boolean') {
      db.config.creatorBetaOnlyMode = req.body.creatorBetaOnlyMode;
    }
    if (typeof req.body?.publicViewerFeedEnabled === 'boolean') {
      db.config.publicViewerFeedEnabled = req.body.publicViewerFeedEnabled;
    }
    addAuditLog(db, req.currentUser!.id, req.currentUser!.username, 'CONFIG_UPDATED', 'config', 'platform', 'Updated beta/viewer rollout flags.');
    saveDb(db);
    res.json({ config: db.config });
  });

  router.post('/founder/shield', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const db = req.db!;
    if (req.currentUser!.role !== 'founder') {
      res.status(403).json({ error: 'HopPic Shield controls are strictly Founder-only.' });
      return;
    }
    if (typeof req.body?.maintenanceMode === 'boolean') {
      db.config.maintenanceMode = req.body.maintenanceMode;
    }
    if (typeof req.body?.maintenanceMessage === 'string') {
      db.config.maintenanceMessage = req.body.maintenanceMessage.trim().slice(0, 160);
    }
    if (req.body?.disabledFeatures && typeof req.body.disabledFeatures === 'object') {
      for (const k of ['uploads', 'registration', 'comments', 'groups'] as const) {
        if (typeof req.body.disabledFeatures[k] === 'boolean') {
          db.config.disabledFeatures[k] = req.body.disabledFeatures[k];
        }
      }
    }
    if (req.body?.recordRollbackNote && typeof req.body.recordRollbackNote === 'string') {
      db.config.deploymentHistory.unshift({
        id: `dep_${crypto.randomBytes(4).toString('hex')}`,
        version: 'rollback-checkpoint',
        environment: db.config.environment,
        status: 'rolled_back',
        note: req.body.recordRollbackNote.trim().slice(0, 140),
        recordedAt: new Date().toISOString(),
      });
    }
    addAuditLog(
      db,
      req.currentUser!.id,
      req.currentUser!.username,
      'HOPPIC_SHIELD_UPDATED',
      'shield',
      'platform',
      `Maintenance=${db.config.maintenanceMode}, disabledFeatures=${JSON.stringify(db.config.disabledFeatures)}`,
    );
    saveDb(db);
    res.json({ config: db.config });
  });

  router.get('/founder/backup-export', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const db = req.db!;
    if (req.currentUser!.role !== 'founder') {
      res.status(403).json({ error: 'Backup snapshot export is Founder-only.' });
      return;
    }
    db.config.lastBackupExportAt = new Date().toISOString();
    addAuditLog(db, req.currentUser!.id, req.currentUser!.username, 'BACKUP_EXPORTED', 'backup', 'platform', 'Founder exported sanitized JSON backup manifest.');
    saveDb(db);

    res.json({
      exportedAt: db.config.lastBackupExportAt,
      config: db.config,
      usersCount: db.users.length,
      videosCount: db.videos.length,
      reportsCount: db.reports.length,
      mediaAssets: db.mediaAssets,
      cleanupJobs: db.cleanupJobs,
      deletionJobs: db.deletionJobs,
      auditLogs: db.auditLogs,
    });
  });

  router.get('/founder/promos', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const db = req.db!;
    if (!canManageFounderPromos(req.currentUser!.role)) {
      res.status(403).json({ error: 'Forbidden: Hype promo codes are strictly Founder-only.' });
      return;
    }
    res.json({ promos: db.hypePromos, redemptions: db.promoRedemptions });
  });

  router.post('/founder/promos', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const db = req.db!;
    if (!canManageFounderPromos(req.currentUser!.role)) {
      res.status(403).json({ error: 'Forbidden: Hype promo codes are strictly Founder-only.' });
      return;
    }
    const code = String(req.body?.code || '').trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '');
    const hypeAmount = Math.max(1, Math.min(50, Number(req.body?.hypeAmount) || 5));
    const maxRedemptions = Math.max(1, Math.min(1000, Number(req.body?.maxRedemptions) || 25));
    if (code.length < 4) {
      res.status(400).json({ error: 'Promo code must be at least 4 characters.' });
      return;
    }
    if (db.hypePromos.some((p) => p.code === code)) {
      res.status(409).json({ error: 'Promo code already exists.' });
      return;
    }
    const promo = {
      id: `prm_${crypto.randomBytes(6).toString('hex')}`,
      code,
      hypeAmount,
      maxRedemptions,
      redemptionsCount: 0,
      isActive: true,
      createdByUserId: req.currentUser!.id,
      createdAt: new Date().toISOString(),
      expiresAt: null,
    };
    db.hypePromos.unshift(promo);
    addAuditLog(db, req.currentUser!.id, req.currentUser!.username, 'FOUNDER_PROMO_CREATED', 'promo', promo.id, `Created Hype promo code ${promo.code}.`);
    saveDb(db);
    res.status(201).json({ promo });
  });

  router.post('/founder/promos/:id/toggle', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const db = req.db!;
    if (!canManageFounderPromos(req.currentUser!.role)) {
      res.status(403).json({ error: 'Forbidden: Founder-only.' });
      return;
    }
    const promo = db.hypePromos.find((p) => p.id === req.params.id);
    if (!promo) {
      res.status(404).json({ error: 'Promo code not found.' });
      return;
    }
    promo.isActive = !promo.isActive;
    addAuditLog(db, req.currentUser!.id, req.currentUser!.username, 'FOUNDER_PROMO_TOGGLED', 'promo', promo.id, `Set ${promo.code} active=${promo.isActive}.`);
    saveDb(db);
    res.json({ promo });
  });

  return router;
}
