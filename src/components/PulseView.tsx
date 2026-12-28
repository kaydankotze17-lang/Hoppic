import React, { useCallback, useEffect, useState } from 'react';
import {
  Bookmark,
  Heart,
  Image as ImageIcon,
  MessageCircle,
  Repeat2,
  Search,
  Send,
  Sparkles,
  Trash2,
  TrendingUp,
  BadgeCheck,
  X,
} from 'lucide-react';
import { apiRequest } from '../lib/api';
import { AvatarWithDecor } from './AvatarWithDecor';
import { GifPickerModal } from './GifPickerModal';
import type { GifItem, PrivateAccountDetails, PulsePostRecord } from '../shared/types';

interface PulseViewProps {
  currentUser: PrivateAccountDetails | null;
  onOpenAuth: () => void;
  onNotify: (msg: string, tone?: 'info' | 'success' | 'error') => void;
}

type PulseTab = 'for_you' | 'following' | 'trending' | 'bookmarks';

function formatRelative(iso: string): string {
  const diff = Math.max(1, Math.floor((Date.now() - Date.parse(iso)) / 1000));
  if (diff < 60) return `${diff}s`;
  if (diff < 3600) return `${Math.floor(diff / 60)}m`;
  if (diff < 86_400) return `${Math.floor(diff / 3600)}h`;
  return `${Math.floor(diff / 86_400)}d`;
}

export function PulseView({ currentUser, onOpenAuth, onNotify }: PulseViewProps) {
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

  const [replyOpenId, setReplyOpenId] = useState<string | null>(null);
  const [replyDraft, setReplyDraft] = useState('');
  const [replyBusy, setReplyBusy] = useState(false);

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

  async function handlePublish(e: React.FormEvent) {
    e.preventDefault();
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

  async function toggleAction(postId: string, action: 'like' | 'repost' | 'bookmark') {
    if (!currentUser) {
      onOpenAuth();
      return;
    }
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

  const remaining = 280 - draft.length;

  return (
    <div className="mx-auto flex w-full max-w-6xl gap-6 px-3 pb-24 pt-3 sm:px-5 lg:pt-5">
      {/* Main Timeline */}
      <div className="min-w-0 flex-1 border-x border-[var(--hp-border)] bg-[var(--hp-bg)]/60">
        {/* Sticky Header */}
        <div className="sticky top-0 z-20 border-b border-[var(--hp-border)] bg-[var(--hp-bg)]/95 backdrop-blur-md">
          <div className="flex items-center justify-between px-4 py-3">
            <div className="flex items-center gap-2">
              <Sparkles className="h-5 w-5 text-[var(--hp-accent)]" />
              <h1 className="text-lg font-extrabold tracking-tight text-[var(--hp-text)]">Pulse</h1>
            </div>
            <div className="relative w-44 sm:w-64">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--hp-text-muted)]" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search Pulse..."
                className="w-full rounded-full border border-[var(--hp-border)] bg-[var(--hp-surface)] py-1.5 pl-8 pr-3 text-xs text-[var(--hp-text)] outline-none transition focus:border-[var(--hp-accent)]"
              />
            </div>
          </div>

          <div className="grid grid-cols-4 border-t border-[var(--hp-border)] text-xs font-bold">
            {(
              [
                { id: 'for_you', label: 'For You' },
                { id: 'following', label: 'Following' },
                { id: 'trending', label: 'Trending' },
                { id: 'bookmarks', label: 'Saved' },
              ] as Array<{ id: PulseTab; label: string }>
            ).map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => {
                  setTab(t.id);
                  setActiveTag('');
                }}
                className={`relative py-3 transition ${
                  tab === t.id ? 'text-[var(--hp-text)]' : 'text-[var(--hp-text-muted)] hover:bg-[var(--hp-surface)]/50'
                }`}
              >
                {t.label}
                {tab === t.id && (
                  <span className="absolute bottom-0 left-1/2 h-0.5 w-12 -translate-x-1/2 rounded-full bg-[var(--hp-accent)]" />
                )}
              </button>
            ))}
          </div>
        </div>

        {/* Active Tag Filter */}
        {activeTag && (
          <div className="flex items-center justify-between border-b border-[var(--hp-border)] bg-[var(--hp-accent)]/10 px-4 py-2 text-xs">
            <span className="font-semibold text-[var(--hp-text)]">
              Filtering by <span className="text-[var(--hp-accent)]">#{activeTag}</span>
            </span>
            <button
              type="button"
              onClick={() => setActiveTag('')}
              className="flex items-center gap-1 rounded-full px-2 py-0.5 text-[var(--hp-text-muted)] hover:text-[var(--hp-text)]"
            >
              <X className="h-3.5 w-3.5" /> Clear
            </button>
          </div>
        )}

        {/* Composer */}
        <form onSubmit={handlePublish} className="border-b border-[var(--hp-border)] p-4">
          <div className="flex gap-3">
            <AvatarWithDecor
              avatarUrl={currentUser?.avatarUrl || ''}
              displayName={currentUser?.displayName || 'Guest'}
              decorId={currentUser?.equippedAvatarDecorId}
              size="md"
            />
            <div className="min-w-0 flex-1">
              <textarea
                value={draft}
                onChange={(e) => setDraft(e.target.value.slice(0, 280))}
                placeholder={currentUser ? "What's happening on HopPic? Use #hashtags..." : 'Sign in to post on Pulse...'}
                rows={3}
                className="w-full resize-none bg-transparent text-[15px] leading-relaxed text-[var(--hp-text)] placeholder:text-[var(--hp-text-muted)] outline-none"
              />
              {mediaUrl && (
                <div className="relative mb-3 overflow-hidden rounded-2xl border border-[var(--hp-border)]">
                  <img src={mediaUrl} alt="Pulse attachment" className="max-h-72 w-full object-cover" />
                  <button
                    type="button"
                    onClick={() => {
                      setMediaUrl('');
                      setMediaKind(null);
                    }}
                    className="absolute right-2 top-2 rounded-full bg-black/70 p-1.5 text-white hover:bg-black"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              )}
              <div className="flex items-center justify-between border-t border-[var(--hp-border)]/70 pt-3">
                <div className="relative flex items-center gap-1.5">
                  <label className="flex cursor-pointer items-center gap-1 rounded-full px-2.5 py-1.5 text-xs font-semibold text-[var(--hp-accent)] transition hover:bg-[var(--hp-accent)]/10">
                    <ImageIcon className="h-4 w-4" />
                    <span className="hidden sm:inline">Photo</span>
                    <input type="file" accept="image/*" className="hidden" onChange={handleImageFile} />
                  </label>
                  <button
                    type="button"
                    onClick={() => setGifOpen((v) => !v)}
                    className="rounded-full px-2.5 py-1.5 text-xs font-bold text-[var(--hp-accent)] transition hover:bg-[var(--hp-accent)]/10"
                  >
                    GIF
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
                  <span
                    className={`text-xs font-semibold ${
                      remaining < 20 ? 'text-rose-400' : 'text-[var(--hp-text-muted)]'
                    }`}
                  >
                    {remaining}
                  </span>
                  <button
                    type="submit"
                    disabled={posting || (!draft.trim() && !mediaUrl)}
                    className="inline-flex items-center gap-1.5 rounded-full bg-[var(--hp-accent)] px-4 py-1.5 text-xs font-bold text-white shadow-sm transition hover:brightness-110 disabled:opacity-45"
                  >
                    <Send className="h-3.5 w-3.5" />
                    {posting ? 'Posting…' : 'Post'}
                  </button>
                </div>
              </div>
            </div>
          </div>
        </form>

        {/* Feed List */}
        {loading ? (
          <div className="space-y-4 p-4">
            {[1, 2, 3].map((n) => (
              <div key={n} className="h-24 animate-pulse rounded-2xl bg-[var(--hp-surface)]" />
            ))}
          </div>
        ) : posts.length === 0 ? (
          <div className="px-6 py-16 text-center">
            <Sparkles className="mx-auto mb-3 h-8 w-8 text-[var(--hp-accent)]/70" />
            <p className="text-sm font-bold text-[var(--hp-text)]">No Pulses here yet</p>
            <p className="mt-1 text-xs text-[var(--hp-text-muted)]">
              Be the first to share a hot take, update, or GIF with the community.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-[var(--hp-border)]">
            {posts.map((post) => {
              const liked = Boolean(currentUser && post.likeUserIds.includes(currentUser.id));
              const reposted = Boolean(currentUser && post.repostUserIds.includes(currentUser.id));
              const bookmarked = Boolean(currentUser && post.bookmarkUserIds.includes(currentUser.id));
              const canDelete = Boolean(
                currentUser &&
                  (currentUser.id === post.authorId || currentUser.role !== 'standard'),
              );
              const isVerifiedAuthor = Boolean(post.authorRole && post.authorRole !== 'standard');
              return (
                <article
                  key={post.id}
                  className="hp-modal-enter px-4 py-4 transition hover:bg-[var(--hp-surface)]/30"
                >
                  <div className="flex gap-3">
                    <AvatarWithDecor
                      avatarUrl={post.authorAvatarUrl}
                      displayName={post.authorDisplayName}
                      decorId={post.authorDecorId}
                      size="md"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5 text-sm">
                        <span className="font-bold text-[var(--hp-text)]">{post.authorDisplayName}</span>
                        {isVerifiedAuthor && <BadgeCheck className="h-4 w-4 text-[var(--hp-accent)]" />}
                        <span className="text-xs text-[var(--hp-text-muted)]">@{post.authorUsername}</span>
                        <span className="text-xs text-[var(--hp-text-muted)]">· {formatRelative(post.createdAt)}</span>
                      </div>
                      {post.body && (
                        <p className="mt-1.5 whitespace-pre-wrap text-[15px] leading-relaxed text-[var(--hp-text)]">
                          {post.body.split(/(#[a-zA-Z0-9_]+)/g).map((part, idx) =>
                            part.startsWith('#') ? (
                              <button
                                key={idx}
                                type="button"
                                onClick={() => setActiveTag(part.slice(1).toLowerCase())}
                                className="font-semibold text-[var(--hp-accent)] hover:underline"
                              >
                                {part}
                              </button>
                            ) : (
                              <React.Fragment key={idx}>{part}</React.Fragment>
                            ),
                          )}
                        </p>
                      )}
                      {post.mediaUrl && (
                        <img
                          src={post.mediaUrl}
                          alt="Pulse media"
                          className="mt-3 max-h-96 w-full rounded-2xl object-cover"
                        />
                      )}

                      {/* Action bar */}
                      <div className="mt-3 flex items-center justify-between text-xs text-[var(--hp-text-muted)]">
                        <button
                          type="button"
                          onClick={() => setReplyOpenId(replyOpenId === post.id ? null : post.id)}
                          className="flex items-center gap-1.5 rounded-full px-2 py-1 transition hover:bg-sky-500/10 hover:text-sky-400"
                        >
                          <MessageCircle className="h-4 w-4" />
                          <span>{post.replies.length}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => void toggleAction(post.id, 'repost')}
                          className={`flex items-center gap-1.5 rounded-full px-2 py-1 transition hover:bg-emerald-500/10 hover:text-emerald-400 ${
                            reposted ? 'text-emerald-400 font-bold' : ''
                          }`}
                        >
                          <Repeat2 className="h-4 w-4" />
                          <span>{post.repostUserIds.length}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => void toggleAction(post.id, 'like')}
                          className={`flex items-center gap-1.5 rounded-full px-2 py-1 transition hover:bg-rose-500/10 hover:text-rose-400 ${
                            liked ? 'text-rose-400 font-bold' : ''
                          }`}
                        >
                          <Heart className={`h-4 w-4 ${liked ? 'fill-current' : ''}`} />
                          <span>{post.likeUserIds.length}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => void toggleAction(post.id, 'bookmark')}
                          className={`flex items-center gap-1.5 rounded-full px-2 py-1 transition hover:bg-[var(--hp-accent)]/10 hover:text-[var(--hp-accent)] ${
                            bookmarked ? 'text-[var(--hp-accent)]' : ''
                          }`}
                        >
                          <Bookmark className={`h-4 w-4 ${bookmarked ? 'fill-current' : ''}`} />
                        </button>
                        {canDelete && (
                          <button
                            type="button"
                            onClick={() => void handleDelete(post.id)}
                            className="rounded-full p-1 transition hover:bg-rose-500/10 hover:text-rose-400"
                            title="Delete Pulse"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        )}
                      </div>

                      {/* Replies Drawer */}
                      {replyOpenId === post.id && (
                        <div className="mt-3 space-y-2.5 border-t border-[var(--hp-border)] pt-3">
                          {post.replies.map((r) => (
                            <div key={r.id} className="flex gap-2.5 text-xs">
                              <AvatarWithDecor avatarUrl={r.authorAvatarUrl} displayName={r.authorDisplayName} size="xs" />
                              <div className="min-w-0 flex-1 rounded-xl bg-[var(--hp-surface)] px-3 py-2">
                                <div className="flex items-center gap-1.5">
                                  <span className="font-bold text-[var(--hp-text)]">{r.authorDisplayName}</span>
                                  <span className="text-[var(--hp-text-muted)]">@{r.authorUsername}</span>
                                  <span className="text-[var(--hp-text-muted)]">· {formatRelative(r.createdAt)}</span>
                                </div>
                                <p className="mt-1 text-[var(--hp-text)]">{r.body}</p>
                              </div>
                            </div>
                          ))}
                          <div className="flex gap-2">
                            <input
                              type="text"
                              value={replyDraft}
                              onChange={(e) => setReplyDraft(e.target.value.slice(0, 280))}
                              placeholder="Write a reply…"
                              onKeyDown={(e) => {
                                if (e.key === 'Enter' && !e.shiftKey) {
                                  e.preventDefault();
                                  void handleReply(post.id);
                                }
                              }}
                              className="flex-1 rounded-full border border-[var(--hp-border)] bg-[var(--hp-surface)] px-3.5 py-2 text-xs text-[var(--hp-text)] outline-none focus:border-[var(--hp-accent)]"
                            />
                            <button
                              type="button"
                              disabled={replyBusy || !replyDraft.trim()}
                              onClick={() => void handleReply(post.id)}
                              className="rounded-full bg-[var(--hp-accent)] px-3.5 py-2 text-xs font-bold text-white disabled:opacity-45"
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

      {/* Right Trending Sidebar (Desktop) */}
      <aside className="hidden w-72 shrink-0 space-y-4 lg:block">
        <div className="sticky top-5 rounded-2xl border border-[var(--hp-border)] bg-[var(--hp-surface)] p-4">
          <div className="mb-3 flex items-center gap-2 text-sm font-extrabold text-[var(--hp-text)]">
            <TrendingUp className="h-4 w-4 text-[var(--hp-accent)]" />
            Trending on Pulse
          </div>
          {trendingTags.length === 0 ? (
            <p className="text-xs text-[var(--hp-text-muted)]">
              Add #hashtags to your Pulse posts to spark trending topics.
            </p>
          ) : (
            <div className="space-y-2">
              {trendingTags.map((item) => (
                <button
                  key={item.tag}
                  type="button"
                  onClick={() => setActiveTag(item.tag)}
                  className="flex w-full items-center justify-between rounded-xl px-2.5 py-2 text-left transition hover:bg-[var(--hp-bg)]"
                >
                  <span className="text-xs font-bold text-[var(--hp-text)]">#{item.tag}</span>
                  <span className="text-[11px] text-[var(--hp-text-muted)]">{item.count} posts</span>
                </button>
              ))}
            </div>
          )}
        </div>
      </aside>
    </div>
  );
}
