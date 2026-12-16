import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Check,
  Disc3,
  Loader2,
  Music2,
  Pause,
  Play,
  PlusSquare,
  Search,
  Share2,
  Sparkles,
} from 'lucide-react';
import { apiRequest } from '../lib/api';
import { copyTextToClipboard, getSavedPublicShareOrigin } from '../lib/share';
import { buildHopPicShareUrl } from '../shared/shareUrl';
import { getVideoFilterCss, slugifySoundTitle } from '../shared/videoRules';
import type { SoundSummary, VideoRecord } from '../shared/types';

interface SoundLibraryViewProps {
  initialSoundTitle: string | null;
  publicShareOrigin?: string | null;
  onBack: () => void;
  onUseSound: (sound: { slug: string; title: string }) => void;
  onOpenVideoInFeed: (videoId: string) => void;
}

export const SoundLibraryView: React.FC<SoundLibraryViewProps> = ({
  initialSoundTitle,
  publicShareOrigin = null,
  onBack,
  onUseSound,
  onOpenVideoInFeed,
}) => {
  const [selectedSlug, setSelectedSlug] = useState<string>(
    initialSoundTitle ? slugifySoundTitle(initialSoundTitle) : 'midnight-phonk-drift-hoppic-mix',
  );
  const [activeSound, setActiveSound] = useState<SoundSummary | null>(null);
  const [videos, setVideos] = useState<VideoRecord[]>([]);
  const [allSounds, setAllSounds] = useState<SoundSummary[]>([]);
  const [filterQuery, setFilterQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [playingPreview, setPlayingPreview] = useState(false);
  const [copiedSoundLink, setCopiedSoundLink] = useState(false);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    if (initialSoundTitle) {
      setSelectedSlug(slugifySoundTitle(initialSoundTitle));
    }
  }, [initialSoundTitle]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setPlayingPreview(false);
    if (audioRef.current) {
      audioRef.current.pause();
    }
    Promise.all([
      apiRequest<{ sound: SoundSummary; videos: VideoRecord[] }>(`/api/sounds/${encodeURIComponent(selectedSlug)}`),
      apiRequest<{ sounds: SoundSummary[] }>('/api/sounds'),
    ])
      .then(([detail, catalog]) => {
        if (!active) return;
        setActiveSound(detail.sound);
        setVideos(Array.isArray(detail.videos) ? detail.videos : []);
        setAllSounds(Array.isArray(catalog.sounds) ? catalog.sounds : []);
      })
      .catch(() => {
        if (!active) return;
        setActiveSound(null);
        setVideos([]);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [selectedSlug]);

  function toggleAudioPreview() {
    const audio = audioRef.current;
    if (!audio || !activeSound?.audioUrl) return;
    if (playingPreview) {
      audio.pause();
      setPlayingPreview(false);
    } else {
      audio
        .play()
        .then(() => setPlayingPreview(true))
        .catch(() => setPlayingPreview(false));
    }
  }

  const filteredCatalog = filterQuery.trim()
    ? allSounds.filter(
        (s) =>
          s.title.toLowerCase().includes(filterQuery.toLowerCase()) ||
          s.artistLabel.toLowerCase().includes(filterQuery.toLowerCase()),
      )
    : allSounds;

  return (
    <div className="mx-auto max-w-5xl px-4 pt-5 pb-24 lg:px-8 lg:py-8 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => {
            if (audioRef.current) audioRef.current.pause();
            onBack();
          }}
          className="inline-flex min-h-[40px] items-center gap-2 rounded-lg border border-[var(--hp-border)] bg-[var(--hp-surface)] px-3.5 text-xs font-semibold text-[var(--hp-text)] hover:bg-[var(--hp-surface-2)]"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Back to Feed</span>
        </button>

        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--hp-muted)]">
          <Music2 className="h-4 w-4 text-[var(--hp-brand)]" />
          HopPic Sound Library
        </span>
      </div>

      {loading ? (
        <div className="flex min-h-[220px] items-center justify-center rounded-xl border border-[var(--hp-border)] bg-[var(--hp-surface)] text-sm text-[var(--hp-muted)]">
          <Loader2 className="mr-2 h-5 w-5 animate-spin" />
          <span>Loading sound &amp; matching clips...</span>
        </div>
      ) : activeSound ? (
        <>
          <section className="rounded-xl border border-[var(--hp-border)] bg-[var(--hp-surface)] p-6">
            <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-center gap-4">
                <div className="relative flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-[var(--hp-border-strong)] bg-[var(--hp-bg)]">
                  {activeSound.samplePosterUrl ? (
                    <img
                      src={activeSound.samplePosterUrl}
                      alt={activeSound.title}
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-cover opacity-70"
                    />
                  ) : null}
                  <Disc3
                    className={`absolute h-9 w-9 text-[var(--hp-text)] ${playingPreview ? 'animate-spin' : ''}`}
                  />
                </div>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h1 className="text-lg sm:text-xl font-bold text-[var(--hp-text)]">
                      ♪ {activeSound.title}
                    </h1>
                    {activeSound.isTrending && (
                      <span className="inline-flex items-center gap-1 rounded bg-amber-500/20 px-2 py-0.5 text-[11px] font-semibold text-amber-300">
                        <Sparkles className="h-3 w-3" />
                        Trending Sound
                      </span>
                    )}
                  </div>
                  <p className="mt-1 text-xs text-[var(--hp-muted)]">
                    {activeSound.artistLabel} ·{' '}
                    <span className="font-mono-nums">{activeSound.usesCount} videos</span> ·{' '}
                    <span className="font-mono-nums">{activeSound.totalViews} total views</span>
                  </p>

                  {activeSound.audioUrl ? (
                    <div className="mt-3 flex items-center gap-2">
                      <audio
                        ref={audioRef}
                        src={activeSound.audioUrl}
                        onEnded={() => setPlayingPreview(false)}
                      />
                      <button
                        type="button"
                        onClick={toggleAudioPreview}
                        className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-[var(--hp-border-strong)] bg-[var(--hp-bg)] px-3 text-xs font-semibold text-[var(--hp-text)] hover:bg-[var(--hp-surface-2)]"
                      >
                        {playingPreview ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                        <span>{playingPreview ? 'Pause Preview' : 'Play Sound Preview'}</span>
                      </button>
                    </div>
                  ) : (
                    <p className="mt-2 text-[11px] text-[var(--hp-muted)]">
                      Audio synced directly inside the creator videos using this sound.
                    </p>
                  )}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={async () => {
                    const shareUrl = buildHopPicShareUrl(
                      { soundTitle: activeSound.title },
                      {
                        currentOrigin: typeof window !== 'undefined' ? window.location.origin : '',
                        configuredPublicUrl: publicShareOrigin,
                        savedShareOrigin: getSavedPublicShareOrigin(),
                      },
                    );
                    await copyTextToClipboard(shareUrl);
                    setCopiedSoundLink(true);
                    setTimeout(() => setCopiedSoundLink(false), 2500);
                  }}
                  className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-lg border border-[var(--hp-border-strong)] bg-[var(--hp-bg)] px-4 text-xs font-semibold text-[var(--hp-text)] hover:bg-[var(--hp-surface-2)]"
                >
                  {copiedSoundLink ? <Check className="h-4 w-4 text-emerald-400" /> : <Share2 className="h-4 w-4" />}
                  <span>{copiedSoundLink ? 'Link Copied' : 'Share Sound'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (audioRef.current) audioRef.current.pause();
                    onUseSound({ slug: activeSound.slug, title: activeSound.title });
                  }}
                  className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-lg bg-[var(--hp-accent)] px-5 text-sm font-semibold text-[var(--hp-accent-text)]"
                >
                  <PlusSquare className="h-4 w-4" />
                  <span>Use This Sound</span>
                </button>
              </div>
            </div>
          </section>

          <section className="rounded-xl border border-[var(--hp-border)] bg-[var(--hp-surface)] p-5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-semibold">Videos Using This Sound ({videos.length})</h2>
            </div>
            {videos.length === 0 ? (
              <div className="mt-4 rounded-lg border border-[var(--hp-border)] bg-[var(--hp-bg)] p-6 text-center text-sm text-[var(--hp-muted)]">
                No videos published with this sound yet — be the first by clicking &ldquo;Use This Sound&rdquo;!
              </div>
            ) : (
              <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
                {videos.map((v) => (
                  <button
                    key={v.id}
                    type="button"
                    onClick={() => onOpenVideoInFeed(v.id)}
                    className="group relative aspect-[9/16] overflow-hidden rounded-lg border border-[var(--hp-border)] bg-black text-left"
                  >
                    {v.videoUrl ? (
                      <video
                        src={v.videoUrl}
                        poster={v.posterUrl || undefined}
                        muted
                        playsInline
                        preload="metadata"
                        style={{ filter: getVideoFilterCss(v.videoFilter) }}
                        className="h-full w-full object-cover"
                      />
                    ) : v.posterUrl ? (
                      <img
                        src={v.posterUrl}
                        alt={v.title}
                        referrerPolicy="no-referrer"
                        style={{ filter: getVideoFilterCss(v.videoFilter) }}
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center bg-[#18191c] text-white/60">
                        <Play className="h-7 w-7" />
                      </div>
                    )}
                    {v.rightsBasis === 'authorised_embed' && (
                      <span className="absolute top-2 left-2 rounded bg-black/75 px-1.5 py-0.5 text-[10px] font-semibold text-white">
                        External{v.externalPlatform ? ` · ${v.externalPlatform}` : ''}
                      </span>
                    )}
                    <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/90 via-black/40 to-transparent p-2.5">
                      <div className="truncate text-xs font-semibold text-white">{v.title}</div>
                      <div className="mt-0.5 flex items-center justify-between text-[11px] text-white/75 font-mono-nums">
                        <span className="truncate">@{v.creatorUsername}</span>
                        <span>{v.viewsCount} views</span>
                      </div>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </section>
        </>
      ) : null}

      {/* Browse Full HopPic Sound Catalog */}
      <section className="rounded-xl border border-[var(--hp-border)] bg-[var(--hp-surface)] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-sm font-semibold">Browse Sound Library</h2>
          <div className="relative w-full sm:w-64">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--hp-muted)]" />
            <input
              type="search"
              value={filterQuery}
              onChange={(e) => setFilterQuery(e.target.value)}
              placeholder="Filter library sounds..."
              className="w-full min-h-[38px] rounded-lg border border-[var(--hp-border)] bg-[var(--hp-bg)] pl-9 pr-3 text-xs"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
          {filteredCatalog.map((sound) => (
            <button
              key={sound.slug}
              type="button"
              onClick={() => setSelectedSlug(sound.slug)}
              className={`flex items-center justify-between gap-3 rounded-lg border p-3 text-left transition-colors ${
                selectedSlug === sound.slug
                  ? 'border-[var(--hp-accent)] bg-[var(--hp-surface-2)]'
                  : 'border-[var(--hp-border)] bg-[var(--hp-bg)] hover:border-[var(--hp-border-strong)]'
              }`}
            >
              <div className="min-w-0">
                <div className="truncate text-xs font-semibold text-[var(--hp-text)]">♪ {sound.title}</div>
                <div className="truncate text-[11px] text-[var(--hp-muted)]">{sound.artistLabel}</div>
              </div>
              <span className="shrink-0 font-mono-nums text-[11px] text-[var(--hp-muted)]">
                {sound.usesCount} clips
              </span>
            </button>
          ))}
        </div>
      </section>
    </div>
  );
};
