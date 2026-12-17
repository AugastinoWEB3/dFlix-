import { getLanguageMeta, SUPPORTED_LANGUAGES } from '../i18n/languages';
import { parseGalleryImages, sanitizeHtml } from '../lib/sanitize';
import type { CommentItem, NewsArticle } from '../types';

export interface TranslatedArticleData {
  articleId: string;
  sourceVersion: string;
  targetLanguage: string;
  detectedSourceLanguageCode: string;
  alreadyInTargetLanguage: boolean;
  headline: string;
  summary: string;
  contentHtml: string;
  galleryCaptions: string[];
  cachedAt: number;
}

const STORAGE_PREFIX = 'dflix_article_tr_v1::';
const MAX_PERSISTED_TRANSLATIONS = 30;
const TRANSLATION_REQUEST_TIMEOUT_MS = 45000;

const memoryCache = new Map<string, TranslatedArticleData>();
const inFlightRequests = new Map<string, Promise<TranslatedArticleData>>();
const detectedSourceLangCache = new Map<string, string>();

function resolveApiBaseUrl(): string {
  const envUrl =
    typeof import.meta !== 'undefined' &&
    import.meta.env &&
    typeof import.meta.env.VITE_API_BASE_URL === 'string'
      ? import.meta.env.VITE_API_BASE_URL.trim()
      : '';

  const metaUrl =
    typeof document !== 'undefined'
      ? document.querySelector('meta[name="dflix-api-base"]')?.getAttribute('content')?.trim() || ''
      : '';

  const candidate = envUrl || metaUrl;
  if (!candidate) return '';

  try {
    const parsed = new URL(candidate);
    const isLocalHttp =
      parsed.protocol === 'http:' &&
      (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1');
    if (parsed.protocol === 'https:' || isLocalHttp) {
      return candidate.replace(/\/+$/, '');
    }
  } catch {
    // Ignore malformed base URL and fall back to relative path
  }
  return '';
}

function buildTranslationEndpoint(path: '/api/translate-article' | '/api/translate-comment'): {
  url: string;
  hasExternalBase: boolean;
} {
  const base = resolveApiBaseUrl();
  return {
    url: `${base}${path}`,
    hasExternalBase: Boolean(base),
  };
}

async function postTranslationJson(url: string, body: unknown): Promise<Response> {
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timeoutId =
    controller && typeof window !== 'undefined'
      ? window.setTimeout(() => controller.abort(), TRANSLATION_REQUEST_TIMEOUT_MS)
      : null;

  try {
    return await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: controller?.signal,
    });
  } finally {
    if (timeoutId !== null && typeof window !== 'undefined') {
      window.clearTimeout(timeoutId);
    }
  }
}

function fnv1aHash(input: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(36);
}

export function computeArticleSourceVersion(article: NewsArticle): string {
  const updatedMs =
    article.updatedAt && typeof article.updatedAt.toMillis === 'function'
      ? article.updatedAt.toMillis()
      : 0;
  const contentFingerprint = fnv1aHash(
    [
      article.headline || '',
      article.summary || '',
      article.contentHtml || '',
      (article.galleryImages || []).join('|'),
    ].join('\n---\n')
  );
  return `v${updatedMs}_${contentFingerprint}`;
}

function buildCacheKey(articleId: string, sourceVersion: string, targetLanguage: string): string {
  return `${articleId}::${sourceVersion}::${targetLanguage}`;
}

function isSupportedCode(code: string): boolean {
  return SUPPORTED_LANGUAGES.some((l) => l.code === code);
}

function readPersistedTranslation(
  articleId: string,
  sourceVersion: string,
  targetLanguage: string
): TranslatedArticleData | null {
  if (typeof window === 'undefined') return null;
  const fullKey = `${STORAGE_PREFIX}${buildCacheKey(articleId, sourceVersion, targetLanguage)}`;
  try {
    const raw = window.localStorage.getItem(fullKey);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<TranslatedArticleData>;
    if (
      parsed.articleId !== articleId ||
      parsed.sourceVersion !== sourceVersion ||
      parsed.targetLanguage !== targetLanguage ||
      typeof parsed.headline !== 'string' ||
      !parsed.headline.trim() ||
      typeof parsed.contentHtml !== 'string'
    ) {
      window.localStorage.removeItem(fullKey);
      return null;
    }
    return {
      articleId: parsed.articleId,
      sourceVersion: parsed.sourceVersion,
      targetLanguage: parsed.targetLanguage,
      detectedSourceLanguageCode:
        typeof parsed.detectedSourceLanguageCode === 'string' ? parsed.detectedSourceLanguageCode : 'unknown',
      alreadyInTargetLanguage: Boolean(parsed.alreadyInTargetLanguage),
      headline: parsed.headline,
      summary: typeof parsed.summary === 'string' ? parsed.summary : '',
      contentHtml: sanitizeHtml(parsed.contentHtml),
      galleryCaptions: Array.isArray(parsed.galleryCaptions)
        ? parsed.galleryCaptions.map((c) => (typeof c === 'string' ? c : ''))
        : [],
      cachedAt: typeof parsed.cachedAt === 'number' ? parsed.cachedAt : Date.now(),
    };
  } catch {
    return null;
  }
}

function writePersistedTranslation(entry: TranslatedArticleData): void {
  if (typeof window === 'undefined') return;
  const targetPrefixForArticleLang = `${STORAGE_PREFIX}${entry.articleId}::`;
  const targetSuffixForLang = `::${entry.targetLanguage}`;
  const fullKey = `${STORAGE_PREFIX}${buildCacheKey(
    entry.articleId,
    entry.sourceVersion,
    entry.targetLanguage
  )}`;

  try {
    // Evict stale versions for the same article + language & enforce max cache entries
    const entries: { key: string; cachedAt: number }[] = [];
    for (let i = 0; i < window.localStorage.length; i++) {
      const k = window.localStorage.key(i);
      if (!k || !k.startsWith(STORAGE_PREFIX)) continue;
      if (k !== fullKey && k.startsWith(targetPrefixForArticleLang) && k.endsWith(targetSuffixForLang)) {
        window.localStorage.removeItem(k);
        continue;
      }
      try {
        const parsed = JSON.parse(window.localStorage.getItem(k) || '{}') as { cachedAt?: number };
        entries.push({ key: k, cachedAt: typeof parsed.cachedAt === 'number' ? parsed.cachedAt : 0 });
      } catch {
        window.localStorage.removeItem(k);
      }
    }

    if (entries.length >= MAX_PERSISTED_TRANSLATIONS) {
      entries.sort((a, b) => a.cachedAt - b.cachedAt);
      const excess = entries.length - MAX_PERSISTED_TRANSLATIONS + 1;
      for (let i = 0; i < excess; i++) {
        window.localStorage.removeItem(entries[i].key);
      }
    }

    window.localStorage.setItem(fullKey, JSON.stringify(entry));
  } catch {
    // Ignore storage quota or restricted-mode errors
  }
}

export function getKnownArticleSourceLanguage(article: NewsArticle): string | null {
  const sourceVersion = computeArticleSourceVersion(article);
  return detectedSourceLangCache.get(`${article.id}::${sourceVersion}`) || null;
}

export function getCachedArticleTranslation(
  article: NewsArticle,
  targetLanguage: string
): TranslatedArticleData | null {
  if (!isSupportedCode(targetLanguage)) return null;
  const sourceVersion = computeArticleSourceVersion(article);
  const key = buildCacheKey(article.id, sourceVersion, targetLanguage);
  const mem = memoryCache.get(key);
  if (mem) return mem;

  const persisted = readPersistedTranslation(article.id, sourceVersion, targetLanguage);
  if (persisted) {
    memoryCache.set(key, persisted);
    if (persisted.detectedSourceLanguageCode && persisted.detectedSourceLanguageCode !== 'unknown') {
      detectedSourceLangCache.set(
        `${article.id}::${sourceVersion}`,
        persisted.detectedSourceLanguageCode
      );
    }
    return persisted;
  }
  return null;
}

function normalizeBaseLang(code: string): string {
  const clean = (code || '').trim().toLowerCase();
  if (clean === 'zh' || clean === 'zh-hans') return 'zh-cn';
  if (clean === 'zh-hant') return 'zh-tw';
  return clean;
}

export function isMatchingLanguageCode(detectedCode: string | null, targetCode: string): boolean {
  if (!detectedCode || detectedCode === 'unknown') return false;
  const a = normalizeBaseLang(detectedCode);
  const b = normalizeBaseLang(targetCode);
  if (a === b) return true;
  // Compare base subtag only for non-Chinese variants (keep zh-CN and zh-TW distinct)
  if (!a.startsWith('zh') && !b.startsWith('zh')) {
    return a.split('-')[0] === b.split('-')[0];
  }
  return false;
}

export async function translateNewsArticle(
  article: NewsArticle,
  targetLanguage: string
): Promise<TranslatedArticleData> {
  const langMeta = getLanguageMeta(targetLanguage);
  if (!isSupportedCode(targetLanguage)) {
    throw new Error('Selected language is not supported.');
  }

  const sourceVersion = computeArticleSourceVersion(article);
  const galleryCaptions = parseGalleryImages(article.galleryImages || []).map((g) => g.caption);

  // If we already detected the original article's language and it matches targetLanguage,
  // immediately return original article content without unnecessary API calls.
  const knownSourceLang = detectedSourceLangCache.get(`${article.id}::${sourceVersion}`) || null;
  if (isMatchingLanguageCode(knownSourceLang, langMeta.code)) {
    return {
      articleId: article.id,
      sourceVersion,
      targetLanguage: langMeta.code,
      detectedSourceLanguageCode: knownSourceLang || langMeta.code,
      alreadyInTargetLanguage: true,
      headline: article.headline,
      summary: article.summary,
      contentHtml: sanitizeHtml(article.contentHtml || ''),
      galleryCaptions,
      cachedAt: Date.now(),
    };
  }

  const existing = getCachedArticleTranslation(article, langMeta.code);
  if (existing) {
    return existing;
  }

  const cacheKey = buildCacheKey(article.id, sourceVersion, langMeta.code);
  const inFlight = inFlightRequests.get(cacheKey);
  if (inFlight) {
    return inFlight;
  }

  const promise = (async (): Promise<TranslatedArticleData> => {
    const { url: endpointUrl, hasExternalBase } = buildTranslationEndpoint('/api/translate-article');
    let response: Response;
    try {
      response = await postTranslationJson(endpointUrl, {
        articleId: article.id,
        sourceVersion,
        targetLanguage: langMeta.code,
        headline: article.headline,
        summary: article.summary || '',
        contentHtml: article.contentHtml || '',
        galleryCaptions,
      });
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        throw new Error('Translation request timed out. Please try again.');
      }
      throw new Error(
        hasExternalBase
          ? 'Network error while connecting to the translation service. Please try again.'
          : 'Unable to reach the translation backend from this host. Ensure the dFlix+ API server is hosted and configured.'
      );
    }

    let payload: {
      error?: string;
      targetLanguage?: string;
      detectedSourceLanguageCode?: string;
      alreadyInTargetLanguage?: boolean;
      headline?: string;
      summary?: string;
      contentHtml?: string;
      galleryCaptions?: string[];
    };
    try {
      payload = await response.json();
    } catch {
      if (!hasExternalBase && (response.status === 404 || response.status === 405)) {
        throw new Error(
          'Translation service requires an externally hosted dFlix+ backend when running on static Mini App hosting.'
        );
      }
      throw new Error('Unexpected response from translation service. Please try again.');
    }

    if (!response.ok) {
      throw new Error(payload.error || 'Unable to translate this article right now. Please try again.');
    }

    const detected =
      typeof payload.detectedSourceLanguageCode === 'string' && payload.detectedSourceLanguageCode.trim()
        ? payload.detectedSourceLanguageCode.trim()
        : 'unknown';

    if (detected !== 'unknown') {
      detectedSourceLangCache.set(`${article.id}::${sourceVersion}`, detected);
    }

    if (payload.alreadyInTargetLanguage) {
      const originalResult: TranslatedArticleData = {
        articleId: article.id,
        sourceVersion,
        targetLanguage: langMeta.code,
        detectedSourceLanguageCode: detected !== 'unknown' ? detected : langMeta.code,
        alreadyInTargetLanguage: true,
        headline: article.headline,
        summary: article.summary,
        contentHtml: sanitizeHtml(article.contentHtml || ''),
        galleryCaptions,
        cachedAt: Date.now(),
      };
      memoryCache.set(cacheKey, originalResult);
      writePersistedTranslation(originalResult);
      return originalResult;
    }

    const cleanHeadline = typeof payload.headline === 'string' ? payload.headline.trim() : '';
    const cleanSummary = typeof payload.summary === 'string' ? payload.summary.trim() : '';
    const cleanHtml = typeof payload.contentHtml === 'string' ? sanitizeHtml(payload.contentHtml) : '';

    if (!cleanHeadline || (article.contentHtml?.trim() && !cleanHtml.trim())) {
      throw new Error('Received an incomplete translation. Please try again.');
    }

    const cleanCaptions =
      galleryCaptions.length === 0
        ? []
        : Array.isArray(payload.galleryCaptions) && payload.galleryCaptions.length === galleryCaptions.length
          ? payload.galleryCaptions.map((c, idx) =>
              typeof c === 'string' && c.trim() ? c.trim() : galleryCaptions[idx]
            )
          : galleryCaptions;

    const result: TranslatedArticleData = {
      articleId: article.id,
      sourceVersion,
      targetLanguage: langMeta.code,
      detectedSourceLanguageCode: detected,
      alreadyInTargetLanguage: false,
      headline: cleanHeadline,
      summary: cleanSummary,
      contentHtml: cleanHtml,
      galleryCaptions: cleanCaptions,
      cachedAt: Date.now(),
    };

    memoryCache.set(cacheKey, result);
    writePersistedTranslation(result);
    return result;
  })();

  inFlightRequests.set(cacheKey, promise);
  try {
    return await promise;
  } finally {
    inFlightRequests.delete(cacheKey);
  }
}

// ---------------------------------------------------------------------------
// Comment Translation (Movies, Series, Videos, News Articles)
// ---------------------------------------------------------------------------

export interface TranslatedCommentData {
  commentId: string;
  sourceVersion: string;
  targetLanguage: string;
  detectedSourceLanguageCode: string;
  alreadyInTargetLanguage: boolean;
  translatedText: string;
  cachedAt: number;
}

const COMMENT_STORAGE_PREFIX = 'dflix_comment_tr_v1::';
const MAX_PERSISTED_COMMENT_TRANSLATIONS = 80;

const commentMemoryCache = new Map<string, TranslatedCommentData>();
const commentInFlightRequests = new Map<string, Promise<TranslatedCommentData>>();
const commentDetectedLangCache = new Map<string, string>();

export function computeCommentSourceVersion(comment: CommentItem): string {
  const updatedMs =
    comment.updatedAt && typeof comment.updatedAt.toMillis === 'function'
      ? comment.updatedAt.toMillis()
      : 0;
  const bodyHash = fnv1aHash(comment.body || '');
  return `c${updatedMs}_${bodyHash}`;
}

function readPersistedCommentTranslation(
  commentId: string,
  sourceVersion: string,
  targetLanguage: string
): TranslatedCommentData | null {
  if (typeof window === 'undefined') return null;
  const fullKey = `${COMMENT_STORAGE_PREFIX}${buildCacheKey(commentId, sourceVersion, targetLanguage)}`;
  try {
    const raw = window.localStorage.getItem(fullKey);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<TranslatedCommentData>;
    if (
      parsed.commentId !== commentId ||
      parsed.sourceVersion !== sourceVersion ||
      parsed.targetLanguage !== targetLanguage ||
      typeof parsed.translatedText !== 'string' ||
      !parsed.translatedText.trim()
    ) {
      window.localStorage.removeItem(fullKey);
      return null;
    }
    return {
      commentId: parsed.commentId,
      sourceVersion: parsed.sourceVersion,
      targetLanguage: parsed.targetLanguage,
      detectedSourceLanguageCode:
        typeof parsed.detectedSourceLanguageCode === 'string' ? parsed.detectedSourceLanguageCode : 'unknown',
      alreadyInTargetLanguage: Boolean(parsed.alreadyInTargetLanguage),
      translatedText: parsed.translatedText,
      cachedAt: typeof parsed.cachedAt === 'number' ? parsed.cachedAt : Date.now(),
    };
  } catch {
    return null;
  }
}

function writePersistedCommentTranslation(entry: TranslatedCommentData): void {
  if (typeof window === 'undefined') return;
  const commentPrefix = `${COMMENT_STORAGE_PREFIX}${entry.commentId}::`;
  const langSuffix = `::${entry.targetLanguage}`;
  const fullKey = `${COMMENT_STORAGE_PREFIX}${buildCacheKey(
    entry.commentId,
    entry.sourceVersion,
    entry.targetLanguage
  )}`;

  try {
    const entries: { key: string; cachedAt: number }[] = [];
    for (let i = 0; i < window.localStorage.length; i++) {
      const k = window.localStorage.key(i);
      if (!k || !k.startsWith(COMMENT_STORAGE_PREFIX)) continue;
      if (k !== fullKey && k.startsWith(commentPrefix) && k.endsWith(langSuffix)) {
        window.localStorage.removeItem(k);
        continue;
      }
      try {
        const parsed = JSON.parse(window.localStorage.getItem(k) || '{}') as { cachedAt?: number };
        entries.push({ key: k, cachedAt: typeof parsed.cachedAt === 'number' ? parsed.cachedAt : 0 });
      } catch {
        window.localStorage.removeItem(k);
      }
    }

    if (entries.length >= MAX_PERSISTED_COMMENT_TRANSLATIONS) {
      entries.sort((a, b) => a.cachedAt - b.cachedAt);
      const excess = entries.length - MAX_PERSISTED_COMMENT_TRANSLATIONS + 1;
      for (let i = 0; i < excess; i++) {
        window.localStorage.removeItem(entries[i].key);
      }
    }

    window.localStorage.setItem(fullKey, JSON.stringify(entry));
  } catch {
    // Ignore storage quota or restricted-mode errors
  }
}

export function getKnownCommentSourceLanguage(comment: CommentItem): string | null {
  const sourceVersion = computeCommentSourceVersion(comment);
  return commentDetectedLangCache.get(`${comment.id}::${sourceVersion}`) || null;
}

export function getCachedCommentTranslation(
  comment: CommentItem,
  targetLanguage: string
): TranslatedCommentData | null {
  if (!isSupportedCode(targetLanguage)) return null;
  const sourceVersion = computeCommentSourceVersion(comment);
  const key = buildCacheKey(comment.id, sourceVersion, targetLanguage);
  const mem = commentMemoryCache.get(key);
  if (mem) return mem;

  const persisted = readPersistedCommentTranslation(comment.id, sourceVersion, targetLanguage);
  if (persisted) {
    commentMemoryCache.set(key, persisted);
    if (persisted.detectedSourceLanguageCode && persisted.detectedSourceLanguageCode !== 'unknown') {
      commentDetectedLangCache.set(
        `${comment.id}::${sourceVersion}`,
        persisted.detectedSourceLanguageCode
      );
    }
    return persisted;
  }
  return null;
}

export async function translateCommentText(
  comment: CommentItem,
  targetLanguage: string
): Promise<TranslatedCommentData> {
  const langMeta = getLanguageMeta(targetLanguage);
  if (!isSupportedCode(targetLanguage)) {
    throw new Error('Selected language is not supported.');
  }

  const cleanText = (comment.body || '').trim();
  if (!cleanText) {
    throw new Error('Comment text is empty.');
  }

  const sourceVersion = computeCommentSourceVersion(comment);

  const knownSourceLang = commentDetectedLangCache.get(`${comment.id}::${sourceVersion}`) || null;
  if (isMatchingLanguageCode(knownSourceLang, langMeta.code)) {
    return {
      commentId: comment.id,
      sourceVersion,
      targetLanguage: langMeta.code,
      detectedSourceLanguageCode: knownSourceLang || langMeta.code,
      alreadyInTargetLanguage: true,
      translatedText: comment.body,
      cachedAt: Date.now(),
    };
  }

  const existing = getCachedCommentTranslation(comment, langMeta.code);
  if (existing) {
    return existing;
  }

  const cacheKey = buildCacheKey(comment.id, sourceVersion, langMeta.code);
  const inFlight = commentInFlightRequests.get(cacheKey);
  if (inFlight) {
    return inFlight;
  }

  const promise = (async (): Promise<TranslatedCommentData> => {
    const { url: endpointUrl, hasExternalBase } = buildTranslationEndpoint('/api/translate-comment');
    let response: Response;
    try {
      response = await postTranslationJson(endpointUrl, {
        commentId: comment.id,
        sourceVersion,
        targetLanguage: langMeta.code,
        text: comment.body,
      });
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        throw new Error('Translation request timed out. Please try again.');
      }
      throw new Error(
        hasExternalBase
          ? 'Network error while connecting to the translation service. Please try again.'
          : 'Unable to reach the translation backend from this host. Ensure the dFlix+ API server is hosted and configured.'
      );
    }

    let payload: {
      error?: string;
      targetLanguage?: string;
      detectedSourceLanguageCode?: string;
      alreadyInTargetLanguage?: boolean;
      translatedText?: string;
    };
    try {
      payload = await response.json();
    } catch {
      if (!hasExternalBase && (response.status === 404 || response.status === 405)) {
        throw new Error(
          'Translation service requires an externally hosted dFlix+ backend when running on static Mini App hosting.'
        );
      }
      throw new Error('Unexpected response from translation service. Please try again.');
    }

    if (!response.ok) {
      throw new Error(payload.error || 'Unable to translate this comment right now. Please try again.');
    }

    const detected =
      typeof payload.detectedSourceLanguageCode === 'string' && payload.detectedSourceLanguageCode.trim()
        ? payload.detectedSourceLanguageCode.trim()
        : 'unknown';

    if (detected !== 'unknown') {
      commentDetectedLangCache.set(`${comment.id}::${sourceVersion}`, detected);
    }

    if (payload.alreadyInTargetLanguage) {
      const originalResult: TranslatedCommentData = {
        commentId: comment.id,
        sourceVersion,
        targetLanguage: langMeta.code,
        detectedSourceLanguageCode: detected !== 'unknown' ? detected : langMeta.code,
        alreadyInTargetLanguage: true,
        translatedText: comment.body,
        cachedAt: Date.now(),
      };
      commentMemoryCache.set(cacheKey, originalResult);
      writePersistedCommentTranslation(originalResult);
      return originalResult;
    }

    const cleanTranslated = typeof payload.translatedText === 'string' ? payload.translatedText.trim() : '';
    if (!cleanTranslated) {
      throw new Error('Received an incomplete translation. Please try again.');
    }

    const result: TranslatedCommentData = {
      commentId: comment.id,
      sourceVersion,
      targetLanguage: langMeta.code,
      detectedSourceLanguageCode: detected,
      alreadyInTargetLanguage: false,
      translatedText: cleanTranslated,
      cachedAt: Date.now(),
    };

    commentMemoryCache.set(cacheKey, result);
    writePersistedCommentTranslation(result);
    return result;
  })();

  commentInFlightRequests.set(cacheKey, promise);
  try {
    return await promise;
  } finally {
    commentInFlightRequests.delete(cacheKey);
  }
}
