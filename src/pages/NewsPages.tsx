import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Heart,
  Languages,
  Loader2,
  Newspaper,
  RotateCcw,
  Search,
  Share2,
  X,
} from 'lucide-react';
import { MediaImage } from '../components/MediaImage';
import { LandscapeCard } from '../components/ContentCard';
import { CommentsSection } from '../components/CommentsSection';
import { useUniqueContentView } from '../hooks/useUniqueContentView';
import { fetchNewsById, toggleLike } from '../services/firestoreService';
import { toggleDeltaCloudLike } from '../services/deltaAuthService';
import {
  computeArticleSourceVersion,
  getCachedArticleTranslation,
  getKnownArticleSourceLanguage,
  isMatchingLanguageCode,
  translateNewsArticle,
  type TranslatedArticleData,
} from '../services/translationService';
import { getLanguageMeta } from '../i18n/languages';
import { parseGalleryImages, sanitizeHtml } from '../lib/sanitize';
import { useAuth } from '../context/AuthContext';
import { useI18n } from '../i18n/i18nContext';
import type { AppRoute, CategoryItem, NewsArticle, TrackedContentViewType } from '../types';

interface NewsPageProps {
  articles: NewsArticle[];
  categories: CategoryItem[];
  deltaViewCounts?: Record<string, number>;
  loading: boolean;
  onNavigate: (route: AppRoute) => void;
}

export const NewsPage: React.FC<NewsPageProps> = ({
  articles,
  categories,
  deltaViewCounts = {},
  loading,
  onNavigate,
}) => {
  const { t, formatDate, formatNumber } = useI18n();
  const [selectedCat, setSelectedCat] = useState('');
  const [tab, setTab] = useState<'all' | 'latest' | 'trending'>('all');
  const [searchText, setSearchText] = useState('');

  const catOptions = useMemo(() => {
    const set = new Set<string>(
      categories.filter((c) => c.scope === 'news' || c.scope === 'all').map((c) => c.name)
    );
    articles.forEach((a) => a.category && set.add(a.category));
    return Array.from(set).sort();
  }, [articles, categories]);

  const featured = useMemo(
    () => articles.find((a) => a.isFeatured) || articles[0] || null,
    [articles]
  );

  const filtered = useMemo(() => {
    const q = searchText.trim().toLowerCase();
    let list = [...articles];
    if (tab === 'trending') {
      list = list
        .filter((a) => a.isTrending || (a.viewsCount || 0) + (deltaViewCounts[`news_${a.id}`] || 0) > 0)
        .sort(
          (a, b) =>
            (b.viewsCount || 0) +
            (deltaViewCounts[`news_${b.id}`] || 0) -
            ((a.viewsCount || 0) + (deltaViewCounts[`news_${a.id}`] || 0))
        );
    }
    if (selectedCat) list = list.filter((a) => a.category.toLowerCase() === selectedCat.toLowerCase());
    if (q) {
      list = list.filter(
        (a) =>
          a.headline.toLowerCase().includes(q) ||
          a.summary.toLowerCase().includes(q) ||
          a.author.toLowerCase().includes(q) ||
          a.category.toLowerCase().includes(q) ||
          a.tags.some((tg) => tg.toLowerCase().includes(q))
      );
    }
    return list;
  }, [articles, deltaViewCounts, searchText, selectedCat, tab]);

  const showHero = Boolean(featured && !selectedCat && !searchText && tab === 'all');
  const gridArticles = showHero && featured ? filtered.filter((a) => a.id !== featured.id) : filtered;

  return (
    <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10 space-y-10">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-[#DDE4E0] dark:border-[#2A2A2A]/70 pb-6">
        <div>
          <h1 className="font-display text-3xl sm:text-5xl font-bold tracking-tight">{t('nav.news')}</h1>
          <p className="mt-1.5 text-sm text-[#3A5448] dark:text-[#B3B3B3]">
            Independent film journalism, premieres, interviews, and platform announcements.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex p-1 rounded-lg bg-[#F4F6F5] dark:bg-[#181818] border border-[#DDE4E0] dark:border-[#2A2A2A]">
            {(
              [
                ['all', t('catalog.all')],
                ['latest', t('catalog.latest')],
                ['trending', t('catalog.trending')],
              ] as const
            ).map(([k, label]) => (
              <button
                key={k}
                type="button"
                onClick={() => setTab(k)}
                className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors ${
                  tab === k ? 'bg-[#FF7A00] text-white' : 'text-[#3A5448] dark:text-[#B3B3B3]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
          <div className="relative">
            <Search className="w-4 h-4 text-[#83A392] dark:text-[#B3B3B3] absolute start-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchText}
              onChange={(e) => setSearchText(e.target.value)}
              placeholder={`${t('nav.search')} ${t('nav.news').toLowerCase()}...`}
              className="ps-9 pe-3 py-2 rounded-lg border border-[#DDE4E0] dark:border-[#2A2A2A] bg-[#FFFFFF] dark:bg-[#181818] text-sm focus:border-[#FF7A00] focus:outline-none"
            />
          </div>
        </div>
      </div>

      {/* Category Filter Buttons */}
      {catOptions.length > 0 && (
        <div className="flex items-center gap-2 overflow-x-auto rail-scroll pb-1">
          <button
            type="button"
            onClick={() => setSelectedCat('')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold border whitespace-nowrap shrink-0 transition-colors ${
              selectedCat === ''
                ? 'bg-[#FF7A00] border-[#FF7A00] text-white'
                : 'border-[#DDE4E0] dark:border-[#2A2A2A] text-[#3A5448] dark:text-[#B3B3B3] hover:border-[#FF7A00]'
            }`}
          >
            {t('catalog.allCategories')}
          </button>
          {catOptions.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setSelectedCat(cat)}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold border whitespace-nowrap shrink-0 transition-colors ${
                selectedCat === cat
                  ? 'bg-[#FF7A00] border-[#FF7A00] text-white'
                  : 'border-[#DDE4E0] dark:border-[#2A2A2A] text-[#3A5448] dark:text-[#B3B3B3] hover:border-[#FF7A00]'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>
      )}

      {loading ? (
        <div className="h-[380px] rounded-xl animate-pulse bg-[#E7ECE9] dark:bg-[#202020]" />
      ) : articles.length === 0 ? (
        <div className="py-20 text-center border border-[#DDE4E0] dark:border-[#2A2A2A] rounded-xl bg-[#F4F6F5] dark:bg-[#181818]/60">
          <Newspaper className="w-10 h-10 text-[#FF7A00] mx-auto mb-3" />
          <h2 className="font-display text-lg font-semibold">{t('catalog.emptyNews')}</h2>
          <p className="mt-1 text-sm text-[#3A5448] dark:text-[#B3B3B3]">{t('catalog.noResultsHint')}</p>
        </div>
      ) : (
        <>
          {/* Featured Editorial Split */}
          {showHero && featured && (
            <article
              onClick={() => onNavigate({ page: 'news-detail', id: featured.id })}
              className="group grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-10 items-stretch cursor-pointer pb-10 border-b border-[#DDE4E0] dark:border-[#2A2A2A]/70"
            >
              <div className="lg:col-span-7 aspect-video lg:aspect-auto lg:min-h-[380px] rounded-xl overflow-hidden border border-[#DDE4E0] dark:border-[#2A2A2A] bg-[#123D2A] dark:bg-[#181818]">
                <MediaImage
                  src={featured.coverImageUrl}
                  alt={featured.headline}
                  fallbackType="news"
                  priority
                  className="w-full h-full transition-transform duration-500 group-hover:scale-[1.03]"
                />
              </div>
              <div className="lg:col-span-5 flex flex-col justify-center space-y-4">
                <p className="text-xs font-semibold text-[#FF7A00] tabular-nums">
                  {t('catalog.featured')} · {featured.category} · {formatDate(featured.publishedDate)}
                </p>
                <h2 className="font-display text-2xl sm:text-4xl font-bold leading-tight group-hover:text-[#FF7A00] transition-colors">
                  {featured.headline}
                </h2>
                <p className="text-sm sm:text-base text-[#3A5448] dark:text-[#B3B3B3] leading-relaxed line-clamp-4">
                  {featured.summary}
                </p>
                <p className="text-xs text-[#3A5448] dark:text-[#B3B3B3] tabular-nums">
                  {featured.author} · {featured.readTimeMinutes} {t('detail.readMin')} · {formatNumber((featured.viewsCount || 0) + (deltaViewCounts[`news_${featured.id}`] || 0))} {t('detail.views')}
                </p>
                <span className="inline-flex items-center gap-2 text-sm font-semibold text-[#FF7A00] pt-1">
                  {t('action.readArticle')}
                  <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-1" />
                </span>
              </div>
            </article>
          )}

          {gridArticles.length === 0 && !showHero ? (
            <div className="py-16 text-center text-sm text-[#3A5448] dark:text-[#B3B3B3]">
              {t('catalog.noResults')}
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6 sm:gap-8">
              {gridArticles.map((article) => (
                <LandscapeCard
                  key={article.id}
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
            </div>
          )}
        </>
      )}
    </div>
  );
};

interface NewsDetailPageProps {
  articleId: string;
  viewsResetEpoch?: number;
  allArticles: NewsArticle[];
  likedIds: Set<string>;
  deltaLikeCounts?: Record<string, number>;
  deltaViewCounts?: Record<string, number>;
  onLikeChanged: (likeKey: string, liked: boolean) => void;
  onDeltaLikeCountChanged?: (countKey: string, totalDeltaLikes: number) => void;
  onDeltaViewCountChanged?: (countKey: string, totalDeltaViews: number) => void;
  onNavigate: (route: AppRoute) => void;
  onRequireAuth: () => void;
  onNotify: (msg: string) => void;
  onContentViewed?: (contentType: TrackedContentViewType, contentId: string, viewsCount: number, uniqueViewsCount?: number) => void;
}

export const NewsDetailPage: React.FC<NewsDetailPageProps> = ({
  articleId,
  viewsResetEpoch = 0,
  allArticles,
  likedIds,
  deltaLikeCounts = {},
  deltaViewCounts = {},
  onLikeChanged,
  onDeltaLikeCountChanged,
  onDeltaViewCountChanged,
  onNavigate,
  onRequireAuth,
  onNotify,
  onContentViewed,
}) => {
  const { user, deltaSessionToken, isCloudSessionReady, effectiveLikeOwnerId } = useAuth();
  const { t, formatDate, formatNumber, languages } = useI18n();
  const allArticlesRef = useRef(allArticles);
  allArticlesRef.current = allArticles;
  const [article, setArticle] = useState<NewsArticle | null>(
    () => allArticles.find((a) => a.id === articleId) || null
  );
  const [loading, setLoading] = useState(!article);
  const [lightboxIdx, setLightboxIdx] = useState<number | null>(null);
  const [copied, setCopied] = useState(false);
  const [likingArticle, setLikingArticle] = useState(false);

  // Article Translation State (strictly scoped to NewsDetailPage)
  const [translateMenuOpen, setTranslateMenuOpen] = useState(false);
  const [dropdownLayout, setDropdownLayout] = useState<{ leftOffset: number; width: number } | null>(null);
  const [selectedLangCode, setSelectedLangCode] = useState<string | null>(null);
  const [translatingLangCode, setTranslatingLangCode] = useState<string | null>(null);
  const [activeTranslation, setActiveTranslation] = useState<TranslatedArticleData | null>(null);
  const [translationError, setTranslationError] = useState<string | null>(null);
  const [lastAttemptedLangCode, setLastAttemptedLangCode] = useState<string | null>(null);
  const translateMenuRef = useRef<HTMLDivElement | null>(null);
  const translationReqSeqRef = useRef(0);

  useEffect(() => {
    let active = true;
    const cached = allArticlesRef.current.find((a) => a.id === articleId);
    if (cached) {
      setArticle(cached);
      setLoading(false);
    } else setLoading(true);
    fetchNewsById(articleId)
      .then((res) => {
        if (!active) return;
        setArticle(res);
        setLoading(false);
      })
      .catch(() => active && setLoading(false));
    return () => {
      active = false;
    };
  }, [articleId, viewsResetEpoch]);

  // Reset translation state when switching articles or when the source article version changes
  const sourceVersion = useMemo(
    () => (article ? computeArticleSourceVersion(article) : ''),
    [article]
  );

  useEffect(() => {
    translationReqSeqRef.current += 1;
    setTranslateMenuOpen(false);
    setSelectedLangCode(null);
    setTranslatingLangCode(null);
    setActiveTranslation(null);
    setTranslationError(null);
    setLastAttemptedLangCode(null);
  }, [articleId, sourceVersion]);

  // Close language selector on outside click or Escape key
  useEffect(() => {
    if (!translateMenuOpen) return;
    const onMouseDown = (e: MouseEvent) => {
      if (translateMenuRef.current && !translateMenuRef.current.contains(e.target as Node)) {
        setTranslateMenuOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setTranslateMenuOpen(false);
    };
    document.addEventListener('mousedown', onMouseDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onMouseDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [translateMenuOpen]);

  // Keep translation language dropdown fully inside viewport bounds on mobile, tablet, and desktop
  useLayoutEffect(() => {
    if (!translateMenuOpen) {
      setDropdownLayout(null);
      return;
    }

    const updateDropdownPosition = () => {
      const container = translateMenuRef.current;
      if (!container) return;
      const rect = container.getBoundingClientRect();
      const vw = document.documentElement.clientWidth || window.innerWidth;
      const gutter = 16;
      const maxAvailableWidth = Math.max(200, vw - gutter * 2);
      const width = Math.min(288, maxAvailableWidth);
      const maxViewportLeft = Math.max(gutter, vw - gutter - width);
      const isRtlUi = document.documentElement.dir === 'rtl';

      const startAlignedLeft = isRtlUi ? rect.right - width : rect.left;
      const endAlignedLeft = isRtlUi ? rect.left : rect.right - width;

      let viewportLeft: number;
      if (startAlignedLeft >= gutter && startAlignedLeft <= maxViewportLeft) {
        viewportLeft = startAlignedLeft;
      } else if (endAlignedLeft >= gutter && endAlignedLeft <= maxViewportLeft) {
        viewportLeft = endAlignedLeft;
      } else {
        const preferred = rect.left + rect.width / 2 > vw / 2 ? endAlignedLeft : startAlignedLeft;
        viewportLeft = Math.max(gutter, Math.min(preferred, maxViewportLeft));
      }

      const leftOffset = Math.round(viewportLeft - rect.left);
      setDropdownLayout((prev) =>
        prev && prev.leftOffset === leftOffset && prev.width === width
          ? prev
          : { leftOffset, width }
      );
    };

    updateDropdownPosition();
    window.addEventListener('resize', updateDropdownPosition);
    window.addEventListener('scroll', updateDropdownPosition, { passive: true });
    return () => {
      window.removeEventListener('resize', updateDropdownPosition);
      window.removeEventListener('scroll', updateDropdownPosition);
    };
  }, [translateMenuOpen]);

  useUniqueContentView({
    contentType: 'news',
    contentId: article?.id,
    isLoaded: !loading && Boolean(article),
    isPublished: article?.status === 'published',
    onDeltaViewSynced: onDeltaViewCountChanged,
    onViewSynced: (res) => {
      if (res.viewsCount === undefined) return;
      const nextViews = res.viewsCount;
      const nextUnique = res.uniqueViewsCount;
      setArticle((prev) =>
        prev
          ? {
              ...prev,
              viewsCount: nextViews,
              ...(nextUnique !== undefined ? { uniqueViewsCount: nextUnique } : {}),
            }
          : prev
      );
      if (article?.id) {
        onContentViewed?.('news', article.id, nextViews, nextUnique);
      }
    },
  });

  const handleResetToOriginal = useCallback(() => {
    translationReqSeqRef.current += 1;
    setTranslateMenuOpen(false);
    setSelectedLangCode(null);
    setTranslatingLangCode(null);
    setActiveTranslation(null);
    setTranslationError(null);
    setLastAttemptedLangCode(null);
  }, []);

  const handleSelectTranslationLanguage = useCallback(
    async (targetCode: string) => {
      if (!article) return;
      setTranslateMenuOpen(false);
      setTranslationError(null);
      setLastAttemptedLangCode(targetCode);

      const knownSource = getKnownArticleSourceLanguage(article);
      if (isMatchingLanguageCode(knownSource, targetCode)) {
        translationReqSeqRef.current += 1;
        setTranslatingLangCode(null);
        setSelectedLangCode(targetCode);
        setActiveTranslation({
          articleId: article.id,
          sourceVersion: computeArticleSourceVersion(article),
          targetLanguage: targetCode,
          detectedSourceLanguageCode: knownSource || targetCode,
          alreadyInTargetLanguage: true,
          headline: article.headline,
          summary: article.summary,
          contentHtml: sanitizeHtml(article.contentHtml || ''),
          galleryCaptions: parseGalleryImages(article.galleryImages || []).map((g) => g.caption),
          cachedAt: Date.now(),
        });
        return;
      }

      const cached = getCachedArticleTranslation(article, targetCode);
      if (cached) {
        translationReqSeqRef.current += 1;
        setTranslatingLangCode(null);
        setSelectedLangCode(targetCode);
        setActiveTranslation(cached);
        return;
      }

      const reqId = ++translationReqSeqRef.current;
      setTranslatingLangCode(targetCode);

      try {
        const result = await translateNewsArticle(article, targetCode);
        if (translationReqSeqRef.current !== reqId) return;
        setSelectedLangCode(targetCode);
        setActiveTranslation(result);
        setTranslationError(null);
      } catch (err) {
        if (translationReqSeqRef.current !== reqId) return;
        setTranslationError(
          err instanceof Error ? err.message : 'Unable to translate this article right now. Please try again.'
        );
      } finally {
        if (translationReqSeqRef.current === reqId) {
          setTranslatingLangCode(null);
        }
      }
    },
    [article]
  );

  const activeTranslatedLangMeta = useMemo(
    () => (selectedLangCode ? getLanguageMeta(selectedLangCode) : null),
    [selectedLangCode]
  );

  const isDisplayingTranslation = Boolean(
    activeTranslation &&
      !activeTranslation.alreadyInTargetLanguage &&
      activeTranslation.sourceVersion === sourceVersion
  );

  const articleDir: 'ltr' | 'rtl' | undefined = isDisplayingTranslation
    ? activeTranslatedLangMeta?.dir
    : undefined;

  const displayHeadline = isDisplayingTranslation && activeTranslation
    ? activeTranslation.headline
    : article?.headline || '';

  const displaySummary = isDisplayingTranslation && activeTranslation
    ? activeTranslation.summary
    : article?.summary || '';

  const sanitizedBody = useMemo(() => {
    if (isDisplayingTranslation && activeTranslation) {
      return sanitizeHtml(activeTranslation.contentHtml);
    }
    return sanitizeHtml(article?.contentHtml || '');
  }, [activeTranslation, article?.contentHtml, isDisplayingTranslation]);

  const gallery = useMemo(() => {
    const base = parseGalleryImages(article?.galleryImages || []);
    if (!isDisplayingTranslation || !activeTranslation) return base;
    return base.map((item, idx) => ({
      url: item.url,
      caption: activeTranslation.galleryCaptions[idx] || item.caption,
    }));
  }, [activeTranslation, article?.galleryImages, isDisplayingTranslation]);

  const { prevArticle, nextArticle, related } = useMemo(() => {
    const idx = allArticles.findIndex((a) => a.id === articleId);
    const prev = idx > 0 ? allArticles[idx - 1] : null;
    const next = idx >= 0 && idx < allArticles.length - 1 ? allArticles[idx + 1] : null;
    const rel = allArticles
      .filter((a) => a.id !== articleId)
      .sort((a, b) => (a.category === article?.category ? -1 : 0) - (b.category === article?.category ? -1 : 0))
      .slice(0, 3);
    return { prevArticle: prev, nextArticle: next, related: rel };
  }, [allArticles, article?.category, articleId]);

  if (loading) {
    return (
      <div className="max-w-4xl mx-auto px-4 sm:px-6 py-12 space-y-4">
        <div className="h-10 w-3/4 rounded animate-pulse bg-[#E7ECE9] dark:bg-[#202020]" />
        <div className="aspect-video rounded-xl animate-pulse bg-[#E7ECE9] dark:bg-[#202020]" />
      </div>
    );
  }

  if (!article) {
    return (
      <div className="max-w-4xl mx-auto px-4 py-24 text-center">
        <h1 className="font-display text-2xl font-bold">{t('catalog.noResults')}</h1>
        <button type="button" onClick={() => onNavigate({ page: 'news' })} className="mt-4 px-5 py-2.5 rounded-lg bg-[#FF7A00] text-white text-sm font-semibold">
          {t('nav.back')}
        </button>
      </div>
    );
  }

  const isLiked = effectiveLikeOwnerId ? likedIds.has(`${effectiveLikeOwnerId}_news_${article.id}`) : false;
  const displayedArticleLikes = (article.likesCount || 0) + (deltaLikeCounts[`news_${article.id}`] || 0);

  const handleShare = async () => {
    const url = window.location.href;
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({ title: article.headline, text: article.summary, url });
        return;
      } catch {
        // Fallback to copy
      }
    }
    await navigator.clipboard?.writeText(url).catch(() => undefined);
    setCopied(true);
    onNotify(t('action.copied'));
    window.setTimeout(() => setCopied(false), 2000);
  };

  return (
    <article className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12">
      <button
        type="button"
        onClick={() => onNavigate({ page: 'news' })}
        className="inline-flex items-center gap-1.5 text-sm font-medium text-[#3A5448] dark:text-[#B3B3B3] hover:text-[#FF7A00] mb-6 transition-colors"
      >
        <ArrowLeft className="w-4 h-4" />
        {t('nav.news')}
      </button>

      <header className="space-y-4">
        <p className="text-xs sm:text-sm font-semibold text-[#FF7A00] tabular-nums">
          {[article.category, formatDate(article.publishedDate), `${article.readTimeMinutes} ${t('detail.readMin')}`]
            .filter(Boolean)
            .join(' · ')}
        </p>
        <div
          dir={articleDir}
          lang={isDisplayingTranslation ? activeTranslatedLangMeta?.code : undefined}
          className="dflix-article-text space-y-4"
        >
          <h1 className="font-display text-3xl sm:text-5xl font-bold leading-[1.1] tracking-tight">
            {displayHeadline}
          </h1>
          {displaySummary && (
            <p className="text-base sm:text-lg text-[#3A5448] dark:text-[#B3B3B3] leading-relaxed">
              {displaySummary}
            </p>
          )}
        </div>

        <div className="pt-3 pb-4 border-y border-[#DDE4E0] dark:border-[#2A2A2A]/70 flex flex-wrap items-center justify-between gap-4">
          <div className="text-sm">
            <span className="font-semibold">{article.author}</span>
            <span className="mx-2 text-[#83A392] dark:text-[#B3B3B3]">·</span>
            <span className="text-xs font-mono tabular-nums text-[#3A5448] dark:text-[#B3B3B3]">
              {formatNumber((article.viewsCount || 0) + (deltaViewCounts[`news_${article.id}`] || 0))} {t('detail.views')} · {formatNumber(displayedArticleLikes)} {t('detail.likes')}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {/* Translate Article Control */}
            <div className="relative" ref={translateMenuRef}>
              <button
                type="button"
                aria-expanded={translateMenuOpen}
                aria-haspopup="listbox"
                disabled={Boolean(translatingLangCode)}
                onClick={() => setTranslateMenuOpen((o) => !o)}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold border transition-colors disabled:opacity-70 ${
                  activeTranslation && !activeTranslation.alreadyInTargetLanguage
                    ? 'border-[#FF7A00] bg-[#FF7A00]/10 text-[#FF7A00]'
                    : 'border-[#DDE4E0] dark:border-[#2A2A2A] hover:border-[#FF7A00]'
                }`}
              >
                {translatingLangCode ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-[#FF7A00]" />
                ) : (
                  <Languages className="w-3.5 h-3.5 text-[#FF7A00]" />
                )}
                <span>
                  {translatingLangCode
                    ? `Translating...`
                    : activeTranslatedLangMeta && activeTranslation && !activeTranslation.alreadyInTargetLanguage
                      ? activeTranslatedLangMeta.nativeName
                      : 'Translate Article'}
                </span>
                <ChevronDown
                  className={`w-3.5 h-3.5 opacity-70 transition-transform ${
                    translateMenuOpen ? 'rotate-180' : ''
                  }`}
                />
              </button>

              {translateMenuOpen && (
                <div
                  role="listbox"
                  aria-label="Select translation language"
                  style={
                    dropdownLayout
                      ? { left: `${dropdownLayout.leftOffset}px`, width: `${dropdownLayout.width}px` }
                      : undefined
                  }
                  className="absolute left-0 top-full mt-2 w-72 max-w-[calc(100vw-2rem)] rounded-xl border border-[#DDE4E0] dark:border-[#2A2A2A] bg-[#FFFFFF] dark:bg-[#181818] shadow-2xl z-30 overflow-hidden"
                >
                  <div className="px-3.5 py-2.5 border-b border-[#DDE4E0] dark:border-[#2A2A2A] flex items-center justify-between gap-2 bg-[#F4F6F5] dark:bg-[#111111]">
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-[#3A5448] dark:text-[#B3B3B3]">
                      Translate Article ({languages.length})
                    </span>
                    {selectedLangCode && (
                      <button
                        type="button"
                        onClick={handleResetToOriginal}
                        className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#FF7A00] hover:underline"
                      >
                        <RotateCcw className="w-3 h-3" />
                        Original
                      </button>
                    )}
                  </div>
                  <div className="max-h-72 overflow-y-auto subtle-scroll py-1">
                    <button
                      type="button"
                      role="option"
                      aria-selected={!selectedLangCode}
                      onClick={handleResetToOriginal}
                      className={`w-full px-3.5 py-2 text-start text-xs flex items-center justify-between gap-2 transition-colors ${
                        !selectedLangCode
                          ? 'bg-[#FF7A00]/10 text-[#FF7A00] font-semibold'
                          : 'hover:bg-[#F4F6F5] dark:hover:bg-[#202020] text-[#081F16] dark:text-white'
                      }`}
                    >
                      <span>Original Article</span>
                      {!selectedLangCode && <Check className="w-3.5 h-3.5 shrink-0" />}
                    </button>
                    <div className="my-1 border-t border-[#DDE4E0]/70 dark:border-[#2A2A2A]/70" />
                    {languages.map((lang) => {
                      const isSelected = selectedLangCode === lang.code;
                      return (
                        <button
                          key={lang.code}
                          type="button"
                          role="option"
                          aria-selected={isSelected}
                          onClick={() => void handleSelectTranslationLanguage(lang.code)}
                          className={`w-full px-3.5 py-2 text-start text-xs flex items-center justify-between gap-2 transition-colors ${
                            isSelected
                              ? 'bg-[#FF7A00]/10 text-[#FF7A00] font-semibold'
                              : 'hover:bg-[#F4F6F5] dark:hover:bg-[#202020] text-[#081F16] dark:text-white'
                          }`}
                        >
                          <div className="min-w-0">
                            <span className="block truncate">{lang.nativeName}</span>
                            {lang.name !== lang.nativeName && (
                              <span className="block text-[10px] text-[#3A5448] dark:text-[#B3B3B3] truncate">
                                {lang.name}
                              </span>
                            )}
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            {lang.dir === 'rtl' && (
                              <span className="text-[10px] font-mono uppercase text-[#3A5448] dark:text-[#B3B3B3]">
                                RTL
                              </span>
                            )}
                            {isSelected && <Check className="w-3.5 h-3.5 text-[#FF7A00]" />}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>

            <button
              type="button"
              disabled={likingArticle}
              onClick={async () => {
                if (likingArticle) return;
                if (!isCloudSessionReady || !effectiveLikeOwnerId) return onRequireAuth();
                setLikingArticle(true);
                try {
                  if (user) {
                    const nowLiked = await toggleLike('news', article.id);
                    onLikeChanged(`${effectiveLikeOwnerId}_news_${article.id}`, nowLiked);
                    setArticle((prev) =>
                      prev ? { ...prev, likesCount: Math.max(0, prev.likesCount + (nowLiked ? 1 : -1)) } : prev
                    );
                  } else if (deltaSessionToken) {
                    const res = await toggleDeltaCloudLike(deltaSessionToken, 'news', article.id);
                    onLikeChanged(res.likeKey, res.liked);
                    onDeltaLikeCountChanged?.(`news_${article.id}`, res.totalDeltaLikes);
                  } else {
                    onRequireAuth();
                  }
                } catch (err) {
                  onNotify(err instanceof Error ? err.message : t('error.generic'));
                } finally {
                  setLikingArticle(false);
                }
              }}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold border transition-colors disabled:opacity-60 ${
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
              onClick={() => void handleShare()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold border border-[#DDE4E0] dark:border-[#2A2A2A] hover:border-[#FF7A00] transition-colors"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-[#FF7A00]" /> : <Share2 className="w-3.5 h-3.5" />}
              {copied ? t('action.copied') : t('action.share')}
            </button>
          </div>
        </div>

        {/* Translation Status / Error Banner */}
        {(translatingLangCode || translationError || activeTranslation) && (
          <div
            role="status"
            aria-live="polite"
            className={`rounded-lg border px-3.5 py-2.5 text-xs flex flex-wrap items-center justify-between gap-2 ${
              translationError
                ? 'border-red-500/40 bg-red-500/10 text-red-600 dark:text-red-400'
                : 'border-[#DDE4E0] dark:border-[#2A2A2A] bg-[#F4F6F5] dark:bg-[#181818] text-[#3A5448] dark:text-[#B3B3B3]'
            }`}
          >
            {translatingLangCode ? (
              <span className="inline-flex items-center gap-2 font-medium text-[#081F16] dark:text-white">
                <Loader2 className="w-3.5 h-3.5 animate-spin text-[#FF7A00]" />
                Translating full article into {getLanguageMeta(translatingLangCode).name} (
                {getLanguageMeta(translatingLangCode).nativeName})...
              </span>
            ) : translationError ? (
              <>
                <span className="inline-flex items-center gap-2 font-medium">
                  <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                  {translationError}
                </span>
                <div className="flex items-center gap-2">
                  {lastAttemptedLangCode && (
                    <button
                      type="button"
                      onClick={() => void handleSelectTranslationLanguage(lastAttemptedLangCode)}
                      className="px-2.5 py-1 rounded-md bg-[#FF7A00] hover:bg-[#E56D00] text-white font-semibold"
                    >
                      {t('action.retry')}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={handleResetToOriginal}
                    className="px-2.5 py-1 rounded-md border border-[#DDE4E0] dark:border-[#2A2A2A] text-[#081F16] dark:text-white font-medium"
                  >
                    Show Original
                  </button>
                </div>
              </>
            ) : activeTranslation && activeTranslatedLangMeta ? (
              <>
                <span className="inline-flex items-center gap-2">
                  <Languages className="w-3.5 h-3.5 text-[#FF7A00] shrink-0" />
                  {activeTranslation.alreadyInTargetLanguage ? (
                    <span>
                      This article is already in{' '}
                      <strong className="text-[#081F16] dark:text-white">
                        {activeTranslatedLangMeta.name} ({activeTranslatedLangMeta.nativeName})
                      </strong>
                      . Showing original content.
                    </span>
                  ) : (
                    <span>
                      Translated into{' '}
                      <strong className="text-[#081F16] dark:text-white">
                        {activeTranslatedLangMeta.name} ({activeTranslatedLangMeta.nativeName})
                      </strong>
                    </span>
                  )}
                </span>
                {!activeTranslation.alreadyInTargetLanguage && (
                  <button
                    type="button"
                    onClick={handleResetToOriginal}
                    className="inline-flex items-center gap-1 font-semibold text-[#FF7A00] hover:underline"
                  >
                    <RotateCcw className="w-3 h-3" />
                    Show Original
                  </button>
                )}
              </>
            ) : null}
          </div>
        )}
      </header>

      {/* Large Featured Cover Image */}
      {article.coverImageUrl && (
        <figure className="my-8">
          <div className="aspect-video rounded-xl overflow-hidden border border-[#DDE4E0] dark:border-[#2A2A2A] bg-[#123D2A] dark:bg-[#181818]">
            <MediaImage src={article.coverImageUrl} alt={displayHeadline} fallbackType="news" priority className="w-full h-full" />
          </div>
        </figure>
      )}

      {/* Sanitized Editorial HTML Content */}
      <div
        dir={articleDir}
        lang={isDisplayingTranslation ? activeTranslatedLangMeta?.code : undefined}
        className="dflix-prose mx-auto text-[#081F16] dark:text-[#FFFFFF]"
        dangerouslySetInnerHTML={{ __html: sanitizedBody }}
      />

      {/* Tags (clean unboxed text) */}
      {article.tags.length > 0 && (
        <p className="mt-8 pt-4 border-t border-[#DDE4E0] dark:border-[#2A2A2A]/60 text-xs text-[#3A5448] dark:text-[#B3B3B3]">
          Topics: {article.tags.join(' · ')}
        </p>
      )}

      <p className="mt-2 text-[11px] text-[#3A5448] dark:text-[#B3B3B3]">
        {isDisplayingTranslation && activeTranslatedLangMeta
          ? `Showing translated article (${activeTranslatedLangMeta.name} · ${activeTranslatedLangMeta.nativeName}) sourced from the original published edition.`
          : t('detail.originalLanguageNote')}
      </p>

      {/* Photo Gallery */}
      {gallery.length > 0 && (
        <section className="mt-10 pt-8 border-t border-[#DDE4E0] dark:border-[#2A2A2A]/70 space-y-4">
          <h2 className="font-display text-xl font-bold">{t('detail.gallery')}</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
            {gallery.map((item, idx) => (
              <button
                key={`${item.url}-${idx}`}
                type="button"
                onClick={() => setLightboxIdx(idx)}
                className="group text-start space-y-1.5"
              >
                <div className="aspect-video rounded-lg overflow-hidden border border-[#DDE4E0] dark:border-[#2A2A2A] bg-[#123D2A] dark:bg-[#181818]">
                  <MediaImage
                    src={item.url}
                    alt={item.caption || `Gallery image ${idx + 1}`}
                    fallbackType="news"
                    className="w-full h-full transition-transform duration-300 group-hover:scale-105"
                  />
                </div>
                {item.caption && (
                  <p
                    dir={articleDir}
                    lang={isDisplayingTranslation ? activeTranslatedLangMeta?.code : undefined}
                    className="dflix-article-text text-xs text-[#3A5448] dark:text-[#B3B3B3] line-clamp-2"
                  >
                    {item.caption}
                  </p>
                )}
              </button>
            ))}
          </div>
        </section>
      )}

      {/* Article Navigation */}
      {(prevArticle || nextArticle) && (
        <nav className="mt-10 pt-6 border-t border-[#DDE4E0] dark:border-[#2A2A2A]/70 grid grid-cols-1 sm:grid-cols-2 gap-4">
          {prevArticle ? (
            <button
              type="button"
              onClick={() => onNavigate({ page: 'news-detail', id: prevArticle.id })}
              className="p-4 rounded-xl border border-[#DDE4E0] dark:border-[#2A2A2A] hover:border-[#FF7A00] text-start transition-colors"
            >
              <span className="text-xs text-[#FF7A00] font-semibold inline-flex items-center gap-1">
                <ChevronLeft className="w-3.5 h-3.5" />
                {t('detail.prevArticle')}
              </span>
              <p className="mt-1 font-display font-semibold text-sm line-clamp-1">{prevArticle.headline}</p>
            </button>
          ) : (
            <div />
          )}
          {nextArticle && (
            <button
              type="button"
              onClick={() => onNavigate({ page: 'news-detail', id: nextArticle.id })}
              className="p-4 rounded-xl border border-[#DDE4E0] dark:border-[#2A2A2A] hover:border-[#FF7A00] text-end transition-colors"
            >
              <span className="text-xs text-[#FF7A00] font-semibold inline-flex items-center gap-1">
                {t('detail.nextArticle')}
                <ChevronRight className="w-3.5 h-3.5" />
              </span>
              <p className="mt-1 font-display font-semibold text-sm line-clamp-1">{nextArticle.headline}</p>
            </button>
          )}
        </nav>
      )}

      {/* Related News */}
      {related.length > 0 && (
        <section className="mt-12 space-y-4">
          <h2 className="font-display text-xl font-bold">{t('detail.relatedNews')}</h2>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-5">
            {related.map((r) => (
              <LandscapeCard
                key={r.id}
                title={r.headline}
                imageUrl={r.coverImageUrl}
                fallbackType="news"
                meta={[r.category, formatDate(r.publishedDate)]}
                onOpen={() => onNavigate({ page: 'news-detail', id: r.id })}
              />
            ))}
          </div>
        </section>
      )}

      <CommentsSection
        contentType="news"
        contentId={article.id}
        likedIds={likedIds}
        onLikeChanged={onLikeChanged}
        onRequireAuth={onRequireAuth}
      />

      {/* Lightbox Modal */}
      {lightboxIdx !== null && gallery[lightboxIdx] && (
        <div
          className="fixed inset-0 z-50 bg-black/92 flex flex-col items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <button
            type="button"
            onClick={() => setLightboxIdx(null)}
            aria-label={t('action.close')}
            className="absolute top-4 end-4 p-2.5 rounded-full bg-white/10 hover:bg-[#FF7A00] text-white transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
          <div className="max-w-5xl w-full flex items-center gap-3">
            {gallery.length > 1 && (
              <button
                type="button"
                onClick={() => setLightboxIdx((lightboxIdx - 1 + gallery.length) % gallery.length)}
                className="p-2.5 rounded-full bg-white/10 hover:bg-[#FF7A00] text-white shrink-0"
                aria-label="Previous photo"
              >
                <ChevronLeft className="w-5 h-5" />
              </button>
            )}
            <img
              src={gallery[lightboxIdx].url}
              alt={gallery[lightboxIdx].caption || 'Gallery preview'}
              referrerPolicy="no-referrer"
              className="max-h-[78vh] w-full object-contain rounded-lg"
            />
            {gallery.length > 1 && (
              <button
                type="button"
                onClick={() => setLightboxIdx((lightboxIdx + 1) % gallery.length)}
                className="p-2.5 rounded-full bg-white/10 hover:bg-[#FF7A00] text-white shrink-0"
                aria-label="Next photo"
              >
                <ChevronRight className="w-5 h-5" />
              </button>
            )}
          </div>
          {gallery[lightboxIdx].caption && (
            <p
              dir={articleDir}
              lang={isDisplayingTranslation ? activeTranslatedLangMeta?.code : undefined}
              className="dflix-article-text mt-4 text-sm text-white/85 text-center max-w-2xl"
            >
              {gallery[lightboxIdx].caption}
            </p>
          )}
        </div>
      )}
    </article>
  );
};
