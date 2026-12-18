import React, { useEffect, useState } from 'react';
import {
  Award,
  Check,
  Download,
  Flame,
  HardDrive,
  Lock,
  RefreshCw,
  Shield,
  ShieldAlert,
  ShieldCheck,
  X,
} from 'lucide-react';
import { apiRequest } from '../lib/api';
import { formatRoleLabel } from '../lib/themes';
import {
  canManageFounderPromos,
  canPerformModerationEnforcement,
  canRoleSetReportStatus,
  isStaffOrFounder,
  REPORT_STATUS_WORKFLOW,
} from '../shared/security';
import type {
  AccountState,
  AccountStorageInsights,
  AuditLogRecord,
  BadgeCategory,
  CleanupJobRecord,
  CreatorApplicationRecord,
  DeletionJobRecord,
  HypePromoCodeRecord,
  PlatformConfigState,
  PlatformRole,
  PrivateAccountDetails,
  PublicUserSummary,
  ReportCategory,
  ReportStatus,
  ReportTargetType,
  SafetyReportRecord,
  TeamId,
} from '../shared/types';
import { CustomSelect } from './ui/CustomSelect';
import { ToggleSwitch } from './ui/ToggleSwitch';

interface SafetyAndAdminModalProps {
  isOpen: boolean;
  initialTab: 'safety' | 'admin' | 'guidelines';
  initialReportTarget?: {
    targetType: ReportTargetType;
    targetId: string;
    targetLabel: string;
    timestampSec?: number;
  } | null;
  currentUser: PrivateAccountDetails | null;
  onClose: () => void;
  onRequireAuth: () => void;
  onConfigUpdated?: (config: PlatformConfigState) => void;
}

interface StorageCentrePayload {
  poolUsedBytes: number;
  poolQuotaBytes: number;
  assetsCount: number;
  cleanupJobs: CleanupJobRecord[];
  deletionJobs: DeletionJobRecord[];
  accountUsage: Array<AccountStorageInsights & { userId: string; username: string }>;
}

const ALL_TEAMS: Array<{ id: TeamId; label: string }> = [
  { id: 'trust_safety', label: 'Trust & Safety' },
  { id: 'report_triage', label: 'Report Triage' },
  { id: 'moderation', label: 'Moderation' },
  { id: 'support', label: 'Support' },
  { id: 'creator_relations', label: 'Creator Relations' },
  { id: 'engineering', label: 'Engineering' },
  { id: 'community', label: 'Community' },
];

export const SafetyAndAdminModal: React.FC<SafetyAndAdminModalProps> = ({
  isOpen,
  initialTab,
  initialReportTarget,
  currentUser,
  onClose,
  onRequireAuth,
  onConfigUpdated,
}) => {
  const [tab, setTab] = useState<'safety' | 'admin' | 'guidelines'>(initialTab);

  // Safety Centre
  const [myReports, setMyReports] = useState<SafetyReportRecord[]>([]);
  const [reportTargetType, setReportTargetType] = useState<ReportTargetType>('video');
  const [reportTargetId, setReportTargetId] = useState('');
  const [reportTargetLabel, setReportTargetLabel] = useState('');
  const [reportCategory, setReportCategory] = useState<ReportCategory>('harassment');
  const [reportReason, setReportReason] = useState('');
  const [reportDetails, setReportDetails] = useState('');
  const [reportEvidence, setReportEvidence] = useState('');
  const [reportBlockMute, setReportBlockMute] = useState<'none' | 'mute' | 'block'>('none');
  const [reportAdultSensitive, setReportAdultSensitive] = useState(false);
  const [reportMsg, setReportMsg] = useState<string | null>(null);
  const [reportError, setReportError] = useState<string | null>(null);
  const [appealDrafts, setAppealDrafts] = useState<Record<string, string>>({});

  // Admin, Triage & Founder Console
  const [adminError, setAdminError] = useState<string | null>(null);
  const [adminStatusMsg, setAdminStatusMsg] = useState<string | null>(null);
  const [adminReports, setAdminReports] = useState<SafetyReportRecord[]>([]);
  const [applications, setApplications] = useState<CreatorApplicationRecord[]>([]);
  const [users, setUsers] = useState<PublicUserSummary[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogRecord[]>([]);
  const [config, setConfig] = useState<PlatformConfigState | null>(null);
  const [founderPromos, setFounderPromos] = useState<HypePromoCodeRecord[] | null>(null);
  const [storageCentre, setStorageCentre] = useState<StorageCentrePayload | null>(null);
  const [newPromoCode, setNewPromoCode] = useState('');
  const [newPromoAmount, setNewPromoAmount] = useState(5);
  const [internalNoteDrafts, setInternalNoteDrafts] = useState<Record<string, string>>({});

  // Founder Governance (Badges, Quotas, Shield)
  const [badgeTargetUserId, setBadgeTargetUserId] = useState('');
  const [badgeLabel, setBadgeLabel] = useState('');
  const [badgeCategory, setBadgeCategory] = useState<BadgeCategory>('achievement');
  const [quotaEditsMb, setQuotaEditsMb] = useState<Record<string, string>>({});
  const [maintenanceMessageDraft, setMaintenanceMessageDraft] = useState('');
  const [rollbackNoteDraft, setRollbackNoteDraft] = useState('');

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab, isOpen]);

  useEffect(() => {
    if (initialReportTarget) {
      setReportTargetType(initialReportTarget.targetType);
      setReportTargetId(initialReportTarget.targetId);
      setReportTargetLabel(initialReportTarget.targetLabel);
    }
  }, [initialReportTarget]);

  async function loadTabData() {
    if (!isOpen) return;
    if (tab === 'safety' && currentUser) {
      const res = await apiRequest<{ reports: SafetyReportRecord[] }>('/api/safety/reports');
      setMyReports(res.reports);
    } else if (tab === 'admin' && currentUser && isStaffOrFounder(currentUser.role)) {
      try {
        setAdminError(null);
        const res = await apiRequest<{
          reports: SafetyReportRecord[];
          creatorApplications: CreatorApplicationRecord[];
          users: PublicUserSummary[];
          auditLogs: AuditLogRecord[];
          config: PlatformConfigState;
          founderPromos: HypePromoCodeRecord[] | null;
          storageCentre: StorageCentrePayload | null;
        }>('/api/admin/overview');
        setAdminReports(res.reports);
        setApplications(res.creatorApplications);
        setUsers(res.users);
        setAuditLogs(res.auditLogs);
        setConfig(res.config);
        setMaintenanceMessageDraft(res.config.maintenanceMessage || '');
        setFounderPromos(res.founderPromos);
        setStorageCentre(res.storageCentre);
        if (!badgeTargetUserId && res.users.length > 0) {
          setBadgeTargetUserId(res.users[0].id);
        }
      } catch (err) {
        setAdminError(err instanceof Error ? err.message : 'Access denied.');
      }
    }
  }

  useEffect(() => {
    loadTabData();
  }, [isOpen, tab, currentUser?.id]);

  if (!isOpen) return null;

  async function handleSubmitReport(e: React.FormEvent) {
    e.preventDefault();
    if (!currentUser) {
      onRequireAuth();
      return;
    }
    setReportMsg(null);
    setReportError(null);
    try {
      await apiRequest('/api/safety/reports', {
        method: 'POST',
        body: JSON.stringify({
          targetType: reportTargetType,
          targetId: reportTargetId || 'general_item',
          targetLabel: reportTargetLabel || reportTargetId || 'Reported Item',
          category: reportCategory,
          reason: reportReason,
          details: reportDetails,
          evidenceNote: reportEvidence,
          blockOrMuteMode: reportBlockMute,
          videoTimestampSec: initialReportTarget?.timestampSec ?? null,
          isAdultSensitive: reportAdultSensitive,
        }),
      });
      setReportReason('');
      setReportDetails('');
      setReportEvidence('');
      setReportBlockMute('none');
      setReportMsg('Report submitted. Our safety team will review it while keeping your identity private.');
      await loadTabData();
    } catch (err) {
      setReportError(err instanceof Error ? err.message : 'Unable to submit report.');
    }
  }

  async function handleAppealReport(reportId: string) {
    const appealNote = (appealDrafts[reportId] || '').trim();
    if (!appealNote) return;
    setReportError(null);
    try {
      await apiRequest(`/api/safety/reports/${reportId}/appeal`, {
        method: 'POST',
        body: JSON.stringify({ appealNote }),
      });
      setAppealDrafts((prev) => ({ ...prev, [reportId]: '' }));
      setReportMsg('Appeal escalated to an independent Moderator.');
      await loadTabData();
    } catch (err) {
      setReportError(err instanceof Error ? err.message : 'Unable to appeal decision.');
    }
  }

  async function handleReviewApplication(id: string, decision: 'approved' | 'revoked') {
    setAdminError(null);
    try {
      await apiRequest(`/api/admin/creator-applications/${id}/review`, {
        method: 'POST',
        body: JSON.stringify({ decision }),
      });
      await loadTabData();
    } catch (err) {
      setAdminError(err instanceof Error ? err.message : 'Unable to review application.');
    }
  }

  async function handleUpdateReportStatus(id: string, status: ReportStatus) {
    setAdminError(null);
    try {
      await apiRequest(`/api/admin/reports/${id}/update`, {
        method: 'POST',
        body: JSON.stringify({
          status,
          internalNote: (internalNoteDrafts[id] || '').trim() || undefined,
        }),
      });
      setInternalNoteDrafts((prev) => ({ ...prev, [id]: '' }));
      await loadTabData();
    } catch (err) {
      setAdminError(err instanceof Error ? err.message : 'Unable to update report status.');
    }
  }

  async function handleRestrictAccount(userId: string, accountState: AccountState) {
    setAdminError(null);
    try {
      await apiRequest(`/api/admin/users/${userId}/restrict`, {
        method: 'POST',
        body: JSON.stringify({ accountState }),
      });
      await loadTabData();
    } catch (err) {
      setAdminError(err instanceof Error ? err.message : 'Unable to update restriction.');
    }
  }

  async function handleAssignRole(userId: string, role: PlatformRole) {
    setAdminError(null);
    try {
      await apiRequest(`/api/admin/users/${userId}/role`, {
        method: 'POST',
        body: JSON.stringify({ role }),
      });
      setAdminStatusMsg(`Updated role to ${formatRoleLabel(role)} and refreshed active sessions for safety.`);
      await loadTabData();
    } catch (err) {
      setAdminError(err instanceof Error ? err.message : 'Unable to assign role.');
    }
  }

  async function handleToggleUserTeam(u: PublicUserSummary, teamId: TeamId) {
    const hasTeam = u.teams.includes(teamId);
    const nextTeams = hasTeam ? u.teams.filter((t) => t !== teamId) : [...u.teams, teamId];
    setAdminError(null);
    try {
      await apiRequest(`/api/founder/users/${u.id}/governance`, {
        method: 'POST',
        body: JSON.stringify({ teams: nextTeams }),
      });
      await loadTabData();
    } catch (err) {
      setAdminError(err instanceof Error ? err.message : 'Unable to update team assignment.');
    }
  }

  async function handleAwardBadge(e: React.FormEvent) {
    e.preventDefault();
    if (!badgeTargetUserId || !badgeLabel.trim()) return;
    setAdminError(null);
    try {
      await apiRequest(`/api/founder/users/${badgeTargetUserId}/governance`, {
        method: 'POST',
        body: JSON.stringify({
          awardBadge: {
            label: badgeLabel.trim(),
            category: badgeCategory,
            description: 'Verified HopPic badge',
          },
        }),
      });
      setBadgeLabel('');
      setAdminStatusMsg('Badge awarded without changing permission roles.');
      await loadTabData();
    } catch (err) {
      setAdminError(err instanceof Error ? err.message : 'Unable to award badge.');
    }
  }

  async function handleRemoveBadge(userId: string, badgeId: string) {
    setAdminError(null);
    try {
      await apiRequest(`/api/founder/users/${userId}/governance`, {
        method: 'POST',
        body: JSON.stringify({ removeBadgeId: badgeId }),
      });
      await loadTabData();
    } catch (err) {
      setAdminError(err instanceof Error ? err.message : 'Unable to remove badge.');
    }
  }

  async function handleUpdateQuota(userId: string) {
    const quotaMb = Number(quotaEditsMb[userId]);
    if (!Number.isFinite(quotaMb) || quotaMb < 10) {
      setAdminError('Quota must be at least 10 MB.');
      return;
    }
    setAdminError(null);
    try {
      await apiRequest(`/api/founder/users/${userId}/quota`, {
        method: 'POST',
        body: JSON.stringify({ quotaMb }),
      });
      setAdminStatusMsg(`Updated quota to ${quotaMb} MB.`);
      await loadTabData();
    } catch (err) {
      setAdminError(err instanceof Error ? err.message : 'Unable to update quota.');
    }
  }

  async function handleRetryCleanup(jobId: string) {
    setAdminError(null);
    try {
      await apiRequest(`/api/founder/cleanup-jobs/${jobId}/retry`, { method: 'POST' });
      await loadTabData();
    } catch (err) {
      setAdminError(err instanceof Error ? err.message : 'Unable to retry cleanup job.');
    }
  }

  async function handleExecuteDeletion(jobId: string) {
    setAdminError(null);
    try {
      await apiRequest(`/api/admin/deletion-jobs/${jobId}/execute`, { method: 'POST' });
      setAdminStatusMsg('Deletion manifest executed & verified; retained threads scrubbed to "Deleted account".');
      await loadTabData();
    } catch (err) {
      setAdminError(err instanceof Error ? err.message : 'Unable to execute deletion manifest.');
    }
  }

  async function handleUpdateShield(payload: {
    maintenanceMode?: boolean;
    maintenanceMessage?: string;
    disabledFeatures?: Partial<PlatformConfigState['disabledFeatures']>;
    recordRollbackNote?: string;
  }) {
    setAdminError(null);
    try {
      const res = await apiRequest<{ config: PlatformConfigState }>('/api/founder/shield', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      setConfig(res.config);
      onConfigUpdated?.(res.config);
      setAdminStatusMsg('HopPic Shield controls updated.');
    } catch (err) {
      setAdminError(err instanceof Error ? err.message : 'Unable to update HopPic Shield.');
    }
  }

  async function handleExportBackup() {
    setAdminError(null);
    try {
      const data = await apiRequest<Record<string, unknown>>('/api/founder/backup-export');
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `hoppic-backup-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
      setAdminStatusMsg('Sanitized backup manifest exported.');
      await loadTabData();
    } catch (err) {
      setAdminError(err instanceof Error ? err.message : 'Backup export failed.');
    }
  }

  async function handleCreatePromo(e: React.FormEvent) {
    e.preventDefault();
    setAdminError(null);
    try {
      await apiRequest('/api/founder/promos', {
        method: 'POST',
        body: JSON.stringify({ code: newPromoCode, hypeAmount: newPromoAmount, maxRedemptions: 50 }),
      });
      setNewPromoCode('');
      await loadTabData();
    } catch (err) {
      setAdminError(err instanceof Error ? err.message : 'Unable to create promo.');
    }
  }

  const canSeeAdmin = Boolean(currentUser && isStaffOrFounder(currentUser.role));
  const canModerate = Boolean(currentUser && canPerformModerationEnforcement(currentUser.role));
  const isFounder = currentUser?.role === 'founder';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-3 sm:p-5 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="Safety, Admin and Platform Status"
    >
      <div className="flex h-[90dvh] w-full max-w-6xl flex-col overflow-hidden rounded-xl border border-[var(--hp-border)] bg-[var(--hp-surface)] text-[var(--hp-text)] shadow-2xl">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--hp-border)] px-5 py-4">
          <div className="flex flex-wrap items-center gap-1 rounded-lg border border-[var(--hp-border)] bg-[var(--hp-bg)] p-1">
            <button
              type="button"
              onClick={() => setTab('safety')}
              className={`min-h-[36px] rounded-md px-3.5 text-xs font-semibold ${
                tab === 'safety' ? 'bg-[var(--hp-surface-2)] text-[var(--hp-text)]' : 'text-[var(--hp-muted)]'
              }`}
            >
              Safety Centre
            </button>
            {canSeeAdmin && (
              <button
                type="button"
                onClick={() => setTab('admin')}
                className={`min-h-[36px] rounded-md px-3.5 text-xs font-semibold ${
                  tab === 'admin' ? 'bg-[var(--hp-surface-2)] text-[var(--hp-text)]' : 'text-[var(--hp-muted)]'
                }`}
              >
                {isFounder
                  ? 'Founder & Shield Console'
                  : canModerate
                  ? 'Moderation Console'
                  : 'Triage Inbox'}
              </button>
            )}
            <button
              type="button"
              onClick={() => setTab('guidelines')}
              className={`min-h-[36px] rounded-md px-3.5 text-xs font-semibold ${
                tab === 'guidelines' ? 'bg-[var(--hp-surface-2)] text-[var(--hp-text)]' : 'text-[var(--hp-muted)]'
              }`}
            >
              Community Guidelines
            </button>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="flex h-10 w-10 items-center justify-center rounded-lg border border-[var(--hp-border)] text-[var(--hp-muted)] hover:text-[var(--hp-text)]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-6">
          {/* SAFETY CENTRE */}
          {tab === 'safety' && (
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
              <form
                onSubmit={handleSubmitReport}
                className="space-y-3.5 rounded-xl border border-[var(--hp-border)] bg-[var(--hp-bg)] p-5 lg:col-span-5"
              >
                <h2 className="flex items-center gap-2 text-base font-semibold">
                  <ShieldAlert className="h-4 w-4" />
                  Submit Safety Report
                </h2>
                <p className="text-xs text-[var(--hp-muted)]">
                  5-stage lifecycle: Submitted → Under Triage Review → Escalated to Moderation → Decision Made → Closed.
                </p>

                {reportMsg && (
                  <div className="rounded-lg border border-[var(--hp-border-strong)] bg-[var(--hp-surface)] p-3 text-xs">
                    {reportMsg}
                  </div>
                )}
                {reportError && (
                  <div
                    style={{
                      backgroundColor: 'var(--hp-danger-bg)',
                      borderColor: 'var(--hp-danger-border)',
                      color: 'var(--hp-danger-text)',
                    }}
                    className="rounded-lg border p-3 text-xs"
                  >
                    {reportError}
                  </div>
                )}

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label htmlFor="rep-type" className="block text-xs text-[var(--hp-muted)]">
                      Target Type
                    </label>
                    <div className="mt-1">
                      <CustomSelect
                        id="rep-type"
                        ariaLabel="Target Type"
                        size="sm"
                        value={reportTargetType}
                        onChange={(val) => setReportTargetType(val as ReportTargetType)}
                        options={[
                          { value: 'video', label: 'Video' },
                          { value: 'comment', label: 'Comment' },
                          { value: 'user', label: 'User / Impersonation' },
                          { value: 'group', label: 'Group' },
                          { value: 'group_message', label: 'Group Message' },
                          { value: 'message', label: 'Direct Message Excerpt' },
                          { value: 'livestream', label: 'Livestream' },
                          { value: 'avatar', label: 'Profile Picture' },
                          { value: 'bio', label: 'Profile Bio' },
                        ]}
                      />
                    </div>
                  </div>
                  <div>
                    <label htmlFor="rep-cat" className="block text-xs text-[var(--hp-muted)]">
                      Category
                    </label>
                    <div className="mt-1">
                      <CustomSelect
                        id="rep-cat"
                        ariaLabel="Report Category"
                        size="sm"
                        value={reportCategory}
                        onChange={(val) => setReportCategory(val as ReportCategory)}
                        options={[
                          { value: 'harassment', label: 'Harassment' },
                          { value: 'spam_abuse', label: 'Spam / Abuse' },
                          { value: 'scam_fraud', label: 'Scam / Fraud' },
                          { value: 'impersonation', label: 'Impersonation' },
                          { value: 'copyright_ip', label: 'Copyright / IP' },
                          { value: 'minor_safety', label: 'Minor Safety' },
                          { value: 'adult_sensitive', label: 'Adult / Sensitive' },
                          { value: 'self_harm', label: 'Self Harm' },
                          { value: 'other', label: 'Other' },
                        ]}
                      />
                    </div>
                  </div>
                </div>

                <div>
                  <label htmlFor="rep-target" className="block text-xs text-[var(--hp-muted)]">
                    Item or Account Reference
                  </label>
                  <input
                    id="rep-target"
                    type="text"
                    required
                    value={reportTargetLabel || reportTargetId}
                    onChange={(e) => {
                      setReportTargetLabel(e.target.value);
                      if (!reportTargetId) setReportTargetId(e.target.value);
                    }}
                    placeholder="Video title, @username, or item ID"
                    className="mt-1 w-full min-h-[40px] rounded-lg border border-[var(--hp-border)] bg-[var(--hp-surface)] px-3 text-sm"
                  />
                </div>

                <div>
                  <label htmlFor="rep-reason" className="block text-xs text-[var(--hp-muted)]">
                    Reason
                  </label>
                  <input
                    id="rep-reason"
                    type="text"
                    required
                    value={reportReason}
                    onChange={(e) => setReportReason(e.target.value)}
                    placeholder="Short summary of the issue"
                    className="mt-1 w-full min-h-[40px] rounded-lg border border-[var(--hp-border)] bg-[var(--hp-surface)] px-3 text-sm"
                  />
                </div>

                <div>
                  <label htmlFor="rep-details" className="block text-xs text-[var(--hp-muted)]">
                    Details
                  </label>
                  <textarea
                    id="rep-details"
                    rows={2}
                    value={reportDetails}
                    onChange={(e) => setReportDetails(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-[var(--hp-border)] bg-[var(--hp-surface)] p-3 text-sm"
                  />
                </div>

                <div>
                  <label htmlFor="rep-evidence" className="block text-xs text-[var(--hp-muted)]">
                    Evidence Note / Timestamp Reference
                  </label>
                  <input
                    id="rep-evidence"
                    type="text"
                    value={reportEvidence}
                    onChange={(e) => setReportEvidence(e.target.value)}
                    placeholder="Optional message excerpt or timestamp note"
                    className="mt-1 w-full min-h-[40px] rounded-lg border border-[var(--hp-border)] bg-[var(--hp-surface)] px-3 text-sm"
                  />
                </div>

                <div>
                  <label htmlFor="rep-block" className="block text-xs text-[var(--hp-muted)]">
                    Optional Instant Safety Action
                  </label>
                  <div className="mt-1">
                    <CustomSelect
                      id="rep-block"
                      ariaLabel="Optional Instant Safety Action"
                      size="sm"
                      value={reportBlockMute}
                      onChange={(val) => setReportBlockMute(val as 'none' | 'mute' | 'block')}
                      options={[
                        { value: 'none', label: 'Report only (do not mute or block)' },
                        { value: 'mute', label: 'Mute creator after submitting' },
                        { value: 'block', label: 'Block account after submitting' },
                      ]}
                    />
                  </div>
                </div>

                <ToggleSwitch
                  checked={reportAdultSensitive}
                  onChange={setReportAdultSensitive}
                  label="Mark as 18+ Sensitive"
                  description="Routes only to adult reviewers"
                />

                <button
                  type="submit"
                  className="w-full min-h-[42px] rounded-lg bg-[var(--hp-accent)] text-sm font-semibold text-[var(--hp-accent-text)]"
                >
                  Submit Report
                </button>
              </form>

              <div className="space-y-3 lg:col-span-7">
                <h2 className="text-base font-semibold">Your Report &amp; Appeal History</h2>
                {!currentUser ? (
                  <p className="text-sm text-[var(--hp-muted)]">Sign in to view your submitted reports.</p>
                ) : myReports.length === 0 ? (
                  <p className="rounded-lg border border-[var(--hp-border)] bg-[var(--hp-bg)] p-6 text-sm text-[var(--hp-muted)]">
                    No reports submitted from this account.
                  </p>
                ) : (
                  myReports.map((r) => (
                    <div key={r.id} className="rounded-lg border border-[var(--hp-border)] bg-[var(--hp-bg)] p-4">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-sm font-semibold">{r.targetLabel}</span>
                        <span className="text-xs font-semibold text-[var(--hp-text)]">{r.status}</span>
                      </div>
                      <p className="mt-1 text-xs text-[var(--hp-muted)]">
                        {r.targetType} · {r.category} · {r.reason}
                      </p>
                      {r.details && <p className="mt-2 text-sm text-[var(--hp-text)]/90">{r.details}</p>}
                      {r.resolutionNote && (
                        <p className="mt-2 rounded bg-[var(--hp-surface)] px-3 py-2 text-xs text-[var(--hp-muted)]">
                          Decision note: {r.resolutionNote}
                        </p>
                      )}
                      {r.appealNote ? (
                        <p className="mt-2 text-xs text-[var(--hp-muted)]">
                          Appeal submitted: &ldquo;{r.appealNote}&rdquo;
                        </p>
                      ) : (
                        <div className="mt-3 flex flex-wrap gap-2">
                          <input
                            type="text"
                            value={appealDrafts[r.id] || ''}
                            onChange={(e) => setAppealDrafts((prev) => ({ ...prev, [r.id]: e.target.value }))}
                            placeholder="Disagree with handling? Add appeal reason..."
                            className="flex-1 min-w-[180px] min-h-[36px] rounded-md border border-[var(--hp-border)] bg-[var(--hp-surface)] px-2.5 text-xs"
                          />
                          <button
                            type="button"
                            onClick={() => handleAppealReport(r.id)}
                            className="min-h-[36px] rounded-md border border-[var(--hp-border-strong)] px-3 text-xs font-medium"
                          >
                            Appeal Decision
                          </button>
                        </div>
                      )}
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {/* TRIAGE, MODERATION & FOUNDER CONSOLE */}
          {tab === 'admin' && canSeeAdmin && (
            <div className="space-y-6">
              {adminError && (
                <div
                  style={{
                    backgroundColor: 'var(--hp-danger-bg)',
                    borderColor: 'var(--hp-danger-border)',
                    color: 'var(--hp-danger-text)',
                  }}
                  className="rounded-lg border p-3 text-sm"
                >
                  {adminError}
                </div>
              )}
              {adminStatusMsg && (
                <div className="rounded-lg border border-[var(--hp-border-strong)] bg-[var(--hp-bg)] p-3 text-xs">
                  {adminStatusMsg}
                </div>
              )}

              {config && (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <div className="rounded-lg border border-[var(--hp-border)] bg-[var(--hp-bg)] p-4">
                    <div className="text-xs text-[var(--hp-muted)]">Pool Storage Used</div>
                    <div className="mt-1 font-mono-nums text-lg font-bold">
                      {(config.storageUsedBytes / (1024 * 1024)).toFixed(2)} MB /{' '}
                      {(config.storageQuotaBytes / (1024 * 1024)).toFixed(0)} MB
                    </div>
                  </div>
                  <div className="rounded-lg border border-[var(--hp-border)] bg-[var(--hp-bg)] p-4">
                    <div className="text-xs text-[var(--hp-muted)]">Creator Gate</div>
                    <div className="mt-1 text-sm font-semibold">
                      {config.creatorBetaOnlyMode ? 'Active (Creators gated)' : 'Open'}
                    </div>
                  </div>
                  <div className="rounded-lg border border-[var(--hp-border)] bg-[var(--hp-bg)] p-4">
                    <div className="text-xs text-[var(--hp-muted)]">Queue &amp; Authority Scope</div>
                    <div className="mt-1 text-sm font-semibold">
                      {currentUser?.role === 'triage_junior'
                        ? 'Teen Junior Triage (Non-Sensitive Only)'
                        : canModerate
                        ? `${formatRoleLabel(currentUser?.role || 'standard')} (Enforcement Enabled)`
                        : `${formatRoleLabel(currentUser?.role || 'standard')} (Triage Review Only)`}
                    </div>
                  </div>
                </div>
              )}

              {/* Safety Reports Queue (Triage + Moderators + Founder) */}
              <div className="border-t border-[var(--hp-border)] pt-5">
                <h3 className="text-base font-semibold">
                  Safety Reports Queue ({adminReports.length})
                </h3>
                <p className="mt-1 text-xs text-[var(--hp-muted)]">
                  Triage teams inspect, tag, request info, or escalate reports. Enforcement decisions require an independent Moderator or Founder.
                </p>
                <div className="mt-3 divide-y divide-[var(--hp-border)] rounded-xl border border-[var(--hp-border)] bg-[var(--hp-bg)]">
                  {adminReports.length === 0 ? (
                    <div className="p-4 text-xs text-[var(--hp-muted)]">No open reports in queue.</div>
                  ) : (
                    adminReports.map((r) => (
                      <div key={r.id} className="space-y-2 p-4">
                        <div className="flex flex-wrap items-center justify-between gap-3">
                          <div className="min-w-0 flex-1">
                            <div className="text-sm font-semibold">
                              {r.targetLabel}{' '}
                              <span className="text-xs font-normal text-[var(--hp-muted)]">
                                ({r.targetType} · {r.category})
                              </span>
                            </div>
                            <div className="mt-0.5 text-xs text-[var(--hp-muted)]">
                              {r.reason} · Status: <strong className="text-[var(--hp-text)]">{r.status}</strong>
                              {r.isAdultSensitive ? ' · 18+ Sensitive' : ''}
                              {r.appealNote ? ' · APPEALED (requires different moderator)' : ''}
                            </div>
                            {r.evidenceNote && (
                              <div className="mt-1 text-xs text-[var(--hp-muted)]">Evidence: {r.evidenceNote}</div>
                            )}
                            {r.appealNote && (
                              <div className="mt-1 text-xs text-[var(--hp-warn-text)]">Appeal: {r.appealNote}</div>
                            )}
                          </div>
                          <div className="flex flex-wrap items-center gap-2">
                            <input
                              type="text"
                              value={internalNoteDrafts[r.id] || ''}
                              onChange={(e) =>
                                setInternalNoteDrafts((prev) => ({ ...prev, [r.id]: e.target.value }))
                              }
                              placeholder="Internal staff note..."
                              className="min-h-[34px] rounded-md border border-[var(--hp-border)] bg-[var(--hp-surface)] px-2.5 text-xs"
                            />
                            <div className="min-w-[190px]">
                              <CustomSelect
                                ariaLabel={`Update status for ${r.targetLabel}`}
                                size="sm"
                                value={r.status}
                                onChange={(val) => handleUpdateReportStatus(r.id, val as ReportStatus)}
                                options={REPORT_STATUS_WORKFLOW.map((st) => ({
                                  value: st,
                                  label: st,
                                  disabled:
                                    st !== r.status &&
                                    !(currentUser ? canRoleSetReportStatus(currentUser.role, st) : false),
                                }))}
                              />
                            </div>
                          </div>
                        </div>
                        {r.internalNotes?.length > 0 && (
                          <div className="space-y-1 pl-2 text-[11px] text-[var(--hp-muted)]">
                            {r.internalNotes.map((n) => (
                              <div key={n.id}>
                                @{n.authorUsername}: {n.note}
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    ))
                  )}
                </div>
              </div>

              {/* Creator Applications & Account Enforcement (Moderators & Founder ONLY) */}
              {canModerate && (
                <>
                  <div className="border-t border-[var(--hp-border)] pt-5">
                    <h3 className="text-base font-semibold">
                      Creator Applications ({applications.length})
                    </h3>
                    <div className="mt-3 divide-y divide-[var(--hp-border)] rounded-xl border border-[var(--hp-border)] bg-[var(--hp-bg)]">
                      {applications.length === 0 ? (
                        <div className="p-4 text-xs text-[var(--hp-muted)]">No creator applications yet.</div>
                      ) : (
                        applications.map((app) => (
                          <div key={app.id} className="flex flex-wrap items-center justify-between gap-3 p-4">
                            <div className="min-w-0 flex-1">
                              <div className="text-sm font-semibold">
                                {app.displayName} (@{app.username}) ·{' '}
                                <span className="uppercase">{app.status}</span>
                              </div>
                              <div className="mt-0.5 text-xs text-[var(--hp-muted)]">
                                {app.contentFocus} — {app.portfolioNote}
                              </div>
                            </div>
                            <div className="flex gap-2">
                              <button
                                type="button"
                                onClick={() => handleReviewApplication(app.id, 'approved')}
                                className="inline-flex min-h-[36px] items-center gap-1 rounded-md bg-[var(--hp-accent)] px-3 text-xs font-semibold text-[var(--hp-accent-text)]"
                              >
                                <Check className="h-3.5 w-3.5" />
                                Approve
                              </button>
                              <button
                                type="button"
                                onClick={() => handleReviewApplication(app.id, 'revoked')}
                                style={{ borderColor: 'var(--hp-danger-border)', color: 'var(--hp-danger-text)' }}
                                className="min-h-[36px] rounded-md border px-3 text-xs"
                              >
                                Revoke
                              </button>
                            </div>
                          </div>
                        ))
                      )}
                    </div>
                  </div>

                  <div className="border-t border-[var(--hp-border)] pt-5">
                    <h3 className="text-base font-semibold">Account Enforcement (Moderators &amp; Founder)</h3>
                    <div className="mt-3 divide-y divide-[var(--hp-border)] rounded-xl border border-[var(--hp-border)] bg-[var(--hp-bg)]">
                      {users
                        .filter((u) => u.role !== 'founder')
                        .map((u) => (
                          <div key={u.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 text-xs">
                            <div>
                              <span className="font-semibold">@{u.username}</span>{' '}
                              <span className="text-[var(--hp-muted)]">({formatRoleLabel(u.role)} · {u.accountState})</span>
                            </div>
                            <div className="w-48">
                              <CustomSelect
                                ariaLabel={`Enforcement state for ${u.username}`}
                                size="sm"
                                value={u.accountState}
                                onChange={(val) => handleRestrictAccount(u.id, val as AccountState)}
                                options={[
                                  { value: 'normal', label: 'Normal' },
                                  { value: 'limited', label: 'Limited (comments paused)' },
                                  { value: 'suspended', label: 'Suspended' },
                                ]}
                              />
                            </div>
                          </div>
                        ))}
                    </div>
                  </div>
                </>
              )}

              {/* FOUNDER-ONLY GOVERNANCE, STORAGE CENTRE & HOPPIC SHIELD */}
              {isFounder ? (
                <div className="space-y-6 border-t border-[var(--hp-border-strong)] pt-5">
                  {/* Decoupled Roles, Teams & Public Badges */}
                  <div className="space-y-4">
                    <div className="flex items-center gap-2">
                      <Award className="h-5 w-5" />
                      <h3 className="text-base font-semibold">
                        Founder Governance: Staff Roles, Teams &amp; Public Badges
                      </h3>
                    </div>
                    <p className="text-xs text-[var(--hp-muted)]">
                      Permission roles, team labels, and public badges are strictly decoupled. Awarding badges or assigning teams never elevates permissions.
                    </p>

                    <div className="divide-y divide-[var(--hp-border)] rounded-lg border border-[var(--hp-border)] bg-[var(--hp-bg)]">
                      {users.map((u) => (
                        <div key={u.id} className="space-y-2 px-4 py-3 text-xs">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div>
                              <span className="font-semibold text-[var(--hp-text)]">@{u.username}</span>{' '}
                              <span className="text-[var(--hp-muted)]">({u.displayName})</span>
                            </div>
                            {u.id !== currentUser?.id ? (
                              <div className="w-52">
                                <CustomSelect
                                  ariaLabel={`Platform role for ${u.username}`}
                                  size="sm"
                                  value={u.role}
                                  onChange={(val) => handleAssignRole(u.id, val as PlatformRole)}
                                  options={[
                                    { value: 'standard', label: 'Member' },
                                    { value: 'approved_creator', label: 'Creator' },
                                    { value: 'triage_junior', label: 'Junior Triage (14-17)' },
                                    { value: 'triage_member', label: 'Triage Team (18+)' },
                                    { value: 'triage_lead', label: 'Triage Lead (18+)' },
                                    { value: 'support', label: 'Support' },
                                    { value: 'moderator', label: 'Moderator' },
                                    { value: 'administrator', label: 'Administrator' },
                                    { value: 'executive', label: 'Executive' },
                                  ]}
                                />
                              </div>
                            ) : (
                              <span className="font-semibold uppercase text-[var(--hp-text)]">Founder</span>
                            )}
                          </div>

                          <div className="flex flex-wrap gap-2">
                            {ALL_TEAMS.map((tm) => {
                              const active = u.teams.includes(tm.id);
                              return (
                                <button
                                  key={tm.id}
                                  type="button"
                                  onClick={() => handleToggleUserTeam(u, tm.id)}
                                  className={`rounded-md border px-2 py-1 text-[11px] ${
                                    active
                                      ? 'border-[var(--hp-accent)] bg-[var(--hp-surface-2)] text-[var(--hp-text)]'
                                      : 'border-[var(--hp-border)] text-[var(--hp-muted)]'
                                  }`}
                                >
                                  {tm.label}
                                </button>
                              );
                            })}
                          </div>

                          {u.badges.length > 0 && (
                            <div className="flex flex-wrap gap-1.5">
                              {u.badges.map((b) => (
                                <span
                                  key={b.id}
                                  className="inline-flex items-center gap-1 rounded border border-[var(--hp-border)] bg-[var(--hp-surface)] px-2 py-0.5 text-[11px]"
                                >
                                  {b.label} ({b.category})
                                  <button
                                    type="button"
                                    onClick={() => handleRemoveBadge(u.id, b.id)}
                                    aria-label={`Remove badge ${b.label}`}
                                    className="ml-1 text-[var(--hp-muted)] hover:text-[var(--hp-danger-text)]"
                                  >
                                    ×
                                  </button>
                                </span>
                              ))}
                            </div>
                          )}
                        </div>
                      ))}
                    </div>

                    <form onSubmit={handleAwardBadge} className="flex flex-wrap items-center gap-2 rounded-lg border border-[var(--hp-border)] bg-[var(--hp-bg)] p-3">
                      <div className="min-w-[150px]">
                        <CustomSelect
                          ariaLabel="Badge recipient"
                          size="sm"
                          value={badgeTargetUserId}
                          onChange={setBadgeTargetUserId}
                          options={users.map((u) => ({ value: u.id, label: `@${u.username}` }))}
                          placeholder="Select member"
                        />
                      </div>
                      <input
                        type="text"
                        required
                        value={badgeLabel}
                        onChange={(e) => setBadgeLabel(e.target.value)}
                        placeholder="Badge label (e.g. Verified Creator)"
                        className="flex-1 min-w-[160px] min-h-[36px] rounded-md border border-[var(--hp-border)] bg-[var(--hp-surface)] px-3 text-xs"
                      />
                      <div className="min-w-[140px]">
                        <CustomSelect
                          ariaLabel="Badge category"
                          size="sm"
                          value={badgeCategory}
                          onChange={(val) => setBadgeCategory(val as BadgeCategory)}
                          options={[
                            { value: 'staff', label: 'Staff' },
                            { value: 'triage', label: 'Triage' },
                            { value: 'creator', label: 'Creator' },
                            { value: 'verification', label: 'Verification' },
                            { value: 'achievement', label: 'Achievement' },
                            { value: 'supporter', label: 'Supporter' },
                            { value: 'event', label: 'Event' },
                          ]}
                        />
                      </div>
                      <button
                        type="submit"
                        className="min-h-[36px] rounded-md bg-[var(--hp-accent)] px-3.5 text-xs font-semibold text-[var(--hp-accent-text)]"
                      >
                        Award Badge
                      </button>
                    </form>
                  </div>

                  {/* Founder Storage Centre */}
                  {storageCentre && (
                    <div className="space-y-4 border-t border-[var(--hp-border)] pt-5">
                      <div className="flex items-center gap-2">
                        <HardDrive className="h-5 w-5" />
                        <h3 className="text-base font-semibold">Founder Storage Centre</h3>
                      </div>

                      <div className="rounded-lg border border-[var(--hp-border)] bg-[var(--hp-bg)] p-4 text-xs space-y-2">
                        <div className="flex justify-between font-mono-nums">
                          <span>
                            Pool Usage: {(storageCentre.poolUsedBytes / (1024 * 1024)).toFixed(2)} MB /{' '}
                            {(storageCentre.poolQuotaBytes / (1024 * 1024)).toFixed(0)} MB
                          </span>
                          <span>{storageCentre.assetsCount} tracked assets</span>
                        </div>

                        <div className="space-y-2 pt-2 border-t border-[var(--hp-border)]">
                          <div className="font-semibold">Per-Account Quotas</div>
                          {storageCentre.accountUsage.map((acc) => (
                            <div key={acc.userId} className="flex flex-wrap items-center justify-between gap-2">
                              <span>
                                @{acc.username} · {(acc.usedBytes / (1024 * 1024)).toFixed(1)} /{' '}
                                {(acc.accountQuotaBytes / (1024 * 1024)).toFixed(0)} MB ({acc.usagePercent}%)
                              </span>
                              <div className="flex items-center gap-1.5">
                                <input
                                  type="number"
                                  min={10}
                                  placeholder="Quota MB"
                                  value={quotaEditsMb[acc.userId] || ''}
                                  onChange={(e) =>
                                    setQuotaEditsMb((prev) => ({ ...prev, [acc.userId]: e.target.value }))
                                  }
                                  className="w-24 min-h-[32px] rounded border border-[var(--hp-border)] bg-[var(--hp-surface)] px-2 text-xs"
                                />
                                <button
                                  type="button"
                                  onClick={() => handleUpdateQuota(acc.userId)}
                                  className="min-h-[32px] rounded border border-[var(--hp-border-strong)] px-2.5 text-xs"
                                >
                                  Set Quota
                                </button>
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>

                      {/* Cleanup Queue */}
                      <div className="rounded-lg border border-[var(--hp-border)] bg-[var(--hp-bg)] p-4 text-xs space-y-2">
                        <div className="font-semibold">
                          Asset Replacement &amp; Cleanup Queue ({storageCentre.cleanupJobs.length})
                        </div>
                        {storageCentre.cleanupJobs.length === 0 ? (
                          <p className="text-[var(--hp-muted)]">No cleanup jobs recorded yet.</p>
                        ) : (
                          storageCentre.cleanupJobs.slice(0, 10).map((job) => (
                            <div key={job.id} className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--hp-border)] pb-1.5">
                              <span className="truncate">
                                {job.reason} · {job.provider} · <strong>{job.status}</strong>
                                {job.verifiedDeleted ? ' (verified deleted)' : ''}
                              </span>
                              {job.status !== 'completed' && (
                                <button
                                  type="button"
                                  onClick={() => handleRetryCleanup(job.id)}
                                  className="inline-flex items-center gap-1 rounded border border-[var(--hp-border)] px-2 py-1"
                                >
                                  <RefreshCw className="h-3 w-3" />
                                  Retry
                                </button>
                              )}
                            </div>
                          ))
                        )}
                      </div>

                      {/* Deletion Manifests */}
                      <div className="rounded-lg border border-[var(--hp-border)] bg-[var(--hp-bg)] p-4 text-xs space-y-2">
                        <div className="font-semibold">
                          Account Deletion Manifests ({storageCentre.deletionJobs.length})
                        </div>
                        {storageCentre.deletionJobs.length === 0 ? (
                          <p className="text-[var(--hp-muted)]">No scheduled or completed account deletions.</p>
                        ) : (
                          storageCentre.deletionJobs.map((job) => (
                            <div key={job.id} className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--hp-border)] pb-1.5">
                              <span>
                                @{job.usernameSnapshot} · <strong>{job.status}</strong> ·{' '}
                                {job.manifestAssets.length} manifest assets
                              </span>
                              {job.status === 'scheduled' && (
                                <button
                                  type="button"
                                  onClick={() => handleExecuteDeletion(job.id)}
                                  className="rounded border border-[var(--hp-danger-border)] px-2.5 py-1 text-[var(--hp-danger-text)]"
                                >
                                  Execute Purge Verification
                                </button>
                              )}
                            </div>
                          ))
                        )}
                      </div>
                    </div>
                  )}

                  {/* Founder HopPic Shield */}
                  {config && (
                    <div className="space-y-4 border-t border-[var(--hp-border)] pt-5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <ShieldCheck className="h-5 w-5" />
                          <h3 className="text-base font-semibold">HopPic Shield (Founder Deployment &amp; Recovery)</h3>
                        </div>
                        <button
                          type="button"
                          onClick={handleExportBackup}
                          className="inline-flex min-h-[36px] items-center gap-1.5 rounded-md border border-[var(--hp-border-strong)] bg-[var(--hp-bg)] px-3 text-xs font-medium"
                        >
                          <Download className="h-3.5 w-3.5" />
                          Download Backup
                        </button>
                      </div>

                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                        <ToggleSwitch
                          checked={config.maintenanceMode}
                          onChange={(checked) =>
                            handleUpdateShield({
                              maintenanceMode: checked,
                              maintenanceMessage: maintenanceMessageDraft,
                            })
                          }
                          label="Maintenance Mode Banner"
                        />
                        <ToggleSwitch
                          checked={config.disabledFeatures.uploads}
                          onChange={(checked) => handleUpdateShield({ disabledFeatures: { uploads: checked } })}
                          label="Pause Uploads"
                        />
                        <ToggleSwitch
                          checked={config.disabledFeatures.registration}
                          onChange={(checked) => handleUpdateShield({ disabledFeatures: { registration: checked } })}
                          label="Pause Registrations"
                        />
                        <ToggleSwitch
                          checked={config.disabledFeatures.comments}
                          onChange={(checked) => handleUpdateShield({ disabledFeatures: { comments: checked } })}
                          label="Pause Comments"
                        />
                        <ToggleSwitch
                          checked={config.disabledFeatures.groups}
                          onChange={(checked) => handleUpdateShield({ disabledFeatures: { groups: checked } })}
                          label="Pause Group Creation"
                        />
                        <button
                          type="button"
                          onClick={async () => {
                            const res = await apiRequest<{ config: PlatformConfigState }>('/api/admin/config', {
                              method: 'POST',
                              body: JSON.stringify({ creatorBetaOnlyMode: !config.creatorBetaOnlyMode }),
                            });
                            setConfig(res.config);
                            onConfigUpdated?.(res.config);
                          }}
                          className="min-h-[48px] rounded-lg border border-[var(--hp-border-strong)] bg-[var(--hp-bg)] px-4 text-sm font-medium text-left hover:bg-[var(--hp-surface-2)]"
                        >
                          Creator Gate: {config.creatorBetaOnlyMode ? 'Active' : 'Open'}
                        </button>
                      </div>

                      <div className="flex flex-wrap gap-2">
                        <input
                          type="text"
                          value={maintenanceMessageDraft}
                          onChange={(e) => setMaintenanceMessageDraft(e.target.value)}
                          placeholder="Maintenance notice message..."
                          className="flex-1 min-w-[200px] min-h-[38px] rounded-lg border border-[var(--hp-border)] bg-[var(--hp-bg)] px-3 text-xs"
                        />
                        <button
                          type="button"
                          onClick={() => handleUpdateShield({ maintenanceMessage: maintenanceMessageDraft })}
                          className="min-h-[38px] rounded-lg border border-[var(--hp-border-strong)] px-3 text-xs font-medium"
                        >
                          Save Banner Text
                        </button>
                      </div>

                      <div className="flex flex-wrap gap-2">
                        <input
                          type="text"
                          value={rollbackNoteDraft}
                          onChange={(e) => setRollbackNoteDraft(e.target.value)}
                          placeholder="Log rollback / recovery checkpoint note..."
                          className="flex-1 min-w-[200px] min-h-[38px] rounded-lg border border-[var(--hp-border)] bg-[var(--hp-bg)] px-3 text-xs"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            if (!rollbackNoteDraft.trim()) return;
                            handleUpdateShield({ recordRollbackNote: rollbackNoteDraft.trim() });
                            setRollbackNoteDraft('');
                          }}
                          className="min-h-[38px] rounded-lg border border-[var(--hp-border-strong)] px-3 text-xs font-medium"
                        >
                          Record Checkpoint
                        </button>
                      </div>

                      {config.deploymentHistory?.length > 0 && (
                        <div className="rounded-lg border border-[var(--hp-border)] bg-[var(--hp-bg)] p-3 text-xs space-y-1">
                          <div className="font-semibold">
                            Platform Activity Log · Last backup:{' '}
                            {config.lastBackupExportAt
                              ? new Date(config.lastBackupExportAt).toLocaleString()
                              : 'Never'}
                          </div>
                          {config.deploymentHistory.slice(0, 5).map((dep) => (
                            <div key={dep.id} className="text-[var(--hp-muted)]">
                              [{dep.status}] {dep.version} — {dep.note}
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}

                  {/* Founder Hype Promos */}
                  <div className="space-y-3 border-t border-[var(--hp-border)] pt-5">
                    <div className="flex items-center gap-2">
                      <Flame className="h-5 w-5" />
                      <h3 className="text-base font-semibold">Founder-Only Hype Promo Codes</h3>
                    </div>

                    <form onSubmit={handleCreatePromo} className="flex flex-wrap gap-2">
                      <input
                        type="text"
                        required
                        value={newPromoCode}
                        onChange={(e) => setNewPromoCode(e.target.value.toUpperCase())}
                        placeholder="PROMO CODE"
                        className="flex-1 min-w-[180px] min-h-[40px] rounded-lg border border-[var(--hp-border)] bg-[var(--hp-bg)] px-3 font-mono-nums text-sm uppercase"
                      />
                      <input
                        type="number"
                        min={1}
                        max={50}
                        value={newPromoAmount}
                        onChange={(e) => setNewPromoAmount(Number(e.target.value))}
                        aria-label="Hype points amount"
                        className="w-24 min-h-[40px] rounded-lg border border-[var(--hp-border)] bg-[var(--hp-bg)] px-3 font-mono-nums text-sm"
                      />
                      <button
                        type="submit"
                        className="min-h-[40px] rounded-lg bg-[var(--hp-accent)] px-4 text-xs font-semibold text-[var(--hp-accent-text)]"
                      >
                        Create Promo
                      </button>
                    </form>

                    {founderPromos && founderPromos.length > 0 && (
                      <div className="divide-y divide-[var(--hp-border)] rounded-lg border border-[var(--hp-border)] bg-[var(--hp-bg)]">
                        {founderPromos.map((p) => (
                          <div key={p.id} className="flex items-center justify-between px-4 py-2.5 text-xs">
                            <div>
                              <strong className="font-mono-nums text-sm">{p.code}</strong>
                              <span className="ml-3 text-[var(--hp-muted)] font-mono-nums">
                                +{p.hypeAmount} Hype · {p.redemptionsCount}/{p.maxRedemptions} used
                              </span>
                            </div>
                            <button
                              type="button"
                              onClick={async () => {
                                await apiRequest(`/api/founder/promos/${p.id}/toggle`, { method: 'POST' });
                                await loadTabData();
                              }}
                              className="rounded-md border border-[var(--hp-border-strong)] px-3 py-1 text-xs"
                            >
                              {p.isActive ? 'Revoke' : 'Reactivate'}
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              ) : (
                <div className="flex items-center gap-2 rounded-lg border border-[var(--hp-border)] bg-[var(--hp-bg)] p-4 text-xs text-[var(--hp-muted)]">
                  <Lock className="h-4 w-4 shrink-0" />
                  <span>
                    Founder-only governance, HopPic Shield, Storage Centre, and Hype Promos are strictly restricted to the verified Founder account.
                  </span>
                </div>
              )}

              {auditLogs.length > 0 && canModerate && (
                <div className="rounded-xl border border-[var(--hp-border)] bg-[var(--hp-bg)] p-5">
                  <h3 className="flex items-center gap-2 text-base font-semibold">
                    <Shield className="h-4 w-4" />
                    Recent Audit Log
                  </h3>
                  <div className="mt-3 max-h-56 overflow-y-auto space-y-1.5 text-xs">
                    {auditLogs.map((a) => (
                      <div key={a.id} className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--hp-border)] pb-1.5">
                        <div>
                          <span className="font-mono-nums font-semibold">{a.action}</span> ·{' '}
                          <span className="text-[var(--hp-text)]">@{a.actorUsername}</span> —{' '}
                          <span className="text-[var(--hp-muted)]">{a.summary}</span>
                        </div>
                        <span className="font-mono-nums text-[var(--hp-muted)]">
                          {new Date(a.createdAt).toLocaleTimeString()}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* COMMUNITY GUIDELINES & PLATFORM POLICY SUMMARY */}
          {tab === 'guidelines' && (
            <div className="space-y-4">
              <div>
                <h2 className="text-lg font-semibold">HopPic Community Guidelines &amp; Platform Policy</h2>
                <p className="mt-1 text-xs text-[var(--hp-muted)]">
                  Required on sign-up across Web, Android, and iOS—keeping HopPic original, transparent, and safe for every creator.
                </p>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="rounded-lg border border-[var(--hp-border)] bg-[var(--hp-bg)] p-4">
                  <div className="text-sm font-semibold">Respect, Zero Harassment &amp; Privacy</div>
                  <p className="mt-1 text-xs leading-relaxed text-[var(--hp-muted)]">
                    Zero tolerance for harassment, hate speech, threats, impersonation, doxxing, or non-consensual sharing of private messages or likenesses.
                  </p>
                </div>
                <div className="rounded-lg border border-[var(--hp-border)] bg-[var(--hp-bg)] p-4">
                  <div className="text-sm font-semibold">Youth Safety &amp; 18+ Separation</div>
                  <p className="mt-1 text-xs leading-relaxed text-[var(--hp-muted)]">
                    Teen accounts (13–17) stay in standard safety mode automatically. Adult 18+ communities require human-only Selfie + ID verification with immediate document purge.
                  </p>
                </div>
                <div className="rounded-lg border border-[var(--hp-border)] bg-[var(--hp-bg)] p-4">
                  <div className="text-sm font-semibold">Copyright, Sounds &amp; Attribution</div>
                  <p className="mt-1 text-xs leading-relaxed text-[var(--hp-muted)]">
                    Respect DMCA rules and credit sources. HopPic-original clips can be enabled for watermarked download; external embeds link back to their source without unauthorized re-hosting.
                  </p>
                </div>
                <div className="rounded-lg border border-[var(--hp-border)] bg-[var(--hp-bg)] p-4">
                  <div className="text-sm font-semibold">Authentic Kudos, HopXP &amp; Quests</div>
                  <p className="mt-1 text-xs leading-relaxed text-[var(--hp-muted)]">
                    Creator Kudos, HopXP, HopQuests, and HopStreaks are 100% free and never pay-to-win. Engagement bots, vote manipulation, or spam duplicates result in progress forfeiture.
                  </p>
                </div>
                <div className="rounded-lg border border-[var(--hp-border)] bg-[var(--hp-bg)] p-4">
                  <div className="text-sm font-semibold">HopPic LIVE Moderation Standards</div>
                  <p className="mt-1 text-xs leading-relaxed text-[var(--hp-muted)]">
                    Creators broadcasting on HopPic LIVE must remain actively present, moderate chat fairly, and prohibit illegal, dangerous, or unverified adult streams.
                  </p>
                </div>
                <div className="rounded-lg border border-[var(--hp-border)] bg-[var(--hp-bg)] p-4">
                  <div className="text-sm font-semibold">Reporting, Data Rights &amp; Appeals</div>
                  <p className="mt-1 text-xs leading-relaxed text-[var(--hp-muted)]">
                    Every video&apos;s three-dot menu supports reporting with timestamps, hiding clips, and blocking. All moderation actions can be appealed in Account Standing for independent review.
                  </p>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
