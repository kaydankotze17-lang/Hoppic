/**
 * @file src/components/DevStationView.tsx
 * @description Core HopPic Engineering Dev Station.
 * Strictly restricted to internal HopPic developers & staff with engineering clearance
 * (role: developer | founder | executive | administrator, or teams includes 'engineering').
 * Houses Puter AI server-side credentials & live sandbox, System Health diagnostics,
 * and Search Engine Indexing / SEO Studio. Separate from the public Bot Developer Portal.
 */

import React, { useCallback, useEffect, useState } from 'react';
import {
  ArrowLeft,
  Globe2,
  HeartPulse,
  Lock,
  RefreshCw,
  Save,
  Send,
  Shield,
  Sparkles,
  Terminal,
  Trash2,
} from 'lucide-react';
import { apiRequest } from '../lib/api';
import { formatRoleLabel } from '../lib/themes';
import { canTeamManageEngineering } from '../shared/security';
import type { PlatformConfigState, PrivateAccountDetails } from '../shared/types';
import { StaffSeoStudioCard } from './StaffSeoStudioCard';

type StationTab = 'puter' | 'health' | 'seo';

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

interface DevStationViewProps {
  currentUser: PrivateAccountDetails | null;
  onRequireAuth: () => void;
  onBackToSettings?: () => void;
  onOpenBotPortal?: () => void;
}

export const DevStationView: React.FC<DevStationViewProps> = ({
  currentUser,
  onRequireAuth,
  onBackToSettings,
  onOpenBotPortal,
}) => {
  const hasClearance = Boolean(
    currentUser && canTeamManageEngineering(currentUser.role, currentUser.teams),
  );

  const [tab, setTab] = useState<StationTab>('puter');
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Puter AI state (server-side token storage, strictly masked on read)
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

  // System Health & SEO state
  const [healthData, setHealthData] = useState<DevSystemHealth | null>(null);
  const [healthLoading, setHealthLoading] = useState(false);
  const [seoConfig, setSeoConfig] = useState<PlatformConfigState | null>(null);
  const [seoLoading, setSeoLoading] = useState(false);

  const flash = (msg: string) => {
    setNotice(msg);
    setError(null);
    window.setTimeout(() => setNotice((cur) => (cur === msg ? null : cur)), 2800);
  };

  const loadPuterConfig = useCallback(async () => {
    if (!hasClearance) return;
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
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load Puter AI configuration.');
    }
  }, [hasClearance]);

  const loadHealth = useCallback(async () => {
    if (!hasClearance) return;
    setHealthLoading(true);
    setError(null);
    try {
      const res = await apiRequest<{ health: DevSystemHealth }>('/api/staff/system-health');
      setHealthData(res.health);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load system health.');
    } finally {
      setHealthLoading(false);
    }
  }, [hasClearance]);

  const loadSeoConfig = useCallback(async () => {
    if (!hasClearance) return;
    setSeoLoading(true);
    setError(null);
    try {
      const res = await apiRequest<{ config: PlatformConfigState }>('/api/staff/overview');
      if (res.config) setSeoConfig(res.config);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load SEO configuration.');
    } finally {
      setSeoLoading(false);
    }
  }, [hasClearance]);

  useEffect(() => {
    if (!hasClearance) return;
    void loadPuterConfig();
  }, [hasClearance, loadPuterConfig]);

  useEffect(() => {
    if (!hasClearance) return;
    if (tab === 'health' && !healthData) void loadHealth();
    if (tab === 'seo' && !seoConfig) void loadSeoConfig();
  }, [tab, hasClearance, healthData, seoConfig, loadHealth, loadSeoConfig]);

  async function handleSavePuter(clearToken = false) {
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
      flash(clearToken ? 'Puter AI token cleared.' : 'Puter AI configuration saved securely.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save Puter AI settings.');
    } finally {
      setPuterSaving(false);
    }
  }

  async function handleTestPuter(e: React.FormEvent) {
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
      flash(`Puter AI responded (${res.model}).`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Puter AI test failed.');
    } finally {
      setPuterTesting(false);
    }
  }

  if (!currentUser) {
    return (
      <div className="flex h-full min-h-[420px] w-full flex-col items-center justify-center bg-[var(--hp-bg-deep)] px-6 text-center text-[var(--hp-text)]">
        <div className="max-w-md space-y-4">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[#1677FF]/20 text-[#00CFFF]">
            <Terminal className="h-7 w-7" />
          </div>
          <h1 className="text-2xl font-black tracking-tight">HopPic Dev Station</h1>
          <p className="text-sm text-[var(--hp-muted)]">
            Internal engineering console for HopPic platform developers. Sign in with an authorized developer account to continue.
          </p>
          <button
            type="button"
            onClick={onRequireAuth}
            className="min-h-[44px] rounded-xl bg-[#1677FF] px-6 text-sm font-bold text-white hover:brightness-110"
          >
            Sign In
          </button>
        </div>
      </div>
    );
  }

  if (!hasClearance) {
    return (
      <div className="flex h-full min-h-[420px] w-full flex-col items-center justify-center bg-[var(--hp-bg-deep)] px-6 text-center text-[var(--hp-text)]">
        <div className="max-w-md space-y-4 rounded-2xl border border-white/10 bg-[var(--hp-surface)] p-8">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-amber-500/15 text-amber-300">
            <Lock className="h-6 w-6" />
          </div>
          <h1 className="text-xl font-black tracking-tight">Core Developers Only</h1>
          <p className="text-xs leading-relaxed text-[var(--hp-muted)]">
            <strong>HopPic Dev Station</strong> is restricted to internal HopPic developers and engineering staff. Looking to build Discord-style bots for your server? Open the <strong>Bot Developer Portal</strong> instead.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-2 pt-2">
            {onOpenBotPortal && (
              <button
                type="button"
                onClick={onOpenBotPortal}
                className="min-h-[40px] rounded-xl bg-[#1677FF] px-4 text-xs font-bold text-white hover:brightness-110"
              >
                Open Bot Dev Portal
              </button>
            )}
            {onBackToSettings && (
              <button
                type="button"
                onClick={onBackToSettings}
                className="min-h-[40px] rounded-xl border border-white/15 px-4 text-xs font-semibold text-[#C8EBFF] hover:bg-white/5"
              >
                Back to Settings
              </button>
            )}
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
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#1677FF] via-[#00CFFF] to-[#7C5CFF] text-[#040a14]">
              <Terminal className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <div className="truncate text-sm font-black tracking-tight text-white">Dev Station</div>
              <div className="truncate text-[11px] text-[#00CFFF]">
                {formatRoleLabel(currentUser.role)} · Internal
              </div>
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
              { id: 'puter' as StationTab, label: 'Puter AI', icon: Sparkles },
              { id: 'health' as StationTab, label: 'System Health', icon: HeartPulse },
              { id: 'seo' as StationTab, label: 'SEO & Indexing', icon: Globe2 },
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
          <div className="flex items-center gap-1.5 text-[11px] text-[var(--hp-muted)]">
            <Shield className="h-3.5 w-3.5 text-emerald-400" />
            <span>Core HopPic Engineering Only</span>
          </div>
          <div className="flex items-center justify-between text-[11px] text-[var(--hp-muted)]">
            <span>Puter AI</span>
            <span className={`font-semibold ${puterConfigured && puterEnabled ? 'text-emerald-400' : 'text-amber-300'}`}>
              {puterConfigured ? (puterEnabled ? 'Active' : 'Paused') : 'Unset'}
            </span>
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

      {/* Main Workspace */}
      <div className="min-h-0 min-w-0 flex-1 overflow-y-auto p-4 sm:p-6 lg:p-8">
        <div className="w-full space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--hp-border)] pb-4">
            <div className="min-w-0">
              <h1 className="text-xl font-black tracking-tight text-white sm:text-2xl">
                {tab === 'puter' && 'Puter AI Configuration'}
                {tab === 'health' && 'System Health & Diagnostics'}
                {tab === 'seo' && 'SEO & Search Indexing'}
              </h1>
              <p className="mt-0.5 text-xs text-[var(--hp-muted)]">
                Internal platform infrastructure console. Bot apps and public API docs live in the Bot Developer Portal.
              </p>
            </div>
            {tab === 'health' && (
              <button
                type="button"
                onClick={() => void loadHealth()}
                className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-white/15 bg-[var(--hp-surface)] px-3 text-xs font-semibold text-[#C8EBFF] hover:text-white"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${healthLoading ? 'animate-spin' : ''}`} />
                <span>Refresh</span>
              </button>
            )}
          </div>

          {notice && (
            <div className="rounded-xl border border-emerald-400/35 bg-emerald-500/15 px-4 py-2.5 text-xs font-semibold text-emerald-100">
              {notice}
            </div>
          )}

          {error && (
            <div className="rounded-xl border border-rose-400/35 bg-rose-500/15 px-4 py-2.5 text-xs text-rose-100">
              {error}
            </div>
          )}

          {tab === 'puter' && (
            <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
              <div className="space-y-4 rounded-2xl border border-white/[0.08] bg-[var(--hp-surface)]/90 p-5 sm:p-6">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h2 className="text-base font-bold text-white">Puter AI Token</h2>
                    <p className="text-xs text-[var(--hp-muted)]">
                      Stored strictly server-side and masked on every read. Never exposed to end users or browsers.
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
                  <div className="flex items-center justify-between gap-2 rounded-xl border border-emerald-400/25 bg-emerald-500/10 px-3.5 py-2.5 text-xs text-emerald-200">
                    <span className="truncate font-mono">Saved: {puterTokenMasked}</span>
                    {puterUpdatedBy && <span className="shrink-0 text-[10px] opacity-80">by @{puterUpdatedBy}</span>}
                  </div>
                )}

                <div className="space-y-1.5">
                  <label htmlFor="dev-station-puter-token" className="text-[11px] font-semibold text-[#C8EBFF]">
                    {puterConfigured ? 'Replace Puter AI Token' : 'Paste Puter AI Token'}
                  </label>
                  <input
                    id="dev-station-puter-token"
                    type="password"
                    value={puterTokenDraft}
                    onChange={(e) => setPuterTokenDraft(e.target.value)}
                    placeholder="Paste your Puter auth token..."
                    autoComplete="off"
                    className="h-11 w-full rounded-xl border border-white/10 bg-[var(--hp-bg-deep)] px-3.5 text-sm text-white placeholder:text-[var(--hp-muted)] focus:border-[#00CFFF] focus:outline-none"
                  />
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="dev-station-puter-model" className="text-[11px] font-semibold text-[#C8EBFF]">
                    Default Model
                  </label>
                  <select
                    id="dev-station-puter-model"
                    value={puterModel}
                    onChange={(e) => setPuterModel(e.target.value)}
                    className="h-11 w-full rounded-xl border border-white/10 bg-[var(--hp-bg-deep)] px-3.5 text-sm text-white focus:border-[#00CFFF] focus:outline-none"
                  >
                    {PUTER_MODELS.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.label}
                      </option>
                    ))}
                  </select>
                </div>

                <label className="flex cursor-pointer items-center gap-2.5 rounded-xl bg-[var(--hp-bg-deep)] px-3.5 py-2.5 text-xs text-[var(--hp-text)]">
                  <input
                    type="checkbox"
                    checked={puterEnabled}
                    onChange={(e) => setPuterEnabled(e.target.checked)}
                    className="h-4 w-4 accent-[#1677FF]"
                  />
                  <span>Enable Puter AI as HopPic AI fallback when no server Gemini key is configured</span>
                </label>

                <div className="flex flex-wrap gap-2 pt-1">
                  <button
                    type="button"
                    disabled={puterSaving}
                    onClick={() => void handleSavePuter(false)}
                    className="inline-flex h-10 items-center gap-2 rounded-xl bg-[#1677FF] px-5 text-xs font-bold text-white hover:brightness-110 disabled:opacity-50"
                  >
                    <Save className="h-3.5 w-3.5" />
                    <span>{puterSaving ? 'Saving...' : 'Save Configuration'}</span>
                  </button>
                  {puterConfigured && (
                    <button
                      type="button"
                      disabled={puterSaving}
                      onClick={() => void handleSavePuter(true)}
                      className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-rose-400/35 bg-rose-500/15 px-4 text-xs font-semibold text-rose-200 hover:bg-rose-500/25 disabled:opacity-50"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>Clear Token</span>
                    </button>
                  )}
                </div>
              </div>

              <form
                onSubmit={(e) => void handleTestPuter(e)}
                className="flex flex-col space-y-4 rounded-2xl border border-white/[0.08] bg-[var(--hp-surface)]/90 p-5 sm:p-6"
              >
                <div>
                  <h2 className="text-base font-bold text-white">Live Prompt Sandbox</h2>
                  <p className="text-xs text-[var(--hp-muted)]">
                    Send a test prompt through the secure server-side Puter proxy.
                  </p>
                </div>
                <textarea
                  rows={4}
                  value={puterPrompt}
                  onChange={(e) => setPuterPrompt(e.target.value)}
                  placeholder="Enter a test prompt..."
                  className="w-full rounded-xl border border-white/10 bg-[var(--hp-bg-deep)] p-3.5 text-sm text-white placeholder:text-[var(--hp-muted)] focus:border-[#00CFFF] focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={puterTesting || !puterConfigured}
                  className="inline-flex h-10 w-fit items-center gap-2 rounded-xl bg-gradient-to-r from-[#1677FF] to-[#00CFFF] px-5 text-xs font-bold text-[#040a14] disabled:opacity-40"
                >
                  <Send className="h-3.5 w-3.5" />
                  <span>{puterTesting ? 'Sending...' : 'Test Puter AI'}</span>
                </button>
                {puterReply && (
                  <div className="whitespace-pre-wrap rounded-xl border border-[#00CFFF]/25 bg-[var(--hp-bg-deep)] p-4 text-xs leading-relaxed text-[var(--hp-text)]">
                    <div className="mb-1.5 text-[10px] font-bold uppercase tracking-wider text-[#00CFFF]">
                      Response · {puterModel}
                    </div>
                    {puterReply}
                  </div>
                )}
              </form>
            </div>
          )}

          {tab === 'health' && (
            <div className="space-y-4">
              {healthLoading && !healthData ? (
                <div className="flex items-center gap-2 text-xs text-[var(--hp-muted)]">
                  <RefreshCw className="h-4 w-4 animate-spin" /> Loading live diagnostics...
                </div>
              ) : healthData ? (
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
                  <div className="rounded-2xl border border-white/[0.08] bg-[var(--hp-surface)]/90 p-5">
                    <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--hp-muted)]">Runtime</div>
                    <div className="mt-1.5 text-lg font-black text-white">
                      {healthData.runtime === 'cloudflare_worker' ? 'Cloudflare Worker' : 'Node.js Express'}
                    </div>
                    <div className="mt-1 text-xs font-semibold uppercase text-emerald-400">{healthData.status}</div>
                  </div>
                  <div className="rounded-2xl border border-white/[0.08] bg-[var(--hp-surface)]/90 p-5">
                    <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--hp-muted)]">Database</div>
                    <div className="mt-1.5 text-lg font-black text-white">{healthData.database.provider}</div>
                    <div className="mt-1 font-mono text-xs text-[var(--hp-muted)]">{healthData.database.schemaVersion}</div>
                  </div>
                  <div className="rounded-2xl border border-white/[0.08] bg-[var(--hp-surface)]/90 p-5">
                    <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--hp-muted)]">Storage</div>
                    <div className="mt-1.5 text-lg font-black text-white">{healthData.objectStorage.activeProvider}</div>
                    <div className="mt-1 text-xs text-[var(--hp-muted)]">
                      Cap: {Math.round((healthData.objectStorage.maxDirectUploadBytes || 0) / (1024 * 1024))} MB
                    </div>
                  </div>
                  <div className="rounded-2xl border border-white/[0.08] bg-[var(--hp-surface)]/90 p-5">
                    <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--hp-muted)]">Queue &amp; Cache</div>
                    <div className="mt-1.5 font-mono-nums text-lg font-black text-[#00CFFF]">
                      {(healthData.cacheAndBandwidth.hitRatePct || 0).toFixed(1)}% hit
                    </div>
                    <div className="mt-1 text-xs text-[var(--hp-muted)]">
                      Ready {healthData.processingQueue.readyCount} · Pending {healthData.processingQueue.pendingCount} · Failed {healthData.processingQueue.failedCount}
                    </div>
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => void loadHealth()}
                  className="rounded-xl bg-[#1677FF] px-4 py-2 text-xs font-bold text-white"
                >
                  Load Diagnostics
                </button>
              )}
            </div>
          )}

          {tab === 'seo' && (
            <div className="w-full">
              {seoLoading && !seoConfig ? (
                <div className="flex items-center gap-2 text-xs text-[var(--hp-muted)]">
                  <RefreshCw className="h-4 w-4 animate-spin" /> Loading SEO configuration...
                </div>
              ) : seoConfig ? (
                <StaffSeoStudioCard
                  config={seoConfig}
                  isFounder={Boolean(currentUser.role === 'founder' || currentUser.role === 'developer')}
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
        </div>
      </div>
    </div>
  );
};
