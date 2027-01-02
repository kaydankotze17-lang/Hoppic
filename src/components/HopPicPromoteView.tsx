/**
 * @file src/components/HopPicPromoteView.tsx
 * @description HopPic Promote creator advertising builder, live Sponsored card preview,
 * server-verified payment workflow, and campaign metrics dashboard.
 */

import React, { useCallback, useEffect, useState } from 'react';
import { apiRequest } from '../lib/api';
import { COUNTRY_NAMES_MAP, DISCOVERY_TOPICS } from '../shared/platformEngines';
import type { DiscoveryTopic, PromotionCampaignRecord } from '../shared/types';
import { CustomSelect } from './ui/CustomSelect';

interface EligibleVideoItem {
  id: string;
  title: string;
  eligibility: { ok: boolean; reason?: string };
}

export interface HopPicPromoteViewProps {
  isSignedIn: boolean;
  onRequireAuth: () => void;
}

export const HopPicPromoteView: React.FC<HopPicPromoteViewProps> = ({
  isSignedIn,
  onRequireAuth,
}) => {
  const [campaigns, setCampaigns] = useState<PromotionCampaignRecord[]>([]);
  const [videos, setVideos] = useState<EligibleVideoItem[]>([]);
  const [videoId, setVideoId] = useState('');
  const [promotionTitle, setPromotionTitle] = useState('');
  const [targetCountry, setTargetCountry] = useState('US');
  const [category, setCategory] = useState<DiscoveryTopic>('Entertainment');
  const [audienceSetting, setAudienceSetting] = useState<'general_non_sensitive' | 'adult_18_plus_compliant'>('general_non_sensitive');
  const [durationDays, setDurationDays] = useState(7);
  const [budgetDollars, setBudgetDollars] = useState(15);
  const [quote, setQuote] = useState<{ estimatedImpressions: number; dailyBudgetUsdCents: number } | null>(null);
  const [pendingWebhook, setPendingWebhook] = useState<{
    sessionId: string;
    idempotencyKey: string;
    previewSignature?: string;
  } | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    if (!isSignedIn) return;
    try {
      const res = await apiRequest<{ campaigns: PromotionCampaignRecord[]; eligibleVideos: EligibleVideoItem[] }>(
        '/api/promote/campaigns/mine',
      );
      setCampaigns(res.campaigns || []);
      setVideos(res.eligibleVideos || []);
      const firstOk = (res.eligibleVideos || []).find((v) => v.eligibility.ok);
      if (firstOk && !videoId) setVideoId(firstOk.id);
    } catch {
      // ignore passive failure
    }
  }, [isSignedIn, videoId]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  useEffect(() => {
    if (!isSignedIn) return;
    let cancelled = false;
    void apiRequest<{ quote: { estimatedImpressions: number; dailyBudgetUsdCents: number } }>('/api/promote/quote', {
      method: 'POST',
      body: JSON.stringify({
        budgetUsdCents: Math.max(5, budgetDollars) * 100,
        durationDays,
        targetRegions: [targetCountry],
      }),
    })
      .then((res) => {
        if (!cancelled) setQuote(res.quote);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [budgetDollars, durationDays, targetCountry, isSignedIn]);

  const handleCreateCampaign = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    setMessage(null);
    try {
      const res = await apiRequest<{
        campaign: PromotionCampaignRecord;
        sessionId: string;
        idempotencyKey: string;
        previewSignature?: string;
      }>('/api/promote/campaigns', {
        method: 'POST',
        body: JSON.stringify({
          videoId,
          promotionTitle,
          targetRegions: [targetCountry],
          contentCategory: category,
          audienceSetting,
          durationDays,
          budgetUsdCents: Math.max(5, budgetDollars) * 100,
        }),
      });
      setPendingWebhook({
        sessionId: res.sessionId,
        idempotencyKey: res.idempotencyKey,
        previewSignature: res.previewSignature,
      });
      setMessage('Campaign draft & checkout session created. Complete server payment verification before staff review.');
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create promotion.');
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyPayment = async () => {
    if (!pendingWebhook?.previewSignature) return;
    setLoading(true);
    setError(null);
    try {
      await apiRequest('/api/promote/webhook', {
        method: 'POST',
        body: JSON.stringify({
          sessionId: pendingWebhook.sessionId,
          idempotencyKey: pendingWebhook.idempotencyKey,
          signature: pendingWebhook.previewSignature,
        }),
      });
      setPendingWebhook(null);
      setPromotionTitle('');
      setMessage('Payment verified on server. Your Sponsored campaign is now in Pending Review.');
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Payment webhook verification failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleCampaignAction = async (id: string, action: 'pause' | 'resume' | 'cancel') => {
    try {
      await apiRequest(`/api/promote/campaigns/${id}/action`, {
        method: 'POST',
        body: JSON.stringify({ action }),
      });
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update campaign.');
    }
  };

  if (!isSignedIn) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-10">
        <div className="hp-panel-surface rounded-2xl border border-[var(--hp-border)] p-8 text-center">
          <h1 className="font-display text-2xl font-semibold text-[var(--hp-text)]">HopPic Promote</h1>
          <p className="mt-2 text-sm text-[var(--hp-muted)]">
            Sign in as a creator to launch clearly labelled Sponsored placements without affecting organic discovery.
          </p>
          <button
            type="button"
            onClick={onRequireAuth}
            className="mt-5 min-h-[44px] rounded-xl bg-[var(--hp-brand)] px-5 py-2.5 text-sm font-medium text-[var(--hp-accent-text)] hover:opacity-90"
          >
            Sign in to Promote
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6">
      <div className="mb-6 border-b border-[var(--hp-border)] pb-4">
        <h1 className="font-display text-2xl font-semibold text-[var(--hp-text)]">HopPic Promote</h1>
        <p className="mt-1 text-sm text-[var(--hp-muted)]">
          Dedicated Sponsored placements reviewed by staff before launch. Promotions never boost organic search or recommendation rank.
        </p>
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

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <form
          onSubmit={handleCreateCampaign}
          className="hp-panel-surface rounded-2xl border border-[var(--hp-border)] p-6 space-y-4 lg:col-span-7"
        >
          <h2 className="text-lg font-semibold text-[var(--hp-text)]">Create Sponsored Promotion</h2>

          {videos.length === 0 ? (
            <p className="text-sm text-[var(--hp-muted)]">
              Upload at least one public ready video first to run a Sponsored promotion.
            </p>
          ) : (
            <>
              <CustomSelect
                label="Eligible Public Video"
                value={videoId}
                options={videos.map((v) => ({
                  value: v.id,
                  label: v.eligibility.ok ? v.title : `${v.title} (Ineligible: ${v.eligibility.reason})`,
                }))}
                onChange={setVideoId}
              />

              <div>
                <label className="mb-1.5 block text-xs font-medium text-[var(--hp-muted)]">
                  Promotion Headline
                </label>
                <input
                  type="text"
                  required
                  minLength={4}
                  maxLength={90}
                  value={promotionTitle}
                  onChange={(e) => setPromotionTitle(e.target.value)}
                  placeholder="Describe what viewers will discover..."
                  className="min-h-[44px] w-full rounded-xl border border-[var(--hp-border-strong)] bg-[var(--hp-bg)] px-3.5 py-2 text-sm text-[var(--hp-text)]"
                />
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <CustomSelect
                  label="Target Region"
                  value={targetCountry}
                  options={[
                    { value: 'GLOBAL', label: 'All Eligible Regions' },
                    ...Object.entries(COUNTRY_NAMES_MAP).map(([code, name]) => ({
                      value: code,
                      label: `${name} (${code})`,
                    })),
                  ]}
                  onChange={setTargetCountry}
                />
                <CustomSelect
                  label="Content Category"
                  value={category}
                  options={DISCOVERY_TOPICS.map((t) => ({ value: t, label: t }))}
                  onChange={(v) => setCategory(v as DiscoveryTopic)}
                />
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <CustomSelect
                  label="Audience Setting"
                  value={audienceSetting}
                  options={[
                    { value: 'general_non_sensitive', label: 'General Audience (13+)' },
                    { value: 'adult_18_plus_compliant', label: 'Adult Verified (18+)' },
                  ]}
                  onChange={(v) =>
                    setAudienceSetting(v as 'general_non_sensitive' | 'adult_18_plus_compliant')
                  }
                />
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-[var(--hp-muted)]">
                    Duration (Days)
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={30}
                    value={durationDays}
                    onChange={(e) => setDurationDays(Number(e.target.value))}
                    className="min-h-[44px] w-full rounded-xl border border-[var(--hp-border-strong)] bg-[var(--hp-bg)] px-3.5 py-2 font-mono-nums text-sm text-[var(--hp-text)]"
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-[var(--hp-muted)]">
                    Total Budget ($ USD)
                  </label>
                  <input
                    type="number"
                    min={5}
                    max={2500}
                    value={budgetDollars}
                    onChange={(e) => setBudgetDollars(Number(e.target.value))}
                    className="min-h-[44px] w-full rounded-xl border border-[var(--hp-border-strong)] bg-[var(--hp-bg)] px-3.5 py-2 font-mono-nums text-sm text-[var(--hp-text)]"
                  />
                </div>
              </div>

              {quote && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--hp-border)] bg-[var(--hp-surface-2)] px-4 py-3 text-xs">
                  <span className="text-[var(--hp-muted)]">
                    Estimated reach:{' '}
                    <strong className="font-mono-nums text-[var(--hp-text)]">
                      ~{quote.estimatedImpressions.toLocaleString()} impressions
                    </strong>
                  </span>
                  <span className="font-mono-nums text-[var(--hp-muted)]">
                    Daily pace: ${(quote.dailyBudgetUsdCents / 100).toFixed(2)} / day
                  </span>
                </div>
              )}

              <div className="flex flex-wrap gap-3 pt-1">
                <button
                  type="submit"
                  disabled={loading}
                  className="min-h-[44px] rounded-xl bg-[var(--hp-brand)] px-5 py-2 text-sm font-medium text-[var(--hp-accent-text)] hover:opacity-90 disabled:opacity-60"
                >
                  {loading ? 'Creating...' : 'Create Campaign & Checkout'}
                </button>
                {pendingWebhook?.previewSignature && (
                  <button
                    type="button"
                    disabled={loading}
                    onClick={() => void handleVerifyPayment()}
                    className="min-h-[44px] rounded-xl border border-[var(--hp-brand)] px-4 py-2 text-sm font-medium text-[var(--hp-brand)] hover:bg-[var(--hp-brand-soft)]"
                  >
                    Verify Signed Payment Webhook
                  </button>
                )}
              </div>
            </>
          )}
        </form>

        {/* Live Ad Preview */}
        <div className="lg:col-span-5">
          <div className="hp-panel-surface rounded-2xl border border-[var(--hp-border-strong)] p-5">
            <div className="text-xs font-medium text-[var(--hp-muted)]">Live Sponsored Placement Preview</div>
            <div className="mt-3 rounded-2xl border border-[var(--hp-border)] bg-zinc-950 p-5 text-white">
              <div className="flex items-center justify-between text-xs text-white/75">
                <span>Sponsored · {category}</span>
                <span>{targetCountry}</span>
              </div>
              <div className="mt-3 text-base font-semibold">
                {promotionTitle.trim() || 'Your Promotion Headline'}
              </div>
              <p className="mt-1 text-xs text-white/70">
                Clearly labelled Sponsored placement. Never stored with card details; billing stays separate from creator storage.
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Campaign Dashboard */}
      <section className="mt-8 hp-panel-surface overflow-hidden rounded-2xl border border-[var(--hp-border)]">
        <div className="border-b border-[var(--hp-border)] px-6 py-4">
          <h2 className="text-lg font-semibold text-[var(--hp-text)]">Your Campaigns</h2>
        </div>
        {campaigns.length === 0 ? (
          <p className="px-6 py-6 text-sm text-[var(--hp-muted)]">No campaigns created yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-[var(--hp-border)] text-xs text-[var(--hp-muted)]">
                  <th className="px-5 py-3 font-medium">Campaign</th>
                  <th className="px-4 py-3 font-medium">Status</th>
                  <th className="px-4 py-3 font-medium text-right">Impressions</th>
                  <th className="px-4 py-3 font-medium text-right">Views</th>
                  <th className="px-4 py-3 font-medium text-right">Spend / Budget</th>
                  <th className="px-5 py-3 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--hp-border)]">
                {campaigns.map((c) => (
                  <tr key={c.id}>
                    <td className="px-5 py-3.5">
                      <div className="font-medium text-[var(--hp-text)]">{c.promotionTitle}</div>
                      <div className="text-xs text-[var(--hp-muted)]">
                        {c.videoTitle} · {c.targetRegions.join(', ')}
                      </div>
                      {c.refundNote && (
                        <div className="mt-0.5 text-xs text-[var(--hp-warn-text)]">{c.refundNote}</div>
                      )}
                    </td>
                    <td className="px-4 py-3.5 text-xs">
                      <span className="font-medium text-[var(--hp-text)]">{c.status}</span>
                      <div className="text-[var(--hp-muted)]">
                        {c.paymentVerified ? 'Payment verified' : 'Awaiting payment verification'}
                      </div>
                    </td>
                    <td className="px-4 py-3.5 text-right font-mono-nums">{c.impressionsCount}</td>
                    <td className="px-4 py-3.5 text-right font-mono-nums">{c.qualifiedViewsCount}</td>
                    <td className="px-4 py-3.5 text-right font-mono-nums">
                      ${(c.spentUsdCents / 100).toFixed(2)} / ${(c.budgetUsdCents / 100).toFixed(2)}
                    </td>
                    <td className="px-5 py-3.5 text-right">
                      <div className="flex justify-end gap-2">
                        {c.status === 'Active' && (
                          <button
                            type="button"
                            onClick={() => void handleCampaignAction(c.id, 'pause')}
                            className="rounded-lg border border-[var(--hp-border-strong)] px-2.5 py-1 text-xs"
                          >
                            Pause
                          </button>
                        )}
                        {c.status === 'Paused' && (
                          <button
                            type="button"
                            onClick={() => void handleCampaignAction(c.id, 'resume')}
                            className="rounded-lg border border-[var(--hp-border-strong)] px-2.5 py-1 text-xs"
                          >
                            Resume
                          </button>
                        )}
                        {['Pending Review', 'Active', 'Paused'].includes(c.status) && (
                          <button
                            type="button"
                            onClick={() => void handleCampaignAction(c.id, 'cancel')}
                            className="rounded-lg border border-[var(--hp-danger-border)] px-2.5 py-1 text-xs text-[var(--hp-danger-text)]"
                          >
                            Cancel
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
};
