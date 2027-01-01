/**
 * @file src/server/externalScraper.ts
 * @description High-throughput resumable background scraper for 100,000 real modern
 * (2000s–2026) videos under "External Source Videos" (25K Meme, 20K Anime/Movie Edits,
 * 15K Educational, 40K Random/Gaming) using bounded concurrency, round-robin category
 * waves, and O(batch) append-only JSONL persistence.
 */

import type { ExternalScrapeStatus } from '../shared/types';
import {
  CURRENT_SCRAPE_CATALOG_VERSION,
  SCRAPE_CATEGORY_ORDER,
  SCRAPE_CATEGORY_TARGETS,
  SCRAPE_TOTAL_TARGET,
  type ScrapeCategory,
  getNextScrapeCategory,
  getTotalScrapeCount,
} from '../shared/feedScrollRules';
import {
  appendExternalVideosToDisk,
  computeExternalCategoryCounts,
} from './externalCatalogStore';
import {
  COUB_TAG_QUERIES,
  COUB_TIMELINE_FEEDS,
  DAILYMOTION_CHANNELS,
  DAILYMOTION_QUERIES,
  VIMEO_CHANNELS,
  YOUTUBE_SEARCH_QUERIES,
  buildDailymotionTimeWindows,
  buildVideoRecordFromScraped,
  buildYouTubeFeedUrls,
  fetchCoubTagVideos,
  fetchCoubTimelineFeed,
  fetchDailymotionBatch,
  fetchVimeoChannelVideos,
  fetchYouTubeFeedVideos,
  fetchYouTubeSearchVideos,
  interleaveScrapedBatches,
  syncScrapeCountsFromVideos,
  type RawScrapedItem,
} from './scraperCore';
import { ensureExternalSourceAccount, loadDb, saveDb } from './store';

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function runWithConcurrency(
  tasks: Array<() => Promise<void>>,
  concurrency: number,
  shouldStop: () => boolean,
): Promise<void> {
  let cursor = 0;
  const workerCount = Math.max(1, Math.min(concurrency, tasks.length));
  const workers = Array.from({ length: workerCount }, async () => {
    while (!shouldStop()) {
      const idx = cursor;
      cursor += 1;
      if (idx >= tasks.length) break;
      try {
        await tasks[idx]();
      } catch {
        // Keep scraping resilient against individual transient network errors
      }
    }
  });
  await Promise.all(workers);
}

/**
 * Picks the next category that still needs videos with the lowest fill ratio
 * so Meme, Anime/Movie Edits, Educational, and Random/Gaming stay balanced.
 */
function pickBalancedCategory(
  counts: Record<ScrapeCategory, number>,
): ScrapeCategory | null {
  let best: ScrapeCategory | null = null;
  let bestRatio = Infinity;
  for (const cat of SCRAPE_CATEGORY_ORDER) {
    const target = SCRAPE_CATEGORY_TARGETS[cat];
    const current = counts[cat] || 0;
    if (current >= target) continue;
    const ratio = current / target;
    if (ratio < bestRatio) {
      bestRatio = ratio;
      best = cat;
    }
  }
  return best;
}

class ExternalScraperManager {
  private activePromise: Promise<ExternalScrapeStatus> | null = null;
  private stopRequested = false;
  private cachedCounts: Record<ScrapeCategory, number> | null = null;
  private onBatchAdded: (() => void) | null = null;

  setOnBatchAdded(cb: (() => void) | null): void {
    this.onBatchAdded = cb;
  }

  getStatus(): ExternalScrapeStatus {
    const db = loadDb();
    if (!this.cachedCounts) {
      this.cachedCounts = computeExternalCategoryCounts(db.videos);
      db.scrapeState.countsByCategory = { ...this.cachedCounts };
      db.scrapeState.totalScraped = getTotalScrapeCount(this.cachedCounts);
      db.scrapeState.totalTarget = SCRAPE_TOTAL_TARGET;
      db.scrapeState.targets = { ...SCRAPE_CATEGORY_TARGETS };
      db.scrapeState.catalogVersion = CURRENT_SCRAPE_CATALOG_VERSION;
    }
    const total = getTotalScrapeCount(this.cachedCounts);
    return {
      ...db.scrapeState,
      countsByCategory: { ...this.cachedCounts },
      totalScraped: total,
      totalTarget: SCRAPE_TOTAL_TARGET,
      targets: { ...SCRAPE_CATEGORY_TARGETS },
      catalogVersion: CURRENT_SCRAPE_CATALOG_VERSION,
      status: this.activePromise
        ? 'running'
        : total >= SCRAPE_TOTAL_TARGET
        ? 'completed'
        : 'idle',
    };
  }

  ensureBackgroundScrapeStarted(): void {
    const status = this.getStatus();
    if (status.totalScraped >= SCRAPE_TOTAL_TARGET || this.activePromise) {
      return;
    }
    void this.runUntilTarget().catch((err) => {
      const db = loadDb();
      db.scrapeState.status = 'idle';
      db.scrapeState.lastError = err instanceof Error ? err.message : 'Background scrape stopped';
      saveDb(db);
    });
  }

  async runBatch(maxNewVideos = 500): Promise<ExternalScrapeStatus> {
    if (this.activePromise) {
      return this.getStatus();
    }
    return this.runUntilTarget(maxNewVideos);
  }

  requestStop(): void {
    this.stopRequested = true;
  }

  private async runUntilTarget(limitThisRun = SCRAPE_TOTAL_TARGET): Promise<ExternalScrapeStatus> {
    if (this.activePromise) return this.activePromise;

    this.stopRequested = false;
    this.activePromise = (async () => {
      const db = loadDb();
      const account = ensureExternalSourceAccount(db);
      syncScrapeCountsFromVideos(db);
      this.cachedCounts = { ...db.scrapeState.countsByCategory };
      db.scrapeState.status = 'running';
      db.scrapeState.lastError = null;
      saveDb(db);

      const seenSourceUrls = new Set<string>();
      const seenTitles = new Set<string>();
      for (const v of db.videos) {
        if (v.externalSourceUrl) seenSourceUrls.add(v.externalSourceUrl);
        if (v.title) seenTitles.add(`${v.externalPlatform || ''}:${v.title.toLowerCase()}`);
      }

      let addedThisRun = 0;
      let pendingDiskBatch: ReturnType<typeof buildVideoRecordFromScraped>[] = [];
      let sinceLastDbMetaSave = 0;
      let lastLogAt = Date.now();
      const runStartedAt = Date.now();

      const shouldStop = (): boolean =>
        this.stopRequested ||
        addedThisRun >= limitThisRun ||
        getTotalScrapeCount(db.scrapeState.countsByCategory) >= SCRAPE_TOTAL_TARGET;

      const flushPending = (forceMetaSave = false): void => {
        if (pendingDiskBatch.length > 0) {
          const toWrite = pendingDiskBatch;
          pendingDiskBatch = [];
          appendExternalVideosToDisk(toWrite);
          db.scrapeState.lastBatchAt = new Date().toISOString();
          this.cachedCounts = { ...db.scrapeState.countsByCategory };
          if (this.onBatchAdded) {
            try {
              this.onBatchAdded();
            } catch {
              // ignore cache callback error
            }
          }
        }
        if (forceMetaSave || sinceLastDbMetaSave >= 1500) {
          sinceLastDbMetaSave = 0;
          saveDb(db);
        }
        const now = Date.now();
        if (now - lastLogAt >= 12_000) {
          lastLogAt = now;
          const elapsedSec = Math.max(1, (now - runStartedAt) / 1000);
          const rate = Math.round(addedThisRun / elapsedSec);
          const c = db.scrapeState.countsByCategory;
          console.log(
            `[HopPic Scraper] ${db.scrapeState.totalScraped.toLocaleString()} / ${SCRAPE_TOTAL_TARGET.toLocaleString()} (+${rate}/s) | meme:${c.meme} anime:${c.anime_movie_edits} edu:${c.educational} random:${c.random}`,
          );
        }
      };

      const appendItems = (items: RawScrapedItem[], category: ScrapeCategory): number => {
        if (items.length === 0) return 0;
        const cap = SCRAPE_CATEGORY_TARGETS[category];
        let added = 0;
        const accountInfo = {
          id: account.id,
          username: account.username,
          displayName: account.displayName,
          avatarUrl: account.avatarUrl || '',
        };
        for (const item of items) {
          if (db.scrapeState.countsByCategory[category] >= cap) break;
          if (addedThisRun >= limitThisRun) break;
          if (seenSourceUrls.has(item.sourceUrl)) continue;
          const titleKey = `${item.platformName}:${item.title.toLowerCase()}`;
          if (seenTitles.has(titleKey)) continue;

          seenSourceUrls.add(item.sourceUrl);
          seenTitles.add(titleKey);

          const record = buildVideoRecordFromScraped(item, category, accountInfo);
          db.videos.push(record);
          pendingDiskBatch.push(record);
          db.scrapeState.countsByCategory[category] += 1;
          db.scrapeState.totalScraped += 1;
          added += 1;
          addedThisRun += 1;
          sinceLastDbMetaSave += 1;
        }
        if (this.cachedCounts) {
          this.cachedCounts[category] = db.scrapeState.countsByCategory[category];
        }
        if (pendingDiskBatch.length >= 200) {
          flushPending(false);
        }
        return added;
      };

      try {
        // ====================================================================
        // WAVE 1: Balanced Round-Robin Starter (YouTube Shorts/Search with
        // continuation, verified creator RSS feeds, Coub page 1-2, Dailymotion)
        // Gives immediate variety across Meme, Anime Edits, Educational & Gaming!
        // ====================================================================
        const wave1Tasks: Array<() => Promise<void>> = [];
        const maxYtQ = Math.max(
          ...SCRAPE_CATEGORY_ORDER.map((c) => YOUTUBE_SEARCH_QUERIES[c]?.length || 0),
        );
        for (let i = 0; i < maxYtQ; i += 1) {
          for (const category of SCRAPE_CATEGORY_ORDER) {
            const q = YOUTUBE_SEARCH_QUERIES[category]?.[i];
            if (!q) continue;
            wave1Tasks.push(async () => {
              if (db.scrapeState.countsByCategory[category] >= SCRAPE_CATEGORY_TARGETS[category]) return;
              const items = await fetchYouTubeSearchVideos(q, 3);
              appendItems(items, category);
            });
          }
        }
        const maxFeeds = Math.max(
          ...SCRAPE_CATEGORY_ORDER.map((c) => buildYouTubeFeedUrls(c).length),
        );
        const feedsByCat = Object.fromEntries(
          SCRAPE_CATEGORY_ORDER.map((c) => [c, buildYouTubeFeedUrls(c)]),
        ) as Record<ScrapeCategory, string[]>;
        for (let i = 0; i < maxFeeds; i += 1) {
          for (const category of SCRAPE_CATEGORY_ORDER) {
            const feedUrl = feedsByCat[category][i];
            if (!feedUrl) continue;
            wave1Tasks.push(async () => {
              if (db.scrapeState.countsByCategory[category] >= SCRAPE_CATEGORY_TARGETS[category]) return;
              const items = await fetchYouTubeFeedVideos(feedUrl);
              appendItems(items, category);
            });
          }
        }
        await runWithConcurrency(wave1Tasks, 6, shouldStop);
        flushPending(true);

        // ====================================================================
        // WAVE 2: High-Throughput Balanced Dailymotion Search Queries
        // (100 real US/English clips per request, pages 1-10 across 4 categories)
        // ====================================================================
        if (!shouldStop()) {
          const dmQueryTasks: Array<() => Promise<void>> = [];
          const maxDmQ = Math.max(
            ...SCRAPE_CATEGORY_ORDER.map((c) => DAILYMOTION_QUERIES[c]?.length || 0),
          );
          for (let page = 1; page <= 10; page += 1) {
            for (let i = 0; i < maxDmQ; i += 1) {
              for (const category of SCRAPE_CATEGORY_ORDER) {
                const query = DAILYMOTION_QUERIES[category]?.[i];
                if (!query) continue;
                dmQueryTasks.push(async () => {
                  if (db.scrapeState.countsByCategory[category] >= SCRAPE_CATEGORY_TARGETS[category]) return;
                  const res = await fetchDailymotionBatch({
                    query,
                    page,
                    limit: 100,
                    sort: page <= 5 ? 'visited' : 'recent',
                    minViews: page <= 5 ? 150 : 25,
                  });
                  appendItems(res.items, category);
                });
              }
            }
          }
          await runWithConcurrency(dmQueryTasks, 6, shouldStop);
          flushPending(true);
        }

        // ====================================================================
        // WAVE 3: High-Throughput Balanced Coub Native MP4 Loops
        // (plays natively inside HopPic <video> with zero iframe chrome!)
        // ====================================================================
        if (!shouldStop()) {
          const coubTasks: Array<() => Promise<void>> = [];
          // First include Coub hot/rising/explore feeds distributed across categories
          for (const feed of COUB_TIMELINE_FEEDS) {
            for (let page = 1; page <= 25; page += 1) {
              coubTasks.push(async () => {
                const cat = pickBalancedCategory(db.scrapeState.countsByCategory);
                if (!cat) return;
                const items = await fetchCoubTimelineFeed(feed, page, 25, 250);
                appendItems(items, cat);
              });
            }
          }
          const maxTags = Math.max(
            ...SCRAPE_CATEGORY_ORDER.map((c) => COUB_TAG_QUERIES[c]?.length || 0),
          );
          const orderModes: Array<'views_count' | 'likes_count' | 'newest'> = [
            'views_count',
            'likes_count',
            'newest',
          ];
          for (const orderBy of orderModes) {
            for (let page = 1; page <= 30; page += 1) {
              for (let i = 0; i < maxTags; i += 1) {
                for (const category of SCRAPE_CATEGORY_ORDER) {
                  const tag = COUB_TAG_QUERIES[category]?.[i];
                  if (!tag) continue;
                  coubTasks.push(async () => {
                    if (db.scrapeState.countsByCategory[category] >= SCRAPE_CATEGORY_TARGETS[category]) return;
                    const items = await fetchCoubTagVideos(tag, page, 25, orderBy, 300);
                    appendItems(items, category);
                  });
                }
              }
            }
          }
          await runWithConcurrency(coubTasks, 8, shouldStop);
          flushPending(true);
        }

        // ====================================================================
        // WAVE 4: Deep Dailymotion Channel × Half-Year Time-Window Matrix (2015–2026)
        // + Vimeo HD Creative Channels to push smoothly all the way to 100,000!
        // ====================================================================
        if (!shouldStop()) {
          const vimeoTasks: Array<() => Promise<void>> = [];
          for (const category of SCRAPE_CATEGORY_ORDER) {
            for (const channel of VIMEO_CHANNELS[category] || []) {
              for (let page = 1; page <= 3; page += 1) {
                vimeoTasks.push(async () => {
                  if (db.scrapeState.countsByCategory[category] >= SCRAPE_CATEGORY_TARGETS[category]) return;
                  const items = await fetchVimeoChannelVideos(channel, page);
                  appendItems(items, category);
                });
              }
            }
          }
          await runWithConcurrency(vimeoTasks, 4, shouldStop);
          flushPending(false);

          const windows = buildDailymotionTimeWindows();
          const dmWindowTasks: Array<() => Promise<void>> = [];
          const maxChans = Math.max(
            ...SCRAPE_CATEGORY_ORDER.map((c) => DAILYMOTION_CHANNELS[c]?.length || 0),
          );
          for (const sort of ['visited', 'recent'] as const) {
            for (const win of windows) {
              for (let i = 0; i < maxChans; i += 1) {
                for (const category of SCRAPE_CATEGORY_ORDER) {
                  const chan = DAILYMOTION_CHANNELS[category]?.[i];
                  if (!chan) continue;
                  dmWindowTasks.push(async () => {
                    if (db.scrapeState.countsByCategory[category] >= SCRAPE_CATEGORY_TARGETS[category]) return;
                    for (let page = 1; page <= 10; page += 1) {
                      if (shouldStop() || db.scrapeState.countsByCategory[category] >= SCRAPE_CATEGORY_TARGETS[category]) break;
                      const res = await fetchDailymotionBatch({
                        channel: chan,
                        page,
                        limit: 100,
                        sort,
                        createdAfter: win.after,
                        createdBefore: win.before,
                        minViews: sort === 'visited' ? 100 : 10,
                      });
                      appendItems(res.items, category);
                      if (!res.hasMore) break;
                      await sleep(25);
                    }
                  });
                }
              }
            }
          }
          await runWithConcurrency(dmWindowTasks, 6, shouldStop);
          flushPending(true);
        }

        // ====================================================================
        // WAVE 5: Extended Coub Deep Pagination (pages 31..160) if any slot remains
        // ====================================================================
        if (!shouldStop()) {
          const deepCoubTasks: Array<() => Promise<void>> = [];
          const maxTags = Math.max(
            ...SCRAPE_CATEGORY_ORDER.map((c) => COUB_TAG_QUERIES[c]?.length || 0),
          );
          for (let page = 31; page <= 160; page += 1) {
            for (let i = 0; i < maxTags; i += 1) {
              for (const category of SCRAPE_CATEGORY_ORDER) {
                const tag = COUB_TAG_QUERIES[category]?.[i];
                if (!tag) continue;
                deepCoubTasks.push(async () => {
                  const targetCat =
                    db.scrapeState.countsByCategory[category] < SCRAPE_CATEGORY_TARGETS[category]
                      ? category
                      : pickBalancedCategory(db.scrapeState.countsByCategory);
                  if (!targetCat) return;
                  const items = await fetchCoubTagVideos(tag, page, 25, 'views_count', 100);
                  appendItems(items, targetCat);
                });
              }
            }
          }
          await runWithConcurrency(deepCoubTasks, 8, shouldStop);
          flushPending(true);
        }

        flushPending(true);
        const nextNeeded = getNextScrapeCategory(db.scrapeState.countsByCategory);
        db.scrapeState.status = nextNeeded === null ? 'completed' : 'idle';
        db.scrapeState.lastBatchAt = new Date().toISOString();
        this.cachedCounts = { ...db.scrapeState.countsByCategory };
        saveDb(db);
        console.log(
          `[HopPic Scraper] Run finished: ${db.scrapeState.totalScraped.toLocaleString()} / ${SCRAPE_TOTAL_TARGET.toLocaleString()} (${db.scrapeState.status})`,
        );
        return { ...db.scrapeState };
      } catch (err) {
        flushPending(true);
        db.scrapeState.status = 'idle';
        db.scrapeState.lastError = err instanceof Error ? err.message : 'External scrape failed';
        saveDb(db);
        return { ...db.scrapeState };
      } finally {
        this.activePromise = null;
      }
    })();

    return this.activePromise;
  }
}

export const externalScraper = new ExternalScraperManager();
export { interleaveScrapedBatches };
