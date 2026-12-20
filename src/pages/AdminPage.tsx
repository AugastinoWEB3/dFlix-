import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  BarChart3,
  Bell,
  Crown,
  Database,
  Edit3,
  ExternalLink,
  Eye,
  EyeOff,
  Film,
  FolderTree,
  Image as ImageIcon,
  LayoutDashboard,
  Menu,
  MessageSquare,
  Newspaper,
  Plus,
  RefreshCw,
  Search,
  Settings,
  Shield,
  Tag,
  Trash2,
  Tv,
  Video,
  X,
} from 'lucide-react';
import { BrandLogo } from '../components/BrandLogo';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { MediaImage } from '../components/MediaImage';
import { MediaUploadField } from '../components/MediaUploadField';
import { RichTextEditor } from '../components/RichTextEditor';
import { AdminAnalytics } from '../components/admin/AdminAnalytics';
import { AdminSeriesManager } from '../components/admin/AdminSeriesManager';
import {
  AdminRolesPanel,
  CommentsModerationPanel,
  DeltaUsersAdminPanel,
  HeroBannersPanel,
  NotificationsPanel,
  SystemSettingsPanel,
  TaxonomyPanel,
  VipAdminPanel,
} from '../components/admin/AdminSystemPanels';
import {
  buildNotificationDescription,
  createMovie,
  createNewsArticle,
  createVideo,
  deleteMovie,
  deleteNewsArticle,
  deleteVideo,
  fetchAdmins,
  fetchAllCommentsForAdmin,
  fetchAllEpisodesGroup,
  fetchAllSeasonsGroup,
  fetchAllUsers,
  fetchAnalyticsSearchLogs,
  fetchAnalyticsSessions,
  fetchCategories,
  fetchContentViewsForAdmin,
  fetchGenres,
  fetchHeroBanners,
  fetchMovies,
  fetchNews,
  fetchNotifications,
  fetchSeriesList,
  fetchSystemConfig,
  fetchVideos,
  fetchVipPlans,
  publishAutoContentNotification,
  updateMovie,
  updateNewsArticle,
  updateVideo,
  waitForPendingViewsReset,
} from '../services/firestoreService';
import { seedStarterCatalog } from '../services/seedService';
import {
  fetchDeltaAnalyticsForAdmin,
  fetchDeltaCloudLikeCounts,
  fetchDeltaViewCounts,
} from '../services/deltaAuthService';
import {
  estimateReadTime,
  formatCompactNumber,
  formatSubtitleEntry,
  getTodayKeys,
  parseSubtitleTracks,
} from '../lib/sanitize';
import { useAuth } from '../context/AuthContext';
import { useI18n } from '../i18n/i18nContext';
import type {
  AdminRecord,
  AdminSection,
  AnalyticsSearchLog,
  AnalyticsSession,
  AppRoute,
  CategoryItem,
  CommentItem,
  ContentStatus,
  ContentViewRecord,
  DeltaAnalyticsPayload,
  Episode,
  GenreItem,
  HeroBanner,
  Movie,
  NewsArticle,
  NotificationItem,
  Season,
  Series,
  SystemConfig,
  UserProfile,
  VideoItem,
  VipPlan,
} from '../types';

interface AdminPageProps {
  section?: AdminSection;
  viewsResetEpoch?: number;
  onNavigate: (route: AppRoute) => void;
  onCatalogChanged: () => Promise<void>;
  onOpenAuth: () => void;
  onNotify: (msg: string) => void;
}

const PAGE_SIZE = 12;
const inputCls =
  'w-full rounded-lg border border-[#DDE4E0] dark:border-[#2A2A2A] bg-[#FFFFFF] dark:bg-[#0B0B0B] px-3 py-2 text-sm text-[#081F16] dark:text-white focus:border-[#FF7A00] focus:outline-none';

export const AdminPage: React.FC<AdminPageProps> = ({
  section = 'overview',
  viewsResetEpoch = 0,
  onNavigate,
  onCatalogChanged,
  onOpenAuth,
  onNotify,
}) => {
  const {
    user,
    deltaUser,
    isDeltaEnv,
    adminRole,
    isSuperAdmin,
    isContentAdmin,
    isAnalyticsAdmin,
    canQueryAdminFirestore,
    canAccessAdminStudio,
    getAdminBearerToken,
    effectiveDisplayName,
  } = useAuth();
  const hasAdminIdentity = Boolean(user || deltaUser);
  const { t, formatNumber } = useI18n();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [seeding, setSeeding] = useState(false);

  // Admin datasets (fetched with includeAllForAdmin = true)
  const [movies, setMovies] = useState<Movie[]>([]);
  const [seriesList, setSeriesList] = useState<Series[]>([]);
  const [seasons, setSeasons] = useState<Season[]>([]);
  const [episodes, setEpisodes] = useState<Episode[]>([]);
  const [videos, setVideos] = useState<VideoItem[]>([]);
  const [news, setNews] = useState<NewsArticle[]>([]);
  const [banners, setBanners] = useState<HeroBanner[]>([]);
  const [categories, setCategories] = useState<CategoryItem[]>([]);
  const [genres, setGenres] = useState<GenreItem[]>([]);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [comments, setComments] = useState<CommentItem[]>([]);
  const [sessions, setSessions] = useState<AnalyticsSession[]>([]);
  const [searchLogs, setSearchLogs] = useState<AnalyticsSearchLog[]>([]);
  const [contentViews, setContentViews] = useState<ContentViewRecord[]>([]);
  const [deltaAnalytics, setDeltaAnalytics] = useState<DeltaAnalyticsPayload | null>(null);
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [admins, setAdmins] = useState<AdminRecord[]>([]);
  const [vipPlans, setVipPlans] = useState<VipPlan[]>([]);
  const [config, setConfig] = useState<SystemConfig | null>(null);
  const [deltaLikeCounts, setDeltaLikeCounts] = useState<Record<string, number>>({});
  const [deltaViewCounts, setDeltaViewCounts] = useState<Record<string, number>>({});

  // Table search/filter/pagination
  const [searchText, setSearchText] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | ContentStatus>('all');
  const [page, setPage] = useState(1);

  // Modals
  const [movieModal, setMovieModal] = useState<{ open: boolean; editing: Movie | null }>({ open: false, editing: null });
  const [videoModal, setVideoModal] = useState<{ open: boolean; editing: VideoItem | null }>({ open: false, editing: null });
  const [newsModal, setNewsModal] = useState<{ open: boolean; editing: NewsArticle | null }>({ open: false, editing: null });
  const [confirmDelete, setConfirmDelete] = useState<{ title: string; action: () => Promise<void> } | null>(null);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');

  // Movie form
  const [mTitle, setMTitle] = useState('');
  const [mDesc, setMDesc] = useState('');
  const [mPoster, setMPoster] = useState('');
  const [mBackdrop, setMBackdrop] = useState('');
  const [mYear, setMYear] = useState(new Date().getFullYear());
  const [mGenre, setMGenre] = useState('');
  const [mCategory, setMCategory] = useState('');
  const [mDuration, setMDuration] = useState('1h 45m');
  const [mRating, setMRating] = useState('PG-13');
  const [mCast, setMCast] = useState('');
  const [mDirector, setMDirector] = useState('');
  const [mLanguage, setMLanguage] = useState('English');
  const [mTrailer, setMTrailer] = useState('');
  const [mVideo, setMVideo] = useState('');
  const [mSubs, setMSubs] = useState<string[]>([]);
  const [subLang, setSubLang] = useState('en');
  const [subLabel, setSubLabel] = useState('English');
  const [subUrl, setSubUrl] = useState('');
  const [mTrending, setMTrending] = useState(false);
  const [mPopular, setMPopular] = useState(false);
  const [mVip, setMVip] = useState(false);
  const [mStatus, setMStatus] = useState<ContentStatus>('published');

  // Video form
  const [vTitle, setVTitle] = useState('');
  const [vDesc, setVDesc] = useState('');
  const [vThumb, setVThumb] = useState('');
  const [vCat, setVCat] = useState('Entertainment');
  const [vGenre, setVGenre] = useState('');
  const [vDuration, setVDuration] = useState('12m');
  const [vDate, setVDate] = useState(new Date().toISOString().slice(0, 10));
  const [vUrl, setVUrl] = useState('');
  const [vCreator, setVCreator] = useState('');
  const [vRating, setVRating] = useState('PG');
  const [vSubs, setVSubs] = useState<string[]>([]);
  const [vTrending, setVTrending] = useState(false);
  const [vVip, setVVip] = useState(false);
  const [vStatus, setVStatus] = useState<ContentStatus>('published');

  // News form
  const [nHeadline, setNHeadline] = useState('');
  const [nSummary, setNSummary] = useState('');
  const [nCover, setNCover] = useState('');
  const [nGallery, setNGallery] = useState<string[]>([]);
  const [nAuthor, setNAuthor] = useState('');
  const [nCat, setNCat] = useState('Entertainment');
  const [nDate, setNDate] = useState(new Date().toISOString().slice(0, 10));
  const [nHtml, setNHtml] = useState('');
  const [nTags, setNTags] = useState('');
  const [nFeatured, setNFeatured] = useState(false);
  const [nTrending, setNTrending] = useState(false);
  const [nStatus, setNStatus] = useState<ContentStatus>('published');

  useEffect(() => {
    setSearchText('');
    setStatusFilter('all');
    setPage(1);
    setDrawerOpen(false);
  }, [section]);

  const loadAdminData = useCallback(async () => {
    if (!canAccessAdminStudio) return;
    setLoading(true);
    try {
      await waitForPendingViewsReset();
      const canQueryProtectedFirestore = canQueryAdminFirestore;
      const adminToken = await getAdminBearerToken().catch(() => null);
      const deltaAnalyticsPromise = fetchDeltaAnalyticsForAdmin(adminToken);
      const [
        mv,
        sr,
        sn,
        ep,
        vd,
        nw,
        hb,
        ct,
        gn,
        nt,
        ss,
        sl,
        cv,
        vp,
        cf,
        deltaCounts,
        deltaViews,
      ] = await Promise.all([
        fetchMovies(canQueryProtectedFirestore).catch(() => []),
        fetchSeriesList(canQueryProtectedFirestore).catch(() => []),
        fetchAllSeasonsGroup(canQueryProtectedFirestore).catch(() => []),
        fetchAllEpisodesGroup(canQueryProtectedFirestore).catch(() => []),
        fetchVideos(canQueryProtectedFirestore).catch(() => []),
        fetchNews(canQueryProtectedFirestore).catch(() => []),
        fetchHeroBanners(canQueryProtectedFirestore).catch(() => []),
        fetchCategories(canQueryProtectedFirestore).catch(() => []),
        fetchGenres(canQueryProtectedFirestore).catch(() => []),
        fetchNotifications(canQueryProtectedFirestore).catch(() => []),
        canQueryProtectedFirestore ? fetchAnalyticsSessions().catch(() => []) : Promise.resolve([]),
        canQueryProtectedFirestore ? fetchAnalyticsSearchLogs().catch(() => []) : Promise.resolve([]),
        canQueryProtectedFirestore ? fetchContentViewsForAdmin().catch(() => []) : Promise.resolve([]),
        fetchVipPlans(canQueryProtectedFirestore).catch(() => []),
        fetchSystemConfig().catch(() => null),
        fetchDeltaCloudLikeCounts().catch(() => ({} as Record<string, number>)),
        fetchDeltaViewCounts().catch(() => ({} as Record<string, number>)),
      ]);
      setDeltaLikeCounts(deltaCounts);
      setDeltaViewCounts(deltaViews);
      setMovies(
        mv.map((m) => ({
          ...m,
          viewsCount: (m.viewsCount || 0) + (deltaViews[`movie_${m.id}`] || 0),
          likesCount: (m.likesCount || 0) + (deltaCounts[`movie_${m.id}`] || 0),
        }))
      );
      setSeriesList(
        sr.map((s) => ({
          ...s,
          viewsCount: (s.viewsCount || 0) + (deltaViews[`series_${s.id}`] || 0),
          likesCount: (s.likesCount || 0) + (deltaCounts[`series_${s.id}`] || 0),
        }))
      );
      setSeasons(sn);
      setEpisodes(
        ep.map((e) => ({
          ...e,
          viewsCount: (e.viewsCount || 0) + (deltaViews[`episode_${e.id}`] || 0),
          likesCount: (e.likesCount || 0) + (deltaCounts[`episode_${e.id}`] || 0),
        }))
      );
      setVideos(
        vd.map((v) => ({
          ...v,
          viewsCount: (v.viewsCount || 0) + (deltaViews[`video_${v.id}`] || 0),
          likesCount: (v.likesCount || 0) + (deltaCounts[`video_${v.id}`] || 0),
        }))
      );
      setNews(
        nw.map((n) => ({
          ...n,
          viewsCount: (n.viewsCount || 0) + (deltaViews[`news_${n.id}`] || 0),
          likesCount: (n.likesCount || 0) + (deltaCounts[`news_${n.id}`] || 0),
        }))
      );
      setBanners(hb);
      setCategories(ct);
      setGenres(gn);
      setNotifications(nt);
      setSessions(ss);
      setSearchLogs(sl);
      setContentViews(cv);
      setVipPlans(vp);
      setConfig(cf);
      const da = await deltaAnalyticsPromise.catch(() => null);
      setDeltaAnalytics(da);

      if (canQueryProtectedFirestore && isContentAdmin) {
        const cm = await fetchAllCommentsForAdmin().catch(() => []);
        setComments(cm);
      }
      if (canQueryProtectedFirestore && isSuperAdmin) {
        const [us, ad] = await Promise.all([
          fetchAllUsers().catch(() => []),
          fetchAdmins().catch(() => []),
        ]);
        setUsers(us);
        setAdmins(ad);
      } else if (canQueryProtectedFirestore) {
        const us = await fetchAllUsers().catch(() => []);
        setUsers(us);
      }
    } finally {
      setLoading(false);
    }
  }, [canAccessAdminStudio, canQueryAdminFirestore, getAdminBearerToken, isContentAdmin, isSuperAdmin]);

  useEffect(() => {
    void loadAdminData();
  }, [loadAdminData, viewsResetEpoch]);

  const syncAll = useCallback(async () => {
    await loadAdminData();
    await onCatalogChanged();
  }, [loadAdminData, onCatalogChanged]);

  const handleSeed = async () => {
    setSeeding(true);
    try {
      const res = await seedStarterCatalog();
      if (res.skipped) {
        onNotify('Starter catalog is already initialized.');
      } else {
        onNotify(`Initialized starter catalog (${res.created} core items added).`);
      }
      await syncAll();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : t('error.generic'));
    } finally {
      setSeeding(false);
    }
  };

  // Strict RBAC navigation list
  const navItems = useMemo(() => {
    const items: { id: AdminSection; label: string; icon: React.ComponentType<{ className?: string }>; allowed: boolean }[] = [
      { id: 'overview', label: t('admin.overview'), icon: LayoutDashboard, allowed: isAnalyticsAdmin },
      { id: 'analytics', label: t('admin.analytics'), icon: BarChart3, allowed: isAnalyticsAdmin },
      { id: 'movies', label: t('admin.movies'), icon: Film, allowed: isContentAdmin },
      { id: 'series', label: t('admin.series'), icon: Tv, allowed: isContentAdmin },
      { id: 'videos', label: t('admin.videos'), icon: Video, allowed: isContentAdmin },
      { id: 'news', label: t('admin.news'), icon: Newspaper, allowed: isContentAdmin },
      { id: 'hero', label: t('admin.hero'), icon: ImageIcon, allowed: isContentAdmin },
      { id: 'categories', label: t('admin.categories'), icon: FolderTree, allowed: isContentAdmin },
      { id: 'genres', label: t('admin.genres'), icon: Tag, allowed: isContentAdmin },
      { id: 'notifications', label: t('admin.notifications'), icon: Bell, allowed: isContentAdmin },
      { id: 'comments', label: t('admin.comments'), icon: MessageSquare, allowed: isContentAdmin },
      { id: 'admins', label: t('admin.admins'), icon: Shield, allowed: isSuperAdmin },
      { id: 'delta-users', label: t('admin.deltaUsers'), icon: Shield, allowed: isSuperAdmin },
      { id: 'vip', label: t('admin.vip'), icon: Crown, allowed: isSuperAdmin },
      { id: 'settings', label: t('admin.settings'), icon: Settings, allowed: isSuperAdmin },
    ];
    return items.filter((i) => i.allowed);
  }, [isAnalyticsAdmin, isContentAdmin, isSuperAdmin, t]);

  const activeSection: AdminSection = navItems.some((i) => i.id === section) ? section : 'overview';

  // Overview KPIs
  const overviewStats = useMemo(() => {
    const now = new Date();
    const { dateKey: todayKey, yearKey } = getTodayKeys();
    const last7 = new Set<string>();
    const last30 = new Set<string>();
    for (let i = 0; i < 7; i++) {
      const d = new Date(now);
      d.setDate(now.getDate() - i);
      last7.add(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`);
    }
    for (let i = 0; i < 30; i++) {
      const d = new Date(now);
      d.setDate(now.getDate() - i);
      last30.add(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`);
    }
    const seriesTitleMap = new Map(seriesList.map((s) => [s.id, s.title]));
    const uniq = (list: AnalyticsSession[]) => new Set(list.map((s) => s.userId || s.visitorId)).size;
    const totalViews =
      movies.reduce((a, b) => a + (b.viewsCount || 0), 0) +
      seriesList.reduce((a, b) => a + (b.viewsCount || 0), 0) +
      episodes.reduce((a, b) => a + (b.viewsCount || 0), 0) +
      videos.reduce((a, b) => a + (b.viewsCount || 0), 0) +
      news.reduce((a, b) => a + (b.viewsCount || 0), 0);

    const allContent = [
      ...movies.map((m) => ({
        id: m.id,
        title: m.title,
        kind: 'Movie',
        views: m.viewsCount || 0,
        ts: m.createdAt?.toMillis?.() || 0,
        status: m.status,
        route: { page: 'movie-detail' as const, id: m.id },
      })),
      ...seriesList.map((s) => ({
        id: s.id,
        title: s.title,
        kind: 'Series',
        views: s.viewsCount || 0,
        ts: s.createdAt?.toMillis?.() || 0,
        status: s.status,
        route: { page: 'series-detail' as const, id: s.id },
      })),
      ...episodes.map((e) => ({
        id: e.id,
        title: `${seriesTitleMap.get(e.seriesId) || 'Series'} · S${e.seasonNumber}E${e.episodeNumber}: ${e.title}`,
        kind: 'Episode',
        views: e.viewsCount || 0,
        ts: e.createdAt?.toMillis?.() || 0,
        status: e.status,
        route: {
          page: 'series-detail' as const,
          id: e.seriesId,
          seasonId: e.seasonId,
          episodeId: e.id,
        },
      })),
      ...videos.map((v) => ({
        id: v.id,
        title: v.title,
        kind: 'Video',
        views: v.viewsCount || 0,
        ts: v.createdAt?.toMillis?.() || 0,
        status: v.status,
        route: { page: 'video-detail' as const, id: v.id },
      })),
      ...news.map((n) => ({
        id: n.id,
        title: n.headline,
        kind: 'News',
        views: n.viewsCount || 0,
        ts: n.createdAt?.toMillis?.() || 0,
        status: n.status,
        route: { page: 'news-detail' as const, id: n.id },
      })),
    ];

    return {
      dau: uniq(sessions.filter((s) => s.dateKey === todayKey)),
      wau: uniq(sessions.filter((s) => last7.has(s.dateKey))),
      mau: uniq(sessions.filter((s) => last30.has(s.dateKey))),
      yau: uniq(sessions.filter((s) => s.yearKey === yearKey)),
      totalViews,
      mostWatched: [...allContent].sort((a, b) => b.views - a.views).slice(0, 6),
      recentlyAdded: [...allContent].sort((a, b) => b.ts - a.ts).slice(0, 6),
    };
  }, [episodes, movies, news, seriesList, sessions, videos]);

  // Access gate (paired with server-side verification & Firestore Security Rules)
  if (!hasAdminIdentity || !canAccessAdminStudio) {
    return (
      <div className="min-h-screen bg-[#FFFFFF] dark:bg-[#0B0B0B] flex items-center justify-center p-6">
        <div className="max-w-md w-full rounded-xl border border-[#DDE4E0] dark:border-[#2A2A2A] bg-[#F4F6F5] dark:bg-[#181818] p-8 text-center space-y-4">
          <BrandLogo variant="auth" />
          <Shield className="w-10 h-10 text-[#FF7A00] mx-auto" />
          <h1 className="font-display text-2xl font-bold">{t('admin.unauthorized')}</h1>
          <p className="text-sm text-[#3A5448] dark:text-[#B3B3B3] leading-relaxed">
            {t('admin.unauthorizedBody')}
          </p>
          <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
            {!hasAdminIdentity && (
              <button
                type="button"
                onClick={onOpenAuth}
                className="px-5 py-2.5 rounded-lg bg-[#FF7A00] hover:bg-[#E56D00] text-white text-sm font-semibold"
              >
                {t('nav.signIn')}
              </button>
            )}
            <button
              type="button"
              onClick={() => onNavigate({ page: 'home' })}
              className="px-5 py-2.5 rounded-lg border border-[#DDE4E0] dark:border-[#2A2A2A] text-sm font-semibold"
            >
              {t('admin.exit')}
            </button>
          </div>
        </div>
      </div>
    );
  }

  const roleLabel =
    adminRole === 'super_admin'
      ? t('admin.roleSuper')
      : adminRole === 'content_admin'
        ? t('admin.roleContent')
        : t('admin.roleAnalytics');

  const statusColor = (st: ContentStatus) =>
    st === 'published'
      ? 'text-green-600 dark:text-green-400'
      : st === 'draft'
        ? 'text-[#FF7A00]'
        : 'text-[#3A5448] dark:text-[#B3B3B3]';

  // Open Movie Form
  const openMovieForm = (editing: Movie | null) => {
    setFormError('');
    setSubLang('en');
    setSubLabel('English');
    setSubUrl('');
    if (editing) {
      setMTitle(editing.title);
      setMDesc(editing.description);
      setMPoster(editing.posterUrl);
      setMBackdrop(editing.backdropUrl);
      setMYear(editing.releaseYear);
      setMGenre(editing.genre);
      setMCategory(editing.category);
      setMDuration(editing.duration);
      setMRating(editing.contentRating);
      setMCast(editing.cast.join(', '));
      setMDirector(editing.director);
      setMLanguage(editing.language);
      setMTrailer(editing.trailerUrl);
      setMVideo(editing.videoUrl);
      setMSubs(editing.subtitleTracks || []);
      setMTrending(editing.isTrending);
      setMPopular(editing.isPopular);
      setMVip(editing.isVip);
      setMStatus(editing.status);
    } else {
      setMTitle('');
      setMDesc('');
      setMPoster('');
      setMBackdrop('');
      setMYear(new Date().getFullYear());
      setMGenre(genres[0]?.name || 'Drama');
      setMCategory(categories.find((c) => c.scope === 'movie' || c.scope === 'all')?.name || 'Originals');
      setMDuration('1h 45m');
      setMRating('PG-13');
      setMCast('');
      setMDirector('');
      setMLanguage('English');
      setMTrailer('');
      setMVideo('');
      setMSubs([]);
      setMTrending(false);
      setMPopular(false);
      setMVip(false);
      setMStatus('published');
    }
    setMovieModal({ open: true, editing });
  };

  const handleSaveMovie = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!mTitle.trim()) {
      setFormError(t('error.required'));
      return;
    }
    setSaving(true);
    setFormError('');
    try {
      const payload = {
        title: mTitle,
        description: mDesc,
        posterUrl: mPoster,
        backdropUrl: mBackdrop || mPoster,
        releaseYear: Number(mYear) || new Date().getFullYear(),
        genre: mGenre,
        category: mCategory,
        duration: mDuration,
        durationSeconds: 0,
        contentRating: mRating,
        cast: mCast.split(',').map((c) => c.trim()).filter(Boolean),
        director: mDirector,
        language: mLanguage,
        subtitleTracks: mSubs,
        trailerUrl: mTrailer,
        videoUrl: mVideo,
        isTrending: mTrending,
        isPopular: mPopular,
        isVip: mVip,
        status: mStatus,
      };
      if (movieModal.editing) {
        const wasPublished = movieModal.editing.status === 'published';
        await updateMovie(movieModal.editing.id, payload);
        if (!wasPublished && payload.status === 'published') {
          await publishAutoContentNotification({
            kind: 'movie',
            targetId: movieModal.editing.id,
            title: mTitle,
            message: buildNotificationDescription(
              mDesc,
              `${mGenre ? `${mGenre} · ` : ''}Now streaming on dFlix+.`
            ),
            imageUrl: payload.backdropUrl || payload.posterUrl,
          });
        }
        onNotify(`Updated movie "${mTitle}".`);
      } else {
        const newId = await createMovie(payload);
        if (payload.status === 'published') {
          await publishAutoContentNotification({
            kind: 'movie',
            targetId: newId,
            title: mTitle,
            message: buildNotificationDescription(
              mDesc,
              `${mGenre ? `${mGenre} · ` : ''}Now streaming on dFlix+.`
            ),
            imageUrl: payload.backdropUrl || payload.posterUrl,
          });
        }
        onNotify(`Created movie "${mTitle}".`);
      }
      setMovieModal({ open: false, editing: null });
      await syncAll();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : t('error.generic'));
    } finally {
      setSaving(false);
    }
  };

  // Open Video Form
  const openVideoForm = (editing: VideoItem | null) => {
    setFormError('');
    setSubLang('en');
    setSubLabel('English');
    setSubUrl('');
    if (editing) {
      setVTitle(editing.title);
      setVDesc(editing.description);
      setVThumb(editing.thumbnailUrl);
      setVCat(editing.category);
      setVGenre(editing.genre);
      setVDuration(editing.duration);
      setVDate(editing.uploadDate || new Date().toISOString().slice(0, 10));
      setVUrl(editing.videoUrl);
      setVCreator(editing.creatorName);
      setVRating(editing.contentRating);
      setVSubs(editing.subtitleTracks || []);
      setVTrending(editing.isTrending);
      setVVip(editing.isVip);
      setVStatus(editing.status);
    } else {
      setVTitle('');
      setVDesc('');
      setVThumb('');
      setVCat('Entertainment');
      setVGenre(genres[0]?.name || 'Documentary');
      setVDuration('12m');
      setVDate(new Date().toISOString().slice(0, 10));
      setVUrl('');
      setVCreator('dFlix+ Originals');
      setVRating('PG');
      setVSubs([]);
      setVTrending(false);
      setVVip(false);
      setVStatus('published');
    }
    setVideoModal({ open: true, editing });
  };

  const handleSaveVideo = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!vTitle.trim()) {
      setFormError(t('error.required'));
      return;
    }
    setSaving(true);
    setFormError('');
    try {
      const payload = {
        title: vTitle,
        description: vDesc,
        thumbnailUrl: vThumb,
        category: vCat,
        genre: vGenre,
        duration: vDuration,
        durationSeconds: 0,
        uploadDate: vDate,
        videoUrl: vUrl,
        subtitleTracks: vSubs,
        creatorName: vCreator,
        contentRating: vRating,
        isTrending: vTrending,
        isVip: vVip,
        status: vStatus,
      };
      if (videoModal.editing) {
        const wasPublished = videoModal.editing.status === 'published';
        await updateVideo(videoModal.editing.id, payload);
        if (!wasPublished && payload.status === 'published') {
          await publishAutoContentNotification({
            kind: 'video',
            targetId: videoModal.editing.id,
            title: vTitle,
            message: buildNotificationDescription(
              vDesc,
              `${vCat ? `${vCat} · ` : ''}New video published on dFlix+.`
            ),
            imageUrl: payload.thumbnailUrl,
          });
        }
        onNotify(`Updated video "${vTitle}".`);
      } else {
        const newId = await createVideo(payload);
        if (payload.status === 'published') {
          await publishAutoContentNotification({
            kind: 'video',
            targetId: newId,
            title: vTitle,
            message: buildNotificationDescription(
              vDesc,
              `${vCat ? `${vCat} · ` : ''}New video published on dFlix+.`
            ),
            imageUrl: payload.thumbnailUrl,
          });
        }
        onNotify(`Created video "${vTitle}".`);
      }
      setVideoModal({ open: false, editing: null });
      await syncAll();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : t('error.generic'));
    } finally {
      setSaving(false);
    }
  };

  // Open News Form
  const openNewsForm = (editing: NewsArticle | null) => {
    setFormError('');
    if (editing) {
      setNHeadline(editing.headline);
      setNSummary(editing.summary);
      setNCover(editing.coverImageUrl);
      setNGallery(editing.galleryImages || []);
      setNAuthor(editing.author);
      setNCat(editing.category);
      setNDate(editing.publishedDate || new Date().toISOString().slice(0, 10));
      setNHtml(editing.contentHtml);
      setNTags(editing.tags.join(', '));
      setNFeatured(editing.isFeatured);
      setNTrending(editing.isTrending);
      setNStatus(editing.status);
    } else {
      setNHeadline('');
      setNSummary('');
      setNCover('');
      setNGallery([]);
      setNAuthor(effectiveDisplayName || 'dFlix+ Editorial');
      setNCat('Industry News');
      setNDate(new Date().toISOString().slice(0, 10));
      setNHtml('<p></p>');
      setNTags('');
      setNFeatured(false);
      setNTrending(false);
      setNStatus('published');
    }
    setNewsModal({ open: true, editing });
  };

  const handleSaveNews = async (overrideStatus?: ContentStatus) => {
    if (!nHeadline.trim()) {
      setFormError(t('error.required'));
      return;
    }
    const finalStatus = overrideStatus || nStatus;
    setSaving(true);
    setFormError('');
    try {
      const payload = {
        headline: nHeadline,
        summary: nSummary,
        coverImageUrl: nCover,
        galleryImages: nGallery,
        author: nAuthor || 'dFlix+ Editorial',
        category: nCat || 'Entertainment',
        publishedDate: nDate,
        contentHtml: nHtml,
        readTimeMinutes: estimateReadTime(nHtml),
        tags: nTags.split(',').map((tg) => tg.trim()).filter(Boolean),
        isFeatured: nFeatured,
        isTrending: nTrending,
        status: finalStatus,
      };
      const draftKey = `dflix_news_draft_${newsModal.editing?.id || 'new'}`;
      if (newsModal.editing) {
        const wasPublished = newsModal.editing.status === 'published';
        await updateNewsArticle(newsModal.editing.id, payload);
        if (!wasPublished && finalStatus === 'published') {
          await publishAutoContentNotification({
            kind: 'news',
            targetId: newsModal.editing.id,
            title: nHeadline,
            message: buildNotificationDescription(
              nSummary,
              `${nCat ? `${nCat} · ` : ''}Read the latest story on dFlix+.`
            ),
            imageUrl: payload.coverImageUrl,
          });
        }
        onNotify(`Updated article "${nHeadline}".`);
      } else {
        const newId = await createNewsArticle(payload);
        if (finalStatus === 'published') {
          await publishAutoContentNotification({
            kind: 'news',
            targetId: newId,
            title: nHeadline,
            message: buildNotificationDescription(
              nSummary,
              `${nCat ? `${nCat} · ` : ''}Read the latest story on dFlix+.`
            ),
            imageUrl: payload.coverImageUrl,
          });
        }
        onNotify(`Saved article "${nHeadline}" (${finalStatus}).`);
      }
      try {
        localStorage.removeItem(draftKey);
      } catch {
        // Ignore
      }
      setNewsModal({ open: false, editing: null });
      await syncAll();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : t('error.generic'));
    } finally {
      setSaving(false);
    }
  };

  // Filtered lists for Movies / Videos / News
  const qLower = searchText.trim().toLowerCase();
  const filteredMovies = movies.filter((m) => {
    if (statusFilter !== 'all' && m.status !== statusFilter) return false;
    if (qLower && !m.title.toLowerCase().includes(qLower) && !m.genre.toLowerCase().includes(qLower) && !m.director.toLowerCase().includes(qLower)) return false;
    return true;
  });
  const filteredVideos = videos.filter((v) => {
    if (statusFilter !== 'all' && v.status !== statusFilter) return false;
    if (qLower && !v.title.toLowerCase().includes(qLower) && !v.category.toLowerCase().includes(qLower)) return false;
    return true;
  });
  const filteredNews = news.filter((n) => {
    if (statusFilter !== 'all' && n.status !== statusFilter) return false;
    if (qLower && !n.headline.toLowerCase().includes(qLower) && !n.category.toLowerCase().includes(qLower) && !n.author.toLowerCase().includes(qLower)) return false;
    return true;
  });

  const renderSidebarContent = () => (
    <div className="flex flex-col h-full">
      <div className="px-4 py-4 border-b border-[#DDE4E0] dark:border-[#2A2A2A] flex items-center justify-between">
        <BrandLogo variant="admin" />
        <button type="button" onClick={() => setDrawerOpen(false)} className="lg:hidden p-1.5 rounded-lg">
          <X className="w-4 h-4" />
        </button>
      </div>
      <div className="px-4 py-3 border-b border-[#DDE4E0]/70 dark:border-[#2A2A2A]/70 text-xs">
        <p className="font-semibold truncate">{effectiveDisplayName || user?.email}</p>
        {isDeltaEnv && deltaUser && (
          <p className="text-[10px] font-mono text-[#3A5448] dark:text-[#B3B3B3] truncate">
            DID: {deltaUser.did}
          </p>
        )}
        <p className="text-[11px] text-[#FF7A00] font-semibold mt-0.5">{roleLabel}</p>
      </div>
      <nav className="flex-1 overflow-y-auto p-2.5 space-y-0.5">
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = activeSection === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onNavigate({ page: 'admin', section: item.id })}
              className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-semibold transition-colors ${
                active
                  ? 'bg-[#FF7A00] text-white'
                  : 'text-[#3A5448] dark:text-[#B3B3B3] hover:bg-[#F4F6F5] dark:hover:bg-[#202020] hover:text-[#081F16] dark:hover:text-white'
              }`}
            >
              <Icon className="w-4 h-4 shrink-0" />
              <span className="truncate">{item.label}</span>
            </button>
          );
        })}
      </nav>
      <div className="p-3 border-t border-[#DDE4E0] dark:border-[#2A2A2A]">
        <button
          type="button"
          onClick={() => onNavigate({ page: 'home' })}
          className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 rounded-lg border border-[#DDE4E0] dark:border-[#2A2A2A] hover:border-[#FF7A00] text-xs font-semibold"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          {t('admin.exit')}
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#F4F6F5] dark:bg-[#0B0B0B] text-[#081F16] dark:text-white flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block w-60 shrink-0 bg-[#FFFFFF] dark:bg-[#111111] border-e border-[#DDE4E0] dark:border-[#2A2A2A] sticky top-0 h-screen">
        {renderSidebarContent()}
      </aside>

      {/* Mobile Drawer */}
      {drawerOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="w-64 max-w-[80vw] bg-[#FFFFFF] dark:bg-[#111111] h-full shadow-2xl border-e border-[#DDE4E0] dark:border-[#2A2A2A]">
            {renderSidebarContent()}
          </div>
          <div className="flex-1 bg-black/60" onClick={() => setDrawerOpen(false)} />
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-30 h-14 px-4 sm:px-6 bg-[#FFFFFF]/90 dark:bg-[#111111]/95 backdrop-blur-md border-b border-[#DDE4E0] dark:border-[#2A2A2A] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              className="lg:hidden p-2 rounded-lg border border-[#DDE4E0] dark:border-[#2A2A2A]"
              aria-label="Open admin menu"
            >
              <Menu className="w-4 h-4" />
            </button>
            <h1 className="font-display text-base sm:text-lg font-bold truncate">
              {navItems.find((i) => i.id === activeSection)?.label || t('admin.title')}
            </h1>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => void loadAdminData()}
              disabled={loading}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#DDE4E0] dark:border-[#2A2A2A] hover:border-[#FF7A00] text-xs font-semibold"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span className="hidden sm:inline">Refresh</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate({ page: 'home' })}
              className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#123D2A] dark:bg-[#2A2A2A] text-white hover:bg-[#FF7A00] text-xs font-semibold transition-colors"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              View Site
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1440px] w-full mx-auto">
          {/* OVERVIEW */}
          {activeSection === 'overview' && (
            <div className="space-y-6">
              {isContentAdmin && !config?.catalogInitialized && (
                <div className="rounded-xl border border-[#FF7A00]/40 bg-[#FFFFFF] dark:bg-[#181818] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="flex items-start gap-3">
                    <Database className="w-5 h-5 text-[#FF7A00] shrink-0 mt-0.5" />
                    <div>
                      <p className="font-display font-bold text-sm">Initialize Starter Catalog</p>
                      <p className="text-xs text-[#3A5448] dark:text-[#B3B3B3] mt-0.5">
                        Optionally populate Firestore once with starter movies, an episodic series, documentaries, a
                        rich-text news article, categories, genres, VIP plan definitions, and hero banners. Existing
                        documents are never overwritten.
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={seeding}
                    onClick={() => void handleSeed()}
                    className="px-4 py-2.5 rounded-lg bg-[#FF7A00] hover:bg-[#E56D00] text-white text-xs font-semibold whitespace-nowrap shrink-0 disabled:opacity-50"
                  >
                    {seeding ? 'Initializing...' : t('action.seedCatalog')}
                  </button>
                </div>
              )}

              <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-3.5">
                {[
                  { label: t('admin.totalUsers'), value: users.length },
                  { label: t('admin.dau'), value: overviewStats.dau },
                  { label: t('admin.wau'), value: overviewStats.wau },
                  { label: t('admin.mau'), value: overviewStats.mau },
                  { label: t('admin.yau'), value: overviewStats.yau },
                  { label: t('admin.totalMovies'), value: movies.length },
                  { label: t('admin.totalSeries'), value: seriesList.length },
                  { label: t('admin.totalSeasons'), value: seasons.length },
                  { label: t('admin.totalEpisodes'), value: episodes.length },
                  { label: t('admin.totalVideos'), value: videos.length },
                  { label: t('admin.totalNews'), value: news.length },
                  { label: t('admin.totalViews'), value: overviewStats.totalViews, accent: true },
                ].map((kpi) => (
                  <div
                    key={kpi.label}
                    className="rounded-xl border border-[#DDE4E0] dark:border-[#2A2A2A] bg-[#FFFFFF] dark:bg-[#181818] p-4"
                  >
                    <p className="text-[11px] font-medium uppercase tracking-wide text-[#3A5448] dark:text-[#B3B3B3]">
                      {kpi.label}
                    </p>
                    <p
                      className={`mt-1.5 font-display text-2xl sm:text-3xl font-bold tabular-nums ${
                        kpi.accent ? 'text-[#FF7A00]' : ''
                      }`}
                    >
                      {formatNumber(kpi.value)}
                    </p>
                  </div>
                ))}
              </div>

              <div className="grid lg:grid-cols-2 gap-5">
                <div className="rounded-xl border border-[#DDE4E0] dark:border-[#2A2A2A] bg-[#FFFFFF] dark:bg-[#181818] overflow-hidden">
                  <div className="px-5 py-3.5 border-b border-[#DDE4E0] dark:border-[#2A2A2A] flex items-center justify-between">
                    <h3 className="font-display text-base font-bold">{t('admin.mostWatched')}</h3>
                    <button
                      type="button"
                      onClick={() => onNavigate({ page: 'admin', section: 'analytics' })}
                      className="text-xs font-semibold text-[#FF7A00] hover:underline"
                    >
                      Full Analytics
                    </button>
                  </div>
                  <div className="divide-y divide-[#DDE4E0] dark:divide-[#2A2A2A]/70">
                    {overviewStats.mostWatched.length === 0 ? (
                      <p className="p-8 text-center text-xs text-[#3A5448] dark:text-[#B3B3B3]">{t('admin.noRecords')}</p>
                    ) : (
                      overviewStats.mostWatched.map((item) => (
                        <button
                          key={`${item.kind}_${item.id}`}
                          type="button"
                          onClick={() => onNavigate(item.route)}
                          className="w-full px-5 py-3 flex items-center justify-between gap-3 text-start hover:bg-[#F4F6F5] dark:hover:bg-[#202020]/50 text-xs"
                        >
                          <div className="min-w-0">
                            <p className="font-semibold text-sm truncate">{item.title}</p>
                            <p className="text-[11px] text-[#3A5448] dark:text-[#B3B3B3]">
                              {item.kind} · <span className={statusColor(item.status)}>{item.status}</span>
                            </p>
                          </div>
                          <span className="font-mono tabular-nums font-semibold text-[#FF7A00] shrink-0">
                            {formatCompactNumber(item.views)} views
                          </span>
                        </button>
                      ))
                    )}
                  </div>
                </div>

                <div className="rounded-xl border border-[#DDE4E0] dark:border-[#2A2A2A] bg-[#FFFFFF] dark:bg-[#181818] overflow-hidden">
                  <div className="px-5 py-3.5 border-b border-[#DDE4E0] dark:border-[#2A2A2A]">
                    <h3 className="font-display text-base font-bold">{t('admin.recentlyAdded')}</h3>
                  </div>
                  <div className="divide-y divide-[#DDE4E0] dark:divide-[#2A2A2A]/70">
                    {overviewStats.recentlyAdded.length === 0 ? (
                      <p className="p-8 text-center text-xs text-[#3A5448] dark:text-[#B3B3B3]">{t('admin.noRecords')}</p>
                    ) : (
                      overviewStats.recentlyAdded.map((item) => (
                        <button
                          key={`${item.kind}_${item.id}`}
                          type="button"
                          onClick={() => onNavigate(item.route)}
                          className="w-full px-5 py-3 flex items-center justify-between gap-3 text-start hover:bg-[#F4F6F5] dark:hover:bg-[#202020]/50 text-xs"
                        >
                          <div className="min-w-0">
                            <p className="font-semibold text-sm truncate">{item.title}</p>
                            <p className="text-[11px] text-[#3A5448] dark:text-[#B3B3B3]">{item.kind}</p>
                          </div>
                          <span className={`text-[11px] font-semibold capitalize ${statusColor(item.status)}`}>
                            {item.status}
                          </span>
                        </button>
                      ))
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* ANALYTICS */}
          {activeSection === 'analytics' && (
            <AdminAnalytics
              sessions={sessions}
              searchLogs={searchLogs}
              contentViews={contentViews}
              deltaAnalytics={deltaAnalytics}
              users={users}
              movies={movies}
              series={seriesList}
              seasons={seasons}
              episodes={episodes}
              videos={videos}
              news={news}
            />
          )}

          {/* MOVIES CMS */}
          {activeSection === 'movies' && isContentAdmin && (
            <div className="space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h2 className="font-display text-2xl font-bold">{t('admin.movies')}</h2>
                  <p className="text-xs text-[#3A5448] dark:text-[#B3B3B3] tabular-nums">{movies.length} movies in Firestore</p>
                </div>
                <button
                  type="button"
                  onClick={() => openMovieForm(null)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#FF7A00] hover:bg-[#E56D00] text-white text-xs font-semibold self-start"
                >
                  <Plus className="w-4 h-4" />
                  Add Movie
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <div className="relative flex-1 min-w-[200px]">
                  <Search className="w-4 h-4 absolute start-3 top-1/2 -translate-y-1/2 text-[#3A5448] dark:text-[#B3B3B3]" />
                  <input
                    value={searchText}
                    onChange={(e) => {
                      setSearchText(e.target.value);
                      setPage(1);
                    }}
                    placeholder={t('admin.searchPlaceholder')}
                    className="w-full ps-9 pe-3 py-2 rounded-lg border border-[#DDE4E0] dark:border-[#2A2A2A] bg-[#FFFFFF] dark:bg-[#181818] text-sm focus:border-[#FF7A00] focus:outline-none"
                  />
                </div>
                <select
                  value={statusFilter}
                  onChange={(e) => {
                    setStatusFilter(e.target.value as 'all' | ContentStatus);
                    setPage(1);
                  }}
                  className="rounded-lg border border-[#DDE4E0] dark:border-[#2A2A2A] bg-[#FFFFFF] dark:bg-[#181818] px-3 py-2 text-sm"
                >
                  <option value="all">All Statuses</option>
                  <option value="published">{t('admin.statusPublished')}</option>
                  <option value="draft">{t('admin.statusDraft')}</option>
                  <option value="unpublished">{t('admin.statusUnpublished')}</option>
                </select>
              </div>

              <div className="rounded-xl border border-[#DDE4E0] dark:border-[#2A2A2A] bg-[#FFFFFF] dark:bg-[#181818] overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-xs">
                    <thead className="bg-[#F4F6F5] dark:bg-[#111111] text-[#3A5448] dark:text-[#B3B3B3] uppercase tracking-wider text-[10px]">
                      <tr>
                        <th className="px-4 py-3 text-start">Movie</th>
                        <th className="px-4 py-3 text-start">Genre / Year</th>
                        <th className="px-4 py-3 text-start">{t('admin.status')}</th>
                        <th className="px-4 py-3 text-end">{t('admin.views')}</th>
                        <th className="px-4 py-3 text-end">{t('admin.actions')}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#DDE4E0] dark:divide-[#2A2A2A]/70">
                      {filteredMovies.length === 0 ? (
                        <tr>
                          <td colSpan={5} className="px-4 py-10 text-center text-[#3A5448] dark:text-[#B3B3B3]">
                            {t('admin.noRecords')}
                          </td>
                        </tr>
                      ) : (
                        filteredMovies.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE).map((m) => (
                          <tr key={m.id} className="hover:bg-[#F4F6F5]/60 dark:hover:bg-[#202020]/40">
                            <td className="px-4 py-3">
                              <div className="flex items-center gap-3">
                                <div className="w-10 h-14 rounded overflow-hidden shrink-0 bg-[#081F16] dark:bg-[#111111]">
                                  <MediaImage src={m.posterUrl} alt={m.title} className="w-full h-full object-cover" />
                                </div>
                                <div className="min-w-0">
                                  <p className="font-semibold text-sm truncate max-w-[240px]">{m.title}</p>
                                  <p className="text-[11px] text-[#3A5448] dark:text-[#B3B3B3]">
                                    {m.duration} · {m.contentRating} {m.isVip ? '· VIP' : ''}
                                  </p>
                                </div>
                              </div>
                            </td>
                            <td className="px-4 py-3 tabular-nums">
                              {m.genre} · {m.releaseYear}
                            </td>
                            <td className="px-4 py-3">
                              <span className={`font-semibold capitalize ${statusColor(m.status)}`}>{m.status}</span>
                            </td>
                            <td className="px-4 py-3 text-end font-mono tabular-nums">
                              {formatCompactNumber(m.viewsCount)}
                            </td>
                            <td className="px-4 py-3">
                              <div className="flex items-center justify-end gap-1">
                                <button
                                  type="button"
                                  onClick={() => onNavigate({ page: 'movie-detail', id: m.id })}
                                  className="p-1.5 rounded-lg border border-[#DDE4E0] dark:border-[#2A2A2A] hover:border-[#FF7A00]"
                                  title={t('action.preview')}
                                >
                                  <ExternalLink className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={async () => {
                                    const next: ContentStatus = m.status === 'published' ? 'unpublished' : 'published';
                                    await updateMovie(m.id, { status: next });
                                    if (m.status !== 'published' && next === 'published') {
                                      await publishAutoContentNotification({
                                        kind: 'movie',
                                        targetId: m.id,
                                        title: m.title,
                                        message: buildNotificationDescription(
                                          m.description,
                                          `${m.genre ? `${m.genre} · ` : ''}Now streaming on dFlix+.`
                                        ),
                                        imageUrl: m.backdropUrl || m.posterUrl,
                                      });
                                    }
                                    await syncAll();
                                    onNotify(`"${m.title}" marked ${next}.`);
                                  }}
                                  className="p-1.5 rounded-lg border border-[#DDE4E0] dark:border-[#2A2A2A] hover:border-[#FF7A00]"
                                  title={m.status === 'published' ? t('action.unpublish') : t('action.publish')}
                                >
                                  {m.status === 'published' ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => openMovieForm(m)}
                                  className="p-1.5 rounded-lg border border-[#DDE4E0] dark:border-[#2A2A2A] hover:border-[#FF7A00]"
                                  title={t('action.edit')}
                                >
                                  <Edit3 className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setConfirmDelete({
                                      title: `Delete movie "${m.title}"?`,
                                      action: async () => {
                                        await deleteMovie(m.id);
                                        await syncAll();
                                        onNotify(`Deleted "${m.title}".`);
                                      },
                                    })
                                  }
                                  className="p-1.5 rounded-lg border border-red-500/30 text-red-500 hover:bg-red-500/10"
                                  title={t('action.delete')}
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
                {filteredMovies.length > PAGE_SIZE && (
                  <div className="px-4 py-3 border-t border-[#DDE4E0] dark:border-[#2A2A2A] flex items-center justify-between text-xs">
                    <span className="tabular-nums">
                      Page {page} of {Math.ceil(filteredMovies.length / PAGE_SIZE)}
                    </span>
                    <div className="flex gap-2">
                      <button type="button" disabled={page <= 1} onClick={() => setPage((p) => p - 1)} className="px-3 py-1 rounded border border-[#DDE4E0] dark:border-[#2A2A2A] disabled:opacity-40">
                        Previous
                      </button>
                      <button type="button" disabled={page >= Math.ceil(filteredMovies.length / PAGE_SIZE)} onClick={() => setPage((p) => p + 1)} className="px-3 py-1 rounded border border-[#DDE4E0] dark:border-[#2A2A2A] disabled:opacity-40">
                        Next
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* SERIES -> SEASONS -> EPISODES CMS */}
          {activeSection === 'series' && isContentAdmin && (
            <AdminSeriesManager
              seriesList={seriesList}
              categories={categories}
              genres={genres}
              canQueryAdminFirestore={canQueryAdminFirestore}
              deltaViewCounts={deltaViewCounts}
              deltaLikeCounts={deltaLikeCounts}
              onRefresh={syncAll}
              onNavigate={onNavigate}
              onNotify={onNotify}
            />
          )}

          {/* VIDEOS CMS */}
          {activeSection === 'videos' && isContentAdmin && (
            <div className="space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h2 className="font-display text-2xl font-bold">{t('admin.videos')}</h2>
                  <p className="text-xs text-[#3A5448] dark:text-[#B3B3B3] tabular-nums">{videos.length} videos in Firestore</p>
                </div>
                <button
                  type="button"
                  onClick={() => openVideoForm(null)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#FF7A00] hover:bg-[#E56D00] text-white text-xs font-semibold self-start"
                >
                  <Plus className="w-4 h-4" />
                  Add Video
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <div className="relative flex-1 min-w-[200px]">
                  <Search className="w-4 h-4 absolute start-3 top-1/2 -translate-y-1/2 text-[#3A5448] dark:text-[#B3B3B3]" />
                  <input
                    value={searchText}
                    onChange={(e) => setSearchText(e.target.value)}
                    placeholder={t('admin.searchPlaceholder')}
                    className="w-full ps-9 pe-3 py-2 rounded-lg border border-[#DDE4E0] dark:border-[#2A2A2A] bg-[#FFFFFF] dark:bg-[#181818] text-sm focus:border-[#FF7A00] focus:outline-none"
                  />
                </div>
                <select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value as 'all' | ContentStatus)}
                  className="rounded-lg border border-[#DDE4E0] dark:border-[#2A2A2A] bg-[#FFFFFF] dark:bg-[#181818] px-3 py-2 text-sm"
                >
                  <option value="all">All Statuses</option>
                  <option value="published">{t('admin.statusPublished')}</option>
                  <option value="draft">{t('admin.statusDraft')}</option>
                  <option value="unpublished">{t('admin.statusUnpublished')}</option>
                </select>
              </div>

              <div className="rounded-xl border border-[#DDE4E0] dark:border-[#2A2A2A] bg-[#FFFFFF] dark:bg-[#181818] overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-xs">
                    <thead className="bg-[#F4F6F5] dark:bg-[#111111] text-[#3A5448] dark:text-[#B3B3B3] uppercase tracking-wider text-[10px]">
                      <tr>
                        <th className="px-4 py-3 text-start">Video</th>
                        <th className="px-4 py-3 text-start">Category</th>
                        <th className="px-4 py-3 text-start">{t('admin.status')}</th>
                        <th className="px-4 py-3 text-end">{t('admin.views')}</th>
                        <th className="px-4 py-3 text-end">{t('admin.actions')}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#DDE4E0] dark:divide-[#2A2A2A]/70">
                      {filteredVideos.length === 0 ? (
                        <tr>
                          <td colSpan={5} className="px-4 py-10 text-center text-[#3A5448] dark:text-[#B3B3B3]">
                            {t('admin.noRecords')}
                          </td>
                        </tr>
                      ) : (
                        filteredVideos.map((v) => (
                          <tr key={v.id} className="hover:bg-[#F4F6F5]/60 dark:hover:bg-[#202020]/40">
                            <td className="px-4 py-3">
                              <div className="flex items-center gap-3">
                                <div className="w-20 aspect-video rounded overflow-hidden shrink-0 bg-[#081F16] dark:bg-[#111111]">
                                  <MediaImage src={v.thumbnailUrl} alt={v.title} className="w-full h-full object-cover" />
                                </div>
                                <div className="min-w-0">
                                  <p className="font-semibold text-sm truncate max-w-[260px]">{v.title}</p>
                                  <p className="text-[11px] text-[#3A5448] dark:text-[#B3B3B3]">
                                    {v.duration} · {v.creatorName} {v.isVip ? '· VIP' : ''}
                                  </p>
                                </div>
                              </div>
                            </td>
                            <td className="px-4 py-3">{v.category}</td>
                            <td className="px-4 py-3">
                              <span className={`font-semibold capitalize ${statusColor(v.status)}`}>{v.status}</span>
                            </td>
                            <td className="px-4 py-3 text-end font-mono tabular-nums">
                              {formatCompactNumber(v.viewsCount)}
                            </td>
                            <td className="px-4 py-3">
                              <div className="flex items-center justify-end gap-1">
                                <button
                                  type="button"
                                  onClick={() => onNavigate({ page: 'video-detail', id: v.id })}
                                  className="p-1.5 rounded-lg border border-[#DDE4E0] dark:border-[#2A2A2A] hover:border-[#FF7A00]"
                                >
                                  <ExternalLink className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={async () => {
                                    const next: ContentStatus = v.status === 'published' ? 'unpublished' : 'published';
                                    await updateVideo(v.id, { status: next });
                                    if (v.status !== 'published' && next === 'published') {
                                      await publishAutoContentNotification({
                                        kind: 'video',
                                        targetId: v.id,
                                        title: v.title,
                                        message: buildNotificationDescription(
                                          v.description,
                                          `${v.category ? `${v.category} · ` : ''}New video published on dFlix+.`
                                        ),
                                        imageUrl: v.thumbnailUrl,
                                      });
                                    }
                                    await syncAll();
                                    onNotify(`"${v.title}" marked ${next}.`);
                                  }}
                                  className="p-1.5 rounded-lg border border-[#DDE4E0] dark:border-[#2A2A2A] hover:border-[#FF7A00]"
                                >
                                  {v.status === 'published' ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => openVideoForm(v)}
                                  className="p-1.5 rounded-lg border border-[#DDE4E0] dark:border-[#2A2A2A] hover:border-[#FF7A00]"
                                >
                                  <Edit3 className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setConfirmDelete({
                                      title: `Delete video "${v.title}"?`,
                                      action: async () => {
                                        await deleteVideo(v.id);
                                        await syncAll();
                                        onNotify(`Deleted "${v.title}".`);
                                      },
                                    })
                                  }
                                  className="p-1.5 rounded-lg border border-red-500/30 text-red-500 hover:bg-red-500/10"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* NEWS & EDITORIAL CMS */}
          {activeSection === 'news' && isContentAdmin && (
            <div className="space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h2 className="font-display text-2xl font-bold">{t('admin.news')}</h2>
                  <p className="text-xs text-[#3A5448] dark:text-[#B3B3B3]">
                    Independent editorial publishing studio with rich-text formatting, inline media, tables, and photo galleries.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => openNewsForm(null)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#FF7A00] hover:bg-[#E56D00] text-white text-xs font-semibold self-start"
                >
                  <Plus className="w-4 h-4" />
                  Write Article
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <div className="relative flex-1 min-w-[200px]">
                  <Search className="w-4 h-4 absolute start-3 top-1/2 -translate-y-1/2 text-[#3A5448] dark:text-[#B3B3B3]" />
                  <input
                    value={searchText}
                    onChange={(e) => setSearchText(e.target.value)}
                    placeholder={t('admin.searchPlaceholder')}
                    className="w-full ps-9 pe-3 py-2 rounded-lg border border-[#DDE4E0] dark:border-[#2A2A2A] bg-[#FFFFFF] dark:bg-[#181818] text-sm focus:border-[#FF7A00] focus:outline-none"
                  />
                </div>
                <select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value as 'all' | ContentStatus)}
                  className="rounded-lg border border-[#DDE4E0] dark:border-[#2A2A2A] bg-[#FFFFFF] dark:bg-[#181818] px-3 py-2 text-sm"
                >
                  <option value="all">All Statuses</option>
                  <option value="published">{t('admin.statusPublished')}</option>
                  <option value="draft">{t('admin.statusDraft')}</option>
                  <option value="unpublished">{t('admin.statusUnpublished')}</option>
                </select>
              </div>

              <div className="rounded-xl border border-[#DDE4E0] dark:border-[#2A2A2A] bg-[#FFFFFF] dark:bg-[#181818] overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-xs">
                    <thead className="bg-[#F4F6F5] dark:bg-[#111111] text-[#3A5448] dark:text-[#B3B3B3] uppercase tracking-wider text-[10px]">
                      <tr>
                        <th className="px-4 py-3 text-start">Article</th>
                        <th className="px-4 py-3 text-start">Category / Date</th>
                        <th className="px-4 py-3 text-start">{t('admin.status')}</th>
                        <th className="px-4 py-3 text-end">{t('admin.views')}</th>
                        <th className="px-4 py-3 text-end">{t('admin.actions')}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#DDE4E0] dark:divide-[#2A2A2A]/70">
                      {filteredNews.length === 0 ? (
                        <tr>
                          <td colSpan={5} className="px-4 py-10 text-center text-[#3A5448] dark:text-[#B3B3B3]">
                            {t('admin.noRecords')}
                          </td>
                        </tr>
                      ) : (
                        filteredNews.map((a) => (
                          <tr key={a.id} className="hover:bg-[#F4F6F5]/60 dark:hover:bg-[#202020]/40">
                            <td className="px-4 py-3">
                              <div className="flex items-center gap-3">
                                <div className="w-20 aspect-video rounded overflow-hidden shrink-0 bg-[#081F16] dark:bg-[#111111]">
                                  <MediaImage src={a.coverImageUrl} alt={a.headline} className="w-full h-full object-cover" />
                                </div>
                                <div className="min-w-0">
                                  <p className="font-semibold text-sm truncate max-w-[280px]">{a.headline}</p>
                                  <p className="text-[11px] text-[#3A5448] dark:text-[#B3B3B3]">
                                    By {a.author} · {a.readTimeMinutes} {t('detail.readMin')} {a.isFeatured ? '· Featured' : ''}
                                  </p>
                                </div>
                              </div>
                            </td>
                            <td className="px-4 py-3 tabular-nums">
                              {a.category} · {a.publishedDate}
                            </td>
                            <td className="px-4 py-3">
                              <span className={`font-semibold capitalize ${statusColor(a.status)}`}>{a.status}</span>
                            </td>
                            <td className="px-4 py-3 text-end font-mono tabular-nums">
                              {formatCompactNumber(a.viewsCount)}
                            </td>
                            <td className="px-4 py-3">
                              <div className="flex items-center justify-end gap-1">
                                <button
                                  type="button"
                                  onClick={() => onNavigate({ page: 'news-detail', id: a.id })}
                                  className="p-1.5 rounded-lg border border-[#DDE4E0] dark:border-[#2A2A2A] hover:border-[#FF7A00]"
                                >
                                  <ExternalLink className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={async () => {
                                    const next: ContentStatus = a.status === 'published' ? 'unpublished' : 'published';
                                    await updateNewsArticle(a.id, { status: next });
                                    if (a.status !== 'published' && next === 'published') {
                                      await publishAutoContentNotification({
                                        kind: 'news',
                                        targetId: a.id,
                                        title: a.headline,
                                        message: buildNotificationDescription(
                                          a.summary,
                                          `${a.category ? `${a.category} · ` : ''}Read the latest story on dFlix+.`
                                        ),
                                        imageUrl: a.coverImageUrl,
                                      });
                                    }
                                    await syncAll();
                                    onNotify(`Article marked ${next}.`);
                                  }}
                                  className="p-1.5 rounded-lg border border-[#DDE4E0] dark:border-[#2A2A2A] hover:border-[#FF7A00]"
                                >
                                  {a.status === 'published' ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => openNewsForm(a)}
                                  className="p-1.5 rounded-lg border border-[#DDE4E0] dark:border-[#2A2A2A] hover:border-[#FF7A00]"
                                >
                                  <Edit3 className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setConfirmDelete({
                                      title: `Delete article "${a.headline}"?`,
                                      action: async () => {
                                        await deleteNewsArticle(a.id);
                                        await syncAll();
                                        onNotify('Article deleted.');
                                      },
                                    })
                                  }
                                  className="p-1.5 rounded-lg border border-red-500/30 text-red-500 hover:bg-red-500/10"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {activeSection === 'hero' && isContentAdmin && (
            <HeroBannersPanel
              banners={banners}
              movies={movies}
              series={seriesList}
              videos={videos}
              news={news}
              onRefresh={syncAll}
              onNotify={onNotify}
            />
          )}

          {(activeSection === 'categories' || activeSection === 'genres') && isContentAdmin && (
            <TaxonomyPanel
              mode={activeSection}
              categories={categories}
              genres={genres}
              onRefresh={syncAll}
              onNotify={onNotify}
            />
          )}

          {activeSection === 'notifications' && isContentAdmin && (
            <NotificationsPanel
              notifications={notifications}
              movies={movies}
              series={seriesList}
              videos={videos}
              news={news}
              onRefresh={syncAll}
              onNotify={onNotify}
            />
          )}

          {activeSection === 'comments' && isContentAdmin && (
            <CommentsModerationPanel comments={comments} onRefresh={loadAdminData} onNotify={onNotify} />
          )}

          {activeSection === 'admins' && isSuperAdmin && (
            <AdminRolesPanel admins={admins} users={users} onRefresh={loadAdminData} onNotify={onNotify} />
          )}

          {activeSection === 'delta-users' && isSuperAdmin && (
            <DeltaUsersAdminPanel users={users} />
          )}

          {activeSection === 'vip' && isSuperAdmin && (
            <VipAdminPanel plans={vipPlans} users={users} onRefresh={syncAll} onNotify={onNotify} />
          )}

          {activeSection === 'settings' && isSuperAdmin && (
            <SystemSettingsPanel config={config} onRefresh={loadAdminData} onNotify={onNotify} />
          )}
        </main>
      </div>

      {/* MOVIE MODAL */}
      {movieModal.open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm" role="dialog" aria-modal="true">
          <form
            onSubmit={(e) => void handleSaveMovie(e)}
            className="w-full max-w-3xl max-h-[92vh] overflow-y-auto rounded-xl bg-[#FFFFFF] dark:bg-[#181818] border border-[#DDE4E0] dark:border-[#2A2A2A] p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-[#DDE4E0] dark:border-[#2A2A2A] pb-3">
              <h3 className="font-display text-lg font-bold">{movieModal.editing ? 'Edit Movie' : 'Add New Movie'}</h3>
              <button type="button" onClick={() => setMovieModal({ open: false, editing: null })} className="p-1.5 rounded-lg">
                <X className="w-4 h-4" />
              </button>
            </div>
            {formError && <p className="text-xs text-red-500 bg-red-500/10 p-2.5 rounded-lg">{formError}</p>}

            <div className="grid sm:grid-cols-2 gap-3.5">
              <div className="sm:col-span-2 space-y-1">
                <label className="text-xs font-semibold">Title *</label>
                <input required value={mTitle} onChange={(e) => setMTitle(e.target.value)} className={inputCls} />
              </div>
              <div className="sm:col-span-2 space-y-1">
                <label className="text-xs font-semibold">Description</label>
                <textarea rows={3} value={mDesc} onChange={(e) => setMDesc(e.target.value)} className={inputCls} />
              </div>
              <MediaUploadField label="Poster Image (3:4)" value={mPoster} onChange={setMPoster} kind="image" folder="movies/posters" previewAspect="poster" />
              <MediaUploadField label="Landscape Backdrop (16:9)" value={mBackdrop} onChange={setMBackdrop} kind="image" folder="movies/backdrops" previewAspect="landscape" />
              <div className="space-y-1">
                <label className="text-xs font-semibold">Release Year</label>
                <input type="number" min={1900} max={2100} value={mYear} onChange={(e) => setMYear(Number(e.target.value))} className={inputCls} />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-semibold">Duration</label>
                <input value={mDuration} onChange={(e) => setMDuration(e.target.value)} placeholder="1h 52m" className={inputCls} />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-semibold">Genre</label>
                <input value={mGenre} onChange={(e) => setMGenre(e.target.value)} list="movie-genres" className={inputCls} />
                <datalist id="movie-genres">
                  {genres.map((g) => <option key={g.id} value={g.name} />)}
                </datalist>
              </div>
              <div className="space-y-1">
                <label className="text-xs font-semibold">Category</label>
                <input value={mCategory} onChange={(e) => setMCategory(e.target.value)} list="movie-cats" className={inputCls} />
                <datalist id="movie-cats">
                  {categories.filter((c) => c.scope === 'movie' || c.scope === 'all').map((c) => <option key={c.id} value={c.name} />)}
                </datalist>
              </div>
              <div className="space-y-1">
                <label className="text-xs font-semibold">Director</label>
                <input value={mDirector} onChange={(e) => setMDirector(e.target.value)} className={inputCls} />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div className="space-y-1">
                  <label className="text-xs font-semibold">Rating</label>
                  <input value={mRating} onChange={(e) => setMRating(e.target.value)} className={inputCls} />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-semibold">Language</label>
                  <input value={mLanguage} onChange={(e) => setMLanguage(e.target.value)} className={inputCls} />
                </div>
              </div>
              <div className="sm:col-span-2 space-y-1">
                <label className="text-xs font-semibold">Cast (comma-separated)</label>
                <input value={mCast} onChange={(e) => setMCast(e.target.value)} className={inputCls} />
              </div>
              <div className="sm:col-span-2">
                <MediaUploadField label="Main Movie Video Stream (MP4, WebM, HLS .m3u8)" value={mVideo} onChange={setMVideo} kind="video" folder="movies/streams" />
              </div>
              <div className="sm:col-span-2">
                <MediaUploadField label="Trailer URL (MP4, HLS, or YouTube)" value={mTrailer} onChange={setMTrailer} kind="video" folder="movies/trailers" />
              </div>

              {/* Subtitle track builder */}
              <div className="sm:col-span-2 rounded-lg border border-[#DDE4E0] dark:border-[#2A2A2A] p-3 space-y-2 bg-[#F4F6F5]/60 dark:bg-[#0B0B0B]/60">
                <p className="text-xs font-semibold">Subtitle Tracks (WebVTT)</p>
                <div className="grid sm:grid-cols-12 gap-2 items-end">
                  <div className="sm:col-span-2">
                    <input value={subLang} onChange={(e) => setSubLang(e.target.value)} placeholder="en" className={inputCls} />
                  </div>
                  <div className="sm:col-span-3">
                    <input value={subLabel} onChange={(e) => setSubLabel(e.target.value)} placeholder="English" className={inputCls} />
                  </div>
                  <div className="sm:col-span-5">
                    <MediaUploadField label="" value={subUrl} onChange={setSubUrl} kind="subtitle" folder="movies/subtitles" placeholder="Optional .vtt URL" />
                  </div>
                  <div className="sm:col-span-2">
                    <button
                      type="button"
                      onClick={() => {
                        if (!subLabel.trim()) return;
                        setMSubs((prev) => [...prev, formatSubtitleEntry({ lang: subLang || 'en', label: subLabel, url: subUrl })].slice(0, 15));
                        setSubUrl('');
                      }}
                      className="w-full py-2 rounded-lg bg-[#123D2A] dark:bg-[#2A2A2A] text-white text-xs font-semibold hover:bg-[#FF7A00]"
                    >
                      Add
                    </button>
                  </div>
                </div>
                {parseSubtitleTracks(mSubs).map((tr, i) => (
                  <div key={`${tr.lang}_${i}`} className="flex items-center justify-between text-xs px-2.5 py-1 rounded bg-[#FFFFFF] dark:bg-[#181818] border border-[#DDE4E0] dark:border-[#2A2A2A]">
                    <span className="truncate"><strong className="font-mono">{tr.lang}</strong> · {tr.label}</span>
                    <button type="button" onClick={() => setMSubs((p) => p.filter((_, idx) => idx !== i))} className="text-red-500">
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold">{t('admin.status')}</label>
                <select value={mStatus} onChange={(e) => setMStatus(e.target.value as ContentStatus)} className={inputCls}>
                  <option value="published">{t('admin.statusPublished')}</option>
                  <option value="draft">{t('admin.statusDraft')}</option>
                  <option value="unpublished">{t('admin.statusUnpublished')}</option>
                </select>
              </div>
              <div className="flex flex-wrap items-center gap-4 pt-5 text-xs">
                <label className="inline-flex items-center gap-1.5">
                  <input type="checkbox" checked={mTrending} onChange={(e) => setMTrending(e.target.checked)} className="accent-[#FF7A00]" />
                  Trending
                </label>
                <label className="inline-flex items-center gap-1.5">
                  <input type="checkbox" checked={mPopular} onChange={(e) => setMPopular(e.target.checked)} className="accent-[#FF7A00]" />
                  Popular
                </label>
                <label className="inline-flex items-center gap-1.5">
                  <input type="checkbox" checked={mVip} onChange={(e) => setMVip(e.target.checked)} className="accent-[#FF7A00]" />
                  VIP
                </label>
              </div>
            </div>

            <div className="flex justify-end gap-2.5 pt-3 border-t border-[#DDE4E0] dark:border-[#2A2A2A]">
              <button type="button" onClick={() => setMovieModal({ open: false, editing: null })} className="px-4 py-2 rounded-lg text-xs font-semibold border border-[#DDE4E0] dark:border-[#2A2A2A]">
                {t('action.cancel')}
              </button>
              <button type="submit" disabled={saving} className="px-5 py-2 rounded-lg text-xs font-semibold bg-[#FF7A00] hover:bg-[#E56D00] text-white disabled:opacity-50">
                {saving ? t('action.saving') : t('action.save')}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* VIDEO MODAL */}
      {videoModal.open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm" role="dialog" aria-modal="true">
          <form
            onSubmit={(e) => void handleSaveVideo(e)}
            className="w-full max-w-2xl max-h-[92vh] overflow-y-auto rounded-xl bg-[#FFFFFF] dark:bg-[#181818] border border-[#DDE4E0] dark:border-[#2A2A2A] p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-[#DDE4E0] dark:border-[#2A2A2A] pb-3">
              <h3 className="font-display text-lg font-bold">{videoModal.editing ? 'Edit Video' : 'Add Standalone Video'}</h3>
              <button type="button" onClick={() => setVideoModal({ open: false, editing: null })} className="p-1.5 rounded-lg">
                <X className="w-4 h-4" />
              </button>
            </div>
            {formError && <p className="text-xs text-red-500 bg-red-500/10 p-2.5 rounded-lg">{formError}</p>}

            <div className="grid sm:grid-cols-2 gap-3.5">
              <div className="sm:col-span-2 space-y-1">
                <label className="text-xs font-semibold">Title *</label>
                <input required value={vTitle} onChange={(e) => setVTitle(e.target.value)} className={inputCls} />
              </div>
              <div className="sm:col-span-2 space-y-1">
                <label className="text-xs font-semibold">Description</label>
                <textarea rows={3} value={vDesc} onChange={(e) => setVDesc(e.target.value)} className={inputCls} />
              </div>
              <div className="sm:col-span-2">
                <MediaUploadField label="Thumbnail (16:9)" value={vThumb} onChange={setVThumb} kind="image" folder="videos/thumbs" previewAspect="landscape" />
              </div>
              <div className="sm:col-span-2">
                <MediaUploadField label="Video Stream (MP4, WebM, HLS .m3u8)" value={vUrl} onChange={setVUrl} kind="video" folder="videos/streams" />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-semibold">Category</label>
                <input value={vCat} onChange={(e) => setVCat(e.target.value)} list="video-cats" className={inputCls} />
                <datalist id="video-cats">
                  {['Entertainment', 'Documentaries', 'Music Videos', 'Educational Videos', 'Interviews', 'Trailers', 'Short Films', 'Other'].map((c) => (
                    <option key={c} value={c} />
                  ))}
                  {categories.filter((c) => c.scope === 'video' || c.scope === 'all').map((c) => (
                    <option key={c.id} value={c.name} />
                  ))}
                </datalist>
              </div>
              <div className="space-y-1">
                <label className="text-xs font-semibold">Creator / Channel</label>
                <input value={vCreator} onChange={(e) => setVCreator(e.target.value)} className={inputCls} />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-semibold">Duration</label>
                <input value={vDuration} onChange={(e) => setVDuration(e.target.value)} placeholder="12m" className={inputCls} />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-semibold">Upload Date</label>
                <input type="date" value={vDate} onChange={(e) => setVDate(e.target.value)} className={inputCls} />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-semibold">Genre</label>
                <input value={vGenre} onChange={(e) => setVGenre(e.target.value)} className={inputCls} />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-semibold">Content Rating</label>
                <input value={vRating} onChange={(e) => setVRating(e.target.value)} className={inputCls} />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-semibold">{t('admin.status')}</label>
                <select value={vStatus} onChange={(e) => setVStatus(e.target.value as ContentStatus)} className={inputCls}>
                  <option value="published">{t('admin.statusPublished')}</option>
                  <option value="draft">{t('admin.statusDraft')}</option>
                  <option value="unpublished">{t('admin.statusUnpublished')}</option>
                </select>
              </div>
              <div className="flex items-center gap-4 pt-5 text-xs">
                <label className="inline-flex items-center gap-1.5">
                  <input type="checkbox" checked={vTrending} onChange={(e) => setVTrending(e.target.checked)} className="accent-[#FF7A00]" />
                  Trending
                </label>
                <label className="inline-flex items-center gap-1.5">
                  <input type="checkbox" checked={vVip} onChange={(e) => setVVip(e.target.checked)} className="accent-[#FF7A00]" />
                  VIP
                </label>
              </div>
            </div>

            <div className="flex justify-end gap-2.5 pt-3 border-t border-[#DDE4E0] dark:border-[#2A2A2A]">
              <button type="button" onClick={() => setVideoModal({ open: false, editing: null })} className="px-4 py-2 rounded-lg text-xs font-semibold border border-[#DDE4E0] dark:border-[#2A2A2A]">
                {t('action.cancel')}
              </button>
              <button type="submit" disabled={saving} className="px-5 py-2 rounded-lg text-xs font-semibold bg-[#FF7A00] hover:bg-[#E56D00] text-white disabled:opacity-50">
                {saving ? t('action.saving') : t('action.save')}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* FULL EDITORIAL NEWS MODAL */}
      {newsModal.open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-black/80 backdrop-blur-sm" role="dialog" aria-modal="true">
          <div className="w-full max-w-5xl max-h-[94vh] flex flex-col rounded-xl bg-[#FFFFFF] dark:bg-[#181818] border border-[#DDE4E0] dark:border-[#2A2A2A] shadow-2xl overflow-hidden">
            <div className="px-6 py-4 border-b border-[#DDE4E0] dark:border-[#2A2A2A] flex items-center justify-between gap-3 shrink-0">
              <h3 className="font-display text-lg font-bold">
                {newsModal.editing ? 'Edit Editorial Article' : 'New Editorial Article'}
              </h3>
              <button type="button" onClick={() => setNewsModal({ open: false, editing: null })} className="p-1.5 rounded-lg">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-6 space-y-4">
              {formError && <p className="text-xs text-red-500 bg-red-500/10 p-2.5 rounded-lg">{formError}</p>}

              <div className="grid sm:grid-cols-2 gap-3.5">
                <div className="sm:col-span-2 space-y-1">
                  <label className="text-xs font-semibold">Headline *</label>
                  <input required maxLength={240} value={nHeadline} onChange={(e) => setNHeadline(e.target.value)} className={inputCls} />
                </div>
                <div className="sm:col-span-2 space-y-1">
                  <label className="text-xs font-semibold">Short Summary / Standfirst</label>
                  <textarea rows={2} maxLength={600} value={nSummary} onChange={(e) => setNSummary(e.target.value)} className={inputCls} />
                </div>
                <div className="sm:col-span-2">
                  <MediaUploadField label="Cover Image (16:9)" value={nCover} onChange={setNCover} kind="image" folder="news/covers" previewAspect="landscape" />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-semibold">Author</label>
                  <input value={nAuthor} onChange={(e) => setNAuthor(e.target.value)} className={inputCls} />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-semibold">Category</label>
                  <input value={nCat} onChange={(e) => setNCat(e.target.value)} list="news-cats" className={inputCls} />
                  <datalist id="news-cats">
                    {['Festivals', 'Industry News', 'Premieres', 'Interviews', 'Platform Updates', 'Culture'].map((c) => (
                      <option key={c} value={c} />
                    ))}
                    {categories.filter((c) => c.scope === 'news' || c.scope === 'all').map((c) => (
                      <option key={c.id} value={c.name} />
                    ))}
                  </datalist>
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-semibold">Publish Date</label>
                  <input type="date" value={nDate} onChange={(e) => setNDate(e.target.value)} className={inputCls} />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-semibold">Tags (comma-separated)</label>
                  <input value={nTags} onChange={(e) => setNTags(e.target.value)} placeholder="Cinema, Festival, Exclusive" className={inputCls} />
                </div>
                <div className="sm:col-span-2 flex flex-wrap items-center gap-5 text-xs pt-1">
                  <label className="inline-flex items-center gap-1.5 font-medium">
                    <input type="checkbox" checked={nFeatured} onChange={(e) => setNFeatured(e.target.checked)} className="accent-[#FF7A00]" />
                    Featured lead story
                  </label>
                  <label className="inline-flex items-center gap-1.5 font-medium">
                    <input type="checkbox" checked={nTrending} onChange={(e) => setNTrending(e.target.checked)} className="accent-[#FF7A00]" />
                    Trending
                  </label>
                  <div className="inline-flex items-center gap-2 ms-auto">
                    <span className="font-semibold">{t('admin.status')}:</span>
                    <select
                      value={nStatus}
                      onChange={(e) => setNStatus(e.target.value as ContentStatus)}
                      className="rounded-lg border border-[#DDE4E0] dark:border-[#2A2A2A] bg-[#FFFFFF] dark:bg-[#0B0B0B] px-2.5 py-1 text-xs"
                    >
                      <option value="published">{t('admin.statusPublished')}</option>
                      <option value="draft">{t('admin.statusDraft')}</option>
                      <option value="unpublished">{t('admin.statusUnpublished')}</option>
                    </select>
                  </div>
                </div>
              </div>

              <RichTextEditor
                value={nHtml}
                onChange={setNHtml}
                galleryImages={nGallery}
                onGalleryChange={setNGallery}
                draftKey={`dflix_news_draft_${newsModal.editing?.id || 'new'}`}
              />
            </div>

            <div className="px-6 py-3.5 border-t border-[#DDE4E0] dark:border-[#2A2A2A] flex flex-wrap items-center justify-end gap-2.5 shrink-0 bg-[#F4F6F5] dark:bg-[#0B0B0B]">
              <button
                type="button"
                onClick={() => setNewsModal({ open: false, editing: null })}
                className="px-4 py-2 rounded-lg text-xs font-semibold border border-[#DDE4E0] dark:border-[#2A2A2A]"
              >
                {t('action.cancel')}
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() => void handleSaveNews('draft')}
                className="px-4 py-2 rounded-lg text-xs font-semibold border border-[#FF7A00] text-[#FF7A00] hover:bg-[#FF7A00]/10 disabled:opacity-50"
              >
                {t('action.saveDraft')}
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() => void handleSaveNews('published')}
                className="px-5 py-2 rounded-lg text-xs font-semibold bg-[#FF7A00] hover:bg-[#E56D00] text-white disabled:opacity-50"
              >
                {saving ? t('action.saving') : t('action.publish')}
              </button>
            </div>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(confirmDelete)}
        title={confirmDelete?.title || t('admin.confirmDelete')}
        message={t('admin.confirmDeleteBody')}
        loading={saving}
        onCancel={() => setConfirmDelete(null)}
        onConfirm={async () => {
          if (!confirmDelete) return;
          setSaving(true);
          try {
            await confirmDelete.action();
            setConfirmDelete(null);
          } finally {
            setSaving(false);
          }
        }}
      />
    </div>
  );
};
