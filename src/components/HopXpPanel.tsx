import React, { useCallback, useEffect, useState } from 'react';
import {
  Award,
  Bookmark,
  CheckCircle2,
  Film,
  Flame,
  Handshake,
  Heart,
  Loader2,
  Lock,
  MessageCircle,
  Pin,
  Sparkles,
  Trophy,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import { apiRequest } from '../lib/api';
import type {
  AchievementCategory,
  HopXpProfileSummary,
  UserAchievementProgress,
} from '../shared/types';
import { formatCommentDateTime } from '../shared/videoPlayback';

interface HopXpPanelProps {
  targetUserId: string;
  isOwnProfile: boolean;
  onFeaturedUpdated?: () => void;
}

function AchievementIcon({ iconKey }: { iconKey: string }) {
  switch (iconKey) {
    case 'film':
      return <Film className="h-4 w-4" />;
    case 'sparkles':
      return <Sparkles className="h-4 w-4" />;
    case 'user_check':
      return <UserCheck className="h-4 w-4" />;
    case 'message_circle':
      return <MessageCircle className="h-4 w-4" />;
    case 'users':
      return <Users className="h-4 w-4" />;
    case 'handshake':
      return <Handshake className="h-4 w-4" />;
    case 'bookmark':
      return <Bookmark className="h-4 w-4" />;
    case 'heart':
      return <Heart className="h-4 w-4" />;
    case 'flame':
      return <Flame className="h-4 w-4" />;
    default:
      return <Award className="h-4 w-4" />;
  }
}

const CATEGORY_LABELS: Array<{ id: AchievementCategory | 'all'; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'creator', label: 'Creator' },
  { id: 'community', label: 'Community' },
  { id: 'collaboration', label: 'Collaboration' },
  { id: 'discovery', label: 'Discovery' },
  { id: 'consistency', label: 'Consistency' },
];

export const HopXpPanel: React.FC<HopXpPanelProps> = ({
  targetUserId,
  isOwnProfile,
  onFeaturedUpdated,
}) => {
  const [summary, setSummary] = useState<HopXpProfileSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [subTab, setSubTab] = useState<'achievements' | 'history' | 'rules'>('achievements');
  const [categoryFilter, setCategoryFilter] = useState<AchievementCategory | 'all'>('all');
  const [savingFeatured, setSavingFeatured] = useState(false);

  const loadSummary = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const endpoint = isOwnProfile ? '/api/hopxp/me' : `/api/users/${targetUserId}/hopxp`;
      const res = await apiRequest<{ summary: HopXpProfileSummary }>(endpoint);
      setSummary(res.summary);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load HopXP progression.');
    } finally {
      setLoading(false);
    }
  }, [targetUserId, isOwnProfile]);

  useEffect(() => {
    void loadSummary();
  }, [loadSummary]);

  async function handleToggleFeatured(ach: UserAchievementProgress) {
    if (!summary || !isOwnProfile || !ach.unlocked || savingFeatured) return;
    const currentIds = summary.featuredAchievementIds || [];
    const exists = currentIds.includes(ach.id);
    const nextIds = exists
      ? currentIds.filter((id: string) => id !== ach.id)
      : [...currentIds, ach.id].slice(0, 3);

    setSavingFeatured(true);
    setError(null);
    try {
      const res = await apiRequest<{ summary: HopXpProfileSummary }>('/api/hopxp/featured', {
        method: 'PATCH',
        body: JSON.stringify({ featuredAchievementIds: nextIds }),
      });
      setSummary(res.summary);
      onFeaturedUpdated?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update featured achievements.');
    } finally {
      setSavingFeatured(false);
    }
  }

  async function handleDismissMilestone() {
    if (!summary?.latestMilestoneLevel || !isOwnProfile) return;
    try {
      await apiRequest('/api/hopxp/dismiss-milestone', {
        method: 'POST',
        body: JSON.stringify({ level: summary.latestMilestoneLevel }),
      });
      setSummary((prev) => (prev ? { ...prev, latestMilestoneLevel: null } : prev));
    } catch {
      // ignore dismiss error
    }
  }

  if (loading && !summary) {
    return (
      <div className="mt-4 flex items-center justify-center rounded-2xl border border-[var(--hp-border)] bg-[var(--hp-surface)] p-10 text-sm text-[var(--hp-muted)]">
        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
        <span>Loading HopXP &amp; achievements...</span>
      </div>
    );
  }

  if (!summary) {
    return (
      <div className="mt-4 rounded-2xl border border-[var(--hp-border)] bg-[var(--hp-surface)] p-6 text-center text-sm text-[var(--hp-muted)]">
        {error || 'HopXP details are not available right now.'}
      </div>
    );
  }

  const unlockedCount = summary.achievements.filter((a) => a.unlocked).length;
  const visibleAchievements = summary.achievements.filter((a) =>
    categoryFilter === 'all' ? true : a.category === categoryFilter,
  );
  const featuredIds = new Set(summary.featuredAchievementIds || []);

  return (
    <div className="mt-4 space-y-4">
      {isOwnProfile && summary.latestMilestoneLevel && (
        <div className="hp-glass flex items-center justify-between gap-3 rounded-2xl border border-[var(--hp-border-strong)] bg-[var(--hp-surface-2)]/65 px-4 py-3">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--hp-accent)] text-[var(--hp-accent-text)]">
              <Trophy className="h-5 w-5" />
            </div>
            <div>
              <div className="text-sm font-bold">
                Level {summary.latestMilestoneLevel} Reached!
              </div>
              <div className="text-xs text-[var(--hp-muted)]">
                Your genuine activity on HopPic unlocked a new creator tier.
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => void handleDismissMilestone()}
            aria-label="Dismiss milestone celebration"
            className="flex h-9 w-9 items-center justify-center rounded-lg border border-[var(--hp-border)] text-[var(--hp-muted)] hover:text-[var(--hp-text)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Main Level & XP Progress Summary */}
      <div className="hp-glass rounded-2xl border border-[var(--hp-border)] bg-[var(--hp-surface)] p-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <div className="flex h-14 w-14 flex-col items-center justify-center rounded-2xl border border-[var(--hp-border-strong)] bg-gradient-to-br from-[#1677FF] to-[#00CFFF] text-white shadow-md">
              <span className="text-[10px] font-semibold uppercase tracking-wide opacity-90">Level</span>
              <span className="font-mono-nums text-xl font-bold leading-none">{summary.level}</span>
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-base font-bold">HopXP Progression</h2>
                <span className="text-xs text-[var(--hp-muted)]">· Free for everyone</span>
              </div>
              <p className="mt-0.5 font-mono-nums text-xs text-[var(--hp-muted)]">
                {summary.xpTotal} XP total · {summary.xpNeededForNext} XP to Level {summary.level + 1}
              </p>
            </div>
          </div>

          <div className="text-right font-mono-nums">
            <div className="text-sm font-bold text-[var(--hp-text)]">
              {unlockedCount} / {summary.achievements.length}
            </div>
            <div className="text-[11px] text-[var(--hp-muted)]">Achievements unlocked</div>
          </div>
        </div>

        <div className="mt-4">
          <div className="h-2.5 w-full overflow-hidden rounded-full bg-[var(--hp-bg)]">
            <div
              className="h-full rounded-full bg-gradient-to-r from-[#1677FF] to-[#00CFFF] transition-all duration-300"
              style={{ width: `${Math.max(4, summary.progressPct)}%` }}
            />
          </div>
          <div className="mt-1.5 flex items-center justify-between font-mono-nums text-[11px] text-[var(--hp-muted)]">
            <span>Level {summary.level} ({summary.currentLevelXp} XP)</span>
            <span>{summary.progressPct}%</span>
            <span>Level {summary.level + 1} ({summary.nextLevelXp} XP)</span>
          </div>
        </div>

        {/* Sub-navigation */}
        <div className="mt-4 flex flex-wrap items-center gap-1.5 border-t border-[var(--hp-border)] pt-3">
          <button
            type="button"
            onClick={() => setSubTab('achievements')}
            className={`min-h-[36px] rounded-lg px-3.5 text-xs font-semibold transition-colors ${
              subTab === 'achievements'
                ? 'bg-[var(--hp-accent)] text-[var(--hp-accent-text)]'
                : 'border border-[var(--hp-border)] bg-[var(--hp-bg)] text-[var(--hp-muted)] hover:text-[var(--hp-text)]'
            }`}
          >
            Achievements ({unlockedCount}/{summary.achievements.length})
          </button>
          {isOwnProfile && (
            <button
              type="button"
              onClick={() => setSubTab('history')}
              className={`min-h-[36px] rounded-lg px-3.5 text-xs font-semibold transition-colors ${
                subTab === 'history'
                  ? 'bg-[var(--hp-accent)] text-[var(--hp-accent-text)]'
                  : 'border border-[var(--hp-border)] bg-[var(--hp-bg)] text-[var(--hp-muted)] hover:text-[var(--hp-text)]'
              }`}
            >
              XP History ({summary.recentTransactions.length})
            </button>
          )}
          <button
            type="button"
            onClick={() => setSubTab('rules')}
            className={`min-h-[36px] rounded-lg px-3.5 text-xs font-semibold transition-colors ${
              subTab === 'rules'
                ? 'bg-[var(--hp-accent)] text-[var(--hp-accent-text)]'
                : 'border border-[var(--hp-border)] bg-[var(--hp-bg)] text-[var(--hp-muted)] hover:text-[var(--hp-text)]'
            }`}
          >
            How XP Works
          </button>
        </div>
      </div>

      {error && (
        <div
          style={{
            backgroundColor: 'var(--hp-danger-bg)',
            borderColor: 'var(--hp-danger-border)',
            color: 'var(--hp-danger-text)',
          }}
          className="rounded-xl border px-4 py-2.5 text-xs"
        >
          {error}
        </div>
      )}

      {subTab === 'achievements' && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              {CATEGORY_LABELS.map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setCategoryFilter(cat.id)}
                  className={`min-h-[34px] rounded-lg px-3 text-xs font-medium transition-colors ${
                    categoryFilter === cat.id
                      ? 'bg-[var(--hp-surface-2)] text-[var(--hp-text)] border border-[var(--hp-border-strong)]'
                      : 'border border-[var(--hp-border)] bg-[var(--hp-surface)] text-[var(--hp-muted)] hover:text-[var(--hp-text)]'
                  }`}
                >
                  {cat.label}
                </button>
              ))}
            </div>
            {isOwnProfile && (
              <span className="text-[11px] text-[var(--hp-muted)]">
                Pin up to 3 unlocked achievements on your profile ({featuredIds.size}/3 pinned)
              </span>
            )}
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {visibleAchievements.map((ach) => {
              const pct = Math.min(100, Math.round((ach.progress / Math.max(1, ach.targetProgress)) * 100));
              const isFeatured = featuredIds.has(ach.id);
              return (
                <div
                  key={ach.id}
                  className={`rounded-2xl border p-4 transition-colors ${
                    ach.unlocked
                      ? 'border-[var(--hp-border-strong)] bg-[var(--hp-surface)]'
                      : 'border-[var(--hp-border)] bg-[var(--hp-surface)]/65'
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-start gap-3">
                      <div
                        className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border ${
                          ach.unlocked
                            ? 'border-[var(--hp-cyan)]/40 bg-[var(--hp-brand-soft)] text-[var(--hp-cyan)]'
                            : 'border-[var(--hp-border)] bg-[var(--hp-bg)] text-[var(--hp-muted)]'
                        }`}
                      >
                        <AchievementIcon iconKey={ach.iconKey} />
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <h3 className="text-sm font-bold text-[var(--hp-text)]">{ach.name}</h3>
                          {ach.unlocked ? (
                            <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-[var(--hp-cyan)]" />
                          ) : (
                            <Lock className="h-3 w-3 shrink-0 text-[var(--hp-muted)]" />
                          )}
                        </div>
                        <p className="mt-0.5 text-xs text-[var(--hp-muted)]">{ach.description}</p>
                      </div>
                    </div>

                    {isOwnProfile && ach.unlocked && (
                      <button
                        type="button"
                        disabled={savingFeatured}
                        onClick={() => void handleToggleFeatured(ach)}
                        title={isFeatured ? 'Unpin from profile' : 'Feature on profile (max 3)'}
                        className={`inline-flex min-h-[32px] shrink-0 items-center gap-1 rounded-lg px-2.5 text-[11px] font-semibold transition-colors ${
                          isFeatured
                            ? 'bg-[var(--hp-accent)] text-[var(--hp-accent-text)]'
                            : 'border border-[var(--hp-border)] bg-[var(--hp-bg)] text-[var(--hp-muted)] hover:text-[var(--hp-text)]'
                        }`}
                      >
                        <Pin className="h-3 w-3" />
                        <span>{isFeatured ? 'Featured' : 'Feature'}</span>
                      </button>
                    )}
                  </div>

                  <div className="mt-3">
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--hp-bg)]">
                      <div
                        className={`h-full rounded-full ${
                          ach.unlocked ? 'bg-[#00CFFF]' : 'bg-[#1677FF]'
                        }`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                    <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2 text-[11px] text-[var(--hp-muted)]">
                      <span className="font-mono-nums">
                        {ach.progress}/{ach.targetProgress} · {ach.requirementLabel}
                      </span>
                      <span className="capitalize">
                        {ach.rarity} · +{ach.xpReward} XP
                      </span>
                    </div>
                    <div className="mt-1 text-[11px] text-[var(--hp-muted)]">
                      {ach.unlocked && ach.unlockedAt
                        ? `Unlocked ${formatCommentDateTime(ach.unlockedAt)} · ${ach.rarityBasis}`
                        : ach.rarityBasis}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {subTab === 'history' && isOwnProfile && (
        <div className="rounded-2xl border border-[var(--hp-border)] bg-[var(--hp-surface)] p-4">
          <h3 className="text-sm font-bold">Recent HopXP Activity</h3>
          <p className="mt-0.5 text-xs text-[var(--hp-muted)]">
            Auditable server-verified XP earned from real creative and community activity.
          </p>
          {summary.recentTransactions.length === 0 ? (
            <div className="mt-4 rounded-xl border border-[var(--hp-border)] bg-[var(--hp-bg)] p-6 text-center text-xs text-[var(--hp-muted)]">
              No XP entries yet. Upload a clip, customize your profile, or leave constructive comments to earn your first HopXP.
            </div>
          ) : (
            <div className="mt-3 divide-y divide-[var(--hp-border)]">
              {summary.recentTransactions.map((tx) => (
                <div key={tx.id} className="flex items-center justify-between gap-3 py-2.5 text-xs">
                  <div className="min-w-0">
                    <div className="font-semibold text-[var(--hp-text)]">{tx.reason}</div>
                    <div className="text-[11px] text-[var(--hp-muted)]">
                      {formatCommentDateTime(tx.createdAt)} · {tx.ruleKey.replace(/_/g, ' ')}
                    </div>
                  </div>
                  <span className="shrink-0 font-mono-nums text-xs font-bold text-[var(--hp-cyan)]">
                    +{tx.xpDelta} XP
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {subTab === 'rules' && (
        <div className="rounded-2xl border border-[var(--hp-border)] bg-[var(--hp-surface)] p-4">
          <h3 className="text-sm font-bold">How HopXP &amp; Anti-Spam Rules Work</h3>
          <p className="mt-0.5 text-xs text-[var(--hp-muted)]">
            All HopXP rewards are free, server-calculated, and protected against duplicate or spam farming.
          </p>
          <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            {summary.rules.map((rule) => (
              <div
                key={rule.key}
                className="rounded-xl border border-[var(--hp-border)] bg-[var(--hp-bg)] p-3 text-xs"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-[var(--hp-text)]">{rule.label}</span>
                  <span className="font-mono-nums font-bold text-[var(--hp-cyan)]">
                    +{rule.xpAmount} XP
                  </span>
                </div>
                <p className="mt-1 text-[var(--hp-muted)]">{rule.description}</p>
                <div className="mt-1 text-[11px] text-[var(--hp-muted)]">
                  Daily cap: {rule.dailyCap === null ? 'Milestone-based' : `${rule.dailyCap} per day`}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
