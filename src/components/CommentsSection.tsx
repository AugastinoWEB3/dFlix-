import React, { useEffect, useLayoutEffect, useRef, useState, useCallback } from 'react';
import { createPortal } from 'react-dom';
import {
  Check,
  ChevronDown,
  Eye,
  EyeOff,
  Heart,
  Languages,
  Loader2,
  MessageSquare,
  Pencil,
  Reply,
  Trash2,
  X,
} from 'lucide-react';
import {
  createComment,
  deleteComment,
  editComment,
  fetchComments,
  moderateComment,
  toggleLike,
} from '../services/firestoreService';
import {
  createDeltaCloudComment,
  deleteDeltaCloudComment,
  editDeltaCloudComment,
  fetchDeltaCloudComments,
  fetchDeltaCloudLikeCounts,
  moderateDeltaCloudComment,
  toggleDeltaCloudLike,
} from '../services/deltaAuthService';
import {
  computeCommentSourceVersion,
  getCachedCommentTranslation,
  getKnownCommentSourceLanguage,
  isMatchingLanguageCode,
  translateCommentText,
  type TranslatedCommentData,
} from '../services/translationService';
import { safeAvatarUrl } from '../lib/sanitize';
import { AvatarImage } from './AvatarImage';
import { getLanguageMeta } from '../i18n/languages';
import { useAuth } from '../context/AuthContext';
import { useI18n } from '../i18n/i18nContext';
import type { CommentItem } from '../types';

function commentTimestampMs(c: CommentItem): number {
  const ts = c.createdAt as unknown as { toMillis?: () => number; seconds?: number } | null;
  if (ts && typeof ts.toMillis === 'function') return ts.toMillis();
  if (ts && typeof ts.seconds === 'number') return ts.seconds * 1000;
  if (c.createdAtIso) {
    const parsed = Date.parse(c.createdAtIso);
    if (!Number.isNaN(parsed)) return parsed;
  }
  return 0;
}

interface CommentsSectionProps {
  contentType: 'movie' | 'series' | 'episode' | 'video' | 'news';
  contentId: string;
  likedIds: Set<string>;
  onLikeChanged: (likeKey: string, liked: boolean) => void;
  onRequireAuth: () => void;
}

export const CommentsSection: React.FC<CommentsSectionProps> = ({
  contentType,
  contentId,
  likedIds,
  onLikeChanged,
  onRequireAuth,
}) => {
  const {
    user,
    isContentAdmin,
    isDeltaEnv,
    deltaUser,
    deltaSessionToken,
    isCloudSessionReady,
    effectiveDisplayName,
    effectiveAvatarUrl,
    effectiveLikeOwnerId,
    getAdminBearerToken,
  } = useAuth();
  const { t, formatDate, languages } = useI18n();
  const [comments, setComments] = useState<CommentItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [draft, setDraft] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [likingCommentIds, setLikingCommentIds] = useState<Set<string>>(() => new Set());
  const [deltaCommentLikeCounts, setDeltaCommentLikeCounts] = useState<Record<string, number>>({});
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editBody, setEditBody] = useState('');
  const [replyToId, setReplyToId] = useState<string | null>(null);
  const [replyBody, setReplyBody] = useState('');
  const [error, setError] = useState<string | null>(null);
  const submitLockRef = useRef(false);
  const draftReqRef = useRef<{ text: string; id: string } | null>(null);
  const replyReqRef = useRef<{ parentId: string; text: string; id: string } | null>(null);

  // Per-comment translation state
  const [openMenuCommentId, setOpenMenuCommentId] = useState<string | null>(null);
  const [dropdownLayout, setDropdownLayout] = useState<{
    left: number;
    width: number;
    top?: number;
    bottom?: number;
    maxTotalHeight: number;
    placement: 'top' | 'bottom';
  } | null>(null);
  const [translations, setTranslations] = useState<Record<string, TranslatedCommentData>>({});
  const [translatingLangs, setTranslatingLangs] = useState<Record<string, string>>({});
  const [translationErrors, setTranslationErrors] = useState<Record<string, { message: string; targetCode: string }>>({});
  const menuRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const portalDropdownRef = useRef<HTMLDivElement | null>(null);
  const listScrollRef = useRef<HTMLDivElement | null>(null);
  const reqSeqRef = useRef<Record<string, number>>({});

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const modBearer = isContentAdmin
        ? deltaSessionToken || (await getAdminBearerToken().catch(() => null))
        : null;
      const [firestoreRes, deltaRes, likeCountsRes] = await Promise.all([
        fetchComments(contentType, contentId, Boolean(user && isContentAdmin)).catch(() => [] as CommentItem[]),
        fetchDeltaCloudComments(contentType, contentId, {
          includeHidden: isContentAdmin && Boolean(modBearer),
          bearerToken: modBearer,
        }).catch(() => [] as CommentItem[]),
        fetchDeltaCloudLikeCounts().catch(() => ({} as Record<string, number>)),
      ]);
      const mergedMap = new Map<string, CommentItem>();
      firestoreRes.forEach((item) => {
        mergedMap.set(item.id, { ...item, source: item.source || 'firestore' });
      });
      deltaRes.forEach((item) => {
        mergedMap.set(item.id, { ...item, source: 'delta_cloud' });
      });
      const merged = Array.from(mergedMap.values()).sort(
        (a, b) => commentTimestampMs(b) - commentTimestampMs(a)
      );
      setDeltaCommentLikeCounts(likeCountsRes);
      setComments(merged);
      setError(null);
    } catch {
      setError(t('error.generic'));
    } finally {
      setLoading(false);
    }
  }, [contentId, contentType, deltaSessionToken, getAdminBearerToken, isContentAdmin, t, user]);

  useEffect(() => {
    void load();
  }, [load]);

  // Reset comment translation UI state when navigating to a different item
  useEffect(() => {
    setOpenMenuCommentId(null);
    setTranslations({});
    setTranslatingLangs({});
    setTranslationErrors({});
    reqSeqRef.current = {};
  }, [contentType, contentId]);

  // Close language picker on outside click or Escape key
  useEffect(() => {
    if (!openMenuCommentId) return;
    const onMouseDown = (e: MouseEvent) => {
      const target = e.target as Node;
      const activeContainer = menuRefs.current[openMenuCommentId];
      const insideTrigger = Boolean(activeContainer && activeContainer.contains(target));
      const insidePortal = Boolean(portalDropdownRef.current && portalDropdownRef.current.contains(target));
      if (!insideTrigger && !insidePortal) {
        setOpenMenuCommentId(null);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpenMenuCommentId(null);
    };
    document.addEventListener('mousedown', onMouseDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onMouseDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [openMenuCommentId]);

  // Keep comment language dropdown inside visible viewport bounds (auto-flip above/below)
  useLayoutEffect(() => {
    if (!openMenuCommentId) {
      setDropdownLayout(null);
      return;
    }

    const updatePosition = () => {
      const container = menuRefs.current[openMenuCommentId];
      if (!container) return;
      const rect = container.getBoundingClientRect();
      const vw = document.documentElement.clientWidth || window.innerWidth;
      const vh = document.documentElement.clientHeight || window.innerHeight;

      // Account for fixed top header and fixed mobile bottom nav
      let safeTop = 12;
      const headerEl = document.querySelector('header');
      if (headerEl) {
        const hRect = headerEl.getBoundingClientRect();
        if (hRect.height > 0 && hRect.top <= 4 && hRect.bottom > 0 && hRect.bottom < vh * 0.4) {
          safeTop = Math.max(12, Math.round(hRect.bottom) + 8);
        }
      }

      let safeBottom = vh - 12;
      const mobileNavEl = document.querySelector('nav[aria-label="Mobile navigation"]');
      if (mobileNavEl) {
        const nRect = mobileNavEl.getBoundingClientRect();
        if (nRect.height > 0 && nRect.top < vh && nRect.bottom >= vh - 8 && nRect.top > vh * 0.5) {
          safeBottom = Math.min(vh - 12, Math.round(nRect.top) - 8);
        }
      }

      if (window.visualViewport) {
        const vvTop = Math.round(window.visualViewport.offsetTop) + 8;
        const vvBottom = Math.round(window.visualViewport.offsetTop + window.visualViewport.height) - 8;
        if (vvBottom > vvTop + 100) {
          safeTop = Math.max(safeTop, vvTop);
          safeBottom = Math.min(safeBottom, vvBottom);
        }
      }

      // Close menu if the anchor button has scrolled completely outside visible viewport band
      if (rect.bottom < safeTop || rect.top > safeBottom) {
        setOpenMenuCommentId(null);
        return;
      }

      const gutter = 16;
      const maxAvailableWidth = Math.max(200, vw - gutter * 2);
      const width = Math.min(264, maxAvailableWidth);
      const maxViewportLeft = Math.max(gutter, vw - gutter - width);
      const isRtlUi = document.documentElement.dir === 'rtl';

      const startAlignedLeft = isRtlUi ? rect.right - width : rect.left;
      const endAlignedLeft = isRtlUi ? rect.left : rect.right - width;

      let left: number;
      if (startAlignedLeft >= gutter && startAlignedLeft <= maxViewportLeft) {
        left = startAlignedLeft;
      } else if (endAlignedLeft >= gutter && endAlignedLeft <= maxViewportLeft) {
        left = endAlignedLeft;
      } else {
        const preferred = rect.left + rect.width / 2 > vw / 2 ? endAlignedLeft : startAlignedLeft;
        left = Math.max(gutter, Math.min(preferred, maxViewportLeft));
      }
      left = Math.round(left);

      const gap = 6;
      const idealTotalHeight = 296;
      const spaceBelow = Math.max(0, safeBottom - (rect.bottom + gap));
      const spaceAbove = Math.max(0, rect.top - gap - safeTop);

      const placement: 'top' | 'bottom' =
        spaceBelow >= idealTotalHeight || spaceBelow >= spaceAbove ? 'bottom' : 'top';
      const availableVertical = placement === 'bottom' ? spaceBelow : spaceAbove;
      const maxTotalHeight = Math.max(120, Math.min(idealTotalHeight, Math.floor(availableVertical)));

      const nextLayout =
        placement === 'bottom'
          ? {
              placement,
              left,
              width,
              top: Math.round(rect.bottom + gap),
              maxTotalHeight,
            }
          : {
              placement,
              left,
              width,
              bottom: Math.round(vh - (rect.top - gap)),
              maxTotalHeight,
            };

      setDropdownLayout((prev) =>
        prev &&
        prev.placement === nextLayout.placement &&
        prev.left === nextLayout.left &&
        prev.width === nextLayout.width &&
        prev.top === nextLayout.top &&
        prev.bottom === nextLayout.bottom &&
        prev.maxTotalHeight === nextLayout.maxTotalHeight
          ? prev
          : nextLayout
      );
    };

    updatePosition();
    window.addEventListener('resize', updatePosition);
    window.addEventListener('scroll', updatePosition, { capture: true, passive: true });
    window.visualViewport?.addEventListener('resize', updatePosition);
    window.visualViewport?.addEventListener('scroll', updatePosition);
    return () => {
      window.removeEventListener('resize', updatePosition);
      window.removeEventListener('scroll', updatePosition, { capture: true });
      window.visualViewport?.removeEventListener('resize', updatePosition);
      window.visualViewport?.removeEventListener('scroll', updatePosition);
    };
  }, [openMenuCommentId]);

  // Keep the currently selected language visible inside the scrollable list when opening
  useEffect(() => {
    if (!openMenuCommentId) return;
    const raf = window.requestAnimationFrame(() => {
      const selected = listScrollRef.current?.querySelector<HTMLElement>('[aria-selected="true"]');
      if (selected) {
        selected.scrollIntoView({ block: 'nearest' });
      }
    });
    return () => window.cancelAnimationFrame(raf);
  }, [openMenuCommentId]);

  const handleHideCommentTranslation = useCallback((commentId: string) => {
    reqSeqRef.current[commentId] = (reqSeqRef.current[commentId] || 0) + 1;
    setOpenMenuCommentId((prev) => (prev === commentId ? null : prev));
    setTranslatingLangs((prev) => {
      if (!(commentId in prev)) return prev;
      const next = { ...prev };
      delete next[commentId];
      return next;
    });
    setTranslationErrors((prev) => {
      if (!(commentId in prev)) return prev;
      const next = { ...prev };
      delete next[commentId];
      return next;
    });
    setTranslations((prev) => {
      if (!(commentId in prev)) return prev;
      const next = { ...prev };
      delete next[commentId];
      return next;
    });
  }, []);

  const handleSelectCommentLanguage = useCallback(async (comment: CommentItem, targetCode: string) => {
    setOpenMenuCommentId(null);
    setTranslationErrors((prev) => {
      if (!(comment.id in prev)) return prev;
      const next = { ...prev };
      delete next[comment.id];
      return next;
    });

    const sourceVersion = computeCommentSourceVersion(comment);
    const knownSource = getKnownCommentSourceLanguage(comment);
    if (isMatchingLanguageCode(knownSource, targetCode)) {
      reqSeqRef.current[comment.id] = (reqSeqRef.current[comment.id] || 0) + 1;
      setTranslatingLangs((prev) => {
        if (!(comment.id in prev)) return prev;
        const next = { ...prev };
        delete next[comment.id];
        return next;
      });
      setTranslations((prev) => ({
        ...prev,
        [comment.id]: {
          commentId: comment.id,
          sourceVersion,
          targetLanguage: targetCode,
          detectedSourceLanguageCode: knownSource || targetCode,
          alreadyInTargetLanguage: true,
          translatedText: comment.body,
          cachedAt: Date.now(),
        },
      }));
      return;
    }

    const cached = getCachedCommentTranslation(comment, targetCode);
    if (cached) {
      reqSeqRef.current[comment.id] = (reqSeqRef.current[comment.id] || 0) + 1;
      setTranslatingLangs((prev) => {
        if (!(comment.id in prev)) return prev;
        const next = { ...prev };
        delete next[comment.id];
        return next;
      });
      setTranslations((prev) => ({ ...prev, [comment.id]: cached }));
      return;
    }

    const reqId = (reqSeqRef.current[comment.id] || 0) + 1;
    reqSeqRef.current[comment.id] = reqId;
    setTranslatingLangs((prev) => ({ ...prev, [comment.id]: targetCode }));

    try {
      const result = await translateCommentText(comment, targetCode);
      if (reqSeqRef.current[comment.id] !== reqId) return;
      setTranslations((prev) => ({ ...prev, [comment.id]: result }));
    } catch (err) {
      if (reqSeqRef.current[comment.id] !== reqId) return;
      setTranslationErrors((prev) => ({
        ...prev,
        [comment.id]: {
          message:
            err instanceof Error
              ? err.message
              : 'Unable to translate this comment right now. Please try again.',
          targetCode,
        },
      }));
    } finally {
      if (reqSeqRef.current[comment.id] === reqId) {
        setTranslatingLangs((prev) => {
          if (!(comment.id in prev)) return prev;
          const next = { ...prev };
          delete next[comment.id];
          return next;
        });
      }
    }
  }, []);

  const handleSubmit = async (e: React.FormEvent, parentId = '') => {
    e.preventDefault();
    if (!isCloudSessionReady) {
      onRequireAuth();
      return;
    }
    const text = (parentId ? replyBody : draft).trim();
    if (!text || submitLockRef.current) return;
    submitLockRef.current = true;
    setSubmitting(true);
    setError(null);
    const makeRequestId = () => `cmt_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
    let clientRequestId: string;
    if (parentId) {
      if (replyReqRef.current && replyReqRef.current.parentId === parentId && replyReqRef.current.text === text) {
        clientRequestId = replyReqRef.current.id;
      } else {
        clientRequestId = makeRequestId();
        replyReqRef.current = { parentId, text, id: clientRequestId };
      }
    } else if (draftReqRef.current && draftReqRef.current.text === text) {
      clientRequestId = draftReqRef.current.id;
    } else {
      clientRequestId = makeRequestId();
      draftReqRef.current = { text, id: clientRequestId };
    }
    try {
      if (user) {
        await createComment({
          contentType,
          contentId,
          parentId,
          body: text,
          authorName: effectiveDisplayName || user.displayName || 'dFlix+ Member',
          authorPhotoUrl: effectiveAvatarUrl || '',
          ...(isDeltaEnv && deltaUser?.did ? { authorDid: deltaUser.did } : {}),
          ...(isDeltaEnv && deltaUser?.uid ? { authorUid: deltaUser.uid } : {}),
        });
      } else if (deltaSessionToken) {
        await createDeltaCloudComment(deltaSessionToken, {
          contentType,
          contentId,
          parentId,
          body: text,
          clientRequestId,
        });
      } else {
        onRequireAuth();
        return;
      }
      if (parentId) {
        replyReqRef.current = null;
        setReplyBody('');
        setReplyToId(null);
      } else {
        draftReqRef.current = null;
        setDraft('');
      }
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : t('error.generic'));
    } finally {
      submitLockRef.current = false;
      setSubmitting(false);
    }
  };

  const handleSaveEdit = async (comment: CommentItem) => {
    const clean = editBody.trim();
    if (!clean) return;
    setSubmitting(true);
    setError(null);
    try {
      if (comment.source === 'delta_cloud') {
        if (!deltaSessionToken) throw new Error('Please sign in again to edit this comment.');
        await editDeltaCloudComment(deltaSessionToken, comment.id, clean);
      } else {
        await editComment(comment.id, clean);
      }
      setEditingId(null);
      setEditBody('');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : t('error.generic'));
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (comment: CommentItem) => {
    setError(null);
    try {
      if (comment.source === 'delta_cloud') {
        const bearer = deltaSessionToken || (await getAdminBearerToken());
        if (!bearer) throw new Error('Authorization required to delete this comment.');
        await deleteDeltaCloudComment(bearer, comment.id);
      } else {
        await deleteComment(comment.id);
      }
      setComments((prev) => prev.filter((c) => c.id !== comment.id && c.parentId !== comment.id));
    } catch (err) {
      setError(err instanceof Error ? err.message : t('error.generic'));
    }
  };

  const handleToggleLike = async (comment: CommentItem) => {
    if (!isCloudSessionReady || !effectiveLikeOwnerId) {
      onRequireAuth();
      return;
    }
    if (likingCommentIds.has(comment.id)) return;
    setLikingCommentIds((prev) => {
      const next = new Set(prev);
      next.add(comment.id);
      return next;
    });
    setError(null);
    try {
      if (user && comment.source !== 'delta_cloud') {
        const likeKey = `${effectiveLikeOwnerId}_comment_${comment.id}`;
        const nowLiked = await toggleLike('comment', comment.id);
        onLikeChanged(likeKey, nowLiked);
        setComments((prev) =>
          prev.map((c) =>
            c.id === comment.id
              ? { ...c, likesCount: Math.max(0, c.likesCount + (nowLiked ? 1 : -1)) }
              : c
          )
        );
      } else if (deltaSessionToken) {
        const res = await toggleDeltaCloudLike(deltaSessionToken, 'comment', comment.id);
        onLikeChanged(res.likeKey, res.liked);
        setDeltaCommentLikeCounts((prev) => ({
          ...prev,
          [`comment_${comment.id}`]: Math.max(0, res.totalDeltaLikes),
        }));
        if (comment.source === 'delta_cloud') {
          setComments((prev) =>
            prev.map((c) =>
              c.id === comment.id
                ? { ...c, likesCount: Math.max(0, res.totalDeltaLikes) }
                : c
            )
          );
        }
      } else if (user && comment.source === 'delta_cloud') {
        const likeKey = `${effectiveLikeOwnerId}_comment_${comment.id}`;
        const nowLiked = await toggleLike('comment', comment.id);
        onLikeChanged(likeKey, nowLiked);
        setComments((prev) =>
          prev.map((c) =>
            c.id === comment.id
              ? { ...c, likesCount: Math.max(0, c.likesCount + (nowLiked ? 1 : -1)) }
              : c
          )
        );
      } else {
        onRequireAuth();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : t('error.generic'));
    } finally {
      setLikingCommentIds((prev) => {
        const next = new Set(prev);
        next.delete(comment.id);
        return next;
      });
    }
  };

  const handleModerate = async (comment: CommentItem) => {
    const nextStatus = comment.status === 'visible' ? 'hidden' : 'visible';
    setError(null);
    try {
      if (comment.source === 'delta_cloud') {
        const bearer = deltaSessionToken || (await getAdminBearerToken());
        if (!bearer) throw new Error('Administrator authorization required.');
        await moderateDeltaCloudComment(bearer, comment.id, nextStatus);
      } else {
        await moderateComment(comment.id, nextStatus);
      }
      setComments((prev) => prev.map((c) => (c.id === comment.id ? { ...c, status: nextStatus } : c)));
    } catch (err) {
      setError(err instanceof Error ? err.message : t('error.generic'));
    }
  };

  const topLevel = comments.filter((c) => !c.parentId);
  const repliesByParent = comments.reduce<Record<string, CommentItem[]>>((acc, c) => {
    if (c.parentId) {
      acc[c.parentId] = acc[c.parentId] || [];
      acc[c.parentId].push(c);
    }
    return acc;
  }, {});

  const renderComment = (c: CommentItem, isReply = false) => {
    const isOwner = Boolean(
      effectiveLikeOwnerId &&
        (c.userId === effectiveLikeOwnerId ||
          (isDeltaEnv && deltaUser?.did && c.authorDid === deltaUser.did))
    );
    const isLiked = effectiveLikeOwnerId
      ? likedIds.has(`${effectiveLikeOwnerId}_comment_${c.id}`)
      : false;
    const avatarSrc = safeAvatarUrl(c.authorPhotoUrl);
    const currentSourceVersion = computeCommentSourceVersion(c);
    const storedTr = translations[c.id];
    const activeTr = storedTr && storedTr.sourceVersion === currentSourceVersion ? storedTr : undefined;
    const activeLangMeta = activeTr ? getLanguageMeta(activeTr.targetLanguage) : null;
    const translatingTarget = translatingLangs[c.id];
    const translatingMeta = translatingTarget ? getLanguageMeta(translatingTarget) : null;
    const trError = translationErrors[c.id];
    const isMenuOpen = openMenuCommentId === c.id;
    const sourceMeta =
      activeTr?.detectedSourceLanguageCode && activeTr.detectedSourceLanguageCode !== 'unknown'
        ? languages.find(
            (l) => l.code.toLowerCase() === activeTr.detectedSourceLanguageCode.toLowerCase()
          ) ||
          languages.find(
            (l) =>
              l.code.split('-')[0].toLowerCase() ===
              activeTr.detectedSourceLanguageCode.split('-')[0].toLowerCase()
          )
        : null;

    return (
      <div
        key={c.id}
        className={`py-4 border-b border-[#DDE4E0] dark:border-[#2A2A2A]/60 ${
          isReply ? 'ms-8 sm:ms-12' : ''
        } ${c.status === 'hidden' ? 'opacity-55' : ''}`}
      >
        <div className="flex items-start gap-3">
          <AvatarImage
            src={avatarSrc}
            alt={c.authorName}
            fallbackText={c.authorName || 'D'}
            className="w-8 h-8 rounded-full object-cover shrink-0 mt-0.5"
            fallbackClassName="w-8 h-8 rounded-full bg-[#123D2A] dark:bg-[#202020] text-white text-xs font-semibold flex items-center justify-center shrink-0 mt-0.5"
          />
          <div className="flex-1 min-w-0">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs">
              <span className="font-semibold text-[#081F16] dark:text-white">{c.authorName}</span>
              {c.authorUid && (
                <span className="font-mono text-[11px] text-[#3A5448] dark:text-[#B3B3B3]">
                  UID: {c.authorUid}
                </span>
              )}
              <span className="text-[#83A392] dark:text-[#B3B3B3]">·</span>
              <span className="text-[#3A5448] dark:text-[#B3B3B3]">
                {formatDate(c.createdAt || c.createdAtIso) || 'Just now'}
              </span>
              {c.edited && (
                <>
                  <span className="text-[#83A392] dark:text-[#B3B3B3]">·</span>
                  <span className="text-[#3A5448] dark:text-[#B3B3B3] italic">{t('detail.edited')}</span>
                </>
              )}
              {c.status === 'hidden' && (
                <>
                  <span className="text-[#83A392] dark:text-[#B3B3B3]">·</span>
                  <span className="text-amber-500 font-medium">Hidden by moderator</span>
                </>
              )}
            </div>

            {editingId === c.id ? (
              <div className="mt-2 space-y-2">
                <textarea
                  value={editBody}
                  onChange={(e) => setEditBody(e.target.value)}
                  maxLength={2000}
                  rows={3}
                  className="w-full rounded-lg border border-[#DDE4E0] dark:border-[#2A2A2A] bg-[#FFFFFF] dark:bg-[#0B0B0B] px-3 py-2 text-sm focus:border-[#FF7A00] focus:outline-none"
                />
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => void handleSaveEdit(c)}
                    className="px-3 py-1.5 rounded-lg bg-[#FF7A00] text-white text-xs font-semibold"
                  >
                    {t('action.save')}
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditingId(null)}
                    className="px-3 py-1.5 rounded-lg border border-[#DDE4E0] dark:border-[#2A2A2A] text-xs"
                  >
                    {t('action.cancel')}
                  </button>
                </div>
              </div>
            ) : (
              <>
                <p className="mt-1.5 text-sm text-[#081F16] dark:text-[#FFFFFF] whitespace-pre-wrap break-words leading-relaxed">
                  {c.body}
                </p>

                {translatingMeta && (
                  <div
                    role="status"
                    aria-live="polite"
                    className="mt-2 rounded-lg border border-[#DDE4E0] dark:border-[#2A2A2A] bg-[#F4F6F5] dark:bg-[#181818] px-3 py-2 text-xs text-[#3A5448] dark:text-[#B3B3B3] flex items-center gap-2"
                  >
                    <Loader2 className="w-3.5 h-3.5 animate-spin text-[#FF7A00] shrink-0" />
                    <span>
                      Translating comment into {translatingMeta.name} ({translatingMeta.nativeName})...
                    </span>
                  </div>
                )}

                {!translatingMeta && trError && (
                  <div
                    role="status"
                    aria-live="polite"
                    className="mt-2 rounded-lg border border-red-500/40 bg-red-500/10 px-3 py-2 text-xs text-red-600 dark:text-red-400 flex flex-wrap items-center justify-between gap-2"
                  >
                    <span>{trError.message}</span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => void handleSelectCommentLanguage(c, trError.targetCode)}
                        className="px-2.5 py-1 rounded-md bg-[#FF7A00] hover:bg-[#E56D00] text-white font-semibold"
                      >
                        {t('action.retry')}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleHideCommentTranslation(c.id)}
                        className="px-2 py-1 rounded-md border border-red-500/30 hover:bg-red-500/10 font-medium"
                      >
                        {t('action.close')}
                      </button>
                    </div>
                  </div>
                )}

                {!translatingMeta && !trError && activeTr && activeLangMeta && (
                  <div className="mt-2.5 rounded-lg border border-[#DDE4E0] dark:border-[#2A2A2A] bg-[#F4F6F5] dark:bg-[#181818] px-3 py-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#3A5448] dark:text-[#B3B3B3]">
                      <span className="inline-flex items-center gap-1.5">
                        <Languages className="w-3.5 h-3.5 text-[#FF7A00] shrink-0" />
                        {activeTr.alreadyInTargetLanguage ? (
                          <span>
                            Already in{' '}
                            <strong className="text-[#081F16] dark:text-white">
                              {activeLangMeta.name} ({activeLangMeta.nativeName})
                            </strong>
                          </span>
                        ) : (
                          <span>
                            Translated to{' '}
                            <strong className="text-[#081F16] dark:text-white">
                              {activeLangMeta.name} ({activeLangMeta.nativeName})
                            </strong>
                            {sourceMeta && sourceMeta.code !== activeLangMeta.code
                              ? ` · from ${sourceMeta.name}`
                              : ''}
                          </span>
                        )}
                      </span>
                      <div className="flex items-center gap-3">
                        <button
                          type="button"
                          onMouseDown={(e) => e.stopPropagation()}
                          onClick={() =>
                            setOpenMenuCommentId((prev) => (prev === c.id ? null : c.id))
                          }
                          className="font-medium hover:text-[#FF7A00] transition-colors"
                        >
                          Change language
                        </button>
                        <button
                          type="button"
                          onClick={() => handleHideCommentTranslation(c.id)}
                          className="inline-flex items-center gap-1 font-semibold text-[#FF7A00] hover:underline"
                        >
                          <X className="w-3 h-3" />
                          Hide translation
                        </button>
                      </div>
                    </div>

                    {!activeTr.alreadyInTargetLanguage && (
                      <p
                        dir={activeLangMeta.dir}
                        lang={activeLangMeta.code}
                        className="dflix-article-text mt-1.5 text-sm text-[#081F16] dark:text-[#FFFFFF] whitespace-pre-wrap break-words leading-relaxed"
                      >
                        {activeTr.translatedText}
                      </p>
                    )}
                  </div>
                )}
              </>
            )}

            <div className="mt-2.5 flex flex-wrap items-center gap-4 text-xs text-[#3A5448] dark:text-[#B3B3B3]">
              <button
                type="button"
                disabled={likingCommentIds.has(c.id)}
                onClick={() => void handleToggleLike(c)}
                className={`inline-flex items-center gap-1 hover:text-[#FF7A00] transition-colors disabled:opacity-60 ${
                  isLiked ? 'text-[#FF7A00] font-semibold' : ''
                }`}
              >
                <Heart className={`w-3.5 h-3.5 ${isLiked ? 'fill-current' : ''}`} />
                <span className="tabular-nums">
                  {c.source === 'delta_cloud'
                    ? c.likesCount
                    : c.likesCount + (deltaCommentLikeCounts[`comment_${c.id}`] || 0)}
                </span>
              </button>

              {!isReply && (
                <button
                  type="button"
                  onClick={() => {
                    if (!isCloudSessionReady) return onRequireAuth();
                    setReplyToId(replyToId === c.id ? null : c.id);
                    setReplyBody('');
                  }}
                  className="inline-flex items-center gap-1 hover:text-[#FF7A00] transition-colors"
                >
                  <Reply className="w-3.5 h-3.5" />
                  {t('action.reply')}
                </button>
              )}

              {!isOwner && editingId !== c.id && (
                <div
                  className="relative"
                  ref={(el) => {
                    menuRefs.current[c.id] = el;
                  }}
                >
                  <button
                    type="button"
                    aria-expanded={isMenuOpen}
                    aria-haspopup="listbox"
                    disabled={Boolean(translatingTarget)}
                    onClick={() =>
                      setOpenMenuCommentId((prev) => (prev === c.id ? null : c.id))
                    }
                    className={`inline-flex items-center gap-1 hover:text-[#FF7A00] transition-colors disabled:opacity-60 ${
                      activeTr && !activeTr.alreadyInTargetLanguage
                        ? 'text-[#FF7A00] font-semibold'
                        : ''
                    }`}
                  >
                    {translatingTarget ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin text-[#FF7A00]" />
                    ) : (
                      <Languages className="w-3.5 h-3.5" />
                    )}
                    <span>
                      {activeTr && !activeTr.alreadyInTargetLanguage && activeLangMeta
                        ? activeLangMeta.nativeName
                        : 'Translate'}
                    </span>
                    <ChevronDown
                      className={`w-3 h-3 opacity-70 transition-transform ${
                        isMenuOpen ? 'rotate-180' : ''
                      }`}
                    />
                  </button>
                </div>
              )}

              {isOwner && (
                <button
                  type="button"
                  onClick={() => {
                    setEditingId(c.id);
                    setEditBody(c.body);
                  }}
                  className="inline-flex items-center gap-1 hover:text-[#FF7A00] transition-colors"
                >
                  <Pencil className="w-3.5 h-3.5" />
                  {t('action.edit')}
                </button>
              )}

              {isContentAdmin && (
                <button
                  type="button"
                  onClick={() => void handleModerate(c)}
                  className="inline-flex items-center gap-1 hover:text-amber-500 transition-colors"
                >
                  {c.status === 'visible' ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                  {c.status === 'visible' ? t('action.hide') : t('action.restore')}
                </button>
              )}

              {(isOwner || isContentAdmin) && (
                <button
                  type="button"
                  onClick={() => void handleDelete(c)}
                  className="inline-flex items-center gap-1 hover:text-red-500 transition-colors"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  {t('action.delete')}
                </button>
              )}
            </div>

            {replyToId === c.id && (
              <form onSubmit={(e) => void handleSubmit(e, c.id)} className="mt-3 flex gap-2">
                <input
                  type="text"
                  value={replyBody}
                  onChange={(e) => setReplyBody(e.target.value)}
                  maxLength={2000}
                  placeholder={t('detail.writeComment')}
                  className="flex-1 rounded-lg border border-[#DDE4E0] dark:border-[#2A2A2A] bg-[#FFFFFF] dark:bg-[#0B0B0B] px-3 py-2 text-sm focus:border-[#FF7A00] focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={submitting || !replyBody.trim()}
                  className="px-4 py-2 rounded-lg bg-[#FF7A00] hover:bg-[#E56D00] disabled:opacity-50 text-white text-xs font-semibold"
                >
                  {t('action.reply')}
                </button>
              </form>
            )}
          </div>
        </div>
      </div>
    );
  };

  return (
    <section className="mt-12 pt-8 border-t border-[#DDE4E0] dark:border-[#2A2A2A]/70">
      <div className="flex items-center gap-2 mb-5">
        <MessageSquare className="w-5 h-5 text-[#FF7A00]" />
        <h2 className="font-display text-xl font-bold text-[#081F16] dark:text-white">
          {t('detail.comments')}
        </h2>
        <span className="text-sm text-[#3A5448] dark:text-[#B3B3B3] font-mono tabular-nums">
          ({comments.length})
        </span>
      </div>

      {isCloudSessionReady ? (
        <form onSubmit={(e) => void handleSubmit(e)} className="mb-6 space-y-3">
          <div className="flex items-start gap-3">
            <AvatarImage
              src={effectiveAvatarUrl}
              alt={effectiveDisplayName}
              fallbackText={effectiveDisplayName || 'D'}
              className="w-9 h-9 rounded-full object-cover border border-[#FF7A00]/60 shrink-0 mt-0.5"
              fallbackClassName="w-9 h-9 rounded-full bg-[#123D2A] dark:bg-[#202020] text-white text-xs font-semibold flex items-center justify-center border border-[#FF7A00]/60 shrink-0 mt-0.5"
            />
            <textarea
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              maxLength={2000}
              rows={3}
              placeholder={t('detail.writeComment')}
              className="flex-1 rounded-lg border border-[#DDE4E0] dark:border-[#2A2A2A] bg-[#F4F6F5] dark:bg-[#181818] px-4 py-3 text-sm text-[#081F16] dark:text-white placeholder:text-[#83A392] dark:placeholder:text-[#B3B3B3] focus:border-[#FF7A00] focus:outline-none"
            />
          </div>
          <div className="flex items-center justify-between ps-12">
            <span className="text-xs text-[#3A5448] dark:text-[#B3B3B3] font-mono tabular-nums">
              {draft.length}/2000
            </span>
            <button
              type="submit"
              disabled={submitting || !draft.trim()}
              className="px-5 py-2 rounded-lg bg-[#FF7A00] hover:bg-[#E56D00] disabled:opacity-50 text-white text-sm font-semibold transition-colors"
            >
              {submitting ? t('action.saving') : t('action.post')}
            </button>
          </div>
        </form>
      ) : (
        <div className="mb-6 p-4 rounded-lg border border-[#DDE4E0] dark:border-[#2A2A2A] bg-[#F4F6F5] dark:bg-[#181818] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <p className="text-sm text-[#3A5448] dark:text-[#B3B3B3]">{t('detail.signInToInteract')}</p>
          <button
            type="button"
            onClick={onRequireAuth}
            className="px-4 py-2 rounded-lg bg-[#FF7A00] hover:bg-[#E56D00] text-white text-xs font-semibold whitespace-nowrap shrink-0"
          >
            {t('nav.signIn')}
          </button>
        </div>
      )}

      {error && <p className="mb-4 text-xs text-red-500">{error}</p>}

      {loading ? (
        <div className="space-y-4">
          {[1, 2].map((i) => (
            <div key={i} className="h-16 rounded-lg animate-pulse bg-[#F4F6F5] dark:bg-[#202020]/60" />
          ))}
        </div>
      ) : topLevel.length === 0 ? (
        <p className="text-sm text-[#3A5448] dark:text-[#B3B3B3] py-4">{t('detail.noComments')}</p>
      ) : (
        <div>
          {topLevel.map((comment) => (
            <React.Fragment key={comment.id}>
              {renderComment(comment, false)}
              {(repliesByParent[comment.id] || [])
                .slice()
                .reverse()
                .map((reply) => renderComment(reply, true))}
            </React.Fragment>
          ))}
        </div>
      )}

      {openMenuCommentId &&
        dropdownLayout &&
        (() => {
          const openComment = comments.find((item) => item.id === openMenuCommentId);
          if (!openComment) return null;
          const storedTr = translations[openComment.id];
          const activeTr =
            storedTr && storedTr.sourceVersion === computeCommentSourceVersion(openComment)
              ? storedTr
              : undefined;
          return createPortal(
            <div
              ref={portalDropdownRef}
              role="listbox"
              aria-label="Select comment translation language"
              style={{
                position: 'fixed',
                left: `${dropdownLayout.left}px`,
                width: `${dropdownLayout.width}px`,
                maxHeight: `${dropdownLayout.maxTotalHeight}px`,
                ...(dropdownLayout.top !== undefined
                  ? { top: `${dropdownLayout.top}px` }
                  : { bottom: `${dropdownLayout.bottom}px` }),
              }}
              className="flex flex-col rounded-xl border border-[#DDE4E0] dark:border-[#2A2A2A] bg-[#FFFFFF] dark:bg-[#181818] shadow-2xl z-[80] overflow-hidden"
            >
              <div className="shrink-0 px-3 py-2 border-b border-[#DDE4E0] dark:border-[#2A2A2A] flex items-center justify-between gap-2 bg-[#F4F6F5] dark:bg-[#111111]">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-[#3A5448] dark:text-[#B3B3B3]">
                  Translate ({languages.length})
                </span>
                {activeTr && (
                  <button
                    type="button"
                    onClick={() => handleHideCommentTranslation(openComment.id)}
                    className="text-[11px] font-semibold text-[#FF7A00] hover:underline"
                  >
                    Original only
                  </button>
                )}
              </div>
              <div
                ref={listScrollRef}
                className="flex-1 min-h-0 overflow-y-auto overscroll-contain subtle-scroll py-1"
              >
                {languages.map((lang) => {
                  const isSelected = activeTr?.targetLanguage === lang.code;
                  return (
                    <button
                      key={lang.code}
                      type="button"
                      role="option"
                      aria-selected={isSelected}
                      onClick={() => void handleSelectCommentLanguage(openComment, lang.code)}
                      className={`w-full px-3 py-2 text-start text-xs flex items-center justify-between gap-2 transition-colors ${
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
            </div>,
            document.body
          );
        })()}
    </section>
  );
};
