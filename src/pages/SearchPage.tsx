import React, { useEffect, useMemo, useState } from 'react';
import { Search, Clock, X, Trash2 } from 'lucide-react';
import { LandscapeCard, PosterCard } from '../components/ContentCard';
import {
  clearSearchHistory,
  fetchAllEpisodesGroup,
  fetchSearchHistory,
  recordSearchQuery,
} from '../services/firestoreService';
import { recordDeltaSearchQuery } from '../services/deltaAuthService';
import { useAuth } from '../context/AuthContext';
import { useI18n } from '../i18n/i18nContext';
import type { AppRoute, Episode, GenreItem, Movie, NewsArticle, Series, VideoItem } from '../types';

const LOCAL_SEARCH_KEY = 'dflix_recent_searches';

interface SearchPageProps {
  initialQuery?: string;
  movies: Movie[];
  series: Series[];
  videos: VideoItem[];
  news: NewsArticle[];
  genres: GenreItem[];
  onNavigate: (route: AppRoute) => void;
}

export const SearchPage: React.FC<SearchPageProps> = ({
  initialQuery = '',
  movies,
  series,
  videos,
  news,
  genres,
  onNavigate,
}) => {
  const { user, deltaUser, deltaSessionToken } = useAuth();
  const { t, formatDate } = useI18n();
  const [queryText, setQueryText] = useState(initialQuery);
  const [scope, setScope] = useState<'all' | 'movies' | 'series' | 'episodes' | 'videos' | 'news'>('all');
  const [selectedGenre, setSelectedGenre] = useState('');
  const [episodes, setEpisodes] = useState<Episode[]>([]);
  const [recentSearches, setRecentSearches] = useState<string[]>([]);
  const [submittedQuery, setSubmittedQuery] = useState(initialQuery);

  useEffect(() => {
    fetchAllEpisodesGroup(false).then(setEpisodes).catch(() => setEpisodes([]));
  }, []);

  useEffect(() => {
    if (user) {
      fetchSearchHistory(user.uid)
        .then((items) => {
          const unique = Array.from(new Set(items.map((i) => i.query))).slice(0, 10);
          setRecentSearches(unique);
        })
        .catch(() => undefined);
    } else {
      try {
        const raw = localStorage.getItem(LOCAL_SEARCH_KEY);
        if (raw) setRecentSearches(JSON.parse(raw));
      } catch {
        setRecentSearches([]);
      }
    }
  }, [user]);

  const seriesMap = useMemo(() => new Map(series.map((s) => [s.id, s])), [series]);

  const genreOptions = useMemo(() => {
    const set = new Set<string>(genres.map((g) => g.name));
    movies.forEach((m) => m.genre && set.add(m.genre));
    series.forEach((s) => s.genre && set.add(s.genre));
    videos.forEach((v) => v.genre && set.add(v.genre));
    return Array.from(set).sort();
  }, [genres, movies, series, videos]);

  const activeTerm = queryText.trim().toLowerCase();

  const results = useMemo(() => {
    const matchGenre = (g?: string) => !selectedGenre || (g || '').toLowerCase() === selectedGenre.toLowerCase();
    const mMovies =
      scope === 'all' || scope === 'movies'
        ? movies.filter(
            (m) =>
              matchGenre(m.genre) &&
              (!activeTerm ||
                m.title.toLowerCase().includes(activeTerm) ||
                m.description.toLowerCase().includes(activeTerm) ||
                m.director.toLowerCase().includes(activeTerm) ||
                m.genre.toLowerCase().includes(activeTerm) ||
                m.cast.some((c) => c.toLowerCase().includes(activeTerm)))
          )
        : [];
    const mSeries =
      scope === 'all' || scope === 'series'
        ? series.filter(
            (s) =>
              matchGenre(s.genre) &&
              (!activeTerm ||
                s.title.toLowerCase().includes(activeTerm) ||
                s.description.toLowerCase().includes(activeTerm) ||
                s.creator.toLowerCase().includes(activeTerm) ||
                s.genre.toLowerCase().includes(activeTerm) ||
                s.cast.some((c) => c.toLowerCase().includes(activeTerm)))
          )
        : [];
    const mEpisodes =
      scope === 'all' || scope === 'episodes'
        ? episodes.filter((ep) => {
            const parent = seriesMap.get(ep.seriesId);
            if (!matchGenre(parent?.genre)) return false;
            return (
              !activeTerm ||
              ep.title.toLowerCase().includes(activeTerm) ||
              ep.description.toLowerCase().includes(activeTerm) ||
              (parent?.title || '').toLowerCase().includes(activeTerm)
            );
          })
        : [];
    const mVideos =
      scope === 'all' || scope === 'videos'
        ? videos.filter(
            (v) =>
              matchGenre(v.genre) &&
              (!activeTerm ||
                v.title.toLowerCase().includes(activeTerm) ||
                v.description.toLowerCase().includes(activeTerm) ||
                v.category.toLowerCase().includes(activeTerm) ||
                v.creatorName.toLowerCase().includes(activeTerm))
          )
        : [];
    const mNews =
      scope === 'all' || scope === 'news'
        ? news.filter(
            (n) =>
              !selectedGenre &&
              (!activeTerm ||
                n.headline.toLowerCase().includes(activeTerm) ||
                n.summary.toLowerCase().includes(activeTerm) ||
                n.author.toLowerCase().includes(activeTerm) ||
                n.category.toLowerCase().includes(activeTerm) ||
                n.tags.some((tg) => tg.toLowerCase().includes(activeTerm)))
          )
        : [];
    return { movies: mMovies, series: mSeries, episodes: mEpisodes, videos: mVideos, news: mNews };
  }, [activeTerm, episodes, movies, news, scope, selectedGenre, series, seriesMap, videos]);

  const totalMatches =
    results.movies.length +
    results.series.length +
    results.episodes.length +
    results.videos.length +
    results.news.length;

  const suggestions = useMemo(() => {
    const pool = new Set<string>();
    movies.slice(0, 6).forEach((m) => pool.add(m.title));
    series.slice(0, 4).forEach((s) => pool.add(s.title));
    genres.slice(0, 5).forEach((g) => pool.add(g.name));
    videos.slice(0, 4).forEach((v) => pool.add(v.category));
    const list = Array.from(pool);
    if (!activeTerm) return list.slice(0, 8);
    return list.filter((s) => s.toLowerCase().includes(activeTerm) && s.toLowerCase() !== activeTerm).slice(0, 6);
  }, [activeTerm, genres, movies, series, videos]);

  const commitSearch = (term: string) => {
    const clean = term.trim();
    if (!clean) return;
    setQueryText(clean);
    setSubmittedQuery(clean);
    const updated = [clean, ...recentSearches.filter((r) => r.toLowerCase() !== clean.toLowerCase())].slice(0, 10);
    setRecentSearches(updated);
    if (user) {
      void recordSearchQuery(clean, totalMatches);
    } else {
      if (deltaSessionToken && deltaUser?.verified) {
        void recordDeltaSearchQuery(deltaSessionToken, clean, totalMatches);
      }
      try {
        localStorage.setItem(LOCAL_SEARCH_KEY, JSON.stringify(updated));
      } catch {
        // Ignore storage error
      }
    }
  };

  const handleClearRecent = async () => {
    setRecentSearches([]);
    if (user) {
      await clearSearchHistory(user.uid).catch(() => undefined);
    } else {
      try {
        localStorage.removeItem(LOCAL_SEARCH_KEY);
      } catch {
        // Ignore
      }
    }
  };

  const showResults = Boolean(activeTerm || selectedGenre || scope !== 'all');

  return (
    <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10 space-y-8">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          commitSearch(queryText);
        }}
        className="space-y-4"
      >
        <div className="relative">
          <Search className="w-5 h-5 text-[#FF7A00] absolute start-4 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            autoFocus
            value={queryText}
            onChange={(e) => setQueryText(e.target.value)}
            placeholder={t('search.placeholder')}
            className="w-full ps-12 pe-12 py-4 rounded-xl border border-[#DDE4E0] dark:border-[#2A2A2A] bg-[#F4F6F5] dark:bg-[#181818] text-base sm:text-lg focus:border-[#FF7A00] focus:outline-none"
          />
          {queryText && (
            <button
              type="button"
              onClick={() => {
                setQueryText('');
                setSubmittedQuery('');
              }}
              aria-label="Clear search"
              className="absolute end-3 top-1/2 -translate-y-1/2 p-2 rounded-lg text-[#83A392] dark:text-[#B3B3B3] hover:text-[#FF7A00]"
            >
              <X className="w-5 h-5" />
            </button>
          )}
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-1.5 overflow-x-auto rail-scroll p-1 rounded-lg bg-[#F4F6F5] dark:bg-[#181818] border border-[#DDE4E0] dark:border-[#2A2A2A]">
            {(
              [
                ['all', t('catalog.all')],
                ['movies', t('nav.movies')],
                ['series', t('nav.series')],
                ['episodes', t('detail.episodes')],
                ['videos', t('nav.videos')],
                ['news', t('nav.news')],
              ] as const
            ).map(([k, label]) => (
              <button
                key={k}
                type="button"
                onClick={() => setScope(k)}
                className={`px-3.5 py-1.5 rounded-md text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                  scope === k ? 'bg-[#FF7A00] text-white' : 'text-[#3A5448] dark:text-[#B3B3B3]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <select
            value={selectedGenre}
            onChange={(e) => setSelectedGenre(e.target.value)}
            aria-label={t('catalog.genre')}
            className="px-3.5 py-2 rounded-lg border border-[#DDE4E0] dark:border-[#2A2A2A] bg-[#FFFFFF] dark:bg-[#181818] text-xs font-medium focus:border-[#FF7A00] focus:outline-none"
          >
            <option value="">{t('catalog.allGenres')}</option>
            {genreOptions.map((g) => (
              <option key={g} value={g}>{g}</option>
            ))}
          </select>
        </div>
      </form>

      {/* Live Suggestions & Recent Searches */}
      {!showResults ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-8 pt-2">
          {recentSearches.length > 0 && (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-sm font-semibold text-[#3A5448] dark:text-[#B3B3B3] inline-flex items-center gap-1.5">
                  <Clock className="w-4 h-4 text-[#FF7A00]" />
                  {t('search.recent')}
                </h2>
                <button
                  type="button"
                  onClick={() => void handleClearRecent()}
                  className="text-xs text-[#3A5448] dark:text-[#B3B3B3] hover:text-red-500 inline-flex items-center gap-1"
                >
                  <Trash2 className="w-3 h-3" />
                  {t('action.clearAll')}
                </button>
              </div>
              <div className="divide-y divide-[#DDE4E0] dark:divide-[#2A2A2A]/60 border-t border-[#DDE4E0] dark:border-[#2A2A2A]/60">
                {recentSearches.map((term) => (
                  <button
                    key={term}
                    type="button"
                    onClick={() => commitSearch(term)}
                    className="w-full py-2.5 text-start text-sm hover:text-[#FF7A00] transition-colors flex items-center justify-between"
                  >
                    <span>{term}</span>
                    <Search className="w-3.5 h-3.5 text-[#83A392] dark:text-[#B3B3B3]" />
                  </button>
                ))}
              </div>
            </div>
          )}

          {suggestions.length > 0 && (
            <div className="space-y-3">
              <h2 className="font-display text-sm font-semibold text-[#3A5448] dark:text-[#B3B3B3]">
                {t('search.suggestions')}
              </h2>
              <div className="flex flex-wrap gap-2">
                {suggestions.map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => commitSearch(s)}
                    className="px-3.5 py-2 rounded-lg border border-[#DDE4E0] dark:border-[#2A2A2A] bg-[#F4F6F5] dark:bg-[#181818] hover:border-[#FF7A00] text-xs font-medium transition-colors"
                  >
                    {s}
                  </button>
                ))}
              </div>
            </div>
          )}

          {recentSearches.length === 0 && suggestions.length === 0 && (
            <div className="md:col-span-2 py-16 text-center">
              <Search className="w-10 h-10 text-[#FF7A00] mx-auto mb-3" />
              <h2 className="font-display text-xl font-bold">{t('search.promptTitle')}</h2>
              <p className="mt-1 text-sm text-[#3A5448] dark:text-[#B3B3B3]">{t('search.promptBody')}</p>
            </div>
          )}
        </div>
      ) : totalMatches === 0 ? (
        <div className="py-20 text-center border border-[#DDE4E0] dark:border-[#2A2A2A] rounded-xl bg-[#F4F6F5] dark:bg-[#181818]/50">
          <Search className="w-10 h-10 text-[#FF7A00] mx-auto mb-3" />
          <h2 className="font-display text-xl font-bold">{t('search.emptyTitle')}</h2>
          <p className="mt-1 text-sm text-[#3A5448] dark:text-[#B3B3B3]">{t('search.emptyBody')}</p>
          <button
            type="button"
            onClick={() => {
              setQueryText('');
              setScope('all');
              setSelectedGenre('');
            }}
            className="mt-5 px-4 py-2 rounded-lg border border-[#1B5138] dark:border-[#2A2A2A] hover:border-[#FF7A00] text-xs font-semibold"
          >
            {t('action.resetFilters')}
          </button>
        </div>
      ) : (
        <div className="space-y-10">
          {submittedQuery && (
            <p className="text-sm text-[#3A5448] dark:text-[#B3B3B3] tabular-nums">
              {t('search.resultsFor')} <span className="font-semibold text-[#081F16] dark:text-white">“{queryText}”</span> · {totalMatches}
            </p>
          )}

          {results.movies.length > 0 && (
            <section className="space-y-4">
              <h2 className="font-display text-xl font-bold">{t('nav.movies')} ({results.movies.length})</h2>
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-4">
                {results.movies.map((m) => (
                  <PosterCard
                    key={m.id}
                    type="movie"
                    title={m.title}
                    imageUrl={m.posterUrl}
                    year={m.releaseYear}
                    category={m.genre}
                    duration={m.duration}
                    onOpen={() => onNavigate({ page: 'movie-detail', id: m.id })}
                  />
                ))}
              </div>
            </section>
          )}

          {results.series.length > 0 && (
            <section className="space-y-4">
              <h2 className="font-display text-xl font-bold">{t('nav.series')} ({results.series.length})</h2>
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-4">
                {results.series.map((s) => (
                  <PosterCard
                    key={s.id}
                    type="series"
                    title={s.title}
                    imageUrl={s.posterUrl}
                    year={s.releaseYear}
                    category={s.genre}
                    duration={`${s.seasonsCount}S`}
                    onOpen={() => onNavigate({ page: 'series-detail', id: s.id })}
                  />
                ))}
              </div>
            </section>
          )}

          {results.episodes.length > 0 && (
            <section className="space-y-4">
              <h2 className="font-display text-xl font-bold">{t('detail.episodes')} ({results.episodes.length})</h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
                {results.episodes.map((ep) => {
                  const parent = seriesMap.get(ep.seriesId);
                  return (
                    <LandscapeCard
                      key={ep.id}
                      title={ep.title}
                      subtitle={parent?.title}
                      imageUrl={ep.thumbnailUrl || parent?.backdropUrl || ''}
                      duration={ep.duration}
                      fallbackType="series"
                      meta={[`S${ep.seasonNumber} E${ep.episodeNumber}`, formatDate(ep.releaseDate)]}
                      onOpen={() =>
                        onNavigate({
                          page: 'series-detail',
                          id: ep.seriesId,
                          seasonId: ep.seasonId,
                          episodeId: ep.id,
                          autoplay: true,
                        })
                      }
                    />
                  );
                })}
              </div>
            </section>
          )}

          {results.videos.length > 0 && (
            <section className="space-y-4">
              <h2 className="font-display text-xl font-bold">{t('nav.videos')} ({results.videos.length})</h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
                {results.videos.map((v) => (
                  <LandscapeCard
                    key={v.id}
                    title={v.title}
                    imageUrl={v.thumbnailUrl}
                    duration={v.duration}
                    fallbackType="video"
                    meta={[v.category, formatDate(v.uploadDate)]}
                    onOpen={() => onNavigate({ page: 'video-detail', id: v.id })}
                  />
                ))}
              </div>
            </section>
          )}

          {results.news.length > 0 && (
            <section className="space-y-4">
              <h2 className="font-display text-xl font-bold">{t('nav.news')} ({results.news.length})</h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
                {results.news.map((a) => (
                  <LandscapeCard
                    key={a.id}
                    title={a.headline}
                    subtitle={a.summary}
                    imageUrl={a.coverImageUrl}
                    fallbackType="news"
                    meta={[a.category, a.author, formatDate(a.publishedDate)]}
                    onOpen={() => onNavigate({ page: 'news-detail', id: a.id })}
                  />
                ))}
              </div>
            </section>
          )}
        </div>
      )}
    </div>
  );
};
