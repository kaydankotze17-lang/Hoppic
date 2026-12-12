/**
 * @file src/server/store.ts
 * @description Clean persistent local datastore for HopPic (zero demo/AI seed content).
 * Includes backwards-compatible schema normalization so existing data is preserved safely.
 */

import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import type {
  AccountState,
  AgeCategory,
  AuditLogRecord,
  CleanupJobRecord,
  CommentRecord,
  CommunityGroupRecord,
  CreatorApplicationRecord,
  CreatorApplicationStatus,
  DeletionJobRecord,
  DirectMessageRecord,
  DirectThreadRecord,
  FontChoice,
  GroupEventRecord,
  HypePromoCodeRecord,
  MediaAssetRecord,
  PlatformBadgeRecord,
  PlatformConfigState,
  PlatformRole,
  PrivateAccountDetails,
  PublicUserSummary,
  SafetyReportRecord,
  TeamId,
  TextSizeId,
  ThemeId,
  VideoRecord,
} from '../shared/types';

export interface StoredUser {
  id: string;
  email: string;
  username: string;
  displayName: string;
  passwordHash: string;
  authProvider: 'email' | 'google';
  googleSub?: string | null;
  isVerifiedEmail: boolean;
  /** SHA-256 hash of single-use 6-digit verification code (never stored/returned raw). */
  emailVerificationCodeHash: string | null;
  emailVerificationExpiresAt: string | null;
  emailVerificationAttempts: number;
  /** SHA-256 hash of single-use password recovery code. */
  passwordResetCodeHash: string | null;
  passwordResetExpiresAt: string | null;
  passwordResetAttempts: number;
  role: PlatformRole;
  triageBadge: string | null;
  teams: TeamId[];
  badges: PlatformBadgeRecord[];
  accountState: AccountState;
  creatorStatus: CreatorApplicationStatus;
  ageCategory: AgeCategory;
  avatarUrl: string;
  bannerUrl: string;
  bannerText: string;
  bio: string;
  profileTheme: ThemeId;
  profileFont: FontChoice;
  profileTextSize?: TextSizeId;
  twoFactorEnabled: boolean;
  totpSecret: string | null;
  dataSaverMode: boolean;
  reducedMotion: boolean;
  showInboxActivitySummary: boolean;
  readReceiptsEnabled: boolean;
  typingIndicatorsEnabled: boolean;
  autoArchiveEnabled: boolean;
  storageQuotaBytes: number | null;
  blockedUserIds: string[];
  mutedUserIds: string[];
  notInterestedVideoIds?: string[];
  notInterestedTags?: string[];
  recommendationHistoryCount: number;
  deletionScheduledAt: string | null;
  deactivatedAt: string | null;
  restrictionReason: string | null;
  restrictionExpiresAt: string | null;
  selfbotStrikes: number;
  createdAt: string;
}

export interface StoredSession {
  id: string;
  userId: string;
  userAgent: string;
  createdAt: string;
  lastSeenAt: string;
}

export interface StoredDatabase {
  founderBootstrapped: boolean;
  config: PlatformConfigState;
  users: StoredUser[];
  sessions: StoredSession[];
  creatorApplications: CreatorApplicationRecord[];
  videos: VideoRecord[];
  mediaAssets: MediaAssetRecord[];
  cleanupJobs: CleanupJobRecord[];
  deletionJobs: DeletionJobRecord[];
  follows: Array<{ followerId: string; followingId: string }>;
  videoLikes: Array<{ userId: string; videoId: string }>;
  videoSaves: Array<{ userId: string; videoId: string; collection: string }>;
  videoReposts: Array<{ userId: string; videoId: string }>;
  comments: CommentRecord[];
  commentLikes: Array<{ userId: string; commentId: string }>;
  groups: CommunityGroupRecord[];
  groupMemberships: Array<{
    groupId: string;
    userId: string;
    role: 'Owner' | 'Admin' | 'Moderator' | 'Helper' | 'VIP' | 'Member';
  }>;
  events: GroupEventRecord[];
  eventRsvps: Array<{ eventId: string; userId: string; status: 'going' | 'interested' | 'cant_attend' }>;
  hypePromos: HypePromoCodeRecord[];
  promoRedemptions: Array<{ promoId: string; userId: string; groupId: string; redeemedAt: string }>;
  threads: DirectThreadRecord[];
  messages: DirectMessageRecord[];
  reports: SafetyReportRecord[];
  auditLogs: AuditLogRecord[];
}

const DATA_DIR = path.resolve(process.cwd(), 'server', 'data');
const DB_PATH = path.join(DATA_DIR, 'db.json');
export const UPLOADS_DIR = path.resolve(process.cwd(), 'public', 'uploads');

function ensureDirs(): void {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.mkdirSync(UPLOADS_DIR, { recursive: true });
}

export function getFounderConfiguredEmail(): string {
  return (process.env['HOPPIC_FOUNDER_EMAIL'] || 'kaydankotze17@gmail.com').trim().toLowerCase();
}

export function getConfiguredStorageQuotaBytes(): number {
  const parsed = Number(process.env['HOPPIC_STORAGE_QUOTA_BYTES']);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 1024 * 1024 * 1024;
}

function measureDirectoryBytes(dirPath: string): number {
  if (!fs.existsSync(dirPath)) return 0;
  let total = 0;
  for (const entry of fs.readdirSync(dirPath, { withFileTypes: true })) {
    const full = path.join(dirPath, entry.name);
    if (entry.isFile()) {
      total += fs.statSync(full).size;
    }
  }
  return total;
}

export function computeActualStorageUsedBytes(): number {
  return measureDirectoryBytes(UPLOADS_DIR);
}

function createCleanInitialDatabase(): StoredDatabase {
  const now = new Date().toISOString();

  const threads: DirectThreadRecord[] = [
    {
      id: 'thr_trust_safety_system',
      title: 'HopPic Trust & Safety',
      participantIds: ['system_trust_safety'],
      isTrustSafetySystem: true,
      isMessageRequest: false,
      clearedForUserIds: [],
      unreadCount: 1,
      lastMessagePreview: 'Official security & moderation notices appear only in this channel.',
      updatedAt: now,
    },
  ];

  const messages: DirectMessageRecord[] = [
    {
      id: 'msg_ts_1',
      threadId: 'thr_trust_safety_system',
      senderId: 'system_trust_safety',
      senderName: 'HopPic Trust & Safety',
      senderUsername: 'trust_and_safety',
      isSystemTrustSafety: true,
      body: 'Official System Notice: HopPic Trust & Safety will never ask for your password, 2FA code, or private keys. This official card cannot be impersonated, replied to, or blocked.',
      replyToId: null,
      reactions: {},
      editedAt: null,
      createdAt: now,
    },
  ];

  return {
    founderBootstrapped: false,
    config: {
      publicViewerFeedEnabled: true,
      creatorBetaOnlyMode: true,
      storageQuotaBytes: getConfiguredStorageQuotaBytes(),
      storageUsedBytes: computeActualStorageUsedBytes(),
      quarantineCount: 0,
      maintenanceMode: false,
      maintenanceMessage: '',
      disabledFeatures: {
        uploads: false,
        registration: false,
        comments: false,
        groups: false,
      },
      environment: process.env['HOPPIC_ENVIRONMENT'] || 'development',
      lastBackupExportAt: null,
      deploymentHistory: [
        {
          id: 'dep_init_1',
          version: '2026.12.12-beta',
          environment: process.env['HOPPIC_ENVIRONMENT'] || 'development',
          status: 'healthy',
          note: 'Initialised HopPic creator-beta baseline with HopPic Shield enabled.',
          recordedAt: now,
        },
      ],
    },
    users: [],
    sessions: [],
    creatorApplications: [],
    videos: [],
    mediaAssets: [],
    cleanupJobs: [],
    deletionJobs: [],
    follows: [],
    videoLikes: [],
    videoSaves: [],
    videoReposts: [],
    comments: [],
    commentLikes: [],
    groups: [],
    groupMemberships: [],
    events: [],
    eventRsvps: [],
    hypePromos: [],
    promoRedemptions: [],
    threads,
    messages,
    reports: [],
    auditLogs: [
      {
        id: 'aud_init_1',
        actorId: 'system',
        actorUsername: 'system',
        action: 'PLATFORM_INIT',
        targetType: 'config',
        targetId: 'hoppic',
        summary: 'Initialized clean HopPic datastore. Founder bootstrap awaiting verified authentication.',
        createdAt: now,
      },
    ],
  };
}

function normalizeExistingDb(parsed: StoredDatabase): StoredDatabase {
  if (!parsed.mediaAssets) parsed.mediaAssets = [];
  if (!parsed.cleanupJobs) parsed.cleanupJobs = [];
  if (!parsed.deletionJobs) parsed.deletionJobs = [];
  if (!parsed.config.disabledFeatures) {
    parsed.config.disabledFeatures = {
      uploads: false,
      registration: false,
      comments: false,
      groups: false,
    };
  }
  if (typeof parsed.config.maintenanceMode !== 'boolean') {
    parsed.config.maintenanceMode = false;
    parsed.config.maintenanceMessage = '';
  }
  if (!parsed.config.environment) {
    parsed.config.environment = process.env['HOPPIC_ENVIRONMENT'] || 'development';
  }
  if (!parsed.config.deploymentHistory) {
    parsed.config.deploymentHistory = [];
  }
  for (const u of parsed.users) {
    if (!Array.isArray(u.teams)) u.teams = [];
    if (!Array.isArray(u.badges)) u.badges = [];
    if (!Array.isArray(u.blockedUserIds)) u.blockedUserIds = [];
    if (!Array.isArray(u.mutedUserIds)) u.mutedUserIds = [];
    if (!Array.isArray(u.notInterestedVideoIds)) u.notInterestedVideoIds = [];
    if (!Array.isArray(u.notInterestedTags)) u.notInterestedTags = [];
    if (typeof u.autoArchiveEnabled !== 'boolean') u.autoArchiveEnabled = false;
    if (u.storageQuotaBytes === undefined) u.storageQuotaBytes = null;
    if (u.emailVerificationCodeHash === undefined) u.emailVerificationCodeHash = null;
    if (u.emailVerificationExpiresAt === undefined) u.emailVerificationExpiresAt = null;
    if (typeof u.emailVerificationAttempts !== 'number') u.emailVerificationAttempts = 0;
    if (u.passwordResetCodeHash === undefined) u.passwordResetCodeHash = null;
    if (u.passwordResetExpiresAt === undefined) u.passwordResetExpiresAt = null;
    if (typeof u.passwordResetAttempts !== 'number') u.passwordResetAttempts = 0;
    if (!['small', 'default', 'large', 'xlarge'].includes(String(u.profileTextSize))) {
      u.profileTextSize = 'default';
    }
  }
  for (const v of parsed.videos) {
    if (typeof v.downloadsCount !== 'number') v.downloadsCount = 0;
    if (typeof v.watermarkIncludeCreator !== 'boolean') v.watermarkIncludeCreator = true;
    if (v.externalSourceUrl === undefined) v.externalSourceUrl = null;
    if (v.externalPlatform === undefined) v.externalPlatform = null;
    if (v.externalEmbedUrl === undefined) v.externalEmbedUrl = null;
    if (!v.playbackMode) {
      v.playbackMode = v.videoUrl ? 'native_video' : v.externalEmbedUrl ? 'upgraded_embed' : 'poster_link';
    }
  }
  for (const r of parsed.reports) {
    if (!r.category) r.category = 'other';
    if (!r.evidenceNote) r.evidenceNote = '';
    if (!Array.isArray(r.internalNotes)) r.internalNotes = [];
    if (r.assignedReviewerId === undefined) r.assignedReviewerId = null;
    if (r.originalReviewerId === undefined) r.originalReviewerId = null;
    if (r.appealReviewerId === undefined) r.appealReviewerId = null;
    if (typeof r.mutedOrBlockedTarget !== 'boolean') r.mutedOrBlockedTarget = false;
  }
  return parsed;
}

let cachedDb: StoredDatabase | null = null;

export function loadDb(): StoredDatabase {
  ensureDirs();
  if (cachedDb) {
    cachedDb.config.storageUsedBytes = computeActualStorageUsedBytes();
    cachedDb.config.storageQuotaBytes = getConfiguredStorageQuotaBytes();
    return cachedDb;
  }
  if (!fs.existsSync(DB_PATH)) {
    const initial = createCleanInitialDatabase();
    fs.writeFileSync(DB_PATH, JSON.stringify(initial, null, 2), 'utf8');
    cachedDb = initial;
    return cachedDb;
  }
  const raw = fs.readFileSync(DB_PATH, 'utf8');
  const parsed = JSON.parse(raw) as StoredDatabase;
  const rawObj = parsed as unknown as {
    users?: Array<Record<string, unknown>>;
    videos?: Array<Record<string, unknown>>;
  };
  const hasLegacyDemoSeed =
    Boolean(rawObj.users?.some((u) => 'isDemoAccount' in u && Boolean(u['isDemoAccount']))) ||
    Boolean(rawObj.videos?.some((v) => 'isDemoSeed' in v && Boolean(v['isDemoSeed'])));
  if (hasLegacyDemoSeed) {
    const clean = createCleanInitialDatabase();
    fs.writeFileSync(DB_PATH, JSON.stringify(clean, null, 2), 'utf8');
    cachedDb = clean;
    return cachedDb;
  }
  cachedDb = normalizeExistingDb(parsed);
  cachedDb.config.storageUsedBytes = computeActualStorageUsedBytes();
  cachedDb.config.storageQuotaBytes = getConfiguredStorageQuotaBytes();
  return cachedDb;
}

export function saveDb(db: StoredDatabase): void {
  ensureDirs();
  db.config.storageUsedBytes = computeActualStorageUsedBytes();
  db.config.storageQuotaBytes = getConfiguredStorageQuotaBytes();
  fs.writeFileSync(DB_PATH, JSON.stringify(db, null, 2), 'utf8');
}

export function resetCachedDbForTests(): void {
  cachedDb = null;
}

export function toPublicUser(db: StoredDatabase, user: StoredUser): PublicUserSummary {
  const followersCount = db.follows.filter((f) => f.followingId === user.id).length;
  const followingCount = db.follows.filter((f) => f.followerId === user.id).length;
  const userVideoIds = new Set(db.videos.filter((v) => v.creatorId === user.id && !v.isArchived).map((v) => v.id));
  const totalLikesReceived = db.videoLikes.filter((l) => userVideoIds.has(l.videoId)).length;
  const theme: ThemeId =
    user.profileTheme === 'white' ? 'white' : user.profileTheme === 'forest' ? 'forest' : 'charcoal';

  return {
    id: user.id,
    username: user.username,
    displayName: user.displayName,
    avatarUrl: user.avatarUrl || '',
    bannerUrl: user.bannerUrl || '',
    bannerText: user.bannerText,
    bio: user.bio,
    role: user.role,
    triageBadge: user.triageBadge,
    teams: user.teams || [],
    badges: user.badges || [],
    accountState: user.accountState,
    creatorStatus: user.creatorStatus,
    followersCount,
    followingCount,
    totalLikesReceived,
    profileTheme: theme,
    profileFont: user.profileFont === 'dm_sans' ? 'dm_sans' : 'system',
    profileTextSize: ['small', 'default', 'large', 'xlarge'].includes(String(user.profileTextSize))
      ? (user.profileTextSize as TextSizeId)
      : 'default',
    isVerifiedEmail: user.isVerifiedEmail,
    twoFactorEnabled: user.twoFactorEnabled,
    isPendingDeletion: Boolean(user.deletionScheduledAt),
    createdAt: user.createdAt,
  };
}

export function toPrivateAccount(db: StoredDatabase, user: StoredUser): PrivateAccountDetails {
  return {
    ...toPublicUser(db, user),
    email: user.email,
    authProvider: user.authProvider || 'email',
    ageCategory: user.ageCategory,
    dataSaverMode: user.dataSaverMode,
    reducedMotion: user.reducedMotion,
    showInboxActivitySummary: user.showInboxActivitySummary,
    readReceiptsEnabled: user.readReceiptsEnabled,
    typingIndicatorsEnabled: user.typingIndicatorsEnabled,
    autoArchiveEnabled: Boolean(user.autoArchiveEnabled),
    storageQuotaBytes: user.storageQuotaBytes ?? null,
    blockedUserIds: user.blockedUserIds || [],
    mutedUserIds: user.mutedUserIds || [],
    notInterestedVideoIds: user.notInterestedVideoIds || [],
    notInterestedTags: user.notInterestedTags || [],
    recommendationHistoryCount: user.recommendationHistoryCount,
    deletionScheduledAt: user.deletionScheduledAt,
    deactivatedAt: user.deactivatedAt,
    restrictionReason: user.restrictionReason,
    restrictionExpiresAt: user.restrictionExpiresAt,
    selfbotStrikes: user.selfbotStrikes,
  };
}

export function addAuditLog(
  db: StoredDatabase,
  actorId: string,
  actorUsername: string,
  action: string,
  targetType: string,
  targetId: string,
  summary: string,
): void {
  db.auditLogs.unshift({
    id: `aud_${crypto.randomBytes(6).toString('hex')}`,
    actorId,
    actorUsername,
    action,
    targetType,
    targetId,
    summary,
    createdAt: new Date().toISOString(),
  });
  if (db.auditLogs.length > 250) {
    db.auditLogs.length = 250;
  }
}
