import React, { useEffect, useState } from 'react';
import {
  Bookmark,
  Compass,
  Film,
  Flame,
  Globe,
  Hash,
  Loader2,
  Music2,
  Play,
  RefreshCw,
  Search,
  Scissors,
  Sparkles,
  ThumbsDown,
  TrendingUp,
  Trophy,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import { apiRequest } from '../lib/api';
import { DISCOVERY_TOPICS, EDIT_CATEGORIES } from '../shared/platformEngines';
import { getVideoFilterCss } from '../shared/videoRules';
import type {
  DiscoveryTopic,
  EditCategory,
  HopCollectionRecord,
  HopRadarCommunityItem,
  HopRadarCreatorItem,
  PublicUserSummary,
  SoundSummary,
  VideoRecord,
  VideoStorageClass,
} from '../shared/types';
import { AvatarWithDecor } from './AvatarWithDecor';
import { SearchRestrictedCard } from './SearchRestrictedCard';
import { CustomSelect } from './ui/CustomSelect';

type DiscoverMode = 'all' | 'edits';
type SourceFilter = 'all' | VideoStorageClass;
type DiscoverSort = 'quality' | 'rising' | 'recent' | 'trending';

interface DiscoverResponse {
  query: string;
  mode?: DiscoverMode;
  editCategory?: EditCategory | 'All';
  sourceType?: SourceFilter;
  sort?: DiscoverSort;
  restricted?: boolean;
  restrictionCategory?: string | null;
  restrictionReason?: string;
  trendingVideos: VideoRecord[];
  trendingNowVideos?: VideoRecord[];
  trendingNowTotal?: number;
  hopRadar?: {
    creators: HopRadarCreatorItem[];
    communities: HopRadarCommunityItem[];
  };
  publicCollections?: HopCollectionRecord[];
  trendingSounds: SoundSummary[];
  trendingCreators: PublicUserSummary[];
  trendingHashtags: Array<{ tag: string; count: number }>;
  videos: VideoRecord[];
  totalMatchedCount?: number;
  offset?: number;
  limit?: number;
  hasMore?: boolean;
  editCategories?: EditCategory[];
  editCategoryCounts?: Record<string, number>;
  sounds: SoundSummary[];
  creators: PublicUserSummary[];
  hashtags: Array<{ tag: string; count: number }>;
}

interface DiscoverViewProps {
  initialQuery?: string;
  onOpenVideoInFeed: (videoId: string) => void;
  onOpenSoundLibrary: (soundTitle: string) => void;
  onOpenCreatorProfile: (creatorId: string) => void;
  onOpenChallenges?: () => void;
  onOpenCommunities?: () => void;
  onOpenSupportCentre?: () => void;
  onReturnHome?: () => void;
}

const PAGE_LIMIT = 36;
const UNSAFE_SPOTLIGHT_RE = /\b(rape\w*|rapist|nigg\w*|ni\*\*a|faggot\w*|kike\w*|chink\w*|retard\w*|kill\s+yourself|kys|suicide|porn\w*|nsfw|hentai|slut\w*|whore\w*|cunt\w*)\b/i;

function isSafeSpotlightCandidate(video?: VideoRecord | null): boolean {
  if (!video) return false;
  const text = `${video.title || ''} ${video.caption || ''} ${(video.hashtags || []).join(' ')}`;
  return !UNSAFE_SPOTLIGHT_RE.test(text);
}

export const DiscoverView: React.FC<DiscoverViewProps> = ({
  initialQuery = '',
  onOpenVideoInFeed,
  onOpenSoundLibrary,
  onOpenCreatorProfile,
  onOpenChallenges,
  onOpenCommunities,
  onOpenSupportCentre,
  onReturnHome,
}) => {
  const [queryInput, setQueryInput] = useState(initialQuery);
  const [submittedQuery, setSubmittedQuery] = useState(initialQuery);
  const [discoveryMode, setDiscoveryMode] = useState<DiscoverMode>('all');
  const [selectedTopic, setSelectedTopic] = useState<'All' | DiscoveryTopic>('All');
  const [selectedEditCategory, setSelectedEditCategory] = useState<'All' | EditCategory>('All');
  const [sourceFilter, setSourceFilter] = useState<SourceFilter>('all');
  const [sortBy, setSortBy] = useState<DiscoverSort>('quality');
  const [sectionTab, setSectionTab] = useState<'all' | 'videos' | 'sounds' | 'creators' | 'hashtags'>('all');
  const [radarSeed, setRadarSeed] = useState(0);
  const [trendingCategory, setTrendingCategory] = useState<'All' | EditCategory>('All');
  const [dismissedRadarCreators, setDismissedRadarCreators] = useState<Record<string, boolean>>({});
  const [radarNotice, setRadarNotice] = useState<string | null>(null);
  const [data, setData] = useState<DiscoverResponse | null>(null);
  const [pagedVideos, setPagedVideos] = useState<VideoRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);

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
      mode: discoveryMode,
      editCategory: selectedEditCategory,
      sourceType: sourceFilter,
      sort: sortBy,
      radarSeed: String(radarSeed),
      trendingCategory,
      offset: '0',
      limit: String(PAGE_LIMIT),
    });
    apiRequest<DiscoverResponse>(`/api/discover?${params.toString()}`)
      .then((res) => {
        if (!active) return;
        setData(res);
        setPagedVideos(Array.isArray(res.videos) ? res.videos : []);
      })
      .catch(() => {
        if (!active) return;
        setData(null);
        setPagedVideos([]);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [submittedQuery, selectedTopic, discoveryMode, selectedEditCategory, sourceFilter, sortBy, radarSeed, trendingCategory]);

  async function handleNotRelevantCreator(creatorId: string, username: string) {
    setDismissedRadarCreators((prev) => ({ ...prev, [creatorId]: true }));
    try {
      await apiRequest('/api/discover/not-relevant', {
        method: 'POST',
        body: JSON.stringify({ creatorId }),
      });
      setRadarNotice(`We'll refine HopRadar and show fewer suggestions like @${username}.`);
      window.setTimeout(() => setRadarNotice(null), 2600);
    } catch {
      // keep locally hidden even for guest browsers
    }
  }

  async function handleLoadMore() {
    if (!data?.hasMore || loadingMore) return;
    setLoadingMore(true);
    try {
      const params = new URLSearchParams({
        q: submittedQuery,
        topic: selectedTopic,
        mode: discoveryMode,
        editCategory: selectedEditCategory,
        sourceType: sourceFilter,
        sort: sortBy,
        radarSeed: String(radarSeed),
        trendingCategory,
        offset: String(pagedVideos.length),
        limit: String(PAGE_LIMIT),
      });
      const res = await apiRequest<DiscoverResponse>(`/api/discover?${params.toString()}`);
      setData(res);
      setPagedVideos((prev) => {
        const seen = new Set(prev.map((v) => v.id));
        const next = [...prev];
        for (const v of res.videos || []) {
          if (!seen.has(v.id)) {
            seen.add(v.id);
            next.push(v);
          }
        }
        return next;
      });
    } finally {
      setLoadingMore(false);
    }
  }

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
  const editModeActive = discoveryMode === 'edits' || selectedEditCategory !== 'All';
  const showMatchedGrid =
    showingSearchResults ||
    editModeActive ||
    sourceFilter !== 'all' ||
    selectedTopic !== 'All' ||
    sectionTab === 'videos';

  const displayedVideos = showMatchedGrid ? pagedVideos : data?.trendingVideos || pagedVideos;
  const totalMatchedCount = data?.totalMatchedCount ?? displayedVideos.length;
  const categoryOptions = data?.editCategories?.length ? data.editCategories : EDIT_CATEGORIES;

  return (
    <div className="mx-auto max-w-6xl px-4 pt-5 pb-24 lg:px-8 lg:py-8 space-y-6">
      {/* Upgraded Editorial Header + Live Search Form + Edit Discover Switcher */}
      <div className="hp-glass-card relative overflow-hidden rounded-2xl p-5 sm:p-6">
        <div className="relative flex flex-wrap items-center justify-between gap-3">
          <div>
            <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[var(--hp-muted)]">
              <Sparkles className="h-3 w-3 text-[var(--hp-text)]" />
              {editModeActive ? 'Craft Showcase' : 'Explore HopPic'}
            </span>
            <h1 className="mt-1.5 flex items-center gap-2 text-2xl sm:text-3xl font-bold tracking-tight text-[var(--hp-text)]">
              {editModeActive ? (
                <Scissors className="h-6 w-6 text-[var(--hp-text)]" />
              ) : (
                <TrendingUp className="h-6 w-6 text-[var(--hp-text)]" />
              )}
              <span>{editModeActive ? 'Edit Discover' : 'Discover & Trending'}</span>
            </h1>
            <p className="mt-1 max-w-xl text-xs sm:text-sm text-[var(--hp-muted)]">
              {editModeActive
                ? 'Curated edits ranked by saves, reposts, craft quality, and creator diversity.'
                : 'Breakout videos, trending sounds, rising creators, and live communities — updated continuously.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div
              role="tablist"
              aria-label="Discovery mode"
              className="inline-flex rounded-lg border border-[var(--hp-border)] bg-[var(--hp-bg)] p-1"
            >
              <button
                type="button"
                role="tab"
                aria-selected={!editModeActive}
                onClick={() => {
                  setDiscoveryMode('all');
                  setSelectedEditCategory('All');
                }}
                className={`min-h-[34px] shrink-0 whitespace-nowrap rounded-md px-3 text-xs font-semibold transition-colors ${
                  !editModeActive
                    ? 'bg-[var(--hp-accent)] text-[var(--hp-accent-text)]'
                    : 'text-[var(--hp-muted)] hover:text-[var(--hp-text)]'
                }`}
              >
                All Discovery
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={editModeActive}
                onClick={() => {
                  setDiscoveryMode('edits');
                  setSectionTab('videos');
                }}
                className={`inline-flex min-h-[34px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md px-3 text-xs font-semibold transition-colors ${
                  editModeActive
                    ? 'bg-[var(--hp-brand)] text-[var(--hp-accent-text)]'
                    : 'text-[var(--hp-muted)] hover:text-[var(--hp-text)]'
                }`}
              >
                <Scissors className="h-3.5 w-3.5" />
                <span>Edit Discover</span>
              </button>
            </div>

            {onOpenChallenges && (
              <button
                type="button"
                onClick={onOpenChallenges}
                className="inline-flex min-h-[36px] shrink-0 items-center gap-1.5 rounded-lg border border-[var(--hp-border)] bg-[var(--hp-bg)] px-3 text-xs font-semibold text-[var(--hp-text)] hover:border-[var(--hp-accent)]"
              >
                <Trophy className="h-3.5 w-3.5 text-[var(--hp-cyan)]" />
                <span>HopChallenges</span>
              </button>
            )}

            {showingSearchResults && (
              <button
                type="button"
                onClick={() => {
                  setQueryInput('');
                  setSubmittedQuery('');
                }}
                className="inline-flex min-h-[36px] shrink-0 items-center gap-1.5 rounded-lg border border-[var(--hp-border)] bg-[var(--hp-bg)] px-3 text-xs font-medium text-[var(--hp-muted)] hover:text-[var(--hp-text)]"
              >
                <X className="h-3.5 w-3.5" />
                Clear Search
              </button>
            )}
          </div>
        </div>

        <form onSubmit={handleSearchSubmit} className="mt-4 flex gap-2">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--hp-muted)]" />
            <input
              type="search"
              value={queryInput}
              onChange={(e) => setQueryInput(e.target.value)}
              placeholder={
                editModeActive
                  ? 'Search anime edits, gaming edits, transitions, sounds, @creators...'
                  : 'Search videos, edits, sounds, @creators, or #tags...'
              }
              aria-label="Search HopPic"
              className="w-full min-h-[44px] rounded-lg border border-[var(--hp-border)] bg-[var(--hp-bg)] pl-10 pr-4 text-sm text-[var(--hp-text)] placeholder:text-[var(--hp-muted)] focus:border-[var(--hp-accent)] focus:outline-none"
            />
          </div>
          <button
            type="submit"
            className="min-h-[44px] shrink-0 rounded-lg bg-[var(--hp-accent)] px-5 text-sm font-semibold text-[var(--hp-accent-text)]"
          >
            Search
          </button>
        </form>

        {/* Edit Category Showcase Strip (hidden during full-screen search for clean results) */}
        {!showingSearchResults && (
          <>
            <div className="mt-4 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--hp-muted)]">
                  Categories
                </span>
                <div className="flex flex-wrap items-center gap-2">
                  <div className="inline-flex rounded-lg border border-[var(--hp-border)] bg-[var(--hp-bg)] p-0.5">
                    {(
                      [
                        { id: 'all', label: 'All' },
                        { id: 'direct_upload', label: 'Uploads' },
                        { id: 'external_index', label: 'Featured' },
                      ] as const
                    ).map((src) => (
                      <button
                        key={src.id}
                        type="button"
                        onClick={() => setSourceFilter(src.id)}
                        className={`min-h-[30px] shrink-0 whitespace-nowrap rounded-md px-2.5 text-[11px] font-medium transition-colors ${
                          sourceFilter === src.id
                            ? 'bg-[var(--hp-surface-2)] text-[var(--hp-text)]'
                            : 'text-[var(--hp-muted)] hover:text-[var(--hp-text)]'
                        }`}
                      >
                        {src.label}
                      </button>
                    ))}
                  </div>
                  <div className="w-48">
                    <CustomSelect
                      id="discover-sort"
                      ariaLabel="Sort discovery results"
                      value={sortBy}
                      onChange={(val) => setSortBy(val as DiscoverSort)}
                      options={[
                        { value: 'quality', label: 'Sort: Quality' },
                        { value: 'rising', label: 'Sort: Rising Creators' },
                        { value: 'trending', label: 'Sort: Trending' },
                        { value: 'recent', label: 'Sort: Recent' },
                      ]}
                    />
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-1.5 pb-0.5">
                <button
                  type="button"
                  onClick={() => {
                    setSelectedEditCategory('All');
                  }}
                  className={`min-h-[34px] shrink-0 whitespace-nowrap rounded-lg px-3 text-xs font-medium transition-colors ${
                    selectedEditCategory === 'All' && editModeActive
                      ? 'bg-[var(--hp-brand)] text-[var(--hp-accent-text)]'
                      : 'border border-[var(--hp-border)] bg-[var(--hp-bg)] text-[var(--hp-muted)] hover:text-[var(--hp-text)]'
                  }`}
                >
                  All Edits
                </button>
                {categoryOptions.map((cat) => {
                  const count = data?.editCategoryCounts?.[cat] ?? 0;
                  const isSelected = selectedEditCategory === cat;
                  return (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => {
                        setDiscoveryMode('edits');
                        setSelectedEditCategory(cat);
                        setSectionTab('videos');
                      }}
                      className={`inline-flex min-h-[34px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg px-3 text-xs font-medium transition-colors ${
                        isSelected
                          ? 'bg-[var(--hp-brand)] text-[var(--hp-accent-text)]'
                          : 'border border-[var(--hp-border)] bg-[var(--hp-bg)] text-[var(--hp-muted)] hover:text-[var(--hp-text)]'
                      }`}
                    >
                      <span>{cat}</span>
                      {count > 0 && (
                        <span
                          className={`font-mono-nums text-[10px] ${
                            isSelected ? 'text-white/85' : 'text-[var(--hp-muted)]'
                          }`}
                        >
                          {count}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Discovery Topic Filter Row */}
            <div className="mt-3 flex flex-wrap items-center gap-1.5">
              {(['All', ...DISCOVERY_TOPICS] as Array<'All' | DiscoveryTopic>).map((topic) => (
                <button
                  key={topic}
                  type="button"
                  onClick={() => setSelectedTopic(topic)}
                  className={`min-h-[32px] shrink-0 whitespace-nowrap rounded-lg px-2.5 text-[11px] font-medium transition-colors ${
                    selectedTopic === topic
                      ? 'bg-[var(--hp-accent)] text-[var(--hp-accent-text)]'
                      : 'border border-[var(--hp-border)] bg-[var(--hp-bg)] text-[var(--hp-muted)] hover:text-[var(--hp-text)]'
                  }`}
                >
                  {topic}
                </button>
              ))}
            </div>
          </>
        )}

        {/* Result Category Filter Tabs */}
        {!isRestricted && (
          <div className="mt-3 flex flex-wrap items-center gap-1.5 border-t border-[var(--hp-border)] pt-3">
            {(
              [
                { id: 'all', label: showingSearchResults ? 'Top Results' : editModeActive ? 'Edit Showcase' : 'Trending Now' },
                { id: 'videos', label: `Videos (${totalMatchedCount})` },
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
          <span>{showingSearchResults ? `Searching "${submittedQuery}"...` : 'Loading discovery catalog...'}</span>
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
          {/* Cinematic Spotlight Hero for #1 Trending Clip */}
          {sectionTab === 'all' && !showingSearchResults && !editModeActive && (() => {
            const rawList = data.trendingNowVideos || data.trendingVideos || [];
            const safeList = rawList.filter(isSafeSpotlightCandidate);
            const spot = safeList[0] || rawList[0];
            if (!spot) return null;
            return (
              <div className="relative overflow-hidden rounded-2xl border border-white/16 bg-[#0C0D0F] shadow-[inset_0_1px_0_rgba(255,255,255,0.18),0_24px_64px_rgba(0,0,0,0.56)]">
                {spot.posterUrl && (
                  <img
                    src={spot.posterUrl}
                    alt={spot.title}
                    referrerPolicy="no-referrer"
                    className="h-64 sm:h-80 w-full object-cover opacity-55 blur-[1px] scale-105"
                  />
                )}
                {!spot.posterUrl && (
                  <div className="h-64 sm:h-80 w-full bg-gradient-to-br from-[#2C2F36] via-[#1C1E22] to-[#0C0D0F]" />
                )}
                <div className="absolute inset-0 bg-gradient-to-t from-black/95 via-black/45 to-transparent" />
                <div className="absolute inset-0 bg-gradient-to-r from-black/85 via-black/25 to-transparent" />
                <div className="absolute inset-x-0 bottom-0 p-5 sm:p-8 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
                  <div className="max-w-xl space-y-2">
                    <span className="inline-flex items-center gap-1.5 rounded-md bg-white px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[#121315]">
                      <Flame className="h-3 w-3" />
                      #1 Trending Spotlight
                    </span>
                    <h2 className="text-xl sm:text-3xl font-bold tracking-tight text-white line-clamp-2">
                      {spot.title}
                    </h2>
                    <div className="flex flex-wrap items-center gap-3 text-xs text-white/80">
                      <button
                        type="button"
                        onClick={() => onOpenCreatorProfile(spot.creatorId)}
                        className="font-semibold text-white hover:underline"
                      >
                        @{spot.creatorUsername}
                      </button>
                      <span className="font-mono-nums">{spot.viewsCount} views</span>
                      <span className="font-mono-nums">{spot.likesCount} likes</span>
                      {spot.editCategory && (
                        <span className="rounded bg-white/15 px-2 py-0.5 text-[10px] font-semibold">
                          {spot.editCategory}
                        </span>
                      )}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onOpenVideoInFeed(spot.id)}
                    className="inline-flex shrink-0 min-h-[44px] items-center justify-center gap-2 rounded-xl bg-white px-6 text-sm font-semibold text-[#121315] shadow-xl transition-opacity hover:opacity-90"
                  >
                    <Play className="h-4 w-4 fill-current" />
                    <span>Watch Now</span>
                  </button>
                </div>
              </div>
            );
          })()}

          {/* Segment 9: Trending Now (Anti-manipulation velocity + category filter) */}
          {sectionTab === 'all' && !showingSearchResults && !editModeActive && (
            <section className="hp-panel-surface rounded-2xl border border-[var(--hp-border)] p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="flex items-center gap-2 text-sm font-semibold">
                    <Flame className="h-4 w-4 text-[var(--hp-cyan)]" />
                    <span>Trending Now</span>
                  </h2>
                  <p className="mt-0.5 text-[11px] text-[var(--hp-muted)]">
                    Velocity-weighted by distinct reactions, constructive replies, saves, and edit craft.
                  </p>
                </div>
                <span className="font-mono-nums text-[11px] text-[var(--hp-muted)]">
                  {data.trendingNowTotal ?? data.trendingNowVideos?.length ?? 0} ranked clips
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-1.5 pb-0.5">
                {(['All', ...EDIT_CATEGORIES] as Array<'All' | EditCategory>).map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setTrendingCategory(cat)}
                    className={`min-h-[30px] shrink-0 whitespace-nowrap rounded-md px-2.5 text-[11px] font-medium transition-colors ${
                      trendingCategory === cat
                        ? 'bg-[var(--hp-accent)] text-[var(--hp-accent-text)]'
                        : 'border border-[var(--hp-border)] bg-[var(--hp-bg)] text-[var(--hp-muted)] hover:text-[var(--hp-text)]'
                    }`}
                  >
                    {cat}
                  </button>
                ))}
              </div>

              {(data.trendingNowVideos || []).length === 0 ? (
                <p className="rounded-lg border border-[var(--hp-border)] bg-[var(--hp-bg)] p-4 text-xs text-[var(--hp-muted)]">
                  No trending clips in {trendingCategory} right now. Try All or explore another category.
                </p>
              ) : (
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-6">
                  {(() => {
                    const rawList = data.trendingNowVideos || [];
                    const safeList = rawList.filter(isSafeSpotlightCandidate);
                    return (safeList.length > 0 ? safeList : rawList).slice(0, 6);
                  })().map((video) => (
                    <button
                      key={`tn-${video.id}`}
                      type="button"
                      onClick={() => onOpenVideoInFeed(video.id)}
                      className="group relative aspect-[9/16] overflow-hidden rounded-lg border border-[var(--hp-border)] bg-[#141518] text-left"
                    >
                      {video.posterUrl ? (
                        <img
                          src={video.posterUrl}
                          alt={video.title}
                          loading="lazy"
                          decoding="async"
                          referrerPolicy="no-referrer"
                          className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                        />
                      ) : (
                        <div className="flex h-full w-full items-center justify-center bg-[var(--hp-surface-2)]">
                          <Film className="h-5 w-5 text-white/70" />
                        </div>
                      )}
                      <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/90 via-black/45 to-transparent p-2">
                        <div className="line-clamp-2 text-[11px] font-semibold text-white">{video.title}</div>
                        <div className="mt-0.5 truncate text-[10px] text-white/75">@{video.creatorUsername}</div>
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </section>
          )}

          {/* Segment 9: HopRadar (Personalized New Creator & Community Discovery + Refresh + Not Relevant) */}
          {sectionTab === 'all' && !showingSearchResults && !editModeActive && data.hopRadar && (
            <section className="hp-panel-surface rounded-xl border border-[var(--hp-border)] p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="flex items-center gap-2 text-sm font-semibold">
                    <Compass className="h-4 w-4 text-[var(--hp-cyan)]" />
                    <span>HopRadar · Creators &amp; Rooms to Explore</span>
                  </h2>
                  <p className="mt-0.5 text-[11px] text-[var(--hp-muted)]">
                    Transparent explanations for every suggestion, with one-tap Not Relevant tuning.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setRadarSeed((s) => s + 1)}
                  className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-[var(--hp-border)] bg-[var(--hp-bg)] px-3 text-xs font-semibold text-[var(--hp-text)] hover:border-[var(--hp-accent)]"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  <span>Refresh Radar</span>
                </button>
              </div>

              {radarNotice && (
                <div className="rounded-lg border border-[var(--hp-border-strong)] bg-[var(--hp-bg)] px-3 py-2 text-xs text-[var(--hp-text)]">
                  {radarNotice}
                </div>
              )}

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {data.hopRadar.creators
                  .filter((item) => !dismissedRadarCreators[item.user.id])
                  .map((item) => (
                    <div
                      key={`radar-u-${item.user.id}`}
                      className="flex flex-col justify-between gap-2.5 rounded-lg border border-[var(--hp-border)] bg-[var(--hp-bg)] p-3.5"
                    >
                      <button
                        type="button"
                        onClick={() => onOpenCreatorProfile(item.user.id)}
                        className="flex items-center gap-3 text-left"
                      >
                        <AvatarWithDecor
                          avatarUrl={item.user.avatarUrl}
                          displayName={item.user.displayName}
                          username={item.user.username}
                          decorId={item.user.equippedAvatarDecorId}
                          size="sm"
                        />
                        <div className="min-w-0 flex-1">
                          <div className="truncate text-sm font-semibold">{item.user.displayName}</div>
                          <div className="truncate text-[11px] text-[var(--hp-muted)]">
                            @{item.user.username} · {item.evolutionStageName}
                          </div>
                        </div>
                      </button>
                      <p className="text-[11px] text-[var(--hp-muted)]">{item.reason}</p>
                      <div className="flex items-center justify-between gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => onOpenCreatorProfile(item.user.id)}
                          className="min-h-[30px] rounded-md bg-[var(--hp-surface-2)] px-2.5 text-[11px] font-semibold text-[var(--hp-text)] hover:opacity-90"
                        >
                          View Creator
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleNotRelevantCreator(item.user.id, item.user.username)}
                          aria-label={`Mark @${item.user.username} not relevant`}
                          className="inline-flex min-h-[30px] items-center gap-1 rounded-md border border-[var(--hp-border)] px-2.5 text-[11px] text-[var(--hp-muted)] hover:text-[var(--hp-text)]"
                        >
                          <ThumbsDown className="h-3 w-3" />
                          <span>Not Relevant</span>
                        </button>
                      </div>
                    </div>
                  ))}
              </div>

              {data.hopRadar.communities.length > 0 && (
                <div className="border-t border-[var(--hp-border)] pt-3">
                  <div className="mb-2 flex items-center justify-between">
                    <span className="text-xs font-semibold text-[var(--hp-muted)]">Suggested Communities</span>
                    {onOpenCommunities && (
                      <button
                        type="button"
                        onClick={onOpenCommunities}
                        className="text-xs font-semibold text-[var(--hp-cyan)] hover:underline"
                      >
                        Browse All Rooms
                      </button>
                    )}
                  </div>
                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                    {data.hopRadar.communities.map((item) => (
                      <button
                        key={`radar-g-${item.group.id}`}
                        type="button"
                        onClick={() => onOpenCommunities?.()}
                        className="flex flex-col gap-1 rounded-lg border border-[var(--hp-border)] bg-[var(--hp-bg)] p-3 text-left hover:border-[var(--hp-accent)]"
                      >
                        <div className="flex items-center gap-2 text-sm font-semibold">
                          <Users className="h-4 w-4 text-[var(--hp-cyan)]" />
                          <span className="truncate">{item.group.name}</span>
                        </div>
                        <div className="text-[11px] text-[var(--hp-muted)]">
                          {item.group.category} · {item.group.memberCount} members · {item.reason}
                        </div>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </section>
          )}

          {/* Segment 8: Public HopCollections Showcase */}
          {sectionTab === 'all' && !showingSearchResults && (data.publicCollections?.length || 0) > 0 && (
            <section className="hp-panel-surface rounded-xl border border-[var(--hp-border)] p-5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h2 className="flex items-center gap-2 text-sm font-semibold">
                  <Bookmark className="h-4 w-4 text-[var(--hp-cyan)]" />
                  <span>Featured Public HopCollections</span>
                </h2>
                <span className="text-[11px] text-[var(--hp-muted)]">Curated playlists &amp; themed lists</span>
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {(data.publicCollections || []).slice(0, 6).map((col) => (
                  <button
                    key={col.id}
                    type="button"
                    onClick={() => onOpenCreatorProfile(col.ownerId)}
                    className="flex flex-col justify-between gap-2 rounded-lg border border-[var(--hp-border)] bg-[var(--hp-bg)] p-3.5 text-left hover:border-[var(--hp-accent)]"
                  >
                    <div>
                      <div className="truncate text-sm font-semibold">{col.title}</div>
                      {col.description && (
                        <p className="mt-0.5 line-clamp-2 text-xs text-[var(--hp-muted)]">{col.description}</p>
                      )}
                    </div>
                    <div className="flex items-center justify-between text-[11px] text-[var(--hp-muted)]">
                      <span>by @{col.ownerUsername}</span>
                      <span className="font-mono-nums">{col.itemsCount} clips</span>
                    </div>
                  </button>
                ))}
              </div>
            </section>
          )}

          {/* Trending Hashtags Row */}
          {(sectionTab === 'all' || sectionTab === 'hashtags') && !editModeActive && (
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
          {(sectionTab === 'all' || sectionTab === 'sounds') && !editModeActive && (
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
          {(sectionTab === 'all' || sectionTab === 'creators') && !editModeActive && (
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
                    <AvatarWithDecor
                      avatarUrl={creator.avatarUrl}
                      displayName={creator.displayName}
                      username={creator.username}
                      decorId={creator.equippedAvatarDecorId}
                      size="sm"
                    />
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

          {/* Videos Grid (Lightweight poster thumbnails — zero multi-video decoding overhead on mobile) */}
          {(sectionTab === 'all' || sectionTab === 'videos') && (
            <section className="hp-panel-surface rounded-xl border border-[var(--hp-border)] p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="flex items-center gap-2 text-sm font-semibold">
                  {editModeActive ? (
                    <Scissors className="h-4 w-4 text-[var(--hp-brand)]" />
                  ) : (
                    <Flame className="h-4 w-4 text-[var(--hp-brand)]" />
                  )}
                  <span>
                    {showingSearchResults
                      ? `Videos matching "${submittedQuery}"`
                      : selectedEditCategory !== 'All'
                      ? selectedEditCategory
                      : editModeActive
                      ? 'Top Ranked Edits'
                      : selectedTopic !== 'All'
                      ? `${selectedTopic} Videos`
                      : "What's Trending Videos"}
                  </span>
                </h2>
                <span className="font-mono-nums text-xs text-[var(--hp-muted)]">
                  Showing {displayedVideos.length} of {totalMatchedCount}
                </span>
              </div>

              <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
                {displayedVideos.map((video) => {
                  const isExternal =
                    video.storageClass === 'external_index' || video.rightsBasis === 'authorised_embed';
                  return (
                    <button
                      key={video.id}
                      type="button"
                      onClick={() => onOpenVideoInFeed(video.id)}
                      className="group relative aspect-[9/16] overflow-hidden rounded-lg border border-[var(--hp-border)] bg-[#141518] text-left"
                    >
                      {video.posterUrl ? (
                        <img
                          src={video.posterUrl}
                          alt={video.title}
                          loading="lazy"
                          decoding="async"
                          referrerPolicy="no-referrer"
                          style={
                            video.videoFilter && video.videoFilter !== 'none'
                              ? { filter: getVideoFilterCss(video.videoFilter) }
                              : undefined
                          }
                          className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                        />
                      ) : (
                        <div className="flex h-full w-full flex-col items-center justify-center bg-gradient-to-br from-[#1f2228] via-[#17181c] to-[#0f1013] p-3 text-center text-white/75">
                          <div className="flex h-11 w-11 items-center justify-center rounded-full border border-white/15 bg-white/10">
                            <Film className="h-5 w-5" />
                          </div>
                          <span className="mt-2 line-clamp-2 text-[11px] font-medium text-white/70">
                            {video.editCategory || video.soundTitle || 'HopPic Clip'}
                          </span>
                        </div>
                      )}

                      <div className="absolute top-2 left-2 right-2 flex flex-wrap items-center gap-1">
                        {video.viralBoostActive && (
                          <span className="inline-flex items-center gap-1 rounded bg-amber-500/90 px-1.5 py-0.5 text-[10px] font-bold text-black">
                            <Sparkles className="h-2.5 w-2.5" />
                            Spotlight
                          </span>
                        )}
                        {video.editCategory && (
                          <span className="truncate rounded bg-[var(--hp-brand)]/90 px-1.5 py-0.5 text-[10px] font-semibold text-[var(--hp-accent-text)]">
                            {video.editCategory}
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
                  );
                })}
                {displayedVideos.length === 0 && (
                  <div className="col-span-full rounded-lg border border-[var(--hp-border)] bg-[var(--hp-bg)] p-8 text-center text-sm text-[var(--hp-muted)]">
                    No matching videos found. Try another category, source filter, or search term.
                  </div>
                )}
              </div>

              {data.hasMore && showMatchedGrid && (
                <div className="mt-5 flex justify-center">
                  <button
                    type="button"
                    onClick={() => void handleLoadMore()}
                    disabled={loadingMore}
                    className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-[var(--hp-border-strong)] bg-[var(--hp-bg)] px-6 text-xs font-semibold text-[var(--hp-text)] hover:bg-[var(--hp-surface-2)] disabled:opacity-60"
                  >
                    {loadingMore && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                    <span>{loadingMore ? 'Loading more...' : 'Load More Videos'}</span>
                  </button>
                </div>
              )}
            </section>
          )}
        </>
      )}
    </div>
  );
};
