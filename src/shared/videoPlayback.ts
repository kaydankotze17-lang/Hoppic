/**
 * @file src/shared/videoPlayback.ts
 * @description Pure video buffering, preloading, trim-looping, and stall-recovery rules
 * so feed clips stream smoothly and recover automatically instead of freezing mid-video.
 */

export type VideoPreloadLevel = 'auto' | 'metadata' | 'none';

export function getVideoPreloadLevel(params: {
  index: number;
  activeIndex: number;
  dataSaverMode?: boolean;
}): VideoPreloadLevel {
  const { index, activeIndex, dataSaverMode = false } = params;
  // Always allow full buffering for the clip currently being watched so it never starves mid-play.
  if (index === activeIndex) return 'auto';
  if (dataSaverMode) return 'none';
  if (index === activeIndex + 1) return 'auto';
  if (index === activeIndex - 1 || index === activeIndex + 2) return 'metadata';
  return 'none';
}

export function shouldUseAudioPreload(params: {
  index: number;
  activeIndex: number;
  dataSaverMode?: boolean;
}): VideoPreloadLevel {
  const { index, activeIndex, dataSaverMode = false } = params;
  if (index === activeIndex) return 'auto';
  if (dataSaverMode) return 'none';
  if (index === activeIndex + 1) return 'auto';
  return 'none';
}

/**
 * Only manually seek `currentTime` on `timeupdate` when the creator configured a genuine
 * sub-clip trim window (`trimStartSec > 0` or `trimEndSec` strictly shorter than full duration).
 * For un-trimmed loops (e.g. Coub MP4s where trimStart=0 and trimEnd=durationSec), let native
 * `<video loop>` loop seamlessly without mid-stream seek stalls.
 */
export function shouldManualTrimSeek(params: {
  currentTime: number;
  mediaDuration: number;
  trimStartSec: number;
  trimEndSec: number;
}): { shouldSeek: boolean; targetTime: number } {
  const start = Math.max(0, Number(params.trimStartSec) || 0);
  const end = Math.max(0, Number(params.trimEndSec) || 0);
  const duration = Number.isFinite(params.mediaDuration) && params.mediaDuration > 0 ? params.mediaDuration : 0;

  const hasCustomStart = start > 0.05;
  const hasCustomEnd = end > start && duration > 0 && end < duration - 0.35;

  if (!hasCustomStart && !hasCustomEnd) {
    return { shouldSeek: false, targetTime: 0 };
  }

  if (hasCustomStart && params.currentTime < start - 0.15) {
    return { shouldSeek: true, targetTime: start };
  }

  if (hasCustomEnd && params.currentTime >= end) {
    return { shouldSeek: true, targetTime: start };
  }

  return { shouldSeek: false, targetTime: start };
}

export type StallRecoveryAction =
  | 'none'
  | 'playing'
  | 'resume_play'
  | 'nudge_play'
  | 'reload_at_time'
  | 'show_error';

export function evaluatePlaybackStall(params: {
  userPaused: boolean;
  ended: boolean;
  paused: boolean;
  currentTime: number;
  lastObservedTime: number;
  stalledForMs: number;
  readyState: number;
  retryCount: number;
}): StallRecoveryAction {
  if (params.userPaused || params.ended) return 'none';

  // Playback progressed normally since last tick
  if (params.currentTime > params.lastObservedTime + 0.03) {
    return 'playing';
  }

  // Browser dropped out of play state with buffered data ready
  if (params.paused && params.readyState >= 2) {
    return 'resume_play';
  }

  if (params.stalledForMs >= 11_000 && params.retryCount >= 2) {
    return 'show_error';
  }

  if (params.stalledForMs >= 5_000 && params.retryCount < 2) {
    return 'reload_at_time';
  }

  if (params.stalledForMs >= 2_200) {
    return 'nudge_play';
  }

  return 'none';
}

export function shouldSyncAudioDrift(params: {
  videoTime: number;
  audioTime: number;
  audioDuration: number;
}): { shouldSeek: boolean; targetTime: number } {
  if (!Number.isFinite(params.videoTime) || !Number.isFinite(params.audioTime)) {
    return { shouldSeek: false, targetTime: 0 };
  }
  const hasValidDur = Number.isFinite(params.audioDuration) && params.audioDuration > 0.2;
  const expectedAudioTime = hasValidDur ? params.videoTime % params.audioDuration : params.videoTime;
  const diff = Math.abs(params.audioTime - expectedAudioTime);
  if (diff > 0.4) {
    return { shouldSeek: true, targetTime: expectedAudioTime };
  }
  return { shouldSeek: false, targetTime: expectedAudioTime };
}

export function formatCommentDateTime(iso: string | null | undefined): string {
  if (!iso) return '';
  const ts = Date.parse(iso);
  if (!Number.isFinite(ts)) return '';
  const date = new Date(ts);
  const now = new Date();
  const diffMs = Math.max(0, now.getTime() - date.getTime());
  if (diffMs < 45_000) return 'Just now';
  const sameDay =
    date.getFullYear() === now.getFullYear() &&
    date.getMonth() === now.getMonth() &&
    date.getDate() === now.getDate();
  if (sameDay) {
    return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  }
  const sameYear = date.getFullYear() === now.getFullYear();
  if (sameYear) {
    return date.toLocaleDateString([], { month: 'short', day: 'numeric' });
  }
  return date.toLocaleDateString([], { year: 'numeric', month: 'short', day: 'numeric' });
}

export function formatChatDateSeparator(iso: string | null | undefined): string {
  if (!iso) return '';
  const ts = Date.parse(iso);
  if (!Number.isFinite(ts)) return '';
  const date = new Date(ts);
  const now = new Date();
  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const msgDayStart = new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
  const dayDiff = Math.round((todayStart - msgDayStart) / 86_400_000);
  if (dayDiff === 0) return 'Today';
  if (dayDiff === 1) return 'Yesterday';
  return date.toLocaleDateString([], {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    ...(date.getFullYear() !== now.getFullYear() ? { year: 'numeric' } : {}),
  });
}

