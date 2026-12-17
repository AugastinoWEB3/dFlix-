import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Play, Info, ChevronLeft, ChevronRight, Shield, Database } from 'lucide-react';
import { MediaImage } from './MediaImage';
import { useI18n } from '../i18n/i18nContext';
import { BRAND_ASSETS, type AppRoute, type HeroBanner } from '../types';

interface HeroCarouselProps {
  banners: HeroBanner[];
  loading: boolean;
  isAdmin: boolean;
  isSignedIn: boolean;
  seeding: boolean;
  onSeedCatalog: () => void;
  onNavigate: (route: AppRoute) => void;
  onOpenAuth: () => void;
}

const SLIDE_INTERVAL_MS = 7000;
const SLIDE_DURATION_MS = 500;
const SNAP_DURATION_MS = 260;
const SWIPE_THRESHOLD_PX = 45;
const QUICK_SWIPE_PX = 24;
const QUICK_SWIPE_MS = 260;
const SLIDE_EASING = 'cubic-bezier(0.22, 1, 0.36, 1)';

const isInteractiveElement = (target: EventTarget | null): boolean => {
  if (!(target instanceof HTMLElement)) return false;
  return Boolean(target.closest('button, a, input, select, textarea, [role="tab"]'));
};

const prefersReducedMotion = (): boolean =>
  typeof window !== 'undefined' &&
  typeof window.matchMedia === 'function' &&
  window.matchMedia('(prefers-reduced-motion: reduce)').matches;

const cancelElementAnimations = (el: HTMLElement | null) => {
  if (!el || typeof el.getAnimations !== 'function') return;
  for (const anim of el.getAnimations()) {
    anim.cancel();
  }
};

export const HeroCarousel: React.FC<HeroCarouselProps> = ({
  banners,
  loading,
  isAdmin,
  isSignedIn,
  seeding,
  onSeedCatalog,
  onNavigate,
  onOpenAuth,
}) => {
  const { t } = useI18n();
  const [index, setIndex] = useState(0);
  const [outgoingIndex, setOutgoingIndex] = useState<number | null>(null);
  const [transitionTick, setTransitionTick] = useState(0);
  const [paused, setPaused] = useState(false);
  const [isTouching, setIsTouching] = useState(false);

  const sectionRef = useRef<HTMLElement | null>(null);
  const slideRefs = useRef<(HTMLDivElement | null)[]>([]);
  const textRef = useRef<HTMLDivElement | null>(null);
  const indexRef = useRef(0);
  const transitionMetaRef = useRef<{
    from: number;
    to: number;
    dir: 1 | -1;
    startPct: number;
    durationMs: number;
  } | null>(null);
  const transitionTimerRef = useRef<number | null>(null);
  const snapTimerRef = useRef<number | null>(null);
  const swipeRef = useRef<{
    active: boolean;
    lock: 'none' | 'pending' | 'horizontal' | 'vertical';
    startX: number;
    startY: number;
    lastX: number;
    startTime: number;
  }>({
    active: false,
    lock: 'none',
    startX: 0,
    startY: 0,
    lastX: 0,
    startTime: 0,
  });

  const count = banners.length;
  indexRef.current = index;

  const resetSlideVisualOverrides = useCallback(() => {
    for (const el of slideRefs.current) {
      if (!el) continue;
      cancelElementAnimations(el);
      el.style.transform = '';
      el.style.opacity = '';
      el.style.zIndex = '';
    }
    if (textRef.current) {
      cancelElementAnimations(textRef.current);
      textRef.current.style.transform = '';
      textRef.current.style.opacity = '';
    }
  }, []);

  const clearTimers = useCallback(() => {
    if (transitionTimerRef.current !== null) {
      window.clearTimeout(transitionTimerRef.current);
      transitionTimerRef.current = null;
    }
    if (snapTimerRef.current !== null) {
      window.clearTimeout(snapTimerRef.current);
      snapTimerRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => {
      clearTimers();
      resetSlideVisualOverrides();
    };
  }, [clearTimers, resetSlideVisualOverrides]);

  useEffect(() => {
    if (index >= count && count > 0) {
      clearTimers();
      resetSlideVisualOverrides();
      transitionMetaRef.current = null;
      setOutgoingIndex(null);
      setIndex(0);
    }
  }, [count, index, clearTimers, resetSlideVisualOverrides]);

  const goToSlide = useCallback(
    (targetIndex: number, dir: 1 | -1, startPct = 0) => {
      if (count <= 1) return;
      const current = indexRef.current;
      const normalized = ((targetIndex % count) + count) % count;
      if (normalized === current) return;

      clearTimers();
      const remainingRatio = Math.max(0.4, 1 - Math.abs(startPct) / 100);
      const durationMs = prefersReducedMotion() ? 0 : Math.round(SLIDE_DURATION_MS * remainingRatio);

      if (durationMs === 0) {
        resetSlideVisualOverrides();
        transitionMetaRef.current = null;
        setOutgoingIndex(null);
        setIndex(normalized);
        return;
      }

      transitionMetaRef.current = {
        from: current,
        to: normalized,
        dir,
        startPct,
        durationMs,
      };
      setOutgoingIndex(current);
      setIndex(normalized);
      setTransitionTick((tick) => tick + 1);

      transitionTimerRef.current = window.setTimeout(() => {
        transitionMetaRef.current = null;
        resetSlideVisualOverrides();
        setOutgoingIndex(null);
        transitionTimerRef.current = null;
      }, durationMs + 30);
    },
    [count, clearTimers, resetSlideVisualOverrides],
  );

  // Run GPU-composited Web Animations immediately before paint on slide transitions
  useLayoutEffect(() => {
    const meta = transitionMetaRef.current;
    if (!meta || transitionTick === 0) return;

    resetSlideVisualOverrides();

    const incomingEl = slideRefs.current[meta.to];
    const outgoingEl = slideRefs.current[meta.from];
    const enterFrom = meta.dir === 1 ? 100 + meta.startPct : -100 + meta.startPct;
    const exitTo = meta.dir === 1 ? -100 : 100;

    if (incomingEl && typeof incomingEl.animate === 'function') {
      incomingEl.animate(
        [
          { transform: `translate3d(${enterFrom}%, 0, 0)` },
          { transform: 'translate3d(0%, 0, 0)' },
        ],
        {
          duration: meta.durationMs,
          easing: SLIDE_EASING,
        },
      );
    }

    if (outgoingEl && typeof outgoingEl.animate === 'function') {
      outgoingEl.animate(
        [
          { transform: `translate3d(${meta.startPct}%, 0, 0)` },
          { transform: `translate3d(${exitTo}%, 0, 0)` },
        ],
        {
          duration: meta.durationMs,
          easing: SLIDE_EASING,
          fill: 'forwards',
        },
      );
    }

    if (textRef.current && typeof textRef.current.animate === 'function') {
      textRef.current.animate(
        [
          { opacity: 0, transform: `translate3d(${meta.dir * 20}px, 0, 0)` },
          { opacity: 1, transform: 'translate3d(0, 0, 0)' },
        ],
        {
          duration: Math.min(380, meta.durationMs),
          easing: SLIDE_EASING,
        },
      );
    }
  }, [transitionTick, resetSlideVisualOverrides]);

  const goNext = useCallback(() => {
    goToSlide(indexRef.current + 1, 1, 0);
  }, [goToSlide]);

  const goPrev = useCallback(() => {
    goToSlide(indexRef.current - 1, -1, 0);
  }, [goToSlide]);

  // Automatic slideshow that pauses on hover/touch and resets cleanly after any manual navigation
  useEffect(() => {
    if (count <= 1 || paused || isTouching) return;
    const timer = window.setTimeout(() => {
      goToSlide(indexRef.current + 1, 1, 0);
    }, SLIDE_INTERVAL_MS);
    return () => window.clearTimeout(timer);
  }, [count, paused, isTouching, index, goToSlide]);

  const applyDragFrame = (pct: number) => {
    if (count <= 1) return;
    const curr = indexRef.current;
    const next = (curr + 1) % count;
    const prev = (curr - 1 + count) % count;

    for (let i = 0; i < count; i++) {
      const el = slideRefs.current[i];
      if (!el) continue;
      if (i === curr) {
        el.style.transform = `translate3d(${pct}%, 0, 0)`;
        el.style.opacity = '1';
        el.style.zIndex = '2';
      } else if (pct < 0 && i === next) {
        el.style.transform = `translate3d(${100 + pct}%, 0, 0)`;
        el.style.opacity = '1';
        el.style.zIndex = '2';
      } else if (pct > 0 && i === prev) {
        el.style.transform = `translate3d(${-100 + pct}%, 0, 0)`;
        el.style.opacity = '1';
        el.style.zIndex = '2';
      } else {
        el.style.transform = '';
        el.style.opacity = '0';
        el.style.zIndex = '0';
      }
    }

    if (textRef.current) {
      textRef.current.style.transform = `translate3d(${pct * 0.12}%, 0, 0)`;
      textRef.current.style.opacity = String(Math.max(0.4, 1 - Math.abs(pct) / 90));
    }
  };

  const handleTouchStart = (e: React.TouchEvent<HTMLElement>) => {
    if (count <= 1 || e.touches.length !== 1 || isInteractiveElement(e.target)) return;
    const touch = e.touches[0];
    clearTimers();
    transitionMetaRef.current = null;
    resetSlideVisualOverrides();
    setOutgoingIndex(null);
    setIsTouching(true);
    swipeRef.current = {
      active: true,
      lock: 'pending',
      startX: touch.clientX,
      startY: touch.clientY,
      lastX: touch.clientX,
      startTime: Date.now(),
    };
  };

  const handleTouchMove = (e: React.TouchEvent<HTMLElement>) => {
    const state = swipeRef.current;
    if (!state.active || e.touches.length !== 1) return;

    const touch = e.touches[0];
    const dx = touch.clientX - state.startX;
    const dy = touch.clientY - state.startY;
    state.lastX = touch.clientX;

    if (state.lock === 'pending') {
      if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
      if (Math.abs(dx) > Math.abs(dy) * 1.15) {
        state.lock = 'horizontal';
      } else {
        state.lock = 'vertical';
        state.active = false;
        setIsTouching(false);
        resetSlideVisualOverrides();
        return;
      }
    }

    if (state.lock === 'horizontal') {
      const width = sectionRef.current?.clientWidth || window.innerWidth || 1;
      const clampedDx = Math.max(-width, Math.min(width, dx));
      applyDragFrame((clampedDx / width) * 100);
    }
  };

  const finishTouch = (cancelled: boolean) => {
    const state = swipeRef.current;
    setIsTouching(false);
    if (!state.active) return;

    const wasHorizontal = state.lock === 'horizontal';
    const dx = state.lastX - state.startX;
    const elapsed = Date.now() - state.startTime;

    state.active = false;
    state.lock = 'none';

    if (!wasHorizontal || count <= 1) {
      resetSlideVisualOverrides();
      return;
    }

    const width = sectionRef.current?.clientWidth || window.innerWidth || 1;
    const currentPct = Math.max(-95, Math.min(95, (dx / width) * 100));
    const passedThreshold =
      !cancelled &&
      (Math.abs(dx) >= SWIPE_THRESHOLD_PX ||
        (Math.abs(dx) >= QUICK_SWIPE_PX && elapsed < QUICK_SWIPE_MS));

    if (passedThreshold && dx < 0) {
      // Swiped left -> next banner
      goToSlide(indexRef.current + 1, 1, currentPct);
    } else if (passedThreshold && dx > 0) {
      // Swiped right -> previous banner
      goToSlide(indexRef.current - 1, -1, currentPct);
    } else if (Math.abs(currentPct) > 0.5 && !prefersReducedMotion()) {
      // Smoothly snap back when swipe did not cross threshold
      const curr = indexRef.current;
      const neighborIdx = currentPct < 0 ? (curr + 1) % count : (curr - 1 + count) % count;
      const currEl = slideRefs.current[curr];
      const neighborEl = slideRefs.current[neighborIdx];
      const neighborFrom = currentPct < 0 ? 100 + currentPct : -100 + currentPct;
      const neighborTo = currentPct < 0 ? 100 : -100;

      if (currEl && typeof currEl.animate === 'function') {
        currEl.style.transform = '';
        currEl.animate(
          [
            { transform: `translate3d(${currentPct}%, 0, 0)` },
            { transform: 'translate3d(0%, 0, 0)' },
          ],
          { duration: SNAP_DURATION_MS, easing: SLIDE_EASING },
        );
      }
      if (neighborEl && typeof neighborEl.animate === 'function') {
        neighborEl.style.transform = '';
        neighborEl.animate(
          [
            { transform: `translate3d(${neighborFrom}%, 0, 0)` },
            { transform: `translate3d(${neighborTo}%, 0, 0)` },
          ],
          { duration: SNAP_DURATION_MS, easing: SLIDE_EASING, fill: 'forwards' },
        );
      }
      if (textRef.current && typeof textRef.current.animate === 'function') {
        const fromOpacity = Math.max(0.4, 1 - Math.abs(currentPct) / 90);
        textRef.current.style.transform = '';
        textRef.current.style.opacity = '';
        textRef.current.animate(
          [
            { opacity: fromOpacity, transform: `translate3d(${currentPct * 0.12}%, 0, 0)` },
            { opacity: 1, transform: 'translate3d(0, 0, 0)' },
          ],
          { duration: SNAP_DURATION_MS, easing: SLIDE_EASING },
        );
      }

      snapTimerRef.current = window.setTimeout(() => {
        resetSlideVisualOverrides();
        snapTimerRef.current = null;
      }, SNAP_DURATION_MS + 30);
    } else {
      resetSlideVisualOverrides();
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLElement>) => {
    if (count <= 1) return;
    if (e.key === 'ArrowLeft') {
      e.preventDefault();
      goPrev();
    } else if (e.key === 'ArrowRight') {
      e.preventDefault();
      goNext();
    }
  };

  const openBannerTarget = (banner: HeroBanner, autoplay: boolean) => {
    if (banner.contentType === 'movie' && banner.contentId) {
      onNavigate({ page: 'movie-detail', id: banner.contentId, autoplay });
    } else if (banner.contentType === 'series' && banner.contentId) {
      onNavigate({ page: 'series-detail', id: banner.contentId, autoplay });
    } else if (banner.contentType === 'video' && banner.contentId) {
      onNavigate({ page: 'video-detail', id: banner.contentId, autoplay });
    } else if (banner.contentType === 'news' && banner.contentId) {
      onNavigate({ page: 'news-detail', id: banner.contentId });
    } else if (banner.contentType === 'promo') {
      onNavigate({ page: 'movies' });
    }
  };

  if (loading) {
    return (
      <section className="relative w-full h-[68vh] min-h-[460px] max-h-[760px] bg-[#081F16] dark:bg-[#0B0B0B] animate-pulse">
        <div className="max-w-[1440px] mx-auto h-full px-4 sm:px-6 lg:px-8 flex flex-col justify-end pb-14">
          <div className="h-4 w-48 bg-[#123D2A] dark:bg-[#181818] rounded mb-3" />
          <div className="h-12 w-96 max-w-full bg-[#123D2A] dark:bg-[#181818] rounded mb-4" />
          <div className="h-4 w-[32rem] max-w-full bg-[#123D2A] dark:bg-[#181818] rounded mb-6" />
          <div className="flex gap-3">
            <div className="h-11 w-36 bg-[#FF7A00]/40 rounded-lg" />
            <div className="h-11 w-36 bg-[#123D2A] dark:bg-[#181818] rounded-lg" />
          </div>
        </div>
      </section>
    );
  }

  // Empty catalog hero banner (strictly zero hardcoded fake catalog items)
  if (count === 0) {
    return (
      <section className="relative w-full h-[74vh] min-h-[500px] max-h-[780px] overflow-hidden bg-[#04110C] dark:bg-[#0B0B0B]">
        <img
          src={BRAND_ASSETS.heroSavanna}
          alt="dFlix+ Cinema"
          className="absolute inset-0 w-full h-full object-cover opacity-55"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#081F16] via-[#081F16]/60 to-[#04110C]/70 dark:from-[#0B0B0B] dark:via-[#0B0B0B]/60 dark:to-[#0B0B0B]/70" />
        <div className="absolute inset-0 bg-gradient-to-r from-[#04110C]/90 via-[#04110C]/45 dark:from-[#0B0B0B]/92 dark:via-[#0B0B0B]/45 to-transparent" />
        <div className="relative z-10 max-w-[1440px] mx-auto h-full px-4 sm:px-6 lg:px-8 flex flex-col justify-end pb-14 sm:pb-20">
          <p className="text-xs sm:text-sm font-medium text-[#FF7A00] tracking-wide mb-2">
            {t('home.welcomeTag')}
          </p>
          <h1 className="font-display font-bold text-white text-3xl sm:text-5xl lg:text-6xl leading-[1.06] max-w-2xl">
            {t('home.emptyTitle')}
          </h1>
          <p className="mt-4 text-sm sm:text-base text-white/85 max-w-xl leading-relaxed">
            {t('home.emptyBody')}
          </p>
          <div className="mt-7 flex flex-wrap items-center gap-3">
            {isAdmin ? (
              <>
                <button
                  type="button"
                  disabled={seeding}
                  onClick={onSeedCatalog}
                  className="inline-flex items-center gap-2 px-6 py-3 rounded-lg bg-[#FF7A00] hover:bg-[#E56D00] disabled:opacity-60 text-white text-sm font-semibold transition-colors"
                >
                  <Database className="w-4 h-4" />
                  {seeding ? t('action.saving') : t('action.seedCatalog')}
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate({ page: 'admin', section: 'overview' })}
                  className="inline-flex items-center gap-2 px-6 py-3 rounded-lg bg-white/15 hover:bg-white/25 backdrop-blur-sm text-white text-sm font-semibold border border-white/25 transition-colors"
                >
                  <Shield className="w-4 h-4" />
                  {t('action.openAdmin')}
                </button>
              </>
            ) : !isSignedIn ? (
              <button
                type="button"
                onClick={onOpenAuth}
                className="inline-flex items-center gap-2 px-6 py-3 rounded-lg bg-[#FF7A00] hover:bg-[#E56D00] text-white text-sm font-semibold transition-colors"
              >
                {t('nav.signIn')}
              </button>
            ) : (
              <button
                type="button"
                onClick={() => onNavigate({ page: 'settings' })}
                className="inline-flex items-center gap-2 px-6 py-3 rounded-lg bg-white/15 hover:bg-white/25 text-white text-sm font-semibold border border-white/25 transition-colors"
              >
                {t('nav.settings')}
              </button>
            )}
          </div>
        </div>
      </section>
    );
  }

  const active = banners[index] || banners[0];
  const prevIdx = count > 1 ? (index - 1 + count) % count : 0;
  const nextIdx = count > 1 ? (index + 1) % count : 0;
  const metaParts = [
    active.category,
    active.releaseYear ? String(active.releaseYear) : '',
    active.genre,
    active.contentRating,
  ].filter(Boolean);

  return (
    <section
      ref={sectionRef}
      tabIndex={count > 1 ? 0 : undefined}
      onKeyDown={handleKeyDown}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={() => finishTouch(false)}
      onTouchCancel={() => finishTouch(true)}
      className="group relative w-full h-[72vh] min-h-[480px] max-h-[820px] overflow-hidden bg-[#04110C] dark:bg-[#0B0B0B] touch-pan-y select-none focus:outline-none"
      aria-roledescription="carousel"
      aria-label="Featured content"
    >
      {/* Keep all banner MediaImages mounted to prevent reload flashing & preserve aspect ratio */}
      {banners.map((slide, i) => {
        const isCurrent = i === index;
        const isOutgoing = outgoingIndex !== null && i === outgoingIndex && outgoingIndex !== index;
        const shouldPreload = isCurrent || i === prevIdx || i === nextIdx;

        return (
          <div
            key={slide.id}
            ref={(el) => {
              slideRefs.current[i] = el;
            }}
            aria-hidden={!isCurrent}
            className={`absolute inset-0 will-change-transform ${
              isCurrent
                ? 'opacity-100 z-[2]'
                : isOutgoing
                  ? 'opacity-100 z-[1] pointer-events-none'
                  : 'opacity-0 z-0 pointer-events-none'
            }`}
          >
            <MediaImage
              src={slide.backdropUrl}
              alt={slide.title}
              fallbackType={slide.contentType}
              priority={shouldPreload}
              className="w-full h-full"
            />
          </div>
        );
      })}

      {/* Measured contrast scrims */}
      <div className="absolute inset-0 z-[5] bg-gradient-to-t from-[#FFFFFF] via-[#04110C]/45 to-[#04110C]/40 dark:from-[#0B0B0B] dark:via-[#0B0B0B]/45 dark:to-[#0B0B0B]/45 pointer-events-none" />
      <div className="absolute inset-0 z-[5] bg-gradient-to-r from-[#04110C]/90 via-[#04110C]/50 dark:from-[#0B0B0B]/92 dark:via-[#0B0B0B]/50 to-transparent pointer-events-none" />

      {/* Left & Right Edge Navigation Buttons */}
      {count > 1 && (
        <>
          <button
            type="button"
            aria-label="Previous banner"
            onClick={(e) => {
              e.stopPropagation();
              goPrev();
            }}
            className="absolute left-2.5 sm:left-4 lg:left-6 top-[32%] sm:top-[38%] xl:top-1/2 -translate-y-1/2 z-20 w-9 h-9 sm:w-11 sm:h-11 lg:w-12 lg:h-12 rounded-full bg-black/40 hover:bg-[#FF7A00] dark:bg-[#181818]/75 dark:hover:bg-[#FF7A00] active:scale-95 text-white border border-white/25 hover:border-[#FF7A00] backdrop-blur-md shadow-lg flex items-center justify-center transition-all duration-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A00]"
          >
            <ChevronLeft className="w-5 h-5 lg:w-6 lg:h-6" />
          </button>
          <button
            type="button"
            aria-label="Next banner"
            onClick={(e) => {
              e.stopPropagation();
              goNext();
            }}
            className="absolute right-2.5 sm:right-4 lg:right-6 top-[32%] sm:top-[38%] xl:top-1/2 -translate-y-1/2 z-20 w-9 h-9 sm:w-11 sm:h-11 lg:w-12 lg:h-12 rounded-full bg-black/40 hover:bg-[#FF7A00] dark:bg-[#181818]/75 dark:hover:bg-[#FF7A00] active:scale-95 text-white border border-white/25 hover:border-[#FF7A00] backdrop-blur-md shadow-lg flex items-center justify-center transition-all duration-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A00]"
          >
            <ChevronRight className="w-5 h-5 lg:w-6 lg:h-6" />
          </button>
        </>
      )}

      <div className="relative z-10 max-w-[1440px] mx-auto h-full px-4 sm:px-6 lg:px-8 flex flex-col justify-end pb-12 sm:pb-16 lg:pb-20">
        <div ref={textRef} className="max-w-2xl will-change-transform">
          {metaParts.length > 0 && (
            <p className="text-xs sm:text-sm font-medium text-[#FF7A00] tabular-nums mb-2.5">
              {metaParts.join(' · ')}
            </p>
          )}
          <h1 className="font-display font-bold text-white text-3xl sm:text-5xl lg:text-6xl leading-[1.05] tracking-tight drop-shadow-sm">
            {active.title}
          </h1>
          {active.description && (
            <p className="mt-3.5 text-sm sm:text-base text-white/90 leading-relaxed line-clamp-3 max-w-xl">
              {active.description}
            </p>
          )}

          <div className="mt-6 flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => openBannerTarget(active, true)}
              className="inline-flex items-center gap-2 px-6 py-3 rounded-lg bg-[#FF7A00] hover:bg-[#E56D00] text-white text-sm font-semibold transition-colors whitespace-nowrap shrink-0"
            >
              <Play className="w-4 h-4 fill-current" />
              {active.contentType === 'news' ? t('action.readArticle') : active.ctaLabel || t('action.watchNow')}
            </button>
            <button
              type="button"
              onClick={() => openBannerTarget(active, false)}
              className="inline-flex items-center gap-2 px-5 py-3 rounded-lg bg-[#081F16]/75 hover:bg-[#123D2A] dark:bg-[#202020]/85 dark:hover:bg-[#2A2A2A] text-white text-sm font-semibold border border-white/25 dark:border-[#2A2A2A] backdrop-blur-sm transition-colors whitespace-nowrap shrink-0"
            >
              <Info className="w-4 h-4" />
              {t('action.moreDetails')}
            </button>
          </div>
        </div>

        {/* Slide Indicators */}
        {count > 1 && (
          <div className="mt-8 flex items-center justify-between">
            <div className="flex items-center gap-2" role="tablist" aria-label="Slides">
              {banners.map((s, i) => (
                <button
                  key={s.id}
                  type="button"
                  role="tab"
                  aria-selected={i === index}
                  aria-label={`Slide ${i + 1}: ${s.title}`}
                  onClick={() => {
                    if (i === index) return;
                    goToSlide(i, i > index ? 1 : -1, 0);
                  }}
                  className={`h-1.5 rounded-full transition-all duration-300 ${
                    i === index ? 'w-9 bg-[#FF7A00]' : 'w-3 bg-white/45 hover:bg-white/75'
                  }`}
                />
              ))}
            </div>
          </div>
        )}
      </div>
    </section>
  );
};
