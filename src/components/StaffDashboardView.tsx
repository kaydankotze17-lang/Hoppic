import React, { useEffect, useState } from 'react';
import {
  Activity,
  Award,
  CheckCircle2,
  Database,
  Download,
  Flame,
  HardDrive,
  Loader2,
  RefreshCw,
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
  AgeVerificationSubmission,
  AuditLogRecord,
  CreatorApplicationRecord,
  PlatformConfigState,
  PrivateAccountDetails,
  PublicUserSummary,
  SafetyReportRecord,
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
  };
  stats: StaffDashboardStats;
  config: PlatformConfigState;
  reports: SafetyReportRecord[];
  creatorApplications: CreatorApplicationRecord[];
  teamApplications: TeamApplicationRecord[];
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
  const [tab, setTab] = useState<'overview' | 'viral' | 'age' | 'teams' | 'reports' | 'creators' | 'shield'>('overview');
  const [expandedTeamAppId, setExpandedTeamAppId] = useState<string | null>(null);
  const [reportStatuses, setReportStatuses] = useState<Record<string, SafetyReportRecord['status']>>({});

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
          {/* 4 Required Live KPI Cards */}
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
              className={`min-h-[36px] shrink-0 rounded-lg px-3.5 text-xs font-semibold ${
                tab === 'overview' ? 'bg-[var(--hp-accent)] text-[var(--hp-accent-text)]' : 'text-[var(--hp-muted)]'
              }`}
            >
              Audit &amp; Queue Summary
            </button>
            {data.permissions.canPushViral && (
              <button
                type="button"
                onClick={() => setTab('viral')}
                className={`inline-flex min-h-[36px] shrink-0 items-center gap-1.5 rounded-lg px-3.5 text-xs font-semibold ${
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
                className={`inline-flex min-h-[36px] shrink-0 items-center gap-1.5 rounded-lg px-3.5 text-xs font-semibold ${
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
                className={`inline-flex min-h-[36px] shrink-0 items-center gap-1.5 rounded-lg px-3.5 text-xs font-semibold ${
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
                className={`min-h-[36px] shrink-0 rounded-lg px-3.5 text-xs font-semibold ${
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
                className={`min-h-[36px] shrink-0 rounded-lg px-3.5 text-xs font-semibold ${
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
                className={`min-h-[36px] shrink-0 rounded-lg px-3.5 text-xs font-semibold ${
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
