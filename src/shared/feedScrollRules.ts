/**
 * @file src/shared/feedScrollRules.ts
 * @description Pure deterministic rules for gesture-release feed playback commit
 * and 20,000-video categorized external scraping quotas.
 */

export type ScrapeCategory = 'meme' | 'anime_movie_edits' | 'educational' | 'random';

export const SCRAPE_CATEGORY_ORDER: readonly ScrapeCategory[] = [
  'meme',
  'anime_movie_edits',
  'educational',
  'random',
];

export const SCRAPE_CATEGORY_TARGETS: Record<ScrapeCategory, number> = {
  meme: 25000,
  anime_movie_edits: 20000,
  educational: 15000,
  random: 40000,
};

export const SCRAPE_TOTAL_TARGET =
  SCRAPE_CATEGORY_TARGETS.meme +
  SCRAPE_CATEGORY_TARGETS.anime_movie_edits +
  SCRAPE_CATEGORY_TARGETS.educational +
  SCRAPE_CATEGORY_TARGETS.random;

export const CURRENT_SCRAPE_CATALOG_VERSION = 4;

export const EXTERNAL_SOURCE_ACCOUNT = {
  id: 'usr_external_source_videos',
  username: 'external_source_videos',
  displayName: 'External Source Videos',
  email: 'external-sources@hoppic.invalid',
} as const;

export function computeSnapTargetIndex(
  scrollTop: number,
  clientHeight: number,
  totalCount: number,
): number {
  if (!Number.isFinite(scrollTop) || !Number.isFinite(clientHeight) || clientHeight <= 0 || totalCount <= 0) {
    return 0;
  }
  const rawIndex = Math.round(scrollTop / clientHeight);
  return Math.max(0, Math.min(totalCount - 1, rawIndex));
}

/**
 * Ensures a newly scrolled slide ONLY commits as active (and begins playing)
 * after the user lets go of their touch/pointer drag and scrolling settles.
 */
export function shouldCommitReleasedSlide(params: {
  isUserHolding: boolean;
  currentIndex: number;
  scrollTop: number;
  clientHeight: number;
  totalCount: number;
}): { commit: boolean; targetIndex: number } {
  const safeCurrent = Math.max(0, Math.min(Math.max(0, params.totalCount - 1), params.currentIndex));
  if (params.isUserHolding || params.clientHeight <= 0 || params.totalCount <= 0) {
    return { commit: false, targetIndex: safeCurrent };
  }
  const targetIndex = computeSnapTargetIndex(params.scrollTop, params.clientHeight, params.totalCount);
  return {
    commit: targetIndex !== safeCurrent,
    targetIndex,
  };
}

export function createEmptyScrapeCounts(): Record<ScrapeCategory, number> {
  return {
    meme: 0,
    anime_movie_edits: 0,
    educational: 0,
    random: 0,
  };
}

export function getRemainingScrapeQuotas(
  counts: Partial<Record<ScrapeCategory, number>>,
): Record<ScrapeCategory, number> {
  return {
    meme: Math.max(0, SCRAPE_CATEGORY_TARGETS.meme - Math.max(0, counts.meme || 0)),
    anime_movie_edits: Math.max(
      0,
      SCRAPE_CATEGORY_TARGETS.anime_movie_edits - Math.max(0, counts.anime_movie_edits || 0),
    ),
    educational: Math.max(0, SCRAPE_CATEGORY_TARGETS.educational - Math.max(0, counts.educational || 0)),
    random: Math.max(0, SCRAPE_CATEGORY_TARGETS.random - Math.max(0, counts.random || 0)),
  };
}

export function getNextScrapeCategory(
  counts: Partial<Record<ScrapeCategory, number>>,
): ScrapeCategory | null {
  const remaining = getRemainingScrapeQuotas(counts);
  for (const category of SCRAPE_CATEGORY_ORDER) {
    if (remaining[category] > 0) {
      return category;
    }
  }
  return null;
}

export function getTotalScrapeCount(counts: Partial<Record<ScrapeCategory, number>>): number {
  return (
    Math.max(0, counts.meme || 0) +
    Math.max(0, counts.anime_movie_edits || 0) +
    Math.max(0, counts.educational || 0) +
    Math.max(0, counts.random || 0)
  );
}
