import React, { useEffect, useRef, useState } from 'react';
import {
  Bookmark,
  ChevronDown,
  ChevronUp,
  Flag,
  Heart,
  Image as ImageIcon,
  MessageCircle,
  Music2,
  Pin,
  PlusSquare,
  Repeat2,
  RotateCcw,
  Search,
  Share2,
  SkipForward,
  Volume2,
  VolumeX,
  X,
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
  onOpenUploadTab: () => void;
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
  onOpenUploadTab,
  onVideoUpdated,
  onOpenCreatorProfile,
  onOpenReportModal,
}) => {
  const [activeIndex, setActiveIndex] = useState(0);
  const [isMuted, setIsMuted] = useState(true);
  const [pausedById, setPausedById] = useState<Record<string, boolean>>({});
  const [bufferingById, setBufferingById] = useState<Record<string, boolean>>({});
  const [errorById, setErrorById] = useState<Record<string, string | null>>({});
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

  const feedScrollerRef = useRef<HTMLDivElement | null>(null);
  const slideRefs = useRef<Array<HTMLDivElement | null>>([]);
  const videoRefs = useRef<Record<string, HTMLVideoElement | null>>({});

  const clampedIndex = videos.length > 0 ? Math.min(activeIndex, videos.length - 1) : 0;
  const currentVideo = videos[clampedIndex] || null;

  useEffect(() => {
    setActiveIndex(0);
    if (feedScrollerRef.current) {
      feedScrollerRef.current.scrollTop = 0;
    }
  }, [activeTab, searchQuery]);

  // Smooth snap-scroll detection using IntersectionObserver so the next video slides in continuously
  useEffect(() => {
    const root = feedScrollerRef.current;
    if (!root || videos.length === 0) return;

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting && entry.intersectionRatio >= 0.6) {
            const idxAttr = entry.target.getAttribute('data-video-index');
            const parsed = idxAttr ? Number(idxAttr) : NaN;
            if (!Number.isNaN(parsed)) {
              setActiveIndex(parsed);
            }
          }
        }
      },
      { root, threshold: [0.6] },
    );

    slideRefs.current.forEach((el) => {
      if (el) observer.observe(el);
    });

    return () => observer.disconnect();
  }, [videos.length]);

  // Auto-play active video slide and pause off-screen slides
  useEffect(() => {
    videos.forEach((v, idx) => {
      const el = videoRefs.current[v.id];
      if (!el) return;
      if (idx === clampedIndex && !pausedById[v.id]) {
        el.play().catch(() => {});
      } else {
        el.pause();
      }
    });
  }, [clampedIndex, videos, pausedById]);

  useEffect(() => {
    if (!currentVideo) {
      setComments([]);
      return;
    }
    setCommentsLoading(true);
    apiRequest<{ comments: CommentRecord[] }>(`/api/videos/${currentVideo.id}/comments`)
      .then((res) => setComments(res.comments))
      .catch(() => setComments([]))
      .finally(() => setCommentsLoading(false));

    apiRequest(`/api/videos/${currentVideo.id}/view`, { method: 'POST' }).catch(() => {});
  }, [currentVideo?.id]);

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

  function togglePlayPause(videoId: string) {
    const el = videoRefs.current[videoId];
    if (!el) return;
    if (el.paused) {
      setPausedById((prev) => ({ ...prev, [videoId]: false }));
      el.play().catch(() => {});
    } else {
      el.pause();
      setPausedById((prev) => ({ ...prev, [videoId]: true }));
    }
  }

  async function handleAction(video: VideoRecord, action: 'like' | 'save' | 'repost') {
    if (!currentUser) {
      onRequireAuth();
      return;
    }
    try {
      const res = await apiRequest<{ video: VideoRecord }>(`/api/videos/${video.id}/${action}`, {
        method: 'POST',
      });
      onVideoUpdated(res.video);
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

  async function handleShare(video: VideoRecord) {
    const shareUrl = `${window.location.origin}/?video=${encodeURIComponent(video.id)}`;
    try {
      if (navigator.share) {
        await navigator.share({
          title: `${video.title} · HopPic`,
          text: `${video.caption} (@${video.creatorUsername})`,
          url: shareUrl,
        });
      } else if (navigator.clipboard) {
        await navigator.clipboard.writeText(shareUrl);
        setShareNotice('Link copied');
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
      <div className="flex items-center justify-between border-b border-[var(--hp-border)] px-4 py-3">
        <div>
          <h2 className="text-base font-semibold">Comments</h2>
          <p className="text-xs text-[var(--hp-muted)] tabular-nums">
            {comments.length} {comments.length === 1 ? 'reply' : 'replies'} · PNG/JPEG images only
          </p>
        </div>
        {commentsOpenMobile && (
          <button
            type="button"
            onClick={() => setCommentsOpenMobile(false)}
            aria-label="Close Comments panel"
            className="flex h-10 w-10 items-center justify-center rounded-lg text-[var(--hp-muted)] hover:bg-[var(--hp-surface-2)]"
          >
            <X className="h-5 w-5" />
          </button>
        )}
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
          return (
            <div
              key={c.id}
              className={`rounded-lg border border-[var(--hp-border)] bg-[var(--hp-bg)] p-3 ${
                isReply ? 'ml-5' : ''
              }`}
            >
              <div className="min-w-0">
                <div className="flex items-center gap-2 text-xs">
                  <span className="font-semibold text-[var(--hp-text)] truncate">
                    @{c.authorUsername}
                  </span>
                  {c.isCreatorPick && (
                    <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--hp-text)]">
                      <Pin className="h-3 w-3" />
                      Creator Pick
                    </span>
                  )}
                </div>
                <p className="mt-1 text-sm text-[var(--hp-text)] break-words leading-relaxed">
                  {c.body}
                </p>
                {c.imageAttachmentUrl && (
                  <img
                    src={c.imageAttachmentUrl}
                    alt="Comment attachment"
                    referrerPolicy="no-referrer"
                    className="mt-2 max-h-40 rounded-md border border-[var(--hp-border)] object-cover"
                  />
                )}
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
            onChange={(e) => setCommentImageUrl(e.target.value)}
            placeholder="Optional PNG/JPEG image URL (GIFs disabled)"
            className="w-full min-h-[38px] rounded-lg border border-[var(--hp-border)] bg-[var(--hp-bg)] px-3 text-xs text-[var(--hp-text)]"
          />
        )}
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setShowImageAttach((v) => !v)}
            aria-label="Attach image to comment"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-[var(--hp-border)] bg-[var(--hp-bg)] text-[var(--hp-muted)] hover:text-[var(--hp-text)]"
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
            className="flex-1 min-h-[40px] rounded-lg border border-[var(--hp-border)] bg-[var(--hp-bg)] px-3 text-sm text-[var(--hp-text)] placeholder:text-[var(--hp-muted)]/60"
          />
          <button
            type="button"
            onClick={() => submitComment(false)}
            className="min-h-[40px] shrink-0 rounded-lg bg-[var(--hp-accent)] px-3.5 text-xs font-semibold text-[var(--hp-accent-text)]"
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
        {/* VERTICAL 9:16 PLAYER VIEWPORT */}
        <div className="relative h-full w-full overflow-hidden bg-black lg:h-[calc(100vh-2rem)] lg:max-h-[840px] lg:w-auto lg:aspect-[9/16] lg:rounded-xl lg:border lg:border-[var(--hp-border)]">
          {/* TOP EDGE OVERLAY: Small HopPic logo, feed tabs, Search */}
          <div className="pointer-events-none absolute inset-x-0 top-0 z-20 bg-gradient-to-b from-black/65 via-black/25 to-transparent px-4 pt-3 pb-6">
            <div className="pointer-events-auto flex items-center justify-between gap-2">
              <span className="text-base font-bold tracking-tight text-white whitespace-nowrap">
                HopPic
              </span>
              <div className="flex items-center gap-1 rounded-lg bg-black/45 p-1 backdrop-blur-md">
                <button
                  type="button"
                  onClick={() => onTabChange('for_you')}
                  className={`min-h-[34px] rounded-md px-3 text-xs font-semibold whitespace-nowrap transition-colors ${
                    activeTab === 'for_you' ? 'bg-white text-[#202124]' : 'text-white/80 hover:text-white'
                  }`}
                >
                  For You
                </button>
                <button
                  type="button"
                  onClick={() => onTabChange('following')}
                  className={`min-h-[34px] rounded-md px-3 text-xs font-semibold whitespace-nowrap transition-colors ${
                    activeTab === 'following' ? 'bg-white text-[#202124]' : 'text-white/80 hover:text-white'
                  }`}
                >
                  Following
                </button>
              </div>
              <button
                type="button"
                onClick={() => setSearchOpen((v) => !v)}
                aria-label="Search videos"
                className="flex h-10 w-10 items-center justify-center rounded-lg bg-black/45 text-white backdrop-blur-md hover:bg-black/65"
              >
                <Search className="h-4 w-4" />
              </button>
            </div>

            {searchOpen && (
              <div className="pointer-events-auto mt-2 flex items-center gap-2 rounded-lg border border-white/15 bg-[#202124]/95 px-3 py-1.5 backdrop-blur-md">
                <Search className="h-4 w-4 text-[#BDC1C6]" />
                <input
                  type="search"
                  aria-label="Search videos by keyword or hashtag"
                  value={searchQuery}
                  onChange={(e) => onSearchChange(e.target.value)}
                  placeholder="Search creators, titles, #hashtags..."
                  className="w-full bg-transparent py-1 text-sm text-[#E8EAED] placeholder:text-[#BDC1C6]/70 focus:outline-none"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => onSearchChange('')}
                    aria-label="Clear search"
                    className="text-xs font-medium text-white"
                  >
                    Clear
                  </button>
                )}
              </div>
            )}
          </div>

          {/* CONTINUOUS SNAP-SCROLL CONTAINER: dragging/scrolling immediately reveals next/previous video */}
          {videos.length > 0 ? (
            <div
              ref={feedScrollerRef}
              className="h-full w-full overflow-y-scroll snap-y snap-mandatory no-scrollbar"
            >
              {videos.map((video, idx) => {
                const isBuffering = Boolean(bufferingById[video.id]);
                const playbackError = errorById[video.id] || null;
                const isPaused = Boolean(pausedById[video.id]);

                return (
                  <div
                    key={video.id}
                    ref={(el) => {
                      slideRefs.current[idx] = el;
                    }}
                    data-video-index={idx}
                    className="relative h-full w-full shrink-0 snap-start snap-always overflow-hidden bg-black"
                  >
                    {/* CENTRE OF SCREEN: PURE VIDEO FOOTAGE ONLY */}
                    <video
                      ref={(el) => {
                        videoRefs.current[video.id] = el;
                      }}
                      src={video.videoUrl}
                      poster={video.posterUrl || undefined}
                      playsInline
                      loop
                      muted={isMuted}
                      preload={currentUser?.dataSaverMode ? 'metadata' : 'auto'}
                      onClick={() => togglePlayPause(video.id)}
                      onTimeUpdate={(e) => {
                        const el = e.currentTarget;
                        if (video.trimEndSec > video.trimStartSec && el.currentTime >= video.trimEndSec) {
                          el.currentTime = video.trimStartSec;
                        }
                      }}
                      onWaiting={() => setBufferingById((prev) => ({ ...prev, [video.id]: true }))}
                      onPlaying={() => {
                        setBufferingById((prev) => ({ ...prev, [video.id]: false }));
                        setErrorById((prev) => ({ ...prev, [video.id]: null }));
                      }}
                      onCanPlay={() => setBufferingById((prev) => ({ ...prev, [video.id]: false }))}
                      onError={() => {
                        setBufferingById((prev) => ({ ...prev, [video.id]: false }));
                        setErrorById((prev) => ({
                          ...prev,
                          [video.id]: 'This video could not be played in this browser.',
                        }));
                      }}
                      className="h-full w-full cursor-pointer object-cover"
                    />

                    {isBuffering && !playbackError && (
                      <div className="pointer-events-none absolute top-16 left-1/2 -translate-x-1/2 rounded-md bg-black/60 px-3 py-1 text-xs text-white backdrop-blur-sm">
                        Loading...
                      </div>
                    )}

                    {playbackError && (
                      <div className="absolute inset-0 z-10 flex flex-col items-center justify-center bg-black/80 p-6 text-center">
                        <p className="text-base font-semibold text-white">{playbackError}</p>
                        <div className="mt-4 flex gap-3">
                          <button
                            type="button"
                            onClick={() => {
                              setErrorById((prev) => ({ ...prev, [video.id]: null }));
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

                    {/* RIGHT EDGE ACTION RAIL — anchored cleanly in lower thumb zone right above transparent mobile bottom nav */}
                    <div className="absolute right-2 bottom-[62px] z-20 flex flex-col items-center gap-1 lg:bottom-4">
                      <button
                        type="button"
                        onClick={() => handleAction(video, 'like')}
                        aria-label={video.viewerHasLiked ? 'Unlike video' : 'Like video'}
                        className="flex min-h-[40px] min-w-[44px] flex-col items-center justify-center rounded-lg px-1.5 py-1 text-white drop-shadow-[0_1px_3px_rgba(0,0,0,0.9)] hover:bg-black/30"
                      >
                        <Heart
                          className={`h-6 w-6 ${video.viewerHasLiked ? 'fill-rose-500 text-rose-500' : ''}`}
                        />
                        <span className="font-mono-nums text-[11px] font-medium">{video.likesCount}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setCommentsOpenMobile(true)}
                        aria-label="Open comments"
                        className="flex min-h-[40px] min-w-[44px] flex-col items-center justify-center rounded-lg px-1.5 py-1 text-white drop-shadow-[0_1px_3px_rgba(0,0,0,0.9)] hover:bg-black/30 xl:hidden"
                      >
                        <MessageCircle className="h-6 w-6" />
                        <span className="font-mono-nums text-[11px] font-medium">{video.commentsCount}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => handleAction(video, 'repost')}
                        aria-label="Repost video with attribution"
                        className="flex min-h-[40px] min-w-[44px] flex-col items-center justify-center rounded-lg px-1.5 py-1 text-white drop-shadow-[0_1px_3px_rgba(0,0,0,0.9)] hover:bg-black/30"
                      >
                        <Repeat2 className={`h-5 w-5 ${video.viewerHasReposted ? 'text-sky-400' : ''}`} />
                        <span className="font-mono-nums text-[11px] font-medium">{video.repostsCount}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => handleAction(video, 'save')}
                        aria-label="Save video to collection"
                        className="flex min-h-[40px] min-w-[44px] flex-col items-center justify-center rounded-lg px-1.5 py-1 text-white drop-shadow-[0_1px_3px_rgba(0,0,0,0.9)] hover:bg-black/30"
                      >
                        <Bookmark
                          className={`h-5 w-5 ${video.viewerHasSaved ? 'fill-amber-400 text-amber-400' : ''}`}
                        />
                        <span className="font-mono-nums text-[11px] font-medium">{video.savesCount}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => handleShare(video)}
                        aria-label="Share video"
                        className="flex min-h-[40px] min-w-[44px] flex-col items-center justify-center rounded-lg px-1.5 py-1 text-white drop-shadow-[0_1px_3px_rgba(0,0,0,0.9)] hover:bg-black/30"
                      >
                        <Share2 className="h-5 w-5" />
                        <span className="text-[10px] font-medium">Share</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setIsMuted((m) => !m)}
                        aria-label={isMuted ? 'Unmute video audio' : 'Mute video audio'}
                        className="flex h-10 w-10 items-center justify-center rounded-lg bg-black/40 text-white backdrop-blur-sm hover:bg-black/60"
                      >
                        {isMuted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          onOpenReportModal({
                            targetType: 'video',
                            targetId: video.id,
                            targetLabel: `${video.title} (@${video.creatorUsername})`,
                            timestampSec: Math.floor(videoRefs.current[video.id]?.currentTime || 0),
                          })
                        }
                        aria-label="Report video"
                        className="flex h-10 w-10 items-center justify-center rounded-lg bg-black/40 text-white backdrop-blur-sm hover:bg-black/65 hover:text-amber-300"
                      >
                        <Flag className="h-4 w-4" />
                      </button>
                    </div>

                    {/* BOTTOM-LEFT METADATA — lowered right above transparent mobile 56px bottom nav */}
                    <div className="pointer-events-none absolute inset-x-0 bottom-0 z-20 bg-gradient-to-t from-black/85 via-black/45 to-transparent px-4 pt-12 pb-[62px] lg:pb-4 pr-16">
                      {video.textOverlay && (
                        <div className="mb-1.5 inline-block max-w-full rounded-md bg-black/60 px-2.5 py-1 text-xs font-medium text-white backdrop-blur-sm">
                          {video.textOverlay}
                        </div>
                      )}

                      <div className="pointer-events-auto flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => onOpenCreatorProfile(video.creatorId)}
                          className="text-left text-sm font-bold text-white hover:underline"
                        >
                          @{video.creatorUsername}
                        </button>
                        {currentUser?.id !== video.creatorId && (
                          <button
                            type="button"
                            onClick={() => handleFollowCreator(video)}
                            className={`rounded-md px-2.5 py-1 text-xs font-semibold transition-colors ${
                              video.viewerFollowsCreator
                                ? 'bg-white/20 text-white'
                                : 'bg-white text-[#202124]'
                            }`}
                          >
                            {video.viewerFollowsCreator ? 'Following' : 'Follow'}
                          </button>
                        )}
                        {isPaused && <span className="text-[11px] font-medium text-white/80">· Paused</span>}
                      </div>

                      <p className="mt-1 text-sm text-white/95 line-clamp-2 leading-snug">
                        {video.caption || video.title}
                      </p>

                      {video.hashtags.length > 0 && (
                        <p className="mt-0.5 text-xs text-white/75 truncate">
                          {video.hashtags.map((h) => `#${h}`).join(' · ')}
                        </p>
                      )}

                      <div className="mt-1 flex items-center gap-2 text-xs text-white/80">
                        <Music2 className="h-3.5 w-3.5 shrink-0 text-white" />
                        <span className="truncate">{video.soundTitle}</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono-nums shrink-0">
                          {video.viewsCount} {video.viewsCount === 1 ? 'view' : 'views'}
                        </span>
                      </div>

                      {shareNotice && (
                        <div className="mt-2 inline-block rounded-md bg-white px-2.5 py-1 text-xs font-semibold text-[#202124]">
                          {shareNotice}
                        </div>
                      )}
                    </div>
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
                  ? 'Try clearing your search filter or search for another keyword.'
                  : activeTab === 'following'
                  ? 'Follow creators or switch back to For You.'
                  : 'HopPic starts clean with zero demo media. Upload your first real MP4 or WebM clip in Upload.'}
              </p>
              <div className="mt-5 flex flex-wrap justify-center gap-2.5">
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
              </div>
            </div>
          )}
        </div>

        {/* DESKTOP UP/DOWN VIDEO STEPPER CONTROLS */}
        {videos.length > 1 && (
          <div className="hidden lg:flex flex-col gap-2">
            <button
              type="button"
              onClick={() => scrollToIndex(clampedIndex - 1)}
              disabled={clampedIndex === 0}
              aria-label="Previous video"
              className="flex h-11 w-11 items-center justify-center rounded-lg border border-[var(--hp-border)] bg-[var(--hp-surface)] text-[var(--hp-text)] hover:bg-[var(--hp-surface-2)] disabled:opacity-35"
            >
              <ChevronUp className="h-5 w-5" />
            </button>
            <div className="text-center font-mono-nums text-xs text-[var(--hp-muted)]">
              {clampedIndex + 1}/{videos.length}
            </div>
            <button
              type="button"
              onClick={() => scrollToIndex(clampedIndex + 1)}
              disabled={clampedIndex >= videos.length - 1}
              aria-label="Next video"
              className="flex h-11 w-11 items-center justify-center rounded-lg border border-[var(--hp-border)] bg-[var(--hp-surface)] text-[var(--hp-text)] hover:bg-[var(--hp-surface-2)] disabled:opacity-35"
            >
              <ChevronDown className="h-5 w-5" />
            </button>
          </div>
        )}

        {/* DESKTOP RIGHT DOCK: COMMENTS */}
        {currentVideo && (
          <aside className="hidden xl:flex h-[calc(100vh-2rem)] max-h-[840px] w-[360px] flex-col overflow-hidden rounded-xl border border-[var(--hp-border)] bg-[var(--hp-surface)]">
            <div className="border-b border-[var(--hp-border)] px-4 py-2.5 text-xs text-[var(--hp-muted)]">
              <div className="font-semibold text-[var(--hp-text)] truncate">{currentVideo.title}</div>
              <div className="mt-0.5 truncate">{currentVideo.sourceAttribution}</div>
            </div>
            <div className="flex-1 overflow-hidden">{ConversationPanel}</div>
          </aside>
        )}
      </div>

      {/* MOBILE COMMENTS BOTTOM SHEET */}
      {commentsOpenMobile && (
        <div
          className="fixed inset-0 z-50 flex items-end bg-black/65 backdrop-blur-sm xl:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Comments"
        >
          <div className="h-[78dvh] w-full overflow-hidden rounded-t-2xl border-t border-[var(--hp-border)] bg-[var(--hp-surface)]">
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
