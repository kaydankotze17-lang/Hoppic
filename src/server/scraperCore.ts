/**
 * @file src/server/scraperCore.ts
 * @description Runtime-agnostic external public video scraping helpers for both
 * Cloudflare Workers (bounded single-batch) and Node.js (resumable 10K background scraper).
 */

import crypto from 'node:crypto';
import type { ExternalScrapeStatus, VideoRecord } from '../shared/types';
import {
  EXTERNAL_SOURCE_ACCOUNT,
  SCRAPE_CATEGORY_ORDER,
  SCRAPE_CATEGORY_TARGETS,
  SCRAPE_TOTAL_TARGET,
  type ScrapeCategory,
  getNextScrapeCategory,
  getTotalScrapeCount,
} from '../shared/feedScrollRules';
import { parseExternalSocialVideo, sanitizeExternalHttpUrl } from '../shared/videoRules';
import { ensureExternalSourceAccount, type StoredDatabase } from './storeCore';

export interface RawScrapedItem {
  sourceUrl: string;
  platformName: string;
  title: string;
  authorHandle: string;
  posterUrl: string;
  directVideoUrl: string;
  embedUrl: string | null;
  playbackMode: 'native_video' | 'upgraded_embed';
  durationSec: number;
  tags: string[];
}

export const CATEGORY_HASHTAGS: Record<ScrapeCategory, string[]> = {
  meme: ['meme', 'funny', 'comedy'],
  anime_movie_edits: ['animeedit', 'movieedit', 'edit'],
  educational: ['educational', 'learning', 'science'],
  random: ['trending', 'clips', 'explore'],
};

export const DAILYMOTION_QUERIES: Record<ScrapeCategory, string[]> = {
  meme: [
    'meme',
    'funny meme',
    'dank meme',
    'meme compilation',
    'try not to laugh',
    'funny cat meme',
    'dog meme',
    'comedy skit',
    'funny fail',
    'prank funny',
    'unexpected funny',
    'funny reaction',
    'viral meme',
    'parody comedy',
    'hilarious clips',
    'funny moments',
    'animals funny',
    'gaming funny moments',
    'meme shorts',
    'laugh compilation',
    'comedy clips',
    'relatable meme',
  ],
  anime_movie_edits: [
    'anime edit',
    'amv anime',
    'anime amv',
    'movie edit',
    'cinema edit',
    'anime fight scene',
    'sakuga anime',
    'film edit',
    'action movie scene',
    'anime tribute',
    'marvel edit',
    'superhero edit',
    'star wars edit',
    'anime opening',
    'animation short film',
    'cgi short film',
    'sci fi short film',
    'anime shorts',
    'movie tribute',
    'anime moments',
    'stop motion animation',
    'cinematic edit',
  ],
  educational: [
    'science experiment',
    'physics explained',
    'space documentary',
    'astronomy explained',
    'history documentary',
    'biology explained',
    'chemistry experiment',
    'math tutorial',
    'engineering explained',
    'coding tutorial',
    'geography facts',
    'nature documentary',
    'wildlife documentary',
    'ocean documentary',
    'robotics technology',
    'psychology facts',
    'ancient history',
    'earth science',
    'solar system',
    'how things work',
    'medical science',
    'architecture history',
  ],
  random: [
    'gaming highlights',
    'music video',
    'skateboarding tricks',
    'street food',
    'cooking recipe',
    'travel vlog',
    'nature scenery',
    'art timelapse',
    'sports highlights',
    'basketball highlights',
    'football skills',
    'car drifting',
    'parkour',
    'magic trick',
    'dance choreography',
    'tech review',
    'fitness workout',
    'diy craft',
    'photography tips',
    'surfing waves',
    'snowboarding',
    'drone footage',
    'piano cover',
    'guitar solo',
    'pet tricks',
    'mountain biking',
    'motorsport racing',
    'esports highlights',
    'live concert',
    'beatbox',
    'woodworking',
    'pottery art',
    'camping outdoor',
    'cycling adventure',
    'soccer goals',
    'trick shot',
    'origami craft',
    'aquarium fish',
    'street dance',
    'culinary chef',
  ],
};

export const ARCHIVE_QUERIES: Record<ScrapeCategory, string[]> = {
  meme: [
    'mediatype:movies AND format:"MPEG4" AND (subject:comedy OR subject:humor OR title:funny)',
    'mediatype:movies AND format:"MPEG4" AND collection:comedy_films',
  ],
  anime_movie_edits: [
    'mediatype:movies AND format:"MPEG4" AND (collection:animationandcartoons OR subject:animation)',
    'mediatype:movies AND format:"MPEG4" AND (collection:classic_cartoons OR collection:film_noir)',
  ],
  educational: [
    'mediatype:movies AND format:"MPEG4" AND (collection:nasa OR subject:science OR subject:education)',
    'mediatype:movies AND format:"MPEG4" AND collection:prelinger AND (subject:science OR subject:history)',
  ],
  random: [
    'mediatype:movies AND format:"MPEG4" AND collection:prelinger',
    'mediatype:movies AND format:"MPEG4" AND collection:opensource_movies',
    'mediatype:movies AND format:"MPEG4" AND collection:stock_footage',
  ],
};

export const YOUTUBE_FEEDS: Record<ScrapeCategory, string[]> = {
  meme: [
    'https://www.youtube.com/feeds/videos.xml?channel_id=UCqECaJ8Gagnn7YCbPEzWH6g',
    'https://www.youtube.com/feeds/videos.xml?channel_id=UC-lHJZR3Gqxm24_Vd_AJ5Yw',
  ],
  anime_movie_edits: [
    'https://www.youtube.com/feeds/videos.xml?channel_id=UC6107grRI4m0o2-emgoDnAA',
    'https://www.youtube.com/feeds/videos.xml?channel_id=UC_x5XG1OV2P6uZZ5FSM9Ttw',
  ],
  educational: [
    'https://www.youtube.com/feeds/videos.xml?channel_id=UCsXVk37bltHxD1rDPwtNM8Q',
    'https://www.youtube.com/feeds/videos.xml?channel_id=UCsooa4yRKGN_zEE8iknghZA',
    'https://www.youtube.com/feeds/videos.xml?channel_id=UCHnyfMqiRRG1u-2MsSQLbXA',
    'https://www.youtube.com/feeds/videos.xml?channel_id=UCYO_jab_esuFRV4b17AJtAw',
    'https://www.youtube.com/feeds/videos.xml?channel_id=UCX6b17PVsYBQ0ip5gyeme-Q',
    'https://www.youtube.com/feeds/videos.xml?channel_id=UCpVm7bg6pXKo1Pr6k5kxG9A',
    'https://www.youtube.com/feeds/videos.xml?channel_id=UCZYTClx2T1of7BRZ86-8fow',
    'https://www.youtube.com/feeds/videos.xml?channel_id=UC2C_jShtL725hvbm1arSV9w',
    'https://www.youtube.com/feeds/videos.xml?channel_id=UC6nSFpj9HTCZ5t-N3Rm3-HA',
    'https://www.youtube.com/feeds/videos.xml?channel_id=UCJ0-OtVpF0wOKEqT2Z1HEtA',
  ],
  random: [
    'https://www.youtube.com/feeds/videos.xml?channel_id=UCX6OQ3DkcsbYNE6H8uQQuVA',
    'https://www.youtube.com/feeds/videos.xml?channel_id=UCBJycsmduvYEL83R_U4JriQ',
    'https://www.youtube.com/feeds/videos.xml?channel_id=UCBcRF18a7Qf58cCRy5xuWwQ',
  ],
};

export const VIMEO_CHANNELS: Record<ScrapeCategory, string[]> = {
  meme: ['comedy'],
  anime_movie_edits: ['animation', 'shortfilms'],
  educational: ['documentary', 'hd'],
  random: ['staffpicks', 'musicvideos', 'sports', 'travel', 'design'],
};

const BLOCKED_TITLE_PATTERNS = /\b(nsfw|porn|xxx|nude|onlyfans|sex|gore|casino|betting|crypto scam)\b/i;

function decodeXmlEntities(text: string): string {
  return text
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .trim();
}

function cleanExternalTitle(rawTitle: string): string {
  return decodeXmlEntities(rawTitle).replace(/\s+/g, ' ').trim().slice(0, 120);
}

function isAcceptableTitle(title: string): boolean {
  if (!title || title.length < 3) return false;
  if (BLOCKED_TITLE_PATTERNS.test(title)) return false;
  return true;
}

async function fetchJsonWithTimeout<T>(url: string, timeoutMs = 8000): Promise<T | null> {
  const safe = sanitizeExternalHttpUrl(url);
  if (!safe) return null;
  try {
    const res = await fetch(safe, {
      signal: AbortSignal.timeout(timeoutMs),
      headers: {
        'User-Agent': 'HopPicExternalCatalog/1.0 (+https://hoppic.app)',
        Accept: 'application/json',
      },
    });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  }
}

async function fetchTextWithTimeout(url: string, timeoutMs = 8000): Promise<string | null> {
  const safe = sanitizeExternalHttpUrl(url);
  if (!safe) return null;
  try {
    const res = await fetch(safe, {
      signal: AbortSignal.timeout(timeoutMs),
      headers: {
        'User-Agent': 'HopPicExternalCatalog/1.0 (+https://hoppic.app)',
        Accept: 'application/xml,text/xml,text/plain',
      },
    });
    if (!res.ok) return null;
    return await res.text();
  } catch {
    return null;
  }
}

export async function fetchArchiveDirectVideos(
  query: string,
  page: number,
  rows = 24,
): Promise<RawScrapedItem[]> {
  const searchUrl =
    `https://archive.org/advancedsearch.php?q=${encodeURIComponent(query)}` +
    `&fl[]=identifier,title,creator,subject&sort[]=downloads+desc&rows=${rows}&page=${page}&output=json`;
  const data = await fetchJsonWithTimeout<{
    response?: {
      docs?: Array<{
        identifier?: string;
        title?: string | string[];
        creator?: string | string[];
        subject?: string | string[];
      }>;
    };
  }>(searchUrl);

  const docs = data?.response?.docs || [];
  if (docs.length === 0) return [];

  const resolved = await Promise.all(
    docs.map(async (doc): Promise<RawScrapedItem | null> => {
      if (!doc.identifier) return null;
      const rawTitle = Array.isArray(doc.title) ? doc.title[0] : doc.title || '';
      const title = cleanExternalTitle(String(rawTitle || ''));
      if (!isAcceptableTitle(title)) return null;

      const meta = await fetchJsonWithTimeout<{
        result?: Array<{ name?: string; size?: string | number; length?: string | number }>;
      }>(`https://archive.org/metadata/${encodeURIComponent(doc.identifier)}/files`, 6000);

      const files = meta?.result || [];
      const mp4Candidates = files.filter(
        (f) =>
          typeof f.name === 'string' &&
          /\.mp4$/i.test(f.name) &&
          Number(f.size || 0) >= 20_000 &&
          Number(f.size || 0) <= 120_000_000,
      );
      if (mp4Candidates.length === 0) return null;

      mp4Candidates.sort((a, b) => Number(a.size || 0) - Number(b.size || 0));
      const chosen = mp4Candidates[0];
      if (!chosen?.name) return null;

      const directVideoUrl = sanitizeExternalHttpUrl(
        `https://archive.org/download/${encodeURIComponent(doc.identifier)}/${chosen.name
          .split('/')
          .map((seg) => encodeURIComponent(seg))
          .join('/')}`,
      );
      const sourceUrl = sanitizeExternalHttpUrl(`https://archive.org/details/${encodeURIComponent(doc.identifier)}`);
      const posterUrl = sanitizeExternalHttpUrl(`https://archive.org/services/img/${encodeURIComponent(doc.identifier)}`);
      if (!directVideoUrl || !sourceUrl) return null;

      try {
        const probe = await fetch(directVideoUrl, {
          method: 'HEAD',
          signal: AbortSignal.timeout(4000),
          headers: { 'User-Agent': 'HopPicExternalCatalog/1.0 (+https://hoppic.app)' },
        });
        if (!probe.ok && probe.status !== 206) {
          return null;
        }
      } catch {
        return null;
      }

      const rawAuthor = Array.isArray(doc.creator) ? doc.creator[0] : doc.creator || 'Internet Archive';
      const rawDuration = Number(chosen.length);
      const durationSec = Number.isFinite(rawDuration) && rawDuration > 0 ? Math.min(3600, Math.round(rawDuration)) : 30;
      const rawSubjects = Array.isArray(doc.subject)
        ? doc.subject
        : typeof doc.subject === 'string'
        ? doc.subject.split(/[;,]/)
        : [];
      const tags = rawSubjects
        .map((s) => s.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 24))
        .filter(Boolean)
        .slice(0, 4);

      return {
        sourceUrl,
        platformName: 'Internet Archive',
        title,
        authorHandle: String(rawAuthor || 'Archive').slice(0, 50),
        posterUrl: posterUrl || '',
        directVideoUrl,
        embedUrl: null,
        playbackMode: 'native_video',
        durationSec,
        tags,
      };
    }),
  );

  return resolved.filter((item): item is RawScrapedItem => item !== null);
}

export async function fetchDailymotionVideos(
  query: string,
  page: number,
  limit = 100,
): Promise<RawScrapedItem[]> {
  const url =
    `https://api.dailymotion.com/videos?search=${encodeURIComponent(query)}` +
    `&flags=no_live&shorter_than=20&limit=${limit}&page=${page}` +
    `&fields=id,title,duration,thumbnail_720_url,url,owner.screenname,tags,allow_embed`;
  const data = await fetchJsonWithTimeout<{
    list?: Array<{
      id?: string;
      title?: string;
      duration?: number;
      thumbnail_720_url?: string;
      url?: string;
      'owner.screenname'?: string;
      tags?: string[];
      allow_embed?: boolean;
    }>;
  }>(url);

  const list = data?.list || [];
  const items: RawScrapedItem[] = [];

  for (const row of list) {
    if (!row.id || row.allow_embed === false) continue;
    const title = cleanExternalTitle(row.title || '');
    if (!isAcceptableTitle(title)) continue;
    const sourceUrl = sanitizeExternalHttpUrl(row.url || `https://www.dailymotion.com/video/${row.id}`);
    if (!sourceUrl) continue;
    const parsed = parseExternalSocialVideo(sourceUrl);
    if (!parsed.valid || !parsed.embedUrl) continue;

    const posterUrl = sanitizeExternalHttpUrl(row.thumbnail_720_url || '') || '';
    const tags = Array.isArray(row.tags)
      ? row.tags
          .map((t) => String(t).toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 24))
          .filter(Boolean)
          .slice(0, 4)
      : [];

    items.push({
      sourceUrl,
      platformName: 'Dailymotion',
      title,
      authorHandle: String(row['owner.screenname'] || 'Dailymotion').slice(0, 50),
      posterUrl,
      directVideoUrl: '',
      embedUrl: parsed.embedUrl,
      playbackMode: 'upgraded_embed',
      durationSec: typeof row.duration === 'number' && row.duration > 0 ? Math.round(row.duration) : 30,
      tags,
    });
  }

  return items;
}

export async function fetchYouTubeFeedVideos(feedUrl: string): Promise<RawScrapedItem[]> {
  const xml = await fetchTextWithTimeout(feedUrl);
  if (!xml) return [];

  const entries = xml.match(/<entry>[\s\S]*?<\/entry>/g) || [];
  const items: RawScrapedItem[] = [];

  for (const entry of entries) {
    const idMatch = entry.match(/<yt:videoId>([^<]+)<\/yt:videoId>/);
    const titleMatch = entry.match(/<title>([\s\S]*?)<\/title>/);
    const authorMatch = entry.match(/<author>\s*<name>([\s\S]*?)<\/name>/);
    const videoId = idMatch?.[1]?.trim();
    if (!videoId || !/^[A-Za-z0-9_-]{6,20}$/.test(videoId)) continue;

    const title = cleanExternalTitle(titleMatch?.[1] || '');
    if (!isAcceptableTitle(title)) continue;

    const sourceUrl = `https://www.youtube.com/watch?v=${videoId}`;
    const parsed = parseExternalSocialVideo(sourceUrl);
    if (!parsed.valid || !parsed.embedUrl) continue;

    items.push({
      sourceUrl,
      platformName: 'YouTube',
      title,
      authorHandle: cleanExternalTitle(authorMatch?.[1] || 'YouTube').slice(0, 50),
      posterUrl: `https://i.ytimg.com/vi/${videoId}/mqdefault.jpg`,
      directVideoUrl: '',
      embedUrl: parsed.embedUrl,
      playbackMode: 'upgraded_embed',
      durationSec: 60,
      tags: [],
    });
  }

  return items;
}

export async function fetchVimeoChannelVideos(channel: string, page = 1): Promise<RawScrapedItem[]> {
  const url = `https://vimeo.com/api/v2/channel/${encodeURIComponent(channel)}/videos.json?page=${page}`;
  const data = await fetchJsonWithTimeout<
    Array<{
      id?: number;
      title?: string;
      url?: string;
      duration?: number;
      user_name?: string;
      thumbnail_large?: string;
      tags?: string;
    }>
  >(url);

  if (!Array.isArray(data)) return [];
  const items: RawScrapedItem[] = [];

  for (const row of data) {
    const sourceUrl = sanitizeExternalHttpUrl(row.url || (row.id ? `https://vimeo.com/${row.id}` : ''));
    if (!sourceUrl) continue;
    const title = cleanExternalTitle(row.title || '');
    if (!isAcceptableTitle(title)) continue;
    const parsed = parseExternalSocialVideo(sourceUrl);
    if (!parsed.valid || !parsed.embedUrl) continue;

    const tags =
      typeof row.tags === 'string'
        ? row.tags
            .split(',')
            .map((t) => t.trim().toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 24))
            .filter(Boolean)
            .slice(0, 4)
        : [];

    items.push({
      sourceUrl,
      platformName: 'Vimeo',
      title,
      authorHandle: cleanExternalTitle(row.user_name || 'Vimeo').slice(0, 50),
      posterUrl: sanitizeExternalHttpUrl(row.thumbnail_large || '') || '',
      directVideoUrl: '',
      embedUrl: parsed.embedUrl,
      playbackMode: 'upgraded_embed',
      durationSec: typeof row.duration === 'number' && row.duration > 0 ? Math.round(row.duration) : 60,
      tags,
    });
  }

  return items;
}

export function buildVideoRecordFromScraped(
  item: RawScrapedItem,
  category: ScrapeCategory,
  account: { id: string; username: string; displayName: string; avatarUrl: string },
): VideoRecord {
  const categoryTags = CATEGORY_HASHTAGS[category];
  const mergedTags = Array.from(new Set([...categoryTags, ...item.tags])).slice(0, 8);
  const now = new Date().toISOString();

  return {
    id: `vid_ext_${crypto.createHash('sha1').update(item.sourceUrl).digest('hex').slice(0, 14)}`,
    creatorId: account.id,
    creatorUsername: account.username,
    creatorDisplayName: account.displayName,
    creatorAvatarUrl: account.avatarUrl,
    title: item.title,
    caption: '',
    hashtags: mergedTags,
    soundTitle: item.authorHandle ? `${item.platformName} · ${item.authorHandle}` : `${item.platformName} Audio`,
    soundPermittedReuse: false,
    videoUrl: item.directVideoUrl,
    posterUrl: item.posterUrl,
    mimeType: item.directVideoUrl.endsWith('.webm') ? 'video/webm' : 'video/mp4',
    fileSizeBytes: 0,
    durationSec: item.durationSec,
    trimStartSec: 0,
    trimEndSec: item.durationSec,
    textOverlay: '',
    visibility: 'public',
    processingStatus: 'ready',
    rightsBasis: 'authorised_embed',
    sourceAttribution: item.authorHandle
      ? `External · ${item.platformName} (${item.authorHandle})`
      : `External · ${item.platformName}`,
    externalSourceUrl: item.sourceUrl,
    externalPlatform: item.platformName,
    externalEmbedUrl: item.embedUrl,
    playbackMode: item.playbackMode,
    allowComments: 'everyone',
    allowDownloads: false,
    watermarkIncludeCreator: false,
    isFeatured: false,
    isArchived: false,
    archivedAt: null,
    likesCount: 0,
    commentsCount: 0,
    repostsCount: 0,
    savesCount: 0,
    downloadsCount: 0,
    viewsCount: 0,
    createdAt: now,
  };
}

export function syncScrapeCountsFromVideos(db: StoredDatabase): ExternalScrapeStatus {
  const counts = {
    meme: 0,
    anime_movie_edits: 0,
    educational: 0,
    random: 0,
  };
  for (const v of db.videos) {
    if (v.creatorId !== EXTERNAL_SOURCE_ACCOUNT.id) continue;
    const primary = v.hashtags[0];
    if (primary === 'meme') counts.meme += 1;
    else if (primary === 'animeedit') counts.anime_movie_edits += 1;
    else if (primary === 'educational') counts.educational += 1;
    else counts.random += 1;
  }
  db.scrapeState.countsByCategory = counts;
  db.scrapeState.totalScraped = getTotalScrapeCount(counts);
  db.scrapeState.totalTarget = SCRAPE_TOTAL_TARGET;
  db.scrapeState.targets = { ...SCRAPE_CATEGORY_TARGETS };
  return db.scrapeState;
}

/**
 * Worker-safe bounded batch runner: executes at most a few HTTP requests per call
 * and merges newly discovered public external videos under "External Source Videos".
 */
export async function runBoundedWorkerScrapeBatch(
  db: StoredDatabase,
  maxNewVideos = 80,
): Promise<ExternalScrapeStatus> {
  const account = ensureExternalSourceAccount(db);
  syncScrapeCountsFromVideos(db);
  const nextCategory = getNextScrapeCategory(db.scrapeState.countsByCategory);
  if (!nextCategory) {
    db.scrapeState.status = 'completed';
    return db.scrapeState;
  }

  const seenSourceUrls = new Set<string>(
    db.videos.map((v) => v.externalSourceUrl).filter((u): u is string => Boolean(u)),
  );
  const seenTitles = new Set<string>(
    db.videos.map((v) => `${v.externalPlatform || ''}:${v.title.toLowerCase()}`),
  );

  const cap = SCRAPE_CATEGORY_TARGETS[nextCategory];
  const queryList = DAILYMOTION_QUERIES[nextCategory] || ['trending'];
  const currentCount = db.scrapeState.countsByCategory[nextCategory];
  const queryIdx = Math.floor(currentCount / 100) % queryList.length;
  const page = Math.floor(currentCount / (queryList.length * 100)) + 1;

  const dmItems = await fetchDailymotionVideos(queryList[queryIdx], page, Math.min(100, maxNewVideos));
  let added = 0;
  for (const item of dmItems) {
    if (db.scrapeState.countsByCategory[nextCategory] >= cap || added >= maxNewVideos) break;
    if (seenSourceUrls.has(item.sourceUrl)) continue;
    const titleKey = `${item.platformName}:${item.title.toLowerCase()}`;
    if (seenTitles.has(titleKey)) continue;

    seenSourceUrls.add(item.sourceUrl);
    seenTitles.add(titleKey);
    db.videos.push(
      buildVideoRecordFromScraped(item, nextCategory, {
        id: account.id,
        username: account.username,
        displayName: account.displayName,
        avatarUrl: account.avatarUrl || '',
      }),
    );
    db.scrapeState.countsByCategory[nextCategory] += 1;
    db.scrapeState.totalScraped += 1;
    added += 1;
  }

  // Pull a few native Archive MP4s on initial category fill if needed
  if (added < 10 && ARCHIVE_QUERIES[nextCategory]?.[0]) {
    const archiveItems = await fetchArchiveDirectVideos(ARCHIVE_QUERIES[nextCategory][0], 1, 12);
    for (const item of archiveItems) {
      if (db.scrapeState.countsByCategory[nextCategory] >= cap || added >= maxNewVideos) break;
      if (seenSourceUrls.has(item.sourceUrl)) continue;
      seenSourceUrls.add(item.sourceUrl);
      db.videos.push(
        buildVideoRecordFromScraped(item, nextCategory, {
          id: account.id,
          username: account.username,
          displayName: account.displayName,
          avatarUrl: account.avatarUrl || '',
        }),
      );
      db.scrapeState.countsByCategory[nextCategory] += 1;
      db.scrapeState.totalScraped += 1;
      added += 1;
    }
  }

  db.scrapeState.lastBatchAt = new Date().toISOString();
  db.scrapeState.lastError = null;
  db.scrapeState.status = getNextScrapeCategory(db.scrapeState.countsByCategory) === null ? 'completed' : 'idle';
  return { ...db.scrapeState };
}

export { SCRAPE_CATEGORY_ORDER };
