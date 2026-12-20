import {
  collection,
  collectionGroup,
  deleteDoc,
  doc,
  documentId,
  getDoc,
  getDocs,
  increment,
  limit,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  startAfter,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
  type DocumentData,
  type Query,
  type QueryDocumentSnapshot,
  type QuerySnapshot,
} from 'firebase/firestore';
import { db, auth, handleFirestoreError, OperationType } from '../lib/firebase';
import {
  clampString,
  detectDeviceCategory,
  estimateReadTime,
  generateDocId,
  getTodayKeys,
  parseDurationToSeconds,
  safeAvatarUrl,
  safeUrl,
  sanitizeHtml,
  toSlug,
} from '../lib/sanitize';
import type {
  AdminRecord,
  AdminRole,
  AnalyticsSearchLog,
  AnalyticsSession,
  CategoryItem,
  CommentItem,
  ContentStatus,
  ContentViewRecord,
  Episode,
  GenreItem,
  HeroBanner,
  Movie,
  MyListItem,
  NewsArticle,
  NotificationItem,
  NotificationType,
  SearchHistoryItem,
  Season,
  Series,
  SystemConfig,
  TrackedContentViewType,
  UserProfile,
  VideoItem,
  VipBillingCycle,
  VipPlan,
  VipStatus,
  VipSubscription,
  WatchHistoryItem,
} from '../types';

function tsMillis(t?: Timestamp | null): number {
  if (!t) return 0;
  try {
    return typeof t.toMillis === 'function' ? t.toMillis() : 0;
  } catch {
    return 0;
  }
}

function requireUid(): string {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Authentication required.');
  return uid;
}

async function isVerifiedFirebaseSession(): Promise<boolean> {
  const current = auth.currentUser;
  if (!current) return false;
  if (current.emailVerified) return true;
  try {
    const tokenResult = await current.getIdTokenResult();
    return tokenResult.claims?.deltaVerified === true && typeof tokenResult.claims?.deltaDid === 'string';
  } catch {
    return false;
  }
}

// -----------------------------------------------------------------------------
// MOVIES
// -----------------------------------------------------------------------------
export async function fetchMovies(includeAllForAdmin = false): Promise<Movie[]> {
  const path = 'movies';
  try {
    const q = includeAllForAdmin
      ? query(collection(db, path), limit(150))
      : query(collection(db, path), where('status', '==', 'published'), limit(150));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<Movie, 'id'>) }))
      .sort((a, b) => tsMillis(b.createdAt) - tsMillis(a.createdAt));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function fetchMovieById(id: string): Promise<Movie | null> {
  const path = `movies/${id}`;
  try {
    const snap = await getDoc(doc(db, 'movies', id));
    if (!snap.exists()) return null;
    return { id: snap.id, ...(snap.data() as Omit<Movie, 'id'>) };
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }
}

export type MovieInput = Omit<
  Movie,
  'id' | 'viewsCount' | 'likesCount' | 'completionsCount' | 'totalWatchSeconds' | 'createdBy' | 'createdAt' | 'updatedAt'
>;

export async function createMovie(input: MovieInput, customId?: string): Promise<string> {
  const uid = requireUid();
  const id = customId || generateDocId('mov');
  const path = `movies/${id}`;
  try {
    const durationSec = input.durationSeconds > 0 ? Math.round(input.durationSeconds) : parseDurationToSeconds(input.duration);
    await setDoc(doc(db, 'movies', id), {
      title: clampString(input.title, 200),
      description: clampString(input.description, 4000),
      posterUrl: safeUrl(input.posterUrl),
      backdropUrl: safeUrl(input.backdropUrl),
      releaseYear: Math.max(1900, Math.min(2100, Math.round(Number(input.releaseYear) || new Date().getFullYear()))),
      genre: clampString(input.genre, 100),
      category: clampString(input.category, 100),
      duration: clampString(input.duration, 40),
      durationSeconds: Math.max(0, Math.min(86400, durationSec)),
      contentRating: clampString(input.contentRating, 20),
      cast: (input.cast || []).map((c) => clampString(c, 100)).filter(Boolean).slice(0, 25),
      director: clampString(input.director, 120),
      language: clampString(input.language, 60),
      subtitleTracks: (input.subtitleTracks || []).map((s) => s.trim().slice(0, 1180)).filter(Boolean).slice(0, 15),
      trailerUrl: safeUrl(input.trailerUrl),
      videoUrl: safeUrl(input.videoUrl),
      isTrending: Boolean(input.isTrending),
      isPopular: Boolean(input.isPopular),
      isVip: Boolean(input.isVip),
      status: input.status || 'draft',
      viewsCount: 0,
      uniqueViewsCount: 0,
      likesCount: 0,
      completionsCount: 0,
      totalWatchSeconds: 0,
      createdBy: uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return id;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function updateMovie(id: string, input: Partial<MovieInput>): Promise<void> {
  const path = `movies/${id}`;
  try {
    const payload: Record<string, unknown> = { updatedAt: serverTimestamp() };
    if (input.title !== undefined) payload.title = clampString(input.title, 200);
    if (input.description !== undefined) payload.description = clampString(input.description, 4000);
    if (input.posterUrl !== undefined) payload.posterUrl = safeUrl(input.posterUrl);
    if (input.backdropUrl !== undefined) payload.backdropUrl = safeUrl(input.backdropUrl);
    if (input.releaseYear !== undefined) {
      payload.releaseYear = Math.max(1900, Math.min(2100, Math.round(Number(input.releaseYear) || 2026)));
    }
    if (input.genre !== undefined) payload.genre = clampString(input.genre, 100);
    if (input.category !== undefined) payload.category = clampString(input.category, 100);
    if (input.duration !== undefined) {
      payload.duration = clampString(input.duration, 40);
      if (input.durationSeconds === undefined) {
        payload.durationSeconds = parseDurationToSeconds(input.duration);
      }
    }
    if (input.durationSeconds !== undefined) {
      payload.durationSeconds = Math.max(0, Math.min(86400, Math.round(input.durationSeconds)));
    }
    if (input.contentRating !== undefined) payload.contentRating = clampString(input.contentRating, 20);
    if (input.cast !== undefined) {
      payload.cast = input.cast.map((c) => clampString(c, 100)).filter(Boolean).slice(0, 25);
    }
    if (input.director !== undefined) payload.director = clampString(input.director, 120);
    if (input.language !== undefined) payload.language = clampString(input.language, 60);
    if (input.subtitleTracks !== undefined) {
      payload.subtitleTracks = input.subtitleTracks.map((s) => s.trim().slice(0, 1180)).filter(Boolean).slice(0, 15);
    }
    if (input.trailerUrl !== undefined) payload.trailerUrl = safeUrl(input.trailerUrl);
    if (input.videoUrl !== undefined) payload.videoUrl = safeUrl(input.videoUrl);
    if (input.isTrending !== undefined) payload.isTrending = Boolean(input.isTrending);
    if (input.isPopular !== undefined) payload.isPopular = Boolean(input.isPopular);
    if (input.isVip !== undefined) payload.isVip = Boolean(input.isVip);
    if (input.status !== undefined) payload.status = input.status;
    await updateDoc(doc(db, 'movies', id), payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function deleteMovie(id: string): Promise<void> {
  const path = `movies/${id}`;
  try {
    await deleteDoc(doc(db, 'movies', id));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

// -----------------------------------------------------------------------------
// SERIES, SEASONS & EPISODES (Strict non-destructive hierarchy!)
// -----------------------------------------------------------------------------
export async function fetchSeriesList(includeAllForAdmin = false): Promise<Series[]> {
  const path = 'series';
  try {
    const q = includeAllForAdmin
      ? query(collection(db, path), limit(150))
      : query(collection(db, path), where('status', '==', 'published'), limit(150));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<Series, 'id'>) }))
      .sort((a, b) => tsMillis(b.createdAt) - tsMillis(a.createdAt));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function fetchSeriesById(id: string): Promise<Series | null> {
  const path = `series/${id}`;
  try {
    const snap = await getDoc(doc(db, 'series', id));
    if (!snap.exists()) return null;
    return { id: snap.id, ...(snap.data() as Omit<Series, 'id'>) };
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }
}

export type SeriesInput = Omit<
  Series,
  'id' | 'seasonsCount' | 'episodesCount' | 'viewsCount' | 'likesCount' | 'createdBy' | 'createdAt' | 'updatedAt'
>;

export async function createSeries(input: SeriesInput, customId?: string): Promise<string> {
  const uid = requireUid();
  const id = customId || generateDocId('ser');
  const path = `series/${id}`;
  try {
    await setDoc(doc(db, 'series', id), {
      title: clampString(input.title, 200),
      description: clampString(input.description, 4000),
      posterUrl: safeUrl(input.posterUrl),
      backdropUrl: safeUrl(input.backdropUrl),
      releaseYear: Math.max(1900, Math.min(2100, Math.round(Number(input.releaseYear) || new Date().getFullYear()))),
      genre: clampString(input.genre, 100),
      category: clampString(input.category, 100),
      contentRating: clampString(input.contentRating, 20),
      cast: (input.cast || []).map((c) => clampString(c, 100)).filter(Boolean).slice(0, 25),
      creator: clampString(input.creator, 120),
      language: clampString(input.language, 60),
      seasonsCount: 0,
      episodesCount: 0,
      trailerUrl: safeUrl(input.trailerUrl),
      isFeatured: Boolean(input.isFeatured),
      isPopular: Boolean(input.isPopular),
      isTrending: Boolean(input.isTrending),
      isVip: Boolean(input.isVip),
      status: input.status || 'draft',
      viewsCount: 0,
      uniqueViewsCount: 0,
      likesCount: 0,
      createdBy: uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return id;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function updateSeries(id: string, input: Partial<SeriesInput>): Promise<void> {
  const path = `series/${id}`;
  try {
    const payload: Record<string, unknown> = { updatedAt: serverTimestamp() };
    if (input.title !== undefined) payload.title = clampString(input.title, 200);
    if (input.description !== undefined) payload.description = clampString(input.description, 4000);
    if (input.posterUrl !== undefined) payload.posterUrl = safeUrl(input.posterUrl);
    if (input.backdropUrl !== undefined) payload.backdropUrl = safeUrl(input.backdropUrl);
    if (input.releaseYear !== undefined) {
      payload.releaseYear = Math.max(1900, Math.min(2100, Math.round(Number(input.releaseYear) || 2026)));
    }
    if (input.genre !== undefined) payload.genre = clampString(input.genre, 100);
    if (input.category !== undefined) payload.category = clampString(input.category, 100);
    if (input.contentRating !== undefined) payload.contentRating = clampString(input.contentRating, 20);
    if (input.cast !== undefined) {
      payload.cast = input.cast.map((c) => clampString(c, 100)).filter(Boolean).slice(0, 25);
    }
    if (input.creator !== undefined) payload.creator = clampString(input.creator, 120);
    if (input.language !== undefined) payload.language = clampString(input.language, 60);
    if (input.trailerUrl !== undefined) payload.trailerUrl = safeUrl(input.trailerUrl);
    if (input.isFeatured !== undefined) payload.isFeatured = Boolean(input.isFeatured);
    if (input.isPopular !== undefined) payload.isPopular = Boolean(input.isPopular);
    if (input.isTrending !== undefined) payload.isTrending = Boolean(input.isTrending);
    if (input.isVip !== undefined) payload.isVip = Boolean(input.isVip);
    if (input.status !== undefined) payload.status = input.status;
    await updateDoc(doc(db, 'series', id), payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function deleteSeries(id: string): Promise<void> {
  const path = `series/${id}`;
  try {
    // Clean up child seasons & episodes safely
    const seasonsSnap = await getDocs(query(collection(db, `series/${id}/seasons`), limit(100)));
    for (const sDoc of seasonsSnap.docs) {
      const epsSnap = await getDocs(query(collection(db, `series/${id}/seasons/${sDoc.id}/episodes`), limit(200)));
      const batch = writeBatch(db);
      epsSnap.docs.forEach((eDoc) => batch.delete(eDoc.ref));
      batch.delete(sDoc.ref);
      await batch.commit();
    }
    await deleteDoc(doc(db, 'series', id));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function fetchSeasons(seriesId: string, includeAllForAdmin = false): Promise<Season[]> {
  const path = `series/${seriesId}/seasons`;
  try {
    const q = includeAllForAdmin
      ? query(collection(db, path), limit(100))
      : query(collection(db, path), where('status', '==', 'published'), limit(100));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<Season, 'id'>) }))
      .sort((a, b) => a.seasonNumber - b.seasonNumber);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

async function recalcSeriesCounts(seriesId: string): Promise<void> {
  const seasons = await fetchSeasons(seriesId, true);
  let totalEps = 0;
  for (const s of seasons) {
    totalEps += s.episodesCount || 0;
  }
  await updateDoc(doc(db, 'series', seriesId), {
    seasonsCount: seasons.length,
    episodesCount: totalEps,
    updatedAt: serverTimestamp(),
  });
}

export async function createSeason(
  seriesId: string,
  input: {
    seasonNumber: number;
    title: string;
    description: string;
    posterUrl: string;
    releaseYear: number;
    status: ContentStatus;
  },
  customId?: string
): Promise<string> {
  // Always generate a unique independent doc ID so adding Season 2 NEVER overwrites Season 1
  const id = customId || generateDocId(`s${Math.max(1, Math.round(input.seasonNumber))}`);
  const path = `series/${seriesId}/seasons/${id}`;
  try {
    await setDoc(doc(db, `series/${seriesId}/seasons`, id), {
      seriesId,
      seasonNumber: Math.max(1, Math.min(500, Math.round(Number(input.seasonNumber) || 1))),
      title: clampString(input.title || `Season ${input.seasonNumber}`, 200),
      description: clampString(input.description, 2000),
      posterUrl: safeUrl(input.posterUrl),
      releaseYear: Math.max(1900, Math.min(2100, Math.round(Number(input.releaseYear) || new Date().getFullYear()))),
      episodesCount: 0,
      status: input.status || 'published',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await recalcSeriesCounts(seriesId);
    return id;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function updateSeason(
  seriesId: string,
  seasonId: string,
  input: Partial<{
    seasonNumber: number;
    title: string;
    description: string;
    posterUrl: string;
    releaseYear: number;
    status: ContentStatus;
  }>
): Promise<void> {
  const path = `series/${seriesId}/seasons/${seasonId}`;
  try {
    const payload: Record<string, unknown> = { updatedAt: serverTimestamp() };
    if (input.seasonNumber !== undefined) payload.seasonNumber = Math.max(1, Math.min(500, Math.round(input.seasonNumber)));
    if (input.title !== undefined) payload.title = clampString(input.title, 200);
    if (input.description !== undefined) payload.description = clampString(input.description, 2000);
    if (input.posterUrl !== undefined) payload.posterUrl = safeUrl(input.posterUrl);
    if (input.releaseYear !== undefined) payload.releaseYear = Math.max(1900, Math.min(2100, Math.round(input.releaseYear)));
    if (input.status !== undefined) payload.status = input.status;
    await updateDoc(doc(db, `series/${seriesId}/seasons`, seasonId), payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function deleteSeason(seriesId: string, seasonId: string): Promise<void> {
  const path = `series/${seriesId}/seasons/${seasonId}`;
  try {
    const epsSnap = await getDocs(query(collection(db, `${path}/episodes`), limit(200)));
    const batch = writeBatch(db);
    epsSnap.docs.forEach((eDoc) => batch.delete(eDoc.ref));
    batch.delete(doc(db, `series/${seriesId}/seasons`, seasonId));
    await batch.commit();
    await recalcSeriesCounts(seriesId);
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function fetchEpisodes(
  seriesId: string,
  seasonId: string,
  includeAllForAdmin = false
): Promise<Episode[]> {
  const path = `series/${seriesId}/seasons/${seasonId}/episodes`;
  try {
    const q = includeAllForAdmin
      ? query(collection(db, path), limit(200))
      : query(collection(db, path), where('status', '==', 'published'), limit(200));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<Episode, 'id'>) }))
      .sort((a, b) => (a.sortOrder !== b.sortOrder ? a.sortOrder - b.sortOrder : a.episodeNumber - b.episodeNumber));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function fetchAllEpisodesGroup(includeAllForAdmin = false): Promise<Episode[]> {
  const path = 'collectionGroup:episodes';
  try {
    const q = includeAllForAdmin
      ? query(collectionGroup(db, 'episodes'), limit(500))
      : query(collectionGroup(db, 'episodes'), where('status', '==', 'published'), limit(500));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Episode, 'id'>) }));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function fetchAllSeasonsGroup(includeAllForAdmin = false): Promise<Season[]> {
  const path = 'collectionGroup:seasons';
  try {
    const q = includeAllForAdmin
      ? query(collectionGroup(db, 'seasons'), limit(250))
      : query(collectionGroup(db, 'seasons'), where('status', '==', 'published'), limit(250));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Season, 'id'>) }));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

async function recalcSeasonEpisodeCount(seriesId: string, seasonId: string): Promise<void> {
  const eps = await fetchEpisodes(seriesId, seasonId, true);
  await updateDoc(doc(db, `series/${seriesId}/seasons`, seasonId), {
    episodesCount: eps.length,
    updatedAt: serverTimestamp(),
  });
  await recalcSeriesCounts(seriesId);
}

export async function createEpisode(
  seriesId: string,
  seasonId: string,
  input: {
    seasonNumber: number;
    episodeNumber: number;
    sortOrder?: number;
    title: string;
    description: string;
    thumbnailUrl: string;
    duration: string;
    durationSeconds?: number;
    releaseDate: string;
    videoUrl: string;
    subtitleTracks: string[];
    status: ContentStatus;
  },
  customId?: string
): Promise<string> {
  // Unique immutable document ID ensures adding Episode 6 preserves Episodes 1-5 untouched
  const id = customId || generateDocId(`ep${Math.max(1, Math.round(input.episodeNumber))}`);
  const path = `series/${seriesId}/seasons/${seasonId}/episodes/${id}`;
  try {
    const durSec =
      input.durationSeconds && input.durationSeconds > 0
        ? Math.round(input.durationSeconds)
        : parseDurationToSeconds(input.duration);
    await setDoc(doc(db, `series/${seriesId}/seasons/${seasonId}/episodes`, id), {
      seriesId,
      seasonId,
      seasonNumber: Math.max(1, Math.min(500, Math.round(Number(input.seasonNumber) || 1))),
      episodeNumber: Math.max(1, Math.min(5000, Math.round(Number(input.episodeNumber) || 1))),
      sortOrder: Math.max(0, Math.min(10000, Math.round(input.sortOrder ?? input.episodeNumber))),
      title: clampString(input.title, 200),
      description: clampString(input.description, 3000),
      thumbnailUrl: safeUrl(input.thumbnailUrl),
      duration: clampString(input.duration, 40),
      durationSeconds: Math.max(0, Math.min(86400, durSec)),
      releaseDate: clampString(input.releaseDate, 40),
      videoUrl: safeUrl(input.videoUrl),
      subtitleTracks: (input.subtitleTracks || []).map((s) => s.trim().slice(0, 1180)).filter(Boolean).slice(0, 15),
      status: input.status || 'published',
      viewsCount: 0,
      uniqueViewsCount: 0,
      likesCount: 0,
      completionsCount: 0,
      totalWatchSeconds: 0,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await recalcSeasonEpisodeCount(seriesId, seasonId);
    return id;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function updateEpisode(
  seriesId: string,
  seasonId: string,
  episodeId: string,
  input: Partial<{
    seasonNumber: number;
    episodeNumber: number;
    sortOrder: number;
    title: string;
    description: string;
    thumbnailUrl: string;
    duration: string;
    durationSeconds: number;
    releaseDate: string;
    videoUrl: string;
    subtitleTracks: string[];
    status: ContentStatus;
  }>
): Promise<void> {
  // Targeted document update so editing one episode NEVER touches other episodes
  const path = `series/${seriesId}/seasons/${seasonId}/episodes/${episodeId}`;
  try {
    const payload: Record<string, unknown> = { updatedAt: serverTimestamp() };
    if (input.seasonNumber !== undefined) payload.seasonNumber = Math.max(1, Math.min(500, Math.round(input.seasonNumber)));
    if (input.episodeNumber !== undefined) payload.episodeNumber = Math.max(1, Math.min(5000, Math.round(input.episodeNumber)));
    if (input.sortOrder !== undefined) payload.sortOrder = Math.max(0, Math.min(10000, Math.round(input.sortOrder)));
    if (input.title !== undefined) payload.title = clampString(input.title, 200);
    if (input.description !== undefined) payload.description = clampString(input.description, 3000);
    if (input.thumbnailUrl !== undefined) payload.thumbnailUrl = safeUrl(input.thumbnailUrl);
    if (input.duration !== undefined) {
      payload.duration = clampString(input.duration, 40);
      if (input.durationSeconds === undefined) payload.durationSeconds = parseDurationToSeconds(input.duration);
    }
    if (input.durationSeconds !== undefined) {
      payload.durationSeconds = Math.max(0, Math.min(86400, Math.round(input.durationSeconds)));
    }
    if (input.releaseDate !== undefined) payload.releaseDate = clampString(input.releaseDate, 40);
    if (input.videoUrl !== undefined) payload.videoUrl = safeUrl(input.videoUrl);
    if (input.subtitleTracks !== undefined) {
      payload.subtitleTracks = input.subtitleTracks.map((s) => s.trim().slice(0, 1180)).filter(Boolean).slice(0, 15);
    }
    if (input.status !== undefined) payload.status = input.status;
    await updateDoc(doc(db, `series/${seriesId}/seasons/${seasonId}/episodes`, episodeId), payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function reorderEpisodes(
  seriesId: string,
  seasonId: string,
  orderedEpisodeIds: string[]
): Promise<void> {
  const path = `series/${seriesId}/seasons/${seasonId}/episodes`;
  try {
    const batch = writeBatch(db);
    orderedEpisodeIds.forEach((epId, idx) => {
      batch.update(doc(db, path, epId), {
        sortOrder: idx + 1,
        episodeNumber: idx + 1,
        updatedAt: serverTimestamp(),
      });
    });
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function deleteEpisode(seriesId: string, seasonId: string, episodeId: string): Promise<void> {
  const path = `series/${seriesId}/seasons/${seasonId}/episodes/${episodeId}`;
  try {
    await deleteDoc(doc(db, `series/${seriesId}/seasons/${seasonId}/episodes`, episodeId));
    await recalcSeasonEpisodeCount(seriesId, seasonId);
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

// -----------------------------------------------------------------------------
// STANDALONE VIDEOS
// -----------------------------------------------------------------------------
export async function fetchVideos(includeAllForAdmin = false): Promise<VideoItem[]> {
  const path = 'videos';
  try {
    const q = includeAllForAdmin
      ? query(collection(db, path), limit(150))
      : query(collection(db, path), where('status', '==', 'published'), limit(150));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<VideoItem, 'id'>) }))
      .sort((a, b) => tsMillis(b.createdAt) - tsMillis(a.createdAt));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function fetchVideoById(id: string): Promise<VideoItem | null> {
  const path = `videos/${id}`;
  try {
    const snap = await getDoc(doc(db, 'videos', id));
    if (!snap.exists()) return null;
    return { id: snap.id, ...(snap.data() as Omit<VideoItem, 'id'>) };
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }
}

export type VideoInput = Omit<
  VideoItem,
  'id' | 'viewsCount' | 'likesCount' | 'completionsCount' | 'totalWatchSeconds' | 'createdBy' | 'createdAt' | 'updatedAt'
>;

export async function createVideo(input: VideoInput, customId?: string): Promise<string> {
  const uid = requireUid();
  const id = customId || generateDocId('vid');
  const path = `videos/${id}`;
  try {
    const durSec = input.durationSeconds > 0 ? Math.round(input.durationSeconds) : parseDurationToSeconds(input.duration);
    await setDoc(doc(db, 'videos', id), {
      title: clampString(input.title, 200),
      description: clampString(input.description, 4000),
      thumbnailUrl: safeUrl(input.thumbnailUrl),
      category: clampString(input.category || 'Entertainment', 100),
      genre: clampString(input.genre, 100),
      duration: clampString(input.duration, 40),
      durationSeconds: Math.max(0, Math.min(86400, durSec)),
      uploadDate: clampString(input.uploadDate || new Date().toISOString().slice(0, 10), 40),
      videoUrl: safeUrl(input.videoUrl),
      subtitleTracks: (input.subtitleTracks || []).map((s) => s.trim().slice(0, 1180)).filter(Boolean).slice(0, 15),
      creatorName: clampString(input.creatorName, 120),
      contentRating: clampString(input.contentRating, 20),
      isTrending: Boolean(input.isTrending),
      isVip: Boolean(input.isVip),
      status: input.status || 'draft',
      viewsCount: 0,
      uniqueViewsCount: 0,
      likesCount: 0,
      completionsCount: 0,
      totalWatchSeconds: 0,
      createdBy: uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return id;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function updateVideo(id: string, input: Partial<VideoInput>): Promise<void> {
  const path = `videos/${id}`;
  try {
    const payload: Record<string, unknown> = { updatedAt: serverTimestamp() };
    if (input.title !== undefined) payload.title = clampString(input.title, 200);
    if (input.description !== undefined) payload.description = clampString(input.description, 4000);
    if (input.thumbnailUrl !== undefined) payload.thumbnailUrl = safeUrl(input.thumbnailUrl);
    if (input.category !== undefined) payload.category = clampString(input.category, 100);
    if (input.genre !== undefined) payload.genre = clampString(input.genre, 100);
    if (input.duration !== undefined) {
      payload.duration = clampString(input.duration, 40);
      if (input.durationSeconds === undefined) payload.durationSeconds = parseDurationToSeconds(input.duration);
    }
    if (input.durationSeconds !== undefined) payload.durationSeconds = Math.max(0, Math.min(86400, Math.round(input.durationSeconds)));
    if (input.uploadDate !== undefined) payload.uploadDate = clampString(input.uploadDate, 40);
    if (input.videoUrl !== undefined) payload.videoUrl = safeUrl(input.videoUrl);
    if (input.subtitleTracks !== undefined) {
      payload.subtitleTracks = input.subtitleTracks.map((s) => s.trim().slice(0, 1180)).filter(Boolean).slice(0, 15);
    }
    if (input.creatorName !== undefined) payload.creatorName = clampString(input.creatorName, 120);
    if (input.contentRating !== undefined) payload.contentRating = clampString(input.contentRating, 20);
    if (input.isTrending !== undefined) payload.isTrending = Boolean(input.isTrending);
    if (input.isVip !== undefined) payload.isVip = Boolean(input.isVip);
    if (input.status !== undefined) payload.status = input.status;
    await updateDoc(doc(db, 'videos', id), payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function deleteVideo(id: string): Promise<void> {
  const path = `videos/${id}`;
  try {
    await deleteDoc(doc(db, 'videos', id));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

// -----------------------------------------------------------------------------
// NEWS & EDITORIAL ARTICLES (Independent module with DOMPurify sanitization)
// -----------------------------------------------------------------------------
export async function fetchNews(includeAllForAdmin = false): Promise<NewsArticle[]> {
  const path = 'news';
  try {
    const q = includeAllForAdmin
      ? query(collection(db, path), limit(150))
      : query(collection(db, path), where('status', '==', 'published'), limit(150));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<NewsArticle, 'id'>) }))
      .sort((a, b) => tsMillis(b.createdAt) - tsMillis(a.createdAt));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function fetchNewsById(id: string): Promise<NewsArticle | null> {
  const path = `news/${id}`;
  try {
    const snap = await getDoc(doc(db, 'news', id));
    if (!snap.exists()) return null;
    return { id: snap.id, ...(snap.data() as Omit<NewsArticle, 'id'>) };
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }
}

export type NewsInput = Omit<
  NewsArticle,
  'id' | 'viewsCount' | 'likesCount' | 'createdBy' | 'createdAt' | 'updatedAt'
>;

export async function createNewsArticle(input: NewsInput, customId?: string): Promise<string> {
  const uid = requireUid();
  const id = customId || generateDocId('art');
  const path = `news/${id}`;
  try {
    const cleanHtml = sanitizeHtml(input.contentHtml);
    await setDoc(doc(db, 'news', id), {
      headline: clampString(input.headline, 240),
      summary: clampString(input.summary, 600),
      coverImageUrl: safeUrl(input.coverImageUrl),
      galleryImages: (input.galleryImages || []).map((g) => g.trim().slice(0, 1380)).filter(Boolean).slice(0, 20),
      author: clampString(input.author || auth.currentUser?.displayName || 'dFlix+ Editorial', 120),
      category: clampString(input.category || 'Entertainment', 100),
      publishedDate: clampString(input.publishedDate || new Date().toISOString().slice(0, 10), 40),
      contentHtml: cleanHtml,
      readTimeMinutes: Math.max(1, Math.min(180, Math.round(input.readTimeMinutes || estimateReadTime(cleanHtml)))),
      tags: (input.tags || []).map((t) => clampString(t, 60)).filter(Boolean).slice(0, 12),
      isFeatured: Boolean(input.isFeatured),
      isTrending: Boolean(input.isTrending),
      status: input.status || 'draft',
      viewsCount: 0,
      uniqueViewsCount: 0,
      likesCount: 0,
      createdBy: uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return id;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function updateNewsArticle(id: string, input: Partial<NewsInput>): Promise<void> {
  const path = `news/${id}`;
  try {
    const payload: Record<string, unknown> = { updatedAt: serverTimestamp() };
    if (input.headline !== undefined) payload.headline = clampString(input.headline, 240);
    if (input.summary !== undefined) payload.summary = clampString(input.summary, 600);
    if (input.coverImageUrl !== undefined) payload.coverImageUrl = safeUrl(input.coverImageUrl);
    if (input.galleryImages !== undefined) {
      payload.galleryImages = input.galleryImages.map((g) => g.trim().slice(0, 1380)).filter(Boolean).slice(0, 20);
    }
    if (input.author !== undefined) payload.author = clampString(input.author, 120);
    if (input.category !== undefined) payload.category = clampString(input.category, 100);
    if (input.publishedDate !== undefined) payload.publishedDate = clampString(input.publishedDate, 40);
    if (input.contentHtml !== undefined) {
      const clean = sanitizeHtml(input.contentHtml);
      payload.contentHtml = clean;
      payload.readTimeMinutes = estimateReadTime(clean);
    }
    if (input.readTimeMinutes !== undefined) {
      payload.readTimeMinutes = Math.max(1, Math.min(180, Math.round(input.readTimeMinutes)));
    }
    if (input.tags !== undefined) {
      payload.tags = input.tags.map((t) => clampString(t, 60)).filter(Boolean).slice(0, 12);
    }
    if (input.isFeatured !== undefined) payload.isFeatured = Boolean(input.isFeatured);
    if (input.isTrending !== undefined) payload.isTrending = Boolean(input.isTrending);
    if (input.status !== undefined) payload.status = input.status;
    await updateDoc(doc(db, 'news', id), payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function deleteNewsArticle(id: string): Promise<void> {
  const path = `news/${id}`;
  try {
    await deleteDoc(doc(db, 'news', id));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

// -----------------------------------------------------------------------------
// CATEGORIES, GENRES & HERO BANNERS
// -----------------------------------------------------------------------------
export async function fetchCategories(includeAllForAdmin = false): Promise<CategoryItem[]> {
  const path = 'categories';
  try {
    const q = includeAllForAdmin
      ? query(collection(db, path), limit(100))
      : query(collection(db, path), where('status', '==', 'published'), limit(100));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<CategoryItem, 'id'>) }))
      .sort((a, b) => a.sortOrder - b.sortOrder);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function saveCategory(
  input: { name: string; scope: CategoryItem['scope']; description: string; sortOrder: number; status: ContentStatus },
  existingId?: string
): Promise<string> {
  const id = existingId || generateDocId('cat');
  const path = `categories/${id}`;
  try {
    if (existingId) {
      await updateDoc(doc(db, 'categories', id), {
        name: clampString(input.name, 80),
        slug: toSlug(input.name),
        scope: input.scope,
        description: clampString(input.description, 400),
        sortOrder: Math.max(0, Math.min(1000, Math.round(input.sortOrder || 0))),
        status: input.status,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(doc(db, 'categories', id), {
        name: clampString(input.name, 80),
        slug: toSlug(input.name),
        scope: input.scope,
        description: clampString(input.description, 400),
        sortOrder: Math.max(0, Math.min(1000, Math.round(input.sortOrder || 0))),
        status: input.status,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    return id;
  } catch (err) {
    handleFirestoreError(err, existingId ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function deleteCategory(id: string): Promise<void> {
  const path = `categories/${id}`;
  try {
    await deleteDoc(doc(db, 'categories', id));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function fetchGenres(includeAllForAdmin = false): Promise<GenreItem[]> {
  const path = 'genres';
  try {
    const q = includeAllForAdmin
      ? query(collection(db, path), limit(100))
      : query(collection(db, path), where('status', '==', 'published'), limit(100));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<GenreItem, 'id'>) }))
      .sort((a, b) => a.sortOrder - b.sortOrder);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function saveGenre(
  input: { name: string; description: string; sortOrder: number; status: ContentStatus },
  existingId?: string
): Promise<string> {
  const id = existingId || generateDocId('gen');
  const path = `genres/${id}`;
  try {
    if (existingId) {
      await updateDoc(doc(db, 'genres', id), {
        name: clampString(input.name, 80),
        slug: toSlug(input.name),
        description: clampString(input.description, 400),
        sortOrder: Math.max(0, Math.min(1000, Math.round(input.sortOrder || 0))),
        status: input.status,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(doc(db, 'genres', id), {
        name: clampString(input.name, 80),
        slug: toSlug(input.name),
        description: clampString(input.description, 400),
        sortOrder: Math.max(0, Math.min(1000, Math.round(input.sortOrder || 0))),
        status: input.status,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    return id;
  } catch (err) {
    handleFirestoreError(err, existingId ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function deleteGenre(id: string): Promise<void> {
  const path = `genres/${id}`;
  try {
    await deleteDoc(doc(db, 'genres', id));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function fetchHeroBanners(includeAllForAdmin = false): Promise<HeroBanner[]> {
  const path = 'heroBanners';
  try {
    const q = includeAllForAdmin
      ? query(collection(db, path), limit(40))
      : query(collection(db, path), where('isActive', '==', true), limit(20));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<HeroBanner, 'id'>) }))
      .sort((a, b) => a.displayOrder - b.displayOrder);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function saveHeroBanner(
  input: Omit<HeroBanner, 'id' | 'createdAt' | 'updatedAt'>,
  existingId?: string
): Promise<string> {
  const id = existingId || generateDocId('hero');
  const path = `heroBanners/${id}`;
  try {
    const base = {
      title: clampString(input.title, 200),
      description: clampString(input.description, 500),
      backdropUrl: safeUrl(input.backdropUrl),
      contentType: input.contentType,
      contentId: clampString(input.contentId, 128),
      category: clampString(input.category, 80),
      genre: clampString(input.genre, 80),
      releaseYear: Math.max(1900, Math.min(2100, Math.round(Number(input.releaseYear) || new Date().getFullYear()))),
      contentRating: clampString(input.contentRating, 20),
      ctaLabel: clampString(input.ctaLabel, 60),
      ctaUrl: safeUrl(input.ctaUrl),
      displayOrder: Math.max(0, Math.min(100, Math.round(input.displayOrder || 0))),
      isActive: Boolean(input.isActive),
      updatedAt: serverTimestamp(),
    };
    if (existingId) {
      await updateDoc(doc(db, 'heroBanners', id), base);
    } else {
      await setDoc(doc(db, 'heroBanners', id), { ...base, createdAt: serverTimestamp() });
    }
    return id;
  } catch (err) {
    handleFirestoreError(err, existingId ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function deleteHeroBanner(id: string): Promise<void> {
  const path = `heroBanners/${id}`;
  try {
    await deleteDoc(doc(db, 'heroBanners', id));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

// -----------------------------------------------------------------------------
// MY LIST (Deduplicated per user via deterministic doc ID)
// -----------------------------------------------------------------------------
export async function fetchMyList(uid: string): Promise<MyListItem[]> {
  const path = `users/${uid}/myList`;
  try {
    const q = query(collection(db, path), where('userId', '==', uid), limit(120));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<MyListItem, 'id'>) }))
      .sort((a, b) => tsMillis(b.addedAt) - tsMillis(a.addedAt));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export function subscribeMyList(
  uid: string,
  onData: (items: MyListItem[]) => void
): () => void {
  const path = `users/${uid}/myList`;
  const q = query(collection(db, path), where('userId', '==', uid), limit(120));
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs
        .map((d) => ({ id: d.id, ...(d.data() as Omit<MyListItem, 'id'>) }))
        .sort((a, b) => tsMillis(b.addedAt) - tsMillis(a.addedAt));
      onData(items);
    },
    () => {
      // Non-blocking fallback when auth changes or listener closes
    }
  );
}

export async function addToMyList(item: Omit<MyListItem, 'id' | 'userId' | 'addedAt'>): Promise<void> {
  const uid = requireUid();
  const docId = `${item.contentType}_${item.contentId}`;
  const path = `users/${uid}/myList/${docId}`;
  try {
    const ref = doc(db, `users/${uid}/myList`, docId);
    const existing = await getDoc(ref);
    if (existing.exists()) return; // Prevent duplicate writes
    await setDoc(ref, {
      userId: uid,
      contentId: item.contentId,
      contentType: item.contentType,
      title: clampString(item.title, 200),
      posterUrl: safeUrl(item.posterUrl),
      releaseYear: Math.max(1900, Math.min(2100, Math.round(Number(item.releaseYear) || new Date().getFullYear()))),
      category: clampString(item.category, 100),
      duration: clampString(item.duration, 40),
      contentRating: clampString(item.contentRating, 20),
      addedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function removeFromMyList(contentType: 'movie' | 'series' | 'video', contentId: string): Promise<void> {
  const uid = requireUid();
  if (!(await isVerifiedFirebaseSession())) {
    throw new Error('Verified account required to update My List.');
  }
  const docId = `${contentType}_${contentId}`;
  const path = `users/${uid}/myList/${docId}`;
  try {
    await deleteDoc(doc(db, `users/${uid}/myList`, docId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

// -----------------------------------------------------------------------------
// WATCH HISTORY & CONTINUE WATCHING
// -----------------------------------------------------------------------------
export async function fetchWatchHistory(uid: string): Promise<WatchHistoryItem[]> {
  const path = `users/${uid}/watchHistory`;
  try {
    const q = query(collection(db, path), where('userId', '==', uid), limit(60));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<WatchHistoryItem, 'id'>) }))
      .sort((a, b) => tsMillis(b.updatedAt) - tsMillis(a.updatedAt));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function saveWatchProgress(
  input: Omit<WatchHistoryItem, 'id' | 'userId' | 'updatedAt'>
): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid || !(await isVerifiedFirebaseSession())) return;
  const docId =
    input.contentType === 'episode'
      ? `episode_${input.seriesId}_${input.contentId}`
      : `${input.contentType}_${input.contentId}`;
  const path = `users/${uid}/watchHistory/${docId}`;
  try {
    const ref = doc(db, `users/${uid}/watchHistory`, docId);
    const snap = await getDoc(ref);
    const progress = Math.max(0, Math.min(86400, Math.round(input.progressSeconds)));
    const duration = Math.max(0, Math.min(86400, Math.round(input.durationSeconds)));
    const completed = Boolean(input.completed || (duration > 30 && progress / duration >= 0.92));

    if (snap.exists()) {
      await updateDoc(ref, {
        progressSeconds: progress,
        durationSeconds: duration,
        completed,
        title: clampString(input.title, 200),
        subtitle: clampString(input.subtitle, 200),
        posterUrl: safeUrl(input.posterUrl),
        backdropUrl: safeUrl(input.backdropUrl),
        seasonId: clampString(input.seasonId, 128),
        seasonNumber: Math.max(0, Math.min(500, Math.round(input.seasonNumber || 0))),
        episodeNumber: Math.max(0, Math.min(5000, Math.round(input.episodeNumber || 0))),
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        userId: uid,
        contentId: input.contentId,
        contentType: input.contentType,
        seriesId: clampString(input.seriesId, 128),
        seasonId: clampString(input.seasonId, 128),
        seasonNumber: Math.max(0, Math.min(500, Math.round(input.seasonNumber || 0))),
        episodeNumber: Math.max(0, Math.min(5000, Math.round(input.episodeNumber || 0))),
        title: clampString(input.title, 200),
        subtitle: clampString(input.subtitle, 200),
        posterUrl: safeUrl(input.posterUrl),
        backdropUrl: safeUrl(input.backdropUrl),
        progressSeconds: progress,
        durationSeconds: duration,
        completed,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function clearUserWatchHistory(uid: string): Promise<void> {
  const path = `users/${uid}/watchHistory`;
  try {
    const items = await fetchWatchHistory(uid);
    const batch = writeBatch(db);
    items.forEach((item) => batch.delete(doc(db, path, item.id)));
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

// -----------------------------------------------------------------------------
// ATOMIC LIKES (Pillar 7: writeBatch synced with existsAfter)
// -----------------------------------------------------------------------------
export async function checkIsLiked(
  contentType: 'movie' | 'series' | 'video' | 'news' | 'comment' | 'episode',
  contentId: string
): Promise<boolean> {
  const uid = auth.currentUser?.uid;
  if (!uid) return false;
  const likeId = `${uid}_${contentType}_${contentId}`;
  try {
    const snap = await getDoc(doc(db, 'likes', likeId));
    return snap.exists();
  } catch {
    return false;
  }
}

export async function fetchUserLikedIds(uid: string): Promise<Set<string>> {
  const path = 'likes';
  try {
    const q = query(collection(db, path), where('userId', '==', uid), limit(500));
    const snap = await getDocs(q);
    return new Set(snap.docs.map((d) => d.id));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function toggleLike(
  contentType: 'movie' | 'series' | 'video' | 'news' | 'comment' | 'episode',
  contentId: string,
  extra?: { seriesId?: string; seasonId?: string }
): Promise<boolean> {
  const uid = requireUid();
  if (contentType === 'episode' && (!extra?.seriesId || !extra?.seasonId)) {
    throw new Error('Missing episode series or season identifier.');
  }
  const likeId = `${uid}_${contentType}_${contentId}`;
  const collectionMap: Record<Exclude<typeof contentType, 'episode'>, string> = {
    movie: 'movies',
    series: 'series',
    video: 'videos',
    news: 'news',
    comment: 'comments',
  };
  const likeRef = doc(db, 'likes', likeId);
  const targetRef =
    contentType === 'episode'
      ? doc(db, `series/${extra!.seriesId}/seasons/${extra!.seasonId}/episodes`, contentId)
      : doc(db, collectionMap[contentType], contentId);

  try {
    const existing = await getDoc(likeRef);
    const batch = writeBatch(db);
    if (existing.exists()) {
      batch.delete(likeRef);
      batch.update(targetRef, {
        likesCount: increment(-1),
        updatedAt: serverTimestamp(),
      });
      await batch.commit();
      return false;
    } else {
      batch.set(likeRef, {
        userId: uid,
        contentId,
        contentType,
        createdAt: serverTimestamp(),
      });
      batch.update(targetRef, {
        likesCount: increment(1),
        updatedAt: serverTimestamp(),
      });
      await batch.commit();
      return true;
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `likes/${likeId}`);
  }
}

// -----------------------------------------------------------------------------
// COMMENTS & REPLIES + ADMIN MODERATION
// -----------------------------------------------------------------------------
export async function fetchComments(
  contentType: 'movie' | 'series' | 'episode' | 'video' | 'news',
  contentId: string,
  includeHidden = false
): Promise<CommentItem[]> {
  const path = 'comments';
  try {
    const q = includeHidden
      ? query(collection(db, path), limit(200))
      : query(collection(db, path), where('status', '==', 'visible'), limit(200));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<CommentItem, 'id'>) }))
      .filter((c) => c.contentType === contentType && c.contentId === contentId)
      .sort((a, b) => tsMillis(b.createdAt) - tsMillis(a.createdAt));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function fetchAllCommentsForAdmin(): Promise<CommentItem[]> {
  const path = 'comments';
  try {
    const snap = await getDocs(query(collection(db, path), limit(150)));
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<CommentItem, 'id'>) }))
      .sort((a, b) => tsMillis(b.createdAt) - tsMillis(a.createdAt));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function createComment(input: {
  contentType: 'movie' | 'series' | 'episode' | 'video' | 'news';
  contentId: string;
  parentId?: string;
  body: string;
  authorName: string;
  authorPhotoUrl: string;
  authorDid?: string;
  authorUid?: string;
}): Promise<string> {
  const uid = requireUid();
  const id = generateDocId('cmt');
  const path = `comments/${id}`;
  try {
    await setDoc(doc(db, 'comments', id), {
      contentId: input.contentId,
      contentType: input.contentType,
      parentId: clampString(input.parentId || '', 128),
      userId: uid,
      authorName: clampString(input.authorName || 'dFlix+ Member', 100),
      authorPhotoUrl: safeAvatarUrl(input.authorPhotoUrl, 65536),
      ...(input.authorDid ? { authorDid: clampString(input.authorDid, 128) } : {}),
      ...(input.authorUid ? { authorUid: clampString(input.authorUid, 64) } : {}),
      body: clampString(input.body, 2000),
      likesCount: 0,
      status: 'visible',
      edited: false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return id;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function editComment(commentId: string, body: string): Promise<void> {
  const path = `comments/${commentId}`;
  try {
    await updateDoc(doc(db, 'comments', commentId), {
      body: clampString(body, 2000),
      edited: true,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function moderateComment(commentId: string, status: 'visible' | 'hidden'): Promise<void> {
  const path = `comments/${commentId}`;
  try {
    await updateDoc(doc(db, 'comments', commentId), {
      status,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function deleteComment(commentId: string): Promise<void> {
  const path = `comments/${commentId}`;
  try {
    await deleteDoc(doc(db, 'comments', commentId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

// -----------------------------------------------------------------------------
// SEARCH HISTORY & SEARCH ANALYTICS
// -----------------------------------------------------------------------------
export async function fetchSearchHistory(uid: string): Promise<SearchHistoryItem[]> {
  const path = `users/${uid}/searchHistory`;
  try {
    const q = query(collection(db, path), where('userId', '==', uid), limit(15));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<SearchHistoryItem, 'id'>) }))
      .sort((a, b) => tsMillis(b.createdAt) - tsMillis(a.createdAt));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function recordSearchQuery(searchText: string, resultsCount: number): Promise<void> {
  const uid = auth.currentUser?.uid;
  const clean = clampString(searchText, 120);
  if (!clean) return;
  if (!uid || !(await isVerifiedFirebaseSession())) return;

  try {
    const id = generateDocId('srch');
    const { dateKey } = getTodayKeys();
    const batch = writeBatch(db);
    batch.set(doc(db, `users/${uid}/searchHistory`, id), {
      userId: uid,
      query: clean,
      createdAt: serverTimestamp(),
    });
    batch.set(doc(db, 'analyticsSearchLogs', id), {
      userId: uid,
      query: clean,
      resultsCount: Math.max(0, Math.round(resultsCount)),
      dateKey,
      createdAt: serverTimestamp(),
    });
    await batch.commit();
  } catch {
    // Non-blocking search telemetry
  }
}

export async function clearSearchHistory(uid: string): Promise<void> {
  const path = `users/${uid}/searchHistory`;
  try {
    const items = await fetchSearchHistory(uid);
    const batch = writeBatch(db);
    items.forEach((item) => batch.delete(doc(db, path, item.id)));
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

// -----------------------------------------------------------------------------
// NOTIFICATIONS & READ MARKERS
// -----------------------------------------------------------------------------
export async function fetchNotifications(includeDrafts = false): Promise<NotificationItem[]> {
  const path = 'notifications';
  try {
    const q = includeDrafts
      ? query(collection(db, path), limit(60))
      : query(collection(db, path), where('status', '==', 'published'), limit(60));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<NotificationItem, 'id'>) }))
      .sort((a, b) => tsMillis(b.createdAt) - tsMillis(a.createdAt));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function fetchReadNotificationIds(uid: string): Promise<Set<string>> {
  const path = `users/${uid}/notificationReads`;
  try {
    const q = query(collection(db, path), where('userId', '==', uid), limit(150));
    const snap = await getDocs(q);
    return new Set(snap.docs.map((d) => d.id));
  } catch {
    return new Set();
  }
}

export async function markNotificationRead(notificationId: string): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid || !(await isVerifiedFirebaseSession())) return;
  const path = `users/${uid}/notificationReads/${notificationId}`;
  try {
    const ref = doc(db, `users/${uid}/notificationReads`, notificationId);
    const snap = await getDoc(ref);
    if (snap.exists()) return;
    await setDoc(ref, {
      userId: uid,
      notificationId,
      readAt: serverTimestamp(),
    });
  } catch {
    // Non-blocking
  }
}

export async function fetchDeletedNotificationIds(uid: string): Promise<Set<string>> {
  const path = `users/${uid}/notificationDeletions`;
  try {
    const q = query(collection(db, path), where('userId', '==', uid), limit(300));
    const snap = await getDocs(q);
    return new Set(snap.docs.map((d) => d.id));
  } catch {
    return new Set();
  }
}

export function subscribeDeletedNotificationIds(
  uid: string,
  onData: (ids: Set<string>) => void
): () => void {
  const path = `users/${uid}/notificationDeletions`;
  const q = query(collection(db, path), where('userId', '==', uid), limit(300));
  return onSnapshot(
    q,
    (snap) => {
      onData(new Set(snap.docs.map((d) => d.id)));
    },
    () => {
      // Non-blocking fallback when auth changes or listener closes
    }
  );
}

export async function markNotificationDeleted(notificationId: string): Promise<void> {
  const uid = requireUid();
  if (!(await isVerifiedFirebaseSession())) {
    throw new Error('Verified account required to delete notifications.');
  }
  const cleanId = notificationId.trim();
  if (!cleanId || cleanId.length > 128 || !/^[a-zA-Z0-9_-]+$/.test(cleanId)) {
    throw new Error('Invalid notification identifier.');
  }
  const path = `users/${uid}/notificationDeletions/${cleanId}`;
  try {
    const ref = doc(db, `users/${uid}/notificationDeletions`, cleanId);
    const snap = await getDoc(ref);
    if (snap.exists()) return;
    await setDoc(ref, {
      userId: uid,
      notificationId: cleanId,
      deletedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function markNotificationsDeletedBatch(notificationIds: string[]): Promise<void> {
  const uid = requireUid();
  if (!(await isVerifiedFirebaseSession())) {
    throw new Error('Verified account required to clear notifications.');
  }
  const cleanIds = Array.from(
    new Set(
      notificationIds
        .map((id) => id.trim())
        .filter((id) => Boolean(id) && id.length <= 128 && /^[a-zA-Z0-9_-]+$/.test(id))
    )
  ).slice(0, 300);
  if (cleanIds.length === 0) return;
  const path = `users/${uid}/notificationDeletions`;
  try {
    const batch = writeBatch(db);
    cleanIds.forEach((cleanId) => {
      batch.set(doc(db, path, cleanId), {
        userId: uid,
        notificationId: cleanId,
        deletedAt: serverTimestamp(),
      });
    });
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function restoreDeletedNotification(notificationId: string): Promise<void> {
  const uid = requireUid();
  if (!(await isVerifiedFirebaseSession())) {
    throw new Error('Verified account required to restore notifications.');
  }
  const cleanId = notificationId.trim();
  if (!cleanId || cleanId.length > 128 || !/^[a-zA-Z0-9_-]+$/.test(cleanId)) {
    throw new Error('Invalid notification identifier.');
  }
  const path = `users/${uid}/notificationDeletions/${cleanId}`;
  try {
    await deleteDoc(doc(db, `users/${uid}/notificationDeletions`, cleanId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export function subscribePublishedNotifications(
  onData: (items: NotificationItem[]) => void
): () => void {
  const path = 'notifications';
  const q = query(collection(db, path), where('status', '==', 'published'), limit(60));
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs
        .map((d) => ({ id: d.id, ...(d.data() as Omit<NotificationItem, 'id'>) }))
        .sort((a, b) => tsMillis(b.createdAt) - tsMillis(a.createdAt));
      onData(items);
    },
    () => {
      // Non-blocking real-time listener fallback
    }
  );
}

export async function createNotification(
  input: Omit<NotificationItem, 'id' | 'createdBy' | 'createdAt'>
): Promise<string> {
  const uid = requireUid();
  const id = generateDocId('ntf');
  const path = `notifications/${id}`;
  try {
    const payload: Record<string, unknown> = {
      title: clampString(input.title, 180),
      message: clampString(input.message, 800),
      type: input.type,
      contentType: clampString(input.contentType, 40),
      contentId: clampString(input.contentId, 128),
      imageUrl: safeUrl(input.imageUrl),
      status: input.status || 'published',
      createdBy: uid,
      createdAt: serverTimestamp(),
    };
    if (input.seriesId) payload.seriesId = clampString(input.seriesId, 128);
    if (input.seasonId) payload.seasonId = clampString(input.seasonId, 128);
    if (input.isAuto !== undefined) payload.isAuto = Boolean(input.isAuto);

    await setDoc(doc(db, 'notifications', id), payload);
    return id;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export function buildNotificationDescription(rawText: string | undefined, fallback: string): string {
  const clean = (rawText || '').replace(/\s+/g, ' ').trim();
  if (!clean) return clampString(fallback, 800);
  if (clean.length <= 180) return clean;
  return `${clean.slice(0, 177).trimEnd()}...`;
}

export async function publishAutoContentNotification(input: {
  kind: 'movie' | 'series' | 'season' | 'episode' | 'video' | 'news';
  targetId: string;
  title: string;
  message: string;
  imageUrl?: string;
  seriesId?: string;
  seasonId?: string;
}): Promise<boolean> {
  const uid = auth.currentUser?.uid;
  if (!uid || !auth.currentUser?.emailVerified) return false;
  const cleanTargetId = input.targetId.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 100);
  if (!cleanTargetId) return false;

  const typeMap: Record<typeof input.kind, NotificationType> = {
    movie: 'new_movie',
    series: 'new_series',
    season: 'new_season',
    episode: 'new_episode',
    video: 'new_video',
    news: 'news',
  };

  const docId = `auto_${input.kind}_${cleanTargetId}`.slice(0, 128);
  const ref = doc(db, 'notifications', docId);
  try {
    const existing = await getDoc(ref);
    if (existing.exists()) return false;

    const payload: Record<string, unknown> = {
      title: clampString(input.title, 180) || 'New Release on dFlix+',
      message: clampString(input.message, 800) || 'New content is now available on dFlix+.',
      type: typeMap[input.kind],
      contentType: input.kind,
      contentId: cleanTargetId,
      isAuto: true,
      imageUrl: safeUrl(input.imageUrl || ''),
      status: 'published',
      createdBy: uid,
      createdAt: serverTimestamp(),
    };
    if (input.seriesId) {
      payload.seriesId = input.seriesId.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128);
    }
    if (input.seasonId) {
      payload.seasonId = input.seasonId.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128);
    }
    await setDoc(ref, payload);
    return true;
  } catch {
    return false;
  }
}

export async function deleteNotification(id: string): Promise<void> {
  const path = `notifications/${id}`;
  try {
    await deleteDoc(doc(db, 'notifications', id));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

// -----------------------------------------------------------------------------
// REAL DEDUPLICATED ANALYTICS ENGINE (No fake metrics!)
// -----------------------------------------------------------------------------
const VISITOR_STORAGE_KEY = 'dflix_visitor_id';
const SESSION_STORAGE_KEY = 'dflix_session_id';

export function getOrCreateVisitorId(): string {
  try {
    let id = localStorage.getItem(VISITOR_STORAGE_KEY);
    if (!id || !/^[a-zA-Z0-9_-]{6,64}$/.test(id)) {
      id = generateDocId('vis');
      localStorage.setItem(VISITOR_STORAGE_KEY, id);
    }
    return id;
  } catch {
    return generateDocId('vis');
  }
}

export function getOrCreateSessionId(uid: string): string {
  const { dateKey } = getTodayKeys();
  const key = `${SESSION_STORAGE_KEY}_${uid}_${dateKey}`;
  try {
    let id = sessionStorage.getItem(key);
    if (!id || !/^[a-zA-Z0-9_-]{6,96}$/.test(id)) {
      id = `ses_${dateKey.replace(/-/g, '')}_${Math.random().toString(36).slice(2, 10)}`;
      sessionStorage.setItem(key, id);
    }
    return id;
  } catch {
    return `ses_${dateKey.replace(/-/g, '')}_${uid.slice(0, 8)}`;
  }
}

export async function ensureAnalyticsSession(uid: string, isNewUser: boolean): Promise<string | null> {
  if (!(await isVerifiedFirebaseSession())) return null;
  const sessionId = getOrCreateSessionId(uid);
  const { dateKey, monthKey, yearKey } = getTodayKeys();
  const ref = doc(db, 'analyticsSessions', sessionId);
  try {
    const existing = await getDoc(ref);
    if (existing.exists()) return sessionId; // Deduplicated: refresh does NOT create a duplicate session!
    await setDoc(ref, {
      userId: uid,
      visitorId: getOrCreateVisitorId(),
      dateKey,
      monthKey,
      yearKey,
      deviceCategory: detectDeviceCategory(),
      isNewUser,
      pageViews: 1,
      contentViews: 0,
      watchSeconds: 0,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return sessionId;
  } catch {
    return null;
  }
}

export async function recordPageView(): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid || !(await isVerifiedFirebaseSession())) return;
  const sessionId = getOrCreateSessionId(uid);
  try {
    await updateDoc(doc(db, 'analyticsSessions', sessionId), {
      pageViews: increment(1),
      updatedAt: serverTimestamp(),
    });
  } catch {
    // Session may not be created yet; non-blocking
  }
}

export interface RecordContentViewResult {
  recorded: boolean;
  alreadyViewed: boolean;
  viewsCount?: number;
  uniqueViewsCount?: number;
}

const recordedUniqueViews = new Set<string>();
const inFlightUniqueViews = new Map<string, Promise<RecordContentViewResult>>();

const VIEW_COLLECTION_MAP: Record<Exclude<TrackedContentViewType, 'episode'>, 'movies' | 'series' | 'videos' | 'news'> = {
  movie: 'movies',
  series: 'series',
  video: 'videos',
  news: 'news',
};

export interface ViewsResetResult {
  performed: boolean;
  resetDocs: number;
  deletedViewRecords: number;
}

const TARGET_VIEWS_RESET_VERSION = 1;
let pendingViewsResetPromise: Promise<ViewsResetResult> | null = null;
let viewsResetSettledVersion = 0;

export async function waitForPendingViewsReset(): Promise<void> {
  if (pendingViewsResetPromise) {
    await pendingViewsResetPromise.catch(() => undefined);
  }
}

export async function ensureInitialViewsReset(): Promise<ViewsResetResult> {
  if (viewsResetSettledVersion >= TARGET_VIEWS_RESET_VERSION) {
    return { performed: false, resetDocs: 0, deletedViewRecords: 0 };
  }
  if (pendingViewsResetPromise) {
    return pendingViewsResetPromise;
  }

  const uid = auth.currentUser?.uid;
  if (!uid || !auth.currentUser?.emailVerified) {
    return { performed: false, resetDocs: 0, deletedViewRecords: 0 };
  }

  const run = (async (): Promise<ViewsResetResult> => {
    const sentinelRef = doc(db, 'systemMeta', 'viewsReset');
    const sentinelSnap = await getDoc(sentinelRef);
    const existingVersion = sentinelSnap.exists()
      ? Number((sentinelSnap.data() as { resetVersion?: number })?.resetVersion) || 0
      : 0;
    if (existingVersion >= TARGET_VIEWS_RESET_VERSION) {
      viewsResetSettledVersion = existingVersion;
      return { performed: false, resetDocs: 0, deletedViewRecords: 0 };
    }

    let deletedViewRecords = 0;
    let resetDocs = 0;

    // Clear prior unique-view deduplication records so every user starts fresh at 0
    while (true) {
      const viewsSnap = await getDocs(query(collection(db, 'contentViews'), limit(400)));
      if (viewsSnap.empty) break;
      const batch = writeBatch(db);
      viewsSnap.docs.forEach((d) => batch.delete(d.ref));
      await batch.commit();
      deletedViewRecords += viewsSnap.size;
      if (viewsSnap.size < 400) break;
    }

    // Reset Views counts to 0 across all Movies, Series, Videos, and News Articles
    const targetCollections = ['movies', 'series', 'videos', 'news'] as const;
    for (const colName of targetCollections) {
      let lastDoc: QueryDocumentSnapshot<DocumentData> | null = null;
      while (true) {
        const pageQuery: Query<DocumentData> = lastDoc
          ? query(collection(db, colName), orderBy(documentId()), startAfter(lastDoc), limit(400))
          : query(collection(db, colName), orderBy(documentId()), limit(400));
        const snap: QuerySnapshot<DocumentData> = await getDocs(pageQuery);
        if (snap.empty) break;

        const docsToReset = snap.docs.filter((d) => {
          const data = d.data() as { viewsCount?: number; uniqueViewsCount?: number };
          return (Number(data.viewsCount) || 0) !== 0 || data.uniqueViewsCount !== 0;
        });

        if (docsToReset.length > 0) {
          const batch = writeBatch(db);
          docsToReset.forEach((d) => {
            batch.update(d.ref, {
              viewsCount: 0,
              uniqueViewsCount: 0,
              updatedAt: serverTimestamp(),
            });
          });
          await batch.commit();
          resetDocs += docsToReset.length;
        }

        lastDoc = snap.docs[snap.docs.length - 1];
        if (snap.size < 400) break;
      }
    }

    recordedUniqueViews.clear();
    inFlightUniqueViews.clear();

    await setDoc(sentinelRef, {
      resetVersion: TARGET_VIEWS_RESET_VERSION,
      resetBy: uid,
      resetAt: serverTimestamp(),
    });
    viewsResetSettledVersion = TARGET_VIEWS_RESET_VERSION;

    return { performed: true, resetDocs, deletedViewRecords };
  })();

  pendingViewsResetPromise = run;
  try {
    return await run;
  } finally {
    if (pendingViewsResetPromise === run) {
      pendingViewsResetPromise = null;
    }
  }
}

export async function recordContentView(
  contentType: TrackedContentViewType,
  contentId: string,
  extra?: { seriesId?: string; seasonId?: string }
): Promise<RecordContentViewResult> {
  await waitForPendingViewsReset();

  const uid = auth.currentUser?.uid;
  if (!uid || !(await isVerifiedFirebaseSession())) {
    return { recorded: false, alreadyViewed: false };
  }
  if (!contentId || !/^[a-zA-Z0-9_-]{1,128}$/.test(contentId)) {
    return { recorded: false, alreadyViewed: false };
  }
  if (contentType === 'episode' && (!extra?.seriesId || !extra?.seasonId)) {
    return { recorded: false, alreadyViewed: false };
  }

  const viewId = `${uid}_${contentType}_${contentId}`;
  if (recordedUniqueViews.has(viewId)) {
    return { recorded: false, alreadyViewed: true };
  }

  const existingInFlight = inFlightUniqueViews.get(viewId);
  if (existingInFlight) {
    return existingInFlight;
  }

  const viewRef = doc(db, 'contentViews', viewId);
  const targetRef =
    contentType === 'episode'
      ? doc(db, `series/${extra!.seriesId}/seasons/${extra!.seasonId}/episodes`, contentId)
      : doc(db, VIEW_COLLECTION_MAP[contentType], contentId);

  const txPromise = (async (): Promise<RecordContentViewResult> => {
    try {
      const result = await runTransaction(db, async (tx) => {
        const [viewSnap, targetSnap] = await Promise.all([tx.get(viewRef), tx.get(targetRef)]);
        if (!targetSnap.exists()) {
          return { recorded: false, alreadyViewed: false } satisfies RecordContentViewResult;
        }
        const targetData = targetSnap.data() as {
          status?: string;
          viewsCount?: number;
          uniqueViewsCount?: number;
        };
        if (targetData.status !== 'published') {
          return { recorded: false, alreadyViewed: false } satisfies RecordContentViewResult;
        }

        const currentViews = Math.max(0, Number(targetData.viewsCount) || 0);
        const currentUnique = Math.max(0, Number(targetData.uniqueViewsCount) || 0);

        if (viewSnap.exists()) {
          return {
            recorded: false,
            alreadyViewed: true,
            viewsCount: currentViews,
            uniqueViewsCount: currentUnique,
          } satisfies RecordContentViewResult;
        }

        tx.set(viewRef, {
          userId: uid,
          contentId,
          contentType,
          createdAt: serverTimestamp(),
        });
        tx.update(targetRef, {
          viewsCount: increment(1),
          uniqueViewsCount: increment(1),
          updatedAt: serverTimestamp(),
        });

        return {
          recorded: true,
          alreadyViewed: false,
          viewsCount: currentViews + 1,
          uniqueViewsCount: currentUnique + 1,
        } satisfies RecordContentViewResult;
      });

      if (result.recorded || result.alreadyViewed) {
        recordedUniqueViews.add(viewId);
      }

      if (result.recorded) {
        const sessionId = getOrCreateSessionId(uid);
        await updateDoc(doc(db, 'analyticsSessions', sessionId), {
          contentViews: increment(1),
          updatedAt: serverTimestamp(),
        }).catch(() => undefined);
      }

      return result;
    } catch {
      return { recorded: false, alreadyViewed: false };
    } finally {
      inFlightUniqueViews.delete(viewId);
    }
  })();

  inFlightUniqueViews.set(viewId, txPromise);
  return txPromise;
}

export async function recordWatchTelemetry(
  contentType: 'movie' | 'video' | 'episode',
  contentId: string,
  deltaSeconds: number,
  completedNow: boolean,
  extra?: { seriesId?: string; seasonId?: string }
): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid || !(await isVerifiedFirebaseSession())) return;
  const clamped = Math.max(0, Math.min(3600, Math.round(deltaSeconds)));
  if (clamped === 0 && !completedNow) return;
  try {
    const updatePayload = {
      totalWatchSeconds: increment(clamped),
      completionsCount: increment(completedNow ? 1 : 0),
      updatedAt: serverTimestamp(),
    };
    if (contentType === 'movie') {
      await updateDoc(doc(db, 'movies', contentId), updatePayload);
    } else if (contentType === 'video') {
      await updateDoc(doc(db, 'videos', contentId), updatePayload);
    } else if (contentType === 'episode' && extra?.seriesId && extra?.seasonId) {
      await updateDoc(doc(db, `series/${extra.seriesId}/seasons/${extra.seasonId}/episodes`, contentId), updatePayload);
    }
    if (clamped > 0) {
      const sessionId = getOrCreateSessionId(uid);
      await updateDoc(doc(db, 'analyticsSessions', sessionId), {
        watchSeconds: increment(clamped),
        updatedAt: serverTimestamp(),
      }).catch(() => undefined);
    }
  } catch {
    // Non-blocking
  }
}

export async function fetchAnalyticsSessions(): Promise<AnalyticsSession[]> {
  const path = 'analyticsSessions';
  try {
    const snap = await getDocs(query(collection(db, path), limit(500)));
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<AnalyticsSession, 'id'>) }));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function fetchAnalyticsSearchLogs(): Promise<AnalyticsSearchLog[]> {
  const path = 'analyticsSearchLogs';
  try {
    const snap = await getDocs(query(collection(db, path), limit(250)));
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<AnalyticsSearchLog, 'id'>) }))
      .sort((a, b) => tsMillis(b.createdAt) - tsMillis(a.createdAt));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function fetchContentViewsForAdmin(): Promise<ContentViewRecord[]> {
  const path = 'contentViews';
  try {
    const snap = await getDocs(query(collection(db, path), limit(1000)));
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ContentViewRecord, 'id'>) }));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

// -----------------------------------------------------------------------------
// USERS & ADMIN ROLES (Super Admin Management)
// -----------------------------------------------------------------------------
export async function fetchAllUsers(): Promise<UserProfile[]> {
  const path = 'users';
  try {
    const snap = await getDocs(query(collection(db, path), limit(200)));
    return snap.docs
      .map((d) => d.data() as UserProfile)
      .sort((a, b) => tsMillis(b.createdAt) - tsMillis(a.createdAt));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

const VIP_CYCLE_ORDER: Record<VipBillingCycle, number> = {
  weekly: 0,
  monthly: 1,
  annual: 2,
};

export function getVipDurationDays(cycle: VipBillingCycle): number {
  switch (cycle) {
    case 'weekly':
      return 7;
    case 'monthly':
      return 30;
    case 'annual':
      return 365;
  }
}

export function computeVipExpiryDate(cycle: VipBillingCycle, currentExpiresAt?: string): string {
  const now = Date.now();
  let baseMs = now;
  if (currentExpiresAt) {
    const parsed = Date.parse(`${currentExpiresAt}T23:59:59Z`);
    if (!Number.isNaN(parsed) && parsed > now) {
      baseMs = parsed;
    }
  }
  const days = getVipDurationDays(cycle);
  return new Date(baseMs + days * 86400_000).toISOString().slice(0, 10);
}

export function isVipActiveForProfile(
  profile?: Pick<UserProfile, 'vipStatus' | 'vipExpiresAt'> | null
): boolean {
  if (!profile) return false;
  if (profile.vipStatus !== 'weekly' && profile.vipStatus !== 'monthly' && profile.vipStatus !== 'annual') {
    return false;
  }
  if (!profile.vipExpiresAt) return true;
  const expiryMs = Date.parse(`${profile.vipExpiresAt}T23:59:59Z`);
  if (Number.isNaN(expiryMs)) return true;
  return expiryMs >= Date.now();
}

export async function updateUserVipByAdmin(
  uid: string,
  vipStatus: VipStatus,
  vipExpiresAt: string,
  planId?: string
): Promise<void> {
  const path = `users/${uid}`;
  const cleanExpiry = clampString(vipExpiresAt, 40);
  try {
    await updateDoc(doc(db, 'users', uid), {
      vipStatus,
      vipExpiresAt: cleanExpiry,
      updatedAt: serverTimestamp(),
    });

    if (vipStatus === 'weekly' || vipStatus === 'monthly' || vipStatus === 'annual') {
      const subId = `sub_${uid}`;
      const startedAt = new Date().toISOString().slice(0, 10);
      await setDoc(doc(db, 'vipSubscriptions', subId), {
        userId: uid,
        planId: clampString(planId || `vip_${vipStatus}`, 128),
        billingCycle: vipStatus,
        status: 'active',
        provider: 'dtc_payments',
        startedAt,
        expiresAt: cleanExpiry,
        updatedAt: serverTimestamp(),
      });
    } else if (vipStatus === 'expired' || vipStatus === 'none') {
      const subRef = doc(db, 'vipSubscriptions', `sub_${uid}`);
      const subSnap = await getDoc(subRef);
      if (subSnap.exists()) {
        await updateDoc(subRef, {
          status: vipStatus === 'expired' ? 'expired' : 'cancelled',
          expiresAt: cleanExpiry || new Date().toISOString().slice(0, 10),
          updatedAt: serverTimestamp(),
        });
      }
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function fetchUserVipSubscription(uid: string): Promise<VipSubscription | null> {
  const path = `vipSubscriptions/sub_${uid}`;
  try {
    const snap = await getDoc(doc(db, 'vipSubscriptions', `sub_${uid}`));
    if (!snap.exists()) return null;
    return { id: snap.id, ...(snap.data() as Omit<VipSubscription, 'id'>) };
  } catch {
    return null;
  }
}

export async function fetchAdmins(): Promise<AdminRecord[]> {
  const path = 'admins';
  try {
    const snap = await getDocs(query(collection(db, path), limit(50)));
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<AdminRecord, 'id'>) }));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function assignAdminRole(input: {
  uid: string;
  email: string;
  displayName: string;
  role: AdminRole;
}): Promise<void> {
  const callerUid = requireUid();
  const path = `admins/${input.uid}`;
  try {
    const ref = doc(db, 'admins', input.uid);
    const snap = await getDoc(ref);
    if (snap.exists()) {
      await updateDoc(ref, {
        role: input.role,
        email: clampString(input.email, 254),
        displayName: clampString(input.displayName, 100),
        assignedBy: callerUid,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        uid: input.uid,
        email: clampString(input.email, 254),
        displayName: clampString(input.displayName, 100),
        role: input.role,
        assignedBy: callerUid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function removeAdminRole(uid: string): Promise<void> {
  const path = `admins/${uid}`;
  try {
    await deleteDoc(doc(db, 'admins', uid));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

// -----------------------------------------------------------------------------
// VIP PLANS & SYSTEM CONFIG
// -----------------------------------------------------------------------------
export async function fetchVipPlans(includeAllForAdmin = false): Promise<VipPlan[]> {
  const path = 'vipPlans';
  try {
    const q = includeAllForAdmin
      ? query(collection(db, path), limit(20))
      : query(collection(db, path), where('isActive', '==', true), limit(20));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<VipPlan, 'id'>) }))
      .sort(
        (a, b) =>
          (VIP_CYCLE_ORDER[a.billingCycle] ?? 9) - (VIP_CYCLE_ORDER[b.billingCycle] ?? 9) ||
          a.sortOrder - b.sortOrder
      );
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function saveVipPlan(
  input: Omit<VipPlan, 'id' | 'updatedAt' | 'paymentGatewayStatus'>,
  existingId?: string
): Promise<string> {
  const id = existingId || generateDocId('plan');
  const path = `vipPlans/${id}`;
  try {
    const data = {
      name: clampString(input.name, 100),
      billingCycle: input.billingCycle,
      priceLabel: clampString(input.priceLabel, 40),
      currency: clampString(input.currency, 12),
      features: (input.features || []).map((f) => clampString(f, 160)).filter(Boolean).slice(0, 12),
      paymentGatewayStatus: 'integration_ready' as const,
      isActive: Boolean(input.isActive),
      sortOrder: Math.max(0, Math.min(100, Math.round(input.sortOrder || 0))),
      updatedAt: serverTimestamp(),
    };
    if (existingId) {
      await updateDoc(doc(db, 'vipPlans', id), data);
    } else {
      await setDoc(doc(db, 'vipPlans', id), data);
    }
    return id;
  } catch (err) {
    handleFirestoreError(err, existingId ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function deleteVipPlan(id: string): Promise<void> {
  const path = `vipPlans/${id}`;
  try {
    await deleteDoc(doc(db, 'vipPlans', id));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function fetchSystemConfig(): Promise<SystemConfig | null> {
  const path = 'systemMeta/config';
  try {
    const snap = await getDoc(doc(db, 'systemMeta', 'config'));
    if (!snap.exists()) return null;
    return snap.data() as SystemConfig;
  } catch {
    return null;
  }
}

export async function saveSystemConfig(
  input: Omit<SystemConfig, 'updatedBy' | 'updatedAt'>
): Promise<void> {
  const uid = requireUid();
  const path = 'systemMeta/config';
  try {
    await setDoc(doc(db, 'systemMeta', 'config'), {
      catalogInitialized: Boolean(input.catalogInitialized),
      siteName: clampString(input.siteName || 'dFlix+', 80),
      supportEmail: clampString(input.supportEmail, 254),
      dtcPaymentsStatus: input.dtcPaymentsStatus || 'awaiting_credentials',
      deltaAuthStatus: input.deltaAuthStatus || 'firebase_active_delta_ready',
      aiTranslationStatus: input.aiTranslationStatus || 'framework_ready',
      updatedBy: uid,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}
