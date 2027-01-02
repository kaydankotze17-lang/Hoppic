/**
 * @file src/components/SearchRestrictedCard.tsx
 * @description Non-shaming, calm notice displayed when a search query is restricted by HopPic Search Safety.
 * Includes the 4 required action buttons and an inline false-positive review form.
 */

import React, { useState } from 'react';
import { apiRequest } from '../lib/api';

export interface SearchRestrictedCardProps {
  query: string;
  category: string | null;
  reason: string;
  onFindSupport: () => void;
  onReturnHome: () => void;
}

export const SearchRestrictedCard: React.FC<SearchRestrictedCardProps> = ({
  query,
  category,
  reason,
  onFindSupport,
  onReturnHome,
}) => {
  const [showWhy, setShowWhy] = useState(false);
  const [showReportForm, setShowReportForm] = useState(false);
  const [explanation, setExplanation] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [reportResult, setReportResult] = useState<string | null>(null);
  const [reportError, setReportError] = useState<string | null>(null);

  const handleSubmitReport = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setReportError(null);
    try {
      await apiRequest('/api/search-safety/report', {
        method: 'POST',
        body: JSON.stringify({
          category: category || 'unknown',
          query,
          explanation,
        }),
      });
      setReportResult('Thank you. Your feedback has been sent to the Safety Review team.');
      setShowReportForm(false);
      setExplanation('');
    } catch (err) {
      setReportError(err instanceof Error ? err.message : 'Unable to send report.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto my-6 max-w-2xl hp-panel-surface rounded-2xl border border-[var(--hp-border-strong)] p-6 sm:p-8">
      <h2 className="font-display text-xl font-semibold text-[var(--hp-text)]">
        This search has been restricted.
      </h2>
      <p className="mt-2 text-sm leading-relaxed text-[var(--hp-muted)]">
        No results or previews are shown for this search to keep the HopPic community safe.
      </p>

      {showWhy && (
        <div className="mt-4 rounded-xl border border-[var(--hp-border)] bg-[var(--hp-surface-2)] p-4 text-sm text-[var(--hp-text)]">
          <div className="font-medium">Why this restriction applies</div>
          <p className="mt-1 text-xs leading-relaxed text-[var(--hp-muted)]">
            {reason || 'This phrase matched HopPic’s Search Safety filters protecting minors, privacy, and personal safety.'}
          </p>
        </div>
      )}

      {reportResult && (
        <div className="mt-4 rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-4 py-3 text-xs text-emerald-300">
          {reportResult}
        </div>
      )}

      <div className="mt-5 flex flex-wrap gap-2.5">
        <button
          type="button"
          onClick={() => setShowWhy((prev) => !prev)}
          className="min-h-[44px] rounded-xl border border-[var(--hp-border-strong)] px-4 py-2 text-sm font-medium text-[var(--hp-text)] hover:bg-[var(--hp-surface-2)] whitespace-nowrap"
        >
          Why was this blocked?
        </button>
        <button
          type="button"
          onClick={onFindSupport}
          className="min-h-[44px] rounded-xl bg-[var(--hp-brand)] px-4 py-2 text-sm font-medium text-[var(--hp-accent-text)] hover:opacity-90 whitespace-nowrap"
        >
          Find Support
        </button>
        <button
          type="button"
          onClick={onReturnHome}
          className="min-h-[44px] rounded-xl border border-[var(--hp-border-strong)] px-4 py-2 text-sm font-medium text-[var(--hp-text)] hover:bg-[var(--hp-surface-2)] whitespace-nowrap"
        >
          Return to HopPic
        </button>
        <button
          type="button"
          onClick={() => setShowReportForm((prev) => !prev)}
          className="min-h-[44px] rounded-xl border border-[var(--hp-border)] px-4 py-2 text-sm font-medium text-[var(--hp-muted)] hover:text-[var(--hp-text)] whitespace-nowrap"
        >
          Report an incorrect restriction
        </button>
      </div>

      {showReportForm && (
        <form onSubmit={handleSubmitReport} className="mt-5 space-y-3 border-t border-[var(--hp-border)] pt-4">
          <label className="block text-xs font-medium text-[var(--hp-muted)]">
            Tell our Safety team why this query is educational, news-related, or harmless
          </label>
          <textarea
            value={explanation}
            onChange={(e) => setExplanation(e.target.value)}
            required
            minLength={10}
            rows={3}
            placeholder="Share brief context (minimum 10 characters)..."
            className="w-full rounded-xl border border-[var(--hp-border-strong)] bg-[var(--hp-bg)] px-3.5 py-2.5 text-sm text-[var(--hp-text)]"
          />
          {reportError && <p className="text-xs text-[var(--hp-danger-text)]">{reportError}</p>}
          <button
            type="submit"
            disabled={submitting}
            className="min-h-[44px] rounded-xl bg-[var(--hp-brand)] px-4 py-2 text-sm font-medium text-[var(--hp-accent-text)] hover:opacity-90 disabled:opacity-60"
          >
            {submitting ? 'Sending...' : 'Send Review Request'}
          </button>
        </form>
      )}
    </div>
  );
};
