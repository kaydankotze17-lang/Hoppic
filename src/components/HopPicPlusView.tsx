/**
 * @file src/components/HopPicPlusView.tsx
 * @description HopPic Plus overview, Free vs Plus comparison matrix, and server-verified checkout workflow.
 */

import React, { useCallback, useEffect, useState } from 'react';
import { apiRequest } from '../lib/api';
import { HOPPIC_PLUS_COMPARISON, PLUS_PLAN_PRICING } from '../shared/platformEngines';
import type { PlusPlanId, PrivateAccountDetails } from '../shared/types';

export interface HopPicPlusViewProps {
  currentUser: PrivateAccountDetails | null;
  onUserUpdated: (user: PrivateAccountDetails) => void;
  onRequireAuth: () => void;
  onOpenAppearance: () => void;
}

export const HopPicPlusView: React.FC<HopPicPlusViewProps> = ({
  currentUser,
  onUserUpdated,
  onRequireAuth,
  onOpenAppearance,
}) => {
  const [selectedPlan, setSelectedPlan] = useState<Exclude<PlusPlanId, 'free'>>('plus_monthly');
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pendingSession, setPendingSession] = useState<{
    sessionId: string;
    idempotencyKey: string;
    previewSignature?: string;
    checkoutUrl: string | null;
  } | null>(null);

  const refreshStatus = useCallback(async () => {
    try {
      await apiRequest('/api/plus/status');
    } catch {
      // ignore passive check
    }
  }, []);

  useEffect(() => {
    void refreshStatus();
  }, [refreshStatus]);

  const handleStartCheckout = async () => {
    if (!currentUser) {
      onRequireAuth();
      return;
    }
    setLoading(true);
    setError(null);
    setMessage(null);
    try {
      const res = await apiRequest<{
        sessionId: string;
        idempotencyKey: string;
        checkoutUrl: string | null;
        previewSignature?: string;
      }>('/api/plus/checkout', {
        method: 'POST',
        body: JSON.stringify({ planId: selectedPlan }),
      });
      setPendingSession(res);
      setMessage('Checkout session initialized on server. Entitlement activates only after server webhook verification.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to start checkout.');
    } finally {
      setLoading(false);
    }
  };

  const handleCompletePreviewVerification = async () => {
    if (!pendingSession?.previewSignature) return;
    setLoading(true);
    setError(null);
    try {
      const res = await apiRequest<{ ok: boolean; user: PrivateAccountDetails }>('/api/plus/webhook', {
        method: 'POST',
        body: JSON.stringify({
          sessionId: pendingSession.sessionId,
          idempotencyKey: pendingSession.idempotencyKey,
          signature: pendingSession.previewSignature,
        }),
      });
      if (res.user) onUserUpdated(res.user);
      setPendingSession(null);
      setMessage('HopPic Plus activated via HMAC-signed webhook verification.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Webhook verification failed.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="mx-auto w-full max-w-5xl px-4 py-6 sm:px-6">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4 border-b border-[var(--hp-border)] pb-4">
        <div>
          <h1 className="font-display text-2xl font-semibold text-[var(--hp-text)]">HopPic Plus</h1>
          <p className="mt-1 text-sm text-[var(--hp-muted)]">
            Expanded creative customization, saved discovery mixes, and creator analytics — with zero organic ranking bias.
          </p>
        </div>
        {currentUser?.isPlus && (
          <button
            type="button"
            onClick={onOpenAppearance}
            className="min-h-[44px] rounded-xl bg-[var(--hp-brand)] px-4 py-2 text-sm font-medium text-white hover:opacity-90"
          >
            Open Appearance Studio
          </button>
        )}
      </div>

      {message && (
        <div className="mb-4 rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-300">
          {message}
        </div>
      )}
      {error && (
        <div className="mb-4 rounded-xl border border-[var(--hp-danger-border)] bg-[var(--hp-danger-bg)] px-4 py-3 text-sm text-[var(--hp-danger-text)]">
          {error}
        </div>
      )}

      {/* Plan Selection */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        {(['plus_monthly', 'plus_annual'] as const).map((planId) => {
          const plan = PLUS_PLAN_PRICING[planId];
          const active = selectedPlan === planId;
          return (
            <button
              key={planId}
              type="button"
              onClick={() => setSelectedPlan(planId)}
              className={`hp-panel-surface flex flex-col items-start rounded-2xl border p-6 text-left transition-colors ${
                active
                  ? 'border-[var(--hp-brand)] bg-[var(--hp-surface-2)]'
                  : 'border-[var(--hp-border)] hover:border-[var(--hp-border-strong)]'
              }`}
            >
              <div className="text-sm font-semibold text-[var(--hp-text)]">{plan.label}</div>
              <div className="mt-2 font-mono-nums text-2xl font-bold text-[var(--hp-brand)]">
                {plan.intervalLabel}
              </div>
              <p className="mt-2 text-xs text-[var(--hp-muted)]">
                Unlocks custom gradients, 8 saved themes, spotlight profile layouts, expanded library collections, and discovery profiles.
              </p>
            </button>
          );
        })}
      </section>

      <div className="mt-5 flex flex-wrap items-center gap-3">
        {currentUser?.isPlus ? (
          <div className="rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-4 py-2.5 text-sm text-emerald-300">
            HopPic Plus is active on @{currentUser.username} ({currentUser.plusPlan}).
          </div>
        ) : (
          <button
            type="button"
            disabled={loading}
            onClick={() => void handleStartCheckout()}
            className="min-h-[44px] rounded-xl bg-[var(--hp-brand)] px-6 py-2.5 text-sm font-medium text-white hover:opacity-90 disabled:opacity-60"
          >
            {loading ? 'Preparing Checkout...' : `Continue with ${PLUS_PLAN_PRICING[selectedPlan].label}`}
          </button>
        )}

        {pendingSession && pendingSession.previewSignature && !currentUser?.isPlus && (
          <button
            type="button"
            disabled={loading}
            onClick={() => void handleCompletePreviewVerification()}
            className="min-h-[44px] rounded-xl border border-[var(--hp-brand)] px-5 py-2 text-sm font-medium text-[var(--hp-brand)] hover:bg-[var(--hp-brand-soft)]"
          >
            Verify Signed Checkout Webhook
          </button>
        )}
        {pendingSession?.checkoutUrl && (
          <a
            href={pendingSession.checkoutUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="min-h-[44px] inline-flex items-center rounded-xl border border-[var(--hp-border-strong)] px-4 py-2 text-sm font-medium text-[var(--hp-text)]"
          >
            Open External Payment Checkout
          </a>
        )}
      </div>

      {/* Free vs Plus Comparison Table */}
      <section className="mt-8 hp-panel-surface overflow-hidden rounded-2xl border border-[var(--hp-border)]">
        <div className="border-b border-[var(--hp-border)] px-6 py-4">
          <h2 className="text-lg font-semibold text-[var(--hp-text)]">Free vs HopPic Plus Comparison</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-[var(--hp-border)] text-xs text-[var(--hp-muted)]">
                <th className="px-6 py-3 font-medium">Capability</th>
                <th className="px-6 py-3 font-medium">HopPic Free</th>
                <th className="px-6 py-3 font-medium">HopPic Plus</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--hp-border)]">
              {HOPPIC_PLUS_COMPARISON.map((row) => (
                <tr key={row.feature}>
                  <td className="px-6 py-4 align-top">
                    <div className="font-medium text-[var(--hp-text)]">{row.feature}</div>
                    <div className="mt-0.5 text-xs text-[var(--hp-muted)]">{row.note}</div>
                  </td>
                  <td className="px-6 py-4 align-top text-[var(--hp-muted)]">{row.freeTier}</td>
                  <td className="px-6 py-4 align-top font-medium text-[var(--hp-text)]">{row.plusTier}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};
