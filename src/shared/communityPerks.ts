export type CommunityPerkKey =
  | 'animated_icon'
  | 'custom_welcome'
  | 'animated_banner'
  | 'extra_storage'
  | 'giveaways'
  | 'custom_accent'
  | 'role_icons'
  | 'pinned_rooms'
  | 'vanity_link'
  | 'discoverable'
  | 'priority_storage';

export interface CommunityPerkTier {
  level: 0 | 1 | 2 | 3 | 4;
  name: string;
  tagline: string;
  minMembersExclusive: boolean;
  minMembers: number;
  minAgeWeeks: number;
  storagePoolBytes: number;
  maxUploadFileBytes: number;
  maxGiveawaysActive: number;
  maxPinnedRooms: number;
  perks: CommunityPerkKey[];
  highlights: string[];
}

export const WEEK_MS = 7 * 24 * 60 * 60 * 1000;

const MB = 1024 * 1024;
const GB = 1024 * MB;

export const COMMUNITY_PERK_TIERS: CommunityPerkTier[] = [
  {
    level: 0,
    name: 'Starter',
    tagline: 'New community space',
    minMembersExclusive: false,
    minMembers: 0,
    minAgeWeeks: 0,
    storagePoolBytes: 100 * MB,
    maxUploadFileBytes: 15 * MB,
    maxGiveawaysActive: 0,
    maxPinnedRooms: 1,
    perks: [],
    highlights: ['Text & voice channels', '100 MB shared upload pool', 'Custom roles & moderation'],
  },
  {
    level: 1,
    name: 'Active',
    tagline: '10+ members',
    minMembersExclusive: false,
    minMembers: 10,
    minAgeWeeks: 0,
    storagePoolBytes: 250 * MB,
    maxUploadFileBytes: 25 * MB,
    maxGiveawaysActive: 1,
    maxPinnedRooms: 2,
    perks: ['animated_icon', 'custom_welcome'],
    highlights: [
      'Animated community icon (GIF/WebP)',
      'Custom welcome message & showcase pin',
      '250 MB upload pool (25 MB per file)',
    ],
  },
  {
    level: 2,
    name: 'Established',
    tagline: '100+ members · 1+ week old',
    minMembersExclusive: false,
    minMembers: 100,
    minAgeWeeks: 1,
    storagePoolBytes: 750 * MB,
    maxUploadFileBytes: 50 * MB,
    maxGiveawaysActive: 3,
    maxPinnedRooms: 3,
    perks: ['animated_icon', 'custom_welcome', 'animated_banner', 'extra_storage', 'giveaways'],
    highlights: [
      'Animated community icon & animated banner',
      '750 MB upload pool (50 MB per file)',
      'Community giveaways & slower-mode controls',
    ],
  },
  {
    level: 3,
    name: 'Thriving',
    tagline: '500+ members · 4+ weeks old',
    minMembersExclusive: false,
    minMembers: 500,
    minAgeWeeks: 4,
    storagePoolBytes: 1536 * MB,
    maxUploadFileBytes: 100 * MB,
    maxGiveawaysActive: 5,
    maxPinnedRooms: 5,
    perks: [
      'animated_icon',
      'custom_welcome',
      'animated_banner',
      'extra_storage',
      'giveaways',
      'custom_accent',
      'role_icons',
      'pinned_rooms',
    ],
    highlights: [
      'Custom community accent color & role icons',
      '1.5 GB upload pool (100 MB per file)',
      'Up to 5 pinned channels & 5 active giveaways',
    ],
  },
  {
    level: 4,
    name: 'Flagship',
    tagline: 'Over 1,000 members · 8+ weeks old',
    minMembersExclusive: true,
    minMembers: 1000,
    minAgeWeeks: 8,
    storagePoolBytes: 3 * GB,
    maxUploadFileBytes: 250 * MB,
    maxGiveawaysActive: 10,
    maxPinnedRooms: 10,
    perks: [
      'animated_icon',
      'custom_welcome',
      'animated_banner',
      'extra_storage',
      'giveaways',
      'custom_accent',
      'role_icons',
      'pinned_rooms',
      'vanity_link',
      'discoverable',
      'priority_storage',
    ],
    highlights: [
      'Animated community icon & animated banner',
      'Custom vanity invite link (hoppic.app/c/your-link)',
      'Eligible to be Discoverable in Explore',
      '3 GB upload pool (250 MB per file)',
    ],
  },
];

export interface CommunityPerkStatus {
  level: 0 | 1 | 2 | 3 | 4;
  tier: CommunityPerkTier;
  nextTier: CommunityPerkTier | null;
  memberCount: number;
  ageDays: number;
  ageWeeks: number;
  membersNeededForNext: number;
  daysNeededForNext: number;
  maxTierEligible: boolean;
  memberProgressPct: number;
  ageProgressPct: number;
}

export function meetsTierRequirement(
  tier: CommunityPerkTier,
  memberCount: number,
  ageMs: number,
): boolean {
  const safeMembers = Math.max(0, Math.floor(Number(memberCount) || 0));
  const safeAgeMs = Math.max(0, Number(ageMs) || 0);
  const memberOk = tier.minMembersExclusive
    ? safeMembers > tier.minMembers
    : safeMembers >= tier.minMembers;
  const ageOk = safeAgeMs >= tier.minAgeWeeks * WEEK_MS;
  return memberOk && ageOk;
}

export function calculateCommunityPerkLevel(input: {
  memberCount: number;
  createdAt?: string | null;
  nowMs?: number;
}): CommunityPerkStatus {
  const nowMs = input.nowMs ?? Date.now();
  const parsedCreated = input.createdAt ? Date.parse(input.createdAt) : NaN;
  const ageMs = Number.isFinite(parsedCreated) ? Math.max(0, nowMs - parsedCreated) : 0;
  const ageDays = Math.floor(ageMs / (24 * 60 * 60 * 1000));
  const ageWeeks = Math.floor(ageMs / WEEK_MS);
  const memberCount = Math.max(0, Math.floor(Number(input.memberCount) || 0));

  let achieved: CommunityPerkTier = COMMUNITY_PERK_TIERS[0];
  for (const tier of COMMUNITY_PERK_TIERS) {
    if (meetsTierRequirement(tier, memberCount, ageMs)) {
      achieved = tier;
    }
  }

  const nextTier =
    achieved.level < 4 ? COMMUNITY_PERK_TIERS[achieved.level + 1] : null;
  const targetMemberCount = nextTier
    ? nextTier.minMembersExclusive
      ? nextTier.minMembers + 1
      : nextTier.minMembers
    : 1001;
  const targetAgeDays = nextTier ? nextTier.minAgeWeeks * 7 : 56;

  const membersNeededForNext = nextTier ? Math.max(0, targetMemberCount - memberCount) : 0;
  const daysNeededForNext = nextTier ? Math.max(0, targetAgeDays - ageDays) : 0;
  const memberProgressPct =
    targetMemberCount > 0 ? Math.min(100, Math.round((memberCount / targetMemberCount) * 100)) : 100;
  const ageProgressPct =
    targetAgeDays > 0 ? Math.min(100, Math.round((ageDays / targetAgeDays) * 100)) : 100;

  return {
    level: achieved.level,
    tier: achieved,
    nextTier,
    memberCount,
    ageDays,
    ageWeeks,
    membersNeededForNext,
    daysNeededForNext,
    maxTierEligible: achieved.level === 4,
    memberProgressPct,
    ageProgressPct,
  };
}

export function hasCommunityPerk(
  status: Pick<CommunityPerkStatus, 'tier'>,
  perk: CommunityPerkKey,
): boolean {
  return status.tier.perks.includes(perk);
}

export function isAnimatedMediaUrl(rawUrl?: string | null): boolean {
  if (!rawUrl) return false;
  const clean = rawUrl.trim().toLowerCase().split('?')[0].split('#')[0];
  return (
    clean.endsWith('.gif') ||
    clean.endsWith('.apng') ||
    clean.endsWith('.webp') && clean.includes('anim') ||
    clean.startsWith('data:image/gif')
  );
}

export function formatStorageBytes(bytes: number): string {
  if (bytes >= GB) {
    const val = bytes / GB;
    return `${Number.isInteger(val) ? val : val.toFixed(1)} GB`;
  }
  return `${Math.round(bytes / MB)} MB`;
}
