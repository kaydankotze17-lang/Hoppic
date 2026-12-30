/**
 * @file src/components/PlatformUpdatesModal.tsx
 * @description Non-blocking announcement & policy update review modal notifying users of
 * platform releases and extended Terms / Privacy Policy / Community Guidelines updates.
 */

import React, { useState } from 'react';
import { BellRing, CheckCircle2, FileText, Sparkles, X } from 'lucide-react';
import { apiRequest } from '../lib/api';
import { PATCH_NOTES, type PatchChangeType } from '../shared/featureCatalog';
import type {
  LegalPolicyDocumentId,
  PlatformUpdateAnnouncement,
  PrivateAccountDetails,
} from '../shared/types';

interface PlatformUpdatesModalProps {
  isOpen: boolean;
  onClose: () => void;
  updates: PlatformUpdateAnnouncement[];
  currentPolicyVersion: string;
  latestUpdateVersion: string;
  needsPolicyAgreement: boolean;
  currentUser: PrivateAccountDetails | null;
  onAcknowledged: (payload: {
    latestUpdateVersion: string;
    user?: PrivateAccountDetails | null;
  }) => void;
  onOpenPolicyDoc: (docId: LegalPolicyDocumentId) => void;
}

const CHANGE_BADGE_STYLE: Record<PatchChangeType, string> = {
  new: 'bg-emerald-500/15 text-emerald-300 border-emerald-400/30',
  improved: 'bg-[var(--hp-accent)]/20 text-[var(--hp-cyan)] border-[var(--hp-accent)]/35',
  fixed: 'bg-amber-500/15 text-amber-300 border-amber-400/30',
};

export const PlatformUpdatesModal: React.FC<PlatformUpdatesModalProps> = ({
  isOpen,
  onClose,
  updates,
  currentPolicyVersion,
  latestUpdateVersion,
  needsPolicyAgreement,
  currentUser,
  onAcknowledged,
  onOpenPolicyDoc,
}) => {
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<'patch' | 'policy'>('patch');

  if (!isOpen) return null;

  async function handleAcknowledge(agreeToPolicies: boolean) {
    setError(null);
    if (!currentUser) {
      try {
        window.localStorage.setItem('hoppic_dismissed_update_version', latestUpdateVersion);
      } catch {
        // ignore storage restrictions
      }
      onAcknowledged({ latestUpdateVersion });
      onClose();
      return;
    }

    setSubmitting(true);
    try {
      const res = await apiRequest<{
        user?: PrivateAccountDetails;
        latestUpdateVersion?: string;
      }>('/api/account/acknowledge-updates', {
        method: 'POST',
        body: JSON.stringify({
          version: latestUpdateVersion,
          updateIds: updates.map((u) => u.id),
          agreeToPolicies,
        }),
      });
      onAcknowledged({
        latestUpdateVersion: res.latestUpdateVersion || latestUpdateVersion,
        user: res.user || currentUser,
      });
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to save acknowledgement.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="updates-modal-title"
    >
      <div className="flex max-h-[88vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-[var(--hp-border-strong)] bg-[var(--hp-surface)] text-[var(--hp-text)] shadow-2xl">
        <div className="flex items-center justify-between gap-3 border-b border-[var(--hp-border)] px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[var(--hp-accent)]/20 text-[var(--hp-cyan)]">
              <BellRing className="h-4 w-4" />
            </div>
            <div>
              <h2 id="updates-modal-title" className="text-base font-bold">
                What&apos;s New &amp; Patch Notes
              </h2>
              <p className="text-[11px] text-[var(--hp-muted)]">
                App v{PATCH_NOTES[0]?.version || latestUpdateVersion} · Policy {currentPolicyVersion}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close updates dialog"
            className="flex h-9 w-9 items-center justify-center rounded-lg border border-[var(--hp-border)] text-[var(--hp-muted)] hover:bg-[var(--hp-surface-2)] hover:text-[var(--hp-text)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Clean underline tab switcher */}
        <div className="flex gap-5 border-b border-[var(--hp-border)] px-5">
          <button
            type="button"
            onClick={() => setActiveTab('patch')}
            className={`relative py-2.5 text-xs font-semibold transition-colors ${
              activeTab === 'patch' ? 'text-[var(--hp-text)]' : 'text-[var(--hp-muted)] hover:text-[var(--hp-text)]'
            }`}
          >
            Patch Notes ({PATCH_NOTES.length})
            {activeTab === 'patch' && (
              <span className="absolute inset-x-0 bottom-0 h-0.5 rounded-full bg-[var(--hp-accent)]" />
            )}
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('policy')}
            className={`relative py-2.5 text-xs font-semibold transition-colors ${
              activeTab === 'policy' ? 'text-[var(--hp-text)]' : 'text-[var(--hp-muted)] hover:text-[var(--hp-text)]'
            }`}
          >
            Announcements &amp; Policies ({updates.length})
            {needsPolicyAgreement && currentUser && (
              <span className="ml-1.5 inline-block h-2 w-2 rounded-full bg-amber-400" />
            )}
            {activeTab === 'policy' && (
              <span className="absolute inset-x-0 bottom-0 h-0.5 rounded-full bg-[var(--hp-accent)]" />
            )}
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {needsPolicyAgreement && currentUser && (
            <div className="rounded-xl border border-[var(--hp-cyan)]/40 bg-[var(--hp-accent)]/15 p-3.5 text-xs leading-relaxed text-[var(--hp-text)]">
              <strong className="text-[var(--hp-cyan)]">Updated Guidelines &amp; Legal Notice:</strong>{' '}
              We updated our Privacy Policy, Community Guidelines, Copyright/DMCA rules, and Youth Safety terms ({currentPolicyVersion}). Review and tap{' '}
              <strong>Agree &amp; Continue</strong> below.
            </div>
          )}

          {error && (
            <div className="rounded-lg border border-rose-400/40 bg-rose-500/15 px-3 py-2 text-xs text-rose-200">
              {error}
            </div>
          )}

          {activeTab === 'patch' ? (
            PATCH_NOTES.map((note, idx) => (
              <article
                key={note.id}
                className="rounded-xl border border-[var(--hp-border)] bg-[var(--hp-bg)] p-4 space-y-2.5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="inline-flex items-center gap-1 rounded-md bg-[var(--hp-accent)]/20 px-2 py-0.5 font-mono-nums text-[10px] font-bold text-[var(--hp-cyan)]">
                      <Sparkles className="h-2.5 w-2.5" />
                      v{note.version}
                    </span>
                    {idx === 0 && (
                      <span className="rounded-md bg-emerald-500/15 px-2 py-0.5 text-[10px] font-bold uppercase text-emerald-300">
                        Latest
                      </span>
                    )}
                  </div>
                  <span className="font-mono-nums text-[11px] text-[var(--hp-muted)]">
                    {note.releasedAt}
                  </span>
                </div>
                <h3 className="text-sm font-bold text-[var(--hp-text)]">{note.title}</h3>
                <p className="text-xs leading-relaxed text-[var(--hp-muted)]">{note.summary}</p>
                <ul className="space-y-2 pt-1 text-xs text-[var(--hp-text)]">
                  {note.changes.map((c) => (
                    <li key={`${note.id}-${c.text}`} className="flex items-start gap-2">
                      <span
                        className={`mt-0.5 shrink-0 rounded border px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wide ${CHANGE_BADGE_STYLE[c.type]}`}
                      >
                        {c.type}
                      </span>
                      <span className="leading-relaxed">{c.text}</span>
                    </li>
                  ))}
                </ul>
              </article>
            ))
          ) : updates.length === 0 ? (
            <p className="py-6 text-center text-xs text-[var(--hp-muted)]">
              No policy announcements at this time.
            </p>
          ) : (
            updates.map((upd) => (
              <article
                key={upd.id}
                className="rounded-xl border border-[var(--hp-border)] bg-[var(--hp-bg)] p-4 space-y-2.5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1 rounded bg-[var(--hp-accent)]/20 px-2 py-0.5 font-mono-nums text-[10px] font-bold text-[var(--hp-cyan)]">
                    <Sparkles className="h-2.5 w-2.5" />
                    v{upd.version}
                  </span>
                  <div className="flex items-center gap-2">
                    {upd.policyChanged && (
                      <span className="rounded border border-amber-400/40 bg-amber-500/15 px-2 py-0.5 text-[10px] font-semibold text-amber-300">
                        Policy Updated
                      </span>
                    )}
                    <span className="font-mono-nums text-[11px] text-[var(--hp-muted)]">
                      {upd.publishedAt.slice(0, 10)}
                    </span>
                  </div>
                </div>
                <h3 className="text-sm font-bold text-[var(--hp-text)]">{upd.title}</h3>
                <p className="text-xs leading-relaxed text-[var(--hp-muted)]">{upd.summary}</p>
                <ul className="space-y-1.5 pt-1 text-xs text-[var(--hp-text)]">
                  {upd.highlights.map((h) => (
                    <li key={h} className="flex items-start gap-2">
                      <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--hp-cyan)]" />
                      <span>{h}</span>
                    </li>
                  ))}
                </ul>
                {upd.affectedDocIds && upd.affectedDocIds.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 pt-2 border-t border-[var(--hp-border)]">
                    {upd.affectedDocIds.map((docId) => (
                      <button
                        key={docId}
                        type="button"
                        onClick={() => {
                          onOpenPolicyDoc(docId);
                          onClose();
                        }}
                        className="inline-flex items-center gap-1 rounded-lg border border-[var(--hp-border-strong)] bg-[var(--hp-surface)] px-2.5 py-1 text-[11px] font-medium text-[var(--hp-cyan)] hover:bg-[var(--hp-surface-2)]"
                      >
                        <FileText className="h-3 w-3" />
                        <span className="capitalize">Read {docId.replace('_', ' ')}</span>
                      </button>
                    ))}
                  </div>
                )}
              </article>
            ))
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--hp-border)] px-5 py-3.5 bg-[var(--hp-bg)]/60">
          <button
            type="button"
            onClick={() => {
              onOpenPolicyDoc('changelog');
              onClose();
            }}
            className="text-xs font-medium text-[var(--hp-muted)] hover:text-[var(--hp-text)] hover:underline"
          >
            View Full Policy Changelog
          </button>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={submitting}
              onClick={() => void handleAcknowledge(true)}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[var(--hp-accent)] px-4 text-xs font-semibold text-[var(--hp-accent-text)] hover:brightness-110 disabled:opacity-50"
            >
              <CheckCircle2 className="h-4 w-4" />
              <span>
                {submitting
                  ? 'Saving...'
                  : currentUser && needsPolicyAgreement
                  ? 'Agree to Policies & Continue'
                  : 'Got It, Mark Read'}
              </span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
