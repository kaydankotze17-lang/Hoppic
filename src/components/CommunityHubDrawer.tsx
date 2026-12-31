import React, { useCallback, useEffect, useState } from 'react';
import {
  Check,
  Compass,
  Crown,
  Gift,
  Globe,
  Image as ImageIcon,
  Lock,
  Plus,
  Settings,
  Shield,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { apiRequest } from '../lib/api';
import {
  calculateCommunityPerkLevel,
  COMMUNITY_PERK_TIERS,
  formatStorageBytes,
  hasCommunityPerk,
} from '../shared/communityPerks';
import type {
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

type HubSection = 'overview' | 'branding' | 'perks' | 'discovery' | 'safety' | 'giveaways' | 'ownership';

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

function mapInitialTab(tab: CommunityHubDrawerProps['initialTab']): HubSection {
  if (tab === 'perks') return 'perks';
  if (tab === 'giveaways') return 'giveaways';
  return 'overview';
}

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
  const [section, setSection] = useState<HubSection>(() => mapInitialTab(initialTab));
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  // Giveaways
  const [giveaways, setGiveaways] = useState<CommunityGiveawayRecord[]>([]);
  const [gwTitle, setGwTitle] = useState('');
  const [gwPrize, setGwPrize] = useState('');
  const [gwWinners, setGwWinners] = useState('1');
  const [gwHours, setGwHours] = useState('24');

  // Settings fields
  const [editName, setEditName] = useState(group.name);
  const [editDesc, setEditDesc] = useState(group.description);
  const [editWelcome, setEditWelcome] = useState(group.welcomeMessage || '');
  const [editRulesText, setEditRulesText] = useState((group.rules || []).join('\n'));
  const [editCoverUrl, setEditCoverUrl] = useState(group.coverUrl || '');
  const [editBannerUrl, setEditBannerUrl] = useState(group.bannerUrl || '');
  const [editVanity, setEditVanity] = useState(group.vanityCode || '');
  const [editDiscoverable, setEditDiscoverable] = useState(Boolean(group.discoverable));
  const [editSlowmode, setEditSlowmode] = useState(String(group.slowmodeSeconds || 0));
  const [editVerification, setEditVerification] = useState<'none' | 'low' | 'medium' | 'high'>(
    group.verificationLevel || 'none',
  );
  const [editAccent, setEditAccent] = useState(group.accentHex || '#1677ff');
  const [transferTargetId, setTransferTargetId] = useState('');

  const canManage = myRole === 'Owner' || myRole === 'Admin';
  const isOwner = myRole === 'Owner';

  const memberCount = Math.max(group.memberCount || 0, members.length);
  const perks = calculateCommunityPerkLevel({
    memberCount,
    createdAt: group.createdAt || null,
  });

  const canAnimatedIcon = hasCommunityPerk(perks, 'animated_icon');
  const canAnimatedBanner = hasCommunityPerk(perks, 'animated_banner');
  const canCustomWelcome = hasCommunityPerk(perks, 'custom_welcome');
  const canCustomAccent = hasCommunityPerk(perks, 'custom_accent');
  const canVanity = hasCommunityPerk(perks, 'vanity_link');
  const canDiscover = hasCommunityPerk(perks, 'discoverable');
  const canGiveaways = hasCommunityPerk(perks, 'giveaways');

  const loadGiveaways = useCallback(async () => {
    try {
      const gRes = await apiRequest<{ giveaways: CommunityGiveawayRecord[] }>(
        `/api/groups/${encodeURIComponent(group.id)}/giveaways`,
      );
      setGiveaways(gRes.giveaways || []);
    } catch {
      // non-critical
    }
  }, [group.id]);

  useEffect(() => {
    if (!open) return;
    setSection(mapInitialTab(initialTab));
    setMsg(null);
    setErr(null);
    setEditName(group.name);
    setEditDesc(group.description);
    setEditWelcome(group.welcomeMessage || '');
    setEditRulesText((group.rules || []).join('\n'));
    setEditCoverUrl(group.coverUrl || '');
    setEditBannerUrl(group.bannerUrl || '');
    setEditVanity(group.vanityCode || '');
    setEditDiscoverable(Boolean(group.discoverable));
    setEditSlowmode(String(group.slowmodeSeconds || 0));
    setEditVerification(group.verificationLevel || 'none');
    setEditAccent(group.accentHex || '#1677ff');
    void loadGiveaways();
  }, [open, initialTab, group, loadGiveaways]);

  if (!open) return null;

  const navItems: Array<{ id: HubSection; label: string; icon: React.ReactNode }> = [
    { id: 'overview', label: 'Overview', icon: <Settings className="h-4 w-4" /> },
    { id: 'branding', label: 'Branding', icon: <ImageIcon className="h-4 w-4" /> },
    { id: 'perks', label: 'Levels & Perks', icon: <Sparkles className="h-4 w-4" /> },
    { id: 'discovery', label: 'Vanity & Explore', icon: <Compass className="h-4 w-4" /> },
    { id: 'safety', label: 'Safety', icon: <Shield className="h-4 w-4" /> },
    { id: 'giveaways', label: 'Giveaways', icon: <Gift className="h-4 w-4" /> },
    ...(isOwner ? [{ id: 'ownership' as const, label: 'Ownership', icon: <Crown className="h-4 w-4" /> }] : []),
  ];

  async function savePatch(payload: Record<string, unknown>, successText: string) {
    setErr(null);
    setMsg(null);
    setSaving(true);
    try {
      const res = await apiRequest<{ group: CommunityGroupRecord }>(
        `/api/groups/${encodeURIComponent(group.id)}/settings`,
        {
          method: 'PATCH',
          body: JSON.stringify(payload),
        },
      );
      onGroupUpdated(res.group);
      setMsg(successText);
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Unable to save settings.');
    } finally {
      setSaving(false);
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
            title: gwTitle,
            prize: gwPrize,
            winnerCount: Number(gwWinners) || 1,
            durationHours: Number(gwHours) || 24,
          }),
        },
      );
      setGiveaways((prev) => [res.giveaway, ...prev]);
      setGwTitle('');
      setGwPrize('');
      setMsg('Giveaway started.');
    } catch (e2) {
      setErr(e2 instanceof Error ? e2.message : 'Unable to start giveaway.');
    }
  }

  async function handleEnterGiveaway(gwId: string) {
    setErr(null);
    try {
      const res = await apiRequest<{ giveaway: CommunityGiveawayRecord }>(
        `/api/groups/${encodeURIComponent(group.id)}/giveaways/${encodeURIComponent(gwId)}/enter`,
        { method: 'POST' },
      );
      setGiveaways((prev) => prev.map((g) => (g.id === gwId ? res.giveaway : g)));
      setMsg('Entered giveaway.');
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Unable to enter giveaway.');
    }
  }

  async function handleEndGiveaway(gwId: string) {
    setErr(null);
    try {
      const res = await apiRequest<{ giveaway: CommunityGiveawayRecord }>(
        `/api/groups/${encodeURIComponent(group.id)}/giveaways/${encodeURIComponent(gwId)}/end`,
        { method: 'POST' },
      );
      setGiveaways((prev) => prev.map((g) => (g.id === gwId ? res.giveaway : g)));
      setMsg('Giveaway ended and winners picked.');
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Unable to end giveaway.');
    }
  }

  async function handleTransferOwnership() {
    if (!transferTargetId) return;
    setErr(null);
    setMsg(null);
    setSaving(true);
    try {
      await apiRequest(`/api/groups/${encodeURIComponent(group.id)}/transfer-ownership`, {
        method: 'POST',
        body: JSON.stringify({ targetUserId: transferTargetId }),
      });
      setMsg('Ownership transferred.');
      setTransferTargetId('');
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Ownership transfer failed.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-[100] flex items-end justify-center bg-black/65 backdrop-blur-xs sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Community settings"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="hp-sheet-up flex h-[92dvh] w-full max-w-4xl flex-col overflow-hidden rounded-t-2xl border border-[var(--hp-border)] bg-[var(--hp-bg)] text-[var(--hp-text)] shadow-2xl sm:h-[82vh] sm:rounded-2xl">
        {/* Clean Header */}
        <div className="flex shrink-0 items-center justify-between gap-3 border-b border-[var(--hp-border)] bg-[var(--hp-surface)] px-4 py-3 sm:px-5">
          <div className="min-w-0">
            <h2 className="truncate text-sm font-semibold sm:text-base">{group.name}</h2>
            <p className="text-[11px] text-[var(--hp-muted)]">
              Level {perks.level} · {perks.tier.name} · {memberCount.toLocaleString()} member{memberCount === 1 ? '' : 's'} · {perks.ageWeeks}w old
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close community settings"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[var(--hp-border)] text-[var(--hp-muted)] transition hover:bg-[var(--hp-surface-2)] hover:text-[var(--hp-text)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body: Mobile tabs + Desktop sidebar */}
        <div className="flex min-h-0 flex-1 flex-col sm:flex-row">
          <nav
            aria-label="Settings sections"
            className="hp-scrollbar-thin flex shrink-0 gap-1 overflow-x-auto border-b border-[var(--hp-border)] bg-[var(--hp-surface)] px-2.5 py-2 sm:w-52 sm:flex-col sm:overflow-y-auto sm:border-r sm:border-b-0 sm:p-3"
          >
            {navItems.map((item) => {
              const active = section === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setSection(item.id);
                    setMsg(null);
                    setErr(null);
                  }}
                  className={`flex shrink-0 items-center gap-2.5 rounded-lg px-3 py-2 text-left text-xs font-medium transition ${
                    active
                      ? 'bg-[var(--hp-surface-2)] text-[var(--hp-text)]'
                      : 'text-[var(--hp-muted)] hover:bg-[var(--hp-surface-2)]/60 hover:text-[var(--hp-text)]'
                  }`}
                >
                  <span className={active ? 'text-[var(--hp-text)]' : 'text-[var(--hp-muted)]'}>
                    {item.icon}
                  </span>
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>

          {/* Main Content Pane */}
          <div className="hp-scrollbar-thin min-h-0 flex-1 overflow-y-auto p-4 sm:p-6">
            {msg && (
              <div className="mb-4 flex items-center gap-2 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-300">
                <Check className="h-3.5 w-3.5 shrink-0" />
                <span>{msg}</span>
              </div>
            )}
            {err && (
              <div className="mb-4 rounded-lg border border-[var(--hp-danger-border)] bg-[var(--hp-danger-bg)] px-3 py-2 text-xs text-[var(--hp-danger-text)]">
                {err}
              </div>
            )}

            {section === 'overview' && (
              <div className="space-y-5">
                <div>
                  <h3 className="text-sm font-semibold">Overview</h3>
                  <p className="mt-0.5 text-xs text-[var(--hp-muted)]">
                    Basic identity, description, and welcome message shown to new members.
                  </p>
                </div>

                <div className="space-y-4">
                  <div>
                    <label className="block text-xs font-medium text-[var(--hp-muted)]">Community name</label>
                    <input
                      type="text"
                      value={editName}
                      disabled={!canManage}
                      maxLength={60}
                      onChange={(e) => setEditName(e.target.value)}
                      className="mt-1.5 w-full rounded-lg border border-[var(--hp-border)] bg-[var(--hp-surface)] px-3 py-2.5 text-sm outline-none focus:border-[var(--hp-border-strong)] disabled:opacity-60"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[var(--hp-muted)]">Description</label>
                    <textarea
                      rows={3}
                      value={editDesc}
                      disabled={!canManage}
                      maxLength={280}
                      onChange={(e) => setEditDesc(e.target.value)}
                      className="mt-1.5 w-full rounded-lg border border-[var(--hp-border)] bg-[var(--hp-surface)] px-3 py-2.5 text-sm outline-none focus:border-[var(--hp-border-strong)] disabled:opacity-60"
                    />
                  </div>
                  <div>
                    <div className="flex items-center justify-between">
                      <label className="block text-xs font-medium text-[var(--hp-muted)]">Welcome message</label>
                      {!canCustomWelcome && (
                        <span className="inline-flex items-center gap-1 text-[11px] text-[var(--hp-muted)]">
                          <Lock className="h-3 w-3" /> Level 1 (10+ members)
                        </span>
                      )}
                    </div>
                    <input
                      type="text"
                      value={editWelcome}
                      disabled={!canManage || !canCustomWelcome}
                      maxLength={240}
                      placeholder={canCustomWelcome ? 'Welcome to the community.' : 'Unlocks at 10 members'}
                      onChange={(e) => setEditWelcome(e.target.value)}
                      className="mt-1.5 w-full rounded-lg border border-[var(--hp-border)] bg-[var(--hp-surface)] px-3 py-2.5 text-sm outline-none focus:border-[var(--hp-border-strong)] disabled:opacity-50"
                    />
                  </div>
                </div>

                {canManage && (
                  <div className="flex justify-end border-t border-[var(--hp-border)] pt-4">
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() =>
                        void savePatch(
                          {
                            name: editName,
                            description: editDesc,
                            ...(canCustomWelcome ? { welcomeMessage: editWelcome } : {}),
                          },
                          'Overview saved.',
                        )
                      }
                      className="rounded-lg bg-[var(--hp-text)] px-4 py-2 text-xs font-semibold text-[var(--hp-bg)] transition hover:opacity-90 disabled:opacity-50"
                    >
                      {saving ? 'Saving...' : 'Save changes'}
                    </button>
                  </div>
                )}
              </div>
            )}

            {section === 'branding' && (
              <div className="space-y-5">
                <div>
                  <h3 className="text-sm font-semibold">Branding & Media</h3>
                  <p className="mt-0.5 text-xs text-[var(--hp-muted)]">
                    Configure your icon, banner, and accent color. Animated assets unlock as your community grows.
                  </p>
                </div>

                <div className="space-y-4">
                  <div className="rounded-xl border border-[var(--hp-border)] bg-[var(--hp-surface)] p-4">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold">Community icon</span>
                      <span className="text-[11px] text-[var(--hp-muted)]">
                        {canAnimatedIcon ? 'Static or animated GIF unlocked' : 'Animated GIF unlocks at Level 1 (10+ members)'}
                      </span>
                    </div>
                    <input
                      type="url"
                      value={editCoverUrl}
                      disabled={!canManage}
                      onChange={(e) => setEditCoverUrl(e.target.value)}
                      placeholder="https://... (PNG, JPG, or GIF at Level 1+)"
                      className="mt-2 w-full rounded-lg border border-[var(--hp-border)] bg-[var(--hp-bg)] px-3 py-2 text-xs outline-none focus:border-[var(--hp-border-strong)] disabled:opacity-60"
                    />
                  </div>

                  <div className="rounded-xl border border-[var(--hp-border)] bg-[var(--hp-surface)] p-4">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold">Community banner</span>
                      <span className="text-[11px] text-[var(--hp-muted)]">
                        {canAnimatedBanner
                          ? 'Static or animated GIF unlocked'
                          : 'Animated GIF unlocks at Level 2 (100+ members, 1+ week)'}
                      </span>
                    </div>
                    <input
                      type="url"
                      value={editBannerUrl}
                      disabled={!canManage}
                      onChange={(e) => setEditBannerUrl(e.target.value)}
                      placeholder="https://... (PNG, JPG, or GIF at Level 2+)"
                      className="mt-2 w-full rounded-lg border border-[var(--hp-border)] bg-[var(--hp-bg)] px-3 py-2 text-xs outline-none focus:border-[var(--hp-border-strong)] disabled:opacity-60"
                    />
                  </div>

                  <div className="rounded-xl border border-[var(--hp-border)] bg-[var(--hp-surface)] p-4">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold">Accent color</span>
                      {!canCustomAccent && (
                        <span className="inline-flex items-center gap-1 text-[11px] text-[var(--hp-muted)]">
                          <Lock className="h-3 w-3" /> Level 3 (500+ members, 4+ weeks)
                        </span>
                      )}
                    </div>
                    <div className="mt-2 flex items-center gap-3">
                      <input
                        type="color"
                        value={editAccent}
                        disabled={!canManage || !canCustomAccent}
                        onChange={(e) => setEditAccent(e.target.value)}
                        className="h-9 w-12 cursor-pointer rounded-md border border-[var(--hp-border)] bg-transparent disabled:opacity-50"
                      />
                      <span className="font-mono text-xs text-[var(--hp-muted)]">{editAccent}</span>
                    </div>
                  </div>
                </div>

                {canManage && (
                  <div className="flex justify-end border-t border-[var(--hp-border)] pt-4">
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() =>
                        void savePatch(
                          {
                            coverUrl: editCoverUrl,
                            bannerUrl: editBannerUrl,
                            ...(canCustomAccent ? { accentHex: editAccent } : {}),
                          },
                          'Branding updated.',
                        )
                      }
                      className="rounded-lg bg-[var(--hp-text)] px-4 py-2 text-xs font-semibold text-[var(--hp-bg)] transition hover:opacity-90 disabled:opacity-50"
                    >
                      {saving ? 'Saving...' : 'Save branding'}
                    </button>
                  </div>
                )}
              </div>
            )}

            {section === 'perks' && (
              <div className="space-y-5">
                <div>
                  <h3 className="text-sm font-semibold">Levels & Perks</h3>
                  <p className="mt-0.5 text-xs text-[var(--hp-muted)]">
                    Perks unlock purely from real members and community age — no hype points needed.
                  </p>
                </div>

                {/* Current Progress Card */}
                <div className="rounded-xl border border-[var(--hp-border)] bg-[var(--hp-surface)] p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="text-xs font-semibold">
                        Level {perks.level} · {perks.tier.name}
                      </p>
                      <p className="mt-0.5 text-[11px] text-[var(--hp-muted)]">
                        {formatStorageBytes(perks.tier.storagePoolBytes)} storage pool · {formatStorageBytes(perks.tier.maxUploadFileBytes)} max file
                      </p>
                    </div>
                    <span className="rounded-md border border-[var(--hp-border)] bg-[var(--hp-bg)] px-2 py-1 text-[11px] font-medium">
                      {memberCount.toLocaleString()} members · {perks.ageDays}d old
                    </span>
                  </div>

                  {perks.nextTier && (
                    <div className="mt-4 space-y-3 border-t border-[var(--hp-border)] pt-3">
                      <p className="text-[11px] font-medium text-[var(--hp-muted)]">
                        Progress to Level {perks.nextTier.level} ({perks.nextTier.name})
                      </p>
                      <div>
                        <div className="mb-1 flex justify-between text-[11px]">
                          <span>Members</span>
                          <span className="text-[var(--hp-muted)]">
                            {memberCount.toLocaleString()} /{' '}
                            {(perks.nextTier.minMembersExclusive
                              ? perks.nextTier.minMembers + 1
                              : perks.nextTier.minMembers
                            ).toLocaleString()}
                          </span>
                        </div>
                        <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--hp-bg)]">
                          <div
                            className="h-full rounded-full bg-[var(--hp-text)] transition-all"
                            style={{ width: `${perks.memberProgressPct}%` }}
                          />
                        </div>
                      </div>
                      {perks.nextTier.minAgeWeeks > 0 && (
                        <div>
                          <div className="mb-1 flex justify-between text-[11px]">
                            <span>Community age</span>
                            <span className="text-[var(--hp-muted)]">
                              {perks.ageWeeks} / {perks.nextTier.minAgeWeeks} weeks
                            </span>
                          </div>
                          <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--hp-bg)]">
                            <div
                              className="h-full rounded-full bg-[var(--hp-text)] transition-all"
                              style={{ width: `${perks.ageProgressPct}%` }}
                            />
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </div>

                {/* Tier Breakdown */}
                <div className="space-y-2.5">
                  {COMMUNITY_PERK_TIERS.filter((t) => t.level > 0).map((tier) => {
                    const unlocked = perks.level >= tier.level;
                    return (
                      <div
                        key={tier.level}
                        className={`rounded-xl border p-3.5 ${
                          unlocked
                            ? 'border-[var(--hp-border-strong)] bg-[var(--hp-surface)]'
                            : 'border-[var(--hp-border)] bg-[var(--hp-surface)]/40 opacity-80'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <span className="text-xs font-semibold">
                              Level {tier.level} · {tier.name}
                            </span>
                            <span className="text-[11px] text-[var(--hp-muted)]">{tier.tagline}</span>
                          </div>
                          {unlocked ? (
                            <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-400">
                              <Check className="h-3.5 w-3.5" /> Unlocked
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-[11px] text-[var(--hp-muted)]">
                              <Lock className="h-3 w-3" /> Locked
                            </span>
                          )}
                        </div>
                        <ul className="mt-2 space-y-1 text-xs text-[var(--hp-muted)]">
                          {tier.highlights.map((h) => (
                            <li key={h}>· {h}</li>
                          ))}
                        </ul>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {section === 'discovery' && (
              <div className="space-y-5">
                <div>
                  <h3 className="text-sm font-semibold">Vanity Link & Explore Discovery</h3>
                  <p className="mt-0.5 text-xs text-[var(--hp-muted)]">
                    Requires Level 4 Flagship status: more than 1,000 members and at least 8 weeks old.
                  </p>
                </div>

                {!canVanity && (
                  <div className="rounded-xl border border-[var(--hp-border)] bg-[var(--hp-surface)] p-4 text-xs text-[var(--hp-muted)]">
                    <p className="font-medium text-[var(--hp-text)]">Not eligible yet</p>
                    <p className="mt-1">
                      Current status: <strong className="text-[var(--hp-text)]">{memberCount.toLocaleString()}</strong> / 1,001 members and{' '}
                      <strong className="text-[var(--hp-text)]">{perks.ageWeeks}</strong> / 8 weeks old.
                    </p>
                  </div>
                )}

                <div className="space-y-4">
                  <div>
                    <label className="block text-xs font-medium text-[var(--hp-muted)]">Custom vanity link</label>
                    <div className="mt-1.5 flex items-center overflow-hidden rounded-lg border border-[var(--hp-border)] bg-[var(--hp-surface)]">
                      <span className="border-r border-[var(--hp-border)] px-3 py-2.5 text-xs text-[var(--hp-muted)]">
                        hoppic.app/c/
                      </span>
                      <input
                        type="text"
                        value={editVanity}
                        disabled={!canManage || !canVanity}
                        maxLength={24}
                        placeholder="your-community"
                        onChange={(e) => setEditVanity(e.target.value.toLowerCase().replace(/[^a-z0-9-]+/g, ''))}
                        className="min-w-0 flex-1 bg-transparent px-3 py-2.5 text-sm outline-none disabled:opacity-50"
                      />
                    </div>
                  </div>

                  <label className="flex items-start justify-between gap-4 rounded-xl border border-[var(--hp-border)] bg-[var(--hp-surface)] p-4">
                    <div>
                      <span className="flex items-center gap-1.5 text-xs font-semibold">
                        <Globe className="h-3.5 w-3.5" /> Discoverable in Explore
                      </span>
                      <p className="mt-0.5 text-[11px] text-[var(--hp-muted)]">
                        Allow people outside your invite link to find and join this community in Explore.
                      </p>
                    </div>
                    <input
                      type="checkbox"
                      checked={editDiscoverable}
                      disabled={!canManage || !canDiscover}
                      onChange={(e) => setEditDiscoverable(e.target.checked)}
                      className="mt-0.5 h-4 w-4 accent-[var(--hp-text)] disabled:opacity-40"
                    />
                  </label>
                </div>

                {canManage && (canVanity || canDiscover) && (
                  <div className="flex justify-end border-t border-[var(--hp-border)] pt-4">
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() =>
                        void savePatch(
                          { vanityCode: editVanity, discoverable: editDiscoverable },
                          'Vanity & discovery settings saved.',
                        )
                      }
                      className="rounded-lg bg-[var(--hp-text)] px-4 py-2 text-xs font-semibold text-[var(--hp-bg)] transition hover:opacity-90 disabled:opacity-50"
                    >
                      {saving ? 'Saving...' : 'Save discovery settings'}
                    </button>
                  </div>
                )}
              </div>
            )}

            {section === 'safety' && (
              <div className="space-y-5">
                <div>
                  <h3 className="text-sm font-semibold">Safety & Moderation</h3>
                  <p className="mt-0.5 text-xs text-[var(--hp-muted)]">
                    Protect chat quality with slowmode, verification gates, and clear community guidelines.
                  </p>
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label className="block text-xs font-medium text-[var(--hp-muted)]">Slowmode (seconds)</label>
                    <input
                      type="number"
                      min={0}
                      max={3600}
                      disabled={!canManage}
                      value={editSlowmode}
                      onChange={(e) => setEditSlowmode(e.target.value)}
                      className="mt-1.5 w-full rounded-lg border border-[var(--hp-border)] bg-[var(--hp-surface)] px-3 py-2.5 text-sm outline-none focus:border-[var(--hp-border-strong)] disabled:opacity-60"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[var(--hp-muted)]">Verification level</label>
                    <select
                      disabled={!canManage}
                      value={editVerification}
                      onChange={(e) =>
                        setEditVerification(e.target.value as 'none' | 'low' | 'medium' | 'high')
                      }
                      className="mt-1.5 w-full rounded-lg border border-[var(--hp-border)] bg-[var(--hp-surface)] px-3 py-2.5 text-sm outline-none focus:border-[var(--hp-border-strong)] disabled:opacity-60"
                    >
                      <option value="none">None — anyone can chat</option>
                      <option value="low">Low — verified email</option>
                      <option value="medium">Medium — established account</option>
                      <option value="high">High — trusted members</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-[var(--hp-muted)]">
                    Community rules (one per line, max 12)
                  </label>
                  <textarea
                    rows={5}
                    disabled={!canManage}
                    value={editRulesText}
                    onChange={(e) => setEditRulesText(e.target.value)}
                    className="mt-1.5 w-full rounded-lg border border-[var(--hp-border)] bg-[var(--hp-surface)] px-3 py-2.5 text-xs outline-none focus:border-[var(--hp-border-strong)] disabled:opacity-60"
                  />
                </div>

                {canManage && (
                  <div className="flex justify-end border-t border-[var(--hp-border)] pt-4">
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() =>
                        void savePatch(
                          {
                            slowmodeSeconds: Math.max(0, Math.min(3600, Number(editSlowmode) || 0)),
                            verificationLevel: editVerification,
                            rules: editRulesText,
                          },
                          'Safety settings saved.',
                        )
                      }
                      className="rounded-lg bg-[var(--hp-text)] px-4 py-2 text-xs font-semibold text-[var(--hp-bg)] transition hover:opacity-90 disabled:opacity-50"
                    >
                      {saving ? 'Saving...' : 'Save safety settings'}
                    </button>
                  </div>
                )}
              </div>
            )}

            {section === 'giveaways' && (
              <div className="space-y-5">
                <div>
                  <h3 className="text-sm font-semibold">Community Giveaways</h3>
                  <p className="mt-0.5 text-xs text-[var(--hp-muted)]">
                    Host member giveaways. Unlocks at Level 2 (100+ members & 1+ week old).
                  </p>
                </div>

                {canManage && canGiveaways && (
                  <form
                    onSubmit={(e) => void handleCreateGiveaway(e)}
                    className="space-y-3 rounded-xl border border-[var(--hp-border)] bg-[var(--hp-surface)] p-4"
                  >
                    <p className="text-xs font-semibold">Start a giveaway</p>
                    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                      <input
                        type="text"
                        required
                        value={gwTitle}
                        onChange={(e) => setGwTitle(e.target.value)}
                        placeholder="Giveaway title"
                        className="rounded-lg border border-[var(--hp-border)] bg-[var(--hp-bg)] px-3 py-2 text-xs outline-none"
                      />
                      <input
                        type="text"
                        required
                        value={gwPrize}
                        onChange={(e) => setGwPrize(e.target.value)}
                        placeholder="Prize"
                        className="rounded-lg border border-[var(--hp-border)] bg-[var(--hp-bg)] px-3 py-2 text-xs outline-none"
                      />
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <input
                        type="number"
                        min={1}
                        max={20}
                        value={gwWinners}
                        onChange={(e) => setGwWinners(e.target.value)}
                        className="w-24 rounded-lg border border-[var(--hp-border)] bg-[var(--hp-bg)] px-2.5 py-2 text-xs"
                        aria-label="Winner count"
                      />
                      <span className="text-[11px] text-[var(--hp-muted)]">winners</span>
                      <input
                        type="number"
                        min={1}
                        max={720}
                        value={gwHours}
                        onChange={(e) => setGwHours(e.target.value)}
                        className="w-24 rounded-lg border border-[var(--hp-border)] bg-[var(--hp-bg)] px-2.5 py-2 text-xs"
                        aria-label="Duration hours"
                      />
                      <span className="text-[11px] text-[var(--hp-muted)]">hours</span>
                      <button
                        type="submit"
                        className="ml-auto inline-flex items-center gap-1 rounded-lg bg-[var(--hp-text)] px-3 py-2 text-xs font-semibold text-[var(--hp-bg)]"
                      >
                        <Plus className="h-3.5 w-3.5" /> Launch
                      </button>
                    </div>
                  </form>
                )}

                {giveaways.length === 0 ? (
                  <p className="rounded-xl border border-dashed border-[var(--hp-border)] p-6 text-center text-xs text-[var(--hp-muted)]">
                    No active or past giveaways yet.
                  </p>
                ) : (
                  <div className="space-y-2.5">
                    {giveaways.map((gw) => {
                      const entered = currentUser ? gw.entrantIds.includes(currentUser.id) : false;
                      return (
                        <div
                          key={gw.id}
                          className="rounded-xl border border-[var(--hp-border)] bg-[var(--hp-surface)] p-3.5"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <p className="text-xs font-semibold">{gw.title}</p>
                              <p className="text-[11px] text-[var(--hp-muted)]">
                                Prize: {gw.prize} · {gw.entrantIds.length} entries · {gw.winnerCount} winner{gw.winnerCount === 1 ? '' : 's'}
                              </p>
                            </div>
                            <span className="text-[10px] font-medium uppercase text-[var(--hp-muted)]">
                              {gw.status}
                            </span>
                          </div>
                          {gw.status === 'active' && (
                            <div className="mt-3 flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => void handleEnterGiveaway(gw.id)}
                                className="rounded-lg border border-[var(--hp-border-strong)] bg-[var(--hp-bg)] px-3 py-1.5 text-xs font-medium hover:bg-[var(--hp-surface-2)]"
                              >
                                {entered ? 'Leave entry' : 'Enter giveaway'}
                              </button>
                              {canManage && (
                                <button
                                  type="button"
                                  onClick={() => void handleEndGiveaway(gw.id)}
                                  className="inline-flex items-center gap-1 rounded-lg border border-[var(--hp-danger-border)] bg-[var(--hp-danger-bg)] px-3 py-1.5 text-xs font-medium text-[var(--hp-danger-text)]"
                                >
                                  <Trash2 className="h-3 w-3" /> End & draw
                                </button>
                              )}
                            </div>
                          )}
                          {gw.status === 'ended' && (gw.winnerUsernames?.length || 0) > 0 && (
                            <p className="mt-2 text-[11px] text-emerald-400">
                              Winners: {gw.winnerUsernames?.map((u) => `@${u}`).join(', ')}
                            </p>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {section === 'ownership' && isOwner && (
              <div className="space-y-5">
                <div>
                  <h3 className="text-sm font-semibold">Transfer Ownership</h3>
                  <p className="mt-0.5 text-xs text-[var(--hp-muted)]">
                    Hand full community ownership to another member. You will step down to Admin.
                  </p>
                </div>

                <div className="space-y-3 rounded-xl border border-[var(--hp-danger-border)] bg-[var(--hp-danger-bg)] p-4">
                  <select
                    value={transferTargetId}
                    onChange={(e) => setTransferTargetId(e.target.value)}
                    className="w-full rounded-lg border border-[var(--hp-border)] bg-[var(--hp-bg)] px-3 py-2.5 text-xs outline-none"
                  >
                    <option value="">Select a member...</option>
                    {members
                      .filter((m) => m.userId !== currentUser?.id)
                      .map((m) => (
                        <option key={m.userId} value={m.userId}>
                          {m.displayName} (@{m.username}) · {m.role}
                        </option>
                      ))}
                  </select>
                  <button
                    type="button"
                    disabled={!transferTargetId || saving}
                    onClick={() => void handleTransferOwnership()}
                    className="rounded-lg border border-[var(--hp-danger-border)] bg-[var(--hp-bg)] px-4 py-2 text-xs font-semibold text-[var(--hp-danger-text)] disabled:opacity-50"
                  >
                    Transfer ownership
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
