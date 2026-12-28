import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  Bot,
  Check,
  ChevronDown,
  ChevronRight,
  Copy,
  Hash,
  HelpCircle,
  MessageSquarePlus,
  PenTool,
  RotateCcw,
  Send,
  Sparkles,
  Square,
  Trash2,
  User,
  Video,
  Zap,
} from 'lucide-react';
import { apiRequest, ApiError } from '../lib/api';

export type HopPicAiMode = 'general' | 'creator' | 'community' | 'pulse' | 'support';
export type HopPicAiThinking = 'minimal' | 'medium' | 'high';

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  createdAt: number;
  mode?: HopPicAiMode;
  thinkingLevel?: HopPicAiThinking;
  error?: boolean;
}

interface ChatThread {
  id: string;
  title: string;
  mode: HopPicAiMode;
  thinkingLevel: HopPicAiThinking;
  messages: ChatMessage[];
  updatedAt: number;
}

export interface SupportAiPanelProps {
  fullPage?: boolean;
  isSignedIn?: boolean;
  onRequireAuth?: () => void;
  onOpenTab?: (tab: 'communities' | 'pulse' | 'store' | 'live' | 'settings' | 'support') => void;
}

const STORAGE_KEY = 'hoppic_ai_threads_v1';

const MODE_META: Array<{
  id: HopPicAiMode;
  label: string;
  shortDesc: string;
  icon: typeof Sparkles;
  starters: string[];
}> = [
  {
    id: 'general',
    label: 'General',
    shortDesc: 'Brainstorm, write, code, learn & ask anything',
    icon: Sparkles,
    starters: [
      'Give me 5 creative weekend project ideas',
      'Explain how WebRTC voice calls stay low-latency',
      'Help me write a clean bio for my creator profile',
      'Plan a balanced daily study & workout schedule',
    ],
  },
  {
    id: 'creator',
    label: 'Creator',
    shortDesc: 'Hooks, scripts, captions & viral video concepts',
    icon: Video,
    starters: [
      'Write 5 high-retention 2-second hooks for a gaming clip',
      'Outline a 30-second HopPic video script about setups',
      'Suggest hashtags & caption for a late-night vlog',
      'Build a 7-day posting plan to reach 100 followers',
    ],
  },
  {
    id: 'community',
    label: 'Community',
    shortDesc: 'Discord-style server layout, bots, events & rules',
    icon: Hash,
    starters: [
      'Design a channel layout for a music producer server',
      'Write 6 clear, friendly server moderation rules',
      'Give me 4 giveaway & event ideas to boost server hype',
      'Suggest custom bot commands for a creator community',
    ],
  },
  {
    id: 'pulse',
    label: 'Pulse Writer',
    shortDesc: 'Punchy posts, threads & polls for Pulse',
    icon: PenTool,
    starters: [
      'Draft 3 short Pulse posts announcing a new video drop',
      'Write a debate-friendly poll question for creators',
      'Rewrite this thought into a crisp 2-line Pulse post',
      'Create a 4-post thread sharing editing tips',
    ],
  },
  {
    id: 'support',
    label: 'Support',
    shortDesc: 'HopCoins, LIVE unlock, Studio Voice & settings',
    icon: HelpCircle,
    starters: [
      'How do I unlock HopPic LIVE?',
      'How do I earn HopCoins & invite friends?',
      'How do Community bots and giveaways work?',
      'How do I turn on Studio Voice mic enhancer?',
    ],
  },
];

const THINKING_OPTIONS: Array<{ id: HopPicAiThinking; label: string; hint: string }> = [
  { id: 'minimal', label: 'Fast', hint: 'Quick replies' },
  { id: 'medium', label: 'Balanced', hint: 'Everyday smart' },
  { id: 'high', label: 'Deep', hint: 'Extra reasoning' },
];

const OFFLINE_GUIDES = [
  {
    title: 'Unlocking HopPic LIVE',
    body: 'Reach 100 followers OR upload 5 videos to go LIVE (approved creators and staff unlock immediately). Ended broadcasts and chat are auto-deleted permanently.',
  },
  {
    title: 'HopCoins, Hype Codes & Invites',
    body: 'Earn 700 HC per 100 unique videos watched, plus +1,500 HC when a friend redeems your invite code (+500 HC for them). Server Hype codes live in HopStore.',
  },
  {
    title: 'Discord-Style Communities',
    body: 'Open Communities from the left sidebar (or bottom mobile nav) to browse servers, join text/voice channels, create custom bots, run giveaways, and earn perks.',
  },
  {
    title: 'Studio Voice Mic Enhancer',
    body: 'Join any voice channel or friend call and toggle Studio Voice ON to enable noise suppression, high-pass filtering, compressor leveling, and presence EQ.',
  },
];

function createEmptyThread(mode: HopPicAiMode = 'general', thinkingLevel: HopPicAiThinking = 'medium'): ChatThread {
  return {
    id: `t_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    title: 'New chat',
    mode,
    thinkingLevel,
    messages: [],
    updatedAt: Date.now(),
  };
}

function loadSavedThreads(): ChatThread[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is ChatThread =>
        Boolean(item && typeof item.id === 'string' && Array.isArray(item.messages)),
    );
  } catch {
    return [];
  }
}

function renderInlineMarkdown(text: string): React.ReactNode[] {
  const tokens: React.ReactNode[] = [];
  const pattern = /(\*\*[^*]+\*\*|`[^`]+`|\*[^*\n]+\*)/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let key = 0;

  while ((match = pattern.exec(text)) !== null) {
    if (match.index > lastIndex) {
      tokens.push(text.slice(lastIndex, match.index));
    }
    const token = match[0];
    if (token.startsWith('**') && token.endsWith('**')) {
      tokens.push(
        <strong key={`b_${key++}`} className="font-bold">
          {token.slice(2, -2)}
        </strong>,
      );
    } else if (token.startsWith('`') && token.endsWith('`')) {
      tokens.push(
        <code
          key={`c_${key++}`}
          className="rounded border border-[var(--hp-border)] bg-[var(--hp-surface-2)] px-1 py-0.5 font-mono text-[11px]"
        >
          {token.slice(1, -1)}
        </code>,
      );
    } else if (token.startsWith('*') && token.endsWith('*')) {
      tokens.push(
        <em key={`i_${key++}`} className="italic">
          {token.slice(1, -1)}
        </em>,
      );
    }
    lastIndex = pattern.lastIndex;
  }

  if (lastIndex < text.length) {
    tokens.push(text.slice(lastIndex));
  }
  return tokens;
}

function SafeMarkdown({ content }: { content: string }) {
  const [copiedBlock, setCopiedBlock] = useState<number | null>(null);
  const parts = content.split(/```([\s\S]*?)```/g);

  return (
    <div className="space-y-2 text-[13px] leading-relaxed break-words">
      {parts.map((part, idx) => {
        if (idx % 2 === 1) {
          const newlineIdx = part.indexOf('\n');
          const lang = newlineIdx > -1 ? part.slice(0, newlineIdx).trim() : '';
          const code = newlineIdx > -1 ? part.slice(newlineIdx + 1) : part;
          return (
            <div
              key={`code_${idx}`}
              className="overflow-hidden rounded-xl border border-[var(--hp-border)] bg-[#071426] text-[#ECF6FF]"
            >
              <div className="flex items-center justify-between border-b border-white/10 px-3 py-1.5 text-[10px] font-semibold uppercase tracking-wide text-[#9CC5FF]">
                <span>{lang || 'code'}</span>
                <button
                  type="button"
                  onClick={() => {
                    void navigator.clipboard?.writeText(code.trimEnd());
                    setCopiedBlock(idx);
                    window.setTimeout(() => setCopiedBlock(null), 1500);
                  }}
                  className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 hover:bg-white/10 hover:text-white"
                >
                  {copiedBlock === idx ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                  <span>{copiedBlock === idx ? 'Copied' : 'Copy'}</span>
                </button>
              </div>
              <pre className="overflow-x-auto p-3 font-mono text-[11px] leading-relaxed">
                <code>{code.trimEnd()}</code>
              </pre>
            </div>
          );
        }

        const lines = part.split('\n');
        const blocks: React.ReactNode[] = [];
        let listItems: string[] = [];

        const flushList = (keySuffix: string) => {
          if (listItems.length === 0) return;
          blocks.push(
            <ul key={`ul_${idx}_${keySuffix}`} className="ml-4 list-disc space-y-1">
              {listItems.map((li, liIdx) => (
                <li key={liIdx}>{renderInlineMarkdown(li)}</li>
              ))}
            </ul>,
          );
          listItems = [];
        };

        lines.forEach((rawLine, lineIdx) => {
          const line = rawLine.trim();
          if (!line) {
            flushList(String(lineIdx));
            return;
          }
          if (/^[-*]\s+/.test(line) || /^\d+\.\s+/.test(line)) {
            listItems.push(line.replace(/^([-*]|\d+\.)\s+/, ''));
            return;
          }
          flushList(String(lineIdx));
          if (/^#{1,3}\s+/.test(line)) {
            blocks.push(
              <p key={`h_${idx}_${lineIdx}`} className="font-bold text-[var(--hp-text)]">
                {renderInlineMarkdown(line.replace(/^#{1,3}\s+/, ''))}
              </p>,
            );
          } else {
            blocks.push(
              <p key={`p_${idx}_${lineIdx}`}>{renderInlineMarkdown(line)}</p>,
            );
          }
        });
        flushList('end');
        return <React.Fragment key={`seg_${idx}`}>{blocks}</React.Fragment>;
      })}
    </div>
  );
}

export function SupportAiPanel({
  fullPage = false,
  isSignedIn = true,
  onRequireAuth,
  onOpenTab,
}: SupportAiPanelProps) {
  const [threads, setThreads] = useState<ChatThread[]>(() => {
    const saved = loadSavedThreads();
    return saved.length > 0 ? saved : [createEmptyThread(fullPage ? 'general' : 'support', 'medium')];
  });
  const [activeThreadId, setActiveThreadId] = useState<string>(() => threads[0]?.id || '');
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [copiedMsgId, setCopiedMsgId] = useState<string | null>(null);
  const [showGuides, setShowGuides] = useState(false);
  const [unconfiguredNotice, setUnconfiguredNotice] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const endRef = useRef<HTMLDivElement | null>(null);

  const activeThread = useMemo(
    () => threads.find((t) => t.id === activeThreadId) || threads[0],
    [threads, activeThreadId],
  );

  const modeMeta = useMemo(
    () => MODE_META.find((m) => m.id === (activeThread?.mode || 'general')) || MODE_META[0],
    [activeThread?.mode],
  );

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(threads.slice(0, 20)));
    } catch {
      // ignore storage quota
    }
  }, [threads]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [activeThread?.messages.length, busy]);

  function updateActiveThread(updater: (t: ChatThread) => ChatThread) {
    if (!activeThread) return;
    setThreads((prev) =>
      prev.map((t) => (t.id === activeThread.id ? updater(t) : t)),
    );
  }

  function handleNewChat(modeOverride?: HopPicAiMode) {
    const next = createEmptyThread(
      modeOverride || activeThread?.mode || (fullPage ? 'general' : 'support'),
      activeThread?.thinkingLevel || 'medium',
    );
    setThreads((prev) => [next, ...prev]);
    setActiveThreadId(next.id);
    setUnconfiguredNotice(null);
  }

  function handleDeleteThread(id: string) {
    setThreads((prev) => {
      const remaining = prev.filter((t) => t.id !== id);
      if (remaining.length === 0) {
        const fresh = createEmptyThread(fullPage ? 'general' : 'support', 'medium');
        setActiveThreadId(fresh.id);
        return [fresh];
      }
      if (activeThreadId === id) {
        setActiveThreadId(remaining[0].id);
      }
      return remaining;
    });
  }

  function handleStop() {
    abortRef.current?.abort();
    abortRef.current = null;
    setBusy(false);
  }

  async function sendMessage(rawText: string, replaceFromMsgId?: string) {
    const clean = rawText.trim();
    if (!clean || busy || !activeThread) return;
    if (!isSignedIn && onRequireAuth) {
      onRequireAuth();
      return;
    }

    setUnconfiguredNotice(null);
    const priorMessages = replaceFromMsgId
      ? activeThread.messages.slice(
          0,
          Math.max(0, activeThread.messages.findIndex((m) => m.id === replaceFromMsgId)),
        )
      : activeThread.messages;

    const historyPayload = priorMessages
      .filter((m) => !m.error)
      .slice(-14)
      .map((m) => ({ role: m.role, text: m.text }));

    const userMsg: ChatMessage = {
      id: `u_${Date.now()}`,
      role: 'user',
      text: clean,
      createdAt: Date.now(),
      mode: activeThread.mode,
      thinkingLevel: activeThread.thinkingLevel,
    };

    const nextMessages = replaceFromMsgId ? priorMessages.concat(userMsg) : [...priorMessages, userMsg];
    const nextTitle =
      activeThread.title === 'New chat' || activeThread.messages.length === 0
        ? clean.slice(0, 42)
        : activeThread.title;

    updateActiveThread((t) => ({
      ...t,
      title: nextTitle,
      messages: nextMessages,
      updatedAt: Date.now(),
    }));
    setInput('');
    setBusy(true);

    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const res = await apiRequest<{
        reply: string;
        provider: 'live';
        mode?: HopPicAiMode;
        thinkingLevel?: HopPicAiThinking;
      }>('/api/ai/chat', {
        method: 'POST',
        signal: controller.signal,
        body: JSON.stringify({
          prompt: clean,
          mode: activeThread.mode,
          thinkingLevel: activeThread.thinkingLevel,
          history: historyPayload,
        }),
      });

      const assistantMsg: ChatMessage = {
        id: `a_${Date.now()}`,
        role: 'assistant',
        text: res.reply,
        createdAt: Date.now(),
        mode: res.mode || activeThread.mode,
        thinkingLevel: res.thinkingLevel || activeThread.thinkingLevel,
      };
      updateActiveThread((t) => ({
        ...t,
        messages: [...t.messages, assistantMsg],
        updatedAt: Date.now(),
      }));
    } catch (err) {
      if ((err as { name?: string })?.name === 'AbortError') return;
      const isApi = err instanceof ApiError;
      const status = isApi ? err.status : 0;
      const message =
        err instanceof Error
          ? err.message
          : 'Could not reach HopPic AI right now. Please try again.';
      if (status === 503) {
        setUnconfiguredNotice(message);
        setShowGuides(true);
      }
      updateActiveThread((t) => ({
        ...t,
        messages: [
          ...t.messages,
          {
            id: `e_${Date.now()}`,
            role: 'assistant',
            text: message,
            createdAt: Date.now(),
            error: true,
          },
        ],
        updatedAt: Date.now(),
      }));
    } finally {
      abortRef.current = null;
      setBusy(false);
    }
  }

  function handleRegenerate(assistantMsgIndex: number) {
    if (!activeThread || busy) return;
    const prevUser = [...activeThread.messages.slice(0, assistantMsgIndex)]
      .reverse()
      .find((m) => m.role === 'user');
    if (!prevUser) return;
    void sendMessage(prevUser.text, prevUser.id);
  }

  const containerClass = fullPage
    ? 'mx-auto flex h-[calc(100dvh-150px)] min-h-[440px] w-full max-w-6xl overflow-hidden lg:h-[calc(100dvh-120px)]'
    : 'flex h-[560px] flex-col overflow-hidden rounded-2xl border border-[var(--hp-border)] bg-[var(--hp-surface)]';

  return (
    <div className={containerClass}>
      {/* Desktop Thread Sidebar (Full Page mode only) */}
      {fullPage && (
        <aside className="hidden w-64 shrink-0 flex-col border-r border-[var(--hp-border)] bg-[var(--hp-surface)] md:flex">
          <div className="border-b border-[var(--hp-border)] p-3">
            <button
              type="button"
              onClick={() => handleNewChat()}
              className="flex min-h-[40px] w-full items-center justify-center gap-2 rounded-xl bg-[var(--hp-accent)] px-3 text-xs font-bold text-[var(--hp-accent-text)] transition hover:brightness-110"
            >
              <MessageSquarePlus className="h-4 w-4" />
              <span>New Chat</span>
            </button>
          </div>
          <div className="min-h-0 flex-1 space-y-1 overflow-y-auto p-2">
            {threads.map((thread) => {
              const active = thread.id === activeThread?.id;
              return (
                <div
                  key={thread.id}
                  className={`group flex items-center gap-1 rounded-xl px-2.5 py-2 text-xs transition ${
                    active
                      ? 'bg-[var(--hp-surface-2)] text-[var(--hp-text)] font-semibold'
                      : 'text-[var(--hp-muted)] hover:bg-[var(--hp-surface-2)]/60 hover:text-[var(--hp-text)]'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => setActiveThreadId(thread.id)}
                    className="min-w-0 flex-1 truncate text-left"
                  >
                    {thread.title}
                  </button>
                  <button
                    type="button"
                    aria-label="Delete chat"
                    onClick={() => handleDeleteThread(thread.id)}
                    className="shrink-0 rounded p-1 opacity-0 transition hover:text-rose-400 group-hover:opacity-100"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              );
            })}
          </div>
          <div className="border-t border-[var(--hp-border)] p-3 text-[11px] text-[var(--hp-muted)]">
            <p className="font-semibold text-[var(--hp-text)]">HopPic AI Studio</p>
            <p className="mt-0.5 leading-snug">Chats are saved locally on this device only.</p>
          </div>
        </aside>
      )}

      {/* Main AI Workspace */}
      <section className={`flex min-w-0 flex-1 flex-col bg-[var(--hp-bg)] ${fullPage ? '' : ''}`}>
        {/* Header */}
        <header className="shrink-0 border-b border-[var(--hp-border)] bg-[var(--hp-surface)] px-3.5 py-2.5 sm:px-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[var(--hp-accent)]/15 text-[var(--hp-accent)]">
                <Sparkles className="h-4 w-4" />
              </div>
              <div className="min-w-0">
                <h1 className="truncate text-sm font-extrabold text-[var(--hp-text)]">
                  {fullPage ? 'HopPic AI Studio' : 'HopPic Support AI'}
                </h1>
                <p className="truncate text-[11px] text-[var(--hp-muted)]">
                  {modeMeta.shortDesc}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-1.5">
              {/* Thinking Depth Toggle */}
              <div className="flex items-center rounded-lg border border-[var(--hp-border)] bg-[var(--hp-bg)] p-0.5">
                {THINKING_OPTIONS.map((opt) => {
                  const selected = activeThread?.thinkingLevel === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      title={opt.hint}
                      onClick={() => updateActiveThread((t) => ({ ...t, thinkingLevel: opt.id }))}
                      className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-[10px] font-bold transition ${
                        selected
                          ? 'bg-[var(--hp-accent)] text-[var(--hp-accent-text)]'
                          : 'text-[var(--hp-muted)] hover:text-[var(--hp-text)]'
                      }`}
                    >
                      {opt.id === 'high' && <Zap className="h-2.5 w-2.5" />}
                      <span>{opt.label}</span>
                    </button>
                  );
                })}
              </div>
              <button
                type="button"
                onClick={() => handleNewChat()}
                title="New chat"
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--hp-border)] bg-[var(--hp-bg)] text-[var(--hp-text)] hover:bg-[var(--hp-surface-2)] md:hidden"
              >
                <MessageSquarePlus className="h-4 w-4" />
              </button>
            </div>
          </div>

          {/* Mode Selector Tabs */}
          <div className="no-scrollbar mt-2.5 flex items-center gap-1.5 overflow-x-auto pb-0.5">
            {MODE_META.map((m) => {
              const Icon = m.icon;
              const selected = activeThread?.mode === m.id;
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => updateActiveThread((t) => ({ ...t, mode: m.id }))}
                  className={`inline-flex shrink-0 items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-semibold whitespace-nowrap transition ${
                    selected
                      ? 'border-[var(--hp-accent)] bg-[var(--hp-accent)]/15 text-[var(--hp-text)]'
                      : 'border-[var(--hp-border)] bg-[var(--hp-bg)] text-[var(--hp-muted)] hover:text-[var(--hp-text)]'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  <span>{m.label}</span>
                </button>
              );
            })}
          </div>
        </header>

        {/* Unconfigured / Offline Alert Banner */}
        {unconfiguredNotice && (
          <div className="mx-3 mt-3 flex items-start gap-2 rounded-xl border border-amber-500/40 bg-amber-500/10 p-3 text-xs text-[var(--hp-text)] sm:mx-5">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
            <div className="min-w-0 flex-1">
              <p className="font-bold">AI service unavailable</p>
              <p className="mt-0.5 text-[11px] text-[var(--hp-muted)]">{unconfiguredNotice}</p>
            </div>
          </div>
        )}

        {/* Messages / Empty State */}
        <div className="min-h-0 flex-1 overflow-y-auto px-3 py-4 sm:px-5">
          {!isSignedIn && fullPage && (
            <div className="mx-auto mb-5 max-w-2xl rounded-2xl border border-[var(--hp-border)] bg-[var(--hp-surface)] p-5 text-center">
              <Sparkles className="mx-auto h-7 w-7 text-[var(--hp-accent)]" />
              <h2 className="mt-2 text-base font-bold text-[var(--hp-text)]">Sign in to use HopPic AI</h2>
              <p className="mt-1 text-xs text-[var(--hp-muted)]">
                Log in to chat with Creator Coach, Community Architect, Pulse Writer, and Support AI.
              </p>
              {onRequireAuth && (
                <button
                  type="button"
                  onClick={onRequireAuth}
                  className="mt-3 min-h-[38px] rounded-xl bg-[var(--hp-accent)] px-5 text-xs font-bold text-[var(--hp-accent-text)]"
                >
                  Sign In
                </button>
              )}
            </div>
          )}

          {(!activeThread || activeThread.messages.length === 0) ? (
            <div className="mx-auto flex max-w-2xl flex-col items-center justify-center py-6 text-center">
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-[var(--hp-border)] bg-[var(--hp-surface)] text-[var(--hp-accent)]">
                <Bot className="h-6 w-6" />
              </div>
              <h2 className="mt-3 text-lg font-extrabold text-[var(--hp-text)]">
                How can HopPic AI help?
              </h2>
              <p className="mt-1 max-w-md text-xs text-[var(--hp-muted)]">
                Switch modes above for tailored video hooks, Discord server plans, Pulse threads, or instant feature help.
              </p>

              <div className="mt-5 grid w-full grid-cols-1 gap-2 sm:grid-cols-2">
                {modeMeta.starters.map((prompt) => (
                  <button
                    key={prompt}
                    type="button"
                    onClick={() => void sendMessage(prompt)}
                    className="rounded-xl border border-[var(--hp-border)] bg-[var(--hp-surface)] p-3 text-left text-xs font-medium text-[var(--hp-text)] transition hover:border-[var(--hp-accent)] hover:bg-[var(--hp-surface-2)]"
                  >
                    {prompt}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div className="mx-auto max-w-3xl space-y-4">
              {activeThread.messages.map((m, idx) => (
                <div
                  key={m.id}
                  className={`flex gap-2.5 ${m.role === 'user' ? 'flex-row-reverse' : ''}`}
                >
                  <div
                    className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${
                      m.role === 'user'
                        ? 'bg-[var(--hp-accent)] text-[var(--hp-accent-text)]'
                        : m.error
                        ? 'border border-rose-500/40 bg-rose-500/15 text-rose-400'
                        : 'border border-[var(--hp-border)] bg-[var(--hp-surface)] text-[var(--hp-accent)]'
                    }`}
                  >
                    {m.role === 'user' ? <User className="h-4 w-4" /> : <Bot className="h-4 w-4" />}
                  </div>
                  <div className={`max-w-[85%] space-y-1.5 ${m.role === 'user' ? 'items-end' : ''}`}>
                    <div
                      className={`rounded-2xl px-4 py-3 ${
                        m.role === 'user'
                          ? 'bg-[var(--hp-accent)] text-[var(--hp-accent-text)]'
                          : m.error
                          ? 'border border-rose-500/40 bg-rose-500/10 text-[var(--hp-text)]'
                          : 'border border-[var(--hp-border)] bg-[var(--hp-surface)] text-[var(--hp-text)]'
                      }`}
                    >
                      {m.role === 'user' ? (
                        <p className="whitespace-pre-wrap text-[13px] leading-relaxed">{m.text}</p>
                      ) : (
                        <SafeMarkdown content={m.text} />
                      )}
                    </div>
                    {m.role === 'assistant' && (
                      <div className="flex items-center gap-2 px-1 text-[10px] text-[var(--hp-muted)]">
                        <button
                          type="button"
                          onClick={() => {
                            void navigator.clipboard?.writeText(m.text);
                            setCopiedMsgId(m.id);
                            window.setTimeout(() => setCopiedMsgId(null), 1500);
                          }}
                          className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 hover:bg-[var(--hp-surface)] hover:text-[var(--hp-text)]"
                        >
                          {copiedMsgId === m.id ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                          <span>{copiedMsgId === m.id ? 'Copied' : 'Copy'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleRegenerate(idx)}
                          disabled={busy}
                          className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 hover:bg-[var(--hp-surface)] hover:text-[var(--hp-text)] disabled:opacity-40"
                        >
                          <RotateCcw className="h-3 w-3" />
                          <span>Retry</span>
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              ))}
              {busy && (
                <div className="flex items-center gap-2.5 text-xs text-[var(--hp-muted)]">
                  <div className="flex h-8 w-8 items-center justify-center rounded-full border border-[var(--hp-border)] bg-[var(--hp-surface)] text-[var(--hp-accent)]">
                    <Bot className="h-4 w-4 animate-pulse" />
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-[var(--hp-accent)]" />
                    <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-[var(--hp-accent)] [animation-delay:120ms]" />
                    <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-[var(--hp-accent)] [animation-delay:240ms]" />
                    <span className="ml-1">Thinking ({activeThread?.thinkingLevel})…</span>
                  </div>
                </div>
              )}
              <div ref={endRef} />
            </div>
          )}

          {/* Clearly Separated Offline Quick Guides */}
          <div className="mx-auto mt-6 max-w-3xl rounded-2xl border border-[var(--hp-border)] bg-[var(--hp-surface)] overflow-hidden">
            <button
              type="button"
              onClick={() => setShowGuides((v) => !v)}
              className="flex w-full items-center justify-between px-4 py-2.5 text-left text-xs font-bold text-[var(--hp-text)] hover:bg-[var(--hp-surface-2)]"
            >
              <span className="inline-flex items-center gap-2">
                <BookOpen className="h-3.5 w-3.5 text-[var(--hp-accent)]" />
                <span>Offline Quick Guides (Static Docs)</span>
              </span>
              {showGuides ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
            </button>
            {showGuides && (
              <div className="grid grid-cols-1 gap-2 border-t border-[var(--hp-border)] p-3 sm:grid-cols-2">
                {OFFLINE_GUIDES.map((g) => (
                  <div
                    key={g.title}
                    className="rounded-xl border border-[var(--hp-border)] bg-[var(--hp-bg)] p-3"
                  >
                    <p className="text-xs font-bold text-[var(--hp-text)]">{g.title}</p>
                    <p className="mt-1 text-[11px] leading-relaxed text-[var(--hp-muted)]">{g.body}</p>
                  </div>
                ))}
                {onOpenTab && (
                  <div className="sm:col-span-2 flex flex-wrap gap-1.5 pt-1">
                    {(['communities', 'pulse', 'store', 'live', 'support'] as const).map((tab) => (
                      <button
                        key={tab}
                        type="button"
                        onClick={() => onOpenTab(tab)}
                        className="rounded-lg border border-[var(--hp-border)] bg-[var(--hp-bg)] px-2.5 py-1 text-[11px] font-semibold capitalize text-[var(--hp-text)] hover:border-[var(--hp-accent)]"
                      >
                        Open {tab}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Composer */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void sendMessage(input);
          }}
          className="shrink-0 border-t border-[var(--hp-border)] bg-[var(--hp-surface)] p-3 sm:px-5"
        >
          <div className="mx-auto flex max-w-3xl items-end gap-2">
            <textarea
              rows={1}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  void sendMessage(input);
                }
              }}
              placeholder={`Message HopPic AI (${modeMeta.label} mode)…`}
              className="max-h-32 min-h-[42px] flex-1 resize-none rounded-xl border border-[var(--hp-border)] bg-[var(--hp-bg)] px-3.5 py-2.5 text-xs text-[var(--hp-text)] outline-none placeholder:text-[var(--hp-muted)] focus:border-[var(--hp-accent)]"
            />
            {busy ? (
              <button
                type="button"
                onClick={handleStop}
                aria-label="Stop generating"
                className="flex h-[42px] w-[42px] shrink-0 items-center justify-center rounded-xl bg-rose-500 text-white hover:brightness-110"
              >
                <Square className="h-4 w-4 fill-current" />
              </button>
            ) : (
              <button
                type="submit"
                disabled={!input.trim()}
                aria-label="Send message"
                className="flex h-[42px] w-[42px] shrink-0 items-center justify-center rounded-xl bg-[var(--hp-accent)] text-[var(--hp-accent-text)] transition hover:brightness-110 disabled:opacity-45"
              >
                <Send className="h-4 w-4" />
              </button>
            )}
          </div>
        </form>
      </section>
    </div>
  );
}
