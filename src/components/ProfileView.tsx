import React, { useEffect, useState } from 'react';
import {
  BookOpen,
  Download,
  Flag,
  KeyRound,
  LogOut,
  Moon,
  Palette,
  Play,
  Shield,
  ShieldAlert,
  Smartphone,
  Sun,
  Trees,
  Type as TypeIcon,
  UserCheck,
} from 'lucide-react';
import { apiRequest } from '../lib/api';
import {
  formatRoleLabel,
  HOPPIC_FONTS,
  HOPPIC_TEXT_SIZES,
  HOPPIC_THEMES,
  normalizeTextSizeId,
  normalizeThemeId,
} from '../lib/themes';
import { isStaffOrFounder } from '../shared/security';
import type {
  FontChoice,
  PrivateAccountDetails,
  PublicUserSummary,
  ReportTargetType,
  SessionRecord,
  TextSizeId,
  ThemeId,
  VideoRecord,
} from '../shared/types';
import { ToggleSwitch } from './ui/ToggleSwitch';

interface ProfileViewProps {
  currentUser: PrivateAccountDetails | null;
  viewingUserId: string | null;
  activeTheme: ThemeId;
  activeTextSize: TextSizeId;
  onToggleTheme: () => void;
  onTextSizeChange: (size: TextSizeId) => void;
  onResetToSelf: () => void;
  onRequireAuth: () => void;
  onUserUpdated: (user: PrivateAccountDetails | null) => void;
  onOpenSafetyCentre: () => void;
  onOpenReportModal: (target: {
    targetType: ReportTargetType;
    targetId: string;
    targetLabel: string;
  }) => void;
  onOpenAdminConsole: () => void;
  onOpenGuidelines: () => void;
  onOpenAndroidApp: () => void;
  onSelectVideo: (videoId: string) => void;
}

export const ProfileView: React.FC<ProfileViewProps> = ({
  currentUser,
  viewingUserId,
  activeTheme,
  activeTextSize,
  onToggleTheme,
  onTextSizeChange,
  onResetToSelf,
  onRequireAuth,
  onUserUpdated,
  onOpenSafetyCentre,
  onOpenReportModal,
  onOpenAdminConsole,
  onOpenGuidelines,
  onOpenAndroidApp,
  onSelectVideo,
}) => {
  const targetId = viewingUserId || currentUser?.id || null;
  const isOwnProfile = Boolean(currentUser && targetId === currentUser.id);

  const [profile, setProfile] = useState<PublicUserSummary | null>(null);
  const [videos, setVideos] = useState<VideoRecord[]>([]);
  const [savedVideos, setSavedVideos] = useState<VideoRecord[]>([]);
  const [viewerFollows, setViewerFollows] = useState(false);
  const [tab, setTab] = useState<'videos' | 'saved' | 'appearance' | 'security'>('videos');

  // Appearance & Profile Form
  const [editDisplayName, setEditDisplayName] = useState('');
  const [editBio, setEditBio] = useState('');
  const [editBannerText, setEditBannerText] = useState('');
  const [editAvatarUrl, setEditAvatarUrl] = useState('');
  const [editBannerUrl, setEditBannerUrl] = useState('');
  const [editTheme, setEditTheme] = useState<ThemeId>('charcoal');
  const [editFont, setEditFont] = useState<FontChoice>('system');
  const [editTextSize, setEditTextSize] = useState<TextSizeId>(activeTextSize);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);
  const [assetError, setAssetError] = useState<string | null>(null);

  // Security, 2FA & Safety Lists
  const [sessions, setSessions] = useState<SessionRecord[]>([]);
  const [blockedUsers, setBlockedUsers] = useState<PublicUserSummary[]>([]);
  const [mutedUsers, setMutedUsers] = useState<PublicUserSummary[]>([]);
  const [totpSecret, setTotpSecret] = useState<string | null>(null);
  const [totpCodeInput, setTotpCodeInput] = useState('');
  const [securityMsg, setSecurityMsg] = useState<string | null>(null);
  const [securityErr, setSecurityErr] = useState<string | null>(null);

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
      setEditDisplayName(res.profile.displayName);
      setEditBio(res.profile.bio);
      setEditBannerText(res.profile.bannerText);
      setEditAvatarUrl(res.profile.avatarUrl || '');
      setEditBannerUrl(res.profile.bannerUrl || '');
      setEditTheme(normalizeThemeId(res.profile.profileTheme));
      setEditFont(res.profile.profileFont === 'dm_sans' ? 'dm_sans' : 'system');
      setEditTextSize(normalizeTextSizeId(res.profile.profileTextSize));
    } catch {
      setProfile(null);
    }
  }

  async function loadSafetyLists() {
    try {
      const r = await apiRequest<{ blocked: PublicUserSummary[]; muted: PublicUserSummary[] }>('/api/profile/safety-lists');
      setBlockedUsers(r.blocked);
      setMutedUsers(r.muted);
    } catch {
      // ignore
    }
  }

  useEffect(() => {
    loadProfile();
  }, [targetId, currentUser?.id]);

  useEffect(() => {
    if (isOwnProfile && tab === 'security') {
      apiRequest<{ sessions: SessionRecord[] }>('/api/auth/sessions')
        .then((r) => setSessions(r.sessions))
        .catch(() => {});
      void loadSafetyLists();
    }
  }, [isOwnProfile, tab]);

  if (!targetId) {
    return (
      <div className="mx-auto max-w-xl px-4 py-10 pb-24 space-y-5">
        <div className="rounded-xl border border-[var(--hp-border)] bg-[var(--hp-surface)] p-7 text-center">
          <UserCheck className="mx-auto h-10 w-10 text-[var(--hp-text)]" />
          <h1 className="mt-4 text-xl font-bold">Profile &amp; Settings</h1>
          <p className="mt-2 text-sm text-[var(--hp-muted)]">
            Sign in with Google or email to manage your videos, security settings, and account preferences.
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <button
              type="button"
              onClick={onRequireAuth}
              className="min-h-[44px] rounded-lg bg-[var(--hp-accent)] px-6 text-sm font-semibold text-[var(--hp-accent-text)]"
            >
              Sign In / Create Account
            </button>
            <button
              type="button"
              onClick={onToggleTheme}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-[var(--hp-border-strong)] bg-[var(--hp-bg)] px-4 text-sm font-medium text-[var(--hp-text)]"
            >
              {activeTheme === 'white' ? (
                <Sun className="h-4 w-4" />
              ) : activeTheme === 'forest' ? (
                <Trees className="h-4 w-4" />
              ) : (
                <Moon className="h-4 w-4" />
              )}
              <span>
                Theme: {activeTheme === 'charcoal' ? 'Charcoal' : activeTheme === 'white' ? 'White' : 'Forest'}
              </span>
            </button>
          </div>
          <div className="mt-5 flex flex-wrap justify-center gap-4 border-t border-[var(--hp-border)] pt-4">
            <button
              type="button"
              onClick={onOpenAndroidApp}
              className="inline-flex min-h-[38px] items-center gap-1.5 text-xs font-medium text-[var(--hp-text)] hover:underline"
            >
              <Smartphone className="h-3.5 w-3.5" />
              Get Android App
            </button>
            <button
              type="button"
              onClick={onOpenSafetyCentre}
              className="inline-flex min-h-[38px] items-center gap-1.5 text-xs font-medium text-[var(--hp-muted)] hover:text-[var(--hp-text)]"
            >
              <Flag className="h-3.5 w-3.5" />
              Report an Issue
            </button>
            <button
              type="button"
              onClick={onOpenGuidelines}
              className="inline-flex min-h-[38px] items-center gap-1.5 text-xs font-medium text-[var(--hp-muted)] hover:text-[var(--hp-text)]"
            >
              <BookOpen className="h-3.5 w-3.5" />
              Community Guidelines
            </button>
          </div>
        </div>

        {/* Custom Text Size Picker for all visitors */}
        <div className="rounded-xl border border-[var(--hp-border)] bg-[var(--hp-surface)] p-5">
          <div className="flex items-center gap-2 text-sm font-semibold">
            <TypeIcon className="h-4 w-4 text-[var(--hp-muted)]" />
            <span>Text Size</span>
          </div>
          <p className="mt-1 text-xs text-[var(--hp-muted)]">
            Choose a reading size that feels comfortable across HopPic.
          </p>
          <div className="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
            {Object.values(HOPPIC_TEXT_SIZES).map((ts) => (
              <button
                key={ts.id}
                type="button"
                onClick={() => onTextSizeChange(ts.id)}
                className={`rounded-lg border p-3 text-left transition-colors ${
                  activeTextSize === ts.id
                    ? 'border-[var(--hp-accent)] bg-[var(--hp-surface-2)]'
                    : 'border-[var(--hp-border)] bg-[var(--hp-bg)] hover:border-[var(--hp-border-strong)]'
                }`}
              >
                <div className="text-sm font-semibold">{ts.name}</div>
                <div className="mt-0.5 text-[11px] text-[var(--hp-muted)]">{ts.rootPx}px base</div>
              </button>
            ))}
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

  async function handleSaveAppearance(e: React.FormEvent) {
    e.preventDefault();
    setSavedMsg(null);
    setAssetError(null);
    try {
      if (profile && (editAvatarUrl.trim() !== (profile.avatarUrl || '') || editBannerUrl.trim() !== (profile.bannerUrl || ''))) {
        await apiRequest<{ user: PrivateAccountDetails }>('/api/profile/assets', {
          method: 'POST',
          body: JSON.stringify({
            avatarUrl: editAvatarUrl.trim(),
            bannerUrl: editBannerUrl.trim(),
          }),
        });
      }
      const res = await apiRequest<{ user: PrivateAccountDetails }>('/api/profile', {
        method: 'PATCH',
        body: JSON.stringify({
          displayName: editDisplayName,
          bio: editBio,
          bannerText: editBannerText,
          profileTheme: editTheme,
          profileFont: editFont,
          profileTextSize: editTextSize,
        }),
      });
      onTextSizeChange(editTextSize);
      onUserUpdated(res.user);
      setSavedMsg('Profile, theme, and text size updated.');
      await loadProfile();
    } catch (err) {
      setAssetError(err instanceof Error ? err.message : 'Unable to save profile updates.');
    }
  }

  async function handleRestoreDefaults() {
    const res = await apiRequest<{ user: PrivateAccountDetails }>('/api/profile', {
      method: 'PATCH',
      body: JSON.stringify({
        profileTheme: 'charcoal',
        profileFont: 'system',
        profileTextSize: 'default',
        bannerText: '',
      }),
    });
    onUserUpdated(res.user);
    onTextSizeChange('default');
    setEditTheme('charcoal');
    setEditFont('system');
    setEditTextSize('default');
    setEditBannerText('');
    setSavedMsg('Restored Charcoal default theme and standard text size.');
  }

  async function handleTogglePref(
    key: 'dataSaverMode' | 'reducedMotion' | 'showInboxActivitySummary' | 'readReceiptsEnabled',
    val: boolean,
  ) {
    const res = await apiRequest<{ user: PrivateAccountDetails }>('/api/profile', {
      method: 'PATCH',
      body: JSON.stringify({ [key]: val }),
    });
    onUserUpdated(res.user);
  }

  async function handleSetup2fa() {
    setSecurityErr(null);
    const res = await apiRequest<{ secret: string }>('/api/auth/2fa/setup', { method: 'POST' });
    setTotpSecret(res.secret);
  }

  async function handleVerify2fa(e: React.FormEvent) {
    e.preventDefault();
    setSecurityErr(null);
    try {
      const res = await apiRequest<{ user: PrivateAccountDetails }>('/api/auth/2fa/verify', {
        method: 'POST',
        body: JSON.stringify({ code: totpCodeInput }),
      });
      onUserUpdated(res.user);
      setTotpSecret(null);
      setTotpCodeInput('');
      setSecurityMsg('Two-factor authentication enabled.');
    } catch (err) {
      setSecurityErr(err instanceof Error ? err.message : 'Invalid code.');
    }
  }

  async function handleExportData() {
    const data = await apiRequest<Record<string, unknown>>('/api/auth/export-data', { method: 'POST' });
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `hoppic-export-${currentUser?.username || 'account'}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }

  async function handleLogout() {
    await apiRequest('/api/auth/logout', { method: 'POST' });
    onUserUpdated(null);
  }

  async function handleLogoutAll() {
    await apiRequest('/api/auth/logout-all', { method: 'POST' });
    onUserUpdated(null);
  }

  function openProfileReport(type: ReportTargetType) {
    if (!profile) return;
    onOpenReportModal({
      targetType: type,
      targetId: profile.id,
      targetLabel: `${profile.displayName} (@${profile.username})`,
    });
  }

  const initials = profile
    ? (profile.displayName || profile.username).trim().slice(0, 2).toUpperCase()
    : 'HP';

  return (
    <div className="mx-auto max-w-4xl px-4 pt-4 pb-24 lg:px-8 lg:py-8">
      {viewingUserId && currentUser && viewingUserId !== currentUser.id && (
        <button
          type="button"
          onClick={onResetToSelf}
          className="mb-3 text-xs font-medium text-[var(--hp-muted)] hover:text-[var(--hp-text)] hover:underline"
        >
          ← Back to my profile
        </button>
      )}

      {profile && (
        <>
          {/* Clean Profile Card (no broken image paths) */}
          <div className="overflow-hidden rounded-xl border border-[var(--hp-border)] bg-[var(--hp-surface)]">
            <div className="relative h-28 sm:h-36 w-full bg-[var(--hp-surface-2)] border-b border-[var(--hp-border)]">
              {profile.bannerUrl ? (
                <img
                  src={profile.bannerUrl}
                  alt={`${profile.displayName} banner`}
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover"
                />
              ) : null}
              {profile.bannerText && (
                <div className="absolute inset-x-5 bottom-4 text-base sm:text-xl font-bold tracking-tight text-[var(--hp-text)]">
                  {profile.bannerText}
                </div>
              )}
            </div>

            <div className="px-5 pb-6">
              <div className="-mt-9 relative flex flex-wrap items-end justify-between gap-4">
                <div className="flex items-end gap-3.5">
                  {profile.avatarUrl ? (
                    <img
                      src={profile.avatarUrl}
                      alt={profile.displayName}
                      referrerPolicy="no-referrer"
                      className="h-18 w-18 rounded-full border-2 border-[var(--hp-surface)] object-cover bg-[var(--hp-bg)]"
                    />
                  ) : (
                    <div className="flex h-18 w-18 items-center justify-center rounded-full border-2 border-[var(--hp-surface)] bg-[var(--hp-bg)] text-lg font-bold text-[var(--hp-text)]">
                      {initials}
                    </div>
                  )}
                  <div className="pt-9 sm:pt-0">
                    <h1 className="text-lg font-bold">{profile.displayName}</h1>
                    <p className="text-xs text-[var(--hp-muted)]">
                      @{profile.username}
                      {profile.triageBadge && ` · ${profile.triageBadge}`}
                    </p>
                    {((profile.badges && profile.badges.length > 0) || (profile.teams && profile.teams.length > 0)) && (
                      <div className="mt-1.5 flex flex-wrap gap-1.5 text-[11px]">
                        {profile.badges?.map((b) => (
                          <span
                            key={b.id}
                            title={b.description}
                            className="rounded border border-[var(--hp-border-strong)] bg-[var(--hp-bg)] px-2 py-0.5 font-medium text-[var(--hp-text)]"
                          >
                            {b.label}
                          </span>
                        ))}
                        {profile.teams?.map((team) => (
                          <span
                            key={team}
                            className="rounded border border-[var(--hp-border)] bg-[var(--hp-surface-2)] px-2 py-0.5 text-[var(--hp-muted)]"
                          >
                            Team: {team.replace('_', ' ')}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                {/* Action buttons — includes explicit Report Profile on viewed profiles + Safety Centre on own profile */}
                <div className="flex flex-wrap items-center gap-2">
                  {!isOwnProfile ? (
                    <>
                      <button
                        type="button"
                        onClick={handleFollowToggle}
                        className={`min-h-[40px] rounded-lg px-4 text-sm font-semibold ${
                          viewerFollows
                            ? 'border border-[var(--hp-border-strong)] bg-[var(--hp-bg)] text-[var(--hp-text)]'
                            : 'bg-[var(--hp-accent)] text-[var(--hp-accent-text)]'
                        }`}
                      >
                        {viewerFollows ? 'Following' : 'Follow'}
                      </button>
                      <button
                        type="button"
                        onClick={() => openProfileReport('user')}
                        aria-label={`Report @${profile.username}`}
                        className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-[var(--hp-border-strong)] bg-[var(--hp-bg)] px-3 text-xs font-medium text-[var(--hp-text)] hover:bg-[var(--hp-surface-2)]"
                      >
                        <Flag className="h-3.5 w-3.5" />
                        <span>Report User</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => openProfileReport('bio')}
                        aria-label={`Report @${profile.username} bio or avatar`}
                        className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-[var(--hp-border)] bg-[var(--hp-bg)] px-3 text-xs font-medium text-[var(--hp-muted)] hover:text-[var(--hp-text)]"
                      >
                        Report Bio/Photo
                      </button>
                    </>
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={onToggleTheme}
                        className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-[var(--hp-border)] bg-[var(--hp-bg)] px-3 text-xs font-medium text-[var(--hp-text)] hover:bg-[var(--hp-surface-2)]"
                      >
                        {activeTheme === 'white' ? (
                          <Sun className="h-3.5 w-3.5" />
                        ) : activeTheme === 'forest' ? (
                          <Trees className="h-3.5 w-3.5" />
                        ) : (
                          <Moon className="h-3.5 w-3.5" />
                        )}
                        <span>
                          {activeTheme === 'charcoal' ? 'Charcoal' : activeTheme === 'white' ? 'White' : 'Forest'}
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={onOpenSafetyCentre}
                        className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-[var(--hp-border)] bg-[var(--hp-bg)] px-3 text-xs font-medium text-[var(--hp-text)] hover:bg-[var(--hp-surface-2)]"
                      >
                        <ShieldAlert className="h-3.5 w-3.5" />
                        Safety &amp; Report
                      </button>
                      {currentUser && isStaffOrFounder(currentUser.role) && (
                        <button
                          type="button"
                          onClick={onOpenAdminConsole}
                          className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-[var(--hp-accent)] px-3.5 text-xs font-semibold text-[var(--hp-accent-text)]"
                        >
                          <Shield className="h-3.5 w-3.5" />
                          Console
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={onOpenAndroidApp}
                        className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-[var(--hp-border)] bg-[var(--hp-bg)] px-3 text-xs font-medium text-[var(--hp-text)] hover:bg-[var(--hp-surface-2)]"
                      >
                        <Smartphone className="h-3.5 w-3.5" />
                        Get HopPic App
                      </button>
                      <button
                        type="button"
                        onClick={onOpenGuidelines}
                        className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-[var(--hp-border)] bg-[var(--hp-bg)] px-3 text-xs font-medium text-[var(--hp-muted)] hover:text-[var(--hp-text)]"
                      >
                        <BookOpen className="h-3.5 w-3.5" />
                        Guidelines
                      </button>
                    </>
                  )}
                </div>
              </div>

              {profile.bio && (
                <p className="mt-4 max-w-2xl text-sm text-[var(--hp-text)] leading-relaxed">{profile.bio}</p>
              )}

              <div className="mt-4 flex flex-wrap gap-6 text-sm tabular-nums">
                <div>
                  <strong className="font-mono-nums">{profile.followersCount}</strong>{' '}
                  <span className="text-[var(--hp-muted)]">Followers</span>
                </div>
                <div>
                  <strong className="font-mono-nums">{profile.followingCount}</strong>{' '}
                  <span className="text-[var(--hp-muted)]">Following</span>
                </div>
                <div>
                  <strong className="font-mono-nums">{profile.totalLikesReceived}</strong>{' '}
                  <span className="text-[var(--hp-muted)]">Likes</span>
                </div>
                {isOwnProfile && currentUser && (
                  <div className="text-xs text-[var(--hp-muted)] self-center">
                    Role: <span className="text-[var(--hp-text)] font-medium">{formatRoleLabel(currentUser.role)}</span> · Creator:{' '}
                    <span className="text-[var(--hp-text)] font-medium capitalize">{currentUser.creatorStatus}</span>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Profile Tabs */}
          <div className="mt-5 flex items-center gap-1 overflow-x-auto no-scrollbar rounded-lg border border-[var(--hp-border)] bg-[var(--hp-surface)] p-1">
            <button
              type="button"
              onClick={() => setTab('videos')}
              className={`min-h-[38px] shrink-0 whitespace-nowrap rounded-md px-3.5 text-xs font-semibold ${
                tab === 'videos' ? 'bg-[var(--hp-surface-2)] text-[var(--hp-text)]' : 'text-[var(--hp-muted)]'
              }`}
            >
              Videos ({videos.length})
            </button>
            {isOwnProfile && (
              <>
                <button
                  type="button"
                  onClick={() => setTab('saved')}
                  className={`min-h-[38px] shrink-0 whitespace-nowrap rounded-md px-3.5 text-xs font-semibold ${
                    tab === 'saved' ? 'bg-[var(--hp-surface-2)] text-[var(--hp-text)]' : 'text-[var(--hp-muted)]'
                  }`}
                >
                  Saved ({savedVideos.length})
                </button>
                <button
                  type="button"
                  onClick={() => setTab('appearance')}
                  className={`min-h-[38px] shrink-0 whitespace-nowrap rounded-md px-3.5 text-xs font-semibold ${
                    tab === 'appearance' ? 'bg-[var(--hp-surface-2)] text-[var(--hp-text)]' : 'text-[var(--hp-muted)]'
                  }`}
                >
                  Edit Profile &amp; Theme
                </button>
                <button
                  type="button"
                  onClick={() => setTab('security')}
                  className={`min-h-[38px] shrink-0 whitespace-nowrap rounded-md px-3.5 text-xs font-semibold ${
                    tab === 'security' ? 'bg-[var(--hp-surface-2)] text-[var(--hp-text)]' : 'text-[var(--hp-muted)]'
                  }`}
                >
                  Security &amp; Privacy
                </button>
              </>
            )}
          </div>

          {/* VIDEOS / SAVED GRID */}
          {(tab === 'videos' || tab === 'saved') && (
            <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
              {(tab === 'videos' ? videos : savedVideos).map((v) => (
                <button
                  key={v.id}
                  type="button"
                  onClick={() => onSelectVideo(v.id)}
                  className="group relative aspect-[9/16] overflow-hidden rounded-lg border border-[var(--hp-border)] bg-black text-left"
                >
                  {v.videoUrl ? (
                    <video
                      src={v.videoUrl}
                      poster={v.posterUrl || undefined}
                      muted
                      playsInline
                      preload="metadata"
                      className="h-full w-full object-cover"
                    />
                  ) : v.posterUrl ? (
                    <img
                      src={v.posterUrl}
                      alt={v.title}
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center bg-[#18191c] text-xs text-white/60">
                      <Play className="h-6 w-6" />
                    </div>
                  )}
                  {v.rightsBasis === 'authorised_embed' && (
                    <div className="absolute top-2 left-2 rounded bg-black/75 px-1.5 py-0.5 text-[10px] font-semibold text-white">
                      External{v.externalPlatform ? ` · ${v.externalPlatform}` : ''}
                    </div>
                  )}
                  <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 via-black/35 to-transparent p-2.5">
                    <div className="truncate text-xs font-semibold text-white">{v.title}</div>
                    <div className="mt-0.5 flex items-center gap-1.5 text-[11px] text-white/80 font-mono-nums">
                      <Play className="h-3 w-3" />
                      <span>{v.viewsCount}</span>
                      <span>·</span>
                      <span>{v.visibility}</span>
                    </div>
                  </div>
                </button>
              ))}
              {(tab === 'videos' ? videos : savedVideos).length === 0 && (
                <div className="col-span-full rounded-xl border border-[var(--hp-border)] bg-[var(--hp-surface)] p-8 text-center text-sm text-[var(--hp-muted)]">
                  No videos here yet.
                </div>
              )}
            </div>
          )}

          {/* EDIT PROFILE & APPEARANCE */}
          {tab === 'appearance' && isOwnProfile && (
            <form
              onSubmit={handleSaveAppearance}
              className="mt-5 space-y-5 rounded-xl border border-[var(--hp-border)] bg-[var(--hp-surface)] p-6"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="flex items-center gap-2 text-base font-semibold">
                    <Palette className="h-4 w-4" />
                    Profile &amp; Theme Settings
                  </h2>
                  <p className="text-xs text-[var(--hp-muted)]">
                    Switch between Charcoal, White, and optional Forest themes, or update replaceable profile assets.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleRestoreDefaults}
                  className="min-h-[36px] rounded-lg border border-[var(--hp-border)] px-3 text-xs text-[var(--hp-muted)] hover:text-[var(--hp-text)]"
                >
                  Reset Default
                </button>
              </div>

              {savedMsg && (
                <div className="rounded-lg border border-[var(--hp-border-strong)] bg-[var(--hp-surface-2)] px-4 py-2.5 text-sm">
                  {savedMsg}
                </div>
              )}
              {assetError && (
                <div
                  style={{
                    backgroundColor: 'var(--hp-danger-bg)',
                    borderColor: 'var(--hp-danger-border)',
                    color: 'var(--hp-danger-text)',
                  }}
                  className="rounded-lg border px-4 py-2.5 text-sm"
                >
                  {assetError}
                </div>
              )}

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="profile-display" className="block text-xs font-medium text-[var(--hp-muted)]">
                    Display Name
                  </label>
                  <input
                    id="profile-display"
                    type="text"
                    value={editDisplayName}
                    onChange={(e) => setEditDisplayName(e.target.value)}
                    className="mt-1 w-full min-h-[42px] rounded-lg border border-[var(--hp-border)] bg-[var(--hp-bg)] px-3.5 text-sm"
                  />
                </div>
                <div>
                  <label htmlFor="profile-banner-text" className="block text-xs font-medium text-[var(--hp-muted)]">
                    Banner Text
                  </label>
                  <input
                    id="profile-banner-text"
                    type="text"
                    maxLength={60}
                    value={editBannerText}
                    onChange={(e) => setEditBannerText(e.target.value)}
                    placeholder="Optional headline on profile header"
                    className="mt-1 w-full min-h-[42px] rounded-lg border border-[var(--hp-border)] bg-[var(--hp-bg)] px-3.5 text-sm"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="profile-avatar-url" className="block text-xs font-medium text-[var(--hp-muted)]">
                    Avatar Image URL
                  </label>
                  <input
                    id="profile-avatar-url"
                    type="url"
                    value={editAvatarUrl}
                    onChange={(e) => setEditAvatarUrl(e.target.value)}
                    placeholder="https://..."
                    className="mt-1 w-full min-h-[42px] rounded-lg border border-[var(--hp-border)] bg-[var(--hp-bg)] px-3.5 text-sm"
                  />
                </div>
                <div>
                  <label htmlFor="profile-banner-url" className="block text-xs font-medium text-[var(--hp-muted)]">
                    Banner Image URL
                  </label>
                  <input
                    id="profile-banner-url"
                    type="url"
                    value={editBannerUrl}
                    onChange={(e) => setEditBannerUrl(e.target.value)}
                    placeholder="https://..."
                    className="mt-1 w-full min-h-[42px] rounded-lg border border-[var(--hp-border)] bg-[var(--hp-bg)] px-3.5 text-sm"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="profile-bio" className="block text-xs font-medium text-[var(--hp-muted)]">
                  Bio
                </label>
                <textarea
                  id="profile-bio"
                  rows={2}
                  maxLength={300}
                  value={editBio}
                  onChange={(e) => setEditBio(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-[var(--hp-border)] bg-[var(--hp-bg)] p-3 text-sm"
                />
              </div>

              <div>
                <div className="text-xs font-medium text-[var(--hp-muted)]">Theme</div>
                <div className="mt-2 grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                  {Object.values(HOPPIC_THEMES).map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setEditTheme(t.id)}
                      className={`flex items-center justify-between rounded-lg border p-3.5 text-left ${
                        editTheme === t.id
                          ? 'border-[var(--hp-accent)] bg-[var(--hp-surface-2)]'
                          : 'border-[var(--hp-border)] bg-[var(--hp-bg)]'
                      }`}
                    >
                      <div className="pr-3">
                        <div className="text-sm font-semibold">{t.name}</div>
                        <div className="mt-0.5 text-xs text-[var(--hp-muted)]">{t.description}</div>
                      </div>
                      <span
                        className="h-6 w-6 shrink-0 rounded-md border border-[var(--hp-border-strong)]"
                        style={{ backgroundColor: t.bg }}
                      />
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <div className="text-xs font-medium text-[var(--hp-muted)]">Font</div>
                <div className="mt-2 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  {Object.values(HOPPIC_FONTS).map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setEditFont(f.id)}
                      className={`rounded-lg border p-3 text-left ${
                        editFont === f.id
                          ? 'border-[var(--hp-accent)] bg-[var(--hp-surface-2)]'
                          : 'border-[var(--hp-border)] bg-[var(--hp-bg)]'
                      }`}
                    >
                      <div className="text-sm font-semibold" style={{ fontFamily: f.displayFamily }}>
                        {f.name}
                      </div>
                      <div className="mt-0.5 text-xs text-[var(--hp-muted)]">{f.note}</div>
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <div className="text-xs font-medium text-[var(--hp-muted)]">Text Size</div>
                <div className="mt-2 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                  {Object.values(HOPPIC_TEXT_SIZES).map((ts) => (
                    <button
                      key={ts.id}
                      type="button"
                      onClick={() => {
                        setEditTextSize(ts.id);
                        onTextSizeChange(ts.id);
                      }}
                      className={`rounded-lg border p-3 text-left ${
                        editTextSize === ts.id
                          ? 'border-[var(--hp-accent)] bg-[var(--hp-surface-2)]'
                          : 'border-[var(--hp-border)] bg-[var(--hp-bg)]'
                      }`}
                    >
                      <div className="text-sm font-semibold">{ts.name}</div>
                      <div className="mt-0.5 text-xs text-[var(--hp-muted)]">{ts.description}</div>
                    </button>
                  ))}
                </div>
              </div>

              <button
                type="submit"
                className="min-h-[44px] rounded-lg bg-[var(--hp-accent)] px-6 text-sm font-semibold text-[var(--hp-accent-text)]"
              >
                Save Changes
              </button>
            </form>
          )}

          {/* SECURITY, 2FA, SESSIONS & ACCOUNT LIFECYCLE */}
          {tab === 'security' && isOwnProfile && currentUser && (
            <div className="mt-5 space-y-5 rounded-xl border border-[var(--hp-border)] bg-[var(--hp-surface)] p-6">
              <h2 className="text-base font-semibold">Security, Accessibility &amp; Privacy</h2>

              {securityMsg && (
                <div className="rounded-lg border border-[var(--hp-border-strong)] bg-[var(--hp-surface-2)] p-3 text-sm">
                  {securityMsg}
                </div>
              )}
              {securityErr && (
                <div
                  style={{
                    backgroundColor: 'var(--hp-danger-bg)',
                    borderColor: 'var(--hp-danger-border)',
                    color: 'var(--hp-danger-text)',
                  }}
                  className="rounded-lg border p-3 text-sm"
                >
                  {securityErr}
                </div>
              )}

              <div className="rounded-lg border border-[var(--hp-border)] bg-[var(--hp-bg)] p-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2 text-sm font-semibold">
                      <KeyRound className="h-4 w-4" />
                      Two-Factor Authentication (TOTP)
                    </div>
                    <p className="mt-0.5 text-xs text-[var(--hp-muted)]">
                      Status:{' '}
                      <strong className="text-[var(--hp-text)]">
                        {currentUser.twoFactorEnabled ? 'Enabled' : 'Not enabled'}
                      </strong>
                    </p>
                  </div>
                  {!currentUser.twoFactorEnabled && !totpSecret && (
                    <button
                      type="button"
                      onClick={handleSetup2fa}
                      className="min-h-[40px] rounded-lg bg-[var(--hp-accent)] px-4 text-xs font-semibold text-[var(--hp-accent-text)]"
                    >
                      Enable 2FA
                    </button>
                  )}
                </div>

                {totpSecret && (
                  <form onSubmit={handleVerify2fa} className="mt-4 space-y-3 border-t border-[var(--hp-border)] pt-3">
                    <div className="text-xs text-[var(--hp-muted)]">
                      Add this secret to your authenticator app:{' '}
                      <code className="font-mono-nums text-[var(--hp-text)]">{totpSecret}</code>
                    </div>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        inputMode="numeric"
                        required
                        value={totpCodeInput}
                        onChange={(e) => setTotpCodeInput(e.target.value)}
                        placeholder="6-digit code"
                        className="flex-1 min-h-[40px] rounded-lg border border-[var(--hp-border)] bg-[var(--hp-surface)] px-3 font-mono-nums text-sm"
                      />
                      <button
                        type="submit"
                        className="min-h-[40px] rounded-lg bg-[var(--hp-accent)] px-4 text-xs font-semibold text-[var(--hp-accent-text)]"
                      >
                        Verify
                      </button>
                    </div>
                  </form>
                )}
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <ToggleSwitch
                  checked={currentUser.dataSaverMode}
                  onChange={(val) => handleTogglePref('dataSaverMode', val)}
                  label="Data-Saver Mode"
                  description="Reduces background video preloading"
                />
                <ToggleSwitch
                  checked={currentUser.reducedMotion}
                  onChange={(val) => handleTogglePref('reducedMotion', val)}
                  label="Reduced Motion"
                  description="Minimizes transitions and animations"
                />
                <ToggleSwitch
                  checked={currentUser.showInboxActivitySummary}
                  onChange={(val) => handleTogglePref('showInboxActivitySummary', val)}
                  label="Inbox Activity Summary"
                  description="Shows active thread summary in Inbox"
                />
                <ToggleSwitch
                  checked={currentUser.readReceiptsEnabled}
                  onChange={(val) => handleTogglePref('readReceiptsEnabled', val)}
                  label="Message Read Receipts"
                  description="Let contacts see when messages are read"
                />
              </div>

              <button
                type="button"
                onClick={async () => {
                  const res = await apiRequest<{ user: PrivateAccountDetails }>('/api/profile/clear-recommendations', {
                    method: 'POST',
                  });
                  onUserUpdated(res.user);
                  setSecurityMsg('Recommendation history cleared.');
                }}
                className="flex min-h-[48px] w-full items-center justify-between rounded-lg border border-[var(--hp-border)] bg-[var(--hp-bg)] px-4 text-sm hover:bg-[var(--hp-surface-2)]"
              >
                <span>Clear Recommendation History</span>
                <span className="font-mono-nums text-xs text-[var(--hp-muted)]">
                  {currentUser.recommendationHistoryCount}
                </span>
              </button>

              {/* Text Size Quick Control in Settings */}
              <div className="rounded-lg border border-[var(--hp-border)] bg-[var(--hp-bg)] p-4">
                <div className="text-sm font-semibold">Text Size</div>
                <div className="mt-2.5 grid grid-cols-2 gap-2 sm:grid-cols-4">
                  {Object.values(HOPPIC_TEXT_SIZES).map((ts) => (
                    <button
                      key={ts.id}
                      type="button"
                      onClick={() => {
                        setEditTextSize(ts.id);
                        onTextSizeChange(ts.id);
                      }}
                      className={`rounded-lg border px-3 py-2 text-left text-xs font-medium ${
                        activeTextSize === ts.id
                          ? 'border-[var(--hp-accent)] bg-[var(--hp-surface-2)] font-semibold'
                          : 'border-[var(--hp-border)] bg-[var(--hp-surface)]'
                      }`}
                    >
                      {ts.name} ({ts.rootPx}px)
                    </button>
                  ))}
                </div>
              </div>

              {/* Blocked & Muted Accounts Manager */}
              <div className="rounded-lg border border-[var(--hp-border)] bg-[var(--hp-bg)] p-4 space-y-3">
                <div className="text-sm font-semibold">
                  Blocked &amp; Muted Accounts ({blockedUsers.length + mutedUsers.length})
                </div>
                {blockedUsers.length === 0 && mutedUsers.length === 0 ? (
                  <p className="text-xs text-[var(--hp-muted)]">
                    No blocked or muted accounts. You can mute or block someone anytime when reporting.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {blockedUsers.map((bu) => (
                      <div key={`blk-${bu.id}`} className="flex items-center justify-between gap-2 rounded-md border border-[var(--hp-border)] bg-[var(--hp-surface)] px-3 py-2 text-xs">
                        <span>
                          <strong>@{bu.username}</strong> · Blocked
                        </span>
                        <button
                          type="button"
                          onClick={async () => {
                            await apiRequest(`/api/users/${bu.id}/block`, { method: 'POST' });
                            await loadSafetyLists();
                          }}
                          className="rounded border border-[var(--hp-border-strong)] px-2.5 py-1 text-xs font-medium"
                        >
                          Unblock
                        </button>
                      </div>
                    ))}
                    {mutedUsers.map((mu) => (
                      <div key={`mute-${mu.id}`} className="flex items-center justify-between gap-2 rounded-md border border-[var(--hp-border)] bg-[var(--hp-surface)] px-3 py-2 text-xs">
                        <span>
                          <strong>@{mu.username}</strong> · Muted
                        </span>
                        <button
                          type="button"
                          onClick={async () => {
                            await apiRequest(`/api/users/${mu.id}/mute`, { method: 'POST' });
                            await loadSafetyLists();
                          }}
                          className="rounded border border-[var(--hp-border-strong)] px-2.5 py-1 text-xs font-medium"
                        >
                          Unmute
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="rounded-lg border border-[var(--hp-border)] bg-[var(--hp-bg)] p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-sm font-semibold">Active Sessions ({sessions.length})</div>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={handleLogout}
                      className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-[var(--hp-border)] px-3 text-xs text-[var(--hp-muted)] hover:text-[var(--hp-text)]"
                    >
                      <LogOut className="h-3.5 w-3.5" />
                      Sign Out
                    </button>
                    <button
                      type="button"
                      onClick={handleLogoutAll}
                      style={{ borderColor: 'var(--hp-danger-border)', color: 'var(--hp-danger-text)' }}
                      className="min-h-[36px] rounded-lg border px-3 text-xs"
                    >
                      Log Out All Devices
                    </button>
                  </div>
                </div>
                <ul className="mt-3 space-y-2 text-xs text-[var(--hp-muted)]">
                  {sessions.map((s) => (
                    <li key={s.id} className="flex items-center justify-between gap-2">
                      <span className="truncate">{s.userAgent}</span>
                      <span className="shrink-0 font-mono-nums">
                        {s.isCurrent ? 'Current' : new Date(s.lastSeenAt).toLocaleDateString()}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--hp-border)] pt-4">
                <button
                  type="button"
                  onClick={handleExportData}
                  className="inline-flex min-h-[42px] items-center gap-2 rounded-lg border border-[var(--hp-border)] px-4 text-xs font-semibold"
                >
                  <Download className="h-4 w-4" />
                  Download My Data
                </button>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={async () => {
                      const res = await apiRequest<{ user: PrivateAccountDetails; message: string }>(
                        '/api/auth/delete-account',
                        { method: 'POST', body: JSON.stringify({ mode: 'deactivate' }) },
                      );
                      onUserUpdated(res.user);
                      setSecurityMsg(res.message);
                    }}
                    className="min-h-[42px] rounded-lg border border-[var(--hp-border)] px-4 text-xs text-[var(--hp-muted)]"
                  >
                    Deactivate Profile
                  </button>
                  {currentUser.deletionScheduledAt ? (
                    <button
                      type="button"
                      onClick={async () => {
                        const res = await apiRequest<{ user: PrivateAccountDetails; message: string }>(
                          '/api/auth/cancel-deletion',
                          { method: 'POST' },
                        );
                        onUserUpdated(res.user);
                        setSecurityMsg(res.message);
                      }}
                      className="min-h-[42px] rounded-lg border border-[var(--hp-border-strong)] bg-[var(--hp-bg)] px-4 text-xs font-semibold text-[var(--hp-text)]"
                    >
                      Cancel Scheduled Deletion
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={async () => {
                        const res = await apiRequest<{ user: PrivateAccountDetails | null; message: string }>(
                          '/api/auth/delete-account',
                          { method: 'POST', body: JSON.stringify({ mode: 'schedule_delete' }) },
                        );
                        setSecurityMsg(res.message);
                        onUserUpdated(res.user);
                      }}
                      style={{ borderColor: 'var(--hp-danger-border)', color: 'var(--hp-danger-text)' }}
                      className="min-h-[42px] rounded-lg border px-4 text-xs"
                    >
                      Schedule Deletion (14d)
                    </button>
                  )}
                </div>
              </div>
              <p className="text-[11px] text-[var(--hp-muted)] leading-relaxed">
                Scheduling deletion immediately hides your profile and videos publicly, signs out active devices, queues
                all uploaded videos and profile media for permanent removal, and displays past conversation
                messages as &ldquo;Deleted account&rdquo;. You can sign back in within 14 days to recover.
              </p>
            </div>
          )}
        </>
      )}
    </div>
  );
};
