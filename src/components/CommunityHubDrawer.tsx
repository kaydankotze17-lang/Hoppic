import React, { useCallback, useEffect, useState } from 'react';
import {
  ArrowLeft,
  Check,
  ChevronRight,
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

function mapInitialSection(tab: CommunityHubDrawerProps['initialTab']): HubSection | null {
  if (tab === 'perks') return 'perks';
  if (tab === 'giveaways') return 'giveaways';
  return null;
}

interface SectionMeta {
  id: HubSection;
  label: string;
  description: string;
  icon: React.ComponentType<{ className?: string }>;
}

const SECTION_GROUPS: Array<{ heading: string; items: SectionMeta[] }> = [
  {
    heading: 'General',
    items: [
      {
        id: 'overview',
        label: 'Overview',
        description: 'Name, description, and welcome message',
        icon: Settings,
      },
      {
        id: 'branding',
        label: 'Branding & Media',
        description: 'Icon, banner, and community accent color',
        icon: ImageIcon,
      },
    ],
  },
  {
    heading: 'Growth & Perks',
    items: [
      {
        id: 'perks',
        label: 'Levels & Perks',
        description: 'Organic rewards from member count and age',
        icon: Sparkles,
      },
      {
        id: 'discovery',
        label: 'Vanity & Explore',
        description: 'Custom link and Explore listing (Level 4)',
        icon: Compass,
      },
      {
        id: 'giveaways',
        label: 'Giveaways',
        description: 'Launch and manage member giveaways',
        icon: Gift,
      },
    ],
  },
  {
    heading: 'Safety & Moderation',
    items: [
      {
        id: 'safety',
        label: 'Safety & Rules',
        description: 'Slowmode, verification gate, and guidelines',
        icon: Shield,
      },
    ],
  },
];

const OWNERSHIP_META: SectionMeta = {
  id: 'ownership',
  label: 'Transfer Ownership',
  description: 'Hand control of this community to another member',
  icon: Crown,
};

function findSectionMeta(id: HubSection): SectionMeta {
  if (id === 'ownership') return OWNERSHIP_META;
  for (const grp of SECTION_GROUPS) {
    const found = grp.items.find((i) => i.id === id);
    if (found) return found;
  }
  return SECTION_GROUPS[0].items[0];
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
  const [section, setSection] = useState<HubSection | null>(() => mapInitialSection(initialTab));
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
    setSection(mapInitialSection(initialTab));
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

  // ROOT LIST: Mirrors Personal Settings (SettingsView.tsx) exactly
  if (!section) {
    return (
      <div
        className="fixed inset-0 z-[100] flex flex-col bg-[var(--hp-bg)] text-[var(--hp-text)]"
        role="dialog"
        aria-modal="true"
        aria-label="Community settings"
      >
        <header
          className="sticky top-0 z-20 flex h-14 shrink-0 items-center gap-3 border-b border-[var(--hp-border)] px-3 sm:px-6 backdrop-blur-xl"
          style={{ backgroundColor: 'var(--hp-panel-bg)' }}
        >
          <button
            type="button"
            onClick={onClose}
            aria-label="Back to community"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-[var(--hp-text)] transition-colors hover:bg-[var(--hp-surface-2)]"
          >
            <ArrowLeft className="h-5 w-5" />
          </button>
          <h1 className="min-w-0 truncate text-lg font-bold tracking-tight text-[var(--hp-text)]">
            Community settings
          </h1>
        </header>

        <div className="hp-scrollbar-thin min-h-0 flex-1 overflow-y-auto pb-10">
          <div className="mx-auto max-w-2xl">
            {/* Compact inline community summary (no boxed dashboard card) */}
            <div className="flex items-center justify-between gap-3 border-b border-[var(--hp-border)] px-4 py-4 sm:px-6">
              <div className="flex min-w-0 items-center gap-3">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-full border border-[var(--hp-border)] bg-[var(--hp-surface)] text-sm font-bold text-[var(--hp-text)]">
                  {group.coverUrl ? (
                    <img src={group.coverUrl} alt={group.name} className="h-full w-full object-cover" />
                  ) : (
                    group.name.slice(0, 2).toUpperCase()
                  )}
                </div>
                <div className="min-w-0">
                  <div className="truncate text-[15px] font-bold text-[var(--hp-text)]">{group.name}</div>
                  <div className="truncate text-xs text-[var(--hp-muted)]">
                    Level {perks.level} · {perks.tier.name} · {memberCount.toLocaleString()} member{memberCount === 1 ? '' : 's'} · {perks.ageWeeks}w old
                  </div>
                </div>
              </div>
              {myRole && (
                <span className="shrink-0 rounded-full bg-[var(--hp-surface-2)] px-2.5 py-1 text-[11px] font-semibold text-[var(--hp-text)]">
                  {myRole}
                </span>
              )}
            </div>

            {/* Full-width hairline-divided settings groups */}
            <div className="divide-y divide-[var(--hp-border)]">
              {SECTION_GROUPS.map((grp) => (
                <section key={grp.heading} className="py-2">
                  <h2 className="px-4 pt-3 pb-1.5 text-[11px] font-semibold uppercase tracking-wider text-[var(--hp-muted)] sm:px-6">
                    {grp.heading}
                  </h2>
                  <div>
                    {grp.items.map((item) => {
                      const Icon = item.icon;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => {
                            setMsg(null);
                            setErr(null);
                            setSection(item.id);
                          }}
                          className="flex min-h-[54px] w-full items-center justify-between gap-3 px-4 py-2.5 text-left transition-colors hover:bg-[var(--hp-surface)] active:bg-[var(--hp-surface-2)] sm:px-6"
                        >
                          <div className="flex min-w-0 items-center gap-3.5">
                            <Icon className="h-5 w-5 shrink-0 text-[var(--hp-text)]/80" />
                            <div className="min-w-0">
                              <div className="truncate text-[15px] font-medium text-[var(--hp-text)]">{item.label}</div>
                              <div className="truncate text-xs text-[var(--hp-muted)]">{item.description}</div>
                            </div>
                          </div>
                          <ChevronRight className="h-4 w-4 shrink-0 text-[var(--hp-muted)]/70" />
                        </button>
                      );
                    })}
                  </div>
                </section>
              ))}

              {isOwner && (
                <section className="py-2">
                  <h2 className="px-4 pt-3 pb-1.5 text-[11px] font-semibold uppercase tracking-wider text-[var(--hp-muted)] sm:px-6">
                    Ownership
                  </h2>
                  <button
                    type="button"
                    onClick={() => {
                      setMsg(null);
                      setErr(null);
                      setSection('ownership');
                    }}
                    className="flex min-h-[54px] w-full items-center justify-between gap-3 px-4 py-2.5 text-left transition-colors hover:bg-[var(--hp-surface)] active:bg-[var(--hp-surface-2)] sm:px-6"
                  >
                    <div className="flex min-w-0 items-center gap-3.5">
                      <Crown className="h-5 w-5 shrink-0 text-rose-400" />
                      <div className="min-w-0">
                        <div className="truncate text-[15px] font-medium text-rose-400">{OWNERSHIP_META.label}</div>
                        <div className="truncate text-xs text-[var(--hp-muted)]">{OWNERSHIP_META.description}</div>
                      </div>
                    </div>
                    <ChevronRight className="h-4 w-4 shrink-0 text-[var(--hp-muted)]/70" />
                  </button>
                </section>
              )}
            </div>
          </div>
        </div>
      </div>
    );
  }

  // DEDICATED SUB-PAGE: Mirrors Personal Settings sub-pages with sticky Back button
  const activeMeta = findSectionMeta(section);

  return (
    <div
      className="fixed inset-0 z-[100] flex flex-col bg-[var(--hp-bg)] text-[var(--hp-text)]"
      role="dialog"
      aria-modal="true"
      aria-label={activeMeta.label}
    >
      <header
        className="sticky top-0 z-20 flex h-14 shrink-0 items-center justify-between gap-3 border-b border-[var(--hp-border)] px-3 sm:px-6 backdrop-blur-xl"
        style={{ backgroundColor: 'var(--hp-panel-bg)' }}
      >
        <div className="flex min-w-0 items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setMsg(null);
              setErr(null);
              setSection(null);
            }}
            aria-label="Back to community settings"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-[var(--hp-text)] transition-colors hover:bg-[var(--hp-surface-2)]"
          >
            <ArrowLeft className="h-5 w-5" />
          </button>
          <h1 className="truncate text-[17px] font-bold text-[var(--hp-text)]">{activeMeta.label}</h1>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="inline-flex min-h-[34px] items-center rounded-full px-3 text-xs font-medium text-[var(--hp-muted)] transition hover:bg-[var(--hp-surface-2)] hover:text-[var(--hp-text)]"
        >
          Done
        </button>
      </header>

      <div className="hp-scrollbar-thin min-h-0 flex-1 overflow-y-auto pb-12">
        <div key={section} className="hp-step-in mx-auto max-w-2xl space-y-5 px-4 py-5 sm:px-6">
          <p className="text-xs text-[var(--hp-muted)]">{activeMeta.description}</p>

          {msg && (
            <div className="flex items-center gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-2.5 text-xs text-emerald-300">
              <Check className="h-3.5 w-3.5 shrink-0" />
              <span>{msg}</span>
            </div>
          )}
          {err && (
            <div className="rounded-xl border border-[var(--hp-danger-border)] bg-[var(--hp-danger-bg)] px-3.5 py-2.5 text-xs text-[var(--hp-danger-text)]">
              {err}
            </div>
          )}

          {section === 'overview' && (
            <div className="divide-y divide-[var(--hp-border)]">
              <div className="py-4">
                <label className="block text-xs font-semibold text-[var(--hp-muted)]">Community name</label>
                <input
                  type="text"
                  value={editName}
                  disabled={!canManage}
                  maxLength={60}
                  onChange={(e) => setEditName(e.target.value)}
                  className="mt-2 w-full rounded-xl border border-[var(--hp-border)] bg-[var(--hp-surface)] px-3.5 py-2.5 text-sm outline-none focus:border-[var(--hp-border-strong)] disabled:opacity-60"
                />
              </div>
              <div className="py-4">
                <label className="block text-xs font-semibold text-[var(--hp-muted)]">Description</label>
                <textarea
                  rows={3}
                  value={editDesc}
                  disabled={!canManage}
                  maxLength={280}
                  onChange={(e) => setEditDesc(e.target.value)}
                  className="mt-2 w-full rounded-xl border border-[var(--hp-border)] bg-[var(--hp-surface)] px-3.5 py-2.5 text-sm outline-none focus:border-[var(--hp-border-strong)] disabled:opacity-60"
                />
              </div>
              <div className="py-4">
                <div className="flex items-center justify-between">
                  <label className="block text-xs font-semibold text-[var(--hp-muted)]">Welcome message</label>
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
                  className="mt-2 w-full rounded-xl border border-[var(--hp-border)] bg-[var(--hp-surface)] px-3.5 py-2.5 text-sm outline-none focus:border-[var(--hp-border-strong)] disabled:opacity-50"
                />
              </div>

              {canManage && (
                <div className="pt-4">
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
                    className="min-h-[44px] w-full rounded-xl bg-[var(--hp-text)] px-4 text-sm font-semibold text-[var(--hp-bg)] transition hover:opacity-90 disabled:opacity-50 sm:w-auto"
                  >
                    {saving ? 'Saving...' : 'Save changes'}
                  </button>
                </div>
              )}
            </div>
          )}

          {section === 'branding' && (
            <div className="divide-y divide-[var(--hp-border)]">
              <div className="py-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="text-xs font-semibold text-[var(--hp-muted)]">Community icon URL</label>
                  <span className="text-[11px] text-[var(--hp-muted)]">
                    {canAnimatedIcon ? 'Static or animated GIF unlocked' : 'GIF unlocks at Level 1 (10+ members)'}
                  </span>
                </div>
                <input
                  type="url"
                  value={editCoverUrl}
                  disabled={!canManage}
                  onChange={(e) => setEditCoverUrl(e.target.value)}
                  placeholder="https://... (PNG, JPG, or GIF at Level 1+)"
                  className="mt-2 w-full rounded-xl border border-[var(--hp-border)] bg-[var(--hp-surface)] px-3.5 py-2.5 text-sm outline-none focus:border-[var(--hp-border-strong)] disabled:opacity-60"
                />
              </div>

              <div className="py-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="text-xs font-semibold text-[var(--hp-muted)]">Community banner URL</label>
                  <span className="text-[11px] text-[var(--hp-muted)]">
                    {canAnimatedBanner
                      ? 'Static or animated GIF unlocked'
                      : 'GIF unlocks at Level 2 (100+ members, 1+ week)'}
                  </span>
                </div>
                <input
                  type="url"
                  value={editBannerUrl}
                  disabled={!canManage}
                  onChange={(e) => setEditBannerUrl(e.target.value)}
                  placeholder="https://... (PNG, JPG, or GIF at Level 2+)"
                  className="mt-2 w-full rounded-xl border border-[var(--hp-border)] bg-[var(--hp-surface)] px-3.5 py-2.5 text-sm outline-none focus:border-[var(--hp-border-strong)] disabled:opacity-60"
                />
              </div>

              <div className="py-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="text-xs font-semibold text-[var(--hp-muted)]">Accent color</label>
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
                    className="h-10 w-14 cursor-pointer rounded-lg border border-[var(--hp-border)] bg-transparent disabled:opacity-50"
                  />
                  <span className="font-mono text-xs text-[var(--hp-muted)]">{editAccent}</span>
                </div>
              </div>

              {canManage && (
                <div className="pt-4">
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
                    className="min-h-[44px] w-full rounded-xl bg-[var(--hp-text)] px-4 text-sm font-semibold text-[var(--hp-bg)] transition hover:opacity-90 disabled:opacity-50 sm:w-auto"
                  >
                    {saving ? 'Saving...' : 'Save branding'}
                  </button>
                </div>
              )}
            </div>
          )}

          {section === 'perks' && (
            <div className="space-y-5">
              <div className="border-b border-[var(--hp-border)] pb-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-sm font-bold">
                      Level {perks.level} · {perks.tier.name}
                    </p>
                    <p className="mt-0.5 text-xs text-[var(--hp-muted)]">
                      {formatStorageBytes(perks.tier.storagePoolBytes)} storage pool · {formatStorageBytes(perks.tier.maxUploadFileBytes)} max file
                    </p>
                  </div>
                  <span className="text-xs font-medium text-[var(--hp-muted)]">
                    {memberCount.toLocaleString()} members · {perks.ageDays}d old
                  </span>
                </div>

                {perks.nextTier && (
                  <div className="mt-4 space-y-3">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--hp-muted)]">
                      Next: Level {perks.nextTier.level} ({perks.nextTier.name})
                    </p>
                    <div>
                      <div className="mb-1 flex justify-between text-xs">
                        <span>Members</span>
                        <span className="text-[var(--hp-muted)]">
                          {memberCount.toLocaleString()} /{' '}
                          {(perks.nextTier.minMembersExclusive
                            ? perks.nextTier.minMembers + 1
                            : perks.nextTier.minMembers
                          ).toLocaleString()}
                        </span>
                      </div>
                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--hp-surface-2)]">
                        <div
                          className="h-full rounded-full bg-[var(--hp-text)] transition-all"
                          style={{ width: `${perks.memberProgressPct}%` }}
                        />
                      </div>
                    </div>
                    {perks.nextTier.minAgeWeeks > 0 && (
                      <div>
                        <div className="mb-1 flex justify-between text-xs">
                          <span>Community age</span>
                          <span className="text-[var(--hp-muted)]">
                            {perks.ageWeeks} / {perks.nextTier.minAgeWeeks} weeks
                          </span>
                        </div>
                        <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--hp-surface-2)]">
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

              <div className="divide-y divide-[var(--hp-border)]">
                {COMMUNITY_PERK_TIERS.filter((t) => t.level > 0).map((tier) => {
                  const unlocked = perks.level >= tier.level;
                  return (
                    <div key={tier.level} className={`py-4 ${unlocked ? '' : 'opacity-75'}`}>
                      <div className="flex items-center justify-between gap-2">
                        <div>
                          <span className="text-sm font-semibold">
                            Level {tier.level} · {tier.name}
                          </span>
                          <p className="text-xs text-[var(--hp-muted)]">{tier.tagline}</p>
                        </div>
                        {unlocked ? (
                          <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-400">
                            <Check className="h-3.5 w-3.5" /> Unlocked
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-xs text-[var(--hp-muted)]">
                            <Lock className="h-3.5 w-3.5" /> Locked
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
            <div className="divide-y divide-[var(--hp-border)]">
              {!canVanity && (
                <div className="pb-4 text-xs text-[var(--hp-muted)]">
                  <p className="font-semibold text-[var(--hp-text)]">Level 4 Flagship required</p>
                  <p className="mt-1">
                    Current progress: <strong className="text-[var(--hp-text)]">{memberCount.toLocaleString()}</strong> / 1,001 members and{' '}
                    <strong className="text-[var(--hp-text)]">{perks.ageWeeks}</strong> / 8 weeks old.
                  </p>
                </div>
              )}

              <div className="py-4">
                <label className="block text-xs font-semibold text-[var(--hp-muted)]">Custom vanity link</label>
                <div className="mt-2 flex items-center overflow-hidden rounded-xl border border-[var(--hp-border)] bg-[var(--hp-surface)]">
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

              <label className="flex cursor-pointer items-start justify-between gap-4 py-4">
                <div>
                  <span className="flex items-center gap-1.5 text-sm font-medium">
                    <Globe className="h-4 w-4 text-[var(--hp-muted)]" /> Discoverable in Explore
                  </span>
                  <p className="mt-0.5 text-xs text-[var(--hp-muted)]">
                    Allow people outside your invite link to find and join this community.
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={editDiscoverable}
                  disabled={!canManage || !canDiscover}
                  onChange={(e) => setEditDiscoverable(e.target.checked)}
                  className="mt-1 h-4 w-4 accent-[var(--hp-text)] disabled:opacity-40"
                />
              </label>

              {canManage && (canVanity || canDiscover) && (
                <div className="pt-4">
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() =>
                      void savePatch(
                        { vanityCode: editVanity, discoverable: editDiscoverable },
                        'Vanity & discovery settings saved.',
                      )
                    }
                    className="min-h-[44px] w-full rounded-xl bg-[var(--hp-text)] px-4 text-sm font-semibold text-[var(--hp-bg)] transition hover:opacity-90 disabled:opacity-50 sm:w-auto"
                  >
                    {saving ? 'Saving...' : 'Save discovery settings'}
                  </button>
                </div>
              )}
            </div>
          )}

          {section === 'safety' && (
            <div className="divide-y divide-[var(--hp-border)]">
              <div className="py-4">
                <label className="block text-xs font-semibold text-[var(--hp-muted)]">Slowmode (seconds)</label>
                <input
                  type="number"
                  min={0}
                  max={3600}
                  disabled={!canManage}
                  value={editSlowmode}
                  onChange={(e) => setEditSlowmode(e.target.value)}
                  className="mt-2 w-full rounded-xl border border-[var(--hp-border)] bg-[var(--hp-surface)] px-3.5 py-2.5 text-sm outline-none focus:border-[var(--hp-border-strong)] disabled:opacity-60"
                />
              </div>

              <div className="py-4">
                <label className="block text-xs font-semibold text-[var(--hp-muted)]">Verification level</label>
                <select
                  disabled={!canManage}
                  value={editVerification}
                  onChange={(e) =>
                    setEditVerification(e.target.value as 'none' | 'low' | 'medium' | 'high')
                  }
                  className="mt-2 w-full rounded-xl border border-[var(--hp-border)] bg-[var(--hp-surface)] px-3.5 py-2.5 text-sm outline-none focus:border-[var(--hp-border-strong)] disabled:opacity-60"
                >
                  <option value="none">None — anyone can chat</option>
                  <option value="low">Low — verified email</option>
                  <option value="medium">Medium — established account</option>
                  <option value="high">High — trusted members</option>
                </select>
              </div>

              <div className="py-4">
                <label className="block text-xs font-semibold text-[var(--hp-muted)]">
                  Community rules (one per line, max 12)
                </label>
                <textarea
                  rows={5}
                  disabled={!canManage}
                  value={editRulesText}
                  onChange={(e) => setEditRulesText(e.target.value)}
                  className="mt-2 w-full rounded-xl border border-[var(--hp-border)] bg-[var(--hp-surface)] px-3.5 py-2.5 text-sm outline-none focus:border-[var(--hp-border-strong)] disabled:opacity-60"
                />
              </div>

              {canManage && (
                <div className="pt-4">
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
                    className="min-h-[44px] w-full rounded-xl bg-[var(--hp-text)] px-4 text-sm font-semibold text-[var(--hp-bg)] transition hover:opacity-90 disabled:opacity-50 sm:w-auto"
                  >
                    {saving ? 'Saving...' : 'Save safety settings'}
                  </button>
                </div>
              )}
            </div>
          )}

          {section === 'giveaways' && (
            <div className="space-y-5">
              {!canGiveaways && (
                <p className="border-b border-[var(--hp-border)] pb-4 text-xs text-[var(--hp-muted)]">
                  Launching giveaways unlocks at Level 2 (100+ members and 1+ week old).
                </p>
              )}

              {canManage && canGiveaways && (
                <form
                  onSubmit={(e) => void handleCreateGiveaway(e)}
                  className="space-y-3 border-b border-[var(--hp-border)] pb-5"
                >
                  <p className="text-xs font-semibold uppercase tracking-wider text-[var(--hp-muted)]">
                    Start a giveaway
                  </p>
                  <input
                    type="text"
                    required
                    value={gwTitle}
                    onChange={(e) => setGwTitle(e.target.value)}
                    placeholder="Giveaway title"
                    className="w-full rounded-xl border border-[var(--hp-border)] bg-[var(--hp-surface)] px-3.5 py-2.5 text-sm outline-none"
                  />
                  <input
                    type="text"
                    required
                    value={gwPrize}
                    onChange={(e) => setGwPrize(e.target.value)}
                    placeholder="Prize"
                    className="w-full rounded-xl border border-[var(--hp-border)] bg-[var(--hp-surface)] px-3.5 py-2.5 text-sm outline-none"
                  />
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      type="number"
                      min={1}
                      max={20}
                      value={gwWinners}
                      onChange={(e) => setGwWinners(e.target.value)}
                      className="w-20 rounded-xl border border-[var(--hp-border)] bg-[var(--hp-surface)] px-3 py-2 text-sm"
                      aria-label="Winner count"
                    />
                    <span className="text-xs text-[var(--hp-muted)]">winners</span>
                    <input
                      type="number"
                      min={1}
                      max={720}
                      value={gwHours}
                      onChange={(e) => setGwHours(e.target.value)}
                      className="w-20 rounded-xl border border-[var(--hp-border)] bg-[var(--hp-surface)] px-3 py-2 text-sm"
                      aria-label="Duration hours"
                    />
                    <span className="text-xs text-[var(--hp-muted)]">hours</span>
                    <button
                      type="submit"
                      className="ml-auto inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[var(--hp-text)] px-4 text-xs font-semibold text-[var(--hp-bg)]"
                    >
                      <Plus className="h-3.5 w-3.5" /> Launch
                    </button>
                  </div>
                </form>
              )}

              {giveaways.length === 0 ? (
                <p className="py-8 text-center text-xs text-[var(--hp-muted)]">
                  No active or past giveaways yet.
                </p>
              ) : (
                <div className="divide-y divide-[var(--hp-border)]">
                  {giveaways.map((gw) => {
                    const entered = currentUser ? gw.entrantIds.includes(currentUser.id) : false;
                    return (
                      <div key={gw.id} className="py-4">
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <p className="text-sm font-semibold">{gw.title}</p>
                            <p className="mt-0.5 text-xs text-[var(--hp-muted)]">
                              Prize: {gw.prize} · {gw.entrantIds.length} entries · {gw.winnerCount} winner{gw.winnerCount === 1 ? '' : 's'}
                            </p>
                          </div>
                          <span className="text-[11px] font-medium uppercase text-[var(--hp-muted)]">
                            {gw.status}
                          </span>
                        </div>
                        {gw.status === 'active' && (
                          <div className="mt-3 flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => void handleEnterGiveaway(gw.id)}
                              className="min-h-[38px] rounded-xl border border-[var(--hp-border-strong)] bg-[var(--hp-surface)] px-3.5 text-xs font-semibold hover:bg-[var(--hp-surface-2)]"
                            >
                              {entered ? 'Leave entry' : 'Enter giveaway'}
                            </button>
                            {canManage && (
                              <button
                                type="button"
                                onClick={() => void handleEndGiveaway(gw.id)}
                                className="inline-flex min-h-[38px] items-center gap-1 rounded-xl border border-[var(--hp-danger-border)] bg-[var(--hp-danger-bg)] px-3.5 text-xs font-semibold text-[var(--hp-danger-text)]"
                              >
                                <Trash2 className="h-3.5 w-3.5" /> End &amp; draw
                              </button>
                            )}
                          </div>
                        )}
                        {gw.status === 'ended' && (gw.winnerUsernames?.length || 0) > 0 && (
                          <p className="mt-2 text-xs text-emerald-400">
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
            <div className="space-y-4">
              <p className="text-xs text-[var(--hp-muted)]">
                Choose a member to transfer ownership to. You will step down to Admin immediately.
              </p>
              <select
                value={transferTargetId}
                onChange={(e) => setTransferTargetId(e.target.value)}
                className="w-full rounded-xl border border-[var(--hp-border)] bg-[var(--hp-surface)] px-3.5 py-2.5 text-sm outline-none"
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
                className="min-h-[44px] w-full rounded-xl border border-[var(--hp-danger-border)] bg-[var(--hp-danger-bg)] px-4 text-sm font-semibold text-[var(--hp-danger-text)] disabled:opacity-50 sm:w-auto"
              >
                Transfer ownership
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
