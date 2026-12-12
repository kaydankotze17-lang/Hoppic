import React, { useEffect, useState } from 'react';
import { Check, Flame, Lock, Shield, ShieldAlert, X } from 'lucide-react';
import { apiRequest } from '../lib/api';
import { isStaffOrFounder } from '../shared/security';
import type {
  AuditLogRecord,
  CreatorApplicationRecord,
  HypePromoCodeRecord,
  PlatformConfigState,
  PlatformFeatureStatusItem,
  PlatformRole,
  PrivateAccountDetails,
  PublicUserSummary,
  ReportStatus,
  ReportTargetType,
  SafetyReportRecord,
} from '../shared/types';

interface SafetyAndAdminModalProps {
  isOpen: boolean;
  initialTab: 'safety' | 'admin' | 'blueprint';
  initialReportTarget?: {
    targetType: ReportTargetType;
    targetId: string;
    targetLabel: string;
    timestampSec?: number;
  } | null;
  currentUser: PrivateAccountDetails | null;
  onClose: () => void;
  onRequireAuth: () => void;
}

export const SafetyAndAdminModal: React.FC<SafetyAndAdminModalProps> = ({
  isOpen,
  initialTab,
  initialReportTarget,
  currentUser,
  onClose,
  onRequireAuth,
}) => {
  const [tab, setTab] = useState<'safety' | 'admin' | 'blueprint'>(initialTab);

  // Safety Centre
  const [myReports, setMyReports] = useState<SafetyReportRecord[]>([]);
  const [reportTargetType, setReportTargetType] = useState<ReportTargetType>('video');
  const [reportTargetId, setReportTargetId] = useState('');
  const [reportTargetLabel, setReportTargetLabel] = useState('');
  const [reportReason, setReportReason] = useState('');
  const [reportDetails, setReportDetails] = useState('');
  const [reportAdultSensitive, setReportAdultSensitive] = useState(false);
  const [reportMsg, setReportMsg] = useState<string | null>(null);

  // Admin & Founder Console
  const [adminError, setAdminError] = useState<string | null>(null);
  const [adminReports, setAdminReports] = useState<SafetyReportRecord[]>([]);
  const [applications, setApplications] = useState<CreatorApplicationRecord[]>([]);
  const [users, setUsers] = useState<PublicUserSummary[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogRecord[]>([]);
  const [config, setConfig] = useState<PlatformConfigState | null>(null);
  const [founderPromos, setFounderPromos] = useState<HypePromoCodeRecord[] | null>(null);
  const [newPromoCode, setNewPromoCode] = useState('');
  const [newPromoAmount, setNewPromoAmount] = useState(5);

  // Blueprint / Status Ledger
  const [ledger, setLedger] = useState<PlatformFeatureStatusItem[]>([]);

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
    if (tab === 'blueprint') {
      const res = await apiRequest<{ ledger: PlatformFeatureStatusItem[]; config: PlatformConfigState }>(
        '/api/status-ledger',
      );
      setLedger(res.ledger);
      setConfig(res.config);
    } else if (tab === 'safety' && currentUser) {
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
        }>('/api/admin/overview');
        setAdminReports(res.reports);
        setApplications(res.creatorApplications);
        setUsers(res.users);
        setAuditLogs(res.auditLogs);
        setConfig(res.config);
        setFounderPromos(res.founderPromos);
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
    await apiRequest('/api/safety/reports', {
      method: 'POST',
      body: JSON.stringify({
        targetType: reportTargetType,
        targetId: reportTargetId || 'general_item',
        targetLabel: reportTargetLabel || reportTargetId || 'Reported Item',
        reason: reportReason,
        details: reportDetails,
        videoTimestampSec: initialReportTarget?.timestampSec ?? null,
        isAdultSensitive: reportAdultSensitive,
      }),
    });
    setReportReason('');
    setReportDetails('');
    setReportMsg('Report received. Track status updates below.');
    await loadTabData();
  }

  async function handleReviewApplication(id: string, decision: 'approved' | 'revoked') {
    await apiRequest(`/api/admin/creator-applications/${id}/review`, {
      method: 'POST',
      body: JSON.stringify({ decision }),
    });
    await loadTabData();
  }

  async function handleUpdateReportStatus(id: string, status: ReportStatus) {
    await apiRequest(`/api/admin/reports/${id}/update`, {
      method: 'POST',
      body: JSON.stringify({ status }),
    });
    await loadTabData();
  }

  async function handleAssignRole(userId: string, role: PlatformRole) {
    await apiRequest(`/api/admin/users/${userId}/role`, {
      method: 'POST',
      body: JSON.stringify({ role }),
    });
    await loadTabData();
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

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-3 sm:p-5 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="Safety, Admin and Platform Blueprint"
    >
      <div className="flex h-[88dvh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-white/10 bg-[var(--hp-surface)] text-[var(--hp-text)] shadow-2xl">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 px-5 py-4">
          <div className="flex flex-wrap items-center gap-1 rounded-xl bg-[var(--hp-bg)] p-1">
            <button
              type="button"
              onClick={() => setTab('safety')}
              className={`min-h-[38px] rounded-lg px-3.5 text-xs font-semibold ${
                tab === 'safety' ? 'bg-[var(--hp-surface-2)] text-[var(--hp-accent)]' : 'text-[var(--hp-muted)]'
              }`}
            >
              Safety Centre
            </button>
            {canSeeAdmin && (
              <button
                type="button"
                onClick={() => setTab('admin')}
                className={`min-h-[38px] rounded-lg px-3.5 text-xs font-semibold ${
                  tab === 'admin' ? 'bg-[var(--hp-surface-2)] text-[var(--hp-accent)]' : 'text-[var(--hp-muted)]'
                }`}
              >
                {currentUser?.role === 'founder' ? 'Founder & Admin Console' : 'Triage & Moderation Console'}
              </button>
            )}
            <button
              type="button"
              onClick={() => setTab('blueprint')}
              className={`min-h-[38px] rounded-lg px-3.5 text-xs font-semibold ${
                tab === 'blueprint' ? 'bg-[var(--hp-surface-2)] text-[var(--hp-accent)]' : 'text-[var(--hp-muted)]'
              }`}
            >
              Build Status &amp; Blueprint
            </button>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="flex h-10 w-10 items-center justify-center rounded-xl border border-white/10 text-[var(--hp-muted)] hover:text-[var(--hp-text)]"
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
                className="space-y-4 rounded-2xl border border-white/10 bg-[var(--hp-bg)] p-5 lg:col-span-5"
              >
                <h2 className="flex items-center gap-2 font-display text-base font-semibold">
                  <ShieldAlert className="h-4 w-4 text-[var(--hp-accent)]" />
                  Submit Specific Item Report
                </h2>
                <p className="text-xs text-[var(--hp-muted)]">
                  Reports target specific content items. Reporter identity is hidden by default; no automated bans from report counts alone.
                </p>

                {reportMsg && (
                  <div className="rounded-xl border border-[var(--hp-accent)]/30 bg-[var(--hp-surface)] p-3 text-xs">
                    {reportMsg}
                  </div>
                )}

                <div>
                  <label htmlFor="rep-type" className="block text-xs text-[var(--hp-muted)]">
                    Target Type
                  </label>
                  <select
                    id="rep-type"
                    value={reportTargetType}
                    onChange={(e) => setReportTargetType(e.target.value as ReportTargetType)}
                    className="mt-1 w-full min-h-[40px] rounded-xl border border-white/10 bg-[var(--hp-surface)] px-3 text-sm"
                  >
                    <option value="video">Video</option>
                    <option value="comment">Comment</option>
                    <option value="user">User / Impersonation</option>
                    <option value="group">Group</option>
                    <option value="message">Direct Message Excerpt</option>
                    <option value="avatar">Profile Picture</option>
                    <option value="bio">Profile Bio</option>
                  </select>
                </div>

                <div>
                  <label htmlFor="rep-target" className="block text-xs text-[var(--hp-muted)]">
                    Item Reference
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
                    className="mt-1 w-full min-h-[40px] rounded-xl border border-white/10 bg-[var(--hp-surface)] px-3 text-sm"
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
                    placeholder="e.g. Uncredited re-upload, harassment, spam"
                    className="mt-1 w-full min-h-[40px] rounded-xl border border-white/10 bg-[var(--hp-surface)] px-3 text-sm"
                  />
                </div>

                <div>
                  <label htmlFor="rep-details" className="block text-xs text-[var(--hp-muted)]">
                    Context / Details
                  </label>
                  <textarea
                    id="rep-details"
                    rows={3}
                    value={reportDetails}
                    onChange={(e) => setReportDetails(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-white/10 bg-[var(--hp-surface)] p-3 text-sm"
                  />
                </div>

                <label className="flex items-center gap-2 text-xs text-[var(--hp-muted)]">
                  <input
                    type="checkbox"
                    checked={reportAdultSensitive}
                    onChange={(e) => setReportAdultSensitive(e.target.checked)}
                    className="accent-[var(--hp-accent)]"
                  />
                  Mark as Adult-Sensitive (routes strictly to 18+ reviewers, hidden from Teen Junior Triage)
                </label>

                <button
                  type="submit"
                  className="w-full min-h-[42px] rounded-xl bg-[var(--hp-accent)] text-sm font-semibold text-[var(--hp-accent-text)]"
                >
                  Submit Report
                </button>
              </form>

              <div className="space-y-3 lg:col-span-7">
                <h2 className="font-display text-base font-semibold">Your Report History &amp; Appeals</h2>
                {!currentUser ? (
                  <p className="text-sm text-[var(--hp-muted)]">Sign in to view your submitted Safety Centre reports.</p>
                ) : myReports.length === 0 ? (
                  <p className="rounded-xl border border-white/10 bg-[var(--hp-bg)] p-6 text-sm text-[var(--hp-muted)]">
                    No reports submitted from this account.
                  </p>
                ) : (
                  myReports.map((r) => (
                    <div key={r.id} className="rounded-xl border border-white/10 bg-[var(--hp-bg)] p-4">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-sm font-semibold">{r.targetLabel}</span>
                        <span className="text-xs font-semibold text-[var(--hp-accent)]">{r.status}</span>
                      </div>
                      <p className="mt-1 text-xs text-[var(--hp-muted)]">
                        {r.targetType} · {r.reason}
                      </p>
                      {r.details && <p className="mt-2 text-sm text-[var(--hp-text)]/90">{r.details}</p>}
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {/* ADMIN, TRIAGE & FOUNDER CONSOLE */}
          {tab === 'admin' && canSeeAdmin && (
            <div className="space-y-6">
              {adminError && (
                <div className="rounded-xl border border-red-400/30 bg-red-950/40 p-3 text-sm text-red-200">
                  {adminError}
                </div>
              )}

              {/* Storage & Beta Rollout Config */}
              {config && (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <div className="rounded-xl border border-white/10 bg-[var(--hp-bg)] p-4">
                    <div className="text-xs text-[var(--hp-muted)]">Actual Local Storage Used</div>
                    <div className="mt-1 font-mono-nums text-lg font-bold">
                      {(config.storageUsedBytes / (1024 * 1024)).toFixed(2)} MB /{' '}
                      {(config.storageQuotaBytes / (1024 * 1024)).toFixed(0)} MB
                    </div>
                  </div>
                  <div className="rounded-xl border border-white/10 bg-[var(--hp-bg)] p-4">
                    <div className="text-xs text-[var(--hp-muted)]">Creator Beta Mode</div>
                    <div className="mt-1 text-sm font-semibold text-[var(--hp-accent)]">
                      {config.creatorBetaOnlyMode ? 'Active (Creators gated)' : 'Open'}
                    </div>
                  </div>
                  <div className="rounded-xl border border-white/10 bg-[var(--hp-bg)] p-4">
                    <div className="text-xs text-[var(--hp-muted)]">Your Scoped Queue</div>
                    <div className="mt-1 text-sm font-semibold">
                      {currentUser?.role === 'triage_junior'
                        ? 'Non-Sensitive Only (14-17 Guard)'
                        : currentUser?.role}
                    </div>
                  </div>
                </div>
              )}

              {/* Creator Beta Applications */}
              {(currentUser?.role === 'founder' || currentUser?.role === 'moderator') && (
                <div className="border-t border-white/10 pt-5">
                  <h3 className="font-display text-base font-semibold">
                    Creator Beta Applications ({applications.length})
                  </h3>
                  <div className="mt-3 divide-y divide-white/10 rounded-2xl border border-white/10 bg-[var(--hp-bg)]">
                    {applications.map((app) => (
                      <div
                        key={app.id}
                        className="flex flex-wrap items-center justify-between gap-3 p-4"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="text-sm font-semibold">
                            {app.displayName} (@{app.username}) ·{' '}
                            <span className="text-[var(--hp-accent)] uppercase">{app.status}</span>
                          </div>
                          <div className="mt-0.5 text-xs text-[var(--hp-muted)]">
                            {app.contentFocus} — {app.portfolioNote}
                          </div>
                        </div>
                        <div className="flex gap-2">
                          <button
                            type="button"
                            onClick={() => handleReviewApplication(app.id, 'approved')}
                            className="inline-flex min-h-[36px] items-center gap-1 rounded-lg bg-[var(--hp-accent)] px-3 text-xs font-semibold text-[var(--hp-accent-text)]"
                          >
                            <Check className="h-3.5 w-3.5" />
                            Approve
                          </button>
                          <button
                            type="button"
                            onClick={() => handleReviewApplication(app.id, 'revoked')}
                            className="min-h-[36px] rounded-lg border border-red-400/30 px-3 text-xs text-red-200"
                          >
                            Revoke
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Scoped Report Triage Queue */}
              <div className="border-t border-white/10 pt-5">
                <h3 className="font-display text-base font-semibold">
                  Safety Reports Queue ({adminReports.length})
                </h3>
                <div className="mt-3 divide-y divide-white/10 rounded-2xl border border-white/10 bg-[var(--hp-bg)]">
                  {adminReports.map((r) => (
                    <div
                      key={r.id}
                      className="flex flex-wrap items-center justify-between gap-3 p-4"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="text-sm font-semibold">
                          {r.targetLabel}{' '}
                          <span className="text-xs font-normal text-[var(--hp-muted)]">({r.targetType})</span>
                        </div>
                        <div className="mt-0.5 text-xs text-[var(--hp-muted)]">
                          {r.reason} · Status: <strong className="text-[var(--hp-accent)]">{r.status}</strong>
                          {r.isAdultSensitive ? ' · 18+ Sensitive' : ''}
                        </div>
                      </div>
                      <select
                        aria-label={`Update status for ${r.targetLabel}`}
                        value={r.status}
                        onChange={(e) => handleUpdateReportStatus(r.id, e.target.value as ReportStatus)}
                        className="min-h-[36px] rounded-lg border border-white/10 bg-[var(--hp-surface)] px-2.5 text-xs"
                      >
                        <option value="Received">Received</option>
                        <option value="Under review">Under review</option>
                        <option value="Escalated">Escalated</option>
                        <option value="Request more info">Request more info</option>
                        <option value="Rejected">Rejected</option>
                        <option value="Resolved">Resolved</option>
                      </select>
                    </div>
                  ))}
                </div>
              </div>

              {/* STRICTLY FOUNDER-ONLY HYPE PROMO CODES, ROLLOUT FLAGS & STAFF ROLES */}
              {currentUser?.role === 'founder' ? (
                <div className="space-y-5 border-t border-[var(--hp-accent)]/30 pt-5">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-2">
                      <Flame className="h-5 w-5 text-[var(--hp-accent)]" />
                      <h3 className="font-display text-base font-semibold">
                        Founder-Only Hype Promo Codes, Rollout Flags &amp; Staff Governance
                      </h3>
                    </div>
                    {config && (
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={async () => {
                            const res = await apiRequest<{ config: PlatformConfigState }>('/api/admin/config', {
                              method: 'POST',
                              body: JSON.stringify({ creatorBetaOnlyMode: !config.creatorBetaOnlyMode }),
                            });
                            setConfig(res.config);
                          }}
                          className="min-h-[36px] rounded-lg border border-white/15 bg-[var(--hp-bg)] px-3 text-xs font-medium"
                        >
                          Creator Beta Gate: {config.creatorBetaOnlyMode ? 'ON' : 'OFF'}
                        </button>
                      </div>
                    )}
                  </div>
                  <p className="text-xs text-[var(--hp-muted)]">
                    Protected strictly on backend API and database policies. Moderators and triage staff receive HTTP 403 on these endpoints.
                  </p>

                  <form onSubmit={handleCreatePromo} className="flex flex-wrap gap-2">
                    <input
                      type="text"
                      required
                      value={newPromoCode}
                      onChange={(e) => setNewPromoCode(e.target.value.toUpperCase())}
                      placeholder="PROMO CODE (e.g. FORESTBETA)"
                      className="flex-1 min-w-[180px] min-h-[40px] rounded-xl border border-white/10 bg-[var(--hp-bg)] px-3 font-mono-nums text-sm uppercase"
                    />
                    <input
                      type="number"
                      min={1}
                      max={50}
                      value={newPromoAmount}
                      onChange={(e) => setNewPromoAmount(Number(e.target.value))}
                      aria-label="Hype points amount"
                      className="w-24 min-h-[40px] rounded-xl border border-white/10 bg-[var(--hp-bg)] px-3 font-mono-nums text-sm"
                    />
                    <button
                      type="submit"
                      className="min-h-[40px] rounded-xl bg-[var(--hp-accent)] px-4 text-xs font-semibold text-[var(--hp-accent-text)]"
                    >
                      Create Promo Code
                    </button>
                  </form>

                  {founderPromos && founderPromos.length > 0 && (
                    <div className="divide-y divide-white/10 rounded-xl border border-white/10 bg-[var(--hp-bg)]">
                      {founderPromos.map((p) => (
                        <div
                          key={p.id}
                          className="flex items-center justify-between px-4 py-2.5 text-xs"
                        >
                          <div>
                            <strong className="font-mono-nums text-sm text-[var(--hp-accent)]">{p.code}</strong>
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
                            className="rounded-lg border border-white/15 px-3 py-1 text-xs"
                          >
                            {p.isActive ? 'Revoke' : 'Reactivate'}
                          </button>
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Staff Role Management */}
                  <div>
                    <h4 className="text-sm font-semibold">Platform Role Assignment</h4>
                    <div className="mt-2 divide-y divide-white/10 rounded-xl border border-white/10 bg-[var(--hp-bg)]">
                      {users
                        .filter((u) => u.id !== currentUser.id)
                        .map((u) => (
                          <div
                            key={u.id}
                            className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 text-xs"
                          >
                            <div>
                              <span className="font-semibold text-[var(--hp-text)]">@{u.username}</span>{' '}
                              <span className="text-[var(--hp-muted)]">({u.displayName})</span>
                            </div>
                            <select
                              aria-label={`Platform role for ${u.username}`}
                              value={u.role}
                              onChange={(e) => handleAssignRole(u.id, e.target.value as PlatformRole)}
                              className="min-h-[34px] rounded-lg border border-white/10 bg-[var(--hp-surface)] px-2 text-xs"
                            >
                              <option value="standard">standard</option>
                              <option value="approved_creator">approved_creator</option>
                              <option value="triage_junior">triage_junior (14-17)</option>
                              <option value="triage_member">triage_member (18+)</option>
                              <option value="triage_lead">triage_lead (18+)</option>
                              <option value="moderator">moderator</option>
                            </select>
                          </div>
                        ))}
                    </div>
                  </div>
                </div>
              ) : (
                <div className="flex items-center gap-2 rounded-xl border border-white/10 bg-[var(--hp-bg)] p-4 text-xs text-[var(--hp-muted)]">
                  <Lock className="h-4 w-4 shrink-0" />
                  <span>
                    Founder-only controls (Hype promo codes, staff role assignments, and rollout flags) are hidden and blocked server-side for non-founder roles.
                  </span>
                </div>
              )}

              {/* Audit Logs */}
              {auditLogs.length > 0 && (
                <div className="rounded-2xl border border-white/10 bg-[var(--hp-bg)] p-5">
                  <h3 className="flex items-center gap-2 font-display text-base font-semibold">
                    <Shield className="h-4 w-4 text-[var(--hp-accent)]" />
                    Recent Audit Log
                  </h3>
                  <div className="mt-3 max-h-56 overflow-y-auto space-y-1.5 text-xs">
                    {auditLogs.map((a) => (
                      <div key={a.id} className="flex flex-wrap items-center justify-between gap-2 border-b border-white/5 pb-1.5">
                        <div>
                          <span className="font-mono-nums text-[var(--hp-accent)]">{a.action}</span> ·{' '}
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

          {/* BUILD STATUS & ARCHITECTURE BLUEPRINT */}
          {tab === 'blueprint' && (
            <div className="space-y-5">
              <div>
                <h2 className="font-display text-lg font-semibold">HopPic Build Status Ledger</h2>
                <p className="mt-1 text-xs text-[var(--hp-muted)]">
                  Honest accounting of implemented features vs approved roadmap phases. Complete developer docs live in{' '}
                  <code className="font-mono-nums text-[var(--hp-text)]">README.md</code>,{' '}
                  <code className="font-mono-nums text-[var(--hp-text)]">docs/</code>, and{' '}
                  <code className="font-mono-nums text-[var(--hp-text)]">supabase/migrations/</code>.
                </p>
              </div>

              <div className="space-y-2.5">
                {ledger.map((item, idx) => (
                  <div
                    key={idx}
                    className="flex flex-wrap items-start justify-between gap-3 rounded-xl border border-white/10 bg-[var(--hp-bg)] p-4"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="text-xs text-[var(--hp-muted)]">{item.area}</div>
                      <div className="mt-0.5 text-sm font-semibold">{item.feature}</div>
                      <div className="mt-1 text-xs text-[var(--hp-muted)]">{item.notes}</div>
                    </div>
                    <span
                      className={`shrink-0 font-mono-nums text-xs font-semibold ${
                        item.status === 'IMPLEMENTED' || item.status === 'TESTED'
                          ? 'text-[var(--hp-accent)]'
                          : 'text-amber-300'
                      }`}
                    >
                      {item.status}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
