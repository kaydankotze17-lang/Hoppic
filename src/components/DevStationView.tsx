/**
 * @file src/components/DevStationView.tsx
 * @description Core HopPic Engineering Dev Station.
 * Strictly restricted to internal HopPic developers & staff with engineering clearance
 * (role: developer | founder | executive | administrator, or teams includes 'engineering').
 * Houses Puter AI server-side credentials & live sandbox, System Health diagnostics,
 * Search Engine Indexing / SEO Studio, and downloadable Feature List / Patch Notes.
 * Separate from the public Bot Developer Portal.
 */

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Check,
  Copy,
  Download,
  FileCode2,
  FileText,
  Globe2,
  HeartPulse,
  Lock,
  Play,
  RefreshCw,
  Save,
  Search,
  Send,
  Shield,
  Sparkles,
  Terminal,
  Trash2,
  Upload,
  Users,
} from 'lucide-react';
import { apiRequest } from '../lib/api';
import { formatRoleLabel } from '../lib/themes';
import {
  FEATURE_CATALOG_UPDATED_AT,
  FEATURE_CATEGORIES,
  PATCH_NOTES,
  PLATFORM_VERSION,
  countTotalFeatures,
  formatFeatureListJson,
  formatFeatureListMarkdown,
  formatFeatureListText,
} from '../shared/featureCatalog';
import { canTeamManageEngineering } from '../shared/security';
import type { AppReleasePlatform, AppReleaseRecord, PlatformConfigState, PrivateAccountDetails } from '../shared/types';
import type {
  EngagementActivityEntry,
  EngagementBotConfig,
} from '../shared/engagementBots';
import { StaffSeoStudioCard } from './StaffSeoStudioCard';

type StationTab = 'puter' | 'engagement' | 'releases' | 'health' | 'seo' | 'features';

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

function triggerDownload(filename: string, content: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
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

  // Feature catalog state
  const [featureSearch, setFeatureSearch] = useState('');
  const [copiedFeatures, setCopiedFeatures] = useState(false);

  // Engagement accounts state (Dev Station only)
  const [engConfig, setEngConfig] = useState<EngagementBotConfig | null>(null);
  const [engCount, setEngCount] = useState(0);
  const [engPuterReady, setEngPuterReady] = useState(false);
  const [engActivity, setEngActivity] = useState<EngagementActivityEntry[]>([]);
  const [engBusy, setEngBusy] = useState(false);
  const [engSamples, setEngSamples] = useState<
    Array<{ id: string; username: string; displayName: string; bio: string; tone: string }>
  >([]);

  // App Releases state (Dev Station only)
  const [releases, setReleases] = useState<AppReleaseRecord[]>([]);
  const [relPlatform, setRelPlatform] = useState<AppReleasePlatform>('android');
  const [relVersion, setRelVersion] = useState('1.2.1');
  const [relLabel, setRelLabel] = useState('');
  const [relNotes, setRelNotes] = useState('');
  const [relExternalUrl, setRelExternalUrl] = useState('');
  const [relFile, setRelFile] = useState<File | null>(null);
  const [relBusy, setRelBusy] = useState(false);
  const [relUploadPct, setRelUploadPct] = useState<number | null>(null);

  const totalFeatureCount = useMemo(() => countTotalFeatures(FEATURE_CATEGORIES), []);

  const filteredCategories = useMemo(() => {
    const q = featureSearch.trim().toLowerCase();
    if (!q) return FEATURE_CATEGORIES;
    return FEATURE_CATEGORIES.map((cat) => {
      const catMatch = `${cat.title} ${cat.description}`.toLowerCase().includes(q);
      const items = catMatch
        ? cat.items
        : cat.items.filter((item) =>
            `${item.name} ${item.summary} ${item.status}`.toLowerCase().includes(q),
          );
      return { ...cat, items };
    }).filter((cat) => cat.items.length > 0);
  }, [featureSearch]);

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

  const loadEngagement = useCallback(async () => {
    if (!hasClearance) return;
    try {
      const res = await apiRequest<{
        config: EngagementBotConfig;
        accountsCount: number;
        sampleAccounts: Array<{ id: string; username: string; displayName: string; bio: string; tone: string }>;
        puterReady: boolean;
        recentActivity: EngagementActivityEntry[];
      }>('/api/dev/engagement-bots');
      setEngConfig(res.config);
      setEngCount(res.accountsCount);
      setEngSamples(res.sampleAccounts || []);
      setEngPuterReady(Boolean(res.puterReady));
      setEngActivity(res.recentActivity || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load engagement accounts.');
    }
  }, [hasClearance]);

  async function handleSeedEngagement() {
    setEngBusy(true);
    setError(null);
    try {
      const res = await apiRequest<{ created: number; totalCount: number }>('/api/dev/engagement-bots/seed', {
        method: 'POST',
      });
      flash(`Seeded ${res.created} account(s). ${res.totalCount} total active.`);
      await loadEngagement();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to seed accounts.');
    } finally {
      setEngBusy(false);
    }
  }

  async function handleToggleEngagement(nextEnabled: boolean) {
    setEngBusy(true);
    setError(null);
    try {
      const res = await apiRequest<{ config: EngagementBotConfig }>('/api/dev/engagement-bots', {
        method: 'PUT',
        body: JSON.stringify({ enabled: nextEnabled }),
      });
      setEngConfig(res.config);
      flash(nextEnabled ? 'Paced engagement enabled.' : 'Paced engagement paused.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update setting.');
    } finally {
      setEngBusy(false);
    }
  }

  const loadAppReleases = useCallback(async () => {
    try {
      const res = await apiRequest<{ releases: AppReleaseRecord[] }>('/api/app-releases');
      setReleases(res.releases || []);
    } catch {
      // ignore initial load error
    }
  }, []);

  useEffect(() => {
    if (tab === 'releases') void loadAppReleases();
  }, [tab, loadAppReleases]);

  async function handlePublishRelease(e: React.FormEvent) {
    e.preventDefault();
    if (!relFile && !relExternalUrl.trim()) {
      setError('Select an installer file (.apk, .ipa, .zip, .exe, .msi, .dmg, .AppImage) or paste an HTTPS download URL.');
      return;
    }
    const MAX_BYTES = 500 * 1024 * 1024;
    if (relFile && relFile.size > MAX_BYTES) {
      setError('Direct uploads support up to 500 MB. For larger builds, host on GitHub Releases or R2 and paste the HTTPS link.');
      return;
    }
    setRelBusy(true);
    setRelUploadPct(relFile ? 0 : null);
    setError(null);
    try {
      if (relFile && !relExternalUrl.trim()) {
        // 5 MB chunked binary upload supporting Windows .exe/.msi, macOS .dmg, Linux .AppImage, Android .apk up to 500 MB
        const initRes = await apiRequest<{ uploadId: string }>('/api/dev/app-releases/upload-init', {
          method: 'POST',
          body: JSON.stringify({
            platform: relPlatform,
            version: relVersion.trim() || '1.0.0',
            packageLabel: relLabel.trim() || undefined,
            fileName: relFile.name || `hoppic-${relPlatform}-${relVersion.trim() || 'latest'}`,
            mimeType: relFile.type || 'application/octet-stream',
            sizeBytes: relFile.size,
            releaseNotes: relNotes.trim(),
          }),
        });
        const CHUNK_BYTES = 5 * 1024 * 1024;
        const totalChunks = Math.max(1, Math.ceil(relFile.size / CHUNK_BYTES));
        for (let idx = 0; idx < totalChunks; idx += 1) {
          const start = idx * CHUNK_BYTES;
          const end = Math.min(relFile.size, start + CHUNK_BYTES);
          const slice = relFile.slice(start, end);
          const dataUrl = await new Promise<string>((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => resolve(String(reader.result || ''));
            reader.onerror = () => reject(new Error('Could not read file chunk.'));
            reader.readAsDataURL(slice);
          });
          const commaIdx = dataUrl.indexOf(',');
          const chunkBase64 = commaIdx >= 0 ? dataUrl.slice(commaIdx + 1) : dataUrl;
          await apiRequest('/api/dev/app-releases/upload-chunk', {
            method: 'POST',
            body: JSON.stringify({
              uploadId: initRes.uploadId,
              chunkIndex: idx,
              chunkBase64,
            }),
          });
          setRelUploadPct(Math.round(((idx + 1) / totalChunks) * 100));
        }
        await apiRequest('/api/dev/app-releases/upload-complete', {
          method: 'POST',
          body: JSON.stringify({ uploadId: initRes.uploadId }),
        });
      } else {
        await apiRequest('/api/dev/app-releases', {
          method: 'POST',
          body: JSON.stringify({
            platform: relPlatform,
            version: relVersion.trim() || '1.0.0',
            packageLabel: relLabel.trim() || undefined,
            fileName: relFile?.name || `hoppic-${relPlatform}-${relVersion.trim() || 'latest'}`,
            mimeType: relFile?.type || 'application/octet-stream',
            sizeBytes: relFile?.size || 0,
            releaseNotes: relNotes.trim(),
            downloadUrl: relExternalUrl.trim(),
          }),
        });
      }
      setRelFile(null);
      setRelExternalUrl('');
      setRelLabel('');
      setRelNotes('');
      setRelUploadPct(null);
      flash(`Published ${relPlatform} v${relVersion}! Users can now download it.`);
      await loadAppReleases();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to publish app release.');
      setRelUploadPct(null);
    } finally {
      setRelBusy(false);
    }
  }

  async function handleDeleteRelease(id: string) {
    setRelBusy(true);
    try {
      await apiRequest(`/api/dev/app-releases/${encodeURIComponent(id)}`, { method: 'DELETE' });
      flash('Release removed.');
      await loadAppReleases();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete release.');
    } finally {
      setRelBusy(false);
    }
  }

  async function handleRunEngagementTick() {
    setEngBusy(true);
    setError(null);
    try {
      const res = await apiRequest<{
        actionsTaken: EngagementActivityEntry[];
        puterUsed: boolean;
      }>('/api/dev/engagement-bots/tick', {
        method: 'POST',
        body: JSON.stringify({ manual: true }),
      });
      const count = res.actionsTaken?.length || 0;
      flash(
        count > 0
          ? `Executed ${count} safe action(s)${res.puterUsed ? ' via Puter AI' : ' (likes only — Puter AI off)'}.`
          : 'No eligible videos needed engagement yet (upload delay or cooldown active).',
      );
      await loadEngagement();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to run engagement tick.');
    } finally {
      setEngBusy(false);
    }
  }

  useEffect(() => {
    if (!hasClearance) return;
    void loadPuterConfig();
  }, [hasClearance, loadPuterConfig]);

  useEffect(() => {
    if (!hasClearance) return;
    if (tab === 'engagement') void loadEngagement();
    if (tab === 'health' && !healthData) void loadHealth();
    if (tab === 'seo' && !seoConfig) void loadSeoConfig();
  }, [tab, hasClearance, healthData, seoConfig, loadHealth, loadSeoConfig, loadEngagement]);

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

  async function handleCopyFeatureList() {
    try {
      await navigator.clipboard.writeText(formatFeatureListMarkdown());
      setCopiedFeatures(true);
      flash('Feature list copied as Markdown.');
      window.setTimeout(() => setCopiedFeatures(false), 2000);
    } catch {
      setError('Could not access clipboard. Try downloading a file instead.');
    }
  }

  if (!currentUser) {
    return (
      <div className="flex h-full min-h-[420px] w-full flex-col items-center justify-center bg-[var(--hp-bg-deep)] px-6 text-center text-[var(--hp-text)]">
        <div className="max-w-md space-y-4">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[var(--hp-accent)]/20 text-[var(--hp-cyan)]">
            <Terminal className="h-7 w-7" />
          </div>
          <h1 className="text-2xl font-black tracking-tight">HopPic Dev Station</h1>
          <p className="text-sm text-[var(--hp-muted)]">
            Internal engineering console for HopPic platform developers. Sign in with an authorized developer account to continue.
          </p>
          <button
            type="button"
            onClick={onRequireAuth}
            className="min-h-[44px] rounded-xl bg-[var(--hp-accent)] px-6 text-sm font-bold text-[var(--hp-accent-text)] hover:brightness-110"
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
        <div className="max-w-md space-y-4 rounded-2xl border border-[var(--hp-border)] bg-[var(--hp-surface)] p-8">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-amber-500/15 text-amber-300">
            <Lock className="h-6 w-6" />
          </div>
          <h1 className="text-xl font-black tracking-tight">Core Developers Only</h1>
          <p className="text-xs leading-relaxed text-[var(--hp-muted)]">
            <strong>HopPic Dev Station</strong> is restricted to internal HopPic developers and engineering staff. Looking to build bots for communities? Open the <strong>Bot Developer Portal</strong> instead.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-2 pt-2">
            {onOpenBotPortal && (
              <button
                type="button"
                onClick={onOpenBotPortal}
                className="min-h-[40px] rounded-xl bg-[var(--hp-accent)] px-4 text-xs font-bold text-[var(--hp-accent-text)] hover:brightness-110"
              >
                Open Bot Dev Portal
              </button>
            )}
            {onBackToSettings && (
              <button
                type="button"
                onClick={onBackToSettings}
                className="min-h-[40px] rounded-xl border border-[var(--hp-border-strong)] px-4 text-xs font-semibold text-[var(--hp-text)] hover:bg-[var(--hp-surface-2)]"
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
      <aside className="flex w-full shrink-0 flex-col border-b border-[var(--hp-border)] bg-[var(--hp-surface)] p-4 lg:w-64 lg:border-r lg:border-b-0">
        <div className="flex items-center justify-between gap-2 pb-3 lg:pb-4">
          <div className="flex min-w-0 items-center gap-2.5">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[var(--hp-accent)] text-[var(--hp-accent-text)]">
              <Terminal className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <div className="truncate text-sm font-black tracking-tight text-[var(--hp-text)]">Dev Station</div>
              <div className="truncate text-[11px] text-[var(--hp-cyan)]">
                {formatRoleLabel(currentUser.role)} · Internal
              </div>
            </div>
          </div>
          {onBackToSettings && (
            <button
              type="button"
              onClick={onBackToSettings}
              aria-label="Back to Settings"
              className="rounded-lg border border-[var(--hp-border)] p-1.5 text-[var(--hp-muted)] hover:text-[var(--hp-text)] lg:hidden"
            >
              <ArrowLeft className="h-4 w-4" />
            </button>
          )}
        </div>

        <nav className="grid grid-cols-2 gap-1.5 sm:grid-cols-3 lg:flex lg:flex-col">
          {(
            [
              { id: 'puter' as StationTab, label: 'Puter AI', icon: Sparkles },
              { id: 'engagement' as StationTab, label: '100 Accounts', icon: Users },
              { id: 'releases' as StationTab, label: 'App Releases', icon: Upload },
              { id: 'health' as StationTab, label: 'System Health', icon: HeartPulse },
              { id: 'seo' as StationTab, label: 'SEO & Indexing', icon: Globe2 },
              { id: 'features' as StationTab, label: 'Features & Notes', icon: FileText },
            ]
          ).map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`inline-flex min-h-[40px] items-center gap-2 rounded-xl px-3 py-2 text-xs font-semibold transition ${
                  active
                    ? 'bg-[var(--hp-accent)] text-[var(--hp-accent-text)]'
                    : 'text-[var(--hp-muted)] hover:bg-[var(--hp-surface-2)] hover:text-[var(--hp-text)]'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span className="truncate">{item.label}</span>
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
            <span>Version</span>
            <span className="font-mono-nums font-semibold text-[var(--hp-text)]">v{PLATFORM_VERSION}</span>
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
              className="mt-2 flex h-9 w-full items-center justify-center gap-1.5 rounded-lg border border-[var(--hp-border)] text-xs font-semibold text-[var(--hp-text)] hover:bg-[var(--hp-surface-2)]"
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
              <h1 className="text-xl font-black tracking-tight text-[var(--hp-text)] sm:text-2xl">
                {tab === 'puter' && 'Puter AI Configuration'}
                {tab === 'engagement' && 'Paced Engagement Accounts'}
                {tab === 'releases' && 'App Releases & Installers'}
                {tab === 'health' && 'System Health & Diagnostics'}
                {tab === 'seo' && 'SEO & Search Indexing'}
                {tab === 'features' && 'Feature List & Patch Notes'}
              </h1>
              <p className="mt-0.5 text-xs text-[var(--hp-muted)]">
                {tab === 'features'
                  ? `Complete live inventory of ${totalFeatureCount} features across ${FEATURE_CATEGORIES.length} categories · Updated ${FEATURE_CATALOG_UPDATED_AT}.`
                  : tab === 'releases'
                  ? 'Upload official APK, iOS, Windows, macOS, and Linux builds served inside the Download App & Screen Share popups.'
                  : 'Internal platform infrastructure console. Bot apps and public API docs live in the Bot Developer Portal.'}
              </p>
            </div>
            {tab === 'health' && (
              <button
                type="button"
                onClick={() => void loadHealth()}
                className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[var(--hp-border-strong)] bg-[var(--hp-surface)] px-3 text-xs font-semibold text-[var(--hp-text)] hover:bg-[var(--hp-surface-2)]"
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
              <div className="space-y-4 rounded-2xl border border-[var(--hp-border)] bg-[var(--hp-surface)] p-5 sm:p-6">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h2 className="text-base font-bold text-[var(--hp-text)]">Puter AI Token</h2>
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
                        : 'bg-[var(--hp-surface-2)] text-[var(--hp-muted)]'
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
                  <label htmlFor="dev-station-puter-token" className="text-[11px] font-semibold text-[var(--hp-ice)]">
                    {puterConfigured ? 'Replace Puter AI Token' : 'Paste Puter AI Token'}
                  </label>
                  <input
                    id="dev-station-puter-token"
                    type="password"
                    value={puterTokenDraft}
                    onChange={(e) => setPuterTokenDraft(e.target.value)}
                    placeholder="Paste your Puter auth token..."
                    autoComplete="off"
                    className="h-11 w-full rounded-xl border border-[var(--hp-border)] bg-[var(--hp-bg-deep)] px-3.5 text-sm text-[var(--hp-text)] placeholder:text-[var(--hp-muted)] focus:border-[var(--hp-cyan)] focus:outline-none"
                  />
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="dev-station-puter-model" className="text-[11px] font-semibold text-[var(--hp-ice)]">
                    Default Model
                  </label>
                  <select
                    id="dev-station-puter-model"
                    value={puterModel}
                    onChange={(e) => setPuterModel(e.target.value)}
                    className="h-11 w-full rounded-xl border border-[var(--hp-border)] bg-[var(--hp-bg-deep)] px-3.5 text-sm text-[var(--hp-text)] focus:border-[var(--hp-cyan)] focus:outline-none"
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
                    className="h-4 w-4 accent-[var(--hp-accent)]"
                  />
                  <span>Enable Puter AI as HopPic AI fallback when no server Gemini key is configured</span>
                </label>

                <div className="flex flex-wrap gap-2 pt-1">
                  <button
                    type="button"
                    disabled={puterSaving}
                    onClick={() => void handleSavePuter(false)}
                    className="inline-flex h-10 items-center gap-2 rounded-xl bg-[var(--hp-accent)] px-5 text-xs font-bold text-[var(--hp-accent-text)] hover:brightness-110 disabled:opacity-50"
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
                className="flex flex-col space-y-4 rounded-2xl border border-[var(--hp-border)] bg-[var(--hp-surface)] p-5 sm:p-6"
              >
                <div>
                  <h2 className="text-base font-bold text-[var(--hp-text)]">Live Prompt Sandbox</h2>
                  <p className="text-xs text-[var(--hp-muted)]">
                    Send a test prompt through the secure server-side Puter proxy.
                  </p>
                </div>
                <textarea
                  rows={4}
                  value={puterPrompt}
                  onChange={(e) => setPuterPrompt(e.target.value)}
                  placeholder="Enter a test prompt..."
                  className="w-full rounded-xl border border-[var(--hp-border)] bg-[var(--hp-bg-deep)] p-3.5 text-sm text-[var(--hp-text)] placeholder:text-[var(--hp-muted)] focus:border-[var(--hp-cyan)] focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={puterTesting || !puterConfigured}
                  className="inline-flex h-10 w-fit items-center gap-2 rounded-xl bg-[var(--hp-accent)] px-5 text-xs font-bold text-[var(--hp-accent-text)] hover:brightness-110 disabled:opacity-40"
                >
                  <Send className="h-3.5 w-3.5" />
                  <span>{puterTesting ? 'Sending...' : 'Test Puter AI'}</span>
                </button>
                {puterReply && (
                  <div className="whitespace-pre-wrap rounded-xl border border-[var(--hp-cyan)]/25 bg-[var(--hp-bg-deep)] p-4 text-xs leading-relaxed text-[var(--hp-text)]">
                    <div className="mb-1.5 text-[10px] font-bold uppercase tracking-wider text-[var(--hp-cyan)]">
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
                  <div className="rounded-2xl border border-[var(--hp-border)] bg-[var(--hp-surface)] p-5">
                    <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--hp-muted)]">Runtime</div>
                    <div className="mt-1.5 text-lg font-black text-[var(--hp-text)]">
                      {healthData.runtime === 'cloudflare_worker' ? 'Cloudflare Worker' : 'Node.js Express'}
                    </div>
                    <div className="mt-1 text-xs font-semibold uppercase text-emerald-400">{healthData.status}</div>
                  </div>
                  <div className="rounded-2xl border border-[var(--hp-border)] bg-[var(--hp-surface)] p-5">
                    <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--hp-muted)]">Database</div>
                    <div className="mt-1.5 text-lg font-black text-[var(--hp-text)]">{healthData.database.provider}</div>
                    <div className="mt-1 font-mono text-xs text-[var(--hp-muted)]">{healthData.database.schemaVersion}</div>
                  </div>
                  <div className="rounded-2xl border border-[var(--hp-border)] bg-[var(--hp-surface)] p-5">
                    <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--hp-muted)]">Storage</div>
                    <div className="mt-1.5 text-lg font-black text-[var(--hp-text)]">{healthData.objectStorage.activeProvider}</div>
                    <div className="mt-1 text-xs text-[var(--hp-muted)]">
                      Cap: {Math.round((healthData.objectStorage.maxDirectUploadBytes || 0) / (1024 * 1024))} MB
                    </div>
                  </div>
                  <div className="rounded-2xl border border-[var(--hp-border)] bg-[var(--hp-surface)] p-5">
                    <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--hp-muted)]">Queue &amp; Cache</div>
                    <div className="mt-1.5 font-mono-nums text-lg font-black text-[var(--hp-cyan)]">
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
                  className="rounded-xl bg-[var(--hp-accent)] px-4 py-2 text-xs font-bold text-[var(--hp-accent-text)]"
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
                  className="rounded-xl bg-[var(--hp-accent)] px-4 py-2 text-xs font-bold text-[var(--hp-accent-text)]"
                >
                  Load SEO Studio
                </button>
              )}
            </div>
          )}

          {tab === 'releases' && (
            <div className="space-y-6">
              <form
                onSubmit={(e) => void handlePublishRelease(e)}
                className="space-y-4 rounded-2xl border border-[var(--hp-border)] bg-[var(--hp-surface)] p-5"
              >
                <h2 className="text-base font-bold text-[var(--hp-text)]">Upload New App Build</h2>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <div>
                    <label className="mb-1 block text-xs font-medium text-[var(--hp-muted)]">Platform</label>
                    <select
                      value={relPlatform}
                      onChange={(e) => setRelPlatform(e.target.value as AppReleasePlatform)}
                      className="min-h-[40px] w-full rounded-xl border border-[var(--hp-border)] bg-[var(--hp-bg-deep)] px-3 text-xs text-[var(--hp-text)]"
                    >
                      <option value="android">Android (.apk / .zip)</option>
                      <option value="ios">iOS (.ipa / .zip)</option>
                      <option value="windows">Windows (.exe / .msi)</option>
                      <option value="macos">macOS (.dmg)</option>
                      <option value="linux">Linux (.AppImage / .deb)</option>
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-[var(--hp-muted)]">Version</label>
                    <input
                      value={relVersion}
                      onChange={(e) => setRelVersion(e.target.value)}
                      placeholder="1.2.1"
                      className="min-h-[40px] w-full rounded-xl border border-[var(--hp-border)] bg-[var(--hp-bg-deep)] px-3 text-xs text-[var(--hp-text)]"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-[var(--hp-muted)]">Package Label</label>
                    <input
                      value={relLabel}
                      onChange={(e) => setRelLabel(e.target.value)}
                      placeholder="Signed APK"
                      className="min-h-[40px] w-full rounded-xl border border-[var(--hp-border)] bg-[var(--hp-bg-deep)] px-3 text-xs text-[var(--hp-text)]"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-medium text-[var(--hp-muted)]">
                      Upload File (up to 500 MB · chunked)
                    </label>
                    <input
                      type="file"
                      accept=".apk,.ipa,.zip,.exe,.msi,.dmg,.AppImage,.deb"
                      onChange={(e) => setRelFile(e.target.files?.[0] || null)}
                      className="block w-full rounded-xl border border-[var(--hp-border)] bg-[var(--hp-bg-deep)] px-3 py-2 text-xs text-[var(--hp-text)]"
                    />
                    {relFile && (
                      <p className="mt-1 text-[11px] text-[var(--hp-muted)]">
                        Selected: {relFile.name} ({(relFile.size / (1024 * 1024)).toFixed(1)} MB)
                      </p>
                    )}
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-[var(--hp-muted)]">
                      Or Direct HTTPS Download URL
                    </label>
                    <input
                      type="url"
                      value={relExternalUrl}
                      onChange={(e) => setRelExternalUrl(e.target.value)}
                      placeholder="https://github.com/.../hoppic-setup.exe"
                      className="min-h-[40px] w-full rounded-xl border border-[var(--hp-border)] bg-[var(--hp-bg-deep)] px-3 text-xs text-[var(--hp-text)]"
                    />
                    <p className="mt-1 text-[11px] text-[var(--hp-muted)]">
                      Direct 500 MB chunked upload saves on server disk. Use HTTPS URL for builds on Cloudflare edge.
                    </p>
                  </div>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-[var(--hp-muted)]">Release Notes</label>
                  <input
                    value={relNotes}
                    onChange={(e) => setRelNotes(e.target.value)}
                    placeholder="Screen share support, notification fixes, faster launch..."
                    className="min-h-[40px] w-full rounded-xl border border-[var(--hp-border)] bg-[var(--hp-bg-deep)] px-3 text-xs text-[var(--hp-text)]"
                  />
                </div>

                {relUploadPct !== null && (
                  <div className="space-y-1">
                    <div className="flex justify-between text-[11px] font-semibold text-[var(--hp-text)]">
                      <span>Uploading build in chunks...</span>
                      <span className="font-mono-nums">{relUploadPct}%</span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--hp-surface-2)]">
                      <div
                        className="h-full rounded-full bg-[var(--hp-accent)] transition-all duration-150"
                        style={{ width: `${relUploadPct}%` }}
                      />
                    </div>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={relBusy}
                  className="inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-[var(--hp-accent)] px-5 text-xs font-bold text-[var(--hp-accent-text)] disabled:opacity-50"
                >
                  <Upload className="h-4 w-4" />
                  <span>
                    {relBusy
                      ? relUploadPct !== null
                        ? `Uploading ${relUploadPct}%...`
                        : 'Publishing...'
                      : 'Publish Release'}
                  </span>
                </button>
              </form>

              <div className="rounded-2xl border border-[var(--hp-border)] bg-[var(--hp-surface)] p-5 space-y-3">
                <h3 className="text-sm font-bold text-[var(--hp-text)]">Published Builds ({releases.length})</h3>
                {releases.length === 0 ? (
                  <p className="text-xs text-[var(--hp-muted)]">
                    No custom builds uploaded yet. Users currently see the default HopPic package links.
                  </p>
                ) : (
                  <div className="divide-y divide-[var(--hp-border)]">
                    {releases.map((rel) => (
                      <div key={rel.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 text-xs font-bold text-[var(--hp-text)]">
                            <span className="capitalize">{rel.platform}</span>
                            <span>v{rel.version}</span>
                            {rel.isLatest && (
                              <span className="text-[11px] font-semibold text-emerald-400">· Latest</span>
                            )}
                          </div>
                          <div className="mt-0.5 text-[11px] text-[var(--hp-muted)]">
                            {rel.fileName} · {rel.packageLabel} · Uploaded by @{rel.uploadedBy}
                          </div>
                        </div>
                        <div className="flex items-center gap-2">
                          <a
                            href={`/api/app-releases/${encodeURIComponent(rel.id)}/download`}
                            className="inline-flex h-8 items-center gap-1 rounded-lg border border-[var(--hp-border)] px-3 text-xs font-semibold text-[var(--hp-text)] hover:bg-[var(--hp-surface-2)]"
                          >
                            <Download className="h-3.5 w-3.5" /> Download
                          </a>
                          <button
                            type="button"
                            disabled={relBusy}
                            onClick={() => void handleDeleteRelease(rel.id)}
                            className="inline-flex h-8 items-center gap-1 rounded-lg bg-rose-500/15 px-2.5 text-xs font-semibold text-rose-300 hover:bg-rose-500/25"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {tab === 'features' && (
            <div className="space-y-6">
              {/* Export Action Bar */}
              <div className="flex flex-col gap-4 rounded-2xl border border-[var(--hp-border)] bg-[var(--hp-surface)] p-5 sm:flex-row sm:items-center sm:justify-between">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-base font-bold text-[var(--hp-text)]">Download Feature List</h2>
                    <span className="rounded-md bg-[var(--hp-accent)]/20 px-2 py-0.5 font-mono-nums text-[10px] font-bold text-[var(--hp-cyan)]">
                      v{PLATFORM_VERSION}
                    </span>
                  </div>
                  <p className="text-xs text-[var(--hp-muted)]">
                    Includes every live, beta, and internal HopPic feature plus recent patch notes.
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      triggerDownload(
                        `hoppic-features-v${PLATFORM_VERSION}.md`,
                        formatFeatureListMarkdown(),
                        'text/markdown;charset=utf-8',
                      );
                      flash(`Downloaded hoppic-features-v${PLATFORM_VERSION}.md`);
                    }}
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[var(--hp-accent)] px-4 text-xs font-bold text-[var(--hp-accent-text)] hover:brightness-110"
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>Markdown (.md)</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      triggerDownload(
                        `hoppic-features-v${PLATFORM_VERSION}.txt`,
                        formatFeatureListText(),
                        'text/plain;charset=utf-8',
                      );
                      flash(`Downloaded hoppic-features-v${PLATFORM_VERSION}.txt`);
                    }}
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[var(--hp-border-strong)] bg-[var(--hp-bg-deep)] px-3.5 text-xs font-semibold text-[var(--hp-text)] hover:bg-[var(--hp-surface-2)]"
                  >
                    <FileText className="h-3.5 w-3.5" />
                    <span>Text (.txt)</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      triggerDownload(
                        `hoppic-features-v${PLATFORM_VERSION}.json`,
                        formatFeatureListJson(),
                        'application/json;charset=utf-8',
                      );
                      flash(`Downloaded hoppic-features-v${PLATFORM_VERSION}.json`);
                    }}
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[var(--hp-border-strong)] bg-[var(--hp-bg-deep)] px-3.5 text-xs font-semibold text-[var(--hp-text)] hover:bg-[var(--hp-surface-2)]"
                  >
                    <FileCode2 className="h-3.5 w-3.5" />
                    <span>JSON (.json)</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleCopyFeatureList()}
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[var(--hp-border)] px-3.5 text-xs font-semibold text-[var(--hp-muted)] hover:bg-[var(--hp-surface-2)] hover:text-[var(--hp-text)]"
                  >
                    {copiedFeatures ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
                    <span>{copiedFeatures ? 'Copied' : 'Copy'}</span>
                  </button>
                </div>
              </div>

              {/* Search Inventory */}
              <div className="relative max-w-md">
                <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--hp-muted)]" />
                <input
                  type="search"
                  value={featureSearch}
                  onChange={(e) => setFeatureSearch(e.target.value)}
                  placeholder="Filter features by name or status..."
                  className="h-10 w-full rounded-xl border border-[var(--hp-border)] bg-[var(--hp-surface)] pl-10 pr-3 text-xs text-[var(--hp-text)] placeholder:text-[var(--hp-muted)] focus:border-[var(--hp-cyan)] focus:outline-none"
                />
              </div>

              {/* Feature Category Grid */}
              <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
                {filteredCategories.map((cat) => (
                  <section
                    key={cat.id}
                    className="space-y-3 rounded-2xl border border-[var(--hp-border)] bg-[var(--hp-surface)] p-5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h3 className="text-sm font-bold text-[var(--hp-text)]">{cat.title}</h3>
                        <p className="mt-0.5 text-xs text-[var(--hp-muted)]">{cat.description}</p>
                      </div>
                      <span className="shrink-0 rounded-md bg-[var(--hp-bg-deep)] px-2 py-0.5 font-mono-nums text-[10px] font-bold text-[var(--hp-muted)]">
                        {cat.items.length}
                      </span>
                    </div>
                    <ul className="divide-y divide-[var(--hp-border)]">
                      {cat.items.map((item) => (
                        <li key={item.id} className="py-2.5 first:pt-1 last:pb-0">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-semibold text-[var(--hp-text)]">{item.name}</span>
                            <span
                              className={`shrink-0 rounded px-1.5 py-0.5 text-[9px] font-bold uppercase ${
                                item.status === 'live'
                                  ? 'bg-emerald-500/15 text-emerald-300'
                                  : item.status === 'beta'
                                  ? 'bg-amber-500/15 text-amber-300'
                                  : 'bg-[var(--hp-accent)]/20 text-[var(--hp-cyan)]'
                              }`}
                            >
                              {item.status}
                            </span>
                          </div>
                          <p className="mt-0.5 text-[11px] leading-relaxed text-[var(--hp-muted)]">{item.summary}</p>
                        </li>
                      ))}
                    </ul>
                  </section>
                ))}
              </div>

              {/* Latest Patch Notes Preview */}
              <div className="space-y-3 rounded-2xl border border-[var(--hp-border)] bg-[var(--hp-surface)] p-5">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-sm font-bold text-[var(--hp-text)]">Published User Patch Notes</h3>
                  <span className="text-[11px] text-[var(--hp-muted)]">Synced with What&apos;s New modal</span>
                </div>
                <div className="space-y-3">
                  {PATCH_NOTES.map((note) => (
                    <div
                      key={note.id}
                      className="rounded-xl border border-[var(--hp-border)] bg-[var(--hp-bg-deep)] p-4 space-y-1.5"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-xs font-bold text-[var(--hp-text)]">
                          v{note.version} · {note.title}
                        </span>
                        <span className="font-mono-nums text-[11px] text-[var(--hp-muted)]">{note.releasedAt}</span>
                      </div>
                      <p className="text-[11px] text-[var(--hp-muted)]">{note.summary}</p>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {tab === 'engagement' && (
            <div className="space-y-5">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div className="rounded-xl border border-[var(--hp-border)] bg-[var(--hp-surface)] p-4">
                  <p className="text-[11px] font-medium text-[var(--hp-muted)]">Seeded accounts</p>
                  <p className="mt-1 text-2xl font-bold">{engCount} / 100</p>
                </div>
                <div className="rounded-xl border border-[var(--hp-border)] bg-[var(--hp-surface)] p-4">
                  <p className="text-[11px] font-medium text-[var(--hp-muted)]">Puter AI comments</p>
                  <p className={`mt-1 text-sm font-semibold ${engPuterReady ? 'text-emerald-400' : 'text-amber-300'}`}>
                    {engPuterReady ? 'Connected' : 'Configure token in Puter AI tab'}
                  </p>
                </div>
                <div className="rounded-xl border border-[var(--hp-border)] bg-[var(--hp-surface)] p-4">
                  <p className="text-[11px] font-medium text-[var(--hp-muted)]">Status</p>
                  <p className="mt-1 text-sm font-semibold">
                    {engConfig?.enabled ? 'Active (paced)' : 'Paused'}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2.5 rounded-xl border border-[var(--hp-border)] bg-[var(--hp-surface)] p-4">
                <button
                  type="button"
                  disabled={engBusy}
                  onClick={() => void handleSeedEngagement()}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--hp-text)] px-3.5 py-2 text-xs font-semibold text-[var(--hp-bg)] disabled:opacity-50"
                >
                  <Users className="h-3.5 w-3.5" />
                  {engCount >= 100 ? 'Verify 100 Accounts' : 'Seed 100 Accounts'}
                </button>
                <button
                  type="button"
                  disabled={engBusy}
                  onClick={() => void handleToggleEngagement(!engConfig?.enabled)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--hp-border-strong)] px-3.5 py-2 text-xs font-semibold hover:bg-[var(--hp-surface-2)] disabled:opacity-50"
                >
                  {engConfig?.enabled ? 'Pause Automation' : 'Enable Paced Mode'}
                </button>
                <button
                  type="button"
                  disabled={engBusy || engCount === 0}
                  onClick={() => void handleRunEngagementTick()}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--hp-border-strong)] px-3.5 py-2 text-xs font-semibold hover:bg-[var(--hp-surface-2)] disabled:opacity-50"
                >
                  <Play className="h-3.5 w-3.5" />
                  Run Safe Tick (max {engConfig?.maxActionsPerTick ?? 2} actions)
                </button>
              </div>

              <div className="rounded-xl border border-[var(--hp-border)] bg-[var(--hp-surface)] p-4 text-xs">
                <p className="font-semibold">Hard safety & anti-spam guardrails</p>
                <ul className="mt-2 space-y-1 text-[var(--hp-muted)]">
                  <li>· Direct messages are hard-blocked server-side — these accounts can never DM users or request sensitive info.</li>
                  <li>· Minimum {engConfig?.minVideoAgeMinutes ?? 20} min delay after upload — new videos never get instant likes or comments.</li>
                  <li>· Slow organic ramp up to {engConfig?.maxAutoLikesPerVideo ?? 14} likes & {engConfig?.maxAutoCommentsPerVideo ?? 4} comments over ~72h per video.</li>
                  <li>· Puter AI comments filter out generic phrasing (&ldquo;great video&rdquo;, hashtag spam, links, DM requests).</li>
                  <li>· Per-video comment cooldown: {engConfig?.commentCooldownMinutesPerVideo ?? 90} min · Daily cap per account: {engConfig?.maxCommentsPerAccountPerDay ?? 2} comments / {engConfig?.maxLikesPerAccountPerDay ?? 6} likes.</li>
                </ul>
              </div>

              {engSamples.length > 0 && (
                <div className="rounded-xl border border-[var(--hp-border)] bg-[var(--hp-surface)] p-4">
                  <p className="mb-3 text-xs font-semibold">Sample profiles ({engCount} total)</p>
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
                    {engSamples.map((s) => (
                      <div key={s.id} className="rounded-lg border border-[var(--hp-border)] bg-[var(--hp-bg)] p-2.5">
                        <p className="text-xs font-semibold">{s.displayName}</p>
                        <p className="text-[11px] text-[var(--hp-muted)]">@{s.username} · {s.tone}</p>
                        <p className="mt-1 line-clamp-1 text-[11px] text-[var(--hp-muted)]">{s.bio}</p>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="rounded-xl border border-[var(--hp-border)] bg-[var(--hp-surface)] p-4">
                <p className="mb-2 text-xs font-semibold">Recent activity log</p>
                {engActivity.length === 0 ? (
                  <p className="text-xs text-[var(--hp-muted)]">No activity yet. Seed accounts and run a safe tick.</p>
                ) : (
                  <div className="space-y-2">
                    {engActivity.slice(0, 16).map((act) => (
                      <div key={act.id} className="flex flex-wrap items-baseline justify-between gap-2 border-b border-[var(--hp-border)] pb-2 last:border-b-0 last:pb-0 text-xs">
                        <div className="min-w-0">
                          <span className="font-semibold">@{act.username}</span>{' '}
                          <span className="text-[var(--hp-muted)]">
                            {act.action === 'like' ? 'liked' : 'commented on'} &ldquo;{act.videoTitle}&rdquo;
                          </span>
                          {act.commentText && (
                            <p className="mt-0.5 text-[11px] text-[var(--hp-text)]">&ldquo;{act.commentText}&rdquo;</p>
                          )}
                        </div>
                        <span className="shrink-0 text-[10px] text-[var(--hp-muted)]">
                          {new Date(act.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
