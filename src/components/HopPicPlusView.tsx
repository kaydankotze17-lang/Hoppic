/**
 * @file src/components/HopPicPlusView.tsx
 * @description HopPic Plus overview, No-Credit-Card & standard External Storage Sponsorship Packs
 * (Bunny.net Storage, Cloudinary, Supabase, Backblaze B2, Cloudflare R2),
 * and multi-rail Secure HopPic Payment Window (PayPal, Paystack EFT/Bank, Ko-fi, Stripe, HMAC preview).
 */

import React, { useCallback, useEffect, useState } from 'react';
import {
  CheckCircle2,
  Cloud,
  Copy,
  CreditCard,
  Database,
  ExternalLink,
  HardDrive,
  Lock,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Wallet,
  X,
} from 'lucide-react';
import { apiRequest } from '../lib/api';
import { HOPPIC_PLUS_COMPARISON, PLUS_PLAN_PRICING } from '../shared/platformEngines';
import {
  EXTERNAL_STORAGE_BENCHMARKS,
  STORAGE_CONTRIBUTION_PACKS,
} from '../shared/storage';
import type {
  ExternalStorageProviderBenchmark,
  PlusPlanId,
  PrivateAccountDetails,
  StorageContributionPack,
  StoragePaymentRail,
} from '../shared/types';

export interface HopPicPlusViewProps {
  currentUser: PrivateAccountDetails | null;
  onUserUpdated: (user: PrivateAccountDetails) => void;
  onRequireAuth: () => void;
  onOpenAppearance: () => void;
}

type ActiveBillingRail = Exclude<StoragePaymentRail, 'auto'>;

interface StoragePacksResponse {
  packs: StorageContributionPack[];
  benchmarks: ExternalStorageProviderBenchmark[];
  platformPool: {
    quotaBytes: number;
    usedBytes: number;
    communityFundedBytes: number;
    contributionsCount: number;
  };
  billing: {
    paypalEnabled: boolean;
    paystackEnabled: boolean;
    paystackCurrency: string;
    kofiEnabled: boolean;
    kofiPageUrl: string | null;
    stripeEnabled: boolean;
    stripeWebhookConfigured: boolean;
    externalCheckoutConfigured: boolean;
    enabledRails: Array<'paypal' | 'paystack' | 'kofi' | 'stripe' | 'external_checkout'>;
    previewMode: boolean;
  };
  recentContributions: Array<{
    id: string;
    username: string;
    packName: string;
    platformStorageBytes: number;
    verifiedAt: string | null;
  }>;
}

function formatGb(bytes: number): string {
  const gb = bytes / (1024 * 1024 * 1024);
  if (gb >= 1000) return `${(gb / 1000).toFixed(2)} TB`;
  if (gb >= 1) return `${gb.toFixed(1)} GB`;
  return `${Math.round(bytes / (1024 * 1024))} MB`;
}

function formatUsd(cents: number): string {
  return `$${(cents / 100).toFixed(2)}`;
}

function railDisplayLabel(rail: string, paystackCurrency = 'USD'): string {
  if (rail === 'paypal') return 'PayPal (No Card Needed)';
  if (rail === 'paystack') return `Paystack Bank / EFT (${paystackCurrency})`;
  if (rail === 'kofi') return 'Ko-fi Creator Support';
  if (rail === 'stripe') return 'Stripe Card Checkout';
  if (rail === 'external_checkout') return 'External Payment Checkout';
  return 'Signed Preview Webhook';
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

  // Storage Sponsorship Payment Window state
  const [packsData, setPacksData] = useState<StoragePacksResponse | null>(null);
  const [selectedPackId, setSelectedPackId] = useState<StorageContributionPack['id']>('pack_bunny_100gb');
  const [selectedRail, setSelectedRail] = useState<StoragePaymentRail>('auto');
  const [paymentWindowOpen, setPaymentWindowOpen] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);
  const [storagePendingTx, setStoragePendingTx] = useState<{
    contributionId: string;
    sessionId: string;
    idempotencyKey: string;
    pack: StorageContributionPack;
    billingMode: ActiveBillingRail;
    checkoutUrl: string | null;
    kofiClaimCode?: string | null;
    paystackCurrency?: string | null;
    paystackExpectedMinor?: number | null;
    previewSignature?: string;
  } | null>(null);
  const [storageCheckoutBusy, setStorageCheckoutBusy] = useState(false);

  const loadStoragePacks = useCallback(async () => {
    try {
      const res = await apiRequest<StoragePacksResponse>('/api/storage/packs');
      setPacksData(res);
    } catch {
      // fallback to bundled pack definitions
    }
  }, []);

  const refreshStatus = useCallback(async () => {
    try {
      await apiRequest('/api/plus/status');
    } catch {
      // ignore passive check
    }
  }, []);

  useEffect(() => {
    void refreshStatus();
    void loadStoragePacks();
  }, [refreshStatus, loadStoragePacks]);

  // Verify returning Stripe / PayPal / Paystack Checkout sessions securely via server-to-server lookup
  useEffect(() => {
    if (!currentUser || typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const stripeSessionId = params.get('storage_session_id');
    const paypalOrderId = params.has('paypal_storage_order') ? params.get('token') : null;
    const paystackRef = params.get('paystack_ref') || params.get('reference') || params.get('trxref');
    const cancelled = params.get('storage_cancelled');

    const cleanReturnParams = () => {
      const cleanUrl = new URL(window.location.href);
      for (const k of [
        'storage_session_id',
        'storage_cancelled',
        'paypal_storage_order',
        'token',
        'PayerID',
        'paystack_ref',
        'reference',
        'trxref',
      ]) {
        cleanUrl.searchParams.delete(k);
      }
      window.history.replaceState({}, '', cleanUrl.toString());
    };

    if (cancelled === '1') {
      setError('Storage checkout was cancelled before payment completed.');
      cleanReturnParams();
      return;
    }

    if (!stripeSessionId && !paypalOrderId && !paystackRef) return;

    let active = true;
    setStorageCheckoutBusy(true);
    apiRequest<{ ok: boolean; user?: PrivateAccountDetails }>('/api/storage/verify-session', {
      method: 'POST',
      body: JSON.stringify(
        stripeSessionId
          ? { stripeSessionId }
          : paypalOrderId
          ? { paypalOrderId }
          : { paystackReference: paystackRef },
      ),
    })
      .then((res) => {
        if (!active) return;
        if (res.user) onUserUpdated(res.user);
        setMessage('Payment verified! Platform storage pool expanded and HopPic Plus activated.');
        void loadStoragePacks();
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : 'Could not verify payment session.');
      })
      .finally(() => {
        if (!active) return;
        setStorageCheckoutBusy(false);
        cleanReturnParams();
      });
    return () => {
      active = false;
    };
  }, [currentUser, onUserUpdated, loadStoragePacks]);

  const packs = packsData?.packs || STORAGE_CONTRIBUTION_PACKS;
  const benchmarks = packsData?.benchmarks || EXTERNAL_STORAGE_BENCHMARKS;
  const activePack = packs.find((p) => p.id === selectedPackId) || packs[0];
  const enabledRails = packsData?.billing.enabledRails || [];

  const handleOpenStoragePaymentWindow = async (
    pack: StorageContributionPack,
    railOverride?: StoragePaymentRail,
  ) => {
    if (!currentUser) {
      onRequireAuth();
      return;
    }
    const rail = railOverride || selectedRail;
    setSelectedPackId(pack.id);
    setError(null);
    setMessage(null);
    setCopiedCode(false);
    setStorageCheckoutBusy(true);
    try {
      const res = await apiRequest<{
        contributionId: string;
        sessionId: string;
        idempotencyKey: string;
        billingMode: ActiveBillingRail;
        checkoutUrl: string | null;
        kofiClaimCode?: string | null;
        paystackCurrency?: string | null;
        paystackExpectedMinor?: number | null;
        previewSignature?: string;
      }>('/api/storage/checkout', {
        method: 'POST',
        body: JSON.stringify({ packId: pack.id, paymentRail: rail }),
      });
      setStoragePendingTx({
        contributionId: res.contributionId,
        sessionId: res.sessionId,
        idempotencyKey: res.idempotencyKey,
        pack,
        billingMode: res.billingMode,
        checkoutUrl: res.checkoutUrl,
        kofiClaimCode: res.kofiClaimCode,
        paystackCurrency: res.paystackCurrency,
        paystackExpectedMinor: res.paystackExpectedMinor,
        previewSignature: res.previewSignature,
      });
      setPaymentWindowOpen(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to initialize storage payment window.');
    } finally {
      setStorageCheckoutBusy(false);
    }
  };

  const handleVerifyStoragePreviewWebhook = async () => {
    if (!storagePendingTx?.previewSignature) return;
    setStorageCheckoutBusy(true);
    setError(null);
    try {
      const res = await apiRequest<{ ok: boolean; user?: PrivateAccountDetails }>('/api/storage/webhook', {
        method: 'POST',
        body: JSON.stringify({
          sessionId: storagePendingTx.sessionId,
          idempotencyKey: storagePendingTx.idempotencyKey,
          signature: storagePendingTx.previewSignature,
        }),
      });
      if (res.user) onUserUpdated(res.user);
      setMessage(
        `Verified! +${storagePendingTx.pack.platformStorageGb} GB added to HopPic's central pool, +${storagePendingTx.pack.personalBonusGb} GB added to your creator quota, and +${storagePendingTx.pack.plusDays} days HopPic Plus activated.`,
      );
      setPaymentWindowOpen(false);
      setStoragePendingTx(null);
      await loadStoragePacks();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Storage webhook verification failed.');
    } finally {
      setStorageCheckoutBusy(false);
    }
  };

  const handlePollContributionStatus = async () => {
    if (!storagePendingTx) return;
    setStorageCheckoutBusy(true);
    setError(null);
    try {
      const res = await apiRequest<{ ok: boolean; user?: PrivateAccountDetails }>('/api/storage/verify-session', {
        method: 'POST',
        body: JSON.stringify({ contributionId: storagePendingTx.contributionId }),
      });
      if (res.user) onUserUpdated(res.user);
      setMessage(
        `Verified! +${storagePendingTx.pack.platformStorageGb} GB added to HopPic's central pool and +${storagePendingTx.pack.plusDays} days HopPic Plus activated.`,
      );
      setPaymentWindowOpen(false);
      setStoragePendingTx(null);
      await loadStoragePacks();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Still awaiting payment webhook confirmation.');
    } finally {
      setStorageCheckoutBusy(false);
    }
  };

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

  const poolQuota = packsData?.platformPool.quotaBytes || 1024 * 1024 * 1024;
  const poolUsed = packsData?.platformPool.usedBytes || 0;
  const poolPct = poolQuota > 0 ? Math.min(100, Math.round((poolUsed / poolQuota) * 100)) : 0;

  return (
    <div className="mx-auto w-full max-w-5xl px-4 py-6 sm:px-6">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4 border-b border-[var(--hp-border)] pb-4">
        <div>
          <h1 className="font-display text-2xl font-semibold text-[var(--hp-text)]">
            HopPic Plus &amp; Platform Storage Pool
          </h1>
          <p className="mt-1 text-sm text-[var(--hp-muted)]">
            Sponsor real external object storage capacity (with No-Credit-Card providers like Bunny.net) and unlock HopPic Plus + bonus creator upload quota.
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
        <div className="mb-4 flex items-center gap-2 rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-300">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{message}</span>
        </div>
      )}
      {error && (
        <div className="mb-4 rounded-xl border border-[var(--hp-danger-border)] bg-[var(--hp-danger-bg)] px-4 py-3 text-sm text-[var(--hp-danger-text)]">
          {error}
        </div>
      )}

      {/* PLATFORM STORAGE POOL + NO-CREDIT-CARD EXTERNAL PROVIDER BENCHMARKS */}
      <section className="mb-8 rounded-2xl border border-[var(--hp-border)] bg-[var(--hp-surface)] p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-[var(--hp-brand)]">
              <Database className="h-3.5 w-3.5" />
              <span>Fund HopPic Storage &amp; Get HopPic Plus</span>
            </div>
            <h2 className="mt-1 text-lg font-semibold text-[var(--hp-text)]">
              Buy Storage Capacity for HopPic&apos;s Central Pool
            </h2>
            <p className="mt-1 max-w-2xl text-xs text-[var(--hp-muted)]">
              No credit card required to run HopPic storage: use Bunny.net (14-day free trial + PayPal or Crypto top-up at $0.01/GB) and accept user contributions via PayPal, Paystack Bank/EFT, Ko-fi, or Stripe.
            </p>
          </div>
          <div className="rounded-xl border border-[var(--hp-border)] bg-[var(--hp-bg)] px-3.5 py-2.5 text-right">
            <div className="text-[11px] text-[var(--hp-muted)]">Platform Pool Capacity</div>
            <div className="font-mono-nums text-base font-bold text-[var(--hp-text)]">
              {formatGb(poolUsed)} / {formatGb(poolQuota)}
            </div>
            <div className="mt-0.5 text-[11px] text-[var(--hp-brand)]">
              +{formatGb(packsData?.platformPool.communityFundedBytes || 0)} community-funded
            </div>
          </div>
        </div>

        <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-[var(--hp-bg)]">
          <div
            className="h-full bg-[var(--hp-brand)] transition-all"
            style={{ width: `${Math.max(3, poolPct)}%` }}
          />
        </div>

        {/* Payment Rail selector when multiple live no-card/card rails are active */}
        {enabledRails.length > 0 && (
          <div className="mt-4 flex flex-wrap items-center gap-2 rounded-xl border border-[var(--hp-border)] bg-[var(--hp-bg)] px-3.5 py-2.5 text-xs">
            <span className="flex items-center gap-1.5 font-semibold text-[var(--hp-text)]">
              <Wallet className="h-3.5 w-3.5 text-[var(--hp-brand)]" />
              <span>Checkout Method:</span>
            </span>
            {enabledRails.map((rail) => {
              const active =
                selectedRail === rail || (selectedRail === 'auto' && enabledRails[0] === rail);
              return (
                <button
                  key={rail}
                  type="button"
                  onClick={() => setSelectedRail(rail)}
                  className={`rounded-lg border px-2.5 py-1 text-[11px] font-medium transition-colors ${
                    active
                      ? 'border-[var(--hp-brand)] bg-[var(--hp-brand-soft)] text-[var(--hp-brand)]'
                      : 'border-[var(--hp-border)] text-[var(--hp-muted)] hover:text-[var(--hp-text)]'
                  }`}
                >
                  {railDisplayLabel(rail, packsData?.billing.paystackCurrency)}
                </button>
              );
            })}
          </div>
        )}

        {/* Real Provider Pricing Benchmarks (Highlighting No-Credit-Card Providers First) */}
        <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-5">
          {benchmarks.map((b) => (
            <div
              key={b.id}
              className={`rounded-xl border p-3 text-xs ${
                !b.cardRequired
                  ? 'border-[var(--hp-brand)]/40 bg-[var(--hp-bg)]'
                  : 'border-[var(--hp-border)] bg-[var(--hp-bg)] opacity-80'
              }`}
            >
              <div className="flex items-center justify-between gap-1">
                <div className="flex items-center gap-1.5 font-semibold leading-snug text-[var(--hp-text)]">
                  <Cloud className="h-3.5 w-3.5 shrink-0 text-[var(--hp-brand)]" />
                  <span>{b.name}</span>
                </div>
              </div>
              <div
                className={`mt-1 inline-block text-[10px] font-bold uppercase tracking-wide ${
                  !b.cardRequired ? 'text-emerald-400' : 'text-[var(--hp-muted)]'
                }`}
              >
                {b.billingBadge}
              </div>
              <div className="mt-1 font-mono-nums text-[12px] font-semibold text-[var(--hp-brand)]">
                {b.rateLabel}
              </div>
              <div className="mt-0.5 text-[11px] text-[var(--hp-muted)]">{b.egressLabel}</div>
            </div>
          ))}
        </div>

        {/* Storage Sponsorship Pack Cards */}
        <div className="mt-5 grid grid-cols-1 gap-3.5 sm:grid-cols-2">
          {packs.map((pack) => {
            const selected = activePack?.id === pack.id;
            return (
              <div
                key={pack.id}
                onClick={() => setSelectedPackId(pack.id)}
                className={`flex cursor-pointer flex-col justify-between rounded-2xl border p-5 transition-colors ${
                  selected
                    ? 'border-[var(--hp-brand)] bg-[var(--hp-surface-2)]'
                    : 'border-[var(--hp-border)] bg-[var(--hp-bg)] hover:border-[var(--hp-border-strong)]'
                }`}
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="text-sm font-semibold text-[var(--hp-text)]">{pack.name}</div>
                      <div className="mt-0.5 text-[11px] text-[var(--hp-muted)]">
                        Benchmark: {pack.providerLabel}
                      </div>
                    </div>
                    <div className="font-mono-nums text-xl font-bold text-[var(--hp-brand)]">
                      {formatUsd(pack.totalUsdCents)}
                    </div>
                  </div>
                  <p className="mt-2 text-xs text-[var(--hp-muted)]">{pack.description}</p>
                </div>

                <div className="mt-4 space-y-2 border-t border-[var(--hp-border)] pt-3 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                    <span className="text-[var(--hp-text)]">
                      <strong>+{pack.platformStorageGb} GB</strong> website pool · <strong>+{pack.personalBonusGb} GB</strong> personal · <strong>{pack.plusDays}d</strong> Plus
                    </span>
                    <span className="text-[var(--hp-muted)]">
                      Est. provider cost {formatUsd(pack.estimatedProviderCostCents)}
                    </span>
                  </div>
                  <button
                    type="button"
                    disabled={storageCheckoutBusy}
                    onClick={(e) => {
                      e.stopPropagation();
                      void handleOpenStoragePaymentWindow(pack);
                    }}
                    className="inline-flex min-h-[42px] w-full items-center justify-center gap-2 rounded-xl bg-[var(--hp-brand)] px-4 text-xs font-semibold text-white hover:opacity-90 disabled:opacity-60"
                  >
                    <CreditCard className="h-4 w-4" />
                    <span>
                      {storageCheckoutBusy && selected
                        ? 'Opening Payment Window...'
                        : `Pay ${formatUsd(pack.totalUsdCents)} & Expand Pool`}
                    </span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>

        {packsData?.recentContributions && packsData.recentContributions.length > 0 && (
          <div className="mt-4 rounded-xl border border-[var(--hp-border)] bg-[var(--hp-bg)] px-4 py-3 text-xs">
            <div className="font-semibold text-[var(--hp-text)]">Recent Verified Pool Contributions</div>
            <div className="mt-1.5 flex flex-wrap gap-3 text-[var(--hp-muted)]">
              {packsData.recentContributions.slice(0, 4).map((c) => (
                <span key={c.id}>
                  @{c.username} funded +{formatGb(c.platformStorageBytes)}
                </span>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* STANDARD HOPPIC PLUS PLANS */}
      <div className="mb-3 text-sm font-semibold text-[var(--hp-text)]">
        Or Subscribe to Standard HopPic Plus Only
      </div>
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
            HopPic Plus is active on @{currentUser.username} ({currentUser.plusPlan}
            {currentUser.plusExpiresAt
              ? ` · expires ${new Date(currentUser.plusExpiresAt).toLocaleDateString()}`
              : ''}
            ).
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

      {/* SECURE STORAGE PAYMENT WINDOW MODAL */}
      {paymentWindowOpen && storagePendingTx && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-labelledby="storage-payment-window-title"
        >
          <div className="w-full max-w-md rounded-2xl border border-[var(--hp-border-strong)] bg-[var(--hp-surface)] p-5 shadow-2xl">
            <div className="flex items-start justify-between gap-3 border-b border-[var(--hp-border)] pb-3">
              <div>
                <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-[var(--hp-brand)]">
                  <Lock className="h-3.5 w-3.5" />
                  <span>Secure HopPic Payment Window</span>
                </div>
                <h3
                  id="storage-payment-window-title"
                  className="mt-1 text-base font-bold text-[var(--hp-text)]"
                >
                  {storagePendingTx.pack.name}
                </h3>
                <div className="mt-0.5 text-[11px] text-[var(--hp-muted)]">
                  Rail: {railDisplayLabel(storagePendingTx.billingMode, storagePendingTx.paystackCurrency || 'USD')}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setPaymentWindowOpen(false)}
                aria-label="Close payment window"
                className="flex h-9 w-9 items-center justify-center rounded-lg border border-[var(--hp-border)] text-[var(--hp-muted)] hover:text-[var(--hp-text)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {enabledRails.length > 1 && (
              <div className="mt-3 flex flex-wrap gap-1.5">
                {enabledRails.map((rail) => (
                  <button
                    key={rail}
                    type="button"
                    disabled={storageCheckoutBusy}
                    onClick={() => {
                      setSelectedRail(rail);
                      void handleOpenStoragePaymentWindow(storagePendingTx.pack, rail);
                    }}
                    className={`rounded-lg border px-2 py-1 text-[11px] font-medium ${
                      storagePendingTx.billingMode === rail
                        ? 'border-[var(--hp-brand)] bg-[var(--hp-brand-soft)] text-[var(--hp-brand)]'
                        : 'border-[var(--hp-border)] text-[var(--hp-muted)]'
                    }`}
                  >
                    {railDisplayLabel(rail, packsData?.billing.paystackCurrency)}
                  </button>
                ))}
              </div>
            )}

            <div className="mt-3 space-y-2.5 rounded-xl border border-[var(--hp-border)] bg-[var(--hp-bg)] p-4 text-xs">
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-1.5 text-[var(--hp-muted)]">
                  <HardDrive className="h-3.5 w-3.5 text-[var(--hp-brand)]" />
                  <span>Website Storage Pool Expansion</span>
                </span>
                <span className="font-mono-nums font-bold text-[var(--hp-text)]">
                  +{storagePendingTx.pack.platformStorageGb} GB
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-[var(--hp-muted)]">Your Personal Upload Bonus</span>
                <span className="font-mono-nums font-semibold text-[var(--hp-text)]">
                  +{storagePendingTx.pack.personalBonusGb} GB
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-1.5 text-[var(--hp-muted)]">
                  <Sparkles className="h-3.5 w-3.5 text-[var(--hp-brand)]" />
                  <span>HopPic Plus Membership</span>
                </span>
                <span className="font-mono-nums font-semibold text-[var(--hp-text)]">
                  +{storagePendingTx.pack.plusDays} days
                </span>
              </div>

              <div className="my-2 border-t border-[var(--hp-border)]" />

              <div className="flex items-center justify-between text-[11px] text-[var(--hp-muted)]">
                <span>Provider rate reserve ({storagePendingTx.pack.providerLabel})</span>
                <span className="font-mono-nums">
                  {formatUsd(storagePendingTx.pack.estimatedProviderCostCents)}
                </span>
              </div>
              <div className="flex items-center justify-between text-[11px] text-[var(--hp-muted)]">
                <span>Processing &amp; payout reserve</span>
                <span className="font-mono-nums">
                  {formatUsd(storagePendingTx.pack.estimatedProcessingFeeCents)}
                </span>
              </div>
              <div className="flex items-center justify-between pt-1 text-sm font-bold text-[var(--hp-text)]">
                <span>Server-Verified Total (USD)</span>
                <span className="font-mono-nums text-[var(--hp-brand)]">
                  {formatUsd(storagePendingTx.pack.totalUsdCents)}
                </span>
              </div>
            </div>

            {storagePendingTx.billingMode === 'kofi' && storagePendingTx.kofiClaimCode && (
              <div className="mt-3 rounded-xl border border-[var(--hp-brand)]/50 bg-[var(--hp-brand-soft)] p-3 text-xs">
                <div className="font-semibold text-[var(--hp-text)]">
                  Include this Claim Code in your Ko-fi message:
                </div>
                <div className="mt-1.5 flex items-center justify-between gap-2 rounded-lg border border-[var(--hp-border)] bg-[var(--hp-bg)] px-3 py-2">
                  <code className="font-mono-nums text-sm font-bold text-[var(--hp-brand)]">
                    {storagePendingTx.kofiClaimCode}
                  </code>
                  <button
                    type="button"
                    onClick={() => {
                      void navigator.clipboard?.writeText(storagePendingTx.kofiClaimCode || '');
                      setCopiedCode(true);
                    }}
                    className="inline-flex items-center gap-1 rounded-md border border-[var(--hp-border)] px-2 py-1 text-[11px] text-[var(--hp-text)]"
                  >
                    <Copy className="h-3 w-3" />
                    <span>{copiedCode ? 'Copied' : 'Copy'}</span>
                  </button>
                </div>
              </div>
            )}

            <div className="mt-3 flex items-start gap-2 rounded-lg border border-[var(--hp-border)] bg-[var(--hp-bg)] px-3 py-2 text-[11px] text-[var(--hp-muted)]">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[var(--hp-brand)]" />
              <span>
                Pricing is enforced on the server. Capacity and HopPic Plus unlock only after verified PayPal, Paystack, Ko-fi, or Stripe settlement.
              </span>
            </div>

            <div className="mt-4 flex flex-col gap-2">
              {storagePendingTx.checkoutUrl ? (
                <>
                  <a
                    href={storagePendingTx.checkoutUrl}
                    target={storagePendingTx.billingMode === 'kofi' ? '_blank' : '_top'}
                    rel="noopener noreferrer"
                    className="inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-[var(--hp-brand)] px-4 text-sm font-semibold text-white hover:opacity-90"
                  >
                    <CreditCard className="h-4 w-4" />
                    <span>
                      {storagePendingTx.billingMode === 'paypal'
                        ? `Pay ${formatUsd(storagePendingTx.pack.totalUsdCents)} with PayPal`
                        : storagePendingTx.billingMode === 'paystack'
                        ? `Pay via Paystack EFT / Bank (${formatUsd(storagePendingTx.pack.totalUsdCents)})`
                        : storagePendingTx.billingMode === 'kofi'
                        ? `Open Ko-fi Checkout (${formatUsd(storagePendingTx.pack.totalUsdCents)})`
                        : storagePendingTx.billingMode === 'stripe'
                        ? `Continue to Stripe Checkout (${formatUsd(storagePendingTx.pack.totalUsdCents)})`
                        : `Open Payment Checkout (${formatUsd(storagePendingTx.pack.totalUsdCents)})`}
                    </span>
                    <ExternalLink className="h-4 w-4" />
                  </a>
                  {storagePendingTx.billingMode === 'kofi' && (
                    <button
                      type="button"
                      disabled={storageCheckoutBusy}
                      onClick={() => void handlePollContributionStatus()}
                      className="inline-flex min-h-[42px] w-full items-center justify-center gap-2 rounded-xl border border-[var(--hp-brand)] px-4 text-xs font-semibold text-[var(--hp-brand)] hover:bg-[var(--hp-brand-soft)]"
                    >
                      <RefreshCw className="h-3.5 w-3.5" />
                      <span>I Completed Payment — Check Status</span>
                    </button>
                  )}
                </>
              ) : storagePendingTx.previewSignature ? (
                <button
                  type="button"
                  disabled={storageCheckoutBusy}
                  onClick={() => void handleVerifyStoragePreviewWebhook()}
                  className="inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-[var(--hp-brand)] px-4 text-sm font-semibold text-white hover:opacity-90 disabled:opacity-60"
                >
                  <ShieldCheck className="h-4 w-4" />
                  <span>
                    {storageCheckoutBusy
                      ? 'Verifying Signed Webhook...'
                      : `Complete Signed Preview Payment (${formatUsd(storagePendingTx.pack.totalUsdCents)})`}
                  </span>
                </button>
              ) : (
                <div className="rounded-lg border border-[var(--hp-warn-border)] bg-[var(--hp-warn-bg)] px-3 py-2 text-xs text-[var(--hp-warn-text)]">
                  Live billing secrets are configured — awaiting verified checkout or webhook confirmation.
                </div>
              )}
              <button
                type="button"
                onClick={() => setPaymentWindowOpen(false)}
                className="min-h-[40px] w-full rounded-xl border border-[var(--hp-border)] text-xs font-medium text-[var(--hp-muted)] hover:text-[var(--hp-text)]"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
