/**
 * @file src/server/store.ts
 * @description Persistent local datastore for HopPic Flow (development/beta mode).
 *
 * Beginner Note:
 * In production, HopPic uses Supabase PostgreSQL + Row-Level Security (`supabase/migrations/`).
 * For local Android/Termux and AI Studio preview runs without external DB keys,
 * this store saves state cleanly to `server/data/db.json` and enforces all role,
 * Founder bootstrap, Hype promo, and storage quota rules on the server.
 */

import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import type {
  AccountState,
  AgeCategory,
  AuditLogRecord,
  CommentRecord,
  CommunityGroupRecord,
  CreatorApplicationRecord,
  CreatorApplicationStatus,
  DirectMessageRecord,
  DirectThreadRecord,
  FontChoice,
  GroupEventRecord,
  HypePromoCodeRecord,
  PlatformConfigState,
  PlatformFeatureStatusItem,
  PlatformRole,
  PrivateAccountDetails,
  PublicUserSummary,
  SafetyReportRecord,
  ThemeId,
  VideoRecord,
} from '../shared/types';
import { hashPassword } from './auth';

export interface StoredUser {
  id: string;
  email: string;
  username: string;
  displayName: string;
  passwordHash: string;
  isVerifiedEmail: boolean;
  emailVerificationToken: string | null;
  role: PlatformRole;
  triageBadge: string | null;
  accountState: AccountState;
  creatorStatus: CreatorApplicationStatus;
  ageCategory: AgeCategory;
  avatarUrl: string;
  bannerUrl: string;
  bannerText: string;
  bio: string;
  profileTheme: ThemeId;
  profileFont: FontChoice;
  isDemoAccount: boolean;
  twoFactorEnabled: boolean;
  totpSecret: string | null;
  dataSaverMode: boolean;
  reducedMotion: boolean;
  showInboxActivitySummary: boolean;
  readReceiptsEnabled: boolean;
  typingIndicatorsEnabled: boolean;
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
  follows: Array<{ followerId: string; followingId: string }>;
  videoLikes: Array<{ userId: string; videoId: string }>;
  videoSaves: Array<{ userId: string; videoId: string; collection: string }>;
  videoReposts: Array<{ userId: string; videoId: string }>;
  comments: CommentRecord[];
  commentLikes: Array<{ userId: string; commentId: string }>;
  groups: CommunityGroupRecord[];
  groupMemberships: Array<{ groupId: string; userId: string; role: 'Owner' | 'Admin' | 'Moderator' | 'Helper' | 'VIP' | 'Member' }>;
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
const DEMO_VIDEOS_DIR = path.resolve(process.cwd(), 'public', 'demo-videos');

function ensureDirs(): void {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.mkdirSync(UPLOADS_DIR, { recursive: true });
}

export function getFounderConfiguredEmail(): string {
  return (process.env.HOPPIC_FOUNDER_EMAIL || 'kaydankotze17@gmail.com').trim().toLowerCase();
}

export function getConfiguredStorageQuotaBytes(): number {
  const parsed = Number(process.env.HOPPIC_STORAGE_QUOTA_BYTES);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 1024 * 1024 * 1024; // 1 GB default target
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
  return measureDirectoryBytes(UPLOADS_DIR) + measureDirectoryBytes(DEMO_VIDEOS_DIR);
}

function createInitialSeedDatabase(): StoredDatabase {
  const now = new Date().toISOString();
  const demoPassHash = hashPassword('HopPicDemoOnly!2026');

  const creatorUser: StoredUser = {
    id: 'usr_demo_creator_maya',
    email: 'maya.demo@hoppic.local',
    username: 'maya_canopy',
    displayName: 'Maya Lin (Demo Creator)',
    passwordHash: demoPassHash,
    isVerifiedEmail: true,
    emailVerificationToken: null,
    role: 'approved_creator',
    triageBadge: null,
    accountState: 'normal',
    creatorStatus: 'approved',
    ageCategory: 'adult',
    avatarUrl: '/src/assets/images/demo_forest_canopy_1797055147334.jpg',
    bannerUrl: '/src/assets/images/hoppic_forest_banner_1797055147384.jpg',
    bannerText: 'PACIFIC RAINFOREST FIELD NOTES',
    bio: 'Demo Creator Account · Shooting vertical nature & coffee craft clips for the HopPic Creator Beta.',
    profileTheme: 'forest',
    profileFont: 'outfit',
    isDemoAccount: true,
    twoFactorEnabled: false,
    totpSecret: null,
    dataSaverMode: false,
    reducedMotion: false,
    showInboxActivitySummary: true,
    readReceiptsEnabled: true,
    typingIndicatorsEnabled: true,
    recommendationHistoryCount: 4,
    deletionScheduledAt: null,
    deactivatedAt: null,
    restrictionReason: null,
    restrictionExpiresAt: null,
    selfbotStrikes: 0,
    createdAt: now,
  };

  const secondCreator: StoredUser = {
    id: 'usr_demo_creator_kofi',
    email: 'kofi.demo@hoppic.local',
    username: 'kofi_sound',
    displayName: 'Kofi Mensah (Demo Creator)',
    passwordHash: demoPassHash,
    isVerifiedEmail: true,
    emailVerificationToken: null,
    role: 'approved_creator',
    triageBadge: null,
    accountState: 'normal',
    creatorStatus: 'approved',
    ageCategory: 'adult',
    avatarUrl: '/src/assets/images/demo_synth_studio_1797055147450.jpg',
    bannerUrl: '/src/assets/images/hoppic_forest_banner_1797055147384.jpg',
    bannerText: 'ANALOG LOOPS & CONCRETE',
    bio: 'Demo Creator Account · Analog synth jams and dusk skate plaza visuals.',
    profileTheme: 'midnight',
    profileFont: 'bricolage',
    isDemoAccount: true,
    twoFactorEnabled: false,
    totpSecret: null,
    dataSaverMode: false,
    reducedMotion: false,
    showInboxActivitySummary: true,
    readReceiptsEnabled: true,
    typingIndicatorsEnabled: true,
    recommendationHistoryCount: 2,
    deletionScheduledAt: null,
    deactivatedAt: null,
    restrictionReason: null,
    restrictionExpiresAt: null,
    selfbotStrikes: 0,
    createdAt: now,
  };

  const modUser: StoredUser = {
    id: 'usr_demo_mod_alex',
    email: 'alex.mod@hoppic.local',
    username: 'alex_trust',
    displayName: 'Alex Rivera (Demo Moderator)',
    passwordHash: demoPassHash,
    isVerifiedEmail: true,
    emailVerificationToken: null,
    role: 'moderator',
    triageBadge: null,
    accountState: 'normal',
    creatorStatus: 'approved',
    ageCategory: 'adult',
    avatarUrl: '/src/assets/images/demo_skate_dusk_1797055147185.jpg',
    bannerUrl: '/src/assets/images/hoppic_forest_banner_1797055147384.jpg',
    bannerText: 'HOPPIC MODERATION',
    bio: 'Demo Moderator Account · Reviews creator beta applications and escalated reports. Cannot access Founder Hype promo codes.',
    profileTheme: 'forest',
    profileFont: 'jakarta',
    isDemoAccount: true,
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
    createdAt: now,
  };

  const teenUser: StoredUser = {
    id: 'usr_demo_teen_leo',
    email: 'leo.teen@hoppic.local',
    username: 'leo_frames',
    displayName: 'Leo Vance (Demo Member)',
    passwordHash: demoPassHash,
    isVerifiedEmail: true,
    emailVerificationToken: null,
    role: 'triage_junior',
    triageBadge: 'Report Triage Member',
    accountState: 'normal',
    creatorStatus: 'none',
    ageCategory: 'teen',
    avatarUrl: '/src/assets/images/demo_ceramic_latte_1797055147587.jpg',
    bannerUrl: '/src/assets/images/hoppic_forest_banner_1797055147384.jpg',
    bannerText: 'SKETCHBOOK & FRAMES',
    bio: 'Demo Teen Member & Junior Triage Reviewer · Cannot upload until approved as a creator; blocked from 18+ groups.',
    profileTheme: 'forest',
    profileFont: 'jakarta',
    isDemoAccount: true,
    twoFactorEnabled: false,
    totpSecret: null,
    dataSaverMode: false,
    reducedMotion: false,
    showInboxActivitySummary: true,
    readReceiptsEnabled: true,
    typingIndicatorsEnabled: true,
    recommendationHistoryCount: 1,
    deletionScheduledAt: null,
    deactivatedAt: null,
    restrictionReason: null,
    restrictionExpiresAt: null,
    selfbotStrikes: 0,
    createdAt: now,
  };

  const videos: VideoRecord[] = [
    {
      id: 'vid_seed_canopy',
      creatorId: creatorUser.id,
      creatorUsername: creatorUser.username,
      creatorDisplayName: creatorUser.displayName,
      creatorAvatarUrl: creatorUser.avatarUrl,
      title: 'Morning Sunbeams in the Canopy',
      caption: 'First light hitting the mossy pines after an overnight drizzle. Native 9:16 beta test clip.',
      hashtags: ['forest', 'nature', 'creatorbeta'],
      soundTitle: 'Original Audio · Forest Ambience (Demo)',
      soundPermittedReuse: true,
      videoUrl: '/demo-videos/forest_canopy.mp4',
      posterUrl: '/src/assets/images/demo_forest_canopy_1797055147334.jpg',
      mimeType: 'video/mp4',
      fileSizeBytes: 792576,
      durationSec: 6,
      trimStartSec: 0,
      trimEndSec: 6,
      textOverlay: '',
      visibility: 'public',
      processingStatus: 'ready',
      rightsBasis: 'curated_demo_seed',
      sourceAttribution: 'HopPic Curated Demo Seed · Authorised Preview Asset',
      allowComments: 'everyone',
      allowDownloads: false,
      isDemoSeed: true,
      isFeatured: true,
      likesCount: 0,
      commentsCount: 1,
      repostsCount: 0,
      savesCount: 0,
      viewsCount: 0,
      createdAt: now,
    },
    {
      id: 'vid_seed_skate',
      creatorId: secondCreator.id,
      creatorUsername: secondCreator.username,
      creatorDisplayName: secondCreator.displayName,
      creatorAvatarUrl: secondCreator.avatarUrl,
      title: 'Blue Hour Concrete Bowl',
      caption: 'Testing low-light contrast and smooth motion compression on the mobile player.',
      hashtags: ['skateplaza', 'dusk', 'urban'],
      soundTitle: 'Analog Pulse Loop · Kofi Mensah (Permitted)',
      soundPermittedReuse: true,
      videoUrl: '/demo-videos/skate_dusk.mp4',
      posterUrl: '/src/assets/images/demo_skate_dusk_1797055147185.jpg',
      mimeType: 'video/mp4',
      fileSizeBytes: 439296,
      durationSec: 6,
      trimStartSec: 0,
      trimEndSec: 6,
      textOverlay: '',
      visibility: 'public',
      processingStatus: 'ready',
      rightsBasis: 'curated_demo_seed',
      sourceAttribution: 'HopPic Curated Demo Seed · Authorised Preview Asset',
      allowComments: 'everyone',
      allowDownloads: false,
      isDemoSeed: true,
      isFeatured: false,
      likesCount: 0,
      commentsCount: 0,
      repostsCount: 0,
      savesCount: 0,
      viewsCount: 0,
      createdAt: now,
    },
    {
      id: 'vid_seed_latte',
      creatorId: creatorUser.id,
      creatorUsername: creatorUser.username,
      creatorDisplayName: creatorUser.displayName,
      creatorAvatarUrl: creatorUser.avatarUrl,
      title: 'Stoneware Microfoam Pour',
      caption: 'Sunlit plant studio pour into a matte forest-green ceramic mug.',
      hashtags: ['coffeecraft', 'ceramics', 'studio'],
      soundTitle: 'Original Audio · Ceramic Studio',
      soundPermittedReuse: true,
      videoUrl: '/demo-videos/ceramic_latte.mp4',
      posterUrl: '/src/assets/images/demo_ceramic_latte_1797055147587.jpg',
      mimeType: 'video/mp4',
      fileSizeBytes: 384000,
      durationSec: 6,
      trimStartSec: 0,
      trimEndSec: 6,
      textOverlay: '',
      visibility: 'public',
      processingStatus: 'ready',
      rightsBasis: 'curated_demo_seed',
      sourceAttribution: 'HopPic Curated Demo Seed · Authorised Preview Asset',
      allowComments: 'everyone',
      allowDownloads: false,
      isDemoSeed: true,
      isFeatured: false,
      likesCount: 0,
      commentsCount: 0,
      repostsCount: 0,
      savesCount: 0,
      viewsCount: 0,
      createdAt: now,
    },
    {
      id: 'vid_seed_synth',
      creatorId: secondCreator.id,
      creatorUsername: secondCreator.username,
      creatorDisplayName: secondCreator.displayName,
      creatorAvatarUrl: secondCreator.avatarUrl,
      title: 'Late Night Synth Patch',
      caption: 'Warm amber desk lamp and patch cables before bouncing audio stems.',
      hashtags: ['musicmaker', 'synth', 'sounddesign'],
      soundTitle: 'Sage Room Patch 04 · Kofi Mensah',
      soundPermittedReuse: true,
      videoUrl: '/demo-videos/synth_studio.mp4',
      posterUrl: '/src/assets/images/demo_synth_studio_1797055147450.jpg',
      mimeType: 'video/mp4',
      fileSizeBytes: 481280,
      durationSec: 6,
      trimStartSec: 0,
      trimEndSec: 6,
      textOverlay: '',
      visibility: 'public',
      processingStatus: 'ready',
      rightsBasis: 'curated_demo_seed',
      sourceAttribution: 'HopPic Curated Demo Seed · Authorised Preview Asset',
      allowComments: 'everyone',
      allowDownloads: false,
      isDemoSeed: true,
      isFeatured: true,
      likesCount: 0,
      commentsCount: 0,
      repostsCount: 0,
      savesCount: 0,
      viewsCount: 0,
      createdAt: now,
    },
  ];

  const comments: CommentRecord[] = [
    {
      id: 'cmt_seed_1',
      videoId: 'vid_seed_canopy',
      authorId: secondCreator.id,
      authorUsername: secondCreator.username,
      authorDisplayName: secondCreator.displayName,
      authorAvatarUrl: secondCreator.avatarUrl,
      parentId: null,
      body: 'Clean framing on the sunbeams — zero center UI clutter keeps the trees crisp.',
      imageAttachmentUrl: null,
      isCreatorPick: true,
      likesCount: 0,
      createdAt: now,
    },
  ];

  const groups: CommunityGroupRecord[] = [
    {
      id: 'grp_forest_filmmakers',
      name: 'Forest Frame Collective (Demo)',
      slug: 'forest-frame-collective',
      description: 'Mobile creators sharing natural-light framing, pacing, and colour notes. Open to Teen & Adult accounts.',
      category: 'Creators',
      isPublic: true,
      ageCategory: 'teen',
      bannerUrl: '/src/assets/images/hoppic_forest_banner_1797055147384.jpg',
      level: 1,
      hypePoints: 3,
      memberCount: 2,
      maxMembers: 250,
      isSpotlightDemo: true,
      rules: [
        'Share only footage you filmed or hold written rights to post.',
        'Keep critique constructive and respect creator attribution.',
        'No spam links or automated selfbot activity.',
      ],
      sectionsOrder: ['showcase', 'events', 'chat', 'featured', 'leaderboard', 'activity'],
    },
    {
      id: 'grp_afterhours_producers',
      name: 'Afterhours Synth Lab 18+ (Demo)',
      slug: 'afterhours-synth-lab',
      description: 'Adult (18+) sound designers and late-night venue filmmakers. Private eligibility enforced on join.',
      category: 'Music & Audio',
      isPublic: true,
      ageCategory: 'adult',
      bannerUrl: '/src/assets/images/demo_synth_studio_1797055147450.jpg',
      level: 0,
      hypePoints: 1,
      memberCount: 1,
      maxMembers: 150,
      isSpotlightDemo: false,
      rules: [
        'Adult (18+) eligible members only — Teen accounts are blocked privately.',
        'Credit sample packs and stems clearly.',
      ],
      sectionsOrder: ['chat', 'showcase', 'events', 'featured', 'leaderboard', 'activity'],
    },
  ];

  const events: GroupEventRecord[] = [
    {
      id: 'evt_demo_1',
      groupId: 'grp_forest_filmmakers',
      title: 'Creator Beta Mobile Playback Critique (Demo Event)',
      description: 'Weekly showcase testing low-bandwidth Android playback and caption readability.',
      category: 'Creator Showcase',
      startsAt: new Date(Date.now() + 3 * 24 * 60 * 60 * 1000).toISOString(),
      durationMinutes: 45,
      visibility: 'public',
      capacity: 100,
      goingCount: 1,
      interestedCount: 0,
      isDemoData: true,
    },
  ];

  const creatorApplications: CreatorApplicationRecord[] = [
    {
      id: 'app_demo_pending_leo',
      userId: teenUser.id,
      username: teenUser.username,
      displayName: teenUser.displayName,
      portfolioNote: 'I shoot vertical sketchbook timelapses and framing breakdowns on Android.',
      contentFocus: 'Art & Short Film',
      status: 'pending',
      reviewedBy: null,
      reviewNote: null,
      createdAt: now,
      updatedAt: now,
    },
  ];

  const reports: SafetyReportRecord[] = [
    {
      id: 'rep_demo_non_sensitive',
      reporterId: creatorUser.id,
      targetType: 'comment',
      targetId: 'cmt_seed_1',
      targetLabel: 'Demo Non-Sensitive Triage Test Case',
      reason: 'Testing triage workflow',
      details: 'Sample non-sensitive report visible to Teen Junior Triage and 18+ Triage reviewers.',
      videoTimestampSec: null,
      isAdultSensitive: false,
      status: 'Under review',
      resolutionNote: null,
      appealNote: null,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'rep_demo_adult_sensitive',
      reporterId: modUser.id,
      targetType: 'group',
      targetId: 'grp_afterhours_producers',
      targetLabel: 'Adult-Sensitive Queue Isolation Test',
      reason: '18+ policy verification check',
      details: 'Restricted queue item: hidden from Teen Junior Triage accounts per Section 8 & 9.',
      videoTimestampSec: null,
      isAdultSensitive: true,
      status: 'Escalated',
      resolutionNote: null,
      appealNote: null,
      createdAt: now,
      updatedAt: now,
    },
  ];

  const threads: DirectThreadRecord[] = [
    {
      id: 'thr_trust_safety_system',
      title: 'HopPic Trust & Safety',
      participantIds: ['system_trust_safety'],
      isTrustSafetySystem: true,
      isMessageRequest: false,
      unreadCount: 1,
      lastMessagePreview: 'Welcome to HopPic Creator Beta. Official notices appear only here.',
      updatedAt: now,
    },
    {
      id: 'thr_demo_creators',
      title: 'Kofi Mensah',
      participantIds: [creatorUser.id, secondCreator.id],
      isTrustSafetySystem: false,
      isMessageRequest: false,
      unreadCount: 0,
      lastMessagePreview: 'Sent the clean synth stem for your forest canopy test clip.',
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
    {
      id: 'msg_demo_1',
      threadId: 'thr_demo_creators',
      senderId: secondCreator.id,
      senderName: secondCreator.displayName,
      senderUsername: secondCreator.username,
      isSystemTrustSafety: false,
      body: 'Sent the clean synth stem for your forest canopy test clip.',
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
    },
    users: [creatorUser, secondCreator, modUser, teenUser],
    sessions: [],
    creatorApplications,
    videos,
    follows: [{ followerId: creatorUser.id, followingId: secondCreator.id }],
    videoLikes: [],
    videoSaves: [],
    videoReposts: [],
    comments,
    commentLikes: [],
    groups,
    groupMemberships: [
      { groupId: 'grp_forest_filmmakers', userId: creatorUser.id, role: 'Owner' },
      { groupId: 'grp_forest_filmmakers', userId: secondCreator.id, role: 'Admin' },
      { groupId: 'grp_afterhours_producers', userId: secondCreator.id, role: 'Owner' },
    ],
    events,
    eventRsvps: [{ eventId: 'evt_demo_1', userId: creatorUser.id, status: 'going' }],
    hypePromos: [],
    promoRedemptions: [],
    threads,
    messages,
    reports,
    auditLogs: [
      {
        id: 'aud_init_1',
        actorId: 'system',
        actorUsername: 'system',
        action: 'PLATFORM_INIT',
        targetType: 'config',
        targetId: 'hoppic',
        summary: 'Initialized HopPic Phase 1 & Creator Beta workspace. Founder bootstrap awaiting verified email.',
        createdAt: now,
      },
    ],
  };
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
    const initial = createInitialSeedDatabase();
    fs.writeFileSync(DB_PATH, JSON.stringify(initial, null, 2), 'utf8');
    cachedDb = initial;
    return cachedDb;
  }
  const raw = fs.readFileSync(DB_PATH, 'utf8');
  cachedDb = JSON.parse(raw) as StoredDatabase;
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

export function toPublicUser(db: StoredDatabase, user: StoredUser): PublicUserSummary {
  const followersCount = db.follows.filter((f) => f.followingId === user.id).length;
  const followingCount = db.follows.filter((f) => f.followerId === user.id).length;
  const userVideoIds = new Set(db.videos.filter((v) => v.creatorId === user.id).map((v) => v.id));
  const totalLikesReceived = db.videoLikes.filter((l) => userVideoIds.has(l.videoId)).length;

  return {
    id: user.id,
    username: user.username,
    displayName: user.displayName,
    avatarUrl: user.avatarUrl,
    bannerUrl: user.bannerUrl,
    bannerText: user.bannerText,
    bio: user.bio,
    role: user.role,
    triageBadge: user.triageBadge,
    accountState: user.accountState,
    creatorStatus: user.creatorStatus,
    followersCount,
    followingCount,
    totalLikesReceived,
    profileTheme: user.profileTheme,
    profileFont: user.profileFont,
    isDemoAccount: user.isDemoAccount,
    isVerifiedEmail: user.isVerifiedEmail,
    twoFactorEnabled: user.twoFactorEnabled,
    createdAt: user.createdAt,
  };
}

export function toPrivateAccount(db: StoredDatabase, user: StoredUser): PrivateAccountDetails {
  return {
    ...toPublicUser(db, user),
    email: user.email,
    ageCategory: user.ageCategory,
    dataSaverMode: user.dataSaverMode,
    reducedMotion: user.reducedMotion,
    showInboxActivitySummary: user.showInboxActivitySummary,
    readReceiptsEnabled: user.readReceiptsEnabled,
    typingIndicatorsEnabled: user.typingIndicatorsEnabled,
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

export const HOPPIC_STATUS_LEDGER: PlatformFeatureStatusItem[] = [
  {
    area: 'Phase 1 · Identity & Auth',
    feature: 'Server-Side Founder Bootstrap (HOPPIC_FOUNDER_EMAIL)',
    phase: 'Phase 1',
    status: 'IMPLEMENTED',
    notes: 'Assigns immutable Founder role once after verified email authentication.',
  },
  {
    area: 'Phase 1 · Security',
    feature: 'HTTP-Only Session Cookies, TOTP 2FA & Logout All Devices',
    phase: 'Phase 1',
    status: 'IMPLEMENTED',
    notes: 'Salted scrypt password hashes and RFC-6238 6-digit TOTP codes.',
  },
  {
    area: 'Phase 1 · Safety',
    feature: 'Upload Guard (Magic Bytes) & Secret Send Warning',
    phase: 'Phase 1',
    status: 'TESTED',
    notes: 'Covered by automated unit tests and enforced on API routes.',
  },
  {
    area: 'Phase 2 · Creator Beta',
    feature: 'Creator-Only Upload Gate & Simple Mobile Trim/Overlay Editor',
    phase: 'Phase 2',
    status: 'IMPLEMENTED',
    notes: 'Only approved creators, moderators, or founder may upload/publish.',
  },
  {
    area: 'Phase 3 · Playback & Conversation',
    feature: 'Full-Screen 9:16 Native Video Player & Threaded Conversation',
    phase: 'Phase 3',
    status: 'IMPLEMENTED',
    notes: 'Centre remains pure video footage; image comments allowed, GIFs blocked.',
  },
  {
    area: 'Phase 4/5 · Viewer Feed & Groups',
    feature: 'Demo Preview Feed, Teen/Adult 18+ Groups & Founder Hype Promos',
    phase: 'Phase 4–5',
    status: 'IMPLEMENTED',
    notes: 'Curated local demo clips & groups clearly labelled as Beta Preview.',
  },
  {
    area: 'Phase 6 · Privacy & E2EE',
    feature: 'Audited E2EE Direct Messaging & External Age Verification',
    phase: 'Phase 6',
    status: 'APPROVED / PLANNED',
    notes: 'No fake E2EE lock displayed; transport encryption active until protocol review.',
  },
  {
    area: 'Phase 7 · Expansion',
    feature: 'Cloudflare Stream Transcoding, Bot Hosting & Monetisation',
    phase: 'Phase 7',
    status: 'APPROVED / PLANNED',
    notes: 'Payments strictly postponed until 100K CCU target and legal/guardian review.',
  },
];
