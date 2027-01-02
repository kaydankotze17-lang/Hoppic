/**
 * @file src/components/AccountStandingView.tsx
 * @description User-facing Account Standing dashboard showing warnings, active restrictions,
 * historical enforcement decisions, policy explanations, and an appeal submission/status workflow.
 */

import React, { useCallback, useEffect, useState } from 'react';
import { apiRequest } from '../lib/api';
import type { EnforcementAppealStatus, EnforcementActionType } from '../shared/types';

interface StandingDecisionItem {
  id: string;
  userId: string;
  username: string;
  actionType: EnforcementActionType;
  reason: string;
  policySection: string;
  targetVideoId: string | null;
  evidenceNote: string;
  expiresAt: string | null;
  appealStatus: EnforcementAppealStatus;
  appealReason: string | null;
  appealOutcomeNote: string | null;
  appealSubmittedAt: string | null;
  appealResolvedAt: string | null;
  createdAt: string;
}

interface StandingPayload {
  accountState: 'normal' | 'limited' | 'suspended';
  restrictionReason: string | null;
  restrictionExpiresAt: string | null;
  activeWarningsCount: number;
  decisions: StandingDecisionItem[];
}

export interface AccountStandingViewProps {
  isSignedIn: boolean;
  onRequireAuth: () => void;
  onOpenEnforcementPolicy: () => void;
}

export const AccountStandingView: React.FC<AccountStandingViewProps> = ({
  isSignedIn,
  onRequireAuth,
  onOpenEnforcementPolicy,
}) => {
  const [data, setData] = useState<StandingPayload | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [appealTargetId, setAppealTargetId] = useState<string | null>(null);
  const [appealText, setAppealText] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  const loadStanding = useCallback(async () => {
    if (!isSignedIn) return;
    setLoading(true);
    setError(null);
    try {
      const res = await apiRequest<StandingPayload>('/api/account/standing');
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load account standing.');
    } finally {
      setLoading(false);
    }
  }, [isSignedIn]);

  useEffect(() => {
    void loadStanding();
  }, [loadStanding]);

  const handleSubmitAppeal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!appealTargetId) return;
    setSubmitting(true);
    setFeedback(null);
    setError(null);
    try {
      await apiRequest('/api/account/standing/appeals', {
        method: 'POST',
        body: JSON.stringify({ decisionId: appealTargetId, appealReason: appealText }),
      });
      setAppealTargetId(null);
      setAppealText('');
      setFeedback('Your appeal has been submitted for independent staff review.');
      await loadStanding();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to submit appeal.');
    } finally {
      setSubmitting(false);
    }
  };

  if (!isSignedIn) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-10">
        <div className="hp-panel-surface rounded-2xl border border-[var(--hp-border)] p-8 text-center">
          <h1 className="font-display text-2xl font-semibold text-[var(--hp-text)]">Account Standing</h1>
          <p className="mt-2 text-sm text-[var(--hp-muted)]">
            Sign in to view warnings, active restrictions, enforcement history, and submit appeals.
          </p>
          <button
            type="button"
            onClick={onRequireAuth}
            className="mt-5 min-h-[44px] rounded-xl bg-[var(--hp-brand)] px-5 py-2.5 text-sm font-medium text-[var(--hp-accent-text)] hover:opacity-90"
          >
            Sign in to View Standing
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-4xl px-4 py-6 sm:px-6">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4 border-b border-[var(--hp-border)] pb-4">
        <div>
          <h1 className="font-display text-2xl font-semibold text-[var(--hp-text)]">Account Standing</h1>
          <p className="mt-1 text-sm text-[var(--hp-muted)]">
            Transparent record of warnings, account restrictions, policy context, and appeal outcomes.
          </p>
        </div>
        <button
          type="button"
          onClick={onOpenEnforcementPolicy}
          className="min-h-[44px] rounded-xl border border-[var(--hp-border-strong)] px-4 py-2 text-sm font-medium text-[var(--hp-text)] hover:bg-[var(--hp-surface-2)] whitespace-nowrap"
        >
          Enforcement Policy
        </button>
      </div>

      {feedback && (
        <div className="mb-4 rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-300">
          {feedback}
        </div>
      )}
      {error && (
        <div className="mb-4 rounded-xl border border-[var(--hp-danger-border)] bg-[var(--hp-danger-bg)] px-4 py-3 text-sm text-[var(--hp-danger-text)]">
          {error}
        </div>
      )}

      {loading && !data ? (
        <div className="hp-panel-surface rounded-2xl border border-[var(--hp-border)] p-8 text-sm text-[var(--hp-muted)]">
          Loading standing records...
        </div>
      ) : data ? (
        <div className="space-y-6">
          {/* Status Summary Strip */}
          <section className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="hp-panel-surface rounded-2xl border border-[var(--hp-border)] p-5">
              <div className="text-xs font-medium text-[var(--hp-muted)]">Current Account State</div>
              <div className="mt-1 text-xl font-semibold capitalize text-[var(--hp-text)]">
                {data.accountState === 'normal' ? 'Good Standing' : data.accountState}
              </div>
              {data.restrictionReason && (
                <p className="mt-1 text-xs text-[var(--hp-warn-text)]">{data.restrictionReason}</p>
              )}
            </div>
            <div className="hp-panel-surface rounded-2xl border border-[var(--hp-border)] p-5">
              <div className="text-xs font-medium text-[var(--hp-muted)]">Active Warnings</div>
              <div className="mt-1 font-mono-nums text-xl font-semibold text-[var(--hp-text)]">
                {data.activeWarningsCount}
              </div>
              <p className="mt-1 text-xs text-[var(--hp-muted)]">Warnings without overturned appeal</p>
            </div>
            <div className="hp-panel-surface rounded-2xl border border-[var(--hp-border)] p-5">
              <div className="text-xs font-medium text-[var(--hp-muted)]">Pending Appeals</div>
              <div className="mt-1 font-mono-nums text-xl font-semibold text-[var(--hp-text)]">
                {data.decisions.filter((d) => d.appealStatus === 'pending').length}
              </div>
              <p className="mt-1 text-xs text-[var(--hp-muted)]">Reviewed by an independent staff member</p>
            </div>
          </section>

          {/* Decision History */}
          <section className="hp-panel-surface rounded-2xl border border-[var(--hp-border)] p-6">
            <h2 className="text-lg font-semibold text-[var(--hp-text)]">Enforcement Decisions & Appeals</h2>
            {data.decisions.length === 0 ? (
              <p className="mt-4 text-sm text-[var(--hp-muted)]">
                Your account has zero warnings, content removals, or restrictions on record.
              </p>
            ) : (
              <div className="mt-4 divide-y divide-[var(--hp-border)]">
                {data.decisions.map((decision) => (
                  <div key={decision.id} className="py-5 first:pt-2 last:pb-0">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2 text-sm">
                        <span className="font-semibold capitalize text-[var(--hp-text)]">
                          {decision.actionType.replace('_', ' ')}
                        </span>
                        <span aria-hidden="true" className="text-[var(--hp-muted)]">·</span>
                        <span className="text-[var(--hp-muted)]">{decision.policySection}</span>
                        <span aria-hidden="true" className="text-[var(--hp-muted)]">·</span>
                        <span className="tabular-nums text-xs text-[var(--hp-muted)]">
                          {new Date(decision.createdAt).toLocaleDateString()}
                        </span>
                      </div>
                      <span className="text-xs font-medium capitalize text-[var(--hp-muted)]">
                        Appeal: {decision.appealStatus}
                      </span>
                    </div>

                    <p className="mt-2 text-sm text-[var(--hp-text)]">{decision.reason}</p>
                    {decision.evidenceNote && (
                      <p className="mt-1 text-xs text-[var(--hp-muted)]">
                        Context: {decision.evidenceNote}
                      </p>
                    )}

                    {decision.appealOutcomeNote && (
                      <div className="mt-3 rounded-xl border border-[var(--hp-border)] bg-[var(--hp-surface-2)] px-4 py-3 text-xs text-[var(--hp-text)]">
                        <span className="font-semibold">Appeal Outcome:</span> {decision.appealOutcomeNote}
                      </div>
                    )}

                    {decision.appealStatus === 'none' && (
                      <div className="mt-3">
                        {appealTargetId === decision.id ? (
                          <form onSubmit={handleSubmitAppeal} className="mt-2 space-y-3">
                            <label className="block text-xs font-medium text-[var(--hp-muted)]">
                              Explain why you believe this decision should be reviewed or overturned
                            </label>
                            <textarea
                              value={appealText}
                              onChange={(e) => setAppealText(e.target.value)}
                              rows={3}
                              required
                              minLength={15}
                              placeholder="Provide factual context or clarify misunderstandings (minimum 15 characters)..."
                              className="w-full rounded-xl border border-[var(--hp-border-strong)] bg-[var(--hp-bg)] px-3.5 py-2.5 text-sm text-[var(--hp-text)]"
                            />
                            <div className="flex flex-wrap gap-2">
                              <button
                                type="submit"
                                disabled={submitting}
                                className="min-h-[44px] rounded-xl bg-[var(--hp-brand)] px-4 py-2 text-sm font-medium text-[var(--hp-accent-text)] hover:opacity-90 disabled:opacity-60"
                              >
                                {submitting ? 'Submitting...' : 'Submit Appeal'}
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setAppealTargetId(null);
                                  setAppealText('');
                                }}
                                className="min-h-[44px] rounded-xl border border-[var(--hp-border-strong)] px-4 py-2 text-sm text-[var(--hp-muted)] hover:text-[var(--hp-text)]"
                              >
                                Cancel
                              </button>
                            </div>
                          </form>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setAppealTargetId(decision.id)}
                            className="min-h-[44px] rounded-xl border border-[var(--hp-border-strong)] px-4 py-2 text-xs font-medium text-[var(--hp-text)] hover:bg-[var(--hp-surface-2)]"
                          >
                            Submit Appeal
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      ) : null}
    </div>
  );
};
