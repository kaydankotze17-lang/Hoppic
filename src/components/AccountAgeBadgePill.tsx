/**
 * @file src/components/AccountAgeBadgePill.tsx
 * @description Upgraded verified server-computed Account Age Badge with tier icon, subtle shimmer, & join date tooltip.
 */

import React from 'react';
import { Award, Calendar, Clock, Crown, ShieldCheck, Sparkles } from 'lucide-react';
import type { AccountAgeBadge } from '../shared/types';

interface AccountAgeBadgePillProps {
  badge?: AccountAgeBadge | null;
  compact?: boolean;
}

const ICON_MAP = {
  sparkles: Sparkles,
  clock: Clock,
  calendar: Calendar,
  shield: ShieldCheck,
  award: Award,
  crown: Crown,
} as const;

export const AccountAgeBadgePill: React.FC<AccountAgeBadgePillProps> = ({
  badge,
  compact = false,
}) => {
  if (!badge) return null;
  const Icon = ICON_MAP[badge.iconKey] || Clock;
  const joinedLabel = badge.joinedAt ? badge.joinedAt.slice(0, 10) : '';
  const isVeteran = badge.daysOld >= 180;

  return (
    <span
      title={`Verified HopPic account age: ${badge.daysOld} days (joined ${joinedLabel})`}
      className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-0.5 text-[11px] font-semibold whitespace-nowrap shrink-0 transition-transform hover:scale-[1.03] ${
        isVeteran ? 'hp-badge-shimmer' : ''
      }`}
      style={{
        borderColor: `${badge.colorHex}66`,
        backgroundColor: `${badge.colorHex}1C`,
        color: badge.colorHex,
      }}
    >
      <Icon className="h-3.5 w-3.5 shrink-0" />
      <span>{compact ? badge.shortLabel : badge.label}</span>
    </span>
  );
};
