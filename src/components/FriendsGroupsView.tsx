/**
 * @file src/components/FriendsGroupsView.tsx
 * @description Mutual Friends directory plus a full Discord-style Communities workspace:
 * vertical server rail, categorized text/announcement/showcase/voice channels, live message
 * feed with replies, emoji reactions, pinned messages, events drawer, invite & Hype promo
 * redemption, and role-grouped right member sidebar.
 */

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Award,
  Bell,
  Calendar,
  ChevronDown,
  Compass,
  Copy,
  Crown,
  Flag,
  Flame,
  Gift,
  Hash,
  Headphones,
  Loader2,
  Lock,
  Megaphone,
  MessageCircle,
  Mic,
  MicOff,
  Pencil,
  Pin,
  Plus,
  Radio,
  Reply,
  Search,
  Send,
  Settings,
  Shield,
  ShieldAlert,
  SmilePlus,
  Sparkles,
  Trash2,
  UserCheck,
  UserPlus,
  Users,
  Volume2,
  X,
} from 'lucide-react';
import { apiRequest, getStoredSessionToken } from '../lib/api';
import type {
  AgeCategory,
  CommunityChannelRecord,
  CommunityGroupRecord,
  CommunityRoomMessageRecord,
  GroupEventRecord,
  GroupRole,
  MutualFriendRecord,
  PrivateAccountDetails,
} from '../shared/types';
import { formatCommentDateTime } from '../shared/videoPlayback';
import { AvatarWithDecor } from './AvatarWithDecor';
import { CommunityHubDrawer } from './CommunityHubDrawer';
import { ServerRolesModal } from './ServerRolesModal';
import { CustomSelect } from './ui/CustomSelect';

interface RoomMemberSummary {
  userId: string;
  username: string;
  displayName: string;
  avatarUrl: string;
  role: GroupRole;
  customRoleIds?: string[];
  mutedUntil?: string | null;
}

interface FriendsGroupsViewProps {
  currentUser: PrivateAccountDetails | null;
  mode?: 'friends' | 'communities' | 'all';
  onRequireAuth: () => void;
  onOpenCreatorProfile?: (userId: string) => void;
  onOpenDirectChat?: (target: { userId: string; username: string; displayName: string }) => void;
  onOpenLiveStream?: (streamId?: string) => void;
  onStartGroupCall?: (opts: { roomId: string; title: string; mode: 'audio' | 'video' }) => void;
  onOpenReportModal: (target: {
    targetType: 'group' | 'message';
    targetId: string;
    targetLabel: string;
  }) => void;
}

const DEFAULT_CHANNELS: CommunityChannelRecord[] = [
  { id: 'announcements', name: 'announcements', category: 'Information', kind: 'announcement', description: 'Server news, rules & updates' },
  { id: 'general', name: 'general', category: 'Text Channels', kind: 'text', description: 'Hang out and talk with everyone' },
  { id: 'edits-showcase', name: 'edits-showcase', category: 'Creative', kind: 'showcase', description: 'Drop your best clips, edits & previews' },
  { id: 'voice-lounge', name: 'voice-lounge', category: 'Voice Lounges', kind: 'voice', description: 'Live watch parties & voice sessions' },
];

const QUICK_EMOJIS = ['🔥', '❤️', '😂', '👏', '💀', '🎄'];

const ROLE_COLOR: Record<GroupRole, string> = {
  Owner: 'text-amber-300',
  Admin: 'text-rose-300',
  Moderator: 'text-sky-300',
  Helper: 'text-emerald-300',
  VIP: 'text-fuchsia-300',
  Member: 'text-[#ECF6FF]',
};

const ROLE_ORDER: GroupRole[] = ['Owner', 'Admin', 'Moderator', 'Helper', 'VIP', 'Member'];

function serverGradient(id: string): string {
  const grads = [
    'from-indigo-500 to-purple-600',
    'from-sky-500 to-blue-600',
    'from-emerald-500 to-teal-600',
    'from-rose-500 to-pink-600',
    'from-amber-500 to-orange-600',
    'from-violet-500 to-fuchsia-600',
  ];
  let sum = 0;
  for (let i = 0; i < id.length; i += 1) sum += id.charCodeAt(i);
  return grads[sum % grads.length];
}

export const FriendsGroupsView: React.FC<FriendsGroupsViewProps> = ({
  currentUser,
  mode = 'all',
  onRequireAuth,
  onOpenCreatorProfile,
  onOpenDirectChat,
  onOpenLiveStream,
  onStartGroupCall,
  onOpenReportModal,
}) => {
  const [sectionTab, setSectionTab] = useState<'mutual' | 'communities'>(
    mode === 'friends' ? 'mutual' : 'communities',
  );
  const [hubDrawerTab, setHubDrawerTab] = useState<'perks' | 'bots' | 'giveaways' | 'settings' | null>(null);
  const [rolesModalOpen, setRolesModalOpen] = useState(false);
  const [msgSearchOpen, setMsgSearchOpen] = useState(false);
  const [msgSearchQuery, setMsgSearchQuery] = useState('');
  const [editingMsgId, setEditingMsgId] = useState<string | null>(null);
  const [editingMsgBody, setEditingMsgBody] = useState('');
  const [activeActionMsgId, setActiveActionMsgId] = useState<string | null>(null);

  useEffect(() => {
    if (mode === 'friends') setSectionTab('mutual');
    else if (mode === 'communities') setSectionTab('communities');
  }, [mode]);

  // Mutual Friends state
  const [mutualFriends, setMutualFriends] = useState<MutualFriendRecord[]>([]);
  const [mutualTotalCount, setMutualTotalCount] = useState(0);
  const [mutualHasMore, setMutualHasMore] = useState(false);
  const [mutualSearch, setMutualSearch] = useState('');
  const [loadingMutual, setLoadingMutual] = useState(false);
  const [loadingMoreMutual, setLoadingMoreMutual] = useState(false);
  const [mutualError, setMutualError] = useState<string | null>(null);

  // Communities / Discord server state
  const [groups, setGroups] = useState<CommunityGroupRecord[]>([]);
  const [events, setEvents] = useState<GroupEventRecord[]>([]);
  const [selectedGroupId, setSelectedGroupId] = useState<string | null>(null);
  const [serverView, setServerView] = useState<'server' | 'discover'>('server');
  const [activeChannelId, setActiveChannelId] = useState<string>('general');
  const [showMembersRail, setShowMembersRail] = useState(true);
  const [showPinnedDrawer, setShowPinnedDrawer] = useState(false);
  const [showEventsDrawer, setShowEventsDrawer] = useState(false);
  const [mobileChannelsOpen, setMobileChannelsOpen] = useState(false);
  const [serverMenuOpen, setServerMenuOpen] = useState(false);
  const [serverBoostExpanded, setServerBoostExpanded] = useState(false);
  const [vcMuted, setVcMuted] = useState(false);
  const [vcDeafened, setVcDeafened] = useState(false);

  const [filter, setFilter] = useState<'recommended' | 'popular' | 'new'>('recommended');
  const [communitySearch, setCommunitySearch] = useState('');
  const [communityCategory, setCommunityCategory] = useState<string>('All');
  const [promoInput, setPromoInput] = useState('');
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  // Create Server modal
  const [createOpen, setCreateOpen] = useState(false);
  const [newGroupName, setNewGroupName] = useState('');
  const [newGroupCategory, setNewGroupCategory] = useState('Creators');
  const [newGroupDesc, setNewGroupDesc] = useState('');
  const [newGroupAge, setNewGroupAge] = useState<AgeCategory>('teen');

  // Create Channel modal
  const [createChannelOpen, setCreateChannelOpen] = useState(false);
  const [newChannelName, setNewChannelName] = useState('');
  const [newChannelCategory, setNewChannelCategory] = useState('Text Channels');
  const [newChannelKind, setNewChannelKind] = useState<CommunityChannelRecord['kind']>('text');
  const [newChannelDesc, setNewChannelDesc] = useState('');

  // Create Event modal
  const [eventOpen, setEventOpen] = useState(false);
  const [newEventTitle, setNewEventTitle] = useState('');
  const [newEventDesc, setNewEventDesc] = useState('');

  // Room detail, chat & replies
  const [roomMembers, setRoomMembers] = useState<RoomMemberSummary[]>([]);
  const [roomMessages, setRoomMessages] = useState<CommunityRoomMessageRecord[]>([]);
  const [roomMessageInput, setRoomMessageInput] = useState('');
  const [replyingTo, setReplyingTo] = useState<CommunityRoomMessageRecord | null>(null);
  const [reactPickerMsgId, setReactPickerMsgId] = useState<string | null>(null);
  const [sendingRoomMsg, setSendingRoomMsg] = useState(false);
  const [inviteUsername, setInviteUsername] = useState('');
  const [inviteOpen, setInviteOpen] = useState(false);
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

  const activeGroup = useMemo(
    () => groups.find((g) => g.id === selectedGroupId) || groups[0] || null,
    [groups, selectedGroupId],
  );

  const serverChannels: CommunityChannelRecord[] = useMemo(() => {
    if (activeGroup?.channels && activeGroup.channels.length > 0) return activeGroup.channels;
    return DEFAULT_CHANNELS;
  }, [activeGroup?.channels]);

  const groupedChannels = useMemo(() => {
    const map = new Map<string, CommunityChannelRecord[]>();
    for (const ch of serverChannels) {
      const list = map.get(ch.category) || [];
      list.push(ch);
      map.set(ch.category, list);
    }
    return Array.from(map.entries());
  }, [serverChannels]);

  const activeChannel =
    serverChannels.find((c) => c.id === activeChannelId) ||
    serverChannels.find((c) => c.id === 'general') ||
    serverChannels[0];

  const activeEvents = events.filter((e) => e.groupId === activeGroup?.id);

  const channelMessages = useMemo(() => {
    const q = msgSearchQuery.trim().toLowerCase();
    return roomMessages.filter((m) => {
      const matchesChannel = !m.channelId ? activeChannel?.id === 'general' : m.channelId === activeChannel?.id;
      if (!matchesChannel) return false;
      if (!q) return true;
      return (
        m.body.toLowerCase().includes(q) ||
        m.senderUsername.toLowerCase().includes(q) ||
        (m.senderDisplayName || '').toLowerCase().includes(q)
      );
    });
  }, [roomMessages, activeChannel?.id, msgSearchQuery]);

  const pinnedMessages = useMemo(
    () => channelMessages.filter((m) => m.pinned),
    [channelMessages],
  );

  const customRolesById = useMemo(() => {
    const map = new Map<string, NonNullable<CommunityGroupRecord['customRoles']>[number]>();
    for (const r of activeGroup?.customRoles || []) map.set(r.id, r);
    return map;
  }, [activeGroup?.customRoles]);

  const memberById = useMemo(() => {
    const map = new Map<string, RoomMemberSummary>();
    for (const m of roomMembers) map.set(m.userId, m);
    return map;
  }, [roomMembers]);

  const membersByRole = useMemo(() => {
    const map = new Map<GroupRole, RoomMemberSummary[]>();
    for (const r of ROLE_ORDER) map.set(r, []);
    for (const m of roomMembers) {
      const list = map.get(m.role) || [];
      list.push(m);
      map.set(m.role, list);
    }
    return ROLE_ORDER.map((role) => ({ role, members: map.get(role) || [] })).filter(
      (g) => g.members.length > 0,
    );
  }, [roomMembers]);

  const canManageServer = Boolean(
    activeGroup?.viewerRole && ['Owner', 'Admin', 'Moderator'].includes(activeGroup.viewerRole),
  );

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
      setGroups((prev) => prev.map((g) => (g.id === res.group.id ? { ...g, ...res.group } : g)));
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

  // Live SSE room updates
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
        // ignore parse errors
      }
    };
    return () => {
      sse.close();
    };
  }, [currentUser?.id, sectionTab, activeGroup?.id]);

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
      setServerView('server');
      setFeedback(`Server "${res.group.name}" created!`);
      await loadGroups();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create server.');
    }
  }

  async function handleCreateChannel(e: React.FormEvent) {
    e.preventDefault();
    if (!activeGroup) return;
    setError(null);
    try {
      const res = await apiRequest<{ channel: CommunityChannelRecord; channels: CommunityChannelRecord[] }>(
        `/api/groups/${encodeURIComponent(activeGroup.id)}/channels`,
        {
          method: 'POST',
          body: JSON.stringify({
            name: newChannelName,
            category: newChannelCategory,
            kind: newChannelKind,
            description: newChannelDesc,
          }),
        },
      );
      setGroups((prev) =>
        prev.map((g) => (g.id === activeGroup.id ? { ...g, channels: res.channels } : g)),
      );
      setActiveChannelId(res.channel.id);
      setNewChannelName('');
      setNewChannelDesc('');
      setCreateChannelOpen(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create channel.');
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
      setFeedback(res.joined ? 'Joined server!' : 'Left server.');
      await loadGroups();
      await loadActiveRoom(groupId);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update server membership.');
    }
  }

  async function handleSendRoomMessage(e: React.FormEvent) {
    e.preventDefault();
    if (!activeGroup || !activeChannel) return;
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
          body: JSON.stringify({
            body,
            channelId: activeChannel.id,
            replyToId: replyingTo?.id || null,
          }),
        },
      );
      setRoomMessages((prev) => (prev.some((m) => m.id === res.message.id) ? prev : [...prev, res.message]));
      setRoomMessageInput('');
      setReplyingTo(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to send message.');
    } finally {
      setSendingRoomMsg(false);
    }
  }

  async function handleToggleReaction(msgId: string, emoji: string) {
    if (!activeGroup || !currentUser) return;
    setReactPickerMsgId(null);
    try {
      const res = await apiRequest<{ message: CommunityRoomMessageRecord }>(
        `/api/groups/${encodeURIComponent(activeGroup.id)}/messages/${encodeURIComponent(msgId)}/react`,
        {
          method: 'POST',
          body: JSON.stringify({ emoji }),
        },
      );
      setRoomMessages((prev) => prev.map((m) => (m.id === msgId ? { ...m, reactions: res.message.reactions } : m)));
    } catch {
      // ignore reaction error
    }
  }

  async function handleTogglePin(msgId: string) {
    if (!activeGroup || !canManageServer) return;
    try {
      const res = await apiRequest<{ message: CommunityRoomMessageRecord }>(
        `/api/groups/${encodeURIComponent(activeGroup.id)}/messages/${encodeURIComponent(msgId)}/pin`,
        { method: 'PATCH' },
      );
      setRoomMessages((prev) => prev.map((m) => (m.id === msgId ? { ...m, pinned: res.message.pinned } : m)));
    } catch {
      // ignore
    }
  }

  async function handleInviteToRoom(e: React.FormEvent) {
    e.preventDefault();
    if (!activeGroup || !inviteUsername.trim()) return;
    setError(null);
    try {
      const res = await apiRequest<{ invitedUsername: string }>(
        `/api/groups/${encodeURIComponent(activeGroup.id)}/invite`,
        {
          method: 'POST',
          body: JSON.stringify({ username: inviteUsername.trim() }),
        },
      );
      setInviteUsername('');
      setInviteOpen(false);
      setFeedback(`Invited @${res.invitedUsername} to ${activeGroup.name}.`);
      await loadActiveRoom(activeGroup.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not invite member.');
    }
  }

  async function handleRoleChange(userId: string, role: GroupRole) {
    if (!activeGroup) return;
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

  async function handleCreateEvent(e: React.FormEvent) {
    e.preventDefault();
    if (!activeGroup || !currentUser) return;
    try {
      await apiRequest(`/api/groups/${activeGroup.id}/events`, {
        method: 'POST',
        body: JSON.stringify({ title: newEventTitle, description: newEventDesc }),
      });
      setNewEventTitle('');
      setNewEventDesc('');
      setEventOpen(false);
      await loadActiveRoom(activeGroup.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create event.');
    }
  }

  async function handleRedeemPromo() {
    if (!activeGroup || !currentUser || !promoInput.trim()) return;
    try {
      await apiRequest(`/api/groups/${activeGroup.id}/hype-redeem`, {
        method: 'POST',
        body: JSON.stringify({ code: promoInput }),
      });
      setPromoInput('');
      setFeedback('Hype promo redeemed! Server level boosted.');
      await loadGroups();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Invalid promo code.');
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
      if (q) return `${g.name} ${g.category} ${g.description}`.toLowerCase().includes(q);
      return true;
    })
    .sort((a, b) => {
      if (filter === 'popular') return b.memberCount - a.memberCount;
      if (filter === 'new') return String(b.id || '').localeCompare(String(a.id || ''));
      return b.hypePoints - a.hypePoints;
    });

  return (
    <div className="hp-below-nav flex flex-col bg-[var(--hp-bg)] text-[var(--hp-text)] overflow-hidden">
      {/* Compact Top Switcher Bar (hidden in dedicated Communities mode unless feedback/error shows) */}
      {(mode !== 'communities' || feedback || error) && (
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-[var(--hp-border)] bg-[var(--hp-surface)] px-3 py-2 sm:px-4">
        <div className="flex items-center gap-2">
          {mode !== 'friends' && (
            <button
              type="button"
              onClick={() => setSectionTab('communities')}
              className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-lg px-3 text-xs font-bold transition-colors ${
                sectionTab === 'communities'
                  ? 'bg-[#1677FF] text-white'
                  : 'text-[var(--hp-muted)] hover:bg-[var(--hp-surface-2)] hover:text-white'
              }`}
            >
              <Hash className="h-3.5 w-3.5" />
              <span>Communities ({groups.length})</span>
            </button>
          )}
          {mode !== 'communities' && (
            <button
              type="button"
              onClick={() => setSectionTab('mutual')}
              className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-lg px-3 text-xs font-bold transition-colors ${
                sectionTab === 'mutual'
                  ? 'bg-[#1677FF] text-white'
                  : 'text-[var(--hp-muted)] hover:bg-[var(--hp-surface-2)] hover:text-white'
              }`}
            >
              <Users className="h-3.5 w-3.5" />
              <span>Mutual Friends{currentUser ? ` (${mutualTotalCount})` : ''}</span>
            </button>
          )}
        </div>

        {feedback && (
          <div className="rounded-md bg-emerald-500/20 px-2.5 py-1 text-[11px] font-semibold text-emerald-200">
            {feedback}
          </div>
        )}
        {error && (
          <div className="flex items-center gap-1 rounded-md bg-red-500/20 px-2.5 py-1 text-[11px] font-semibold text-red-200">
            <ShieldAlert className="h-3 w-3" />
            <span className="truncate max-w-[260px]">{error}</span>
          </div>
        )}
      </div>
      )}

      {/* === MUTUAL FRIENDS TAB === */}
      {sectionTab === 'mutual' ? (
        <div className="flex-1 overflow-y-auto px-4 py-6 pb-24 lg:px-8">
          <div className="mx-auto max-w-5xl space-y-5">
            {!currentUser ? (
              <div className="rounded-2xl border border-[var(--hp-border)] bg-[var(--hp-surface)] p-10 text-center">
                <UserCheck className="mx-auto h-10 w-10 text-[var(--hp-cyan)]" />
                <h2 className="mt-3 text-lg font-bold">See Your Mutual Friends</h2>
                <p className="mt-1 text-sm text-[var(--hp-muted)]">
                  Sign in to see creators you mutually follow and jump straight into DMs.
                </p>
                <button
                  type="button"
                  onClick={onRequireAuth}
                  className="mt-5 min-h-[42px] rounded-xl bg-[#1677FF] px-6 text-sm font-semibold text-white"
                >
                  Sign In
                </button>
              </div>
            ) : (
              <>
                <div className="flex flex-col gap-3 sm:flex-row">
                  <div className="relative flex-1">
                    <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--hp-muted)]" />
                    <input
                      type="search"
                      value={mutualSearch}
                      onChange={(e) => setMutualSearch(e.target.value)}
                      placeholder="Search mutual friends..."
                      className="min-h-[42px] w-full rounded-xl border border-[var(--hp-border)] bg-[var(--hp-surface)] pl-10 pr-4 text-sm"
                    />
                  </div>
                </div>
                {mutualError && (
                  <p className="rounded-xl border border-red-500/40 bg-red-950/30 p-3 text-xs text-red-200">{mutualError}</p>
                )}
                {loadingMutual ? (
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                    {[1, 2, 3].map((k) => (
                      <div key={k} className="h-28 animate-pulse rounded-2xl border border-[var(--hp-border)] bg-[var(--hp-surface)]" />
                    ))}
                  </div>
                ) : mutualFriends.length === 0 ? (
                  <div className="rounded-2xl border border-[var(--hp-border)] bg-[var(--hp-surface)] p-10 text-center">
                    <Users className="mx-auto h-9 w-9 text-[var(--hp-muted)]" />
                    <p className="mt-2 text-sm text-[var(--hp-muted)]">No mutual friends yet.</p>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                    {mutualFriends.map((friend) => (
                      <div
                        key={friend.id}
                        className="flex flex-col justify-between gap-3 rounded-2xl border border-[var(--hp-border)] bg-[var(--hp-surface)] p-4 hover:border-[#1677FF]/60"
                      >
                        <div className="flex items-center gap-3">
                          <div className="relative">
                            <AvatarWithDecor
                              avatarUrl={friend.avatarUrl}
                              displayName={friend.displayName}
                              username={friend.username}
                              size="sm"
                            />
                            {friend.isOnline && (
                              <span className="absolute right-0 bottom-0 h-3 w-3 rounded-full border-2 border-[var(--hp-surface)] bg-emerald-500" />
                            )}
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-1.5">
                              <span className="truncate text-sm font-bold">{friend.displayName}</span>
                              <span className="font-mono-nums text-[10px] font-bold text-[var(--hp-cyan)]">
                                Lv.{friend.level || 1}
                              </span>
                            </div>
                            <div className="truncate text-xs text-[var(--hp-muted)]">@{friend.username}</div>
                          </div>
                        </div>
                        <div className="flex gap-2 border-t border-[var(--hp-border)] pt-2.5">
                          <button
                            type="button"
                            onClick={() => onOpenCreatorProfile?.(friend.id)}
                            className="flex-1 min-h-[34px] rounded-lg border border-[var(--hp-border)] bg-[var(--hp-bg)] text-xs font-semibold"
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
                            className="flex-1 min-h-[34px] rounded-lg bg-[#1677FF] text-xs font-semibold text-white"
                          >
                            Message
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
                {mutualHasMore && (
                  <div className="flex justify-center">
                    <button
                      type="button"
                      disabled={loadingMoreMutual}
                      onClick={() =>
                        void loadMutualFriends({ q: mutualSearch, append: true, offset: mutualFriends.length })
                      }
                      className="min-h-[38px] rounded-xl border border-[var(--hp-border)] bg-[var(--hp-surface)] px-5 text-xs font-semibold"
                    >
                      {loadingMoreMutual ? 'Loading...' : 'Load more'}
                    </button>
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      ) : (
        /* === DISCORD-STYLE WORKSPACE === */
        <div className="relative flex min-h-0 flex-1 overflow-hidden">
          {/* 1. Far-Left Vertical Server Rail */}
          <aside
            aria-label="Community servers rail"
            className="flex w-[64px] shrink-0 flex-col items-center gap-2.5 overflow-y-auto no-scrollbar border-r border-[var(--hp-border)] bg-[var(--hp-bg-deep)] py-3"
          >
            {/* Discover Servers Button */}
            <button
              type="button"
              title="Discover Servers"
              onClick={() => setServerView('discover')}
              className={`group relative flex h-11 w-11 items-center justify-center transition-all ${
                serverView === 'discover'
                  ? 'rounded-2xl bg-[#10b981] text-white'
                  : 'rounded-[22px] bg-[var(--hp-bg)] text-[#10b981] hover:rounded-2xl hover:bg-[#10b981] hover:text-white'
              }`}
            >
              {serverView === 'discover' && (
                <span className="absolute -left-2.5 h-8 w-1 rounded-r-full bg-white" />
              )}
              <Compass className="h-5 w-5" />
            </button>

            <div className="h-px w-8 bg-white/10" />

            {/* Server Icons */}
            {groups.map((g) => {
              const isSelected = serverView === 'server' && activeGroup?.id === g.id;
              const abbr = g.name
                .split(/\s+/)
                .map((w) => w[0])
                .join('')
                .slice(0, 2)
                .toUpperCase();
              return (
                <button
                  key={g.id}
                  type="button"
                  title={`${g.name} (${g.memberCount} members)`}
                  onClick={() => {
                    setSelectedGroupId(g.id);
                    setServerView('server');
                    setActiveChannelId('general');
                    setMobileChannelsOpen(false);
                  }}
                  className={`group relative flex h-11 w-11 shrink-0 items-center justify-center overflow-visible font-bold text-xs text-white transition-all ${
                    isSelected
                      ? 'rounded-2xl'
                      : 'rounded-[22px] hover:rounded-2xl'
                  }`}
                >
                  {isSelected && (
                    <span className="absolute -left-2.5 h-8 w-1 rounded-r-full bg-white" />
                  )}
                  <div
                    className={`flex h-full w-full items-center justify-center overflow-hidden transition-all ${
                      isSelected ? 'rounded-2xl ring-2 ring-[#1677FF]' : 'rounded-[22px] group-hover:rounded-2xl'
                    } bg-gradient-to-br ${serverGradient(g.id)}`}
                  >
                    {g.coverUrl || g.bannerUrl ? (
                      <img src={g.coverUrl || g.bannerUrl} alt={g.name} className="h-full w-full object-cover" />
                    ) : (
                      <span>{abbr || 'HP'}</span>
                    )}
                  </div>
                  {g.viewerJoined && (
                    <span className="absolute -right-0.5 -bottom-0.5 h-3 w-3 rounded-full border-2 border-[var(--hp-bg-deep)] bg-[#10b981]" />
                  )}
                </button>
              );
            })}

            {/* Add Server Button */}
            <button
              type="button"
              title="Create a Server"
              onClick={() => {
                if (!currentUser) {
                  onRequireAuth();
                  return;
                }
                setCreateOpen(true);
              }}
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[22px] bg-[var(--hp-bg)] text-[#10b981] transition-all hover:rounded-2xl hover:bg-[#10b981] hover:text-white"
            >
              <Plus className="h-5 w-5" />
            </button>
          </aside>

          {/* 2. Server Discovery View OR Active Discord Server Workspace */}
          {serverView === 'discover' || (!loading && !activeGroup) ? (
            <div className="flex-1 overflow-y-auto bg-[var(--hp-bg)] p-4 sm:p-6 pb-8">
              <div className="mx-auto max-w-5xl space-y-5">
                <div
                  className="rounded-2xl p-6 text-white shadow-xl"
                  style={{
                    background: 'linear-gradient(135deg, var(--hp-accent) 0%, var(--hp-surface-2) 100%)',
                  }}
                >
                  <h1 className="text-2xl font-black tracking-tight">Find Your Community on HopPic</h1>
                  <p className="mt-1 text-sm text-white/85">
                    Join Discord-style creator servers with categorized channels, pinned clips, emoji reactions &amp; voice hangouts.
                  </p>
                  <div className="mt-4 flex flex-wrap gap-2">
                    <div className="relative flex-1 min-w-[220px] max-w-md">
                      <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-white/70" />
                      <input
                        type="search"
                        value={communitySearch}
                        onChange={(e) => setCommunitySearch(e.target.value)}
                        placeholder="Explore servers..."
                        className="min-h-[40px] w-full rounded-xl bg-black/30 pl-9 pr-3 text-sm text-white placeholder:text-white/60 focus:outline-none focus:ring-2 focus:ring-white/40"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        if (!currentUser) {
                          onRequireAuth();
                          return;
                        }
                        setCreateOpen(true);
                      }}
                      className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-white px-4 text-xs font-bold text-[var(--hp-bg)] hover:bg-white/90"
                    >
                      <Plus className="h-4 w-4" />
                      <span>Create Server</span>
                    </button>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap gap-1.5">
                    {communityCategories.map((cat) => (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => setCommunityCategory(cat)}
                        className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${
                          communityCategory === cat
                            ? 'bg-[var(--hp-accent)] text-[var(--hp-accent-text)]'
                            : 'bg-[var(--hp-surface)] text-[var(--hp-ice)] hover:bg-[var(--hp-surface-2)] hover:text-white'
                        }`}
                      >
                        {cat}
                      </button>
                    ))}
                  </div>
                  <div className="flex gap-1 rounded-lg bg-[var(--hp-surface)] p-1">
                    {(['recommended', 'popular', 'new'] as const).map((t) => (
                      <button
                        key={t}
                        type="button"
                        onClick={() => setFilter(t)}
                        className={`rounded px-2.5 py-1 text-[11px] font-semibold capitalize ${
                          filter === t ? 'bg-[var(--hp-surface-2)] text-white' : 'text-[var(--hp-muted)]'
                        }`}
                      >
                        {t}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  {filteredGroups.map((g) => (
                    <div
                      key={g.id}
                      onClick={() => {
                        setSelectedGroupId(g.id);
                        setServerView('server');
                      }}
                      className="group cursor-pointer overflow-hidden rounded-2xl border border-white/10 bg-[var(--hp-surface)] transition-all hover:-translate-y-0.5 hover:border-[#1677FF]/70 hover:shadow-xl"
                    >
                      <div className={`relative h-24 bg-gradient-to-br ${serverGradient(g.id)}`}>
                        {(g.coverUrl || g.bannerUrl) && (
                          <img src={g.coverUrl || g.bannerUrl} alt={g.name} className="h-full w-full object-cover" />
                        )}
                        <div className="absolute inset-0 bg-gradient-to-t from-[var(--hp-surface)] via-transparent to-transparent" />
                        <span className="absolute left-3 top-2.5 rounded-md bg-black/55 px-2 py-0.5 text-[10px] font-bold uppercase text-white backdrop-blur-sm">
                          {g.category}
                        </span>
                        {g.ageCategory === 'adult' && (
                          <span className="absolute right-3 top-2.5 inline-flex items-center gap-1 rounded-md bg-amber-500/90 px-1.5 py-0.5 text-[10px] font-bold text-black">
                            <Lock className="h-2.5 w-2.5" /> 18+
                          </span>
                        )}
                      </div>
                      <div className="space-y-2 p-4">
                        <div className="flex items-center justify-between gap-2">
                          <h2 className="truncate text-base font-bold text-white">{g.name}</h2>
                          <span className="rounded bg-[#1677FF]/20 px-1.5 py-0.5 font-mono-nums text-[10px] font-bold text-[#a5b4fc]">
                            Lv.{g.level}
                          </span>
                        </div>
                        <p className="line-clamp-2 text-xs text-[var(--hp-ice)]">{g.description || 'Active creator community server.'}</p>
                        <div className="flex items-center justify-between pt-1 text-[11px] text-[var(--hp-muted)]">
                          <span className="inline-flex items-center gap-1">
                            <span className="h-2 w-2 rounded-full bg-[#10b981]" />
                            {g.memberCount} Members
                          </span>
                          <span className="inline-flex items-center gap-1 text-amber-300">
                            <Flame className="h-3 w-3" />
                            {g.hypePoints} Hype
                          </span>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          ) : activeGroup && (
            <>
              {/* 2. Channel Sidebar (Discord-style layered midnight slate) */}
              {mobileChannelsOpen && (
                <div
                  aria-hidden="true"
                  onClick={() => setMobileChannelsOpen(false)}
                  className="absolute inset-0 z-20 bg-black/55 md:hidden"
                />
              )}
              <aside
                className={`${
                  mobileChannelsOpen ? 'absolute inset-y-0 left-[64px] z-30 flex shadow-2xl' : 'hidden md:flex'
                } w-60 max-w-[calc(100%-64px)] shrink-0 flex-col border-r border-[var(--hp-border)] bg-[var(--hp-surface)]`}
              >
                {/* Clean Discord-style Server Header with Dropdown Menu */}
                <div className="relative border-b border-[var(--hp-border)] bg-[var(--hp-surface)]">
                  <button
                    type="button"
                    onClick={() => setServerMenuOpen((v) => !v)}
                    className="flex h-12 w-full items-center justify-between gap-2 px-3.5 text-left transition-colors hover:bg-white/[0.05]"
                  >
                    <div className="flex min-w-0 items-center gap-1.5">
                      <h2 className="truncate text-[14px] font-bold tracking-tight text-white">
                        {activeGroup.name}
                      </h2>
                      {activeGroup.ageCategory === 'adult' && (
                        <Lock className="h-3 w-3 shrink-0 text-amber-300" />
                      )}
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <ChevronDown
                        className={`h-4 w-4 text-[var(--hp-muted)] transition-transform ${
                          serverMenuOpen ? 'rotate-180 text-white' : ''
                        }`}
                      />
                      {mobileChannelsOpen && (
                        <span
                          role="button"
                          tabIndex={0}
                          onClick={(e) => {
                            e.stopPropagation();
                            setMobileChannelsOpen(false);
                          }}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.stopPropagation();
                              setMobileChannelsOpen(false);
                            }
                          }}
                          className="ml-1 rounded p-0.5 text-[var(--hp-muted)] hover:text-white md:hidden"
                        >
                          <X className="h-4 w-4" />
                        </span>
                      )}
                    </div>
                  </button>

                  {/* Server Dropdown Menu (all actions live cleanly here instead of cluttering headers) */}
                  {serverMenuOpen && (
                    <div className="absolute inset-x-2 top-[52px] z-50 rounded-xl border border-white/10 bg-[var(--hp-surface-elevated)] p-1.5 text-xs shadow-[0_18px_42px_rgba(0,0,0,0.65)] backdrop-blur-xl">
                      <div className="px-2.5 py-1.5 text-[10px] font-medium text-[var(--hp-muted)] border-b border-[var(--hp-border)] mb-1 flex items-center justify-between">
                        <span>{activeGroup.memberCount} members</span>
                        <span className="font-mono-nums text-[#00CFFF]">Lv.{activeGroup.level} · {activeGroup.hypePoints} Hype</span>
                      </div>

                      {activeGroup.viewerJoined && (
                        <button
                          type="button"
                          onClick={() => setServerBoostExpanded((v) => !v)}
                          className="flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-left font-semibold text-amber-300 hover:bg-amber-500/15"
                        >
                          <span className="inline-flex items-center gap-2">
                            <Flame className="h-3.5 w-3.5" />
                            Boost Server
                          </span>
                          <span className="text-[10px] opacity-80">Code</span>
                        </button>
                      )}
                      {serverBoostExpanded && activeGroup.viewerJoined && (
                        <div className="mx-1 mb-1 flex gap-1 rounded-lg bg-[var(--hp-bg-deep)] p-1.5">
                          <input
                            type="text"
                            value={promoInput}
                            onChange={(e) => setPromoInput(e.target.value)}
                            placeholder="Hype code..."
                            className="min-w-0 flex-1 rounded bg-transparent px-1.5 text-[11px] text-white placeholder:text-[var(--hp-muted)] focus:outline-none"
                          />
                          <button
                            type="button"
                            onClick={() => {
                              void handleRedeemPromo();
                              setServerBoostExpanded(false);
                              setServerMenuOpen(false);
                            }}
                            className="rounded bg-amber-500 px-2 py-1 text-[10px] font-bold text-black"
                          >
                            Apply
                          </button>
                        </div>
                      )}

                      <button
                        type="button"
                        onClick={() => {
                          setInviteOpen(true);
                          setServerMenuOpen(false);
                        }}
                        className="flex w-full items-center justify-between rounded-lg px-2.5 py-2 font-medium text-[var(--hp-muted)] hover:bg-[#1677FF] hover:text-white"
                      >
                        <span className="inline-flex items-center gap-2">
                          <UserPlus className="h-3.5 w-3.5" />
                          Invite People
                        </span>
                      </button>

                      {canManageServer && (
                        <button
                          type="button"
                          onClick={() => {
                            setCreateChannelOpen(true);
                            setServerMenuOpen(false);
                          }}
                          className="flex w-full items-center justify-between rounded-lg px-2.5 py-2 font-medium text-[#EEF6FF] hover:bg-white/[0.08]"
                        >
                          <span className="inline-flex items-center gap-2">
                            <Plus className="h-3.5 w-3.5 text-[var(--hp-muted)]" />
                            Create Channel
                          </span>
                        </button>
                      )}

                      <div className="my-1 border-t border-[var(--hp-border)]" />

                      <button
                        type="button"
                        onClick={() => {
                          setShowEventsDrawer(true);
                          setServerMenuOpen(false);
                        }}
                        className="flex w-full items-center justify-between rounded-lg px-2.5 py-2 font-medium text-[#EEF6FF] hover:bg-white/[0.08]"
                      >
                        <span className="inline-flex items-center gap-2">
                          <Calendar className="h-3.5 w-3.5 text-emerald-400" />
                          Server Events
                        </span>
                        {activeEvents.length > 0 && (
                          <span className="rounded bg-[#1677FF]/30 px-1.5 text-[10px] font-bold text-[#C8EBFF]">
                            {activeEvents.length}
                          </span>
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setHubDrawerTab('giveaways');
                          setServerMenuOpen(false);
                        }}
                        className="flex w-full items-center justify-between rounded-lg px-2.5 py-2 font-medium text-[#EEF6FF] hover:bg-white/[0.08]"
                      >
                        <span className="inline-flex items-center gap-2">
                          <Gift className="h-3.5 w-3.5 text-pink-400" />
                          Giveaways
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setHubDrawerTab('perks');
                          setServerMenuOpen(false);
                        }}
                        className="flex w-full items-center justify-between rounded-lg px-2.5 py-2 font-medium text-[#EEF6FF] hover:bg-white/[0.08]"
                      >
                        <span className="inline-flex items-center gap-2">
                          <Sparkles className="h-3.5 w-3.5 text-[#00CFFF]" />
                          Server Perks
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setRolesModalOpen(true);
                          setServerMenuOpen(false);
                        }}
                        className="flex w-full items-center justify-between rounded-lg px-2.5 py-2 font-medium text-[#EEF6FF] hover:bg-white/[0.08]"
                      >
                        <span className="inline-flex items-center gap-2">
                          <Settings className="h-3.5 w-3.5 text-[var(--hp-muted)]" />
                          Server Settings & Roles
                        </span>
                      </button>

                      <div className="my-1 border-t border-[var(--hp-border)]" />

                      <button
                        type="button"
                        onClick={() => {
                          void handleJoinToggle(activeGroup.id);
                          setServerMenuOpen(false);
                        }}
                        className={`flex w-full items-center justify-between rounded-lg px-2.5 py-2 font-semibold ${
                          activeGroup.viewerJoined
                            ? 'text-rose-300 hover:bg-rose-500/15'
                            : 'text-emerald-300 hover:bg-emerald-500/15'
                        }`}
                      >
                        <span>
                          {activeGroup.viewerJoined
                            ? `Leave Server (${activeGroup.viewerRole || 'Member'})`
                            : 'Join Server'}
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setServerMenuOpen(false);
                          onOpenReportModal({
                            targetType: 'group',
                            targetId: activeGroup.id,
                            targetLabel: activeGroup.name,
                          });
                        }}
                        className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 font-medium text-rose-300/90 hover:bg-rose-500/15"
                      >
                        <ShieldAlert className="h-3.5 w-3.5" />
                        <span>Report Server</span>
                      </button>
                    </div>
                  )}
                </div>

                {/* Categorized Channels */}
                <div className="flex-1 overflow-y-auto px-2 py-3 space-y-4">
                  {!activeGroup.viewerJoined && (
                    <button
                      type="button"
                      onClick={() => void handleJoinToggle(activeGroup.id)}
                      className="w-full rounded-lg bg-[#1677FF] py-2 text-xs font-bold text-white shadow-sm transition hover:bg-[#1e80ff]"
                    >
                      Join Server
                    </button>
                  )}

                  {groupedChannels.map(([categoryName, chans]) => (
                    <div key={categoryName} className="space-y-0.5">
                      <div className="flex items-center justify-between px-2 pb-1 text-[10px] font-bold uppercase tracking-wider text-[var(--hp-muted)]">
                        <span>{categoryName}</span>
                        {canManageServer && (
                          <button
                            type="button"
                            onClick={() => {
                              setNewChannelCategory(categoryName);
                              setCreateChannelOpen(true);
                            }}
                            title={`Create channel in ${categoryName}`}
                            className="hover:text-white"
                          >
                            <Plus className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                      {chans.map((ch) => {
                        const active = activeChannel?.id === ch.id;
                        const Icon =
                          ch.kind === 'announcement'
                            ? Megaphone
                            : ch.kind === 'voice'
                            ? Volume2
                            : ch.kind === 'showcase'
                            ? Sparkles
                            : Hash;
                        return (
                          <button
                            key={ch.id}
                            type="button"
                            onClick={() => {
                              setActiveChannelId(ch.id);
                              setMobileChannelsOpen(false);
                              setReplyingTo(null);
                              setServerMenuOpen(false);
                            }}
                            className={`group flex w-full items-center justify-between rounded-md px-2 py-1.5 text-left text-[13px] font-medium transition-colors ${
                              active
                                ? 'bg-[var(--hp-surface-2)] text-white'
                                : 'text-[var(--hp-muted)] hover:bg-white/[0.05] hover:text-[#EEF6FF]'
                            }`}
                          >
                            <span className="flex min-w-0 items-center gap-2">
                              <Icon
                                className={`h-4 w-4 shrink-0 ${
                                  active
                                    ? ch.kind === 'voice'
                                      ? 'text-emerald-400'
                                      : 'text-[#00CFFF]'
                                    : 'opacity-70 group-hover:opacity-100'
                                }`}
                              />
                              <span className="truncate">{ch.name}</span>
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  ))}
                </div>

                {/* Bottom User Panel (authentic Discord voice/settings dock) */}
                <div className="flex h-[54px] shrink-0 items-center gap-2 border-t border-[var(--hp-border)] bg-[var(--hp-bg-deep)] px-2.5">
                  <div className="relative shrink-0">
                    <AvatarWithDecor
                      avatarUrl={currentUser?.avatarUrl}
                      displayName={currentUser?.displayName || 'Guest'}
                      username={currentUser?.username || 'guest'}
                      decorId={currentUser?.equippedAvatarDecorId}
                      size="xs"
                    />
                    <span
                      className={`absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full border-2 border-[#040a14] ${
                        currentUser ? 'bg-emerald-400' : 'bg-slate-500'
                      }`}
                    />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-xs font-bold text-white leading-tight">
                      {currentUser?.displayName || 'Guest'}
                    </div>
                    <div className="truncate text-[10px] text-[var(--hp-muted)] leading-tight">
                      {currentUser ? (vcDeafened ? 'Deafened' : vcMuted ? 'Muted' : 'Online') : 'Viewing'}
                    </div>
                  </div>
                  <div className="flex items-center gap-0.5 shrink-0">
                    <button
                      type="button"
                      title={vcMuted ? 'Unmute Mic' : 'Mute Mic'}
                      onClick={() => setVcMuted((v) => !v)}
                      className={`flex h-7 w-7 items-center justify-center rounded-md transition-colors ${
                        vcMuted || vcDeafened
                          ? 'bg-rose-500/20 text-rose-400'
                          : 'text-[var(--hp-muted)] hover:bg-white/[0.08] hover:text-white'
                      }`}
                    >
                      {vcMuted || vcDeafened ? <MicOff className="h-3.5 w-3.5" /> : <Mic className="h-3.5 w-3.5" />}
                    </button>
                    <button
                      type="button"
                      title={vcDeafened ? 'Undeafen' : 'Deafen'}
                      onClick={() => setVcDeafened((v) => !v)}
                      className={`flex h-7 w-7 items-center justify-center rounded-md transition-colors ${
                        vcDeafened
                          ? 'bg-rose-500/20 text-rose-400'
                          : 'text-[var(--hp-muted)] hover:bg-white/[0.08] hover:text-white'
                      }`}
                    >
                      <Headphones className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      title="Server Settings & Roles"
                      onClick={() => setRolesModalOpen(true)}
                      className="flex h-7 w-7 items-center justify-center rounded-md text-[var(--hp-muted)] transition-colors hover:bg-white/[0.08] hover:text-white"
                    >
                      <Settings className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              </aside>

              {/* 3. Main Message Stage (authentic Discord calm slate-sapphire surface) */}
              <section className="flex min-w-0 flex-1 flex-col bg-[var(--hp-bg)]">
                {/* Minimal Discord Channel Top Bar */}
                <header className="flex h-12 shrink-0 items-center justify-between gap-2 border-b border-[var(--hp-border)] bg-[var(--hp-bg)] px-2.5 sm:px-4">
                  <div className="flex min-w-0 flex-1 items-center gap-1.5 sm:gap-2">
                    <button
                      type="button"
                      onClick={() => setMobileChannelsOpen(true)}
                      className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-white/[0.08] text-[#EEF6FF] md:hidden"
                      aria-label="Open channels"
                    >
                      <Hash className="h-4 w-4" />
                    </button>
                    {activeChannel?.kind === 'announcement' ? (
                      <Megaphone className="hidden h-4 w-4 shrink-0 text-[var(--hp-muted)] md:block" />
                    ) : activeChannel?.kind === 'voice' ? (
                      <Volume2 className="hidden h-4 w-4 shrink-0 text-emerald-400 md:block" />
                    ) : (
                      <Hash className="hidden h-4 w-4 shrink-0 text-[var(--hp-muted)] md:block" />
                    )}
                    <h3 className="min-w-0 truncate text-[14px] font-bold text-white">{activeChannel?.name || 'general'}</h3>
                    {activeChannel?.description && (
                      <>
                        <span className="hidden h-4 w-px bg-white/10 sm:block" />
                        <p className="hidden truncate text-xs text-[var(--hp-muted)] sm:block">{activeChannel.description}</p>
                      </>
                    )}
                  </div>

                  <div className="flex shrink-0 items-center gap-0.5 sm:gap-1">
                    <button
                      type="button"
                      title="Pinned Messages"
                      onClick={() => setShowPinnedDrawer((v) => !v)}
                      className={`inline-flex h-8 items-center gap-1 rounded-md px-1.5 sm:px-2 text-xs font-semibold transition-colors ${
                        showPinnedDrawer ? 'bg-[var(--hp-surface-2)] text-white' : 'text-[var(--hp-muted)] hover:bg-white/[0.06] hover:text-white'
                      }`}
                    >
                      <Pin className="h-4 w-4" />
                      {pinnedMessages.length > 0 && <span className="text-[10px]">{pinnedMessages.length}</span>}
                    </button>
                    <button
                      type="button"
                      title="Search Messages"
                      onClick={() => setMsgSearchOpen((v) => !v)}
                      className={`flex h-8 w-8 items-center justify-center rounded-md transition-colors ${
                        msgSearchOpen ? 'bg-[var(--hp-surface-2)] text-white' : 'text-[var(--hp-muted)] hover:bg-white/[0.06] hover:text-white'
                      }`}
                    >
                      <Search className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      title="Member List"
                      onClick={() => setShowMembersRail((v) => !v)}
                      className={`hidden h-8 w-8 items-center justify-center rounded-md transition-colors lg:flex ${
                        showMembersRail ? 'bg-[var(--hp-surface-2)] text-white' : 'text-[var(--hp-muted)] hover:bg-white/[0.06] hover:text-white'
                      }`}
                    >
                      <Users className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      title="Server Settings & Roles"
                      onClick={() => setRolesModalOpen(true)}
                      className="flex h-8 w-8 items-center justify-center rounded-md text-[var(--hp-muted)] transition-colors hover:bg-white/[0.06] hover:text-white"
                    >
                      <Settings className="h-4 w-4" />
                    </button>
                  </div>
                </header>

                {/* Inline Invite Bar */}
                {inviteOpen && (
                  <form
                    onSubmit={(e) => void handleInviteToRoom(e)}
                    className="flex items-center gap-2 border-b border-white/10 bg-[var(--hp-surface)] px-4 py-2"
                  >
                    <input
                      type="text"
                      value={inviteUsername}
                      onChange={(e) => setInviteUsername(e.target.value)}
                      placeholder="Invite creator by @username..."
                      className="min-h-[34px] flex-1 rounded-md bg-[var(--hp-bg-deep)] px-3 text-xs text-white"
                    />
                    <button type="submit" className="min-h-[34px] rounded-md bg-[#1677FF] px-3 text-xs font-bold text-white">
                      Send Invite
                    </button>
                    <button type="button" onClick={() => setInviteOpen(false)} className="text-[var(--hp-muted)]">
                      <X className="h-4 w-4" />
                    </button>
                  </form>
                )}

                {/* Pinned Messages Panel */}
                {showPinnedDrawer && (
                  <div className="border-b border-white/10 bg-[var(--hp-surface)] px-4 py-3 space-y-2 max-h-44 overflow-y-auto">
                    <div className="flex items-center justify-between text-xs font-bold text-white">
                      <span className="inline-flex items-center gap-1.5">
                        <Pin className="h-3.5 w-3.5 text-amber-300" />
                        Pinned in #{activeChannel?.name}
                      </span>
                      <button type="button" onClick={() => setShowPinnedDrawer(false)} className="text-[var(--hp-muted)]">
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    {pinnedMessages.length === 0 ? (
                      <p className="text-xs text-[var(--hp-muted)]">No pinned messages yet. Mods can pin important messages.</p>
                    ) : (
                      pinnedMessages.map((pm) => (
                        <div key={`pin-${pm.id}`} className="rounded-lg bg-[var(--hp-bg-deep)] px-3 py-2 text-xs">
                          <span className={`font-bold ${ROLE_COLOR[pm.senderRole]}`}>@{pm.senderUsername}</span>
                          <p className="mt-0.5 text-[#ECF6FF]">{pm.body}</p>
                        </div>
                      ))
                    )}
                  </div>
                )}

                {/* Events Drawer */}
                {showEventsDrawer && (
                  <div className="border-b border-white/10 bg-[var(--hp-surface)] px-4 py-3 space-y-2 max-h-56 overflow-y-auto">
                    <div className="flex items-center justify-between text-xs font-bold text-white">
                      <span className="inline-flex items-center gap-1.5">
                        <Calendar className="h-3.5 w-3.5 text-emerald-400" />
                        Server Events ({activeEvents.length})
                      </span>
                      <div className="flex items-center gap-2">
                        {canManageServer && (
                          <button
                            type="button"
                            onClick={() => setEventOpen((v) => !v)}
                            className="rounded bg-[#1677FF] px-2 py-0.5 text-[10px] font-bold text-white"
                          >
                            + Event
                          </button>
                        )}
                        <button type="button" onClick={() => setShowEventsDrawer(false)} className="text-[var(--hp-muted)]">
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                    {eventOpen && (
                      <form onSubmit={(e) => void handleCreateEvent(e)} className="flex flex-col gap-1.5 sm:flex-row">
                        <input
                          required
                          value={newEventTitle}
                          onChange={(e) => setNewEventTitle(e.target.value)}
                          placeholder="Event title..."
                          className="min-h-[32px] flex-1 rounded bg-[var(--hp-bg-deep)] px-2.5 text-xs text-white"
                        />
                        <input
                          value={newEventDesc}
                          onChange={(e) => setNewEventDesc(e.target.value)}
                          placeholder="Details..."
                          className="min-h-[32px] flex-1 rounded bg-[var(--hp-bg-deep)] px-2.5 text-xs text-white"
                        />
                        <button type="submit" className="min-h-[32px] rounded bg-emerald-600 px-3 text-xs font-bold text-white">
                          Save
                        </button>
                      </form>
                    )}
                    {activeEvents.map((ev) => (
                      <div key={ev.id} className="flex items-center justify-between gap-2 rounded-lg bg-[var(--hp-bg-deep)] px-3 py-2 text-xs">
                        <div className="min-w-0">
                          <div className="font-bold text-white truncate">{ev.title}</div>
                          <div className="text-[11px] text-[var(--hp-muted)] truncate">{ev.description}</div>
                        </div>
                        <button
                          type="button"
                          onClick={() => onOpenLiveStream?.()}
                          className="shrink-0 inline-flex items-center gap-1 rounded bg-[#1677FF] px-2.5 py-1 text-[10px] font-bold text-white"
                        >
                          <Radio className="h-3 w-3" />
                          Join
                        </button>
                      </div>
                    ))}
                    {activeEvents.length === 0 && (
                      <p className="text-xs text-[var(--hp-muted)]">No scheduled server events yet.</p>
                    )}
                  </div>
                )}

                {/* Voice Channel Banner — Joins In-App WebRTC Group Call (no LIVE redirect!) */}
                {activeChannel?.kind === 'voice' ? (
                  <div className="flex flex-1 flex-col items-center justify-center p-8 text-center">
                    <div className="flex h-20 w-20 items-center justify-center rounded-full bg-[#1677FF]/25 text-[#00CFFF] ring-4 ring-[#00CFFF]/20">
                      <Volume2 className="h-10 w-10" />
                    </div>
                    <h3 className="mt-4 text-xl font-bold text-white">{activeChannel.name}</h3>
                    <p className="mt-1 max-w-sm text-sm text-[#9CC5FF]">
                      Jump directly into the group voice or video call with members of {activeGroup.name} — right here inside HopPic.
                    </p>
                    <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
                      <button
                        type="button"
                        onClick={() => {
                          if (!currentUser) {
                            onRequireAuth();
                            return;
                          }
                          if (onStartGroupCall) {
                            onStartGroupCall({
                              roomId: `grp_${activeGroup.id}_${activeChannel.id}`,
                              title: `${activeGroup.name} · #${activeChannel.name}`,
                              mode: 'audio',
                            });
                          }
                        }}
                        className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#1677FF] px-6 text-sm font-bold text-white shadow-lg transition hover:bg-[#00CFFF] hover:text-[var(--hp-bg)]"
                      >
                        <Volume2 className="h-4 w-4" />
                        <span>Join Voice Call</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          if (!currentUser) {
                            onRequireAuth();
                            return;
                          }
                          if (onStartGroupCall) {
                            onStartGroupCall({
                              roomId: `grp_${activeGroup.id}_${activeChannel.id}`,
                              title: `${activeGroup.name} · #${activeChannel.name}`,
                              mode: 'video',
                            });
                          }
                        }}
                        className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-[#00CFFF]/45 bg-[#0D223E] px-5 text-sm font-bold text-[var(--hp-ice)] transition hover:bg-[var(--hp-surface-2)]"
                      >
                        <Radio className="h-4 w-4 text-[#00CFFF]" />
                        <span>Join with Video</span>
                      </button>
                    </div>
                  </div>
                ) : (
                  <>
                    {/* Optional Channel Message Search Bar */}
                    {msgSearchOpen && (
                      <div className="flex items-center gap-2 border-b border-white/10 bg-[var(--hp-bg-deep)] px-4 py-2">
                        <Search className="h-4 w-4 shrink-0 text-[var(--hp-muted)]" />
                        <input
                          type="text"
                          value={msgSearchQuery}
                          onChange={(e) => setMsgSearchQuery(e.target.value)}
                          placeholder={`Search messages in #${activeChannel?.name || 'general'}...`}
                          className="min-w-0 flex-1 bg-transparent text-xs text-white placeholder:text-[var(--hp-muted)] focus:outline-none"
                        />
                        {msgSearchQuery && (
                          <button
                            type="button"
                            onClick={() => setMsgSearchQuery('')}
                            className="text-[11px] font-semibold text-[var(--hp-muted)] hover:text-white"
                          >
                            Clear
                          </button>
                        )}
                      </div>
                    )}

                    {/* Messages Stream */}
                    <div className="flex-1 overflow-y-auto px-4 py-4 space-y-1">
                      <div className="mb-5 border-b border-white/10 pb-4">
                        <div className="flex h-14 w-14 items-center justify-center rounded-full bg-[var(--hp-surface-2)] text-white">
                          <Hash className="h-7 w-7" />
                        </div>
                        <h3 className="mt-3 text-xl font-black text-white">Welcome to #{activeChannel?.name}!</h3>
                        <p className="mt-1 text-xs text-[var(--hp-muted)]">
                          {activeChannel?.description || `This is the start of #${activeChannel?.name} in ${activeGroup.name}.`}
                        </p>
                      </div>

                      {!activeGroup.viewerJoined ? (
                        <div className="rounded-xl border border-[#1677FF]/40 bg-[#1677FF]/15 p-5 text-center space-y-3">
                          <Bell className="mx-auto h-7 w-7 text-[#a5b4fc]" />
                          <p className="text-sm font-semibold text-white">Join {activeGroup.name} to view &amp; send messages</p>
                          <button
                            type="button"
                            onClick={() => void handleJoinToggle(activeGroup.id)}
                            className="min-h-[40px] rounded-xl bg-[#1677FF] px-6 text-xs font-bold text-white hover:bg-[#125ecc]"
                          >
                            Join Server Now
                          </button>
                        </div>
                      ) : loadingRoom && channelMessages.length === 0 ? (
                        <div className="flex items-center gap-2 text-xs text-[var(--hp-muted)]">
                          <Loader2 className="h-4 w-4 animate-spin" />
                          Loading messages...
                        </div>
                      ) : channelMessages.length === 0 ? (
                        <p className="text-xs text-[var(--hp-muted)]">Quiet in here… send the first message in #{activeChannel?.name}!</p>
                      ) : (
                        channelMessages.map((m, msgIdx) => {
                          const prevMsg = msgIdx > 0 ? channelMessages[msgIdx - 1] : null;
                          const isGrouped =
                            Boolean(prevMsg) &&
                            !m.replyPreview &&
                            prevMsg!.senderId === m.senderId &&
                            Math.abs(Date.parse(m.createdAt) - Date.parse(prevMsg!.createdAt)) < 5 * 60 * 1000;
                          const senderMem = memberById.get(m.senderId);
                          const senderCustomRoles = (senderMem?.customRoleIds || [])
                            .map((rid) => customRolesById.get(rid))
                            .filter((r): r is NonNullable<typeof r> => Boolean(r));
                          const primaryColor = senderCustomRoles[0]?.color;
                          const isOwn = Boolean(currentUser && currentUser.id === m.senderId);
                          const canDeleteMsg =
                            isOwn ||
                            canManageServer ||
                            Boolean(currentUser && ['admin', 'founder', 'super_admin', 'moderator'].includes(currentUser.role));
                          const actionsOpen = activeActionMsgId === m.id;
                          return (
                          <div
                            key={m.id}
                            onClick={() => setActiveActionMsgId((cur) => (cur === m.id ? null : m.id))}
                            className={`group relative flex gap-3 rounded-md px-2 transition-colors hover:bg-white/[0.035] ${
                              isGrouped ? 'py-0.5' : 'mt-2.5 pt-1 pb-0.5'
                            }`}
                          >
                            {isGrouped ? (
                              <span className="w-8 shrink-0 text-right font-mono-nums text-[9px] text-transparent transition-colors group-hover:text-[var(--hp-muted)]/70 pt-0.5 select-none">
                                {new Date(m.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                              </span>
                            ) : (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onOpenCreatorProfile?.(m.senderId);
                                }}
                                className="mt-0.5 shrink-0"
                              >
                                <AvatarWithDecor
                                  avatarUrl={m.senderAvatarUrl}
                                  displayName={m.senderDisplayName}
                                  username={m.senderUsername}
                                  size="xs"
                                />
                              </button>
                            )}

                            <div className="min-w-0 flex-1">
                              {m.replyPreview && (
                                <div className="mb-1 flex items-center gap-1.5 text-[11px] text-[var(--hp-muted)]">
                                  <Reply className="h-3 w-3 rotate-180" />
                                  <span className="font-semibold text-[#EEF6FF]">@{m.replyPreview.senderUsername}</span>
                                  <span className="truncate max-w-xs opacity-80">{m.replyPreview.body}</span>
                                </div>
                              )}
                              {!isGrouped && (
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      onOpenCreatorProfile?.(m.senderId);
                                    }}
                                    className={`text-sm font-bold hover:underline ${!primaryColor ? ROLE_COLOR[m.senderRole] || 'text-white' : ''}`}
                                    style={primaryColor ? { color: primaryColor } : undefined}
                                  >
                                    {m.senderDisplayName || m.senderUsername}
                                  </button>
                                  <span className="rounded bg-white/[0.08] px-1.5 py-0.2 text-[9px] font-bold uppercase text-[#C8EBFF]">
                                    {m.senderRole}
                                  </span>
                                  {senderCustomRoles.slice(0, 2).map((r) => (
                                    <span
                                      key={r.id}
                                      className="rounded-full px-1.5 py-0.5 text-[9px] font-bold"
                                      style={{
                                        backgroundColor: `${r.color}25`,
                                        color: r.color,
                                        border: `1px solid ${r.color}55`,
                                      }}
                                    >
                                      {r.name}
                                    </span>
                                  ))}
                                  {m.pinned && <Pin className="h-3 w-3 text-amber-300" />}
                                  <span className="text-[10px] text-[var(--hp-muted)]/75">
                                    {formatCommentDateTime(m.createdAt)}
                                    {m.editedAt ? ' (edited)' : ''}
                                  </span>
                                </div>
                              )}

                              {editingMsgId === m.id ? (
                                <form
                                  onClick={(e) => e.stopPropagation()}
                                  onSubmit={async (e) => {
                                    e.preventDefault();
                                    if (!activeGroup || !editingMsgBody.trim()) return;
                                    try {
                                      const res = await apiRequest<{ message: CommunityRoomMessageRecord }>(
                                        `/api/groups/${activeGroup.id}/messages/${m.id}`,
                                        {
                                          method: 'PATCH',
                                          body: JSON.stringify({ body: editingMsgBody.trim() }),
                                        },
                                      );
                                      setRoomMessages((prev) =>
                                        prev.map((x) => (x.id === m.id ? { ...x, ...res.message } : x)),
                                      );
                                      setEditingMsgId(null);
                                      setFeedback('Message updated.');
                                    } catch (err2) {
                                      setError(err2 instanceof Error ? err2.message : 'Failed to edit message.');
                                    }
                                  }}
                                  className="mt-1.5 flex items-center gap-2"
                                >
                                  <input
                                    value={editingMsgBody}
                                    onChange={(e) => setEditingMsgBody(e.target.value)}
                                    className="min-w-0 flex-1 rounded-lg border border-[#00CFFF]/50 bg-[var(--hp-bg-deep)] px-2.5 py-1.5 text-xs text-white"
                                    autoFocus
                                  />
                                  <button type="submit" className="rounded-lg bg-[#1677FF] px-3 py-1.5 text-[11px] font-bold text-white">
                                    Save
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setEditingMsgId(null)}
                                    className="rounded-lg px-2 py-1.5 text-[11px] text-[var(--hp-muted)]"
                                  >
                                    Cancel
                                  </button>
                                </form>
                              ) : (
                                <p className="mt-0.5 whitespace-pre-wrap break-words text-sm text-[#ECF6FF]">{m.body}</p>
                              )}

                              {/* Reactions row */}
                              {m.reactions && Object.keys(m.reactions).length > 0 && (
                                <div className="mt-1.5 flex flex-wrap gap-1">
                                  {Object.entries(m.reactions).map(([emoji, userIds]) => {
                                    const reacted = Boolean(currentUser && userIds.includes(currentUser.id));
                                    return (
                                      <button
                                        key={emoji}
                                        type="button"
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          void handleToggleReaction(m.id, emoji);
                                        }}
                                        className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-xs ${
                                          reacted
                                            ? 'border-[#1677FF] bg-[#1677FF]/25 text-white'
                                            : 'border-white/10 bg-[var(--hp-surface)] text-[#ECF6FF] hover:border-white/30'
                                        }`}
                                      >
                                        <span>{emoji}</span>
                                        <span className="font-mono-nums text-[10px] font-bold">{userIds.length}</span>
                                      </button>
                                    );
                                  })}
                                </div>
                              )}
                            </div>

                            {/* Full Message Action Bar (desktop hover + mobile tap) */}
                            <div
                              onClick={(e) => e.stopPropagation()}
                              className={`absolute right-2 -top-3 z-10 items-center gap-0.5 rounded-lg border border-white/15 bg-[var(--hp-surface)] p-0.5 shadow-lg ${
                                actionsOpen ? 'flex' : 'hidden group-hover:flex'
                              }`}
                            >
                              <button
                                type="button"
                                title="React"
                                onClick={() => setReactPickerMsgId(reactPickerMsgId === m.id ? null : m.id)}
                                className="flex h-7 w-7 items-center justify-center rounded text-[var(--hp-ice)] hover:bg-[var(--hp-surface-2)] hover:text-white"
                              >
                                <SmilePlus className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                title="Reply"
                                onClick={() => setReplyingTo(m)}
                                className="flex h-7 w-7 items-center justify-center rounded text-[var(--hp-ice)] hover:bg-[var(--hp-surface-2)] hover:text-white"
                              >
                                <Reply className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                title="Copy text"
                                onClick={() => {
                                  void navigator.clipboard?.writeText(m.body);
                                  setFeedback('Message copied.');
                                }}
                                className="flex h-7 w-7 items-center justify-center rounded text-[var(--hp-ice)] hover:bg-[var(--hp-surface-2)] hover:text-white"
                              >
                                <Copy className="h-3.5 w-3.5" />
                              </button>
                              {isOwn && (
                                <button
                                  type="button"
                                  title="Edit message"
                                  onClick={() => {
                                    setEditingMsgId(m.id);
                                    setEditingMsgBody(m.body);
                                  }}
                                  className="flex h-7 w-7 items-center justify-center rounded text-[var(--hp-ice)] hover:bg-[var(--hp-surface-2)] hover:text-white"
                                >
                                  <Pencil className="h-3.5 w-3.5" />
                                </button>
                              )}
                              {canManageServer && (
                                <button
                                  type="button"
                                  title={m.pinned ? 'Unpin' : 'Pin'}
                                  onClick={() => void handleTogglePin(m.id)}
                                  className="flex h-7 w-7 items-center justify-center rounded text-[var(--hp-ice)] hover:bg-[var(--hp-surface-2)] hover:text-amber-300"
                                >
                                  <Pin className="h-3.5 w-3.5" />
                                </button>
                              )}
                              {canDeleteMsg && (
                                <button
                                  type="button"
                                  title="Delete message"
                                  onClick={async () => {
                                    if (!activeGroup) return;
                                    try {
                                      await apiRequest(`/api/groups/${activeGroup.id}/messages/${m.id}`, {
                                        method: 'DELETE',
                                      });
                                      setRoomMessages((prev) => prev.filter((x) => x.id !== m.id));
                                      setFeedback('Message deleted.');
                                    } catch (err2) {
                                      setError(err2 instanceof Error ? err2.message : 'Unable to delete message.');
                                    }
                                  }}
                                  className="flex h-7 w-7 items-center justify-center rounded text-rose-300 hover:bg-rose-500/20"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              )}
                              <button
                                type="button"
                                title="Report message"
                                onClick={() =>
                                  onOpenReportModal({
                                    targetType: 'message',
                                    targetId: m.id,
                                    targetLabel: `Server #${activeChannel?.name || 'general'}: "${m.body.slice(0, 60)}"`,
                                  })
                                }
                                className="flex h-7 w-7 items-center justify-center rounded text-amber-300 hover:bg-amber-500/20"
                              >
                                <Flag className="h-3.5 w-3.5" />
                              </button>
                            </div>

                            {reactPickerMsgId === m.id && (
                              <div className="absolute right-2 top-5 z-20 flex items-center gap-1 rounded-xl border border-white/15 bg-[var(--hp-bg-deep)] px-2 py-1.5 shadow-2xl">
                                {QUICK_EMOJIS.map((em) => (
                                  <button
                                    key={em}
                                    type="button"
                                    onClick={() => void handleToggleReaction(m.id, em)}
                                    className="rounded p-1 text-base hover:bg-white/10"
                                  >
                                    {em}
                                  </button>
                                ))}
                              </div>
                            )}
                          </div>
                          );
                        })
                      )}
                    </div>

                    {/* Composer */}
                    <div className="shrink-0 px-3 pb-3 pt-1 sm:px-4">
                      {replyingTo && (
                        <div className="flex items-center justify-between rounded-t-lg border-x border-t border-white/10 bg-[var(--hp-surface)] px-3 py-1.5 text-xs text-[var(--hp-ice)]">
                          <span className="truncate">
                            Replying to <strong className="text-white">@{replyingTo.senderUsername}</strong>
                          </span>
                          <button type="button" onClick={() => setReplyingTo(null)} className="text-[var(--hp-muted)] hover:text-white">
                            <X className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      )}
                      <form
                        onSubmit={(e) => void handleSendRoomMessage(e)}
                        className={`flex items-center gap-2 bg-[#383a40] px-3 py-2 ${
                          replyingTo ? 'rounded-b-xl' : 'rounded-xl'
                        }`}
                      >
                        <input
                          type="text"
                          disabled={!activeGroup.viewerJoined}
                          value={roomMessageInput}
                          onChange={(e) => setRoomMessageInput(e.target.value)}
                          placeholder={
                            activeGroup.viewerJoined
                              ? `Message #${activeChannel?.name || 'general'}`
                              : `Join ${activeGroup.name} to chat`
                          }
                          aria-label="Channel message"
                          className="min-w-0 flex-1 bg-transparent text-sm text-white placeholder:text-[var(--hp-muted)] focus:outline-none disabled:opacity-50"
                        />
                        <button
                          type="submit"
                          disabled={!activeGroup.viewerJoined || sendingRoomMsg || !roomMessageInput.trim()}
                          aria-label="Send message"
                          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#1677FF] text-white disabled:opacity-40"
                        >
                          <Send className="h-4 w-4" />
                        </button>
                      </form>
                    </div>
                  </>
                )}
              </section>

              {/* 4. Right Role-Grouped Member Sidebar */}
              {showMembersRail && (
                <aside className="hidden w-56 shrink-0 overflow-y-auto border-l border-[var(--hp-border)] bg-[var(--hp-surface)] p-3 lg:block">
                  <div className="space-y-4">
                    {membersByRole.map(({ role, members }) => (
                      <div key={role} className="space-y-1">
                        <div className="flex items-center gap-1 px-1 text-[10px] font-bold uppercase tracking-wider text-[var(--hp-muted)]">
                          {role === 'Owner' && <Crown className="h-3 w-3 text-amber-300" />}
                          {role === 'Admin' && <Shield className="h-3 w-3 text-rose-300" />}
                          {role === 'Moderator' && <Award className="h-3 w-3 text-sky-300" />}
                          <span>
                            {role} — {members.length}
                          </span>
                        </div>
                        {members.map((m) => (
                          <div
                            key={m.userId}
                            className="group flex items-center justify-between gap-2 rounded-md px-1.5 py-1 hover:bg-[#102b4d]"
                          >
                            <button
                              type="button"
                              onClick={() => onOpenCreatorProfile?.(m.userId)}
                              className="flex min-w-0 flex-1 items-center gap-2 text-left"
                            >
                              <div className="relative">
                                <AvatarWithDecor
                                  avatarUrl={m.avatarUrl}
                                  displayName={m.displayName}
                                  username={m.username}
                                  size="xs"
                                />
                                <span className="absolute right-0 bottom-0 h-2.5 w-2.5 rounded-full border-2 border-[#091b33] bg-[#10b981]" />
                              </div>
                              <div className="min-w-0">
                                <span
                                  className={`block truncate text-xs font-semibold ${
                                    !(m.customRoleIds || []).length ? ROLE_COLOR[m.role] : ''
                                  }`}
                                  style={
                                    (m.customRoleIds || []).length && customRolesById.get(m.customRoleIds![0])
                                      ? { color: customRolesById.get(m.customRoleIds![0])!.color }
                                      : undefined
                                  }
                                >
                                  {m.displayName || m.username}
                                </span>
                                {(m.customRoleIds || []).length > 0 && customRolesById.get(m.customRoleIds![0]) && (
                                  <span
                                    className="block truncate text-[9px] font-bold opacity-85"
                                    style={{ color: customRolesById.get(m.customRoleIds![0])!.color }}
                                  >
                                    {customRolesById.get(m.customRoleIds![0])!.name}
                                  </span>
                                )}
                              </div>
                            </button>
                            {canManageServer && m.role !== 'Owner' && (
                              <select
                                aria-label={`Set role for ${m.username}`}
                                value={m.role}
                                onChange={(e) => void handleRoleChange(m.userId, e.target.value as GroupRole)}
                                className="hidden rounded bg-[var(--hp-bg-deep)] text-[10px] text-white group-hover:block"
                              >
                                {(['Admin', 'Moderator', 'Helper', 'VIP', 'Member'] as GroupRole[]).map((r) => (
                                  <option key={r} value={r}>
                                    {r}
                                  </option>
                                ))}
                              </select>
                            )}
                          </div>
                        ))}
                      </div>
                    ))}
                    {membersByRole.length === 0 && (
                      <p className="px-1 text-xs text-[var(--hp-muted)]">No members loaded yet.</p>
                    )}
                  </div>
                </aside>
              )}
            </>
          )}
        </div>
      )}

      {/* CREATE SERVER MODAL */}
      {createOpen && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-[80] flex items-center justify-center bg-black/75 p-4"
          onClick={() => setCreateOpen(false)}
        >
          <form
            onClick={(e) => e.stopPropagation()}
            onSubmit={handleCreateGroup}
            className="w-full max-w-md space-y-4 rounded-2xl border border-white/15 bg-[var(--hp-bg)] p-6 text-white shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-black">Create a Community Server</h2>
              <button type="button" onClick={() => setCreateOpen(false)} className="text-[var(--hp-muted)] hover:text-white">
                <X className="h-5 w-5" />
              </button>
            </div>
            <input
              required
              value={newGroupName}
              onChange={(e) => setNewGroupName(e.target.value)}
              placeholder="Server name (e.g. Midnight Editors)"
              className="min-h-[42px] w-full rounded-xl bg-[var(--hp-bg-deep)] px-3.5 text-sm text-white"
            />
            <div className="grid grid-cols-2 gap-2">
              <input
                value={newGroupCategory}
                onChange={(e) => setNewGroupCategory(e.target.value)}
                placeholder="Category"
                className="min-h-[42px] rounded-xl bg-[var(--hp-bg-deep)] px-3 text-sm text-white"
              />
              <CustomSelect
                ariaLabel="Community age eligibility"
                value={newGroupAge}
                onChange={(val) => setNewGroupAge(val as AgeCategory)}
                options={[
                  { value: 'teen', label: 'All Eligible' },
                  { value: 'adult', label: 'Adult 18+' },
                ]}
              />
            </div>
            <textarea
              rows={3}
              value={newGroupDesc}
              onChange={(e) => setNewGroupDesc(e.target.value)}
              placeholder="What is this server about?"
              className="w-full rounded-xl bg-[var(--hp-bg-deep)] p-3 text-sm text-white"
            />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setCreateOpen(false)} className="min-h-[40px] rounded-xl px-4 text-xs text-[var(--hp-ice)]">
                Cancel
              </button>
              <button type="submit" className="min-h-[40px] rounded-xl bg-[#1677FF] px-5 text-xs font-bold text-white">
                Create Server
              </button>
            </div>
          </form>
        </div>
      )}

      {/* CREATE CHANNEL MODAL */}
      {createChannelOpen && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-[80] flex items-center justify-center bg-black/75 p-4"
          onClick={() => setCreateChannelOpen(false)}
        >
          <form
            onClick={(e) => e.stopPropagation()}
            onSubmit={handleCreateChannel}
            className="w-full max-w-md space-y-4 rounded-2xl border border-white/15 bg-[var(--hp-bg)] p-6 text-white shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-black">Create Channel</h2>
              <button type="button" onClick={() => setCreateChannelOpen(false)} className="text-[var(--hp-muted)]">
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2">
              {(['text', 'announcement', 'showcase', 'voice'] as const).map((k) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => setNewChannelKind(k)}
                  className={`rounded-xl border px-3 py-2 text-xs font-bold capitalize ${
                    newChannelKind === k
                      ? 'border-[#1677FF] bg-[#1677FF]/25 text-white'
                      : 'border-white/10 bg-[var(--hp-surface)] text-[var(--hp-ice)]'
                  }`}
                >
                  {k}
                </button>
              ))}
            </div>
            <input
              required
              value={newChannelName}
              onChange={(e) => setNewChannelName(e.target.value)}
              placeholder="channel-name"
              className="min-h-[42px] w-full rounded-xl bg-[var(--hp-bg-deep)] px-3.5 text-sm text-white"
            />
            <input
              value={newChannelCategory}
              onChange={(e) => setNewChannelCategory(e.target.value)}
              placeholder="Category (e.g. Text Channels)"
              className="min-h-[42px] w-full rounded-xl bg-[var(--hp-bg-deep)] px-3.5 text-sm text-white"
            />
            <input
              value={newChannelDesc}
              onChange={(e) => setNewChannelDesc(e.target.value)}
              placeholder="Short channel topic..."
              className="min-h-[42px] w-full rounded-xl bg-[var(--hp-bg-deep)] px-3.5 text-sm text-white"
            />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setCreateChannelOpen(false)} className="min-h-[40px] rounded-xl px-4 text-xs text-[var(--hp-ice)]">
                Cancel
              </button>
              <button type="submit" className="min-h-[40px] rounded-xl bg-[#1677FF] px-5 text-xs font-bold text-white">
                Create Channel
              </button>
            </div>
          </form>
        </div>
      )}
      {activeGroup && hubDrawerTab && (
        <CommunityHubDrawer
          open={Boolean(hubDrawerTab)}
          initialTab={hubDrawerTab}
          group={activeGroup}
          members={roomMembers}
          myRole={activeGroup.viewerRole ?? null}
          currentUser={currentUser}
          onClose={() => setHubDrawerTab(null)}
          onGroupUpdated={(updated) => {
            setGroups((prev) => prev.map((g) => (g.id === updated.id ? { ...g, ...updated } : g)));
          }}
        />
      )}
      {activeGroup && rolesModalOpen && (
        <ServerRolesModal
          open={rolesModalOpen}
          group={activeGroup}
          members={roomMembers}
          canManage={canManageServer}
          onClose={() => setRolesModalOpen(false)}
          onUpdated={() => loadActiveRoom(activeGroup.id)}
        />
      )}
    </div>
  );
};
