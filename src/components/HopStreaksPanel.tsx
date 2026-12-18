/**
 * @file src/components/HopStreaksPanel.tsx
 * @description Segment 2 — HopStreaks daily consistency view with local timezone calendar,
 * non-punitive free freeze protection, milestones (3–100 days), and opt-in mutual-friend streaks.
 */

import React, { useEffect, useMemo, useState } from 'react';
import { Calendar, CheckCircle2, Flame, Loader2, Shield, Snowflake, Users } from 'lucide-react';
import { apiRequest } from '../lib/api';
import type { HopStreakSummary } from '../shared/types';

interface HopStreaksPanelProps {
  isOwnProfile: boolean;
  onUpdatedUser?: () => void;
}

export const HopStreaksPanel: React.FC<HopStreaksPanelProps> = ({ isOwnProfile, onUpdatedUser }) => {
  const [summary, setSummary] = useState<HopStreakSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [busyAction, setBusyAction] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const detectedTz = useMemo(() => {
    try {
      return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
    } catch {
      return 'UTC';
    }
  }, []);

  async function loadStreaks() {
    if (!isOwnProfile) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const res = await apiRequest<{ summary: HopStreakSummary }>(
        `/api/streaks/me?timeZone=${encodeURIComponent(detectedTz)}`,
      );
      setSummary(res.summary);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load HopStreaks.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadStreaks();
  }, [isOwnProfile, detectedTz]);

  async function handleUseFreeze() {
    if (busyAction) return;
    setBusyAction(true);
    setError(null);
    setFeedback(null);
    try {
      const res = await apiRequest<{ summary: HopStreakSummary; frozenDay: string }>('/api/streaks/freeze', {
        method: 'POST',
      });
      setSummary(res.summary);
      setFeedback(`Free streak freeze applied to ${res.frozenDay}. Take a breath anytime—consistency stays welcoming.`);
      onUpdatedUser?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not apply freeze.');
    } finally {
      setBusyAction(false);
    }
  }

  async function handleToggleFriendOptIn() {
    if (!summary || busyAction) return;
    setBusyAction(true);
    setError(null);
    try {
      const res = await apiRequest<{ summary: HopStreakSummary }>('/api/streaks/settings', {
        method: 'PATCH',
        body: JSON.stringify({
          timeZone: detectedTz,
          friendStreakOptIn: !summary.friendStreakOptIn,
        }),
      });
      setSummary(res.summary);
      onUpdatedUser?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update friend streak setting.');
    } finally {
      setBusyAction(false);
    }
  }

  // Build 28-day rolling local calendar grid
  const calendarDays = useMemo(() => {
    if (!summary) return [];
    const activeSet = new Set(summary.activeDays);
    const frozenSet = new Set(summary.frozenDays);
    const [y, m, d] = summary.todayLocalDay.split('-').map(Number);
    const anchorMs = Date.UTC(y || 2026, (m || 1) - 1, d || 1, 12, 0, 0);
    const items: Array<{ day: string; label: string; state: 'active' | 'freeze' | 'idle'; isToday: boolean }> = [];
    for (let i = 27; i >= 0; i -= 1) {
      const dt = new Date(anchorMs - i * 86_400_000);
      const day = `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}-${String(
        dt.getUTCDate(),
      ).padStart(2, '0')}`;
      items.push({
        day,
        label: String(dt.getUTCDate()),
        state: activeSet.has(day) ? 'active' : frozenSet.has(day) ? 'freeze' : 'idle',
        isToday: i === 0,
      });
    }
    return items;
  }, [summary]);

  if (!isOwnProfile) {
    return (
      <div className="hp-panel-surface rounded-xl border border-[var(--hp-border)] p-6 text-sm text-[var(--hp-muted)]">
        Personal HopStreak calendars remain private to the account owner unless both mutual friends opt into Friend Streaks.
      </div>
    );
  }

  if (loading) {
    return (
      <div className="hp-panel-surface flex min-h-[180px] items-center justify-center rounded-xl border border-[var(--hp-border)] text-sm text-[var(--hp-muted)]">
        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
        Loading HopStreaks...
      </div>
    );
  }

  if (!summary) {
    return (
      <div className="hp-panel-surface rounded-xl border border-[var(--hp-border)] p-6 text-sm text-[var(--hp-muted)]">
        {error || 'Unable to load HopStreaks right now.'}
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Main Streak Header */}
      <div className="hp-panel-surface rounded-xl border border-[var(--hp-border)] bg-gradient-to-br from-[#071426]/85 via-[#123B68]/40 to-[#1677FF]/15 p-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <div className="flex h-12 w-12 items-center justify-center rounded-xl border border-[#00CFFF]/40 bg-[#1677FF]/20 text-[#00CFFF]">
              <Flame className="h-6 w-6" />
            </div>
            <div>
              <div className="text-xs font-semibold uppercase tracking-wider text-[#75AFFF]">
                HopStreaks · {summary.timeZone}
              </div>
              <div className="mt-0.5 flex items-baseline gap-3">
                <span className="font-mono-nums text-3xl font-bold text-[#B8E7FF]">
                  {summary.currentStreak}
                </span>
                <span className="text-sm text-[var(--hp-muted)]">
                  {summary.currentStreak === 1 ? 'day current streak' : 'days current streak'}
                </span>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="rounded-lg border border-[var(--hp-border)] bg-[var(--hp-bg)]/70 px-3.5 py-2 text-right">
              <div className="text-[11px] text-[var(--hp-muted)]">Longest Streak</div>
              <div className="font-mono-nums text-base font-bold text-[var(--hp-text)]">
                {summary.longestStreak} days
              </div>
            </div>
            <div className="rounded-lg border border-[var(--hp-border)] bg-[var(--hp-bg)]/70 px-3.5 py-2 text-right">
              <div className="text-[11px] text-[var(--hp-muted)]">Free Freezes</div>
              <div className="font-mono-nums text-base font-bold text-[#00CFFF]">
                {summary.availableFreezes} / {summary.maxFreezes}
              </div>
            </div>
          </div>
        </div>

        <p className="mt-3 text-xs text-[var(--hp-muted)]">
          Earned through genuine creative actions—publishing edits, thoughtful comments, collaborating, or joining rooms. Multiple actions in one local day count once; taking a break never erases your longest streak.
        </p>

        <div className="mt-4 flex flex-wrap items-center gap-2.5">
          <span
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold ${
              summary.activeToday
                ? 'border border-emerald-400/35 bg-emerald-500/15 text-emerald-300'
                : 'border border-[var(--hp-border)] bg-[var(--hp-bg)] text-[var(--hp-muted)]'
            }`}
          >
            <CheckCircle2 className="h-3.5 w-3.5" />
            {summary.activeToday ? 'Completed today’s activity' : 'No activity yet today—no pressure'}
          </span>

          <button
            type="button"
            disabled={busyAction || summary.availableFreezes <= 0}
            onClick={() => void handleUseFreeze()}
            className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-[#00CFFF]/40 bg-[#123B68]/60 px-3 text-xs font-semibold text-[#B8E7FF] hover:bg-[#123B68] disabled:opacity-50"
          >
            <Snowflake className="h-3.5 w-3.5 text-[#00CFFF]" />
            <span>Protect Yesterday (Free Freeze)</span>
          </button>
        </div>

        {feedback && <p className="mt-3 text-xs text-emerald-300">{feedback}</p>}
        {error && <p className="mt-3 text-xs text-rose-300">{error}</p>}
      </div>

      {/* 28-Day Local Activity Calendar */}
      <div className="hp-panel-surface rounded-xl border border-[var(--hp-border)] p-5">
        <div className="flex items-center justify-between gap-2">
          <h3 className="flex items-center gap-2 text-sm font-semibold">
            <Calendar className="h-4 w-4 text-[#00CFFF]" />
            <span>28-Day Consistency Calendar</span>
          </h3>
          <div className="flex items-center gap-3 text-[11px] text-[var(--hp-muted)]">
            <span className="inline-flex items-center gap-1">
              <span className="h-2.5 w-2.5 rounded-sm bg-[#1677FF]" /> Active
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="h-2.5 w-2.5 rounded-sm bg-[#00CFFF]/50" /> Frozen
            </span>
          </div>
        </div>
        <div className="mt-4 grid grid-cols-7 gap-2">
          {calendarDays.map((item) => (
            <div
              key={item.day}
              title={`${item.day}: ${item.state}`}
              className={`flex h-10 flex-col items-center justify-center rounded-lg border font-mono-nums text-xs ${
                item.state === 'active'
                  ? 'border-[#1677FF] bg-[#1677FF]/25 font-bold text-[#B8E7FF]'
                  : item.state === 'freeze'
                  ? 'border-[#00CFFF]/60 bg-[#00CFFF]/15 font-semibold text-[#B8E7FF]'
                  : 'border-[var(--hp-border)] bg-[var(--hp-bg)] text-[var(--hp-muted)]'
              } ${item.isToday ? 'ring-1 ring-[#00CFFF]' : ''}`}
            >
              <span>{item.label}</span>
              {item.state === 'freeze' && <Snowflake className="h-2.5 w-2.5 text-[#00CFFF]" />}
            </div>
          ))}
        </div>
      </div>

      {/* Milestones */}
      <div className="hp-panel-surface rounded-xl border border-[var(--hp-border)] p-5">
        <h3 className="flex items-center gap-2 text-sm font-semibold">
          <Shield className="h-4 w-4 text-[#75AFFF]" />
          <span>Consistency Milestones (100% Free)</span>
        </h3>
        <div className="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-3">
          {summary.milestones.map((ms) => (
            <div
              key={ms.id}
              className={`rounded-lg border p-3 ${
                ms.reached
                  ? 'border-[#00CFFF]/45 bg-[#123B68]/40'
                  : 'border-[var(--hp-border)] bg-[var(--hp-bg)] opacity-75'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono-nums text-sm font-bold text-[#B8E7FF]">{ms.days}d</span>
                {ms.reached && <CheckCircle2 className="h-4 w-4 text-emerald-400" />}
              </div>
              <div className="mt-1 text-xs font-semibold">{ms.label}</div>
              <div className="mt-0.5 text-[11px] text-[var(--hp-muted)]">{ms.rewardLabel}</div>
            </div>
          ))}
        </div>
      </div>

      {/* Mutual Friend Streaks (Opt-In Only) */}
      <div className="hp-panel-surface rounded-xl border border-[var(--hp-border)] p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="flex items-center gap-2 text-sm font-semibold">
              <Users className="h-4 w-4 text-[#00CFFF]" />
              <span>Optional Friend Consistency</span>
            </h3>
            <p className="mt-0.5 text-xs text-[var(--hp-muted)]">
              Only mutual friends who both opt in can see overlapping active days. Never pressures daily DMs.
            </p>
          </div>
          <button
            type="button"
            disabled={busyAction}
            onClick={() => void handleToggleFriendOptIn()}
            className={`min-h-[38px] rounded-lg px-3.5 text-xs font-semibold ${
              summary.friendStreakOptIn
                ? 'bg-[#1677FF] text-white'
                : 'border border-[var(--hp-border)] bg-[var(--hp-bg)] text-[var(--hp-text)]'
            }`}
          >
            {summary.friendStreakOptIn ? 'Opted In (Disable)' : 'Opt In to Friend Streaks'}
          </button>
        </div>

        {summary.friendStreakOptIn && (
          <div className="mt-4 space-y-2">
            {summary.friendStreaks.length === 0 ? (
              <p className="text-xs text-[var(--hp-muted)]">
                None of your mutual friends have opted in yet.
              </p>
            ) : (
              summary.friendStreaks.map((fs) => (
                <div
                  key={fs.friendId}
                  className="flex items-center justify-between rounded-lg border border-[var(--hp-border)] bg-[var(--hp-bg)] p-3"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    {fs.avatarUrl ? (
                      <img src={fs.avatarUrl} alt={fs.displayName} className="h-8 w-8 rounded-full object-cover" />
                    ) : (
                      <div className="flex h-8 w-8 items-center justify-center rounded-full bg-[#123B68] text-xs font-bold text-[#B8E7FF]">
                        {fs.displayName.slice(0, 2).toUpperCase()}
                      </div>
                    )}
                    <div className="min-w-0">
                      <div className="truncate text-sm font-semibold">{fs.displayName}</div>
                      <div className="truncate text-xs text-[var(--hp-muted)]">@{fs.username}</div>
                    </div>
                  </div>
                  <div className="text-right font-mono-nums text-xs">
                    <div className="font-bold text-[#00CFFF]">{fs.sharedStreakDays} shared days</div>
                    <div className="text-[var(--hp-muted)]">{fs.friendCurrentStreak}d streak</div>
                  </div>
                </div>
              ))
            )}
          </div>
        )}
      </div>
    </div>
  );
};
