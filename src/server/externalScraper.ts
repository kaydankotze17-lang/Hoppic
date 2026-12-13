/**
 * @file src/server/externalScraper.ts
 * @description Node.js resumable background scraper for 10,000 real modern (2000s–2026)
 * videos under "External Source Videos" (2K Meme, 2K Anime/Movie Edits, 2K Educational,
 * 4K Random) interleaving Coub native MP4s, YouTube Popular/Shorts/Search, US/English
 * Dailymotion, and Vimeo.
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
  COUB_TAG_QUERIES,
  DAILYMOTION_QUERIES,
  VIMEO_CHANNELS,
  YOUTUBE_SEARCH_QUERIES,
  buildVideoRecordFromScraped,
  buildYouTubeFeedUrls,
  fetchCoubTagVideos,
  fetchDailymotionVideos,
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

          // Phase 1: Heavily favor Coub native MP4+MP3 loops (~75%) interleaved with YouTube Popular/Shorts/Search (~25%)
          // so consecutive swipes play natively without external bot-wall friction.
          const ytFeeds = buildYouTubeFeedUrls(category);
          const coubTags = COUB_TAG_QUERIES[category] || [];
          const ytQueries = YOUTUBE_SEARCH_QUERIES[category] || [];

          const starterRounds = Math.max(ytQueries.length, coubTags.length);
          for (let i = 0; i < starterRounds; i += 1) {
            if (this.stopRequested || addedThisRun >= limitThisRun) break;
            if (db.scrapeState.countsByCategory[category] >= targetForCategory) break;

            const tagPrimary = coubTags[i] || coubTags[i % Math.max(1, coubTags.length)];
            const tagSecondary = coubTags[(i + 1) % Math.max(1, coubTags.length)];

            const coubA = tagPrimary ? fetchCoubTagVideos(tagPrimary, 1, 25) : Promise.resolve([]);
            const coubB = tagPrimary ? fetchCoubTagVideos(tagPrimary, 2, 25) : Promise.resolve([]);
            const coubC = tagSecondary ? fetchCoubTagVideos(tagSecondary, 1, 25) : Promise.resolve([]);
            const ytSearchPromise = ytQueries[i] ? fetchYouTubeSearchVideos(ytQueries[i]) : Promise.resolve([]);
            const ytFeedA = ytFeeds[i] ? fetchYouTubeFeedVideos(ytFeeds[i]) : Promise.resolve([]);

            const [coubResA, coubResB, coubResC, ytSearchRes, feedARes] = await Promise.all([
              coubA,
              coubB,
              coubC,
              ytSearchPromise,
              ytFeedA,
            ]);
            const ytCombined = interleaveScrapedBatches(ytSearchRes, feedARes).slice(0, 20);
            const interleaved = interleaveScrapedBatches(coubResA, coubResB, coubResC, ytCombined);
            unsavedCount += appendItems(interleaved, category);
            if (unsavedCount >= 30) {
              unsavedCount = flushIfNeeded(unsavedCount);
            }
            await sleep(90);
          }

          // Finish any remaining YouTube channel Popular/Shorts/Latest feeds
          for (let j = starterRounds * 2; j < ytFeeds.length; j += 1) {
            if (this.stopRequested || addedThisRun >= limitThisRun) break;
            if (db.scrapeState.countsByCategory[category] >= targetForCategory) break;
            const feedItems = await fetchYouTubeFeedVideos(ytFeeds[j]);
            unsavedCount += appendItems(feedItems, category);
            if (unsavedCount >= 35) unsavedCount = flushIfNeeded(unsavedCount);
            await sleep(70);
          }

          // Phase 2: Paginate deep into Coub top-viewed tag pages (native MP4 + audio!)
          for (const tag of coubTags) {
            if (this.stopRequested || addedThisRun >= limitThisRun) break;
            if (db.scrapeState.countsByCategory[category] >= targetForCategory) break;
            for (let page = 2; page <= 10; page += 1) {
              if (this.stopRequested || addedThisRun >= limitThisRun) break;
              if (db.scrapeState.countsByCategory[category] >= targetForCategory) break;
              const coubPageItems = await fetchCoubTagVideos(tag, page, 25);
              if (coubPageItems.length === 0) break;
              unsavedCount += appendItems(coubPageItems, category);
              if (unsavedCount >= 60) unsavedCount = flushIfNeeded(unsavedCount);
              await sleep(100);
            }
          }

          // Phase 3: Vimeo creative channels
          for (const channel of VIMEO_CHANNELS[category]) {
            if (this.stopRequested || addedThisRun >= limitThisRun) break;
            if (db.scrapeState.countsByCategory[category] >= targetForCategory) break;
            for (let page = 1; page <= 3; page += 1) {
              const vimeoItems = await fetchVimeoChannelVideos(channel, page);
              unsavedCount += appendItems(vimeoItems, category);
              if (unsavedCount >= 40) unsavedCount = flushIfNeeded(unsavedCount);
              if (vimeoItems.length === 0) break;
              await sleep(80);
            }
          }

          // Phase 4: US/English Dailymotion 2005+ viral clips sorted by views
          for (const query of DAILYMOTION_QUERIES[category]) {
            if (this.stopRequested || addedThisRun >= limitThisRun) break;
            if (db.scrapeState.countsByCategory[category] >= targetForCategory) break;
            for (let page = 1; page <= 8; page += 1) {
              if (this.stopRequested || addedThisRun >= limitThisRun) break;
              if (db.scrapeState.countsByCategory[category] >= targetForCategory) break;
              const dmItems = await fetchDailymotionVideos(query, page, 100);
              if (dmItems.length === 0) break;
              unsavedCount += appendItems(dmItems, category);
              if (unsavedCount >= 100) unsavedCount = flushIfNeeded(unsavedCount);
              await sleep(120);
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
