/**
 * @file src/components/DeveloperPortalView.tsx
 * @description Standalone full-screen Discord-style HopPic Developer Portal.
 * Consolidates all bot creation, API tokens, slash command builders, live runner,
 * OAuth/invite generator, webhook tester, and API quickstart docs outside server chats.
 */

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  Bot,
  Check,
  Code2,
  Copy,
  Eye,
  EyeOff,
  Globe2,
  HeartPulse,
  KeyRound,
  Layers,
  Play,
  Plus,
  RefreshCw,
  Save,
  Send,
  Server,
  Sparkles,
  Terminal,
  Trash2,
  Zap,
} from 'lucide-react';
import { apiRequest } from '../lib/api';
import { canTeamManageEngineering } from '../shared/security';
import { formatRoleLabel } from '../lib/themes';
import { StaffSeoStudioCard } from './StaffSeoStudioCard';
import type {
  CommunityBotCommand,
  CommunityBotRecord,
  PlatformConfigState,
  PrivateAccountDetails,
} from '../shared/types';

type DevTab = 'apps' | 'commands' | 'runner' | 'oauth' | 'docs' | 'puter' | 'health' | 'seo';

const PUTER_MODELS = [
  { id: 'gpt-4o-mini', label: 'GPT-4o mini (Fast)' },
  { id: 'gpt-4o', label: 'GPT-4o (Flagship)' },
  { id: 'claude-3-5-sonnet', label: 'Claude 3.5 Sonnet' },
  { id: 'claude-3-7-sonnet', label: 'Claude 3.7 Sonnet' },
  { id: 'deepseek-chat', label: 'DeepSeek Chat' },
  { id: 'gemini-2.0-flash', label: 'Gemini 2.0 Flash' },
  { id: 'meta-llama/Meta-Llama-3.1-70B-Instruct-Turbo', label: 'Llama 3.1 70B' },
];

interface DevSystemHealth {
  status: string;
  runtime: string;
  database: { provider: string; schemaVersion: string };
  objectStorage: { activeProvider: string; maxDirectUploadBytes: number };
  cacheAndBandwidth: { hitRatePct: number; bandwidthServedBytes: number };
  processingQueue: { readyCount: number; pendingCount: number; failedCount: number };
}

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
  onOpenCommunities?: () => void;
}

const DEFAULT_SNIPPET = `// HopPic Bot Quickstart (Node.js / Fetch)
const res = await fetch(ENDPOINT_URL, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({
    command: '!hello',
    channelId: 'general',
  }),
});
const data = await res.json();
console.log(data.output);`;

const EMOJI_CHOICES = ['🤖', '⚡', '🛡️', '🎵', '🔥', '🎮', '📦', '🧠', '🎯', '🚀'];

export const DeveloperPortalView: React.FC<DeveloperPortalViewProps> = ({
  currentUser,
  onRequireAuth,
  onOpenCommunities,
}) => {
  const [devTab, setDevTab] = useState<DevTab>('apps');
  const [servers, setServers] = useState<DevServerSummary[]>([]);
  const [totalBots, setTotalBots] = useState(0);
  const [totalInvocations, setTotalInvocations] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const [selectedServerId, setSelectedServerId] = useState<string>('');
  const [selectedBotId, setSelectedBotId] = useState<string>('');

  // Create bot modal/inline state
  const [createOpen, setCreateOpen] = useState(false);
  const [newBotName, setNewBotName] = useState('');
  const [newBotEmoji, setNewBotEmoji] = useState('🤖');
  const [newBotDesc, setNewBotDesc] = useState('');
  const [creating, setCreating] = useState(false);

  // Command editor state
  const [editCommands, setEditCommands] = useState<CommunityBotCommand[]>([]);
  const [editEnabled, setEditEnabled] = useState(true);
  const [savingBot, setSavingBot] = useState(false);

  // Token reveal state
  const [showToken, setShowToken] = useState(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  // Runner state
  const [runCommand, setRunCommand] = useState('!hello');
  const [runChannel, setRunChannel] = useState('general');
  const [running, setRunning] = useState(false);
  const [runOutput, setRunOutput] = useState<string | null>(null);

  // Docs language selector
  const [docLang, setDocLang] = useState<'curl' | 'js' | 'python'>('js');

  // Dev Station: Puter AI state (server-side token storage, strictly masked on read)
  const hasDevClearance = Boolean(
    currentUser && canTeamManageEngineering(currentUser.role, currentUser.teams),
  );
  const [puterConfigured, setPuterConfigured] = useState(false);
  const [puterTokenMasked, setPuterTokenMasked] = useState('');
  const [puterTokenDraft, setPuterTokenDraft] = useState('');
  const [puterModel, setPuterModel] = useState('gpt-4o-mini');
  const [puterEnabled, setPuterEnabled] = useState(false);
  const [puterUpdatedBy, setPuterUpdatedBy] = useState<string | null>(null);
  const [puterSaving, setPuterSaving] = useState(false);
  const [puterPrompt, setPuterPrompt] = useState('Say hello from HopPic Dev Station in one crisp sentence.');
  const [puterTesting, setPuterTesting] = useState(false);
  const [puterReply, setPuterReply] = useState<string | null>(null);

  // Dev Station: System Health & SEO config state (moved out of Staff Dashboard)
  const [healthData, setHealthData] = useState<DevSystemHealth | null>(null);
  const [healthLoading, setHealthLoading] = useState(false);
  const [seoConfig, setSeoConfig] = useState<PlatformConfigState | null>(null);
  const [seoLoading, setSeoLoading] = useState(false);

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
      notify('Unable to copy automatically.');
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
      setError(err instanceof Error ? err.message : 'Unable to load Developer Portal.');
    } finally {
      setLoading(false);
    }
  }, [currentUser, selectedServerId]);

  useEffect(() => {
    void loadOverview();
  }, [loadOverview]);

  const loadPuterConfig = useCallback(async () => {
    if (!currentUser || !hasDevClearance) return;
    try {
      const res = await apiRequest<{
        configured: boolean;
        tokenMasked: string;
        model: string;
        enabled: boolean;
        updatedBy: string | null;
      }>('/api/dev/puter');
      setPuterConfigured(Boolean(res.configured));
      setPuterTokenMasked(res.tokenMasked || '');
      setPuterModel(res.model || 'gpt-4o-mini');
      setPuterEnabled(Boolean(res.enabled));
      setPuterUpdatedBy(res.updatedBy || null);
    } catch {
      // ignore if user lacks clearance
    }
  }, [currentUser, hasDevClearance]);

  const loadDevHealth = useCallback(async () => {
    if (!currentUser || !hasDevClearance) return;
    setHealthLoading(true);
    try {
      const res = await apiRequest<{ health: DevSystemHealth }>('/api/staff/system-health');
      setHealthData(res.health);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load system health.');
    } finally {
      setHealthLoading(false);
    }
  }, [currentUser, hasDevClearance]);

  const loadSeoConfig = useCallback(async () => {
    if (!currentUser || !hasDevClearance) return;
    setSeoLoading(true);
    try {
      const res = await apiRequest<{ config: PlatformConfigState }>('/api/staff/overview');
      if (res.config) setSeoConfig(res.config);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load SEO configuration.');
    } finally {
      setSeoLoading(false);
    }
  }, [currentUser, hasDevClearance]);

  useEffect(() => {
    if (hasDevClearance) {
      void loadPuterConfig();
    }
  }, [hasDevClearance, loadPuterConfig]);

  useEffect(() => {
    if (devTab === 'health' && hasDevClearance) {
      void loadDevHealth();
    }
    if (devTab === 'seo' && hasDevClearance && !seoConfig) {
      void loadSeoConfig();
    }
  }, [devTab, hasDevClearance, loadDevHealth, loadSeoConfig, seoConfig]);

  async function handleSavePuterConfig(clearToken = false) {
    setPuterSaving(true);
    setError(null);
    try {
      const res = await apiRequest<{
        configured: boolean;
        tokenMasked: string;
        model: string;
        enabled: boolean;
        updatedBy: string | null;
      }>('/api/dev/puter', {
        method: 'PUT',
        body: JSON.stringify({
          token: clearToken ? '' : puterTokenDraft.trim(),
          clearToken,
          model: puterModel,
          enabled: clearToken ? false : puterEnabled || Boolean(puterTokenDraft.trim()),
        }),
      });
      setPuterConfigured(Boolean(res.configured));
      setPuterTokenMasked(res.tokenMasked || '');
      setPuterModel(res.model || 'gpt-4o-mini');
      setPuterEnabled(Boolean(res.enabled));
      setPuterUpdatedBy(res.updatedBy || null);
      setPuterTokenDraft('');
      notify(clearToken ? 'Puter AI token cleared' : 'Puter AI configuration saved securely');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save Puter AI settings.');
    } finally {
      setPuterSaving(false);
    }
  }

  async function handleTestPuterPrompt(e: React.FormEvent) {
    e.preventDefault();
    if (!puterPrompt.trim()) return;
    setPuterTesting(true);
    setPuterReply(null);
    setError(null);
    try {
      const res = await apiRequest<{ reply: string; model: string }>('/api/dev/puter/test', {
        method: 'POST',
        body: JSON.stringify({ prompt: puterPrompt.trim(), model: puterModel }),
      });
      setPuterReply(res.reply);
      notify(`Puter AI responded (${res.model})`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Puter AI test failed.');
    } finally {
      setPuterTesting(false);
    }
  }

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
          : [{ trigger: '!hello', description: 'Greet the channel', responseTemplate: 'Hey {{user}}! 👋' }],
      );
      setEditEnabled(activeBot.enabled !== false);
      setRunCommand(activeBot.commands?.[0]?.trigger || '!hello');
      setShowToken(false);
      setRunOutput(null);
    }
  }, [activeBot]);

  const endpointUrl = useMemo(() => {
    const origin = typeof window !== 'undefined' ? window.location.origin : 'https://hoppic.kaydankotze17.workers.dev';
    const srvId = activeServer?.id || ':serverId';
    const bId = activeBot?.id || ':botId';
    return `${origin}/api/groups/${srvId}/bots/${bId}/run`;
  }, [activeServer?.id, activeBot?.id]);

  async function handleCreateBot(e: React.FormEvent) {
    e.preventDefault();
    if (!activeServer || !newBotName.trim()) return;
    setCreating(true);
    setError(null);
    try {
      const res = await apiRequest<{ bot: CommunityBotRecord }>(
        `/api/groups/${activeServer.id}/bots`,
        {
          method: 'POST',
          body: JSON.stringify({
            name: newBotName.trim(),
            avatarEmoji: newBotEmoji,
            description: newBotDesc.trim() || 'Custom HopPic community bot',
            commands: [
              { trigger: '!hello', description: 'Say hi', responseTemplate: `Hey from ${newBotName.trim()}!` },
              { trigger: '!info', description: 'Show server info', responseTemplate: `Welcome to ${activeServer.name}.` },
            ],
            codeSnippet: DEFAULT_SNIPPET,
          }),
        },
      );
      setNewBotName('');
      setNewBotDesc('');
      setCreateOpen(false);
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
          commands: editCommands.filter((c) => c.trigger.trim()),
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
    if (!activeServer || !activeBot) return;
    setRunning(true);
    setRunOutput(null);
    setError(null);
    try {
      const res = await apiRequest<{ ok?: boolean; output?: string; message?: { body: string } }>(
        `/api/groups/${activeServer.id}/bots/${activeBot.id}/run`,
        {
          method: 'POST',
          body: JSON.stringify({
            command: runCommand.trim(),
            channelId: runChannel.trim() || 'general',
          }),
        },
      );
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

  const codeExample = useMemo(() => {
    const cmd = editCommands[0]?.trigger || '!hello';
    if (docLang === 'curl') {
      return `curl -X POST "${endpointUrl}" \\
  -H "Content-Type: application/json" \\
  -H "Authorization: Bearer YOUR_SESSION_TOKEN" \\
  -d '{"command":"${cmd}","channelId":"general"}'`;
    }
    if (docLang === 'python') {
      return `import requests

res = requests.post(
    "${endpointUrl}",
    headers={"Authorization": "Bearer YOUR_SESSION_TOKEN"},
    json={"command": "${cmd}", "channelId": "general"},
)
print(res.json())`;
    }
    return `const res = await fetch("${endpointUrl}", {
  method: "POST",
  headers: {
    "Content-Type": "application/json",
    "Authorization": "Bearer YOUR_SESSION_TOKEN",
  },
  body: JSON.stringify({
    command: "${cmd}",
    channelId: "general",
  }),
});
const payload = await res.json();
console.log(payload);`;
  }, [docLang, endpointUrl, editCommands]);

  if (!currentUser) {
    return (
      <div className="flex min-h-screen w-full flex-col items-center justify-center bg-[var(--hp-bg)] px-6 text-center">
        <div className="max-w-md space-y-4">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[#1677FF]/20 text-[#00CFFF]">
            <Terminal className="h-7 w-7" />
          </div>
          <h1 className="text-2xl font-black tracking-tight text-[var(--hp-text)]">
            HopPic Dev Station
          </h1>
          <p className="text-sm text-[var(--hp-muted)]">
            Build community bots, configure Puter AI, monitor platform health, and manage search indexing from one unified engineering workspace.
          </p>
          <button
            type="button"
            onClick={onRequireAuth}
            className="min-h-[44px] rounded-xl bg-[#1677FF] px-6 text-sm font-bold text-white transition hover:brightness-110"
          >
            Sign In to Open Dev Station
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen w-full max-w-full flex-col overflow-x-hidden bg-[#040a14] text-[#EEF6FF] lg:flex-row">
      {/* Left Electric Sapphire 2.0 Navigation Rail */}
      <aside className="flex w-full shrink-0 flex-col border-b border-white/[0.07] bg-[#071324] p-4 lg:w-64 lg:border-r lg:border-b-0">
        <div className="flex items-center gap-2.5 pb-4">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-[#1677FF] via-[#00CFFF] to-[#7C5CFF] text-[#040a14] shadow-md">
            <Code2 className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <div className="truncate text-sm font-black tracking-tight text-white">
              Dev Station
            </div>
            <div className="text-[11px] text-[#84B4EC]">
              {hasDevClearance ? `${formatRoleLabel(currentUser.role)} Clearance` : 'Bot & API Workspace'}
            </div>
          </div>
        </div>

        <nav className="flex gap-1 overflow-x-auto pb-2 lg:flex-col lg:overflow-visible lg:pb-0">
          {(
            [
              ...(hasDevClearance
                ? [
                    { id: 'puter' as DevTab, label: 'Puter AI', icon: Sparkles },
                    { id: 'health' as DevTab, label: 'System Health', icon: HeartPulse },
                    { id: 'seo' as DevTab, label: 'SEO & Indexing', icon: Globe2 },
                  ]
                : []),
              { id: 'apps' as DevTab, label: 'Applications', icon: Bot },
              { id: 'commands' as DevTab, label: 'Commands Editor', icon: Zap },
              { id: 'runner' as DevTab, label: 'Live API Tester', icon: Play },
              { id: 'oauth' as DevTab, label: 'Invite Builder', icon: KeyRound },
              { id: 'docs' as DevTab, label: 'API Docs & SDKs', icon: Layers },
            ] as Array<{ id: DevTab; label: string; icon: typeof Bot }>
          ).map((item) => {
            const Icon = item.icon;
            const active = devTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setDevTab(item.id)}
                className={`inline-flex shrink-0 items-center gap-2.5 rounded-xl px-3 py-2.5 text-xs font-semibold transition ${
                  active
                    ? 'bg-gradient-to-r from-[#1677FF] to-[#0095ff] text-white shadow-sm'
                    : 'text-[#C8EBFF]/80 hover:bg-white/[0.05] hover:text-white'
                }`}
              >
                <Icon className="h-4 w-4" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="mt-4 hidden space-y-2 border-t border-white/[0.07] pt-4 lg:block">
          <div className="flex items-center justify-between text-[11px] text-[#84B4EC]">
            <span>Managed Servers</span>
            <span className="font-mono-nums font-bold text-white">{servers.length}</span>
          </div>
          <div className="flex items-center justify-between text-[11px] text-[#84B4EC]">
            <span>Active Bots</span>
            <span className="font-mono-nums font-bold text-white">{totalBots}</span>
          </div>
          <div className="flex items-center justify-between text-[11px] text-[#84B4EC]">
            <span>Total Runs</span>
            <span className="font-mono-nums font-bold text-[#00CFFF]">{totalInvocations}</span>
          </div>
          {hasDevClearance && (
            <div className="flex items-center justify-between text-[11px] text-[#84B4EC]">
              <span>Puter AI</span>
              <span className={`font-semibold ${puterConfigured && puterEnabled ? 'text-emerald-400' : 'text-amber-300'}`}>
                {puterConfigured ? (puterEnabled ? 'Active' : 'Saved') : 'Unset'}
              </span>
            </div>
          )}
        </div>
      </aside>

      {/* Main Full-Screen Workspace */}
      <main className="min-w-0 flex-1 overflow-y-auto p-4 pb-24 sm:p-6 lg:p-8">
        <div className="w-full space-y-6">
          {/* Top Header */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.07] pb-4">
            <div className="min-w-0">
              <h1 className="text-xl font-black tracking-tight text-white sm:text-2xl">
                {devTab === 'puter' && 'Puter AI Integration'}
                {devTab === 'health' && 'System Health & Diagnostics'}
                {devTab === 'seo' && 'Search Engine Indexing & SEO'}
                {devTab === 'apps' && 'My Applications & Bots'}
                {devTab === 'commands' && 'Slash Command Builder'}
                {devTab === 'runner' && 'Live Bot API Tester'}
                {devTab === 'oauth' && 'OAuth2 & Server Invite Builder'}
                {devTab === 'docs' && 'HopPic Bot REST API'}
              </h1>
              <p className="mt-0.5 text-xs text-[#84B4EC]">
                All engineering tools, AI tokens, SEO indexing, and bot APIs live exclusively inside Dev Station.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => void loadOverview()}
                className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-white/15 bg-[#091b33] px-3 text-xs font-semibold text-[#B8E7FF] hover:text-white"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
                <span>Refresh</span>
              </button>
              {activeServer && (
                <button
                  type="button"
                  onClick={() => setCreateOpen(true)}
                  className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-[#1677FF] px-4 text-xs font-bold text-white hover:brightness-110"
                >
                  <Plus className="h-4 w-4" />
                  <span>New Application</span>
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

          {/* DEV-ONLY TAB: PUTER AI TOKEN & LIVE TESTER */}
          {devTab === 'puter' && hasDevClearance && (
            <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
              <div className="space-y-4 rounded-2xl border border-white/[0.08] bg-[#0b1b32]/85 p-5 sm:p-6">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h2 className="text-base font-bold text-white">Puter AI Credentials</h2>
                    <p className="text-xs text-[#84B4EC]">
                      Paste your Puter AI token below. It is saved strictly server-side and never exposed to browsers.
                    </p>
                  </div>
                  <span
                    className={`shrink-0 rounded-full px-2.5 py-1 text-[10px] font-bold uppercase ${
                      puterConfigured
                        ? puterEnabled
                          ? 'bg-emerald-500/20 text-emerald-300'
                          : 'bg-amber-500/20 text-amber-300'
                        : 'bg-white/10 text-[#C8EBFF]'
                    }`}
                  >
                    {puterConfigured ? (puterEnabled ? 'Connected' : 'Paused') : 'Not Set'}
                  </span>
                </div>

                {puterConfigured && puterTokenMasked && (
                  <div className="rounded-xl border border-emerald-400/25 bg-emerald-500/10 px-3.5 py-2.5 text-xs text-emerald-200 flex items-center justify-between gap-2">
                    <span className="truncate font-mono">Saved token: {puterTokenMasked}</span>
                    {puterUpdatedBy && <span className="shrink-0 text-[10px] opacity-80">by @{puterUpdatedBy}</span>}
                  </div>
                )}

                <div className="space-y-2">
                  <label className="text-[11px] font-semibold text-[#C8EBFF]">
                    {puterConfigured ? 'Replace Puter AI Token' : 'Paste Puter AI Token'}
                  </label>
                  <input
                    type="password"
                    value={puterTokenDraft}
                    onChange={(e) => setPuterTokenDraft(e.target.value)}
                    placeholder="Paste your Puter auth token..."
                    autoComplete="off"
                    className="h-11 w-full rounded-xl border border-white/10 bg-[#040a14] px-3.5 text-sm text-white placeholder:text-[#84B4EC]/60 focus:border-[#00CFFF] focus:outline-none"
                  />
                </div>

                <div className="space-y-2">
                  <label className="text-[11px] font-semibold text-[#C8EBFF]">Default Model</label>
                  <select
                    value={puterModel}
                    onChange={(e) => setPuterModel(e.target.value)}
                    className="h-11 w-full rounded-xl border border-white/10 bg-[#040a14] px-3.5 text-sm text-white focus:border-[#00CFFF] focus:outline-none"
                  >
                    {PUTER_MODELS.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.label}
                      </option>
                    ))}
                  </select>
                </div>

                <label className="flex items-center gap-2.5 rounded-xl bg-[#040a14]/70 px-3.5 py-2.5 text-xs text-[#EEF6FF] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={puterEnabled}
                    onChange={(e) => setPuterEnabled(e.target.checked)}
                    className="h-4 w-4 accent-[#1677FF]"
                  />
                  <span>Enable Puter AI as HopPic AI fallback when no server Gemini key is set</span>
                </label>

                <div className="flex flex-wrap gap-2 pt-1">
                  <button
                    type="button"
                    disabled={puterSaving}
                    onClick={() => void handleSavePuterConfig(false)}
                    className="inline-flex h-10 items-center gap-2 rounded-xl bg-[#1677FF] px-5 text-xs font-bold text-white transition hover:brightness-110 disabled:opacity-50"
                  >
                    <Save className="h-3.5 w-3.5" />
                    <span>{puterSaving ? 'Saving...' : 'Save Token & Settings'}</span>
                  </button>
                  {puterConfigured && (
                    <button
                      type="button"
                      disabled={puterSaving}
                      onClick={() => void handleSavePuterConfig(true)}
                      className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-rose-400/35 bg-rose-500/15 px-4 text-xs font-semibold text-rose-200 hover:bg-rose-500/25 disabled:opacity-50"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>Clear Token</span>
                    </button>
                  )}
                </div>
              </div>

              <form
                onSubmit={(e) => void handleTestPuterPrompt(e)}
                className="flex flex-col space-y-4 rounded-2xl border border-white/[0.08] bg-[#0b1b32]/85 p-5 sm:p-6"
              >
                <div>
                  <h2 className="text-base font-bold text-white">Live Prompt Sandbox</h2>
                  <p className="text-xs text-[#84B4EC]">
                    Verify your saved Puter AI token directly through the secure server-side proxy.
                  </p>
                </div>

                <textarea
                  rows={4}
                  value={puterPrompt}
                  onChange={(e) => setPuterPrompt(e.target.value)}
                  placeholder="Enter a test prompt..."
                  className="w-full rounded-xl border border-white/10 bg-[#040a14] p-3.5 text-sm text-white placeholder:text-[#84B4EC]/60 focus:border-[#00CFFF] focus:outline-none"
                />

                <button
                  type="submit"
                  disabled={puterTesting || !puterConfigured}
                  className="inline-flex h-10 w-fit items-center gap-2 rounded-xl bg-gradient-to-r from-[#1677FF] to-[#00CFFF] px-5 text-xs font-bold text-[#040a14] transition hover:opacity-95 disabled:opacity-40"
                >
                  <Send className="h-3.5 w-3.5" />
                  <span>{puterTesting ? 'Sending...' : 'Test Puter AI'}</span>
                </button>

                {puterReply && (
                  <div className="rounded-xl border border-[#00CFFF]/25 bg-[#040a14] p-4 text-xs leading-relaxed text-[#EEF6FF] whitespace-pre-wrap">
                    <div className="mb-1.5 text-[10px] font-bold uppercase tracking-wider text-[#00CFFF]">
                      Puter AI Response · {puterModel}
                    </div>
                    {puterReply}
                  </div>
                )}
              </form>
            </div>
          )}

          {/* DEV-ONLY TAB: SYSTEM HEALTH (moved out of Staff Dashboard) */}
          {devTab === 'health' && hasDevClearance && (
            <div className="space-y-4">
              {healthLoading && !healthData ? (
                <div className="flex items-center gap-2 text-xs text-[#84B4EC]">
                  <RefreshCw className="h-4 w-4 animate-spin" /> Loading live diagnostics...
                </div>
              ) : healthData ? (
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
                  <div className="rounded-2xl border border-white/[0.08] bg-[#0b1b32]/85 p-5">
                    <div className="text-[11px] font-semibold uppercase tracking-wider text-[#84B4EC]">Runtime</div>
                    <div className="mt-1.5 text-lg font-black text-white">
                      {healthData.runtime === 'cloudflare_worker' ? 'Cloudflare Worker' : 'Node.js Express'}
                    </div>
                    <div className="mt-1 text-xs font-semibold text-emerald-400 uppercase">{healthData.status}</div>
                  </div>
                  <div className="rounded-2xl border border-white/[0.08] bg-[#0b1b32]/85 p-5">
                    <div className="text-[11px] font-semibold uppercase tracking-wider text-[#84B4EC]">Database</div>
                    <div className="mt-1.5 text-lg font-black text-white">{healthData.database.provider}</div>
                    <div className="mt-1 text-xs font-mono text-[#84B4EC]">{healthData.database.schemaVersion}</div>
                  </div>
                  <div className="rounded-2xl border border-white/[0.08] bg-[#0b1b32]/85 p-5">
                    <div className="text-[11px] font-semibold uppercase tracking-wider text-[#84B4EC]">Storage</div>
                    <div className="mt-1.5 text-lg font-black text-white">{healthData.objectStorage.activeProvider}</div>
                    <div className="mt-1 text-xs text-[#84B4EC]">
                      Cap: {Math.round((healthData.objectStorage.maxDirectUploadBytes || 0) / (1024 * 1024))} MB
                    </div>
                  </div>
                  <div className="rounded-2xl border border-white/[0.08] bg-[#0b1b32]/85 p-5">
                    <div className="text-[11px] font-semibold uppercase tracking-wider text-[#84B4EC]">Queue &amp; Cache</div>
                    <div className="mt-1.5 text-lg font-black text-[#00CFFF] font-mono-nums">
                      {(healthData.cacheAndBandwidth.hitRatePct || 0).toFixed(1)}% hit
                    </div>
                    <div className="mt-1 text-xs text-[#84B4EC]">
                      Ready {healthData.processingQueue.readyCount} · Pending {healthData.processingQueue.pendingCount} · Failed {healthData.processingQueue.failedCount}
                    </div>
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => void loadDevHealth()}
                  className="rounded-xl bg-[#1677FF] px-4 py-2 text-xs font-bold text-white"
                >
                  Load Diagnostics
                </button>
              )}
            </div>
          )}

          {/* DEV-ONLY TAB: SEO & INDEXING (moved out of Staff Dashboard) */}
          {devTab === 'seo' && hasDevClearance && (
            <div className="w-full">
              {seoLoading && !seoConfig ? (
                <div className="flex items-center gap-2 text-xs text-[#84B4EC]">
                  <RefreshCw className="h-4 w-4 animate-spin" /> Loading SEO configuration...
                </div>
              ) : seoConfig ? (
                <StaffSeoStudioCard
                  config={seoConfig}
                  isFounder={Boolean(currentUser?.role === 'founder' || currentUser?.role === 'developer')}
                  onConfigUpdated={(cfg) => setSeoConfig(cfg)}
                />
              ) : (
                <button
                  type="button"
                  onClick={() => void loadSeoConfig()}
                  className="rounded-xl bg-[#1677FF] px-4 py-2 text-xs font-bold text-white"
                >
                  Load SEO Studio
                </button>
              )}
            </div>
          )}

          {/* Server Selector Bar (Bot tabs only) */}
          {['apps', 'commands', 'runner', 'oauth', 'docs'].includes(devTab) && (servers.length === 0 && !loading ? (
            <div className="rounded-2xl border border-white/10 bg-[#091b33] p-8 text-center">
              <Server className="mx-auto h-10 w-10 text-[#75AFFF]" />
              <h2 className="mt-3 text-base font-bold text-white">No Managed Servers Yet</h2>
              <p className="mx-auto mt-1 max-w-md text-xs text-[#B8E7FF]/80">
                Create a community server (or become an Admin/Mod of one) to register custom bots, tokens, and commands here.
              </p>
              {onOpenCommunities && (
                <button
                  type="button"
                  onClick={onOpenCommunities}
                  className="mt-4 inline-flex h-10 items-center gap-2 rounded-xl bg-[#1677FF] px-5 text-xs font-bold text-white"
                >
                  <Plus className="h-4 w-4" />
                  <span>Go to Communities</span>
                </button>
              )}
            </div>
          ) : (
            <>
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[11px] font-bold uppercase tracking-wider text-[#75AFFF]">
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
                        : 'border-white/10 bg-[#091b33] text-[#B8E7FF] hover:border-white/25'
                    }`}
                  >
                    {srv.name} ({srv.bots.length})
                  </button>
                ))}
              </div>

              {/* TAB: APPLICATIONS / BOTS */}
              {devTab === 'apps' && activeServer && (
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
                              ? 'border-[#00CFFF] bg-[#0e223f]'
                              : 'border-white/10 bg-[#091b33] hover:border-white/25'
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="flex items-center gap-3 min-w-0">
                              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#050f1e] text-2xl">
                                {bot.avatarEmoji || '🤖'}
                              </div>
                              <div className="min-w-0">
                                <div className="truncate text-sm font-bold text-white">
                                  {bot.name}
                                </div>
                                <div className="text-[11px] text-[#75AFFF]">
                                  {bot.commands.length} cmds · {bot.invocationsCount || 0} runs
                                </div>
                              </div>
                            </div>
                            <span
                              className={`text-[10px] font-bold uppercase ${
                                bot.enabled ? 'text-emerald-400' : 'text-amber-300'
                              }`}
                            >
                              {bot.enabled ? 'Online' : 'Paused'}
                            </span>
                          </div>
                          <p className="mt-3 line-clamp-2 text-xs text-[#B8E7FF]/80">
                            {bot.description}
                          </p>
                          <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-white/10 pt-3">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setSelectedBotId(bot.id);
                                setDevTab('commands');
                              }}
                              className="rounded-lg bg-white/10 px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-white/15"
                            >
                              Edit Commands
                            </button>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setSelectedBotId(bot.id);
                                setDevTab('runner');
                              }}
                              className="rounded-lg bg-[#1677FF]/25 px-2.5 py-1.5 text-[11px] font-semibold text-[#75AFFF] hover:bg-[#1677FF]/40 hover:text-white"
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
                      className="flex min-h-[168px] flex-col items-center justify-center gap-2 rounded-2xl border border-dashed border-white/20 bg-[#091b33]/60 p-5 text-xs font-semibold text-[#75AFFF] transition hover:border-[#00CFFF] hover:text-white"
                    >
                      <Plus className="h-6 w-6" />
                      <span>Create Bot for {activeServer.name}</span>
                    </button>
                  </div>

                  {activeBot && (
                    <div className="rounded-2xl border border-white/10 bg-[#091b33] p-5 space-y-4">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2 text-sm font-bold text-white">
                          <KeyRound className="h-4 w-4 text-[#00CFFF]" />
                          <span>Credentials — {activeBot.name}</span>
                        </div>
                        <span className="font-mono-nums text-[11px] text-[#75AFFF]">
                          Bot ID: {activeBot.id}
                        </span>
                      </div>
                      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                        <div className="rounded-xl border border-white/10 bg-[#050f1e] p-3">
                          <div className="text-[10px] font-bold uppercase tracking-wider text-[#75AFFF]">
                            Masked Bot Token
                          </div>
                          <div className="mt-1.5 flex items-center justify-between gap-2">
                            <code className="truncate text-xs text-white">
                              {showToken ? activeBot.apiTokenMasked : 'hp_bot_••••••••••••••••••••'}
                            </code>
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => setShowToken((v) => !v)}
                                className="rounded-lg p-1.5 text-[#75AFFF] hover:bg-white/10 hover:text-white"
                                aria-label={showToken ? 'Hide token' : 'Reveal token'}
                              >
                                {showToken ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                              </button>
                              <button
                                type="button"
                                onClick={() => void copyText('token', activeBot.apiTokenMasked)}
                                className="rounded-lg p-1.5 text-[#75AFFF] hover:bg-white/10 hover:text-white"
                                aria-label="Copy masked token"
                              >
                                {copiedKey === 'token' ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
                              </button>
                            </div>
                          </div>
                        </div>
                        <div className="rounded-xl border border-white/10 bg-[#050f1e] p-3">
                          <div className="text-[10px] font-bold uppercase tracking-wider text-[#75AFFF]">
                            Execution Endpoint
                          </div>
                          <div className="mt-1.5 flex items-center justify-between gap-2">
                            <code className="truncate text-xs text-[#00CFFF]">{endpointUrl}</code>
                            <button
                              type="button"
                              onClick={() => void copyText('endpoint', endpointUrl)}
                              className="rounded-lg p-1.5 text-[#75AFFF] hover:bg-white/10 hover:text-white"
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

              {/* TAB: SLASH COMMAND BUILDER */}
              {devTab === 'commands' && (
                <div className="rounded-2xl border border-white/10 bg-[#091b33] p-5 space-y-4">
                  {!activeBot ? (
                    <p className="text-xs text-[#B8E7FF]">Create or select a bot first to configure commands.</p>
                  ) : (
                    <>
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div className="flex items-center gap-2">
                          <span className="text-xl">{activeBot.avatarEmoji || '🤖'}</span>
                          <div>
                            <div className="text-sm font-bold text-white">{activeBot.name}</div>
                            <div className="text-[11px] text-[#75AFFF]">
                              Define triggers like <code>!rules</code> or <code>/welcome</code>
                            </div>
                          </div>
                        </div>
                        <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-semibold text-[#B8E7FF]">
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
                          <div
                            key={idx}
                            className="grid grid-cols-1 gap-2 rounded-xl border border-white/10 bg-[#050f1e] p-3 md:grid-cols-12"
                          >
                            <input
                              value={cmd.trigger}
                              onChange={(e) => {
                                const next = [...editCommands];
                                next[idx] = { ...next[idx], trigger: e.target.value };
                                setEditCommands(next);
                              }}
                              placeholder="!trigger"
                              className="h-9 rounded-lg border border-white/10 bg-[#091b33] px-3 text-xs font-mono text-white md:col-span-3"
                            />
                            <input
                              value={cmd.description}
                              onChange={(e) => {
                                const next = [...editCommands];
                                next[idx] = { ...next[idx], description: e.target.value };
                                setEditCommands(next);
                              }}
                              placeholder="Short description"
                              className="h-9 rounded-lg border border-white/10 bg-[#091b33] px-3 text-xs text-white md:col-span-3"
                            />
                            <input
                              value={cmd.responseTemplate}
                              onChange={(e) => {
                                const next = [...editCommands];
                                next[idx] = { ...next[idx], responseTemplate: e.target.value };
                                setEditCommands(next);
                              }}
                              placeholder="Reply template (supports {{user}})"
                              className="h-9 rounded-lg border border-white/10 bg-[#091b33] px-3 text-xs text-white md:col-span-5"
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
                          onClick={() =>
                            setEditCommands([
                              ...editCommands,
                              { trigger: '!new', description: 'New command', responseTemplate: 'Done!' },
                            ])
                          }
                          className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-white/10 px-4 text-xs font-semibold text-white hover:bg-white/15"
                        >
                          <Plus className="h-3.5 w-3.5" />
                          <span>Add Command</span>
                        </button>
                        <button
                          type="button"
                          disabled={savingBot}
                          onClick={() => void handleSaveBot()}
                          className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-[#1677FF] px-5 text-xs font-bold text-white hover:brightness-110 disabled:opacity-50"
                        >
                          <Save className="h-3.5 w-3.5" />
                          <span>{savingBot ? 'Saving...' : 'Save Changes'}</span>
                        </button>
                      </div>
                    </>
                  )}
                </div>
              )}

              {/* TAB: LIVE RUNNER */}
              {devTab === 'runner' && (
                <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                  <form
                    onSubmit={(e) => void handleRunBot(e)}
                    className="rounded-2xl border border-white/10 bg-[#091b33] p-5 space-y-4"
                  >
                    <div className="flex items-center gap-2 text-sm font-bold text-white">
                      <Activity className="h-4 w-4 text-[#00CFFF]" />
                      <span>Execute Live Bot Command</span>
                    </div>
                    {!activeBot ? (
                      <p className="text-xs text-[#B8E7FF]">Create a bot in this server to run live tests.</p>
                    ) : (
                      <>
                        <div className="space-y-1.5">
                          <label className="text-[11px] font-semibold text-[#75AFFF]">Command Trigger</label>
                          <input
                            value={runCommand}
                            onChange={(e) => setRunCommand(e.target.value)}
                            placeholder="!hello"
                            className="h-10 w-full rounded-xl border border-white/10 bg-[#050f1e] px-3 text-xs font-mono text-white"
                          />
                        </div>
                        <div className="space-y-1.5">
                          <label className="text-[11px] font-semibold text-[#75AFFF]">Target Channel ID</label>
                          <input
                            value={runChannel}
                            onChange={(e) => setRunChannel(e.target.value)}
                            placeholder="general"
                            className="h-10 w-full rounded-xl border border-white/10 bg-[#050f1e] px-3 text-xs text-white"
                          />
                        </div>
                        <button
                          type="submit"
                          disabled={running || !runCommand.trim()}
                          className="inline-flex h-10 items-center gap-2 rounded-xl bg-[#1677FF] px-5 text-xs font-bold text-white disabled:opacity-50"
                        >
                          <Play className="h-3.5 w-3.5" />
                          <span>{running ? 'Running...' : 'Send POST Request'}</span>
                        </button>
                      </>
                    )}
                  </form>

                  <div className="rounded-2xl border border-white/10 bg-[#050f1e] p-5 space-y-2">
                    <div className="text-xs font-bold text-[#75AFFF]">Live JSON Response</div>
                    <pre className="min-h-[180px] overflow-x-auto whitespace-pre-wrap break-words rounded-xl bg-black/40 p-3 font-mono text-[11px] text-emerald-300">
                      {runOutput || '// Click "Send POST Request" to invoke your bot on HopPic.'}
                    </pre>
                  </div>
                </div>
              )}

              {/* TAB: OAUTH / INVITE BUILDER */}
              {devTab === 'oauth' && (
                <div className="rounded-2xl border border-white/10 bg-[#091b33] p-5 space-y-4">
                  <div className="flex items-center gap-2 text-sm font-bold text-white">
                    <Sparkles className="h-4 w-4 text-[#00CFFF]" />
                    <span>Bot Permission Scopes &amp; Endpoint URL</span>
                  </div>
                  <p className="text-xs text-[#B8E7FF]/80">
                    Share this integration URL inside your external worker, Discord bridge, or automation script to connect directly to <strong>{activeServer?.name || 'your server'}</strong>.
                  </p>
                  <div className="flex flex-wrap items-center gap-2 rounded-xl border border-white/10 bg-[#050f1e] p-3">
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

              {/* TAB: API DOCS */}
              {devTab === 'docs' && (
                <div className="rounded-2xl border border-white/10 bg-[#091b33] p-5 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="text-sm font-bold text-white">Quickstart Code Example</div>
                    <div className="flex gap-1 rounded-lg bg-[#050f1e] p-1">
                      {(['js', 'curl', 'python'] as const).map((lang) => (
                        <button
                          key={lang}
                          type="button"
                          onClick={() => setDocLang(lang)}
                          className={`rounded-md px-3 py-1 text-[11px] font-bold uppercase ${
                            docLang === lang ? 'bg-[#1677FF] text-white' : 'text-[#75AFFF] hover:text-white'
                          }`}
                        >
                          {lang}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="relative">
                    <pre className="overflow-x-auto rounded-xl border border-white/10 bg-[#050f1e] p-4 font-mono text-xs leading-relaxed text-[#ECF6FF]">
                      {codeExample}
                    </pre>
                    <button
                      type="button"
                      onClick={() => void copyText('docs_code', codeExample)}
                      className="absolute right-3 top-3 inline-flex items-center gap-1 rounded-lg bg-white/10 px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-white/20"
                    >
                      {copiedKey === 'docs_code' ? <Check className="h-3.5 w-3.5 text-emerald-300" /> : <Copy className="h-3.5 w-3.5" />}
                      <span>Copy</span>
                    </button>
                  </div>
                  <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
                    {[
                      { method: 'GET', path: '/api/dev/overview', desc: 'List your managed servers and bots' },
                      { method: 'POST', path: '/api/groups/:id/bots', desc: 'Register a new bot application' },
                      { method: 'POST', path: '/api/groups/:id/bots/:botId/run', desc: 'Execute a slash command live' },
                    ].map((ep) => (
                      <div key={ep.path} className="rounded-xl border border-white/10 bg-[#050f1e] p-3">
                        <span className="text-[10px] font-black text-[#00CFFF]">{ep.method}</span>
                        <div className="mt-1 break-all font-mono text-[11px] text-white">{ep.path}</div>
                        <p className="mt-1 text-[11px] text-[#75AFFF]">{ep.desc}</p>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </>
          ))}
        </div>
      </main>

      {/* CREATE BOT MODAL */}
      {createOpen && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-[90] flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
          onClick={() => setCreateOpen(false)}
        >
          <form
            onClick={(e) => e.stopPropagation()}
            onSubmit={(e) => void handleCreateBot(e)}
            className="w-full max-w-md space-y-4 rounded-2xl border border-white/15 bg-[#071426] p-6 text-white shadow-2xl"
          >
            <h2 className="text-lg font-black">New Bot Application</h2>
            <div className="space-y-2">
              <label className="text-[11px] font-semibold text-[#75AFFF]">Bot Avatar</label>
              <div className="flex flex-wrap gap-1.5">
                {EMOJI_CHOICES.map((em) => (
                  <button
                    key={em}
                    type="button"
                    onClick={() => setNewBotEmoji(em)}
                    className={`h-9 w-9 rounded-lg text-lg ${
                      newBotEmoji === em ? 'bg-[#1677FF] ring-2 ring-[#00CFFF]' : 'bg-[#091b33] hover:bg-white/10'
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
              className="h-11 w-full rounded-xl border border-white/10 bg-[#050f1e] px-3.5 text-sm text-white"
            />
            <textarea
              rows={2}
              value={newBotDesc}
              onChange={(e) => setNewBotDesc(e.target.value)}
              placeholder="What does this bot automate?"
              className="w-full rounded-xl border border-white/10 bg-[#050f1e] p-3 text-sm text-white"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                className="h-10 rounded-xl px-4 text-xs text-[#B8E7FF]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={creating || !newBotName.trim()}
                className="h-10 rounded-xl bg-[#1677FF] px-5 text-xs font-bold text-white disabled:opacity-50"
              >
                {creating ? 'Creating...' : 'Create Application'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
