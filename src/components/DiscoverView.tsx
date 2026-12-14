import React, { useEffect, useState } from 'react';
import {
  Flame,
  Hash,
  Loader2,
  Music2,
  Play,
  Search,
  Sparkles,
  TrendingUp,
  UserCheck,
  X,
} from 'lucide-react';
import { apiRequest } from '../lib/api';
import { DISCOVERY_TOPICS } from '../shared/platformEngines';
import { getVideoFilterCss } from '../shared/videoRules';
import type { DiscoveryTopic, PublicUserSummary, SoundSummary, VideoRecord } from '../shared/types';
import { SearchRestrictedCard } from './SearchRestrictedCard';

interface DiscoverResponse {
  query: string;
  restricted?: boolean;
  restrictionCategory?: string | null;
  restrictionReason?: string;
  trendingVideos: VideoRecord[];
  trendingSounds: SoundSummary[];
  trendingCreators: PublicUserSummary[];
  trendingHashtags: Array<{ tag: string; count: number }>;
  videos: VideoRecord[];
  sounds: SoundSummary[];
  creators: PublicUserSummary[];
  hashtags: Array<{ tag: string; count: number }>;
}

interface DiscoverViewProps {
  initialQuery?: string;
  onOpenVideoInFeed: (videoId: string) => void;
  onOpenSoundLibrary: (soundTitle: string) => void;
  onOpenCreatorProfile: (creatorId: string) => void;
  onOpenSupportCentre?: () => void;
  onReturnHome?: () => void;
}

export const DiscoverView: React.FC<DiscoverViewProps> = ({
  initialQuery = '',
  onOpenVideoInFeed,
  onOpenSoundLibrary,
  onOpenCreatorProfile,
  onOpenSupportCentre,
  onReturnHome,
}) => {
  const [queryInput, setQueryInput] = useState(initialQuery);
  const [submittedQuery, setSubmittedQuery] = useState(initialQuery);
  const [selectedTopic, setSelectedTopic] = useState<'All' | DiscoveryTopic>('All');
  const [sectionTab, setSectionTab] = useState<'all' | 'videos' | 'sounds' | 'creators' | 'hashtags'>('all');
  const [data, setData] = useState<DiscoverResponse | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setQueryInput(initialQuery);
    setSubmittedQuery(initialQuery);
  }, [initialQuery]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    const params = new URLSearchParams({
      q: submittedQuery,
      topic: selectedTopic,
    });
    apiRequest<DiscoverResponse>(`/api/discover?${params.toString()}`)
      .then((res) => {
        if (active) setData(res);
      })
      .catch(() => {
        if (active) setData(null);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [submittedQuery, selectedTopic]);

  function handleSearchSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSubmittedQuery(queryInput.trim());
  }

  function pickTagOrTopic(term: string) {
    setQueryInput(term);
    setSubmittedQuery(term);
  }

  const showingSearchResults = submittedQuery.trim().length > 0;
  const isRestricted = Boolean(data?.restricted);

  return (
    <div className="mx-auto max-w-6xl px-4 pt-5 pb-24 lg:px-8 lg:py-8 space-y-6">
      {/* Header + Live Search Form */}
      <div className="hp-panel-surface rounded-xl border border-[var(--hp-border)] p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="flex items-center gap-2 text-xl font-bold">
              <TrendingUp className="h-5 w-5 text-[var(--hp-brand)]" />
              <span>Search &amp; What&apos;s Trending</span>
            </h1>
            <p className="mt-0.5 text-xs text-[var(--hp-muted)]">
              Explore breakout videos, viral sounds, creators, and topic channels across HopPic.
            </p>
          </div>
          {showingSearchResults && (
            <button
              type="button"
              onClick={() => {
                setQueryInput('');
                setSubmittedQuery('');
              }}
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-[var(--hp-border)] bg-[var(--hp-bg)] px-3 text-xs font-medium text-[var(--hp-muted)] hover:text-[var(--hp-text)]"
            >
              <X className="h-3.5 w-3.5" />
              Clear Search
            </button>
          )}
        </div>

        <form onSubmit={handleSearchSubmit} className="mt-4 flex gap-2">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--hp-muted)]" />
            <input
              type="search"
              value={queryInput}
              onChange={(e) => setQueryInput(e.target.value)}
              placeholder="Search videos, sounds, @creators, or #tags..."
              aria-label="Search HopPic"
              className="w-full min-h-[44px] rounded-lg border border-[var(--hp-border)] bg-[var(--hp-bg)] pl-10 pr-4 text-sm text-[var(--hp-text)] placeholder:text-[var(--hp-muted)] focus:border-[var(--hp-accent)] focus:outline-none"
            />
          </div>
          <button
            type="submit"
            className="min-h-[44px] rounded-lg bg-[var(--hp-accent)] px-5 text-sm font-semibold text-[var(--hp-accent-text)]"
          >
            Search
          </button>
        </form>

        {/* Discovery Topic Filter Row */}
        <div className="mt-4 flex items-center gap-1.5 overflow-x-auto no-scrollbar">
          {(['All', ...DISCOVERY_TOPICS] as Array<'All' | DiscoveryTopic>).map((topic) => (
            <button
              key={topic}
              type="button"
              onClick={() => setSelectedTopic(topic)}
              className={`min-h-[34px] shrink-0 whitespace-nowrap rounded-lg px-3 text-xs font-medium transition-colors ${
                selectedTopic === topic
                  ? 'bg-[var(--hp-brand)] text-white'
                  : 'border border-[var(--hp-border)] bg-[var(--hp-bg)] text-[var(--hp-muted)] hover:text-[var(--hp-text)]'
              }`}
            >
              {topic}
            </button>
          ))}
        </div>

        {/* Result Category Filter Tabs */}
        {!isRestricted && (
          <div className="mt-3 flex items-center gap-1.5 overflow-x-auto no-scrollbar">
            {(
              [
                { id: 'all', label: showingSearchResults ? 'Top Results' : 'Trending Now' },
                { id: 'videos', label: `Videos (${data?.videos.length ?? 0})` },
                { id: 'sounds', label: `Sounds (${data?.sounds.length ?? 0})` },
                { id: 'creators', label: `Creators (${data?.creators.length ?? 0})` },
                { id: 'hashtags', label: `Hashtags (${data?.hashtags.length ?? 0})` },
              ] as const
            ).map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setSectionTab(t.id)}
                className={`min-h-[36px] shrink-0 whitespace-nowrap rounded-lg px-3.5 text-xs font-semibold transition-colors ${
                  sectionTab === t.id
                    ? 'bg-[var(--hp-accent)] text-[var(--hp-accent-text)]'
                    : 'border border-[var(--hp-border)] bg-[var(--hp-bg)] text-[var(--hp-muted)] hover:text-[var(--hp-text)]'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
        )}
      </div>

      {loading && (
        <div className="flex min-h-[220px] items-center justify-center rounded-xl border border-[var(--hp-border)] bg-[var(--hp-surface)] text-sm text-[var(--hp-muted)]">
          <Loader2 className="mr-2 h-5 w-5 animate-spin" />
          <span>{showingSearchResults ? `Searching "${submittedQuery}"...` : 'Loading trending now...'}</span>
        </div>
      )}

      {!loading && data && isRestricted && (
        <SearchRestrictedCard
          query={data.query || submittedQuery}
          category={data.restrictionCategory || null}
          reason={data.restrictionReason || ''}
          onFindSupport={() => {
            if (onOpenSupportCentre) onOpenSupportCentre();
          }}
          onReturnHome={() => {
            setQueryInput('');
            setSubmittedQuery('');
            if (onReturnHome) onReturnHome();
          }}
        />
      )}

      {!loading && data && !isRestricted && (
        <>
          {/* Trending Hashtags Row */}
          {(sectionTab === 'all' || sectionTab === 'hashtags') && (
            <section className="hp-panel-surface rounded-xl border border-[var(--hp-border)] p-5">
              <div className="flex items-center gap-2 text-sm font-semibold">
                <Hash className="h-4 w-4 text-[var(--hp-brand)]" />
                <span>{showingSearchResults ? 'Matching Hashtags' : "What's Trending Hashtags"}</span>
              </div>
              <div className="mt-3 flex flex-wrap gap-2">
                {(showingSearchResults ? data.hashtags : data.trendingHashtags).map((item) => (
                  <button
                    key={item.tag}
                    type="button"
                    onClick={() => pickTagOrTopic(item.tag)}
                    className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-[var(--hp-border)] bg-[var(--hp-bg)] px-3 text-xs font-medium text-[var(--hp-text)] hover:border-[var(--hp-accent)]"
                  >
                    <span>#{item.tag}</span>
                    <span className="font-mono-nums text-[11px] text-[var(--hp-muted)]">{item.count}</span>
                  </button>
                ))}
                {(showingSearchResults ? data.hashtags : data.trendingHashtags).length === 0 && (
                  <p className="text-xs text-[var(--hp-muted)]">No matching hashtags yet.</p>
                )}
              </div>
            </section>
          )}

          {/* Trending / Matched Sounds */}
          {(sectionTab === 'all' || sectionTab === 'sounds') && (
            <section className="hp-panel-surface rounded-xl border border-[var(--hp-border)] p-5">
              <div className="flex items-center justify-between gap-2">
                <h2 className="flex items-center gap-2 text-sm font-semibold">
                  <Music2 className="h-4 w-4 text-[var(--hp-brand)]" />
                  <span>{showingSearchResults ? 'Matching Sounds' : 'Trending Sounds'}</span>
                </h2>
              </div>
              <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                {(showingSearchResults ? data.sounds : data.trendingSounds).map((sound) => (
                  <button
                    key={sound.slug}
                    type="button"
                    onClick={() => onOpenSoundLibrary(sound.title)}
                    className="flex items-center justify-between gap-3 rounded-lg border border-[var(--hp-border)] bg-[var(--hp-bg)] p-3 text-left transition-colors hover:border-[var(--hp-accent)]"
                  >
                    <div className="min-w-0">
                      <div className="truncate text-sm font-semibold text-[var(--hp-text)]">♪ {sound.title}</div>
                      <div className="mt-0.5 truncate text-xs text-[var(--hp-muted)]">{sound.artistLabel}</div>
                    </div>
                    <div className="shrink-0 text-right font-mono-nums text-[11px] text-[var(--hp-muted)]">
                      <div>{sound.usesCount} clips</div>
                      <div>{sound.totalViews} views</div>
                    </div>
                  </button>
                ))}
                {(showingSearchResults ? data.sounds : data.trendingSounds).length === 0 && (
                  <p className="text-xs text-[var(--hp-muted)]">No sounds matched that search.</p>
                )}
              </div>
            </section>
          )}

          {/* Creators Row */}
          {(sectionTab === 'all' || sectionTab === 'creators') && (
            <section className="hp-panel-surface rounded-xl border border-[var(--hp-border)] p-5">
              <h2 className="flex items-center gap-2 text-sm font-semibold">
                <UserCheck className="h-4 w-4 text-[var(--hp-brand)]" />
                <span>{showingSearchResults ? 'Matching Creators' : 'Rising Creators'}</span>
              </h2>
              <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                {(showingSearchResults ? data.creators : data.trendingCreators).map((creator) => (
                  <button
                    key={creator.id}
                    type="button"
                    onClick={() => onOpenCreatorProfile(creator.id)}
                    className="flex items-center gap-3 rounded-lg border border-[var(--hp-border)] bg-[var(--hp-bg)] p-3 text-left transition-colors hover:border-[var(--hp-accent)]"
                  >
                    {creator.avatarUrl ? (
                      <img
                        src={creator.avatarUrl}
                        alt={creator.displayName}
                        referrerPolicy="no-referrer"
                        className="h-10 w-10 shrink-0 rounded-full object-cover"
                      />
                    ) : (
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[var(--hp-surface-2)] text-xs font-bold">
                        {creator.displayName.slice(0, 2).toUpperCase()}
                      </div>
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-sm font-semibold text-[var(--hp-text)]">{creator.displayName}</div>
                      <div className="truncate text-xs text-[var(--hp-muted)]">
                        @{creator.username} · {creator.followersCount} followers
                      </div>
                    </div>
                  </button>
                ))}
                {(showingSearchResults ? data.creators : data.trendingCreators).length === 0 && (
                  <p className="text-xs text-[var(--hp-muted)]">No matching creators found.</p>
                )}
              </div>
            </section>
          )}

          {/* Videos Grid */}
          {(sectionTab === 'all' || sectionTab === 'videos') && (
            <section className="hp-panel-surface rounded-xl border border-[var(--hp-border)] p-5">
              <div className="flex items-center justify-between gap-2">
                <h2 className="flex items-center gap-2 text-sm font-semibold">
                  <Flame className="h-4 w-4 text-[var(--hp-brand)]" />
                  <span>
                    {showingSearchResults
                      ? `Videos matching "${submittedQuery}"`
                      : selectedTopic !== 'All'
                      ? `${selectedTopic} Videos`
                      : "What's Trending Videos"}
                  </span>
                </h2>
                <span className="font-mono-nums text-xs text-[var(--hp-muted)]">
                  {(showingSearchResults ? data.videos : data.trendingVideos).length} videos
                </span>
              </div>

              <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
                {(showingSearchResults ? data.videos : data.trendingVideos).map((video) => (
                  <button
                    key={video.id}
                    type="button"
                    onClick={() => onOpenVideoInFeed(video.id)}
                    className="group relative aspect-[9/16] overflow-hidden rounded-lg border border-[var(--hp-border)] bg-black text-left"
                  >
                    {video.videoUrl ? (
                      <video
                        src={video.videoUrl}
                        poster={video.posterUrl || undefined}
                        muted
                        playsInline
                        preload="metadata"
                        style={{ filter: getVideoFilterCss(video.videoFilter) }}
                        className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                      />
                    ) : video.posterUrl ? (
                      <img
                        src={video.posterUrl}
                        alt={video.title}
                        referrerPolicy="no-referrer"
                        style={{ filter: getVideoFilterCss(video.videoFilter) }}
                        className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                      />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center bg-[#18191c] text-white/60">
                        <Play className="h-8 w-8" />
                      </div>
                    )}

                    <div className="absolute top-2 left-2 flex flex-wrap gap-1">
                      {video.viralBoostActive && (
                        <span className="inline-flex items-center gap-1 rounded bg-amber-500/90 px-1.5 py-0.5 text-[10px] font-bold text-black">
                          <Sparkles className="h-2.5 w-2.5" />
                          Spotlight
                        </span>
                      )}
                      {video.rightsBasis === 'authorised_embed' && (
                        <span className="rounded bg-black/75 px-1.5 py-0.5 text-[10px] font-semibold text-white">
                          External{video.externalPlatform ? ` · ${video.externalPlatform}` : ''}
                        </span>
                      )}
                    </div>

                    <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/90 via-black/45 to-transparent p-2.5">
                      <div className="line-clamp-2 text-xs font-semibold text-white">{video.title}</div>
                      <div className="mt-1 flex items-center justify-between text-[11px] text-white/75 font-mono-nums">
                        <span className="truncate">@{video.creatorUsername}</span>
                        <span className="inline-flex shrink-0 items-center gap-1">
                          <Play className="h-3 w-3" />
                          {video.viewsCount}
                        </span>
                      </div>
                    </div>
                  </button>
                ))}
                {(showingSearchResults ? data.videos : data.trendingVideos).length === 0 && (
                  <div className="col-span-full rounded-lg border border-[var(--hp-border)] bg-[var(--hp-bg)] p-8 text-center text-sm text-[var(--hp-muted)]">
                    No matching videos found. Try another keyword, topic, or creator handle.
                  </div>
                )}
              </div>
            </section>
          )}
        </>
      )}
    </div>
  );
};
