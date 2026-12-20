import { Timestamp } from 'firebase/firestore';

export type ContentStatus = 'published' | 'draft' | 'unpublished';
export type AdminRole = 'super_admin' | 'content_admin' | 'analytics_admin';
export type ThemeMode = 'dark' | 'light';
export type VipBillingCycle = 'weekly' | 'monthly' | 'annual';
export type VipStatus = 'none' | 'weekly' | 'monthly' | 'annual' | 'expired';
export type TrackedContentViewType = 'movie' | 'series' | 'video' | 'news' | 'episode';

export interface ContentViewRecord {
  id: string;
  userId: string;
  contentId: string;
  contentType: TrackedContentViewType;
  createdAt?: Timestamp | null;
}

export type AppRoute =
  | { page: 'home' }
  | { page: 'movies' }
  | { page: 'movie-detail'; id: string; autoplay?: boolean }
  | { page: 'series' }
  | { page: 'series-detail'; id: string; seasonId?: string; episodeId?: string; autoplay?: boolean }
  | { page: 'videos' }
  | { page: 'video-detail'; id: string; autoplay?: boolean }
  | { page: 'news' }
  | { page: 'news-detail'; id: string }
  | { page: 'search'; query?: string }
  | { page: 'my-list' }
  | { page: 'settings'; tab?: string }
  | { page: 'vip' }
  | { page: 'notifications' }
  | { page: 'admin'; section?: AdminSection };

export type AdminSection =
  | 'overview'
  | 'analytics'
  | 'movies'
  | 'series'
  | 'videos'
  | 'news'
  | 'hero'
  | 'categories'
  | 'genres'
  | 'notifications'
  | 'comments'
  | 'admins'
  | 'delta-users'
  | 'vip'
  | 'settings';

export interface NotificationCategoryPreferences {
  newMovies: boolean;
  newSeries: boolean;
  newSeasons: boolean;
  newEpisodes: boolean;
  newVideos: boolean;
  newNews: boolean;
}

export interface UserProfile {
  uid: string;
  email: string;
  displayName: string;
  username: string;
  photoURL: string;
  theme: ThemeMode;
  language: string;
  notificationsEnabled: boolean;
  emailUpdatesEnabled: boolean;
  notificationPreferences?: NotificationCategoryPreferences;
  privacyShowHistory: boolean;
  vipStatus: VipStatus;
  vipExpiresAt: string;
  authProvider: string;
  lastActiveAt?: Timestamp | null;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface MyListItem {
  id: string;
  userId: string;
  contentId: string;
  contentType: 'movie' | 'series' | 'video';
  title: string;
  posterUrl: string;
  releaseYear: number;
  category: string;
  duration: string;
  contentRating: string;
  addedAt?: Timestamp | null;
}

export interface WatchHistoryItem {
  id: string;
  userId: string;
  contentId: string;
  contentType: 'movie' | 'episode' | 'video';
  seriesId: string;
  seasonId: string;
  seasonNumber: number;
  episodeNumber: number;
  title: string;
  subtitle: string;
  posterUrl: string;
  backdropUrl: string;
  progressSeconds: number;
  durationSeconds: number;
  completed: boolean;
  updatedAt?: Timestamp | null;
}

export interface SearchHistoryItem {
  id: string;
  userId: string;
  query: string;
  createdAt?: Timestamp | null;
}

export interface AdminRecord {
  id: string;
  uid: string;
  email: string;
  displayName: string;
  role: AdminRole;
  assignedBy: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface SubtitleTrack {
  lang: string;
  label: string;
  url: string;
}

export interface Movie {
  id: string;
  title: string;
  description: string;
  posterUrl: string;
  backdropUrl: string;
  releaseYear: number;
  genre: string;
  category: string;
  duration: string;
  durationSeconds: number;
  contentRating: string;
  cast: string[];
  director: string;
  language: string;
  subtitleTracks: string[];
  trailerUrl: string;
  videoUrl: string;
  isTrending: boolean;
  isPopular: boolean;
  isVip: boolean;
  status: ContentStatus;
  viewsCount: number;
  uniqueViewsCount?: number;
  likesCount: number;
  completionsCount: number;
  totalWatchSeconds: number;
  createdBy: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface Series {
  id: string;
  title: string;
  description: string;
  posterUrl: string;
  backdropUrl: string;
  releaseYear: number;
  genre: string;
  category: string;
  contentRating: string;
  cast: string[];
  creator: string;
  language: string;
  seasonsCount: number;
  episodesCount: number;
  trailerUrl: string;
  isFeatured: boolean;
  isPopular: boolean;
  isTrending: boolean;
  isVip: boolean;
  status: ContentStatus;
  viewsCount: number;
  uniqueViewsCount?: number;
  likesCount: number;
  createdBy: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface Season {
  id: string;
  seriesId: string;
  seasonNumber: number;
  title: string;
  description: string;
  posterUrl: string;
  releaseYear: number;
  episodesCount: number;
  status: ContentStatus;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface Episode {
  id: string;
  seriesId: string;
  seasonId: string;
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
  viewsCount: number;
  uniqueViewsCount?: number;
  likesCount?: number;
  completionsCount: number;
  totalWatchSeconds: number;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface VideoItem {
  id: string;
  title: string;
  description: string;
  thumbnailUrl: string;
  category: string;
  genre: string;
  duration: string;
  durationSeconds: number;
  uploadDate: string;
  videoUrl: string;
  subtitleTracks: string[];
  creatorName: string;
  contentRating: string;
  isTrending: boolean;
  isVip: boolean;
  status: ContentStatus;
  viewsCount: number;
  uniqueViewsCount?: number;
  likesCount: number;
  completionsCount: number;
  totalWatchSeconds: number;
  createdBy: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface NewsArticle {
  id: string;
  headline: string;
  summary: string;
  coverImageUrl: string;
  galleryImages: string[];
  author: string;
  category: string;
  publishedDate: string;
  contentHtml: string;
  readTimeMinutes: number;
  tags: string[];
  isFeatured: boolean;
  isTrending: boolean;
  status: ContentStatus;
  viewsCount: number;
  uniqueViewsCount?: number;
  likesCount: number;
  createdBy: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface CategoryItem {
  id: string;
  name: string;
  slug: string;
  scope: 'movie' | 'series' | 'video' | 'news' | 'all';
  description: string;
  sortOrder: number;
  status: ContentStatus;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface GenreItem {
  id: string;
  name: string;
  slug: string;
  description: string;
  sortOrder: number;
  status: ContentStatus;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface HeroBanner {
  id: string;
  title: string;
  description: string;
  backdropUrl: string;
  contentType: 'movie' | 'series' | 'video' | 'news' | 'promo';
  contentId: string;
  category: string;
  genre: string;
  releaseYear: number;
  contentRating: string;
  ctaLabel: string;
  ctaUrl: string;
  displayOrder: number;
  isActive: boolean;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface CommentItem {
  id: string;
  contentId: string;
  contentType: 'movie' | 'series' | 'episode' | 'video' | 'news';
  parentId: string;
  userId: string;
  authorDid?: string;
  authorUid?: string;
  authorName: string;
  authorPhotoUrl: string;
  body: string;
  likesCount: number;
  status: 'visible' | 'hidden';
  edited: boolean;
  source?: 'firestore' | 'delta_cloud';
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
  createdAtIso?: string;
  updatedAtIso?: string;
}

export type NotificationType =
  | 'new_movie'
  | 'new_series'
  | 'new_season'
  | 'new_episode'
  | 'new_video'
  | 'news'
  | 'announcement';

export interface NotificationItem {
  id: string;
  title: string;
  message: string;
  type: NotificationType;
  contentType: string;
  contentId: string;
  seriesId?: string;
  seasonId?: string;
  isAuto?: boolean;
  imageUrl: string;
  status: 'published' | 'draft';
  createdBy: string;
  createdAt?: Timestamp | null;
}

export interface AnalyticsSession {
  id: string;
  userId: string;
  visitorId: string;
  dateKey: string;
  monthKey: string;
  yearKey: string;
  deviceCategory: 'desktop' | 'mobile' | 'tablet';
  isNewUser: boolean;
  pageViews: number;
  contentViews: number;
  watchSeconds: number;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface AnalyticsSearchLog {
  id: string;
  userId: string;
  query: string;
  resultsCount: number;
  dateKey: string;
  createdAt?: Timestamp | null;
}

export interface VipPlan {
  id: string;
  name: string;
  billingCycle: VipBillingCycle;
  priceLabel: string;
  currency: string;
  features: string[];
  paymentGatewayStatus: 'integration_ready';
  isActive: boolean;
  sortOrder: number;
  updatedAt?: Timestamp | null;
}

export interface VipSubscription {
  id: string;
  userId: string;
  planId: string;
  billingCycle: VipBillingCycle;
  status: 'pending_integration' | 'active' | 'expired' | 'cancelled';
  provider: 'dtc_payments';
  startedAt: string;
  expiresAt: string;
  updatedAt?: Timestamp | null;
}

export interface SystemConfig {
  catalogInitialized: boolean;
  siteName: string;
  supportEmail: string;
  dtcPaymentsStatus: 'awaiting_credentials' | 'configured';
  deltaAuthStatus: 'firebase_active_delta_ready' | 'delta_connected';
  aiTranslationStatus: 'framework_ready' | 'enabled';
  updatedBy: string;
  updatedAt?: Timestamp | null;
}

export const BRAND_ASSETS = {
  logo: './assets/aistudio/1796580301820_594e86b0.jpg',
  heroSavanna: './src/assets/images/hero_savanna_horizon_1796588066354.jpg',
  posterObsidian: './src/assets/images/poster_obsidian_echo_1796588067603.jpg',
  posterEmerald: './src/assets/images/poster_emerald_crown_1796588068112.jpg',
  backdropCoastal: './src/assets/images/backdrop_coastal_pulse_1796588069149.jpg',
  thumbSoundstage: './src/assets/images/thumb_lagos_soundstage_1796588070988.jpg',
  newsFestival: './src/assets/images/news_film_festival_1796588071680.jpg',
} as const;

export const DELTA_SUPER_ADMIN_DID = 'D2YU0FEB5P3R5';
export const DELTA_SUPER_ADMIN_USERNAME = 'Augastino';
export const DEFAULT_DELTA_APP_ID = 65;

export interface DeltaRewardedAdConfig {
  enabled: boolean;
  showOnHome: boolean;
  appId: number | null;
}

export type DeltaAuthState =
  | 'idle'
  | 'authenticating'
  | 'authenticated'
  | 'cancelled'
  | 'unverified'
  | 'error';

/**
 * Official Delta Candid type: `type IdentityToken = record { did: DID; token: Token; };`
 */
export interface DeltaIdentityToken {
  did: string;
  token: string;
}

/**
 * Official Delta Mini App authByIdentToken() response matching `AppIdentityToken`.
 */
export interface DeltaAuthTokenResult {
  accCanisterId: string;
  dAppIdentToken: DeltaIdentityToken;
  expiration?: string | number;
  appId?: number;
}

export interface DeltaVerifiedUser {
  did: string;
  uid: string;
  username: string;
  avatar: string;
  balance?: string;
  cCode: string;
  roles: string[];
  accCanisterId: string;
  appId: number;
  verified: boolean;
  isSuperAdmin: boolean;
  authStatus: 'verified';
  authSource: 'delta_miniapp';
  firstAuthenticatedAt: string;
  lastAuthenticatedAt: string;
  authCount: number;
}

export type DeltaCloudBridgeMode = 'firebase_custom_token' | 'render_session_bridge' | 'none';

export interface DeltaAuthRecord {
  did: string;
  uid: string;
  username: string;
  cCode: string;
  roles: string[];
  accCanisterId: string;
  appId: number;
  authStatus: 'verified';
  authSource: 'delta_miniapp';
  isSuperAdmin: boolean;
  firstAuthenticatedAt: string;
  lastAuthenticatedAt: string;
  authCount: number;
}

export interface DeltaNotificationState {
  notificationsEnabled: boolean;
  emailUpdatesEnabled: boolean;
  notificationPreferences: NotificationCategoryPreferences;
  readIds: string[];
  deletedIds: string[];
}

export interface DeltaAnalyticsSessionRecord {
  id: string;
  userId: string;
  did: string;
  visitorId: string;
  dateKey: string;
  monthKey: string;
  yearKey: string;
  deviceCategory: 'desktop' | 'mobile' | 'tablet';
  isNewUser: boolean;
  pageViews: number;
  contentViews: number;
  watchSeconds: number;
  createdAtIso: string;
  updatedAtIso: string;
}

export interface DeltaAnalyticsSearchLogRecord {
  id: string;
  userId: string;
  did: string;
  query: string;
  resultsCount: number;
  dateKey: string;
  createdAtIso: string;
}

export interface DeltaContentViewRecord {
  id: string;
  userId: string;
  did: string;
  contentId: string;
  contentType: TrackedContentViewType;
  createdAtIso: string;
}

export interface DeltaAnalyticsPayload {
  users: DeltaAuthRecord[];
  sessions: DeltaAnalyticsSessionRecord[];
  searchLogs: DeltaAnalyticsSearchLogRecord[];
  contentViews: DeltaContentViewRecord[];
  viewCountsByKey: Record<string, number>;
}

