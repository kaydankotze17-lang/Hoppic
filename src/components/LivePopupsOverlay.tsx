/**
 * @file src/components/LivePopupsOverlay.tsx
 * @description Live toast popups for incoming likes/messages, immediate Staff Announcement modal,
 * and animated "While You Were Away" recap card.
 */

import React from 'react';
import {
  AlertTriangle,
  Coins,
  Eye,
  Heart,
  Megaphone,
  MessageCircle,
  Sparkles,
  UserPlus,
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

export interface AwayRecapPayload {
  newLikes: number;
  newViews: number;
  newFollowers: number;
  newMessages: number;
  hopCoins: number;
  recentLikers: Array<{ username: string; displayName: string; videoTitle: string }>;
}

interface LivePopupsOverlayProps {
  toasts: LiveToastItem[];
  onDismissToast: (id: string) => void;
  onClickToast: (toast: LiveToastItem) => void;
  activeAnnouncement: NonNullable<PlatformConfigState['liveAnnouncement']> | null;
  onDismissAnnouncement: () => void;
  awayRecap: AwayRecapPayload | null;
  onDismissAwayRecap: () => void;
}

export const LivePopupsOverlay: React.FC<LivePopupsOverlayProps> = ({
  toasts,
  onDismissToast,
  onClickToast,
  activeAnnouncement,
  onDismissAnnouncement,
  awayRecap,
  onDismissAwayRecap,
}) => {
  return (
    <>
      {/* Live corner toasts for Likes & Messages */}
      {toasts.length > 0 && (
        <div
          aria-live="polite"
          className="fixed right-3 top-3 z-[85] flex w-[min(92vw,340px)] flex-col gap-2.5 sm:right-5 sm:top-5"
        >
          {toasts.map((toast) => {
            const isLike = toast.kind === 'like';
            const isMsg = toast.kind === 'message';
            return (
              <div
                key={toast.id}
                role="status"
                className="hp-toast-in group flex items-start gap-3 rounded-2xl border border-[var(--hp-border-strong)] bg-[#0b1f3a]/95 p-3.5 text-white shadow-[0_14px_40px_rgba(0,0,0,0.48)] backdrop-blur-md"
              >
                <button
                  type="button"
                  onClick={() => onClickToast(toast)}
                  className="flex min-w-0 flex-1 items-start gap-3 text-left"
                >
                  <div
                    className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
                      isLike
                        ? 'bg-rose-500/20 text-rose-400'
                        : isMsg
                        ? 'bg-[#00CFFF]/20 text-[#00CFFF]'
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
                    <div className="truncate text-xs font-bold text-white">{toast.title}</div>
                    <p className="mt-0.5 line-clamp-2 text-[11px] leading-snug text-[#B8E7FF]/90">
                      {toast.body}
                    </p>
                  </div>
                </button>
                <button
                  type="button"
                  aria-label="Dismiss notification"
                  onClick={() => onDismissToast(toast.id)}
                  className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-white/60 transition hover:bg-white/10 hover:text-white"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            );
          })}
        </div>
      )}

      {/* Immediate Staff Announcement Modal */}
      {activeAnnouncement && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="staff-live-announcement-title"
          className="fixed inset-0 z-[120] flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
        >
          <div
            className={`hp-recap-card relative w-full max-w-md overflow-hidden rounded-3xl border p-6 text-white shadow-2xl ${
              activeAnnouncement.severity === 'urgent'
                ? 'border-rose-400/60 bg-gradient-to-br from-[#2d0c16] via-[#1a0f24] to-[#0c182c]'
                : activeAnnouncement.severity === 'celebration'
                ? 'border-emerald-400/50 bg-gradient-to-br from-[#0e2d25] via-[#0e2544] to-[#23143d]'
                : 'border-[#00CFFF]/50 bg-gradient-to-br from-[#0d223e] via-[#12325d] to-[#09182d]'
            }`}
          >
            <button
              type="button"
              aria-label="Close staff announcement"
              onClick={onDismissAnnouncement}
              className="absolute right-4 top-4 flex h-9 w-9 items-center justify-center rounded-full border border-white/15 bg-white/10 text-white transition hover:bg-white/20"
            >
              <X className="h-4 w-4" />
            </button>

            <div className="flex items-center gap-3">
              <div
                className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl ${
                  activeAnnouncement.severity === 'urgent'
                    ? 'bg-rose-500/25 text-rose-300'
                    : activeAnnouncement.severity === 'celebration'
                    ? 'bg-emerald-500/25 text-emerald-300'
                    : 'bg-[#00CFFF]/20 text-[#00CFFF]'
                }`}
              >
                {activeAnnouncement.severity === 'urgent' ? (
                  <AlertTriangle className="h-6 w-6" />
                ) : activeAnnouncement.severity === 'celebration' ? (
                  <Sparkles className="h-6 w-6" />
                ) : (
                  <Megaphone className="h-6 w-6" />
                )}
              </div>
              <div>
                <div className="text-[10px] font-extrabold uppercase tracking-widest text-[#00CFFF]">
                  Live Staff Announcement
                </div>
                <div className="text-[11px] text-white/70">
                  From @{activeAnnouncement.authorUsername}
                </div>
              </div>
            </div>

            <h2
              id="staff-live-announcement-title"
              className="mt-4 text-xl font-extrabold leading-snug text-white"
            >
              {activeAnnouncement.title}
            </h2>
            <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-white/85">
              {activeAnnouncement.message}
            </p>

            <button
              type="button"
              onClick={onDismissAnnouncement}
              className="mt-6 w-full min-h-[44px] rounded-2xl bg-[#00CFFF] text-sm font-bold text-[#071426] transition hover:bg-[#75AFFF]"
            >
              Got it
            </button>
          </div>
        </div>
      )}

      {/* Animated "While You Were Away" Recap Card */}
      {awayRecap && !activeAnnouncement && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="away-recap-title"
          className="fixed inset-0 z-[115] flex items-center justify-center bg-black/65 p-4 backdrop-blur-sm"
        >
          <div className="hp-recap-card relative w-full max-w-md overflow-hidden rounded-3xl border border-[#00CFFF]/40 bg-gradient-to-br from-[#0c203b] via-[#102d54] to-[#081528] p-6 text-white shadow-2xl">
            <div className="pointer-events-none absolute -right-12 -top-12 h-40 w-40 rounded-full bg-[#00CFFF]/20 blur-3xl" />
            <div className="pointer-events-none absolute -bottom-10 -left-10 h-32 w-32 rounded-full bg-rose-500/20 blur-3xl" />

            <button
              type="button"
              aria-label="Close welcome back recap"
              onClick={onDismissAwayRecap}
              className="absolute right-4 top-4 flex h-9 w-9 items-center justify-center rounded-full border border-white/15 bg-white/10 text-white hover:bg-white/20"
            >
              <X className="h-4 w-4" />
            </button>

            <div className="relative">
              <div className="inline-flex items-center gap-1.5 rounded-lg border border-[#00CFFF]/40 bg-[#00CFFF]/15 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-[#B8E7FF]">
                <Sparkles className="h-3 w-3 text-[#00CFFF]" />
                Welcome Back
              </div>
              <h2 id="away-recap-title" className="mt-3 text-2xl font-extrabold tracking-tight">
                While you were away
              </h2>
              <p className="mt-1 text-xs text-[#9CC5FF]">
                Here&apos;s what happened on your HopPic account since your last visit.
              </p>

              <div className="mt-5 grid grid-cols-2 gap-3">
                <div className="rounded-2xl border border-rose-400/30 bg-rose-500/10 p-3.5 text-center">
                  <Heart className="mx-auto h-5 w-5 fill-rose-400 text-rose-400" />
                  <div className="mt-1.5 font-mono-nums text-2xl font-extrabold text-white">
                    +{awayRecap.newLikes}
                  </div>
                  <div className="text-[11px] font-medium text-rose-200">New Likes</div>
                </div>
                <div className="rounded-2xl border border-[#00CFFF]/30 bg-[#00CFFF]/10 p-3.5 text-center">
                  <Eye className="mx-auto h-5 w-5 text-[#00CFFF]" />
                  <div className="mt-1.5 font-mono-nums text-2xl font-extrabold text-white">
                    +{awayRecap.newViews}
                  </div>
                  <div className="text-[11px] font-medium text-[#B8E7FF]">New Views</div>
                </div>
                <div className="rounded-2xl border border-emerald-400/30 bg-emerald-500/10 p-3.5 text-center">
                  <UserPlus className="mx-auto h-5 w-5 text-emerald-400" />
                  <div className="mt-1.5 font-mono-nums text-2xl font-extrabold text-white">
                    +{awayRecap.newFollowers}
                  </div>
                  <div className="text-[11px] font-medium text-emerald-200">New Followers</div>
                </div>
                <div className="rounded-2xl border border-amber-400/30 bg-amber-500/10 p-3.5 text-center">
                  <MessageCircle className="mx-auto h-5 w-5 text-amber-300" />
                  <div className="mt-1.5 font-mono-nums text-2xl font-extrabold text-white">
                    +{awayRecap.newMessages}
                  </div>
                  <div className="text-[11px] font-medium text-amber-100">Messages</div>
                </div>
              </div>

              {awayRecap.recentLikers.length > 0 && (
                <div className="mt-4 rounded-xl border border-white/10 bg-white/5 px-3.5 py-2.5 text-[11px] text-white/80">
                  Recent love from{' '}
                  <strong className="text-white">
                    {awayRecap.recentLikers.map((r) => `@${r.username}`).join(', ')}
                  </strong>
                </div>
              )}

              <div className="mt-4 flex items-center justify-between rounded-xl border border-amber-400/25 bg-black/25 px-3.5 py-2 text-xs">
                <span className="inline-flex items-center gap-1.5 text-amber-200">
                  <Coins className="h-4 w-4 text-amber-400" />
                  HopCoins Balance
                </span>
                <span className="font-mono-nums font-bold text-amber-300">
                  {awayRecap.hopCoins.toLocaleString()} HC
                </span>
              </div>

              <button
                type="button"
                onClick={onDismissAwayRecap}
                className="mt-5 w-full min-h-[44px] rounded-2xl bg-gradient-to-r from-[#1677FF] to-[#00CFFF] text-sm font-bold text-[#071426] transition hover:brightness-110"
              >
                Jump Back In
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
