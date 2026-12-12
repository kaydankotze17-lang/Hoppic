import React, { useEffect, useState } from 'react';
import { Calendar, Flame, Lock, Plus, ShieldAlert, Users } from 'lucide-react';
import { apiRequest } from '../lib/api';
import type { AgeCategory, CommunityGroupRecord, GroupEventRecord, PrivateAccountDetails } from '../shared/types';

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

  // Create Group form
  const [createOpen, setCreateOpen] = useState(false);
  const [newGroupName, setNewGroupName] = useState('');
  const [newGroupCategory, setNewGroupCategory] = useState('Creators');
  const [newGroupDesc, setNewGroupDesc] = useState('');
  const [newGroupAge, setNewGroupAge] = useState<AgeCategory>('teen');

  // Create Event form
  const [eventOpen, setEventOpen] = useState(false);
  const [newEventTitle, setNewEventTitle] = useState('');
  const [newEventDesc, setNewEventDesc] = useState('');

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

  async function handleCreateGroup(e: React.FormEvent) {
    e.preventDefault();
    if (!currentUser) {
      onRequireAuth();
      return;
    }
    setError(null);
    setFeedback(null);
    try {
      const res = await apiRequest<{ group: CommunityGroupRecord }>('/api/groups', {
        method: 'POST',
        body: JSON.stringify({
          name: newGroupName,
          category: newGroupCategory,
          description: newGroupDesc,
          ageCategory: newGroupAge,
        }),
      });
      setNewGroupName('');
      setNewGroupDesc('');
      setCreateOpen(false);
      setSelectedGroupId(res.group.id);
      setFeedback(`Created community "${res.group.name}".`);
      await loadGroups();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create group.');
    }
  }

  async function handleCreateEvent(e: React.FormEvent, groupId: string) {
    e.preventDefault();
    if (!currentUser) {
      onRequireAuth();
      return;
    }
    setError(null);
    try {
      await apiRequest(`/api/groups/${groupId}/events`, {
        method: 'POST',
        body: JSON.stringify({
          title: newEventTitle,
          description: newEventDesc,
        }),
      });
      setNewEventTitle('');
      setNewEventDesc('');
      setEventOpen(false);
      await loadGroups();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create event.');
    }
  }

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
      setFeedback(res.joined ? 'Joined community.' : 'Left community.');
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
      setFeedback('Hype promo code redeemed. Community level updated.');
      await loadGroups();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to redeem promo code.');
    }
  }

  const filteredGroups = [...groups].sort((a, b) => {
    if (filter === 'popular') return b.memberCount - a.memberCount;
    return b.hypePoints - a.hypePoints;
  });

  const activeGroup = groups.find((g) => g.id === selectedGroupId) || filteredGroups[0] || null;
  const activeEvents = events.filter((e) => e.groupId === activeGroup?.id);

  return (
    <div className="mx-auto max-w-6xl px-4 pt-5 pb-24 lg:px-8 lg:py-8">
      <div className="flex flex-col gap-3 border-b border-[var(--hp-border)] pb-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Friends &amp; Communities</h1>
          <p className="mt-1 text-sm text-[var(--hp-muted)]">
            Create or join communities · Age eligibility checked privately on the server
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 rounded-lg border border-[var(--hp-border)] bg-[var(--hp-surface)] p-1">
            {(['recommended', 'popular', 'new'] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setFilter(tab)}
                className={`min-h-[36px] rounded-md px-3 text-xs font-semibold capitalize transition-colors ${
                  filter === tab
                    ? 'bg-[var(--hp-surface-2)] text-[var(--hp-text)]'
                    : 'text-[var(--hp-muted)] hover:text-[var(--hp-text)]'
                }`}
              >
                {tab}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => {
              if (!currentUser) {
                onRequireAuth();
                return;
              }
              setCreateOpen((v) => !v);
            }}
            className="inline-flex min-h-[42px] items-center gap-1.5 rounded-lg bg-[var(--hp-accent)] px-4 text-xs font-semibold text-[var(--hp-accent-text)]"
          >
            <Plus className="h-4 w-4" />
            <span>New Community</span>
          </button>
        </div>
      </div>

      {createOpen && (
        <form
          onSubmit={handleCreateGroup}
          className="mt-5 space-y-3 rounded-xl border border-[var(--hp-border)] bg-[var(--hp-surface)] p-5"
        >
          <h2 className="text-base font-semibold">Create Community</h2>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <input
              type="text"
              required
              value={newGroupName}
              onChange={(e) => setNewGroupName(e.target.value)}
              placeholder="Community name"
              className="min-h-[42px] rounded-lg border border-[var(--hp-border)] bg-[var(--hp-bg)] px-3 text-sm"
            />
            <input
              type="text"
              value={newGroupCategory}
              onChange={(e) => setNewGroupCategory(e.target.value)}
              placeholder="Category (e.g. Music, Film)"
              className="min-h-[42px] rounded-lg border border-[var(--hp-border)] bg-[var(--hp-bg)] px-3 text-sm"
            />
            <select
              value={newGroupAge}
              onChange={(e) => setNewGroupAge(e.target.value as AgeCategory)}
              className="min-h-[42px] rounded-lg border border-[var(--hp-border)] bg-[var(--hp-bg)] px-3 text-sm"
            >
              <option value="teen">All Eligible (Teen &amp; Adult)</option>
              <option value="adult">Adult 18+ Only</option>
            </select>
          </div>
          <textarea
            rows={2}
            value={newGroupDesc}
            onChange={(e) => setNewGroupDesc(e.target.value)}
            placeholder="Describe what this group shares..."
            className="w-full rounded-lg border border-[var(--hp-border)] bg-[var(--hp-bg)] p-3 text-sm"
          />
          <div className="flex gap-2">
            <button
              type="submit"
              className="min-h-[40px] rounded-lg bg-[var(--hp-accent)] px-4 text-xs font-semibold text-[var(--hp-accent-text)]"
            >
              Create
            </button>
            <button
              type="button"
              onClick={() => setCreateOpen(false)}
              className="min-h-[40px] rounded-lg border border-[var(--hp-border)] px-4 text-xs text-[var(--hp-muted)]"
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      {error && (
        <div
          style={{
            backgroundColor: 'var(--hp-danger-bg)',
            borderColor: 'var(--hp-danger-border)',
            color: 'var(--hp-danger-text)',
          }}
          className="mt-4 flex items-center gap-2 rounded-lg border px-4 py-3 text-sm"
        >
          <ShieldAlert className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}
      {feedback && (
        <div className="mt-4 rounded-lg border border-[var(--hp-border-strong)] bg-[var(--hp-surface)] px-4 py-3 text-sm text-[var(--hp-text)]">
          {feedback}
        </div>
      )}

      {loading ? (
        <p className="mt-8 text-sm text-[var(--hp-muted)]">Loading communities...</p>
      ) : filteredGroups.length === 0 ? (
        <div className="mt-8 rounded-xl border border-[var(--hp-border)] bg-[var(--hp-surface)] p-8 text-center">
          <Users className="mx-auto h-9 w-9 text-[var(--hp-muted)]" />
          <h2 className="mt-3 text-base font-semibold">No communities created yet</h2>
          <p className="mt-1 text-sm text-[var(--hp-muted)]">
            HopPic contains zero demo groups. Create the first real community to get started.
          </p>
        </div>
      ) : (
        <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Discovery List */}
          <div className="space-y-3 lg:col-span-5">
            {filteredGroups.map((g) => {
              const selected = activeGroup?.id === g.id;
              return (
                <button
                  key={g.id}
                  type="button"
                  onClick={() => setSelectedGroupId(g.id)}
                  className={`w-full rounded-xl border p-4 text-left transition-colors ${
                    selected
                      ? 'border-[var(--hp-accent)] bg-[var(--hp-surface-2)]'
                      : 'border-[var(--hp-border)] bg-[var(--hp-surface)] hover:bg-[var(--hp-surface-2)]/60'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="text-base font-semibold truncate">{g.name}</h2>
                    {g.ageCategory === 'adult' && (
                      <Lock className="h-4 w-4 shrink-0 text-[var(--hp-warn-text)]" aria-label="18+ eligibility required" />
                    )}
                  </div>
                  <p className="mt-1 text-xs text-[var(--hp-muted)]">
                    {g.category} · {g.memberCount}/{g.maxMembers} members · Level {g.level} ({g.hypePoints} Hype)
                  </p>
                  <p className="mt-2 text-sm text-[var(--hp-text)]/90 line-clamp-2">{g.description}</p>
                </button>
              );
            })}
          </div>

          {/* Active Community */}
          {activeGroup && (
            <div className="rounded-xl border border-[var(--hp-border)] bg-[var(--hp-surface)] overflow-hidden lg:col-span-7">
              <div className="border-b border-[var(--hp-border)] bg-[var(--hp-surface-2)] px-5 py-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="text-xs text-[var(--hp-muted)]">{activeGroup.category}</p>
                    <h2 className="text-xl font-bold">{activeGroup.name}</h2>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleJoinToggle(activeGroup.id)}
                      className={`min-h-[40px] rounded-lg px-4 text-sm font-semibold transition-colors ${
                        activeGroup.viewerJoined
                          ? 'border border-[var(--hp-border-strong)] bg-[var(--hp-bg)] text-[var(--hp-text)]'
                          : 'bg-[var(--hp-accent)] text-[var(--hp-accent-text)]'
                      }`}
                    >
                      {activeGroup.viewerJoined ? `Joined (${activeGroup.viewerRole || 'Member'})` : 'Join'}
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
                      className="min-h-[40px] rounded-lg border border-[var(--hp-border)] bg-[var(--hp-bg)] px-3 text-xs text-[var(--hp-muted)] hover:text-[var(--hp-text)]"
                    >
                      Report
                    </button>
                  </div>
                </div>
              </div>

              <div className="p-5 space-y-6">
                <div className="grid grid-cols-3 gap-3 border-b border-[var(--hp-border)] pb-5 text-center">
                  <div>
                    <div className="font-mono-nums text-lg font-bold">{activeGroup.memberCount}</div>
                    <div className="text-xs text-[var(--hp-muted)]">Members</div>
                  </div>
                  <div>
                    <div className="font-mono-nums text-lg font-bold">L{activeGroup.level}</div>
                    <div className="text-xs text-[var(--hp-muted)]">Group Level</div>
                  </div>
                  <div>
                    <div className="font-mono-nums text-lg font-bold">{activeGroup.hypePoints}</div>
                    <div className="text-xs text-[var(--hp-muted)]">Hype Points</div>
                  </div>
                </div>

                <div>
                  <h3 className="flex items-center gap-2 text-sm font-semibold">
                    <Users className="h-4 w-4" />
                    Rules &amp; Eligibility
                  </h3>
                  <ul className="mt-2 space-y-1 text-sm text-[var(--hp-muted)]">
                    {activeGroup.rules.map((r, idx) => (
                      <li key={idx}>• {r}</li>
                    ))}
                  </ul>
                </div>

                <div className="border-t border-[var(--hp-border)] pt-5">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="flex items-center gap-2 text-sm font-semibold">
                      <Calendar className="h-4 w-4" />
                      Community Events
                    </h3>
                    {activeGroup.viewerJoined && ['Owner', 'Admin', 'Moderator'].includes(activeGroup.viewerRole || '') && (
                      <button
                        type="button"
                        onClick={() => setEventOpen((v) => !v)}
                        className="text-xs font-semibold text-[var(--hp-text)] underline"
                      >
                        + Add Event
                      </button>
                    )}
                  </div>

                  {eventOpen && (
                    <form onSubmit={(e) => handleCreateEvent(e, activeGroup.id)} className="mt-3 space-y-2 rounded-lg border border-[var(--hp-border)] bg-[var(--hp-bg)] p-3">
                      <input
                        type="text"
                        required
                        value={newEventTitle}
                        onChange={(e) => setNewEventTitle(e.target.value)}
                        placeholder="Event title"
                        className="w-full min-h-[38px] rounded-md border border-[var(--hp-border)] bg-[var(--hp-surface)] px-3 text-sm"
                      />
                      <input
                        type="text"
                        value={newEventDesc}
                        onChange={(e) => setNewEventDesc(e.target.value)}
                        placeholder="Details"
                        className="w-full min-h-[38px] rounded-md border border-[var(--hp-border)] bg-[var(--hp-surface)] px-3 text-sm"
                      />
                      <button
                        type="submit"
                        className="min-h-[36px] rounded-md bg-[var(--hp-accent)] px-3 text-xs font-semibold text-[var(--hp-accent-text)]"
                      >
                        Schedule Event
                      </button>
                    </form>
                  )}

                  {activeEvents.length === 0 ? (
                    <p className="mt-2 text-sm text-[var(--hp-muted)]">No scheduled events yet.</p>
                  ) : (
                    <div className="mt-3 space-y-3">
                      {activeEvents.map((ev) => (
                        <div key={ev.id} className="rounded-lg border border-[var(--hp-border)] bg-[var(--hp-bg)] p-4">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="font-semibold text-sm">{ev.title}</div>
                            <span className="font-mono-nums text-xs text-[var(--hp-muted)]">
                              {ev.goingCount} going · {ev.interestedCount} interested
                            </span>
                          </div>
                          <p className="mt-1 text-xs text-[var(--hp-muted)]">
                            {ev.category} · {ev.durationMinutes} min
                          </p>
                          <p className="mt-2 text-sm text-[var(--hp-text)]/90">{ev.description}</p>
                          <div className="mt-3 flex flex-wrap gap-2">
                            {(['going', 'interested', 'cant_attend'] as const).map((status) => (
                              <button
                                key={status}
                                type="button"
                                onClick={() => handleRsvp(activeGroup.id, ev.id, status)}
                                className={`min-h-[36px] rounded-md px-3 text-xs font-medium ${
                                  ev.viewerRsvp === status
                                    ? 'bg-[var(--hp-accent)] text-[var(--hp-accent-text)]'
                                    : 'border border-[var(--hp-border)] text-[var(--hp-muted)] hover:text-[var(--hp-text)]'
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

                <div className="border-t border-[var(--hp-border)] pt-5">
                  <h3 className="flex items-center gap-2 text-sm font-semibold">
                    <Flame className="h-4 w-4" />
                    Redeem Hype Promo Code
                  </h3>
                  <div className="mt-2.5 flex gap-2">
                    <input
                      type="text"
                      value={promoInput}
                      onChange={(e) => setPromoInput(e.target.value.toUpperCase())}
                      placeholder="Enter Hype promo code"
                      className="flex-1 min-h-[42px] rounded-lg border border-[var(--hp-border)] bg-[var(--hp-bg)] px-3.5 font-mono-nums text-sm uppercase"
                    />
                    <button
                      type="button"
                      onClick={() => handleRedeemPromo(activeGroup.id)}
                      className="min-h-[42px] rounded-lg bg-[var(--hp-accent)] px-4 text-sm font-semibold text-[var(--hp-accent-text)]"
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
