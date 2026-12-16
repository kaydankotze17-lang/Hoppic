/**
 * @file src/shared/storage.ts
 * @description Pure Storage Pool quota, category breakdown, duplicate detection,
 * inactive media recommendation intervals, and asset cleanup verification helpers.
 */

import type {
  AccountStorageInsights,
  ExternalStorageProviderBenchmark,
  InactiveMediaRecommendation,
  MediaAssetRecord,
  StorageCategory,
  StorageContributionPack,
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

const GB_BYTES = 1024 * 1024 * 1024;

export const EXTERNAL_STORAGE_BENCHMARKS: ExternalStorageProviderBenchmark[] = [
  {
    id: 'bunny_net',
    name: 'Bunny.net Storage + CDN',
    rateLabel: '$0.01 / GB-month',
    egressLabel: 'No card needed · 14d free trial · PayPal & Crypto',
    cardRequired: false,
    billingBadge: 'NO CREDIT CARD',
    notes: 'Prepaid balance via PayPal or Crypto ($1/mo min once funded). Built-in Edge CDN with byte-range streaming.',
  },
  {
    id: 'cloudinary',
    name: 'Cloudinary Media CDN',
    rateLabel: '25 free credits/mo · 1 credit = 1 GB',
    egressLabel: 'Free starter · No card required',
    cardRequired: false,
    billingBadge: 'FREE NO CARD',
    notes: 'Adaptive mobile bitrate optimization and automatic poster thumbnails.',
  },
  {
    id: 'supabase_pro',
    name: 'Supabase Storage',
    rateLabel: '1 GB Free (no card) · $0.0213/GB overage',
    egressLabel: '250 GB included on Pro',
    cardRequired: false,
    billingBadge: '1 GB NO CARD',
    notes: 'Integrated Postgres + Storage buckets with free starter tier.',
  },
  {
    id: 'backblaze_b2',
    name: 'Backblaze B2',
    rateLabel: '10 GB Free (no card) · $6.95 / TB-mo',
    egressLabel: 'Free up to 3x stored (CDN partner)',
    cardRequired: false,
    billingBadge: '10 GB NO CARD',
    notes: 'First 10 GB private storage requires no card; card required to scale past 10 GB.',
  },
  {
    id: 'cloudflare_r2',
    name: 'Cloudflare R2',
    rateLabel: '$0.015 / GB-month',
    egressLabel: '$0.00 egress (card required to enable)',
    cardRequired: true,
    billingBadge: 'CARD REQUIRED',
    notes: 'Zero egress fees once activated, requires a payment method on Cloudflare.',
  },
];

export const STORAGE_CONTRIBUTION_PACKS: StorageContributionPack[] = [
  {
    id: 'pack_bunny_100gb',
    name: 'No-Card Bunny Pool · +100 GB + 1 Mo Plus',
    providerBenchmarkId: 'bunny_net',
    providerLabel: 'Bunny.net Storage ($0.01/GB · PayPal/Crypto)',
    platformStorageGb: 100,
    platformStorageBytes: 100 * GB_BYTES,
    personalBonusGb: 5,
    personalBonusBytes: 5 * GB_BYTES,
    plusDays: 30,
    plusPlanGranted: 'plus_monthly',
    totalUsdCents: 499,
    estimatedProviderCostCents: 100, // 100 GB * $0.01/GB on Bunny.net Standard Storage
    estimatedProcessingFeeCents: 45, // PayPal / Paystack fee estimate
    description: 'Best if you have no credit card: funds +100 GB of Bunny.net storage/CDN ($0.01/GB, top up via PayPal or Crypto), adds +5 GB creator quota, and unlocks 30 days HopPic Plus.',
  },
  {
    id: 'pack_r2_100gb',
    name: 'Edge Pool · +100 GB + 1 Mo Plus',
    providerBenchmarkId: 'cloudflare_r2',
    providerLabel: 'Cloudflare R2 ($0.015/GB)',
    platformStorageGb: 100,
    platformStorageBytes: 100 * GB_BYTES,
    personalBonusGb: 5,
    personalBonusBytes: 5 * GB_BYTES,
    plusDays: 30,
    plusPlanGranted: 'plus_monthly',
    totalUsdCents: 699,
    estimatedProviderCostCents: 150, // 100 GB * $0.015/GB
    estimatedProcessingFeeCents: 50,
    description: 'Funds +100 GB of central HopPic object storage capacity (at R2 $0.015/GB benchmark), adds +5 GB to your creator quota, and unlocks 30 days of HopPic Plus.',
  },
  {
    id: 'pack_cloudinary_50gb',
    name: 'Media CDN Pool · +50 GB + 2 Mo Plus',
    providerBenchmarkId: 'cloudinary',
    providerLabel: 'Cloudinary CDN (1 credit/GB)',
    platformStorageGb: 50,
    platformStorageBytes: 50 * GB_BYTES,
    personalBonusGb: 5,
    personalBonusBytes: 5 * GB_BYTES,
    plusDays: 60,
    plusPlanGranted: 'plus_monthly',
    totalUsdCents: 1499,
    estimatedProviderCostCents: 550,
    estimatedProcessingFeeCents: 73,
    description: 'Funds +50 GB of managed media delivery & thumbnail transcoding capacity, adds +5 GB personal upload quota, and unlocks 60 days of HopPic Plus.',
  },
  {
    id: 'pack_supabase_250gb',
    name: 'Creator Pool · +250 GB + 3 Mo Plus',
    providerBenchmarkId: 'supabase_pro',
    providerLabel: 'Supabase Pro ($0.0213/GB)',
    platformStorageGb: 250,
    platformStorageBytes: 250 * GB_BYTES,
    personalBonusGb: 20,
    personalBonusBytes: 20 * GB_BYTES,
    plusDays: 90,
    plusPlanGranted: 'plus_monthly',
    totalUsdCents: 1899,
    estimatedProviderCostCents: 533,
    estimatedProcessingFeeCents: 85,
    description: 'Funds +250 GB of platform storage pool expansion (at Supabase Pro $0.0213/GB rate), adds +20 GB personal upload quota, and unlocks 90 days of HopPic Plus.',
  },
  {
    id: 'pack_b2_1tb',
    name: 'Studio Pool · +1 TB + 12 Mo Plus',
    providerBenchmarkId: 'backblaze_b2',
    providerLabel: 'Bunny.net / Backblaze B2 ($6.95–$10/TB)',
    platformStorageGb: 1000,
    platformStorageBytes: 1000 * GB_BYTES,
    personalBonusGb: 50,
    personalBonusBytes: 50 * GB_BYTES,
    plusDays: 365,
    plusPlanGranted: 'plus_annual',
    totalUsdCents: 4990,
    estimatedProviderCostCents: 1000, // 1 TB * $0.01/GB Bunny.net ($10)
    estimatedProcessingFeeCents: 175,
    description: 'Funds a full +1 TB (1,000 GB) expansion to HopPic’s central storage pool, boosts your personal creator quota by +50 GB, and unlocks a full year of HopPic Plus.',
  },
];

export function getStorageContributionPack(packId: string | null | undefined) {
  return STORAGE_CONTRIBUTION_PACKS.find((p) => p.id === packId) || null;
}

export function computePlusExpirationIso(
  currentExpiresAt: string | null | undefined,
  addDays: number,
  nowMs = Date.now(),
): string {
  const existingMs = currentExpiresAt ? Date.parse(currentExpiresAt) : 0;
  const baseMs = Number.isFinite(existingMs) && existingMs > nowMs ? existingMs : nowMs;
  return new Date(baseMs + Math.max(1, addDays) * 86_400_000).toISOString();
}

