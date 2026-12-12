/**
 * @file src/server/routes.ts
 * @description Express API router for HopPic Flow.
 *
 * Beginner Note:
 * Every protected endpoint checks the user's signed HTTP-only cookie (`hoppic_sid`),
 * looks up their authoritative role on the server, and rejects unauthorized
 * actions with HTTP 401 or 403—never trusting roles sent from the browser.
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
  canTriageQueueItem,
  isStaffOrFounder,
  scanForSecrets,
  validateCommentAttachmentMime,
  validateUploadSignature,
} from '../shared/security';
import type { AgeCategory, PlatformRole, VideoRecord } from '../shared/types';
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
import {
  addAuditLog,
  getFounderConfiguredEmail,
  HOPPIC_STATUS_LEDGER,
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
    req.currentUser.role === 'founder';
  if (!allowed) {
    res.status(403).json({
      error: 'Creator-only beta access required. Apply in the Upload tab and await approval.',
    });
    return;
  }
  next();
}

function enrichVideo(db: StoredDatabase, video: VideoRecord, viewer?: StoredUser): VideoRecord {
  return {
    ...video,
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

export function createApiRouter(): express.Router {
  const router = express.Router();
  router.use(attachSession);

  // ==========================================================================
  // HEALTH & HONEST STATUS LEDGER
  // ==========================================================================
  router.get('/health', (req: AuthenticatedRequest, res: Response) => {
    const db = req.db!;
    res.json({
      status: 'ok',
      environment: process.env.HOPPIC_ENVIRONMENT || 'development',
      founderBootstrapped: db.founderBootstrapped,
      config: db.config,
    });
  });

  router.get('/status-ledger', (req: AuthenticatedRequest, res: Response) => {
    const db = req.db!;
    res.json({
      ledger: HOPPIC_STATUS_LEDGER,
      config: db.config,
      founderBootstrapped: db.founderBootstrapped,
    });
  });

  // ==========================================================================
  // AUTHENTICATION, FOUNDER SERVER BOOTSTRAP & 2FA
  // ==========================================================================
  router.get('/auth/me', (req: AuthenticatedRequest, res: Response) => {
    const db = req.db!;
    if (!req.currentUser) {
      res.json({
        user: null,
        founderBootstrapped: db.founderBootstrapped,
        isDevMode: (process.env.HOPPIC_ENVIRONMENT || 'development') !== 'production',
        demoPersonas:
          (process.env.HOPPIC_ENVIRONMENT || 'development') !== 'production'
            ? db.users
                .filter((u) => u.isDemoAccount)
                .map((u) => ({
                  id: u.id,
                  username: u.username,
                  displayName: u.displayName,
                  role: u.role,
                  creatorStatus: u.creatorStatus,
                }))
            : [],
      });
      return;
    }
    res.json({
      user: toPrivateAccount(db, req.currentUser),
      founderBootstrapped: db.founderBootstrapped,
      isDevMode: (process.env.HOPPIC_ENVIRONMENT || 'development') !== 'production',
      demoPersonas:
        (process.env.HOPPIC_ENVIRONMENT || 'development') !== 'production'
          ? db.users
              .filter((u) => u.isDemoAccount)
              .map((u) => ({
                id: u.id,
                username: u.username,
                displayName: u.displayName,
                role: u.role,
                creatorStatus: u.creatorStatus,
              }))
          : [],
    });
  });

  router.post('/auth/register', (req: AuthenticatedRequest, res: Response) => {
    const db = req.db!;
    const ip = req.ip || 'local';
    if (!checkRateLimit(`reg:${ip}`, 20, 60_000)) {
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

    const verificationCode = String(crypto.randomInt(100000, 999999));
    const newUser: StoredUser = {
      id: `usr_${crypto.randomBytes(8).toString('hex')}`,
      email,
      username,
      displayName,
      passwordHash: hashPassword(password),
      isVerifiedEmail: false,
      emailVerificationToken: verificationCode,
      role: 'standard',
      triageBadge: null,
      accountState: 'normal',
      creatorStatus: 'none',
      ageCategory,
      avatarUrl: '/src/assets/images/demo_forest_canopy_1797055147334.jpg',
      bannerUrl: '/src/assets/images/hoppic_forest_banner_1797055147384.jpg',
      bannerText: '',
      bio: '',
      profileTheme: 'forest',
      profileFont: 'jakarta',
      isDemoAccount: false,
      twoFactorEnabled: false,
      totpSecret: null,
      dataSaverMode: false,
      reducedMotion: false,
      showInboxActivitySummary: true,
      readReceiptsEnabled: true,
      typingIndicatorsEnabled: true,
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

    const isDev = (process.env.HOPPIC_ENVIRONMENT || 'development') !== 'production';
    res.status(201).json({
      message: 'Account created. Verify your email code to activate.',
      email: newUser.email,
      devVerificationCode: isDev ? verificationCode : undefined,
    });
  });

  router.post('/auth/verify-email', (req: AuthenticatedRequest, res: Response) => {
    const db = req.db!;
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
    if (!user.emailVerificationToken || user.emailVerificationToken !== code) {
      res.status(400).json({ error: 'Invalid verification code.' });
      return;
    }

    user.isVerifiedEmail = true;
    user.emailVerificationToken = null;

    // SERVER-SIDE FOUNDER BOOTSTRAP (Spec Section 1):
    // Compares verified email strictly on the server against HOPPIC_FOUNDER_EMAIL.
    // Assigns immutable Founder role once if not yet bootstrapped.
    let becameFounder = false;
    const founderEmail = getFounderConfiguredEmail();
    if (!db.founderBootstrapped && founderEmail && user.email.toLowerCase() === founderEmail) {
      user.role = 'founder';
      user.creatorStatus = 'approved';
      db.founderBootstrapped = true;
      becameFounder = true;
      addAuditLog(
        db,
        user.id,
        user.username,
        'FOUNDER_BOOTSTRAPPED',
        'user',
        user.id,
        'Server-side founder bootstrap completed after verified email authentication.',
      );
    }

    // Create authenticated session immediately after verification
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
    setSessionCookie(res, sid);

    res.json({
      message: becameFounder
        ? 'Email verified! Server-side Founder role assigned. Please enable 2FA in Profile Security.'
        : 'Email verified and signed in.',
      becameFounder,
      user: toPrivateAccount(db, user),
    });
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
    if (!user || !verifyPassword(password, user.passwordHash)) {
      res.status(401).json({ error: 'Invalid credentials.' });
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
    setSessionCookie(res, sid);

    res.json({ user: toPrivateAccount(db, user) });
  });

  // Development-only demo persona switcher (never grants Founder; demo accounts only)
  router.post('/auth/demo-signin', (req: AuthenticatedRequest, res: Response) => {
    if ((process.env.HOPPIC_ENVIRONMENT || 'development') === 'production') {
      res.status(403).json({ error: 'Demo quick sign-in is disabled in production.' });
      return;
    }
    const db = req.db!;
    const userId = String(req.body?.userId || '');
    const user = db.users.find((u) => u.id === userId && u.isDemoAccount && u.role !== 'founder');
    if (!user) {
      res.status(404).json({ error: 'Demo persona not found.' });
      return;
    }
    const sid = `sid_${crypto.randomBytes(16).toString('hex')}`;
    const now = new Date().toISOString();
    db.sessions.push({
      id: sid,
      userId: user.id,
      userAgent: `${String(req.headers['user-agent'] || 'Browser').slice(0, 80)} (Demo Session)`,
      createdAt: now,
      lastSeenAt: now,
    });
    saveDb(db);
    setSessionCookie(res, sid);
    res.json({ user: toPrivateAccount(db, user) });
  });

  router.post('/auth/logout', (req: AuthenticatedRequest, res: Response) => {
    const db = req.db!;
    if (req.currentSessionId) {
      db.sessions = db.sessions.filter((s) => s.id !== req.currentSessionId);
      saveDb(db);
    }
    clearSessionCookie(res);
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
    clearSessionCookie(res);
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
    });
  });

  router.post('/auth/delete-account', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const db = req.db!;
    const user = req.currentUser!;
    const mode = req.body?.mode === 'deactivate' ? 'deactivate' : 'schedule_delete';
    if (mode === 'deactivate') {
      user.deactivatedAt = new Date().toISOString();
      addAuditLog(db, user.id, user.username, 'ACCOUNT_DEACTIVATED', 'user', user.id, 'Account temporarily deactivated by owner.');
      saveDb(db);
      res.json({ user: toPrivateAccount(db, user), message: 'Profile temporarily deactivated.' });
      return;
    }
    const scheduled = new Date(Date.now() + 14 * 24 * 60 * 60 * 1000).toISOString();
    user.deletionScheduledAt = scheduled;
    addAuditLog(db, user.id, user.username, 'ACCOUNT_DELETION_SCHEDULED', 'user', user.id, 'Scheduled account deletion with provisional 14-day recovery window.');
    saveDb(db);
    res.json({
      user: toPrivateAccount(db, user),
      message: 'Account deletion scheduled (14-day provisional recovery window).',
    });
  });

  // ==========================================================================
  // PROFILE & CREATOR THEME STUDIO
  // ==========================================================================
  router.get('/users/:id/profile', (req: AuthenticatedRequest, res: Response) => {
    const db = req.db!;
    const target = db.users.find((u) => u.id === req.params.id || u.username === req.params.id);
    if (!target || target.deactivatedAt) {
      res.status(404).json({ error: 'Profile not found.' });
      return;
    }
    const videos = db.videos
      .filter((v) => {
        if (v.creatorId !== target.id) return false;
        if (req.currentUser?.id === target.id) return true;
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
    // SECURITY: Whitelist only safe cosmetic and preference fields.
    // role, creatorStatus, accountState, and email are NEVER mutable here.
    const {
      displayName,
      bio,
      bannerText,
      profileTheme,
      profileFont,
      dataSaverMode,
      reducedMotion,
      showInboxActivitySummary,
      readReceiptsEnabled,
      typingIndicatorsEnabled,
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
    if (['forest', 'midnight', 'ember', 'nightlife'].includes(profileTheme)) {
      user.profileTheme = profileTheme;
    }
    if (['jakarta', 'outfit', 'bricolage'].includes(profileFont)) {
      user.profileFont = profileFont;
    }
    if (typeof dataSaverMode === 'boolean') user.dataSaverMode = dataSaverMode;
    if (typeof reducedMotion === 'boolean') user.reducedMotion = reducedMotion;
    if (typeof showInboxActivitySummary === 'boolean') user.showInboxActivitySummary = showInboxActivitySummary;
    if (typeof readReceiptsEnabled === 'boolean') user.readReceiptsEnabled = readReceiptsEnabled;
    if (typeof typingIndicatorsEnabled === 'boolean') user.typingIndicatorsEnabled = typingIndicatorsEnabled;

    saveDb(db);
    res.json({ user: toPrivateAccount(db, user) });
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

  // ==========================================================================
  // CREATOR BETA APPLICATION GATE
  // ==========================================================================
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
  // VIDEO FEED, UPLOAD GUARD, SIMPLE EDITOR METADATA & INTERACTIONS
  // ==========================================================================
  router.get('/feed', (req: AuthenticatedRequest, res: Response) => {
    const db = req.db!;
    const tab = String(req.query.tab || 'for_you');
    const search = String(req.query.q || '').trim().toLowerCase();
    const viewer = req.currentUser;

    let items = db.videos.filter((v) => v.processingStatus === 'ready');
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
      if (!guard.ok) {
        addAuditLog(
          db,
          user.id,
          user.username,
          'UPLOAD_GUARD_BLOCKED',
          'upload',
          req.file.originalname,
          guard.reason || 'Blocked invalid file upload.',
        );
        saveDb(db);
        res.status(400).json({ error: guard.reason || 'Upload rejected by Upload Guard.' });
        return;
      }

      if (db.config.storageUsedBytes + req.file.size > db.config.storageQuotaBytes) {
        res.status(507).json({ error: 'Configured server storage quota reached. Remove old clips or raise quota.' });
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
        : 'creator_beta';
      const trimStartSec = Math.max(0, Number(req.body?.trimStartSec) || 0);
      const trimEndSec = Math.max(trimStartSec + 1, Number(req.body?.trimEndSec) || 15);
      const durationSec = Math.max(1, Number(req.body?.durationSec) || trimEndSec);

      if (!title) {
        res.status(400).json({ error: 'Video title is required.' });
        return;
      }

      const ext = guard.detectedType === 'webm' ? 'webm' : 'mp4';
      const filename = `hoppic_${Date.now()}_${crypto.randomBytes(5).toString('hex')}.${ext}`;
      const diskPath = path.join(UPLOADS_DIR, filename);
      fs.writeFileSync(diskPath, req.file.buffer);

      const newVideo: VideoRecord = {
        id: `vid_${crypto.randomBytes(8).toString('hex')}`,
        creatorId: user.id,
        creatorUsername: user.username,
        creatorDisplayName: user.displayName,
        creatorAvatarUrl: user.avatarUrl,
        title,
        caption,
        hashtags,
        soundTitle,
        soundPermittedReuse: req.body?.soundPermittedReuse !== 'false',
        videoUrl: `/uploads/${filename}`,
        posterUrl: '/src/assets/images/demo_forest_canopy_1797055147334.jpg',
        mimeType: ext === 'webm' ? 'video/webm' : 'video/mp4',
        fileSizeBytes: req.file.size,
        durationSec,
        trimStartSec,
        trimEndSec,
        textOverlay,
        visibility,
        processingStatus: 'ready',
        rightsBasis: 'original_creator',
        sourceAttribution: `Original Upload by @${user.username}`,
        allowComments: ['everyone', 'followers', 'off'].includes(req.body?.allowComments)
          ? req.body.allowComments
          : 'everyone',
        allowDownloads: req.body?.allowDownloads === 'true',
        isDemoSeed: false,
        isFeatured: false,
        likesCount: 0,
        commentsCount: 0,
        repostsCount: 0,
        savesCount: 0,
        viewsCount: 0,
        createdAt: new Date().toISOString(),
      };

      db.videos.unshift(newVideo);
      addAuditLog(db, user.id, user.username, 'VIDEO_UPLOADED', 'video', newVideo.id, `Uploaded ${ext.toUpperCase()} (${Math.round(req.file.size / 1024)} KB)`);
      saveDb(db);

      res.status(201).json({ video: enrichVideo(db, newVideo, user) });
    },
  );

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
    if (typeof req.body?.title === 'string' && req.body.title.trim()) video.title = req.body.title.trim();
    if (typeof req.body?.caption === 'string') video.caption = req.body.caption.trim();
    if (typeof req.body?.textOverlay === 'string') video.textOverlay = req.body.textOverlay.trim().slice(0, 90);
    if (['public', 'creator_beta', 'unlisted', 'draft'].includes(req.body?.visibility)) {
      video.visibility = req.body.visibility;
    }
    if (typeof req.body?.isFeatured === 'boolean') video.isFeatured = req.body.isFeatured;
    saveDb(db);
    res.json({ video: enrichVideo(db, video, req.currentUser) });
  });

  router.delete('/videos/:id', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const db = req.db!;
    const idx = db.videos.findIndex((v) => v.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'Video not found.' });
      return;
    }
    const video = db.videos[idx];
    if (video.creatorId !== req.currentUser!.id && !isStaffOrFounder(req.currentUser!.role)) {
      res.status(403).json({ error: 'Forbidden.' });
      return;
    }
    if (video.videoUrl.startsWith('/uploads/')) {
      const diskPath = path.join(UPLOADS_DIR, path.basename(video.videoUrl));
      if (fs.existsSync(diskPath)) fs.unlinkSync(diskPath);
    }
    db.videos.splice(idx, 1);
    db.comments = db.comments.filter((c) => c.videoId !== video.id);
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
      authorAvatarUrl: user.avatarUrl,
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

  router.post('/groups/:id/join', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const db = req.db!;
    const user = req.currentUser!;
    const group = db.groups.find((g) => g.id === req.params.id);
    if (!group) {
      res.status(404).json({ error: 'Group not found.' });
      return;
    }
    // PRIVATE AGE SAFETY CHECK (Spec Section 8):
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
  // INBOX, OFFICIAL TRUST & SAFETY CARD, AND SECRET SEND WARNING
  // ==========================================================================
  router.get('/inbox', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const db = req.db!;
    const user = req.currentUser!;
    const threads = db.threads.filter(
      (t) => t.isTrustSafetySystem || t.participantIds.includes(user.id),
    );
    const threadIds = new Set(threads.map((t) => t.id));
    const messages = db.messages.filter((m) => threadIds.has(m.threadId));
    res.json({ threads, messages });
  });

  router.post('/inbox/threads/:id/messages', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const db = req.db!;
    const user = req.currentUser!;
    const thread = db.threads.find((t) => t.id === req.params.id);
    if (!thread) {
      res.status(404).json({ error: 'Conversation not found.' });
      return;
    }
    // SPEC SECTION 6: Trust & Safety system account cannot be replied to or impersonated.
    if (thread.isTrustSafetySystem) {
      res.status(403).json({
        error: 'HopPic Trust & Safety is an official system notice channel and cannot be replied to directly. Use Safety Centre for appeals.',
      });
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
      isSystemTrustSafety: false,
      body,
      replyToId: null,
      reactions: {},
      editedAt: null,
      createdAt: new Date().toISOString(),
    };
    db.messages.push(msg);
    thread.lastMessagePreview = body.slice(0, 80);
    thread.updatedAt = msg.createdAt;
    saveDb(db);
    res.status(201).json({ message: msg });
  });

  // ==========================================================================
  // SAFETY CENTRE (REPORTS & APPEALS)
  // ==========================================================================
  router.get('/safety/reports', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const db = req.db!;
    const myReports = db.reports.filter((r) => r.reporterId === req.currentUser!.id);
    res.json({ reports: myReports });
  });

  router.post('/safety/reports', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const db = req.db!;
    const user = req.currentUser!;
    const targetType = req.body?.targetType;
    const targetId = String(req.body?.targetId || '').trim();
    const targetLabel = String(req.body?.targetLabel || targetId).trim();
    const reason = String(req.body?.reason || '').trim();
    const details = String(req.body?.details || '').trim();
    const isAdultSensitive = Boolean(req.body?.isAdultSensitive);

    if (!['video', 'comment', 'user', 'avatar', 'bio', 'message', 'group'].includes(targetType) || !targetId || !reason) {
      res.status(400).json({ error: 'Report target and reason are required.' });
      return;
    }
    const now = new Date().toISOString();
    const report = {
      id: `rep_${crypto.randomBytes(6).toString('hex')}`,
      reporterId: user.id,
      targetType,
      targetId,
      targetLabel,
      reason,
      details,
      videoTimestampSec: req.body?.videoTimestampSec ? Number(req.body.videoTimestampSec) : null,
      isAdultSensitive,
      status: 'Received' as const,
      resolutionNote: null,
      appealNote: null,
      createdAt: now,
      updatedAt: now,
    };
    db.reports.unshift(report);
    saveDb(db);
    res.status(201).json({ report });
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
    report.status = 'Under review';
    report.updatedAt = new Date().toISOString();
    saveDb(db);
    res.json({ report });
  });

  // ==========================================================================
  // ADMIN, TRIAGE & STRICTLY FOUNDER-ONLY CONSOLE
  // ==========================================================================
  router.get('/admin/overview', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const db = req.db!;
    const user = req.currentUser!;
    if (!isStaffOrFounder(user.role)) {
      res.status(403).json({ error: 'Staff, Triage, or Founder role required.' });
      return;
    }

    // Scoped triage reports: Teen junior triage NEVER receives adult-sensitive reports!
    const visibleReports = db.reports.filter((r) => canTriageQueueItem(user.role, r.isAdultSensitive));

    const isModOrFounder = user.role === 'founder' || user.role === 'moderator';
    res.json({
      role: user.role,
      config: db.config,
      reports: visibleReports,
      creatorApplications: isModOrFounder ? db.creatorApplications : [],
      users: isModOrFounder ? db.users.map((u) => toPublicUser(db, u)) : [],
      auditLogs: isModOrFounder ? db.auditLogs.slice(0, 50) : [],
      // FOUNDER-ONLY HYPE PROMO CODES (Never exposed to moderators or other staff!)
      founderPromos: canManageFounderPromos(user.role) ? db.hypePromos : null,
      founderPromoRedemptions: canManageFounderPromos(user.role) ? db.promoRedemptions : null,
    });
  });

  router.post('/admin/creator-applications/:id/review', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const db = req.db!;
    const actor = req.currentUser!;
    if (actor.role !== 'founder' && actor.role !== 'moderator') {
      res.status(403).json({ error: 'Only Founder or Moderators can approve creator applications.' });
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
    const status = req.body?.status;
    if (['Received', 'Under review', 'Escalated', 'Rejected', 'Request more info', 'Resolved'].includes(status)) {
      report.status = status;
    }
    if (typeof req.body?.resolutionNote === 'string') {
      report.resolutionNote = req.body.resolutionNote.trim();
    }
    report.updatedAt = new Date().toISOString();
    addAuditLog(db, actor.id, actor.username, 'REPORT_UPDATED', 'report', report.id, `Updated report status to ${report.status}.`);
    saveDb(db);
    res.json({ report });
  });

  router.post('/admin/users/:id/restrict', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const db = req.db!;
    const actor = req.currentUser!;
    if (actor.role !== 'founder' && actor.role !== 'moderator') {
      res.status(403).json({ error: 'Moderator or Founder role required.' });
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

  // STRICTLY FOUNDER-ONLY ENDPOINTS (403 FOR MODERATORS AND ALL OTHER ROLES)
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
    if (!['moderator', 'triage_lead', 'triage_member', 'triage_junior', 'approved_creator', 'standard'].includes(role)) {
      res.status(400).json({ error: 'Invalid role or immutable Founder role cannot be cloned.' });
      return;
    }
    target.role = role;
    target.triageBadge = role.startsWith('triage_') ? 'Report Triage Member' : null;
    // Revoke target's sessions on role change per Spec Section 10
    db.sessions = db.sessions.filter((s) => s.userId !== target.id);
    addAuditLog(db, actor.id, actor.username, 'ROLE_UPDATED', 'user', target.id, `Founder assigned role ${role} to @${target.username} and revoked active sessions.`);
    saveDb(db);
    res.json({ user: toPublicUser(db, target) });
  });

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
