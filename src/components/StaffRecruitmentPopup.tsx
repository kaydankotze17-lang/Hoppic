/**
 * @file src/components/StaffRecruitmentPopup.tsx
 * @description Dwell-gated (>= 10s + cooldown memory) optional recruitment notice inviting responsible
 * members aged 16+ to apply for HopPic Staff. Never shown on arrival or every visit.
 */

import React, { useEffect, useState } from 'react';

const DISMISS_KEY = 'hoppic_staff_recruit_dismissed_at';
const VISIT_COUNT_KEY = 'hoppic_staff_recruit_visits';
const COOLDOWN_MS = 7 * 24 * 60 * 60 * 1000;

export interface StaffRecruitmentPopupProps {
  isAlreadyStaff: boolean;
  onApply: () => void;
}

export const StaffRecruitmentPopup: React.FC<StaffRecruitmentPopupProps> = ({
  isAlreadyStaff,
  onApply,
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
      // Show occasionally (after >= 12s dwell on 2nd+ session, or 18s dwell once) without firing on immediate arrival
      const dwellMs = visits >= 2 ? 12_000 : 18_000;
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
      aria-label="Help shape HopPic"
      className="fixed bottom-20 right-4 z-40 w-[calc(100vw-2rem)] max-w-md hp-panel-surface rounded-2xl border border-[var(--hp-border-strong)] p-5 shadow-2xl sm:bottom-6 sm:right-6"
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="font-display text-lg font-semibold text-[var(--hp-text)]">
            Help shape HopPic.
          </h2>
          <p className="mt-1.5 text-sm leading-relaxed text-[var(--hp-muted)]">
            We’re looking for trustworthy, responsible people aged 16 or older who want to help build a welcoming online community.
          </p>
        </div>
        <button
          type="button"
          onClick={handleDismiss}
          aria-label="Dismiss staff recruitment notice"
          className="min-h-[40px] min-w-[40px] rounded-lg text-[var(--hp-muted)] hover:bg-[var(--hp-surface-2)] hover:text-[var(--hp-text)]"
        >
          ✕
        </button>
      </div>

      <ul className="mt-3 grid grid-cols-1 gap-1.5 text-xs text-[var(--hp-text)] sm:grid-cols-2">
        <li>· Responsible decision-making</li>
        <li>· Respectful communication</li>
        <li>· Reliability</li>
        <li>· Fair moderation</li>
        <li>· Teamwork</li>
      </ul>

      <div className="mt-4 flex flex-wrap gap-2.5">
        <button
          type="button"
          onClick={() => {
            handleDismiss();
            onApply();
          }}
          className="min-h-[44px] flex-1 rounded-xl bg-[var(--hp-brand)] px-4 py-2 text-sm font-medium text-white hover:opacity-90 whitespace-nowrap"
        >
          Apply for Staff
        </button>
        <button
          type="button"
          onClick={handleDismiss}
          className="min-h-[44px] rounded-xl border border-[var(--hp-border-strong)] px-4 py-2 text-sm font-medium text-[var(--hp-muted)] hover:text-[var(--hp-text)] whitespace-nowrap"
        >
          Maybe Later
        </button>
      </div>
    </aside>
  );
};
