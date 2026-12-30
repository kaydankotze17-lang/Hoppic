import React, { useCallback, useEffect, useState } from 'react';
import {
  Bot,
  Check,
  Copy,
  Crown,
  Gift,
  Play,
  Plus,
  Settings,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { apiRequest } from '../lib/api';
import type {
  CommunityBotRecord,
  CommunityGiveawayRecord,
  CommunityGroupRecord,
  GroupRole,
  PrivateAccountDetails,
} from '../shared/types';

interface RoomMember {
  userId: string;
  username: string;
  displayName: string;
  role: GroupRole;
}

interface CommunityHubDrawerProps {
  open: boolean;
  initialTab: 'perks' | 'bots' | 'giveaways' | 'settings';
  group: CommunityGroupRecord;
  members: RoomMember[];
  myRole: GroupRole | null;
  currentUser: PrivateAccountDetails | null;
  onClose: () => void;
  onGroupUpdated: (group: CommunityGroupRecord) => void;
}

const PERK_TIERS = [
  { level: 1, title: 'Level 1 · Starter Hub', perks: 'Custom welcome message, pinned showcase channel & 1 Community Bot.' },
  { level: 2, title: 'Level 2 · Hype Crew', perks: 'Vanity invite code, member giveaways & elevated channel slowmode controls.' },
  { level: 3, title: 'Level 3 · Sapphire Verified', perks: 'Custom server accent color, up to 5 active bots & priority discovery listing.' },
  { level: 5, title: 'Level 5 · Sovereign Server', perks: 'Unlimited giveaways, Studio Voice priority & glowing gold server ring.' },
];

export function CommunityHubDrawer({
  open,
  initialTab,
  group,
  members,
  myRole,
  currentUser,
  onClose,
  onGroupUpdated,
}: CommunityHubDrawerProps) {
  const [tab, setTab] = useState<'perks' | 'bots' | 'giveaways' | 'settings'>(initialTab);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  // Bots state
  const [bots, setBots] = useState<CommunityBotRecord[]>([]);
  const [botName, setBotName] = useState('');
  const [botEmoji, setBotEmoji] = useState('🤖');
  const [botCode, setBotCode] = useState(
    "// Runs when members invoke a trigger\nif (command === 'ping') return 'Pong! Bot is online.';\nif (command === 'welcome') return 'Welcome to the server, {user}!';",
  );
  const [revealedToken, setRevealedToken] = useState<string | null>(null);
  const [copiedToken, setCopiedToken] = useState(false);
  const [runInput, setRunInput] = useState<Record<string, string>>({});
  const [runOutput, setRunOutput] = useState<Record<string, string>>({});

  // Giveaways state
  const [giveaways, setGiveaways] = useState<CommunityGiveawayRecord[]>([]);
  const [gwTitle, setGwTitle] = useState('');
  const [gwPrize, setGwPrize] = useState('');
  const [gwWinners, setGwWinners] = useState('1');
  const [gwHours, setGwHours] = useState('24');

  // Settings & Ownership Transfer
  const [editName, setEditName] = useState(group.name);
  const [editDesc, setEditDesc] = useState(group.description);
  const [editWelcome, setEditWelcome] = useState(group.welcomeMessage || '');
  const [editVanity, setEditVanity] = useState(group.vanityCode || '');
  const [editSlowmode, setEditSlowmode] = useState(String(group.slowmodeSeconds || 0));
  const [editAccent, setEditAccent] = useState(group.accentHex || '#1677ff');
  const [transferTargetId, setTransferTargetId] = useState('');

  const canManage = myRole === 'Owner' || myRole === 'Admin';
  const canMod = canManage || myRole === 'Moderator';
  const isOwner = myRole === 'Owner';

  const loadData = useCallback(async () => {
    try {
      const [bRes, gRes] = await Promise.all([
        apiRequest<{ bots: CommunityBotRecord[] }>(`/api/groups/${encodeURIComponent(group.id)}/bots`),
        apiRequest<{ giveaways: CommunityGiveawayRecord[] }>(`/api/groups/${encodeURIComponent(group.id)}/giveaways`),
      ]);
      setBots(bRes.bots || []);
      setGiveaways(gRes.giveaways || []);
    } catch {
      // ignore non-critical load error
    }
  }, [group.id]);

  useEffect(() => {
    if (open) {
      setTab(initialTab);
      setMsg(null);
      setErr(null);
      setEditName(group.name);
      setEditDesc(group.description);
      setEditWelcome(group.welcomeMessage || '');
      setEditVanity(group.vanityCode || '');
      setEditSlowmode(String(group.slowmodeSeconds || 0));
      setEditAccent(group.accentHex || '#1677ff');
      void loadData();
    }
  }, [open, initialTab, group, loadData]);

  if (!open) return null;

  async function handleCreateBot(e: React.FormEvent) {
    e.preventDefault();
    setErr(null);
    setMsg(null);
    try {
      const res = await apiRequest<{ bot: CommunityBotRecord; revealedToken: string }>(
        `/api/groups/${encodeURIComponent(group.id)}/bots`,
        {
          method: 'POST',
          body: JSON.stringify({
            name: botName.trim(),
            avatarEmoji: botEmoji.trim() || '🤖',
            codeSnippet: botCode,
          }),
        },
      );
      setBots((prev) => [...prev, res.bot]);
      setRevealedToken(res.revealedToken);
      setBotName('');
      setMsg('Bot created! Save the API token shown below — it is shown once.');
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Could not create bot.');
    }
  }

  async function handleRunBot(botId: string) {
    const input = (runInput[botId] || '!ping').trim();
    try {
      const res = await apiRequest<{ output: string; invocationsCount: number }>(
        `/api/groups/${encodeURIComponent(group.id)}/bots/${encodeURIComponent(botId)}/run`,
        { method: 'POST', body: JSON.stringify({ input }) },
      );
      setRunOutput((prev) => ({ ...prev, [botId]: res.output }));
      setBots((prev) => prev.map((b) => (b.id === botId ? { ...b, invocationsCount: res.invocationsCount } : b)));
    } catch {
      setRunOutput((prev) => ({ ...prev, [botId]: 'Bot execution failed.' }));
    }
  }

  async function handleDeleteBot(botId: string) {
    try {
      await apiRequest(`/api/groups/${encodeURIComponent(group.id)}/bots/${encodeURIComponent(botId)}`, {
        method: 'DELETE',
      });
      setBots((prev) => prev.filter((b) => b.id !== botId));
    } catch {
      setErr('Could not remove bot.');
    }
  }

  async function handleCreateGiveaway(e: React.FormEvent) {
    e.preventDefault();
    setErr(null);
    setMsg(null);
    try {
      const res = await apiRequest<{ giveaway: CommunityGiveawayRecord }>(
        `/api/groups/${encodeURIComponent(group.id)}/giveaways`,
        {
          method: 'POST',
          body: JSON.stringify({
            title: gwTitle.trim(),
            prize: gwPrize.trim(),
            winnerCount: Number(gwWinners) || 1,
            durationHours: Number(gwHours) || 24,
          }),
        },
      );
      setGiveaways((prev) => [res.giveaway, ...prev]);
      setGwTitle('');
      setGwPrize('');
      setMsg('Giveaway launched!');
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Could not create giveaway.');
    }
  }

  async function handleEnterGiveaway(gid: string) {
    try {
      const res = await apiRequest<{ giveaway: CommunityGiveawayRecord }>(
        `/api/groups/${encodeURIComponent(group.id)}/giveaways/${encodeURIComponent(gid)}/enter`,
        { method: 'POST' },
      );
      setGiveaways((prev) => prev.map((g) => (g.id === gid ? res.giveaway : g)));
      setMsg('You entered the giveaway!');
    } catch {
      setErr('Could not enter giveaway.');
    }
  }

  async function handleDrawWinner(gid: string) {
    try {
      const res = await apiRequest<{ giveaway: CommunityGiveawayRecord }>(
        `/api/groups/${encodeURIComponent(group.id)}/giveaways/${encodeURIComponent(gid)}/draw`,
        { method: 'POST' },
      );
      setGiveaways((prev) => prev.map((g) => (g.id === gid ? res.giveaway : g)));
      const winnersLabel = (res.giveaway.winnerUsernames || []).map((u) => `@${u}`).join(', ');
      setMsg(winnersLabel ? `Winner selected: ${winnersLabel}!` : 'Winner drawn!');
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Could not draw winner.');
    }
  }

  async function handleSaveSettings(e: React.FormEvent) {
    e.preventDefault();
    setErr(null);
    setMsg(null);
    try {
      const res = await apiRequest<{ group: CommunityGroupRecord }>(
        `/api/groups/${encodeURIComponent(group.id)}/settings`,
        {
          method: 'PATCH',
          body: JSON.stringify({
            name: editName.trim(),
            description: editDesc.trim(),
            welcomeMessage: editWelcome.trim(),
            vanityCode: editVanity.trim(),
            slowmodeSeconds: Number(editSlowmode) || 0,
            accentHex: editAccent,
          }),
        },
      );
      onGroupUpdated(res.group);
      setMsg('Server settings saved!');
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Could not save settings.');
    }
  }

  async function handleTransferOwnership() {
    if (!transferTargetId) return;
    setErr(null);
    setMsg(null);
    try {
      const res = await apiRequest<{ group: CommunityGroupRecord }>(
        `/api/groups/${encodeURIComponent(group.id)}/transfer-ownership`,
        { method: 'POST', body: JSON.stringify({ targetUserId: transferTargetId }) },
      );
      onGroupUpdated(res.group);
      setMsg('Server ownership transferred.');
      setTransferTargetId('');
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Ownership transfer failed.');
    }
  }

  return (
    <div className="hp-backdrop-enter fixed inset-0 z-[110] flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
      <div className="hp-modal-enter flex max-h-[88vh] w-full max-w-2xl flex-col overflow-hidden rounded-3xl border border-[var(--hp-border-strong)] bg-[var(--hp-surface)] text-[var(--hp-text)] shadow-2xl">
        <div className="flex items-center justify-between border-b border-[var(--hp-border)] px-5 py-4">
          <div className="min-w-0">
            <h2 className="truncate text-base font-extrabold">{group.name} · Community Hub</h2>
            <p className="text-[11px] text-[var(--hp-cyan)]">Level {group.level} · {group.hypePoints} Hype</p>
          </div>
          <button type="button" onClick={onClose} className="rounded-full p-1.5 text-[var(--hp-muted)] hover:bg-[var(--hp-surface-2)] hover:text-[var(--hp-text)]">
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex gap-1 overflow-x-auto border-b border-[var(--hp-border)] bg-[var(--hp-bg-deep)] px-4 py-2 text-xs font-bold">
          {(
            [
              { id: 'perks', label: 'Perks', icon: Sparkles },
              { id: 'giveaways', label: 'Giveaways', icon: Gift },
              { id: 'settings', label: 'Settings & Owner', icon: Settings },
            ] as const
          ).map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`inline-flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-1.5 transition ${
                  tab === item.id
                    ? 'bg-[var(--hp-accent)] text-[var(--hp-accent-text)]'
                    : 'text-[var(--hp-muted)] hover:bg-[var(--hp-surface-2)] hover:text-[var(--hp-text)]'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {item.label}
              </button>
            );
          })}
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto p-5 text-xs">
          {msg && <div className="rounded-xl bg-emerald-500/15 px-3 py-2 text-emerald-200">{msg}</div>}
          {err && <div className="rounded-xl bg-rose-500/15 px-3 py-2 text-rose-200">{err}</div>}

          {tab === 'perks' && (
            <div className="space-y-3">
              {PERK_TIERS.map((tier) => {
                const unlocked = group.level >= tier.level;
                return (
                  <div
                    key={tier.level}
                    className={`rounded-2xl border p-4 ${
                      unlocked
                        ? 'border-[var(--hp-cyan)]/45 bg-[var(--hp-surface-2)]'
                        : 'border-[var(--hp-border)] bg-[var(--hp-bg)] opacity-75'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-extrabold text-[var(--hp-text)]">{tier.title}</span>
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase ${
                          unlocked ? 'bg-emerald-500/20 text-emerald-300' : 'bg-[var(--hp-surface)] text-[var(--hp-muted)]'
                        }`}
                      >
                        {unlocked ? 'Unlocked' : `Unlocks Lv.${tier.level}`}
                      </span>
                    </div>
                    <p className="mt-1.5 text-[var(--hp-muted)]">{tier.perks}</p>
                  </div>
                );
              })}
            </div>
          )}

          {tab === 'bots' && (
            <div className="space-y-4">
              {revealedToken && (
                <div className="rounded-xl border border-amber-400/50 bg-amber-500/15 p-3">
                  <p className="font-bold text-amber-200">Bot API Token (copy now — shown once):</p>
                  <div className="mt-2 flex items-center gap-2">
                    <code className="flex-1 truncate rounded bg-black/50 px-2.5 py-1.5 font-mono text-[11px] text-amber-100">
                      {revealedToken}
                    </code>
                    <button
                      type="button"
                      onClick={() => {
                        void navigator.clipboard.writeText(revealedToken);
                        setCopiedToken(true);
                        setTimeout(() => setCopiedToken(false), 1800);
                      }}
                      className="rounded-lg bg-amber-400 px-2.5 py-1.5 font-bold text-black"
                    >
                      {copiedToken ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                    </button>
                  </div>
                </div>
              )}

              {canManage && (
                <form onSubmit={handleCreateBot} className="space-y-2.5 rounded-2xl border border-white/10 bg-[#0b1f38] p-4">
                  <div className="flex items-center gap-1.5 font-extrabold text-white">
                    <Plus className="h-3.5 w-3.5 text-[#00CFFF]" /> Create Community Bot
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    <input
                      value={botName}
                      onChange={(e) => setBotName(e.target.value)}
                      placeholder="Bot name"
                      required
                      className="col-span-2 rounded-lg border border-white/15 bg-black/30 px-3 py-2 text-white outline-none"
                    />
                    <input
                      value={botEmoji}
                      onChange={(e) => setBotEmoji(e.target.value)}
                      placeholder="Emoji (🤖)"
                      className="rounded-lg border border-white/15 bg-black/30 px-3 py-2 text-white outline-none"
                    />
                  </div>
                  <textarea
                    value={botCode}
                    onChange={(e) => setBotCode(e.target.value)}
                    rows={3}
                    className="w-full rounded-lg border border-white/15 bg-black/40 px-3 py-2 font-mono text-[11px] text-[#9EE8FF] outline-none"
                  />
                  <button type="submit" className="rounded-lg bg-[#1677FF] px-4 py-2 font-bold text-white">
                    Create Bot & Generate Token
                  </button>
                </form>
              )}

              <div className="space-y-3">
                {bots.length === 0 ? (
                  <p className="py-6 text-center text-[#75AFFF]">No bots created yet.</p>
                ) : (
                  bots.map((bot) => (
                    <div key={bot.id} className="rounded-2xl border border-white/10 bg-[#0b1f38] p-4 space-y-2.5">
                      <div className="flex items-center justify-between">
                        <div>
                          <span className="font-extrabold text-white">{bot.avatarEmoji} {bot.name}</span>
                          <span className="ml-2 font-mono text-[10px] text-[#75AFFF]">
                            {bot.apiTokenMasked} · {bot.invocationsCount} runs
                          </span>
                        </div>
                        {canManage && (
                          <button type="button" onClick={() => void handleDeleteBot(bot.id)} className="text-rose-400 hover:text-rose-300">
                            <Trash2 className="h-4 w-4" />
                          </button>
                        )}
                      </div>
                      <div className="flex gap-2">
                        <input
                          value={runInput[bot.id] ?? '!ping'}
                          onChange={(e) => setRunInput((p) => ({ ...p, [bot.id]: e.target.value }))}
                          className="flex-1 rounded-lg border border-white/15 bg-black/30 px-3 py-1.5 font-mono text-[11px] text-white outline-none"
                        />
                        <button
                          type="button"
                          onClick={() => void handleRunBot(bot.id)}
                          className="inline-flex items-center gap-1 rounded-lg bg-[#00CFFF] px-3 py-1.5 font-bold text-[#061121]"
                        >
                          <Play className="h-3 w-3" /> Test
                        </button>
                      </div>
                      {runOutput[bot.id] && (
                        <div className="rounded-lg bg-black/40 px-3 py-2 font-mono text-[11px] text-emerald-300">
                          {runOutput[bot.id]}
                        </div>
                      )}
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {tab === 'giveaways' && (
            <div className="space-y-4">
              {canMod && (
                <form onSubmit={handleCreateGiveaway} className="space-y-2.5 rounded-2xl border border-white/10 bg-[#0b1f38] p-4">
                  <div className="font-extrabold text-white">Launch Member Giveaway</div>
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    <input value={gwTitle} onChange={(e) => setGwTitle(e.target.value)} placeholder="Giveaway title" required className="rounded-lg border border-white/15 bg-black/30 px-3 py-2 text-white outline-none" />
                    <input value={gwPrize} onChange={(e) => setGwPrize(e.target.value)} placeholder="Prize (e.g. Custom Role / Decor)" required className="rounded-lg border border-white/15 bg-black/30 px-3 py-2 text-white outline-none" />
                    <input type="number" min={1} max={10} value={gwWinners} onChange={(e) => setGwWinners(e.target.value)} placeholder="Winners count" className="rounded-lg border border-white/15 bg-black/30 px-3 py-2 text-white outline-none" />
                    <input type="number" min={1} max={720} value={gwHours} onChange={(e) => setGwHours(e.target.value)} placeholder="Duration (hours)" className="rounded-lg border border-white/15 bg-black/30 px-3 py-2 text-white outline-none" />
                  </div>
                  <button type="submit" className="rounded-lg bg-[#1677FF] px-4 py-2 font-bold text-white">
                    Create Giveaway
                  </button>
                </form>
              )}

              {giveaways.length === 0 ? (
                <p className="py-6 text-center text-[#75AFFF]">No active giveaways in this server yet.</p>
              ) : (
                giveaways.map((gw) => {
                  const entered = Boolean(currentUser && gw.entrantIds.includes(currentUser.id));
                  return (
                    <div key={gw.id} className="rounded-2xl border border-white/10 bg-[#0b1f38] p-4">
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <div className="font-extrabold text-white">{gw.title}</div>
                          <div className="mt-0.5 text-[#9EE8FF]">Prize: {gw.prize} · {gw.winnerCount} winner{gw.winnerCount === 1 ? '' : 's'}</div>
                          <div className="mt-1 text-[11px] text-[#75AFFF]">{gw.entrantIds.length} entries</div>
                        </div>
                        <span className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase ${gw.status === 'active' ? 'bg-emerald-500/20 text-emerald-300' : 'bg-white/10 text-slate-300'}`}>
                          {gw.status}
                        </span>
                      </div>
                      {gw.winnerUsernames && gw.winnerUsernames.length > 0 && (
                        <div className="mt-3 rounded-lg bg-amber-500/15 px-3 py-2 font-bold text-amber-200">
                          Winner{gw.winnerUsernames.length === 1 ? '' : 's'}: {gw.winnerUsernames.map((u) => `@${u}`).join(', ')}
                        </div>
                      )}
                      {gw.status === 'active' && (
                        <div className="mt-3 flex gap-2">
                          <button
                            type="button"
                            disabled={entered}
                            onClick={() => void handleEnterGiveaway(gw.id)}
                            className="rounded-lg bg-[#00CFFF] px-3.5 py-1.5 font-bold text-[#061121] disabled:opacity-60"
                          >
                            {entered ? 'Entered ✓' : 'Enter Giveaway'}
                          </button>
                          {canMod && (
                            <button
                              type="button"
                              onClick={() => void handleDrawWinner(gw.id)}
                              className="rounded-lg bg-amber-400 px-3.5 py-1.5 font-bold text-[#061121]"
                            >
                              Draw Winner
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          )}

          {tab === 'settings' && (
            <div className="space-y-4">
              {canManage ? (
                <form onSubmit={handleSaveSettings} className="space-y-3 rounded-2xl border border-white/10 bg-[#0b1f38] p-4">
                  <div className="font-extrabold text-white">Server Settings</div>
                  <input value={editName} onChange={(e) => setEditName(e.target.value)} placeholder="Server name" className="w-full rounded-lg border border-white/15 bg-black/30 px-3 py-2 text-white outline-none" />
                  <textarea value={editDesc} onChange={(e) => setEditDesc(e.target.value)} rows={2} placeholder="Description" className="w-full rounded-lg border border-white/15 bg-black/30 px-3 py-2 text-white outline-none" />
                  <input value={editWelcome} onChange={(e) => setEditWelcome(e.target.value)} placeholder="Welcome message for new members" className="w-full rounded-lg border border-white/15 bg-black/30 px-3 py-2 text-white outline-none" />
                  <div className="grid grid-cols-3 gap-2">
                    <input value={editVanity} onChange={(e) => setEditVanity(e.target.value)} placeholder="vanity-code" className="rounded-lg border border-white/15 bg-black/30 px-3 py-2 text-white outline-none" />
                    <input type="number" min={0} max={3600} value={editSlowmode} onChange={(e) => setEditSlowmode(e.target.value)} placeholder="Slowmode (s)" className="rounded-lg border border-white/15 bg-black/30 px-3 py-2 text-white outline-none" />
                    <input type="color" value={editAccent} onChange={(e) => setEditAccent(e.target.value)} className="h-9 w-full cursor-pointer rounded-lg border border-white/15 bg-black/30" />
                  </div>
                  <button type="submit" className="rounded-lg bg-[#1677FF] px-4 py-2 font-bold text-white">
                    Save Server Settings
                  </button>
                </form>
              ) : (
                <p className="rounded-xl bg-white/5 p-4 text-[#75AFFF]">Only the Server Owner and Admins can edit settings.</p>
              )}

              {isOwner && (
                <div className="space-y-3 rounded-2xl border border-amber-400/35 bg-amber-500/10 p-4">
                  <div className="flex items-center gap-1.5 font-extrabold text-amber-200">
                    <Crown className="h-4 w-4" /> Transfer Server Ownership
                  </div>
                  <p className="text-[11px] text-amber-100/80">
                    Promote another member to Owner. You will become an Admin immediately.
                  </p>
                  <div className="flex gap-2">
                    <select
                      value={transferTargetId}
                      onChange={(e) => setTransferTargetId(e.target.value)}
                      className="flex-1 rounded-lg border border-white/15 bg-[#061121] px-3 py-2 text-white outline-none"
                    >
                      <option value="">Select member…</option>
                      {members
                        .filter((m) => m.userId !== currentUser?.id)
                        .map((m) => (
                          <option key={m.userId} value={m.userId}>
                            {m.displayName} (@{m.username}) — {m.role}
                          </option>
                        ))}
                    </select>
                    <button
                      type="button"
                      disabled={!transferTargetId}
                      onClick={() => void handleTransferOwnership()}
                      className="rounded-lg bg-amber-400 px-4 py-2 font-bold text-[#061121] disabled:opacity-45"
                    >
                      Transfer
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
