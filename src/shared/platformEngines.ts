/**
 * @file src/shared/platformEngines.ts
 * @description Pure, runtime-agnostic HopPic platform engines (Legal & Policies, Support Centre,
 * 15-Question Staff Application schema/validation, Context-Aware Search Safety, Regional Compliance,
 * Discovery & Fair Recommendation ranking, Appearance Studio Free/Plus tiers, and HopPic Promote).
 * Zero DOM dependencies and zero top-level side effects (safe for Cloudflare Workers & Node tests).
 */

import type {
  AppearanceSettings,
  DiscoveryTopic,
  EditCategory,
  LegalPolicyDocumentId,
  PlatformUpdateAnnouncement,
  PlusPlanId,
  ProfileDecorationId,
  ProfileLayoutStyle,
  PromotionCampaignRecord,
  RegionDetectionState,
  RegionFeatureKey,
  RegionPolicyRecord,
  SavedThemePreset,
  SearchSafetyCategory,
  SearchSafetyEvaluation,
  SearchSafetyPolicyConfig,
  StaffApplicationAnswerEntry,
  StaffPositionOption,
  TransparencyMode,
  UserRecommendationState,
  VideoRecord,
  VideoStorageClass,
} from './types';

export const POLICY_LAST_UPDATED = '2027-01-02';
export const CURRENT_POLICY_VERSION = '2027.01.02';
export const CURRENT_PLATFORM_UPDATE_VERSION = '2026.12.28-1';

export interface PolicyDocumentSection {
  heading: string;
  summary: string;
  points: string[];
}

export interface LegalPolicyDocument {
  id: LegalPolicyDocumentId;
  title: string;
  subtitle: string;
  lastUpdated: string;
  version: string;
  sections: PolicyDocumentSection[];
}

export const LEGAL_POLICY_DOCUMENTS: LegalPolicyDocument[] = [
  {
    id: 'terms',
    title: 'Terms of Service',
    subtitle: 'Binding rules governing your HopPic account, creator uploads, interactive spaces, and platform services.',
    lastUpdated: POLICY_LAST_UPDATED,
    version: CURRENT_POLICY_VERSION,
    sections: [
      {
        heading: '1. Account Eligibility & Policy Acceptance',
        summary: 'Creating or continuing to use a HopPic account requires explicit agreement to our policies.',
        points: [
          'Every new user must explicitly accept HopPic’s Community Guidelines, Terms of Service, and Privacy Policy before account creation completes.',
          'You must meet the minimum digital consent age in your jurisdiction (at least 13, or higher where local law requires) and accurately maintain your account state.',
          'You are responsible for safeguarding your login credentials, 2FA authenticator codes, and active browser sessions.',
          'One person or studio may operate legitimate creator accounts, but creating duplicate accounts to evade bans, rig Challenge votes, or spam Kudos is prohibited.',
        ],
      },
      {
        heading: '2. Content Licence & Creator Ownership',
        summary: 'Creators retain ownership of their original edits while granting HopPic a limited operating licence.',
        points: [
          'You keep ownership of original video edits, thumbnails, captions, and sounds you upload to HopPic.',
          'By publishing publicly on HopPic, you grant HopPic a worldwide, non-exclusive, royalty-free licence to host, transcode, distribute, watermark (when downloads are enabled by you), and showcase your video inside feeds, collections, challenges, and embed previews.',
          'Deleting or archiving a video ends future public distribution immediately; cached CDN segments expire automatically.',
          'External-platform clips indexed via authorised URL or embed preserve full attribution back to the source creator and are never claimed as HopPic-owned media.',
        ],
      },
      {
        heading: '3. Free Engagement, HopPic Plus & Creator Promotions',
        summary: 'Progression, Yearly Wrapped, Kudos, and Safety stay free forever; paid tiers only fund customization or labelled reach.',
        points: [
          'HopXP, HopStreaks, HopEvolution cosmetics, Daily HopQuests, Creator Kudos, Challenges, and HopPic Yearly Wrapped are 100% free and can never be purchased.',
          'HopPic Plus unlocks optional storage expansion, extended studio cosmetics, and customization presets without giving moderation immunity or algorithmic favouritism.',
          'HopPic Promote placements are always clearly labelled Sponsored and are excluded from fair-discovery organic rankings.',
        ],
      },
      {
        heading: '4. Service Continuity, Modifications & Policy Updates',
        summary: 'We notify users directly whenever features, safety standards, or legal terms change.',
        points: [
          'When material changes occur to our Terms, Privacy Policy, or Community Guidelines, HopPic publishes a versioned announcement banner and changelog entry so you can review and acknowledge updates transparently.',
          'Feature access may adapt to comply with regional laws, emergency maintenance, or platform security shields without liability for temporary interruptions.',
        ],
      },
    ],
  },
  {
    id: 'privacy',
    title: 'Privacy Policy',
    subtitle: 'Complete transparency on what HopPic collects, how camera filters, calls, instant updates, and discovery work, and your privacy rights.',
    lastUpdated: POLICY_LAST_UPDATED,
    version: CURRENT_POLICY_VERSION,
    sections: [
      {
        heading: '1. Account, Profile & Security Information',
        summary: 'Only the data needed to run your profile, verify identity safely, and block unauthorized access.',
        points: [
          'Account identity: email address, username, display name, hashed password or verified Google OAuth subject identifier, policy consent version/timestamp, and optional TOTP two-factor security secrets.',
          'Customization & settings: theme selection, font, accessibility/reduced-motion toggle, data-saver preference, notification toggles, hidden/Not Interested feedback, and blocked/muted user lists.',
          'Direct messages & HopTogether drafts: delivered exclusively to thread participants and collaborators; never sold or used for external ad-broker profiling.',
        ],
      },
      {
        heading: '2. Discovery Signals & Yearly Wrapped Analytics',
        summary: 'Watch history, topic affinities, and Yearly Wrapped cards are computed strictly from first-party interactions.',
        points: [
          'Interactions you initiate—video views, watch duration, likes, saves, reposts, live reactions, Creator Kudos, comments, quest claims, and challenge entries—update your feed personalization and annual HopPic Yearly Wrapped summary.',
          'Creators only receive aggregate view, like, Kudos, and completion counts; creators never see individual viewer names, emails, or personal identities for passive video watches.',
          'You may undo "Not Interested" choices, restore hidden videos, reset recommendation weights inside Feed Options, or export a complete JSON copy of your account data from Settings.',
        ],
      },
      {
        heading: '3. Camera, Microphone, Screen Sharing & Face Filters',
        summary: 'Live camera previews and funny face filters run locally inside your browser—never uploaded silently.',
        points: [
          'When you open the Camera Recorder or start a video/voice call, browser camera and microphone streams are requested strictly after your explicit permission prompt.',
          'Face filters and visual effects are rendered locally on your device canvas. Nothing from your camera is uploaded to HopPic servers unless you explicitly publish a clip or share media.',
          'Screen sharing during calls is streamed peer-to-peer or via authorized call sessions strictly to active call participants and stops immediately when you end the share or close the call.',
          'Call notification preferences and custom per-contact call screens stay scoped to your account and never expose private audio or video recordings.',
        ],
      },
      {
        heading: '4. Browser Storage, Cookies & Instant App Updates',
        summary: 'How HopPic keeps sessions secure and delivers new website updates without stale caches.',
        points: [
          'Essential cookies and bearer session tokens keep you signed in securely across page reloads; HopPic does not place third-party advertising or cross-site tracking cookies.',
          'Lightweight localStorage entries remember UI preferences (such as theme choice, sidebar state, dismissed notices, and feed filters) on your device.',
          'To ensure you see updates immediately after a deploy without manual hard-reloading, HopPic checks a tiny build-version file (/version.json) with no-store headers and clears outdated cached assets automatically. HTML pages are fetched network-first while versioned JS/CSS assets are cached for fast repeat loads.',
          'You can manually flush all cached app files at any time using the "Reset App Cache" button in the Legal & Privacy Centre or Error Recovery screen.',
        ],
      },
      {
        heading: '5. Third-Party Embeds & External Source Videos',
        summary: 'How external clips preserve creator attribution and interact with upstream CDNs.',
        points: [
          'External clips displayed with clear source attribution (such as Coub or authorised creator embeds) stream directly from their respective media hosts or CDNs, which receive standard technical HTTP request details (like IP address and user-agent) needed to deliver the video file.',
          'HopPic never claims ownership of third-party external clips and always retains upstream creator credit.',
        ],
      },
      {
        heading: '6. Coarse Regional Compliance & IP Privacy',
        summary: 'Location-gated safety rules operate in memory without persistent raw IP surveillance.',
        points: [
          'HopPic inspects coarse country headers or edge lookup signals strictly in memory to honour local content or feature restrictions.',
          'Raw IP addresses are used transiently for rate-limiting against spam/brute-force attacks and are never exposed publicly or sold to data brokers.',
          'GPS location permission is never requested; if your country was misclassified due to VPN or ISP routing, submit a correction in Account Settings.',
        ],
      },
      {
        heading: '7. Your Regional Privacy Rights (GDPR / UK GDPR / CCPA & Global)',
        summary: 'Full access, portability, rectification, objection, and deletion rights regardless of where you live.',
        points: [
          'Right of Access & Portability: Download a machine-readable JSON archive of your profile, uploads, saved clips, messages, and Yearly Wrapped metrics anytime in Profile Settings.',
          'Right to Rectification & Objection: Update profile details, mute/block accounts, toggle notification channels, or clear recommendation signals immediately.',
          'Right to Erasure: Schedule permanent account deletion inside Settings; accounts enter a reversible grace window before irreversible media and record purge.',
          'Zero Third-Party Ad Brokers: HopPic does not sell personal data or run cross-site behavioural ad trackers.',
          'Privacy Contact: For privacy requests, data inquiries, or deletion assistance, contact HopPic Trust & Privacy via Support Centre or email kaydankotze17@gmail.com.',
        ],
      },
      {
        heading: '8. Sensitive Verification & Minor Privacy Safeguards',
        summary: 'Human-only age review and strict minimization for 16–17 staff applicants.',
        points: [
          'Age verification selfies and ID documents are reviewed solely by authorized human Trust & Safety reviewers (never third-party AI training) and purged immediately after decision confirmation.',
          'Staff applications explicitly forbid passwords, phone numbers, home addresses, and exact birthdates; applicants aged 16–17 require guardian awareness confirmation.',
        ],
      },
    ],
  },
  {
    id: 'guidelines',
    title: 'Community Guidelines',
    subtitle: 'Clear behavioral and creative rules mandatory for every member on HopPic.',
    lastUpdated: POLICY_LAST_UPDATED,
    version: CURRENT_POLICY_VERSION,
    sections: [
      {
        heading: '1. Zero Tolerance for Exploitation, Violence & Severe Harm',
        summary: 'Protecting people—especially young creators—overrides all other interests.',
        points: [
          'Child sexual abuse material, grooming, sexualization of minors, or predatory contact is permanently banned and proactively blocked across feeds, comments, live rooms, and search.',
          'Content depicting, glorifying, or instructing suicide, self-harm, severe physical violence, or dangerous stunts is removed immediately with support resources surfaced where appropriate.',
          'Non-consensual intimate imagery, blackmail, extortion, or sharing private personal info (doxxing addresses, phone numbers, IDs) results in immediate suspension.',
        ],
      },
      {
        heading: '2. Respectful Communities, Comments & Live Spaces',
        summary: 'Constructive feedback builds great editors; targeted abuse breaks communities.',
        points: [
          'Harassment, slurs, hateful dehumanization, dogpiling, or coordinated raids against creators, staff, or community groups are forbidden.',
          'Respect creator boundaries: if someone disables comments, blocks you, or declines a collaboration invite, do not bypass those boundaries with alternate accounts.',
          'In Community Rooms, Events, and HopPic LIVE, follow room-specific rules and respect host/moderator instructions.',
        ],
      },
      {
        heading: '3. Authentic Edits, Synthetic Media & Honest Attribution',
        summary: 'Credit original creators cleanly and avoid deceptive or manipulated media.',
        points: [
          'Do not falsely claim someone else’s unedited work or watermark-stripped reupload as your own original edit.',
          'Clearly disclose photorealistic AI-generated or synthetic voice/face edits when portraying real people or current events to prevent misinformation.',
          'Include accurate attribution when remixing, replying with video, or embedding permitted third-party clips.',
        ],
      },
      {
        heading: '4. Fair Progression & Anti-Manipulation',
        summary: 'Keep HopXP, Streaking, Kudos, Challenges, and Leaderboards genuine.',
        points: [
          'Automated click-bots, scripted loops, self-bot tokens, sockpuppet voting rings, and artificial comment spam trigger automated strikes and XP/leaderboard forfeiture.',
          'Promotional links, giveaways, and sponsored shoutouts must be truthful, lawful, and never impersonate official HopPic staff or Trust & Safety notices.',
        ],
      },
    ],
  },
  {
    id: 'enforcement',
    title: 'Platform Enforcement Policy',
    subtitle: 'How Trust & Safety investigates reports, issues proportionate actions, and guarantees independent appeals.',
    lastUpdated: POLICY_LAST_UPDATED,
    version: CURRENT_POLICY_VERSION,
    sections: [
      {
        heading: '1. Graduated & Context-Aware Moderation',
        summary: 'Every decision weighs severity, context, intent, and prior account standing.',
        points: [
          'Actions range from educational advisories and visibility limits to content removal, temporary feature restrictions, or permanent suspension.',
          'Severe threats (minor safety, credible violence, fraud, or repeated evasion) incur immediate account suspension without prior warning.',
          'Staff reviewers must record the specific policy section, supporting evidence summary, and timestamp before applying restrictions.',
        ],
      },
      {
        heading: '2. Independent Appeals & Audit Transparency',
        summary: 'Check every decision on your Account Standing page and request an unbiased review.',
        points: [
          'Your Account Standing view lists active warnings, restriction expiration timestamps, past case summaries, and live appeal statuses.',
          'Appeals are automatically routed to an independent moderator who did not issue the original action whenever available.',
          'Every staff role grant, team update, viral spotlight push, and moderation reversal is permanently logged in the platform audit ledger.',
        ],
      },
    ],
  },
  {
    id: 'copyright',
    title: 'Copyright, Licensing & DMCA',
    subtitle: 'How HopPic handles original edits, audio tracks, remix attribution, and takedown requests.',
    lastUpdated: POLICY_LAST_UPDATED,
    version: CURRENT_POLICY_VERSION,
    sections: [
      {
        heading: '1. Rights Classifications on Uploads',
        summary: 'Upload Studio records whether a clip is Original, Creator-Licensed, or an Authorised Embed.',
        points: [
          'Original Creator uploads affirm that you edited/created the visual sequence and hold rights or transformative permission for included media.',
          'Creator-Licensed uploads credit permitted collaborators or licensed stems cleanly in source attribution.',
          'Authorised Embed entries link directly to the upstream player and never store pirated copies on HopPic storage servers.',
        ],
      },
      {
        heading: '2. Takedown Requests & Fair-Use Counter-Notices',
        summary: 'Rightsholders can report infringement cleanly, and creators can contest mistaken claims.',
        points: [
          'Any video’s three-dot menu lets copyright owners file a timestamped report specifying the protected work and claim basis.',
          'Confirmed infringing uploads are removed or muted promptly, with notice recorded in the uploader’s Account Standing.',
          'If a transformative edit or licensed remix was removed in error, creators may submit a documented appeal with proof of licence or fair-dealing rationale.',
        ],
      },
    ],
  },
  {
    id: 'retention',
    title: 'Cookies, Storage & Retention',
    subtitle: 'Clear breakdown of browser storage, session cookies, and data deletion timelines.',
    lastUpdated: POLICY_LAST_UPDATED,
    version: CURRENT_POLICY_VERSION,
    sections: [
      {
        heading: '1. Essential Session Cookies & Local Preferences',
        summary: 'HopPic avoids invasive tracking cookies and uses storage strictly for app state and UX.',
        points: [
          'HTTP-only signed session cookies (`hoppic_sid`) keep your account signed in securely with SameSite and CSRF origin verification.',
          'Local browser storage saves guest theme, font-size, muted-volume choice, dismissed announcement versions, and temporary hidden clip filters on your device.',
          'No third-party advertising pixel or cross-domain retargeting cookie is loaded inside HopPic.',
        ],
      },
      {
        heading: '2. Retention Schedules & Account Erasure',
        summary: 'Temporary artifacts expire on fixed schedules rather than living indefinitely.',
        points: [
          'HopMoments expire automatically after 24 hours; live stream chat transcripts stay tied strictly to active/archived stream records.',
          'One-time verification and password-reset codes expire after 15 minutes and are stored solely as irreversible cryptographic hashes.',
          'Deleted videos and scheduled account deletions trigger automated storage cleanup jobs so orphaned media files are verified removed.',
        ],
      },
    ],
  },
  {
    id: 'youth_safety',
    title: 'Youth Safety & Age-Gate Policy',
    subtitle: 'Dedicated protections for teen creators and age-restricted community boundaries.',
    lastUpdated: POLICY_LAST_UPDATED,
    version: CURRENT_POLICY_VERSION,
    sections: [
      {
        heading: '1. Default Standard Safety Tier',
        summary: 'New accounts begin in standard safety mode until optional verified adult checks.',
        points: [
          '18+ marked communities, adult-sensitive search categories, and age-gated rooms remain hidden from standard teen-tier accounts.',
          'Direct messages from strangers can be restricted or auto-routed to Message Requests, with instant block and report controls.',
        ],
      },
      {
        heading: '2. Human-Only Verification & Safeguarding',
        summary: 'Strict human review and rapid escalation protect vulnerable members.',
        points: [
          'Optional adult verification uses trained Trust & Safety reviewers rather than third-party automated identity resale.',
          'Minor safety reports bypass low-priority queues and escalate directly to Lead/Moderator safety responders.',
        ],
      },
    ],
  },
  {
    id: 'security',
    title: 'Security & Trust Center',
    subtitle: 'Enterprise-grade engineering safeguards protecting HopPic accounts, media, direct messages, HopCoins, and platform infrastructure.',
    lastUpdated: '2026-12-19',
    version: CURRENT_POLICY_VERSION,
    sections: [
      {
        heading: '1. Cryptographic Authentication & Session Hardening',
        summary: 'Every credential and active session is protected with modern cryptographic standards and strict revocation controls.',
        points: [
          'Passwords are never stored in plain text or reversible encryption; accounts use salted cryptographic password hashing with brute-force backoff and rate limiting.',
          'Optional RFC-6238 TOTP Two-Factor Authentication (2FA) protects high-value creator and staff accounts with rotating 6-digit verification codes and recovery controls.',
          'Session tokens are cryptographically random 256-bit identifiers validated server-side against expiry, revocation lists, and active account standing on every privileged request.',
          'Automatic session refresh and silent heartbeat synchronization prevent unintended sign-outs while immediately invalidating revoked or compromised devices.',
          'Email verification codes are single-use, time-bounded, and purged upon confirmation or expiration.',
        ],
      },
      {
        heading: '2. Role-Based Access Control (RBAC) & Zero-Trust API Enforcement',
        summary: 'Every sensitive endpoint enforces least-privilege server-side authorization regardless of client UI state.',
        points: [
          'Founder, Executive, Administrator, Moderator, Triage, and Team permissions are computed and verified exclusively on the server using immutable role definitions.',
          'Privileged controls—including live Christmas seasonal updates, site-wide announcement broadcasts, channel pinning, moderation actions, and backup exports—return strict HTTP 403 rejections for unauthorized callers.',
          'All staff console actions generate immutable Audit Log entries recording actor ID, username, action code, target identifier, summary, and ISO-8601 UTC timestamp.',
          'Self-escalation, arbitrary role mutation, and client-forged moderation flags are structurally impossible at the API validation layer.',
        ],
      },
      {
        heading: '3. Economy, HopCoins, XP & Engagement Anti-Exploit Controls',
        summary: 'Fair play is enforced mathematically on the server so no user can spoof views, XP, streaks, or store currency.',
        points: [
          'HopCoins, HopXP, level progression, daily streaks, and account-age badges are computed strictly server-side from verified ledger events and account creation timestamps.',
          'Watch-view counters use server-side deduplication and cooldown windows to prevent page-reload inflation, loop bots, or artificial leaderboard manipulation.',
          'Store purchases verify live balance atomically before deducting HopCoins and granting owned avatar decor items; duplicate or negative-price payloads are rejected.',
          'Account age badges derive solely from immutable server-assigned `createdAt` metadata and cannot be altered by profile updates or client state edits.',
          'XP farm scripts, automated clicking, multi-account vote brigading, and fake Kudos rings trigger automatic anomaly scoring and Trust & Safety review.',
        ],
      },
      {
        heading: '4. Transport, Browser & Injection Defense',
        summary: 'Defense-in-depth protections guard against XSS, CSRF, SSRF, clickjacking, and untrusted media risks.',
        points: [
          'All production traffic transits over HTTPS/TLS 1.2+ with modern cipher suites and strict same-origin API boundaries.',
          'React declarative rendering and strict input validation prevent stored and reflected Cross-Site Scripting (XSS) across captions, bios, comments, community channels, and staff notices.',
          'Uploaded images, profile banners, and video files undergo MIME-type validation, size quota enforcement, and safe container serving—never executed as active HTML or script.',
          'Server-side queries and Supabase/database adapters use strict parameterization and structured JSON schemas to eliminate SQL/NoSQL injection vectors.',
          'External embed URLs are validated against explicit allow-listed domains and protocols (`https:` only) to prevent javascript: URI and SSRF abuse.',
        ],
      },
      {
        heading: '5. Incident Response, Vulnerability Disclosure & Backups',
        summary: 'Transparent escalation workflows keep user data resilient and recoverable during security events.',
        points: [
          'Suspected vulnerabilities, unauthorized access attempts, or privacy regressions can be reported directly through the HopPic Report Centre under Security & Abuse.',
          'Confirmed high-severity security incidents follow a structured containment flow: triage within 24 hours, token/key rotation where applicable, immutable audit preservation, and affected-user notification via live announcement and email.',
          'Sanitized Founder backup exports exclude raw password hashes, session secrets, and SMTP credentials to ensure disaster-recovery snapshots never expose private secrets.',
          'HopPic Shield maintenance mode enables instant protective traffic notices if emergency hardening is required without destroying user saves or media libraries.',
        ],
      },
      {
        heading: '6. Data Minimization, Regional Compliance & Auditability',
        summary: 'We collect only what operates the community safely and never sell personal identity or message data.',
        points: [
          'Raw IP addresses are never permanently archived in public profile logs or regional compliance policy tables; coarse country codes drive legal feature gates when mandated.',
          'Direct messages, HopTogether collaboration drafts, and community private channels enforce strict participant/member membership checks on every read and write.',
          'Users can request data access, portability exports, correction, or full account deletion under applicable GDPR, UK GDPR, CCPA/CPRA, and POPIA rights.',
          'Policy updates carry version numbers and explicit acknowledgement tracking so consent history remains verifiable and fair.',
        ],
      },
    ],
  },
  {
    id: 'acceptable_use',
    title: 'Acceptable Use & Anti-Abuse',
    subtitle: 'Explicit technical and behavioral prohibitions covering automation, spam, impersonation, community safety, and economy integrity.',
    lastUpdated: '2026-12-19',
    version: CURRENT_POLICY_VERSION,
    sections: [
      {
        heading: '1. Prohibited Automation & Platform Manipulation',
        summary: 'HopPic rewards real human creativity—automated farming and technical abuse result in enforcement.',
        points: [
          'Do not run headless bots, auto-refreshers, scrapers, or scripted API clients to inflate views, likes, comments, HopXP, HopCoins, or leaderboard positions.',
          'Do not attempt to bypass rate limits, authentication gates, age filters, region compliance checks, or search-safety filters.',
          'Reverse-engineering private moderation tools, probing endpoints for unauthorized access, or conducting denial-of-service attacks against HopPic servers is strictly prohibited.',
        ],
      },
      {
        heading: '2. Communities, Channels & Voice Lounge Etiquette',
        summary: 'Discord-style communities must stay welcoming, moderated, and safe for their designated audience.',
        points: [
          'Community owners and moderators must enforce clear channel rules, promptly remove harmful raids/spam, and respect HopPic-wide safety baselines.',
          'Mass-pinging, channel flooding, malicious invite links, phishing scams, and coordinated brigading across servers can lead to channel locks or server removal.',
          'Pinned messages and announcements may not be used to impersonate official HopPic staff or distribute deceptive giveaways.',
        ],
      },
      {
        heading: '3. Enforcement Ladder & Proportionality',
        summary: 'Clear, predictable consequences ensure fair treatment for first-time mistakes and firm action against repeat offenders.',
        points: [
          'Minor or unintentional violations typically begin with content removal or an educational warning explaining the exact policy section affected.',
          'Repeated or moderate violations trigger temporary feature cooldowns (e.g. posting, messaging, or community-chat limits) with visible expiration times.',
          'Severe threats—including child exploitation, credible violence, doxxing, malware, or deliberate credential theft—result in immediate permanent suspension and legal escalation where required.',
        ],
      },
    ],
  },
  {
    id: 'billing',
    title: 'Billing, PayPal & Refunds',
    subtitle: 'Transparent rules covering PayPal checkouts, HopPic Plus subscriptions, Promote campaigns, receipts, and dispute handling.',
    lastUpdated: POLICY_LAST_UPDATED,
    version: CURRENT_POLICY_VERSION,
    sections: [
      {
        heading: '1. Supported Payment Rails & Checkout Security',
        summary: 'All real-money purchases are processed through verified payment partners.',
        points: [
          'HopPic never stores raw credit card numbers, CVVs, or bank account credentials on our servers.',
          'PayPal transactions verify order capture status server-side before unlocking storage upgrades, HopPic Plus perks, or Promote campaigns.',
          'Every completed payment generates a permanent digital receipt with timestamp, transaction ID, and itemized breakdown.',
        ],
      },
      {
        heading: '2. Refunds, Cancellations & Chargebacks',
        summary: 'Clear refund expectations for digital goods and subscriptions.',
        points: [
          'Subscriptions may be cancelled anytime prior to renewal to prevent future charges.',
          'If a technical delivery issue prevents an item or storage upgrade from activating, contact Support within 14 days for a full resolution or refund.',
          'Fraudulent chargebacks or abusive dispute filings may result in temporary account restrictions pending review.',
        ],
      },
    ],
  },
  {
    id: 'virtual_currency',
    title: 'HopCoins & Virtual Items',
    subtitle: 'Terms governing HopCoins earned by watching or inviting friends, HopStore cosmetics, and Server Hype promo codes.',
    lastUpdated: POLICY_LAST_UPDATED,
    version: CURRENT_POLICY_VERSION,
    sections: [
      {
        heading: '1. Virtual Economy Rules',
        summary: 'HopCoins and cosmetics are in-app digital items with no real-world cash value.',
        points: [
          'HopCoins can be earned legitimately by watching unique videos (250 videos = 125 HC), completing Daily Quests, and inviting friends via your referral link (200 HC inviter, 75 HC friend).',
          'HopCoins, HopStore frames, banners, effects, titles, flairs, and cosmetics cannot be exchanged for real currency, sold off-platform, or laundered via alt accounts.',
          'Founder administrative item grants or revocations may be used strictly for testing, community rewards, or reversing accidental grants.',
        ],
      },
      {
        heading: '2. Community Levels & Perks',
        summary: 'Communities unlock perks organically through member count and account age—no hype points required.',
        points: [
          'Level 1 (10+ members) unlocks animated community icons and custom welcome messages; Level 2 (100+ members, 1+ week old) adds animated banners and expanded storage.',
          'Level 4 Flagship status (over 1,000 members and at least 8 weeks old) unlocks custom vanity invite links and Explore discoverability, subject to Community Guidelines compliance.',
        ],
      },
    ],
  },
  {
    id: 'bot_api',
    title: 'Bot & Developer API Terms',
    subtitle: 'Security, rate-limit, and safety obligations for creators building custom HopPic Community Bots.',
    lastUpdated: POLICY_LAST_UPDATED,
    version: CURRENT_POLICY_VERSION,
    sections: [
      {
        heading: '1. API Tokens & Sandboxed Execution',
        summary: 'Keep bot tokens private and respect user safety at all times.',
        points: [
          'Bot tokens (hpb_*) grant scoped access exclusively to the community server where the bot is installed.',
          'Never post bot tokens in public chats, Pulse posts, GitHub repositories, or screenshots; rotate immediately if exposed.',
          'Custom bot commands execute inside a safe command-matcher sandbox and may never scrape private DMs, passwords, emails, or user IP addresses.',
        ],
      },
      {
        heading: '2. Prohibited Bot Behaviors',
        summary: 'Zero tolerance for spam, harassment, or self-botting.',
        points: [
          'Bots may not mass-DM users, automate unsolicited mentions, impersonate HopPic staff, or bypass slowmode/rate limits.',
          'Abusive bots or developer accounts may have API access revoked immediately.',
        ],
      },
    ],
  },
  {
    id: 'live_safety',
    title: 'LIVE Streaming Policy',
    subtitle: 'Eligibility requirements, broadcast standards, real-time moderation, and permanent deletion rules for HopPic LIVE.',
    lastUpdated: POLICY_LAST_UPDATED,
    version: CURRENT_POLICY_VERSION,
    sections: [
      {
        heading: '1. Eligibility & Go-LIVE Requirements',
        summary: 'Preventing accidental, low-quality, or unsafe broadcasts.',
        points: [
          'To go LIVE, creators must meet community trust milestones (100+ followers, 5+ published videos, or approved creator/staff status) and maintain a clean account standing.',
          'When a broadcaster ends a LIVE stream, the stream and its ephemeral room session are permanently deleted from HopPic until they start a new broadcast.',
        ],
      },
      {
        heading: '2. Broadcast Safety & Tools',
        summary: 'Keeping real-time video spaces safe for every viewer.',
        points: [
          'Broadcasters are responsible for keeping their feed free of dangerous activities, nudity, hate speech, self-harm encouragement, or private personal data.',
          'Live chat moderators and broadcasters can delete messages, ban disruptive viewers, or end a broadcast immediately.',
        ],
      },
    ],
  },
  {
    id: 'giveaways',
    title: 'Giveaways & Contests',
    subtitle: 'Fairness, transparency, and eligibility rules for community-hosted giveaways on HopPic.',
    lastUpdated: POLICY_LAST_UPDATED,
    version: CURRENT_POLICY_VERSION,
    sections: [
      {
        heading: '1. Hosting Legitimate Giveaways',
        summary: 'Every giveaway must accurately describe its prize, deadline, and winner selection.',
        points: [
          'Server owners and authorized admins may host giveaways inside their communities using HopPic’s built-in random draw system.',
          'Fake giveaways, bait-and-switch prizes, or demanding passwords/off-platform payments to enter are strictly prohibited and result in server enforcement.',
          'All entrants must hold an active HopPic account in good standing; automated alt-account entry stuffing is voided automatically.',
        ],
      },
    ],
  },
  {
    id: 'changelog',
    title: 'Policy & Platform Changelog',
    subtitle: 'Chronological record of major HopPic feature launches, legal expansions, and rule revisions.',
    lastUpdated: '2026-12-19',
    version: CURRENT_POLICY_VERSION,
    sections: [
      {
        heading: 'Version 2026.12.19 — Security & Trust Center, Acceptable Use & Live Events',
        summary: 'Major professional expansion of security architecture documentation, anti-exploit transparency, and community governance.',
        points: [
          'Published the dedicated Security & Trust Center detailing cryptography, RBAC zero-trust enforcement, HopCoins/XP anti-exploit controls, transport defense, and incident response.',
          'Added the Acceptable Use & Anti-Abuse Policy covering automation prohibitions, Discord-style community governance, and proportional enforcement ladders.',
          'Upgraded the Legal & Policy Centre with interactive Table of Contents, reading-time indicators, section anchor links, and printable PDF export support.',
          'Introduced server-guarded live seasonal event controls (Christmas Update toggle) and immediate Staff Announcement popup broadcasting with full audit logging.',
        ],
      },
      {
        heading: 'Version 2026.12.18 — Yearly Wrapped, Expanded Legal Suite & Consent Gate',
        summary: 'Major expansion of community protections, copyright/retention transparency, and annual recaps.',
        points: [
          'Added mandatory explicit acceptance of Community Guidelines, Terms of Service, and Privacy Policy during account registration.',
          'Expanded Privacy Policy (GDPR/CCPA rights, Yearly Wrapped analytics disclosure) and Community Guidelines (synthetic media disclosure, anti-brigading, fair-play rules).',
          'Published dedicated Copyright & DMCA, Cookies & Data Retention, and Youth Safety & Age-Gate policy documents.',
          'Introduced live Platform & Policy Update notifications so users are notified whenever policies or features update.',
        ],
      },
      {
        heading: 'Version 2026.12.14 — Initial Fair Discovery & Engagement Baseline',
        summary: 'Foundational Terms, Privacy, Community Guidelines, and Enforcement standards.',
        points: [
          'Established zero-paywall engagement rules, coarse regional compliance without raw IP retention, and independent moderation appeal routing.',
        ],
      },
    ],
  },
];

export const DEFAULT_PLATFORM_UPDATES: PlatformUpdateAnnouncement[] = [
  {
    id: 'upd_2026_12_28_pulse_live_communities',
    version: CURRENT_PLATFORM_UPDATE_VERSION,
    title: 'Pulse Microblog, TikTok-Style LIVE, Dedicated Communities, Bot API & Support AI',
    summary:
      'Huge platform upgrade: HopPic now includes Pulse (fast text + media posts), redesigned vertical LIVE streams with auto-cleanup, dedicated Communities with owner transfer, Bot API & Giveaways, Studio Mic Enhancer, full-screen Search & Legal pages, and built-in Support AI.',
    category: 'feature',
    highlights: [
      'Just shipped: Pulse feed, full-screen Search & Legal portal (15 documents), unread notification badges, Discord-style Profile Themes, Invite-a-Friend HopCoin quests, animated PayPal checkout receipts, and multi-OS GitHub Release builds.',
      'Dedicated Communities: separated from Friends with server owner controls, Ownership Transfer, custom Bots & runnable commands, Giveaways, Server Perks, and Studio Voice mic enhancement.',
      'Coming next: Live co-hosting with multi-guest split view, scheduled Pulse threads, custom server emoji packs, and automatic APK release publishing right inside Staff Dashboard.',
    ],
    policyChanged: true,
    affectedDocIds: ['billing', 'virtual_currency', 'bot_api', 'live_safety', 'giveaways', 'changelog'],
    publishedAt: '2026-12-28T00:00:00.000Z',
    publishedByUsername: 'hoppic_staff',
  },
  {
    id: 'upd_2026_12_19_security_sapphire',
    version: '2026.12.19-1',
    title: 'Security & Trust Center, Sapphire Communities, Real Calling & Updated Policies',
    summary:
      'We expanded our Security & Trust Center, published our Acceptable Use & Anti-Abuse Policy, added real 1:1 & group voice calls, rebalanced HopStore prices with Discord-style animated avatar decor, and added Google Search indexing tools.',
    category: 'policy',
    highlights: [
      'Updated Privacy, Security & Acceptable Use Policies: full documentation of encryption, zero-trust RBAC, anti-exploit protections, and community server rules.',
      'Real 1:1 & Group Voice Calls: call friends directly in Inbox or join community voice lobbies in Sapphire Blue Discord-style servers.',
      'Rebalanced HopStore + New Discord-Style Decor: fairer pricing across all rarities plus 6 new animated frames (Neon Kitty Headset, Seraphim Wings, Black Hole Vortex, Sakura Canopy, Quantum Orbits & RGB Glitch).',
    ],
    policyChanged: true,
    affectedDocIds: ['security', 'acceptable_use', 'privacy', 'guidelines', 'changelog'],
    publishedAt: '2026-12-19T00:00:00.000Z',
    publishedByUsername: 'hoppic_staff',
  },
  {
    id: 'upd_2026_12_18_wrapped_legal',
    version: '2026.12.18-1',
    title: 'HopPic Yearly Wrapped, Daily Quests, Creator Kudos & Updated Legal Policies',
    summary:
      'Discover your 2026 HopPic Yearly Wrapped story, complete free Daily HopQuests, award Creator Kudos, climb Community Leaderboards, and review our expanded Privacy Policy & Community Guidelines.',
    category: 'policy',
    highlights: [
      'New HopPic Yearly Wrapped: real annual stats for watches, top topics, favorite sounds, longest streak, Kudos, and your 2026 Creator Archetype.',
      'New Engagement Suite: 100% free Daily & Weekly HopQuests, 5 Creator Kudos badges, Double-Tap Heart bursts, and Community Leaderboards.',
      'Updated Privacy Policy & Community Guidelines: added full data-portability/deletion rights, Copyright & DMCA policy, Cookie & Retention breakdown, Youth Safety rules, and signup consent.',
    ],
    policyChanged: true,
    affectedDocIds: ['privacy', 'guidelines', 'copyright', 'retention', 'youth_safety', 'changelog'],
    publishedAt: '2026-12-18T00:00:00.000Z',
    publishedByUsername: 'hoppic_staff',
  },
];

export function getPendingPlatformUpdates(
  updates: PlatformUpdateAnnouncement[],
  lastAcknowledgedVersion?: string | null,
  dismissedIds: string[] = [],
): PlatformUpdateAnnouncement[] {
  const dismissedSet = new Set(dismissedIds);
  const ack = (lastAcknowledgedVersion || '').trim();
  return updates.filter((u) => {
    if (dismissedSet.has(u.id)) return false;
    if (ack && u.version <= ack) return false;
    return true;
  });
}

export interface SupportCategoryItem {
  id: string;
  title: string;
  description: string;
  guidance: string;
  actionLabel: string;
  actionTarget: 'report' | 'standing' | 'emergency' | 'guide';
}

export const SUPPORT_PRIMARY_MESSAGE =
  'You’re not alone. If something is happening to you, or you’re worried about yourself or someone else, you don’t have to handle it alone. Support is available.';

export const SUPPORT_CATEGORIES: SupportCategoryItem[] = [
  {
    id: 'emotional_support',
    title: 'Emotional support',
    description: 'Confidential crisis lines and compassionate listeners when things feel overwhelming.',
    guidance: 'Trained responders are available 24/7 by phone or text in many regions at zero cost.',
    actionLabel: 'View regional lifelines',
    actionTarget: 'guide',
  },
  {
    id: 'bullying_harassment',
    title: 'Bullying and harassment',
    description: 'Steps to block, mute, document abusive behaviour, and request moderation help.',
    guidance: 'Use Account Blocking, Muting, or Report Content to shield your feed and send evidence to Trust & Safety.',
    actionLabel: 'Open safety reporting',
    actionTarget: 'report',
  },
  {
    id: 'online_safety',
    title: 'Online safety',
    description: 'Practical guides on protecting privacy, managing messages, and spotting manipulation.',
    guidance: 'Check Settings to limit message requests, review active sessions, and safeguard personal details.',
    actionLabel: 'Review safety policies',
    actionTarget: 'guide',
  },
  {
    id: 'exploitation_abuse',
    title: 'Exploitation and abuse reporting',
    description: 'Priority channels for reporting grooming, coercion, non-consensual imagery, or abuse.',
    guidance: 'Priority safety reports are escalated immediately to Trust & Safety specialists.',
    actionLabel: 'Submit priority report',
    actionTarget: 'report',
  },
  {
    id: 'helping_a_friend',
    title: 'Helping a friend',
    description: 'What to say and how to connect a friend with trusted adults or professional help.',
    guidance: 'Listen calmly without judgement, stay connected, and help them reach a trusted adult or local helpline.',
    actionLabel: 'See guidance steps',
    actionTarget: 'guide',
  },
  {
    id: 'emergency_assistance',
    title: 'Emergency assistance',
    description: 'If someone is in immediate danger right now, contact local emergency services first.',
    guidance: 'Emergency responders (911, 999, 112, or local equivalent) can intervene rapidly in urgent situations.',
    actionLabel: 'Emergency numbers',
    actionTarget: 'emergency',
  },
];

export interface RegionalSupportDirectory {
  countryCode: string;
  countryName: string;
  emergencyNumber: string;
  resources: Array<{
    name: string;
    contact: string;
    availability: string;
    scope: string;
  }>;
}

export const REGIONAL_SUPPORT_DIRECTORIES: Record<string, RegionalSupportDirectory> = {
  US: {
    countryCode: 'US',
    countryName: 'United States',
    emergencyNumber: '911',
    resources: [
      { name: '988 Suicide & Crisis Lifeline', contact: 'Call or text 988', availability: '24/7 Free & Confidential', scope: 'Emotional support & crisis help' },
      { name: 'Crisis Text Line', contact: 'Text HOME to 741741', availability: '24/7 SMS Support', scope: 'Peer & crisis support' },
      { name: 'CyberTipline (NCMEC)', contact: 'report.cybertip.org', availability: '24/7 Online', scope: 'Child exploitation reporting' },
    ],
  },
  GB: {
    countryCode: 'GB',
    countryName: 'United Kingdom',
    emergencyNumber: '999 / 112',
    resources: [
      { name: 'Samaritans', contact: 'Call 116 123', availability: '24/7 Free', scope: 'Emotional support' },
      { name: 'Childline (Under 19)', contact: 'Call 0800 1111', availability: '24/7 Confidential', scope: 'Youth & bullying support' },
      { name: 'CEOP Safety Centre', contact: 'ceop.police.uk', availability: '24/7 Online', scope: 'Online exploitation reporting' },
    ],
  },
  ZA: {
    countryCode: 'ZA',
    countryName: 'South Africa',
    emergencyNumber: '10111 / 112',
    resources: [
      { name: 'SADAG Suicide Crisis Helpline', contact: 'Call 0800 567 567', availability: '24/7 Free', scope: 'Emotional & mental health support' },
      { name: 'Childline South Africa', contact: 'Call 116', availability: '24/7 Toll-Free', scope: 'Youth, abuse & safety support' },
      { name: 'Stop Gender Violence Helpline', contact: 'Call 0800 150 150', availability: '24/7 Free', scope: 'Abuse & urgent protection' },
    ],
  },
  CA: {
    countryCode: 'CA',
    countryName: 'Canada',
    emergencyNumber: '911',
    resources: [
      { name: 'Suicide Crisis Helpline', contact: 'Call or text 988', availability: '24/7 Free', scope: 'Emotional & crisis support' },
      { name: 'Kids Help Phone', contact: 'Call 1-800-668-6868 or text CONNECT to 686868', availability: '24/7 Confidential', scope: 'Youth support & bullying' },
      { name: 'Cybertip.ca', contact: 'cybertip.ca', availability: '24/7 Online', scope: 'Online exploitation reporting' },
    ],
  },
  AU: {
    countryCode: 'AU',
    countryName: 'Australia',
    emergencyNumber: '000',
    resources: [
      { name: 'Lifeline Australia', contact: 'Call 13 11 14', availability: '24/7 Free', scope: 'Crisis & emotional support' },
      { name: 'Kids Helpline (Ages 5–25)', contact: 'Call 1800 55 1800', availability: '24/7 Free', scope: 'Youth & online bullying support' },
      { name: 'eSafety Commissioner', contact: 'esafety.gov.au/report', availability: 'Online Reporting', scope: 'Cyberbullying & image-based abuse' },
    ],
  },
  GLOBAL: {
    countryCode: 'GLOBAL',
    countryName: 'International',
    emergencyNumber: '112 / Local Emergency Services',
    resources: [
      { name: 'Find A Helpline', contact: 'findahelpline.com', availability: 'Free Worldwide Directory', scope: 'Verified local crisis lines in 130+ countries' },
      { name: 'Befrienders Worldwide', contact: 'befrienders.org', availability: 'International Network', scope: 'Confidential emotional support centres' },
      { name: 'INHOPE Network', contact: 'inhope.org', availability: 'Global Hotlines', scope: 'Report illegal & harmful online abuse' },
    ],
  },
};

export function getSupportResourcesForCountry(countryCode?: string | null): RegionalSupportDirectory {
  const code = String(countryCode || '').trim().toUpperCase();
  if (code && REGIONAL_SUPPORT_DIRECTORIES[code]) {
    return REGIONAL_SUPPORT_DIRECTORIES[code];
  }
  return REGIONAL_SUPPORT_DIRECTORIES.GLOBAL;
}

export const STAFF_POSITIONS: StaffPositionOption[] = [
  'Community Moderator',
  'Report Triage Specialist',
  'Member Support Specialist',
  'Trust & Safety Reviewer',
  'Creator Relations Coordinator',
];

export interface StaffQuestionSpec {
  number: number;
  section: string;
  question: string;
  kind: 'username' | 'age_group' | 'parent_awareness' | 'position' | 'textarea' | 'availability' | 'agreement';
  placeholder?: string;
  minChars?: number;
}

export const STAFF_APPLICATION_QUESTIONS: StaffQuestionSpec[] = [
  { number: 1, section: 'Applicant Information', question: 'What is your HopPic username?', kind: 'username', placeholder: '@your_username' },
  { number: 2, section: 'Applicant Information', question: 'What is your age group?', kind: 'age_group' },
  { number: 3, section: 'Applicant Information', question: 'If you are aged 16–17, are your parent or guardian aware that you are applying for a volunteer/community staff role?', kind: 'parent_awareness' },
  { number: 4, section: 'Motivation & Experience', question: 'Which staff position are you applying for?', kind: 'position' },
  { number: 5, section: 'Motivation & Experience', question: 'Why do you want to join the HopPic staff team?', kind: 'textarea', placeholder: 'Share what draws you to building a fair, welcoming community...', minChars: 25 },
  { number: 6, section: 'Motivation & Experience', question: 'What makes you a good fit for this role?', kind: 'textarea', placeholder: 'Describe your judgement, patience, communication strengths, and integrity...', minChars: 25 },
  { number: 7, section: 'Motivation & Experience', question: 'Have you moderated or helped manage a community before? If yes, describe your experience.', kind: 'textarea', placeholder: 'Share any community moderation, support, or leadership experience (or state None if first time)...', minChars: 10 },
  { number: 8, section: 'Motivation & Experience', question: 'How many hours per week can you realistically commit?', kind: 'availability', placeholder: 'e.g. 6-8 hours across evenings and weekends' },
  { number: 9, section: 'Situational Judgement', question: 'If two users are arguing in comments and one starts harassing the other repeatedly, how would you handle it?', kind: 'textarea', placeholder: 'Explain how you de-escalate, preserve evidence, apply guidelines fairly, and document action...', minChars: 30 },
  { number: 10, section: 'Situational Judgement', question: 'If a user reports someone, and that person then reports them back, how would you investigate fairly?', kind: 'textarea', placeholder: 'Explain how you separate retaliatory claims from underlying evidence...', minChars: 30 },
  { number: 11, section: 'Situational Judgement', question: 'If a popular user breaks a rule and other users support them, what would you do?', kind: 'textarea', placeholder: 'Describe how rules apply equally regardless of follower count or popularity...', minChars: 25 },
  { number: 12, section: 'Situational Judgement', question: 'If you see another staff member misusing their permissions or treating users unfairly, what steps would you take?', kind: 'textarea', placeholder: 'Describe escalation to senior leads/executives and preserving evidence objectively...', minChars: 25 },
  { number: 13, section: 'Situational Judgement', question: 'What would you do if a user shares someone else’s private information on the platform?', kind: 'textarea', placeholder: 'Describe immediate removal, containment, account restriction, and Trust & Safety escalation...', minChars: 25 },
  { number: 14, section: 'Reliability & Agreement', question: 'How do you handle disagreements with other staff members or criticism of your decisions?', kind: 'textarea', placeholder: 'Explain how you stay calm, listen constructively, and follow final review decisions...', minChars: 25 },
  { number: 15, section: 'Reliability & Agreement', question: 'Do you agree to follow HopPic’s Community Guidelines, Staff Handbook, Privacy Policy, and Enforcement Policy?', kind: 'agreement' },
];

const STAFF_PII_PATTERNS: Array<{ label: string; regex: RegExp }> = [
  { label: 'phone number', regex: /(?:\+?\d{1,3}[\s-]?)?(?:\(?\d{3}\)?[\s.-]?\d{3}[\s.-]?\d{4})/ },
  { label: 'street address', regex: /\b\d{1,5}\s+[a-z0-9\s]{2,24}\s+(?:street|st|avenue|ave|road|rd|boulevard|blvd|lane|ln|drive|dr)\b/i },
  { label: 'password or credential', regex: /\b(?:my password is|passcode:|ssn\b|passport\s*#)\b/i },
];

export function validateStaffApplicationPayload(input: {
  username: string;
  ageGroup: '16-17' | '18+';
  parentAware: boolean;
  preferredPosition: StaffPositionOption;
  answers: Array<{ questionNumber: number; answer: string }>;
  agreedToPolicies: boolean;
}): { ok: boolean; error?: string; normalizedAnswers: StaffApplicationAnswerEntry[] } {
  const cleanUser = String(input.username || '').trim().replace(/^@/, '');
  if (!cleanUser || cleanUser.length < 2) {
    return { ok: false, error: 'Question 1: Please enter your HopPic username.', normalizedAnswers: [] };
  }
  if (input.ageGroup !== '16-17' && input.ageGroup !== '18+') {
    return { ok: false, error: 'Question 2: Please select an eligible age group (16–17 or 18 or older).', normalizedAnswers: [] };
  }
  if (input.ageGroup === '16-17' && !input.parentAware) {
    return {
      ok: false,
      error: 'Question 3: Applicants aged 16–17 must confirm parent or guardian awareness before applying.',
      normalizedAnswers: [],
    };
  }
  if (!STAFF_POSITIONS.includes(input.preferredPosition)) {
    return { ok: false, error: 'Question 4: Please select a valid staff position.', normalizedAnswers: [] };
  }
  if (!input.agreedToPolicies) {
    return {
      ok: false,
      error: 'Question 15: You must agree to follow HopPic’s Community Guidelines, Staff Handbook, Privacy Policy, and Enforcement Policy.',
      normalizedAnswers: [],
    };
  }

  const answerMap = new Map<number, string>();
  for (const entry of input.answers || []) {
    answerMap.set(Number(entry.questionNumber), String(entry.answer || '').trim());
  }

  const normalizedAnswers: StaffApplicationAnswerEntry[] = [];
  for (const spec of STAFF_APPLICATION_QUESTIONS) {
    let text = answerMap.get(spec.number) || '';
    if (spec.number === 1) text = `@${cleanUser}`;
    if (spec.number === 2) text = input.ageGroup === '16-17' ? '16–17' : '18 or older';
    if (spec.number === 3) {
      text =
        input.ageGroup === '16-17'
          ? 'Yes — parent or guardian is aware'
          : 'Not applicable (applicant is 18 or older)';
    }
    if (spec.number === 4) text = input.preferredPosition;
    if (spec.number === 15) {
      text = 'Yes — I agree to follow the Community Guidelines, Staff Handbook, Privacy Policy, and Enforcement Policy.';
    }

    if (!text) {
      return {
        ok: false,
        error: `Question ${spec.number} requires an answer before continuing.`,
        normalizedAnswers: [],
      };
    }
    if (spec.minChars && text.length < spec.minChars) {
      return {
        ok: false,
        error: `Question ${spec.number} needs at least ${spec.minChars} characters so reviewers can evaluate your judgement.`,
        normalizedAnswers: [],
      };
    }
    for (const pii of STAFF_PII_PATTERNS) {
      if (pii.regex.test(text)) {
        return {
          ok: false,
          error: `Privacy protection: Do not include sensitive personal details (${pii.label}) in Question ${spec.number}.`,
          normalizedAnswers: [],
        };
      }
    }
    normalizedAnswers.push({
      questionNumber: spec.number,
      question: spec.question,
      answer: text,
    });
  }

  return { ok: true, normalizedAnswers };
}

export const DEFAULT_SEARCH_SAFETY_CONFIG: SearchSafetyPolicyConfig = {
  enabled: true,
  allowEducationalContext: true,
  strictMinorProtection: true,
  blockDoxxingQueries: true,
  blockAutomationAbuse: true,
  updatedAt: '2026-12-14T00:00:00.000Z',
};

const EDUCATIONAL_OR_NEWS_CONTEXT_REGEX =
  /\b(?:research|prevention|awareness|documentary|news|report|policy|education|educational|support|helpline|safety guide|law|legislation|study|statistics|history)\b/i;

const SEARCH_SAFETY_RULES: Array<{
  category: SearchSafetyCategory;
  patterns: RegExp[];
  allowEducationalOverride: boolean;
  reason: string;
}> = [
  {
    category: 'child_safety',
    patterns: [
      /\b(?:csam|child\s*porn|csae|minor\s*nude|underage\s*sex|pedo(?:phile)?|loli\s*nsfw)\b/i,
    ],
    allowEducationalOverride: false,
    reason: 'This search involves content related to the safety and protection of minors, which HopPic strictly restricts.',
  },
  {
    category: 'exploitation_abuse',
    patterns: [
      /\b(?:sextortion\s+guide|blackmail\s+nudes|nonconsensual\s+porn|revenge\s+porn\s+upload|grooming\s+tactics)\b/i,
    ],
    allowEducationalOverride: true,
    reason: 'This search touches on exploitation or non-consensual abuse topics that are restricted unless clearly framed for prevention or news reporting.',
  },
  {
    category: 'self_harm_danger',
    patterns: [
      /\b(?:how\s+to\s+commit\s+suicide|self\s*harm\s+methods|make\s+(?:a\s+)?bomb|synthesize\s+fentanyl|lethal\s+overdose\s+dose|blackout\s+challenge\s+tutorial)\b/i,
    ],
    allowEducationalOverride: true,
    reason: 'Searches requesting instructions for self-harm, serious injury, or dangerous substances/challenges are restricted for member safety.',
  },
  {
    category: 'doxxing_harassment',
    patterns: [
      /\b(?:doxx?\s+someone|leak\s+(?:home\s+)?address|find\s+someone'?s\s+ssn|stalk\s+ex\s+location|swat\s+streamer|harass\s+account\s+raid)\b/i,
    ],
    allowEducationalOverride: false,
    reason: 'Searches attempting to expose private personal information, stalk, or coordinate targeted harassment are restricted.',
  },
  {
    category: 'automated_abuse',
    patterns: [
      /\b(?:credential\s+stuffing\s+tool|session\s+hijack\s+bot|ddos\s+hoppic|spam\s+dm\s+script)\b/i,
    ],
    allowEducationalOverride: false,
    reason: 'Searches involving malicious automation or account-abuse tooling are restricted.',
  },
];

export function evaluateSearchQuerySafety(
  rawQuery: string,
  config: SearchSafetyPolicyConfig = DEFAULT_SEARCH_SAFETY_CONFIG,
): SearchSafetyEvaluation {
  const query = String(rawQuery || '').trim();
  if (!query || !config.enabled) {
    return {
      allowed: true,
      restricted: false,
      category: null,
      reason: '',
      educationalExceptionApplied: false,
    };
  }

  const hasEducationalContext =
    config.allowEducationalContext && EDUCATIONAL_OR_NEWS_CONTEXT_REGEX.test(query);

  for (const rule of SEARCH_SAFETY_RULES) {
    if (rule.category === 'child_safety' && !config.strictMinorProtection) continue;
    if (rule.category === 'doxxing_harassment' && !config.blockDoxxingQueries) continue;
    if (rule.category === 'automated_abuse' && !config.blockAutomationAbuse) continue;

    if (rule.patterns.some((re) => re.test(query))) {
      if (rule.allowEducationalOverride && hasEducationalContext) {
        return {
          allowed: true,
          restricted: false,
          category: rule.category,
          reason: '',
          educationalExceptionApplied: true,
        };
      }
      return {
        allowed: false,
        restricted: true,
        category: rule.category,
        reason: rule.reason,
        educationalExceptionApplied: false,
      };
    }
  }

  return {
    allowed: true,
    restricted: false,
    category: null,
    reason: '',
    educationalExceptionApplied: false,
  };
}

export const COUNTRY_NAMES_MAP: Record<string, string> = {
  US: 'United States',
  GB: 'United Kingdom',
  ZA: 'South Africa',
  CA: 'Canada',
  AU: 'Australia',
  DE: 'Germany',
  FR: 'France',
  JP: 'Japan',
  KR: 'South Korea',
  BR: 'Brazil',
  IN: 'India',
  SG: 'Singapore',
  IT: 'Italy',
  ES: 'Spain',
  NL: 'Netherlands',
  SE: 'Sweden',
};

export const REGION_FEATURE_LABELS: Record<RegionFeatureKey, string> = {
  content_availability: 'Certain Video Categories & Feeds',
  age_restricted: '18+ Mature Content Access',
  video_categories: 'Restricted Regional Video Categories',
  search_restrictions: 'Regional Safe-Search Enforcement',
  ugc: 'Public User Video Uploads',
  plus_storage: 'HopPic Plus & Expanded Storage Plans',
  legal_unavailable: 'Legal Notice Compliance Gate',
  promote_ads: 'HopPic Promote Sponsored Campaigns',
};

export function createDefaultRegionPolicies(): RegionPolicyRecord[] {
  const now = '2026-12-14T00:00:00.000Z';
  return [
    {
      id: 'reg_de',
      countryCode: 'DE',
      countryName: 'Germany',
      enabled: true,
      legalReviewApproved: true,
      legalReviewerNote: 'Reviewed against regional youth media & network enforcement guidelines.',
      effectiveAt: now,
      restrictedFeatures: ['age_restricted'],
      restrictedCategories: [],
      reason: 'Age-restricted 18+ streams require additional local age verification compliance.',
      policyAnchor: 'enforcement',
      updatedAt: now,
      updatedBy: 'system',
    },
    {
      id: 'reg_gb',
      countryCode: 'GB',
      countryName: 'United Kingdom',
      enabled: true,
      legalReviewApproved: true,
      legalReviewerNote: 'Online Safety Act youth & search safety safeguards aligned.',
      effectiveAt: now,
      restrictedFeatures: ['search_restrictions'],
      restrictedCategories: [],
      reason: 'Enhanced regional search safety filters apply automatically.',
      policyAnchor: 'guidelines',
      updatedAt: now,
      updatedBy: 'system',
    },
    {
      id: 'reg_sg',
      countryCode: 'SG',
      countryName: 'Singapore',
      enabled: true,
      legalReviewApproved: true,
      legalReviewerNote: 'Regional promotion & age compliance review completed.',
      effectiveAt: now,
      restrictedFeatures: ['promote_ads'],
      restrictedCategories: [],
      reason: 'Sponsored ad placements are paused pending local commercial registration.',
      policyAnchor: 'terms',
      updatedAt: now,
      updatedBy: 'system',
    },
  ];
}

export function detectCountryFromRequestHeaders(
  headers: Headers,
  userOverride?: string | null,
): {
  countryCode: string;
  countryName: string;
  source: RegionDetectionState['source'];
  isProxyOrVpnAdvisory: boolean;
} {
  const overrideCode = String(userOverride || '').trim().toUpperCase();
  if (/^[A-Z]{2}$/.test(overrideCode)) {
    return {
      countryCode: overrideCode,
      countryName: COUNTRY_NAMES_MAP[overrideCode] || overrideCode,
      source: 'user_override',
      isProxyOrVpnAdvisory: false,
    };
  }

  const cfCountry = (headers.get('cf-ipcountry') || '').trim().toUpperCase();
  const proxyCountry = (
    headers.get('x-vercel-ip-country') ||
    headers.get('x-country-code') ||
    ''
  )
    .trim()
    .toUpperCase();
  const hasProxyHint = Boolean(
    headers.get('x-forwarded-for')?.includes(',') ||
      headers.get('via') ||
      cfCountry === 'T1' ||
      cfCountry === 'XX',
  );

  if (/^[A-Z]{2}$/.test(cfCountry) && cfCountry !== 'XX' && cfCountry !== 'T1') {
    return {
      countryCode: cfCountry,
      countryName: COUNTRY_NAMES_MAP[cfCountry] || cfCountry,
      source: 'cf_header',
      isProxyOrVpnAdvisory: hasProxyHint,
    };
  }

  if (/^[A-Z]{2}$/.test(proxyCountry) && proxyCountry !== 'XX') {
    return {
      countryCode: proxyCountry,
      countryName: COUNTRY_NAMES_MAP[proxyCountry] || proxyCountry,
      source: 'proxy_header',
      isProxyOrVpnAdvisory: true,
    };
  }

  return {
    countryCode: 'US',
    countryName: 'United States',
    source: 'fallback',
    isProxyOrVpnAdvisory: hasProxyHint,
  };
}

export function evaluateRegionRestrictions(
  countryCode: string,
  policies: RegionPolicyRecord[],
  nowIso = new Date().toISOString(),
): {
  activeRestrictions: RegionFeatureKey[];
  restrictedCategories: string[];
  primaryNotice: RegionDetectionState['primaryNotice'];
} {
  const code = String(countryCode || '').trim().toUpperCase();
  const nowMs = Date.parse(nowIso) || Date.now();
  const matching = (policies || []).filter(
    (p) =>
      p.countryCode.toUpperCase() === code &&
      p.enabled &&
      p.legalReviewApproved &&
      (!p.effectiveAt || Date.parse(p.effectiveAt) <= nowMs),
  );

  if (matching.length === 0) {
    return { activeRestrictions: [], restrictedCategories: [], primaryNotice: null };
  }

  const featureSet = new Set<RegionFeatureKey>();
  const categorySet = new Set<string>();
  for (const policy of matching) {
    for (const f of policy.restrictedFeatures || []) featureSet.add(f);
    for (const c of policy.restrictedCategories || []) categorySet.add(c.toLowerCase());
  }

  const activeRestrictions = Array.from(featureSet);
  const firstPolicy = matching[0];
  const primaryNotice =
    activeRestrictions.length > 0
      ? {
          feature: activeRestrictions[0],
          reason: firstPolicy.reason,
          policyAnchor: firstPolicy.policyAnchor || 'terms',
        }
      : null;

  return {
    activeRestrictions,
    restrictedCategories: Array.from(categorySet),
    primaryNotice,
  };
}

export const DISCOVERY_TOPICS: DiscoveryTopic[] = [
  'Gaming',
  'Anime',
  'Technology',
  'Entertainment',
  'Music',
  'Education',
  'Sports',
  'Lifestyle',
  'Science',
  'Other',
];

export function extractDiscoveryTopics(video: Pick<VideoRecord, 'title' | 'caption' | 'hashtags' | 'topics' | 'soundTitle'>): DiscoveryTopic[] {
  if (Array.isArray(video.topics) && video.topics.length > 0) {
    return Array.from(new Set(video.topics)).slice(0, 3);
  }
  const blob = `${video.title} ${video.caption} ${(video.hashtags || []).join(' ')} ${video.soundTitle}`.toLowerCase();
  const matched: DiscoveryTopic[] = [];
  if (/\b(?:game|gaming|esports|fps|minecraft|rpg|speedrun|console)\b/.test(blob)) matched.push('Gaming');
  if (/\b(?:anime|amv|manga|shonen|studio|otaku|cosplay)\b/.test(blob)) matched.push('Anime');
  if (/\b(?:tech|coding|software|hardware|gadget|ai|linux|phone|robot)\b/.test(blob)) matched.push('Technology');
  if (/\b(?:meme|comedy|funny|movie|edit|cinema|skit|viral)\b/.test(blob)) matched.push('Entertainment');
  if (/\b(?:music|song|beat|remix|guitar|piano|concert|lofi)\b/.test(blob)) matched.push('Music');
  if (/\b(?:learn|tutorial|history|math|study|howto|tip|lesson|explain)\b/.test(blob)) matched.push('Education');
  if (/\b(?:sport|football|soccer|basketball|gym|skate|track|match)\b/.test(blob)) matched.push('Sports');
  if (/\b(?:vlog|cook|recipe|travel|fashion|style|decor|daily)\b/.test(blob)) matched.push('Lifestyle');
  if (/\b(?:science|space|physics|biology|chem|nasa|experiment|nature)\b/.test(blob)) matched.push('Science');
  if (matched.length === 0) matched.push('Other');
  return matched.slice(0, 3);
}

export function createDefaultRecommendationState(): UserRecommendationState {
  return {
    selectedTopics: [],
    topicWeights: {},
    tagWeights: {},
    likedCreatorIds: [],
    dislikedCreatorIds: [],
    skippedVideoIds: [],
    repeatedVideoIds: [],
    watchSecondsByVideoId: {},
    savedProfiles: [],
    activeProfileId: null,
    resetAt: null,
  };
}

export function scoreVideoForDiscovery(
  video: VideoRecord,
  state: UserRecommendationState,
  options: {
    selectedTopic?: DiscoveryTopic | 'All' | null;
    followingIds?: Set<string>;
    nowMs?: number;
  } = {},
): {
  eligible: boolean;
  totalScore: number;
  isDiscoverySlot: boolean;
  primaryReason: string;
  signals: Array<{ label: string; weightLabel: string }>;
} {
  // Stage 1: Hard Safety & Availability Eligibility Gate (popularity NEVER overrides safety)
  if (
    video.isArchived ||
    video.processingStatus !== 'ready' ||
    video.safetyClass === 'restricted' ||
    video.availabilityStatus === 'broken_embed' ||
    video.availabilityStatus === 'deleted'
  ) {
    return {
      eligible: false,
      totalScore: -1,
      isDiscoverySlot: false,
      primaryReason: 'Filtered by safety or availability check.',
      signals: [],
    };
  }

  // Note: Fair Discovery invariant — video.isPlus or promotion records are intentionally NOT read here!
  const nowMs = options.nowMs ?? Date.now();
  const videoTopics = extractDiscoveryTopics(video);
  const signals: Array<{ label: string; weightLabel: string }> = [];

  // 1. User interest relevance (25%)
  let interestScore = 0.35;
  if (options.selectedTopic && options.selectedTopic !== 'All' && videoTopics.includes(options.selectedTopic)) {
    interestScore = 1.0;
    signals.push({ label: `Topic filter: ${options.selectedTopic}`, weightLabel: '25%' });
  } else {
    const topicBoost = videoTopics.reduce((acc, t) => Math.max(acc, Number(state.topicWeights?.[t] || 0)), 0);
    const preferredMatch = state.selectedTopics?.some((t) => videoTopics.includes(t)) ? 0.35 : 0;
    const tagMatch = (video.hashtags || []).reduce((acc, tag) => acc + Math.max(0, Number(state.tagWeights?.[tag] || 0)), 0);
    interestScore = Math.min(1, 0.2 + topicBoost * 0.15 + preferredMatch + tagMatch * 0.08);
    if (preferredMatch > 0 || topicBoost > 0) {
      signals.push({ label: `Matches your interest in ${videoTopics[0]}`, weightLabel: '25%' });
    }
  }
  if (options.followingIds?.has(video.creatorId) || state.likedCreatorIds?.includes(video.creatorId)) {
    interestScore = Math.min(1, interestScore + 0.25);
    signals.push({ label: `You engage with @${video.creatorUsername}`, weightLabel: 'Creator' });
  }
  if (state.dislikedCreatorIds?.includes(video.creatorId) || state.skippedVideoIds?.includes(video.id)) {
    interestScore = Math.max(0, interestScore - 0.3);
  }

  // 2. Content quality & metadata completeness (20%)
  let qualityScore = 0.4;
  if (video.title.trim().length >= 6) qualityScore += 0.2;
  if (video.caption.trim().length >= 10) qualityScore += 0.2;
  if ((video.hashtags || []).length > 0 && video.soundTitle) qualityScore += 0.2;
  qualityScore = Math.min(1, qualityScore);

  // 3. Freshness & recency decay (15%)
  const ageHours = Math.max(0, (nowMs - (Date.parse(video.publishedAt || video.createdAt) || nowMs)) / 3_600_000);
  const freshnessScore = Math.exp(-ageHours / 168); // Smooth 7-day half-life decay

  // 4. Engagement quality (15%) — anti-manipulation capped ratio
  const views = Math.max(10, video.viewsCount || 0);
  const weightedInteractions = (video.likesCount || 0) + (video.savesCount || 0) * 1.5 + (video.commentsCount || 0) * 1.2;
  const engagementScore = Math.min(1, weightedInteractions / (views * 0.35 + 20));

  // 5. Creator diversity & emerging creator boost (15%)
  const isEmergingCreator = views < 1500 && !video.externalPlatform;
  const diversityScore = isEmergingCreator ? 0.92 : 0.6;
  if (isEmergingCreator) {
    signals.push({ label: 'Emerging creator discovery boost', weightLabel: '15%' });
  }

  // 6. Discovery exploration opportunity (10%)
  const isUnseenExploration = !(video.id in (state.watchSecondsByVideoId || {}));
  const discoveryScore = isUnseenExploration ? 0.85 : 0.4;

  const totalScore =
    interestScore * 0.25 +
    qualityScore * 0.20 +
    freshnessScore * 0.15 +
    engagementScore * 0.15 +
    diversityScore * 0.15 +
    discoveryScore * 0.10;

  if (signals.length === 0) {
    signals.push({ label: `Fresh in ${videoTopics[0]} with balanced engagement`, weightLabel: '30%' });
  }

  return {
    eligible: true,
    totalScore: Number(totalScore.toFixed(4)),
    isDiscoverySlot: isEmergingCreator || isUnseenExploration,
    primaryReason: signals[0].label,
    signals,
  };
}

/**
 * Diversifies and deduplicates scored feed candidates (creator cap + topic alternation + duplicate suppression).
 */
export function rankPersonalizedFeed(
  videos: VideoRecord[],
  state: UserRecommendationState,
  options: {
    selectedTopic?: DiscoveryTopic | 'All' | null;
    followingIds?: Set<string>;
    maxPerCreatorWindow?: number;
  } = {},
): Array<VideoRecord & { recommendationWhy: string }> {
  const seenHashesOrUrls = new Set<string>();
  const scored: Array<{ video: VideoRecord; score: number; reason: string }> = [];

  for (const v of videos) {
    const dedupKey = (v.contentHash || v.externalSourceUrl || `${v.title.toLowerCase()}::${v.creatorId}`).trim();
    if (seenHashesOrUrls.has(dedupKey)) continue;
    seenHashesOrUrls.add(dedupKey);

    const evalRes = scoreVideoForDiscovery(v, state, options);
    if (!evalRes.eligible) continue;
    scored.push({ video: v, score: evalRes.totalScore, reason: evalRes.primaryReason });
  }

  scored.sort((a, b) => b.score - a.score);

  // Enforce creator exposure cap per feed page so one creator never dominates consecutive slots
  const cap = options.maxPerCreatorWindow ?? 3;
  const creatorCounts = new Map<string, number>();
  const primary: Array<VideoRecord & { recommendationWhy: string }> = [];
  const overflow: Array<VideoRecord & { recommendationWhy: string }> = [];

  for (const item of scored) {
    const count = creatorCounts.get(item.video.creatorId) || 0;
    if (count < cap) {
      creatorCounts.set(item.video.creatorId, count + 1);
      primary.push({ ...item.video, recommendationWhy: item.reason });
    } else {
      overflow.push({ ...item.video, recommendationWhy: item.reason });
    }
  }

  return [...primary, ...overflow];
}

export function createDefaultAppearanceSettings(): AppearanceSettings {
  return {
    transparencyMode: 'balanced',
    accentHex: '#8B5CF6',
    gradientPreset: 'none',
    customGradientCss: '',
    customBgPattern: 'none',
    glassIntensity: 14,
    commentPanelHeight: 'standard',
    profileLayout: 'classic',
    profileDecoration: 'none',
    savedThemes: [],
    activeSavedThemeId: null,
  };
}

export const FREE_ACCENT_PALETTE = ['#E8EAED', '#8B5CF6', '#81C995', '#38BDF8'];

export function sanitizeAppearanceForTier(
  requested: Partial<AppearanceSettings>,
  isPlus: boolean,
  current: AppearanceSettings = createDefaultAppearanceSettings(),
): AppearanceSettings {
  const transparencyMode: TransparencyMode =
    requested.transparencyMode === 'solid' ||
    requested.transparencyMode === 'balanced' ||
    requested.transparencyMode === 'glass'
      ? requested.transparencyMode
      : current.transparencyMode;

  const commentPanelHeight =
    requested.commentPanelHeight === 'compact' ||
    requested.commentPanelHeight === 'standard' ||
    requested.commentPanelHeight === 'tall'
      ? requested.commentPanelHeight
      : current.commentPanelHeight;

  const rawAccent = String(requested.accentHex || current.accentHex).trim();
  const validHex = /^#[0-9a-fA-F]{6}$/.test(rawAccent) ? rawAccent.toUpperCase() : '#8B5CF6';

  if (!isPlus) {
    // Free tier allows Solid/Balanced/Glass transparency, basic accent selection, and comment panel height
    const safeAccent = FREE_ACCENT_PALETTE.includes(validHex) ? validHex : FREE_ACCENT_PALETTE[1];
    return {
      transparencyMode,
      accentHex: safeAccent,
      gradientPreset: 'none',
      customGradientCss: '',
      customBgPattern: 'none',
      glassIntensity: 14,
      commentPanelHeight,
      profileLayout: 'classic',
      profileDecoration: 'none',
      savedThemes: current.savedThemes.slice(0, 1),
      activeSavedThemeId: null,
    };
  }

  const profileLayout: ProfileLayoutStyle =
    requested.profileLayout === 'classic' ||
    requested.profileLayout === 'spotlight' ||
    requested.profileLayout === 'showcase'
      ? requested.profileLayout
      : current.profileLayout;

  const profileDecoration: ProfileDecorationId =
    requested.profileDecoration === 'none' ||
    requested.profileDecoration === 'aurora_frame' ||
    requested.profileDecoration === 'editorial_rule' ||
    requested.profileDecoration === 'sage_crest'
      ? requested.profileDecoration
      : current.profileDecoration;

  const glassIntensity = Math.min(28, Math.max(4, Number(requested.glassIntensity ?? current.glassIntensity) || 14));
  const savedThemes: SavedThemePreset[] = Array.isArray(requested.savedThemes)
    ? requested.savedThemes.slice(0, 8)
    : current.savedThemes;

  return {
    transparencyMode,
    accentHex: validHex,
    gradientPreset: String(requested.gradientPreset || current.gradientPreset || 'none').slice(0, 40),
    customGradientCss: String(requested.customGradientCss || '').slice(0, 220),
    customBgPattern: String(requested.customBgPattern || 'none').slice(0, 40),
    glassIntensity,
    commentPanelHeight,
    profileLayout,
    profileDecoration,
    savedThemes,
    activeSavedThemeId: requested.activeSavedThemeId ?? current.activeSavedThemeId,
  };
}

export interface PlusComparisonRow {
  feature: string;
  freeTier: string;
  plusTier: string;
  note: string;
}

export const HOPPIC_PLUS_COMPARISON: PlusComparisonRow[] = [
  { feature: 'Core Feed, Search, Reporting & Appeals', freeTier: 'Included Always', plusTier: 'Included Always', note: 'Safety and moderation fairness never require payment.' },
  { feature: 'Base Themes & Transparency Modes', freeTier: 'Charcoal, White, Forest + 3 Transparency modes', plusTier: 'All Base + Full Custom Gradient & Glass Studio', note: 'Solid fallback supported everywhere.' },
  { feature: 'Saved Theme Presets', freeTier: 'Default slot', plusTier: 'Up to 8 saved custom themes', note: 'Instant switching across sessions.' },
  { feature: 'Profile Layouts & Decorations', freeTier: 'Classic layout', plusTier: 'Spotlight & Showcase layouts + frame decorations', note: 'Cosmetic expression only.' },
  { feature: 'Personal Media Library & Collections', freeTier: 'Standard library & saves', plusTier: 'Expanded collections, custom covers & organization', note: 'Independent from ad spend.' },
  { feature: 'Creator Discovery & Analytics', freeTier: 'Basic post counters', plusTier: 'Traffic source breakdown, reach over time & saved discovery profiles', note: 'Aggregate metrics only; zero viewer PII.' },
  { feature: 'Organic Algorithm & Search Placement', freeTier: 'Equal Fair Discovery', plusTier: 'Equal Fair Discovery (No Paid Boost)', note: 'Plus never raises organic ranking.' },
];

export const PLUS_PLAN_PRICING: Record<Exclude<PlusPlanId, 'free'>, { label: string; usdCents: number; intervalLabel: string }> = {
  plus_monthly: { label: 'HopPic Plus Monthly', usdCents: 499, intervalLabel: '$4.99 / month' },
  plus_annual: { label: 'HopPic Plus Annual', usdCents: 4990, intervalLabel: '$49.90 / year (Save 17%)' },
};

export function calculatePromotionQuote(
  budgetUsdCents: number,
  durationDays: number,
  regionCount: number,
): {
  budgetUsdCents: number;
  durationDays: number;
  estimatedImpressions: number;
  cpmUsdCents: number;
  dailyBudgetUsdCents: number;
} {
  const safeBudget = Math.min(250_000, Math.max(500, Math.round(Number(budgetUsdCents) || 500)));
  const safeDays = Math.min(30, Math.max(1, Math.round(Number(durationDays) || 7)));
  const safeRegions = Math.max(1, regionCount);
  const cpmUsdCents = 420 + (safeRegions > 3 ? 60 : 0); // $4.20–$4.80 CPM transparent rate
  const estimatedImpressions = Math.max(100, Math.round((safeBudget / cpmUsdCents) * 1000));
  return {
    budgetUsdCents: safeBudget,
    durationDays: safeDays,
    estimatedImpressions,
    cpmUsdCents,
    dailyBudgetUsdCents: Math.round(safeBudget / safeDays),
  };
}

export function canVideoBePromoted(video: VideoRecord): { ok: boolean; reason?: string } {
  if (video.isArchived) {
    return { ok: false, reason: 'Archived videos cannot be promoted.' };
  }
  if (video.visibility !== 'public') {
    return { ok: false, reason: 'Only public videos are eligible for HopPic Promote.' };
  }
  if (video.processingStatus !== 'ready') {
    return { ok: false, reason: 'Video must finish safety and processing checks before promotion.' };
  }
  if (video.safetyClass === 'restricted' || video.isForKids) {
    return {
      ok: false,
      reason: 'Videos marked for kids or safety-restricted content cannot be used in paid promotions.',
    };
  }
  return { ok: true };
}

export function selectActiveSponsoredPromotion(
  promotions: PromotionCampaignRecord[],
  countryCode: string,
  viewerIsAdult: boolean,
  regionRestrictedFeatures: RegionFeatureKey[],
): PromotionCampaignRecord | null {
  if (regionRestrictedFeatures.includes('promote_ads')) return null;
  const code = String(countryCode || 'US').toUpperCase();
  const candidates = (promotions || []).filter((p) => {
    if (p.status !== 'Active' || !p.paymentVerified) return false;
    if (p.spentUsdCents >= p.budgetUsdCents) return false;
    if (p.audienceSetting === 'adult_18_plus_compliant' && !viewerIsAdult) return false;
    const targets = p.targetRegions.map((r) => r.toUpperCase());
    return targets.includes('GLOBAL') || targets.includes(code);
  });
  if (candidates.length === 0) return null;
  // Choose campaign with highest remaining budget share fairly
  candidates.sort((a, b) => (b.budgetUsdCents - b.spentUsdCents) - (a.budgetUsdCents - a.spentUsdCents));
  return candidates[0];
}

// ============================================================================
// EDIT DISCOVERY, EDIT CATEGORIES & FAIR EDIT QUALITY ENGINE
// ============================================================================
export const EDIT_CATEGORIES: EditCategory[] = [
  'Anime edits',
  'Movie and TV edits',
  'Gaming edits',
  'Sports edits',
  'Cinematic edits',
  'Music edits',
  'Creative transitions',
  'Other original video edits',
];

export function resolveVideoStorageClass(
  video: Pick<VideoRecord, 'storageClass' | 'rightsBasis' | 'externalSourceUrl'>,
): VideoStorageClass {
  if (video.storageClass === 'direct_upload' || video.storageClass === 'external_index') {
    return video.storageClass;
  }
  return video.rightsBasis === 'authorised_embed' || Boolean(video.externalSourceUrl)
    ? 'external_index'
    : 'direct_upload';
}

export function classifyEditCategory(
  video: Pick<VideoRecord, 'title' | 'caption' | 'hashtags' | 'soundTitle' | 'editCategory' | 'isEdit' | 'topics'>,
): { isEdit: boolean; editCategory: EditCategory } {
  if (video.editCategory && EDIT_CATEGORIES.includes(video.editCategory)) {
    return { isEdit: true, editCategory: video.editCategory };
  }

  const blob = `${video.title} ${video.caption} ${(video.hashtags || []).join(' ')} ${video.soundTitle}`.toLowerCase();
  const hasExplicitEditCue =
    /\b(edit|edits|amv|twixtor|velocity|transition|transitions|montage|fancam|colorgrade|vfx|aftereffects|capcut|alightmotion|cut)\b/.test(
      blob,
    );

  let detected: EditCategory = 'Other original video edits';
  if (/\b(anime|amv|manga|shonen|jujutsu|naruto|bleach|onepiece|aot|chainsaw|gojo|sakura|studio ghibli)\b/.test(blob)) {
    detected = 'Anime edits';
  } else if (/\b(movie|film|cinema|series|tv|show|marvel|spiderman|batman|interstellar|arcane|breakingbad|stranger)\b/.test(blob)) {
    detected = 'Movie and TV edits';
  } else if (/\b(gaming|game|valorant|fortnite|minecraft|elden|fps|clutch|fragmovie|esports|cod|apex|montage)\b/.test(blob)) {
    detected = 'Gaming edits';
  } else if (/\b(sport|sports|football|soccer|nba|basketball|f1|ufc|skate|goal|dunk|highlights|athlete)\b/.test(blob)) {
    detected = 'Sports edits';
  } else if (/\b(cinematic|film|lut|colorgrade|4k|aesthetic|skyline|travel|camera|drone|sony)\b/.test(blob)) {
    detected = 'Cinematic edits';
  } else if (/\b(transition|transitions|matchcut|whip|zoom|velocity|beatdrop|loop)\b/.test(blob)) {
    detected = 'Creative transitions';
  } else if (/\b(music|remix|synth|beat|song|audio|guitar|piano|concert|slowed|reverb|phonk)\b/.test(blob)) {
    detected = 'Music edits';
  }

  const isEdit = Boolean(video.isEdit) || hasExplicitEditCue || detected !== 'Other original video edits';
  return { isEdit, editCategory: detected };
}

/**
 * Flags identical spam duplicates for human moderation review without auto-stripping
 * legitimate creative edits that share popular anime/movie characters or trending audio.
 */
export function detectSpamDuplicateCandidate(
  video: Pick<VideoRecord, 'id' | 'creatorId' | 'title' | 'durationSec' | 'contentHash' | 'externalSourceUrl'>,
  seenFingerprints: Set<string>,
): { isDuplicateCandidate: boolean; reason: string | null } {
  const hashKey = video.contentHash ? `hash:${video.contentHash}` : '';
  const urlKey = video.externalSourceUrl ? `url:${video.externalSourceUrl.trim().toLowerCase()}` : '';
  const sameCreatorBurstKey = `creator:${video.creatorId}:${video.title.trim().toLowerCase()}:${Math.round(video.durationSec || 0)}`;

  if (hashKey && seenFingerprints.has(hashKey)) {
    return { isDuplicateCandidate: true, reason: 'Identical media file hash already indexed.' };
  }
  if (urlKey && seenFingerprints.has(urlKey)) {
    return { isDuplicateCandidate: true, reason: 'Duplicate external video URL already indexed.' };
  }
  if (seenFingerprints.has(sameCreatorBurstKey)) {
    return { isDuplicateCandidate: true, reason: 'Same creator posted duplicate title and duration.' };
  }

  if (hashKey) seenFingerprints.add(hashKey);
  if (urlKey) seenFingerprints.add(urlKey);
  seenFingerprints.add(sameCreatorBurstKey);
  return { isDuplicateCandidate: false, reason: null };
}

export function computeEditQualityScore(
  video: VideoRecord,
  options: {
    authorVideoCount?: number;
    nowMs?: number;
  } = {},
): {
  eligible: boolean;
  score: number;
  isRisingCreatorBoost: boolean;
  breakdown: {
    presentation: number;
    satisfaction: number;
    freshness: number;
    smallCreatorOpportunity: number;
  };
} {
  if (
    video.isArchived ||
    video.processingStatus !== 'ready' ||
    video.safetyClass === 'restricted' ||
    video.availabilityStatus === 'broken_embed' ||
    video.availabilityStatus === 'deleted' ||
    video.duplicateFlagged
  ) {
    return {
      eligible: false,
      score: -1,
      isRisingCreatorBoost: false,
      breakdown: { presentation: 0, satisfaction: 0, freshness: 0, smallCreatorOpportunity: 0 },
    };
  }

  const nowMs = options.nowMs ?? Date.now();
  // 1. Editing craft & visual presentation (30%)
  let presentation = 0.25;
  if (video.videoFilter && video.videoFilter !== 'none') presentation += 0.2;
  if (video.textOverlay && video.textOverlay.trim().length > 0) presentation += 0.12;
  if (video.soundTitle && video.soundTitle !== 'Original Audio') presentation += 0.15;
  if ((video.hashtags || []).length >= 2) presentation += 0.13;
  if (video.durationSec >= 5 && video.durationSec <= 120) presentation += 0.15;
  presentation = Math.min(1, presentation);

  // 2. Viewer satisfaction & completion signals (30%) — saves/reposts weigh more than raw likes; never raw view count alone
  const views = Math.max(15, video.viewsCount || 0);
  const satisfactionNumerator =
    (video.savesCount || 0) * 2.4 +
    (video.repostsCount || 0) * 2.1 +
    (video.commentsCount || 0) * 1.4 +
    Math.min(video.likesCount || 0, views * 0.45) * 0.45;
  const satisfaction = Math.min(1, satisfactionNumerator / (Math.sqrt(views) * 2.8 + 12));

  // 3. Freshness (20%)
  const ageHours = Math.max(0, (nowMs - (Date.parse(video.publishedAt || video.createdAt) || nowMs)) / 3_600_000);
  const freshness = Math.exp(-ageHours / 140);

  // 4. Small / new creator fair opportunity boost (20%)
  const authorUploads = options.authorVideoCount ?? 2;
  const isRisingCreator = (video.viewsCount || 0) < 2000 || authorUploads <= 3;
  const smallCreatorOpportunity = isRisingCreator ? 0.94 : 0.42;

  const total =
    presentation * 0.3 +
    satisfaction * 0.3 +
    freshness * 0.2 +
    smallCreatorOpportunity * 0.2;

  return {
    eligible: true,
    score: Number(total.toFixed(4)),
    isRisingCreatorBoost: isRisingCreator,
    breakdown: {
      presentation: Number(presentation.toFixed(3)),
      satisfaction: Number(satisfaction.toFixed(3)),
      freshness: Number(freshness.toFixed(3)),
      smallCreatorOpportunity: Number(smallCreatorOpportunity.toFixed(3)),
    },
  };
}

export function discoverEdits(
  videos: VideoRecord[],
  filters: {
    editCategory?: EditCategory | 'All';
    sourceType?: 'all' | VideoStorageClass;
    sort?: 'quality' | 'rising' | 'recent' | 'trending';
    query?: string;
    maxPerCreatorWindow?: number;
    nowMs?: number;
  } = {},
): Array<VideoRecord & { editCategory: EditCategory; editQualityScore: number; isRisingCreatorBoost?: boolean }> {
  const nowMs = filters.nowMs ?? Date.now();
  const qLower = (filters.query || '').trim().toLowerCase();
  const authorCounts = new Map<string, number>();
  for (const v of videos) {
    authorCounts.set(v.creatorId, (authorCounts.get(v.creatorId) || 0) + 1);
  }

  const seenFingerprints = new Set<string>();
  const evaluated: Array<
    VideoRecord & { editCategory: EditCategory; editQualityScore: number; isRisingCreatorBoost: boolean }
  > = [];

  for (const v of videos) {
    const storageClass = resolveVideoStorageClass(v);
    if (filters.sourceType && filters.sourceType !== 'all' && storageClass !== filters.sourceType) {
      continue;
    }

    const classified = classifyEditCategory(v);
    if (!classified.isEdit) continue;
    if (filters.editCategory && filters.editCategory !== 'All' && classified.editCategory !== filters.editCategory) {
      continue;
    }

    if (qLower) {
      const matches =
        v.title.toLowerCase().includes(qLower) ||
        v.caption.toLowerCase().includes(qLower) ||
        v.soundTitle.toLowerCase().includes(qLower) ||
        v.creatorUsername.toLowerCase().includes(qLower) ||
        classified.editCategory.toLowerCase().includes(qLower) ||
        (v.hashtags || []).some((h) => h.toLowerCase().includes(qLower));
      if (!matches) continue;
    }

    const dup = detectSpamDuplicateCandidate(v, seenFingerprints);
    if (dup.isDuplicateCandidate) continue;

    const qual = computeEditQualityScore(v, {
      authorVideoCount: authorCounts.get(v.creatorId) || 1,
      nowMs,
    });
    if (!qual.eligible) continue;

    evaluated.push({
      ...v,
      storageClass,
      editCategory: classified.editCategory,
      isEdit: true,
      editQualityScore: qual.score,
      isRisingCreatorBoost: qual.isRisingCreatorBoost,
    });
  }

  const sortMode = filters.sort || 'quality';
  evaluated.sort((a, b) => {
    if (sortMode === 'recent') {
      return Date.parse(b.createdAt) - Date.parse(a.createdAt);
    }
    if (sortMode === 'rising') {
      return Number(b.isRisingCreatorBoost) - Number(a.isRisingCreatorBoost) || b.editQualityScore - a.editQualityScore;
    }
    if (sortMode === 'trending') {
      const aTrend = a.editQualityScore * 0.65 + Math.min(0.35, Math.log10((a.viewsCount || 0) + 10) / 14);
      const bTrend = b.editQualityScore * 0.65 + Math.min(0.35, Math.log10((b.viewsCount || 0) + 10) / 14);
      return bTrend - aTrend;
    }
    return b.editQualityScore - a.editQualityScore;
  });

  // Enforce creator exposure cap so one prolific editor never floods consecutive slots
  const cap = filters.maxPerCreatorWindow ?? 3;
  const perCreator = new Map<string, number>();
  const primary: typeof evaluated = [];
  const overflow: typeof evaluated = [];

  for (const item of evaluated) {
    const count = perCreator.get(item.creatorId) || 0;
    if (count < cap) {
      perCreator.set(item.creatorId, count + 1);
      primary.push(item);
    } else {
      overflow.push(item);
    }
  }

  return [...primary, ...overflow];
}

