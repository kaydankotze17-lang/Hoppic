/**
 * @file src/components/StaffRecruitmentPopup.tsx
 * @description Animated recruitment popup highlighting "We're Hiring — 16+ Welcome!" with
 * Lucide icons, role perks, dwell timer, 7-day dismiss cooldown, and direct CTA to the
 * dedicated full-page Staff Applications view.
 */

import React, { useEffect, useState } from 'react';
import {
  ArrowRight,
  Briefcase,
  CheckCircle2,
  ShieldCheck,
  Sparkles,
  Users,
  X,
} from 'lucide-react';

const DISMISS_KEY = 'hoppic_staff_recruit_dismissed_at';
const VISIT_COUNT_KEY = 'hoppic_staff_recruit_visits';
const COOLDOWN_MS = 7 * 24 * 60 * 60 * 1000;

export interface StaffRecruitmentPopupProps {
  isAlreadyStaff: boolean;
  onApply: () => void;
  suppressOnMobile?: boolean;
}

export const StaffRecruitmentPopup: React.FC<StaffRecruitmentPopupProps> = ({
  isAlreadyStaff,
  onApply,
  suppressOnMobile = false,
}) => {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (isAlreadyStaff) return;
    try {
      const dismissedAt = Number(localStorage.getItem(DISMISS_KEY) || 0);
      if (dismissedAt && Date.now() - dismissedAt < COOLDOWN_MS) {
        return;
      }
      const visits = Number(localStorage.getItem(VISIT_COUNT_KEY) || 0) + 1;
      localStorage.setItem(VISIT_COUNT_KEY, String(visits));
      const dwellMs = visits >= 2 ? 5_000 : 8_000;
      const timer = window.setTimeout(() => {
        setVisible(true);
      }, dwellMs);
      return () => window.clearTimeout(timer);
    } catch {
      return;
    }
  }, [isAlreadyStaff]);

  const handleDismiss = () => {
    setVisible(false);
    try {
      localStorage.setItem(DISMISS_KEY, String(Date.now()));
    } catch {
      // ignore storage failure
    }
  };

  if (!visible || isAlreadyStaff) return null;

  return (
    <aside
      role="dialog"
      aria-label="We're hiring HopPic staff — 16+ welcome"
      className={`${
        suppressOnMobile ? 'hidden lg:block ' : ''
      }hp-popup-rise fixed bottom-20 right-4 z-40 w-[calc(100vw-2rem)] max-w-sm overflow-hidden rounded-2xl border border-[#00CFFF]/45 bg-[var(--hp-surface)] shadow-2xl sm:bottom-6 sm:right-6`}
    >
      {/* Glowing Top Strip */}
      <div className="h-1 w-full bg-gradient-to-r from-[#1677FF] via-[#00CFFF] to-[#63E6FF]" />

      <div className="p-5">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="hp-badge-shimmer flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[#00CFFF]/40 bg-gradient-to-br from-[#1677FF]/30 to-[#00CFFF]/20 text-[#00CFFF]">
              <Briefcase className="h-5 w-5" />
            </div>
            <div>
              <div className="inline-flex items-center gap-1 rounded-md border border-emerald-400/45 bg-emerald-500/15 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-emerald-300">
                <Sparkles className="h-3 w-3" />
                <span>16+ Welcome</span>
              </div>
              <h2 className="mt-1 font-display text-lg font-bold leading-tight text-[var(--hp-text)]">
                We&apos;re Hiring!
              </h2>
            </div>
          </div>
          <button
            type="button"
            onClick={handleDismiss}
            aria-label="Dismiss hiring notice"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[var(--hp-border)] text-[var(--hp-muted)] hover:bg-[var(--hp-surface-2)] hover:text-[var(--hp-text)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <p className="mt-3 text-xs leading-relaxed text-[var(--hp-muted)]">
          Join the HopPic team! We welcome responsible creators and community members aged{' '}
          <strong className="text-[var(--hp-text)]">16 and older</strong> to help keep HopPic safe, welcoming, and fun.
        </p>

        <div className="mt-3 grid grid-cols-2 gap-1.5 text-[11px] text-[var(--hp-text)]">
          <div className="flex items-center gap-1.5 rounded-lg border border-[var(--hp-border)] bg-[var(--hp-bg)] px-2.5 py-1.5">
            <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-[#00CFFF]" />
            <span>Moderation</span>
          </div>
          <div className="flex items-center gap-1.5 rounded-lg border border-[var(--hp-border)] bg-[var(--hp-bg)] px-2.5 py-1.5">
            <Users className="h-3.5 w-3.5 shrink-0 text-[#00CFFF]" />
            <span>Community</span>
          </div>
        </div>

        <p className="mt-2.5 flex items-center gap-1.5 text-[11px] text-[var(--hp-muted)]">
          <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
          <span>16–17 welcome with parent/guardian awareness</span>
        </p>

        <div className="mt-4 flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              handleDismiss();
              onApply();
            }}
            className="inline-flex min-h-[42px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-[#1677FF] to-[#00A8E8] px-4 text-xs font-bold text-white shadow-lg transition-opacity hover:opacity-95 whitespace-nowrap"
          >
            <span>Open Applications</span>
            <ArrowRight className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={handleDismiss}
            className="min-h-[42px] rounded-xl border border-[var(--hp-border)] px-3.5 text-xs font-medium text-[var(--hp-muted)] hover:text-[var(--hp-text)] whitespace-nowrap"
          >
            Later
          </button>
        </div>
      </div>
    </aside>
  );
};
