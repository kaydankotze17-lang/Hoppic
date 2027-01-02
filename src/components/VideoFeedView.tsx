import React, { useEffect, useRef, useState } from 'react';
import {
  Ban,
  Bookmark,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Copy,
  Compass,
  Download,
  Edit3,
  EyeOff,
  Flag,
  Flame,
  Globe,
  Heart,
  HelpCircle,
  Image as ImageIcon,
  Info,
  Link2,
  MessageCircle,
  MoreVertical,
  Music2,
  Pin,
  Play,
  PlusSquare,
  Radio,
  Repeat2,
  RotateCcw,
  Search,
  Share2,
  SkipForward,
  SlidersHorizontal,
  SmilePlus,
  Sparkles,
  ThumbsDown,
  ThumbsUp,
  X,
} from 'lucide-react';
import { apiRequest, ApiError } from '../lib/api';
import { copyTextToClipboard, getSavedPublicShareOrigin, savePublicShareOrigin } from '../lib/share';
import { burnHopPicWatermark } from '../lib/videoWatermark';
import {
  canTeamPushViralVideo,
  scanForSecrets,
  validateCommentAttachmentMime,
  type SecretFinding,
} from '../shared/security';
import { buildHopPicShareUrl, isAiStudioOrigin, normalizeOriginUrl } from '../shared/shareUrl';
import {
  evaluatePlaybackStall,
  getVideoPreloadLevel,
  shouldManualTrimSeek,
  shouldSyncAudioDrift,
  shouldUseAudioPreload,
} from '../shared/videoPlayback';
import {
  canDownloadHopPicVideo,
  formatDownloadWatermarkLabel,
  formatFileSizeLabel,
  getVideoFilterCss,
} from '../shared/videoRules';
import { DISCOVERY_TOPICS } from '../shared/platformEngines';
import { shouldCommitReleasedSlide } from '../shared/feedScrollRules';
import { computeSnapScrollTop, resolveTargetSlideIndex } from '../shared/feedJump';
import {
  CONTENT_REACTION_META,
  CONTENT_REACTION_TYPES,
  CREATOR_KUDOS_META,
  CREATOR_KUDOS_TYPES,
  isPollOpen,
} from '../shared/engagement';
import type {
  CommentPanelHeightMode,
  CommentRecord,
  ContentReactionSummary,
  ContentReactionType,
  CreatorKudosSummary,
  CreatorKudosType,
  DiscoveryTopic,
  HopCollectionRecord,
  InteractivePollRecord,
  PlatformConfigState,
  PrivateAccountDetails,
  PromotionCampaignRecord,
  RecommendationExplanation,
  UserStatusStory,
  VideoRecord,
  VideoVisibility,
} from '../shared/types';
import { GifPickerModal } from './GifPickerModal';
import { HopPicLogo } from './HopPicLogo';
import { SearchRestrictedCard } from './SearchRestrictedCard';
import { SecretWarningDialog } from './SecretWarningDialog';
import { CustomSelect } from './ui/CustomSelect';
import { ToggleSwitch } from './ui/ToggleSwitch';

function formatRelativeCommentTime(iso: string): string {
  const ts = Date.parse(iso);
  if (!Number.isFinite(ts)) return '';
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 45) return 'Just now';
  if (diffSec < 3600) return `${Math.max(1, Math.floor(diffSec / 60))}m ago`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
  if (diffSec < 172800) return 'Yesterday';
  return new Date(ts).toLocaleDateString(undefined, {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

interface VideoFeedViewProps {
  videos: VideoRecord[];
  initialVideoId?: string | null;
  jumpSeq?: number;
  openingVideo?: boolean;
  onClearInitialVideoId?: () => void;
  totalVideosCount?: number;
  hasMore?: boolean;
  loadingMore?: boolean;
  onLoadMore?: () => void;
  activeTab: 'for_you' | 'following' | 'trending';
  onTabChange: (tab: 'for_you' | 'following' | 'trending') => void;
  feedTopic?: DiscoveryTopic | 'All';
  onTopicChange?: (topic: DiscoveryTopic | 'All') => void;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  feedRestricted?: { query: string; category: string | null; reason: string } | null;
  sponsoredPlacement?: {
    promotion: PromotionCampaignRecord;
    video: VideoRecord;
    label: string;
  } | null;
  onFindSupport?: () => void;
  onResetFeedSearch?: () => void;
  onUserRecPreferencesUpdated?: () => void;
  onUpdateCommentHeight?: (h: CommentPanelHeightMode) => void;
  onOpenDiscover?: (q?: string) => void;
  onOpenSoundLibrary?: (soundTitle: string) => void;
  statuses?: UserStatusStory[];
  currentUser: PrivateAccountDetails | null;
  publicShareOrigin?: string | null;
  onPublicOriginUpdated?: (nextOrigin: string) => void;
  onRequireAuth: () => void;
  onOpenUploadTab: () => void;
  onVideoUpdated: (updated: VideoRecord) => void;
  onVideoRemovedFromFeed?: (videoId: string, hiddenTags: string[]) => void;
  onUndoNotInterested?: (video: VideoRecord) => void;
  onRestoreHiddenVideos?: () => void;
  onCreatorBlocked?: (creatorId: string) => void;
  onOpenCreatorProfile: (creatorId: string) => void;
  onReplyToVideo?: (video: VideoRecord) => void;
  onOpenMoments?: () => void;
  onOpenLive?: () => void;
  onOpenCommunities?: () => void;
  onOpenReportModal: (target: {
    targetType: 'video' | 'comment';
    targetId: string;
    targetLabel: string;
    timestampSec?: number;
  }) => void;
  onUserUpdated?: (user: PrivateAccountDetails) => void;
}

export const VideoFeedView: React.FC<VideoFeedViewProps> = ({
  videos,
  initialVideoId = null,
  jumpSeq = 0,
  openingVideo = false,
  onClearInitialVideoId,
  totalVideosCount,
  hasMore = false,
  loadingMore = false,
  onLoadMore,
  activeTab,
  onTabChange,
  feedTopic = 'All',
  onTopicChange,
  searchQuery,
  onSearchChange,
  feedRestricted = null,
  sponsoredPlacement = null,
  onFindSupport,
  onResetFeedSearch,
  onUserRecPreferencesUpdated,
  onUpdateCommentHeight,
  onOpenSoundLibrary,
  statuses = [],
  currentUser,
  publicShareOrigin = null,
  onPublicOriginUpdated,
  onRequireAuth,
  onOpenUploadTab,
  onVideoUpdated,
  onVideoRemovedFromFeed,
  onUndoNotInterested,
  onRestoreHiddenVideos,
  onCreatorBlocked,
  onOpenCreatorProfile,
  onReplyToVideo,
  onOpenMoments,
  onOpenLive,
  onOpenDiscover,
  onOpenCommunities,
  onOpenReportModal,
  onUserUpdated,
}) => {
  const viewedSessionIdsRef = useRef<Set<string>>(new Set());
  const [activeIndex, setActiveIndex] = useState(0);
  const [pausedById, setPausedById] = useState<Record<string, boolean>>({});
  const [progressById, setProgressById] = useState<Record<string, number>>({});
  const [bufferingById, setBufferingById] = useState<Record<string, boolean>>({});
  const [embedPlayingById, setEmbedPlayingById] = useState<Record<string, boolean>>({});
  const [embedBlockedById, setEmbedBlockedById] = useState<Record<string, boolean>>({});
  const [errorById, setErrorById] = useState<Record<string, string | null>>({});
  const [topicsOpen, setTopicsOpen] = useState(false);
  const [activeStatusStory, setActiveStatusStory] = useState<UserStatusStory | null>(null);
  const [viralSubmittingId, setViralSubmittingId] = useState<string | null>(null);
  const [swipeLeftDx, setSwipeLeftDx] = useState(0);
  const swipeStartRef = useRef<{ x: number; y: number; time: number; locked: 'none' | 'h' | 'v' } | null>(null);

  // Conversation (Floating Translucent Comments) state
  const [commentsOpenMobile, setCommentsOpenMobile] = useState(false);
  const [commentsCollapsedDesktop, setCommentsCollapsedDesktop] = useState(false);
  const [localCommentHeight, setLocalCommentHeight] = useState<CommentPanelHeightMode>(
    currentUser?.appearance?.commentPanelHeight || 'standard',
  );
  const [commentsTab, setCommentsTab] = useState<'top' | 'newest' | 'picks'>('top');
  const [comments, setComments] = useState<CommentRecord[]>([]);
  const [commentsLoading, setCommentsLoading] = useState(false);
  const [commentBody, setCommentBody] = useState('');
  const [commentImageUrl, setCommentImageUrl] = useState('');
  const [commentAttachmentMime, setCommentAttachmentMime] = useState<'image/jpeg' | 'image/gif'>('image/jpeg');
  const [commentGifOpen, setCommentGifOpen] = useState(false);
  const [showImageAttach, setShowImageAttach] = useState(false);
  const [replyTo, setReplyTo] = useState<CommentRecord | null>(null);
  const [commentError, setCommentError] = useState<string | null>(null);
  const [shareNotice, setShareNotice] = useState<string | null>(null);
  const [lastHiddenVideo, setLastHiddenVideo] = useState<VideoRecord | null>(null);
  const undoTimerRef = useRef<number | null>(null);
  const [shareModalVideo, setShareModalVideo] = useState<VideoRecord | null>(null);
  const [shareUrlCopied, setShareUrlCopied] = useState(false);
  const [shareQuery, setShareQuery] = useState('');
  const [shareFriends, setShareFriends] = useState<Array<{ id: string; title: string; avatarUrl?: string }>>([]);
  const [shareCommunities, setShareCommunities] = useState<Array<{ id: string; name: string; avatarUrl?: string }>>([]);
  const [shareSentTargets, setShareSentTargets] = useState<Record<string, boolean>>({});
  const [shareSendingTarget, setShareSendingTarget] = useState<string | null>(null);
  const [customLiveUrlInput, setCustomLiveUrlInput] = useState('');
  const [customLiveUrlError, setCustomLiveUrlError] = useState<string | null>(null);
  const [savingCustomLiveUrl, setSavingCustomLiveUrl] = useState(false);

  useEffect(() => {
    if (!shareModalVideo || !currentUser) {
      setShareFriends([]);
      setShareCommunities([]);
      setShareSentTargets({});
      setShareQuery('');
      return;
    }
    let active = true;
    apiRequest<{ threads: Array<{ id: string; title: string; otherDisplayName?: string; otherAvatarUrl?: string; isTrustSafetySystem?: boolean }> }>('/api/inbox')
      .then((res) => {
        if (!active) return;
        setShareFriends(
          (res.threads || [])
            .filter((t) => !t.isTrustSafetySystem && t.title !== 'Deleted account')
            .map((t) => ({ id: t.id, title: t.otherDisplayName || t.title, avatarUrl: t.otherAvatarUrl })),
        );
      })
      .catch(() => {});
    apiRequest<{ groups: Array<{ id: string; name: string; iconUrl?: string; viewerJoined?: boolean }> }>('/api/groups')
      .then((res) => {
        if (!active) return;
        setShareCommunities(
          (res.groups || [])
            .filter((g) => g.viewerJoined)
            .map((g) => ({ id: g.id, name: g.name, avatarUrl: g.iconUrl })),
        );
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [shareModalVideo?.id, currentUser?.id]);

  async function handleShareVideoToTarget(kind: 'dm' | 'group', targetId: string) {
    if (!shareModalVideo || shareSendingTarget) return;
    const key = `${kind}_${targetId}`;
    setShareSendingTarget(key);
    try {
      if (kind === 'dm') {
        await apiRequest(`/api/inbox/threads/${encodeURIComponent(targetId)}/messages`, {
          method: 'POST',
          body: JSON.stringify({
            messageType: 'shared_video',
            sharedVideoId: shareModalVideo.id,
            body: '',
          }),
        });
      } else {
        await apiRequest(`/api/groups/${encodeURIComponent(targetId)}/messages`, {
          method: 'POST',
          body: JSON.stringify({
            channelId: 'general',
            messageType: 'shared_video',
            sharedVideoId: shareModalVideo.id,
            body: '',
          }),
        });
      }
      setShareSentTargets((prev) => ({ ...prev, [key]: true }));
      setShareNotice(kind === 'dm' ? 'Sent video to friend!' : 'Shared video in community!');
      window.setTimeout(() => setShareNotice(null), 2200);
    } catch (err) {
      setShareNotice(err instanceof Error ? err.message : 'Could not share clip.');
      window.setTimeout(() => setShareNotice(null), 2600);
    } finally {
      setShareSendingTarget(null);
    }
  }

  // Three-dot video menu & downloads state
  const [menuVideoId, setMenuVideoId] = useState<string | null>(null);
  const [menuSubView, setMenuSubView] = useState<
    'actions' | 'about' | 'edit' | 'block_confirm' | 'why_seeing'
  >('actions');
  const [whySeeingData, setWhySeeingData] = useState<RecommendationExplanation | null>(null);
  const [whySeeingLoading, setWhySeeingLoading] = useState(false);
  const [adReportOpen, setAdReportOpen] = useState(false);
  const [adReportReason, setAdReportReason] = useState('Misleading or irrelevant promotion');
  const [adReportSent, setAdReportSent] = useState(false);
  const [sponsoredDismissed, setSponsoredDismissed] = useState(false);
  const [downloadProgress, setDownloadProgress] = useState<{
    videoId: string;
    percent: number | null;
    label: string;
  } | null>(null);
  const [downloadError, setDownloadError] = useState<string | null>(null);

  // Creator inline edit form inside 3-dot sheet
  const [editTitle, setEditTitle] = useState('');
  const [editCaption, setEditCaption] = useState('');
  const [editOverlay, setEditOverlay] = useState('');
  const [editVisibility, setEditVisibility] = useState<VideoVisibility>('public');
  const [editAllowComments, setEditAllowComments] = useState<'everyone' | 'followers' | 'off'>('everyone');
  const [editAllowDownloads, setEditAllowDownloads] = useState(true);
  const [editWatermarkCreator, setEditWatermarkCreator] = useState(true);
  const [editSaving, setEditSaving] = useState(false);

  // Engagement Segments 4 & 8 + Creator Kudos + Repeatable exact-spot double-tap bursts
  const [reactionBarVideoId, setReactionBarVideoId] = useState<string | null>(null);
  const [heartBursts, setHeartBursts] = useState<
    Array<{ id: string; videoId: string; x: number; y: number; rot: number }>
  >([]);
  const [speedBoostVideoId, setSpeedBoostVideoId] = useState<string | null>(null);
  const [scrubPreview, setScrubPreview] = useState<{ videoId: string; current: number; duration: number } | null>(null);
  const lastTapRef = useRef<{ videoId: string; time: number; x: number; y: number } | null>(null);
  const suppressClickRef = useRef(false);
  const holdTimerRef = useRef<number | null>(null);
  const gestureRef = useRef<{
    videoId: string;
    startX: number;
    startY: number;
    startTime: number;
    duration: number;
    holding: boolean;
    scrubbing: boolean;
    moved: boolean;
  } | null>(null);
  const [collectionPickerVideo, setCollectionPickerVideo] = useState<VideoRecord | null>(null);
  const [userCollections, setUserCollections] = useState<HopCollectionRecord[]>([]);
  const [collectionsLoading, setCollectionsLoading] = useState(false);

  // Secret Send Warning state
  const [secretFindings, setSecretFindings] = useState<SecretFinding[]>([]);
  const [secretWarningOpen, setSecretWarningOpen] = useState(false);

  const feedScrollerRef = useRef<HTMLDivElement | null>(null);
  const slideRefs = useRef<Array<HTMLDivElement | null>>([]);
  const videoRefs = useRef<Record<string, HTMLVideoElement | null>>({});
  const audioRefs = useRef<Record<string, HTMLAudioElement | null>>({});
  const iframeRefs = useRef<Record<string, HTMLIFrameElement | null>>({});
  const videosRef = useRef<VideoRecord[]>(videos);
  videosRef.current = videos;
  const lastPlaybackSampleRef = useRef<Record<string, number>>({});
  const stallSinceRef = useRef<Record<string, number | null>>({});
  const retryCountRef = useRef<Record<string, number>>({});
  const pendingSeekRestoreRef = useRef<Record<string, number | null>>({});
  const isUserHoldingRef = useRef(false);
  const scrollSettleTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const wheelAccumRef = useRef(0);
  const wheelCooldownUntilRef = useRef(0);
  const wheelResetTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const activeIndexRef = useRef(0);
  const watchStartRef = useRef<{ videoId: string; startedAt: number } | null>(null);

  const commentHeight = currentUser?.appearance?.commentPanelHeight || localCommentHeight;

  useEffect(() => {
    if (currentUser?.appearance?.commentPanelHeight) {
      setLocalCommentHeight(currentUser.appearance.commentPanelHeight);
    }
  }, [currentUser?.appearance?.commentPanelHeight]);

  const menuVideo = menuVideoId ? videos.find((v) => v.id === menuVideoId) || null : null;

  const clampedIndex = videos.length > 0 ? Math.min(activeIndex, videos.length - 1) : 0;
  activeIndexRef.current = clampedIndex;
  const currentVideo = videos[clampedIndex] || null;

  const prevTabQueryRef = useRef<{ tab: string; query: string }>({
    tab: activeTab,
    query: searchQuery,
  });
  useEffect(() => {
    const prev = prevTabQueryRef.current;
    prevTabQueryRef.current = { tab: activeTab, query: searchQuery };
    // Never clobber an explicit video jump on initial mount or while opening a specific video
    if (prev.tab === activeTab && prev.query === searchQuery) return;
    if (initialVideoId || openingVideo) return;
    setActiveIndex(0);
    activeIndexRef.current = 0;
    if (feedScrollerRef.current) {
      feedScrollerRef.current.scrollTop = 0;
    }
  }, [activeTab, searchQuery, initialVideoId, openingVideo]);

  // Trigger infinite pagination cleanly before reaching the end of loaded videos
  useEffect(() => {
    if (!hasMore || loadingMore || !onLoadMore || videos.length === 0) return;
    if (clampedIndex >= videos.length - 8) {
      onLoadMore();
    }
  }, [clampedIndex, videos.length, hasMore, loadingMore, onLoadMore]);

  // Support shared ?video= deep links and programmatic video jumps from Discover/Sounds/Profile/DMs/Groups
  const deepLinkedHandledRef = useRef<string | null>(null);
  useEffect(() => {
    if (videos.length === 0) return;

    const jumpToIndex = (idx: number, targetId: string) => {
      clearScrollSettleTimer();
      isUserHoldingRef.current = false;
      activeIndexRef.current = idx;
      setActiveIndex(idx);
      setPausedById((prev) => (prev[targetId] ? { ...prev, [targetId]: false } : prev));
      const applyScroll = () => {
        const scroller = feedScrollerRef.current;
        if (scroller) {
          scroller.scrollTop = computeSnapScrollTop(idx, scroller.clientHeight);
        }
        const slide = slideRefs.current[idx];
        if (slide) {
          slide.scrollIntoView({ behavior: 'auto', block: 'start' });
        }
      };
      applyScroll();
      requestAnimationFrame(applyScroll);
    };

    if (initialVideoId) {
      const idx = resolveTargetSlideIndex(videos, initialVideoId);
      if (idx >= 0) {
        const targetId = videos[idx].id;
        jumpToIndex(idx, targetId);
        onClearInitialVideoId?.();
        return;
      }
      // Target video is still being fetched by App shell; keep initialVideoId intact until it arrives
      return;
    }

    try {
      const targetVideoId = new URLSearchParams(window.location.search).get('video');
      if (!targetVideoId || deepLinkedHandledRef.current === targetVideoId) return;
      const idx = resolveTargetSlideIndex(videos, targetVideoId);
      if (idx >= 0) {
        deepLinkedHandledRef.current = targetVideoId;
        jumpToIndex(idx, videos[idx].id);
      }
    } catch {
      // ignore invalid URL params
    }
  }, [videos, initialVideoId, jumpSeq, onClearInitialVideoId]);

  function clearScrollSettleTimer() {
    if (scrollSettleTimerRef.current) {
      clearTimeout(scrollSettleTimerRef.current);
      scrollSettleTimerRef.current = null;
    }
  }

  function commitSettledSlide() {
    const scroller = feedScrollerRef.current;
    if (!scroller || videos.length === 0) return;
    const result = shouldCommitReleasedSlide({
      isUserHolding: isUserHoldingRef.current,
      currentIndex: activeIndexRef.current,
      scrollTop: scroller.scrollTop,
      clientHeight: scroller.clientHeight,
      totalCount: videos.length,
    });
    if (result.commit) {
      setActiveIndex(result.targetIndex);
    }
  }

  function scheduleSettleCommit(delayMs = 110) {
    clearScrollSettleTimer();
    scrollSettleTimerRef.current = setTimeout(() => {
      scrollSettleTimerRef.current = null;
      commitSettledSlide();
    }, delayMs);
  }

  function handleFeedTouchStart(ev: React.TouchEvent) {
    isUserHoldingRef.current = true;
    clearScrollSettleTimer();
    if (ev.touches.length === 1) {
      swipeStartRef.current = {
        x: ev.touches[0].clientX,
        y: ev.touches[0].clientY,
        time: Date.now(),
        locked: 'none',
      };
    }
  }

  function handleFeedTouchMove(ev: React.TouchEvent) {
    const start = swipeStartRef.current;
    if (!start || ev.touches.length !== 1) return;
    const dx = ev.touches[0].clientX - start.x;
    const dy = ev.touches[0].clientY - start.y;
    if (start.locked === 'none') {
      if (Math.abs(dx) > 12 && Math.abs(dx) > Math.abs(dy) * 1.35 && dx < 0) {
        start.locked = 'h';
      } else if (Math.abs(dy) > 12) {
        start.locked = 'v';
      }
    }
    if (start.locked === 'h') {
      setSwipeLeftDx(Math.max(-160, Math.min(0, dx)));
    }
  }

  function handleFeedGestureEnd() {
    const start = swipeStartRef.current;
    swipeStartRef.current = null;
    if (start && start.locked === 'h') {
      const elapsed = Math.max(1, Date.now() - start.time);
      const velocity = Math.abs(swipeLeftDx) / elapsed;
      const shouldCommit = swipeLeftDx <= -78 || (swipeLeftDx <= -42 && velocity > 0.35);
      const currentVid = videos[clampedIndex];
      setSwipeLeftDx(0);
      if (shouldCommit && currentVid?.creatorId) {
        onOpenCreatorProfile(currentVid.creatorId);
      }
    } else if (swipeLeftDx !== 0) {
      setSwipeLeftDx(0);
    }
    if (!isUserHoldingRef.current) return;
    isUserHoldingRef.current = false;
    scheduleSettleCommit(90);
  }

  // Smooth wheel-assist so normal mouse wheels (100-120px/notch) reliably step between videos
  // instead of getting snapped back to slide 0 by CSS snap-mandatory.
  function handleFeedWheel(ev: React.WheelEvent<HTMLDivElement>) {
    if (videos.length <= 1) return;
    if (ev.ctrlKey || Math.abs(ev.deltaX) > Math.abs(ev.deltaY)) return;
    const target = ev.target as HTMLElement | null;
    if (target?.closest('[data-inner-scroll], [role="dialog"], textarea, input')) return;
    const now = Date.now();
    if (now < wheelCooldownUntilRef.current) return;

    const unitScale = ev.deltaMode === 1 ? 32 : ev.deltaMode === 2 ? window.innerHeight : 1;
    const dy = ev.deltaY * unitScale;
    wheelAccumRef.current += dy;

    if (wheelResetTimerRef.current) {
      clearTimeout(wheelResetTimerRef.current);
    }
    wheelResetTimerRef.current = setTimeout(() => {
      wheelAccumRef.current = 0;
      wheelResetTimerRef.current = null;
    }, 180);

    if (Math.abs(wheelAccumRef.current) >= 48) {
      const direction = wheelAccumRef.current > 0 ? 1 : -1;
      wheelAccumRef.current = 0;
      const nextIdx = Math.max(0, Math.min(videos.length - 1, activeIndexRef.current + direction));
      if (nextIdx !== activeIndexRef.current) {
        wheelCooldownUntilRef.current = now + 380;
        isUserHoldingRef.current = false;
        scrollToIndex(nextIdx);
      }
    }
  }

  // Listen to native scrollend + window release events so the new video ONLY commits & plays once user lets go
  useEffect(() => {
    const scroller = feedScrollerRef.current;
    if (!scroller) return;

    const onScrollEnd = () => {
      if (isUserHoldingRef.current) return;
      clearScrollSettleTimer();
      commitSettledSlide();
    };

    const onWindowRelease = () => {
      handleFeedGestureEnd();
    };

    const onWindowBlur = () => {
      isUserHoldingRef.current = false;
      swipeStartRef.current = null;
      setSwipeLeftDx(0);
    };

    scroller.addEventListener('scrollend', onScrollEnd);
    window.addEventListener('pointerup', onWindowRelease, { passive: true });
    window.addEventListener('pointercancel', onWindowRelease, { passive: true });
    window.addEventListener('touchend', onWindowRelease, { passive: true });
    window.addEventListener('touchcancel', onWindowRelease, { passive: true });
    window.addEventListener('blur', onWindowBlur);

    return () => {
      clearScrollSettleTimer();
      if (wheelResetTimerRef.current) {
        clearTimeout(wheelResetTimerRef.current);
        wheelResetTimerRef.current = null;
      }
      scroller.removeEventListener('scrollend', onScrollEnd);
      window.removeEventListener('pointerup', onWindowRelease);
      window.removeEventListener('pointercancel', onWindowRelease);
      window.removeEventListener('touchend', onWindowRelease);
      window.removeEventListener('touchcancel', onWindowRelease);
      window.removeEventListener('blur', onWindowBlur);
    };
  }, [videos.length]);

  function buildSafeEmbedSrc(embedUrl: string): string {
    if (
      (embedUrl.includes('youtube-nocookie.com') || embedUrl.includes('youtube.com')) &&
      typeof window !== 'undefined' &&
      !embedUrl.includes('origin=')
    ) {
      const separator = embedUrl.includes('?') ? '&' : '?';
      return `${embedUrl}${separator}origin=${encodeURIComponent(window.location.origin)}`;
    }
    return embedUrl;
  }

  function sendEmbedCommand(video: VideoRecord, action: 'play' | 'pause' | 'mute' | 'unmute' | 'handshake') {
    const iframe = iframeRefs.current[video.id];
    const embedUrl = video.externalEmbedUrl || '';
    if (!iframe?.contentWindow || !embedUrl) return;
    try {
      if (embedUrl.includes('youtube-nocookie.com') || embedUrl.includes('youtube.com')) {
        if (action === 'handshake') {
          iframe.contentWindow.postMessage(JSON.stringify({ event: 'listening', id: video.id }), '*');
          return;
        }
        const funcMap = {
          play: 'playVideo',
          pause: 'pauseVideo',
          mute: 'mute',
          unmute: 'unMute',
        };
        iframe.contentWindow.postMessage(
          JSON.stringify({ event: 'command', func: funcMap[action], args: [] }),
          '*',
        );
      } else if (embedUrl.includes('player.vimeo.com')) {
        if (action === 'handshake') {
          iframe.contentWindow.postMessage(JSON.stringify({ method: 'addEventListener', value: 'play' }), '*');
          iframe.contentWindow.postMessage(JSON.stringify({ method: 'addEventListener', value: 'pause' }), '*');
          return;
        }
        const payload =
          action === 'play'
            ? { method: 'play' }
            : action === 'pause'
            ? { method: 'pause' }
            : { method: 'setMuted', value: action === 'mute' };
        iframe.contentWindow.postMessage(JSON.stringify(payload), '*');
      } else if (embedUrl.includes('dailymotion.com')) {
        if (action === 'handshake') return;
        const cmd =
          action === 'play'
            ? { command: 'play', parameters: [] }
            : action === 'pause'
            ? { command: 'pause', parameters: [] }
            : { command: 'muted', parameters: [action === 'mute'] };
        iframe.contentWindow.postMessage(JSON.stringify(cmd), '*');
      } else if (embedUrl.includes('tiktok.com')) {
        if (action === 'handshake') return;
        const typeMap = {
          play: 'play',
          pause: 'pause',
          mute: 'mute',
          unmute: 'unMute',
        };
        iframe.contentWindow.postMessage({ type: typeMap[action], 'x-tiktok-player': true }, '*');
      }
    } catch {
      // ignore cross-origin postMessage restrictions
    }
  }

  // Listen for active playback confirmation from upgraded embeds so third-party chrome or bot walls never show
  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      if (!event.origin) return;
      const isSupportedOrigin =
        event.origin.includes('youtube-nocookie.com') ||
        event.origin.includes('youtube.com') ||
        event.origin.includes('vimeo.com') ||
        event.origin.includes('dailymotion.com') ||
        event.origin.includes('tiktok.com');
      if (!isSupportedOrigin) return;

      let payload: Record<string, unknown> | null = null;
      if (typeof event.data === 'string') {
        try {
          payload = JSON.parse(event.data) as Record<string, unknown>;
        } catch {
          return;
        }
      } else if (event.data && typeof event.data === 'object') {
        payload = event.data as Record<string, unknown>;
      }
      if (!payload) return;

      // Match which mounted iframe sent this message
      const matchedEntry = Object.entries(iframeRefs.current).find(
        ([, el]) => el && el.contentWindow === event.source,
      );
      const matchedId = matchedEntry?.[0] || (typeof payload.id === 'string' ? payload.id : null);
      if (!matchedId) return;

      const info = payload.info as Record<string, unknown> | undefined;
      const ytState =
        payload.event === 'onStateChange'
          ? payload.info
          : payload.event === 'infoDelivery' && info
          ? info.playerState
          : undefined;

      const isYouTubeOrigin =
        event.origin.includes('youtube-nocookie.com') || event.origin.includes('youtube.com');

      if (
        isYouTubeOrigin
          ? ytState === 1
          : ytState === 1 ||
            payload.event === 'onReady' ||
            payload.event === 'ready' ||
            payload.event === 'loaded' ||
            payload.event === 'playProgress' ||
            payload.event === 'timeupdate' ||
            payload.event === 'apiready' ||
            payload.event === 'start' ||
            payload.event === 'play' ||
            payload.event === 'playing' ||
            payload.event === 'video_start' ||
            payload.type === 'onStateChange'
      ) {
        setEmbedPlayingById((prev) => (prev[matchedId] ? prev : { ...prev, [matchedId]: true }));
        setEmbedBlockedById((prev) => (prev[matchedId] ? { ...prev, [matchedId]: false } : prev));
      } else if (isYouTubeOrigin && (ytState === 0 || ytState === 2)) {
        // Hide YouTube paused/ended chrome & "More videos" behind HopPic poster
        setEmbedPlayingById((prev) => (prev[matchedId] ? { ...prev, [matchedId]: false } : prev));
      } else if (payload.event === 'onError' || payload.event === 'error') {
        setEmbedPlayingById((prev) => ({ ...prev, [matchedId]: false }));
        setEmbedBlockedById((prev) => ({ ...prev, [matchedId]: true }));
      }
    };

    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, []);

  // Give non-YouTube upgraded embeds a short settle window (YouTube must confirm ytState === 1 so bot-walls & title bars stay hidden)
  useEffect(() => {
    if (!currentVideo || currentVideo.playbackMode !== 'upgraded_embed' || !currentVideo.externalEmbedUrl) return;
    if (embedPlayingById[currentVideo.id]) return;
    const hint = `${currentVideo.externalPlatform || ''} ${currentVideo.externalSourceUrl || ''} ${currentVideo.externalEmbedUrl || ''}`.toLowerCase();
    const isYouTube =
      hint.includes('youtube-nocookie.com') || hint.includes('youtube.com') || hint.includes('youtu.be');
    if (isYouTube) return;
    const targetId = currentVideo.id;
    const timer = setTimeout(() => {
      setEmbedPlayingById((prev) => (prev[targetId] ? prev : { ...prev, [targetId]: true }));
    }, 2800);
    return () => clearTimeout(timer);
  }, [currentVideo?.id, embedPlayingById]);

  // Auto-play active video slide (plus paired Coub audio) and pause off-screen slides.
  // Intentionally decoupled from full `videos` array reference so likes/comments/pagination never interrupt playback.
  useEffect(() => {
    const list = videosRef.current;
    list.forEach((v, idx) => {
      const isActive = idx === clampedIndex && !pausedById[v.id];
      const el = videoRefs.current[v.id];
      const audioEl = audioRefs.current[v.id];
      if (el) {
        el.muted = false;
        el.volume = 1;
        if (isActive) {
          if (el.paused) {
            el.play().catch(() => {});
          }
        } else {
          el.pause();
        }
      }
      if (audioEl) {
        audioEl.muted = false;
        audioEl.volume = 1;
        if (isActive) {
          if (audioEl.paused) {
            audioEl.play().catch(() => {});
          }
        } else {
          audioEl.pause();
        }
      }
      if (v.playbackMode === 'upgraded_embed' && v.externalEmbedUrl) {
        sendEmbedCommand(v, isActive ? 'play' : 'pause');
        if (idx === clampedIndex) {
          sendEmbedCommand(v, 'unmute');
        }
      }
    });
  }, [clampedIndex, currentVideo?.id, videos.length, pausedById]);

  // Recover unmuted playback on first user gesture if browser autoplay policy deferred audio
  useEffect(() => {
    const unlockSound = () => {
      if (!currentVideo || pausedById[currentVideo.id]) return;
      const el = videoRefs.current[currentVideo.id];
      if (el) {
        el.muted = false;
        el.volume = 1;
        if (el.paused) el.play().catch(() => {});
      }
      const audioEl = audioRefs.current[currentVideo.id];
      if (audioEl) {
        audioEl.muted = false;
        audioEl.volume = 1;
        if (audioEl.paused) audioEl.play().catch(() => {});
      }
      if (currentVideo.playbackMode === 'upgraded_embed' && currentVideo.externalEmbedUrl) {
        sendEmbedCommand(currentVideo, 'unmute');
      }
    };
    window.addEventListener('pointerdown', unlockSound, { once: true, passive: true });
    window.addEventListener('keydown', unlockSound, { once: true });
    return () => {
      window.removeEventListener('pointerdown', unlockSound);
      window.removeEventListener('keydown', unlockSound);
    };
  }, [currentVideo?.id, pausedById]);

  // Mid-video stall & buffer-freeze recovery watchdog for active native video clips
  useEffect(() => {
    if (!currentVideo) return;
    const mode =
      currentVideo.playbackMode === 'upgraded_embed' && currentVideo.externalEmbedUrl
        ? 'upgraded_embed'
        : currentVideo.playbackMode === 'poster_link' || (!currentVideo.videoUrl && !currentVideo.externalEmbedUrl)
        ? 'poster_link'
        : 'native_video';
    if (mode !== 'native_video') return;

    const vidId = currentVideo.id;
    const interval = window.setInterval(() => {
      const el = videoRefs.current[vidId];
      if (!el) return;
      const now = Date.now();
      const prevTime = lastPlaybackSampleRef.current[vidId] ?? el.currentTime;
      const since = stallSinceRef.current[vidId] ?? now;
      const stalledForMs = el.currentTime > prevTime + 0.03 ? 0 : now - since;

      const action = evaluatePlaybackStall({
        userPaused: Boolean(pausedById[vidId]),
        ended: el.ended,
        paused: el.paused,
        currentTime: el.currentTime,
        lastObservedTime: prevTime,
        stalledForMs,
        readyState: el.readyState,
        retryCount: retryCountRef.current[vidId] || 0,
      });

      lastPlaybackSampleRef.current[vidId] = el.currentTime;

      if (action === 'playing') {
        stallSinceRef.current[vidId] = null;
        setBufferingById((prev) => (prev[vidId] ? { ...prev, [vidId]: false } : prev));
        return;
      }

      if (action === 'none') {
        if (!pausedById[vidId] && stallSinceRef.current[vidId] == null) {
          stallSinceRef.current[vidId] = now;
        }
        return;
      }

      if (action === 'resume_play') {
        el.muted = false;
        el.volume = 1;
        el.play().catch(() => {});
        const audioEl = audioRefs.current[vidId];
        if (audioEl) {
          audioEl.muted = false;
          audioEl.volume = 1;
          audioEl.play().catch(() => {});
        }
        return;
      }

      if (action === 'nudge_play') {
        setBufferingById((prev) => (prev[vidId] ? prev : { ...prev, [vidId]: true }));
        if (el.readyState >= 2 && Number.isFinite(el.duration) && el.currentTime + 0.05 < el.duration) {
          el.currentTime = el.currentTime + 0.02;
        }
        el.muted = false;
        el.play().catch(() => {});
        return;
      }

      if (action === 'reload_at_time') {
        retryCountRef.current[vidId] = (retryCountRef.current[vidId] || 0) + 1;
        stallSinceRef.current[vidId] = now;
        pendingSeekRestoreRef.current[vidId] = el.currentTime > 0.25 ? el.currentTime : null;
        setBufferingById((prev) => (prev[vidId] ? prev : { ...prev, [vidId]: true }));
        el.load();
        el.muted = false;
        el.play().catch(() => {});
        const audioEl = audioRefs.current[vidId];
        if (audioEl) {
          audioEl.load();
          audioEl.muted = false;
          audioEl.play().catch(() => {});
        }
        return;
      }

      if (action === 'show_error') {
        setBufferingById((prev) => (prev[vidId] ? { ...prev, [vidId]: false } : prev));
        setErrorById((prev) =>
          prev[vidId] ? prev : { ...prev, [vidId]: 'Playback stalled on slow connection.' },
        );
      }
    }, 1000);

    return () => window.clearInterval(interval);
  }, [currentVideo?.id, pausedById]);

  useEffect(() => {
    const prevWatch = watchStartRef.current;
    if (prevWatch && prevWatch.videoId !== currentVideo?.id && currentUser) {
      const watchSeconds = Math.round((Date.now() - prevWatch.startedAt) / 1000);
      if (watchSeconds >= 1) {
        apiRequest(`/api/videos/${prevWatch.videoId}/signal`, {
          method: 'POST',
          body: JSON.stringify({
            type: watchSeconds < 3 ? 'skip' : 'watch',
            watchSeconds,
          }),
        }).catch(() => {});
      }
    }

    if (!currentVideo) {
      watchStartRef.current = null;
      setComments([]);
      return;
    }

    watchStartRef.current = { videoId: currentVideo.id, startedAt: Date.now() };
    setCommentsLoading(true);
    apiRequest<{ comments: CommentRecord[] }>(`/api/videos/${currentVideo.id}/comments`)
      .then((res) => setComments(res.comments))
      .catch(() => setComments([]))
      .finally(() => setCommentsLoading(false));

    if (!viewedSessionIdsRef.current.has(currentVideo.id)) {
      viewedSessionIdsRef.current.add(currentVideo.id);
      apiRequest<{
        viewsCount?: number;
        counted?: boolean;
        hopCoinsAwarded?: number;
        user?: PrivateAccountDetails;
      }>(`/api/videos/${currentVideo.id}/view`, {
        method: 'POST',
      })
        .then((res) => {
          if (res.counted && typeof res.viewsCount === 'number') {
            onVideoUpdated({ ...currentVideo, viewsCount: res.viewsCount });
          }
          if (res.user && onUserUpdated) {
            onUserUpdated(res.user);
          }
          if (res.hopCoinsAwarded && res.hopCoinsAwarded > 0) {
            setShareNotice(`+${res.hopCoinsAwarded} HopCoins earned for watching 100 videos!`);
            window.setTimeout(() => setShareNotice(null), 4000);
          }
        })
        .catch(() => {});
    }
  }, [currentVideo?.id, currentUser?.id]);

  function scrollToIndex(targetIdx: number) {
    const bounded = Math.max(0, Math.min(videos.length - 1, targetIdx));
    const slide = slideRefs.current[bounded];
    if (slide) {
      slide.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
    setActiveIndex(bounded);
  }

  // Keyboard vertical navigation
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return;
      if (e.key === 'ArrowDown' && clampedIndex < videos.length - 1) {
        e.preventDefault();
        scrollToIndex(clampedIndex + 1);
      } else if (e.key === 'ArrowUp' && clampedIndex > 0) {
        e.preventDefault();
        scrollToIndex(clampedIndex - 1);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [clampedIndex, videos.length]);

  function togglePlayPause(video: VideoRecord) {
    if (video.playbackMode === 'upgraded_embed' && video.externalEmbedUrl) {
      const nextPaused = !pausedById[video.id];
      setPausedById((prev) => ({ ...prev, [video.id]: nextPaused }));
      sendEmbedCommand(video, nextPaused ? 'pause' : 'play');
      return;
    }
    const el = videoRefs.current[video.id];
    const audioEl = audioRefs.current[video.id];
    if (!el) return;
    if (el.paused) {
      setPausedById((prev) => ({ ...prev, [video.id]: false }));
      el.muted = false;
      el.volume = 1;
      el.play().catch(() => {});
      if (audioEl) {
        audioEl.muted = false;
        audioEl.volume = 1;
        audioEl.play().catch(() => {});
      }
    } else {
      el.pause();
      audioEl?.pause();
      setPausedById((prev) => ({ ...prev, [video.id]: true }));
    }
  }

  async function handleAction(video: VideoRecord, action: 'like' | 'save' | 'repost') {
    if (!currentUser) {
      onRequireAuth();
      return;
    }
    try {
      const res = await apiRequest<{ video: VideoRecord; user?: PrivateAccountDetails }>(
        `/api/videos/${video.id}/${action}`,
        { method: 'POST' },
      );
      onVideoUpdated(res.video);
      if (res.user && onUserUpdated) onUserUpdated(res.user);
    } catch {
      // handled silently
    }
  }

  async function handleFollowCreator(video: VideoRecord) {
    if (!currentUser) {
      onRequireAuth();
      return;
    }
    try {
      const res = await apiRequest<{ following: boolean }>(`/api/users/${video.creatorId}/follow`, {
        method: 'POST',
      });
      onVideoUpdated({ ...video, viewerFollowsCreator: res.following });
    } catch {
      // ignore
    }
  }

  async function handleLiveReaction(video: VideoRecord, reactionType: ContentReactionType) {
    if (!currentUser) {
      onRequireAuth();
      return;
    }
    const toggleOff = video.reactionsSummary?.viewerReaction === reactionType;
    try {
      const res = await apiRequest<{ summary: ContentReactionSummary }>(
        `/api/content/video/${encodeURIComponent(video.id)}/react`,
        {
          method: 'POST',
          body: JSON.stringify({ reactionType: toggleOff ? null : reactionType }),
        },
      );
      onVideoUpdated({ ...video, reactionsSummary: res.summary });
      setReactionBarVideoId(null);
    } catch {
      // ignore transient reaction failure
    }
  }

  async function handleToggleKudos(video: VideoRecord, kudosType: CreatorKudosType) {
    if (!currentUser) {
      onRequireAuth();
      return;
    }
    try {
      const res = await apiRequest<{ awarded: boolean; summary: CreatorKudosSummary }>(
        `/api/videos/${encodeURIComponent(video.id)}/kudos`,
        {
          method: 'POST',
          body: JSON.stringify({ kudosType }),
        },
      );
      onVideoUpdated({ ...video, kudosSummary: res.summary });
      setShareNotice(
        res.awarded
          ? `Sent ${CREATOR_KUDOS_META[kudosType].emoji} ${CREATOR_KUDOS_META[kudosType].label} Kudos!`
          : 'Removed Kudos',
      );
      window.setTimeout(() => setShareNotice(null), 2200);
    } catch (err) {
      setShareNotice(err instanceof Error ? err.message : 'Unable to send Kudos.');
      window.setTimeout(() => setShareNotice(null), 2400);
    }
  }

  function formatVideoTime(sec: number): string {
    const s = Math.max(0, Math.floor(sec));
    const m = Math.floor(s / 60);
    const rem = s % 60;
    return `${m}:${String(rem).padStart(2, '0')}`;
  }

  function spawnHeartBurstAt(video: VideoRecord, clientX: number, clientY: number, containerEl: HTMLElement | null) {
    const rect = containerEl?.getBoundingClientRect();
    const x = rect ? Math.max(24, Math.min(rect.width - 24, clientX - rect.left)) : 160;
    const y = rect ? Math.max(24, Math.min(rect.height - 24, clientY - rect.top)) : 280;
    const id = `hb_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    const rot = Math.round((Math.random() - 0.5) * 32);
    setHeartBursts((prev) => [...prev.slice(-14), { id, videoId: video.id, x, y, rot }]);
    window.setTimeout(() => {
      setHeartBursts((prev) => prev.filter((item) => item.id !== id));
    }, 760);
    if (!video.viewerHasLiked) {
      void handleAction(video, 'like');
    }
  }

  function clearHoldTimer() {
    if (holdTimerRef.current !== null) {
      window.clearTimeout(holdTimerRef.current);
      holdTimerRef.current = null;
    }
  }

  function handleVideoPointerDown(video: VideoRecord, e: React.PointerEvent<HTMLElement>) {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    const el = videoRefs.current[video.id];
    const duration = el && Number.isFinite(el.duration) ? el.duration : 0;
    const startTime = el ? el.currentTime : 0;
    clearHoldTimer();
    gestureRef.current = {
      videoId: video.id,
      startX: e.clientX,
      startY: e.clientY,
      startTime,
      duration,
      holding: false,
      scrubbing: false,
      moved: false,
    };
    if (el) {
      holdTimerRef.current = window.setTimeout(() => {
        const g = gestureRef.current;
        if (g && g.videoId === video.id && !g.moved && !g.scrubbing) {
          g.holding = true;
          suppressClickRef.current = true;
          el.playbackRate = 2;
          setSpeedBoostVideoId(video.id);
        }
      }, 280);
    }
  }

  function handleVideoPointerMove(video: VideoRecord, e: React.PointerEvent<HTMLElement>) {
    const g = gestureRef.current;
    if (!g || g.videoId !== video.id) return;
    const dx = e.clientX - g.startX;
    const dy = e.clientY - g.startY;
    if (!g.moved && (Math.abs(dx) > 10 || Math.abs(dy) > 10)) {
      g.moved = true;
      clearHoldTimer();
    }
    if (g.holding) return;
    if (g.duration > 1 && Math.abs(dx) > 18 && Math.abs(dx) > Math.abs(dy) * 1.4) {
      g.scrubbing = true;
      suppressClickRef.current = true;
      const rect = e.currentTarget.getBoundingClientRect();
      const deltaSec = (dx / Math.max(160, rect.width)) * Math.min(g.duration, 90);
      const nextTime = Math.max(0, Math.min(g.duration - 0.1, g.startTime + deltaSec));
      const el = videoRefs.current[video.id];
      if (el) el.currentTime = nextTime;
      setScrubPreview({ videoId: video.id, current: nextTime, duration: g.duration });
    }
  }

  function handleVideoPointerUp(video: VideoRecord, e: React.PointerEvent<HTMLElement>) {
    clearHoldTimer();
    const g = gestureRef.current;
    gestureRef.current = null;
    const el = videoRefs.current[video.id];
    if (g?.holding) {
      if (el) el.playbackRate = 1;
      setSpeedBoostVideoId((curr) => (curr === video.id ? null : curr));
      return;
    }
    if (g?.scrubbing) {
      setScrubPreview(null);
      return;
    }
    // Reliable touch double-tap detection spawning heart at exact spot
    if (e.pointerType === 'touch' && !g?.moved) {
      const now = Date.now();
      const prev = lastTapRef.current;
      if (prev && prev.videoId === video.id && now - prev.time < 310) {
        const dist = Math.hypot(e.clientX - prev.x, e.clientY - prev.y);
        if (dist < 72) {
          suppressClickRef.current = true;
          lastTapRef.current = { videoId: video.id, time: now, x: e.clientX, y: e.clientY };
          spawnHeartBurstAt(video, e.clientX, e.clientY, e.currentTarget.parentElement);
          return;
        }
      }
      lastTapRef.current = { videoId: video.id, time: now, x: e.clientX, y: e.clientY };
    }
  }

  function handleVideoPointerCancel(video: VideoRecord) {
    clearHoldTimer();
    const el = videoRefs.current[video.id];
    if (gestureRef.current?.holding && el) {
      el.playbackRate = 1;
    }
    gestureRef.current = null;
    setSpeedBoostVideoId((curr) => (curr === video.id ? null : curr));
    setScrubPreview(null);
  }

  function handleDoubleTapLike(video: VideoRecord, e: React.MouseEvent<HTMLElement>) {
    suppressClickRef.current = true;
    spawnHeartBurstAt(video, e.clientX, e.clientY, e.currentTarget.parentElement);
  }

  async function handleVotePoll(video: VideoRecord, optionId: string) {
    if (!currentUser) {
      onRequireAuth();
      return;
    }
    try {
      const res = await apiRequest<{ poll: InteractivePollRecord }>(
        `/api/videos/${encodeURIComponent(video.id)}/poll/vote`,
        {
          method: 'POST',
          body: JSON.stringify({ optionId }),
        },
      );
      onVideoUpdated({ ...video, interactivePoll: res.poll });
    } catch (err) {
      setShareNotice(err instanceof Error ? err.message : 'Unable to cast vote.');
      window.setTimeout(() => setShareNotice(null), 2600);
    }
  }

  async function openCollectionPicker(video: VideoRecord) {
    if (!currentUser) {
      onRequireAuth();
      return;
    }
    setMenuVideoId(null);
    setCollectionPickerVideo(video);
    setCollectionsLoading(true);
    try {
      const res = await apiRequest<{ collections: HopCollectionRecord[] }>(
        `/api/users/${encodeURIComponent(currentUser.id)}/collections`,
      );
      setUserCollections(res.collections || []);
    } catch {
      setUserCollections([]);
    } finally {
      setCollectionsLoading(false);
    }
  }

  async function handleAddToCollection(collectionId: string) {
    if (!collectionPickerVideo) return;
    try {
      await apiRequest(`/api/collections/${encodeURIComponent(collectionId)}/items`, {
        method: 'POST',
        body: JSON.stringify({ videoId: collectionPickerVideo.id }),
      });
      setShareNotice('Added video to collection');
      window.setTimeout(() => setShareNotice(null), 2400);
      setCollectionPickerVideo(null);
    } catch (err) {
      setShareNotice(err instanceof Error ? err.message : 'Could not add to collection.');
      window.setTimeout(() => setShareNotice(null), 2600);
    }
  }

  async function handleToggleMakeViral(video: VideoRecord) {
    if (!currentUser) {
      onRequireAuth();
      return;
    }
    if (!canTeamPushViralVideo(currentUser.role, currentUser.teams)) {
      return;
    }
    setViralSubmittingId(video.id);
    try {
      const res = await apiRequest<{ video: VideoRecord }>(`/api/videos/${video.id}/make-viral`, {
        method: 'POST',
        body: JSON.stringify({ deactivate: Boolean(video.viralBoostActive) }),
      });
      onVideoUpdated(res.video);
      setShareNotice(
        res.video.viralBoostActive
          ? 'Viral spotlight active (delivered once per viewer)'
          : 'Viral spotlight cleared',
      );
      setTimeout(() => setShareNotice(null), 2800);
    } catch (err) {
      setShareNotice(err instanceof Error ? err.message : 'Unable to update viral spotlight.');
      setTimeout(() => setShareNotice(null), 2800);
    } finally {
      setViralSubmittingId(null);
    }
  }

  function handleOpenStatusStory(story: UserStatusStory) {
    setActiveStatusStory(story);
    apiRequest(`/api/statuses/${story.id}/view`, { method: 'POST' }).catch(() => {});
  }

  function getResolvedVideoShareUrl(video: VideoRecord): string {
    return buildHopPicShareUrl(
      { videoId: video.id },
      {
        currentOrigin: typeof window !== 'undefined' ? window.location.origin : '',
        configuredPublicUrl: publicShareOrigin,
        savedShareOrigin: getSavedPublicShareOrigin(),
      },
    );
  }

  async function handleShare(video: VideoRecord) {
    const shareUrl = getResolvedVideoShareUrl(video);
    const copied = await copyTextToClipboard(shareUrl);
    setShareUrlCopied(copied);
    setCustomLiveUrlError(null);
    setCustomLiveUrlInput(getSavedPublicShareOrigin() || '');
    setShareModalVideo(video);
    if (copied) {
      setShareNotice('Share link copied');
      setTimeout(() => setShareNotice(null), 2600);
    }
  }

  async function handleSaveCustomLiveOrigin(e: React.FormEvent) {
    e.preventDefault();
    setCustomLiveUrlError(null);
    const normalized = normalizeOriginUrl(customLiveUrlInput);
    if (!normalized) {
      setCustomLiveUrlError('Enter a valid live http(s) site URL (e.g. https://hoppic.workers.dev).');
      return;
    }
    if (isAiStudioOrigin(normalized)) {
      setCustomLiveUrlError('Please enter your live HopPic site domain, not an AI Studio preview link.');
      return;
    }
    setSavingCustomLiveUrl(true);
    try {
      savePublicShareOrigin(normalized);
      onPublicOriginUpdated?.(normalized);
      if (currentUser?.role === 'founder') {
        await apiRequest<{ config: PlatformConfigState }>('/api/admin/config', {
          method: 'POST',
          body: JSON.stringify({ publicAppUrl: normalized }),
        }).catch(() => {});
      }
      if (shareModalVideo) {
        const updatedUrl = buildHopPicShareUrl(
          { videoId: shareModalVideo.id },
          {
            currentOrigin: typeof window !== 'undefined' ? window.location.origin : '',
            configuredPublicUrl: normalized,
            savedShareOrigin: normalized,
          },
        );
        const copied = await copyTextToClipboard(updatedUrl);
        setShareUrlCopied(copied);
      }
      setShareNotice(`Share domain updated to ${normalized}`);
      setTimeout(() => setShareNotice(null), 2600);
    } finally {
      setSavingCustomLiveUrl(false);
    }
  }

  function openThreeDotMenu(video: VideoRecord) {
    setMenuVideoId(video.id);
    setMenuSubView('actions');
    setDownloadError(null);
    setEditTitle(video.title);
    setEditCaption(video.caption);
    setEditOverlay(video.textOverlay || '');
    setEditVisibility(video.visibility);
    setEditAllowComments(video.allowComments);
    setEditAllowDownloads(video.allowDownloads);
    setEditWatermarkCreator(video.watermarkIncludeCreator !== false);
  }

  async function handleDownloadVideo(
    video: VideoRecord,
    options?: { includeWatermark?: boolean },
  ) {
    setDownloadError(null);
    const policy = canDownloadHopPicVideo(video, currentUser?.id || null);
    if (!policy.allowed) {
      setDownloadError(policy.reason || 'Downloads are not available for this video.');
      return;
    }

    const useWatermark = options?.includeWatermark ?? false;
    const watermarkLabel = formatDownloadWatermarkLabel(video);
    setDownloadProgress({
      videoId: video.id,
      percent: 0,
      label: useWatermark ? `Downloading (${watermarkLabel})...` : 'Downloading HD (No watermark)...',
    });

    try {
      const response = await fetch(`/api/videos/${encodeURIComponent(video.id)}/download`, {
        credentials: 'same-origin',
      });
      if (!response.ok) {
        let message = 'Download failed.';
        try {
          const data = (await response.json()) as { error?: string };
          if (data.error) message = data.error;
        } catch {
          // ignore non-json error body
        }
        throw new Error(message);
      }

      const contentLengthHeader = response.headers.get('content-length');
      const totalBytes = contentLengthHeader ? Number(contentLengthHeader) : 0;
      const disposition = response.headers.get('content-disposition') || '';
      const fileMatch = disposition.match(/filename="([^"]+)"/i);
      const ext = video.mimeType === 'video/webm' ? 'webm' : 'mp4';
      const fallbackName = `hoppic-${video.creatorUsername}.${ext}`;
      const fileName = fileMatch?.[1] || fallbackName;

      const reader = response.body?.getReader();
      let blob: Blob;
      if (reader) {
        const chunks: BlobPart[] = [];
        let received = 0;
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          if (value) {
            chunks.push(value);
            received += value.byteLength;
            const pct = totalBytes > 0 ? Math.min(100, Math.round((received / totalBytes) * 100)) : null;
            setDownloadProgress({
              videoId: video.id,
              percent: pct,
              label:
                pct !== null
                  ? `Downloading ${pct}% · ${watermarkLabel}`
                  : `Downloading · ${watermarkLabel}`,
            });
          }
        }
        blob = new Blob(chunks, { type: video.mimeType || 'video/mp4' });
      } else {
        blob = await response.blob();
      }

      let finalBlob = blob;
      let finalExt = ext;
      let wasWatermarked = false;
      if (policy.watermarked && useWatermark) {
        setDownloadProgress({
          videoId: video.id,
          percent: 5,
          label: `Adding ${watermarkLabel} watermark...`,
        });
        const wmResult = await burnHopPicWatermark(blob, {
          watermarkLabel,
          includeCreatorHandle: video.watermarkIncludeCreator !== false,
          creatorUsername: video.creatorUsername,
          mimeType: video.mimeType,
          onProgress: (pct) => {
            setDownloadProgress({
              videoId: video.id,
              percent: pct,
              label: `Applying watermark ${pct}% · ${watermarkLabel}`,
            });
          },
        });
        finalBlob = wmResult.blob;
        finalExt = wmResult.ext;
        wasWatermarked = wmResult.watermarked;
      }

      const finalFileName = fileName.replace(/\.(mp4|webm)$/i, '') + `.${finalExt}`;
      const blobUrl = URL.createObjectURL(finalBlob);
      const anchor = document.createElement('a');
      anchor.href = blobUrl;
      anchor.download = finalFileName;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      setTimeout(() => URL.revokeObjectURL(blobUrl), 3000);

      onVideoUpdated({ ...video, downloadsCount: (video.downloadsCount || 0) + 1 });
      setDownloadProgress({
        videoId: video.id,
        percent: 100,
        label: wasWatermarked
          ? `Saved with ${watermarkLabel} watermark`
          : 'Saved without watermark',
      });
      setTimeout(() => {
        setDownloadProgress((curr) => (curr?.videoId === video.id ? null : curr));
      }, 2800);
    } catch (err) {
      setDownloadProgress(null);
      setDownloadError(err instanceof Error ? err.message : 'Unable to download video.');
    }
  }

  async function handleNotInterested(video: VideoRecord) {
    if (currentUser && video.creatorId === currentUser.id) {
      setMenuVideoId(null);
      setShareNotice('You cannot hide your own video with Not interested');
      setTimeout(() => setShareNotice(null), 2600);
      return;
    }
    let hiddenTags = video.hashtags || [];
    try {
      const res = await apiRequest<{ hiddenTags?: string[] }>(
        `/api/videos/${video.id}/not-interested`,
        { method: 'POST' },
      );
      if (Array.isArray(res?.hiddenTags)) {
        hiddenTags = res.hiddenTags;
      }
      if (currentUser) {
        await apiRequest(`/api/videos/${video.id}/signal`, {
          method: 'POST',
          body: JSON.stringify({ type: 'show_less' }),
        }).catch(() => {});
      }
    } catch {
      // still update local session view for guests
    }
    setMenuVideoId(null);
    setLastHiddenVideo(video);
    if (undoTimerRef.current) window.clearTimeout(undoTimerRef.current);
    undoTimerRef.current = window.setTimeout(() => setLastHiddenVideo(null), 7000);
    onVideoRemovedFromFeed?.(video.id, hiddenTags);
    setShareNotice("We'll show fewer clips like this");
    setTimeout(() => setShareNotice(null), 2600);
  }

  function handleUndoLastHidden() {
    if (!lastHiddenVideo) return;
    const video = lastHiddenVideo;
    setLastHiddenVideo(null);
    if (undoTimerRef.current) {
      window.clearTimeout(undoTimerRef.current);
      undoTimerRef.current = null;
    }
    onUndoNotInterested?.(video);
    setShareNotice('Video restored to your feed');
    setTimeout(() => setShareNotice(null), 2400);
  }

  async function handleRecSignal(video: VideoRecord, signalType: 'more_like_this' | 'show_less') {
    if (!currentUser) {
      onRequireAuth();
      return;
    }
    try {
      await apiRequest(`/api/videos/${video.id}/signal`, {
        method: 'POST',
        body: JSON.stringify({ type: signalType }),
      });
      setMenuVideoId(null);
      if (signalType === 'show_less') {
        onVideoRemovedFromFeed?.(video.id, video.hashtags || []);
      }
      setShareNotice(
        signalType === 'more_like_this'
          ? 'Preference saved · More topics like this'
          : 'Preference saved · Showing fewer like this',
      );
      setTimeout(() => setShareNotice(null), 2600);
      onUserRecPreferencesUpdated?.();
    } catch {
      // ignore
    }
  }

  async function handleOpenWhySeeing(video: VideoRecord) {
    setMenuSubView('why_seeing');
    setWhySeeingLoading(true);
    setWhySeeingData(null);
    try {
      const res = await apiRequest<RecommendationExplanation>(`/api/videos/${video.id}/why-seeing`);
      setWhySeeingData(res);
    } catch {
      setWhySeeingData(null);
    } finally {
      setWhySeeingLoading(false);
    }
  }

  async function handleResetRecommendations() {
    if (onRestoreHiddenVideos) {
      onRestoreHiddenVideos();
    } else if (currentUser) {
      await apiRequest('/api/recommendations/preferences', {
        method: 'POST',
        body: JSON.stringify({ reset: true }),
      }).catch(() => {});
    }
    setLastHiddenVideo(null);
    setMenuVideoId(null);
    setShareNotice('Hidden videos restored & recommendations reset');
    setTimeout(() => setShareNotice(null), 2800);
    onUserRecPreferencesUpdated?.();
  }

  async function handleSubmitAdReport(promotionId: string) {
    try {
      await apiRequest(`/api/promote/ads/${promotionId}/report`, {
        method: 'POST',
        body: JSON.stringify({ reason: adReportReason, details: 'Reported from feed sponsored card.' }),
      });
      setAdReportSent(true);
      setAdReportOpen(false);
    } catch {
      // ignore
    }
  }

  function handleChangeCommentHeight(next: CommentPanelHeightMode) {
    setLocalCommentHeight(next);
    onUpdateCommentHeight?.(next);
  }

  async function handleConfirmBlockCreator(video: VideoRecord) {
    if (!currentUser) {
      setMenuVideoId(null);
      onRequireAuth();
      return;
    }
    try {
      await apiRequest(`/api/users/${video.creatorId}/block`, { method: 'POST' });
      setMenuVideoId(null);
      onCreatorBlocked?.(video.creatorId);
      setShareNotice(`Blocked @${video.creatorUsername}`);
      setTimeout(() => setShareNotice(null), 2600);
    } catch (err) {
      setDownloadError(err instanceof Error ? err.message : 'Could not block creator.');
    }
  }

  async function handleSaveCreatorVideoEdits(e: React.FormEvent) {
    e.preventDefault();
    if (!menuVideo) return;
    setEditSaving(true);
    try {
      const res = await apiRequest<{ video: VideoRecord }>(`/api/videos/${menuVideo.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          title: editTitle,
          caption: editCaption,
          textOverlay: editOverlay,
          visibility: editVisibility,
          allowComments: editAllowComments,
          allowDownloads: editAllowDownloads,
          watermarkIncludeCreator: editWatermarkCreator,
        }),
      });
      onVideoUpdated(res.video);
      setMenuSubView('actions');
    } catch (err) {
      setDownloadError(err instanceof Error ? err.message : 'Could not save changes.');
    } finally {
      setEditSaving(false);
    }
  }

  async function submitComment(acknowledgeSecretWarning = false) {
    if (!currentVideo) return;
    if (!currentUser) {
      onRequireAuth();
      return;
    }
    setCommentError(null);
    const trimmed = commentBody.trim();
    const attachUrl = commentImageUrl.trim();
    if (!trimmed && !attachUrl) return;

    const detectedMime: 'image/jpeg' | 'image/gif' =
      commentAttachmentMime === 'image/gif' || /\.gif(\?|$)/i.test(attachUrl)
        ? 'image/gif'
        : 'image/jpeg';

    if (attachUrl) {
      const lower = attachUrl.toLowerCase();
      if (!validateCommentAttachmentMime(detectedMime) || lower.includes('.mp4') || lower.includes('.webm')) {
        setCommentError('Video comments are not permitted. Use images or GIFs only.');
        return;
      }
    }

    if (!acknowledgeSecretWarning && trimmed) {
      const localScan = scanForSecrets(trimmed);
      if (localScan.hasPotentialSecret) {
        setSecretFindings(localScan.findings);
        setSecretWarningOpen(true);
        return;
      }
    }

    try {
      const res = await apiRequest<{ comment: CommentRecord; user?: PrivateAccountDetails }>(
        `/api/videos/${currentVideo.id}/comments`,
        {
          method: 'POST',
          body: JSON.stringify({
            body: trimmed,
            parentId: replyTo?.id || null,
            imageAttachmentUrl: attachUrl || null,
            attachmentMime: attachUrl ? detectedMime : null,
            acknowledgeSecretWarning,
          }),
        },
      );
      setComments((prev) => [res.comment, ...prev]);
      onVideoUpdated({ ...currentVideo, commentsCount: currentVideo.commentsCount + 1 });
      if (res.user && onUserUpdated) onUserUpdated(res.user);
      setCommentBody('');
      setCommentImageUrl('');
      setCommentAttachmentMime('image/jpeg');
      setShowImageAttach(false);
      setReplyTo(null);
      setSecretWarningOpen(false);
    } catch (err) {
      if (err instanceof ApiError && err.data.secretWarning) {
        setSecretFindings((err.data.findings as SecretFinding[]) || []);
        setSecretWarningOpen(true);
      } else {
        setCommentError(err instanceof Error ? err.message : 'Unable to post comment.');
      }
    }
  }

  async function handleLikeComment(commentId: string) {
    if (!currentUser) {
      onRequireAuth();
      return;
    }
    await apiRequest(`/api/comments/${commentId}/like`, { method: 'POST' });
    setComments((prev) =>
      prev.map((c) =>
        c.id === commentId
          ? {
              ...c,
              viewerHasLiked: !c.viewerHasLiked,
              likesCount: c.viewerHasLiked ? Math.max(0, c.likesCount - 1) : c.likesCount + 1,
            }
          : c,
      ),
    );
  }

  async function handlePinComment(commentId: string) {
    try {
      const res = await apiRequest<{ isCreatorPick: boolean }>(`/api/comments/${commentId}/pin`, {
        method: 'POST',
      });
      setComments((prev) =>
        prev.map((c) => (c.id === commentId ? { ...c, isCreatorPick: res.isCreatorPick } : c)),
      );
    } catch (err) {
      setCommentError(err instanceof Error ? err.message : 'Could not update Creator Pick.');
    }
  }

  const sortedComments = [...comments].sort((a, b) => {
    if (commentsTab === 'picks') {
      return Number(b.isCreatorPick) - Number(a.isCreatorPick);
    }
    if (commentsTab === 'top') {
      return b.likesCount - a.likesCount;
    }
    return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
  });

  const displayedComments =
    commentsTab === 'picks' ? sortedComments.filter((c) => c.isCreatorPick) : sortedComments;

  const ConversationPanel = (
    <div className="hp-panel-surface flex h-full flex-col text-[var(--hp-text)]">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--hp-border)] px-4 py-3">
        <div>
          <h2 className="text-base font-semibold">Comments</h2>
          <p className="text-xs text-[var(--hp-muted)] tabular-nums">
            {comments.length} {comments.length === 1 ? 'reply' : 'replies'}
          </p>
        </div>
        <div className="flex items-center gap-1">
          <div
            role="group"
            aria-label="Comments panel height"
            className="flex xl:hidden items-center rounded-lg border border-[var(--hp-border)] bg-[var(--hp-bg)]/70 p-0.5 text-[10px]"
          >
            {(['compact', 'standard', 'tall'] as const).map((mode) => (
              <button
                key={mode}
                type="button"
                onClick={() => handleChangeCommentHeight(mode)}
                className={`min-h-[26px] rounded px-2 font-medium capitalize transition-colors ${
                  commentHeight === mode
                    ? 'bg-[var(--hp-accent)] text-[var(--hp-accent-text)]'
                    : 'text-[var(--hp-muted)] hover:text-[var(--hp-text)]'
                }`}
              >
                {mode}
              </button>
            ))}
          </div>
          {commentsOpenMobile && (
            <button
              type="button"
              onClick={() => setCommentsOpenMobile(false)}
              aria-label="Close Comments panel"
              className="flex h-9 w-9 items-center justify-center rounded-lg text-[var(--hp-muted)] hover:bg-[var(--hp-surface-2)]"
            >
              <X className="h-5 w-5" />
            </button>
          )}
        </div>
      </div>

      <div className="flex gap-1 border-b border-[var(--hp-border)] px-4 py-2">
        {(['top', 'newest', 'picks'] as const).map((tab) => (
          <button
            key={tab}
            type="button"
            onClick={() => setCommentsTab(tab)}
            className={`min-h-[34px] rounded-md px-3 text-xs font-medium whitespace-nowrap transition-colors ${
              commentsTab === tab
                ? 'bg-[var(--hp-surface-2)] text-[var(--hp-text)] font-semibold'
                : 'text-[var(--hp-muted)] hover:text-[var(--hp-text)]'
            }`}
          >
            {tab === 'top' ? 'Top' : tab === 'newest' ? 'Newest' : 'Creator Picks'}
          </button>
        ))}
      </div>

      <div className="flex-1 overflow-y-auto px-4 py-3 space-y-2.5">
        {commentsLoading && <p className="text-xs text-[var(--hp-muted)]">Loading comments...</p>}
        {!commentsLoading && displayedComments.length === 0 && (
          <p className="py-6 text-center text-sm text-[var(--hp-muted)]">
            {commentsTab === 'picks'
              ? 'No Creator Picks pinned yet (max 3 per video).'
              : 'No comments yet. Be the first to reply.'}
          </p>
        )}
        {displayedComments.map((c) => {
          const isReply = Boolean(c.parentId);
          const isVideoCreator = Boolean(currentVideo && c.authorId === currentVideo.creatorId);
          const relativeTime = formatRelativeCommentTime(c.createdAt);
          const avatarInitials = (c.authorDisplayName || c.authorUsername || 'HP')
            .trim()
            .slice(0, 2)
            .toUpperCase();
          return (
            <div
              key={c.id}
              className={`rounded-lg border border-[var(--hp-border)] bg-[var(--hp-bg)] p-3 ${
                isReply ? 'ml-5' : ''
              }`}
            >
              <div className="flex items-start gap-2.5 min-w-0">
                <button
                  type="button"
                  onClick={() => {
                    setCommentsOpenMobile(false);
                    onOpenCreatorProfile(c.authorId);
                  }}
                  aria-label={`Open @${c.authorUsername} profile`}
                  className="mt-0.5 shrink-0 rounded-full focus:outline-none focus:ring-2 focus:ring-[var(--hp-brand)]"
                >
                  {c.authorAvatarUrl ? (
                    <img
                      src={c.authorAvatarUrl}
                      alt={c.authorDisplayName || c.authorUsername}
                      referrerPolicy="no-referrer"
                      className="h-7 w-7 rounded-full border border-[var(--hp-border-strong)] object-cover bg-[var(--hp-surface)]"
                    />
                  ) : (
                    <span className="flex h-7 w-7 items-center justify-center rounded-full border border-[var(--hp-border-strong)] bg-[var(--hp-surface)] text-[10px] font-bold text-[var(--hp-text)]">
                      {avatarInitials}
                    </span>
                  )}
                </button>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5 text-xs">
                    <button
                      type="button"
                      onClick={() => {
                        setCommentsOpenMobile(false);
                        onOpenCreatorProfile(c.authorId);
                      }}
                      className="font-semibold text-[var(--hp-text)] hover:underline truncate"
                    >
                      @{c.authorUsername}
                    </button>
                    {isVideoCreator && (
                      <span className="rounded bg-[var(--hp-brand)]/20 px-1.5 py-0.5 text-[10px] font-semibold text-[var(--hp-brand)]">
                        Creator
                      </span>
                    )}
                    {c.isCreatorPick && (
                      <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--hp-text)]">
                        <Pin className="h-3 w-3" />
                        Creator Pick
                      </span>
                    )}
                    {relativeTime && (
                      <span className="ml-auto text-[11px] text-[var(--hp-muted)]">{relativeTime}</span>
                    )}
                  </div>
                  {c.body && (
                    <p className="mt-1 text-sm text-[var(--hp-text)] break-words leading-relaxed">
                      {c.body}
                    </p>
                  )}
                  {c.imageAttachmentUrl && (
                    <img
                      src={c.imageAttachmentUrl}
                      alt="Comment media"
                      referrerPolicy="no-referrer"
                      className="mt-2 max-h-48 w-auto max-w-full rounded-xl object-cover shadow-sm"
                    />
                  )}
                </div>
              </div>
              <div className="mt-2 flex items-center gap-3 text-xs text-[var(--hp-muted)]">
                <button
                  type="button"
                  onClick={() => handleLikeComment(c.id)}
                  className={`inline-flex items-center gap-1 py-1 hover:text-[var(--hp-text)] ${
                    c.viewerHasLiked ? 'text-rose-500 font-semibold' : ''
                  }`}
                >
                  <Heart className={`h-3.5 w-3.5 ${c.viewerHasLiked ? 'fill-rose-500' : ''}`} />
                  <span className="tabular-nums">{c.likesCount}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setReplyTo(c)}
                  className="py-1 hover:text-[var(--hp-text)]"
                >
                  Reply
                </button>
                {currentVideo && currentUser?.id === currentVideo.creatorId && (
                  <button
                    type="button"
                    onClick={() => handlePinComment(c.id)}
                    className="py-1 hover:text-[var(--hp-text)]"
                  >
                    {c.isCreatorPick ? 'Unpin' : 'Pin Pick'}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() =>
                    onOpenReportModal({
                      targetType: 'comment',
                      targetId: c.id,
                      targetLabel: `Comment by @${c.authorUsername}`,
                    })
                  }
                  className="ml-auto py-1 hover:text-[var(--hp-warn-text)]"
                >
                  Report
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {/* Composer */}
      <div className="border-t border-[var(--hp-border)] p-3 space-y-2">
        {replyTo && (
          <div className="flex items-center justify-between text-xs text-[var(--hp-muted)]">
            <span>Replying to @{replyTo.authorUsername}</span>
            <button type="button" onClick={() => setReplyTo(null)} className="text-[var(--hp-text)] underline">
              Cancel
            </button>
          </div>
        )}
        {commentError && (
          <p style={{ color: 'var(--hp-danger-text)' }} className="text-xs">
            {commentError}
          </p>
        )}
        {showImageAttach && (
          <input
            type="url"
            value={commentImageUrl}
            onChange={(e) => {
              setCommentImageUrl(e.target.value);
              setCommentAttachmentMime(/\.gif(\?|$)/i.test(e.target.value) ? 'image/gif' : 'image/jpeg');
            }}
            placeholder="Paste image or GIF URL..."
            className="w-full min-h-[38px] rounded-xl border border-white/10 bg-[var(--hp-bg)] px-3 text-xs text-[var(--hp-text)] focus:border-[var(--hp-brand)] focus:outline-none"
          />
        )}
        {commentImageUrl.trim() && (
          <div className="relative inline-block overflow-hidden rounded-xl bg-black/40">
            <img
              src={commentImageUrl}
              alt="Selected comment media"
              referrerPolicy="no-referrer"
              className="max-h-24 rounded-xl object-cover"
            />
            <button
              type="button"
              onClick={() => {
                setCommentImageUrl('');
                setCommentAttachmentMime('image/jpeg');
              }}
              aria-label="Remove attachment"
              className="absolute right-1 top-1 flex h-6 w-6 items-center justify-center rounded-full bg-black/75 text-white hover:bg-black"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => {
              if (!currentUser) {
                onRequireAuth();
                return;
              }
              setCommentGifOpen(true);
            }}
            aria-label="Attach GIF to comment"
            title="Add GIF"
            className="flex h-9 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-[var(--hp-bg)] px-2 text-[10px] font-bold tracking-tight text-[var(--hp-text)] transition hover:bg-white/10"
          >
            GIF
          </button>
          <button
            type="button"
            onClick={() => setShowImageAttach((v) => !v)}
            aria-label="Attach image to comment"
            title="Paste image URL"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-[var(--hp-bg)] text-[var(--hp-muted)] transition hover:text-[var(--hp-text)]"
          >
            <ImageIcon className="h-4 w-4" />
          </button>
          <input
            type="text"
            aria-label="Add a comment"
            value={commentBody}
            onChange={(e) => setCommentBody(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                submitComment(false);
              }
            }}
            placeholder={currentUser ? 'Add a comment...' : 'Sign in to comment...'}
            className="min-w-0 flex-1 min-h-[36px] rounded-xl border border-white/10 bg-[var(--hp-bg)] px-3 text-xs sm:text-sm text-[var(--hp-text)] placeholder:text-[var(--hp-muted)]/60 focus:border-white/25 focus:outline-none"
          />
          <button
            type="button"
            onClick={() => submitComment(false)}
            className="min-h-[36px] shrink-0 rounded-xl bg-[var(--hp-accent)] px-3 text-xs font-semibold text-[var(--hp-accent-text)] transition hover:opacity-90"
          >
            Post
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="relative flex h-full w-full overflow-hidden bg-[var(--hp-bg)]">
      {/* Desktop Cinema Stage + Full-Height Right Comments Dock */}
      <div className="flex h-full w-full min-w-0 items-center overflow-hidden">
        <div className="hp-glass-stage-halo relative flex h-full min-w-0 flex-1 items-center justify-center gap-5 bg-[var(--hp-bg)] lg:bg-[#0C0D0F] lg:px-6 lg:py-4">
        <div
          className={`relative h-full w-full overflow-hidden lg:flex-none lg:h-[min(100%,calc(100vh-2rem))] lg:w-auto lg:max-w-full lg:aspect-[9/16] lg:rounded-2xl lg:border lg:border-white/15 lg:shadow-[0_28px_90px_rgba(0,0,0,0.72),0_0_0_1px_rgba(255,255,255,0.06)] ${
            videos.length > 0 ? 'bg-black' : 'bg-[var(--hp-surface)]'
          }`}
        >
          {/* TOP EDGE OVERLAY: HopPic badge, frosted feed tabs, HopMoments & Topics (Search lives strictly in bottom/side nav) */}
          <div
            className={`pointer-events-none absolute inset-x-0 top-0 z-20 px-3 sm:px-4 pt-3 ${
              videos.length > 0
                ? 'bg-gradient-to-b from-black/68 via-black/22 to-transparent pb-7'
                : 'hp-glass-chrome border-b border-[var(--hp-glass-border)] pb-3'
            }`}
          >
            <div className="pointer-events-auto flex items-center justify-between gap-1.5">
              <div className="shrink-0 lg:hidden">
                <HopPicLogo
                  size="xs"
                  showWordmark={false}
                  wordmarkTone={videos.length > 0 ? 'light' : 'theme'}
                  variant="badge"
                />
              </div>
              <div
                className={`flex min-w-0 flex-1 max-w-full items-center justify-between gap-0.5 rounded-xl p-1 lg:flex-initial lg:justify-start ${
                  videos.length > 0
                    ? 'border border-white/20 bg-black/42 backdrop-blur-xl backdrop-saturate-150 shadow-[inset_0_1px_0_rgba(255,255,255,0.20),0_10px_28px_rgba(0,0,0,0.42)]'
                    : 'border border-[var(--hp-glass-border)] bg-[var(--hp-bg)]/60'
                }`}
              >
                <button
                  type="button"
                  onClick={() => onTabChange('for_you')}
                  className={`min-h-[28px] shrink-0 rounded-lg px-1.5 text-[11px] font-semibold whitespace-nowrap transition-colors ${
                    videos.length > 0
                      ? activeTab === 'for_you'
                        ? 'bg-white text-[#12161f] shadow-sm'
                        : 'text-white/80 hover:text-white'
                      : activeTab === 'for_you'
                      ? 'bg-[var(--hp-accent)] text-[var(--hp-accent-text)]'
                      : 'text-[var(--hp-muted)] hover:text-[var(--hp-text)]'
                  }`}
                >
                  For You
                </button>
                <button
                  type="button"
                  onClick={() => onTabChange('following')}
                  className={`min-h-[28px] shrink-0 rounded-lg px-1.5 text-[11px] font-semibold whitespace-nowrap transition-colors ${
                    videos.length > 0
                      ? activeTab === 'following'
                        ? 'bg-white text-[#12161f] shadow-sm'
                        : 'text-white/80 hover:text-white'
                      : activeTab === 'following'
                      ? 'bg-[var(--hp-accent)] text-[var(--hp-accent-text)]'
                      : 'text-[var(--hp-muted)] hover:text-[var(--hp-text)]'
                  }`}
                >
                  Following
                </button>
                <button
                  type="button"
                  onClick={() => onTabChange('trending')}
                  className={`inline-flex min-h-[28px] shrink-0 items-center gap-1 rounded-lg px-1.5 text-[11px] font-semibold whitespace-nowrap transition-colors ${
                    videos.length > 0
                      ? activeTab === 'trending'
                        ? 'bg-white text-[#12161f] shadow-sm'
                        : 'text-white/80 hover:text-white'
                      : activeTab === 'trending'
                      ? 'bg-[var(--hp-accent)] text-[var(--hp-accent-text)]'
                      : 'text-[var(--hp-muted)] hover:text-[var(--hp-text)]'
                  }`}
                >
                  <span>Trending</span>
                </button>
                {onOpenLive && (
                  <button
                    type="button"
                    onClick={onOpenLive}
                    aria-label="HopPic LIVE"
                    title="HopPic LIVE"
                    className={`inline-flex min-h-[28px] shrink-0 items-center gap-1 rounded-lg px-1.5 text-[11px] font-semibold whitespace-nowrap transition-colors ${
                      videos.length > 0
                        ? 'text-rose-200 hover:bg-rose-500/20 hover:text-white'
                        : 'text-[var(--hp-muted)] hover:text-[var(--hp-text)]'
                    }`}
                  >
                    <Radio className="h-3.5 w-3.5 shrink-0 text-rose-400" />
                    <span className="hidden sm:inline">LIVE</span>
                  </button>
                )}
                {onOpenDiscover && (
                  <button
                    type="button"
                    onClick={() => onOpenDiscover()}
                    className={`hidden sm:inline-flex lg:hidden min-h-[28px] shrink-0 items-center gap-1 rounded-lg px-1.5 text-[11px] font-semibold whitespace-nowrap transition-colors ${
                      videos.length > 0
                        ? 'text-white/80 hover:bg-white/10 hover:text-white'
                        : 'text-[var(--hp-muted)] hover:text-[var(--hp-text)]'
                    }`}
                  >
                    <span>Explore</span>
                  </button>
                )}
                {onOpenCommunities && (
                  <button
                    type="button"
                    onClick={onOpenCommunities}
                    className={`hidden sm:inline-flex lg:hidden min-h-[28px] shrink-0 items-center gap-1 rounded-lg px-1.5 text-[11px] font-semibold whitespace-nowrap transition-colors ${
                      videos.length > 0
                        ? 'text-white/80 hover:bg-white/10 hover:text-white'
                        : 'text-[var(--hp-muted)] hover:text-[var(--hp-text)]'
                    }`}
                  >
                    <span>Groups</span>
                  </button>
                )}
              </div>
              <div className="flex shrink-0 items-center gap-1.5">
                {onOpenDiscover && (
                  <button
                    type="button"
                    onClick={() => onOpenDiscover()}
                    aria-label="Search HopPic"
                    title="Search"
                    className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl transition-colors lg:hidden ${
                      videos.length > 0
                        ? 'border border-white/15 bg-black/50 text-white backdrop-blur-md hover:bg-black/70'
                        : 'border border-[var(--hp-border)] bg-[var(--hp-bg)] text-[var(--hp-text)] hover:bg-[var(--hp-surface-2)]'
                    }`}
                  >
                    <Search className="h-4 w-4" />
                  </button>
                )}
                {onOpenMoments && (
                  <button
                    type="button"
                    onClick={onOpenMoments}
                    aria-label="Open HopMoments"
                    title="HopMoments"
                    className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl transition-colors ${
                      videos.length > 0
                        ? 'border border-white/15 bg-black/50 text-white backdrop-blur-md hover:bg-black/70'
                        : 'border border-[var(--hp-border)] bg-[var(--hp-bg)] text-[var(--hp-text)] hover:bg-[var(--hp-surface-2)]'
                    }`}
                  >
                    <Sparkles className="h-4 w-4 text-white/90" />
                  </button>
                )}
                {onTopicChange && (
                  <button
                    type="button"
                    onClick={() => setTopicsOpen((v) => !v)}
                    aria-label="Filter discovery topics"
                    title={feedTopic === 'All' ? 'Filter topics' : `Topic: ${feedTopic}`}
                    className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl transition-colors ${
                      videos.length > 0
                        ? topicsOpen || feedTopic !== 'All'
                          ? 'bg-white text-[#202124] shadow-sm'
                          : 'border border-white/15 bg-black/50 text-white backdrop-blur-md hover:bg-black/70'
                        : 'border border-[var(--hp-border)] bg-[var(--hp-bg)] text-[var(--hp-text)] hover:bg-[var(--hp-surface-2)]'
                    }`}
                  >
                    <SlidersHorizontal className="h-4 w-4" />
                  </button>
                )}
              </div>
            </div>

            {onTopicChange && (topicsOpen || feedTopic !== 'All') && (
              <div className="pointer-events-auto mt-2.5 flex flex-wrap items-center gap-1.5 pb-0.5">
                {(['All', ...DISCOVERY_TOPICS] as const).map((topic) => (
                  <button
                    key={topic}
                    type="button"
                    onClick={() => onTopicChange(topic)}
                    className={`shrink-0 whitespace-nowrap rounded-lg px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                      feedTopic === topic
                        ? 'bg-white text-[#202124]'
                        : 'border border-white/10 bg-black/55 text-white/85 backdrop-blur-md hover:bg-black/75'
                    }`}
                  >
                    {topic}
                  </button>
                ))}
              </div>
            )}

            {statuses.length > 0 && !topicsOpen && (
              <div className="pointer-events-auto mt-2.5 flex flex-wrap items-center gap-1.5 pb-0.5">
                {statuses.slice(0, 6).map((story) => (
                  <button
                    key={story.id}
                    type="button"
                    onClick={() => handleOpenStatusStory(story)}
                    className="flex shrink-0 items-center gap-1.5 rounded-lg border border-white/15 bg-black/55 px-2 py-1 text-left text-[11px] font-medium text-white backdrop-blur-md hover:bg-black/75"
                  >
                    {story.avatarUrl ? (
                      <img
                        src={story.avatarUrl}
                        alt={story.displayName}
                        className="h-5 w-5 rounded-full object-cover ring-1 ring-[var(--hp-brand)]"
                      />
                    ) : (
                      <span className="flex h-5 w-5 items-center justify-center rounded-full bg-white/15 text-[10px] font-bold">
                        {story.displayName.slice(0, 1).toUpperCase()}
                      </span>
                    )}
                    <span className="max-w-[76px] truncate">@{story.username}</span>
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* SEARCH SAFETY RESTRICTION CARD OR SNAP-SCROLL CONTAINER */}
          {openingVideo && (
            <div className="pointer-events-none absolute inset-0 z-40 flex items-center justify-center bg-black/55 backdrop-blur-md">
              <div className="hp-glass-chip flex items-center gap-2.5 rounded-2xl px-4 py-2.5 text-sm font-semibold text-white">
                <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/30 border-t-white" />
                <span>Opening video...</span>
              </div>
            </div>
          )}
          {feedRestricted ? (
            <div className="flex h-full w-full items-center justify-center overflow-y-auto bg-[var(--hp-bg)] px-4 pt-16 pb-20">
              <SearchRestrictedCard
                query={feedRestricted.query}
                category={feedRestricted.category}
                reason={feedRestricted.reason}
                onFindSupport={() => onFindSupport?.()}
                onReturnHome={() => {
                  onSearchChange('');
                  onResetFeedSearch?.();
                }}
              />
            </div>
          ) : videos.length > 0 ? (
            <div
              ref={feedScrollerRef}
              data-active-index={clampedIndex}
              onTouchStart={handleFeedTouchStart}
              onTouchMove={handleFeedTouchMove}
              onTouchEnd={handleFeedGestureEnd}
              onTouchCancel={handleFeedGestureEnd}
              onWheel={handleFeedWheel}
              style={
                swipeLeftDx < 0
                  ? { transform: `translate3d(${swipeLeftDx}px, 0, 0)`, transition: 'none' }
                  : undefined
              }
              onScroll={() => {
                if (!isUserHoldingRef.current) {
                  scheduleSettleCommit(120);
                }
              }}
              className="hp-scroll-contain h-full w-full overflow-y-scroll snap-y snap-mandatory touch-pan-y no-scrollbar"
            >
              {videos.map((video, idx) => {
                const isInWindow = Math.abs(idx - clampedIndex) <= 2;
                if (!isInWindow) {
                  return (
                    <div
                      key={video.id}
                      ref={(el) => {
                        slideRefs.current[idx] = el;
                      }}
                      data-video-index={idx}
                      className="relative h-full w-full shrink-0 snap-start snap-always bg-black"
                    />
                  );
                }

                const isBuffering = Boolean(bufferingById[video.id]);
                const playbackError = errorById[video.id] || null;
                const isPaused = Boolean(pausedById[video.id]);
                const resolvedMode =
                  video.playbackMode === 'upgraded_embed' && video.externalEmbedUrl
                    ? 'upgraded_embed'
                    : video.playbackMode === 'poster_link' || (!video.videoUrl && !video.externalEmbedUrl)
                    ? 'poster_link'
                    : 'native_video';
                const isNearActive = Math.abs(idx - clampedIndex) <= 1;
                const videoFilterCss = getVideoFilterCss(video.videoFilter);

                return (
                  <div
                    key={video.id}
                    ref={(el) => {
                      slideRefs.current[idx] = el;
                    }}
                    data-video-index={idx}
                    className="relative h-full w-full shrink-0 snap-start snap-always overflow-hidden bg-black"
                  >
                    {/* Live Swipe-Left Creator Profile Peek Indicator */}
                    {idx === clampedIndex && swipeLeftDx < -12 && (
                      <div
                        className="pointer-events-none fixed right-2 top-1/2 z-[60] flex -translate-y-1/2 flex-col items-center gap-1 rounded-2xl border border-[var(--hp-border-strong)] bg-[var(--hp-surface)]/95 px-3 py-3 text-[var(--hp-text)] shadow-2xl"
                        style={{
                          opacity: Math.min(1, Math.abs(swipeLeftDx) / 80),
                          transform: `translate3d(${Math.max(0, 24 + swipeLeftDx * 0.25)}px, -50%, 0)`,
                        }}
                      >
                        <div className="flex h-10 w-10 items-center justify-center rounded-full bg-[var(--hp-accent)] text-xs font-black text-[var(--hp-accent-text)]">
                          {(video.creatorDisplayName || video.creatorUsername || 'C').slice(0, 1).toUpperCase()}
                        </div>
                        <span className="max-w-[82px] truncate text-[10px] font-bold">
                          @{video.creatorUsername}
                        </span>
                        <span className="text-[9px] font-semibold text-[var(--hp-muted)]">
                          {swipeLeftDx <= -78 ? 'Release' : 'Profile'}
                        </span>
                      </div>
                    )}
                    {/* CENTRE OF SCREEN: NATIVE VIDEO OR UPGRADED CHROMELESS EXTERNAL PLAYER */}
                    {resolvedMode === 'upgraded_embed' && video.externalEmbedUrl ? (() => {
                      const sourceHint = `${video.externalPlatform || ''} ${video.externalSourceUrl || ''} ${video.externalEmbedUrl || ''}`.toLowerCase();
                      const isPortraitEmbed =
                        sourceHint.includes('tiktok.com') ||
                        sourceHint.includes('/shorts/') ||
                        sourceHint.includes('youtube shorts') ||
                        sourceHint.includes('/reel/');
                      const isYouTubeEmbed =
                        sourceHint.includes('youtube-nocookie.com') ||
                        sourceHint.includes('youtube.com') ||
                        sourceHint.includes('youtu.be');
                      const showLiveEmbed =
                        idx === clampedIndex &&
                        Boolean(embedPlayingById[video.id]) &&
                        !embedBlockedById[video.id] &&
                        !(isYouTubeEmbed && isPaused);
                      return (
                        <div
                          className="relative flex h-full w-full items-center justify-center overflow-hidden bg-black"
                          style={videoFilterCss !== 'none' ? { filter: videoFilterCss } : undefined}
                        >
                          {/* Ambient blurred backdrop for landscape clips (TikTok / YouTube style) */}
                          {!isPortraitEmbed && video.posterUrl && (
                            <img
                              src={video.posterUrl}
                              alt=""
                              aria-hidden="true"
                              loading={idx === clampedIndex ? 'eager' : 'lazy'}
                              decoding="async"
                              referrerPolicy="no-referrer"
                              className="pointer-events-none absolute inset-0 h-full w-full scale-110 object-cover opacity-45 blur-2xl"
                            />
                          )}
                          {idx === clampedIndex && (
                            <div
                              className={
                                isPortraitEmbed
                                  ? 'relative z-[1] h-full w-full overflow-hidden bg-black'
                                  : 'relative z-[1] aspect-video w-full overflow-hidden bg-black shadow-2xl'
                              }
                            >
                              <iframe
                                ref={(el) => {
                                  iframeRefs.current[video.id] = el;
                                }}
                                src={buildSafeEmbedSrc(video.externalEmbedUrl)}
                                title={video.title}
                                allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
                                referrerPolicy="strict-origin-when-cross-origin"
                                onLoad={() => {
                                  sendEmbedCommand(video, 'handshake');
                                  setTimeout(() => sendEmbedCommand(video, 'handshake'), 600);
                                  sendEmbedCommand(video, !isPaused ? 'play' : 'pause');
                                  sendEmbedCommand(video, 'unmute');
                                  if (!isYouTubeEmbed) {
                                    window.setTimeout(() => {
                                      setEmbedPlayingById((prev) =>
                                        prev[video.id] ? prev : { ...prev, [video.id]: true },
                                      );
                                    }, 1400);
                                  }
                                }}
                                className={`pointer-events-none h-full w-full border-0 ${
                                  isYouTubeEmbed
                                    ? isPortraitEmbed
                                      ? 'scale-[1.12]'
                                      : 'scale-[1.16]'
                                    : ''
                                }`}
                              />
                            </div>
                          )}
                        {/* Native HopPic HD poster cover shields third-party loading, pause chrome & bot UI */}
                        <div
                          className={`pointer-events-none absolute inset-0 z-[2] bg-[#141518] transition-opacity duration-300 ${
                            showLiveEmbed ? 'opacity-0' : 'opacity-100'
                          }`}
                        >
                          {video.posterUrl && (
                            <img
                              src={video.posterUrl}
                              alt={video.title}
                              loading={idx === clampedIndex ? 'eager' : 'lazy'}
                              decoding="async"
                              referrerPolicy="no-referrer"
                              className="h-full w-full object-cover opacity-85"
                            />
                          )}
                          <div className="absolute inset-0 bg-gradient-to-b from-black/45 via-black/15 to-black/75" />
                        </div>
                        <button
                          type="button"
                          aria-label={isPaused ? `Play ${video.title}` : `Pause ${video.title}`}
                          onClick={() => {
                            if (suppressClickRef.current) {
                              suppressClickRef.current = false;
                              return;
                            }
                            if (isYouTubeEmbed && !embedPlayingById[video.id]) {
                              setPausedById((prev) => ({ ...prev, [video.id]: false }));
                              sendEmbedCommand(video, 'handshake');
                              sendEmbedCommand(video, 'play');
                              sendEmbedCommand(video, 'unmute');
                              return;
                            }
                            togglePlayPause(video);
                          }}
                          onDoubleClick={(e) => handleDoubleTapLike(video, e)}
                          className="absolute inset-0 z-10 cursor-pointer bg-transparent"
                        />
                        {isYouTubeEmbed && !showLiveEmbed && !embedBlockedById[video.id] && idx === clampedIndex && (
                          <div className="pointer-events-none absolute inset-0 z-[11] flex items-center justify-center">
                            <span className="flex h-16 w-16 items-center justify-center rounded-full border border-white/25 bg-black/50 text-white shadow-2xl backdrop-blur-md">
                              <Play className="ml-0.5 h-7 w-7 fill-white" />
                            </span>
                          </div>
                        )}
                        {embedBlockedById[video.id] && (
                          <div className="pointer-events-none absolute inset-0 z-[12] flex items-center justify-center px-6">
                            <button
                              type="button"
                              onClick={() => {
                                setEmbedBlockedById((prev) => ({ ...prev, [video.id]: false }));
                                setEmbedPlayingById((prev) => ({ ...prev, [video.id]: false }));
                                sendEmbedCommand(video, 'handshake');
                                sendEmbedCommand(video, 'play');
                              }}
                              className="pointer-events-auto inline-flex min-h-[42px] items-center gap-2 rounded-lg border border-white/25 bg-black/75 px-4 py-2 text-xs font-semibold text-white backdrop-blur-md hover:bg-black/90"
                            >
                              <RotateCcw className="h-3.5 w-3.5" />
                              <span>Tap to reload player</span>
                            </button>
                          </div>
                        )}
                        </div>
                      );
                    })() : resolvedMode === 'poster_link' ? (
                      <div
                        className="relative flex h-full w-full items-center justify-center bg-[#18191c]"
                        style={videoFilterCss !== 'none' ? { filter: videoFilterCss } : undefined}
                      >
                        {video.posterUrl && (
                          <img
                            src={video.posterUrl}
                            alt={video.title}
                            loading={idx === clampedIndex ? 'eager' : 'lazy'}
                            decoding="async"
                            referrerPolicy="no-referrer"
                            className="absolute inset-0 h-full w-full object-cover opacity-75"
                          />
                        )}
                        <div className="relative z-10 mx-6 max-w-xs rounded-xl border border-white/15 bg-black/75 p-5 text-center text-white backdrop-blur-md">
                          <Globe className="mx-auto h-6 w-6 text-white/85" />
                          <div className="mt-2 text-sm font-semibold leading-snug">{video.title}</div>
                        </div>
                      </div>
                    ) : (
                      <>
                        <video
                          ref={(el) => {
                            videoRefs.current[video.id] = el;
                          }}
                          src={isNearActive ? video.videoUrl : undefined}
                          poster={video.posterUrl || undefined}
                          playsInline
                          loop
                          muted={false}
                          disablePictureInPicture
                          controlsList="nodownload noplaybackrate noremoteplayback"
                          onContextMenu={(e) => e.preventDefault()}
                          style={videoFilterCss !== 'none' ? { filter: videoFilterCss } : undefined}
                          preload={getVideoPreloadLevel({
                            index: idx,
                            activeIndex: clampedIndex,
                            dataSaverMode: Boolean(currentUser?.dataSaverMode),
                          })}
                          onLoadedMetadata={(e) => {
                            const restoreAt = pendingSeekRestoreRef.current[video.id];
                            if (restoreAt != null && restoreAt > 0.25 && Number.isFinite(e.currentTarget.duration)) {
                              pendingSeekRestoreRef.current[video.id] = null;
                              e.currentTarget.currentTime = Math.min(restoreAt, Math.max(0, e.currentTarget.duration - 0.5));
                            }
                          }}
                          onLoadedData={() => {
                            setBufferingById((prev) => (prev[video.id] ? { ...prev, [video.id]: false } : prev));
                          }}
                          onTimeUpdate={(e) => {
                            const el = e.currentTarget;
                            lastPlaybackSampleRef.current[video.id] = el.currentTime;
                            stallSinceRef.current[video.id] = null;
                            if (Number.isFinite(el.duration) && el.duration > 0) {
                              const nextPct = Math.min(100, Math.max(0, (el.currentTime / el.duration) * 100));
                              setProgressById((prev) => {
                                const prevPct = prev[video.id] ?? 0;
                                if (Math.abs(nextPct - prevPct) < 0.6 && nextPct < 99.5) return prev;
                                return { ...prev, [video.id]: nextPct };
                              });
                            }
                            const trimCheck = shouldManualTrimSeek({
                              currentTime: el.currentTime,
                              mediaDuration: el.duration,
                              trimStartSec: video.trimStartSec,
                              trimEndSec: video.trimEndSec,
                            });
                            if (trimCheck.shouldSeek) {
                              el.currentTime = trimCheck.targetTime;
                            }
                            const audioEl = audioRefs.current[video.id];
                            if (audioEl && !audioEl.paused) {
                              const drift = shouldSyncAudioDrift({
                                videoTime: el.currentTime,
                                audioTime: audioEl.currentTime,
                                audioDuration: audioEl.duration,
                              });
                              if (drift.shouldSeek) {
                                audioEl.currentTime = drift.targetTime;
                              }
                            }
                          }}
                          onWaiting={() => {
                            if (idx === clampedIndex && !pausedById[video.id]) {
                              stallSinceRef.current[video.id] = stallSinceRef.current[video.id] ?? Date.now();
                              setBufferingById((prev) => (prev[video.id] ? prev : { ...prev, [video.id]: true }));
                              audioRefs.current[video.id]?.pause();
                            }
                          }}
                          onStalled={() => {
                            if (idx === clampedIndex && !pausedById[video.id]) {
                              stallSinceRef.current[video.id] = stallSinceRef.current[video.id] ?? Date.now();
                              setBufferingById((prev) => (prev[video.id] ? prev : { ...prev, [video.id]: true }));
                              audioRefs.current[video.id]?.pause();
                            }
                          }}
                          onCanPlayThrough={() => {
                            setBufferingById((prev) => (prev[video.id] ? { ...prev, [video.id]: false } : prev));
                            if (idx === clampedIndex && !pausedById[video.id]) {
                              const el = videoRefs.current[video.id];
                              if (el?.paused) el.play().catch(() => {});
                            }
                          }}
                          onPlaying={() => {
                            stallSinceRef.current[video.id] = null;
                            retryCountRef.current[video.id] = 0;
                            setBufferingById((prev) => (prev[video.id] ? { ...prev, [video.id]: false } : prev));
                            setErrorById((prev) => (prev[video.id] ? { ...prev, [video.id]: null } : prev));
                            const audioEl = audioRefs.current[video.id];
                            if (audioEl && idx === clampedIndex && !pausedById[video.id]) {
                              audioEl.muted = false;
                              audioEl.volume = 1;
                              audioEl.play().catch(() => {});
                            }
                          }}
                          onEnded={(e) => {
                            if (idx === clampedIndex && !pausedById[video.id]) {
                              e.currentTarget.currentTime = video.trimStartSec > 0.05 ? video.trimStartSec : 0;
                              e.currentTarget.play().catch(() => {});
                            }
                          }}
                          onCanPlay={() =>
                            setBufferingById((prev) => (prev[video.id] ? { ...prev, [video.id]: false } : prev))
                          }
                          onError={() => {
                            setBufferingById((prev) => ({ ...prev, [video.id]: false }));
                            setErrorById((prev) => ({
                              ...prev,
                              [video.id]: 'This video could not be played in this browser.',
                            }));
                          }}
                          className="pointer-events-none h-full w-full select-none object-cover"
                        />
                        {/* Transparent gesture overlay above <video> prevents Android Chrome native Download/Copy video frame context menu during 2x long-press */}
                        <div
                          aria-label={pausedById[video.id] ? 'Play video' : 'Pause video'}
                          onContextMenu={(e) => {
                            e.preventDefault();
                            e.stopPropagation();
                          }}
                          style={{ WebkitTouchCallout: 'none', WebkitUserSelect: 'none' }}
                          onClick={() => {
                            if (suppressClickRef.current) {
                              suppressClickRef.current = false;
                              return;
                            }
                            togglePlayPause(video);
                          }}
                          onDoubleClick={(e) => handleDoubleTapLike(video, e)}
                          onPointerDown={(e) => handleVideoPointerDown(video, e)}
                          onPointerMove={(e) => handleVideoPointerMove(video, e)}
                          onPointerUp={(e) => handleVideoPointerUp(video, e)}
                          onPointerCancel={() => handleVideoPointerCancel(video)}
                          onPointerLeave={() => handleVideoPointerCancel(video)}
                          className="absolute inset-0 z-[5] cursor-pointer select-none touch-pan-y"
                        />
                        {video.externalAudioUrl && (
                          <audio
                            ref={(el) => {
                              audioRefs.current[video.id] = el;
                            }}
                            src={isNearActive ? video.externalAudioUrl : undefined}
                            loop
                            muted={false}
                            preload={shouldUseAudioPreload({
                              index: idx,
                              activeIndex: clampedIndex,
                              dataSaverMode: Boolean(currentUser?.dataSaverMode),
                            })}
                            onError={(e) => {
                              // Keep video playing silently if external paired audio track drops
                              e.currentTarget.pause();
                            }}
                            className="hidden"
                          />
                        )}
                      </>
                    )}

                    {isPaused && !playbackError && resolvedMode !== 'poster_link' && (
                      <div className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center">
                        <div className="flex h-14 w-14 items-center justify-center rounded-full border border-white/25 bg-black/55 text-white backdrop-blur-md shadow-xl">
                          <Play className="h-6 w-6 translate-x-0.5 fill-white text-white" />
                        </div>
                      </div>
                    )}

                    {isBuffering && !playbackError && resolvedMode === 'native_video' && (
                      <div className="pointer-events-none absolute top-16 left-1/2 -translate-x-1/2 rounded-md bg-black/65 px-3 py-1 text-xs text-white backdrop-blur-sm">
                        Buffering...
                      </div>
                    )}

                    {playbackError && resolvedMode === 'native_video' && (
                      <div className="absolute inset-0 z-10 flex flex-col items-center justify-center bg-black/80 p-6 text-center">
                        <p className="text-base font-semibold text-white">{playbackError}</p>
                        <div className="mt-4 flex gap-3">
                          <button
                            type="button"
                            onClick={() => {
                              retryCountRef.current[video.id] = 0;
                              stallSinceRef.current[video.id] = null;
                              setErrorById((prev) => ({ ...prev, [video.id]: null }));
                              setBufferingById((prev) => ({ ...prev, [video.id]: true }));
                              videoRefs.current[video.id]?.load();
                              videoRefs.current[video.id]?.play().catch(() => {});
                            }}
                            className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-white px-4 text-sm font-semibold text-[#202124]"
                          >
                            <RotateCcw className="h-4 w-4" />
                            Try Again
                          </button>
                          {idx < videos.length - 1 && (
                            <button
                              type="button"
                              onClick={() => scrollToIndex(idx + 1)}
                              className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-white/25 bg-white/10 px-4 text-sm font-medium text-white"
                            >
                              <SkipForward className="h-4 w-4" />
                              Next Video
                            </button>
                          )}
                        </div>
                      </div>
                    )}

                    {heartBursts
                      .filter((b) => b.videoId === video.id)
                      .map((burst) => (
                        <div
                          key={burst.id}
                          style={{
                            left: `${burst.x}px`,
                            top: `${burst.y}px`,
                            transform: `translate(-50%, -50%) rotate(${burst.rot}deg)`,
                          }}
                          className="pointer-events-none absolute z-20"
                        >
                          <div className="hp-heart-burst">
                            <Heart className="h-16 w-16 fill-rose-500 text-rose-500 drop-shadow-[0_6px_18px_rgba(244,63,94,0.55)]" />
                          </div>
                        </div>
                      ))}

                    {speedBoostVideoId === video.id && (
                      <div className="pointer-events-none absolute top-14 left-1/2 z-30 -translate-x-1/2 rounded-full bg-black/65 px-3 py-1 text-[11px] font-semibold tracking-wide text-white backdrop-blur-md">
                        2× speed
                      </div>
                    )}

                    {scrubPreview && scrubPreview.videoId === video.id && (
                      <div className="pointer-events-none absolute top-1/2 left-1/2 z-30 -translate-x-1/2 -translate-y-1/2 rounded-xl bg-black/75 px-4 py-2 font-mono-nums text-sm font-semibold text-white backdrop-blur-md">
                        {formatVideoTime(scrubPreview.current)} / {formatVideoTime(scrubPreview.duration)}
                      </div>
                    )}

                    {/* RIGHT EDGE ACTION RAIL — minimal, unboxed TikTok/Reels-style controls */}
                    <div
                      data-testid="video-action-rail"
                      className="hp-video-rail-anchor absolute right-2 z-30 flex flex-col items-center gap-3"
                    >
                      <button
                        type="button"
                        onClick={() => handleAction(video, 'like')}
                        aria-label={video.viewerHasLiked ? 'Unlike video' : 'Like video'}
                        data-testid="video-like-btn"
                        className="flex flex-col items-center gap-0.5 text-white transition-transform active:scale-90"
                      >
                        <Heart
                          className={`h-7 w-7 drop-shadow-[0_2px_8px_rgba(0,0,0,0.85)] ${
                            video.viewerHasLiked ? 'fill-rose-500 text-rose-500' : 'text-white'
                          }`}
                        />
                        <span className="font-mono-nums text-[11px] leading-none font-semibold text-white drop-shadow-[0_1px_4px_rgba(0,0,0,0.95)]">
                          {video.likesCount}
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setCommentsOpenMobile(true)}
                        aria-label="Open comments"
                        className="flex flex-col items-center gap-0.5 text-white transition-transform active:scale-90 xl:hidden"
                      >
                        <MessageCircle className="h-7 w-7 drop-shadow-[0_2px_8px_rgba(0,0,0,0.85)]" />
                        <span className="font-mono-nums text-[11px] leading-none font-semibold text-white drop-shadow-[0_1px_4px_rgba(0,0,0,0.95)]">
                          {video.commentsCount}
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() => handleAction(video, 'save')}
                        aria-label="Save video to collection"
                        className="flex flex-col items-center gap-0.5 text-white transition-transform active:scale-90"
                      >
                        <Bookmark
                          className={`h-6 w-6 drop-shadow-[0_2px_8px_rgba(0,0,0,0.85)] ${
                            video.viewerHasSaved ? 'fill-amber-400 text-amber-400' : 'text-white'
                          }`}
                        />
                        <span className="font-mono-nums text-[11px] leading-none font-semibold text-white drop-shadow-[0_1px_4px_rgba(0,0,0,0.95)]">
                          {video.savesCount}
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() => handleShare(video)}
                        aria-label="Share video"
                        className="flex flex-col items-center gap-0.5 text-white transition-transform active:scale-90"
                      >
                        <Share2 className="h-6 w-6 drop-shadow-[0_2px_8px_rgba(0,0,0,0.85)]" />
                        <span className="text-[10px] leading-none font-semibold text-white/95 drop-shadow-[0_1px_4px_rgba(0,0,0,0.95)]">
                          Share
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() => openThreeDotMenu(video)}
                        aria-label="More video options"
                        className="flex h-8 w-8 items-center justify-center text-white/95 transition-transform active:scale-90"
                      >
                        <MoreVertical className="h-5 w-5 drop-shadow-[0_2px_8px_rgba(0,0,0,0.85)]" />
                      </button>
                    </div>

                    {/* BOTTOM-LEFT CREATOR & METADATA DOCK — clean, breathable overlay */}
                    <div className="hp-video-dock-anchor pointer-events-none absolute inset-x-0 bottom-0 z-20 max-h-[48%] bg-gradient-to-t from-black/75 via-black/30 to-transparent pl-3.5 pr-[64px] pt-14 sm:pl-4 sm:pr-[70px]">
                      {(video.viralBoostActive || video.isForKids) && (
                        <div className="mb-2 flex flex-wrap items-center gap-1.5">
                          {video.viralBoostActive && (
                            <div className="inline-flex items-center gap-1 rounded-md bg-amber-400/95 px-2 py-0.5 text-[11px] font-bold text-[#202124]">
                              <Sparkles className="h-3 w-3 shrink-0" />
                              <span>Spotlight</span>
                            </div>
                          )}
                          {video.isForKids && (
                            <div className="inline-flex items-center rounded-md bg-emerald-500/90 px-2 py-0.5 text-[11px] font-bold text-white">
                              Kids
                            </div>
                          )}
                        </div>
                      )}

                      {video.replyToSnapshot && (
                        <button
                          type="button"
                          onClick={() => {
                            const parentIdx = videos.findIndex((v) => v.id === video.replyToSnapshot?.videoId);
                            if (parentIdx >= 0) scrollToIndex(parentIdx);
                            else onOpenCreatorProfile(video.replyToSnapshot!.creatorId);
                          }}
                          className="pointer-events-auto mb-2 inline-flex max-w-full items-center gap-1.5 rounded-lg border border-white/22 bg-black/46 px-2.5 py-1 text-[11px] font-medium text-white/95 backdrop-blur-xl backdrop-saturate-150 shadow-[inset_0_1px_0_rgba(255,255,255,0.18)]"
                        >
                          <Repeat2 className="h-3 w-3 shrink-0" />
                          <span className="truncate">
                            Replying to @{video.replyToSnapshot.creatorUsername}: {video.replyToSnapshot.title}
                          </span>
                        </button>
                      )}

                      {video.collaborators && video.collaborators.length > 0 && (
                        <div className="pointer-events-auto mb-2 flex flex-wrap gap-1.5">
                          {video.collaborators.map((collab) => (
                            <button
                              key={collab.userId}
                              type="button"
                              onClick={() => onOpenCreatorProfile(collab.userId)}
                              className="inline-flex items-center gap-1 rounded-lg border border-white/22 bg-black/46 px-2 py-0.5 text-[11px] font-semibold text-white/95 backdrop-blur-xl backdrop-saturate-150 shadow-[inset_0_1px_0_rgba(255,255,255,0.18)] hover:bg-white/15"
                            >
                              <span>Collab · @{collab.username}</span>
                              {collab.roleLabel && <span className="text-white/70">({collab.roleLabel})</span>}
                            </button>
                          ))}
                        </div>
                      )}

                      {video.creatorPrompt && (
                        <button
                          type="button"
                          onClick={() => setCommentsOpenMobile(true)}
                          className="pointer-events-auto mb-2 block max-w-sm rounded-xl border border-white/22 bg-black/52 px-3 py-2 text-left text-xs text-white backdrop-blur-xl backdrop-saturate-150 shadow-[inset_0_1px_0_rgba(255,255,255,0.18),0_10px_28px_rgba(0,0,0,0.42)]"
                        >
                          <div className="text-[10px] font-bold uppercase tracking-wider text-white/75">
                            {video.creatorPrompt.postType === 'prompt' ? 'Community Prompt' : 'Creator Question'}
                          </div>
                          <div className="mt-0.5 font-medium">{video.creatorPrompt.promptText}</div>
                        </button>
                      )}

                      {video.interactivePoll && (() => {
                        const poll = video.interactivePoll;
                        const open = isPollOpen(poll);
                        const hasVoted = Boolean(poll.viewerVotedOptionId);
                        const showResults = !open || hasVoted || poll.showResultsBeforeVote;
                        return (
                          <div className="pointer-events-auto mb-2.5 max-w-sm rounded-xl border border-white/22 bg-black/54 p-3 text-white backdrop-blur-xl backdrop-saturate-150 shadow-[inset_0_1px_0_rgba(255,255,255,0.18),0_12px_32px_rgba(0,0,0,0.46)]">
                            <div className="flex items-center justify-between gap-2 text-[10px] font-bold uppercase tracking-wider text-white/75">
                              <span>{poll.postType === 'quiz' ? 'Interactive Quiz' : 'Live Poll'}</span>
                              <span className="font-mono-nums text-white/75">
                                {poll.totalVotes} {poll.totalVotes === 1 ? 'vote' : 'votes'} · {open ? 'Open' : 'Closed'}
                              </span>
                            </div>
                            <p className="mt-1 text-xs font-semibold">{poll.question}</p>
                            <div className="mt-2 space-y-1.5">
                              {poll.options.map((opt) => {
                                const selected = poll.viewerVotedOptionId === opt.id;
                                return (
                                  <button
                                    key={opt.id}
                                    type="button"
                                    disabled={!open}
                                    onClick={() => void handleVotePoll(video, opt.id)}
                                    className={`relative flex w-full items-center justify-between overflow-hidden rounded-lg border px-2.5 py-1.5 text-left text-xs transition-colors ${
                                      selected
                                        ? 'border-white bg-white/20 font-semibold'
                                        : 'border-white/15 bg-white/5 hover:bg-white/10'
                                    }`}
                                  >
                                    {showResults && (
                                      <span
                                        className="pointer-events-none absolute inset-y-0 left-0 bg-white/15"
                                        style={{ width: `${opt.pct}%` }}
                                      />
                                    )}
                                    <span className="relative z-10 truncate">{opt.label}</span>
                                    {showResults && (
                                      <span className="relative z-10 font-mono-nums text-[11px] text-white/85">
                                        {opt.pct}%
                                      </span>
                                    )}
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        );
                      })()}

                      {video.textOverlay && (
                        <div className="mb-2 inline-block max-w-full rounded-lg border border-white/15 bg-black/65 px-2.5 py-1 text-xs font-medium text-white backdrop-blur-sm">
                          {video.textOverlay}
                        </div>
                      )}

                      <div className="pointer-events-auto flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => onOpenCreatorProfile(video.creatorId)}
                          className="flex items-center gap-2 text-left hover:opacity-90"
                        >
                          {video.creatorAvatarUrl ? (
                            <img
                              src={video.creatorAvatarUrl}
                              alt={video.creatorDisplayName}
                              className="h-8 w-8 rounded-full object-cover ring-1 ring-white/45"
                            />
                          ) : (
                            <span className="flex h-8 w-8 items-center justify-center rounded-full border border-white/25 bg-[#23262B] text-xs font-bold text-white">
                              {(video.creatorDisplayName || video.creatorUsername || 'H').slice(0, 1).toUpperCase()}
                            </span>
                          )}
                          <span className="text-sm font-bold text-white drop-shadow-sm hover:underline">
                            {video.creatorId === 'usr_external_source_videos'
                              ? video.creatorDisplayName
                              : `@${video.creatorUsername}`}
                          </span>
                        </button>
                        {currentUser?.id !== video.creatorId && (
                          <button
                            type="button"
                            onClick={() => handleFollowCreator(video)}
                            className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition-colors ${
                              video.viewerFollowsCreator
                                ? 'border border-white/20 bg-white/15 text-white backdrop-blur-sm'
                                : 'bg-white text-[#202124] hover:bg-white/90'
                            }`}
                          >
                            {video.viewerFollowsCreator ? 'Following' : 'Follow'}
                          </button>
                        )}
                        {isPaused && (
                          <span className="text-[11px] font-medium text-white/80">· Paused</span>
                        )}
                      </div>

                      <p className="mt-1.5 text-[15px] font-semibold text-white line-clamp-2 leading-snug drop-shadow-sm">
                        {video.title}
                      </p>

                      {video.caption && video.caption !== video.title && (
                        <p className="mt-0.5 text-xs text-white/85 line-clamp-2 leading-snug">
                          {video.caption}
                        </p>
                      )}

                      {video.hashtags.length > 0 && (
                        <p className="mt-1 text-[11px] font-medium text-white/75 truncate">
                          {video.hashtags.map((h) => `#${h}`).join(' · ')}
                        </p>
                      )}

                      <div className="pointer-events-auto relative mt-2.5">
                        {reactionBarVideoId === video.id && (
                          <div
                            role="toolbar"
                            aria-label="Live video reactions and Creator Kudos"
                            className="mb-2 max-w-[330px] rounded-2xl border border-white/22 bg-[#16181D]/62 p-2 backdrop-blur-2xl backdrop-saturate-150 shadow-[inset_0_1px_0_rgba(255,255,255,0.22),0_18px_44px_rgba(0,0,0,0.56)]"
                          >
                            <div className="flex flex-wrap items-center gap-1">
                              {CONTENT_REACTION_TYPES.map((rType) => {
                                const meta = CONTENT_REACTION_META[rType];
                                const selected = video.reactionsSummary?.viewerReaction === rType;
                                const count = video.reactionsSummary?.counts?.[rType] || 0;
                                return (
                                  <button
                                    key={rType}
                                    type="button"
                                    onClick={() => void handleLiveReaction(video, rType)}
                                    aria-label={`React ${meta.label}`}
                                    className={`flex flex-col items-center rounded-xl px-2.5 py-1 text-xs transition-colors ${
                                      selected ? 'bg-white text-[#121315]' : 'text-white/90 hover:bg-white/10'
                                    }`}
                                  >
                                    <span>{meta.emoji}</span>
                                    <span className="font-mono-nums text-[9px]">{count}</span>
                                  </button>
                                );
                              })}
                            </div>
                            <div className="mt-2 border-t border-white/10 pt-1.5">
                              <div className="px-1 text-[10px] font-semibold uppercase tracking-wider text-white/65">
                                Send Free Creator Kudos ({video.kudosSummary?.totalCount || 0})
                              </div>
                              <div className="mt-1 flex flex-wrap gap-1">
                                {CREATOR_KUDOS_TYPES.map((kType) => {
                                  const kMeta = CREATOR_KUDOS_META[kType];
                                  const active = video.kudosSummary?.viewerKudos?.includes(kType);
                                  const count = video.kudosSummary?.counts?.[kType] || 0;
                                  return (
                                    <button
                                      key={kType}
                                      type="button"
                                      onClick={() => void handleToggleKudos(video, kType)}
                                      className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[10px] font-semibold transition-colors ${
                                        active
                                          ? 'border-white bg-white text-[#121315]'
                                          : 'border-white/15 bg-white/5 text-white/85 hover:bg-white/15'
                                      }`}
                                    >
                                      <span>{kMeta.emoji}</span>
                                      <span>{kMeta.label}</span>
                                      {count > 0 && <span className="font-mono-nums opacity-80">{count}</span>}
                                    </button>
                                  );
                                })}
                              </div>
                            </div>
                          </div>
                        )}

                        <div className="flex flex-wrap items-center gap-3 text-[11px] text-white/85 drop-shadow-[0_1px_3px_rgba(0,0,0,0.85)]">
                          <button
                            type="button"
                            onClick={() => onOpenSoundLibrary?.(video.soundTitle || 'Original Audio')}
                            aria-label={`Open sound library for ${video.soundTitle || 'Original Audio'}`}
                            className="inline-flex max-w-[165px] items-center gap-1 font-medium text-white/90 hover:text-white"
                          >
                            <Music2 className="h-3.5 w-3.5 shrink-0" />
                            <span className="truncate">{video.soundTitle || 'Original Audio'}</span>
                          </button>

                          <button
                            type="button"
                            onClick={() =>
                              setReactionBarVideoId((curr) => (curr === video.id ? null : video.id))
                            }
                            aria-label="Open live reactions and Kudos"
                            className="inline-flex items-center gap-1 font-medium text-white/85 hover:text-white"
                          >
                            {video.reactionsSummary?.viewerReaction ? (
                              <span className="text-xs leading-none">
                                {CONTENT_REACTION_META[video.reactionsSummary.viewerReaction].emoji}
                              </span>
                            ) : (
                              <SmilePlus className="h-3.5 w-3.5" />
                            )}
                            <span className="font-mono-nums">
                              {(video.reactionsSummary?.totalCount || 0) + (video.kudosSummary?.totalCount || 0)}
                            </span>
                          </button>

                          <button
                            type="button"
                            onClick={() => handleAction(video, 'repost')}
                            aria-label="Repost video with attribution"
                            className={`inline-flex items-center gap-1 font-medium hover:text-white ${
                              video.viewerHasReposted ? 'text-white' : 'text-white/85'
                            }`}
                          >
                            <Repeat2 className="h-3.5 w-3.5 shrink-0" />
                            <span className="font-mono-nums">{video.repostsCount}</span>
                          </button>

                          <span className="font-mono-nums shrink-0 text-white/75">
                            {video.viewsCount} {video.viewsCount === 1 ? 'view' : 'views'}
                          </span>
                        </div>
                      </div>

                      {shareNotice && (
                        <div className="mt-2 inline-block rounded-lg bg-white px-2.5 py-1 text-xs font-semibold text-[#202124] shadow-md">
                          {shareNotice}
                        </div>
                      )}

                      {downloadProgress && downloadProgress.videoId === video.id && (
                        <div
                          role="status"
                          className="mt-2 flex items-center gap-2 rounded-lg border border-white/15 bg-[#202124]/90 px-2.5 py-1.5 text-xs font-medium text-white backdrop-blur-sm"
                        >
                          <HopPicLogo size="xs" variant="badge" />
                          <span>{downloadProgress.label}</span>
                        </div>
                      )}
                    </div>

                    {resolvedMode === 'native_video' && (
                      <div
                        role="slider"
                        aria-label="Seek video position"
                        aria-valuemin={0}
                        aria-valuemax={100}
                        aria-valuenow={Math.round(progressById[video.id] || 0)}
                        tabIndex={0}
                        onClick={(e) => {
                          const el = videoRefs.current[video.id];
                          if (!el || !Number.isFinite(el.duration) || el.duration <= 0) return;
                          const rect = e.currentTarget.getBoundingClientRect();
                          const ratio = Math.min(1, Math.max(0, (e.clientX - rect.left) / Math.max(1, rect.width)));
                          el.currentTime = ratio * el.duration;
                          setProgressById((prev) => ({ ...prev, [video.id]: ratio * 100 }));
                        }}
                        className="absolute inset-x-0 bottom-0 z-20 h-[6px] cursor-pointer bg-white/15"
                      >
                        <div
                          className="h-full bg-white/90 transition-[width] duration-150"
                          style={{ width: `${progressById[video.id] || 0}%` }}
                        />
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          ) : (
            /* CLEAN HONEST EMPTY STATE (ZERO AI / DEMO VIDEOS) */
            <div className="flex h-full w-full flex-col items-center justify-center bg-[var(--hp-surface)] p-6 text-center text-[var(--hp-text)]">
              <PlusSquare className="h-10 w-10 text-[var(--hp-muted)]" />
              <h1 className="mt-3 text-lg font-semibold">
                {searchQuery
                  ? 'No matching videos found'
                  : activeTab === 'following'
                  ? 'No videos from followed creators yet'
                  : 'No videos uploaded yet'}
              </h1>
              <p className="mt-2 max-w-xs text-sm text-[var(--hp-muted)]">
                {searchQuery
                  ? 'Try clearing your filter or use the bottom Search tab to find more clips.'
                  : activeTab === 'following'
                  ? 'Follow creators or switch back to For You.'
                  : 'Nothing here yet. Upload your first MP4 or WebM clip to get started.'}
              </p>
              <div className="mt-5 flex flex-wrap justify-center gap-2.5">
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => {
                      onSearchChange('');
                      onResetFeedSearch?.();
                    }}
                    className="min-h-[44px] rounded-lg border border-[var(--hp-border)] bg-[var(--hp-bg)] px-5 text-sm font-semibold text-[var(--hp-text)]"
                  >
                    Clear search
                  </button>
                )}
                {activeTab === 'following' ? (
                  <button
                    type="button"
                    onClick={() => onTabChange('for_you')}
                    className="min-h-[44px] rounded-lg bg-[var(--hp-accent)] px-5 text-sm font-semibold text-[var(--hp-accent-text)]"
                  >
                    Browse For You
                  </button>
                ) : currentUser ? (
                  <button
                    type="button"
                    onClick={onOpenUploadTab}
                    className="min-h-[44px] rounded-lg bg-[var(--hp-accent)] px-5 text-sm font-semibold text-[var(--hp-accent-text)]"
                  >
                    Upload Video
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={onRequireAuth}
                    className="min-h-[44px] rounded-lg bg-[var(--hp-accent)] px-5 text-sm font-semibold text-[var(--hp-accent-text)]"
                  >
                    Sign In to Upload
                  </button>
                )}
                {onRestoreHiddenVideos && (
                  <button
                    type="button"
                    onClick={() => {
                      setLastHiddenVideo(null);
                      onRestoreHiddenVideos();
                    }}
                    className="min-h-[44px] rounded-lg border border-[var(--hp-border-strong)] bg-[var(--hp-bg)] px-5 text-sm font-semibold text-[var(--hp-text)] hover:bg-[var(--hp-surface-2)]"
                  >
                    Restore hidden videos
                  </button>
                )}
              </div>
              {lastHiddenVideo && onUndoNotInterested && (
                <button
                  type="button"
                  onClick={handleUndoLastHidden}
                  className="mt-4 inline-flex min-h-[40px] items-center gap-2 rounded-lg border border-[var(--hp-accent)]/50 bg-[var(--hp-accent)]/15 px-4 text-xs font-semibold text-[var(--hp-accent)] hover:bg-[var(--hp-accent)]/25"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Undo hiding &ldquo;{lastHiddenVideo.title.slice(0, 28)}&rdquo;
                </button>
              )}
            </div>
          )}

          {lastHiddenVideo && onUndoNotInterested && videos.length > 0 && (
            <div className="pointer-events-auto absolute bottom-20 left-1/2 z-40 flex -translate-x-1/2 items-center gap-3 rounded-xl border border-white/20 bg-black/85 px-4 py-2.5 text-xs font-medium text-white shadow-xl backdrop-blur-md">
              <span>Hidden from feed</span>
              <button
                type="button"
                onClick={handleUndoLastHidden}
                className="inline-flex items-center gap-1 rounded-lg bg-white/15 px-2.5 py-1 text-xs font-semibold text-white hover:bg-white/25"
              >
                <RotateCcw className="h-3 w-3" />
                Undo
              </button>
            </div>
          )}
        </div>

        {/* DESKTOP UP/DOWN VIDEO STEPPER CONTROLS */}
        {videos.length > 1 && (
          <div className="hidden lg:flex w-16 shrink-0 flex-col items-center gap-3">
            <button
              type="button"
              onClick={() => scrollToIndex(clampedIndex - 1)}
              disabled={clampedIndex === 0}
              aria-label="Previous video"
              className="hp-glass-chip flex h-11 w-11 items-center justify-center rounded-full border text-[var(--hp-text)] transition-all hover:scale-105 disabled:opacity-30"
            >
              <ChevronUp className="h-5 w-5" />
            </button>
            <div className="flex flex-col items-center gap-1 font-mono-nums text-[11px] leading-none">
              <span className="font-semibold text-[var(--hp-text)]">
                {(clampedIndex + 1).toLocaleString()}
              </span>
              <span className="h-px w-6 bg-[var(--hp-border-strong)]" />
              <span className="text-[var(--hp-muted)] whitespace-nowrap">
                {(totalVideosCount && totalVideosCount > videos.length
                  ? totalVideosCount
                  : videos.length
                ).toLocaleString()}
              </span>
            </div>
            <button
              type="button"
              onClick={() => scrollToIndex(clampedIndex + 1)}
              disabled={clampedIndex >= videos.length - 1}
              aria-label="Next video"
              className="hp-glass-chip flex h-11 w-11 items-center justify-center rounded-full border text-[var(--hp-text)] transition-all hover:scale-105 disabled:opacity-30"
            >
              <ChevronDown className="h-5 w-5" />
            </button>
          </div>
        )}

        {/* COLLAPSED COMMENTS RE-OPEN PILL (EDGE-DOCKED) */}
        {currentVideo && !feedRestricted && commentsCollapsedDesktop && (
          <button
            type="button"
            onClick={() => setCommentsCollapsedDesktop(false)}
            className="hp-glass-chip hidden xl:flex absolute right-4 top-4 z-30 min-h-[40px] items-center gap-2 rounded-xl border px-3.5 py-2 text-xs font-semibold text-[var(--hp-text)] transition-all hover:scale-[1.02]"
          >
            <ChevronLeft className="h-4 w-4" />
            <MessageCircle className="h-4 w-4" />
            <span>Comments ({comments.length})</span>
          </button>
        )}
        </div>

        {/* DESKTOP FULL-HEIGHT FLUSH-RIGHT COMMENTS DOCK — Deep Smoked Glass */}
        {currentVideo && !feedRestricted && !commentsCollapsedDesktop && (
          <aside className="hp-glass-chrome hidden xl:flex h-full w-[380px] 2xl:w-[410px] shrink-0 flex-col border-l border-[var(--hp-glass-border)]">
            <div className="flex items-start justify-between gap-2 border-b border-[var(--hp-glass-border)] px-4 py-3 text-xs text-[var(--hp-muted)]">
              <div className="min-w-0 flex-1">
                <div className="font-semibold text-[var(--hp-text)] truncate">{currentVideo.title}</div>
                <div className="mt-0.5 truncate">
                  {(currentVideo.sourceAttribution || '').replace(/^(External|YouTube)\s*·\s*/i, '') || `@${currentVideo.creatorUsername}`}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setCommentsCollapsedDesktop(true)}
                aria-label="Hide comments panel"
                title="Hide comments"
                className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-[var(--hp-muted)] transition-colors hover:bg-[var(--hp-surface-2)] hover:text-[var(--hp-text)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="flex-1 min-h-0 overflow-hidden">{ConversationPanel}</div>

            {sponsoredPlacement && !sponsoredDismissed && (
              <div className="border-t border-[var(--hp-border)] bg-[var(--hp-bg)]/70 p-3.5 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-[var(--hp-text)]">
                    {sponsoredPlacement.label} · @{sponsoredPlacement.promotion.creatorUsername}
                  </span>
                  <button
                    type="button"
                    onClick={() => setSponsoredDismissed(true)}
                    aria-label="Hide sponsored card"
                    className="text-[var(--hp-muted)] hover:text-[var(--hp-text)]"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
                <p className="mt-1 font-medium text-[var(--hp-muted)] truncate">
                  {sponsoredPlacement.promotion.promotionTitle}
                </p>
                <div className="mt-2 flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      const idx = videos.findIndex((v) => v.id === sponsoredPlacement.video.id);
                      if (idx >= 0) scrollToIndex(idx);
                      else onOpenCreatorProfile(sponsoredPlacement.promotion.creatorId);
                    }}
                    className="min-h-[32px] rounded-lg bg-[var(--hp-accent)] px-3 text-[11px] font-semibold text-[var(--hp-accent-text)]"
                  >
                    Watch Creator Clip
                  </button>
                  <button
                    type="button"
                    onClick={() => setAdReportOpen((v) => !v)}
                    className="min-h-[32px] rounded-lg border border-[var(--hp-border)] px-2.5 text-[11px] text-[var(--hp-muted)] hover:text-[var(--hp-text)]"
                  >
                    Report ad
                  </button>
                </div>
                {adReportSent && (
                  <p className="mt-1.5 text-[11px] text-emerald-400">Ad report submitted for review.</p>
                )}
                {adReportOpen && (
                  <div className="mt-2 space-y-2 border-t border-[var(--hp-border)] pt-2">
                    <input
                      type="text"
                      value={adReportReason}
                      onChange={(e) => setAdReportReason(e.target.value)}
                      className="w-full min-h-[32px] rounded-lg border border-[var(--hp-border)] bg-[var(--hp-surface)] px-2.5 text-[11px]"
                      placeholder="Why report this sponsored clip?"
                    />
                    <button
                      type="button"
                      onClick={() => void handleSubmitAdReport(sponsoredPlacement.promotion.id)}
                      className="min-h-[30px] rounded-lg border border-[var(--hp-border-strong)] px-2.5 text-[11px] font-medium"
                    >
                      Submit Ad Report
                    </button>
                  </div>
                )}
              </div>
            )}
          </aside>
        )}
      </div>

      {/* MOBILE FLOATING TRANSLUCENT COMMENTS SHEET */}
      {commentsOpenMobile && (
        <div
          className="fixed inset-0 z-50 flex items-end bg-black/55 backdrop-blur-sm xl:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Comments"
          onClick={(e) => {
            if (e.target === e.currentTarget) setCommentsOpenMobile(false);
          }}
        >
          <div
            className={`hp-panel-surface w-full overflow-hidden rounded-t-2xl border-t border-[var(--hp-border-strong)] shadow-2xl transition-all ${
              commentHeight === 'compact'
                ? 'h-[38dvh]'
                : commentHeight === 'tall'
                ? 'h-[80dvh]'
                : 'h-[58dvh]'
            }`}
          >
            {ConversationPanel}
          </div>
        </div>
      )}

      {/* THREE-DOT VIDEO OPTIONS SHEET / MODAL */}
      {menuVideo && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 p-0 sm:items-center sm:p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-labelledby="video-options-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) setMenuVideoId(null);
          }}
        >
          <div className="max-h-[86dvh] w-full max-w-md overflow-y-auto rounded-t-2xl border border-[var(--hp-border)] bg-[var(--hp-surface)] p-5 text-[var(--hp-text)] shadow-2xl sm:rounded-2xl">
            <div className="flex items-start justify-between gap-3 border-b border-[var(--hp-border)] pb-3.5">
              <div className="min-w-0">
                <h2 id="video-options-title" className="truncate text-base font-semibold">
                  {menuSubView === 'about'
                    ? 'About this video'
                    : menuSubView === 'why_seeing'
                    ? 'Why am I seeing this?'
                    : menuSubView === 'edit'
                    ? 'Edit video details'
                    : menuSubView === 'block_confirm'
                    ? `Block @${menuVideo.creatorUsername}?`
                    : menuVideo.title}
                </h2>
                <p className="mt-0.5 truncate text-xs text-[var(--hp-muted)]">
                  @{menuVideo.creatorUsername} · {(menuVideo.sourceAttribution || '').replace(/^(External|YouTube)\s*·\s*/i, '')}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setMenuVideoId(null)}
                aria-label="Close video options"
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[var(--hp-border)] text-[var(--hp-muted)] hover:text-[var(--hp-text)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {downloadError && (
              <div
                style={{
                  backgroundColor: 'var(--hp-danger-bg)',
                  borderColor: 'var(--hp-danger-border)',
                  color: 'var(--hp-danger-text)',
                }}
                className="mt-3 rounded-lg border px-3.5 py-2.5 text-xs"
              >
                {downloadError}
              </div>
            )}

            {menuSubView === 'actions' && (
              <div className="mt-4 space-y-2">
                {(() => {
                  const dlPolicy = canDownloadHopPicVideo(menuVideo, currentUser?.id || null);
                  const isOwner = Boolean(currentUser && currentUser.id === menuVideo.creatorId);
                  const canViral = Boolean(currentUser && canTeamPushViralVideo(currentUser.role, currentUser.teams));
                  return (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          setMenuVideoId(null);
                          void handleShare(menuVideo);
                        }}
                        className="flex min-h-[44px] w-full items-center gap-3 rounded-lg border border-[var(--hp-border)] bg-[var(--hp-bg)] px-3.5 text-sm font-medium hover:bg-[var(--hp-surface-2)]"
                      >
                        <Share2 className="h-4 w-4 shrink-0 text-[var(--hp-muted)]" />
                        <span>Share with friends</span>
                      </button>

                      {canViral && (
                        <button
                          type="button"
                          onClick={async () => {
                            await handleToggleMakeViral(menuVideo);
                            setMenuVideoId(null);
                          }}
                          className="flex min-h-[44px] w-full items-center justify-between gap-3 rounded-lg border border-[var(--hp-border-strong)] bg-[var(--hp-bg)] px-3.5 text-sm font-medium hover:bg-[var(--hp-surface-2)]"
                        >
                          <span className="flex items-center gap-3">
                            <Sparkles className="h-4 w-4 shrink-0 text-amber-400" />
                            <span>
                              {menuVideo.viralBoostActive
                                ? 'Clear Viral Spotlight'
                                : 'Make Viral (One-Time Push)'}
                            </span>
                          </span>
                          <span className="text-[11px] text-[var(--hp-muted)]">
                            {menuVideo.viralBoostActive ? 'Active' : '1x / viewer'}
                          </span>
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => {
                          setMenuVideoId(null);
                          onOpenSoundLibrary?.(menuVideo.soundTitle || 'Original Audio');
                        }}
                        className="flex min-h-[44px] w-full items-center gap-3 rounded-lg border border-[var(--hp-border)] bg-[var(--hp-bg)] px-3.5 text-sm font-medium hover:bg-[var(--hp-surface-2)]"
                      >
                        <Music2 className="h-4 w-4 shrink-0 text-[var(--hp-muted)]" />
                        <span>View Sound &amp; Clips</span>
                      </button>

                      <button
                        type="button"
                        onClick={async () => {
                          await handleAction(menuVideo, 'repost');
                          setMenuVideoId(null);
                        }}
                        className="flex min-h-[44px] w-full items-center justify-between gap-3 rounded-lg border border-[var(--hp-border)] bg-[var(--hp-bg)] px-3.5 text-sm font-medium hover:bg-[var(--hp-surface-2)]"
                      >
                        <span className="flex items-center gap-3">
                          <Repeat2 className="h-4 w-4 shrink-0 text-[var(--hp-muted)]" />
                          <span>{menuVideo.viewerHasReposted ? 'Remove repost' : 'Repost with attribution'}</span>
                        </span>
                        {menuVideo.viewerHasReposted && <Check className="h-4 w-4 text-[var(--hp-brand)]" />}
                      </button>

                      <button
                        type="button"
                        onClick={async () => {
                          await handleAction(menuVideo, 'save');
                          setMenuVideoId(null);
                        }}
                        className="flex min-h-[44px] w-full items-center justify-between gap-3 rounded-lg border border-[var(--hp-border)] bg-[var(--hp-bg)] px-3.5 text-sm font-medium hover:bg-[var(--hp-surface-2)]"
                      >
                        <span className="flex items-center gap-3">
                          <Bookmark className="h-4 w-4 shrink-0 text-[var(--hp-muted)]" />
                          <span>{menuVideo.viewerHasSaved ? 'Remove from favourites' : 'Save to favourites'}</span>
                        </span>
                        {menuVideo.viewerHasSaved && <Check className="h-4 w-4 text-[var(--hp-brand)]" />}
                      </button>

                      <button
                        type="button"
                        onClick={() => void openCollectionPicker(menuVideo)}
                        className="flex min-h-[44px] w-full items-center gap-3 rounded-lg border border-[var(--hp-border)] bg-[var(--hp-bg)] px-3.5 text-sm font-medium hover:bg-[var(--hp-surface-2)]"
                      >
                        <PlusSquare className="h-4 w-4 shrink-0 text-[var(--hp-cyan)]" />
                        <span>Add to HopCollection</span>
                      </button>

                      {onReplyToVideo && menuVideo.allowComments !== 'off' && (
                        <button
                          type="button"
                          onClick={() => {
                            const vid = menuVideo;
                            setMenuVideoId(null);
                            onReplyToVideo(vid);
                          }}
                          className="flex min-h-[44px] w-full items-center gap-3 rounded-lg border border-[var(--hp-border)] bg-[var(--hp-bg)] px-3.5 text-sm font-medium hover:bg-[var(--hp-surface-2)]"
                        >
                          <Repeat2 className="h-4 w-4 shrink-0 text-[var(--hp-cyan)]" />
                          <span>Reply with Video</span>
                        </button>
                      )}

                      {menuVideo.rightsBasis !== 'authorised_embed' && (
                        <div className="space-y-2">
                          <button
                            type="button"
                            disabled={!dlPolicy.allowed}
                            onClick={() => void handleDownloadVideo(menuVideo, { includeWatermark: false })}
                            className="flex min-h-[44px] w-full items-center justify-between gap-3 rounded-lg border border-[var(--hp-border)] bg-[var(--hp-bg)] px-3.5 text-left text-sm font-medium hover:bg-[var(--hp-surface-2)] disabled:opacity-55"
                          >
                            <span className="flex items-center gap-3">
                              <Download className="h-4 w-4 shrink-0 text-[var(--hp-cyan)]" />
                              <span>
                                {dlPolicy.allowed
                                  ? 'Download video'
                                  : 'Downloads disabled by creator'}
                              </span>
                            </span>
                            {dlPolicy.allowed && (
                              <span className="text-[11px] font-semibold text-emerald-400">
                                No watermark
                              </span>
                            )}
                          </button>
                          {dlPolicy.allowed && (
                            <button
                              type="button"
                              onClick={() => void handleDownloadVideo(menuVideo, { includeWatermark: true })}
                              className="flex min-h-[40px] w-full items-center justify-between gap-3 rounded-lg border border-[var(--hp-border)] bg-[var(--hp-bg)]/70 px-3.5 text-left text-xs font-medium text-[var(--hp-muted)] hover:bg-[var(--hp-surface-2)] hover:text-[var(--hp-text)]"
                            >
                              <span className="flex items-center gap-2.5">
                                <Download className="h-3.5 w-3.5 shrink-0" />
                                <span>Download with HopPic watermark</span>
                              </span>
                            </button>
                          )}
                        </div>
                      )}

                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() => void handleRecSignal(menuVideo, 'more_like_this')}
                          className="flex min-h-[44px] items-center justify-center gap-2 rounded-lg border border-[var(--hp-border)] bg-[var(--hp-bg)] px-3 text-xs font-medium hover:bg-[var(--hp-surface-2)]"
                        >
                          <ThumbsUp className="h-4 w-4 shrink-0 text-[var(--hp-brand)]" />
                          <span>More like this</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleRecSignal(menuVideo, 'show_less')}
                          className="flex min-h-[44px] items-center justify-center gap-2 rounded-lg border border-[var(--hp-border)] bg-[var(--hp-bg)] px-3 text-xs font-medium hover:bg-[var(--hp-surface-2)]"
                        >
                          <ThumbsDown className="h-4 w-4 shrink-0 text-[var(--hp-muted)]" />
                          <span>Show me less</span>
                        </button>
                      </div>

                      <button
                        type="button"
                        onClick={() => void handleOpenWhySeeing(menuVideo)}
                        className="flex min-h-[44px] w-full items-center gap-3 rounded-lg border border-[var(--hp-border)] bg-[var(--hp-bg)] px-3.5 text-sm font-medium hover:bg-[var(--hp-surface-2)]"
                      >
                        <HelpCircle className="h-4 w-4 shrink-0 text-[var(--hp-muted)]" />
                        <span>Why am I seeing this?</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => void handleResetRecommendations()}
                        className="flex min-h-[44px] w-full items-center gap-3 rounded-lg border border-[var(--hp-border)] bg-[var(--hp-bg)] px-3.5 text-sm font-medium hover:bg-[var(--hp-surface-2)]"
                      >
                        <RotateCcw className="h-4 w-4 shrink-0 text-[var(--hp-muted)]" />
                        <span>Reset recommendations</span>
                      </button>

                      {(!currentUser || menuVideo.creatorId !== currentUser.id) && (
                        <button
                          type="button"
                          onClick={() => void handleNotInterested(menuVideo)}
                          className="flex min-h-[44px] w-full items-center gap-3 rounded-lg border border-[var(--hp-border)] bg-[var(--hp-bg)] px-3.5 text-sm font-medium hover:bg-[var(--hp-surface-2)]"
                        >
                          <EyeOff className="h-4 w-4 shrink-0 text-[var(--hp-muted)]" />
                          <span>Not interested</span>
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => setMenuSubView('about')}
                        className="flex min-h-[44px] w-full items-center gap-3 rounded-lg border border-[var(--hp-border)] bg-[var(--hp-bg)] px-3.5 text-sm font-medium hover:bg-[var(--hp-surface-2)]"
                      >
                        <Info className="h-4 w-4 shrink-0 text-[var(--hp-muted)]" />
                        <span>About this video</span>
                      </button>

                      {currentUser && canTeamPushViralVideo(currentUser.role, currentUser.teams) && (
                        <button
                          type="button"
                          disabled={viralSubmittingId === menuVideo.id}
                          onClick={async () => {
                            await handleToggleMakeViral(menuVideo);
                            setMenuVideoId(null);
                          }}
                          className="flex min-h-[44px] w-full items-center justify-between gap-3 rounded-lg border border-[var(--hp-border)] bg-[var(--hp-bg)] px-3.5 text-sm font-medium hover:bg-[var(--hp-surface-2)]"
                        >
                          <span className="flex items-center gap-3">
                            <Sparkles className="h-4 w-4 shrink-0 text-amber-400" />
                            <span>
                              {menuVideo.viralBoostActive ? 'Remove viral spotlight' : 'Boost to viral spotlight'}
                            </span>
                          </span>
                          <span className="text-xs text-[var(--hp-muted)]">
                            {menuVideo.viralBoostActive ? 'Active' : 'Staff'}
                          </span>
                        </button>
                      )}

                      {isOwner && (
                        <div className="mt-3 space-y-2 border-t border-[var(--hp-border)] pt-3">
                          <div className="text-xs font-semibold text-[var(--hp-muted)]">Creator controls</div>
                          <button
                            type="button"
                            onClick={() => setMenuSubView('edit')}
                            className="flex min-h-[44px] w-full items-center gap-3 rounded-lg border border-[var(--hp-border-strong)] bg-[var(--hp-bg)] px-3.5 text-sm font-medium hover:bg-[var(--hp-surface-2)]"
                          >
                            <Edit3 className="h-4 w-4 shrink-0" />
                            <span>Edit video details</span>
                          </button>
                          {menuVideo.rightsBasis !== 'authorised_embed' && (
                            <button
                              type="button"
                              onClick={async () => {
                                const res = await apiRequest<{ video: VideoRecord }>(`/api/videos/${menuVideo.id}`, {
                                  method: 'PATCH',
                                  body: JSON.stringify({ allowDownloads: !menuVideo.allowDownloads }),
                                });
                                onVideoUpdated(res.video);
                              }}
                              className="flex min-h-[44px] w-full items-center justify-between gap-3 rounded-lg border border-[var(--hp-border)] bg-[var(--hp-bg)] px-3.5 text-sm font-medium hover:bg-[var(--hp-surface-2)]"
                            >
                              <span>Allow downloads</span>
                              <span className="text-xs text-[var(--hp-muted)]">
                                {menuVideo.allowDownloads ? 'Enabled' : 'Off'}
                              </span>
                            </button>
                          )}
                        </div>
                      )}

                      <div className="mt-3 space-y-2 border-t border-[var(--hp-border)] pt-3">
                        <button
                          type="button"
                          onClick={() => {
                            const vid = menuVideo;
                            setMenuVideoId(null);
                            onOpenReportModal({
                              targetType: 'video',
                              targetId: vid.id,
                              targetLabel: `${vid.title} (@${vid.creatorUsername})`,
                              timestampSec: Math.floor(videoRefs.current[vid.id]?.currentTime || 0),
                            });
                          }}
                          className="flex min-h-[44px] w-full items-center gap-3 rounded-lg border border-[var(--hp-border)] bg-[var(--hp-bg)] px-3.5 text-sm font-medium text-[var(--hp-warn-text)] hover:bg-[var(--hp-surface-2)]"
                        >
                          <Flag className="h-4 w-4 shrink-0" />
                          <span>Report video</span>
                        </button>

                        {!isOwner && (
                          <button
                            type="button"
                            onClick={() => setMenuSubView('block_confirm')}
                            style={{ color: 'var(--hp-danger-text)' }}
                            className="flex min-h-[44px] w-full items-center gap-3 rounded-lg border border-[var(--hp-danger-border)] bg-[var(--hp-danger-bg)] px-3.5 text-sm font-medium"
                          >
                            <Ban className="h-4 w-4 shrink-0" />
                            <span>Block @{menuVideo.creatorUsername}</span>
                          </button>
                        )}
                      </div>
                    </>
                  );
                })()}
              </div>
            )}

            {menuSubView === 'about' && (
              <div className="mt-4 space-y-3 text-xs">
                <div className="rounded-lg border border-[var(--hp-border)] bg-[var(--hp-bg)] p-4 space-y-2">
                  <div className="flex justify-between gap-2">
                    <span className="text-[var(--hp-muted)]">Creator</span>
                    <span className="font-semibold">@{menuVideo.creatorUsername}</span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-[var(--hp-muted)]">Title</span>
                    <span className="font-medium text-right">{menuVideo.title}</span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-[var(--hp-muted)]">Source &amp; Rights</span>
                    <span className="font-medium text-right">{(menuVideo.sourceAttribution || '').replace(/^(External|YouTube)\s*·\s*/i, '')}</span>
                  </div>
                  {menuVideo.externalPlatform && (
                    <div className="flex justify-between gap-2">
                      <span className="text-[var(--hp-muted)]">External App</span>
                      <span className="font-medium text-right">{menuVideo.externalPlatform}</span>
                    </div>
                  )}
                  <div className="flex justify-between gap-2">
                    <span className="text-[var(--hp-muted)]">Duration</span>
                    <span className="font-mono-nums">{menuVideo.durationSec}s</span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-[var(--hp-muted)]">File size</span>
                    <span className="font-mono-nums">{formatFileSizeLabel(menuVideo.fileSizeBytes)}</span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-[var(--hp-muted)]">Published</span>
                    <span className="font-mono-nums">{new Date(menuVideo.createdAt).toLocaleDateString()}</span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-[var(--hp-muted)]">Downloads</span>
                    <span className="font-mono-nums">
                      {menuVideo.rightsBasis === 'authorised_embed'
                        ? 'External link only'
                        : `${menuVideo.downloadsCount || 0} · ${
                            menuVideo.allowDownloads ? 'Enabled' : 'Disabled'
                          }`}
                    </span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setMenuSubView('actions')}
                  className="min-h-[42px] w-full rounded-lg border border-[var(--hp-border-strong)] px-4 text-xs font-semibold"
                >
                  Back to options
                </button>
              </div>
            )}

            {menuSubView === 'why_seeing' && (
              <div className="mt-4 space-y-3 text-xs">
                {whySeeingLoading ? (
                  <p className="py-4 text-center text-[var(--hp-muted)]">Checking recommendation signals...</p>
                ) : whySeeingData ? (
                  <>
                    <div className="rounded-lg border border-[var(--hp-border)] bg-[var(--hp-bg)] p-4 space-y-2.5">
                      <div className="font-semibold text-[var(--hp-text)]">
                        {whySeeingData.primaryReason}
                      </div>
                      <div className="space-y-1.5">
                        {whySeeingData.signals.map((sig, i) => (
                          <div key={i} className="flex items-center justify-between gap-2 text-[var(--hp-muted)]">
                            <span>{sig.label}</span>
                            <span className="font-mono-nums text-[var(--hp-text)]">{sig.weightLabel}</span>
                          </div>
                        ))}
                      </div>
                      {whySeeingData.isDiscoverySlot && (
                        <p className="text-[11px] text-[var(--hp-brand)]">
                          Includes diversity &amp; fresh-creator discovery rotation.
                        </p>
                      )}
                      <p className="border-t border-[var(--hp-border)] pt-2 text-[11px] text-[var(--hp-muted)]">
                        {whySeeingData.fairnessGuarantee}
                      </p>
                    </div>
                  </>
                ) : (
                  <p className="text-[var(--hp-muted)]">Explanation unavailable right now.</p>
                )}
                <button
                  type="button"
                  onClick={() => setMenuSubView('actions')}
                  className="min-h-[42px] w-full rounded-lg border border-[var(--hp-border-strong)] px-4 text-xs font-semibold"
                >
                  Back to options
                </button>
              </div>
            )}

            {menuSubView === 'block_confirm' && (
              <div className="mt-4 space-y-4 text-sm">
                <p className="text-xs leading-relaxed text-[var(--hp-muted)]">
                  Blocking <strong className="text-[var(--hp-text)]">@{menuVideo.creatorUsername}</strong> hides their
                  videos from your feed and prevents direct messages between your accounts. You can unblock them anytime
                  from Settings.
                </p>
                <div className="flex flex-wrap justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setMenuSubView('actions')}
                    className="min-h-[42px] rounded-lg border border-[var(--hp-border)] px-4 text-xs font-medium text-[var(--hp-muted)]"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleConfirmBlockCreator(menuVideo)}
                    style={{
                      backgroundColor: 'var(--hp-danger-bg)',
                      borderColor: 'var(--hp-danger-border)',
                      color: 'var(--hp-danger-text)',
                    }}
                    className="min-h-[42px] rounded-lg border px-4 text-xs font-semibold"
                  >
                    Confirm Block
                  </button>
                </div>
              </div>
            )}

            {menuSubView === 'edit' && (
              <form onSubmit={handleSaveCreatorVideoEdits} className="mt-4 space-y-3 text-xs">
                <div>
                  <label htmlFor="edit-vid-title" className="block font-medium text-[var(--hp-muted)]">
                    Title
                  </label>
                  <input
                    id="edit-vid-title"
                    type="text"
                    required
                    value={editTitle}
                    onChange={(e) => setEditTitle(e.target.value)}
                    className="mt-1 w-full min-h-[40px] rounded-lg border border-[var(--hp-border)] bg-[var(--hp-bg)] px-3 text-sm"
                  />
                </div>
                <div>
                  <label htmlFor="edit-vid-caption" className="block font-medium text-[var(--hp-muted)]">
                    Caption
                  </label>
                  <textarea
                    id="edit-vid-caption"
                    rows={2}
                    value={editCaption}
                    onChange={(e) => setEditCaption(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-[var(--hp-border)] bg-[var(--hp-bg)] p-2.5 text-sm"
                  />
                </div>
                <div>
                  <label htmlFor="edit-vid-overlay" className="block font-medium text-[var(--hp-muted)]">
                    Text overlay
                  </label>
                  <input
                    id="edit-vid-overlay"
                    type="text"
                    maxLength={90}
                    value={editOverlay}
                    onChange={(e) => setEditOverlay(e.target.value)}
                    className="mt-1 w-full min-h-[40px] rounded-lg border border-[var(--hp-border)] bg-[var(--hp-bg)] px-3 text-xs"
                  />
                </div>
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  <div>
                    <label className="block font-medium text-[var(--hp-muted)] mb-1">Visibility</label>
                    <CustomSelect
                      ariaLabel="Edit video visibility"
                      size="sm"
                      value={editVisibility}
                      onChange={(val) => setEditVisibility(val as VideoVisibility)}
                      options={[
                        { value: 'public', label: 'Public Feed' },
                        { value: 'creator_beta', label: 'Signed-In Users' },
                        { value: 'unlisted', label: 'Unlisted' },
                        { value: 'draft', label: 'Draft' },
                      ]}
                    />
                  </div>
                  <div>
                    <label className="block font-medium text-[var(--hp-muted)] mb-1">Comments</label>
                    <CustomSelect
                      ariaLabel="Edit comment permissions"
                      size="sm"
                      value={editAllowComments}
                      onChange={(val) => setEditAllowComments(val as 'everyone' | 'followers' | 'off')}
                      options={[
                        { value: 'everyone', label: 'Everyone' },
                        { value: 'followers', label: 'Followers Only' },
                        { value: 'off', label: 'Off' },
                      ]}
                    />
                  </div>
                </div>
                {menuVideo.rightsBasis !== 'authorised_embed' && (
                  <div className="space-y-2 pt-1">
                    <ToggleSwitch
                      checked={editAllowDownloads}
                      onChange={setEditAllowDownloads}
                      label="Allow video downloads"
                    />
                    <ToggleSwitch
                      checked={editWatermarkCreator}
                      onChange={setEditWatermarkCreator}
                      label="Show @username in watermark"
                    />
                  </div>
                )}
                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setMenuSubView('actions')}
                    className="min-h-[40px] rounded-lg border border-[var(--hp-border)] px-4 text-xs text-[var(--hp-muted)]"
                  >
                    Back
                  </button>
                  <button
                    type="submit"
                    disabled={editSaving}
                    className="min-h-[40px] rounded-lg bg-[var(--hp-accent)] px-4 text-xs font-semibold text-[var(--hp-accent-text)]"
                  >
                    {editSaving ? 'Saving...' : 'Save Changes'}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      {activeStatusStory && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-label={`Status update by @${activeStatusStory.username}`}
          onClick={(e) => {
            if (e.target === e.currentTarget) setActiveStatusStory(null);
          }}
        >
          <div className="relative w-full max-w-sm overflow-hidden rounded-2xl border border-white/15 bg-[#141518] text-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-white/10 px-4 py-3">
              <button
                type="button"
                onClick={() => {
                  const cid = activeStatusStory.userId;
                  setActiveStatusStory(null);
                  onOpenCreatorProfile(cid);
                }}
                className="flex items-center gap-2.5 text-left"
              >
                {activeStatusStory.avatarUrl ? (
                  <img
                    src={activeStatusStory.avatarUrl}
                    alt={activeStatusStory.displayName}
                    className="h-8 w-8 rounded-full object-cover"
                  />
                ) : (
                  <div className="flex h-8 w-8 items-center justify-center rounded-full bg-white/15 text-xs font-bold">
                    {activeStatusStory.displayName.slice(0, 1).toUpperCase()}
                  </div>
                )}
                <div>
                  <div className="text-xs font-semibold">{activeStatusStory.displayName}</div>
                  <div className="text-[11px] text-white/65">
                    @{activeStatusStory.username} · 24h status
                  </div>
                </div>
              </button>
              <button
                type="button"
                onClick={() => setActiveStatusStory(null)}
                aria-label="Close status viewer"
                className="flex h-8 w-8 items-center justify-center rounded-lg bg-white/10 text-white hover:bg-white/20"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div
              className="flex min-h-[280px] flex-col items-center justify-center p-6 text-center"
              style={
                activeStatusStory.mediaKind === 'text' && activeStatusStory.backgroundTone
                  ? { backgroundColor: activeStatusStory.backgroundTone }
                  : undefined
              }
            >
              {activeStatusStory.mediaKind === 'image' && activeStatusStory.mediaUrl && (
                <img
                  src={activeStatusStory.mediaUrl}
                  alt="Status media"
                  className="max-h-72 w-full rounded-xl object-contain"
                />
              )}
              {activeStatusStory.mediaKind === 'video' && activeStatusStory.mediaUrl && (
                <video
                  src={activeStatusStory.mediaUrl}
                  controls
                  autoPlay
                  playsInline
                  className="max-h-72 w-full rounded-xl bg-black object-contain"
                />
              )}
              {activeStatusStory.text && (
                <p className="mt-3 text-base font-medium leading-relaxed text-white">
                  {activeStatusStory.text}
                </p>
              )}
            </div>
          </div>
        </div>
      )}

      {shareModalVideo && (() => {
        const shareUrl = getResolvedVideoShareUrl(shareModalVideo);
        const showingAiStudioHost = isAiStudioOrigin(shareUrl);
        return (
          <div
            className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 p-0 sm:items-center sm:p-4 backdrop-blur-sm"
            role="dialog"
            aria-modal="true"
            aria-labelledby="share-clip-title"
            onClick={(e) => {
              if (e.target === e.currentTarget) setShareModalVideo(null);
            }}
          >
            <div className="w-full max-w-md rounded-t-2xl border border-[var(--hp-border-strong)] bg-[var(--hp-surface)] p-5 text-[var(--hp-text)] shadow-2xl sm:rounded-2xl space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <h2 id="share-clip-title" className="text-base font-bold">
                    Share Clip
                  </h2>
                  <p className="mt-0.5 truncate text-xs text-[var(--hp-muted)]">
                    {shareModalVideo.title} · @{shareModalVideo.creatorUsername}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShareModalVideo(null)}
                  aria-label="Close share dialog"
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[var(--hp-border)] text-[var(--hp-muted)] hover:text-[var(--hp-text)]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="space-y-2">
                <label htmlFor="hoppic-share-url-input" className="block text-xs font-medium text-[var(--hp-muted)]">
                  Direct HopPic link
                </label>
                <div className="flex items-center gap-2">
                  <input
                    id="hoppic-share-url-input"
                    type="text"
                    readOnly
                    value={shareUrl}
                    onFocus={(e) => e.currentTarget.select()}
                    className="min-h-[42px] flex-1 rounded-lg border border-[var(--hp-border)] bg-[var(--hp-bg)] px-3 text-xs font-mono text-[var(--hp-text)]"
                  />
                  <button
                    type="button"
                    onClick={async () => {
                      const ok = await copyTextToClipboard(shareUrl);
                      setShareUrlCopied(ok);
                      if (ok) {
                        setShareNotice('Link copied');
                        setTimeout(() => setShareNotice(null), 2200);
                      }
                    }}
                    className="inline-flex min-h-[42px] shrink-0 items-center gap-1.5 rounded-lg bg-[var(--hp-accent)] px-4 text-xs font-semibold text-[var(--hp-accent-text)]"
                  >
                    {shareUrlCopied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                    <span>{shareUrlCopied ? 'Copied' : 'Copy'}</span>
                  </button>
                </div>

                {typeof navigator !== 'undefined' && typeof navigator.share === 'function' && (
                  <button
                    type="button"
                    onClick={() => {
                      navigator
                        .share({
                          title: `${shareModalVideo.title} · HopPic`,
                          text: `${shareModalVideo.caption} (@${shareModalVideo.creatorUsername})`,
                          url: shareUrl,
                        })
                        .catch(() => {});
                    }}
                    className="inline-flex min-h-[40px] w-full items-center justify-center gap-2 rounded-lg border border-[var(--hp-border-strong)] bg-[var(--hp-bg)] px-4 text-xs font-semibold text-[var(--hp-text)] hover:bg-[var(--hp-surface-2)]"
                  >
                    <Share2 className="h-4 w-4" />
                    <span>Share via Device Apps</span>
                  </button>
                )}
              </div>

              {currentUser && (shareFriends.length > 0 || shareCommunities.length > 0) && (() => {
                const q = shareQuery.trim().toLowerCase();
                const friends = shareFriends.filter((f) => !q || f.title.toLowerCase().includes(q));
                const comms = shareCommunities.filter((c) => !q || c.name.toLowerCase().includes(q));
                return (
                  <div className="border-t border-[var(--hp-border)] pt-3 space-y-2.5">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-[var(--hp-text)]">Send on HopPic</span>
                      <span className="text-[11px] text-[var(--hp-muted)]">Sends playable clip card</span>
                    </div>
                    <input
                      type="search"
                      value={shareQuery}
                      onChange={(e) => setShareQuery(e.target.value)}
                      placeholder="Search friends or communities..."
                      className="min-h-[36px] w-full rounded-lg border border-[var(--hp-border)] bg-[var(--hp-bg)] px-3 text-xs text-[var(--hp-text)] placeholder:text-[var(--hp-muted)] focus:outline-none focus:border-[var(--hp-brand)]"
                    />
                    <div className="max-h-48 divide-y divide-[var(--hp-border)]/60 overflow-y-auto rounded-xl border border-[var(--hp-border)] bg-[var(--hp-bg)]">
                      {friends.map((f) => {
                        const key = `dm_${f.id}`;
                        const sent = Boolean(shareSentTargets[key]);
                        const busy = shareSendingTarget === key;
                        return (
                          <div key={key} className="flex items-center justify-between gap-2.5 px-3 py-2">
                            <div className="flex min-w-0 items-center gap-2.5">
                              {f.avatarUrl ? (
                                <img src={f.avatarUrl} alt={f.title} className="h-7 w-7 shrink-0 rounded-full object-cover" />
                              ) : (
                                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[var(--hp-surface-2)] text-[10px] font-bold">
                                  {f.title.slice(0, 2).toUpperCase()}
                                </span>
                              )}
                              <div className="min-w-0">
                                <div className="truncate text-xs font-semibold">{f.title}</div>
                                <div className="text-[10px] text-[var(--hp-muted)]">Direct Message</div>
                              </div>
                            </div>
                            <button
                              type="button"
                              disabled={sent || busy}
                              onClick={() => void handleShareVideoToTarget('dm', f.id)}
                              className={`shrink-0 rounded-lg px-3 py-1.5 text-[11px] font-semibold transition ${
                                sent
                                  ? 'bg-emerald-500/20 text-emerald-300'
                                  : 'bg-[var(--hp-accent)] text-[var(--hp-accent-text)] hover:brightness-110 disabled:opacity-60'
                              }`}
                            >
                              {sent ? 'Sent' : busy ? '...' : 'Send'}
                            </button>
                          </div>
                        );
                      })}
                      {comms.map((c) => {
                        const key = `group_${c.id}`;
                        const sent = Boolean(shareSentTargets[key]);
                        const busy = shareSendingTarget === key;
                        return (
                          <div key={key} className="flex items-center justify-between gap-2.5 px-3 py-2">
                            <div className="flex min-w-0 items-center gap-2.5">
                              {c.avatarUrl ? (
                                <img src={c.avatarUrl} alt={c.name} className="h-7 w-7 shrink-0 rounded-lg object-cover" />
                              ) : (
                                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[var(--hp-surface-2)] text-[10px] font-bold">
                                  #
                                </span>
                              )}
                              <div className="min-w-0">
                                <div className="truncate text-xs font-semibold">{c.name}</div>
                                <div className="text-[10px] text-[var(--hp-muted)]">Community · #general</div>
                              </div>
                            </div>
                            <button
                              type="button"
                              disabled={sent || busy}
                              onClick={() => void handleShareVideoToTarget('group', c.id)}
                              className={`shrink-0 rounded-lg px-3 py-1.5 text-[11px] font-semibold transition ${
                                sent
                                  ? 'bg-emerald-500/20 text-emerald-300'
                                  : 'bg-[var(--hp-accent)] text-[var(--hp-accent-text)] hover:brightness-110 disabled:opacity-60'
                              }`}
                            >
                              {sent ? 'Sent' : busy ? '...' : 'Share'}
                            </button>
                          </div>
                        );
                      })}
                      {friends.length === 0 && comms.length === 0 && (
                        <div className="p-3 text-center text-[11px] text-[var(--hp-muted)]">
                          No matching friends or communities.
                        </div>
                      )}
                    </div>
                  </div>
                );
              })()}

              {showingAiStudioHost && (
                <form
                  onSubmit={(e) => void handleSaveCustomLiveOrigin(e)}
                  className="rounded-xl border border-[var(--hp-border)] bg-[var(--hp-bg)] p-3.5 space-y-2"
                >
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--hp-text)]">
                    <Link2 className="h-3.5 w-3.5 text-[var(--hp-brand)]" />
                    <span>Use your real live HopPic domain instead</span>
                  </div>
                  <p className="text-[11px] text-[var(--hp-muted)]">
                    You are currently previewing inside AI Studio. Enter your live site URL (e.g. Cloudflare Workers or custom domain) so shared links always point there.
                  </p>
                  <div className="flex gap-2">
                    <input
                      type="url"
                      value={customLiveUrlInput}
                      onChange={(e) => setCustomLiveUrlInput(e.target.value)}
                      placeholder="https://hoppic.your-name.workers.dev"
                      className="min-h-[38px] flex-1 rounded-lg border border-[var(--hp-border)] bg-[var(--hp-surface)] px-3 text-xs text-[var(--hp-text)]"
                    />
                    <button
                      type="submit"
                      disabled={savingCustomLiveUrl}
                      className="min-h-[38px] shrink-0 rounded-lg bg-[var(--hp-brand)] px-3 text-xs font-semibold text-[var(--hp-accent-text)] disabled:opacity-50"
                    >
                      {savingCustomLiveUrl ? 'Saving...' : 'Save URL'}
                    </button>
                  </div>
                  {customLiveUrlError && (
                    <p style={{ color: 'var(--hp-danger-text)' }} className="text-[11px]">
                      {customLiveUrlError}
                    </p>
                  )}
                </form>
              )}
            </div>
          </div>
        );
      })()}

      {collectionPickerVideo && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 p-0 sm:items-center sm:p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-label="Add to HopCollection"
          onClick={(e) => {
            if (e.target === e.currentTarget) setCollectionPickerVideo(null);
          }}
        >
          <div className="w-full max-w-sm rounded-t-2xl border border-[var(--hp-border-strong)] bg-[var(--hp-surface)] p-5 text-[var(--hp-text)] shadow-2xl sm:rounded-2xl space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold">Save to HopCollection</h2>
              <button
                type="button"
                onClick={() => setCollectionPickerVideo(null)}
                aria-label="Close collection picker"
                className="flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--hp-border)] text-[var(--hp-muted)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            {collectionsLoading ? (
              <p className="text-xs text-[var(--hp-muted)]">Loading collections...</p>
            ) : userCollections.length === 0 ? (
              <p className="text-xs text-[var(--hp-muted)]">
                No HopCollections yet. Create a collection in your Profile &rarr; Collections tab first.
              </p>
            ) : (
              <div className="space-y-2 max-h-60 overflow-y-auto">
                {userCollections.map((col) => (
                  <button
                    key={col.id}
                    type="button"
                    onClick={() => void handleAddToCollection(col.id)}
                    className="flex w-full items-center justify-between rounded-lg border border-[var(--hp-border)] bg-[var(--hp-bg)] px-3.5 py-2.5 text-left text-xs font-semibold hover:border-[var(--hp-accent)]"
                  >
                    <span className="truncate">{col.title}</span>
                    <span className="font-mono-nums text-[var(--hp-muted)]">{col.itemsCount} items</span>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      <GifPickerModal
        isOpen={commentGifOpen}
        onClose={() => setCommentGifOpen(false)}
        onSelectGif={(gif) => {
          setCommentImageUrl(gif.gifUrl);
          setCommentAttachmentMime('image/gif');
          setCommentGifOpen(false);
          setShowImageAttach(false);
        }}
      />

      <SecretWarningDialog
        isOpen={secretWarningOpen}
        findings={secretFindings}
        onEdit={() => setSecretWarningOpen(false)}
        onSendAnyway={() => submitComment(true)}
      />
    </div>
  );
};
