/**
 * @file src/components/AccountAgeBadgePill.tsx
 * @description Verified server-computed Account Age Badge with Lucide icon & join date tooltip.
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

  return (
    <span
      title={`Verified HopPic account age: ${badge.daysOld} days (joined ${joinedLabel})`}
      className="inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[10px] font-semibold whitespace-nowrap shrink-0"
      style={{
        borderColor: `${badge.colorHex}55`,
        backgroundColor: `${badge.colorHex}18`,
        color: badge.colorHex,
      }}
    >
      <Icon className="h-3 w-3 shrink-0" />
      <span>{compact ? badge.shortLabel : badge.label}</span>
    </span>
  );
};
