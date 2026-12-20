import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  ChevronRight,
  Edit3,
  ExternalLink,
  Eye,
  EyeOff,
  Film,
  Layers,
  Plus,
  Search,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react';
import { ConfirmDialog } from '../ConfirmDialog';
import { MediaImage } from '../MediaImage';
import { MediaUploadField } from '../MediaUploadField';
import {
  buildNotificationDescription,
  createEpisode,
  createSeason,
  createSeries,
  deleteEpisode,
  deleteSeason,
  deleteSeries,
  fetchEpisodes,
  fetchSeasons,
  publishAutoContentNotification,
  reorderEpisodes,
  updateEpisode,
  updateSeason,
  updateSeries,
} from '../../services/firestoreService';
import { formatCompactNumber, formatSubtitleEntry, parseSubtitleTracks } from '../../lib/sanitize';
import { useI18n } from '../../i18n/i18nContext';
import type { AppRoute, CategoryItem, ContentStatus, Episode, GenreItem, Season, Series } from '../../types';

interface AdminSeriesManagerProps {
  seriesList: Series[];
  categories: CategoryItem[];
  genres: GenreItem[];
  canQueryAdminFirestore?: boolean;
  deltaViewCounts?: Record<string, number>;
  deltaLikeCounts?: Record<string, number>;
  onRefresh: () => Promise<void>;
  onNavigate: (route: AppRoute) => void;
  onNotify: (msg: string) => void;
}

const PAGE_SIZE = 12;

export const AdminSeriesManager: React.FC<AdminSeriesManagerProps> = ({
  seriesList,
  categories,
  genres,
  canQueryAdminFirestore = true,
  deltaViewCounts = {},
  deltaLikeCounts = {},
  onRefresh,
  onNavigate,
  onNotify,
}) => {
  const { t } = useI18n();
  const [searchText, setSearchText] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | ContentStatus>('all');
  const [page, setPage] = useState(1);

  const [selectedSeries, setSelectedSeries] = useState<Series | null>(null);
  const [seasons, setSeasons] = useState<Season[]>([]);
  const [loadingSeasons, setLoadingSeasons] = useState(false);
  const [seasonsError, setSeasonsError] = useState(false);

  const [selectedSeason, setSelectedSeason] = useState<Season | null>(null);
  const [episodes, setEpisodes] = useState<Episode[]>([]);
  const [loadingEpisodes, setLoadingEpisodes] = useState(false);
  const [episodesError, setEpisodesError] = useState(false);

  // Modals
  const [seriesModal, setSeriesModal] = useState<{ open: boolean; editing: Series | null }>({ open: false, editing: null });
  const [seasonModal, setSeasonModal] = useState<{ open: boolean; editing: Season | null }>({ open: false, editing: null });
  const [episodeModal, setEpisodeModal] = useState<{ open: boolean; editing: Episode | null }>({ open: false, editing: null });
  const [confirmState, setConfirmState] = useState<{
    open: boolean;
    title: string;
    message: string;
    action: () => Promise<void>;
  } | null>(null);

  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');

  // Series form state
  const [sTitle, setSTitle] = useState('');
  const [sDesc, setSDesc] = useState('');
  const [sPoster, setSPoster] = useState('');
  const [sBackdrop, setSBackdrop] = useState('');
  const [sYear, setSYear] = useState(new Date().getFullYear());
  const [sGenre, setSGenre] = useState('');
  const [sCategory, setSCategory] = useState('');
  const [sRating, setSRating] = useState('TV-14');
  const [sCast, setSCast] = useState('');
  const [sCreator, setSCreator] = useState('');
  const [sLanguage, setSLanguage] = useState('English');
  const [sTrailer, setSTrailer] = useState('');
  const [sFeatured, setSFeatured] = useState(false);
  const [sPopular, setSPopular] = useState(false);
  const [sTrending, setSTrending] = useState(false);
  const [sVip, setSVip] = useState(false);
  const [sStatus, setSStatus] = useState<ContentStatus>('published');

  // Season form state
  const [snNumber, setSnNumber] = useState(1);
  const [snTitle, setSnTitle] = useState('');
  const [snDesc, setSnDesc] = useState('');
  const [snPoster, setSnPoster] = useState('');
  const [snYear, setSnYear] = useState(new Date().getFullYear());
  const [snStatus, setSnStatus] = useState<ContentStatus>('published');

  // Episode form state
  const [epNumber, setEpNumber] = useState(1);
  const [epTitle, setEpTitle] = useState('');
  const [epDesc, setEpDesc] = useState('');
  const [epThumb, setEpThumb] = useState('');
  const [epDuration, setEpDuration] = useState('45m');
  const [epReleaseDate, setEpReleaseDate] = useState(new Date().toISOString().slice(0, 10));
  const [epVideoUrl, setEpVideoUrl] = useState('');
  const [epSubtitles, setEpSubtitles] = useState<string[]>([]);
  const [epSubLang, setEpSubLang] = useState('en');
  const [epSubLabel, setEpSubLabel] = useState('English');
  const [epSubUrl, setEpSubUrl] = useState('');
  const [epStatus, setEpStatus] = useState<ContentStatus>('published');

  // Keep selectedSeries reference updated after catalog refresh
  useEffect(() => {
    if (selectedSeries) {
      const fresh = seriesList.find((s) => s.id === selectedSeries.id);
      if (fresh && fresh !== selectedSeries) setSelectedSeries(fresh);
    }
  }, [seriesList, selectedSeries]);

  const loadSeasons = useCallback(
    async (seriesId: string): Promise<Season[]> => {
      setLoadingSeasons(true);
      setSeasonsError(false);
      try {
        let list: Season[];
        try {
          list = await fetchSeasons(seriesId, canQueryAdminFirestore);
        } catch (err) {
          if (canQueryAdminFirestore) {
            list = await fetchSeasons(seriesId, false);
          } else {
            throw err;
          }
        }
        setSeasons(list);
        return list;
      } catch {
        setSeasons([]);
        setSeasonsError(true);
        return [];
      } finally {
        setLoadingSeasons(false);
      }
    },
    [canQueryAdminFirestore]
  );

  const loadEpisodes = useCallback(
    async (seriesId: string, seasonId: string): Promise<Episode[]> => {
      setLoadingEpisodes(true);
      setEpisodesError(false);
      try {
        let list: Episode[];
        try {
          list = await fetchEpisodes(seriesId, seasonId, canQueryAdminFirestore);
        } catch (err) {
          if (canQueryAdminFirestore) {
            list = await fetchEpisodes(seriesId, seasonId, false);
          } else {
            throw err;
          }
        }
        setEpisodes(list);
        return list;
      } catch {
        setEpisodes([]);
        setEpisodesError(true);
        return [];
      } finally {
        setLoadingEpisodes(false);
      }
    },
    [canQueryAdminFirestore]
  );

  const openSeriesHierarchy = async (item: Series) => {
    setSelectedSeries(item);
    setSelectedSeason(null);
    setSeasons([]);
    setEpisodes([]);
    setSeasonsError(false);
    setEpisodesError(false);
    const list = await loadSeasons(item.id);
    if (list.length > 0) {
      setSelectedSeason(list[0]);
      await loadEpisodes(item.id, list[0].id);
    }
  };

  const selectSeason = async (season: Season) => {
    setSelectedSeason(season);
    if (selectedSeries) {
      await loadEpisodes(selectedSeries.id, season.id);
    }
  };

  // Filtered series
  const filteredSeries = useMemo(() => {
    const q = searchText.trim().toLowerCase();
    return seriesList.filter((s) => {
      if (statusFilter !== 'all' && s.status !== statusFilter) return false;
      if (q && !s.title.toLowerCase().includes(q) && !s.genre.toLowerCase().includes(q) && !s.creator.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [searchText, seriesList, statusFilter]);

  const totalPages = Math.max(1, Math.ceil(filteredSeries.length / PAGE_SIZE));
  const pagedSeries = filteredSeries.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  // Open Series Create/Edit Modal
  const openSeriesForm = (editing: Series | null) => {
    setFormError('');
    if (editing) {
      setSTitle(editing.title);
      setSDesc(editing.description);
      setSPoster(editing.posterUrl);
      setSBackdrop(editing.backdropUrl);
      setSYear(editing.releaseYear);
      setSGenre(editing.genre);
      setSCategory(editing.category);
      setSRating(editing.contentRating);
      setSCast(editing.cast.join(', '));
      setSCreator(editing.creator);
      setSLanguage(editing.language);
      setSTrailer(editing.trailerUrl);
      setSFeatured(editing.isFeatured);
      setSPopular(editing.isPopular);
      setSTrending(editing.isTrending);
      setSVip(editing.isVip);
      setSStatus(editing.status);
    } else {
      setSTitle('');
      setSDesc('');
      setSPoster('');
      setSBackdrop('');
      setSYear(new Date().getFullYear());
      setSGenre(genres[0]?.name || 'Drama');
      setSCategory(categories.find((c) => c.scope === 'series' || c.scope === 'all')?.name || 'Originals');
      setSRating('TV-14');
      setSCast('');
      setSCreator('');
      setSLanguage('English');
      setSTrailer('');
      setSFeatured(false);
      setSPopular(false);
      setSTrending(false);
      setSVip(false);
      setSStatus('published');
    }
    setSeriesModal({ open: true, editing });
  };

  const handleSaveSeries = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!sTitle.trim()) {
      setFormError(t('error.required'));
      return;
    }
    setSaving(true);
    setFormError('');
    try {
      const payload = {
        title: sTitle,
        description: sDesc,
        posterUrl: sPoster,
        backdropUrl: sBackdrop || sPoster,
        releaseYear: Number(sYear) || new Date().getFullYear(),
        genre: sGenre,
        category: sCategory,
        contentRating: sRating,
        cast: sCast.split(',').map((c) => c.trim()).filter(Boolean),
        creator: sCreator,
        language: sLanguage,
        trailerUrl: sTrailer,
        isFeatured: sFeatured,
        isPopular: sPopular,
        isTrending: sTrending,
        isVip: sVip,
        status: sStatus,
      };
      if (seriesModal.editing) {
        const wasPublished = seriesModal.editing.status === 'published';
        await updateSeries(seriesModal.editing.id, payload);
        if (!wasPublished && payload.status === 'published') {
          await publishAutoContentNotification({
            kind: 'series',
            targetId: seriesModal.editing.id,
            title: sTitle,
            message: buildNotificationDescription(
              sDesc,
              `${sGenre ? `${sGenre} · ` : ''}New TV series now available on dFlix+.`
            ),
            imageUrl: payload.backdropUrl || payload.posterUrl,
          });
        }
        onNotify(`Updated series "${sTitle}".`);
      } else {
        const newId = await createSeries(payload);
        if (payload.status === 'published') {
          await publishAutoContentNotification({
            kind: 'series',
            targetId: newId,
            title: sTitle,
            message: buildNotificationDescription(
              sDesc,
              `${sGenre ? `${sGenre} · ` : ''}New TV series now available on dFlix+.`
            ),
            imageUrl: payload.backdropUrl || payload.posterUrl,
          });
        }
        onNotify(`Created series "${sTitle}".`);
      }
      setSeriesModal({ open: false, editing: null });
      await onRefresh();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : t('error.generic'));
    } finally {
      setSaving(false);
    }
  };

  // Open Season Create/Edit Modal
  const openSeasonForm = (editing: Season | null) => {
    setFormError('');
    if (editing) {
      setSnNumber(editing.seasonNumber);
      setSnTitle(editing.title);
      setSnDesc(editing.description);
      setSnPoster(editing.posterUrl);
      setSnYear(editing.releaseYear);
      setSnStatus(editing.status);
    } else {
      const nextNum = seasons.length > 0 ? Math.max(...seasons.map((s) => s.seasonNumber)) + 1 : 1;
      setSnNumber(nextNum);
      setSnTitle(`Season ${nextNum}`);
      setSnDesc('');
      setSnPoster(selectedSeries?.posterUrl || '');
      setSnYear(new Date().getFullYear());
      setSnStatus('published');
    }
    setSeasonModal({ open: true, editing });
  };

  const handleSaveSeason = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedSeries) return;
    setSaving(true);
    setFormError('');
    try {
      const seasonTitle = snTitle.trim() || `Season ${snNumber}`;
      const seasonNum = Number(snNumber) || 1;
      if (seasonModal.editing) {
        const wasPublished = seasonModal.editing.status === 'published';
        await updateSeason(selectedSeries.id, seasonModal.editing.id, {
          seasonNumber: seasonNum,
          title: seasonTitle,
          description: snDesc,
          posterUrl: snPoster,
          releaseYear: Number(snYear) || new Date().getFullYear(),
          status: snStatus,
        });
        if (!wasPublished && snStatus === 'published') {
          await publishAutoContentNotification({
            kind: 'season',
            targetId: seasonModal.editing.id,
            seriesId: selectedSeries.id,
            seasonId: seasonModal.editing.id,
            title: `${selectedSeries.title} — ${seasonTitle}`,
            message: buildNotificationDescription(
              snDesc,
              `Season ${seasonNum} of ${selectedSeries.title} is now available on dFlix+.`
            ),
            imageUrl: snPoster || selectedSeries.backdropUrl || selectedSeries.posterUrl,
          });
        }
        onNotify(`Updated Season ${snNumber}.`);
      } else {
        const newId = await createSeason(selectedSeries.id, {
          seasonNumber: seasonNum,
          title: seasonTitle,
          description: snDesc,
          posterUrl: snPoster,
          releaseYear: Number(snYear) || new Date().getFullYear(),
          status: snStatus,
        });
        if (snStatus === 'published') {
          await publishAutoContentNotification({
            kind: 'season',
            targetId: newId,
            seriesId: selectedSeries.id,
            seasonId: newId,
            title: `${selectedSeries.title} — ${seasonTitle}`,
            message: buildNotificationDescription(
              snDesc,
              `Season ${seasonNum} of ${selectedSeries.title} is now available on dFlix+.`
            ),
            imageUrl: snPoster || selectedSeries.backdropUrl || selectedSeries.posterUrl,
          });
        }
        const refreshed = await loadSeasons(selectedSeries.id);
        const created = refreshed.find((s) => s.id === newId);
        if (created) {
          setSelectedSeason(created);
          setEpisodes([]);
        }
        onNotify(`Added Season ${snNumber} without modifying existing seasons.`);
      }
      setSeasonModal({ open: false, editing: null });
      await loadSeasons(selectedSeries.id);
      await onRefresh();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : t('error.generic'));
    } finally {
      setSaving(false);
    }
  };

  // Open Episode Create/Edit Modal
  const openEpisodeForm = (editing: Episode | null) => {
    setFormError('');
    setEpSubLang('en');
    setEpSubLabel('English');
    setEpSubUrl('');
    if (editing) {
      setEpNumber(editing.episodeNumber);
      setEpTitle(editing.title);
      setEpDesc(editing.description);
      setEpThumb(editing.thumbnailUrl);
      setEpDuration(editing.duration);
      setEpReleaseDate(editing.releaseDate || new Date().toISOString().slice(0, 10));
      setEpVideoUrl(editing.videoUrl);
      setEpSubtitles(editing.subtitleTracks || []);
      setEpStatus(editing.status);
    } else {
      const nextEp = episodes.length > 0 ? Math.max(...episodes.map((ep) => ep.episodeNumber)) + 1 : 1;
      setEpNumber(nextEp);
      setEpTitle('');
      setEpDesc('');
      setEpThumb(selectedSeries?.backdropUrl || selectedSeries?.posterUrl || '');
      setEpDuration('42m');
      setEpReleaseDate(new Date().toISOString().slice(0, 10));
      setEpVideoUrl('');
      setEpSubtitles([]);
      setEpStatus('published');
    }
    setEpisodeModal({ open: true, editing });
  };

  const handleSaveEpisode = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedSeries || !selectedSeason) return;
    if (!epTitle.trim()) {
      setFormError(t('error.required'));
      return;
    }
    setSaving(true);
    setFormError('');
    try {
      if (episodeModal.editing) {
        const wasPublished = episodeModal.editing.status === 'published';
        const epNum = Number(epNumber) || 1;
        await updateEpisode(selectedSeries.id, selectedSeason.id, episodeModal.editing.id, {
          seasonNumber: selectedSeason.seasonNumber,
          episodeNumber: epNum,
          title: epTitle,
          description: epDesc,
          thumbnailUrl: epThumb,
          duration: epDuration,
          releaseDate: epReleaseDate,
          videoUrl: epVideoUrl,
          subtitleTracks: epSubtitles,
          status: epStatus,
        });
        if (!wasPublished && epStatus === 'published') {
          await publishAutoContentNotification({
            kind: 'episode',
            targetId: episodeModal.editing.id,
            seriesId: selectedSeries.id,
            seasonId: selectedSeason.id,
            title: `${selectedSeries.title} · S${selectedSeason.seasonNumber} E${epNum}: ${epTitle}`,
            message: buildNotificationDescription(
              epDesc,
              `New episode in ${selectedSeries.title} (${selectedSeason.title || `Season ${selectedSeason.seasonNumber}`}) is now streaming.`
            ),
            imageUrl: epThumb || selectedSeason.posterUrl || selectedSeries.backdropUrl || selectedSeries.posterUrl,
          });
        }
        onNotify(`Updated Episode ${epNumber}: "${epTitle}".`);
      } else {
        const nextSort = episodes.length > 0 ? Math.max(...episodes.map((ep) => ep.sortOrder || ep.episodeNumber)) + 1 : 1;
        const epNum = Number(epNumber) || nextSort;
        const newEpId = await createEpisode(selectedSeries.id, selectedSeason.id, {
          seasonNumber: selectedSeason.seasonNumber,
          episodeNumber: epNum,
          sortOrder: nextSort,
          title: epTitle,
          description: epDesc,
          thumbnailUrl: epThumb,
          duration: epDuration,
          releaseDate: epReleaseDate,
          videoUrl: epVideoUrl,
          subtitleTracks: epSubtitles,
          status: epStatus,
        });
        if (epStatus === 'published') {
          await publishAutoContentNotification({
            kind: 'episode',
            targetId: newEpId,
            seriesId: selectedSeries.id,
            seasonId: selectedSeason.id,
            title: `${selectedSeries.title} · S${selectedSeason.seasonNumber} E${epNum}: ${epTitle}`,
            message: buildNotificationDescription(
              epDesc,
              `New episode in ${selectedSeries.title} (${selectedSeason.title || `Season ${selectedSeason.seasonNumber}`}) is now streaming.`
            ),
            imageUrl: epThumb || selectedSeason.posterUrl || selectedSeries.backdropUrl || selectedSeries.posterUrl,
          });
        }
        onNotify(`Added Episode ${epNumber}: "${epTitle}". All existing episodes preserved.`);
      }
      setEpisodeModal({ open: false, editing: null });
      await loadEpisodes(selectedSeries.id, selectedSeason.id);
      await loadSeasons(selectedSeries.id);
      await onRefresh();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : t('error.generic'));
    } finally {
      setSaving(false);
    }
  };

  const handleMoveEpisode = async (index: number, dir: -1 | 1) => {
    if (!selectedSeries || !selectedSeason) return;
    const target = index + dir;
    if (target < 0 || target >= episodes.length) return;
    const next = [...episodes];
    const [moved] = next.splice(index, 1);
    next.splice(target, 0, moved);
    setEpisodes(next.map((ep, i) => ({ ...ep, sortOrder: i + 1, episodeNumber: i + 1 })));
    await reorderEpisodes(
      selectedSeries.id,
      selectedSeason.id,
      next.map((ep) => ep.id)
    );
    onNotify('Episode order saved.');
  };

  const addEpisodeSubtitle = () => {
    if (!epSubLabel.trim()) return;
    const entry = formatSubtitleEntry({ lang: epSubLang || 'en', label: epSubLabel, url: epSubUrl });
    setEpSubtitles((prev) => [...prev, entry].slice(0, 15));
    setEpSubUrl('');
  };

  const inputCls =
    'w-full rounded-lg border border-[#DDE4E0] dark:border-[#2A2A2A] bg-[#FFFFFF] dark:bg-[#0B0B0B] px-3 py-2 text-sm text-[#081F16] dark:text-white focus:border-[#FF7A00] focus:outline-none';
  const statusColor = (st: ContentStatus) =>
    st === 'published'
      ? 'text-green-600 dark:text-green-400'
      : st === 'draft'
        ? 'text-[#FF7A00]'
        : 'text-[#3A5448] dark:text-[#B3B3B3]';

  return (
    <div className="space-y-5">
      {/* Safety notice */}
      <div className="flex items-start gap-2.5 px-4 py-3 rounded-xl border border-[#DDE4E0] dark:border-[#2A2A2A] bg-[#F4F6F5] dark:bg-[#0B0B0B] text-xs text-[#3A5448] dark:text-[#B3B3B3]">
        <ShieldCheck className="w-4 h-4 text-[#FF7A00] shrink-0 mt-0.5" />
        <span>{t('admin.safeEpisodeNote')}</span>
      </div>

      {/* HIERARCHY VIEW: Selected Series -> Seasons -> Episodes */}
      {selectedSeries ? (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => {
                  setSelectedSeries(null);
                  setSelectedSeason(null);
                  setEpisodes([]);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#DDE4E0] dark:border-[#2A2A2A] hover:border-[#FF7A00] text-xs font-semibold"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                All Series
              </button>
              <div>
                <h2 className="font-display text-xl sm:text-2xl font-bold">{selectedSeries.title}</h2>
                <p className="text-xs text-[#3A5448] dark:text-[#B3B3B3] tabular-nums">
                  {selectedSeries.seasonsCount} {t('detail.seasons')} · {selectedSeries.episodesCount}{' '}
                  {t('detail.episodes')} · {selectedSeries.genre} · {selectedSeries.releaseYear}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => onNavigate({ page: 'series-detail', id: selectedSeries.id })}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#DDE4E0] dark:border-[#2A2A2A] hover:border-[#FF7A00] text-xs font-semibold"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                {t('action.preview')}
              </button>
              <button
                type="button"
                onClick={() => openSeriesForm(selectedSeries)}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#DDE4E0] dark:border-[#2A2A2A] hover:border-[#FF7A00] text-xs font-semibold"
              >
                <Edit3 className="w-3.5 h-3.5" />
                Edit Series
              </button>
              <button
                type="button"
                onClick={() => openSeasonForm(null)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#FF7A00] hover:bg-[#E56D00] text-white text-xs font-semibold"
              >
                <Plus className="w-3.5 h-3.5" />
                {t('admin.addSeason')}
              </button>
            </div>
          </div>

          {!canQueryAdminFirestore && (
            <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-xs text-amber-900 dark:text-amber-200 flex items-start gap-2.5">
              <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
              <p className="leading-relaxed">
                Showing published Seasons and Episodes from Firestore. Viewing drafts or saving changes inside the Delta Mini App requires Firebase Admin custom-token authentication (configure <span className="font-mono">FIREBASE_SERVICE_ACCOUNT_JSON</span> on the backend server).
              </p>
            </div>
          )}

          <div className="grid lg:grid-cols-12 gap-5">
            {/* Seasons Column */}
            <div className="lg:col-span-4 rounded-xl border border-[#DDE4E0] dark:border-[#2A2A2A] bg-[#FFFFFF] dark:bg-[#181818] overflow-hidden self-start">
              <div className="px-4 py-3 border-b border-[#DDE4E0] dark:border-[#2A2A2A] flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider">
                  <Layers className="w-3.5 h-3.5 text-[#FF7A00]" />
                  {t('detail.seasons')} ({seasons.length})
                </span>
                <button
                  type="button"
                  onClick={() => openSeasonForm(null)}
                  className="text-xs font-semibold text-[#FF7A00] hover:underline"
                >
                  + Add
                </button>
              </div>

              {loadingSeasons ? (
                <div className="p-6 text-center text-xs text-[#3A5448] dark:text-[#B3B3B3]">Loading seasons...</div>
              ) : seasonsError ? (
                <div className="p-6 text-center space-y-3">
                  <p className="text-xs text-red-600 dark:text-red-400">
                    Unable to load seasons from Firestore right now.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      void loadSeasons(selectedSeries.id).then((list) => {
                        if (list.length > 0) {
                          setSelectedSeason(list[0]);
                          void loadEpisodes(selectedSeries.id, list[0].id);
                        }
                      });
                    }}
                    className="px-3.5 py-1.5 rounded-lg bg-[#FF7A00] text-white text-xs font-semibold"
                  >
                    Retry
                  </button>
                </div>
              ) : seasons.length === 0 ? (
                <div className="p-6 text-center space-y-3">
                  <p className="text-xs text-[#3A5448] dark:text-[#B3B3B3]">No seasons yet.</p>
                  <button
                    type="button"
                    onClick={() => openSeasonForm(null)}
                    className="px-3.5 py-1.5 rounded-lg bg-[#FF7A00] text-white text-xs font-semibold"
                  >
                    Create Season 1
                  </button>
                </div>
              ) : (
                <div className="divide-y divide-[#DDE4E0] dark:divide-[#2A2A2A]/70">
                  {seasons.map((sn) => {
                    const active = selectedSeason?.id === sn.id;
                    return (
                      <div
                        key={sn.id}
                        className={`p-3.5 transition-colors ${
                          active ? 'bg-[#FF7A00]/10 dark:bg-[#202020]' : 'hover:bg-[#F4F6F5] dark:hover:bg-[#202020]/50'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => void selectSeason(sn)}
                          className="w-full text-start flex items-center justify-between gap-2"
                        >
                          <div className="min-w-0">
                            <p className={`text-sm font-semibold truncate ${active ? 'text-[#FF7A00]' : ''}`}>
                              {sn.title || `Season ${sn.seasonNumber}`}
                            </p>
                            <p className="text-[11px] text-[#3A5448] dark:text-[#B3B3B3] tabular-nums mt-0.5">
                              S{sn.seasonNumber} · {sn.episodesCount} eps · {sn.releaseYear} ·{' '}
                              <span className={`font-semibold ${statusColor(sn.status)}`}>{sn.status}</span>
                            </p>
                          </div>
                          <ChevronRight className={`w-4 h-4 shrink-0 ${active ? 'text-[#FF7A00]' : 'opacity-40'}`} />
                        </button>
                        <div className="mt-2 pt-2 border-t border-[#DDE4E0]/60 dark:border-[#2A2A2A]/50 flex items-center gap-3 text-[11px]">
                          <button
                            type="button"
                            onClick={() => openSeasonForm(sn)}
                            className="text-[#3A5448] dark:text-[#B3B3B3] hover:text-[#FF7A00] font-medium"
                          >
                            {t('action.edit')}
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              const nextSt: ContentStatus = sn.status === 'published' ? 'unpublished' : 'published';
                              await updateSeason(selectedSeries.id, sn.id, { status: nextSt });
                              if (sn.status !== 'published' && nextSt === 'published') {
                                await publishAutoContentNotification({
                                  kind: 'season',
                                  targetId: sn.id,
                                  seriesId: selectedSeries.id,
                                  seasonId: sn.id,
                                  title: `${selectedSeries.title} — ${sn.title || `Season ${sn.seasonNumber}`}`,
                                  message: buildNotificationDescription(
                                    sn.description,
                                    `Season ${sn.seasonNumber} of ${selectedSeries.title} is now available on dFlix+.`
                                  ),
                                  imageUrl: sn.posterUrl || selectedSeries.backdropUrl || selectedSeries.posterUrl,
                                });
                              }
                              await loadSeasons(selectedSeries.id);
                              await onRefresh();
                              onNotify(`Season ${sn.seasonNumber} marked ${nextSt}.`);
                            }}
                            className="text-[#3A5448] dark:text-[#B3B3B3] hover:text-[#FF7A00] font-medium"
                          >
                            {sn.status === 'published' ? t('action.unpublish') : t('action.publish')}
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setConfirmState({
                                open: true,
                                title: `Delete Season ${sn.seasonNumber}?`,
                                message: `This permanently deletes "${sn.title}" and all ${sn.episodesCount} episode(s) inside it. Other seasons remain untouched.`,
                                action: async () => {
                                  await deleteSeason(selectedSeries.id, sn.id);
                                  const remaining = await loadSeasons(selectedSeries.id);
                                  if (selectedSeason?.id === sn.id) {
                                    setSelectedSeason(remaining[0] || null);
                                    if (remaining[0]) await loadEpisodes(selectedSeries.id, remaining[0].id);
                                    else setEpisodes([]);
                                  }
                                  await onRefresh();
                                  onNotify(`Deleted Season ${sn.seasonNumber}.`);
                                },
                              })
                            }
                            className="text-red-500 hover:underline font-medium ms-auto"
                          >
                            {t('action.delete')}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Episodes Column */}
            <div className="lg:col-span-8 rounded-xl border border-[#DDE4E0] dark:border-[#2A2A2A] bg-[#FFFFFF] dark:bg-[#181818] overflow-hidden">
              <div className="px-4 py-3 border-b border-[#DDE4E0] dark:border-[#2A2A2A] flex flex-wrap items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider">
                  <Film className="w-3.5 h-3.5 text-[#FF7A00]" />
                  {selectedSeason ? `${selectedSeason.title} — Episodes (${episodes.length})` : 'Select a season'}
                </span>
                {selectedSeason && (
                  <button
                    type="button"
                    onClick={() => openEpisodeForm(null)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#FF7A00] hover:bg-[#E56D00] text-white text-xs font-semibold"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    {t('admin.addEpisode')}
                  </button>
                )}
              </div>

              {!selectedSeason ? (
                <div className="p-10 text-center text-xs text-[#3A5448] dark:text-[#B3B3B3]">
                  Select or create a season on the left to manage its episodes independently.
                </div>
              ) : loadingEpisodes ? (
                <div className="p-10 text-center text-xs text-[#3A5448] dark:text-[#B3B3B3]">Loading episodes...</div>
              ) : episodesError ? (
                <div className="p-10 text-center space-y-3">
                  <p className="text-xs text-red-600 dark:text-red-400">
                    Unable to load episodes from Firestore right now.
                  </p>
                  <button
                    type="button"
                    onClick={() => void loadEpisodes(selectedSeries.id, selectedSeason.id)}
                    className="px-4 py-2 rounded-lg bg-[#FF7A00] text-white text-xs font-semibold"
                  >
                    Retry
                  </button>
                </div>
              ) : episodes.length === 0 ? (
                <div className="p-10 text-center space-y-3">
                  <p className="text-xs text-[#3A5448] dark:text-[#B3B3B3]">
                    No episodes inside {selectedSeason.title} yet.
                  </p>
                  <button
                    type="button"
                    onClick={() => openEpisodeForm(null)}
                    className="px-4 py-2 rounded-lg bg-[#FF7A00] text-white text-xs font-semibold"
                  >
                    Add Episode 1
                  </button>
                </div>
              ) : (
                <div className="divide-y divide-[#DDE4E0] dark:divide-[#2A2A2A]/70">
                  {episodes.map((ep, idx) => (
                    <div key={ep.id} className="p-3.5 flex flex-col sm:flex-row sm:items-center gap-3.5">
                      <div className="w-full sm:w-32 aspect-video rounded-lg overflow-hidden shrink-0 bg-[#081F16] dark:bg-[#111111]">
                        <MediaImage src={ep.thumbnailUrl || selectedSeries.backdropUrl} alt={ep.title} className="w-full h-full object-cover" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2 text-[11px] text-[#3A5448] dark:text-[#B3B3B3] tabular-nums">
                          <span className="font-mono font-semibold text-[#FF7A00]">
                            E{String(ep.episodeNumber).padStart(2, '0')}
                          </span>
                          <span>·</span>
                          <span>{ep.duration || '—'}</span>
                          <span>·</span>
                          <span className={`font-semibold ${statusColor(ep.status)}`}>{ep.status}</span>
                          <span>·</span>
                          <span>{formatCompactNumber((ep.viewsCount || 0) + (deltaViewCounts[`episode_${ep.id}`] || 0))} views</span>
                          <span>·</span>
                          <span>{formatCompactNumber((ep.likesCount || 0) + (deltaLikeCounts[`episode_${ep.id}`] || 0))} likes</span>
                        </div>
                        <p className="font-semibold text-sm truncate mt-0.5">{ep.title}</p>
                        <p className="text-xs text-[#3A5448] dark:text-[#B3B3B3] line-clamp-1 mt-0.5">
                          {ep.description || 'No description'}
                        </p>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          disabled={idx === 0}
                          onClick={() => void handleMoveEpisode(idx, -1)}
                          title="Move up"
                          className="p-1.5 rounded-lg border border-[#DDE4E0] dark:border-[#2A2A2A] hover:border-[#FF7A00] disabled:opacity-30"
                        >
                          <ArrowUp className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={idx === episodes.length - 1}
                          onClick={() => void handleMoveEpisode(idx, 1)}
                          title="Move down"
                          className="p-1.5 rounded-lg border border-[#DDE4E0] dark:border-[#2A2A2A] hover:border-[#FF7A00] disabled:opacity-30"
                        >
                          <ArrowDown className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            const nextSt: ContentStatus = ep.status === 'published' ? 'unpublished' : 'published';
                            await updateEpisode(selectedSeries.id, selectedSeason.id, ep.id, { status: nextSt });
                            if (ep.status !== 'published' && nextSt === 'published') {
                              await publishAutoContentNotification({
                                kind: 'episode',
                                targetId: ep.id,
                                seriesId: selectedSeries.id,
                                seasonId: selectedSeason.id,
                                title: `${selectedSeries.title} · S${ep.seasonNumber} E${ep.episodeNumber}: ${ep.title}`,
                                message: buildNotificationDescription(
                                  ep.description,
                                  `New episode in ${selectedSeries.title} (${selectedSeason.title || `Season ${selectedSeason.seasonNumber}`}) is now streaming.`
                                ),
                                imageUrl: ep.thumbnailUrl || selectedSeason.posterUrl || selectedSeries.backdropUrl || selectedSeries.posterUrl,
                              });
                            }
                            await loadEpisodes(selectedSeries.id, selectedSeason.id);
                            await onRefresh();
                            onNotify(`Episode ${ep.episodeNumber} marked ${nextSt}.`);
                          }}
                          title={ep.status === 'published' ? t('action.unpublish') : t('action.publish')}
                          className="p-1.5 rounded-lg border border-[#DDE4E0] dark:border-[#2A2A2A] hover:border-[#FF7A00]"
                        >
                          {ep.status === 'published' ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                        </button>
                        <button
                          type="button"
                          onClick={() => openEpisodeForm(ep)}
                          title={t('action.edit')}
                          className="p-1.5 rounded-lg border border-[#DDE4E0] dark:border-[#2A2A2A] hover:border-[#FF7A00]"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setConfirmState({
                              open: true,
                              title: `Delete Episode ${ep.episodeNumber}?`,
                              message: `Permanently delete "${ep.title}"? All other episodes in this season stay untouched.`,
                              action: async () => {
                                await deleteEpisode(selectedSeries.id, selectedSeason.id, ep.id);
                                await loadEpisodes(selectedSeries.id, selectedSeason.id);
                                await loadSeasons(selectedSeries.id);
                                await onRefresh();
                                onNotify(`Deleted Episode ${ep.episodeNumber}.`);
                              },
                            })
                          }
                          title={t('action.delete')}
                          className="p-1.5 rounded-lg border border-red-500/30 text-red-500 hover:bg-red-500/10"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      ) : (
        /* SERIES LIST TABLE */
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-2xl font-bold">{t('admin.series')}</h2>
              <p className="text-xs text-[#3A5448] dark:text-[#B3B3B3] tabular-nums">
                {seriesList.length} series in Firestore
              </p>
            </div>
            <button
              type="button"
              onClick={() => openSeriesForm(null)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#FF7A00] hover:bg-[#E56D00] text-white text-xs font-semibold self-start sm:self-auto"
            >
              <Plus className="w-4 h-4" />
              Add Series
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="w-4 h-4 absolute start-3 top-1/2 -translate-y-1/2 text-[#3A5448] dark:text-[#B3B3B3]" />
              <input
                type="text"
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
              className="rounded-lg border border-[#DDE4E0] dark:border-[#2A2A2A] bg-[#FFFFFF] dark:bg-[#181818] px-3 py-2 text-sm focus:border-[#FF7A00] focus:outline-none"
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
                    <th className="px-4 py-3 text-start">Series</th>
                    <th className="px-4 py-3 text-start">Structure</th>
                    <th className="px-4 py-3 text-start">{t('admin.status')}</th>
                    <th className="px-4 py-3 text-end">{t('admin.views')}</th>
                    <th className="px-4 py-3 text-end">{t('admin.actions')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#DDE4E0] dark:divide-[#2A2A2A]/70">
                  {pagedSeries.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="px-4 py-10 text-center text-[#3A5448] dark:text-[#B3B3B3]">
                        {t('admin.noRecords')}
                      </td>
                    </tr>
                  ) : (
                    pagedSeries.map((item) => (
                      <tr key={item.id} className="hover:bg-[#F4F6F5]/60 dark:hover:bg-[#202020]/40">
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-3">
                            <div className="w-10 h-14 rounded overflow-hidden shrink-0 bg-[#081F16] dark:bg-[#111111]">
                              <MediaImage src={item.posterUrl} alt={item.title} className="w-full h-full object-cover" />
                            </div>
                            <div className="min-w-0">
                              <p className="font-semibold text-sm truncate max-w-[240px]">{item.title}</p>
                              <p className="text-[11px] text-[#3A5448] dark:text-[#B3B3B3] tabular-nums">
                                {item.releaseYear} · {item.genre} {item.isVip ? '· VIP' : ''}
                              </p>
                            </div>
                          </div>
                        </td>
                        <td className="px-4 py-3 tabular-nums">
                          <button
                            type="button"
                            onClick={() => void openSeriesHierarchy(item)}
                            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#FF7A00]/12 text-[#FF7A00] hover:bg-[#FF7A00] hover:text-white font-semibold transition-colors"
                          >
                            <Layers className="w-3.5 h-3.5" />
                            {item.seasonsCount}S · {item.episodesCount}E — Manage
                          </button>
                        </td>
                        <td className="px-4 py-3">
                          <span className={`font-semibold capitalize ${statusColor(item.status)}`}>{item.status}</span>
                        </td>
                        <td className="px-4 py-3 text-end font-mono tabular-nums">
                          {formatCompactNumber(item.viewsCount)}
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex items-center justify-end gap-1">
                            <button
                              type="button"
                              onClick={() => onNavigate({ page: 'series-detail', id: item.id })}
                              title={t('action.preview')}
                              className="p-1.5 rounded-lg border border-[#DDE4E0] dark:border-[#2A2A2A] hover:border-[#FF7A00]"
                            >
                              <ExternalLink className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={async () => {
                                const nextSt: ContentStatus = item.status === 'published' ? 'unpublished' : 'published';
                                await updateSeries(item.id, { status: nextSt });
                                if (item.status !== 'published' && nextSt === 'published') {
                                  await publishAutoContentNotification({
                                    kind: 'series',
                                    targetId: item.id,
                                    title: item.title,
                                    message: buildNotificationDescription(
                                      item.description,
                                      `${item.genre ? `${item.genre} · ` : ''}New TV series now available on dFlix+.`
                                    ),
                                    imageUrl: item.backdropUrl || item.posterUrl,
                                  });
                                }
                                await onRefresh();
                                onNotify(`"${item.title}" marked ${nextSt}.`);
                              }}
                              title={item.status === 'published' ? t('action.unpublish') : t('action.publish')}
                              className="p-1.5 rounded-lg border border-[#DDE4E0] dark:border-[#2A2A2A] hover:border-[#FF7A00]"
                            >
                              {item.status === 'published' ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                            </button>
                            <button
                              type="button"
                              onClick={() => openSeriesForm(item)}
                              title={t('action.edit')}
                              className="p-1.5 rounded-lg border border-[#DDE4E0] dark:border-[#2A2A2A] hover:border-[#FF7A00]"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setConfirmState({
                                  open: true,
                                  title: `Delete "${item.title}"?`,
                                  message: `This permanently deletes the series, all ${item.seasonsCount} season(s), and all ${item.episodesCount} episode(s).`,
                                  action: async () => {
                                    await deleteSeries(item.id);
                                    await onRefresh();
                                    onNotify(`Deleted series "${item.title}".`);
                                  },
                                })
                              }
                              title={t('action.delete')}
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
            {totalPages > 1 && (
              <div className="px-4 py-3 border-t border-[#DDE4E0] dark:border-[#2A2A2A] flex items-center justify-between text-xs">
                <span className="tabular-nums text-[#3A5448] dark:text-[#B3B3B3]">
                  Page {page} of {totalPages}
                </span>
                <div className="flex gap-2">
                  <button
                    type="button"
                    disabled={page <= 1}
                    onClick={() => setPage((p) => p - 1)}
                    className="px-3 py-1 rounded border border-[#DDE4E0] dark:border-[#2A2A2A] disabled:opacity-40"
                  >
                    Previous
                  </button>
                  <button
                    type="button"
                    disabled={page >= totalPages}
                    onClick={() => setPage((p) => p + 1)}
                    className="px-3 py-1 rounded border border-[#DDE4E0] dark:border-[#2A2A2A] disabled:opacity-40"
                  >
                    Next
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* SERIES MODAL */}
      {seriesModal.open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm" role="dialog" aria-modal="true">
          <form
            onSubmit={(e) => void handleSaveSeries(e)}
            className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-xl bg-[#FFFFFF] dark:bg-[#181818] border border-[#DDE4E0] dark:border-[#2A2A2A] p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-[#DDE4E0] dark:border-[#2A2A2A] pb-3">
              <h3 className="font-display text-lg font-bold">
                {seriesModal.editing ? 'Edit TV Series' : 'Add New TV Series'}
              </h3>
              <button type="button" onClick={() => setSeriesModal({ open: false, editing: null })} className="p-1.5 rounded-lg hover:bg-black/10 dark:hover:bg-white/10">
                <X className="w-4 h-4" />
              </button>
            </div>

            {formError && <p className="text-xs text-red-500 bg-red-500/10 border border-red-500/30 p-2.5 rounded-lg">{formError}</p>}

            <div className="grid sm:grid-cols-2 gap-3.5">
              <div className="sm:col-span-2 space-y-1">
                <label className="text-xs font-semibold">Title *</label>
                <input required value={sTitle} onChange={(e) => setSTitle(e.target.value)} className={inputCls} />
              </div>
              <div className="sm:col-span-2 space-y-1">
                <label className="text-xs font-semibold">Description</label>
                <textarea rows={3} value={sDesc} onChange={(e) => setSDesc(e.target.value)} className={inputCls} />
              </div>
              <MediaUploadField label="Poster Image (3:4)" value={sPoster} onChange={setSPoster} kind="image" folder="series/posters" previewAspect="poster" />
              <MediaUploadField label="Backdrop Artwork (16:9)" value={sBackdrop} onChange={setSBackdrop} kind="image" folder="series/backdrops" previewAspect="landscape" />
              <div className="space-y-1">
                <label className="text-xs font-semibold">Release Year</label>
                <input type="number" min={1900} max={2100} value={sYear} onChange={(e) => setSYear(Number(e.target.value))} className={inputCls} />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-semibold">Content Rating</label>
                <input value={sRating} onChange={(e) => setSRating(e.target.value)} placeholder="TV-14, TV-MA..." className={inputCls} />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-semibold">Genre</label>
                <input value={sGenre} onChange={(e) => setSGenre(e.target.value)} list="series-genre-list" className={inputCls} />
                <datalist id="series-genre-list">
                  {genres.map((g) => (
                    <option key={g.id} value={g.name} />
                  ))}
                </datalist>
              </div>
              <div className="space-y-1">
                <label className="text-xs font-semibold">Category</label>
                <input value={sCategory} onChange={(e) => setSCategory(e.target.value)} list="series-cat-list" className={inputCls} />
                <datalist id="series-cat-list">
                  {categories.filter((c) => c.scope === 'series' || c.scope === 'all').map((c) => (
                    <option key={c.id} value={c.name} />
                  ))}
                </datalist>
              </div>
              <div className="space-y-1">
                <label className="text-xs font-semibold">Creator / Showrunner</label>
                <input value={sCreator} onChange={(e) => setSCreator(e.target.value)} className={inputCls} />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-semibold">Language</label>
                <input value={sLanguage} onChange={(e) => setSLanguage(e.target.value)} className={inputCls} />
              </div>
              <div className="sm:col-span-2 space-y-1">
                <label className="text-xs font-semibold">Cast (comma-separated)</label>
                <input value={sCast} onChange={(e) => setSCast(e.target.value)} placeholder="Actor One, Actor Two..." className={inputCls} />
              </div>
              <div className="sm:col-span-2">
                <MediaUploadField label="Trailer URL (MP4, HLS, or YouTube)" value={sTrailer} onChange={setSTrailer} kind="video" folder="series/trailers" />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-semibold">{t('admin.status')}</label>
                <select value={sStatus} onChange={(e) => setSStatus(e.target.value as ContentStatus)} className={inputCls}>
                  <option value="published">{t('admin.statusPublished')}</option>
                  <option value="draft">{t('admin.statusDraft')}</option>
                  <option value="unpublished">{t('admin.statusUnpublished')}</option>
                </select>
              </div>
              <div className="flex flex-wrap items-center gap-4 pt-5 text-xs">
                <label className="inline-flex items-center gap-1.5">
                  <input type="checkbox" checked={sFeatured} onChange={(e) => setSFeatured(e.target.checked)} className="accent-[#FF7A00]" />
                  Featured
                </label>
                <label className="inline-flex items-center gap-1.5">
                  <input type="checkbox" checked={sPopular} onChange={(e) => setSPopular(e.target.checked)} className="accent-[#FF7A00]" />
                  Popular
                </label>
                <label className="inline-flex items-center gap-1.5">
                  <input type="checkbox" checked={sTrending} onChange={(e) => setSTrending(e.target.checked)} className="accent-[#FF7A00]" />
                  Trending
                </label>
                <label className="inline-flex items-center gap-1.5">
                  <input type="checkbox" checked={sVip} onChange={(e) => setSVip(e.target.checked)} className="accent-[#FF7A00]" />
                  VIP
                </label>
              </div>
            </div>

            <div className="flex justify-end gap-2.5 pt-3 border-t border-[#DDE4E0] dark:border-[#2A2A2A]">
              <button type="button" onClick={() => setSeriesModal({ open: false, editing: null })} className="px-4 py-2 rounded-lg text-xs font-semibold border border-[#DDE4E0] dark:border-[#2A2A2A]">
                {t('action.cancel')}
              </button>
              <button type="submit" disabled={saving} className="px-5 py-2 rounded-lg text-xs font-semibold bg-[#FF7A00] hover:bg-[#E56D00] text-white disabled:opacity-50">
                {saving ? t('action.saving') : t('action.save')}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* SEASON MODAL */}
      {seasonModal.open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm" role="dialog" aria-modal="true">
          <form
            onSubmit={(e) => void handleSaveSeason(e)}
            className="w-full max-w-lg rounded-xl bg-[#FFFFFF] dark:bg-[#181818] border border-[#DDE4E0] dark:border-[#2A2A2A] p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-[#DDE4E0] dark:border-[#2A2A2A] pb-3">
              <h3 className="font-display text-lg font-bold">
                {seasonModal.editing ? `Edit Season ${seasonModal.editing.seasonNumber}` : t('admin.addSeason')}
              </h3>
              <button type="button" onClick={() => setSeasonModal({ open: false, editing: null })} className="p-1.5 rounded-lg hover:bg-black/10 dark:hover:bg-white/10">
                <X className="w-4 h-4" />
              </button>
            </div>
            {formError && <p className="text-xs text-red-500">{formError}</p>}
            <div className="grid sm:grid-cols-2 gap-3.5">
              <div className="space-y-1">
                <label className="text-xs font-semibold">Season Number *</label>
                <input type="number" min={1} max={500} required value={snNumber} onChange={(e) => setSnNumber(Number(e.target.value))} className={inputCls} />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-semibold">Release Year</label>
                <input type="number" min={1900} max={2100} value={snYear} onChange={(e) => setSnYear(Number(e.target.value))} className={inputCls} />
              </div>
              <div className="sm:col-span-2 space-y-1">
                <label className="text-xs font-semibold">Season Title</label>
                <input value={snTitle} onChange={(e) => setSnTitle(e.target.value)} placeholder={`Season ${snNumber}`} className={inputCls} />
              </div>
              <div className="sm:col-span-2 space-y-1">
                <label className="text-xs font-semibold">Description</label>
                <textarea rows={2} value={snDesc} onChange={(e) => setSnDesc(e.target.value)} className={inputCls} />
              </div>
              <div className="sm:col-span-2">
                <MediaUploadField label="Season Poster (optional)" value={snPoster} onChange={setSnPoster} kind="image" folder="series/seasons" previewAspect="poster" />
              </div>
              <div className="sm:col-span-2 space-y-1">
                <label className="text-xs font-semibold">{t('admin.status')}</label>
                <select value={snStatus} onChange={(e) => setSnStatus(e.target.value as ContentStatus)} className={inputCls}>
                  <option value="published">{t('admin.statusPublished')}</option>
                  <option value="draft">{t('admin.statusDraft')}</option>
                  <option value="unpublished">{t('admin.statusUnpublished')}</option>
                </select>
              </div>
            </div>
            <div className="flex justify-end gap-2.5 pt-3 border-t border-[#DDE4E0] dark:border-[#2A2A2A]">
              <button type="button" onClick={() => setSeasonModal({ open: false, editing: null })} className="px-4 py-2 rounded-lg text-xs font-semibold border border-[#DDE4E0] dark:border-[#2A2A2A]">
                {t('action.cancel')}
              </button>
              <button type="submit" disabled={saving} className="px-5 py-2 rounded-lg text-xs font-semibold bg-[#FF7A00] hover:bg-[#E56D00] text-white disabled:opacity-50">
                {saving ? t('action.saving') : t('action.save')}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* EPISODE MODAL */}
      {episodeModal.open && selectedSeason && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm" role="dialog" aria-modal="true">
          <form
            onSubmit={(e) => void handleSaveEpisode(e)}
            className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-xl bg-[#FFFFFF] dark:bg-[#181818] border border-[#DDE4E0] dark:border-[#2A2A2A] p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-[#DDE4E0] dark:border-[#2A2A2A] pb-3">
              <div>
                <h3 className="font-display text-lg font-bold">
                  {episodeModal.editing ? `Edit Episode ${episodeModal.editing.episodeNumber}` : t('admin.addEpisode')}
                </h3>
                <p className="text-[11px] text-[#3A5448] dark:text-[#B3B3B3]">
                  {selectedSeries?.title} · {selectedSeason.title}
                </p>
              </div>
              <button type="button" onClick={() => setEpisodeModal({ open: false, editing: null })} className="p-1.5 rounded-lg hover:bg-black/10 dark:hover:bg-white/10">
                <X className="w-4 h-4" />
              </button>
            </div>
            {formError && <p className="text-xs text-red-500">{formError}</p>}

            <div className="grid sm:grid-cols-3 gap-3.5">
              <div className="space-y-1">
                <label className="text-xs font-semibold">Episode # *</label>
                <input type="number" min={1} max={5000} required value={epNumber} onChange={(e) => setEpNumber(Number(e.target.value))} className={inputCls} />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-semibold">Duration</label>
                <input value={epDuration} onChange={(e) => setEpDuration(e.target.value)} placeholder="42m or 1h 05m" className={inputCls} />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-semibold">Release Date</label>
                <input type="date" value={epReleaseDate} onChange={(e) => setEpReleaseDate(e.target.value)} className={inputCls} />
              </div>
              <div className="sm:col-span-3 space-y-1">
                <label className="text-xs font-semibold">Episode Title *</label>
                <input required value={epTitle} onChange={(e) => setEpTitle(e.target.value)} className={inputCls} />
              </div>
              <div className="sm:col-span-3 space-y-1">
                <label className="text-xs font-semibold">Description</label>
                <textarea rows={3} value={epDesc} onChange={(e) => setEpDesc(e.target.value)} className={inputCls} />
              </div>
              <div className="sm:col-span-3">
                <MediaUploadField label="Episode Thumbnail (16:9)" value={epThumb} onChange={setEpThumb} kind="image" folder="series/episodes/thumbs" previewAspect="landscape" />
              </div>
              <div className="sm:col-span-3">
                <MediaUploadField
                  label="Episode Video Stream (MP4, WebM, or HLS .m3u8)"
                  value={epVideoUrl}
                  onChange={setEpVideoUrl}
                  kind="video"
                  folder="series/episodes/videos"
                />
              </div>

              {/* Subtitle Track Builder */}
              <div className="sm:col-span-3 rounded-lg border border-[#DDE4E0] dark:border-[#2A2A2A] p-3 space-y-2.5 bg-[#F4F6F5]/60 dark:bg-[#0B0B0B]/60">
                <p className="text-xs font-semibold">Subtitle Tracks (WebVTT)</p>
                <div className="grid sm:grid-cols-12 gap-2 items-end">
                  <div className="sm:col-span-2">
                    <input value={epSubLang} onChange={(e) => setEpSubLang(e.target.value)} placeholder="en" className={inputCls} />
                  </div>
                  <div className="sm:col-span-3">
                    <input value={epSubLabel} onChange={(e) => setEpSubLabel(e.target.value)} placeholder="English" className={inputCls} />
                  </div>
                  <div className="sm:col-span-5">
                    <MediaUploadField label="" value={epSubUrl} onChange={setEpSubUrl} kind="subtitle" folder="series/episodes/subs" placeholder="Optional .vtt URL" />
                  </div>
                  <div className="sm:col-span-2">
                    <button type="button" onClick={addEpisodeSubtitle} className="w-full py-2 rounded-lg bg-[#123D2A] dark:bg-[#2A2A2A] text-white text-xs font-semibold hover:bg-[#FF7A00]">
                      Add
                    </button>
                  </div>
                </div>
                {parseSubtitleTracks(epSubtitles).length > 0 && (
                  <div className="space-y-1">
                    {parseSubtitleTracks(epSubtitles).map((tr, i) => (
                      <div key={`${tr.lang}_${i}`} className="flex items-center justify-between text-xs px-2.5 py-1 rounded bg-[#FFFFFF] dark:bg-[#181818] border border-[#DDE4E0] dark:border-[#2A2A2A]">
                        <span className="truncate">
                          <strong className="font-mono">{tr.lang}</strong> · {tr.label} {tr.url ? `(${tr.url})` : ''}
                        </span>
                        <button type="button" onClick={() => setEpSubtitles((p) => p.filter((_, idx) => idx !== i))} className="text-red-500 p-0.5">
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="sm:col-span-3 space-y-1">
                <label className="text-xs font-semibold">{t('admin.status')}</label>
                <select value={epStatus} onChange={(e) => setEpStatus(e.target.value as ContentStatus)} className={inputCls}>
                  <option value="published">{t('admin.statusPublished')}</option>
                  <option value="draft">{t('admin.statusDraft')}</option>
                  <option value="unpublished">{t('admin.statusUnpublished')}</option>
                </select>
              </div>
            </div>

            <div className="flex justify-end gap-2.5 pt-3 border-t border-[#DDE4E0] dark:border-[#2A2A2A]">
              <button type="button" onClick={() => setEpisodeModal({ open: false, editing: null })} className="px-4 py-2 rounded-lg text-xs font-semibold border border-[#DDE4E0] dark:border-[#2A2A2A]">
                {t('action.cancel')}
              </button>
              <button type="submit" disabled={saving} className="px-5 py-2 rounded-lg text-xs font-semibold bg-[#FF7A00] hover:bg-[#E56D00] text-white disabled:opacity-50">
                {saving ? t('action.saving') : t('action.save')}
              </button>
            </div>
          </form>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(confirmState?.open)}
        title={confirmState?.title || t('admin.confirmDelete')}
        message={confirmState?.message || t('admin.confirmDeleteBody')}
        loading={saving}
        onCancel={() => setConfirmState(null)}
        onConfirm={async () => {
          if (!confirmState) return;
          setSaving(true);
          try {
            await confirmState.action();
            setConfirmState(null);
          } finally {
            setSaving(false);
          }
        }}
      />
    </div>
  );
};
