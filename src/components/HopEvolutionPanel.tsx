/**
 * @file src/components/HopEvolutionPanel.tsx
 * @description Segment 3 — HopEvolution multi-signal non-regressing profile progression
 * (Beginner -> Legendary) with 100% free frames, effects, badges & history markers.
 */

import React, { useEffect, useState } from 'react';
import { Award, Check, History, Lock, Loader2, Sparkles } from 'lucide-react';
import { apiRequest } from '../lib/api';
import type { HopEvolutionSummary } from '../shared/types';

interface HopEvolutionPanelProps {
  userId: string;
  isOwnProfile: boolean;
  onCosmeticsUpdated?: () => void;
}

export const HopEvolutionPanel: React.FC<HopEvolutionPanelProps> = ({
  userId,
  isOwnProfile,
  onCosmeticsUpdated,
}) => {
  const [summary, setSummary] = useState<HopEvolutionSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [savingId, setSavingId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    const endpoint = isOwnProfile ? '/api/evolution/me' : `/api/users/${encodeURIComponent(userId)}/evolution`;
    apiRequest<{ summary: HopEvolutionSummary }>(endpoint)
      .then((res) => {
        if (active) setSummary(res.summary);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : 'Unable to load HopEvolution.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [userId, isOwnProfile]);

  async function handleEquip(
    cosmeticId: string | null,
    type: 'frame' | 'effect' | 'badge',
  ) {
    if (!isOwnProfile || !summary || savingId) return;
    setSavingId(cosmeticId || `clear-${type}`);
    setError(null);
    setFeedback(null);
    try {
      const payload =
        type === 'frame'
          ? { equippedFrameId: cosmeticId }
          : type === 'effect'
          ? { equippedEffectId: cosmeticId }
          : { equippedBadgeId: cosmeticId };
      const res = await apiRequest<{ summary: HopEvolutionSummary }>('/api/evolution/cosmetics', {
        method: 'PATCH',
        body: JSON.stringify(payload),
      });
      setSummary(res.summary);
      setFeedback('Profile evolution cosmetic updated (100% free).');
      onCosmeticsUpdated?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update cosmetic.');
    } finally {
      setSavingId(null);
    }
  }

  if (loading) {
    return (
      <div className="hp-panel-surface flex min-h-[180px] items-center justify-center rounded-xl border border-[var(--hp-border)] text-sm text-[var(--hp-muted)]">
        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
        Loading HopEvolution...
      </div>
    );
  }

  if (!summary) {
    return (
      <div className="hp-panel-surface rounded-xl border border-[var(--hp-border)] p-6 text-sm text-[var(--hp-muted)]">
        {error || 'HopEvolution data unavailable.'}
      </div>
    );
  }

  const signalRows = [
    { label: 'Original Edits Created', value: summary.signals.creatorScore, max: 550 },
    { label: 'HopXP Participation', value: summary.signals.participationScore, max: 500 },
    { label: 'Community Contributions', value: summary.signals.communityScore, max: 450 },
    { label: 'Collaborations & Replies', value: summary.signals.collaborationScore, max: 400 },
    { label: 'Unlocked Achievements', value: summary.signals.achievementScore, max: 450 },
    { label: 'Consistency Over Time', value: summary.signals.consistencyScore, max: 450 },
  ];

  return (
    <div className="space-y-5">
      {/* Stage Hero */}
      <div className="hp-panel-surface rounded-xl border border-[var(--hp-border)] bg-gradient-to-br from-[#071426]/90 via-[#123B68]/45 to-[#1677FF]/20 p-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#00CFFF]">
              <Sparkles className="h-3.5 w-3.5" />
              <span>HopEvolution · Stage {summary.stage.order} of 5</span>
            </div>
            <h3 className="mt-1 text-2xl font-bold text-[#B8E7FF]">
              {summary.stage.name} — {summary.stage.badgeLabel}
            </h3>
            <p className="mt-1 max-w-xl text-xs text-[var(--hp-muted)]">
              {summary.stage.description} Earned stages are permanent and never regress if you take a break.
            </p>
          </div>
          <div className="rounded-xl border border-[#00CFFF]/35 bg-[#071426]/70 px-4 py-2.5 text-right">
            <div className="text-[11px] text-[#75AFFF]">Multi-Signal Score</div>
            <div className="font-mono-nums text-2xl font-bold text-[#B8E7FF]">
              {summary.signals.totalScore}
            </div>
          </div>
        </div>

        {/* Stage Stepper */}
        <div className="mt-5 grid grid-cols-5 gap-2">
          {summary.stagesCatalog.map((st) => {
            const reached = st.order <= summary.stage.order;
            const current = st.id === summary.stage.id;
            return (
              <div
                key={st.id}
                className={`rounded-lg border p-2.5 text-center transition-colors ${
                  current
                    ? 'border-[#00CFFF] bg-[#1677FF]/25 text-[#B8E7FF]'
                    : reached
                    ? 'border-[#75AFFF]/40 bg-[#123B68]/40 text-[#B8E7FF]'
                    : 'border-[var(--hp-border)] bg-[var(--hp-bg)] text-[var(--hp-muted)] opacity-70'
                }`}
              >
                <div className="text-[11px] font-bold">{st.name}</div>
                <div className="mt-0.5 font-mono-nums text-[10px]">{st.minScore}+</div>
              </div>
            );
          })}
        </div>

        {summary.nextStage && (
          <div className="mt-4">
            <div className="flex items-center justify-between text-xs text-[var(--hp-muted)]">
              <span>Progress toward {summary.nextStage.name}</span>
              <span className="font-mono-nums text-[#B8E7FF]">{summary.progressPct}%</span>
            </div>
            <div className="mt-1.5 h-2.5 overflow-hidden rounded-full bg-[var(--hp-bg)]">
              <div
                className="h-full rounded-full bg-gradient-to-r from-[#1677FF] to-[#00CFFF] transition-all duration-300 motion-reduce:transition-none"
                style={{ width: `${summary.progressPct}%` }}
              />
            </div>
          </div>
        )}
      </div>

      {/* Multi-Signal Explanation (Never raw views or spam) */}
      <div className="hp-panel-surface rounded-xl border border-[var(--hp-border)] p-5">
        <h4 className="text-sm font-semibold">How HopEvolution Is Earned</h4>
        <p className="mt-0.5 text-xs text-[var(--hp-muted)]">
          Balanced across creative craft, community care, collaborations, achievements, and consistency—never raw views or follower spam.
        </p>
        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
          {signalRows.map((row) => {
            const pct = Math.min(100, Math.round((row.value / row.max) * 100));
            return (
              <div key={row.label} className="rounded-lg border border-[var(--hp-border)] bg-[var(--hp-bg)] p-3">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium">{row.label}</span>
                  <span className="font-mono-nums text-[#75AFFF]">
                    {row.value} / {row.max}
                  </span>
                </div>
                <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-[var(--hp-surface-2)]">
                  <div className="h-full bg-[#1677FF]" style={{ width: `${pct}%` }} />
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Free Profile Cosmetics */}
      <div className="hp-panel-surface rounded-xl border border-[var(--hp-border)] p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h4 className="flex items-center gap-2 text-sm font-semibold">
              <Award className="h-4 w-4 text-[#00CFFF]" />
              <span>Free Evolution Frames, Effects &amp; Badges</span>
            </h4>
            <p className="mt-0.5 text-xs text-[var(--hp-muted)]">
              All cosmetics unlock through creative evolution—never sold or locked behind subscriptions.
            </p>
          </div>
          {feedback && <span className="text-xs text-emerald-300">{feedback}</span>}
          {error && <span className="text-xs text-rose-300">{error}</span>}
        </div>

        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {summary.availableCosmetics.map((cos) => {
            const isEquipped =
              summary.equippedFrameId === cos.id ||
              summary.equippedEffectId === cos.id ||
              summary.equippedBadgeId === cos.id;
            const cosType = cos.type === 'accent_element' ? 'badge' : cos.type;
            return (
              <div
                key={cos.id}
                className={`flex flex-col justify-between rounded-xl border p-3.5 ${
                  isEquipped
                    ? 'border-[#00CFFF] bg-[#123B68]/50'
                    : cos.unlocked
                    ? 'border-[var(--hp-border)] bg-[var(--hp-bg)]'
                    : 'border-[var(--hp-border)] bg-[var(--hp-bg)]/50 opacity-70'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-semibold uppercase tracking-wide text-[#75AFFF]">
                      {cos.type}
                    </span>
                    {!cos.unlocked ? (
                      <span className="inline-flex items-center gap-1 text-[11px] text-[var(--hp-muted)]">
                        <Lock className="h-3 w-3" /> {cos.requiredStageId}
                      </span>
                    ) : isEquipped ? (
                      <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-300">
                        <Check className="h-3 w-3" /> Equipped
                      </span>
                    ) : null}
                  </div>
                  <div className="mt-1 text-sm font-semibold">{cos.name}</div>
                  <p className="mt-1 text-xs text-[var(--hp-muted)]">{cos.description}</p>
                </div>

                {isOwnProfile && cos.unlocked && (
                  <button
                    type="button"
                    disabled={savingId === cos.id}
                    onClick={() => void handleEquip(isEquipped ? null : cos.id, cosType)}
                    className={`mt-3 min-h-[34px] w-full rounded-lg text-xs font-semibold transition-colors ${
                      isEquipped
                        ? 'border border-[var(--hp-border)] bg-[var(--hp-surface)] text-[var(--hp-text)]'
                        : 'bg-[#1677FF] text-white hover:bg-[#1677FF]/90'
                    }`}
                  >
                    {isEquipped ? 'Unequip' : 'Equip Free'}
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Evolution History */}
      <div className="hp-panel-surface rounded-xl border border-[var(--hp-border)] p-5">
        <h4 className="flex items-center gap-2 text-sm font-semibold">
          <History className="h-4 w-4 text-[#75AFFF]" />
          <span>Evolution History Markers</span>
        </h4>
        <div className="mt-3 space-y-2">
          {summary.historyMarkers.map((hm) => (
            <div
              key={hm.stageId}
              className="flex items-center justify-between rounded-lg border border-[var(--hp-border)] bg-[var(--hp-bg)] px-3.5 py-2.5 text-xs"
            >
              <div>
                <span className="font-semibold text-[#B8E7FF]">{hm.stageName}</span>
                <span className="ml-2 text-[var(--hp-muted)]">Score {hm.scoreAtUnlock}</span>
              </div>
              <span className="font-mono-nums text-[var(--hp-muted)]">
                {new Date(hm.reachedAt).toLocaleDateString()}
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
