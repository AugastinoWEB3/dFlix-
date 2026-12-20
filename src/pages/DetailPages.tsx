import React, { useEffect, useLayoutEffect, useMemo, useRef, useState, useCallback } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowLeft,
  Play,
  Film,
  Heart,
  Bookmark,
  BookmarkCheck,
  Share2,
  Check,
  Crown,
  ChevronRight,
  Clock,
  Globe,
  Info,
  Subtitles,
  X,
} from 'lucide-react';
import { MediaImage } from '../components/MediaImage';
import { VideoPlayer } from '../components/VideoPlayer';
import { CommentsSection } from '../components/CommentsSection';
import { LandscapeCard, PosterCard } from '../components/ContentCard';
import { useUniqueContentView } from '../hooks/useUniqueContentView';
import {
  fetchEpisodes,
  fetchMovieById,
  fetchSeasons,
  fetchSeriesById,
  fetchVideoById,
  recordWatchTelemetry,
  saveWatchProgress,
  toggleLike,
} from '../services/firestoreService';
import { recordDeltaWatchSeconds, toggleDeltaCloudLike } from '../services/deltaAuthService';
import { formatSecondsClock, parseSubtitleTracks } from '../lib/sanitize';
import { useAuth } from '../context/AuthContext';
import { useI18n } from '../i18n/i18nContext';
import type {
  AppRoute,
  Episode,
  Movie,
  MyListItem,
  Season,
  Series,
  TrackedContentViewType,
  VideoItem,
  WatchHistoryItem,
} from '../types';

async function shareContent(title: string, text: string): Promise<'shared' | 'copied'> {
  const url = window.location.href;
  if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
    try {
      await navigator.share({ title, text, url });
      return 'shared';
    } catch {
      // Fallback to clipboard
    }
  }
  if (typeof navigator !== 'undefined' && navigator.clipboard) {
    await navigator.clipboard.writeText(url).catch(() => undefined);
  }
  return 'copied';
}

interface SynopsisInfoModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  sectionLabel: string;
  description?: string;
  closeLabel: string;
}

const SynopsisInfoModal: React.FC<SynopsisInfoModalProps> = ({
  open,
  onClose,
  title,
  subtitle,
  sectionLabel,
  description,
  closeLabel,
}) => {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open || typeof document === 'undefined') return null;

  const cleanDescription = (description || '').trim();

  return createPortal(
    <div
      className="fixed inset-0 z-[80] flex items-center justify-center p-4 sm:p-6 bg-black/75 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="more-info-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="relative w-full max-w-2xl max-h-[82dvh] sm:max-h-[80vh] flex flex-col rounded-xl bg-[#FFFFFF] dark:bg-[#181818] border border-[#DDE4E0] dark:border-[#2A2A2A] shadow-2xl overflow-hidden">
        <div className="shrink-0 px-5 sm:px-7 pt-5 pb-4 border-b border-[#DDE4E0] dark:border-[#2A2A2A] flex items-start justify-between gap-4">
          <div className="min-w-0">
            <div className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[#FF7A00]">
              <Info className="w-3.5 h-3.5 shrink-0" />
              <span>{sectionLabel}</span>
            </div>
            <h2
              id="more-info-modal-title"
              className="mt-1 font-display text-xl sm:text-2xl font-bold text-[#081F16] dark:text-white leading-snug break-words"
            >
              {title}
            </h2>
            {subtitle && (
              <p className="mt-1 text-xs text-[#3A5448] dark:text-[#B3B3B3] tabular-nums">
                {subtitle}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={closeLabel}
            className="p-2 rounded-lg text-[#3A5448] dark:text-[#B3B3B3] hover:bg-[#F4F6F5] dark:hover:bg-[#202020] hover:text-[#081F16] dark:hover:text-white transition-colors shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain subtle-scroll px-5 sm:px-7 py-5">
          {cleanDescription ? (
            <p className="text-sm sm:text-base text-[#081F16] dark:text-white/95 leading-relaxed whitespace-pre-wrap break-words">
              {description}
            </p>
          ) : (
            <p className="text-sm text-[#3A5448] dark:text-[#B3B3B3] leading-relaxed">
              Additional information is currently unavailable for this title.
            </p>
          )}
        </div>

        <div className="shrink-0 px-5 sm:px-7 py-3.5 border-t border-[#DDE4E0] dark:border-[#2A2A2A] bg-[#F4F6F5]/80 dark:bg-[#111111]/85 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2 rounded-lg bg-[#FF7A00] hover:bg-[#E56D00] text-white text-xs sm:text-sm font-semibold transition-colors"
          >
            {closeLabel}
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
};

const EPISODE_DESC_MAX_CHARS = 160;
const EPISODE_DESC_OVERFLOW_CHARS = 185;

function buildEpisodeDescriptionPreview(rawDescription: string): {
  needsToggle: boolean;
  preview: string;
  fullText: string;
} {
  const fullText = rawDescription.trim();
  if (!fullText) {
    return { needsToggle: false, preview: '', fullText: '' };
  }

  const nonEmptyLines = fullText
    .split(/\r?\n/)
    .map((line) => line.replace(/\s+/g, ' ').trim())
    .filter(Boolean);
  const normalized = nonEmptyLines.join(' ');
  const hasManyParagraphs = nonEmptyLines.length > 2;

  if (!hasManyParagraphs && normalized.length <= EPISODE_DESC_OVERFLOW_CHARS) {
    return { needsToggle: false, preview: fullText, fullText };
  }

  let candidate = hasManyParagraphs ? nonEmptyLines.slice(0, 2).join(' ') : normalized;
  if (candidate.length > EPISODE_DESC_MAX_CHARS) {
    const slice = candidate.slice(0, EPISODE_DESC_MAX_CHARS);
    const lastSpace = slice.lastIndexOf(' ');
    const wordSafe = lastSpace > Math.floor(EPISODE_DESC_MAX_CHARS * 0.5) ? slice.slice(0, lastSpace) : slice;
    candidate = wordSafe.replace(/[,;:\s\-–—]+$/, '').replace(/\.+$/, '');
  } else {
    candidate = candidate.replace(/[,;:\s\-–—]+$/, '').replace(/\.+$/, '');
  }

  return {
    needsToggle: true,
    preview: `${candidate}…`,
    fullText,
  };
}

interface ExpandableEpisodeDescriptionProps {
  description?: string;
}

const ExpandableEpisodeDescription: React.FC<ExpandableEpisodeDescriptionProps> = ({ description }) => {
  const { needsToggle, preview, fullText } = useMemo(
    () => buildEpisodeDescriptionPreview(description || ''),
    [description]
  );
  const [expanded, setExpanded] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const animRef = useRef<Animation | null>(null);
  const prevHeightRef = useRef<number | null>(null);

  useEffect(() => {
    setExpanded(false);
    animRef.current?.cancel();
    prevHeightRef.current = null;
  }, [fullText]);

  useEffect(() => {
    return () => {
      animRef.current?.cancel();
    };
  }, []);

  useLayoutEffect(() => {
    const el = containerRef.current;
    if (!el || prevHeightRef.current === null) return;
    const fromHeight = prevHeightRef.current;
    prevHeightRef.current = null;

    animRef.current?.cancel();
    const toHeight = el.getBoundingClientRect().height;
    if (Math.abs(toHeight - fromHeight) <= 1) return;

    if (typeof el.animate === 'function') {
      animRef.current = el.animate(
        [
          { height: `${fromHeight}px`, opacity: 0.88, overflow: 'hidden' },
          { height: `${toHeight}px`, opacity: 1, overflow: 'hidden' },
        ],
        {
          duration: 240,
          easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
        }
      );
    }
  }, [expanded]);

  if (!fullText) return null;

  if (!needsToggle) {
    return (
      <p className="mt-1 text-sm text-[#3A5448] dark:text-[#B3B3B3] leading-relaxed whitespace-pre-wrap break-words">
        {fullText}
      </p>
    );
  }

  const handleToggle = (e: React.MouseEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    const reducedMotion =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!reducedMotion && containerRef.current) {
      prevHeightRef.current = containerRef.current.getBoundingClientRect().height;
    } else {
      prevHeightRef.current = null;
    }
    setExpanded((prev) => !prev);
  };

  const stopBubble = (e: React.SyntheticEvent) => {
    e.stopPropagation();
  };

  return (
    <div ref={containerRef} className="mt-1">
      <p className="text-sm text-[#3A5448] dark:text-[#B3B3B3] leading-relaxed break-words">
        <span className={expanded ? 'whitespace-pre-wrap' : undefined}>
          {expanded ? fullText : preview}
        </span>{' '}
        <button
          type="button"
          aria-expanded={expanded}
          onClick={handleToggle}
          onPointerDown={stopBubble}
          onKeyDown={stopBubble}
          className="inline-flex items-center px-2.5 py-1.5 -my-1.5 -mx-1 ms-0.5 rounded-md text-xs sm:text-sm font-semibold text-[#FF7A00] hover:text-[#E56D00] hover:bg-[#FF7A00]/10 active:bg-[#FF7A00]/15 transition-colors cursor-pointer align-baseline"
        >
          {expanded ? 'Less' : 'More'}
        </button>
      </p>
    </div>
  );
};

// =============================================================================
// MOVIE DETAIL PAGE
// =============================================================================
interface MovieDetailPageProps {
  movieId: string;
  autoplay?: boolean;
  viewsResetEpoch?: number;
  allMovies: Movie[];
  myList: MyListItem[];
  watchHistory: WatchHistoryItem[];
  likedIds: Set<string>;
  deltaLikeCounts?: Record<string, number>;
  deltaViewCounts?: Record<string, number>;
  onLikeChanged: (likeKey: string, liked: boolean) => void;
  onDeltaLikeCountChanged?: (countKey: string, totalDeltaLikes: number) => void;
  onDeltaViewCountChanged?: (countKey: string, totalDeltaViews: number) => void;
  onToggleList: (item: Omit<MyListItem, 'id' | 'userId' | 'addedAt'>) => void;
  onRefreshHistory: () => void;
  onNavigate: (route: AppRoute) => void;
  onRequireAuth: () => void;
  onNotify: (msg: string) => void;
  onContentViewed?: (contentType: TrackedContentViewType, contentId: string, viewsCount: number, uniqueViewsCount?: number) => void;
}

export const MovieDetailPage: React.FC<MovieDetailPageProps> = ({
  movieId,
  autoplay = false,
  viewsResetEpoch = 0,
  allMovies,
  myList,
  watchHistory,
  likedIds,
  deltaLikeCounts = {},
  deltaViewCounts = {},
  onLikeChanged,
  onDeltaLikeCountChanged,
  onDeltaViewCountChanged,
  onToggleList,
  onRefreshHistory,
  onNavigate,
  onRequireAuth,
  onNotify,
  onContentViewed,
}) => {
  const { user, profile, deltaSessionToken, isCloudSessionReady, effectiveLikeOwnerId } = useAuth();
  const { t, formatNumber } = useI18n();
  const allMoviesRef = useRef(allMovies);
  allMoviesRef.current = allMovies;
  const [movie, setMovie] = useState<Movie | null>(() => allMovies.find((m) => m.id === movieId) || null);
  const [loading, setLoading] = useState(!movie);
  const [playerMode, setPlayerMode] = useState<'none' | 'movie' | 'trailer'>(autoplay ? 'movie' : 'none');
  const [copied, setCopied] = useState(false);
  const [moreInfoOpen, setMoreInfoOpen] = useState(false);
  const [likingMovie, setLikingMovie] = useState(false);

  useEffect(() => {
    let active = true;
    setPlayerMode(autoplay ? 'movie' : 'none');
    setMoreInfoOpen(false);
    const cached = allMoviesRef.current.find((m) => m.id === movieId);
    if (cached) {
      setMovie(cached);
      setLoading(false);
    } else {
      setLoading(true);
    }
    fetchMovieById(movieId)
      .then((res) => {
        if (!active) return;
        setMovie(res);
        setLoading(false);
      })
      .catch(() => active && setLoading(false));

    return () => {
      active = false;
    };
  }, [movieId, autoplay, viewsResetEpoch]);

  useUniqueContentView({
    contentType: 'movie',
    contentId: movie?.id,
    isLoaded: !loading && Boolean(movie),
    isPublished: movie?.status === 'published',
    onDeltaViewSynced: onDeltaViewCountChanged,
    onViewSynced: (res) => {
      if (res.viewsCount === undefined) return;
      const nextViews = res.viewsCount;
      const nextUnique = res.uniqueViewsCount;
      setMovie((prev) =>
        prev
          ? {
              ...prev,
              viewsCount: nextViews,
              ...(nextUnique !== undefined ? { uniqueViewsCount: nextUnique } : {}),
            }
          : prev
      );
      if (movie?.id) {
        onContentViewed?.('movie', movie.id, nextViews, nextUnique);
      }
    },
  });

  const historyItem = useMemo(
    () => watchHistory.find((w) => w.contentType === 'movie' && w.contentId === movieId),
    [watchHistory, movieId]
  );

  const inList = myList.some((i) => i.contentType === 'movie' && i.contentId === movieId);
  const isLiked = effectiveLikeOwnerId ? likedIds.has(`${effectiveLikeOwnerId}_movie_${movieId}`) : false;
  const displayedMovieLikes = (movie?.likesCount || 0) + (deltaLikeCounts[`movie_${movieId}`] || 0);
  const displayedMovieViews = (movie?.viewsCount || 0) + (deltaViewCounts[`movie_${movieId}`] || 0);

  const related = useMemo(() => {
    if (!movie) return [];
    return allMovies
      .filter((m) => m.id !== movie.id)
      .sort((a, b) => {
        const aMatch = (a.genre === movie.genre ? 2 : 0) + (a.category === movie.category ? 1 : 0);
        const bMatch = (b.genre === movie.genre ? 2 : 0) + (b.category === movie.category ? 1 : 0);
        return bMatch - aMatch;
      })
      .slice(0, 6);
  }, [allMovies, movie]);

  const handleSaveProgress = useCallback(
    async (progressSeconds: number, durationSeconds: number, completed: boolean, deltaWatched: number) => {
      if (!movie) return;
      if (!user) {
        if (deltaSessionToken && deltaWatched > 0) {
          void recordDeltaWatchSeconds(deltaSessionToken, deltaWatched);
        }
        return;
      }
      if (profile?.privacyShowHistory !== false) {
        await saveWatchProgress({
          contentId: movie.id,
          contentType: 'movie',
          seriesId: '',
          seasonId: '',
          seasonNumber: 0,
          episodeNumber: 0,
          title: movie.title,
          subtitle: movie.genre || movie.category,
          posterUrl: movie.posterUrl,
          backdropUrl: movie.backdropUrl || movie.posterUrl,
          progressSeconds,
          durationSeconds: durationSeconds || movie.durationSeconds,
          completed,
        }).catch(() => undefined);
        onRefreshHistory();
      }
      await recordWatchTelemetry('movie', movie.id, deltaWatched, completed && !historyItem?.completed);
    },
    [deltaSessionToken, historyItem?.completed, movie, onRefreshHistory, profile?.privacyShowHistory, user]
  );

  const handleLike = async () => {
    if (!movie || likingMovie) return;
    if (!isCloudSessionReady || !effectiveLikeOwnerId) return onRequireAuth();
    setLikingMovie(true);
    try {
      if (user) {
        const nowLiked = await toggleLike('movie', movie.id);
        onLikeChanged(`${effectiveLikeOwnerId}_movie_${movie.id}`, nowLiked);
        setMovie((prev) =>
          prev ? { ...prev, likesCount: Math.max(0, prev.likesCount + (nowLiked ? 1 : -1)) } : prev
        );
      } else if (deltaSessionToken) {
        const res = await toggleDeltaCloudLike(deltaSessionToken, 'movie', movie.id);
        onLikeChanged(res.likeKey, res.liked);
        onDeltaLikeCountChanged?.(`movie_${movie.id}`, res.totalDeltaLikes);
      } else {
        onRequireAuth();
      }
    } catch (err) {
      onNotify(err instanceof Error ? err.message : t('error.generic'));
    } finally {
      setLikingMovie(false);
    }
  };

  if (loading) {
    return (
      <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-12">
        <div className="h-[420px] rounded-xl animate-pulse bg-[#E7ECE9] dark:bg-[#202020]" />
      </div>
    );
  }

  if (!movie) {
    return (
      <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-24 text-center">
        <Film className="w-10 h-10 text-[#FF7A00] mx-auto mb-3" />
        <h1 className="font-display text-2xl font-bold">{t('catalog.noResults')}</h1>
        <button
          type="button"
          onClick={() => onNavigate({ page: 'movies' })}
          className="mt-5 px-5 py-2.5 rounded-lg bg-[#FF7A00] text-white text-sm font-semibold"
        >
          {t('nav.back')}
        </button>
      </div>
    );
  }

  const subtitlesInfo = parseSubtitleTracks(movie.subtitleTracks);
  const canResume = Boolean(historyItem && !historyItem.completed && historyItem.progressSeconds > 5);

  return (
    <div>
      {/* Cinema Backdrop */}
      <div className="relative w-full min-h-[380px] sm:min-h-[460px] overflow-hidden bg-[#FFFFFF] dark:bg-[#0B0B0B]">
        <div className="relative w-full">
          <MediaImage
            src={movie.backdropUrl || movie.posterUrl}
            alt={movie.title}
            fallbackType="movie"
            priority
            className="w-full h-full"
          />
          <div className="absolute inset-0 bg-gradient-to-r from-[#04110C]/55 via-[#04110C]/15 dark:from-[#0B0B0B]/60 dark:via-[#0B0B0B]/18 to-transparent pointer-events-none" />
          <div className="absolute inset-0 bg-gradient-to-t from-[#FFFFFF] via-[#FFFFFF]/0 via-[35%] to-[#04110C]/15 dark:from-[#0B0B0B] dark:via-[#0B0B0B]/25 dark:to-[#0B0B0B]/20 pointer-events-none" />
        </div>

        <div className="relative z-10 max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 pt-6 pb-10">
          <button
            type="button"
            onClick={() => onNavigate({ page: 'movies' })}
            className="inline-flex items-center gap-1.5 text-sm font-medium text-[#3A5448] dark:text-white/90 hover:text-[#FF7A00] mb-6 transition-colors dark:drop-shadow-sm"
          >
            <ArrowLeft className="w-4 h-4" />
            {t('nav.movies')}
          </button>

          {playerMode !== 'none' ? (
            <VideoPlayer
              src={playerMode === 'trailer' ? movie.trailerUrl : movie.videoUrl}
              poster={movie.backdropUrl || movie.posterUrl}
              title={playerMode === 'trailer' ? `${movie.title} — Trailer` : movie.title}
              subtitle={`${movie.releaseYear} · ${movie.genre}`}
              subtitleTracksRaw={playerMode === 'movie' ? movie.subtitleTracks : []}
              initialProgressSeconds={playerMode === 'movie' && canResume ? historyItem?.progressSeconds || 0 : 0}
              onSaveProgress={playerMode === 'movie' ? (p, d, c, dw) => void handleSaveProgress(p, d, c, dw) : undefined}
              onClose={() => setPlayerMode('none')}
              className="max-w-5xl mx-auto shadow-2xl"
            />
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-[240px_1fr] lg:grid-cols-[270px_1fr] gap-8 items-end">
              <div className="hidden md:block aspect-[3/4] rounded-xl overflow-hidden border border-[#DDE4E0] dark:border-white/15 shadow-xl dark:shadow-2xl bg-[#F4F6F5] dark:bg-[#181818]">
                <MediaImage src={movie.posterUrl} alt={movie.title} fallbackType="movie" fallbackTitle={movie.title} className="w-full h-full" />
              </div>

              <div className="space-y-4">
                <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs sm:text-sm text-[#FF7A00] font-medium tabular-nums dark:drop-shadow-sm">
                  {movie.isVip && (
                    <span className="inline-flex items-center gap-1 font-semibold">
                      <Crown className="w-3.5 h-3.5" />
                      VIP ·
                    </span>
                  )}
                  <span>
                    {[movie.category, String(movie.releaseYear), movie.genre, movie.duration, movie.contentRating]
                      .filter(Boolean)
                      .join(' · ')}
                  </span>
                </div>

                <h1 className="font-display text-3xl sm:text-5xl font-bold text-[#081F16] dark:text-white leading-[1.06] dark:drop-shadow-sm">
                  {movie.title}
                </h1>

                <div className="pt-1">
                  <button
                    type="button"
                    onClick={() => setMoreInfoOpen(true)}
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#FF7A00] hover:bg-[#E56D00] text-white text-xs sm:text-sm font-semibold transition-colors shadow-sm"
                  >
                    <Info className="w-4 h-4 shrink-0" />
                    <span>More Info</span>
                  </button>
                </div>

                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#3A5448] dark:text-white/85 font-mono tabular-nums dark:drop-shadow-sm">
                  <span>{formatNumber(displayedMovieViews)} {t('detail.views')}</span>
                  <span>·</span>
                  <span>{formatNumber(displayedMovieLikes)} {t('detail.likes')}</span>
                  {canResume && historyItem && (
                    <>
                      <span>·</span>
                      <span className="text-[#FF7A00]">
                        {formatSecondsClock(historyItem.progressSeconds)} / {formatSecondsClock(historyItem.durationSeconds)}
                      </span>
                    </>
                  )}
                </div>

                <div className="pt-2 flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    onClick={() => setPlayerMode('movie')}
                    className="inline-flex items-center gap-2 px-6 py-3 rounded-lg bg-[#FF7A00] hover:bg-[#E56D00] text-white text-sm font-semibold transition-colors"
                  >
                    <Play className="w-4 h-4 fill-current" />
                    {canResume ? t('action.resume') : t('action.watchMovie')}
                  </button>

                  {movie.trailerUrl && (
                    <button
                      type="button"
                      onClick={() => setPlayerMode('trailer')}
                      className="inline-flex items-center gap-2 px-5 py-3 rounded-lg bg-[#F4F6F5] hover:bg-[#E7ECE9] dark:bg-[#202020]/85 dark:hover:bg-[#2A2A2A] text-[#081F16] dark:text-white text-sm font-semibold border border-[#DDE4E0] dark:border-white/25 transition-colors"
                    >
                      {t('action.watchTrailer')}
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() =>
                      onToggleList({
                        contentId: movie.id,
                        contentType: 'movie',
                        title: movie.title,
                        posterUrl: movie.posterUrl,
                        releaseYear: movie.releaseYear,
                        category: movie.genre || movie.category,
                        duration: movie.duration,
                        contentRating: movie.contentRating,
                      })
                    }
                    className="inline-flex items-center gap-2 px-4 py-3 rounded-lg bg-[#F4F6F5] hover:bg-[#E7ECE9] dark:bg-[#202020]/85 dark:hover:bg-[#2A2A2A] text-[#081F16] dark:text-white text-sm font-medium border border-[#DDE4E0] dark:border-white/25 transition-colors"
                  >
                    {inList ? <BookmarkCheck className="w-4 h-4 text-[#FF7A00]" /> : <Bookmark className="w-4 h-4" />}
                    {inList ? t('action.inMyList') : t('action.addToList')}
                  </button>

                  <button
                    type="button"
                    disabled={likingMovie}
                    onClick={() => void handleLike()}
                    className={`inline-flex items-center gap-2 px-4 py-3 rounded-lg text-sm font-medium border transition-colors disabled:opacity-60 ${
                      isLiked
                        ? 'bg-[#FF7A00]/15 dark:bg-[#FF7A00]/20 border-[#FF7A00] text-[#FF7A00]'
                        : 'bg-[#F4F6F5] hover:bg-[#E7ECE9] dark:bg-[#202020]/85 dark:hover:bg-[#2A2A2A] text-[#081F16] dark:text-white border-[#DDE4E0] dark:border-white/25'
                    }`}
                  >
                    <Heart className={`w-4 h-4 ${isLiked ? 'fill-current' : ''}`} />
                    {isLiked ? t('action.liked') : t('action.like')}
                  </button>

                  <button
                    type="button"
                    onClick={async () => {
                      const res = await shareContent(movie.title, movie.description);
                      if (res === 'copied') {
                        setCopied(true);
                        onNotify(t('action.copied'));
                        window.setTimeout(() => setCopied(false), 2000);
                      }
                    }}
                    className="inline-flex items-center gap-2 px-4 py-3 rounded-lg bg-[#F4F6F5] hover:bg-[#E7ECE9] dark:bg-[#202020]/85 dark:hover:bg-[#2A2A2A] text-[#081F16] dark:text-white text-sm font-medium border border-[#DDE4E0] dark:border-white/25 transition-colors"
                  >
                    {copied ? <Check className="w-4 h-4 text-[#FF7A00]" /> : <Share2 className="w-4 h-4" />}
                    {copied ? t('action.copied') : t('action.share')}
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Metadata Credits Grid */}
      <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6 py-6 border-y border-[#DDE4E0] dark:border-[#2A2A2A]/70 text-sm">
          <div>
            <p className="text-xs text-[#3A5448] dark:text-[#B3B3B3] mb-1">{t('detail.director')}</p>
            <p className="font-semibold">{movie.director || '—'}</p>
          </div>
          <div>
            <p className="text-xs text-[#3A5448] dark:text-[#B3B3B3] mb-1">{t('detail.cast')}</p>
            <p className="font-medium">{movie.cast.length > 0 ? movie.cast.join(', ') : '—'}</p>
          </div>
          <div>
            <p className="text-xs text-[#3A5448] dark:text-[#B3B3B3] mb-1 inline-flex items-center gap-1">
              <Globe className="w-3.5 h-3.5 text-[#FF7A00]" />
              {t('detail.language')}
            </p>
            <p className="font-medium">{movie.language || 'English'}</p>
          </div>
          <div>
            <p className="text-xs text-[#3A5448] dark:text-[#B3B3B3] mb-1 inline-flex items-center gap-1">
              <Subtitles className="w-3.5 h-3.5 text-[#FF7A00]" />
              {t('detail.subtitles')}
            </p>
            <p className="font-medium">
              {subtitlesInfo.length > 0 ? subtitlesInfo.map((s) => s.label).join(', ') : 'None listed'}
            </p>
          </div>
        </div>

        {/* Related Movies */}
        {related.length > 0 && (
          <section className="mt-12 space-y-4">
            <h2 className="font-display text-xl sm:text-2xl font-bold">{t('detail.relatedMovies')}</h2>
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-4">
              {related.map((m) => (
                <PosterCard
                  key={m.id}
                  type="movie"
                  title={m.title}
                  imageUrl={m.posterUrl}
                  year={m.releaseYear}
                  category={m.genre}
                  duration={m.duration}
                  contentRating={m.contentRating}
                  isVip={m.isVip}
                  onOpen={() => onNavigate({ page: 'movie-detail', id: m.id })}
                />
              ))}
            </div>
          </section>
        )}

        <CommentsSection
          contentType="movie"
          contentId={movie.id}
          likedIds={likedIds}
          onLikeChanged={onLikeChanged}
          onRequireAuth={onRequireAuth}
        />
      </div>

      <SynopsisInfoModal
        open={moreInfoOpen}
        onClose={() => setMoreInfoOpen(false)}
        title={movie.title}
        subtitle={[movie.category, String(movie.releaseYear), movie.genre, movie.duration, movie.contentRating]
          .filter(Boolean)
          .join(' · ')}
        sectionLabel="Synopsis"
        description={movie.description}
        closeLabel={t('action.close')}
      />
    </div>
  );
};

// =============================================================================
// SERIES DETAIL PAGE (Independent Seasons -> Episodes hierarchy)
// =============================================================================
interface SeriesDetailPageProps {
  seriesId: string;
  initialSeasonId?: string;
  initialEpisodeId?: string;
  autoplay?: boolean;
  viewsResetEpoch?: number;
  allSeries: Series[];
  myList: MyListItem[];
  watchHistory: WatchHistoryItem[];
  likedIds: Set<string>;
  deltaLikeCounts?: Record<string, number>;
  deltaViewCounts?: Record<string, number>;
  onLikeChanged: (likeKey: string, liked: boolean) => void;
  onDeltaLikeCountChanged?: (countKey: string, totalDeltaLikes: number) => void;
  onDeltaViewCountChanged?: (countKey: string, totalDeltaViews: number) => void;
  onToggleList: (item: Omit<MyListItem, 'id' | 'userId' | 'addedAt'>) => void;
  onRefreshHistory: () => void;
  onNavigate: (route: AppRoute) => void;
  onRequireAuth: () => void;
  onNotify: (msg: string) => void;
  onContentViewed?: (contentType: TrackedContentViewType, contentId: string, viewsCount: number, uniqueViewsCount?: number) => void;
}

export const SeriesDetailPage: React.FC<SeriesDetailPageProps> = ({
  seriesId,
  initialSeasonId,
  initialEpisodeId,
  autoplay = false,
  viewsResetEpoch = 0,
  allSeries,
  myList,
  watchHistory,
  likedIds,
  deltaLikeCounts = {},
  deltaViewCounts = {},
  onLikeChanged,
  onDeltaLikeCountChanged,
  onDeltaViewCountChanged,
  onToggleList,
  onRefreshHistory,
  onNavigate,
  onRequireAuth,
  onNotify,
  onContentViewed,
}) => {
  const {
    user,
    profile,
    canQueryAdminFirestore,
    deltaSessionToken,
    isCloudSessionReady,
    effectiveLikeOwnerId,
  } = useAuth();
  const { t, formatDate, formatNumber } = useI18n();
  const [series, setSeries] = useState<Series | null>(() => allSeries.find((s) => s.id === seriesId) || null);
  const [seasons, setSeasons] = useState<Season[]>([]);
  const [activeSeasonId, setActiveSeasonId] = useState<string>(initialSeasonId || '');
  const [episodes, setEpisodes] = useState<Episode[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingEps, setLoadingEps] = useState(false);
  const [seasonsError, setSeasonsError] = useState(false);
  const [episodesError, setEpisodesError] = useState(false);
  const [seasonsReloadKey, setSeasonsReloadKey] = useState(0);
  const [episodesReloadKey, setEpisodesReloadKey] = useState(0);
  const [playingEpisode, setPlayingEpisode] = useState<Episode | null>(null);
  const [playingTrailer, setPlayingTrailer] = useState(false);
  const [moreInfoOpen, setMoreInfoOpen] = useState(false);
  const [likingSeries, setLikingSeries] = useState(false);
  const [likingEpisodeIds, setLikingEpisodeIds] = useState<Set<string>>(() => new Set());

  useEffect(() => {
    let active = true;
    setLoading(true);
    setSeasonsError(false);
    setPlayingEpisode(null);
    setPlayingTrailer(false);
    setMoreInfoOpen(false);
    const loadSeasonsSafe = async (): Promise<Season[]> => {
      try {
        return await fetchSeasons(seriesId, canQueryAdminFirestore);
      } catch (err) {
        if (canQueryAdminFirestore) {
          // Fall back to published-only query if Firebase admin claims are stale or absent
          return fetchSeasons(seriesId, false);
        }
        throw err;
      }
    };
    Promise.all([fetchSeriesById(seriesId), loadSeasonsSafe()])
      .then(([sData, sList]) => {
        if (!active) return;
        setSeries(sData);
        setSeasons(sList);
        setSeasonsError(false);
        const chosen =
          (initialSeasonId && sList.find((x) => x.id === initialSeasonId)?.id) ||
          sList[0]?.id ||
          '';
        setActiveSeasonId(chosen);
        setLoading(false);
      })
      .catch(() => {
        if (!active) return;
        setSeasonsError(true);
        setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [seriesId, initialSeasonId, canQueryAdminFirestore, viewsResetEpoch, seasonsReloadKey]);

  useUniqueContentView({
    contentType: 'series',
    contentId: series?.id,
    isLoaded: !loading && Boolean(series),
    isPublished: series?.status === 'published',
    onDeltaViewSynced: onDeltaViewCountChanged,
    onViewSynced: (res) => {
      if (res.viewsCount === undefined) return;
      const nextViews = res.viewsCount;
      const nextUnique = res.uniqueViewsCount;
      setSeries((prev) =>
        prev
          ? {
              ...prev,
              viewsCount: nextViews,
              ...(nextUnique !== undefined ? { uniqueViewsCount: nextUnique } : {}),
            }
          : prev
      );
      if (series?.id) {
        onContentViewed?.('series', series.id, nextViews, nextUnique);
      }
    },
  });

  useUniqueContentView({
    contentType: 'episode',
    contentId: playingEpisode?.id,
    extra: playingEpisode ? { seriesId, seasonId: playingEpisode.seasonId } : undefined,
    isLoaded: !loading && !loadingEps && Boolean(playingEpisode),
    isPublished: playingEpisode?.status === 'published',
    onDeltaViewSynced: onDeltaViewCountChanged,
    onViewSynced: (res) => {
      if (res.viewsCount === undefined || !playingEpisode?.id) return;
      const epId = playingEpisode.id;
      const nextViews = res.viewsCount;
      const nextUnique = res.uniqueViewsCount;
      setPlayingEpisode((prev) =>
        prev && prev.id === epId
          ? {
              ...prev,
              viewsCount: nextViews,
              ...(nextUnique !== undefined ? { uniqueViewsCount: nextUnique } : {}),
            }
          : prev
      );
      setEpisodes((prev) =>
        prev.map((ep) =>
          ep.id === epId
            ? {
                ...ep,
                viewsCount: nextViews,
                ...(nextUnique !== undefined ? { uniqueViewsCount: nextUnique } : {}),
              }
            : ep
        )
      );
    },
  });

  useEffect(() => {
    if (!activeSeasonId) {
      setEpisodes([]);
      setEpisodesError(false);
      return;
    }
    let active = true;
    setLoadingEps(true);
    setEpisodesError(false);
    const loadEpisodesSafe = async (): Promise<Episode[]> => {
      try {
        return await fetchEpisodes(seriesId, activeSeasonId, canQueryAdminFirestore);
      } catch (err) {
        if (canQueryAdminFirestore) {
          // Fall back to published-only query if Firebase admin claims are stale or absent
          return fetchEpisodes(seriesId, activeSeasonId, false);
        }
        throw err;
      }
    };
    loadEpisodesSafe()
      .then((eps) => {
        if (!active) return;
        setEpisodes(eps);
        setEpisodesError(false);
        setLoadingEps(false);
        if (initialEpisodeId && autoplay) {
          const found = eps.find((e) => e.id === initialEpisodeId);
          if (found) setPlayingEpisode(found);
        } else if (autoplay && !playingEpisode && eps[0]) {
          setPlayingEpisode(eps[0]);
        } else if (initialEpisodeId && eps.some((e) => e.id === initialEpisodeId)) {
          window.setTimeout(() => {
            const el = document.getElementById(`episode-${initialEpisodeId}`);
            el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
          }, 120);
        }
      })
      .catch(() => {
        if (!active) return;
        setEpisodesError(true);
        setLoadingEps(false);
      });
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeSeasonId, seriesId, canQueryAdminFirestore, initialEpisodeId, episodesReloadKey]);

  const inList = myList.some((i) => i.contentType === 'series' && i.contentId === seriesId);
  const isLiked = effectiveLikeOwnerId ? likedIds.has(`${effectiveLikeOwnerId}_series_${seriesId}`) : false;
  const displayedSeriesLikes = (series?.likesCount || 0) + (deltaLikeCounts[`series_${seriesId}`] || 0);

  const progressMap = useMemo(() => {
    const map = new Map<string, WatchHistoryItem>();
    watchHistory.forEach((w) => {
      if (w.contentType === 'episode' && w.seriesId === seriesId) {
        map.set(w.contentId, w);
      }
    });
    return map;
  }, [seriesId, watchHistory]);

  const handleEpisodeProgress = useCallback(
    async (ep: Episode, progressSeconds: number, durationSeconds: number, completed: boolean, deltaWatched: number) => {
      if (!series) return;
      if (!user) {
        if (deltaSessionToken && deltaWatched > 0) {
          void recordDeltaWatchSeconds(deltaSessionToken, deltaWatched);
        }
        return;
      }
      const existing = progressMap.get(ep.id);
      if (profile?.privacyShowHistory !== false) {
        await saveWatchProgress({
          contentId: ep.id,
          contentType: 'episode',
          seriesId: series.id,
          seasonId: ep.seasonId,
          seasonNumber: ep.seasonNumber,
          episodeNumber: ep.episodeNumber,
          title: series.title,
          subtitle: `S${ep.seasonNumber} E${ep.episodeNumber} · ${ep.title}`,
          posterUrl: series.posterUrl,
          backdropUrl: ep.thumbnailUrl || series.backdropUrl || series.posterUrl,
          progressSeconds,
          durationSeconds: durationSeconds || ep.durationSeconds,
          completed,
        }).catch(() => undefined);
        onRefreshHistory();
      }
      await recordWatchTelemetry('episode', ep.id, deltaWatched, completed && !existing?.completed, {
        seriesId: series.id,
        seasonId: ep.seasonId,
      });
    },
    [deltaSessionToken, onRefreshHistory, profile?.privacyShowHistory, progressMap, series, user]
  );

  const handleEpisodeLike = useCallback(
    async (ep: Episode) => {
      if (!isCloudSessionReady || !effectiveLikeOwnerId) {
        onRequireAuth();
        return;
      }
      if (likingEpisodeIds.has(ep.id)) return;
      setLikingEpisodeIds((prev) => {
        const next = new Set(prev);
        next.add(ep.id);
        return next;
      });
      try {
        if (user) {
          const nowLiked = await toggleLike('episode', ep.id, { seriesId, seasonId: ep.seasonId });
          onLikeChanged(`${effectiveLikeOwnerId}_episode_${ep.id}`, nowLiked);
          const delta = nowLiked ? 1 : -1;
          setEpisodes((prev) =>
            prev.map((item) =>
              item.id === ep.id
                ? { ...item, likesCount: Math.max(0, (item.likesCount || 0) + delta) }
                : item
            )
          );
          setPlayingEpisode((prev) =>
            prev && prev.id === ep.id
              ? { ...prev, likesCount: Math.max(0, (prev.likesCount || 0) + delta) }
              : prev
          );
        } else if (deltaSessionToken) {
          const res = await toggleDeltaCloudLike(deltaSessionToken, 'episode', ep.id);
          onLikeChanged(res.likeKey, res.liked);
          onDeltaLikeCountChanged?.(`episode_${ep.id}`, res.totalDeltaLikes);
        } else {
          onRequireAuth();
        }
      } catch (err) {
        onNotify(err instanceof Error ? err.message : t('error.generic'));
      } finally {
        setLikingEpisodeIds((prev) => {
          const next = new Set(prev);
          next.delete(ep.id);
          return next;
        });
      }
    },
    [deltaSessionToken, effectiveLikeOwnerId, isCloudSessionReady, likingEpisodeIds, onDeltaLikeCountChanged, onLikeChanged, onNotify, onRequireAuth, seriesId, t, user]
  );

  const startEpisode = (ep: Episode) => {
    setPlayingTrailer(false);
    setPlayingEpisode(ep);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const nextEpisode = useMemo(() => {
    if (!playingEpisode) return null;
    const idx = episodes.findIndex((e) => e.id === playingEpisode.id);
    return idx >= 0 && idx < episodes.length - 1 ? episodes[idx + 1] : null;
  }, [episodes, playingEpisode]);

  if (loading) {
    return (
      <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-12">
        <div className="h-[420px] rounded-xl animate-pulse bg-[#E7ECE9] dark:bg-[#202020]" />
      </div>
    );
  }

  if (!series) {
    return (
      <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-24 text-center">
        <h1 className="font-display text-2xl font-bold">{t('catalog.noResults')}</h1>
        <button
          type="button"
          onClick={() => onNavigate({ page: 'series' })}
          className="mt-5 px-5 py-2.5 rounded-lg bg-[#FF7A00] text-white text-sm font-semibold"
        >
          {t('nav.back')}
        </button>
      </div>
    );
  }

  const related = allSeries.filter((s) => s.id !== series.id).slice(0, 6);

  return (
    <div>
      <div className="relative w-full min-h-[380px] sm:min-h-[460px] overflow-hidden bg-[#FFFFFF] dark:bg-[#0B0B0B]">
        <div className="relative w-full">
          <MediaImage
            src={series.backdropUrl || series.posterUrl}
            alt={series.title}
            fallbackType="series"
            priority
            className="w-full h-full"
          />
          <div className="absolute inset-0 bg-gradient-to-r from-[#04110C]/55 via-[#04110C]/15 dark:from-[#0B0B0B]/60 dark:via-[#0B0B0B]/18 to-transparent pointer-events-none" />
          <div className="absolute inset-0 bg-gradient-to-t from-[#FFFFFF] via-[#FFFFFF]/0 via-[35%] to-[#04110C]/15 dark:from-[#0B0B0B] dark:via-[#0B0B0B]/25 dark:to-[#0B0B0B]/20 pointer-events-none" />
        </div>

        <div className="relative z-10 max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 pt-6 pb-10">
          <button
            type="button"
            onClick={() => onNavigate({ page: 'series' })}
            className="inline-flex items-center gap-1.5 text-sm font-medium text-[#3A5448] dark:text-white/90 hover:text-[#FF7A00] mb-6 transition-colors dark:drop-shadow-sm"
          >
            <ArrowLeft className="w-4 h-4" />
            {t('nav.series')}
          </button>

          {playingEpisode ? (
            <div className="max-w-5xl mx-auto space-y-3">
              <VideoPlayer
                src={playingEpisode.videoUrl}
                poster={playingEpisode.thumbnailUrl || series.backdropUrl}
                title={series.title}
                subtitle={`S${playingEpisode.seasonNumber} E${playingEpisode.episodeNumber} · ${playingEpisode.title}`}
                subtitleTracksRaw={playingEpisode.subtitleTracks}
                initialProgressSeconds={progressMap.get(playingEpisode.id)?.progressSeconds || 0}
                onSaveProgress={(p, d, c, dw) => void handleEpisodeProgress(playingEpisode, p, d, c, dw)}
                onClose={() => setPlayingEpisode(null)}
              />
              {(() => {
                const isEpLiked = effectiveLikeOwnerId
                  ? likedIds.has(`${effectiveLikeOwnerId}_episode_${playingEpisode.id}`)
                  : false;
                const isEpLiking = likingEpisodeIds.has(playingEpisode.id);
                const displayedEpLikes =
                  (playingEpisode.likesCount || 0) + (deltaLikeCounts[`episode_${playingEpisode.id}`] || 0);
                return (
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-[#DDE4E0] dark:border-[#2A2A2A] bg-[#F4F6F5]/95 dark:bg-[#141414]/95 px-4 py-3">
                    <div className="min-w-0 space-y-1">
                      <p className="text-xs font-mono tabular-nums font-semibold text-[#FF7A00] truncate">
                        S{playingEpisode.seasonNumber} E{playingEpisode.episodeNumber} · {playingEpisode.title}
                      </p>
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-mono tabular-nums text-[#3A5448] dark:text-[#B3B3B3]">
                        <span>
                          {formatNumber((playingEpisode.viewsCount || 0) + (deltaViewCounts[`episode_${playingEpisode.id}`] || 0))} {t('detail.views')}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="inline-flex items-center gap-1.5">
                          <Heart className={`w-3.5 h-3.5 ${isEpLiked ? 'text-[#FF7A00] fill-current' : 'text-[#3A5448] dark:text-[#B3B3B3]'}`} />
                          {formatNumber(displayedEpLikes)} {t('detail.likes')}
                        </span>
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <button
                        type="button"
                        disabled={isEpLiking}
                        aria-pressed={isEpLiked}
                        onClick={() => void handleEpisodeLike(playingEpisode)}
                        className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-semibold border transition-colors disabled:opacity-60 ${
                          isEpLiked
                            ? 'bg-[#FF7A00]/15 dark:bg-[#FF7A00]/20 border-[#FF7A00] text-[#FF7A00]'
                            : 'bg-[#FFFFFF] hover:bg-[#E7ECE9] dark:bg-[#202020] dark:hover:bg-[#2A2A2A] text-[#081F16] dark:text-white border-[#DDE4E0] dark:border-[#2A2A2A]'
                        }`}
                      >
                        <Heart className={`w-3.5 h-3.5 ${isEpLiked ? 'fill-current' : ''}`} />
                        {isEpLiked ? t('action.liked') : t('action.like')}
                      </button>
                      {nextEpisode && (
                        <button
                          type="button"
                          onClick={() => startEpisode(nextEpisode)}
                          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#FFFFFF] dark:bg-[#202020] hover:bg-[#FF7A00] dark:hover:bg-[#FF7A00] text-[#081F16] hover:text-white dark:text-white text-xs font-semibold border border-[#DDE4E0] dark:border-[#2A2A2A] hover:border-[#FF7A00] transition-colors"
                        >
                          Next: E{nextEpisode.episodeNumber} · {nextEpisode.title}
                          <ChevronRight className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })()}
            </div>
          ) : playingTrailer ? (
            <VideoPlayer
              src={series.trailerUrl}
              poster={series.backdropUrl || series.posterUrl}
              title={`${series.title} — Trailer`}
              onClose={() => setPlayingTrailer(false)}
              className="max-w-5xl mx-auto"
            />
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-[240px_1fr] lg:grid-cols-[270px_1fr] gap-8 items-end">
              <div className="hidden md:block aspect-[3/4] rounded-xl overflow-hidden border border-[#DDE4E0] dark:border-white/15 shadow-xl dark:shadow-2xl bg-[#F4F6F5] dark:bg-[#181818]">
                <MediaImage src={series.posterUrl} alt={series.title} fallbackType="series" fallbackTitle={series.title} className="w-full h-full" />
              </div>
              <div className="space-y-4">
                <p className="text-xs sm:text-sm font-medium text-[#FF7A00] tabular-nums dark:drop-shadow-sm">
                  {[
                    series.isVip ? 'VIP' : '',
                    series.category,
                    String(series.releaseYear),
                    series.genre,
                    `${seasons.length} ${t('detail.seasons')}`,
                    series.contentRating,
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </p>
                <h1 className="font-display text-3xl sm:text-5xl font-bold text-[#081F16] dark:text-white leading-[1.06] dark:drop-shadow-sm">
                  {series.title}
                </h1>
                <div className="pt-1">
                  <button
                    type="button"
                    onClick={() => setMoreInfoOpen(true)}
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#FF7A00] hover:bg-[#E56D00] text-white text-xs sm:text-sm font-semibold transition-colors shadow-sm"
                  >
                    <Info className="w-4 h-4 shrink-0" />
                    <span>More Info</span>
                  </button>
                </div>
                <p className="text-xs text-[#3A5448] dark:text-white/85 font-mono tabular-nums dark:drop-shadow-sm">
                  {formatNumber((series.viewsCount || 0) + (deltaViewCounts[`series_${seriesId}`] || 0))} {t('detail.views')} · {formatNumber(displayedSeriesLikes)} {t('detail.likes')} · {series.language || 'English'}
                </p>

                <div className="pt-2 flex flex-wrap items-center gap-3">
                  {episodes[0] && (
                    <button
                      type="button"
                      onClick={() => startEpisode(episodes[0])}
                      className="inline-flex items-center gap-2 px-6 py-3 rounded-lg bg-[#FF7A00] hover:bg-[#E56D00] text-white text-sm font-semibold transition-colors"
                    >
                      <Play className="w-4 h-4 fill-current" />
                      {t('action.watchEpisode')} 1
                    </button>
                  )}
                  {series.trailerUrl && (
                    <button
                      type="button"
                      onClick={() => setPlayingTrailer(true)}
                      className="inline-flex items-center gap-2 px-5 py-3 rounded-lg bg-[#F4F6F5] hover:bg-[#E7ECE9] dark:bg-[#202020]/85 dark:hover:bg-[#2A2A2A] text-[#081F16] dark:text-white text-sm font-semibold border border-[#DDE4E0] dark:border-white/25 transition-colors"
                    >
                      {t('action.watchTrailer')}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() =>
                      onToggleList({
                        contentId: series.id,
                        contentType: 'series',
                        title: series.title,
                        posterUrl: series.posterUrl,
                        releaseYear: series.releaseYear,
                        category: series.genre || series.category,
                        duration: `${seasons.length} Seasons`,
                        contentRating: series.contentRating,
                      })
                    }
                    className="inline-flex items-center gap-2 px-4 py-3 rounded-lg bg-[#F4F6F5] hover:bg-[#E7ECE9] dark:bg-[#202020]/85 dark:hover:bg-[#2A2A2A] text-[#081F16] dark:text-white text-sm font-medium border border-[#DDE4E0] dark:border-white/25 transition-colors"
                  >
                    {inList ? <BookmarkCheck className="w-4 h-4 text-[#FF7A00]" /> : <Bookmark className="w-4 h-4" />}
                    {inList ? t('action.inMyList') : t('action.addToList')}
                  </button>
                  <button
                    type="button"
                    disabled={likingSeries}
                    onClick={async () => {
                      if (likingSeries) return;
                      if (!isCloudSessionReady || !effectiveLikeOwnerId) return onRequireAuth();
                      setLikingSeries(true);
                      try {
                        if (user) {
                          const nowLiked = await toggleLike('series', series.id);
                          onLikeChanged(`${effectiveLikeOwnerId}_series_${series.id}`, nowLiked);
                          setSeries((prev) =>
                            prev ? { ...prev, likesCount: Math.max(0, prev.likesCount + (nowLiked ? 1 : -1)) } : prev
                          );
                        } else if (deltaSessionToken) {
                          const res = await toggleDeltaCloudLike(deltaSessionToken, 'series', series.id);
                          onLikeChanged(res.likeKey, res.liked);
                          onDeltaLikeCountChanged?.(`series_${series.id}`, res.totalDeltaLikes);
                        } else {
                          onRequireAuth();
                        }
                      } catch (err) {
                        onNotify(err instanceof Error ? err.message : t('error.generic'));
                      } finally {
                        setLikingSeries(false);
                      }
                    }}
                    className={`inline-flex items-center gap-2 px-4 py-3 rounded-lg text-sm font-medium border transition-colors ${
                      isLiked
                        ? 'bg-[#FF7A00]/15 dark:bg-[#FF7A00]/20 border-[#FF7A00] text-[#FF7A00]'
                        : 'bg-[#F4F6F5] hover:bg-[#E7ECE9] dark:bg-[#202020]/85 dark:hover:bg-[#2A2A2A] text-[#081F16] dark:text-white border-[#DDE4E0] dark:border-white/25'
                    }`}
                  >
                    <Heart className={`w-4 h-4 ${isLiked ? 'fill-current' : ''}`} />
                    {isLiked ? t('action.liked') : t('action.like')}
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      const res = await shareContent(series.title, series.description);
                      if (res === 'copied') onNotify(t('action.copied'));
                    }}
                    className="inline-flex items-center gap-2 px-4 py-3 rounded-lg bg-[#F4F6F5] hover:bg-[#E7ECE9] dark:bg-[#202020]/85 dark:hover:bg-[#2A2A2A] text-[#081F16] dark:text-white text-sm font-medium border border-[#DDE4E0] dark:border-white/25 transition-colors"
                  >
                    <Share2 className="w-4 h-4" />
                    {t('action.share')}
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Seasons & Episodes Browser */}
      <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-10">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-6 py-5 border-y border-[#DDE4E0] dark:border-[#2A2A2A]/70 text-sm">
          <div>
            <p className="text-xs text-[#3A5448] dark:text-[#B3B3B3] mb-1">{t('detail.creator')}</p>
            <p className="font-semibold">{series.creator || '—'}</p>
          </div>
          <div>
            <p className="text-xs text-[#3A5448] dark:text-[#B3B3B3] mb-1">{t('detail.cast')}</p>
            <p className="font-medium">{series.cast.length > 0 ? series.cast.join(', ') : '—'}</p>
          </div>
          <div>
            <p className="text-xs text-[#3A5448] dark:text-[#B3B3B3] mb-1">{t('detail.language')}</p>
            <p className="font-medium">{series.language || 'English'}</p>
          </div>
        </div>

        <section className="space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <h2 className="font-display text-2xl font-bold">{t('detail.episodes')}</h2>
            {seasons.length > 0 && (
              <div className="flex items-center gap-1.5 overflow-x-auto rail-scroll p-1 rounded-lg bg-[#F4F6F5] dark:bg-[#181818] border border-[#DDE4E0] dark:border-[#2A2A2A]">
                {seasons.map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => setActiveSeasonId(s.id)}
                    className={`px-4 py-1.5 rounded-md text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                      activeSeasonId === s.id
                        ? 'bg-[#FF7A00] text-white'
                        : 'text-[#3A5448] dark:text-[#B3B3B3] hover:text-[#081F16] dark:hover:text-white'
                    }`}
                  >
                    {t('detail.season')} {s.seasonNumber}
                  </button>
                ))}
              </div>
            )}
          </div>

          {seasonsError ? (
            <div className="py-8 flex flex-col sm:flex-row sm:items-center gap-3">
              <p className="text-sm text-[#3A5448] dark:text-[#B3B3B3]">Unable to load seasons right now.</p>
              <button
                type="button"
                onClick={() => setSeasonsReloadKey((k) => k + 1)}
                className="px-4 py-1.5 rounded-lg bg-[#FF7A00] hover:bg-[#E56D00] text-white text-xs font-semibold self-start"
              >
                Retry
              </button>
            </div>
          ) : seasons.length === 0 ? (
            <p className="text-sm text-[#3A5448] dark:text-[#B3B3B3] py-8">{t('detail.noSeasons')}</p>
          ) : loadingEps ? (
            <div className="space-y-3">
              {[1, 2, 3].map((i) => (
                <div key={i} className="h-28 rounded-xl animate-pulse bg-[#F4F6F5] dark:bg-[#202020]" />
              ))}
            </div>
          ) : episodesError ? (
            <div className="py-8 flex flex-col sm:flex-row sm:items-center gap-3">
              <p className="text-sm text-[#3A5448] dark:text-[#B3B3B3]">Unable to load episodes right now.</p>
              <button
                type="button"
                onClick={() => setEpisodesReloadKey((k) => k + 1)}
                className="px-4 py-1.5 rounded-lg bg-[#FF7A00] hover:bg-[#E56D00] text-white text-xs font-semibold self-start"
              >
                Retry
              </button>
            </div>
          ) : episodes.length === 0 ? (
            <p className="text-sm text-[#3A5448] dark:text-[#B3B3B3] py-8">{t('detail.noEpisodes')}</p>
          ) : (
            <div className="divide-y divide-[#DDE4E0] dark:divide-[#2A2A2A]/70 border-y border-[#DDE4E0] dark:border-[#2A2A2A]/70">
              {episodes.map((ep) => {
                const hist = progressMap.get(ep.id);
                const pct =
                  hist && hist.durationSeconds > 0
                    ? Math.min(100, Math.round((hist.progressSeconds / hist.durationSeconds) * 100))
                    : 0;
                const isCurrent = playingEpisode?.id === ep.id;
                const isTarget = !playingEpisode && initialEpisodeId === ep.id;
                return (
                  <div
                    key={ep.id}
                    id={`episode-${ep.id}`}
                    role="button"
                    tabIndex={0}
                    onClick={() => startEpisode(ep)}
                    onKeyDown={(e) => {
                      if (e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ')) {
                        e.preventDefault();
                        startEpisode(ep);
                      }
                    }}
                    className={`w-full py-4 px-2 sm:px-3 flex flex-col sm:flex-row items-start gap-4 text-start hover:bg-[#F4F6F5] dark:hover:bg-[#202020]/50 transition-colors cursor-pointer ${
                      isCurrent ? 'bg-[#FF7A00]/8' : isTarget ? 'bg-[#FF7A00]/8 ring-1 ring-[#FF7A00]/60 rounded-lg' : ''
                    }`}
                  >
                    <div className="relative w-full sm:w-52 aspect-video rounded-lg overflow-hidden bg-[#F4F6F5] dark:bg-[#181818] shrink-0 border border-[#DDE4E0] dark:border-[#2A2A2A]">
                      <MediaImage
                        src={ep.thumbnailUrl || series.backdropUrl || series.posterUrl}
                        alt={ep.title}
                        fallbackType="series"
                        className="w-full h-full"
                      />
                      <span className="absolute inset-0 flex items-center justify-center bg-black/25">
                        <span className="w-10 h-10 rounded-full bg-[#FF7A00] text-white flex items-center justify-center">
                          <Play className="w-4 h-4 fill-current ms-0.5" />
                        </span>
                      </span>
                      {ep.duration && (
                        <span className="absolute bottom-2 end-2 px-1.5 py-0.5 rounded bg-black/80 text-white font-mono text-[11px] tabular-nums">
                          {ep.duration}
                        </span>
                      )}
                      {pct > 0 && (
                        <div className="absolute bottom-0 inset-x-0 h-1 bg-white/25">
                          <div className="h-full bg-[#FF7A00]" style={{ width: `${pct}%` }} />
                        </div>
                      )}
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-xs font-mono tabular-nums text-[#FF7A00] font-semibold">
                        {t('detail.episode')} {ep.episodeNumber}
                        {ep.releaseDate ? ` · ${formatDate(ep.releaseDate)}` : ''}
                        {hist?.completed ? ' · Watched' : pct > 0 ? ` · ${pct}%` : ''}
                      </p>
                      <h3 className="mt-0.5 font-display text-base sm:text-lg font-semibold text-[#081F16] dark:text-white">
                        {ep.title}
                      </h3>
                      <ExpandableEpisodeDescription description={ep.description} />
                      <div className="mt-2.5 flex flex-wrap items-center gap-3 text-xs font-mono tabular-nums text-[#3A5448] dark:text-[#B3B3B3]">
                        <span>
                          {formatNumber((ep.viewsCount || 0) + (deltaViewCounts[`episode_${ep.id}`] || 0))} {t('detail.views')}
                        </span>
                        <span aria-hidden="true">·</span>
                        <button
                          type="button"
                          disabled={likingEpisodeIds.has(ep.id)}
                          aria-pressed={effectiveLikeOwnerId ? likedIds.has(`${effectiveLikeOwnerId}_episode_${ep.id}`) : false}
                          onClick={(e) => {
                            e.stopPropagation();
                            void handleEpisodeLike(ep);
                          }}
                          onPointerDown={(e) => e.stopPropagation()}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.stopPropagation();
                            }
                          }}
                          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border font-sans text-xs font-medium transition-colors disabled:opacity-60 ${
                            effectiveLikeOwnerId && likedIds.has(`${effectiveLikeOwnerId}_episode_${ep.id}`)
                              ? 'bg-[#FF7A00]/15 dark:bg-[#FF7A00]/20 border-[#FF7A00] text-[#FF7A00]'
                              : 'bg-[#F4F6F5] hover:bg-[#E7ECE9] dark:bg-[#181818] dark:hover:bg-[#242424] border-[#DDE4E0] dark:border-[#2A2A2A] text-[#081F16] dark:text-white'
                          }`}
                        >
                          <Heart className={`w-3.5 h-3.5 ${effectiveLikeOwnerId && likedIds.has(`${effectiveLikeOwnerId}_episode_${ep.id}`) ? 'fill-current' : ''}`} />
                          <span className="font-mono tabular-nums">
                            {formatNumber((ep.likesCount || 0) + (deltaLikeCounts[`episode_${ep.id}`] || 0))}
                          </span>
                          <span>{effectiveLikeOwnerId && likedIds.has(`${effectiveLikeOwnerId}_episode_${ep.id}`) ? t('action.liked') : t('action.like')}</span>
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {related.length > 0 && (
          <section className="space-y-4">
            <h2 className="font-display text-xl sm:text-2xl font-bold">{t('detail.relatedSeries')}</h2>
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-4">
              {related.map((s) => (
                <PosterCard
                  key={s.id}
                  type="series"
                  title={s.title}
                  imageUrl={s.posterUrl}
                  year={s.releaseYear}
                  category={s.genre}
                  duration={`${s.seasonsCount || 0}S`}
                  onOpen={() => onNavigate({ page: 'series-detail', id: s.id })}
                />
              ))}
            </div>
          </section>
        )}

        {playingEpisode && (
          <div className="space-y-2">
            <p className="text-xs font-mono uppercase tracking-wider text-[#FF7A00] font-semibold">
              Episode Discussion · S{playingEpisode.seasonNumber} E{playingEpisode.episodeNumber}: {playingEpisode.title}
            </p>
            <CommentsSection
              contentType="episode"
              contentId={playingEpisode.id}
              likedIds={likedIds}
              onLikeChanged={onLikeChanged}
              onRequireAuth={onRequireAuth}
            />
          </div>
        )}

        <CommentsSection
          contentType="series"
          contentId={series.id}
          likedIds={likedIds}
          onLikeChanged={onLikeChanged}
          onRequireAuth={onRequireAuth}
        />
      </div>

      <SynopsisInfoModal
        open={moreInfoOpen}
        onClose={() => setMoreInfoOpen(false)}
        title={series.title}
        subtitle={[
          series.category,
          String(series.releaseYear),
          series.genre,
          `${seasons.length} ${t('detail.seasons')}`,
          series.contentRating,
        ]
          .filter(Boolean)
          .join(' · ')}
        sectionLabel="Synopsis"
        description={series.description}
        closeLabel={t('action.close')}
      />
    </div>
  );
};

// =============================================================================
// STANDALONE VIDEO DETAIL PAGE
// =============================================================================
interface VideoDetailPageProps {
  videoId: string;
  autoplay?: boolean;
  viewsResetEpoch?: number;
  allVideos: VideoItem[];
  myList: MyListItem[];
  watchHistory: WatchHistoryItem[];
  likedIds: Set<string>;
  deltaLikeCounts?: Record<string, number>;
  deltaViewCounts?: Record<string, number>;
  onLikeChanged: (likeKey: string, liked: boolean) => void;
  onDeltaLikeCountChanged?: (countKey: string, totalDeltaLikes: number) => void;
  onDeltaViewCountChanged?: (countKey: string, totalDeltaViews: number) => void;
  onToggleList: (item: Omit<MyListItem, 'id' | 'userId' | 'addedAt'>) => void;
  onRefreshHistory: () => void;
  onNavigate: (route: AppRoute) => void;
  onRequireAuth: () => void;
  onNotify: (msg: string) => void;
  onContentViewed?: (contentType: TrackedContentViewType, contentId: string, viewsCount: number, uniqueViewsCount?: number) => void;
}

export const VideoDetailPage: React.FC<VideoDetailPageProps> = ({
  videoId,
  autoplay = true,
  viewsResetEpoch = 0,
  allVideos,
  myList,
  watchHistory,
  likedIds,
  deltaLikeCounts = {},
  deltaViewCounts = {},
  onLikeChanged,
  onDeltaLikeCountChanged,
  onDeltaViewCountChanged,
  onToggleList,
  onRefreshHistory,
  onNavigate,
  onRequireAuth,
  onNotify,
  onContentViewed,
}) => {
  const { user, profile, deltaSessionToken, isCloudSessionReady, effectiveLikeOwnerId } = useAuth();
  const { t, formatDate, formatNumber } = useI18n();
  const allVideosRef = useRef(allVideos);
  allVideosRef.current = allVideos;
  const [video, setVideo] = useState<VideoItem | null>(() => allVideos.find((v) => v.id === videoId) || null);
  const [loading, setLoading] = useState(!video);
  const [moreInfoOpen, setMoreInfoOpen] = useState(false);
  const [likingVideo, setLikingVideo] = useState(false);

  useEffect(() => {
    let active = true;
    setMoreInfoOpen(false);
    const cached = allVideosRef.current.find((v) => v.id === videoId);
    if (cached) {
      setVideo(cached);
      setLoading(false);
    } else setLoading(true);

    fetchVideoById(videoId)
      .then((res) => {
        if (!active) return;
        setVideo(res);
        setLoading(false);
      })
      .catch(() => active && setLoading(false));
    return () => {
      active = false;
    };
  }, [videoId, viewsResetEpoch]);

  useUniqueContentView({
    contentType: 'video',
    contentId: video?.id,
    isLoaded: !loading && Boolean(video),
    isPublished: video?.status === 'published',
    onDeltaViewSynced: onDeltaViewCountChanged,
    onViewSynced: (res) => {
      if (res.viewsCount === undefined) return;
      const nextViews = res.viewsCount;
      const nextUnique = res.uniqueViewsCount;
      setVideo((prev) =>
        prev
          ? {
              ...prev,
              viewsCount: nextViews,
              ...(nextUnique !== undefined ? { uniqueViewsCount: nextUnique } : {}),
            }
          : prev
      );
      if (video?.id) {
        onContentViewed?.('video', video.id, nextViews, nextUnique);
      }
    },
  });

  const historyItem = useMemo(
    () => watchHistory.find((w) => w.contentType === 'video' && w.contentId === videoId),
    [videoId, watchHistory]
  );

  const handleProgress = useCallback(
    async (progressSeconds: number, durationSeconds: number, completed: boolean, deltaWatched: number) => {
      if (!video) return;
      if (!user) {
        if (deltaSessionToken && deltaWatched > 0) {
          void recordDeltaWatchSeconds(deltaSessionToken, deltaWatched);
        }
        return;
      }
      if (profile?.privacyShowHistory !== false) {
        await saveWatchProgress({
          contentId: video.id,
          contentType: 'video',
          seriesId: '',
          seasonId: '',
          seasonNumber: 0,
          episodeNumber: 0,
          title: video.title,
          subtitle: video.category,
          posterUrl: video.thumbnailUrl,
          backdropUrl: video.thumbnailUrl,
          progressSeconds,
          durationSeconds: durationSeconds || video.durationSeconds,
          completed,
        }).catch(() => undefined);
        onRefreshHistory();
      }
      await recordWatchTelemetry('video', video.id, deltaWatched, completed && !historyItem?.completed);
    },
    [deltaSessionToken, historyItem?.completed, onRefreshHistory, profile?.privacyShowHistory, user, video]
  );

  if (loading) {
    return (
      <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-10">
        <div className="aspect-video max-w-5xl rounded-xl animate-pulse bg-[#E7ECE9] dark:bg-[#202020]" />
      </div>
    );
  }

  if (!video) {
    return (
      <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-24 text-center">
        <h1 className="font-display text-2xl font-bold">{t('catalog.noResults')}</h1>
        <button type="button" onClick={() => onNavigate({ page: 'videos' })} className="mt-4 px-5 py-2.5 rounded-lg bg-[#FF7A00] text-white text-sm font-semibold">
          {t('nav.back')}
        </button>
      </div>
    );
  }

  const inList = myList.some((i) => i.contentType === 'video' && i.contentId === video.id);
  const isLiked = effectiveLikeOwnerId ? likedIds.has(`${effectiveLikeOwnerId}_video_${video.id}`) : false;
  const displayedVideoLikes = (video.likesCount || 0) + (deltaLikeCounts[`video_${video.id}`] || 0);
  const moreVideos = allVideos.filter((v) => v.id !== video.id).slice(0, 6);

  return (
    <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8">
      <button
        type="button"
        onClick={() => onNavigate({ page: 'videos' })}
        className="inline-flex items-center gap-1.5 text-sm font-medium text-[#3A5448] dark:text-[#B3B3B3] hover:text-[#FF7A00] mb-4 transition-colors"
      >
        <ArrowLeft className="w-4 h-4" />
        {t('nav.videos')}
      </button>

      <div className="grid grid-cols-1 lg:grid-cols-[1fr_340px] gap-8 items-start">
        <div>
          <VideoPlayer
            src={video.videoUrl}
            poster={video.thumbnailUrl}
            title={video.title}
            subtitle={video.category}
            subtitleTracksRaw={video.subtitleTracks}
            autoPlay={autoplay}
            initialProgressSeconds={historyItem && !historyItem.completed ? historyItem.progressSeconds : 0}
            onSaveProgress={(p, d, c, dw) => void handleProgress(p, d, c, dw)}
          />

          <div className="mt-5 space-y-4">
            <p className="text-xs font-medium text-[#FF7A00] tabular-nums">
              {[video.category, video.creatorName, formatDate(video.uploadDate), video.contentRating].filter(Boolean).join(' · ')}
            </p>
            <h1 className="font-display text-2xl sm:text-3xl font-bold leading-tight">{video.title}</h1>

            <div className="flex flex-wrap items-center justify-between gap-4 pb-5 border-b border-[#DDE4E0] dark:border-[#2A2A2A]/70">
              <div className="flex items-center gap-3 text-xs font-mono tabular-nums text-[#3A5448] dark:text-[#B3B3B3]">
                <span>{formatNumber((video.viewsCount || 0) + (deltaViewCounts[`video_${video.id}`] || 0))} {t('detail.views')}</span>
                <span>·</span>
                <span>{formatNumber(displayedVideoLikes)} {t('detail.likes')}</span>
                {video.duration && (
                  <>
                    <span>·</span>
                    <span className="inline-flex items-center gap-1">
                      <Clock className="w-3.5 h-3.5" />
                      {video.duration}
                    </span>
                  </>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={likingVideo}
                  onClick={async () => {
                    if (likingVideo) return;
                    if (!isCloudSessionReady || !effectiveLikeOwnerId) return onRequireAuth();
                    setLikingVideo(true);
                    try {
                      if (user) {
                        const nowLiked = await toggleLike('video', video.id);
                        onLikeChanged(`${effectiveLikeOwnerId}_video_${video.id}`, nowLiked);
                        setVideo((prev) =>
                          prev ? { ...prev, likesCount: Math.max(0, prev.likesCount + (nowLiked ? 1 : -1)) } : prev
                        );
                      } else if (deltaSessionToken) {
                        const res = await toggleDeltaCloudLike(deltaSessionToken, 'video', video.id);
                        onLikeChanged(res.likeKey, res.liked);
                        onDeltaLikeCountChanged?.(`video_${video.id}`, res.totalDeltaLikes);
                      } else {
                        onRequireAuth();
                      }
                    } catch (err) {
                      onNotify(err instanceof Error ? err.message : t('error.generic'));
                    } finally {
                      setLikingVideo(false);
                    }
                  }}
                  className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold border transition-colors disabled:opacity-60 ${
                    isLiked
                      ? 'bg-[#FF7A00] border-[#FF7A00] text-white'
                      : 'border-[#DDE4E0] dark:border-[#2A2A2A] hover:border-[#FF7A00]'
                  }`}
                >
                  <Heart className={`w-3.5 h-3.5 ${isLiked ? 'fill-current' : ''}`} />
                  {isLiked ? t('action.liked') : t('action.like')}
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onToggleList({
                      contentId: video.id,
                      contentType: 'video',
                      title: video.title,
                      posterUrl: video.thumbnailUrl,
                      releaseYear: Number(video.uploadDate?.slice(0, 4)) || new Date().getFullYear(),
                      category: video.category,
                      duration: video.duration,
                      contentRating: video.contentRating,
                    })
                  }
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold border border-[#DDE4E0] dark:border-[#2A2A2A] hover:border-[#FF7A00] transition-colors"
                >
                  {inList ? <BookmarkCheck className="w-3.5 h-3.5 text-[#FF7A00]" /> : <Bookmark className="w-3.5 h-3.5" />}
                  {inList ? t('action.inMyList') : t('action.addToList')}
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    const res = await shareContent(video.title, video.description);
                    if (res === 'copied') onNotify(t('action.copied'));
                  }}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold border border-[#DDE4E0] dark:border-[#2A2A2A] hover:border-[#FF7A00] transition-colors"
                >
                  <Share2 className="w-3.5 h-3.5" />
                  {t('action.share')}
                </button>
              </div>
            </div>

            <div>
              <button
                type="button"
                onClick={() => setMoreInfoOpen(true)}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#FF7A00] hover:bg-[#E56D00] text-white text-xs sm:text-sm font-semibold transition-colors shadow-sm"
              >
                <Info className="w-4 h-4 shrink-0" />
                <span>More Info</span>
              </button>
            </div>
          </div>

          <CommentsSection
            contentType="video"
            contentId={video.id}
            likedIds={likedIds}
            onLikeChanged={onLikeChanged}
            onRequireAuth={onRequireAuth}
          />
        </div>

        <aside className="space-y-4">
          <h2 className="font-display text-lg font-bold">{t('detail.relatedVideos')}</h2>
          <div className="space-y-5">
            {moreVideos.map((v) => (
              <LandscapeCard
                key={v.id}
                title={v.title}
                subtitle={v.creatorName}
                imageUrl={v.thumbnailUrl}
                duration={v.duration}
                meta={[v.category, `${formatNumber((v.viewsCount || 0) + (deltaViewCounts[`video_${v.id}`] || 0))} ${t('detail.views')}`]}
                onOpen={() => onNavigate({ page: 'video-detail', id: v.id })}
              />
            ))}
          </div>
        </aside>
      </div>

      <SynopsisInfoModal
        open={moreInfoOpen}
        onClose={() => setMoreInfoOpen(false)}
        title={video.title}
        subtitle={[video.category, video.creatorName, formatDate(video.uploadDate), video.contentRating]
          .filter(Boolean)
          .join(' · ')}
        sectionLabel="Description"
        description={video.description}
        closeLabel={t('action.close')}
      />
    </div>
  );
};
