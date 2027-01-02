/**
 * @file src/components/SettingsView.tsx
 * @description Dedicated full-page HopPic Settings centre organized into clean categorized sections
 * so the user profile stays fast, uncluttered, and easy to browse.
 */

import React, { useEffect, useRef, useState } from 'react';
import {
  Activity,
  ArrowLeft,
  BarChart3,
  Bell,
  BookOpen,
  Camera,
  CheckCircle2,
  ChevronRight,
  Clock,
  Code2,
  Coins,
  Download,
  GraduationCap,
  HelpCircle,
  Image as ImageIcon,
  KeyRound,
  Lock,
  LogOut,
  Megaphone,
  Moon,
  Palette,
  PawPrint,
  Scale,
  Settings,
  Shield,
  ShieldAlert,
  ShoppingBag,
  Smartphone,
  Sparkles,
  Sun,
  Terminal,
  Trash2,
  Trees,
  Type as TypeIcon,
  Upload,
  User,
  Users,
  Volume2,
} from 'lucide-react';
import { apiRequest, apiUploadWithProgress } from '../lib/api';
import {
  getNotificationPermission,
  requestHopPicNotificationPermission,
} from '../lib/notifications';
import {
  HOPPIC_RINGTONES,
  getSavedRingtoneId,
  previewRingtone,
  saveRingtoneId,
  stopRingtone,
} from '../lib/ringtones';
import {
  formatRoleLabel,
  HOPPIC_FONTS,
  HOPPIC_TEXT_SIZES,
  HOPPIC_THEMES,
  normalizeTextSizeId,
  normalizeThemeId,
} from '../lib/themes';
import {
  CALL_THEMES,
  type CallThemeId,
  getUserCallCustomBgUrl,
  getUserCallThemeId,
  saveUserCallCustomBgUrl,
  saveUserCallThemeId,
} from '../shared/callThemes';
import { createDefaultNotificationPreferences } from '../shared/engagement';
import { canTeamManageEngineering, hasStaffConsoleAccess, TEAM_CATALOG } from '../shared/security';
import type {
  AgeVerificationSubmission,
  CreatorAnalyticsSummary,
  FontChoice,
  PrivateAccountDetails,
  PublicUserSummary,
  SessionRecord,
  TeamApplicationRecord,
  TeamId,
  TextSizeId,
  ThemeId,
  UserActivityItem,
  UserNotificationPreferences,
} from '../shared/types';
import { formatHopCoins } from '../shared/storeCatalog';
import { AvatarWithDecor } from './AvatarWithDecor';
import { AccountAgeBadgePill } from './AccountAgeBadgePill';
import { ImageCropModal } from './ImageCropModal';
import { CustomSelect } from './ui/CustomSelect';
import { ToggleSwitch } from './ui/ToggleSwitch';
import { ModerationHqView } from './ModerationHqView';
import { ReferralInviteCard } from './ReferralInviteCard';
import { SupportAiPanel } from './SupportAiPanel';
import { AppThemesPanel } from './AppThemesPanel';

export type SettingsCategoryId =
  | 'profile'
  | 'appearance'
  | 'playback'
  | 'privacy'
  | 'security'
  | 'activity'
  | 'staff'
  | 'teams'
  | 'support-ai'
  | 'account';

interface SettingsViewProps {
  currentUser: PrivateAccountDetails | null;
  activeTheme: ThemeId;
  activeTextSize: TextSizeId;
  previewAppThemeId?: string | null;
  onPreviewAppTheme?: (themeId: string | null) => void;
  initialCategory?: SettingsCategoryId | null;
  onBackToProfile: () => void;
  onRequireAuth: () => void;
  onUserUpdated: (user: PrivateAccountDetails | null) => void;
  onToggleTheme: () => void;
  onTextSizeChange: (size: TextSizeId) => void;
  onOpenAppearanceStudio: () => void;
  onOpenStore?: () => void;
  onOpenAdminConsole: () => void;
  onOpenStaffApply: () => void;
  onOpenAccountStanding: () => void;
  onOpenPets: () => void;
  onOpenReportCentre: () => void;
  onOpenPromote: () => void;
  onOpenSupportCentre: () => void;
  onOpenGuidelines: () => void;
  onOpenLegal: () => void;
  onOpenAndroidApp: () => void;
  onOpenDevPortal?: () => void;
  onOpenDevStation?: () => void;
}

const SETTINGS_GROUPS: Array<{
  heading: string;
  items: Array<{
    id: SettingsCategoryId;
    label: string;
    description: string;
    icon: typeof User;
  }>;
}> = [
  {
    heading: 'Account & Personalization',
    items: [
      { id: 'profile', label: 'Edit Profile', description: 'Photo, banner, display name & bio', icon: User },
      { id: 'appearance', label: 'Appearance & Themes', description: 'Themes, fonts, text size & motion', icon: Palette },
      { id: 'playback', label: 'Playback & Sound', description: 'Audio defaults & data-saver mode', icon: Volume2 },
    ],
  },
  {
    heading: 'Safety, Privacy & Security',
    items: [
      { id: 'privacy', label: 'Privacy, 18+ & Notifications', description: 'Age check, alerts & blocked accounts', icon: Bell },
      { id: 'security', label: 'Security, 2FA & Data', description: 'Authenticator, active sessions & export', icon: Lock },
    ],
  },
  {
    heading: 'Creator, Teams & Platform',
    items: [
      { id: 'activity', label: 'Analytics & Activity Log', description: 'Views, likes & account history', icon: BarChart3 },
      { id: 'staff', label: 'Staff Dashboard', description: 'Moderation HQ, training, handbook & team ops', icon: Shield },
      { id: 'teams', label: 'Staff Applications & Teams', description: 'Apply for roles & track team apps', icon: Users },
      { id: 'support-ai', label: 'Support AI', description: 'Instant answers for features, coins & safety', icon: Sparkles },
      { id: 'account', label: 'Help, Legal & Sign Out', description: 'Invite friends, safety centre & policies', icon: HelpCircle },
    ],
  },
];

const CATEGORIES = SETTINGS_GROUPS.flatMap((g) => g.items);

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

export const SettingsView: React.FC<SettingsViewProps> = ({
  currentUser,
  activeTheme,
  activeTextSize,
  previewAppThemeId = null,
  onPreviewAppTheme,
  initialCategory = null,
  onBackToProfile,
  onRequireAuth,
  onUserUpdated,
  onToggleTheme,
  onTextSizeChange,
  onOpenAppearanceStudio,
  onOpenStore,
  onOpenAdminConsole,
  onOpenStaffApply,
  onOpenAccountStanding,
  onOpenPets,
  onOpenReportCentre,
  onOpenPromote,
  onOpenSupportCentre,
  onOpenGuidelines,
  onOpenLegal,
  onOpenAndroidApp,
  onOpenDevPortal,
  onOpenDevStation,
}) => {
  const [category, setCategory] = useState<SettingsCategoryId | null>(initialCategory);
  const [notifPermission, setNotifPermission] = useState(() => getNotificationPermission());
  const [selectedRingtone, setSelectedRingtone] = useState<string>(() => getSavedRingtoneId());
  const [selectedCallTheme, setSelectedCallTheme] = useState<CallThemeId>(() => getUserCallThemeId(currentUser?.id));
  const [callBgUrl, setCallBgUrl] = useState<string>(() => getUserCallCustomBgUrl(currentUser?.id));
  const [previewingRingtone, setPreviewingRingtone] = useState<string | null>(null);

  // Profile form state
  const [editDisplayName, setEditDisplayName] = useState(currentUser?.displayName || '');
  const [editBio, setEditBio] = useState(currentUser?.bio || '');
  const [editBannerText, setEditBannerText] = useState(currentUser?.bannerText || '');
  const [editAvatarUrl, setEditAvatarUrl] = useState(currentUser?.avatarUrl || '');
  const [editBannerUrl, setEditBannerUrl] = useState(currentUser?.bannerUrl || '');
  const [editTheme, setEditTheme] = useState<ThemeId>(normalizeThemeId(currentUser?.profileTheme || activeTheme));
  const [editFont, setEditFont] = useState<FontChoice>(currentUser?.profileFont === 'dm_sans' ? 'dm_sans' : 'system');
  const [editTextSize, setEditTextSize] = useState<TextSizeId>(normalizeTextSizeId(currentUser?.profileTextSize || activeTextSize));
  const [savingProfile, setSavingProfile] = useState(false);

  // Cropper state
  const [uploadingSlot, setUploadingSlot] = useState<'avatar' | 'banner' | null>(null);
  const [uploadProgressPct, setUploadProgressPct] = useState(0);
  const [cropSlot, setCropSlot] = useState<'avatar' | 'banner'>('avatar');
  const [cropFile, setCropFile] = useState<File | null>(null);
  const [cropModalOpen, setCropModalOpen] = useState(false);
  const [cropError, setCropError] = useState<string | null>(null);

  // Feedback banners
  const [savedMsg, setSavedMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Analytics & Activity
  const [creatorAnalytics, setCreatorAnalytics] = useState<CreatorAnalyticsSummary | null>(null);
  const [loadingAnalytics, setLoadingAnalytics] = useState(false);
  const [activities, setActivities] = useState<UserActivityItem[]>([]);
  const [loadingActivity, setLoadingActivity] = useState(false);

  // Security & Privacy
  const [sessions, setSessions] = useState<SessionRecord[]>([]);
  const [blockedUsers, setBlockedUsers] = useState<PublicUserSummary[]>([]);
  const [mutedUsers, setMutedUsers] = useState<PublicUserSummary[]>([]);
  const [totpSecret, setTotpSecret] = useState<string | null>(null);
  const [totpCodeInput, setTotpCodeInput] = useState('');

  // 18+ Verification
  const [ageSub, setAgeSub] = useState<AgeVerificationSubmission | null>(null);
  const [selfieDataUrl, setSelfieDataUrl] = useState('');
  const [idDocDataUrl, setIdDocDataUrl] = useState('');
  const [confirmedHumanOnly, setConfirmedHumanOnly] = useState(false);
  const [ageSubmitting, setAgeSubmitting] = useState(false);
  const [selfieCamOpen, setSelfieCamOpen] = useState(false);
  const selfieVideoRef = useRef<HTMLVideoElement | null>(null);
  const selfieStreamRef = useRef<MediaStream | null>(null);

  // Teams
  const [selectedTeamId, setSelectedTeamId] = useState<TeamId>('moderation');
  const [teamAnswers, setTeamAnswers] = useState<string[]>(Array(10).fill(''));
  const [myTeamApps, setMyTeamApps] = useState<TeamApplicationRecord[]>([]);
  const [teamSubmitting, setTeamSubmitting] = useState(false);

  useEffect(() => {
    if (!currentUser) return;
    setEditDisplayName(currentUser.displayName || '');
    setEditBio(currentUser.bio || '');
    setEditBannerText(currentUser.bannerText || '');
    setEditAvatarUrl(currentUser.avatarUrl || '');
    setEditBannerUrl(currentUser.bannerUrl || '');
    setEditTheme(normalizeThemeId(currentUser.profileTheme));
    setEditFont(currentUser.profileFont === 'dm_sans' ? 'dm_sans' : 'system');
    setEditTextSize(normalizeTextSizeId(currentUser.profileTextSize));
  }, [currentUser?.id]);

  const stopSelfieCam = () => {
    if (selfieStreamRef.current) {
      selfieStreamRef.current.getTracks().forEach((t) => t.stop());
      selfieStreamRef.current = null;
    }
    setSelfieCamOpen(false);
  };

  useEffect(() => () => stopSelfieCam(), []);

  async function loadSafetyLists() {
    try {
      const r = await apiRequest<{ blocked: PublicUserSummary[]; muted: PublicUserSummary[] }>('/api/profile/safety-lists');
      setBlockedUsers(r.blocked);
      setMutedUsers(r.muted);
    } catch {
      // ignore
    }
  }

  async function loadVerification() {
    try {
      const res = await apiRequest<{ submission: AgeVerificationSubmission | null }>('/api/age-verification/mine');
      setAgeSub(res.submission);
    } catch {
      // ignore
    }
  }

  async function loadTeamApps() {
    try {
      const res = await apiRequest<{ applications: TeamApplicationRecord[] }>('/api/teams/applications/mine');
      setMyTeamApps(Array.isArray(res.applications) ? res.applications : []);
    } catch {
      // ignore
    }
  }

  async function loadActivity() {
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

  useEffect(() => {
    setSavedMsg(null);
    setErrorMsg(null);
    if (!currentUser) return;
    if (category !== 'privacy') stopSelfieCam();

    if (category === 'privacy') {
      void loadSafetyLists();
      void loadVerification();
    } else if (category === 'security') {
      apiRequest<{ sessions: SessionRecord[] }>('/api/auth/sessions')
        .then((r) => setSessions(r.sessions))
        .catch(() => {});
    } else if (category === 'activity') {
      void loadAnalytics();
      void loadActivity();
    } else if (category === 'teams') {
      void loadTeamApps();
    }
  }, [category, currentUser?.id]);

  // Guest fallback: still let guests adjust theme/text size cleanly
  if (!currentUser) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-8 pb-24 space-y-5">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onBackToProfile}
            className="flex min-h-[42px] min-w-[42px] items-center justify-center rounded-xl border border-[var(--hp-border)] bg-[var(--hp-surface)] hover:bg-[var(--hp-surface-2)]"
            aria-label="Back to Profile"
          >
            <ArrowLeft className="h-4 w-4" />
          </button>
          <div>
            <h1 className="text-xl font-bold">Settings</h1>
            <p className="text-xs text-[var(--hp-muted)]">Guest appearance preferences</p>
          </div>
        </div>

        <div className="rounded-2xl border border-[var(--hp-border)] bg-[var(--hp-surface)] p-6 space-y-4 text-center">
          <Settings className="mx-auto h-9 w-9 text-[var(--hp-cyan)]" />
          <p className="text-sm text-[var(--hp-muted)]">
            Sign in to customize your profile, security, 2FA, privacy controls, and notifications.
          </p>
          <button
            type="button"
            onClick={onRequireAuth}
            className="min-h-[44px] rounded-xl bg-[var(--hp-accent)] px-6 text-sm font-semibold text-[var(--hp-accent-text)]"
          >
            Sign In / Create Account
          </button>
        </div>

        <div className="rounded-2xl border border-[var(--hp-border)] bg-[var(--hp-surface)] p-5 space-y-4">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-sm font-semibold">
              <Palette className="h-4 w-4 text-[var(--hp-cyan)]" />
              <span>Theme</span>
            </div>
            <button
              type="button"
              onClick={onToggleTheme}
              className="inline-flex min-h-[38px] items-center gap-2 rounded-lg border border-[var(--hp-border-strong)] bg-[var(--hp-bg)] px-3.5 text-xs font-semibold"
            >
              {activeTheme === 'white' ? <Sun className="h-3.5 w-3.5" /> : activeTheme === 'forest' ? <Trees className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
              <span className="capitalize">{activeTheme} · Next</span>
            </button>
          </div>

          <div>
            <div className="flex items-center gap-2 text-sm font-semibold mb-2">
              <TypeIcon className="h-4 w-4 text-[var(--hp-muted)]" />
              <span>Text Size</span>
            </div>
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
              {Object.values(HOPPIC_TEXT_SIZES).map((ts) => (
                <button
                  key={ts.id}
                  type="button"
                  onClick={() => onTextSizeChange(ts.id)}
                  className={`rounded-xl border p-3 text-left transition-colors ${
                    activeTextSize === ts.id
                      ? 'border-[var(--hp-accent)] bg-[var(--hp-surface-2)]'
                      : 'border-[var(--hp-border)] bg-[var(--hp-bg)]'
                  }`}
                >
                  <div className="text-sm font-semibold">{ts.name}</div>
                  <div className="text-[11px] text-[var(--hp-muted)]">{ts.rootPx}px</div>
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    );
  }

  const initials = (currentUser.displayName || currentUser.username).trim().slice(0, 2).toUpperCase();
  const activeTeamMeta = TEAM_CATALOG[selectedTeamId];

  function openCropForAsset(slot: 'avatar' | 'banner', file: File | null) {
    if (!file) return;
    setCropError(null);
    setErrorMsg(null);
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
    setErrorMsg(null);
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
      setSavedMsg(`${cropSlot === 'avatar' ? 'Profile photo' : 'Banner'}${res.animated ? ' (Animated)' : ''} updated.`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to upload asset.';
      setCropError(msg);
      setErrorMsg(msg);
    } finally {
      setUploadingSlot(null);
    }
  }

  async function handleRemoveProfileAsset(slot: 'avatar' | 'banner') {
    setErrorMsg(null);
    setSavedMsg(null);
    try {
      const res = await apiRequest<{ user: PrivateAccountDetails }>('/api/profile/assets', {
        method: 'POST',
        body: JSON.stringify(slot === 'avatar' ? { avatarUrl: '' } : { bannerUrl: '' }),
      });
      if (slot === 'avatar') setEditAvatarUrl('');
      else setEditBannerUrl('');
      onUserUpdated(res.user);
      setSavedMsg(`${slot === 'avatar' ? 'Profile photo' : 'Banner'} removed.`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to remove asset.');
    }
  }

  async function handleSaveProfile(e: React.FormEvent) {
    e.preventDefault();
    setSavingProfile(true);
    setSavedMsg(null);
    setErrorMsg(null);
    try {
      if (
        editAvatarUrl.trim() !== (currentUser?.avatarUrl || '') ||
        editBannerUrl.trim() !== (currentUser?.bannerUrl || '')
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
      setSavedMsg('Changes saved and synced.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to save settings.');
    } finally {
      setSavingProfile(false);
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
    setSavedMsg('Restored default Grey & White appearance.');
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

  async function startSelfieCamera() {
    setErrorMsg(null);
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setErrorMsg('Camera not available in this browser — use Upload Selfie instead.');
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
      setErrorMsg(err instanceof Error ? err.message : 'Unable to open camera.');
    }
  }

  function captureSelfieSnapshot() {
    if (!selfieVideoRef.current) return;
    const vid = selfieVideoRef.current;
    const canvas = document.createElement('canvas');
    canvas.width = vid.videoWidth || 640;
    canvas.height = vid.videoHeight || 480;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.drawImage(vid, 0, 0, canvas.width, canvas.height);
      setSelfieDataUrl(canvas.toDataURL('image/jpeg', 0.85));
    }
    stopSelfieCam();
  }

  async function handleAgeVerificationSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
    setSavedMsg(null);
    if (!selfieDataUrl || !idDocDataUrl) {
      setErrorMsg('Both a selfie and a photo of your ID are required.');
      return;
    }
    if (!confirmedHumanOnly) {
      setErrorMsg('Please confirm the human-only privacy acknowledgement checkbox.');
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
      setSavedMsg(res.message);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not submit verification.');
    } finally {
      setAgeSubmitting(false);
    }
  }

  async function handleTeamApplySubmit(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
    setSavedMsg(null);
    for (let i = 0; i < 10; i += 1) {
      if ((teamAnswers[i] || '').trim().length < 4) {
        setErrorMsg(`Please complete Question ${i + 1} (at least 4 characters).`);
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
            answers: activeTeamMeta.questions.map((q, idx) => ({
              question: q,
              answer: teamAnswers[idx].trim(),
            })),
          }),
        },
      );
      setMyTeamApps((prev) => [res.application, ...prev]);
      setTeamAnswers(Array(10).fill(''));
      setSavedMsg(res.message);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to submit team application.');
    } finally {
      setTeamSubmitting(false);
    }
  }

  async function handleSetup2fa() {
    setErrorMsg(null);
    const res = await apiRequest<{ secret: string }>('/api/auth/2fa/setup', { method: 'POST' });
    setTotpSecret(res.secret);
  }

  async function handleVerify2fa(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
    try {
      const res = await apiRequest<{ user: PrivateAccountDetails }>('/api/auth/2fa/verify', {
        method: 'POST',
        body: JSON.stringify({ code: totpCodeInput }),
      });
      onUserUpdated(res.user);
      setTotpSecret(null);
      setTotpCodeInput('');
      setSavedMsg('Two-factor authentication enabled.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Invalid code.');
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
    onBackToProfile();
  }

  async function handleLogoutAll() {
    await apiRequest('/api/auth/logout-all', { method: 'POST' });
    onUserUpdated(null);
    onBackToProfile();
  }

  const activeCategoryMeta = category ? CATEGORIES.find((c) => c.id === category) || null : null;

  // HUB ROOT: Clean organized Settings sections menu — tapping any row opens its own full sub-page
  if (!category || !activeCategoryMeta) {
    return (
      <div className="min-h-full w-full bg-[var(--hp-bg)] pb-10">
        {/* Clean full-width sticky header (Instagram / TikTok / Discord style) */}
        <header
          className="sticky top-0 z-20 flex h-14 items-center gap-3 border-b border-[var(--hp-border)] px-3 sm:px-6 backdrop-blur-xl"
          style={{ backgroundColor: 'var(--hp-panel-bg)' }}
        >
          <button
            type="button"
            onClick={onBackToProfile}
            aria-label="Back to Profile"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-[var(--hp-text)] transition-colors hover:bg-[var(--hp-surface-2)]"
          >
            <ArrowLeft className="h-5 w-5" />
          </button>
          <h1 className="min-w-0 truncate text-lg font-bold tracking-tight text-[var(--hp-text)]">
            Settings and activity
          </h1>
        </header>

        <div className="mx-auto max-w-2xl">
          {/* Compact inline account summary (no bordered dashboard card) */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--hp-border)] px-4 py-4 sm:px-6">
            <div className="flex min-w-0 items-center gap-3">
              <AvatarWithDecor
                avatarUrl={currentUser.avatarUrl}
                displayName={currentUser.displayName}
                username={currentUser.username}
                decorId={currentUser.equippedAvatarDecorId}
                size="md"
              />
              <div className="min-w-0">
                <div className="truncate text-[15px] font-bold text-[var(--hp-text)]">{currentUser.displayName}</div>
                <div className="flex flex-wrap items-center gap-1.5 text-xs text-[var(--hp-muted)]">
                  <span>@{currentUser.username}</span>
                  <span>·</span>
                  <span>{formatRoleLabel(currentUser.role)}</span>
                  {currentUser.accountAgeBadge && (
                    <AccountAgeBadgePill badge={currentUser.accountAgeBadge} compact />
                  )}
                </div>
              </div>
            </div>

            {onOpenStore && (
              <button
                type="button"
                onClick={onOpenStore}
                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-full bg-amber-500/15 px-3.5 text-xs font-bold text-amber-300 transition hover:bg-amber-500/25"
              >
                <Coins className="h-3.5 w-3.5" />
                <span className="font-mono-nums">{formatHopCoins(currentUser.hopCoins)}</span>
                <ShoppingBag className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          {/* Full-width hairline-divided Settings groups (zero nested card borders) */}
          <div className="divide-y divide-[var(--hp-border)]">
            {SETTINGS_GROUPS.map((group) => (
              <section key={group.heading} className="py-2">
                <h2 className="px-4 pt-3 pb-1.5 text-[11px] font-semibold uppercase tracking-wider text-[var(--hp-muted)] sm:px-6">
                  {group.heading}
                </h2>
                <div>
                  {group.items.map((item) => {
                    const Icon = item.icon;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => setCategory(item.id)}
                        className="flex min-h-[54px] w-full items-center justify-between gap-3 px-4 py-2.5 text-left transition-colors hover:bg-[var(--hp-surface)] active:bg-[var(--hp-surface-2)] sm:px-6"
                      >
                        <div className="flex min-w-0 items-center gap-3.5">
                          <Icon className="h-5 w-5 shrink-0 text-[var(--hp-text)]/80" />
                          <div className="min-w-0">
                            <div className="truncate text-[15px] font-medium text-[var(--hp-text)]">{item.label}</div>
                            <div className="truncate text-xs text-[var(--hp-muted)]">{item.description}</div>
                          </div>
                        </div>
                        <ChevronRight className="h-4 w-4 shrink-0 text-[var(--hp-muted)]/70" />
                      </button>
                    );
                  })}
                </div>
              </section>
            ))}

            {/* Developer & Engineering Section (kept out of Servers, cleanly inside Settings) */}
            {(onOpenDevPortal || (onOpenDevStation && canTeamManageEngineering(currentUser.role, currentUser.teams))) && (
              <section className="py-2">
                <h2 className="px-4 pt-3 pb-1.5 text-[11px] font-semibold uppercase tracking-wider text-[var(--hp-muted)] sm:px-6">
                  Developer &amp; Engineering
                </h2>
                <div>
                  {onOpenDevPortal && (
                    <button
                      type="button"
                      onClick={onOpenDevPortal}
                      className="flex min-h-[54px] w-full items-center justify-between gap-3 px-4 py-2.5 text-left transition-colors hover:bg-[var(--hp-surface)] active:bg-[var(--hp-surface-2)] sm:px-6"
                    >
                      <div className="flex min-w-0 items-center gap-3.5">
                        <Code2 className="h-5 w-5 shrink-0 text-[var(--hp-cyan)]" />
                        <div className="min-w-0">
                          <div className="truncate text-[15px] font-medium text-[var(--hp-text)]">Bot Developer Portal</div>
                          <div className="truncate text-xs text-[var(--hp-muted)]">Server bots, tokens, slash commands &amp; full API docs</div>
                        </div>
                      </div>
                      <ChevronRight className="h-4 w-4 shrink-0 text-[var(--hp-muted)]/70" />
                    </button>
                  )}
                  {onOpenDevStation && canTeamManageEngineering(currentUser.role, currentUser.teams) && (
                    <button
                      type="button"
                      onClick={onOpenDevStation}
                      className="flex min-h-[54px] w-full items-center justify-between gap-3 px-4 py-2.5 text-left transition-colors hover:bg-[var(--hp-surface)] active:bg-[var(--hp-surface-2)] sm:px-6"
                    >
                      <div className="flex min-w-0 items-center gap-3.5">
                        <Terminal className="h-5 w-5 shrink-0 text-[var(--hp-accent)]" />
                        <div className="min-w-0">
                          <div className="truncate text-[15px] font-medium text-[var(--hp-text)]">HopPic Dev Station</div>
                          <div className="truncate text-xs text-[var(--hp-muted)]">Internal only: Puter AI, system health &amp; SEO indexing</div>
                        </div>
                      </div>
                      <ChevronRight className="h-4 w-4 shrink-0 text-[var(--hp-muted)]/70" />
                    </button>
                  )}
                </div>
              </section>
            )}
          </div>
        </div>
      </div>
    );
  }

  // DEDICATED SUB-PAGE with sticky Back to Settings button
  return (
    <div className="min-h-full w-full bg-[var(--hp-bg)] pb-10">
      <header
        className="sticky top-0 z-20 flex h-14 items-center justify-between gap-3 border-b border-[var(--hp-border)] px-3 sm:px-6 backdrop-blur-xl"
        style={{ backgroundColor: 'var(--hp-panel-bg)' }}
      >
        <div className="flex min-w-0 items-center gap-2">
          <button
            type="button"
            onClick={() => setCategory(null)}
            aria-label="Back to Settings"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-[var(--hp-text)] transition-colors hover:bg-[var(--hp-surface-2)]"
          >
            <ArrowLeft className="h-5 w-5" />
          </button>
          <h1 className="truncate text-[17px] font-bold text-[var(--hp-text)]">{activeCategoryMeta.label}</h1>
        </div>
        <button
          type="button"
          onClick={onBackToProfile}
          className="hidden sm:inline-flex min-h-[34px] items-center rounded-full px-3 text-xs font-medium text-[var(--hp-muted)] transition hover:bg-[var(--hp-surface-2)] hover:text-[var(--hp-text)]"
        >
          Profile
        </button>
      </header>

      <div
        key={category}
        className="hp-step-in mx-auto max-w-2xl px-4 py-5 sm:px-6 space-y-5"
      >
        <p className="text-xs text-[var(--hp-muted)]">{activeCategoryMeta.description}</p>

        {category === 'playback' && (
          <div className="space-y-4">
            <div className="rounded-xl border border-[var(--hp-border-strong)] bg-[var(--hp-bg)] p-4">
              <div className="flex items-center gap-2 text-sm font-bold text-[var(--hp-text)]">
                <Volume2 className="h-4 w-4 text-[var(--hp-cyan)]" />
                <span>Always-On Feed Sound</span>
              </div>
              <p className="mt-1 text-xs text-[var(--hp-muted)] leading-relaxed">
                Videos in your HopPic feed automatically play with full audio whenever active and unpaused. Tap any video to pause both video and sound cleanly.
              </p>
            </div>
            <ToggleSwitch
              checked={currentUser.dataSaverMode}
              onChange={(val) => void handleTogglePref('dataSaverMode', val)}
              label="Data-Saver Mode"
              description="Reduces background video preloading on cellular connections"
            />
            <ToggleSwitch
              checked={currentUser.reducedMotion}
              onChange={(val) => void handleTogglePref('reducedMotion', val)}
              label="Reduced Motion"
              description="Pauses decorative animations and transitions"
            />
          </div>
        )}

          {savedMsg && (
            <div className="flex items-center gap-2 rounded-xl border border-emerald-400/40 bg-emerald-500/12 px-4 py-2.5 text-xs font-medium text-emerald-200">
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-300" />
              <span>{savedMsg}</span>
            </div>
          )}
          {errorMsg && (
            <div
              role="alert"
              style={{
                backgroundColor: 'var(--hp-danger-bg)',
                borderColor: 'var(--hp-danger-border)',
                color: 'var(--hp-danger-text)',
              }}
              className="rounded-xl border px-4 py-2.5 text-xs font-medium"
            >
              {errorMsg}
            </div>
          )}

          {/* 1. EDIT PROFILE */}
          {category === 'profile' && (
            <form onSubmit={handleSaveProfile} className="space-y-5">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="settings-display" className="block text-xs font-medium text-[var(--hp-muted)]">
                    Display Name
                  </label>
                  <input
                    id="settings-display"
                    type="text"
                    value={editDisplayName}
                    onChange={(e) => setEditDisplayName(e.target.value)}
                    className="mt-1 w-full min-h-[42px] rounded-xl border border-[var(--hp-border)] bg-[var(--hp-bg)] px-3.5 text-sm"
                  />
                </div>
                <div>
                  <label htmlFor="settings-banner-text" className="block text-xs font-medium text-[var(--hp-muted)]">
                    Banner Headline
                  </label>
                  <input
                    id="settings-banner-text"
                    type="text"
                    maxLength={60}
                    value={editBannerText}
                    onChange={(e) => setEditBannerText(e.target.value)}
                    placeholder="Optional headline on profile header"
                    className="mt-1 w-full min-h-[42px] rounded-xl border border-[var(--hp-border)] bg-[var(--hp-bg)] px-3.5 text-sm"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="space-y-3 rounded-xl border border-[var(--hp-border)] bg-[var(--hp-bg)] p-4">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold">Profile Photo (1:1)</span>
                    <div className="flex items-center gap-1.5">
                      <label className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-[var(--hp-border-strong)] bg-[var(--hp-surface)] px-2.5 py-1 text-[11px] font-semibold hover:bg-[var(--hp-surface-2)]">
                        <Upload className="h-3 w-3" />
                        {uploadingSlot === 'avatar' ? `${uploadProgressPct}%` : 'Upload'}
                        <input
                          type="file"
                          accept="image/gif,image/webp,image/png,image/jpeg"
                          className="sr-only"
                          onChange={(e) => {
                            const f = e.target.files?.[0] || null;
                            e.target.value = '';
                            openCropForAsset('avatar', f);
                          }}
                        />
                      </label>
                      {editAvatarUrl && (
                        <button
                          type="button"
                          onClick={() => void handleRemoveProfileAsset('avatar')}
                          className="inline-flex items-center gap-1 rounded-lg border border-[var(--hp-danger-border)] bg-[var(--hp-danger-bg)] px-2 py-1 text-[11px] text-[var(--hp-danger-text)]"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      )}
                    </div>
                  </div>
                  <div className="flex items-center gap-3">
                    <div className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-full border border-[var(--hp-border)] bg-[var(--hp-surface)] text-xs font-bold">
                      {editAvatarUrl ? (
                        <img src={editAvatarUrl} alt="Current avatar" className="h-full w-full object-cover" />
                      ) : (
                        initials
                      )}
                    </div>
                    <input
                      type="url"
                      value={editAvatarUrl}
                      onChange={(e) => setEditAvatarUrl(e.target.value)}
                      placeholder="https://... or upload GIF/PNG/JPG"
                      className="w-full min-h-[40px] rounded-lg border border-[var(--hp-border)] bg-[var(--hp-surface)] px-3 text-xs"
                    />
                  </div>
                </div>

                <div className="space-y-3 rounded-xl border border-[var(--hp-border)] bg-[var(--hp-bg)] p-4">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold">Profile Banner (3:1)</span>
                    <div className="flex items-center gap-1.5">
                      <label className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-[var(--hp-border-strong)] bg-[var(--hp-surface)] px-2.5 py-1 text-[11px] font-semibold hover:bg-[var(--hp-surface-2)]">
                        <Upload className="h-3 w-3" />
                        {uploadingSlot === 'banner' ? `${uploadProgressPct}%` : 'Upload'}
                        <input
                          type="file"
                          accept="image/gif,image/webp,image/png,image/jpeg"
                          className="sr-only"
                          onChange={(e) => {
                            const f = e.target.files?.[0] || null;
                            e.target.value = '';
                            openCropForAsset('banner', f);
                          }}
                        />
                      </label>
                      {editBannerUrl && (
                        <button
                          type="button"
                          onClick={() => void handleRemoveProfileAsset('banner')}
                          className="inline-flex items-center gap-1 rounded-lg border border-[var(--hp-danger-border)] bg-[var(--hp-danger-bg)] px-2 py-1 text-[11px] text-[var(--hp-danger-text)]"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      )}
                    </div>
                  </div>
                  {editBannerUrl && (
                    <div className="aspect-[3/1] max-h-16 w-full overflow-hidden rounded-lg border border-[var(--hp-border)]">
                      <img src={editBannerUrl} alt="Current banner" className="h-full w-full object-cover" />
                    </div>
                  )}
                  <input
                    type="url"
                    value={editBannerUrl}
                    onChange={(e) => setEditBannerUrl(e.target.value)}
                    placeholder="https://... or upload banner"
                    className="w-full min-h-[40px] rounded-lg border border-[var(--hp-border)] bg-[var(--hp-surface)] px-3 text-xs"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="settings-bio" className="block text-xs font-medium text-[var(--hp-muted)]">
                  Bio
                </label>
                <textarea
                  id="settings-bio"
                  rows={3}
                  maxLength={300}
                  value={editBio}
                  onChange={(e) => setEditBio(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-[var(--hp-border)] bg-[var(--hp-bg)] p-3 text-sm"
                />
                <div className="mt-1 text-right font-mono-nums text-[11px] text-[var(--hp-muted)]">
                  {editBio.length} / 300
                </div>
              </div>

              <div className="flex flex-wrap gap-2.5">
                <button
                  type="submit"
                  disabled={savingProfile}
                  className="min-h-[42px] rounded-xl bg-[var(--hp-accent)] px-6 text-xs font-semibold text-[var(--hp-accent-text)] disabled:opacity-60"
                >
                  {savingProfile ? 'Saving...' : 'Save Profile'}
                </button>
                <button
                  type="button"
                  onClick={onOpenAppearanceStudio}
                  className="min-h-[42px] rounded-xl border border-[var(--hp-border-strong)] bg-[var(--hp-bg)] px-4 text-xs font-semibold hover:bg-[var(--hp-surface-2)]"
                >
                  Open Appearance Studio
                </button>
              </div>
            </form>
          )}

          {/* 2. APPEARANCE */}
          {category === 'appearance' && (
            <form onSubmit={handleSaveProfile} className="space-y-5">
              <div>
                <div className="text-xs font-semibold text-[var(--hp-muted)]">Theme</div>
                <div className="mt-2 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  {Object.values(HOPPIC_THEMES).map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setEditTheme(t.id)}
                      className={`flex items-center justify-between rounded-xl border p-3.5 text-left transition-colors ${
                        editTheme === t.id
                          ? 'border-[var(--hp-cyan)] bg-[var(--hp-surface-2)]'
                          : 'border-[var(--hp-border)] bg-[var(--hp-bg)]'
                      }`}
                    >
                      <div className="pr-3">
                        <div className="text-sm font-semibold">{t.name}</div>
                        <div className="mt-0.5 text-xs text-[var(--hp-muted)]">{t.description}</div>
                      </div>
                      <span
                        className="h-7 w-7 shrink-0 rounded-lg border border-[var(--hp-border-strong)]"
                        style={{ backgroundColor: t.bg }}
                      />
                    </button>
                  ))}
                </div>
              </div>

              <AppThemesPanel
                currentUser={currentUser}
                previewThemeId={previewAppThemeId}
                onPreviewTheme={(id) => onPreviewAppTheme?.(id)}
                onRequireAuth={onRequireAuth}
                onUserUpdated={(u) => onUserUpdated(u)}
                compact
              />

              <div>
                <div className="text-xs font-semibold text-[var(--hp-muted)]">Font</div>
                <div className="mt-2 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  {Object.values(HOPPIC_FONTS).map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setEditFont(f.id)}
                      className={`rounded-xl border p-3 text-left ${
                        editFont === f.id
                          ? 'border-[var(--hp-cyan)] bg-[var(--hp-surface-2)]'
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
                <div className="text-xs font-semibold text-[var(--hp-muted)]">Text Size</div>
                <div className="mt-2 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                  {Object.values(HOPPIC_TEXT_SIZES).map((ts) => (
                    <button
                      key={ts.id}
                      type="button"
                      onClick={() => {
                        setEditTextSize(ts.id);
                        onTextSizeChange(ts.id);
                      }}
                      className={`rounded-xl border p-3 text-left ${
                        editTextSize === ts.id
                          ? 'border-[var(--hp-cyan)] bg-[var(--hp-surface-2)]'
                          : 'border-[var(--hp-border)] bg-[var(--hp-bg)]'
                      }`}
                    >
                      <div className="text-sm font-semibold">{ts.name}</div>
                      <div className="mt-0.5 text-xs text-[var(--hp-muted)]">{ts.description}</div>
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <ToggleSwitch
                  checked={currentUser.reducedMotion}
                  onChange={(val) => void handleTogglePref('reducedMotion', val)}
                  label="Reduced Motion"
                  description="Minimizes animations and transitions"
                />
                <ToggleSwitch
                  checked={currentUser.dataSaverMode}
                  onChange={(val) => void handleTogglePref('dataSaverMode', val)}
                  label="Data-Saver Mode"
                  description="Reduces background video preloading"
                />
              </div>

              <div className="space-y-3 rounded-2xl border border-[var(--hp-border)] bg-[var(--hp-bg)] p-4">
                <div>
                  <h4 className="text-xs font-extrabold uppercase tracking-wider text-[var(--hp-text)]">
                    Discord-Style Profile Theme
                  </h4>
                  <p className="mt-0.5 text-[11px] text-[var(--hp-muted)]">
                    Pick a custom primary and accent gradient displayed on your profile banner.
                  </p>
                </div>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <label className="flex items-center justify-between gap-3 rounded-xl border border-[var(--hp-border)] bg-[var(--hp-surface)] px-3 py-2 text-xs">
                    <span className="font-semibold">Primary Color</span>
                    <input
                      type="color"
                      value={currentUser.profileThemePrimary || '#0d223e'}
                      onChange={async (e) => {
                        try {
                          const res = await apiRequest<{ user: PrivateAccountDetails }>('/api/profile', {
                            method: 'PATCH',
                            body: JSON.stringify({ profileThemePrimary: e.target.value }),
                          });
                          onUserUpdated(res.user);
                        } catch {
                          // ignore
                        }
                      }}
                      className="h-8 w-12 cursor-pointer rounded border border-white/15 bg-transparent"
                    />
                  </label>
                  <label className="flex items-center justify-between gap-3 rounded-xl border border-[var(--hp-border)] bg-[var(--hp-surface)] px-3 py-2 text-xs">
                    <span className="font-semibold">Accent Color</span>
                    <input
                      type="color"
                      value={currentUser.profileThemeAccent || '#1677ff'}
                      onChange={async (e) => {
                        try {
                          const res = await apiRequest<{ user: PrivateAccountDetails }>('/api/profile', {
                            method: 'PATCH',
                            body: JSON.stringify({ profileThemeAccent: e.target.value }),
                          });
                          onUserUpdated(res.user);
                        } catch {
                          // ignore
                        }
                      }}
                      className="h-8 w-12 cursor-pointer rounded border border-white/15 bg-transparent"
                    />
                  </label>
                </div>
                <div
                  className="h-10 w-full rounded-xl border border-white/15"
                  style={{
                    background: `linear-gradient(135deg, ${currentUser.profileThemePrimary || '#0d223e'}, ${currentUser.profileThemeAccent || '#1677ff'})`,
                  }}
                />
              </div>

              <div className="flex flex-wrap gap-2.5">
                <button
                  type="submit"
                  disabled={savingProfile}
                  className="min-h-[42px] rounded-xl bg-[var(--hp-accent)] px-6 text-xs font-semibold text-[var(--hp-accent-text)]"
                >
                  {savingProfile ? 'Saving...' : 'Save Appearance'}
                </button>
                <button
                  type="button"
                  onClick={() => void handleRestoreDefaults()}
                  className="min-h-[42px] rounded-xl border border-[var(--hp-border)] px-4 text-xs text-[var(--hp-muted)] hover:text-[var(--hp-text)]"
                >
                  Reset Defaults
                </button>
                <button
                  type="button"
                  onClick={onOpenAppearanceStudio}
                  className="min-h-[42px] rounded-xl border border-[var(--hp-brand)]/40 bg-[var(--hp-brand-soft)] px-4 text-xs font-semibold"
                >
                  Full Appearance Studio
                </button>
              </div>
            </form>
          )}

          {/* 3. PRIVACY, 18+ CHECK & NOTIFICATIONS */}
          {category === 'privacy' && (
            <div className="space-y-5">
              {/* 18+ Human-Only Verification */}
              <div className="rounded-xl border border-[var(--hp-border-strong)] bg-[var(--hp-bg)] p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2 text-sm font-bold">
                      <Shield className="h-4 w-4 text-[var(--hp-cyan)]" />
                      <span>18+ Adult Verification (Human-Only Review)</span>
                    </div>
                    <p className="mt-0.5 text-xs text-[var(--hp-muted)]">
                      Current tier:{' '}
                      <strong className="text-[var(--hp-text)]">
                        {currentUser.ageCategory === 'adult' ? 'Verified 18+ Adult' : 'Standard / Teen Safety'}
                      </strong>
                    </p>
                  </div>
                  {ageSub && (
                    <span className="rounded-md border border-[var(--hp-border)] bg-[var(--hp-surface)] px-2.5 py-1 text-xs font-semibold uppercase">
                      {ageSub.status}
                    </span>
                  )}
                </div>

                {currentUser.ageCategory === 'adult' ? (
                  <p className="text-xs text-emerald-300">
                    Your 18+ status is verified and verification photos were purged.
                  </p>
                ) : ageSub?.status === 'pending' ? (
                  <p className="text-xs text-[var(--hp-muted)]">
                    Submitted {new Date(ageSub.createdAt).toLocaleString()} — awaiting human Trust &amp; Safety review.
                  </p>
                ) : (
                  <form onSubmit={handleAgeVerificationSubmit} className="space-y-3">
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <div className="space-y-2 rounded-lg border border-[var(--hp-border)] bg-[var(--hp-surface)] p-3">
                        <div className="text-xs font-semibold">1. Selfie</div>
                        {selfieCamOpen ? (
                          <div className="space-y-2">
                            <video ref={selfieVideoRef} muted playsInline autoPlay className="h-32 w-full rounded bg-black object-cover" />
                            <div className="flex gap-2">
                              <button type="button" onClick={captureSelfieSnapshot} className="flex-1 min-h-[34px] rounded bg-[var(--hp-accent)] text-xs font-semibold text-[var(--hp-accent-text)]">
                                Capture
                              </button>
                              <button type="button" onClick={stopSelfieCam} className="min-h-[34px] rounded border border-[var(--hp-border)] px-3 text-xs">
                                Cancel
                              </button>
                            </div>
                          </div>
                        ) : (
                          <div className="flex flex-wrap gap-2">
                            <button type="button" onClick={() => void startSelfieCamera()} className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-[var(--hp-border-strong)] bg-[var(--hp-bg)] px-3 text-xs font-semibold">
                              <Camera className="h-3.5 w-3.5" />
                              Camera
                            </button>
                            <label className="inline-flex min-h-[36px] cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--hp-border)] bg-[var(--hp-bg)] px-3 text-xs">
                              <ImageIcon className="h-3.5 w-3.5" />
                              Upload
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
                        {selfieDataUrl && <div className="text-[11px] text-emerald-300">Selfie attached</div>}
                      </div>

                      <div className="space-y-2 rounded-lg border border-[var(--hp-border)] bg-[var(--hp-surface)] p-3">
                        <div className="text-xs font-semibold">2. Government Photo ID</div>
                        <label className="inline-flex min-h-[36px] cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--hp-border-strong)] bg-[var(--hp-bg)] px-3 text-xs font-semibold">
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
                        {idDocDataUrl && <div className="text-[11px] text-emerald-300">ID photo attached</div>}
                      </div>
                    </div>

                    <label className="flex items-start gap-2 text-xs text-[var(--hp-muted)]">
                      <input
                        type="checkbox"
                        checked={confirmedHumanOnly}
                        onChange={(e) => setConfirmedHumanOnly(e.target.checked)}
                        className="mt-0.5 h-4 w-4 accent-[var(--hp-accent)]"
                      />
                      <span>Human-only Trust &amp; Safety review (no AI, never sold, deleted right after decision).</span>
                    </label>
                    <button
                      type="submit"
                      disabled={ageSubmitting}
                      className="min-h-[38px] rounded-xl bg-[var(--hp-accent)] px-4 text-xs font-semibold text-[var(--hp-accent-text)] disabled:opacity-60"
                    >
                      {ageSubmitting ? 'Submitting...' : 'Submit for Human 18+ Review'}
                    </button>
                  </form>
                )}
              </div>

              {/* Privacy & Notification toggles */}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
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

              {(() => {
                const np = currentUser.notificationPrefs || createDefaultNotificationPreferences();
                return (
                  <div className="rounded-xl border border-[var(--hp-border)] bg-[var(--hp-bg)] p-4 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="text-sm font-semibold">Notifications</div>
                      <button
                        type="button"
                        disabled={notifPermission === 'granted'}
                        onClick={async () => {
                          const perm = await requestHopPicNotificationPermission();
                          setNotifPermission(perm);
                          setSavedMsg(
                            perm === 'granted'
                              ? 'Device notifications enabled!'
                              : perm === 'denied'
                              ? 'Notifications blocked in browser/device settings.'
                              : 'Notification permission dismissed.',
                          );
                        }}
                        className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-[var(--hp-border-strong)] bg-[var(--hp-surface)] px-3 text-xs font-semibold text-[var(--hp-text)] hover:bg-[var(--hp-surface-2)] disabled:opacity-60"
                      >
                        <Bell className="h-3.5 w-3.5" />
                        <span>
                          {notifPermission === 'granted'
                            ? 'Enabled on this device'
                            : notifPermission === 'denied'
                            ? 'Blocked in settings'
                            : 'Enable Notifications'}
                        </span>
                      </button>
                    </div>
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <ToggleSwitch
                        checked={np.roomInvites}
                        onChange={(val) => void handleToggleNotificationPref('roomInvites', val)}
                        label="Room Invites"
                      />
                      <ToggleSwitch
                        checked={np.eventReminders}
                        onChange={(val) => void handleToggleNotificationPref('eventReminders', val)}
                        label="Live Event Reminders"
                      />
                      <ToggleSwitch
                        checked={np.collaborationInvites}
                        onChange={(val) => void handleToggleNotificationPref('collaborationInvites', val)}
                        label="Collaboration Invites"
                      />
                      <ToggleSwitch
                        checked={np.challengeUpdates}
                        onChange={(val) => void handleToggleNotificationPref('challengeUpdates', val)}
                        label="Challenge Updates"
                      />
                      <ToggleSwitch
                        checked={np.streakRemindersMuted}
                        onChange={(val) => void handleToggleNotificationPref('streakRemindersMuted', val)}
                        label="Mute Streak Reminders"
                      />
                    </div>

                    <div className="border-t border-[var(--hp-border)] pt-3 space-y-2">
                      <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--hp-text)]">
                        <Volume2 className="h-3.5 w-3.5 text-[var(--hp-brand)]" />
                        <span>Call Ringtone</span>
                      </div>
                      <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                        {HOPPIC_RINGTONES.map((tone) => {
                          const active = selectedRingtone === tone.id;
                          const playing = previewingRingtone === tone.id;
                          return (
                            <div
                              key={tone.id}
                              className={`flex items-center justify-between gap-2 rounded-lg border px-2.5 py-2 text-xs ${
                                active
                                  ? 'border-[var(--hp-brand)] bg-[var(--hp-brand)]/10'
                                  : 'border-[var(--hp-border)] bg-[var(--hp-surface)]'
                              }`}
                            >
                              <button
                                type="button"
                                onClick={() => {
                                  setSelectedRingtone(tone.id);
                                  saveRingtoneId(tone.id);
                                }}
                                className="min-w-0 flex-1 text-left"
                              >
                                <div className="truncate font-semibold">{tone.name}</div>
                                <div className="truncate text-[10px] text-[var(--hp-muted)]">{tone.vibe}</div>
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  if (playing) {
                                    stopRingtone();
                                    setPreviewingRingtone(null);
                                  } else {
                                    setSelectedRingtone(tone.id);
                                    saveRingtoneId(tone.id);
                                    setPreviewingRingtone(tone.id);
                                    previewRingtone(tone.id);
                                    window.setTimeout(() => {
                                      setPreviewingRingtone((cur: string | null) => (cur === tone.id ? null : cur));
                                    }, 2400);
                                  }
                                }}
                                className="shrink-0 rounded-md border border-[var(--hp-border-strong)] px-2 py-1 text-[10px] font-semibold hover:bg-[var(--hp-surface-2)]"
                              >
                                {playing ? 'Stop' : 'Play'}
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    </div>

                    <div className="border-t border-[var(--hp-border)] pt-3 space-y-2.5">
                      <div className="text-xs font-semibold text-[var(--hp-text)]">
                        Call Screen Theme (Incoming, DM &amp; Voice Rooms)
                      </div>
                      <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
                        {CALL_THEMES.map((ct) => {
                          const active = selectedCallTheme === ct.id && !callBgUrl;
                          return (
                            <button
                              key={ct.id}
                              type="button"
                              onClick={() => {
                                setSelectedCallTheme(ct.id);
                                setCallBgUrl('');
                                saveUserCallThemeId(ct.id, currentUser?.id);
                                saveUserCallCustomBgUrl('', currentUser?.id);
                                window.dispatchEvent(new CustomEvent('hoppic-call-theme-changed'));
                              }}
                              className={`flex items-center gap-2 rounded-lg border px-2.5 py-2 text-left text-xs transition ${
                                active
                                  ? 'border-[var(--hp-brand)] bg-[var(--hp-brand)]/10'
                                  : 'border-[var(--hp-border)] bg-[var(--hp-surface)] hover:bg-[var(--hp-surface-2)]'
                              }`}
                            >
                              <span
                                className={`h-6 w-6 shrink-0 rounded-md bg-gradient-to-br ${ct.previewGradient} ring-1 ring-white/15`}
                              />
                              <span className="min-w-0 flex-1 truncate font-semibold">{ct.name}</span>
                            </button>
                          );
                        })}
                      </div>
                      <div className="flex gap-1.5">
                        <input
                          type="url"
                          value={callBgUrl}
                          onChange={(e) => setCallBgUrl(e.target.value)}
                          placeholder="Optional custom HTTPS call background image URL..."
                          className="min-w-0 flex-1 rounded-lg border border-[var(--hp-border)] bg-[var(--hp-bg)] px-3 py-1.5 text-xs text-[var(--hp-text)]"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            saveUserCallCustomBgUrl(callBgUrl, currentUser?.id);
                            window.dispatchEvent(new CustomEvent('hoppic-call-theme-changed'));
                          }}
                          className="shrink-0 rounded-lg bg-[var(--hp-accent)] px-3 py-1.5 text-xs font-semibold text-[var(--hp-accent-text)]"
                        >
                          Save
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })()}

              <button
                type="button"
                onClick={async () => {
                  try {
                    window.localStorage.removeItem('hoppic_not_interested_ids');
                    window.localStorage.removeItem('hoppic_not_interested_tags');
                  } catch {
                    // ignore storage errors
                  }
                  const res = await apiRequest<{ user: PrivateAccountDetails }>('/api/profile/clear-recommendations', {
                    method: 'POST',
                  });
                  onUserUpdated(res.user);
                  setSavedMsg('Hidden videos restored and recommendation history cleared.');
                }}
                className="flex min-h-[44px] w-full items-center justify-between rounded-xl border border-[var(--hp-border)] bg-[var(--hp-bg)] px-4 text-xs font-semibold hover:bg-[var(--hp-surface-2)]"
              >
                <span>Restore Hidden Videos &amp; Clear Feed History</span>
                <span className="font-mono-nums text-[var(--hp-muted)]">
                  {(currentUser.notInterestedVideoIds?.length || 0) +
                    (currentUser.notInterestedTags?.length || 0) +
                    (currentUser.notInterestedCreatorIds?.length || 0) +
                    (currentUser.recommendationHistoryCount || 0)}
                </span>
              </button>

              {/* Blocked & Muted */}
              <div className="rounded-xl border border-[var(--hp-border)] bg-[var(--hp-bg)] p-4 space-y-2.5">
                <div className="text-sm font-semibold">
                  Blocked &amp; Muted ({blockedUsers.length + mutedUsers.length})
                </div>
                {blockedUsers.length === 0 && mutedUsers.length === 0 ? (
                  <p className="text-xs text-[var(--hp-muted)]">No blocked or muted accounts.</p>
                ) : (
                  <div className="space-y-2">
                    {blockedUsers.map((bu) => (
                      <div key={`blk-${bu.id}`} className="flex items-center justify-between rounded-lg border border-[var(--hp-border)] bg-[var(--hp-surface)] px-3 py-2 text-xs">
                        <span><strong>@{bu.username}</strong> · Blocked</span>
                        <button
                          type="button"
                          onClick={async () => {
                            await apiRequest(`/api/users/${bu.id}/block`, { method: 'POST' });
                            await loadSafetyLists();
                          }}
                          className="rounded-lg border border-[var(--hp-border-strong)] px-2.5 py-1 text-xs font-medium"
                        >
                          Unblock
                        </button>
                      </div>
                    ))}
                    {mutedUsers.map((mu) => (
                      <div key={`mute-${mu.id}`} className="flex items-center justify-between rounded-lg border border-[var(--hp-border)] bg-[var(--hp-surface)] px-3 py-2 text-xs">
                        <span><strong>@{mu.username}</strong> · Muted</span>
                        <button
                          type="button"
                          onClick={async () => {
                            await apiRequest(`/api/users/${mu.id}/mute`, { method: 'POST' });
                            await loadSafetyLists();
                          }}
                          className="rounded-lg border border-[var(--hp-border-strong)] px-2.5 py-1 text-xs font-medium"
                        >
                          Unmute
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* 4. SECURITY & DATA */}
          {category === 'security' && (
            <div className="space-y-5">
              <div className="rounded-xl border border-[var(--hp-border)] bg-[var(--hp-bg)] p-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2 text-sm font-semibold">
                      <KeyRound className="h-4 w-4 text-[var(--hp-cyan)]" />
                      <span>Two-Factor Authentication (TOTP)</span>
                    </div>
                    <p className="mt-0.5 text-xs text-[var(--hp-muted)]">
                      Status: <strong className="text-[var(--hp-text)]">{currentUser.twoFactorEnabled ? 'Enabled' : 'Not enabled'}</strong>
                    </p>
                  </div>
                  {!currentUser.twoFactorEnabled && !totpSecret && (
                    <button
                      type="button"
                      onClick={() => void handleSetup2fa()}
                      className="min-h-[38px] rounded-xl bg-[var(--hp-accent)] px-4 text-xs font-semibold text-[var(--hp-accent-text)]"
                    >
                      Enable 2FA
                    </button>
                  )}
                </div>
                {totpSecret && (
                  <form onSubmit={handleVerify2fa} className="mt-4 space-y-3 border-t border-[var(--hp-border)] pt-3">
                    <p className="text-xs text-[var(--hp-muted)]">
                      Add to your authenticator app: <code className="font-mono-nums text-[var(--hp-text)]">{totpSecret}</code>
                    </p>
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
                      <button type="submit" className="min-h-[40px] rounded-lg bg-[var(--hp-accent)] px-4 text-xs font-semibold text-[var(--hp-accent-text)]">
                        Verify
                      </button>
                    </div>
                  </form>
                )}
              </div>

              <div className="rounded-xl border border-[var(--hp-border)] bg-[var(--hp-bg)] p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-sm font-semibold">Active Sessions ({sessions.length})</div>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => void handleLogout()}
                      className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-[var(--hp-border)] px-3 text-xs"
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
                      Log Out All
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
                  onClick={() => void handleExportData()}
                  className="inline-flex min-h-[42px] items-center gap-2 rounded-xl border border-[var(--hp-border)] px-4 text-xs font-semibold hover:bg-[var(--hp-surface-2)]"
                >
                  <Download className="h-4 w-4" />
                  <span>Download My Data</span>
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
                      setSavedMsg(res.message);
                    }}
                    className="min-h-[42px] rounded-xl border border-[var(--hp-border)] px-4 text-xs text-[var(--hp-muted)]"
                  >
                    Deactivate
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
                        setSavedMsg(res.message);
                      }}
                      className="min-h-[42px] rounded-xl border border-[var(--hp-border-strong)] px-4 text-xs font-semibold"
                    >
                      Cancel Deletion
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={async () => {
                        const res = await apiRequest<{ user: PrivateAccountDetails | null; message: string }>(
                          '/api/auth/delete-account',
                          { method: 'POST', body: JSON.stringify({ mode: 'schedule_delete' }) },
                        );
                        setSavedMsg(res.message);
                        onUserUpdated(res.user);
                      }}
                      style={{ borderColor: 'var(--hp-danger-border)', color: 'var(--hp-danger-text)' }}
                      className="min-h-[42px] rounded-xl border px-4 text-xs"
                    >
                      Schedule Deletion (14d)
                    </button>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* 5. ANALYTICS & ACTIVITY */}
          {category === 'activity' && (
            <div className="space-y-5">
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-semibold">Creator Analytics</span>
                  <button
                    type="button"
                    onClick={() => void loadAnalytics()}
                    className="rounded-lg border border-[var(--hp-border)] bg-[var(--hp-bg)] px-3 py-1.5 text-xs font-medium"
                  >
                    Refresh
                  </button>
                </div>
                {loadingAnalytics ? (
                  <p className="py-4 text-center text-xs text-[var(--hp-muted)]">Loading analytics...</p>
                ) : creatorAnalytics ? (
                  <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                    {[
                      { label: 'Views', value: creatorAnalytics.totalViews },
                      { label: 'Likes', value: creatorAnalytics.totalLikes },
                      { label: 'Comments', value: creatorAnalytics.totalComments },
                      { label: 'Saves', value: creatorAnalytics.totalSaves },
                      { label: 'Shares', value: creatorAnalytics.totalShares },
                      { label: 'Engagement', value: `${creatorAnalytics.engagementRatePct}%` },
                    ].map((stat) => (
                      <div key={stat.label} className="rounded-xl border border-[var(--hp-border)] bg-[var(--hp-bg)] p-3">
                        <div className="text-[11px] text-[var(--hp-muted)]">{stat.label}</div>
                        <div className="mt-1 font-mono-nums text-base font-bold">{stat.value}</div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-[var(--hp-muted)]">No analytics available yet.</p>
                )}
              </div>

              <div className="space-y-2.5 border-t border-[var(--hp-border)] pt-4">
                <div className="flex items-center justify-between">
                  <span className="flex items-center gap-2 text-sm font-semibold">
                    <Clock className="h-4 w-4 text-[var(--hp-muted)]" />
                    Recent Activity
                  </span>
                  <button
                    type="button"
                    onClick={() => void loadActivity()}
                    className="text-xs text-[var(--hp-muted)] hover:text-[var(--hp-text)]"
                  >
                    Refresh
                  </button>
                </div>
                {loadingActivity ? (
                  <p className="py-4 text-center text-xs text-[var(--hp-muted)]">Loading activity...</p>
                ) : activities.length === 0 ? (
                  <p className="rounded-xl border border-[var(--hp-border)] bg-[var(--hp-bg)] p-5 text-center text-xs text-[var(--hp-muted)]">
                    No recent activity recorded yet.
                  </p>
                ) : (
                  <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
                    {activities.map((item) => (
                      <div key={item.id} className="flex items-start justify-between gap-3 rounded-xl border border-[var(--hp-border)] bg-[var(--hp-bg)] px-3 py-2.5 text-xs">
                        <div className="min-w-0">
                          <div className="font-semibold text-[var(--hp-text)]">{item.title}</div>
                          <div className="mt-0.5 text-[var(--hp-muted)]">{item.detail}</div>
                        </div>
                        <span className="shrink-0 font-mono-nums text-[10px] text-[var(--hp-muted)]">
                          {new Date(item.createdAt).toLocaleDateString()}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* 5.5. DEDICATED STAFF DASHBOARD & MODERATION HQ */}
          {category === 'staff' && (
            <div className="space-y-5">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="rounded-xl border border-white/10 bg-[var(--hp-bg)] p-4 flex flex-col justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2 text-sm font-bold text-[var(--hp-text)]">
                      <Shield className="h-4 w-4 text-[var(--hp-cyan)]" />
                      <span>Staff Operations Console</span>
                    </div>
                    <p className="text-xs leading-relaxed text-[var(--hp-muted)]">
                      {hasStaffConsoleAccess(currentUser.role, currentUser.teams)
                        ? 'Your account has staff access. Open the full console for reports, users, videos, enforcement, and SEO.'
                        : 'Restricted to approved HopPic staff. Complete Moderation HQ training below and apply to join.'}
                    </p>
                  </div>
                  {hasStaffConsoleAccess(currentUser.role, currentUser.teams) ? (
                    <button
                      type="button"
                      onClick={onOpenAdminConsole}
                      className="inline-flex min-h-[40px] items-center justify-center gap-2 rounded-xl bg-[var(--hp-brand)] px-4 text-xs font-semibold text-[var(--hp-accent-text)] hover:opacity-95"
                    >
                      <Shield className="h-4 w-4" />
                      <span>Launch Staff Dashboard</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={onOpenStaffApply}
                      className="inline-flex min-h-[40px] items-center justify-center gap-2 rounded-xl bg-[var(--hp-brand)] px-4 text-xs font-semibold text-[var(--hp-accent-text)] hover:opacity-95"
                    >
                      <GraduationCap className="h-4 w-4" />
                      <span>Apply for Staff (16+ Welcome)</span>
                    </button>
                  )}
                </div>

                <div className="rounded-xl border border-white/10 bg-[var(--hp-bg)] p-4 flex flex-col justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2 text-sm font-bold text-[var(--hp-text)]">
                      <Users className="h-4 w-4 text-[var(--hp-cyan)]" />
                      <span>Team Operations &amp; Careers</span>
                    </div>
                    <p className="text-xs leading-relaxed text-[var(--hp-muted)]">
                      Coordinate handoffs across Moderation, Triage, Support, Trust &amp; Safety, Appeals, and Community Events — or manage your applications.
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={onOpenStaffApply}
                      className="inline-flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-xl border border-white/10 bg-[var(--hp-surface)] px-3 text-xs font-semibold text-[var(--hp-text)] hover:bg-[var(--hp-surface-2)]"
                    >
                      <span>Applications</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setCategory('teams')}
                      className="inline-flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-xl border border-white/10 bg-[var(--hp-surface)] px-3 text-xs font-semibold text-[var(--hp-text)] hover:bg-[var(--hp-surface-2)]"
                    >
                      <span>Quick Team Form</span>
                    </button>
                  </div>
                </div>
              </div>

              <ModerationHqView
                defaultTab="training"
                isStaffMember={hasStaffConsoleAccess(currentUser.role, currentUser.teams)}
                onOpenApplications={onOpenStaffApply}
                onJumpToSection={() => onOpenAdminConsole()}
              />
            </div>
          )}

          {/* 6. STAFF & TEAMS */}
          {category === 'teams' && (
            <div className="space-y-5">
              <div className="flex flex-wrap gap-2.5">
                <button
                  type="button"
                  onClick={onOpenStaffApply}
                  className="inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-[var(--hp-brand)] px-4 text-xs font-semibold text-[var(--hp-accent-text)] hover:opacity-95"
                >
                  <Sparkles className="h-4 w-4" />
                  <span>Open Staff Applications Page (16+ Welcome)</span>
                </button>
                {hasStaffConsoleAccess(currentUser.role, currentUser.teams) && (
                  <button
                    type="button"
                    onClick={onOpenAdminConsole}
                    className="inline-flex min-h-[42px] items-center gap-2 rounded-xl border border-[var(--hp-border-strong)] bg-[var(--hp-bg)] px-4 text-xs font-semibold"
                  >
                    <Shield className="h-4 w-4 text-[var(--hp-cyan)]" />
                    <span>Open Staff Dashboard</span>
                  </button>
                )}
              </div>

              <div className="rounded-xl border border-[var(--hp-border)] bg-[var(--hp-bg)] p-4 space-y-4">
                <div>
                  <div className="text-sm font-bold">Quick Team Application (10 Questions)</div>
                  <p className="text-xs text-[var(--hp-muted)]">{activeTeamMeta.permissionsSummary}</p>
                </div>
                <CustomSelect
                  id="settings-team-select"
                  ariaLabel="Select HopPic Team"
                  value={selectedTeamId}
                  onChange={(val) => {
                    setSelectedTeamId(val as TeamId);
                    setTeamAnswers(Array(10).fill(''));
                  }}
                  options={Object.values(TEAM_CATALOG).map((t) => ({ value: t.id, label: t.name }))}
                />
                <form onSubmit={handleTeamApplySubmit} className="space-y-3">
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    {activeTeamMeta.questions.map((question, idx) => (
                      <div key={`${selectedTeamId}-q-${idx}`}>
                        <label htmlFor={`settings-team-q-${idx}`} className="block text-[11px] text-[var(--hp-muted)] leading-snug">
                          <span className="font-mono-nums font-bold text-[var(--hp-text)]">{idx + 1}.</span> {question}
                        </label>
                        <textarea
                          id={`settings-team-q-${idx}`}
                          required
                          rows={2}
                          value={teamAnswers[idx] || ''}
                          onChange={(e) => {
                            const next = [...teamAnswers];
                            next[idx] = e.target.value;
                            setTeamAnswers(next);
                          }}
                          placeholder="Your answer..."
                          className="mt-1 w-full rounded-lg border border-[var(--hp-border)] bg-[var(--hp-surface)] p-2 text-xs"
                        />
                      </div>
                    ))}
                  </div>
                  <button
                    type="submit"
                    disabled={teamSubmitting}
                    className="min-h-[40px] rounded-xl bg-[var(--hp-accent)] px-5 text-xs font-semibold text-[var(--hp-accent-text)] disabled:opacity-60"
                  >
                    {teamSubmitting ? 'Submitting...' : `Submit for ${activeTeamMeta.name}`}
                  </button>
                </form>

                {myTeamApps.length > 0 && (
                  <div className="border-t border-[var(--hp-border)] pt-3 space-y-2">
                    <div className="text-xs font-semibold">Your Team Applications</div>
                    {myTeamApps.map((app) => (
                      <div key={app.id} className="flex items-center justify-between gap-2 rounded-lg border border-[var(--hp-border)] bg-[var(--hp-surface)] px-3 py-2 text-xs">
                        <span><strong>{TEAM_CATALOG[app.teamId]?.name || app.teamId}</strong> · {new Date(app.createdAt).toLocaleDateString()}</span>
                        <span className="rounded border border-[var(--hp-border)] px-2 py-0.5 text-[11px] uppercase font-semibold">{app.status}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* SUPPORT AI */}
          {category === 'support-ai' && <SupportAiPanel />}

          {/* 7. ACCOUNT & PLATFORM LINKS */}
          {category === 'account' && (
            <div className="space-y-4">
              <ReferralInviteCard currentUser={currentUser} onUserUpdated={onUserUpdated} />
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {[
                  { label: 'Account Standing', icon: Activity, action: onOpenAccountStanding },
                  { label: 'HopPets Sanctuary', icon: PawPrint, action: onOpenPets },
                  { label: 'Report & Safety Centre', icon: ShieldAlert, action: onOpenReportCentre },
                  { label: 'HopPic Promote', icon: Megaphone, action: onOpenPromote },
                  { label: 'Get Android & iOS App', icon: Smartphone, action: onOpenAndroidApp },
                  { label: 'Support Centre', icon: HelpCircle, action: onOpenSupportCentre },
                  { label: 'Community Guidelines', icon: BookOpen, action: onOpenGuidelines },
                  { label: 'Legal & Policies', icon: Scale, action: onOpenLegal },
                ].map((link) => {
                  const Icon = link.icon;
                  return (
                    <button
                      key={link.label}
                      type="button"
                      onClick={link.action}
                      className="flex min-h-[46px] items-center justify-between rounded-xl border border-[var(--hp-border)] bg-[var(--hp-bg)] px-4 text-xs font-semibold hover:bg-[var(--hp-surface-2)]"
                    >
                      <span className="flex items-center gap-2.5">
                        <Icon className="h-4 w-4 text-[var(--hp-cyan)]" />
                        <span>{link.label}</span>
                      </span>
                      <ChevronRight className="h-4 w-4 text-[var(--hp-muted)]" />
                    </button>
                  );
                })}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--hp-border)] pt-4">
                <button
                  type="button"
                  onClick={() => void handleLogout()}
                  className="inline-flex min-h-[42px] items-center gap-2 rounded-xl border border-[var(--hp-border-strong)] bg-[var(--hp-bg)] px-5 text-xs font-semibold hover:bg-[var(--hp-surface-2)]"
                >
                  <LogOut className="h-4 w-4" />
                  <span>Sign Out</span>
                </button>
                <button
                  type="button"
                  onClick={() => void handleLogoutAll()}
                  style={{ borderColor: 'var(--hp-danger-border)', color: 'var(--hp-danger-text)' }}
                  className="min-h-[42px] rounded-xl border px-5 text-xs font-semibold"
                >
                  Log Out All Devices
                </button>
              </div>
            </div>
          )}
        </div>

      {cropModalOpen && cropFile && (
        <ImageCropModal
          isOpen={cropModalOpen}
          file={cropFile}
          slot={cropSlot}
          uploading={uploadingSlot === cropSlot}
          uploadProgressPct={uploadProgressPct}
          error={cropError}
          onClose={() => {
            if (uploadingSlot !== null) return;
            setCropModalOpen(false);
            setCropFile(null);
            setCropError(null);
          }}
          onConfirm={(croppedFile) => void handleConfirmCroppedAsset(croppedFile)}
        />
      )}
    </div>
  );
};
