import React, { useEffect, useState } from 'react';
import { Lock, Search, Send, ShieldCheck } from 'lucide-react';
import { apiRequest, ApiError } from '../lib/api';
import { scanForSecrets, type SecretFinding } from '../shared/security';
import type { DirectMessageRecord, DirectThreadRecord, PrivateAccountDetails } from '../shared/types';
import { SecretWarningDialog } from './SecretWarningDialog';

interface InboxViewProps {
  currentUser: PrivateAccountDetails | null;
  onRequireAuth: () => void;
  onOpenSafetyCentre: () => void;
}

export const InboxView: React.FC<InboxViewProps> = ({
  currentUser,
  onRequireAuth,
  onOpenSafetyCentre,
}) => {
  const [threads, setThreads] = useState<DirectThreadRecord[]>([]);
  const [messages, setMessages] = useState<DirectMessageRecord[]>([]);
  const [selectedThreadId, setSelectedThreadId] = useState<string | null>(null);
  const [tab, setTab] = useState<'all' | 'requests'>('all');
  const [search, setSearch] = useState('');
  const [draft, setDraft] = useState('');
  const [error, setError] = useState<string | null>(null);

  const [secretFindings, setSecretFindings] = useState<SecretFinding[]>([]);
  const [secretWarningOpen, setSecretWarningOpen] = useState(false);

  async function loadInbox() {
    if (!currentUser) return;
    try {
      const res = await apiRequest<{ threads: DirectThreadRecord[]; messages: DirectMessageRecord[] }>('/api/inbox');
      setThreads(res.threads);
      setMessages(res.messages);
      if (!selectedThreadId && res.threads.length > 0) {
        setSelectedThreadId(res.threads[0].id);
      }
    } catch {
      // handled cleanly
    }
  }

  useEffect(() => {
    loadInbox();
  }, [currentUser?.id]);

  if (!currentUser) {
    return (
      <div className="mx-auto max-w-xl px-4 py-16 text-center">
        <div className="rounded-2xl border border-white/10 bg-[var(--hp-surface)] p-8">
          <Lock className="mx-auto h-10 w-10 text-[var(--hp-accent)]" />
          <h1 className="mt-4 font-display text-2xl font-bold">Inbox &amp; Trust Notices</h1>
          <p className="mt-2 text-sm text-[var(--hp-muted)]">
            Sign in to read official Trust &amp; Safety updates and creator messages.
          </p>
          <button
            type="button"
            onClick={onRequireAuth}
            className="mt-6 min-h-[44px] rounded-xl bg-[var(--hp-accent)] px-6 text-sm font-semibold text-[var(--hp-accent-text)]"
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
    if (search.trim()) {
      return t.title.toLowerCase().includes(search.toLowerCase());
    }
    return true;
  });

  const activeThread = threads.find((t) => t.id === selectedThreadId) || visibleThreads[0] || null;
  const activeMessages = messages.filter((m) => m.threadId === activeThread?.id);

  async function sendMessage(acknowledgeSecretWarning = false) {
    if (!activeThread || !draft.trim()) return;
    setError(null);

    if (!acknowledgeSecretWarning) {
      const scan = scanForSecrets(draft);
      if (scan.hasPotentialSecret) {
        setSecretFindings(scan.findings);
        setSecretWarningOpen(true);
        return;
      }
    }

    try {
      const res = await apiRequest<{ message: DirectMessageRecord }>(
        `/api/inbox/threads/${activeThread.id}/messages`,
        {
          method: 'POST',
          body: JSON.stringify({ body: draft, acknowledgeSecretWarning }),
        },
      );
      setMessages((prev) => [...prev, res.message]);
      setDraft('');
      setSecretWarningOpen(false);
    } catch (err) {
      if (err instanceof ApiError && err.data.secretWarning) {
        setSecretFindings((err.data.findings as SecretFinding[]) || []);
        setSecretWarningOpen(true);
      } else {
        setError(err instanceof Error ? err.message : 'Unable to send message.');
      }
    }
  }

  return (
    <div className="mx-auto max-w-6xl px-4 pt-5 pb-24 lg:px-8 lg:py-8">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/10 pb-5">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight">Inbox</h1>
          <p className="mt-1 text-xs text-[var(--hp-muted)]">
            Standard HTTPS transport encryption active · Audited E2EE protocol scheduled for Phase 6
          </p>
        </div>
        <button
          type="button"
          onClick={onOpenSafetyCentre}
          className="min-h-[40px] rounded-xl border border-white/10 bg-[var(--hp-surface)] px-3.5 text-xs font-semibold text-[var(--hp-text)] hover:bg-[var(--hp-surface-2)]"
        >
          Open Safety Centre
        </button>
      </div>

      {currentUser.showInboxActivitySummary && (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-white/10 bg-[var(--hp-surface)] px-4 py-3 text-xs text-[var(--hp-muted)]">
          <span>
            Activity Summary · <strong className="text-[var(--hp-text)]">{threads.length}</strong> active threads · Removable in Profile Settings
          </span>
          <span className="font-mono-nums text-[var(--hp-accent)]">
            {currentUser.readReceiptsEnabled ? 'Read receipts on' : 'Read receipts off'}
          </span>
        </div>
      )}

      <div className="mt-5 grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Conversation List */}
        <div className="space-y-3 lg:col-span-5">
          <div className="flex items-center gap-2 rounded-xl border border-white/10 bg-[var(--hp-surface)] px-3">
            <Search className="h-4 w-4 text-[var(--hp-muted)]" />
            <input
              type="search"
              aria-label="Search inbox conversations"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search inbox..."
              className="w-full min-h-[42px] bg-transparent text-sm focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-2 gap-1 rounded-xl bg-[var(--hp-surface)] p-1">
            <button
              type="button"
              onClick={() => setTab('all')}
              className={`min-h-[38px] rounded-lg text-xs font-semibold ${
                tab === 'all' ? 'bg-[var(--hp-surface-2)] text-[var(--hp-accent)]' : 'text-[var(--hp-muted)]'
              }`}
            >
              Messages
            </button>
            <button
              type="button"
              onClick={() => setTab('requests')}
              className={`min-h-[38px] rounded-lg text-xs font-semibold ${
                tab === 'requests' ? 'bg-[var(--hp-surface-2)] text-[var(--hp-accent)]' : 'text-[var(--hp-muted)]'
              }`}
            >
              Requests
            </button>
          </div>

          <div className="space-y-2">
            {visibleThreads.length === 0 ? (
              <p className="rounded-xl border border-white/10 bg-[var(--hp-surface)] p-5 text-center text-sm text-[var(--hp-muted)]">
                No conversations in this tab.
              </p>
            ) : (
              visibleThreads.map((t) => {
                const selected = activeThread?.id === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setSelectedThreadId(t.id)}
                    className={`flex w-full items-start gap-3 rounded-2xl border p-3.5 text-left transition-colors ${
                      selected
                        ? 'border-[var(--hp-accent)]/60 bg-[var(--hp-surface-2)]'
                        : 'border-white/10 bg-[var(--hp-surface)] hover:border-white/20'
                    }`}
                  >
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[var(--hp-bg)] font-display text-sm font-bold text-[var(--hp-accent)]">
                      {t.isTrustSafetySystem ? <ShieldCheck className="h-5 w-5" /> : t.title.slice(0, 2).toUpperCase()}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="truncate text-sm font-semibold">{t.title}</span>
                        {t.isTrustSafetySystem && (
                          <span className="shrink-0 text-[11px] font-semibold text-[var(--hp-accent)]">
                            Official
                          </span>
                        )}
                      </div>
                      <p className="mt-1 truncate text-xs text-[var(--hp-muted)]">{t.lastMessagePreview}</p>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>

        {/* Message Thread */}
        <div className="flex min-h-[420px] flex-col rounded-2xl border border-white/10 bg-[var(--hp-surface)] lg:col-span-7">
          {activeThread ? (
            <>
              <div className="border-b border-white/10 px-5 py-3.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="font-display text-base font-semibold">{activeThread.title}</div>
                  {activeThread.isTrustSafetySystem && (
                    <span className="text-xs text-[var(--hp-accent)]">Official System Account · Read-Only</span>
                  )}
                </div>
              </div>

              <div className="flex-1 space-y-3 overflow-y-auto p-4">
                {activeMessages.map((m) => {
                  const mine = m.senderId === currentUser.id;
                  return (
                    <div
                      key={m.id}
                      className={`max-w-[85%] rounded-2xl px-4 py-3 text-sm ${
                        m.isSystemTrustSafety
                          ? 'border border-[var(--hp-accent)]/30 bg-[var(--hp-surface-2)] text-[var(--hp-text)]'
                          : mine
                          ? 'ml-auto bg-[var(--hp-accent)] text-[var(--hp-accent-text)]'
                          : 'bg-[var(--hp-bg)] text-[var(--hp-text)]'
                      }`}
                    >
                      <div className="text-[11px] font-semibold opacity-75">
                        {m.senderName}
                      </div>
                      <p className="mt-1 leading-relaxed break-words">{m.body}</p>
                    </div>
                  );
                })}
              </div>

              {error && (
                <div className="mx-4 mb-2 rounded-xl border border-red-400/30 bg-red-950/40 px-3 py-2 text-xs text-red-200">
                  {error}
                </div>
              )}

              {activeThread.isTrustSafetySystem ? (
                <div className="border-t border-white/10 bg-[var(--hp-bg)]/60 px-4 py-3 text-xs text-[var(--hp-muted)]">
                  Trust &amp; Safety system notices cannot be replied to, blocked, or deleted. Submit appeals in the Safety Centre.
                </div>
              ) : (
                <div className="flex items-center gap-2 border-t border-white/10 p-3">
                  <input
                    type="text"
                    aria-label="Send direct message"
                    value={draft}
                    onChange={(e) => setDraft(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        sendMessage(false);
                      }
                    }}
                    placeholder="Write a message (Secret Send Warning active)..."
                    className="flex-1 min-h-[42px] rounded-xl border border-white/10 bg-[var(--hp-bg)] px-3.5 text-sm"
                  />
                  <button
                    type="button"
                    onClick={() => sendMessage(false)}
                    aria-label="Send message"
                    className="flex h-[42px] w-[42px] items-center justify-center rounded-xl bg-[var(--hp-accent)] text-[var(--hp-accent-text)]"
                  >
                    <Send className="h-4 w-4" />
                  </button>
                </div>
              )}
            </>
          ) : (
            <div className="flex flex-1 items-center justify-center p-8 text-sm text-[var(--hp-muted)]">
              Select a conversation to view messages.
            </div>
          )}
        </div>
      </div>

      <SecretWarningDialog
        isOpen={secretWarningOpen}
        findings={secretFindings}
        onEdit={() => setSecretWarningOpen(false)}
        onSendAnyway={() => sendMessage(true)}
      />
    </div>
  );
};
