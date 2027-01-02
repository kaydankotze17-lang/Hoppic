/**
 * @file src/components/InboxView.tsx
 * @description TikTok-style dedicated messaging workspace with full-screen mobile thread view,
 * real-time WebSocket + SSE updates, typing indicators, read receipts, reactions, replies,
 * image/video sharing, shared feed video cards, and Klipy/GIPHY GIF picker integration.
 */

import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Bell,
  BellOff,
  Check,
  CheckCheck,
  ChevronLeft,
  Copy,
  Film,
  Flag,
  Image as ImageIcon,
  Loader2,
  Lock,
  MessageSquare,
  Mic,
  MoreVertical,
  Phone,
  Play,
  Plus,
  Reply,
  RotateCcw,
  Search,
  Send,
  ShieldCheck,
  Sparkles,
  Trash2,
  Undo2,
  Video,
  X,
} from 'lucide-react';
import { apiRequest, ApiError, getStoredSessionToken } from '../lib/api';
import { getCalendarDayKey, shouldGroupMessages } from '../shared/messaging';
import { scanForSecrets, type SecretFinding } from '../shared/security';
import type {
  DirectMessageRecord,
  DirectThreadRecord,
  GifItem,
  PrivateAccountDetails,
} from '../shared/types';
import { formatChatDateSeparator, formatCommentDateTime } from '../shared/videoPlayback';
import { ChatMarkdown } from './ChatMarkdown';
import { GifPickerModal } from './GifPickerModal';
import { SecretWarningDialog } from './SecretWarningDialog';
import { SharedVideoCard } from './SharedVideoCard';
import { VoiceMessageBubble, VoiceMessageRecorder } from './VoiceMessageWidgets';
import { SwipeableRow } from './ui/SwipeableRow';
import { useHorizontalSwipe } from '../hooks/useSwipeGesture';
import { isLeftEdgeTouch } from '../shared/gestures';

interface InboxViewProps {
  currentUser: PrivateAccountDetails | null;
  initialThreadId?: string | null;
  onConsumeInitialThreadId?: () => void;
  onMobileConversationChange?: (open: boolean) => void;
  onRequireAuth: () => void;
  onOpenSafetyCentre: () => void;
  onOpenVideoInFeed?: (videoId: string) => void;
  onOpenCreatorProfile?: (creatorId: string) => void;
  onNotificationsCleared?: () => void;
  onReportMessage?: (target: { targetType: 'message'; targetId: string; targetLabel: string }) => void;
  onStartDmCall?: (opts: {
    targetUserId: string;
    targetUsername: string;
    targetDisplayName: string;
    targetAvatarUrl?: string;
    mode: 'audio' | 'video';
  }) => void;
}

const REACTION_EMOJIS = ['❤️', '😂', '👍', '🔥', '😮'];

interface PendingMessagePayload {
  messageType: 'text' | 'image' | 'video' | 'gif' | 'shared_video' | 'voice';
  body?: string;
  mediaUrl?: string;
  mediaPosterUrl?: string;
  gifProvider?: 'klipy' | 'giphy';
  audioUrl?: string;
  audioDurationSec?: number;
  acknowledgeSecretWarning?: boolean;
}

function renderAvatar(
  avatarUrl: string | undefined,
  label: string,
  isSystem = false,
  online = false,
  size: 'md' | 'lg' = 'md',
) {
  const dims = size === 'lg' ? 'h-12 w-12' : 'h-10 w-10';
  const dotDims = size === 'lg' ? 'h-3 w-3' : 'h-2.5 w-2.5';
  return (
    <div className={`relative ${dims} shrink-0`}>
      <div
        className={`flex ${dims} items-center justify-center overflow-hidden rounded-full bg-[var(--hp-surface-2)] text-xs font-bold text-[var(--hp-text)] ring-1 ring-[var(--hp-border-strong)]`}
      >
        {isSystem ? (
          <ShieldCheck className="h-5 w-5 text-[var(--hp-text)]" />
        ) : avatarUrl ? (
          <img src={avatarUrl} alt={label} className="h-full w-full object-cover" />
        ) : (
          <span className="tracking-tight text-[var(--hp-text)]">
            {label.replace(/^@/, '').slice(0, 2).toUpperCase() || 'HP'}
          </span>
        )}
      </div>
      {online && !isSystem && (
        <span
          aria-label="Online"
          className={`absolute right-0 bottom-0 ${dotDims} rounded-full border-2 border-[var(--hp-bg)] bg-emerald-500`}
        />
      )}
    </div>
  );
}

export const InboxView: React.FC<InboxViewProps> = ({
  currentUser,
  initialThreadId = null,
  onConsumeInitialThreadId,
  onMobileConversationChange,
  onRequireAuth,
  onOpenSafetyCentre,
  onOpenVideoInFeed,
  onOpenCreatorProfile,
  onNotificationsCleared,
  onReportMessage,
  onStartDmCall,
}) => {
  const [threads, setThreads] = useState<DirectThreadRecord[]>([]);
  const [messages, setMessages] = useState<DirectMessageRecord[]>([]);
  const [selectedThreadId, setSelectedThreadId] = useState<string | null>(initialThreadId);
  const [mobileThreadOpen, setMobileThreadOpen] = useState(Boolean(initialThreadId));
  const [tab, setTab] = useState<'all' | 'requests' | 'online'>('all');
  const [search, setSearch] = useState('');
  const [draft, setDraft] = useState('');
  const [newUsername, setNewUsername] = useState('');
  const [showNewThread, setShowNewThread] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [failedPayload, setFailedPayload] = useState<PendingMessagePayload | null>(null);
  const [sending, setSending] = useState(false);
  const [uploadingMedia, setUploadingMedia] = useState(false);
  const [gifModalOpen, setGifModalOpen] = useState(false);
  const [replyingTo, setReplyingTo] = useState<DirectMessageRecord | null>(null);
  const [contextMenuMsgId, setContextMenuMsgId] = useState<string | null>(null);
  const [threadMenuOpen, setThreadMenuOpen] = useState(false);
  const [msgSearchOpen, setMsgSearchOpen] = useState(false);
  const [msgSearchQuery, setMsgSearchQuery] = useState('');
  const [mutedThreadIds, setMutedThreadIds] = useState<string[]>(() => {
    try {
      const raw = window.localStorage.getItem('hoppic_muted_threads');
      return raw ? (JSON.parse(raw) as string[]) : [];
    } catch {
      return [];
    }
  });
  const [copiedNotice, setCopiedNotice] = useState(false);
  const [typingByThread, setTypingByThread] = useState<Record<string, { username: string; until: number }>>({});
  const [hasMoreHistory, setHasMoreHistory] = useState(false);
  const [loadingOlder, setLoadingOlder] = useState(false);

  const [secretFindings, setSecretFindings] = useState<SecretFinding[]>([]);
  const [secretWarningOpen, setSecretWarningOpen] = useState(false);

  const scrollFeedRef = useRef<HTMLDivElement | null>(null);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const mediaInputRef = useRef<HTMLInputElement | null>(null);
  const lastTypingSentRef = useRef<number>(0);
  const isNearBottomRef = useRef(true);
  const skipNextAutoScrollRef = useRef(false);
  const prevThreadIdRef = useRef<string | null>(null);
  const msgHoldTimerRef = useRef<number | null>(null);
  const suppressBubbleClickRef = useRef(false);

  const threadBackSwipe = useHorizontalSwipe({
    minDistance: 68,
    minFlickDistance: 38,
    minVelocity: 0.44,
    disabled: !mobileThreadOpen,
    canStart: (startX) => {
      if (typeof window === 'undefined' || window.innerWidth >= 1024) return false;
      return isLeftEdgeTouch(startX, 46);
    },
    onSwipeRight: () => setMobileThreadOpen(false),
  });

  const loadInbox = useCallback(
    async (threadIdToFetch?: string | null) => {
      if (!currentUser) return;
      try {
        const qs = threadIdToFetch
          ? `?threadId=${encodeURIComponent(threadIdToFetch)}&limit=50`
          : '';
        const res = await apiRequest<{
          threads: DirectThreadRecord[];
          messages: DirectMessageRecord[];
          hasMoreMessages?: boolean;
        }>(`/api/inbox${qs}`);
        setThreads(res.threads);
        if (threadIdToFetch) {
          setMessages((prev) => {
            const otherMsgs = prev.filter((m) => m.threadId !== threadIdToFetch);
            return [...otherMsgs, ...res.messages];
          });
          setHasMoreHistory(Boolean(res.hasMoreMessages));
        } else {
          setMessages(res.messages);
        }
        setSelectedThreadId((prevId) => {
          if (initialThreadId && res.threads.some((t) => t.id === initialThreadId)) {
            return initialThreadId;
          }
          if (prevId && res.threads.some((t) => t.id === prevId)) return prevId;
          return res.threads[0]?.id || null;
        });
      } catch {
        // handled cleanly
      }
    },
    [currentUser?.id, initialThreadId],
  );

  useEffect(() => {
    void loadInbox(initialThreadId || undefined);
  }, [loadInbox]);

  useEffect(() => {
    if (!initialThreadId) return;
    setSelectedThreadId(initialThreadId);
    setMobileThreadOpen(true);
    setTab('all');
    void loadInbox(initialThreadId);
    onConsumeInitialThreadId?.();
  }, [initialThreadId, loadInbox, onConsumeInitialThreadId]);

  useEffect(() => {
    onMobileConversationChange?.(mobileThreadOpen);
  }, [mobileThreadOpen, onMobileConversationChange]);

  useEffect(() => {
    return () => {
      onMobileConversationChange?.(false);
    };
  }, [onMobileConversationChange]);

  const markThreadRead = useCallback(
    async (threadId: string) => {
      if (!currentUser || !threadId) return;
      try {
        await apiRequest(`/api/inbox/threads/${threadId}/read`, { method: 'POST' });
        setThreads((prev) =>
          prev.map((t) => (t.id === threadId ? { ...t, unreadCount: 0 } : t)),
        );
      } catch {
        // ignore passive read error
      }
    },
    [currentUser],
  );

  useEffect(() => {
    if (!selectedThreadId || !currentUser) return;
    void markThreadRead(selectedThreadId);
  }, [selectedThreadId, currentUser, markThreadRead]);

  // Clear stuck activity notification counts when opening Inbox
  useEffect(() => {
    if (!currentUser?.id) return;
    void apiRequest('/api/notifications/mark-read', {
      method: 'POST',
      body: JSON.stringify({ includeMessages: false }),
    })
      .then(() => {
        onNotificationsCleared?.();
      })
      .catch(() => {
        // ignore passive error
      });
  }, [currentUser?.id, onNotificationsCleared]);

  async function handleMarkAllRead() {
    if (!currentUser) return;
    try {
      await apiRequest('/api/notifications/mark-read', {
        method: 'POST',
        body: JSON.stringify({ includeMessages: true }),
      });
      setThreads((prev) => prev.map((t) => ({ ...t, unreadCount: 0 })));
      onNotificationsCleared?.();
    } catch {
      // ignore
    }
  }

  // Prune expired typing indicators every 1.5s
  useEffect(() => {
    const timer = setInterval(() => {
      const now = Date.now();
      setTypingByThread((prev) => {
        let changed = false;
        const next: typeof prev = {};
        for (const [k, v] of Object.entries(prev)) {
          if (v.until > now) next[k] = v;
          else changed = true;
        }
        return changed ? next : prev;
      });
    }, 1500);
    return () => clearInterval(timer);
  }, []);

  // Real-time event handler shared by WebSocket + SSE
  const handleRealtimeEvent = useCallback(
    (evt: { type?: string; payload?: Record<string, unknown> }) => {
      if (!evt || !evt.type) return;
      const payload = evt.payload || {};
      if (evt.type === 'chat_message' && payload.message) {
        const msg = payload.message as DirectMessageRecord;
        setMessages((prev) => (prev.some((m) => m.id === msg.id) ? prev : [...prev, msg]));
        setThreads((prev) =>
          prev
            .map((t) => {
              if (t.id !== msg.threadId) return t;
              const isMine = msg.senderId === currentUser?.id;
              const isSelected = msg.threadId === selectedThreadId;
              return {
                ...t,
                lastMessagePreview:
                  msg.body ||
                  (msg.messageType === 'gif'
                    ? 'Sent a GIF'
                    : msg.messageType === 'image'
                    ? 'Sent a photo'
                    : msg.messageType === 'video'
                    ? 'Sent a video clip'
                    : msg.messageType === 'voice'
                    ? 'Sent a voice message'
                    : msg.sharedVideoSnapshot
                    ? `Shared: ${msg.sharedVideoSnapshot.title}`
                    : 'New message'),
                updatedAt: msg.createdAt,
                unreadCount: !isMine && !isSelected ? (t.unreadCount || 0) + 1 : 0,
              };
            })
            .sort((a, b) => Date.parse(b.updatedAt || '') - Date.parse(a.updatedAt || '')),
        );
        if (msg.threadId === selectedThreadId && msg.senderId !== currentUser?.id) {
          void markThreadRead(msg.threadId);
        }
      } else if (evt.type === 'typing' && typeof payload.threadId === 'string') {
        const tid = payload.threadId;
        const uid = String(payload.userId || '');
        const uname = String(payload.username || 'Someone');
        if (uid && uid !== currentUser?.id) {
          setTypingByThread((prev) => ({
            ...prev,
            [tid]: {
              username: uname,
              until: payload.isTyping ? Date.now() + 4500 : 0,
            },
          }));
        }
      } else if (evt.type === 'chat_reaction' && typeof payload.messageId === 'string') {
        const mid = payload.messageId;
        const reactions = (payload.reactions || {}) as Record<string, string[]>;
        setMessages((prev) =>
          prev.map((m) => (m.id === mid ? { ...m, reactions } : m)),
        );
      } else if (evt.type === 'chat_read' && typeof payload.threadId === 'string') {
        const readerId = String(payload.readerId || '');
        const messageIds = Array.isArray(payload.messageIds)
          ? (payload.messageIds as string[])
          : [];
        if (readerId) {
          setMessages((prev) =>
            prev.map((m) => {
              if (m.threadId !== payload.threadId) return m;
              if (messageIds.length > 0 && !messageIds.includes(m.id)) return m;
              const existing = Array.isArray(m.readByUserIds) ? m.readByUserIds : [];
              if (existing.includes(readerId)) return m;
              return { ...m, readByUserIds: [...existing, readerId] };
            }),
          );
        }
      } else if (evt.type === 'chat_delete' && typeof payload.messageId === 'string') {
        const mid = payload.messageId;
        setMessages((prev) => prev.filter((m) => m.id !== mid));
      }
    },
    [currentUser?.id, selectedThreadId, markThreadRead],
  );

  // Connect tokenized SSE stream + periodic sync for sub-second real-time chat
  useEffect(() => {
    if (!currentUser) return;
    let disposed = false;
    let sse: EventSource | null = null;
    const token = getStoredSessionToken();

    if (typeof EventSource !== 'undefined') {
      try {
        const sseUrl = token
          ? `/api/realtime/stream?token=${encodeURIComponent(token)}`
          : '/api/realtime/stream';
        sse = new EventSource(sseUrl);
        sse.onmessage = (e) => {
          if (disposed) return;
          try {
            handleRealtimeEvent(JSON.parse(e.data) as { type?: string; payload?: Record<string, unknown> });
          } catch {
            // ignore parse failure
          }
        };
      } catch {
        // ignore SSE setup failure; polling fallback below keeps messages fresh
      }
    }

    const pollInterval = window.setInterval(() => {
      void loadInbox();
    }, 12_000);

    return () => {
      disposed = true;
      window.clearInterval(pollInterval);
      if (sse) {
        sse.close();
        sse = null;
      }
    };
  }, [currentUser?.id, handleRealtimeEvent, loadInbox]);

  useEffect(() => {
    const threadChanged = prevThreadIdRef.current !== selectedThreadId;
    prevThreadIdRef.current = selectedThreadId;

    if (skipNextAutoScrollRef.current) {
      skipNextAutoScrollRef.current = false;
      return;
    }
    if (threadChanged || isNearBottomRef.current) {
      messagesEndRef.current?.scrollIntoView({
        behavior: threadChanged ? 'auto' : 'smooth',
        block: 'end',
      });
    }
  }, [selectedThreadId, messages.length]);

  if (!currentUser) {
    return (
      <div className="flex min-h-full w-full items-center justify-center bg-[var(--hp-bg)] px-4 py-16 pb-24">
        <div className="w-full max-w-md border-y border-[var(--hp-border)] py-10 text-center sm:rounded-2xl sm:border sm:bg-[var(--hp-surface)] sm:px-8">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--hp-surface-2)] text-[var(--hp-text)]">
            <MessageSquare className="h-5 w-5" />
          </div>
          <h1 className="mt-4 text-xl font-bold tracking-tight text-[var(--hp-text)]">
            Inbox &amp; Direct Messages
          </h1>
          <p className="mx-auto mt-2 max-w-xs text-sm leading-relaxed text-[var(--hp-muted)]">
            Sign in to chat in real time, send voice notes, share clips, and start calls.
          </p>
          <button
            type="button"
            onClick={onRequireAuth}
            className="mt-6 inline-flex min-h-[42px] items-center justify-center rounded-lg bg-[var(--hp-accent)] px-6 text-sm font-semibold text-[var(--hp-accent-text)] transition hover:opacity-90"
          >
            Sign In
          </button>
        </div>
      </div>
    );
  }

  const visibleThreads = threads.filter((t) => {
    if (tab === 'requests' && !t.isMessageRequest) return false;
    if (tab === 'all' && t.isMessageRequest) return false;
    if (tab === 'online' && !t.otherIsOnline) return false;
    if (search.trim()) {
      const q = search.toLowerCase();
      return (
        t.title.toLowerCase().includes(q) ||
        (t.otherDisplayName || '').toLowerCase().includes(q) ||
        t.lastMessagePreview.toLowerCase().includes(q)
      );
    }
    return true;
  });

  const activeThread = threads.find((t) => t.id === selectedThreadId) || visibleThreads[0] || null;
  const activeMessagesRaw = messages
    .filter((m) => m.threadId === activeThread?.id)
    .sort((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt));
  const activeMessages = msgSearchQuery.trim()
    ? activeMessagesRaw.filter((m) =>
        (m.body || '').toLowerCase().includes(msgSearchQuery.trim().toLowerCase()),
      )
    : activeMessagesRaw;
  const isActiveThreadMuted = Boolean(activeThread && mutedThreadIds.includes(activeThread.id));
  const contextMenuMsg = contextMenuMsgId
    ? activeMessagesRaw.find((m) => m.id === contextMenuMsgId) || null
    : null;

  const activeTyping = activeThread ? typingByThread[activeThread.id] : undefined;
  const showTypingBanner = Boolean(activeTyping && activeTyping.until > Date.now());

  function emitTypingPing() {
    if (!activeThread || activeThread.isTrustSafetySystem) return;
    const now = Date.now();
    if (now - lastTypingSentRef.current < 2200) return;
    lastTypingSentRef.current = now;
    apiRequest(`/api/inbox/threads/${activeThread.id}/typing`, { method: 'POST' }).catch(() => {});
  }

  async function handleStartConversation(e: React.FormEvent) {
    e.preventDefault();
    if (!newUsername.trim()) return;
    setError(null);
    try {
      const res = await apiRequest<{ thread: DirectThreadRecord }>('/api/inbox/threads', {
        method: 'POST',
        body: JSON.stringify({ username: newUsername.trim() }),
      });
      setNewUsername('');
      setShowNewThread(false);
      await loadInbox();
      setSelectedThreadId(res.thread.id);
      setMobileThreadOpen(true);
      setTab('all');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to start conversation.');
    }
  }

  async function sendPayload(payload: PendingMessagePayload) {
    if (!activeThread || sending) return;
    const cleanBody = (payload.body || '').trim();
    if (payload.messageType === 'text' && !cleanBody) return;

    if (cleanBody && !payload.acknowledgeSecretWarning) {
      const scan = scanForSecrets(cleanBody);
      if (scan.hasPotentialSecret) {
        setSecretFindings(scan.findings);
        setSecretWarningOpen(true);
        return;
      }
    }

    setError(null);
    setFailedPayload(null);
    setSending(true);
    isNearBottomRef.current = true;
    try {
      const res = await apiRequest<{ message: DirectMessageRecord }>(
        `/api/inbox/threads/${activeThread.id}/messages`,
        {
          method: 'POST',
          body: JSON.stringify({
            messageType: payload.messageType,
            body: cleanBody,
            mediaUrl: payload.mediaUrl,
            mediaPosterUrl: payload.mediaPosterUrl,
            gifProvider: payload.gifProvider,
            audioUrl: payload.audioUrl,
            audioDurationSec: payload.audioDurationSec,
            replyToId: replyingTo?.id || null,
            acknowledgeSecretWarning: Boolean(payload.acknowledgeSecretWarning),
          }),
        },
      );
      setMessages((prev) =>
        prev.some((m) => m.id === res.message.id) ? prev : [...prev, res.message],
      );
      setThreads((prev) =>
        prev.map((t) =>
          t.id === activeThread.id
            ? {
                ...t,
                lastMessagePreview:
                  res.message.body ||
                  (res.message.messageType === 'gif'
                    ? 'Sent a GIF'
                    : res.message.messageType === 'image'
                    ? 'Sent a photo'
                    : res.message.messageType === 'voice'
                    ? 'Sent a voice message'
                    : 'Sent a video clip'),
                updatedAt: res.message.createdAt,
              }
            : t,
        ),
      );
      if (payload.messageType === 'text') setDraft('');
      setReplyingTo(null);
      setSecretWarningOpen(false);
    } catch (err) {
      if (err instanceof ApiError && err.data.secretWarning) {
        setSecretFindings((err.data.findings as SecretFinding[]) || []);
        setSecretWarningOpen(true);
      } else {
        setFailedPayload(payload);
        setError(err instanceof Error ? err.message : 'Unable to send message.');
      }
    } finally {
      setSending(false);
    }
  }

  async function handleSelectMediaFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !activeThread) return;
    setUploadingMedia(true);
    setError(null);
    try {
      const form = new FormData();
      form.append('mediaFile', file);
      const uploaded = await apiRequest<{
        ok: boolean;
        mediaUrl: string;
        mediaKind: 'image' | 'video';
      }>('/api/inbox/media', {
        method: 'POST',
        body: form,
      });
      await sendPayload({
        messageType: uploaded.mediaKind,
        mediaUrl: uploaded.mediaUrl,
        body: draft.trim(),
      });
      setDraft('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to upload media attachment.');
    } finally {
      setUploadingMedia(false);
    }
  }

  async function handleToggleReaction(messageId: string, emoji: string) {
    setContextMenuMsgId(null);
    try {
      const res = await apiRequest<{ reactions: Record<string, string[]> }>(
        `/api/inbox/messages/${messageId}/react`,
        {
          method: 'POST',
          body: JSON.stringify({ emoji }),
        },
      );
      setMessages((prev) =>
        prev.map((m) => (m.id === messageId ? { ...m, reactions: res.reactions } : m)),
      );
    } catch {
      // ignore reaction error
    }
  }

  async function handleDeleteMessage(messageId: string, mode: 'self' | 'unsend') {
    setError(null);
    try {
      await apiRequest(`/api/inbox/messages/${messageId}/delete`, {
        method: 'POST',
        body: JSON.stringify({ mode }),
      });
      setMessages((prev) => prev.filter((m) => m.id !== messageId));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update message.');
    }
  }

  async function handleClearThread(threadId: string) {
    setError(null);
    setThreadMenuOpen(false);
    try {
      await apiRequest(`/api/inbox/threads/${threadId}/clear`, { method: 'POST' });
      setMobileThreadOpen(false);
      await loadInbox();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to clear conversation.');
    }
  }

  function toggleMuteThread(threadId: string) {
    setMutedThreadIds((prev) => {
      const next = prev.includes(threadId)
        ? prev.filter((id) => id !== threadId)
        : [...prev, threadId];
      try {
        window.localStorage.setItem('hoppic_muted_threads', JSON.stringify(next));
      } catch {
        // ignore storage quota errors
      }
      return next;
    });
    setThreadMenuOpen(false);
  }

  function startMsgHold(messageId: string) {
    if (msgHoldTimerRef.current) {
      window.clearTimeout(msgHoldTimerRef.current);
      msgHoldTimerRef.current = null;
    }
    msgHoldTimerRef.current = window.setTimeout(() => {
      suppressBubbleClickRef.current = true;
      setContextMenuMsgId(messageId);
    }, 320);
  }

  function cancelMsgHold() {
    if (msgHoldTimerRef.current) {
      window.clearTimeout(msgHoldTimerRef.current);
      msgHoldTimerRef.current = null;
    }
  }

  async function handleLoadOlderMessages() {
    if (!activeThread || loadingOlder || activeMessages.length === 0) return;
    const container = scrollFeedRef.current;
    const prevScrollHeight = container?.scrollHeight || 0;
    const prevScrollTop = container?.scrollTop || 0;
    setLoadingOlder(true);
    try {
      const oldest = activeMessages[0].createdAt;
      const res = await apiRequest<{
        messages: DirectMessageRecord[];
        hasMoreMessages?: boolean;
      }>(
        `/api/inbox?threadId=${encodeURIComponent(activeThread.id)}&before=${encodeURIComponent(oldest)}&limit=40`,
      );
      skipNextAutoScrollRef.current = true;
      setMessages((prev) => {
        const ids = new Set(prev.map((m) => m.id));
        const older = res.messages.filter((m) => !ids.has(m.id));
        return [...older, ...prev];
      });
      setHasMoreHistory(Boolean(res.hasMoreMessages));
      requestAnimationFrame(() => {
        if (scrollFeedRef.current) {
          const delta = scrollFeedRef.current.scrollHeight - prevScrollHeight;
          scrollFeedRef.current.scrollTop = prevScrollTop + Math.max(0, delta);
        }
      });
    } catch {
      // ignore
    } finally {
      setLoadingOlder(false);
    }
  }

  const totalUnread = threads.reduce((acc, t) => acc + (t.unreadCount || 0), 0);
  const requestsCount = threads.filter((t) => t.isMessageRequest).length;
  const onlineThreads = threads.filter((t) => t.otherIsOnline && !t.isTrustSafetySystem);

  return (
    <div
      className={`flex w-full max-w-none flex-col overflow-hidden bg-[var(--hp-bg)] ${
        mobileThreadOpen ? 'hp-app-shell' : 'hp-below-nav'
      }`}
    >
      {/* Full-Height Split Messaging Workspace */}
      <div className="grid min-h-0 flex-1 grid-cols-1 overflow-hidden bg-[var(--hp-bg)] lg:grid-cols-12">
        {/* LEFT PANE: CONVERSATION LIST */}
        <section
          className={`flex min-h-0 flex-col border-r border-[var(--hp-border)] bg-[var(--hp-bg)] lg:col-span-4 xl:col-span-4 ${
            mobileThreadOpen ? 'hidden lg:flex' : 'flex'
          }`}
        >
          {/* Clean Header */}
          <div className="flex shrink-0 items-center justify-between gap-3 px-4 pt-4 pb-3">
            <div className="min-w-0">
              <div className="flex items-baseline gap-2.5">
                <h1 className="text-xl font-bold tracking-tight text-[var(--hp-text)]">Inbox</h1>
                {totalUnread > 0 && (
                  <span className="font-mono-nums text-xs font-semibold text-[var(--hp-muted)]">
                    {totalUnread} unread
                  </span>
                )}
              </div>
            </div>
            <div className="flex shrink-0 items-center gap-1.5">
              {totalUnread > 0 && (
                <button
                  type="button"
                  onClick={() => void handleMarkAllRead()}
                  title="Mark all read"
                  aria-label="Mark all notifications and messages read"
                  className="flex h-8 w-8 items-center justify-center rounded-lg text-[var(--hp-muted)] transition hover:bg-[var(--hp-surface)] hover:text-[var(--hp-text)]"
                >
                  <CheckCheck className="h-4 w-4" />
                </button>
              )}
              <button
                type="button"
                onClick={onOpenSafetyCentre}
                title="Safety Centre"
                aria-label="Open Safety Centre"
                className="flex h-8 w-8 items-center justify-center rounded-lg text-[var(--hp-muted)] transition hover:bg-[var(--hp-surface)] hover:text-[var(--hp-text)]"
              >
                <ShieldCheck className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => setShowNewThread((v) => !v)}
                aria-label="New message"
                className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-[var(--hp-accent)] px-3 text-xs font-semibold text-[var(--hp-accent-text)] transition hover:opacity-90"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>New</span>
              </button>
            </div>
          </div>

          {showNewThread && (
            <form
              onSubmit={handleStartConversation}
              className="flex shrink-0 items-center gap-2 border-y border-[var(--hp-border)] bg-[var(--hp-surface)] px-4 py-2.5"
            >
              <input
                type="text"
                autoFocus
                value={newUsername}
                onChange={(e) => setNewUsername(e.target.value)}
                placeholder="Enter @username"
                className="min-h-[36px] min-w-0 flex-1 rounded-lg border border-[var(--hp-border)] bg-[var(--hp-bg)] px-3 text-xs text-[var(--hp-text)] placeholder:text-[var(--hp-muted)] focus:border-[var(--hp-border-strong)] focus:outline-none"
              />
              <button
                type="submit"
                className="min-h-[36px] rounded-lg bg-[var(--hp-accent)] px-3.5 text-xs font-semibold text-[var(--hp-accent-text)] transition hover:opacity-90"
              >
                Chat
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowNewThread(false);
                  setNewUsername('');
                }}
                aria-label="Cancel new chat"
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-[var(--hp-muted)] hover:bg-[var(--hp-surface-2)] hover:text-[var(--hp-text)]"
              >
                <X className="h-4 w-4" />
              </button>
            </form>
          )}

          {/* Search & Segmented Underline Tabs */}
          <div className="shrink-0 border-b border-[var(--hp-border)]">
            <div className="px-4 pb-2.5">
              <div className="flex items-center gap-2 rounded-xl border border-[var(--hp-border)] bg-[var(--hp-surface)] px-3 transition focus-within:border-[var(--hp-border-strong)]">
                <Search className="h-3.5 w-3.5 shrink-0 text-[var(--hp-muted)]" />
                <input
                  type="search"
                  aria-label="Search inbox conversations"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search conversations..."
                  className="min-h-[36px] w-full bg-transparent text-xs text-[var(--hp-text)] placeholder:text-[var(--hp-muted)] focus:outline-none"
                />
              </div>
            </div>

            <div className="flex items-center px-2">
              {(
                [
                  { id: 'all', label: 'Primary', count: 0 },
                  { id: 'online', label: 'Online', count: onlineThreads.length },
                  { id: 'requests', label: 'Requests', count: requestsCount },
                ] as const
              ).map((item) => {
                const active = tab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setTab(item.id)}
                    className={`relative flex min-h-[38px] flex-1 items-center justify-center gap-1.5 text-xs font-semibold transition-colors ${
                      active
                        ? 'text-[var(--hp-text)]'
                        : 'text-[var(--hp-muted)] hover:text-[var(--hp-text)]'
                    }`}
                  >
                    <span>{item.label}</span>
                    {item.count > 0 && (
                      <span className="font-mono-nums text-[10px] text-[var(--hp-muted)]">
                        {item.count}
                      </span>
                    )}
                    {active && (
                      <span className="absolute right-4 bottom-0 left-4 h-[2px] rounded-full bg-[var(--hp-accent)]" />
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Horizontal Scrollable Active Now Strip */}
          {onlineThreads.length > 0 && !search.trim() && (
            <div className="shrink-0 border-b border-[var(--hp-border)] px-4 py-3">
              <div className="mb-2 text-[10px] font-semibold uppercase tracking-wider text-[var(--hp-muted)]">
                Active now
              </div>
              <div className="no-scrollbar flex items-center gap-3 overflow-x-auto pb-0.5">
                {onlineThreads.slice(0, 14).map((t) => (
                  <button
                    key={`online_${t.id}`}
                    type="button"
                    onClick={() => {
                      setSelectedThreadId(t.id);
                      setMobileThreadOpen(true);
                      void loadInbox(t.id);
                    }}
                    className="flex w-12 shrink-0 flex-col items-center gap-1 text-center transition hover:opacity-85"
                  >
                    {renderAvatar(t.otherAvatarUrl, t.otherDisplayName || t.title, false, true)}
                    <span className="w-full truncate text-[10px] font-medium text-[var(--hp-muted)]">
                      {(t.otherDisplayName || t.title).replace(/^@/, '').split(' ')[0]}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Thread List */}
          <div className="hp-scroll-contain min-h-0 flex-1 overflow-y-auto">
            {visibleThreads.length === 0 ? (
              <div className="flex h-full min-h-[220px] flex-col items-center justify-center px-6 py-10 text-center">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--hp-surface)] text-[var(--hp-muted)]">
                  <MessageSquare className="h-4 w-4" />
                </div>
                <p className="mt-3 text-sm font-semibold text-[var(--hp-text)]">
                  {search.trim()
                    ? 'No matching chats'
                    : tab === 'online'
                    ? 'No one online right now'
                    : tab === 'requests'
                    ? 'No message requests'
                    : 'No conversations yet'}
                </p>
                <p className="mt-1 max-w-[220px] text-xs text-[var(--hp-muted)]">
                  {search.trim()
                    ? 'Try a different username or keyword.'
                    : tab === 'all'
                    ? 'Start a conversation with any creator using @username.'
                    : 'Check back later when friends come online.'}
                </p>
                {tab === 'all' && !search.trim() && (
                  <button
                    type="button"
                    onClick={() => setShowNewThread(true)}
                    className="mt-4 inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-[var(--hp-border-strong)] bg-[var(--hp-surface)] px-3.5 text-xs font-semibold text-[var(--hp-text)] transition hover:bg-[var(--hp-surface-2)]"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>Start a chat</span>
                  </button>
                )}
              </div>
            ) : (
              <div className="divide-y divide-[var(--hp-border)]/60">
                {visibleThreads.map((t) => {
                  const selected = activeThread?.id === t.id;
                  const unread = (t.unreadCount || 0) > 0;
                  const isTyping =
                    Boolean(typingByThread[t.id]?.until > Date.now()) ||
                    (t.typingUserIds?.length || 0) > 0;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => {
                        setSelectedThreadId(t.id);
                        setMobileThreadOpen(true);
                        setReplyingTo(null);
                        setThreadMenuOpen(false);
                        setMsgSearchOpen(false);
                        setMsgSearchQuery('');
                        void loadInbox(t.id);
                      }}
                      className={`relative flex w-full items-center gap-3 px-4 py-3 text-left transition-colors ${
                        selected
                          ? 'bg-[var(--hp-surface)]'
                          : 'hover:bg-[var(--hp-surface)]/55'
                      }`}
                    >
                      {selected && (
                        <span className="absolute top-2.5 bottom-2.5 left-0 w-[3px] rounded-r-full bg-[var(--hp-accent)]" />
                      )}
                      {renderAvatar(
                        t.otherAvatarUrl,
                        t.otherDisplayName || t.title,
                        t.isTrustSafetySystem,
                        Boolean(t.otherIsOnline),
                      )}
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <span
                            className={`truncate text-sm ${
                              unread ? 'font-bold text-[var(--hp-text)]' : 'font-semibold text-[var(--hp-text)]'
                            }`}
                          >
                            {t.otherDisplayName || t.title}
                          </span>
                          <span className="shrink-0 font-mono-nums text-[10px] text-[var(--hp-muted)]">
                            {formatCommentDateTime(t.updatedAt)}
                          </span>
                        </div>
                        <div className="mt-0.5 flex items-center justify-between gap-2">
                          <p
                            className={`truncate text-xs ${
                              isTyping
                                ? 'font-medium text-[var(--hp-text)]'
                                : unread
                                ? 'font-medium text-[var(--hp-text)]'
                                : 'text-[var(--hp-muted)]'
                            }`}
                          >
                            {isTyping ? 'Typing...' : t.lastMessagePreview}
                          </p>
                          {unread && (
                            <span className="flex h-4 min-w-[16px] shrink-0 items-center justify-center rounded-full bg-[var(--hp-accent)] px-1 font-mono-nums text-[10px] font-bold text-[var(--hp-accent-text)]">
                              {t.unreadCount}
                            </span>
                          )}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </section>

        {/* RIGHT PANE: CONVERSATION WORKSPACE */}
        <section
          {...threadBackSwipe.handlers}
          className={`relative flex min-h-0 flex-col bg-[var(--hp-bg-deep)] lg:col-span-8 xl:col-span-8 ${
            mobileThreadOpen ? 'hp-drawer-right-in flex' : 'hidden lg:flex'
          }`}
        >
          {activeThread ? (
            <>
              {/* Clean Conversation Header */}
              <div className="relative z-20 flex shrink-0 items-center justify-between gap-2 border-b border-[var(--hp-border)] bg-[var(--hp-bg)] px-3 py-2.5 sm:px-5">
                <div className="flex min-w-0 items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => setMobileThreadOpen(false)}
                    aria-label="Back to messages list"
                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-[var(--hp-text)] transition hover:bg-[var(--hp-surface)] lg:hidden"
                  >
                    <ChevronLeft className="h-5 w-5" />
                  </button>
                  {renderAvatar(
                    activeThread.otherAvatarUrl,
                    activeThread.otherDisplayName || activeThread.title,
                    activeThread.isTrustSafetySystem,
                    Boolean(activeThread.otherIsOnline),
                  )}
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      {activeThread.otherUserId && onOpenCreatorProfile ? (
                        <button
                          type="button"
                          onClick={() => onOpenCreatorProfile(activeThread.otherUserId!)}
                          className="truncate text-sm font-bold text-[var(--hp-text)] hover:underline"
                        >
                          {activeThread.otherDisplayName || activeThread.title}
                        </button>
                      ) : (
                        <span className="truncate text-sm font-bold text-[var(--hp-text)]">
                          {activeThread.title}
                        </span>
                      )}
                      {isActiveThreadMuted && (
                        <BellOff className="h-3.5 w-3.5 shrink-0 text-[var(--hp-muted)]" aria-label="Muted" />
                      )}
                      {activeThread.isTrustSafetySystem && (
                        <span className="text-[10px] font-semibold uppercase tracking-wide text-[var(--hp-muted)]">
                          Official
                        </span>
                      )}
                    </div>
                    <div className="truncate text-[11px] text-[var(--hp-muted)]">
                      {showTypingBanner
                        ? 'Typing...'
                        : activeThread.isTrustSafetySystem
                        ? 'System notices · Read-only'
                        : activeThread.otherIsOnline
                        ? 'Active now'
                        : activeThread.otherLastSeenAt
                        ? `Active ${formatCommentDateTime(activeThread.otherLastSeenAt)}`
                        : activeThread.title}
                    </div>
                  </div>
                </div>

                {!activeThread.isTrustSafetySystem && (
                  <div className="relative flex shrink-0 items-center gap-0.5">
                    {activeThread.otherUserId && onStartDmCall && (
                      <>
                        <button
                          type="button"
                          onClick={() =>
                            onStartDmCall({
                              targetUserId: activeThread.otherUserId!,
                              targetUsername: activeThread.title.replace(/^@/, ''),
                              targetDisplayName: activeThread.otherDisplayName || activeThread.title,
                              targetAvatarUrl: activeThread.otherAvatarUrl,
                              mode: 'audio',
                            })
                          }
                          title="Voice call"
                          aria-label="Start voice call"
                          className="flex h-9 w-9 items-center justify-center rounded-lg text-[var(--hp-text)] transition hover:bg-[var(--hp-surface)]"
                        >
                          <Phone className="h-[18px] w-[18px]" />
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            onStartDmCall({
                              targetUserId: activeThread.otherUserId!,
                              targetUsername: activeThread.title.replace(/^@/, ''),
                              targetDisplayName: activeThread.otherDisplayName || activeThread.title,
                              targetAvatarUrl: activeThread.otherAvatarUrl,
                              mode: 'video',
                            })
                          }
                          title="Video call"
                          aria-label="Start video call"
                          className="flex h-9 w-9 items-center justify-center rounded-lg text-[var(--hp-text)] transition hover:bg-[var(--hp-surface)]"
                        >
                          <Video className="h-[19px] w-[19px]" />
                        </button>
                      </>
                    )}
                    <button
                      type="button"
                      onClick={() => setThreadMenuOpen((v) => !v)}
                      aria-label="Chat options"
                      aria-expanded={threadMenuOpen}
                      className={`flex h-9 w-9 items-center justify-center rounded-lg text-[var(--hp-text)] transition ${
                        threadMenuOpen ? 'bg-[var(--hp-surface-2)]' : 'hover:bg-[var(--hp-surface)]'
                      }`}
                    >
                      <MoreVertical className="h-[18px] w-[18px]" />
                    </button>

                    {threadMenuOpen && (
                      <>
                        <button
                          type="button"
                          aria-label="Close chat options"
                          onClick={() => setThreadMenuOpen(false)}
                          className="fixed inset-0 z-10 cursor-default"
                        />
                        <div
                          role="menu"
                          className="absolute top-11 right-0 z-20 w-56 overflow-hidden rounded-xl border border-[var(--hp-border-strong)] bg-[var(--hp-surface-elevated)] py-1.5 text-sm shadow-2xl"
                        >
                          <button
                            type="button"
                            role="menuitem"
                            onClick={() => toggleMuteThread(activeThread.id)}
                            className="flex w-full items-center gap-3 px-4 py-2.5 text-left text-[13px] font-medium text-[var(--hp-text)] transition hover:bg-[var(--hp-surface-2)]"
                          >
                            {isActiveThreadMuted ? (
                              <Bell className="h-4 w-4 text-[var(--hp-muted)]" />
                            ) : (
                              <BellOff className="h-4 w-4 text-[var(--hp-muted)]" />
                            )}
                            <span>{isActiveThreadMuted ? 'Unmute notifications' : 'Mute notifications'}</span>
                          </button>
                          <button
                            type="button"
                            role="menuitem"
                            onClick={() => {
                              setMsgSearchOpen(true);
                              setThreadMenuOpen(false);
                            }}
                            className="flex w-full items-center gap-3 px-4 py-2.5 text-left text-[13px] font-medium text-[var(--hp-text)] transition hover:bg-[var(--hp-surface-2)]"
                          >
                            <Search className="h-4 w-4 text-[var(--hp-muted)]" />
                            <span>Search messages</span>
                          </button>
                          <div className="my-1 border-t border-[var(--hp-border)]" />
                          <button
                            type="button"
                            role="menuitem"
                            onClick={() => void handleClearThread(activeThread.id)}
                            className="flex w-full items-center gap-3 px-4 py-2.5 text-left text-[13px] font-medium text-[var(--hp-danger-text)] transition hover:bg-[var(--hp-danger-bg)]"
                          >
                            <Trash2 className="h-4 w-4" />
                            <span>Delete chat</span>
                          </button>
                        </div>
                      </>
                    )}
                  </div>
                )}
              </div>

              {/* Optional inline message search bar */}
              {msgSearchOpen && (
                <div className="flex shrink-0 items-center gap-2 border-b border-[var(--hp-border)] bg-[var(--hp-surface)] px-4 py-2">
                  <Search className="h-4 w-4 shrink-0 text-[var(--hp-muted)]" />
                  <input
                    type="search"
                    autoFocus
                    value={msgSearchQuery}
                    onChange={(e) => setMsgSearchQuery(e.target.value)}
                    placeholder="Search in this conversation..."
                    className="min-w-0 flex-1 bg-transparent text-xs text-[var(--hp-text)] placeholder:text-[var(--hp-muted)] focus:outline-none"
                  />
                  <button
                    type="button"
                    aria-label="Close message search"
                    onClick={() => {
                      setMsgSearchQuery('');
                      setMsgSearchOpen(false);
                    }}
                    className="flex h-7 w-7 items-center justify-center rounded-lg text-[var(--hp-muted)] hover:bg-[var(--hp-surface-2)] hover:text-[var(--hp-text)]"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              )}

              {copiedNotice && (
                <div className="pointer-events-none absolute top-16 left-1/2 z-30 -translate-x-1/2 rounded-lg border border-[var(--hp-border-strong)] bg-[var(--hp-surface-elevated)] px-3.5 py-1.5 text-xs font-medium text-[var(--hp-text)] shadow-lg">
                  Message copied
                </div>
              )}

              {/* Message Feed */}
              <div
                ref={scrollFeedRef}
                onScroll={(e) => {
                  const el = e.currentTarget;
                  const dist = el.scrollHeight - el.scrollTop - el.clientHeight;
                  isNearBottomRef.current = dist < 140;
                }}
                className="hp-scroll-contain min-h-0 flex-1 space-y-1.5 overflow-y-auto overflow-x-hidden px-3.5 py-4 sm:px-6"
              >
                {hasMoreHistory && (
                  <div className="flex justify-center pb-2">
                    <button
                      type="button"
                      disabled={loadingOlder}
                      onClick={() => void handleLoadOlderMessages()}
                      className="rounded-lg border border-[var(--hp-border)] bg-[var(--hp-surface)] px-3 py-1.5 text-xs font-medium text-[var(--hp-muted)] transition hover:text-[var(--hp-text)]"
                    >
                      {loadingOlder ? 'Loading older...' : 'Load older messages'}
                    </button>
                  </div>
                )}

                {activeMessages.length === 0 ? (
                  <div className="flex h-full min-h-[240px] flex-col items-center justify-center text-center">
                    {renderAvatar(
                      activeThread.otherAvatarUrl,
                      activeThread.otherDisplayName || activeThread.title,
                      activeThread.isTrustSafetySystem,
                      Boolean(activeThread.otherIsOnline),
                      'lg',
                    )}
                    <h2 className="mt-3 text-sm font-bold text-[var(--hp-text)]">
                      {activeThread.otherDisplayName || activeThread.title}
                    </h2>
                    <p className="mt-1 max-w-xs text-xs text-[var(--hp-muted)]">
                      {msgSearchQuery.trim()
                        ? 'No matching messages found in this conversation.'
                        : 'Say hello, drop a GIF, or send a voice note to get started.'}
                    </p>
                  </div>
                ) : (
                  activeMessages.map((m, idx) => {
                    const prevMsg = idx > 0 ? activeMessages[idx - 1] : undefined;
                    const nextMsg = idx < activeMessages.length - 1 ? activeMessages[idx + 1] : undefined;
                    const showDateDivider =
                      !prevMsg || getCalendarDayKey(prevMsg.createdAt) !== getCalendarDayKey(m.createdAt);
                    const groupedWithPrev = shouldGroupMessages(prevMsg, m);
                    const groupedWithNext = Boolean(nextMsg && shouldGroupMessages(m, nextMsg));
                    const mine = m.senderId === currentUser.id && !m.senderDeletedAccount;
                    const isLastOwn =
                      mine &&
                      idx ===
                        activeMessages
                          .map((x, i) => (x.senderId === currentUser.id ? i : -1))
                          .filter((i) => i >= 0)
                          .pop();
                    const readByOther =
                      mine &&
                      activeThread.otherUserId &&
                      Array.isArray(m.readByUserIds) &&
                      m.readByUserIds.includes(activeThread.otherUserId);
                    const reactionEntries = Object.entries(m.reactions || {}).filter(
                      ([, uids]) => Array.isArray(uids) && uids.length > 0,
                    );
                    const isPureMedia =
                      (m.messageType === 'image' ||
                        m.messageType === 'gif' ||
                        m.messageType === 'video' ||
                        m.messageType === 'voice' ||
                        m.messageType === 'shared_video') &&
                      !m.body?.trim() &&
                      !m.replyPreview;

                    return (
                      <React.Fragment key={m.id}>
                        {showDateDivider && (
                          <div className="flex items-center gap-3 py-3">
                            <span className="h-px flex-1 bg-[var(--hp-border)]" />
                            <span className="text-[10px] font-semibold uppercase tracking-wider text-[var(--hp-muted)]">
                              {formatChatDateSeparator(m.createdAt)}
                            </span>
                            <span className="h-px flex-1 bg-[var(--hp-border)]" />
                          </div>
                        )}
                        <SwipeableRow
                          disabled={Boolean(m.isSystemTrustSafety)}
                          onSwipeRight={m.isSystemTrustSafety ? undefined : () => setReplyingTo(m)}
                        >
                          <div
                            className={`flex flex-col ${mine ? 'items-end' : 'items-start'} ${
                              groupedWithPrev ? 'pt-0.5' : 'pt-2'
                            }`}
                          >
                            <div
                              onContextMenu={(e) => {
                                if (m.isSystemTrustSafety) return;
                                e.preventDefault();
                                setContextMenuMsgId(m.id);
                              }}
                              onPointerDown={() => {
                                if (m.isSystemTrustSafety) return;
                                startMsgHold(m.id);
                              }}
                              onPointerMove={() => cancelMsgHold()}
                              onPointerUp={() => cancelMsgHold()}
                              onPointerCancel={() => cancelMsgHold()}
                              onClick={() => {
                                if (m.isSystemTrustSafety) return;
                                if (suppressBubbleClickRef.current) {
                                  suppressBubbleClickRef.current = false;
                                  return;
                                }
                                setContextMenuMsgId(m.id);
                              }}
                              style={{ WebkitTouchCallout: 'none' }}
                              className={`relative max-w-[82%] select-none text-[14px] leading-relaxed transition active:scale-[0.99] sm:max-w-[68%] ${
                                m.isSystemTrustSafety ? '' : 'cursor-pointer'
                              } ${
                                isPureMedia
                                  ? 'bg-transparent p-0'
                                  : m.isSystemTrustSafety
                                  ? 'rounded-2xl border border-[var(--hp-border-strong)] bg-[var(--hp-surface)] px-4 py-2.5 text-[var(--hp-text)]'
                                  : mine
                                  ? `rounded-2xl ${groupedWithPrev ? 'rounded-tr-md' : ''} ${
                                      groupedWithNext ? 'rounded-br-md' : ''
                                    } bg-[var(--hp-accent)] px-4 py-2.5 text-[var(--hp-accent-text)] shadow-sm`
                                  : `rounded-2xl ${groupedWithPrev ? 'rounded-tl-md' : ''} ${
                                      groupedWithNext ? 'rounded-bl-md' : ''
                                    } border border-[var(--hp-border)] bg-[var(--hp-surface)] px-4 py-2.5 text-[var(--hp-text)]`
                              }`}
                            >
                              {/* Reply quote snippet */}
                              {m.replyPreview && (
                                <div className="mb-1.5 rounded-lg border-l-2 border-current/40 bg-black/15 px-2.5 py-1.5 text-[11px] opacity-85">
                                  <div className="font-semibold">{m.replyPreview.senderName}</div>
                                  <div className="truncate">{m.replyPreview.body}</div>
                                </div>
                              )}

                              {/* Media Payloads */}
                              {m.messageType === 'gif' && m.mediaUrl && (
                                <div
                                  className={`${
                                    m.body?.trim() ? 'mb-1.5' : ''
                                  } relative overflow-hidden rounded-xl border border-[var(--hp-border-strong)] bg-[var(--hp-surface)]`}
                                >
                                  <img
                                    src={m.mediaUrl}
                                    alt={m.body || 'GIF'}
                                    referrerPolicy="no-referrer"
                                    className="block max-h-60 min-w-[160px] w-full object-cover"
                                  />
                                  <span className="absolute bottom-2 left-2 rounded bg-black/75 px-1.5 py-0.5 text-[10px] font-bold tracking-wider text-white">
                                    GIF
                                  </span>
                                </div>
                              )}

                              {m.messageType === 'image' && m.mediaUrl && (
                                <div
                                  className={`${
                                    m.body?.trim() ? 'mb-1.5' : ''
                                  } overflow-hidden rounded-xl border border-[var(--hp-border-strong)] bg-[var(--hp-surface)]`}
                                >
                                  <img
                                    src={m.mediaUrl}
                                    alt={m.body || 'Shared photo'}
                                    referrerPolicy="no-referrer"
                                    className="block max-h-72 w-full object-cover"
                                  />
                                </div>
                              )}

                              {m.messageType === 'video' && m.mediaUrl && (
                                <div className="mb-1.5 overflow-hidden rounded-xl border border-[var(--hp-border-strong)] bg-black">
                                  <video
                                    src={m.mediaUrl}
                                    controls
                                    playsInline
                                    preload="metadata"
                                    className="max-h-72 w-full object-cover"
                                  />
                                </div>
                              )}

                              {m.messageType === 'voice' && m.audioUrl && (
                                <div className={m.body?.trim() ? 'mb-1.5' : ''}>
                                  <VoiceMessageBubble
                                    audioUrl={m.audioUrl}
                                    durationSec={m.audioDurationSec}
                                    isSentByMe={mine}
                                  />
                                </div>
                              )}

                              {m.messageType === 'shared_video' && m.sharedVideoSnapshot && (
                                <div className={m.body?.trim() ? 'mb-2' : ''}>
                                  <SharedVideoCard
                                    video={m.sharedVideoSnapshot}
                                    onOpenInFeed={onOpenVideoInFeed}
                                  />
                                </div>
                              )}

                              {m.body && (
                                <ChatMarkdown
                                  text={m.body}
                                  isSentByMe={mine}
                                  onMentionClick={(uname) => {
                                    if (onOpenCreatorProfile && activeThread.otherUserId && uname === activeThread.title.replace(/^@/, '')) {
                                      onOpenCreatorProfile(activeThread.otherUserId);
                                    }
                                  }}
                                />
                              )}
                            </div>

                            {/* Reaction badges */}
                            {reactionEntries.length > 0 && (
                              <div className={`relative z-10 -mt-1.5 flex flex-wrap gap-1 ${mine ? 'mr-2' : 'ml-2'}`}>
                                {reactionEntries.map(([emoji, uids]) => {
                                  const reacted = uids.includes(currentUser.id);
                                  return (
                                    <button
                                      key={emoji}
                                      type="button"
                                      onClick={() => void handleToggleReaction(m.id, emoji)}
                                      className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] shadow-sm transition ${
                                        reacted
                                          ? 'border-[var(--hp-border-strong)] bg-[var(--hp-surface-2)] text-[var(--hp-text)]'
                                          : 'border-[var(--hp-border)] bg-[var(--hp-surface)] text-[var(--hp-muted)]'
                                      }`}
                                    >
                                      <span>{emoji}</span>
                                      <span className="font-mono-nums text-[10px]">{uids.length}</span>
                                    </button>
                                  );
                                })}
                              </div>
                            )}

                            {/* Timestamp + delivery status */}
                            {(!groupedWithNext || isLastOwn) && (
                              <div className={`mt-1 flex items-center gap-1.5 px-1 text-[10px] text-[var(--hp-muted)] ${mine ? 'justify-end' : 'justify-start'}`}>
                                <span className="font-mono-nums">{formatCommentDateTime(m.createdAt)}</span>
                                {isLastOwn && (
                                  <span className="inline-flex items-center gap-0.5 font-medium text-[var(--hp-text)]">
                                    <span>·</span>
                                    <span>{readByOther ? 'Seen' : 'Sent'}</span>
                                    {readByOther ? (
                                      <CheckCheck className="h-3 w-3" />
                                    ) : (
                                      <Check className="h-3 w-3" />
                                    )}
                                  </span>
                                )}
                              </div>
                            )}
                          </div>
                        </SwipeableRow>
                      </React.Fragment>
                    );
                  })
                )}
                <div ref={messagesEndRef} />
              </div>

              {error && (
                <div className="mx-4 mb-2 flex items-center justify-between gap-3 rounded-xl border border-[var(--hp-danger-border)] bg-[var(--hp-danger-bg)] px-3 py-2 text-xs text-[var(--hp-danger-text)]">
                  <span>{error}</span>
                  {failedPayload && (
                    <button
                      type="button"
                      onClick={() => void sendPayload(failedPayload)}
                      className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-current px-2.5 py-1 font-semibold hover:opacity-90"
                    >
                      <RotateCcw className="h-3 w-3" />
                      <span>Retry</span>
                    </button>
                  )}
                </div>
              )}

              {activeThread.isTrustSafetySystem ? (
                <div className="border-t border-[var(--hp-border)] bg-[var(--hp-bg)] px-5 py-3 text-xs text-[var(--hp-muted)]">
                  Official Trust &amp; Safety notices are read-only. Use Safety Centre for appeals.
                </div>
              ) : activeThread.title === 'Deleted account' ? (
                <div className="border-t border-[var(--hp-border)] bg-[var(--hp-bg)] px-5 py-3 text-xs text-[var(--hp-muted)]">
                  This account was deleted. Replies are disabled.
                </div>
              ) : (
                <div className="shrink-0 border-t border-[var(--hp-border)] bg-[var(--hp-bg)] px-3.5 py-3 sm:px-5">
                  {replyingTo && (
                    <div className="mb-2 flex items-center justify-between gap-2 rounded-lg border-l-2 border-[var(--hp-accent)] bg-[var(--hp-surface)] px-3 py-1.5 text-xs">
                      <div className="min-w-0">
                        <span className="font-semibold text-[var(--hp-text)]">
                          Replying to {replyingTo.senderName}
                        </span>
                        <p className="truncate text-[var(--hp-muted)]">
                          {replyingTo.body || replyingTo.messageType}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setReplyingTo(null)}
                        aria-label="Cancel reply"
                        className="text-[var(--hp-muted)] hover:text-[var(--hp-text)]"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  )}

                  {/* Clean Composer Dock */}
                  <div className="flex items-end gap-2">
                    <input
                      ref={mediaInputRef}
                      type="file"
                      accept="image/jpeg,image/png,image/webp,image/gif,video/mp4,video/webm"
                      onChange={(e) => void handleSelectMediaFile(e)}
                      className="sr-only"
                    />
                    <div className="flex min-h-[44px] min-w-0 flex-1 items-end gap-1.5 rounded-2xl border border-[var(--hp-border)] bg-[var(--hp-surface)] px-2 py-1.5 transition focus-within:border-[var(--hp-border-strong)]">
                      <button
                        type="button"
                        disabled={uploadingMedia || sending}
                        onClick={() => mediaInputRef.current?.click()}
                        title="Share image or video"
                        aria-label="Attach photo or video"
                        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[var(--hp-muted)] transition hover:bg-[var(--hp-surface-2)] hover:text-[var(--hp-text)] disabled:opacity-50"
                      >
                        {uploadingMedia ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          <ImageIcon className="h-[18px] w-[18px]" />
                        )}
                      </button>

                      <textarea
                        rows={1}
                        aria-label="Send direct message"
                        value={draft}
                        onChange={(e) => {
                          setDraft(e.target.value);
                          emitTypingPing();
                        }}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' && !e.shiftKey) {
                            e.preventDefault();
                            void sendPayload({ messageType: 'text', body: draft });
                          }
                        }}
                        placeholder="Write a message..."
                        className="max-h-28 min-h-[30px] min-w-0 flex-1 resize-none bg-transparent py-1 text-sm text-[var(--hp-text)] placeholder:text-[var(--hp-muted)] focus:outline-none"
                      />

                      <button
                        type="button"
                        disabled={sending}
                        onClick={() => setGifModalOpen(true)}
                        title="Send GIF"
                        aria-label="Open GIF picker"
                        className="flex h-7 shrink-0 items-center rounded-md border border-[var(--hp-border)] bg-[var(--hp-surface-2)] px-2 text-[10px] font-bold tracking-wider text-[var(--hp-text)] transition hover:opacity-85"
                      >
                        GIF
                      </button>
                    </div>

                    {draft.trim() ? (
                      <button
                        type="button"
                        disabled={sending}
                        onClick={() => void sendPayload({ messageType: 'text', body: draft })}
                        aria-label="Send message"
                        className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[var(--hp-accent)] text-[var(--hp-accent-text)] shadow-sm transition hover:opacity-90"
                      >
                        <Send className="h-[18px] w-[18px]" />
                      </button>
                    ) : (
                      <VoiceMessageRecorder
                        disabled={sending}
                        onSendVoice={async ({ audioUrl, durationSec }) => {
                          await sendPayload({
                            messageType: 'voice',
                            audioUrl,
                            audioDurationSec: durationSec,
                          });
                        }}
                      />
                    )}
                  </div>
                </div>
              )}
            </>
          ) : (
            <div className="flex flex-1 flex-col items-center justify-center px-8 py-12 text-center">
              <div className="flex h-14 w-14 items-center justify-center rounded-2xl border border-[var(--hp-border)] bg-[var(--hp-surface)] text-[var(--hp-text)]">
                <MessageSquare className="h-6 w-6" />
              </div>
              <h2 className="mt-4 text-lg font-bold tracking-tight text-[var(--hp-text)]">
                Your messages
              </h2>
              <p className="mt-1.5 max-w-sm text-sm text-[var(--hp-muted)]">
                Select a conversation from the left, or start a new chat with any creator.
              </p>
              <button
                type="button"
                onClick={() => setShowNewThread(true)}
                className="mt-5 inline-flex min-h-[40px] items-center gap-2 rounded-lg bg-[var(--hp-accent)] px-5 text-sm font-semibold text-[var(--hp-accent-text)] transition hover:opacity-90"
              >
                <Plus className="h-4 w-4" />
                <span>New message</span>
              </button>
              <div className="mt-8 flex flex-wrap items-center justify-center gap-x-5 gap-y-2 border-t border-[var(--hp-border)] pt-5 text-xs text-[var(--hp-muted)]">
                <span className="inline-flex items-center gap-1.5">
                  <Mic className="h-3.5 w-3.5" />
                  Voice notes
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Film className="h-3.5 w-3.5" />
                  Shared clips
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Phone className="h-3.5 w-3.5" />
                  Voice &amp; video calls
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Lock className="h-3.5 w-3.5" />
                  Markdown &amp; code
                </span>
              </div>
            </div>
          )}
        </section>
      </div>

      {/* Floating Message Actions Overlay */}
      {contextMenuMsg && (
        <div
          className="fixed inset-0 z-[120] flex flex-col items-center justify-center gap-3 bg-black/55 p-6 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-label="Message actions"
          onClick={() => setContextMenuMsgId(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="flex items-center gap-1 rounded-full border border-[var(--hp-border-strong)] bg-[var(--hp-surface-elevated)] px-3 py-2 shadow-2xl"
          >
            {REACTION_EMOJIS.map((emoji) => (
              <button
                key={emoji}
                type="button"
                aria-label={`React with ${emoji}`}
                onClick={() => void handleToggleReaction(contextMenuMsg.id, emoji)}
                className="flex h-10 w-10 items-center justify-center rounded-full text-2xl transition hover:scale-110 hover:bg-[var(--hp-surface-2)] active:scale-95"
              >
                {emoji}
              </button>
            ))}
          </div>

          <div
            onClick={(e) => e.stopPropagation()}
            className="w-64 overflow-hidden rounded-2xl border border-[var(--hp-border-strong)] bg-[var(--hp-surface-elevated)] text-sm shadow-2xl"
          >
            <button
              type="button"
              onClick={() => {
                setReplyingTo(contextMenuMsg);
                setContextMenuMsgId(null);
              }}
              className="flex w-full items-center justify-between px-4 py-3 text-left font-medium text-[var(--hp-text)] transition hover:bg-[var(--hp-surface-2)]"
            >
              <span>Reply</span>
              <Reply className="h-4 w-4 text-[var(--hp-muted)]" />
            </button>

            <button
              type="button"
              onClick={() => {
                void navigator.clipboard?.writeText(contextMenuMsg.body || '');
                setContextMenuMsgId(null);
                setCopiedNotice(true);
                window.setTimeout(() => setCopiedNotice(false), 1800);
              }}
              className="flex w-full items-center justify-between px-4 py-3 text-left font-medium text-[var(--hp-text)] transition hover:bg-[var(--hp-surface-2)]"
            >
              <span>Copy</span>
              <Copy className="h-4 w-4 text-[var(--hp-muted)]" />
            </button>

            <div className="border-t border-[var(--hp-border)]" />

            <button
              type="button"
              onClick={() => {
                const id = contextMenuMsg.id;
                setContextMenuMsgId(null);
                void handleDeleteMessage(id, 'self');
              }}
              className="flex w-full items-center justify-between px-4 py-3 text-left font-medium text-[var(--hp-danger-text)] transition hover:bg-[var(--hp-danger-bg)]"
            >
              <span>Delete</span>
              <Trash2 className="h-4 w-4" />
            </button>

            {contextMenuMsg.senderId === currentUser.id && !contextMenuMsg.senderDeletedAccount && (
              <button
                type="button"
                onClick={() => {
                  const id = contextMenuMsg.id;
                  setContextMenuMsgId(null);
                  void handleDeleteMessage(id, 'unsend');
                }}
                className="flex w-full items-center justify-between px-4 py-3 text-left font-medium text-[var(--hp-danger-text)] transition hover:bg-[var(--hp-danger-bg)]"
              >
                <span>Unsend</span>
                <Undo2 className="h-4 w-4" />
              </button>
            )}

            {onReportMessage && (
              <button
                type="button"
                onClick={() => {
                  const msgToReport = contextMenuMsg;
                  setContextMenuMsgId(null);
                  onReportMessage({
                    targetType: 'message',
                    targetId: msgToReport.id,
                    targetLabel: `Message excerpt: "${(msgToReport.body || '').slice(0, 60)}"`,
                  });
                }}
                className="flex w-full items-center justify-between px-4 py-3 text-left font-medium text-[var(--hp-text)] transition hover:bg-[var(--hp-surface-2)]"
              >
                <span>Report</span>
                <Flag className="h-4 w-4 text-[var(--hp-muted)]" />
              </button>
            )}
          </div>
        </div>
      )}

      <GifPickerModal
        isOpen={gifModalOpen}
        onClose={() => setGifModalOpen(false)}
        onSelectGif={(gif: GifItem) => {
          void sendPayload({
            messageType: 'gif',
            mediaUrl: gif.gifUrl,
            mediaPosterUrl: gif.previewUrl,
            gifProvider: gif.provider,
          });
        }}
      />

      <SecretWarningDialog
        isOpen={secretWarningOpen}
        findings={secretFindings}
        onEdit={() => setSecretWarningOpen(false)}
        onSendAnyway={() =>
          void sendPayload({
            messageType: 'text',
            body: draft,
            acknowledgeSecretWarning: true,
          })
        }
      />
    </div>
  );
};
