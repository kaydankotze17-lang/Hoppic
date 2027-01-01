/**
 * @file src/shared/types.ts
 * @description Shared TypeScript types for HopPic.
 */

export type PlatformRole =
  | 'founder'
  | 'executive'
  | 'administrator'
  | 'developer'
  | 'moderator'
  | 'support'
  | 'triage_lead'
  | 'triage_member'
  | 'triage_junior'
  | 'approved_creator'
  | 'standard';

export type AccountState = 'normal' | 'limited' | 'suspended';

/**
 * Private age eligibility category.
 * SPEC RULE (Section 11 & 14): ONLY 'teen' or 'adult'. Never shown publicly on profiles.
 */
export type AgeCategory = 'teen' | 'adult';

export type CreatorApplicationStatus = 'none' | 'pending' | 'approved' | 'revoked';

export type ThemeId = 'sapphire' | 'charcoal' | 'white' | 'forest';

export type FontChoice = 'system' | 'dm_sans';

export type TextSizeId = 'small' | 'default' | 'large' | 'xlarge';

export type VideoVisibility = 'public' | 'creator_beta' | 'unlisted' | 'draft';

export type ProcessingStatus = 'quarantined' | 'processing' | 'ready' | 'failed';

export type RightsBasis =
  | 'original_creator'
  | 'creator_licensed'
  | 'authorised_embed';

export type TeamId =
  | 'trust_safety'
  | 'report_triage'
  | 'moderation'
  | 'support'
  | 'creator_relations'
  | 'engineering'
  | 'community';

export type BadgeCategory =
  | 'staff'
  | 'triage'
  | 'creator'
  | 'verification'
  | 'achievement'
  | 'supporter'
  | 'event';

export interface PlatformBadgeRecord {
  id: string;
  label: string;
  category: BadgeCategory;
  description: string;
  awardedAt: string;
}

export interface PublicUserSummary {
  id: string;
  username: string;
  displayName: string;
  avatarUrl: string;
  bannerUrl: string;
  bannerText: string;
  bannerPositionX?: number;
  bannerPositionY?: number;
  bannerZoom?: number;
  bio: string;
  role: PlatformRole;
  triageBadge: string | null;
  teams: TeamId[];
  badges: PlatformBadgeRecord[];
  accountState: AccountState;
  creatorStatus: CreatorApplicationStatus;
  followersCount: number;
  followingCount: number;
  totalLikesReceived: number;
  profileTheme: ThemeId;
  profileFont: FontChoice;
  profileTextSize: TextSizeId;
  isPlus?: boolean;
  appearanceSummary?: {
    transparencyMode: TransparencyMode;
    accentHex: string;
    profileLayout: ProfileLayoutStyle;
    profileDecoration: ProfileDecorationId;
  };
  isVerifiedEmail: boolean;
  twoFactorEnabled: boolean;
  isPendingDeletion?: boolean;
  accountAgeBadge?: AccountAgeBadge;
  hopXp?: {
    xp: number;
    level: number;
    currentLevelXp: number;
    nextLevelXp: number;
    featuredAchievements: Array<{
      id: string;
      name: string;
      iconKey: string;
      rarity: AchievementRarity;
      unlockedAt: string;
    }>;
  };
  hopEvolution?: {
    stageId: HopEvolutionStageId;
    stageName: string;
    badgeLabel: string;
    equippedFrameId: string | null;
    equippedEffectId: string | null;
    equippedBadgeId: string | null;
    streakDays?: number;
  };
  equippedAvatarDecorId?: string | null;
  equippedStoreBannerId?: string | null;
  equippedStoreEffectId?: string | null;
  equippedStoreTitleId?: string | null;
  equippedCommentFlairId?: string | null;
  profileThemePrimary?: string | null;
  profileThemeAccent?: string | null;
  equippedAppThemeId?: string | null;
  createdAt: string;
}

export interface PrivateAccountDetails extends PublicUserSummary {
  /** Never exposed in public feeds; only returned to the authenticated owner. */
  email: string;
  authProvider?: 'email' | 'google';
  ageCategory: AgeCategory;
  isPlus?: boolean;
  plusPlan?: PlusPlanId;
  plusExpiresAt?: string | null;
  appearance?: AppearanceSettings;
  countryCode?: string | null;
  countryOverride?: string | null;
  recState?: UserRecommendationState;
  dataSaverMode: boolean;
  reducedMotion: boolean;
  showInboxActivitySummary: boolean;
  readReceiptsEnabled: boolean;
  typingIndicatorsEnabled: boolean;
  autoArchiveEnabled: boolean;
  storageQuotaBytes: number | null;
  blockedUserIds: string[];
  mutedUserIds: string[];
  recommendationHistoryCount: number;
  notInterestedVideoIds?: string[];
  notInterestedTags?: string[];
  notInterestedCreatorIds?: string[];
  notificationPrefs?: UserNotificationPreferences;
  streakSettings?: {
    timeZone: string;
    friendStreakOptIn: boolean;
  };
  agreedPolicyVersion?: string | null;
  policyAgreedAt?: string | null;
  lastAcknowledgedUpdateVersion?: string | null;
  dismissedUpdateIds?: string[];
  deletionScheduledAt: string | null;
  deactivatedAt: string | null;
  restrictionReason: string | null;
  restrictionExpiresAt: string | null;
  selfbotStrikes: number;
  hopCoins?: number;
  watchRewardProgress?: number;
  totalUniqueVideosWatched?: number;
  ownedStoreItemIds?: string[];
  ownedAppThemeIds?: string[];
  wrappedEligible?: boolean;
  wrappedDecision2026?: 'accepted' | 'declined' | null;
  profileThemePrimary?: string | null;
  profileThemeAccent?: string | null;
  referralCode?: string | null;
  referredByUserId?: string | null;
  referralsCount?: number;
  purchasedHypeCodes?: Array<{
    id: string;
    code: string;
    tierLabel: string;
    hypeAmount: number;
    priceCoins: number;
    purchasedAt: string;
    redeemed?: boolean;
  }>;
}

export type EditCategory =
  | 'Anime edits'
  | 'Movie and TV edits'
  | 'Gaming edits'
  | 'Sports edits'
  | 'Cinematic edits'
  | 'Music edits'
  | 'Creative transitions'
  | 'Other original video edits';

export type VideoStorageClass = 'direct_upload' | 'external_index';

export type ThumbnailStatus = 'pending' | 'ready' | 'failed';

export interface VideoRecord {
  id: string;
  creatorId: string;
  creatorUsername: string;
  creatorDisplayName: string;
  creatorAvatarUrl: string;
  title: string;
  caption: string;
  hashtags: string[];
  topics?: DiscoveryTopic[];
  editCategory?: EditCategory | null;
  isEdit?: boolean;
  storageClass?: VideoStorageClass;
  thumbnailStatus?: ThumbnailStatus;
  editQualityScore?: number;
  duplicateFlagged?: boolean;
  processingError?: string | null;
  language?: string;
  publishedAt?: string;
  safetyClass?: 'safe' | 'restricted' | 'review';
  availabilityStatus?: 'available' | 'broken_embed' | 'deleted';
  lastMetadataRefreshAt?: string | null;
  soundTitle: string;
  soundPermittedReuse: boolean;
  videoUrl: string;
  posterUrl: string;
  mimeType: string;
  fileSizeBytes: number;
  contentHash?: string;
  durationSec: number;
  trimStartSec: number;
  trimEndSec: number;
  textOverlay: string;
  videoFilter?: string;
  isForKids?: boolean;
  visibility: VideoVisibility;
  processingStatus: ProcessingStatus;
  rightsBasis: RightsBasis;
  sourceAttribution: string;
  externalSourceUrl?: string | null;
  externalPlatform?: string | null;
  externalEmbedUrl?: string | null;
  externalAudioUrl?: string | null;
  playbackMode?: 'native_video' | 'upgraded_embed' | 'poster_link';
  allowComments: 'everyone' | 'followers' | 'off';
  allowDownloads: boolean;
  watermarkIncludeCreator?: boolean;
  isFeatured: boolean;
  viralBoostActive?: boolean;
  viralBoostByUserId?: string | null;
  viralBoostAt?: string | null;
  viralSeenViewerIds?: string[];
  isArchived?: boolean;
  archivedAt?: string | null;
  likesCount: number;
  commentsCount: number;
  repostsCount: number;
  savesCount: number;
  downloadsCount: number;
  viewsCount: number;
  createdAt: string;
  viewerHasLiked?: boolean;
  viewerHasSaved?: boolean;
  viewerHasReposted?: boolean;
  viewerFollowsCreator?: boolean;
  recommendationWhy?: string;
  reactionsSummary?: ContentReactionSummary;
  kudosSummary?: CreatorKudosSummary;
  interactivePoll?: InteractivePollRecord | null;
  creatorPrompt?: CreatorPromptQuestion | null;
  replyToVideoId?: string | null;
  replyToSnapshot?: {
    videoId: string;
    title: string;
    creatorId: string;
    creatorUsername: string;
    creatorDisplayName: string;
  } | null;
  collaborators?: Array<{
    userId: string;
    username: string;
    displayName: string;
    avatarUrl: string;
    roleLabel: string;
  }>;
  challengeId?: string | null;
}

export interface ExternalVideoMetadata {
  sourceUrl: string;
  platformName: string;
  originalTitle: string;
  creatorHandle: string;
  posterUrl: string;
  directVideoUrl: string;
  embedUrl: string | null;
  playbackMode: 'native_video' | 'upgraded_embed' | 'poster_link';
  durationSec: number;
}

export type VisitorPlatform = 'android' | 'ios' | 'windows' | 'macos' | 'linux' | 'other';

export interface AppInstallerEntry {
  platform: 'android' | 'ios' | 'windows' | 'macos' | 'linux' | 'web';
  name: string;
  packageLabel: string;
  version: string;
  releaseDate: string;
  available: boolean;
  downloadUrl: string | null;
  fileName: string | null;
  sizeBytes: number | null;
  officialSource: string;
  note: string;
}

export interface AppDistributionInfo {
  version: string;
  releaseDate: string;
  officialSource: string;
  apps: AppInstallerEntry[];
}

export interface CommentRecord {
  id: string;
  videoId: string;
  authorId: string;
  authorUsername: string;
  authorDisplayName: string;
  authorAvatarUrl: string;
  parentId: string | null;
  body: string;
  imageAttachmentUrl: string | null;
  isCreatorPick: boolean;
  likesCount: number;
  viewerHasLiked?: boolean;
  createdAt: string;
}

export type ReportTargetType =
  | 'video'
  | 'comment'
  | 'user'
  | 'avatar'
  | 'bio'
  | 'message'
  | 'group'
  | 'group_message'
  | 'livestream'
  | 'bug_exploit';

export type ReportCategory =
  | 'harassment'
  | 'spam_abuse'
  | 'scam_fraud'
  | 'impersonation'
  | 'copyright_ip'
  | 'minor_safety'
  | 'adult_sensitive'
  | 'self_harm'
  | 'other';

export type ReportStatus =
  | 'Submitted'
  | 'Under Triage Review'
  | 'Escalated to Moderation'
  | 'Decision Made'
  | 'Closed'
  | 'Request more info';

export interface ReportInternalNote {
  id: string;
  authorUsername: string;
  note: string;
  createdAt: string;
}

export interface SafetyReportRecord {
  id: string;
  reporterId: string;
  targetType: ReportTargetType;
  targetId: string;
  targetLabel: string;
  category: ReportCategory;
  reason: string;
  details: string;
  evidenceNote: string;
  videoTimestampSec: number | null;
  isAdultSensitive: boolean;
  status: ReportStatus;
  assignedReviewerId: string | null;
  originalReviewerId: string | null;
  appealReviewerId: string | null;
  resolutionNote: string | null;
  appealNote: string | null;
  internalNotes: ReportInternalNote[];
  mutedOrBlockedTarget: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface CreatorApplicationRecord {
  id: string;
  userId: string;
  username: string;
  displayName: string;
  portfolioNote: string;
  contentFocus: string;
  status: 'pending' | 'approved' | 'revoked';
  reviewedBy: string | null;
  reviewNote: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface DirectMessageRecord {
  id: string;
  threadId: string;
  senderId: string;
  senderName: string;
  senderUsername: string;
  senderAvatarUrl?: string;
  senderDeletedAccount?: boolean;
  isSystemTrustSafety: boolean;
  isDeletedForAll?: boolean;
  deletedForUserIds?: string[];
  messageType?: 'text' | 'image' | 'video' | 'gif' | 'shared_video' | 'voice';
  body: string;
  mediaUrl?: string | null;
  mediaPosterUrl?: string | null;
  audioUrl?: string | null;
  audioDurationSec?: number | null;
  gifProvider?: 'klipy' | 'giphy' | null;
  sharedVideoSnapshot?: {
    id: string;
    title: string;
    creatorUsername: string;
    posterUrl: string;
    videoUrl?: string;
    playbackMode?: 'native_video' | 'upgraded_embed' | 'poster_link';
    externalEmbedUrl?: string | null;
    externalPlatform?: string | null;
  } | null;
  replyToId: string | null;
  replyPreview?: {
    id: string;
    senderName: string;
    body: string;
  } | null;
  readByUserIds?: string[];
  reactions: Record<string, string[]>;
  editedAt: string | null;
  createdAt: string;
}

export interface DirectThreadRecord {
  id: string;
  title: string;
  participantIds: string[];
  isTrustSafetySystem: boolean;
  isMessageRequest: boolean;
  clearedForUserIds?: string[];
  unreadCount: number;
  lastMessagePreview: string;
  updatedAt: string;
  otherUserId?: string;
  otherDisplayName?: string;
  otherUsername?: string;
  otherAvatarUrl?: string;
  otherIsOnline?: boolean;
  otherLastSeenAt?: string | null;
  typingUserIds?: string[];
}

export interface GifItem {
  id: string;
  title: string;
  gifUrl: string;
  previewUrl: string;
  provider: 'klipy' | 'giphy';
  width?: number;
  height?: number;
}

export interface LiveStreamRecord {
  id: string;
  hostUserId: string;
  hostUsername: string;
  hostDisplayName: string;
  hostAvatarUrl: string;
  title: string;
  category: string;
  visibility: 'public' | 'followers' | 'beta_private';
  allowComments: boolean;
  status: 'live' | 'ended';
  thumbnailUrl: string;
  viewerCount: number;
  likesCount: number;
  moderatorIds: string[];
  bannedUserIds: string[];
  startedAt: string;
  endedAt: string | null;
}

export interface LiveCommentRecord {
  id: string;
  streamId: string;
  authorId: string;
  authorUsername: string;
  authorDisplayName: string;
  authorAvatarUrl: string;
  body: string;
  createdAt: string;
}

export interface MutualFriendRecord {
  id: string;
  username: string;
  displayName: string;
  avatarUrl: string;
  isOnline: boolean;
  lastSeenAt: string | null;
  level: number;
  bio: string;
  badges: PlatformBadgeRecord[];
}

export type GroupRole = 'Owner' | 'Admin' | 'Moderator' | 'Helper' | 'VIP' | 'Member';

export type CommunityRolePermission =
  | 'manage_server'
  | 'manage_channels'
  | 'manage_roles'
  | 'manage_messages'
  | 'kick_members'
  | 'ban_members'
  | 'mute_members'
  | 'pin_messages'
  | 'create_events'
  | 'manage_giveaways'
  | 'manage_slowmode'
  | 'send_messages'
  | 'send_voice_messages'
  | 'use_markdown'
  | 'embed_videos'
  | 'attach_files'
  | 'create_polls'
  | 'mention_everyone'
  | 'speak_in_voice'
  | 'share_screen'
  | 'mute_voice_members'
  | 'bypass_automod'
  | 'view_audit_log'
  | 'manage_webhooks';

export interface CommunityCustomRole {
  id: string;
  name: string;
  color: string;
  permissions: CommunityRolePermission[];
  hoist?: boolean;
  position: number;
}

export interface CommunityGroupRecord {
  id: string;
  name: string;
  slug: string;
  description: string;
  category: string;
  isPublic: boolean;
  ageCategory: AgeCategory;
  bannerUrl: string;
  coverUrl?: string;
  creatorId?: string;
  creatorUsername?: string;
  roomChatEnabled?: boolean;
  level: number;
  hypePoints: number;
  memberCount: number;
  maxMembers: number;
  rules: string[];
  sectionsOrder: Array<'chat' | 'showcase' | 'events' | 'leaderboard' | 'featured' | 'activity'>;
  channels?: CommunityChannelRecord[];
  customRoles?: CommunityCustomRole[];
  vanityCode?: string | null;
  discoverable?: boolean;
  createdAt?: string;
  perkLevel?: number;
  ageDays?: number;
  ageWeeks?: number;
  maxStorageBytes?: number;
  maxUploadFileBytes?: number;
  slowmodeSeconds?: number;
  verificationLevel?: 'none' | 'low' | 'medium' | 'high';
  welcomeMessage?: string | null;
  accentHex?: string | null;
  bots?: CommunityBotRecord[];
  giveaways?: CommunityGiveawayRecord[];
  viewerJoined?: boolean;
  viewerRole?: GroupRole | null;
}

export interface CommunityBotCommand {
  trigger: string;
  description: string;
  responseTemplate: string;
}

export interface CommunityBotRecord {
  id: string;
  groupId: string;
  name: string;
  avatarEmoji: string;
  description: string;
  apiTokenMasked: string;
  enabled: boolean;
  commands: CommunityBotCommand[];
  codeSnippet: string;
  invocationsCount: number;
  createdByUserId: string;
  createdAt: string;
}

export interface CommunityGiveawayRecord {
  id: string;
  groupId: string;
  title: string;
  prize: string;
  winnerCount: number;
  endsAt: string;
  status: 'active' | 'ended';
  entrantIds: string[];
  winnerIds: string[];
  winnerUsernames?: string[];
  createdByUserId: string;
  createdAt: string;
}

export interface PulseReplyRecord {
  id: string;
  postId: string;
  authorId: string;
  authorUsername: string;
  authorDisplayName: string;
  authorAvatarUrl: string;
  body: string;
  createdAt: string;
}

export interface PulsePostRecord {
  id: string;
  authorId: string;
  authorUsername: string;
  authorDisplayName: string;
  authorAvatarUrl: string;
  authorDecorId?: string | null;
  authorRole?: PlatformRole;
  body: string;
  mediaUrl?: string | null;
  hashtags: string[];
  likeUserIds: string[];
  repostUserIds: string[];
  bookmarkUserIds: string[];
  replies: PulseReplyRecord[];
  createdAt: string;
}

export interface CommunityChannelRecord {
  id: string;
  name: string;
  category: string;
  kind: 'text' | 'announcement' | 'showcase' | 'voice';
  description?: string;
  slowmodeSeconds?: number;
}

export interface CommunityPollOption {
  id: string;
  label: string;
  voterIds: string[];
}

export interface CommunityPollData {
  question: string;
  options: CommunityPollOption[];
  closed?: boolean;
}

export interface CommunityRoomMessageRecord {
  id: string;
  groupId: string;
  channelId?: string;
  messageType?: 'text' | 'voice' | 'shared_video' | 'poll';
  replyToId?: string | null;
  replyPreview?: { senderUsername: string; body: string } | null;
  reactions?: Record<string, string[]>;
  pinned?: boolean;
  audioUrl?: string | null;
  audioDurationSec?: number | null;
  sharedVideoSnapshot?: {
    id: string;
    title: string;
    creatorUsername: string;
    posterUrl: string;
    videoUrl?: string;
    playbackMode?: 'native_video' | 'upgraded_embed' | 'poster_link';
    externalEmbedUrl?: string | null;
    externalPlatform?: string | null;
  } | null;
  poll?: CommunityPollData | null;
  mentions?: string[];
  senderId: string;
  senderUsername: string;
  senderDisplayName: string;
  senderAvatarUrl: string;
  senderRole: GroupRole;
  body: string;
  editedAt?: string | null;
  createdAt: string;
}

export type AppReleasePlatform = 'android' | 'ios' | 'windows' | 'macos' | 'linux';

export interface AppReleaseRecord {
  id: string;
  platform: AppReleasePlatform;
  version: string;
  packageLabel: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  releaseNotes: string;
  downloadUrl: string;
  /** Optional inline base64 data stored for small direct downloads when no external CDN URL is provided. */
  binaryBase64?: string | null;
  /** Optional relative disk path for large chunked uploads (up to 500 MB) on Node runtime. */
  localFilePath?: string | null;
  uploadedBy: string;
  createdAt: string;
  isLatest: boolean;
}

export interface GroupEventRecord {
  id: string;
  groupId: string;
  hostUserId?: string;
  hostUsername?: string;
  hostDisplayName?: string;
  coverUrl?: string;
  title: string;
  description: string;
  category: string;
  startsAt: string;
  endsAt?: string | null;
  durationMinutes: number;
  eventStatus?: 'scheduled' | 'live' | 'ended';
  liveStreamId?: string | null;
  visibility: 'public' | 'members_only';
  capacity: number;
  goingCount: number;
  interestedCount: number;
  reminderCount?: number;
  viewerRsvp?: 'going' | 'interested' | 'cant_attend' | null;
  viewerReminded?: boolean;
}

export interface HypePromoCodeRecord {
  id: string;
  code: string;
  hypeAmount: number;
  maxRedemptions: number;
  redemptionsCount: number;
  isActive: boolean;
  createdByUserId: string;
  createdAt: string;
  expiresAt: string | null;
}

export interface AuditLogRecord {
  id: string;
  actorId: string;
  actorUsername: string;
  action: string;
  targetType: string;
  targetId: string;
  summary: string;
  createdAt: string;
}

export interface SessionRecord {
  id: string;
  userAgent: string;
  createdAt: string;
  lastSeenAt: string;
  isCurrent: boolean;
}

export type StorageCategory = 'videos' | 'images' | 'attachments';

export type StorageProviderId =
  | 'local_beta'
  | 'bunny'
  | 'supabase'
  | 'cloudinary'
  | 'firebase_storage'
  | 'external_url';

export interface MediaAssetRecord {
  id: string;
  ownerId: string;
  category: StorageCategory;
  kind: 'video' | 'avatar' | 'banner' | 'group_banner' | 'thumbnail' | 'attachment' | 'status';
  url: string;
  provider: StorageProviderId;
  mimeType: string;
  sizeBytes: number;
  sha256: string;
  referenceKey: string;
  status: 'active' | 'replaced_pending_cleanup' | 'deleted';
  createdAt: string;
}

export interface CleanupJobRecord {
  id: string;
  assetId: string;
  url: string;
  provider: StorageProviderId;
  reason: 'asset_replaced' | 'abandoned_temp' | 'orphaned' | 'account_deletion';
  status: 'pending' | 'completed' | 'failed';
  attempts: number;
  lastError: string | null;
  verifiedDeleted: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface DeletionJobRecord {
  id: string;
  userId: string;
  usernameSnapshot: string;
  scheduledFor: string;
  status: 'scheduled' | 'cancelled' | 'processing' | 'completed';
  manifestAssets: Array<{
    assetId: string;
    url: string;
    provider: StorageProviderId;
    deleted: boolean;
  }>;
  sessionsRevoked: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface InactiveMediaRecommendation {
  videoId: string;
  title: string;
  ageDays: number;
  tier: '30d' | '60d' | '90d' | '120d+';
  viewsCount: number;
  suggestion: string;
  isArchived: boolean;
}

export interface AccountStorageInsights {
  accountQuotaBytes: number;
  isCustomQuota: boolean;
  usedBytes: number;
  remainingBytes: number;
  usagePercent: number;
  warningLevel: 'ok' | 'approaching' | 'critical';
  breakdown: Record<StorageCategory, { bytes: number; count: number }>;
  largestFiles: Array<{
    id: string;
    title: string;
    category: StorageCategory;
    sizeBytes: number;
    createdAt: string;
  }>;
  duplicateHintsCount: number;
  inactiveRecommendations: InactiveMediaRecommendation[];
}

export interface DeploymentHistoryRecord {
  id: string;
  version: string;
  environment: string;
  status: 'healthy' | 'rolled_back' | 'canary';
  note: string;
  recordedAt: string;
}

export interface PlatformConfigState {
  publicViewerFeedEnabled: boolean;
  creatorBetaOnlyMode: boolean;
  storageQuotaBytes: number;
  storageUsedBytes: number;
  quarantineCount: number;
  maintenanceMode: boolean;
  maintenanceMessage: string;
  disabledFeatures: {
    uploads: boolean;
    registration: boolean;
    comments: boolean;
    groups: boolean;
  };
  environment: string;
  publicAppUrl?: string | null;
  googleSiteVerification?: string | null;
  bingSiteVerification?: string | null;
  lastBackupExportAt: string | null;
  deploymentHistory: DeploymentHistoryRecord[];
  christmasModeEnabled?: boolean;
  christmasActivatedAt?: string | null;
  christmasActivatedBy?: string | null;
  liveAnnouncement?: {
    id: string;
    title: string;
    message: string;
    severity: 'info' | 'celebration' | 'urgent';
    authorUsername: string;
    createdAt: string;
  } | null;
}

export interface ExternalScrapeStatus {
  status: 'idle' | 'running' | 'completed';
  totalTarget: number;
  totalScraped: number;
  targets: {
    meme: number;
    anime_movie_edits: number;
    educational: number;
    random: number;
  };
  countsByCategory: {
    meme: number;
    anime_movie_edits: number;
    educational: number;
    random: number;
  };
  lastBatchAt: string | null;
  lastError: string | null;
  catalogVersion?: number;
}

export interface TeamApplicationAnswer {
  question: string;
  answer: string;
}

export interface TeamApplicationRecord {
  id: string;
  userId: string;
  username: string;
  displayName: string;
  teamId: TeamId;
  answers: TeamApplicationAnswer[];
  status: 'pending' | 'approved' | 'declined';
  reviewedBy: string | null;
  reviewNote: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface AgeVerificationSubmission {
  id: string;
  userId: string;
  username: string;
  displayName: string;
  selfieDataUrl: string;
  idDocumentDataUrl: string;
  confirmedHumanOnly: boolean;
  status: 'pending' | 'approved' | 'declined';
  reviewedBy: string | null;
  reviewNote: string | null;
  createdAt: string;
  updatedAt: string;
  purgedAt: string | null;
}

export type UserActivityKind =
  | 'video_upload'
  | 'video_like'
  | 'video_save'
  | 'comment'
  | 'status_post'
  | 'report'
  | 'age_verification'
  | 'team_application'
  | 'collaboration_invite'
  | 'challenge_reward'
  | 'room_invite'
  | 'event_reminder'
  | 'achievement_unlocked';

export interface UserActivityItem {
  id: string;
  userId: string;
  kind: UserActivityKind;
  title: string;
  detail: string;
  targetId?: string | null;
  read?: boolean;
  createdAt: string;
}

export interface UserStatusStory {
  id: string;
  userId: string;
  username: string;
  displayName: string;
  avatarUrl: string;
  mediaUrl: string;
  mediaKind: 'text' | 'image' | 'video';
  text: string;
  backgroundTone: string;
  viewsCount: number;
  viewerIds: string[];
  createdAt: string;
  expiresAt: string;
}

export interface SoundSummary {
  slug: string;
  title: string;
  artistLabel: string;
  audioUrl: string;
  usesCount: number;
  totalViews: number;
  isTrending: boolean;
  samplePosterUrl: string;
}

export interface StaffDashboardStats {
  onlineUsersCount: number;
  totalUsersCount: number;
  totalVideosUploadedCount: number;
  totalStorageUsedBytes: number;
  storageQuotaBytes: number;
  pendingReportsCount: number;
  pendingCreatorAppsCount: number;
  pendingTeamAppsCount: number;
  pendingAgeVerificationsCount: number;
  activeViralPushCount: number;
  pendingStaffApplicationsCount?: number;
  pendingAppealsCount?: number;
  pendingSearchReportsCount?: number;
  pendingPromotionsCount?: number;
  pendingProcessingJobsCount?: number;
  flaggedDuplicatesCount?: number;
}

export type TransparencyMode = 'solid' | 'balanced' | 'glass';

export type CommentPanelHeightMode = 'compact' | 'standard' | 'tall';

export type PlusPlanId = 'free' | 'plus_monthly' | 'plus_annual';

export type ProfileLayoutStyle = 'classic' | 'spotlight' | 'showcase';

export type ProfileDecorationId = 'none' | 'aurora_frame' | 'editorial_rule' | 'sage_crest';

export interface SavedThemePreset {
  id: string;
  name: string;
  baseTheme: ThemeId;
  accentHex: string;
  gradientCss: string;
  bgPattern: string;
  transparencyMode: TransparencyMode;
  glassIntensity: number;
}

export interface AppearanceSettings {
  transparencyMode: TransparencyMode;
  accentHex: string;
  gradientPreset: string;
  customGradientCss: string;
  customBgPattern: string;
  glassIntensity: number;
  commentPanelHeight: CommentPanelHeightMode;
  profileLayout: ProfileLayoutStyle;
  profileDecoration: ProfileDecorationId;
  savedThemes: SavedThemePreset[];
  activeSavedThemeId: string | null;
}

export type EnforcementActionType =
  | 'warning'
  | 'limit'
  | 'suspension'
  | 'content_removal'
  | 'termination';

export type EnforcementAppealStatus = 'none' | 'pending' | 'upheld' | 'overturned';

export interface EnforcementDecisionRecord {
  id: string;
  userId: string;
  username: string;
  actionType: EnforcementActionType;
  reason: string;
  policySection: string;
  targetVideoId?: string | null;
  evidenceNote: string;
  internalCaseNote: string;
  actorId: string;
  actorUsername: string;
  expiresAt: string | null;
  appealStatus: EnforcementAppealStatus;
  appealReason: string | null;
  appealOutcomeNote: string | null;
  appealReviewerId: string | null;
  appealSubmittedAt: string | null;
  appealResolvedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export type StaffApplicationStatus =
  | 'Pending'
  | 'Under Review'
  | 'Shortlisted'
  | 'Accepted'
  | 'Declined'
  | 'Withdrawn';

export type StaffPositionOption =
  | 'Community Moderator'
  | 'Report Triage Specialist'
  | 'Member Support Specialist'
  | 'Trust & Safety Reviewer'
  | 'Creator Relations Coordinator';

export interface StaffApplicationAnswerEntry {
  questionNumber: number;
  question: string;
  answer: string;
}

export interface StaffApplicationNote {
  id: string;
  authorId: string;
  authorUsername: string;
  note: string;
  createdAt: string;
}

export interface StaffApplicationHistoryEntry {
  id: string;
  actorUsername: string;
  action: string;
  fromStatus: StaffApplicationStatus | null;
  toStatus: StaffApplicationStatus;
  note: string;
  createdAt: string;
}

export interface StaffApplicationRecord {
  id: string;
  referenceNumber: string;
  userId: string;
  username: string;
  displayName: string;
  ageGroup: '16-17' | '18+';
  parentAware: boolean;
  requiresAdultOversight: boolean;
  preferredPosition: StaffPositionOption;
  answers: StaffApplicationAnswerEntry[];
  agreedToPolicies: boolean;
  status: StaffApplicationStatus;
  permissionsAssigned: boolean;
  assignedRole: PlatformRole | null;
  assignedByUsername: string | null;
  assignedAt: string | null;
  decisionSummary: string | null;
  internalNotes: StaffApplicationNote[];
  history: StaffApplicationHistoryEntry[];
  createdAt: string;
  updatedAt: string;
}

export type SearchSafetyCategory =
  | 'child_safety'
  | 'exploitation_abuse'
  | 'self_harm_danger'
  | 'doxxing_harassment'
  | 'automated_abuse';

export interface SearchSafetyEvaluation {
  allowed: boolean;
  restricted: boolean;
  category: SearchSafetyCategory | null;
  reason: string;
  educationalExceptionApplied: boolean;
}

export interface SearchSafetyPolicyConfig {
  enabled: boolean;
  allowEducationalContext: boolean;
  strictMinorProtection: boolean;
  blockDoxxingQueries: boolean;
  blockAutomationAbuse: boolean;
  updatedAt: string;
}

export interface SearchSafetyStats {
  totalBlocked: number;
  byCategory: Record<SearchSafetyCategory, number>;
  lastBlockedAt: string | null;
}

export interface SearchRestrictionReport {
  id: string;
  reporterUserId: string | null;
  reporterUsername: string;
  queryCategory: SearchSafetyCategory | 'unknown';
  maskedQueryPreview: string;
  userExplanation: string;
  status: 'pending' | 'reviewed_upheld' | 'reviewed_adjusted';
  reviewerNote: string | null;
  reviewedBy: string | null;
  createdAt: string;
  updatedAt: string;
}

export type RegionFeatureKey =
  | 'content_availability'
  | 'age_restricted'
  | 'video_categories'
  | 'search_restrictions'
  | 'ugc'
  | 'plus_storage'
  | 'legal_unavailable'
  | 'promote_ads';

export interface RegionPolicyRecord {
  id: string;
  countryCode: string;
  countryName: string;
  enabled: boolean;
  legalReviewApproved: boolean;
  legalReviewerNote: string;
  effectiveAt: string;
  restrictedFeatures: RegionFeatureKey[];
  restrictedCategories: string[];
  reason: string;
  policyAnchor: string;
  updatedAt: string;
  updatedBy: string;
}

export interface RegionDetectionState {
  countryCode: string;
  countryName: string;
  source: 'cf_header' | 'proxy_header' | 'user_override' | 'fallback';
  isProxyOrVpnAdvisory: boolean;
  lastCheckedAt: string;
  activeRestrictions: RegionFeatureKey[];
  primaryNotice: {
    feature: RegionFeatureKey;
    reason: string;
    policyAnchor: string;
  } | null;
}

export interface RegionCorrectionReport {
  id: string;
  userId: string | null;
  detectedCountry: string;
  requestedCountry: string;
  reason: string;
  createdAt: string;
}

export type DiscoveryTopic =
  | 'Gaming'
  | 'Anime'
  | 'Technology'
  | 'Entertainment'
  | 'Music'
  | 'Education'
  | 'Sports'
  | 'Lifestyle'
  | 'Science'
  | 'Other';

export interface UserRecommendationProfile {
  id: string;
  name: string;
  topics: DiscoveryTopic[];
}

export interface UserRecommendationState {
  selectedTopics: DiscoveryTopic[];
  topicWeights: Partial<Record<DiscoveryTopic, number>>;
  tagWeights: Record<string, number>;
  likedCreatorIds: string[];
  dislikedCreatorIds: string[];
  skippedVideoIds: string[];
  repeatedVideoIds: string[];
  watchSecondsByVideoId: Record<string, number>;
  savedProfiles: UserRecommendationProfile[];
  activeProfileId: string | null;
  resetAt: string | null;
}

export interface RecommendationExplanation {
  videoId: string;
  primaryReason: string;
  signals: Array<{ label: string; weightLabel: string }>;
  isDiscoverySlot: boolean;
  fairnessGuarantee: string;
}

export interface CreatorAnalyticsSummary {
  totalViews: number;
  totalLikes: number;
  totalComments: number;
  totalSaves: number;
  totalShares: number;
  engagementRatePct: number;
  recommendationSharePct: number;
  searchSharePct: number;
  followersSharePct: number;
  reachByDay: Array<{ date: string; views: number; engagement: number }>;
  topVideos: Array<{
    id: string;
    title: string;
    views: number;
    likes: number;
    saves: number;
    topics: DiscoveryTopic[];
  }>;
  antiManipulationNotice: string;
}

export interface IndexerRunRecord {
  id: string;
  actorUsername: string;
  checkedCount: number;
  updatedMetadataCount: number;
  duplicatesFlaggedCount: number;
  brokenEmbedsFlaggedCount: number;
  deletedFlaggedCount: number;
  createdAt: string;
}

export type PromotionStatus =
  | 'Pending Review'
  | 'Active'
  | 'Paused'
  | 'Rejected'
  | 'Completed'
  | 'Cancelled';

export interface PromotionCampaignRecord {
  id: string;
  creatorId: string;
  creatorUsername: string;
  videoId: string;
  videoTitle: string;
  promotionTitle: string;
  targetRegions: string[];
  contentCategory: DiscoveryTopic;
  audienceSetting: 'general_non_sensitive' | 'adult_18_plus_compliant';
  durationDays: number;
  budgetUsdCents: number;
  spentUsdCents: number;
  estimatedImpressions: number;
  impressionsCount: number;
  qualifiedViewsCount: number;
  engagementCount: number;
  status: PromotionStatus;
  paymentVerified: boolean;
  paymentSessionId: string;
  reviewerId: string | null;
  reviewerNote: string | null;
  refundNote: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface PromotionTransactionRecord {
  id: string;
  kind: 'plus' | 'promote';
  userId: string;
  targetId: string;
  providerSessionId: string;
  idempotencyKey: string;
  amountUsdCents: number;
  currency: 'USD';
  status: 'pending_checkout' | 'verified_paid' | 'refunded' | 'failed';
  createdAt: string;
  verifiedAt: string | null;
}

export interface AdReportRecord {
  id: string;
  promotionId: string;
  reporterId: string | null;
  reporterUsername: string;
  reason: string;
  details: string;
  status: 'open' | 'action_taken' | 'dismissed';
  createdAt: string;
}

export interface VideoProcessingJobRecord {
  id: string;
  videoId: string;
  videoTitle: string;
  creatorId: string;
  storageClass: VideoStorageClass;
  jobType: 'transcode_metadata' | 'thumbnail_extract' | 'external_refresh' | 'duplicate_check';
  status: 'pending' | 'processing' | 'ready' | 'failed';
  attempts: number;
  lastError: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface PlatformAnalyticsPayload {
  totalVideos: number;
  directUploadedVideos: number;
  externalIndexedVideos: number;
  editVideosCount: number;
  totalViews: number;
  totalLikes: number;
  totalSaves: number;
  totalComments: number;
  activeUsers5m: number;
  totalSignedUpUsers: number;
  approvedCreatorsCount: number;
  categoryBreakdown: Array<{ category: EditCategory; count: number; totalViews: number }>;
  topicBreakdown: Array<{ topic: DiscoveryTopic; count: number }>;
  uploadsLast7Days: Array<{ date: string; directUploads: number; externalIndexed: number }>;
}

export interface SystemHealthPayload {
  runtime: 'cloudflare_worker' | 'nodejs';
  status: 'healthy' | 'degraded';
  timestamp: string;
  database: {
    provider: 'supabase_postgres' | 'cloudflare_kv' | 'local_json';
    connected: boolean;
    schemaVersion: string;
  };
  objectStorage: {
    activeProvider: 'bunny_cdn' | 'cloudinary' | 'supabase_storage' | 'local_beta';
    cloudinaryConfigured: boolean;
    supabaseConfigured: boolean;
    cdnDeliveryEnabled: boolean;
    maxDirectUploadBytes: number;
    poolUsedBytes: number;
    poolQuotaBytes: number;
  };
  videoCapacity: {
    directUploadsCount: number;
    externalIndexedCount: number;
    trackedMediaAssetsCount: number;
    thumbnailReadyCount: number;
    thumbnailFailedCount: number;
  };
  processingQueue: {
    pendingCount: number;
    processingCount: number;
    readyCount: number;
    failedCount: number;
    recentJobs: VideoProcessingJobRecord[];
  };
  cacheAndBandwidth: {
    entriesCount: number;
    maxEntries: number;
    hits: number;
    misses: number;
    hitRatePct: number;
    invalidations: number;
    bandwidthServedBytes: number;
    requestsServedCount: number;
  };
}

export interface ExternalStorageProviderBenchmark {
  id: 'bunny_net' | 'backblaze_b2' | 'supabase_pro' | 'cloudinary' | 'cloudflare_r2';
  name: string;
  rateLabel: string;
  egressLabel: string;
  cardRequired: boolean;
  billingBadge: string;
  notes: string;
}

export type StoragePaymentRail =
  | 'auto'
  | 'paypal'
  | 'paystack'
  | 'kofi'
  | 'stripe'
  | 'external_checkout'
  | 'preview_hmac';

export interface StorageContributionPack {
  id: 'pack_bunny_100gb' | 'pack_r2_100gb' | 'pack_cloudinary_50gb' | 'pack_supabase_250gb' | 'pack_b2_1tb';
  name: string;
  providerBenchmarkId: ExternalStorageProviderBenchmark['id'];
  providerLabel: string;
  platformStorageGb: number;
  platformStorageBytes: number;
  personalBonusGb: number;
  personalBonusBytes: number;
  plusDays: number;
  plusPlanGranted: Exclude<PlusPlanId, 'free'>;
  totalUsdCents: number;
  estimatedProviderCostCents: number;
  estimatedProcessingFeeCents: number;
  description: string;
}

export interface StorageContributionRecord {
  id: string;
  userId: string;
  username: string;
  packId: StorageContributionPack['id'];
  packName: string;
  providerSessionId: string;
  stripeCheckoutSessionId?: string | null;
  paypalOrderId?: string | null;
  paystackReference?: string | null;
  paystackExpectedMinor?: number | null;
  paystackCurrency?: string | null;
  kofiClaimCode?: string | null;
  idempotencyKey: string;
  amountUsdCents: number;
  currency: 'USD';
  platformStorageBytes: number;
  personalBonusBytes: number;
  plusDays: number;
  billingMode: Exclude<StoragePaymentRail, 'auto'>;
  status: 'pending_checkout' | 'verified_paid' | 'failed';
  createdAt: string;
  verifiedAt: string | null;
}

export interface StorageProvidersDiagnostics {
  activeProvider: 'bunny_cdn' | 'cloudinary' | 'supabase_storage' | 'local_beta' | 'unconfigured';
  localPoolAvailable: boolean;
  bunny: {
    configured: boolean;
    hasStorageZone: boolean;
    hasApiKey: boolean;
    hasPullZoneUrl: boolean;
    missingKeys: string[];
  };
  cloudinary: {
    configured: boolean;
    source: 'split_vars' | 'cloudinary_url' | 'none';
    missingKeys: string[];
  };
  supabase: {
    configured: boolean;
    hasUrl: boolean;
    hasAnonKey: boolean;
    hasServiceRoleKey: boolean;
    bucket: string;
    missingKeys: string[];
  };
}

export type HopXpRuleKey =
  | 'profile_setup'
  | 'video_upload'
  | 'genuine_like_received'
  | 'constructive_comment'
  | 'community_join'
  | 'community_event_rsvp'
  | 'creator_milestone'
  | 'collaboration_action'
  | 'challenge_participation';

export interface HopXpRuleConfig {
  key: HopXpRuleKey;
  label: string;
  xpAmount: number;
  dailyCap: number | null;
  description: string;
}

export interface HopXpTransactionRecord {
  id: string;
  userId: string;
  ruleKey: HopXpRuleKey;
  xpDelta: number;
  reason: string;
  referenceId: string | null;
  dedupeKey: string;
  createdAt: string;
}

export type AchievementCategory =
  | 'creator'
  | 'community'
  | 'collaboration'
  | 'discovery'
  | 'consistency';

export type AchievementRarity = 'common' | 'uncommon' | 'rare' | 'epic';

export interface AchievementDefinition {
  id: string;
  name: string;
  description: string;
  category: AchievementCategory;
  iconKey: string;
  requirementLabel: string;
  targetProgress: number;
  xpReward: number;
  rarity: AchievementRarity;
  rarityBasis: string;
}

export interface UserAchievementState {
  achievementId: string;
  userId: string;
  progress: number;
  unlockedAt: string | null;
}

export interface UserAchievementProgress extends AchievementDefinition {
  progress: number;
  unlocked: boolean;
  unlockedAt: string | null;
  featured: boolean;
}

export interface HopXpProfileSummary {
  userId: string;
  xpTotal: number;
  level: number;
  currentLevelXp: number;
  nextLevelXp: number;
  progressPct: number;
  xpIntoLevel: number;
  xpNeededForNext: number;
  featuredAchievementIds: string[];
  achievements: UserAchievementProgress[];
  recentTransactions: HopXpTransactionRecord[];
  rules: HopXpRuleConfig[];
  latestMilestoneLevel?: number | null;
}

// ============================================================================
// SEGMENT 2 — HOPSTREAKS
// ============================================================================

export interface HopStreakMilestone {
  days: number;
  id: string;
  label: string;
  rewardLabel: string;
}

export interface HopStreakDayRecord {
  userId: string;
  localDay: string; // YYYY-MM-DD in user's local timezone
  kind: 'active' | 'freeze';
  sourceAction: string;
  createdAt: string;
}

export interface FriendStreakSummary {
  friendId: string;
  username: string;
  displayName: string;
  avatarUrl: string;
  sharedStreakDays: number;
  friendCurrentStreak: number;
  bothOptedIn: boolean;
}

export interface HopStreakSummary {
  userId: string;
  timeZone: string;
  todayLocalDay: string;
  currentStreak: number;
  longestStreak: number;
  activeToday: boolean;
  availableFreezes: number;
  maxFreezes: number;
  usedFreezesCount: number;
  friendStreakOptIn: boolean;
  activeDays: string[];
  frozenDays: string[];
  milestones: Array<HopStreakMilestone & { reached: boolean }>;
  nextMilestone: HopStreakMilestone | null;
  friendStreaks: FriendStreakSummary[];
}

// ============================================================================
// SEGMENT 3 — HOPEVOLUTION
// ============================================================================

export type HopEvolutionStageId = 'beginner' | 'rising' | 'established' | 'elite' | 'legendary';

export type HopEvolutionCosmeticType = 'frame' | 'effect' | 'badge' | 'accent_element';

export interface HopEvolutionStageConfig {
  id: HopEvolutionStageId;
  order: number;
  name: string;
  minScore: number;
  badgeLabel: string;
  description: string;
  unlockSummary: string;
}

export interface HopEvolutionCosmetic {
  id: string;
  type: HopEvolutionCosmeticType;
  name: string;
  description: string;
  requiredStageId: HopEvolutionStageId;
  previewToken: string;
}

export interface HopEvolutionSignalBreakdown {
  participationScore: number;
  creatorScore: number;
  communityScore: number;
  collaborationScore: number;
  achievementScore: number;
  consistencyScore: number;
  totalScore: number;
}

export interface HopEvolutionHistoryMarker {
  stageId: HopEvolutionStageId;
  stageName: string;
  reachedAt: string;
  scoreAtUnlock: number;
}

export interface HopEvolutionSummary {
  userId: string;
  stage: HopEvolutionStageConfig;
  nextStage: HopEvolutionStageConfig | null;
  progressPct: number;
  signals: HopEvolutionSignalBreakdown;
  unlockedCosmeticIds: string[];
  availableCosmetics: Array<HopEvolutionCosmetic & { unlocked: boolean }>;
  equippedFrameId: string | null;
  equippedEffectId: string | null;
  equippedBadgeId: string | null;
  historyMarkers: HopEvolutionHistoryMarker[];
  stagesCatalog: HopEvolutionStageConfig[];
}

// ============================================================================
// SEGMENT 4 — LIVE REACTIONS & INTERACTIVE POSTS
// ============================================================================

export type ContentReactionType = 'like' | 'love' | 'laugh' | 'surprised' | 'supportive';

export type ReactionTargetType = 'video' | 'moment' | 'challenge_entry';

export interface ContentReactionRecord {
  id: string;
  targetType: ReactionTargetType;
  targetId: string;
  userId: string;
  reactionType: ContentReactionType;
  createdAt: string;
  updatedAt: string;
}

export interface ContentReactionSummary {
  totalCount: number;
  counts: Record<ContentReactionType, number>;
  viewerReaction: ContentReactionType | null;
}

export type InteractivePostType = 'poll' | 'question' | 'quiz' | 'prompt';

export interface InteractivePollOption {
  id: string;
  label: string;
  votesCount: number;
  pct: number;
  isCorrectOption?: boolean;
}

export interface InteractivePollRecord {
  id: string;
  videoId: string;
  creatorId: string;
  postType: InteractivePostType;
  question: string;
  options: InteractivePollOption[];
  allowVoteChange: boolean;
  showResultsBeforeVote: boolean;
  closesAt: string | null;
  isClosed: boolean;
  totalVotes: number;
  viewerVotedOptionId: string | null;
  createdAt: string;
}

export interface InteractivePollVoteRecord {
  pollId: string;
  userId: string;
  optionId: string;
  updatedAt: string;
}

export interface CreatorPromptQuestion {
  postType: 'question' | 'prompt';
  promptText: string;
  allowReplies: boolean;
}

// ============================================================================
// SEGMENT 5 — HOPCHALLENGES
// ============================================================================

export type ChallengeStatus = 'upcoming' | 'active' | 'completed';

export interface HopChallengeRecord {
  id: string;
  title: string;
  description: string;
  rules: string;
  artworkUrl: string;
  category: EditCategory | 'All Edits';
  status: ChallengeStatus;
  isFeatured: boolean;
  votingEnabled: boolean;
  startsAt: string;
  closesAt: string;
  rewardXp: number;
  rewardBadgeLabel: string;
  createdByUserId: string;
  createdByUsername: string;
  entriesCount: number;
  viewerSubmittedEntryId?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface HopChallengeEntry {
  id: string;
  challengeId: string;
  videoId: string;
  creatorId: string;
  creatorUsername: string;
  creatorDisplayName: string;
  creatorAvatarUrl: string;
  videoTitle: string;
  videoPosterUrl: string;
  videoUrl: string;
  note: string;
  votesCount: number;
  reactionsSummary?: ContentReactionSummary;
  viewerHasVoted?: boolean;
  createdAt: string;
}

export interface ChallengeVoteRecord {
  challengeId: string;
  entryId: string;
  userId: string;
  createdAt: string;
}

// ============================================================================
// SEGMENT 6 — HOPTOGETHER COLLABORATIONS
// ============================================================================

export type CollaborationInviteStatus = 'pending' | 'accepted' | 'declined' | 'removed';

export interface CollaborationInviteRecord {
  id: string;
  inviterId: string;
  inviterUsername: string;
  inviterDisplayName: string;
  inviterAvatarUrl: string;
  inviteeId: string;
  inviteeUsername: string;
  inviteeDisplayName: string;
  inviteeAvatarUrl: string;
  targetType: 'video' | 'draft';
  targetId: string;
  targetTitle: string;
  roleLabel: string;
  status: CollaborationInviteStatus;
  createdAt: string;
  respondedAt: string | null;
}

export interface DraftRevisionEntry {
  id: string;
  actorId: string;
  actorUsername: string;
  summary: string;
  createdAt: string;
}

export interface SharedDraftProject {
  id: string;
  ownerId: string;
  ownerUsername: string;
  ownerDisplayName: string;
  title: string;
  caption: string;
  hashtags: string[];
  soundTitle: string;
  videoFilter: string;
  textOverlay: string;
  clipNotes: string;
  collaboratorIds: string[];
  collaboratorSummaries?: Array<{
    userId: string;
    username: string;
    displayName: string;
    avatarUrl: string;
  }>;
  revisions: DraftRevisionEntry[];
  publishedVideoId: string | null;
  status: 'active' | 'published';
  createdAt: string;
  updatedAt: string;
}

// ============================================================================
// SEGMENT 7 — HOPMOMENTS
// ============================================================================

export type HopMomentAudience = 'public' | 'friends';

export interface HopMomentRecord {
  id: string;
  userId: string;
  username: string;
  displayName: string;
  avatarUrl: string;
  mediaType: 'text' | 'image' | 'video';
  mediaUrl: string;
  caption: string;
  backgroundTone: string;
  audience: HopMomentAudience;
  viewsCount: number;
  viewerIds: string[];
  reactionsSummary: ContentReactionSummary;
  createdAt: string;
  expiresAt: string;
}

// ============================================================================
// SEGMENT 8 — HOPCOLLECTIONS
// ============================================================================

export type HopCollectionVisibility = 'public' | 'private';

export interface HopCollectionItemResolved {
  videoId: string;
  position: number;
  addedAt: string;
  available: boolean;
  unavailableReason: string | null;
  video: VideoRecord | null;
}

export interface HopCollectionRecord {
  id: string;
  ownerId: string;
  ownerUsername: string;
  ownerDisplayName: string;
  title: string;
  description: string;
  coverImageUrl: string;
  visibility: HopCollectionVisibility;
  videoIds: string[];
  itemsCount: number;
  items?: HopCollectionItemResolved[];
  createdAt: string;
  updatedAt: string;
}

// ============================================================================
// SEGMENT 9 — TRENDING NOW & HOPRADAR
// ============================================================================

export interface HopRadarCreatorItem {
  user: PublicUserSummary;
  reason: string;
  originalEditsCount: number;
  evolutionStageName: string;
  viewerFollows: boolean;
}

export interface HopRadarCommunityItem {
  group: CommunityGroupRecord;
  reason: string;
}

// ============================================================================
// SEGMENT 10 — USER NOTIFICATION PREFERENCES
// ============================================================================

export interface UserNotificationPreferences {
  roomInvites: boolean;
  eventReminders: boolean;
  collaborationInvites: boolean;
  challengeUpdates: boolean;
  streakRemindersMuted: boolean;
}

// ============================================================================
// EXPANDED LEGAL POLICIES, UPDATE NOTICES, KUDOS, QUESTS & YEARLY WRAPPED
// ============================================================================

export type LegalPolicyDocumentId =
  | 'terms'
  | 'privacy'
  | 'security'
  | 'guidelines'
  | 'acceptable_use'
  | 'enforcement'
  | 'copyright'
  | 'retention'
  | 'youth_safety'
  | 'billing'
  | 'virtual_currency'
  | 'bot_api'
  | 'live_safety'
  | 'giveaways'
  | 'changelog';

export interface PlatformUpdateAnnouncement {
  id: string;
  version: string;
  title: string;
  summary: string;
  category: 'feature' | 'policy' | 'security' | 'community';
  highlights: string[];
  policyChanged?: boolean;
  affectedDocIds?: LegalPolicyDocumentId[];
  publishedAt: string;
  publishedByUsername: string;
}

export type CreatorKudosType =
  | 'craft'
  | 'transitions'
  | 'audio_sync'
  | 'storytelling'
  | 'inspiring';

export interface CreatorKudosRecord {
  id: string;
  videoId: string;
  creatorId: string;
  giverId: string;
  kudosType: CreatorKudosType;
  createdAt: string;
}

export interface CreatorKudosSummary {
  totalCount: number;
  counts: Record<CreatorKudosType, number>;
  viewerKudos: CreatorKudosType[];
}

export interface HopQuestRecord {
  id: string;
  period: 'daily' | 'weekly';
  title: string;
  description: string;
  target: number;
  progress: number;
  completed: boolean;
  claimed: boolean;
  rewardXp: number;
  rewardLabel: string;
}

export interface HopQuestsSummary {
  dailyKey: string;
  weeklyKey: string;
  quests: HopQuestRecord[];
  completedCount: number;
  claimedCount: number;
  totalXpAvailable: number;
}

export interface LeaderboardEntry {
  rank: number;
  user: PublicUserSummary;
  score: number;
  metricLabel: string;
}

export interface CommunityLeaderboardBundle {
  xpLeaders: LeaderboardEntry[];
  streakLeaders: LeaderboardEntry[];
  kudosLeaders: LeaderboardEntry[];
  challengeLeaders: LeaderboardEntry[];
}

export interface UserWrappedCounters {
  year: number;
  userId: string;
  videosWatched: number;
  watchSeconds: number;
  topicCounts: Record<string, number>;
  categoryCounts: Record<string, number>;
  creatorCounts: Record<string, number>;
  soundCounts: Record<string, number>;
  hourCounts: Record<string, number>;
  lastWatchedAt: string | null;
}

export interface WrappedYearSummary {
  year: number;
  generatedAt: string;
  username: string;
  displayName: string;
  avatarUrl: string;
  hasRealActivity: boolean;
  videosWatched: number;
  estimatedMinutesWatched: number;
  topTopics: Array<{ label: string; count: number }>;
  topCategories: Array<{ label: string; count: number }>;
  topCreator: {
    userId: string;
    username: string;
    displayName: string;
    avatarUrl: string;
    watchesCount: number;
  } | null;
  topSound: { title: string; count: number } | null;
  likesGiven: number;
  savesMade: number;
  reactionsGiven: number;
  kudosGiven: number;
  commentsPosted: number;
  videosUploaded: number;
  likesReceived: number;
  kudosReceived: number;
  challengesJoined: number;
  streakLongestDays: number;
  streakActiveDaysInYear: number;
  xpTotal: number;
  xpLevel: number;
  evolutionStageName: string;
  peakHourLabel: string;
  archetype: {
    title: string;
    tagline: string;
    badgeLabel: string;
  };
  percentileLabel: string;
  funFacts: string[];
}

export interface AccountAgeBadge {
  id: 'newcomer' | 'week' | 'month' | 'quarter' | 'half_year' | 'year' | 'multi_year';
  label: string;
  shortLabel: string;
  daysOld: number;
  colorHex: string;
  iconKey: 'sparkles' | 'clock' | 'calendar' | 'shield' | 'award' | 'crown';
  joinedAt: string;
}

export type HopPetSpecies = 'hopfox' | 'pulsecat' | 'bytebunny' | 'glowowl';
export type HopPetStageId = 'egg' | 'hatchling' | 'buddy' | 'companion' | 'legend';

export interface HopPetRecord {
  id: string;
  userId: string;
  name: string;
  species: HopPetSpecies;
  xp: number;
  level: number;
  stageId: HopPetStageId;
  happiness: number;
  dailyStreak: number;
  longestStreak: number;
  lastActiveDay: string | null;
  lastFedDay: string | null;
  lastPlayedDay: string | null;
  lastChatBonusDay: string | null;
  totalMessagesFed: number;
  adoptedAt: string;
  updatedAt: string;
  history: Array<{ date: string; action: string; xpDelta: number }>;
}







