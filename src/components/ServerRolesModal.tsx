/**
 * @file src/components/ServerRolesModal.tsx
 * @description Full Discord-style Server Roles, Permissions & Member Moderation modal
 * for HopPic Communities. Supports creating/editing/deleting custom roles with colors
 * and granular permissions, assigning multiple roles per member, muting/unmuting,
 * kicking, and jumping out to the standalone Developer Portal for bots.
 */

import React, { useMemo, useState } from 'react';
import {
  Check,
  Code2,
  Crown,
  Plus,
  Search,
  Shield,
  Trash2,
  UserMinus,
  VolumeX,
  X,
} from 'lucide-react';
import { apiRequest } from '../lib/api';
import type {
  CommunityCustomRole,
  CommunityGroupRecord,
  CommunityRolePermission,
  GroupRole,
} from '../shared/types';
import { AvatarWithDecor } from './AvatarWithDecor';

export interface ServerMemberRow {
  userId: string;
  username: string;
  displayName: string;
  avatarUrl: string;
  role: GroupRole;
  customRoleIds?: string[];
  mutedUntil?: string | null;
}

interface ServerRolesModalProps {
  open: boolean;
  group: CommunityGroupRecord;
  members: ServerMemberRow[];
  canManage: boolean;
  onClose: () => void;
  onUpdated: () => Promise<void> | void;
  onOpenDevPortal?: () => void;
}

const ROLE_COLORS = [
  '#38bdf8',
  '#1677ff',
  '#22c55e',
  '#eab308',
  '#f97316',
  '#f43f5e',
  '#a855f7',
  '#ec4899',
  '#14b8a6',
  '#94a3b8',
];

const PERM_LABELS: Array<{ id: CommunityRolePermission; label: string; desc: string }> = [
  { id: 'manage_server', label: 'Manage Server', desc: 'Edit name, rules, banner & slowmode' },
  { id: 'manage_channels', label: 'Manage Channels', desc: 'Create, edit & delete channels' },
  { id: 'manage_roles', label: 'Manage Roles', desc: 'Create roles & assign them to members' },
  { id: 'manage_messages', label: 'Manage Messages', desc: 'Delete any message in channels' },
  { id: 'pin_messages', label: 'Pin Messages', desc: 'Pin or unpin channel messages' },
  { id: 'mute_members', label: 'Mute / Timeout', desc: 'Temporarily mute disruptive members' },
  { id: 'kick_members', label: 'Kick Members', desc: 'Remove members from this server' },
  { id: 'create_events', label: 'Create Events', desc: 'Host watch parties & server events' },
  { id: 'manage_giveaways', label: 'Manage Giveaways', desc: 'Start and draw server giveaways' },
  { id: 'mention_everyone', label: 'Mention Everyone', desc: 'Ping all members in announcements' },
  { id: 'send_messages', label: 'Send Messages', desc: 'Chat normally inside text channels' },
];

export const ServerRolesModal: React.FC<ServerRolesModalProps> = ({
  open,
  group,
  members,
  canManage,
  onClose,
  onUpdated,
  onOpenDevPortal,
}) => {
  const [tab, setTab] = useState<'roles' | 'members'>('roles');
  const [selectedRoleId, setSelectedRoleId] = useState<string>(group.customRoles?.[0]?.id || '');
  const [memberSearch, setMemberSearch] = useState('');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  // New / Edit Role draft
  const [newName, setNewName] = useState('');
  const [newColor, setNewColor] = useState('#38bdf8');
  const [newPerms, setNewPerms] = useState<CommunityRolePermission[]>(['send_messages']);
  const [creating, setCreating] = useState(false);

  const customRoles = group.customRoles || [];
  const activeRole = useMemo(
    () => customRoles.find((r) => r.id === selectedRoleId) || customRoles[0] || null,
    [customRoles, selectedRoleId],
  );

  const filteredMembers = useMemo(() => {
    const q = memberSearch.trim().toLowerCase();
    if (!q) return members;
    return members.filter(
      (m) =>
        m.username.toLowerCase().includes(q) ||
        (m.displayName || '').toLowerCase().includes(q) ||
        m.role.toLowerCase().includes(q),
    );
  }, [members, memberSearch]);

  if (!open) return null;

  const flash = (msg: string) => {
    setNotice(msg);
    setErr(null);
    window.setTimeout(() => setNotice((c) => (c === msg ? null : c)), 2500);
  };

  async function handleCreateRole(e: React.FormEvent) {
    e.preventDefault();
    if (!newName.trim()) return;
    setBusy(true);
    setErr(null);
    try {
      const res = await apiRequest<{ role: CommunityCustomRole }>(`/api/groups/${group.id}/roles`, {
        method: 'POST',
        body: JSON.stringify({
          name: newName.trim(),
          color: newColor,
          permissions: newPerms,
          hoist: true,
        }),
      });
      setNewName('');
      setNewPerms(['send_messages']);
      setCreating(false);
      setSelectedRoleId(res.role.id);
      await onUpdated();
      flash(`Created role "${res.role.name}"`);
    } catch (e2) {
      setErr(e2 instanceof Error ? e2.message : 'Unable to create role.');
    } finally {
      setBusy(false);
    }
  }

  async function handleToggleRolePerm(role: CommunityCustomRole, perm: CommunityRolePermission) {
    if (!canManage) return;
    const has = role.permissions.includes(perm);
    const nextPerms = has ? role.permissions.filter((p) => p !== perm) : [...role.permissions, perm];
    setBusy(true);
    setErr(null);
    try {
      await apiRequest(`/api/groups/${group.id}/roles/${role.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ permissions: nextPerms }),
      });
      await onUpdated();
    } catch (e2) {
      setErr(e2 instanceof Error ? e2.message : 'Failed to update role permissions.');
    } finally {
      setBusy(false);
    }
  }

  async function handleUpdateRoleColor(role: CommunityCustomRole, color: string) {
    if (!canManage) return;
    setBusy(true);
    try {
      await apiRequest(`/api/groups/${group.id}/roles/${role.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ color }),
      });
      await onUpdated();
    } catch (e2) {
      setErr(e2 instanceof Error ? e2.message : 'Failed to update color.');
    } finally {
      setBusy(false);
    }
  }

  async function handleDeleteRole(role: CommunityCustomRole) {
    if (!canManage) return;
    setBusy(true);
    try {
      await apiRequest(`/api/groups/${group.id}/roles/${role.id}`, { method: 'DELETE' });
      setSelectedRoleId('');
      await onUpdated();
      flash(`Deleted role "${role.name}"`);
    } catch (e2) {
      setErr(e2 instanceof Error ? e2.message : 'Failed to delete role.');
    } finally {
      setBusy(false);
    }
  }

  async function handleToggleMemberCustomRole(member: ServerMemberRow, roleId: string) {
    if (!canManage) return;
    setBusy(true);
    try {
      await apiRequest(`/api/groups/${group.id}/members/${member.userId}/roles`, {
        method: 'POST',
        body: JSON.stringify({ toggleRoleId: roleId }),
      });
      await onUpdated();
      flash(`Updated roles for @${member.username}`);
    } catch (e2) {
      setErr(e2 instanceof Error ? e2.message : 'Failed to update member role.');
    } finally {
      setBusy(false);
    }
  }

  async function handleModerate(
    member: ServerMemberRow,
    action: 'mute' | 'unmute' | 'kick',
    durationMinutes = 60,
  ) {
    if (!canManage) return;
    setBusy(true);
    try {
      await apiRequest(`/api/groups/${group.id}/members/${member.userId}/moderate`, {
        method: 'POST',
        body: JSON.stringify({ action, durationMinutes }),
      });
      await onUpdated();
      flash(
        action === 'kick'
          ? `Removed @${member.username}`
          : action === 'mute'
          ? `Muted @${member.username} (${durationMinutes}m)`
          : `Unmuted @${member.username}`,
      );
    } catch (e2) {
      setErr(e2 instanceof Error ? e2.message : 'Moderation action failed.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-[95] flex items-center justify-center bg-black/80 p-2 sm:p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex h-[90vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-white/15 bg-[#071426] text-white shadow-2xl"
      >
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 bg-[#050f1e] px-5 py-3.5">
          <div className="flex items-center gap-2.5 min-w-0">
            <Shield className="h-5 w-5 shrink-0 text-[#00CFFF]" />
            <div className="min-w-0">
              <h2 className="truncate text-sm font-black sm:text-base">
                {group.name} — Roles &amp; Moderation
              </h2>
              <p className="text-[11px] text-[#75AFFF]">
                Create custom roles, assign permissions, and manage members.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {onOpenDevPortal && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenDevPortal();
                }}
                className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[#00CFFF]/40 bg-[#0d223e] px-3 text-[11px] font-bold text-[#75AFFF] hover:text-white"
              >
                <Code2 className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Bots → Dev Portal</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close roles manager"
              className="rounded-lg p-1.5 text-[#75AFFF] hover:bg-white/10 hover:text-white"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Subtabs */}
        <div className="flex items-center gap-1 border-b border-white/10 bg-[#091b33] px-4 py-2">
          <button
            type="button"
            onClick={() => setTab('roles')}
            className={`rounded-lg px-4 py-1.5 text-xs font-bold transition ${
              tab === 'roles' ? 'bg-[#1677FF] text-white' : 'text-[#B8E7FF] hover:bg-white/5'
            }`}
          >
            Custom Roles ({customRoles.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('members')}
            className={`rounded-lg px-4 py-1.5 text-xs font-bold transition ${
              tab === 'members' ? 'bg-[#1677FF] text-white' : 'text-[#B8E7FF] hover:bg-white/5'
            }`}
          >
            Members &amp; Assignments ({members.length})
          </button>
        </div>

        {(notice || err) && (
          <div
            className={`mx-5 mt-3 rounded-xl border px-3.5 py-2 text-xs font-semibold ${
              err
                ? 'border-rose-400/35 bg-rose-500/15 text-rose-100'
                : 'border-emerald-400/35 bg-emerald-500/15 text-emerald-100'
            }`}
          >
            {err || notice}
          </div>
        )}

        {/* Body */}
        <div className="min-h-0 flex-1 overflow-y-auto p-4 sm:p-5">
          {tab === 'roles' ? (
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
              {/* Role List */}
              <div className="space-y-2 lg:col-span-4">
                {canManage && (
                  <button
                    type="button"
                    onClick={() => setCreating((v) => !v)}
                    className="flex h-10 w-full items-center justify-center gap-1.5 rounded-xl bg-[#1677FF] text-xs font-bold text-white hover:brightness-110"
                  >
                    <Plus className="h-4 w-4" />
                    <span>{creating ? 'Cancel New Role' : 'Create Custom Role'}</span>
                  </button>
                )}

                {creating && (
                  <form
                    onSubmit={(e) => void handleCreateRole(e)}
                    className="space-y-3 rounded-xl border border-[#00CFFF]/40 bg-[#050f1e] p-3.5"
                  >
                    <input
                      required
                      value={newName}
                      onChange={(e) => setNewName(e.target.value)}
                      placeholder="Role name (e.g. Video Editor)"
                      className="h-9 w-full rounded-lg border border-white/10 bg-[#091b33] px-3 text-xs text-white"
                    />
                    <div className="flex flex-wrap gap-1.5">
                      {ROLE_COLORS.map((c) => (
                        <button
                          key={c}
                          type="button"
                          onClick={() => setNewColor(c)}
                          className={`h-6 w-6 rounded-full border-2 ${
                            newColor === c ? 'border-white scale-110' : 'border-transparent'
                          }`}
                          style={{ backgroundColor: c }}
                          aria-label={`Color ${c}`}
                        />
                      ))}
                    </div>
                    <button
                      type="submit"
                      disabled={busy || !newName.trim()}
                      className="h-9 w-full rounded-lg bg-emerald-500 text-xs font-bold text-[#050f1e] disabled:opacity-50"
                    >
                      Save Role
                    </button>
                  </form>
                )}

                <div className="space-y-1.5">
                  {customRoles.map((r) => (
                    <button
                      key={r.id}
                      type="button"
                      onClick={() => setSelectedRoleId(r.id)}
                      className={`flex w-full items-center justify-between gap-2 rounded-xl border px-3 py-2.5 text-left transition ${
                        activeRole?.id === r.id
                          ? 'border-[#00CFFF] bg-[#0e223f]'
                          : 'border-white/10 bg-[#091b33] hover:border-white/25'
                      }`}
                    >
                      <span className="flex min-w-0 items-center gap-2">
                        <span
                          className="h-3 w-3 shrink-0 rounded-full"
                          style={{ backgroundColor: r.color }}
                        />
                        <span className="truncate text-xs font-bold" style={{ color: r.color }}>
                          {r.name}
                        </span>
                      </span>
                      <span className="text-[10px] text-[#75AFFF]">{r.permissions.length} perms</span>
                    </button>
                  ))}
                  {customRoles.length === 0 && (
                    <p className="rounded-xl border border-dashed border-white/15 p-4 text-center text-xs text-[#75AFFF]">
                      No custom roles yet. Create one like <strong>Event Host</strong> or <strong>Clip Editor</strong>!
                    </p>
                  )}
                </div>
              </div>

              {/* Role Permission Editor */}
              <div className="lg:col-span-8">
                {activeRole ? (
                  <div className="space-y-4 rounded-2xl border border-white/10 bg-[#091b33] p-4 sm:p-5">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-3">
                      <div className="flex items-center gap-2">
                        <span
                          className="rounded-full px-3 py-1 text-xs font-black"
                          style={{
                            backgroundColor: `${activeRole.color}25`,
                            color: activeRole.color,
                            border: `1px solid ${activeRole.color}55`,
                          }}
                        >
                          {activeRole.name}
                        </span>
                      </div>
                      {canManage && (
                        <button
                          type="button"
                          onClick={() => void handleDeleteRole(activeRole)}
                          disabled={busy}
                          className="inline-flex items-center gap-1 rounded-lg bg-rose-500/15 px-3 py-1.5 text-[11px] font-bold text-rose-300 hover:bg-rose-500/25"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          <span>Delete Role</span>
                        </button>
                      )}
                    </div>

                    {canManage && (
                      <div className="space-y-1.5">
                        <div className="text-[11px] font-bold text-[#75AFFF]">Role Color</div>
                        <div className="flex flex-wrap gap-2">
                          {ROLE_COLORS.map((c) => (
                            <button
                              key={c}
                              type="button"
                              onClick={() => void handleUpdateRoleColor(activeRole, c)}
                              className={`h-7 w-7 rounded-full border-2 ${
                                activeRole.color.toLowerCase() === c ? 'border-white scale-110' : 'border-transparent'
                              }`}
                              style={{ backgroundColor: c }}
                              aria-label={`Set color ${c}`}
                            />
                          ))}
                        </div>
                      </div>
                    )}

                    <div className="space-y-2">
                      <div className="text-[11px] font-bold text-[#75AFFF]">Permissions</div>
                      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                        {PERM_LABELS.map((perm) => {
                          const enabled = activeRole.permissions.includes(perm.id);
                          return (
                            <button
                              key={perm.id}
                              type="button"
                              disabled={!canManage || busy}
                              onClick={() => void handleToggleRolePerm(activeRole, perm.id)}
                              className={`flex items-start justify-between gap-2 rounded-xl border p-3 text-left transition ${
                                enabled
                                  ? 'border-[#1677FF] bg-[#1677FF]/20'
                                  : 'border-white/10 bg-[#050f1e] hover:border-white/25'
                              } disabled:opacity-60`}
                            >
                              <div>
                                <div className="text-xs font-bold text-white">{perm.label}</div>
                                <div className="text-[11px] text-[#75AFFF]">{perm.desc}</div>
                              </div>
                              <span
                                className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md border ${
                                  enabled
                                    ? 'border-[#00CFFF] bg-[#00CFFF] text-[#050f1e]'
                                    : 'border-white/25'
                                }`}
                              >
                                {enabled && <Check className="h-3.5 w-3.5" />}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="rounded-2xl border border-white/10 bg-[#091b33] p-8 text-center text-xs text-[#75AFFF]">
                    Select or create a custom role on the left to configure colors and permissions.
                  </div>
                )}
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="relative">
                <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#75AFFF]" />
                <input
                  value={memberSearch}
                  onChange={(e) => setMemberSearch(e.target.value)}
                  placeholder="Search members by name, username, or role..."
                  className="h-10 w-full rounded-xl border border-white/10 bg-[#050f1e] pl-10 pr-4 text-xs text-white"
                />
              </div>

              <div className="space-y-2.5">
                {filteredMembers.map((m) => {
                  const isMuted = Boolean(m.mutedUntil && Date.parse(m.mutedUntil) > Date.now());
                  return (
                    <div
                      key={m.userId}
                      className="rounded-xl border border-white/10 bg-[#091b33] p-3.5 space-y-2.5"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <AvatarWithDecor
                            avatarUrl={m.avatarUrl}
                            displayName={m.displayName}
                            username={m.username}
                            size="xs"
                          />
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5 text-xs font-bold text-white">
                              <span className="truncate">{m.displayName || m.username}</span>
                              {m.role === 'Owner' && <Crown className="h-3.5 w-3.5 text-amber-300" />}
                              <span className="rounded bg-white/10 px-1.5 py-0.5 text-[9px] uppercase text-[#B8E7FF]">
                                {m.role}
                              </span>
                              {isMuted && (
                                <span className="rounded bg-amber-500/20 px-1.5 py-0.5 text-[9px] font-bold text-amber-300">
                                  Muted
                                </span>
                              )}
                            </div>
                            <div className="text-[11px] text-[#75AFFF]">@{m.username}</div>
                          </div>
                        </div>

                        {canManage && m.role !== 'Owner' && (
                          <div className="flex flex-wrap items-center gap-1.5">
                            {isMuted ? (
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => void handleModerate(m, 'unmute')}
                                className="rounded-lg bg-emerald-500/20 px-2.5 py-1 text-[11px] font-semibold text-emerald-300 hover:bg-emerald-500/30"
                              >
                                Unmute
                              </button>
                            ) : (
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => void handleModerate(m, 'mute', 60)}
                                className="inline-flex items-center gap-1 rounded-lg bg-amber-500/20 px-2.5 py-1 text-[11px] font-semibold text-amber-200 hover:bg-amber-500/30"
                              >
                                <VolumeX className="h-3 w-3" />
                                Mute 1h
                              </button>
                            )}
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => void handleModerate(m, 'kick')}
                              className="inline-flex items-center gap-1 rounded-lg bg-rose-500/20 px-2.5 py-1 text-[11px] font-semibold text-rose-200 hover:bg-rose-500/30"
                            >
                              <UserMinus className="h-3 w-3" />
                              Kick
                            </button>
                          </div>
                        )}
                      </div>

                      {customRoles.length > 0 && (
                        <div className="flex flex-wrap gap-1.5 border-t border-white/10 pt-2">
                          {customRoles.map((r) => {
                            const assigned = (m.customRoleIds || []).includes(r.id);
                            return (
                              <button
                                key={r.id}
                                type="button"
                                disabled={!canManage || busy}
                                onClick={() => void handleToggleMemberCustomRole(m, r.id)}
                                className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[10px] font-bold transition ${
                                  assigned ? 'opacity-100' : 'opacity-45 hover:opacity-85'
                                }`}
                                style={{
                                  borderColor: r.color,
                                  color: assigned ? '#050f1e' : r.color,
                                  backgroundColor: assigned ? r.color : 'transparent',
                                }}
                              >
                                {assigned && <Check className="h-2.5 w-2.5" />}
                                {r.name}
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
