/**
 * @file src/components/ProfileBadges.tsx
 * @description Upgraded animated Level, Evolution, Streak Flame, and XP Progress bar components
 * using pure GPU-accelerated CSS keyframes (zero runtime hook mismatch).
 */

import React from 'react';
import {
  Award,
  Crown,
  Flame,
  Shield,
  Sparkles,
  Star,
  Trophy,
  Zap,
} from 'lucide-react';
import type { PublicUserSummary } from '../shared/types';
import { AccountAgeBadgePill } from './AccountAgeBadgePill';

interface ProfileBadgesProps {
  profile: PublicUserSummary;
  isOwnProfile?: boolean;
  onSelectXp?: () => void;
  onSelectEvolution?: () => void;
  onSelectStreaks?: () => void;
}

function getLevelTier(level: number): {
  label: string;
  accentClass: string;
  icon: typeof Award;
  shimmer: boolean;
} {
  if (level >= 25) {
    return {
      label: 'Mythic',
      accentClass:
        'border-amber-300/60 bg-gradient-to-r from-amber-500/25 via-yellow-400/20 to-orange-500/25 text-amber-200',
      icon: Crown,
      shimmer: true,
    };
  }
  if (level >= 15) {
    return {
      label: 'Legend',
      accentClass:
        'border-fuchsia-400/55 bg-gradient-to-r from-fuchsia-500/25 to-cyan-500/20 text-fuchsia-200',
      icon: Trophy,
      shimmer: true,
    };
  }
  if (level >= 10) {
    return {
      label: 'Elite',
      accentClass:
        'border-cyan-300/55 bg-gradient-to-r from-cyan-500/25 to-blue-500/25 text-cyan-200',
      icon: Star,
      shimmer: true,
    };
  }
  if (level >= 5) {
    return {
      label: 'Rising',
      accentClass:
        'border-sky-400/50 bg-sky-500/20 text-sky-200',
      icon: Zap,
      shimmer: false,
    };
  }
  return {
    label: 'Starter',
    accentClass:
      'border-[var(--hp-border-strong)] bg-[var(--hp-brand-soft)] text-[var(--hp-cyan)]',
    icon: Award,
    shimmer: false,
  };
}

export const ProfileBadges: React.FC<ProfileBadgesProps> = ({
  profile,
  isOwnProfile = false,
  onSelectXp,
  onSelectEvolution,
  onSelectStreaks,
}) => {
  const xp = profile.hopXp;
  const level = xp?.level ?? 1;
  const tier = getLevelTier(level);
  const LevelIcon = tier.icon;

  // Estimate progress inside current level using nextLevelXp if available
  const xpTotal = xp?.xp ?? 0;
  const progressPct = (() => {
    if (!xp) return 0;
    const rawAny = xp as unknown as {
      progressPct?: number;
      currentLevelXp?: number;
      nextLevelXp?: number;
    };
    if (typeof rawAny.progressPct === 'number') {
      return Math.max(4, Math.min(100, Math.round(rawAny.progressPct)));
    }
    if (
      typeof rawAny.currentLevelXp === 'number' &&
      typeof rawAny.nextLevelXp === 'number' &&
      rawAny.nextLevelXp > rawAny.currentLevelXp
    ) {
      return Math.max(
        4,
        Math.min(
          100,
          Math.round(
            ((xpTotal - rawAny.currentLevelXp) /
              (rawAny.nextLevelXp - rawAny.currentLevelXp)) *
              100,
          ),
        ),
      );
    }
    return Math.max(8, Math.min(96, (xpTotal % 250) / 2.5));
  })();

  const streakDays = profile.hopEvolution?.streakDays ?? 0;

  return (
    <div className="mt-2.5 flex w-full max-w-md flex-col items-center gap-2">
      {/* Compact Single-Row Scrollable Badge Strip */}
      <div className="flex w-full items-center justify-start sm:justify-center gap-1.5 overflow-x-auto no-scrollbar px-1">
        {xp && (
          <button
            type="button"
            onClick={onSelectXp}
            title={`Level ${level} · ${tier.label} · ${xpTotal} HopXP`}
            className={`inline-flex shrink-0 items-center gap-1 rounded-md border px-2 py-0.5 font-mono-nums text-[11px] font-bold transition-colors ${
              tier.accentClass
            } ${level >= 5 ? 'hp-xp-glow' : ''}`}
          >
            <LevelIcon className="h-3 w-3 shrink-0" />
            <span>Lv.{level}</span>
            <span className="text-[10px] font-medium opacity-80">{tier.label}</span>
          </button>
        )}

        {profile.hopEvolution && (
          <button
            type="button"
            onClick={onSelectEvolution}
            title={`HopEvolution Stage: ${profile.hopEvolution.stageName}`}
            className="inline-flex shrink-0 items-center gap-1 rounded-md border border-[var(--hp-border)] bg-[var(--hp-surface-2)]/70 px-2 py-0.5 text-[11px] font-medium text-[var(--hp-text)] hover:border-[var(--hp-cyan)]"
          >
            <Sparkles className="h-3 w-3 text-[var(--hp-cyan)]" />
            <span>{profile.hopEvolution.stageName}</span>
          </button>
        )}

        {streakDays > 0 && (
          <button
            type="button"
            onClick={() => {
              if (isOwnProfile) onSelectStreaks?.();
            }}
            title={`${streakDays}-day active HopStreak`}
            className="inline-flex shrink-0 items-center gap-1 rounded-md border border-amber-400/40 bg-amber-500/12 px-2 py-0.5 font-mono-nums text-[11px] font-bold text-amber-300"
          >
            <Flame className="hp-flame-flicker h-3 w-3 text-amber-400" />
            <span>{streakDays}d</span>
          </button>
        )}

        {profile.accountAgeBadge && (
          <span className="shrink-0">
            <AccountAgeBadgePill badge={profile.accountAgeBadge} compact />
          </span>
        )}

        {profile.hopXp?.featuredAchievements.map((ach) => (
          <span
            key={ach.id}
            title={`${ach.name} (${ach.rarity})`}
            className={`inline-flex shrink-0 items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-medium ${
              ach.rarity === 'epic' || ach.rarity === 'rare'
                ? 'border-amber-400/35 bg-amber-500/10 text-amber-200'
                : 'border-[var(--hp-border)] bg-[var(--hp-bg)] text-[var(--hp-muted)]'
            }`}
          >
            <Trophy className="h-2.5 w-2.5 shrink-0 text-[var(--hp-cyan)]" />
            <span>{ach.name}</span>
          </span>
        ))}

        {profile.badges?.map((b) => (
          <span
            key={b.id}
            title={b.description}
            className="inline-flex shrink-0 items-center gap-1 rounded-md border border-[var(--hp-border)] bg-[var(--hp-bg)] px-2 py-0.5 text-[11px] font-medium text-[var(--hp-text)]"
          >
            <Star className="h-2.5 w-2.5 shrink-0 text-[var(--hp-brand)]" />
            <span>{b.label}</span>
          </span>
        ))}

        {profile.teams?.map((team) => (
          <span
            key={team}
            className="inline-flex shrink-0 items-center gap-1 rounded-md border border-[var(--hp-border)] bg-[var(--hp-surface-2)]/60 px-2 py-0.5 text-[11px] text-[var(--hp-muted)]"
          >
            <Shield className="h-2.5 w-2.5 shrink-0" />
            <span className="capitalize">{team.replace(/_/g, ' ')}</span>
          </span>
        ))}
      </div>

      {/* Slim Animated Level XP Bar */}
      {xp && (
        <button
          type="button"
          onClick={onSelectXp}
          className="group w-full max-w-[260px] space-y-1 text-left"
          title="View HopXP breakdown and milestones"
        >
          <div className="flex items-center justify-between text-[10px] font-medium text-[var(--hp-muted)]">
            <span className="inline-flex items-center gap-1">
              <Zap className="h-2.5 w-2.5 text-[var(--hp-cyan)]" />
              <span className="font-mono-nums font-semibold text-[var(--hp-text)]">
                {xpTotal.toLocaleString()} XP
              </span>
            </span>
            <span className="font-mono-nums group-hover:text-[var(--hp-cyan)]">
              Lv.{level + 1} · {Math.round(progressPct)}%
            </span>
          </div>
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/10">
            <div
              className="hp-badge-shimmer h-full rounded-full bg-gradient-to-r from-[#1677FF] via-[#00CFFF] to-[#63E6FF] transition-all duration-500"
              style={{ width: `${progressPct}%` }}
            />
          </div>
        </button>
      )}
    </div>
  );
};
