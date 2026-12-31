/**
 * @file src/components/InboxView.tsx
 * @description TikTok-style dedicated messaging workspace with full-screen mobile thread view,
 * real-time WebSocket + SSE updates, typing indicators, read receipts, reactions, replies,
 * image/video sharing, shared feed video cards, and Klipy/GIPHY GIF picker integration.
 */

import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Check,
  CheckCheck,
  Copy,
  Film,
  Flag,
  ImagePlus,
  Loader2,
  Lock,
  Phone,
  Play,
  Plus,
  Reply,
  RotateCcw,
  Search,
  Send,
  ShieldCheck,
  Smile,
  SmilePlus,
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
import { GifPickerModal } from './GifPickerModal';
import { SecretWarningDialog } from './SecretWarningDialog';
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
const QUICK_EMOJIS = ['😀', '❤️', '🔥', '👏', '😂', '🎉', '🙌', '💙'];

interface PendingMessagePayload {
  messageType: 'text' | 'image' | 'video' | 'gif' | 'shared_video';
  body?: string;
  mediaUrl?: string;
  mediaPosterUrl?: string;
  gifProvider?: 'klipy' | 'giphy';
  acknowledgeSecretWarning?: boolean;
}

function renderAvatar(
  avatarUrl: string | undefined,
  label: string,
  isSystem = false,
  online = false,
) {
  return (
    <div className="relative h-11 w-11 shrink-0">
      <div className="flex h-11 w-11 items-center justify-center overflow-hidden rounded-full border border-[var(--hp-border)] bg-[var(--hp-bg)] text-xs font-bold text-[var(--hp-text)]">
        {isSystem ? (
          <ShieldCheck className="h-5 w-5 text-[var(--hp-brand)]" />
        ) : avatarUrl ? (
          <img src={avatarUrl} alt={label} className="h-full w-full object-cover" />
        ) : (
          label.replace(/^@/, '').slice(0, 2).toUpperCase() || 'HP'
        )}
      </div>
      {online && !isSystem && (
        <span
          aria-label="Online"
          className="absolute right-0 bottom-0 h-3 w-3 rounded-full border-2 border-[var(--hp-surface)] bg-emerald-500"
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
  const [emojiBarOpen, setEmojiBarOpen] = useState(false);
  const [replyingTo, setReplyingTo] = useState<DirectMessageRecord | null>(null);
  const [reactionMenuMsgId, setReactionMenuMsgId] = useState<string | null>(null);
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
      <div className="mx-auto max-w-xl px-4 py-12 pb-24 text-center">
        <div className="rounded-xl border border-[var(--hp-border)] bg-[var(--hp-surface)] p-8">
          <Lock className="mx-auto h-10 w-10 text-[var(--hp-muted)]" />
          <h1 className="mt-4 text-xl font-bold">HopPic Messages</h1>
          <p className="mt-2 text-sm text-[var(--hp-muted)]">
            Sign in to chat in real time, share edits, send Klipy &amp; GIPHY GIFs, and view official notices.
          </p>
          <button
            type="button"
            onClick={onRequireAuth}
            className="mt-6 min-h-[44px] rounded-lg bg-[var(--hp-accent)] px-6 text-sm font-semibold text-[var(--hp-accent-text)]"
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
  const activeMessages = messages
    .filter((m) => m.threadId === activeThread?.id)
    .sort((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt));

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
                    : 'Sent a video clip'),
                updatedAt: res.message.createdAt,
              }
            : t,
        ),
      );
      if (payload.messageType === 'text') setDraft('');
      setEmojiBarOpen(false);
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
    setReactionMenuMsgId(null);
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
    try {
      await apiRequest(`/api/inbox/threads/${threadId}/clear`, { method: 'POST' });
      setMobileThreadOpen(false);
      await loadInbox();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to clear conversation.');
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

  return (
    <div
      className={`flex w-full max-w-none flex-col overflow-hidden bg-[var(--hp-bg)] ${
        mobileThreadOpen ? 'hp-app-shell' : 'hp-below-nav'
      }`}
    >
      {/* Main Full-Screen Messaging Shell */}
      <div className="grid min-h-0 flex-1 grid-cols-1 overflow-hidden bg-[var(--hp-bg)] lg:grid-cols-12">
        {/* LEFT PANE: CONVERSATION LIST (Hidden on mobile when thread screen is active) */}
        <section
          className={`flex min-h-0 flex-col border-r border-[var(--hp-border)] bg-[var(--hp-bg)] lg:col-span-4 ${
            mobileThreadOpen ? 'hidden lg:flex' : 'flex'
          }`}
        >
          <div className="flex items-center justify-between gap-2 border-b border-[var(--hp-border)] px-4 py-3.5">
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-lg font-bold tracking-tight">Messages</h1>
                {totalUnread > 0 && (
                  <span className="rounded-full bg-[var(--hp-brand)] px-2 py-0.5 font-mono-nums text-[11px] font-bold text-white">
                    {totalUnread}
                  </span>
                )}
              </div>
              <p className="text-[11px] text-[var(--hp-muted)]">Real-time chat · GIFs · Video shares</p>
            </div>
            <div className="flex items-center gap-1.5">
              {totalUnread > 0 && (
                <button
                  type="button"
                  onClick={() => void handleMarkAllRead()}
                  title="Mark all notifications & DMs read"
                  className="flex h-9 items-center gap-1 rounded-lg border border-[var(--hp-border)] bg-[var(--hp-bg)] px-2.5 text-[11px] font-semibold text-[var(--hp-muted)] hover:text-[var(--hp-text)]"
                >
                  <CheckCheck className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Read all</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => setShowNewThread((v) => !v)}
                aria-label="New message"
                className="flex h-9 items-center gap-1 rounded-lg bg-[var(--hp-accent)] px-3 text-xs font-semibold text-[var(--hp-accent-text)]"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>New</span>
              </button>
              <button
                type="button"
                onClick={onOpenSafetyCentre}
                title="Open Safety Centre"
                className="flex h-9 w-9 items-center justify-center rounded-lg border border-[var(--hp-border)] bg-[var(--hp-bg)] text-[var(--hp-muted)] hover:text-[var(--hp-text)]"
              >
                <ShieldCheck className="h-4 w-4" />
              </button>
            </div>
          </div>

          {showNewThread && (
            <form
              onSubmit={handleStartConversation}
              className="flex items-center gap-2 border-b border-[var(--hp-border)] bg-[var(--hp-bg)] p-3"
            >
              <input
                type="text"
                value={newUsername}
                onChange={(e) => setNewUsername(e.target.value)}
                placeholder="Start chat with @username"
                className="min-h-[38px] flex-1 rounded-lg border border-[var(--hp-border)] bg-[var(--hp-surface)] px-3 text-xs"
              />
              <button
                type="submit"
                className="min-h-[38px] rounded-lg bg-[var(--hp-brand)] px-3 text-xs font-semibold text-white"
              >
                Chat
              </button>
            </form>
          )}

          <div className="border-b border-[var(--hp-border)]">
            <div className="px-4 pt-2.5 pb-2">
              <div className="flex items-center gap-2 rounded-full bg-[var(--hp-surface)] px-3.5">
                <Search className="h-3.5 w-3.5 text-[var(--hp-muted)]" />
                <input
                  type="search"
                  aria-label="Search inbox conversations"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search people or messages..."
                  className="min-h-[38px] w-full bg-transparent text-xs text-[var(--hp-text)] placeholder:text-[var(--hp-muted)] focus:outline-none"
                />
              </div>
            </div>

            <div className="grid grid-cols-3">
              {(
                [
                  { id: 'all', label: 'Primary' },
                  { id: 'online', label: 'Online' },
                  { id: 'requests', label: 'Requests' },
                ] as const
              ).map((item) => {
                const active = tab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setTab(item.id)}
                    className={`relative min-h-[40px] text-xs font-semibold transition-colors ${
                      active
                        ? 'text-[var(--hp-text)]'
                        : 'text-[var(--hp-muted)] hover:text-[var(--hp-text)]'
                    }`}
                  >
                    {item.label}
                    {active && (
                      <span
                        className="absolute bottom-0 left-1/2 h-[2px] w-12 -translate-x-1/2 rounded-full"
                        style={{ backgroundColor: 'var(--hp-accent)' }}
                      />
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="min-h-0 flex-1 divide-y divide-[var(--hp-border)] overflow-y-auto">
            {visibleThreads.length === 0 ? (
              <div className="p-8 text-center text-xs text-[var(--hp-muted)]">
                {tab === 'online'
                  ? 'No contacts currently active.'
                  : 'No conversations yet. Tap New to message a creator.'}
              </div>
            ) : (
              visibleThreads.map((t) => {
                const selected = activeThread?.id === t.id;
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
                      void loadInbox(t.id);
                    }}
                    className={`flex w-full items-center gap-3 px-4 py-3 text-left transition-colors ${
                      selected
                        ? 'bg-[var(--hp-surface-2)]'
                        : 'hover:bg-[var(--hp-surface-2)]/50'
                    }`}
                  >
                    {renderAvatar(
                      t.otherAvatarUrl,
                      t.otherDisplayName || t.title,
                      t.isTrustSafetySystem,
                      Boolean(t.otherIsOnline),
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="truncate text-sm font-semibold text-[var(--hp-text)]">
                          {t.title}
                        </span>
                        <span className="shrink-0 text-[10px] text-[var(--hp-muted)]">
                          {formatCommentDateTime(t.updatedAt)}
                        </span>
                      </div>
                      <div className="mt-0.5 flex items-center justify-between gap-2">
                        <p
                          className={`truncate text-xs ${
                            isTyping
                              ? 'font-medium text-[var(--hp-brand)]'
                              : (t.unreadCount || 0) > 0
                              ? 'font-semibold text-[var(--hp-text)]'
                              : 'text-[var(--hp-muted)]'
                          }`}
                        >
                          {isTyping ? 'Typing...' : t.lastMessagePreview}
                        </p>
                        {(t.unreadCount || 0) > 0 && (
                          <span className="flex h-5 min-w-[20px] items-center justify-center rounded-full bg-[var(--hp-brand)] px-1.5 font-mono-nums text-[10px] font-bold text-white">
                            {t.unreadCount}
                          </span>
                        )}
                      </div>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </section>

        {/* RIGHT PANE: FULL-SCREEN CONVERSATION VIEW (swipe right from left edge to go back on mobile) */}
        <section
          {...threadBackSwipe.handlers}
          className={`flex min-h-0 flex-col bg-[var(--hp-bg)]/40 lg:col-span-8 ${
            mobileThreadOpen ? 'hp-drawer-right-in flex' : 'hidden lg:flex'
          }`}
        >
          {activeThread ? (
            <>
              {/* Conversation Header */}
              <div className="flex items-center justify-between gap-3 border-b border-[var(--hp-border)] bg-[var(--hp-surface)]/95 px-3.5 py-3 backdrop-blur-md sm:px-5">
                <div className="flex min-w-0 items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => setMobileThreadOpen(false)}
                    aria-label="Back to messages list"
                    className="hp-tap flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[var(--hp-border)] text-[var(--hp-text)] lg:hidden"
                  >
                    <ArrowLeft className="h-4 w-4" />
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
                      {activeThread.isTrustSafetySystem && (
                        <span className="rounded bg-[var(--hp-brand-soft)] px-1.5 py-0.5 text-[10px] font-semibold text-[var(--hp-brand)]">
                          Official
                        </span>
                      )}
                    </div>
                    <div className="truncate text-[11px] text-[var(--hp-muted)]">
                      {showTypingBanner
                        ? `@${activeTyping?.username} is typing...`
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
                  <div className="flex shrink-0 items-center gap-1.5">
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
                          title="Start voice call"
                          aria-label="Start voice call"
                          className="inline-flex min-h-[34px] items-center gap-1 rounded-full bg-[var(--hp-surface-2)] px-2.5 text-xs font-semibold text-[var(--hp-text)] transition hover:brightness-110"
                        >
                          <Phone className="h-3.5 w-3.5" />
                          <span className="hidden sm:inline">Call</span>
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
                          title="Start video call"
                          aria-label="Start video call"
                          className="inline-flex min-h-[34px] items-center gap-1 rounded-full bg-[var(--hp-brand-soft)] px-2.5 text-xs font-semibold text-[var(--hp-cyan)] transition hover:brightness-110"
                        >
                          <Video className="h-3.5 w-3.5" />
                          <span className="hidden sm:inline">Video</span>
                        </button>
                      </>
                    )}
                    <button
                      type="button"
                      onClick={() => void handleClearThread(activeThread.id)}
                      className="inline-flex min-h-[34px] shrink-0 items-center gap-1 rounded-full bg-[var(--hp-surface-2)] px-2.5 text-xs text-[var(--hp-muted)] hover:text-[var(--hp-text)]"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span className="hidden sm:inline">Clear chat</span>
                    </button>
                  </div>
                )}
              </div>

              {/* Message Feed */}
              <div
                ref={scrollFeedRef}
                onScroll={(e) => {
                  const el = e.currentTarget;
                  const dist = el.scrollHeight - el.scrollTop - el.clientHeight;
                  isNearBottomRef.current = dist < 140;
                }}
                className="hp-scroll-contain min-h-0 flex-1 space-y-2 overflow-y-auto overflow-x-hidden px-3.5 py-4 sm:px-5"
              >
                {hasMoreHistory && (
                  <div className="flex justify-center pb-2">
                    <button
                      type="button"
                      disabled={loadingOlder}
                      onClick={() => void handleLoadOlderMessages()}
                      className="rounded-lg border border-[var(--hp-border)] bg-[var(--hp-surface)] px-3 py-1.5 text-xs font-medium text-[var(--hp-muted)] hover:text-[var(--hp-text)]"
                    >
                      {loadingOlder ? 'Loading older...' : 'Load older messages'}
                    </button>
                  </div>
                )}

                {activeMessages.length === 0 ? (
                  <div className="flex h-full min-h-[200px] flex-col items-center justify-center text-center text-xs text-[var(--hp-muted)]">
                    <Sparkles className="mb-2 h-6 w-6 text-[var(--hp-cyan)]" />
                    <p>Say hi or send a GIF to start the conversation.</p>
                  </div>
                ) : (
                  activeMessages.map((m, idx) => {
                    const prevMsg = idx > 0 ? activeMessages[idx - 1] : undefined;
                    const showDateDivider =
                      !prevMsg || getCalendarDayKey(prevMsg.createdAt) !== getCalendarDayKey(m.createdAt);
                    const groupedWithPrev = shouldGroupMessages(prevMsg, m);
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

                    return (
                      <React.Fragment key={m.id}>
                        {showDateDivider && (
                          <div className="flex justify-center py-2">
                            <span className="rounded-full border border-[var(--hp-border)] bg-[var(--hp-surface)] px-3 py-0.5 text-[11px] font-medium text-[var(--hp-muted)]">
                              {formatChatDateSeparator(m.createdAt)}
                            </span>
                          </div>
                        )}
                        <SwipeableRow
                          disabled={Boolean(m.isSystemTrustSafety)}
                          onSwipeRight={m.isSystemTrustSafety ? undefined : () => setReplyingTo(m)}
                        >
                        <div
                          className={`flex items-end gap-2 ${mine ? 'justify-end' : 'justify-start'} ${
                            groupedWithPrev ? 'pt-0' : 'pt-2'
                          }`}
                        >
                          {!mine && (
                            <div
                              className={`mb-4 h-7 w-7 shrink-0 overflow-hidden rounded-full border border-[var(--hp-border)] bg-[var(--hp-surface)] text-[10px] font-bold flex items-center justify-center ${
                                groupedWithPrev ? 'opacity-0 pointer-events-none' : ''
                              }`}
                            >
                              {m.senderAvatarUrl ? (
                                <img
                                  src={m.senderAvatarUrl}
                                  alt={m.senderName}
                                  className="h-full w-full object-cover"
                                />
                              ) : m.isSystemTrustSafety ? (
                                <ShieldCheck className="h-3.5 w-3.5 text-[var(--hp-brand)]" />
                              ) : (
                                (m.senderUsername || m.senderName).slice(0, 2).toUpperCase()
                              )}
                            </div>
                          )}

                          <div className={`max-w-[82%] sm:max-w-[70%] ${mine ? 'items-end' : 'items-start'} flex flex-col`}>
                          <div
                            className={`relative rounded-2xl text-sm ${
                              (m.messageType === 'image' || m.messageType === 'gif' || m.messageType === 'video') &&
                              !m.body?.trim() &&
                              !m.replyPreview
                                ? 'bg-transparent p-0 border-0 shadow-none'
                                : m.isSystemTrustSafety
                                ? 'border border-white/15 bg-[var(--hp-surface)] px-3.5 py-2.5 text-[var(--hp-text)] shadow-sm'
                                : mine
                                ? 'rounded-br-sm bg-[var(--hp-accent)] px-3.5 py-2.5 text-[var(--hp-accent-text)] shadow-sm'
                                : 'rounded-bl-sm border border-white/10 bg-[var(--hp-surface)] px-3.5 py-2.5 text-[var(--hp-text)] shadow-sm'
                            }`}
                          >
                            {/* Reply quote snippet */}
                            {m.replyPreview && (
                              <div className="mb-2 rounded-lg border-l-2 border-white/30 bg-black/15 px-2.5 py-1.5 text-[11px] opacity-90">
                                <div className="font-semibold">{m.replyPreview.senderName}</div>
                                <div className="truncate">{m.replyPreview.body}</div>
                              </div>
                            )}

                            {/* Media Payloads: GIF, Image, Video, Shared Feed Video */}
                            {m.messageType === 'gif' && m.mediaUrl && (
                              <div className={`${m.body?.trim() ? 'mb-1.5' : ''} overflow-hidden rounded-2xl bg-black/60 shadow-md`}>
                                <img
                                  src={m.mediaUrl}
                                  alt={m.body || 'GIF'}
                                  referrerPolicy="no-referrer"
                                  className="block max-h-60 w-full object-cover"
                                />
                                {m.gifProvider && (
                                  <div className="bg-black/75 px-2.5 py-1 text-[10px] text-white/75">
                                    via {m.gifProvider === 'klipy' ? 'Klipy' : 'GIPHY'}
                                  </div>
                                )}
                              </div>
                            )}

                            {m.messageType === 'image' && m.mediaUrl && (
                              <div className={`${m.body?.trim() ? 'mb-1.5' : ''} overflow-hidden rounded-2xl bg-black/60 shadow-md`}>
                                <img
                                  src={m.mediaUrl}
                                  alt={m.body || 'Shared photo'}
                                  referrerPolicy="no-referrer"
                                  className="block max-h-72 w-full object-cover"
                                />
                              </div>
                            )}

                            {m.messageType === 'video' && m.mediaUrl && (
                              <div className="mb-1.5 overflow-hidden rounded-xl bg-black">
                                <video
                                  src={m.mediaUrl}
                                  controls
                                  playsInline
                                  preload="metadata"
                                  className="max-h-72 w-full object-cover"
                                />
                              </div>
                            )}

                            {m.messageType === 'shared_video' && m.sharedVideoSnapshot && (
                              <button
                                type="button"
                                onClick={() => onOpenVideoInFeed?.(m.sharedVideoSnapshot!.id)}
                                className="mb-1.5 flex w-full min-w-[210px] items-center gap-3 rounded-xl border border-white/15 bg-black/35 p-2 text-left hover:bg-black/50"
                              >
                                <div className="relative h-16 w-12 shrink-0 overflow-hidden rounded-lg bg-black">
                                  {m.sharedVideoSnapshot.posterUrl ? (
                                    <img
                                      src={m.sharedVideoSnapshot.posterUrl}
                                      alt={m.sharedVideoSnapshot.title}
                                      className="h-full w-full object-cover"
                                    />
                                  ) : (
                                    <Film className="m-auto h-5 w-5 text-white/60" />
                                  )}
                                  <span className="absolute inset-0 flex items-center justify-center bg-black/30">
                                    <Play className="h-4 w-4 fill-white text-white" />
                                  </span>
                                </div>
                                <div className="min-w-0 flex-1 text-white">
                                  <div className="truncate text-xs font-semibold">
                                    {m.sharedVideoSnapshot.title}
                                  </div>
                                  <div className="mt-0.5 text-[11px] text-white/75">
                                    @{m.sharedVideoSnapshot.creatorUsername} · Tap to watch
                                  </div>
                                </div>
                              </button>
                            )}

                            {m.body && (
                              <p className="leading-relaxed break-words whitespace-pre-wrap">{m.body}</p>
                            )}

                            {reactionEntries.length > 0 && (
                              <div className="mt-1.5 flex flex-wrap gap-1">
                                {reactionEntries.map(([emoji, uids]) => {
                                  const reacted = uids.includes(currentUser.id);
                                  return (
                                    <button
                                      key={emoji}
                                      type="button"
                                      onClick={() => void handleToggleReaction(m.id, emoji)}
                                      className={`inline-flex items-center gap-1 rounded-full border px-1.5 py-0.5 text-[11px] ${
                                        reacted
                                          ? 'border-[var(--hp-brand)] bg-[var(--hp-brand-soft)] text-[var(--hp-text)]'
                                          : 'border-white/20 bg-black/20 text-white'
                                      }`}
                                    >
                                      <span>{emoji}</span>
                                      <span className="font-mono-nums text-[10px]">{uids.length}</span>
                                    </button>
                                  );
                                })}
                              </div>
                            )}
                          </div>

                          {/* Timestamp, Read State, Reactions & Reply/Delete Actions */}
                          <div className="mt-1 flex flex-wrap items-center gap-2 px-1 text-[10px] text-[var(--hp-muted)]">
                            <span>{formatCommentDateTime(m.createdAt)}</span>
                            {isLastOwn && (
                              <span className="inline-flex items-center gap-0.5 font-medium text-[var(--hp-brand)]">
                                {readByOther ? (
                                  <>
                                    <CheckCheck className="h-3 w-3" />
                                    <span>Read</span>
                                  </>
                                ) : (
                                  <>
                                    <Check className="h-3 w-3" />
                                    <span>Sent</span>
                                  </>
                                )}
                              </span>
                            )}
                            {!m.isSystemTrustSafety && (
                              <>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setReactionMenuMsgId((cur) => (cur === m.id ? null : m.id))
                                  }
                                  title="React"
                                  className="hover:text-[var(--hp-text)]"
                                >
                                  <SmilePlus className="h-3 w-3" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setReplyingTo(m)}
                                  title="Reply"
                                  className="hover:text-[var(--hp-text)]"
                                >
                                  <Reply className="h-3 w-3" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    void navigator.clipboard?.writeText(m.body || '');
                                  }}
                                  title="Copy message"
                                  className="inline-flex items-center gap-0.5 hover:text-[var(--hp-text)]"
                                >
                                  <Copy className="h-2.5 w-2.5" />
                                  Copy
                                </button>
                                <button
                                  type="button"
                                  onClick={() => void handleDeleteMessage(m.id, 'self')}
                                  className="inline-flex items-center gap-0.5 hover:text-rose-300 hover:underline"
                                >
                                  <Trash2 className="h-2.5 w-2.5" />
                                  Delete
                                </button>
                                {mine && (
                                  <button
                                    type="button"
                                    onClick={() => void handleDeleteMessage(m.id, 'unsend')}
                                    className="inline-flex items-center gap-0.5 hover:text-rose-300 hover:underline"
                                  >
                                    <Undo2 className="h-2.5 w-2.5" />
                                    Unsend
                                  </button>
                                )}
                                {onReportMessage && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      onReportMessage({
                                        targetType: 'message',
                                        targetId: m.id,
                                        targetLabel: `Message excerpt: "${m.body.slice(0, 60)}"`,
                                      })
                                    }
                                    className="inline-flex items-center gap-0.5 hover:text-amber-300 hover:underline"
                                  >
                                    <Flag className="h-2.5 w-2.5" />
                                    Report
                                  </button>
                                )}
                              </>
                            )}
                          </div>

                          {reactionMenuMsgId === m.id && (
                            <div className="mt-1 flex items-center gap-1 rounded-full border border-[var(--hp-border-strong)] bg-[var(--hp-surface)] px-2 py-1 shadow-lg">
                              {REACTION_EMOJIS.map((emoji) => (
                                <button
                                  key={emoji}
                                  type="button"
                                  onClick={() => void handleToggleReaction(m.id, emoji)}
                                  className="rounded-full px-1.5 py-0.5 text-sm hover:bg-[var(--hp-surface-2)]"
                                >
                                  {emoji}
                                </button>
                              ))}
                            </div>
                          )}
                        </div>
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
                <div className="border-t border-[var(--hp-border)] bg-[var(--hp-surface)] px-4 py-3 text-xs text-[var(--hp-muted)]">
                  Official Trust &amp; Safety notices are read-only. Use Safety Centre for appeals.
                </div>
              ) : activeThread.title === 'Deleted account' ? (
                <div className="border-t border-[var(--hp-border)] bg-[var(--hp-surface)] px-4 py-3 text-xs text-[var(--hp-muted)]">
                  This account was deleted. Replies are disabled.
                </div>
              ) : (
                <div className="border-t border-[var(--hp-border)] bg-[var(--hp-surface)] p-3">
                  {replyingTo && (
                    <div className="mb-2 flex items-center justify-between gap-2 rounded-lg border-l-2 border-[var(--hp-brand)] bg-[var(--hp-bg)] px-3 py-1.5 text-xs">
                      <div className="min-w-0">
                        <span className="font-semibold text-[var(--hp-brand)]">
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

                  {emojiBarOpen && (
                    <div className="mb-2 flex flex-wrap items-center gap-1.5 rounded-xl border border-[var(--hp-border)] bg-[var(--hp-bg)] px-2.5 py-1.5">
                      {QUICK_EMOJIS.map((em) => (
                        <button
                          key={em}
                          type="button"
                          onClick={() => setDraft((d) => `${d}${em}`)}
                          className="rounded-lg px-2 py-1 text-base hover:bg-[var(--hp-surface-2)]"
                        >
                          {em}
                        </button>
                      ))}
                    </div>
                  )}

                  <div className="flex items-center gap-1.5 sm:gap-2">
                    <input
                      ref={mediaInputRef}
                      type="file"
                      accept="image/jpeg,image/png,image/webp,image/gif,video/mp4,video/webm"
                      onChange={(e) => void handleSelectMediaFile(e)}
                      className="sr-only"
                    />
                    <button
                      type="button"
                      disabled={uploadingMedia || sending}
                      onClick={() => mediaInputRef.current?.click()}
                      title="Share image or video"
                      aria-label="Attach photo or video"
                      className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[var(--hp-border)] bg-[var(--hp-bg)] text-[var(--hp-muted)] hover:text-[var(--hp-text)] disabled:opacity-50"
                    >
                      {uploadingMedia ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <ImagePlus className="h-4 w-4" />
                      )}
                    </button>

                    <button
                      type="button"
                      disabled={sending}
                      onClick={() => setGifModalOpen(true)}
                      title="Send Klipy or GIPHY GIF"
                      aria-label="Open GIF picker"
                      className="flex h-10 shrink-0 items-center gap-1 rounded-xl border border-[var(--hp-border)] bg-[var(--hp-bg)] px-2.5 text-xs font-bold text-[var(--hp-cyan)] hover:bg-[var(--hp-surface-2)]"
                    >
                      GIF
                    </button>

                    <button
                      type="button"
                      onClick={() => setEmojiBarOpen((v) => !v)}
                      title="Emoji"
                      aria-label="Insert emoji"
                      className="hidden sm:flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[var(--hp-border)] bg-[var(--hp-bg)] text-[var(--hp-muted)] hover:text-[var(--hp-text)]"
                    >
                      <Smile className="h-4 w-4" />
                    </button>

                    <input
                      type="text"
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
                      placeholder="Message..."
                      className="min-h-[42px] min-w-0 flex-1 rounded-xl border border-[var(--hp-border)] bg-[var(--hp-bg)] px-3.5 text-sm text-[var(--hp-text)]"
                    />

                    <button
                      type="button"
                      disabled={sending || !draft.trim()}
                      onClick={() => void sendPayload({ messageType: 'text', body: draft })}
                      aria-label="Send message"
                      className="flex h-[42px] w-[42px] shrink-0 items-center justify-center rounded-xl bg-[var(--hp-accent)] text-[var(--hp-accent-text)] disabled:opacity-50"
                    >
                      <Send className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              )}
            </>
          ) : (
            <div className="flex flex-1 flex-col items-center justify-center p-8 text-center text-sm text-[var(--hp-muted)]">
              <p>Select a conversation or tap New to start messaging.</p>
            </div>
          )}
        </section>
      </div>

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
