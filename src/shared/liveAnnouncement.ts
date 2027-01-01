/**
 * @file src/shared/liveAnnouncement.ts
 * @description Expiration rules for immediate staff announcement popups so old
 * broadcasts never reappear on fresh sessions or newly installed app builds.
 */

export const LIVE_ANNOUNCEMENT_MAX_AGE_MS = 48 * 60 * 60 * 1000; // 48 hours

export interface LiveAnnouncementLike {
  id: string;
  title: string;
  message: string;
  createdAt?: string | null;
  expiresAt?: string | null;
}

/**
 * Returns true only if the announcement has valid required fields and has not
 * expired (explicit `expiresAt` or older than `maxAgeMs` from `createdAt`).
 */
export function isLiveAnnouncementActive(
  ann: LiveAnnouncementLike | null | undefined,
  nowMs: number = Date.now(),
  maxAgeMs: number = LIVE_ANNOUNCEMENT_MAX_AGE_MS,
): boolean {
  if (!ann || !ann.id || !ann.title?.trim() || !ann.message?.trim()) {
    return false;
  }

  if (ann.expiresAt) {
    const expiresMs = Date.parse(ann.expiresAt);
    if (Number.isFinite(expiresMs) && nowMs > expiresMs) {
      return false;
    }
  }

  if (!ann.createdAt) {
    return false;
  }

  const createdMs = Date.parse(ann.createdAt);
  if (!Number.isFinite(createdMs)) {
    return false;
  }

  // Expire anything older than the configured live window (default 48h).
  return nowMs - createdMs <= maxAgeMs;
}

export function filterActiveLiveAnnouncement<T extends LiveAnnouncementLike>(
  ann: T | null | undefined,
  nowMs: number = Date.now(),
  maxAgeMs: number = LIVE_ANNOUNCEMENT_MAX_AGE_MS,
): T | null {
  if (!ann || !isLiveAnnouncementActive(ann, nowMs, maxAgeMs)) {
    return null;
  }
  return ann;
}
