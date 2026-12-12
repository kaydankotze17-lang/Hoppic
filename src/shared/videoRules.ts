/**
 * @file src/shared/videoRules.ts
 * @description Pure rules for video download/watermark eligibility, external source URL safety,
 * "Not interested" feed ranking, and visitor platform detection.
 */

import type { VideoRecord, VisitorPlatform } from './types';

export interface VideoDownloadPolicyResult {
  allowed: boolean;
  watermarked: boolean;
  includeCreatorHandle: boolean;
  isExternal: boolean;
  reason?: string;
}

/**
 * HopPic Download & Watermark Rules:
 * - HopPic-original videos can be downloaded when ready & creator allows downloads (owner can always download).
 * - HopPic-original downloads always include the HopPic watermark (optionally with @creator handle).
 * - External-platform videos ('authorised_embed') must NEVER be downloaded or watermarked on HopPic.
 */
export function canDownloadHopPicVideo(
  video: Pick<
    VideoRecord,
    'creatorId' | 'processingStatus' | 'rightsBasis' | 'visibility' | 'allowDownloads' | 'watermarkIncludeCreator'
  >,
  viewerId: string | null | undefined,
): VideoDownloadPolicyResult {
  const isOwner = Boolean(viewerId && viewerId === video.creatorId);

  if (video.rightsBasis === 'authorised_embed') {
    return {
      allowed: false,
      watermarked: false,
      includeCreatorHandle: false,
      isExternal: true,
      reason: 'External-platform videos cannot be downloaded or given a HopPic watermark.',
    };
  }

  if (video.processingStatus !== 'ready') {
    return {
      allowed: false,
      watermarked: false,
      includeCreatorHandle: false,
      isExternal: false,
      reason: 'Video is still processing and cannot be downloaded yet.',
    };
  }

  if ((video.visibility === 'draft' || video.visibility === 'unlisted') && !isOwner) {
    return {
      allowed: false,
      watermarked: false,
      includeCreatorHandle: false,
      isExternal: false,
      reason: 'Only the creator can download private or draft videos.',
    };
  }

  if (!video.allowDownloads && !isOwner) {
    return {
      allowed: false,
      watermarked: true,
      includeCreatorHandle: video.watermarkIncludeCreator !== false,
      isExternal: false,
      reason: 'The creator disabled downloads for this video.',
    };
  }

  return {
    allowed: true,
    watermarked: true,
    includeCreatorHandle: video.watermarkIncludeCreator !== false,
    isExternal: false,
  };
}

export function formatDownloadWatermarkLabel(
  video: Pick<VideoRecord, 'creatorUsername' | 'watermarkIncludeCreator'>,
): string {
  if (video.watermarkIncludeCreator === false) {
    return 'HopPic';
  }
  return `HopPic · @${video.creatorUsername}`;
}

/**
 * Accepts only public HTTPS URLs (rejects javascript:, data:, http:, localhost, private IPv4 ranges).
 */
export function sanitizeExternalHttpUrl(rawUrl: string | null | undefined): string | null {
  if (!rawUrl) return null;
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:') return null;
    const host = parsed.hostname.toLowerCase();
    if (
      host === 'localhost' ||
      host.endsWith('.local') ||
      host === '127.0.0.1' ||
      host === '0.0.0.0' ||
      host.startsWith('10.') ||
      host.startsWith('192.168.') ||
      /^172\.(1[6-9]|2\d|3[01])\./.test(host)
    ) {
      return null;
    }
    return parsed.toString();
  } catch {
    return null;
  }
}

/**
 * Filters out videos explicitly marked "Not interested" and smoothly demotes clips sharing
 * hashtags with dismissed clips without removing unrelated videos.
 */
export function filterAndRankFeedVideos<T extends Pick<VideoRecord, 'id' | 'hashtags'>>(
  videos: T[],
  preferences: { notInterestedVideoIds?: string[]; notInterestedTags?: string[] },
): T[] {
  const hiddenIds = new Set(preferences.notInterestedVideoIds || []);
  const demotedTags = new Set((preferences.notInterestedTags || []).map((t) => t.toLowerCase()));

  const visible = videos.filter((v) => !hiddenIds.has(v.id));
  if (demotedTags.size === 0) return visible;

  return visible
    .map((video, index) => {
      const penalty = video.hashtags.reduce(
        (acc, tag) => acc + (demotedTags.has(tag.toLowerCase()) ? 1 : 0),
        0,
      );
      return { video, index, penalty };
    })
    .sort((a, b) => {
      if (a.penalty !== b.penalty) return a.penalty - b.penalty;
      return a.index - b.index;
    })
    .map((entry) => entry.video);
}

export function detectVisitorPlatform(userAgent: string): VisitorPlatform {
  const ua = (userAgent || '').toLowerCase();
  if (/android/.test(ua)) return 'android';
  if (/iphone|ipad|ipod/.test(ua)) return 'ios';
  if (/windows nt|win32|win64/.test(ua)) return 'windows';
  if (/macintosh|mac os x/.test(ua)) return 'macos';
  if (/linux|x11/.test(ua)) return 'linux';
  return 'other';
}

export function formatFileSizeLabel(bytes: number | null | undefined): string {
  if (!bytes || bytes <= 0) return 'Browser install';
  if (bytes < 1024 * 1024) {
    return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
