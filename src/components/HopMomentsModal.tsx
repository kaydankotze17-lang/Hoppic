/**
 * @file src/components/HopMomentsModal.tsx
 * @description Segment 7 — Accessible HopMoments temporary photo/short-video/caption viewer
 * & composer respecting audience (Public / Mutual Friends), server expiry, reactions & reduced motion.
 */

import React, { useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, Clock, Globe, Plus, Trash2, Users, X } from 'lucide-react';
import { apiRequest } from '../lib/api';
import { CONTENT_REACTION_META, CONTENT_REACTION_TYPES } from '../shared/engagement';
import type { ContentReactionSummary, ContentReactionType, HopMomentRecord } from '../shared/types';

interface HopMomentsModalProps {
  open: boolean;
  onClose: () => void;
  currentUserId: string | null;
  onRequireAuth: () => void;
  onMomentsChanged?: () => void;
}

export const HopMomentsModal: React.FC<HopMomentsModalProps> = ({
  open,
  onClose,
  currentUserId,
  onRequireAuth,
  onMomentsChanged,
}) => {
  const [moments, setMoments] = useState<HopMomentRecord[]>([]);
  const [idx, setIdx] = useState(0);
  const [composerOpen, setComposerOpen] = useState(false);
  const [caption, setCaption] = useState('');
  const [audience, setAudience] = useState<'public' | 'friends'>('public');
  const [mediaFile, setMediaFile] = useState<File | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function loadMoments() {
    try {
      const res = await apiRequest<{ moments: HopMomentRecord[] }>('/api/moments');
      setMoments(res.moments || []);
      setIdx(0);
    } catch {
      setMoments([]);
    }
  }

  useEffect(() => {
    if (open) {
      void loadMoments();
    }
  }, [open]);

  const active = moments[idx] || null;

  useEffect(() => {
    if (!open || !active) return;
    apiRequest(`/api/moments/${encodeURIComponent(active.id)}/view`, { method: 'POST' }).catch(() => {});
  }, [open, active?.id]);

  if (!open) return null;

  async function handlePublish(e: React.FormEvent) {
    e.preventDefault();
    if (!currentUserId) {
      onRequireAuth();
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      if (mediaFile) {
        const fd = new FormData();
        fd.append('caption', caption.trim());
        fd.append('audience', audience);
        fd.append('backgroundTone', '#1C1E22');
        fd.append('media', mediaFile);
        await apiRequest('/api/moments', { method: 'POST', body: fd });
      } else {
        await apiRequest('/api/moments', {
          method: 'POST',
          body: JSON.stringify({ caption: caption.trim(), audience, backgroundTone: '#1C1E22' }),
        });
      }
      setCaption('');
      setMediaFile(null);
      setComposerOpen(false);
      await loadMoments();
      onMomentsChanged?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to publish HopMoment.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleReact(rx: ContentReactionType) {
    if (!active) return;
    if (!currentUserId) {
      onRequireAuth();
      return;
    }
    const next = active.reactionsSummary.viewerReaction === rx ? null : rx;
    try {
      const res = await apiRequest<{ summary: ContentReactionSummary }>(
        `/api/moments/${encodeURIComponent(active.id)}/react`,
        { method: 'POST', body: JSON.stringify({ reactionType: next }) },
      );
      setMoments((prev) =>
        prev.map((m) => (m.id === active.id ? { ...m, reactionsSummary: res.summary } : m)),
      );
    } catch {
      // ignore
    }
  }

  async function handleDelete() {
    if (!active) return;
    try {
      await apiRequest(`/api/moments/${encodeURIComponent(active.id)}`, { method: 'DELETE' });
      await loadMoments();
      onMomentsChanged?.();
    } catch {
      // ignore
    }
  }

  function formatRemaining(expiresAt: string) {
    const ms = Math.max(0, Date.parse(expiresAt) - Date.now());
    const hrs = Math.floor(ms / 3_600_000);
    const mins = Math.floor((ms % 3_600_000) / 60_000);
    return hrs > 0 ? `${hrs}h left` : `${Math.max(1, mins)}m left`;
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-md"
      role="dialog"
      aria-modal="true"
      aria-label="HopMoments viewer"
    >
      <div className="hp-panel-surface w-full max-w-md rounded-2xl border border-[var(--hp-border-strong)] bg-[var(--hp-surface)] p-5 text-[var(--hp-text)] shadow-2xl">
        <div className="flex items-center justify-between gap-2 border-b border-[var(--hp-border)] pb-3">
          <div className="flex items-center gap-2">
            <Clock className="h-4 w-4 text-[var(--hp-text)]" />
            <span className="text-sm font-bold text-[var(--hp-text)]">HopMoments (24h)</span>
          </div>
          <div className="flex items-center gap-2">
            {currentUserId && (
              <button
                type="button"
                onClick={() => setComposerOpen((v) => !v)}
                className="inline-flex min-h-[32px] items-center gap-1 rounded-lg bg-[var(--hp-accent)] px-3 text-xs font-semibold text-[var(--hp-accent-text)]"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>{composerOpen ? 'View Moments' : 'Post Moment'}</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close HopMoments"
              className="rounded-lg border border-[var(--hp-border)] p-1.5 text-[var(--hp-muted)] hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {composerOpen ? (
          <form onSubmit={handlePublish} className="mt-4 space-y-3">
            <textarea
              rows={3}
              value={caption}
              onChange={(e) => setCaption(e.target.value)}
              placeholder="Share a quick moment or behind-the-scenes update (expires in 24h)..."
              className="w-full rounded-xl border border-[var(--hp-border)] bg-[var(--hp-bg)] p-3 text-sm"
            />
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="text-xs text-[var(--hp-muted)]">
                Optional photo/short clip:
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp,video/mp4,video/webm"
                  onChange={(e) => setMediaFile(e.target.files?.[0] || null)}
                  className="mt-1 block text-xs"
                />
              </label>
              <select
                value={audience}
                onChange={(e) => setAudience(e.target.value as 'public' | 'friends')}
                aria-label="Moment audience"
                className="min-h-[36px] rounded-lg border border-[var(--hp-border)] bg-[var(--hp-bg)] px-2.5 text-xs"
              >
                <option value="public">Public Audience</option>
                <option value="friends">Mutual Friends Only</option>
              </select>
            </div>
            {error && <p className="text-xs text-rose-300">{error}</p>}
            <button
              type="submit"
              disabled={submitting}
              className="min-h-[40px] w-full rounded-lg bg-[var(--hp-accent)] text-xs font-semibold text-[var(--hp-accent-text)]"
            >
              {submitting ? 'Publishing...' : 'Publish 24h Moment'}
            </button>
          </form>
        ) : active ? (
          <div className="mt-4 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                {active.avatarUrl ? (
                  <img src={active.avatarUrl} alt={active.displayName} className="h-9 w-9 rounded-full object-cover" />
                ) : (
                  <div className="flex h-9 w-9 items-center justify-center rounded-full bg-[var(--hp-surface-2)] text-xs font-bold text-[var(--hp-text)]">
                    {active.displayName.slice(0, 2).toUpperCase()}
                  </div>
                )}
                <div className="min-w-0">
                  <div className="truncate text-sm font-semibold">{active.displayName}</div>
                  <div className="flex items-center gap-2 text-[11px] text-[var(--hp-muted)]">
                    <span>@{active.username}</span>
                    <span>·</span>
                    <span className="inline-flex items-center gap-1">
                      {active.audience === 'friends' ? <Users className="h-3 w-3" /> : <Globe className="h-3 w-3" />}
                      {active.audience === 'friends' ? 'Friends' : 'Public'}
                    </span>
                    <span>·</span>
                    <span className="text-[var(--hp-text)]">{formatRemaining(active.expiresAt)}</span>
                  </div>
                </div>
              </div>
              {currentUserId === active.userId && (
                <button
                  type="button"
                  onClick={() => void handleDelete()}
                  aria-label="Delete moment"
                  className="rounded-lg border border-[var(--hp-border)] p-1.5 text-[var(--hp-muted)] hover:text-rose-400"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              )}
            </div>

            <div className="overflow-hidden rounded-xl border border-[var(--hp-border)] bg-gradient-to-br from-[#23262B] to-[#121315] p-4 min-h-[200px] flex flex-col items-center justify-center text-center">
              {active.mediaUrl && active.mediaType === 'image' && (
                <img
                  src={active.mediaUrl}
                  alt={active.caption || 'HopMoment'}
                  className="mb-3 max-h-64 w-full rounded-lg object-contain"
                />
              )}
              {active.mediaUrl && active.mediaType === 'video' && (
                <video
                  src={active.mediaUrl}
                  controls
                  playsInline
                  className="mb-3 max-h-64 w-full rounded-lg"
                />
              )}
              {active.caption && (
                <p className="text-sm font-medium text-[var(--hp-text)]">{active.caption}</p>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap gap-1.5">
                {CONTENT_REACTION_TYPES.map((rt) => {
                  const meta = CONTENT_REACTION_META[rt];
                  const count = active.reactionsSummary?.counts?.[rt] || 0;
                  const selected = active.reactionsSummary?.viewerReaction === rt;
                  return (
                    <button
                      key={rt}
                      type="button"
                      onClick={() => void handleReact(rt)}
                      className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs ${
                        selected
                          ? 'border border-[var(--hp-accent)] bg-[var(--hp-accent)] text-[var(--hp-accent-text)] font-semibold'
                          : 'border border-[var(--hp-border)] bg-[var(--hp-bg)] text-[var(--hp-muted)]'
                      }`}
                    >
                      <span>{meta.emoji}</span>
                      {count > 0 && <span className="font-mono-nums">{count}</span>}
                    </button>
                  );
                })}
              </div>

              {moments.length > 1 && (
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setIdx((i) => (i - 1 + moments.length) % moments.length)}
                    aria-label="Previous moment"
                    className="rounded-lg border border-[var(--hp-border)] p-1.5 hover:bg-[var(--hp-surface)]"
                  >
                    <ChevronLeft className="h-4 w-4" />
                  </button>
                  <span className="font-mono-nums text-xs text-[var(--hp-muted)]">
                    {idx + 1} / {moments.length}
                  </span>
                  <button
                    type="button"
                    onClick={() => setIdx((i) => (i + 1) % moments.length)}
                    aria-label="Next moment"
                    className="rounded-lg border border-[var(--hp-border)] p-1.5 hover:bg-[var(--hp-surface)]"
                  >
                    <ChevronRight className="h-4 w-4" />
                  </button>
                </div>
              )}
            </div>
          </div>
        ) : (
          <div className="mt-6 rounded-xl border border-[var(--hp-border)] bg-[var(--hp-bg)] p-6 text-center">
            <p className="text-sm font-medium">No active HopMoments right now.</p>
            <p className="mt-1 text-xs text-[var(--hp-muted)]">
              Temporary photo, clip, and caption updates expire automatically after 24 hours.
            </p>
          </div>
        )}
      </div>
    </div>
  );
};
