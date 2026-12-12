import React, { useEffect, useState } from 'react';
import { Flag, Lock, Plus, Search, Send, ShieldCheck, Trash2, Undo2 } from 'lucide-react';
import { apiRequest, ApiError } from '../lib/api';
import { scanForSecrets, type SecretFinding } from '../shared/security';
import type { DirectMessageRecord, DirectThreadRecord, PrivateAccountDetails } from '../shared/types';
import { SecretWarningDialog } from './SecretWarningDialog';

interface InboxViewProps {
  currentUser: PrivateAccountDetails | null;
  onRequireAuth: () => void;
  onOpenSafetyCentre: () => void;
  onReportMessage?: (target: { targetType: 'message'; targetId: string; targetLabel: string }) => void;
}

export const InboxView: React.FC<InboxViewProps> = ({
  currentUser,
  onRequireAuth,
  onOpenSafetyCentre,
  onReportMessage,
}) => {
  const [threads, setThreads] = useState<DirectThreadRecord[]>([]);
  const [messages, setMessages] = useState<DirectMessageRecord[]>([]);
  const [selectedThreadId, setSelectedThreadId] = useState<string | null>(null);
  const [tab, setTab] = useState<'all' | 'requests'>('all');
  const [search, setSearch] = useState('');
  const [draft, setDraft] = useState('');
  const [newUsername, setNewUsername] = useState('');
  const [showNewThread, setShowNewThread] = useState(false);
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
      } else if (selectedThreadId && !res.threads.some((t) => t.id === selectedThreadId)) {
        setSelectedThreadId(res.threads[0]?.id || null);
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
      <div className="mx-auto max-w-xl px-4 py-12 pb-24 text-center">
        <div className="rounded-xl border border-[var(--hp-border)] bg-[var(--hp-surface)] p-8">
          <Lock className="mx-auto h-10 w-10 text-[var(--hp-muted)]" />
          <h1 className="mt-4 text-xl font-bold">Inbox &amp; Notices</h1>
          <p className="mt-2 text-sm text-[var(--hp-muted)]">
            Sign in to read official Trust &amp; Safety notices and direct messages.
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
    if (search.trim()) {
      return t.title.toLowerCase().includes(search.toLowerCase());
    }
    return true;
  });

  const activeThread = threads.find((t) => t.id === selectedThreadId) || visibleThreads[0] || null;
  const activeMessages = messages.filter((m) => m.threadId === activeThread?.id);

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
      setTab('all');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to start conversation.');
    }
  }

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
      setThreads((prev) =>
        prev.map((t) =>
          t.id === activeThread.id ? { ...t, lastMessagePreview: res.message.body.slice(0, 80) } : t,
        ),
      );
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
      await loadInbox();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to clear conversation.');
    }
  }

  return (
    <div className="mx-auto max-w-6xl px-4 pt-5 pb-24 lg:px-8 lg:py-8">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[var(--hp-border)] pb-5">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Inbox</h1>
          <p className="mt-1 text-xs text-[var(--hp-muted)]">
            HTTPS transport security active · Previous DMs from deleted accounts remain as &ldquo;Deleted account&rdquo; for continuity
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setShowNewThread((v) => !v)}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-[var(--hp-accent)] px-3.5 text-xs font-semibold text-[var(--hp-accent-text)]"
          >
            <Plus className="h-4 w-4" />
            New Message
          </button>
          <button
            type="button"
            onClick={onOpenSafetyCentre}
            className="min-h-[40px] rounded-lg border border-[var(--hp-border)] bg-[var(--hp-surface)] px-3.5 text-xs font-semibold text-[var(--hp-text)] hover:bg-[var(--hp-surface-2)]"
          >
            Open Safety Centre
          </button>
        </div>
      </div>

      {showNewThread && (
        <form
          onSubmit={handleStartConversation}
          className="mt-4 flex flex-wrap items-center gap-2 rounded-xl border border-[var(--hp-border)] bg-[var(--hp-surface)] p-3.5"
        >
          <input
            type="text"
            value={newUsername}
            onChange={(e) => setNewUsername(e.target.value)}
            placeholder="Enter @username to message"
            className="min-h-[40px] flex-1 min-w-[200px] rounded-lg border border-[var(--hp-border)] bg-[var(--hp-bg)] px-3 text-sm"
          />
          <button
            type="submit"
            className="min-h-[40px] rounded-lg bg-[var(--hp-accent)] px-4 text-xs font-semibold text-[var(--hp-accent-text)]"
          >
            Start Chat
          </button>
        </form>
      )}

      {currentUser.showInboxActivitySummary && (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--hp-border)] bg-[var(--hp-surface)] px-4 py-3 text-xs text-[var(--hp-muted)]">
          <span>
            Activity Summary · <strong className="text-[var(--hp-text)]">{threads.length}</strong> active threads
          </span>
          <span className="font-mono-nums text-[var(--hp-text)]">
            {currentUser.readReceiptsEnabled ? 'Read receipts on' : 'Read receipts off'}
          </span>
        </div>
      )}

      <div className="mt-5 grid grid-cols-1 gap-5 lg:grid-cols-12">
        <div className="space-y-3 lg:col-span-5">
          <div className="flex items-center gap-2 rounded-lg border border-[var(--hp-border)] bg-[var(--hp-surface)] px-3">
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

          <div className="grid grid-cols-2 gap-1 rounded-lg border border-[var(--hp-border)] bg-[var(--hp-surface)] p-1">
            <button
              type="button"
              onClick={() => setTab('all')}
              className={`min-h-[36px] rounded-md text-xs font-semibold ${
                tab === 'all' ? 'bg-[var(--hp-surface-2)] text-[var(--hp-text)]' : 'text-[var(--hp-muted)]'
              }`}
            >
              Messages
            </button>
            <button
              type="button"
              onClick={() => setTab('requests')}
              className={`min-h-[36px] rounded-md text-xs font-semibold ${
                tab === 'requests' ? 'bg-[var(--hp-surface-2)] text-[var(--hp-text)]' : 'text-[var(--hp-muted)]'
              }`}
            >
              Requests
            </button>
          </div>

          <div className="space-y-2">
            {visibleThreads.length === 0 ? (
              <p className="rounded-lg border border-[var(--hp-border)] bg-[var(--hp-surface)] p-5 text-center text-sm text-[var(--hp-muted)]">
                No conversations in this tab.
              </p>
            ) : (
              visibleThreads.map((t) => {
                const selected = activeThread?.id === t.id;
                const isDeletedPeer = t.title === 'Deleted account';
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setSelectedThreadId(t.id)}
                    className={`flex w-full items-start gap-3 rounded-xl border p-3.5 text-left transition-colors ${
                      selected
                        ? 'border-[var(--hp-accent)] bg-[var(--hp-surface-2)]'
                        : 'border-[var(--hp-border)] bg-[var(--hp-surface)] hover:bg-[var(--hp-surface-2)]/60'
                    }`}
                  >
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[var(--hp-bg)] text-xs font-bold text-[var(--hp-text)]">
                      {t.isTrustSafetySystem ? (
                        <ShieldCheck className="h-5 w-5" />
                      ) : isDeletedPeer ? (
                        'DA'
                      ) : (
                        t.title.slice(0, 2).toUpperCase()
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="truncate text-sm font-semibold">{t.title}</span>
                        {t.isTrustSafetySystem && (
                          <span className="shrink-0 text-[11px] font-semibold text-[var(--hp-text)]">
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

        <div className="flex min-h-[420px] flex-col rounded-xl border border-[var(--hp-border)] bg-[var(--hp-surface)] lg:col-span-7">
          {activeThread ? (
            <>
              <div className="border-b border-[var(--hp-border)] px-5 py-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-base font-semibold">{activeThread.title}</div>
                  {activeThread.isTrustSafetySystem ? (
                    <span className="text-xs text-[var(--hp-muted)]">Official System Channel · Read-Only</span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => handleClearThread(activeThread.id)}
                      className="inline-flex min-h-[34px] items-center gap-1 rounded-md border border-[var(--hp-border)] px-2.5 text-xs text-[var(--hp-muted)] hover:text-[var(--hp-text)]"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      Clear for me
                    </button>
                  )}
                </div>
              </div>

              <div className="flex-1 space-y-3 overflow-y-auto p-4">
                {activeMessages.length === 0 ? (
                  <p className="py-8 text-center text-xs text-[var(--hp-muted)]">No messages to display.</p>
                ) : (
                  activeMessages.map((m) => {
                    const mine = m.senderId === currentUser.id && !m.senderDeletedAccount;
                    return (
                      <div
                        key={m.id}
                        className={`max-w-[85%] rounded-xl px-4 py-3 text-sm ${
                          m.isSystemTrustSafety
                            ? 'border border-[var(--hp-border-strong)] bg-[var(--hp-surface-2)] text-[var(--hp-text)]'
                            : mine
                            ? 'ml-auto bg-[var(--hp-accent)] text-[var(--hp-accent-text)]'
                            : 'border border-[var(--hp-border)] bg-[var(--hp-bg)] text-[var(--hp-text)]'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-3 text-[11px] font-semibold opacity-80">
                          <span>{m.senderDeletedAccount ? 'Deleted account' : m.senderName}</span>
                          {!m.isSystemTrustSafety && (
                            <span className="flex items-center gap-2 font-normal">
                              <button
                                type="button"
                                onClick={() => handleDeleteMessage(m.id, 'self')}
                                title="Delete for me"
                                className="hover:underline"
                              >
                                Hide
                              </button>
                              {mine && (
                                <button
                                  type="button"
                                  onClick={() => handleDeleteMessage(m.id, 'unsend')}
                                  title="Unsend for everyone"
                                  className="inline-flex items-center gap-0.5 hover:underline"
                                >
                                  <Undo2 className="h-3 w-3" />
                                  Unsend
                                </button>
                              )}
                              {!mine && onReportMessage && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    onReportMessage({
                                      targetType: 'message',
                                      targetId: m.id,
                                      targetLabel: `Message excerpt: "${m.body.slice(0, 60)}"`,
                                    })
                                  }
                                  title="Report message excerpt"
                                  className="inline-flex items-center gap-0.5 hover:underline"
                                >
                                  <Flag className="h-3 w-3" />
                                  Report
                                </button>
                              )}
                            </span>
                          )}
                        </div>
                        <p className="mt-1 leading-relaxed break-words">{m.body}</p>
                      </div>
                    );
                  })
                )}
              </div>

              {error && (
                <div
                  style={{
                    backgroundColor: 'var(--hp-danger-bg)',
                    borderColor: 'var(--hp-danger-border)',
                    color: 'var(--hp-danger-text)',
                  }}
                  className="mx-4 mb-2 rounded-lg border px-3 py-2 text-xs"
                >
                  {error}
                </div>
              )}

              {activeThread.isTrustSafetySystem ? (
                <div className="border-t border-[var(--hp-border)] bg-[var(--hp-bg)] px-4 py-3 text-xs text-[var(--hp-muted)]">
                  Official Trust &amp; Safety system notices cannot be replied to or blocked. Use Safety Centre for appeals.
                </div>
              ) : activeThread.title === 'Deleted account' ? (
                <div className="border-t border-[var(--hp-border)] bg-[var(--hp-bg)] px-4 py-3 text-xs text-[var(--hp-muted)]">
                  This account was deleted. Previous messages remain visible for continuity, and new replies are disabled.
                </div>
              ) : (
                <div className="flex items-center gap-2 border-t border-[var(--hp-border)] p-3">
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
                    placeholder="Write a message..."
                    className="flex-1 min-h-[42px] rounded-lg border border-[var(--hp-border)] bg-[var(--hp-bg)] px-3.5 text-sm"
                  />
                  <button
                    type="button"
                    onClick={() => sendMessage(false)}
                    aria-label="Send message"
                    className="flex h-[42px] w-[42px] items-center justify-center rounded-lg bg-[var(--hp-accent)] text-[var(--hp-accent-text)]"
                  >
                    <Send className="h-4 w-4" />
                  </button>
                </div>
              )}
            </>
          ) : (
            <div className="flex flex-1 items-center justify-center p-8 text-sm text-[var(--hp-muted)]">
              Select a conversation or start a new message.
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
