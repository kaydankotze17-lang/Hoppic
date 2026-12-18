/**
 * @file src/shared/messaging.ts
 * @description Pure helpers for mutual friends calculation, message day grouping,
 * consecutive message clustering, and deduplicating direct conversation threads.
 */

import type { DirectMessageRecord, DirectThreadRecord } from './types';

export function computeMutualFriendIds(
  follows: Array<{ followerId: string; followingId: string }>,
  currentUserId: string,
): string[] {
  if (!currentUserId) return [];
  const followingSet = new Set<string>();
  const followerSet = new Set<string>();
  for (const f of follows) {
    if (f.followerId === currentUserId) followingSet.add(f.followingId);
    if (f.followingId === currentUserId) followerSet.add(f.followerId);
  }
  const mutual: string[] = [];
  for (const id of followingSet) {
    if (id !== currentUserId && followerSet.has(id)) {
      mutual.push(id);
    }
  }
  return mutual;
}

export function isUserRecentlyOnline(lastSeenAt: string | null | undefined, nowMs = Date.now()): boolean {
  if (!lastSeenAt) return false;
  const ts = Date.parse(lastSeenAt);
  if (!Number.isFinite(ts)) return false;
  return nowMs - ts <= 5 * 60 * 1000;
}

export function findDirectThreadBetween(
  threads: DirectThreadRecord[],
  userA: string,
  userB: string,
): DirectThreadRecord | undefined {
  return threads.find(
    (t) =>
      !t.isTrustSafetySystem &&
      t.participantIds.length === 2 &&
      t.participantIds.includes(userA) &&
      t.participantIds.includes(userB),
  );
}

export function getCalendarDayKey(iso: string): string {
  const ts = Date.parse(iso);
  if (!Number.isFinite(ts)) return 'unknown';
  const d = new Date(ts);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function shouldGroupMessages(prev: DirectMessageRecord | undefined, curr: DirectMessageRecord): boolean {
  if (!prev) return false;
  if (prev.senderId !== curr.senderId) return false;
  if (getCalendarDayKey(prev.createdAt) !== getCalendarDayKey(curr.createdAt)) return false;
  const prevMs = Date.parse(prev.createdAt);
  const currMs = Date.parse(curr.createdAt);
  if (!Number.isFinite(prevMs) || !Number.isFinite(currMs)) return false;
  return currMs - prevMs <= 4 * 60 * 1000;
}
