import React, { useEffect, useState } from 'react';
import { Calendar, Flame, Lock, ShieldAlert, Users } from 'lucide-react';
import { apiRequest } from '../lib/api';
import type { CommunityGroupRecord, GroupEventRecord, PrivateAccountDetails } from '../shared/types';

interface FriendsGroupsViewProps {
  currentUser: PrivateAccountDetails | null;
  onRequireAuth: () => void;
  onOpenReportModal: (target: { targetType: 'group'; targetId: string; targetLabel: string }) => void;
}

export const FriendsGroupsView: React.FC<FriendsGroupsViewProps> = ({
  currentUser,
  onRequireAuth,
  onOpenReportModal,
}) => {
  const [groups, setGroups] = useState<CommunityGroupRecord[]>([]);
  const [events, setEvents] = useState<GroupEventRecord[]>([]);
  const [selectedGroupId, setSelectedGroupId] = useState<string | null>(null);
  const [filter, setFilter] = useState<'recommended' | 'popular' | 'new'>('recommended');
  const [promoInput, setPromoInput] = useState('');
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  async function loadGroups() {
    setLoading(true);
    try {
      const res = await apiRequest<{ groups: CommunityGroupRecord[]; events: GroupEventRecord[] }>('/api/groups');
      setGroups(res.groups);
      setEvents(res.events);
      if (!selectedGroupId && res.groups.length > 0) {
        setSelectedGroupId(res.groups[0].id);
      }
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadGroups();
  }, [currentUser?.id]);

  async function handleJoinToggle(groupId: string) {
    if (!currentUser) {
      onRequireAuth();
      return;
    }
    setError(null);
    setFeedback(null);
    try {
      const res = await apiRequest<{ joined: boolean }>(`/api/groups/${groupId}/join`, {
        method: 'POST',
      });
      setFeedback(res.joined ? 'Joined community!' : 'Left community.');
      await loadGroups();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to join community.');
    }
  }

  async function handleRsvp(groupId: string, eventId: string, status: 'going' | 'interested' | 'cant_attend') {
    if (!currentUser) {
      onRequireAuth();
      return;
    }
    setError(null);
    try {
      await apiRequest(`/api/groups/${groupId}/events/${eventId}/rsvp`, {
        method: 'POST',
        body: JSON.stringify({ status }),
      });
      await loadGroups();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'RSVP update failed.');
    }
  }

  async function handleRedeemPromo(groupId: string) {
    if (!currentUser) {
      onRequireAuth();
      return;
    }
    setError(null);
    setFeedback(null);
    try {
      await apiRequest(`/api/groups/${groupId}/hype-redeem`, {
        method: 'POST',
        body: JSON.stringify({ code: promoInput }),
      });
      setPromoInput('');
      setFeedback('Hype promo code redeemed! Community level updated.');
      await loadGroups();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to redeem promo code.');
    }
  }

  const filteredGroups = [...groups].sort((a, b) => {
    if (filter === 'popular') return b.memberCount - a.memberCount;
    return Number(b.isSpotlightDemo) - Number(a.isSpotlightDemo);
  });

  const activeGroup = groups.find((g) => g.id === selectedGroupId) || filteredGroups[0] || null;
  const activeEvents = events.filter((e) => e.groupId === activeGroup?.id);

  return (
    <div className="mx-auto max-w-6xl px-4 pt-5 pb-24 lg:px-8 lg:py-8">
      <div className="flex flex-col gap-3 border-b border-white/10 pb-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight">Friends &amp; Communities</h1>
          <p className="mt-1 text-sm text-[var(--hp-muted)]">
            Community Feed &amp; Social Grid Preview · Age eligibility checked privately on the server
          </p>
        </div>

        <div className="flex items-center gap-1 rounded-xl bg-[var(--hp-surface)] p-1">
          {(['recommended', 'popular', 'new'] as const).map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setFilter(tab)}
              className={`min-h-[38px] rounded-lg px-3 text-xs font-semibold capitalize transition-colors ${
                filter === tab
                  ? 'bg-[var(--hp-surface-2)] text-[var(--hp-accent)]'
                  : 'text-[var(--hp-muted)] hover:text-[var(--hp-text)]'
              }`}
            >
              {tab}
            </button>
          ))}
        </div>
      </div>

      {error && (
        <div className="mt-4 flex items-center gap-2 rounded-xl border border-red-400/30 bg-red-950/40 px-4 py-3 text-sm text-red-200">
          <ShieldAlert className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}
      {feedback && (
        <div className="mt-4 rounded-xl border border-[var(--hp-accent)]/30 bg-[var(--hp-surface)] px-4 py-3 text-sm text-[var(--hp-text)]">
          {feedback}
        </div>
      )}

      {loading ? (
        <p className="mt-8 text-sm text-[var(--hp-muted)]">Loading communities...</p>
      ) : (
        <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Discovery List */}
          <div className="space-y-4 lg:col-span-5">
            {filteredGroups.map((g) => {
              const selected = activeGroup?.id === g.id;
              return (
                <button
                  key={g.id}
                  type="button"
                  onClick={() => setSelectedGroupId(g.id)}
                  className={`w-full overflow-hidden rounded-2xl border text-left transition-colors ${
                    selected
                      ? 'border-[var(--hp-accent)]/60 bg-[var(--hp-surface-2)]'
                      : 'border-white/10 bg-[var(--hp-surface)] hover:border-white/20'
                  }`}
                >
                  <img
                    src={g.bannerUrl}
                    alt={g.name}
                    referrerPolicy="no-referrer"
                    className="h-28 w-full object-cover"
                  />
                  <div className="p-4">
                    <div className="flex items-center justify-between gap-2">
                      <h2 className="font-display text-base font-semibold truncate">{g.name}</h2>
                      {g.ageCategory === 'adult' && (
                        <Lock className="h-4 w-4 shrink-0 text-amber-300" aria-label="18+ eligibility required" />
                      )}
                    </div>
                    <p className="mt-1 text-xs text-[var(--hp-muted)]">
                      {g.category} · {g.memberCount}/{g.maxMembers} members · Level {g.level} ({g.hypePoints} Hype)
                    </p>
                    <p className="mt-2 text-sm text-[var(--hp-text)]/90 line-clamp-2">{g.description}</p>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Active Community Social Grid */}
          {activeGroup && (
            <div className="rounded-2xl border border-white/10 bg-[var(--hp-surface)] overflow-hidden lg:col-span-7">
              <div className="relative h-44 w-full">
                <img
                  src={activeGroup.bannerUrl}
                  alt={activeGroup.name}
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-[var(--hp-surface)] via-black/40 to-transparent" />
                <div className="absolute bottom-4 left-5 right-5 flex flex-wrap items-end justify-between gap-3">
                  <div>
                    <p className="text-xs text-[var(--hp-accent)] font-medium">
                      {activeGroup.isSpotlightDemo ? 'Weekly Community Spotlight (Demo)' : 'Community Preview'}
                    </p>
                    <h2 className="font-display text-xl font-bold text-white">{activeGroup.name}</h2>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleJoinToggle(activeGroup.id)}
                      className={`min-h-[42px] rounded-xl px-4 text-sm font-semibold transition-colors ${
                        activeGroup.viewerJoined
                          ? 'border border-white/20 bg-black/40 text-white'
                          : 'bg-[var(--hp-accent)] text-[var(--hp-accent-text)]'
                      }`}
                    >
                      {activeGroup.viewerJoined ? `Joined (${activeGroup.viewerRole || 'Member'})` : 'One-Tap Join'}
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        onOpenReportModal({
                          targetType: 'group',
                          targetId: activeGroup.id,
                          targetLabel: activeGroup.name,
                        })
                      }
                      className="min-h-[42px] rounded-xl border border-white/15 bg-black/40 px-3 text-xs text-white/85 hover:text-amber-300"
                    >
                      Report
                    </button>
                  </div>
                </div>
              </div>

              <div className="p-5 space-y-6">
                <div className="grid grid-cols-3 gap-3 border-b border-white/10 pb-5 text-center">
                  <div>
                    <div className="font-mono-nums text-lg font-bold">{activeGroup.memberCount}</div>
                    <div className="text-xs text-[var(--hp-muted)]">Members</div>
                  </div>
                  <div>
                    <div className="font-mono-nums text-lg font-bold">L{activeGroup.level}</div>
                    <div className="text-xs text-[var(--hp-muted)]">Group Level</div>
                  </div>
                  <div>
                    <div className="font-mono-nums text-lg font-bold text-[var(--hp-accent)]">
                      {activeGroup.hypePoints}
                    </div>
                    <div className="text-xs text-[var(--hp-muted)]">Hype Points</div>
                  </div>
                </div>

                {/* Group Rules */}
                <div>
                  <h3 className="flex items-center gap-2 font-display text-sm font-semibold">
                    <Users className="h-4 w-4 text-[var(--hp-accent)]" />
                    Public Rules &amp; Eligibility
                  </h3>
                  <ul className="mt-2.5 space-y-1.5 text-sm text-[var(--hp-muted)]">
                    {activeGroup.rules.map((r, idx) => (
                      <li key={idx}>• {r}</li>
                    ))}
                  </ul>
                </div>

                {/* Events */}
                <div className="border-t border-white/10 pt-5">
                  <h3 className="flex items-center gap-2 font-display text-sm font-semibold">
                    <Calendar className="h-4 w-4 text-[var(--hp-accent)]" />
                    Community Events
                  </h3>
                  {activeEvents.length === 0 ? (
                    <p className="mt-2 text-sm text-[var(--hp-muted)]">No scheduled events in this community yet.</p>
                  ) : (
                    <div className="mt-3 space-y-3">
                      {activeEvents.map((ev) => (
                        <div key={ev.id} className="rounded-xl border border-white/10 bg-[var(--hp-bg)] p-4">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="font-semibold text-sm">{ev.title}</div>
                            <span className="font-mono-nums text-xs text-[var(--hp-muted)]">
                              {ev.goingCount} going · {ev.interestedCount} interested
                            </span>
                          </div>
                          <p className="mt-1 text-xs text-[var(--hp-muted)]">
                            {ev.category} · {ev.durationMinutes} min · {ev.isDemoData ? 'Demo Event' : 'Live Event'}
                          </p>
                          <p className="mt-2 text-sm text-[var(--hp-text)]/90">{ev.description}</p>
                          <div className="mt-3 flex flex-wrap gap-2">
                            {(['going', 'interested', 'cant_attend'] as const).map((status) => (
                              <button
                                key={status}
                                type="button"
                                onClick={() => handleRsvp(activeGroup.id, ev.id, status)}
                                className={`min-h-[36px] rounded-lg px-3 text-xs font-medium ${
                                  ev.viewerRsvp === status
                                    ? 'bg-[var(--hp-accent)] text-[var(--hp-accent-text)]'
                                    : 'border border-white/10 text-[var(--hp-muted)] hover:text-[var(--hp-text)]'
                                }`}
                              >
                                {status === 'going'
                                  ? 'Going'
                                  : status === 'interested'
                                  ? 'Interested'
                                  : "Can't Attend"}
                              </button>
                            ))}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Hype Promo Code Redemption */}
                <div className="border-t border-white/10 pt-5">
                  <h3 className="flex items-center gap-2 font-display text-sm font-semibold">
                    <Flame className="h-4 w-4 text-[var(--hp-accent)]" />
                    Send Hype via Founder Promo Code
                  </h3>
                  <p className="mt-1 text-xs text-[var(--hp-muted)]">
                    Paid Hype is postponed until after 100K CCU. Valid Founder-issued promo codes grant scarce Hype points.
                  </p>
                  <div className="mt-3 flex gap-2">
                    <input
                      type="text"
                      value={promoInput}
                      onChange={(e) => setPromoInput(e.target.value.toUpperCase())}
                      placeholder="Enter Hype promo code"
                      className="flex-1 min-h-[42px] rounded-xl border border-white/10 bg-[var(--hp-bg)] px-3.5 font-mono-nums text-sm uppercase"
                    />
                    <button
                      type="button"
                      onClick={() => handleRedeemPromo(activeGroup.id)}
                      className="min-h-[42px] rounded-xl bg-[var(--hp-accent)] px-4 text-sm font-semibold text-[var(--hp-accent-text)]"
                    >
                      Redeem
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
