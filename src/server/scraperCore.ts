/**
 * @file src/server/scraperCore.ts
 * @description Modern (2000s–2026) high-engagement external video scraper core
 * aggregating Coub native MP4 loops, YouTube Popular/Shorts/Search, US/English
 * Dailymotion viral clips, and Vimeo channels under "External Source Videos".
 * Zero legacy pre-2000 public-domain archives.
 */

import crypto from 'node:crypto';
import type { ExternalScrapeStatus, VideoRecord } from '../shared/types';
import {
  CURRENT_SCRAPE_CATALOG_VERSION,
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
  audioUrl?: string | null;
  playbackMode: 'native_video' | 'upgraded_embed';
  durationSec: number;
  tags: string[];
}

export const CATEGORY_HASHTAGS: Record<ScrapeCategory, string[]> = {
  meme: ['meme', 'funny', 'viral'],
  anime_movie_edits: ['animeedit', 'movieedit', 'edit'],
  educational: ['educational', 'science', 'explained'],
  random: ['trending', 'clips', 'explore'],
};

/**
 * Verified YouTube channel IDs across iconic 2000s–2026 creators.
 * Each ID generates Popular (UULP), Shorts (UUSH), and Latest (UU) feeds.
 */
export const YOUTUBE_CHANNEL_IDS: Record<ScrapeCategory, string[]> = {
  meme: [
    'UCdC0An4ZPNr_YiFiYoVbwaw', // Daily Dose Of Internet
    'UCPDis9pjXuqyI7RYLJ-TTSA', // FailArmy
    'UCI1XS_GkLGDOgf8YLaaXNRA', // CalebCity
    'UC6MFZAOHXlKK1FI7V0XQVeA', // ProZD
    'UC4G10tk3AHFuyMIuD3rHOBA', // RDCworld1
    'UCldgYyrmIRFV0Sc0fDuwu4Q', // Uncle Roger
    'UCh9IfI45mmk59eDvSWtuuhQ', // Ryan George
    'UCPcFg7aBbaVzXoIKSNqwaww', // Jacksfilms
    'UCksrl5QkhUxisMAHHIYCiag', // Beluga
    'UC7zsxKqd5MicTf4VhS9Y74g', // Kurtis Conner
    'UCGt7X90Au6BV8rf49BiM6Dg', // RayWilliamJohnson (2000s-2010s icon)
    'UCY30JRSgfhYXA6i6xX1erWg', // Smosh (2000s+ comedy)
    'UCkitABalXafr-NqceQdDXtg', // TVFilthyFrank
    'UCdN4aXTrHAtfgbVG9HjBmxQ', // Key & Peele
    'UCPDXXXJj9nax0fr0Wfc048g', // Dropout
  ],
  anime_movie_edits: [
    'UC6pGDc4bFGD1_36IKv3FnYg', // Crunchyroll
    'UCGbshtvS9t-8CW11W7TooQg', // Muse Asia
    'UC0wNSTMWIL3qaorLx0jie6A', // Ani-One Asia
    'UC7dF9qfBMXrSlaaFFDvV_Yg', // Gigguk
    'UCsvazPPlhZlch0-Z3wPByeg', // TeamFourStar
    'UCBSs9x2KzSLhyyA9IKyt4YA', // Netflix Anime
    'UCcmxOGYGF51T1XsqQLewGtQ', // Trash Taste
    'UCSpFnDQr88xCZ80N-X7t0nQ', // Corridor Crew
    'UCvC4D8onUfXzvjTOM-dBfEA', // Marvel Entertainment
    'UCjmJDM5pRKbUlVIzDYYWb6g', // Warner Bros.
    'UCz97F7dMxBNOfGYu3rx8aCw', // Sony Pictures
    'UCuPivVjnfNo4mb3Oog_frZg', // A24
    'UCgPClNr5VSYC3syrDUIlzLw', // Adult Swim
  ],
  educational: [
    'UCsXVk37bltHxD1rDPwtNM8Q', // Kurzgesagt
    'UCHnyfMqiRRG1u-2MsSQLbXA', // Veritasium
    'UCY1kMZp36IQSyNx_9h4mpCg', // Mark Rober
    'UC6nSFpj9HTCZ5t-N3Rm3-HA', // Vsauce
    'UC6107grRI4m0o2-emgoDnAA', // SmarterEveryDay
    'UCYO_jab_esuFRV4b17AJtAw', // 3Blue1Brown
    'UCsooa4yRKGN_zEE8iknghZA', // TED-Ed
    'UCNIuvl7V8zACPpTmmNIqP2A', // OverSimplified
    'UC2C_jShtL725hvbm1arSV9w', // CGP Grey
    'UCBa659QWEk1AI4Tg--mrJ2A', // Tom Scott
    'UCJ0-OtVpF0wOKEqT2Z1HEtA', // ElectroBOOM
    'UCj1VqrHhDte54oLgPG4xpuQ', // Stuff Made Here
    'UCvz84_Q0BbvZThy75mbd-Dg', // Zack D. Films
    'UCsBjURrPoezykLs9EqgamOA', // Fireship
    'UCbfYPyITQ-7l4upoX8nvctg', // Two Minute Papers
    'UCmtyQOKKmrMVaKuRXz02jbQ', // Sebastian Lague
    'UCZYTClx2T1of7BRZ86-8fow', // SciShow
    'UCX6b17PVsYBQ0ip5gyeme-Q', // CrashCourse
    'UC9RM-iSvTu1uPJb8X5yp3EQ', // Wendover
    'UCR1IuLEqb6UEA_zQ81kwXfg', // Real Engineering
    'UCLXo7UDZvByw2ixzpQCufnA', // Vox
    'UCUHW94eEFW7hkUMVaZz4eDg', // MinutePhysics
  ],
  random: [
    'UCX6OQ3DkcsbYNE6H8uQQuVA', // MrBeast
    'UCRijo3ddMTht_IHyNSNXpNQ', // Dude Perfect
    'UCBJycsmduvYEL83R_U4JriQ', // MKBHD
    'UCXuqSBlHAE6Xw-yeJA0Tunw', // Linus Tech Tips
    'UCDogdKl7t7NHzQ95aEwkdMw', // Sidemen
    'UCblfuW_4rakIf2h6aqANefA', // Red Bull
    'UCWJ2lWNubArHWmf3FIHbfcQ', // NBA
    'UCq8DICunczvLuJJq414110A', // Zach King
    'UCJHA_jMfCvEnv-3kRjTCQXw', // Babish Culinary Universe
    'UC1DTYW241WD64ah5BFWn4JA', // Sam O'Nella Academy
    'UCo8bcnLyZH8tBIH9V1mLgqQ', // TheOdd1sOut
    'UC-lHJZR3Gqxm24_Vd_AJ5Yw', // PewDiePie
    'UCq6VFHwMzcMXbuKyG7SQYIg', // penguinz0
    'UCYzPXprvl5Y-Sf0g4vX-m6g', // jacksepticeye
    'UC4PooiX37Pld1T8J5SYT-SQ', // Good Mythical Morning
    'UCLA_DiR1FfKNvjuUpBHmylQ', // NASA
    'UCpVm7bg6pXKo1Pr6k5kxG9A', // National Geographic
  ],
};

export function buildYouTubeFeedUrls(category: ScrapeCategory): string[] {
  const ids = YOUTUBE_CHANNEL_IDS[category] || [];
  const urls: string[] = [];
  for (const ucId of ids) {
    const body = ucId.slice(2);
    urls.push(`https://www.youtube.com/feeds/videos.xml?playlist_id=UULP${body}`); // All-time popular
    urls.push(`https://www.youtube.com/feeds/videos.xml?playlist_id=UUSH${body}`); // Shorts
    urls.push(`https://www.youtube.com/feeds/videos.xml?channel_id=${ucId}`); // Latest uploads
  }
  return urls;
}

export const YOUTUBE_SEARCH_QUERIES: Record<ScrapeCategory, string[]> = {
  meme: [
    'foltyn funny moments shorts',
    'foltyn roblox clips 2026',
    'caseoh funny clips shorts',
    'caseoh rage moments 2026',
    'caseoh reaction funny shorts',
    'ishowspeed funny clips 2026 shorts',
    'kai cenat funny moments shorts',
    'jynxzi funny clips shorts 2026',
    'sketch funny moments shorts',
    'coryxkenshin funny moments shorts',
    'kubz scouts funny clips shorts',
    'flamingo roblox funny moments',
    'kreekcraft funny shorts 2026',
    'rdcworld1 skits funny shorts',
    'calebcity funny skits shorts',
    'longbeachgriffy funny shorts',
    'beta squad funny moments shorts',
    'sidemen funny moments shorts 2026',
    'amp funny clips shorts 2026',
    'markiplier funny moments shorts',
    'lazarbeam funny clips shorts',
    'funny youtube shorts 2026',
    'trending viral memes 2026',
    'best comedy shorts 2026',
    'gaming funny moments 2026 shorts',
    'horror game jumpscare funny reaction',
    'cat dog funny shorts 2026',
    'unexpected plot twist shorts',
    'try not to laugh 2026 clean',
    'creator reaction funny shorts',
    'street interview funny shorts 2026',
    'hilarious podcast clips 2026',
    'wholesome funny moments 2026',
    'best fails of 2026 hd',
    'roblox funny fails shorts 2026',
    'minecraft funny fails shorts 2026',
  ],
  anime_movie_edits: [
    'jujutsu kaisen edit 4k 2026',
    'solo leveling edit 4k',
    'demon slayer infinity castle edit 4k',
    'one piece gear 5 edit 4k',
    'chainsaw man edit phonk 4k',
    'attack on titan final edit 4k',
    'dandadan anime edit 4k',
    'blue lock edit 4k 2026',
    'spiderverse 4k cinematic edit',
    'dune 2 cinematic edit 4k',
    'deadpool wolverine edit 4k',
    'interstellar 4k edit',
    'sakamoto days edit 4k 2026',
    'kaiju no 8 edit 4k',
    'best anime fight scenes 4k 2026',
    'oppenheimer cinematic edit 4k',
    'batman cinematic edit 4k 2026',
    'movie trailer 4k 2026',
    'frieren edit 4k',
    'dragon ball daima edit 4k',
  ],
  educational: [
    'science facts shorts 2026',
    'space nasa james webb 2026',
    'ai tech explained shorts 2026',
    'how things work 3d animation 4k',
    'psychology facts shorts',
    'physics experiments 4k 2026',
    'coding tips tricks shorts 2026',
    'ocean discoveries 2026',
    'engineering marvels 4k 2026',
    'robotics breakthrough 2026 4k',
    'astrophysics explained hd 2026',
    'architecture design explained 4k',
    'history facts shorts 2026',
    'wildlife documentary 4k 2026',
  ],
  random: [
    'foltyn shorts 2026',
    'caseoh gaming clips 2026',
    'ishowspeed gaming shorts 2026',
    'kai cenat stream highlights shorts',
    'jynxzi rainbow six siege clips',
    'mrbeast gaming shorts 2026',
    'sypherpk fortnite clips shorts',
    'tenz valorant insane clips shorts',
    'tarik valorant clutch shorts',
    'shroud insane aim clips 2026',
    'vanossgaming funny moments',
    'smii7y funny gaming clips shorts',
    'moistcr1tikal funny clips shorts',
    'roblox viral gameplay shorts 2026',
    'minecraft insane clutch shorts 2026',
    'fortnite viral clip 2026 shorts',
    'valorant insane clutch 2026 shorts',
    'rocket league insane goals shorts',
    'gta 6 leaks news clips 2026',
    'elden ring epic boss fight shorts',
    'call of duty warzone insane clips',
    'counter strike 2 insane clutch shorts',
    'faze clan highlights shorts 2026',
    'gaming clips 4k 60fps 2026',
    'nba highlights 2026 4k shorts',
    'football skills 4k 2026 shorts',
    'fpv drone cinematic 4k 2026',
    'satisfying 3d render art 2026',
    'street food viral shorts 2026',
    'car drifting night 4k 2026',
    'music producer beat making 2026',
    'skateboarding tricks 4k 2026',
    'parkour pov 4k 2026',
    'formula 1 highlights 4k 2026',
    'unreal engine 5 demo 4k 2026',
    'cinematic travel film 4k 2026',
    'extreme snowboarding 4k 2026',
    'cooking chef knife skills 4k 2026',
  ],
};

export const COUB_TAG_QUERIES: Record<ScrapeCategory, string[]> = {
  meme: [
    'memes', 'meme', 'vine', 'vines', 'funny', 'dank', 'comedy', 'fails', 'cats', 'dogs',
    'lol', 'wtf', 'humor', 'fail', 'prank', 'dog', 'cat', 'puppy', 'kitten', 'reaction',
    'troll', 'savage', 'bruh', 'cringe', 'weird', 'hilarious', 'joke', 'jokes', 'parody',
    'satire', 'roast', 'laugh', 'smile', 'wholesome', 'relatable', 'tiktok', 'shorts',
    'viral', 'trending', 'classic', 'retro', 'rickroll', 'spongebob', 'simpsons', 'familyguy',
    'theoffice', 'shrek', 'pepe', 'doge', 'gamingfail',
  ],
  anime_movie_edits: [
    'anime', 'amv', 'movie', 'cinema', 'naruto', 'jujutsu', 'cyberpunk', 'marvel', 'spiderman',
    'starwars', 'onepiece', 'demonslayer', 'attackontitan', 'bleach', 'dragonball', 'goku',
    'chainsawman', 'sololeveling', 'jojo', 'evangelion', 'tokyoghoul', 'myheroacademia',
    'hunterxhunter', 'deathnote', 'studioGhibli', 'ghibli', 'akira', 'cowboybebop', 'berserk',
    'batman', 'avengers', 'ironman', 'joker', 'deadpool', 'interstellar', 'inception', 'matrix',
    'johnwick', 'dune', 'bladerunner', 'transformers', 'godzilla', 'edit', 'edits', 'sakuga',
    'animation', 'cgi', 'vfx', 'trailer', 'film',
  ],
  educational: [
    'science', 'space', 'physics', 'nature', 'technology', 'astronomy', 'history', 'engineering',
    'chemistry', 'biology', 'math', 'nasa', 'universe', 'galaxy', 'blackhole', 'earth', 'ocean',
    'wildlife', 'planet', 'robot', 'robotics', 'ai', 'coding', 'programming', 'computer', 'tech',
    'architecture', 'design', 'geography', 'geology', 'volcano', 'weather', 'lightning',
    'experiment', 'timelapse', 'macro', 'microscope', 'documentary', 'facts', 'learning',
    'inventor', 'innovation', 'quantum', 'rocket', 'spacex', 'aviation', 'aircraft',
  ],
  random: [
    'gaming', 'music', 'dance', 'cars', 'sports', 'skateboarding', 'parkour', 'art', 'animals',
    'food', 'drift', 'car', 'supercar', 'motorcycle', 'f1', 'racing', 'driftcar', 'jdm',
    'basketball', 'nba', 'football', 'soccer', 'boxing', 'mma', 'ufc', 'surfing', 'snowboarding',
    'skiing', 'bmx', 'bike', 'extreme', 'stunt', 'fitness', 'gym', 'workout', 'hiphop', 'rap',
    'rock', 'electronic', 'edm', 'phonk', 'synthwave', 'lofi', 'guitar', 'piano', 'drums',
    'concert', 'dj', 'beatbox', 'travel', 'drone', 'fpv', 'sunset', 'city', 'tokyo', 'nyc',
    'neon', 'aesthetic', 'vaporwave', 'satisfying', 'cooking', 'baking', 'coffee', 'streetfood',
    'minecraft', 'roblox', 'fortnite', 'valorant', 'csgo', 'gta', 'eldenring', 'cod', 'esports',
    'cosplay', 'fashion', 'photography', 'painting', 'drawing', 'sculpture', '3d', 'blender',
  ],
};

export const COUB_TIMELINE_FEEDS: string[] = [
  'hot',
  'rising',
  'explore/random',
];

export const DAILYMOTION_CHANNELS: Record<ScrapeCategory, string[]> = {
  meme: ['fun', 'comedy', 'people'],
  anime_movie_edits: ['shortfilms', 'creation', 'tv'],
  educational: ['school', 'tech', 'animals'],
  random: ['videogames', 'sport', 'music', 'lifestyle', 'travel', 'auto', 'news'],
};

/**
 * Half-year Unix timestamp windows (2015–2026) so Dailymotion's 1,000-item
 * per-query ceiling expands into tens of thousands of real, unique US clips.
 */
export function buildDailymotionTimeWindows(): Array<{ after: number; before: number }> {
  const windows: Array<{ after: number; before: number }> = [];
  for (let year = 2026; year >= 2015; year -= 1) {
    const jan1 = Math.floor(Date.UTC(year, 0, 1) / 1000);
    const jul1 = Math.floor(Date.UTC(year, 6, 1) / 1000);
    const nextJan1 = Math.floor(Date.UTC(year + 1, 0, 1) / 1000);
    windows.push({ after: jul1, before: nextJan1 });
    windows.push({ after: jan1, before: jul1 });
  }
  return windows;
}

export const DAILYMOTION_QUERIES: Record<ScrapeCategory, string[]> = {
  meme: [
    'funny viral video', 'meme compilation', 'try not to laugh', 'funny cat dog', 'comedy skit',
    'epic fail compilation', 'viral prank', 'gaming funny moments', 'instant karma funny',
    'funny kids pets', 'stand up comedy clip', 'hilarious bloopers', 'funny tiktok compilation',
    'funny reaction', 'prank gone wrong', 'laugh out loud', 'funny animals compilation',
    'best memes 2025', 'best memes 2026', 'dank memes', 'funny sports fails', 'funny fails',
    'foltyn funny', 'caseoh funny', 'ishowspeed funny', 'kai cenat funny', 'jynxzi funny',
    'sketch funny', 'coryxkenshin funny', 'markiplier funny',
  ],
  anime_movie_edits: [
    'anime amv edit', 'anime fight scene', 'movie trailer hd', 'superhero action scene',
    'sci fi short film', 'cgi animation short', 'jujutsu kaisen edit', 'demon slayer edit',
    'one piece edit', 'naruto amv', 'attack on titan edit', 'solo leveling anime',
    'dragon ball fight', 'chainsaw man edit', 'bleach fight scene', 'anime opening hd',
    '3d animated short film', 'blender short film', 'pixar style short', 'indie short film',
    'spiderman scene hd', 'batman scene hd', 'star wars scene hd', 'marvel trailer hd',
    'cyberpunk animation', 'anime trailer 2026', 'movie clip hd', 'action movie scene',
  ],
  educational: [
    'science experiment explained', 'space documentary universe', 'physics chemistry experiment',
    'nature wildlife documentary', 'ancient history documentary', 'engineering how it works',
    'nasa space discovery', 'black hole astronomy', 'artificial intelligence explained',
    'robotics technology demo', 'coding tutorial quick', 'quantum physics explained',
    'ocean deep sea creatures', 'volcano eruption science', 'climate earth science',
    'modern architecture design', 'electric car technology', 'medical science breakthrough',
    'aviation jet engine', 'math tricks explained', 'history facts', 'geography facts',
    'psychology explained', 'how its made', 'diy engineering build', '3d printing timelapse',
  ],
  random: [
    'skateboarding tricks', 'basketball nba highlights', 'street food cooking', 'parkour highlights',
    'music live performance', 'car drifting', 'gaming highlights', 'surfing snowboarding',
    'minecraft gameplay', 'roblox gameplay', 'fortnite highlights', 'valorant clutch',
    'call of duty clips', 'gta gameplay', 'elden ring boss', 'rocket league goals',
    'counter strike highlights', 'apex legends clips', 'fifa soccer goals', 'nfl highlights',
    'ufc knockout highlights', 'boxing highlights', 'formula 1 racing', 'motogp racing',
    'bmx freestyle', 'drone fpv cinematic', 'travel vlog 4k', 'supercar exhaust sound',
    'chef recipe quick', 'satisfying video', 'art painting timelapse', 'guitar solo cover',
    'beatbox showcase', 'hip hop dance battle', 'dog tricks agility', 'wildlife africa safari',
    'esports tournament highlight', 'twitch stream highlight', 'youtube shorts gaming', 'viral clip 2026',
  ],
};

export const VIMEO_CHANNELS: Record<ScrapeCategory, string[]> = {
  meme: ['comedy', 'funny'],
  anime_movie_edits: ['animation', 'shortfilms', 'motiongraphics', 'vfx', '3d'],
  educational: ['documentary', 'hd', 'science', 'architecture'],
  random: ['staffpicks', 'musicvideos', 'sports', 'travel', 'design', 'nature', 'experimental', 'gaming'],
};

const BLOCKED_TITLE_PATTERNS =
  /\b(nsfw|porn|xxx|nude|onlyfans|sex|gore|casino|betting|crypto scam|macron|bfmtv|cnews|boldsky)\b/i;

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

/**
 * Ensures titles are clean, family-safe, and primarily English/Latin-readable
 * while permitting decorative anime brackets or emojis.
 */
function isAcceptableModernTitle(title: string): boolean {
  if (!title || title.length < 3) return false;
  if (BLOCKED_TITLE_PATTERNS.test(title)) return false;
  const nonLatinChars = (title.match(/[\u0400-\u04FF\u0600-\u06FF\u0900-\u097F\u0E00-\u0E7F]/g) || []).length;
  if (nonLatinChars >= 3) return false;
  const latinChars = (title.match(/[A-Za-z]/g) || []).length;
  if (latinChars < 3) return false;
  return true;
}

async function fetchJsonWithTimeout<T>(url: string, timeoutMs = 8000): Promise<T | null> {
  const safe = sanitizeExternalHttpUrl(url);
  if (!safe) return null;
  try {
    const res = await fetch(safe, {
      signal: AbortSignal.timeout(timeoutMs),
      headers: {
        'User-Agent': 'Mozilla/5.0 (compatible; HopPicCatalog/2.0)',
        Accept: 'application/json',
      },
    });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  }
}

async function fetchTextWithTimeout(
  url: string,
  timeoutMs = 8000,
  accept = 'application/xml,text/xml,text/plain',
): Promise<string | null> {
  const safe = sanitizeExternalHttpUrl(url);
  if (!safe) return null;
  try {
    const res = await fetch(safe, {
      signal: AbortSignal.timeout(timeoutMs),
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
        Accept: accept,
        'Accept-Language': 'en-US,en;q=0.9',
      },
    });
    if (!res.ok) return null;
    return await res.text();
  } catch {
    return null;
  }
}

/**
 * Fetches high-view modern short MP4 loops (+ optional paired audio MP3) from Coub.
 * Returns `native_video` items that play inside HopPic's own <video> player.
 */
export async function fetchCoubTagVideos(
  tag: string,
  page = 1,
  perPage = 25,
  orderBy: 'views_count' | 'likes_count' | 'newest' = 'views_count',
  minViews = 500,
): Promise<RawScrapedItem[]> {
  const url =
    `https://coub.com/api/v2/timeline/tag/${encodeURIComponent(tag)}` +
    `?order_by=${orderBy}&per_page=${perPage}&page=${page}`;
  return fetchCoubEndpoint(url, minViews);
}

export async function fetchCoubTimelineFeed(
  feed: string,
  page = 1,
  perPage = 25,
  minViews = 500,
): Promise<RawScrapedItem[]> {
  const cleanFeed = feed.replace(/^\/+/, '');
  const url = `https://coub.com/api/v2/timeline/${cleanFeed}?per_page=${perPage}&page=${page}`;
  return fetchCoubEndpoint(url, minViews);
}

async function fetchCoubEndpoint(url: string, minViews: number): Promise<RawScrapedItem[]> {
  const data = await fetchJsonWithTimeout<{
    coubs?: Array<{
      title?: string;
      permalink?: string;
      views_count?: number;
      age_restricted?: boolean;
      not_safe_for_work?: boolean;
      duration?: number;
      channel?: { title?: string; permalink?: string };
      tags?: Array<{ title?: string }>;
      image_versions?: { template?: string };
      file_versions?: {
        html5?: {
          video?: { high?: { url?: string }; med?: { url?: string } };
          audio?: { high?: { url?: string }; med?: { url?: string } };
        };
      };
    }>;
  }>(url);

  const list = data?.coubs || [];
  const items: RawScrapedItem[] = [];

  for (const row of list) {
    if (!row.permalink || row.age_restricted || row.not_safe_for_work) continue;
    if ((row.views_count || 0) < minViews) continue;

    const title = cleanExternalTitle(row.title || '');
    if (!isAcceptableModernTitle(title)) continue;

    const directVideoUrl = sanitizeExternalHttpUrl(
      row.file_versions?.html5?.video?.high?.url || row.file_versions?.html5?.video?.med?.url || '',
    );
    if (!directVideoUrl || !/\.mp4(\?|$)/i.test(directVideoUrl)) continue;

    const audioUrl = sanitizeExternalHttpUrl(
      row.file_versions?.html5?.audio?.high?.url || row.file_versions?.html5?.audio?.med?.url || '',
    );
    const rawPoster = (row.image_versions?.template || '').replace('%{version}', 'big');
    const posterUrl = sanitizeExternalHttpUrl(rawPoster) || '';
    const sourceUrl = `https://coub.com/view/${encodeURIComponent(row.permalink)}`;
    const tags = (row.tags || [])
      .map((t) => String(t.title || '').toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 24))
      .filter(Boolean)
      .slice(0, 4);

    items.push({
      sourceUrl,
      platformName: 'Coub',
      title,
      authorHandle: cleanExternalTitle(row.channel?.title || 'Coub').slice(0, 50),
      posterUrl,
      directVideoUrl,
      embedUrl: null,
      audioUrl,
      playbackMode: 'native_video',
      durationSec: typeof row.duration === 'number' && row.duration > 0 ? Math.min(60, Math.round(row.duration)) : 12,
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
    if (!isAcceptableModernTitle(title)) continue;

    const sourceUrl = `https://www.youtube.com/watch?v=${videoId}`;
    const parsed = parseExternalSocialVideo(sourceUrl);
    if (!parsed.valid || !parsed.embedUrl) continue;

    items.push({
      sourceUrl,
      platformName: feedUrl.includes('UUSH') ? 'YouTube Shorts' : 'YouTube',
      title,
      authorHandle: cleanExternalTitle(authorMatch?.[1] || 'YouTube').slice(0, 50),
      posterUrl: `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
      directVideoUrl: '',
      embedUrl: parsed.embedUrl,
      playbackMode: 'upgraded_embed',
      durationSec: 60,
      tags: [],
    });
  }

  return items;
}

function extractYouTubeVideoRenderers(
  root: unknown,
  items: RawScrapedItem[],
  seenIds: Set<string>,
): string | null {
  let continuationToken: string | null = null;
  const stack: unknown[] = [root];
  while (stack.length > 0) {
    const node = stack.pop();
    if (!node || typeof node !== 'object') continue;
    if (Array.isArray(node)) {
      for (let i = node.length - 1; i >= 0; i -= 1) {
        stack.push(node[i]);
      }
      continue;
    }
    const obj = node as Record<string, unknown>;
    if (!continuationToken) {
      const contCmd = obj['continuationCommand'] as { token?: string } | undefined;
      if (contCmd && typeof contCmd.token === 'string' && contCmd.token.length > 10) {
        continuationToken = contCmd.token;
      }
    }
    const v = obj['videoRenderer'] as
      | {
          videoId?: string;
          lengthText?: { simpleText?: string };
          title?: { runs?: Array<{ text?: string }>; simpleText?: string };
          ownerText?: { runs?: Array<{ text?: string }> };
        }
      | undefined;
    if (v?.videoId && /^[A-Za-z0-9_-]{6,20}$/.test(v.videoId) && !seenIds.has(v.videoId)) {
      const lenStr = v.lengthText?.simpleText?.trim();
      if (lenStr) {
        const parts = lenStr.split(':').map((n) => Number(n));
        let durationSec = 60;
        let skip = false;
        if (parts.length === 2 && parts.every((n) => Number.isFinite(n))) {
          durationSec = parts[0] * 60 + parts[1];
        } else if (parts.length === 3) {
          skip = true;
        }
        if (!skip && durationSec <= 1200) {
          const rawTitle = v.title?.runs?.map((r) => r.text || '').join('') || v.title?.simpleText || '';
          const title = cleanExternalTitle(rawTitle);
          if (isAcceptableModernTitle(title)) {
            const sourceUrl = `https://www.youtube.com/watch?v=${v.videoId}`;
            const parsed = parseExternalSocialVideo(sourceUrl);
            if (parsed.valid && parsed.embedUrl) {
              seenIds.add(v.videoId);
              const owner = cleanExternalTitle(v.ownerText?.runs?.[0]?.text || 'YouTube').slice(0, 50);
              items.push({
                sourceUrl,
                platformName: durationSec <= 65 ? 'YouTube Shorts' : 'YouTube',
                title,
                authorHandle: owner,
                posterUrl: `https://i.ytimg.com/vi/${v.videoId}/hqdefault.jpg`,
                directVideoUrl: '',
                embedUrl: parsed.embedUrl,
                playbackMode: 'upgraded_embed',
                durationSec,
                tags: [],
              });
            }
          }
        }
      }
      continue;
    }
    for (const key of Object.keys(obj)) {
      if (key === 'responseContext' || key === 'trackingParams' || key === 'topbar') continue;
      stack.push(obj[key]);
    }
  }
  return continuationToken;
}

/**
 * Extracts real popular YouTube search clips & Shorts (2000s–2026) from ytInitialData JSON,
 * optionally following Innertube continuation tokens for deep pagination (100+ items/query).
 */
export async function fetchYouTubeSearchVideos(
  query: string,
  maxPages = 1,
): Promise<RawScrapedItem[]> {
  const html = await fetchTextWithTimeout(
    `https://www.youtube.com/results?search_query=${encodeURIComponent(query)}`,
    8000,
    'text/html,application/xhtml+xml',
  );
  if (!html) return [];

  const marker = 'var ytInitialData = ';
  const start = html.indexOf(marker);
  if (start === -1) return [];
  const end = html.indexOf(';</script>', start);
  if (end === -1) return [];

  let data: unknown = null;
  try {
    data = JSON.parse(html.slice(start + marker.length, end));
  } catch {
    return [];
  }

  const items: RawScrapedItem[] = [];
  const seenIds = new Set<string>();
  let continuation = extractYouTubeVideoRenderers(data, items, seenIds);

  if (maxPages > 1 && continuation) {
    const apiKeyMatch = html.match(/"INNERTUBE_API_KEY":"([^"]+)"/);
    const clientVerMatch = html.match(/"INNERTUBE_CLIENT_VERSION":"([^"]+)"/);
    const apiKey = apiKeyMatch?.[1];
    const clientVersion = clientVerMatch?.[1] || '2.20250101.00.00';

    if (apiKey) {
      for (let page = 2; page <= maxPages && continuation; page += 1) {
        try {
          const res = await fetch(
            `https://www.youtube.com/youtubei/v1/search?key=${encodeURIComponent(apiKey)}`,
            {
              method: 'POST',
              signal: AbortSignal.timeout(8000),
              headers: {
                'Content-Type': 'application/json',
                'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
                'Accept-Language': 'en-US,en;q=0.9',
              },
              body: JSON.stringify({
                context: {
                  client: {
                    clientName: 'WEB',
                    clientVersion,
                    hl: 'en',
                    gl: 'US',
                  },
                },
                continuation,
              }),
            },
          );
          if (!res.ok) break;
          const nextData = await res.json();
          const before = items.length;
          continuation = extractYouTubeVideoRenderers(nextData, items, seenIds);
          if (items.length === before) break;
        } catch {
          break;
        }
      }
    }
  }

  return items;
}

export interface DailymotionFetchOptions {
  query?: string;
  channel?: string;
  page: number;
  limit?: number;
  sort?: 'visited' | 'recent' | 'trending';
  createdAfter?: number;
  createdBefore?: number;
  minViews?: number;
}

export async function fetchDailymotionBatch(
  opts: DailymotionFetchOptions,
): Promise<{ items: RawScrapedItem[]; hasMore: boolean }> {
  const params = new URLSearchParams({
    country: 'us',
    language: 'en',
    sort: opts.sort || 'visited',
    flags: 'no_live',
    shorter_than: '5',
    limit: String(Math.min(100, Math.max(10, opts.limit || 100))),
    page: String(Math.max(1, opts.page)),
    fields: 'id,title,duration,thumbnail_720_url,url,owner.screenname,tags,allow_embed,views_total,language',
  });
  if (opts.query) params.set('search', opts.query);
  if (opts.channel) params.set('channel', opts.channel);
  params.set('created_after', String(opts.createdAfter ?? 1104537600));
  if (typeof opts.createdBefore === 'number' && opts.createdBefore > 0) {
    params.set('created_before', String(opts.createdBefore));
  }

  const url = `https://api.dailymotion.com/videos?${params.toString()}`;
  const data = await fetchJsonWithTimeout<{
    has_more?: boolean;
    list?: Array<{
      id?: string;
      title?: string;
      duration?: number;
      thumbnail_720_url?: string;
      url?: string;
      'owner.screenname'?: string;
      tags?: string[];
      allow_embed?: boolean;
      views_total?: number;
      language?: string;
    }>;
  }>(url);

  const list = data?.list || [];
  const items: RawScrapedItem[] = [];
  const minViews = opts.minViews ?? 100;

  for (const row of list) {
    if (!row.id || row.allow_embed === false) continue;
    if ((row.views_total || 0) < minViews) continue;
    const title = cleanExternalTitle(row.title || '');
    if (!isAcceptableModernTitle(title)) continue;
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

  return { items, hasMore: Boolean(data?.has_more) && list.length > 0 };
}

export async function fetchDailymotionVideos(
  query: string,
  page: number,
  limit = 100,
): Promise<RawScrapedItem[]> {
  const res = await fetchDailymotionBatch({ query, page, limit, sort: 'visited', minViews: 200 });
  return res.items;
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
    if (!isAcceptableModernTitle(title)) continue;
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

/**
 * Interleaves multiple provider item arrays round-robin so consecutive feed cards
 * offer a crisp mix of Coub native MP4s, YouTube Shorts/Popular, and Dailymotion US clips.
 */
export function interleaveScrapedBatches(...buckets: RawScrapedItem[][]): RawScrapedItem[] {
  const result: RawScrapedItem[] = [];
  const maxLen = buckets.reduce((acc, b) => Math.max(acc, b.length), 0);
  for (let i = 0; i < maxLen; i += 1) {
    for (const bucket of buckets) {
      if (i < bucket.length) {
        result.push(bucket[i]);
      }
    }
  }
  return result;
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
      ? `${item.platformName} (${item.authorHandle})`
      : `${item.platformName}`,
    externalSourceUrl: item.sourceUrl,
    externalPlatform: item.platformName,
    externalEmbedUrl: item.embedUrl,
    externalAudioUrl: item.audioUrl || null,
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
  db.scrapeState.catalogVersion = CURRENT_SCRAPE_CATALOG_VERSION;
  return db.scrapeState;
}

/**
 * Worker-safe bounded batch runner: executes a few HTTP requests per call
 * and interleaves modern Coub native MP4s + YouTube Popular/Search + US Dailymotion.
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
  const currentCount = db.scrapeState.countsByCategory[nextCategory];

  const coubTags = COUB_TAG_QUERIES[nextCategory] || ['meme'];
  const coubTag = coubTags[Math.floor(currentCount / 25) % coubTags.length];
  const coubPage = Math.floor(currentCount / (coubTags.length * 25)) + 1;

  const ytQueries = YOUTUBE_SEARCH_QUERIES[nextCategory] || ['viral videos'];
  const ytQuery = ytQueries[Math.floor(currentCount / 15) % ytQueries.length];

  const dmQueries = DAILYMOTION_QUERIES[nextCategory] || ['viral'];
  const dmQuery = dmQueries[Math.floor(currentCount / 50) % dmQueries.length];
  const dmPage = Math.floor(currentCount / (dmQueries.length * 50)) + 1;

  const [coubItemsA, coubItemsB, ytItems, dmItems] = await Promise.all([
    fetchCoubTagVideos(coubTag, coubPage, 25),
    fetchCoubTagVideos(coubTag, coubPage + 1, 25),
    fetchYouTubeSearchVideos(ytQuery),
    fetchDailymotionVideos(dmQuery, dmPage, 30),
  ]);

  const mixed = interleaveScrapedBatches(coubItemsA, coubItemsB, coubItemsA.slice(12), ytItems.slice(0, 12), dmItems.slice(0, 10));
  let added = 0;

  for (const item of mixed) {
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

  db.scrapeState.lastBatchAt = new Date().toISOString();
  db.scrapeState.lastError = null;
  db.scrapeState.status = getNextScrapeCategory(db.scrapeState.countsByCategory) === null ? 'completed' : 'idle';
  return { ...db.scrapeState };
}

export { SCRAPE_CATEGORY_ORDER };
