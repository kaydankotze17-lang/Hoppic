/**
 * @file src/server/externalMedia.ts
 * @description Server-side safe metadata inspection and playback upgrade for external social media videos.
 * Preserves the exact title from the external social media app while upgrading playback to native MP4
 * streams when available or chromeless HD native-style embeds, with strict SSRF and byte-cap protections.
 */

import type { ExternalVideoMetadata } from '../shared/types';
import { parseExternalSocialVideo, sanitizeExternalHttpUrl } from '../shared/videoRules';

function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&#(\d+);/g, (_, num) => {
      const code = Number(num);
      return Number.isFinite(code) && code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : '';
    })
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => {
      const code = parseInt(hex, 16);
      return Number.isFinite(code) && code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : '';
    })
    .trim();
}

function extractMetaContent(html: string, keys: string[]): string {
  const metaRegex = /<meta\s+([^>]*?)>/gi;
  let match: RegExpExecArray | null;
  while ((match = metaRegex.exec(html)) !== null) {
    const attrs = match[1];
    const propMatch = attrs.match(/(?:property|name)\s*=\s*["']([^"']+)["']/i);
    const contentMatch = attrs.match(/content\s*=\s*["']([^"']*)["']/i);
    if (propMatch && contentMatch) {
      const prop = propMatch[1].trim().toLowerCase();
      if (keys.includes(prop)) {
        const value = decodeHtmlEntities(contentMatch[1]);
        if (value) return value;
      }
    }
  }
  return '';
}

function extractHtmlTitle(html: string): string {
  const match = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  if (!match) return '';
  return decodeHtmlEntities(match[1].replace(/\s+/g, ' '));
}

async function isImageAvailable(rawUrl: string): Promise<boolean> {
  const safeUrl = sanitizeExternalHttpUrl(rawUrl);
  if (!safeUrl) return false;
  try {
    const res = await fetch(safeUrl, {
      method: 'HEAD',
      redirect: 'follow',
      signal: AbortSignal.timeout(2500),
    });
    if (res.url && !sanitizeExternalHttpUrl(res.url)) return false;
    return res.ok;
  } catch {
    return false;
  }
}

async function safeFetchText(
  rawUrl: string,
  maxBytes: number,
  acceptHeader: string,
): Promise<{ ok: boolean; status: number; body: string; contentType: string }> {
  const safeUrl = sanitizeExternalHttpUrl(rawUrl);
  if (!safeUrl) {
    return { ok: false, status: 400, body: '', contentType: '' };
  }

  try {
    const response = await fetch(safeUrl, {
      method: 'GET',
      redirect: 'follow',
      signal: AbortSignal.timeout(4500),
      headers: {
        'User-Agent': 'HopPicBot/1.0 (+https://hoppic.app)',
        Accept: acceptHeader,
      },
    });

    if (response.url && !sanitizeExternalHttpUrl(response.url)) {
      return { ok: false, status: 403, body: '', contentType: '' };
    }

    if (!response.ok || !response.body) {
      return {
        ok: false,
        status: response.status,
        body: '',
        contentType: response.headers.get('content-type') || '',
      };
    }

    const reader = response.body.getReader();
    const chunks: Uint8Array[] = [];
    let total = 0;

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value) {
        total += value.byteLength;
        if (total > maxBytes) {
          const allowed = value.subarray(0, Math.max(0, value.byteLength - (total - maxBytes)));
          if (allowed.byteLength > 0) chunks.push(allowed);
          await reader.cancel().catch(() => {});
          break;
        }
        chunks.push(value);
      }
    }

    const combined = Buffer.concat(chunks.map((c) => Buffer.from(c)));
    return {
      ok: true,
      status: response.status,
      body: combined.toString('utf8'),
      contentType: response.headers.get('content-type') || '',
    };
  } catch {
    return { ok: false, status: 0, body: '', contentType: '' };
  }
}

async function fetchOEmbedMetadata(
  providerKind: string,
  sourceUrl: string,
): Promise<{ title?: string; author?: string; posterUrl?: string; durationSec?: number } | null> {
  let endpoint: string | null = null;
  if (providerKind === 'youtube') {
    endpoint = `https://www.youtube.com/oembed?url=${encodeURIComponent(sourceUrl)}&format=json`;
  } else if (providerKind === 'vimeo') {
    endpoint = `https://vimeo.com/api/oembed.json?url=${encodeURIComponent(sourceUrl)}`;
  } else if (providerKind === 'tiktok') {
    endpoint = `https://www.tiktok.com/oembed?url=${encodeURIComponent(sourceUrl)}`;
  }

  if (!endpoint) return null;
  const res = await safeFetchText(endpoint, 120_000, 'application/json');
  if (!res.ok || !res.body) return null;

  try {
    const data = JSON.parse(res.body) as {
      title?: unknown;
      author_name?: unknown;
      thumbnail_url?: unknown;
      duration?: unknown;
    };
    return {
      title: typeof data.title === 'string' ? decodeHtmlEntities(data.title) : undefined,
      author: typeof data.author_name === 'string' ? decodeHtmlEntities(data.author_name) : undefined,
      posterUrl: typeof data.thumbnail_url === 'string' ? sanitizeExternalHttpUrl(data.thumbnail_url) || undefined : undefined,
      durationSec:
        typeof data.duration === 'number' && Number.isFinite(data.duration) && data.duration > 0
          ? Math.round(data.duration)
          : undefined,
    };
  } catch {
    return null;
  }
}

async function resolveVimeoDirectStream(videoId: string): Promise<string | null> {
  const res = await safeFetchText(`https://player.vimeo.com/video/${videoId}/config`, 220_000, 'application/json');
  if (!res.ok || !res.body) return null;
  try {
    const data = JSON.parse(res.body) as {
      request?: {
        files?: {
          progressive?: Array<{ url?: string; width?: number; height?: number }>;
        };
      };
    };
    const progressive = data.request?.files?.progressive || [];
    const sorted = [...progressive]
      .filter((f) => typeof f.url === 'string')
      .sort((a, b) => (b.height || 0) - (a.height || 0));
    const best = sorted.find((f) => (f.height || 0) <= 1080) || sorted[0];
    return best?.url ? sanitizeExternalHttpUrl(best.url) : null;
  } catch {
    return null;
  }
}

async function resolveRedditVideoMetadata(
  sourceUrl: string,
): Promise<{ title?: string; author?: string; posterUrl?: string; directVideoUrl?: string; durationSec?: number } | null> {
  const parsed = new URL(sourceUrl);
  if (!parsed.hostname.toLowerCase().includes('reddit.com')) return null;
  const jsonUrl = `${parsed.origin}${parsed.pathname.replace(/\/$/, '')}.json`;
  const res = await safeFetchText(jsonUrl, 220_000, 'application/json');
  if (!res.ok || !res.body) return null;
  try {
    const listings = JSON.parse(res.body) as Array<{
      data?: {
        children?: Array<{
          data?: {
            title?: string;
            author?: string;
            thumbnail?: string;
            secure_media?: { reddit_video?: { fallback_url?: string; duration?: number } };
          };
        }>;
      };
    }>;
    const post = listings?.[0]?.data?.children?.[0]?.data;
    if (!post) return null;
    const rawVideo = post.secure_media?.reddit_video?.fallback_url;
    const safeVideo = rawVideo ? sanitizeExternalHttpUrl(rawVideo.split('?')[0]) || sanitizeExternalHttpUrl(rawVideo) : null;
    const safePoster = post.thumbnail ? sanitizeExternalHttpUrl(post.thumbnail) : null;
    return {
      title: typeof post.title === 'string' ? decodeHtmlEntities(post.title) : undefined,
      author: typeof post.author === 'string' ? `u/${post.author}` : undefined,
      posterUrl: safePoster || undefined,
      directVideoUrl: safeVideo || undefined,
      durationSec: post.secure_media?.reddit_video?.duration
        ? Math.round(post.secure_media.reddit_video.duration)
        : undefined,
    };
  } catch {
    return null;
  }
}

export async function inspectExternalVideoSource(rawUrl: string): Promise<ExternalVideoMetadata | null> {
  const parsed = parseExternalSocialVideo(rawUrl);
  if (!parsed.valid || !parsed.sourceUrl) {
    return null;
  }

  let originalTitle = '';
  let creatorHandle = '';
  let posterUrl = parsed.fallbackPosterUrl || '';
  let directVideoUrl = parsed.directVideoUrl || '';
  let embedUrl = parsed.embedUrl;
  let playbackMode = parsed.playbackMode;
  let durationSec = 30;

  if (parsed.providerKind === 'direct') {
    try {
      const u = new URL(parsed.sourceUrl);
      const lastSeg = decodeURIComponent(u.pathname.split('/').filter(Boolean).pop() || 'External Video');
      originalTitle = lastSeg.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim() || 'External Video';
    } catch {
      originalTitle = 'External Video';
    }
    return {
      sourceUrl: parsed.sourceUrl,
      platformName: parsed.platformName,
      originalTitle: originalTitle.slice(0, 120),
      creatorHandle: parsed.platformName,
      posterUrl,
      directVideoUrl,
      embedUrl: null,
      playbackMode: 'native_video',
      durationSec,
    };
  }

  // 1) Official oEmbed lookup (fast, authoritative title + thumbnail)
  const oembed = await fetchOEmbedMetadata(parsed.providerKind, parsed.sourceUrl);
  if (oembed) {
    if (oembed.title) originalTitle = oembed.title;
    if (oembed.author) creatorHandle = oembed.author;
    if (oembed.posterUrl) posterUrl = oembed.posterUrl;
    if (oembed.durationSec) durationSec = oembed.durationSec;
  }

  // 2) Upgrade YouTube poster to borderless 16:9 HD thumbnail (avoids letterboxed 4:3 hqdefault bars)
  if (parsed.providerKind === 'youtube' && parsed.externalId) {
    const maxResUrl = `https://i.ytimg.com/vi/${parsed.externalId}/maxresdefault.jpg`;
    const mqUrl = `https://i.ytimg.com/vi/${parsed.externalId}/mqdefault.jpg`;
    if (await isImageAvailable(maxResUrl)) {
      posterUrl = maxResUrl;
    } else {
      posterUrl = mqUrl;
    }
  }

  // 3) Upgrade Vimeo to direct progressive MP4 stream when publicly available
  if (parsed.providerKind === 'vimeo' && parsed.externalId && !directVideoUrl) {
    const vimeoMp4 = await resolveVimeoDirectStream(parsed.externalId);
    if (vimeoMp4) {
      directVideoUrl = vimeoMp4;
      playbackMode = 'native_video';
      embedUrl = null;
    }
  }

  // 4) Upgrade Reddit video posts to direct MP4 stream + exact Reddit post title
  if (parsed.platformName === 'Reddit') {
    const redditMeta = await resolveRedditVideoMetadata(parsed.sourceUrl);
    if (redditMeta) {
      if (!originalTitle && redditMeta.title) originalTitle = redditMeta.title;
      if (!creatorHandle && redditMeta.author) creatorHandle = redditMeta.author;
      if (!posterUrl && redditMeta.posterUrl) posterUrl = redditMeta.posterUrl;
      if (redditMeta.directVideoUrl) {
        directVideoUrl = redditMeta.directVideoUrl;
        playbackMode = 'native_video';
        embedUrl = null;
      }
      if (redditMeta.durationSec) durationSec = redditMeta.durationSec;
    }
  }

  // 5) OpenGraph metadata inspection (exact social title, poster, and og:video MP4 stream upgrades)
  const needsHtml =
    !originalTitle ||
    !posterUrl ||
    parsed.providerKind === 'instagram' ||
    parsed.providerKind === 'dailymotion' ||
    parsed.providerKind === 'other';

  if (needsHtml) {
    const htmlRes = await safeFetchText(parsed.sourceUrl, 250_000, 'text/html,application/xhtml+xml');
    if (htmlRes.ok && htmlRes.body && !htmlRes.contentType.includes('application/octet-stream')) {
      const ogTitle = extractMetaContent(htmlRes.body, ['og:title', 'twitter:title']);
      const ogImage = extractMetaContent(htmlRes.body, ['og:image:secure_url', 'og:image', 'twitter:image']);
      const ogVideo = extractMetaContent(htmlRes.body, [
        'og:video:secure_url',
        'og:video:url',
        'og:video',
        'twitter:player:stream',
      ]);

      if (!originalTitle) {
        if (ogTitle) {
          originalTitle = ogTitle;
        } else {
          const fallbackDocTitle = extractHtmlTitle(htmlRes.body);
          if (fallbackDocTitle) {
            originalTitle = fallbackDocTitle
              .replace(/\s*[-|·]\s*(YouTube|TikTok|Vimeo|Instagram|Dailymotion|X|Reddit)\s*$/i, '')
              .trim();
          }
        }
      }

      if (!posterUrl && ogImage) {
        const safePoster = sanitizeExternalHttpUrl(ogImage);
        if (safePoster) posterUrl = safePoster;
      }

      if (ogVideo) {
        const safeOgVideo = sanitizeExternalHttpUrl(ogVideo);
        if (safeOgVideo && /\.(mp4|webm|m4v)(\?|$)/i.test(safeOgVideo)) {
          directVideoUrl = safeOgVideo;
          playbackMode = 'native_video';
          embedUrl = null;
        }
      }
    }
  }

  const finalTitle = (originalTitle || `${parsed.platformName} Video`).trim().slice(0, 120);

  return {
    sourceUrl: parsed.sourceUrl,
    platformName: parsed.platformName,
    originalTitle: finalTitle,
    creatorHandle: creatorHandle.slice(0, 60),
    posterUrl,
    directVideoUrl,
    embedUrl,
    playbackMode,
    durationSec,
  };
}
