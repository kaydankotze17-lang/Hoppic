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

export interface ParsedExternalSocialVideo {
  valid: boolean;
  sourceUrl: string | null;
  platformName: string;
  embedUrl: string | null;
  directVideoUrl: string | null;
  fallbackPosterUrl: string;
  playbackMode: 'native_video' | 'upgraded_embed' | 'poster_link';
  providerKind: 'youtube' | 'vimeo' | 'tiktok' | 'dailymotion' | 'instagram' | 'direct' | 'other';
  externalId: string | null;
}

/**
 * Parses an external social video URL (YouTube, Shorts, TikTok, Vimeo, Instagram, Dailymotion,
 * X, Twitch, or direct HTTPS MP4/WebM) and builds an upgraded chromeless native-style player URL.
 */
export function parseExternalSocialVideo(rawUrl: string | null | undefined): ParsedExternalSocialVideo {
  const safeUrl = sanitizeExternalHttpUrl(rawUrl);
  if (!safeUrl) {
    return {
      valid: false,
      sourceUrl: null,
      platformName: 'External',
      embedUrl: null,
      directVideoUrl: null,
      fallbackPosterUrl: '',
      playbackMode: 'poster_link',
      providerKind: 'other',
      externalId: null,
    };
  }

  const parsed = new URL(safeUrl);
  const host = parsed.hostname.toLowerCase().replace(/^www\./, '').replace(/^m\./, '');
  const pathParts = parsed.pathname.split('/').filter(Boolean);

  // Direct MP4 / WebM video URLs play natively inside HopPic's <video> player
  if (/\.(mp4|webm|m4v)(\?|$)/i.test(parsed.pathname)) {
    return {
      valid: true,
      sourceUrl: safeUrl,
      platformName: host,
      embedUrl: null,
      directVideoUrl: safeUrl,
      fallbackPosterUrl: '',
      playbackMode: 'native_video',
      providerKind: 'direct',
      externalId: null,
    };
  }

  // YouTube / YouTube Shorts (upgraded privacy-enhanced chromeless HD embed)
  if (host === 'youtube.com' || host === 'youtu.be' || host === 'youtube-nocookie.com') {
    let videoId: string | null = null;
    let isShorts = false;
    if (host === 'youtu.be') {
      videoId = pathParts[0] || null;
    } else if (pathParts[0] === 'shorts' && pathParts[1]) {
      videoId = pathParts[1];
      isShorts = true;
    } else if ((pathParts[0] === 'embed' || pathParts[0] === 'live') && pathParts[1]) {
      videoId = pathParts[1];
    } else {
      videoId = parsed.searchParams.get('v');
    }

    if (videoId && /^[A-Za-z0-9_-]{6,20}$/.test(videoId)) {
      const embedParams = new URLSearchParams({
        autoplay: '1',
        mute: '1',
        loop: '1',
        playlist: videoId,
        controls: '0',
        modestbranding: '1',
        rel: '0',
        playsinline: '1',
        iv_load_policy: '3',
        disablekb: '1',
        enablejsapi: '1',
        fs: '0',
        cc_load_policy: '0',
        autohide: '1',
        showinfo: '0',
        hd: '1',
        vq: 'hd1080',
      });
      return {
        valid: true,
        sourceUrl: safeUrl,
        platformName: isShorts ? 'YouTube Shorts' : 'YouTube',
        embedUrl: `https://www.youtube-nocookie.com/embed/${videoId}?${embedParams.toString()}`,
        directVideoUrl: null,
        fallbackPosterUrl: `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
        playbackMode: 'upgraded_embed',
        providerKind: 'youtube',
        externalId: videoId,
      };
    }
  }

  // Vimeo (background=1 removes player chrome & titles cleanly)
  if (host === 'vimeo.com' || host === 'player.vimeo.com') {
    const numericPart = [...pathParts].reverse().find((seg) => /^\d{5,15}$/.test(seg)) || null;
    if (numericPart) {
      return {
        valid: true,
        sourceUrl: safeUrl,
        platformName: 'Vimeo',
        embedUrl: `https://player.vimeo.com/video/${numericPart}?autoplay=1&muted=1&loop=1&background=1&dnt=1&quality=1080p`,
        directVideoUrl: null,
        fallbackPosterUrl: '',
        playbackMode: 'upgraded_embed',
        providerKind: 'vimeo',
        externalId: numericPart,
      };
    }
  }

  // TikTok (chromeless Player v1 for standard /video/{id} URLs)
  if (host === 'tiktok.com' || host.endsWith('.tiktok.com')) {
    const vidIdx = pathParts.indexOf('video');
    const videoId = vidIdx >= 0 ? pathParts[vidIdx + 1] : null;
    if (videoId && /^\d{8,25}$/.test(videoId)) {
      return {
        valid: true,
        sourceUrl: safeUrl,
        platformName: 'TikTok',
        embedUrl: `https://www.tiktok.com/player/v1/${videoId}?music_info=0&description=0&controls=0&autoplay=1&loop=1&rel=0`,
        directVideoUrl: null,
        fallbackPosterUrl: '',
        playbackMode: 'upgraded_embed',
        providerKind: 'tiktok',
        externalId: videoId,
      };
    }
    return {
      valid: true,
      sourceUrl: safeUrl,
      platformName: 'TikTok',
      embedUrl: null,
      directVideoUrl: null,
      fallbackPosterUrl: '',
      playbackMode: 'poster_link',
      providerKind: 'tiktok',
      externalId: null,
    };
  }

  // Dailymotion
  if (host === 'dailymotion.com' || host === 'dai.ly') {
    const id = host === 'dai.ly' ? pathParts[0] : pathParts[0] === 'video' ? pathParts[1] : null;
    if (id && /^[A-Za-z0-9]{5,15}$/.test(id)) {
      return {
        valid: true,
        sourceUrl: safeUrl,
        platformName: 'Dailymotion',
        embedUrl: `https://geo.dailymotion.com/player.html?video=${encodeURIComponent(id)}&autoplay=1&mute=true&controls=false&ui-start-screen-info=false&queue-enable=false&api=postMessage`,
        directVideoUrl: null,
        fallbackPosterUrl: '',
        playbackMode: 'upgraded_embed',
        providerKind: 'dailymotion',
        externalId: id,
      };
    }
  }

  // Instagram Reels / Posts
  if (host === 'instagram.com') {
    const kind = pathParts[0] === 'reel' || pathParts[0] === 'reels' ? 'reel' : pathParts[0] === 'p' ? 'p' : null;
    const code = kind ? pathParts[1] : null;
    if (kind && code && /^[A-Za-z0-9_-]{5,30}$/.test(code)) {
      return {
        valid: true,
        sourceUrl: safeUrl,
        platformName: 'Instagram',
        embedUrl: `https://www.instagram.com/${kind}/${code}/embed/?cr=1&v=14`,
        directVideoUrl: null,
        fallbackPosterUrl: '',
        playbackMode: 'upgraded_embed',
        providerKind: 'instagram',
        externalId: code,
      };
    }
    return {
      valid: true,
      sourceUrl: safeUrl,
      platformName: 'Instagram',
      embedUrl: null,
      directVideoUrl: null,
      fallbackPosterUrl: '',
      playbackMode: 'poster_link',
      providerKind: 'instagram',
      externalId: null,
    };
  }

  // Other well-known social media apps (X, Twitch, Reddit, Facebook)
  let platformName = host;
  if (host === 'x.com' || host === 'twitter.com') platformName = 'X';
  else if (host === 'twitch.tv' || host === 'clips.twitch.tv') platformName = 'Twitch';
  else if (host === 'reddit.com' || host === 'redd.it') platformName = 'Reddit';
  else if (host === 'facebook.com' || host === 'fb.watch') platformName = 'Facebook';

  return {
    valid: true,
    sourceUrl: safeUrl,
    platformName,
    embedUrl: null,
    directVideoUrl: null,
    fallbackPosterUrl: '',
    playbackMode: 'poster_link',
    providerKind: 'other',
    externalId: null,
  };
}

// ============================================================================
// VIDEO EDITOR FILTERS, SOUND LIBRARY & VIRAL MOMENTUM ENGINE
// ============================================================================
export interface VideoFilterPreset {
  id: string;
  label: string;
  cssFilter: string;
}

export const VIDEO_FILTERS: VideoFilterPreset[] = [
  { id: 'none', label: 'Original', cssFilter: 'none' },
  { id: 'vivid_hd', label: 'Vivid HD', cssFilter: 'contrast(1.12) saturate(1.26) brightness(1.04)' },
  { id: 'warm_2000s', label: '2000s DV', cssFilter: 'sepia(0.18) saturate(1.22) contrast(1.08) brightness(1.03)' },
  { id: 'neon_night', label: 'Neon Night', cssFilter: 'contrast(1.22) saturate(1.38) hue-rotate(-8deg)' },
  { id: 'crisp_bw', label: 'Mono Noir', cssFilter: 'grayscale(1) contrast(1.28)' },
  { id: 'golden_hour', label: 'Golden Hour', cssFilter: 'sepia(0.28) saturate(1.32) brightness(1.06)' },
  { id: 'cool_cinema', label: 'Cool Cinema', cssFilter: 'contrast(1.14) saturate(0.9) hue-rotate(8deg)' },
];

export function getVideoFilterCss(filterId: string | null | undefined): string {
  const found = VIDEO_FILTERS.find((f) => f.id === filterId);
  return found ? found.cssFilter : 'none';
}

export interface CuratedSoundPreset {
  slug: string;
  title: string;
  artistLabel: string;
  audioUrl: string;
  category: string;
}

export const CURATED_SOUNDS: CuratedSoundPreset[] = [
  {
    slug: 'midnight-phonk-drift-hoppic-mix',
    title: 'Midnight Phonk Drift · HopPic Mix',
    artistLabel: 'HopPic Sound Vault',
    audioUrl: 'https://cdn.pixabay.com/download/audio/2022/10/25/audio_946bc53160.mp3?filename=phonk-124455.mp3',
    category: 'Trending',
  },
  {
    slug: 'retro-2000s-breakbeat-edit',
    title: 'Retro 2000s Breakbeat Edit',
    artistLabel: 'HopPic Sound Vault',
    audioUrl: 'https://cdn.pixabay.com/download/audio/2023/04/20/audio_5cf7d2f336.mp3?filename=upbeat-breakbeat-146782.mp3',
    category: 'Edits',
  },
  {
    slug: 'chill-lofi-study-loop',
    title: 'Chill Lo-Fi Study Loop',
    artistLabel: 'HopPic Sound Vault',
    audioUrl: 'https://cdn.pixabay.com/download/audio/2022/05/27/audio_1808fbf07a.mp3?filename=lofi-study-112191.mp3',
    category: 'Educational',
  },
  {
    slug: 'arcade-comedy-boing-sfx',
    title: 'Arcade Comedy Stinger',
    artistLabel: 'HopPic Sound Vault',
    audioUrl: 'https://cdn.pixabay.com/download/audio/2021/08/04/audio_bb630cc098.mp3?filename=cartoon-jump-6462.mp3',
    category: 'Meme',
  },
  {
    slug: 'anime-climax-synth-drop',
    title: 'Anime Climax Synth Drop',
    artistLabel: 'HopPic Sound Vault',
    audioUrl: 'https://cdn.pixabay.com/download/audio/2023/02/28/audio_550d815fa5.mp3?filename=cyberpunk-action-140452.mp3',
    category: 'Edits',
  },
];

export function slugifySoundTitle(title: string): string {
  const base = (title || 'original-sound')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return base || 'original-sound';
}

export function computeViralScore(
  video: Pick<
    VideoRecord,
    'likesCount' | 'commentsCount' | 'repostsCount' | 'savesCount' | 'viewsCount' | 'isFeatured' | 'viralBoostActive' | 'createdAt'
  >,
  soundUsageCount = 1,
  nowMs = Date.now(),
): number {
  const ageHours = Math.max(0.25, (nowMs - Date.parse(video.createdAt || '')) / (60 * 60 * 1000) || 1);
  const engagement =
    video.likesCount * 3.5 +
    video.commentsCount * 5 +
    video.repostsCount * 6 +
    video.savesCount * 4.5 +
    video.viewsCount * 0.25;
  const soundMomentum = Math.min(8, Math.max(1, soundUsageCount)) * 4;
  const featuredLift = video.isFeatured ? 40 : 0;
  const spotlightLift = video.viralBoostActive ? 150 : 0;
  const freshnessDecay = Math.pow(ageHours + 2, 0.75);
  return Math.round(((engagement + soundMomentum + featuredLift + spotlightLift) / freshnessDecay) * 100) / 100;
}

export function shouldDeliverOneTimeViral(
  video: Pick<VideoRecord, 'viralBoostActive' | 'viralSeenViewerIds'>,
  viewerKey: string | null | undefined,
): boolean {
  if (!video.viralBoostActive) return false;
  if (!viewerKey) return true;
  const seen = video.viralSeenViewerIds || [];
  return !seen.includes(viewerKey);
}

export function injectOneTimeViralVideos<
  T extends Pick<VideoRecord, 'id' | 'viralBoostActive' | 'viralSeenViewerIds'>,
>(feedVideos: T[], allEligiblePool: T[], viewerKey: string | null | undefined): T[] {
  const oneTimeBoosted = allEligiblePool.filter((v) => shouldDeliverOneTimeViral(v, viewerKey));
  if (oneTimeBoosted.length === 0) return feedVideos;
  const boostedIds = new Set(oneTimeBoosted.map((v) => v.id));
  const rest = feedVideos.filter((v) => !boostedIds.has(v.id));
  return [...oneTimeBoosted, ...rest];
}

