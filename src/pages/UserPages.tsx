import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bell,
  Bookmark,
  Check,
  CheckCheck,
  Crown,
  Globe,
  HelpCircle,
  History,
  Info,
  Lock,
  LogOut,
  Moon,
  RotateCcw,
  Shield,
  SlidersHorizontal,
  Sun,
  Trash2,
  User as UserIcon,
  FileText,
  X,
} from 'lucide-react';
import { BrandLogo } from '../components/BrandLogo';
import { AvatarImage } from '../components/AvatarImage';
import { LandscapeCard, PosterCard } from '../components/ContentCard';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { MediaUploadField } from '../components/MediaUploadField';
import {
  clearSearchHistory,
  clearUserWatchHistory,
  isVipActiveForProfile,
} from '../services/firestoreService';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { useI18n } from '../i18n/i18nContext';
import type {
  AppRoute,
  MyListItem,
  NotificationCategoryPreferences,
  NotificationItem,
  VipBillingCycle,
  VipPlan,
  WatchHistoryItem,
} from '../types';

// =============================================================================
// MY LIST & WATCH HISTORY PAGE
// =============================================================================
export const MyListPage: React.FC<{
  myList: MyListItem[];
  watchHistory: WatchHistoryItem[];
  onRemoveItem: (contentType: 'movie' | 'series' | 'video', contentId: string, title?: string) => Promise<void> | void;
  onRefreshHistory: () => void;
  onNavigate: (route: AppRoute) => void;
  onOpenAuth: () => void;
}> = ({ myList, watchHistory, onRemoveItem, onRefreshHistory, onNavigate, onOpenAuth }) => {
  const { user, isCloudSessionReady } = useAuth();
  const { t } = useI18n();
  const [tab, setTab] = useState<'list' | 'history'>('list');
  const [confirmClear, setConfirmClear] = useState(false);
  const [removingKeys, setRemovingKeys] = useState<Set<string>>(() => new Set());

  const handleRemove = async (item: MyListItem) => {
    const key = `${item.contentType}_${item.contentId}`;
    if (removingKeys.has(key)) return;
    setRemovingKeys((prev) => {
      const next = new Set(prev);
      next.add(key);
      return next;
    });
    try {
      await onRemoveItem(item.contentType, item.contentId, item.title);
    } finally {
      setRemovingKeys((prev) => {
        const next = new Set(prev);
        next.delete(key);
        return next;
      });
    }
  };

  if (!isCloudSessionReady) {
    return (
      <div className="max-w-xl mx-auto px-4 py-24 text-center space-y-4">
        <Bookmark className="w-12 h-12 text-[#FF7A00] mx-auto" />
        <h1 className="font-display text-3xl font-bold">{t('myList.title')}</h1>
        <p className="text-sm text-[#3A5448] dark:text-[#B3B3B3]">{t('myList.signInPrompt')}</p>
        <button
          type="button"
          onClick={onOpenAuth}
          className="px-6 py-3 rounded-lg bg-[#FF7A00] hover:bg-[#E56D00] text-white text-sm font-semibold"
        >
          {t('nav.signIn')}
        </button>
      </div>
    );
  }

  return (
    <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10 space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight">
            {tab === 'list' ? t('myList.title') : t('myList.history')}
          </h1>
          <p className="mt-1 text-sm text-[#3A5448] dark:text-[#B3B3B3]">{t('myList.subtitle')}</p>
        </div>
        <div className="flex items-center gap-2">
          <div className="inline-flex p-1 rounded-lg bg-[#F4F6F5] dark:bg-[#181818] border border-[#DDE4E0] dark:border-[#2A2A2A]">
            <button
              type="button"
              onClick={() => setTab('list')}
              className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-md text-xs font-semibold transition-colors ${
                tab === 'list' ? 'bg-[#FF7A00] text-white' : 'text-[#3A5448] dark:text-[#B3B3B3]'
              }`}
            >
              <Bookmark className="w-3.5 h-3.5" />
              {t('myList.title')} ({myList.length})
            </button>
            <button
              type="button"
              onClick={() => setTab('history')}
              className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-md text-xs font-semibold transition-colors ${
                tab === 'history' ? 'bg-[#FF7A00] text-white' : 'text-[#3A5448] dark:text-[#B3B3B3]'
              }`}
            >
              <History className="w-3.5 h-3.5" />
              {t('myList.history')} ({watchHistory.length})
            </button>
          </div>
          {tab === 'history' && watchHistory.length > 0 && (
            <button
              type="button"
              onClick={() => setConfirmClear(true)}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-red-500/40 text-red-600 dark:text-red-400 text-xs font-semibold hover:bg-red-500/10"
            >
              <Trash2 className="w-3.5 h-3.5" />
              {t('action.clearAll')}
            </button>
          )}
        </div>
      </div>

      {tab === 'list' ? (
        myList.length === 0 ? (
          <div className="py-20 text-center border border-[#DDE4E0] dark:border-[#2A2A2A] rounded-xl bg-[#F4F6F5] dark:bg-[#181818]/50">
            <Bookmark className="w-10 h-10 text-[#FF7A00] mx-auto mb-3" />
            <h2 className="font-display text-lg font-semibold">{t('myList.empty')}</h2>
            <p className="mt-1 text-sm text-[#3A5448] dark:text-[#B3B3B3]">{t('myList.emptyHint')}</p>
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-5">
            {myList.map((item) => {
              const key = `${item.contentType}_${item.contentId}`;
              const isRemoving = removingKeys.has(key);
              const removeButton = (
                <button
                  type="button"
                  disabled={isRemoving}
                  onClick={(e) => {
                    e.stopPropagation();
                    void handleRemove(item);
                  }}
                  aria-label={`Remove ${item.title} from My List`}
                  className="group/remove mt-2.5 w-full inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-[#DDE4E0] dark:border-[#2A2A2A] bg-[#F4F6F5] dark:bg-[#181818] hover:bg-[#FF7A00] dark:hover:bg-[#FF7A00] hover:border-[#FF7A00] dark:hover:border-[#FF7A00] text-[11px] sm:text-xs font-semibold text-[#081F16] dark:text-white hover:text-white transition-colors disabled:opacity-50"
                >
                  <Trash2 className="w-3.5 h-3.5 text-[#FF7A00] group-hover/remove:text-white shrink-0 transition-colors" />
                  <span className="truncate">{isRemoving ? t('loading.app') : 'Remove from My List'}</span>
                </button>
              );

              return item.contentType === 'video' ? (
                <div key={item.id} className="col-span-2 sm:col-span-1 md:col-span-2 flex flex-col justify-between">
                  <LandscapeCard
                    title={item.title}
                    imageUrl={item.posterUrl}
                    duration={item.duration}
                    fallbackType="video"
                    meta={[item.category, String(item.releaseYear)]}
                    onOpen={() => onNavigate({ page: 'video-detail', id: item.contentId })}
                  />
                  {removeButton}
                </div>
              ) : (
                <div key={item.id} className="flex flex-col justify-between">
                  <PosterCard
                    type={item.contentType}
                    title={item.title}
                    imageUrl={item.posterUrl}
                    year={item.releaseYear}
                    category={item.category}
                    duration={item.duration}
                    contentRating={item.contentRating}
                    inList
                    onOpen={() =>
                      onNavigate(
                        item.contentType === 'movie'
                          ? { page: 'movie-detail', id: item.contentId }
                          : { page: 'series-detail', id: item.contentId }
                      )
                    }
                    onToggleList={(e) => {
                      e.stopPropagation();
                      void handleRemove(item);
                    }}
                  />
                  {removeButton}
                </div>
              );
            })}
          </div>
        )
      ) : watchHistory.length === 0 ? (
        <div className="py-20 text-center border border-[#DDE4E0] dark:border-[#2A2A2A] rounded-xl bg-[#F4F6F5] dark:bg-[#181818]/50">
          <History className="w-10 h-10 text-[#FF7A00] mx-auto mb-3" />
          <h2 className="font-display text-lg font-semibold">{t('myList.emptyHistory')}</h2>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
          {watchHistory.map((w) => (
            <LandscapeCard
              key={w.id}
              title={w.title}
              subtitle={w.subtitle}
              imageUrl={w.backdropUrl || w.posterUrl}
              progressSeconds={w.progressSeconds}
              durationSeconds={w.durationSeconds}
              fallbackType={w.contentType === 'episode' ? 'series' : w.contentType}
              meta={[w.completed ? 'Completed' : 'In progress']}
              onOpen={() => {
                if (w.contentType === 'movie') {
                  onNavigate({ page: 'movie-detail', id: w.contentId, autoplay: true });
                } else if (w.contentType === 'video') {
                  onNavigate({ page: 'video-detail', id: w.contentId, autoplay: true });
                } else if (w.seriesId) {
                  onNavigate({
                    page: 'series-detail',
                    id: w.seriesId,
                    seasonId: w.seasonId,
                    episodeId: w.contentId,
                    autoplay: true,
                  });
                }
              }}
            />
          ))}
        </div>
      )}

      <ConfirmDialog
        open={confirmClear}
        title={t('settings.clearHistory')}
        message="This will remove all watch progress and Continue Watching records from your account."
        onCancel={() => setConfirmClear(false)}
        onConfirm={async () => {
          if (user) {
            await clearUserWatchHistory(user.uid);
          }
          onRefreshHistory();
          setConfirmClear(false);
        }}
      />
    </div>
  );
};

// =============================================================================
// NOTIFICATIONS CENTER PAGE
// =============================================================================
const SwipeableNotificationRow: React.FC<{
  notification: NotificationItem;
  isRead: boolean;
  isSignedIn: boolean;
  typeLabel: string;
  dateLabel: string;
  readLabel: string;
  unreadLabel: string;
  onOpen: (n: NotificationItem) => void;
  onDelete: (n: NotificationItem) => Promise<boolean>;
  onRequireAuth: () => void;
}> = ({
  notification,
  isRead,
  isSignedIn,
  typeLabel,
  dateLabel,
  readLabel,
  unreadLabel,
  onOpen,
  onDelete,
  onRequireAuth,
}) => {
  const rowRef = useRef<HTMLDivElement | null>(null);
  const gestureRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    startTime: number;
    locked: 'none' | 'horizontal' | 'vertical';
    captured: boolean;
  } | null>(null);
  const didSwipeRef = useRef(false);
  const removeTimerRef = useRef<number | null>(null);

  const [offsetX, setOffsetX] = useState(0);
  const [isDragging, setIsDragging] = useState(false);
  const [dismissing, setDismissing] = useState(false);

  useEffect(() => {
    return () => {
      if (removeTimerRef.current) window.clearTimeout(removeTimerRef.current);
    };
  }, []);

  const rowWidth = rowRef.current?.offsetWidth || 320;
  const commitThreshold = Math.min(136, Math.max(88, Math.round(rowWidth * 0.28)));
  const pastThreshold = Math.abs(offsetX) >= commitThreshold;
  const showUnderlay = isDragging || offsetX !== 0 || dismissing;

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (dismissing) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    didSwipeRef.current = false;
    gestureRef.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      startTime: performance.now(),
      locked: 'none',
      captured: false,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const g = gestureRef.current;
    if (!g || g.pointerId !== e.pointerId || dismissing) return;
    const dx = e.clientX - g.startX;
    const dy = e.clientY - g.startY;

    if (g.locked === 'vertical') return;

    if (g.locked === 'none') {
      if (Math.abs(dy) > 10 && Math.abs(dy) > Math.abs(dx)) {
        g.locked = 'vertical';
        return;
      }
      if (Math.abs(dx) > 12 && Math.abs(dx) > Math.abs(dy) * 1.25) {
        g.locked = 'horizontal';
        didSwipeRef.current = true;
        setIsDragging(true);
        try {
          e.currentTarget.setPointerCapture(e.pointerId);
          g.captured = true;
        } catch {
          // Ignore environments where pointer capture is unavailable
        }
      } else {
        return;
      }
    }

    setOffsetX(dx);
  };

  const finishGesture = (e: React.PointerEvent<HTMLDivElement>, cancelled: boolean) => {
    const g = gestureRef.current;
    if (!g || g.pointerId !== e.pointerId) return;
    if (g.captured) {
      try {
        e.currentTarget.releasePointerCapture(e.pointerId);
      } catch {
        // Ignore
      }
    }
    gestureRef.current = null;

    if (g.locked !== 'horizontal') {
      setIsDragging(false);
      setOffsetX(0);
      return;
    }

    const dx = e.clientX - g.startX;
    const elapsed = Math.max(1, performance.now() - g.startTime);
    const velocity = Math.abs(dx) / elapsed;
    const isQuickFlick = velocity >= 0.55 && Math.abs(dx) >= 56;
    const shouldDelete = !cancelled && (Math.abs(dx) >= commitThreshold || isQuickFlick);

    setIsDragging(false);

    if (!shouldDelete) {
      setOffsetX(0);
      window.setTimeout(() => {
        didSwipeRef.current = false;
      }, 0);
      return;
    }

    if (!isSignedIn) {
      setOffsetX(0);
      window.setTimeout(() => {
        didSwipeRef.current = false;
      }, 0);
      onRequireAuth();
      return;
    }

    const direction = dx >= 0 ? 1 : -1;
    setDismissing(true);
    setOffsetX(direction * (rowWidth + 48));

    removeTimerRef.current = window.setTimeout(() => {
      void onDelete(notification).then((ok) => {
        if (!ok) {
          setDismissing(false);
          setOffsetX(0);
          didSwipeRef.current = false;
        }
      });
    }, 220);
  };

  return (
    <div
      ref={rowRef}
      style={{ touchAction: 'pan-y' }}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={(e) => finishGesture(e, false)}
      onPointerCancel={(e) => finishGesture(e, true)}
      className={`relative overflow-hidden select-none transition-[max-height,opacity] duration-200 ${
        dismissing ? 'max-h-0 opacity-0' : 'max-h-[420px] opacity-100'
      }`}
    >
      {showUnderlay && (
        <div
          dir="ltr"
          aria-hidden="true"
          className={`absolute inset-0 flex items-center text-white transition-colors duration-150 ${
            offsetX >= 0 ? 'justify-start pl-5' : 'justify-end pr-5'
          } ${pastThreshold || dismissing ? 'bg-[#E54800]' : 'bg-[#FF7A00]'}`}
        >
          <div
            className={`inline-flex items-center gap-2 font-semibold text-xs sm:text-sm transition-transform duration-150 ${
              pastThreshold || dismissing ? 'scale-105 opacity-100' : 'scale-95 opacity-90'
            }`}
          >
            <Trash2 className="w-4 h-4 shrink-0" />
            <span>{pastThreshold || dismissing ? 'Release to delete' : 'Delete'}</span>
          </div>
        </div>
      )}

      <div
        style={{
          transform: `translate3d(${offsetX}px, 0, 0)`,
          transition: isDragging
            ? 'none'
            : 'transform 220ms cubic-bezier(0.22, 1, 0.36, 1)',
        }}
        className="relative bg-[#FFFFFF] dark:bg-[#0B0B0B] will-change-transform flex items-stretch"
      >
        <button
          type="button"
          onClick={(e) => {
            if (didSwipeRef.current || dismissing) {
              e.preventDefault();
              return;
            }
            onOpen(notification);
          }}
          className={`flex-1 min-w-0 py-4 px-3 flex items-start gap-4 text-start transition-colors hover:bg-[#F4F6F5] dark:hover:bg-[#202020]/50 ${
            !isRead ? 'bg-[#FF7A00]/6' : ''
          }`}
        >
          {notification.imageUrl ? (
            <img
              src={notification.imageUrl}
              alt={notification.title}
              draggable={false}
              referrerPolicy="no-referrer"
              className="w-20 aspect-video rounded-lg object-cover shrink-0 bg-[#123D2A] dark:bg-[#181818]"
            />
          ) : (
            <span className="w-10 h-10 rounded-lg bg-[#FF7A00]/15 text-[#FF7A00] flex items-center justify-center shrink-0">
              <Bell className="w-5 h-5" />
            </span>
          )}
          <div className="flex-1 min-w-0">
            <p className="text-xs text-[#FF7A00] font-semibold">
              {typeLabel} · {dateLabel} ·{' '}
              <span className={isRead ? 'text-[#83A392] dark:text-[#B3B3B3] font-normal' : 'text-[#FF7A00]'}>
                {isRead ? readLabel : unreadLabel}
              </span>
            </p>
            <h2 className="mt-0.5 font-display text-base font-semibold">{notification.title}</h2>
            <p className="mt-1 text-sm text-[#3A5448] dark:text-[#B3B3B3]">{notification.message}</p>
          </div>
        </button>
        <div className={`flex items-center pe-2 shrink-0 ${!isRead ? 'bg-[#FF7A00]/6' : ''}`}>
          <button
            type="button"
            aria-label={`Delete ${notification.title}`}
            title="Delete notification"
            onClick={(e) => {
              e.stopPropagation();
              if (!isSignedIn) {
                onRequireAuth();
                return;
              }
              setDismissing(true);
              removeTimerRef.current = window.setTimeout(() => {
                void onDelete(notification).then((ok) => {
                  if (!ok) {
                    setDismissing(false);
                  }
                });
              }, 160);
            }}
            className="p-2 rounded-lg text-[#83A392] dark:text-[#B3B3B3] hover:text-red-600 dark:hover:text-red-400 hover:bg-red-500/10 transition-colors"
          >
            <Trash2 className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
};

export const NotificationsPage: React.FC<{
  notifications: NotificationItem[];
  readIds: Set<string>;
  onMarkedRead: (ids: string[]) => void;
  onDeleteNotification: (id: string) => Promise<boolean>;
  onRestoreNotification: (id: string) => Promise<boolean>;
  onClearAllNotifications: (ids: string[]) => Promise<boolean>;
  onOpenAuth: () => void;
  onNavigate: (route: AppRoute) => void;
}> = ({
  notifications,
  readIds,
  onMarkedRead,
  onDeleteNotification,
  onRestoreNotification,
  onClearAllNotifications,
  onOpenAuth,
  onNavigate,
}) => {
  const { isCloudSessionReady } = useAuth();
  const { t, formatDate } = useI18n();
  const [undoItem, setUndoItem] = useState<NotificationItem | null>(null);
  const [confirmClearAll, setConfirmClearAll] = useState(false);
  const [clearingAll, setClearingAll] = useState(false);
  const undoTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (undoTimerRef.current) window.clearTimeout(undoTimerRef.current);
    };
  }, []);

  const handleOpen = async (n: NotificationItem) => {
    if (isCloudSessionReady && !readIds.has(n.id)) {
      onMarkedRead([n.id]);
    }
    if (n.contentType === 'movie' && n.contentId) {
      onNavigate({ page: 'movie-detail', id: n.contentId });
    } else if (n.contentType === 'series' && n.contentId) {
      onNavigate({ page: 'series-detail', id: n.contentId });
    } else if (n.contentType === 'season' && (n.seriesId || n.contentId)) {
      onNavigate({
        page: 'series-detail',
        id: n.seriesId || n.contentId,
        seasonId: n.seasonId || n.contentId,
      });
    } else if (n.contentType === 'episode' && (n.seriesId || n.contentId)) {
      onNavigate({
        page: 'series-detail',
        id: n.seriesId || n.contentId,
        seasonId: n.seasonId,
        episodeId: n.contentId,
      });
    } else if (n.contentType === 'video' && n.contentId) {
      onNavigate({ page: 'video-detail', id: n.contentId });
    } else if (n.contentType === 'news' && n.contentId) {
      onNavigate({ page: 'news-detail', id: n.contentId });
    }
  };

  const handleMarkAll = () => {
    const unread = notifications.filter((n) => !readIds.has(n.id)).map((n) => n.id);
    if (unread.length === 0) return;
    if (!isCloudSessionReady) {
      onOpenAuth();
      return;
    }
    onMarkedRead(unread);
  };

  const handleSwipeDelete = async (n: NotificationItem): Promise<boolean> => {
    const ok = await onDeleteNotification(n.id);
    if (ok) {
      setUndoItem(n);
      if (undoTimerRef.current) window.clearTimeout(undoTimerRef.current);
      undoTimerRef.current = window.setTimeout(() => {
        setUndoItem(null);
      }, 5500);
    }
    return ok;
  };

  const handleUndo = async () => {
    if (!undoItem) return;
    const targetId = undoItem.id;
    setUndoItem(null);
    if (undoTimerRef.current) window.clearTimeout(undoTimerRef.current);
    await onRestoreNotification(targetId);
  };

  const handleConfirmClearAll = async () => {
    const ids = notifications.map((n) => n.id);
    setConfirmClearAll(false);
    if (ids.length === 0) return;
    setClearingAll(true);
    setUndoItem(null);
    try {
      await onClearAllNotifications(ids);
    } finally {
      setClearingAll(false);
    }
  };

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 py-8 sm:py-10 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#DDE4E0] dark:border-[#2A2A2A]/70 pb-5">
        <div className="flex items-center gap-2.5">
          <Bell className="w-6 h-6 text-[#FF7A00]" />
          <h1 className="font-display text-2xl sm:text-3xl font-bold">{t('notif.title')}</h1>
        </div>
        <div className="flex flex-wrap items-center gap-4">
          {notifications.some((n) => !readIds.has(n.id)) && (
            <button
              type="button"
              onClick={handleMarkAll}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#FF7A00] hover:underline"
            >
              <CheckCheck className="w-4 h-4" />
              {t('action.markAllRead')}
            </button>
          )}
          {notifications.length > 0 && isCloudSessionReady && (
            <button
              type="button"
              disabled={clearingAll}
              onClick={() => setConfirmClearAll(true)}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-red-600 dark:text-red-400 hover:underline disabled:opacity-50"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Clear all
            </button>
          )}
          <button
            type="button"
            onClick={() => onNavigate({ page: 'settings', tab: 'notifications' })}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#3A5448] dark:text-[#B3B3B3] hover:text-[#FF7A00]"
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            {t('settings.title')}
          </button>
        </div>
      </div>

      {undoItem && (
        <div
          role="status"
          aria-live="polite"
          className="rounded-xl border border-[#FF7A00]/45 bg-[#F4F6F5] dark:bg-[#181818] px-4 py-3 flex items-center justify-between gap-3 text-xs sm:text-sm"
        >
          <p className="text-[#081F16] dark:text-white truncate">
            Deleted <span className="font-semibold">&ldquo;{undoItem.title}&rdquo;</span>
          </p>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => void handleUndo()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#FF7A00] hover:bg-[#E56D00] text-white text-xs font-semibold transition-colors"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Undo
            </button>
            <button
              type="button"
              onClick={() => setUndoItem(null)}
              aria-label={t('action.close')}
              className="p-1 rounded-md text-[#3A5448] dark:text-[#B3B3B3] hover:text-[#081F16] dark:hover:text-white"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {notifications.length === 0 ? (
        <div className="py-20 text-center border border-[#DDE4E0] dark:border-[#2A2A2A] rounded-xl bg-[#F4F6F5] dark:bg-[#181818]/50">
          <Bell className="w-10 h-10 text-[#FF7A00] mx-auto mb-3" />
          <p className="text-sm text-[#3A5448] dark:text-[#B3B3B3]">{t('notif.empty')}</p>
        </div>
      ) : (
        <div className="divide-y divide-[#DDE4E0] dark:divide-[#2A2A2A]/70 border-y border-[#DDE4E0] dark:border-[#2A2A2A]/70">
          {notifications.map((n) => {
            const isRead = readIds.has(n.id);
            return (
              <SwipeableNotificationRow
                key={n.id}
                notification={n}
                isRead={isRead}
                isSignedIn={isCloudSessionReady}
                typeLabel={t(`notif.${n.type}` as Parameters<typeof t>[0])}
                dateLabel={formatDate(n.createdAt) || 'Today'}
                readLabel={t('notif.read')}
                unreadLabel={t('notif.unread')}
                onOpen={(item) => void handleOpen(item)}
                onDelete={handleSwipeDelete}
                onRequireAuth={onOpenAuth}
              />
            );
          })}
        </div>
      )}

      <ConfirmDialog
        open={confirmClearAll}
        title="Clear all notifications"
        message="This will clear all visible notifications from your account only. Other users will not be affected."
        confirmLabel="Clear all"
        onCancel={() => setConfirmClearAll(false)}
        onConfirm={() => void handleConfirmClearAll()}
      />
    </div>
  );
};

// =============================================================================
// VIP MEMBERSHIP READINESS PAGE (No simulated payments!)
// =============================================================================
export const VipPage: React.FC<{
  plans: VipPlan[];
  onOpenAuth: () => void;
}> = ({ plans, onOpenAuth }) => {
  const { user, profile } = useAuth();
  const { t, formatDate } = useI18n();
  const [cycle, setCycle] = useState<VipBillingCycle>('monthly');

  const displayPlans = useMemo(() => {
    if (plans.length === 0) return [];
    const base = [...plans];
    const hasWeekly = base.some((p) => p.billingCycle === 'weekly');
    if (!hasWeekly) {
      const referencePlan = base.find((p) => p.billingCycle === 'monthly') || base[0];
      base.unshift({
        id: 'vip_weekly_default',
        name: 'dFlix+ VIP Weekly',
        billingCycle: 'weekly',
        priceLabel: 'TBD via DTC',
        currency: referencePlan?.currency || 'DTC',
        features: referencePlan?.features?.length
          ? referencePlan.features
          : [
              'Early access to dFlix+ VIP original premieres',
              'Ad-free adaptive HD & 4K streaming where supported',
              'VIP member badge on profile and comments',
              'Synced watchlist & resume across all devices',
            ],
        paymentGatewayStatus: 'integration_ready',
        isActive: true,
        sortOrder: 0,
      });
    }
    const order: Record<VipBillingCycle, number> = { weekly: 0, monthly: 1, annual: 2 };
    return base.sort((a, b) => (order[a.billingCycle] ?? 9) - (order[b.billingCycle] ?? 9) || a.sortOrder - b.sortOrder);
  }, [plans]);

  const filtered = displayPlans.filter((p) => p.billingCycle === cycle);
  const shown = filtered.length > 0 ? filtered : displayPlans;

  const isActiveVip = isVipActiveForProfile(profile);
  const hasTier =
    profile?.vipStatus === 'weekly' || profile?.vipStatus === 'monthly' || profile?.vipStatus === 'annual';
  const isExpiredVip = profile?.vipStatus === 'expired' || (hasTier && !isActiveVip);

  const getCycleLabel = (c: VipBillingCycle) => {
    if (c === 'weekly') return t('vip.weekly');
    if (c === 'annual') return t('vip.annual');
    return t('vip.monthly');
  };

  const getDurationLabel = (c: VipBillingCycle) => {
    if (c === 'weekly') return t('vip.durationWeekly');
    if (c === 'annual') return t('vip.durationAnnual');
    return t('vip.durationMonthly');
  };

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-14 space-y-10">
      <div className="text-center max-w-2xl mx-auto space-y-3">
        <div className="inline-flex items-center justify-center w-12 h-12 rounded-xl bg-[#FF7A00]/15 text-[#FF7A00]">
          <Crown className="w-6 h-6" />
        </div>
        <h1 className="font-display text-3xl sm:text-5xl font-bold tracking-tight">{t('vip.title')}</h1>
        <p className="text-sm sm:text-base text-[#3A5448] dark:text-[#B3B3B3]">{t('vip.subtitle')}</p>
      </div>

      {/* Current Membership Status */}
      <div className="p-6 rounded-xl border border-[#DDE4E0] dark:border-[#2A2A2A] bg-[#F4F6F5] dark:bg-[#181818] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <p className="text-xs text-[#3A5448] dark:text-[#B3B3B3]">{t('vip.currentStatus')}</p>
          <p className="mt-1 font-display text-xl font-bold flex items-center gap-2">
            {isActiveVip && profile ? (
              <>
                <Crown className="w-5 h-5 text-[#FF7A00]" />
                {t('vip.statusActive')} ({getCycleLabel(profile.vipStatus as VipBillingCycle)})
              </>
            ) : isExpiredVip ? (
              t('vip.statusExpired')
            ) : (
              t('vip.statusNone')
            )}
          </p>
          {profile?.vipExpiresAt && (
            <p className="text-xs text-[#3A5448] dark:text-[#B3B3B3] mt-0.5 tabular-nums">
              {t('vip.expires')}: {formatDate(profile.vipExpiresAt)}
            </p>
          )}
        </div>
        {!user && (
          <button
            type="button"
            onClick={onOpenAuth}
            className="px-5 py-2.5 rounded-lg bg-[#FF7A00] hover:bg-[#E56D00] text-white text-sm font-semibold"
          >
            {t('nav.signIn')}
          </button>
        )}
      </div>

      {/* Weekly / Monthly / Annual Toggle */}
      <div className="flex justify-center">
        <div className="inline-flex p-1 rounded-lg bg-[#F4F6F5] dark:bg-[#181818] border border-[#DDE4E0] dark:border-[#2A2A2A]">
          {(['weekly', 'monthly', 'annual'] as const).map((opt) => (
            <button
              key={opt}
              type="button"
              onClick={() => setCycle(opt)}
              className={`px-4 sm:px-5 py-2 rounded-md text-xs font-semibold uppercase tracking-wide transition-colors ${
                cycle === opt ? 'bg-[#FF7A00] text-white' : 'text-[#3A5448] dark:text-[#B3B3B3]'
              }`}
            >
              {getCycleLabel(opt)}
            </button>
          ))}
        </div>
      </div>

      {shown.length === 0 ? (
        <div className="py-12 px-6 text-center border border-[#DDE4E0] dark:border-[#2A2A2A] bg-[#F4F6F5] dark:bg-[#181818] rounded-xl space-y-2">
          <div className="inline-flex items-center justify-center w-10 h-10 rounded-lg bg-[#FF7A00]/15 text-[#FF7A00] mx-auto">
            <Crown className="w-5 h-5" />
          </div>
          <h2 className="font-display text-lg font-bold text-[#081F16] dark:text-white">
            VIP Memberships Coming Soon
          </h2>
          <p className="text-sm text-[#3A5448] dark:text-[#B3B3B3] max-w-md mx-auto">
            VIP membership plans are currently unavailable. Please check back soon for updates.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {displayPlans.map((plan) => {
            const highlighted = plan.billingCycle === cycle;
            return (
              <div
                key={plan.id}
                onClick={() => setCycle(plan.billingCycle)}
                className={`rounded-xl p-7 border flex flex-col justify-between transition-colors cursor-pointer ${
                  highlighted
                    ? 'border-[#FF7A00] bg-[#FFFFFF] dark:bg-[#181818]'
                    : 'border-[#DDE4E0] dark:border-[#2A2A2A] bg-[#F4F6F5] dark:bg-[#0B0B0B]'
                }`}
              >
                <div>
                  <p className="text-xs font-semibold text-[#FF7A00]">
                    {getCycleLabel(plan.billingCycle)} — {getDurationLabel(plan.billingCycle)} · DTC Payments
                  </p>
                  <h2 className="mt-1 font-display text-2xl font-bold">{plan.name}</h2>
                  <p className="mt-3 font-mono text-2xl font-semibold tabular-nums">
                    {plan.priceLabel}
                  </p>
                  <ul className="mt-6 space-y-2.5 text-sm text-[#3A5448] dark:text-[#FFFFFF]">
                    {plan.features.map((feat, idx) => (
                      <li key={idx} className="flex items-start gap-2">
                        <Check className="w-4 h-4 text-[#FF7A00] shrink-0 mt-0.5" />
                        <span>{feat}</span>
                      </li>
                    ))}
                  </ul>
                </div>
                <button
                  type="button"
                  disabled
                  className="mt-8 w-full py-3 rounded-lg bg-[#123D2A]/40 dark:bg-[#2A2A2A]/60 text-[#3A5448] dark:text-[#B3B3B3] text-xs font-semibold cursor-not-allowed border border-[#DDE4E0] dark:border-[#2A2A2A]"
                >
                  {t('vip.comingSoonBtn')}
                </button>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

// =============================================================================
// COMPLETE SETTINGS PAGE
// =============================================================================
export const SettingsPage: React.FC<{
  initialTab?: string;
  onRefreshHistory: () => void;
  onNavigate: (route: AppRoute) => void;
  onOpenAuth: () => void;
  onNotify: (msg: string) => void;
}> = ({ initialTab = 'account', onRefreshHistory, onNavigate, onOpenAuth, onNotify }) => {
  const {
    user,
    profile,
    adminRole,
    canAccessAdminStudio,
    isCloudSessionReady,
    isDeltaEnv,
    deltaUser,
    cloudBridgeMode,
    effectiveNotificationsEnabled,
    effectiveEmailUpdatesEnabled,
    effectiveNotificationPreferences,
    logout,
    updateProfilePreferences,
  } = useAuth();
  const { theme, setTheme } = useTheme();
  const { t, language, languages, setLanguage } = useI18n();

  const [activeTab, setActiveTab] = useState(initialTab);
  const [displayName, setDisplayName] = useState(profile?.displayName || user?.displayName || '');
  const [username, setUsername] = useState(profile?.username || '');
  const [photoURL, setPhotoURL] = useState(profile?.photoURL || user?.photoURL || '');
  const [langSearch, setLangSearch] = useState('');
  const [saving, setSaving] = useState(false);
  const [confirmAction, setConfirmAction] = useState<'history' | 'searches' | null>(null);

  const filteredLanguages = useMemo(() => {
    const q = langSearch.trim().toLowerCase();
    if (!q) return languages;
    return languages.filter(
      (l) =>
        l.name.toLowerCase().includes(q) ||
        l.nativeName.toLowerCase().includes(q) ||
        l.regionGroup.toLowerCase().includes(q) ||
        l.code.toLowerCase().includes(q)
    );
  }, [langSearch, languages]);

  const handleThemeSelect = async (mode: 'dark' | 'light') => {
    setTheme(mode);
    if (user) {
      await updateProfilePreferences({ theme: mode }).catch(() => undefined);
    }
    onNotify(t('settings.saved'));
  };

  const handleLanguageSelect = async (code: string) => {
    setLanguage(code);
    if (user) {
      await updateProfilePreferences({ language: code }).catch(() => undefined);
    }
    onNotify(t('settings.saved'));
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setSaving(true);
    try {
      await updateProfilePreferences({ displayName, username, photoURL });
      onNotify(t('settings.saved'));
    } finally {
      setSaving(false);
    }
  };

  const tabs = [
    { id: 'account', label: t('settings.account'), icon: UserIcon },
    { id: 'appearance', label: t('settings.appearance'), icon: theme === 'dark' ? Moon : Sun },
    { id: 'language', label: t('settings.language'), icon: Globe },
    { id: 'notifications', label: t('settings.notifications'), icon: Bell },
    { id: 'privacy', label: t('settings.privacy'), icon: Lock },
    { id: 'about', label: t('settings.about'), icon: Info },
    { id: 'terms', label: t('settings.terms'), icon: FileText },
    { id: 'privacyPolicy', label: t('settings.privacyPolicy'), icon: Shield },
    { id: 'help', label: t('settings.help'), icon: HelpCircle },
  ];

  return (
    <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10">
      <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight mb-8">{t('settings.title')}</h1>

      <div className="grid grid-cols-1 lg:grid-cols-[260px_1fr] gap-8 items-start">
        <aside className="flex lg:flex-col gap-1 overflow-x-auto rail-scroll pb-2 lg:pb-0 border-b lg:border-b-0 lg:border-e border-[#DDE4E0] dark:border-[#2A2A2A]/70 lg:pe-5">
          {tabs.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`flex items-center gap-2.5 px-3.5 py-2.5 rounded-lg text-sm font-medium whitespace-nowrap shrink-0 text-start transition-colors ${
                  active
                    ? 'bg-[#FF7A00] text-white font-semibold'
                    : 'text-[#3A5448] dark:text-[#B3B3B3] hover:bg-[#F4F6F5] dark:hover:bg-[#202020]'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                {item.label}
              </button>
            );
          })}
          {canAccessAdminStudio && (
            <button
              type="button"
              onClick={() => onNavigate({ page: 'admin', section: 'overview' })}
              className="flex items-center gap-2.5 px-3.5 py-2.5 rounded-lg text-sm font-semibold text-[#FF7A00] hover:bg-[#FF7A00]/10 whitespace-nowrap shrink-0 text-start lg:mt-3 lg:border-t lg:border-[#DDE4E0] lg:dark:border-[#2A2A2A] lg:pt-4"
            >
              <Shield className="w-4 h-4 shrink-0" />
              {t('admin.title')}
            </button>
          )}
          {(user || deltaUser) && (
            <button
              type="button"
              onClick={() => void logout()}
              className="flex items-center gap-2.5 px-3.5 py-2.5 rounded-lg text-sm font-medium text-red-600 dark:text-red-400 hover:bg-red-500/10 whitespace-nowrap shrink-0 text-start"
            >
              <LogOut className="w-4 h-4 shrink-0" />
              {t('nav.signOut')}
            </button>
          )}
        </aside>

        <section className="min-w-0 max-w-3xl space-y-6">
          {activeTab === 'account' && (
            isDeltaEnv && deltaUser && !user ? (
              <div className="space-y-5 rounded-xl border border-[#DDE4E0] dark:border-[#2A2A2A] bg-[#FFFFFF] dark:bg-[#181818] p-6">
                <div className="flex items-center gap-4 pb-5 border-b border-[#DDE4E0] dark:border-[#2A2A2A]/70">
                  <AvatarImage
                    src={deltaUser.avatar}
                    alt={deltaUser.username}
                    fallbackText={deltaUser.username || deltaUser.did || 'D'}
                    className="w-16 h-16 rounded-full object-cover border-2 border-[#FF7A00] shrink-0"
                    fallbackClassName="w-16 h-16 rounded-full bg-[#123D2A] dark:bg-[#202020] text-white text-xl font-bold flex items-center justify-center border-2 border-[#FF7A00] shrink-0"
                  />
                  <div className="min-w-0">
                    <h2 className="font-display text-xl font-bold truncate">{deltaUser.username}</h2>
                    <p className="text-xs font-mono text-[#3A5448] dark:text-[#B3B3B3] truncate">
                      DID: {deltaUser.did}
                    </p>
                    <p className="text-xs text-green-600 dark:text-green-400 mt-0.5 font-semibold">
                      Verified Delta Account
                      {deltaUser.isSuperAdmin ? ' · Super Admin' : ''}
                    </p>
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                  <div className="p-3.5 rounded-lg border border-[#DDE4E0] dark:border-[#2A2A2A] bg-[#F4F6F5] dark:bg-[#111111]">
                    <p className="text-[#3A5448] dark:text-[#B3B3B3] font-medium">Delta Username</p>
                    <p className="mt-1 font-semibold text-sm">{deltaUser.username}</p>
                  </div>
                  <div className="p-3.5 rounded-lg border border-[#DDE4E0] dark:border-[#2A2A2A] bg-[#F4F6F5] dark:bg-[#111111]">
                    <p className="text-[#3A5448] dark:text-[#B3B3B3] font-medium">Authentication Source</p>
                    <p className="mt-1 font-semibold text-sm">Delta Mini App</p>
                  </div>
                  <div className="p-3.5 rounded-lg border border-[#DDE4E0] dark:border-[#2A2A2A] bg-[#F4F6F5] dark:bg-[#111111]">
                    <p className="text-[#3A5448] dark:text-[#B3B3B3] font-medium">Delta UID</p>
                    <p className="mt-1 font-mono text-sm">{deltaUser.uid || '—'}</p>
                  </div>
                  <div className="p-3.5 rounded-lg border border-[#DDE4E0] dark:border-[#2A2A2A] bg-[#F4F6F5] dark:bg-[#111111]">
                    <p className="text-[#3A5448] dark:text-[#B3B3B3] font-medium">Country</p>
                    <p className="mt-1 font-semibold text-sm">{deltaUser.cCode || '—'}</p>
                  </div>
                  {deltaUser.balance && (
                    <div className="p-3.5 rounded-lg border border-[#DDE4E0] dark:border-[#2A2A2A] bg-[#F4F6F5] dark:bg-[#111111]">
                      <p className="text-[#3A5448] dark:text-[#B3B3B3] font-medium">Delta Balance</p>
                      <p className="mt-1 font-mono text-sm">{deltaUser.balance}</p>
                    </div>
                  )}
                  <div className="p-3.5 rounded-lg border border-[#DDE4E0] dark:border-[#2A2A2A] bg-[#F4F6F5] dark:bg-[#111111]">
                    <p className="text-[#3A5448] dark:text-[#B3B3B3] font-medium">Interactions Session</p>
                    <p className="mt-1 font-semibold text-sm">
                      {cloudBridgeMode === 'firebase_custom_token' ? 'Firestore Verified' : 'Delta Cloud Active'}
                    </p>
                  </div>
                  {deltaUser.roles && deltaUser.roles.length > 0 && (
                    <div className="p-3.5 rounded-lg border border-[#DDE4E0] dark:border-[#2A2A2A] bg-[#F4F6F5] dark:bg-[#111111] sm:col-span-2">
                      <p className="text-[#3A5448] dark:text-[#B3B3B3] font-medium">Delta Roles</p>
                      <p className="mt-1 font-semibold text-sm capitalize">
                        {deltaUser.roles.join(', ')}
                      </p>
                    </div>
                  )}
                  <div className="p-3.5 rounded-lg border border-[#DDE4E0] dark:border-[#2A2A2A] bg-[#F4F6F5] dark:bg-[#111111] sm:col-span-2">
                    <p className="text-[#3A5448] dark:text-[#B3B3B3] font-medium">Verified DID</p>
                    <p className="mt-1 font-mono text-xs break-all">{deltaUser.did}</p>
                  </div>
                </div>
              </div>
            ) : user ? (
              <form onSubmit={(e) => void handleSaveProfile(e)} className="space-y-5">
                <div className="flex items-center gap-4 pb-5 border-b border-[#DDE4E0] dark:border-[#2A2A2A]/70">
                  {photoURL ? (
                    <img
                      src={photoURL}
                      alt={displayName}
                      referrerPolicy="no-referrer"
                      className="w-16 h-16 rounded-full object-cover border-2 border-[#FF7A00]"
                    />
                  ) : (
                    <span className="w-16 h-16 rounded-full bg-[#123D2A] dark:bg-[#202020] text-white text-xl font-bold flex items-center justify-center">
                      {(displayName || user.email || 'U').charAt(0).toUpperCase()}
                    </span>
                  )}
                  <div>
                    <h2 className="font-display text-xl font-bold">{profile?.displayName || user.displayName}</h2>
                    <p className="text-xs text-[#3A5448] dark:text-[#B3B3B3]">
                      {user.email}
                      {adminRole ? ` · ${adminRole.replace('_', ' ')}` : ''}
                    </p>
                    <p className="text-xs text-[#FF7A00] mt-0.5 font-medium">
                      {isVipActiveForProfile(profile) && profile
                        ? `VIP (${profile.vipStatus})`
                        : profile?.vipStatus === 'expired'
                          ? t('vip.statusExpired')
                          : t('vip.statusNone')}
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold mb-1.5">{t('settings.displayName')}</label>
                    <input
                      type="text"
                      value={displayName}
                      maxLength={100}
                      onChange={(e) => setDisplayName(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-lg border border-[#DDE4E0] dark:border-[#2A2A2A] bg-[#FFFFFF] dark:bg-[#181818] text-sm focus:border-[#FF7A00] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold mb-1.5">{t('settings.username')}</label>
                    <input
                      type="text"
                      value={username}
                      maxLength={60}
                      onChange={(e) => setUsername(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-lg border border-[#DDE4E0] dark:border-[#2A2A2A] bg-[#FFFFFF] dark:bg-[#181818] text-sm focus:border-[#FF7A00] focus:outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold mb-1.5">{t('settings.email')}</label>
                  <input
                    type="email"
                    disabled
                    value={user.email || ''}
                    className="w-full px-3.5 py-2.5 rounded-lg border border-[#DDE4E0] dark:border-[#2A2A2A] bg-[#F4F6F5] dark:bg-[#111111] text-sm opacity-75"
                  />
                </div>

                <MediaUploadField
                  label={t('settings.avatarUrl')}
                  value={photoURL}
                  onChange={setPhotoURL}
                  kind="image"
                  folder={`avatars/${user.uid}`}
                />

                <div className="flex items-center justify-between pt-2">
                  <button
                    type="button"
                    onClick={() => onNavigate({ page: 'vip' })}
                    className="text-xs font-semibold text-[#FF7A00] hover:underline inline-flex items-center gap-1"
                  >
                    <Crown className="w-3.5 h-3.5" />
                    {t('settings.vip')}
                  </button>
                  <button
                    type="submit"
                    disabled={saving}
                    className="px-6 py-2.5 rounded-lg bg-[#FF7A00] hover:bg-[#E56D00] disabled:opacity-60 text-white text-sm font-semibold transition-colors"
                  >
                    {saving ? t('action.saving') : t('action.save')}
                  </button>
                </div>
              </form>
            ) : (
              <div className="p-8 rounded-xl border border-[#DDE4E0] dark:border-[#2A2A2A] bg-[#F4F6F5] dark:bg-[#181818] text-center space-y-4">
                <BrandLogo variant="auth" />
                <h2 className="font-display text-xl font-bold">{t('auth.title')}</h2>
                <p className="text-sm text-[#3A5448] dark:text-[#B3B3B3]">{t('auth.subtitle')}</p>
                <button
                  type="button"
                  onClick={onOpenAuth}
                  className="px-6 py-2.5 rounded-lg bg-[#FF7A00] hover:bg-[#E56D00] text-white text-sm font-semibold"
                >
                  {t('nav.signIn')}
                </button>
              </div>
            )
          )}

          {activeTab === 'appearance' && (
            <div className="space-y-4">
              <h2 className="font-display text-xl font-bold">{t('settings.appearance')}</h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <button
                  type="button"
                  onClick={() => void handleThemeSelect('dark')}
                  className={`p-5 rounded-xl border text-start transition-colors ${
                    theme === 'dark'
                      ? 'border-[#FF7A00] bg-[#181818] text-white'
                      : 'border-[#DDE4E0] dark:border-[#2A2A2A] hover:border-[#FF7A00]'
                  }`}
                >
                  <div className="w-full h-20 rounded-lg bg-[#0B0B0B] border border-[#2A2A2A] p-3 mb-4 flex flex-col justify-between">
                    <div className="flex items-center gap-1.5">
                      <span className="h-2 w-8 rounded bg-[#FF7A00]" />
                      <span className="h-2 w-12 rounded bg-white/30" />
                    </div>
                    <div className="h-3 w-20 rounded bg-[#202020]" />
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="font-display font-semibold">{t('settings.themeDark')}</span>
                    {theme === 'dark' && <Check className="w-4 h-4 text-[#FF7A00]" />}
                  </div>
                  <p className={`mt-1 text-xs ${theme === 'dark' ? 'text-[#B3B3B3]' : 'text-[#3A5448] dark:text-[#B3B3B3]'}`}>
                    {t('settings.themeDarkDesc')}
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => void handleThemeSelect('light')}
                  className={`p-5 rounded-xl border text-start transition-colors ${
                    theme === 'light'
                      ? 'border-[#FF7A00] bg-[#F4F6F5] text-[#081F16]'
                      : 'border-[#DDE4E0] dark:border-[#2A2A2A] hover:border-[#FF7A00]'
                  }`}
                >
                  <div className="w-full h-20 rounded-lg bg-white border border-[#DDE4E0] p-3 mb-4 flex flex-col justify-between">
                    <div className="flex items-center gap-1.5">
                      <span className="h-2 w-8 rounded bg-[#FF7A00]" />
                      <span className="h-2 w-12 rounded bg-[#081F16]/25" />
                    </div>
                    <div className="h-3 w-20 rounded bg-[#E7ECE9]" />
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="font-display font-semibold">{t('settings.themeLight')}</span>
                    {theme === 'light' && <Check className="w-4 h-4 text-[#FF7A00]" />}
                  </div>
                  <p className="mt-1 text-xs text-[#3A5448] dark:text-[#B3B3B3]">
                    {t('settings.themeLightDesc')}
                  </p>
                </button>
              </div>
            </div>
          )}

          {activeTab === 'language' && (
            <div className="space-y-4">
              <div>
                <h2 className="font-display text-xl font-bold">{t('settings.selectLanguage')}</h2>
                <p className="mt-1 text-xs text-[#3A5448] dark:text-[#B3B3B3]">
                  {t('settings.rtlNotice')} · {languages.length} languages available.
                </p>
              </div>
              <input
                type="text"
                value={langSearch}
                onChange={(e) => setLangSearch(e.target.value)}
                placeholder="Filter languages (e.g. Arabic, Yoruba, Chinese, French)..."
                className="w-full px-3.5 py-2.5 rounded-lg border border-[#DDE4E0] dark:border-[#2A2A2A] bg-[#FFFFFF] dark:bg-[#181818] text-sm focus:border-[#FF7A00] focus:outline-none"
              />
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2.5">
                {filteredLanguages.map((lang) => {
                  const active = language === lang.code;
                  return (
                    <button
                      key={lang.code}
                      type="button"
                      onClick={() => void handleLanguageSelect(lang.code)}
                      className={`p-3 rounded-lg border text-start transition-colors flex items-center justify-between gap-2 ${
                        active
                          ? 'border-[#FF7A00] bg-[#FF7A00]/12'
                          : 'border-[#DDE4E0] dark:border-[#2A2A2A] hover:border-[#FF7A00]'
                      }`}
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-semibold truncate">{lang.nativeName}</p>
                        <p className="text-[11px] text-[#3A5448] dark:text-[#B3B3B3] truncate">
                          {lang.name}{lang.dir === 'rtl' ? ' · RTL' : ''}
                        </p>
                      </div>
                      {active && <Check className="w-4 h-4 text-[#FF7A00] shrink-0" />}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {activeTab === 'notifications' && (() => {
            const categoryPrefs = effectiveNotificationPreferences;
            const categoryControls: {
              key: keyof NotificationCategoryPreferences;
              label: string;
              desc: string;
            }[] = [
              { key: 'newMovies', label: t('settings.notifCatMovies'), desc: t('settings.notifCatMoviesDesc') },
              { key: 'newSeries', label: t('settings.notifCatSeries'), desc: t('settings.notifCatSeriesDesc') },
              { key: 'newSeasons', label: t('settings.notifCatSeasons'), desc: t('settings.notifCatSeasonsDesc') },
              { key: 'newEpisodes', label: t('settings.notifCatEpisodes'), desc: t('settings.notifCatEpisodesDesc') },
              { key: 'newVideos', label: t('settings.notifCatVideos'), desc: t('settings.notifCatVideosDesc') },
              { key: 'newNews', label: t('settings.notifCatNews'), desc: t('settings.notifCatNewsDesc') },
            ];
            const saveNotifPatch = (patch: Parameters<typeof updateProfilePreferences>[0]) => {
              void updateProfilePreferences(patch)
                .then(() => onNotify(t('settings.saved')))
                .catch((err) => onNotify(err instanceof Error ? err.message : t('error.generic')));
            };
            return (
              <div className="space-y-6">
                <h2 className="font-display text-xl font-bold">{t('settings.notifications')}</h2>

                <div className="divide-y divide-[#DDE4E0] dark:divide-[#2A2A2A] border-y border-[#DDE4E0] dark:border-[#2A2A2A]">
                  <label className="py-4 flex items-center justify-between gap-4 cursor-pointer">
                    <span className="text-sm font-medium">{t('settings.pushNotif')}</span>
                    <input
                      type="checkbox"
                      checked={effectiveNotificationsEnabled}
                      disabled={!isCloudSessionReady}
                      onChange={(e) => saveNotifPatch({ notificationsEnabled: e.target.checked })}
                      className="w-4 h-4 accent-[#FF7A00]"
                    />
                  </label>
                  <label className="py-4 flex items-center justify-between gap-4 cursor-pointer">
                    <span className="text-sm font-medium">{t('settings.emailUpdates')}</span>
                    <input
                      type="checkbox"
                      checked={effectiveEmailUpdatesEnabled}
                      disabled={!isCloudSessionReady}
                      onChange={(e) => saveNotifPatch({ emailUpdatesEnabled: e.target.checked })}
                      className="w-4 h-4 accent-[#FF7A00]"
                    />
                  </label>
                </div>

                <div className="space-y-3">
                  <div>
                    <h3 className="font-display text-base font-bold">{t('settings.notifCategoriesTitle')}</h3>
                    <p className="text-xs text-[#3A5448] dark:text-[#B3B3B3] mt-1">
                      {t('settings.notifCategoriesDesc')}
                    </p>
                  </div>

                  <div className="divide-y divide-[#DDE4E0] dark:divide-[#2A2A2A] border-y border-[#DDE4E0] dark:border-[#2A2A2A]">
                    {categoryControls.map((item) => {
                      const enabled = categoryPrefs[item.key];
                      const masterOff = !effectiveNotificationsEnabled;
                      return (
                        <div key={item.key} className="py-3.5 flex items-center justify-between gap-4">
                          <div className="min-w-0">
                            <p className={`text-sm font-medium ${masterOff ? 'opacity-60' : ''}`}>{item.label}</p>
                            <p className="text-xs text-[#3A5448] dark:text-[#B3B3B3] mt-0.5">{item.desc}</p>
                          </div>
                          <button
                            type="button"
                            role="switch"
                            aria-checked={enabled}
                            aria-label={item.label}
                            disabled={!isCloudSessionReady}
                            onClick={() =>
                              saveNotifPatch({
                                notificationPreferences: { [item.key]: !enabled },
                              })
                            }
                            className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors focus:outline-none focus:ring-2 focus:ring-[#FF7A00]/50 disabled:opacity-50 ${
                              enabled ? 'bg-[#FF7A00]' : 'bg-[#DDE4E0] dark:bg-[#2A2A2A]'
                            }`}
                          >
                            <span
                              className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform ${
                                enabled ? 'translate-x-6 rtl:-translate-x-6' : 'translate-x-1 rtl:-translate-x-1'
                              }`}
                            />
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {!isCloudSessionReady && (
                  <p className="text-xs text-[#83A392] dark:text-[#B3B3B3]">{t('detail.signInToInteract')}</p>
                )}
              </div>
            );
          })()}

          {activeTab === 'privacy' && (
            <div className="space-y-5">
              <h2 className="font-display text-xl font-bold">{t('settings.privacy')}</h2>
              <label className="py-4 border-y border-[#DDE4E0] dark:border-[#2A2A2A] flex items-center justify-between gap-4 cursor-pointer">
                <span className="text-sm font-medium">{t('settings.showHistory')}</span>
                <input
                  type="checkbox"
                  checked={profile?.privacyShowHistory ?? true}
                  disabled={!user}
                  onChange={(e) => {
                    void updateProfilePreferences({ privacyShowHistory: e.target.checked });
                    onNotify(t('settings.saved'));
                  }}
                  className="w-4 h-4 accent-[#FF7A00]"
                />
              </label>
              {user && (
                <div className="flex flex-wrap gap-3">
                  <button
                    type="button"
                    onClick={() => setConfirmAction('history')}
                    className="px-4 py-2.5 rounded-lg border border-red-500/40 text-red-600 dark:text-red-400 text-xs font-semibold hover:bg-red-500/10"
                  >
                    {t('settings.clearHistory')}
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmAction('searches')}
                    className="px-4 py-2.5 rounded-lg border border-red-500/40 text-red-600 dark:text-red-400 text-xs font-semibold hover:bg-red-500/10"
                  >
                    {t('settings.clearSearches')}
                  </button>
                </div>
              )}
            </div>
          )}

          {activeTab === 'about' && (
            <div className="space-y-6 max-w-3xl">
              <div className="space-y-3">
                <BrandLogo variant="header" />
                <div className="pt-2">
                  <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#081F16] dark:text-white tracking-tight">
                    About dFlix+
                  </h2>
                  <p className="mt-1 text-base font-semibold text-[#FF7A00]">
                    Entertainment Without Limits.
                  </p>
                </div>
              </div>

              <div className="space-y-3.5 text-sm sm:text-[15px] text-[#3A5448] dark:text-[#B3B3B3] leading-relaxed">
                <p>
                  dFlix+ is a modern digital entertainment platform designed to bring movies, TV series, videos, and the latest news together in one convenient place.
                </p>
                <p>
                  Our mission is to provide users with an enjoyable, accessible, and seamless entertainment experience through a modern platform built for audiences around the world.
                </p>
                <p>
                  With dFlix+, you can explore movies, discover exciting TV series, watch videos, and stay informed with the latest news — all through one easy-to-use application.
                </p>
              </div>

              <div className="border-t border-[#DDE4E0] dark:border-[#2A2A2A] pt-5 space-y-3">
                <h3 className="font-display text-base sm:text-lg font-bold text-[#081F16] dark:text-white">
                  What You Can Enjoy
                </h3>
                <ul className="space-y-2.5 text-sm sm:text-[15px] text-[#3A5448] dark:text-[#B3B3B3] leading-relaxed">
                  <li className="flex items-start gap-2.5">
                    <span className="mt-2 w-1.5 h-1.5 rounded-full bg-[#FF7A00] shrink-0" />
                    <span>
                      <strong className="font-semibold text-[#081F16] dark:text-white">Movies:</strong> Discover and enjoy a wide selection of movies across different genres.
                    </span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <span className="mt-2 w-1.5 h-1.5 rounded-full bg-[#FF7A00] shrink-0" />
                    <span>
                      <strong className="font-semibold text-[#081F16] dark:text-white">TV Series:</strong> Explore exciting series, seasons, and episodes.
                    </span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <span className="mt-2 w-1.5 h-1.5 rounded-full bg-[#FF7A00] shrink-0" />
                    <span>
                      <strong className="font-semibold text-[#081F16] dark:text-white">Videos:</strong> Discover diverse video content and entertainment.
                    </span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <span className="mt-2 w-1.5 h-1.5 rounded-full bg-[#FF7A00] shrink-0" />
                    <span>
                      <strong className="font-semibold text-[#081F16] dark:text-white">News:</strong> Stay updated with the latest news, stories, and articles.
                    </span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <span className="mt-2 w-1.5 h-1.5 rounded-full bg-[#FF7A00] shrink-0" />
                    <span>
                      <strong className="font-semibold text-[#081F16] dark:text-white">Personalized Experience:</strong> Create your own watchlist and enjoy a convenient viewing experience.
                    </span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <span className="mt-2 w-1.5 h-1.5 rounded-full bg-[#FF7A00] shrink-0" />
                    <span>
                      <strong className="font-semibold text-[#081F16] dark:text-white">Multilingual Experience:</strong> Access the platform in multiple languages.
                    </span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <span className="mt-2 w-1.5 h-1.5 rounded-full bg-[#FF7A00] shrink-0" />
                    <span>
                      <strong className="font-semibold text-[#081F16] dark:text-white">DTC Payments:</strong> Enjoy convenient digital payments through DTC for supported premium services and subscriptions.
                    </span>
                  </li>
                </ul>
              </div>

              <div className="border-t border-[#DDE4E0] dark:border-[#2A2A2A] pt-5 space-y-2">
                <h3 className="font-display text-base sm:text-lg font-bold text-[#081F16] dark:text-white">
                  DTC Payment Integration
                </h3>
                <p className="text-sm sm:text-[15px] text-[#3A5448] dark:text-[#B3B3B3] leading-relaxed">
                  dFlix+ embraces digital payments through DTC, providing a convenient payment experience for eligible premium services. Our goal is to make accessing digital entertainment easier through an integrated digital payment ecosystem.
                </p>
              </div>

              <div className="border-t border-[#DDE4E0] dark:border-[#2A2A2A] pt-5 space-y-2">
                <h3 className="font-display text-base sm:text-lg font-bold text-[#081F16] dark:text-white">
                  Our Vision
                </h3>
                <p className="text-sm sm:text-[15px] text-[#3A5448] dark:text-[#B3B3B3] leading-relaxed">
                  To build a global digital entertainment destination that connects people through movies, series, videos, and information while embracing modern digital payment technology.
                </p>
              </div>

              <div className="border-t border-[#DDE4E0] dark:border-[#2A2A2A] pt-5 space-y-2">
                <h3 className="font-display text-base sm:text-lg font-bold text-[#081F16] dark:text-white">
                  Our Commitment
                </h3>
                <p className="text-sm sm:text-[15px] text-[#3A5448] dark:text-[#B3B3B3] leading-relaxed">
                  We are committed to providing a user-friendly experience, continuous improvements, secure payment experiences, and a platform that makes discovering entertainment easier and more enjoyable.
                </p>
              </div>

              <div className="border-t border-[#DDE4E0] dark:border-[#2A2A2A] pt-5 space-y-1.5">
                <p className="font-display text-sm sm:text-base font-bold text-[#081F16] dark:text-white">
                  dFlix+ - Movies, Series, Videos &amp; News. All in One Place.
                </p>
                <p className="text-sm font-medium text-[#FF7A00]">
                  Thank you for being part of dFlix+!
                </p>
              </div>
            </div>
          )}

          {activeTab === 'terms' && (
            <div className="space-y-6 max-w-3xl text-sm sm:text-[15px] text-[#3A5448] dark:text-[#B3B3B3] leading-relaxed">
              <div className="space-y-3">
                <BrandLogo variant="header" />
                <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#081F16] dark:text-white tracking-tight pt-2">
                  dFlix+ TERMS &amp; CONDITIONS
                </h2>
              </div>

              <div className="border-t border-[#DDE4E0] dark:border-[#2A2A2A] pt-5 space-y-3">
                <h3 className="font-display text-base sm:text-lg font-bold text-[#081F16] dark:text-white">
                  1. INTRODUCTION
                </h3>
                <p>Welcome to dFlix+.</p>
                <p>
                  These Terms &amp; Conditions govern your access to and use of the dFlix+ application, platform, website, and related services.
                </p>
                <p>
                  dFlix+ is a digital entertainment platform that provides access to Movies, TV Series, Videos, News, and other digital content.
                </p>
                <p>
                  By accessing or using dFlix+, you acknowledge that you have read, understood, and agreed to these Terms &amp; Conditions.
                </p>
                <p>
                  If you do not agree with these Terms, please discontinue using the platform.
                </p>
              </div>

              <div className="border-t border-[#DDE4E0] dark:border-[#2A2A2A] pt-5 space-y-3">
                <h3 className="font-display text-base sm:text-lg font-bold text-[#081F16] dark:text-white">
                  2. ELIGIBILITY
                </h3>
                <p>By using dFlix+, you confirm that:</p>
                <ul className="space-y-2">
                  {[
                    'You are legally permitted to use the platform in your country or region.',
                    'You have a valid Delta Account where authentication is required.',
                    'You will use the platform responsibly.',
                    'You will comply with these Terms & Conditions.',
                  ].map((item) => (
                    <li key={item} className="flex items-start gap-2.5">
                      <span className="mt-2 w-1.5 h-1.5 rounded-full bg-[#FF7A00] shrink-0" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
                <p>
                  Users below the age of 18 must have appropriate parental or guardian permission where required.
                </p>
              </div>

              <div className="border-t border-[#DDE4E0] dark:border-[#2A2A2A] pt-5 space-y-3">
                <h3 className="font-display text-base sm:text-lg font-bold text-[#081F16] dark:text-white">
                  3. DELTA ACCOUNT AUTHENTICATION
                </h3>
                <p>
                  dFlix+ uses Delta Account Authentication to identify and authenticate users.
                </p>
                <p>
                  Users access dFlix+ using their existing Delta Account. There is no separate dFlix+ account registration process.
                </p>
                <p>By authenticating through Delta, users acknowledge that:</p>
                <ul className="space-y-2">
                  {[
                    'Authentication is handled through the Delta ecosystem.',
                    'Users are responsible for maintaining the security of their Delta Accounts.',
                    "Users must not impersonate other individuals or misuse another person's account.",
                    'Access to certain dFlix+ features may depend on successful Delta authentication.',
                    'Users must comply with applicable Delta platform requirements.',
                  ].map((item) => (
                    <li key={item} className="flex items-start gap-2.5">
                      <span className="mt-2 w-1.5 h-1.5 rounded-full bg-[#FF7A00] shrink-0" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
                <p>
                  dFlix+ may restrict access where unauthorized access, fraudulent activity, or misuse is detected.
                </p>
              </div>

              <div className="border-t border-[#DDE4E0] dark:border-[#2A2A2A] pt-5 space-y-3">
                <h3 className="font-display text-base sm:text-lg font-bold text-[#081F16] dark:text-white">
                  4. PLATFORM CONTENT
                </h3>
                <p>dFlix+ provides different categories of digital content, including:</p>
                <ul className="space-y-2">
                  {[
                    'Movies.',
                    'TV Series.',
                    'Seasons and Episodes.',
                    'Videos.',
                    'News and Articles.',
                    'Other entertainment and informational content.',
                  ].map((item) => (
                    <li key={item} className="flex items-start gap-2.5">
                      <span className="mt-2 w-1.5 h-1.5 rounded-full bg-[#FF7A00] shrink-0" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
                <p>
                  Content availability may change from time to time due to licensing, technical requirements, editorial decisions, or other operational reasons.
                </p>
                <p>
                  dFlix+ does not guarantee that all content will always be available in every country or region.
                </p>
              </div>

              <div className="border-t border-[#DDE4E0] dark:border-[#2A2A2A] pt-5 space-y-3">
                <h3 className="font-display text-base sm:text-lg font-bold text-[#081F16] dark:text-white">
                  5. INTELLECTUAL PROPERTY RIGHTS
                </h3>
                <p>
                  All platform branding, logos, designs, software, interface elements, and original materials associated with dFlix+ are protected by applicable intellectual property laws.
                </p>
                <p>Users may not:</p>
                <ul className="space-y-2">
                  {[
                    'Copy or reproduce platform materials without authorization.',
                    'Redistribute copyrighted content without permission.',
                    'Modify, reverse-engineer, or exploit the application unlawfully.',
                    'Use dFlix+ branding without appropriate authorization.',
                    'Reproduce, distribute, or commercially exploit platform content without the necessary permission.',
                  ].map((item) => (
                    <li key={item} className="flex items-start gap-2.5">
                      <span className="mt-2 w-1.5 h-1.5 rounded-full bg-[#FF7A00] shrink-0" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
                <p>
                  Movies, videos, images, music, and other third-party materials remain the property of their respective copyright owners or licensors.
                </p>
                <p>
                  Nothing in these Terms transfers ownership of third-party intellectual property to dFlix+ or its users.
                </p>
              </div>

              <div className="border-t border-[#DDE4E0] dark:border-[#2A2A2A] pt-5 space-y-3">
                <h3 className="font-display text-base sm:text-lg font-bold text-[#081F16] dark:text-white">
                  6. ACCEPTABLE USE AND COMMUNITY GUIDELINES
                </h3>
                <p>Users agree to use dFlix+ responsibly, respectfully, and lawfully.</p>
                <p>Users must not:</p>
                <ul className="space-y-2">
                  {[
                    'Attempt unauthorized access to platform systems.',
                    "Interfere with the platform's normal operation.",
                    'Exploit bugs or security vulnerabilities.',
                    'Distribute illegal or unauthorized content.',
                    'Use automated systems to abuse platform services.',
                    'Engage in fraudulent activities.',
                    'Violate the rights, privacy, or dignity of other users or content owners.',
                    'Post comments containing abusive, vulgar, offensive, threatening, hateful, or discriminatory language.',
                    'Harass, bully, insult, intimidate, or deliberately humiliate other users.',
                    'Post comments intended to provoke conflict, spread hate, or create a hostile environment.',
                  ].map((item) => (
                    <li key={item} className="flex items-start gap-2.5">
                      <span className="mt-2 w-1.5 h-1.5 rounded-full bg-[#FF7A00] shrink-0" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>

                <h4 className="font-display text-sm sm:text-base font-semibold text-[#081F16] dark:text-white pt-2">
                  Commenting and User Interaction
                </h4>
                <p>
                  When commenting on movies, series, videos, news, or replying to other users, users must:
                </p>
                <ul className="space-y-2">
                  {[
                    'Use polite, respectful, friendly, and appropriate language.',
                    "Respect other users' opinions, even when they disagree.",
                    'Avoid insults, profanity, personal attacks, threats, and abusive expressions.',
                    'Contribute positively to discussions and maintain a welcoming environment for everyone.',
                  ].map((item) => (
                    <li key={item} className="flex items-start gap-2.5">
                      <span className="mt-2 w-1.5 h-1.5 rounded-full bg-[#FF7A00] shrink-0" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
                <p>
                  dFlix+ does not permit foul language or disrespectful communication within its comment and discussion sections.
                </p>
                <p>
                  dFlix+ reserves the right to remove inappropriate comments, restrict commenting privileges, or suspend a user&apos;s access where these guidelines are violated.
                </p>
              </div>

              <div className="border-t border-[#DDE4E0] dark:border-[#2A2A2A] pt-5 space-y-3">
                <h3 className="font-display text-base sm:text-lg font-bold text-[#081F16] dark:text-white">
                  7. VIP SERVICES AND SUBSCRIPTIONS
                </h3>
                <p>
                  dFlix+ may offer optional premium services, VIP memberships, or subscription-based features.
                </p>
                <p>
                  Depending on the available subscription plan, premium benefits may include additional platform features or enhanced entertainment access.
                </p>
                <p>
                  Users must review the applicable subscription details, pricing, duration, and benefits before completing a purchase.
                </p>
                <p>
                  Subscription availability, benefits, and pricing may change with appropriate notice.
                </p>
              </div>

              <div className="border-t border-[#DDE4E0] dark:border-[#2A2A2A] pt-5 space-y-3">
                <h3 className="font-display text-base sm:text-lg font-bold text-[#081F16] dark:text-white">
                  8. DTC DIGITAL PAYMENTS
                </h3>
                <p>
                  dFlix+ supports digital payment integration through DTC for eligible services and premium subscriptions.
                </p>
                <p>By using DTC payment functionality, users acknowledge that:</p>
                <ul className="space-y-2">
                  {[
                    'Payments must be made through supported payment mechanisms.',
                    'Users are responsible for verifying transaction details before confirming payments.',
                    'Premium access is granted only after successful payment verification.',
                    'Payment processing may depend on the availability and operation of the DTC payment infrastructure.',
                    'Payment-related issues may require verification through the relevant payment system.',
                  ].map((item) => (
                    <li key={item} className="flex items-start gap-2.5">
                      <span className="mt-2 w-1.5 h-1.5 rounded-full bg-[#FF7A00] shrink-0" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
                <p>
                  dFlix+ will not intentionally treat an unverified or unsuccessful transaction as a completed payment.
                </p>
                <p>
                  Any applicable payment fees, subscription terms, and refund conditions will be communicated before or during the relevant transaction.
                </p>
              </div>

              <div className="border-t border-[#DDE4E0] dark:border-[#2A2A2A] pt-5 space-y-3">
                <h3 className="font-display text-base sm:text-lg font-bold text-[#081F16] dark:text-white">
                  9. REFUNDS AND CANCELLATIONS
                </h3>
                <p>
                  Refund eligibility depends on the nature of the purchase and applicable payment rules.
                </p>
                <p>
                  Where refunds are available, users may contact dFlix+ Support with their transaction details.
                </p>
                <p>
                  Refund requests involving failed, duplicate, or incorrectly processed transactions will be reviewed appropriately.
                </p>
              </div>

              <div className="border-t border-[#DDE4E0] dark:border-[#2A2A2A] pt-5 space-y-3">
                <h3 className="font-display text-base sm:text-lg font-bold text-[#081F16] dark:text-white">
                  10. NEWS AND THIRD-PARTY CONTENT
                </h3>
                <p>
                  dFlix+ may display news, articles, images, videos, links, and other materials originating from third-party sources.
                </p>
                <p>
                  Such materials may be subject to separate copyright, licensing, and usage conditions.
                </p>
                <p>
                  dFlix+ does not necessarily endorse every opinion or statement expressed in third-party content.
                </p>
                <p>
                  Users should independently evaluate external information where appropriate.
                </p>
              </div>

              <div className="border-t border-[#DDE4E0] dark:border-[#2A2A2A] pt-5 space-y-3">
                <h3 className="font-display text-base sm:text-lg font-bold text-[#081F16] dark:text-white">
                  11. SERVICE AVAILABILITY
                </h3>
                <p>We aim to maintain a reliable and accessible platform.</p>
                <p>However, uninterrupted service cannot be guaranteed.</p>
                <p>Access may occasionally be affected by:</p>
                <ul className="space-y-2">
                  {[
                    'Scheduled maintenance.',
                    'Technical issues.',
                    'Internet connectivity.',
                    'Third-party service interruptions.',
                    'Security updates.',
                    'Circumstances beyond our reasonable control.',
                  ].map((item) => (
                    <li key={item} className="flex items-start gap-2.5">
                      <span className="mt-2 w-1.5 h-1.5 rounded-full bg-[#FF7A00] shrink-0" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
                <p>
                  dFlix+ may update, improve, suspend, or discontinue certain features where reasonably necessary.
                </p>
              </div>

              <div className="border-t border-[#DDE4E0] dark:border-[#2A2A2A] pt-5 space-y-3">
                <h3 className="font-display text-base sm:text-lg font-bold text-[#081F16] dark:text-white">
                  12. PRIVACY AND DATA PROTECTION
                </h3>
                <p>Your privacy matters to us.</p>
                <p>Information collected through dFlix+ may be used to:</p>
                <ul className="space-y-2">
                  {[
                    'Operate and maintain the platform.',
                    'Identify authenticated users through the Delta ecosystem.',
                    'Provide requested services.',
                    'Improve application performance.',
                    'Personalize user experiences.',
                    'Process and verify eligible transactions.',
                    'Protect the platform against fraud and abuse.',
                  ].map((item) => (
                    <li key={item} className="flex items-start gap-2.5">
                      <span className="mt-2 w-1.5 h-1.5 rounded-full bg-[#FF7A00] shrink-0" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
                <p>
                  Personal information will be handled in accordance with our Privacy Policy and applicable data protection requirements.
                </p>
                <p>
                  Please review our Privacy Policy to understand how your information is collected, used, stored, and protected.
                </p>
              </div>

              <div className="border-t border-[#DDE4E0] dark:border-[#2A2A2A] pt-5 space-y-3">
                <h3 className="font-display text-base sm:text-lg font-bold text-[#081F16] dark:text-white">
                  13. ACCESS RESTRICTION AND TERMINATION
                </h3>
                <p>dFlix+ may restrict or terminate access where necessary if a user:</p>
                <ul className="space-y-2">
                  {[
                    'Violates these Terms.',
                    'Engages in fraudulent activities.',
                    'Attempts to compromise platform security.',
                    'Misuses platform services.',
                    'Repeatedly posts abusive or inappropriate comments.',
                    'Violates applicable requirements.',
                  ].map((item) => (
                    <li key={item} className="flex items-start gap-2.5">
                      <span className="mt-2 w-1.5 h-1.5 rounded-full bg-[#FF7A00] shrink-0" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
                <p>Users may discontinue using dFlix+ at any time.</p>
                <p>
                  Access to dFlix+ may also be affected by changes to Delta authentication availability or account eligibility.
                </p>
              </div>

              <div className="border-t border-[#DDE4E0] dark:border-[#2A2A2A] pt-5 space-y-3">
                <h3 className="font-display text-base sm:text-lg font-bold text-[#081F16] dark:text-white">
                  14. DISCLAIMER
                </h3>
                <p>dFlix+ is provided on an available-service basis.</p>
                <p>
                  We do not guarantee that the platform will always be error-free, uninterrupted, or compatible with every device or network environment.
                </p>
                <p>
                  We are not responsible for interruptions caused by external services or circumstances beyond our reasonable control.
                </p>
              </div>

              <div className="border-t border-[#DDE4E0] dark:border-[#2A2A2A] pt-5 space-y-3">
                <h3 className="font-display text-base sm:text-lg font-bold text-[#081F16] dark:text-white">
                  15. LIMITATION OF LIABILITY
                </h3>
                <p>
                  To the extent permitted by applicable law, dFlix+ shall not be liable for indirect or consequential losses resulting from the use or inability to use the platform.
                </p>
                <p>
                  This limitation does not apply where liability cannot legally be excluded.
                </p>
              </div>

              <div className="border-t border-[#DDE4E0] dark:border-[#2A2A2A] pt-5 space-y-3">
                <h3 className="font-display text-base sm:text-lg font-bold text-[#081F16] dark:text-white">
                  16. CHANGES TO THESE TERMS
                </h3>
                <p>dFlix+ may update these Terms &amp; Conditions from time to time to reflect:</p>
                <ul className="space-y-2">
                  {[
                    'New platform features.',
                    'Changes in services.',
                    'Security improvements.',
                    'Changes to payment integrations.',
                    'Updates to platform requirements.',
                  ].map((item) => (
                    <li key={item} className="flex items-start gap-2.5">
                      <span className="mt-2 w-1.5 h-1.5 rounded-full bg-[#FF7A00] shrink-0" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
                <p>
                  Updated Terms will be published within the application or through other appropriate communication channels.
                </p>
              </div>

              <div className="border-t border-[#DDE4E0] dark:border-[#2A2A2A] pt-5 space-y-3">
                <h3 className="font-display text-base sm:text-lg font-bold text-[#081F16] dark:text-white">
                  17. CONTACT AND SUPPORT
                </h3>
                <p>
                  If you have questions, concerns, or requests regarding these Terms &amp; Conditions, please contact the dFlix+ support team through the official support channels provided within the application.
                </p>
                <p>
                  We welcome your feedback and are committed to improving your experience.
                </p>
              </div>

              <div className="border-t border-[#DDE4E0] dark:border-[#2A2A2A] pt-6 space-y-1.5">
                <p className="font-display text-sm sm:text-base font-bold text-[#081F16] dark:text-white">
                  dFlix+ — Entertainment Without Limits.
                </p>
                <p className="text-sm text-[#3A5448] dark:text-[#B3B3B3]">
                  Movies, Series, Videos &amp; News. All in One Place.
                </p>
                <p className="text-sm font-medium text-[#FF7A00]">
                  Thank you for choosing dFlix+!
                </p>
              </div>
            </div>
          )}

          {activeTab === 'privacyPolicy' && (
            <div className="space-y-6 max-w-3xl text-sm sm:text-[15px] text-[#3A5448] dark:text-[#B3B3B3] leading-relaxed">
              <div className="space-y-3">
                <BrandLogo variant="header" />
                <div className="pt-2">
                  <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#081F16] dark:text-white tracking-tight">
                    dFlix+ PRIVACY POLICY
                  </h2>
                  <p className="mt-1 text-xs sm:text-sm font-medium text-[#FF7A00]">
                    Last Updated: December 9, 2026
                  </p>
                </div>
              </div>

              <div className="border-t border-[#DDE4E0] dark:border-[#2A2A2A] pt-5 space-y-3">
                <h3 className="font-display text-base sm:text-lg font-bold text-[#081F16] dark:text-white">
                  1. INTRODUCTION
                </h3>
                <p>Welcome to dFlix+.</p>
                <p>
                  Your privacy is important to us. This Privacy Policy explains how dFlix+ collects, uses, processes, stores, and protects information when you access or use our application, platform, website, and related services.
                </p>
                <p>
                  dFlix+ is a digital entertainment platform offering Movies, TV Series, Seasons, Episodes, Videos, News, and other digital content.
                </p>
                <p>
                  By accessing or using dFlix+, you acknowledge that you have read and understood this Privacy Policy.
                </p>
              </div>

              <div className="border-t border-[#DDE4E0] dark:border-[#2A2A2A] pt-5 space-y-3">
                <h3 className="font-display text-base sm:text-lg font-bold text-[#081F16] dark:text-white">
                  2. ACCOUNT AUTHENTICATION THROUGH DELTA
                </h3>
                <p>
                  dFlix+ uses Delta Account Authentication to identify and authenticate users.
                </p>
                <p>
                  Users access dFlix+ using their existing Delta Account. There is no separate dFlix+ account registration process.
                </p>
                <p>
                  When you authenticate through Delta, dFlix+ may receive or process information made available through the Delta authentication system, such as:
                </p>
                <ul className="space-y-2">
                  {[
                    'Delta user identifier.',
                    'Display name or username.',
                    'Profile information made available through authentication.',
                    'Authentication status and related technical information.',
                  ].map((item) => (
                    <li key={item} className="flex items-start gap-2.5">
                      <span className="mt-2 w-1.5 h-1.5 rounded-full bg-[#FF7A00] shrink-0" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
                <p>
                  We use this information to identify authenticated users, provide access to platform features, and maintain a consistent user experience.
                </p>
                <p>
                  Your use of Delta authentication may also be subject to Delta&apos;s own privacy policies and terms.
                </p>
              </div>

              <div className="border-t border-[#DDE4E0] dark:border-[#2A2A2A] pt-5 space-y-4">
                <h3 className="font-display text-base sm:text-lg font-bold text-[#081F16] dark:text-white">
                  3. INFORMATION WE MAY COLLECT
                </h3>
                <p>
                  Depending on how you use dFlix+, we may collect or process the following categories of information:
                </p>

                <div className="space-y-2">
                  <h4 className="font-display text-sm sm:text-base font-semibold text-[#081F16] dark:text-white">
                    A. Authentication Information
                  </h4>
                  <p>
                    Information provided through Delta Account Authentication, including your Delta user identifier, username, and other permitted profile details.
                  </p>
                </div>

                <div className="space-y-2.5">
                  <h4 className="font-display text-sm sm:text-base font-semibold text-[#081F16] dark:text-white">
                    B. Usage Information
                  </h4>
                  <p>
                    Information about how you interact with dFlix+, which may include:
                  </p>
                  <ul className="space-y-2">
                    {[
                      'Movies, series, and videos you watch.',
                      'Watch history and viewing progress, where supported.',
                      'Content added to your personal watchlist.',
                      'Content preferences and interactions.',
                      'Pages and features accessed.',
                      'General activity within the application.',
                    ].map((item) => (
                      <li key={item} className="flex items-start gap-2.5">
                        <span className="mt-2 w-1.5 h-1.5 rounded-full bg-[#FF7A00] shrink-0" />
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="space-y-2.5">
                  <h4 className="font-display text-sm sm:text-base font-semibold text-[#081F16] dark:text-white">
                    C. Comments and Interactions
                  </h4>
                  <p>
                    When you comment on Movies, Series, Videos, or News, or reply to other users, we may process:
                  </p>
                  <ul className="space-y-2">
                    {[
                      'Your comment or reply.',
                      'Your authenticated username or display name.',
                      'Related content information.',
                      'Comment timestamps.',
                      'Related interaction information, where supported.',
                    ].map((item) => (
                      <li key={item} className="flex items-start gap-2.5">
                        <span className="mt-2 w-1.5 h-1.5 rounded-full bg-[#FF7A00] shrink-0" />
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                  <p>
                    Comments must follow our Terms &amp; Conditions and Community Guidelines.
                  </p>
                </div>

                <div className="space-y-2.5">
                  <h4 className="font-display text-sm sm:text-base font-semibold text-[#081F16] dark:text-white">
                    D. Payment Information
                  </h4>
                  <p>
                    When using eligible premium services or subscriptions through DTC, we may process relevant transaction information, including:
                  </p>
                  <ul className="space-y-2">
                    {[
                      'Transaction references or identifiers.',
                      'Payment status.',
                      'Subscription type.',
                      'Payment verification information.',
                      'Transaction dates and related records.',
                    ].map((item) => (
                      <li key={item} className="flex items-start gap-2.5">
                        <span className="mt-2 w-1.5 h-1.5 rounded-full bg-[#FF7A00] shrink-0" />
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                  <p>
                    Payment credentials or sensitive financial information are not intentionally collected by dFlix+ unless specifically required and supported by an authorized payment integration.
                  </p>
                  <p>
                    Payment processing may also involve the relevant DTC payment infrastructure.
                  </p>
                </div>

                <div className="space-y-2.5">
                  <h4 className="font-display text-sm sm:text-base font-semibold text-[#081F16] dark:text-white">
                    E. Technical Information
                  </h4>
                  <p>
                    We may collect limited technical information necessary to operate and improve the platform, such as:
                  </p>
                  <ul className="space-y-2">
                    {[
                      'Network and connection information.',
                      'Application version.',
                      'Error reports and diagnostic information.',
                    ].map((item) => (
                      <li key={item} className="flex items-start gap-2.5">
                        <span className="mt-2 w-1.5 h-1.5 rounded-full bg-[#FF7A00] shrink-0" />
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                  <p>
                    The exact information collected depends on the technologies and services used by the application.
                  </p>
                </div>
              </div>

              <div className="border-t border-[#DDE4E0] dark:border-[#2A2A2A] pt-5 space-y-3">
                <h3 className="font-display text-base sm:text-lg font-bold text-[#081F16] dark:text-white">
                  4. HOW WE USE YOUR INFORMATION
                </h3>
                <p>We may use collected information to:</p>
                <ul className="space-y-2">
                  {[
                    'Authenticate users through the Delta ecosystem.',
                    'Provide access to Movies, Series, Videos, and News.',
                    'Maintain watch history and personal watchlists where supported.',
                    'Support comments, replies, and other user interactions.',
                    'Process and verify eligible DTC transactions.',
                    'Manage VIP subscriptions and premium access.',
                    'Improve application performance and user experience.',
                    'Understand platform usage and activity.',
                    'Detect suspicious activities, fraud, and unauthorized access.',
                    'Troubleshoot technical problems.',
                    'Maintain platform security and reliability.',
                    'Respond to support requests.',
                  ].map((item) => (
                    <li key={item} className="flex items-start gap-2.5">
                      <span className="mt-2 w-1.5 h-1.5 rounded-full bg-[#FF7A00] shrink-0" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
                <p>
                  We only use information for legitimate platform operations and purposes described in this Privacy Policy.
                </p>
              </div>

              <div className="border-t border-[#DDE4E0] dark:border-[#2A2A2A] pt-5 space-y-3">
                <h3 className="font-display text-base sm:text-lg font-bold text-[#081F16] dark:text-white">
                  5. WATCH HISTORY AND PERSONALIZATION
                </h3>
                <p>
                  dFlix+ may use viewing activity and content interactions to provide features such as:
                </p>
                <ul className="space-y-2">
                  {[
                    'Continue Watching.',
                    'Recently Watched.',
                    'My List or Watchlist.',
                    'Viewing progress.',
                    'Personalized content recommendations, where supported.',
                  ].map((item) => (
                    <li key={item} className="flex items-start gap-2.5">
                      <span className="mt-2 w-1.5 h-1.5 rounded-full bg-[#FF7A00] shrink-0" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
                <p>
                  These features are intended to improve convenience and help users manage their entertainment experience.
                </p>
                <p>
                  The availability of these features depends on the existing platform functionality.
                </p>
              </div>

              <div className="border-t border-[#DDE4E0] dark:border-[#2A2A2A] pt-5 space-y-3">
                <h3 className="font-display text-base sm:text-lg font-bold text-[#081F16] dark:text-white">
                  6. COMMENTS AND COMMUNITY INTERACTIONS
                </h3>
                <p>
                  dFlix+ allows authenticated users to participate in discussions through supported comment and reply features.
                </p>
                <p>
                  Information associated with comments may be displayed to other users, including your Delta username or display name, comment content, and relevant timestamps.
                </p>
                <p>
                  Users are expected to communicate respectfully and use friendly, appropriate language.
                </p>
                <p>
                  Abusive, vulgar, threatening, hateful, discriminatory, or offensive comments are not permitted.
                </p>
                <p>
                  dFlix+ may review, remove, or restrict access to inappropriate comments to maintain a safe and respectful community environment.
                </p>
                <p>
                  Please avoid sharing sensitive personal information in public comments.
                </p>
              </div>

              <div className="border-t border-[#DDE4E0] dark:border-[#2A2A2A] pt-5 space-y-3">
                <h3 className="font-display text-base sm:text-lg font-bold text-[#081F16] dark:text-white">
                  7. DTC PAYMENTS AND VIP SUBSCRIPTIONS
                </h3>
                <p>
                  dFlix+ may offer premium services, VIP memberships, or subscription-based features through supported DTC payment integrations.
                </p>
                <p>
                  When you make a payment, relevant transaction information may be processed to:
                </p>
                <ul className="space-y-2">
                  {[
                    'Verify successful payments.',
                    'Confirm subscription purchases.',
                    'Activate eligible premium features.',
                    'Maintain subscription records.',
                    'Investigate failed, duplicate, or disputed transactions.',
                    'Prevent fraudulent payment activities.',
                  ].map((item) => (
                    <li key={item} className="flex items-start gap-2.5">
                      <span className="mt-2 w-1.5 h-1.5 rounded-full bg-[#FF7A00] shrink-0" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
                <p>
                  Payment processing may involve third-party payment infrastructure.
                </p>
                <p>
                  The handling of payment information by DTC or other payment providers may be subject to their own privacy policies and terms.
                </p>
                <p>
                  dFlix+ does not guarantee the availability of external payment services at all times.
                </p>
              </div>

              <div className="border-t border-[#DDE4E0] dark:border-[#2A2A2A] pt-5 space-y-3">
                <h3 className="font-display text-base sm:text-lg font-bold text-[#081F16] dark:text-white">
                  8. COOKIES AND SIMILAR TECHNOLOGIES
                </h3>
                <p>
                  Depending on the technologies used by dFlix+, the platform may use cookies, local storage, session identifiers, or similar technologies to:
                </p>
                <ul className="space-y-2">
                  {[
                    'Maintain application functionality.',
                    'Support authentication sessions.',
                    'Remember relevant user preferences.',
                    'Improve navigation and performance.',
                    'Protect the platform against unauthorized activities.',
                  ].map((item) => (
                    <li key={item} className="flex items-start gap-2.5">
                      <span className="mt-2 w-1.5 h-1.5 rounded-full bg-[#FF7A00] shrink-0" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
                <p>
                  You may be able to control certain storage or cookie settings through your browser or device.
                </p>
                <p>
                  Disabling some technologies may affect the operation of certain platform features.
                </p>
              </div>

              <div className="border-t border-[#DDE4E0] dark:border-[#2A2A2A] pt-5 space-y-3">
                <h3 className="font-display text-base sm:text-lg font-bold text-[#081F16] dark:text-white">
                  9. INFORMATION SHARING AND THIRD-PARTY SERVICES
                </h3>
                <p>
                  dFlix+ does not sell users&apos; personal information.
                </p>
                <p>
                  We may share limited information with trusted service providers where necessary to operate the platform, including:
                </p>
                <ul className="space-y-2">
                  {[
                    'Delta authentication services.',
                    'DTC payment infrastructure.',
                    'Hosting and cloud service providers.',
                    'Database and storage providers.',
                    'Security and technical service providers.',
                  ].map((item) => (
                    <li key={item} className="flex items-start gap-2.5">
                      <span className="mt-2 w-1.5 h-1.5 rounded-full bg-[#FF7A00] shrink-0" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
                <p>
                  Such providers may process information only as necessary to perform their relevant services, subject to applicable agreements and requirements.
                </p>
                <p>
                  We may also disclose information where required to comply with applicable legal obligations, protect users, investigate fraud, or safeguard the security of dFlix+.
                </p>
              </div>

              <div className="border-t border-[#DDE4E0] dark:border-[#2A2A2A] pt-5 space-y-3">
                <h3 className="font-display text-base sm:text-lg font-bold text-[#081F16] dark:text-white">
                  10. DATA STORAGE AND SECURITY
                </h3>
                <p>
                  We take reasonable technical and organizational measures to protect information processed through dFlix+.
                </p>
                <p>These measures may include:</p>
                <ul className="space-y-2">
                  {[
                    'Access restrictions.',
                    'Secure authentication mechanisms.',
                    'Database security controls.',
                    'Protection against unauthorized access.',
                    'Monitoring and troubleshooting.',
                    'Appropriate security updates.',
                  ].map((item) => (
                    <li key={item} className="flex items-start gap-2.5">
                      <span className="mt-2 w-1.5 h-1.5 rounded-full bg-[#FF7A00] shrink-0" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
                <p>
                  However, no internet-based application or electronic storage system can guarantee absolute security.
                </p>
                <p>
                  Users are also responsible for maintaining the security of their Delta Accounts and devices.
                </p>
              </div>

              <div className="border-t border-[#DDE4E0] dark:border-[#2A2A2A] pt-5 space-y-3">
                <h3 className="font-display text-base sm:text-lg font-bold text-[#081F16] dark:text-white">
                  11. DATA RETENTION
                </h3>
                <p>
                  We retain information only for as long as reasonably necessary for the purposes described in this Privacy Policy, including:
                </p>
                <ul className="space-y-2">
                  {[
                    'Providing platform services.',
                    'Maintaining authentication and user functionality.',
                    'Supporting transaction verification.',
                    'Maintaining necessary operational records.',
                    'Resolving disputes and technical issues.',
                    'Meeting applicable requirements.',
                  ].map((item) => (
                    <li key={item} className="flex items-start gap-2.5">
                      <span className="mt-2 w-1.5 h-1.5 rounded-full bg-[#FF7A00] shrink-0" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
                <p>
                  Retention periods may vary depending on the type of information and the purpose for which it is processed.
                </p>
                <p>
                  Where information is no longer required, we will take reasonable steps to delete, anonymize, or securely dispose of it, subject to applicable requirements.
                </p>
              </div>

              <div className="border-t border-[#DDE4E0] dark:border-[#2A2A2A] pt-5 space-y-3">
                <h3 className="font-display text-base sm:text-lg font-bold text-[#081F16] dark:text-white">
                  12. USER PRIVACY RIGHTS
                </h3>
                <p>
                  Depending on applicable requirements and available platform capabilities, users may have rights to:
                </p>
                <ul className="space-y-2">
                  {[
                    'Request information about personal data processed by dFlix+.',
                    'Request correction of inaccurate personal information.',
                    'Request deletion of eligible personal information.',
                    'Raise concerns about how their information is used.',
                    'Request clarification about data processing practices.',
                  ].map((item) => (
                    <li key={item} className="flex items-start gap-2.5">
                      <span className="mt-2 w-1.5 h-1.5 rounded-full bg-[#FF7A00] shrink-0" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
                <p>
                  Some information may need to be retained for legitimate operational, security, payment, or legal purposes.
                </p>
                <p>
                  Requests relating to Delta Account information may also need to be handled through the relevant Delta services.
                </p>
                <p>
                  Users may contact dFlix+ Support through the official support channels provided within the application.
                </p>
              </div>

              <div className="border-t border-[#DDE4E0] dark:border-[#2A2A2A] pt-5 space-y-3">
                <h3 className="font-display text-base sm:text-lg font-bold text-[#081F16] dark:text-white">
                  13. CHILDREN&apos;S PRIVACY
                </h3>
                <p>
                  dFlix+ is not specifically designed to collect personal information directly from children without appropriate authorization.
                </p>
                <p>
                  Users below the age of 18 should use the platform with appropriate parental or guardian permission where required.
                </p>
                <p>
                  Parents or guardians who believe that a child has provided personal information inappropriately may contact dFlix+ Support.
                </p>
              </div>

              <div className="border-t border-[#DDE4E0] dark:border-[#2A2A2A] pt-5 space-y-3">
                <h3 className="font-display text-base sm:text-lg font-bold text-[#081F16] dark:text-white">
                  14. THIRD-PARTY LINKS AND CONTENT
                </h3>
                <p>
                  dFlix+ may contain links to external websites, news sources, videos, or other third-party services.
                </p>
                <p>
                  These external services may have their own privacy policies, security practices, and data collection procedures.
                </p>
                <p>
                  dFlix+ does not control the privacy practices of external websites or services.
                </p>
                <p>
                  We encourage users to review the relevant privacy policies before interacting with third-party platforms.
                </p>
              </div>

              <div className="border-t border-[#DDE4E0] dark:border-[#2A2A2A] pt-5 space-y-3">
                <h3 className="font-display text-base sm:text-lg font-bold text-[#081F16] dark:text-white">
                  15. INTERNATIONAL DATA PROCESSING
                </h3>
                <p>
                  Some services used to operate dFlix+ may process or store information using infrastructure located in different countries or regions.
                </p>
                <p>
                  Where this occurs, information may be subject to the security, privacy, and data protection requirements applicable to those services and locations.
                </p>
                <p>
                  We aim to use appropriate safeguards when working with external service providers.
                </p>
              </div>

              <div className="border-t border-[#DDE4E0] dark:border-[#2A2A2A] pt-5 space-y-3">
                <h3 className="font-display text-base sm:text-lg font-bold text-[#081F16] dark:text-white">
                  16. CHANGES TO THIS PRIVACY POLICY
                </h3>
                <p>
                  dFlix+ may update this Privacy Policy from time to time to reflect:
                </p>
                <ul className="space-y-2">
                  {[
                    'New application features.',
                    'Changes to authentication services.',
                    'Updates to DTC payment integrations.',
                    'Improvements in data protection practices.',
                    'Changes in technical infrastructure.',
                    'Applicable privacy requirements.',
                  ].map((item) => (
                    <li key={item} className="flex items-start gap-2.5">
                      <span className="mt-2 w-1.5 h-1.5 rounded-full bg-[#FF7A00] shrink-0" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
                <p>
                  Updated versions will be published within the application or through other appropriate communication channels.
                </p>
                <p>
                  Users are encouraged to review this page periodically.
                </p>
              </div>

              <div className="border-t border-[#DDE4E0] dark:border-[#2A2A2A] pt-5 space-y-3">
                <h3 className="font-display text-base sm:text-lg font-bold text-[#081F16] dark:text-white">
                  17. CONTACT AND PRIVACY SUPPORT
                </h3>
                <p>
                  If you have questions, concerns, or requests regarding this Privacy Policy or the handling of your information, please contact the dFlix+ Support team through the official support channels provided within the application.
                </p>
                <p>
                  We are committed to maintaining transparency and protecting the privacy of our users.
                </p>
              </div>

              <div className="border-t border-[#DDE4E0] dark:border-[#2A2A2A] pt-6 space-y-1.5">
                <p className="font-display text-sm sm:text-base font-bold text-[#081F16] dark:text-white">
                  dFlix+ - Entertainment Without Limits.
                </p>
                <p className="text-sm text-[#3A5448] dark:text-[#B3B3B3]">
                  Movies, Series, Videos &amp; News. All in One Place.
                </p>
                <p className="text-sm font-medium text-[#FF7A00]">
                  Thank you for being part of dFlix+!
                </p>
              </div>
            </div>
          )}

          {activeTab === 'help' && (
            <div className="space-y-6 max-w-3xl text-sm sm:text-[15px] text-[#3A5448] dark:text-[#B3B3B3] leading-relaxed">
              <div className="space-y-3">
                <BrandLogo variant="header" />
                <div className="pt-2">
                  <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#081F16] dark:text-white tracking-tight">
                    HELP &amp; SUPPORT
                  </h2>
                  <p className="mt-1 text-base font-semibold text-[#FF7A00]">
                    Welcome to dFlix+ Support!
                  </p>
                </div>
              </div>

              <div className="space-y-3">
                <p>
                  We&apos;re here to help you enjoy a smooth entertainment experience.
                </p>
                <p>
                  If you experience any issues or have questions about dFlix+, you can contact our support team for assistance.
                </p>
              </div>

              <div className="border-t border-[#DDE4E0] dark:border-[#2A2A2A] pt-5 space-y-3">
                <h3 className="font-display text-base sm:text-lg font-bold text-[#081F16] dark:text-white">
                  How Can We Help?
                </h3>
                <ul className="space-y-2.5">
                  <li className="flex items-start gap-2.5">
                    <span className="mt-2 w-1.5 h-1.5 rounded-full bg-[#FF7A00] shrink-0" />
                    <span>
                      <strong className="font-semibold text-[#081F16] dark:text-white">Account Access:</strong> Help with Delta Account Authentication.
                    </span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <span className="mt-2 w-1.5 h-1.5 rounded-full bg-[#FF7A00] shrink-0" />
                    <span>
                      <strong className="font-semibold text-[#081F16] dark:text-white">Movies &amp; Series:</strong> Assistance with streaming and playback issues.
                    </span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <span className="mt-2 w-1.5 h-1.5 rounded-full bg-[#FF7A00] shrink-0" />
                    <span>
                      <strong className="font-semibold text-[#081F16] dark:text-white">VIP Subscriptions:</strong> Help with premium access and subscription issues.
                    </span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <span className="mt-2 w-1.5 h-1.5 rounded-full bg-[#FF7A00] shrink-0" />
                    <span>
                      <strong className="font-semibold text-[#081F16] dark:text-white">DTC Payments:</strong> Assistance with payment verification and transaction issues.
                    </span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <span className="mt-2 w-1.5 h-1.5 rounded-full bg-[#FF7A00] shrink-0" />
                    <span>
                      <strong className="font-semibold text-[#081F16] dark:text-white">Technical Support:</strong> Report bugs, errors, or application problems.
                    </span>
                  </li>
                </ul>
              </div>

              <div className="border-t border-[#DDE4E0] dark:border-[#2A2A2A] pt-5 space-y-3">
                <h3 className="font-display text-base sm:text-lg font-bold text-[#081F16] dark:text-white">
                  Contact Support
                </h3>
                <p>For assistance, please contact our support team:</p>
                <p className="text-[#081F16] dark:text-white font-medium">
                  Email:{' '}
                  <a
                    href="mailto:support@dflixplus.com"
                    className="text-[#FF7A00] hover:underline font-semibold break-all"
                  >
                    support@dflixplus.com
                  </a>
                </p>
                <p>
                  When contacting us, briefly describe your issue and include relevant details to help us assist you faster.
                </p>
              </div>

              <div className="border-t border-[#DDE4E0] dark:border-[#2A2A2A] pt-5 space-y-1.5">
                <p className="font-display text-sm sm:text-base font-bold text-[#081F16] dark:text-white">
                  dFlix+ — Entertainment Without Limits.
                </p>
                <p className="text-sm font-medium text-[#FF7A00]">
                  Thank you for being part of dFlix+!
                </p>
              </div>
            </div>
          )}
        </section>
      </div>

      <ConfirmDialog
        open={confirmAction !== null}
        title={confirmAction === 'history' ? t('settings.clearHistory') : t('settings.clearSearches')}
        message={t('admin.confirmDeleteBody')}
        onCancel={() => setConfirmAction(null)}
        onConfirm={async () => {
          if (!user) return;
          if (confirmAction === 'history') {
            await clearUserWatchHistory(user.uid);
            onRefreshHistory();
          } else {
            await clearSearchHistory(user.uid);
          }
          setConfirmAction(null);
          onNotify(t('settings.saved'));
        }}
      />
    </div>
  );
};
