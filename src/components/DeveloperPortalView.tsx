/**
 * @file src/components/DeveloperPortalView.tsx
 * @description Dedicated HopPic Bot Developer Portal (public to bot builders & server owners).
 * Completely separate from the internal HopPic Dev Station (which is for core HopPic engineers only).
 * Includes Bot Applications, Command Editor, Live API Tester (matching real backend `{ input }` contract),
 * Endpoint/Invite Builder, and FULL searchable Bot Developer Documentation.
 */

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  ArrowLeft,
  BookOpen,
  Bot,
  Check,
  Code2,
  Copy,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  Play,
  Plus,
  RefreshCw,
  Save,
  Search,
  Server,
  ShieldCheck,
  Terminal,
  Trash2,
  Zap,
} from 'lucide-react';
import { apiRequest } from '../lib/api';
import type { CommunityBotCommand, CommunityBotRecord, PrivateAccountDetails } from '../shared/types';

type PortalTab = 'apps' | 'commands' | 'runner' | 'oauth' | 'docs';
type DocSectionId =
  | 'quickstart'
  | 'auth'
  | 'endpoints'
  | 'commands'
  | 'variables'
  | 'errors'
  | 'limits'
  | 'security';
type DocLang = 'js' | 'curl' | 'python' | 'go';

interface DevServerSummary {
  id: string;
  name: string;
  category: string;
  memberCount: number;
  bots: CommunityBotRecord[];
}

interface DeveloperPortalViewProps {
  currentUser: PrivateAccountDetails | null;
  onRequireAuth: () => void;
  onBackToSettings?: () => void;
  onOpenCommunities?: () => void;
}

const EMOJI_CHOICES = ['🤖', '⚡', '🛡️', '🎵', '🔥', '🎮', '📦', '🧠', '🎯', '🚀'];

const DEFAULT_SNIPPET = `// HopPic Bot Command Handler Example
if (command === 'ping') return 'Pong! Bot is online.';
if (command === 'welcome') return 'Welcome to {server}, {user}!';`;

const DOC_SECTIONS: Array<{ id: DocSectionId; label: string; keywords: string }> = [
  { id: 'quickstart', label: 'Quickstart Guide', keywords: 'start setup install first bot hello ping' },
  { id: 'auth', label: 'Authentication & Tokens', keywords: 'token hpb bearer session header cookie auth secret' },
  { id: 'endpoints', label: 'REST API Reference', keywords: 'get post patch delete endpoint overview bots run route' },
  { id: 'commands', label: 'Commands & Triggers', keywords: 'slash prefix trigger bang command schema max length' },
  { id: 'variables', label: 'Template Variables', keywords: 'user server args placeholder interpolation' },
  { id: 'errors', label: 'Status & Error Codes', keywords: '400 401 403 404 429 500 error response json' },
  { id: 'limits', label: 'Quotas & Rate Limits', keywords: 'limit max length size commands snippet bot' },
  { id: 'security', label: 'Security Best Practices', keywords: 'security leak rotate permission admin owner' },
];

export const DeveloperPortalView: React.FC<DeveloperPortalViewProps> = ({
  currentUser,
  onRequireAuth,
  onBackToSettings,
  onOpenCommunities,
}) => {
  const [tab, setTab] = useState<PortalTab>('apps');
  const [servers, setServers] = useState<DevServerSummary[]>([]);
  const [totalBots, setTotalBots] = useState(0);
  const [totalInvocations, setTotalInvocations] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const [selectedServerId, setSelectedServerId] = useState('');
  const [selectedBotId, setSelectedBotId] = useState('');

  // Create bot modal
  const [createOpen, setCreateOpen] = useState(false);
  const [newBotName, setNewBotName] = useState('');
  const [newBotEmoji, setNewBotEmoji] = useState('🤖');
  const [newBotDesc, setNewBotDesc] = useState('');
  const [creating, setCreating] = useState(false);
  const [freshTokenBanner, setFreshTokenBanner] = useState<{ botName: string; token: string } | null>(null);

  // Command editor
  const [editCommands, setEditCommands] = useState<CommunityBotCommand[]>([]);
  const [editEnabled, setEditEnabled] = useState(true);
  const [savingBot, setSavingBot] = useState(false);

  // Token reveal / copy
  const [showToken, setShowToken] = useState(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  // Live runner
  const [runInput, setRunInput] = useState('!ping');
  const [running, setRunning] = useState(false);
  const [runOutput, setRunOutput] = useState<string | null>(null);

  // Full Documentation state
  const [docSection, setDocSection] = useState<DocSectionId>('quickstart');
  const [docSearch, setDocSearch] = useState('');
  const [docLang, setDocLang] = useState<DocLang>('js');

  const notify = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast((cur) => (cur === msg ? null : cur)), 2600);
  };

  const copyText = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      notify('Copied to clipboard');
      window.setTimeout(() => setCopiedKey((cur) => (cur === key ? null : cur)), 1800);
    } catch {
      notify('Copy unavailable in this browser.');
    }
  };

  const loadOverview = useCallback(async () => {
    if (!currentUser) return;
    setLoading(true);
    setError(null);
    try {
      const res = await apiRequest<{
        servers: DevServerSummary[];
        totalBots: number;
        totalInvocations: number;
      }>('/api/dev/overview');
      const list = Array.isArray(res.servers) ? res.servers : [];
      setServers(list);
      setTotalBots(res.totalBots || 0);
      setTotalInvocations(res.totalInvocations || 0);
      if (list.length > 0 && !list.some((s) => s.id === selectedServerId)) {
        setSelectedServerId(list[0].id);
        setSelectedBotId(list[0].bots[0]?.id || '');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load Bot Developer Portal.');
    } finally {
      setLoading(false);
    }
  }, [currentUser, selectedServerId]);

  useEffect(() => {
    void loadOverview();
  }, [loadOverview]);

  const activeServer = useMemo(
    () => servers.find((s) => s.id === selectedServerId) || servers[0] || null,
    [servers, selectedServerId],
  );

  const activeBot = useMemo(
    () => activeServer?.bots.find((b) => b.id === selectedBotId) || activeServer?.bots[0] || null,
    [activeServer, selectedBotId],
  );

  useEffect(() => {
    if (activeBot) {
      setEditCommands(
        Array.isArray(activeBot.commands) && activeBot.commands.length > 0
          ? activeBot.commands.map((c) => ({ ...c }))
          : [{ trigger: 'ping', description: 'Check bot status', responseTemplate: 'Pong! {user}, {server} bot is online.' }],
      );
      setEditEnabled(activeBot.enabled !== false);
      setRunInput(`!${activeBot.commands?.[0]?.trigger || 'ping'}`);
      setShowToken(false);
      setRunOutput(null);
    }
  }, [activeBot]);

  const origin = typeof window !== 'undefined' ? window.location.origin : 'https://hoppic.kaydankotze17.workers.dev';
  const endpointUrl = useMemo(() => {
    const srvId = activeServer?.id || ':serverId';
    const bId = activeBot?.id || ':botId';
    return `${origin}/api/groups/${srvId}/bots/${bId}/run`;
  }, [origin, activeServer?.id, activeBot?.id]);

  async function handleCreateBot(e: React.FormEvent) {
    e.preventDefault();
    if (!activeServer || !newBotName.trim()) return;
    setCreating(true);
    setError(null);
    try {
      const res = await apiRequest<{ bot: CommunityBotRecord; revealedToken?: string }>(
        `/api/groups/${activeServer.id}/bots`,
        {
          method: 'POST',
          body: JSON.stringify({
            name: newBotName.trim(),
            avatarEmoji: newBotEmoji,
            description: newBotDesc.trim() || 'Custom HopPic community bot',
            commands: [
              { trigger: 'ping', description: 'Check bot status', responseTemplate: `Pong! ${newBotName.trim()} is online.` },
              { trigger: 'welcome', description: 'Greet members', responseTemplate: 'Welcome to {server}, {user}!' },
            ],
            codeSnippet: DEFAULT_SNIPPET,
          }),
        },
      );
      setNewBotName('');
      setNewBotDesc('');
      setCreateOpen(false);
      if (res.revealedToken) {
        setFreshTokenBanner({ botName: res.bot.name, token: res.revealedToken });
      }
      await loadOverview();
      setSelectedBotId(res.bot.id);
      notify(`Created bot "${res.bot.name}"`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create bot.');
    } finally {
      setCreating(false);
    }
  }

  async function handleSaveBot() {
    if (!activeServer || !activeBot) return;
    setSavingBot(true);
    setError(null);
    try {
      await apiRequest(`/api/groups/${activeServer.id}/bots/${activeBot.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          enabled: editEnabled,
          commands: editCommands.filter((c) => c.trigger.trim() && c.responseTemplate.trim()),
        }),
      });
      await loadOverview();
      notify('Bot configuration saved');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save bot changes.');
    } finally {
      setSavingBot(false);
    }
  }

  async function handleDeleteBot(bot: CommunityBotRecord) {
    if (!activeServer) return;
    setError(null);
    try {
      await apiRequest(`/api/groups/${activeServer.id}/bots/${bot.id}`, {
        method: 'DELETE',
      });
      await loadOverview();
      setSelectedBotId('');
      notify(`Deleted "${bot.name}"`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete bot.');
    }
  }

  async function handleRunBot(e: React.FormEvent) {
    e.preventDefault();
    if (!activeServer || !activeBot || !runInput.trim()) return;
    setRunning(true);
    setRunOutput(null);
    setError(null);
    try {
      const res = await apiRequest<{
        ok: boolean;
        botName: string;
        command: string;
        output: string;
        invocationsCount: number;
      }>(`/api/groups/${activeServer.id}/bots/${activeBot.id}/run`, {
        method: 'POST',
        body: JSON.stringify({ input: runInput.trim() }),
      });
      setRunOutput(JSON.stringify(res, null, 2));
      await loadOverview();
      notify('Command executed');
    } catch (err) {
      setRunOutput(
        JSON.stringify(
          { error: err instanceof Error ? err.message : 'Bot invocation failed.' },
          null,
          2,
        ),
      );
    } finally {
      setRunning(false);
    }
  }

  const filteredDocSections = useMemo(() => {
    const q = docSearch.trim().toLowerCase();
    if (!q) return DOC_SECTIONS;
    return DOC_SECTIONS.filter(
      (s) => s.label.toLowerCase().includes(q) || s.keywords.includes(q),
    );
  }, [docSearch]);

  const codeExample = useMemo(() => {
    const rawTrigger = (editCommands[0]?.trigger || 'ping').replace(/^[!/]+/, '');
    const sampleInput = `!${rawTrigger} hello`;
    if (docLang === 'curl') {
      return `curl -X POST "${endpointUrl}" \\
  -H "Content-Type: application/json" \\
  -H "Authorization: Bearer YOUR_SESSION_TOKEN" \\
  -d '{"input":"${sampleInput}"}'`;
    }
    if (docLang === 'python') {
      return `import requests

url = "${endpointUrl}"
headers = {
    "Content-Type": "application/json",
    "Authorization": "Bearer YOUR_SESSION_TOKEN",
}
payload = {"input": "${sampleInput}"}

res = requests.post(url, headers=headers, json=payload, timeout=15)
res.raise_for_status()
data = res.json()
print(data["output"])  # Bot reply string`;
    }
    if (docLang === 'go') {
      return `package main

import (
  "bytes"
  "fmt"
  "io"
  "net/http"
)

func main() {
  body := []byte(\`{"input":"${sampleInput}"}\`)
  req, _ := http.NewRequest("POST", "${endpointUrl}", bytes.NewBuffer(body))
  req.Header.Set("Content-Type", "application/json")
  req.Header.Set("Authorization", "Bearer YOUR_SESSION_TOKEN")

  res, err := http.DefaultClient.Do(req)
  if err != nil { panic(err) }
  defer res.Body.Close()

  out, _ := io.ReadAll(res.Body)
  fmt.Println(string(out))
}`;
    }
    return `const res = await fetch("${endpointUrl}", {
  method: "POST",
  headers: {
    "Content-Type": "application/json",
    "Authorization": "Bearer YOUR_SESSION_TOKEN",
  },
  body: JSON.stringify({
    input: "${sampleInput}",
  }),
});

if (!res.ok) {
  throw new Error(\`Bot API error: \${res.status}\`);
}

const data = await res.json();
console.log(data.botName, "→", data.output);`;
  }, [docLang, endpointUrl, editCommands]);

  if (!currentUser && tab !== 'docs') {
    return (
      <div className="flex h-full min-h-[420px] w-full flex-col items-center justify-center bg-[var(--hp-bg-deep)] px-6 text-center text-[var(--hp-text)]">
        <div className="max-w-md space-y-4">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[#1677FF]/20 text-[#00CFFF]">
            <Bot className="h-7 w-7" />
          </div>
          <h1 className="text-2xl font-black tracking-tight">Bot Developer Portal</h1>
          <p className="text-sm text-[var(--hp-muted)]">
            Build, test, and document Discord-style bots for your HopPic servers using our REST API and slash command triggers.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-2">
            <button
              type="button"
              onClick={onRequireAuth}
              className="min-h-[44px] rounded-xl bg-[#1677FF] px-6 text-sm font-bold text-white hover:brightness-110"
            >
              Sign In to Build Bots
            </button>
            <button
              type="button"
              onClick={() => setTab('docs')}
              className="min-h-[44px] rounded-xl border border-white/15 px-5 text-sm font-semibold text-[#C8EBFF] hover:bg-white/5"
            >
              Browse Docs
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-full w-full flex-col overflow-hidden bg-[var(--hp-bg-deep)] text-[var(--hp-text)] lg:flex-row">
      {/* Left Navigation Rail */}
      <aside className="flex w-full shrink-0 flex-col border-b border-[var(--hp-border)] bg-[#071324] p-4 lg:w-64 lg:border-r lg:border-b-0">
        <div className="flex items-center justify-between gap-2 pb-3 lg:pb-4">
          <div className="flex min-w-0 items-center gap-2.5">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#1677FF] to-[#00CFFF] text-[#040a14]">
              <Code2 className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <div className="truncate text-sm font-black tracking-tight text-white">
                Bot Dev Portal
              </div>
              <div className="truncate text-[11px] text-[var(--hp-muted)]">Server Bots &amp; API Docs</div>
            </div>
          </div>
          {onBackToSettings && (
            <button
              type="button"
              onClick={onBackToSettings}
              aria-label="Back to Settings"
              className="rounded-lg border border-white/10 p-1.5 text-[var(--hp-muted)] hover:text-white lg:hidden"
            >
              <ArrowLeft className="h-4 w-4" />
            </button>
          )}
        </div>

        <nav className="flex gap-1 overflow-x-auto no-scrollbar lg:flex-col lg:overflow-visible">
          {(
            [
              { id: 'apps' as PortalTab, label: 'Applications', icon: Bot },
              { id: 'commands' as PortalTab, label: 'Commands', icon: Zap },
              { id: 'runner' as PortalTab, label: 'API Tester', icon: Play },
              { id: 'oauth' as PortalTab, label: 'Endpoint URL', icon: KeyRound },
              { id: 'docs' as PortalTab, label: 'Documentation', icon: BookOpen },
            ]
          ).map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`inline-flex shrink-0 items-center gap-2.5 rounded-xl px-3 py-2.5 text-xs font-semibold transition ${
                  active
                    ? 'bg-[#1677FF] text-white'
                    : 'text-[#C8EBFF]/80 hover:bg-white/[0.05] hover:text-white'
                }`}
              >
                <Icon className="h-4 w-4" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="mt-auto hidden space-y-2 border-t border-[var(--hp-border)] pt-4 lg:block">
          <div className="flex items-center justify-between text-[11px] text-[var(--hp-muted)]">
            <span>Managed Servers</span>
            <span className="font-mono-nums font-bold text-white">{servers.length}</span>
          </div>
          <div className="flex items-center justify-between text-[11px] text-[var(--hp-muted)]">
            <span>Active Bots</span>
            <span className="font-mono-nums font-bold text-white">{totalBots}</span>
          </div>
          <div className="flex items-center justify-between text-[11px] text-[var(--hp-muted)]">
            <span>Total Runs</span>
            <span className="font-mono-nums font-bold text-[#00CFFF]">{totalInvocations}</span>
          </div>
          {onBackToSettings && (
            <button
              type="button"
              onClick={onBackToSettings}
              className="mt-2 flex h-9 w-full items-center justify-center gap-1.5 rounded-lg border border-white/10 text-xs font-semibold text-[#C8EBFF] hover:bg-white/5"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Back to Settings</span>
            </button>
          )}
        </div>
      </aside>

      {/* Main Content */}
      <div className="min-h-0 min-w-0 flex-1 overflow-y-auto p-4 sm:p-6 lg:p-8">
        <div className="w-full space-y-5">
          {/* Header */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--hp-border)] pb-4">
            <div className="min-w-0">
              <h1 className="text-xl font-black tracking-tight text-white sm:text-2xl">
                {tab === 'apps' && 'Bot Applications'}
                {tab === 'commands' && 'Command Builder'}
                {tab === 'runner' && 'Live Bot API Tester'}
                {tab === 'oauth' && 'Integration Endpoint URL'}
                {tab === 'docs' && 'Bot Developer Documentation'}
              </h1>
              <p className="mt-0.5 text-xs text-[var(--hp-muted)]">
                Build and integrate bots for HopPic community servers. Separate from internal platform tools.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {currentUser ? (
                <button
                  type="button"
                  onClick={() => void loadOverview()}
                  className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-white/15 bg-[var(--hp-surface)] px-3 text-xs font-semibold text-[#C8EBFF] hover:text-white"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
                  <span>Refresh</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={onRequireAuth}
                  className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-[#1677FF] px-4 text-xs font-bold text-white hover:brightness-110"
                >
                  <span>Sign In</span>
                </button>
              )}
              {activeServer && tab !== 'docs' && (
                <button
                  type="button"
                  onClick={() => setCreateOpen(true)}
                  className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-[#1677FF] px-4 text-xs font-bold text-white hover:brightness-110"
                >
                  <Plus className="h-4 w-4" />
                  <span>New Bot</span>
                </button>
              )}
            </div>
          </div>

          {toast && (
            <div className="rounded-xl border border-emerald-400/35 bg-emerald-500/15 px-4 py-2.5 text-xs font-semibold text-emerald-100">
              {toast}
            </div>
          )}
          {error && (
            <div className="rounded-xl border border-rose-400/35 bg-rose-500/15 px-4 py-2.5 text-xs text-rose-100">
              {error}
            </div>
          )}

          {/* One-time revealed token banner immediately after creating a bot */}
          {freshTokenBanner && (
            <div className="rounded-2xl border border-amber-400/45 bg-amber-500/10 p-4 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-amber-200">
                  Save your new token for "{freshTokenBanner.botName}" — it is only shown once!
                </span>
                <button
                  type="button"
                  onClick={() => setFreshTokenBanner(null)}
                  className="text-[11px] font-semibold text-amber-300 hover:underline"
                >
                  Dismiss
                </button>
              </div>
              <div className="flex items-center gap-2 rounded-xl bg-[var(--hp-bg-deep)] px-3 py-2">
                <code className="min-w-0 flex-1 break-all font-mono text-xs text-emerald-300">
                  {freshTokenBanner.token}
                </code>
                <button
                  type="button"
                  onClick={() => void copyText('fresh_token', freshTokenBanner.token)}
                  className="inline-flex h-8 shrink-0 items-center gap-1 rounded-lg bg-[#1677FF] px-3 text-xs font-bold text-white"
                >
                  {copiedKey === 'fresh_token' ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                  <span>Copy</span>
                </button>
              </div>
            </div>
          )}

          {/* === FULL BOT DEVELOPER DOCUMENTATION TAB === */}
          {tab === 'docs' ? (
            <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
              {/* Docs Navigation Sidebar */}
              <div className="space-y-3 xl:col-span-3">
                <div className="relative">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--hp-muted)]" />
                  <input
                    type="search"
                    value={docSearch}
                    onChange={(e) => setDocSearch(e.target.value)}
                    placeholder="Search docs..."
                    aria-label="Search bot documentation"
                    className="h-9 w-full rounded-xl border border-white/10 bg-[var(--hp-surface)] pl-9 pr-3 text-xs text-white placeholder:text-[var(--hp-muted)]/70 focus:border-[#00CFFF] focus:outline-none"
                  />
                </div>
                <div className="flex gap-1 overflow-x-auto no-scrollbar xl:flex-col xl:overflow-visible">
                  {filteredDocSections.map((sec) => (
                    <button
                      key={sec.id}
                      type="button"
                      onClick={() => setDocSection(sec.id)}
                      className={`shrink-0 rounded-lg px-3 py-2 text-left text-xs font-semibold transition ${
                        docSection === sec.id
                          ? 'bg-[#1677FF]/25 text-[#00CFFF] border border-[#00CFFF]/40'
                          : 'border border-transparent text-[#C8EBFF]/80 hover:bg-white/[0.05] hover:text-white'
                      }`}
                    >
                      {sec.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Docs Article Body */}
              <article className="space-y-5 rounded-2xl border border-white/[0.08] bg-[var(--hp-surface)]/90 p-5 sm:p-6 xl:col-span-9">
                {docSection === 'quickstart' && (
                  <div className="space-y-4">
                    <div>
                      <h2 className="text-lg font-black text-white">Quickstart Guide</h2>
                      <p className="mt-1 text-xs leading-relaxed text-[#C8EBFF]/85">
                        Create a custom bot for any HopPic server where you hold <strong>Owner</strong> or <strong>Admin</strong> permissions, define trigger commands, and execute them over HTTPS in under two minutes.
                      </p>
                    </div>
                    <ol className="space-y-2.5 text-xs text-[var(--hp-text)] list-decimal list-inside">
                      <li>Open the <strong>Applications</strong> tab and select a server you manage.</li>
                      <li>Click <strong>New Bot</strong>, pick a name/emoji, and copy the one-time <code className="rounded bg-[var(--hp-bg-deep)] px-1.5 py-0.5 text-[#00CFFF]">hpb_</code> token.</li>
                      <li>Configure trigger commands in the <strong>Commands</strong> tab (e.g., <code className="rounded bg-[var(--hp-bg-deep)] px-1.5 py-0.5 text-emerald-300">ping</code>, <code className="rounded bg-[var(--hp-bg-deep)] px-1.5 py-0.5 text-emerald-300">rules</code>, <code className="rounded bg-[var(--hp-bg-deep)] px-1.5 py-0.5 text-emerald-300">welcome</code>).</li>
                      <li>Send a <code className="rounded bg-[var(--hp-bg-deep)] px-1.5 py-0.5 text-[#00CFFF]">POST</code> request to your bot execution endpoint with JSON <code className="rounded bg-[var(--hp-bg-deep)] px-1.5 py-0.5 text-emerald-300">{`{ "input": "!ping" }`}</code>.</li>
                    </ol>
                    <div className="space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-xs font-bold text-[#C8EBFF]">Executable Request Example</span>
                        <div className="flex gap-1 rounded-lg bg-[var(--hp-bg-deep)] p-1">
                          {(['js', 'curl', 'python', 'go'] as DocLang[]).map((lang) => (
                            <button
                              key={lang}
                              type="button"
                              onClick={() => setDocLang(lang)}
                              className={`rounded-md px-2.5 py-1 text-[10px] font-bold uppercase ${
                                docLang === lang ? 'bg-[#1677FF] text-white' : 'text-[var(--hp-muted)] hover:text-white'
                              }`}
                            >
                              {lang}
                            </button>
                          ))}
                        </div>
                      </div>
                      <div className="relative">
                        <pre className="overflow-x-auto rounded-xl border border-white/10 bg-[var(--hp-bg-deep)] p-4 font-mono text-[11px] leading-relaxed text-[var(--hp-text)]">
                          {codeExample}
                        </pre>
                        <button
                          type="button"
                          onClick={() => void copyText('docs_quickstart', codeExample)}
                          className="absolute right-3 top-3 inline-flex items-center gap-1 rounded-lg bg-white/10 px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-white/20"
                        >
                          {copiedKey === 'docs_quickstart' ? <Check className="h-3.5 w-3.5 text-emerald-300" /> : <Copy className="h-3.5 w-3.5" />}
                          <span>Copy</span>
                        </button>
                      </div>
                    </div>
                  </div>
                )}

                {docSection === 'auth' && (
                  <div className="space-y-4">
                    <h2 className="text-lg font-black text-white">Authentication &amp; Tokens</h2>
                    <p className="text-xs leading-relaxed text-[#C8EBFF]/85">
                      Every mutating bot request requires a valid signed-in HopPic session token passed either via session cookie or an <code className="rounded bg-[var(--hp-bg-deep)] px-1.5 py-0.5 text-[#00CFFF]">Authorization: Bearer &lt;token&gt;</code> header.
                    </p>
                    <div className="space-y-2.5">
                      <div className="rounded-xl border border-white/10 bg-[var(--hp-bg-deep)] p-4 space-y-1.5">
                        <div className="flex items-center gap-2 text-xs font-bold text-white">
                          <KeyRound className="h-4 w-4 text-[#00CFFF]" />
                          <span>Bot Identifier Tokens (<code className="text-emerald-300">hpb_*</code>)</span>
                        </div>
                        <p className="text-xs text-[var(--hp-muted)]">
                          When creating a bot via <code className="text-white">POST /api/groups/:id/bots</code>, the API returns a unique 24-hex token prefixed with <code className="text-emerald-300">hpb_</code> inside <code className="text-white">revealedToken</code>. Subsequent <code className="text-white">GET</code> responses mask it as <code className="text-white">hpb_xxxxxx••••••yyyy</code>.
                        </p>
                      </div>
                      <div className="rounded-xl border border-white/10 bg-[var(--hp-bg-deep)] p-4 space-y-1.5">
                        <div className="flex items-center gap-2 text-xs font-bold text-white">
                          <Lock className="h-4 w-4 text-amber-300" />
                          <span>Role Requirements</span>
                        </div>
                        <p className="text-xs text-[var(--hp-muted)]">
                          Listing bots is available to all server viewers (with tokens hidden for non-admins). Creating, editing, deleting, or viewing masked bot tokens strictly requires the <strong>Owner</strong> or <strong>Admin</strong> role in that community server.
                        </p>
                      </div>
                    </div>
                  </div>
                )}

                {docSection === 'endpoints' && (
                  <div className="space-y-4">
                    <h2 className="text-lg font-black text-white">REST API Reference</h2>
                    <p className="text-xs text-[var(--hp-muted)]">
                      Base URL: <code className="rounded bg-[var(--hp-bg-deep)] px-2 py-0.5 text-[#00CFFF]">{origin}</code>
                    </p>
                    <div className="space-y-3">
                      {[
                        {
                          method: 'GET',
                          path: '/api/dev/overview',
                          auth: 'Session required',
                          desc: 'Returns all community servers where you are Owner or Admin, along with registered bots and invocation totals.',
                          res: '{ "servers": [...], "totalBots": 2, "totalInvocations": 41 }',
                        },
                        {
                          method: 'GET',
                          path: '/api/groups/:id/bots',
                          auth: 'Public (tokens masked unless Owner/Admin)',
                          desc: 'Lists all bots installed in a server. Non-admin callers receive redacted token previews.',
                          res: '{ "bots": [{ "id": "bot_a1b2c", "name": "HopMod", "commands": [...] }] }',
                        },
                        {
                          method: 'POST',
                          path: '/api/groups/:id/bots',
                          auth: 'Owner or Admin',
                          desc: 'Registers a new bot application. Body accepts name (req), avatarEmoji, description, commands[], and codeSnippet.',
                          res: '201 { "ok": true, "bot": {...}, "revealedToken": "hpb_..." }',
                        },
                        {
                          method: 'PATCH',
                          path: '/api/groups/:id/bots/:botId',
                          auth: 'Owner or Admin',
                          desc: 'Updates bot name, avatarEmoji, description, enabled boolean, commands[], or codeSnippet.',
                          res: '{ "ok": true, "bot": {...} }',
                        },
                        {
                          method: 'DELETE',
                          path: '/api/groups/:id/bots/:botId',
                          auth: 'Owner or Admin',
                          desc: 'Permanently removes a bot application from the server.',
                          res: '{ "ok": true }',
                        },
                        {
                          method: 'POST',
                          path: '/api/groups/:id/bots/:botId/run',
                          auth: 'Session required',
                          desc: 'Executes a command string against an enabled bot. Body: { "input": "!ping hello world" }. Leading ! or / is automatically stripped.',
                          res: '{ "ok": true, "botName": "HopMod", "command": "ping", "output": "...", "invocationsCount": 12 }',
                        },
                      ].map((ep) => (
                        <div key={`${ep.method}_${ep.path}`} className="rounded-xl border border-white/10 bg-[var(--hp-bg-deep)] p-4 space-y-2">
                          <div className="flex flex-wrap items-center gap-2">
                            <span
                              className={`rounded px-2 py-0.5 font-mono text-[10px] font-black ${
                                ep.method === 'GET'
                                  ? 'bg-emerald-500/20 text-emerald-300'
                                  : ep.method === 'POST'
                                  ? 'bg-[#1677FF]/30 text-[#00CFFF]'
                                  : ep.method === 'PATCH'
                                  ? 'bg-amber-500/20 text-amber-300'
                                  : 'bg-rose-500/20 text-rose-300'
                              }`}
                            >
                              {ep.method}
                            </span>
                            <code className="break-all font-mono text-xs text-white">{ep.path}</code>
                            <span className="ml-auto text-[10px] text-[var(--hp-muted)]">{ep.auth}</span>
                          </div>
                          <p className="text-xs text-[#C8EBFF]/85">{ep.desc}</p>
                          <pre className="overflow-x-auto rounded-lg bg-white/[0.03] px-3 py-2 font-mono text-[11px] text-emerald-300">
                            {ep.res}
                          </pre>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {docSection === 'commands' && (
                  <div className="space-y-4">
                    <h2 className="text-lg font-black text-white">Commands &amp; Triggers</h2>
                    <p className="text-xs leading-relaxed text-[#C8EBFF]/85">
                      Each bot supports up to <strong>12 custom commands</strong>. When stored on the server, triggers are normalized to lowercase alphanumeric characters, underscores, or hyphens (<code className="text-[#00CFFF]">[a-z0-9_-]</code>).
                    </p>
                    <pre className="overflow-x-auto rounded-xl border border-white/10 bg-[var(--hp-bg-deep)] p-4 font-mono text-[11px] text-[var(--hp-text)]">{`{
  "commands": [
    {
      "trigger": "welcome",
      "description": "Greet a new member",
      "responseTemplate": "Welcome to {server}, {user}! {args}"
    },
    {
      "trigger": "rules",
      "description": "Share channel guidelines",
      "responseTemplate": "Be respectful, stay on topic, and enjoy {server}!"
    }
  ]
}`}</pre>
                    <div className="text-xs text-[var(--hp-muted)]">
                      At runtime, users can invoke commands with <code className="text-white">!welcome</code>, <code className="text-white">/welcome</code>, or plain <code className="text-white">welcome</code>. Text after the command name is passed into <code className="text-emerald-300">{`{args}`}</code>.
                    </div>
                  </div>
                )}

                {docSection === 'variables' && (
                  <div className="space-y-4">
                    <h2 className="text-lg font-black text-white">Template Variables</h2>
                    <p className="text-xs text-[var(--hp-muted)]">
                      Response templates support single-brace placeholders that are interpolated automatically on the server before returning <code className="text-white">output</code>.
                    </p>
                    <div className="overflow-x-auto rounded-xl border border-white/10">
                      <table className="w-full text-left text-xs">
                        <thead className="bg-[var(--hp-bg-deep)] text-[11px] uppercase tracking-wider text-[var(--hp-muted)]">
                          <tr>
                            <th className="px-4 py-2.5">Variable</th>
                            <th className="px-4 py-2.5">Value</th>
                            <th className="px-4 py-2.5">Example Output</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[var(--hp-border)] bg-[var(--hp-bg-deep)]">
                          <tr>
                            <td className="px-4 py-2.5 font-mono text-[#00CFFF]">{'{user}'}</td>
                            <td className="px-4 py-2.5 text-[var(--hp-text)]">Authenticated caller handle</td>
                            <td className="px-4 py-2.5 font-mono text-emerald-300">@alex_creates</td>
                          </tr>
                          <tr>
                            <td className="px-4 py-2.5 font-mono text-[#00CFFF]">{'{server}'}</td>
                            <td className="px-4 py-2.5 text-[var(--hp-text)]">Community server display name</td>
                            <td className="px-4 py-2.5 font-mono text-emerald-300">HopPic Official</td>
                          </tr>
                          <tr>
                            <td className="px-4 py-2.5 font-mono text-[#00CFFF]">{'{args}'}</td>
                            <td className="px-4 py-2.5 text-[var(--hp-text)]">Trailing text after trigger</td>
                            <td className="px-4 py-2.5 font-mono text-emerald-300">Check out the new edit</td>
                          </tr>
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}

                {docSection === 'errors' && (
                  <div className="space-y-4">
                    <h2 className="text-lg font-black text-white">HTTP Status &amp; Error Codes</h2>
                    <div className="overflow-x-auto rounded-xl border border-white/10">
                      <table className="w-full text-left text-xs">
                        <thead className="bg-[var(--hp-bg-deep)] text-[11px] uppercase tracking-wider text-[var(--hp-muted)]">
                          <tr>
                            <th className="px-4 py-2.5">Code</th>
                            <th className="px-4 py-2.5">Meaning</th>
                            <th className="px-4 py-2.5">Common Cause</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[var(--hp-border)] bg-[var(--hp-bg-deep)]">
                          <tr><td className="px-4 py-2 font-mono text-emerald-300">200 / 201</td><td className="px-4 py-2">Success</td><td className="px-4 py-2 text-[var(--hp-muted)]">Bot created, updated, listed, or command executed</td></tr>
                          <tr><td className="px-4 py-2 font-mono text-amber-300">400</td><td className="px-4 py-2">Bad Request</td><td className="px-4 py-2 text-[var(--hp-muted)]">Missing required bot <code className="text-white">name</code> or invalid JSON</td></tr>
                          <tr><td className="px-4 py-2 font-mono text-rose-300">401</td><td className="px-4 py-2">Unauthorized</td><td className="px-4 py-2 text-[var(--hp-muted)]">Missing or expired session token</td></tr>
                          <tr><td className="px-4 py-2 font-mono text-rose-300">403</td><td className="px-4 py-2">Forbidden</td><td className="px-4 py-2 text-[var(--hp-muted)]">Caller is not an Owner or Admin of the target server</td></tr>
                          <tr><td className="px-4 py-2 font-mono text-rose-300">404</td><td className="px-4 py-2">Not Found</td><td className="px-4 py-2 text-[var(--hp-muted)]">Unknown server ID, bot ID, or bot is currently disabled</td></tr>
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}

                {docSection === 'limits' && (
                  <div className="space-y-4">
                    <h2 className="text-lg font-black text-white">Quotas &amp; Payload Limits</h2>
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      {[
                        { label: 'Max Bot Name', val: '40 characters' },
                        { label: 'Max Description', val: '160 characters' },
                        { label: 'Max Commands / Bot', val: '12 triggers' },
                        { label: 'Trigger Length', val: '20 chars ([a-z0-9_-])' },
                        { label: 'Response Template', val: '280 characters' },
                        { label: 'Code Snippet Storage', val: '2,000 characters' },
                      ].map((row) => (
                        <div key={row.label} className="rounded-xl border border-white/10 bg-[var(--hp-bg-deep)] px-4 py-3 flex items-center justify-between gap-2">
                          <span className="text-xs text-[var(--hp-muted)]">{row.label}</span>
                          <span className="font-mono-nums text-xs font-bold text-white">{row.val}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {docSection === 'security' && (
                  <div className="space-y-3">
                    <h2 className="text-lg font-black text-white">Security Best Practices</h2>
                    <div className="space-y-2 text-xs leading-relaxed text-[#C8EBFF]/85">
                      <p className="flex items-start gap-2 rounded-xl border border-white/10 bg-[var(--hp-bg-deep)] p-3.5">
                        <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
                        <span>Never commit <code className="text-emerald-300">hpb_</code> bot tokens or user session tokens into public Git repositories, screenshots, or browser source code.</span>
                      </p>
                      <p className="flex items-start gap-2 rounded-xl border border-white/10 bg-[var(--hp-bg-deep)] p-3.5">
                        <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
                        <span>Always pause or delete bots you no longer maintain so stale triggers cannot respond inside active channels.</span>
                      </p>
                      <p className="flex items-start gap-2 rounded-xl border border-white/10 bg-[var(--hp-bg-deep)] p-3.5">
                        <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
                        <span>Limit the <strong>Admin</strong> server role to trusted moderators since Admins can view, edit, and delete server bot integrations.</span>
                      </p>
                    </div>
                  </div>
                )}
              </article>
            </div>
          ) : servers.length === 0 && !loading ? (
            <div className="rounded-2xl border border-white/10 bg-[var(--hp-surface)] p-8 text-center">
              <Server className="mx-auto h-10 w-10 text-[var(--hp-muted)]" />
              <h2 className="mt-3 text-base font-bold text-white">No Managed Servers Yet</h2>
              <p className="mx-auto mt-1 max-w-md text-xs text-[#C8EBFF]/80">
                Create a community server (or become an Admin of one) to register custom bots and tokens here. You can still explore the full <strong>Documentation</strong> tab anytime.
              </p>
              <div className="mt-4 flex flex-wrap justify-center gap-2">
                {onOpenCommunities && (
                  <button
                    type="button"
                    onClick={onOpenCommunities}
                    className="inline-flex h-10 items-center gap-2 rounded-xl bg-[#1677FF] px-5 text-xs font-bold text-white"
                  >
                    <Plus className="h-4 w-4" />
                    <span>Go to Servers</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setTab('docs')}
                  className="inline-flex h-10 items-center gap-2 rounded-xl border border-white/15 px-5 text-xs font-semibold text-[#C8EBFF]"
                >
                  <BookOpen className="h-4 w-4" />
                  <span>Read Docs</span>
                </button>
              </div>
            </div>
          ) : (
            <>
              {/* Server Picker */}
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--hp-muted)]">
                  Server:
                </span>
                {servers.map((srv) => (
                  <button
                    key={srv.id}
                    type="button"
                    onClick={() => {
                      setSelectedServerId(srv.id);
                      setSelectedBotId(srv.bots[0]?.id || '');
                    }}
                    className={`rounded-xl border px-3 py-1.5 text-xs font-semibold transition ${
                      activeServer?.id === srv.id
                        ? 'border-[#00CFFF] bg-[#1677FF]/25 text-white'
                        : 'border-white/10 bg-[var(--hp-surface)] text-[#C8EBFF] hover:border-white/25'
                    }`}
                  >
                    {srv.name} ({srv.bots.length})
                  </button>
                ))}
              </div>

              {tab === 'apps' && activeServer && (
                <div className="space-y-4">
                  <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
                    {activeServer.bots.map((bot) => {
                      const selected = activeBot?.id === bot.id;
                      return (
                        <div
                          key={bot.id}
                          onClick={() => setSelectedBotId(bot.id)}
                          className={`cursor-pointer rounded-2xl border p-5 transition ${
                            selected
                              ? 'border-[#00CFFF] bg-[#102544]'
                              : 'border-white/10 bg-[var(--hp-surface)] hover:border-white/25'
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="flex min-w-0 items-center gap-3">
                              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[var(--hp-bg-deep)] text-2xl">
                                {bot.avatarEmoji || '🤖'}
                              </div>
                              <div className="min-w-0">
                                <div className="truncate text-sm font-bold text-white">{bot.name}</div>
                                <div className="text-[11px] text-[var(--hp-muted)]">
                                  {bot.commands.length} cmds · {bot.invocationsCount || 0} runs
                                </div>
                              </div>
                            </div>
                            <span className={`text-[10px] font-bold uppercase ${bot.enabled ? 'text-emerald-400' : 'text-amber-300'}`}>
                              {bot.enabled ? 'Online' : 'Paused'}
                            </span>
                          </div>
                          <p className="mt-3 line-clamp-2 text-xs text-[#C8EBFF]/80">{bot.description}</p>
                          <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-white/10 pt-3">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setSelectedBotId(bot.id);
                                setTab('commands');
                              }}
                              className="rounded-lg bg-white/10 px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-white/15"
                            >
                              Commands
                            </button>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setSelectedBotId(bot.id);
                                setTab('runner');
                              }}
                              className="rounded-lg bg-[#1677FF]/25 px-2.5 py-1.5 text-[11px] font-semibold text-[#C8EBFF] hover:bg-[#1677FF]/40"
                            >
                              Test Run
                            </button>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                void handleDeleteBot(bot);
                              }}
                              aria-label={`Delete ${bot.name}`}
                              className="ml-auto rounded-lg p-1.5 text-rose-300 hover:bg-rose-500/20"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                    <button
                      type="button"
                      onClick={() => setCreateOpen(true)}
                      className="flex min-h-[164px] flex-col items-center justify-center gap-2 rounded-2xl border border-dashed border-white/20 bg-[var(--hp-surface)]/60 p-5 text-xs font-semibold text-[var(--hp-muted)] hover:border-[#00CFFF] hover:text-white"
                    >
                      <Plus className="h-6 w-6" />
                      <span>Create Bot for {activeServer.name}</span>
                    </button>
                  </div>

                  {activeBot && (
                    <div className="space-y-4 rounded-2xl border border-white/10 bg-[var(--hp-surface)] p-5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2 text-sm font-bold text-white">
                          <KeyRound className="h-4 w-4 text-[#00CFFF]" />
                          <span>Credentials — {activeBot.name}</span>
                        </div>
                        <span className="font-mono-nums text-[11px] text-[var(--hp-muted)]">ID: {activeBot.id}</span>
                      </div>
                      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                        <div className="rounded-xl border border-white/10 bg-[var(--hp-bg-deep)] p-3">
                          <div className="text-[10px] font-bold uppercase tracking-wider text-[var(--hp-muted)]">Masked Bot Token</div>
                          <div className="mt-1.5 flex items-center justify-between gap-2">
                            <code className="truncate text-xs text-white">
                              {showToken ? activeBot.apiTokenMasked : 'hpb_••••••••••••••••••••'}
                            </code>
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => setShowToken((v) => !v)}
                                className="rounded-lg p-1.5 text-[var(--hp-muted)] hover:bg-white/10 hover:text-white"
                                aria-label={showToken ? 'Hide token' : 'Reveal token'}
                              >
                                {showToken ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                              </button>
                              <button
                                type="button"
                                onClick={() => void copyText('token', activeBot.apiTokenMasked)}
                                className="rounded-lg p-1.5 text-[var(--hp-muted)] hover:bg-white/10 hover:text-white"
                                aria-label="Copy masked token"
                              >
                                {copiedKey === 'token' ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
                              </button>
                            </div>
                          </div>
                        </div>
                        <div className="rounded-xl border border-white/10 bg-[var(--hp-bg-deep)] p-3">
                          <div className="text-[10px] font-bold uppercase tracking-wider text-[var(--hp-muted)]">Execution Endpoint</div>
                          <div className="mt-1.5 flex items-center justify-between gap-2">
                            <code className="truncate text-xs text-[#00CFFF]">{endpointUrl}</code>
                            <button
                              type="button"
                              onClick={() => void copyText('endpoint', endpointUrl)}
                              className="rounded-lg p-1.5 text-[var(--hp-muted)] hover:bg-white/10 hover:text-white"
                              aria-label="Copy endpoint"
                            >
                              {copiedKey === 'endpoint' ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
                            </button>
                          </div>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {tab === 'commands' && (
                <div className="space-y-4 rounded-2xl border border-white/10 bg-[var(--hp-surface)] p-5">
                  {!activeBot ? (
                    <p className="text-xs text-[#C8EBFF]">Create or select a bot first to configure commands.</p>
                  ) : (
                    <>
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div className="flex items-center gap-2">
                          <span className="text-xl">{activeBot.avatarEmoji || '🤖'}</span>
                          <div>
                            <div className="text-sm font-bold text-white">{activeBot.name}</div>
                            <div className="text-[11px] text-[var(--hp-muted)]">
                              Use placeholders <code className="text-[#00CFFF]">{'{user}'}</code>, <code className="text-[#00CFFF]">{'{server}'}</code>, <code className="text-[#00CFFF]">{'{args}'}</code>
                            </div>
                          </div>
                        </div>
                        <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-semibold text-[#C8EBFF]">
                          <input
                            type="checkbox"
                            checked={editEnabled}
                            onChange={(e) => setEditEnabled(e.target.checked)}
                            className="h-4 w-4 accent-[#1677FF]"
                          />
                          <span>Bot Enabled</span>
                        </label>
                      </div>
                      <div className="space-y-3">
                        {editCommands.map((cmd, idx) => (
                          <div key={idx} className="grid grid-cols-1 gap-2 rounded-xl border border-white/10 bg-[var(--hp-bg-deep)] p-3 md:grid-cols-12">
                            <input
                              value={cmd.trigger}
                              onChange={(e) => {
                                const next = [...editCommands];
                                next[idx] = { ...next[idx], trigger: e.target.value };
                                setEditCommands(next);
                              }}
                              placeholder="ping"
                              className="h-9 rounded-lg border border-white/10 bg-[var(--hp-surface)] px-3 font-mono text-xs text-white md:col-span-3"
                            />
                            <input
                              value={cmd.description}
                              onChange={(e) => {
                                const next = [...editCommands];
                                next[idx] = { ...next[idx], description: e.target.value };
                                setEditCommands(next);
                              }}
                              placeholder="Description"
                              className="h-9 rounded-lg border border-white/10 bg-[var(--hp-surface)] px-3 text-xs text-white md:col-span-3"
                            />
                            <input
                              value={cmd.responseTemplate}
                              onChange={(e) => {
                                const next = [...editCommands];
                                next[idx] = { ...next[idx], responseTemplate: e.target.value };
                                setEditCommands(next);
                              }}
                              placeholder="Pong! Hey {user} in {server}."
                              className="h-9 rounded-lg border border-white/10 bg-[var(--hp-surface)] px-3 text-xs text-white md:col-span-5"
                            />
                            <button
                              type="button"
                              onClick={() => setEditCommands(editCommands.filter((_, i) => i !== idx))}
                              className="flex h-9 items-center justify-center rounded-lg border border-white/10 text-rose-300 hover:bg-rose-500/20 md:col-span-1"
                              aria-label="Remove command"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        ))}
                      </div>
                      <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
                        <button
                          type="button"
                          disabled={editCommands.length >= 12}
                          onClick={() =>
                            setEditCommands([
                              ...editCommands,
                              { trigger: 'hello', description: 'Greet user', responseTemplate: 'Hey {user}!' },
                            ])
                          }
                          className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-white/10 px-4 text-xs font-semibold text-white hover:bg-white/15 disabled:opacity-40"
                        >
                          <Plus className="h-3.5 w-3.5" />
                          <span>Add Command ({editCommands.length}/12)</span>
                        </button>
                        <button
                          type="button"
                          disabled={savingBot}
                          onClick={() => void handleSaveBot()}
                          className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-[#1677FF] px-5 text-xs font-bold text-white hover:brightness-110 disabled:opacity-50"
                        >
                          <Save className="h-3.5 w-3.5" />
                          <span>{savingBot ? 'Saving...' : 'Save Commands'}</span>
                        </button>
                      </div>
                    </>
                  )}
                </div>
              )}

              {tab === 'runner' && (
                <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                  <form
                    onSubmit={(e) => void handleRunBot(e)}
                    className="space-y-4 rounded-2xl border border-white/10 bg-[var(--hp-surface)] p-5"
                  >
                    <div className="flex items-center gap-2 text-sm font-bold text-white">
                      <Activity className="h-4 w-4 text-[#00CFFF]" />
                      <span>Execute Live Bot Command</span>
                    </div>
                    {!activeBot ? (
                      <p className="text-xs text-[#C8EBFF]">Create a bot in this server to run live tests.</p>
                    ) : (
                      <>
                        <div className="space-y-1.5">
                          <label htmlFor="bot-run-input" className="text-[11px] font-semibold text-[var(--hp-muted)]">
                            Command Input (<code className="text-[#00CFFF]">body.input</code>)
                          </label>
                          <input
                            id="bot-run-input"
                            value={runInput}
                            onChange={(e) => setRunInput(e.target.value)}
                            placeholder="!ping hello"
                            className="h-10 w-full rounded-xl border border-white/10 bg-[var(--hp-bg-deep)] px-3 font-mono text-xs text-white"
                          />
                        </div>
                        <button
                          type="submit"
                          disabled={running || !runInput.trim()}
                          className="inline-flex h-10 items-center gap-2 rounded-xl bg-[#1677FF] px-5 text-xs font-bold text-white disabled:opacity-50"
                        >
                          <Play className="h-3.5 w-3.5" />
                          <span>{running ? 'Running...' : 'Send POST Request'}</span>
                        </button>
                      </>
                    )}
                  </form>
                  <div className="space-y-2 rounded-2xl border border-white/10 bg-[var(--hp-bg-deep)] p-5">
                    <div className="text-xs font-bold text-[var(--hp-muted)]">Live JSON Response</div>
                    <pre className="min-h-[160px] overflow-x-auto whitespace-pre-wrap break-words rounded-xl bg-black/40 p-3 font-mono text-[11px] text-emerald-300">
                      {runOutput || '// Click "Send POST Request" to invoke your bot.'}
                    </pre>
                  </div>
                </div>
              )}

              {tab === 'oauth' && (
                <div className="space-y-4 rounded-2xl border border-white/10 bg-[var(--hp-surface)] p-5">
                  <div className="flex items-center gap-2 text-sm font-bold text-white">
                    <Terminal className="h-4 w-4 text-[#00CFFF]" />
                    <span>Bot Execution Endpoint URL</span>
                  </div>
                  <p className="text-xs text-[#C8EBFF]/80">
                    Use this HTTPS endpoint in your external scripts, workers, or bots connected to <strong>{activeServer?.name || 'your server'}</strong>.
                  </p>
                  <div className="flex flex-wrap items-center gap-2 rounded-xl border border-white/10 bg-[var(--hp-bg-deep)] p-3">
                    <code className="min-w-0 flex-1 break-all text-xs text-[#00CFFF]">{endpointUrl}</code>
                    <button
                      type="button"
                      onClick={() => void copyText('oauth_url', endpointUrl)}
                      className="inline-flex h-8 shrink-0 items-center gap-1 rounded-lg bg-[#1677FF] px-3 text-xs font-bold text-white"
                    >
                      {copiedKey === 'oauth_url' ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                      <span>{copiedKey === 'oauth_url' ? 'Copied' : 'Copy URL'}</span>
                    </button>
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </div>

      {/* Create Bot Modal */}
      {createOpen && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-[95] flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
          onClick={() => setCreateOpen(false)}
        >
          <form
            onClick={(e) => e.stopPropagation()}
            onSubmit={(e) => void handleCreateBot(e)}
            className="w-full max-w-md space-y-4 rounded-2xl border border-white/15 bg-[var(--hp-bg)] p-6 text-white shadow-2xl"
          >
            <h2 className="text-lg font-black">New Bot Application</h2>
            <div className="space-y-2">
              <label className="text-[11px] font-semibold text-[var(--hp-muted)]">Bot Avatar</label>
              <div className="flex flex-wrap gap-1.5">
                {EMOJI_CHOICES.map((em) => (
                  <button
                    key={em}
                    type="button"
                    onClick={() => setNewBotEmoji(em)}
                    className={`h-9 w-9 rounded-lg text-lg ${
                      newBotEmoji === em ? 'bg-[#1677FF] ring-2 ring-[#00CFFF]' : 'bg-[var(--hp-surface)] hover:bg-white/10'
                    }`}
                  >
                    {em}
                  </button>
                ))}
              </div>
            </div>
            <input
              required
              value={newBotName}
              onChange={(e) => setNewBotName(e.target.value)}
              placeholder="Bot name (e.g. HopMod Assistant)"
              className="h-11 w-full rounded-xl border border-white/10 bg-[var(--hp-bg-deep)] px-3.5 text-sm text-white"
            />
            <textarea
              rows={2}
              value={newBotDesc}
              onChange={(e) => setNewBotDesc(e.target.value)}
              placeholder="What does this bot automate?"
              className="w-full rounded-xl border border-white/10 bg-[var(--hp-bg-deep)] p-3 text-sm text-white"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                className="h-10 rounded-xl px-4 text-xs text-[#C8EBFF]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={creating || !newBotName.trim()}
                className="h-10 rounded-xl bg-[#1677FF] px-5 text-xs font-bold text-white disabled:opacity-50"
              >
                {creating ? 'Creating...' : 'Create Bot'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
