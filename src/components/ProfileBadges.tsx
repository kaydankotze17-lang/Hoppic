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
    <div className="mt-3 flex flex-col items-center gap-2.5 w-full max-w-md">
      {/* Primary Badge Strip */}
      <div className="flex flex-wrap items-center justify-center gap-2">
        {xp && (
          <button
            type="button"
            onClick={onSelectXp}
            title={`Level ${level} · ${tier.label} · ${xpTotal} HopXP`}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-0.5 font-mono-nums text-xs font-bold transition-transform hover:scale-[1.04] ${
              tier.accentClass
            } ${tier.shimmer ? 'hp-badge-shimmer' : ''} ${level >= 5 ? 'hp-xp-glow' : ''}`}
          >
            <LevelIcon className="h-3.5 w-3.5 shrink-0" />
            <span>Lv. {level}</span>
            <span className="text-[10px] font-semibold opacity-80">{tier.label}</span>
          </button>
        )}

        {profile.hopEvolution && (
          <button
            type="button"
            onClick={onSelectEvolution}
            title={`HopEvolution Stage: ${profile.hopEvolution.stageName}`}
            className="hp-badge-shimmer inline-flex items-center gap-1.5 rounded-lg border border-[var(--hp-border-strong)] bg-[var(--hp-surface-2)] px-2.5 py-0.5 text-xs font-semibold text-[var(--hp-text)] transition-transform hover:scale-[1.04] hover:border-[var(--hp-cyan)]"
          >
            <Sparkles className="h-3.5 w-3.5 text-[var(--hp-cyan)]" />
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
            className="inline-flex items-center gap-1.5 rounded-lg border border-amber-400/50 bg-amber-500/15 px-2.5 py-0.5 font-mono-nums text-xs font-bold text-amber-300 transition-transform hover:scale-[1.04]"
          >
            <Flame className="hp-flame-flicker h-3.5 w-3.5 text-amber-400" />
            <span>{streakDays}d streak</span>
          </button>
        )}

        {profile.accountAgeBadge && (
          <AccountAgeBadgePill badge={profile.accountAgeBadge} />
        )}
      </div>

      {/* Animated Level XP Progress Bar */}
      {xp && (
        <button
          type="button"
          onClick={onSelectXp}
          className="group w-full max-w-xs space-y-1 text-left"
          title="View HopXP breakdown and milestones"
        >
          <div className="flex items-center justify-between text-[10px] font-medium text-[var(--hp-muted)]">
            <span className="inline-flex items-center gap-1">
              <Zap className="h-3 w-3 text-[var(--hp-cyan)]" />
              <span className="font-mono-nums font-semibold text-[var(--hp-text)]">
                {xpTotal.toLocaleString()} HopXP
              </span>
            </span>
            <span className="font-mono-nums group-hover:text-[var(--hp-cyan)]">
              Lv. {level + 1} next · {Math.round(progressPct)}%
            </span>
          </div>
          <div className="h-2 w-full overflow-hidden rounded-full border border-[var(--hp-border)] bg-[var(--hp-bg)]">
            <div
              className="hp-badge-shimmer h-full rounded-full bg-gradient-to-r from-[#1677FF] via-[#00CFFF] to-[#63E6FF] transition-all duration-500"
              style={{ width: `${progressPct}%` }}
            />
          </div>
        </button>
      )}

      {/* Featured Achievements, Staff & Team Badges */}
      {((profile.badges && profile.badges.length > 0) ||
        (profile.teams && profile.teams.length > 0) ||
        (profile.hopXp?.featuredAchievements && profile.hopXp.featuredAchievements.length > 0)) && (
        <div className="flex flex-wrap justify-center gap-1.5 text-[11px]">
          {profile.hopXp?.featuredAchievements.map((ach) => (
            <span
              key={ach.id}
              title={`${ach.name} (${ach.rarity})`}
              className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-0.5 font-medium ${
                ach.rarity === 'epic' || ach.rarity === 'rare'
                  ? 'hp-badge-shimmer border-amber-400/45 bg-amber-500/12 text-amber-200'
                  : 'border-[var(--hp-border-strong)] bg-[var(--hp-surface-2)]/70 text-[var(--hp-text)]'
              }`}
            >
              <Trophy className="h-3 w-3 shrink-0 text-[var(--hp-cyan)]" />
              <span>{ach.name}</span>
            </span>
          ))}
          {profile.badges?.map((b) => (
            <span
              key={b.id}
              title={b.description}
              className="inline-flex items-center gap-1 rounded-lg border border-[var(--hp-border-strong)] bg-[var(--hp-bg)] px-2.5 py-0.5 font-medium text-[var(--hp-text)]"
            >
              <Star className="h-3 w-3 shrink-0 text-[var(--hp-brand)]" />
              <span>{b.label}</span>
            </span>
          ))}
          {profile.teams?.map((team) => (
            <span
              key={team}
              className="inline-flex items-center gap-1 rounded-lg border border-[var(--hp-border)] bg-[var(--hp-surface-2)] px-2.5 py-0.5 text-[var(--hp-muted)]"
            >
              <Shield className="h-3 w-3 shrink-0" />
              <span className="capitalize">{team.replace(/_/g, ' ')}</span>
            </span>
          ))}
        </div>
      )}
    </div>
  );
};
