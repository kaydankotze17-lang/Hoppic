/**
 * @file src/components/HopPicWrappedView.tsx
 * @description Full-screen immersive 2026 HopPic Wrapped story experience with frozen snapshot
 * (never updates after viewing), chill ambient lo-fi synth music, and brand-new account gating.
 */

import React, { useEffect, useRef, useState } from 'react';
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
  Lock,
  Music2,
  RotateCcw,
  Sparkles,
  Trophy,
  UserCheck,
  Video,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { apiRequest } from '../lib/api';
import { ChillMusicPlayer } from '../lib/chillAudio';
import { copyTextToClipboard } from '../lib/share';
import type { PrivateAccountDetails, WrappedYearSummary } from '../shared/types';

interface HopPicWrappedViewProps {
  currentUser: PrivateAccountDetails | null;
  onRequireAuth: () => void;
  onOpenCreatorProfile: (userId: string) => void;
  onOpenFeed: () => void;
  onClose?: () => void;
}

const SLIDE_COUNT = 6;
const WRAPPED_YEAR = 2026;

export const HopPicWrappedView: React.FC<HopPicWrappedViewProps> = ({
  currentUser,
  onRequireAuth,
  onOpenCreatorProfile,
  onOpenFeed,
  onClose,
}) => {
  const [wrapped, setWrapped] = useState<WrappedYearSummary | null>(null);
  const [eligible, setEligible] = useState<boolean>(true);
  const [ineligibleReason, setIneligibleReason] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [slideIdx, setSlideIdx] = useState(0);
  const [copiedRecap, setCopiedRecap] = useState(false);
  const [musicMuted, setMusicMuted] = useState(false);
  const musicRef = useRef<ChillMusicPlayer | null>(null);

  useEffect(() => {
    const player = new ChillMusicPlayer();
    musicRef.current = player;
    player.start();
    return () => {
      player.stop();
      musicRef.current = null;
    };
  }, []);

  const toggleMusic = () => {
    const next = !musicMuted;
    setMusicMuted(next);
    if (musicRef.current) {
      musicRef.current.start();
      musicRef.current.setMuted(next);
    }
  };

  useEffect(() => {
    if (!currentUser) {
      setWrapped(null);
      return;
    }
    let cancelled = false;
    setLoading(true);
    setErr(null);
    apiRequest<{
      wrapped: WrappedYearSummary | null;
      frozen?: boolean;
      eligible?: boolean;
      reason?: string;
    }>(`/api/wrapped/${WRAPPED_YEAR}`)
      .then((res) => {
        if (cancelled) return;
        if (res.eligible === false || !res.wrapped) {
          setEligible(false);
          setIneligibleReason(
            res.reason || 'Your account is too new for 2026 Wrapped. Keep watching & creating!',
          );
          setWrapped(null);
          return;
        }
        setEligible(true);
        setWrapped(res.wrapped);
        setSlideIdx(0);
      })
      .catch((e) => {
        if (!cancelled) setErr(e instanceof Error ? e.message : 'Unable to load your 2026 Wrapped.');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [currentUser?.id]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        handleExit();
        return;
      }
      if (!wrapped) return;
      if (e.key === 'ArrowRight') setSlideIdx((s) => Math.min(SLIDE_COUNT - 1, s + 1));
      if (e.key === 'ArrowLeft') setSlideIdx((s) => Math.max(0, s - 1));
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [wrapped]);

  const handleExit = () => {
    musicRef.current?.stop();
    if (onClose) onClose();
    else onOpenFeed();
  };

  async function handleCopyRecap() {
    if (!wrapped) return;
    const summaryText = [
      `HopPic ${wrapped.year} Wrapped (Frozen Snapshot) — @${wrapped.username}`,
      `Archetype: ${wrapped.archetype.title} (${wrapped.percentileLabel})`,
      `Watched: ${wrapped.videosWatched} edits (~${wrapped.estimatedMinutesWatched} mins)`,
      wrapped.topTopics[0] ? `Top Vibe: ${wrapped.topTopics[0].label}` : '',
      wrapped.topSound ? `Most-Played Sound: ${wrapped.topSound.title}` : '',
      `Likes & Reactions Sent: ${wrapped.likesGiven + wrapped.reactionsGiven} · Kudos: ${wrapped.kudosGiven}/${wrapped.kudosReceived}`,
      `Best Streak: ${wrapped.streakLongestDays} days · HopXP: ${wrapped.xpTotal} (Lv.${wrapped.xpLevel})`,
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

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="HopPic 2026 Wrapped Fullscreen"
      className="fixed inset-0 z-[130] flex flex-col overflow-hidden bg-gradient-to-br from-[#040d1b] via-[#091f3e] to-[#040c18] text-white"
    >
      {/* Ambient Animated Sapphire Aurora Blobs */}
      <div className="pointer-events-none absolute -left-24 -top-24 h-96 w-96 rounded-full bg-[#1677FF]/25 blur-[110px]" />
      <div className="pointer-events-none absolute -bottom-28 -right-20 h-[28rem] w-[28rem] rounded-full bg-[#00CFFF]/20 blur-[120px]" />
      <div className="pointer-events-none absolute left-1/2 top-1/3 h-64 w-64 -translate-x-1/2 rounded-full bg-indigo-500/15 blur-[100px]" />

      {/* Top Chrome Bar */}
      <header className="relative z-10 flex items-center justify-between gap-3 px-4 py-4 sm:px-8">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#1677FF] to-[#00CFFF] shadow-lg">
            <Sparkles className="h-4 w-4 text-white" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="truncate text-sm font-extrabold tracking-tight text-white">
                HopPic {WRAPPED_YEAR} Wrapped
              </span>
              {wrapped && (
                <span className="hidden items-center gap-1 rounded-md border border-[#00CFFF]/35 bg-[#00CFFF]/15 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[#B8E7FF] sm:inline-flex">
                  <Lock className="h-2.5 w-2.5" />
                  Locked Snapshot
                </span>
              )}
            </div>
            <div className="text-[11px] text-[#9CC5FF]">
              {wrapped ? `Frozen forever for @${wrapped.username}` : 'Chill ambient soundtrack'}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={toggleMusic}
            aria-label={musicMuted ? 'Unmute chill music' : 'Mute chill music'}
            className="inline-flex h-10 items-center gap-1.5 rounded-full border border-white/20 bg-white/10 px-3.5 text-xs font-semibold text-white backdrop-blur-md transition hover:bg-white/20"
          >
            {musicMuted ? <VolumeX className="h-4 w-4 text-rose-300" /> : <Volume2 className="h-4 w-4 text-[#00CFFF]" />}
            <span className="hidden sm:inline">{musicMuted ? 'Music Off' : 'Chill Music'}</span>
          </button>
          <button
            type="button"
            onClick={handleExit}
            aria-label="Exit 2026 Wrapped"
            className="flex h-10 w-10 items-center justify-center rounded-full border border-white/20 bg-white/10 text-white backdrop-blur-md transition hover:bg-white/20"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
      </header>

      {/* Main Centered Story Stage */}
      <main className="relative z-10 flex min-h-0 flex-1 flex-col items-center justify-center overflow-y-auto px-4 pb-6 sm:px-8">
        {!currentUser ? (
          <div className="w-full max-w-md rounded-3xl border border-[#00CFFF]/35 bg-[#0a1c36]/85 p-8 text-center shadow-2xl backdrop-blur-xl">
            <Sparkles className="mx-auto h-10 w-10 text-[#00CFFF]" />
            <h1 className="mt-4 font-display text-2xl font-bold">HopPic {WRAPPED_YEAR} Wrapped</h1>
            <p className="mt-2 text-sm text-white/75">
              Sign in with an eligible HopPic account to view your frozen {WRAPPED_YEAR} recap.
            </p>
            <button
              type="button"
              onClick={onRequireAuth}
              className="mt-6 min-h-[44px] rounded-xl bg-[#00CFFF] px-6 text-sm font-bold text-[#071426]"
            >
              Sign In
            </button>
          </div>
        ) : loading ? (
          <div className="flex flex-col items-center justify-center gap-3 text-center">
            <Loader2 className="h-9 w-9 animate-spin text-[#00CFFF]" />
            <div className="text-sm font-medium text-[#B8E7FF]">
              Opening your locked {WRAPPED_YEAR} Wrapped...
            </div>
          </div>
        ) : err ? (
          <div className="w-full max-w-md rounded-2xl border border-rose-400/40 bg-rose-500/15 p-6 text-center text-sm text-rose-200">
            <p>{err}</p>
            <button
              type="button"
              onClick={handleExit}
              className="mt-4 rounded-xl bg-white/15 px-5 py-2 text-xs font-semibold text-white"
            >
              Close
            </button>
          </div>
        ) : !eligible ? (
          <div className="w-full max-w-md rounded-3xl border border-[#00CFFF]/35 bg-[#0a1c36]/85 p-8 text-center shadow-2xl backdrop-blur-xl">
            <Sparkles className="mx-auto h-10 w-10 text-[#00CFFF]" />
            <h2 className="mt-4 text-2xl font-bold">Welcome to HopPic!</h2>
            <p className="mt-2 text-sm text-[#9CC5FF]">{ineligibleReason}</p>
            <button
              type="button"
              onClick={handleExit}
              className="mt-6 min-h-[44px] rounded-xl bg-[#00CFFF] px-6 text-sm font-bold text-[#071426]"
            >
              Start Exploring
            </button>
          </div>
        ) : wrapped ? (
          <div className="flex w-full max-w-4xl flex-1 flex-col justify-between py-2">
            {/* Story Progress Bars */}
            <div className="space-y-2.5">
              <div className="grid grid-cols-6 gap-2" role="tablist" aria-label="Wrapped slides">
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
                        i <= slideIdx ? 'w-full bg-gradient-to-r from-[#1677FF] to-[#00CFFF]' : 'w-0'
                      }`}
                    />
                  </button>
                ))}
              </div>
              <div className="flex items-center justify-between text-xs text-white/65">
                <span className="font-mono-nums font-semibold">
                  @{wrapped.username} · {WRAPPED_YEAR}
                </span>
                <span className="font-mono-nums">
                  {slideIdx + 1} / {SLIDE_COUNT}
                </span>
              </div>
            </div>

            {/* Slide Stage */}
            <div className="hp-recap-card my-auto py-8" key={slideIdx}>
              {slideIdx === 0 && (
                <div className="space-y-6 text-center">
                  <div className="mx-auto inline-flex items-center gap-2 rounded-full border border-[#00CFFF]/45 bg-[#1677FF]/25 px-4 py-1.5 text-xs font-bold text-[#B8E7FF]">
                    <Award className="h-4 w-4 text-[#00CFFF]" />
                    <span>{wrapped.percentileLabel}</span>
                  </div>
                  <h1 className="font-display text-4xl font-extrabold tracking-tight sm:text-6xl">
                    Your {wrapped.year}, {wrapped.displayName}.
                  </h1>
                  <p className="mx-auto max-w-xl text-sm leading-relaxed text-[#B8E7FF]/85 sm:text-base">
                    This snapshot is permanently locked to your {wrapped.year} highlights — sit back, enjoy the music, and relive your year.
                  </p>
                  <div className="mx-auto grid max-w-3xl grid-cols-2 gap-3.5 pt-2 sm:grid-cols-4">
                    <div className="rounded-2xl border border-white/15 bg-white/5 p-5 backdrop-blur-md">
                      <div className="font-mono-nums text-3xl font-extrabold text-[#00CFFF]">{wrapped.videosWatched}</div>
                      <div className="mt-1 text-xs text-white/70">Edits Watched</div>
                    </div>
                    <div className="rounded-2xl border border-white/15 bg-white/5 p-5 backdrop-blur-md">
                      <div className="font-mono-nums text-3xl font-extrabold text-[#B8E7FF]">{wrapped.xpTotal}</div>
                      <div className="mt-1 text-xs text-white/70">HopXP (Lv.{wrapped.xpLevel})</div>
                    </div>
                    <div className="rounded-2xl border border-white/15 bg-white/5 p-5 backdrop-blur-md">
                      <div className="font-mono-nums text-3xl font-extrabold text-amber-300">{wrapped.streakLongestDays}d</div>
                      <div className="mt-1 text-xs text-white/70">Best Streak</div>
                    </div>
                    <div className="rounded-2xl border border-white/15 bg-white/5 p-5 backdrop-blur-md">
                      <div className="font-mono-nums text-3xl font-extrabold text-emerald-300">{wrapped.kudosGiven + wrapped.kudosReceived}</div>
                      <div className="mt-1 text-xs text-white/70">Total Kudos</div>
                    </div>
                  </div>
                </div>
              )}

              {slideIdx === 1 && (
                <div className="mx-auto max-w-2xl space-y-6 text-center">
                  <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-[#00CFFF]">
                    <Clock className="h-4 w-4" />
                    <span>Watch Rhythm &amp; Peak Hours</span>
                  </div>
                  <h2 className="font-display text-4xl font-extrabold sm:text-5xl">
                    {wrapped.estimatedMinutesWatched} minutes locked in
                  </h2>
                  <p className="text-base text-white/80">
                    Across <strong>{wrapped.videosWatched}</strong> clips and <strong>{wrapped.streakActiveDaysInYear}</strong> active days in {wrapped.year}.
                  </p>
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <div className="rounded-2xl border border-[#00CFFF]/30 bg-white/5 p-6 backdrop-blur-md">
                      <div className="text-xs text-[#9CC5FF]">Peak Window</div>
                      <div className="mt-2 text-2xl font-bold text-[#00CFFF]">{wrapped.peakHourLabel}</div>
                    </div>
                    <div className="rounded-2xl border border-white/15 bg-white/5 p-6 backdrop-blur-md">
                      <div className="text-xs text-[#9CC5FF]">Your Uploads</div>
                      <div className="mt-2 font-mono-nums text-2xl font-bold text-white">
                        {wrapped.videosUploaded} clips · {wrapped.likesReceived} likes
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {slideIdx === 2 && (
                <div className="mx-auto max-w-2xl space-y-6 text-center">
                  <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-[#00CFFF]">
                    <Music2 className="h-4 w-4" />
                    <span>Top Vibes &amp; Sounds</span>
                  </div>
                  <h2 className="font-display text-4xl font-extrabold sm:text-5xl">
                    {wrapped.topTopics[0] ? `#1 Vibe: ${wrapped.topTopics[0].label}` : 'Your Signature Vibe'}
                  </h2>
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 text-left">
                    <div className="rounded-2xl border border-white/15 bg-white/5 p-6 backdrop-blur-md space-y-3">
                      <div className="text-xs text-[#9CC5FF]">Favorite Category</div>
                      <div className="text-xl font-bold text-[#B8E7FF]">{wrapped.topCategories[0]?.label || 'Exploring All Edits'}</div>
                      {wrapped.topTopics.length > 0 && (
                        <div className="flex flex-wrap gap-1.5">
                          {wrapped.topTopics.map((t, i) => (
                            <span key={t.label} className="rounded-lg border border-white/15 bg-white/10 px-2.5 py-1 text-xs font-medium">
                              #{i + 1} {t.label}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                    <div className="rounded-2xl border border-white/15 bg-white/5 p-6 backdrop-blur-md space-y-3">
                      <div className="text-xs text-[#9CC5FF]">Most-Played Sound</div>
                      <div className="text-xl font-bold text-[#00CFFF]">{wrapped.topSound?.title || 'Original Audio & Mixes'}</div>
                    </div>
                  </div>
                </div>
              )}

              {slideIdx === 3 && (
                <div className="mx-auto max-w-3xl space-y-6 text-center">
                  <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-[#00CFFF]">
                    <Heart className="h-4 w-4" />
                    <span>Community Spark &amp; Kudos</span>
                  </div>
                  <h2 className="font-display text-4xl font-extrabold sm:text-5xl">
                    {wrapped.likesGiven + wrapped.reactionsGiven + wrapped.kudosGiven} sparks sent
                  </h2>
                  <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-4">
                    <div className="rounded-2xl border border-white/15 bg-white/5 p-4">
                      <div className="font-mono-nums text-2xl font-bold">{wrapped.likesGiven}</div>
                      <div className="text-xs text-white/70">Likes</div>
                    </div>
                    <div className="rounded-2xl border border-white/15 bg-white/5 p-4">
                      <div className="font-mono-nums text-2xl font-bold">{wrapped.reactionsGiven}</div>
                      <div className="text-xs text-white/70">Reactions</div>
                    </div>
                    <div className="rounded-2xl border border-white/15 bg-white/5 p-4">
                      <div className="font-mono-nums text-2xl font-bold text-[#00CFFF]">{wrapped.kudosGiven}</div>
                      <div className="text-xs text-white/70">Kudos Sent</div>
                    </div>
                    <div className="rounded-2xl border border-white/15 bg-white/5 p-4">
                      <div className="font-mono-nums text-2xl font-bold text-emerald-300">{wrapped.commentsPosted}</div>
                      <div className="text-xs text-white/70">Comments</div>
                    </div>
                  </div>
                  {wrapped.topCreator && (
                    <button
                      type="button"
                      onClick={() => {
                        handleExit();
                        onOpenCreatorProfile(wrapped.topCreator!.userId);
                      }}
                      className="inline-flex items-center gap-2 rounded-2xl border border-[#00CFFF]/40 bg-[#1677FF]/20 px-5 py-3 text-sm font-bold text-[#B8E7FF] hover:bg-[#1677FF]/35"
                    >
                      <UserCheck className="h-4 w-4 text-[#00CFFF]" />
                      <span>#1 Creator: {wrapped.topCreator.displayName} (@{wrapped.topCreator.username})</span>
                    </button>
                  )}
                </div>
              )}

              {slideIdx === 4 && (
                <div className="mx-auto max-w-2xl space-y-6 text-center">
                  <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-amber-300">
                    <Flame className="h-4 w-4" />
                    <span>Streaks &amp; Evolution</span>
                  </div>
                  <h2 className="font-display text-4xl font-extrabold sm:text-5xl">
                    {wrapped.evolutionStageName}
                  </h2>
                  <p className="text-base text-white/80">
                    Saved <strong>{wrapped.savesMade}</strong> clips and entered <strong>{wrapped.challengesJoined}</strong> HopChallenges.
                  </p>
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                    <div className="rounded-2xl border border-amber-400/35 bg-amber-500/15 p-5">
                      <div className="text-xs text-amber-200/80">Best Streak</div>
                      <div className="mt-1 font-mono-nums text-3xl font-bold text-amber-300">{wrapped.streakLongestDays}d</div>
                    </div>
                    <div className="rounded-2xl border border-[#00CFFF]/35 bg-[#00CFFF]/10 p-5">
                      <div className="text-xs text-[#B8E7FF]">Level</div>
                      <div className="mt-1 font-mono-nums text-3xl font-bold text-[#00CFFF]">Lv.{wrapped.xpLevel}</div>
                    </div>
                    <div className="rounded-2xl border border-white/15 bg-white/5 p-5">
                      <div className="text-xs text-white/70">Likes Earned</div>
                      <div className="mt-1 font-mono-nums text-3xl font-bold text-white">{wrapped.likesReceived}</div>
                    </div>
                  </div>
                </div>
              )}

              {slideIdx === 5 && (
                <div className="mx-auto max-w-2xl space-y-5 text-center">
                  <div className="mx-auto inline-flex items-center gap-2 rounded-full border border-[#00CFFF]/45 bg-[#00CFFF]/15 px-4 py-1.5 text-xs font-bold text-[#00CFFF]">
                    <Trophy className="h-4 w-4" />
                    <span>{wrapped.archetype.badgeLabel}</span>
                  </div>
                  <h2 className="font-display text-4xl font-extrabold sm:text-5xl">
                    {wrapped.archetype.title}
                  </h2>
                  <p className="text-base text-white/85">{wrapped.archetype.tagline}</p>
                  <div className="rounded-2xl border border-white/15 bg-white/5 p-5 text-left space-y-2 backdrop-blur-md">
                    {wrapped.funFacts.map((fact) => (
                      <div key={fact} className="flex items-start gap-2.5 text-sm text-white/85">
                        <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-[#00CFFF]" />
                        <span>{fact}</span>
                      </div>
                    ))}
                  </div>
                  <div className="flex flex-wrap items-center justify-center gap-2.5 pt-2">
                    <button
                      type="button"
                      onClick={() => void handleCopyRecap()}
                      className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#00CFFF] px-5 text-sm font-bold text-[#071426] hover:bg-[#75AFFF]"
                    >
                      {copiedRecap ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                      <span>{copiedRecap ? 'Copied!' : 'Copy Recap'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleDownloadCardJson}
                      className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-white/25 bg-white/10 px-5 text-sm font-semibold text-white hover:bg-white/20"
                    >
                      <Download className="h-4 w-4" />
                      <span>Save JSON</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleExit}
                      className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#1677FF] px-5 text-sm font-semibold text-white hover:bg-[#1677FF]/90"
                    >
                      <Video className="h-4 w-4" />
                      <span>Back to HopPic</span>
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* Bottom Controls */}
            <div className="flex items-center justify-between gap-3 border-t border-white/15 pt-4">
              <button
                type="button"
                disabled={slideIdx === 0}
                onClick={() => setSlideIdx((s) => Math.max(0, s - 1))}
                className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-white/20 bg-white/10 px-4 text-xs font-semibold text-white disabled:opacity-35"
              >
                <ChevronLeft className="h-4 w-4" />
                <span>Previous</span>
              </button>
              <button
                type="button"
                onClick={() => setSlideIdx(0)}
                className="inline-flex min-h-[38px] items-center gap-1.5 text-xs text-white/75 hover:text-white"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>Replay</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  if (slideIdx === SLIDE_COUNT - 1) handleExit();
                  else setSlideIdx((s) => s + 1);
                }}
                className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-[#1677FF] px-5 text-xs font-bold text-white hover:brightness-110"
              >
                <span>{slideIdx === SLIDE_COUNT - 1 ? 'Done' : 'Next'}</span>
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        ) : null}
      </main>
    </div>
  );
};
