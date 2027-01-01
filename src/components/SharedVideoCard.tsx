/**
 * @file src/components/SharedVideoCard.tsx
 * @description Rich playable shared HopPic video card for both DMs and Community channels.
 * Shows actual playable video preview when available (or HD poster + tap-to-play) and
 * jumps straight to that exact video in the main feed when clicked.
 */

import React, { useState } from 'react';
import { ExternalLink, Play } from 'lucide-react';

export interface SharedVideoCardData {
  id: string;
  title: string;
  creatorUsername: string;
  posterUrl: string;
  videoUrl?: string;
  playbackMode?: 'native_video' | 'upgraded_embed' | 'poster_link';
  externalEmbedUrl?: string | null;
  externalPlatform?: string | null;
}

interface SharedVideoCardProps {
  video: SharedVideoCardData;
  onOpenInFeed?: (videoId: string) => void;
}

export const SharedVideoCard: React.FC<SharedVideoCardProps> = ({ video, onOpenInFeed }) => {
  const [inlinePlaying, setInlinePlaying] = useState(false);

  const canPlayNative =
    Boolean(video.videoUrl) &&
    video.playbackMode !== 'upgraded_embed' &&
    video.playbackMode !== 'poster_link';

  return (
    <div
      onClick={(e) => e.stopPropagation()}
      className="w-full max-w-[260px] overflow-hidden rounded-2xl border border-[#3b82f6]/35 bg-[#0b1120] text-left text-white shadow-lg"
    >
      <div className="relative aspect-[9/12] max-h-[260px] w-full overflow-hidden bg-black">
        {inlinePlaying && canPlayNative && video.videoUrl ? (
          <video
            src={video.videoUrl}
            poster={video.posterUrl || undefined}
            controls
            autoPlay
            playsInline
            className="h-full w-full object-cover"
          />
        ) : (
          <>
            {video.posterUrl ? (
              <img
                src={video.posterUrl}
                alt={video.title}
                referrerPolicy="no-referrer"
                className="h-full w-full object-cover opacity-90"
              />
            ) : (
              <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-[#0f172a] via-[#1e293b] to-[#0b1120] text-slate-500">
                <Play className="h-8 w-8" />
              </div>
            )}
            <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/15 to-transparent" />
            <button
              type="button"
              onClick={() => {
                if (canPlayNative) {
                  setInlinePlaying(true);
                } else {
                  onOpenInFeed?.(video.id);
                }
              }}
              aria-label={`Play ${video.title}`}
              className="absolute inset-0 flex items-center justify-center"
            >
              <span className="flex h-12 w-12 items-center justify-center rounded-full border border-white/25 bg-black/55 text-white shadow-xl backdrop-blur-md transition hover:scale-105 hover:bg-black/75">
                <Play className="ml-0.5 h-5 w-5 fill-white" />
              </span>
            </button>
          </>
        )}
      </div>

      <button
        type="button"
        onClick={() => onOpenInFeed?.(video.id)}
        className="flex w-full items-start justify-between gap-2 p-3 text-left transition hover:bg-white/[0.04]"
      >
        <div className="min-w-0 flex-1">
          <div className="line-clamp-2 text-xs font-bold leading-snug text-white">
            {video.title}
          </div>
          <div className="mt-1 text-[11px] text-sky-300">
            @{video.creatorUsername}
            {video.externalPlatform ? ` · ${video.externalPlatform}` : ' · HopPic'}
          </div>
        </div>
        <ExternalLink className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400" />
      </button>
    </div>
  );
};
