/**
 * @file src/shared/feedJump.ts
 * @description Pure helpers for jumping straight to a selected video anywhere in HopPic
 * (Discover, Profile, Sounds, Collections, Challenges, DMs, Communities, Staff, deep links).
 */

import type { VideoRecord } from './types';

/**
 * Ensures `target` appears at index 0 of the feed list without creating duplicates.
 * If `target.id` is already present in `list`, the fresh `target` copy is moved to the front
 * so the jumped-to video always displays immediately with up-to-date metadata.
 */
export function prependOrMoveVideo(list: VideoRecord[], target: VideoRecord): VideoRecord[] {
  const rest = list.filter((v) => v.id !== target.id);
  return [target, ...rest];
}

/**
 * Computes the exact scrollTop offset for a vertical snap slide.
 */
export function computeSnapScrollTop(index: number, clientHeight: number): number {
  if (!Number.isFinite(index) || index <= 0) return 0;
  if (!Number.isFinite(clientHeight) || clientHeight <= 0) return 0;
  return Math.round(index * clientHeight);
}

/**
 * Resolves the index of `targetVideoId` in `videos`, returning -1 if missing or empty.
 */
export function resolveTargetSlideIndex(
  videos: ReadonlyArray<{ id: string }>,
  targetVideoId: string | null | undefined,
): number {
  const id = (targetVideoId || '').trim();
  if (!id || videos.length === 0) return -1;
  return videos.findIndex((v) => v.id === id);
}

/**
 * Merges a freshly fetched feed page with an active pinned video so a background
 * feed refresh never overwrites the video the user just clicked to open.
 */
export function mergePinnedVideoIntoFeed(
  feedVideos: VideoRecord[],
  pinnedVideo: VideoRecord | null | undefined,
  pinnedId: string | null | undefined,
): VideoRecord[] {
  const targetId = (pinnedId || pinnedVideo?.id || '').trim();
  if (!targetId) return feedVideos;
  if (pinnedVideo && pinnedVideo.id === targetId) {
    return prependOrMoveVideo(feedVideos, pinnedVideo);
  }
  const existingIdx = feedVideos.findIndex((v) => v.id === targetId);
  if (existingIdx > 0) {
    return prependOrMoveVideo(feedVideos, feedVideos[existingIdx]);
  }
  return feedVideos;
}
