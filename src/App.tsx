/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CheckCircle2, RotateCcw, X } from 'lucide-react';
import { ErrorBoundary } from './components/ErrorBoundary';
import { ThemeProvider } from './context/ThemeContext';
import { I18nProvider, useI18n } from './i18n/i18nContext';
import { AuthProvider, useAuth } from './context/AuthContext';
import { Layout } from './components/Layout';
import { BrandLogo } from './components/BrandLogo';
import { AuthModal } from './components/AuthModal';
import { HomePage } from './pages/HomePage';
import { MoviesPage, SeriesPage, VideosPage } from './pages/CatalogPages';
import { MovieDetailPage, SeriesDetailPage, VideoDetailPage } from './pages/DetailPages';
import { NewsDetailPage, NewsPage } from './pages/NewsPages';
import { SearchPage } from './pages/SearchPage';
import { MyListPage, NotificationsPage, SettingsPage, VipPage } from './pages/UserPages';
import { AdminPage } from './pages/AdminPage';
import {
  addToMyList,
  ensureInitialViewsReset,
  fetchCategories,
  fetchDeletedNotificationIds,
  fetchGenres,
  fetchHeroBanners,
  fetchMovies,
  fetchMyList,
  fetchNews,
  fetchNotifications,
  fetchReadNotificationIds,
  fetchSeriesList,
  fetchUserLikedIds,
  fetchVideos,
  fetchVipPlans,
  fetchWatchHistory,
  markNotificationDeleted,
  markNotificationRead,
  markNotificationsDeletedBatch,
  recordPageView,
  removeFromMyList,
  restoreDeletedNotification,
  subscribeDeletedNotificationIds,
  subscribeMyList,
  subscribePublishedNotifications,
  waitForPendingViewsReset,
} from './services/firestoreService';
import { seedStarterCatalog } from './services/seedService';
import {
  addDeltaMyListItem,
  clearAllDeltaNotifications,
  deleteDeltaNotification,
  fetchDeltaCloudLikeCounts,
  fetchDeltaCloudLikedKeys,
  fetchDeltaMyList,
  fetchDeltaNotificationState,
  fetchDeltaRewardedAdConfig,
  fetchDeltaViewCounts,
  markDeltaNotificationsRead,
  recordDeltaPageView,
  removeDeltaMyListItem,
  restoreDeltaNotification,
} from './services/deltaAuthService';
import { initialConnectionPromise, testConnection } from './lib/firebase';
import { isValidFirestoreId } from './lib/sanitize';
import type {
  AdminSection,
  AppRoute,
  CategoryItem,
  DeltaRewardedAdConfig,
  GenreItem,
  HeroBanner,
  Movie,
  MyListItem,
  NewsArticle,
  NotificationItem,
  Series,
  TrackedContentViewType,
  VideoItem,
  VipPlan,
  WatchHistoryItem,
} from './types';

const VALID_ADMIN_SECTIONS = new Set<AdminSection>([
  'overview',
  'analytics',
  'movies',
  'series',
  'videos',
  'news',
  'hero',
  'categories',
  'genres',
  'notifications',
  'comments',
  'admins',
  'delta-users',
  'vip',
  'settings',
]);

function routeToHash(route: AppRoute): string {
  switch (route.page) {
    case 'home':
      return '#/';
    case 'movies':
      return '#/movies';
    case 'movie-detail':
      return `#/movie/${encodeURIComponent(route.id)}${route.autoplay ? '?play=1' : ''}`;
    case 'series':
      return '#/series';
    case 'series-detail': {
      const params = new URLSearchParams();
      if (route.seasonId) params.set('s', route.seasonId);
      if (route.episodeId) params.set('e', route.episodeId);
      if (route.autoplay) params.set('play', '1');
      const qs = params.toString();
      return `#/series/${encodeURIComponent(route.id)}${qs ? `?${qs}` : ''}`;
    }
    case 'videos':
      return '#/videos';
    case 'video-detail':
      return `#/video/${encodeURIComponent(route.id)}${route.autoplay ? '?play=1' : ''}`;
    case 'news':
      return '#/news';
    case 'news-detail':
      return `#/news/${encodeURIComponent(route.id)}`;
    case 'search':
      return route.query ? `#/search?q=${encodeURIComponent(route.query)}` : '#/search';
    case 'my-list':
      return '#/my-list';
    case 'settings':
      return route.tab ? `#/settings?tab=${encodeURIComponent(route.tab)}` : '#/settings';
    case 'vip':
      return '#/vip';
    case 'notifications':
      return '#/notifications';
    case 'admin':
      return route.section && route.section !== 'overview' ? `#/admin/${route.section}` : '#/admin';
  }
}

function parseHashToRoute(hash: string): AppRoute {
  const cleaned = (hash || '#/').replace(/^#/, '');
  const [rawPath, rawQuery] = cleaned.split('?');
  const parts = rawPath.split('/').filter(Boolean).map((p) => {
    try {
      return decodeURIComponent(p);
    } catch {
      return p;
    }
  });
  const params = new URLSearchParams(rawQuery || '');
  const head = parts[0] || '';

  if (head === 'movies') return { page: 'movies' };
  if (head === 'movie' && parts[1] && isValidFirestoreId(parts[1])) {
    return { page: 'movie-detail', id: parts[1], autoplay: params.get('play') === '1' };
  }
  if (head === 'series' && parts[1] && isValidFirestoreId(parts[1])) {
    return {
      page: 'series-detail',
      id: parts[1],
      seasonId: params.get('s') || undefined,
      episodeId: params.get('e') || undefined,
      autoplay: params.get('play') === '1',
    };
  }
  if (head === 'series') return { page: 'series' };
  if (head === 'videos') return { page: 'videos' };
  if (head === 'video' && parts[1] && isValidFirestoreId(parts[1])) {
    return { page: 'video-detail', id: parts[1], autoplay: params.get('play') === '1' };
  }
  if (head === 'news' && parts[1] && isValidFirestoreId(parts[1])) {
    return { page: 'news-detail', id: parts[1] };
  }
  if (head === 'news') return { page: 'news' };
  if (head === 'search') return { page: 'search', query: params.get('q') || undefined };
  if (head === 'my-list') return { page: 'my-list' };
  if (head === 'settings') return { page: 'settings', tab: params.get('tab') || undefined };
  if (head === 'vip') return { page: 'vip' };
  if (head === 'notifications') return { page: 'notifications' };
  if (head === 'admin') {
    const sec = parts[1] as AdminSection | undefined;
    return { page: 'admin', section: sec && VALID_ADMIN_SECTIONS.has(sec) ? sec : 'overview' };
  }
  return { page: 'home' };
}

const AppShell: React.FC = () => {
  const {
    user,
    authReady,
    isContentAdmin,
    isSuperAdmin,
    isDeltaEnv,
    deltaAuthState,
    deltaAuthError,
    deltaAuthAttempted,
    deltaSessionToken,
    isCloudSessionReady,
    effectiveLikeOwnerId,
    effectiveNotificationsEnabled,
    effectiveNotificationPreferences,
    bootstrapDeltaAuth,
    startDeltaAuth,
  } = useAuth();
  const { t } = useI18n();

  const [splashVisible, setSplashVisible] = useState(true);
  const [deltaBannerDismissed, setDeltaBannerDismissed] = useState(false);
  const [route, setRoute] = useState<AppRoute>(() => parseHashToRoute(window.location.hash));
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [viewsResetEpoch, setViewsResetEpoch] = useState(0);
  const toastTimerRef = useRef<number | null>(null);

  // Published Catalog State (live from Cloud Firestore)
  const [catalogLoading, setCatalogLoading] = useState(true);
  const [seeding, setSeeding] = useState(false);
  const [banners, setBanners] = useState<HeroBanner[]>([]);
  const [movies, setMovies] = useState<Movie[]>([]);
  const [series, setSeries] = useState<Series[]>([]);
  const [videos, setVideos] = useState<VideoItem[]>([]);
  const [news, setNews] = useState<NewsArticle[]>([]);
  const [categories, setCategories] = useState<CategoryItem[]>([]);
  const [genres, setGenres] = useState<GenreItem[]>([]);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [vipPlans, setVipPlans] = useState<VipPlan[]>([]);

  // Per-User Interactive State
  const [myList, setMyList] = useState<MyListItem[]>([]);
  const [watchHistory, setWatchHistory] = useState<WatchHistoryItem[]>([]);
  const [likedIds, setLikedIds] = useState<Set<string>>(new Set());
  const [deltaLikeCounts, setDeltaLikeCounts] = useState<Record<string, number>>({});
  const [deltaViewCounts, setDeltaViewCounts] = useState<Record<string, number>>({});
  const [rewardedAdConfig, setRewardedAdConfig] = useState<DeltaRewardedAdConfig | null>(null);
  const [readNotificationIds, setReadNotificationIds] = useState<Set<string>>(new Set());
  const [deletedNotificationIds, setDeletedNotificationIds] = useState<Set<string>>(new Set());

  // Real staged startup initialization state (used only during initial boot)
  const initialBootDoneRef = useRef(false);
  const [coreProgress, setCoreProgress] = useState(0);
  const [coreReady, setCoreReady] = useState(false);
  const [catalogCompletedCount, setCatalogCompletedCount] = useState(0);
  const [catalogInitialReady, setCatalogInitialReady] = useState(false);
  const [startupError, setStartupError] = useState<string | null>(null);
  const [startupAttempt, setStartupAttempt] = useState(0);
  const [displayProgress, setDisplayProgress] = useState(0);
  const displayProgressRef = useRef(0);
  const authReadyRef = useRef(authReady);
  authReadyRef.current = authReady;

  const authProgress = authReady ? 25 : 0;
  const catalogProgress = (catalogCompletedCount / 7) * 50;
  const targetProgress = Math.min(100, coreProgress + authProgress + catalogProgress);
  const startupComplete = !startupError && coreReady && authReady && catalogInitialReady;

  const targetProgressRef = useRef(targetProgress);
  targetProgressRef.current = targetProgress;
  const startupCompleteRef = useRef(startupComplete);
  startupCompleteRef.current = startupComplete;

  useEffect(() => {
    if (initialBootDoneRef.current) return;

    let cancelled = false;
    let coreDone = false;
    let catalogDone = false;

    setStartupError(null);
    setCoreReady(false);
    setCoreProgress(0);
    setCatalogCompletedCount(0);
    setCatalogInitialReady(false);
    setCatalogLoading(true);
    displayProgressRef.current = 0;
    setDisplayProgress(0);

    const watchdog = window.setTimeout(() => {
      if (!cancelled && (!coreDone || !catalogDone || !authReadyRef.current)) {
        setStartupError('Unable to finish loading dFlix+. Please check your connection and try again.');
        setCatalogLoading(false);
      }
    }, 15000);

    const runCoreInit = async () => {
      let points = 0;
      const connectionResult = await (startupAttempt === 0
        ? initialConnectionPromise
        : testConnection()
      ).catch(() => ({ online: true as const }));

      if (cancelled) return;
      if (!connectionResult.online) {
        setStartupError(
          connectionResult.message || 'Unable to connect to dFlix+. Please check your connection and try again.'
        );
        setCatalogLoading(false);
        return;
      }

      points += 15;
      setCoreProgress(points);

      const fontsReadyPromise =
        typeof document !== 'undefined' && document.fonts?.ready
          ? Promise.race([
              document.fonts.ready.then(() => undefined).catch(() => undefined),
              new Promise<void>((resolve) => window.setTimeout(resolve, 350)),
            ])
          : Promise.resolve();

      await Promise.all([
        waitForPendingViewsReset().catch(() => undefined),
        fontsReadyPromise,
      ]);

      if (cancelled) return;
      points += 10;
      setCoreProgress(points);
      coreDone = true;
      setCoreReady(true);
    };

    const trackCatalogItem = async <T,>(
      promise: Promise<T>,
      fallback: T
    ): Promise<{ ok: boolean; value: T }> => {
      try {
        const value = await promise;
        return { ok: true, value };
      } catch {
        return { ok: false, value: fallback };
      } finally {
        if (!cancelled) {
          setCatalogCompletedCount((prev) => Math.min(7, prev + 1));
        }
      }
    };

    const runEssentialCatalog = async () => {
      await waitForPendingViewsReset().catch(() => undefined);
      if (cancelled) return;

      // Load non-blocking background feeds without delaying app startup
      void fetchNotifications(false)
        .then((nt) => {
          if (!cancelled) setNotifications(nt);
        })
        .catch(() => undefined);
      void fetchVipPlans(false)
        .then((vp) => {
          if (!cancelled) setVipPlans(vp);
        })
        .catch(() => undefined);
      void fetchDeltaCloudLikeCounts()
        .then((counts) => {
          if (!cancelled) setDeltaLikeCounts(counts);
        })
        .catch(() => undefined);
      void fetchDeltaViewCounts()
        .then((counts) => {
          if (!cancelled) setDeltaViewCounts(counts);
        })
        .catch(() => undefined);
      void fetchDeltaRewardedAdConfig()
        .then((cfg) => {
          if (!cancelled) setRewardedAdConfig(cfg);
        })
        .catch(() => undefined);

      const [hb, mv, sr, vd, nw, ct, gn] = await Promise.all([
        trackCatalogItem(fetchHeroBanners(false), []),
        trackCatalogItem(fetchMovies(false), []),
        trackCatalogItem(fetchSeriesList(false), []),
        trackCatalogItem(fetchVideos(false), []),
        trackCatalogItem(fetchNews(false), []),
        trackCatalogItem(fetchCategories(false), []),
        trackCatalogItem(fetchGenres(false), []),
      ]);

      if (cancelled) return;

      setBanners(hb.value);
      setMovies(mv.value);
      setSeries(sr.value);
      setVideos(vd.value);
      setNews(nw.value);
      setCategories(ct.value);
      setGenres(gn.value);
      setCatalogLoading(false);

      const okCount = [hb, mv, sr, vd, nw, ct, gn].filter((item) => item.ok).length;
      if (okCount === 0) {
        setStartupError('Unable to load the dFlix+ catalog. Please check your connection and try again.');
        return;
      }

      catalogDone = true;
      setCatalogInitialReady(true);
    };

    void runCoreInit();
    void runEssentialCatalog();

    return () => {
      cancelled = true;
      window.clearTimeout(watchdog);
    };
  }, [startupAttempt]);

  useEffect(() => {
    if (!splashVisible || startupError) return;

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    let rafId = 0;
    let finishTimer: number | null = null;
    let lastTime = performance.now();

    const tick = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;

      const isComplete = startupCompleteRef.current;
      const goal = isComplete ? 100 : Math.min(96, targetProgressRef.current);
      const current = displayProgressRef.current;

      let next = current;
      if (current < goal) {
        if (prefersReducedMotion) {
          next = goal;
        } else {
          const speed = isComplete
            ? Math.max(75, (100 - current) * 4.5)
            : Math.max(30, (goal - current) * 3.2);
          next = Math.min(goal, current + speed * dt);
          if (isComplete && next >= 99.85) {
            next = 100;
          }
        }
        displayProgressRef.current = next;
        setDisplayProgress(next);
      }

      if (isComplete && next >= 100) {
        finishTimer = window.setTimeout(
          () => {
            initialBootDoneRef.current = true;
            setSplashVisible(false);
          },
          prefersReducedMotion ? 100 : 220
        );
        return;
      }

      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => {
      window.cancelAnimationFrame(rafId);
      if (finishTimer !== null) window.clearTimeout(finishTimer);
    };
  }, [splashVisible, startupError, startupAttempt]);

  // Restore persistent Delta session (or start first-time auth) strictly AFTER splash completes.
  useEffect(() => {
    if (splashVisible || !initialBootDoneRef.current) return;
    if (!isDeltaEnv || deltaAuthAttempted) return;
    setDeltaBannerDismissed(false);
    void bootstrapDeltaAuth();
  }, [bootstrapDeltaAuth, deltaAuthAttempted, isDeltaEnv, splashVisible]);

  // Sync browser hash navigation (refresh / back / forward / shared links)
  useEffect(() => {
    const onHashChange = () => {
      setRoute(parseHashToRoute(window.location.hash));
      window.scrollTo({ top: 0, behavior: 'auto' });
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  const navigate = useCallback((next: AppRoute) => {
    const nextHash = routeToHash(next);
    if (window.location.hash !== nextHash) {
      window.location.hash = nextHash;
    } else {
      setRoute(next);
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const notify = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 3400);
  }, []);

  const refreshCatalog = useCallback(async () => {
    setCatalogLoading(true);
    try {
      await waitForPendingViewsReset();
      const [hb, mv, sr, vd, nw, ct, gn, nt, vp] = await Promise.all([
        fetchHeroBanners(false).catch(() => []),
        fetchMovies(false).catch(() => []),
        fetchSeriesList(false).catch(() => []),
        fetchVideos(false).catch(() => []),
        fetchNews(false).catch(() => []),
        fetchCategories(false).catch(() => []),
        fetchGenres(false).catch(() => []),
        fetchNotifications(false).catch(() => []),
        fetchVipPlans(false).catch(() => []),
      ]);
      setBanners(hb);
      setMovies(mv);
      setSeries(sr);
      setVideos(vd);
      setNews(nw);
      setCategories(ct);
      setGenres(gn);
      setNotifications(nt);
      setVipPlans(vp);
      void fetchDeltaCloudLikeCounts()
        .then((counts) => setDeltaLikeCounts(counts))
        .catch(() => undefined);
      void fetchDeltaViewCounts()
        .then((counts) => setDeltaViewCounts(counts))
        .catch(() => undefined);
      void fetchDeltaRewardedAdConfig()
        .then((cfg) => setRewardedAdConfig(cfg))
        .catch(() => undefined);
    } finally {
      setCatalogLoading(false);
    }
  }, []);

  const lastCountsRefreshRef = useRef<number>(Date.now());
  useEffect(() => {
    const onVisibility = () => {
      if (document.visibilityState !== 'visible') return;
      if (Date.now() - lastCountsRefreshRef.current < 5 * 60 * 1000) return;
      lastCountsRefreshRef.current = Date.now();
      void fetchDeltaCloudLikeCounts()
        .then((counts) => setDeltaLikeCounts(counts))
        .catch(() => undefined);
      void fetchDeltaViewCounts()
        .then((counts) => setDeltaViewCounts(counts))
        .catch(() => undefined);
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, []);

  useEffect(() => {
    if (!authReady || !user || !isSuperAdmin) return;
    let cancelled = false;
    void ensureInitialViewsReset()
      .then(async (res) => {
        if (cancelled || !res.performed) return;
        await refreshCatalog();
        if (!cancelled) {
          setViewsResetEpoch((prev) => prev + 1);
        }
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [authReady, isSuperAdmin, refreshCatalog, user]);

  const notifPrefs = effectiveNotificationPreferences;

  const isNotificationVisible = useCallback(
    (n: NotificationItem): boolean => {
      // Manual Admin announcements are never disabled by content release preference toggles
      if (n.type === 'announcement') return true;
      if (!effectiveNotificationsEnabled) return false;
      switch (n.type) {
        case 'new_movie':
          return notifPrefs.newMovies;
        case 'new_series':
          return notifPrefs.newSeries;
        case 'new_season':
          return notifPrefs.newSeasons;
        case 'new_episode':
          return notifPrefs.newEpisodes;
        case 'new_video':
          return notifPrefs.newVideos;
        case 'news':
          return notifPrefs.newNews;
        default:
          return true;
      }
    },
    [effectiveNotificationsEnabled, notifPrefs]
  );

  const isNotifVisibleRef = useRef(isNotificationVisible);
  isNotifVisibleRef.current = isNotificationVisible;
  const notifInitializedRef = useRef(false);
  const seenNotifIdsRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    const unsub = subscribePublishedNotifications((items) => {
      if (!notifInitializedRef.current) {
        items.forEach((n) => seenNotifIdsRef.current.add(n.id));
        notifInitializedRef.current = true;
      } else {
        items.forEach((n) => {
          if (!seenNotifIdsRef.current.has(n.id)) {
            seenNotifIdsRef.current.add(n.id);
            if (
              isNotifVisibleRef.current(n) &&
              typeof window !== 'undefined' &&
              'Notification' in window &&
              window.Notification.permission === 'granted'
            ) {
              try {
                new window.Notification(n.title, {
                  body: n.message,
                  icon: n.imageUrl || undefined,
                });
              } catch {
                // Ignore browser notification errors in restricted environments
              }
            }
          }
        });
      }
      setNotifications(items);
    });
    return unsub;
  }, []);

  const refreshHistory = useCallback(async () => {
    if (!user) {
      setWatchHistory([]);
      return;
    }
    const items = await fetchWatchHistory(user.uid).catch(() => []);
    setWatchHistory(items);
  }, [user]);

  useEffect(() => {
    if (!user) {
      setMyList([]);
      setWatchHistory([]);
      setReadNotificationIds(new Set());
      setDeletedNotificationIds(new Set());
      if (!deltaSessionToken) {
        setLikedIds(new Set());
        return;
      }
      let active = true;
      setLikedIds(new Set());
      void Promise.all([
        fetchDeltaMyList(deltaSessionToken).catch(() => []),
        fetchDeltaCloudLikedKeys(deltaSessionToken).catch(() => new Set<string>()),
        fetchDeltaNotificationState(deltaSessionToken).catch(() => null),
      ]).then(([ml, lk, notifState]) => {
        if (!active) return;
        setMyList(ml);
        setLikedIds(lk);
        if (notifState) {
          setReadNotificationIds(new Set(notifState.readIds));
          setDeletedNotificationIds(new Set(notifState.deletedIds));
        }
      });
      return () => {
        active = false;
      };
    }
    let active = true;
    setLikedIds(new Set());
    Promise.all([
      fetchMyList(user.uid).catch(() => []),
      fetchWatchHistory(user.uid).catch(() => []),
      fetchUserLikedIds(user.uid).catch(() => new Set<string>()),
      fetchReadNotificationIds(user.uid).catch(() => new Set<string>()),
      fetchDeletedNotificationIds(user.uid).catch(() => new Set<string>()),
    ]).then(([ml, wh, lk, rd, dl]) => {
      if (!active) return;
      setMyList(ml);
      setWatchHistory(wh);
      setLikedIds(lk);
      setReadNotificationIds(rd);
      setDeletedNotificationIds(dl);
    });
    const unsubMyList = subscribeMyList(user.uid, (items) => {
      if (!active) return;
      setMyList(items);
    });
    const unsubDeletions = subscribeDeletedNotificationIds(user.uid, (ids) => {
      if (!active) return;
      setDeletedNotificationIds(ids);
    });
    return () => {
      active = false;
      unsubMyList();
      unsubDeletions();
    };
  }, [user, deltaSessionToken, effectiveLikeOwnerId]);

  // Track real page views on route transitions for signed-in verified users
  const isFirstRouteRef = useRef(true);
  useEffect(() => {
    if (isFirstRouteRef.current) {
      isFirstRouteRef.current = false;
      return;
    }
    if (user) {
      void recordPageView();
    } else if (deltaSessionToken && isCloudSessionReady) {
      void recordDeltaPageView(deltaSessionToken);
    }
  }, [deltaSessionToken, isCloudSessionReady, route, user]);

  const handleToggleList = useCallback(
    async (item: Omit<MyListItem, 'id' | 'userId' | 'addedAt'>) => {
      if (!isCloudSessionReady) {
        setAuthModalOpen(true);
        return;
      }
      const key = `${item.contentType}_${item.contentId}`;
      const exists = myList.some((i) => `${i.contentType}_${i.contentId}` === key);
      if (!user && deltaSessionToken) {
        const ownerId = effectiveLikeOwnerId || 'delta_user';
        try {
          if (exists) {
            setMyList((prev) => prev.filter((i) => `${i.contentType}_${i.contentId}` !== key));
            await removeDeltaMyListItem(deltaSessionToken, item.contentType, item.contentId);
            notify(`Removed "${item.title}" from ${t('nav.myList')}.`);
          } else {
            const optimistic: MyListItem = { ...item, id: key, userId: ownerId, addedAt: null };
            setMyList((prev) => [optimistic, ...prev.filter((i) => `${i.contentType}_${i.contentId}` !== key)]);
            const saved = await addDeltaMyListItem(deltaSessionToken, item);
            setMyList((prev) => [saved, ...prev.filter((i) => `${i.contentType}_${i.contentId}` !== key)]);
            notify(`Saved "${item.title}" to ${t('nav.myList')}.`);
          }
        } catch (err) {
          notify(err instanceof Error ? err.message : t('error.generic'));
          const fresh = await fetchDeltaMyList(deltaSessionToken).catch(() => []);
          setMyList(fresh);
        }
        return;
      }
      if (!user) {
        setAuthModalOpen(true);
        return;
      }
      try {
        if (exists) {
          setMyList((prev) => prev.filter((i) => `${i.contentType}_${i.contentId}` !== key));
          await removeFromMyList(item.contentType, item.contentId);
          notify(`Removed "${item.title}" from ${t('nav.myList')}.`);
        } else {
          const optimistic: MyListItem = { ...item, id: key, userId: user.uid, addedAt: null };
          setMyList((prev) => [optimistic, ...prev.filter((i) => `${i.contentType}_${i.contentId}` !== key)]);
          await addToMyList(item);
          notify(`Saved "${item.title}" to ${t('nav.myList')}.`);
        }
      } catch (err) {
        notify(err instanceof Error ? err.message : t('error.generic'));
        const fresh = await fetchMyList(user.uid).catch(() => []);
        setMyList(fresh);
      }
    },
    [deltaSessionToken, effectiveLikeOwnerId, isCloudSessionReady, myList, notify, t, user]
  );

  const handleRemoveFromList = useCallback(
    async (contentType: 'movie' | 'series' | 'video', contentId: string, title?: string): Promise<void> => {
      if (!isCloudSessionReady) return;
      const key = `${contentType}_${contentId}`;
      setMyList((prev) => prev.filter((i) => `${i.contentType}_${i.contentId}` !== key));
      if (!user && deltaSessionToken) {
        try {
          await removeDeltaMyListItem(deltaSessionToken, contentType, contentId);
          notify(title ? `Removed "${title}" from ${t('nav.myList')}.` : `Removed from ${t('nav.myList')}.`);
        } catch (err) {
          notify(err instanceof Error ? err.message : t('error.generic'));
          const fresh = await fetchDeltaMyList(deltaSessionToken).catch(() => []);
          setMyList(fresh);
        }
        return;
      }
      if (!user) return;
      try {
        await removeFromMyList(contentType, contentId);
        notify(title ? `Removed "${title}" from ${t('nav.myList')}.` : `Removed from ${t('nav.myList')}.`);
      } catch (err) {
        notify(err instanceof Error ? err.message : t('error.generic'));
        const fresh = await fetchMyList(user.uid).catch(() => []);
        setMyList(fresh);
      }
    },
    [deltaSessionToken, isCloudSessionReady, notify, t, user]
  );

  const handleLikeChanged = useCallback((likeKey: string, liked: boolean) => {
    setLikedIds((prev) => {
      const next = new Set(prev);
      if (liked) next.add(likeKey);
      else next.delete(likeKey);
      return next;
    });
  }, []);

  const handleDeltaLikeCountChanged = useCallback((countKey: string, totalDeltaLikes: number) => {
    setDeltaLikeCounts((prev) => ({
      ...prev,
      [countKey]: Math.max(0, totalDeltaLikes),
    }));
  }, []);

  const handleDeltaViewCountChanged = useCallback((countKey: string, totalDeltaViews: number) => {
    setDeltaViewCounts((prev) => ({
      ...prev,
      [countKey]: Math.max(0, totalDeltaViews),
    }));
  }, []);

  const handleContentViewed = useCallback(
    (
      contentType: TrackedContentViewType,
      contentId: string,
      viewsCount: number,
      uniqueViewsCount?: number
    ) => {
      const patch = <T extends { id: string; viewsCount: number; uniqueViewsCount?: number }>(
        list: T[]
      ): T[] =>
        list.map((item) =>
          item.id === contentId
            ? {
                ...item,
                viewsCount,
                ...(uniqueViewsCount !== undefined ? { uniqueViewsCount } : {}),
              }
            : item
        );
      if (contentType === 'movie') setMovies(patch);
      else if (contentType === 'series') setSeries(patch);
      else if (contentType === 'video') setVideos(patch);
      else if (contentType === 'news') setNews(patch);
    },
    []
  );

  const handleMarkedRead = useCallback(
    (ids: string[]) => {
      if (ids.length === 0) return;
      setReadNotificationIds((prev) => {
        const next = new Set(prev);
        ids.forEach((id) => next.add(id));
        return next;
      });
      if (user) {
        void Promise.all(ids.map((id) => markNotificationRead(id)));
      }
      if (deltaSessionToken) {
        void markDeltaNotificationsRead(deltaSessionToken, ids).catch(() => undefined);
      }
    },
    [deltaSessionToken, user]
  );

  const handleDeleteNotification = useCallback(
    async (notificationId: string): Promise<boolean> => {
      if (!isCloudSessionReady) {
        setAuthModalOpen(true);
        return false;
      }
      setDeletedNotificationIds((prev) => {
        const next = new Set(prev);
        next.add(notificationId);
        return next;
      });
      try {
        if (user) {
          await markNotificationDeleted(notificationId);
        }
        if (deltaSessionToken) {
          await deleteDeltaNotification(deltaSessionToken, notificationId);
        }
        return true;
      } catch (err) {
        setDeletedNotificationIds((prev) => {
          const next = new Set(prev);
          next.delete(notificationId);
          return next;
        });
        notify(err instanceof Error ? err.message : t('error.generic'));
        return false;
      }
    },
    [deltaSessionToken, isCloudSessionReady, notify, t, user]
  );

  const handleRestoreNotification = useCallback(
    async (notificationId: string): Promise<boolean> => {
      if (!isCloudSessionReady) return false;
      setDeletedNotificationIds((prev) => {
        const next = new Set(prev);
        next.delete(notificationId);
        return next;
      });
      try {
        if (user) {
          await restoreDeletedNotification(notificationId);
        }
        if (deltaSessionToken) {
          await restoreDeltaNotification(deltaSessionToken, notificationId);
        }
        return true;
      } catch (err) {
        setDeletedNotificationIds((prev) => {
          const next = new Set(prev);
          next.add(notificationId);
          return next;
        });
        notify(err instanceof Error ? err.message : t('error.generic'));
        return false;
      }
    },
    [deltaSessionToken, isCloudSessionReady, notify, t, user]
  );

  const handleClearAllNotifications = useCallback(
    async (ids: string[]): Promise<boolean> => {
      if (!isCloudSessionReady) {
        setAuthModalOpen(true);
        return false;
      }
      if (ids.length === 0) return true;
      const previous = new Set(deletedNotificationIds);
      setDeletedNotificationIds((prev) => {
        const next = new Set(prev);
        ids.forEach((id) => next.add(id));
        return next;
      });
      try {
        if (user) {
          await markNotificationsDeletedBatch(ids);
        }
        if (deltaSessionToken) {
          await clearAllDeltaNotifications(deltaSessionToken, ids);
        }
        notify('All notifications cleared.');
        return true;
      } catch (err) {
        setDeletedNotificationIds(previous);
        notify(err instanceof Error ? err.message : t('error.generic'));
        return false;
      }
    },
    [deletedNotificationIds, deltaSessionToken, isCloudSessionReady, notify, t, user]
  );

  const handleSeedFromHome = useCallback(async () => {
    if (!isContentAdmin) return;
    setSeeding(true);
    try {
      const res = await seedStarterCatalog();
      notify(res.skipped ? 'Starter catalog is already initialized.' : `Starter catalog ready (${res.created} items).`);
      await refreshCatalog();
    } catch (err) {
      notify(err instanceof Error ? err.message : t('error.generic'));
    } finally {
      setSeeding(false);
    }
  }, [isContentAdmin, notify, refreshCatalog, t]);

  const visibleNotifications = useMemo(
    () =>
      notifications.filter(
        (n) =>
          isNotificationVisible(n) &&
          !(isCloudSessionReady && deletedNotificationIds.has(n.id))
      ),
    [deletedNotificationIds, isCloudSessionReady, isNotificationVisible, notifications]
  );

  const unreadCount = useMemo(
    () =>
      isCloudSessionReady
        ? visibleNotifications.filter((n) => !readNotificationIds.has(n.id)).length
        : 0,
    [isCloudSessionReady, readNotificationIds, visibleNotifications]
  );

  const showDeltaRetryBanner =
    isDeltaEnv &&
    !deltaBannerDismissed &&
    (deltaAuthState === 'cancelled' ||
      deltaAuthState === 'unverified' ||
      deltaAuthState === 'error');

  const deltaBannerEl = showDeltaRetryBanner ? (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-20 md:bottom-6 start-4 end-4 sm:start-6 sm:end-auto sm:max-w-md z-[65] flex items-start gap-3 px-4 py-3 rounded-xl bg-[#181818] text-white border border-[#FF7A00]/60 shadow-2xl text-xs"
    >
      <div className="flex-1 min-w-0">
        <p className="font-semibold text-[#FF7A00]">
          {deltaAuthState === 'unverified'
            ? 'Delta verification pending'
            : deltaAuthState === 'cancelled'
              ? 'Delta sign-in cancelled'
              : 'Delta sign-in unavailable'}
        </p>
        <p className="mt-0.5 text-white/80 leading-relaxed">
          {deltaAuthError || 'Unable to verify your Delta Account right now.'}
        </p>
      </div>
      <div className="flex items-center gap-1.5 shrink-0">
        <button
          type="button"
          onClick={() => {
            setDeltaBannerDismissed(false);
            void startDeltaAuth();
          }}
          className="px-2.5 py-1.5 rounded-lg bg-[#FF7A00] hover:bg-[#E56D00] text-white font-semibold"
        >
          Retry
        </button>
        <button
          type="button"
          onClick={() => setDeltaBannerDismissed(true)}
          className="p-1 text-white/60 hover:text-white"
          aria-label="Dismiss"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  ) : null;

  const toastEl = toast ? (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-20 md:bottom-6 end-4 sm:end-6 z-[70] max-w-sm flex items-center gap-2.5 px-4 py-3 rounded-xl bg-[#081F16] dark:bg-[#202020] text-white border border-[#FF7A00]/50 shadow-2xl text-xs font-medium"
    >
      <CheckCircle2 className="w-4 h-4 text-[#FF7A00] shrink-0" />
      <span className="flex-1">{toast}</span>
      <button type="button" onClick={() => setToast(null)} className="p-0.5 opacity-70 hover:opacity-100" aria-label="Dismiss">
        <X className="w-3.5 h-3.5" />
      </button>
    </div>
  ) : null;

  if (splashVisible) {
    return (
      <div className="min-h-[100dvh] bg-[#080808] text-white flex flex-col justify-between px-6 pt-[max(1.5rem,env(safe-area-inset-top))] pb-[max(1.75rem,calc(env(safe-area-inset-bottom)+1.25rem))]">
        <div className="h-6 shrink-0" aria-hidden="true" />

        <div className="flex flex-col items-center justify-center gap-6 my-auto">
          <BrandLogo variant="splash" />

          <div
            dir="ltr"
            role="progressbar"
            aria-label="Loading dFlix+"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.round(displayProgress)}
            className="w-52 sm:w-64 h-1.5 rounded-full bg-[#222222] overflow-hidden"
          >
            <div
              className="h-full rounded-full bg-[#FF7A00]"
              style={{ width: `${displayProgress}%` }}
            />
          </div>

          {startupError && (
            <div className="flex flex-col items-center gap-3 text-center max-w-xs mt-1">
              <p className="text-xs sm:text-sm text-white/75">{startupError}</p>
              <button
                type="button"
                onClick={() => setStartupAttempt((prev) => prev + 1)}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#FF7A00] hover:bg-[#e56d00] text-white text-xs sm:text-sm font-semibold transition"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Retry
              </button>
            </div>
          )}
        </div>

        <p className="font-display text-sm sm:text-base font-medium tracking-[0.04em] text-white/90 text-center select-none shrink-0">
          Entertainment Without Limits
        </p>
      </div>
    );
  }

  if (route.page === 'admin') {
    return (
      <>
        <AdminPage
          section={route.section}
          viewsResetEpoch={viewsResetEpoch}
          onNavigate={navigate}
          onCatalogChanged={refreshCatalog}
          onOpenAuth={() => setAuthModalOpen(true)}
          onNotify={notify}
        />
        <AuthModal open={authModalOpen} onClose={() => setAuthModalOpen(false)} />
        {toastEl}
      </>
    );
  }

  return (
    <>
      <Layout
        route={route}
        onNavigate={navigate}
        unreadCount={unreadCount}
        onOpenAuth={() => setAuthModalOpen(true)}
      >
        {route.page === 'home' && (
          <HomePage
            banners={banners}
            movies={movies}
            series={series}
            videos={videos}
            news={news}
            watchHistory={watchHistory}
            myList={myList}
            deltaViewCounts={deltaViewCounts}
            deltaLikeCounts={deltaLikeCounts}
            rewardedAdConfig={rewardedAdConfig}
            loading={catalogLoading}
            seeding={seeding}
            onSeedCatalog={() => void handleSeedFromHome()}
            onToggleList={(item) => void handleToggleList(item)}
            onNavigate={navigate}
            onOpenAuth={() => setAuthModalOpen(true)}
          />
        )}

        {route.page === 'movies' && (
          <MoviesPage
            movies={movies}
            categories={categories}
            genres={genres}
            myList={myList}
            deltaViewCounts={deltaViewCounts}
            deltaLikeCounts={deltaLikeCounts}
            loading={catalogLoading}
            onToggleList={(item) => void handleToggleList(item)}
            onNavigate={navigate}
          />
        )}

        {route.page === 'movie-detail' && (
          <MovieDetailPage
            movieId={route.id}
            autoplay={route.autoplay}
            viewsResetEpoch={viewsResetEpoch}
            allMovies={movies}
            myList={myList}
            watchHistory={watchHistory}
            likedIds={likedIds}
            deltaLikeCounts={deltaLikeCounts}
            deltaViewCounts={deltaViewCounts}
            onLikeChanged={handleLikeChanged}
            onDeltaLikeCountChanged={handleDeltaLikeCountChanged}
            onDeltaViewCountChanged={handleDeltaViewCountChanged}
            onToggleList={(item) => void handleToggleList(item)}
            onRefreshHistory={() => void refreshHistory()}
            onNavigate={navigate}
            onRequireAuth={() => setAuthModalOpen(true)}
            onNotify={notify}
            onContentViewed={handleContentViewed}
          />
        )}

        {route.page === 'series' && (
          <SeriesPage
            series={series}
            genres={genres}
            myList={myList}
            loading={catalogLoading}
            onToggleList={(item) => void handleToggleList(item)}
            onNavigate={navigate}
          />
        )}

        {route.page === 'series-detail' && (
          <SeriesDetailPage
            seriesId={route.id}
            initialSeasonId={route.seasonId}
            initialEpisodeId={route.episodeId}
            autoplay={route.autoplay}
            viewsResetEpoch={viewsResetEpoch}
            allSeries={series}
            myList={myList}
            watchHistory={watchHistory}
            likedIds={likedIds}
            deltaLikeCounts={deltaLikeCounts}
            deltaViewCounts={deltaViewCounts}
            onLikeChanged={handleLikeChanged}
            onDeltaLikeCountChanged={handleDeltaLikeCountChanged}
            onDeltaViewCountChanged={handleDeltaViewCountChanged}
            onToggleList={(item) => void handleToggleList(item)}
            onRefreshHistory={() => void refreshHistory()}
            onNavigate={navigate}
            onRequireAuth={() => setAuthModalOpen(true)}
            onNotify={notify}
            onContentViewed={handleContentViewed}
          />
        )}

        {route.page === 'videos' && (
          <VideosPage
            videos={videos}
            categories={categories}
            deltaViewCounts={deltaViewCounts}
            deltaLikeCounts={deltaLikeCounts}
            loading={catalogLoading}
            onNavigate={navigate}
          />
        )}

        {route.page === 'video-detail' && (
          <VideoDetailPage
            videoId={route.id}
            autoplay={route.autoplay}
            viewsResetEpoch={viewsResetEpoch}
            allVideos={videos}
            myList={myList}
            watchHistory={watchHistory}
            likedIds={likedIds}
            deltaLikeCounts={deltaLikeCounts}
            deltaViewCounts={deltaViewCounts}
            onLikeChanged={handleLikeChanged}
            onDeltaLikeCountChanged={handleDeltaLikeCountChanged}
            onDeltaViewCountChanged={handleDeltaViewCountChanged}
            onToggleList={(item) => void handleToggleList(item)}
            onRefreshHistory={() => void refreshHistory()}
            onNavigate={navigate}
            onRequireAuth={() => setAuthModalOpen(true)}
            onNotify={notify}
            onContentViewed={handleContentViewed}
          />
        )}

        {route.page === 'news' && (
          <NewsPage
            articles={news}
            categories={categories}
            deltaViewCounts={deltaViewCounts}
            loading={catalogLoading}
            onNavigate={navigate}
          />
        )}

        {route.page === 'news-detail' && (
          <NewsDetailPage
            articleId={route.id}
            viewsResetEpoch={viewsResetEpoch}
            allArticles={news}
            likedIds={likedIds}
            deltaLikeCounts={deltaLikeCounts}
            deltaViewCounts={deltaViewCounts}
            onLikeChanged={handleLikeChanged}
            onDeltaLikeCountChanged={handleDeltaLikeCountChanged}
            onDeltaViewCountChanged={handleDeltaViewCountChanged}
            onNavigate={navigate}
            onRequireAuth={() => setAuthModalOpen(true)}
            onNotify={notify}
            onContentViewed={handleContentViewed}
          />
        )}

        {route.page === 'search' && (
          <SearchPage
            initialQuery={route.query}
            movies={movies}
            series={series}
            videos={videos}
            news={news}
            genres={genres}
            onNavigate={navigate}
          />
        )}

        {route.page === 'my-list' && (
          <MyListPage
            myList={myList}
            watchHistory={watchHistory}
            onRemoveItem={(ct, id, title) => handleRemoveFromList(ct, id, title)}
            onRefreshHistory={() => void refreshHistory()}
            onNavigate={navigate}
            onOpenAuth={() => setAuthModalOpen(true)}
          />
        )}

        {route.page === 'notifications' && (
          <NotificationsPage
            notifications={visibleNotifications}
            readIds={readNotificationIds}
            onMarkedRead={handleMarkedRead}
            onDeleteNotification={handleDeleteNotification}
            onRestoreNotification={handleRestoreNotification}
            onClearAllNotifications={handleClearAllNotifications}
            onOpenAuth={() => setAuthModalOpen(true)}
            onNavigate={navigate}
          />
        )}

        {route.page === 'vip' && (
          <VipPage plans={vipPlans} onOpenAuth={() => setAuthModalOpen(true)} />
        )}

        {route.page === 'settings' && (
          <SettingsPage
            initialTab={route.tab}
            onRefreshHistory={() => void refreshHistory()}
            onNavigate={navigate}
            onOpenAuth={() => setAuthModalOpen(true)}
            onNotify={notify}
          />
        )}
      </Layout>

      <AuthModal open={authModalOpen} onClose={() => setAuthModalOpen(false)} />
      {deltaBannerEl}
      {toastEl}
    </>
  );
};

export default function App() {
  return (
    <ErrorBoundary>
      <ThemeProvider>
        <I18nProvider>
          <AuthProvider>
            <AppShell />
          </AuthProvider>
        </I18nProvider>
      </ThemeProvider>
    </ErrorBoundary>
  );
}
