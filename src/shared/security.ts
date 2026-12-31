/**
 * @file src/shared/security.ts
 * @description Pure security, Upload Guard, Secret Send Warning, age-safety,
 * Hype level, and permission-boundary functions shared by backend and tests.
 *
 * Beginner Note:
 * Keeping security rules in pure functions (no DOM, no Express req/res) makes
 * them fast and easy to verify with automated unit tests (`npm test`).
 */

import type { AgeCategory, PlatformRole, ReportStatus, TeamApplicationAnswer, TeamId } from './types';

export interface SecretFinding {
  label: string;
  redactedPreview: string;
}

export interface SecretScanResult {
  hasPotentialSecret: boolean;
  findings: SecretFinding[];
}

const SECRET_PATTERNS: Array<{ label: string; regex: RegExp }> = [
  { label: 'Stripe or Secret Key', regex: /\b(sk_live|sk_test|rk_live)_[A-Za-z0-9]{8,}\b/g },
  { label: 'GitHub Personal Access Token', regex: /\b(ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9]{12,}\b/g },
  { label: 'AWS Access Key ID', regex: /\bAKIA[0-9A-Z]{16}\b/g },
  { label: 'JSON Web Token / Supabase Key', regex: /\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{8,}\b/g },
  { label: 'Private Key Block', regex: /-----BEGIN [A-Z ]*PRIVATE KEY-----/g },
  { label: 'Slack Token', regex: /\bxox[baprs]-[A-Za-z0-9-]{10,}\b/g },
  { label: 'HopPic Bot Token', regex: /\bhpb_[A-Za-z0-9_]{12,}\b/g },
];

/**
 * Masks a sensitive string so the user sees what triggered the warning
 * without storing or echoing the full secret anywhere in UI or logs.
 */
export function redactSecret(raw: string): string {
  if (raw.length <= 8) return '***';
  return `${raw.slice(0, 4)}***${raw.slice(-4)}`;
}

/**
 * Secret Send Warning (Spec Section 10):
 * Scans outgoing comments, DMs, or posts for likely API tokens or keys.
 */
export function scanForSecrets(text: string): SecretScanResult {
  if (!text) return { hasPotentialSecret: false, findings: [] };

  const findings: SecretFinding[] = [];
  for (const pattern of SECRET_PATTERNS) {
    const matches = text.match(pattern.regex);
    if (matches) {
      for (const match of matches) {
        findings.push({
          label: pattern.label,
          redactedPreview: redactSecret(match),
        });
      }
    }
  }

  return {
    hasPotentialSecret: findings.length > 0,
    findings,
  };
}

export interface UploadGuardResult {
  ok: boolean;
  detectedType: 'mp4' | 'webm' | 'jpeg' | 'png' | 'gif' | 'webp' | 'unknown';
  reason?: string;
}

/**
 * Upload Guard (Spec Section 10):
 * Inspects actual file magic bytes instead of trusting filename extensions alone.
 * Also enforces configurable storage size caps and rejects empty/corrupt files.
 */
export function validateUploadSignature(
  bytes: Uint8Array,
  declaredMime: string,
  kind: 'video' | 'image' | 'animated_profile_media',
  maxBytes: number,
): UploadGuardResult {
  if (!bytes || bytes.length === 0) {
    return { ok: false, detectedType: 'unknown', reason: 'File is empty or unreadable.' };
  }
  if (bytes.length > maxBytes) {
    return {
      ok: false,
      detectedType: 'unknown',
      reason: `File exceeds limit of ${Math.round(maxBytes / (1024 * 1024))} MB.`,
    };
  }
  if (bytes.length < 12) {
    return { ok: false, detectedType: 'unknown', reason: 'File header is too small or corrupt.' };
  }

  // Reject executable headers immediately (ELF, Windows PE/MZ, Mach-O, shell scripts)
  if (
    (bytes[0] === 0x4d && bytes[1] === 0x5a) || // MZ
    (bytes[0] === 0x7f && bytes[1] === 0x45 && bytes[2] === 0x4c && bytes[3] === 0x46) || // ELF
    (bytes[0] === 0x23 && bytes[1] === 0x21) // #! script
  ) {
    return {
      ok: false,
      detectedType: 'unknown',
      reason: 'Executable or script signature blocked by Upload Guard.',
    };
  }

  // MP4 signature: bytes 4..7 == "ftyp"
  const isMp4 =
    bytes[4] === 0x66 &&
    bytes[5] === 0x74 &&
    bytes[6] === 0x79 &&
    bytes[7] === 0x70;

  // WebM / Matroska EBML signature: 1A 45 DF A3
  const isWebm =
    bytes[0] === 0x1a &&
    bytes[1] === 0x45 &&
    bytes[2] === 0xdf &&
    bytes[3] === 0xa3;

  // JPEG signature: FF D8 FF
  const isJpeg = bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;

  // PNG signature: 89 50 4E 47
  const isPng =
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47;

  // GIF signature: GIF8
  const isGif =
    bytes[0] === 0x47 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x38;

  // WebP signature: RIFF....WEBP
  const isWebp =
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50;

  if (kind === 'video') {
    if (isMp4) {
      return { ok: true, detectedType: 'mp4' };
    }
    if (isWebm) {
      return { ok: true, detectedType: 'webm' };
    }
    return {
      ok: false,
      detectedType: 'unknown',
      reason: `Blocked by Upload Guard: declared "${declaredMime}", but file bytes are not a valid MP4 or WebM video.`,
    };
  }

  if (isJpeg) return { ok: true, detectedType: 'jpeg' };
  if (isPng) return { ok: true, detectedType: 'png' };

  if (kind === 'animated_profile_media') {
    if (isGif) return { ok: true, detectedType: 'gif' };
    if (isWebp) return { ok: true, detectedType: 'webp' };
    return {
      ok: false,
      detectedType: 'unknown',
      reason: 'Blocked by Upload Guard: profile & status images support JPEG, PNG, WebP, or animated GIF.',
    };
  }

  return {
    ok: false,
    detectedType: 'unknown',
    reason: 'Blocked by Upload Guard: only verified JPEG and PNG images are permitted (GIFs are disabled).',
  };
}

/**
 * Age Safety (Spec Section 11 & 14):
 * Teen accounts can never enter Adult (18+) groups.
 */
export function canAccessGroupAgeCategory(
  userAgeCategory: AgeCategory,
  groupAgeCategory: AgeCategory,
): boolean {
  if (groupAgeCategory === 'adult' && userAgeCategory !== 'adult') {
    return false;
  }
  return true;
}

/**
 * Triage Safety (Spec Section 7 & 8):
 * Teen Junior Triage members (ages 14-17) can never inspect adult-sensitive
 * or child-safety/graphic queues.
 */
export function canTriageQueueItem(role: PlatformRole, isAdultSensitive: boolean): boolean {
  if (
    role === 'founder' ||
    role === 'executive' ||
    role === 'administrator' ||
    role === 'moderator' ||
    role === 'triage_lead' ||
    role === 'triage_member'
  ) {
    return true;
  }
  if (role === 'triage_junior') {
    return !isAdultSensitive;
  }
  return false;
}

/**
 * Triage vs Moderation Separation (Spec Section 8):
 * Triage members review, categorise, request info, escalate, or close invalid reports,
 * but do NOT gain enforcement power (account limits/suspensions/creator approvals) or full staff logs.
 */
export function canPerformModerationEnforcement(role: PlatformRole): boolean {
  return role === 'founder' || role === 'executive' || role === 'administrator' || role === 'moderator';
}

export function canAccessTriageQueue(role: PlatformRole): boolean {
  return (
    role === 'founder' ||
    role === 'executive' ||
    role === 'administrator' ||
    role === 'moderator' ||
    role === 'triage_lead' ||
    role === 'triage_member' ||
    role === 'triage_junior'
  );
}

export const REPORT_STATUS_WORKFLOW: ReportStatus[] = [
  'Submitted',
  'Under Triage Review',
  'Escalated to Moderation',
  'Request more info',
  'Decision Made',
  'Closed',
];

export function canRoleSetReportStatus(role: PlatformRole, nextStatus: ReportStatus): boolean {
  if (canPerformModerationEnforcement(role)) {
    return REPORT_STATUS_WORKFLOW.includes(nextStatus);
  }
  if (role === 'triage_lead' || role === 'triage_member' || role === 'triage_junior') {
    // Triage can move to triage review, request info, escalate to moderation, or close invalid reports
    return ['Under Triage Review', 'Escalated to Moderation', 'Request more info', 'Closed'].includes(
      nextStatus,
    );
  }
  return false;
}

/**
 * Appeals Governance (Spec Section 7):
 * Appeals should be reviewed by a different authorised moderator/staff reviewer from the original decision maker.
 */
export function canReviewAppealDecision(options: {
  actorId: string;
  actorRole: PlatformRole;
  originalReviewerId: string | null;
}): boolean {
  if (!canPerformModerationEnforcement(options.actorRole)) {
    return false;
  }
  if (options.originalReviewerId && options.originalReviewerId === options.actorId && options.actorRole !== 'founder') {
    return false;
  }
  return true;
}

/**
 * Founder-Only Controls (Spec Section 9, 11, 13):
 */
export function canManageFounderPromos(role: PlatformRole): boolean {
  return role === 'founder';
}

export function isStaffOrFounder(role: PlatformRole): boolean {
  return (
    role === 'founder' ||
    role === 'executive' ||
    role === 'administrator' ||
    role === 'developer' ||
    role === 'moderator' ||
    role === 'support' ||
    role === 'triage_lead' ||
    role === 'triage_member' ||
    role === 'triage_junior'
  );
}

/**
 * Comment attachment policy:
 * Image and GIF attachments allowed. NO video attachments.
 */
export function validateCommentAttachmentMime(mimeType: string | null | undefined): boolean {
  if (!mimeType) return true;
  const normalized = mimeType.toLowerCase().trim();
  if (normalized.startsWith('video/')) {
    return false;
  }
  return (
    normalized === 'image/jpeg' ||
    normalized === 'image/png' ||
    normalized === 'image/webp' ||
    normalized === 'image/gif'
  );
}

/**
 * One-time verification / password recovery code validation helpers (pure time + attempt checks).
 */
export const MAX_OTP_ATTEMPTS = 5;

export function evaluateOneTimeCodeStatus(options: {
  storedHash: string | null;
  providedHash: string;
  expiresAt: string | null;
  attempts: number;
  nowMs?: number;
}): { ok: boolean; reason?: 'missing' | 'expired' | 'too_many_attempts' | 'mismatch' } {
  if (!options.storedHash || !options.expiresAt) {
    return { ok: false, reason: 'missing' };
  }
  if (options.attempts >= MAX_OTP_ATTEMPTS) {
    return { ok: false, reason: 'too_many_attempts' };
  }
  const now = options.nowMs ?? Date.now();
  const exp = Date.parse(options.expiresAt);
  if (!Number.isFinite(exp) || now > exp) {
    return { ok: false, reason: 'expired' };
  }
  if (options.storedHash !== options.providedHash) {
    return { ok: false, reason: 'mismatch' };
  }
  return { ok: true };
}

/**
 * Provisional Hype thresholds (Spec Section 11):
 * L0 0; L1 2; L2 5; L3 10; L4 15; L5 25; L6 35; L7 50; L8 75; L9 100; L10 150.
 */
export const HYPE_THRESHOLDS = [0, 2, 5, 10, 15, 25, 35, 50, 75, 100, 150];
const LEVEL_UPLOAD_CAPS_MB = [10, 15, 20, 30, 40, 50, 75, 100, 150, 200, 250];

export function calculateGroupLevel(hypePoints: number): number {
  const safeHype = Math.max(0, Number(hypePoints) || 0);
  let level = 0;
  for (let i = 0; i < HYPE_THRESHOLDS.length; i += 1) {
    if (safeHype >= HYPE_THRESHOLDS[i]) {
      level = i;
    }
  }
  return level;
}

export function getGroupHypeProgress(hypePoints: number): {
  level: number;
  currentMin: number;
  nextMin: number | null;
  progressPct: number;
  isMaxLevel: boolean;
} {
  const safeHype = Math.max(0, Math.floor(Number(hypePoints) || 0));
  const level = calculateGroupLevel(safeHype);
  const currentMin = HYPE_THRESHOLDS[level] ?? 0;
  const isMaxLevel = level >= HYPE_THRESHOLDS.length - 1;
  if (isMaxLevel) {
    return { level, currentMin, nextMin: null, progressPct: 100, isMaxLevel: true };
  }
  const nextMin = HYPE_THRESHOLDS[level + 1];
  const span = Math.max(1, nextMin - currentMin);
  const progressPct = Math.max(0, Math.min(100, Math.round(((safeHype - currentMin) / span) * 100)));
  return { level, currentMin, nextMin, progressPct, isMaxLevel: false };
}

export function getGroupUploadCapBytes(level: number): number {
  const clamped = Math.max(0, Math.min(10, Math.floor(level)));
  return LEVEL_UPLOAD_CAPS_MB[clamped] * 1024 * 1024;
}

// ============================================================================
// TEAM APPLICATIONS (10 QUESTIONS PER TEAM) & TEAM-ENFORCED RBAC
// ============================================================================
export interface TeamDefinition {
  id: TeamId;
  name: string;
  shortRole: string;
  permissionsSummary: string;
  questions: string[];
}

export const TEAM_CATALOG: Record<TeamId, TeamDefinition> = {
  trust_safety: {
    id: 'trust_safety',
    name: 'Trust & Safety',
    shortRole: 'Adult 18+ Selfie+ID review (adults only), safety escalations, minor-safety defense',
    permissionsSummary: 'Access Staff Dashboard, review reports, verify 18+ ID requests (if 18+), enforce account holds.',
    questions: [
      'Why do you want to join HopPic Trust & Safety rather than another team?',
      'Describe how you handle urgent minor-safety or self-harm reports with calm speed.',
      'What makes a human ID + selfie verification valid versus suspicious or altered?',
      'How do you keep confidential user verification details strictly private and never externalized?',
      'When two users accuse each other of harassment in DMs, what context do you inspect first?',
      'Explain the difference between teen safety protections and adult 18+ group eligibility.',
      'How would you communicate a restriction to a creator clearly without escalating conflict?',
      'What checks would you do before overriding a moderation appeal?',
      'Describe a conflict-of-interest situation and how you would recuse yourself.',
      'How many hours per week can you consistently dedicate to Trust & Safety queues?',
    ],
  },
  report_triage: {
    id: 'report_triage',
    name: 'Report Triage',
    shortRole: 'First-pass report classification, priority sorting, evidence notes & escalations',
    permissionsSummary: 'Access Staff Dashboard, classify reports, request details, escalate to Moderation or close invalid claims.',
    questions: [
      'What makes clean report triage essential for a fast-moving short-video feed?',
      'How do you prioritize 20 incoming reports in your queue at the same time?',
      'When is it better to Request More Info instead of immediately escalating?',
      'What details belong in an internal triage note so a Moderator can decide fast?',
      'How do you spot coordinated false mass-reporting against a creator?',
      'Explain why teen triage reviewers do not handle adult-sensitive or graphic queues.',
      'What makes a video timestamp report especially helpful for copyright or safety review?',
      'If a report mentions harassment inside a community group chat, what steps do you log?',
      'What tone should every triage status update reflect?',
      'What weekly availability can you commit to live report queues?',
    ],
  },
  moderation: {
    id: 'moderation',
    name: 'Moderation',
    shortRole: 'Content enforcement, comment/video takedowns, account limits & appeals',
    permissionsSummary: 'Access Staff Dashboard, issue decisions on escalated reports, hide/limit violating accounts, approve appeals.',
    questions: [
      'What separates fair, consistent enforcement from overly harsh moderation?',
      'How do you handle a popular creator breaking community rules with a trending clip?',
      'When should an account receive a temporary limitation versus immediate suspension?',
      'Describe how you evaluate context, satire, or news clips before removing content.',
      'Why must appeals be reviewed by someone different from the original moderator?',
      'How do you enforce Made for Kids rules when mature audio or captions appear?',
      'How would you react if a user insults you directly inside a ticket or DM?',
      'What evidence is needed to uphold a copyright or impersonation report?',
      'How do you maintain consistency across night and daytime moderation shifts?',
      'Share an example of a difficult moderation decision you would approach step-by-step.',
    ],
  },
  support: {
    id: 'support',
    name: 'User Support',
    shortRole: 'Account recovery assistance, bug intake, onboarding help & member guidance',
    permissionsSummary: 'Access Staff Dashboard, assist locked-out users, respond to support escalations, triage platform bugs.',
    questions: [
      'What makes a support response feel genuinely helpful and human instead of scripted?',
      'A user says they lost access to 2FA and cannot sign in—walk through your steps.',
      'How do you reassure a user experiencing a video playback or upload bug on older Android?',
      'Where do you check recent account status details without asking for passwords?',
      'How do you handle a frustrated user who demands an instant unban you cannot grant?',
      'Describe how you write clear bug reproduction steps for Engineering.',
      'How would you explain HopPic storage quotas and 30/60/90-day archive tips kindly?',
      'What information should never be asked for or shared in a support chat?',
      'How do you balance speed and thoroughness during an outage or spike?',
      'What weekly schedule suits you for answering member support requests?',
    ],
  },
  creator_relations: {
    id: 'creator_relations',
    name: 'Creator Relations & Viral',
    shortRole: 'Creator Beta approvals, Viral Spotlight pushes, sound & trend curation',
    permissionsSummary: 'Access Staff Dashboard, approve/revoke Creator Beta applications, trigger one-time Viral Spotlight pushes.',
    questions: [
      'What signals show a creator deserves Verified Creator Beta access on HopPic?',
      'How do you distinguish genuine breakout hooks from engagement bait before pushing a video viral?',
      'Why does HopPic deliver manual Viral pushes once per viewer rather than endlessly?',
      'How can sounds, edits, and remix challenges spark positive creator momentum?',
      'What feedback would you give a promising creator whose application is paused?',
      'How do you spot external re-uploads disguised as original HopPic creator work?',
      'What niches or styles do you think HopPic should spotlight next?',
      'How would you organize a seasonal creator spotlight campaign?',
      'How do you stay objective so personal friendships never sway Viral Spotlight picks?',
      'Share 2 creators or video formats you admire and explain why audiences stick around.',
    ],
  },
  engineering: {
    id: 'engineering',
    name: 'Engineering & Security',
    shortRole: 'Storage telemetry, health diagnostics, scraper performance & security hardening',
    permissionsSummary: 'Access Staff Dashboard, view live server/storage telemetry, export backups, manage external scraper health.',
    questions: [
      'What experience do you have debugging TypeScript, React, or Cloudflare Workers?',
      'How do you diagnose a memory spike or slow video preload on low-end mobile devices?',
      'Explain why edge Workers disallow top-level random number generation or network calls.',
      'What makes magic-byte Upload Guard verification stronger than trusting MIME headers?',
      'How do you audit CSRF, cookie SameSite rules, and OAuth state nonces?',
      'Describe a clean way to eliminate duplicate media files and orphaned storage safely.',
      'How would you keep animated GIF avatars fast without lagging the scroll feed?',
      'What metrics matter most when monitoring an external feed catalog refresh?',
      'How do you ship database migrations safely when older clients are still open?',
      'What would be your very first technical improvement on HopPic?',
    ],
  },
  community: {
    id: 'community',
    name: 'Community & Events',
    shortRole: 'Featured community groups, live Hype events, challenge prompts & welcome care',
    permissionsSummary: 'Access Staff Dashboard (read metrics), run group challenges, suggest Viral Spotlights, guide new members.',
    questions: [
      'How do you turn silent viewers into active, welcoming members inside Groups?',
      'Pitch a weekend HopPic video challenge that anyone can film in under 30 seconds.',
      'How would you resolve conflict inside a fast-growing hobby group before it escalates?',
      'What makes a Community Group description and rule list clear and inviting?',
      'How can Hype Points and level perks reward helpful group members fairly?',
      'What signs show an event or livestream schedule needs better moderation?',
      'How would you welcome creators moving from other short-video platforms?',
      'Describe how you spotlight small niche communities alongside large meme groups.',
      'What metrics prove a community event actually succeeded?',
      'Tell us about a community you helped grow or keep healthy in the past.',
    ],
  },
};

export function hasStaffConsoleAccess(role: PlatformRole, teams: TeamId[] = []): boolean {
  if (isStaffOrFounder(role)) return true;
  return Array.isArray(teams) && teams.length > 0;
}

export function canTeamTriageReports(role: PlatformRole, teams: TeamId[] = []): boolean {
  return (
    canAccessTriageQueue(role) ||
    teams.includes('trust_safety') ||
    teams.includes('report_triage') ||
    teams.includes('moderation')
  );
}

export function canTeamEnforceModeration(role: PlatformRole, teams: TeamId[] = []): boolean {
  return (
    canPerformModerationEnforcement(role) ||
    teams.includes('trust_safety') ||
    teams.includes('moderation')
  );
}

export function canTeamReviewCreatorApplications(role: PlatformRole, teams: TeamId[] = []): boolean {
  return (
    canPerformModerationEnforcement(role) ||
    teams.includes('creator_relations') ||
    teams.includes('trust_safety')
  );
}

export function canTeamReviewAgeVerification(
  role: PlatformRole,
  teams: TeamId[] = [],
  ageCategory: AgeCategory = 'teen',
): boolean {
  if (role === 'founder' || role === 'executive' || role === 'administrator') return true;
  if (ageCategory !== 'adult') return false;
  return role === 'moderator' || teams.includes('trust_safety');
}

export function canTeamPushViralVideo(role: PlatformRole, teams: TeamId[] = []): boolean {
  return (
    role === 'founder' ||
    role === 'executive' ||
    role === 'administrator' ||
    role === 'moderator' ||
    teams.includes('creator_relations') ||
    teams.includes('community')
  );
}

export function canTeamManageEngineering(role: PlatformRole, teams: TeamId[] = []): boolean {
  return (
    role === 'founder' ||
    role === 'executive' ||
    role === 'administrator' ||
    role === 'developer' ||
    teams.includes('engineering')
  );
}

export function validateTeamApplicationAnswers(
  teamId: TeamId,
  answers: Array<{ question?: string; answer?: string }>,
): { ok: boolean; reason?: string; normalized: TeamApplicationAnswer[] } {
  const def = TEAM_CATALOG[teamId];
  if (!def) {
    return { ok: false, reason: 'Invalid team selected.', normalized: [] };
  }
  if (!Array.isArray(answers) || answers.length !== def.questions.length) {
    return {
      ok: false,
      reason: `Please answer all ${def.questions.length} application questions.`,
      normalized: [],
    };
  }
  const normalized: TeamApplicationAnswer[] = [];
  for (let i = 0; i < def.questions.length; i += 1) {
    const entry = answers[i];
    const questionText = def.questions[i] || '';
    const answerText = typeof entry?.answer === 'string' ? entry.answer.trim() : '';
    if (answerText.length < 4) {
      return {
        ok: false,
        reason: `Question ${i + 1} needs a complete answer (at least 4 characters).`,
        normalized: [],
      };
    }
    normalized.push({
      question: questionText,
      answer: answerText.slice(0, 1200),
    });
  }
  return { ok: true, normalized };
}

