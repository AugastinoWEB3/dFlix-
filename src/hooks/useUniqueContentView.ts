import { useEffect, useRef } from 'react';
import { useAuth } from '../context/AuthContext';
import { recordContentView, type RecordContentViewResult } from '../services/firestoreService';
import type { TrackedContentViewType } from '../types';

interface UseUniqueContentViewOptions {
  contentType: TrackedContentViewType;
  contentId?: string;
  extra?: { seriesId?: string; seasonId?: string };
  isLoaded: boolean;
  isPublished: boolean;
  onViewSynced?: (result: RecordContentViewResult) => void;
}

const CONTINUOUS_VISIBLE_MS = 1000;

/**
 * Counts a database-enforced unique view only after:
 * 1. Content details/article page has finished loading and rendered (`isLoaded`).
 * 2. Content is published (`isPublished`) and user is authenticated with verified identity.
 * 3. The page remains continuously visible (`document.visibilityState === 'visible'`) for 1000ms.
 */
export function useUniqueContentView({
  contentType,
  contentId,
  extra,
  isLoaded,
  isPublished,
  onViewSynced,
}: UseUniqueContentViewOptions): void {
  const { user, authReady } = useAuth();
  const uid = user?.uid;
  const emailVerified = Boolean(user?.emailVerified);
  const seriesId = extra?.seriesId;
  const seasonId = extra?.seasonId;

  const onViewSyncedRef = useRef(onViewSynced);
  onViewSyncedRef.current = onViewSynced;

  const syncedKeyRef = useRef<string | null>(null);

  useEffect(() => {
    if (!authReady || !isLoaded || !isPublished || !contentId || !uid || !emailVerified) {
      return;
    }
    if (contentType === 'episode' && (!seriesId || !seasonId)) {
      return;
    }

    const attemptKey = `${uid}_${contentType}_${contentId}`;
    if (syncedKeyRef.current === attemptKey) {
      return;
    }

    let cancelled = false;
    let timerId: number | null = null;

    const clearTimer = () => {
      if (timerId !== null) {
        window.clearTimeout(timerId);
        timerId = null;
      }
    };

    const scheduleIfVisible = () => {
      clearTimer();
      if (cancelled || syncedKeyRef.current === attemptKey) return;
      if (typeof document !== 'undefined' && document.visibilityState !== 'visible') {
        return;
      }
      timerId = window.setTimeout(() => {
        timerId = null;
        if (cancelled || syncedKeyRef.current === attemptKey) return;
        if (typeof document !== 'undefined' && document.visibilityState !== 'visible') {
          return;
        }
        const extraArgs = seriesId || seasonId ? { seriesId, seasonId } : undefined;
        void recordContentView(contentType, contentId, extraArgs).then((res) => {
          if (cancelled) return;
          if (res.recorded || res.alreadyViewed) {
            syncedKeyRef.current = attemptKey;
          }
          if (res.viewsCount !== undefined) {
            onViewSyncedRef.current?.(res);
          }
        });
      }, CONTINUOUS_VISIBLE_MS);
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        scheduleIfVisible();
      } else {
        clearTimer();
      }
    };

    scheduleIfVisible();
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', handleVisibilityChange);
    }

    return () => {
      cancelled = true;
      clearTimer();
      if (typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', handleVisibilityChange);
      }
    };
  }, [contentId, contentType, emailVerified, isLoaded, isPublished, seasonId, seriesId, uid]);
}
