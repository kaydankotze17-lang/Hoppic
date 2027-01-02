/**
 * @file src/components/ReportCentreView.tsx
 * @description Dedicated full-page Report & Safety Centre (not a popup dialog) for submitting
 * content/user/exploit reports and tracking the status of your own submitted reports.
 */

import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Flag,
  Loader2,
  Send,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import { apiRequest } from '../lib/api';
import type { PrivateAccountDetails, ReportCategory, ReportTargetType, SafetyReportRecord } from '../shared/types';

export interface ReportPrefillTarget {
  targetType: ReportTargetType;
  targetId: string;
  targetLabel?: string;
  timestampSec?: number;
}

interface ReportCentreViewProps {
  currentUser: PrivateAccountDetails | null;
  prefill?: ReportPrefillTarget | null;
  onClearPrefill?: () => void;
  onRequireAuth: () => void;
  onBack?: () => void;
}

const CATEGORIES: Array<{ id: ReportCategory; label: string; desc: string }> = [
  { id: 'harassment', label: 'Harassment or Bullying', desc: 'Targeted abuse, hate, or intimidation' },
  { id: 'spam_abuse', label: 'Spam or XP Exploit', desc: 'Bots, fake views, or XP/streak abuse' },
  { id: 'scam_fraud', label: 'Scam or Phishing', desc: 'Deceptive links, giveaways, or credential theft' },
  { id: 'impersonation', label: 'Impersonation', desc: 'Pretending to be another creator or staff' },
  { id: 'copyright_ip', label: 'Copyright / DMCA', desc: 'Unauthorized re-upload of protected work' },
  { id: 'minor_safety', label: 'Youth Safety Concern', desc: 'Potential harm involving minors (priority)' },
  { id: 'adult_sensitive', label: 'Unmarked Adult Content', desc: 'Sensitive media outside allowed spaces' },
  { id: 'self_harm', label: 'Self-Harm / Crisis', desc: 'Immediate safety or wellbeing concern' },
  { id: 'other', label: 'Other Issue', desc: 'General safety rule violation or feedback' },
];

export const ReportCentreView: React.FC<ReportCentreViewProps> = ({
  currentUser,
  prefill,
  onClearPrefill,
  onRequireAuth,
  onBack,
}) => {
  const [targetType, setTargetType] = useState<string>(prefill?.targetType || 'video');
  const [targetId, setTargetId] = useState<string>(prefill?.targetId || '');
  const [targetLabel, setTargetLabel] = useState<string>(prefill?.targetLabel || '');
  const [category, setCategory] = useState<ReportCategory>('harassment');
  const [description, setDescription] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submittedId, setSubmittedId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [reports, setReports] = useState<SafetyReportRecord[]>([]);
  const [loadingReports, setLoadingReports] = useState(false);

  useEffect(() => {
    if (prefill) {
      setTargetType(prefill.targetType);
      setTargetId(prefill.targetId);
      setTargetLabel(prefill.targetLabel || prefill.targetId);
    }
  }, [prefill]);

  async function loadMyReports() {
    if (!currentUser) {
      setReports([]);
      return;
    }
    setLoadingReports(true);
    try {
      const res = await apiRequest<{ reports: SafetyReportRecord[] }>('/api/safety/reports');
      setReports(Array.isArray(res.reports) ? res.reports : []);
    } catch {
      setReports([]);
    } finally {
      setLoadingReports(false);
    }
  }

  useEffect(() => {
    void loadMyReports();
  }, [currentUser?.id]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!currentUser) {
      onRequireAuth();
      return;
    }
    setError(null);
    setSubmittedId(null);
    if (description.trim().length < 8) {
      setError('Please include at least 8 characters describing the issue so moderators can review fairly.');
      return;
    }
    setSubmitting(true);
    try {
      const res = await apiRequest<{ report: SafetyReportRecord }>('/api/safety/reports', {
        method: 'POST',
        body: JSON.stringify({
          targetType,
          targetId: targetId.trim() || 'general',
          targetLabel: targetLabel.trim() || targetId.trim() || `${targetType} report`,
          category,
          details: description.trim(),
          reason: description.trim(),
        }),
      });
      setSubmittedId(res.report.id);
      setDescription('');
      setTargetId('');
      setTargetLabel('');
      onClearPrefill?.();
      await loadMyReports();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to submit report right now.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="mx-auto max-w-5xl px-4 pt-5 pb-24 lg:px-8 lg:py-8 space-y-6">
      <header className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[var(--hp-border)] bg-[var(--hp-surface)] p-5">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-rose-500/20 text-rose-300">
            <ShieldAlert className="h-5 w-5" />
          </div>
          <div>
            <h1 className="font-display text-xl font-bold text-[var(--hp-text)]">
              Report &amp; Safety Centre
            </h1>
            <p className="text-xs text-[var(--hp-muted)]">
              Dedicated page to report violations, spam, or exploits and track your submitted reports privately.
            </p>
          </div>
        </div>
        {onBack && (
          <button
            type="button"
            onClick={onBack}
            className="min-h-[40px] rounded-xl border border-[var(--hp-border-strong)] px-4 text-xs font-semibold hover:bg-[var(--hp-surface-2)]"
          >
            Back to Feed
          </button>
        )}
      </header>

      {!currentUser ? (
        <div className="rounded-2xl border border-[var(--hp-border)] bg-[var(--hp-surface)] p-8 text-center">
          <Flag className="mx-auto h-10 w-10 text-rose-300" />
          <h2 className="mt-3 text-lg font-bold">Sign In to Submit a Report</h2>
          <p className="mt-1 text-xs text-[var(--hp-muted)]">
            Signing in lets our safety team prevent report spam and send you private status updates and appeal options.
          </p>
          <button
            type="button"
            onClick={onRequireAuth}
            className="mt-5 min-h-[42px] rounded-xl bg-[var(--hp-accent)] px-5 text-xs font-semibold text-[var(--hp-accent-text)] hover:opacity-90"
          >
            Sign In
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1.25fr_0.95fr]">
          {/* Submit Report Form */}
          <form
            onSubmit={(e) => void handleSubmit(e)}
            className="space-y-4 rounded-2xl border border-[var(--hp-border)] bg-[var(--hp-surface)] p-5 sm:p-6"
          >
            <h2 className="flex items-center gap-2 text-base font-bold text-[var(--hp-text)]">
              <Flag className="h-4 w-4 text-rose-300" />
              <span>File a Safety Report</span>
            </h2>

            {submittedId && (
              <div className="flex items-start gap-2.5 rounded-xl border border-emerald-400/40 bg-emerald-500/15 p-3.5 text-xs text-emerald-200">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
                <div>
                  <strong>Report received!</strong> Tracking ID:{' '}
                  <span className="font-mono-nums font-bold">{submittedId}</span>. Our moderation team will review it privately.
                </div>
              </div>
            )}

            {error && (
              <div className="flex items-start gap-2 rounded-xl border border-rose-400/40 bg-rose-500/15 p-3 text-xs text-rose-200">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="report-target-type" className="block text-xs font-semibold text-[var(--hp-text)]">
                  What are you reporting?
                </label>
                <select
                  id="report-target-type"
                  value={targetType}
                  onChange={(e) => setTargetType(e.target.value)}
                  className="mt-1.5 min-h-[42px] w-full rounded-xl border border-[var(--hp-border)] bg-[var(--hp-bg)] px-3 text-xs text-[var(--hp-text)]"
                >
                  <option value="video">Video / Clip</option>
                  <option value="livestream">Livestream</option>
                  <option value="user">User Account</option>
                  <option value="comment">Comment</option>
                  <option value="message">Direct Message</option>
                  <option value="group">Community Room</option>
                  <option value="group_message">Room Message</option>
                  <option value="bug_exploit">XP / View Exploit or Bug</option>
                </select>
              </div>
              <div>
                <label htmlFor="report-target-id" className="block text-xs font-semibold text-[var(--hp-text)]">
                  Username, Link, or Item ID
                </label>
                <input
                  id="report-target-id"
                  type="text"
                  value={targetId}
                  onChange={(e) => setTargetId(e.target.value)}
                  placeholder="e.g. @username or video ID"
                  className="mt-1.5 min-h-[42px] w-full rounded-xl border border-[var(--hp-border)] bg-[var(--hp-bg)] px-3 text-xs text-[var(--hp-text)] placeholder:text-[var(--hp-muted)]"
                />
              </div>
            </div>

            <div>
              <span className="block text-xs font-semibold text-[var(--hp-text)]">Category</span>
              <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
                {CATEGORIES.map((cat) => {
                  const active = category === cat.id;
                  return (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => setCategory(cat.id)}
                      className={`rounded-xl border px-3 py-2 text-left text-xs transition-colors ${
                        active
                          ? 'border-[var(--hp-accent)] bg-[var(--hp-surface-2)] text-[var(--hp-text)]'
                          : 'border-[var(--hp-border)] bg-[var(--hp-bg)] text-[var(--hp-muted)] hover:text-[var(--hp-text)]'
                      }`}
                    >
                      <div className="font-semibold text-[var(--hp-text)]">{cat.label}</div>
                      <div className="text-[10px] opacity-80">{cat.desc}</div>
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <label htmlFor="report-details" className="block text-xs font-semibold text-[var(--hp-text)]">
                Details for Moderators
              </label>
              <textarea
                id="report-details"
                rows={4}
                required
                minLength={8}
                maxLength={1200}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Explain what happened clearly so our team can take fair action..."
                className="mt-1.5 w-full rounded-xl border border-[var(--hp-border)] bg-[var(--hp-bg)] p-3 text-xs text-[var(--hp-text)] placeholder:text-[var(--hp-muted)]"
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-rose-500 px-5 text-xs font-bold text-white hover:bg-rose-400 disabled:opacity-50"
            >
              <Send className="h-4 w-4" />
              <span>{submitting ? 'Submitting...' : 'Submit Private Report'}</span>
            </button>
          </form>

          {/* My Submitted Reports */}
          <section className="rounded-2xl border border-[var(--hp-border)] bg-[var(--hp-surface)] p-5 sm:p-6 space-y-4">
            <h2 className="flex items-center gap-2 text-base font-bold text-[var(--hp-text)]">
              <ShieldCheck className="h-4 w-4 text-[var(--hp-text)]" />
              <span>My Submitted Reports ({reports.length})</span>
            </h2>

            {loadingReports ? (
              <div className="flex items-center justify-center py-8 text-xs text-[var(--hp-muted)]">
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                <span>Loading your reports...</span>
              </div>
            ) : reports.length === 0 ? (
              <div className="rounded-xl border border-[var(--hp-border)] bg-[var(--hp-bg)] p-6 text-center text-xs text-[var(--hp-muted)]">
                You haven&apos;t submitted any reports yet.
              </div>
            ) : (
              <div className="space-y-2.5 max-h-[520px] overflow-y-auto pr-1">
                {reports.map((r) => (
                  <article
                    key={r.id}
                    className="rounded-xl border border-[var(--hp-border)] bg-[var(--hp-bg)] p-3.5 text-xs space-y-1.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono-nums font-semibold text-[var(--hp-text)]">{r.id}</span>
                      <span className="inline-flex items-center gap-1 rounded bg-[var(--hp-surface-2)] px-2 py-0.5 text-[10px] font-semibold uppercase text-[var(--hp-muted)]">
                        <Clock className="h-2.5 w-2.5" />
                        {r.status}
                      </span>
                    </div>
                    <div className="font-semibold text-[var(--hp-text)] capitalize">
                      {r.category.replace('_', ' ')} · {r.targetType}
                    </div>
                    <p className="text-[var(--hp-muted)] line-clamp-2">{r.details || r.targetLabel}</p>
                    <div className="font-mono-nums text-[10px] text-[var(--hp-muted)]">
                      {r.createdAt.slice(0, 10)}
                    </div>
                  </article>
                ))}
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
};
