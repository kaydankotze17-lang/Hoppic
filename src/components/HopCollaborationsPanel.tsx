/**
 * @file src/components/HopCollaborationsPanel.tsx
 * @description Segment 6 — HopTogether Collaborations & Shared Drafts Workspace:
 * incoming/outgoing invitations, shared editable drafts with change log, and owner-only publish/delete.
 */

import React, { useEffect, useState } from 'react';
import { Check, FileEdit, Handshake, Loader2, Plus, Send, Trash2, UserPlus, X } from 'lucide-react';
import { apiRequest } from '../lib/api';
import type { CollaborationInviteRecord, SharedDraftProject } from '../shared/types';

interface HopCollaborationsPanelProps {
  currentUserId: string;
}

export const HopCollaborationsPanel: React.FC<HopCollaborationsPanelProps> = ({ currentUserId }) => {
  const [incoming, setIncoming] = useState<CollaborationInviteRecord[]>([]);
  const [outgoing, setOutgoing] = useState<CollaborationInviteRecord[]>([]);
  const [drafts, setDrafts] = useState<SharedDraftProject[]>([]);
  const [loading, setLoading] = useState(true);
  const [newTitle, setNewTitle] = useState('');
  const [newCaption, setNewCaption] = useState('');
  const [inviteUsernameByDraft, setInviteUsernameByDraft] = useState<Record<string, string>>({});
  const [notesByDraft, setNotesByDraft] = useState<Record<string, string>>({});
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function loadAll() {
    setLoading(true);
    try {
      const res = await apiRequest<{
        incoming: CollaborationInviteRecord[];
        outgoing: CollaborationInviteRecord[];
        drafts: SharedDraftProject[];
      }>('/api/collaborations/me');
      setIncoming(res.incoming || []);
      setOutgoing(res.outgoing || []);
      setDrafts(res.drafts || []);
      const notesMap: Record<string, string> = {};
      for (const d of res.drafts || []) notesMap[d.id] = d.clipNotes || '';
      setNotesByDraft(notesMap);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load collaborations.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadAll();
  }, [currentUserId]);

  async function handleRespond(inviteId: string, decision: 'accepted' | 'declined') {
    setError(null);
    setFeedback(null);
    try {
      await apiRequest(`/api/collaborations/${encodeURIComponent(inviteId)}/respond`, {
        method: 'POST',
        body: JSON.stringify({ decision }),
      });
      setFeedback(decision === 'accepted' ? 'Collaboration accepted! Free HopXP awarded.' : 'Invitation declined.');
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to respond.');
    }
  }

  async function handleCreateDraft(e: React.FormEvent) {
    e.preventDefault();
    if (!newTitle.trim()) return;
    setError(null);
    try {
      await apiRequest('/api/drafts', {
        method: 'POST',
        body: JSON.stringify({ title: newTitle.trim(), caption: newCaption.trim() }),
      });
      setNewTitle('');
      setNewCaption('');
      setFeedback('Created private shared draft project.');
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create shared draft.');
    }
  }

  async function handleInviteToDraft(draftId: string) {
    const username = (inviteUsernameByDraft[draftId] || '').trim();
    if (!username) return;
    setError(null);
    setFeedback(null);
    try {
      await apiRequest('/api/collaborations/invite', {
        method: 'POST',
        body: JSON.stringify({ targetType: 'draft', targetId: draftId, username, roleLabel: 'Co-Editor' }),
      });
      setInviteUsernameByDraft((p) => ({ ...p, [draftId]: '' }));
      setFeedback(`Invited @${username.replace(/^@/, '')} to collaborate.`);
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not send invite.');
    }
  }

  async function handleSaveDraftNotes(draftId: string) {
    setError(null);
    try {
      await apiRequest(`/api/drafts/${encodeURIComponent(draftId)}`, {
        method: 'PATCH',
        body: JSON.stringify({ clipNotes: notesByDraft[draftId] || '' }),
      });
      setFeedback('Shared draft notes saved & revision logged.');
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save draft.');
    }
  }

  async function handlePublishDraft(draftId: string) {
    setError(null);
    try {
      await apiRequest(`/api/drafts/${encodeURIComponent(draftId)}/publish`, { method: 'POST' });
      setFeedback('Draft marked published by owner.');
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not publish draft.');
    }
  }

  async function handleDeleteDraft(draftId: string) {
    setError(null);
    try {
      await apiRequest(`/api/drafts/${encodeURIComponent(draftId)}`, { method: 'DELETE' });
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not delete draft.');
    }
  }

  if (loading) {
    return (
      <div className="hp-panel-surface flex min-h-[160px] items-center justify-center rounded-xl border border-[var(--hp-border)] text-sm text-[var(--hp-muted)]">
        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
        Loading HopTogether Collaborations...
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {feedback && (
        <div className="rounded-lg border border-emerald-400/35 bg-emerald-500/15 px-4 py-2.5 text-xs text-emerald-200">
          {feedback}
        </div>
      )}
      {error && (
        <div className="rounded-lg border border-rose-400/35 bg-rose-500/15 px-4 py-2.5 text-xs text-rose-200">
          {error}
        </div>
      )}

      {/* Pending Invitations */}
      <div className="hp-panel-surface rounded-xl border border-[var(--hp-border)] p-5">
        <h3 className="flex items-center gap-2 text-sm font-semibold">
          <Handshake className="h-4 w-4 text-[#00CFFF]" />
          <span>Collaboration Invitations</span>
        </h3>

        <div className="mt-3 space-y-2.5">
          {incoming.length === 0 ? (
            <p className="text-xs text-[var(--hp-muted)]">No incoming collaboration invitations right now.</p>
          ) : (
            incoming.map((inv) => (
              <div
                key={inv.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[var(--hp-border)] bg-[var(--hp-bg)] p-3"
              >
                <div className="text-xs">
                  <div className="font-semibold text-[var(--hp-text)]">
                    @{inv.inviterUsername} invited you ({inv.roleLabel})
                  </div>
                  <div className="text-[var(--hp-muted)]">
                    {inv.targetType === 'draft' ? 'Shared Draft' : 'Video'}: “{inv.targetTitle}” · Status: {inv.status}
                  </div>
                </div>
                {inv.status === 'pending' && (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => void handleRespond(inv.id, 'accepted')}
                      className="inline-flex min-h-[34px] items-center gap-1 rounded-lg bg-[#1677FF] px-3 text-xs font-semibold text-white"
                    >
                      <Check className="h-3.5 w-3.5" /> Accept
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleRespond(inv.id, 'declined')}
                      className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-[var(--hp-border)] px-3 text-xs text-[var(--hp-muted)]"
                    >
                      <X className="h-3.5 w-3.5" /> Decline
                    </button>
                  </div>
                )}
              </div>
            ))
          )}
        </div>

        {outgoing.length > 0 && (
          <div className="mt-4 border-t border-[var(--hp-border)] pt-3">
            <div className="text-xs font-semibold text-[var(--hp-muted)]">Sent Invitations</div>
            <div className="mt-2 space-y-1.5 text-xs text-[var(--hp-muted)]">
              {outgoing.map((inv) => (
                <div key={inv.id} className="flex items-center justify-between">
                  <span>
                    @{inv.inviteeUsername} · {inv.targetTitle} ({inv.status})
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Shared Draft Projects */}
      <div className="hp-panel-surface rounded-xl border border-[var(--hp-border)] p-5 space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="flex items-center gap-2 text-sm font-semibold">
            <FileEdit className="h-4 w-4 text-[#75AFFF]" />
            <span>Shared Collaborative Drafts</span>
          </h3>
        </div>

        <form onSubmit={handleCreateDraft} className="grid grid-cols-1 gap-2 sm:grid-cols-3">
          <input
            type="text"
            required
            value={newTitle}
            onChange={(e) => setNewTitle(e.target.value)}
            placeholder="New shared draft title"
            className="min-h-[38px] rounded-lg border border-[var(--hp-border)] bg-[var(--hp-bg)] px-3 text-xs"
          />
          <input
            type="text"
            value={newCaption}
            onChange={(e) => setNewCaption(e.target.value)}
            placeholder="Initial concept or notes"
            className="min-h-[38px] rounded-lg border border-[var(--hp-border)] bg-[var(--hp-bg)] px-3 text-xs"
          />
          <button
            type="submit"
            className="inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-lg bg-[#1677FF] px-4 text-xs font-semibold text-white"
          >
            <Plus className="h-3.5 w-3.5" /> Create Shared Draft
          </button>
        </form>

        <div className="space-y-3">
          {drafts.length === 0 ? (
            <p className="text-xs text-[var(--hp-muted)]">
              Create a shared draft project to co-plan edits, notes, and attributions with invited collaborators.
            </p>
          ) : (
            drafts.map((d) => {
              const isOwner = d.ownerId === currentUserId;
              return (
                <div key={d.id} className="rounded-xl border border-[var(--hp-border)] bg-[var(--hp-bg)] p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="text-sm font-bold">{d.title}</div>
                      <div className="text-xs text-[var(--hp-muted)]">
                        Owner: @{d.ownerUsername} · Status: {d.status} · Collaborators: {d.collaboratorIds.length}
                      </div>
                    </div>
                    {isOwner && (
                      <div className="flex items-center gap-2">
                        {d.status === 'active' && (
                          <button
                            type="button"
                            onClick={() => void handlePublishDraft(d.id)}
                            className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white"
                          >
                            <Send className="h-3 w-3" /> Owner Publish
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => void handleDeleteDraft(d.id)}
                          aria-label="Delete draft"
                          className="rounded-lg border border-[var(--hp-border)] p-1.5 text-[var(--hp-muted)] hover:text-rose-400"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    )}
                  </div>

                  <div className="flex gap-2">
                    <textarea
                      rows={2}
                      value={notesByDraft[d.id] ?? d.clipNotes}
                      onChange={(e) => setNotesByDraft((p) => ({ ...p, [d.id]: e.target.value }))}
                      placeholder="Shared timeline & transition notes..."
                      className="flex-1 rounded-lg border border-[var(--hp-border)] bg-[var(--hp-surface)] p-2.5 text-xs"
                    />
                    <button
                      type="button"
                      onClick={() => void handleSaveDraftNotes(d.id)}
                      className="self-end rounded-lg border border-[#00CFFF]/40 bg-[#123B68]/60 px-3 py-2 text-xs font-semibold text-[#B8E7FF]"
                    >
                      Save Notes
                    </button>
                  </div>

                  {isOwner && (
                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={inviteUsernameByDraft[d.id] || ''}
                        onChange={(e) =>
                          setInviteUsernameByDraft((p) => ({ ...p, [d.id]: e.target.value }))
                        }
                        placeholder="Invite collaborator @username"
                        className="flex-1 min-h-[34px] rounded-lg border border-[var(--hp-border)] bg-[var(--hp-surface)] px-3 text-xs"
                      />
                      <button
                        type="button"
                        onClick={() => void handleInviteToDraft(d.id)}
                        className="inline-flex min-h-[34px] items-center gap-1 rounded-lg bg-[#1677FF] px-3 text-xs font-semibold text-white"
                      >
                        <UserPlus className="h-3.5 w-3.5" /> Invite
                      </button>
                    </div>
                  )}

                  {d.revisions.length > 0 && (
                    <div className="border-t border-[var(--hp-border)] pt-2 text-[11px] text-[var(--hp-muted)]">
                      Latest change: @{d.revisions[0].actorUsername} — {d.revisions[0].summary}
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};
