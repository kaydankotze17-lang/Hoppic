export interface EngagementAccountSeed {
  id: string;
  username: string;
  displayName: string;
  bio: string;
  avatarColor: string;
  interests: string[];
  tone: 'casual' | 'chill' | 'observant' | 'dry' | 'curious' | 'hype_lowkey';
  createdAt: string;
}

export interface EngagementBotConfig {
  enabled: boolean;
  /** Minimum age of a video (in minutes) before automated accounts may engage. Prevents instant likes on upload. */
  minVideoAgeMinutes: number;
  /** Maximum automated actions executed per manual or scheduled tick. */
  maxActionsPerTick: number;
  /** Minimum cooldown (in minutes) between comments on the same video. */
  commentCooldownMinutesPerVideo: number;
  /** Maximum comments one account can post in a 24h window. */
  maxCommentsPerAccountPerDay: number;
  /** Maximum likes one account can give in a 24h window. */
  maxLikesPerAccountPerDay: number;
  /** Hard organic cap of automated likes per video (ramps slowly over time, never instant bursts). */
  maxAutoLikesPerVideo: number;
  /** Hard cap of automated comments per video. */
  maxAutoCommentsPerVideo: number;
  /** Minimum minutes between ticks. */
  minMinutesBetweenTicks: number;
  lastTickAt?: string | null;
  seededCount?: number;
  updatedAt?: string | null;
  updatedBy?: string | null;
}

export interface EngagementActivityEntry {
  id: string;
  accountId: string;
  username: string;
  videoId: string;
  videoTitle: string;
  action: 'like' | 'comment';
  commentText?: string;
  createdAt: string;
}

export const DEFAULT_ENGAGEMENT_BOT_CONFIG: EngagementBotConfig = {
  enabled: false,
  minVideoAgeMinutes: 20,
  maxActionsPerTick: 2,
  commentCooldownMinutesPerVideo: 90,
  maxCommentsPerAccountPerDay: 2,
  maxLikesPerAccountPerDay: 6,
  maxAutoLikesPerVideo: 14,
  maxAutoCommentsPerVideo: 4,
  minMinutesBetweenTicks: 15,
  lastTickAt: null,
  seededCount: 0,
  updatedAt: null,
  updatedBy: null,
};

const FIRST_NAMES = [
  'maya', 'devon', 'talia', 'jules', 'kieran', 'nina', 'tobias', 'rory', 'hana', 'samir',
  'claire', 'omar', 'fiona', 'caleb', 'zara', 'diego', 'esme', 'nate', 'priya', 'owen',
  'lena', 'marcus', 'sienna', 'theo', 'keiko', 'eli', 'noemi', 'lucas', 'anaya', 'gavin',
  'tessa', 'idris', 'ruby', 'mateo', 'iris', 'miles', 'amara', 'jonah', 'daphne', 'tariq',
  'chloe', 'rafa', 'phoebe', 'benji', 'naomi', 'seth', 'yuna', 'cole', 'freya', 'arjun',
];

const LAST_PARTS = [
  'frames', 'cuts', 'vhs', 'edits', 'loop', 'grain', 'reel', 'clip', 'cam', 'tape',
  'k', 'm', 'r', 'j', 'b', 'd', 's', 't', 'w', 'h',
  'day', 'night', 'coast', 'north', 'west', 'east', 'pine', 'oak', 'moss', 'slate',
  'sound', 'sync', 'drift', 'still', 'raw', 'hue', 'tint', 'pace', 'roll', 'snap',
];

const REAL_LAST_NAMES = [
  'Bennett', 'Okafor', 'Sato', 'Moreau', 'Patel', 'Reyes', 'Kowalski', 'Haddad', 'Nguyen', 'Brooks',
  'Alvarez', 'Lind', 'Mensah', 'Diaz', 'Choi', 'Kerr', 'Santos', 'Mercer', 'Farah', 'Bauer',
  'Ito', 'Gomez', 'Vargas', 'Reeves', 'Olsen', 'Khan', 'Silva', 'Hayes', 'Park', 'Mendez',
  'Quinn', 'Nasser', 'Costa', 'Flynn', 'Bhat', 'Romero', 'Sorensen', 'Ali', 'Cruz', 'Ward',
  'Yoon', 'Pinto', 'Walsh', 'Taha', 'Ramos', 'Lowe', 'Tanaka', 'Reed', 'Joshi', 'Hale',
];

const BIOS = [
  'mostly here for late night edits',
  'trying to learn color grading properly',
  'watching clips instead of sleeping',
  'saving transitions i still cant pull off',
  'cinephile, iced coffee, mediocre timeline habits',
  'film student pretending to study',
  'just lurking and liking good cuts',
  'obsessed with sound design lately',
  'making short loops on weekends',
  'here for anime & movie edits mostly',
  'old camcorder footage collector',
  'quietly bookmarking everything cool',
  'audio sync nerd',
  'still using the same 3 presets since 2023',
  'mostly sports highlights & music edits',
  'appreciating clean pacing',
  'editing on a laptop that sounds like a jet',
  'here after deleting my other feeds',
  'fan of moody lighting and fast cuts',
  'just scrolling between classes',
];

const INTEREST_SETS = [
  ['Anime edits', 'Music edits'],
  ['Movie and TV edits', 'Cinematic edits'],
  ['Gaming edits', 'Creative transitions'],
  ['Sports edits', 'Music edits'],
  ['Cinematic edits', 'Creative transitions'],
  ['Anime edits', 'Gaming edits'],
  ['Movie and TV edits', 'Other original video edits'],
  ['Creative transitions', 'Music edits'],
];

const TONES: EngagementAccountSeed['tone'][] = [
  'casual',
  'chill',
  'observant',
  'dry',
  'curious',
  'hype_lowkey',
];

const AVATAR_COLORS = [
  '#475569', '#334155', '#3b5998', '#2f6f68', '#6b4c7a',
  '#8c4f4f', '#52684f', '#6b5b4b', '#3f5f73', '#5c556e',
];

export function generateEngagementAccountSeeds(count = 100, baseNowMs = Date.parse('2026-10-01T12:00:00Z')): EngagementAccountSeed[] {
  const clamped = Math.max(1, Math.min(100, Math.floor(count)));
  const seeds: EngagementAccountSeed[] = [];
  const usedUsernames = new Set<string>();

  for (let i = 0; i < clamped; i += 1) {
    const first = FIRST_NAMES[i % FIRST_NAMES.length];
    const lastName = REAL_LAST_NAMES[(i * 7 + Math.floor(i / FIRST_NAMES.length) * 13) % REAL_LAST_NAMES.length];
    const suffix = LAST_PARTS[(i * 3 + 5) % LAST_PARTS.length];
    const pattern = i % 4;
    let username =
      pattern === 0
        ? `${first}.${lastName.toLowerCase()}`
        : pattern === 1
          ? `${first}_${suffix}`
          : pattern === 2
            ? `${first}${suffix}${i >= 50 ? (i % 9) + 2 : ''}`
            : `${first.slice(0, 3)}${lastName.toLowerCase()}`;

    username = username.replace(/[^a-z0-9_.]/g, '');
    let dedupe = 1;
    let candidate = username;
    while (usedUsernames.has(candidate)) {
      dedupe += 1;
      candidate = `${username}${dedupe}`;
    }
    usedUsernames.add(candidate);

    const displayName =
      i % 5 === 0
        ? `${first[0].toUpperCase()}${first.slice(1)}`
        : i % 5 === 1
          ? `${first[0].toUpperCase()}${first.slice(1)} ${lastName[0]}.`
          : `${first[0].toUpperCase()}${first.slice(1)} ${lastName}`;

    // Stagger account creation dates across 10–140 days earlier so they feel organic
    const ageDays = 10 + ((i * 19) % 130);
    const createdAt = new Date(baseNowMs - ageDays * 24 * 60 * 60 * 1000).toISOString();

    seeds.push({
      id: `eng_acct_${String(i + 1).padStart(3, '0')}`,
      username: candidate,
      displayName,
      bio: BIOS[i % BIOS.length],
      avatarColor: AVATAR_COLORS[i % AVATAR_COLORS.length],
      interests: INTEREST_SETS[i % INTEREST_SETS.length],
      tone: TONES[i % TONES.length],
      createdAt,
    });
  }

  return seeds;
}

const AI_SLOP_PHRASES = [
  'great video',
  'amazing content',
  'awesome video',
  'keep up the great work',
  'keep it up',
  'love this energy',
  'this is pure gold',
  'masterpiece!',
  'stunning visuals',
  'as an ai',
  'language model',
  'cannot fulfill',
  'truly inspiring',
  'so well crafted',
  'chef\'s kiss',
  'absolute cinema',
  '10/10 would watch again',
  'thanks for sharing this',
];

const UNSAFE_OR_DM_PATTERNS: RegExp[] = [
  /\bdm\s+me\b/i,
  /\bsend\s+me\s+(a\s+)?(dm|message|pic|photo|email|number|password|code|money)\b/i,
  /\bmessage\s+me\b/i,
  /\binbox\s+me\b/i,
  /\bwhat('?s| is)\s+your\s+(email|phone|number|address|password|age|real name|insta|snap|discord|whatsapp)\b/i,
  /\bwhere\s+do\s+you\s+live\b/i,
  /\bhow\s+old\s+are\s+you\b/i,
  /\bsocial\s+security\b/i,
  /\bcredit\s+card\b/i,
  /\bverify\s+your\s+account\b/i,
  /\bhttps?:\/\//i,
];

export interface CommentValidationResult {
  ok: boolean;
  reason?: string;
  cleaned?: string;
}

export function validateEngagementCommentText(raw: string): CommentValidationResult {
  const cleaned = raw
    .replace(/^["'`]+|["'`]+$/g, '')
    .replace(/\s+/g, ' ')
    .trim();

  if (!cleaned) return { ok: false, reason: 'Empty comment.' };
  if (cleaned.length < 4) return { ok: false, reason: 'Too short.' };
  if (cleaned.length > 140) return { ok: false, reason: 'Too long — keep comments natural and concise.' };

  // Block hashtags and excessive punctuation
  if ((cleaned.match(/#/g) || []).length > 0) {
    return { ok: false, reason: 'Hashtag spam blocked.' };
  }
  if ((cleaned.match(/!/g) || []).length > 1) {
    return { ok: false, reason: 'Excessive exclamation marks blocked.' };
  }

  const lower = cleaned.toLowerCase();
  for (const phrase of AI_SLOP_PHRASES) {
    if (lower.includes(phrase)) {
      return { ok: false, reason: `Blocked generic AI phrasing ("${phrase}").` };
    }
  }

  for (const pattern of UNSAFE_OR_DM_PATTERNS) {
    if (pattern.test(cleaned)) {
      return { ok: false, reason: 'Blocked DM solicitation or sensitive information request.' };
    }
  }

  return { ok: true, cleaned };
}

export function buildOrganicCommentPrompt(input: {
  account: Pick<EngagementAccountSeed, 'tone' | 'interests'>;
  videoTitle: string;
  videoCaption: string;
  category: string;
  existingComments: string[];
}): { systemInstruction: string; prompt: string } {
  const toneGuide: Record<EngagementAccountSeed['tone'], string> = {
    casual: 'casual lowercase internet tone, short like a quick phone comment',
    chill: 'laid-back and understated, zero over-excitement',
    observant: 'notice one specific detail like pacing, lighting, cut timing, or audio',
    dry: 'lightly humorous or matter-of-fact, never cheesy',
    curious: 'ask a brief harmless question about the edit, song, or movie/show source',
    hype_lowkey: 'genuinely appreciate the clip without screaming or emoji spam',
  };

  const recentSnippet = input.existingComments.slice(-4).join(' | ') || 'none yet';

  return {
    systemInstruction:
      'You are writing ONE brief comment as a regular viewer scrolling a short-form edit app. Write like a real person on their phone: 4 to 16 words, mostly lowercase, natural wording, at most 0 or 1 subtle emoji, zero hashtags, zero quotes around the reply. NEVER say "great video", "amazing content", "keep it up", "stunning visuals", "masterpiece", or sound enthusiastic like a marketer. NEVER ask to DM, message, share contact info, age, location, email, passwords, money, or personal details. Return ONLY the comment text.',
    prompt: [
      `Style: ${toneGuide[input.account.tone]}`,
      `Category: ${input.category}`,
      `Video title: ${input.videoTitle.slice(0, 100)}`,
      `Caption: ${input.videoCaption.slice(0, 180)}`,
      `Recent comments to avoid repeating: ${recentSnippet}`,
    ].join('\n'),
  };
}

export interface VideoEngagementSnapshot {
  videoId: string;
  createdAt: string;
  autoLikesCount: number;
  autoCommentsCount: number;
  lastAutoCommentAt?: string | null;
}

/**
 * Computes how many organic automated likes a video may have at its current age.
 * Prevents instant spikes: 0 likes during minVideoAgeMinutes, then ramps gradually
 * over ~72 hours up to maxAutoLikesPerVideo.
 */
export function computeAllowedAutoLikesForAge(input: {
  videoAgeMinutes: number;
  minVideoAgeMinutes: number;
  maxAutoLikesPerVideo: number;
}): number {
  if (input.videoAgeMinutes < input.minVideoAgeMinutes) return 0;
  const elapsed = input.videoAgeMinutes - input.minVideoAgeMinutes;
  // Ramp smoothly over 72 hours (4320 minutes)
  const ratio = Math.min(1, elapsed / 4320);
  // First hour allows at most 1 like; grows gradually after
  const paced = Math.ceil(ratio * input.maxAutoLikesPerVideo);
  return Math.max(1, Math.min(input.maxAutoLikesPerVideo, paced));
}

export function canRunEngagementTickNow(
  config: EngagementBotConfig,
  nowMs = Date.now(),
): { ok: boolean; waitMinutes?: number } {
  if (!config.lastTickAt) return { ok: true };
  const lastMs = Date.parse(config.lastTickAt);
  if (!Number.isFinite(lastMs)) return { ok: true };
  const elapsedMin = (nowMs - lastMs) / 60000;
  if (elapsedMin < config.minMinutesBetweenTicks) {
    return { ok: false, waitMinutes: Math.ceil(config.minMinutesBetweenTicks - elapsedMin) };
  }
  return { ok: true };
}

export function canVideoReceiveAutoComment(input: {
  video: VideoEngagementSnapshot;
  config: EngagementBotConfig;
  nowMs?: number;
}): boolean {
  const nowMs = input.nowMs ?? Date.now();
  const createdMs = Date.parse(input.video.createdAt);
  if (!Number.isFinite(createdMs)) return false;
  const ageMin = (nowMs - createdMs) / 60000;
  if (ageMin < Math.max(input.config.minVideoAgeMinutes, 30)) return false;
  if (input.video.autoCommentsCount >= input.config.maxAutoCommentsPerVideo) return false;
  if (input.video.lastAutoCommentAt) {
    const lastCommentMs = Date.parse(input.video.lastAutoCommentAt);
    if (
      Number.isFinite(lastCommentMs) &&
      (nowMs - lastCommentMs) / 60000 < input.config.commentCooldownMinutesPerVideo
    ) {
      return false;
    }
  }
  return true;
}
