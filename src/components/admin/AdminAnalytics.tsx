import React, { useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Activity, Clock, Eye, Heart, Info, Monitor, Search, Smartphone, Tablet, UserPlus, Users } from 'lucide-react';
import { useTheme } from '../../context/ThemeContext';
import { useI18n } from '../../i18n/i18nContext';
import { formatCompactNumber, formatSecondsClock, getTodayKeys } from '../../lib/sanitize';
import type {
  AnalyticsSearchLog,
  AnalyticsSession,
  ContentViewRecord,
  DeltaAnalyticsPayload,
  Episode,
  Movie,
  NewsArticle,
  Season,
  Series,
  UserProfile,
  VideoItem,
} from '../../types';

interface AdminAnalyticsProps {
  sessions: AnalyticsSession[];
  searchLogs: AnalyticsSearchLog[];
  contentViews: ContentViewRecord[];
  deltaAnalytics?: DeltaAnalyticsPayload | null;
  users: UserProfile[];
  movies: Movie[];
  series: Series[];
  seasons?: Season[];
  episodes: Episode[];
  videos: VideoItem[];
  news: NewsArticle[];
}

type Period = 'daily' | 'weekly' | 'monthly' | 'yearly';

function toDateKey(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function toMonthKey(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

function shortDateLabel(dateKey: string): string {
  const [, m, d] = dateKey.split('-');
  return `${m}/${d}`;
}

function shortMonthLabel(monthKey: string): string {
  const [y, m] = monthKey.split('-').map(Number);
  if (!y || !m) return monthKey;
  return new Date(y, m - 1, 1).toLocaleString('en-US', { month: 'short' });
}

// Brand-strict palette (NO purple or dark blue)
const DEVICE_COLORS: Record<'desktop' | 'mobile' | 'tablet', string> = {
  desktop: '#FF7A00',
  mobile: '#2E8B57',
  tablet: '#EAB308',
};

export const AdminAnalytics: React.FC<AdminAnalyticsProps> = ({
  sessions,
  searchLogs,
  contentViews,
  deltaAnalytics = null,
  users,
  movies,
  series,
  seasons = [],
  episodes,
  videos,
  news,
}) => {
  const { theme } = useTheme();
  const { t, formatNumber } = useI18n();
  const [period, setPeriod] = useState<Period>('weekly');
  const [selectedSeriesId, setSelectedSeriesId] = useState<string>('all');
  const [selectedSeasonId, setSelectedSeasonId] = useState<string>('all');
  const [episodeSearch, setEpisodeSearch] = useState<string>('');

  const isDark = theme === 'dark';
  const gridStroke = isDark ? '#2A2A2A' : '#DDE4E0';
  const tickFill = isDark ? '#B3B3B3' : '#3A5448';
  const sessionSeriesColor = isDark ? '#B3B3B3' : '#2E8B57';
  const deviceColors: Record<'desktop' | 'mobile' | 'tablet', string> = {
    desktop: DEVICE_COLORS.desktop,
    mobile: isDark ? '#B3B3B3' : DEVICE_COLORS.mobile,
    tablet: DEVICE_COLORS.tablet,
  };
  const tooltipStyle = {
    backgroundColor: isDark ? '#181818' : '#FFFFFF',
    border: `1px solid ${isDark ? '#2A2A2A' : '#DDE4E0'}`,
    borderRadius: '0.5rem',
    color: isDark ? '#FFFFFF' : '#081F16',
    fontSize: '12px',
  };

  const mergedSessions = useMemo<AnalyticsSession[]>(() => {
    const existingIds = new Set(sessions.map((s) => s.id));
    const deltaSessions: AnalyticsSession[] = (deltaAnalytics?.sessions || [])
      .filter((ds) => !existingIds.has(ds.id))
      .map((ds) => {
        const createdMs = Date.parse(ds.createdAtIso || '');
        const createdDate = Number.isFinite(createdMs) ? new Date(createdMs) : new Date();
        return {
          id: ds.id,
          userId: ds.userId || `delta_${ds.did}`,
          visitorId: ds.visitorId || `dv_${ds.did}`,
          dateKey: ds.dateKey,
          monthKey: ds.monthKey,
          yearKey: ds.yearKey,
          deviceCategory: ds.deviceCategory,
          isNewUser: Boolean(ds.isNewUser),
          pageViews: ds.pageViews || 0,
          contentViews: ds.contentViews || 0,
          watchSeconds: ds.watchSeconds || 0,
          createdAt: { toDate: () => createdDate } as unknown as AnalyticsSession['createdAt'],
        };
      });
    return [...sessions, ...deltaSessions];
  }, [deltaAnalytics?.sessions, sessions]);

  const mergedSearchLogs = useMemo<AnalyticsSearchLog[]>(() => {
    const existingIds = new Set(searchLogs.map((l) => l.id));
    const deltaLogs: AnalyticsSearchLog[] = (deltaAnalytics?.searchLogs || [])
      .filter((dl) => !existingIds.has(dl.id))
      .map((dl) => ({
        id: dl.id,
        userId: dl.userId || `delta_${dl.did}`,
        query: dl.query,
        resultsCount: dl.resultsCount || 0,
        dateKey: dl.dateKey,
      }));
    return [...searchLogs, ...deltaLogs];
  }, [deltaAnalytics?.searchLogs, searchLogs]);

  const mergedContentViews = useMemo<ContentViewRecord[]>(() => {
    const existingIds = new Set(contentViews.map((cv) => cv.id));
    const deltaViews: ContentViewRecord[] = (deltaAnalytics?.contentViews || [])
      .filter((dv) => !existingIds.has(dv.id))
      .map((dv) => ({
        id: dv.id,
        userId: dv.userId || `delta_${dv.did}`,
        contentId: dv.contentId,
        contentType: dv.contentType,
      }));
    return [...contentViews, ...deltaViews];
  }, [contentViews, deltaAnalytics?.contentViews]);

  const totalUniqueUsersCount = useMemo(() => {
    const uidSet = new Set(users.map((u) => u.uid));
    (deltaAnalytics?.users || []).forEach((du) => {
      uidSet.add(`delta_${du.did}`);
    });
    return uidSet.size;
  }, [deltaAnalytics?.users, users]);

  const deltaUsersCount = deltaAnalytics?.users?.length || 0;
  const deltaSessionsCount = deltaAnalytics?.sessions?.length || 0;
  const deltaViewsCount = deltaAnalytics?.contentViews?.length || 0;

  const summary = useMemo(() => {
    const now = new Date();
    const { dateKey: todayKey, yearKey } = getTodayKeys();
    const last7Keys = new Set<string>();
    const last30Keys = new Set<string>();
    const last12Months: string[] = [];

    for (let i = 6; i >= 0; i--) {
      const d = new Date(now);
      d.setDate(now.getDate() - i);
      last7Keys.add(toDateKey(d));
    }
    for (let i = 29; i >= 0; i--) {
      const d = new Date(now);
      d.setDate(now.getDate() - i);
      last30Keys.add(toDateKey(d));
    }
    for (let i = 11; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      last12Months.push(toMonthKey(d));
    }

    const activeSet = (list: AnalyticsSession[]) => new Set(list.map((s) => s.userId || s.visitorId)).size;
    const visitorSet = (list: AnalyticsSession[]) => new Set(list.map((s) => s.visitorId || s.userId)).size;

    const todaySessions = mergedSessions.filter((s) => s.dateKey === todayKey);
    const weekSessions = mergedSessions.filter((s) => last7Keys.has(s.dateKey));
    const monthSessions = mergedSessions.filter((s) => last30Keys.has(s.dateKey));
    const yearSessions = mergedSessions.filter((s) => s.yearKey === yearKey || last12Months.includes(s.monthKey));

    const scoped =
      period === 'daily'
        ? todaySessions
        : period === 'weekly'
          ? weekSessions
          : period === 'monthly'
            ? monthSessions
            : yearSessions;

    const uniqueUsers = activeSet(scoped);
    const uniqueVisitors = visitorSet(scoped);
    const newUsers = new Set(scoped.filter((s) => s.isNewUser).map((s) => s.userId || s.visitorId)).size;
    const returningUsers = Math.max(0, uniqueUsers - newUsers);
    const totalPageViews = scoped.reduce((acc, s) => acc + (s.pageViews || 0), 0);
    const totalContentViews = scoped.reduce((acc, s) => acc + (s.contentViews || 0), 0);
    const totalWatchSeconds = scoped.reduce((acc, s) => acc + (s.watchSeconds || 0), 0);

    // Chart buckets
    let chartData: { label: string; activeUsers: number; sessions: number; pageViews: number; newUsers: number }[] = [];

    if (period === 'daily') {
      // Group today's real sessions by 4-hour block or single day bar
      const blocks = ['00h', '04h', '08h', '12h', '16h', '20h'];
      chartData = blocks.map((blk, i) => {
        const startH = i * 4;
        const endH = startH + 4;
        const bucket = todaySessions.filter((s) => {
          const dt = s.createdAt?.toDate ? s.createdAt.toDate() : now;
          const h = dt.getHours();
          return h >= startH && h < endH;
        });
        return {
          label: blk,
          activeUsers: activeSet(bucket),
          sessions: bucket.length,
          pageViews: bucket.reduce((a, b) => a + (b.pageViews || 0), 0),
          newUsers: bucket.filter((b) => b.isNewUser).length,
        };
      });
    } else if (period === 'weekly') {
      chartData = Array.from(last7Keys).map((dk) => {
        const bucket = mergedSessions.filter((s) => s.dateKey === dk);
        return {
          label: shortDateLabel(dk),
          activeUsers: activeSet(bucket),
          sessions: bucket.length,
          pageViews: bucket.reduce((a, b) => a + (b.pageViews || 0), 0),
          newUsers: bucket.filter((b) => b.isNewUser).length,
        };
      });
    } else if (period === 'monthly') {
      chartData = Array.from(last30Keys).map((dk) => {
        const bucket = mergedSessions.filter((s) => s.dateKey === dk);
        return {
          label: shortDateLabel(dk),
          activeUsers: activeSet(bucket),
          sessions: bucket.length,
          pageViews: bucket.reduce((a, b) => a + (b.pageViews || 0), 0),
          newUsers: bucket.filter((b) => b.isNewUser).length,
        };
      });
    } else {
      chartData = last12Months.map((mk) => {
        const bucket = mergedSessions.filter((s) => s.monthKey === mk);
        return {
          label: shortMonthLabel(mk),
          activeUsers: activeSet(bucket),
          sessions: bucket.length,
          pageViews: bucket.reduce((a, b) => a + (b.pageViews || 0), 0),
          newUsers: bucket.filter((b) => b.isNewUser).length,
        };
      });
    }

    // Device breakdown
    const devCounts = { desktop: 0, mobile: 0, tablet: 0 };
    scoped.forEach((s) => {
      if (s.deviceCategory === 'mobile') devCounts.mobile++;
      else if (s.deviceCategory === 'tablet') devCounts.tablet++;
      else devCounts.desktop++;
    });
    const deviceData = (['desktop', 'mobile', 'tablet'] as const)
      .map((key) => ({ name: key.charAt(0).toUpperCase() + key.slice(1), key, value: devCounts[key] }))
      .filter((d) => d.value > 0);

    // Search aggregation
    const searchMap = new Map<string, { query: string; count: number; avgResults: number; totalResults: number }>();
    mergedSearchLogs.forEach((log) => {
      const q = (log.query || '').trim().toLowerCase();
      if (!q) return;
      const existing = searchMap.get(q) || { query: log.query.trim(), count: 0, avgResults: 0, totalResults: 0 };
      existing.count++;
      existing.totalResults += log.resultsCount || 0;
      existing.avgResults = Math.round(existing.totalResults / existing.count);
      searchMap.set(q, existing);
    });
    const topSearches = Array.from(searchMap.values())
      .sort((a, b) => b.count - a.count)
      .slice(0, 8);

    const seriesTitleMap = new Map(series.map((s) => [s.id, s.title]));

    // Completion & avg watch rates
    const completionRows = [
      ...movies.map((m) => ({
        id: m.id,
        title: m.title,
        type: 'Movie',
        views: m.viewsCount || 0,
        completions: m.completionsCount || 0,
        watchSec: m.totalWatchSeconds || 0,
      })),
      ...videos.map((v) => ({
        id: v.id,
        title: v.title,
        type: 'Video',
        views: v.viewsCount || 0,
        completions: v.completionsCount || 0,
        watchSec: v.totalWatchSeconds || 0,
      })),
      ...episodes.map((e) => ({
        id: e.id,
        title: `${seriesTitleMap.get(e.seriesId) || 'Series'} · S${e.seasonNumber}E${e.episodeNumber}: ${e.title}`,
        type: 'Episode',
        views: e.viewsCount || 0,
        completions: e.completionsCount || 0,
        watchSec: e.totalWatchSeconds || 0,
      })),
    ]
      .sort((a, b) => b.views - a.views || b.watchSec - a.watchSec)
      .slice(0, 8);

    // Verified unique view breakdown (newly tracked /contentViews vs preserved total viewsCount)
    const uniqueRecordCounts = { movie: 0, series: 0, episode: 0, video: 0, news: 0 };
    mergedContentViews.forEach((cv) => {
      if (cv.contentType === 'movie') uniqueRecordCounts.movie++;
      else if (cv.contentType === 'series') uniqueRecordCounts.series++;
      else if (cv.contentType === 'episode') uniqueRecordCounts.episode++;
      else if (cv.contentType === 'video') uniqueRecordCounts.video++;
      else if (cv.contentType === 'news') uniqueRecordCounts.news++;
    });

    const movieUnique = Math.max(
      uniqueRecordCounts.movie,
      movies.reduce((acc, m) => acc + (m.uniqueViewsCount || 0), 0)
    );
    const seriesUnique = Math.max(
      uniqueRecordCounts.series,
      series.reduce((acc, s) => acc + (s.uniqueViewsCount || 0), 0)
    );
    const episodeUnique = Math.max(
      uniqueRecordCounts.episode,
      episodes.reduce((acc, e) => acc + (e.uniqueViewsCount || 0), 0)
    );
    const videoUnique = Math.max(
      uniqueRecordCounts.video,
      videos.reduce((acc, v) => acc + (v.uniqueViewsCount || 0), 0)
    );
    const newsUnique = Math.max(
      uniqueRecordCounts.news,
      news.reduce((acc, n) => acc + (n.uniqueViewsCount || 0), 0)
    );

    const movieTotal = movies.reduce((acc, m) => acc + (m.viewsCount || 0), 0);
    const seriesTotal = series.reduce((acc, s) => acc + (s.viewsCount || 0), 0);
    const episodeTotal = episodes.reduce((acc, e) => acc + (e.viewsCount || 0), 0);
    const videoTotal = videos.reduce((acc, v) => acc + (v.viewsCount || 0), 0);
    const newsTotal = news.reduce((acc, n) => acc + (n.viewsCount || 0), 0);
    const totalCombinedContentViews = movieTotal + seriesTotal + episodeTotal + videoTotal + newsTotal;
    const totalTrackedUniqueViews = movieUnique + seriesUnique + episodeUnique + videoUnique + newsUnique;

    return {
      dau: activeSet(todaySessions),
      wau: activeSet(weekSessions),
      mau: activeSet(monthSessions),
      yau: activeSet(yearSessions),
      uniqueUsers,
      uniqueVisitors,
      newUsers,
      returningUsers,
      sessionsCount: scoped.length,
      totalPageViews,
      totalContentViews,
      totalWatchSeconds,
      chartData,
      deviceData,
      topSearches,
      completionRows,
      uniqueBreakdown: [
        {
          label: 'Movies',
          trackedUnique: movieUnique,
          totalViews: movieTotal,
          historicalBase: Math.max(0, movieTotal - movieUnique),
        },
        {
          label: 'TV Series',
          trackedUnique: seriesUnique,
          totalViews: seriesTotal,
          historicalBase: Math.max(0, seriesTotal - seriesUnique),
        },
        {
          label: 'Episodes',
          trackedUnique: episodeUnique,
          totalViews: episodeTotal,
          historicalBase: Math.max(0, episodeTotal - episodeUnique),
        },
        {
          label: 'Videos',
          trackedUnique: videoUnique,
          totalViews: videoTotal,
          historicalBase: Math.max(0, videoTotal - videoUnique),
        },
        {
          label: 'News Articles',
          trackedUnique: newsUnique,
          totalViews: newsTotal,
          historicalBase: Math.max(0, newsTotal - newsUnique),
        },
      ],
      totalCombinedContentViews,
      totalTrackedUniqueViews,
      totalHistoricalBase: Math.max(0, totalCombinedContentViews - totalTrackedUniqueViews),
      topMovies: [...movies].sort((a, b) => b.viewsCount - a.viewsCount).slice(0, 5),
      topSeries: [...series].sort((a, b) => b.viewsCount - a.viewsCount).slice(0, 5),
      topEpisodes: [...episodes]
        .sort((a, b) => b.viewsCount - a.viewsCount || (b.likesCount || 0) - (a.likesCount || 0))
        .slice(0, 5)
        .map((e) => ({ ...e, seriesTitle: seriesTitleMap.get(e.seriesId) || 'Series' })),
      topLikedEpisodes: [...episodes]
        .sort((a, b) => (b.likesCount || 0) - (a.likesCount || 0) || b.viewsCount - a.viewsCount)
        .slice(0, 5)
        .map((e) => ({ ...e, seriesTitle: seriesTitleMap.get(e.seriesId) || 'Series' })),
      topVideos: [...videos].sort((a, b) => b.viewsCount - a.viewsCount).slice(0, 5),
      topNews: [...news].sort((a, b) => b.viewsCount - a.viewsCount).slice(0, 5),
    };
  }, [episodes, mergedContentViews, mergedSearchLogs, mergedSessions, movies, news, period, series, videos]);

  const episodeAnalytics = useMemo(() => {
    const seriesMap = new Map(series.map((s) => [s.id, s]));
    const seasonMap = new Map(seasons.map((s) => [s.id, s]));
    const sortedSeries = [...series].sort((a, b) => a.title.localeCompare(b.title));

    const availableSeasons = seasons
      .filter((sn) => selectedSeriesId === 'all' || sn.seriesId === selectedSeriesId)
      .sort((a, b) => {
        const sA = seriesMap.get(a.seriesId)?.title || '';
        const sB = seriesMap.get(b.seriesId)?.title || '';
        if (sA !== sB) return sA.localeCompare(sB);
        return a.seasonNumber - b.seasonNumber;
      });

    const term = episodeSearch.trim().toLowerCase();
    const filtered = episodes.filter((ep) => {
      if (selectedSeriesId !== 'all' && ep.seriesId !== selectedSeriesId) return false;
      if (selectedSeasonId !== 'all' && ep.seasonId !== selectedSeasonId) return false;
      if (!term) return true;
      const parentSeries = seriesMap.get(ep.seriesId)?.title || '';
      const parentSeason = seasonMap.get(ep.seasonId)?.title || `Season ${ep.seasonNumber}`;
      const code = `s${ep.seasonNumber}e${ep.episodeNumber}`;
      return (
        ep.title.toLowerCase().includes(term) ||
        parentSeries.toLowerCase().includes(term) ||
        parentSeason.toLowerCase().includes(term) ||
        code.includes(term)
      );
    });

    interface EpisodeGroup {
      key: string;
      seriesId: string;
      seriesTitle: string;
      seasonId: string;
      seasonNumber: number;
      seasonTitle: string;
      totalViews: number;
      totalUniqueViews: number;
      totalLikes: number;
      episodes: Episode[];
    }

    const groupMap = new Map<string, EpisodeGroup>();
    filtered.forEach((ep) => {
      const key = `${ep.seriesId}__${ep.seasonId}`;
      const sTitle = seriesMap.get(ep.seriesId)?.title || 'Series';
      const snObj = seasonMap.get(ep.seasonId);
      const snTitle = snObj?.title || `Season ${ep.seasonNumber}`;
      const existing = groupMap.get(key) || {
        key,
        seriesId: ep.seriesId,
        seriesTitle: sTitle,
        seasonId: ep.seasonId,
        seasonNumber: snObj?.seasonNumber || ep.seasonNumber,
        seasonTitle: snTitle,
        totalViews: 0,
        totalUniqueViews: 0,
        totalLikes: 0,
        episodes: [],
      };
      existing.totalViews += ep.viewsCount || 0;
      existing.totalUniqueViews += ep.uniqueViewsCount ?? ep.viewsCount ?? 0;
      existing.totalLikes += ep.likesCount || 0;
      existing.episodes.push(ep);
      groupMap.set(key, existing);
    });

    const groups = Array.from(groupMap.values())
      .map((g) => ({
        ...g,
        episodes: [...g.episodes].sort((a, b) =>
          a.sortOrder !== b.sortOrder ? a.sortOrder - b.sortOrder : a.episodeNumber - b.episodeNumber
        ),
      }))
      .sort((a, b) => {
        if (a.seriesTitle !== b.seriesTitle) return a.seriesTitle.localeCompare(b.seriesTitle);
        return a.seasonNumber - b.seasonNumber;
      });

    return {
      sortedSeries,
      availableSeasons,
      seriesMap,
      groups,
      totalEpisodes: filtered.length,
      totalViews: filtered.reduce((acc, e) => acc + (e.viewsCount || 0), 0),
      totalUniqueViews: filtered.reduce((acc, e) => acc + (e.uniqueViewsCount ?? 0), 0),
      totalLikes: filtered.reduce((acc, e) => acc + (e.likesCount || 0), 0),
    };
  }, [episodeSearch, episodes, seasons, selectedSeasonId, selectedSeriesId, series]);

  const retentionPct =
    summary.uniqueUsers > 0 ? Math.round((summary.returningUsers / summary.uniqueUsers) * 100) : 0;

  return (
    <div className="space-y-6">
      {/* Header & Period Switcher */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-2xl font-bold">{t('admin.analytics')}</h2>
          <p className="text-xs text-[#3A5448] dark:text-[#B3B3B3] mt-0.5">
            Live deduplicated telemetry aggregated from Cloud Firestore
            {deltaAnalytics
              ? ` and Delta Mini App (${formatNumber(deltaUsersCount)} users, ${formatNumber(deltaSessionsCount)} sessions, ${formatNumber(deltaViewsCount)} unique views).`
              : ' records.'}
          </p>
        </div>
        <div className="inline-flex p-1 rounded-lg bg-[#F4F6F5] dark:bg-[#181818] border border-[#DDE4E0] dark:border-[#2A2A2A] self-start">
          {(
            [
              ['daily', t('admin.periodDaily')],
              ['weekly', t('admin.periodWeekly')],
              ['monthly', t('admin.periodMonthly')],
              ['yearly', t('admin.periodYearly')],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setPeriod(key)}
              className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors ${
                period === key ? 'bg-[#FF7A00] text-white' : 'text-[#3A5448] dark:text-[#B3B3B3] hover:text-[#081F16] dark:hover:text-white'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* Period KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-3.5">
        {[
          { label: t('admin.totalUsers'), value: formatNumber(totalUniqueUsersCount), icon: Users },
          { label: 'Unique Active', value: formatNumber(summary.uniqueUsers), icon: Activity },
          { label: 'Unique Visitors', value: formatNumber(summary.uniqueVisitors), icon: Eye },
          { label: 'New Signups', value: formatNumber(summary.newUsers), icon: UserPlus },
          { label: 'Returning Rate', value: `${retentionPct}%`, icon: Users },
          {
            label: 'Watch Time',
            value:
              summary.totalWatchSeconds >= 3600
                ? `${(summary.totalWatchSeconds / 3600).toFixed(1)}h`
                : formatSecondsClock(summary.totalWatchSeconds),
            icon: Clock,
          },
        ].map((kpi) => {
          const Icon = kpi.icon;
          return (
            <div
              key={kpi.label}
              className="rounded-xl border border-[#DDE4E0] dark:border-[#2A2A2A] bg-[#FFFFFF] dark:bg-[#181818] p-4"
            >
              <div className="flex items-center justify-between text-[#3A5448] dark:text-[#B3B3B3]">
                <span className="text-[11px] font-medium uppercase tracking-wide">{kpi.label}</span>
                <Icon className="w-4 h-4 text-[#FF7A00]" />
              </div>
              <p className="mt-2 font-display text-2xl font-bold tabular-nums">{kpi.value}</p>
            </div>
          );
        })}
      </div>

      {/* DAU / WAU / MAU / YAU strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3.5">
        {[
          { label: t('admin.dau'), val: summary.dau, sub: 'Today' },
          { label: t('admin.wau'), val: summary.wau, sub: 'Last 7 days' },
          { label: t('admin.mau'), val: summary.mau, sub: 'Last 30 days' },
          { label: t('admin.yau'), val: summary.yau, sub: 'Last 12 months' },
        ].map((item) => (
          <div
            key={item.label}
            className="rounded-xl border border-[#DDE4E0] dark:border-[#2A2A2A] bg-[#F4F6F5] dark:bg-[#0B0B0B] px-4 py-3 flex items-center justify-between"
          >
            <div>
              <p className="text-xs font-semibold">{item.label}</p>
              <p className="text-[11px] text-[#3A5448] dark:text-[#B3B3B3]">{item.sub}</p>
            </div>
            <span className="font-display text-xl font-bold text-[#FF7A00] tabular-nums">
              {formatNumber(item.val)}
            </span>
          </div>
        ))}
      </div>

      {/* Main Charts Row */}
      <div className="grid lg:grid-cols-3 gap-5">
        <div className="lg:col-span-2 rounded-xl border border-[#DDE4E0] dark:border-[#2A2A2A] bg-[#FFFFFF] dark:bg-[#181818] p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="font-display text-base font-bold">Active Users & Sessions</h3>
              <p className="text-xs text-[#3A5448] dark:text-[#B3B3B3] tabular-nums">
                {formatNumber(summary.sessionsCount)} sessions · {formatNumber(summary.totalPageViews)} page views ·{' '}
                {formatNumber(summary.totalContentViews)} content plays
              </p>
            </div>
            <div className="flex items-center gap-4 text-[11px]">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-sm bg-[#FF7A00]" />
                Active Users
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-sm bg-[#2E8B57] dark:bg-[#B3B3B3]" />
                Sessions
              </span>
            </div>
          </div>

          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              {period === 'yearly' || period === 'daily' ? (
                <BarChart data={summary.chartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} vertical={false} />
                  <XAxis dataKey="label" tick={{ fill: tickFill, fontSize: 11 }} axisLine={false} tickLine={false} />
                  <YAxis allowDecimals={false} tick={{ fill: tickFill, fontSize: 11 }} axisLine={false} tickLine={false} width={32} />
                  <Tooltip contentStyle={tooltipStyle} />
                  <Bar dataKey="activeUsers" name="Active Users" fill="#FF7A00" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="sessions" name="Sessions" fill={sessionSeriesColor} radius={[4, 4, 0, 0]} />
                </BarChart>
              ) : (
                <AreaChart data={summary.chartData}>
                  <defs>
                    <linearGradient id="dflixOrangeFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#FF7A00" stopOpacity={0.35} />
                      <stop offset="95%" stopColor="#FF7A00" stopOpacity={0} />
                    </linearGradient>
                    <linearGradient id="dflixGreenFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor={sessionSeriesColor} stopOpacity={0.3} />
                      <stop offset="95%" stopColor={sessionSeriesColor} stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} vertical={false} />
                  <XAxis dataKey="label" tick={{ fill: tickFill, fontSize: 11 }} axisLine={false} tickLine={false} />
                  <YAxis allowDecimals={false} tick={{ fill: tickFill, fontSize: 11 }} axisLine={false} tickLine={false} width={32} />
                  <Tooltip contentStyle={tooltipStyle} />
                  <Area type="monotone" dataKey="activeUsers" name="Active Users" stroke="#FF7A00" strokeWidth={2} fill="url(#dflixOrangeFill)" />
                  <Area type="monotone" dataKey="sessions" name="Sessions" stroke={sessionSeriesColor} strokeWidth={2} fill="url(#dflixGreenFill)" />
                </AreaChart>
              )}
            </ResponsiveContainer>
          </div>
        </div>

        {/* Device Breakdown */}
        <div className="rounded-xl border border-[#DDE4E0] dark:border-[#2A2A2A] bg-[#FFFFFF] dark:bg-[#181818] p-5 flex flex-col justify-between">
          <div>
            <h3 className="font-display text-base font-bold">Device Categories</h3>
            <p className="text-xs text-[#3A5448] dark:text-[#B3B3B3]">Sessions by viewport form factor</p>
          </div>

          {summary.deviceData.length > 0 ? (
            <>
              <div className="h-44 w-full my-2">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={summary.deviceData}
                      dataKey="value"
                      nameKey="name"
                      innerRadius={44}
                      outerRadius={68}
                      paddingAngle={3}
                    >
                      {summary.deviceData.map((entry) => (
                        <Cell key={entry.key} fill={deviceColors[entry.key]} />
                      ))}
                    </Pie>
                    <Tooltip contentStyle={tooltipStyle} />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <div className="space-y-2 text-xs">
                {summary.deviceData.map((d) => {
                  const pct = summary.sessionsCount > 0 ? Math.round((d.value / summary.sessionsCount) * 100) : 0;
                  const DevIcon = d.key === 'mobile' ? Smartphone : d.key === 'tablet' ? Tablet : Monitor;
                  return (
                    <div key={d.key} className="flex items-center justify-between">
                      <span className="inline-flex items-center gap-2">
                        <span className="w-2.5 h-2.5 rounded-sm" style={{ backgroundColor: deviceColors[d.key] }} />
                        <DevIcon className="w-3.5 h-3.5 text-[#3A5448] dark:text-[#B3B3B3]" />
                        {d.name}
                      </span>
                      <span className="font-mono tabular-nums font-semibold">
                        {d.value} ({pct}%)
                      </span>
                    </div>
                  );
                })}
              </div>
            </>
          ) : (
            <div className="py-16 text-center text-xs text-[#3A5448] dark:text-[#B3B3B3]">
              No session records in this period yet.
            </div>
          )}
        </div>
      </div>

      {/* Completion Rates & Top Searches */}
      <div className="grid lg:grid-cols-3 gap-5">
        <div className="lg:col-span-2 rounded-xl border border-[#DDE4E0] dark:border-[#2A2A2A] bg-[#FFFFFF] dark:bg-[#181818] overflow-hidden">
          <div className="px-5 py-4 border-b border-[#DDE4E0] dark:border-[#2A2A2A]">
            <h3 className="font-display text-base font-bold">Watch Duration & Completion Rates</h3>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-start">
              <thead className="bg-[#F4F6F5] dark:bg-[#111111] text-[#3A5448] dark:text-[#B3B3B3] uppercase tracking-wider text-[10px]">
                <tr>
                  <th className="px-4 py-2.5 text-start">Title</th>
                  <th className="px-4 py-2.5 text-start">Type</th>
                  <th className="px-4 py-2.5 text-end">Views</th>
                  <th className="px-4 py-2.5 text-end">Avg Watch</th>
                  <th className="px-4 py-2.5 text-end">Completion</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#DDE4E0] dark:divide-[#2A2A2A]/70">
                {summary.completionRows.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-4 py-8 text-center text-[#3A5448] dark:text-[#B3B3B3]">
                      {t('admin.noRecords')}
                    </td>
                  </tr>
                ) : (
                  summary.completionRows.map((row) => {
                    const avgSec = row.views > 0 ? Math.round(row.watchSec / row.views) : 0;
                    const compPct = row.views > 0 ? Math.min(100, Math.round((row.completions / row.views) * 100)) : 0;
                    return (
                      <tr key={`${row.type}_${row.id}`} className="hover:bg-[#F4F6F5]/60 dark:hover:bg-[#202020]/40">
                        <td className="px-4 py-2.5 font-medium max-w-[260px] truncate">{row.title}</td>
                        <td className="px-4 py-2.5 text-[#3A5448] dark:text-[#B3B3B3]">{row.type}</td>
                        <td className="px-4 py-2.5 text-end font-mono tabular-nums">{formatCompactNumber(row.views)}</td>
                        <td className="px-4 py-2.5 text-end font-mono tabular-nums">{formatSecondsClock(avgSec)}</td>
                        <td className="px-4 py-2.5 text-end font-mono tabular-nums text-[#FF7A00] font-semibold">
                          {compPct}%
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>

        <div className="rounded-xl border border-[#DDE4E0] dark:border-[#2A2A2A] bg-[#FFFFFF] dark:bg-[#181818] overflow-hidden">
          <div className="px-5 py-4 border-b border-[#DDE4E0] dark:border-[#2A2A2A] flex items-center gap-2">
            <Search className="w-4 h-4 text-[#FF7A00]" />
            <h3 className="font-display text-base font-bold">Top Search Activity</h3>
          </div>
          <div className="divide-y divide-[#DDE4E0] dark:divide-[#2A2A2A]/70">
            {summary.topSearches.length === 0 ? (
              <p className="px-5 py-10 text-center text-xs text-[#3A5448] dark:text-[#B3B3B3]">
                No logged searches yet.
              </p>
            ) : (
              summary.topSearches.map((item) => (
                <div key={item.query.toLowerCase()} className="px-5 py-3 flex items-center justify-between gap-2 text-xs">
                  <div className="min-w-0">
                    <p className="font-medium truncate">{item.query}</p>
                    <p className="text-[11px] text-[#3A5448] dark:text-[#B3B3B3] tabular-nums">
                      Avg {item.avgResults} results
                    </p>
                  </div>
                  <span className="font-mono tabular-nums font-semibold text-[#FF7A00] shrink-0">
                    {item.count}×
                  </span>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* Category Leaderboards */}
      <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-4">
        {[
          {
            title: 'Most Viewed Movies',
            rows: summary.topMovies.map((m) => ({
              id: m.id,
              name: m.title,
              sub: m.genre,
              metric: formatCompactNumber(m.viewsCount),
            })),
          },
          {
            title: 'Most Watched Series',
            rows: summary.topSeries.map((s) => ({
              id: s.id,
              name: s.title,
              sub: `${s.seasonsCount}S · ${s.episodesCount}E`,
              metric: formatCompactNumber(s.viewsCount),
            })),
          },
          {
            title: 'Most Watched Episodes',
            rows: summary.topEpisodes.map((e) => ({
              id: e.id,
              name: `S${e.seasonNumber}E${e.episodeNumber} · ${e.title}`,
              sub: `${e.seriesTitle} · ${formatCompactNumber(e.likesCount || 0)} likes`,
              metric: `${formatCompactNumber(e.viewsCount)} views`,
            })),
          },
          {
            title: 'Most Liked Episodes',
            rows: summary.topLikedEpisodes.map((e) => ({
              id: e.id,
              name: `S${e.seasonNumber}E${e.episodeNumber} · ${e.title}`,
              sub: `${e.seriesTitle} · ${formatCompactNumber(e.viewsCount)} views`,
              metric: `${formatCompactNumber(e.likesCount || 0)} likes`,
            })),
          },
          {
            title: 'Most Viewed Videos',
            rows: summary.topVideos.map((v) => ({
              id: v.id,
              name: v.title,
              sub: v.category,
              metric: formatCompactNumber(v.viewsCount),
            })),
          },
          {
            title: 'Most Read News Articles',
            rows: summary.topNews.map((n) => ({
              id: n.id,
              name: n.headline,
              sub: n.category,
              metric: formatCompactNumber(n.viewsCount),
            })),
          },
        ].map((board) => (
          <div
            key={board.title}
            className="rounded-xl border border-[#DDE4E0] dark:border-[#2A2A2A] bg-[#FFFFFF] dark:bg-[#181818] overflow-hidden"
          >
            <div className="px-4 py-3 border-b border-[#DDE4E0] dark:border-[#2A2A2A]">
              <h4 className="text-xs font-bold uppercase tracking-wider text-[#3A5448] dark:text-[#B3B3B3]">
                {board.title}
              </h4>
            </div>
            <div className="divide-y divide-[#DDE4E0] dark:divide-[#2A2A2A]/60">
              {board.rows.length === 0 ? (
                <p className="px-4 py-6 text-center text-xs text-[#3A5448] dark:text-[#B3B3B3]">No titles yet.</p>
              ) : (
                board.rows.map((r, i) => (
                  <div key={r.id} className="px-4 py-2.5 flex items-center justify-between gap-2 text-xs">
                    <div className="min-w-0 flex items-center gap-2.5">
                      <span className="font-mono text-[11px] text-[#3A5448] dark:text-[#B3B3B3] w-4 tabular-nums">
                        {i + 1}.
                      </span>
                      <div className="min-w-0">
                        <p className="font-medium truncate">{r.name}</p>
                        <p className="text-[10px] text-[#3A5448] dark:text-[#B3B3B3] truncate">{r.sub}</p>
                      </div>
                    </div>
                    <span className="font-mono tabular-nums font-semibold shrink-0">
                      {r.metric}
                    </span>
                  </div>
                ))
              )}
            </div>
          </div>
        ))}
      </div>

      {/* Individual Episode Analytics Breakdown (Grouped by Series & Season) */}
      <div className="rounded-xl border border-[#DDE4E0] dark:border-[#2A2A2A] bg-[#FFFFFF] dark:bg-[#181818] p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div>
            <h3 className="font-display text-base font-bold">Episode Analytics by Series &amp; Season</h3>
            <p className="text-xs text-[#3A5448] dark:text-[#B3B3B3]">
              Individual Episode unique views, likes, and completion metrics organized under each parent Series and Season without mixing Series or Season totals.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3 text-xs font-mono tabular-nums text-[#3A5448] dark:text-[#B3B3B3] shrink-0">
            <span>
              Episodes: <strong className="text-[#081F16] dark:text-white">{formatNumber(episodeAnalytics.totalEpisodes)}</strong>
            </span>
            <span aria-hidden="true">·</span>
            <span className="inline-flex items-center gap-1">
              <Eye className="w-3.5 h-3.5 text-[#FF7A00]" />
              Views: <strong className="text-[#FF7A00]">{formatNumber(episodeAnalytics.totalViews)}</strong>
            </span>
            <span aria-hidden="true">·</span>
            <span className="inline-flex items-center gap-1">
              <Heart className="w-3.5 h-3.5 text-[#FF7A00]" />
              Likes: <strong className="text-[#081F16] dark:text-white">{formatNumber(episodeAnalytics.totalLikes)}</strong>
            </span>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <select
            aria-label="Filter episodes by series"
            value={selectedSeriesId}
            onChange={(e) => {
              setSelectedSeriesId(e.target.value);
              setSelectedSeasonId('all');
            }}
            className="w-full px-3 py-2 rounded-lg bg-[#F4F6F5] dark:bg-[#0B0B0B] border border-[#DDE4E0] dark:border-[#2A2A2A] text-xs font-medium focus:outline-none focus:border-[#FF7A00]"
          >
            <option value="all">All Series ({episodeAnalytics.sortedSeries.length})</option>
            {episodeAnalytics.sortedSeries.map((s) => (
              <option key={s.id} value={s.id}>
                {s.title}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter episodes by season"
            value={selectedSeasonId}
            onChange={(e) => setSelectedSeasonId(e.target.value)}
            className="w-full px-3 py-2 rounded-lg bg-[#F4F6F5] dark:bg-[#0B0B0B] border border-[#DDE4E0] dark:border-[#2A2A2A] text-xs font-medium focus:outline-none focus:border-[#FF7A00]"
          >
            <option value="all">All Seasons ({episodeAnalytics.availableSeasons.length})</option>
            {episodeAnalytics.availableSeasons.map((sn) => {
              const sTitle = episodeAnalytics.seriesMap.get(sn.seriesId)?.title;
              const prefix = selectedSeriesId === 'all' && sTitle ? `${sTitle} · ` : '';
              return (
                <option key={sn.id} value={sn.id}>
                  {prefix}Season {sn.seasonNumber}{sn.title ? `: ${sn.title}` : ''}
                </option>
              );
            })}
          </select>

          <div className="relative">
            <Search className="w-3.5 h-3.5 text-[#3A5448] dark:text-[#B3B3B3] absolute start-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={episodeSearch}
              onChange={(e) => setEpisodeSearch(e.target.value)}
              placeholder="Search episode, series, or S1E1..."
              className="w-full ps-8 pe-3 py-2 rounded-lg bg-[#F4F6F5] dark:bg-[#0B0B0B] border border-[#DDE4E0] dark:border-[#2A2A2A] text-xs focus:outline-none focus:border-[#FF7A00]"
            />
          </div>
        </div>

        {episodeAnalytics.groups.length === 0 ? (
          <div className="py-10 text-center text-xs text-[#3A5448] dark:text-[#B3B3B3] border border-dashed border-[#DDE4E0] dark:border-[#2A2A2A] rounded-lg">
            No episodes match the selected Series or Season filter.
          </div>
        ) : (
          <div className="space-y-4">
            {episodeAnalytics.groups.map((group) => (
              <div
                key={group.key}
                className="rounded-lg border border-[#DDE4E0] dark:border-[#2A2A2A] overflow-hidden"
              >
                <div className="px-4 py-2.5 bg-[#F4F6F5] dark:bg-[#111111] border-b border-[#DDE4E0] dark:border-[#2A2A2A] flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div className="min-w-0 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs">
                    <span className="font-display font-bold text-[#081F16] dark:text-white truncate">
                      {group.seriesTitle}
                    </span>
                    <span className="text-[#3A5448] dark:text-[#B3B3B3]">·</span>
                    <span className="font-semibold text-[#FF7A00]">
                      Season {group.seasonNumber}
                      {group.seasonTitle && group.seasonTitle.toLowerCase() !== `season ${group.seasonNumber}`
                        ? `: ${group.seasonTitle}`
                        : ''}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-3 text-[11px] font-mono tabular-nums text-[#3A5448] dark:text-[#B3B3B3] shrink-0">
                    <span>{group.episodes.length} eps</span>
                    <span>·</span>
                    <span>{formatNumber(group.totalViews)} views</span>
                    <span>·</span>
                    <span>{formatNumber(group.totalLikes)} likes</span>
                  </div>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-xs text-start">
                    <thead className="bg-[#FFFFFF] dark:bg-[#161616] text-[#3A5448] dark:text-[#B3B3B3] uppercase tracking-wider text-[10px] border-b border-[#DDE4E0] dark:border-[#2A2A2A]">
                      <tr>
                        <th className="px-4 py-2 text-start">Episode</th>
                        <th className="px-4 py-2 text-start">Parent Series &amp; Season</th>
                        <th className="px-4 py-2 text-end">Views</th>
                        <th className="px-4 py-2 text-end">Likes</th>
                        <th className="px-4 py-2 text-end">Avg Watch</th>
                        <th className="px-4 py-2 text-end">Completion</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#DDE4E0] dark:divide-[#2A2A2A]/70">
                      {group.episodes.map((ep) => {
                        const epViews = ep.viewsCount || 0;
                        const epLikes = ep.likesCount || 0;
                        const avgSec = epViews > 0 ? Math.round((ep.totalWatchSeconds || 0) / epViews) : 0;
                        const compPct =
                          epViews > 0 ? Math.min(100, Math.round(((ep.completionsCount || 0) / epViews) * 100)) : 0;
                        return (
                          <tr key={ep.id} className="hover:bg-[#F4F6F5]/60 dark:hover:bg-[#202020]/40">
                            <td className="px-4 py-2.5 font-medium max-w-[240px]">
                              <div className="flex items-center gap-2 min-w-0">
                                <span className="font-mono text-[11px] font-semibold text-[#FF7A00] shrink-0">
                                  E{String(ep.episodeNumber).padStart(2, '0')}
                                </span>
                                <span className="truncate">{ep.title}</span>
                                {ep.status !== 'published' && (
                                  <span className="text-[10px] uppercase tracking-wide text-[#3A5448] dark:text-[#B3B3B3] shrink-0">
                                    ({ep.status})
                                  </span>
                                )}
                              </div>
                            </td>
                            <td className="px-4 py-2.5 text-[#3A5448] dark:text-[#B3B3B3] max-w-[220px] truncate">
                              {group.seriesTitle} · S{group.seasonNumber}
                            </td>
                            <td className="px-4 py-2.5 text-end font-mono tabular-nums font-semibold">
                              {formatNumber(epViews)}
                              {ep.uniqueViewsCount !== undefined && ep.uniqueViewsCount !== epViews && (
                                <span className="block text-[10px] font-normal text-[#3A5448] dark:text-[#B3B3B3]">
                                  {formatNumber(ep.uniqueViewsCount)} unique
                                </span>
                              )}
                            </td>
                            <td className="px-4 py-2.5 text-end font-mono tabular-nums font-semibold text-[#FF7A00]">
                              {formatNumber(epLikes)}
                            </td>
                            <td className="px-4 py-2.5 text-end font-mono tabular-nums">
                              {formatSecondsClock(avgSec)}
                            </td>
                            <td className="px-4 py-2.5 text-end font-mono tabular-nums font-semibold">
                              {compPct}%
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Verified Unique View Tracking Breakdown (New Unique Views vs Preserved Historical Totals) */}
      <div className="rounded-xl border border-[#DDE4E0] dark:border-[#2A2A2A] bg-[#FFFFFF] dark:bg-[#181818] p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h3 className="font-display text-base font-bold">Verified Unique Views by Content Type</h3>
            <p className="text-xs text-[#3A5448] dark:text-[#B3B3B3]">
              Database-enforced unique views (1 per verified user after 1s continuous page visibility) separated from preserved historical view totals.
            </p>
          </div>
          <div className="text-xs font-mono tabular-nums text-[#3A5448] dark:text-[#B3B3B3] shrink-0">
            Unique: <span className="text-[#FF7A00] font-bold">{formatNumber(summary.totalTrackedUniqueViews)}</span> · Historical:{' '}
            <span className="font-semibold">{formatNumber(summary.totalHistoricalBase)}</span>
          </div>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3.5">
          {summary.uniqueBreakdown.map((item) => (
            <div
              key={item.label}
              className="rounded-lg border border-[#DDE4E0] dark:border-[#2A2A2A] bg-[#F4F6F5] dark:bg-[#0B0B0B] p-3.5 space-y-1.5"
            >
              <p className="text-xs font-semibold text-[#3A5448] dark:text-[#B3B3B3] uppercase tracking-wide">
                {item.label}
              </p>
              <p className="font-display text-xl font-bold text-[#FF7A00] tabular-nums">
                {formatNumber(item.trackedUnique)} <span className="text-xs font-medium text-[#3A5448] dark:text-[#B3B3B3]">unique</span>
              </p>
              <p className="text-[11px] font-mono tabular-nums text-[#3A5448] dark:text-[#B3B3B3]">
                Total: {formatNumber(item.totalViews)} · Legacy: {formatNumber(item.historicalBase)}
              </p>
            </div>
          ))}
        </div>
      </div>

      {/* Deduplication transparency note */}
      <div className="flex items-start gap-2.5 p-3.5 rounded-xl border border-[#DDE4E0] dark:border-[#2A2A2A] bg-[#F4F6F5] dark:bg-[#0B0B0B] text-xs text-[#3A5448] dark:text-[#B3B3B3]">
        <Info className="w-4 h-4 text-[#FF7A00] shrink-0 mt-0.5" />
        <span>
          <strong>Deduplication methodology:</strong> Each signed-in browser tab creates at most one daily{' '}
          <code className="font-mono">analyticsSessions</code> document per user, and each Movie, TV Series, Episode,
          Video, and News Article enforces a database-locked <code className="font-mono">contentViews</code> record per
          authenticated user after 1 continuous visible second on the detail page, preventing repeat view inflation
          across refreshes, devices, or concurrent sessions while preserving historical totals.
        </span>
      </div>
    </div>
  );
};
