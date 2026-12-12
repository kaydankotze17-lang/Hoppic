/**
 * @file src/shared/security.ts
 * @description Pure security, Upload Guard, Secret Send Warning, age-safety,
 * Hype level, and permission-boundary functions shared by backend and tests.
 *
 * Beginner Note:
 * Keeping security rules in pure functions (no DOM, no Express req/res) makes
 * them fast and easy to verify with automated unit tests (`npm test`).
 */

import type { AgeCategory, PlatformRole, ReportStatus } from './types';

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
  detectedType: 'mp4' | 'webm' | 'jpeg' | 'png' | 'unknown';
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
  kind: 'video' | 'image',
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
    role === 'moderator' ||
    role === 'support' ||
    role === 'triage_lead' ||
    role === 'triage_member' ||
    role === 'triage_junior'
  );
}

/**
 * Comment attachment policy (Spec Section 11):
 * Image attachments allowed. NO GIFs, NO video attachments.
 */
export function validateCommentAttachmentMime(mimeType: string | null | undefined): boolean {
  if (!mimeType) return true;
  const normalized = mimeType.toLowerCase().trim();
  if (normalized === 'image/gif' || normalized.startsWith('video/')) {
    return false;
  }
  return normalized === 'image/jpeg' || normalized === 'image/png' || normalized === 'image/webp';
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
const HYPE_THRESHOLDS = [0, 2, 5, 10, 15, 25, 35, 50, 75, 100, 150];
const LEVEL_UPLOAD_CAPS_MB = [10, 15, 20, 30, 40, 50, 75, 100, 150, 200, 250];

export function calculateGroupLevel(hypePoints: number): number {
  let level = 0;
  for (let i = 0; i < HYPE_THRESHOLDS.length; i += 1) {
    if (hypePoints >= HYPE_THRESHOLDS[i]) {
      level = i;
    }
  }
  return level;
}

export function getGroupUploadCapBytes(level: number): number {
  const clamped = Math.max(0, Math.min(10, Math.floor(level)));
  return LEVEL_UPLOAD_CAPS_MB[clamped] * 1024 * 1024;
}
