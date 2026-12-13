/**
 * @file src/server/externalScraper.ts
 * @description Node.js resumable, rate-paced background scraper for 10,000 real public
 * external videos under "External Source Videos" (2K Meme, 2K Anime/Movie Edits,
 * 2K Educational, 4K Random). Uses scraperCore.ts primitives + local store.
 */

import type { ExternalScrapeStatus } from '../shared/types';
import {
  SCRAPE_CATEGORY_ORDER,
  SCRAPE_CATEGORY_TARGETS,
  SCRAPE_TOTAL_TARGET,
  type ScrapeCategory,
  getNextScrapeCategory,
} from '../shared/feedScrollRules';
import {
  ARCHIVE_QUERIES,
  DAILYMOTION_QUERIES,
  VIMEO_CHANNELS,
  YOUTUBE_FEEDS,
  buildVideoRecordFromScraped,
  fetchArchiveDirectVideos,
  fetchDailymotionVideos,
  fetchVimeoChannelVideos,
  fetchYouTubeFeedVideos,
  syncScrapeCountsFromVideos,
  type RawScrapedItem,
} from './scraperCore';
import { ensureExternalSourceAccount, loadDb, saveDb } from './store';

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

class ExternalScraperManager {
  private activePromise: Promise<ExternalScrapeStatus> | null = null;
  private stopRequested = false;

  getStatus(): ExternalScrapeStatus {
    const db = loadDb();
    syncScrapeCountsFromVideos(db);
    return {
      ...db.scrapeState,
      status: this.activePromise
        ? 'running'
        : db.scrapeState.totalScraped >= SCRAPE_TOTAL_TARGET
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

  async runBatch(maxNewVideos = 150): Promise<ExternalScrapeStatus> {
    if (this.activePromise) {
      return this.getStatus();
    }
    return this.runUntilTarget(maxNewVideos);
  }

  private async runUntilTarget(limitThisRun = SCRAPE_TOTAL_TARGET): Promise<ExternalScrapeStatus> {
    if (this.activePromise) return this.activePromise;

    this.stopRequested = false;
    this.activePromise = (async () => {
      const db = loadDb();
      const account = ensureExternalSourceAccount(db);
      syncScrapeCountsFromVideos(db);
      db.scrapeState.status = 'running';
      db.scrapeState.lastError = null;
      saveDb(db);

      const seenSourceUrls = new Set<string>(
        db.videos.map((v) => v.externalSourceUrl).filter((u): u is string => Boolean(u)),
      );
      const seenTitles = new Set<string>(
        db.videos.map((v) => `${v.externalPlatform || ''}:${v.title.toLowerCase()}`),
      );

      let addedThisRun = 0;

      const appendItems = (items: RawScrapedItem[], category: ScrapeCategory): number => {
        const cap = SCRAPE_CATEGORY_TARGETS[category];
        let added = 0;
        for (const item of items) {
          if (db.scrapeState.countsByCategory[category] >= cap) break;
          if (addedThisRun >= limitThisRun) break;
          if (seenSourceUrls.has(item.sourceUrl)) continue;
          const titleKey = `${item.platformName}:${item.title.toLowerCase()}`;
          if (seenTitles.has(titleKey)) continue;

          seenSourceUrls.add(item.sourceUrl);
          seenTitles.add(titleKey);

          const record = buildVideoRecordFromScraped(item, category, {
            id: account.id,
            username: account.username,
            displayName: account.displayName,
            avatarUrl: account.avatarUrl || '',
          });
          db.videos.push(record);
          db.scrapeState.countsByCategory[category] += 1;
          db.scrapeState.totalScraped += 1;
          added += 1;
          addedThisRun += 1;
        }
        return added;
      };

      const flushIfNeeded = (pendingCount: number): number => {
        if (pendingCount > 0) {
          db.scrapeState.lastBatchAt = new Date().toISOString();
          saveDb(db);
        }
        return 0;
      };

      try {
        for (const category of SCRAPE_CATEGORY_ORDER) {
          if (this.stopRequested || addedThisRun >= limitThisRun) break;
          const targetForCategory = SCRAPE_CATEGORY_TARGETS[category];
          if (db.scrapeState.countsByCategory[category] >= targetForCategory) continue;

          let unsavedCount = 0;

          for (const archiveQuery of ARCHIVE_QUERIES[category]) {
            if (this.stopRequested || addedThisRun >= limitThisRun) break;
            if (db.scrapeState.countsByCategory[category] >= targetForCategory) break;
            for (let page = 1; page <= 3; page += 1) {
              if (db.scrapeState.countsByCategory[category] >= targetForCategory || addedThisRun >= limitThisRun) break;
              const archiveItems = await fetchArchiveDirectVideos(archiveQuery, page, 24);
              const added = appendItems(archiveItems, category);
              unsavedCount += added;
              if (unsavedCount >= 12) unsavedCount = flushIfNeeded(unsavedCount);
              if (archiveItems.length === 0) break;
              await sleep(120);
            }
          }

          for (const feedUrl of YOUTUBE_FEEDS[category]) {
            if (this.stopRequested || addedThisRun >= limitThisRun) break;
            if (db.scrapeState.countsByCategory[category] >= targetForCategory) break;
            const ytItems = await fetchYouTubeFeedVideos(feedUrl);
            unsavedCount += appendItems(ytItems, category);
            if (unsavedCount >= 25) unsavedCount = flushIfNeeded(unsavedCount);
            await sleep(80);
          }

          for (const channel of VIMEO_CHANNELS[category]) {
            if (this.stopRequested || addedThisRun >= limitThisRun) break;
            if (db.scrapeState.countsByCategory[category] >= targetForCategory) break;
            for (let page = 1; page <= 3; page += 1) {
              const vimeoItems = await fetchVimeoChannelVideos(channel, page);
              unsavedCount += appendItems(vimeoItems, category);
              if (unsavedCount >= 25) unsavedCount = flushIfNeeded(unsavedCount);
              if (vimeoItems.length === 0) break;
              await sleep(80);
            }
          }

          for (const query of DAILYMOTION_QUERIES[category]) {
            if (this.stopRequested || addedThisRun >= limitThisRun) break;
            if (db.scrapeState.countsByCategory[category] >= targetForCategory) break;

            for (let page = 1; page <= 10; page += 1) {
              if (this.stopRequested || addedThisRun >= limitThisRun) break;
              if (db.scrapeState.countsByCategory[category] >= targetForCategory) break;

              const dmItems = await fetchDailymotionVideos(query, page, 100);
              if (dmItems.length === 0) break;

              const added = appendItems(dmItems, category);
              unsavedCount += added;
              if (unsavedCount >= 100) {
                unsavedCount = flushIfNeeded(unsavedCount);
              }
              await sleep(140);
            }
          }

          if (db.scrapeState.countsByCategory[category] < targetForCategory && addedThisRun < limitThisRun) {
            for (const archiveQuery of ARCHIVE_QUERIES[category]) {
              for (let page = 4; page <= 20; page += 1) {
                if (db.scrapeState.countsByCategory[category] >= targetForCategory || addedThisRun >= limitThisRun) break;
                const moreArchive = await fetchArchiveDirectVideos(archiveQuery, page, 30);
                if (moreArchive.length === 0) break;
                unsavedCount += appendItems(moreArchive, category);
                if (unsavedCount >= 40) unsavedCount = flushIfNeeded(unsavedCount);
                await sleep(140);
              }
            }
          }

          unsavedCount = flushIfNeeded(unsavedCount);
        }

        const nextNeeded = getNextScrapeCategory(db.scrapeState.countsByCategory);
        db.scrapeState.status = nextNeeded === null ? 'completed' : 'idle';
        db.scrapeState.lastBatchAt = new Date().toISOString();
        saveDb(db);
        return { ...db.scrapeState };
      } catch (err) {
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
