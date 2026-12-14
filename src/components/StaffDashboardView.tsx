import React, { useEffect, useState } from 'react';
import {
  Activity,
  Award,
  CheckCircle2,
  ClipboardCheck,
  Database,
  Download,
  Flame,
  Gavel,
  Globe2,
  HardDrive,
  Loader2,
  Megaphone,
  RefreshCw,
  SearchCheck,
  Shield,
  ShieldAlert,
  Sparkles,
  UserCheck,
  Users,
  Video,
  XCircle,
} from 'lucide-react';
import { apiRequest } from '../lib/api';
import { formatRoleLabel } from '../lib/themes';
import { hasStaffConsoleAccess, TEAM_CATALOG } from '../shared/security';
import type {
  AdReportRecord,
  AgeVerificationSubmission,
  AuditLogRecord,
  CreatorApplicationRecord,
  EnforcementActionType,
  EnforcementDecisionRecord,
  IndexerRunRecord,
  PlatformConfigState,
  PlatformRole,
  PrivateAccountDetails,
  PromotionCampaignRecord,
  PromotionStatus,
  PublicUserSummary,
  RegionCorrectionReport,
  RegionFeatureKey,
  RegionPolicyRecord,
  SafetyReportRecord,
  SearchRestrictionReport,
  SearchSafetyPolicyConfig,
  SearchSafetyStats,
  StaffApplicationRecord,
  StaffApplicationStatus,
  StaffDashboardStats,
  TeamApplicationRecord,
  TeamId,
  VideoRecord,
} from '../shared/types';
import { CustomSelect } from './ui/CustomSelect';
import { ToggleSwitch } from './ui/ToggleSwitch';

interface StaffOverviewResponse {
  role: string;
  teams: TeamId[];
  permissions: {
    canTriage: boolean;
    canModerate: boolean;
    canReviewCreator: boolean;
    canReviewAgeVerification: boolean;
    canPushViral: boolean;
    canManageEngineering: boolean;
    isFounder: boolean;
    canReviewStaffApplications?: boolean;
  };
  stats: StaffDashboardStats;
  config: PlatformConfigState;
  reports: SafetyReportRecord[];
  creatorApplications: CreatorApplicationRecord[];
  teamApplications: TeamApplicationRecord[];
  staffApplications?: StaffApplicationRecord[];
  enforcementRecords?: EnforcementDecisionRecord[];
  searchSafety?: {
    config: SearchSafetyPolicyConfig;
    stats: SearchSafetyStats;
    reports: SearchRestrictionReport[];
  } | null;
  regionCompliance?: {
    policies: RegionPolicyRecord[];
    corrections: RegionCorrectionReport[];
    featureLabels: Record<RegionFeatureKey, string>;
    supportedCountries: Array<{ code: string; name: string }>;
  } | null;
  indexer?: {
    runs: IndexerRunRecord[];
    totalIndexedCount: number;
    brokenEmbedsCount: number;
    deletedFlaggedCount: number;
  } | null;
  promoteQueue?: {
    campaigns: PromotionCampaignRecord[];
    adReports: AdReportRecord[];
  } | null;
  ageVerifications: AgeVerificationSubmission[];
  users: PublicUserSummary[];
  topVideos: VideoRecord[];
  auditLogs: AuditLogRecord[];
  storageCentre?: {
    poolUsedBytes: number;
    poolQuotaBytes: number;
    assetsCount: number;
  } | null;
}

interface StaffDashboardViewProps {
  currentUser: PrivateAccountDetails | null;
  onConfigUpdated: (config: PlatformConfigState) => void;
  onOpenVideoInFeed: (videoId: string) => void;
  onVideoUpdated?: (video: VideoRecord) => void;
}

type StaffDashTab =
  | 'overview'
  | 'staffApps'
  | 'enforcement'
  | 'searchSafety'
  | 'region'
  | 'indexer'
  | 'promote'
  | 'viral'
  | 'age'
  | 'teams'
  | 'reports'
  | 'creators'
  | 'shield';

function formatBytesLabel(bytes: number): string {
  if (!bytes || bytes <= 0) return '0 MB';
  if (bytes >= 1024 * 1024 * 1024) {
    return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export const StaffDashboardView: React.FC<StaffDashboardViewProps> = ({
  currentUser,
  onConfigUpdated,
  onOpenVideoInFeed,
  onVideoUpdated,
}) => {
  const [data, setData] = useState<StaffOverviewResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState<string | null>(null);
  const [actionMsg, setActionMsg] = useState<string | null>(null);
  const [tab, setTab] = useState<StaffDashTab>('overview');
  const [expandedTeamAppId, setExpandedTeamAppId] = useState<string | null>(null);
  const [reportStatuses, setReportStatuses] = useState<Record<string, SafetyReportRecord['status']>>({});

  // 15-Q Staff Applications state
  const [staffAppFilter, setStaffAppFilter] = useState<'All' | StaffApplicationStatus>('All');
  const [expandedStaffAppId, setExpandedStaffAppId] = useState<string | null>(null);
  const [staffAppNotes, setStaffAppNotes] = useState<Record<string, string>>({});
  const [staffAppSummaries, setStaffAppSummaries] = useState<Record<string, string>>({});
  const [assignRoles, setAssignRoles] = useState<Record<string, PlatformRole>>({});
  const [assignOversight, setAssignOversight] = useState<Record<string, boolean>>({});

  // Enforcement & Appeals state
  const [enfTargetUser, setEnfTargetUser] = useState('');
  const [enfActionType, setEnfActionType] = useState<EnforcementActionType>('warning');
  const [enfPolicySection, setEnfPolicySection] = useState('Community Guidelines — Respect & Safety');
  const [enfReason, setEnfReason] = useState('');
  const [enfEvidence, setEnfEvidence] = useState('');
  const [enfInternalNote, setEnfInternalNote] = useState('');
  const [enfDurationHours, setEnfDurationHours] = useState(0);
  const [appealNotes, setAppealNotes] = useState<Record<string, string>>({});

  // Search Safety state
  const [searchReportNotes, setSearchReportNotes] = useState<Record<string, string>>({});

  // Regional Compliance state
  const [regCountry, setRegCountry] = useState('US');
  const [regEnabled, setRegEnabled] = useState(true);
  const [regLegalApproved, setRegLegalApproved] = useState(false);
  const [regFeatures, setRegFeatures] = useState<RegionFeatureKey[]>([]);
  const [regReason, setRegReason] = useState('');
  const [regLegalNote, setRegLegalNote] = useState('');
  const [regPreviewResult, setRegPreviewResult] = useState<{
    countryCode: string;
    countryName: string;
    activeRestrictions: Array<{ feature: RegionFeatureKey; reason: string }>;
  } | null>(null);

  // Promote moderation state
  const [promoteNotes, setPromoteNotes] = useState<Record<string, string>>({});

  async function loadOverview() {
    setLoading(true);
    setErr(null);
    try {
      const res = await apiRequest<StaffOverviewResponse>('/api/staff/overview');
      setData(res);
      const nextMap: Record<string, SafetyReportRecord['status']> = {};
      for (const r of res.reports) nextMap[r.id] = r.status;
      setReportStatuses(nextMap);
      onConfigUpdated(res.config);
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Unable to load Staff Dashboard.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (currentUser && hasStaffConsoleAccess(currentUser.role, currentUser.teams)) {
      void loadOverview();
    } else {
      setLoading(false);
    }
  }, [currentUser?.id, currentUser?.role]);

  if (!currentUser || !hasStaffConsoleAccess(currentUser.role, currentUser.teams)) {
    return (
      <div className="mx-auto max-w-xl px-4 py-12 text-center">
        <div className="rounded-xl border border-[var(--hp-border)] bg-[var(--hp-surface)] p-8">
          <ShieldAlert className="mx-auto h-10 w-10 text-[var(--hp-muted)]" />
          <h1 className="mt-4 text-lg font-bold">Staff Dashboard Restricted</h1>
          <p className="mt-2 text-xs text-[var(--hp-muted)]">
            This dedicated page is accessible only to verified HopPic Staff, Triage members, and approved Team members.
          </p>
        </div>
      </div>
    );
  }

  async function handleToggleViral(videoId: string, currentlyActive: boolean) {
    setActionMsg(null);
    try {
      const res = await apiRequest<{ video: VideoRecord }>(`/api/videos/${videoId}/make-viral`, {
        method: 'POST',
        body: JSON.stringify({ deactivate: currentlyActive }),
      });
      onVideoUpdated?.(res.video);
      setActionMsg(
        currentlyActive
          ? `Cleared one-time Viral boost on "${res.video.title}".`
          : `Pushed "${res.video.title}" globally — every viewer will see it once!`,
      );
      await loadOverview();
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Failed to update viral push.');
    }
  }

  async function handleReviewAge(id: string, decision: 'approved' | 'declined') {
    setActionMsg(null);
    try {
      await apiRequest(`/api/staff/age-verifications/${id}/review`, {
        method: 'POST',
        body: JSON.stringify({ decision }),
      });
      setActionMsg(`Verification ${decision} — Selfie & ID photos immediately purged.`);
      await loadOverview();
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Could not complete verification review.');
    }
  }

  async function handleReviewTeam(id: string, decision: 'approved' | 'declined') {
    setActionMsg(null);
    try {
      await apiRequest(`/api/staff/teams/${id}/review`, {
        method: 'POST',
        body: JSON.stringify({ decision }),
      });
      setActionMsg(`Team application ${decision} and permissions updated.`);
      await loadOverview();
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Could not review team application.');
    }
  }

  async function handleReviewCreator(id: string, decision: 'approved' | 'revoked') {
    setActionMsg(null);
    await apiRequest(`/api/admin/creator-applications/${id}/review`, {
      method: 'POST',
      body: JSON.stringify({ decision }),
    });
    setActionMsg(`Creator Beta status updated to ${decision}.`);
    await loadOverview();
  }

  async function handleUpdateReport(reportId: string) {
    setActionMsg(null);
    const status = reportStatuses[reportId] || 'Under Triage Review';
    await apiRequest(`/api/admin/reports/${reportId}/update`, {
      method: 'POST',
      body: JSON.stringify({ status }),
    });
    setActionMsg(`Report updated to ${status}.`);
    await loadOverview();
  }

  async function handleReviewStaffApp(id: string, status?: StaffApplicationStatus) {
    setErr(null);
    setActionMsg(null);
    try {
      await apiRequest(`/api/staff/staff-applications/${id}/review`, {
        method: 'POST',
        body: JSON.stringify({
          ...(status ? { status } : {}),
          internalNote: staffAppNotes[id] || '',
          decisionSummary: staffAppSummaries[id] || '',
        }),
      });
      setStaffAppNotes((prev) => ({ ...prev, [id]: '' }));
      setActionMsg(
        status
          ? `Updated application status to ${status}. Permissions remain unchanged until explicitly assigned.`
          : 'Saved internal reviewer note.',
      );
      await loadOverview();
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Unable to review staff application.');
    }
  }

  async function handleAssignStaffPermissions(id: string) {
    setErr(null);
    setActionMsg(null);
    try {
      const role = assignRoles[id] || 'triage_junior';
      await apiRequest(`/api/staff/staff-applications/${id}/assign-permissions`, {
        method: 'POST',
        body: JSON.stringify({
          role,
          confirmAdultOversight: Boolean(assignOversight[id]),
        }),
      });
      setActionMsg(`Explicitly granted ${formatRoleLabel(role)} permissions after onboarding.`);
      await loadOverview();
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Unable to assign staff permissions.');
    }
  }

  async function handleIssueEnforcement(e: React.FormEvent) {
    e.preventDefault();
    setErr(null);
    setActionMsg(null);
    try {
      await apiRequest('/api/staff/enforcement', {
        method: 'POST',
        body: JSON.stringify({
          userId: enfTargetUser,
          actionType: enfActionType,
          policySection: enfPolicySection,
          reason: enfReason,
          evidenceNote: enfEvidence,
          internalCaseNote: enfInternalNote,
          durationHours: enfDurationHours,
        }),
      });
      setEnfTargetUser('');
      setEnfReason('');
      setEnfEvidence('');
      setEnfInternalNote('');
      setActionMsg(`Issued ${enfActionType} and recorded policy evidence.`);
      await loadOverview();
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Unable to issue enforcement action.');
    }
  }

  async function handleResolveAppeal(id: string, outcome: 'upheld' | 'overturned') {
    setErr(null);
    setActionMsg(null);
    try {
      await apiRequest(`/api/staff/enforcement/${id}/appeal-resolve`, {
        method: 'POST',
        body: JSON.stringify({
          outcome,
          note: appealNotes[id] || (outcome === 'overturned' ? 'Overturned upon independent review.' : 'Decision upheld under Platform Enforcement Policy.'),
        }),
      });
      setActionMsg(`Appeal ${outcome}.`);
      await loadOverview();
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Unable to resolve appeal.');
    }
  }

  async function handleToggleSearchPolicy(patch: Partial<SearchSafetyPolicyConfig>) {
    setErr(null);
    setActionMsg(null);
    try {
      await apiRequest('/api/staff/search-safety/policy', {
        method: 'POST',
        body: JSON.stringify(patch),
      });
      setActionMsg('Updated Search Safety policy toggles.');
      await loadOverview();
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Unable to update Search Safety policy.');
    }
  }

  async function handleReviewSearchReport(id: string, status: 'reviewed_upheld' | 'reviewed_adjusted') {
    setErr(null);
    setActionMsg(null);
    try {
      await apiRequest(`/api/staff/search-safety/reports/${id}/review`, {
        method: 'POST',
        body: JSON.stringify({ status, reviewerNote: searchReportNotes[id] || '' }),
      });
      setActionMsg(`Marked search report as ${status.replace('_', ' ')}.`);
      await loadOverview();
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Unable to review search safety report.');
    }
  }

  async function handleSaveRegionPolicy(e: React.FormEvent) {
    e.preventDefault();
    setErr(null);
    setActionMsg(null);
    try {
      await apiRequest('/api/staff/region-compliance/policy', {
        method: 'POST',
        body: JSON.stringify({
          countryCode: regCountry,
          enabled: regEnabled,
          legalReviewApproved: regLegalApproved,
          restrictedFeatures: regFeatures,
          reason: regReason || 'Regional regulatory compliance requirement',
          legalReviewerNote: regLegalNote,
        }),
      });
      setActionMsg(`Saved regional compliance policy for ${regCountry}.`);
      await loadOverview();
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Unable to save regional policy.');
    }
  }

  async function handlePreviewRegion(code: string) {
    setErr(null);
    try {
      const res = await apiRequest<{
        countryCode: string;
        countryName: string;
        activeRestrictions: Array<{ feature: RegionFeatureKey; reason: string }>;
      }>(`/api/staff/region-compliance/preview?country=${encodeURIComponent(code)}`);
      setRegPreviewResult(res);
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Unable to preview regional experience.');
    }
  }

  async function handleRunIndexer() {
    setErr(null);
    setActionMsg(null);
    try {
      const res = await apiRequest<{ run: IndexerRunRecord }>('/api/staff/indexer/run', { method: 'POST' });
      setActionMsg(
        `Catalog Indexer scanned ${res.run.checkedCount} videos (${res.run.updatedMetadataCount} metadata enriched, ${res.run.brokenEmbedsFlaggedCount} broken embeds flagged).`,
      );
      await loadOverview();
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Unable to run catalog indexer.');
    }
  }

  async function handleReviewPromote(id: string, status: PromotionStatus) {
    setErr(null);
    setActionMsg(null);
    try {
      await apiRequest(`/api/staff/promote/${id}/review`, {
        method: 'POST',
        body: JSON.stringify({ status, note: promoteNotes[id] || '' }),
      });
      setActionMsg(`Updated campaign status to ${status}.`);
      await loadOverview();
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Unable to review promotion campaign.');
    }
  }

  async function handleToggleMaintenance(nextVal: boolean) {
    await apiRequest('/api/founder/shield', {
      method: 'POST',
      body: JSON.stringify({ maintenanceMode: nextVal }),
    });
    setActionMsg(`Maintenance mode ${nextVal ? 'enabled' : 'disabled'}.`);
    await loadOverview();
  }

  async function handleExportBackup() {
    const res = await apiRequest<Record<string, unknown>>('/api/founder/backup-export');
    const blob = new Blob([JSON.stringify(res, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `hoppic-staff-backup-${Date.now()}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }

  const staffApps = data?.staffApplications || [];
  const filteredStaffApps =
    staffAppFilter === 'All' ? staffApps : staffApps.filter((a) => a.status === staffAppFilter);
  const canGrantStaffPerms =
    currentUser.role === 'founder' || currentUser.role === 'executive' || currentUser.role === 'administrator';

  return (
    <div className="mx-auto max-w-6xl px-4 pt-5 pb-24 lg:px-8 lg:py-8 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--hp-border)] bg-[var(--hp-surface)] p-5">
        <div>
          <h1 className="flex items-center gap-2 text-xl font-bold">
            <Shield className="h-5 w-5 text-[var(--hp-brand)]" />
            <span>Staff &amp; Operations Dashboard</span>
          </h1>
          <p className="mt-1 text-xs text-[var(--hp-muted)]">
            Signed in as <strong className="text-[var(--hp-text)]">@{currentUser.username}</strong> · Role:{' '}
            {formatRoleLabel(currentUser.role)}
            {currentUser.teams.length > 0 && ` · Teams: ${currentUser.teams.map((t) => TEAM_CATALOG[t]?.name || t).join(', ')}`}
          </p>
        </div>

        <button
          type="button"
          onClick={() => void loadOverview()}
          className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-[var(--hp-border-strong)] bg-[var(--hp-bg)] px-3.5 text-xs font-semibold text-[var(--hp-text)] hover:bg-[var(--hp-surface-2)]"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Refresh Live Stats</span>
        </button>
      </div>

      {err && (
        <div className="rounded-lg border border-[var(--hp-danger-border)] bg-[var(--hp-danger-bg)] px-4 py-2.5 text-xs text-[var(--hp-danger-text)]">
          {err}
        </div>
      )}
      {actionMsg && (
        <div className="rounded-lg border border-[var(--hp-border-strong)] bg-[var(--hp-surface-2)] px-4 py-2.5 text-xs font-medium text-[var(--hp-text)]">
          {actionMsg}
        </div>
      )}

      {loading && !data ? (
        <div className="flex min-h-[240px] items-center justify-center rounded-xl border border-[var(--hp-border)] bg-[var(--hp-surface)] text-sm text-[var(--hp-muted)]">
          <Loader2 className="mr-2 h-5 w-5 animate-spin" />
          <span>Loading live telemetry &amp; queues...</span>
        </div>
      ) : data ? (
        <>
          {/* Live KPI Cards */}
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <div className="rounded-xl border border-[var(--hp-border)] bg-[var(--hp-surface)] p-4">
              <div className="flex items-center justify-between text-xs text-[var(--hp-muted)]">
                <span>Users Online (5m)</span>
                <Activity className="h-4 w-4 text-emerald-400" />
              </div>
              <div className="mt-2 font-mono-nums text-2xl font-bold">{data.stats.onlineUsersCount}</div>
            </div>

            <div className="rounded-xl border border-[var(--hp-border)] bg-[var(--hp-surface)] p-4">
              <div className="flex items-center justify-between text-xs text-[var(--hp-muted)]">
                <span>Total Signed Up</span>
                <Users className="h-4 w-4 text-[var(--hp-brand)]" />
              </div>
              <div className="mt-2 font-mono-nums text-2xl font-bold">{data.stats.totalUsersCount}</div>
            </div>

            <div className="rounded-xl border border-[var(--hp-border)] bg-[var(--hp-surface)] p-4">
              <div className="flex items-center justify-between text-xs text-[var(--hp-muted)]">
                <span>Videos Uploaded</span>
                <Video className="h-4 w-4 text-[var(--hp-brand)]" />
              </div>
              <div className="mt-2 font-mono-nums text-2xl font-bold">{data.stats.totalVideosUploadedCount}</div>
            </div>

            <div className="rounded-xl border border-[var(--hp-border)] bg-[var(--hp-surface)] p-4">
              <div className="flex items-center justify-between text-xs text-[var(--hp-muted)]">
                <span>Storage Used</span>
                <HardDrive className="h-4 w-4 text-amber-400" />
              </div>
              <div className="mt-2 font-mono-nums text-2xl font-bold">
                {formatBytesLabel(data.stats.totalStorageUsedBytes)}
              </div>
              <div className="mt-0.5 font-mono-nums text-[11px] text-[var(--hp-muted)]">
                of {formatBytesLabel(data.stats.storageQuotaBytes)} quota
              </div>
            </div>
          </div>

          {/* Section Switcher */}
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar rounded-xl border border-[var(--hp-border)] bg-[var(--hp-surface)] p-1.5">
            <button
              type="button"
              onClick={() => setTab('overview')}
              className={`min-h-[36px] shrink-0 whitespace-nowrap rounded-lg px-3.5 text-xs font-semibold ${
                tab === 'overview' ? 'bg-[var(--hp-accent)] text-[var(--hp-accent-text)]' : 'text-[var(--hp-muted)]'
              }`}
            >
              Audit &amp; Summary
            </button>
            {data.permissions.canReviewStaffApplications && (
              <button
                type="button"
                onClick={() => setTab('staffApps')}
                className={`inline-flex min-h-[36px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg px-3.5 text-xs font-semibold ${
                  tab === 'staffApps' ? 'bg-[var(--hp-accent)] text-[var(--hp-accent-text)]' : 'text-[var(--hp-muted)]'
                }`}
              >
                <ClipboardCheck className="h-3.5 w-3.5" />
                Staff Apps 15-Q ({data.stats.pendingStaffApplicationsCount ?? 0})
              </button>
            )}
            {(data.permissions.canModerate || data.permissions.isFounder) && (
              <button
                type="button"
                onClick={() => setTab('enforcement')}
                className={`inline-flex min-h-[36px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg px-3.5 text-xs font-semibold ${
                  tab === 'enforcement' ? 'bg-[var(--hp-accent)] text-[var(--hp-accent-text)]' : 'text-[var(--hp-muted)]'
                }`}
              >
                <Gavel className="h-3.5 w-3.5" />
                Enforcement &amp; Appeals ({data.stats.pendingAppealsCount ?? 0})
              </button>
            )}
            {data.searchSafety && (
              <button
                type="button"
                onClick={() => setTab('searchSafety')}
                className={`inline-flex min-h-[36px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg px-3.5 text-xs font-semibold ${
                  tab === 'searchSafety' ? 'bg-[var(--hp-accent)] text-[var(--hp-accent-text)]' : 'text-[var(--hp-muted)]'
                }`}
              >
                <SearchCheck className="h-3.5 w-3.5" />
                Search Safety ({data.stats.pendingSearchReportsCount ?? 0})
              </button>
            )}
            {data.regionCompliance && (
              <button
                type="button"
                onClick={() => setTab('region')}
                className={`inline-flex min-h-[36px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg px-3.5 text-xs font-semibold ${
                  tab === 'region' ? 'bg-[var(--hp-accent)] text-[var(--hp-accent-text)]' : 'text-[var(--hp-muted)]'
                }`}
              >
                <Globe2 className="h-3.5 w-3.5" />
                Regional Compliance
              </button>
            )}
            {data.indexer && (
              <button
                type="button"
                onClick={() => setTab('indexer')}
                className={`inline-flex min-h-[36px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg px-3.5 text-xs font-semibold ${
                  tab === 'indexer' ? 'bg-[var(--hp-accent)] text-[var(--hp-accent-text)]' : 'text-[var(--hp-muted)]'
                }`}
              >
                <Database className="h-3.5 w-3.5" />
                Indexer ({data.indexer.brokenEmbedsCount})
              </button>
            )}
            {data.promoteQueue && (
              <button
                type="button"
                onClick={() => setTab('promote')}
                className={`inline-flex min-h-[36px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg px-3.5 text-xs font-semibold ${
                  tab === 'promote' ? 'bg-[var(--hp-accent)] text-[var(--hp-accent-text)]' : 'text-[var(--hp-muted)]'
                }`}
              >
                <Megaphone className="h-3.5 w-3.5" />
                Promote &amp; Ads ({data.stats.pendingPromotionsCount ?? 0})
              </button>
            )}
            {data.permissions.canPushViral && (
              <button
                type="button"
                onClick={() => setTab('viral')}
                className={`inline-flex min-h-[36px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg px-3.5 text-xs font-semibold ${
                  tab === 'viral' ? 'bg-[var(--hp-accent)] text-[var(--hp-accent-text)]' : 'text-[var(--hp-muted)]'
                }`}
              >
                <Sparkles className="h-3.5 w-3.5" />
                Make Viral ({data.stats.activeViralPushCount})
              </button>
            )}
            {data.permissions.canReviewAgeVerification && (
              <button
                type="button"
                onClick={() => setTab('age')}
                className={`inline-flex min-h-[36px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg px-3.5 text-xs font-semibold ${
                  tab === 'age' ? 'bg-[var(--hp-accent)] text-[var(--hp-accent-text)]' : 'text-[var(--hp-muted)]'
                }`}
              >
                <UserCheck className="h-3.5 w-3.5" />
                18+ Reviews ({data.stats.pendingAgeVerificationsCount})
              </button>
            )}
            {data.permissions.isFounder && (
              <button
                type="button"
                onClick={() => setTab('teams')}
                className={`inline-flex min-h-[36px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg px-3.5 text-xs font-semibold ${
                  tab === 'teams' ? 'bg-[var(--hp-accent)] text-[var(--hp-accent-text)]' : 'text-[var(--hp-muted)]'
                }`}
              >
                <Award className="h-3.5 w-3.5" />
                Team Apps ({data.stats.pendingTeamAppsCount})
              </button>
            )}
            {data.permissions.canTriage && (
              <button
                type="button"
                onClick={() => setTab('reports')}
                className={`min-h-[36px] shrink-0 whitespace-nowrap rounded-lg px-3.5 text-xs font-semibold ${
                  tab === 'reports' ? 'bg-[var(--hp-accent)] text-[var(--hp-accent-text)]' : 'text-[var(--hp-muted)]'
                }`}
              >
                Reports ({data.stats.pendingReportsCount})
              </button>
            )}
            {data.permissions.canReviewCreator && (
              <button
                type="button"
                onClick={() => setTab('creators')}
                className={`min-h-[36px] shrink-0 whitespace-nowrap rounded-lg px-3.5 text-xs font-semibold ${
                  tab === 'creators' ? 'bg-[var(--hp-accent)] text-[var(--hp-accent-text)]' : 'text-[var(--hp-muted)]'
                }`}
              >
                Creator Beta ({data.stats.pendingCreatorAppsCount})
              </button>
            )}
            {(data.permissions.isFounder || data.permissions.canManageEngineering) && (
              <button
                type="button"
                onClick={() => setTab('shield')}
                className={`min-h-[36px] shrink-0 whitespace-nowrap rounded-lg px-3.5 text-xs font-semibold ${
                  tab === 'shield' ? 'bg-[var(--hp-accent)] text-[var(--hp-accent-text)]' : 'text-[var(--hp-muted)]'
                }`}
              >
                Shield &amp; Storage
              </button>
            )}
          </div>

          {tab === 'overview' && (
            <div className="rounded-xl border border-[var(--hp-border)] bg-[var(--hp-surface)] p-5 space-y-3">
              <h2 className="text-sm font-semibold">Recent Staff &amp; System Activity</h2>
              {data.auditLogs.length === 0 ? (
                <p className="text-xs text-[var(--hp-muted)]">No recent audit logs visible for your current permission tier.</p>
              ) : (
                <div className="space-y-2 max-h-[420px] overflow-y-auto">
                  {data.auditLogs.slice(0, 25).map((log) => (
                    <div
                      key={log.id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[var(--hp-border)] bg-[var(--hp-bg)] px-3.5 py-2.5 text-xs"
                    >
                      <div className="min-w-0">
                        <span className="font-semibold text-[var(--hp-text)]">{log.action}</span>{' '}
                        <span className="text-[var(--hp-muted)]">by @{log.actorUsername} — {log.summary}</span>
                      </div>
                      <span className="font-mono-nums text-[11px] text-[var(--hp-muted)]">
                        {new Date(log.createdAt).toLocaleString()}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* 15-QUESTION STAFF APPLICATIONS (STRICTLY DECOUPLED PERMISSION ASSIGNMENT) */}
          {tab === 'staffApps' && data.permissions.canReviewStaffApplications && (
            <div className="rounded-xl border border-[var(--hp-border)] bg-[var(--hp-surface)] p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-sm font-semibold">15-Question Staff Applications</h2>
                  <p className="mt-0.5 text-xs text-[var(--hp-muted)]">
                    Accepting an application NEVER automatically grants permissions. Onboarding &amp; permission assignment require a separate Founder/Admin action.
                  </p>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {(['All', 'Pending', 'Under Review', 'Shortlisted', 'Accepted', 'Declined', 'Withdrawn'] as const).map((st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => setStaffAppFilter(st)}
                      className={`min-h-[32px] rounded-lg px-2.5 text-xs font-medium ${
                        staffAppFilter === st
                          ? 'bg-[var(--hp-brand)] text-white'
                          : 'border border-[var(--hp-border)] bg-[var(--hp-bg)] text-[var(--hp-muted)]'
                      }`}
                    >
                      {st} ({st === 'All' ? staffApps.length : staffApps.filter((a) => a.status === st).length})
                    </button>
                  ))}
                </div>
              </div>

              {filteredStaffApps.length === 0 ? (
                <p className="text-xs text-[var(--hp-muted)]">No staff applications match this filter.</p>
              ) : (
                <div className="space-y-4">
                  {filteredStaffApps.map((app) => {
                    const expanded = expandedStaffAppId === app.id;
                    return (
                      <div key={app.id} className="rounded-xl border border-[var(--hp-border)] bg-[var(--hp-bg)] p-4 space-y-3">
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div>
                            <div className="flex flex-wrap items-center gap-2 text-sm font-semibold">
                              <span>@{app.username}</span>
                              <span className="text-[var(--hp-muted)]">·</span>
                              <span>{app.preferredPosition}</span>
                              <span className="font-mono-nums text-xs text-[var(--hp-muted)]">{app.referenceNumber}</span>
                            </div>
                            <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-[var(--hp-muted)]">
                              <span>Age Bracket: <strong className="text-[var(--hp-text)]">{app.ageGroup}</strong></span>
                              {app.requiresAdultOversight && (
                                <span className="rounded bg-amber-500/20 px-2 py-0.5 text-[11px] font-semibold text-amber-300">
                                  16–17 Safeguarding Oversight Required
                                </span>
                              )}
                              <span>Status: <strong className="text-[var(--hp-text)]">{app.status}</strong></span>
                              <span>Permissions: <strong className="text-[var(--hp-text)]">{app.permissionsAssigned ? `Assigned (${app.assignedRole})` : 'None (Unassigned)'}</strong></span>
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => setExpandedStaffAppId(expanded ? null : app.id)}
                            className="min-h-[34px] rounded-lg border border-[var(--hp-border-strong)] px-3 text-xs font-medium"
                          >
                            {expanded ? 'Hide 15 Answers' : 'Inspect 15 Answers'}
                          </button>
                        </div>

                        {expanded && (
                          <div className="grid grid-cols-1 gap-2 border-t border-[var(--hp-border)] pt-3 sm:grid-cols-2">
                            {app.answers.map((ans) => (
                              <div key={ans.questionNumber} className="rounded-lg border border-[var(--hp-border)] bg-[var(--hp-surface)] p-2.5 text-xs">
                                <div className="font-semibold text-[var(--hp-text)]">Q{ans.questionNumber}: {ans.question}</div>
                                <div className="mt-1 text-[var(--hp-muted)]">{ans.answer}</div>
                              </div>
                            ))}
                          </div>
                        )}

                        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 border-t border-[var(--hp-border)] pt-3">
                          <input
                            type="text"
                            placeholder="Internal staff reviewer note..."
                            value={staffAppNotes[app.id] || ''}
                            onChange={(e) => setStaffAppNotes((p) => ({ ...p, [app.id]: e.target.value }))}
                            className="min-h-[38px] rounded-lg border border-[var(--hp-border)] bg-[var(--hp-surface)] px-3 text-xs"
                          />
                          <input
                            type="text"
                            placeholder="Applicant-visible decision summary (optional)..."
                            value={staffAppSummaries[app.id] || ''}
                            onChange={(e) => setStaffAppSummaries((p) => ({ ...p, [app.id]: e.target.value }))}
                            className="min-h-[38px] rounded-lg border border-[var(--hp-border)] bg-[var(--hp-surface)] px-3 text-xs"
                          />
                        </div>

                        <div className="flex flex-wrap gap-2">
                          <button type="button" onClick={() => void handleReviewStaffApp(app.id)} className="min-h-[34px] rounded-lg border border-[var(--hp-border)] px-3 text-xs font-medium">
                            Add Note
                          </button>
                          <button type="button" onClick={() => void handleReviewStaffApp(app.id, 'Under Review')} className="min-h-[34px] rounded-lg border border-[var(--hp-border)] px-3 text-xs font-medium">
                            Under Review
                          </button>
                          <button type="button" onClick={() => void handleReviewStaffApp(app.id, 'Shortlisted')} className="min-h-[34px] rounded-lg border border-[var(--hp-border)] px-3 text-xs font-medium">
                            Shortlist
                          </button>
                          <button type="button" onClick={() => void handleReviewStaffApp(app.id, 'Accepted')} className="min-h-[34px] rounded-lg bg-emerald-600 px-3 text-xs font-semibold text-white">
                            Accept (No Perms Yet)
                          </button>
                          <button type="button" onClick={() => void handleReviewStaffApp(app.id, 'Declined')} className="min-h-[34px] rounded-lg border border-[var(--hp-danger-border)] bg-[var(--hp-danger-bg)] px-3 text-xs font-semibold text-[var(--hp-danger-text)]">
                            Decline
                          </button>
                        </div>

                        {canGrantStaffPerms && app.status === 'Accepted' && !app.permissionsAssigned && (
                          <div className="rounded-lg border border-[var(--hp-border-strong)] bg-[var(--hp-surface)] p-3 space-y-2.5">
                            <div className="text-xs font-semibold text-[var(--hp-text)]">
                              Separate Explicit Onboarding Step · Assign Staff Permissions
                            </div>
                            <div className="flex flex-wrap items-center gap-3">
                              <div className="w-52">
                                <CustomSelect
                                  value={assignRoles[app.id] || 'triage_junior'}
                                  onChange={(val) => setAssignRoles((p) => ({ ...p, [app.id]: val as PlatformRole }))}
                                  options={[
                                    { value: 'triage_junior', label: 'Junior Triage' },
                                    { value: 'triage_member', label: 'Triage Team' },
                                    { value: 'support', label: 'Community Support' },
                                    { value: 'moderator', label: 'Community Moderator' },
                                  ]}
                                />
                              </div>
                              {app.requiresAdultOversight && (assignRoles[app.id] || 'triage_junior') === 'moderator' && (
                                <label className="flex items-center gap-2 text-xs text-[var(--hp-warn-text)]">
                                  <input
                                    type="checkbox"
                                    checked={Boolean(assignOversight[app.id])}
                                    onChange={(e) => setAssignOversight((p) => ({ ...p, [app.id]: e.target.checked }))}
                                    className="h-4 w-4 accent-[var(--hp-brand)]"
                                  />
                                  Confirm Adult Supervisor Oversight (16–17)
                                </label>
                              )}
                              <button
                                type="button"
                                onClick={() => void handleAssignStaffPermissions(app.id)}
                                className="min-h-[38px] rounded-lg bg-[var(--hp-brand)] px-4 text-xs font-semibold text-white hover:opacity-90"
                              >
                                Assign Permissions
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* ENFORCEMENT & APPEALS */}
          {tab === 'enforcement' && (data.permissions.canModerate || data.permissions.isFounder) && (
            <div className="space-y-5">
              <form onSubmit={handleIssueEnforcement} className="rounded-xl border border-[var(--hp-border)] bg-[var(--hp-surface)] p-5 space-y-4">
                <h2 className="text-sm font-semibold">Issue Policy-Grounded Enforcement Action</h2>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <input
                    type="text"
                    required
                    value={enfTargetUser}
                    onChange={(e) => setEnfTargetUser(e.target.value)}
                    placeholder="Target @username or userId"
                    className="min-h-[42px] rounded-lg border border-[var(--hp-border)] bg-[var(--hp-bg)] px-3 text-xs"
                  />
                  <CustomSelect
                    value={enfActionType}
                    onChange={(val) => setEnfActionType(val as EnforcementActionType)}
                    options={[
                      { value: 'warning', label: 'Formal Warning' },
                      { value: 'limit', label: 'Temporary Feature Limit' },
                      { value: 'suspension', label: 'Account Suspension' },
                      { value: 'content_removal', label: 'Content Removal' },
                    ]}
                  />
                  <input
                    type="number"
                    min={0}
                    max={8760}
                    value={enfDurationHours}
                    onChange={(e) => setEnfDurationHours(Number(e.target.value))}
                    placeholder="Duration hours (0 = indefinite)"
                    className="min-h-[42px] rounded-lg border border-[var(--hp-border)] bg-[var(--hp-bg)] px-3 text-xs"
                  />
                </div>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <input
                    type="text"
                    required
                    value={enfPolicySection}
                    onChange={(e) => setEnfPolicySection(e.target.value)}
                    placeholder="Cited Policy Section"
                    className="min-h-[42px] rounded-lg border border-[var(--hp-border)] bg-[var(--hp-bg)] px-3 text-xs"
                  />
                  <input
                    type="text"
                    required
                    value={enfReason}
                    onChange={(e) => setEnfReason(e.target.value)}
                    placeholder="User-facing policy reason (min 6 chars)"
                    className="min-h-[42px] rounded-lg border border-[var(--hp-border)] bg-[var(--hp-bg)] px-3 text-xs"
                  />
                </div>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <input
                    type="text"
                    value={enfEvidence}
                    onChange={(e) => setEnfEvidence(e.target.value)}
                    placeholder="Evidence reference / timestamp"
                    className="min-h-[42px] rounded-lg border border-[var(--hp-border)] bg-[var(--hp-bg)] px-3 text-xs"
                  />
                  <input
                    type="text"
                    value={enfInternalNote}
                    onChange={(e) => setEnfInternalNote(e.target.value)}
                    placeholder="Internal staff case note"
                    className="min-h-[42px] rounded-lg border border-[var(--hp-border)] bg-[var(--hp-bg)] px-3 text-xs"
                  />
                </div>
                <button type="submit" className="min-h-[40px] rounded-lg bg-[var(--hp-accent)] px-5 text-xs font-semibold text-[var(--hp-accent-text)]">
                  Record Enforcement Decision
                </button>
              </form>

              <div className="rounded-xl border border-[var(--hp-border)] bg-[var(--hp-surface)] p-5 space-y-3">
                <h2 className="text-sm font-semibold">Enforcement Log &amp; Independent Appeals Queue</h2>
                {(data.enforcementRecords || []).length === 0 ? (
                  <p className="text-xs text-[var(--hp-muted)]">No enforcement records logged yet.</p>
                ) : (
                  <div className="space-y-3">
                    {(data.enforcementRecords || []).map((rec) => (
                      <div key={rec.id} className="rounded-lg border border-[var(--hp-border)] bg-[var(--hp-bg)] p-4 space-y-2 text-xs">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <strong className="uppercase">{rec.actionType}</strong> on <strong>@{rec.username}</strong> · {rec.policySection}
                          </div>
                          <span className="text-[var(--hp-muted)]">Appeal: <strong>{rec.appealStatus}</strong></span>
                        </div>
                        <p className="text-[var(--hp-muted)]">{rec.reason}</p>
                        {rec.evidenceNote && <p className="text-[var(--hp-muted)]">Evidence: {rec.evidenceNote}</p>}
                        {rec.appealStatus === 'pending' && (
                          <div className="mt-2 rounded-lg border border-[var(--hp-border-strong)] bg-[var(--hp-surface)] p-3 space-y-2">
                            <div><strong className="text-[var(--hp-text)]">User Appeal:</strong> {rec.appealReason}</div>
                            <input
                              type="text"
                              value={appealNotes[rec.id] || ''}
                              onChange={(e) => setAppealNotes((p) => ({ ...p, [rec.id]: e.target.value }))}
                              placeholder="Independent review outcome explanation..."
                              className="w-full min-h-[38px] rounded-lg border border-[var(--hp-border)] bg-[var(--hp-bg)] px-3 text-xs"
                            />
                            <div className="flex gap-2">
                              <button type="button" onClick={() => void handleResolveAppeal(rec.id, 'overturned')} className="min-h-[36px] rounded-lg bg-emerald-600 px-3.5 text-xs font-semibold text-white">
                                Overturn &amp; Restore
                              </button>
                              <button type="button" onClick={() => void handleResolveAppeal(rec.id, 'upheld')} className="min-h-[36px] rounded-lg border border-[var(--hp-border-strong)] px-3.5 text-xs font-semibold">
                                Uphold Decision
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* SEARCH SAFETY */}
          {tab === 'searchSafety' && data.searchSafety && (
            <div className="space-y-5">
              <div className="rounded-xl border border-[var(--hp-border)] bg-[var(--hp-surface)] p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-sm font-semibold">Search Safety Filters &amp; Privacy-Preserving Counters</h2>
                    <p className="text-xs text-[var(--hp-muted)]">
                      Only aggregate blocked counts are retained; raw search queries of restricted categories are never profiled.
                    </p>
                  </div>
                  <div className="font-mono-nums text-sm font-bold">
                    Total Blocked: {data.searchSafety.stats.totalBlocked}
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <ToggleSwitch
                    checked={data.searchSafety.config.enabled}
                    onChange={(v) => void handleToggleSearchPolicy({ enabled: v })}
                    label="Enable Search Safety Gate"
                    description="Block high-harm queries before any video or user results render"
                  />
                  <ToggleSwitch
                    checked={data.searchSafety.config.allowEducationalContext}
                    onChange={(v) => void handleToggleSearchPolicy({ allowEducationalContext: v })}
                    label="Context-Aware Educational Exceptions"
                    description="Allow documented awareness/recovery/news context searches"
                  />
                  <ToggleSwitch
                    checked={data.searchSafety.config.strictMinorProtection}
                    onChange={(v) => void handleToggleSearchPolicy({ strictMinorProtection: v })}
                    label="Strict Minor Protection Filters"
                    description="Zero-tolerance blocking for exploitation terms"
                  />
                  <ToggleSwitch
                    checked={data.searchSafety.config.blockDoxxingQueries}
                    onChange={(v) => void handleToggleSearchPolicy({ blockDoxxingQueries: v })}
                    label="Block Doxxing & Private PII Searches"
                    description="Prevent targeted address/SSN/dox searches"
                  />
                </div>
              </div>

              <div className="rounded-xl border border-[var(--hp-border)] bg-[var(--hp-surface)] p-5 space-y-3">
                <h2 className="text-sm font-semibold">False-Positive Review Reports ({data.searchSafety.reports.length})</h2>
                {data.searchSafety.reports.length === 0 ? (
                  <p className="text-xs text-[var(--hp-muted)]">No incorrect restriction reports submitted.</p>
                ) : (
                  <div className="space-y-3">
                    {data.searchSafety.reports.map((rep) => (
                      <div key={rep.id} className="rounded-lg border border-[var(--hp-border)] bg-[var(--hp-bg)] p-4 text-xs space-y-2">
                        <div className="flex flex-wrap justify-between gap-2">
                          <span><strong>{rep.maskedQueryPreview}</strong> · Category: {rep.queryCategory}</span>
                          <span className="uppercase text-[var(--hp-muted)]">{rep.status}</span>
                        </div>
                        <p className="text-[var(--hp-muted)]">{rep.userExplanation}</p>
                        {rep.status === 'pending' && (
                          <div className="flex flex-wrap gap-2 pt-1">
                            <input
                              type="text"
                              value={searchReportNotes[rep.id] || ''}
                              onChange={(e) => setSearchReportNotes((p) => ({ ...p, [rep.id]: e.target.value }))}
                              placeholder="Reviewer note..."
                              className="flex-1 min-h-[36px] rounded-lg border border-[var(--hp-border)] bg-[var(--hp-surface)] px-3 text-xs"
                            />
                            <button type="button" onClick={() => void handleReviewSearchReport(rep.id, 'reviewed_adjusted')} className="min-h-[36px] rounded-lg bg-emerald-600 px-3 font-semibold text-white">
                              Adjust Filter
                            </button>
                            <button type="button" onClick={() => void handleReviewSearchReport(rep.id, 'reviewed_upheld')} className="min-h-[36px] rounded-lg border border-[var(--hp-border-strong)] px-3 font-semibold">
                              Uphold Block
                            </button>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* REGIONAL COMPLIANCE */}
          {tab === 'region' && data.regionCompliance && (
            <div className="space-y-5">
              <form onSubmit={handleSaveRegionPolicy} className="rounded-xl border border-[var(--hp-border)] bg-[var(--hp-surface)] p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-sm font-semibold">Country-Based Compliance &amp; Feature Gates</h2>
                    <p className="text-xs text-[var(--hp-muted)]">
                      Only legal-review approved active rules take effect. Raw IP addresses are never stored.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handlePreviewRegion(regCountry)}
                    className="min-h-[36px] rounded-lg border border-[var(--hp-border-strong)] px-3 text-xs font-medium"
                  >
                    Preview Region View ({regCountry})
                  </button>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <CustomSelect
                    label="Country"
                    value={regCountry}
                    onChange={setRegCountry}
                    options={data.regionCompliance.supportedCountries.map((c) => ({
                      value: c.code,
                      label: `${c.name} (${c.code})`,
                    }))}
                  />
                  <input
                    type="text"
                    value={regReason}
                    onChange={(e) => setRegReason(e.target.value)}
                    placeholder="Public regional notice reason..."
                    className="self-end min-h-[44px] rounded-lg border border-[var(--hp-border)] bg-[var(--hp-bg)] px-3 text-xs"
                  />
                </div>

                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {(Object.entries(data.regionCompliance.featureLabels) as Array<[RegionFeatureKey, string]>).map(([fKey, label]) => (
                    <label key={fKey} className="flex items-center gap-2 rounded-lg border border-[var(--hp-border)] bg-[var(--hp-bg)] px-3 py-2 text-xs">
                      <input
                        type="checkbox"
                        checked={regFeatures.includes(fKey)}
                        onChange={(e) =>
                          setRegFeatures((prev) =>
                            e.target.checked ? [...prev, fKey] : prev.filter((x) => x !== fKey),
                          )
                        }
                        className="h-4 w-4 accent-[var(--hp-brand)]"
                      />
                      <span>Restrict: {label}</span>
                    </label>
                  ))}
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <ToggleSwitch
                    checked={regEnabled}
                    onChange={setRegEnabled}
                    label="Policy Enabled"
                    description="Activate feature restrictions for this country"
                  />
                  <ToggleSwitch
                    checked={regLegalApproved}
                    onChange={setRegLegalApproved}
                    label="Legal Review Approved"
                    description="Required before restrictions go live to users"
                  />
                </div>

                <input
                  type="text"
                  value={regLegalNote}
                  onChange={(e) => setRegLegalNote(e.target.value)}
                  placeholder="Legal sign-off / regulation reference..."
                  className="w-full min-h-[40px] rounded-lg border border-[var(--hp-border)] bg-[var(--hp-bg)] px-3 text-xs"
                />

                <button type="submit" className="min-h-[42px] rounded-lg bg-[var(--hp-accent)] px-5 text-xs font-semibold text-[var(--hp-accent-text)]">
                  Save Regional Policy
                </button>

                {regPreviewResult && (
                  <div className="rounded-lg border border-[var(--hp-border-strong)] bg-[var(--hp-bg)] p-3 text-xs">
                    <strong>Preview for {regPreviewResult.countryName} ({regPreviewResult.countryCode}):</strong>{' '}
                    {regPreviewResult.activeRestrictions.length === 0
                      ? 'All features available (no active legal restrictions).'
                      : regPreviewResult.activeRestrictions.map((r) => `${r.feature}: ${r.reason}`).join(' | ')}
                  </div>
                )}
              </form>

              <div className="rounded-xl border border-[var(--hp-border)] bg-[var(--hp-surface)] p-5 space-y-2 text-xs">
                <h3 className="text-sm font-semibold">Recent Region Correction Requests ({data.regionCompliance.corrections.length})</h3>
                {data.regionCompliance.corrections.slice(0, 12).map((c) => (
                  <div key={c.id} className="flex flex-wrap justify-between gap-2 rounded-lg border border-[var(--hp-border)] bg-[var(--hp-bg)] px-3 py-2">
                    <span>Detected {c.detectedCountry} → Requested <strong>{c.requestedCountry}</strong> ({c.reason})</span>
                    <span className="font-mono-nums text-[var(--hp-muted)]">{new Date(c.createdAt).toLocaleString()}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* CATALOG INDEXER */}
          {tab === 'indexer' && data.indexer && (
            <div className="rounded-xl border border-[var(--hp-border)] bg-[var(--hp-surface)] p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-sm font-semibold">HopPic Discovery Catalog Indexer</h2>
                  <p className="text-xs text-[var(--hp-muted)]">
                    Normalizes video topics, language tags, duplicate fingerprints, and broken external embed availability.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void handleRunIndexer()}
                  className="min-h-[40px] rounded-lg bg-[var(--hp-brand)] px-4 text-xs font-semibold text-white hover:opacity-90"
                >
                  Run Catalog Indexer Now
                </button>
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 text-xs">
                <div className="rounded-lg border border-[var(--hp-border)] bg-[var(--hp-bg)] p-3">
                  <div className="text-[var(--hp-muted)]">Total Indexed Videos</div>
                  <div className="mt-1 font-mono-nums text-lg font-bold">{data.indexer.totalIndexedCount}</div>
                </div>
                <div className="rounded-lg border border-[var(--hp-border)] bg-[var(--hp-bg)] p-3">
                  <div className="text-[var(--hp-muted)]">Broken Embeds Flagged</div>
                  <div className="mt-1 font-mono-nums text-lg font-bold">{data.indexer.brokenEmbedsCount}</div>
                </div>
                <div className="rounded-lg border border-[var(--hp-border)] bg-[var(--hp-bg)] p-3">
                  <div className="text-[var(--hp-muted)]">Deleted Flagged</div>
                  <div className="mt-1 font-mono-nums text-lg font-bold">{data.indexer.deletedFlaggedCount}</div>
                </div>
              </div>
              <div className="space-y-2 text-xs">
                    {data.indexer.runs.map((run) => (
                  <div key={run.id} className="flex flex-wrap justify-between gap-2 rounded-lg border border-[var(--hp-border)] bg-[var(--hp-bg)] px-3 py-2">
                    <span>
                      Scanned <strong>{run.checkedCount}</strong> · Enriched {run.updatedMetadataCount} · Duplicates {run.duplicatesFlaggedCount} · Broken {run.brokenEmbedsFlaggedCount}
                    </span>
                    <span className="font-mono-nums text-[var(--hp-muted)]">by @{run.actorUsername} · {new Date(run.createdAt).toLocaleString()}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* PROMOTE & ADS MODERATION */}
          {tab === 'promote' && data.promoteQueue && (
            <div className="space-y-5">
              <div className="rounded-xl border border-[var(--hp-border)] bg-[var(--hp-surface)] p-5 space-y-3">
                <h2 className="text-sm font-semibold">HopPic Promote Campaign Moderation ({data.promoteQueue.campaigns.length})</h2>
                {data.promoteQueue.campaigns.length === 0 ? (
                  <p className="text-xs text-[var(--hp-muted)]">No promotion campaigns created yet.</p>
                ) : (
                  <div className="space-y-3">
                    {data.promoteQueue.campaigns.map((camp) => (
                      <div key={camp.id} className="rounded-lg border border-[var(--hp-border)] bg-[var(--hp-bg)] p-4 text-xs space-y-2">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <strong className="text-sm">{camp.promotionTitle}</strong> · @{camp.creatorUsername} · {camp.contentCategory} ({camp.targetRegions.join(', ')})
                          </div>
                          <span className="rounded border border-[var(--hp-border)] px-2 py-0.5 font-semibold">{camp.status}</span>
                        </div>
                        <div className="text-[var(--hp-muted)] font-mono-nums">
                          Payment Verified: {camp.paymentVerified ? 'Yes' : 'No'} · Impressions: {camp.impressionsCount} · Views: {camp.qualifiedViewsCount} · Budget: ${(camp.budgetUsdCents / 100).toFixed(2)}
                        </div>
                        <div className="flex flex-wrap gap-2 pt-1">
                          <input
                            type="text"
                            value={promoteNotes[camp.id] || ''}
                            onChange={(e) => setPromoteNotes((p) => ({ ...p, [camp.id]: e.target.value }))}
                            placeholder="Moderation note..."
                            className="flex-1 min-h-[36px] rounded-lg border border-[var(--hp-border)] bg-[var(--hp-surface)] px-3 text-xs"
                          />
                          <button type="button" onClick={() => void handleReviewPromote(camp.id, 'Active')} className="min-h-[36px] rounded-lg bg-emerald-600 px-3 font-semibold text-white">
                            Approve Active
                          </button>
                          <button type="button" onClick={() => void handleReviewPromote(camp.id, 'Paused')} className="min-h-[36px] rounded-lg border border-[var(--hp-border)] px-3 font-semibold">
                            Pause
                          </button>
                          <button type="button" onClick={() => void handleReviewPromote(camp.id, 'Rejected')} className="min-h-[36px] rounded-lg border border-[var(--hp-danger-border)] bg-[var(--hp-danger-bg)] px-3 font-semibold text-[var(--hp-danger-text)]">
                            Reject
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {data.promoteQueue.adReports.length > 0 && (
                <div className="rounded-xl border border-[var(--hp-border)] bg-[var(--hp-surface)] p-5 space-y-2 text-xs">
                  <h3 className="text-sm font-semibold">Sponsored Ad Reports ({data.promoteQueue.adReports.length})</h3>
                  {data.promoteQueue.adReports.map((rep) => (
                    <div key={rep.id} className="rounded-lg border border-[var(--hp-border)] bg-[var(--hp-bg)] px-3 py-2">
                      <strong>{rep.reason}</strong> by @{rep.reporterUsername} {rep.details ? `— ${rep.details}` : ''}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {tab === 'viral' && data.permissions.canPushViral && (
            <div className="rounded-xl border border-[var(--hp-border)] bg-[var(--hp-surface)] p-5 space-y-3">
              <div>
                <h2 className="flex items-center gap-2 text-sm font-semibold">
                  <Flame className="h-4 w-4 text-amber-400" />
                  Viral Spotlight Push (Every Viewer Sees Once)
                </h2>
                <p className="mt-1 text-xs text-[var(--hp-muted)]">
                  Pushing a video puts it at the top of everyone&apos;s For You feed exactly once per viewer until they watch it.
                </p>
              </div>
              <div className="space-y-2.5">
                {data.topVideos.map((v) => (
                  <div
                    key={v.id}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[var(--hp-border)] bg-[var(--hp-bg)] p-3"
                  >
                    <div className="min-w-0 flex-1">
                      <button
                        type="button"
                        onClick={() => onOpenVideoInFeed(v.id)}
                        className="text-left text-sm font-semibold text-[var(--hp-text)] hover:underline"
                      >
                        {v.title}
                      </button>
                      <div className="mt-0.5 text-xs text-[var(--hp-muted)] font-mono-nums">
                        @{v.creatorUsername} · {v.viewsCount} views · {v.likesCount} likes · ♪ {v.soundTitle}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleToggleViral(v.id, Boolean(v.viralBoostActive))}
                      className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-lg px-3.5 text-xs font-semibold ${
                        v.viralBoostActive
                          ? 'border border-amber-500/50 bg-amber-500/20 text-amber-200'
                          : 'bg-[var(--hp-accent)] text-[var(--hp-accent-text)]'
                      }`}
                    >
                      <Sparkles className="h-3.5 w-3.5" />
                      <span>{v.viralBoostActive ? 'Viral Active · Clear' : 'Make Viral (Once)'}</span>
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {tab === 'age' && data.permissions.canReviewAgeVerification && (
            <div className="rounded-xl border border-[var(--hp-border)] bg-[var(--hp-surface)] p-5 space-y-4">
              <div className="rounded-lg border border-[var(--hp-border-strong)] bg-[var(--hp-bg)] p-3.5 text-xs text-[var(--hp-muted)]">
                <strong className="text-[var(--hp-text)]">Human-Only 18+ Privacy Policy:</strong> No AI processes these images,
                nothing is shared or sold, and both photos are permanently purged immediately after your decision.
              </div>
              {data.ageVerifications.filter((a) => a.status === 'pending').length === 0 ? (
                <p className="text-xs text-[var(--hp-muted)]">No pending 18+ Selfie &amp; ID reviews right now.</p>
              ) : (
                <div className="space-y-4">
                  {data.ageVerifications
                    .filter((a) => a.status === 'pending')
                    .map((sub) => (
                      <div
                        key={sub.id}
                        className="rounded-lg border border-[var(--hp-border)] bg-[var(--hp-bg)] p-4 space-y-3"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="text-sm font-semibold">
                            {sub.displayName} (@{sub.username})
                          </div>
                          <span className="text-xs text-[var(--hp-muted)]">
                            Submitted {new Date(sub.createdAt).toLocaleString()}
                          </span>
                        </div>
                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                          <div>
                            <div className="mb-1 text-[11px] font-medium text-[var(--hp-muted)]">Live / Uploaded Selfie</div>
                            {sub.selfieDataUrl ? (
                              <img src={sub.selfieDataUrl} alt="Applicant selfie" className="h-44 w-full rounded-lg object-cover border border-[var(--hp-border)]" />
                            ) : null}
                          </div>
                          <div>
                            <div className="mb-1 text-[11px] font-medium text-[var(--hp-muted)]">Government / Photo ID</div>
                            {sub.idDocumentDataUrl ? (
                              <img src={sub.idDocumentDataUrl} alt="Applicant ID document" className="h-44 w-full rounded-lg object-cover border border-[var(--hp-border)]" />
                            ) : null}
                          </div>
                        </div>
                        <div className="flex flex-wrap gap-2">
                          <button
                            type="button"
                            onClick={() => void handleReviewAge(sub.id, 'approved')}
                            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-emerald-600 px-4 text-xs font-semibold text-white"
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            Approve 18+ &amp; Purge Photos
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleReviewAge(sub.id, 'declined')}
                            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-[var(--hp-danger-border)] bg-[var(--hp-danger-bg)] px-4 text-xs font-semibold text-[var(--hp-danger-text)]"
                          >
                            <XCircle className="h-3.5 w-3.5" />
                            Decline &amp; Purge Photos
                          </button>
                        </div>
                      </div>
                    ))}
                </div>
              )}
            </div>
          )}

          {tab === 'teams' && (
            <div className="rounded-xl border border-[var(--hp-border)] bg-[var(--hp-surface)] p-5 space-y-4">
              <h2 className="text-sm font-semibold">10-Question Team Applications</h2>
              {data.teamApplications.length === 0 ? (
                <p className="text-xs text-[var(--hp-muted)]">No team applications submitted yet.</p>
              ) : (
                <div className="space-y-3">
                  {data.teamApplications.map((app) => {
                    const expanded = expandedTeamAppId === app.id;
                    return (
                      <div key={app.id} className="rounded-lg border border-[var(--hp-border)] bg-[var(--hp-bg)] p-4 space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <div className="text-sm font-semibold">
                              @{app.username} → {TEAM_CATALOG[app.teamId]?.name || app.teamId}
                            </div>
                            <div className="text-xs text-[var(--hp-muted)]">
                              Status: <strong className="text-[var(--hp-text)]">{app.status}</strong> · Submitted{' '}
                              {new Date(app.createdAt).toLocaleDateString()}
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => setExpandedTeamAppId(expanded ? null : app.id)}
                            className="min-h-[34px] rounded-lg border border-[var(--hp-border)] px-3 text-xs font-semibold"
                          >
                            {expanded ? 'Hide 10 Answers' : 'Inspect 10 Answers'}
                          </button>
                        </div>

                        {expanded && (
                          <div className="space-y-2 border-t border-[var(--hp-border)] pt-3">
                            {app.answers.map((qa, idx) => (
                              <div key={idx} className="rounded-md border border-[var(--hp-border)] bg-[var(--hp-surface)] p-2.5 text-xs">
                                <div className="font-semibold text-[var(--hp-text)]">
                                  Q{idx + 1}: {qa.question}
                                </div>
                                <div className="mt-1 text-[var(--hp-muted)]">{qa.answer}</div>
                              </div>
                            ))}
                          </div>
                        )}

                        {app.status === 'pending' && (
                          <div className="flex flex-wrap gap-2">
                            <button
                              type="button"
                              onClick={() => void handleReviewTeam(app.id, 'approved')}
                              className="min-h-[36px] rounded-lg bg-emerald-600 px-4 text-xs font-semibold text-white"
                            >
                              Approve &amp; Grant Team Permissions
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleReviewTeam(app.id, 'declined')}
                              className="min-h-[36px] rounded-lg border border-[var(--hp-danger-border)] bg-[var(--hp-danger-bg)] px-4 text-xs font-semibold text-[var(--hp-danger-text)]"
                            >
                              Decline
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {tab === 'reports' && data.permissions.canTriage && (
            <div className="rounded-xl border border-[var(--hp-border)] bg-[var(--hp-surface)] p-5 space-y-3">
              <h2 className="text-sm font-semibold">Safety &amp; Report Queue</h2>
              {data.reports.length === 0 ? (
                <p className="text-xs text-[var(--hp-muted)]">All caught up! No safety reports in your queue.</p>
              ) : (
                <div className="space-y-3">
                  {data.reports.map((rep) => (
                    <div key={rep.id} className="rounded-lg border border-[var(--hp-border)] bg-[var(--hp-bg)] p-4 space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="text-xs font-semibold">
                          [{rep.category}] {rep.targetLabel} — {rep.reason}
                        </div>
                        <span className="text-[11px] text-[var(--hp-muted)]">{rep.status}</span>
                      </div>
                      {rep.details && <p className="text-xs text-[var(--hp-muted)]">{rep.details}</p>}
                      <div className="flex flex-wrap items-center gap-2 pt-1">
                        <div className="w-56">
                          <CustomSelect
                            value={reportStatuses[rep.id] || rep.status}
                            onChange={(val) =>
                              setReportStatuses((prev) => ({
                                ...prev,
                                [rep.id]: val as SafetyReportRecord['status'],
                              }))
                            }
                            options={[
                              { value: 'Under Triage Review', label: 'Under Triage Review' },
                              { value: 'Escalated to Moderation', label: 'Escalated to Moderation' },
                              { value: 'Request more info', label: 'Request more info' },
                              ...(data.permissions.canModerate
                                ? [{ value: 'Decision Made', label: 'Decision Made' }]
                                : []),
                              { value: 'Closed', label: 'Closed' },
                            ]}
                          />
                        </div>
                        <button
                          type="button"
                          onClick={() => void handleUpdateReport(rep.id)}
                          className="min-h-[38px] rounded-lg bg-[var(--hp-accent)] px-4 text-xs font-semibold text-[var(--hp-accent-text)]"
                        >
                          Save Decision
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {tab === 'creators' && data.permissions.canReviewCreator && (
            <div className="rounded-xl border border-[var(--hp-border)] bg-[var(--hp-surface)] p-5 space-y-3">
              <h2 className="text-sm font-semibold">Creator Beta Applications</h2>
              {data.creatorApplications.length === 0 ? (
                <p className="text-xs text-[var(--hp-muted)]">No creator applications submitted yet.</p>
              ) : (
                <div className="space-y-3">
                  {data.creatorApplications.map((app) => (
                    <div key={app.id} className="rounded-lg border border-[var(--hp-border)] bg-[var(--hp-bg)] p-4 space-y-2">
                      <div className="flex items-center justify-between text-sm font-semibold">
                        <span>{app.displayName} (@{app.username})</span>
                        <span className="text-xs text-[var(--hp-muted)]">{app.status}</span>
                      </div>
                      <p className="text-xs text-[var(--hp-muted)]">Focus: {app.contentFocus} — {app.portfolioNote}</p>
                      {app.status === 'pending' && (
                        <div className="flex gap-2">
                          <button
                            type="button"
                            onClick={() => void handleReviewCreator(app.id, 'approved')}
                            className="min-h-[34px] rounded-lg bg-emerald-600 px-3 text-xs font-semibold text-white"
                          >
                            Approve Creator Beta
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleReviewCreator(app.id, 'revoked')}
                            className="min-h-[34px] rounded-lg border border-[var(--hp-danger-border)] bg-[var(--hp-danger-bg)] px-3 text-xs font-semibold text-[var(--hp-danger-text)]"
                          >
                            Revoke
                          </button>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {tab === 'shield' && (data.permissions.isFounder || data.permissions.canManageEngineering) && (
            <div className="rounded-xl border border-[var(--hp-border)] bg-[var(--hp-surface)] p-5 space-y-4">
              <h2 className="flex items-center gap-2 text-sm font-semibold">
                <Database className="h-4 w-4 text-[var(--hp-brand)]" />
                HopPic Shield &amp; Storage Operations
              </h2>
              {data.storageCentre && (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 text-xs">
                  <div className="rounded-lg border border-[var(--hp-border)] bg-[var(--hp-bg)] p-3">
                    <div className="text-[var(--hp-muted)]">Pool Storage Used</div>
                    <div className="mt-1 font-mono-nums text-base font-bold">
                      {formatBytesLabel(data.storageCentre.poolUsedBytes)}
                    </div>
                  </div>
                  <div className="rounded-lg border border-[var(--hp-border)] bg-[var(--hp-bg)] p-3">
                    <div className="text-[var(--hp-muted)]">Pool Quota</div>
                    <div className="mt-1 font-mono-nums text-base font-bold">
                      {formatBytesLabel(data.storageCentre.poolQuotaBytes)}
                    </div>
                  </div>
                  <div className="rounded-lg border border-[var(--hp-border)] bg-[var(--hp-bg)] p-3">
                    <div className="text-[var(--hp-muted)]">Tracked Media Assets</div>
                    <div className="mt-1 font-mono-nums text-base font-bold">
                      {data.storageCentre.assetsCount}
                    </div>
                  </div>
                </div>
              )}
              {data.permissions.isFounder && (
                <div className="space-y-3 border-t border-[var(--hp-border)] pt-3">
                  <ToggleSwitch
                    checked={Boolean(data.config.maintenanceMode)}
                    onChange={(v) => void handleToggleMaintenance(v)}
                    label="Platform Maintenance Mode (HopPic Shield)"
                    description="Display maintenance notice banner across all sessions."
                  />
                  <button
                    type="button"
                    onClick={() => void handleExportBackup()}
                    className="inline-flex min-h-[38px] items-center gap-2 rounded-lg border border-[var(--hp-border-strong)] bg-[var(--hp-bg)] px-4 text-xs font-semibold"
                  >
                    <Download className="h-4 w-4" />
                    Export Sanitized Platform Backup
                  </button>
                </div>
              )}
            </div>
          )}
        </>
      ) : null}
    </div>
  );
};
