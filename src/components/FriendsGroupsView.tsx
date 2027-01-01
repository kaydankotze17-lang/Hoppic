/**
 * @file src/components/FriendsGroupsView.tsx
 * @description Mutual Friends directory plus HopPic's mobile-first Communities hub:
 * - Explore discovery feed (My Communities strip, search, categories, cards).
 * - Inside a Community: compact 48px single top bar giving maximum height to chat,
 *   expandable left Channels & VC side panel (with live VC participants nested under
 *   each voice room), top-right Members button opening a right Members drawer (plus
 *   active VC roster), and clean Views for Events, Giveaways, and Perks.
 */

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Award,
  Bell,
  Calendar,
  ChevronRight,
  Copy,
  Crown,
  Flag,
  Flame,
  Gift,
  Hash,
  Loader2,
  Lock,
  Megaphone,
  MicOff,
  PanelLeft,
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
import {
  COMMUNITY_SLASH_COMMANDS,
  evaluateMemberPermission,
  executeSlashCommand,
} from '../shared/communityCommands';
import { AvatarWithDecor } from './AvatarWithDecor';
import { ChatMarkdown } from './ChatMarkdown';
import { CommunityHubDrawer } from './CommunityHubDrawer';
import { ServerRolesModal } from './ServerRolesModal';
import { SharedVideoCard } from './SharedVideoCard';
import { VoiceMessageBubble, VoiceMessageRecorder } from './VoiceMessageWidgets';
import { CustomSelect } from './ui/CustomSelect';
import { SwipeableRow } from './ui/SwipeableRow';
import { triggerHaptic, useHorizontalSwipe } from '../hooks/useSwipeGesture';
import { isLeftEdgeTouch, isRightEdgeTouch } from '../shared/gestures';
import { getGroupHypeProgress } from '../shared/security';

interface RoomMemberSummary {
  userId: string;
  username: string;
  displayName: string;
  avatarUrl: string;
  role: GroupRole;
  customRoleIds?: string[];
  mutedUntil?: string | null;
}

interface VoiceParticipant {
  userId: string;
  username: string;
  displayName: string;
  avatarUrl: string;
  muted?: boolean;
  cameraOn?: boolean;
}

type CommunityStage = 'chat' | 'voice' | 'events' | 'giveaways' | 'perks';

interface FriendsGroupsViewProps {
  currentUser: PrivateAccountDetails | null;
  mode?: 'friends' | 'communities' | 'all';
  onRequireAuth: () => void;
  onOpenCreatorProfile?: (userId: string) => void;
  onOpenDirectChat?: (target: { userId: string; username: string; displayName: string }) => void;
  onOpenLiveStream?: (streamId?: string) => void;
  onOpenVideoInFeed?: (videoId: string) => void;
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
  { id: 'voice-lounge', name: 'voice-lounge', category: 'Voice Lounges', kind: 'voice', description: 'Drop-in voice & video hangouts' },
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
    'from-indigo-500/85 via-sky-500/65 to-purple-600/85',
    'from-sky-500/85 via-cyan-500/65 to-blue-600/85',
    'from-emerald-500/85 via-teal-500/65 to-cyan-600/85',
    'from-rose-500/85 via-pink-500/65 to-orange-500/85',
    'from-amber-500/85 via-orange-500/65 to-rose-600/85',
    'from-violet-500/85 via-fuchsia-500/65 to-pink-600/85',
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

function makeVoiceRoomId(groupId: string, channelId: string): string {
  return `grp_${groupId}_${channelId}`;
}

export const FriendsGroupsView: React.FC<FriendsGroupsViewProps> = ({
  currentUser,
  mode = 'all',
  onRequireAuth,
  onOpenCreatorProfile,
  onOpenDirectChat,
  onOpenLiveStream,
  onOpenVideoInFeed,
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

  // Communities state
  const [groups, setGroups] = useState<CommunityGroupRecord[]>([]);
  const [events, setEvents] = useState<GroupEventRecord[]>([]);
  const [selectedGroupId, setSelectedGroupId] = useState<string | null>(null);
  const [serverView, setServerView] = useState<'discover' | 'community'>('discover');
  const [stage, setStage] = useState<CommunityStage>('chat');
  const [activeChannelId, setActiveChannelId] = useState<string>('general');

  // Expandable side panels: mobile starts closed for maximum chat space; desktop expands smoothly
  const [channelsOpenMobile, setChannelsOpenMobile] = useState(false);
  const [channelsOpenDesktop, setChannelsOpenDesktop] = useState(true);
  const [membersOpen, setMembersOpen] = useState(false);

  // Live Voice Channel participants keyed by voice roomId (`grp_${groupId}_${channelId}`)
  const [voiceParticipantsByRoom, setVoiceParticipantsByRoom] = useState<Record<string, VoiceParticipant[]>>({});

  // Mobile swipe gestures: edge swipe right opens Channels, edge swipe left opens Members
  const workspaceSwipe = useHorizontalSwipe({
    minDistance: 64,
    minFlickDistance: 36,
    minVelocity: 0.42,
    canStart: (startX) => {
      if (typeof window === 'undefined' || window.innerWidth >= 768) return false;
      if (channelsOpenMobile || membersOpen) return false;
      return isLeftEdgeTouch(startX, 44) || isRightEdgeTouch(startX, window.innerWidth, 44);
    },
    onSwipeRight: () => setChannelsOpenMobile(true),
    onSwipeLeft: () => setMembersOpen(true),
  });
  const channelsDrawerSwipe = useHorizontalSwipe({
    minDistance: 56,
    minFlickDistance: 32,
    minVelocity: 0.4,
    disabled: !channelsOpenMobile,
    onSwipeLeft: () => setChannelsOpenMobile(false),
  });
  const membersDrawerSwipe = useHorizontalSwipe({
    minDistance: 56,
    minFlickDistance: 32,
    minVelocity: 0.4,
    disabled: !membersOpen,
    onSwipeRight: () => setMembersOpen(false),
  });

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
  const [slashNotice, setSlashNotice] = useState<string | null>(null);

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

  const textRooms = useMemo(() => serverChannels.filter((c) => c.kind !== 'voice'), [serverChannels]);
  const voiceRooms = useMemo(() => serverChannels.filter((c) => c.kind === 'voice'), [serverChannels]);

  const activeChannel =
    serverChannels.find((c) => c.id === activeChannelId) ||
    textRooms.find((c) => c.id === 'general') ||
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

  const pinnedMessages = useMemo(() => channelMessages.filter((m) => m.pinned), [channelMessages]);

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

  const myMemberRecord = useMemo(
    () => (currentUser ? roomMembers.find((m) => m.userId === currentUser.id) || null : null),
    [roomMembers, currentUser?.id],
  );

  const canSendVoice = useMemo(() => {
    if (!activeGroup?.viewerJoined || !activeGroup.viewerRole) return false;
    return evaluateMemberPermission(
      activeGroup.viewerRole,
      activeGroup.customRoles,
      myMemberRecord?.customRoleIds,
      'send_voice_messages',
    );
  }, [activeGroup?.viewerJoined, activeGroup?.viewerRole, activeGroup?.customRoles, myMemberRecord?.customRoleIds]);

  const composerAutocomplete = useMemo(() => {
    const val = roomMessageInput;
    if (!val) return null;
    if (val.startsWith('/') && !val.includes(' ')) {
      const q = val.slice(1).toLowerCase();
      const items = COMMUNITY_SLASH_COMMANDS.filter((c) => c.name.includes(q) || c.description.toLowerCase().includes(q)).slice(0, 6);
      return items.length > 0 ? { kind: 'slash' as const, items } : null;
    }
    const mentionMatch = val.match(/(?:^|\s)@([a-zA-Z0-9_.-]{0,20})$/);
    if (mentionMatch) {
      const q = mentionMatch[1].toLowerCase();
      const special = [
        { username: 'everyone', label: '@everyone', desc: 'Notify all members' },
        { username: 'here', label: '@here', desc: 'Notify active members' },
      ].filter((s) => s.username.startsWith(q));
      const people = roomMembers
        .filter((m) => !q || m.username.toLowerCase().includes(q) || m.displayName.toLowerCase().includes(q))
        .slice(0, 5)
        .map((m) => ({ username: m.username, label: `@${m.username}`, desc: m.displayName }));
      const items = [...special, ...people].slice(0, 6);
      return items.length > 0 ? { kind: 'mention' as const, queryLen: mentionMatch[1].length + 1, items } : null;
    }
    const chanMatch = val.match(/(?:^|\s)#([a-zA-Z0-9_-]{0,24})$/);
    if (chanMatch) {
      const q = chanMatch[1].toLowerCase();
      const items = serverChannels
        .filter((c) => !q || c.name.toLowerCase().includes(q))
        .slice(0, 6)
        .map((c) => ({ name: c.name, label: `#${c.name}`, desc: c.kind }));
      return items.length > 0 ? { kind: 'channel' as const, queryLen: chanMatch[1].length + 1, items } : null;
    }
    return null;
  }, [roomMessageInput, roomMembers, serverChannels]);

  const joinedGroups = useMemo(() => groups.filter((g) => g.viewerJoined), [groups]);

  // Aggregate active VC participants for this community
  const activeCommunityVcEntries = useMemo(() => {
    if (!activeGroup) return [] as Array<{ channel: CommunityChannelRecord; participants: VoiceParticipant[] }>;
    return voiceRooms
      .map((ch) => ({
        channel: ch,
        participants: voiceParticipantsByRoom[makeVoiceRoomId(activeGroup.id, ch.id)] || [],
      }))
      .filter((entry) => entry.participants.length > 0);
  }, [activeGroup, voiceRooms, voiceParticipantsByRoom]);

  const totalInVc = useMemo(
    () => activeCommunityVcEntries.reduce((sum, entry) => sum + entry.participants.length, 0),
    [activeCommunityVcEntries],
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

  // Load real live VC participant lists for each voice channel in the active community
  const loadVoiceParticipants = useCallback(
    async (groupId: string, rooms: CommunityChannelRecord[]) => {
      if (!currentUser || rooms.length === 0) return;
      const results = await Promise.all(
        rooms.map(async (vr) => {
          const roomId = makeVoiceRoomId(groupId, vr.id);
          try {
            const res = await apiRequest<{ roomId: string; participants: VoiceParticipant[] }>(
              `/api/calls/rooms/${encodeURIComponent(roomId)}`,
            );
            return [roomId, Array.isArray(res.participants) ? res.participants : ([] as VoiceParticipant[])] as [string, VoiceParticipant[]];
          } catch {
            return [roomId, [] as VoiceParticipant[]] as [string, VoiceParticipant[]];
          }
        }),
      );
      setVoiceParticipantsByRoom((prev) => {
        const next: Record<string, VoiceParticipant[]> = { ...prev };
        for (const [rid, list] of results) next[rid] = list;
        return next;
      });
    },
    [currentUser?.id],
  );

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
    if (sectionTab === 'communities' && serverView === 'community' && activeGroup?.id && currentUser) {
      void loadVoiceParticipants(activeGroup.id, voiceRooms);
    }
  }, [sectionTab, serverView, activeGroup?.id, voiceRooms, currentUser?.id, loadVoiceParticipants]);

  useEffect(() => {
    if (sectionTab === 'communities' && serverView === 'community' && stage === 'giveaways' && activeGroup?.id) {
      void loadGiveaways(activeGroup.id);
    }
  }, [sectionTab, serverView, stage, activeGroup?.id, loadGiveaways]);

  // Real-time SSE listener: room messages + live voice channel participants!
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
        if (evt.type === 'voice_room_update' && typeof evt.payload?.roomId === 'string') {
          const roomId = evt.payload.roomId;
          const participants = Array.isArray(evt.payload.participants)
            ? (evt.payload.participants as VoiceParticipant[])
            : [];
          setVoiceParticipantsByRoom((prev) => ({ ...prev, [roomId]: participants }));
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
    setStage('chat');
    setActiveChannelId('general');
    setChannelsOpenMobile(false);
    setMembersOpen(false);
    setReplyingTo(null);
    setMsgSearchQuery('');
    setMsgSearchOpen(false);
    setShowPinnedDrawer(false);
  }

  function selectRoom(ch: CommunityChannelRecord) {
    setActiveChannelId(ch.id);
    setStage(ch.kind === 'voice' ? 'voice' : 'chat');
    setChannelsOpenMobile(false);
    setReplyingTo(null);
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
      selectRoom(res.channel);
      setNewChannelName('');
      setNewChannelDesc('');
      setCreateChannelOpen(false);
      flashFeedback(`Created ${res.channel.kind === 'voice' ? 'voice channel' : 'room'} "${res.channel.name}".`);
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
    const raw = roomMessageInput.trim();
    if (!raw || sendingRoomMsg) return;

    const cmdResult = executeSlashCommand(raw);
    if (cmdResult.kind === 'local_notice') {
      setSlashNotice(cmdResult.text);
      setRoomMessageInput('');
      return;
    }

    setSlashNotice(null);
    setSendingRoomMsg(true);
    setError(null);
    try {
      const payload =
        cmdResult.kind === 'poll'
          ? {
              messageType: 'poll',
              body: `Poll: ${cmdResult.question}`,
              pollQuestion: cmdResult.question,
              pollOptions: cmdResult.options,
              channelId: activeChannel.id,
              replyToId: replyingTo?.id || null,
            }
          : {
              body: cmdResult.kind === 'text' ? cmdResult.body : raw,
              channelId: activeChannel.id,
              replyToId: replyingTo?.id || null,
            };
      const res = await apiRequest<{ message: CommunityRoomMessageRecord }>(
        `/api/groups/${encodeURIComponent(activeGroup.id)}/messages`,
        {
          method: 'POST',
          body: JSON.stringify(payload),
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

  async function handleSendRoomVoice(audioUrl: string, durationSec: number) {
    if (!activeGroup || !activeChannel || !currentUser) return;
    setError(null);
    try {
      const res = await apiRequest<{ message: CommunityRoomMessageRecord }>(
        `/api/groups/${encodeURIComponent(activeGroup.id)}/messages`,
        {
          method: 'POST',
          body: JSON.stringify({
            channelId: activeChannel.id,
            messageType: 'voice',
            audioUrl,
            audioDurationSec: durationSec,
            body: '',
            replyToId: replyingTo?.id || null,
          }),
        },
      );
      setRoomMessages((prev) => (prev.some((m) => m.id === res.message.id) ? prev : [...prev, res.message]));
      setReplyingTo(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to send voice message.');
    }
  }

  async function handleVotePoll(msgId: string, optionId: string) {
    if (!activeGroup || !currentUser) {
      onRequireAuth();
      return;
    }
    try {
      const res = await apiRequest<{ message: CommunityRoomMessageRecord }>(
        `/api/groups/${encodeURIComponent(activeGroup.id)}/messages/${encodeURIComponent(msgId)}/vote`,
        {
          method: 'POST',
          body: JSON.stringify({ optionId }),
        },
      );
      setRoomMessages((prev) => prev.map((m) => (m.id === msgId ? { ...m, ...res.message } : m)));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to record vote.');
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
      const prevLevel = activeGroup.level || 0;
      const prevHype = activeGroup.hypePoints || 0;
      const res = await apiRequest<{ group: CommunityGroupRecord }>(`/api/groups/${activeGroup.id}/hype-redeem`, {
        method: 'POST',
        body: JSON.stringify({ code: promoInput.trim() }),
      });
      setPromoInput('');
      if (res?.group) {
        const updated = res.group;
        setGroups((prev) =>
          prev.map((g) =>
            g.id === updated.id
              ? { ...g, hypePoints: updated.hypePoints, level: updated.level }
              : g,
          ),
        );
        const gained = Math.max(0, (updated.hypePoints || 0) - prevHype);
        const levelMsg =
          (updated.level || 0) > prevLevel
            ? ` Leveled up to Level ${updated.level}!`
            : ` (Level ${updated.level || 0})`;
        flashFeedback(`+${gained} Hype added!${levelMsg}`);
      } else {
        flashFeedback('Hype code redeemed! Community boosted.');
      }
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

  const hypeProgress = activeGroup ? getGroupHypeProgress(activeGroup.hypePoints || 0) : null;
  const hypeProgressPct = hypeProgress?.progressPct ?? 0;

  const activeVoiceParticipants =
    activeGroup && activeChannel?.kind === 'voice'
      ? voiceParticipantsByRoom[makeVoiceRoomId(activeGroup.id, activeChannel.id)] || []
      : [];

  // Shared content for the expandable left Channels & VC Panel
  const renderChannelsPanelContent = (isMobileDrawer: boolean) => {
    if (!activeGroup) return null;
    return (
      <div className="flex h-full flex-col bg-[var(--hp-surface)] text-[var(--hp-text)]">
        {/* Compact Community Banner Header inside panel */}
        <div className={`relative shrink-0 h-20 overflow-hidden bg-gradient-to-br ${communityGradient(activeGroup.id)}`}>
          {(activeGroup.bannerUrl || activeGroup.coverUrl) && (
            <img
              src={activeGroup.bannerUrl || activeGroup.coverUrl}
              alt={activeGroup.name}
              className="h-full w-full object-cover"
            />
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-[var(--hp-surface)] via-[var(--hp-surface)]/35 to-black/30" />
          <div className="absolute inset-x-2 top-2 flex items-center justify-between">
            <button
              type="button"
              onClick={() => {
                setChannelsOpenMobile(false);
                setServerView('discover');
              }}
              className="inline-flex h-7 items-center gap-1 rounded-lg bg-black/55 px-2 text-[11px] font-semibold text-white backdrop-blur-sm hover:bg-black/75"
            >
              <ArrowLeft className="h-3 w-3" />
              <span>All</span>
            </button>
            {isMobileDrawer && (
              <button
                type="button"
                aria-label="Close channels panel"
                onClick={() => setChannelsOpenMobile(false)}
                className="flex h-7 w-7 items-center justify-center rounded-lg bg-black/55 text-white backdrop-blur-sm"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>
          <div className="absolute inset-x-3 bottom-2 flex items-center justify-between gap-2">
            <h2 className="truncate text-sm font-black tracking-tight text-white drop-shadow">
              {activeGroup.name}
            </h2>
            <span className="shrink-0 rounded bg-black/55 px-1.5 py-0.5 font-mono-nums text-[10px] font-bold text-white">
              Lv.{activeGroup.level}
            </span>
          </div>
        </div>

        {/* Quick Join / Invite / Settings row */}
        <div className="flex shrink-0 items-center gap-1.5 border-b border-[var(--hp-border)] px-3 py-2">
          <button
            type="button"
            onClick={() => void handleJoinToggle(activeGroup.id)}
            className={`min-h-[30px] flex-1 rounded-lg px-2.5 text-[11px] font-bold transition ${
              activeGroup.viewerJoined
                ? 'bg-[var(--hp-bg-deep)] text-[var(--hp-text)] hover:bg-rose-500/15 hover:text-rose-200'
                : 'bg-[var(--hp-accent)] text-[var(--hp-accent-text)] hover:brightness-110'
            }`}
          >
            {activeGroup.viewerJoined ? 'Joined' : 'Join'}
          </button>
          <button
            type="button"
            title="Invite People"
            onClick={() => {
              setInviteOpen((v) => !v);
              setChannelsOpenMobile(false);
            }}
            className="flex h-[30px] w-[30px] shrink-0 items-center justify-center rounded-lg bg-[var(--hp-bg-deep)] text-[var(--hp-muted)] hover:text-[var(--hp-text)]"
          >
            <UserPlus className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            title="Community Settings"
            onClick={() => {
              setHubDrawerTab('settings');
              setChannelsOpenMobile(false);
            }}
            className="flex h-[30px] w-[30px] shrink-0 items-center justify-center rounded-lg bg-[var(--hp-bg-deep)] text-[var(--hp-muted)] hover:text-[var(--hp-text)]"
          >
            <Settings className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            title="Report Community"
            onClick={() => {
              setChannelsOpenMobile(false);
              onOpenReportModal({
                targetType: 'group',
                targetId: activeGroup.id,
                targetLabel: activeGroup.name,
              });
            }}
            className="flex h-[30px] w-[30px] shrink-0 items-center justify-center rounded-lg bg-[var(--hp-bg-deep)] text-[var(--hp-muted)] hover:text-rose-300"
          >
            <Flag className="h-3.5 w-3.5" />
          </button>
        </div>

        {/* Scrollable Channels, Live VC Rosters & Community Extras */}
        <div className="flex-1 overflow-y-auto px-2 py-2.5 space-y-4">
          {/* Text Rooms */}
          <div className="space-y-0.5">
            <div className="flex items-center justify-between px-2 pb-1 text-[10px] font-bold uppercase tracking-wider text-[var(--hp-muted)]">
              <span>Channels</span>
              {canManageServer && (
                <button
                  type="button"
                  title="Create Room"
                  onClick={() => {
                    setNewChannelKind('text');
                    setNewChannelCategory('Rooms');
                    setCreateChannelOpen(true);
                  }}
                  className="hover:text-[var(--hp-text)]"
                >
                  <Plus className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
            {textRooms.map((ch) => {
              const active = stage === 'chat' && activeChannel?.id === ch.id;
              const Icon = ch.kind === 'announcement' ? Megaphone : ch.kind === 'showcase' ? Sparkles : Hash;
              return (
                <button
                  key={ch.id}
                  type="button"
                  onClick={() => selectRoom(ch)}
                  className={`flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-[13px] font-medium transition ${
                    active
                      ? 'bg-[var(--hp-accent)]/18 text-[var(--hp-text)] font-bold'
                      : 'text-[var(--hp-muted)] hover:bg-[var(--hp-surface-2)] hover:text-[var(--hp-text)]'
                  }`}
                >
                  <Icon className={`h-4 w-4 shrink-0 ${active ? 'text-[var(--hp-cyan)]' : 'opacity-75'}`} />
                  <span className="truncate">{ch.name}</span>
                </button>
              );
            })}
          </div>

          {/* Voice Channels + Live VC Participants nested right underneath! */}
          <div className="space-y-1">
            <div className="flex items-center justify-between px-2 pb-0.5 text-[10px] font-bold uppercase tracking-wider text-[var(--hp-muted)]">
              <span>Voice Channels</span>
              {canManageServer && (
                <button
                  type="button"
                  title="Create Voice Channel"
                  onClick={() => {
                    setNewChannelKind('voice');
                    setNewChannelCategory('Voice Lounges');
                    setCreateChannelOpen(true);
                  }}
                  className="hover:text-[var(--hp-text)]"
                >
                  <Plus className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            {voiceRooms.length === 0 ? (
              <p className="px-2.5 py-1 text-[11px] text-[var(--hp-muted)]">No voice channels yet.</p>
            ) : (
              voiceRooms.map((vr) => {
                const roomId = makeVoiceRoomId(activeGroup.id, vr.id);
                const participants = voiceParticipantsByRoom[roomId] || [];
                const active = stage === 'voice' && activeChannel?.id === vr.id;
                return (
                  <div key={vr.id} className="space-y-0.5">
                    <button
                      type="button"
                      onClick={() => selectRoom(vr)}
                      className={`flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-[13px] font-medium transition ${
                        active
                          ? 'bg-emerald-500/15 text-[var(--hp-text)] font-bold'
                          : 'text-[var(--hp-muted)] hover:bg-[var(--hp-surface-2)] hover:text-[var(--hp-text)]'
                      }`}
                    >
                      <span className="flex min-w-0 items-center gap-2">
                        <Volume2
                          className={`h-4 w-4 shrink-0 ${
                            participants.length > 0 ? 'text-emerald-400' : active ? 'text-emerald-300' : 'opacity-75'
                          }`}
                        />
                        <span className="truncate">{vr.name}</span>
                      </span>
                      {participants.length > 0 && (
                        <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-emerald-500/20 px-1.5 py-0.5 font-mono-nums text-[10px] font-bold text-emerald-300">
                          <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse" />
                          {participants.length}
                        </span>
                      )}
                    </button>

                    {/* Who is currently in this VC (Discord-style nested roster) */}
                    {participants.length > 0 && (
                      <div className="ml-6 space-y-1 border-l border-emerald-500/30 pl-2.5 py-0.5">
                        {participants.map((p) => (
                          <div key={p.userId} className="flex items-center justify-between gap-1.5 py-0.5">
                            <button
                              type="button"
                              onClick={() => onOpenCreatorProfile?.(p.userId)}
                              className="flex min-w-0 flex-1 items-center gap-2 text-left"
                            >
                              <AvatarWithDecor
                                avatarUrl={p.avatarUrl}
                                displayName={p.displayName}
                                username={p.username}
                                size="xs"
                              />
                              <span className="truncate text-[11px] font-medium text-[var(--hp-text)]">
                                {p.displayName || p.username}
                              </span>
                            </button>
                            <div className="flex shrink-0 items-center gap-1 text-[var(--hp-muted)]">
                              {p.cameraOn && <Video className="h-3 w-3 text-emerald-400" />}
                              {p.muted && <MicOff className="h-3 w-3 text-rose-400" />}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>

          {/* Community Sections (Events, Giveaways, Perks) */}
          <div className="space-y-0.5 border-t border-[var(--hp-border)] pt-3">
            <div className="px-2 pb-1 text-[10px] font-bold uppercase tracking-wider text-[var(--hp-muted)]">
              Community
            </div>
            {(
              [
                { id: 'events' as CommunityStage, label: 'Events', icon: Calendar, badge: activeEvents.length },
                { id: 'giveaways' as CommunityStage, label: 'Giveaways', icon: Gift, badge: 0 },
                { id: 'perks' as CommunityStage, label: 'Perks & Hype', icon: Sparkles, badge: 0 },
              ]
            ).map((item) => {
              const Icon = item.icon;
              const active = stage === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setStage(item.id);
                    setChannelsOpenMobile(false);
                  }}
                  className={`flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-left text-[13px] font-medium transition ${
                    active
                      ? 'bg-[var(--hp-accent)]/18 text-[var(--hp-text)] font-bold'
                      : 'text-[var(--hp-muted)] hover:bg-[var(--hp-surface-2)] hover:text-[var(--hp-text)]'
                  }`}
                >
                  <span className="flex items-center gap-2">
                    <Icon className={`h-4 w-4 shrink-0 ${active ? 'text-[var(--hp-cyan)]' : 'opacity-75'}`} />
                    <span>{item.label}</span>
                  </span>
                  {item.badge > 0 && (
                    <span className="font-mono-nums text-[10px] font-bold text-[var(--hp-cyan)]">{item.badge}</span>
                  )}
                </button>
              );
            })}
            <button
              type="button"
              onClick={() => {
                setChannelsOpenMobile(false);
                setRolesModalOpen(true);
              }}
              className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-[13px] font-medium text-[var(--hp-muted)] hover:bg-[var(--hp-surface-2)] hover:text-[var(--hp-text)]"
            >
              <Shield className="h-4 w-4 shrink-0 opacity-75" />
              <span>Roles &amp; Mod</span>
            </button>
          </div>
        </div>
      </div>
    );
  };

  // Shared content for the top-right Members Panel / Drawer
  const renderMembersPanelContent = () => {
    if (!activeGroup) return null;
    return (
      <div className="flex h-full flex-col bg-[var(--hp-surface)] text-[var(--hp-text)]">
        <div className="flex h-12 shrink-0 items-center justify-between border-b border-[var(--hp-border)] px-3.5">
          <div className="flex items-center gap-2">
            <Users className="h-4 w-4 text-[var(--hp-cyan)]" />
            <span className="text-xs font-bold">
              Members ({roomMembers.length || activeGroup.memberCount})
            </span>
          </div>
          <button
            type="button"
            aria-label="Close members panel"
            onClick={() => setMembersOpen(false)}
            className="flex h-7 w-7 items-center justify-center rounded-lg text-[var(--hp-muted)] hover:bg-[var(--hp-surface-2)] hover:text-[var(--hp-text)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="shrink-0 border-b border-[var(--hp-border)] p-2.5">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--hp-muted)]" />
            <input
              type="search"
              value={memberSearch}
              onChange={(e) => setMemberSearch(e.target.value)}
              placeholder="Search members..."
              className="h-8 w-full rounded-full border border-[var(--hp-border)] bg-[var(--hp-bg-deep)] pl-8 pr-3 text-xs text-[var(--hp-text)] placeholder:text-[var(--hp-muted)] focus:border-[var(--hp-cyan)] focus:outline-none"
            />
          </div>
        </div>

        <div className="flex-1 overflow-y-auto px-3 py-3 space-y-4">
          {/* Currently in Voice right at top of Members panel */}
          {activeCommunityVcEntries.length > 0 && (
            <section className="space-y-1.5 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-2.5">
              <div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-emerald-300">
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
                  In Voice · {totalInVc}
                </span>
              </div>
              {activeCommunityVcEntries.map(({ channel, participants }) => (
                <div key={`vc-mem-${channel.id}`} className="space-y-1 pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      setMembersOpen(false);
                      selectRoom(channel);
                    }}
                    className="flex w-full items-center justify-between text-[11px] font-semibold text-emerald-200 hover:underline"
                  >
                    <span className="inline-flex items-center gap-1 truncate">
                      <Volume2 className="h-3 w-3 shrink-0" />
                      {channel.name}
                    </span>
                    <ChevronRight className="h-3 w-3 shrink-0" />
                  </button>
                  {participants.map((p) => (
                    <div key={`vc-p-${p.userId}`} className="flex items-center justify-between gap-2 pl-1">
                      <button
                        type="button"
                        onClick={() => onOpenCreatorProfile?.(p.userId)}
                        className="flex min-w-0 flex-1 items-center gap-2 text-left"
                      >
                        <AvatarWithDecor
                          avatarUrl={p.avatarUrl}
                          displayName={p.displayName}
                          username={p.username}
                          size="xs"
                        />
                        <span className="truncate text-xs font-medium text-[var(--hp-text)]">
                          {p.displayName || p.username}
                        </span>
                      </button>
                      <div className="flex shrink-0 items-center gap-1">
                        {p.cameraOn && <Video className="h-3 w-3 text-emerald-400" />}
                        {p.muted && <MicOff className="h-3 w-3 text-rose-400" />}
                      </div>
                    </div>
                  ))}
                </div>
              ))}
            </section>
          )}

          {filteredMembersByRole.length === 0 ? (
            <p className="px-1 text-xs text-[var(--hp-muted)]">No members match.</p>
          ) : (
            filteredMembersByRole.map(({ role, members }) => (
              <section key={role} className="space-y-1.5">
                <div className="flex items-center gap-1.5 px-1 text-[10px] font-bold uppercase tracking-wider text-[var(--hp-muted)]">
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
                    className="flex items-center justify-between gap-2 rounded-xl px-1.5 py-1.5 hover:bg-[var(--hp-surface-2)]"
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
                        <span className="block truncate text-[10px] text-[var(--hp-muted)]">@{m.username}</span>
                      </div>
                    </button>
                    {canManageServer && m.role !== 'Owner' && (
                      <select
                        aria-label={`Set role for ${m.username}`}
                        value={m.role}
                        onChange={(e) => void handleRoleChange(m.userId, e.target.value as GroupRole)}
                        className="rounded-lg border border-[var(--hp-border)] bg-[var(--hp-bg-deep)] px-1.5 py-1 text-[10px] text-[var(--hp-text)]"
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
              </section>
            ))
          )}
        </div>

        <div className="shrink-0 border-t border-[var(--hp-border)] p-2.5">
          <button
            type="button"
            onClick={() => {
              setMembersOpen(false);
              setRolesModalOpen(true);
            }}
            className="flex min-h-[36px] w-full items-center justify-center gap-1.5 rounded-xl border border-[var(--hp-border-strong)] bg-[var(--hp-bg-deep)] text-xs font-bold text-[var(--hp-text)] hover:bg-[var(--hp-surface-2)]"
          >
            <Shield className="h-3.5 w-3.5 text-[var(--hp-cyan)]" />
            <span>{canManageServer ? 'Manage Roles & Mod' : 'View Roles'}</span>
          </button>
        </div>
      </div>
    );
  };

  return (
    <div className="hp-below-nav flex flex-col bg-[var(--hp-bg)] text-[var(--hp-text)] overflow-hidden">
      {/* Compact top switcher in combined mode OR transient feedback toast bar */}
      {(mode === 'all' || feedback || error) && (
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-[var(--hp-border)] bg-[var(--hp-surface)] px-3 py-1.5 sm:px-4">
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
                  <span className="absolute inset-x-0 -bottom-1.5 h-0.5 rounded-full bg-[var(--hp-accent)]" />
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
                  <span className="absolute inset-x-0 -bottom-1.5 h-0.5 rounded-full bg-[var(--hp-accent)]" />
                )}
              </button>
            </div>
          ) : (
            <div />
          )}

          {feedback && (
            <div className="rounded-lg bg-emerald-500/20 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-200">
              {feedback}
            </div>
          )}
          {error && (
            <div className="flex items-center gap-1 rounded-lg bg-rose-500/20 px-2.5 py-0.5 text-[11px] font-semibold text-rose-200">
              <ShieldAlert className="h-3 w-3 shrink-0" />
              <span className="truncate max-w-[240px]">{error}</span>
            </div>
          )}
        </div>
      )}

      {/* === MUTUAL FRIENDS TAB === */}
      {sectionTab === 'mutual' ? (
        <div className="flex-1 overflow-y-auto px-4 py-5 pb-20 lg:px-8">
          <div className="mx-auto max-w-5xl space-y-4">
            {!currentUser ? (
              <div className="rounded-2xl border border-[var(--hp-border)] bg-[var(--hp-surface)] p-8 text-center">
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
                    className="min-h-[40px] w-full rounded-full border border-[var(--hp-border)] bg-[var(--hp-surface)] pl-10 pr-4 text-sm text-[var(--hp-text)] placeholder:text-[var(--hp-muted)] focus:border-[var(--hp-cyan)] focus:outline-none"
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
        /* === COMMUNITIES EXPLORE HUB (compact mobile-first) === */
        <div className="flex-1 overflow-y-auto bg-[var(--hp-bg)] pb-6">
          <div className="mx-auto max-w-6xl px-4 py-4 sm:px-6 lg:px-8 space-y-4">
            <header className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <h1 className="text-xl font-black tracking-tight text-[var(--hp-text)] sm:text-2xl">
                  Communities
                </h1>
                <p className="truncate text-xs text-[var(--hp-muted)]">
                  Topic chat rooms, live voice channels, events &amp; giveaways.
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
                className="inline-flex min-h-[38px] shrink-0 items-center gap-1.5 rounded-xl bg-[var(--hp-accent)] px-3.5 text-xs font-bold text-[var(--hp-accent-text)] hover:brightness-110"
              >
                <Plus className="h-4 w-4" />
                <span className="hidden sm:inline">Create Community</span>
                <span className="sm:hidden">New</span>
              </button>
            </header>

            {joinedGroups.length > 0 && (
              <div className="flex gap-2.5 overflow-x-auto no-scrollbar pb-0.5">
                {joinedGroups.map((g) => (
                  <button
                    key={`mine-${g.id}`}
                    type="button"
                    onClick={() => openCommunity(g.id)}
                    className="flex shrink-0 items-center gap-2.5 rounded-xl border border-[var(--hp-border)] bg-[var(--hp-surface)] py-2 pl-2 pr-3.5 text-left transition hover:border-[var(--hp-accent)]/70"
                  >
                    <div
                      className={`flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-gradient-to-br text-xs font-black text-white ${communityGradient(g.id)}`}
                    >
                      {g.coverUrl || g.bannerUrl ? (
                        <img src={g.coverUrl || g.bannerUrl} alt={g.name} className="h-full w-full object-cover" />
                      ) : (
                        getInitials(g.name)
                      )}
                    </div>
                    <div className="min-w-0">
                      <div className="max-w-[140px] truncate text-xs font-bold text-[var(--hp-text)]">{g.name}</div>
                      <div className="text-[10px] text-[var(--hp-muted)]">{g.memberCount} members</div>
                    </div>
                  </button>
                ))}
              </div>
            )}

            <div className="space-y-2.5 border-b border-[var(--hp-border)] pb-2.5">
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                <div className="relative flex-1 max-w-md">
                  <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--hp-muted)]" />
                  <input
                    type="search"
                    value={communitySearch}
                    onChange={(e) => setCommunitySearch(e.target.value)}
                    placeholder="Search communities..."
                    className="h-9 w-full rounded-full border border-[var(--hp-border)] bg-[var(--hp-surface)] pl-10 pr-4 text-xs text-[var(--hp-text)] placeholder:text-[var(--hp-muted)] focus:border-[var(--hp-cyan)] focus:outline-none"
                  />
                </div>
                <div className="flex gap-1 self-start rounded-xl bg-[var(--hp-surface)] p-1">
                  {(['recommended', 'popular', 'new'] as const).map((t) => (
                    <button
                      key={t}
                      type="button"
                      onClick={() => setFilter(t)}
                      className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold capitalize transition ${
                        filter === t ? 'bg-[var(--hp-surface-2)] text-[var(--hp-text)]' : 'text-[var(--hp-muted)]'
                      }`}
                    >
                      {t}
                    </button>
                  ))}
                </div>
              </div>
              <div className="flex gap-4 overflow-x-auto no-scrollbar">
                {communityCategories.map((cat) => {
                  const active = communityCategory === cat;
                  return (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setCommunityCategory(cat)}
                      className={`relative shrink-0 pb-1.5 text-xs font-semibold transition-colors ${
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

            {loading && groups.length === 0 ? (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
                {[1, 2, 3].map((k) => (
                  <div key={k} className="h-52 animate-pulse rounded-2xl border border-[var(--hp-border)] bg-[var(--hp-surface)]" />
                ))}
              </div>
            ) : filteredGroups.length === 0 ? (
              <div className="rounded-2xl border border-[var(--hp-border)] bg-[var(--hp-surface)] p-10 text-center space-y-3">
                <Users className="mx-auto h-9 w-9 text-[var(--hp-muted)]" />
                <div className="space-y-1">
                  <p className="text-sm font-semibold text-[var(--hp-text)]">
                    {groups.length === 0 ? 'No communities yet' : 'No matching communities'}
                  </p>
                  <p className="text-xs text-[var(--hp-muted)]">
                    {groups.length === 0
                      ? 'Start the first creator community for chat rooms, voice channels, events & giveaways.'
                      : 'Try a different search or create a new community.'}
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
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
                {filteredGroups.map((g) => (
                  <article
                    key={g.id}
                    onClick={() => openCommunity(g.id)}
                    className="group flex cursor-pointer flex-col overflow-hidden rounded-2xl border border-[var(--hp-border)] bg-[var(--hp-surface)] transition hover:border-[var(--hp-accent)]/70"
                  >
                    <div className={`relative h-24 bg-gradient-to-br ${communityGradient(g.id)}`}>
                      {(g.coverUrl || g.bannerUrl) && (
                        <img src={g.coverUrl || g.bannerUrl} alt={g.name} className="h-full w-full object-cover" />
                      )}
                      <span className="absolute left-3 top-2.5 rounded-md bg-black/60 px-2 py-0.5 text-[10px] font-bold uppercase text-white backdrop-blur-sm">
                        {g.category}
                      </span>
                      {g.ageCategory === 'adult' && (
                        <span className="absolute right-3 top-2.5 inline-flex items-center gap-1 rounded-md bg-amber-500/95 px-1.5 py-0.5 text-[10px] font-bold text-black">
                          <Lock className="h-2.5 w-2.5" /> 18+
                        </span>
                      )}
                    </div>
                    <div className="flex flex-1 flex-col gap-2 p-3.5">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <h2 className="truncate text-sm font-bold text-[var(--hp-text)] group-hover:text-[var(--hp-cyan)]">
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
                        <span className="shrink-0 rounded-md bg-[var(--hp-accent)]/15 px-1.5 py-0.5 font-mono-nums text-[10px] font-bold text-[var(--hp-cyan)]">
                          Lv.{g.level}
                        </span>
                      </div>
                      <p className="line-clamp-2 text-xs text-[var(--hp-muted)]">
                        {g.description || 'An active HopPic creator community.'}
                      </p>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </div>
        </div>
      ) : activeGroup ? (
        /* === MOBILE-FIRST FULL-HEIGHT COMMUNITY WORKSPACE === */
        <div
          className="relative flex min-h-0 flex-1 overflow-hidden bg-[var(--hp-bg)]"
          {...workspaceSwipe.handlers}
        >
          {/* Desktop Expandable Left Channels & VC Sidebar */}
          {channelsOpenDesktop && (
            <aside className="hidden h-full w-60 shrink-0 flex-col border-r border-[var(--hp-border)] md:flex">
              {renderChannelsPanelContent(false)}
            </aside>
          )}

          {/* Mobile Slide-Out Channels & VC Drawer (swipe left to close) */}
          {channelsOpenMobile && (
            <div className="absolute inset-0 z-40 flex md:hidden" {...channelsDrawerSwipe.handlers}>
              <div className="hp-drawer-left-in h-full w-[276px] max-w-[82vw] border-r border-[var(--hp-border-strong)] shadow-2xl">
                {renderChannelsPanelContent(true)}
              </div>
              <button
                type="button"
                aria-label="Dismiss channels drawer"
                onClick={() => setChannelsOpenMobile(false)}
                className="hp-backdrop-in flex-1 bg-black/55 backdrop-blur-[2px]"
              />
            </div>
          )}

          {/* Main Full-Height Stage (Chat / Voice / Events / Giveaways / Perks) */}
          <div className="flex min-w-0 flex-1 flex-col overflow-hidden bg-[var(--hp-bg)]">
            {/* SINGLE COMPACT 48px TOP BAR — gives maximum vertical space to chat on mobile! */}
            <header className="flex h-12 shrink-0 items-center justify-between gap-2 border-b border-[var(--hp-border)] bg-[var(--hp-surface)]/95 px-2 backdrop-blur-md sm:px-3">
              <div className="flex min-w-0 flex-1 items-center gap-1.5">
                {/* Expandable Channels Panel Button */}
                <button
                  type="button"
                  aria-label="Toggle channels panel"
                  title="Channels & Voice"
                  onClick={() => {
                    triggerHaptic(8);
                    if (typeof window !== 'undefined' && window.innerWidth >= 768) {
                      setChannelsOpenDesktop((v) => !v);
                    } else {
                      setChannelsOpenMobile((v) => !v);
                    }
                  }}
                  className="hp-tap relative flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-[var(--hp-text)] hover:bg-[var(--hp-surface-2)]"
                >
                  <PanelLeft className="h-4 w-4" />
                  {totalInVc > 0 && (
                    <span className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-emerald-400 ring-2 ring-[var(--hp-surface)]" />
                  )}
                </button>

                <div className="flex min-w-0 flex-1 items-center gap-1.5">
                  {stage === 'chat' && (
                    <>
                      {activeChannel?.kind === 'announcement' ? (
                        <Megaphone className="h-4 w-4 shrink-0 text-[var(--hp-muted)]" />
                      ) : activeChannel?.kind === 'showcase' ? (
                        <Sparkles className="h-4 w-4 shrink-0 text-[var(--hp-cyan)]" />
                      ) : (
                        <Hash className="h-4 w-4 shrink-0 text-[var(--hp-muted)]" />
                      )}
                      <div className="min-w-0">
                        <div className="truncate text-sm font-bold leading-tight text-[var(--hp-text)]">
                          {activeChannel?.name || 'general'}
                        </div>
                        <div className="truncate text-[10px] leading-tight text-[var(--hp-muted)]">
                          {activeGroup.name}
                          {totalInVc > 0 ? ` · ${totalInVc} in VC` : ''}
                        </div>
                      </div>
                    </>
                  )}
                  {stage === 'voice' && (
                    <>
                      <Volume2 className="h-4 w-4 shrink-0 text-emerald-400" />
                      <div className="min-w-0">
                        <div className="truncate text-sm font-bold leading-tight text-[var(--hp-text)]">
                          {activeChannel?.name || 'voice-lounge'}
                        </div>
                        <div className="truncate text-[10px] leading-tight text-emerald-300">
                          {activeVoiceParticipants.length > 0
                            ? `${activeVoiceParticipants.length} in voice`
                            : activeGroup.name}
                        </div>
                      </div>
                    </>
                  )}
                  {stage === 'events' && (
                    <span className="truncate text-sm font-bold text-[var(--hp-text)]">Events · {activeGroup.name}</span>
                  )}
                  {stage === 'giveaways' && (
                    <span className="truncate text-sm font-bold text-[var(--hp-text)]">Giveaways · {activeGroup.name}</span>
                  )}
                  {stage === 'perks' && (
                    <span className="truncate text-sm font-bold text-[var(--hp-text)]">Perks · {activeGroup.name}</span>
                  )}
                </div>
              </div>

              {/* Right Controls: Search, Pins, and TOP-RIGHT MEMBERS BUTTON */}
              <div className="flex shrink-0 items-center gap-0.5 sm:gap-1">
                {stage === 'chat' && (
                  <>
                    <button
                      type="button"
                      title="Pinned Messages"
                      onClick={() => setShowPinnedDrawer((v) => !v)}
                      className={`inline-flex h-8 items-center gap-1 rounded-lg px-2 text-xs font-semibold ${
                        showPinnedDrawer ? 'bg-[var(--hp-surface-2)] text-[var(--hp-text)]' : 'text-[var(--hp-muted)] hover:bg-[var(--hp-surface-2)] hover:text-[var(--hp-text)]'
                      }`}
                    >
                      <Pin className="h-4 w-4" />
                      {pinnedMessages.length > 0 && <span className="text-[10px]">{pinnedMessages.length}</span>}
                    </button>
                    <button
                      type="button"
                      title="Search Messages"
                      onClick={() => setMsgSearchOpen((v) => !v)}
                      className={`flex h-8 w-8 items-center justify-center rounded-lg ${
                        msgSearchOpen ? 'bg-[var(--hp-surface-2)] text-[var(--hp-text)]' : 'text-[var(--hp-muted)] hover:bg-[var(--hp-surface-2)] hover:text-[var(--hp-text)]'
                      }`}
                    >
                      <Search className="h-4 w-4" />
                    </button>
                  </>
                )}

                {/* Top-Right Members Button */}
                <button
                  type="button"
                  aria-label="Toggle members list"
                  title="Members"
                  onClick={() => {
                    triggerHaptic(8);
                    setMembersOpen((v) => !v);
                  }}
                  className={`hp-tap inline-flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-xs font-bold ${
                    membersOpen
                      ? 'bg-[var(--hp-accent)] text-[var(--hp-accent-text)] shadow-sm'
                      : 'text-[var(--hp-text)] hover:bg-[var(--hp-surface-2)]'
                  }`}
                >
                  <Users className="h-4 w-4" />
                  <span className="font-mono-nums text-[11px]">{roomMembers.length || activeGroup.memberCount}</span>
                </button>
              </div>
            </header>

            {/* Inline Invite Bar */}
            {inviteOpen && (
              <form
                onSubmit={(e) => void handleInviteToRoom(e)}
                className="flex shrink-0 items-center gap-2 border-b border-[var(--hp-border)] bg-[var(--hp-bg-deep)] px-3 py-2"
              >
                <input
                  type="text"
                  value={inviteUsername}
                  onChange={(e) => setInviteUsername(e.target.value)}
                  placeholder="Invite by @username..."
                  className="min-h-[34px] flex-1 rounded-lg border border-[var(--hp-border)] bg-[var(--hp-surface)] px-3 text-xs text-[var(--hp-text)]"
                />
                <button type="submit" className="min-h-[34px] rounded-lg bg-[var(--hp-accent)] px-3 text-xs font-bold text-[var(--hp-accent-text)]">
                  Invite
                </button>
                <button type="button" onClick={() => setInviteOpen(false)} className="text-[var(--hp-muted)]">
                  <X className="h-4 w-4" />
                </button>
              </form>
            )}

            {/* === STAGE: CHAT (maximum mobile-first space!) === */}
            {stage === 'chat' && (
              <>
                {msgSearchOpen && (
                  <div className="flex shrink-0 items-center gap-2 border-b border-[var(--hp-border)] bg-[var(--hp-bg-deep)] px-3 py-2">
                    <Search className="h-4 w-4 shrink-0 text-[var(--hp-muted)]" />
                    <input
                      type="text"
                      value={msgSearchQuery}
                      onChange={(e) => setMsgSearchQuery(e.target.value)}
                      placeholder={`Search #${activeChannel?.name || 'general'}...`}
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
                  <div className="shrink-0 max-h-40 overflow-y-auto border-b border-[var(--hp-border)] bg-[var(--hp-surface)] px-3 py-2.5 space-y-1.5">
                    <div className="flex items-center justify-between text-xs font-bold">
                      <span className="inline-flex items-center gap-1.5">
                        <Pin className="h-3.5 w-3.5 text-amber-300" />
                        Pinned in #{activeChannel?.name}
                      </span>
                      <button type="button" onClick={() => setShowPinnedDrawer(false)} className="text-[var(--hp-muted)]">
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    {pinnedMessages.length === 0 ? (
                      <p className="text-xs text-[var(--hp-muted)]">No pinned messages yet.</p>
                    ) : (
                      pinnedMessages.map((pm) => (
                        <div key={`pin-${pm.id}`} className="rounded-lg bg-[var(--hp-bg-deep)] px-2.5 py-1.5 text-xs">
                          <span className={`font-bold ${ROLE_COLOR[pm.senderRole]}`}>@{pm.senderUsername}</span>
                          <p className="mt-0.5 text-[var(--hp-text)]">{pm.body}</p>
                        </div>
                      ))
                    )}
                  </div>
                )}

                {/* Full-Width Edge-to-Edge Message Stream (swipe right on any message to reply) */}
                <div className="hp-scroll-contain flex-1 overflow-y-auto overflow-x-hidden px-3 py-3 sm:px-4 space-y-0.5">
                  {!activeGroup.viewerJoined ? (
                    <div className="m-2 rounded-2xl border border-[var(--hp-accent)]/40 bg-[var(--hp-surface)] p-6 text-center space-y-3">
                      <Bell className="mx-auto h-7 w-7 text-[var(--hp-cyan)]" />
                      <p className="text-sm font-bold">Join {activeGroup.name} to chat</p>
                      <button
                        type="button"
                        onClick={() => void handleJoinToggle(activeGroup.id)}
                        className="min-h-[40px] rounded-xl bg-[var(--hp-accent)] px-6 text-xs font-bold text-[var(--hp-accent-text)]"
                      >
                        Join Community
                      </button>
                    </div>
                  ) : loadingRoom && channelMessages.length === 0 ? (
                    <div className="flex items-center gap-2 p-4 text-xs text-[var(--hp-muted)]">
                      <Loader2 className="h-4 w-4 animate-spin" /> Loading messages...
                    </div>
                  ) : channelMessages.length === 0 ? (
                    <div className="p-4 text-center space-y-1">
                      <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--hp-surface)] text-[var(--hp-cyan)]">
                        <Hash className="h-6 w-6" />
                      </div>
                      <p className="pt-2 text-sm font-bold">Welcome to #{activeChannel?.name}</p>
                      <p className="text-xs text-[var(--hp-muted)]">
                        {activeChannel?.description || 'Send the first message below.'}
                      </p>
                    </div>
                  ) : (
                    channelMessages.map((m, idx) => {
                      const prev = idx > 0 ? channelMessages[idx - 1] : null;
                      const isGrouped =
                        Boolean(prev) &&
                        !m.replyPreview &&
                        prev!.senderId === m.senderId &&
                        Math.abs(Date.parse(m.createdAt) - Date.parse(prev!.createdAt)) < 5 * 60 * 1000;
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
                        <SwipeableRow
                          key={m.id}
                          onSwipeRight={() => {
                            setReplyingTo(m);
                            setActiveActionMsgId(null);
                          }}
                        >
                        <div
                          onClick={() => setActiveActionMsgId((cur) => (cur === m.id ? null : m.id))}
                          className={`group relative flex gap-2.5 rounded-xl px-1.5 transition-colors hover:bg-[var(--hp-surface)]/75 ${
                            isGrouped ? 'py-0.5' : 'mt-3 pt-1 pb-0.5'
                          }`}
                        >
                          {isGrouped ? (
                            <span className="w-8 shrink-0 text-right font-mono-nums text-[9px] text-transparent group-hover:text-[var(--hp-muted)] pt-0.5 select-none">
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
                              <div className="mb-0.5 flex items-center gap-1.5 text-[11px] text-[var(--hp-muted)]">
                                <Reply className="h-3 w-3 rotate-180" />
                                <span className="font-semibold text-[var(--hp-text)]">@{m.replyPreview.senderUsername}</span>
                                <span className="truncate opacity-80">{m.replyPreview.body}</span>
                              </div>
                            )}

                            {!isGrouped && (
                              <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 leading-snug">
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    onOpenCreatorProfile?.(m.senderId);
                                  }}
                                  className={`text-[13px] font-bold hover:underline ${!primaryColor ? ROLE_COLOR[m.senderRole] : ''}`}
                                  style={primaryColor ? { color: primaryColor } : undefined}
                                >
                                  {m.senderDisplayName || m.senderUsername}
                                </button>
                                <span aria-hidden="true" className="text-[10px] text-[var(--hp-muted)]/60">·</span>
                                <span className="text-[11px] font-medium text-[var(--hp-muted)]">
                                  {m.senderRole}
                                </span>
                                {senderCustomRoles.slice(0, 1).map((r) => (
                                  <React.Fragment key={r.id}>
                                    <span aria-hidden="true" className="text-[10px] text-[var(--hp-muted)]/60">·</span>
                                    <span
                                      className="text-[11px] font-semibold"
                                      style={{ color: r.color }}
                                    >
                                      {r.name}
                                    </span>
                                  </React.Fragment>
                                ))}
                                {m.pinned && <Pin className="h-3 w-3 text-amber-300" aria-label="Pinned message" />}
                                <span aria-hidden="true" className="text-[10px] text-[var(--hp-muted)]/60">·</span>
                                <span className="font-mono-nums text-[10px] text-[var(--hp-muted)]">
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
                                    setRoomMessages((prev2) =>
                                      prev2.map((x) => (x.id === m.id ? { ...x, ...res.message } : x)),
                                    );
                                    setEditingMsgId(null);
                                    flashFeedback('Message updated.');
                                  } catch (err2) {
                                    setError(err2 instanceof Error ? err2.message : 'Failed to edit message.');
                                  }
                                }}
                                className="mt-1 flex items-center gap-1.5"
                              >
                                <input
                                  value={editingMsgBody}
                                  onChange={(e) => setEditingMsgBody(e.target.value)}
                                  className="min-w-0 flex-1 rounded-lg border border-[var(--hp-cyan)]/50 bg-[var(--hp-bg-deep)] px-2.5 py-1.5 text-xs text-[var(--hp-text)]"
                                  autoFocus
                                />
                                <button type="submit" className="rounded-lg bg-[var(--hp-accent)] px-2.5 py-1.5 text-[11px] font-bold text-[var(--hp-accent-text)]">
                                  Save
                                </button>
                                <button type="button" onClick={() => setEditingMsgId(null)} className="px-1.5 py-1.5 text-[11px] text-[var(--hp-muted)]">
                                  Cancel
                                </button>
                              </form>
                            ) : (
                              <div className="space-y-1.5">
                                {m.messageType === 'voice' && m.audioUrl && (
                                  <VoiceMessageBubble
                                    audioUrl={m.audioUrl}
                                    durationSec={m.audioDurationSec}
                                    isSentByMe={isOwn}
                                  />
                                )}
                                {m.messageType === 'shared_video' && m.sharedVideoSnapshot && (
                                  <SharedVideoCard
                                    video={m.sharedVideoSnapshot}
                                    onOpenInFeed={onOpenVideoInFeed}
                                  />
                                )}
                                {m.messageType === 'poll' && m.poll && (() => {
                                  const totalVotes = m.poll.options.reduce((sum, o) => sum + (o.voterIds?.length || 0), 0);
                                  return (
                                    <div
                                      onClick={(e) => e.stopPropagation()}
                                      className="my-1 w-full max-w-sm rounded-2xl border border-white/12 bg-[#0d1424] p-3.5 text-white space-y-2.5"
                                    >
                                      <div className="text-xs font-bold leading-snug">{m.poll.question}</div>
                                      <div className="space-y-1.5">
                                        {m.poll.options.map((opt) => {
                                          const votes = opt.voterIds?.length || 0;
                                          const pct = totalVotes > 0 ? Math.round((votes / totalVotes) * 100) : 0;
                                          const voted = Boolean(currentUser && opt.voterIds?.includes(currentUser.id));
                                          return (
                                            <button
                                              key={opt.id}
                                              type="button"
                                              onClick={() => void handleVotePoll(m.id, opt.id)}
                                              className={`relative flex w-full items-center justify-between overflow-hidden rounded-xl border px-3 py-2 text-left text-xs transition ${
                                                voted ? 'border-sky-400/70 bg-sky-500/15' : 'border-white/10 bg-white/[0.04] hover:bg-white/[0.08]'
                                              }`}
                                            >
                                              <span
                                                className="pointer-events-none absolute inset-y-0 left-0 bg-sky-500/20 transition-all"
                                                style={{ width: `${pct}%` }}
                                              />
                                              <span className="relative z-10 font-medium">{opt.label}</span>
                                              <span className="relative z-10 font-mono text-[11px] tabular-nums text-sky-200">
                                                {votes} ({pct}%)
                                              </span>
                                            </button>
                                          );
                                        })}
                                      </div>
                                      <div className="text-[10px] text-slate-400">
                                        {totalVotes} {totalVotes === 1 ? 'vote' : 'votes'} · Tap an option to vote
                                      </div>
                                    </div>
                                  );
                                })()}
                                {m.body && m.messageType !== 'poll' && (
                                  <ChatMarkdown
                                    text={m.body}
                                    onMentionClick={(uname) => {
                                      const found = roomMembers.find((rm) => rm.username.toLowerCase() === uname.toLowerCase());
                                      if (found) onOpenCreatorProfile?.(found.userId);
                                    }}
                                    onChannelClick={(cname) => {
                                      const target = serverChannels.find((ch) => ch.name.toLowerCase() === cname.toLowerCase());
                                      if (target) {
                                        setActiveChannelId(target.id);
                                        setStage(target.kind === 'voice' ? 'voice' : 'chat');
                                      }
                                    }}
                                  />
                                )}
                              </div>
                            )}

                            {m.reactions && Object.keys(m.reactions).length > 0 && (
                              <div className="mt-1 flex flex-wrap gap-1">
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
                                      className={`inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-xs ${
                                        reacted
                                          ? 'border-[var(--hp-accent)] bg-[var(--hp-accent)]/20 text-[var(--hp-text)]'
                                          : 'border-[var(--hp-border)] bg-[var(--hp-surface)] text-[var(--hp-text)]'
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

                          {/* Floating action bar (hover on desktop, tap on mobile) */}
                          <div
                            onClick={(e) => e.stopPropagation()}
                            className={`absolute right-1 z-10 items-center gap-0.5 rounded-lg border border-[var(--hp-border-strong)] bg-[var(--hp-surface-elevated)] p-0.5 shadow-lg ${
                              idx === 0 ? 'top-full mt-1' : '-top-7'
                            } ${actionsOpen ? 'flex' : 'hidden group-hover:flex'}`}
                          >
                            <button
                              type="button"
                              title="React"
                              onClick={() => setReactPickerMsgId(reactPickerMsgId === m.id ? null : m.id)}
                              className="flex h-7 w-7 items-center justify-center rounded text-[var(--hp-muted)] hover:bg-[var(--hp-surface-2)] hover:text-[var(--hp-text)]"
                            >
                              <SmilePlus className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              title="Reply"
                              onClick={() => setReplyingTo(m)}
                              className="flex h-7 w-7 items-center justify-center rounded text-[var(--hp-muted)] hover:bg-[var(--hp-surface-2)] hover:text-[var(--hp-text)]"
                            >
                              <Reply className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              title="Copy"
                              onClick={() => {
                                void navigator.clipboard?.writeText(m.body);
                                flashFeedback('Message copied.');
                              }}
                              className="flex h-7 w-7 items-center justify-center rounded text-[var(--hp-muted)] hover:bg-[var(--hp-surface-2)] hover:text-[var(--hp-text)]"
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
                                className="flex h-7 w-7 items-center justify-center rounded text-[var(--hp-muted)] hover:bg-[var(--hp-surface-2)] hover:text-[var(--hp-text)]"
                              >
                                <Pencil className="h-3.5 w-3.5" />
                              </button>
                            )}
                            {canManageServer && (
                              <button
                                type="button"
                                title={m.pinned ? 'Unpin' : 'Pin'}
                                onClick={() => void handleTogglePin(m.id)}
                                className="flex h-7 w-7 items-center justify-center rounded text-[var(--hp-muted)] hover:bg-[var(--hp-surface-2)] hover:text-amber-300"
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
                                    setRoomMessages((prev2) => prev2.filter((x) => x.id !== m.id));
                                    flashFeedback('Message deleted.');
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
                              title="Report"
                              onClick={() =>
                                onOpenReportModal({
                                  targetType: 'message',
                                  targetId: m.id,
                                  targetLabel: `${activeGroup.name} #${activeChannel?.name || 'general'}: "${m.body.slice(0, 60)}"`,
                                })
                              }
                              className="flex h-7 w-7 items-center justify-center rounded text-amber-300 hover:bg-amber-500/20"
                            >
                              <Flag className="h-3.5 w-3.5" />
                            </button>
                          </div>

                          {reactPickerMsgId === m.id && (
                            <div
                              onClick={(e) => e.stopPropagation()}
                              className="absolute right-1 top-5 z-20 flex items-center gap-1 rounded-xl border border-[var(--hp-border-strong)] bg-[var(--hp-bg-deep)] px-2 py-1 shadow-2xl"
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
                        </div>
                        </SwipeableRow>
                      );
                    })
                  )}
                </div>

                {/* Compact Full-Width Composer with Markdown, @/#/slash autocomplete & Voice notes */}
                <div className="relative shrink-0 border-t border-[var(--hp-border)] bg-[var(--hp-surface)] px-2.5 py-2 sm:px-3">
                  {slashNotice && (
                    <div className="mb-2 flex items-start justify-between gap-2 rounded-xl border border-sky-500/30 bg-[#0d1424] px-3 py-2 text-xs text-slate-100">
                      <ChatMarkdown text={slashNotice} />
                      <button type="button" onClick={() => setSlashNotice(null)} className="shrink-0 text-slate-400 hover:text-white">
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  )}

                  {composerAutocomplete && (
                    <div className="absolute bottom-full left-2.5 right-2.5 z-30 mb-1.5 max-h-56 overflow-y-auto rounded-2xl border border-[var(--hp-border-strong)] bg-[#0b1120] p-1.5 shadow-2xl">
                      {composerAutocomplete.kind === 'slash' &&
                        composerAutocomplete.items.map((item) => (
                          <button
                            key={item.name}
                            type="button"
                            onClick={() => setRoomMessageInput(`/${item.name} `)}
                            className="flex w-full items-center justify-between gap-2 rounded-xl px-3 py-2 text-left text-xs hover:bg-white/[0.08]"
                          >
                            <span className="font-mono font-bold text-sky-300">/{item.name}</span>
                            <span className="truncate text-[11px] text-slate-400">{item.description}</span>
                          </button>
                        ))}
                      {composerAutocomplete.kind === 'mention' &&
                        composerAutocomplete.items.map((item) => (
                          <button
                            key={item.username}
                            type="button"
                            onClick={() =>
                              setRoomMessageInput((prev) =>
                                `${prev.slice(0, prev.length - composerAutocomplete.queryLen)}@${item.username} `,
                              )
                            }
                            className="flex w-full items-center justify-between gap-2 rounded-xl px-3 py-2 text-left text-xs hover:bg-white/[0.08]"
                          >
                            <span className="font-semibold text-sky-300">{item.label}</span>
                            <span className="truncate text-[11px] text-slate-400">{item.desc}</span>
                          </button>
                        ))}
                      {composerAutocomplete.kind === 'channel' &&
                        composerAutocomplete.items.map((item) => (
                          <button
                            key={item.name}
                            type="button"
                            onClick={() =>
                              setRoomMessageInput((prev) =>
                                `${prev.slice(0, prev.length - composerAutocomplete.queryLen)}#${item.name} `,
                              )
                            }
                            className="flex w-full items-center justify-between gap-2 rounded-xl px-3 py-2 text-left text-xs hover:bg-white/[0.08]"
                          >
                            <span className="font-semibold text-indigo-300">{item.label}</span>
                            <span className="truncate text-[11px] text-slate-400 capitalize">{item.desc}</span>
                          </button>
                        ))}
                    </div>
                  )}

                  {replyingTo && (
                    <div className="mb-1 flex items-center justify-between rounded-lg bg-[var(--hp-bg-deep)] px-2.5 py-1 text-[11px] text-[var(--hp-muted)]">
                      <span className="truncate">
                        Replying to <strong className="text-[var(--hp-text)]">@{replyingTo.senderUsername}</strong>
                      </span>
                      <button type="button" onClick={() => setReplyingTo(null)}>
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  )}
                  <div className="flex items-end gap-2">
                    <form
                      onSubmit={(e) => void handleSendRoomMessage(e)}
                      className="flex min-w-0 flex-1 items-end gap-2 rounded-2xl border border-[var(--hp-border)] bg-[var(--hp-bg-deep)] px-3 py-1.5 focus-within:border-[var(--hp-cyan)]"
                    >
                      <textarea
                        rows={1}
                        disabled={!activeGroup.viewerJoined}
                        value={roomMessageInput}
                        onChange={(e) => setRoomMessageInput(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' && !e.shiftKey) {
                            e.preventDefault();
                            void handleSendRoomMessage(e);
                          }
                        }}
                        placeholder={
                          activeGroup.viewerJoined
                            ? `Message #${activeChannel?.name || 'general'} · /help, @user, #room`
                            : `Join ${activeGroup.name} to chat`
                        }
                        aria-label="Community message"
                        className="max-h-28 min-h-[28px] min-w-0 flex-1 resize-none bg-transparent py-0.5 text-sm text-[var(--hp-text)] placeholder:text-[var(--hp-muted)] focus:outline-none disabled:opacity-50"
                      />
                      {roomMessageInput.trim() && (
                        <button
                          type="submit"
                          disabled={!activeGroup.viewerJoined || sendingRoomMsg}
                          aria-label="Send message"
                          className="hp-tap flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[var(--hp-accent)] text-[var(--hp-accent-text)] disabled:opacity-40"
                        >
                          <Send className="h-4 w-4" />
                        </button>
                      )}
                    </form>
                    {activeGroup.viewerJoined && !roomMessageInput.trim() && (
                      <VoiceMessageRecorder
                        disabled={!canSendVoice || sendingRoomMsg}
                        disabledReason="Voice messages are disabled for your role in this community."
                        onSendVoice={async ({ audioUrl, durationSec }) => {
                          await handleSendRoomVoice(audioUrl, durationSec);
                        }}
                      />
                    )}
                  </div>
                </div>
              </>
            )}

            {/* === STAGE: VOICE CHANNEL (midnight VC lobby matching live call room) === */}
            {stage === 'voice' && activeChannel && (
              <div className="flex flex-1 flex-col items-center justify-center overflow-y-auto bg-[radial-gradient(ellipse_at_50%_20%,#1b1035_0%,#090e1d_55%,#060a14_100%)] p-6 text-center space-y-6">
                <div className="relative flex h-20 w-20 items-center justify-center rounded-full bg-gradient-to-tr from-violet-600 via-fuchsia-500 to-sky-400 p-[2.5px] shadow-[0_0_40px_rgba(139,92,246,0.35)]">
                  <div className="flex h-full w-full items-center justify-center rounded-full bg-[#090e1d]">
                    <Volume2 className="h-9 w-9 text-sky-300" />
                  </div>
                </div>
                <div className="space-y-1.5">
                  <div className="text-[10px] font-bold uppercase tracking-[0.2em] text-violet-300/90">
                    {activeGroup.name}
                  </div>
                  <h2 className="text-2xl font-black tracking-tight text-white">{activeChannel.name}</h2>
                  <p className="mx-auto max-w-sm text-xs text-slate-400">
                    {activeChannel.description || `Live audio & video lounge in ${activeGroup.name}.`}
                  </p>
                </div>

                {/* Live Participants currently in this VC */}
                {activeVoiceParticipants.length > 0 ? (
                  <div className="w-full max-w-md space-y-3 rounded-2xl border border-violet-500/25 bg-[#0e1526]/90 p-4 shadow-xl">
                    <div className="flex items-center justify-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-emerald-400">
                      <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
                      {activeVoiceParticipants.length} in voice
                    </div>
                    <div className="grid grid-cols-2 gap-2.5 pt-1">
                      {activeVoiceParticipants.map((p) => (
                        <div
                          key={p.userId}
                          className={`flex flex-col items-center gap-2 rounded-2xl border bg-[#11192e] p-3.5 ${
                            p.muted ? 'border-white/10' : 'border-violet-400/50 shadow-[0_0_20px_rgba(139,92,246,0.2)]'
                          }`}
                        >
                          <div className="relative rounded-full bg-gradient-to-tr from-fuchsia-500 via-violet-500 to-sky-400 p-[2px]">
                            <div className="rounded-full bg-[#090e1d] p-[2px]">
                              <AvatarWithDecor
                                avatarUrl={p.avatarUrl}
                                displayName={p.displayName}
                                username={p.username}
                                size="md"
                              />
                            </div>
                            {p.muted && (
                              <span className="absolute -bottom-0.5 -right-0.5 flex h-5 w-5 items-center justify-center rounded-full border-2 border-[#0e1526] bg-rose-500 text-white">
                                <MicOff className="h-2.5 w-2.5" />
                              </span>
                            )}
                          </div>
                          <span className="w-full truncate text-xs font-bold text-white">
                            {p.displayName || p.username}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                ) : (
                  <div className="rounded-full border border-white/10 bg-[#0e1526]/80 px-4 py-1.5 text-xs text-slate-400">
                    Nobody in voice yet — hop in and start the lounge
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-center gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      if (!currentUser) return onRequireAuth();
                      onStartGroupCall?.({
                        roomId: makeVoiceRoomId(activeGroup.id, activeChannel.id),
                        title: `${activeGroup.name} · ${activeChannel.name}`,
                        mode: 'audio',
                      });
                    }}
                    className="inline-flex min-h-[44px] items-center gap-2 rounded-full bg-gradient-to-r from-emerald-500 to-teal-400 px-6 text-xs font-bold text-[#04241a] shadow-[0_0_24px_rgba(16,185,129,0.3)] transition hover:brightness-110"
                  >
                    <Volume2 className="h-4 w-4" /> Join Voice
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (!currentUser) return onRequireAuth();
                      onStartGroupCall?.({
                        roomId: makeVoiceRoomId(activeGroup.id, activeChannel.id),
                        title: `${activeGroup.name} · ${activeChannel.name}`,
                        mode: 'video',
                      });
                    }}
                    className="inline-flex min-h-[44px] items-center gap-2 rounded-full border border-white/15 bg-[#0e1526] px-5 text-xs font-bold text-white transition hover:bg-[#16203a]"
                  >
                    <Video className="h-4 w-4 text-sky-400" /> Join Video
                  </button>
                </div>
                <p className="max-w-sm text-[11px] leading-relaxed text-slate-400">
                  Join Voice for mic-only chat, or Join Video to turn your camera on right away.
                  Screen sharing works inside the HopPic App.
                </p>
              </div>
            )}

            {/* === STAGE: EVENTS === */}
            {stage === 'events' && (
              <div className="flex-1 overflow-y-auto p-4 sm:p-6">
                <div className="mx-auto max-w-4xl space-y-4">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="text-base font-bold">Community Events</h2>
                    {canManageServer && (
                      <button
                        type="button"
                        onClick={() => setEventOpen((v) => !v)}
                        className="inline-flex min-h-[34px] items-center gap-1 rounded-xl bg-[var(--hp-accent)] px-3 text-xs font-bold text-[var(--hp-accent-text)]"
                      >
                        <Plus className="h-3.5 w-3.5" /> Schedule
                      </button>
                    )}
                  </div>
                  {eventOpen && (
                    <form onSubmit={(e) => void handleCreateEvent(e)} className="grid grid-cols-1 gap-2 rounded-2xl border border-[var(--hp-border)] bg-[var(--hp-surface)] p-4 sm:grid-cols-[1fr_1fr_auto]">
                      <input required value={newEventTitle} onChange={(e) => setNewEventTitle(e.target.value)} placeholder="Event title..." className="min-h-[38px] rounded-xl border border-[var(--hp-border)] bg-[var(--hp-bg-deep)] px-3 text-xs text-[var(--hp-text)]" />
                      <input value={newEventDesc} onChange={(e) => setNewEventDesc(e.target.value)} placeholder="Details or time..." className="min-h-[38px] rounded-xl border border-[var(--hp-border)] bg-[var(--hp-bg-deep)] px-3 text-xs text-[var(--hp-text)]" />
                      <button type="submit" className="min-h-[38px] rounded-xl bg-emerald-600 px-4 text-xs font-bold text-white">Publish</button>
                    </form>
                  )}
                  {activeEvents.length === 0 ? (
                    <div className="rounded-2xl border border-[var(--hp-border)] bg-[var(--hp-surface)] p-10 text-center text-xs text-[var(--hp-muted)]">
                      No upcoming events yet.
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      {activeEvents.map((ev) => (
                        <div key={ev.id} className="flex items-center justify-between gap-3 rounded-2xl border border-[var(--hp-border)] bg-[var(--hp-surface)] p-4">
                          <div className="min-w-0">
                            <h3 className="truncate text-sm font-bold">{ev.title}</h3>
                            <p className="mt-0.5 text-xs text-[var(--hp-muted)]">{ev.description || 'Community live event'}</p>
                          </div>
                          <button type="button" onClick={() => onOpenLiveStream?.()} className="shrink-0 inline-flex min-h-[34px] items-center gap-1 rounded-xl bg-[var(--hp-accent)] px-3 text-xs font-bold text-[var(--hp-accent-text)]">
                            <Radio className="h-3.5 w-3.5" /> Join
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* === STAGE: GIVEAWAYS === */}
            {stage === 'giveaways' && (
              <div className="flex-1 overflow-y-auto p-4 sm:p-6">
                <div className="mx-auto max-w-4xl space-y-4">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="text-base font-bold">Giveaways</h2>
                    {canManageServer && (
                      <button type="button" onClick={() => setGwFormOpen((v) => !v)} className="inline-flex min-h-[34px] items-center gap-1 rounded-xl bg-[var(--hp-accent)] px-3 text-xs font-bold text-[var(--hp-accent-text)]">
                        <Plus className="h-3.5 w-3.5" /> New
                      </button>
                    )}
                  </div>
                  {gwFormOpen && (
                    <form onSubmit={(e) => void handleCreateGiveaway(e)} className="grid grid-cols-1 gap-2 rounded-2xl border border-[var(--hp-border)] bg-[var(--hp-surface)] p-4 sm:grid-cols-2">
                      <input required value={gwTitle} onChange={(e) => setGwTitle(e.target.value)} placeholder="Giveaway title..." className="min-h-[38px] rounded-xl border border-[var(--hp-border)] bg-[var(--hp-bg-deep)] px-3 text-xs text-[var(--hp-text)]" />
                      <input required value={gwPrize} onChange={(e) => setGwPrize(e.target.value)} placeholder="Prize (e.g. 500 HopCoins)" className="min-h-[38px] rounded-xl border border-[var(--hp-border)] bg-[var(--hp-bg-deep)] px-3 text-xs text-[var(--hp-text)]" />
                      <input type="number" min={1} max={20} value={gwWinners} onChange={(e) => setGwWinners(e.target.value)} placeholder="Winners" className="min-h-[38px] rounded-xl border border-[var(--hp-border)] bg-[var(--hp-bg-deep)] px-3 text-xs text-[var(--hp-text)]" />
                      <div className="flex gap-2">
                        <input type="number" min={1} max={720} value={gwHours} onChange={(e) => setGwHours(e.target.value)} placeholder="Hours" className="min-h-[38px] flex-1 rounded-xl border border-[var(--hp-border)] bg-[var(--hp-bg-deep)] px-3 text-xs text-[var(--hp-text)]" />
                        <button type="submit" className="min-h-[38px] rounded-xl bg-emerald-600 px-4 text-xs font-bold text-white">Start</button>
                      </div>
                    </form>
                  )}
                  {loadingGiveaways ? (
                    <div className="flex items-center gap-2 text-xs text-[var(--hp-muted)]">
                      <Loader2 className="h-4 w-4 animate-spin" /> Loading giveaways...
                    </div>
                  ) : giveaways.length === 0 ? (
                    <div className="rounded-2xl border border-[var(--hp-border)] bg-[var(--hp-surface)] p-10 text-center text-xs text-[var(--hp-muted)]">
                      No active giveaways right now.
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      {giveaways.map((gw) => {
                        const entered = Boolean(currentUser && (gw.entrantIds || []).includes(currentUser.id));
                        const drawn = gw.status === 'ended';
                        return (
                          <div key={gw.id} className="space-y-3 rounded-2xl border border-[var(--hp-border)] bg-[var(--hp-surface)] p-4">
                            <div className="flex items-start justify-between gap-2">
                              <div>
                                <h3 className="text-sm font-bold">{gw.title}</h3>
                                <p className="mt-0.5 text-xs font-semibold text-[var(--hp-cyan)]">{gw.prize}</p>
                              </div>
                              <span className="rounded bg-[var(--hp-bg-deep)] px-2 py-0.5 font-mono-nums text-[10px] font-bold text-[var(--hp-muted)]">
                                {(gw.entrantIds || []).length} entries
                              </span>
                            </div>
                            {drawn && (gw.winnerUsernames || []).length > 0 && (
                              <p className="text-xs font-semibold text-emerald-300">
                                Winners: {(gw.winnerUsernames || []).map((u) => `@${u}`).join(', ')}
                              </p>
                            )}
                            <div className="flex gap-2">
                              {!drawn && (
                                <button type="button" disabled={entered} onClick={() => void handleEnterGiveaway(gw.id)} className="min-h-[34px] flex-1 rounded-xl bg-[var(--hp-accent)] text-xs font-bold text-[var(--hp-accent-text)] disabled:opacity-50">
                                  {entered ? 'Entered' : 'Enter'}
                                </button>
                              )}
                              {canManageServer && !drawn && (
                                <button type="button" onClick={() => void handleDrawWinner(gw.id)} className="min-h-[34px] rounded-xl border border-[var(--hp-border-strong)] bg-[var(--hp-bg-deep)] px-3 text-xs font-semibold">
                                  Draw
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

            {/* === STAGE: PERKS === */}
            {stage === 'perks' && hypeProgress && (
              <div className="flex-1 overflow-y-auto p-4 sm:p-6">
                <div className="mx-auto max-w-4xl space-y-4">
                  <div className="rounded-2xl border border-[var(--hp-border)] bg-[var(--hp-surface)] p-4 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h2 className="text-base font-bold">Level {hypeProgress.level} Community</h2>
                        <p className="text-xs text-[var(--hp-muted)]">
                          {activeGroup.hypePoints || 0} total Hype
                          {typeof activeGroup.perkLevel === 'number' && (
                            <span> · Organic Perk Tier {activeGroup.perkLevel}</span>
                          )}
                        </p>
                      </div>
                      <span className="inline-flex items-center gap-1 rounded-lg bg-amber-500/15 px-2.5 py-1 text-xs font-bold text-amber-300">
                        <Flame className="h-3.5 w-3.5" />
                        {hypeProgress.isMaxLevel
                          ? 'MAX LEVEL'
                          : `${hypeProgress.progressPct}% to Lv.${hypeProgress.level + 1} (${hypeProgress.nextMin} Hype)`}
                      </span>
                    </div>
                    <div className="h-2.5 overflow-hidden rounded-full bg-[var(--hp-bg-deep)]">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-[var(--hp-accent)] to-amber-400 transition-[width] duration-500"
                        style={{ width: `${Math.max(hypeProgress.progressPct, (activeGroup.hypePoints || 0) > 0 && !hypeProgress.isMaxLevel ? 4 : 0)}%` }}
                      />
                    </div>
                    {activeGroup.viewerJoined && (
                      <form onSubmit={(e) => void handleRedeemPromo(e)} className="flex gap-2">
                        <input type="text" value={promoInput} onChange={(e) => setPromoInput(e.target.value)} placeholder="Hype boost code..." className="min-h-[36px] flex-1 rounded-xl border border-[var(--hp-border)] bg-[var(--hp-bg-deep)] px-3 text-xs text-[var(--hp-text)]" />
                        <button type="submit" className="min-h-[36px] rounded-xl bg-amber-500 px-4 text-xs font-bold text-black">Boost</button>
                      </form>
                    )}
                  </div>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    {PERK_TIERS.map((tier) => {
                      const unlocked = hypeProgress.level >= tier.level;
                      return (
                        <div key={tier.level} className={`rounded-2xl border p-4 ${unlocked ? 'border-[var(--hp-cyan)]/45 bg-[var(--hp-surface-2)]' : 'border-[var(--hp-border)] bg-[var(--hp-surface)] opacity-75'}`}>
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-bold">{tier.title}</span>
                            <span className={`rounded px-2 py-0.5 text-[10px] font-bold uppercase ${unlocked ? 'bg-emerald-500/20 text-emerald-300' : 'bg-[var(--hp-bg-deep)] text-[var(--hp-muted)]'}`}>
                              {unlocked ? 'Unlocked' : `Lv.${tier.level}`}
                            </span>
                          </div>
                          <p className="mt-1 text-xs text-[var(--hp-muted)]">{tier.perks}</p>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Right Expandable Members Panel (desktop inline, mobile slide-over drawer) */}
          {membersOpen && (
            <>
              <aside className="hidden h-full w-64 shrink-0 border-l border-[var(--hp-border)] md:flex md:flex-col">
                {renderMembersPanelContent()}
              </aside>
              <div className="absolute inset-0 z-40 flex justify-end md:hidden" {...membersDrawerSwipe.handlers}>
                <button
                  type="button"
                  aria-label="Dismiss members drawer"
                  onClick={() => setMembersOpen(false)}
                  className="hp-backdrop-in flex-1 bg-black/55 backdrop-blur-[2px]"
                />
                <div className="hp-drawer-right-in h-full w-[280px] max-w-[85vw] border-l border-[var(--hp-border-strong)] shadow-2xl">
                  {renderMembersPanelContent()}
                </div>
              </div>
            </>
          )}
        </div>
      ) : null}

      {/* CREATE COMMUNITY MODAL */}
      {createOpen && (
        <div role="dialog" aria-modal="true" className="fixed inset-0 z-[80] flex items-center justify-center bg-black/75 p-4" onClick={() => setCreateOpen(false)}>
          <form onClick={(e) => e.stopPropagation()} onSubmit={handleCreateGroup} className="w-full max-w-md space-y-4 rounded-2xl border border-[var(--hp-border-strong)] bg-[var(--hp-surface)] p-6 text-[var(--hp-text)] shadow-2xl">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-black">Create a Community</h2>
              <button type="button" onClick={() => setCreateOpen(false)} className="text-[var(--hp-muted)] hover:text-[var(--hp-text)]"><X className="h-5 w-5" /></button>
            </div>
            <input required value={newGroupName} onChange={(e) => setNewGroupName(e.target.value)} placeholder="Community name" className="min-h-[42px] w-full rounded-xl border border-[var(--hp-border)] bg-[var(--hp-bg-deep)] px-3.5 text-sm text-[var(--hp-text)]" />
            <div className="grid grid-cols-2 gap-2">
              <input value={newGroupCategory} onChange={(e) => setNewGroupCategory(e.target.value)} placeholder="Category" className="min-h-[42px] rounded-xl border border-[var(--hp-border)] bg-[var(--hp-bg-deep)] px-3 text-sm text-[var(--hp-text)]" />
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
            <textarea rows={3} value={newGroupDesc} onChange={(e) => setNewGroupDesc(e.target.value)} placeholder="What is this community about?" className="w-full rounded-xl border border-[var(--hp-border)] bg-[var(--hp-bg-deep)] p-3 text-sm text-[var(--hp-text)]" />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setCreateOpen(false)} className="min-h-[40px] rounded-xl px-4 text-xs text-[var(--hp-muted)]">Cancel</button>
              <button type="submit" className="min-h-[40px] rounded-xl bg-[var(--hp-accent)] px-5 text-xs font-bold text-[var(--hp-accent-text)]">Create Community</button>
            </div>
          </form>
        </div>
      )}

      {/* CREATE CHANNEL MODAL */}
      {createChannelOpen && (
        <div role="dialog" aria-modal="true" className="fixed inset-0 z-[80] flex items-center justify-center bg-black/75 p-4" onClick={() => setCreateChannelOpen(false)}>
          <form onClick={(e) => e.stopPropagation()} onSubmit={handleCreateChannel} className="w-full max-w-md space-y-4 rounded-2xl border border-[var(--hp-border-strong)] bg-[var(--hp-surface)] p-6 text-[var(--hp-text)] shadow-2xl">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-black">Create Channel</h2>
              <button type="button" onClick={() => setCreateChannelOpen(false)} className="text-[var(--hp-muted)]"><X className="h-5 w-5" /></button>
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
                  {k === 'voice' ? 'Voice Channel' : k}
                </button>
              ))}
            </div>
            <input required value={newChannelName} onChange={(e) => setNewChannelName(e.target.value)} placeholder="channel-name" className="min-h-[42px] w-full rounded-xl border border-[var(--hp-border)] bg-[var(--hp-bg-deep)] px-3.5 text-sm text-[var(--hp-text)]" />
            <input value={newChannelCategory} onChange={(e) => setNewChannelCategory(e.target.value)} placeholder="Category" className="min-h-[42px] w-full rounded-xl border border-[var(--hp-border)] bg-[var(--hp-bg-deep)] px-3.5 text-sm text-[var(--hp-text)]" />
            <input value={newChannelDesc} onChange={(e) => setNewChannelDesc(e.target.value)} placeholder="Short topic description..." className="min-h-[42px] w-full rounded-xl border border-[var(--hp-border)] bg-[var(--hp-bg-deep)] px-3.5 text-sm text-[var(--hp-text)]" />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setCreateChannelOpen(false)} className="min-h-[40px] rounded-xl px-4 text-xs text-[var(--hp-muted)]">Cancel</button>
              <button type="submit" className="min-h-[40px] rounded-xl bg-[var(--hp-accent)] px-5 text-xs font-bold text-[var(--hp-accent-text)]">Create</button>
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
