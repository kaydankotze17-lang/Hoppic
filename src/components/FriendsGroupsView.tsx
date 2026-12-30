/**
 * @file src/components/FriendsGroupsView.tsx
 * @description Mutual Friends directory plus HopPic's original banner-led Communities hub:
 * Explore discovery cards, My Communities strip, hero banner header, and clean horizontal
 * underline tabs (Feed, Voice, Events, Giveaways, Members, Perks).
 */

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Award,
  Bell,
  Calendar,
  Copy,
  Crown,
  Flag,
  Flame,
  Gift,
  Hash,
  Loader2,
  Lock,
  Megaphone,
  MessageSquare,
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
  Video,
  Volume2,
  X,
} from 'lucide-react';
import { apiRequest, getStoredSessionToken } from '../lib/api';
import type {
  AgeCategory,
  CommunityChannelRecord,
  CommunityGiveawayRecord,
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

type CommunityTab = 'feed' | 'voice' | 'events' | 'giveaways' | 'members' | 'perks';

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
  { id: 'general', name: 'general', category: 'Rooms', kind: 'text', description: 'Hang out and chat with the community' },
  { id: 'announcements', name: 'announcements', category: 'Updates', kind: 'announcement', description: 'Community news, milestones & rules' },
  { id: 'edits-showcase', name: 'edits-showcase', category: 'Creative', kind: 'showcase', description: 'Share clips, edits & creative previews' },
  { id: 'voice-lounge', name: 'voice-lounge', category: 'Lounges', kind: 'voice', description: 'Drop-in voice & video hangouts' },
];

const QUICK_EMOJIS = ['🔥', '❤️', '😂', '👏', '💀', '✨'];

const ROLE_COLOR: Record<GroupRole, string> = {
  Owner: 'text-amber-300',
  Admin: 'text-rose-300',
  Moderator: 'text-sky-300',
  Helper: 'text-emerald-300',
  VIP: 'text-fuchsia-300',
  Member: 'text-[var(--hp-text)]',
};

const ROLE_ORDER: GroupRole[] = ['Owner', 'Admin', 'Moderator', 'Helper', 'VIP', 'Member'];

const PERK_TIERS = [
  { level: 1, title: 'Level 1 · Starter Hub', perks: 'Custom welcome message, showcase room & pinned posts.' },
  { level: 2, title: 'Level 2 · Hype Crew', perks: 'Vanity invite code, member giveaways & slowmode controls.' },
  { level: 3, title: 'Level 3 · Verified Circle', perks: 'Custom accent color & featured placement in Explore.' },
  { level: 5, title: 'Level 5 · Sovereign Community', perks: 'Unlimited giveaways, Studio Voice priority & glowing crest.' },
];

function communityGradient(id: string): string {
  const grads = [
    'from-indigo-500/80 via-sky-500/60 to-purple-600/80',
    'from-sky-500/80 via-cyan-500/60 to-blue-600/80',
    'from-emerald-500/80 via-teal-500/60 to-cyan-600/80',
    'from-rose-500/80 via-pink-500/60 to-orange-500/80',
    'from-amber-500/80 via-orange-500/60 to-rose-600/80',
    'from-violet-500/80 via-fuchsia-500/60 to-pink-600/80',
  ];
  let sum = 0;
  for (let i = 0; i < id.length; i += 1) sum += id.charCodeAt(i);
  return grads[sum % grads.length];
}

function getInitials(name: string): string {
  return (
    name
      .split(/\s+/)
      .filter(Boolean)
      .map((w) => w[0])
      .join('')
      .slice(0, 2)
      .toUpperCase() || 'HP'
  );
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
  const [hubDrawerTab, setHubDrawerTab] = useState<'perks' | 'giveaways' | 'settings' | null>(null);
  const [rolesModalOpen, setRolesModalOpen] = useState(false);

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

  // Communities state — defaults to HopPic's Explore hub instead of a Discord rail
  const [groups, setGroups] = useState<CommunityGroupRecord[]>([]);
  const [events, setEvents] = useState<GroupEventRecord[]>([]);
  const [selectedGroupId, setSelectedGroupId] = useState<string | null>(null);
  const [serverView, setServerView] = useState<'discover' | 'community'>('discover');
  const [communityTab, setCommunityTab] = useState<CommunityTab>('feed');
  const [activeChannelId, setActiveChannelId] = useState<string>('general');
  const [showPinnedDrawer, setShowPinnedDrawer] = useState(false);
  const [msgSearchOpen, setMsgSearchOpen] = useState(false);
  const [msgSearchQuery, setMsgSearchQuery] = useState('');
  const [memberSearch, setMemberSearch] = useState('');

  const [filter, setFilter] = useState<'recommended' | 'popular' | 'new'>('recommended');
  const [communitySearch, setCommunitySearch] = useState('');
  const [communityCategory, setCommunityCategory] = useState<string>('All');
  const [promoInput, setPromoInput] = useState('');
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  // Giveaways inline state
  const [giveaways, setGiveaways] = useState<CommunityGiveawayRecord[]>([]);
  const [loadingGiveaways, setLoadingGiveaways] = useState(false);
  const [gwTitle, setGwTitle] = useState('');
  const [gwPrize, setGwPrize] = useState('');
  const [gwWinners, setGwWinners] = useState('1');
  const [gwHours, setGwHours] = useState('24');
  const [gwFormOpen, setGwFormOpen] = useState(false);

  // Modals & forms
  const [createOpen, setCreateOpen] = useState(false);
  const [newGroupName, setNewGroupName] = useState('');
  const [newGroupCategory, setNewGroupCategory] = useState('Creators');
  const [newGroupDesc, setNewGroupDesc] = useState('');
  const [newGroupAge, setNewGroupAge] = useState<AgeCategory>('teen');

  const [createChannelOpen, setCreateChannelOpen] = useState(false);
  const [newChannelName, setNewChannelName] = useState('');
  const [newChannelCategory, setNewChannelCategory] = useState('Rooms');
  const [newChannelKind, setNewChannelKind] = useState<CommunityChannelRecord['kind']>('text');
  const [newChannelDesc, setNewChannelDesc] = useState('');

  const [eventOpen, setEventOpen] = useState(false);
  const [newEventTitle, setNewEventTitle] = useState('');
  const [newEventDesc, setNewEventDesc] = useState('');

  // Room detail, messages & actions
  const [roomMembers, setRoomMembers] = useState<RoomMemberSummary[]>([]);
  const [roomMessages, setRoomMessages] = useState<CommunityRoomMessageRecord[]>([]);
  const [roomMessageInput, setRoomMessageInput] = useState('');
  const [replyingTo, setReplyingTo] = useState<CommunityRoomMessageRecord | null>(null);
  const [reactPickerMsgId, setReactPickerMsgId] = useState<string | null>(null);
  const [editingMsgId, setEditingMsgId] = useState<string | null>(null);
  const [editingMsgBody, setEditingMsgBody] = useState('');
  const [activeActionMsgId, setActiveActionMsgId] = useState<string | null>(null);
  const [sendingRoomMsg, setSendingRoomMsg] = useState(false);
  const [inviteUsername, setInviteUsername] = useState('');
  const [inviteOpen, setInviteOpen] = useState(false);
  const [loadingRoom, setLoadingRoom] = useState(false);

  const flashFeedback = (msg: string) => {
    setFeedback(msg);
    setError(null);
    window.setTimeout(() => setFeedback((cur) => (cur === msg ? null : cur)), 3200);
  };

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

  const textRooms = useMemo(
    () => serverChannels.filter((c) => c.kind !== 'voice'),
    [serverChannels],
  );
  const voiceRooms = useMemo(
    () => serverChannels.filter((c) => c.kind === 'voice'),
    [serverChannels],
  );

  const activeChannel =
    textRooms.find((c) => c.id === activeChannelId) ||
    textRooms.find((c) => c.id === 'general') ||
    textRooms[0] ||
    serverChannels[0];

  const activeEvents = useMemo(
    () => events.filter((e) => e.groupId === activeGroup?.id),
    [events, activeGroup?.id],
  );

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

  const filteredMembersByRole = useMemo(() => {
    const q = memberSearch.trim().toLowerCase();
    const map = new Map<GroupRole, RoomMemberSummary[]>();
    for (const r of ROLE_ORDER) map.set(r, []);
    for (const m of roomMembers) {
      if (q && !`${m.displayName} ${m.username} ${m.role}`.toLowerCase().includes(q)) continue;
      const list = map.get(m.role) || [];
      list.push(m);
      map.set(m.role, list);
    }
    return ROLE_ORDER.map((role) => ({ role, members: map.get(role) || [] })).filter(
      (g) => g.members.length > 0,
    );
  }, [roomMembers, memberSearch]);

  const canManageServer = Boolean(
    activeGroup?.viewerRole && ['Owner', 'Admin', 'Moderator'].includes(activeGroup.viewerRole),
  );

  const joinedGroups = useMemo(() => groups.filter((g) => g.viewerJoined), [groups]);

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

  const loadGiveaways = useCallback(async (groupId: string) => {
    setLoadingGiveaways(true);
    try {
      const res = await apiRequest<{ giveaways: CommunityGiveawayRecord[] }>(
        `/api/groups/${encodeURIComponent(groupId)}/giveaways`,
      );
      setGiveaways(res.giveaways || []);
    } catch {
      setGiveaways([]);
    } finally {
      setLoadingGiveaways(false);
    }
  }, []);

  useEffect(() => {
    if (sectionTab === 'communities' && serverView === 'community' && activeGroup?.id) {
      void loadActiveRoom(activeGroup.id);
    }
  }, [sectionTab, serverView, activeGroup?.id, activeGroup?.viewerJoined, currentUser?.id, loadActiveRoom]);

  useEffect(() => {
    if (sectionTab === 'communities' && serverView === 'community' && communityTab === 'giveaways' && activeGroup?.id) {
      void loadGiveaways(activeGroup.id);
    }
  }, [sectionTab, serverView, communityTab, activeGroup?.id, loadGiveaways]);

  // Live SSE room updates
  useEffect(() => {
    if (
      !currentUser ||
      sectionTab !== 'communities' ||
      serverView !== 'community' ||
      !activeGroup?.id ||
      typeof EventSource === 'undefined'
    ) {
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
  }, [currentUser?.id, sectionTab, serverView, activeGroup?.id]);

  function openCommunity(groupId: string) {
    setSelectedGroupId(groupId);
    setServerView('community');
    setCommunityTab('feed');
    setActiveChannelId('general');
    setReplyingTo(null);
    setMsgSearchQuery('');
    setMsgSearchOpen(false);
    setShowPinnedDrawer(false);
  }

  async function handleCreateGroup(e: React.FormEvent) {
    e.preventDefault();
    if (!currentUser) {
      onRequireAuth();
      return;
    }
    setError(null);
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
      openCommunity(res.group.id);
      flashFeedback(`Community "${res.group.name}" created!`);
      await loadGroups();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create community.');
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
      if (res.channel.kind === 'voice') {
        setCommunityTab('voice');
      } else {
        setActiveChannelId(res.channel.id);
        setCommunityTab('feed');
      }
      setNewChannelName('');
      setNewChannelDesc('');
      setCreateChannelOpen(false);
      flashFeedback(`Created ${res.channel.kind === 'voice' ? 'lounge' : 'room'} "${res.channel.name}".`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create room.');
    }
  }

  async function handleJoinToggle(groupId: string) {
    if (!currentUser) {
      onRequireAuth();
      return;
    }
    setError(null);
    try {
      const res = await apiRequest<{ joined: boolean }>(`/api/groups/${groupId}/join`, {
        method: 'POST',
      });
      flashFeedback(res.joined ? 'Joined community!' : 'Left community.');
      await loadGroups();
      await loadActiveRoom(groupId);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update membership.');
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
      flashFeedback(`Invited @${res.invitedUsername} to ${activeGroup.name}.`);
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
      flashFeedback('Member role updated.');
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
      flashFeedback('Event scheduled!');
      await loadActiveRoom(activeGroup.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create event.');
    }
  }

  async function handleRedeemPromo(e: React.FormEvent) {
    e.preventDefault();
    if (!activeGroup || !currentUser || !promoInput.trim()) return;
    try {
      await apiRequest(`/api/groups/${activeGroup.id}/hype-redeem`, {
        method: 'POST',
        body: JSON.stringify({ code: promoInput.trim() }),
      });
      setPromoInput('');
      flashFeedback('Hype code redeemed! Community boosted.');
      await loadGroups();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Invalid hype code.');
    }
  }

  async function handleCreateGiveaway(e: React.FormEvent) {
    e.preventDefault();
    if (!activeGroup || !currentUser) return;
    try {
      const res = await apiRequest<{ giveaway: CommunityGiveawayRecord }>(
        `/api/groups/${encodeURIComponent(activeGroup.id)}/giveaways`,
        {
          method: 'POST',
          body: JSON.stringify({
            title: gwTitle.trim(),
            prize: gwPrize.trim(),
            winnerCount: Number(gwWinners) || 1,
            durationHours: Number(gwHours) || 24,
          }),
        },
      );
      setGiveaways((prev) => [res.giveaway, ...prev]);
      setGwTitle('');
      setGwPrize('');
      setGwFormOpen(false);
      flashFeedback('Giveaway launched!');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not launch giveaway.');
    }
  }

  async function handleEnterGiveaway(gid: string) {
    if (!activeGroup) return;
    if (!currentUser) {
      onRequireAuth();
      return;
    }
    try {
      const res = await apiRequest<{ giveaway: CommunityGiveawayRecord }>(
        `/api/groups/${encodeURIComponent(activeGroup.id)}/giveaways/${encodeURIComponent(gid)}/enter`,
        { method: 'POST' },
      );
      setGiveaways((prev) => prev.map((g) => (g.id === gid ? res.giveaway : g)));
      flashFeedback('You entered the giveaway!');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not enter giveaway.');
    }
  }

  async function handleDrawWinner(gid: string) {
    if (!activeGroup) return;
    try {
      const res = await apiRequest<{ giveaway: CommunityGiveawayRecord }>(
        `/api/groups/${encodeURIComponent(activeGroup.id)}/giveaways/${encodeURIComponent(gid)}/draw`,
        { method: 'POST' },
      );
      setGiveaways((prev) => prev.map((g) => (g.id === gid ? res.giveaway : g)));
      const winnersLabel = (res.giveaway.winnerUsernames || []).map((u) => `@${u}`).join(', ');
      flashFeedback(winnersLabel ? `Winner drawn: ${winnersLabel}` : 'Winner drawn!');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not draw winner.');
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

  const hypeProgressPct = activeGroup
    ? Math.min(100, Math.round(((activeGroup.hypePoints % 250) / 250) * 100))
    : 0;

  return (
    <div className="hp-below-nav flex flex-col bg-[var(--hp-bg)] text-[var(--hp-text)] overflow-hidden">
      {/* Compact top switcher in combined mode OR transient feedback toast bar */}
      {(mode === 'all' || feedback || error) && (
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-[var(--hp-border)] bg-[var(--hp-surface)] px-4 py-2">
          {mode === 'all' ? (
            <div className="flex items-center gap-4">
              <button
                type="button"
                onClick={() => setSectionTab('communities')}
                className={`relative py-1 text-xs font-bold transition-colors ${
                  sectionTab === 'communities' ? 'text-[var(--hp-text)]' : 'text-[var(--hp-muted)] hover:text-[var(--hp-text)]'
                }`}
              >
                Communities ({groups.length})
                {sectionTab === 'communities' && (
                  <span className="absolute inset-x-0 -bottom-2 h-0.5 rounded-full bg-[var(--hp-accent)]" />
                )}
              </button>
              <button
                type="button"
                onClick={() => setSectionTab('mutual')}
                className={`relative py-1 text-xs font-bold transition-colors ${
                  sectionTab === 'mutual' ? 'text-[var(--hp-text)]' : 'text-[var(--hp-muted)] hover:text-[var(--hp-text)]'
                }`}
              >
                Mutual Friends{currentUser ? ` (${mutualTotalCount})` : ''}
                {sectionTab === 'mutual' && (
                  <span className="absolute inset-x-0 -bottom-2 h-0.5 rounded-full bg-[var(--hp-accent)]" />
                )}
              </button>
            </div>
          ) : (
            <div />
          )}

          {feedback && (
            <div className="rounded-lg bg-emerald-500/20 px-2.5 py-1 text-[11px] font-semibold text-emerald-200">
              {feedback}
            </div>
          )}
          {error && (
            <div className="flex items-center gap-1 rounded-lg bg-rose-500/20 px-2.5 py-1 text-[11px] font-semibold text-rose-200">
              <ShieldAlert className="h-3 w-3 shrink-0" />
              <span className="truncate max-w-[260px]">{error}</span>
            </div>
          )}
        </div>
      )}

      {/* === MUTUAL FRIENDS TAB === */}
      {sectionTab === 'mutual' ? (
        <div className="flex-1 overflow-y-auto px-4 py-6 pb-20 lg:px-8">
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
                  className="mt-5 min-h-[42px] rounded-xl bg-[var(--hp-accent)] px-6 text-sm font-semibold text-[var(--hp-accent-text)]"
                >
                  Sign In
                </button>
              </div>
            ) : (
              <>
                <div className="relative max-w-md">
                  <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--hp-muted)]" />
                  <input
                    type="search"
                    value={mutualSearch}
                    onChange={(e) => setMutualSearch(e.target.value)}
                    placeholder="Search mutual friends..."
                    className="min-h-[42px] w-full rounded-full border border-[var(--hp-border)] bg-[var(--hp-surface)] pl-10 pr-4 text-sm text-[var(--hp-text)] placeholder:text-[var(--hp-muted)] focus:border-[var(--hp-cyan)] focus:outline-none"
                  />
                </div>
                {mutualError && (
                  <p className="rounded-xl border border-rose-500/40 bg-rose-950/30 p-3 text-xs text-rose-200">
                    {mutualError}
                  </p>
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
                        className="flex flex-col justify-between gap-3 rounded-2xl border border-[var(--hp-border)] bg-[var(--hp-surface)] p-4 transition-colors hover:border-[var(--hp-accent)]/60"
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
                            className="flex-1 min-h-[34px] rounded-lg border border-[var(--hp-border)] bg-[var(--hp-bg)] text-xs font-semibold text-[var(--hp-text)] hover:bg-[var(--hp-surface-2)]"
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
                            className="flex-1 min-h-[34px] rounded-lg bg-[var(--hp-accent)] text-xs font-semibold text-[var(--hp-accent-text)] hover:brightness-110"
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
      ) : serverView === 'discover' || (!loading && !activeGroup) ? (
        /* === ORIGINAL HOPPIC COMMUNITIES EXPLORE HUB === */
        <div className="flex-1 overflow-y-auto bg-[var(--hp-bg)] pb-10">
          <div className="mx-auto max-w-6xl px-4 py-5 sm:px-6 lg:px-8 space-y-6">
            {/* Sleek Header */}
            <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
              <div>
                <h1 className="text-2xl font-black tracking-tight text-[var(--hp-text)] sm:text-3xl">
                  Communities
                </h1>
                <p className="mt-1 text-xs text-[var(--hp-muted)] sm:text-sm">
                  Creator circles for topic rooms, live voice hangouts, watch events, giveaways &amp; perks.
                </p>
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
                className="inline-flex min-h-[42px] w-fit items-center gap-2 rounded-xl bg-[var(--hp-accent)] px-4 text-xs font-bold text-[var(--hp-accent-text)] shadow-sm transition hover:brightness-110"
              >
                <Plus className="h-4 w-4" />
                <span>Create Community</span>
              </button>
            </header>

            {/* My Communities Horizontal Strip */}
            {joinedGroups.length > 0 && (
              <section className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <h2 className="text-xs font-bold uppercase tracking-wider text-[var(--hp-muted)]">
                    Your Communities
                  </h2>
                  <span className="text-[11px] text-[var(--hp-muted)]">{joinedGroups.length} joined</span>
                </div>
                <div className="flex gap-3 overflow-x-auto no-scrollbar pb-1">
                  {joinedGroups.map((g) => (
                    <button
                      key={`mine-${g.id}`}
                      type="button"
                      onClick={() => openCommunity(g.id)}
                      className="flex w-56 shrink-0 items-center gap-3 rounded-2xl border border-[var(--hp-border)] bg-[var(--hp-surface)] p-2.5 text-left transition hover:border-[var(--hp-accent)]/70"
                    >
                      <div
                        className={`flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-gradient-to-br text-sm font-black text-white ${communityGradient(g.id)}`}
                      >
                        {g.coverUrl || g.bannerUrl ? (
                          <img src={g.coverUrl || g.bannerUrl} alt={g.name} className="h-full w-full object-cover" />
                        ) : (
                          getInitials(g.name)
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-xs font-bold text-[var(--hp-text)]">{g.name}</div>
                        <div className="mt-0.5 text-[11px] text-[var(--hp-muted)]">
                          {g.memberCount} members · Lv.{g.level}
                        </div>
                      </div>
                    </button>
                  ))}
                </div>
              </section>
            )}

            {/* Search + Category Filter Strip */}
            <div className="space-y-3 border-b border-[var(--hp-border)] pb-3">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="relative flex-1 max-w-md">
                  <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--hp-muted)]" />
                  <input
                    type="search"
                    value={communitySearch}
                    onChange={(e) => setCommunitySearch(e.target.value)}
                    placeholder="Search communities..."
                    className="h-10 w-full rounded-full border border-[var(--hp-border)] bg-[var(--hp-surface)] pl-10 pr-4 text-xs text-[var(--hp-text)] placeholder:text-[var(--hp-muted)] focus:border-[var(--hp-cyan)] focus:outline-none"
                  />
                </div>
                <div className="flex gap-1 self-start rounded-xl bg-[var(--hp-surface)] p-1">
                  {(['recommended', 'popular', 'new'] as const).map((t) => (
                    <button
                      key={t}
                      type="button"
                      onClick={() => setFilter(t)}
                      className={`rounded-lg px-3 py-1.5 text-[11px] font-semibold capitalize transition ${
                        filter === t
                          ? 'bg-[var(--hp-surface-2)] text-[var(--hp-text)]'
                          : 'text-[var(--hp-muted)] hover:text-[var(--hp-text)]'
                      }`}
                    >
                      {t}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex gap-5 overflow-x-auto no-scrollbar pt-1">
                {communityCategories.map((cat) => {
                  const active = communityCategory === cat;
                  return (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setCommunityCategory(cat)}
                      className={`relative shrink-0 pb-2 text-xs font-semibold transition-colors ${
                        active ? 'text-[var(--hp-text)]' : 'text-[var(--hp-muted)] hover:text-[var(--hp-text)]'
                      }`}
                    >
                      {cat}
                      {active && (
                        <span className="absolute inset-x-0 bottom-0 h-0.5 rounded-full bg-[var(--hp-accent)]" />
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Community Discovery Cards */}
            {loading && groups.length === 0 ? (
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
                {[1, 2, 3].map((k) => (
                  <div key={k} className="h-60 animate-pulse rounded-2xl border border-[var(--hp-border)] bg-[var(--hp-surface)]" />
                ))}
              </div>
            ) : filteredGroups.length === 0 ? (
              <div className="rounded-2xl border border-[var(--hp-border)] bg-[var(--hp-surface)] p-12 text-center space-y-3">
                <Users className="mx-auto h-9 w-9 text-[var(--hp-muted)]" />
                <div className="space-y-1">
                  <p className="text-sm font-semibold text-[var(--hp-text)]">
                    {groups.length === 0 ? 'No communities yet' : 'No matching communities'}
                  </p>
                  <p className="text-xs text-[var(--hp-muted)]">
                    {groups.length === 0
                      ? 'Start the first creator community for discussions, voice hangouts, events & giveaways.'
                      : 'Try a different search or launch a brand new community.'}
                  </p>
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
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-[var(--hp-accent)] px-4 text-xs font-bold text-[var(--hp-accent-text)] hover:brightness-110"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Create Community</span>
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
                {filteredGroups.map((g) => (
                  <article
                    key={g.id}
                    onClick={() => openCommunity(g.id)}
                    className="group flex cursor-pointer flex-col overflow-hidden rounded-2xl border border-[var(--hp-border)] bg-[var(--hp-surface)] transition hover:-translate-y-0.5 hover:border-[var(--hp-accent)]/70"
                  >
                    {/* Crisp edge-to-edge card banner */}
                    <div className={`relative h-28 bg-gradient-to-br ${communityGradient(g.id)}`}>
                      {(g.coverUrl || g.bannerUrl) && (
                        <img
                          src={g.coverUrl || g.bannerUrl}
                          alt={g.name}
                          className="h-full w-full object-cover"
                        />
                      )}
                      <span className="absolute left-3 top-3 rounded-md bg-black/60 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-white backdrop-blur-sm">
                        {g.category}
                      </span>
                      {g.ageCategory === 'adult' && (
                        <span className="absolute right-3 top-3 inline-flex items-center gap-1 rounded-md bg-amber-500/95 px-1.5 py-0.5 text-[10px] font-bold text-black">
                          <Lock className="h-2.5 w-2.5" /> 18+
                        </span>
                      )}
                    </div>

                    <div className="flex flex-1 flex-col gap-3 p-4">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <h2 className="truncate text-base font-bold text-[var(--hp-text)] group-hover:text-[var(--hp-cyan)] transition-colors">
                            {g.name}
                          </h2>
                          <div className="mt-0.5 flex items-center gap-2 text-[11px] text-[var(--hp-muted)]">
                            <span>{g.memberCount} members</span>
                            <span>·</span>
                            <span className="inline-flex items-center gap-1 text-amber-300">
                              <Flame className="h-3 w-3" /> {g.hypePoints} Hype
                            </span>
                          </div>
                        </div>
                        <span className="shrink-0 rounded-md bg-[var(--hp-accent)]/15 px-2 py-0.5 font-mono-nums text-[10px] font-bold text-[var(--hp-cyan)]">
                          Lv.{g.level}
                        </span>
                      </div>

                      <p className="line-clamp-2 flex-1 text-xs leading-relaxed text-[var(--hp-muted)]">
                        {g.description || 'An active HopPic creator community.'}
                      </p>

                      <div className="flex items-center justify-between gap-2 border-t border-[var(--hp-border)] pt-3">
                        <span className="text-[11px] font-semibold text-[var(--hp-muted)]">
                          {g.viewerJoined ? `Joined${g.viewerRole ? ` · ${g.viewerRole}` : ''}` : 'Open to join'}
                        </span>
                        <span
                          className={`rounded-lg px-3 py-1.5 text-[11px] font-bold ${
                            g.viewerJoined
                              ? 'bg-[var(--hp-surface-2)] text-[var(--hp-text)]'
                              : 'bg-[var(--hp-accent)] text-[var(--hp-accent-text)]'
                          }`}
                        >
                          {g.viewerJoined ? 'Open' : 'Explore'}
                        </span>
                      </div>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </div>
        </div>
      ) : activeGroup ? (
        /* === INSIDE A HOPPIC COMMUNITY (Banner Hero + Horizontal Underline Tabs) === */
        <div className="flex min-h-0 flex-1 flex-col overflow-hidden bg-[var(--hp-bg)]">
          {/* Hero Header (crisp edge-to-edge banner, no top fade/line) */}
          <div className="shrink-0 border-b border-[var(--hp-border)] bg-[var(--hp-surface)]">
            <div className={`relative h-28 sm:h-36 w-full overflow-hidden bg-gradient-to-br ${communityGradient(activeGroup.id)}`}>
              {(activeGroup.bannerUrl || activeGroup.coverUrl) && (
                <img
                  src={activeGroup.bannerUrl || activeGroup.coverUrl}
                  alt={activeGroup.name}
                  className="h-full w-full object-cover"
                />
              )}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-[var(--hp-surface)] to-transparent"
              />
              <button
                type="button"
                onClick={() => setServerView('discover')}
                className="absolute left-3 top-3 inline-flex min-h-[34px] items-center gap-1.5 rounded-xl bg-black/55 px-3 text-xs font-semibold text-white backdrop-blur-sm hover:bg-black/75"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                <span>Communities</span>
              </button>
              <button
                type="button"
                aria-label="Report community"
                onClick={() =>
                  onOpenReportModal({
                    targetType: 'group',
                    targetId: activeGroup.id,
                    targetLabel: activeGroup.name,
                  })
                }
                className="absolute right-3 top-3 inline-flex h-[34px] w-[34px] items-center justify-center rounded-xl bg-black/55 text-white/90 backdrop-blur-sm hover:bg-black/75"
                title="Report Community"
              >
                <Flag className="h-3.5 w-3.5" />
              </button>
            </div>

            <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
              <div className="-mt-7 flex flex-col gap-3 pb-3 sm:flex-row sm:items-end sm:justify-between">
                <div className="flex min-w-0 items-end gap-3.5">
                  <div
                    className={`relative flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-2xl border-4 border-[var(--hp-surface)] bg-gradient-to-br text-lg font-black text-white shadow-lg ${communityGradient(activeGroup.id)}`}
                  >
                    {activeGroup.coverUrl || activeGroup.bannerUrl ? (
                      <img src={activeGroup.coverUrl || activeGroup.bannerUrl} alt={activeGroup.name} className="h-full w-full object-cover" />
                    ) : (
                      getInitials(activeGroup.name)
                    )}
                  </div>
                  <div className="min-w-0 pb-0.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <h1 className="truncate text-lg font-black tracking-tight text-[var(--hp-text)] sm:text-xl">
                        {activeGroup.name}
                      </h1>
                      <span className="rounded-md bg-[var(--hp-accent)]/15 px-2 py-0.5 font-mono-nums text-[10px] font-bold text-[var(--hp-cyan)]">
                        Lv.{activeGroup.level}
                      </span>
                      {activeGroup.ageCategory === 'adult' && (
                        <span className="inline-flex items-center gap-1 rounded-md bg-amber-500/20 px-1.5 py-0.5 text-[10px] font-bold text-amber-300">
                          <Lock className="h-2.5 w-2.5" /> 18+
                        </span>
                      )}
                    </div>
                    <p className="mt-0.5 truncate text-xs text-[var(--hp-muted)]">
                      {activeGroup.memberCount} members · {activeGroup.hypePoints} Hype · {activeGroup.category}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void handleJoinToggle(activeGroup.id)}
                    className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-xl px-4 text-xs font-bold transition ${
                      activeGroup.viewerJoined
                        ? 'border border-[var(--hp-border-strong)] bg-[var(--hp-bg)] text-[var(--hp-text)] hover:bg-rose-500/15 hover:text-rose-200 hover:border-rose-400/40'
                        : 'bg-[var(--hp-accent)] text-[var(--hp-accent-text)] hover:brightness-110'
                    }`}
                  >
                    {activeGroup.viewerJoined ? 'Joined' : 'Join Community'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setInviteOpen((v) => !v)}
                    className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-[var(--hp-border-strong)] bg-[var(--hp-bg)] px-3 text-xs font-semibold text-[var(--hp-text)] hover:bg-[var(--hp-surface-2)]"
                  >
                    <UserPlus className="h-3.5 w-3.5" />
                    <span className="hidden sm:inline">Invite</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setHubDrawerTab('settings')}
                    title="Community Settings"
                    className="inline-flex h-[36px] w-[36px] items-center justify-center rounded-xl border border-[var(--hp-border-strong)] bg-[var(--hp-bg)] text-[var(--hp-muted)] hover:bg-[var(--hp-surface-2)] hover:text-[var(--hp-text)]"
                  >
                    <Settings className="h-4 w-4" />
                  </button>
                </div>
              </div>

              {/* Clean Horizontal Underline Tabs */}
              <nav className="flex gap-5 overflow-x-auto no-scrollbar pt-1">
                {(
                  [
                    { id: 'feed' as CommunityTab, label: 'Feed', icon: MessageSquare },
                    { id: 'voice' as CommunityTab, label: 'Voice', icon: Volume2, count: voiceRooms.length },
                    { id: 'events' as CommunityTab, label: 'Events', icon: Calendar, count: activeEvents.length },
                    { id: 'giveaways' as CommunityTab, label: 'Giveaways', icon: Gift },
                    { id: 'members' as CommunityTab, label: 'Members', icon: Users, count: roomMembers.length || activeGroup.memberCount },
                    { id: 'perks' as CommunityTab, label: 'Perks', icon: Sparkles },
                  ]
                ).map((t) => {
                  const Icon = t.icon;
                  const active = communityTab === t.id;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setCommunityTab(t.id)}
                      className={`relative inline-flex shrink-0 items-center gap-1.5 pb-2.5 text-xs font-semibold transition-colors ${
                        active ? 'text-[var(--hp-text)]' : 'text-[var(--hp-muted)] hover:text-[var(--hp-text)]'
                      }`}
                    >
                      <Icon className="h-3.5 w-3.5" />
                      <span>{t.label}</span>
                      {typeof t.count === 'number' && t.count > 0 && (
                        <span className="font-mono-nums text-[10px] opacity-70">{t.count}</span>
                      )}
                      {active && (
                        <span className="absolute inset-x-0 bottom-0 h-0.5 rounded-full bg-[var(--hp-accent)]" />
                      )}
                    </button>
                  );
                })}
              </nav>
            </div>
          </div>

          {/* Inline Invite Bar */}
          {inviteOpen && (
            <form
              onSubmit={(e) => void handleInviteToRoom(e)}
              className="mx-auto flex w-full max-w-6xl items-center gap-2 border-b border-[var(--hp-border)] bg-[var(--hp-bg-deep)] px-4 py-2.5 sm:px-6 lg:px-8"
            >
              <input
                type="text"
                value={inviteUsername}
                onChange={(e) => setInviteUsername(e.target.value)}
                placeholder="Invite creator by @username..."
                className="min-h-[36px] flex-1 rounded-xl border border-[var(--hp-border)] bg-[var(--hp-surface)] px-3 text-xs text-[var(--hp-text)] focus:border-[var(--hp-cyan)] focus:outline-none"
              />
              <button
                type="submit"
                className="min-h-[36px] rounded-xl bg-[var(--hp-accent)] px-4 text-xs font-bold text-[var(--hp-accent-text)]"
              >
                Send Invite
              </button>
              <button type="button" onClick={() => setInviteOpen(false)} className="text-[var(--hp-muted)] hover:text-[var(--hp-text)]">
                <X className="h-4 w-4" />
              </button>
            </form>
          )}

          {/* === TAB 1: FEED (Topic Rooms + Live Stream) === */}
          {communityTab === 'feed' && (
            <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
              {/* Room Switcher Strip */}
              <div className="flex shrink-0 items-center justify-between gap-2 border-b border-[var(--hp-border)] bg-[var(--hp-bg-deep)] px-4 py-2 sm:px-6 lg:px-8">
                <div className="flex min-w-0 flex-1 items-center gap-1.5 overflow-x-auto no-scrollbar">
                  {textRooms.map((ch) => {
                    const active = activeChannel?.id === ch.id;
                    const Icon = ch.kind === 'announcement' ? Megaphone : ch.kind === 'showcase' ? Sparkles : Hash;
                    return (
                      <button
                        key={ch.id}
                        type="button"
                        onClick={() => {
                          setActiveChannelId(ch.id);
                          setReplyingTo(null);
                        }}
                        className={`inline-flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                          active
                            ? 'bg-[var(--hp-accent)] text-[var(--hp-accent-text)]'
                            : 'bg-[var(--hp-surface)] text-[var(--hp-muted)] hover:bg-[var(--hp-surface-2)] hover:text-[var(--hp-text)]'
                        }`}
                      >
                        <Icon className="h-3.5 w-3.5" />
                        <span>{ch.name}</span>
                      </button>
                    );
                  })}
                  {canManageServer && (
                    <button
                      type="button"
                      onClick={() => {
                        setNewChannelKind('text');
                        setCreateChannelOpen(true);
                      }}
                      className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-dashed border-[var(--hp-border-strong)] px-2.5 py-1.5 text-xs font-semibold text-[var(--hp-muted)] hover:text-[var(--hp-text)]"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      <span>Room</span>
                    </button>
                  )}
                </div>

                <div className="flex shrink-0 items-center gap-1">
                  <button
                    type="button"
                    title="Pinned Posts"
                    onClick={() => setShowPinnedDrawer((v) => !v)}
                    className={`inline-flex h-8 items-center gap-1 rounded-lg px-2 text-xs font-semibold transition ${
                      showPinnedDrawer
                        ? 'bg-[var(--hp-surface-2)] text-[var(--hp-text)]'
                        : 'text-[var(--hp-muted)] hover:bg-[var(--hp-surface)] hover:text-[var(--hp-text)]'
                    }`}
                  >
                    <Pin className="h-3.5 w-3.5" />
                    {pinnedMessages.length > 0 && <span className="font-mono-nums text-[10px]">{pinnedMessages.length}</span>}
                  </button>
                  <button
                    type="button"
                    title="Search Room"
                    onClick={() => setMsgSearchOpen((v) => !v)}
                    className={`flex h-8 w-8 items-center justify-center rounded-lg transition ${
                      msgSearchOpen
                        ? 'bg-[var(--hp-surface-2)] text-[var(--hp-text)]'
                        : 'text-[var(--hp-muted)] hover:bg-[var(--hp-surface)] hover:text-[var(--hp-text)]'
                    }`}
                  >
                    <Search className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              {msgSearchOpen && (
                <div className="flex shrink-0 items-center gap-2 border-b border-[var(--hp-border)] bg-[var(--hp-surface)] px-4 py-2 sm:px-6 lg:px-8">
                  <Search className="h-4 w-4 shrink-0 text-[var(--hp-muted)]" />
                  <input
                    type="text"
                    value={msgSearchQuery}
                    onChange={(e) => setMsgSearchQuery(e.target.value)}
                    placeholder={`Search posts in ${activeChannel?.name || 'general'}...`}
                    className="min-w-0 flex-1 bg-transparent text-xs text-[var(--hp-text)] placeholder:text-[var(--hp-muted)] focus:outline-none"
                  />
                  {msgSearchQuery && (
                    <button type="button" onClick={() => setMsgSearchQuery('')} className="text-[11px] font-semibold text-[var(--hp-muted)]">
                      Clear
                    </button>
                  )}
                </div>
              )}

              {showPinnedDrawer && (
                <div className="shrink-0 max-h-44 overflow-y-auto border-b border-[var(--hp-border)] bg-[var(--hp-surface)] px-4 py-3 sm:px-6 lg:px-8 space-y-2">
                  <div className="flex items-center justify-between text-xs font-bold text-[var(--hp-text)]">
                    <span className="inline-flex items-center gap-1.5">
                      <Pin className="h-3.5 w-3.5 text-amber-300" />
                      Pinned in {activeChannel?.name}
                    </span>
                    <button type="button" onClick={() => setShowPinnedDrawer(false)} className="text-[var(--hp-muted)]">
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                  {pinnedMessages.length === 0 ? (
                    <p className="text-xs text-[var(--hp-muted)]">No pinned posts in this room yet.</p>
                  ) : (
                    pinnedMessages.map((pm) => (
                      <div key={`pin-${pm.id}`} className="rounded-xl bg-[var(--hp-bg-deep)] px-3 py-2 text-xs">
                        <span className={`font-bold ${ROLE_COLOR[pm.senderRole]}`}>@{pm.senderUsername}</span>
                        <p className="mt-0.5 text-[var(--hp-text)]">{pm.body}</p>
                      </div>
                    ))
                  )}
                </div>
              )}

              {/* Messages Stream */}
              <div className="flex-1 overflow-y-auto">
                <div className="mx-auto max-w-4xl px-4 py-4 sm:px-6 space-y-1.5">
                  {!activeGroup.viewerJoined ? (
                    <div className="rounded-2xl border border-[var(--hp-accent)]/40 bg-[var(--hp-surface)] p-6 text-center space-y-3">
                      <Bell className="mx-auto h-7 w-7 text-[var(--hp-cyan)]" />
                      <p className="text-sm font-bold text-[var(--hp-text)]">
                        Join {activeGroup.name} to read and post in #{activeChannel?.name}
                      </p>
                      <button
                        type="button"
                        onClick={() => void handleJoinToggle(activeGroup.id)}
                        className="min-h-[40px] rounded-xl bg-[var(--hp-accent)] px-6 text-xs font-bold text-[var(--hp-accent-text)] hover:brightness-110"
                      >
                        Join Community
                      </button>
                    </div>
                  ) : loadingRoom && channelMessages.length === 0 ? (
                    <div className="flex items-center gap-2 py-8 text-xs text-[var(--hp-muted)]">
                      <Loader2 className="h-4 w-4 animate-spin" /> Loading feed...
                    </div>
                  ) : channelMessages.length === 0 ? (
                    <div className="rounded-2xl border border-[var(--hp-border)] bg-[var(--hp-surface)] p-8 text-center space-y-1">
                      <p className="text-sm font-bold text-[var(--hp-text)]">Welcome to #{activeChannel?.name}</p>
                      <p className="text-xs text-[var(--hp-muted)]">
                        {activeChannel?.description || 'Start the conversation with a post below.'}
                      </p>
                    </div>
                  ) : (
                    channelMessages.map((m) => {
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
                        <article
                          key={m.id}
                          onClick={() => setActiveActionMsgId((cur) => (cur === m.id ? null : m.id))}
                          className="group relative flex gap-3 rounded-2xl border border-[var(--hp-border)] bg-[var(--hp-surface)] p-3.5 transition-colors hover:border-[var(--hp-border-strong)]"
                        >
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

                          <div className="min-w-0 flex-1">
                            {m.replyPreview && (
                              <div className="mb-1 flex items-center gap-1.5 text-[11px] text-[var(--hp-muted)]">
                                <Reply className="h-3 w-3 rotate-180" />
                                <span className="font-semibold text-[var(--hp-text)]">@{m.replyPreview.senderUsername}</span>
                                <span className="truncate max-w-xs opacity-80">{m.replyPreview.body}</span>
                              </div>
                            )}

                            <div className="flex flex-wrap items-center gap-1.5">
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onOpenCreatorProfile?.(m.senderId);
                                }}
                                className={`text-xs font-bold hover:underline ${!primaryColor ? ROLE_COLOR[m.senderRole] : ''}`}
                                style={primaryColor ? { color: primaryColor } : undefined}
                              >
                                {m.senderDisplayName || m.senderUsername}
                              </button>
                              <span className="rounded bg-[var(--hp-bg-deep)] px-1.5 py-0.5 text-[9px] font-bold uppercase text-[var(--hp-muted)]">
                                {m.senderRole}
                              </span>
                              {senderCustomRoles.slice(0, 2).map((r) => (
                                <span
                                  key={r.id}
                                  className="rounded-md px-1.5 py-0.5 text-[9px] font-bold"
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
                              <span className="text-[10px] text-[var(--hp-muted)]">
                                {formatCommentDateTime(m.createdAt)}
                                {m.editedAt ? ' · edited' : ''}
                              </span>
                            </div>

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
                                    flashFeedback('Post updated.');
                                  } catch (err2) {
                                    setError(err2 instanceof Error ? err2.message : 'Failed to edit post.');
                                  }
                                }}
                                className="mt-2 flex items-center gap-2"
                              >
                                <input
                                  value={editingMsgBody}
                                  onChange={(e) => setEditingMsgBody(e.target.value)}
                                  className="min-w-0 flex-1 rounded-xl border border-[var(--hp-cyan)]/50 bg-[var(--hp-bg-deep)] px-3 py-1.5 text-xs text-[var(--hp-text)]"
                                  autoFocus
                                />
                                <button type="submit" className="rounded-lg bg-[var(--hp-accent)] px-3 py-1.5 text-[11px] font-bold text-[var(--hp-accent-text)]">
                                  Save
                                </button>
                                <button type="button" onClick={() => setEditingMsgId(null)} className="px-2 py-1.5 text-[11px] text-[var(--hp-muted)]">
                                  Cancel
                                </button>
                              </form>
                            ) : (
                              <p className="mt-1 whitespace-pre-wrap break-words text-sm leading-relaxed text-[var(--hp-text)]">
                                {m.body}
                              </p>
                            )}

                            {m.reactions && Object.keys(m.reactions).length > 0 && (
                              <div className="mt-2 flex flex-wrap gap-1.5">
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
                                      className={`inline-flex items-center gap-1 rounded-lg border px-2 py-0.5 text-xs ${
                                        reacted
                                          ? 'border-[var(--hp-accent)] bg-[var(--hp-accent)]/20 text-[var(--hp-text)]'
                                          : 'border-[var(--hp-border)] bg-[var(--hp-bg-deep)] text-[var(--hp-text)] hover:border-[var(--hp-border-strong)]'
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

                          {/* Contextual Action Bar */}
                          <div
                            onClick={(e) => e.stopPropagation()}
                            className={`absolute right-3 top-2 z-10 items-center gap-0.5 rounded-xl border border-[var(--hp-border-strong)] bg-[var(--hp-surface-elevated)] p-0.5 shadow-lg ${
                              actionsOpen ? 'flex' : 'hidden group-hover:flex'
                            }`}
                          >
                            <button
                              type="button"
                              title="React"
                              onClick={() => setReactPickerMsgId(reactPickerMsgId === m.id ? null : m.id)}
                              className="flex h-7 w-7 items-center justify-center rounded-lg text-[var(--hp-muted)] hover:bg-[var(--hp-surface-2)] hover:text-[var(--hp-text)]"
                            >
                              <SmilePlus className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              title="Reply"
                              onClick={() => setReplyingTo(m)}
                              className="flex h-7 w-7 items-center justify-center rounded-lg text-[var(--hp-muted)] hover:bg-[var(--hp-surface-2)] hover:text-[var(--hp-text)]"
                            >
                              <Reply className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              title="Copy text"
                              onClick={() => {
                                void navigator.clipboard?.writeText(m.body);
                                flashFeedback('Post copied.');
                              }}
                              className="flex h-7 w-7 items-center justify-center rounded-lg text-[var(--hp-muted)] hover:bg-[var(--hp-surface-2)] hover:text-[var(--hp-text)]"
                            >
                              <Copy className="h-3.5 w-3.5" />
                            </button>
                            {isOwn && (
                              <button
                                type="button"
                                title="Edit"
                                onClick={() => {
                                  setEditingMsgId(m.id);
                                  setEditingMsgBody(m.body);
                                }}
                                className="flex h-7 w-7 items-center justify-center rounded-lg text-[var(--hp-muted)] hover:bg-[var(--hp-surface-2)] hover:text-[var(--hp-text)]"
                              >
                                <Pencil className="h-3.5 w-3.5" />
                              </button>
                            )}
                            {canManageServer && (
                              <button
                                type="button"
                                title={m.pinned ? 'Unpin' : 'Pin'}
                                onClick={() => void handleTogglePin(m.id)}
                                className="flex h-7 w-7 items-center justify-center rounded-lg text-[var(--hp-muted)] hover:bg-[var(--hp-surface-2)] hover:text-amber-300"
                              >
                                <Pin className="h-3.5 w-3.5" />
                              </button>
                            )}
                            {canDeleteMsg && (
                              <button
                                type="button"
                                title="Delete"
                                onClick={async () => {
                                  if (!activeGroup) return;
                                  try {
                                    await apiRequest(`/api/groups/${activeGroup.id}/messages/${m.id}`, { method: 'DELETE' });
                                    setRoomMessages((prev) => prev.filter((x) => x.id !== m.id));
                                    flashFeedback('Post deleted.');
                                  } catch (err2) {
                                    setError(err2 instanceof Error ? err2.message : 'Unable to delete post.');
                                  }
                                }}
                                className="flex h-7 w-7 items-center justify-center rounded-lg text-rose-300 hover:bg-rose-500/20"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            )}
                            <button
                              type="button"
                              title="Report"
                              onClick={() =>
                                onOpenReportModal({
                                  targetType: 'message',
                                  targetId: m.id,
                                  targetLabel: `${activeGroup.name} #${activeChannel?.name || 'general'}: "${m.body.slice(0, 60)}"`,
                                })
                              }
                              className="flex h-7 w-7 items-center justify-center rounded-lg text-amber-300 hover:bg-amber-500/20"
                            >
                              <Flag className="h-3.5 w-3.5" />
                            </button>
                          </div>

                          {reactPickerMsgId === m.id && (
                            <div
                              onClick={(e) => e.stopPropagation()}
                              className="absolute right-3 top-10 z-20 flex items-center gap-1 rounded-xl border border-[var(--hp-border-strong)] bg-[var(--hp-bg-deep)] px-2 py-1.5 shadow-2xl"
                            >
                              {QUICK_EMOJIS.map((em) => (
                                <button
                                  key={em}
                                  type="button"
                                  onClick={() => void handleToggleReaction(m.id, em)}
                                  className="rounded p-1 text-base hover:bg-[var(--hp-surface-2)]"
                                >
                                  {em}
                                </button>
                              ))}
                            </div>
                          )}
                        </article>
                      );
                    })
                  )}
                </div>
              </div>

              {/* Theme-Native Composer */}
              <div className="shrink-0 border-t border-[var(--hp-border)] bg-[var(--hp-surface)] px-4 py-3 sm:px-6">
                <div className="mx-auto max-w-4xl">
                  {replyingTo && (
                    <div className="mb-1.5 flex items-center justify-between rounded-lg bg-[var(--hp-bg-deep)] px-3 py-1.5 text-xs text-[var(--hp-muted)]">
                      <span className="truncate">
                        Replying to <strong className="text-[var(--hp-text)]">@{replyingTo.senderUsername}</strong>
                      </span>
                      <button type="button" onClick={() => setReplyingTo(null)} className="hover:text-[var(--hp-text)]">
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  )}
                  <form
                    onSubmit={(e) => void handleSendRoomMessage(e)}
                    className="flex items-center gap-2 rounded-2xl border border-[var(--hp-border)] bg-[var(--hp-bg-deep)] px-3.5 py-2 focus-within:border-[var(--hp-cyan)]"
                  >
                    <input
                      type="text"
                      disabled={!activeGroup.viewerJoined}
                      value={roomMessageInput}
                      onChange={(e) => setRoomMessageInput(e.target.value)}
                      placeholder={
                        activeGroup.viewerJoined
                          ? `Share something in #${activeChannel?.name || 'general'}...`
                          : `Join ${activeGroup.name} to post`
                      }
                      aria-label="Community message"
                      className="min-w-0 flex-1 bg-transparent text-sm text-[var(--hp-text)] placeholder:text-[var(--hp-muted)] focus:outline-none disabled:opacity-50"
                    />
                    <button
                      type="submit"
                      disabled={!activeGroup.viewerJoined || sendingRoomMsg || !roomMessageInput.trim()}
                      aria-label="Send message"
                      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[var(--hp-accent)] text-[var(--hp-accent-text)] disabled:opacity-40"
                    >
                      <Send className="h-4 w-4" />
                    </button>
                  </form>
                </div>
              </div>
            </div>
          )}

          {/* === TAB 2: VOICE & VIDEO LOUNGES === */}
          {communityTab === 'voice' && (
            <div className="flex-1 overflow-y-auto p-4 sm:p-6 lg:p-8">
              <div className="mx-auto max-w-5xl space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h2 className="text-base font-bold text-[var(--hp-text)]">Live Lounges</h2>
                    <p className="text-xs text-[var(--hp-muted)]">
                      Hop into real-time audio or video hangouts with members of {activeGroup.name}.
                    </p>
                  </div>
                  {canManageServer && (
                    <button
                      type="button"
                      onClick={() => {
                        setNewChannelKind('voice');
                        setNewChannelCategory('Lounges');
                        setCreateChannelOpen(true);
                      }}
                      className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl bg-[var(--hp-accent)] px-3.5 text-xs font-bold text-[var(--hp-accent-text)]"
                    >
                      <Plus className="h-3.5 w-3.5" /> New Lounge
                    </button>
                  )}
                </div>

                {voiceRooms.length === 0 ? (
                  <div className="rounded-2xl border border-[var(--hp-border)] bg-[var(--hp-surface)] p-10 text-center text-xs text-[var(--hp-muted)]">
                    No voice lounges yet.
                  </div>
                ) : (
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    {voiceRooms.map((vr) => (
                      <div
                        key={vr.id}
                        className="flex flex-col justify-between gap-4 rounded-2xl border border-[var(--hp-border)] bg-[var(--hp-surface)] p-5"
                      >
                        <div className="flex items-start gap-3">
                          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[var(--hp-accent)]/20 text-[var(--hp-cyan)]">
                            <Volume2 className="h-6 w-6" />
                          </div>
                          <div>
                            <h3 className="text-sm font-bold text-[var(--hp-text)]">{vr.name}</h3>
                            <p className="mt-0.5 text-xs text-[var(--hp-muted)]">
                              {vr.description || 'Drop-in group voice & video lounge.'}
                            </p>
                          </div>
                        </div>
                        <div className="flex flex-wrap gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              if (!currentUser) return onRequireAuth();
                              onStartGroupCall?.({
                                roomId: `grp_${activeGroup.id}_${vr.id}`,
                                title: `${activeGroup.name} · ${vr.name}`,
                                mode: 'audio',
                              });
                            }}
                            className="inline-flex min-h-[38px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-[var(--hp-accent)] px-4 text-xs font-bold text-[var(--hp-accent-text)] hover:brightness-110"
                          >
                            <Volume2 className="h-4 w-4" /> Join Audio
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              if (!currentUser) return onRequireAuth();
                              onStartGroupCall?.({
                                roomId: `grp_${activeGroup.id}_${vr.id}`,
                                title: `${activeGroup.name} · ${vr.name}`,
                                mode: 'video',
                              });
                            }}
                            className="inline-flex min-h-[38px] flex-1 items-center justify-center gap-1.5 rounded-xl border border-[var(--hp-border-strong)] bg-[var(--hp-bg-deep)] px-4 text-xs font-bold text-[var(--hp-text)] hover:bg-[var(--hp-surface-2)]"
                          >
                            <Video className="h-4 w-4 text-[var(--hp-cyan)]" /> Join Video
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* === TAB 3: EVENTS === */}
          {communityTab === 'events' && (
            <div className="flex-1 overflow-y-auto p-4 sm:p-6 lg:p-8">
              <div className="mx-auto max-w-5xl space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h2 className="text-base font-bold text-[var(--hp-text)]">Community Events</h2>
                    <p className="text-xs text-[var(--hp-muted)]">Watch parties, creator sessions &amp; live drops.</p>
                  </div>
                  {canManageServer && (
                    <button
                      type="button"
                      onClick={() => setEventOpen((v) => !v)}
                      className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl bg-[var(--hp-accent)] px-3.5 text-xs font-bold text-[var(--hp-accent-text)]"
                    >
                      <Plus className="h-3.5 w-3.5" /> Schedule Event
                    </button>
                  )}
                </div>

                {eventOpen && (
                  <form
                    onSubmit={(e) => void handleCreateEvent(e)}
                    className="grid grid-cols-1 gap-2 rounded-2xl border border-[var(--hp-border)] bg-[var(--hp-surface)] p-4 sm:grid-cols-[1fr_1fr_auto]"
                  >
                    <input
                      required
                      value={newEventTitle}
                      onChange={(e) => setNewEventTitle(e.target.value)}
                      placeholder="Event title..."
                      className="min-h-[40px] rounded-xl border border-[var(--hp-border)] bg-[var(--hp-bg-deep)] px-3 text-xs text-[var(--hp-text)]"
                    />
                    <input
                      value={newEventDesc}
                      onChange={(e) => setNewEventDesc(e.target.value)}
                      placeholder="Details or time..."
                      className="min-h-[40px] rounded-xl border border-[var(--hp-border)] bg-[var(--hp-bg-deep)] px-3 text-xs text-[var(--hp-text)]"
                    />
                    <button
                      type="submit"
                      className="min-h-[40px] rounded-xl bg-emerald-600 px-5 text-xs font-bold text-white"
                    >
                      Publish
                    </button>
                  </form>
                )}

                {activeEvents.length === 0 ? (
                  <div className="rounded-2xl border border-[var(--hp-border)] bg-[var(--hp-surface)] p-10 text-center space-y-1">
                    <Calendar className="mx-auto h-8 w-8 text-[var(--hp-muted)]" />
                    <p className="text-sm font-semibold text-[var(--hp-text)]">No upcoming events yet</p>
                    <p className="text-xs text-[var(--hp-muted)]">Mods can schedule watch parties and creator sessions anytime.</p>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    {activeEvents.map((ev) => (
                      <div
                        key={ev.id}
                        className="flex items-center justify-between gap-3 rounded-2xl border border-[var(--hp-border)] bg-[var(--hp-surface)] p-4"
                      >
                        <div className="min-w-0">
                          <h3 className="truncate text-sm font-bold text-[var(--hp-text)]">{ev.title}</h3>
                          <p className="mt-0.5 text-xs text-[var(--hp-muted)]">{ev.description || 'Community live event'}</p>
                        </div>
                        <button
                          type="button"
                          onClick={() => onOpenLiveStream?.()}
                          className="shrink-0 inline-flex min-h-[34px] items-center gap-1.5 rounded-xl bg-[var(--hp-accent)] px-3.5 text-xs font-bold text-[var(--hp-accent-text)]"
                        >
                          <Radio className="h-3.5 w-3.5" /> Join Live
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* === TAB 4: GIVEAWAYS === */}
          {communityTab === 'giveaways' && (
            <div className="flex-1 overflow-y-auto p-4 sm:p-6 lg:p-8">
              <div className="mx-auto max-w-5xl space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h2 className="text-base font-bold text-[var(--hp-text)]">Giveaways</h2>
                    <p className="text-xs text-[var(--hp-muted)]">Member drops and prize draws inside {activeGroup.name}.</p>
                  </div>
                  {canManageServer && (
                    <button
                      type="button"
                      onClick={() => setGwFormOpen((v) => !v)}
                      className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl bg-[var(--hp-accent)] px-3.5 text-xs font-bold text-[var(--hp-accent-text)]"
                    >
                      <Plus className="h-3.5 w-3.5" /> Launch Giveaway
                    </button>
                  )}
                </div>

                {gwFormOpen && (
                  <form
                    onSubmit={(e) => void handleCreateGiveaway(e)}
                    className="grid grid-cols-1 gap-2.5 rounded-2xl border border-[var(--hp-border)] bg-[var(--hp-surface)] p-4 sm:grid-cols-2"
                  >
                    <input
                      required
                      value={gwTitle}
                      onChange={(e) => setGwTitle(e.target.value)}
                      placeholder="Giveaway title..."
                      className="min-h-[40px] rounded-xl border border-[var(--hp-border)] bg-[var(--hp-bg-deep)] px-3 text-xs text-[var(--hp-text)]"
                    />
                    <input
                      required
                      value={gwPrize}
                      onChange={(e) => setGwPrize(e.target.value)}
                      placeholder="Prize (e.g. 500 HopCoins)"
                      className="min-h-[40px] rounded-xl border border-[var(--hp-border)] bg-[var(--hp-bg-deep)] px-3 text-xs text-[var(--hp-text)]"
                    />
                    <input
                      type="number"
                      min={1}
                      max={20}
                      value={gwWinners}
                      onChange={(e) => setGwWinners(e.target.value)}
                      placeholder="Winners"
                      className="min-h-[40px] rounded-xl border border-[var(--hp-border)] bg-[var(--hp-bg-deep)] px-3 text-xs text-[var(--hp-text)]"
                    />
                    <div className="flex gap-2">
                      <input
                        type="number"
                        min={1}
                        max={720}
                        value={gwHours}
                        onChange={(e) => setGwHours(e.target.value)}
                        placeholder="Hours"
                        className="min-h-[40px] flex-1 rounded-xl border border-[var(--hp-border)] bg-[var(--hp-bg-deep)] px-3 text-xs text-[var(--hp-text)]"
                      />
                      <button
                        type="submit"
                        className="min-h-[40px] rounded-xl bg-emerald-600 px-5 text-xs font-bold text-white"
                      >
                        Start
                      </button>
                    </div>
                  </form>
                )}

                {loadingGiveaways ? (
                  <div className="flex items-center gap-2 text-xs text-[var(--hp-muted)]">
                    <Loader2 className="h-4 w-4 animate-spin" /> Loading giveaways...
                  </div>
                ) : giveaways.length === 0 ? (
                  <div className="rounded-2xl border border-[var(--hp-border)] bg-[var(--hp-surface)] p-10 text-center space-y-1">
                    <Gift className="mx-auto h-8 w-8 text-[var(--hp-muted)]" />
                    <p className="text-sm font-semibold text-[var(--hp-text)]">No active giveaways</p>
                    <p className="text-xs text-[var(--hp-muted)]">Check back soon for community drops.</p>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    {giveaways.map((gw) => {
                      const entered = Boolean(currentUser && (gw.entrantIds || []).includes(currentUser.id));
                      const drawn = gw.status === 'ended';
                      return (
                        <div
                          key={gw.id}
                          className="space-y-3 rounded-2xl border border-[var(--hp-border)] bg-[var(--hp-surface)] p-5"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <h3 className="text-sm font-bold text-[var(--hp-text)]">{gw.title}</h3>
                              <p className="mt-0.5 text-xs font-semibold text-[var(--hp-cyan)]">{gw.prize}</p>
                            </div>
                            <span className="rounded-md bg-[var(--hp-bg-deep)] px-2 py-0.5 font-mono-nums text-[10px] font-bold text-[var(--hp-muted)]">
                              {(gw.entrantIds || []).length} entries
                            </span>
                          </div>
                          {drawn && (gw.winnerUsernames || []).length > 0 && (
                            <p className="text-xs text-emerald-300 font-semibold">
                              Winners: {(gw.winnerUsernames || []).map((u) => `@${u}`).join(', ')}
                            </p>
                          )}
                          <div className="flex gap-2">
                            {!drawn && (
                              <button
                                type="button"
                                disabled={entered}
                                onClick={() => void handleEnterGiveaway(gw.id)}
                                className="min-h-[36px] flex-1 rounded-xl bg-[var(--hp-accent)] text-xs font-bold text-[var(--hp-accent-text)] disabled:opacity-50"
                              >
                                {entered ? 'Entered' : 'Enter Giveaway'}
                              </button>
                            )}
                            {canManageServer && !drawn && (
                              <button
                                type="button"
                                onClick={() => void handleDrawWinner(gw.id)}
                                className="min-h-[36px] rounded-xl border border-[var(--hp-border-strong)] bg-[var(--hp-bg-deep)] px-3.5 text-xs font-semibold text-[var(--hp-text)]"
                              >
                                Draw Winner
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* === TAB 5: MEMBERS & ROLES === */}
          {communityTab === 'members' && (
            <div className="flex-1 overflow-y-auto p-4 sm:p-6 lg:p-8">
              <div className="mx-auto max-w-5xl space-y-5">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="relative flex-1 max-w-md">
                    <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--hp-muted)]" />
                    <input
                      type="search"
                      value={memberSearch}
                      onChange={(e) => setMemberSearch(e.target.value)}
                      placeholder="Search members or roles..."
                      className="h-10 w-full rounded-full border border-[var(--hp-border)] bg-[var(--hp-surface)] pl-10 pr-4 text-xs text-[var(--hp-text)] placeholder:text-[var(--hp-muted)] focus:border-[var(--hp-cyan)] focus:outline-none"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => setRolesModalOpen(true)}
                    className="inline-flex min-h-[38px] w-fit items-center gap-1.5 rounded-xl border border-[var(--hp-border-strong)] bg-[var(--hp-surface)] px-4 text-xs font-bold text-[var(--hp-text)] hover:bg-[var(--hp-surface-2)]"
                  >
                    <Shield className="h-3.5 w-3.5 text-[var(--hp-cyan)]" />
                    <span>{canManageServer ? 'Manage Roles & Mod' : 'View Roles'}</span>
                  </button>
                </div>

                {filteredMembersByRole.length === 0 ? (
                  <p className="text-xs text-[var(--hp-muted)]">No members match that search.</p>
                ) : (
                  <div className="space-y-5">
                    {filteredMembersByRole.map(({ role, members }) => (
                      <section key={role} className="space-y-2.5">
                        <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[var(--hp-muted)]">
                          {role === 'Owner' && <Crown className="h-3.5 w-3.5 text-amber-300" />}
                          {role === 'Admin' && <Shield className="h-3.5 w-3.5 text-rose-300" />}
                          {role === 'Moderator' && <Award className="h-3.5 w-3.5 text-sky-300" />}
                          <span>
                            {role} · {members.length}
                          </span>
                        </div>
                        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                          {members.map((m) => (
                            <div
                              key={m.userId}
                              className="flex items-center justify-between gap-2 rounded-2xl border border-[var(--hp-border)] bg-[var(--hp-surface)] p-3"
                            >
                              <button
                                type="button"
                                onClick={() => onOpenCreatorProfile?.(m.userId)}
                                className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
                              >
                                <AvatarWithDecor
                                  avatarUrl={m.avatarUrl}
                                  displayName={m.displayName}
                                  username={m.username}
                                  size="xs"
                                />
                                <div className="min-w-0">
                                  <span
                                    className={`block truncate text-xs font-bold ${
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
                                  <span className="block truncate text-[11px] text-[var(--hp-muted)]">@{m.username}</span>
                                </div>
                              </button>
                              {canManageServer && m.role !== 'Owner' && (
                                <select
                                  aria-label={`Set role for ${m.username}`}
                                  value={m.role}
                                  onChange={(e) => void handleRoleChange(m.userId, e.target.value as GroupRole)}
                                  className="rounded-lg border border-[var(--hp-border)] bg-[var(--hp-bg-deep)] px-2 py-1 text-[10px] font-semibold text-[var(--hp-text)]"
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
                      </section>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* === TAB 6: PERKS & HYPE BOOST === */}
          {communityTab === 'perks' && (
            <div className="flex-1 overflow-y-auto p-4 sm:p-6 lg:p-8">
              <div className="mx-auto max-w-4xl space-y-5">
                <div className="rounded-2xl border border-[var(--hp-border)] bg-[var(--hp-surface)] p-5 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h2 className="text-base font-bold text-[var(--hp-text)]">Level {activeGroup.level} Community</h2>
                      <p className="text-xs text-[var(--hp-muted)]">{activeGroup.hypePoints} total Hype points earned</p>
                    </div>
                    <span className="inline-flex items-center gap-1 rounded-lg bg-amber-500/15 px-2.5 py-1 text-xs font-bold text-amber-300">
                      <Flame className="h-3.5 w-3.5" /> {hypeProgressPct}% to Lv.{activeGroup.level + 1}
                    </span>
                  </div>
                  <div className="h-2.5 overflow-hidden rounded-full bg-[var(--hp-bg-deep)]">
                    <div
                      className="h-full rounded-full bg-[var(--hp-accent)] transition-all"
                      style={{ width: `${hypeProgressPct}%` }}
                    />
                  </div>
                  {activeGroup.viewerJoined && (
                    <form onSubmit={(e) => void handleRedeemPromo(e)} className="flex flex-col gap-2 pt-2 sm:flex-row">
                      <input
                        type="text"
                        value={promoInput}
                        onChange={(e) => setPromoInput(e.target.value)}
                        placeholder="Have a Hype boost code? Enter it here..."
                        className="min-h-[38px] flex-1 rounded-xl border border-[var(--hp-border)] bg-[var(--hp-bg-deep)] px-3 text-xs text-[var(--hp-text)]"
                      />
                      <button
                        type="submit"
                        className="min-h-[38px] rounded-xl bg-amber-500 px-5 text-xs font-bold text-black"
                      >
                        Redeem Code
                      </button>
                    </form>
                  )}
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {PERK_TIERS.map((tier) => {
                    const unlocked = activeGroup.level >= tier.level;
                    return (
                      <div
                        key={tier.level}
                        className={`rounded-2xl border p-4 space-y-1.5 ${
                          unlocked
                            ? 'border-[var(--hp-cyan)]/45 bg-[var(--hp-surface-2)]'
                            : 'border-[var(--hp-border)] bg-[var(--hp-surface)] opacity-75'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-bold text-[var(--hp-text)]">{tier.title}</span>
                          <span
                            className={`rounded-md px-2 py-0.5 text-[10px] font-bold uppercase ${
                              unlocked ? 'bg-emerald-500/20 text-emerald-300' : 'bg-[var(--hp-bg-deep)] text-[var(--hp-muted)]'
                            }`}
                          >
                            {unlocked ? 'Unlocked' : `Lv.${tier.level}`}
                          </span>
                        </div>
                        <p className="text-xs text-[var(--hp-muted)]">{tier.perks}</p>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}
        </div>
      ) : null}

      {/* CREATE COMMUNITY MODAL */}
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
            className="w-full max-w-md space-y-4 rounded-2xl border border-[var(--hp-border-strong)] bg-[var(--hp-surface)] p-6 text-[var(--hp-text)] shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-black">Create a Community</h2>
              <button type="button" onClick={() => setCreateOpen(false)} className="text-[var(--hp-muted)] hover:text-[var(--hp-text)]">
                <X className="h-5 w-5" />
              </button>
            </div>
            <input
              required
              value={newGroupName}
              onChange={(e) => setNewGroupName(e.target.value)}
              placeholder="Community name (e.g. Midnight Editors)"
              className="min-h-[42px] w-full rounded-xl border border-[var(--hp-border)] bg-[var(--hp-bg-deep)] px-3.5 text-sm text-[var(--hp-text)]"
            />
            <div className="grid grid-cols-2 gap-2">
              <input
                value={newGroupCategory}
                onChange={(e) => setNewGroupCategory(e.target.value)}
                placeholder="Category"
                className="min-h-[42px] rounded-xl border border-[var(--hp-border)] bg-[var(--hp-bg-deep)] px-3 text-sm text-[var(--hp-text)]"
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
              placeholder="What brings people together in this community?"
              className="w-full rounded-xl border border-[var(--hp-border)] bg-[var(--hp-bg-deep)] p-3 text-sm text-[var(--hp-text)]"
            />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setCreateOpen(false)} className="min-h-[40px] rounded-xl px-4 text-xs text-[var(--hp-muted)]">
                Cancel
              </button>
              <button type="submit" className="min-h-[40px] rounded-xl bg-[var(--hp-accent)] px-5 text-xs font-bold text-[var(--hp-accent-text)]">
                Create Community
              </button>
            </div>
          </form>
        </div>
      )}

      {/* CREATE ROOM / LOUNGE MODAL */}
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
            className="w-full max-w-md space-y-4 rounded-2xl border border-[var(--hp-border-strong)] bg-[var(--hp-surface)] p-6 text-[var(--hp-text)] shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-black">Create Room or Lounge</h2>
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
                      ? 'border-[var(--hp-accent)] bg-[var(--hp-accent)]/20 text-[var(--hp-text)]'
                      : 'border-[var(--hp-border)] bg-[var(--hp-bg-deep)] text-[var(--hp-muted)]'
                  }`}
                >
                  {k === 'voice' ? 'Voice Lounge' : k}
                </button>
              ))}
            </div>
            <input
              required
              value={newChannelName}
              onChange={(e) => setNewChannelName(e.target.value)}
              placeholder="room-name"
              className="min-h-[42px] w-full rounded-xl border border-[var(--hp-border)] bg-[var(--hp-bg-deep)] px-3.5 text-sm text-[var(--hp-text)]"
            />
            <input
              value={newChannelCategory}
              onChange={(e) => setNewChannelCategory(e.target.value)}
              placeholder="Group (e.g. Rooms, Creative, Lounges)"
              className="min-h-[42px] w-full rounded-xl border border-[var(--hp-border)] bg-[var(--hp-bg-deep)] px-3.5 text-sm text-[var(--hp-text)]"
            />
            <input
              value={newChannelDesc}
              onChange={(e) => setNewChannelDesc(e.target.value)}
              placeholder="Short topic description..."
              className="min-h-[42px] w-full rounded-xl border border-[var(--hp-border)] bg-[var(--hp-bg-deep)] px-3.5 text-sm text-[var(--hp-text)]"
            />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setCreateChannelOpen(false)} className="min-h-[40px] rounded-xl px-4 text-xs text-[var(--hp-muted)]">
                Cancel
              </button>
              <button type="submit" className="min-h-[40px] rounded-xl bg-[var(--hp-accent)] px-5 text-xs font-bold text-[var(--hp-accent-text)]">
                Create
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
