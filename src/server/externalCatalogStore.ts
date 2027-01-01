/**
 * @file src/server/externalCatalogStore.ts
 * @description Compact append-only NDJSON (JSONL) datastore for HopPic's external
 * scraped video catalog (scaling smoothly to 100,000+ real videos without bloating
 * `server/data/db.json` or blocking HTTP requests with 130+ MB JSON rewrites).
 */

import fs from 'node:fs';
import path from 'node:path';
import type { VideoRecord } from '../shared/types';
import {
  EXTERNAL_SOURCE_ACCOUNT,
  type ScrapeCategory,
  createEmptyScrapeCounts,
} from '../shared/feedScrollRules';

const DEFAULT_DATA_DIR = path.resolve(process.cwd(), 'server', 'data');
let activeCatalogPath = path.join(DEFAULT_DATA_DIR, 'external-catalog.jsonl');

export interface CompactExternalVideo {
  id: string;
  t: string; // title
  h: string[]; // hashtags
  s: string; // soundTitle
  v: string; // videoUrl
  p: string; // posterUrl
  d: number; // durationSec
  u: string; // externalSourceUrl
  pl: string; // externalPlatform
  e?: string | null; // externalEmbedUrl
  a?: string | null; // externalAudioUrl
  m: 'native_video' | 'upgraded_embed'; // playbackMode
  sa: string; // sourceAttribution
  c: string; // createdAt
}

export function getExternalCatalogPath(): string {
  return activeCatalogPath;
}

export function setExternalCatalogPathForTests(filePath: string | null): void {
  activeCatalogPath = filePath || path.join(DEFAULT_DATA_DIR, 'external-catalog.jsonl');
}

function ensureCatalogDir(): void {
  fs.mkdirSync(path.dirname(activeCatalogPath), { recursive: true });
}

export function toCompactExternalVideo(video: VideoRecord): CompactExternalVideo {
  return {
    id: video.id,
    t: video.title,
    h: Array.isArray(video.hashtags) ? video.hashtags : ['trending'],
    s: video.soundTitle || 'External Audio',
    v: video.videoUrl || '',
    p: video.posterUrl || '',
    d: Number.isFinite(video.durationSec) && video.durationSec > 0 ? Math.round(video.durationSec) : 30,
    u: video.externalSourceUrl || '',
    pl: video.externalPlatform || 'External',
    ...(video.externalEmbedUrl ? { e: video.externalEmbedUrl } : {}),
    ...(video.externalAudioUrl ? { a: video.externalAudioUrl } : {}),
    m: video.playbackMode === 'native_video' ? 'native_video' : 'upgraded_embed',
    sa: video.sourceAttribution || video.externalPlatform || 'External',
    c: video.createdAt || new Date().toISOString(),
  };
}

export function fromCompactExternalVideo(
  entry: CompactExternalVideo,
  account: { id: string; username: string; displayName: string; avatarUrl: string },
): VideoRecord {
  const duration = Number.isFinite(entry.d) && entry.d > 0 ? entry.d : 30;
  const videoUrl = entry.v || '';
  return {
    id: entry.id,
    creatorId: account.id,
    creatorUsername: account.username,
    creatorDisplayName: account.displayName,
    creatorAvatarUrl: account.avatarUrl,
    title: entry.t,
    caption: '',
    hashtags: Array.isArray(entry.h) && entry.h.length > 0 ? entry.h : ['trending'],
    soundTitle: entry.s || `${entry.pl || 'External'} Audio`,
    soundPermittedReuse: false,
    videoUrl,
    posterUrl: entry.p || '',
    mimeType: videoUrl.endsWith('.webm') ? 'video/webm' : 'video/mp4',
    fileSizeBytes: 0,
    durationSec: duration,
    trimStartSec: 0,
    trimEndSec: duration,
    textOverlay: '',
    visibility: 'public',
    processingStatus: 'ready',
    rightsBasis: 'authorised_embed',
    sourceAttribution: entry.sa || entry.pl || 'External',
    externalSourceUrl: entry.u || null,
    externalPlatform: entry.pl || 'External',
    externalEmbedUrl: entry.e || null,
    externalAudioUrl: entry.a || null,
    playbackMode: entry.m === 'native_video' ? 'native_video' : 'upgraded_embed',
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
    createdAt: entry.c || new Date().toISOString(),
  };
}

export function classifyExternalVideoCategory(video: VideoRecord): ScrapeCategory {
  const primary = video.hashtags?.[0];
  if (primary === 'meme') return 'meme';
  if (primary === 'animeedit') return 'anime_movie_edits';
  if (primary === 'educational') return 'educational';
  return 'random';
}

export function computeExternalCategoryCounts(
  videos: VideoRecord[],
): Record<ScrapeCategory, number> {
  const counts = createEmptyScrapeCounts();
  for (const v of videos) {
    if (v.creatorId !== EXTERNAL_SOURCE_ACCOUNT.id) continue;
    counts[classifyExternalVideoCategory(v)] += 1;
  }
  return counts;
}

export function loadExternalCatalogFromDisk(account: {
  id: string;
  username: string;
  displayName: string;
  avatarUrl: string;
}): VideoRecord[] {
  if (!fs.existsSync(activeCatalogPath)) return [];
  const raw = fs.readFileSync(activeCatalogPath, 'utf8');
  if (!raw) return [];
  const lines = raw.split('\n');
  const seenIds = new Set<string>();
  const seenUrls = new Set<string>();
  const out: VideoRecord[] = [];
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i].trim();
    if (!line) continue;
    try {
      const parsed = JSON.parse(line) as CompactExternalVideo;
      if (!parsed || typeof parsed.id !== 'string' || !parsed.id) continue;
      if (seenIds.has(parsed.id)) continue;
      if (parsed.u && seenUrls.has(parsed.u)) continue;
      seenIds.add(parsed.id);
      if (parsed.u) seenUrls.add(parsed.u);
      out.push(fromCompactExternalVideo(parsed, account));
    } catch {
      // Skip malformed partial trailing line gracefully
    }
  }
  return out;
}

/**
 * O(batchSize) append-only persistence for newly scraped external videos.
 * Never rewrites the existing catalog file.
 */
export function appendExternalVideosToDisk(newVideos: VideoRecord[]): void {
  if (newVideos.length === 0) return;
  ensureCatalogDir();
  const lines: string[] = [];
  for (const video of newVideos) {
    if (video.creatorId !== EXTERNAL_SOURCE_ACCOUNT.id) continue;
    lines.push(JSON.stringify(toCompactExternalVideo(video)));
  }
  if (lines.length === 0) return;
  fs.appendFileSync(activeCatalogPath, `${lines.join('\n')}\n`, 'utf8');
}

/**
 * Atomic full rewrite used only during legacy db.json migration or explicit compaction.
 */
export function rewriteExternalCatalogToDisk(videos: VideoRecord[]): void {
  ensureCatalogDir();
  const seenIds = new Set<string>();
  const seenUrls = new Set<string>();
  const lines: string[] = [];
  for (const video of videos) {
    if (video.creatorId !== EXTERNAL_SOURCE_ACCOUNT.id) continue;
    if (seenIds.has(video.id)) continue;
    if (video.externalSourceUrl && seenUrls.has(video.externalSourceUrl)) continue;
    seenIds.add(video.id);
    if (video.externalSourceUrl) seenUrls.add(video.externalSourceUrl);
    lines.push(JSON.stringify(toCompactExternalVideo(video)));
  }
  const tmpPath = `${activeCatalogPath}.tmp`;
  fs.writeFileSync(tmpPath, lines.length > 0 ? `${lines.join('\n')}\n` : '', 'utf8');
  fs.renameSync(tmpPath, activeCatalogPath);
}

export function getExternalCatalogSizeBytes(): number {
  try {
    return fs.existsSync(activeCatalogPath) ? fs.statSync(activeCatalogPath).size : 0;
  } catch {
    return 0;
  }
}
