import { useEffect, useRef } from 'react';
import { useAuth } from '../context/AuthContext';
import { recordContentView, type RecordContentViewResult } from '../services/firestoreService';
import { recordDeltaContentView } from '../services/deltaAuthService';
import type { TrackedContentViewType } from '../types';

interface UseUniqueContentViewOptions {
  contentType: TrackedContentViewType;
  contentId?: string;
  extra?: { seriesId?: string; seasonId?: string };
  isLoaded: boolean;
  isPublished: boolean;
  onViewSynced?: (result: RecordContentViewResult) => void;
  onDeltaViewSynced?: (countKey: string, totalDeltaViews: number) => void;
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
  onDeltaViewSynced,
}: UseUniqueContentViewOptions): void {
  const { user, authReady, isDeltaVerifiedFirebase, isDeltaEnv, deltaUser, deltaSessionToken } = useAuth();
  const uid = user?.uid;
  const firebaseVerified = Boolean(user && (user.emailVerified || isDeltaVerifiedFirebase));
  const deltaBridgeVerified = Boolean(
    !user && isDeltaEnv && deltaUser?.verified && deltaUser.did && deltaSessionToken
  );
  const viewerKey = firebaseVerified
    ? uid
    : deltaBridgeVerified
      ? `delta_${deltaUser?.did}`
      : undefined;
  const seriesId = extra?.seriesId;
  const seasonId = extra?.seasonId;

  const onViewSyncedRef = useRef(onViewSynced);
  onViewSyncedRef.current = onViewSynced;
  const onDeltaViewSyncedRef = useRef(onDeltaViewSynced);
  onDeltaViewSyncedRef.current = onDeltaViewSynced;

  const syncedKeyRef = useRef<string | null>(null);

  useEffect(() => {
    if (!authReady || !isLoaded || !isPublished || !contentId || !viewerKey) {
      return;
    }
    if (contentType === 'episode' && (!seriesId || !seasonId)) {
      return;
    }

    const attemptKey = `${viewerKey}_${contentType}_${contentId}`;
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
        if (firebaseVerified) {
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
        } else if (deltaBridgeVerified && deltaSessionToken) {
          void recordDeltaContentView(deltaSessionToken, contentType, contentId).then((res) => {
            if (cancelled) return;
            if (res.recorded || res.alreadyViewed) {
              syncedKeyRef.current = attemptKey;
            }
            if (typeof res.totalDeltaViews === 'number') {
              onDeltaViewSyncedRef.current?.(`${contentType}_${contentId}`, res.totalDeltaViews);
            }
          });
        }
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
  }, [
    authReady,
    contentId,
    contentType,
    deltaBridgeVerified,
    deltaSessionToken,
    firebaseVerified,
    isLoaded,
    isPublished,
    seasonId,
    seriesId,
    viewerKey,
  ]);
}

