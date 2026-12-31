/**
 * @file src/components/PulseView.tsx
 * @description Redesigned Twitter/X-grade microblog timeline ("Pulse") with circular SVG
 * character gauge, hashtag starter pills, threaded reply connector lines, animated engagement
 * controls, media lightbox preview, live search, and theme-native CSS variable surfaces.
 */

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowUpRight,
  BadgeCheck,
  Bookmark,
  Check,
  Hash,
  Heart,
  Image as ImageIcon,
  Loader2,
  MessageCircle,
  Repeat2,
  Search,
  Send,
  Share2,
  Trash2,
  TrendingUp,
  X,
} from 'lucide-react';
import { apiRequest } from '../lib/api';
import { AvatarWithDecor } from './AvatarWithDecor';
import { GifPickerModal } from './GifPickerModal';
import { triggerHaptic, useHorizontalSwipe, usePullToRefresh } from '../hooks/useSwipeGesture';
import { shouldTriggerDoubleTap } from '../shared/gestures';
import type { GifItem, PrivateAccountDetails, PulsePostRecord } from '../shared/types';

interface PulseViewProps {
  currentUser: PrivateAccountDetails | null;
  onOpenAuth: () => void;
  onNotify: (msg: string, tone?: 'info' | 'success' | 'error') => void;
  onOpenCreatorProfile?: (userId: string) => void;
}

type PulseTab = 'for_you' | 'following' | 'trending' | 'bookmarks';

const MAX_CHARS = 280;
const PULSE_TABS: PulseTab[] = ['for_you', 'following', 'trending', 'bookmarks'];
const STARTER_TAGS = ['edits', 'gaming', 'anime', 'music', 'live', 'communities'];
const STARTER_PROMPTS = [
  { label: 'Share your latest edit', text: 'Just dropped a new edit on HopPic — who wants a breakdown? #edits' },
  { label: 'Shout out a community', text: 'Hanging out with the crew tonight — drop your favorite server! #communities' },
  { label: 'Talk games or anime', text: 'Unpopular opinion: this season peaked way harder than people expected. #anime' },
];

function formatRelative(iso: string): string {
  const diff = Math.max(1, Math.floor((Date.now() - Date.parse(iso)) / 1000));
  if (diff < 60) return `${diff}s`;
  if (diff < 3600) return `${Math.floor(diff / 60)}m`;
  if (diff < 86_400) return `${Math.floor(diff / 3600)}h`;
  return `${Math.floor(diff / 86_400)}d`;
}

export function PulseView({
  currentUser,
  onOpenAuth,
  onNotify,
  onOpenCreatorProfile,
}: PulseViewProps) {
  const [tab, setTab] = useState<PulseTab>('for_you');
  const [posts, setPosts] = useState<PulsePostRecord[]>([]);
  const [trendingTags, setTrendingTags] = useState<Array<{ tag: string; count: number }>>([]);
  const [activeTag, setActiveTag] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [loading, setLoading] = useState(true);

  const [draft, setDraft] = useState('');
  const [mediaUrl, setMediaUrl] = useState('');
  const [mediaKind, setMediaKind] = useState<'image' | 'gif' | null>(null);
  const [gifOpen, setGifOpen] = useState(false);
  const [posting, setPosting] = useState(false);
  const composerRef = useRef<HTMLTextAreaElement | null>(null);

  const [replyOpenId, setReplyOpenId] = useState<string | null>(null);
  const [replyDraft, setReplyDraft] = useState('');
  const [replyBusy, setReplyBusy] = useState(false);
  const [copiedPostId, setCopiedPostId] = useState<string | null>(null);
  const [lightboxUrl, setLightboxUrl] = useState<string | null>(null);
  const [poppingKey, setPoppingKey] = useState<string | null>(null);
  const [burstHeartPostId, setBurstHeartPostId] = useState<string | null>(null);
  const lastPostTapRef = useRef<{ id: string; time: number }>({ id: '', time: 0 });
  const pulseScrollRef = useRef<HTMLDivElement | null>(null);

  const loadPosts = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({ tab });
      if (activeTag) params.set('tag', activeTag);
      if (searchQuery.trim()) params.set('q', searchQuery.trim());
      const res = await apiRequest<{
        posts: PulsePostRecord[];
        trendingTags: Array<{ tag: string; count: number }>;
      }>(`/api/pulse?${params.toString()}`);
      setPosts(res.posts || []);
      setTrendingTags(res.trendingTags || []);
    } catch {
      onNotify('Could not load Pulse feed.', 'error');
    } finally {
      setLoading(false);
    }
  }, [tab, activeTag, searchQuery, onNotify]);

  useEffect(() => {
    void loadPosts();
  }, [loadPosts]);

  async function publishPost() {
    if (!currentUser) {
      onOpenAuth();
      return;
    }
    if (!draft.trim() && !mediaUrl) return;
    setPosting(true);
    try {
      const res = await apiRequest<{ post: PulsePostRecord }>('/api/pulse', {
        method: 'POST',
        body: JSON.stringify({
          body: draft.trim(),
          mediaUrl: mediaUrl || undefined,
          mediaKind,
        }),
      });
      setPosts((prev) => [res.post, ...prev]);
      setDraft('');
      setMediaUrl('');
      setMediaKind(null);
      onNotify('Pulse posted!', 'success');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not post Pulse.', 'error');
    } finally {
      setPosting(false);
    }
  }

  async function handlePublish(e: React.FormEvent) {
    e.preventDefault();
    await publishPost();
  }

  async function toggleAction(postId: string, action: 'like' | 'repost' | 'bookmark') {
    if (!currentUser) {
      onOpenAuth();
      return;
    }
    const key = `${postId}:${action}`;
    setPoppingKey(key);
    window.setTimeout(() => setPoppingKey((prev) => (prev === key ? null : prev)), 320);
    try {
      const res = await apiRequest<{ post: PulsePostRecord }>(`/api/pulse/${postId}/${action}`, {
        method: 'POST',
      });
      setPosts((prev) => prev.map((p) => (p.id === postId ? { ...p, ...res.post } : p)));
    } catch {
      onNotify('Action failed. Please try again.', 'error');
    }
  }

  async function handleReply(postId: string) {
    if (!currentUser) {
      onOpenAuth();
      return;
    }
    if (!replyDraft.trim()) return;
    setReplyBusy(true);
    try {
      const res = await apiRequest<{ post: PulsePostRecord }>(`/api/pulse/${postId}/reply`, {
        method: 'POST',
        body: JSON.stringify({ body: replyDraft.trim() }),
      });
      setPosts((prev) => prev.map((p) => (p.id === postId ? { ...p, ...res.post } : p)));
      setReplyDraft('');
      onNotify('Reply sent!', 'success');
    } catch {
      onNotify('Could not send reply.', 'error');
    } finally {
      setReplyBusy(false);
    }
  }

  async function handleDelete(postId: string) {
    try {
      await apiRequest(`/api/pulse/${postId}`, { method: 'DELETE' });
      setPosts((prev) => prev.filter((p) => p.id !== postId));
      onNotify('Pulse deleted.', 'info');
    } catch {
      onNotify('Could not delete post.', 'error');
    }
  }

  function handleShare(post: PulsePostRecord) {
    const shareUrl = `${window.location.origin}/?tab=pulse&post=${encodeURIComponent(post.id)}`;
    navigator.clipboard?.writeText(shareUrl).catch(() => {});
    setCopiedPostId(post.id);
    window.setTimeout(() => setCopiedPostId((id) => (id === post.id ? null : id)), 1800);
    onNotify('Pulse link copied.', 'info');
  }

  function handleImageFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 2_000_000) {
      onNotify('Image must be under 2 MB.', 'error');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setMediaUrl(reader.result);
        setMediaKind('image');
      }
    };
    reader.readAsDataURL(file);
  }

  function insertHashtag(tag: string) {
    const token = `#${tag}`;
    if (draft.toLowerCase().includes(token)) return;
    const sep = draft.length > 0 && !/\s$/.test(draft) ? ' ' : '';
    setDraft((prev) => `${prev}${sep}${token}`.slice(0, MAX_CHARS));
    composerRef.current?.focus();
  }

  const remaining = MAX_CHARS - draft.length;
  const charPct = Math.min(1, draft.length / MAX_CHARS);
  const ringRadius = 10;
  const ringCirc = 2 * Math.PI * ringRadius;
  const ringOffset = ringCirc * (1 - charPct);
  const ringColor =
    remaining <= 0 ? '#F43F5E' : remaining <= 24 ? '#F59E0B' : 'var(--hp-accent)';

  const totalReplies = useMemo(
    () => posts.reduce((acc, p) => acc + (p.replies?.length || 0), 0),
    [posts],
  );

  const tabSwipe = useHorizontalSwipe({
    minDistance: 68,
    minFlickDistance: 40,
    minVelocity: 0.45,
    onSwipeLeft: () => {
      const idx = PULSE_TABS.indexOf(tab);
      if (idx < PULSE_TABS.length - 1) {
        setTab(PULSE_TABS[idx + 1]);
        setActiveTag('');
      }
    },
    onSwipeRight: () => {
      const idx = PULSE_TABS.indexOf(tab);
      if (idx > 0) {
        setTab(PULSE_TABS[idx - 1]);
        setActiveTag('');
      }
    },
  });

  const pullRefresh = usePullToRefresh({
    scrollRef: pulseScrollRef,
    onRefresh: async () => {
      await loadPosts();
    },
  });

  function handlePostDoubleTap(e: React.MouseEvent, post: PulsePostRecord) {
    if (
      e.target instanceof Element &&
      e.target.closest('button, a, input, textarea, select, label')
    ) {
      return;
    }
    const now = Date.now();
    const isSame = lastPostTapRef.current.id === post.id;
    if (isSame && shouldTriggerDoubleTap(lastPostTapRef.current.time, now, 300)) {
      lastPostTapRef.current = { id: '', time: 0 };
      triggerHaptic(14);
      setBurstHeartPostId(post.id);
      window.setTimeout(() => {
        setBurstHeartPostId((curr) => (curr === post.id ? null : curr));
      }, 720);
      const alreadyLiked = Boolean(currentUser && post.likeUserIds.includes(currentUser.id));
      if (!alreadyLiked) {
        void toggleAction(post.id, 'like');
      }
    } else {
      lastPostTapRef.current = { id: post.id, time: now };
    }
  }

  return (
    <div
      ref={pulseScrollRef}
      className="hp-scroll-contain flex min-h-full w-full max-w-full overflow-x-hidden bg-[var(--hp-bg)] pb-6"
      onTouchStart={(e) => {
        tabSwipe.handlers.onTouchStart(e);
        pullRefresh.handlers.onTouchStart(e);
      }}
      onTouchMove={(e) => {
        tabSwipe.handlers.onTouchMove(e);
        pullRefresh.handlers.onTouchMove(e);
      }}
      onTouchEnd={(e) => {
        tabSwipe.handlers.onTouchEnd(e);
        void pullRefresh.handlers.onTouchEnd();
      }}
      onTouchCancel={() => {
        tabSwipe.handlers.onTouchCancel();
        pullRefresh.handlers.onTouchCancel();
      }}
    >
      {/* Main Full-Screen X/Twitter-style Timeline Column */}
      <div className="relative min-w-0 flex-1 border-r border-[var(--hp-border)] bg-[var(--hp-bg)]">
        {/* Pull-to-refresh indicator */}
        {(pullRefresh.pullOffset > 6 || pullRefresh.refreshing) && (
          <div
            aria-live="polite"
            className="pointer-events-none flex items-center justify-center overflow-hidden text-xs font-semibold text-[var(--hp-muted)] transition-transform"
            style={{
              height: pullRefresh.refreshing ? 40 : Math.min(48, pullRefresh.pullOffset * 0.65),
            }}
          >
            <span className="inline-flex items-center gap-1.5">
              <Loader2
                className={`h-4 w-4 text-[var(--hp-accent)] ${pullRefresh.refreshing ? 'animate-spin' : ''}`}
                style={{
                  transform: pullRefresh.refreshing ? undefined : `rotate(${pullRefresh.pullProgress * 270}deg)`,
                }}
              />
              {pullRefresh.refreshing ? 'Refreshing...' : pullRefresh.pullReady ? 'Release to refresh' : 'Pull to refresh'}
            </span>
          </div>
        )}
        {/* Sticky Glass Header + Tab Bar */}
        <header
          className="sticky top-0 z-20 border-b border-[var(--hp-border)] backdrop-blur-xl"
          style={{ backgroundColor: 'var(--hp-panel-bg)' }}
        >
          <div className="flex flex-wrap items-center justify-between gap-2 px-3 pt-3 pb-2.5 sm:px-5">
            <div className="min-w-0">
              <h1 className="text-[19px] font-extrabold tracking-tight text-[var(--hp-text)]">
                Pulse
              </h1>
              <p className="text-[11px] text-[var(--hp-muted)]">
                {posts.length} posts · {totalReplies} replies in view
              </p>
            </div>
            <div className="relative min-w-0 flex-1 max-w-[190px] sm:max-w-[260px] lg:hidden">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--hp-muted)]" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search..."
                className="w-full min-w-0 rounded-full bg-[var(--hp-surface)] py-1.5 pl-8 pr-3 text-xs text-[var(--hp-text)] placeholder:text-[var(--hp-muted)]/70 outline-none focus:ring-1 focus:ring-[var(--hp-accent)]"
              />
            </div>
          </div>

          <nav aria-label="Pulse timeline views" className="grid grid-cols-4 text-[13px] font-semibold">
            {(
              [
                { id: 'for_you', label: 'For You' },
                { id: 'following', label: 'Following' },
                { id: 'trending', label: 'Trending' },
                { id: 'bookmarks', label: 'Saved' },
              ] as Array<{ id: PulseTab; label: string }>
            ).map((t) => {
              const active = tab === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => {
                    setTab(t.id);
                    setActiveTag('');
                  }}
                  className={`hp-tap relative py-3 transition-colors ${
                    active
                      ? 'font-bold text-[var(--hp-text)]'
                      : 'text-[var(--hp-muted)] hover:bg-[var(--hp-surface)]/50 hover:text-[var(--hp-text)]'
                  }`}
                >
                  {t.label}
                  {active && (
                    <span
                      className="absolute bottom-0 left-1/2 h-[3px] w-14 -translate-x-1/2 rounded-full"
                      style={{ backgroundColor: 'var(--hp-accent)' }}
                    />
                  )}
                </button>
              );
            })}
          </nav>
        </header>

        {/* Active Hashtag Filter Bar */}
        {activeTag && (
          <div className="flex items-center justify-between border-b border-[var(--hp-border)] bg-[var(--hp-brand-soft)] px-4 py-2.5 text-xs">
            <span className="font-medium text-[var(--hp-text)]">
              Showing posts tagged{' '}
              <strong style={{ color: 'var(--hp-accent)' }}>#{activeTag}</strong>
            </span>
            <button
              type="button"
              onClick={() => setActiveTag('')}
              className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 font-semibold text-[var(--hp-text)] transition hover:bg-black/15"
            >
              <X className="h-3.5 w-3.5" /> Clear filter
            </button>
          </div>
        )}

        {/* Premium X/Twitter-style Composer */}
        <form
          onSubmit={handlePublish}
          className="border-b border-[var(--hp-border)] px-4 py-4 transition-colors"
        >
          <div className="flex gap-3">
            <div className="pt-0.5">
              <AvatarWithDecor
                avatarUrl={currentUser?.avatarUrl || ''}
                displayName={currentUser?.displayName || 'Guest'}
                decorId={currentUser?.equippedAvatarDecorId}
                size="md"
              />
            </div>

            <div className="min-w-0 flex-1">
              <textarea
                ref={composerRef}
                value={draft}
                onChange={(e) => setDraft(e.target.value.slice(0, MAX_CHARS))}
                onKeyDown={(e) => {
                  if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
                    e.preventDefault();
                    void publishPost();
                  }
                }}
                placeholder={
                  currentUser
                    ? "What's happening? Share a take, update, or #hashtag…"
                    : 'Sign in to post your thoughts on Pulse…'
                }
                rows={draft.length > 90 ? 4 : 2}
                className="w-full resize-none bg-transparent text-[17px] leading-relaxed text-[var(--hp-text)] placeholder:text-[var(--hp-muted)]/75 outline-none"
              />

              {/* Attached Image / GIF preview */}
              {mediaUrl && (
                <div className="relative mt-2 mb-3 overflow-hidden rounded-2xl border border-[var(--hp-border)] bg-[var(--hp-surface)]">
                  <img
                    src={mediaUrl}
                    alt="Pulse attachment"
                    className="max-h-80 w-full object-cover"
                  />
                  <button
                    type="button"
                    aria-label="Remove attachment"
                    onClick={() => {
                      setMediaUrl('');
                      setMediaKind(null);
                    }}
                    className="absolute right-2.5 top-2.5 rounded-full bg-black/75 p-1.5 text-white backdrop-blur-sm transition hover:bg-black"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              )}

              {/* Quick hashtag inserts */}
              <div className="mt-2 flex flex-wrap gap-1.5">
                {STARTER_TAGS.slice(0, 4).map((tag) => (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => insertHashtag(tag)}
                    className="rounded-full bg-[var(--hp-surface)] px-2.5 py-0.5 text-[11px] font-medium text-[var(--hp-muted)] transition hover:bg-[var(--hp-surface-2)] hover:text-[var(--hp-text)]"
                  >
                    #{tag}
                  </button>
                ))}
              </div>

              {/* Composer Toolbar */}
              <div className="mt-3 flex items-center justify-between border-t border-[var(--hp-border)]/70 pt-3">
                <div className="flex items-center gap-1">
                  <label className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-full px-3 text-xs font-semibold transition hover:bg-[var(--hp-brand-soft)]" style={{ color: 'var(--hp-accent)' }}>
                    <ImageIcon className="h-[18px] w-[18px]" />
                    <span className="hidden sm:inline">Photo</span>
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={handleImageFile}
                    />
                  </label>
                  <button
                    type="button"
                    onClick={() => setGifOpen(true)}
                    className="inline-flex h-9 items-center rounded-full px-3 text-xs font-extrabold tracking-wide transition hover:bg-[var(--hp-brand-soft)]"
                    style={{ color: 'var(--hp-accent)' }}
                  >
                    <span className="rounded-[4px] border border-current px-1.5 py-0.5 text-[10px] font-black leading-none tracking-wider">
                      GIF
                    </span>
                  </button>
                  <GifPickerModal
                    isOpen={gifOpen}
                    onClose={() => setGifOpen(false)}
                    onSelectGif={(gif: GifItem) => {
                      setMediaUrl(gif.gifUrl);
                      setMediaKind('gif');
                      setGifOpen(false);
                    }}
                  />
                </div>

                <div className="flex items-center gap-3">
                  {/* Circular SVG character meter */}
                  {draft.length > 0 && (
                    <div className="flex items-center gap-1.5">
                      <svg
                        width="26"
                        height="26"
                        viewBox="0 0 26 26"
                        className="-rotate-90"
                        aria-hidden="true"
                      >
                        <circle
                          cx="13"
                          cy="13"
                          r={ringRadius}
                          fill="none"
                          stroke="var(--hp-border)"
                          strokeWidth="2.5"
                        />
                        <circle
                          cx="13"
                          cy="13"
                          r={ringRadius}
                          fill="none"
                          stroke={ringColor}
                          strokeWidth="2.5"
                          strokeLinecap="round"
                          strokeDasharray={ringCirc}
                          strokeDashoffset={ringOffset}
                          className="transition-all duration-150"
                        />
                      </svg>
                      {remaining <= 24 && (
                        <span
                          className={`text-[11px] font-bold tabular-nums ${
                            remaining <= 0 ? 'text-rose-500' : 'text-amber-500'
                          }`}
                        >
                          {remaining}
                        </span>
                      )}
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={posting || (!draft.trim() && !mediaUrl)}
                    className="inline-flex h-9 items-center gap-1.5 rounded-full px-5 text-[13px] font-bold shadow-sm transition hover:brightness-110 active:scale-95 disabled:opacity-40"
                    style={{
                      backgroundColor: 'var(--hp-accent)',
                      color: 'var(--hp-accent-text)',
                    }}
                  >
                    <Send className="h-3.5 w-3.5" />
                    <span>{posting ? 'Posting…' : 'Post'}</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        </form>

        {/* Timeline Posts */}
        {loading ? (
          <div className="divide-y divide-[var(--hp-border)]">
            {[1, 2, 3].map((n) => (
              <div key={n} className="flex gap-3 p-4 animate-pulse">
                <div className="h-11 w-11 shrink-0 rounded-full bg-[var(--hp-surface-2)]" />
                <div className="flex-1 space-y-2.5 pt-1">
                  <div className="h-3.5 w-40 rounded bg-[var(--hp-surface-2)]" />
                  <div className="h-3.5 w-full rounded bg-[var(--hp-surface)]" />
                  <div className="h-3.5 w-3/4 rounded bg-[var(--hp-surface)]" />
                </div>
              </div>
            ))}
          </div>
        ) : posts.length === 0 ? (
          <div className="border-b border-[var(--hp-border)] px-6 py-14">
            <div className="mx-auto max-w-md">
              <h2 className="text-lg font-extrabold text-[var(--hp-text)]">
                {tab === 'bookmarks'
                  ? 'Nothing saved yet'
                  : activeTag
                  ? `No posts for #${activeTag} yet`
                  : 'Start the conversation'}
              </h2>
              <p className="mt-1 text-sm text-[var(--hp-muted)]">
                {tab === 'bookmarks'
                  ? 'Bookmark standout posts from the timeline to revisit them here.'
                  : 'Drop a quick thought, reaction, image, or GIF — pick a starter prompt below to get going.'}
              </p>
              {tab !== 'bookmarks' && (
                <div className="mt-5 grid grid-cols-1 gap-2.5 min-w-0 w-full">
                  {STARTER_PROMPTS.map((p) => (
                    <button
                      key={p.label}
                      type="button"
                      onClick={() => {
                        if (!currentUser) {
                          onOpenAuth();
                          return;
                        }
                        setDraft(p.text);
                        composerRef.current?.focus();
                      }}
                      className="group flex w-full min-w-0 max-w-full items-center justify-between gap-3 overflow-hidden rounded-2xl border border-[var(--hp-border)] bg-[var(--hp-surface)] px-4 py-3 text-left transition hover:border-[var(--hp-border-strong)] hover:bg-[var(--hp-surface-2)]"
                    >
                      <div className="min-w-0 flex-1 overflow-hidden">
                        <div className="truncate text-xs font-bold text-[var(--hp-text)]">{p.label}</div>
                        <div className="mt-0.5 truncate text-xs text-[var(--hp-muted)]">{p.text}</div>
                      </div>
                      <ArrowUpRight className="h-4 w-4 shrink-0 text-[var(--hp-muted)] transition group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-[var(--hp-text)]" />
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        ) : (
          <div className="divide-y divide-[var(--hp-border)]">
            {posts.map((post) => {
              const liked = Boolean(currentUser && post.likeUserIds.includes(currentUser.id));
              const reposted = Boolean(currentUser && post.repostUserIds.includes(currentUser.id));
              const bookmarked = Boolean(currentUser && post.bookmarkUserIds.includes(currentUser.id));
              const canDelete = Boolean(
                currentUser && (currentUser.id === post.authorId || currentUser.role !== 'standard'),
              );
              const isVerifiedAuthor = Boolean(post.authorRole && post.authorRole !== 'standard');
              const isReplyOpen = replyOpenId === post.id;

              return (
                <article
                  key={post.id}
                  onClick={(e) => handlePostDoubleTap(e, post)}
                  className="hp-step-in relative px-4 py-4 transition-colors hover:bg-[var(--hp-surface)]/45"
                >
                  {burstHeartPostId === post.id && (
                    <span
                      aria-hidden="true"
                      className="hp-heart-burst pointer-events-none absolute left-1/2 top-1/2 z-10 text-rose-500 drop-shadow-lg"
                    >
                      <Heart className="h-14 w-14 fill-current" />
                    </span>
                  )}
                  <div className="flex gap-3">
                    {/* Avatar + subtle thread line when replies are open */}
                    <div className="flex flex-col items-center">
                      <button
                        type="button"
                        onClick={() => onOpenCreatorProfile?.(post.authorId)}
                        className="shrink-0 rounded-full focus-visible:outline"
                      >
                        <AvatarWithDecor
                          avatarUrl={post.authorAvatarUrl}
                          displayName={post.authorDisplayName}
                          decorId={post.authorDecorId}
                          size="md"
                        />
                      </button>
                      {isReplyOpen && post.replies.length > 0 && (
                        <div className="mt-2 w-[2px] flex-1 rounded-full bg-[var(--hp-border)]" />
                      )}
                    </div>

                    <div className="min-w-0 flex-1">
                      {/* Clean Author Header (no boxed pill clutter) */}
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[14px]">
                          <button
                            type="button"
                            onClick={() => onOpenCreatorProfile?.(post.authorId)}
                            className="font-bold text-[var(--hp-text)] hover:underline"
                          >
                            {post.authorDisplayName}
                          </button>
                          {isVerifiedAuthor && (
                            <BadgeCheck
                              className="h-4 w-4 shrink-0"
                              style={{ color: 'var(--hp-accent)' }}
                            />
                          )}
                          <span className="text-[13px] text-[var(--hp-muted)]">
                            @{post.authorUsername}
                          </span>
                          <span className="text-[13px] text-[var(--hp-muted)]" aria-hidden="true">
                            ·
                          </span>
                          <time className="text-[13px] text-[var(--hp-muted)]">
                            {formatRelative(post.createdAt)}
                          </time>
                        </div>

                        {canDelete && (
                          <button
                            type="button"
                            aria-label="Delete Pulse"
                            onClick={() => void handleDelete(post.id)}
                            className="rounded-full p-1.5 text-[var(--hp-muted)] transition hover:bg-rose-500/15 hover:text-rose-400"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        )}
                      </div>

                      {/* Body text with clickable hashtags */}
                      {post.body && (
                        <p className="mt-1 whitespace-pre-wrap break-words [overflow-wrap:anywhere] text-[15px] leading-[1.52] text-[var(--hp-text)]">
                          {post.body.split(/(#[a-zA-Z0-9_]+)/g).map((part, idx) =>
                            part.startsWith('#') ? (
                              <button
                                key={idx}
                                type="button"
                                onClick={() => setActiveTag(part.slice(1).toLowerCase())}
                                className="font-semibold hover:underline"
                                style={{ color: 'var(--hp-accent)' }}
                              >
                                {part}
                              </button>
                            ) : (
                              <React.Fragment key={idx}>{part}</React.Fragment>
                            ),
                          )}
                        </p>
                      )}

                      {/* Media frame (click to zoom) */}
                      {post.mediaUrl && (
                        <button
                          type="button"
                          onClick={() => setLightboxUrl(post.mediaUrl || null)}
                          className="mt-3 block w-full overflow-hidden rounded-2xl border border-[var(--hp-border)] bg-[var(--hp-surface)] text-left"
                        >
                          <img
                            src={post.mediaUrl}
                            alt="Pulse media"
                            className="max-h-[420px] w-full object-cover transition duration-200 hover:scale-[1.01]"
                          />
                        </button>
                      )}

                      {/* Crisp X-style Engagement Bar */}
                      <div className="mt-2.5 flex w-full max-w-[460px] flex-wrap items-center justify-between gap-1 text-[13px] text-[var(--hp-muted)]">
                        <button
                          type="button"
                          onClick={() => setReplyOpenId(isReplyOpen ? null : post.id)}
                          className={`group flex items-center gap-1.5 rounded-full px-2 py-1.5 -ml-2 transition hover:bg-sky-500/12 hover:text-sky-400 ${
                            isReplyOpen ? 'text-sky-400 font-semibold' : ''
                          }`}
                        >
                          <MessageCircle className="h-[18px] w-[18px]" />
                          <span className="tabular-nums">{post.replies.length}</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => void toggleAction(post.id, 'repost')}
                          className={`flex items-center gap-1.5 rounded-full px-2 py-1.5 transition hover:bg-emerald-500/12 hover:text-emerald-400 ${
                            reposted ? 'font-bold text-emerald-400' : ''
                          }`}
                        >
                          <Repeat2
                            className={`h-[18px] w-[18px] ${
                              poppingKey === `${post.id}:repost` ? 'hp-pop-tap' : ''
                            }`}
                          />
                          <span className="tabular-nums">{post.repostUserIds.length}</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => void toggleAction(post.id, 'like')}
                          className={`flex items-center gap-1.5 rounded-full px-2 py-1.5 transition hover:bg-rose-500/12 hover:text-rose-400 ${
                            liked ? 'font-bold text-rose-500' : ''
                          }`}
                        >
                          <Heart
                            className={`h-[18px] w-[18px] ${liked ? 'fill-current' : ''} ${
                              poppingKey === `${post.id}:like` ? 'hp-pop-tap' : ''
                            }`}
                          />
                          <span className="tabular-nums">{post.likeUserIds.length}</span>
                        </button>

                        <button
                          type="button"
                          aria-label={bookmarked ? 'Remove bookmark' : 'Bookmark Pulse'}
                          onClick={() => void toggleAction(post.id, 'bookmark')}
                          className={`rounded-full p-1.5 transition hover:bg-[var(--hp-brand-soft)] ${
                            poppingKey === `${post.id}:bookmark` ? 'hp-pop-tap' : ''
                          }`}
                          style={bookmarked ? { color: 'var(--hp-accent)' } : undefined}
                        >
                          <Bookmark className={`h-[18px] w-[18px] ${bookmarked ? 'fill-current' : ''}`} />
                        </button>

                        <button
                          type="button"
                          aria-label="Share Pulse link"
                          onClick={() => handleShare(post)}
                          className="rounded-full p-1.5 transition hover:bg-[var(--hp-brand-soft)] hover:text-[var(--hp-text)]"
                        >
                          {copiedPostId === post.id ? (
                            <Check className="h-[18px] w-[18px] text-emerald-400" />
                          ) : (
                            <Share2 className="h-[18px] w-[18px]" />
                          )}
                        </button>
                      </div>

                      {/* Threaded Replies Drawer */}
                      {isReplyOpen && (
                        <div className="mt-3 space-y-3 border-t border-[var(--hp-border)]/70 pt-3">
                          {post.replies.map((r) => (
                            <div key={r.id} className="flex gap-2.5 text-[13px]">
                              <AvatarWithDecor
                                avatarUrl={r.authorAvatarUrl}
                                displayName={r.authorDisplayName}
                                size="xs"
                              />
                              <div className="min-w-0 flex-1 rounded-2xl border border-[var(--hp-border)]/70 bg-[var(--hp-surface)] px-3.5 py-2.5">
                                <div className="flex flex-wrap items-center gap-x-1.5 text-xs">
                                  <span className="font-bold text-[var(--hp-text)]">
                                    {r.authorDisplayName}
                                  </span>
                                  <span className="text-[var(--hp-muted)]">@{r.authorUsername}</span>
                                  <span className="text-[var(--hp-muted)]">·</span>
                                  <span className="text-[var(--hp-muted)]">
                                    {formatRelative(r.createdAt)}
                                  </span>
                                </div>
                                <p className="mt-1 whitespace-pre-wrap break-words [overflow-wrap:anywhere] text-[var(--hp-text)]">
                                  {r.body}
                                </p>
                              </div>
                            </div>
                          ))}

                          <div className="flex items-center gap-2 pt-1">
                            <input
                              type="text"
                              value={replyDraft}
                              onChange={(e) => setReplyDraft(e.target.value.slice(0, MAX_CHARS))}
                              placeholder={
                                currentUser ? 'Post your reply…' : 'Sign in to reply…'
                              }
                              onKeyDown={(e) => {
                                if (e.key === 'Enter' && !e.shiftKey) {
                                  e.preventDefault();
                                  void handleReply(post.id);
                                }
                              }}
                              className="h-10 flex-1 rounded-full border border-[var(--hp-border)] bg-[var(--hp-surface)] px-4 text-xs text-[var(--hp-text)] placeholder:text-[var(--hp-muted)]/75 outline-none focus:border-[var(--hp-accent)]"
                            />
                            <button
                              type="button"
                              disabled={replyBusy || !replyDraft.trim()}
                              onClick={() => void handleReply(post.id)}
                              className="h-10 rounded-full px-4 text-xs font-bold transition hover:brightness-110 disabled:opacity-40"
                              style={{
                                backgroundColor: 'var(--hp-accent)',
                                color: 'var(--hp-accent-text)',
                              }}
                            >
                              Reply
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>

      {/* Right Discovery Sidebar (Desktop) */}
      <aside className="hidden w-[320px] shrink-0 p-4 lg:block xl:w-[360px]">
        <div className="sticky top-4 space-y-4">
          {/* Search Input */}
          <div className="relative">
            <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--hp-muted)]" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search Pulse posts & #tags"
              className="h-11 w-full rounded-full border border-[var(--hp-border)] bg-[var(--hp-surface)] pl-11 pr-9 text-sm text-[var(--hp-text)] placeholder:text-[var(--hp-muted)]/75 outline-none transition focus:border-[var(--hp-accent)]"
            />
            {searchQuery && (
              <button
                type="button"
                aria-label="Clear search"
                onClick={() => setSearchQuery('')}
                className="absolute right-3 top-1/2 -translate-y-1/2 rounded-full p-1 text-[var(--hp-muted)] hover:text-[var(--hp-text)]"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          {/* Trending Topics Card */}
          <section className="overflow-hidden rounded-2xl border border-[var(--hp-border)] bg-[var(--hp-surface)]">
            <div className="flex items-center gap-2 border-b border-[var(--hp-border)]/70 px-4 py-3.5">
              <TrendingUp className="h-4 w-4" style={{ color: 'var(--hp-accent)' }} />
              <h2 className="text-[15px] font-extrabold text-[var(--hp-text)]">
                What&apos;s Trending
              </h2>
            </div>

            {trendingTags.length > 0 ? (
              <div className="divide-y divide-[var(--hp-border)]/50">
                {trendingTags.map((item, idx) => (
                  <button
                    key={item.tag}
                    type="button"
                    onClick={() => setActiveTag(item.tag)}
                    className="flex w-full items-center justify-between px-4 py-3 text-left transition hover:bg-[var(--hp-surface-2)]/70"
                  >
                    <div>
                      <div className="text-[11px] text-[var(--hp-muted)]">
                        {idx + 1} · Trending
                      </div>
                      <div className="mt-0.5 text-sm font-bold text-[var(--hp-text)]">
                        #{item.tag}
                      </div>
                    </div>
                    <span className="text-xs tabular-nums text-[var(--hp-muted)]">
                      {item.count} {item.count === 1 ? 'post' : 'posts'}
                    </span>
                  </button>
                ))}
              </div>
            ) : (
              <div className="px-4 py-4 text-xs text-[var(--hp-muted)]">
                Start a trend by adding a #hashtag to your next Pulse post.
              </div>
            )}
          </section>

          {/* Explore Topics */}
          <section className="rounded-2xl border border-[var(--hp-border)] bg-[var(--hp-surface)] p-4">
            <div className="flex items-center gap-2 text-sm font-extrabold text-[var(--hp-text)]">
              <Hash className="h-4 w-4" style={{ color: 'var(--hp-accent)' }} />
              <span>Explore Topics</span>
            </div>
            <div className="mt-3 flex flex-wrap gap-2">
              {STARTER_TAGS.map((tag) => {
                const selected = activeTag === tag;
                return (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => setActiveTag(selected ? '' : tag)}
                    className={`rounded-xl border px-3 py-1.5 text-xs font-semibold transition ${
                      selected
                        ? 'border-[var(--hp-accent)] bg-[var(--hp-brand-soft)] text-[var(--hp-text)]'
                        : 'border-[var(--hp-border)] bg-[var(--hp-bg)] text-[var(--hp-muted)] hover:border-[var(--hp-border-strong)] hover:text-[var(--hp-text)]'
                    }`}
                  >
                    #{tag}
                  </button>
                );
              })}
            </div>
          </section>

          {/* Quick Compose Shortcut */}
          <button
            type="button"
            onClick={() => {
              if (!currentUser) {
                onOpenAuth();
                return;
              }
              composerRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
              composerRef.current?.focus();
            }}
            className="h-11 w-full rounded-full text-sm font-bold shadow-sm transition hover:brightness-110 active:scale-[0.98]"
            style={{
              backgroundColor: 'var(--hp-accent)',
              color: 'var(--hp-accent-text)',
            }}
          >
            {currentUser ? 'New Pulse' : 'Sign In to Post'}
          </button>
        </div>
      </aside>

      {/* Media Lightbox Modal */}
      {lightboxUrl && (
        <div
          className="hp-backdrop-enter fixed inset-0 z-[120] flex items-center justify-center bg-black/85 p-4 backdrop-blur-sm"
          onClick={() => setLightboxUrl(null)}
        >
          <button
            type="button"
            aria-label="Close image preview"
            onClick={() => setLightboxUrl(null)}
            className="absolute right-4 top-4 rounded-full bg-white/15 p-2 text-white hover:bg-white/25"
          >
            <X className="h-5 w-5" />
          </button>
          <img
            src={lightboxUrl}
            alt="Full Pulse media"
            className="hp-modal-enter max-h-[90vh] max-w-[92vw] rounded-2xl object-contain"
            onClick={(e) => e.stopPropagation()}
          />
        </div>
      )}
    </div>
  );
}
