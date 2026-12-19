/**
 * @file src/components/ProfileView.tsx
 * @description Clean, uncluttered HopPic profile page. All account, appearance, privacy,
 * security, 18+ verification, analytics, and team settings live on the dedicated full-page
 * SettingsView opened from the top-right Gear button.
 */

import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Award,
  Bookmark,
  Film,
  Flag,
  Flame,
  FolderHeart,
  Handshake,
  MessageCircle,
  Play,
  Plus,
  Settings,
  Share2,
  Sparkles,
  Trash2,
  Upload,
  UserCheck,
  X,
} from 'lucide-react';
import { apiRequest } from '../lib/api';
import { copyTextToClipboard, getSavedPublicShareOrigin } from '../lib/share';
import { formatRoleLabel } from '../lib/themes';
import { HOP_EVOLUTION_COSMETICS } from '../shared/engagement';
import { buildHopPicShareUrl } from '../shared/shareUrl';
import { getStoreItemById } from '../shared/storeCatalog';
import { getVideoFilterCss } from '../shared/videoRules';
import type {
  PrivateAccountDetails,
  PublicUserSummary,
  ReportTargetType,
  TextSizeId,
  ThemeId,
  UserStatusStory,
  VideoRecord,
} from '../shared/types';
import { AvatarWithDecor } from './AvatarWithDecor';
import { HopCollectionsPanel } from './HopCollectionsPanel';
import { HopCollaborationsPanel } from './HopCollaborationsPanel';
import { HopEvolutionPanel } from './HopEvolutionPanel';
import { HopMomentsModal } from './HopMomentsModal';
import { HopStreaksPanel } from './HopStreaksPanel';
import { HopXpPanel } from './HopXpPanel';
import { ProfileBadges } from './ProfileBadges';

interface ProfileViewProps {
  currentUser: PrivateAccountDetails | null;
  viewingUserId: string | null;
  publicShareOrigin?: string | null;
  statuses?: UserStatusStory[];
  activeTheme?: ThemeId;
  activeTextSize?: TextSizeId;
  onResetToSelf: () => void;
  onRequireAuth: () => void;
  onOpenSettings: () => void;
  onStatusesChanged?: () => void;
  onOpenReportModal: (target: {
    targetType: ReportTargetType;
    targetId: string;
    targetLabel: string;
  }) => void;
  onSelectVideo: (videoId: string) => void;
  onMessageCreator?: (creator: PublicUserSummary) => void;
  onOpenWrapped?: () => void;
}

const STATUS_TONES = [
  { id: '#18191c', label: 'Charcoal' },
  { id: '#1d4ed8', label: 'Cobalt' },
  { id: '#065f46', label: 'Forest' },
  { id: '#7c2d12', label: 'Amber' },
  { id: '#581c87', label: 'Plum' },
];

export const ProfileView: React.FC<ProfileViewProps> = ({
  currentUser,
  viewingUserId,
  publicShareOrigin = null,
  statuses = [],
  onResetToSelf,
  onRequireAuth,
  onOpenSettings,
  onStatusesChanged,
  onOpenReportModal,
  onSelectVideo,
  onMessageCreator,
  onOpenWrapped,
}) => {
  const targetId = viewingUserId || currentUser?.id || null;
  const isOwnProfile = Boolean(currentUser && targetId === currentUser.id);

  const [profile, setProfile] = useState<PublicUserSummary | null>(null);
  const [videos, setVideos] = useState<VideoRecord[]>([]);
  const [savedVideos, setSavedVideos] = useState<VideoRecord[]>([]);
  const [viewerFollows, setViewerFollows] = useState(false);
  const [feedTab, setFeedTab] = useState<
    'videos' | 'saved' | 'hopxp' | 'streaks' | 'evolution' | 'collections' | 'collabs'
  >('videos');
  const [reportMenuOpen, setReportMenuOpen] = useState(false);
  const [momentsModalOpen, setMomentsModalOpen] = useState(false);
  const [profileActionMsg, setProfileActionMsg] = useState<string | null>(null);

  // 24h Status Upload & Viewer
  const [statusModalOpen, setStatusModalOpen] = useState(false);
  const [statusText, setStatusText] = useState('');
  const [statusTone, setStatusTone] = useState(STATUS_TONES[0].id);
  const [statusFile, setStatusFile] = useState<File | null>(null);
  const [statusUploading, setStatusUploading] = useState(false);
  const [statusError, setStatusError] = useState<string | null>(null);
  const [viewingStatusIdx, setViewingStatusIdx] = useState<number | null>(null);

  async function loadProfile() {
    if (!targetId) return;
    try {
      const res = await apiRequest<{
        profile: PublicUserSummary;
        viewerFollows: boolean;
        videos: VideoRecord[];
        savedVideos: VideoRecord[];
      }>(`/api/users/${targetId}/profile`);
      setProfile(res.profile);
      setViewerFollows(res.viewerFollows);
      setVideos(res.videos);
      setSavedVideos(res.savedVideos);
    } catch {
      setProfile(null);
    }
  }

  useEffect(() => {
    setFeedTab('videos');
    setReportMenuOpen(false);
    void loadProfile();
  }, [targetId, currentUser?.id]);

  const profileStatuses = useMemo(
    () => (profile ? statuses.filter((s) => s.userId === profile.id) : []),
    [statuses, profile?.id],
  );

  // Guest profile landing card (compact, zero clutter, top-right gear opens Settings)
  if (!targetId) {
    return (
      <div className="mx-auto max-w-lg px-4 py-12 pb-24">
        <div className="relative rounded-2xl border border-[var(--hp-border)] bg-[var(--hp-surface)] p-8 text-center">
          <button
            type="button"
            onClick={onOpenSettings}
            aria-label="Open Settings"
            title="Settings"
            className="absolute right-4 top-4 flex h-10 w-10 items-center justify-center rounded-xl border border-[var(--hp-border)] bg-[var(--hp-bg)] text-[var(--hp-text)] hover:bg-[var(--hp-surface-2)]"
          >
            <Settings className="h-4 w-4" />
          </button>
          <UserCheck className="mx-auto h-11 w-11 text-[var(--hp-cyan)]" />
          <h1 className="mt-4 text-xl font-bold">Your HopPic Profile</h1>
          <p className="mt-2 text-sm text-[var(--hp-muted)]">
            Sign in to save your XP, streaks, HopPets, likes, and custom profile.
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <button
              type="button"
              onClick={onRequireAuth}
              className="min-h-[44px] rounded-xl bg-[var(--hp-accent)] px-6 text-sm font-semibold text-[var(--hp-accent-text)]"
            >
              Sign In / Create Account
            </button>
            <button
              type="button"
              onClick={onOpenSettings}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-[var(--hp-border-strong)] bg-[var(--hp-bg)] px-4 text-sm font-semibold text-[var(--hp-text)] hover:bg-[var(--hp-surface-2)]"
            >
              <Settings className="h-4 w-4" />
              <span>Settings</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  async function handleFollowToggle() {
    if (!currentUser || !profile) {
      onRequireAuth();
      return;
    }
    const res = await apiRequest<{ following: boolean }>(`/api/users/${profile.id}/follow`, {
      method: 'POST',
    });
    setViewerFollows(res.following);
    await loadProfile();
  }

  async function handlePostStatus(e: React.FormEvent) {
    e.preventDefault();
    setStatusError(null);
    if (!statusText.trim() && !statusFile) {
      setStatusError('Add status text or choose an image, GIF, or short video.');
      return;
    }
    setStatusUploading(true);
    try {
      if (statusFile) {
        const form = new FormData();
        form.append('statusFile', statusFile);
        form.append('text', statusText.trim());
        form.append('backgroundTone', statusTone);
        await apiRequest('/api/statuses', { method: 'POST', body: form });
      } else {
        await apiRequest('/api/statuses', {
          method: 'POST',
          body: JSON.stringify({ text: statusText.trim(), backgroundTone: statusTone }),
        });
      }
      setStatusText('');
      setStatusFile(null);
      setStatusModalOpen(false);
      onStatusesChanged?.();
    } catch (err) {
      setStatusError(err instanceof Error ? err.message : 'Could not publish status.');
    } finally {
      setStatusUploading(false);
    }
  }

  async function handleDeleteStatus(statusId: string) {
    await apiRequest(`/api/statuses/${statusId}`, { method: 'DELETE' });
    setViewingStatusIdx(null);
    onStatusesChanged?.();
  }

  function openProfileReport(type: ReportTargetType) {
    if (!profile) return;
    setReportMenuOpen(false);
    onOpenReportModal({
      targetType: type,
      targetId: profile.id,
      targetLabel: `${profile.displayName} (@${profile.username})`,
    });
  }

  const initials = profile
    ? (profile.displayName || profile.username).trim().slice(0, 2).toUpperCase()
    : 'HP';
  const activeViewedStatus = viewingStatusIdx !== null ? profileStatuses[viewingStatusIdx] || null : null;
  const gridVideos = feedTab === 'videos' ? videos : savedVideos;

  return (
    <div className="mx-auto max-w-4xl px-3 pt-3 pb-24 sm:px-6 lg:px-8 lg:py-8">
      {profile && (
        <>
          <div className="overflow-hidden rounded-2xl border border-[var(--hp-border)] bg-[var(--hp-surface)]">
            {/* Minimal Top Bar: Handle + Share + Gear (Settings Page) */}
            <div className="flex items-center justify-between border-b border-[var(--hp-border)] px-4 py-2.5">
              <div className="flex min-w-0 items-center gap-2">
                {viewingUserId && currentUser && viewingUserId !== currentUser.id && (
                  <button
                    type="button"
                    onClick={onResetToSelf}
                    aria-label="Back to my profile"
                    className="inline-flex min-h-[36px] items-center gap-1 rounded-lg px-2 text-xs font-medium text-[var(--hp-muted)] hover:bg-[var(--hp-surface-2)] hover:text-[var(--hp-text)]"
                  >
                    <ArrowLeft className="h-4 w-4" />
                    <span className="hidden sm:inline">My Profile</span>
                  </button>
                )}
                <span className="truncate text-sm font-bold tracking-tight">@{profile.username}</span>
                {isOwnProfile && currentUser && (
                  <span className="hidden sm:inline-block rounded-md bg-[var(--hp-bg)] px-2 py-0.5 text-[11px] font-medium text-[var(--hp-muted)]">
                    {formatRoleLabel(currentUser.role)}
                  </span>
                )}
              </div>

              <div className="relative flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={async () => {
                    const shareUrl = buildHopPicShareUrl(
                      { creatorId: profile.id },
                      {
                        currentOrigin: typeof window !== 'undefined' ? window.location.origin : '',
                        configuredPublicUrl: publicShareOrigin,
                        savedShareOrigin: getSavedPublicShareOrigin(),
                      },
                    );
                    if (typeof navigator !== 'undefined' && navigator.share) {
                      try {
                        await navigator.share({
                          title: `${profile.displayName} (@${profile.username}) · HopPic`,
                          url: shareUrl,
                        });
                        return;
                      } catch {
                        // fallback to clipboard
                      }
                    }
                    const copied = await copyTextToClipboard(shareUrl);
                    setProfileActionMsg(copied ? 'Profile link copied.' : shareUrl);
                    setTimeout(() => setProfileActionMsg(null), 2600);
                  }}
                  aria-label={`Share @${profile.username} profile`}
                  title="Share Profile"
                  className="flex h-10 w-10 items-center justify-center rounded-xl border border-[var(--hp-border)] bg-[var(--hp-bg)] text-[var(--hp-text)] hover:bg-[var(--hp-surface-2)]"
                >
                  <Share2 className="h-4 w-4" />
                </button>

                {isOwnProfile ? (
                  <button
                    type="button"
                    onClick={onOpenSettings}
                    aria-label="Open Settings Page"
                    title="Settings"
                    className="flex h-10 w-10 items-center justify-center rounded-xl border border-[var(--hp-border-strong)] bg-[var(--hp-bg)] text-[var(--hp-text)] transition-transform hover:rotate-45 hover:bg-[var(--hp-surface-2)]"
                  >
                    <Settings className="h-5 w-5" />
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => setReportMenuOpen((v) => !v)}
                    aria-label={`Report @${profile.username}`}
                    title="Report account"
                    className="flex h-10 w-10 items-center justify-center rounded-xl border border-[var(--hp-border)] bg-[var(--hp-bg)] text-[var(--hp-muted)] hover:text-[var(--hp-text)]"
                  >
                    <Flag className="h-4 w-4" />
                  </button>
                )}

                {reportMenuOpen && !isOwnProfile && (
                  <div className="absolute right-0 top-12 z-30 w-44 rounded-xl border border-[var(--hp-border-strong)] bg-[var(--hp-surface)] p-1.5 shadow-xl">
                    <button
                      type="button"
                      onClick={() => openProfileReport('user')}
                      className="flex min-h-[38px] w-full items-center gap-2 rounded-lg px-3 text-left text-xs font-medium text-[var(--hp-text)] hover:bg-[var(--hp-surface-2)]"
                    >
                      <Flag className="h-3.5 w-3.5" />
                      Report User
                    </button>
                    <button
                      type="button"
                      onClick={() => openProfileReport('bio')}
                      className="flex min-h-[38px] w-full items-center gap-2 rounded-lg px-3 text-left text-xs font-medium text-[var(--hp-muted)] hover:bg-[var(--hp-surface-2)] hover:text-[var(--hp-text)]"
                    >
                      <Flag className="h-3.5 w-3.5" />
                      Report Bio / Photo
                    </button>
                  </div>
                )}
              </div>
            </div>

            {profileActionMsg && (
              <div className="border-b border-[var(--hp-border)] bg-[var(--hp-bg)] px-4 py-2 text-center text-xs font-medium text-[var(--hp-text)]">
                {profileActionMsg}
              </div>
            )}

            {/* Clean 3:1 Banner Header */}
            {(() => {
              const effectId = profile.hopEvolution?.equippedEffectId;
              const storeBanner = getStoreItemById(profile.equippedStoreBannerId);
              const storeEffect = getStoreItemById(profile.equippedStoreEffectId);
              const effectClass =
                effectId === 'cos_effect_starlight_drift'
                  ? 'ring-1 ring-[#00CFFF]/40 bg-gradient-to-br from-[#071426] via-[#123B68] to-[#00CFFF]/35'
                  : effectId === 'cos_effect_aurora_shimmer'
                  ? 'bg-gradient-to-br from-[#0D223E] via-[#1677FF]/45 to-[#123B68]'
                  : effectId === 'cos_effect_rising_glow'
                  ? 'bg-gradient-to-br from-[#071426] via-[#123B68] to-[#1677FF]/30'
                  : 'bg-gradient-to-br from-[#071426] via-[#123B68] to-[#0D223E]';
              return (
                <div
                  className={`relative aspect-[3/1] max-h-44 sm:max-h-52 w-full overflow-hidden ${effectClass}`}
                  style={
                    storeBanner
                      ? {
                          background: `linear-gradient(135deg, ${storeBanner.primaryHex}, ${storeBanner.secondaryHex}, ${storeBanner.accentHex}44)`,
                        }
                      : undefined
                  }
                >
                  {profile.bannerUrl && (
                    <img
                      src={profile.bannerUrl}
                      alt={`${profile.displayName} banner`}
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-cover"
                    />
                  )}
                  {storeEffect && (
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-0 hp-decor-pulse opacity-45"
                      style={{
                        background: `radial-gradient(circle at 50% 60%, ${storeEffect.primaryHex}66, transparent 68%)`,
                      }}
                    />
                  )}
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-x-0 bottom-0 h-20 bg-gradient-to-b from-transparent via-[var(--hp-surface)]/45 to-[var(--hp-surface)]"
                  />
                  {profile.bannerText && (
                    <div className="absolute inset-x-4 bottom-3 z-10 text-center text-sm sm:text-base font-bold tracking-tight text-white drop-shadow">
                      {profile.bannerText}
                    </div>
                  )}
                </div>
              );
            })()}

            {/* Focused Identity, Upgraded Animated Badges & Core Actions */}
            <div className="px-4 py-5 sm:px-6">
              <div className="flex flex-col items-center text-center">
                <div className="relative -mt-14 sm:-mt-16">
                  {(() => {
                    const frameId = profile.hopEvolution?.equippedFrameId;
                    const frameCosmetic = frameId
                      ? HOP_EVOLUTION_COSMETICS.find((c) => c.id === frameId && c.type === 'frame')
                      : null;
                    const avatarRingClass = frameCosmetic
                      ? frameCosmetic.previewToken
                      : profileStatuses.length > 0
                      ? 'ring-2 ring-[var(--hp-cyan)] ring-offset-2 ring-offset-[var(--hp-surface)]'
                      : '';
                    return (
                      <button
                        type="button"
                        disabled={profileStatuses.length === 0}
                        onClick={() => {
                          if (profileStatuses.length > 0) setViewingStatusIdx(0);
                        }}
                        title={profileStatuses.length > 0 ? 'View 24h Status' : undefined}
                        className={`relative rounded-full ${
                          profileStatuses.length > 0 ? 'cursor-pointer' : 'cursor-default'
                        }`}
                      >
                        <AvatarWithDecor
                          avatarUrl={profile.avatarUrl}
                          displayName={profile.displayName}
                          username={profile.username}
                          decorId={profile.equippedAvatarDecorId}
                          size="lg"
                          ringClassName={avatarRingClass}
                        />
                        {profileStatuses.length > 0 && (
                          <span className="absolute top-1 left-2 rounded-full bg-[var(--hp-brand)] px-1.5 py-0.5 text-[9px] font-bold text-white">
                            {profileStatuses.length}
                          </span>
                        )}
                      </button>
                    );
                  })()}

                  {isOwnProfile && (
                    <button
                      type="button"
                      onClick={() => {
                        setStatusError(null);
                        setStatusModalOpen(true);
                      }}
                      aria-label="Post 24h status"
                      title="Post 24h status"
                      className="absolute right-1 bottom-1 flex h-8 w-8 items-center justify-center rounded-full border-2 border-[var(--hp-surface)] bg-[var(--hp-brand)] text-white shadow hover:opacity-90"
                    >
                      <Plus className="h-4 w-4" />
                    </button>
                  )}
                </div>

                <h1 className="mt-2 text-xl font-bold tracking-tight">{profile.displayName}</h1>
                <p className="mt-0.5 text-xs text-[var(--hp-muted)]">
                  @{profile.username}
                  {profile.triageBadge && ` · ${profile.triageBadge}`}
                  {profile.hopEvolution?.equippedBadgeId && (() => {
                    const eqBadge = HOP_EVOLUTION_COSMETICS.find((c) => c.id === profile.hopEvolution?.equippedBadgeId);
                    return eqBadge ? ` · ${eqBadge.name}` : '';
                  })()}
                </p>
                {(() => {
                  const titleItem = getStoreItemById(profile.equippedStoreTitleId);
                  if (!titleItem) return null;
                  return (
                    <span
                      className="mt-1.5 inline-flex items-center gap-1 rounded-md border px-2.5 py-0.5 text-[11px] font-bold text-white"
                      style={{
                        borderColor: titleItem.primaryHex,
                        background: `linear-gradient(135deg, ${titleItem.primaryHex}33, ${titleItem.secondaryHex}44)`,
                      }}
                    >
                      {titleItem.badgeText || titleItem.name}
                    </span>
                  );
                })()}

                {/* Upgraded Animated Levels, Evolution, Streak Flame, Account Age & Badges */}
                <ProfileBadges
                  profile={profile}
                  isOwnProfile={isOwnProfile}
                  onSelectXp={() => setFeedTab('hopxp')}
                  onSelectEvolution={() => setFeedTab('evolution')}
                  onSelectStreaks={() => setFeedTab('streaks')}
                />

                {/* Core Stats */}
                <div className="mt-4 flex items-center justify-center gap-7 sm:gap-10 tabular-nums">
                  <div className="text-center">
                    <div className="font-mono-nums text-base font-bold text-[var(--hp-text)]">
                      {profile.followingCount}
                    </div>
                    <div className="text-[11px] text-[var(--hp-muted)]">Following</div>
                  </div>
                  <div className="text-center">
                    <div className="font-mono-nums text-base font-bold text-[var(--hp-text)]">
                      {profile.followersCount}
                    </div>
                    <div className="text-[11px] text-[var(--hp-muted)]">Followers</div>
                  </div>
                  <div className="text-center">
                    <div className="font-mono-nums text-base font-bold text-[var(--hp-text)]">
                      {profile.totalLikesReceived}
                    </div>
                    <div className="text-[11px] text-[var(--hp-muted)]">Likes</div>
                  </div>
                  <div className="text-center">
                    <div className="font-mono-nums text-base font-bold text-[var(--hp-text)]">
                      {videos.length}
                    </div>
                    <div className="text-[11px] text-[var(--hp-muted)]">Videos</div>
                  </div>
                </div>

                {/* Crisp, Uncluttered Action Row */}
                <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
                  {!isOwnProfile ? (
                    <>
                      <button
                        type="button"
                        onClick={() => void handleFollowToggle()}
                        className={`min-h-[40px] min-w-[120px] rounded-xl px-5 text-sm font-semibold transition-colors ${
                          viewerFollows
                            ? 'border border-[var(--hp-border-strong)] bg-[var(--hp-bg)] text-[var(--hp-text)]'
                            : 'bg-[var(--hp-accent)] text-[var(--hp-accent-text)]'
                        }`}
                      >
                        {viewerFollows ? 'Following' : 'Follow'}
                      </button>
                      {onMessageCreator && (
                        <button
                          type="button"
                          onClick={() => {
                            if (!currentUser) {
                              onRequireAuth();
                              return;
                            }
                            onMessageCreator(profile);
                          }}
                          className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[var(--hp-border-strong)] bg-[var(--hp-surface-2)] px-4 text-sm font-semibold text-[var(--hp-text)] hover:opacity-95"
                        >
                          <MessageCircle className="h-4 w-4 text-[var(--hp-cyan)]" />
                          <span>Message</span>
                        </button>
                      )}
                    </>
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={onOpenSettings}
                        className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[var(--hp-border-strong)] bg-[var(--hp-bg)] px-5 text-xs font-semibold text-[var(--hp-text)] hover:bg-[var(--hp-surface-2)]"
                      >
                        <Settings className="h-3.5 w-3.5 text-[var(--hp-cyan)]" />
                        <span>Edit Profile &amp; Settings</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setMomentsModalOpen(true)}
                        className="min-h-[40px] rounded-xl border border-[var(--hp-border)] bg-[var(--hp-bg)] px-4 text-xs font-semibold text-[var(--hp-text)] hover:bg-[var(--hp-surface-2)]"
                      >
                        Moments (24h)
                      </button>
                      {onOpenWrapped && (
                        <button
                          type="button"
                          onClick={onOpenWrapped}
                          className="hp-badge-shimmer inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[#00CFFF]/45 bg-gradient-to-r from-[#1677FF]/25 to-[#00CFFF]/20 px-4 text-xs font-bold text-[#B8E7FF] hover:opacity-95"
                        >
                          <Sparkles className="h-3.5 w-3.5 text-[#00CFFF]" />
                          <span>Wrapped</span>
                        </button>
                      )}
                    </>
                  )}
                </div>

                {profile.bio && (
                  <p className="mt-4 max-w-lg text-sm leading-relaxed text-[var(--hp-text)]">{profile.bio}</p>
                )}
              </div>
            </div>

            {/* Clean Horizontally Scrollable Tabs */}
            <div className="flex items-center overflow-x-auto no-scrollbar border-t border-[var(--hp-border)]">
              <button
                type="button"
                onClick={() => setFeedTab('videos')}
                className={`flex min-h-[44px] shrink-0 whitespace-nowrap items-center justify-center gap-1.5 border-b-2 px-4 text-xs font-semibold transition-colors ${
                  feedTab === 'videos'
                    ? 'border-[var(--hp-cyan)] text-[var(--hp-text)]'
                    : 'border-transparent text-[var(--hp-muted)] hover:text-[var(--hp-text)]'
                }`}
              >
                <Film className="h-4 w-4 shrink-0" />
                <span>Videos ({videos.length})</span>
              </button>
              {isOwnProfile && (
                <button
                  type="button"
                  onClick={() => setFeedTab('saved')}
                  className={`flex min-h-[44px] shrink-0 whitespace-nowrap items-center justify-center gap-1.5 border-b-2 px-4 text-xs font-semibold transition-colors ${
                    feedTab === 'saved'
                      ? 'border-[var(--hp-cyan)] text-[var(--hp-text)]'
                      : 'border-transparent text-[var(--hp-muted)] hover:text-[var(--hp-text)]'
                  }`}
                >
                  <Bookmark className="h-4 w-4 shrink-0" />
                  <span>Saved ({savedVideos.length})</span>
                </button>
              )}
              {isOwnProfile && (
                <button
                  type="button"
                  onClick={() => setFeedTab('streaks')}
                  className={`flex min-h-[44px] shrink-0 whitespace-nowrap items-center justify-center gap-1.5 border-b-2 px-4 text-xs font-semibold transition-colors ${
                    feedTab === 'streaks'
                      ? 'border-[var(--hp-cyan)] text-[var(--hp-text)]'
                      : 'border-transparent text-[var(--hp-muted)] hover:text-[var(--hp-text)]'
                  }`}
                >
                  <Flame className="h-4 w-4 shrink-0" />
                  <span>Streaks</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => setFeedTab('evolution')}
                className={`flex min-h-[44px] shrink-0 whitespace-nowrap items-center justify-center gap-1.5 border-b-2 px-4 text-xs font-semibold transition-colors ${
                  feedTab === 'evolution'
                    ? 'border-[var(--hp-cyan)] text-[var(--hp-text)]'
                    : 'border-transparent text-[var(--hp-muted)] hover:text-[var(--hp-text)]'
                }`}
              >
                <Sparkles className="h-4 w-4 shrink-0" />
                <span>Evolution</span>
              </button>
              <button
                type="button"
                onClick={() => setFeedTab('collections')}
                className={`flex min-h-[44px] shrink-0 whitespace-nowrap items-center justify-center gap-1.5 border-b-2 px-4 text-xs font-semibold transition-colors ${
                  feedTab === 'collections'
                    ? 'border-[var(--hp-cyan)] text-[var(--hp-text)]'
                    : 'border-transparent text-[var(--hp-muted)] hover:text-[var(--hp-text)]'
                }`}
              >
                <FolderHeart className="h-4 w-4 shrink-0" />
                <span>Collections</span>
              </button>
              {isOwnProfile && (
                <button
                  type="button"
                  onClick={() => setFeedTab('collabs')}
                  className={`flex min-h-[44px] shrink-0 whitespace-nowrap items-center justify-center gap-1.5 border-b-2 px-4 text-xs font-semibold transition-colors ${
                    feedTab === 'collabs'
                      ? 'border-[var(--hp-cyan)] text-[var(--hp-text)]'
                      : 'border-transparent text-[var(--hp-muted)] hover:text-[var(--hp-text)]'
                  }`}
                >
                  <Handshake className="h-4 w-4 shrink-0" />
                  <span>Collabs</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => setFeedTab('hopxp')}
                className={`flex min-h-[44px] shrink-0 whitespace-nowrap items-center justify-center gap-1.5 border-b-2 px-4 text-xs font-semibold transition-colors ${
                  feedTab === 'hopxp'
                    ? 'border-[var(--hp-cyan)] text-[var(--hp-text)]'
                    : 'border-transparent text-[var(--hp-muted)] hover:text-[var(--hp-text)]'
                }`}
              >
                <Award className="h-4 w-4 shrink-0" />
                <span>HopXP</span>
              </button>
            </div>
          </div>

          {feedTab === 'hopxp' ? (
            <HopXpPanel
              targetUserId={profile.id}
              isOwnProfile={isOwnProfile}
              onFeaturedUpdated={() => void loadProfile()}
            />
          ) : feedTab === 'streaks' ? (
            <HopStreaksPanel
              isOwnProfile={isOwnProfile}
              onUpdatedUser={() => void loadProfile()}
            />
          ) : feedTab === 'evolution' ? (
            <HopEvolutionPanel
              userId={profile.id}
              isOwnProfile={isOwnProfile}
              onCosmeticsUpdated={() => void loadProfile()}
            />
          ) : feedTab === 'collections' ? (
            <HopCollectionsPanel
              profileUserId={profile.id}
              isOwnProfile={isOwnProfile}
              onOpenVideoInFeed={onSelectVideo}
            />
          ) : feedTab === 'collabs' && currentUser ? (
            <HopCollaborationsPanel currentUserId={currentUser.id} />
          ) : (
            <div className="mt-4 grid grid-cols-3 gap-1.5 sm:gap-3 md:grid-cols-4">
              {gridVideos.map((v) => (
                <button
                  key={v.id}
                  type="button"
                  onClick={() => onSelectVideo(v.id)}
                  className="group relative aspect-[9/16] overflow-hidden rounded-lg border border-[var(--hp-border)] bg-[#060f1d] text-left"
                >
                  {v.posterUrl ? (
                    <img
                      src={v.posterUrl}
                      alt={v.title}
                      loading="lazy"
                      decoding="async"
                      referrerPolicy="no-referrer"
                      style={
                        v.videoFilter && v.videoFilter !== 'none'
                          ? { filter: getVideoFilterCss(v.videoFilter) }
                          : undefined
                      }
                      className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                    />
                  ) : (
                    <div className="flex h-full w-full flex-col items-center justify-center bg-gradient-to-br from-[#123B68] via-[#0D223E] to-[#071426] p-2 text-center text-white/75">
                      <Play className="h-6 w-6" />
                      <span className="mt-1.5 line-clamp-2 text-[10px] font-medium">
                        {v.title}
                      </span>
                    </div>
                  )}

                  {v.rightsBasis === 'authorised_embed' && (
                    <div className="absolute top-1.5 left-1.5 rounded bg-black/75 px-1.5 py-0.5 text-[10px] font-semibold text-white">
                      {v.externalPlatform || 'External'}
                    </div>
                  )}

                  <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 via-black/35 to-transparent p-2">
                    <div className="truncate text-[11px] font-semibold text-white">{v.title}</div>
                    <div className="mt-0.5 flex items-center gap-1 text-[10px] text-white/85 font-mono-nums">
                      <Play className="h-3 w-3" />
                      <span>{v.viewsCount}</span>
                    </div>
                  </div>
                </button>
              ))}

              {gridVideos.length === 0 && (
                <div className="col-span-full rounded-xl border border-[var(--hp-border)] bg-[var(--hp-surface)] p-10 text-center text-sm text-[var(--hp-muted)]">
                  {feedTab === 'saved'
                    ? 'No saved videos yet. Bookmark clips from the feed to watch later.'
                    : 'No videos posted yet.'}
                </div>
              )}
            </div>
          )}
        </>
      )}

      {/* POST 24H STATUS MODAL */}
      {statusModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Post 24h status"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
        >
          <form
            onSubmit={handlePostStatus}
            className="hp-popup-rise w-full max-w-md space-y-4 rounded-2xl border border-[var(--hp-border-strong)] bg-[var(--hp-surface)] p-5"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold">Post 24-Hour Status</h2>
              <button
                type="button"
                onClick={() => setStatusModalOpen(false)}
                className="flex h-9 w-9 items-center justify-center rounded-lg border border-[var(--hp-border)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            {statusError && (
              <div
                style={{
                  backgroundColor: 'var(--hp-danger-bg)',
                  borderColor: 'var(--hp-danger-border)',
                  color: 'var(--hp-danger-text)',
                }}
                className="rounded-lg border px-3 py-2 text-xs"
              >
                {statusError}
              </div>
            )}
            <textarea
              rows={3}
              maxLength={220}
              value={statusText}
              onChange={(e) => setStatusText(e.target.value)}
              placeholder="Share what you're filming or thinking today..."
              className="w-full rounded-xl border border-[var(--hp-border)] bg-[var(--hp-bg)] p-3 text-sm"
            />
            <div>
              <div className="text-xs font-medium text-[var(--hp-muted)]">Backdrop Tone</div>
              <div className="mt-1.5 flex gap-2">
                {STATUS_TONES.map((tone) => (
                  <button
                    key={tone.id}
                    type="button"
                    onClick={() => setStatusTone(tone.id)}
                    aria-label={tone.label}
                    style={{ backgroundColor: tone.id }}
                    className={`h-8 w-8 rounded-full border-2 ${
                      statusTone === tone.id ? 'border-white scale-110' : 'border-transparent'
                    }`}
                  />
                ))}
              </div>
            </div>
            <label className="inline-flex min-h-[40px] cursor-pointer items-center gap-2 rounded-xl border border-[var(--hp-border-strong)] bg-[var(--hp-bg)] px-3 text-xs font-medium">
              <Upload className="h-3.5 w-3.5" />
              {statusFile ? statusFile.name : 'Optional Photo, GIF, or Short MP4/WebM'}
              <input
                type="file"
                accept="image/jpeg,image/png,image/gif,image/webp,video/mp4,video/webm"
                onChange={(e) => setStatusFile(e.target.files?.[0] || null)}
                className="sr-only"
              />
            </label>
            <button
              type="submit"
              disabled={statusUploading}
              className="w-full min-h-[44px] rounded-xl bg-[var(--hp-accent)] text-sm font-semibold text-[var(--hp-accent-text)] disabled:opacity-60"
            >
              {statusUploading ? 'Publishing...' : 'Publish 24h Status'}
            </button>
          </form>
        </div>
      )}

      {/* VIEW STATUS LIGHTBOX MODAL */}
      {activeViewedStatus && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Status story"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/90 p-4"
        >
          <div className="relative flex w-full max-w-sm flex-col overflow-hidden rounded-2xl border border-white/15 bg-black">
            <div className="flex items-center justify-between bg-black/70 px-4 py-3 text-white">
              <div className="min-w-0">
                <div className="truncate text-sm font-bold">{activeViewedStatus.displayName}</div>
                <div className="text-[11px] text-white/70">@{activeViewedStatus.username} · 24h Status</div>
              </div>
              <div className="flex items-center gap-2">
                {isOwnProfile && (
                  <button
                    type="button"
                    onClick={() => void handleDeleteStatus(activeViewedStatus.id)}
                    aria-label="Delete status"
                    className="flex h-8 w-8 items-center justify-center rounded-full bg-white/10 text-red-300 hover:bg-white/20"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setViewingStatusIdx(null)}
                  className="flex h-8 w-8 items-center justify-center rounded-full bg-white/10 text-white"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>
            <div
              style={{ backgroundColor: activeViewedStatus.backgroundTone || '#18191c' }}
              className="relative flex aspect-[9/16] w-full items-center justify-center"
            >
              {activeViewedStatus.mediaKind === 'video' && activeViewedStatus.mediaUrl ? (
                <video src={activeViewedStatus.mediaUrl} controls autoPlay playsInline className="h-full w-full object-cover" />
              ) : activeViewedStatus.mediaKind === 'image' && activeViewedStatus.mediaUrl ? (
                <img
                  src={activeViewedStatus.mediaUrl}
                  alt={activeViewedStatus.text || 'Status'}
                  className="h-full w-full object-cover"
                />
              ) : null}
              {activeViewedStatus.text && (
                <div className="absolute inset-x-5 bottom-10 rounded-xl bg-black/60 px-4 py-3 text-center text-sm font-semibold text-white">
                  {activeViewedStatus.text}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      <HopMomentsModal
        open={momentsModalOpen}
        onClose={() => setMomentsModalOpen(false)}
        currentUserId={currentUser?.id || null}
        onRequireAuth={onRequireAuth}
        onMomentsChanged={() => {
          onStatusesChanged?.();
          void loadProfile();
        }}
      />
    </div>
  );
};
