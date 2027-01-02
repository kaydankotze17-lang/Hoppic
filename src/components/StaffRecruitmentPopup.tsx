/**
 * @file src/components/StaffRecruitmentPopup.tsx
 * @description Animated recruitment popup highlighting "We're Hiring — 16+ Welcome!" with
 * Lucide icons, role perks, dwell timer, 7-day dismiss cooldown, and direct CTA to the
 * dedicated full-page Staff Applications view.
 */

import React, { useState } from 'react';
import {
  ArrowRight,
  Briefcase,
  X,
} from 'lucide-react';

const DISMISS_KEY = 'hoppic_staff_recruit_dismissed_at';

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
  // Never interrupt users with an arrival popup over the feed or comments panel;
  // staff applications stay one click away under More -> Apply for Staff.
  const [visible, setVisible] = useState(false);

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
      aria-label="Apply for HopPic staff"
      className={`${
        suppressOnMobile ? 'hidden lg:block ' : ''
      }hp-popup-rise fixed bottom-20 right-4 z-40 w-[calc(100vw-2rem)] max-w-sm overflow-hidden rounded-2xl border border-[var(--hp-border-strong)] bg-[var(--hp-surface)] shadow-2xl sm:bottom-6 sm:right-6`}
    >
      <div className="p-5">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--hp-surface-2)] text-[var(--hp-text)]">
              <Briefcase className="h-5 w-5" />
            </div>
            <div>
              <p className="text-[11px] font-medium text-[var(--hp-muted)]">16+ welcome · Volunteer &amp; staff</p>
              <h2 className="font-display text-base font-bold leading-tight text-[var(--hp-text)]">
                Join the HopPic team
              </h2>
            </div>
          </div>
          <button
            type="button"
            onClick={handleDismiss}
            aria-label="Dismiss hiring notice"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[var(--hp-muted)] hover:bg-[var(--hp-surface-2)] hover:text-[var(--hp-text)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <p className="mt-3 text-xs leading-relaxed text-[var(--hp-muted)]">
          Help keep HopPic welcoming across moderation and community roles for members aged 16 and older.
        </p>

        <div className="mt-4 flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              handleDismiss();
              onApply();
            }}
            className="inline-flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-[var(--hp-accent)] px-4 text-xs font-semibold text-[var(--hp-accent-text)] transition-opacity hover:opacity-90 whitespace-nowrap"
          >
            <span>Open Applications</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={handleDismiss}
            className="min-h-[40px] rounded-xl border border-[var(--hp-border)] px-3.5 text-xs font-medium text-[var(--hp-muted)] hover:text-[var(--hp-text)] whitespace-nowrap"
          >
            Later
          </button>
        </div>
      </div>
    </aside>
  );
};
