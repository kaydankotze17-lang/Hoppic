/**
 * @file src/shared/storage.ts
 * @description Pure Storage Pool quota, category breakdown, duplicate detection,
 * inactive media recommendation intervals, and asset cleanup verification helpers.
 */

import type {
  AccountStorageInsights,
  InactiveMediaRecommendation,
  MediaAssetRecord,
  StorageCategory,
  VideoRecord,
} from './types';

export const DEFAULT_ACCOUNT_QUOTA_BYTES = 250 * 1024 * 1024; // 250 MB per creator baseline

export function classifyUploadFailureReason(options: {
  fileSizeBytes: number;
  maxFileBytes: number;
  accountUsedBytes: number;
  accountQuotaBytes: number;
  serverUsedBytes: number;
  serverQuotaBytes: number;
  guardReason?: string;
}): string {
  if (options.guardReason) {
    return `Unsupported or invalid format: ${options.guardReason}`;
  }
  if (options.fileSizeBytes > options.maxFileBytes) {
    return `File size limit exceeded (${(options.fileSizeBytes / (1024 * 1024)).toFixed(1)} MB exceeds ${(
      options.maxFileBytes /
      (1024 * 1024)
    ).toFixed(0)} MB per-upload cap).`;
  }
  if (options.accountUsedBytes + options.fileSizeBytes > options.accountQuotaBytes) {
    return `Account storage quota exceeded (${(options.accountUsedBytes / (1024 * 1024)).toFixed(1)} MB used of ${(
      options.accountQuotaBytes /
      (1024 * 1024)
    ).toFixed(0)} MB). Archive or remove unused media, or request a Founder quota increase.`;
  }
  if (options.serverUsedBytes + options.fileSizeBytes > options.serverQuotaBytes) {
    return 'Platform storage pool capacity reached. Contact the Founder or try again after cleanup.';
  }
  return 'Upload failed validation.';
}

/**
 * Computes inactive media advisory intervals (30d, 60d, 90d, 120d+).
 * SPEC RULE (Section 4): Advisory only; low views alone must NEVER trigger automatic permanent deletion.
 */
export function buildInactiveMediaRecommendations(
  videos: VideoRecord[],
  nowMs = Date.now(),
): InactiveMediaRecommendation[] {
  const recs: InactiveMediaRecommendation[] = [];
  for (const v of videos) {
    const createdMs = Date.parse(v.createdAt);
    if (!Number.isFinite(createdMs)) continue;
    const ageDays = Math.floor((nowMs - createdMs) / (24 * 60 * 60 * 1000));
    if (ageDays < 30) continue;

    const isLowEngagement = v.viewsCount < 25 && v.likesCount < 5;
    if (!isLowEngagement && ageDays < 90) continue;

    let tier: InactiveMediaRecommendation['tier'] = '30d';
    let suggestion = 'Low engagement over 30 days. Review title/thumbnail or keep active.';
    if (ageDays >= 120) {
      tier = '120d+';
      suggestion = '120+ days inactive. Confirm creator preference: keep, archive (reversible), or delete manually.';
    } else if (ageDays >= 90) {
      tier = '90d';
      suggestion = '90 days inactive. Storage cleanup or optional archival recommended; never auto-deleted.';
    } else if (ageDays >= 60) {
      tier = '60d';
      suggestion = '60 days low activity. Optional archiving hides it from discovery while keeping owner access.';
    }

    recs.push({
      videoId: v.id,
      title: v.title,
      ageDays,
      tier,
      viewsCount: v.viewsCount,
      suggestion,
      isArchived: Boolean(v.isArchived),
    });
  }
  return recs;
}

export function findDuplicateAssetsForOwner(
  assets: MediaAssetRecord[],
  ownerId: string,
  sha256: string,
): MediaAssetRecord[] {
  if (!sha256) return [];
  return assets.filter(
    (a) => a.ownerId === ownerId && a.status === 'active' && a.sha256 === sha256,
  );
}

/**
 * Checks whether an asset URL or ID is still legitimately referenced by active videos,
 * users (avatars/banners), or groups before permitting physical deletion.
 */
export function isAssetStillReferenced(options: {
  url: string;
  activeVideos: Array<{ videoUrl: string; posterUrl: string }>;
  activeUsers: Array<{ avatarUrl: string; bannerUrl: string; deletionScheduledAt: string | null }>;
  activeGroups: Array<{ bannerUrl: string }>;
}): boolean {
  const target = options.url.trim();
  if (!target) return false;
  if (options.activeVideos.some((v) => v.videoUrl === target || v.posterUrl === target)) {
    return true;
  }
  if (
    options.activeUsers.some(
      (u) => !u.deletionScheduledAt && (u.avatarUrl === target || u.bannerUrl === target),
    )
  ) {
    return true;
  }
  if (options.activeGroups.some((g) => g.bannerUrl === target)) {
    return true;
  }
  return false;
}

export function computeAccountStorageInsights(options: {
  ownerId: string;
  customQuotaBytes: number | null;
  defaultQuotaBytes?: number;
  assets: MediaAssetRecord[];
  videos: VideoRecord[];
  nowMs?: number;
}): AccountStorageInsights {
  const accountQuotaBytes =
    options.customQuotaBytes && options.customQuotaBytes > 0
      ? options.customQuotaBytes
      : options.defaultQuotaBytes || DEFAULT_ACCOUNT_QUOTA_BYTES;

  const ownerActiveAssets = options.assets.filter(
    (a) => a.ownerId === options.ownerId && a.status === 'active',
  );
  const ownerVideos = options.videos.filter((v) => v.creatorId === options.ownerId);

  const breakdown: Record<StorageCategory, { bytes: number; count: number }> = {
    videos: { bytes: 0, count: 0 },
    images: { bytes: 0, count: 0 },
    attachments: { bytes: 0, count: 0 },
  };

  if (ownerActiveAssets.length > 0) {
    for (const asset of ownerActiveAssets) {
      breakdown[asset.category].bytes += asset.sizeBytes;
      breakdown[asset.category].count += 1;
    }
  } else {
    // Fallback for legacy video records uploaded before MediaAssetRecord tracking
    for (const v of ownerVideos) {
      breakdown.videos.bytes += v.fileSizeBytes || 0;
      breakdown.videos.count += 1;
    }
  }

  const usedBytes =
    breakdown.videos.bytes + breakdown.images.bytes + breakdown.attachments.bytes;
  const remainingBytes = Math.max(0, accountQuotaBytes - usedBytes);
  const usagePercent = accountQuotaBytes > 0 ? Math.min(100, Math.round((usedBytes / accountQuotaBytes) * 100)) : 0;
  const warningLevel: AccountStorageInsights['warningLevel'] =
    usagePercent >= 95 ? 'critical' : usagePercent >= 80 ? 'approaching' : 'ok';

  const hashCounts = new Map<string, number>();
  for (const a of ownerActiveAssets) {
    if (a.sha256) {
      hashCounts.set(a.sha256, (hashCounts.get(a.sha256) || 0) + 1);
    }
  }
  const duplicateHintsCount = Array.from(hashCounts.values()).filter((c) => c > 1).length;

  const largestFiles =
    ownerActiveAssets.length > 0
      ? [...ownerActiveAssets]
          .sort((a, b) => b.sizeBytes - a.sizeBytes)
          .slice(0, 5)
          .map((a) => ({
            id: a.id,
            title: `${a.kind} (${a.mimeType || a.category})`,
            category: a.category,
            sizeBytes: a.sizeBytes,
            createdAt: a.createdAt,
          }))
      : [...ownerVideos]
          .sort((a, b) => b.fileSizeBytes - a.fileSizeBytes)
          .slice(0, 5)
          .map((v) => ({
            id: v.id,
            title: v.title,
            category: 'videos' as const,
            sizeBytes: v.fileSizeBytes,
            createdAt: v.createdAt,
          }));

  return {
    accountQuotaBytes,
    isCustomQuota: Boolean(options.customQuotaBytes && options.customQuotaBytes > 0),
    usedBytes,
    remainingBytes,
    usagePercent,
    warningLevel,
    breakdown,
    largestFiles,
    duplicateHintsCount,
    inactiveRecommendations: buildInactiveMediaRecommendations(ownerVideos, options.nowMs),
  };
}
