import React, { useEffect, useRef, useState } from 'react';
import {
  Bookmark,
  ChevronDown,
  ChevronUp,
  Flag,
  Heart,
  MessageCircle,
  Music2,
  Pin,
  Repeat2,
  Search,
  Share2,
  Volume2,
  VolumeX,
  X,
  RotateCcw,
  SkipForward,
  Image as ImageIcon,
} from 'lucide-react';
import { apiRequest, ApiError } from '../lib/api';
import { scanForSecrets, validateCommentAttachmentMime, type SecretFinding } from '../shared/security';
import type { CommentRecord, PrivateAccountDetails, VideoRecord } from '../shared/types';
import { SecretWarningDialog } from './SecretWarningDialog';

interface VideoFeedViewProps {
  videos: VideoRecord[];
  activeTab: 'for_you' | 'following';
  onTabChange: (tab: 'for_you' | 'following') => void;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  currentUser: PrivateAccountDetails | null;
  onRequireAuth: () => void;
  onVideoUpdated: (updated: VideoRecord) => void;
  onOpenCreatorProfile: (creatorId: string) => void;
  onOpenReportModal: (target: {
    targetType: 'video' | 'comment';
    targetId: string;
    targetLabel: string;
    timestampSec?: number;
  }) => void;
}

export const VideoFeedView: React.FC<VideoFeedViewProps> = ({
  videos,
  activeTab,
  onTabChange,
  searchQuery,
  onSearchChange,
  currentUser,
  onRequireAuth,
  onVideoUpdated,
  onOpenCreatorProfile,
  onOpenReportModal,
}) => {
  const [activeIndex, setActiveIndex] = useState(0);
  const [isMuted, setIsMuted] = useState(true);
  const [isPaused, setIsPaused] = useState(false);
  const [isBuffering, setIsBuffering] = useState(false);
  const [playbackError, setPlaybackError] = useState<string | null>(null);
  const [searchOpen, setSearchOpen] = useState(false);

  // Conversation (Comments) state
  const [commentsOpenMobile, setCommentsOpenMobile] = useState(false);
  const [commentsTab, setCommentsTab] = useState<'top' | 'newest' | 'picks'>('top');
  const [comments, setComments] = useState<CommentRecord[]>([]);
  const [commentsLoading, setCommentsLoading] = useState(false);
  const [commentBody, setCommentBody] = useState('');
  const [commentImageUrl, setCommentImageUrl] = useState('');
  const [showImageAttach, setShowImageAttach] = useState(false);
  const [replyTo, setReplyTo] = useState<CommentRecord | null>(null);
  const [commentError, setCommentError] = useState<string | null>(null);
  const [shareNotice, setShareNotice] = useState<string | null>(null);

  // Secret Send Warning state
  const [secretFindings, setSecretFindings] = useState<SecretFinding[]>([]);
  const [secretWarningOpen, setSecretWarningOpen] = useState(false);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const touchStartY = useRef<number | null>(null);

  const clampedIndex = videos.length > 0 ? Math.min(activeIndex, videos.length - 1) : 0;
  const currentVideo = videos[clampedIndex] || null;

  useEffect(() => {
    setActiveIndex(0);
  }, [activeTab, searchQuery]);

  useEffect(() => {
    if (!currentVideo) return;
    setPlaybackError(null);
    setIsPaused(false);
    setCommentsLoading(true);

    apiRequest<{ comments: CommentRecord[] }>(`/api/videos/${currentVideo.id}/comments`)
      .then((res) => setComments(res.comments))
      .catch(() => setComments([]))
      .finally(() => setCommentsLoading(false));

    apiRequest(`/api/videos/${currentVideo.id}/view`, { method: 'POST' }).catch(() => {});
  }, [currentVideo?.id]);

  // Enforce non-destructive trim bounds during native playback
  useEffect(() => {
    const el = videoRef.current;
    if (!el || !currentVideo) return;

    const handleTimeUpdate = () => {
      if (currentVideo.trimEndSec > currentVideo.trimStartSec && el.currentTime >= currentVideo.trimEndSec) {
        el.currentTime = currentVideo.trimStartSec;
      }
    };
    el.addEventListener('timeupdate', handleTimeUpdate);
    return () => el.removeEventListener('timeupdate', handleTimeUpdate);
  }, [currentVideo?.id, currentVideo?.trimStartSec, currentVideo?.trimEndSec]);

  // Keyboard vertical navigation
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return;
      if (e.key === 'ArrowDown' && clampedIndex < videos.length - 1) {
        e.preventDefault();
        setActiveIndex((i) => Math.min(videos.length - 1, i + 1));
      } else if (e.key === 'ArrowUp' && clampedIndex > 0) {
        e.preventDefault();
        setActiveIndex((i) => Math.max(0, i - 1));
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [clampedIndex, videos.length]);

  function goNext() {
    if (clampedIndex < videos.length - 1) setActiveIndex(clampedIndex + 1);
  }

  function goPrev() {
    if (clampedIndex > 0) setActiveIndex(clampedIndex - 1);
  }

  function togglePlayPause() {
    const el = videoRef.current;
    if (!el) return;
    if (el.paused) {
      el.play().catch(() => {});
      setIsPaused(false);
    } else {
      el.pause();
      setIsPaused(true);
    }
  }

  async function handleAction(action: 'like' | 'save' | 'repost') {
    if (!currentVideo) return;
    if (!currentUser) {
      onRequireAuth();
      return;
    }
    try {
      const res = await apiRequest<{ video: VideoRecord }>(`/api/videos/${currentVideo.id}/${action}`, {
        method: 'POST',
      });
      onVideoUpdated(res.video);
    } catch {
      // handled silently
    }
  }

  async function handleFollowCreator() {
    if (!currentVideo) return;
    if (!currentUser) {
      onRequireAuth();
      return;
    }
    try {
      const res = await apiRequest<{ following: boolean }>(`/api/users/${currentVideo.creatorId}/follow`, {
        method: 'POST',
      });
      onVideoUpdated({ ...currentVideo, viewerFollowsCreator: res.following });
    } catch {
      // ignore
    }
  }

  async function handleShare() {
    if (!currentVideo) return;
    const shareUrl = `${window.location.origin}/?video=${encodeURIComponent(currentVideo.id)}`;
    try {
      if (navigator.share) {
        await navigator.share({
          title: `${currentVideo.title} · HopPic`,
          text: `${currentVideo.caption} (@${currentVideo.creatorUsername})`,
          url: shareUrl,
        });
      } else if (navigator.clipboard) {
        await navigator.clipboard.writeText(shareUrl);
        setShareNotice('Link copied with creator attribution');
        setTimeout(() => setShareNotice(null), 2500);
      }
    } catch {
      setShareNotice('Share cancelled');
      setTimeout(() => setShareNotice(null), 2000);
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
    if (!trimmed) return;

    if (commentImageUrl.trim()) {
      const lower = commentImageUrl.trim().toLowerCase();
      if (lower.endsWith('.gif') || !validateCommentAttachmentMime('image/jpeg') || lower.includes('.mp4')) {
        setCommentError('GIFs and video comments are not permitted. Use PNG or JPEG images only.');
        return;
      }
    }

    if (!acknowledgeSecretWarning) {
      const localScan = scanForSecrets(trimmed);
      if (localScan.hasPotentialSecret) {
        setSecretFindings(localScan.findings);
        setSecretWarningOpen(true);
        return;
      }
    }

    try {
      const res = await apiRequest<{ comment: CommentRecord }>(`/api/videos/${currentVideo.id}/comments`, {
        method: 'POST',
        body: JSON.stringify({
          body: trimmed,
          parentId: replyTo?.id || null,
          imageAttachmentUrl: commentImageUrl.trim() || null,
          attachmentMime: commentImageUrl.trim() ? 'image/jpeg' : null,
          acknowledgeSecretWarning,
        }),
      });
      setComments((prev) => [res.comment, ...prev]);
      onVideoUpdated({ ...currentVideo, commentsCount: currentVideo.commentsCount + 1 });
      setCommentBody('');
      setCommentImageUrl('');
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
    <div className="flex h-full flex-col bg-[var(--hp-surface)] text-[var(--hp-text)]">
      <div className="flex items-center justify-between border-b border-white/10 px-4 py-3">
        <div>
          <h2 className="font-display text-base font-semibold">Conversation</h2>
          <p className="text-xs text-[var(--hp-muted)] tabular-nums">
            {comments.length} {comments.length === 1 ? 'reply' : 'replies'} · Image attachments only (no GIFs)
          </p>
        </div>
        {commentsOpenMobile && (
          <button
            type="button"
            onClick={() => setCommentsOpenMobile(false)}
            aria-label="Close Conversation panel"
            className="flex h-10 w-10 items-center justify-center rounded-xl text-[var(--hp-muted)] hover:bg-[var(--hp-surface-2)]"
          >
            <X className="h-5 w-5" />
          </button>
        )}
      </div>

      {/* Tabs: Top, Newest, Creator Picks */}
      <div className="flex gap-1 border-b border-white/10 px-4 py-2">
        {(['top', 'newest', 'picks'] as const).map((tab) => (
          <button
            key={tab}
            type="button"
            onClick={() => setCommentsTab(tab)}
            className={`min-h-[36px] rounded-lg px-3 text-xs font-medium whitespace-nowrap transition-colors ${
              commentsTab === tab
                ? 'bg-[var(--hp-surface-2)] text-[var(--hp-accent)]'
                : 'text-[var(--hp-muted)] hover:text-[var(--hp-text)]'
            }`}
          >
            {tab === 'top' ? 'Top' : tab === 'newest' ? 'Newest' : 'Creator Picks'}
          </button>
        ))}
      </div>

      <div className="flex-1 overflow-y-auto px-4 py-3 space-y-3">
        {commentsLoading && <p className="text-xs text-[var(--hp-muted)]">Loading conversation...</p>}
        {!commentsLoading && displayedComments.length === 0 && (
          <p className="py-6 text-center text-sm text-[var(--hp-muted)]">
            {commentsTab === 'picks'
              ? 'No Creator Picks pinned yet (max 3 per video).'
              : 'No comments yet. Start the conversation below.'}
          </p>
        )}
        {displayedComments.map((c) => {
          const isReply = Boolean(c.parentId);
          return (
            <div
              key={c.id}
              className={`rounded-xl border border-white/5 bg-[var(--hp-bg)]/60 p-3 ${
                isReply ? 'ml-5' : ''
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex items-center gap-2 text-xs">
                    <span className="font-semibold text-[var(--hp-text)] truncate">
                      @{c.authorUsername}
                    </span>
                    {c.isCreatorPick && (
                      <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--hp-accent)]">
                        <Pin className="h-3 w-3" />
                        Creator Pick
                      </span>
                    )}
                  </div>
                  <p className="mt-1 text-sm text-[var(--hp-text)]/95 break-words leading-relaxed">
                    {c.body}
                  </p>
                  {c.imageAttachmentUrl && (
                    <img
                      src={c.imageAttachmentUrl}
                      alt="Comment attachment"
                      referrerPolicy="no-referrer"
                      className="mt-2 max-h-40 rounded-lg border border-white/10 object-cover"
                    />
                  )}
                </div>
              </div>
              <div className="mt-2 flex items-center gap-3 text-xs text-[var(--hp-muted)]">
                <button
                  type="button"
                  onClick={() => handleLikeComment(c.id)}
                  className={`inline-flex items-center gap-1 py-1 hover:text-[var(--hp-text)] ${
                    c.viewerHasLiked ? 'text-[var(--hp-accent)]' : ''
                  }`}
                >
                  <Heart className="h-3.5 w-3.5" />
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
                    className="py-1 hover:text-[var(--hp-accent)]"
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
                  className="ml-auto py-1 hover:text-amber-300"
                >
                  Report
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {/* Composer */}
      <div className="border-t border-white/10 p-3 space-y-2">
        {replyTo && (
          <div className="flex items-center justify-between text-xs text-[var(--hp-muted)]">
            <span>Replying to @{replyTo.authorUsername}</span>
            <button type="button" onClick={() => setReplyTo(null)} className="text-[var(--hp-accent)]">
              Cancel
            </button>
          </div>
        )}
        {commentError && <p className="text-xs text-red-300">{commentError}</p>}
        {showImageAttach && (
          <input
            type="url"
            value={commentImageUrl}
            onChange={(e) => setCommentImageUrl(e.target.value)}
            placeholder="Optional PNG/JPEG image URL (GIFs disabled)"
            className="w-full min-h-[38px] rounded-xl border border-white/10 bg-[var(--hp-bg)] px-3 text-xs"
          />
        )}
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setShowImageAttach((v) => !v)}
            aria-label="Attach image to comment"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-[var(--hp-bg)] text-[var(--hp-muted)] hover:text-[var(--hp-text)]"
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
            placeholder={currentUser ? 'Add to conversation...' : 'Sign in to join conversation...'}
            className="flex-1 min-h-[40px] rounded-xl border border-white/10 bg-[var(--hp-bg)] px-3 text-sm text-[var(--hp-text)] placeholder:text-[var(--hp-muted)]/60"
          />
          <button
            type="button"
            onClick={() => submitComment(false)}
            className="min-h-[40px] shrink-0 rounded-xl bg-[var(--hp-accent)] px-3.5 text-xs font-semibold text-[var(--hp-accent-text)]"
          >
            Post
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="relative flex h-full w-full items-center justify-center overflow-hidden bg-[var(--hp-bg)]">
      {/* Desktop Stage + Right Conversation Dock */}
      <div className="flex h-full w-full items-center justify-center gap-6 lg:px-6 lg:py-4">
        {/* VERTICAL 9:16 PLAYER VIEWPORT — FULL SCREEN ON MOBILE, CINEMA FRAME ON DESKTOP */}
        <div
          className="relative h-full w-full overflow-hidden bg-black lg:h-[calc(100vh-2rem)] lg:max-h-[840px] lg:w-auto lg:aspect-[9/16] lg:rounded-2xl lg:border lg:border-white/10"
          onTouchStart={(e) => {
            touchStartY.current = e.touches[0]?.clientY ?? null;
          }}
          onTouchEnd={(e) => {
            if (touchStartY.current === null) return;
            const endY = e.changedTouches[0]?.clientY ?? touchStartY.current;
            const diff = touchStartY.current - endY;
            if (diff > 55) goNext();
            else if (diff < -55) goPrev();
            touchStartY.current = null;
          }}
        >
          {/* CENTRE OF SCREEN: PURE VIDEO FOOTAGE ONLY (Zero centered logos, cards, or overlays) */}
          {currentVideo ? (
            <video
              key={currentVideo.id}
              ref={videoRef}
              src={currentVideo.videoUrl}
              poster={currentVideo.posterUrl}
              playsInline
              autoPlay
              loop
              muted={isMuted}
              preload={currentUser?.dataSaverMode ? 'metadata' : 'auto'}
              onClick={togglePlayPause}
              onWaiting={() => setIsBuffering(true)}
              onPlaying={() => {
                setIsBuffering(false);
                setPlaybackError(null);
              }}
              onCanPlay={() => setIsBuffering(false)}
              onError={() => {
                setIsBuffering(false);
                setPlaybackError('This video stream is temporarily unavailable or uses an unsupported codec.');
              }}
              className="h-full w-full cursor-pointer object-cover"
            />
          ) : (
            <div className="flex h-full w-full flex-col items-center justify-center bg-[var(--hp-surface)] p-6 text-center">
              <p className="font-display text-lg font-semibold">No matching videos yet</p>
              <p className="mt-2 text-sm text-[var(--hp-muted)]">
                {activeTab === 'following'
                  ? 'Follow creators or switch back to For You to browse Creator Beta clips.'
                  : 'Clear your search filter or upload a clip in Upload (+).'}
              </p>
              {activeTab === 'following' && (
                <button
                  type="button"
                  onClick={() => onTabChange('for_you')}
                  className="mt-4 min-h-[44px] rounded-xl bg-[var(--hp-accent)] px-4 text-sm font-semibold text-[var(--hp-accent-text)]"
                >
                  Browse For You
                </button>
              )}
            </div>
          )}

          {/* Subtle buffering indicator only when actively waiting — never a fake progress bar */}
          {isBuffering && !playbackError && (
            <div className="pointer-events-none absolute top-16 left-1/2 -translate-x-1/2 rounded-lg bg-black/55 px-3 py-1 text-xs text-white/90 backdrop-blur-sm">
              Buffering...
            </div>
          )}

          {/* Playback Error Recovery State (never blank or looping forever) */}
          {playbackError && (
            <div className="absolute inset-0 z-20 flex flex-col items-center justify-center bg-black/80 p-6 text-center">
              <p className="font-display text-base font-semibold text-white">{playbackError}</p>
              <div className="mt-4 flex gap-3">
                <button
                  type="button"
                  onClick={() => {
                    setPlaybackError(null);
                    videoRef.current?.load();
                    videoRef.current?.play().catch(() => {});
                  }}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[var(--hp-accent)] px-4 text-sm font-semibold text-[var(--hp-accent-text)]"
                >
                  <RotateCcw className="h-4 w-4" />
                  Try Again
                </button>
                <button
                  type="button"
                  onClick={goNext}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-white/20 bg-white/10 px-4 text-sm font-medium text-white"
                >
                  <SkipForward className="h-4 w-4" />
                  Next Video
                </button>
              </div>
            </div>
          )}

          {/* TOP EDGE OVERLAY: Small HopPic logo, feed tabs, and Search button */}
          <div className="pointer-events-none absolute inset-x-0 top-0 z-10 bg-gradient-to-b from-black/70 via-black/30 to-transparent px-4 pt-3 pb-8">
            <div className="pointer-events-auto flex items-center justify-between gap-2">
              <span className="font-display text-base font-bold tracking-tight text-white whitespace-nowrap">
                HopPic
              </span>
              <div className="flex items-center gap-1 rounded-xl bg-black/40 p-1 backdrop-blur-md">
                <button
                  type="button"
                  onClick={() => onTabChange('for_you')}
                  className={`min-h-[36px] rounded-lg px-3 text-xs font-semibold whitespace-nowrap transition-colors ${
                    activeTab === 'for_you' ? 'bg-[var(--hp-accent)] text-[#101411]' : 'text-white/85 hover:text-white'
                  }`}
                >
                  For You
                </button>
                <button
                  type="button"
                  onClick={() => onTabChange('following')}
                  className={`min-h-[36px] rounded-lg px-3 text-xs font-semibold whitespace-nowrap transition-colors ${
                    activeTab === 'following' ? 'bg-[var(--hp-accent)] text-[#101411]' : 'text-white/85 hover:text-white'
                  }`}
                >
                  Following
                </button>
              </div>
              <button
                type="button"
                onClick={() => setSearchOpen((v) => !v)}
                aria-label="Search and discover videos"
                className="flex h-10 w-10 items-center justify-center rounded-xl bg-black/40 text-white backdrop-blur-md hover:bg-black/60"
              >
                <Search className="h-4 w-4" />
              </button>
            </div>

            {searchOpen && (
              <div className="pointer-events-auto mt-2 flex items-center gap-2 rounded-xl border border-white/15 bg-[#101411]/95 px-3 py-1.5 backdrop-blur-md">
                <Search className="h-4 w-4 text-[var(--hp-muted)]" />
                <input
                  type="search"
                  aria-label="Search videos by keyword or hashtag"
                  value={searchQuery}
                  onChange={(e) => onSearchChange(e.target.value)}
                  placeholder="Search creators, titles, #hashtags..."
                  className="w-full bg-transparent py-1 text-sm text-white placeholder:text-white/50 focus:outline-none"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => onSearchChange('')}
                    aria-label="Clear search"
                    className="text-xs text-[var(--hp-accent)]"
                  >
                    Clear
                  </button>
                )}
              </div>
            )}
          </div>

          {/* RIGHT EDGE ACTION RAIL: Lightweight translucent controls */}
          {currentVideo && (
            <div className="absolute right-2.5 bottom-24 z-10 flex flex-col items-center gap-3 lg:bottom-8">
              <button
                type="button"
                onClick={() => handleAction('like')}
                aria-label={currentVideo.viewerHasLiked ? 'Unlike video' : 'Like video'}
                className="flex min-h-[44px] min-w-[44px] flex-col items-center justify-center gap-0.5 rounded-xl bg-black/35 px-2 py-1.5 text-white backdrop-blur-sm hover:bg-black/55"
              >
                <Heart
                  className={`h-5 w-5 ${currentVideo.viewerHasLiked ? 'fill-[var(--hp-accent)] text-[var(--hp-accent)]' : ''}`}
                />
                <span className="font-mono-nums text-[11px]">{currentVideo.likesCount}</span>
              </button>

              <button
                type="button"
                onClick={() => setCommentsOpenMobile(true)}
                aria-label="Open Conversation comments"
                className="flex min-h-[44px] min-w-[44px] flex-col items-center justify-center gap-0.5 rounded-xl bg-black/35 px-2 py-1.5 text-white backdrop-blur-sm hover:bg-black/55 xl:hidden"
              >
                <MessageCircle className="h-5 w-5" />
                <span className="font-mono-nums text-[11px]">{currentVideo.commentsCount}</span>
              </button>

              <button
                type="button"
                onClick={() => handleAction('repost')}
                aria-label="Repost video with attribution"
                className="flex min-h-[44px] min-w-[44px] flex-col items-center justify-center gap-0.5 rounded-xl bg-black/35 px-2 py-1.5 text-white backdrop-blur-sm hover:bg-black/55"
              >
                <Repeat2 className={`h-5 w-5 ${currentVideo.viewerHasReposted ? 'text-[var(--hp-accent)]' : ''}`} />
                <span className="font-mono-nums text-[11px]">{currentVideo.repostsCount}</span>
              </button>

              <button
                type="button"
                onClick={() => handleAction('save')}
                aria-label="Save video to collection"
                className="flex min-h-[44px] min-w-[44px] flex-col items-center justify-center gap-0.5 rounded-xl bg-black/35 px-2 py-1.5 text-white backdrop-blur-sm hover:bg-black/55"
              >
                <Bookmark
                  className={`h-5 w-5 ${currentVideo.viewerHasSaved ? 'fill-[var(--hp-accent)] text-[var(--hp-accent)]' : ''}`}
                />
                <span className="font-mono-nums text-[11px]">{currentVideo.savesCount}</span>
              </button>

              <button
                type="button"
                onClick={handleShare}
                aria-label="Share video"
                className="flex min-h-[44px] min-w-[44px] flex-col items-center justify-center gap-0.5 rounded-xl bg-black/35 px-2 py-1.5 text-white backdrop-blur-sm hover:bg-black/55"
              >
                <Share2 className="h-5 w-5" />
                <span className="text-[10px]">Share</span>
              </button>

              <button
                type="button"
                onClick={() => setIsMuted((m) => !m)}
                aria-label={isMuted ? 'Unmute video audio' : 'Mute video audio'}
                className="flex h-11 w-11 items-center justify-center rounded-xl bg-black/35 text-white backdrop-blur-sm hover:bg-black/55"
              >
                {isMuted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
              </button>

              <button
                type="button"
                onClick={() =>
                  onOpenReportModal({
                    targetType: 'video',
                    targetId: currentVideo.id,
                    targetLabel: `${currentVideo.title} (@${currentVideo.creatorUsername})`,
                    timestampSec: Math.floor(videoRef.current?.currentTime || 0),
                  })
                }
                aria-label="Report video"
                className="flex h-11 w-11 items-center justify-center rounded-xl bg-black/45 text-white backdrop-blur-sm hover:bg-black/65 hover:text-amber-300"
              >
                <Flag className="h-4 w-4" />
              </button>
            </div>
          )}

          {/* BOTTOM-LEFT METADATA: Creator name, caption, hashtags, sound (measured scrim for 4.5:1+ contrast) */}
          {currentVideo && (
            <div className="pointer-events-none absolute inset-x-0 bottom-0 z-10 bg-gradient-to-t from-black/85 via-black/45 to-transparent px-4 pt-12 pb-20 lg:pb-5 pr-20">
              {currentVideo.textOverlay && (
                <div className="mb-2 inline-block max-w-full rounded-lg bg-black/55 px-2.5 py-1 text-xs font-medium text-white backdrop-blur-sm">
                  {currentVideo.textOverlay}
                </div>
              )}

              <div className="pointer-events-auto flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => onOpenCreatorProfile(currentVideo.creatorId)}
                  className="text-left font-display text-sm font-bold text-white hover:underline"
                >
                  @{currentVideo.creatorUsername}
                </button>
                {currentUser?.id !== currentVideo.creatorId && (
                  <button
                    type="button"
                    onClick={handleFollowCreator}
                    className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition-colors ${
                      currentVideo.viewerFollowsCreator
                        ? 'bg-white/15 text-white'
                        : 'bg-[var(--hp-accent)] text-[#101411]'
                    }`}
                  >
                    {currentVideo.viewerFollowsCreator ? 'Following' : 'Follow'}
                  </button>
                )}
                {currentVideo.isDemoSeed && (
                  <span className="text-[11px] font-medium text-white/75">
                    · Demo Seed Clip
                  </span>
                )}
                {isPaused && <span className="text-[11px] font-medium text-[var(--hp-accent)]">· Paused</span>}
              </div>

              <p className="mt-1 text-sm text-white/95 line-clamp-2 leading-snug">
                {currentVideo.caption || currentVideo.title}
              </p>

              {currentVideo.hashtags.length > 0 && (
                <p className="mt-1 text-xs text-white/75 truncate">
                  {currentVideo.hashtags.map((h) => `#${h}`).join(' · ')}
                </p>
              )}

              <div className="mt-1.5 flex items-center gap-2 text-xs text-white/80">
                <Music2 className="h-3.5 w-3.5 shrink-0 text-[var(--hp-accent)]" />
                <span className="truncate">{currentVideo.soundTitle}</span>
                <span aria-hidden="true">·</span>
                <span className="font-mono-nums shrink-0">
                  {currentVideo.viewsCount} {currentVideo.viewsCount === 1 ? 'view' : 'views'}
                </span>
              </div>

              {shareNotice && (
                <div className="mt-2 inline-block rounded-lg bg-[var(--hp-accent)] px-2.5 py-1 text-xs font-semibold text-[#101411]">
                  {shareNotice}
                </div>
              )}
            </div>
          )}
        </div>

        {/* DESKTOP UP/DOWN VIDEO STEPPER CONTROLS */}
        {videos.length > 1 && (
          <div className="hidden lg:flex flex-col gap-2">
            <button
              type="button"
              onClick={goPrev}
              disabled={clampedIndex === 0}
              aria-label="Previous video"
              className="flex h-11 w-11 items-center justify-center rounded-xl border border-white/10 bg-[var(--hp-surface)] text-[var(--hp-text)] hover:bg-[var(--hp-surface-2)] disabled:opacity-35"
            >
              <ChevronUp className="h-5 w-5" />
            </button>
            <div className="text-center font-mono-nums text-xs text-[var(--hp-muted)]">
              {clampedIndex + 1}/{videos.length}
            </div>
            <button
              type="button"
              onClick={goNext}
              disabled={clampedIndex >= videos.length - 1}
              aria-label="Next video"
              className="flex h-11 w-11 items-center justify-center rounded-xl border border-white/10 bg-[var(--hp-surface)] text-[var(--hp-text)] hover:bg-[var(--hp-surface-2)] disabled:opacity-35"
            >
              <ChevronDown className="h-5 w-5" />
            </button>
          </div>
        )}

        {/* DESKTOP RIGHT DOCK: CONVERSATION PANEL + RIGHTS ATTRIBUTION */}
        {currentVideo && (
          <aside className="hidden xl:flex h-[calc(100vh-2rem)] max-h-[840px] w-[360px] flex-col overflow-hidden rounded-2xl border border-white/10 bg-[var(--hp-surface)]">
            <div className="border-b border-white/10 px-4 py-2.5 text-xs text-[var(--hp-muted)]">
              <div className="font-semibold text-[var(--hp-text)] truncate">{currentVideo.title}</div>
              <div className="mt-0.5 truncate">{currentVideo.sourceAttribution}</div>
            </div>
            <div className="flex-1 overflow-hidden">{ConversationPanel}</div>
          </aside>
        )}
      </div>

      {/* MOBILE CONVERSATION BOTTOM SHEET */}
      {commentsOpenMobile && (
        <div
          className="fixed inset-0 z-50 flex items-end bg-black/65 backdrop-blur-sm xl:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Conversation"
        >
          <div className="h-[78dvh] w-full overflow-hidden rounded-t-3xl border-t border-white/15 bg-[var(--hp-surface)]">
            {ConversationPanel}
          </div>
        </div>
      )}

      <SecretWarningDialog
        isOpen={secretWarningOpen}
        findings={secretFindings}
        onEdit={() => setSecretWarningOpen(false)}
        onSendAnyway={() => submitComment(true)}
      />
    </div>
  );
};
