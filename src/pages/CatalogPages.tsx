import React, { useMemo, useState } from 'react';
import { Search, SlidersHorizontal, Film, Tv, Video } from 'lucide-react';
import { LandscapeCard, PosterCard } from '../components/ContentCard';
import { useI18n } from '../i18n/i18nContext';
import type { AppRoute, CategoryItem, GenreItem, Movie, MyListItem, Series, VideoItem } from '../types';

const PAGE_SIZE = 24;

interface MoviesPageProps {
  movies: Movie[];
  categories: CategoryItem[];
  genres: GenreItem[];
  myList: MyListItem[];
  deltaViewCounts?: Record<string, number>;
  deltaLikeCounts?: Record<string, number>;
  loading: boolean;
  onToggleList: (item: Omit<MyListItem, 'id' | 'userId' | 'addedAt'>) => void;
  onNavigate: (route: AppRoute) => void;
}

export const MoviesPage: React.FC<MoviesPageProps> = ({
  movies,
  categories,
  genres,
  myList,
  deltaViewCounts = {},
  deltaLikeCounts = {},
  loading,
  onToggleList,
  onNavigate,
}) => {
  const { t } = useI18n();
  const [tab, setTab] = useState<'all' | 'latest' | 'popular' | 'trending'>('all');
  const [selectedGenre, setSelectedGenre] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('');
  const [sortBy, setSortBy] = useState<'newest' | 'views' | 'likes'>('newest');
  const [searchText, setSearchText] = useState('');
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);

  const myListKeys = useMemo(() => new Set(myList.map((i) => `${i.contentType}_${i.contentId}`)), [myList]);

  const genreOptions = useMemo(() => {
    const set = new Set<string>(genres.map((g) => g.name));
    movies.forEach((m) => m.genre && set.add(m.genre));
    return Array.from(set).sort();
  }, [genres, movies]);

  const categoryOptions = useMemo(() => {
    const set = new Set<string>(categories.filter((c) => c.scope === 'movie' || c.scope === 'all').map((c) => c.name));
    movies.forEach((m) => m.category && set.add(m.category));
    return Array.from(set).sort();
  }, [categories, movies]);

  const filtered = useMemo(() => {
    const q = searchText.trim().toLowerCase();
    let list = [...movies];
    if (tab === 'popular') list = list.filter((m) => m.isPopular);
    if (tab === 'trending') list = list.filter((m) => m.isTrending);
    if (selectedGenre) list = list.filter((m) => m.genre.toLowerCase() === selectedGenre.toLowerCase());
    if (selectedCategory) list = list.filter((m) => m.category.toLowerCase() === selectedCategory.toLowerCase());
    if (q) {
      list = list.filter(
        (m) =>
          m.title.toLowerCase().includes(q) ||
          m.description.toLowerCase().includes(q) ||
          m.director.toLowerCase().includes(q) ||
          m.genre.toLowerCase().includes(q) ||
          m.cast.some((c) => c.toLowerCase().includes(q))
      );
    }
    if (sortBy === 'views') {
      list.sort(
        (a, b) =>
          (b.viewsCount || 0) +
          (deltaViewCounts[`movie_${b.id}`] || 0) -
          ((a.viewsCount || 0) + (deltaViewCounts[`movie_${a.id}`] || 0))
      );
    } else if (sortBy === 'likes') {
      list.sort(
        (a, b) =>
          (b.likesCount || 0) +
          (deltaLikeCounts[`movie_${b.id}`] || 0) -
          ((a.likesCount || 0) + (deltaLikeCounts[`movie_${a.id}`] || 0))
      );
    } else {
      list.sort((a, b) => b.releaseYear - a.releaseYear || (b.createdAt?.toMillis?.() || 0) - (a.createdAt?.toMillis?.() || 0));
    }
    return list;
  }, [deltaLikeCounts, deltaViewCounts, movies, searchText, selectedCategory, selectedGenre, sortBy, tab]);

  const hasFilters = Boolean(selectedGenre || selectedCategory || searchText || tab !== 'all');

  return (
    <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10 space-y-8">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight">{t('nav.movies')}</h1>
          <p className="mt-1 text-sm text-[#3A5448] dark:text-[#B3B3B3] tabular-nums">
            {filtered.length} {t('nav.movies').toLowerCase()}
          </p>
        </div>
        <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-[#F4F6F5] dark:bg-[#181818] border border-[#DDE4E0] dark:border-[#2A2A2A] overflow-x-auto rail-scroll">
          {(
            [
              ['all', t('catalog.all')],
              ['latest', t('catalog.latest')],
              ['popular', t('catalog.popular')],
              ['trending', t('catalog.trending')],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setTab(key)}
              className={`px-3.5 py-1.5 rounded-md text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                tab === key
                  ? 'bg-[#FF7A00] text-white'
                  : 'text-[#3A5448] dark:text-[#B3B3B3] hover:text-[#081F16] dark:hover:text-white'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* Filter Bar */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="relative">
          <Search className="w-4 h-4 text-[#83A392] dark:text-[#B3B3B3] absolute start-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchText}
            onChange={(e) => setSearchText(e.target.value)}
            placeholder={`${t('nav.search')} ${t('nav.movies').toLowerCase()}...`}
            className="w-full ps-10 pe-3 py-2.5 rounded-lg border border-[#DDE4E0] dark:border-[#2A2A2A] bg-[#FFFFFF] dark:bg-[#181818] text-sm focus:border-[#FF7A00] focus:outline-none"
          />
        </div>
        <select
          value={selectedCategory}
          onChange={(e) => setSelectedCategory(e.target.value)}
          aria-label={t('catalog.category')}
          className="px-3 py-2.5 rounded-lg border border-[#DDE4E0] dark:border-[#2A2A2A] bg-[#FFFFFF] dark:bg-[#181818] text-sm focus:border-[#FF7A00] focus:outline-none"
        >
          <option value="">{t('catalog.allCategories')}</option>
          {categoryOptions.map((c) => (
            <option key={c} value={c}>{c}</option>
          ))}
        </select>
        <select
          value={selectedGenre}
          onChange={(e) => setSelectedGenre(e.target.value)}
          aria-label={t('catalog.genre')}
          className="px-3 py-2.5 rounded-lg border border-[#DDE4E0] dark:border-[#2A2A2A] bg-[#FFFFFF] dark:bg-[#181818] text-sm focus:border-[#FF7A00] focus:outline-none"
        >
          <option value="">{t('catalog.allGenres')}</option>
          {genreOptions.map((g) => (
            <option key={g} value={g}>{g}</option>
          ))}
        </select>
        <div className="flex gap-2">
          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as 'newest' | 'views' | 'likes')}
            aria-label={t('catalog.sortBy')}
            className="flex-1 px-3 py-2.5 rounded-lg border border-[#DDE4E0] dark:border-[#2A2A2A] bg-[#FFFFFF] dark:bg-[#181818] text-sm focus:border-[#FF7A00] focus:outline-none"
          >
            <option value="newest">{t('catalog.newest')}</option>
            <option value="views">{t('catalog.mostViewed')}</option>
            <option value="likes">{t('catalog.mostLiked')}</option>
          </select>
          {hasFilters && (
            <button
              type="button"
              onClick={() => {
                setTab('all');
                setSelectedGenre('');
                setSelectedCategory('');
                setSearchText('');
              }}
              className="px-3 py-2.5 rounded-lg border border-[#DDE4E0] dark:border-[#2A2A2A] text-xs font-medium hover:border-[#FF7A00] whitespace-nowrap shrink-0"
            >
              {t('action.resetFilters')}
            </button>
          )}
        </div>
      </div>

      {loading ? (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-4 sm:gap-5">
          {Array.from({ length: 12 }).map((_, i) => (
            <div key={i} className="aspect-[3/4] rounded-lg animate-pulse bg-[#E7ECE9] dark:bg-[#202020]" />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="py-20 text-center border border-[#DDE4E0] dark:border-[#2A2A2A] rounded-xl bg-[#F4F6F5] dark:bg-[#181818]/60">
          <Film className="w-10 h-10 text-[#FF7A00] mx-auto mb-3" />
          <h3 className="font-display text-lg font-semibold">
            {movies.length === 0 ? t('catalog.emptyMovies') : t('catalog.noResults')}
          </h3>
          <p className="mt-1 text-sm text-[#3A5448] dark:text-[#B3B3B3]">{t('catalog.noResultsHint')}</p>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-4 sm:gap-5">
            {filtered.slice(0, visibleCount).map((m) => (
              <PosterCard
                key={m.id}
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
          </div>
          {filtered.length > visibleCount && (
            <div className="flex justify-center pt-4">
              <button
                type="button"
                onClick={() => setVisibleCount((n) => n + PAGE_SIZE)}
                className="px-6 py-2.5 rounded-lg border border-[#1B5138] dark:border-[#2A2A2A] hover:border-[#FF7A00] text-sm font-semibold transition-colors"
              >
                Load More ({filtered.length - visibleCount})
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
};

interface SeriesPageProps {
  series: Series[];
  genres: GenreItem[];
  myList: MyListItem[];
  loading: boolean;
  onToggleList: (item: Omit<MyListItem, 'id' | 'userId' | 'addedAt'>) => void;
  onNavigate: (route: AppRoute) => void;
}

export const SeriesPage: React.FC<SeriesPageProps> = ({
  series,
  genres,
  myList,
  loading,
  onToggleList,
  onNavigate,
}) => {
  const { t } = useI18n();
  const [tab, setTab] = useState<'all' | 'featured' | 'popular' | 'trending'>('all');
  const [selectedGenre, setSelectedGenre] = useState('');
  const [searchText, setSearchText] = useState('');

  const myListKeys = useMemo(() => new Set(myList.map((i) => `${i.contentType}_${i.contentId}`)), [myList]);

  const genreOptions = useMemo(() => {
    const set = new Set<string>(genres.map((g) => g.name));
    series.forEach((s) => s.genre && set.add(s.genre));
    return Array.from(set).sort();
  }, [genres, series]);

  const filtered = useMemo(() => {
    const q = searchText.trim().toLowerCase();
    let list = [...series];
    if (tab === 'featured') list = list.filter((s) => s.isFeatured);
    if (tab === 'popular') list = list.filter((s) => s.isPopular);
    if (tab === 'trending') list = list.filter((s) => s.isTrending);
    if (selectedGenre) list = list.filter((s) => s.genre.toLowerCase() === selectedGenre.toLowerCase());
    if (q) {
      list = list.filter(
        (s) =>
          s.title.toLowerCase().includes(q) ||
          s.description.toLowerCase().includes(q) ||
          s.genre.toLowerCase().includes(q) ||
          s.cast.some((c) => c.toLowerCase().includes(q))
      );
    }
    return list;
  }, [searchText, selectedGenre, series, tab]);

  return (
    <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10 space-y-8">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight">{t('nav.series')}</h1>
          <p className="mt-1 text-sm text-[#3A5448] dark:text-[#B3B3B3] tabular-nums">
            {filtered.length} {t('nav.series').toLowerCase()}
          </p>
        </div>
        <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-[#F4F6F5] dark:bg-[#181818] border border-[#DDE4E0] dark:border-[#2A2A2A] overflow-x-auto rail-scroll">
          {(
            [
              ['all', t('catalog.all')],
              ['featured', t('catalog.featured')],
              ['popular', t('catalog.popular')],
              ['trending', t('catalog.trending')],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setTab(key)}
              className={`px-3.5 py-1.5 rounded-md text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                tab === key
                  ? 'bg-[#FF7A00] text-white'
                  : 'text-[#3A5448] dark:text-[#B3B3B3] hover:text-[#081F16] dark:hover:text-white'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
        <div className="relative lg:col-span-2">
          <Search className="w-4 h-4 text-[#83A392] dark:text-[#B3B3B3] absolute start-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchText}
            onChange={(e) => setSearchText(e.target.value)}
            placeholder={`${t('nav.search')} ${t('nav.series').toLowerCase()}...`}
            className="w-full ps-10 pe-3 py-2.5 rounded-lg border border-[#DDE4E0] dark:border-[#2A2A2A] bg-[#FFFFFF] dark:bg-[#181818] text-sm focus:border-[#FF7A00] focus:outline-none"
          />
        </div>
        <select
          value={selectedGenre}
          onChange={(e) => setSelectedGenre(e.target.value)}
          aria-label={t('catalog.genre')}
          className="px-3 py-2.5 rounded-lg border border-[#DDE4E0] dark:border-[#2A2A2A] bg-[#FFFFFF] dark:bg-[#181818] text-sm focus:border-[#FF7A00] focus:outline-none"
        >
          <option value="">{t('catalog.allGenres')}</option>
          {genreOptions.map((g) => (
            <option key={g} value={g}>{g}</option>
          ))}
        </select>
      </div>

      {loading ? (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-4 sm:gap-5">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="aspect-[3/4] rounded-lg animate-pulse bg-[#E7ECE9] dark:bg-[#202020]" />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="py-20 text-center border border-[#DDE4E0] dark:border-[#2A2A2A] rounded-xl bg-[#F4F6F5] dark:bg-[#181818]/60">
          <Tv className="w-10 h-10 text-[#FF7A00] mx-auto mb-3" />
          <h3 className="font-display text-lg font-semibold">
            {series.length === 0 ? t('catalog.emptySeries') : t('catalog.noResults')}
          </h3>
          <p className="mt-1 text-sm text-[#3A5448] dark:text-[#B3B3B3]">{t('catalog.noResultsHint')}</p>
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-4 sm:gap-5">
          {filtered.map((s) => (
            <PosterCard
              key={s.id}
              type="series"
              title={s.title}
              imageUrl={s.posterUrl}
              year={s.releaseYear}
              category={s.genre || s.category}
              duration={`${s.seasonsCount || 0}S · ${s.episodesCount || 0}E`}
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
        </div>
      )}
    </div>
  );
};

interface VideosPageProps {
  videos: VideoItem[];
  categories: CategoryItem[];
  deltaViewCounts?: Record<string, number>;
  deltaLikeCounts?: Record<string, number>;
  loading: boolean;
  onNavigate: (route: AppRoute) => void;
}

const DEFAULT_VIDEO_CATEGORIES = [
  'Entertainment',
  'Documentaries',
  'Music Videos',
  'Educational Videos',
  'Interviews',
  'Trailers',
  'Short Films',
  'Other',
];

export const VideosPage: React.FC<VideosPageProps> = ({
  videos,
  categories,
  deltaViewCounts = {},
  deltaLikeCounts = {},
  loading,
  onNavigate,
}) => {
  const { t, formatDate, formatNumber } = useI18n();
  const [selectedCat, setSelectedCat] = useState('');
  const [searchText, setSearchText] = useState('');
  const [sortBy, setSortBy] = useState<'newest' | 'views' | 'likes'>('newest');

  const catList = useMemo(() => {
    const set = new Set<string>(DEFAULT_VIDEO_CATEGORIES);
    categories.filter((c) => c.scope === 'video' || c.scope === 'all').forEach((c) => set.add(c.name));
    videos.forEach((v) => v.category && set.add(v.category));
    return Array.from(set);
  }, [categories, videos]);

  const filtered = useMemo(() => {
    const q = searchText.trim().toLowerCase();
    let list = [...videos];
    if (selectedCat) list = list.filter((v) => v.category.toLowerCase() === selectedCat.toLowerCase());
    if (q) {
      list = list.filter(
        (v) =>
          v.title.toLowerCase().includes(q) ||
          v.description.toLowerCase().includes(q) ||
          v.category.toLowerCase().includes(q) ||
          v.creatorName.toLowerCase().includes(q)
      );
    }
    if (sortBy === 'views') {
      list.sort(
        (a, b) =>
          (b.viewsCount || 0) +
          (deltaViewCounts[`video_${b.id}`] || 0) -
          ((a.viewsCount || 0) + (deltaViewCounts[`video_${a.id}`] || 0))
      );
    } else if (sortBy === 'likes') {
      list.sort(
        (a, b) =>
          (b.likesCount || 0) +
          (deltaLikeCounts[`video_${b.id}`] || 0) -
          ((a.likesCount || 0) + (deltaLikeCounts[`video_${a.id}`] || 0))
      );
    }
    return list;
  }, [deltaLikeCounts, deltaViewCounts, searchText, selectedCat, sortBy, videos]);

  return (
    <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10 space-y-8">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight">{t('nav.videos')}</h1>
          <p className="mt-1 text-sm text-[#3A5448] dark:text-[#B3B3B3] tabular-nums">
            {filtered.length} {t('nav.videos').toLowerCase()}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <div className="relative">
            <Search className="w-4 h-4 text-[#83A392] dark:text-[#B3B3B3] absolute start-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchText}
              onChange={(e) => setSearchText(e.target.value)}
              placeholder={`${t('nav.search')}...`}
              className="ps-9 pe-3 py-2 rounded-lg border border-[#DDE4E0] dark:border-[#2A2A2A] bg-[#FFFFFF] dark:bg-[#181818] text-sm focus:border-[#FF7A00] focus:outline-none"
            />
          </div>
          <div className="inline-flex items-center gap-1.5 px-2.5 py-2 rounded-lg border border-[#DDE4E0] dark:border-[#2A2A2A] bg-[#FFFFFF] dark:bg-[#181818]">
            <SlidersHorizontal className="w-3.5 h-3.5 text-[#FF7A00]" />
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as 'newest' | 'views' | 'likes')}
              className="bg-transparent text-xs font-medium focus:outline-none"
              aria-label={t('catalog.sortBy')}
            >
              <option value="newest">{t('catalog.newest')}</option>
              <option value="views">{t('catalog.mostViewed')}</option>
              <option value="likes">{t('catalog.mostLiked')}</option>
            </select>
          </div>
        </div>
      </div>

      {/* Category Filter Buttons */}
      <div className="flex items-center gap-2 overflow-x-auto rail-scroll pb-1">
        <button
          type="button"
          onClick={() => setSelectedCat('')}
          className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 border transition-colors ${
            selectedCat === ''
              ? 'bg-[#FF7A00] border-[#FF7A00] text-white'
              : 'border-[#DDE4E0] dark:border-[#2A2A2A] text-[#3A5448] dark:text-[#B3B3B3] hover:border-[#FF7A00]'
          }`}
        >
          {t('catalog.allCategories')}
        </button>
        {catList.map((cat) => (
          <button
            key={cat}
            type="button"
            onClick={() => setSelectedCat(cat)}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 border transition-colors ${
              selectedCat === cat
                ? 'bg-[#FF7A00] border-[#FF7A00] text-white'
                : 'border-[#DDE4E0] dark:border-[#2A2A2A] text-[#3A5448] dark:text-[#B3B3B3] hover:border-[#FF7A00]'
            }`}
          >
            {cat}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
          {Array.from({ length: 8 }).map((_, i) => (
            <div key={i} className="aspect-video rounded-lg animate-pulse bg-[#E7ECE9] dark:bg-[#202020]" />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="py-20 text-center border border-[#DDE4E0] dark:border-[#2A2A2A] rounded-xl bg-[#F4F6F5] dark:bg-[#181818]/60">
          <Video className="w-10 h-10 text-[#FF7A00] mx-auto mb-3" />
          <h3 className="font-display text-lg font-semibold">
            {videos.length === 0 ? t('catalog.emptyVideos') : t('catalog.noResults')}
          </h3>
          <p className="mt-1 text-sm text-[#3A5448] dark:text-[#B3B3B3]">{t('catalog.noResultsHint')}</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
          {filtered.map((v) => (
            <LandscapeCard
              key={v.id}
              title={v.title}
              subtitle={v.creatorName}
              imageUrl={v.thumbnailUrl}
              duration={v.duration}
              isVip={v.isVip}
              fallbackType="video"
              meta={[
                v.category,
                `${formatNumber((v.viewsCount || 0) + (deltaViewCounts[`video_${v.id}`] || 0))} ${t('detail.views')}`,
                `${formatNumber((v.likesCount || 0) + (deltaLikeCounts[`video_${v.id}`] || 0))} ${t('detail.likes')}`,
                formatDate(v.uploadDate),
              ]}
              onOpen={() => onNavigate({ page: 'video-detail', id: v.id })}
            />
          ))}
        </div>
      )}
    </div>
  );
};
