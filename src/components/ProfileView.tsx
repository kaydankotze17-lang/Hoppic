import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  ArrowLeft,
  Award,
  BarChart3,
  BookOpen,
  Bookmark,
  Camera,
  CheckCircle2,
  ChevronRight,
  Clock,
  Download,
  Film,
  Flag,
  Flame,
  FolderHeart,
  Handshake,
  HelpCircle,
  Image as ImageIcon,
  KeyRound,
  LogOut,
  Megaphone,
  MessageCircle,
  Moon,
  Palette,
  PawPrint,
  Play,
  Plus,
  Scale,
  Settings,
  Share2,
  Shield,
  ShieldAlert,
  Smartphone,
  Sparkles,
  Sun,
  Trash2,
  Trees,
  Type as TypeIcon,
  Upload,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import { apiRequest, apiUploadWithProgress } from '../lib/api';
import { copyTextToClipboard, getSavedPublicShareOrigin } from '../lib/share';
import { buildHopPicShareUrl } from '../shared/shareUrl';
import { AccountAgeBadgePill } from './AccountAgeBadgePill';
import {
  formatRoleLabel,
  HOPPIC_FONTS,
  HOPPIC_TEXT_SIZES,
  HOPPIC_THEMES,
  normalizeTextSizeId,
  normalizeThemeId,
} from '../lib/themes';
import { hasStaffConsoleAccess, TEAM_CATALOG } from '../shared/security';
import { getVideoFilterCss } from '../shared/videoRules';
import type {
  AgeVerificationSubmission,
  CreatorAnalyticsSummary,
  FontChoice,
  PrivateAccountDetails,
  PublicUserSummary,
  ReportTargetType,
  SessionRecord,
  TeamApplicationRecord,
  TeamId,
  TextSizeId,
  ThemeId,
  UserActivityItem,
  UserNotificationPreferences,
  UserStatusStory,
  VideoRecord,
} from '../shared/types';
import { createDefaultNotificationPreferences, HOP_EVOLUTION_COSMETICS } from '../shared/engagement';
import { HopCollectionsPanel } from './HopCollectionsPanel';
import { HopCollaborationsPanel } from './HopCollaborationsPanel';
import { HopEvolutionPanel } from './HopEvolutionPanel';
import { HopMomentsModal } from './HopMomentsModal';
import { HopStreaksPanel } from './HopStreaksPanel';
import { HopXpPanel } from './HopXpPanel';
import { ImageCropModal } from './ImageCropModal';
import { CustomSelect } from './ui/CustomSelect';
import { ToggleSwitch } from './ui/ToggleSwitch';

interface ProfileViewProps {
  currentUser: PrivateAccountDetails | null;
  viewingUserId: string | null;
  publicShareOrigin?: string | null;
  statuses?: UserStatusStory[];
  activeTheme: ThemeId;
  activeTextSize: TextSizeId;
  onToggleTheme: () => void;
  onTextSizeChange: (size: TextSizeId) => void;
  onResetToSelf: () => void;
  onRequireAuth: () => void;
  onUserUpdated: (user: PrivateAccountDetails | null) => void;
  onStatusesChanged?: () => void;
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
  onMessageCreator?: (creator: PublicUserSummary) => void;
  onOpenAccountStanding?: () => void;
  onOpenAppearanceStudio?: () => void;
  onOpenPets?: () => void;
  onOpenReportCentre?: () => void;
  onOpenPromote?: () => void;
  onOpenSupportCentre?: () => void;
  onOpenStaffApply?: () => void;
  onOpenLegal?: () => void;
  onOpenWrapped?: () => void;
}

type SettingsSectionId = 'profile' | 'activity' | 'security' | 'teams' | 'account';

const STATUS_TONES = [
  { id: '#18191c', label: 'Charcoal' },
  { id: '#1d4ed8', label: 'Cobalt' },
  { id: '#065f46', label: 'Forest' },
  { id: '#7c2d12', label: 'Amber' },
  { id: '#581c87', label: 'Plum' },
];

async function compressImageFileToDataUrl(file: File, maxDim = 960): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read image file.'));
    reader.onload = () => {
      const raw = String(reader.result || '');
      if (file.size <= 1_400_000 && /^data:image\/(jpeg|jpg|png|webp);base64,/i.test(raw)) {
        resolve(raw);
        return;
      }
      const img = new Image();
      img.onerror = () => reject(new Error('Unsupported image format. Use JPEG, PNG, or WebP.'));
      img.onload = () => {
        const scale = Math.min(1, maxDim / Math.max(img.width || 1, img.height || 1));
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(raw);
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);
        resolve(canvas.toDataURL('image/jpeg', 0.84));
      };
      img.src = raw;
    };
    reader.readAsDataURL(file);
  });
}

export const ProfileView: React.FC<ProfileViewProps> = ({
  currentUser,
  viewingUserId,
  publicShareOrigin = null,
  statuses = [],
  activeTheme,
  activeTextSize,
  onToggleTheme,
  onTextSizeChange,
  onResetToSelf,
  onRequireAuth,
  onUserUpdated,
  onStatusesChanged,
  onOpenSafetyCentre,
  onOpenReportModal,
  onOpenAdminConsole,
  onOpenGuidelines,
  onOpenAndroidApp,
  onSelectVideo,
  onMessageCreator,
  onOpenAccountStanding,
  onOpenAppearanceStudio,
  onOpenPets,
  onOpenReportCentre,
  onOpenPromote,
  onOpenSupportCentre,
  onOpenStaffApply,
  onOpenLegal,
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

  // Settings Slide-Over Drawer
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [settingsSection, setSettingsSection] = useState<SettingsSectionId>('profile');

  const [creatorAnalytics, setCreatorAnalytics] = useState<CreatorAnalyticsSummary | null>(null);
  const [loadingAnalytics, setLoadingAnalytics] = useState(false);

  // Appearance & Profile Form
  const [editDisplayName, setEditDisplayName] = useState('');
  const [editBio, setEditBio] = useState('');
  const [editBannerText, setEditBannerText] = useState('');
  const [editAvatarUrl, setEditAvatarUrl] = useState('');
  const [editBannerUrl, setEditBannerUrl] = useState('');
  const [uploadingSlot, setUploadingSlot] = useState<'avatar' | 'banner' | null>(null);
  const [uploadProgressPct, setUploadProgressPct] = useState(0);
  const [cropSlot, setCropSlot] = useState<'avatar' | 'banner'>('avatar');
  const [cropFile, setCropFile] = useState<File | null>(null);
  const [cropModalOpen, setCropModalOpen] = useState(false);
  const [cropError, setCropError] = useState<string | null>(null);
  const [editTheme, setEditTheme] = useState<ThemeId>('sapphire');
  const [editFont, setEditFont] = useState<FontChoice>('system');
  const [editTextSize, setEditTextSize] = useState<TextSizeId>(activeTextSize);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);
  const [profileActionMsg, setProfileActionMsg] = useState<string | null>(null);
  const [assetError, setAssetError] = useState<string | null>(null);

  // Recent Activity
  const [activities, setActivities] = useState<UserActivityItem[]>([]);
  const [loadingActivity, setLoadingActivity] = useState(false);

  // 24h Status Upload & Viewer
  const [statusModalOpen, setStatusModalOpen] = useState(false);
  const [statusText, setStatusText] = useState('');
  const [statusTone, setStatusTone] = useState(STATUS_TONES[0].id);
  const [statusFile, setStatusFile] = useState<File | null>(null);
  const [statusUploading, setStatusUploading] = useState(false);
  const [statusError, setStatusError] = useState<string | null>(null);
  const [viewingStatusIdx, setViewingStatusIdx] = useState<number | null>(null);

  // Security, 2FA & Safety Lists
  const [sessions, setSessions] = useState<SessionRecord[]>([]);
  const [blockedUsers, setBlockedUsers] = useState<PublicUserSummary[]>([]);
  const [mutedUsers, setMutedUsers] = useState<PublicUserSummary[]>([]);
  const [totpSecret, setTotpSecret] = useState<string | null>(null);
  const [totpCodeInput, setTotpCodeInput] = useState('');
  const [securityMsg, setSecurityMsg] = useState<string | null>(null);
  const [securityErr, setSecurityErr] = useState<string | null>(null);

  // 18+ Human-Only Verification (Selfie + ID)
  const [ageSub, setAgeSub] = useState<AgeVerificationSubmission | null>(null);
  const [selfieDataUrl, setSelfieDataUrl] = useState('');
  const [idDocDataUrl, setIdDocDataUrl] = useState('');
  const [confirmedHumanOnly, setConfirmedHumanOnly] = useState(false);
  const [ageSubmitting, setAgeSubmitting] = useState(false);
  const [selfieCamOpen, setSelfieCamOpen] = useState(false);
  const selfieVideoRef = useRef<HTMLVideoElement | null>(null);
  const selfieStreamRef = useRef<MediaStream | null>(null);

  // 10-Question Team Applications
  const [selectedTeamId, setSelectedTeamId] = useState<TeamId>('moderation');
  const [teamAnswers, setTeamAnswers] = useState<string[]>(Array(10).fill(''));
  const [myTeamApps, setMyTeamApps] = useState<TeamApplicationRecord[]>([]);
  const [teamSubmitting, setTeamSubmitting] = useState(false);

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

  async function loadActivity() {
    if (!isOwnProfile) return;
    setLoadingActivity(true);
    try {
      const r = await apiRequest<{ activities: UserActivityItem[] }>('/api/activity/mine');
      setActivities(Array.isArray(r.activities) ? r.activities : []);
    } catch {
      setActivities([]);
    } finally {
      setLoadingActivity(false);
    }
  }

  async function loadAnalytics() {
    if (!isOwnProfile) return;
    setLoadingAnalytics(true);
    try {
      const r = await apiRequest<{ summary: CreatorAnalyticsSummary }>('/api/creator/analytics');
      setCreatorAnalytics(r.summary || null);
    } catch {
      setCreatorAnalytics(null);
    } finally {
      setLoadingAnalytics(false);
    }
  }

  async function loadVerificationAndTeamApps() {
    if (!isOwnProfile) return;
    try {
      const [ageRes, teamRes] = await Promise.all([
        apiRequest<{ submission: AgeVerificationSubmission | null }>('/api/age-verification/mine'),
        apiRequest<{ applications: TeamApplicationRecord[] }>('/api/teams/applications/mine'),
      ]);
      setAgeSub(ageRes.submission);
      setMyTeamApps(Array.isArray(teamRes.applications) ? teamRes.applications : []);
    } catch {
      // ignore
    }
  }

  function stopSelfieCam() {
    if (selfieStreamRef.current) {
      selfieStreamRef.current.getTracks().forEach((t) => t.stop());
      selfieStreamRef.current = null;
    }
    setSelfieCamOpen(false);
  }

  useEffect(() => {
    setFeedTab('videos');
    setReportMenuOpen(false);
    void loadProfile();
  }, [targetId, currentUser?.id]);

  useEffect(() => {
    if (!settingsOpen || !isOwnProfile) {
      stopSelfieCam();
      return;
    }
    if (settingsSection === 'security') {
      apiRequest<{ sessions: SessionRecord[] }>('/api/auth/sessions')
        .then((r) => setSessions(r.sessions))
        .catch(() => {});
      void loadSafetyLists();
      void loadVerificationAndTeamApps();
    } else if (settingsSection === 'teams') {
      void loadVerificationAndTeamApps();
    } else if (settingsSection === 'activity') {
      void loadAnalytics();
      void loadActivity();
    }
    if (settingsSection !== 'security') {
      stopSelfieCam();
    }
  }, [settingsOpen, settingsSection, isOwnProfile]);

  useEffect(() => {
    return () => stopSelfieCam();
  }, []);

  const profileStatuses = useMemo(
    () => (profile ? statuses.filter((s) => s.userId === profile.id) : []),
    [statuses, profile?.id],
  );

  function openSettingsDrawer(section: SettingsSectionId = 'profile') {
    setSavedMsg(null);
    setAssetError(null);
    setSecurityMsg(null);
    setSecurityErr(null);
    setSettingsSection(section);
    setSettingsOpen(true);
  }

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
                Theme:{' '}
                {activeTheme === 'sapphire'
                  ? 'Electric Sapphire'
                  : activeTheme === 'charcoal'
                  ? 'Charcoal'
                  : activeTheme === 'white'
                  ? 'White'
                  : 'Forest'}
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
              Get Android &amp; iOS App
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

  function openCropForAsset(slot: 'avatar' | 'banner', file: File | null) {
    if (!file) return;
    setCropError(null);
    setAssetError(null);
    setSavedMsg(null);
    setCropSlot(slot);
    setCropFile(file);
    setUploadProgressPct(0);
    setCropModalOpen(true);
  }

  async function handleConfirmCroppedAsset(fileToUpload: File) {
    setUploadingSlot(cropSlot);
    setUploadProgressPct(2);
    setCropError(null);
    setAssetError(null);
    setSavedMsg(null);
    try {
      const form = new FormData();
      form.append('slot', cropSlot);
      form.append('assetFile', fileToUpload);
      const res = await apiUploadWithProgress<{
        url: string;
        animated: boolean;
        user: PrivateAccountDetails;
      }>('/api/profile/assets/upload', form, (pct) => setUploadProgressPct(pct));
      if (cropSlot === 'avatar') setEditAvatarUrl(res.url);
      else setEditBannerUrl(res.url);
      onUserUpdated(res.user);
      setCropModalOpen(false);
      setCropFile(null);
      setSavedMsg(
        `${cropSlot === 'avatar' ? 'Profile photo' : 'Banner'}${res.animated ? ' (Animated)' : ''} saved and synced.`,
      );
      await loadProfile();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to upload asset.';
      setCropError(msg);
      setAssetError(msg);
    } finally {
      setUploadingSlot(null);
    }
  }

  async function handleRemoveProfileAsset(slot: 'avatar' | 'banner') {
    setAssetError(null);
    setSavedMsg(null);
    try {
      const res = await apiRequest<{ user: PrivateAccountDetails }>('/api/profile/assets', {
        method: 'POST',
        body: JSON.stringify(slot === 'avatar' ? { avatarUrl: '' } : { bannerUrl: '' }),
      });
      if (slot === 'avatar') setEditAvatarUrl('');
      else setEditBannerUrl('');
      onUserUpdated(res.user);
      setSavedMsg(`${slot === 'avatar' ? 'Profile photo' : 'Banner'} removed and restored to default.`);
      await loadProfile();
    } catch (err) {
      setAssetError(err instanceof Error ? err.message : 'Unable to remove asset.');
    }
  }

  async function handleSaveAppearance(e: React.FormEvent) {
    e.preventDefault();
    setSavedMsg(null);
    setAssetError(null);
    try {
      if (
        profile &&
        (editAvatarUrl.trim() !== (profile.avatarUrl || '') || editBannerUrl.trim() !== (profile.bannerUrl || ''))
      ) {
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
        profileTheme: 'sapphire',
        profileFont: 'system',
        profileTextSize: 'default',
        bannerText: '',
      }),
    });
    onUserUpdated(res.user);
    onTextSizeChange('default');
    setEditTheme('sapphire');
    setEditFont('system');
    setEditTextSize('default');
    setEditBannerText('');
    setSavedMsg('Restored Electric Sapphire default theme and standard text size.');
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

  async function startSelfieCamera() {
    setSecurityErr(null);
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setSecurityErr('Camera not available in this browser — use the Upload Selfie button instead.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user' }, audio: false });
      selfieStreamRef.current = stream;
      setSelfieCamOpen(true);
      window.setTimeout(() => {
        if (selfieVideoRef.current) {
          selfieVideoRef.current.srcObject = stream;
          selfieVideoRef.current.play().catch(() => {});
        }
      }, 30);
    } catch (err) {
      setSecurityErr(err instanceof Error ? err.message : 'Unable to open camera.');
    }
  }

  function captureSelfieSnapshot() {
    if (!selfieVideoRef.current) return;
    const vid = selfieVideoRef.current;
    const w = vid.videoWidth || 640;
    const h = vid.videoHeight || 480;
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.drawImage(vid, 0, 0, w, h);
      setSelfieDataUrl(canvas.toDataURL('image/jpeg', 0.85));
    }
    stopSelfieCam();
  }

  async function handleAgeVerificationSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSecurityErr(null);
    setSecurityMsg(null);
    if (!selfieDataUrl || !idDocDataUrl) {
      setSecurityErr('Both a live/uploaded selfie and a photo of your ID are required.');
      return;
    }
    if (!confirmedHumanOnly) {
      setSecurityErr('Please confirm the human-only privacy acknowledgement checkbox.');
      return;
    }
    setAgeSubmitting(true);
    try {
      const res = await apiRequest<{ submission: AgeVerificationSubmission; message: string }>(
        '/api/age-verification',
        {
          method: 'POST',
          body: JSON.stringify({
            selfieDataUrl,
            idDocumentDataUrl: idDocDataUrl,
            confirmedHumanOnly: true,
          }),
        },
      );
      setAgeSub(res.submission);
      setSelfieDataUrl('');
      setIdDocDataUrl('');
      setSecurityMsg(res.message);
    } catch (err) {
      setSecurityErr(err instanceof Error ? err.message : 'Could not submit verification.');
    } finally {
      setAgeSubmitting(false);
    }
  }

  async function handleTeamApplySubmit(e: React.FormEvent) {
    e.preventDefault();
    setSecurityErr(null);
    setSecurityMsg(null);
    const def = TEAM_CATALOG[selectedTeamId];
    for (let i = 0; i < 10; i += 1) {
      if ((teamAnswers[i] || '').trim().length < 4) {
        setSecurityErr(`Please complete Question ${i + 1} (at least 4 characters).`);
        return;
      }
    }
    setTeamSubmitting(true);
    try {
      const res = await apiRequest<{ application: TeamApplicationRecord; message: string }>(
        '/api/teams/apply',
        {
          method: 'POST',
          body: JSON.stringify({
            teamId: selectedTeamId,
            answers: def.questions.map((q, idx) => ({ question: q, answer: teamAnswers[idx].trim() })),
          }),
        },
      );
      setMyTeamApps((prev) => [res.application, ...prev]);
      setTeamAnswers(Array(10).fill(''));
      setSecurityMsg(res.message);
    } catch (err) {
      setSecurityErr(err instanceof Error ? err.message : 'Unable to submit team application.');
    } finally {
      setTeamSubmitting(false);
    }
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

  async function handleToggleNotificationPref(
    key: keyof UserNotificationPreferences,
    val: boolean,
  ) {
    const res = await apiRequest<{ user: PrivateAccountDetails }>('/api/notifications/preferences', {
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
    setSettingsOpen(false);
    onUserUpdated(null);
  }

  async function handleLogoutAll() {
    await apiRequest('/api/auth/logout-all', { method: 'POST' });
    setSettingsOpen(false);
    onUserUpdated(null);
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
  const activeTeamMeta = TEAM_CATALOG[selectedTeamId];
  const activeViewedStatus = viewingStatusIdx !== null ? profileStatuses[viewingStatusIdx] || null : null;
  const gridVideos = feedTab === 'videos' ? videos : savedVideos;

  return (
    <div className="mx-auto max-w-4xl px-3 pt-3 pb-24 sm:px-6 lg:px-8 lg:py-8">
      {profile && (
        <>
          {/* CLEAN TIKTOK-STYLE PROFILE HEADER */}
          <div className="overflow-hidden rounded-2xl border border-[var(--hp-border)] bg-[var(--hp-surface)]">
            {/* Compact Top Utility Row with Top-Right Gear Settings Button */}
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
                  <span className="hidden sm:inline-block rounded bg-[var(--hp-bg)] px-2 py-0.5 text-[11px] font-medium text-[var(--hp-muted)]">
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
                        // fallback to clipboard copy below
                      }
                    }
                    const copied = await copyTextToClipboard(shareUrl);
                    setProfileActionMsg(copied ? `Copied profile link: ${shareUrl}` : shareUrl);
                    setTimeout(() => setProfileActionMsg(null), 3200);
                  }}
                  aria-label={`Share @${profile.username} profile`}
                  title="Share Profile"
                  className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-[var(--hp-border)] bg-[var(--hp-bg)] text-[var(--hp-text)] hover:bg-[var(--hp-surface-2)]"
                >
                  <Share2 className="h-4 w-4" />
                </button>
                {isOwnProfile ? (
                  <button
                    type="button"
                    onClick={() => openSettingsDrawer('profile')}
                    aria-label="Open Settings"
                    title="Settings"
                    className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-[var(--hp-border)] bg-[var(--hp-bg)] text-[var(--hp-text)] hover:bg-[var(--hp-surface-2)]"
                  >
                    <Settings className="h-5 w-5" />
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => setReportMenuOpen((v) => !v)}
                    aria-label={`Report @${profile.username}`}
                    title="Report account"
                    className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-[var(--hp-border)] bg-[var(--hp-bg)] text-[var(--hp-muted)] hover:text-[var(--hp-text)]"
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

            {/* Responsive Non-Distorted 3:1 Banner Header with Free HopEvolution Aura Effect */}
            {(() => {
              const effectId = profile.hopEvolution?.equippedEffectId;
              const effectClass =
                effectId === 'cos_effect_starlight_drift'
                  ? 'ring-1 ring-[#00CFFF]/40 bg-gradient-to-br from-[#071426] via-[#123B68] to-[#00CFFF]/35'
                  : effectId === 'cos_effect_aurora_shimmer'
                  ? 'bg-gradient-to-br from-[#0D223E] via-[#1677FF]/45 to-[#123B68]'
                  : effectId === 'cos_effect_rising_glow'
                  ? 'bg-gradient-to-br from-[#071426] via-[#123B68] to-[#1677FF]/30'
                  : 'bg-gradient-to-br from-[#071426] via-[#123B68] to-[#0D223E]';
              return (
                <div className={`relative aspect-[3/1] max-h-48 sm:max-h-56 w-full overflow-hidden ${effectClass}`}>
                  {profile.bannerUrl && (
                    <img
                      src={profile.bannerUrl}
                      alt={`${profile.displayName} banner`}
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-cover"
                    />
                  )}
                  {effectId && (
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_top_right,rgba(0,207,255,0.22),transparent_60%)]"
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

            {/* Centered Profile Identity, Level Badge, HopEvolution & Primary CTAs */}
            <div className="px-4 py-6 sm:px-6">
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
                        } ${avatarRingClass}`}
                      >
                        {profile.avatarUrl ? (
                          <img
                            src={profile.avatarUrl}
                            alt={profile.displayName}
                            referrerPolicy="no-referrer"
                            className="h-24 w-24 sm:h-28 sm:w-28 rounded-full border-4 border-[var(--hp-surface)] object-cover bg-[var(--hp-bg)] shadow-lg"
                          />
                        ) : (
                          <div className="flex h-24 w-24 sm:h-28 sm:w-28 items-center justify-center rounded-full border-4 border-[var(--hp-surface)] bg-[var(--hp-surface-2)] text-2xl font-bold text-[var(--hp-text)] shadow-lg">
                            {initials}
                          </div>
                        )}
                        {profileStatuses.length > 0 && (
                          <span className="absolute -top-1 left-0 rounded-full bg-[var(--hp-brand)] px-1.5 py-0.5 text-[9px] font-bold text-white">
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
                      className="absolute -right-1 bottom-0 flex h-8 w-8 items-center justify-center rounded-full border-2 border-[var(--hp-surface)] bg-[var(--hp-brand)] text-white shadow hover:opacity-90"
                    >
                      <Plus className="h-4 w-4" />
                    </button>
                  )}
                </div>

                <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
                  <h1 className="text-xl font-bold tracking-tight">{profile.displayName}</h1>
                  {profile.hopXp && (
                    <button
                      type="button"
                      onClick={() => setFeedTab('hopxp')}
                      title={`${profile.hopXp.xp} HopXP`}
                      className="inline-flex items-center gap-1 rounded-lg border border-[var(--hp-border-strong)] bg-[var(--hp-brand-soft)] px-2 py-0.5 font-mono-nums text-xs font-bold text-[var(--hp-cyan)] hover:bg-[var(--hp-surface-2)]"
                    >
                      <Award className="h-3.5 w-3.5" />
                      <span>Lv. {profile.hopXp.level}</span>
                    </button>
                  )}
                  {profile.hopEvolution && (
                    <button
                      type="button"
                      onClick={() => setFeedTab('evolution')}
                      title={`HopEvolution Stage: ${profile.hopEvolution.stageName}`}
                      className="inline-flex items-center gap-1 rounded-lg border border-[var(--hp-border-strong)] bg-[var(--hp-surface-2)] px-2 py-0.5 text-xs font-semibold text-[var(--hp-text)] hover:border-[var(--hp-cyan)]"
                    >
                      <Sparkles className="h-3 w-3 text-[var(--hp-cyan)]" />
                      <span>{profile.hopEvolution.stageName}</span>
                    </button>
                  )}
                  {typeof profile.hopEvolution?.streakDays === 'number' && profile.hopEvolution.streakDays > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        if (isOwnProfile) setFeedTab('streaks');
                      }}
                      className="inline-flex items-center gap-1 rounded-lg border border-amber-400/40 bg-amber-500/15 px-2 py-0.5 font-mono-nums text-xs font-bold text-amber-300"
                    >
                      <Flame className="h-3.5 w-3.5" />
                      <span>{profile.hopEvolution.streakDays}d</span>
                    </button>
                  )}
                  {profile.accountAgeBadge && (
                    <AccountAgeBadgePill badge={profile.accountAgeBadge} />
                  )}
                </div>

                <p className="mt-0.5 text-xs text-[var(--hp-muted)]">
                  @{profile.username}
                  {profile.triageBadge && ` · ${profile.triageBadge}`}
                  {profile.hopXp && ` · ${profile.hopXp.xp} HopXP`}
                  {profile.hopEvolution?.equippedBadgeId && (() => {
                    const eqBadge = HOP_EVOLUTION_COSMETICS.find((c) => c.id === profile.hopEvolution?.equippedBadgeId);
                    return eqBadge ? ` · ${eqBadge.name}` : '';
                  })()}
                </p>

                {((profile.badges && profile.badges.length > 0) ||
                  (profile.teams && profile.teams.length > 0) ||
                  (profile.hopXp?.featuredAchievements && profile.hopXp.featuredAchievements.length > 0)) && (
                  <div className="mt-2.5 flex flex-wrap justify-center gap-1.5 text-[11px]">
                    {profile.hopXp?.featuredAchievements.map((ach) => (
                      <span
                        key={ach.id}
                        title={`${ach.name} (${ach.rarity})`}
                        className="inline-flex items-center gap-1 rounded-lg border border-[var(--hp-border-strong)] bg-[var(--hp-surface-2)]/70 px-2.5 py-0.5 font-medium text-[var(--hp-text)]"
                      >
                        <Sparkles className="h-3 w-3 text-[var(--hp-cyan)]" />
                        <span>{ach.name}</span>
                      </span>
                    ))}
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

                {/* Core Metrics Only */}
                <div className="mt-4 flex items-center justify-center gap-6 sm:gap-9 tabular-nums">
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

                {/* Primary CTA Row */}
                <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
                  {!isOwnProfile ? (
                    <>
                      <button
                        type="button"
                        onClick={() => void handleFollowToggle()}
                        className={`min-h-[42px] min-w-[126px] rounded-xl px-5 text-sm font-semibold transition-colors ${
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
                          className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-[var(--hp-border-strong)] bg-[var(--hp-surface-2)] px-4 text-sm font-semibold text-[var(--hp-text)] hover:opacity-95"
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
                        onClick={() => openSettingsDrawer('profile')}
                        className="min-h-[42px] rounded-xl border border-[var(--hp-border-strong)] bg-[var(--hp-bg)] px-5 text-xs font-semibold text-[var(--hp-text)] hover:bg-[var(--hp-surface-2)]"
                      >
                        Edit Profile
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setStatusError(null);
                          setStatusModalOpen(true);
                        }}
                        className="min-h-[42px] rounded-xl border border-[var(--hp-border)] bg-[var(--hp-bg)] px-4 text-xs font-semibold text-[var(--hp-text)] hover:bg-[var(--hp-surface-2)]"
                      >
                        Post Status
                      </button>
                      <button
                        type="button"
                        onClick={() => setMomentsModalOpen(true)}
                        className="min-h-[42px] rounded-xl border border-[var(--hp-border-strong)] bg-[var(--hp-brand-soft)] px-4 text-xs font-semibold text-[var(--hp-text)] hover:bg-[var(--hp-surface-2)]"
                      >
                        HopMoments (24h)
                      </button>
                      {onOpenWrapped && (
                        <button
                          type="button"
                          onClick={onOpenWrapped}
                          className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-[#00CFFF]/45 bg-gradient-to-r from-[#1677FF]/25 to-[#00CFFF]/20 px-4 text-xs font-bold text-[#B8E7FF] hover:opacity-95"
                        >
                          <Sparkles className="h-3.5 w-3.5 text-[#00CFFF]" />
                          <span>Yearly Wrapped</span>
                        </button>
                      )}
                      {currentUser && hasStaffConsoleAccess(currentUser.role, currentUser.teams) && (
                        <button
                          type="button"
                          onClick={onOpenAdminConsole}
                          className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-[var(--hp-brand)] px-4 text-xs font-semibold text-white hover:opacity-95"
                        >
                          <Shield className="h-3.5 w-3.5" />
                          <span>Staff Dashboard</span>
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

            {/* Clean Horizontally Scrollable Profile Tabs (No Wrapped Mobile Labels) */}
            <div className="flex items-center overflow-x-auto no-scrollbar border-t border-[var(--hp-border)]">
              <button
                type="button"
                onClick={() => setFeedTab('videos')}
                className={`flex min-h-[46px] shrink-0 whitespace-nowrap items-center justify-center gap-1.5 border-b-2 px-4 text-xs font-semibold transition-colors ${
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
                  className={`flex min-h-[46px] shrink-0 whitespace-nowrap items-center justify-center gap-1.5 border-b-2 px-4 text-xs font-semibold transition-colors ${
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
                  className={`flex min-h-[46px] shrink-0 whitespace-nowrap items-center justify-center gap-1.5 border-b-2 px-4 text-xs font-semibold transition-colors ${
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
                className={`flex min-h-[46px] shrink-0 whitespace-nowrap items-center justify-center gap-1.5 border-b-2 px-4 text-xs font-semibold transition-colors ${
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
                className={`flex min-h-[46px] shrink-0 whitespace-nowrap items-center justify-center gap-1.5 border-b-2 px-4 text-xs font-semibold transition-colors ${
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
                  className={`flex min-h-[46px] shrink-0 whitespace-nowrap items-center justify-center gap-1.5 border-b-2 px-4 text-xs font-semibold transition-colors ${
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
                className={`flex min-h-[46px] shrink-0 whitespace-nowrap items-center justify-center gap-1.5 border-b-2 px-4 text-xs font-semibold transition-colors ${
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
            /* LIGHTWEIGHT POSTER THUMBNAIL GRID (ZERO <video> DECODERS IN GRIDS) */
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
                      {v.visibility !== 'public' && (
                        <>
                          <span>·</span>
                          <span className="truncate">{v.visibility}</span>
                        </>
                      )}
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

      {/* SETTINGS SLIDE-OVER DRAWER (OPENED VIA TOP-RIGHT GEAR ICON OR EDIT PROFILE) */}
      {settingsOpen && isOwnProfile && currentUser && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Account Settings"
          className="fixed inset-0 z-50 flex justify-end bg-black/70 backdrop-blur-xs"
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              stopSelfieCam();
              setSettingsOpen(false);
            }
          }}
        >
          <div className="flex h-full w-full max-w-3xl flex-col border-l border-[var(--hp-border)] bg-[var(--hp-surface)] text-[var(--hp-text)] shadow-2xl">
            {/* Drawer Header */}
            <div className="flex items-center justify-between border-b border-[var(--hp-border)] px-5 py-3.5">
              <div className="flex items-center gap-2.5">
                <Settings className="h-5 w-5 text-[var(--hp-brand)]" />
                <div>
                  <h2 className="text-base font-bold">Settings &amp; Account Tools</h2>
                  <p className="text-[11px] text-[var(--hp-muted)]">
                    @{currentUser.username} · {formatRoleLabel(currentUser.role)} ·{' '}
                    {currentUser.ageCategory === 'adult' ? '18+ Verified' : 'Teen Safety'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  stopSelfieCam();
                  setSettingsOpen(false);
                }}
                aria-label="Close Settings"
                className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-[var(--hp-border)] bg-[var(--hp-bg)] text-[var(--hp-text)] hover:bg-[var(--hp-surface-2)]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Settings Navigation Tabs */}
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar border-b border-[var(--hp-border)] bg-[var(--hp-bg)] px-4 py-2.5">
              {(
                [
                  { id: 'profile', label: 'Profile & Theme', icon: Palette },
                  { id: 'activity', label: 'Analytics & Activity', icon: BarChart3 },
                  { id: 'security', label: 'Security & 18+', icon: Shield },
                  { id: 'teams', label: 'Teams & Staff', icon: Users },
                  { id: 'account', label: 'Account & App', icon: Sparkles },
                ] as const
              ).map((item) => {
                const Icon = item.icon;
                const active = settingsSection === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setSettingsSection(item.id)}
                    className={`inline-flex min-h-[38px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg px-3.5 text-xs font-semibold transition-colors ${
                      active
                        ? 'bg-[var(--hp-brand)] text-white'
                        : 'border border-[var(--hp-border)] bg-[var(--hp-surface)] text-[var(--hp-muted)] hover:text-[var(--hp-text)]'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </div>

            {/* Drawer Scroll Body */}
            <div className="flex-1 overflow-y-auto p-5 space-y-5">
              {/* 1. PROFILE, ANIMATED ASSETS & THEME */}
              {settingsSection === 'profile' && (
                <form onSubmit={handleSaveAppearance} className="space-y-5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-bold">Profile, Animated Assets &amp; Theme</h3>
                      <p className="text-xs text-[var(--hp-muted)]">
                        Upload static or animated GIF/WebP avatars &amp; banners, or adjust theme and text size.
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {onOpenAppearanceStudio && (
                        <button
                          type="button"
                          onClick={() => {
                            setSettingsOpen(false);
                            onOpenAppearanceStudio();
                          }}
                          className="min-h-[36px] rounded-lg border border-[var(--hp-brand)]/40 bg-[var(--hp-brand-soft)] px-3 text-xs font-semibold text-[var(--hp-text)]"
                        >
                          Appearance Studio
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => void handleRestoreDefaults()}
                        className="min-h-[36px] rounded-lg border border-[var(--hp-border)] px-3 text-xs text-[var(--hp-muted)] hover:text-[var(--hp-text)]"
                      >
                        Reset Default
                      </button>
                    </div>
                  </div>

                  {savedMsg && (
                    <div className="rounded-lg border border-[var(--hp-border-strong)] bg-[var(--hp-bg)] px-4 py-2.5 text-sm">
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
                    <div className="space-y-3 rounded-xl border border-[var(--hp-border)] bg-[var(--hp-bg)] p-3.5">
                      <div className="flex items-center justify-between gap-2">
                        <label htmlFor="profile-avatar-url" className="text-xs font-semibold text-[var(--hp-text)]">
                          Profile Photo (1:1 Crop)
                        </label>
                        <div className="flex items-center gap-1.5">
                          <label
                            htmlFor="avatar-file-upload"
                            className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-[var(--hp-border-strong)] bg-[var(--hp-surface)] px-2.5 py-1 text-[11px] font-semibold hover:bg-[var(--hp-surface-2)]"
                          >
                            <Upload className="h-3 w-3" />
                            {uploadingSlot === 'avatar' ? `${uploadProgressPct}%` : 'Choose Photo'}
                          </label>
                          {editAvatarUrl && (
                            <button
                              type="button"
                              onClick={() => void handleRemoveProfileAsset('avatar')}
                              className="inline-flex items-center gap-1 rounded-md border border-[var(--hp-danger-border)] bg-[var(--hp-danger-bg)] px-2 py-1 text-[11px] font-medium text-[var(--hp-danger-text)]"
                            >
                              <Trash2 className="h-3 w-3" />
                              Remove
                            </button>
                          )}
                        </div>
                        <input
                          id="avatar-file-upload"
                          type="file"
                          accept="image/gif,image/webp,image/png,image/jpeg,.gif,.webp,.png,.jpg,.jpeg"
                          onChange={(e) => {
                            const f = e.target.files?.[0] || null;
                            e.target.value = '';
                            openCropForAsset('avatar', f);
                          }}
                          className="sr-only"
                        />
                      </div>
                      <div className="flex items-center gap-3">
                        <div className="h-12 w-12 shrink-0 overflow-hidden rounded-full border border-[var(--hp-border)] bg-[var(--hp-surface)] flex items-center justify-center text-xs font-bold">
                          {editAvatarUrl ? (
                            <img src={editAvatarUrl} alt="Current avatar" className="h-full w-full object-cover" />
                          ) : (
                            initials
                          )}
                        </div>
                        <input
                          id="profile-avatar-url"
                          type="url"
                          value={editAvatarUrl}
                          onChange={(e) => setEditAvatarUrl(e.target.value)}
                          placeholder="https://... or upload & crop GIF/WebP/PNG/JPEG"
                          className="w-full min-h-[40px] rounded-lg border border-[var(--hp-border)] bg-[var(--hp-surface)] px-3 text-xs"
                        />
                      </div>
                    </div>

                    <div className="space-y-3 rounded-xl border border-[var(--hp-border)] bg-[var(--hp-bg)] p-3.5">
                      <div className="flex items-center justify-between gap-2">
                        <label htmlFor="profile-banner-url" className="text-xs font-semibold text-[var(--hp-text)]">
                          Profile Banner (3:1 Crop)
                        </label>
                        <div className="flex items-center gap-1.5">
                          <label
                            htmlFor="banner-file-upload"
                            className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-[var(--hp-border-strong)] bg-[var(--hp-surface)] px-2.5 py-1 text-[11px] font-semibold hover:bg-[var(--hp-surface-2)]"
                          >
                            <Upload className="h-3 w-3" />
                            {uploadingSlot === 'banner' ? `${uploadProgressPct}%` : 'Choose Banner'}
                          </label>
                          {editBannerUrl && (
                            <button
                              type="button"
                              onClick={() => void handleRemoveProfileAsset('banner')}
                              className="inline-flex items-center gap-1 rounded-md border border-[var(--hp-danger-border)] bg-[var(--hp-danger-bg)] px-2 py-1 text-[11px] font-medium text-[var(--hp-danger-text)]"
                            >
                              <Trash2 className="h-3 w-3" />
                              Remove
                            </button>
                          )}
                        </div>
                        <input
                          id="banner-file-upload"
                          type="file"
                          accept="image/gif,image/webp,image/png,image/jpeg,.gif,.webp,.png,.jpg,.jpeg"
                          onChange={(e) => {
                            const f = e.target.files?.[0] || null;
                            e.target.value = '';
                            openCropForAsset('banner', f);
                          }}
                          className="sr-only"
                        />
                      </div>
                      <div className="space-y-2">
                        {editBannerUrl && (
                          <div className="aspect-[3/1] max-h-16 w-full overflow-hidden rounded-lg border border-[var(--hp-border)] bg-[var(--hp-surface)]">
                            <img src={editBannerUrl} alt="Current banner" className="h-full w-full object-cover" />
                          </div>
                        )}
                        <input
                          id="profile-banner-url"
                          type="url"
                          value={editBannerUrl}
                          onChange={(e) => setEditBannerUrl(e.target.value)}
                          placeholder="https://... or upload & crop banner"
                          className="w-full min-h-[40px] rounded-lg border border-[var(--hp-border)] bg-[var(--hp-surface)] px-3 text-xs"
                        />
                      </div>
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
                    <div className="mt-2 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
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

              {/* 2. CREATOR ANALYTICS & RECENT ACTIVITY */}
              {settingsSection === 'activity' && (
                <div className="space-y-6">
                  <div className="space-y-3 rounded-xl border border-[var(--hp-border)] bg-[var(--hp-bg)] p-4">
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <h3 className="text-sm font-bold">Creator Analytics</h3>
                        <p className="text-xs text-[var(--hp-muted)]">
                          Views, engagement rate, discovery source breakdown, and 7-day reach.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => void loadAnalytics()}
                        className="min-h-[34px] rounded-lg border border-[var(--hp-border)] bg-[var(--hp-surface)] px-3 text-xs font-medium hover:bg-[var(--hp-surface-2)]"
                      >
                        Refresh
                      </button>
                    </div>
                    {loadingAnalytics ? (
                      <div className="py-6 text-center text-xs text-[var(--hp-muted)]">Loading creator analytics...</div>
                    ) : creatorAnalytics ? (
                      <>
                        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                          <div className="rounded-lg border border-[var(--hp-border)] bg-[var(--hp-surface)] p-3">
                            <div className="text-[11px] text-[var(--hp-muted)]">Views</div>
                            <div className="mt-1 font-mono-nums text-base font-bold">{creatorAnalytics.totalViews}</div>
                          </div>
                          <div className="rounded-lg border border-[var(--hp-border)] bg-[var(--hp-surface)] p-3">
                            <div className="text-[11px] text-[var(--hp-muted)]">Likes</div>
                            <div className="mt-1 font-mono-nums text-base font-bold">{creatorAnalytics.totalLikes}</div>
                          </div>
                          <div className="rounded-lg border border-[var(--hp-border)] bg-[var(--hp-surface)] p-3">
                            <div className="text-[11px] text-[var(--hp-muted)]">Comments</div>
                            <div className="mt-1 font-mono-nums text-base font-bold">{creatorAnalytics.totalComments}</div>
                          </div>
                          <div className="rounded-lg border border-[var(--hp-border)] bg-[var(--hp-surface)] p-3">
                            <div className="text-[11px] text-[var(--hp-muted)]">Saves</div>
                            <div className="mt-1 font-mono-nums text-base font-bold">{creatorAnalytics.totalSaves}</div>
                          </div>
                          <div className="rounded-lg border border-[var(--hp-border)] bg-[var(--hp-surface)] p-3">
                            <div className="text-[11px] text-[var(--hp-muted)]">Shares</div>
                            <div className="mt-1 font-mono-nums text-base font-bold">{creatorAnalytics.totalShares}</div>
                          </div>
                          <div className="rounded-lg border border-[var(--hp-border)] bg-[var(--hp-surface)] p-3">
                            <div className="text-[11px] text-[var(--hp-muted)]">Engagement</div>
                            <div className="mt-1 font-mono-nums text-base font-bold">{creatorAnalytics.engagementRatePct}%</div>
                          </div>
                        </div>

                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                          <div className="rounded-lg border border-[var(--hp-border)] bg-[var(--hp-surface)] p-3.5 text-xs space-y-1.5">
                            <div className="font-semibold">Discovery Source Breakdown</div>
                            <div className="flex justify-between">
                              <span className="text-[var(--hp-muted)]">For You Recommendations</span>
                              <span className="font-mono-nums font-semibold">{creatorAnalytics.recommendationSharePct}%</span>
                            </div>
                            <div className="flex justify-between">
                              <span className="text-[var(--hp-muted)]">Search &amp; Topics</span>
                              <span className="font-mono-nums font-semibold">{creatorAnalytics.searchSharePct}%</span>
                            </div>
                            <div className="flex justify-between">
                              <span className="text-[var(--hp-muted)]">Followers</span>
                              <span className="font-mono-nums font-semibold">{creatorAnalytics.followersSharePct}%</span>
                            </div>
                          </div>
                          <div className="rounded-lg border border-[var(--hp-border)] bg-[var(--hp-surface)] p-3.5 text-xs space-y-1">
                            <div className="font-semibold">7-Day Reach Summary</div>
                            {creatorAnalytics.reachByDay.map((d) => (
                              <div key={d.date} className="flex justify-between font-mono-nums">
                                <span className="text-[var(--hp-muted)]">{d.date}</span>
                                <span>{d.views} views · {d.engagement} eng</span>
                              </div>
                            ))}
                          </div>
                        </div>

                        <p className="rounded-lg border border-[var(--hp-border)] bg-[var(--hp-surface)] px-3 py-2 text-xs text-[var(--hp-muted)]">
                          {creatorAnalytics.antiManipulationNotice}
                        </p>
                      </>
                    ) : (
                      <p className="text-xs text-[var(--hp-muted)]">No analytics available yet.</p>
                    )}
                  </div>

                  <div className="space-y-3 rounded-xl border border-[var(--hp-border)] bg-[var(--hp-bg)] p-4">
                    <div className="flex items-center justify-between">
                      <h3 className="flex items-center gap-2 text-sm font-bold">
                        <Clock className="h-4 w-4 text-[var(--hp-muted)]" />
                        Recent Account Activity
                      </h3>
                      <button
                        type="button"
                        onClick={() => void loadActivity()}
                        className="text-xs font-medium text-[var(--hp-muted)] hover:text-[var(--hp-text)]"
                      >
                        Refresh
                      </button>
                    </div>
                    {loadingActivity ? (
                      <div className="py-6 text-center text-xs text-[var(--hp-muted)]">Loading your recent activity...</div>
                    ) : activities.length === 0 ? (
                      <div className="rounded-lg border border-[var(--hp-border)] bg-[var(--hp-surface)] p-5 text-center text-xs text-[var(--hp-muted)]">
                        No recent activity recorded yet. Comments, likes, uploads, statuses, and reports appear here.
                      </div>
                    ) : (
                      <div className="space-y-2">
                        {activities.map((item) => (
                          <div
                            key={item.id}
                            className="flex items-start justify-between gap-3 rounded-lg border border-[var(--hp-border)] bg-[var(--hp-surface)] px-3 py-2.5 text-xs"
                          >
                            <div className="min-w-0">
                              <div className="font-semibold text-[var(--hp-text)]">{item.title}</div>
                              <div className="mt-0.5 text-[var(--hp-muted)]">{item.detail}</div>
                            </div>
                            <span className="shrink-0 font-mono-nums text-[11px] text-[var(--hp-muted)]">
                              {new Date(item.createdAt).toLocaleString()}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* 3. SECURITY, 18+ HUMAN VERIFICATION & PRIVACY */}
              {settingsSection === 'security' && (
                <div className="space-y-5">
                  {securityMsg && (
                    <div className="rounded-lg border border-[var(--hp-border-strong)] bg-[var(--hp-bg)] p-3 text-sm">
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

                  {/* HUMAN-ONLY 18+ AGE VERIFICATION */}
                  <div className="rounded-xl border border-[var(--hp-border-strong)] bg-[var(--hp-bg)] p-4 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-2 text-sm font-bold">
                          <Shield className="h-4 w-4 text-[var(--hp-brand)]" />
                          18+ Adult Verification (Human-Only Review)
                        </div>
                        <p className="mt-0.5 text-xs text-[var(--hp-muted)]">
                          Current tier:{' '}
                          <strong className="text-[var(--hp-text)]">
                            {currentUser.ageCategory === 'adult' ? 'Verified 18+ Adult' : 'Standard / Teen Safety Tier'}
                          </strong>
                        </p>
                      </div>
                      {ageSub && (
                        <span className="rounded-md border border-[var(--hp-border)] bg-[var(--hp-surface)] px-2.5 py-1 text-xs font-semibold uppercase">
                          {ageSub.status}
                        </span>
                      )}
                    </div>

                    <div className="rounded-md border border-[var(--hp-border)] bg-[var(--hp-surface)] px-3 py-2.5 text-xs text-[var(--hp-muted)] leading-relaxed">
                      <strong className="text-[var(--hp-text)]">Zero AI · Zero Data Selling:</strong> Your selfie and ID photo are reviewed strictly by a real human on HopPic Trust &amp; Safety. No AI model touches your face, we never sell or share your identity images, and both files are permanently purged as soon as a decision is recorded.
                    </div>

                    {currentUser.ageCategory === 'adult' ? (
                      <div className="flex items-center gap-2 text-xs text-[var(--hp-text)]">
                        <CheckCircle2 className="h-4 w-4 text-[var(--hp-brand)]" />
                        <span>Your 18+ adult status is verified and your verification images have been purged.</span>
                      </div>
                    ) : ageSub?.status === 'pending' ? (
                      <div className="text-xs text-[var(--hp-muted)]">
                        Your Selfie + ID submission from{' '}
                        <strong className="text-[var(--hp-text)]">{new Date(ageSub.createdAt).toLocaleString()}</strong> is awaiting human Trust &amp; Safety review.
                      </div>
                    ) : (
                      <form onSubmit={handleAgeVerificationSubmit} className="space-y-3">
                        {ageSub?.status === 'declined' && ageSub.reviewNote && (
                          <div className="text-xs text-[var(--hp-warn-text)]">Previous note: {ageSub.reviewNote}</div>
                        )}
                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                          <div className="space-y-2 rounded-lg border border-[var(--hp-border)] bg-[var(--hp-surface)] p-3">
                            <div className="text-xs font-semibold">1. Live or Uploaded Selfie</div>
                            {selfieCamOpen ? (
                              <div className="space-y-2">
                                <video
                                  ref={selfieVideoRef}
                                  muted
                                  playsInline
                                  autoPlay
                                  className="h-36 w-full rounded bg-black object-cover"
                                />
                                <div className="flex gap-2">
                                  <button
                                    type="button"
                                    onClick={captureSelfieSnapshot}
                                    className="flex-1 min-h-[36px] rounded bg-[var(--hp-accent)] px-3 text-xs font-semibold text-[var(--hp-accent-text)]"
                                  >
                                    Capture Selfie
                                  </button>
                                  <button
                                    type="button"
                                    onClick={stopSelfieCam}
                                    className="min-h-[36px] rounded border border-[var(--hp-border)] px-3 text-xs"
                                  >
                                    Cancel
                                  </button>
                                </div>
                              </div>
                            ) : (
                              <div className="flex flex-wrap items-center gap-2">
                                <button
                                  type="button"
                                  onClick={() => void startSelfieCamera()}
                                  className="inline-flex min-h-[36px] items-center gap-1.5 rounded-md border border-[var(--hp-border-strong)] bg-[var(--hp-bg)] px-3 text-xs font-semibold"
                                >
                                  <Camera className="h-3.5 w-3.5" />
                                  Take Selfie
                                </button>
                                <label className="inline-flex min-h-[36px] cursor-pointer items-center gap-1.5 rounded-md border border-[var(--hp-border)] bg-[var(--hp-bg)] px-3 text-xs">
                                  <ImageIcon className="h-3.5 w-3.5" />
                                  Upload Selfie
                                  <input
                                    type="file"
                                    accept="image/jpeg,image/png,image/webp"
                                    className="sr-only"
                                    onChange={async (e) => {
                                      const f = e.target.files?.[0];
                                      if (f) setSelfieDataUrl(await compressImageFileToDataUrl(f));
                                    }}
                                  />
                                </label>
                              </div>
                            )}
                            {selfieDataUrl && (
                              <div className="text-[11px] font-medium text-[var(--hp-brand)]">✓ Selfie attached</div>
                            )}
                          </div>

                          <div className="space-y-2 rounded-lg border border-[var(--hp-border)] bg-[var(--hp-surface)] p-3">
                            <div className="text-xs font-semibold">2. Government Photo ID</div>
                            <label className="inline-flex min-h-[36px] cursor-pointer items-center gap-1.5 rounded-md border border-[var(--hp-border-strong)] bg-[var(--hp-bg)] px-3 text-xs font-semibold">
                              <Upload className="h-3.5 w-3.5" />
                              Choose ID Photo
                              <input
                                type="file"
                                accept="image/jpeg,image/png,image/webp"
                                className="sr-only"
                                onChange={async (e) => {
                                  const f = e.target.files?.[0];
                                  if (f) setIdDocDataUrl(await compressImageFileToDataUrl(f));
                                }}
                              />
                            </label>
                            {idDocDataUrl && (
                              <div className="text-[11px] font-medium text-[var(--hp-brand)]">✓ ID image attached</div>
                            )}
                          </div>
                        </div>

                        <label className="flex items-start gap-2.5 text-xs text-[var(--hp-muted)]">
                          <input
                            type="checkbox"
                            checked={confirmedHumanOnly}
                            onChange={(e) => setConfirmedHumanOnly(e.target.checked)}
                            className="mt-0.5 h-4 w-4 accent-[var(--hp-accent)]"
                          />
                          <span>
                            I confirm this is my real face selfie and photo ID for private human-only Trust &amp; Safety review (no AI, never sold, deleted after decision).
                          </span>
                        </label>

                        <button
                          type="submit"
                          disabled={ageSubmitting}
                          className="min-h-[40px] rounded-lg bg-[var(--hp-accent)] px-4 text-xs font-semibold text-[var(--hp-accent-text)] disabled:opacity-60"
                        >
                          {ageSubmitting ? 'Submitting Securely...' : 'Submit for Human 18+ Review'}
                        </button>
                      </form>
                    )}
                  </div>

                  {/* Two-Factor Auth */}
                  <div className="rounded-xl border border-[var(--hp-border)] bg-[var(--hp-bg)] p-4">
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
                          onClick={() => void handleSetup2fa()}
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

                  {/* Playback & Privacy Toggles */}
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <ToggleSwitch
                      checked={currentUser.dataSaverMode}
                      onChange={(val) => void handleTogglePref('dataSaverMode', val)}
                      label="Data-Saver Mode"
                      description="Reduces background video preloading"
                    />
                    <ToggleSwitch
                      checked={currentUser.reducedMotion}
                      onChange={(val) => void handleTogglePref('reducedMotion', val)}
                      label="Reduced Motion"
                      description="Minimizes transitions and animations"
                    />
                    <ToggleSwitch
                      checked={currentUser.showInboxActivitySummary}
                      onChange={(val) => void handleTogglePref('showInboxActivitySummary', val)}
                      label="Inbox Activity Summary"
                      description="Shows active thread summary in Inbox"
                    />
                    <ToggleSwitch
                      checked={currentUser.readReceiptsEnabled}
                      onChange={(val) => void handleTogglePref('readReceiptsEnabled', val)}
                      label="Message Read Receipts"
                      description="Let contacts see when messages are read"
                    />
                  </div>

                  {/* Notification Preferences (Segment 10) */}
                  {(() => {
                    const np = currentUser.notificationPrefs || createDefaultNotificationPreferences();
                    return (
                      <div className="rounded-lg border border-[var(--hp-border)] bg-[var(--hp-bg)] p-4 space-y-3">
                        <div className="text-sm font-semibold">Engagement &amp; Room Notifications</div>
                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                          <ToggleSwitch
                            checked={np.roomInvites}
                            onChange={(val) => void handleToggleNotificationPref('roomInvites', val)}
                            label="Community Room Invites"
                            description="Notify when invited to join a room"
                          />
                          <ToggleSwitch
                            checked={np.eventReminders}
                            onChange={(val) => void handleToggleNotificationPref('eventReminders', val)}
                            label="Live Event Reminders"
                            description="Notify for scheduled room sessions"
                          />
                          <ToggleSwitch
                            checked={np.collaborationInvites}
                            onChange={(val) => void handleToggleNotificationPref('collaborationInvites', val)}
                            label="Collaboration Invites"
                            description="Notify on co-creator & shared draft invites"
                          />
                          <ToggleSwitch
                            checked={np.challengeUpdates}
                            onChange={(val) => void handleToggleNotificationPref('challengeUpdates', val)}
                            label="Challenge Updates"
                            description="Notify on HopChallenge milestones & results"
                          />
                          <ToggleSwitch
                            checked={np.streakRemindersMuted}
                            onChange={(val) => void handleToggleNotificationPref('streakRemindersMuted', val)}
                            label="Mute Streak Reminders"
                            description="Keep your HopStreak calendar calm without alerts"
                          />
                        </div>
                      </div>
                    );
                  })()}

                  <button
                    type="button"
                    onClick={async () => {
                      const res = await apiRequest<{ user: PrivateAccountDetails }>('/api/profile/clear-recommendations', {
                        method: 'POST',
                      });
                      onUserUpdated(res.user);
                      setSecurityMsg('Recommendation history cleared.');
                    }}
                    className="flex min-h-[46px] w-full items-center justify-between rounded-lg border border-[var(--hp-border)] bg-[var(--hp-bg)] px-4 text-sm hover:bg-[var(--hp-surface-2)]"
                  >
                    <span>Clear Recommendation History</span>
                    <span className="font-mono-nums text-xs text-[var(--hp-muted)]">
                      {currentUser.recommendationHistoryCount}
                    </span>
                  </button>

                  {/* Blocked & Muted */}
                  <div className="rounded-lg border border-[var(--hp-border)] bg-[var(--hp-bg)] p-4 space-y-3">
                    <div className="text-sm font-semibold">
                      Blocked &amp; Muted Accounts ({blockedUsers.length + mutedUsers.length})
                    </div>
                    {blockedUsers.length === 0 && mutedUsers.length === 0 ? (
                      <p className="text-xs text-[var(--hp-muted)]">No blocked or muted accounts.</p>
                    ) : (
                      <div className="space-y-2">
                        {blockedUsers.map((bu) => (
                          <div
                            key={`blk-${bu.id}`}
                            className="flex items-center justify-between gap-2 rounded-md border border-[var(--hp-border)] bg-[var(--hp-surface)] px-3 py-2 text-xs"
                          >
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
                          <div
                            key={`mute-${mu.id}`}
                            className="flex items-center justify-between gap-2 rounded-md border border-[var(--hp-border)] bg-[var(--hp-surface)] px-3 py-2 text-xs"
                          >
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

                  {/* Active Sessions */}
                  <div className="rounded-lg border border-[var(--hp-border)] bg-[var(--hp-bg)] p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="text-sm font-semibold">Active Sessions ({sessions.length})</div>
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => void handleLogout()}
                          className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-[var(--hp-border)] px-3 text-xs text-[var(--hp-muted)] hover:text-[var(--hp-text)]"
                        >
                          <LogOut className="h-3.5 w-3.5" />
                          Sign Out
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleLogoutAll()}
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

                  {/* Export / Deactivate / Delete */}
                  <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--hp-border)] pt-4">
                    <button
                      type="button"
                      onClick={() => void handleExportData()}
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
                </div>
              )}

              {/* 4. TEAMS & STAFF APPLICATIONS */}
              {settingsSection === 'teams' && (
                <div className="space-y-5">
                  {securityMsg && (
                    <div className="rounded-lg border border-[var(--hp-border-strong)] bg-[var(--hp-bg)] p-3 text-sm">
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

                  {(onOpenStaffApply || hasStaffConsoleAccess(currentUser.role, currentUser.teams)) && (
                    <div className="flex flex-wrap gap-2.5 rounded-xl border border-[var(--hp-border)] bg-[var(--hp-bg)] p-4">
                      {onOpenStaffApply && (
                        <button
                          type="button"
                          onClick={() => {
                            setSettingsOpen(false);
                            onOpenStaffApply();
                          }}
                          className="min-h-[42px] rounded-lg border border-[var(--hp-border-strong)] bg-[var(--hp-surface)] px-4 text-xs font-semibold text-[var(--hp-text)] hover:bg-[var(--hp-surface-2)]"
                        >
                          Open 15-Question Staff Application
                        </button>
                      )}
                      {hasStaffConsoleAccess(currentUser.role, currentUser.teams) && (
                        <button
                          type="button"
                          onClick={() => {
                            setSettingsOpen(false);
                            onOpenAdminConsole();
                          }}
                          className="inline-flex min-h-[42px] items-center gap-1.5 rounded-lg bg-[var(--hp-brand)] px-4 text-xs font-semibold text-white"
                        >
                          <Shield className="h-4 w-4" />
                          <span>Open Staff Dashboard</span>
                        </button>
                      )}
                    </div>
                  )}

                  <div className="rounded-xl border border-[var(--hp-border)] bg-[var(--hp-bg)] p-4 space-y-4">
                    <div>
                      <div className="flex items-center gap-2 text-sm font-bold">
                        <Users className="h-4 w-4 text-[var(--hp-brand)]" />
                        Apply for a HopPic Staff Team (10 Questions)
                      </div>
                      <p className="mt-0.5 text-xs text-[var(--hp-muted)]">
                        Each team unlocks real enforced permissions inside the dedicated Staff Dashboard once approved.
                      </p>
                    </div>

                    <div>
                      <label htmlFor="team-select" className="block text-xs font-medium text-[var(--hp-muted)]">
                        Select Team
                      </label>
                      <div className="mt-1">
                        <CustomSelect
                          id="team-select"
                          ariaLabel="Select HopPic Team"
                          value={selectedTeamId}
                          onChange={(val) => {
                            setSelectedTeamId(val as TeamId);
                            setTeamAnswers(Array(10).fill(''));
                          }}
                          options={Object.values(TEAM_CATALOG).map((t) => ({
                            value: t.id,
                            label: t.name,
                          }))}
                        />
                      </div>
                      <div className="mt-2 rounded-md border border-[var(--hp-border)] bg-[var(--hp-surface)] px-3 py-2 text-xs text-[var(--hp-muted)]">
                        <strong className="text-[var(--hp-text)]">Permissions granted:</strong>{' '}
                        {activeTeamMeta.permissionsSummary}
                      </div>
                    </div>

                    <form onSubmit={handleTeamApplySubmit} className="space-y-3">
                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                        {activeTeamMeta.questions.map((question, idx) => (
                          <div key={`${selectedTeamId}-q-${idx}`}>
                            <label
                              htmlFor={`team-q-${idx}`}
                              className="block text-[11px] font-medium text-[var(--hp-muted)] leading-snug"
                            >
                              <span className="font-mono-nums font-bold text-[var(--hp-text)]">{idx + 1}.</span> {question}
                            </label>
                            <textarea
                              id={`team-q-${idx}`}
                              required
                              rows={2}
                              value={teamAnswers[idx] || ''}
                              onChange={(e) => {
                                const next = [...teamAnswers];
                                next[idx] = e.target.value;
                                setTeamAnswers(next);
                              }}
                              placeholder="Your answer..."
                              className="mt-1 w-full rounded-lg border border-[var(--hp-border)] bg-[var(--hp-surface)] p-2.5 text-xs"
                            />
                          </div>
                        ))}
                      </div>
                      <button
                        type="submit"
                        disabled={teamSubmitting}
                        className="min-h-[42px] rounded-lg bg-[var(--hp-accent)] px-5 text-xs font-semibold text-[var(--hp-accent-text)] disabled:opacity-60"
                      >
                        {teamSubmitting
                          ? 'Submitting Application...'
                          : `Submit 10-Question Application for ${activeTeamMeta.name}`}
                      </button>
                    </form>

                    {myTeamApps.length > 0 && (
                      <div className="border-t border-[var(--hp-border)] pt-3 space-y-2">
                        <div className="text-xs font-semibold">Your Team Applications</div>
                        {myTeamApps.map((app) => (
                          <div
                            key={app.id}
                            className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-[var(--hp-border)] bg-[var(--hp-surface)] px-3 py-2 text-xs"
                          >
                            <div>
                              <strong>{TEAM_CATALOG[app.teamId]?.name || app.teamId}</strong> ·{' '}
                              <span className="text-[var(--hp-muted)]">
                                {new Date(app.createdAt).toLocaleDateString()}
                              </span>
                              {app.reviewNote && (
                                <div className="text-[11px] text-[var(--hp-muted)]">{app.reviewNote}</div>
                              )}
                            </div>
                            <span className="rounded border border-[var(--hp-border)] px-2 py-0.5 text-[11px] font-semibold uppercase">
                              {app.status}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* 5. PLATFORM TOOLS, POLICIES, APPS & SIGN OUT */}
              {settingsSection === 'account' && (
                <div className="space-y-4">
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    <button
                      type="button"
                      onClick={onToggleTheme}
                      className="flex min-h-[48px] items-center justify-between rounded-xl border border-[var(--hp-border)] bg-[var(--hp-bg)] px-4 text-xs font-semibold hover:bg-[var(--hp-surface-2)]"
                    >
                      <span className="flex items-center gap-2">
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
                      </span>
                      <ChevronRight className="h-4 w-4 text-[var(--hp-muted)]" />
                    </button>

                    {onOpenAccountStanding && (
                      <button
                        type="button"
                        onClick={() => {
                          setSettingsOpen(false);
                          onOpenAccountStanding();
                        }}
                        className="flex min-h-[48px] items-center justify-between rounded-xl border border-[var(--hp-border)] bg-[var(--hp-bg)] px-4 text-xs font-semibold hover:bg-[var(--hp-surface-2)]"
                      >
                        <span className="flex items-center gap-2">
                          <Activity className="h-4 w-4 text-[var(--hp-brand)]" />
                          <span>Account Standing</span>
                        </span>
                        <ChevronRight className="h-4 w-4 text-[var(--hp-muted)]" />
                      </button>
                    )}

                    {onOpenPets && (
                      <button
                        type="button"
                        onClick={() => {
                          setSettingsOpen(false);
                          onOpenPets();
                        }}
                        className="flex min-h-[48px] items-center justify-between rounded-xl border border-[var(--hp-brand)]/40 bg-[var(--hp-brand-soft)] px-4 text-xs font-semibold hover:opacity-90"
                      >
                        <span className="flex items-center gap-2">
                          <PawPrint className="h-4 w-4 text-[var(--hp-brand)]" />
                          <span>HopPets Sanctuary</span>
                        </span>
                        <ChevronRight className="h-4 w-4 text-[var(--hp-muted)]" />
                      </button>
                    )}

                    {onOpenReportCentre && (
                      <button
                        type="button"
                        onClick={() => {
                          setSettingsOpen(false);
                          onOpenReportCentre();
                        }}
                        className="flex min-h-[48px] items-center justify-between rounded-xl border border-[var(--hp-border)] bg-[var(--hp-bg)] px-4 text-xs font-semibold hover:bg-[var(--hp-surface-2)]"
                      >
                        <span className="flex items-center gap-2">
                          <ShieldAlert className="h-4 w-4 text-rose-400" />
                          <span>Report &amp; Safety Centre</span>
                        </span>
                        <ChevronRight className="h-4 w-4 text-[var(--hp-muted)]" />
                      </button>
                    )}

                    {onOpenPromote && (
                      <button
                        type="button"
                        onClick={() => {
                          setSettingsOpen(false);
                          onOpenPromote();
                        }}
                        className="flex min-h-[48px] items-center justify-between rounded-xl border border-[var(--hp-border)] bg-[var(--hp-bg)] px-4 text-xs font-semibold hover:bg-[var(--hp-surface-2)]"
                      >
                        <span className="flex items-center gap-2">
                          <Megaphone className="h-4 w-4 text-[var(--hp-brand)]" />
                          <span>HopPic Promote</span>
                        </span>
                        <ChevronRight className="h-4 w-4 text-[var(--hp-muted)]" />
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => {
                        setSettingsOpen(false);
                        onOpenAndroidApp();
                      }}
                      className="flex min-h-[48px] items-center justify-between rounded-xl border border-[var(--hp-border)] bg-[var(--hp-bg)] px-4 text-xs font-semibold hover:bg-[var(--hp-surface-2)]"
                    >
                      <span className="flex items-center gap-2">
                        <Smartphone className="h-4 w-4" />
                        <span>Get Android &amp; iOS App</span>
                      </span>
                      <ChevronRight className="h-4 w-4 text-[var(--hp-muted)]" />
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setSettingsOpen(false);
                        onOpenSafetyCentre();
                      }}
                      className="flex min-h-[48px] items-center justify-between rounded-xl border border-[var(--hp-border)] bg-[var(--hp-bg)] px-4 text-xs font-semibold hover:bg-[var(--hp-surface-2)]"
                    >
                      <span className="flex items-center gap-2">
                        <ShieldAlert className="h-4 w-4" />
                        <span>Safety &amp; Report Centre</span>
                      </span>
                      <ChevronRight className="h-4 w-4 text-[var(--hp-muted)]" />
                    </button>

                    {onOpenSupportCentre && (
                      <button
                        type="button"
                        onClick={() => {
                          setSettingsOpen(false);
                          onOpenSupportCentre();
                        }}
                        className="flex min-h-[48px] items-center justify-between rounded-xl border border-[var(--hp-border)] bg-[var(--hp-bg)] px-4 text-xs font-semibold hover:bg-[var(--hp-surface-2)]"
                      >
                        <span className="flex items-center gap-2">
                          <HelpCircle className="h-4 w-4" />
                          <span>Support Centre</span>
                        </span>
                        <ChevronRight className="h-4 w-4 text-[var(--hp-muted)]" />
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => {
                        setSettingsOpen(false);
                        onOpenGuidelines();
                      }}
                      className="flex min-h-[48px] items-center justify-between rounded-xl border border-[var(--hp-border)] bg-[var(--hp-bg)] px-4 text-xs font-semibold hover:bg-[var(--hp-surface-2)]"
                    >
                      <span className="flex items-center gap-2">
                        <BookOpen className="h-4 w-4" />
                        <span>Community Guidelines</span>
                      </span>
                      <ChevronRight className="h-4 w-4 text-[var(--hp-muted)]" />
                    </button>

                    {onOpenLegal && (
                      <button
                        type="button"
                        onClick={() => {
                          setSettingsOpen(false);
                          onOpenLegal();
                        }}
                        className="flex min-h-[48px] items-center justify-between rounded-xl border border-[var(--hp-border)] bg-[var(--hp-bg)] px-4 text-xs font-semibold hover:bg-[var(--hp-surface-2)]"
                      >
                        <span className="flex items-center gap-2">
                          <Scale className="h-4 w-4" />
                          <span>Legal &amp; Policies</span>
                        </span>
                        <ChevronRight className="h-4 w-4 text-[var(--hp-muted)]" />
                      </button>
                    )}
                  </div>

                  <div className="border-t border-[var(--hp-border)] pt-4 flex flex-wrap items-center justify-between gap-3">
                    <button
                      type="button"
                      onClick={() => void handleLogout()}
                      className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-[var(--hp-border-strong)] bg-[var(--hp-bg)] px-5 text-xs font-semibold text-[var(--hp-text)] hover:bg-[var(--hp-surface-2)]"
                    >
                      <LogOut className="h-4 w-4" />
                      <span>Sign Out</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleLogoutAll()}
                      style={{ borderColor: 'var(--hp-danger-border)', color: 'var(--hp-danger-text)' }}
                      className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border px-5 text-xs font-semibold"
                    >
                      <span>Log Out All Devices</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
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
            className="w-full max-w-md space-y-4 rounded-xl border border-[var(--hp-border-strong)] bg-[var(--hp-surface)] p-5"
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
              className="w-full rounded-lg border border-[var(--hp-border)] bg-[var(--hp-bg)] p-3 text-sm"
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
            <div>
              <label className="inline-flex min-h-[40px] cursor-pointer items-center gap-2 rounded-lg border border-[var(--hp-border-strong)] bg-[var(--hp-bg)] px-3 text-xs font-medium">
                <Upload className="h-3.5 w-3.5" />
                {statusFile ? statusFile.name : 'Optional Photo, GIF, or Short MP4/WebM'}
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/gif,image/webp,video/mp4,video/webm"
                  onChange={(e) => setStatusFile(e.target.files?.[0] || null)}
                  className="sr-only"
                />
              </label>
            </div>
            <button
              type="submit"
              disabled={statusUploading}
              className="w-full min-h-[44px] rounded-lg bg-[var(--hp-accent)] text-sm font-semibold text-[var(--hp-accent-text)] disabled:opacity-60"
            >
              {statusUploading ? 'Publishing Status...' : 'Publish 24h Status'}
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

            {profileStatuses.length > 1 && (
              <div className="flex items-center justify-between bg-black/80 px-4 py-2 text-xs text-white/80">
                <button
                  type="button"
                  onClick={() =>
                    setViewingStatusIdx((idx) =>
                      idx === null ? 0 : (idx - 1 + profileStatuses.length) % profileStatuses.length,
                    )
                  }
                >
                  Prev
                </button>
                <span className="font-mono-nums">
                  {(viewingStatusIdx || 0) + 1} / {profileStatuses.length}
                </span>
                <button
                  type="button"
                  onClick={() =>
                    setViewingStatusIdx((idx) => (idx === null ? 0 : (idx + 1) % profileStatuses.length))
                  }
                >
                  Next
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      <ImageCropModal
        isOpen={cropModalOpen}
        slot={cropSlot}
        file={cropFile}
        uploading={uploadingSlot !== null}
        uploadProgressPct={uploadProgressPct}
        error={cropError}
        onClose={() => {
          if (uploadingSlot !== null) return;
          setCropModalOpen(false);
          setCropFile(null);
          setCropError(null);
        }}
        onConfirm={(croppedOrOriginal) => void handleConfirmCroppedAsset(croppedOrOriginal)}
      />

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
