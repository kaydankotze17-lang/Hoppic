/**
 * @file src/components/LivePopupsOverlay.tsx
 * @description Sleek, spring-animated live toast notifications for incoming likes/messages
 * and immediate Staff Announcement modal (the old "While You Were Away" modal has been removed).
 */

import React from 'react';
import {
  AlertTriangle,
  Heart,
  Megaphone,
  MessageCircle,
  Sparkles,
  X,
} from 'lucide-react';
import type { PlatformConfigState } from '../shared/types';

export interface LiveToastItem {
  id: string;
  kind: 'message' | 'like' | 'info';
  title: string;
  body: string;
  actionTab?: 'inbox' | 'profile' | 'home';
  videoId?: string;
}

interface LivePopupsOverlayProps {
  toasts: LiveToastItem[];
  onDismissToast: (id: string) => void;
  onClickToast: (toast: LiveToastItem) => void;
  activeAnnouncement: NonNullable<PlatformConfigState['liveAnnouncement']> | null;
  onDismissAnnouncement: () => void;
}

export const LivePopupsOverlay: React.FC<LivePopupsOverlayProps> = ({
  toasts,
  onDismissToast,
  onClickToast,
  activeAnnouncement,
  onDismissAnnouncement,
}) => {
  return (
    <>
      {/* Sleek floating live toasts for Likes & Messages */}
      {toasts.length > 0 && (
        <div
          aria-live="polite"
          className="fixed right-3 top-3 z-[85] flex w-[min(92vw,340px)] flex-col gap-2 sm:right-5 sm:top-5"
        >
          {toasts.map((toast) => {
            const isLike = toast.kind === 'like';
            const isMsg = toast.kind === 'message';
            return (
              <div
                key={toast.id}
                role="status"
                className="hp-toast-in group flex items-center gap-3 rounded-2xl border border-[var(--hp-border-strong)] bg-[var(--hp-surface)] px-3.5 py-3 text-[var(--hp-text)] shadow-[0_18px_48px_-12px_rgba(0,0,0,0.6)] transition-transform duration-200 hover:-translate-y-0.5"
              >
                <button
                  type="button"
                  onClick={() => onClickToast(toast)}
                  className="flex min-w-0 flex-1 items-center gap-3 text-left"
                >
                  <div
                    className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
                      isLike
                        ? 'bg-rose-500/20 text-rose-400'
                        : isMsg
                        ? 'bg-[var(--hp-surface-2)] text-[var(--hp-text)]'
                        : 'bg-amber-500/20 text-amber-300'
                    }`}
                  >
                    {isLike ? (
                      <Heart className="h-4 w-4 fill-current" />
                    ) : isMsg ? (
                      <MessageCircle className="h-4 w-4" />
                    ) : (
                      <Sparkles className="h-4 w-4" />
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-[13px] font-semibold tracking-tight text-[var(--hp-text)]">
                      {toast.title}
                    </div>
                    <p className="mt-0.5 line-clamp-2 text-[11px] leading-snug text-[var(--hp-muted)]">
                      {toast.body}
                    </p>
                  </div>
                </button>
                <button
                  type="button"
                  aria-label="Dismiss notification"
                  onClick={() => onDismissToast(toast.id)}
                  className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-[var(--hp-muted)] transition hover:bg-[var(--hp-surface-2)] hover:text-[var(--hp-text)]"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            );
          })}
        </div>
      )}

      {/* Smooth Staff Announcement Modal */}
      {activeAnnouncement && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="staff-live-announcement-title"
          className="hp-backdrop-in fixed inset-0 z-[120] flex items-center justify-center overflow-y-auto bg-black/75 p-4 backdrop-blur-sm"
        >
          <div className="hp-modal-in relative my-auto w-full max-w-md overflow-hidden rounded-[28px] border border-[var(--hp-border-strong)] bg-[var(--hp-surface)] p-6 text-[var(--hp-text)] shadow-[0_32px_80px_-20px_rgba(0,0,0,0.8)]">
            <div
              className={`pointer-events-none absolute -right-12 -top-12 h-40 w-40 rounded-full blur-3xl ${
                activeAnnouncement.severity === 'urgent'
                  ? 'bg-rose-500/20'
                  : activeAnnouncement.severity === 'celebration'
                  ? 'bg-emerald-500/20'
                  : 'bg-white/10'
              }`}
            />

            <button
              type="button"
              aria-label="Close staff announcement"
              onClick={onDismissAnnouncement}
              className="absolute right-4 top-4 flex h-8 w-8 items-center justify-center rounded-full bg-[var(--hp-surface-2)] text-[var(--hp-muted)] transition hover:text-[var(--hp-text)]"
            >
              <X className="h-4 w-4" />
            </button>

            <div className="relative flex items-center gap-3.5">
              <div
                className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl ${
                  activeAnnouncement.severity === 'urgent'
                    ? 'bg-rose-500/20 text-rose-300'
                    : activeAnnouncement.severity === 'celebration'
                    ? 'bg-emerald-500/20 text-emerald-300'
                    : 'bg-[var(--hp-surface-2)] text-[var(--hp-text)]'
                }`}
              >
                {activeAnnouncement.severity === 'urgent' ? (
                  <AlertTriangle className="h-5 w-5" />
                ) : activeAnnouncement.severity === 'celebration' ? (
                  <Sparkles className="h-5 w-5" />
                ) : (
                  <Megaphone className="h-5 w-5" />
                )}
              </div>
              <div>
                <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--hp-muted)]">
                  HopPic Announcement
                </div>
                <div className="text-xs font-medium text-[var(--hp-text)]">
                  @{activeAnnouncement.authorUsername}
                </div>
              </div>
            </div>

            <h2
              id="staff-live-announcement-title"
              className="relative mt-4 text-xl font-bold leading-snug tracking-tight text-[var(--hp-text)]"
            >
              {activeAnnouncement.title}
            </h2>
            <p className="relative mt-2 whitespace-pre-wrap text-sm leading-relaxed text-[var(--hp-muted)]">
              {activeAnnouncement.message}
            </p>

            <button
              type="button"
              onClick={onDismissAnnouncement}
              className="relative mt-6 w-full min-h-[44px] rounded-2xl bg-[var(--hp-accent)] text-sm font-semibold text-[var(--hp-accent-text)] shadow-lg transition hover:opacity-90 active:scale-[0.99]"
            >
              Got it
            </button>
          </div>
        </div>
      )}
    </>
  );
};
