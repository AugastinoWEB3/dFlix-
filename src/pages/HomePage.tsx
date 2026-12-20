import React, { useMemo, useRef } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { HeroCarousel } from '../components/HeroCarousel';
import { CardSkeletonRow, LandscapeCard, PosterCard } from '../components/ContentCard';
import { SupportAdCard } from '../components/SupportAdCard';
import { useI18n } from '../i18n/i18nContext';
import { useAuth } from '../context/AuthContext';
import type {
  AppRoute,
  DeltaRewardedAdConfig,
  HeroBanner,
  Movie,
  MyListItem,
  NewsArticle,
  Series,
  VideoItem,
  WatchHistoryItem,
} from '../types';

interface HomePageProps {
  banners: HeroBanner[];
  movies: Movie[];
  series: Series[];
  videos: VideoItem[];
  news: NewsArticle[];
  watchHistory: WatchHistoryItem[];
  myList: MyListItem[];
  deltaViewCounts?: Record<string, number>;
  deltaLikeCounts?: Record<string, number>;
  rewardedAdConfig?: DeltaRewardedAdConfig | null;
  loading: boolean;
  seeding: boolean;
  onSeedCatalog: () => void;
  onToggleList: (item: Omit<MyListItem, 'id' | 'userId' | 'addedAt'>) => void;
  onNavigate: (route: AppRoute) => void;
  onOpenAuth: () => void;
}

const MediaRail: React.FC<{
  title: string;
  onViewAll?: () => void;
  viewAllLabel?: string;
  children: React.ReactNode;
}> = ({ title, onViewAll, viewAllLabel, children }) => {
  const scrollerRef = useRef<HTMLDivElement>(null);

  const scroll = (dir: 'prev' | 'next') => {
    const el = scrollerRef.current;
    if (!el) return;
    const step = Math.max(280, el.clientWidth * 0.78);
    el.scrollBy({ left: dir === 'next' ? step : -step, behavior: 'smooth' });
  };

  return (
    <section className="space-y-4">
      <div className="flex items-end justify-between gap-4">
        <h2 className="font-display text-lg sm:text-2xl font-bold text-[#081F16] dark:text-white tracking-tight">
          {title}
        </h2>
        <div className="flex items-center gap-2 shrink-0">
          {onViewAll && (
            <button
              type="button"
              onClick={onViewAll}
              className="text-xs sm:text-sm font-semibold text-[#FF7A00] hover:underline whitespace-nowrap shrink-0"
            >
              {viewAllLabel}
            </button>
          )}
          <div className="hidden md:flex items-center gap-1 ms-1">
            <button
              type="button"
              onClick={() => scroll('prev')}
              aria-label={`Scroll ${title} left`}
              className="p-1.5 rounded-lg border border-[#DDE4E0] dark:border-[#2A2A2A] hover:border-[#FF7A00] text-[#3A5448] dark:text-[#B3B3B3] transition-colors"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => scroll('next')}
              aria-label={`Scroll ${title} right`}
              className="p-1.5 rounded-lg border border-[#DDE4E0] dark:border-[#2A2A2A] hover:border-[#FF7A00] text-[#3A5448] dark:text-[#B3B3B3] transition-colors"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>
      <div
        ref={scrollerRef}
        className="flex gap-4 overflow-x-auto rail-scroll pb-2 -mx-4 px-4 sm:-mx-6 sm:px-6 lg:mx-0 lg:px-0"
      >
        {children}
      </div>
    </section>
  );
};

export const HomePage: React.FC<HomePageProps> = ({
  banners,
  movies,
  series,
  videos,
  news,
  watchHistory,
  myList,
  deltaViewCounts = {},
  deltaLikeCounts = {},
  rewardedAdConfig = null,
  loading,
  seeding,
  onSeedCatalog,
  onToggleList,
  onNavigate,
  onOpenAuth,
}) => {
  const { t, formatDate, formatNumber } = useI18n();
  const { user, isContentAdmin } = useAuth();

  const myListKeys = useMemo(() => new Set(myList.map((i) => `${i.contentType}_${i.contentId}`)), [myList]);

  const continueWatching = useMemo(
    () => watchHistory.filter((w) => !w.completed && w.progressSeconds > 0).slice(0, 12),
    [watchHistory]
  );

  const trendingItems = useMemo(() => {
    const movieScore = (m: Movie) =>
      (m.viewsCount || 0) +
      (deltaViewCounts[`movie_${m.id}`] || 0) +
      ((m.likesCount || 0) + (deltaLikeCounts[`movie_${m.id}`] || 0)) * 2;
    const seriesScore = (s: Series) =>
      (s.viewsCount || 0) +
      (deltaViewCounts[`series_${s.id}`] || 0) +
      ((s.likesCount || 0) + (deltaLikeCounts[`series_${s.id}`] || 0)) * 2;
    const tMovies = movies.filter((m) => m.isTrending).map((m) => ({ kind: 'movie' as const, item: m, score: movieScore(m) }));
    const tSeries = series.filter((s) => s.isTrending).map((s) => ({ kind: 'series' as const, item: s, score: seriesScore(s) }));
    const combined = [...tMovies, ...tSeries].sort((a, b) => b.score - a.score);
    if (combined.length > 0) return combined.slice(0, 14);
    return [
      ...movies.map((m) => ({ kind: 'movie' as const, item: m, score: (m.viewsCount || 0) + (deltaViewCounts[`movie_${m.id}`] || 0) })),
      ...series.map((s) => ({ kind: 'series' as const, item: s, score: (s.viewsCount || 0) + (deltaViewCounts[`series_${s.id}`] || 0) })),
    ]
      .sort((a, b) => b.score - a.score)
      .slice(0, 14);
  }, [deltaLikeCounts, deltaViewCounts, movies, series]);

  const popularMovies = useMemo(
    () =>
      [...movies]
        .filter((m) => m.isPopular || movies.length <= 6)
        .sort(
          (a, b) =>
            (b.viewsCount || 0) +
            (deltaViewCounts[`movie_${b.id}`] || 0) +
            ((b.likesCount || 0) + (deltaLikeCounts[`movie_${b.id}`] || 0)) * 2 -
            ((a.viewsCount || 0) +
              (deltaViewCounts[`movie_${a.id}`] || 0) +
              ((a.likesCount || 0) + (deltaLikeCounts[`movie_${a.id}`] || 0)) * 2)
        )
        .slice(0, 12),
    [deltaLikeCounts, deltaViewCounts, movies]
  );

  const featuredSeries = useMemo(
    () => series.filter((s) => s.isFeatured || series.length <= 6).slice(0, 12),
    [series]
  );

  const popularSeries = useMemo(
    () =>
      [...series]
        .filter((s) => s.isPopular || series.length <= 6)
        .sort(
          (a, b) =>
            (b.viewsCount || 0) +
            (deltaViewCounts[`series_${b.id}`] || 0) -
            ((a.viewsCount || 0) + (deltaViewCounts[`series_${a.id}`] || 0))
        )
        .slice(0, 12),
    [deltaViewCounts, series]
  );

  const recentlyAdded = useMemo(() => {
    const items = [
      ...movies.map((m) => ({ kind: 'movie' as const, item: m, ts: m.createdAt?.toMillis?.() || 0 })),
      ...series.map((s) => ({ kind: 'series' as const, item: s, ts: s.createdAt?.toMillis?.() || 0 })),
    ];
    return items.sort((a, b) => b.ts - a.ts).slice(0, 12);
  }, [movies, series]);

  // Personalized recommendations derived from real user genre/category interactions
  const recommended = useMemo(() => {
    const preferredGenres = new Set<string>();
    myList.forEach((m) => {
      if (m.category) preferredGenres.add(m.category.toLowerCase());
    });
    watchHistory.forEach((w) => {
      const m = movies.find((mv) => mv.id === w.contentId);
      if (m?.genre) preferredGenres.add(m.genre.toLowerCase());
      const s = series.find((sr) => sr.id === w.seriesId);
      if (s?.genre) preferredGenres.add(s.genre.toLowerCase());
    });

    const candidates = [
      ...movies.map((m) => ({
        kind: 'movie' as const,
        item: m,
        affinity:
          (preferredGenres.has(m.genre.toLowerCase()) ? 10 : 0) +
          (preferredGenres.has(m.category.toLowerCase()) ? 6 : 0) +
          m.likesCount,
      })),
      ...series.map((s) => ({
        kind: 'series' as const,
        item: s,
        affinity:
          (preferredGenres.has(s.genre.toLowerCase()) ? 10 : 0) +
          (preferredGenres.has(s.category.toLowerCase()) ? 6 : 0) +
          s.likesCount,
      })),
    ];
    return candidates.sort((a, b) => b.affinity - a.affinity).slice(0, 10);
  }, [movies, myList, series, watchHistory]);

  const hasAnyContent = movies.length > 0 || series.length > 0 || videos.length > 0 || news.length > 0;

  // Derive fallback hero slides if admin published content but hasn't created custom heroBanners yet
  const effectiveBanners: HeroBanner[] = useMemo(() => {
    if (banners.length > 0) return banners;
    const derived: HeroBanner[] = [];
    movies.slice(0, 2).forEach((m, i) => {
      derived.push({
        id: `auto_mov_${m.id}`,
        title: m.title,
        description: m.description,
        backdropUrl: m.backdropUrl || m.posterUrl,
        contentType: 'movie',
        contentId: m.id,
        category: m.category,
        genre: m.genre,
        releaseYear: m.releaseYear,
        contentRating: m.contentRating,
        ctaLabel: t('action.watchNow'),
        ctaUrl: '',
        displayOrder: i,
        isActive: true,
      });
    });
    series.slice(0, 1).forEach((s, i) => {
      derived.push({
        id: `auto_ser_${s.id}`,
        title: s.title,
        description: s.description,
        backdropUrl: s.backdropUrl || s.posterUrl,
        contentType: 'series',
        contentId: s.id,
        category: s.category,
        genre: s.genre,
        releaseYear: s.releaseYear,
        contentRating: s.contentRating,
        ctaLabel: t('action.watchNow'),
        ctaUrl: '',
        displayOrder: 10 + i,
        isActive: true,
      });
    });
    return derived;
  }, [banners, movies, series, t]);

  return (
    <div>
      <HeroCarousel
        banners={effectiveBanners}
        loading={loading}
        isAdmin={isContentAdmin}
        isSignedIn={Boolean(user)}
        seeding={seeding}
        onSeedCatalog={onSeedCatalog}
        onNavigate={onNavigate}
        onOpenAuth={onOpenAuth}
      />

      <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 mt-8 sm:mt-10 space-y-12 sm:space-y-14">
        {loading ? (
          <>
            <div className="space-y-4">
              <div className="h-6 w-40 rounded bg-[#E7ECE9] dark:bg-[#202020] animate-pulse" />
              <CardSkeletonRow variant="poster" />
            </div>
            <div className="space-y-4">
              <div className="h-6 w-48 rounded bg-[#E7ECE9] dark:bg-[#202020] animate-pulse" />
              <CardSkeletonRow variant="landscape" count={4} />
            </div>
          </>
        ) : !hasAnyContent ? null : (
          <>
            {/* Continue Watching */}
            {continueWatching.length > 0 && (
              <MediaRail
                title={t('home.continueWatching')}
                onViewAll={() => onNavigate({ page: 'my-list' })}
                viewAllLabel={t('action.viewAll')}
              >
                {continueWatching.map((w) => (
                  <LandscapeCard
                    key={w.id}
                    className="w-64 sm:w-72 lg:w-80"
                    title={w.title}
                    subtitle={w.subtitle}
                    imageUrl={w.backdropUrl || w.posterUrl}
                    progressSeconds={w.progressSeconds}
                    durationSeconds={w.durationSeconds}
                    fallbackType={w.contentType === 'episode' ? 'series' : w.contentType}
                    meta={[w.contentType === 'episode' ? `S${w.seasonNumber} E${w.episodeNumber}` : w.contentType]}
                    onOpen={() => {
                      if (w.contentType === 'movie') {
                        onNavigate({ page: 'movie-detail', id: w.contentId, autoplay: true });
                      } else if (w.contentType === 'video') {
                        onNavigate({ page: 'video-detail', id: w.contentId, autoplay: true });
                      } else if (w.contentType === 'episode' && w.seriesId) {
                        onNavigate({
                          page: 'series-detail',
                          id: w.seriesId,
                          seasonId: w.seasonId,
                          episodeId: w.contentId,
                          autoplay: true,
                        });
                      }
                    }}
                  />
                ))}
              </MediaRail>
            )}

            {/* Trending Now */}
            {trendingItems.length > 0 && (
              <MediaRail title={t('home.trendingNow')}>
                {trendingItems.map(({ kind, item }) => (
                  <PosterCard
                    key={`${kind}_${item.id}`}
                    className="w-36 sm:w-44 lg:w-48"
                    type={kind}
                    title={item.title}
                    imageUrl={item.posterUrl}
                    year={item.releaseYear}
                    category={item.genre || item.category}
                    duration={kind === 'movie' ? (item as Movie).duration : `${(item as Series).seasonsCount || 1}S`}
                    contentRating={item.contentRating}
                    isVip={item.isVip}
                    inList={myListKeys.has(`${kind}_${item.id}`)}
                    onOpen={() =>
                      onNavigate(
                        kind === 'movie'
                          ? { page: 'movie-detail', id: item.id }
                          : { page: 'series-detail', id: item.id }
                      )
                    }
                    onToggleList={(e) => {
                      e.stopPropagation();
                      onToggleList({
                        contentId: item.id,
                        contentType: kind,
                        title: item.title,
                        posterUrl: item.posterUrl,
                        releaseYear: item.releaseYear,
                        category: item.genre || item.category,
                        duration: kind === 'movie' ? (item as Movie).duration : `${(item as Series).seasonsCount || 1} Seasons`,
                        contentRating: item.contentRating,
                      });
                    }}
                  />
                ))}
              </MediaRail>
            )}

            {/* Latest Movies */}
            {movies.length > 0 && (
              <MediaRail
                title={t('home.latestMovies')}
                onViewAll={() => onNavigate({ page: 'movies' })}
                viewAllLabel={t('action.viewAll')}
              >
                {movies.slice(0, 12).map((m) => (
                  <PosterCard
                    key={m.id}
                    className="w-36 sm:w-44 lg:w-48"
                    type="movie"
                    title={m.title}
                    imageUrl={m.posterUrl}
                    year={m.releaseYear}
                    category={m.genre || m.category}
                    duration={m.duration}
                    contentRating={m.contentRating}
                    isVip={m.isVip}
                    inList={myListKeys.has(`movie_${m.id}`)}
                    onOpen={() => onNavigate({ page: 'movie-detail', id: m.id })}
                    onToggleList={(e) => {
                      e.stopPropagation();
                      onToggleList({
                        contentId: m.id,
                        contentType: 'movie',
                        title: m.title,
                        posterUrl: m.posterUrl,
                        releaseYear: m.releaseYear,
                        category: m.genre || m.category,
                        duration: m.duration,
                        contentRating: m.contentRating,
                      });
                    }}
                  />
                ))}
              </MediaRail>
            )}

            {/* Featured Series */}
            {featuredSeries.length > 0 && (
              <MediaRail
                title={t('home.featuredSeries')}
                onViewAll={() => onNavigate({ page: 'series' })}
                viewAllLabel={t('action.viewAll')}
              >
                {featuredSeries.map((s) => (
                  <PosterCard
                    key={s.id}
                    className="w-36 sm:w-44 lg:w-48"
                    type="series"
                    title={s.title}
                    imageUrl={s.posterUrl}
                    year={s.releaseYear}
                    category={s.genre || s.category}
                    duration={`${s.seasonsCount || 0}S`}
                    contentRating={s.contentRating}
                    isVip={s.isVip}
                    inList={myListKeys.has(`series_${s.id}`)}
                    onOpen={() => onNavigate({ page: 'series-detail', id: s.id })}
                    onToggleList={(e) => {
                      e.stopPropagation();
                      onToggleList({
                        contentId: s.id,
                        contentType: 'series',
                        title: s.title,
                        posterUrl: s.posterUrl,
                        releaseYear: s.releaseYear,
                        category: s.genre || s.category,
                        duration: `${s.seasonsCount || 0} Seasons`,
                        contentRating: s.contentRating,
                      });
                    }}
                  />
                ))}
              </MediaRail>
            )}

            {/* Latest Videos */}
            {videos.length > 0 && (
              <MediaRail
                title={t('home.latestVideos')}
                onViewAll={() => onNavigate({ page: 'videos' })}
                viewAllLabel={t('action.viewAll')}
              >
                {videos.slice(0, 10).map((v) => (
                  <LandscapeCard
                    key={v.id}
                    className="w-64 sm:w-72 lg:w-80"
                    title={v.title}
                    imageUrl={v.thumbnailUrl}
                    duration={v.duration}
                    isVip={v.isVip}
                    fallbackType="video"
                    meta={[v.category, `${formatNumber((v.viewsCount || 0) + (deltaViewCounts[`video_${v.id}`] || 0))} ${t('detail.views')}`, formatDate(v.uploadDate)]}
                    onOpen={() => onNavigate({ page: 'video-detail', id: v.id })}
                  />
                ))}
              </MediaRail>
            )}

            {/* Popular Movies (shown when distinct/rich catalog) */}
            {popularMovies.length > 1 && (
              <MediaRail
                title={t('home.popularMovies')}
                onViewAll={() => onNavigate({ page: 'movies' })}
                viewAllLabel={t('action.viewAll')}
              >
                {popularMovies.map((m) => (
                  <PosterCard
                    key={`pop_${m.id}`}
                    className="w-36 sm:w-44 lg:w-48"
                    type="movie"
                    title={m.title}
                    imageUrl={m.posterUrl}
                    year={m.releaseYear}
                    category={m.genre}
                    duration={m.duration}
                    contentRating={m.contentRating}
                    isVip={m.isVip}
                    inList={myListKeys.has(`movie_${m.id}`)}
                    onOpen={() => onNavigate({ page: 'movie-detail', id: m.id })}
                  />
                ))}
              </MediaRail>
            )}

            {/* Popular Series */}
            {popularSeries.length > 1 && (
              <MediaRail
                title={t('home.popularSeries')}
                onViewAll={() => onNavigate({ page: 'series' })}
                viewAllLabel={t('action.viewAll')}
              >
                {popularSeries.map((s) => (
                  <PosterCard
                    key={`pops_${s.id}`}
                    className="w-36 sm:w-44 lg:w-48"
                    type="series"
                    title={s.title}
                    imageUrl={s.posterUrl}
                    year={s.releaseYear}
                    category={s.genre}
                    duration={`${s.seasonsCount || 0}S`}
                    contentRating={s.contentRating}
                    isVip={s.isVip}
                    inList={myListKeys.has(`series_${s.id}`)}
                    onOpen={() => onNavigate({ page: 'series-detail', id: s.id })}
                  />
                ))}
              </MediaRail>
            )}

            {/* Recommended for You / Recently Added */}
            {user && recommended.length > 0 && (
              <MediaRail title={t('home.recommended')}>
                {recommended.map(({ kind, item }) => (
                  <PosterCard
                    key={`rec_${kind}_${item.id}`}
                    className="w-36 sm:w-44 lg:w-48"
                    type={kind}
                    title={item.title}
                    imageUrl={item.posterUrl}
                    year={item.releaseYear}
                    category={item.genre || item.category}
                    contentRating={item.contentRating}
                    isVip={item.isVip}
                    inList={myListKeys.has(`${kind}_${item.id}`)}
                    onOpen={() =>
                      onNavigate(
                        kind === 'movie'
                          ? { page: 'movie-detail', id: item.id }
                          : { page: 'series-detail', id: item.id }
                      )
                    }
                  />
                ))}
              </MediaRail>
            )}

            {recentlyAdded.length > 0 && !user && (
              <MediaRail title={t('home.recentlyAdded')}>
                {recentlyAdded.map(({ kind, item }) => (
                  <PosterCard
                    key={`new_${kind}_${item.id}`}
                    className="w-36 sm:w-44 lg:w-48"
                    type={kind}
                    title={item.title}
                    imageUrl={item.posterUrl}
                    year={item.releaseYear}
                    category={item.category || item.genre}
                    contentRating={item.contentRating}
                    isVip={item.isVip}
                    onOpen={() =>
                      onNavigate(
                        kind === 'movie'
                          ? { page: 'movie-detail', id: item.id }
                          : { page: 'series-detail', id: item.id }
                      )
                    }
                  />
                ))}
              </MediaRail>
            )}

            {/* Voluntary Delta Rewarded Ad (hidden outside supported Delta Mini App or when disabled in Admin) */}
            <SupportAdCard config={rewardedAdConfig} />

            {/* Latest News */}
            {news.length > 0 && (
              <MediaRail
                title={t('home.latestNews')}
                onViewAll={() => onNavigate({ page: 'news' })}
                viewAllLabel={t('action.viewAll')}
              >
                {news.slice(0, 8).map((article) => (
                  <LandscapeCard
                    key={article.id}
                    className="w-72 sm:w-80 lg:w-96"
                    title={article.headline}
                    subtitle={article.summary}
                    imageUrl={article.coverImageUrl}
                    fallbackType="news"
                    meta={[
                      article.category,
                      article.author,
                      formatDate(article.publishedDate),
                      `${article.readTimeMinutes} ${t('detail.readMin')}`,
                    ]}
                    onOpen={() => onNavigate({ page: 'news-detail', id: article.id })}
                  />
                ))}
              </MediaRail>
            )}
          </>
        )}
      </div>
    </div>
  );
};
