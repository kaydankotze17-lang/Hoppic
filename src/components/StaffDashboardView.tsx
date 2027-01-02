import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Award,
  BarChart3,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  Database,
  Download,
  Flame,
  Gavel,
  Globe2,
  GraduationCap,
  HardDrive,
  HeartHandshake,
  HeartPulse,
  History,
  Inbox,
  LayoutDashboard,
  Loader2,
  Megaphone,
  Menu,
  Radio,
  RefreshCw,
  Search,
  SearchCheck,
  Send,
  Settings,
  Shield,
  ShieldAlert,
  Snowflake,
  Sparkles,
  Trash2,
  UserCheck,
  Users,
  Video,
  X,
  XCircle,
} from 'lucide-react';
import { apiRequest } from '../lib/api';
import { formatRoleLabel } from '../lib/themes';
import { EDIT_CATEGORIES } from '../shared/platformEngines';
import { hasStaffConsoleAccess, TEAM_CATALOG } from '../shared/security';
import type {
  AdReportRecord,
  AgeVerificationSubmission,
  AuditLogRecord,
  CreatorApplicationRecord,
  EnforcementActionType,
  EnforcementDecisionRecord,
  IndexerRunRecord,
  PlatformAnalyticsPayload,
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
  SystemHealthPayload,
  TeamApplicationRecord,
  TeamId,
  VideoRecord,
} from '../shared/types';
import { CustomSelect } from './ui/CustomSelect';
import { ToggleSwitch } from './ui/ToggleSwitch';
import { StaffSeoStudioCard } from './StaffSeoStudioCard';
import { ModerationHqView } from './ModerationHqView';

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
    canViewUsers?: boolean;
    canManageVideos?: boolean;
    canViewAnalytics?: boolean;
    canViewSystemHealth?: boolean;
    canViewActivity?: boolean;
    canEditSettings?: boolean;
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

interface StaffUserLookupRow extends PublicUserSummary {
  ageCategory: 'teen' | 'adult';
  restrictionReason: string | null;
  restrictionExpiresAt: string | null;
  uploadsCount: number;
  enforcementCount: number;
}

interface StaffDashboardViewProps {
  currentUser: PrivateAccountDetails | null;
  onConfigUpdated: (config: PlatformConfigState) => void;
  onOpenVideoInFeed: (videoId: string) => void;
  onVideoUpdated?: (video: VideoRecord) => void;
  onOpenDevStation?: () => void;
}

export type StaffSectionId =
  | 'overview'
  | 'reports'
  | 'users'
  | 'videos'
  | 'staffApps'
  | 'moderationQueue'
  | 'enforcement'
  | 'analytics'
  | 'systemHealth'
  | 'staffActivity'
  | 'moderationHq'
  | 'teamOps'
  | 'seo'
  | 'settings';

const STAFF_SECTION_STORAGE_KEY = 'hoppic_staff_section';
const STAFF_SIDEBAR_COLLAPSED_KEY = 'hoppic_staff_sidebar_collapsed';

const VALID_SECTIONS: StaffSectionId[] = [
  'overview',
  'reports',
  'users',
  'videos',
  'staffApps',
  'moderationQueue',
  'enforcement',
  'analytics',
  'systemHealth',
  'staffActivity',
  'moderationHq',
  'teamOps',
  'seo',
  'settings',
];

function readSavedSection(): StaffSectionId {
  try {
    const val = window.localStorage.getItem(STAFF_SECTION_STORAGE_KEY) as StaffSectionId | null;
    if (val && VALID_SECTIONS.includes(val)) return val;
  } catch {
    // ignore storage access issues
  }
  return 'overview';
}

function readSidebarCollapsed(): boolean {
  try {
    return window.localStorage.getItem(STAFF_SIDEBAR_COLLAPSED_KEY) === '1';
  } catch {
    return false;
  }
}

function formatBytesLabel(bytes: number): string {
  if (!bytes || bytes <= 0) return '0 MB';
  if (bytes >= 1024 * 1024 * 1024) {
    return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
  }
  if (bytes >= 1024 * 1024) {
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  }
  return `${Math.round(bytes / 1024)} KB`;
}

export const StaffDashboardView: React.FC<StaffDashboardViewProps> = ({
  currentUser,
  onConfigUpdated,
  onOpenVideoInFeed,
  onVideoUpdated,
  onOpenDevStation,
}) => {
  const [data, setData] = useState<StaffOverviewResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState<string | null>(null);
  const [actionMsg, setActionMsg] = useState<string | null>(null);
  const onConfigUpdatedRef = useRef(onConfigUpdated);
  const hasLoadedOnceRef = useRef(false);
  onConfigUpdatedRef.current = onConfigUpdated;

  const [section, setSection] = useState<StaffSectionId>(readSavedSection);
  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(readSidebarCollapsed);
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);

  // Users lookup state
  const [userSearchQuery, setUserSearchQuery] = useState('');
  const [userStandingFilter, setUserStandingFilter] = useState<'all' | 'normal' | 'limited' | 'suspended'>('all');
  const [userRows, setUserRows] = useState<StaffUserLookupRow[]>([]);
  const [usersLoading, setUsersLoading] = useState(false);
  const [userActionReason, setUserActionReason] = useState<Record<string, string>>({});
  const [userRoleDraft, setUserRoleDraft] = useState<Record<string, PlatformRole>>({});

  // Videos management state
  const [videoSearchQuery, setVideoSearchQuery] = useState('');
  const [videoStorageFilter, setVideoStorageFilter] = useState<'all' | 'direct_upload' | 'external_index'>('all');
  const [videoCategoryFilter, setVideoCategoryFilter] = useState<string>('all');
  const [videoStatusFilter, setVideoStatusFilter] = useState<'all' | 'active' | 'restricted' | 'archived' | 'broken' | 'duplicate'>('all');
  const [videoRows, setVideoRows] = useState<VideoRecord[]>([]);
  const [videoTotalCount, setVideoTotalCount] = useState(0);
  const [videosLoading, setVideosLoading] = useState(false);
  const [confirmRemoveVideoId, setConfirmRemoveVideoId] = useState<string | null>(null);

  // Analytics & System Health state
  const [analytics, setAnalytics] = useState<PlatformAnalyticsPayload | null>(null);
  const [analyticsLoading, setAnalyticsLoading] = useState(false);
  const [systemHealth, setSystemHealth] = useState<SystemHealthPayload | null>(null);
  const [healthLoading, setHealthLoading] = useState(false);

  // Staff Activity filter
  const [activityFilter, setActivityFilter] = useState('');

  // Report & Queue states
  const [expandedTeamAppId, setExpandedTeamAppId] = useState<string | null>(null);
  const [reportStatuses, setReportStatuses] = useState<Record<string, SafetyReportRecord['status']>>({});
  const [staffAppFilter, setStaffAppFilter] = useState<'All' | StaffApplicationStatus>('All');
  const [expandedStaffAppId, setExpandedStaffAppId] = useState<string | null>(null);
  const [staffAppNotes, setStaffAppNotes] = useState<Record<string, string>>({});
  const [staffAppSummaries, setStaffAppSummaries] = useState<Record<string, string>>({});
  const [assignRoles, setAssignRoles] = useState<Record<string, PlatformRole>>({});
  const [assignOversight, setAssignOversight] = useState<Record<string, boolean>>({});
  const [modQueueSubTab, setModQueueSubTab] = useState<'age' | 'creators' | 'teams' | 'promote'>('age');

  // Enforcement & Appeals state
  const [enfTargetUser, setEnfTargetUser] = useState('');
  const [enfActionType, setEnfActionType] = useState<EnforcementActionType>('warning');
  const [enfPolicySection, setEnfPolicySection] = useState('Community Guidelines — Respect & Safety');
  const [enfReason, setEnfReason] = useState('');
  const [enfEvidence, setEnfEvidence] = useState('');
  const [enfInternalNote, setEnfInternalNote] = useState('');
  const [enfDurationHours, setEnfDurationHours] = useState(0);
  const [appealNotes, setAppealNotes] = useState<Record<string, string>>({});

  // Settings: Search Safety & Regional Compliance & Shield
  const [searchReportNotes, setSearchReportNotes] = useState<Record<string, string>>({});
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
  const [promoteNotes, setPromoteNotes] = useState<Record<string, string>>({});
  const [publicUrlInput, setPublicUrlInput] = useState('');
  const [savingPublicUrl, setSavingPublicUrl] = useState(false);

  // Platform / Policy Update Announcement composer
  const [updTitle, setUpdTitle] = useState('');
  const [updVersion, setUpdVersion] = useState('2026.12.19');
  const [updSummary, setUpdSummary] = useState('');
  const [updHighlights, setUpdHighlights] = useState('');
  const [updPolicyChanged, setUpdPolicyChanged] = useState(false);
  const [publishingUpdate, setPublishingUpdate] = useState(false);

  // Live Christmas Update & Instant Staff Announcement Popup Broadcaster
  const [togglingChristmas, setTogglingChristmas] = useState(false);
  const [broadcastTitle, setBroadcastTitle] = useState('');
  const [broadcastMessage, setBroadcastMessage] = useState('');
  const [broadcastSeverity, setBroadcastSeverity] = useState<'info' | 'celebration' | 'urgent'>('celebration');
  const [broadcastBusy, setBroadcastBusy] = useState(false);

  const selectSection = useCallback((next: StaffSectionId) => {
    setSection(next);
    setMobileDrawerOpen(false);
    try {
      window.localStorage.setItem(STAFF_SECTION_STORAGE_KEY, next);
    } catch {
      // ignore storage errors
    }
  }, []);

  const toggleSidebarCollapse = () => {
    setSidebarCollapsed((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem(STAFF_SIDEBAR_COLLAPSED_KEY, next ? '1' : '0');
      } catch {
        // ignore storage errors
      }
      return next;
    });
  };

  const loadOverview = useCallback(async () => {
    if (!hasLoadedOnceRef.current) {
      setLoading(true);
    }
    setErr(null);
    try {
      const res = await apiRequest<StaffOverviewResponse>('/api/staff/overview');
      hasLoadedOnceRef.current = true;
      setData(res);
      setReportStatuses((prev) => {
        const nextMap: Record<string, SafetyReportRecord['status']> = { ...prev };
        for (const r of res.reports) {
          if (!(r.id in nextMap)) {
            nextMap[r.id] = r.status;
          }
        }
        return nextMap;
      });
      setPublicUrlInput((prev) => (prev ? prev : res.config.publicAppUrl || ''));
      onConfigUpdatedRef.current(res.config);
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Unable to load Staff Dashboard.');
    } finally {
      setLoading(false);
    }
  }, []);

  const loadUsers = useCallback(async () => {
    setUsersLoading(true);
    try {
      const params = new URLSearchParams({
        q: userSearchQuery.trim(),
        standing: userStandingFilter,
        limit: '50',
      });
      const res = await apiRequest<{ users: StaffUserLookupRow[] }>(`/api/staff/users?${params.toString()}`);
      setUserRows(res.users);
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Unable to load users.');
    } finally {
      setUsersLoading(false);
    }
  }, [userSearchQuery, userStandingFilter]);

  const loadVideos = useCallback(async () => {
    setVideosLoading(true);
    try {
      const params = new URLSearchParams({
        q: videoSearchQuery.trim(),
        storageClass: videoStorageFilter,
        editCategory: videoCategoryFilter,
        status: videoStatusFilter,
        limit: '36',
      });
      const res = await apiRequest<{ videos: VideoRecord[]; totalCount: number }>(`/api/staff/videos?${params.toString()}`);
      setVideoRows(res.videos);
      setVideoTotalCount(res.totalCount);
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Unable to load videos.');
    } finally {
      setVideosLoading(false);
    }
  }, [videoSearchQuery, videoStorageFilter, videoCategoryFilter, videoStatusFilter]);

  const loadAnalytics = useCallback(async () => {
    setAnalyticsLoading(true);
    try {
      const res = await apiRequest<{ analytics: PlatformAnalyticsPayload }>('/api/staff/analytics');
      setAnalytics(res.analytics);
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Unable to load Platform Analytics.');
    } finally {
      setAnalyticsLoading(false);
    }
  }, []);

  const loadSystemHealth = useCallback(async () => {
    setHealthLoading(true);
    try {
      const res = await apiRequest<{ health: SystemHealthPayload }>('/api/staff/system-health');
      setSystemHealth(res.health);
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Unable to load System Health.');
    } finally {
      setHealthLoading(false);
    }
  }, []);

  useEffect(() => {
    if (currentUser && hasStaffConsoleAccess(currentUser.role, currentUser.teams)) {
      void loadOverview();
    } else {
      setLoading(false);
    }
  }, [currentUser?.id, currentUser?.role, loadOverview]);

  const navItems = useMemo(() => {
    const p = data?.permissions;
    const stats = data?.stats;
    if (!p || !stats) {
      return [
        {
          id: 'overview' as StaffSectionId,
          label: 'Overview',
          icon: LayoutDashboard,
          visible: true,
          badge: 0,
        },
      ];
    }

    const canUsers = Boolean(p.canViewUsers ?? (p.canModerate || p.isFounder || data.role === 'support' || data.role === 'administrator' || data.role === 'executive'));
    const canVideos = Boolean(p.canManageVideos ?? (p.canModerate || p.canPushViral || p.isFounder || data.role === 'administrator' || data.role === 'executive'));
    const canAnalytics = Boolean(p.canViewAnalytics ?? (p.canModerate || p.canManageEngineering || p.canReviewCreator || p.canPushViral || p.isFounder));
    const canActivity = Boolean(p.canViewActivity ?? (p.canModerate || p.canManageEngineering || p.isFounder));
    const canSettings = Boolean(p.canEditSettings ?? (p.isFounder || p.canManageEngineering || p.canModerate));
    const canModQueue = p.canReviewAgeVerification || p.canReviewCreator || p.isFounder || Boolean(data.promoteQueue);
    const modQueueBadge =
      (stats.pendingAgeVerificationsCount || 0) +
      (stats.pendingCreatorAppsCount || 0) +
      (stats.pendingTeamAppsCount || 0) +
      (stats.pendingPromotionsCount || 0);
    const reportsBadge = (stats.pendingReportsCount || 0) + (stats.pendingSearchReportsCount || 0);

    return [
      { id: 'overview' as StaffSectionId, label: 'Overview', icon: LayoutDashboard, visible: true, badge: 0 },
      { id: 'reports' as StaffSectionId, label: 'Reports', icon: Inbox, visible: p.canTriage || Boolean(data.searchSafety), badge: reportsBadge },
      { id: 'users' as StaffSectionId, label: 'Users', icon: Users, visible: canUsers, badge: 0 },
      { id: 'videos' as StaffSectionId, label: 'Video Management', icon: Video, visible: canVideos, badge: stats.flaggedDuplicatesCount || 0 },
      { id: 'staffApps' as StaffSectionId, label: 'Staff Applications', icon: ClipboardCheck, visible: Boolean(p.canReviewStaffApplications), badge: stats.pendingStaffApplicationsCount || 0 },
      { id: 'moderationQueue' as StaffSectionId, label: 'Moderation Queue', icon: UserCheck, visible: canModQueue, badge: modQueueBadge },
      { id: 'enforcement' as StaffSectionId, label: 'Enforcement History', icon: Gavel, visible: p.canModerate || p.isFounder, badge: stats.pendingAppealsCount || 0 },
      { id: 'analytics' as StaffSectionId, label: 'Platform Analytics', icon: BarChart3, visible: canAnalytics, badge: 0 },
      { id: 'staffActivity' as StaffSectionId, label: 'Staff Activity', icon: History, visible: canActivity, badge: 0 },
      { id: 'moderationHq' as StaffSectionId, label: 'Moderation HQ', icon: GraduationCap, visible: true, badge: 0 },
      { id: 'teamOps' as StaffSectionId, label: 'Team Operations', icon: HeartHandshake, visible: true, badge: 0 },
      { id: 'settings' as StaffSectionId, label: 'Platform Settings', icon: Settings, visible: canSettings, badge: 0 },
    ].filter((item) => item.visible);
  }, [data]);

  const hasData = Boolean(data);

  // Keep active section valid for user permissions
  useEffect(() => {
    if (!hasData) return;
    const isAllowed = navItems.some((item) => item.id === section);
    if (!isAllowed) {
      selectSection('overview');
    }
  }, [hasData, navItems, section, selectSection]);

  // Lazy load heavy section endpoints when navigated to
  useEffect(() => {
    if (!hasData) return;
    if (section === 'users') void loadUsers();
    if (section === 'videos') void loadVideos();
    if (section === 'analytics') void loadAnalytics();
    if (section === 'systemHealth') void loadSystemHealth();
  }, [section, hasData, loadUsers, loadVideos, loadAnalytics, loadSystemHealth]);

  if (!currentUser || !hasStaffConsoleAccess(currentUser.role, currentUser.teams)) {
    return (
      <div className="mx-auto max-w-xl px-4 py-12 text-center">
        <div className="rounded-xl border border-[var(--hp-border)] bg-[var(--hp-surface)] p-8">
          <ShieldAlert className="mx-auto h-10 w-10 text-[var(--hp-muted)]" />
          <h1 className="mt-4 text-lg font-bold">Staff Dashboard Restricted</h1>
          <p className="mt-2 text-xs text-[var(--hp-muted)]">
            This dedicated operations console is accessible only to verified HopPic Staff, Triage members, and approved Team members.
          </p>
        </div>
      </div>
    );
  }

  // Action handlers
  async function handleUserAction(
    targetId: string,
    action: 'warn' | 'limit' | 'suspend' | 'restore' | 'update_role',
    roleOverride?: PlatformRole,
  ) {
    setErr(null);
    setActionMsg(null);
    try {
      const reason = userActionReason[targetId] || `Staff ${action} action`;
      await apiRequest(`/api/staff/users/${targetId}/action`, {
        method: 'POST',
        body: JSON.stringify({
          action,
          reason,
          ...(roleOverride ? { role: roleOverride } : {}),
        }),
      });
      setUserActionReason((prev) => ({ ...prev, [targetId]: '' }));
      setActionMsg(`Completed user action (${action}).`);
      await Promise.all([loadUsers(), loadOverview()]);
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Unable to apply user action.');
    }
  }

  async function handleVideoAction(
    videoId: string,
    action: 'make_viral' | 'clear_viral' | 'restrict' | 'restore' | 'remove' | 'clear_duplicate',
  ) {
    setErr(null);
    setActionMsg(null);
    try {
      const res = await apiRequest<{ video?: VideoRecord; removed?: boolean }>(`/api/staff/videos/${videoId}/action`, {
        method: 'POST',
        body: JSON.stringify({ action }),
      });
      if (res.video) onVideoUpdated?.(res.video);
      setConfirmRemoveVideoId(null);
      setActionMsg(res.removed ? 'Removed video and queued asset cleanup.' : `Updated video (${action.replace('_', ' ')}).`);
      await Promise.all([loadVideos(), loadOverview()]);
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Unable to perform video moderation action.');
    }
  }

  async function handleRetryProcessingJob(jobId: string) {
    setErr(null);
    setActionMsg(null);
    try {
      await apiRequest(`/api/staff/processing-jobs/${jobId}/retry`, { method: 'POST' });
      setActionMsg('Retried video processing job.');
      await Promise.all([loadSystemHealth(), loadOverview()]);
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Unable to retry processing job.');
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
    try {
      await apiRequest(`/api/admin/creator-applications/${id}/review`, {
        method: 'POST',
        body: JSON.stringify({ decision }),
      });
      setActionMsg(`Creator Beta status updated to ${decision}.`);
      await loadOverview();
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Could not update Creator Beta status.');
    }
  }

  async function handleUpdateReport(reportId: string) {
    setActionMsg(null);
    try {
      const status = reportStatuses[reportId] || 'Under Triage Review';
      await apiRequest(`/api/admin/reports/${reportId}/update`, {
        method: 'POST',
        body: JSON.stringify({ status }),
      });
      setActionMsg(`Report updated to ${status}.`);
      await loadOverview();
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Unable to update report status.');
    }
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
          note:
            appealNotes[id] ||
            (outcome === 'overturned'
              ? 'Overturned upon independent review.'
              : 'Decision upheld under Platform Enforcement Policy.'),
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
      await Promise.all([loadOverview(), loadAnalytics()]);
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
    try {
      await apiRequest('/api/founder/shield', {
        method: 'POST',
        body: JSON.stringify({ maintenanceMode: nextVal }),
      });
      setActionMsg(`Maintenance mode ${nextVal ? 'enabled' : 'disabled'}.`);
      await loadOverview();
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Unable to update maintenance mode.');
    }
  }

  async function handleSavePublicAppUrl(e: React.FormEvent) {
    e.preventDefault();
    setErr(null);
    setActionMsg(null);
    setSavingPublicUrl(true);
    try {
      const res = await apiRequest<{ config: PlatformConfigState }>('/api/admin/config', {
        method: 'POST',
        body: JSON.stringify({ publicAppUrl: publicUrlInput.trim() || null }),
      });
      onConfigUpdated(res.config);
      setActionMsg(
        res.config.publicAppUrl
          ? `Share links now use ${res.config.publicAppUrl}.`
          : 'Cleared custom share URL — links now use the active site domain automatically.',
      );
      await loadOverview();
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Unable to save public share URL.');
    } finally {
      setSavingPublicUrl(false);
    }
  }

  async function handleExportBackup() {
    try {
      const res = await apiRequest<Record<string, unknown>>('/api/founder/backup-export');
      const blob = new Blob([JSON.stringify(res, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `hoppic-staff-backup-${Date.now()}.json`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Unable to export backup.');
    }
  }

  async function handlePublishPlatformUpdate(e: React.FormEvent) {
    e.preventDefault();
    setErr(null);
    setActionMsg(null);
    setPublishingUpdate(true);
    try {
      const highlights = updHighlights
        .split('\n')
        .map((line) => line.trim())
        .filter(Boolean);
      const res = await apiRequest<{ announcement: { version: string; title: string } }>('/api/admin/updates', {
        method: 'POST',
        body: JSON.stringify({
          title: updTitle,
          version: updVersion,
          summary: updSummary,
          highlights,
          policyChanged: updPolicyChanged,
        }),
      });
      setUpdTitle('');
      setUpdSummary('');
      setUpdHighlights('');
      setActionMsg(`Published platform update v${res.announcement.version}: "${res.announcement.title}". All active users will see the notice banner.`);
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Unable to publish platform update.');
    } finally {
      setPublishingUpdate(false);
    }
  }

  async function handleToggleChristmasMode(enabled: boolean) {
    setErr(null);
    setActionMsg(null);
    setTogglingChristmas(true);
    try {
      const res = await apiRequest<{ ok: boolean; config: PlatformConfigState }>(
        '/api/staff/christmas-mode',
        {
          method: 'PATCH',
          body: JSON.stringify({ enabled }),
        },
      );
      if (res.config) {
        onConfigUpdated(res.config);
      }
      setActionMsg(
        enabled
          ? 'Christmas Update is now LIVE across the entire website! Every user sees falling snow, garland lights, and festive styling.'
          : 'Christmas Update removed. The entire website is back to its normal theme.',
      );
      await loadOverview();
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Unable to update Christmas mode.');
    } finally {
      setTogglingChristmas(false);
    }
  }

  async function handleBroadcastLiveAnnouncement(e: React.FormEvent) {
    e.preventDefault();
    if (!broadcastTitle.trim() || !broadcastMessage.trim()) return;
    setErr(null);
    setActionMsg(null);
    setBroadcastBusy(true);
    try {
      const res = await apiRequest<{
        ok: boolean;
        config: PlatformConfigState;
        announcement: NonNullable<PlatformConfigState['liveAnnouncement']>;
      }>('/api/staff/announcement/broadcast', {
        method: 'POST',
        body: JSON.stringify({
          title: broadcastTitle.trim(),
          message: broadcastMessage.trim(),
          severity: broadcastSeverity,
        }),
      });
      if (res.config) onConfigUpdated(res.config);
      setBroadcastTitle('');
      setBroadcastMessage('');
      setActionMsg(`Live popup sent immediately: "${res.announcement.title}"`);
      await loadOverview();
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Unable to broadcast live announcement.');
    } finally {
      setBroadcastBusy(false);
    }
  }

  async function handleClearLiveAnnouncement() {
    setErr(null);
    setActionMsg(null);
    setBroadcastBusy(true);
    try {
      const res = await apiRequest<{ ok: boolean; config: PlatformConfigState }>(
        '/api/staff/announcement/broadcast',
        { method: 'DELETE' },
      );
      if (res.config) onConfigUpdated(res.config);
      setActionMsg('Active staff announcement popup cleared.');
      await loadOverview();
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Unable to clear live announcement.');
    } finally {
      setBroadcastBusy(false);
    }
  }

  const staffApps = data?.staffApplications || [];
  const filteredStaffApps =
    staffAppFilter === 'All' ? staffApps : staffApps.filter((a) => a.status === staffAppFilter);
  const canGrantStaffPerms =
    currentUser.role === 'founder' || currentUser.role === 'executive' || currentUser.role === 'administrator';

  const activeNavMeta = navItems.find((item) => item.id === section) || navItems[0];

  const renderSidebarLinks = (isMobileDrawer = false) => (
    <div className="flex h-full flex-col">
      {/* Sidebar Header / Brand & Collapse */}
      <div className="flex items-center justify-between gap-2 border-b border-[var(--hp-border)] px-3 py-3.5">
        {(!sidebarCollapsed || isMobileDrawer) && (
          <div className="flex min-w-0 items-center gap-2">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[var(--hp-brand)]/15 text-[var(--hp-brand)]">
              <Shield className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <div className="truncate text-xs font-bold text-[var(--hp-text)]">HopPic Staff</div>
              <div className="truncate text-[10px] text-[var(--hp-muted)]">Operations Console</div>
            </div>
          </div>
        )}
        {isMobileDrawer ? (
          <button
            type="button"
            onClick={() => setMobileDrawerOpen(false)}
            aria-label="Close staff menu"
            className="flex min-h-[36px] min-w-[36px] items-center justify-center rounded-lg border border-[var(--hp-border)] text-[var(--hp-muted)] hover:text-[var(--hp-text)]"
          >
            <X className="h-4 w-4" />
          </button>
        ) : (
          <button
            type="button"
            onClick={toggleSidebarCollapse}
            aria-label={sidebarCollapsed ? 'Expand staff sidebar' : 'Collapse staff sidebar'}
            title={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            className="flex min-h-[34px] min-w-[34px] items-center justify-center rounded-lg border border-[var(--hp-border)] bg-[var(--hp-bg)] text-[var(--hp-muted)] hover:text-[var(--hp-text)]"
          >
            {sidebarCollapsed ? <ChevronRight className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />}
          </button>
        )}
      </div>

      {/* Navigation Links */}
      <nav aria-label="Staff Dashboard Sections" className="flex-1 space-y-1 overflow-y-auto px-2 py-3">
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = section === item.id;
          const showLabel = !sidebarCollapsed || isMobileDrawer;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => selectSection(item.id)}
              title={!showLabel ? item.label : undefined}
              className={`group relative flex min-h-[42px] w-full items-center gap-2.5 rounded-lg px-2.5 text-left text-xs font-medium transition-colors ${
                active
                  ? 'border border-[var(--hp-brand)]/35 bg-[var(--hp-brand)]/15 font-semibold text-[var(--hp-text)]'
                  : 'border border-transparent text-[var(--hp-muted)] hover:bg-[var(--hp-bg)] hover:text-[var(--hp-text)]'
              } ${!showLabel ? 'justify-center px-0' : ''}`}
            >
              <Icon
                className={`h-4 w-4 shrink-0 ${
                  active ? 'text-[var(--hp-brand)]' : 'text-[var(--hp-muted)] group-hover:text-[var(--hp-text)]'
                }`}
              />
              {showLabel && <span className="min-w-0 flex-1 truncate">{item.label}</span>}
              {showLabel && item.badge > 0 && (
                <span className="shrink-0 rounded-md bg-[var(--hp-brand)]/20 px-1.5 py-0.5 font-mono-nums text-[10px] font-bold text-[var(--hp-brand)]">
                  {item.badge}
                </span>
              )}
              {!showLabel && item.badge > 0 && (
                <span className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-[var(--hp-brand)]" />
              )}
            </button>
          );
        })}
      </nav>

      {/* Logged-in Staff Identity Footer */}
      <div className="border-t border-[var(--hp-border)] p-2.5">
        {!sidebarCollapsed || isMobileDrawer ? (
          <div className="rounded-lg border border-[var(--hp-border)] bg-[var(--hp-bg)] px-3 py-2.5">
            <div className="truncate text-xs font-semibold text-[var(--hp-text)]">@{currentUser.username}</div>
            <div className="mt-0.5 flex items-center justify-between gap-2 text-[11px] text-[var(--hp-muted)]">
              <span className="truncate text-[var(--hp-brand)] font-medium">{formatRoleLabel(currentUser.role)}</span>
              {currentUser.teams.length > 0 && (
                <span className="shrink-0 font-mono-nums">{currentUser.teams.length} teams</span>
              )}
            </div>
          </div>
        ) : (
          <div
            title={`@${currentUser.username} (${formatRoleLabel(currentUser.role)})`}
            className="mx-auto flex h-9 w-9 items-center justify-center rounded-lg border border-[var(--hp-border)] bg-[var(--hp-bg)] text-xs font-bold text-[var(--hp-brand)]"
          >
            {currentUser.username.slice(0, 2).toUpperCase()}
          </div>
        )}
      </div>
    </div>
  );

  return (
    <div className="flex min-h-full w-full flex-col lg:flex-row">
      {/* PERSISTENT DESKTOP SIDEBAR */}
      <aside
        className={`hidden shrink-0 border-r border-[var(--hp-border)] bg-[var(--hp-surface)] transition-all duration-200 lg:sticky lg:top-0 lg:flex lg:h-screen lg:flex-col ${
          sidebarCollapsed ? 'w-16' : 'w-64'
        }`}
      >
        {renderSidebarLinks(false)}
      </aside>

      {/* MOBILE DRAWER OVERLAY */}
      {mobileDrawerOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <button
            type="button"
            aria-label="Dismiss staff drawer"
            onClick={() => setMobileDrawerOpen(false)}
            className="fixed inset-0 bg-black/65 backdrop-blur-xs"
          />
          <aside className="relative z-10 h-full w-72 max-w-[85vw] border-r border-[var(--hp-border)] bg-[var(--hp-surface)] shadow-2xl">
            {renderSidebarLinks(true)}
          </aside>
        </div>
      )}

      {/* MAIN CONTENT AREA */}
      <div className="min-w-0 flex-1 px-4 pt-4 pb-24 sm:px-6 lg:px-8 lg:py-6 space-y-5">
        {/* Upgraded Executive Top Header */}
        <div className="relative overflow-hidden rounded-2xl border border-[var(--hp-border-strong)] bg-gradient-to-r from-[#0D223E] via-[#102b52] to-[#0b1f3a] px-5 py-4 shadow-lg">
          <div className="pointer-events-none absolute -right-12 -top-12 h-40 w-40 rounded-full bg-[#00CFFF]/15 blur-2xl" />
          <div className="relative flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={() => setMobileDrawerOpen(true)}
                aria-label="Open staff navigation menu"
                className="flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-xl border border-[var(--hp-border)] bg-[var(--hp-bg)]/80 text-[var(--hp-text)] lg:hidden"
              >
                <Menu className="h-5 w-5" />
              </button>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h1 className="truncate text-xl font-bold tracking-tight text-white">
                    {activeNavMeta?.label || 'Overview'}
                  </h1>
                  <span className="shrink-0 rounded-md border border-[#00CFFF]/40 bg-[#00CFFF]/15 px-2.5 py-0.5 text-[11px] font-bold text-[#B8E7FF]">
                    {formatRoleLabel(currentUser.role)}
                  </span>
                  {data?.config?.christmasModeEnabled && (
                    <span className="inline-flex shrink-0 items-center gap-1 rounded-md border border-emerald-400/50 bg-emerald-500/20 px-2.5 py-0.5 text-[11px] font-bold text-emerald-200">
                      <Snowflake className="h-3 w-3 animate-spin" style={{ animationDuration: '8s' }} />
                      Christmas Live
                    </span>
                  )}
                </div>
                <p className="mt-0.5 truncate text-xs text-[#9CC5FF]">
                  Signed in as <strong className="text-white">@{currentUser.username}</strong>
                  {currentUser.teams.length > 0 && ` · ${currentUser.teams.map((t) => TEAM_CATALOG[t]?.name || t).join(', ')}`}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {onOpenDevStation && (data?.permissions?.canManageEngineering || currentUser.role === 'developer' || currentUser.role === 'founder') && (
                <button
                  type="button"
                  onClick={onOpenDevStation}
                  className="inline-flex min-h-[40px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl border border-[#00CFFF]/35 bg-[#1677FF]/20 px-4 text-xs font-bold text-[#C8EBFF] transition hover:bg-[#1677FF]/35 hover:text-white"
                >
                  <Globe2 className="h-3.5 w-3.5 text-[#00CFFF]" />
                  <span>Open Dev Station →</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  void loadOverview();
                  if (section === 'users') void loadUsers();
                  if (section === 'videos') void loadVideos();
                  if (section === 'analytics') void loadAnalytics();
                  if (section === 'systemHealth') void loadSystemHealth();
                }}
                className="inline-flex min-h-[40px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl border border-white/15 bg-white/[0.07] px-4 text-xs font-semibold text-white backdrop-blur-sm transition hover:bg-white/[0.14]"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
                <span>Refresh Live Data</span>
              </button>
            </div>
          </div>
        </div>

        {err && (
          <div className="rounded-lg border border-[var(--hp-danger-border)] bg-[var(--hp-danger-bg)] px-4 py-2.5 text-xs text-[var(--hp-danger-text)]">
            {err}
          </div>
        )}
        {actionMsg && (
          <div className="rounded-lg border border-[var(--hp-brand)]/40 bg-[var(--hp-surface-2)] px-4 py-2.5 text-xs font-medium text-[var(--hp-text)]">
            {actionMsg}
          </div>
        )}

        {loading && !data ? (
          <div className="flex min-h-[260px] items-center justify-center rounded-xl border border-[var(--hp-border)] bg-[var(--hp-surface)] text-sm text-[var(--hp-muted)]">
            <Loader2 className="mr-2 h-5 w-5 animate-spin" />
            <span>Loading staff console...</span>
          </div>
        ) : data ? (
          <>
            {/* SECTION 1: OVERVIEW */}
            {section === 'overview' && (
              <div className="space-y-5">
                {/* LIVE EVENTS & BROADCAST COMMAND DECK */}
                <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
                  {/* Christmas Update Live Toggle Card */}
                  <div
                    className={`relative overflow-hidden rounded-2xl border p-5 transition-all ${
                      data.config.christmasModeEnabled
                        ? 'border-emerald-400/50 bg-gradient-to-br from-[#2a0f18] via-[#0e2d24] to-[#0a201b] shadow-[0_0_32px_rgba(16,185,129,0.18)]'
                        : 'border-[var(--hp-border-strong)] bg-gradient-to-br from-[#0f2544] via-[#132f57] to-[#0b1b33]'
                    }`}
                  >
                    <div className="pointer-events-none absolute -right-8 -top-8 h-32 w-32 rounded-full bg-red-500/15 blur-2xl" />
                    <div className="relative space-y-4">
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="flex items-start gap-3">
                          <div
                            className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border ${
                              data.config.christmasModeEnabled
                                ? 'border-emerald-400/50 bg-emerald-500/20 text-emerald-200'
                                : 'border-[#00CFFF]/40 bg-[#00CFFF]/15 text-[#00CFFF]'
                            }`}
                          >
                            <Snowflake className={`h-5 w-5 ${data.config.christmasModeEnabled ? 'animate-spin' : ''}`} style={data.config.christmasModeEnabled ? { animationDuration: '10s' } : undefined} />
                          </div>
                          <div>
                            <div className="flex items-center gap-2">
                              <h2 className="text-base font-bold text-white">Christmas Update Mode</h2>
                              <span
                                className={`rounded-md px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wider ${
                                  data.config.christmasModeEnabled
                                    ? 'bg-emerald-400 text-[#052e16]'
                                    : 'bg-white/10 text-[#9CC5FF]'
                                }`}
                              >
                                {data.config.christmasModeEnabled ? 'LIVE SITE-WIDE' : 'OFF'}
                              </span>
                            </div>
                            <p className="mt-1 text-xs leading-relaxed text-white/75">
                              Transforms the entire HopPic site with falling snow, glowing festive garland lights, crimson/emerald winter styling, and featured Christmas HopStore drops. Remove it anytime to instantly restore normal HopPic.
                            </p>
                          </div>
                        </div>
                      </div>

                      {data.config.christmasModeEnabled && data.config.christmasActivatedBy && (
                        <div className="rounded-xl border border-emerald-400/30 bg-black/25 px-3.5 py-2 text-[11px] text-emerald-200">
                          Activated by <strong>@{data.config.christmasActivatedBy}</strong>
                          {data.config.christmasActivatedAt
                            ? ` on ${new Date(data.config.christmasActivatedAt).toLocaleString()}`
                            : ''}
                        </div>
                      )}

                      <div className="flex flex-wrap items-center gap-2.5">
                        <button
                          type="button"
                          disabled={togglingChristmas || Boolean(data.config.christmasModeEnabled)}
                          onClick={() => void handleToggleChristmasMode(true)}
                          className="inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-gradient-to-r from-[#dc2626] via-[#e11d48] to-[#059669] px-4 text-xs font-bold text-white shadow-md transition hover:brightness-110 disabled:opacity-45"
                        >
                          <Sparkles className="h-4 w-4" />
                          <span>{togglingChristmas && !data.config.christmasModeEnabled ? 'Launching...' : 'Launch Christmas Update'}</span>
                        </button>
                        <button
                          type="button"
                          disabled={togglingChristmas || !data.config.christmasModeEnabled}
                          onClick={() => void handleToggleChristmasMode(false)}
                          className="inline-flex min-h-[42px] items-center gap-2 rounded-xl border border-white/20 bg-white/10 px-4 text-xs font-bold text-white transition hover:bg-white/20 disabled:opacity-40"
                        >
                          <Trash2 className="h-4 w-4" />
                          <span>{togglingChristmas && data.config.christmasModeEnabled ? 'Removing...' : 'Remove Christmas Update'}</span>
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* Instant Staff Announcement Popup Broadcaster */}
                  <form
                    onSubmit={(e) => void handleBroadcastLiveAnnouncement(e)}
                    className="rounded-2xl border border-[var(--hp-border-strong)] bg-gradient-to-br from-[#0f2544] to-[#0b1c36] p-5 space-y-3"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-start gap-3">
                        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-amber-400/40 bg-amber-500/15 text-amber-300">
                          <Radio className="h-5 w-5" />
                        </div>
                        <div>
                          <h2 className="text-base font-bold text-white">Live Announcement Popup</h2>
                          <p className="mt-0.5 text-xs text-[#9CC5FF]">
                            Pops up immediately on every user&apos;s screen across the entire app.
                          </p>
                        </div>
                      </div>
                      {data.config.liveAnnouncement && (
                        <button
                          type="button"
                          disabled={broadcastBusy}
                          onClick={() => void handleClearLiveAnnouncement()}
                          className="shrink-0 rounded-lg border border-rose-400/40 bg-rose-500/15 px-2.5 py-1.5 text-[11px] font-semibold text-rose-200 hover:bg-rose-500/25 disabled:opacity-50"
                        >
                          Clear Active
                        </button>
                      )}
                    </div>

                    {data.config.liveAnnouncement && (
                      <div className="rounded-xl border border-amber-400/35 bg-amber-500/10 px-3.5 py-2 text-[11px] text-amber-100">
                        <span className="font-bold uppercase tracking-wider text-amber-300">Active now:</span>{' '}
                        <strong>{data.config.liveAnnouncement.title}</strong> — by @{data.config.liveAnnouncement.authorUsername}
                      </div>
                    )}

                    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                      <input
                        type="text"
                        required
                        value={broadcastTitle}
                        onChange={(e) => setBroadcastTitle(e.target.value)}
                        placeholder="Popup title (e.g. Big Drop Live!)"
                        className="min-h-[40px] rounded-xl border border-[var(--hp-border)] bg-[var(--hp-bg)]/90 px-3 text-xs text-white placeholder:text-white/40 sm:col-span-2"
                      />
                      <select
                        value={broadcastSeverity}
                        onChange={(e) => setBroadcastSeverity(e.target.value as 'info' | 'celebration' | 'urgent')}
                        aria-label="Announcement style"
                        className="min-h-[40px] rounded-xl border border-[var(--hp-border)] bg-[var(--hp-bg)]/90 px-3 text-xs text-white"
                      >
                        <option value="celebration">Celebration</option>
                        <option value="info">Info Notice</option>
                        <option value="urgent">Urgent Alert</option>
                      </select>
                    </div>
                    <textarea
                      rows={2}
                      required
                      value={broadcastMessage}
                      onChange={(e) => setBroadcastMessage(e.target.value)}
                      placeholder="Write the message users will see immediately..."
                      className="w-full rounded-xl border border-[var(--hp-border)] bg-[var(--hp-bg)]/90 p-3 text-xs text-white placeholder:text-white/40"
                    />
                    <div className="flex justify-end">
                      <button
                        type="submit"
                        disabled={broadcastBusy}
                        className="inline-flex min-h-[40px] items-center gap-2 rounded-xl bg-[#00CFFF] px-4 text-xs font-bold text-[#071426] transition hover:bg-[#75AFFF] disabled:opacity-50"
                      >
                        <Send className="h-3.5 w-3.5" />
                        <span>{broadcastBusy ? 'Sending...' : 'Send Immediate Popup'}</span>
                      </button>
                    </div>
                  </form>
                </div>

                {/* Upgraded KPI Stat Cards */}
                <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                  <div className="rounded-2xl border border-emerald-400/25 bg-gradient-to-br from-[#0e263f] to-[#0a1c30] p-4 shadow-sm transition hover:border-emerald-400/45">
                    <div className="flex items-center justify-between text-xs text-[var(--hp-muted)]">
                      <span>Users Online (5m)</span>
                      <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-500/15 text-emerald-400">
                        <Activity className="h-4 w-4" />
                      </span>
                    </div>
                    <div className="mt-2 font-mono-nums text-2xl font-bold text-white">{data.stats.onlineUsersCount}</div>
                    <div className="mt-0.5 text-[11px] text-emerald-400/90">Live heartbeat active</div>
                  </div>
                  <div className="rounded-2xl border border-[#1677FF]/30 bg-gradient-to-br from-[#0e263f] to-[#0a1c30] p-4 shadow-sm transition hover:border-[#00CFFF]/50">
                    <div className="flex items-center justify-between text-xs text-[var(--hp-muted)]">
                      <span>Total Signed Up</span>
                      <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#1677FF]/20 text-[#75AFFF]">
                        <Users className="h-4 w-4" />
                      </span>
                    </div>
                    <div className="mt-2 font-mono-nums text-2xl font-bold text-white">{data.stats.totalUsersCount}</div>
                    <div className="mt-0.5 text-[11px] text-[var(--hp-muted)]">Registered accounts</div>
                  </div>
                  <div className="rounded-2xl border border-[#00CFFF]/25 bg-gradient-to-br from-[#0e263f] to-[#0a1c30] p-4 shadow-sm transition hover:border-[#00CFFF]/50">
                    <div className="flex items-center justify-between text-xs text-[var(--hp-muted)]">
                      <span>Videos Uploaded</span>
                      <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#00CFFF]/15 text-[#00CFFF]">
                        <Video className="h-4 w-4" />
                      </span>
                    </div>
                    <div className="mt-2 font-mono-nums text-2xl font-bold text-white">{data.stats.totalVideosUploadedCount}</div>
                    <div className="mt-0.5 text-[11px] text-[var(--hp-muted)]">Active library clips</div>
                  </div>
                  <div className="rounded-2xl border border-amber-400/25 bg-gradient-to-br from-[#0e263f] to-[#0a1c30] p-4 shadow-sm transition hover:border-amber-400/45">
                    <div className="flex items-center justify-between text-xs text-[var(--hp-muted)]">
                      <span>Storage Used</span>
                      <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-amber-500/15 text-amber-400">
                        <HardDrive className="h-4 w-4" />
                      </span>
                    </div>
                    <div className="mt-2 font-mono-nums text-2xl font-bold text-white">
                      {formatBytesLabel(data.stats.totalStorageUsedBytes)}
                    </div>
                    <div className="mt-0.5 font-mono-nums text-[11px] text-[var(--hp-muted)]">
                      of {formatBytesLabel(data.stats.storageQuotaBytes)} quota
                    </div>
                  </div>
                </div>

                {/* Operational Alerts */}
                <div className="rounded-xl border border-[var(--hp-border)] bg-[var(--hp-surface)] p-5 space-y-3">
                  <h2 className="flex items-center gap-2 text-sm font-semibold">
                    <AlertTriangle className="h-4 w-4 text-amber-400" />
                    Operational Queue Alerts
                  </h2>
                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3 text-xs">
                    {[
                      {
                        label: 'Open Safety Reports',
                        count: data.stats.pendingReportsCount,
                        target: 'reports' as StaffSectionId,
                      },
                      {
                        label: 'Pending 15-Q Staff Apps',
                        count: data.stats.pendingStaffApplicationsCount ?? 0,
                        target: 'staffApps' as StaffSectionId,
                      },
                      {
                        label: 'Pending Appeals',
                        count: data.stats.pendingAppealsCount ?? 0,
                        target: 'enforcement' as StaffSectionId,
                      },
                      {
                        label: 'Pending 18+ Selfie+ID',
                        count: data.stats.pendingAgeVerificationsCount,
                        target: 'moderationQueue' as StaffSectionId,
                      },
                      {
                        label: 'Flagged Duplicate Videos',
                        count: data.stats.flaggedDuplicatesCount ?? 0,
                        target: 'videos' as StaffSectionId,
                      },
                      {
                        label: 'Processing / Failed Jobs',
                        count: data.stats.pendingProcessingJobsCount ?? 0,
                        target: 'systemHealth' as StaffSectionId,
                      },
                    ].map((alertItem) => {
                      const visible = navItems.some((n) => n.id === alertItem.target);
                      return (
                        <button
                          key={alertItem.label}
                          type="button"
                          disabled={!visible}
                          onClick={() => visible && selectSection(alertItem.target)}
                          className="flex min-h-[48px] items-center justify-between gap-2 rounded-lg border border-[var(--hp-border)] bg-[var(--hp-bg)] px-3.5 py-2.5 text-left hover:border-[var(--hp-brand)]/40 disabled:opacity-60"
                        >
                          <span className="font-medium text-[var(--hp-text)]">{alertItem.label}</span>
                          <span
                            className={`rounded-md px-2 py-0.5 font-mono-nums text-xs font-bold ${
                              alertItem.count > 0
                                ? 'bg-[var(--hp-brand)]/20 text-[var(--hp-brand)]'
                                : 'bg-[var(--hp-surface)] text-[var(--hp-muted)]'
                            }`}
                          >
                            {alertItem.count}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Recent Staff Summary Feed */}
                <div className="rounded-xl border border-[var(--hp-border)] bg-[var(--hp-surface)] p-5 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="text-sm font-semibold">Recent Staff &amp; Platform Activity</h2>
                    {navItems.some((n) => n.id === 'staffActivity') && (
                      <button
                        type="button"
                        onClick={() => selectSection('staffActivity')}
                        className="text-xs font-semibold text-[var(--hp-brand)] hover:underline"
                      >
                        Full Audit Log
                      </button>
                    )}
                  </div>
                  {data.auditLogs.length === 0 ? (
                    <p className="text-xs text-[var(--hp-muted)]">No audit events recorded yet.</p>
                  ) : (
                    <div className="space-y-2">
                      {data.auditLogs.slice(0, 8).map((log) => (
                        <div
                          key={log.id}
                          className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[var(--hp-border)] bg-[var(--hp-bg)] px-3.5 py-2 text-xs"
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
              </div>
            )}

            {/* SECTION 2: REPORTS */}
            {section === 'reports' && (
              <div className="space-y-5">
                {data.permissions.canTriage && (
                  <div className="rounded-xl border border-[var(--hp-border)] bg-[var(--hp-surface)] p-5 space-y-3">
                    <h2 className="text-sm font-semibold">User &amp; Video Safety Reports ({data.reports.length})</h2>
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
                              <span className="rounded border border-[var(--hp-border)] px-2 py-0.5 text-[11px] text-[var(--hp-muted)]">
                                {rep.status}
                              </span>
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
                                    ...(data.permissions.canModerate ? [{ value: 'Decision Made', label: 'Decision Made' }] : []),
                                    { value: 'Closed', label: 'Closed' },
                                  ]}
                                />
                              </div>
                              <button
                                type="button"
                                onClick={() => void handleUpdateReport(rep.id)}
                                className="min-h-[38px] rounded-lg bg-[var(--hp-brand)] px-4 text-xs font-semibold text-[var(--hp-accent-text)]"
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

                {data.searchSafety && (
                  <div className="rounded-xl border border-[var(--hp-border)] bg-[var(--hp-surface)] p-5 space-y-3">
                    <h2 className="text-sm font-semibold">Search Safety False-Positive Reports ({data.searchSafety.reports.length})</h2>
                    {data.searchSafety.reports.length === 0 ? (
                      <p className="text-xs text-[var(--hp-muted)]">No search restriction reports submitted.</p>
                    ) : (
                      <div className="space-y-3">
                        {data.searchSafety.reports.map((rep) => (
                          <div key={rep.id} className="rounded-lg border border-[var(--hp-border)] bg-[var(--hp-bg)] p-4 text-xs space-y-2">
                            <div className="flex flex-wrap justify-between gap-2">
                              <span>
                                <strong>{rep.maskedQueryPreview}</strong> · Category: {rep.queryCategory}
                              </span>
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
                                  className="min-h-[36px] flex-1 rounded-lg border border-[var(--hp-border)] bg-[var(--hp-surface)] px-3 text-xs"
                                />
                                <button
                                  type="button"
                                  onClick={() => void handleReviewSearchReport(rep.id, 'reviewed_adjusted')}
                                  className="min-h-[36px] rounded-lg bg-emerald-600 px-3 font-semibold text-white"
                                >
                                  Adjust Filter
                                </button>
                                <button
                                  type="button"
                                  onClick={() => void handleReviewSearchReport(rep.id, 'reviewed_upheld')}
                                  className="min-h-[36px] rounded-lg border border-[var(--hp-border-strong)] px-3 font-semibold"
                                >
                                  Uphold Block
                                </button>
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {data.promoteQueue && data.promoteQueue.adReports.length > 0 && (
                  <div className="rounded-xl border border-[var(--hp-border)] bg-[var(--hp-surface)] p-5 space-y-2 text-xs">
                    <h2 className="text-sm font-semibold">Sponsored Ad Reports ({data.promoteQueue.adReports.length})</h2>
                    {data.promoteQueue.adReports.map((rep) => (
                      <div key={rep.id} className="rounded-lg border border-[var(--hp-border)] bg-[var(--hp-bg)] px-3 py-2">
                        <strong>{rep.reason}</strong> by @{rep.reporterUsername} {rep.details ? `— ${rep.details}` : ''}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* SECTION 3: USERS LOOKUP & ACCOUNT STANDING */}
            {section === 'users' && (
              <div className="rounded-xl border border-[var(--hp-border)] bg-[var(--hp-surface)] p-5 space-y-4">
                <div className="flex flex-wrap items-center gap-3">
                  <div className="relative flex-1 min-w-[200px]">
                    <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--hp-muted)]" />
                    <input
                      type="text"
                      value={userSearchQuery}
                      onChange={(e) => setUserSearchQuery(e.target.value)}
                      placeholder="Lookup by @username, display name, email, or user ID..."
                      className="min-h-[42px] w-full rounded-lg border border-[var(--hp-border)] bg-[var(--hp-bg)] pl-9 pr-3 text-xs"
                    />
                  </div>
                  <div className="w-44">
                    <CustomSelect
                      value={userStandingFilter}
                      onChange={(v) => setUserStandingFilter(v as typeof userStandingFilter)}
                      options={[
                        { value: 'all', label: 'All Standings' },
                        { value: 'normal', label: 'Normal Standing' },
                        { value: 'limited', label: 'Limited' },
                        { value: 'suspended', label: 'Suspended' },
                      ]}
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => void loadUsers()}
                    className="min-h-[42px] rounded-lg bg-[var(--hp-brand)] px-4 text-xs font-semibold text-[var(--hp-accent-text)]"
                  >
                    Search Users
                  </button>
                </div>

                {usersLoading ? (
                  <div className="flex items-center gap-2 py-6 text-xs text-[var(--hp-muted)]">
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>Querying user accounts...</span>
                  </div>
                ) : userRows.length === 0 ? (
                  <p className="text-xs text-[var(--hp-muted)]">No matching accounts found.</p>
                ) : (
                  <div className="space-y-3">
                    {userRows.map((u) => (
                      <div key={u.id} className="rounded-xl border border-[var(--hp-border)] bg-[var(--hp-bg)] p-4 space-y-3 text-xs">
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div>
                            <div className="flex flex-wrap items-center gap-2 text-sm font-semibold">
                              <span>{u.displayName}</span>
                              <span className="text-[var(--hp-muted)] font-normal">@{u.username}</span>
                              <span className="rounded border border-[var(--hp-border)] px-2 py-0.5 text-[11px] text-[var(--hp-brand)]">
                                {formatRoleLabel(u.role)}
                              </span>
                            </div>
                            <div className="mt-1 flex flex-wrap gap-3 text-[11px] text-[var(--hp-muted)] font-mono-nums">
                              <span>Standing: <strong className="text-[var(--hp-text)] uppercase">{u.accountState}</strong></span>
                              <span>Age: <strong className="text-[var(--hp-text)]">{u.ageCategory}</strong></span>
                              <span>Uploads: {u.uploadsCount}</span>
                              <span>Enforcements: {u.enforcementCount}</span>
                              <span>Joined: {new Date(u.createdAt).toLocaleDateString()}</span>
                            </div>
                            {u.restrictionReason && (
                              <p className="mt-1 text-[11px] text-[var(--hp-warn-text)]">Active Restriction: {u.restrictionReason}</p>
                            )}
                          </div>
                        </div>

                        {(data.permissions.canModerate || data.permissions.isFounder) && u.role !== 'founder' && (
                          <div className="flex flex-wrap items-center gap-2 border-t border-[var(--hp-border)] pt-3">
                            <input
                              type="text"
                              value={userActionReason[u.id] || ''}
                              onChange={(e) => setUserActionReason((p) => ({ ...p, [u.id]: e.target.value }))}
                              placeholder="Reason for warning / limit / suspension..."
                              className="min-h-[36px] flex-1 min-w-[180px] rounded-lg border border-[var(--hp-border)] bg-[var(--hp-surface)] px-3 text-xs"
                            />
                            <button
                              type="button"
                              onClick={() => void handleUserAction(u.id, 'warn')}
                              className="min-h-[36px] rounded-lg border border-[var(--hp-border)] px-3 font-semibold hover:bg-[var(--hp-surface)]"
                            >
                              Warn
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleUserAction(u.id, 'limit')}
                              className="min-h-[36px] rounded-lg border border-amber-500/40 bg-amber-500/15 px-3 font-semibold text-amber-200"
                            >
                              Limit 24h
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleUserAction(u.id, 'suspend')}
                              className="min-h-[36px] rounded-lg border border-[var(--hp-danger-border)] bg-[var(--hp-danger-bg)] px-3 font-semibold text-[var(--hp-danger-text)]"
                            >
                              Suspend
                            </button>
                            {u.accountState !== 'normal' && (
                              <button
                                type="button"
                                onClick={() => void handleUserAction(u.id, 'restore')}
                                className="min-h-[36px] rounded-lg bg-emerald-600 px-3 font-semibold text-white"
                              >
                                Restore Standing
                              </button>
                            )}

                            {data.permissions.isFounder && (
                              <div className="flex items-center gap-1.5">
                                <div className="w-40">
                                  <CustomSelect
                                    value={userRoleDraft[u.id] || u.role}
                                    onChange={(val) => setUserRoleDraft((p) => ({ ...p, [u.id]: val as PlatformRole }))}
                                    options={[
                                      { value: 'standard', label: 'Standard User' },
                                      { value: 'approved_creator', label: 'Creator Beta' },
                                      { value: 'triage_junior', label: 'Junior Triage' },
                                      { value: 'triage_member', label: 'Triage Team' },
                                      { value: 'triage_lead', label: 'Triage Lead' },
                                      { value: 'support', label: 'Support' },
                                      { value: 'moderator', label: 'Moderator' },
                                      { value: 'developer', label: 'Developer' },
                                      { value: 'administrator', label: 'Administrator' },
                                      { value: 'executive', label: 'Executive' },
                                    ]}
                                  />
                                </div>
                                <button
                                  type="button"
                                  onClick={() => void handleUserAction(u.id, 'update_role', userRoleDraft[u.id] || u.role)}
                                  className="min-h-[36px] rounded-lg bg-[var(--hp-brand)] px-3 font-semibold text-[var(--hp-accent-text)]"
                                >
                                  Set Role
                                </button>
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* SECTION 4: VIDEO MANAGEMENT & VIRAL PUSH */}
            {section === 'videos' && (
              <div className="rounded-xl border border-[var(--hp-border)] bg-[var(--hp-surface)] p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-sm font-semibold">Catalog Video Management ({videoTotalCount} matching)</h2>
                    <p className="text-xs text-[var(--hp-muted)]">
                      Manage direct HopPic uploads separately from external indexed edits, review duplicate flags, or trigger one-time viral spotlights.
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
                  <input
                    type="text"
                    value={videoSearchQuery}
                    onChange={(e) => setVideoSearchQuery(e.target.value)}
                    placeholder="Filter title, @creator, sound..."
                    className="min-h-[42px] rounded-lg border border-[var(--hp-border)] bg-[var(--hp-bg)] px-3 text-xs"
                  />
                  <CustomSelect
                    value={videoStorageFilter}
                    onChange={(v) => setVideoStorageFilter(v as typeof videoStorageFilter)}
                    options={[
                      { value: 'all', label: 'All Storage Classes' },
                      { value: 'direct_upload', label: 'Direct HopPic Uploads' },
                      { value: 'external_index', label: 'External Indexed Edits' },
                    ]}
                  />
                  <CustomSelect
                    value={videoCategoryFilter}
                    onChange={setVideoCategoryFilter}
                    options={[
                      { value: 'all', label: 'All Edit Categories' },
                      ...EDIT_CATEGORIES.map((cat) => ({ value: cat, label: cat })),
                    ]}
                  />
                  <CustomSelect
                    value={videoStatusFilter}
                    onChange={(v) => setVideoStatusFilter(v as typeof videoStatusFilter)}
                    options={[
                      { value: 'all', label: 'All Statuses' },
                      { value: 'active', label: 'Active' },
                      { value: 'restricted', label: 'Safety Restricted' },
                      { value: 'duplicate', label: 'Duplicate Flagged' },
                      { value: 'broken', label: 'Broken Embeds' },
                      { value: 'archived', label: 'Archived' },
                    ]}
                  />
                </div>

                {videosLoading ? (
                  <div className="flex items-center gap-2 py-6 text-xs text-[var(--hp-muted)]">
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>Loading catalog...</span>
                  </div>
                ) : videoRows.length === 0 ? (
                  <p className="text-xs text-[var(--hp-muted)]">No videos match the selected filters.</p>
                ) : (
                  <div className="space-y-2.5">
                    {videoRows.map((v) => (
                      <div key={v.id} className="rounded-lg border border-[var(--hp-border)] bg-[var(--hp-bg)] p-3.5 text-xs space-y-2">
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div className="min-w-0 flex-1">
                            <button
                              type="button"
                              onClick={() => onOpenVideoInFeed(v.id)}
                              className="text-left text-sm font-semibold text-[var(--hp-text)] hover:underline"
                            >
                              {v.title}
                            </button>
                            <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px] text-[var(--hp-muted)] font-mono-nums">
                              <span>@{v.creatorUsername}</span>
                              <span>· {v.storageClass === 'direct_upload' ? 'HopPic Direct Upload' : `External (${v.externalPlatform || 'Index'})`}</span>
                              {v.editCategory && <span>· {v.editCategory}</span>}
                              <span>· {v.viewsCount} views</span>
                              <span>· Quality {v.editQualityScore ?? 0}</span>
                            </div>
                          </div>
                          <div className="flex flex-wrap gap-1.5">
                            {v.viralBoostActive && (
                              <span className="rounded bg-amber-500/20 px-2 py-0.5 text-[10px] font-semibold text-amber-300">
                                Viral Active
                              </span>
                            )}
                            {v.safetyClass === 'restricted' && (
                              <span className="rounded bg-red-500/20 px-2 py-0.5 text-[10px] font-semibold text-red-300">
                                Restricted
                              </span>
                            )}
                            {v.duplicateFlagged && (
                              <span className="rounded bg-amber-500/20 px-2 py-0.5 text-[10px] font-semibold text-amber-300">
                                Duplicate Review
                              </span>
                            )}
                          </div>
                        </div>

                        <div className="flex flex-wrap gap-2 pt-1">
                          {data.permissions.canPushViral && (
                            <button
                              type="button"
                              onClick={() => void handleVideoAction(v.id, v.viralBoostActive ? 'clear_viral' : 'make_viral')}
                              className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-[var(--hp-brand)]/40 bg-[var(--hp-brand)]/15 px-3 font-semibold text-[var(--hp-brand)]"
                            >
                              <Flame className="h-3.5 w-3.5" />
                              <span>{v.viralBoostActive ? 'Clear Viral' : 'Make Viral (Once)'}</span>
                            </button>
                          )}
                          {(data.permissions.canModerate || data.permissions.isFounder) && (
                            <>
                              {v.safetyClass !== 'restricted' ? (
                                <button
                                  type="button"
                                  onClick={() => void handleVideoAction(v.id, 'restrict')}
                                  className="min-h-[34px] rounded-lg border border-[var(--hp-border)] px-3 font-semibold hover:bg-[var(--hp-surface)]"
                                >
                                  Restrict
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => void handleVideoAction(v.id, 'restore')}
                                  className="min-h-[34px] rounded-lg bg-emerald-600 px-3 font-semibold text-white"
                                >
                                  Restore
                                </button>
                              )}
                              {v.duplicateFlagged && (
                                <button
                                  type="button"
                                  onClick={() => void handleVideoAction(v.id, 'clear_duplicate')}
                                  className="min-h-[34px] rounded-lg border border-[var(--hp-border)] px-3 font-semibold"
                                >
                                  Clear Duplicate Flag
                                </button>
                              )}
                              {confirmRemoveVideoId === v.id ? (
                                <div className="flex items-center gap-1.5">
                                  <button
                                    type="button"
                                    onClick={() => void handleVideoAction(v.id, 'remove')}
                                    className="min-h-[34px] rounded-lg bg-red-600 px-3 font-semibold text-white"
                                  >
                                    Confirm Delete
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setConfirmRemoveVideoId(null)}
                                    className="min-h-[34px] rounded-lg border border-[var(--hp-border)] px-2.5"
                                  >
                                    Cancel
                                  </button>
                                </div>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => setConfirmRemoveVideoId(v.id)}
                                  className="min-h-[34px] rounded-lg border border-[var(--hp-danger-border)] bg-[var(--hp-danger-bg)] px-3 font-semibold text-[var(--hp-danger-text)]"
                                >
                                  Remove Video
                                </button>
                              )}
                            </>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* SECTION 5: 15-QUESTION STAFF APPLICATIONS */}
            {section === 'staffApps' && data.permissions.canReviewStaffApplications && (
              <div className="rounded-xl border border-[var(--hp-border)] bg-[var(--hp-surface)] p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="text-sm font-semibold">15-Question Staff Applications</h2>
                    <p className="mt-0.5 text-xs text-[var(--hp-muted)]">
                      Accepting an application never automatically grants permissions. Internal notes are visible to reviewers only and never exposed to applicants.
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
                            ? 'bg-[var(--hp-brand)] text-[var(--hp-accent-text)]'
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

                          <div className="grid grid-cols-1 gap-2 border-t border-[var(--hp-border)] pt-3 sm:grid-cols-2">
                            <input
                              type="text"
                              placeholder="Private internal staff reviewer note (never shown to applicant)..."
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
                                  className="min-h-[38px] rounded-lg bg-[var(--hp-brand)] px-4 text-xs font-semibold text-[var(--hp-accent-text)] hover:opacity-90"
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

            {/* SECTION 6: MODERATION QUEUE (18+ Verification, Creator Beta, 10-Q Teams, Promote Campaigns) */}
            {section === 'moderationQueue' && (
              <div className="space-y-4">
                <div className="flex flex-wrap gap-1.5 rounded-xl border border-[var(--hp-border)] bg-[var(--hp-surface)] p-1.5">
                  {data.permissions.canReviewAgeVerification && (
                    <button
                      type="button"
                      onClick={() => setModQueueSubTab('age')}
                      className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-lg px-3.5 text-xs font-semibold ${
                        modQueueSubTab === 'age' ? 'bg-[var(--hp-brand)] text-[var(--hp-accent-text)]' : 'text-[var(--hp-muted)]'
                      }`}
                    >
                      <UserCheck className="h-3.5 w-3.5" />
                      18+ Selfie+ID ({data.stats.pendingAgeVerificationsCount})
                    </button>
                  )}
                  {data.permissions.canReviewCreator && (
                    <button
                      type="button"
                      onClick={() => setModQueueSubTab('creators')}
                      className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-lg px-3.5 text-xs font-semibold ${
                        modQueueSubTab === 'creators' ? 'bg-[var(--hp-brand)] text-[var(--hp-accent-text)]' : 'text-[var(--hp-muted)]'
                      }`}
                    >
                      <Sparkles className="h-3.5 w-3.5" />
                      Creator Beta ({data.stats.pendingCreatorAppsCount})
                    </button>
                  )}
                  {data.permissions.isFounder && (
                    <button
                      type="button"
                      onClick={() => setModQueueSubTab('teams')}
                      className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-lg px-3.5 text-xs font-semibold ${
                        modQueueSubTab === 'teams' ? 'bg-[var(--hp-brand)] text-[var(--hp-accent-text)]' : 'text-[var(--hp-muted)]'
                      }`}
                    >
                      <Award className="h-3.5 w-3.5" />
                      10-Q Team Apps ({data.stats.pendingTeamAppsCount})
                    </button>
                  )}
                  {data.promoteQueue && (
                    <button
                      type="button"
                      onClick={() => setModQueueSubTab('promote')}
                      className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-lg px-3.5 text-xs font-semibold ${
                        modQueueSubTab === 'promote' ? 'bg-[var(--hp-brand)] text-[var(--hp-accent-text)]' : 'text-[var(--hp-muted)]'
                      }`}
                    >
                      <Megaphone className="h-3.5 w-3.5" />
                      Promote Campaigns ({data.stats.pendingPromotionsCount ?? 0})
                    </button>
                  )}
                </div>

                {modQueueSubTab === 'age' && data.permissions.canReviewAgeVerification && (
                  <div className="rounded-xl border border-[var(--hp-border)] bg-[var(--hp-surface)] p-5 space-y-4">
                    <div className="rounded-lg border border-[var(--hp-border-strong)] bg-[var(--hp-bg)] p-3.5 text-xs text-[var(--hp-muted)]">
                      <strong className="text-[var(--hp-text)]">Human-Only 18+ Privacy Policy:</strong> No AI processes these images, nothing is shared or sold, and both photos are permanently purged immediately after your decision.
                    </div>
                    {data.ageVerifications.filter((a) => a.status === 'pending').length === 0 ? (
                      <p className="text-xs text-[var(--hp-muted)]">No pending 18+ Selfie &amp; ID reviews right now.</p>
                    ) : (
                      <div className="space-y-4">
                        {data.ageVerifications
                          .filter((a) => a.status === 'pending')
                          .map((sub) => (
                            <div key={sub.id} className="rounded-lg border border-[var(--hp-border)] bg-[var(--hp-bg)] p-4 space-y-3">
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <div className="text-sm font-semibold">{sub.displayName} (@{sub.username})</div>
                                <span className="text-xs text-[var(--hp-muted)]">Submitted {new Date(sub.createdAt).toLocaleString()}</span>
                              </div>
                              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                                <div>
                                  <div className="mb-1 text-[11px] font-medium text-[var(--hp-muted)]">Selfie</div>
                                  {sub.selfieDataUrl ? <img src={sub.selfieDataUrl} alt="Applicant selfie" className="h-44 w-full rounded-lg border border-[var(--hp-border)] object-cover" /> : null}
                                </div>
                                <div>
                                  <div className="mb-1 text-[11px] font-medium text-[var(--hp-muted)]">Government / Photo ID</div>
                                  {sub.idDocumentDataUrl ? <img src={sub.idDocumentDataUrl} alt="Applicant ID document" className="h-44 w-full rounded-lg border border-[var(--hp-border)] object-cover" /> : null}
                                </div>
                              </div>
                              <div className="flex flex-wrap gap-2">
                                <button type="button" onClick={() => void handleReviewAge(sub.id, 'approved')} className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-emerald-600 px-4 text-xs font-semibold text-white">
                                  <CheckCircle2 className="h-3.5 w-3.5" />
                                  Approve 18+ &amp; Purge Photos
                                </button>
                                <button type="button" onClick={() => void handleReviewAge(sub.id, 'declined')} className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-[var(--hp-danger-border)] bg-[var(--hp-danger-bg)] px-4 text-xs font-semibold text-[var(--hp-danger-text)]">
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

                {modQueueSubTab === 'creators' && data.permissions.canReviewCreator && (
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
                                <button type="button" onClick={() => void handleReviewCreator(app.id, 'approved')} className="min-h-[34px] rounded-lg bg-emerald-600 px-3 text-xs font-semibold text-white">
                                  Approve Creator Beta
                                </button>
                                <button type="button" onClick={() => void handleReviewCreator(app.id, 'revoked')} className="min-h-[34px] rounded-lg border border-[var(--hp-danger-border)] bg-[var(--hp-danger-bg)] px-3 text-xs font-semibold text-[var(--hp-danger-text)]">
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

                {modQueueSubTab === 'teams' && data.permissions.isFounder && (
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
                                  <div className="text-sm font-semibold">@{app.username} → {TEAM_CATALOG[app.teamId]?.name || app.teamId}</div>
                                  <div className="text-xs text-[var(--hp-muted)]">
                                    Status: <strong className="text-[var(--hp-text)]">{app.status}</strong> · Submitted {new Date(app.createdAt).toLocaleDateString()}
                                  </div>
                                </div>
                                <button type="button" onClick={() => setExpandedTeamAppId(expanded ? null : app.id)} className="min-h-[34px] rounded-lg border border-[var(--hp-border)] px-3 text-xs font-semibold">
                                  {expanded ? 'Hide 10 Answers' : 'Inspect 10 Answers'}
                                </button>
                              </div>
                              {expanded && (
                                <div className="space-y-2 border-t border-[var(--hp-border)] pt-3">
                                  {app.answers.map((qa, idx) => (
                                    <div key={idx} className="rounded-md border border-[var(--hp-border)] bg-[var(--hp-surface)] p-2.5 text-xs">
                                      <div className="font-semibold text-[var(--hp-text)]">Q{idx + 1}: {qa.question}</div>
                                      <div className="mt-1 text-[var(--hp-muted)]">{qa.answer}</div>
                                    </div>
                                  ))}
                                </div>
                              )}
                              {app.status === 'pending' && (
                                <div className="flex flex-wrap gap-2">
                                  <button type="button" onClick={() => void handleReviewTeam(app.id, 'approved')} className="min-h-[36px] rounded-lg bg-emerald-600 px-4 text-xs font-semibold text-white">
                                    Approve &amp; Grant Team Permissions
                                  </button>
                                  <button type="button" onClick={() => void handleReviewTeam(app.id, 'declined')} className="min-h-[36px] rounded-lg border border-[var(--hp-danger-border)] bg-[var(--hp-danger-bg)] px-4 text-xs font-semibold text-[var(--hp-danger-text)]">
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

                {modQueueSubTab === 'promote' && data.promoteQueue && (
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
                                className="min-h-[36px] flex-1 rounded-lg border border-[var(--hp-border)] bg-[var(--hp-surface)] px-3 text-xs"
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
                )}
              </div>
            )}

            {/* SECTION 7: ENFORCEMENT HISTORY & APPEALS */}
            {section === 'enforcement' && (data.permissions.canModerate || data.permissions.isFounder) && (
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
                  <button type="submit" className="min-h-[40px] rounded-lg bg-[var(--hp-brand)] px-5 text-xs font-semibold text-[var(--hp-accent-text)]">
                    Record Enforcement Decision
                  </button>
                </form>

                <div className="rounded-xl border border-[var(--hp-border)] bg-[var(--hp-surface)] p-5 space-y-3">
                  <h2 className="text-sm font-semibold">Enforcement History &amp; Independent Appeals Queue</h2>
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
                          <div className="text-[11px] text-[var(--hp-muted)] font-mono-nums">
                            Issued by @{rec.actorUsername} · {new Date(rec.createdAt).toLocaleString()}
                          </div>
                          {rec.appealStatus === 'pending' && (
                            <div className="mt-2 rounded-lg border border-[var(--hp-border-strong)] bg-[var(--hp-surface)] p-3 space-y-2">
                              <div><strong className="text-[var(--hp-text)]">User Appeal:</strong> {rec.appealReason}</div>
                              <input
                                type="text"
                                value={appealNotes[rec.id] || ''}
                                onChange={(e) => setAppealNotes((p) => ({ ...p, [rec.id]: e.target.value }))}
                                placeholder="Independent review outcome explanation..."
                                className="min-h-[38px] w-full rounded-lg border border-[var(--hp-border)] bg-[var(--hp-bg)] px-3 text-xs"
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

            {/* SECTION 8: PLATFORM ANALYTICS & INDEXER */}
            {section === 'analytics' && (
              <div className="space-y-5">
                {analyticsLoading && !analytics ? (
                  <div className="flex items-center gap-2 rounded-xl border border-[var(--hp-border)] bg-[var(--hp-surface)] p-6 text-xs text-[var(--hp-muted)]">
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>Computing platform analytics...</span>
                  </div>
                ) : analytics ? (
                  <>
                    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                      <div className="rounded-xl border border-[var(--hp-border)] bg-[var(--hp-surface)] p-4">
                        <div className="text-xs text-[var(--hp-muted)]">Direct HopPic Uploads</div>
                        <div className="mt-1.5 font-mono-nums text-2xl font-bold">{analytics.directUploadedVideos}</div>
                      </div>
                      <div className="rounded-xl border border-[var(--hp-border)] bg-[var(--hp-surface)] p-4">
                        <div className="text-xs text-[var(--hp-muted)]">External Indexed Videos</div>
                        <div className="mt-1.5 font-mono-nums text-2xl font-bold">{analytics.externalIndexedVideos}</div>
                      </div>
                      <div className="rounded-xl border border-[var(--hp-border)] bg-[var(--hp-surface)] p-4">
                        <div className="text-xs text-[var(--hp-muted)]">Edit Catalog Count</div>
                        <div className="mt-1.5 font-mono-nums text-2xl font-bold text-[var(--hp-brand)]">{analytics.editVideosCount}</div>
                      </div>
                      <div className="rounded-xl border border-[var(--hp-border)] bg-[var(--hp-surface)] p-4">
                        <div className="text-xs text-[var(--hp-muted)]">Total Views · Saves</div>
                        <div className="mt-1.5 font-mono-nums text-lg font-bold">
                          {analytics.totalViews.toLocaleString()} · {analytics.totalSaves.toLocaleString()}
                        </div>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                      <div className="rounded-xl border border-[var(--hp-border)] bg-[var(--hp-surface)] p-5 space-y-3">
                        <h3 className="text-sm font-semibold">Edit Categories Breakdown</h3>
                        <div className="space-y-2 text-xs">
                          {analytics.categoryBreakdown.length === 0 ? (
                            <p className="text-[var(--hp-muted)]">No categorized edits indexed yet.</p>
                          ) : (
                            analytics.categoryBreakdown.map((row) => (
                              <div key={row.category} className="flex items-center justify-between gap-2 rounded-lg border border-[var(--hp-border)] bg-[var(--hp-bg)] px-3 py-2">
                                <span className="font-medium text-[var(--hp-text)]">{row.category}</span>
                                <span className="font-mono-nums text-[var(--hp-muted)]">
                                  {row.count} edits · {row.totalViews.toLocaleString()} views
                                </span>
                              </div>
                            ))
                          )}
                        </div>
                      </div>

                      <div className="rounded-xl border border-[var(--hp-border)] bg-[var(--hp-surface)] p-5 space-y-3">
                        <h3 className="text-sm font-semibold">Last 7 Days Upload &amp; Index Activity</h3>
                        <div className="space-y-2 text-xs">
                          {analytics.uploadsLast7Days.map((day) => (
                            <div key={day.date} className="flex items-center justify-between gap-2 rounded-lg border border-[var(--hp-border)] bg-[var(--hp-bg)] px-3 py-2 font-mono-nums">
                              <span className="text-[var(--hp-muted)]">{day.date}</span>
                              <span>Direct: <strong>{day.directUploads}</strong> · External: <strong>{day.externalIndexed}</strong></span>
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>
                  </>
                ) : null}

                {data.indexer && (
                  <div className="rounded-xl border border-[var(--hp-border)] bg-[var(--hp-surface)] p-5 space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <h2 className="text-sm font-semibold">Discovery Catalog Indexer</h2>
                        <p className="text-xs text-[var(--hp-muted)]">
                          Normalizes topics, edit categories, duplicate fingerprints, and broken external embeds.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => void handleRunIndexer()}
                        className="min-h-[40px] rounded-lg bg-[var(--hp-brand)] px-4 text-xs font-semibold text-[var(--hp-accent-text)] hover:opacity-90"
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
                  </div>
                )}
              </div>
            )}

            {/* SECTION 9: SYSTEM HEALTH & VIDEO PROCESSING JOBS */}
            {section === 'systemHealth' && (
              <div className="space-y-5">
                {healthLoading && !systemHealth ? (
                  <div className="flex items-center gap-2 rounded-xl border border-[var(--hp-border)] bg-[var(--hp-surface)] p-6 text-xs text-[var(--hp-muted)]">
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>Checking storage, database, CDN &amp; processing queue...</span>
                  </div>
                ) : systemHealth ? (
                  <>
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4 text-xs">
                      <div className="rounded-xl border border-[var(--hp-border)] bg-[var(--hp-surface)] p-4">
                        <div className="text-[var(--hp-muted)]">Edge / API Runtime</div>
                        <div className="mt-1 text-base font-bold text-[var(--hp-text)]">
                          {systemHealth.runtime === 'cloudflare_worker' ? 'Cloudflare Worker' : 'Node.js Express'}
                        </div>
                        <div className="mt-0.5 text-emerald-400 font-semibold uppercase">{systemHealth.status}</div>
                      </div>
                      <div className="rounded-xl border border-[var(--hp-border)] bg-[var(--hp-surface)] p-4">
                        <div className="text-[var(--hp-muted)]">Database Layer</div>
                        <div className="mt-1 text-base font-bold text-[var(--hp-text)]">{systemHealth.database.provider}</div>
                        <div className="mt-0.5 text-[var(--hp-muted)] font-mono-nums">{systemHealth.database.schemaVersion}</div>
                      </div>
                      <div className="rounded-xl border border-[var(--hp-border)] bg-[var(--hp-surface)] p-4">
                        <div className="text-[var(--hp-muted)]">Object Storage &amp; CDN</div>
                        <div className="mt-1 text-base font-bold text-[var(--hp-text)]">{systemHealth.objectStorage.activeProvider}</div>
                        <div className="mt-0.5 text-[var(--hp-muted)] font-mono-nums">
                          Direct Cap: {formatBytesLabel(systemHealth.objectStorage.maxDirectUploadBytes)}
                        </div>
                      </div>
                      <div className="rounded-xl border border-[var(--hp-border)] bg-[var(--hp-surface)] p-4">
                        <div className="text-[var(--hp-muted)]">Metadata Cache Hit Rate</div>
                        <div className="mt-1 font-mono-nums text-base font-bold text-[var(--hp-brand)]">
                          {systemHealth.cacheAndBandwidth.hitRatePct.toFixed(1)}%
                        </div>
                        <div className="mt-0.5 text-[var(--hp-muted)] font-mono-nums">
                          Bandwidth: {formatBytesLabel(systemHealth.cacheAndBandwidth.bandwidthServedBytes)}
                        </div>
                      </div>
                    </div>

                    <div className="rounded-xl border border-[var(--hp-border)] bg-[var(--hp-surface)] p-5 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <h2 className="text-sm font-semibold">Background Video Processing Queue</h2>
                        <div className="flex gap-3 font-mono-nums text-xs text-[var(--hp-muted)]">
                          <span>Ready: <strong className="text-emerald-400">{systemHealth.processingQueue.readyCount}</strong></span>
                          <span>Pending: <strong>{systemHealth.processingQueue.pendingCount}</strong></span>
                          <span>Failed: <strong className="text-red-400">{systemHealth.processingQueue.failedCount}</strong></span>
                        </div>
                      </div>

                      {systemHealth.processingQueue.recentJobs.length === 0 ? (
                        <p className="text-xs text-[var(--hp-muted)]">No video processing jobs recorded in this environment yet.</p>
                      ) : (
                        <div className="space-y-2 text-xs">
                          {systemHealth.processingQueue.recentJobs.map((job) => (
                            <div key={job.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[var(--hp-border)] bg-[var(--hp-bg)] px-3.5 py-2.5">
                              <div className="min-w-0">
                                <div className="font-semibold text-[var(--hp-text)]">
                                  {job.videoTitle} <span className="text-[var(--hp-muted)] font-normal">({job.jobType})</span>
                                </div>
                                <div className="text-[11px] text-[var(--hp-muted)] font-mono-nums">
                                  {job.storageClass} · Status: <strong>{job.status}</strong> · Attempts: {job.attempts}
                                  {job.lastError ? ` · Error: ${job.lastError}` : ''}
                                </div>
                              </div>
                              {(job.status === 'failed' || job.status === 'pending') &&
                                (data.permissions.canManageEngineering || data.permissions.isFounder) && (
                                  <button
                                    type="button"
                                    onClick={() => void handleRetryProcessingJob(job.id)}
                                    className="min-h-[34px] rounded-lg bg-[var(--hp-brand)] px-3 text-xs font-semibold text-[var(--hp-accent-text)]"
                                  >
                                    Retry Job
                                  </button>
                                )}
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </>
                ) : null}
              </div>
            )}

            {/* SECTION 10: STAFF ACTIVITY AUDIT LOG */}
            {section === 'staffActivity' && (
              <div className="rounded-xl border border-[var(--hp-border)] bg-[var(--hp-surface)] p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-sm font-semibold">Auditable Staff Action Log ({data.auditLogs.length})</h2>
                    <p className="text-xs text-[var(--hp-muted)]">
                      Records sensitive staff actions, acting account, target record, and UTC timestamp.
                    </p>
                  </div>
                  <input
                    type="text"
                    value={activityFilter}
                    onChange={(e) => setActivityFilter(e.target.value)}
                    placeholder="Filter by @staff, action, or target..."
                    className="min-h-[38px] w-64 rounded-lg border border-[var(--hp-border)] bg-[var(--hp-bg)] px-3 text-xs"
                  />
                </div>
                <div className="space-y-2 max-h-[540px] overflow-y-auto">
                  {data.auditLogs
                    .filter((l) => {
                      const q = activityFilter.trim().toLowerCase();
                      if (!q) return true;
                      return (
                        l.action.toLowerCase().includes(q) ||
                        l.actorUsername.toLowerCase().includes(q) ||
                        l.summary.toLowerCase().includes(q)
                      );
                    })
                    .map((log) => (
                      <div key={log.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[var(--hp-border)] bg-[var(--hp-bg)] px-3.5 py-2.5 text-xs">
                        <div className="min-w-0">
                          <span className="font-semibold text-[var(--hp-text)]">{log.action}</span>{' '}
                          <span className="text-[var(--hp-muted)]">by @{log.actorUsername} · {log.summary}</span>
                        </div>
                        <span className="font-mono-nums text-[11px] text-[var(--hp-muted)]">
                          {new Date(log.createdAt).toLocaleString()}
                        </span>
                      </div>
                    ))}
                </div>
              </div>
            )}

            {/* SECTION 10.2: MODERATION HQ (TRAINING & HANDBOOK) */}
            {section === 'moderationHq' && (
              <ModerationHqView
                defaultTab="training"
                isStaffMember
                onJumpToSection={(s) => selectSection(s as StaffSectionId)}
              />
            )}

            {/* SECTION 10.3: CROSS-TEAM OPERATIONS */}
            {section === 'teamOps' && (
              <ModerationHqView
                defaultTab="operations"
                isStaffMember
                onJumpToSection={(s) => selectSection(s as StaffSectionId)}
              />
            )}

            {/* SECTION 10.5: SEARCH INDEXING & SEO STUDIO */}
            {section === 'seo' && (
              <StaffSeoStudioCard
                config={data.config}
                isFounder={Boolean(data.permissions.isFounder)}
                onConfigUpdated={(cfg) => {
                  setData((prev) => (prev ? { ...prev, config: cfg } : prev));
                  onConfigUpdatedRef.current(cfg);
                }}
              />
            )}

            {/* SECTION 11: SETTINGS (Search Safety, Regional Compliance, Shield & Backup) */}
            {section === 'settings' && (
              <div className="space-y-5">
                <div className="rounded-xl border border-[var(--hp-border)] bg-[var(--hp-surface)] p-5">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h3 className="text-sm font-bold text-[var(--hp-text)]">
                        App Releases &amp; LIVE Stream Maintenance
                      </h3>
                      <p className="mt-0.5 text-xs text-[var(--hp-muted)]">
                        Pushing to <code className="font-mono">main</code> on GitHub automatically builds &amp; publishes Android APK, iOS IPA, Windows, macOS &amp; Linux installers to GitHub Releases. Download the APK there to upload or link it here.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={async () => {
                        try {
                          const res = await apiRequest<{ purgedStreams: number; purgedComments: number }>(
                            '/api/live/streams/purge-all',
                            { method: 'DELETE' },
                          );
                          setActionMsg(
                            `Purged ${res.purgedStreams} live streams and ${res.purgedComments} live comments.`,
                          );
                        } catch {
                          setActionMsg('Could not purge live streams.');
                        }
                      }}
                      className="rounded-lg border border-rose-500/40 bg-rose-500/15 px-3.5 py-2 text-xs font-bold text-rose-300 hover:bg-rose-500/25"
                    >
                      Purge All Old LIVE Streams
                    </button>
                  </div>
                </div>
                {data.searchSafety && (
                  <div className="rounded-xl border border-[var(--hp-border)] bg-[var(--hp-surface)] p-5 space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h2 className="flex items-center gap-2 text-sm font-semibold">
                          <SearchCheck className="h-4 w-4 text-[var(--hp-brand)]" />
                          Search Safety Policy Configuration
                        </h2>
                        <p className="text-xs text-[var(--hp-muted)]">
                          Aggregate blocked queries: <strong className="font-mono-nums">{data.searchSafety.stats.totalBlocked}</strong>
                        </p>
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
                )}

                {data.regionCompliance && (
                  <form onSubmit={handleSaveRegionPolicy} className="rounded-xl border border-[var(--hp-border)] bg-[var(--hp-surface)] p-5 space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h2 className="flex items-center gap-2 text-sm font-semibold">
                          <Globe2 className="h-4 w-4 text-[var(--hp-brand)]" />
                          Country Compliance &amp; Feature Gates
                        </h2>
                        <p className="text-xs text-[var(--hp-muted)]">
                          Only legal-review approved active rules take effect. Raw IP addresses are never stored.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => void handlePreviewRegion(regCountry)}
                        className="min-h-[36px] rounded-lg border border-[var(--hp-border-strong)] px-3 text-xs font-medium"
                      >
                        Preview Region ({regCountry})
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
                        className="min-h-[44px] self-end rounded-lg border border-[var(--hp-border)] bg-[var(--hp-bg)] px-3 text-xs"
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
                      <ToggleSwitch checked={regEnabled} onChange={setRegEnabled} label="Policy Enabled" description="Activate feature restrictions for this country" />
                      <ToggleSwitch checked={regLegalApproved} onChange={setRegLegalApproved} label="Legal Review Approved" description="Required before rules apply to users" />
                    </div>
                    <input
                      type="text"
                      value={regLegalNote}
                      onChange={(e) => setRegLegalNote(e.target.value)}
                      placeholder="Legal sign-off / regulation reference..."
                      className="min-h-[40px] w-full rounded-lg border border-[var(--hp-border)] bg-[var(--hp-bg)] px-3 text-xs"
                    />
                    <button type="submit" className="min-h-[40px] rounded-lg bg-[var(--hp-brand)] px-5 text-xs font-semibold text-[var(--hp-accent-text)]">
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
                )}

                {data.permissions.isFounder && (
                  <div className="rounded-xl border border-[var(--hp-border)] bg-[var(--hp-surface)] p-5 space-y-4">
                    <h2 className="flex items-center gap-2 text-sm font-semibold">
                      <Database className="h-4 w-4 text-[var(--hp-brand)]" />
                      HopPic Shield &amp; Founder Configuration
                    </h2>
                    <form onSubmit={(e) => void handleSavePublicAppUrl(e)} className="space-y-2 rounded-lg border border-[var(--hp-border)] bg-[var(--hp-bg)] p-3.5">
                      <label htmlFor="founder-public-url" className="block text-xs font-semibold text-[var(--hp-text)]">
                        Public Share &amp; Live App URL
                      </label>
                      <p className="text-[11px] text-[var(--hp-muted)]">
                        Used in all shared video/profile links when browsing from AI Studio preview. Leave blank on live domains to use the active host automatically.
                      </p>
                      <div className="flex flex-wrap gap-2 pt-1">
                        <input
                          id="founder-public-url"
                          type="url"
                          value={publicUrlInput}
                          onChange={(e) => setPublicUrlInput(e.target.value)}
                          placeholder="https://hoppic.your-subdomain.workers.dev"
                          className="min-h-[38px] flex-1 min-w-[220px] rounded-lg border border-[var(--hp-border)] bg-[var(--hp-surface)] px-3 text-xs text-[var(--hp-text)]"
                        />
                        <button
                          type="submit"
                          disabled={savingPublicUrl}
                          className="min-h-[38px] rounded-lg bg-[var(--hp-brand)] px-4 text-xs font-semibold text-[var(--hp-accent-text)] disabled:opacity-50"
                        >
                          {savingPublicUrl ? 'Saving...' : 'Save Live URL'}
                        </button>
                      </div>
                    </form>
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

                <form
                  onSubmit={(e) => void handlePublishPlatformUpdate(e)}
                  className="rounded-xl border border-[var(--hp-border)] bg-[var(--hp-surface)] p-5 space-y-3"
                >
                  <div>
                    <h2 className="flex items-center gap-2 text-sm font-semibold">
                      <Megaphone className="h-4 w-4 text-[#00CFFF]" />
                      Publish Platform or Policy Update Notice
                    </h2>
                    <p className="mt-0.5 text-xs text-[var(--hp-muted)]">
                      Broadcast release notes or Terms/Privacy/Community Guidelines updates to all signed-in and visiting HopPic users.
                    </p>
                  </div>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                    <input
                      type="text"
                      required
                      value={updTitle}
                      onChange={(e) => setUpdTitle(e.target.value)}
                      placeholder="Update headline (e.g. HopPic 2026 Winter Release)"
                      className="min-h-[40px] rounded-lg border border-[var(--hp-border)] bg-[var(--hp-bg)] px-3 text-xs sm:col-span-2"
                    />
                    <input
                      type="text"
                      required
                      value={updVersion}
                      onChange={(e) => setUpdVersion(e.target.value)}
                      placeholder="Version (e.g. 2026.12.19)"
                      className="min-h-[40px] rounded-lg border border-[var(--hp-border)] bg-[var(--hp-bg)] px-3 font-mono-nums text-xs"
                    />
                  </div>
                  <textarea
                    rows={2}
                    required
                    value={updSummary}
                    onChange={(e) => setUpdSummary(e.target.value)}
                    placeholder="Short plain-language summary of what changed..."
                    className="w-full rounded-lg border border-[var(--hp-border)] bg-[var(--hp-bg)] p-3 text-xs"
                  />
                  <textarea
                    rows={2}
                    value={updHighlights}
                    onChange={(e) => setUpdHighlights(e.target.value)}
                    placeholder="Bullet highlights (one per line)"
                    className="w-full rounded-lg border border-[var(--hp-border)] bg-[var(--hp-bg)] p-3 text-xs"
                  />
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <label className="flex items-center gap-2 text-xs text-[var(--hp-text)]">
                      <input
                        type="checkbox"
                        checked={updPolicyChanged}
                        onChange={(e) => setUpdPolicyChanged(e.target.checked)}
                        className="h-4 w-4 accent-[#1677FF]"
                      />
                      <span>Marks Terms / Privacy / Community Guidelines as updated</span>
                    </label>
                    <button
                      type="submit"
                      disabled={publishingUpdate}
                      className="min-h-[38px] rounded-lg bg-[#1677FF] px-4 text-xs font-semibold text-white disabled:opacity-50"
                    >
                      {publishingUpdate ? 'Publishing...' : 'Publish Update Notice'}
                    </button>
                  </div>
                </form>
              </div>
            )}
          </>
        ) : null}
      </div>
    </div>
  );
};
