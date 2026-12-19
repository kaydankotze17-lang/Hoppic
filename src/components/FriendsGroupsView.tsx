import React, { useCallback, useEffect, useState } from 'react';
import {
  Award,
  Bell,
  Calendar,
  Flame,
  Loader2,
  Lock,
  MessageCircle,
  Plus,
  Radio,
  Search,
  Send,
  ShieldAlert,
  UserCheck,
  UserPlus,
  Users,
} from 'lucide-react';
import { apiRequest, getStoredSessionToken } from '../lib/api';
import type {
  AgeCategory,
  CommunityGroupRecord,
  CommunityRoomMessageRecord,
  GroupEventRecord,
  GroupRole,
  MutualFriendRecord,
  PrivateAccountDetails,
} from '../shared/types';
import { formatCommentDateTime } from '../shared/videoPlayback';
import { CustomSelect } from './ui/CustomSelect';

interface RoomMemberSummary {
  userId: string;
  username: string;
  displayName: string;
  avatarUrl: string;
  role: GroupRole;
}

interface FriendsGroupsViewProps {
  currentUser: PrivateAccountDetails | null;
  onRequireAuth: () => void;
  onOpenCreatorProfile?: (userId: string) => void;
  onOpenDirectChat?: (target: { userId: string; username: string; displayName: string }) => void;
  onOpenLiveStream?: (streamId?: string) => void;
  onOpenReportModal: (target: { targetType: 'group'; targetId: string; targetLabel: string }) => void;
}

export const FriendsGroupsView: React.FC<FriendsGroupsViewProps> = ({
  currentUser,
  onRequireAuth,
  onOpenCreatorProfile,
  onOpenDirectChat,
  onOpenLiveStream,
  onOpenReportModal,
}) => {
  const [sectionTab, setSectionTab] = useState<'mutual' | 'communities'>('mutual');

  // Mutual Friends state
  const [mutualFriends, setMutualFriends] = useState<MutualFriendRecord[]>([]);
  const [mutualTotalCount, setMutualTotalCount] = useState(0);
  const [mutualHasMore, setMutualHasMore] = useState(false);
  const [mutualSearch, setMutualSearch] = useState('');
  const [loadingMutual, setLoadingMutual] = useState(false);
  const [loadingMoreMutual, setLoadingMoreMutual] = useState(false);
  const [mutualError, setMutualError] = useState<string | null>(null);

  const [groups, setGroups] = useState<CommunityGroupRecord[]>([]);
  const [events, setEvents] = useState<GroupEventRecord[]>([]);
  const [selectedGroupId, setSelectedGroupId] = useState<string | null>(null);
  const [filter, setFilter] = useState<'recommended' | 'popular' | 'new'>('recommended');
  const [communitySearch, setCommunitySearch] = useState('');
  const [communityCategory, setCommunityCategory] = useState<string>('All');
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

  // Segment 10: Room detail, members, chat & invites
  const [roomMembers, setRoomMembers] = useState<RoomMemberSummary[]>([]);
  const [roomMessages, setRoomMessages] = useState<CommunityRoomMessageRecord[]>([]);
  const [roomMessageInput, setRoomMessageInput] = useState('');
  const [sendingRoomMsg, setSendingRoomMsg] = useState(false);
  const [inviteUsername, setInviteUsername] = useState('');
  const [loadingRoom, setLoadingRoom] = useState(false);

  const loadMutualFriends = useCallback(
    async (opts: { q?: string; append?: boolean; offset?: number } = {}) => {
      if (!currentUser) {
        setMutualFriends([]);
        setMutualTotalCount(0);
        setMutualHasMore(false);
        return;
      }
      const q = typeof opts.q === 'string' ? opts.q : mutualSearch;
      const offset = typeof opts.offset === 'number' ? opts.offset : 0;
      if (opts.append) setLoadingMoreMutual(true);
      else setLoadingMutual(true);
      setMutualError(null);
      try {
        const res = await apiRequest<{
          friends: MutualFriendRecord[];
          totalCount: number;
          hasMore: boolean;
        }>(`/api/friends/mutual?q=${encodeURIComponent(q.trim())}&offset=${offset}&limit=24`);
        setMutualTotalCount(res.totalCount || 0);
        setMutualHasMore(Boolean(res.hasMore));
        setMutualFriends((prev) => {
          if (!opts.append) return res.friends;
          const seen = new Set(prev.map((f) => f.id));
          return [...prev, ...res.friends.filter((f) => !seen.has(f.id))];
        });
      } catch (err) {
        setMutualError(err instanceof Error ? err.message : 'Unable to load mutual friends.');
      } finally {
        setLoadingMutual(false);
        setLoadingMoreMutual(false);
      }
    },
    [currentUser?.id, mutualSearch],
  );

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
    void loadGroups();
  }, [currentUser?.id]);

  useEffect(() => {
    if (!currentUser) {
      setMutualFriends([]);
      return;
    }
    const timer = window.setTimeout(() => {
      void loadMutualFriends({ q: mutualSearch, append: false, offset: 0 });
    }, 180);
    return () => window.clearTimeout(timer);
  }, [currentUser?.id, mutualSearch, loadMutualFriends]);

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

  const communityCategories = Array.from(
    new Set(['All', 'Joined', ...groups.map((g) => g.category).filter(Boolean)]),
  );

  const filteredGroups = [...groups]
    .filter((g) => {
      if (communityCategory === 'Joined' && !g.viewerJoined) return false;
      if (communityCategory !== 'All' && communityCategory !== 'Joined' && g.category !== communityCategory) {
        return false;
      }
      const q = communitySearch.trim().toLowerCase();
      if (q) {
        return `${g.name} ${g.category} ${g.description}`.toLowerCase().includes(q);
      }
      return true;
    })
    .sort((a, b) => {
      if (filter === 'popular') return b.memberCount - a.memberCount;
      if (filter === 'new') return String(b.id || '').localeCompare(String(a.id || ''));
      return b.hypePoints - a.hypePoints;
    });

  const activeGroup = groups.find((g) => g.id === selectedGroupId) || filteredGroups[0] || null;
  const activeEvents = events.filter((e) => e.groupId === activeGroup?.id);

  const loadActiveRoom = useCallback(async (groupId: string) => {
    setLoadingRoom(true);
    try {
      const res = await apiRequest<{
        group: CommunityGroupRecord;
        members: RoomMemberSummary[];
        messages: CommunityRoomMessageRecord[];
        events: GroupEventRecord[];
      }>(`/api/groups/${encodeURIComponent(groupId)}/room`);
      setRoomMembers(res.members || []);
      setRoomMessages(res.messages || []);
      if (Array.isArray(res.events)) {
        setEvents((prev) => {
          const other = prev.filter((e) => e.groupId !== groupId);
          return [...other, ...res.events];
        });
      }
    } catch {
      setRoomMembers([]);
      setRoomMessages([]);
    } finally {
      setLoadingRoom(false);
    }
  }, []);

  useEffect(() => {
    if (sectionTab === 'communities' && activeGroup?.id) {
      void loadActiveRoom(activeGroup.id);
    }
  }, [sectionTab, activeGroup?.id, activeGroup?.viewerJoined, currentUser?.id, loadActiveRoom]);

  // Live room_message SSE listener
  useEffect(() => {
    if (!currentUser || sectionTab !== 'communities' || !activeGroup?.id || typeof EventSource === 'undefined') {
      return;
    }
    const token = getStoredSessionToken();
    const sseUrl = token
      ? `/api/realtime/stream?token=${encodeURIComponent(token)}`
      : '/api/realtime/stream';
    const sse = new EventSource(sseUrl);
    sse.onmessage = (e) => {
      try {
        const evt = JSON.parse(e.data) as { type?: string; payload?: Record<string, unknown> };
        if (evt.type === 'room_message' && evt.payload?.message) {
          const msg = evt.payload.message as CommunityRoomMessageRecord;
          if (msg.groupId === activeGroup.id) {
            setRoomMessages((prev) => (prev.some((m) => m.id === msg.id) ? prev : [...prev, msg]));
          }
        }
      } catch {
        // ignore parse failure
      }
    };
    return () => {
      sse.close();
    };
  }, [currentUser?.id, sectionTab, activeGroup?.id]);

  async function handleSendRoomMessage(e: React.FormEvent) {
    e.preventDefault();
    if (!activeGroup) return;
    if (!currentUser) {
      onRequireAuth();
      return;
    }
    const body = roomMessageInput.trim();
    if (!body || sendingRoomMsg) return;
    setSendingRoomMsg(true);
    setError(null);
    try {
      const res = await apiRequest<{ message: CommunityRoomMessageRecord }>(
        `/api/groups/${encodeURIComponent(activeGroup.id)}/messages`,
        {
          method: 'POST',
          body: JSON.stringify({ body }),
        },
      );
      setRoomMessages((prev) => (prev.some((m) => m.id === res.message.id) ? prev : [...prev, res.message]));
      setRoomMessageInput('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to send room message.');
    } finally {
      setSendingRoomMsg(false);
    }
  }

  async function handleInviteToRoom(e: React.FormEvent) {
    e.preventDefault();
    if (!activeGroup || !inviteUsername.trim()) return;
    setError(null);
    setFeedback(null);
    try {
      const res = await apiRequest<{ invitedUsername: string }>(
        `/api/groups/${encodeURIComponent(activeGroup.id)}/invite`,
        {
          method: 'POST',
          body: JSON.stringify({ username: inviteUsername.trim() }),
        },
      );
      setInviteUsername('');
      setFeedback(`Added @${res.invitedUsername} to ${activeGroup.name}.`);
      await loadActiveRoom(activeGroup.id);
      await loadGroups();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not invite member.');
    }
  }

  async function handleRoleChange(userId: string, role: GroupRole) {
    if (!activeGroup) return;
    setError(null);
    try {
      await apiRequest(`/api/groups/${encodeURIComponent(activeGroup.id)}/members/${encodeURIComponent(userId)}/role`, {
        method: 'PATCH',
        body: JSON.stringify({ role }),
      });
      await loadActiveRoom(activeGroup.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update member role.');
    }
  }

  async function handleToggleEventReminder(groupId: string, eventId: string) {
    if (!currentUser) {
      onRequireAuth();
      return;
    }
    setError(null);
    try {
      await apiRequest(`/api/groups/${encodeURIComponent(groupId)}/events/${encodeURIComponent(eventId)}/remind`, {
        method: 'POST',
      });
      await loadActiveRoom(groupId);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update reminder.');
    }
  }

  async function handleUpdateEventStatus(groupId: string, eventId: string, eventStatus: 'scheduled' | 'live' | 'ended') {
    setError(null);
    try {
      await apiRequest(`/api/groups/${encodeURIComponent(groupId)}/events/${encodeURIComponent(eventId)}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ eventStatus }),
      });
      await loadActiveRoom(groupId);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update live status.');
    }
  }

  return (
    <div className="mx-auto max-w-6xl px-4 pt-5 pb-24 lg:px-8 lg:py-8">
      <div className="flex flex-col gap-4 border-b border-[var(--hp-border)] pb-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Friends &amp; Communities</h1>
          <p className="mt-1 text-sm text-[var(--hp-muted)]">
            {sectionTab === 'mutual'
              ? 'Mutual friends appear when you and another creator follow each other.'
              : 'Create or join communities · Age eligibility checked privately on the server'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 rounded-xl border border-[var(--hp-border)] bg-[var(--hp-surface)] p-1">
            <button
              type="button"
              onClick={() => setSectionTab('mutual')}
              className={`min-h-[38px] rounded-lg px-3.5 text-xs font-semibold transition-colors ${
                sectionTab === 'mutual'
                  ? 'bg-[var(--hp-accent)] text-white'
                  : 'text-[var(--hp-muted)] hover:text-[var(--hp-text)]'
              }`}
            >
              Mutual Friends{currentUser ? ` (${mutualTotalCount})` : ''}
            </button>
            <button
              type="button"
              onClick={() => setSectionTab('communities')}
              className={`min-h-[38px] rounded-lg px-3.5 text-xs font-semibold transition-colors ${
                sectionTab === 'communities'
                  ? 'bg-[var(--hp-accent)] text-white'
                  : 'text-[var(--hp-muted)] hover:text-[var(--hp-text)]'
              }`}
            >
              Communities ({groups.length})
            </button>
          </div>

          {sectionTab === 'communities' && (
            <>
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
            </>
          )}
        </div>
      </div>

      {sectionTab === 'mutual' ? (
        <div className="mt-6 space-y-5">
          {!currentUser ? (
            <div className="hp-glass rounded-2xl border border-[var(--hp-border)] bg-[var(--hp-surface)] p-8 text-center">
              <UserCheck className="mx-auto h-10 w-10 text-[var(--hp-cyan)]" />
              <h2 className="mt-3 text-lg font-bold">See Your Mutual Friends</h2>
              <p className="mt-1 text-sm text-[var(--hp-muted)]">
                Sign in to see creators you mutually follow and jump directly into a conversation.
              </p>
              <button
                type="button"
                onClick={onRequireAuth}
                className="mt-5 min-h-[44px] rounded-xl bg-[var(--hp-accent)] px-6 text-sm font-semibold text-white"
              >
                Sign In
              </button>
            </div>
          ) : (
            <>
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex flex-1 items-center gap-2 rounded-xl border border-[var(--hp-border)] bg-[var(--hp-surface)] px-3.5">
                  <Search className="h-4 w-4 text-[var(--hp-muted)]" />
                  <input
                    type="search"
                    aria-label="Search mutual friends"
                    value={mutualSearch}
                    onChange={(e) => setMutualSearch(e.target.value)}
                    placeholder="Search mutual friends by name or @username..."
                    className="min-h-[42px] w-full bg-transparent text-sm text-[var(--hp-text)] focus:outline-none"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => void loadMutualFriends({ q: mutualSearch, append: false, offset: 0 })}
                  className="min-h-[42px] shrink-0 rounded-xl border border-[var(--hp-border)] bg-[var(--hp-surface)] px-4 text-xs font-semibold text-[var(--hp-text)] hover:bg-[var(--hp-surface-2)]"
                >
                  Refresh List
                </button>
              </div>

              {mutualError && (
                <div
                  style={{
                    backgroundColor: 'var(--hp-danger-bg)',
                    borderColor: 'var(--hp-danger-border)',
                    color: 'var(--hp-danger-text)',
                  }}
                  className="rounded-xl border px-4 py-3 text-xs"
                >
                  {mutualError}
                </div>
              )}

              {loadingMutual ? (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  {[1, 2, 3].map((k) => (
                    <div
                      key={k}
                      className="h-32 animate-pulse rounded-2xl border border-[var(--hp-border)] bg-[var(--hp-surface)] p-4"
                    />
                  ))}
                </div>
              ) : mutualFriends.length === 0 ? (
                <div className="hp-glass rounded-2xl border border-[var(--hp-border)] bg-[var(--hp-surface)] p-10 text-center">
                  <Users className="mx-auto h-9 w-9 text-[var(--hp-muted)]" />
                  <h2 className="mt-3 text-base font-bold">
                    {mutualSearch.trim() ? 'No matching mutual friends' : 'No mutual friends yet'}
                  </h2>
                  <p className="mt-1 text-sm text-[var(--hp-muted)]">
                    {mutualSearch.trim()
                      ? `No mutual friend matched "${mutualSearch.trim()}".`
                      : 'Mutual friends appear automatically when two HopPic accounts follow each other.'}
                  </p>
                </div>
              ) : (
                <>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                    {mutualFriends.map((friend) => {
                      const initials = (friend.displayName || friend.username).slice(0, 2).toUpperCase();
                      return (
                        <div
                          key={friend.id}
                          className="hp-glass flex flex-col justify-between gap-3 rounded-2xl border border-[var(--hp-border)] bg-[var(--hp-surface)] p-4 transition-colors hover:border-[var(--hp-border-strong)]"
                        >
                          <div className="flex items-start gap-3">
                            <button
                              type="button"
                              onClick={() => onOpenCreatorProfile?.(friend.id)}
                              className="relative h-12 w-12 shrink-0 rounded-full"
                              aria-label={`Open ${friend.displayName}'s profile`}
                            >
                              {friend.avatarUrl ? (
                                <img
                                  src={friend.avatarUrl}
                                  alt={friend.displayName}
                                  referrerPolicy="no-referrer"
                                  className="h-12 w-12 rounded-full border border-[var(--hp-border-strong)] object-cover"
                                />
                              ) : (
                                <div className="flex h-12 w-12 items-center justify-center rounded-full border border-[var(--hp-border-strong)] bg-[var(--hp-surface-2)] text-sm font-bold">
                                  {initials}
                                </div>
                              )}
                              {friend.isOnline && (
                                <span
                                  aria-label="Online now"
                                  className="absolute right-0 bottom-0 h-3 w-3 rounded-full border-2 border-[var(--hp-surface)] bg-emerald-500"
                                />
                              )}
                            </button>

                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => onOpenCreatorProfile?.(friend.id)}
                                  className="truncate text-sm font-bold text-[var(--hp-text)] hover:underline"
                                >
                                  {friend.displayName}
                                </button>
                                <span className="inline-flex shrink-0 items-center gap-0.5 font-mono-nums text-[11px] font-semibold text-[var(--hp-cyan)]">
                                  <Award className="h-3 w-3" />
                                  Lv.{friend.level || 1}
                                </span>
                              </div>
                              <div className="truncate text-xs text-[var(--hp-muted)]">
                                @{friend.username} ·{' '}
                                {friend.isOnline
                                  ? 'Active now'
                                  : friend.lastSeenAt
                                  ? `Seen ${formatCommentDateTime(friend.lastSeenAt)}`
                                  : 'Mutual'}
                              </div>
                              {friend.bio && (
                                <p className="mt-1.5 line-clamp-2 text-xs text-[var(--hp-text)]/85">
                                  {friend.bio}
                                </p>
                              )}
                            </div>
                          </div>

                          <div className="flex items-center gap-2 border-t border-[var(--hp-border)] pt-3">
                            <button
                              type="button"
                              onClick={() => onOpenCreatorProfile?.(friend.id)}
                              className="min-h-[38px] flex-1 rounded-xl border border-[var(--hp-border)] bg-[var(--hp-bg)] px-3 text-xs font-semibold text-[var(--hp-text)] hover:bg-[var(--hp-surface-2)]"
                            >
                              Profile
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                onOpenDirectChat?.({
                                  userId: friend.id,
                                  username: friend.username,
                                  displayName: friend.displayName,
                                })
                              }
                              className="inline-flex min-h-[38px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-[var(--hp-accent)] px-3 text-xs font-semibold text-white hover:opacity-95"
                            >
                              <MessageCircle className="h-3.5 w-3.5" />
                              <span>Message</span>
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {mutualHasMore && (
                    <div className="flex justify-center pt-2">
                      <button
                        type="button"
                        disabled={loadingMoreMutual}
                        onClick={() =>
                          void loadMutualFriends({
                            q: mutualSearch,
                            append: true,
                            offset: mutualFriends.length,
                          })
                        }
                        className="inline-flex min-h-[40px] items-center gap-2 rounded-xl border border-[var(--hp-border)] bg-[var(--hp-surface)] px-5 text-xs font-semibold text-[var(--hp-text)] hover:bg-[var(--hp-surface-2)]"
                      >
                        {loadingMoreMutual && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                        <span>Load more friends</span>
                      </button>
                    </div>
                  )}
                </>
              )}
            </>
          )}
        </div>
      ) : (
        <>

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
            <CustomSelect
              ariaLabel="Community age eligibility"
              value={newGroupAge}
              onChange={(val) => setNewGroupAge(val as AgeCategory)}
              options={[
                { value: 'teen', label: 'All Eligible (Teen & Adult)' },
                { value: 'adult', label: 'Adult 18+ Only' },
              ]}
            />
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

      {/* Upgraded Search & Category Chips */}
      <div className="mt-5 space-y-3">
        <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative flex-1 max-w-md">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--hp-muted)]" />
            <input
              type="search"
              aria-label="Search communities"
              value={communitySearch}
              onChange={(e) => setCommunitySearch(e.target.value)}
              placeholder="Search communities by name, topic, or vibe..."
              className="min-h-[42px] w-full rounded-xl border border-[var(--hp-border)] bg-[var(--hp-surface)] pl-10 pr-3.5 text-sm text-[var(--hp-text)] placeholder:text-[var(--hp-muted)]/70"
            />
          </div>
          <div className="flex items-center gap-2 text-xs text-[var(--hp-muted)]">
            <Flame className="h-3.5 w-3.5 text-amber-300" />
            <span className="font-mono-nums">{filteredGroups.length} active</span>
            <span>·</span>
            <span className="font-mono-nums">{groups.filter((g) => g.viewerJoined).length} joined</span>
          </div>
        </div>
        <div className="flex gap-1.5 overflow-x-auto no-scrollbar pb-1">
          {communityCategories.map((cat) => {
            const active = communityCategory === cat;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => setCommunityCategory(cat)}
                className={`shrink-0 min-h-[34px] rounded-xl border px-3.5 text-xs font-semibold transition-colors ${
                  active
                    ? 'border-[var(--hp-cyan)] bg-[var(--hp-brand-soft)] text-[var(--hp-text)]'
                    : 'border-[var(--hp-border)] bg-[var(--hp-surface)] text-[var(--hp-muted)] hover:text-[var(--hp-text)]'
                }`}
              >
                {cat}
              </button>
            );
          })}
        </div>
      </div>

      {loading ? (
        <p className="mt-8 text-sm text-[var(--hp-muted)]">Loading communities...</p>
      ) : filteredGroups.length === 0 ? (
        <div className="mt-8 rounded-2xl border border-[var(--hp-border)] bg-[var(--hp-surface)] p-8 text-center">
          <Users className="mx-auto h-9 w-9 text-[var(--hp-muted)]" />
          <h2 className="mt-3 text-base font-semibold">
            {groups.length === 0 ? 'No communities created yet' : 'No matching communities'}
          </h2>
          <p className="mt-1 text-sm text-[var(--hp-muted)]">
            {groups.length === 0
              ? 'Create the first community to get started.'
              : 'Try clearing your search or choosing another category.'}
          </p>
        </div>
      ) : (
        <div className="mt-5 grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Upgraded Discovery Cards */}
          <div className="space-y-3 lg:col-span-5">
            {filteredGroups.map((g, idx) => {
              const selected = activeGroup?.id === g.id;
              const fillPct = Math.min(100, Math.round((g.memberCount / Math.max(1, g.maxMembers)) * 100));
              const accents = [
                'from-sky-500 via-blue-600 to-indigo-700',
                'from-purple-500 via-fuchsia-600 to-rose-600',
                'from-emerald-500 via-teal-600 to-cyan-700',
                'from-amber-500 via-orange-600 to-red-600',
              ];
              return (
                <button
                  key={g.id}
                  type="button"
                  onClick={() => setSelectedGroupId(g.id)}
                  className={`w-full overflow-hidden rounded-2xl border text-left transition-all ${
                    selected
                      ? 'border-[var(--hp-cyan)] bg-[var(--hp-surface-2)] shadow-lg'
                      : 'border-[var(--hp-border)] bg-[var(--hp-surface)] hover:border-[var(--hp-border-strong)] hover:bg-[var(--hp-surface-2)]/60'
                  }`}
                >
                  <div className={`h-2 w-full bg-gradient-to-r ${accents[idx % accents.length]}`} />
                  <div className="p-4">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="rounded-md bg-[var(--hp-bg)] px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-[var(--hp-cyan)]">
                            {g.category || 'Community'}
                          </span>
                          <span className="rounded-md bg-amber-500/15 px-1.5 py-0.5 font-mono-nums text-[10px] font-bold text-amber-200">
                            Lv.{g.level}
                          </span>
                          {g.viewerJoined && (
                            <span className="rounded-md bg-emerald-500/20 px-1.5 py-0.5 text-[10px] font-bold text-emerald-200">
                              Joined
                            </span>
                          )}
                        </div>
                        <h2 className="mt-1.5 text-base font-bold truncate text-[var(--hp-text)]">{g.name}</h2>
                      </div>
                      {g.ageCategory === 'adult' && (
                        <Lock className="mt-1 h-4 w-4 shrink-0 text-[var(--hp-warn-text)]" aria-label="18+ eligibility required" />
                      )}
                    </div>
                    <p className="mt-1.5 text-xs text-[var(--hp-muted)] line-clamp-2">{g.description}</p>
                    <div className="mt-3 flex items-center justify-between text-[11px] text-[var(--hp-muted)] font-mono-nums">
                      <span className="inline-flex items-center gap-1">
                        <Users className="h-3.5 w-3.5" />
                        {g.memberCount}/{g.maxMembers}
                      </span>
                      <span className="inline-flex items-center gap-1 text-amber-200">
                        <Flame className="h-3.5 w-3.5" />
                        {g.hypePoints} Hype
                      </span>
                    </div>
                    <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-[var(--hp-bg)]">
                      <div
                        className={`h-full rounded-full bg-gradient-to-r ${accents[idx % accents.length]}`}
                        style={{ width: `${fillPct}%` }}
                      />
                    </div>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Active Community */}
          {activeGroup && (
            <div className="rounded-xl border border-[var(--hp-border)] bg-[var(--hp-surface)] overflow-hidden lg:col-span-7">
              <div className="border-b border-[var(--hp-border)] bg-[var(--hp-surface-2)] px-5 py-5">
                {(activeGroup.coverUrl || activeGroup.bannerUrl) && (
                  <img
                    src={activeGroup.coverUrl || activeGroup.bannerUrl}
                    alt={`${activeGroup.name} banner`}
                    className="mb-3 h-28 w-full rounded-lg object-cover border border-[var(--hp-border)]"
                  />
                )}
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

                {/* Member-Only Room Chat */}
                <div className="space-y-3 rounded-xl border border-[var(--hp-border)] bg-[var(--hp-bg)] p-4">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="flex items-center gap-2 text-sm font-semibold">
                      <MessageCircle className="h-4 w-4 text-[var(--hp-cyan)]" />
                      <span>Community Room Chat</span>
                    </h3>
                    <span className="text-[11px] text-[var(--hp-muted)]">
                      {activeGroup.viewerJoined ? 'Live members chat' : 'Members only'}
                    </span>
                  </div>

                  {!activeGroup.viewerJoined ? (
                    <div className="rounded-lg border border-[var(--hp-border)] bg-[var(--hp-surface)] p-4 text-center text-xs text-[var(--hp-muted)]">
                      Join this community to access member-only room chat and event reminders.
                    </div>
                  ) : (
                    <>
                      <div className="max-h-56 space-y-2 overflow-y-auto pr-1">
                        {loadingRoom && roomMessages.length === 0 ? (
                          <p className="text-xs text-[var(--hp-muted)]">Loading room messages...</p>
                        ) : roomMessages.length === 0 ? (
                          <p className="text-xs text-[var(--hp-muted)]">No messages yet. Say hello to the room!</p>
                        ) : (
                          roomMessages.map((m) => (
                            <div
                              key={m.id}
                              className="rounded-lg border border-[var(--hp-border)] bg-[var(--hp-surface)] px-3 py-2 text-xs"
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="font-semibold text-[var(--hp-text)]">
                                  @{m.senderUsername}{' '}
                                  <span className="text-[10px] font-normal text-[var(--hp-cyan)]">
                                    · {m.senderRole}
                                  </span>
                                </span>
                                <span className="text-[10px] text-[var(--hp-muted)]">
                                  {formatCommentDateTime(m.createdAt)}
                                </span>
                              </div>
                              <p className="mt-1 text-[var(--hp-text)]/90">{m.body}</p>
                            </div>
                          ))
                        )}
                      </div>
                      <form onSubmit={(e) => void handleSendRoomMessage(e)} className="flex gap-2">
                        <input
                          type="text"
                          value={roomMessageInput}
                          onChange={(e) => setRoomMessageInput(e.target.value)}
                          placeholder={`Message ${activeGroup.name}...`}
                          aria-label="Community room message"
                          className="min-h-[40px] flex-1 rounded-lg border border-[var(--hp-border)] bg-[var(--hp-surface)] px-3 text-xs"
                        />
                        <button
                          type="submit"
                          disabled={sendingRoomMsg || !roomMessageInput.trim()}
                          aria-label="Send room message"
                          className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-[var(--hp-accent)] px-3.5 text-xs font-semibold text-white disabled:opacity-50"
                        >
                          <Send className="h-3.5 w-3.5" />
                          <span>Send</span>
                        </button>
                      </form>
                    </>
                  )}
                </div>

                {/* Members & Invite Panel */}
                {activeGroup.viewerJoined && (
                  <div className="space-y-3 rounded-xl border border-[var(--hp-border)] bg-[var(--hp-bg)] p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 className="flex items-center gap-2 text-sm font-semibold">
                        <UserPlus className="h-4 w-4 text-[var(--hp-cyan)]" />
                        <span>Room Members ({roomMembers.length})</span>
                      </h3>
                      <form onSubmit={(e) => void handleInviteToRoom(e)} className="flex gap-1.5">
                        <input
                          type="text"
                          value={inviteUsername}
                          onChange={(e) => setInviteUsername(e.target.value)}
                          placeholder="Invite @username"
                          aria-label="Invite user by username"
                          className="min-h-[34px] w-36 rounded-lg border border-[var(--hp-border)] bg-[var(--hp-surface)] px-2.5 text-xs"
                        />
                        <button
                          type="submit"
                          className="min-h-[34px] rounded-lg bg-[var(--hp-surface-2)] px-3 text-xs font-semibold text-[var(--hp-text)]"
                        >
                          Invite
                        </button>
                      </form>
                    </div>
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                      {roomMembers.slice(0, 10).map((mem) => {
                        const canManageRoles =
                          ['Owner', 'Admin', 'Moderator'].includes(activeGroup.viewerRole || '') &&
                          mem.role !== 'Owner' &&
                          mem.userId !== currentUser?.id;
                        return (
                          <div
                            key={mem.userId}
                            className="flex items-center justify-between gap-2 rounded-lg border border-[var(--hp-border)] bg-[var(--hp-surface)] px-3 py-2 text-xs"
                          >
                            <button
                              type="button"
                              onClick={() => onOpenCreatorProfile?.(mem.userId)}
                              className="min-w-0 truncate text-left font-medium hover:underline"
                            >
                              @{mem.username}
                            </button>
                            {canManageRoles ? (
                              <select
                                aria-label={`Role for @${mem.username}`}
                                value={mem.role}
                                onChange={(e) => void handleRoleChange(mem.userId, e.target.value as GroupRole)}
                                className="rounded border border-[var(--hp-border)] bg-[var(--hp-bg)] px-1.5 py-0.5 text-[11px]"
                              >
                                <option value="Member">Member</option>
                                <option value="Helper">Helper</option>
                                <option value="VIP">VIP</option>
                                <option value="Moderator">Moderator</option>
                                <option value="Admin">Admin</option>
                              </select>
                            ) : (
                              <span className="shrink-0 text-[11px] font-semibold text-[var(--hp-cyan)]">{mem.role}</span>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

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
                      {activeEvents.map((ev) => {
                        const isHostOrMod =
                          Boolean(currentUser && ev.hostUserId === currentUser.id) ||
                          ['Owner', 'Admin', 'Moderator'].includes(activeGroup.viewerRole || '');
                        return (
                          <div key={ev.id} className="rounded-lg border border-[var(--hp-border)] bg-[var(--hp-bg)] p-4">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="flex items-center gap-2">
                                <span className="font-semibold text-sm">{ev.title}</span>
                                <span
                                  className={`rounded px-1.5 py-0.5 text-[10px] font-bold uppercase ${
                                    ev.eventStatus === 'live'
                                      ? 'bg-emerald-500/20 text-emerald-300'
                                      : ev.eventStatus === 'ended'
                                      ? 'bg-white/10 text-[var(--hp-muted)]'
                                      : 'bg-[var(--hp-accent)]/20 text-[var(--hp-cyan)]'
                                  }`}
                                >
                                  {ev.eventStatus || 'scheduled'}
                                </span>
                              </div>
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
                              <button
                                type="button"
                                onClick={() => void handleToggleEventReminder(activeGroup.id, ev.id)}
                                className={`inline-flex min-h-[36px] items-center gap-1 rounded-md px-3 text-xs font-medium ${
                                  ev.viewerReminded
                                    ? 'border border-[var(--hp-cyan)] text-[var(--hp-cyan)]'
                                    : 'border border-[var(--hp-border)] text-[var(--hp-muted)] hover:text-[var(--hp-text)]'
                                }`}
                              >
                                <Bell className="h-3.5 w-3.5" />
                                <span>{ev.viewerReminded ? 'Reminder On' : 'Remind Me'}</span>
                              </button>
                              {onOpenLiveStream && ev.eventStatus === 'live' && (
                                <button
                                  type="button"
                                  onClick={() => onOpenLiveStream(ev.liveStreamId || undefined)}
                                  className="inline-flex min-h-[36px] items-center gap-1 rounded-md bg-emerald-600 px-3 text-xs font-semibold text-white"
                                >
                                  <Radio className="h-3.5 w-3.5" />
                                  <span>Open HopPic LIVE</span>
                                </button>
                              )}
                              {isHostOrMod && ev.eventStatus !== 'live' && (
                                <button
                                  type="button"
                                  onClick={() => void handleUpdateEventStatus(activeGroup.id, ev.id, 'live')}
                                  className="min-h-[36px] rounded-md border border-[var(--hp-border)] px-3 text-xs font-medium text-[var(--hp-cyan)]"
                                >
                                  Go Live
                                </button>
                              )}
                              {isHostOrMod && ev.eventStatus === 'live' && (
                                <button
                                  type="button"
                                  onClick={() => void handleUpdateEventStatus(activeGroup.id, ev.id, 'ended')}
                                  className="min-h-[36px] rounded-md border border-[var(--hp-border)] px-3 text-xs font-medium text-[var(--hp-muted)]"
                                >
                                  End Live
                                </button>
                              )}
                            </div>
                          </div>
                        );
                      })}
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
        </>
      )}
    </div>
  );
};
