/**
 * @file src/components/HopPicWrappedView.tsx
 * @description Discord Checkpoint / Spotify Wrapped style interactive yearly HopPic recap
 * backed 100% by real watch history, reactions, Creator Kudos, HopStreaks, and HopEvolution data.
 */

import React, { useEffect, useState } from 'react';
import {
  Award,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  Copy,
  Download,
  Flame,
  Heart,
  Loader2,
  Music2,
  RotateCcw,
  Sparkles,
  Trophy,
  UserCheck,
  Video,
} from 'lucide-react';
import { apiRequest } from '../lib/api';
import { copyTextToClipboard } from '../lib/share';
import type { PrivateAccountDetails, WrappedYearSummary } from '../shared/types';

interface HopPicWrappedViewProps {
  currentUser: PrivateAccountDetails | null;
  onRequireAuth: () => void;
  onOpenCreatorProfile: (userId: string) => void;
  onOpenFeed: () => void;
}

const SLIDE_COUNT = 6;

export const HopPicWrappedView: React.FC<HopPicWrappedViewProps> = ({
  currentUser,
  onRequireAuth,
  onOpenCreatorProfile,
  onOpenFeed,
}) => {
  const currentYear = new Date().getUTCFullYear();
  const [selectedYear, setSelectedYear] = useState<number>(currentYear);
  const [wrapped, setWrapped] = useState<WrappedYearSummary | null>(null);
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [slideIdx, setSlideIdx] = useState(0);
  const [copiedRecap, setCopiedRecap] = useState(false);

  useEffect(() => {
    if (!currentUser) {
      setWrapped(null);
      return;
    }
    let cancelled = false;
    setLoading(true);
    setErr(null);
    apiRequest<{ wrapped: WrappedYearSummary }>(`/api/wrapped/${selectedYear}`)
      .then((res) => {
        if (cancelled) return;
        setWrapped(res.wrapped);
        setSlideIdx(0);
      })
      .catch((e) => {
        if (!cancelled) setErr(e instanceof Error ? e.message : 'Unable to build your Yearly Wrapped.');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [currentUser?.id, selectedYear]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!wrapped) return;
      if (e.key === 'ArrowRight') setSlideIdx((s) => Math.min(SLIDE_COUNT - 1, s + 1));
      if (e.key === 'ArrowLeft') setSlideIdx((s) => Math.max(0, s - 1));
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [wrapped]);

  if (!currentUser) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-12 pb-24">
        <div className="rounded-2xl border border-[var(--hp-border-strong)] bg-gradient-to-br from-[#071426] via-[#123B68]/60 to-[#0B1C32] p-8 text-center text-white shadow-2xl">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl border border-[#00CFFF]/40 bg-[#1677FF]/20">
            <Sparkles className="h-7 w-7 text-[#00CFFF]" />
          </div>
          <h1 className="mt-4 font-display text-2xl font-bold tracking-tight">
            HopPic {currentYear} Wrapped
          </h1>
          <p className="mt-2 text-sm text-white/75">
            Sign in to reveal your real yearly checkpoint—minutes watched, favorite sounds, Creator Kudos, top vibes, and your Creator Archetype card.
          </p>
          <button
            type="button"
            onClick={onRequireAuth}
            className="mt-6 min-h-[44px] rounded-xl bg-[#00CFFF] px-6 text-sm font-bold text-[#071426] hover:bg-[#75AFFF]"
          >
            Sign In to Open Wrapped
          </button>
        </div>
      </div>
    );
  }

  async function handleCopyRecap() {
    if (!wrapped) return;
    const summaryText = [
      `HopPic ${wrapped.year} Wrapped — @${wrapped.username}`,
      `Archetype: ${wrapped.archetype.title} (${wrapped.percentileLabel})`,
      `Watched: ${wrapped.videosWatched} edits (~${wrapped.estimatedMinutesWatched} mins)`,
      wrapped.topTopics[0] ? `Top Vibe: ${wrapped.topTopics[0].label}` : '',
      wrapped.topSound ? `Most-Played Sound: ${wrapped.topSound.title}` : '',
      `Likes & Reactions Sent: ${wrapped.likesGiven + wrapped.reactionsGiven} · Kudos Sent/Received: ${wrapped.kudosGiven}/${wrapped.kudosReceived}`,
      `Best Streak: ${wrapped.streakLongestDays} days · HopXP: ${wrapped.xpTotal} (Lv.${wrapped.xpLevel} ${wrapped.evolutionStageName})`,
    ]
      .filter(Boolean)
      .join('\n');
    const ok = await copyTextToClipboard(summaryText);
    if (ok) {
      setCopiedRecap(true);
      window.setTimeout(() => setCopiedRecap(false), 2400);
    }
  }

  function handleDownloadCardJson() {
    if (!wrapped) return;
    const blob = new Blob([JSON.stringify(wrapped, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `hoppic-wrapped-${wrapped.year}-${wrapped.username}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }

  const availableYears = [currentYear, currentYear - 1];

  return (
    <div className="mx-auto max-w-4xl px-4 pt-5 pb-24 lg:px-8 lg:py-8 space-y-5">
      {/* Header Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--hp-border)] bg-[var(--hp-surface)] p-4">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-gradient-to-br from-[#1677FF] to-[#00CFFF] text-white shadow">
            <Sparkles className="h-5 w-5" />
          </div>
          <div>
            <h1 className="font-display text-lg font-bold text-[var(--hp-text)]">
              HopPic Yearly Wrapped
            </h1>
            <p className="text-xs text-[var(--hp-muted)]">
              Your real creative recap—built strictly from genuine watches, kudos, streaks, and uploads.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {availableYears.map((yr) => (
            <button
              key={yr}
              type="button"
              onClick={() => setSelectedYear(yr)}
              className={`min-h-[36px] rounded-lg px-3.5 font-mono-nums text-xs font-bold transition-colors ${
                selectedYear === yr
                  ? 'bg-[#1677FF] text-white'
                  : 'border border-[var(--hp-border)] bg-[var(--hp-bg)] text-[var(--hp-muted)] hover:text-[var(--hp-text)]'
              }`}
            >
              {yr}
            </button>
          ))}
        </div>
      </div>

      {loading ? (
        <div className="flex min-h-[380px] items-center justify-center rounded-2xl border border-[var(--hp-border)] bg-[var(--hp-surface)] text-sm text-[var(--hp-muted)]">
          <Loader2 className="mr-2 h-5 w-5 animate-spin text-[#00CFFF]" />
          <span>Compiling your {selectedYear} HopPic checkpoint...</span>
        </div>
      ) : err ? (
        <div className="rounded-2xl border border-rose-400/40 bg-rose-500/15 p-6 text-sm text-rose-200">
          {err}
        </div>
      ) : wrapped ? (
        <div className="space-y-4">
          {/* Interactive Checkpoint Story Stage */}
          <div className="relative overflow-hidden rounded-3xl border border-[#00CFFF]/35 bg-gradient-to-br from-[#061121] via-[#0F2A4D] to-[#08172B] p-6 sm:p-8 text-white shadow-2xl min-h-[430px] flex flex-col justify-between">
            {/* Story Progress Bars */}
            <div className="space-y-3">
              <div className="grid grid-cols-6 gap-1.5" role="tablist" aria-label="Wrapped slides">
                {Array.from({ length: SLIDE_COUNT }).map((_, i) => (
                  <button
                    key={i}
                    type="button"
                    aria-label={`Slide ${i + 1} of ${SLIDE_COUNT}`}
                    onClick={() => setSlideIdx(i)}
                    className="h-1.5 overflow-hidden rounded-full bg-white/20"
                  >
                    <div
                      className={`h-full transition-all duration-300 ${
                        i <= slideIdx ? 'w-full bg-[#00CFFF]' : 'w-0'
                      }`}
                    />
                  </button>
                ))}
              </div>
              <div className="flex items-center justify-between text-xs text-white/70">
                <span className="font-mono-nums font-semibold">
                  HOPPIC {wrapped.year} CHECKPOINT · @{wrapped.username}
                </span>
                <span className="font-mono-nums">
                  {slideIdx + 1} / {SLIDE_COUNT}
                </span>
              </div>
            </div>

            {/* Slide Body */}
            <div className="my-6">
              {slideIdx === 0 && (
                <div className="space-y-4">
                  <div className="inline-flex items-center gap-2 rounded-lg border border-[#00CFFF]/40 bg-[#1677FF]/25 px-3 py-1 text-xs font-semibold text-[#B8E7FF]">
                    <Award className="h-3.5 w-3.5 text-[#00CFFF]" />
                    <span>{wrapped.percentileLabel}</span>
                  </div>
                  <h2 className="font-display text-3xl sm:text-4xl font-bold tracking-tight">
                    Your {wrapped.year} on HopPic, {wrapped.displayName}.
                  </h2>
                  <p className="max-w-xl text-sm leading-relaxed text-white/80">
                    {wrapped.hasRealActivity
                      ? `From crisp velocity transitions to late-night sound loops, here is your verified ${wrapped.year} edit footprint.`
                      : `Your ${wrapped.year} timeline is clean and ready—watch edits, send Creator Kudos, or drop a clip to light up every slide.`}
                  </p>
                  <div className="grid grid-cols-2 gap-3 pt-2 sm:grid-cols-4">
                    <div className="rounded-xl border border-white/15 bg-black/30 p-3.5">
                      <div className="font-mono-nums text-2xl font-bold text-[#00CFFF]">
                        {wrapped.videosWatched}
                      </div>
                      <div className="text-[11px] text-white/70">Edits Watched</div>
                    </div>
                    <div className="rounded-xl border border-white/15 bg-black/30 p-3.5">
                      <div className="font-mono-nums text-2xl font-bold text-[#B8E7FF]">
                        {wrapped.xpTotal}
                      </div>
                      <div className="text-[11px] text-white/70">HopXP (Lv.{wrapped.xpLevel})</div>
                    </div>
                    <div className="rounded-xl border border-white/15 bg-black/30 p-3.5">
                      <div className="font-mono-nums text-2xl font-bold text-amber-300">
                        {wrapped.streakLongestDays}d
                      </div>
                      <div className="text-[11px] text-white/70">Best Streak</div>
                    </div>
                    <div className="rounded-xl border border-white/15 bg-black/30 p-3.5">
                      <div className="font-mono-nums text-2xl font-bold text-emerald-300">
                        {wrapped.kudosGiven + wrapped.kudosReceived}
                      </div>
                      <div className="text-[11px] text-white/70">Total Kudos</div>
                    </div>
                  </div>
                </div>
              )}

              {slideIdx === 1 && (
                <div className="space-y-4">
                  <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#00CFFF]">
                    <Clock className="h-4 w-4" />
                    <span>Watch Rhythm &amp; Peak Hours</span>
                  </div>
                  <h2 className="font-display text-3xl sm:text-4xl font-bold">
                    {wrapped.estimatedMinutesWatched} minutes locked into edits
                  </h2>
                  <p className="text-sm text-white/80">
                    Across <strong>{wrapped.videosWatched}</strong> watched clips and{' '}
                    <strong>{wrapped.streakActiveDaysInYear}</strong> active days in {wrapped.year}.
                  </p>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 pt-2">
                    <div className="rounded-xl border border-white/15 bg-black/35 p-4">
                      <div className="text-xs text-white/65">Your Peak Window</div>
                      <div className="mt-1 text-xl font-bold text-[#00CFFF]">
                        {wrapped.peakHourLabel}
                      </div>
                    </div>
                    <div className="rounded-xl border border-white/15 bg-black/35 p-4">
                      <div className="text-xs text-white/65">Clips Uploaded by You</div>
                      <div className="mt-1 font-mono-nums text-xl font-bold text-white">
                        {wrapped.videosUploaded} uploads · {wrapped.likesReceived} likes earned
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {slideIdx === 2 && (
                <div className="space-y-4">
                  <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#00CFFF]">
                    <Music2 className="h-4 w-4" />
                    <span>Your Top Vibes &amp; Sounds</span>
                  </div>
                  <h2 className="font-display text-3xl font-bold">
                    {wrapped.topTopics[0]
                      ? `#1 Vibe: ${wrapped.topTopics[0].label}`
                      : 'Discover Your Signature Vibe'}
                  </h2>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div className="rounded-xl border border-white/15 bg-black/35 p-4 space-y-2">
                      <div className="text-xs text-white/65">Favorite Edit Category</div>
                      <div className="text-lg font-bold text-[#B8E7FF]">
                        {wrapped.topCategories[0]?.label || 'Exploring All Edits'}
                      </div>
                      {wrapped.topTopics.length > 0 && (
                        <div className="flex flex-wrap gap-1.5 pt-1">
                          {wrapped.topTopics.map((t, i) => (
                            <span
                              key={t.label}
                              className="rounded-md border border-white/15 bg-white/10 px-2 py-0.5 text-[11px] font-medium"
                            >
                              #{i + 1} {t.label} ({t.count})
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                    <div className="rounded-xl border border-white/15 bg-black/35 p-4 space-y-2">
                      <div className="text-xs text-white/65">Most-Played Sound</div>
                      <div className="text-lg font-bold text-[#00CFFF]">
                        {wrapped.topSound?.title || 'Original Audio & Mixes'}
                      </div>
                      {wrapped.topCategories.length > 0 && (
                        <p className="text-xs text-white/70">
                          Top categories: {wrapped.topCategories.map((c) => `${c.label} (${c.count})`).join(' · ')}
                        </p>
                      )}
                    </div>
                  </div>
                </div>
              )}

              {slideIdx === 3 && (
                <div className="space-y-4">
                  <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#00CFFF]">
                    <Heart className="h-4 w-4" />
                    <span>Community Spark &amp; Creator Kudos</span>
                  </div>
                  <h2 className="font-display text-3xl font-bold">
                    {wrapped.likesGiven + wrapped.reactionsGiven + wrapped.kudosGiven} positive sparks sent
                  </h2>
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                    <div className="rounded-xl border border-white/15 bg-black/35 p-3">
                      <div className="font-mono-nums text-xl font-bold">{wrapped.likesGiven}</div>
                      <div className="text-[11px] text-white/70">Likes Given</div>
                    </div>
                    <div className="rounded-xl border border-white/15 bg-black/35 p-3">
                      <div className="font-mono-nums text-xl font-bold">{wrapped.reactionsGiven}</div>
                      <div className="text-[11px] text-white/70">Live Reactions</div>
                    </div>
                    <div className="rounded-xl border border-white/15 bg-black/35 p-3">
                      <div className="font-mono-nums text-xl font-bold text-[#00CFFF]">{wrapped.kudosGiven}</div>
                      <div className="text-[11px] text-white/70">Kudos Awarded</div>
                    </div>
                    <div className="rounded-xl border border-white/15 bg-black/35 p-3">
                      <div className="font-mono-nums text-xl font-bold text-emerald-300">{wrapped.commentsPosted}</div>
                      <div className="text-[11px] text-white/70">Comments Posted</div>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/15 bg-black/35 p-4">
                    <div>
                      <div className="text-xs text-white/65">Most-Watched Creator</div>
                      {wrapped.topCreator ? (
                        <button
                          type="button"
                          onClick={() => onOpenCreatorProfile(wrapped.topCreator!.userId)}
                          className="mt-1 inline-flex items-center gap-2 text-base font-bold text-[#B8E7FF] hover:underline"
                        >
                          <UserCheck className="h-4 w-4 text-[#00CFFF]" />
                          <span>
                            {wrapped.topCreator.displayName} (@{wrapped.topCreator.username}) · {wrapped.topCreator.watchesCount} watches
                          </span>
                        </button>
                      ) : (
                        <div className="mt-1 text-sm text-white/80">Watch creators on For You to crown your #1</div>
                      )}
                    </div>
                    {wrapped.kudosReceived > 0 && (
                      <div className="rounded-lg border border-[#00CFFF]/35 bg-[#1677FF]/20 px-3 py-1.5 text-xs">
                        Creator Kudos Earned: <strong>{wrapped.kudosReceived}</strong>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {slideIdx === 4 && (
                <div className="space-y-4">
                  <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-amber-300">
                    <Flame className="h-4 w-4" />
                    <span>HopStreaks, Challenges &amp; Evolution</span>
                  </div>
                  <h2 className="font-display text-3xl font-bold">
                    Stage: {wrapped.evolutionStageName}
                  </h2>
                  <p className="text-sm text-white/80">
                    Saved <strong>{wrapped.savesMade}</strong> clips, posted{' '}
                    <strong>{wrapped.commentsPosted}</strong> comments, and entered{' '}
                    <strong>{wrapped.challengesJoined}</strong> HopChallenges in {wrapped.year}.
                  </p>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 pt-1">
                    <div className="rounded-xl border border-amber-400/35 bg-amber-500/15 p-4">
                      <div className="text-xs text-amber-200/80">Active Days / Best Streak</div>
                      <div className="mt-1 font-mono-nums text-2xl font-bold text-amber-300">
                        {wrapped.streakActiveDaysInYear}d / {wrapped.streakLongestDays}d
                      </div>
                    </div>
                    <div className="rounded-xl border border-white/15 bg-black/35 p-4">
                      <div className="text-xs text-white/65">HopXP Rank</div>
                      <div className="mt-1 font-mono-nums text-2xl font-bold text-[#00CFFF]">
                        Lv. {wrapped.xpLevel} ({wrapped.xpTotal})
                      </div>
                    </div>
                    <div className="rounded-xl border border-white/15 bg-black/35 p-4">
                      <div className="text-xs text-white/65">Creator Recognition</div>
                      <div className="mt-1 font-mono-nums text-2xl font-bold text-white">
                        {wrapped.likesReceived} likes · {wrapped.kudosReceived} kudos
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {slideIdx === 5 && (
                <div className="space-y-4">
                  <div className="inline-flex items-center gap-2 rounded-lg border border-[#00CFFF]/45 bg-[#00CFFF]/15 px-3 py-1 text-xs font-bold text-[#00CFFF]">
                    <Trophy className="h-3.5 w-3.5" />
                    <span>{wrapped.archetype.badgeLabel}</span>
                  </div>
                  <h2 className="font-display text-3xl sm:text-4xl font-bold">
                    {wrapped.archetype.title}
                  </h2>
                  <p className="max-w-2xl text-sm text-white/85">{wrapped.archetype.tagline}</p>

                  <div className="rounded-2xl border border-white/15 bg-black/35 p-4 space-y-2">
                    <div className="text-xs font-semibold uppercase tracking-wider text-[#B8E7FF]">
                      Your {wrapped.year} Highlights
                    </div>
                    <ul className="space-y-1.5 text-xs text-white/85">
                      {wrapped.funFacts.map((fact) => (
                        <li key={fact} className="flex items-start gap-2">
                          <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[#00CFFF]" />
                          <span>{fact}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => void handleCopyRecap()}
                      className="inline-flex min-h-[40px] items-center gap-2 rounded-xl bg-[#00CFFF] px-4 text-xs font-bold text-[#071426] hover:bg-[#75AFFF]"
                    >
                      {copiedRecap ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                      <span>{copiedRecap ? 'Copied Recap!' : 'Copy Shareable Recap'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleDownloadCardJson}
                      className="inline-flex min-h-[40px] items-center gap-2 rounded-xl border border-white/25 bg-black/40 px-4 text-xs font-semibold text-white hover:bg-black/60"
                    >
                      <Download className="h-4 w-4" />
                      <span>Export Wrapped JSON</span>
                    </button>
                    <button
                      type="button"
                      onClick={onOpenFeed}
                      className="inline-flex min-h-[40px] items-center gap-2 rounded-xl border border-white/20 bg-white/10 px-4 text-xs font-semibold text-white hover:bg-white/20"
                    >
                      <Video className="h-4 w-4" />
                      <span>Keep Watching Feed</span>
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* Footer Navigation */}
            <div className="flex items-center justify-between gap-3 border-t border-white/15 pt-4">
              <button
                type="button"
                disabled={slideIdx === 0}
                onClick={() => setSlideIdx((s) => Math.max(0, s - 1))}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-white/20 bg-black/35 px-4 text-xs font-semibold text-white disabled:opacity-40"
              >
                <ChevronLeft className="h-4 w-4" />
                <span>Previous</span>
              </button>
              <button
                type="button"
                onClick={() => setSlideIdx(0)}
                className="inline-flex min-h-[36px] items-center gap-1 text-xs text-white/70 hover:text-white"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>Replay</span>
              </button>
              <button
                type="button"
                onClick={() => setSlideIdx((s) => (s + 1) % SLIDE_COUNT)}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[#1677FF] px-5 text-xs font-semibold text-white hover:bg-[#1677FF]/90"
              >
                <span>{slideIdx === SLIDE_COUNT - 1 ? 'Start Over' : 'Next Slide'}</span>
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
};
