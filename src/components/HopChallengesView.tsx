/**
 * @file src/components/HopChallengesView.tsx
 * @description Segment 5 — HopChallenges discovery, challenge details, video submission,
 * community voting & reactions, free HopXP rewards, and staff challenge management.
 */

import React, { useEffect, useState } from 'react';
import {
  Award,
  Calendar,
  CheckCircle2,
  Film,
  Loader2,
  Play,
  Plus,
  Shield,
  Sparkles,
  ThumbsUp,
  Trophy,
} from 'lucide-react';
import { apiRequest } from '../lib/api';
import { CONTENT_REACTION_META, CONTENT_REACTION_TYPES } from '../shared/engagement';
import { EDIT_CATEGORIES } from '../shared/platformEngines';
import { hasStaffConsoleAccess } from '../shared/security';
import type {
  ChallengeStatus,
  ContentReactionSummary,
  ContentReactionType,
  HopChallengeEntry,
  HopChallengeRecord,
  PrivateAccountDetails,
  VideoRecord,
} from '../shared/types';

import { HopQuestsAndBoard } from './HopQuestsAndBoard';

interface HopChallengesViewProps {
  currentUser: PrivateAccountDetails | null;
  onRequireAuth: () => void;
  onOpenVideoInFeed: (videoId: string) => void;
  onUserUpdated?: (user: PrivateAccountDetails) => void;
  onOpenCreatorProfile?: (userId: string) => void;
  onOpenQuests?: () => void;
  onOpenLeaderboard?: () => void;
}

export const HopChallengesView: React.FC<HopChallengesViewProps> = ({
  currentUser,
  onRequireAuth,
  onOpenVideoInFeed,
  onUserUpdated,
  onOpenCreatorProfile,
  onOpenQuests,
  onOpenLeaderboard,
}) => {
  const [sectionTab, setSectionTab] = useState<'challenges' | 'quests' | 'leaderboard'>('challenges');
  const [challenges, setChallenges] = useState<HopChallengeRecord[]>([]);
  const [statusFilter, setStatusFilter] = useState<'all' | ChallengeStatus>('all');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [detail, setDetail] = useState<{ challenge: HopChallengeRecord; entries: HopChallengeEntry[] } | null>(null);
  const [myVideos, setMyVideos] = useState<VideoRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitVideoId, setSubmitVideoId] = useState('');
  const [submitNote, setSubmitNote] = useState('');
  const [staffOpen, setStaffOpen] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newDesc, setNewDesc] = useState('');
  const [newRules, setNewRules] = useState('');
  const [newCategory, setNewCategory] = useState<HopChallengeRecord['category']>('All Edits');
  const [newDays, setNewDays] = useState(7);
  const [newRewardXp, setNewRewardXp] = useState(60);
  const [newFeatured, setNewFeatured] = useState(true);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const isStaff = Boolean(currentUser && hasStaffConsoleAccess(currentUser.role, currentUser.teams));

  async function loadChallenges() {
    setLoading(true);
    try {
      const res = await apiRequest<{ challenges: HopChallengeRecord[] }>('/api/challenges');
      setChallenges(res.challenges || []);
      if (!selectedId && res.challenges?.length > 0) {
        setSelectedId(res.challenges[0].id);
      }
    } catch {
      setChallenges([]);
    } finally {
      setLoading(false);
    }
  }

  async function loadDetail(id: string) {
    try {
      const res = await apiRequest<{ challenge: HopChallengeRecord; entries: HopChallengeEntry[] }>(
        `/api/challenges/${encodeURIComponent(id)}`,
      );
      setDetail(res);
    } catch {
      setDetail(null);
    }
  }

  useEffect(() => {
    void loadChallenges();
  }, []);

  useEffect(() => {
    if (selectedId) void loadDetail(selectedId);
    else setDetail(null);
  }, [selectedId]);

  useEffect(() => {
    if (!currentUser) {
      setMyVideos([]);
      return;
    }
    apiRequest<{ videos: VideoRecord[] }>('/api/videos/mine')
      .then((res) => {
        const eligible = (res.videos || []).filter(
          (v) => !v.isArchived && v.visibility === 'public' && v.rightsBasis !== 'authorised_embed',
        );
        setMyVideos(eligible);
        if (eligible.length > 0 && !submitVideoId) setSubmitVideoId(eligible[0].id);
      })
      .catch(() => setMyVideos([]));
  }, [currentUser?.id]);

  async function handleCreateChallenge(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setFeedback(null);
    try {
      const closesAt = new Date(Date.now() + newDays * 86_400_000).toISOString();
      const res = await apiRequest<{ challenge: HopChallengeRecord }>('/api/challenges', {
        method: 'POST',
        body: JSON.stringify({
          title: newTitle,
          description: newDesc,
          rules: newRules,
          category: newCategory,
          closesAt,
          rewardXp: newRewardXp,
          isFeatured: newFeatured,
          votingEnabled: true,
        }),
      });
      setStaffOpen(false);
      setNewTitle('');
      setNewDesc('');
      setNewRules('');
      setFeedback('Official HopChallenge published.');
      await loadChallenges();
      setSelectedId(res.challenge.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create challenge.');
    }
  }

  async function handleStaffCloseChallenge(id: string) {
    try {
      await apiRequest(`/api/challenges/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        body: JSON.stringify({ status: 'completed' }),
      });
      await loadChallenges();
      await loadDetail(id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update challenge.');
    }
  }

  async function handleSubmitEntry(e: React.FormEvent) {
    e.preventDefault();
    if (!currentUser) {
      onRequireAuth();
      return;
    }
    if (!detail) return;
    setError(null);
    setFeedback(null);
    try {
      const res = await apiRequest<{ detail: { challenge: HopChallengeRecord; entries: HopChallengeEntry[] } }>(
        `/api/challenges/${encodeURIComponent(detail.challenge.id)}/submit`,
        {
          method: 'POST',
          body: JSON.stringify({ videoId: submitVideoId, note: submitNote }),
        },
      );
      setDetail(res.detail);
      setSubmitNote('');
      setFeedback(`Submitted to "${detail.challenge.title}"! Free HopXP awarded.`);
      await loadChallenges();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not submit entry.');
    }
  }

  async function handleVoteEntry(entryId: string) {
    if (!currentUser) {
      onRequireAuth();
      return;
    }
    if (!detail) return;
    setError(null);
    try {
      const res = await apiRequest<{ detail: { challenge: HopChallengeRecord; entries: HopChallengeEntry[] } }>(
        `/api/challenges/${encodeURIComponent(detail.challenge.id)}/entries/${encodeURIComponent(entryId)}/vote`,
        { method: 'POST' },
      );
      setDetail(res.detail);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Vote could not be counted.');
    }
  }

  async function handleReactEntry(entryId: string, rx: ContentReactionType) {
    if (!currentUser) {
      onRequireAuth();
      return;
    }
    if (!detail) return;
    const entry = detail.entries.find((e) => e.id === entryId);
    const next = entry?.reactionsSummary?.viewerReaction === rx ? null : rx;
    try {
      const res = await apiRequest<{ summary: ContentReactionSummary }>(
        `/api/content/challenge_entry/${encodeURIComponent(entryId)}/react`,
        {
          method: 'POST',
          body: JSON.stringify({ reactionType: next }),
        },
      );
      setDetail((prev) =>
        prev
          ? {
              ...prev,
              entries: prev.entries.map((e) =>
                e.id === entryId ? { ...e, reactionsSummary: res.summary } : e,
              ),
            }
          : prev,
      );
    } catch {
      // ignore
    }
  }

  const filtered = challenges.filter((c) => statusFilter === 'all' || c.status === statusFilter);

  return (
    <div className="mx-auto max-w-6xl px-4 pt-5 pb-24 lg:px-8 lg:py-8 space-y-6">
      <div className="hp-panel-surface rounded-xl border border-[var(--hp-border)] bg-gradient-to-br from-[#071426]/90 via-[#123B68]/40 to-[#1677FF]/15 p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="flex items-center gap-2 text-xl font-bold text-[#B8E7FF]">
              <Trophy className="h-5 w-5 text-[#00CFFF]" />
              <span>HopChallenges</span>
            </h1>
            <p className="mt-1 text-xs text-[var(--hp-muted)]">
              Community editing challenges with free HopXP &amp; badge rewards—open to everyone, zero paid entry fees.
            </p>
          </div>
          {isStaff && sectionTab === 'challenges' && (
            <button
              type="button"
              onClick={() => setStaffOpen((v) => !v)}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-[#1677FF] px-4 text-xs font-semibold text-white hover:bg-[#1677FF]/90"
            >
              <Plus className="h-4 w-4" />
              <span>Staff: Create Challenge</span>
            </button>
          )}
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-2 border-b border-[var(--hp-border)] pb-3">
          <button
            type="button"
            onClick={() => setSectionTab('challenges')}
            className={`min-h-[36px] rounded-xl px-4 text-xs font-bold transition-colors ${
              sectionTab === 'challenges'
                ? 'bg-[#00CFFF] text-[#071426]'
                : 'border border-[var(--hp-border)] bg-[var(--hp-bg)] text-[var(--hp-muted)] hover:text-[var(--hp-text)]'
            }`}
          >
            Active Challenges
          </button>
          <button
            type="button"
            onClick={() => (onOpenQuests ? onOpenQuests() : setSectionTab('quests'))}
            className="min-h-[36px] rounded-xl border border-[var(--hp-border)] bg-[var(--hp-bg)] px-4 text-xs font-bold text-[var(--hp-muted)] transition-colors hover:text-[var(--hp-text)]"
          >
            Daily Quests Page →
          </button>
          <button
            type="button"
            onClick={() => (onOpenLeaderboard ? onOpenLeaderboard() : setSectionTab('leaderboard'))}
            className="min-h-[36px] rounded-xl border border-[var(--hp-border)] bg-[var(--hp-bg)] px-4 text-xs font-bold text-[var(--hp-muted)] transition-colors hover:text-[var(--hp-text)]"
          >
            Leaderboards Page →
          </button>
        </div>

        {sectionTab === 'challenges' && (
          <div className="mt-3 flex flex-wrap gap-2">
            {(['all', 'active', 'upcoming', 'completed'] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setStatusFilter(tab)}
                className={`min-h-[34px] rounded-lg px-3.5 text-xs font-semibold capitalize ${
                  statusFilter === tab
                    ? 'bg-[#1677FF] text-white'
                    : 'border border-[var(--hp-border)] bg-[var(--hp-bg)] text-[var(--hp-muted)] hover:text-[var(--hp-text)]'
                }`}
              >
                {tab === 'all' ? 'All Challenges' : tab}
              </button>
            ))}
          </div>
        )}
      </div>

      {sectionTab !== 'challenges' ? (
        <HopQuestsAndBoard
          currentUser={currentUser}
          mode={sectionTab}
          onRequireAuth={onRequireAuth}
          onUserUpdated={onUserUpdated}
          onOpenCreatorProfile={onOpenCreatorProfile}
        />
      ) : (
        <>

      {staffOpen && isStaff && (
        <form
          onSubmit={handleCreateChallenge}
          className="hp-panel-surface space-y-3 rounded-xl border border-[#00CFFF]/40 p-5"
        >
          <div className="flex items-center gap-2 text-sm font-semibold text-[#B8E7FF]">
            <Shield className="h-4 w-4 text-[#00CFFF]" />
            <span>Staff Official Challenge Composer</span>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <input
              type="text"
              required
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              placeholder="Challenge title (e.g. Sapphire Transitions Jam)"
              className="min-h-[42px] rounded-lg border border-[var(--hp-border)] bg-[var(--hp-bg)] px-3 text-sm"
            />
            <select
              value={newCategory}
              onChange={(e) => setNewCategory(e.target.value as HopChallengeRecord['category'])}
              className="min-h-[42px] rounded-lg border border-[var(--hp-border)] bg-[var(--hp-bg)] px-3 text-sm"
            >
              <option value="All Edits">All Edits</option>
              {EDIT_CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </div>
          <textarea
            rows={2}
            value={newDesc}
            onChange={(e) => setNewDesc(e.target.value)}
            placeholder="Theme description"
            className="w-full rounded-lg border border-[var(--hp-border)] bg-[var(--hp-bg)] p-3 text-sm"
          />
          <textarea
            rows={2}
            value={newRules}
            onChange={(e) => setNewRules(e.target.value)}
            placeholder="Challenge rules (e.g. Original audio or permitted sound, max 60s)"
            className="w-full rounded-lg border border-[var(--hp-border)] bg-[var(--hp-bg)] p-3 text-sm"
          />
          <div className="flex flex-wrap items-center gap-4 text-xs">
            <label className="flex items-center gap-2">
              <span>Duration (days):</span>
              <input
                type="number"
                min={1}
                max={60}
                value={newDays}
                onChange={(e) => setNewDays(Number(e.target.value) || 7)}
                className="w-20 rounded border border-[var(--hp-border)] bg-[var(--hp-bg)] px-2 py-1"
              />
            </label>
            <label className="flex items-center gap-2">
              <span>Free HopXP Reward:</span>
              <input
                type="number"
                min={0}
                max={200}
                value={newRewardXp}
                onChange={(e) => setNewRewardXp(Number(e.target.value) || 60)}
                className="w-20 rounded border border-[var(--hp-border)] bg-[var(--hp-bg)] px-2 py-1"
              />
            </label>
            <label className="flex items-center gap-1.5">
              <input
                type="checkbox"
                checked={newFeatured}
                onChange={(e) => setNewFeatured(e.target.checked)}
              />
              <span>Featured challenge</span>
            </label>
          </div>
          <button
            type="submit"
            className="min-h-[40px] rounded-lg bg-[#1677FF] px-5 text-xs font-semibold text-white"
          >
            Publish Official Challenge
          </button>
        </form>
      )}

      {feedback && (
        <div className="rounded-lg border border-emerald-400/40 bg-emerald-500/15 px-4 py-3 text-xs text-emerald-200">
          {feedback}
        </div>
      )}
      {error && (
        <div className="rounded-lg border border-rose-400/40 bg-rose-500/15 px-4 py-3 text-xs text-rose-200">
          {error}
        </div>
      )}

      {loading ? (
        <div className="hp-panel-surface flex min-h-[180px] items-center justify-center rounded-xl border border-[var(--hp-border)] text-sm text-[var(--hp-muted)]">
          <Loader2 className="mr-2 h-4 w-4 animate-spin" />
          Loading HopChallenges...
        </div>
      ) : filtered.length === 0 ? (
        <div className="hp-panel-surface rounded-xl border border-[var(--hp-border)] p-8 text-center">
          <Trophy className="mx-auto h-9 w-9 text-[#75AFFF]" />
          <h2 className="mt-3 text-base font-semibold">No challenges in this category yet</h2>
          <p className="mt-1 text-xs text-[var(--hp-muted)]">
            Official challenges created by HopPic Staff appear here with themes, rules, and free HopXP rewards.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="space-y-3 lg:col-span-5">
            {filtered.map((ch) => (
              <button
                key={ch.id}
                type="button"
                onClick={() => setSelectedId(ch.id)}
                className={`w-full rounded-xl border p-4 text-left transition-colors ${
                  selectedId === ch.id
                    ? 'border-[#00CFFF] bg-[#123B68]/45'
                    : 'border-[var(--hp-border)] bg-[var(--hp-surface)] hover:bg-[var(--hp-surface-2)]/70'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1 rounded bg-[#1677FF]/20 px-2 py-0.5 text-[10px] font-semibold uppercase text-[#75AFFF]">
                    {ch.isFeatured && <Sparkles className="h-2.5 w-2.5" />}
                    {ch.status}
                  </span>
                  <span className="font-mono-nums text-[11px] text-[#00CFFF]">
                    +{ch.rewardXp} HopXP · {ch.entriesCount} entries
                  </span>
                </div>
                <h2 className="mt-2 text-base font-bold text-[var(--hp-text)]">{ch.title}</h2>
                <p className="mt-1 line-clamp-2 text-xs text-[var(--hp-muted)]">{ch.description}</p>
                <div className="mt-2 flex items-center gap-2 text-[11px] text-[var(--hp-muted)]">
                  <Calendar className="h-3.5 w-3.5" />
                  <span>Closes {new Date(ch.closesAt).toLocaleDateString()}</span>
                </div>
              </button>
            ))}
          </div>

          <div className="lg:col-span-7">
            {detail ? (
              <div className="hp-panel-surface rounded-xl border border-[var(--hp-border)] p-5 space-y-5">
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[var(--hp-border)] pb-4">
                  <div>
                    <div className="text-xs font-semibold text-[#00CFFF]">
                      {detail.challenge.category} · {detail.challenge.status.toUpperCase()}
                    </div>
                    <h2 className="mt-1 text-xl font-bold">{detail.challenge.title}</h2>
                    <p className="mt-1 text-sm text-[var(--hp-text)]/90">{detail.challenge.description}</p>
                  </div>
                  {isStaff && detail.challenge.status !== 'completed' && (
                    <button
                      type="button"
                      onClick={() => void handleStaffCloseChallenge(detail.challenge.id)}
                      className="rounded-lg border border-[var(--hp-border)] bg-[var(--hp-bg)] px-3 py-1.5 text-xs font-semibold text-[var(--hp-muted)] hover:text-[var(--hp-text)]"
                    >
                      Close Challenge
                    </button>
                  )}
                </div>

                <div className="rounded-lg border border-[var(--hp-border)] bg-[var(--hp-bg)] p-3.5 text-xs space-y-1.5">
                  <div className="font-semibold text-[#B8E7FF]">Rules &amp; Attribution</div>
                  <p className="text-[var(--hp-muted)]">{detail.challenge.rules}</p>
                  <div className="flex flex-wrap items-center gap-3 pt-1 text-[#75AFFF]">
                    <span className="inline-flex items-center gap-1">
                      <Award className="h-3.5 w-3.5" />
                      Reward: +{detail.challenge.rewardXp} HopXP ({detail.challenge.rewardBadgeLabel})
                    </span>
                    <span>Host: @{detail.challenge.createdByUsername}</span>
                  </div>
                </div>

                {detail.challenge.status === 'active' && (
                  <div className="rounded-xl border border-[var(--hp-border)] bg-[var(--hp-bg)] p-4">
                    {detail.challenge.viewerSubmittedEntryId ? (
                      <div className="flex items-center gap-2 text-xs font-semibold text-emerald-300">
                        <CheckCircle2 className="h-4 w-4" />
                        <span>You have submitted an official entry to this challenge!</span>
                      </div>
                    ) : (
                      <form onSubmit={handleSubmitEntry} className="space-y-3">
                        <div className="text-xs font-semibold text-[#B8E7FF]">
                          Submit One of Your Public HopPic Edits
                        </div>
                        {myVideos.length === 0 ? (
                          <p className="text-xs text-[var(--hp-muted)]">
                            {currentUser
                              ? 'Publish a public HopPic edit first via Create (+) to enter.'
                              : 'Sign in to submit your edits.'}
                          </p>
                        ) : (
                          <>
                            <select
                              value={submitVideoId}
                              onChange={(e) => setSubmitVideoId(e.target.value)}
                              className="w-full min-h-[40px] rounded-lg border border-[var(--hp-border)] bg-[var(--hp-surface)] px-3 text-xs"
                            >
                              {myVideos.map((v) => (
                                <option key={v.id} value={v.id}>
                                  {v.title} ({v.editCategory || 'Edit'})
                                </option>
                              ))}
                            </select>
                            <input
                              type="text"
                              value={submitNote}
                              onChange={(e) => setSubmitNote(e.target.value)}
                              placeholder="Optional creator note about techniques used"
                              className="w-full min-h-[38px] rounded-lg border border-[var(--hp-border)] bg-[var(--hp-surface)] px-3 text-xs"
                            />
                            <button
                              type="submit"
                              className="min-h-[38px] rounded-lg bg-[#1677FF] px-4 text-xs font-semibold text-white"
                            >
                              Submit Entry
                            </button>
                          </>
                        )}
                      </form>
                    )}
                  </div>
                )}

                <div>
                  <h3 className="text-sm font-semibold">
                    Challenge Entries ({detail.entries.length})
                  </h3>
                  <div className="mt-3 space-y-3">
                    {detail.entries.length === 0 ? (
                      <p className="text-xs text-[var(--hp-muted)]">
                        No entries submitted yet—be the first creator to participate!
                      </p>
                    ) : (
                      detail.entries.map((entry) => (
                        <div
                          key={entry.id}
                          className="rounded-xl border border-[var(--hp-border)] bg-[var(--hp-bg)] p-3.5"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <button
                              type="button"
                              onClick={() => onOpenVideoInFeed(entry.videoId)}
                              className="flex items-center gap-2.5 text-left hover:underline"
                            >
                              <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-[#123B68] text-[#B8E7FF]">
                                <Film className="h-4 w-4" />
                              </div>
                              <div>
                                <div className="text-sm font-semibold flex items-center gap-1.5">
                                  <span>{entry.videoTitle}</span>
                                  <Play className="h-3 w-3 text-[#00CFFF]" />
                                </div>
                                <div className="text-xs text-[var(--hp-muted)]">
                                  by {entry.creatorDisplayName} (@{entry.creatorUsername})
                                </div>
                              </div>
                            </button>

                            {detail.challenge.votingEnabled && detail.challenge.status === 'active' && (
                              <button
                                type="button"
                                onClick={() => void handleVoteEntry(entry.id)}
                                className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-lg px-3 text-xs font-semibold ${
                                  entry.viewerHasVoted
                                    ? 'bg-[#1677FF] text-white'
                                    : 'border border-[var(--hp-border)] bg-[var(--hp-surface)] text-[var(--hp-text)]'
                                }`}
                              >
                                <ThumbsUp className="h-3.5 w-3.5" />
                                <span className="font-mono-nums">{entry.votesCount}</span>
                              </button>
                            )}
                          </div>

                          {entry.note && (
                            <p className="mt-2 text-xs text-[var(--hp-text)]/85">{entry.note}</p>
                          )}

                          <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                            {CONTENT_REACTION_TYPES.map((rt) => {
                              const meta = CONTENT_REACTION_META[rt];
                              const count = entry.reactionsSummary?.counts?.[rt] || 0;
                              const active = entry.reactionsSummary?.viewerReaction === rt;
                              return (
                                <button
                                  key={rt}
                                  type="button"
                                  onClick={() => void handleReactEntry(entry.id, rt)}
                                  className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] ${
                                    active
                                      ? 'border border-[#00CFFF] bg-[#1677FF]/25 text-[#B8E7FF]'
                                      : 'border border-[var(--hp-border)] bg-[var(--hp-surface)] text-[var(--hp-muted)]'
                                  }`}
                                  aria-label={`${meta.label} reaction`}
                                >
                                  <span>{meta.emoji}</span>
                                  {count > 0 && <span className="font-mono-nums">{count}</span>}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              </div>
            ) : (
              <div className="hp-panel-surface rounded-xl border border-[var(--hp-border)] p-8 text-center text-sm text-[var(--hp-muted)]">
                Select a challenge to view rules, entries, and rewards.
              </div>
            )}
          </div>
        </div>
      )}
        </>
      )}
    </div>
  );
};
