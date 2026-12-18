/**
 * @file src/components/HopCollectionsPanel.tsx
 * @description Segment 8 — HopCollections manager & viewer (create/edit/reorder/delete curated
 * collections, respect public/private source-video visibility, handle unavailable items cleanly).
 */

import React, { useEffect, useState } from 'react';
import { ArrowDown, ArrowUp, FolderHeart, Globe, Loader2, Lock, Play, Plus, Trash2 } from 'lucide-react';
import { apiRequest } from '../lib/api';
import type { HopCollectionRecord } from '../shared/types';

interface HopCollectionsPanelProps {
  profileUserId: string;
  isOwnProfile: boolean;
  onOpenVideoInFeed: (videoId: string) => void;
}

export const HopCollectionsPanel: React.FC<HopCollectionsPanelProps> = ({
  profileUserId,
  isOwnProfile,
  onOpenVideoInFeed,
}) => {
  const [collections, setCollections] = useState<HopCollectionRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [newTitle, setNewTitle] = useState('');
  const [newDesc, setNewDesc] = useState('');
  const [newVisibility, setNewVisibility] = useState<'public' | 'private'>('public');
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function loadCollections() {
    setLoading(true);
    try {
      const res = await apiRequest<{ collections: HopCollectionRecord[] }>(
        `/api/users/${encodeURIComponent(profileUserId)}/collections`,
      );
      setCollections(res.collections || []);
    } catch {
      setCollections([]);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadCollections();
  }, [profileUserId]);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    if (!newTitle.trim() || creating) return;
    setCreating(true);
    setError(null);
    try {
      await apiRequest('/api/collections', {
        method: 'POST',
        body: JSON.stringify({
          title: newTitle.trim(),
          description: newDesc.trim(),
          visibility: newVisibility,
        }),
      });
      setNewTitle('');
      setNewDesc('');
      await loadCollections();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create collection.');
    } finally {
      setCreating(false);
    }
  }

  async function handleToggleVisibility(col: HopCollectionRecord) {
    const next = col.visibility === 'public' ? 'private' : 'public';
    try {
      await apiRequest(`/api/collections/${encodeURIComponent(col.id)}`, {
        method: 'PATCH',
        body: JSON.stringify({ visibility: next }),
      });
      await loadCollections();
    } catch {
      // ignore
    }
  }

  async function handleDelete(colId: string) {
    try {
      await apiRequest(`/api/collections/${encodeURIComponent(colId)}`, { method: 'DELETE' });
      await loadCollections();
    } catch {
      // ignore
    }
  }

  async function handleMoveItem(col: HopCollectionRecord, idx: number, dir: -1 | 1) {
    const nextIdx = idx + dir;
    if (nextIdx < 0 || nextIdx >= col.videoIds.length) return;
    const copy = [...col.videoIds];
    const [item] = copy.splice(idx, 1);
    copy.splice(nextIdx, 0, item);
    try {
      await apiRequest(`/api/collections/${encodeURIComponent(col.id)}/reorder`, {
        method: 'PATCH',
        body: JSON.stringify({ videoIds: copy }),
      });
      await loadCollections();
    } catch {
      // ignore
    }
  }

  async function handleRemoveItem(colId: string, videoId: string) {
    try {
      await apiRequest(`/api/collections/${encodeURIComponent(colId)}/items/${encodeURIComponent(videoId)}`, {
        method: 'DELETE',
      });
      await loadCollections();
    } catch {
      // ignore
    }
  }

  if (loading) {
    return (
      <div className="hp-panel-surface flex min-h-[160px] items-center justify-center rounded-xl border border-[var(--hp-border)] text-sm text-[var(--hp-muted)]">
        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
        Loading HopCollections...
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {isOwnProfile && (
        <form
          onSubmit={handleCreate}
          className="hp-panel-surface space-y-3 rounded-xl border border-[var(--hp-border)] p-5"
        >
          <div className="flex items-center gap-2 text-sm font-semibold">
            <FolderHeart className="h-4 w-4 text-[#00CFFF]" />
            <span>Create Curated Collection</span>
          </div>
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
            <input
              type="text"
              required
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              placeholder="Collection title (e.g. Clean Transitions)"
              className="min-h-[38px] rounded-lg border border-[var(--hp-border)] bg-[var(--hp-bg)] px-3 text-xs"
            />
            <input
              type="text"
              value={newDesc}
              onChange={(e) => setNewDesc(e.target.value)}
              placeholder="Short description"
              className="min-h-[38px] rounded-lg border border-[var(--hp-border)] bg-[var(--hp-bg)] px-3 text-xs"
            />
            <div className="flex gap-2">
              <select
                value={newVisibility}
                onChange={(e) => setNewVisibility(e.target.value as 'public' | 'private')}
                className="flex-1 min-h-[38px] rounded-lg border border-[var(--hp-border)] bg-[var(--hp-bg)] px-2.5 text-xs"
              >
                <option value="public">Public</option>
                <option value="private">Private</option>
              </select>
              <button
                type="submit"
                disabled={creating}
                className="inline-flex min-h-[38px] items-center gap-1 rounded-lg bg-[#1677FF] px-4 text-xs font-semibold text-white"
              >
                <Plus className="h-3.5 w-3.5" /> Create
              </button>
            </div>
          </div>
          {error && <p className="text-xs text-rose-300">{error}</p>}
        </form>
      )}

      {collections.length === 0 ? (
        <div className="hp-panel-surface rounded-xl border border-[var(--hp-border)] p-8 text-center">
          <FolderHeart className="mx-auto h-9 w-9 text-[#75AFFF]" />
          <h3 className="mt-2 text-sm font-semibold">No collections yet</h3>
          <p className="mt-1 text-xs text-[var(--hp-muted)]">
            {isOwnProfile
              ? 'Group favorite edits cleanly using the Save to Collection button on any video.'
              : 'This creator has not shared public collections yet.'}
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {collections.map((col) => (
            <div
              key={col.id}
              className="hp-panel-surface rounded-xl border border-[var(--hp-border)] p-5 space-y-3"
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="text-base font-bold">{col.title}</h3>
                    <span className="inline-flex items-center gap-1 rounded border border-[var(--hp-border)] bg-[var(--hp-bg)] px-2 py-0.5 text-[10px] font-semibold">
                      {col.visibility === 'public' ? <Globe className="h-3 w-3 text-[#00CFFF]" /> : <Lock className="h-3 w-3 text-amber-300" />}
                      {col.visibility}
                    </span>
                  </div>
                  {col.description && <p className="mt-1 text-xs text-[var(--hp-muted)]">{col.description}</p>}
                </div>

                {isOwnProfile && (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => void handleToggleVisibility(col)}
                      className="rounded-lg border border-[var(--hp-border)] bg-[var(--hp-bg)] px-2.5 py-1 text-xs text-[var(--hp-text)]"
                    >
                      Make {col.visibility === 'public' ? 'Private' : 'Public'}
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDelete(col.id)}
                      aria-label="Delete collection"
                      className="rounded-lg border border-[var(--hp-border)] p-1.5 text-[var(--hp-muted)] hover:text-rose-400"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                )}
              </div>

              {(!col.items || col.items.length === 0) ? (
                <p className="text-xs text-[var(--hp-muted)]">No videos added to this collection yet.</p>
              ) : (
                <div className="space-y-2">
                  {col.items.map((item, itemIdx) => (
                    <div
                      key={item.videoId}
                      className="flex items-center justify-between gap-3 rounded-lg border border-[var(--hp-border)] bg-[var(--hp-bg)] px-3 py-2.5 text-xs"
                    >
                      {item.available && item.video ? (
                        <button
                          type="button"
                          onClick={() => onOpenVideoInFeed(item.videoId)}
                          className="flex min-w-0 flex-1 items-center gap-2.5 text-left hover:underline"
                        >
                          <Play className="h-3.5 w-3.5 shrink-0 text-[#00CFFF]" />
                          <div className="min-w-0">
                            <div className="truncate font-semibold">{item.video.title}</div>
                            <div className="truncate text-[11px] text-[var(--hp-muted)]">
                              @{item.video.creatorUsername}
                            </div>
                          </div>
                        </button>
                      ) : (
                        <div className="min-w-0 flex-1 text-[var(--hp-muted)] italic">
                          {item.unavailableReason || 'Video unavailable'}
                        </div>
                      )}

                      {isOwnProfile && (
                        <div className="flex shrink-0 items-center gap-1">
                          <button
                            type="button"
                            disabled={itemIdx === 0}
                            onClick={() => void handleMoveItem(col, itemIdx, -1)}
                            aria-label="Move item up"
                            className="rounded border border-[var(--hp-border)] p-1 disabled:opacity-40"
                          >
                            <ArrowUp className="h-3 w-3" />
                          </button>
                          <button
                            type="button"
                            disabled={itemIdx === col.items!.length - 1}
                            onClick={() => void handleMoveItem(col, itemIdx, 1)}
                            aria-label="Move item down"
                            className="rounded border border-[var(--hp-border)] p-1 disabled:opacity-40"
                          >
                            <ArrowDown className="h-3 w-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleRemoveItem(col.id, item.videoId)}
                            aria-label="Remove from collection"
                            className="rounded border border-[var(--hp-border)] p-1 text-rose-400"
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
