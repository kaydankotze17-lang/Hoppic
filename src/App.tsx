/**
 * @file src/App.tsx
 * @description Root application shell for HopPic.
 */

import { Suspense, lazy, useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Award,
  BellRing,
  ChevronDown,
  ChevronUp,
  Code2,
  Coins,
  FileText,
  Gift,
  HeartHandshake,
  Home,
  Hash,
  Inbox,
  Layers,
  ListChecks,
  Loader2,
  Megaphone,
  Moon,
  PawPrint,
  PlusSquare,
  Radio,
  RefreshCw,
  Scale,
  Search,
  Settings,
  Shield,
  ShieldAlert,
  ShieldCheck,
  ShoppingBag,
  Smartphone,
  Sparkles,
  Sun,
  Trees,
  Trophy,
  User,
  UserPlus,
  Users,
  WifiOff,
} from 'lucide-react';
import { AndroidAppPopup } from './components/AndroidAppPopup';
import { AuthModal } from './components/AuthModal';
import { ChristmasOverlay } from './components/ChristmasOverlay';
import { CreateStudioOverlay } from './components/CreateStudioOverlay';
import { HopMomentsModal } from './components/HopMomentsModal';
import { HopPicLogo } from './components/HopPicLogo';
import { LevelUpCelebration, type LevelUpEvent } from './components/LevelUpCelebration';
import {
  LivePopupsOverlay,
  type LiveToastItem,
} from './components/LivePopupsOverlay';
import { filterActiveLiveAnnouncement } from './shared/liveAnnouncement';
import { mergePinnedVideoIntoFeed, prependOrMoveVideo } from './shared/feedJump';
import { PlatformUpdatesModal } from './components/PlatformUpdatesModal';
import { RegionalNoticeCard } from './components/RegionalNoticeCard';
import type { ReportPrefillTarget } from './components/ReportCentreView';
import { StaffRecruitmentPopup } from './components/StaffRecruitmentPopup';
import { VideoFeedView } from './components/VideoFeedView';
import { apiRequest, getStoredSessionToken, setStoredSessionToken } from './lib/api';
import {
  getNotificationPermission,
  requestHopPicNotificationPermission,
  showHopPicLocalNotification,
} from './lib/notifications';
import {
  cancelNativeIncomingCallNotification,
  showNativeIncomingCallNotification,
} from './lib/nativeApp';
import { getSavedPublicShareOrigin, rememberLivePublicOrigin } from './lib/share';

const DiscoverView = lazy(() =>
  import('./components/DiscoverView').then((m) => ({ default: m.DiscoverView })),
);
const PulseView = lazy(() =>
  import('./components/PulseView').then((m) => ({ default: m.PulseView })),
);
const SoundLibraryView = lazy(() =>
  import('./components/SoundLibraryView').then((m) => ({ default: m.SoundLibraryView })),
);
const StaffDashboardView = lazy(() =>
  import('./components/StaffDashboardView').then((m) => ({ default: m.StaffDashboardView })),
);
const FriendsGroupsView = lazy(() =>
  import('./components/FriendsGroupsView').then((m) => ({ default: m.FriendsGroupsView })),
);
const DeveloperPortalView = lazy(() =>
  import('./components/DeveloperPortalView').then((m) => ({ default: m.DeveloperPortalView })),
);
const DevStationView = lazy(() =>
  import('./components/DevStationView').then((m) => ({ default: m.DevStationView })),
);
const InboxView = lazy(() =>
  import('./components/InboxView').then((m) => ({ default: m.InboxView })),
);
const ProfileView = lazy(() =>
  import('./components/ProfileView').then((m) => ({ default: m.ProfileView })),
);
const SettingsView = lazy(() =>
  import('./components/SettingsView').then((m) => ({ default: m.SettingsView })),
);
const UploadStudioView = lazy(() =>
  import('./components/UploadStudioView').then((m) => ({ default: m.UploadStudioView })),
);
const SafetyAndAdminModal = lazy(() =>
  import('./components/SafetyAndAdminModal').then((m) => ({ default: m.SafetyAndAdminModal })),
);
const LegalPoliciesView = lazy(() =>
  import('./components/LegalPoliciesView').then((m) => ({ default: m.LegalPoliciesView })),
);
const AccountStandingView = lazy(() =>
  import('./components/AccountStandingView').then((m) => ({ default: m.AccountStandingView })),
);
const SupportCentreView = lazy(() =>
  import('./components/SupportCentreView').then((m) => ({ default: m.SupportCentreView })),
);
const StaffApplicationView = lazy(() =>
  import('./components/StaffApplicationView').then((m) => ({ default: m.StaffApplicationView })),
);
const AppearanceStudioView = lazy(() =>
  import('./components/AppearanceStudioView').then((m) => ({ default: m.AppearanceStudioView })),
);
const HopPicPromoteView = lazy(() =>
  import('./components/HopPicPromoteView').then((m) => ({ default: m.HopPicPromoteView })),
);
const LiveView = lazy(() =>
  import('./components/LiveView').then((m) => ({ default: m.LiveView })),
);
const HopChallengesView = lazy(() =>
  import('./components/HopChallengesView').then((m) => ({ default: m.HopChallengesView })),
);
const HopQuestsAndBoard = lazy(() =>
  import('./components/HopQuestsAndBoard').then((m) => ({ default: m.HopQuestsAndBoard })),
);
const HopPetsView = lazy(() =>
  import('./components/HopPetsView').then((m) => ({ default: m.HopPetsView })),
);
const ReportCentreView = lazy(() =>
  import('./components/ReportCentreView').then((m) => ({ default: m.ReportCentreView })),
);
const HopPicWrappedView = lazy(() =>
  import('./components/HopPicWrappedView').then((m) => ({ default: m.HopPicWrappedView })),
);
const HopStoreView = lazy(() =>
  import('./components/HopStoreView').then((m) => ({ default: m.HopStoreView })),
);
const SupportAiPanel = lazy(() =>
  import('./components/SupportAiPanel').then((m) => ({ default: m.SupportAiPanel })),
);
import {
  VoiceCallOverlay,
  type ActiveCallSession,
  type IncomingCallInvite,
} from './components/VoiceCallOverlay';
import { formatHopCoins } from './shared/storeCatalog';
import {
  applyThemeToDocument,
  formatRoleLabel,
  normalizeTextSizeId,
  normalizeThemeId,
} from './lib/themes';
import { canTeamManageEngineering, hasStaffConsoleAccess } from './shared/security';
import type {
  AppearanceSettings,
  CommentPanelHeightMode,
  DiscoveryTopic,
  LegalPolicyDocumentId,
  PlatformConfigState,
  PlatformUpdateAnnouncement,
  PrivateAccountDetails,
  PromotionCampaignRecord,
  RegionFeatureKey,
  ReportTargetType,
  TextSizeId,
  ThemeId,
  UserStatusStory,
  VideoRecord,
} from './shared/types';

type PrimaryTab =
  | 'home'
  | 'discover'
  | 'store'
  | 'challenges'
  | 'quests'
  | 'leaderboard'
  | 'pets'
  | 'wrapped'
  | 'friends'
  | 'communities'
  | 'pulse'
  | 'live'
  | 'upload'
  | 'inbox'
  | 'profile'
  | 'settings'
  | 'staff'
  | 'legal'
  | 'standing'
  | 'support'
  | 'ai'
  | 'report'
  | 'staff-apply'
  | 'appearance'
  | 'promote'
  | 'dev'
  | 'dev-station';

const THEME_PREF_KEY = 'hoppic_guest_theme';
const TEXT_SIZE_PREF_KEY = 'hoppic_guest_text_size';
const NOT_INTERESTED_IDS_KEY = 'hoppic_not_interested_ids';
const NOT_INTERESTED_TAGS_KEY = 'hoppic_not_interested_tags';

function readStoredList(key: string): string[] {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

export default function App() {
  const [activeTab, setActiveTab] = useState<PrimaryTab>(() => {
    try {
      const p = new URLSearchParams(window.location.search);
      if (p.has('live')) {
        return 'live';
      }
      if (p.has('thread')) {
        return 'inbox';
      }
      if (p.has('pets')) {
        return 'pets';
      }
      if (p.has('report')) {
        return 'report';
      }
    } catch {
      // ignore
    }
    return 'home';
  });
  const [feedTab, setFeedTab] = useState<'for_you' | 'following' | 'trending'>('for_you');
  const [feedTopic, setFeedTopic] = useState<DiscoveryTopic | 'All'>('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [discoverInitialQuery, setDiscoverInitialQuery] = useState('');
  const [soundLibraryOpen, setSoundLibraryOpen] = useState(false);
  const [soundLibraryTargetTitle, setSoundLibraryTargetTitle] = useState<string | null>(null);
  const [preselectedSoundForUpload, setPreselectedSoundForUpload] = useState<{
    slug: string;
    title: string;
  } | null>(null);
  const [selectedFeedVideoId, setSelectedFeedVideoId] = useState<string | null>(() => {
    try {
      return new URLSearchParams(window.location.search).get('video');
    } catch {
      return null;
    }
  });
  const [feedJumpSeq, setFeedJumpSeq] = useState(0);
  const [openingVideoId, setOpeningVideoId] = useState<string | null>(null);
  const openVideoSeqRef = useRef(0);
  const pinnedFeedVideoRef = useRef<VideoRecord | null>(null);
  const pinnedFeedVideoIdRef = useRef<string | null>(null);
  const videosRef = useRef<VideoRecord[]>([]);
  const myVideosRef = useRef<VideoRecord[]>([]);
  const [inboxThreadId, setInboxThreadId] = useState<string | null>(() => {
    try {
      return new URLSearchParams(window.location.search).get('thread');
    } catch {
      return null;
    }
  });
  const [initialLiveStreamId, setInitialLiveStreamId] = useState<string | null>(() => {
    try {
      return new URLSearchParams(window.location.search).get('live');
    } catch {
      return null;
    }
  });
  const [mobileInConversation, setMobileInConversation] = useState(false);
  const [legalDocId, setLegalDocId] = useState<LegalPolicyDocumentId>('terms');
  const [updatesOpen, setUpdatesOpen] = useState(false);
  const [updatesState, setUpdatesState] = useState<{
    updates: PlatformUpdateAnnouncement[];
    currentPolicyVersion: string;
    latestUpdateVersion: string;
    hasUnacknowledged: boolean;
    needsPolicyReview: boolean;
  } | null>(null);
  const [guestDismissedUpdateVer, setGuestDismissedUpdateVer] = useState<string>(() => {
    try {
      return window.localStorage.getItem('hoppic_dismissed_update_version') || '';
    } catch {
      return '';
    }
  });
  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true,
  );
  const [publicShareOrigin, setPublicShareOrigin] = useState<string | null>(() => rememberLivePublicOrigin());

  // Live Christmas theme, immediate staff announcement popup, live toasts & away recap
  const [christmasModeEnabled, setChristmasModeEnabled] = useState(false);
  const [liveAnnouncement, setLiveAnnouncement] = useState<
    NonNullable<import('./shared/types').PlatformConfigState['liveAnnouncement']> | null
  >(null);
  const [dismissedAnnId, setDismissedAnnId] = useState<string>(() => {
    try {
      return window.localStorage.getItem('hoppic_dismissed_live_ann_id') || '';
    } catch {
      return '';
    }
  });
  const [liveToasts, setLiveToasts] = useState<LiveToastItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const activeTabRef = useRef(activeTab);
  activeTabRef.current = activeTab;

  // One-time 2026 Wrapped prompt & full-screen overlay
  const [wrappedPromptOpen, setWrappedPromptOpen] = useState(false);
  const [wrappedOverlayOpen, setWrappedOverlayOpen] = useState(false);
  const wrappedPromptCheckedRef = useRef<string | null>(null);

  // Real-time WebRTC 1:1 & group voice call state
  const [activeCall, setActiveCall] = useState<ActiveCallSession | null>(null);
  const [incomingInvite, setIncomingInvite] = useState<IncomingCallInvite | null>(null);
  const [notifBannerDismissed, setNotifBannerDismissed] = useState(() => {
    try {
      return window.localStorage.getItem('hoppic_notif_prompt_dismissed') === '1';
    } catch {
      return false;
    }
  });
  const [notifPermState, setNotifPermState] = useState(() => getNotificationPermission());
  const callSignalHandlersRef = useRef<
    Set<(evt: { type: string; payload: Record<string, unknown> }) => void>
  >(new Set());

  const registerCallSignalHandler = useCallback(
    (handler: (evt: { type: string; payload: Record<string, unknown> }) => void) => {
      callSignalHandlersRef.current.add(handler);
      return () => {
        callSignalHandlersRef.current.delete(handler);
      };
    },
    [],
  );

  const handleStaffConfigUpdated = useCallback((cfg: PlatformConfigState) => {
    setPlatformConfig(cfg);
    if (typeof cfg.christmasModeEnabled === 'boolean') {
      setChristmasModeEnabled(cfg.christmasModeEnabled);
    }
    if ('liveAnnouncement' in cfg) {
      setLiveAnnouncement(filterActiveLiveAnnouncement(cfg.liveAnnouncement || null));
    }
    const live = rememberLivePublicOrigin() || cfg.publicAppUrl || null;
    if (live) setPublicShareOrigin(live);
  }, []);

  const incomingInviteRef = useRef<IncomingCallInvite | null>(null);
  incomingInviteRef.current = incomingInvite;

  const handleAcceptInvite = useCallback((invite: IncomingCallInvite) => {
    cancelNativeIncomingCallNotification();
    setIncomingInvite(null);
    setActiveCall({
      roomId: invite.roomId,
      title: invite.fromDisplayName || `@${invite.fromUsername}`,
      mode: invite.mode,
      kind: 'dm',
      peerUserId: invite.fromUserId,
    });
  }, []);

  const handleDeclineInvite = useCallback((invite: IncomingCallInvite) => {
    cancelNativeIncomingCallNotification();
    setIncomingInvite(null);
    void apiRequest('/api/calls/end', {
      method: 'POST',
      body: JSON.stringify({ roomId: invite.roomId, targetUserId: invite.fromUserId }),
    }).catch(() => {});
  }, []);

  // Listen for Accept / Decline actions tapped from the Android incoming call notification
  useEffect(() => {
    const onNativeCallAction = (ev: Event) => {
      const detail = (ev as CustomEvent<{ action?: string; roomId?: string }>).detail;
      if (!detail || !detail.action) return;
      const invite = incomingInviteRef.current;
      if (!invite) {
        cancelNativeIncomingCallNotification();
        return;
      }
      if (detail.roomId && invite.roomId && detail.roomId !== invite.roomId) return;
      if (detail.action === 'accept') {
        handleAcceptInvite(invite);
      } else if (detail.action === 'decline') {
        handleDeclineInvite(invite);
      }
    };
    window.addEventListener('hoppic-call-action', onNativeCallAction);
    return () => window.removeEventListener('hoppic-call-action', onNativeCallAction);
  }, [handleAcceptInvite, handleDeclineInvite]);

  const handleLeaveCall = useCallback(() => {
    setActiveCall((prev) => {
      if (prev && prev.kind === 'dm' && prev.peerUserId) {
        void apiRequest('/api/calls/end', {
          method: 'POST',
          body: JSON.stringify({ roomId: prev.roomId, targetUserId: prev.peerUserId }),
        }).catch(() => {});
      }
      return null;
    });
  }, []);

  const pushLiveToast = useCallback((toast: Omit<LiveToastItem, 'id'>) => {
    const id = `toast_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    setLiveToasts((prev) => [{ ...toast, id }, ...prev].slice(0, 4));
    window.setTimeout(() => {
      setLiveToasts((prev) => prev.filter((item) => item.id !== id));
    }, 5200);
  }, []);

  const [guestTheme, setGuestTheme] = useState<ThemeId>(() => {
    try {
      const stored = window.localStorage.getItem(THEME_PREF_KEY);
      if (window.localStorage.getItem('hoppic_theme_default_v2') !== '1') {
        window.localStorage.setItem('hoppic_theme_default_v2', '1');
        if (!stored || stored === 'sapphire') {
          window.localStorage.setItem(THEME_PREF_KEY, 'charcoal');
          return 'charcoal';
        }
      }
      return normalizeThemeId(stored);
    } catch {
      return 'charcoal';
    }
  });

  const [guestTextSize, setGuestTextSize] = useState<TextSizeId>(() => {
    try {
      return normalizeTextSizeId(window.localStorage.getItem(TEXT_SIZE_PREF_KEY));
    } catch {
      return 'default';
    }
  });

  const [currentUser, setCurrentUser] = useState<PrivateAccountDetails | null>(null);

  const handleStartGroupCall = useCallback(
    (opts: { roomId: string; title: string; mode: 'audio' | 'video' }) => {
      if (!currentUser) {
        setAuthModalOpen(true);
        return;
      }
      setActiveCall({
        roomId: opts.roomId,
        title: opts.title,
        mode: opts.mode,
        kind: 'group',
      });
    },
    [currentUser],
  );

  const handleStartDmCall = useCallback(
    (opts: {
      targetUserId: string;
      targetUsername: string;
      targetDisplayName: string;
      targetAvatarUrl?: string;
      mode: 'audio' | 'video';
    }) => {
      if (!currentUser) {
        setAuthModalOpen(true);
        return;
      }
      const pair = [currentUser.id, opts.targetUserId].sort().join('_');
      const roomId = `dm_${pair}`;
      setActiveCall({
        roomId,
        title: opts.targetDisplayName || `@${opts.targetUsername}`,
        mode: opts.mode,
        kind: 'dm',
        peerUserId: opts.targetUserId,
      });
      void apiRequest('/api/calls/invite', {
        method: 'POST',
        body: JSON.stringify({
          roomId,
          targetUserId: opts.targetUserId,
          mode: opts.mode,
        }),
      }).catch(() => {});
    },
    [currentUser],
  );
  const [platformConfig, setPlatformConfig] = useState<PlatformConfigState | null>(null);
  const [videos, setVideos] = useState<VideoRecord[]>([]);
  const [feedRestricted, setFeedRestricted] = useState<{
    query: string;
    category: string | null;
    reason: string;
  } | null>(null);
  const [sponsoredPlacement, setSponsoredPlacement] = useState<{
    promotion: PromotionCampaignRecord;
    video: VideoRecord;
    label: string;
  } | null>(null);
  const [regionStatus, setRegionStatus] = useState<{
    countryCode: string;
    countryName: string;
    isProxyOrVpnAdvisory?: boolean;
    primaryNotice?: { feature: RegionFeatureKey; reason: string } | null;
  } | null>(null);
  const [previewAppearance, setPreviewAppearance] = useState<{
    theme: ThemeId;
    appearance: AppearanceSettings;
  } | null>(null);
  const [previewAppThemeId, setPreviewAppThemeId] = useState<string | null>(null);
  const [statuses, setStatuses] = useState<UserStatusStory[]>([]);
  const [feedTotalCount, setFeedTotalCount] = useState(0);
  const [feedHasMore, setFeedHasMore] = useState(false);
  const [loadingMoreFeed, setLoadingMoreFeed] = useState(false);
  const [sidebarMoreOpen, setSidebarMoreOpen] = useState(false);
  const [bootLoading, setBootLoading] = useState(true);
  const [bootError, setBootError] = useState<string | null>(null);
  const [myVideos, setMyVideos] = useState<VideoRecord[]>([]);
  videosRef.current = videos;
  myVideosRef.current = myVideos;
  const [viewingProfileId, setViewingProfileId] = useState<string | null>(null);
  const [replyToVideoForUpload, setReplyToVideoForUpload] = useState<VideoRecord | null>(null);
  const [momentsOpen, setMomentsOpen] = useState(false);
  const [createOverlayOpen, setCreateOverlayOpen] = useState(false);
  const [incomingUploadMedia, setIncomingUploadMedia] = useState<{
    file: File | null;
    filterId: string;
    soundTitle: string;
  } | null>(null);

  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [androidModalOpen, setAndroidModalOpen] = useState(false);
  const [safetyModalOpen, setSafetyModalOpen] = useState(false);
  const [safetyModalTab, setSafetyModalTab] = useState<'safety' | 'admin' | 'guidelines'>('safety');
  const [reportTarget, setReportTarget] = useState<{
    targetType: ReportTargetType;
    targetId: string;
    targetLabel: string;
    timestampSec?: number;
  } | null>(null);
  const [reportPrefill, setReportPrefill] = useState<ReportPrefillTarget | null>(null);
  const [levelUpEvent, setLevelUpEvent] = useState<LevelUpEvent | null>(null);
  const prevLevelRef = useRef<{ userId: string; level: number } | null>(null);

  const applyUserUpdate = useCallback((nextUser: PrivateAccountDetails | null) => {
    if (nextUser && nextUser.hopXp) {
      const nextLevel = nextUser.hopXp.level;
      const prev = prevLevelRef.current;
      if (prev && prev.userId === nextUser.id && nextLevel > prev.level) {
        setLevelUpEvent({
          previousLevel: prev.level,
          newLevel: nextLevel,
          xpTotal: nextUser.hopXp.xp,
          stageName: nextUser.hopEvolution?.stageName || undefined,
        });
      }
      prevLevelRef.current = { userId: nextUser.id, level: nextLevel };
    } else if (!nextUser) {
      prevLevelRef.current = null;
    }
    setCurrentUser(nextUser);
  }, []);

  const openReportPage = useCallback((target?: ReportPrefillTarget) => {
    setSoundLibraryOpen(false);
    setReportPrefill(target || null);
    setActiveTab('report');
  }, []);

  const refreshAuth = useCallback(async (): Promise<PrivateAccountDetails | null> => {
    try {
      const res = await apiRequest<{
        user: PrivateAccountDetails | null;
        sessionToken?: string;
        publicAppUrl?: string;
        config?: PlatformConfigState;
      }>('/api/auth/me');
      if (res.sessionToken) {
        setStoredSessionToken(res.sessionToken);
      }
      if (res.user === null) {
        setStoredSessionToken(null);
      }
      applyUserUpdate(res.user);
      setPreviewAppearance(null);
      if (res.config) setPlatformConfig(res.config);
      const remembered = rememberLivePublicOrigin();
      const serverConfigured = res.config?.publicAppUrl || res.publicAppUrl || null;
      if (remembered) {
        setPublicShareOrigin(remembered);
      } else if (serverConfigured) {
        setPublicShareOrigin(serverConfigured);
      }
      setBootError(null);
      return res.user;
    } catch (err) {
      setBootError(err instanceof Error ? err.message : 'Unable to reach HopPic services.');
      return null;
    }
  }, []);

  useEffect(() => {
    const handleNativeAuth = async (event: Event) => {
      const custom = event as CustomEvent<{ sessionToken?: string | null; error?: string | null }>;
      const sessionToken = custom.detail?.sessionToken;
      if (typeof sessionToken === 'string' && /^[A-Za-z0-9._-]{10,512}$/.test(sessionToken)) {
        setStoredSessionToken(sessionToken);
        const user = await refreshAuth();
        if (user) {
          setAuthModalOpen(false);
        }
      } else if (custom.detail?.error) {
        setAuthModalOpen(true);
      }
    };
    window.addEventListener('hoppic-native-auth', handleNativeAuth as EventListener);
    return () => {
      window.removeEventListener('hoppic-native-auth', handleNativeAuth as EventListener);
    };
  }, [refreshAuth]);

  const refreshStatuses = useCallback(async () => {
    try {
      const res = await apiRequest<{ statuses: UserStatusStory[] }>('/api/statuses');
      setStatuses(Array.isArray(res.statuses) ? res.statuses : []);
    } catch {
      // ignore transient status fetch error
    }
  }, []);

  const refreshRegionStatus = useCallback(async () => {
    try {
      const res = await apiRequest<{
        countryCode: string;
        countryName: string;
        isProxyOrVpnAdvisory?: boolean;
        primaryNotice?: { feature: RegionFeatureKey; reason: string } | null;
      }>('/api/region/status');
      setRegionStatus(res);
    } catch {
      // ignore transient region fetch error
    }
  }, []);

  const refreshUpdates = useCallback(async () => {
    try {
      const res = await apiRequest<{
        updates: PlatformUpdateAnnouncement[];
        currentPolicyVersion: string;
        latestUpdateVersion: string;
        hasUnacknowledged: boolean;
        needsPolicyReview: boolean;
      }>('/api/updates');
      setUpdatesState(res);
    } catch {
      // ignore transient updates fetch error
    }
  }, []);

  function buildFeedParams(
    tab: 'for_you' | 'following' | 'trending',
    q: string,
    topic: DiscoveryTopic | 'All',
    limit: number,
    offset: number,
  ): URLSearchParams {
    const params = new URLSearchParams({
      tab,
      q,
      limit: String(limit),
      offset: String(offset),
    });
    if (topic && topic !== 'All') {
      params.set('topic', topic);
    }
    // Only send browser-local Not Interested exclusions when signed out (guest mode).
    // Signed-in users store preferences per account on the server so switching accounts
    // never carries hidden videos across profiles.
    if (!currentUser) {
      const guestHiddenIds = readStoredList(NOT_INTERESTED_IDS_KEY);
      const guestDemotedTags = readStoredList(NOT_INTERESTED_TAGS_KEY);
      if (guestHiddenIds.length > 0) params.set('excludeIds', guestHiddenIds.join(','));
      if (guestDemotedTags.length > 0) params.set('deprioritizeTags', guestDemotedTags.join(','));
    }
    if (offset === 0 && !q && tab === 'for_you' && (!topic || topic === 'All')) {
      try {
        const deepVideo =
          pinnedFeedVideoIdRef.current || new URLSearchParams(window.location.search).get('video');
        if (deepVideo) params.set('videoId', deepVideo);
      } catch {
        // ignore URL parse error
      }
    }
    return params;
  }

  async function refreshFeed(
    tab = feedTab,
    q = searchQuery,
    topic: DiscoveryTopic | 'All' = feedTopic,
  ) {
    try {
      const params = buildFeedParams(tab, q, topic, 40, 0);
      const res = await apiRequest<{
        videos: VideoRecord[];
        totalCount?: number;
        hasMore?: boolean;
        restricted?: boolean;
        restrictionCategory?: string | null;
        restrictionReason?: string;
        sponsoredPlacement?: {
          promotion: PromotionCampaignRecord;
          video: VideoRecord;
          label: string;
        } | null;
      }>(`/api/feed?${params.toString()}`);
      if (res.restricted) {
        setFeedRestricted({
          query: q,
          category: res.restrictionCategory ?? null,
          reason: res.restrictionReason || 'This search violates HopPic search safety rules.',
        });
        setVideos([]);
        setSponsoredPlacement(null);
        setFeedTotalCount(0);
        setFeedHasMore(false);
      } else {
        setFeedRestricted(null);
        const incoming = Array.isArray(res.videos) ? res.videos : [];
        const merged = mergePinnedVideoIntoFeed(
          incoming,
          pinnedFeedVideoRef.current,
          pinnedFeedVideoIdRef.current,
        );
        setVideos(merged);
        setSponsoredPlacement(res.sponsoredPlacement ?? null);
        setFeedTotalCount(typeof res.totalCount === 'number' ? res.totalCount : merged.length);
        setFeedHasMore(Boolean(res.hasMore));
      }
      setBootError(null);
    } catch (err) {
      setBootError(err instanceof Error ? err.message : 'Unable to load the video feed.');
    } finally {
      setBootLoading(false);
    }
  }

  function clearGuestHiddenLocalStorage() {
    try {
      window.localStorage.removeItem(NOT_INTERESTED_IDS_KEY);
      window.localStorage.removeItem(NOT_INTERESTED_TAGS_KEY);
    } catch {
      // ignore storage errors
    }
  }

  async function handleUndoNotInterested(video: VideoRecord) {
    try {
      const ids = readStoredList(NOT_INTERESTED_IDS_KEY).filter((id) => id !== video.id);
      window.localStorage.setItem(NOT_INTERESTED_IDS_KEY, JSON.stringify(ids));
      if (video.hashtags?.length) {
        const tagSet = new Set(video.hashtags.map((t) => t.toLowerCase()));
        const tags = readStoredList(NOT_INTERESTED_TAGS_KEY).filter((t) => !tagSet.has(t.toLowerCase()));
        window.localStorage.setItem(NOT_INTERESTED_TAGS_KEY, JSON.stringify(tags));
      }
    } catch {
      // ignore storage errors
    }
    if (currentUser) {
      try {
        const res = await apiRequest<{ user?: PrivateAccountDetails }>(
          `/api/videos/${video.id}/not-interested`,
          { method: 'DELETE' },
        );
        if (res.user) setCurrentUser(res.user);
      } catch {
        // still re-add video locally
      }
    }
    setVideos((prev) => (prev.some((v) => v.id === video.id) ? prev : [video, ...prev]));
  }

  async function handleRestoreAllHiddenVideos() {
    clearGuestHiddenLocalStorage();
    if (currentUser) {
      try {
        const res = await apiRequest<{ user?: PrivateAccountDetails }>(
          '/api/profile/clear-recommendations',
          { method: 'POST' },
        );
        if (res.user) setCurrentUser(res.user);
      } catch {
        // still refresh feed after clearing localStorage
      }
    }
    await refreshFeed(feedTab, searchQuery, feedTopic);
  }

  async function loadMoreFeed() {
    if (loadingMoreFeed || !feedHasMore || feedRestricted) return;
    setLoadingMoreFeed(true);
    try {
      const params = buildFeedParams(feedTab, searchQuery, feedTopic, 40, videos.length);
      const res = await apiRequest<{
        videos: VideoRecord[];
        totalCount?: number;
        hasMore?: boolean;
      }>(`/api/feed?${params.toString()}`);
      setVideos((prev) => {
        const seen = new Set(prev.map((v) => v.id));
        const additions = res.videos.filter((v) => !seen.has(v.id));
        return additions.length > 0 ? [...prev, ...additions] : prev;
      });
      if (typeof res.totalCount === 'number') setFeedTotalCount(res.totalCount);
      setFeedHasMore(Boolean(res.hasMore));
    } catch {
      // ignore transient pagination errors without wiping active videos
    } finally {
      setLoadingMoreFeed(false);
    }
  }

  const refreshMyVideos = useCallback(async (userId: string | undefined) => {
    if (!userId) {
      setMyVideos([]);
      return;
    }
    try {
      const res = await apiRequest<{ videos: VideoRecord[] }>('/api/videos/mine');
      setMyVideos(res.videos);
    } catch {
      // fallback silently
    }
  }, []);

  useEffect(() => {
    void refreshAuth();
    void refreshStatuses();
    try {
      const qs = new URLSearchParams(window.location.search);
      const creatorId = qs.get('creator');
      const soundTitle = qs.get('sound');
      const threadId = qs.get('thread');
      const liveId = qs.get('live');
      if (liveId) {
        setInitialLiveStreamId(liveId);
        setActiveTab('live');
      } else if (threadId) {
        setInboxThreadId(threadId);
        setActiveTab('inbox');
      } else if (creatorId) {
        setViewingProfileId(creatorId);
        setActiveTab('profile');
      } else if (soundTitle) {
        setSoundLibraryTargetTitle(soundTitle);
        setSoundLibraryOpen(true);
      }
    } catch {
      // ignore deep link parse error
    }
  }, [refreshAuth, refreshStatuses]);

  useEffect(() => {
    if (activeTab !== 'inbox' && mobileInConversation) {
      setMobileInConversation(false);
    }
  }, [activeTab, mobileInConversation]);

  useEffect(() => {
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  useEffect(() => {
    void refreshRegionStatus();
    void refreshUpdates();
  }, [refreshRegionStatus, refreshUpdates, currentUser?.id, currentUser?.countryOverride]);

  // Sync Google / Bing Search Console verification meta tags dynamically into <head>
  useEffect(() => {
    let cancelled = false;
    apiRequest<{
      publicAppUrl: string | null;
      googleSiteVerification: string | null;
      bingSiteVerification: string | null;
    }>('/api/seo/meta')
      .then((seo) => {
        if (cancelled) return;
        const upsertMeta = (name: string, content: string | null) => {
          const existing = document.head.querySelector(`meta[name="${name}"]`);
          if (!content) return;
          if (existing) {
            existing.setAttribute('content', content);
          } else {
            const el = document.createElement('meta');
            el.setAttribute('name', name);
            el.setAttribute('content', content);
            document.head.appendChild(el);
          }
        };
        upsertMeta('google-site-verification', seo.googleSiteVerification);
        upsertMeta('msvalidate.01', seo.bingSiteVerification);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    void refreshFeed(feedTab, searchQuery, feedTopic);
  }, [feedTab, searchQuery, feedTopic, currentUser?.id]);

  useEffect(() => {
    void refreshMyVideos(currentUser?.id);
  }, [currentUser?.id, refreshMyVideos]);

  // Keep online session heartbeat alive every 60s and sync when returning from another tab or backgrounded browser
  useEffect(() => {
    let lastCheck = Date.now();
    const syncSession = () => {
      const now = Date.now();
      if (now - lastCheck < 25_000) return;
      lastCheck = now;
      if (currentUser?.id) {
        apiRequest('/api/auth/heartbeat', { method: 'POST' }).catch(() => {});
      } else if (getStoredSessionToken()) {
        void refreshAuth();
      }
    };

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') syncSession();
    };
    window.addEventListener('focus', syncSession);
    document.addEventListener('visibilitychange', handleVisibility);

    const interval = currentUser?.id
      ? window.setInterval(() => {
          apiRequest('/api/auth/heartbeat', { method: 'POST' }).catch(() => {});
        }, 60_000)
      : null;

    return () => {
      window.removeEventListener('focus', syncSession);
      document.removeEventListener('visibilitychange', handleVisibility);
      if (interval !== null) window.clearInterval(interval);
    };
  }, [currentUser?.id, refreshAuth]);

  const activeTheme: ThemeId = normalizeThemeId(currentUser?.profileTheme || guestTheme);
  const activeTextSize: TextSizeId = normalizeTextSizeId(currentUser?.profileTextSize || guestTextSize);
  const effectiveTheme: ThemeId = previewAppearance?.theme || activeTheme;
  const effectiveAppearance: AppearanceSettings | null =
    previewAppearance?.appearance || currentUser?.appearance || null;

  const effectiveAppThemeId: string | null =
    previewAppThemeId ?? currentUser?.equippedAppThemeId ?? null;

  useEffect(() => {
    applyThemeToDocument(
      effectiveTheme,
      currentUser?.profileFont || 'system',
      activeTextSize,
      Boolean(currentUser?.reducedMotion),
      effectiveAppearance,
      effectiveAppThemeId,
    );
  }, [
    effectiveTheme,
    activeTextSize,
    currentUser?.profileFont,
    currentUser?.reducedMotion,
    effectiveAppearance,
    effectiveAppThemeId,
  ]);

  // Apply / remove site-wide Christmas Update class
  useEffect(() => {
    const root = document.documentElement;
    if (christmasModeEnabled) {
      root.classList.add('hp-christmas-active');
    } else {
      root.classList.remove('hp-christmas-active');
    }
    return () => {
      root.classList.remove('hp-christmas-active');
    };
  }, [christmasModeEnabled]);

  // Poll public live platform state (Christmas toggle + active staff announcement)
  useEffect(() => {
    let cancelled = false;
    const syncLiveState = async () => {
      try {
        const res = await apiRequest<{
          christmasModeEnabled?: boolean;
          liveAnnouncement?: NonNullable<import('./shared/types').PlatformConfigState['liveAnnouncement']> | null;
        }>('/api/platform/live-state');
        if (cancelled) return;
        setChristmasModeEnabled(Boolean(res.christmasModeEnabled));
        setLiveAnnouncement(filterActiveLiveAnnouncement(res.liveAnnouncement || null));
      } catch {
        // non-fatal background sync
      }
    };
    void syncLiveState();
    const timer = window.setInterval(() => void syncLiveState(), 30_000);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, []);

  // Real-time SSE stream for instant likes, messages, Christmas toggle, and staff announcements
  useEffect(() => {
    if (!currentUser?.id || typeof EventSource === 'undefined') return;
    const token = getStoredSessionToken();
    const sseUrl = token
      ? `/api/realtime/stream?token=${encodeURIComponent(token)}`
      : '/api/realtime/stream';
    const sse = new EventSource(sseUrl);

    sse.onmessage = (event) => {
      try {
        const msg = JSON.parse(event.data) as {
          type?: string;
          payload?: Record<string, unknown>;
        };
        if (msg.type === 'platform_config' && msg.payload) {
          if (typeof msg.payload.christmasModeEnabled === 'boolean') {
            setChristmasModeEnabled(msg.payload.christmasModeEnabled);
          }
        } else if (msg.type === 'staff_announcement' && msg.payload) {
          const ann = msg.payload.announcement as
            | NonNullable<import('./shared/types').PlatformConfigState['liveAnnouncement']>
            | null;
          setLiveAnnouncement(filterActiveLiveAnnouncement(ann || null));
        } else if (msg.type === 'like_received' && msg.payload) {
          const likerUsername = String(msg.payload.likerUsername || 'someone');
          const videoTitle = String(msg.payload.videoTitle || 'your video');
          const videoId = msg.payload.videoId ? String(msg.payload.videoId) : undefined;
          pushLiveToast({
            kind: 'like',
            title: `@${likerUsername} liked your video`,
            body: videoTitle,
            actionTab: videoId ? 'home' : 'profile',
            videoId,
          });
        } else if (msg.type === 'chat_message' && msg.payload) {
          const rawMsg = msg.payload.message as
            | { senderId?: string; senderUsername?: string; body?: string; text?: string }
            | undefined;
          if (!rawMsg || rawMsg.senderId === currentUser.id) return;
          if (activeTabRef.current === 'inbox') return;
          const sender = rawMsg.senderUsername || String(msg.payload.senderUsername || 'someone');
          const text = rawMsg.body || rawMsg.text || 'Sent you a message';
          pushLiveToast({
            kind: 'message',
            title: `New message from @${sender}`,
            body: text,
            actionTab: 'inbox',
          });
        } else if (
          (msg.type === 'call_signal' ||
            msg.type === 'call_end' ||
            msg.type === 'voice_room_update') &&
          msg.payload
        ) {
          if (msg.type === 'call_end') {
            cancelNativeIncomingCallNotification();
            setIncomingInvite((inv) =>
              inv && inv.roomId === String(msg.payload?.roomId || '') ? null : inv,
            );
          }
          for (const handler of callSignalHandlersRef.current) {
            handler({ type: msg.type, payload: msg.payload });
          }
        } else if (msg.type === 'call_invite' && msg.payload) {
          const p = msg.payload;
          if (String(p.fromUserId || '') && String(p.fromUserId) !== currentUser.id) {
            const roomId = String(p.roomId || '');
            const mode: 'audio' | 'video' = p.mode === 'video' ? 'video' : 'audio';
            const callerName = String(p.fromDisplayName || p.fromUsername || 'Friend');
            setIncomingInvite({
              roomId,
              mode,
              fromUserId: String(p.fromUserId),
              fromUsername: String(p.fromUsername || 'friend'),
              fromDisplayName: callerName,
              fromAvatarUrl: String(p.fromAvatarUrl || ''),
            });
            showNativeIncomingCallNotification(roomId, callerName, mode);
            showHopPicLocalNotification(
              `Incoming ${mode === 'video' ? 'Video' : 'Voice'} Call`,
              `${callerName} is calling you on HopPic.`,
            );
          }
        }
      } catch {
        // ignore malformed SSE packets
      }
    };

    return () => {
      sse.close();
    };
  }, [currentUser?.id, pushLiveToast]);

  // One-time 2026 Wrapped prompt for eligible accounts (>= 7 days old) only
  useEffect(() => {
    if (!currentUser?.id) {
      wrappedPromptCheckedRef.current = null;
      setWrappedPromptOpen(false);
      return;
    }
    if (wrappedPromptCheckedRef.current === currentUser.id) return;
    wrappedPromptCheckedRef.current = currentUser.id;
    if (!currentUser.wrappedEligible) return;
    if (currentUser.wrappedDecision2026) return;
    const key = `hoppic_wrapped_2026_prompted_${currentUser.id}`;
    try {
      if (window.localStorage.getItem(key) === '1') return;
    } catch {
      // continue if localStorage blocked
    }
    setWrappedPromptOpen(true);
  }, [currentUser?.id, currentUser?.wrappedEligible, currentUser?.wrappedDecision2026]);

  // Poll unread notification + DM badge count
  useEffect(() => {
    if (!currentUser?.id) {
      setUnreadCount(0);
      return;
    }
    let cancelled = false;
    const fetchUnread = async () => {
      try {
        const res = await apiRequest<{ unreadCount: number }>('/api/notifications/unread-count');
        if (!cancelled) setUnreadCount(Math.max(0, Number(res.unreadCount) || 0));
      } catch {
        // ignore transient error
      }
    };
    void fetchUnread();
    const timer = window.setInterval(() => void fetchUnread(), 30_000);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [currentUser?.id, activeTab]);

  async function setThemeChoice(nextTheme: ThemeId) {
    setGuestTheme(nextTheme);
    try {
      window.localStorage.setItem(THEME_PREF_KEY, nextTheme);
    } catch {
      // ignore storage failure
    }
    if (currentUser) {
      try {
        const res = await apiRequest<{ user: PrivateAccountDetails }>('/api/profile', {
          method: 'PATCH',
          body: JSON.stringify({ profileTheme: nextTheme }),
        });
        setCurrentUser(res.user);
      } catch {
        // fallback already applied to document via guestTheme
      }
    }
  }

  async function setTextSizeChoice(nextSize: TextSizeId) {
    setGuestTextSize(nextSize);
    try {
      window.localStorage.setItem(TEXT_SIZE_PREF_KEY, nextSize);
    } catch {
      // ignore storage failure
    }
    if (currentUser) {
      try {
        const res = await apiRequest<{ user: PrivateAccountDetails }>('/api/profile', {
          method: 'PATCH',
          body: JSON.stringify({ profileTextSize: nextSize }),
        });
        setCurrentUser(res.user);
      } catch {
        // fallback already applied to document via guestTextSize
      }
    }
  }

  function toggleThemeQuick() {
    const order: ThemeId[] = ['charcoal', 'white', 'forest', 'sapphire'];
    const idx = order.indexOf(activeTheme);
    const nextTheme = order[(idx + 1) % order.length];
    void setThemeChoice(nextTheme);
  }

  function handleVideoUpdated(updated: VideoRecord) {
    setVideos((prev) => prev.map((v) => (v.id === updated.id ? updated : v)));
    setMyVideos((prev) => prev.map((v) => (v.id === updated.id ? updated : v)));
  }

  function handleVideoCreated(created: VideoRecord) {
    setVideos((prev) => [created, ...prev]);
    setFeedTotalCount((n) => n + 1);
    setMyVideos((prev) => [created, ...prev]);
    setSelectedFeedVideoId(created.id);
    setActiveTab('home');
  }

  function handleVideoDeleted(videoId: string) {
    setVideos((prev) => prev.filter((v) => v.id !== videoId));
    setMyVideos((prev) => prev.filter((v) => v.id !== videoId));
    setFeedTotalCount((n) => Math.max(0, n - 1));
  }

  function openVideoInFeed(videoId: string) {
    const trimmedId = (videoId || '').trim();
    if (!trimmedId) return;
    const seq = ++openVideoSeqRef.current;
    setSoundLibraryOpen(false);
    setFeedRestricted(null);
    pinnedFeedVideoIdRef.current = trimmedId;
    setSelectedFeedVideoId(trimmedId);
    setActiveTab('home');

    const loadedMatch = videosRef.current.find((v) => v.id === trimmedId);
    if (loadedMatch) {
      pinnedFeedVideoRef.current = loadedMatch;
      setOpeningVideoId(null);
      setVideos((prev) => prependOrMoveVideo(prev, loadedMatch));
      setFeedJumpSeq((n) => n + 1);
      return;
    }

    const mineMatch = myVideosRef.current.find((v) => v.id === trimmedId);
    if (mineMatch) {
      pinnedFeedVideoRef.current = mineMatch;
      setOpeningVideoId(null);
      setVideos((prev) => prependOrMoveVideo(prev, mineMatch));
      setFeedJumpSeq((n) => n + 1);
      return;
    }

    pinnedFeedVideoRef.current = null;
    setOpeningVideoId(trimmedId);
    apiRequest<{ video: VideoRecord }>(`/api/videos/${encodeURIComponent(trimmedId)}`)
      .then((res) => {
        if (openVideoSeqRef.current !== seq || !res?.video) return;
        pinnedFeedVideoRef.current = res.video;
        pinnedFeedVideoIdRef.current = res.video.id;
        setVideos((prev) => prependOrMoveVideo(prev, res.video));
        setSelectedFeedVideoId(res.video.id);
        setFeedJumpSeq((n) => n + 1);
        setOpeningVideoId(null);
      })
      .catch((err) => {
        if (openVideoSeqRef.current !== seq) return;
        setOpeningVideoId(null);
        pinnedFeedVideoRef.current = null;
        pinnedFeedVideoIdRef.current = null;
        setSelectedFeedVideoId(null);
        setLiveToasts((prev) => [
          ...prev.slice(-3),
          {
            id: `toast_vid_err_${Date.now()}`,
            kind: 'info',
            title: 'Video unavailable',
            body: err instanceof Error ? err.message : 'This video may have been removed or restricted.',
            createdAt: Date.now(),
          },
        ]);
      });
  }

  // Fallback for ?video=<id> deep links that aren't in the initial feed page
  useEffect(() => {
    if (bootLoading || !selectedFeedVideoId) return;
    if (openingVideoId === selectedFeedVideoId) return;
    if (videos.some((v) => v.id === selectedFeedVideoId)) return;
    const seq = ++openVideoSeqRef.current;
    pinnedFeedVideoIdRef.current = selectedFeedVideoId;
    setOpeningVideoId(selectedFeedVideoId);
    apiRequest<{ video: VideoRecord }>(`/api/videos/${encodeURIComponent(selectedFeedVideoId)}`)
      .then((res) => {
        if (openVideoSeqRef.current !== seq || !res?.video) return;
        pinnedFeedVideoRef.current = res.video;
        setVideos((prev) => prependOrMoveVideo(prev, res.video));
        setFeedJumpSeq((n) => n + 1);
        setOpeningVideoId(null);
      })
      .catch(() => {
        if (openVideoSeqRef.current !== seq) return;
        setOpeningVideoId(null);
        pinnedFeedVideoRef.current = null;
        pinnedFeedVideoIdRef.current = null;
        setSelectedFeedVideoId(null);
      });
  }, [bootLoading, selectedFeedVideoId, openingVideoId, videos]);

  function openSoundLibrary(soundTitle: string) {
    setSoundLibraryTargetTitle(soundTitle);
    setSoundLibraryOpen(true);
  }

  async function openDirectChat(target: {
    userId: string;
    username?: string;
    displayName?: string;
  }) {
    if (!currentUser) {
      setAuthModalOpen(true);
      return;
    }
    try {
      const res = await apiRequest<{ thread: { id: string } }>('/api/inbox/threads', {
        method: 'POST',
        body: JSON.stringify({ userId: target.userId }),
      });
      setSoundLibraryOpen(false);
      setInboxThreadId(res.thread.id);
      setActiveTab('inbox');
    } catch (err) {
      setBootError(err instanceof Error ? err.message : 'Unable to open conversation.');
    }
  }

  const handleUpdateCommentHeight = async (nextHeight: CommentPanelHeightMode) => {
    if (!currentUser) return;
    try {
      const res = await apiRequest<{ user: PrivateAccountDetails }>('/api/appearance', {
        method: 'PATCH',
        body: JSON.stringify({ commentPanelHeight: nextHeight }),
      });
      setCurrentUser(res.user);
      setPreviewAppearance(null);
    } catch {
      // keep local panel height
    }
  };

  const canSeeStaff = Boolean(currentUser && hasStaffConsoleAccess(currentUser.role, currentUser.teams));
  const canSeeDevStation = Boolean(currentUser && canTeamManageEngineering(currentUser.role, currentUser.teams));

  const unreadBadge = unreadCount > 0 ? (unreadCount > 99 ? '99+' : String(unreadCount)) : undefined;

  const mobileNavItems: Array<{ id: PrimaryTab; label: string; icon: typeof Home; badge?: string }> = [
    { id: 'home', label: 'Home', icon: Home },
    { id: 'communities', label: 'Groups', icon: Hash },
    { id: 'upload', label: 'Create', icon: PlusSquare },
    { id: 'inbox', label: 'Inbox', icon: Inbox, badge: unreadBadge },
    { id: 'profile', label: 'Profile', icon: User },
  ];

  const desktopPrimaryItems: Array<{
    id: PrimaryTab;
    label: string;
    icon: typeof Home;
    badge?: string;
    badgeTone?: 'alert' | 'coin';
  }> = [
    { id: 'home', label: 'Home', icon: Home },
    { id: 'discover', label: 'Discover', icon: Search },
    { id: 'communities', label: 'Communities', icon: Hash },
    { id: 'inbox', label: 'Inbox', icon: Inbox, badge: unreadBadge, badgeTone: 'alert' },
    { id: 'pulse', label: 'Pulse', icon: Sparkles },
    { id: 'live', label: 'LIVE', icon: Radio },
    { id: 'profile', label: 'Profile', icon: User },
  ];

  const desktopSecondaryItems: Array<{ id: PrimaryTab; label: string; icon: typeof Home }> = [
    { id: 'friends', label: 'Friends', icon: Users },
    { id: 'store', label: 'HopStore', icon: ShoppingBag },
    { id: 'settings', label: 'Settings', icon: Settings },
    ...(canSeeStaff ? [{ id: 'staff' as PrimaryTab, label: 'Staff Dashboard', icon: Shield }] : []),
  ];

  const desktopMoreItems: Array<{ id: PrimaryTab; label: string; icon: typeof Home }> = [
    { id: 'challenges', label: 'HopChallenges', icon: Trophy },
    { id: 'quests', label: 'Daily Quests', icon: ListChecks },
    { id: 'leaderboard', label: 'Leaderboards', icon: Award },
    { id: 'pets', label: 'HopPets', icon: PawPrint },
    { id: 'ai', label: 'HopPic AI', icon: Sparkles },
    ...(canSeeDevStation ? [{ id: 'dev-station' as PrimaryTab, label: 'Dev Station', icon: Code2 }] : []),
    { id: 'appearance', label: 'Appearance Studio', icon: Layers },
    { id: 'promote', label: 'HopPic Promote', icon: Megaphone },
    { id: 'report', label: 'Report & Safety', icon: ShieldAlert },
    { id: 'standing', label: 'Account Standing', icon: Scale },
    { id: 'support', label: 'Support Centre', icon: HeartHandshake },
    { id: 'staff-apply', label: 'Apply for Staff', icon: UserPlus },
    { id: 'legal', label: 'Legal & Policies', icon: FileText },
  ];

  const isMoreTabActive = desktopMoreItems.some((item) => !soundLibraryOpen && activeTab === item.id);
  const hasUnreadUpdates = Boolean(
    updatesState &&
      (currentUser
        ? updatesState.hasUnacknowledged
        : updatesState.latestUpdateVersion !== guestDismissedUpdateVer),
  );

  return (
    <div className="hp-app-shell fixed inset-0 flex w-full flex-col lg:flex-row overflow-hidden bg-[var(--hp-bg)] text-[var(--hp-text)]">
      {/* DESKTOP LEFT SIDEBAR NAVIGATION — Deep Smoked Glass */}
      <aside className="hp-glass-chrome hidden lg:flex w-[228px] shrink-0 flex-col border-r border-[var(--hp-glass-border)] px-3 py-4">
        <button
          type="button"
          onClick={() => {
            setSoundLibraryOpen(false);
            setActiveTab('home');
          }}
          className="mb-5 flex shrink-0 items-center px-2 text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--hp-accent)] rounded-lg"
          aria-label="HopPic Home"
        >
          <HopPicLogo size="sm" showWordmark variant="badge" />
        </button>

        <nav aria-label="Primary navigation" className="min-h-0 flex-1 overflow-y-auto no-scrollbar space-y-0.5 pr-0.5">
          {desktopPrimaryItems.map((item) => {
            const Icon = item.icon;
            const active = !soundLibraryOpen && activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setSoundLibraryOpen(false);
                  if (item.id === 'profile') setViewingProfileId(null);
                  setActiveTab(item.id);
                }}
                className={`group flex h-10 w-full items-center justify-between gap-2 rounded-xl px-2.5 text-[14px] transition-all whitespace-nowrap ${
                  active
                    ? 'hp-glass-active-nav text-[var(--hp-text)] font-semibold'
                    : 'border border-transparent text-[var(--hp-muted)] font-medium hover:bg-white/[0.06] hover:text-[var(--hp-text)]'
                }`}
              >
                <span className="flex min-w-0 items-center gap-3">
                  <Icon className={`h-[18px] w-[18px] shrink-0 ${active ? 'text-[var(--hp-text)]' : 'text-[var(--hp-muted)] group-hover:text-[var(--hp-text)]'}`} />
                  <span className="truncate">{item.label}</span>
                </span>
                {item.badge && (
                  <span className="shrink-0 rounded-full bg-rose-500 px-1.5 py-0.5 font-mono-nums text-[10px] font-bold text-white leading-none shadow-sm">
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}

          <div className="py-3 px-0.5">
            <button
              type="button"
              onClick={() => {
                setSoundLibraryOpen(false);
                setCreateOverlayOpen(true);
              }}
              className="flex h-10 w-full items-center justify-center gap-2 rounded-xl bg-[var(--hp-accent)] px-4 text-[13px] font-semibold text-[var(--hp-accent-text)] shadow-[0_6px_20px_rgba(0,0,0,0.32),inset_0_1px_0_rgba(255,255,255,0.65)] transition-all hover:opacity-92 active:scale-[0.98]"
            >
              <PlusSquare className="h-4 w-4 shrink-0" />
              <span>Create</span>
            </button>
          </div>

          <div className="border-t border-[var(--hp-border)] pt-2.5 space-y-0.5">
            {desktopSecondaryItems.map((item) => {
              const Icon = item.icon;
              const active = !soundLibraryOpen && activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setSoundLibraryOpen(false);
                    setActiveTab(item.id);
                  }}
                  className={`group flex h-9 w-full items-center gap-3 rounded-xl px-2.5 text-[13px] transition-all whitespace-nowrap ${
                    active
                      ? 'hp-glass-active-nav text-[var(--hp-text)] font-semibold'
                      : 'border border-transparent text-[var(--hp-muted)] font-medium hover:bg-white/[0.06] hover:text-[var(--hp-text)]'
                  }`}
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  <span className="truncate">{item.label}</span>
                </button>
              );
            })}

            <button
              type="button"
              onClick={() => setSidebarMoreOpen((v) => !v)}
              aria-expanded={sidebarMoreOpen || isMoreTabActive}
              className={`flex h-9 w-full items-center justify-between gap-2 rounded-xl px-2.5 text-[13px] font-medium transition-colors whitespace-nowrap ${
                isMoreTabActive
                  ? 'text-[var(--hp-text)] font-semibold'
                  : 'text-[var(--hp-muted)] hover:bg-[var(--hp-surface-2)]/60 hover:text-[var(--hp-text)]'
              }`}
            >
              <span>More</span>
              {sidebarMoreOpen || isMoreTabActive ? (
                <ChevronUp className="h-4 w-4 shrink-0" />
              ) : (
                <ChevronDown className="h-4 w-4 shrink-0" />
              )}
            </button>

            {(sidebarMoreOpen || isMoreTabActive) && (
              <div className="space-y-0.5 pb-1 pl-1">
                {desktopMoreItems.map((item) => {
                  const Icon = item.icon;
                  const active = !soundLibraryOpen && activeTab === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        setSoundLibraryOpen(false);
                        setActiveTab(item.id);
                      }}
                      className={`flex h-8 w-full items-center gap-2.5 rounded-lg px-2.5 text-xs font-medium transition-all whitespace-nowrap ${
                        active
                          ? 'hp-glass-active-nav text-[var(--hp-text)] font-semibold'
                          : 'border border-transparent text-[var(--hp-muted)] hover:bg-white/[0.05] hover:text-[var(--hp-text)]'
                      }`}
                    >
                      <Icon className="h-3.5 w-3.5 shrink-0" />
                      <span className="truncate">{item.label}</span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </nav>

        <div className="mt-2 shrink-0 space-y-2.5 border-t border-[var(--hp-border)] pt-3">
          {currentUser && (
            <button
              type="button"
              onClick={() => {
                setSoundLibraryOpen(false);
                setActiveTab('store');
              }}
              className="flex w-full items-center justify-between rounded-lg px-2 py-1 text-xs text-[var(--hp-muted)] hover:bg-[var(--hp-surface-2)]/60 hover:text-[var(--hp-text)]"
            >
              <span className="inline-flex items-center gap-2">
                <Coins className="h-3.5 w-3.5 text-amber-400" />
                <span>HopCoins</span>
              </span>
              <span className="font-mono-nums font-semibold text-[var(--hp-text)]">
                {formatHopCoins(currentUser.hopCoins)}
              </span>
            </button>
          )}

          <div className="flex items-center justify-between gap-1 px-0.5">
            <button
              type="button"
              onClick={toggleThemeQuick}
              aria-label={`Cycle theme (current: ${activeTheme})`}
              title={`Theme: ${activeTheme === 'charcoal' ? 'Graphite & White' : activeTheme === 'white' ? 'White' : activeTheme === 'forest' ? 'Forest' : 'Sapphire'}`}
              className="flex h-9 w-9 items-center justify-center rounded-lg text-[var(--hp-muted)] hover:bg-[var(--hp-surface-2)] hover:text-[var(--hp-text)]"
            >
              {activeTheme === 'white' ? (
                <Sun className="h-4 w-4" />
              ) : activeTheme === 'forest' ? (
                <Trees className="h-4 w-4" />
              ) : (
                <Moon className="h-4 w-4" />
              )}
            </button>
            <button
              type="button"
              onClick={() => setAndroidModalOpen(true)}
              aria-label="Get Android & iOS App"
              title="Get Android & iOS App"
              className="flex h-9 w-9 items-center justify-center rounded-lg text-[var(--hp-muted)] hover:bg-[var(--hp-surface-2)] hover:text-[var(--hp-text)]"
            >
              <Smartphone className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => setUpdatesOpen(true)}
              aria-label="Updates & Policies"
              title="Updates & Policies"
              className="relative flex h-9 w-9 items-center justify-center rounded-lg text-[var(--hp-muted)] hover:bg-[var(--hp-surface-2)] hover:text-[var(--hp-text)]"
            >
              <BellRing className="h-4 w-4" />
              {hasUnreadUpdates && (
                <span className="absolute right-2 top-2 h-1.5 w-1.5 rounded-full bg-[var(--hp-text)]" />
              )}
            </button>
            <button
              type="button"
              onClick={() => {
                setSafetyModalTab('guidelines');
                setSafetyModalOpen(true);
              }}
              aria-label="Safety & Guidelines"
              title="Safety & Guidelines"
              className="flex h-9 w-9 items-center justify-center rounded-lg text-[var(--hp-muted)] hover:bg-[var(--hp-surface-2)] hover:text-[var(--hp-text)]"
            >
              <ShieldCheck className="h-4 w-4" />
            </button>
          </div>

          {currentUser ? (
            <button
              type="button"
              onClick={() => {
                setSoundLibraryOpen(false);
                setViewingProfileId(null);
                setActiveTab('profile');
              }}
              className="hp-glass-btn flex min-h-[42px] w-full items-center justify-between gap-2 rounded-xl border px-3 text-left text-xs transition"
            >
              <div className="min-w-0">
                <div className="truncate font-semibold text-[var(--hp-text)]">@{currentUser.username}</div>
                <div className="truncate text-[11px] text-[var(--hp-muted)]">{formatRoleLabel(currentUser.role)}</div>
              </div>
              <User className="h-4 w-4 shrink-0 text-[var(--hp-muted)]" />
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setAuthModalOpen(true)}
              className="hp-glass-btn min-h-[40px] w-full rounded-xl border px-4 text-[13px] font-semibold text-[var(--hp-text)] transition hover:bg-[var(--hp-accent)] hover:text-[var(--hp-accent-text)]"
            >
              Sign In
            </button>
          )}
        </div>
      </aside>

      {/* MAIN WORKSPACE VIEWPORT */}
      <main
        className={`relative min-h-0 flex-1 overflow-x-hidden ${
          !soundLibraryOpen && ['home', 'communities', 'ai', 'dev', 'dev-station'].includes(activeTab)
            ? 'overflow-hidden'
            : activeTab === 'inbox' && mobileInConversation
            ? 'overflow-hidden'
            : 'overflow-y-auto'
        }`}
      >
        {!isOnline && (
          <div
            role="status"
            className="sticky top-0 z-30 flex items-center justify-center gap-2 border-b border-[var(--hp-border-strong)] bg-[var(--hp-surface)] px-4 py-2 text-xs text-[var(--hp-warn-text)]"
          >
            <WifiOff className="h-4 w-4 shrink-0" />
            <span>
              <strong>Offline:</strong> You can browse cached views and saved drafts; uploads and publishing require an internet connection.
            </span>
          </div>
        )}

        {platformConfig?.maintenanceMode && (
          <div
            role="status"
            className="sticky top-0 z-30 flex items-center justify-center gap-2 border-b border-[var(--hp-border-strong)] bg-[var(--hp-surface)] px-4 py-2 text-xs text-[var(--hp-warn-text)]"
          >
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span>
              <strong>Maintenance Mode:</strong>{' '}
              {platformConfig.maintenanceMessage || 'HopPic is undergoing scheduled maintenance.'}
            </span>
          </div>
        )}

        {bootError && (
          <div
            role="alert"
            className="sticky top-0 z-30 flex flex-wrap items-center justify-between gap-2 border-b border-[var(--hp-danger-border)] bg-[var(--hp-danger-bg)] px-4 py-2 text-xs text-[var(--hp-danger-text)]"
          >
            <span className="flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              <span>{bootError}</span>
            </span>
            <button
              type="button"
              onClick={() => {
                setBootLoading(true);
                void refreshAuth();
                void refreshFeed(feedTab, searchQuery);
              }}
              className="inline-flex min-h-[32px] items-center gap-1.5 rounded-md border border-current px-3 font-semibold"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span>Retry</span>
            </button>
          </div>
        )}

        {regionStatus?.primaryNotice && activeTab !== 'home' && activeTab !== 'legal' && activeTab !== 'support' && (
          <div className="mx-auto max-w-5xl px-4 pt-3 sm:px-6">
            <RegionalNoticeCard
              countryCode={regionStatus.countryCode}
              countryName={regionStatus.countryName}
              affectedFeature={regionStatus.primaryNotice.feature}
              reason={regionStatus.primaryNotice.reason}
              isProxyOrVpnAdvisory={regionStatus.isProxyOrVpnAdvisory}
              onOpenPolicy={() => {
                setLegalDocId('terms');
                setActiveTab('legal');
              }}
              onRegionUpdated={() => {
                void refreshRegionStatus();
                void refreshFeed(feedTab, searchQuery, feedTopic);
              }}
            />
          </div>
        )}

        {updatesState &&
          (currentUser
            ? updatesState.hasUnacknowledged || updatesState.needsPolicyReview
            : updatesState.latestUpdateVersion !== guestDismissedUpdateVer) &&
          (activeTab !== 'home' ? (
            <div className="w-full px-4 pt-3 sm:px-6">
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--hp-border-strong)] bg-[var(--hp-surface)] px-4 py-2.5 text-xs text-[var(--hp-text)] shadow-sm">
                <div className="flex min-w-0 items-center gap-2">
                  <BellRing className="h-4 w-4 shrink-0 text-[var(--hp-cyan)]" />
                  <span className="truncate sm:whitespace-normal">
                    <strong>{updatesState.updates[0]?.title || 'Platform & Policy Update'}:</strong>{' '}
                    {updatesState.needsPolicyReview
                      ? 'Our Privacy, Security & Acceptable Use policies have been updated — please review and accept.'
                      : updatesState.updates[0]?.summary}
                  </span>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setUpdatesOpen(true)}
                    className="rounded-lg bg-[var(--hp-accent)] px-3.5 py-1.5 text-xs font-bold text-[var(--hp-accent-text)] hover:brightness-110"
                  >
                    Review Update
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const ver = updatesState.latestUpdateVersion;
                      setGuestDismissedUpdateVer(ver);
                      try {
                        window.localStorage.setItem('hoppic_guest_dismissed_update_ver', ver);
                      } catch {
                        // ignore
                      }
                      setUpdatesState((prev) =>
                        prev ? { ...prev, hasUnacknowledged: false, needsPolicyReview: false } : prev,
                      );
                      if (currentUser) {
                        void apiRequest('/api/account/acknowledge-updates', {
                          method: 'POST',
                          body: JSON.stringify({ version: ver }),
                        }).catch(() => {});
                      }
                    }}
                    aria-label="Dismiss update notice"
                    className="rounded-lg border border-[var(--hp-border)] px-2.5 py-1.5 text-[11px] font-medium text-[var(--hp-muted)] hover:bg-[var(--hp-surface-2)] hover:text-[var(--hp-text)]"
                  >
                    Dismiss
                  </button>
                </div>
              </div>
            </div>
          ) : (
            updatesState.needsPolicyReview && (
              <div className="pointer-events-none fixed left-1/2 top-14 z-40 -translate-x-1/2 px-3 lg:left-auto lg:right-5 lg:top-4 lg:translate-x-0">
                <button
                  type="button"
                  onClick={() => setUpdatesOpen(true)}
                  className="pointer-events-auto inline-flex items-center gap-2 rounded-full border border-[var(--hp-border-strong)] bg-[var(--hp-surface)] px-3.5 py-1.5 text-[11px] font-semibold text-[var(--hp-text)] shadow-lg transition hover:bg-[var(--hp-surface-2)]"
                >
                  <BellRing className="h-3.5 w-3.5 text-[var(--hp-muted)]" />
                  <span>Policy Update — Review</span>
                </button>
              </div>
            )
          ))}

        {soundLibraryOpen ? (
          <Suspense
            fallback={
              <div className="flex h-full min-h-[240px] w-full items-center justify-center p-6 text-sm text-[var(--hp-muted)]">
                <Loader2 className="mr-2 h-5 w-5 animate-spin" />
                <span>Opening Sound Library...</span>
              </div>
            }
          >
            <SoundLibraryView
              initialSoundTitle={soundLibraryTargetTitle}
              publicShareOrigin={publicShareOrigin || getSavedPublicShareOrigin()}
              onBack={() => setSoundLibraryOpen(false)}
              onUseSound={(sound) => {
                setPreselectedSoundForUpload(sound);
                setSoundLibraryOpen(false);
                setActiveTab('upload');
              }}
              onOpenVideoInFeed={openVideoInFeed}
            />
          </Suspense>
        ) : (
          <>
            {activeTab === 'home' && (
              bootLoading && videos.length === 0 && !feedRestricted ? (
                <div className="flex h-full w-full flex-col items-center justify-center bg-[var(--hp-bg)] p-6 text-center text-[var(--hp-text)]">
                  <Loader2 className="h-8 w-8 animate-spin text-[var(--hp-muted)]" />
                  <p className="mt-3 text-sm font-medium text-[var(--hp-muted)]">Loading HopPic feed...</p>
                </div>
              ) : (
                <VideoFeedView
                  videos={videos}
                  initialVideoId={selectedFeedVideoId}
                  jumpSeq={feedJumpSeq}
                  openingVideo={openingVideoId !== null}
                  onClearInitialVideoId={() => {
                    setSelectedFeedVideoId(null);
                  }}
                  totalVideosCount={feedTotalCount}
                  hasMore={feedHasMore}
                  loadingMore={loadingMoreFeed}
                  onLoadMore={() => void loadMoreFeed()}
                  activeTab={feedTab}
                  onTabChange={(nextTab) => {
                    pinnedFeedVideoRef.current = null;
                    pinnedFeedVideoIdRef.current = null;
                    setFeedTab(nextTab);
                  }}
                  feedTopic={feedTopic}
                  onTopicChange={(nextTopic) => {
                    pinnedFeedVideoRef.current = null;
                    pinnedFeedVideoIdRef.current = null;
                    setFeedTopic(nextTopic);
                  }}
                  searchQuery={searchQuery}
                  onSearchChange={(q) => {
                    pinnedFeedVideoRef.current = null;
                    pinnedFeedVideoIdRef.current = null;
                    setSearchQuery(q);
                  }}
                  feedRestricted={feedRestricted}
                  sponsoredPlacement={sponsoredPlacement}
                  onFindSupport={() => setActiveTab('support')}
                  onResetFeedSearch={() => {
                    pinnedFeedVideoRef.current = null;
                    pinnedFeedVideoIdRef.current = null;
                    setSearchQuery('');
                    setFeedTopic('All');
                    setFeedRestricted(null);
                  }}
                  onUserRecPreferencesUpdated={() => void refreshFeed(feedTab, searchQuery, feedTopic)}
                  onUpdateCommentHeight={(h) => void handleUpdateCommentHeight(h)}
                  onOpenDiscover={(q) => {
                    setDiscoverInitialQuery(q || '');
                    setActiveTab('discover');
                  }}
                  onOpenSoundLibrary={openSoundLibrary}
                  statuses={statuses}
                  currentUser={currentUser}
                  publicShareOrigin={publicShareOrigin || getSavedPublicShareOrigin()}
                  onPublicOriginUpdated={(next) => setPublicShareOrigin(next)}
                  onRequireAuth={() => setAuthModalOpen(true)}
                  onOpenUploadTab={() => setActiveTab('upload')}
                  onVideoUpdated={handleVideoUpdated}
                  onVideoRemovedFromFeed={(videoId, hiddenTags) => {
                    setVideos((prev) => prev.filter((v) => v.id !== videoId));
                    if (!currentUser) {
                      try {
                        const ids = readStoredList(NOT_INTERESTED_IDS_KEY);
                        if (!ids.includes(videoId)) {
                          window.localStorage.setItem(
                            NOT_INTERESTED_IDS_KEY,
                            JSON.stringify([videoId, ...ids].slice(0, 100)),
                          );
                        }
                        if (hiddenTags.length > 0) {
                          const tags = readStoredList(NOT_INTERESTED_TAGS_KEY);
                          const merged = Array.from(
                            new Set([...hiddenTags.map((t) => t.toLowerCase()), ...tags]),
                          ).slice(0, 50);
                          window.localStorage.setItem(NOT_INTERESTED_TAGS_KEY, JSON.stringify(merged));
                        }
                      } catch {
                        // ignore storage failure
                      }
                    }
                  }}
                  onUndoNotInterested={(video) => void handleUndoNotInterested(video)}
                  onRestoreHiddenVideos={() => void handleRestoreAllHiddenVideos()}
                  onCreatorBlocked={(creatorId) => {
                    setVideos((prev) => prev.filter((v) => v.creatorId !== creatorId));
                    void refreshAuth();
                  }}
                  onOpenCreatorProfile={(creatorId) => {
                    setViewingProfileId(creatorId);
                    setActiveTab('profile');
                  }}
                  onReplyToVideo={(video) => {
                    setReplyToVideoForUpload(video);
                    setActiveTab('upload');
                  }}
                  onOpenMoments={() => setMomentsOpen(true)}
                  onOpenLive={() => setActiveTab('live')}
                  onOpenCommunities={() => setActiveTab('friends')}
                  onOpenReportModal={(target) => {
                    openReportPage({
                      targetType: target.targetType,
                      targetId: target.targetId,
                      targetLabel: target.targetLabel,
                      timestampSec: target.timestampSec,
                    });
                  }}
                  onUserUpdated={applyUserUpdate}
                />
              )
            )}

            <Suspense
              fallback={
                <div className="flex h-full min-h-[240px] w-full items-center justify-center p-6 text-sm text-[var(--hp-muted)]">
                  <Loader2 className="mr-2 h-5 w-5 animate-spin" />
                  <span>Loading view...</span>
                </div>
              }
            >
              {activeTab === 'discover' && (
                <DiscoverView
                  initialQuery={discoverInitialQuery}
                  onOpenVideoInFeed={openVideoInFeed}
                  onOpenSoundLibrary={openSoundLibrary}
                  onOpenCreatorProfile={(creatorId) => {
                    setViewingProfileId(creatorId);
                    setActiveTab('profile');
                  }}
                  onOpenChallenges={() => setActiveTab('challenges')}
                  onOpenCommunities={() => setActiveTab('friends')}
                  onOpenSupportCentre={() => setActiveTab('support')}
                  onReturnHome={() => {
                    setDiscoverInitialQuery('');
                    setActiveTab('home');
                  }}
                />
              )}

              {activeTab === 'store' && (
                <HopStoreView
                  currentUser={currentUser}
                  previewAppThemeId={previewAppThemeId}
                  onPreviewAppTheme={setPreviewAppThemeId}
                  onRequireAuth={() => setAuthModalOpen(true)}
                  onUserUpdated={applyUserUpdate}
                  onOpenFeed={() => setActiveTab('home')}
                />
              )}

              {activeTab === 'challenges' && (
                <HopChallengesView
                  currentUser={currentUser}
                  onRequireAuth={() => setAuthModalOpen(true)}
                  onOpenVideoInFeed={openVideoInFeed}
                  onUserUpdated={applyUserUpdate}
                  onOpenCreatorProfile={(creatorId) => {
                    setViewingProfileId(creatorId);
                    setActiveTab('profile');
                  }}
                  onOpenQuests={() => setActiveTab('quests')}
                  onOpenLeaderboard={() => setActiveTab('leaderboard')}
                />
              )}

              {activeTab === 'quests' && (
                <div className="w-full px-4 pt-5 pb-24 sm:px-6 lg:px-8 lg:py-8">
                  <HopQuestsAndBoard
                    currentUser={currentUser}
                    mode="quests"
                    onRequireAuth={() => setAuthModalOpen(true)}
                    onUserUpdated={applyUserUpdate}
                    onOpenCreatorProfile={(creatorId) => {
                      setViewingProfileId(creatorId);
                      setActiveTab('profile');
                    }}
                  />
                </div>
              )}

              {activeTab === 'leaderboard' && (
                <div className="w-full px-4 pt-5 pb-24 sm:px-6 lg:px-8 lg:py-8">
                  <HopQuestsAndBoard
                    currentUser={currentUser}
                    mode="leaderboard"
                    onRequireAuth={() => setAuthModalOpen(true)}
                    onUserUpdated={applyUserUpdate}
                    onOpenCreatorProfile={(creatorId) => {
                      setViewingProfileId(creatorId);
                      setActiveTab('profile');
                    }}
                  />
                </div>
              )}

              {activeTab === 'pets' && (
                <HopPetsView
                  currentUser={currentUser}
                  onRequireAuth={() => setAuthModalOpen(true)}
                  onUserUpdated={applyUserUpdate}
                />
              )}

              {activeTab === 'wrapped' && (
                <HopPicWrappedView
                  currentUser={currentUser}
                  onRequireAuth={() => setAuthModalOpen(true)}
                  onOpenCreatorProfile={(creatorId) => {
                    setViewingProfileId(creatorId);
                    setActiveTab('profile');
                  }}
                  onOpenFeed={() => setActiveTab('home')}
                  onClose={() => setActiveTab('home')}
                />
              )}

              {activeTab === 'pulse' && (
                <PulseView
                  currentUser={currentUser}
                  onOpenAuth={() => setAuthModalOpen(true)}
                  onOpenCreatorProfile={(creatorId) => {
                    setViewingProfileId(creatorId);
                    setActiveTab('profile');
                  }}
                  onNotify={(msg) =>
                    setLiveToasts((prev) => [
                      ...prev.slice(-3),
                      {
                        id: `toast_${Date.now()}`,
                        kind: 'info',
                        title: 'Pulse',
                        body: msg,
                        createdAt: Date.now(),
                      },
                    ])
                  }
                />
              )}

              {(activeTab === 'friends' || activeTab === 'communities') && (
                <FriendsGroupsView
                  mode={activeTab === 'friends' ? 'friends' : 'communities'}
                  currentUser={currentUser}
                  onRequireAuth={() => setAuthModalOpen(true)}
                  onOpenCreatorProfile={(creatorId) => {
                    setViewingProfileId(creatorId);
                    setActiveTab('profile');
                  }}
                  onOpenDirectChat={(target) => void openDirectChat(target)}
                  onStartGroupCall={handleStartGroupCall}
                  onOpenVideoInFeed={openVideoInFeed}
                  onOpenLiveStream={(streamId) => {
                    if (streamId) setInitialLiveStreamId(streamId);
                    setActiveTab('live');
                  }}
                  onOpenReportModal={(target) => {
                    openReportPage({
                      targetType: target.targetType,
                      targetId: target.targetId,
                      targetLabel: target.targetLabel,
                    });
                  }}
                />
              )}

              {activeTab === 'live' && (
                <LiveView
                  currentUser={currentUser}
                  initialStreamId={initialLiveStreamId}
                  publicShareOrigin={publicShareOrigin || getSavedPublicShareOrigin()}
                  onClearInitialStreamId={() => setInitialLiveStreamId(null)}
                  onRequireAuth={() => setAuthModalOpen(true)}
                  onOpenCreatorProfile={(creatorId) => {
                    setViewingProfileId(creatorId);
                    setActiveTab('profile');
                  }}
                  onReportStream={(target) => {
                    openReportPage({
                      targetType: target.targetType,
                      targetId: target.targetId,
                      targetLabel: target.targetLabel,
                    });
                  }}
                />
              )}

              {activeTab === 'upload' && (
                <UploadStudioView
                  currentUser={currentUser}
                  myVideos={myVideos}
                  preselectedSound={preselectedSoundForUpload}
                  incomingMedia={incomingUploadMedia}
                  onConsumeIncomingMedia={() => setIncomingUploadMedia(null)}
                  replyToVideo={replyToVideoForUpload}
                  onClearReplyToVideo={() => setReplyToVideoForUpload(null)}
                  onConsumePreselectedSound={() => setPreselectedSoundForUpload(null)}
                  onRequireAuth={() => setAuthModalOpen(true)}
                  onUserUpdated={(user) => {
                    applyUserUpdate(user);
                    setPreviewAppearance(null);
                  }}
                  onVideoCreated={handleVideoCreated}
                  onVideoUpdated={handleVideoUpdated}
                  onVideoDeleted={handleVideoDeleted}
                />
              )}

              {activeTab === 'inbox' && (
                <InboxView
                  currentUser={currentUser}
                  initialThreadId={inboxThreadId}
                  onConsumeInitialThreadId={() => setInboxThreadId(null)}
                  onMobileConversationChange={setMobileInConversation}
                  onRequireAuth={() => setAuthModalOpen(true)}
                  onOpenSafetyCentre={() => {
                    setSafetyModalTab('safety');
                    setSafetyModalOpen(true);
                  }}
                  onOpenVideoInFeed={openVideoInFeed}
                  onOpenCreatorProfile={(creatorId) => {
                    setViewingProfileId(creatorId);
                    setActiveTab('profile');
                  }}
                  onStartDmCall={handleStartDmCall}
                  onNotificationsCleared={() => {
                    void apiRequest<{ unreadCount: number }>('/api/notifications/unread-count')
                      .then((res) => setUnreadCount(Math.max(0, Number(res.unreadCount) || 0)))
                      .catch(() => {});
                  }}
                  onReportMessage={(target) => {
                    openReportPage({
                      targetType: target.targetType,
                      targetId: target.targetId,
                      targetLabel: target.targetLabel,
                    });
                  }}
                />
              )}

              {activeTab === 'profile' && (
                <ProfileView
                  currentUser={currentUser}
                  viewingUserId={viewingProfileId}
                  publicShareOrigin={publicShareOrigin || getSavedPublicShareOrigin()}
                  statuses={statuses}
                  activeTheme={activeTheme}
                  activeTextSize={activeTextSize}
                  onResetToSelf={() => setViewingProfileId(null)}
                  onRequireAuth={() => setAuthModalOpen(true)}
                  onOpenSettings={() => setActiveTab('settings')}
                  onStatusesChanged={() => void refreshStatuses()}
                  onOpenReportModal={(target) => {
                    openReportPage({
                      targetType: target.targetType,
                      targetId: target.targetId,
                      targetLabel: target.targetLabel,
                    });
                  }}
                  onSelectVideo={openVideoInFeed}
                  onMessageCreator={(creator) =>
                    void openDirectChat({
                      userId: creator.id,
                      username: creator.username,
                      displayName: creator.displayName,
                    })
                  }
                />
              )}

              {activeTab === 'settings' && (
                <SettingsView
                  currentUser={currentUser}
                  activeTheme={activeTheme}
                  activeTextSize={activeTextSize}
                  previewAppThemeId={previewAppThemeId}
                  onPreviewAppTheme={setPreviewAppThemeId}
                  onBackToProfile={() => {
                    setViewingProfileId(null);
                    setActiveTab('profile');
                  }}
                  onRequireAuth={() => setAuthModalOpen(true)}
                  onUserUpdated={(user) => {
                    applyUserUpdate(user);
                    setPreviewAppearance(null);
                    void refreshAuth();
                  }}
                  onToggleTheme={toggleThemeQuick}
                  onTextSizeChange={(size) => void setTextSizeChoice(size)}
                  onOpenAppearanceStudio={() => setActiveTab('appearance')}
                  onOpenStore={() => setActiveTab('store')}
                  onOpenAdminConsole={() => setActiveTab('staff')}
                  onOpenStaffApply={() => setActiveTab('staff-apply')}
                  onOpenAccountStanding={() => setActiveTab('standing')}
                  onOpenPets={() => setActiveTab('pets')}
                  onOpenReportCentre={() => openReportPage()}
                  onOpenPromote={() => setActiveTab('promote')}
                  onOpenSupportCentre={() => setActiveTab('support')}
                  onOpenGuidelines={() => {
                    setLegalDocId('guidelines');
                    setActiveTab('legal');
                  }}
                  onOpenLegal={() => {
                    setLegalDocId('terms');
                    setActiveTab('legal');
                  }}
                  onOpenAndroidApp={() => setAndroidModalOpen(true)}
                  onOpenDevPortal={() => setActiveTab('dev')}
                  onOpenDevStation={canSeeDevStation ? () => setActiveTab('dev-station') : undefined}
                />
              )}

              {activeTab === 'staff' && (
                <StaffDashboardView
                  currentUser={currentUser}
                  onConfigUpdated={handleStaffConfigUpdated}
                  onOpenVideoInFeed={openVideoInFeed}
                  onVideoUpdated={handleVideoUpdated}
                  onOpenDevStation={() => setActiveTab('dev-station')}
                />
              )}

              {activeTab === 'legal' && (
                <LegalPoliciesView
                  initialDocId={legalDocId}
                  currentUser={currentUser}
                  onUserUpdated={(u) => {
                    setCurrentUser(u);
                    void refreshUpdates();
                  }}
                  onNavigateSupport={() => setActiveTab('support')}
                  onNavigateStanding={() => setActiveTab('standing')}
                  onBack={() => setActiveTab('home')}
                />
              )}

              {activeTab === 'standing' && (
                <AccountStandingView
                  isSignedIn={Boolean(currentUser)}
                  onRequireAuth={() => setAuthModalOpen(true)}
                  onOpenEnforcementPolicy={() => {
                    setLegalDocId('enforcement');
                    setActiveTab('legal');
                  }}
                />
              )}

              {activeTab === 'support' && (
                <SupportCentreView
                  onOpenReportModal={() => openReportPage()}
                  onOpenPolicies={() => {
                    setLegalDocId('terms');
                    setActiveTab('legal');
                  }}
                  onOpenAi={() => setActiveTab('ai')}
                  onBack={() => setActiveTab('home')}
                />
              )}

              {activeTab === 'ai' && (
                <SupportAiPanel
                  fullPage
                  isSignedIn={Boolean(currentUser)}
                  onRequireAuth={() => setAuthModalOpen(true)}
                  onOpenTab={(tab) => setActiveTab(tab)}
                />
              )}

              {activeTab === 'report' && (
                <ReportCentreView
                  currentUser={currentUser}
                  prefill={reportPrefill}
                  onClearPrefill={() => setReportPrefill(null)}
                  onRequireAuth={() => setAuthModalOpen(true)}
                  onBack={() => setActiveTab('home')}
                />
              )}

              {activeTab === 'staff-apply' && (
                <StaffApplicationView
                  currentUsername={currentUser?.username || null}
                  isSignedIn={Boolean(currentUser)}
                  onRequireAuth={() => setAuthModalOpen(true)}
                  onOpenPolicies={() => {
                    setLegalDocId('guidelines');
                    setActiveTab('legal');
                  }}
                />
              )}

              {activeTab === 'appearance' && (
                <AppearanceStudioView
                  currentUser={currentUser}
                  activeTheme={activeTheme}
                  onUserUpdated={(user) => {
                    applyUserUpdate(user);
                    setPreviewAppearance(null);
                    setGuestTheme(normalizeThemeId(user.profileTheme));
                  }}
                  onThemePreviewChange={(theme, appearance) =>
                    setPreviewAppearance({ theme, appearance })
                  }
                  onRequireAuth={() => setAuthModalOpen(true)}
                />
              )}

              {activeTab === 'promote' && (
                <HopPicPromoteView
                  isSignedIn={Boolean(currentUser)}
                  onRequireAuth={() => setAuthModalOpen(true)}
                />
              )}

              {activeTab === 'dev' && (
                <DeveloperPortalView
                  currentUser={currentUser}
                  onRequireAuth={() => setAuthModalOpen(true)}
                  onBackToSettings={() => setActiveTab('settings')}
                  onOpenCommunities={() => setActiveTab('communities')}
                />
              )}

              {activeTab === 'dev-station' && (
                <DevStationView
                  currentUser={currentUser}
                  onRequireAuth={() => setAuthModalOpen(true)}
                  onBackToSettings={() => setActiveTab('settings')}
                  onOpenBotPortal={() => setActiveTab('dev')}
                />
              )}
            </Suspense>
          </>
        )}
      </main>

      {/* MOBILE BOTTOM NAVIGATION BAR — Deep Smoked Liquid Glass */}
      <nav
        aria-label="Mobile primary navigation"
        className={`hp-mobile-nav shrink-0 z-40 ${
          activeTab === 'inbox' && mobileInConversation ? 'hidden' : 'grid'
        } grid-cols-5 items-center lg:hidden ${
          !soundLibraryOpen && activeTab === 'home' && videos.length > 0
            ? 'border-t border-white/14 bg-[#0C0D0F]/72 text-white backdrop-blur-2xl backdrop-saturate-150 shadow-[inset_0_1px_0_rgba(255,255,255,0.16)]'
            : 'hp-glass-chrome border-t border-[var(--hp-glass-border)] text-[var(--hp-text)]'
        }`}
      >
        {mobileNavItems.map((item) => {
          const Icon = item.icon;
          const active = !soundLibraryOpen && activeTab === item.id;
          const overlayNav = !soundLibraryOpen && activeTab === 'home' && videos.length > 0;
          return (
            <button
              key={item.id}
              type="button"
              aria-label={item.id === 'upload' ? 'Create' : undefined}
              onClick={() => {
                setSoundLibraryOpen(false);
                if (item.id === 'upload') {
                  setCreateOverlayOpen(true);
                  return;
                }
                if (item.id === 'profile') setViewingProfileId(null);
                setActiveTab(item.id);
              }}
              className={`hp-tap relative flex h-full min-w-[44px] flex-col items-center justify-center gap-0.5 text-[10px] font-medium ${
                item.id === 'upload'
                  ? 'text-white'
                  : overlayNav
                  ? active
                    ? 'text-white font-semibold'
                    : 'text-white/55 hover:text-white'
                  : active
                  ? 'text-[var(--hp-text)] font-semibold'
                  : 'text-[var(--hp-muted)] hover:text-[var(--hp-text)]'
              }`}
            >
              {active && item.id !== 'upload' && (
                <span className={`absolute top-0 h-[2px] w-7 rounded-b-full transition-all ${overlayNav ? 'bg-white' : 'bg-[var(--hp-text)]'}`} />
              )}
              {item.id === 'upload' ? (
                <span className={`flex h-9 w-12 items-center justify-center rounded-xl shadow-sm transition-transform ${overlayNav ? 'bg-white text-[#121315]' : 'bg-[var(--hp-accent)] text-[var(--hp-accent-text)]'}`}>
                  <Icon className="h-5 w-5" />
                </span>
              ) : (
                <span className="relative flex flex-col items-center justify-center gap-0.5">
                  <Icon className="h-5 w-5" />
                  {item.badge && (
                    <span className="absolute -right-2 -top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-rose-500 px-1 text-[9px] font-black text-white shadow">
                      {item.badge}
                    </span>
                  )}
                  <span>{item.label}</span>
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {createOverlayOpen && (
        <CreateStudioOverlay
          initialScreen="picker"
          onClose={() => setCreateOverlayOpen(false)}
          onContinueToPublish={(result) => {
            setCreateOverlayOpen(false);
            setIncomingUploadMedia({
              file: result.files[0] || null,
              filterId: result.filterId,
              soundTitle: result.soundTitle,
            });
            setActiveTab('upload');
          }}
        />
      )}

      {(androidModalOpen || !['upload', 'staff-apply', 'appearance', 'promote', 'report', 'pets', 'settings', 'store', 'ai', 'communities'].includes(activeTab)) && (
        <AndroidAppPopup
          modalOpen={androidModalOpen}
          onOpenModal={() => setAndroidModalOpen(true)}
          onCloseModal={() => setAndroidModalOpen(false)}
          suppressBannerOnMobile={activeTab === 'home'}
        />
      )}

      {!['upload', 'staff-apply', 'appearance', 'promote', 'report', 'pets', 'settings', 'ai', 'dev', 'dev-station', 'communities', 'staff'].includes(activeTab) && (
        <StaffRecruitmentPopup
          isAlreadyStaff={canSeeStaff}
          suppressOnMobile={activeTab === 'home' || activeTab === 'communities'}
          onApply={() => {
            setSoundLibraryOpen(false);
            setActiveTab('staff-apply');
          }}
        />
      )}

      <AuthModal
        isOpen={authModalOpen}
        onClose={() => setAuthModalOpen(false)}
        onSuccess={(user) => {
          setCurrentUser(user);
          void refreshAuth();
        }}
        onRefreshSession={refreshAuth}
      />

      <HopMomentsModal
        open={momentsOpen}
        onClose={() => setMomentsOpen(false)}
        currentUserId={currentUser?.id || null}
        onRequireAuth={() => {
          setMomentsOpen(false);
          setAuthModalOpen(true);
        }}
      />

      <PlatformUpdatesModal
        isOpen={updatesOpen}
        onClose={() => setUpdatesOpen(false)}
        updates={updatesState?.updates || []}
        currentPolicyVersion={updatesState?.currentPolicyVersion || '2026.12.18'}
        latestUpdateVersion={updatesState?.latestUpdateVersion || '2026.12.18-1'}
        needsPolicyAgreement={Boolean(updatesState?.needsPolicyReview)}
        currentUser={currentUser}
        onAcknowledged={({ latestUpdateVersion, user }) => {
          setGuestDismissedUpdateVer(latestUpdateVersion);
          try {
            window.localStorage.setItem('hoppic_guest_dismissed_update_ver', latestUpdateVersion);
          } catch {
            // ignore
          }
          setUpdatesState((prev) =>
            prev ? { ...prev, hasUnacknowledged: false, needsPolicyReview: false } : prev,
          );
          if (user !== undefined) setCurrentUser(user);
          void refreshUpdates();
        }}
        onOpenPolicyDoc={(docId) => {
          setLegalDocId(docId);
          setActiveTab('legal');
        }}
      />

      {safetyModalOpen && (
        <Suspense fallback={null}>
          <SafetyAndAdminModal
            isOpen={safetyModalOpen}
            initialTab={safetyModalTab}
            initialReportTarget={reportTarget}
            currentUser={currentUser}
            onClose={() => setSafetyModalOpen(false)}
            onConfigUpdated={(cfg) => setPlatformConfig(cfg)}
            onRequireAuth={() => {
              setSafetyModalOpen(false);
              setAuthModalOpen(true);
            }}
          />
        </Suspense>
      )}

      <LevelUpCelebration
        event={levelUpEvent}
        onDismiss={() => setLevelUpEvent(null)}
      />

      <ChristmasOverlay active={christmasModeEnabled} />

      <LivePopupsOverlay
        toasts={liveToasts}
        onDismissToast={(id) =>
          setLiveToasts((prev) => prev.filter((item) => item.id !== id))
        }
        onClickToast={(toast) => {
          setLiveToasts((prev) => prev.filter((item) => item.id !== toast.id));
          if (toast.videoId) {
            openVideoInFeed(toast.videoId);
          } else if (toast.actionTab) {
            setActiveTab(toast.actionTab);
          }
        }}
        activeAnnouncement={(() => {
          const active = filterActiveLiveAnnouncement(liveAnnouncement);
          return active && active.id !== dismissedAnnId ? active : null;
        })()}
        onDismissAnnouncement={() => {
          if (liveAnnouncement) {
            setDismissedAnnId(liveAnnouncement.id);
            try {
              window.localStorage.setItem('hoppic_dismissed_live_ann_id', liveAnnouncement.id);
            } catch {
              // ignore storage error
            }
          }
        }}
      />

      {/* Non-intrusive in-app Notification Permission prompt */}
      {currentUser && notifPermState === 'default' && !notifBannerDismissed && activeTab !== 'home' && (
        <div
          role="region"
          aria-label="Enable notifications"
          className="hp-glass-modal fixed bottom-[calc(76px+env(safe-area-inset-bottom,0px))] left-3 right-3 z-[90] mx-auto flex max-w-md items-center justify-between gap-3 rounded-2xl border px-4 py-3 text-[var(--hp-text)] lg:bottom-5 lg:left-auto lg:right-5"
        >
          <div className="min-w-0">
            <div className="text-xs font-bold">Turn on notifications</div>
            <p className="truncate text-[11px] text-[var(--hp-muted)]">
              Get alerts for calls, DMs, and mentions.
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                setNotifBannerDismissed(true);
                try {
                  window.localStorage.setItem('hoppic_notif_prompt_dismissed', '1');
                } catch {
                  // ignore storage error
                }
              }}
              className="rounded-lg px-2.5 py-1.5 text-[11px] font-medium text-[var(--hp-muted)] hover:bg-white/10 hover:text-[var(--hp-text)]"
            >
              Later
            </button>
            <button
              type="button"
              onClick={async () => {
                const perm = await requestHopPicNotificationPermission();
                setNotifPermState(perm);
                if (perm !== 'default') setNotifBannerDismissed(true);
              }}
              className="rounded-lg bg-[var(--hp-accent)] px-3 py-1.5 text-[11px] font-bold text-[var(--hp-accent-text)] hover:opacity-90"
            >
              Allow
            </button>
          </div>
        </div>
      )}

      {/* One-time 2026 Wrapped Prompt Modal (only shown once to eligible accounts) */}
      {wrappedPromptOpen && currentUser && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="2026 Wrapped prompt"
          className="fixed inset-0 z-[125] flex items-center justify-center bg-black/62 p-4 backdrop-blur-lg"
        >
          <div className="hp-glass-modal hp-modal-in w-full max-w-md overflow-hidden rounded-3xl border p-6 text-center text-[var(--hp-text)]">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[var(--hp-accent)] text-[var(--hp-accent-text)] shadow-lg">
              <Gift className="h-7 w-7" />
            </div>
            <h2 className="mt-4 font-display text-2xl font-bold tracking-tight">
              Your 2026 Wrapped is ready
            </h2>
            <p className="mt-2 text-sm text-[var(--hp-muted)]">
              Do you want to see your 2026 HopPic Wrapped right now? It includes chill music and a locked snapshot of your year. This prompt will only show once.
            </p>
            <div className="mt-6 grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => {
                  setWrappedPromptOpen(false);
                  try {
                    window.localStorage.setItem(`hoppic_wrapped_2026_prompted_${currentUser.id}`, '1');
                  } catch {
                    // ignore
                  }
                  void apiRequest('/api/wrapped/2026/respond', {
                    method: 'POST',
                    body: JSON.stringify({ decision: 'declined' }),
                  }).catch(() => {});
                  applyUserUpdate({ ...currentUser, wrappedDecision2026: 'declined' });
                }}
                className="min-h-[44px] rounded-xl border border-[var(--hp-border)] bg-[var(--hp-bg)] px-4 text-sm font-semibold text-[var(--hp-muted)] transition hover:bg-[var(--hp-surface-2)] hover:text-[var(--hp-text)]"
              >
                No thanks
              </button>
              <button
                type="button"
                onClick={() => {
                  setWrappedPromptOpen(false);
                  setWrappedOverlayOpen(true);
                  try {
                    window.localStorage.setItem(`hoppic_wrapped_2026_prompted_${currentUser.id}`, '1');
                  } catch {
                    // ignore
                  }
                  void apiRequest('/api/wrapped/2026/respond', {
                    method: 'POST',
                    body: JSON.stringify({ decision: 'accepted' }),
                  }).catch(() => {});
                  applyUserUpdate({ ...currentUser, wrappedDecision2026: 'accepted' });
                }}
                className="min-h-[44px] rounded-xl bg-[var(--hp-accent)] px-4 text-sm font-semibold text-[var(--hp-accent-text)] shadow-lg transition hover:opacity-90"
              >
                Yes, show it
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Full-screen 2026 Wrapped Overlay */}
      {wrappedOverlayOpen && (
        <Suspense fallback={null}>
          <HopPicWrappedView
            currentUser={currentUser}
            onRequireAuth={() => setAuthModalOpen(true)}
            onOpenCreatorProfile={(creatorId) => {
              setWrappedOverlayOpen(false);
              setViewingProfileId(creatorId);
              setActiveTab('profile');
            }}
            onOpenFeed={() => {
              setWrappedOverlayOpen(false);
              setActiveTab('home');
            }}
            onClose={() => {
              setWrappedOverlayOpen(false);
              if (activeTab === 'wrapped') setActiveTab('home');
            }}
          />
        </Suspense>
      )}

      {/* Real WebRTC 1:1 & Group Voice Channel Call Overlay */}
      {currentUser && (
        <VoiceCallOverlay
          currentUser={currentUser}
          activeCall={activeCall}
          incomingInvite={incomingInvite}
          onAcceptInvite={handleAcceptInvite}
          onDeclineInvite={handleDeclineInvite}
          onLeaveCall={handleLeaveCall}
          onSignalRegister={registerCallSignalHandler}
          onOpenDmFromCall={() => setActiveTab('inbox')}
        />
      )}

      {previewAppThemeId && (
        <div
          className="hp-glass-chip hp-toast-in fixed bottom-20 left-1/2 z-[130] flex -translate-x-1/2 items-center gap-3 rounded-full border px-4 py-2 text-xs font-bold text-[var(--hp-text)] lg:bottom-6"
        >
          <span>Previewing theme live</span>
          <button
            type="button"
            onClick={() => setPreviewAppThemeId(null)}
            className="rounded-full px-3 py-1 text-[11px] font-bold transition hover:brightness-110"
            style={{ backgroundColor: 'var(--hp-accent)', color: 'var(--hp-accent-text)' }}
          >
            Exit Preview
          </button>
        </div>
      )}
    </div>
  );
}
