/**
 * @file src/components/HopPetsView.tsx
 * @description Dedicated HopPets companion page. Users adopt, name, feed, play with,
 * and grow a server-persisted companion pet through genuine daily communication
 * (DMs, community chat, constructive comments) and daily check-ins.
 */

import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Edit3,
  Flame,
  Gamepad2,
  Heart,
  Loader2,
  MessageCircleHeart,
  PawPrint,
  Sparkles,
  Utensils,
} from 'lucide-react';
import { apiRequest } from '../lib/api';
import {
  HOP_PET_SPECIES_LIST,
  HOP_PET_STAGES,
  type HopPetSpeciesMeta,
  type HopPetStageMeta,
} from '../shared/companions';
import type { HopPetRecord, HopPetSpecies, PrivateAccountDetails } from '../shared/types';

interface HopPetsViewProps {
  currentUser: PrivateAccountDetails | null;
  onRequireAuth: () => void;
  onUserUpdated?: (user: PrivateAccountDetails) => void;
}

interface PetApiPayload {
  pet: HopPetRecord | null;
  speciesList: HopPetSpeciesMeta[];
  stages: HopPetStageMeta[];
  todayKey: string;
  progress: {
    level: number;
    stage: HopPetStageMeta;
    nextStage: HopPetStageMeta | null;
    progressPct: number;
    xpIntoLevel: number;
    xpForNextLevel: number;
  } | null;
  canFeedToday: boolean;
  canPlayToday: boolean;
  gotChatBonusToday: boolean;
  xpAwarded?: number;
  hopXpAwarded?: number;
  user?: PrivateAccountDetails;
}

const PetAvatarSvg: React.FC<{ species: HopPetSpecies; stageId: string; accent: string }> = ({
  species,
  stageId,
  accent,
}) => {
  const isEgg = stageId === 'egg';
  const scale =
    stageId === 'legend' ? 1.12 : stageId === 'companion' ? 1.06 : stageId === 'buddy' ? 1 : 0.92;

  return (
    <svg
      viewBox="0 0 140 140"
      className="hp-pet-float h-36 w-36 drop-shadow-[0_14px_28px_rgba(0,0,0,0.45)]"
      style={{ transform: `scale(${scale})` }}
      aria-hidden="true"
    >
      {/* Glow halo for higher evolutions */}
      {(stageId === 'companion' || stageId === 'legend') && (
        <circle cx="70" cy="72" r="56" fill="none" stroke={accent} strokeWidth="2.5" strokeDasharray="6 6" opacity="0.7" />
      )}
      {isEgg ? (
        <g>
          <ellipse cx="70" cy="78" rx="34" ry="42" fill="#F1F5F9" stroke={accent} strokeWidth="5" />
          <path d="M44 74 L58 64 L70 76 L83 63 L96 74" fill="none" stroke={accent} strokeWidth="4" strokeLinecap="round" />
          <circle cx="58" cy="54" r="5" fill={accent} opacity="0.4" />
          <circle cx="84" cy="94" r="6" fill={accent} opacity="0.3" />
        </g>
      ) : species === 'hopfox' ? (
        <g>
          <polygon points="36,56 48,18 68,46" fill={accent} />
          <polygon points="104,56 92,18 72,46" fill={accent} />
          <circle cx="70" cy="74" r="38" fill={accent} />
          <ellipse cx="70" cy="86" rx="26" ry="20" fill="#FFF7ED" />
          <circle cx="56" cy="70" r="5" fill="#1E293B" />
          <circle cx="84" cy="70" r="5" fill="#1E293B" />
          <circle cx="54" cy="68" r="1.8" fill="#FFFFFF" />
          <circle cx="82" cy="68" r="1.8" fill="#FFFFFF" />
          <polygon points="65,80 75,80 70,86" fill="#1E293B" />
        </g>
      ) : species === 'pulsecat' ? (
        <g>
          <polygon points="38,54 44,20 66,44" fill={accent} />
          <polygon points="102,54 96,20 74,44" fill={accent} />
          <circle cx="70" cy="74" r="37" fill={accent} />
          <ellipse cx="70" cy="84" rx="22" ry="16" fill="#E0F2FE" />
          <circle cx="56" cy="70" r="5" fill="#0F172A" />
          <circle cx="84" cy="70" r="5" fill="#0F172A" />
          <path d="M62 84 Q70 90 78 84" fill="none" stroke="#0F172A" strokeWidth="3" strokeLinecap="round" />
          <line x1="26" y1="78" x2="44" y2="80" stroke="#E0F2FE" strokeWidth="2.5" strokeLinecap="round" />
          <line x1="96" y1="80" x2="114" y2="78" stroke="#E0F2FE" strokeWidth="2.5" strokeLinecap="round" />
        </g>
      ) : species === 'bytebunny' ? (
        <g>
          <ellipse cx="52" cy="34" rx="11" ry="26" fill={accent} />
          <ellipse cx="88" cy="34" rx="11" ry="26" fill={accent} />
          <ellipse cx="52" cy="36" rx="5" ry="16" fill="#EDE9FE" />
          <ellipse cx="88" cy="36" rx="5" ry="16" fill="#EDE9FE" />
          <circle cx="70" cy="78" r="35" fill={accent} />
          <ellipse cx="70" cy="88" rx="22" ry="16" fill="#F5F3FF" />
          <circle cx="57" cy="74" r="5" fill="#1E1B4B" />
          <circle cx="83" cy="74" r="5" fill="#1E1B4B" />
          <circle cx="70" cy="83" r="4" fill="#F472B6" />
        </g>
      ) : (
        <g>
          <circle cx="70" cy="74" r="38" fill={accent} />
          <polygon points="40,46 48,26 60,42" fill={accent} />
          <polygon points="100,46 92,26 80,42" fill={accent} />
          <circle cx="55" cy="68" r="13" fill="#ECFDF5" />
          <circle cx="85" cy="68" r="13" fill="#ECFDF5" />
          <circle cx="55" cy="68" r="5.5" fill="#064E3B" />
          <circle cx="85" cy="68" r="5.5" fill="#064E3B" />
          <polygon points="64,78 76,78 70,90" fill="#F59E0B" />
        </g>
      )}
    </svg>
  );
};

export const HopPetsView: React.FC<HopPetsViewProps> = ({
  currentUser,
  onRequireAuth,
  onUserUpdated,
}) => {
  const [data, setData] = useState<PetApiPayload | null>(null);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [selectedSpecies, setSelectedSpecies] = useState<HopPetSpecies>('hopfox');
  const [petName, setPetName] = useState('');
  const [editing, setEditing] = useState(false);

  async function loadPet() {
    if (!currentUser) {
      setData(null);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const res = await apiRequest<PetApiPayload>('/api/pets/me');
      setData(res);
      if (res.pet) {
        setPetName(res.pet.name);
        setSelectedSpecies(res.pet.species);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to load your HopPet.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadPet();
  }, [currentUser?.id]);

  async function handleAdoptOrSave(e: React.FormEvent) {
    e.preventDefault();
    if (!currentUser) return onRequireAuth();
    setBusy('save');
    setError(null);
    setNotice(null);
    try {
      const endpoint = data?.pet ? '/api/pets/me' : '/api/pets/adopt';
      const method = data?.pet ? 'PATCH' : 'POST';
      const res = await apiRequest<PetApiPayload>(endpoint, {
        method,
        body: JSON.stringify({ name: petName, species: selectedSpecies }),
      });
      setData(res);
      setEditing(false);
      setNotice(
        data?.pet
          ? `Updated ${res.pet?.name}! Progress and streak safely preserved.`
          : `Welcome home, ${res.pet?.name}! Chat daily to hatch and evolve your companion.`,
      );
      if (res.user && onUserUpdated) onUserUpdated(res.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save HopPet.');
    } finally {
      setBusy(null);
    }
  }

  async function handleCare(action: 'feed' | 'play') {
    if (!currentUser) return onRequireAuth();
    setBusy(action);
    setError(null);
    setNotice(null);
    try {
      const res = await apiRequest<PetApiPayload>('/api/pets/care', {
        method: 'POST',
        body: JSON.stringify({ action }),
      });
      setData(res);
      setNotice(
        action === 'feed'
          ? `Fed ${res.pet?.name}! +${res.xpAwarded} Pet XP & +${res.hopXpAwarded} HopXP.`
          : `Played with ${res.pet?.name}! +${res.xpAwarded} Pet XP & +${res.hopXpAwarded} HopXP.`,
      );
      if (res.user && onUserUpdated) onUserUpdated(res.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to complete daily care.');
    } finally {
      setBusy(null);
    }
  }

  if (!currentUser) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-12 pb-24">
        <div className="rounded-3xl border border-[var(--hp-border-strong)] bg-gradient-to-br from-[#0B1E38] via-[#123B68]/60 to-[#071426] p-8 text-center text-white shadow-2xl">
          <PawPrint className="mx-auto h-12 w-12 text-[#00CFFF]" />
          <h1 className="mt-4 font-display text-2xl font-bold">HopPets Companions</h1>
          <p className="mt-2 text-sm text-white/75">
            Sign in to adopt, name, and grow a persistent companion pet that evolves as you message friends, comment, and check in daily.
          </p>
          <button
            type="button"
            onClick={onRequireAuth}
            className="mt-6 min-h-[44px] rounded-xl bg-[#00CFFF] px-6 text-sm font-bold text-[#071426] hover:bg-[#75AFFF]"
          >
            Sign In to Adopt a HopPet
          </button>
        </div>
      </div>
    );
  }

  const pet = data?.pet || null;
  const activeMeta =
    HOP_PET_SPECIES_LIST.find((s) => s.id === (pet?.species || selectedSpecies)) ||
    HOP_PET_SPECIES_LIST[0];

  return (
    <div className="mx-auto max-w-4xl px-4 pt-5 pb-24 lg:px-8 lg:py-8 space-y-5">
      <header className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--hp-border)] bg-[var(--hp-surface)] p-4">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#1677FF]/20 text-[#00CFFF]">
            <PawPrint className="h-5 w-5" />
          </div>
          <div>
            <h1 className="font-display text-lg font-bold text-[var(--hp-text)]">HopPets Sanctuary</h1>
            <p className="text-xs text-[var(--hp-muted)]">
              Saved permanently to your account. Grows daily through real chats, comments, and care.
            </p>
          </div>
        </div>
        {pet && !editing && (
          <button
            type="button"
            onClick={() => setEditing(true)}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-[var(--hp-border-strong)] bg-[var(--hp-bg)] px-3.5 text-xs font-semibold hover:bg-[var(--hp-surface-2)]"
          >
            <Edit3 className="h-3.5 w-3.5 text-[#00CFFF]" />
            <span>Rename / Switch</span>
          </button>
        )}
      </header>

      {error && (
        <div className="rounded-xl border border-rose-400/40 bg-rose-500/15 px-4 py-2.5 text-xs text-rose-200">
          {error}
        </div>
      )}
      {notice && (
        <div className="rounded-xl border border-emerald-400/40 bg-emerald-500/15 px-4 py-2.5 text-xs text-emerald-200">
          {notice}
        </div>
      )}

      {loading ? (
        <div className="flex min-h-[260px] items-center justify-center rounded-2xl border border-[var(--hp-border)] bg-[var(--hp-surface)] text-sm text-[var(--hp-muted)]">
          <Loader2 className="mr-2 h-5 w-5 animate-spin text-[#00CFFF]" />
          <span>Loading your companion...</span>
        </div>
      ) : !pet || editing ? (
        <form
          onSubmit={(e) => void handleAdoptOrSave(e)}
          className="rounded-2xl border border-[var(--hp-border)] bg-[var(--hp-surface)] p-5 sm:p-6 space-y-5"
        >
          <div>
            <h2 className="text-base font-bold text-[var(--hp-text)]">
              {pet ? `Customize ${pet.name}` : 'Choose Your Companion'}
            </h2>
            <p className="text-xs text-[var(--hp-muted)]">
              Pick a species and give it a unique name (2–24 characters). All pet XP and streaks save automatically.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {HOP_PET_SPECIES_LIST.map((sp) => {
              const selected = selectedSpecies === sp.id;
              return (
                <button
                  key={sp.id}
                  type="button"
                  onClick={() => setSelectedSpecies(sp.id)}
                  className={`flex items-center gap-3 rounded-2xl border p-3.5 text-left transition-colors ${
                    selected
                      ? 'border-[#00CFFF] bg-[#1677FF]/15'
                      : 'border-[var(--hp-border)] bg-[var(--hp-bg)] hover:bg-[var(--hp-surface-2)]'
                  }`}
                >
                  <div
                    className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl"
                    style={{ background: `linear-gradient(135deg, ${sp.bgFrom}, ${sp.bgTo})` }}
                  >
                    <PawPrint className="h-6 w-6" style={{ color: sp.accentHex }} />
                  </div>
                  <div className="min-w-0">
                    <div className="text-sm font-bold text-[var(--hp-text)]">{sp.label}</div>
                    <div className="text-[11px] text-[#00CFFF]">{sp.trait}</div>
                    <p className="mt-0.5 text-[11px] text-[var(--hp-muted)] line-clamp-2">{sp.tagline}</p>
                  </div>
                </button>
              );
            })}
          </div>

          <div>
            <label htmlFor="hoppet-name-input" className="block text-xs font-semibold text-[var(--hp-text)]">
              Companion Name
            </label>
            <input
              id="hoppet-name-input"
              type="text"
              minLength={2}
              maxLength={24}
              required
              value={petName}
              onChange={(e) => setPetName(e.target.value)}
              placeholder="e.g. Pixel, Nova, Mochi, Volt"
              className="mt-1.5 min-h-[42px] w-full rounded-xl border border-[var(--hp-border)] bg-[var(--hp-bg)] px-3.5 text-sm text-[var(--hp-text)] placeholder:text-[var(--hp-muted)]"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="submit"
              disabled={busy === 'save'}
              className="inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-[#1677FF] px-5 text-xs font-bold text-white hover:bg-[#1677FF]/90 disabled:opacity-50"
            >
              <Sparkles className="h-4 w-4" />
              <span>{busy === 'save' ? 'Saving...' : pet ? 'Save Changes' : 'Adopt My HopPet'}</span>
            </button>
            {pet && (
              <button
                type="button"
                onClick={() => {
                  setPetName(pet.name);
                  setSelectedSpecies(pet.species);
                  setEditing(false);
                }}
                className="min-h-[42px] rounded-xl border border-[var(--hp-border)] px-4 text-xs font-semibold text-[var(--hp-muted)] hover:text-[var(--hp-text)]"
              >
                Cancel
              </button>
            )}
          </div>
        </form>
      ) : (
        <div className="space-y-4">
          {/* Active Companion Showcase */}
          <div
            className="grid grid-cols-1 gap-6 rounded-3xl border border-[#00CFFF]/35 p-6 text-white shadow-2xl sm:grid-cols-[220px_1fr] items-center"
            style={{
              background: `linear-gradient(135deg, ${activeMeta.bgFrom} 0%, #081526 55%, ${activeMeta.bgTo} 100%)`,
            }}
          >
            <div className="flex flex-col items-center justify-center">
              <PetAvatarSvg
                species={pet.species}
                stageId={pet.stageId}
                accent={activeMeta.accentHex}
              />
              <span
                className="mt-2 rounded-lg border px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider"
                style={{
                  borderColor: `${activeMeta.accentHex}66`,
                  color: activeMeta.accentHex,
                  backgroundColor: `${activeMeta.accentHex}22`,
                }}
              >
                {data?.progress?.stage.label || pet.stageId}
              </span>
            </div>

            <div className="space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <h2 className="font-display text-3xl font-bold">{pet.name}</h2>
                  <p className="text-xs text-white/75">
                    {activeMeta.label} · Favorite treat: {activeMeta.favoriteFood}
                  </p>
                </div>
                <div className="inline-flex items-center gap-1.5 rounded-xl border border-amber-400/40 bg-amber-500/15 px-3 py-1.5 font-mono-nums text-xs font-bold text-amber-300">
                  <Flame className="h-4 w-4" />
                  <span>{pet.dailyStreak}d Streak</span>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2.5">
                <div className="rounded-xl border border-white/15 bg-black/30 p-3">
                  <div className="font-mono-nums text-lg font-bold text-[#00CFFF]">Lv. {pet.level}</div>
                  <div className="text-[10px] text-white/70">{pet.xp} Pet XP</div>
                </div>
                <div className="rounded-xl border border-white/15 bg-black/30 p-3">
                  <div className="flex items-center gap-1 font-mono-nums text-lg font-bold text-rose-300">
                    <Heart className="h-4 w-4 fill-rose-400 text-rose-400" />
                    <span>{pet.happiness}%</span>
                  </div>
                  <div className="text-[10px] text-white/70">Happiness</div>
                </div>
                <div className="rounded-xl border border-white/15 bg-black/30 p-3">
                  <div className="font-mono-nums text-lg font-bold text-emerald-300">
                    {pet.totalMessagesFed}
                  </div>
                  <div className="text-[10px] text-white/70">Chats Logged</div>
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-[11px] font-mono-nums text-white/80">
                  <span>
                    {data?.progress?.nextStage
                      ? `Next evolution: ${data.progress.nextStage.label} (${data.progress.nextStage.minXp} XP)`
                      : 'Max Evolution Reached!'}
                  </span>
                  <span>{data?.progress?.progressPct ?? 0}%</span>
                </div>
                <div className="h-2.5 overflow-hidden rounded-full bg-black/40">
                  <div
                    className="h-full rounded-full transition-all duration-500"
                    style={{
                      width: `${data?.progress?.progressPct ?? 0}%`,
                      backgroundColor: activeMeta.accentHex,
                    }}
                  />
                </div>
              </div>

              <div className="flex flex-wrap gap-2 pt-1">
                <button
                  type="button"
                  disabled={!data?.canFeedToday || busy === 'feed'}
                  onClick={() => void handleCare('feed')}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[#00CFFF] px-4 text-xs font-bold text-[#06101F] hover:bg-[#75AFFF] disabled:bg-white/15 disabled:text-white/60"
                >
                  <Utensils className="h-3.5 w-3.5" />
                  <span>{data?.canFeedToday ? 'Feed Daily (+15 XP)' : 'Fed Today'}</span>
                </button>
                <button
                  type="button"
                  disabled={!data?.canPlayToday || busy === 'play'}
                  onClick={() => void handleCare('play')}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-white/25 bg-white/10 px-4 text-xs font-bold text-white hover:bg-white/20 disabled:opacity-50"
                >
                  <Gamepad2 className="h-3.5 w-3.5" />
                  <span>{data?.canPlayToday ? 'Play Daily (+15 XP)' : 'Played Today'}</span>
                </button>
                <span
                  className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border px-3.5 text-xs font-semibold ${
                    data?.gotChatBonusToday
                      ? 'border-emerald-400/40 bg-emerald-500/20 text-emerald-200'
                      : 'border-white/15 bg-black/30 text-white/75'
                  }`}
                >
                  {data?.gotChatBonusToday ? (
                    <CheckCircle2 className="h-3.5 w-3.5" />
                  ) : (
                    <MessageCircleHeart className="h-3.5 w-3.5 text-[#00CFFF]" />
                  )}
                  <span>
                    {data?.gotChatBonusToday
                      ? 'Daily Chat Bonus Earned (+25 XP)'
                      : 'Message a friend or comment for +25 XP'}
                  </span>
                </span>
              </div>
            </div>
          </div>

          {/* Evolution Roadmap */}
          <section className="rounded-2xl border border-[var(--hp-border)] bg-[var(--hp-surface)] p-4 sm:p-5">
            <h3 className="text-sm font-bold text-[var(--hp-text)]">Evolution Stages</h3>
            <div className="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-5">
              {HOP_PET_STAGES.map((st) => {
                const unlocked = pet.xp >= st.minXp;
                return (
                  <div
                    key={st.id}
                    className={`rounded-xl border p-3 text-xs ${
                      unlocked
                        ? 'border-[#00CFFF]/40 bg-[#1677FF]/15 text-[var(--hp-text)]'
                        : 'border-[var(--hp-border)] bg-[var(--hp-bg)] text-[var(--hp-muted)] opacity-70'
                    }`}
                  >
                    <div className="font-bold">{st.label}</div>
                    <div className="font-mono-nums text-[10px] text-[#00CFFF]">{st.minXp} XP</div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Recent Care History */}
          {pet.history && pet.history.length > 0 && (
            <section className="rounded-2xl border border-[var(--hp-border)] bg-[var(--hp-surface)] p-4 sm:p-5">
              <h3 className="text-sm font-bold text-[var(--hp-text)]">Companion Memory Log</h3>
              <ul className="mt-3 divide-y divide-[var(--hp-border)] text-xs">
                {pet.history.slice(0, 8).map((item, idx) => (
                  <li key={`${item.date}-${idx}`} className="flex items-center justify-between py-2">
                    <span className="text-[var(--hp-text)]">{item.action}</span>
                    <span className="font-mono-nums text-[var(--hp-muted)]">
                      {item.xpDelta > 0 ? `+${item.xpDelta} XP · ` : ''}
                      {item.date}
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
      )}
    </div>
  );
};
