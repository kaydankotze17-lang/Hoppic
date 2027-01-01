/**
 * @file src/shared/communityCommands.ts
 * @description Community slash commands (/roll, /shrug, /poll, /code, etc.),
 * categorized granular role permission catalog (including Send Voice Messages,
 * Markdown, Video Embeds, Screen Share, Audit Log), and permission evaluation helper.
 */

import type {
  CommunityCustomRole,
  CommunityRolePermission,
  GroupRole,
} from './types';

export interface PermissionMeta {
  id: CommunityRolePermission;
  category: 'Text & Media' | 'Voice & Screen' | 'Moderation' | 'Community' | 'Administration';
  label: string;
  desc: string;
  defaultForMember?: boolean;
}

export const COMMUNITY_PERMISSION_CATALOG: PermissionMeta[] = [
  // Text & Media
  { id: 'send_messages', category: 'Text & Media', label: 'Send Messages', desc: 'Post messages inside text channels', defaultForMember: true },
  { id: 'send_voice_messages', category: 'Text & Media', label: 'Send Voice Messages', desc: 'Record and send inline audio voice notes', defaultForMember: true },
  { id: 'use_markdown', category: 'Text & Media', label: 'Use Markdown & Code Blocks', desc: 'Format text with headings, bold, spoilers, and code blocks', defaultForMember: true },
  { id: 'embed_videos', category: 'Text & Media', label: 'Share Video Cards', desc: 'Embed playable HopPic videos directly in chat', defaultForMember: true },
  { id: 'attach_files', category: 'Text & Media', label: 'Attach Images & Media', desc: 'Share photos, GIFs, and clips in channels', defaultForMember: true },
  { id: 'create_polls', category: 'Text & Media', label: 'Create Polls', desc: 'Launch quick interactive polls with /poll', defaultForMember: true },
  { id: 'mention_everyone', category: 'Text & Media', label: 'Mention @everyone & @here', desc: 'Notify all members inside a channel' },
  { id: 'pin_messages', category: 'Text & Media', label: 'Pin Messages', desc: 'Pin or unpin important channel messages' },
  // Voice & Screen
  { id: 'speak_in_voice', category: 'Voice & Screen', label: 'Speak in Voice', desc: 'Unmute and talk inside community voice rooms', defaultForMember: true },
  { id: 'share_screen', category: 'Voice & Screen', label: 'Share Screen (App)', desc: 'Broadcast screen inside VC from the HopPic App', defaultForMember: true },
  { id: 'mute_voice_members', category: 'Voice & Screen', label: 'Server-Mute in Voice', desc: 'Mute disruptive speakers inside voice rooms' },
  // Moderation
  { id: 'manage_messages', category: 'Moderation', label: 'Delete Messages', desc: 'Remove any message across channels' },
  { id: 'mute_members', category: 'Moderation', label: 'Timeout / Mute Members', desc: 'Temporarily silence members from chatting' },
  { id: 'kick_members', category: 'Moderation', label: 'Kick Members', desc: 'Remove members from the community' },
  { id: 'ban_members', category: 'Moderation', label: 'Ban Members', desc: 'Permanently block users from rejoining' },
  { id: 'bypass_automod', category: 'Moderation', label: 'Bypass Slowmode & AutoMod', desc: 'Post without channel cooldown limits' },
  // Community
  { id: 'create_events', category: 'Community', label: 'Create Events', desc: 'Schedule community watch parties & live events' },
  { id: 'manage_giveaways', category: 'Community', label: 'Manage Giveaways', desc: 'Start and draw winners for giveaways' },
  { id: 'manage_slowmode', category: 'Community', label: 'Configure Slowmode', desc: 'Adjust per-channel message cooldowns' },
  // Administration
  { id: 'manage_channels', category: 'Administration', label: 'Manage Channels', desc: 'Create, edit, and delete text or voice channels' },
  { id: 'manage_roles', category: 'Administration', label: 'Manage Roles', desc: 'Create custom roles and edit role permissions' },
  { id: 'manage_server', category: 'Administration', label: 'Manage Community', desc: 'Edit name, rules, banner, discovery & settings' },
  { id: 'view_audit_log', category: 'Administration', label: 'View Audit Log', desc: 'Inspect moderation and role change history' },
  { id: 'manage_webhooks', category: 'Administration', label: 'Manage Bots & Webhooks', desc: 'Configure automated bots and channel webhooks' },
];

export const ALL_VALID_ROLE_PERMISSIONS = new Set<string>(
  COMMUNITY_PERMISSION_CATALOG.map((p) => p.id),
);

export const DEFAULT_MEMBER_PERMISSIONS: CommunityRolePermission[] = COMMUNITY_PERMISSION_CATALOG
  .filter((p) => p.defaultForMember)
  .map((p) => p.id);

/**
 * Evaluate whether a community member has a specific permission.
 * - Owners & Admins always have full permission.
 * - Moderators have moderation defaults plus custom role permissions.
 * - If the member has assigned custom roles, a permission is ALLOWED if ANY of those
 *   custom roles explicitly includes it (so turning OFF `send_voice_messages` on a member's
 *   role(s) genuinely disables voice messages for them!).
 * - Members with NO custom roles fall back to the default member permissions.
 */
export function evaluateMemberPermission(
  baseRole: GroupRole,
  customRoles: CommunityCustomRole[] | undefined,
  memberCustomRoleIds: string[] | undefined,
  perm: CommunityRolePermission,
): boolean {
  if (baseRole === 'Owner' || baseRole === 'Admin') return true;

  const assigned = (customRoles || []).filter((r) => (memberCustomRoleIds || []).includes(r.id));
  if (assigned.length > 0) {
    return assigned.some((r) => r.permissions.includes(perm));
  }

  if (baseRole === 'Moderator') {
    const modDefaults: CommunityRolePermission[] = [
      ...DEFAULT_MEMBER_PERMISSIONS,
      'manage_messages',
      'pin_messages',
      'mute_members',
      'mute_voice_members',
      'kick_members',
      'create_events',
      'manage_slowmode',
      'view_audit_log',
    ];
    return modDefaults.includes(perm);
  }

  if (baseRole === 'Helper') {
    return [...DEFAULT_MEMBER_PERMISSIONS, 'pin_messages', 'create_events'].includes(perm);
  }

  return DEFAULT_MEMBER_PERMISSIONS.includes(perm);
}

export interface SlashCommandDef {
  name: string;
  usage: string;
  description: string;
}

export const COMMUNITY_SLASH_COMMANDS: SlashCommandDef[] = [
  { name: 'help', usage: '/help', description: 'List available commands & markdown tips' },
  { name: 'shrug', usage: '/shrug [text]', description: 'Append ¯\\_(ツ)_/¯ to your message' },
  { name: 'tableflip', usage: '/tableflip [text]', description: 'Flip a table (╯°□°)╯︵ ┻━┻' },
  { name: 'unflip', usage: '/unflip', description: 'Put the table back ┬─┬ノ( º _ ºノ)' },
  { name: 'lenny', usage: '/lenny', description: 'Send ( ͡° ͜ʖ ͡°)' },
  { name: 'roll', usage: '/roll [max]', description: 'Roll a random die (default d100)' },
  { name: 'flip', usage: '/flip', description: 'Flip a coin (Heads or Tails)' },
  { name: '8ball', usage: '/8ball <question>', description: 'Ask the magic 8-ball' },
  { name: 'me', usage: '/me <action>', description: 'Send an italicized action message' },
  { name: 'code', usage: '/code <lang> <code>', description: 'Format text as a fenced code block' },
  { name: 'poll', usage: '/poll Question | Option A | Option B', description: 'Create an interactive channel poll' },
  { name: 'time', usage: '/time', description: 'Share the current UTC timestamp' },
];

export type SlashExecutionResult =
  | { kind: 'none' }
  | { kind: 'text'; body: string }
  | { kind: 'local_notice'; text: string }
  | { kind: 'poll'; question: string; options: string[] };

const EIGHT_BALL_ANSWERS = [
  'It is certain.',
  'Without a doubt.',
  'Signs point to yes.',
  'Ask again later.',
  'Better not tell you now.',
  'My sources say no.',
  'Outlook not so good.',
  'Absolutely!',
];

export function executeSlashCommand(rawInput: string, rng: () => number = Math.random): SlashExecutionResult {
  const trimmed = (rawInput || '').trim();
  if (!trimmed.startsWith('/')) return { kind: 'none' };

  const spaceIdx = trimmed.indexOf(' ');
  const cmd = (spaceIdx === -1 ? trimmed.slice(1) : trimmed.slice(1, spaceIdx)).toLowerCase();
  const args = spaceIdx === -1 ? '' : trimmed.slice(spaceIdx + 1).trim();

  switch (cmd) {
    case 'help':
      return {
        kind: 'local_notice',
        text: '**Commands**: `/shrug`, `/tableflip`, `/unflip`, `/lenny`, `/roll [max]`, `/flip`, `/8ball <q>`, `/me <action>`, `/code <lang> <snippet>`, `/poll Q | A | B`, `/time`\n**Markdown**: `# Title`, `**bold**`, `*italic*`, `~~strike~~`, `||spoiler||`, `` `code` ``, ```` ```py ... ``` ````',
      };
    case 'shrug':
      return { kind: 'text', body: args ? `${args} ¯\\_(ツ)_/¯` : '¯\\_(ツ)_/¯' };
    case 'tableflip':
      return { kind: 'text', body: args ? `${args} (╯°□°)╯︵ ┻━┻` : '(╯°□°)╯︵ ┻━┻' };
    case 'unflip':
      return { kind: 'text', body: '┬─┬ノ( º _ ºノ)' };
    case 'lenny':
      return { kind: 'text', body: '( ͡° ͜ʖ ͡°)' };
    case 'roll': {
      const parsedMax = Number.parseInt(args, 10);
      const max = Number.isFinite(parsedMax) && parsedMax >= 2 ? Math.min(10000, parsedMax) : 100;
      const rolled = Math.floor(rng() * max) + 1;
      return { kind: 'text', body: `🎲 Rolled **${rolled}** (1–${max})` };
    }
    case 'flip':
      return { kind: 'text', body: rng() < 0.5 ? '🪙 **Heads!**' : '🪙 **Tails!**' };
    case '8ball': {
      const answer = EIGHT_BALL_ANSWERS[Math.floor(rng() * EIGHT_BALL_ANSWERS.length) % EIGHT_BALL_ANSWERS.length];
      return {
        kind: 'text',
        body: args ? `🎱 *${args}*\n> **${answer}**` : `🎱 **${answer}**`,
      };
    }
    case 'me':
      return args ? { kind: 'text', body: `*${args}*` } : { kind: 'local_notice', text: 'Usage: `/me <action>`' };
    case 'code': {
      const firstSpace = args.indexOf(' ');
      if (firstSpace === -1) {
        return { kind: 'text', body: `\`\`\`\n${args || 'hello'}\n\`\`\`` };
      }
      const lang = args.slice(0, firstSpace).replace(/[^A-Za-z0-9_+-]/g, '');
      const snippet = args.slice(firstSpace + 1);
      return { kind: 'text', body: `\`\`\`${lang}\n${snippet}\n\`\`\`` };
    }
    case 'poll': {
      const parts = args.split('|').map((p) => p.trim()).filter(Boolean);
      if (parts.length < 3) {
        return {
          kind: 'local_notice',
          text: 'Usage: `/poll Question | Option 1 | Option 2` (up to 6 options)',
        };
      }
      return {
        kind: 'poll',
        question: parts[0].slice(0, 140),
        options: parts.slice(1, 7).map((opt) => opt.slice(0, 60)),
      };
    }
    case 'time':
      return { kind: 'text', body: `🕒 Current time (UTC): **${new Date().toISOString().replace('T', ' ').slice(0, 19)} UTC**` };
    default:
      return { kind: 'none' };
  }
}
