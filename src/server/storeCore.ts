/**
 * @file src/server/storeCore.ts
 * @description Runtime-agnostic datastore types, schema normalization, public/private projections,
 * and audit logging for HopPic (zero filesystem or Express dependencies — works in both
 * Cloudflare Workers and Node.js).
 */

import crypto from 'node:crypto';
import { computeAccountAgeBadge } from '../shared/companions';
import type {
  AccountState,
  HopPetRecord,
  AdReportRecord,
  AgeCategory,
  AgeVerificationSubmission,
  AppearanceSettings,
  AuditLogRecord,
  ChallengeVoteRecord,
  CleanupJobRecord,
  CollaborationInviteRecord,
  CommentRecord,
  CommunityGroupRecord,
  CommunityRoomMessageRecord,
  ContentReactionRecord,
  CreatorApplicationRecord,
  CreatorApplicationStatus,
  CreatorKudosRecord,
  DeletionJobRecord,
  DirectMessageRecord,
  DirectThreadRecord,
  EnforcementDecisionRecord,
  ExternalScrapeStatus,
  FontChoice,
  GroupEventRecord,
  HopChallengeEntry,
  HopChallengeRecord,
  HopCollectionRecord,
  HopEvolutionHistoryMarker,
  HopEvolutionStageId,
  HopMomentRecord,
  HopStreakDayRecord,
  HopXpTransactionRecord,
  HypePromoCodeRecord,
  IndexerRunRecord,
  InteractivePollRecord,
  InteractivePollVoteRecord,
  LiveCommentRecord,
  LiveStreamRecord,
  MediaAssetRecord,
  PlatformBadgeRecord,
  PlatformConfigState,
  PlatformRole,
  PlatformUpdateAnnouncement,
  PlusPlanId,
  PrivateAccountDetails,
  PromotionCampaignRecord,
  PromotionTransactionRecord,
  PublicUserSummary,
  PulsePostRecord,
  RegionCorrectionReport,
  RegionPolicyRecord,
  SafetyReportRecord,
  SearchRestrictionReport,
  SearchSafetyPolicyConfig,
  SearchSafetyStats,
  SharedDraftProject,
  StaffApplicationRecord,
  StorageContributionRecord,
  TeamApplicationRecord,
  TeamId,
  TextSizeId,
  ThemeId,
  UserAchievementState,
  UserActivityItem,
  UserNotificationPreferences,
  UserRecommendationState,
  UserStatusStory,
  UserWrappedCounters,
  VideoProcessingJobRecord,
  VideoRecord,
} from '../shared/types';
import {
  HOP_EVOLUTION_STAGES,
  createDefaultNotificationPreferences,
  validateTimeZone,
} from '../shared/engagement';
import { computeLevelFromXp, mergeUserAchievements } from '../shared/hopxp';
import {
  CURRENT_SCRAPE_CATALOG_VERSION,
  EXTERNAL_SOURCE_ACCOUNT,
  SCRAPE_CATEGORY_TARGETS,
  SCRAPE_TOTAL_TARGET,
  createEmptyScrapeCounts,
} from '../shared/feedScrollRules';
import {
  DEFAULT_PLATFORM_UPDATES,
  DEFAULT_SEARCH_SAFETY_CONFIG,
  classifyEditCategory,
  computeEditQualityScore,
  createDefaultAppearanceSettings,
  createDefaultRecommendationState,
  createDefaultRegionPolicies,
  extractDiscoveryTopics,
  resolveVideoStorageClass,
} from '../shared/platformEngines';
import { isAiStudioOrigin, normalizeOriginUrl } from '../shared/shareUrl';
import { getEnvVar, type RuntimeEnv } from './runtimeEnv';

export interface StoredUser {
  id: string;
  email: string;
  username: string;
  displayName: string;
  passwordHash: string;
  authProvider: 'email' | 'google';
  googleSub?: string | null;
  isVerifiedEmail: boolean;
  emailVerificationCodeHash: string | null;
  emailVerificationExpiresAt: string | null;
  emailVerificationAttempts: number;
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
  bannerPositionX?: number;
  bannerPositionY?: number;
  bannerZoom?: number;
  bio: string;
  profileTheme: ThemeId;
  profileFont: FontChoice;
  profileTextSize?: TextSizeId;
  isPlus?: boolean;
  plusPlan?: PlusPlanId;
  plusExpiresAt?: string | null;
  appearance?: AppearanceSettings;
  countryCode?: string | null;
  countryOverride?: string | null;
  recState?: UserRecommendationState;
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
  lastSeenAt?: string | null;
  xpTotal?: number;
  xpLevel?: number;
  featuredAchievementIds?: string[];
  dismissedMilestoneLevel?: number;
  streakTimeZone?: string;
  friendStreakOptIn?: boolean;
  streakAvailableFreezes?: number;
  streakUsedFreezesCount?: number;
  evolutionStageId?: HopEvolutionStageId;
  equippedEvolutionFrameId?: string | null;
  equippedEvolutionEffectId?: string | null;
  equippedEvolutionBadgeId?: string | null;
  evolutionHistory?: HopEvolutionHistoryMarker[];
  notInterestedCreatorIds?: string[];
  notificationPrefs?: UserNotificationPreferences;
  agreedPolicyVersion?: string | null;
  policyAgreedAt?: string | null;
  lastAcknowledgedUpdateVersion?: string | null;
  dismissedUpdateIds?: string[];
  hopCoins?: number;
  watchRewardProgress?: number;
  totalUniqueVideosWatched?: number;
  ownedStoreItemIds?: string[];
  ownedAppThemeIds?: string[];
  equippedAvatarDecorId?: string | null;
  equippedStoreBannerId?: string | null;
  equippedStoreEffectId?: string | null;
  equippedStoreTitleId?: string | null;
  equippedCommentFlairId?: string | null;
  equippedAppThemeId?: string | null;
  wrappedSnapshots?: Record<string, import('../shared/types').WrappedYearSummary>;
  wrappedPromptResponses?: Record<string, 'accepted' | 'declined'>;
  purchasedHypeCodes?: Array<{
    id: string;
    code: string;
    tierLabel: string;
    hypeAmount: number;
    priceCoins: number;
    purchasedAt: string;
  }>;
  profileThemePrimary?: string | null;
  profileThemeAccent?: string | null;
  referralCode?: string | null;
  referredByUserId?: string | null;
  referralsCount?: number;
  isEngagementAccount?: boolean;
  engagementTone?: 'casual' | 'chill' | 'observant' | 'dry' | 'curious' | 'hype_lowkey';
  engagementInterests?: string[];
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
  videoProcessingJobs: VideoProcessingJobRecord[];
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
    customRoleIds?: string[];
    mutedUntil?: string | null;
  }>;
  events: GroupEventRecord[];
  eventRsvps: Array<{ eventId: string; userId: string; status: 'going' | 'interested' | 'cant_attend' }>;
  hypePromos: HypePromoCodeRecord[];
  promoRedemptions: Array<{ promoId: string; userId: string; groupId: string; redeemedAt: string }>;
  threads: DirectThreadRecord[];
  messages: DirectMessageRecord[];
  reports: SafetyReportRecord[];
  teamApplications: TeamApplicationRecord[];
  staffApplications: StaffApplicationRecord[];
  enforcementRecords: EnforcementDecisionRecord[];
  searchSafetyConfig: SearchSafetyPolicyConfig;
  searchSafetyStats: SearchSafetyStats;
  searchRestrictionReports: SearchRestrictionReport[];
  regionPolicies: RegionPolicyRecord[];
  regionCorrections: RegionCorrectionReport[];
  indexerRuns: IndexerRunRecord[];
  promotions: PromotionCampaignRecord[];
  promotionTransactions: PromotionTransactionRecord[];
  storageContributions: StorageContributionRecord[];
  adReports: AdReportRecord[];
  ageVerifications: AgeVerificationSubmission[];
  activities: UserActivityItem[];
  statuses: UserStatusStory[];
  liveStreams?: LiveStreamRecord[];
  liveComments?: LiveCommentRecord[];
  xpTransactions?: HopXpTransactionRecord[];
  userAchievements?: UserAchievementState[];
  streakDays?: HopStreakDayRecord[];
  contentReactions?: ContentReactionRecord[];
  interactivePolls?: InteractivePollRecord[];
  interactivePollVotes?: InteractivePollVoteRecord[];
  challenges?: HopChallengeRecord[];
  challengeEntries?: HopChallengeEntry[];
  challengeVotes?: ChallengeVoteRecord[];
  collaborationInvites?: CollaborationInviteRecord[];
  sharedDrafts?: SharedDraftProject[];
  moments?: HopMomentRecord[];
  collections?: HopCollectionRecord[];
  roomMessages?: CommunityRoomMessageRecord[];
  eventReminders?: Array<{ eventId: string; userId: string; createdAt: string }>;
  platformUpdates?: PlatformUpdateAnnouncement[];
  creatorKudos?: CreatorKudosRecord[];
  claimedQuests?: Array<{ key: string; userId: string; questId: string; xpAwarded: number; claimedAt: string }>;
  questDailyProgress?: Record<string, { watches: number; reactions: number; saves: number; comments: number }>;
  userWrappedCounters?: Record<string, UserWrappedCounters>;
  videoViews?: Record<string, string>;
  userPets?: HopPetRecord[];
  pulsePosts?: PulsePostRecord[];
  devConfig?: {
    puterAiToken?: string;
    puterAiModel?: string;
    puterAiEnabled?: boolean;
    updatedAt?: string;
    updatedBy?: string;
  };
  engagementBotsConfig?: import('../shared/engagementBots').EngagementBotConfig;
  engagementActivityLog?: import('../shared/engagementBots').EngagementActivityEntry[];
  appReleases?: import('../shared/types').AppReleaseRecord[];
  auditLogs: AuditLogRecord[];
  scrapeState: ExternalScrapeStatus;
}

export function getFounderConfiguredEmail(env?: RuntimeEnv): string {
  return (getEnvVar('HOPPIC_FOUNDER_EMAIL', env) || 'kaydankotze17@gmail.com').trim().toLowerCase();
}

export function getConfiguredStorageQuotaBytes(env?: RuntimeEnv): number {
  const parsed = Number(getEnvVar('HOPPIC_STORAGE_QUOTA_BYTES', env));
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 1024 * 1024 * 1024;
}

export function resolveEnvPublicAppUrl(env?: RuntimeEnv): string | null {
  const candidates = [getEnvVar('HOPPIC_PUBLIC_URL', env), getEnvVar('APP_URL', env)];
  for (const raw of candidates) {
    const normalized = normalizeOriginUrl(raw);
    if (normalized && !isAiStudioOrigin(normalized)) {
      return normalized;
    }
  }
  return null;
}

export function createCleanInitialDatabase(
  storageUsedBytes = 0,
  env?: RuntimeEnv,
): StoredDatabase {
  const now = new Date().toISOString();
  const environment = getEnvVar('HOPPIC_ENVIRONMENT', env) || 'development';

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
      storageQuotaBytes: getConfiguredStorageQuotaBytes(env),
      storageUsedBytes,
      quarantineCount: 0,
      maintenanceMode: false,
      maintenanceMessage: '',
      disabledFeatures: {
        uploads: false,
        registration: false,
        comments: false,
        groups: false,
      },
      environment,
      publicAppUrl: resolveEnvPublicAppUrl(env),
      lastBackupExportAt: null,
      deploymentHistory: [
        {
          id: 'dep_init_1',
          version: '2026.12.13-prod',
          environment,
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
    videoProcessingJobs: [],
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
    teamApplications: [],
    staffApplications: [],
    enforcementRecords: [],
    searchSafetyConfig: { ...DEFAULT_SEARCH_SAFETY_CONFIG },
    searchSafetyStats: {
      totalBlocked: 0,
      byCategory: {
        child_safety: 0,
        exploitation_abuse: 0,
        self_harm_danger: 0,
        doxxing_harassment: 0,
        automated_abuse: 0,
      },
      lastBlockedAt: null,
    },
    searchRestrictionReports: [],
    regionPolicies: createDefaultRegionPolicies(),
    regionCorrections: [],
    indexerRuns: [],
    promotions: [],
    promotionTransactions: [],
    storageContributions: [],
    adReports: [],
    ageVerifications: [],
    activities: [],
    statuses: [],
    liveStreams: [],
    liveComments: [],
    pulsePosts: [],
    xpTransactions: [],
    userAchievements: [],
    streakDays: [],
    contentReactions: [],
    interactivePolls: [],
    interactivePollVotes: [],
    challenges: [],
    challengeEntries: [],
    challengeVotes: [],
    collaborationInvites: [],
    sharedDrafts: [],
    moments: [],
    collections: [],
    roomMessages: [],
    eventReminders: [],
    platformUpdates: DEFAULT_PLATFORM_UPDATES.map((u) => ({ ...u, highlights: [...u.highlights] })),
    creatorKudos: [],
    claimedQuests: [],
    questDailyProgress: {},
    userWrappedCounters: {},
    videoViews: {},
    userPets: [],
    appReleases: [],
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
    scrapeState: {
      status: 'idle',
      totalTarget: SCRAPE_TOTAL_TARGET,
      totalScraped: 0,
      targets: { ...SCRAPE_CATEGORY_TARGETS },
      countsByCategory: createEmptyScrapeCounts(),
      lastBatchAt: null,
      lastError: null,
      catalogVersion: CURRENT_SCRAPE_CATALOG_VERSION,
    },
  };
}

export function normalizeExistingDb(parsed: StoredDatabase, env?: RuntimeEnv): StoredDatabase {
  if (!parsed.mediaAssets) parsed.mediaAssets = [];
  if (!Array.isArray(parsed.videoProcessingJobs)) parsed.videoProcessingJobs = [];
  if (!parsed.cleanupJobs) parsed.cleanupJobs = [];
  if (!parsed.deletionJobs) parsed.deletionJobs = [];
  if (!parsed.users) parsed.users = [];
  if (!parsed.sessions) parsed.sessions = [];
  if (!parsed.videos) parsed.videos = [];
  if (!parsed.follows) parsed.follows = [];
  if (!parsed.videoLikes) parsed.videoLikes = [];
  if (!parsed.videoSaves) parsed.videoSaves = [];
  if (!parsed.videoReposts) parsed.videoReposts = [];
  if (!parsed.comments) parsed.comments = [];
  if (!parsed.commentLikes) parsed.commentLikes = [];
  if (!parsed.groups) parsed.groups = [];
  if (!parsed.groupMemberships) parsed.groupMemberships = [];
  if (!parsed.events) parsed.events = [];
  if (!parsed.eventRsvps) parsed.eventRsvps = [];
  if (!parsed.hypePromos) parsed.hypePromos = [];
  if (!parsed.promoRedemptions) parsed.promoRedemptions = [];
  if (!parsed.threads) parsed.threads = [];
  if (!parsed.messages) parsed.messages = [];
  if (!parsed.reports) parsed.reports = [];
  if (!parsed.teamApplications) parsed.teamApplications = [];
  if (!Array.isArray(parsed.staffApplications)) parsed.staffApplications = [];
  if (!Array.isArray(parsed.enforcementRecords)) parsed.enforcementRecords = [];
  if (!parsed.searchSafetyConfig) parsed.searchSafetyConfig = { ...DEFAULT_SEARCH_SAFETY_CONFIG };
  if (!parsed.searchSafetyStats) {
    parsed.searchSafetyStats = {
      totalBlocked: 0,
      byCategory: {
        child_safety: 0,
        exploitation_abuse: 0,
        self_harm_danger: 0,
        doxxing_harassment: 0,
        automated_abuse: 0,
      },
      lastBlockedAt: null,
    };
  }
  if (!Array.isArray(parsed.searchRestrictionReports)) parsed.searchRestrictionReports = [];
  if (!Array.isArray(parsed.regionPolicies) || parsed.regionPolicies.length === 0) {
    parsed.regionPolicies = createDefaultRegionPolicies();
  }
  if (!Array.isArray(parsed.regionCorrections)) parsed.regionCorrections = [];
  if (!Array.isArray(parsed.indexerRuns)) parsed.indexerRuns = [];
  if (!Array.isArray(parsed.promotions)) parsed.promotions = [];
  if (!Array.isArray(parsed.promotionTransactions)) parsed.promotionTransactions = [];
  if (!Array.isArray(parsed.storageContributions)) parsed.storageContributions = [];
  if (!Array.isArray(parsed.adReports)) parsed.adReports = [];
  if (!parsed.ageVerifications) parsed.ageVerifications = [];
  if (!parsed.activities) parsed.activities = [];
  if (!parsed.statuses) parsed.statuses = [];
  const nowMs = Date.now();
  parsed.statuses = parsed.statuses.filter((s) => Date.parse(s.expiresAt || '') > nowMs);
  if (!Array.isArray(parsed.liveStreams)) parsed.liveStreams = [];
  if (!Array.isArray(parsed.liveComments)) parsed.liveComments = [];
  if (!Array.isArray(parsed.xpTransactions)) parsed.xpTransactions = [];
  if (!Array.isArray(parsed.userAchievements)) parsed.userAchievements = [];
  if (!Array.isArray(parsed.streakDays)) parsed.streakDays = [];
  if (!Array.isArray(parsed.contentReactions)) parsed.contentReactions = [];
  if (!Array.isArray(parsed.interactivePolls)) parsed.interactivePolls = [];
  if (!Array.isArray(parsed.interactivePollVotes)) parsed.interactivePollVotes = [];
  if (!Array.isArray(parsed.challenges)) parsed.challenges = [];
  if (!Array.isArray(parsed.challengeEntries)) parsed.challengeEntries = [];
  if (!Array.isArray(parsed.challengeVotes)) parsed.challengeVotes = [];
  if (!Array.isArray(parsed.collaborationInvites)) parsed.collaborationInvites = [];
  if (!Array.isArray(parsed.sharedDrafts)) parsed.sharedDrafts = [];
  if (!Array.isArray(parsed.moments)) parsed.moments = [];
  parsed.moments = parsed.moments.filter((m) => Date.parse(m.expiresAt || '') > nowMs);
  if (!Array.isArray(parsed.collections)) parsed.collections = [];
  if (!Array.isArray(parsed.roomMessages)) parsed.roomMessages = [];
  if (!Array.isArray(parsed.appReleases)) parsed.appReleases = [];
  if (!Array.isArray(parsed.eventReminders)) parsed.eventReminders = [];
  if (!Array.isArray(parsed.platformUpdates) || parsed.platformUpdates.length === 0) {
    parsed.platformUpdates = DEFAULT_PLATFORM_UPDATES.map((u) => ({ ...u, highlights: [...u.highlights] }));
  } else {
    for (const def of DEFAULT_PLATFORM_UPDATES) {
      if (!parsed.platformUpdates.some((u) => u.id === def.id)) {
        parsed.platformUpdates.unshift({ ...def, highlights: [...def.highlights] });
      }
    }
  }
  if (!Array.isArray(parsed.creatorKudos)) parsed.creatorKudos = [];
  if (!Array.isArray(parsed.claimedQuests)) parsed.claimedQuests = [];
  if (!parsed.questDailyProgress || typeof parsed.questDailyProgress !== 'object') {
    parsed.questDailyProgress = {};
  }
  if (!parsed.userWrappedCounters || typeof parsed.userWrappedCounters !== 'object') {
    parsed.userWrappedCounters = {};
  }
  if (!parsed.videoViews || typeof parsed.videoViews !== 'object') {
    parsed.videoViews = {};
  }
  if (!Array.isArray(parsed.userPets)) {
    parsed.userPets = [];
  }
  if (!parsed.auditLogs) parsed.auditLogs = [];
  if (!parsed.creatorApplications) parsed.creatorApplications = [];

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
    parsed.config.environment = getEnvVar('HOPPIC_ENVIRONMENT', env) || 'development';
  }
  if (!parsed.config.deploymentHistory) {
    parsed.config.deploymentHistory = [];
  }
  if (parsed.config.publicAppUrl) {
    const normalized = normalizeOriginUrl(parsed.config.publicAppUrl);
    parsed.config.publicAppUrl = normalized && !isAiStudioOrigin(normalized) ? normalized : null;
  } else {
    parsed.config.publicAppUrl = resolveEnvPublicAppUrl(env);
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
    if (typeof u.isPlus !== 'boolean') u.isPlus = false;
    if (!u.plusPlan) u.plusPlan = u.isPlus ? 'plus_monthly' : 'free';
    if (!u.appearance) u.appearance = createDefaultAppearanceSettings();
    if (!u.recState) u.recState = createDefaultRecommendationState();
    if (typeof u.xpTotal !== 'number' || u.xpTotal < 0) u.xpTotal = 0;
    if (typeof u.xpLevel !== 'number' || u.xpLevel < 1) u.xpLevel = 1;
    if (!Array.isArray(u.featuredAchievementIds)) u.featuredAchievementIds = [];
    if (!u.streakTimeZone) u.streakTimeZone = 'UTC';
    if (typeof u.friendStreakOptIn !== 'boolean') u.friendStreakOptIn = false;
    if (typeof u.streakAvailableFreezes !== 'number') u.streakAvailableFreezes = 1;
    if (typeof u.streakUsedFreezesCount !== 'number') u.streakUsedFreezesCount = 0;
    if (!u.evolutionStageId) u.evolutionStageId = 'beginner';
    if (u.equippedEvolutionFrameId === undefined) u.equippedEvolutionFrameId = null;
    if (u.equippedEvolutionEffectId === undefined) u.equippedEvolutionEffectId = null;
    if (u.equippedEvolutionBadgeId === undefined) u.equippedEvolutionBadgeId = null;
    if (!Array.isArray(u.evolutionHistory)) u.evolutionHistory = [];
    if (!Array.isArray(u.notInterestedCreatorIds)) u.notInterestedCreatorIds = [];
    if (!u.notificationPrefs) u.notificationPrefs = createDefaultNotificationPreferences();
    if (!Array.isArray(u.dismissedUpdateIds)) u.dismissedUpdateIds = [];
  }
  for (const v of parsed.videos) {
    if (typeof v.downloadsCount !== 'number') v.downloadsCount = 0;
    if (typeof v.watermarkIncludeCreator !== 'boolean') v.watermarkIncludeCreator = true;
    if (!v.videoFilter) v.videoFilter = 'none';
    if (typeof v.isForKids !== 'boolean') v.isForKids = false;
    if (typeof v.viralBoostActive !== 'boolean') v.viralBoostActive = false;
    if (!Array.isArray(v.viralSeenViewerIds)) v.viralSeenViewerIds = [];
    if (v.externalSourceUrl === undefined) v.externalSourceUrl = null;
    if (v.externalPlatform === undefined) v.externalPlatform = null;
    if (v.externalEmbedUrl === undefined) v.externalEmbedUrl = null;
    if (v.externalAudioUrl === undefined) v.externalAudioUrl = null;
    if (!v.playbackMode) {
      v.playbackMode = v.videoUrl ? 'native_video' : v.externalEmbedUrl ? 'upgraded_embed' : 'poster_link';
    }
    if (!Array.isArray(v.topics) || v.topics.length === 0) {
      v.topics = extractDiscoveryTopics(v);
    }
    if (!v.language) v.language = 'en';
    if (!v.publishedAt) v.publishedAt = v.createdAt;
    if (!v.safetyClass) v.safetyClass = 'safe';
    if (!v.availabilityStatus) v.availabilityStatus = 'available';
    if (!v.storageClass) v.storageClass = resolveVideoStorageClass(v);
    if (!v.thumbnailStatus) v.thumbnailStatus = v.posterUrl ? 'ready' : v.videoUrl ? 'ready' : 'pending';
    if (v.editCategory === undefined || typeof v.isEdit !== 'boolean') {
      const classified = classifyEditCategory(v);
      v.editCategory = v.editCategory ?? classified.editCategory;
      if (typeof v.isEdit !== 'boolean') v.isEdit = classified.isEdit;
    }
    if (typeof v.editQualityScore !== 'number') {
      const qual = computeEditQualityScore(v);
      v.editQualityScore = qual.eligible ? qual.score : 0;
    }
    if (typeof v.duplicateFlagged !== 'boolean') v.duplicateFlagged = false;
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
  const needsModernCatalogUpgrade =
    !parsed.scrapeState ||
    typeof parsed.scrapeState !== 'object' ||
    (parsed.scrapeState.catalogVersion || 1) < CURRENT_SCRAPE_CATALOG_VERSION;

  if (needsModernCatalogUpgrade) {
    // Purge legacy pre-2000 / unfiltered external scrape entries while keeping real user uploads/data intact
    parsed.videos = parsed.videos.filter(
      (v) => v.creatorId !== EXTERNAL_SOURCE_ACCOUNT.id && !v.id.startsWith('vid_ext_'),
    );
    parsed.scrapeState = {
      status: 'idle',
      totalTarget: SCRAPE_TOTAL_TARGET,
      totalScraped: 0,
      targets: { ...SCRAPE_CATEGORY_TARGETS },
      countsByCategory: createEmptyScrapeCounts(),
      lastBatchAt: null,
      lastError: null,
      catalogVersion: CURRENT_SCRAPE_CATALOG_VERSION,
    };
  } else {
    parsed.scrapeState.targets = { ...SCRAPE_CATEGORY_TARGETS };
    parsed.scrapeState.totalTarget = SCRAPE_TOTAL_TARGET;
    parsed.scrapeState.catalogVersion = CURRENT_SCRAPE_CATALOG_VERSION;
    parsed.scrapeState.countsByCategory = {
      ...createEmptyScrapeCounts(),
      ...(parsed.scrapeState.countsByCategory || {}),
    };
    if (parsed.scrapeState.status === 'running') {
      parsed.scrapeState.status = 'idle';
    }
  }
  return parsed;
}

export function ensureExternalSourceAccount(db: StoredDatabase): StoredUser {
  const existing = db.users.find(
    (u) => u.id === EXTERNAL_SOURCE_ACCOUNT.id || u.username.toLowerCase() === EXTERNAL_SOURCE_ACCOUNT.username,
  );
  if (existing) {
    if (existing.displayName !== EXTERNAL_SOURCE_ACCOUNT.displayName) {
      existing.displayName = EXTERNAL_SOURCE_ACCOUNT.displayName;
    }
    if (existing.role === 'standard') {
      existing.role = 'approved_creator';
    }
    existing.creatorStatus = 'approved';
    existing.accountState = 'normal';
    existing.isVerifiedEmail = true;
    return existing;
  }

  const now = new Date().toISOString();
  const created: StoredUser = {
    id: EXTERNAL_SOURCE_ACCOUNT.id,
    email: EXTERNAL_SOURCE_ACCOUNT.email,
    username: EXTERNAL_SOURCE_ACCOUNT.username,
    displayName: EXTERNAL_SOURCE_ACCOUNT.displayName,
    passwordHash: `disabled:${crypto.randomBytes(24).toString('hex')}`,
    authProvider: 'email',
    googleSub: null,
    isVerifiedEmail: true,
    emailVerificationCodeHash: null,
    emailVerificationExpiresAt: null,
    emailVerificationAttempts: 0,
    passwordResetCodeHash: null,
    passwordResetExpiresAt: null,
    passwordResetAttempts: 0,
    role: 'approved_creator',
    triageBadge: null,
    teams: [],
    badges: [
      {
        id: 'badge_external_source_official',
        label: 'External Source',
        category: 'verification',
        description: 'Official HopPic curated account for public external social & archive videos.',
        awardedAt: now,
      },
    ],
    accountState: 'normal',
    creatorStatus: 'approved',
    ageCategory: 'adult',
    avatarUrl: '',
    bannerUrl: '',
    bannerText: 'External Source Videos',
    bio: 'Public external videos aggregated from social platforms and open media archives with full source attribution.',
    profileTheme: 'charcoal',
    profileFont: 'system',
    profileTextSize: 'default',
    twoFactorEnabled: false,
    totpSecret: null,
    dataSaverMode: false,
    reducedMotion: false,
    showInboxActivitySummary: false,
    readReceiptsEnabled: false,
    typingIndicatorsEnabled: false,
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
    createdAt: now,
  };
  db.users.push(created);
  return created;
}

export function toPublicUser(db: StoredDatabase, user: StoredUser): PublicUserSummary {
  const followersCount = db.follows.filter((f) => f.followingId === user.id).length;
  const followingCount = db.follows.filter((f) => f.followerId === user.id).length;
  const userVideoIds = new Set(db.videos.filter((v) => v.creatorId === user.id && !v.isArchived).map((v) => v.id));
  const totalLikesReceived = db.videoLikes.filter((l) => userVideoIds.has(l.videoId)).length;
  const theme: ThemeId =
    user.profileTheme === 'sapphire'
      ? 'sapphire'
      : user.profileTheme === 'white'
      ? 'white'
      : user.profileTheme === 'forest'
      ? 'forest'
      : 'charcoal';

  const appearance = user.appearance || createDefaultAppearanceSettings();
  const xpTotal = typeof user.xpTotal === 'number' ? user.xpTotal : 0;
  const levelInfo = computeLevelFromXp(xpTotal, user.xpLevel || 1);
  const mergedAchievements = mergeUserAchievements(
    user.id,
    db.userAchievements || [],
    user.featuredAchievementIds || [],
  );
  const featuredAchievements = mergedAchievements
    .filter((a) => a.featured && a.unlocked && a.unlockedAt)
    .slice(0, 3)
    .map((a) => ({
      id: a.id,
      name: a.name,
      iconKey: a.iconKey,
      rarity: a.rarity,
      unlockedAt: a.unlockedAt!,
    }));

  const stageCfg =
    HOP_EVOLUTION_STAGES.find((s) => s.id === (user.evolutionStageId || 'beginner')) ||
    HOP_EVOLUTION_STAGES[0];
  const streakDaysCount = (db.streakDays || []).filter(
    (s) => s.userId === user.id && s.kind === 'active',
  ).length;

  return {
    id: user.id,
    username: user.username,
    displayName: user.displayName,
    avatarUrl: user.avatarUrl || '',
    bannerUrl: user.bannerUrl || '',
    bannerText: user.bannerText,
    bannerPositionX: typeof user.bannerPositionX === 'number' ? user.bannerPositionX : 50,
    bannerPositionY: typeof user.bannerPositionY === 'number' ? user.bannerPositionY : 50,
    bannerZoom: typeof user.bannerZoom === 'number' ? user.bannerZoom : 1,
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
    isPlus: Boolean(user.isPlus),
    appearanceSummary: {
      transparencyMode: appearance.transparencyMode,
      accentHex: appearance.accentHex,
      profileLayout: appearance.profileLayout || 'classic',
      profileDecoration: appearance.profileDecoration || 'none',
    },
    isVerifiedEmail: user.isVerifiedEmail,
    twoFactorEnabled: user.twoFactorEnabled,
    isPendingDeletion: Boolean(user.deletionScheduledAt),
    accountAgeBadge: computeAccountAgeBadge(user.createdAt),
    hopXp: {
      xp: xpTotal,
      level: levelInfo.level,
      currentLevelXp: levelInfo.currentLevelXp,
      nextLevelXp: levelInfo.nextLevelXp,
      featuredAchievements,
    },
    hopEvolution: {
      stageId: stageCfg.id,
      stageName: stageCfg.name,
      badgeLabel: stageCfg.badgeLabel,
      equippedFrameId: user.equippedEvolutionFrameId ?? null,
      equippedEffectId: user.equippedEvolutionEffectId ?? null,
      equippedBadgeId: user.equippedEvolutionBadgeId ?? null,
      streakDays: streakDaysCount,
    },
    equippedAvatarDecorId: user.equippedAvatarDecorId ?? null,
    equippedStoreBannerId: user.equippedStoreBannerId ?? null,
    equippedStoreEffectId: user.equippedStoreEffectId ?? null,
    equippedStoreTitleId: user.equippedStoreTitleId ?? null,
    equippedCommentFlairId: user.equippedCommentFlairId ?? null,
    equippedAppThemeId: user.equippedAppThemeId ?? null,
    profileThemePrimary: user.profileThemePrimary ?? null,
    profileThemeAccent: user.profileThemeAccent ?? null,
    createdAt: user.createdAt,
  };
}

export function toPrivateAccount(db: StoredDatabase, user: StoredUser): PrivateAccountDetails {
  return {
    ...toPublicUser(db, user),
    email: user.email,
    authProvider: user.authProvider || 'email',
    ageCategory: user.ageCategory,
    isPlus: Boolean(user.isPlus),
    plusPlan: user.plusPlan || (user.isPlus ? 'plus_monthly' : 'free'),
    plusExpiresAt: user.plusExpiresAt || null,
    appearance: user.appearance || createDefaultAppearanceSettings(),
    countryCode: user.countryCode || null,
    countryOverride: user.countryOverride || null,
    recState: user.recState || createDefaultRecommendationState(),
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
    notInterestedCreatorIds: user.notInterestedCreatorIds || [],
    notificationPrefs: user.notificationPrefs || createDefaultNotificationPreferences(),
    streakSettings: {
      timeZone: validateTimeZone(user.streakTimeZone),
      friendStreakOptIn: Boolean(user.friendStreakOptIn),
    },
    agreedPolicyVersion: user.agreedPolicyVersion ?? null,
    policyAgreedAt: user.policyAgreedAt ?? null,
    lastAcknowledgedUpdateVersion: user.lastAcknowledgedUpdateVersion ?? null,
    dismissedUpdateIds: user.dismissedUpdateIds || [],
    recommendationHistoryCount: user.recommendationHistoryCount,
    deletionScheduledAt: user.deletionScheduledAt,
    deactivatedAt: user.deactivatedAt,
    restrictionReason: user.restrictionReason,
    restrictionExpiresAt: user.restrictionExpiresAt,
    selfbotStrikes: user.selfbotStrikes,
    hopCoins: Math.max(0, Math.floor(Number(user.hopCoins) || 0)),
    watchRewardProgress: Math.max(0, Math.floor(Number(user.watchRewardProgress) || 0)),
    totalUniqueVideosWatched: Math.max(0, Math.floor(Number(user.totalUniqueVideosWatched) || 0)),
    ownedStoreItemIds: Array.isArray(user.ownedStoreItemIds) ? user.ownedStoreItemIds : [],
    ownedAppThemeIds: Array.isArray(user.ownedAppThemeIds) ? user.ownedAppThemeIds : [],
    wrappedEligible: (() => {
      const createdMs = Date.parse(user.createdAt || '');
      if (!Number.isFinite(createdMs)) return false;
      const ageDays = (Date.now() - createdMs) / 86_400_000;
      return ageDays >= 7;
    })(),
    wrappedDecision2026: user.wrappedPromptResponses?.['2026'] ?? null,
    purchasedHypeCodes: Array.isArray(user.purchasedHypeCodes)
      ? user.purchasedHypeCodes.map((entry) => {
          const promo = db.hypePromos.find((p) => p.code === entry.code);
          return {
            ...entry,
            redeemed: Boolean(promo && promo.redemptionsCount >= promo.maxRedemptions),
          };
        })
      : [],
    profileThemePrimary: user.profileThemePrimary ?? null,
    profileThemeAccent: user.profileThemeAccent ?? null,
    referralCode: user.referralCode ?? null,
    referredByUserId: user.referredByUserId ?? null,
    referralsCount: Math.max(0, Math.floor(Number(user.referralsCount) || 0)),
    createdAt: user.createdAt,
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
