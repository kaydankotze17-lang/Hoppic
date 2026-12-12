/**
 * @file src/shared/types.ts
 * @description Shared TypeScript types for HopPic Flow.
 *
 * Beginner Note:
 * Keeping types in a shared folder lets both our Express server (`server.ts`)
 * and our React frontend (`src/`) agree on the exact shape of every user,
 * video, comment, group, and safety report.
 */

export type PlatformRole =
  | 'founder'
  | 'moderator'
  | 'triage_lead'
  | 'triage_member'
  | 'triage_junior'
  | 'approved_creator'
  | 'standard';

export type AccountState = 'normal' | 'limited' | 'suspended';

/**
 * Private age eligibility category.
 * SPEC RULE (Section 8): ONLY 'teen' or 'adult'. Never shown publicly on profiles.
 */
export type AgeCategory = 'teen' | 'adult';

export type CreatorApplicationStatus = 'none' | 'pending' | 'approved' | 'revoked';

export type ThemeId = 'forest' | 'midnight' | 'ember' | 'nightlife';

export type FontChoice = 'jakarta' | 'outfit' | 'bricolage';

export type VideoVisibility = 'public' | 'creator_beta' | 'unlisted' | 'draft';

export type ProcessingStatus = 'quarantined' | 'processing' | 'ready' | 'failed';

export type RightsBasis =
  | 'original_creator'
  | 'creator_licensed'
  | 'curated_demo_seed'
  | 'authorised_embed';

export type FeatureStatus =
  | 'APPROVED / PLANNED'
  | 'PROPOSED'
  | 'IN DEVELOPMENT'
  | 'IMPLEMENTED'
  | 'TESTED'
  | 'RELEASED';

export interface PublicUserSummary {
  id: string;
  username: string;
  displayName: string;
  avatarUrl: string;
  bannerUrl: string;
  bannerText: string;
  bio: string;
  role: PlatformRole;
  triageBadge: string | null;
  accountState: AccountState;
  creatorStatus: CreatorApplicationStatus;
  followersCount: number;
  followingCount: number;
  totalLikesReceived: number;
  profileTheme: ThemeId;
  profileFont: FontChoice;
  isDemoAccount: boolean;
  isVerifiedEmail: boolean;
  twoFactorEnabled: boolean;
  createdAt: string;
}

export interface PrivateAccountDetails extends PublicUserSummary {
  /** Never exposed in public feeds; only returned to the authenticated owner. */
  email: string;
  ageCategory: AgeCategory;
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
}

export interface VideoRecord {
  id: string;
  creatorId: string;
  creatorUsername: string;
  creatorDisplayName: string;
  creatorAvatarUrl: string;
  title: string;
  caption: string;
  hashtags: string[];
  soundTitle: string;
  soundPermittedReuse: boolean;
  videoUrl: string;
  posterUrl: string;
  mimeType: string;
  fileSizeBytes: number;
  durationSec: number;
  trimStartSec: number;
  trimEndSec: number;
  textOverlay: string;
  visibility: VideoVisibility;
  processingStatus: ProcessingStatus;
  rightsBasis: RightsBasis;
  sourceAttribution: string;
  allowComments: 'everyone' | 'followers' | 'off';
  allowDownloads: boolean;
  isDemoSeed: boolean;
  isFeatured: boolean;
  likesCount: number;
  commentsCount: number;
  repostsCount: number;
  savesCount: number;
  viewsCount: number;
  createdAt: string;
  viewerHasLiked?: boolean;
  viewerHasSaved?: boolean;
  viewerHasReposted?: boolean;
  viewerFollowsCreator?: boolean;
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
  | 'group';

export type ReportStatus =
  | 'Received'
  | 'Under review'
  | 'Escalated'
  | 'Rejected'
  | 'Request more info'
  | 'Resolved';

export interface SafetyReportRecord {
  id: string;
  reporterId: string;
  targetType: ReportTargetType;
  targetId: string;
  targetLabel: string;
  reason: string;
  details: string;
  videoTimestampSec: number | null;
  isAdultSensitive: boolean;
  status: ReportStatus;
  resolutionNote: string | null;
  appealNote: string | null;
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
  isSystemTrustSafety: boolean;
  body: string;
  replyToId: string | null;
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
  unreadCount: number;
  lastMessagePreview: string;
  updatedAt: string;
}

export type GroupRole = 'Owner' | 'Admin' | 'Moderator' | 'Helper' | 'VIP' | 'Member';

export interface CommunityGroupRecord {
  id: string;
  name: string;
  slug: string;
  description: string;
  category: string;
  isPublic: boolean;
  ageCategory: AgeCategory;
  bannerUrl: string;
  level: number;
  hypePoints: number;
  memberCount: number;
  maxMembers: number;
  isSpotlightDemo: boolean;
  rules: string[];
  sectionsOrder: Array<'chat' | 'showcase' | 'events' | 'leaderboard' | 'featured' | 'activity'>;
  viewerJoined?: boolean;
  viewerRole?: GroupRole | null;
}

export interface GroupEventRecord {
  id: string;
  groupId: string;
  title: string;
  description: string;
  category: string;
  startsAt: string;
  durationMinutes: number;
  visibility: 'public' | 'members_only';
  capacity: number;
  goingCount: number;
  interestedCount: number;
  isDemoData: boolean;
  viewerRsvp?: 'going' | 'interested' | 'cant_attend' | null;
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

export interface PlatformFeatureStatusItem {
  area: string;
  feature: string;
  phase: string;
  status: FeatureStatus;
  notes: string;
}

export interface PlatformConfigState {
  publicViewerFeedEnabled: boolean;
  creatorBetaOnlyMode: boolean;
  storageQuotaBytes: number;
  storageUsedBytes: number;
  quarantineCount: number;
}
