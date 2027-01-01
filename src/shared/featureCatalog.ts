/**
 * @file src/shared/featureCatalog.ts
 * @description Single source of truth for the complete HopPic Feature Catalog (downloadable inside
 * Dev Station by core HopPic developers) and user-facing Patch Notes (shown inside What's New &
 * Updates). Keep both updated whenever new features ship.
 */

export type FeatureStatus = 'live' | 'beta' | 'internal';
export type PatchChangeType = 'new' | 'improved' | 'fixed';

export interface FeatureItem {
  id: string;
  name: string;
  summary: string;
  status: FeatureStatus;
}

export interface FeatureCategory {
  id: string;
  title: string;
  description: string;
  items: FeatureItem[];
}

export interface PatchNoteEntry {
  id: string;
  version: string;
  releasedAt: string;
  title: string;
  summary: string;
  changes: Array<{
    type: PatchChangeType;
    text: string;
  }>;
}

export const PLATFORM_VERSION = '2.6.0';
export const FEATURE_CATALOG_UPDATED_AT = '2026-12-31';

export const FEATURE_CATEGORIES: FeatureCategory[] = [
  {
    id: 'video-feed',
    title: 'Video Feed & Discovery',
    description: 'Full-screen short-form & landscape video playback with smart framing and algorithmic discovery.',
    items: [
      {
        id: 'feed-vertical',
        name: 'Full-Screen Vertical Feed',
        summary: 'Smooth snap-scrolling For You and Following video streams with flush seek bar, captions, double-tap likes, and creator controls.',
        status: 'live',
      },
      {
        id: 'feed-landscape-framing',
        name: 'Smart Landscape Video Framing',
        summary: 'YouTube and widescreen videos play centered at full 16:9 ratio over a blurred ambient backdrop instead of awkward cropping.',
        status: 'live',
      },
      {
        id: 'feed-search',
        name: 'Full-Screen Search & Trending',
        summary: 'Search videos, creators, hashtags, sounds, Pulse posts, and Communities with trending discovery shelves.',
        status: 'live',
      },
      {
        id: 'feed-interactions',
        name: 'Likes, Saves, Collections, Comments & Kudos',
        summary: 'Threaded comments, bookmarking into custom Collections, share links, and 5 free Creator Kudos appreciation badges.',
        status: 'live',
      },
    ],
  },
  {
    id: 'pulse',
    title: 'Pulse Microblog',
    description: 'Fast text, media, and conversation posts built natively into HopPic.',
    items: [
      {
        id: 'pulse-stream',
        name: 'Pulse Post Composer & Feed',
        summary: 'Publish quick updates, thoughts, polls, and photo attachments with replies, reposts, likes, and clean edge-to-edge layout.',
        status: 'live',
      },
      {
        id: 'pulse-topics',
        name: 'Hashtags & Creator Mentions',
        summary: 'Filter conversations by tag and jump directly to creator profiles or shared clips from any post.',
        status: 'live',
      },
      {
        id: 'pulse-gestures',
        name: 'Swipe Tabs, Pull-to-Refresh & Double-Tap Likes',
        summary: 'Swipe horizontally between Pulse feeds, pull down to refresh the timeline, and double-tap posts to like with a heart burst animation.',
        status: 'live',
      },
    ],
  },
  {
    id: 'communities',
    title: 'HopPic Communities',
    description: 'Original HopPic community hubs built around hero banners, topic rooms, live lounges, events, giveaways, and perks.',
    items: [
      {
        id: 'comm-explore',
        name: 'Communities Explore Hub',
        summary: 'Full-width discovery experience with search, category filters, Popular/New/Recommended sorting, and quick My Communities strip.',
        status: 'live',
      },
      {
        id: 'comm-hero',
        name: 'Mobile-First Full-Height Community Chat',
        summary: 'Compact 48px single top bar keeps chat spacious and edge-to-edge on mobile phones, with an expandable left Channels panel.',
        status: 'live',
      },
      {
        id: 'comm-rooms',
        name: 'Topic Rooms & Real-Time Chat',
        summary: 'Real-time SSE messaging across discussion, announcement, and showcase rooms with replies, reactions, edits, deletes, pins, search, and reports.',
        status: 'live',
      },
      {
        id: 'comm-voice',
        name: 'Voice Channels with Live VC Rosters',
        summary: 'See exactly who is currently in each voice channel nested right under the channel name in the expandable panel and Members drawer, with mute/camera icons and one-tap join.',
        status: 'live',
      },
      {
        id: 'comm-events',
        name: 'Community Events Board',
        summary: 'Schedule community watch parties, creator jams, and live sessions with quick creation and direct LIVE entry.',
        status: 'live',
      },
      {
        id: 'comm-giveaways',
        name: 'Giveaways & Entry Draws',
        summary: 'Launch timed giveaways, collect member entries, and draw random winners right inside the community.',
        status: 'live',
      },
      {
        id: 'comm-members-roles',
        name: 'Top-Right Members Drawer & Custom Roles',
        summary: 'Toggleable right Members panel from the top-right corner showing live VC users, searchable role-grouped roster, custom role colors, and moderation tools.',
        status: 'live',
      },
      {
        id: 'comm-perks-hype',
        name: 'Community Levels, Perks & Hype Boosts',
        summary: 'Track XP/level progression, unlock community perks, redeem Hype boost codes, and customize community settings & ownership.',
        status: 'live',
      },
    ],
  },
  {
    id: 'messaging-calls',
    title: 'Messaging, Friends & Calling',
    description: 'Direct messages, mutual friends, and real-time voice/video calls.',
    items: [
      {
        id: 'dm-inbox',
        name: 'Inbox & Direct Messages',
        summary: 'Clean Primary, Online, and Requests tabs with instant search, GIFs, video shares, read states, and Trust & Safety notices.',
        status: 'live',
      },
      {
        id: 'dm-friends',
        name: 'Mutual Friends Directory',
        summary: 'Discover creators you mutually follow with online indicators, search, profile links, and quick DM buttons.',
        status: 'live',
      },
      {
        id: 'dm-calls',
        name: '1:1 & Group Voice/Video Calls',
        summary: 'In-app WebRTC calling overlay with mute, camera toggle, speaker controls, and theme-matched controls.',
        status: 'live',
      },
    ],
  },
  {
    id: 'creator-live',
    title: 'Creator Studio & HopPic LIVE',
    description: 'Upload tools, live broadcasting, and yearly recaps.',
    items: [
      {
        id: 'studio-upload',
        name: 'Video Upload & Publishing',
        summary: 'Upload short-form or widescreen videos with thumbnails, titles, descriptions, categories, and direct publishing.',
        status: 'live',
      },
      {
        id: 'studio-live',
        name: 'HopPic LIVE Streaming',
        summary: 'Vertical live streams with real-time chat, audience counters, studio mic enhancement, and automatic cleanup.',
        status: 'live',
      },
      {
        id: 'studio-wrapped',
        name: 'Yearly Wrapped & Creator Analytics',
        summary: 'Annual recap stories showing watches, top topics, streaks, Kudos, and Creator Archetypes.',
        status: 'live',
      },
    ],
  },
  {
    id: 'profiles-progression',
    title: 'Profiles, Themes & Progression',
    description: 'Edge-to-edge creator profiles, buyable themes, quests, and XP leveling.',
    items: [
      {
        id: 'profile-showcase',
        name: 'Edge-to-Edge Creator Profiles',
        summary: 'Full-bleed crisp banners with drag-to-reposition & zoom, 24h status rings, bio, stats, videos, saved clips, and collections.',
        status: 'live',
      },
      {
        id: 'profile-themes',
        name: 'Unified Dynamic Theme Engine',
        summary: 'Switch between Electric Sapphire, Nitro Crimson, Light, and custom themes with synchronized surfaces, borders, and browser theme-color.',
        status: 'live',
      },
      {
        id: 'profile-hopstore',
        name: 'HopStore & Avatar Cosmetics',
        summary: 'Earn and spend HopCoins on animated avatar frames, banners, profile effects, and themes with transparent PayPal checkout receipts.',
        status: 'live',
      },
      {
        id: 'profile-quests',
        name: 'Daily HopQuests & Leaderboards',
        summary: 'Free daily and weekly quests, invite rewards, login streaks, HopXP leveling, and community leaderboards.',
        status: 'live',
      },
    ],
  },
  {
    id: 'settings-bot-portal',
    title: 'Settings & Bot Developer Portal',
    description: 'Streamlined mobile-first Settings hub and public Bot Developer Portal for third-party builders.',
    items: [
      {
        id: 'settings-hub',
        name: 'Mobile-First Settings Hub',
        summary: 'Clean full-width hairline rows across Account, Appearance, Privacy, Notifications, Safety, Legal, and Developer links.',
        status: 'live',
      },
      {
        id: 'bot-portal',
        name: 'Public Bot Developer Portal',
        summary: 'Create community bots, manage tokens, test commands, and inspect webhooks — strictly separated from internal HopPic engineering tools.',
        status: 'live',
      },
      {
        id: 'bot-docs',
        name: 'Searchable Bot API Documentation',
        summary: 'Complete endpoint reference, authentication guides, rate limits, event payloads, and starter code examples browsable signed out.',
        status: 'live',
      },
    ],
  },
  {
    id: 'safety-legal',
    title: 'Safety, Moderation & Legal',
    description: 'Trust & Safety workflows, user reporting, and 15 transparent policy documents.',
    items: [
      {
        id: 'safety-reports',
        name: 'Full-Coverage Reporting & Appeals',
        summary: 'Report profiles, videos, Pulse posts, community messages, or entire communities with staff triage and appeal routing.',
        status: 'live',
      },
      {
        id: 'safety-legal-docs',
        name: 'Legal & Policy Center',
        summary: '15 published policy documents including Privacy, Community Guidelines, Copyright/DMCA, Security, Youth Safety, and Changelog.',
        status: 'live',
      },
      {
        id: 'safety-staff-dashboard',
        name: 'Staff Moderation & Operations Console',
        summary: 'Role-gated moderation queues, user actions, platform configuration, training resources, and audit tracking.',
        status: 'internal',
      },
    ],
  },
  {
    id: 'dev-station',
    title: 'Engineering Dev Station (Internal)',
    description: 'Internal console strictly for core HopPic developers and engineering staff.',
    items: [
      {
        id: 'dev-puter',
        name: 'Server-Side Puter AI Proxy & Sandbox',
        summary: 'Store masked Puter AI tokens strictly server-side, choose default models, toggle fallback AI, and run test prompts.',
        status: 'internal',
      },
      {
        id: 'dev-health',
        name: 'System Health & Diagnostics',
        summary: 'Live runtime info, database schema version, storage provider, queue counts, and cache hit rate metrics.',
        status: 'internal',
      },
      {
        id: 'dev-seo',
        name: 'SEO & Search Indexing Studio',
        summary: 'Manage metadata, verification tags, sitemaps, and search engine indexing settings.',
        status: 'internal',
      },
      {
        id: 'dev-feature-export',
        name: 'Downloadable Feature List & Patch Notes',
        summary: 'Browse, copy, and download the complete live HopPic feature catalog in Markdown, Plain Text, or JSON formats.',
        status: 'internal',
      },
    ],
  },
  {
    id: 'cross-platform',
    title: 'Cross-Platform Apps & PWA',
    description: 'Installable web app plus native wrappers across mobile and desktop.',
    items: [
      {
        id: 'app-pwa',
        name: 'Progressive Web App & Offline Shell',
        summary: 'Installable PWA with service worker caching, safe-area layout, and opaque mobile bottom navigation.',
        status: 'live',
      },
      {
        id: 'app-native-wrappers',
        name: 'Android, iOS & Desktop Wrappers',
        summary: 'Automated release workflows targeting Android APK, iOS IPA, Windows, macOS, and Linux builds.',
        status: 'beta',
      },
      {
        id: 'app-updates',
        name: 'In-App Patch Notes & Release Alerts',
        summary: 'Structured release history inside What’s New with New, Improved, and Fixed tags plus policy acknowledgement.',
        status: 'live',
      },
    ],
  },
];

export const PATCH_NOTES: PatchNoteEntry[] = [
  {
    id: 'patch_2_6_0',
    version: '2.6.0',
    releasedAt: '2026-12-31',
    title: 'Markdown Chat, Voice Messages, Playable Clip Sharing, Ringtones & App Releases',
    summary:
      'Huge messaging & community upgrade: safe Markdown with copyable code blocks, voice messages with role controls, playable in-chat video cards, redesigned Inbox & Appearance Studio, original call ringtones, in-app notifications, slash commands, and Dev Station app uploads.',
    changes: [
      {
        type: 'new',
        text: 'Full Markdown in DMs and Communities (# headings, *italic*, **bold**, __underline__, ~~strike~~, ||spoilers||, copyable fenced code blocks, quotes, lists, @mentions, and #channels).',
      },
      {
        type: 'new',
        text: 'Voice Messages in both DMs and Communities with inline waveform playback — Community Owners can turn off Send Voice Messages per role.',
      },
      {
        type: 'new',
        text: 'Share HopPic videos directly to friends or communities as rich playable clip cards that jump right to that video in your feed.',
      },
      {
        type: 'new',
        text: 'Six original procedural call ringtones with live previews in Settings, Appearance Studio, and the incoming call screen.',
      },
      {
        type: 'new',
        text: 'App-only Screen Share inside Community VC with an auto-detected device download popup and scrollable platform list backed by Dev Station App Releases.',
      },
      {
        type: 'new',
        text: 'Community slash commands (/help, /shrug, /roll, /flip, /8ball, /me, /code, /poll, /time), interactive polls, @mention / #channel autocomplete, and 24 categorized role permissions.',
      },
      {
        type: 'improved',
        text: 'Redesigned Inbox with active friends strip, clearer labeled Community VC dock, spacious Appearance Studio with live Markdown preview, and in-app notification permission prompts (Web & Android 13+).',
      },
    ],
  },
  {
    id: 'patch_2_5_2',
    version: '2.5.2',
    releasedAt: '2026-12-31',
    title: 'Redesigned Voice Rooms, Call Screens, Hype Leveling & Android Stability',
    summary:
      'Refreshed Community Voice Chat, active DM call, and incoming call screens with midnight gradient styling, fixed Community Hype leveling stuck at 0%, shielded YouTube embeds behind HopPic posters until playback starts, and resolved the Android blank launch screen.',
    changes: [
      {
        type: 'new',
        text: 'Redesigned Community Voice Channels, active DM Voice/Video Calls, and Incoming Call screens with glowing avatar rings, live speaker equalizers, call duration timer, deafen control, and floating pill docks.',
      },
      {
        type: 'fixed',
        text: 'Community Hype leveling now advances accurately along Hype thresholds instead of getting reset to 0% by organic perk tiering.',
      },
      {
        type: 'improved',
        text: 'YouTube embeds stay shielded behind the HopPic HD poster with subtle overscan framing until playback actively starts, hiding native title bars, pause chrome, and bot walls.',
      },
      {
        type: 'fixed',
        text: 'Disabled stale service-worker caching inside the Android WebView shell and added hardware acceleration, loading state, and automatic blank-screen recovery (Android app v1.2.1).',
      },
    ],
  },
  {
    id: 'patch_2_5_1',
    version: '2.5.1',
    releasedAt: '2026-12-31',
    title: 'Modern DM Redesign, Drill-Down Community Settings & HD Video Upgrades',
    summary:
      'Refreshed DM chats with clean bubbles and long-press reaction menus, redesigned Community Settings to match Personal Settings, removed the browser hold-to-download popup, added watermark-free downloads, and expanded the 2026 HD video catalog to 20,000 slots.',
    changes: [
      {
        type: 'improved',
        text: 'Community Settings now matches Personal Settings with a clean full-screen drill-down list and dedicated sub-pages.',
      },
      {
        type: 'improved',
        text: 'Redesigned DM chats with vibrant blue sent bubbles, clean dark slate received bubbles, blue-framed GIF/media cards, a floating long-press reaction & action menu, and a thread overflow menu with Mute, Search, and Delete Chat.',
      },
      {
        type: 'fixed',
        text: 'Holding a video for 2× speed no longer triggers Chrome’s native Download video popup.',
      },
      {
        type: 'new',
        text: 'Choose between downloading HopPic videos with no watermark or with a HopPic watermark.',
      },
      {
        type: 'improved',
        text: 'Upgraded video quality defaults (best Cloudinary video encoding, YouTube HD 1080p hints, higher-res posters) and doubled the 2026 YouTube video scraping catalog to 20,000 videos.',
      },
    ],
  },
  {
    id: 'patch_2_5_0',
    version: '2.5.0',
    releasedAt: '2026-12-31',
    title: 'Cleaner Video Player, Community Perks & Blended Profiles',
    summary:
      'Redesigned Community Settings, organic member & age-based perks up to Level 4 Flagship, seamless profile banner blending, video player gestures, repeatable exact-spot hearts, and balanced HopCoin rewards.',
    changes: [
      {
        type: 'new',
        text: 'Organic Community Levels 1–4 based strictly on member count and age (no hype points required): Level 1 animated icon, Level 2 animated banner & larger storage, Level 4 Flagship vanity link & Explore discovery at over 1,000 members and 8+ weeks old.',
      },
      {
        type: 'improved',
        text: 'Organized, clean Community Settings with Overview, Branding, Levels & Perks, Vanity & Explore, Safety, Giveaways, and Ownership sections.',
      },
      {
        type: 'new',
        text: 'Video player gestures: repeatable double-tap heart burst right where you tap, hold for 2× speed, and horizontal swipe-scrubbing.',
      },
      {
        type: 'improved',
        text: 'Less cluttered video player chrome and seamlessly blended profile banners with banner repositioning moved into Settings → Edit Profile.',
      },
      {
        type: 'improved',
        text: 'Rebalanced HopCoins economy so rewards are meaningfully earned (250 unique videos = 125 HC; referrals = 200 HC inviter / 75 HC friend).',
      },
    ],
  },
  {
    id: 'patch_2_4_2',
    version: '2.4.2',
    releasedAt: '2026-12-31',
    title: 'Touch Gestures, Smoother Drawers & Cleaner Chat UI',
    summary:
      'Added native-feeling swipe, pull-to-refresh, and double-tap gestures across Communities, DMs, and Pulse alongside smoother drawer animations and cleaner message styling.',
    changes: [
      {
        type: 'new',
        text: 'Swipe from the left or right edge inside Communities to open the Channels or Members drawer, and swipe opposite to close with smooth spring motion.',
      },
      {
        type: 'new',
        text: 'Swipe right on any Community chat message or Inbox DM to quick-reply with haptic feedback and a reveal icon.',
      },
      {
        type: 'new',
        text: 'Swipe right from the left edge inside an open mobile DM conversation to smoothly return to your messages list.',
      },
      {
        type: 'new',
        text: 'Pulse now supports horizontal swipe between tabs, pull-to-refresh at the top of the feed, and double-tap liking with a heart burst.',
      },
      {
        type: 'improved',
        text: 'Cleaned up Community chat message headers to unboxed inline metadata, added subtle tactile press feedback on navigation controls, and refined scrollbars.',
      },
    ],
  },
  {
    id: 'patch_2_4_1',
    version: '2.4.1',
    releasedAt: '2026-12-30',
    title: 'Mobile-First Community Chat, Expandable Channels & Live VC Rosters',
    summary:
      'Gave mobile community chat full-screen breathing room with a compact top bar, an expandable Channels & Voice side panel showing live VC members, and a top-right Members button.',
    changes: [
      {
        type: 'improved',
        text: 'Replaced the stacked community hero header and tabs inside chat with one sleek 48px bar so messages fill the screen on mobile.',
      },
      {
        type: 'new',
        text: 'Added an expandable left Channels panel (slide-out drawer on mobile, collapsible sidebar on desktop) listing text rooms, voice channels, Events, Giveaways, Perks, and Roles.',
      },
      {
        type: 'new',
        text: 'Voice channels now show live participants nested directly underneath with avatar, mute, and camera indicators — powered by real-time updates.',
      },
      {
        type: 'new',
        text: 'Added a Members button in the top-right corner that opens the searchable, role-grouped Members drawer with an active In Voice section at the top.',
      },
    ],
  },
  {
    id: 'patch_2_4_0',
    version: '2.4.0',
    releasedAt: '2026-12-30',
    title: 'Original HopPic Communities, Cleaner Profiles & Patch Notes',
    summary:
      'Communities now feature HopPic’s own full-width banner design instead of a cloned server sidebar, profiles render crisp edge-to-edge banners, and release notes are now built right into the app.',
    changes: [
      {
        type: 'new',
        text: 'Redesigned Communities hub with Explore cards, hero banners, horizontal tabs (Feed, Voice, Events, Giveaways, Members, Perks), and quick room switchers.',
      },
      {
        type: 'new',
        text: 'Added structured Patch Notes in What’s New and a downloadable Feature List (Markdown, TXT, JSON) inside Dev Station for core developers.',
      },
      {
        type: 'improved',
        text: 'Removed the redundant top-left @username and top banner fade/line on Profile pages so banners look sharp and clean.',
      },
      {
        type: 'improved',
        text: 'Unified mobile nav wording to Communities and ensured theme colors flow seamlessly across every screen and dialog.',
      },
      {
        type: 'fixed',
        text: 'Cleared leftover hardcoded navy backgrounds in Dev Station and Communities that clashed with custom themes like Nitro Crimson.',
      },
    ],
  },
  {
    id: 'patch_2_3_0',
    version: '2.3.0',
    releasedAt: '2026-12-29',
    title: 'Unified Themes, Landscape Video Framing & Settings Overhaul',
    summary:
      'Major visual polish across mobile and desktop with real theme propagation, proper 16:9 YouTube framing, cleaner Settings and Inbox layouts, and separated Dev Station vs Bot Developer Portal.',
    changes: [
      {
        type: 'new',
        text: 'Separated internal Dev Station (Puter AI, Health, SEO) from the public Bot Developer Portal and full searchable Bot API documentation — both organized inside Settings.',
      },
      {
        type: 'improved',
        text: 'Rebuilt Settings into clean full-width rows and refreshed Messages with pill search and underline tabs.',
      },
      {
        type: 'fixed',
        text: 'Landscape YouTube embeds now keep their full 16:9 frame over a blurred backdrop instead of cropping.',
      },
      {
        type: 'fixed',
        text: 'Fixed mobile bottom nav transparency bleed-through, seek bar spacing, and dynamic theme-color sync.',
      },
    ],
  },
  {
    id: 'patch_2_2_0',
    version: '2.2.0',
    releasedAt: '2026-12-28',
    title: 'Pulse Microblog, LIVE Streams & Community Giveaways',
    summary:
      'Launched Pulse posts, redesigned vertical LIVE streams, community giveaways, ownership transfer, and expanded legal transparency.',
    changes: [
      {
        type: 'new',
        text: 'Launched Pulse feed with quick posts, media attachments, likes, and replies.',
      },
      {
        type: 'new',
        text: 'Added Community Giveaways, custom roles, hype boost codes, and Studio Voice rooms.',
      },
      {
        type: 'improved',
        text: 'Published 15 full Legal & Policy documents inside the dedicated Legal portal.',
      },
    ],
  },
];

export function countTotalFeatures(categories: FeatureCategory[] = FEATURE_CATEGORIES): number {
  return categories.reduce((sum, cat) => sum + cat.items.length, 0);
}

export function formatFeatureListMarkdown(
  categories: FeatureCategory[] = FEATURE_CATEGORIES,
  version: string = PLATFORM_VERSION,
  updatedAt: string = FEATURE_CATALOG_UPDATED_AT,
): string {
  const total = countTotalFeatures(categories);
  const lines: string[] = [
    `# HopPic Feature List (v${version})`,
    '',
    `- **Updated:** ${updatedAt}`,
    `- **Categories:** ${categories.length}`,
    `- **Total Features:** ${total}`,
    '',
    '---',
    '',
  ];

  for (const cat of categories) {
    lines.push(`## ${cat.title}`);
    lines.push('');
    lines.push(cat.description);
    lines.push('');
    for (const item of cat.items) {
      const badge = item.status === 'live' ? '[LIVE]' : item.status === 'beta' ? '[BETA]' : '[INTERNAL]';
      lines.push(`- **${item.name}** ${badge} — ${item.summary}`);
    }
    lines.push('');
  }

  lines.push('---');
  lines.push('');
  lines.push('## Recent Patch Notes');
  lines.push('');
  for (const note of PATCH_NOTES) {
    lines.push(`### v${note.version} — ${note.title} (${note.releasedAt})`);
    lines.push('');
    lines.push(note.summary);
    lines.push('');
    for (const c of note.changes) {
      lines.push(`- [${c.type.toUpperCase()}] ${c.text}`);
    }
    lines.push('');
  }

  return lines.join('\n').trim() + '\n';
}

export function formatFeatureListText(
  categories: FeatureCategory[] = FEATURE_CATEGORIES,
  version: string = PLATFORM_VERSION,
  updatedAt: string = FEATURE_CATALOG_UPDATED_AT,
): string {
  const total = countTotalFeatures(categories);
  const lines: string[] = [
    `HOPPIC FEATURE LIST (v${version})`,
    `Updated: ${updatedAt} | Categories: ${categories.length} | Features: ${total}`,
    '='.repeat(64),
    '',
  ];

  for (const cat of categories) {
    lines.push(`${cat.title.toUpperCase()}`);
    lines.push('-'.repeat(cat.title.length));
    lines.push(cat.description);
    for (const item of cat.items) {
      lines.push(`  * ${item.name} [${item.status.toUpperCase()}]: ${item.summary}`);
    }
    lines.push('');
  }

  lines.push('RECENT PATCH NOTES');
  lines.push('='.repeat(18));
  for (const note of PATCH_NOTES) {
    lines.push(`v${note.version} (${note.releasedAt}) - ${note.title}`);
    for (const c of note.changes) {
      lines.push(`  [${c.type.toUpperCase()}] ${c.text}`);
    }
    lines.push('');
  }

  return lines.join('\n').trim() + '\n';
}

export function formatFeatureListJson(
  categories: FeatureCategory[] = FEATURE_CATEGORIES,
  version: string = PLATFORM_VERSION,
  updatedAt: string = FEATURE_CATALOG_UPDATED_AT,
): string {
  return (
    JSON.stringify(
      {
        platform: 'HopPic',
        version,
        updatedAt,
        totalCategories: categories.length,
        totalFeatures: countTotalFeatures(categories),
        categories,
        patchNotes: PATCH_NOTES,
      },
      null,
      2,
    ) + '\n'
  );
}
