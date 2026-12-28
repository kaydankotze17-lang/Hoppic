/**
 * @file src/components/HopQuestsAndBoard.tsx
 * @description Free server-backed Daily/Weekly HopQuests tracker & Community Leaderboards
 * (Top HopXP, Active HopStreaks, Most Creator Kudos, Challenge Champions).
 */

import React, { useEffect, useState } from 'react';
import {
  Award,
  CheckCircle2,
  Flame,
  Gift,
  Heart,
  Loader2,
  Sparkles,
  Trophy,
} from 'lucide-react';
import { apiRequest } from '../lib/api';
import type {
  CommunityLeaderboardBundle,
  HopQuestsSummary,
  PrivateAccountDetails,
} from '../shared/types';
import { ReferralInviteCard } from './ReferralInviteCard';

interface HopQuestsAndBoardProps {
  currentUser: PrivateAccountDetails | null;
  mode: 'quests' | 'leaderboard';
  onRequireAuth: () => void;
  onUserUpdated?: (user: PrivateAccountDetails) => void;
  onOpenCreatorProfile?: (userId: string) => void;
}

export const HopQuestsAndBoard: React.FC<HopQuestsAndBoardProps> = ({
  currentUser,
  mode,
  onRequireAuth,
  onUserUpdated,
  onOpenCreatorProfile,
}) => {
  const [quests, setQuests] = useState<HopQuestsSummary | null>(null);
  const [board, setBoard] = useState<CommunityLeaderboardBundle | null>(null);
  const [boardTab, setBoardTab] = useState<'xp' | 'streaks' | 'kudos' | 'challenges'>('xp');
  const [loading, setLoading] = useState(true);
  const [claimingId, setClaimingId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function loadData() {
    setLoading(true);
    setError(null);
    try {
      if (mode === 'quests') {
        if (!currentUser) {
          setQuests(null);
          return;
        }
        const res = await apiRequest<{ summary: HopQuestsSummary }>('/api/engagement/quests');
        setQuests(res.summary);
      } else {
        const res = await apiRequest<{ leaderboard: CommunityLeaderboardBundle }>(
          '/api/engagement/leaderboard',
        );
        setBoard(res.leaderboard);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to load engagement data.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadData();
  }, [mode, currentUser?.id]);

  async function handleClaimQuest(questId: string) {
    if (!currentUser) {
      onRequireAuth();
      return;
    }
    setClaimingId(questId);
    setFeedback(null);
    setError(null);
    try {
      const res = await apiRequest<{
        xpAwarded: number;
        summary: HopQuestsSummary;
        user?: PrivateAccountDetails;
      }>(`/api/engagement/quests/${encodeURIComponent(questId)}/claim`, {
        method: 'POST',
      });
      setQuests(res.summary);
      setFeedback(`Claimed +${res.xpAwarded} free HopXP!`);
      if (onUserUpdated && res.user) {
        onUserUpdated(res.user);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to claim quest reward.');
    } finally {
      setClaimingId(null);
    }
  }

  if (mode === 'quests') {
    if (!currentUser) {
      return (
        <div className="hp-panel-surface rounded-2xl border border-[var(--hp-border)] p-8 text-center">
          <Gift className="mx-auto h-10 w-10 text-[#00CFFF]" />
          <h2 className="mt-3 text-lg font-bold">Daily &amp; Weekly HopQuests</h2>
          <p className="mt-1 text-xs text-[var(--hp-muted)]">
            Sign in to track real daily watches, reactions, saves, and constructive comments for free HopXP rewards.
          </p>
          <button
            type="button"
            onClick={onRequireAuth}
            className="mt-4 min-h-[42px] rounded-xl bg-[#1677FF] px-5 text-xs font-semibold text-white"
          >
            Sign In to Track Quests
          </button>
        </div>
      );
    }

    if (loading) {
      return (
        <div className="hp-panel-surface flex min-h-[200px] items-center justify-center rounded-2xl border border-[var(--hp-border)] text-sm text-[var(--hp-muted)]">
          <Loader2 className="mr-2 h-4 w-4 animate-spin" />
          <span>Loading your HopQuests...</span>
        </div>
      );
    }

    return (
      <div className="space-y-4">
        {feedback && (
          <div className="rounded-xl border border-emerald-400/40 bg-emerald-500/15 px-4 py-2.5 text-xs font-medium text-emerald-200">
            {feedback}
          </div>
        )}
        {error && (
          <div className="rounded-xl border border-rose-400/40 bg-rose-500/15 px-4 py-2.5 text-xs text-rose-200">
            {error}
          </div>
        )}
        {quests && (
          <>
            <div className="hp-panel-surface flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--hp-border)] p-4">
              <div>
                <h2 className="flex items-center gap-2 text-base font-bold text-[#B8E7FF]">
                  <Sparkles className="h-4 w-4 text-[#00CFFF]" />
                  <span>Daily &amp; Weekly HopQuests</span>
                </h2>
                <p className="mt-0.5 text-xs text-[var(--hp-muted)]">
                  Completed {quests.completedCount}/{quests.quests.length} quests · Window:{' '}
                  <span className="font-mono-nums">{quests.dailyKey}</span>
                </p>
              </div>
              {(() => {
                const claimableXp = quests.quests
                  .filter((q) => q.completed && !q.claimed)
                  .reduce((sum, q) => sum + q.rewardXp, 0);
                return (
                  <div className="rounded-xl border border-[#00CFFF]/35 bg-[#1677FF]/15 px-3.5 py-2 text-xs font-semibold text-[#B8E7FF]">
                    {claimableXp > 0
                      ? `+${claimableXp} HopXP ready to claim`
                      : `${quests.claimedCount} claimed · ${quests.totalXpAvailable} XP total`}
                  </div>
                );
              })()}
            </div>

            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              {quests.quests.map((q) => {
                const pct = Math.min(100, Math.round((q.progress / Math.max(1, q.target)) * 100));
                const canClaim = q.completed && !q.claimed;
                return (
                  <div
                    key={q.id}
                    className={`rounded-2xl border p-4 transition-colors ${
                      q.claimed
                        ? 'border-emerald-400/35 bg-emerald-500/10'
                        : canClaim
                        ? 'border-[#00CFFF]/50 bg-[#123B68]/40'
                        : 'border-[var(--hp-border)] bg-[var(--hp-surface)]'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <span className="inline-block rounded bg-[var(--hp-bg)] px-2 py-0.5 text-[10px] font-bold uppercase text-[#00CFFF]">
                          {q.period}
                        </span>
                        <h3 className="mt-1.5 text-sm font-bold text-[var(--hp-text)]">{q.title}</h3>
                        <p className="mt-0.5 text-xs text-[var(--hp-muted)]">{q.description}</p>
                      </div>
                      <span className="shrink-0 font-mono-nums text-xs font-bold text-[#75AFFF]">
                        +{q.rewardXp} XP
                      </span>
                    </div>

                    <div className="mt-3 space-y-1.5">
                      <div className="flex items-center justify-between text-[11px] font-mono-nums text-[var(--hp-muted)]">
                        <span>
                          Progress: {q.progress} / {q.target}
                        </span>
                        <span>{pct}%</span>
                      </div>
                      <div className="h-2 overflow-hidden rounded-full bg-[var(--hp-bg)]">
                        <div
                          className={`h-full transition-all duration-300 ${
                            q.claimed ? 'bg-emerald-400' : 'bg-[#00CFFF]'
                          }`}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>

                    <div className="mt-3 flex items-center justify-between gap-2">
                      <span className="text-[11px] text-[var(--hp-muted)]">{q.rewardLabel}</span>
                      {q.claimed ? (
                        <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-300">
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          Claimed
                        </span>
                      ) : canClaim ? (
                        <button
                          type="button"
                          disabled={claimingId === q.id}
                          onClick={() => void handleClaimQuest(q.id)}
                          className="min-h-[34px] rounded-lg bg-[#00CFFF] px-3.5 text-xs font-bold text-[#071426] hover:bg-[#75AFFF] disabled:opacity-50"
                        >
                          {claimingId === q.id ? 'Claiming...' : `Claim +${q.rewardXp} XP`}
                        </button>
                      ) : (
                        <span className="text-[11px] text-[var(--hp-muted)]">In progress</span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </>
        )}
        <ReferralInviteCard currentUser={currentUser} onUserUpdated={onUserUpdated} />
      </div>
    );
  }

  // Community Leaderboards mode
  const activeRows =
    !board
      ? []
      : boardTab === 'xp'
      ? board.xpLeaders
      : boardTab === 'streaks'
      ? board.streakLeaders
      : boardTab === 'kudos'
      ? board.kudosLeaders
      : board.challengeLeaders;

  return (
    <div className="space-y-4">
      <div className="hp-panel-surface rounded-2xl border border-[var(--hp-border)] p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="flex items-center gap-2 text-base font-bold text-[#B8E7FF]">
              <Trophy className="h-4 w-4 text-[#00CFFF]" />
              <span>HopPic Community Leaderboards</span>
            </h2>
            <p className="mt-0.5 text-xs text-[var(--hp-muted)]">
              Celebrating active creators, streak keepers, and community Kudos—100% earned through real participation.
            </p>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {(
              [
                { id: 'xp', label: 'Top HopXP', icon: Award },
                { id: 'streaks', label: 'HopStreaks', icon: Flame },
                { id: 'kudos', label: 'Creator Kudos', icon: Heart },
                { id: 'challenges', label: 'Challenges', icon: Trophy },
              ] as const
            ).map((t) => {
              const Icon = t.icon;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setBoardTab(t.id)}
                  className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-lg px-3 text-xs font-semibold ${
                    boardTab === t.id
                      ? 'bg-[#1677FF] text-white'
                      : 'border border-[var(--hp-border)] bg-[var(--hp-bg)] text-[var(--hp-muted)] hover:text-[var(--hp-text)]'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  <span>{t.label}</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {loading ? (
        <div className="hp-panel-surface flex min-h-[180px] items-center justify-center rounded-2xl border border-[var(--hp-border)] text-sm text-[var(--hp-muted)]">
          <Loader2 className="mr-2 h-4 w-4 animate-spin" />
          <span>Loading community rankings...</span>
        </div>
      ) : error ? (
        <div className="rounded-xl border border-rose-400/40 bg-rose-500/15 p-4 text-xs text-rose-200">
          {error}
        </div>
      ) : activeRows.length === 0 ? (
        <div className="hp-panel-surface rounded-2xl border border-[var(--hp-border)] p-8 text-center text-xs text-[var(--hp-muted)]">
          No leaderboard activity recorded yet—earn HopXP, keep streaks, or award Kudos to take #1!
        </div>
      ) : (
        <div className="divide-y divide-[var(--hp-border)] overflow-hidden rounded-2xl border border-[var(--hp-border)] bg-[var(--hp-surface)]">
          {activeRows.map((entry) => (
            <button
              key={entry.user.id}
              type="button"
              onClick={() => onOpenCreatorProfile?.(entry.user.id)}
              className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left transition-colors hover:bg-[var(--hp-surface-2)]/70"
            >
              <div className="flex min-w-0 items-center gap-3">
                <span
                  className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg font-mono-nums text-xs font-bold ${
                    entry.rank === 1
                      ? 'bg-amber-500/20 text-amber-300 border border-amber-400/40'
                      : entry.rank === 2
                      ? 'bg-slate-400/20 text-slate-200'
                      : entry.rank === 3
                      ? 'bg-orange-500/20 text-orange-300'
                      : 'bg-[var(--hp-bg)] text-[var(--hp-muted)]'
                  }`}
                >
                  #{entry.rank}
                </span>
                {entry.user.avatarUrl ? (
                  <img
                    src={entry.user.avatarUrl}
                    alt={entry.user.displayName}
                    referrerPolicy="no-referrer"
                    className="h-9 w-9 shrink-0 rounded-full object-cover border border-[var(--hp-border)]"
                  />
                ) : (
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#123B68] text-xs font-bold text-[#B8E7FF]">
                    {entry.user.displayName.slice(0, 2).toUpperCase()}
                  </span>
                )}
                <div className="min-w-0">
                  <div className="truncate text-sm font-semibold text-[var(--hp-text)]">
                    {entry.user.displayName}
                    {currentUser?.id === entry.user.id && (
                      <span className="ml-2 rounded bg-[#00CFFF]/20 px-1.5 py-0.5 text-[10px] text-[#00CFFF]">
                        You
                      </span>
                    )}
                  </div>
                  <div className="truncate text-xs text-[var(--hp-muted)]">
                    @{entry.user.username}
                  </div>
                </div>
              </div>
              <div className="shrink-0 font-mono-nums text-sm font-bold text-[#00CFFF]">
                {entry.metricLabel}
              </div>
            </button>
          ))}
        </div>
      )}
    </div>
  );
};
