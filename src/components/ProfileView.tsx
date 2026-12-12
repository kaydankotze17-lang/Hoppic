import React, { useEffect, useState } from 'react';
import {
  BookOpen,
  Download,
  KeyRound,
  LogOut,
  Palette,
  Play,
  Shield,
  ShieldAlert,
  Sparkles,
  UserCheck,
} from 'lucide-react';
import { apiRequest } from '../lib/api';
import { HOPPIC_FONTS, HOPPIC_THEMES } from '../lib/themes';
import { isStaffOrFounder } from '../shared/security';
import type {
  FontChoice,
  PrivateAccountDetails,
  PublicUserSummary,
  SessionRecord,
  ThemeId,
  VideoRecord,
} from '../shared/types';

interface ProfileViewProps {
  currentUser: PrivateAccountDetails | null;
  viewingUserId: string | null;
  onResetToSelf: () => void;
  onRequireAuth: () => void;
  onUserUpdated: (user: PrivateAccountDetails | null) => void;
  onOpenSafetyCentre: () => void;
  onOpenAdminConsole: () => void;
  onOpenBlueprint: () => void;
  onSelectVideo: (videoId: string) => void;
}

export const ProfileView: React.FC<ProfileViewProps> = ({
  currentUser,
  viewingUserId,
  onResetToSelf,
  onRequireAuth,
  onUserUpdated,
  onOpenSafetyCentre,
  onOpenAdminConsole,
  onOpenBlueprint,
  onSelectVideo,
}) => {
  const targetId = viewingUserId || currentUser?.id || null;
  const isOwnProfile = Boolean(currentUser && targetId === currentUser.id);

  const [profile, setProfile] = useState<PublicUserSummary | null>(null);
  const [videos, setVideos] = useState<VideoRecord[]>([]);
  const [savedVideos, setSavedVideos] = useState<VideoRecord[]>([]);
  const [viewerFollows, setViewerFollows] = useState(false);
  const [tab, setTab] = useState<'videos' | 'saved' | 'studio' | 'security'>('videos');

  // Theme & Profile Studio Form
  const [editDisplayName, setEditDisplayName] = useState('');
  const [editBio, setEditBio] = useState('');
  const [editBannerText, setEditBannerText] = useState('');
  const [editTheme, setEditTheme] = useState<ThemeId>('forest');
  const [editFont, setEditFont] = useState<FontChoice>('jakarta');
  const [studioSavedMsg, setStudioSavedMsg] = useState<string | null>(null);

  // Security & 2FA
  const [sessions, setSessions] = useState<SessionRecord[]>([]);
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
      setEditTheme(res.profile.profileTheme);
      setEditFont(res.profile.profileFont);
    } catch {
      setProfile(null);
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
    }
  }, [isOwnProfile, tab]);

  if (!targetId) {
    return (
      <div className="mx-auto max-w-xl px-4 py-16 text-center">
        <div className="rounded-2xl border border-white/10 bg-[var(--hp-surface)] p-8">
          <UserCheck className="mx-auto h-10 w-10 text-[var(--hp-accent)]" />
          <h1 className="mt-4 font-display text-2xl font-bold">Your HopPic Profile</h1>
          <p className="mt-2 text-sm text-[var(--hp-muted)]">
            Sign in to customize your Forest banner, manage security &amp; 2FA, or open the Safety &amp; Admin Consoles.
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
              onClick={onOpenBlueprint}
              className="min-h-[44px] rounded-xl border border-white/15 px-5 text-sm font-medium text-[var(--hp-text)]"
            >
              View Platform Blueprint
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

  async function handleSaveStudio(e: React.FormEvent) {
    e.preventDefault();
    setStudioSavedMsg(null);
    const res = await apiRequest<{ user: PrivateAccountDetails }>('/api/profile', {
      method: 'PATCH',
      body: JSON.stringify({
        displayName: editDisplayName,
        bio: editBio,
        bannerText: editBannerText,
        profileTheme: editTheme,
        profileFont: editFont,
      }),
    });
    onUserUpdated(res.user);
    setStudioSavedMsg('Profile & Theme Studio settings saved.');
    await loadProfile();
  }

  async function handleRestoreDefaults() {
    const res = await apiRequest<{ user: PrivateAccountDetails }>('/api/profile', {
      method: 'PATCH',
      body: JSON.stringify({
        profileTheme: 'forest',
        profileFont: 'jakarta',
        bannerText: '',
      }),
    });
    onUserUpdated(res.user);
    setEditTheme('forest');
    setEditFont('jakarta');
    setEditBannerText('');
    setStudioSavedMsg('Restored Forest default theme.');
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
      setSecurityMsg('TOTP 2FA enabled on this account.');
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

  return (
    <div className="mx-auto max-w-5xl px-4 pt-4 pb-24 lg:px-8 lg:py-8">
      {viewingUserId && currentUser && viewingUserId !== currentUser.id && (
        <button
          type="button"
          onClick={onResetToSelf}
          className="mb-3 text-xs font-medium text-[var(--hp-accent)] hover:underline"
        >
          ← Back to my profile
        </button>
      )}

      {profile && (
        <>
          {/* Profile Banner & Identity Card */}
          <div className="overflow-hidden rounded-2xl border border-white/10 bg-[var(--hp-surface)]">
            <div className="relative h-40 sm:h-52 w-full">
              <img
                src={profile.bannerUrl || '/src/assets/images/hoppic_forest_banner_1797055147384.jpg'}
                alt={`${profile.displayName} banner`}
                referrerPolicy="no-referrer"
                className="h-full w-full object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-[var(--hp-surface)] via-black/35 to-transparent" />
              {profile.bannerText && (
                <div className="absolute top-4 left-5 right-5 font-display text-lg sm:text-2xl font-bold tracking-tight text-white drop-shadow">
                  {profile.bannerText}
                </div>
              )}
            </div>

            <div className="px-5 pb-6">
              <div className="-mt-10 relative flex flex-wrap items-end justify-between gap-4">
                <div className="flex items-end gap-4">
                  <img
                    src={profile.avatarUrl}
                    alt={profile.displayName}
                    referrerPolicy="no-referrer"
                    className="h-20 w-20 rounded-2xl border-2 border-[var(--hp-surface)] object-cover bg-[var(--hp-bg)]"
                  />
                  <div className="pt-10 sm:pt-0">
                    <h1 className="font-display text-xl font-bold">{profile.displayName}</h1>
                    <p className="text-xs text-[var(--hp-muted)]">
                      @{profile.username}
                      {profile.triageBadge && ` · ${profile.triageBadge}`}
                      {profile.isDemoAccount && ' · Demo Account'}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {!isOwnProfile ? (
                    <button
                      type="button"
                      onClick={handleFollowToggle}
                      className={`min-h-[42px] rounded-xl px-4 text-sm font-semibold ${
                        viewerFollows
                          ? 'border border-white/15 bg-[var(--hp-bg)] text-[var(--hp-text)]'
                          : 'bg-[var(--hp-accent)] text-[var(--hp-accent-text)]'
                      }`}
                    >
                      {viewerFollows ? 'Following' : 'Follow'}
                    </button>
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={onOpenSafetyCentre}
                        className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-white/10 bg-[var(--hp-bg)] px-3 text-xs font-medium hover:border-[var(--hp-accent)]/40"
                      >
                        <ShieldAlert className="h-3.5 w-3.5 text-[var(--hp-accent)]" />
                        Safety Centre
                      </button>
                      {currentUser && isStaffOrFounder(currentUser.role) && (
                        <button
                          type="button"
                          onClick={onOpenAdminConsole}
                          className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[var(--hp-accent)] px-3.5 text-xs font-semibold text-[var(--hp-accent-text)]"
                        >
                          <Shield className="h-3.5 w-3.5" />
                          Admin &amp; Founder Console
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={onOpenBlueprint}
                        className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-white/10 bg-[var(--hp-bg)] px-3 text-xs font-medium"
                      >
                        <BookOpen className="h-3.5 w-3.5" />
                        Status &amp; Docs
                      </button>
                    </>
                  )}
                </div>
              </div>

              {profile.bio && (
                <p className="mt-4 max-w-2xl text-sm text-[var(--hp-text)]/90 leading-relaxed">{profile.bio}</p>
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
                    Role: <span className="text-[var(--hp-text)] font-medium">{currentUser.role}</span> · Creator:{' '}
                    <span className="text-[var(--hp-accent)] font-medium">{currentUser.creatorStatus}</span>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Profile Tabs */}
          <div className="mt-5 flex flex-wrap gap-1 rounded-xl bg-[var(--hp-surface)] p-1">
            <button
              type="button"
              onClick={() => setTab('videos')}
              className={`min-h-[40px] rounded-lg px-4 text-xs font-semibold ${
                tab === 'videos' ? 'bg-[var(--hp-surface-2)] text-[var(--hp-accent)]' : 'text-[var(--hp-muted)]'
              }`}
            >
              Videos ({videos.length})
            </button>
            {isOwnProfile && (
              <>
                <button
                  type="button"
                  onClick={() => setTab('saved')}
                  className={`min-h-[40px] rounded-lg px-4 text-xs font-semibold ${
                    tab === 'saved' ? 'bg-[var(--hp-surface-2)] text-[var(--hp-accent)]' : 'text-[var(--hp-muted)]'
                  }`}
                >
                  Saved ({savedVideos.length})
                </button>
                <button
                  type="button"
                  onClick={() => setTab('studio')}
                  className={`min-h-[40px] rounded-lg px-4 text-xs font-semibold ${
                    tab === 'studio' ? 'bg-[var(--hp-surface-2)] text-[var(--hp-accent)]' : 'text-[var(--hp-muted)]'
                  }`}
                >
                  Theme &amp; Typography Studio
                </button>
                <button
                  type="button"
                  onClick={() => setTab('security')}
                  className={`min-h-[40px] rounded-lg px-4 text-xs font-semibold ${
                    tab === 'security' ? 'bg-[var(--hp-surface-2)] text-[var(--hp-accent)]' : 'text-[var(--hp-muted)]'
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
                  className="group relative aspect-[9/16] overflow-hidden rounded-xl border border-white/10 bg-black text-left"
                >
                  <video
                    src={v.videoUrl}
                    poster={v.posterUrl}
                    muted
                    playsInline
                    preload="metadata"
                    className="h-full w-full object-cover transition-transform group-hover:scale-105"
                  />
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
                <div className="col-span-full rounded-2xl border border-white/10 bg-[var(--hp-surface)] p-8 text-center text-sm text-[var(--hp-muted)]">
                  No videos in this view yet.
                </div>
              )}
            </div>
          )}

          {/* CREATOR THEME & TYPOGRAPHY STUDIO */}
          {tab === 'studio' && isOwnProfile && (
            <form
              onSubmit={handleSaveStudio}
              className="mt-5 space-y-5 rounded-2xl border border-white/10 bg-[var(--hp-surface)] p-6"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="flex items-center gap-2 font-display text-lg font-semibold">
                    <Palette className="h-5 w-5 text-[var(--hp-accent)]" />
                    Creator Theme &amp; Typography Studio
                  </h2>
                  <p className="text-xs text-[var(--hp-muted)]">
                    Customize your Forest theme, banner identity text, and font pairing.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleRestoreDefaults}
                  className="min-h-[38px] rounded-xl border border-white/10 px-3 text-xs text-[var(--hp-muted)] hover:text-[var(--hp-text)]"
                >
                  Restore Default
                </button>
              </div>

              {studioSavedMsg && (
                <div className="rounded-xl border border-[var(--hp-accent)]/30 bg-[var(--hp-surface-2)] px-4 py-2.5 text-sm">
                  {studioSavedMsg}
                </div>
              )}

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="studio-display" className="block text-xs font-medium text-[var(--hp-muted)]">
                    Display Name
                  </label>
                  <input
                    id="studio-display"
                    type="text"
                    value={editDisplayName}
                    onChange={(e) => setEditDisplayName(e.target.value)}
                    className="mt-1 w-full min-h-[42px] rounded-xl border border-white/10 bg-[var(--hp-bg)] px-3.5 text-sm"
                  />
                </div>
                <div>
                  <label htmlFor="studio-banner-text" className="block text-xs font-medium text-[var(--hp-muted)]">
                    Large Banner Identity Text
                  </label>
                  <input
                    id="studio-banner-text"
                    type="text"
                    maxLength={60}
                    value={editBannerText}
                    onChange={(e) => setEditBannerText(e.target.value)}
                    placeholder="Optional headline across banner"
                    className="mt-1 w-full min-h-[42px] rounded-xl border border-white/10 bg-[var(--hp-bg)] px-3.5 text-sm"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="studio-bio" className="block text-xs font-medium text-[var(--hp-muted)]">
                  Bio
                </label>
                <textarea
                  id="studio-bio"
                  rows={2}
                  maxLength={300}
                  value={editBio}
                  onChange={(e) => setEditBio(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-white/10 bg-[var(--hp-bg)] p-3 text-sm"
                />
              </div>

              <div>
                <div className="text-xs font-medium text-[var(--hp-muted)]">Theme Selection</div>
                <div className="mt-2 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  {Object.values(HOPPIC_THEMES).map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setEditTheme(t.id)}
                      className={`flex items-center justify-between rounded-xl border p-3.5 text-left ${
                        editTheme === t.id
                          ? 'border-[var(--hp-accent)] bg-[var(--hp-surface-2)]'
                          : 'border-white/10 bg-[var(--hp-bg)]'
                      }`}
                    >
                      <div className="pr-3">
                        <div className="text-sm font-semibold">{t.name}</div>
                        <div className="mt-0.5 text-xs text-[var(--hp-muted)]">{t.description}</div>
                      </div>
                      <span
                        className="h-6 w-6 shrink-0 rounded-lg border border-white/20"
                        style={{ backgroundColor: t.accent }}
                      />
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <div className="text-xs font-medium text-[var(--hp-muted)]">Typography Studio</div>
                <div className="mt-2 grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                  {Object.values(HOPPIC_FONTS).map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setEditFont(f.id)}
                      className={`rounded-xl border p-3 text-left ${
                        editFont === f.id
                          ? 'border-[var(--hp-accent)] bg-[var(--hp-surface-2)]'
                          : 'border-white/10 bg-[var(--hp-bg)]'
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

              <div className="rounded-xl border border-white/10 bg-[var(--hp-bg)] p-4 text-xs text-[var(--hp-muted)]">
                <div className="flex items-center gap-1.5 font-semibold text-[var(--hp-text)]">
                  <Sparkles className="h-4 w-4 text-[var(--hp-accent)]" />
                  Proposed Follower Milestone Rewards (Beta Proposals)
                </div>
                <p className="mt-1">
                  100: Profile decoration · 500: Banner style · 1,000: Creator theme · 5,000: Animated effects · 10,000+: Premium collections. Follower counts never grant moderation power.
                </p>
              </div>

              <button
                type="submit"
                className="min-h-[44px] rounded-xl bg-[var(--hp-accent)] px-6 text-sm font-semibold text-[var(--hp-accent-text)]"
              >
                Save Studio Changes
              </button>
            </form>
          )}

          {/* SECURITY, 2FA, SESSIONS & ACCOUNT LIFECYCLE */}
          {tab === 'security' && isOwnProfile && currentUser && (
            <div className="mt-5 space-y-5 rounded-2xl border border-white/10 bg-[var(--hp-surface)] p-6">
              <h2 className="font-display text-lg font-semibold">Security, Accessibility &amp; Privacy Controls</h2>

              {securityMsg && (
                <div className="rounded-xl border border-[var(--hp-accent)]/30 bg-[var(--hp-surface-2)] p-3 text-sm">
                  {securityMsg}
                </div>
              )}
              {securityErr && (
                <div className="rounded-xl border border-red-400/30 bg-red-950/40 p-3 text-sm text-red-200">
                  {securityErr}
                </div>
              )}

              {/* 2FA Enrollment */}
              <div className="rounded-xl border border-white/10 bg-[var(--hp-bg)] p-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2 text-sm font-semibold">
                      <KeyRound className="h-4 w-4 text-[var(--hp-accent)]" />
                      Two-Factor Authentication (TOTP)
                    </div>
                    <p className="mt-0.5 text-xs text-[var(--hp-muted)]">
                      Mandatory for Founder and platform staff. Status:{' '}
                      <strong className="text-[var(--hp-text)]">
                        {currentUser.twoFactorEnabled ? 'Enabled' : 'Not enabled'}
                      </strong>
                    </p>
                  </div>
                  {!currentUser.twoFactorEnabled && !totpSecret && (
                    <button
                      type="button"
                      onClick={handleSetup2fa}
                      className="min-h-[40px] rounded-xl bg-[var(--hp-accent)] px-4 text-xs font-semibold text-[var(--hp-accent-text)]"
                    >
                      Enable 2FA
                    </button>
                  )}
                </div>

                {totpSecret && (
                  <form onSubmit={handleVerify2fa} className="mt-4 space-y-3 border-t border-white/10 pt-3">
                    <div className="text-xs text-[var(--hp-muted)]">
                      Add this secret to your authenticator app:{' '}
                      <code className="font-mono-nums text-[var(--hp-accent)]">{totpSecret}</code>
                    </div>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        inputMode="numeric"
                        required
                        value={totpCodeInput}
                        onChange={(e) => setTotpCodeInput(e.target.value)}
                        placeholder="6-digit authenticator code"
                        className="flex-1 min-h-[40px] rounded-xl border border-white/10 bg-[var(--hp-surface)] px-3 font-mono-nums text-sm"
                      />
                      <button
                        type="submit"
                        className="min-h-[40px] rounded-xl bg-[var(--hp-accent)] px-4 text-xs font-semibold text-[var(--hp-accent-text)]"
                      >
                        Verify Code
                      </button>
                    </div>
                  </form>
                )}
              </div>

              {/* Accessibility & Feed Preferences */}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <label className="flex min-h-[48px] items-center justify-between rounded-xl border border-white/10 bg-[var(--hp-bg)] px-4 text-sm">
                  <span>Data-Saver Mode (Limit Preloads)</span>
                  <input
                    type="checkbox"
                    checked={currentUser.dataSaverMode}
                    onChange={(e) => handleTogglePref('dataSaverMode', e.target.checked)}
                    className="h-4 w-4 accent-[var(--hp-accent)]"
                  />
                </label>
                <label className="flex min-h-[48px] items-center justify-between rounded-xl border border-white/10 bg-[var(--hp-bg)] px-4 text-sm">
                  <span>Reduced Motion</span>
                  <input
                    type="checkbox"
                    checked={currentUser.reducedMotion}
                    onChange={(e) => handleTogglePref('reducedMotion', e.target.checked)}
                    className="h-4 w-4 accent-[var(--hp-accent)]"
                  />
                </label>
                <label className="flex min-h-[48px] items-center justify-between rounded-xl border border-white/10 bg-[var(--hp-bg)] px-4 text-sm">
                  <span>Inbox Activity Summary</span>
                  <input
                    type="checkbox"
                    checked={currentUser.showInboxActivitySummary}
                    onChange={(e) => handleTogglePref('showInboxActivitySummary', e.target.checked)}
                    className="h-4 w-4 accent-[var(--hp-accent)]"
                  />
                </label>
                <button
                  type="button"
                  onClick={async () => {
                    const res = await apiRequest<{ user: PrivateAccountDetails }>('/api/profile/clear-recommendations', {
                      method: 'POST',
                    });
                    onUserUpdated(res.user);
                    setSecurityMsg('Recommendation history cleared.');
                  }}
                  className="flex min-h-[48px] items-center justify-between rounded-xl border border-white/10 bg-[var(--hp-bg)] px-4 text-sm hover:border-[var(--hp-accent)]/40"
                >
                  <span>Clear Recommendation History</span>
                  <span className="font-mono-nums text-xs text-[var(--hp-muted)]">
                    {currentUser.recommendationHistoryCount} signals
                  </span>
                </button>
              </div>

              {/* Active Sessions */}
              <div className="rounded-xl border border-white/10 bg-[var(--hp-bg)] p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-sm font-semibold">Active Sessions ({sessions.length})</div>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={handleLogout}
                      className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-white/10 px-3 text-xs text-[var(--hp-muted)] hover:text-[var(--hp-text)]"
                    >
                      <LogOut className="h-3.5 w-3.5" />
                      Sign Out
                    </button>
                    <button
                      type="button"
                      onClick={handleLogoutAll}
                      className="min-h-[36px] rounded-lg border border-red-400/30 px-3 text-xs text-red-200"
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
                        {s.isCurrent ? 'Current session' : new Date(s.lastSeenAt).toLocaleDateString()}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>

              {/* POPIA Data Export & Account Deletion */}
              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/10 pt-4">
                <button
                  type="button"
                  onClick={handleExportData}
                  className="inline-flex min-h-[42px] items-center gap-2 rounded-xl border border-white/15 px-4 text-xs font-semibold"
                >
                  <Download className="h-4 w-4" />
                  Export My Data (JSON)
                </button>
                <div className="flex gap-2">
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
                    className="min-h-[42px] rounded-xl border border-white/15 px-4 text-xs text-[var(--hp-muted)]"
                  >
                    Deactivate Profile
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      const res = await apiRequest<{ user: PrivateAccountDetails; message: string }>(
                        '/api/auth/delete-account',
                        { method: 'POST', body: JSON.stringify({ mode: 'schedule_delete' }) },
                      );
                      onUserUpdated(res.user);
                      setSecurityMsg(res.message);
                    }}
                    className="min-h-[42px] rounded-xl border border-red-400/30 px-4 text-xs text-red-200"
                  >
                    Schedule Deletion (14d window)
                  </button>
                </div>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
};
