import React from 'react';
import { Play, Bookmark, BookmarkCheck, Crown } from 'lucide-react';
import { MediaImage } from './MediaImage';
import { formatSecondsClock } from '../lib/sanitize';

interface PosterCardProps {
  title: string;
  imageUrl: string;
  year?: number;
  category?: string;
  duration?: string;
  contentRating?: string;
  type: 'movie' | 'series';
  isVip?: boolean;
  inList?: boolean;
  onOpen: () => void;
  onToggleList?: (e: React.MouseEvent) => void;
  className?: string;
}

export const PosterCard: React.FC<PosterCardProps> = ({
  title,
  imageUrl,
  year,
  category,
  duration,
  contentRating,
  type,
  isVip,
  inList,
  onOpen,
  onToggleList,
  className = '',
}) => {
  const metaParts = [
    year ? String(year) : '',
    category || '',
    duration || '',
    contentRating || '',
  ].filter(Boolean);

  return (
    <article className={`group relative flex flex-col shrink-0 ${className}`}>
      <div
        role="button"
        tabIndex={0}
        onClick={onOpen}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            onOpen();
          }
        }}
        className="relative aspect-[3/4] w-full rounded-lg overflow-hidden bg-[#123D2A] dark:bg-[#181818] border border-[#DDE4E0] dark:border-[#2A2A2A] transition-transform duration-200 ease-out group-hover:-translate-y-1 cursor-pointer focus-visible:outline-2 focus-visible:outline-[#FF7A00]"
      >
        <MediaImage
          src={imageUrl}
          alt={title}
          fallbackType={type}
          fallbackTitle={title}
          className="w-full h-full transition-transform duration-300 ease-out group-hover:scale-[1.04]"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#04110C]/90 dark:from-[#0B0B0B]/90 via-transparent to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-200 flex items-end justify-between p-3">
          <span className="inline-flex items-center justify-center w-10 h-10 rounded-full bg-[#FF7A00] text-white shadow-lg">
            <Play className="w-4 h-4 fill-current ms-0.5" />
          </span>
          {onToggleList && (
            <button
              type="button"
              onClick={onToggleList}
              aria-label={inList ? 'Remove from My List' : 'Add to My List'}
              className="inline-flex items-center justify-center w-9 h-9 rounded-full bg-[#081F16]/85 dark:bg-[#111111]/90 text-white hover:bg-[#FF7A00] dark:hover:bg-[#FF7A00] transition-colors"
            >
              {inList ? <BookmarkCheck className="w-4 h-4 text-[#FF7A00] group-hover:text-white" /> : <Bookmark className="w-4 h-4" />}
            </button>
          )}
        </div>
        {isVip && (
          <span className="absolute top-2.5 start-2.5 inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#081F16]/85 dark:bg-[#0B0B0B]/85 text-[#FF7A00] text-[11px] font-semibold tracking-wide">
            <Crown className="w-3 h-3" />
            VIP
          </span>
        )}
      </div>
      <button
        type="button"
        onClick={onOpen}
        className="mt-2.5 text-start focus-visible:outline-none"
      >
        <h3 className="font-display font-semibold text-sm sm:text-[15px] leading-snug text-[#081F16] dark:text-white group-hover:text-[#FF7A00] transition-colors line-clamp-1">
          {title}
        </h3>
        {metaParts.length > 0 && (
          <p className="mt-0.5 text-xs text-[#3A5448] dark:text-[#B3B3B3] line-clamp-1 tabular-nums">
            {metaParts.join(' · ')}
          </p>
        )}
      </button>
    </article>
  );
};

interface LandscapeCardProps {
  title: string;
  subtitle?: string;
  imageUrl: string;
  meta: string[];
  duration?: string;
  progressSeconds?: number;
  durationSeconds?: number;
  fallbackType?: 'movie' | 'video' | 'news' | 'series';
  isVip?: boolean;
  onOpen: () => void;
  className?: string;
}

export const LandscapeCard: React.FC<LandscapeCardProps> = ({
  title,
  subtitle,
  imageUrl,
  meta,
  duration,
  progressSeconds,
  durationSeconds,
  fallbackType = 'video',
  isVip,
  onOpen,
  className = '',
}) => {
  const hasProgress =
    typeof progressSeconds === 'number' &&
    typeof durationSeconds === 'number' &&
    durationSeconds > 0 &&
    progressSeconds > 0;
  const pct = hasProgress ? Math.min(100, Math.max(2, Math.round((progressSeconds / durationSeconds) * 100))) : 0;

  return (
    <article className={`group flex flex-col shrink-0 ${className}`}>
      <div
        role="button"
        tabIndex={0}
        onClick={onOpen}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            onOpen();
          }
        }}
        className="relative aspect-video w-full rounded-lg overflow-hidden bg-[#123D2A] dark:bg-[#181818] border border-[#DDE4E0] dark:border-[#2A2A2A] transition-transform duration-200 ease-out group-hover:-translate-y-0.5 cursor-pointer"
      >
        <MediaImage
          src={imageUrl}
          alt={title}
          fallbackType={fallbackType}
          fallbackTitle={title}
          className="w-full h-full transition-transform duration-300 ease-out group-hover:scale-[1.03]"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#04110C]/80 dark:from-[#0B0B0B]/85 via-transparent to-transparent opacity-60 group-hover:opacity-90 transition-opacity" />
        {fallbackType !== 'news' && (
          <span className="absolute inset-0 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity duration-200">
            <span className="inline-flex items-center justify-center w-12 h-12 rounded-full bg-[#FF7A00] text-white shadow-lg">
              <Play className="w-5 h-5 fill-current ms-0.5" />
            </span>
          </span>
        )}
        {isVip && (
          <span className="absolute top-2.5 start-2.5 inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#081F16]/85 dark:bg-[#0B0B0B]/85 text-[#FF7A00] text-[11px] font-semibold">
            <Crown className="w-3 h-3" />
            VIP
          </span>
        )}
        {duration && (
          <span className="absolute bottom-2.5 end-2.5 px-1.5 py-0.5 rounded bg-[#04110C]/85 dark:bg-[#0B0B0B]/90 text-white font-mono text-[11px] tabular-nums">
            {duration}
          </span>
        )}
        {hasProgress && (
          <div className="absolute bottom-0 inset-x-0 h-1 bg-white/25">
            <div className="h-full bg-[#FF7A00]" style={{ width: `${pct}%` }} />
          </div>
        )}
      </div>
      <button type="button" onClick={onOpen} className="mt-2.5 text-start focus-visible:outline-none">
        <h3 className="font-display font-semibold text-sm sm:text-[15px] leading-snug text-[#081F16] dark:text-white group-hover:text-[#FF7A00] transition-colors line-clamp-2">
          {title}
        </h3>
        {subtitle && (
          <p className="mt-0.5 text-xs text-[#3A5448] dark:text-[#B3B3B3] line-clamp-1">
            {subtitle}
          </p>
        )}
        <p className="mt-1 text-xs text-[#3A5448] dark:text-[#B3B3B3] line-clamp-1 tabular-nums">
          {hasProgress && durationSeconds
            ? `${formatSecondsClock(progressSeconds)} / ${formatSecondsClock(durationSeconds)} · ${meta.filter(Boolean).join(' · ')}`
            : meta.filter(Boolean).join(' · ')}
        </p>
      </button>
    </article>
  );
};

export const CardSkeletonRow: React.FC<{ variant?: 'poster' | 'landscape'; count?: number }> = ({
  variant = 'poster',
  count = 6,
}) => (
  <div className="flex gap-4 overflow-hidden">
    {Array.from({ length: count }).map((_, i) => (
      <div
        key={i}
        className={`shrink-0 ${
          variant === 'poster' ? 'w-36 sm:w-44 lg:w-48' : 'w-64 sm:w-72 lg:w-80'
        }`}
      >
        <div
          className={`w-full rounded-lg animate-pulse bg-[#E7ECE9] dark:bg-[#202020] ${
            variant === 'poster' ? 'aspect-[3/4]' : 'aspect-video'
          }`}
        />
        <div className="h-4 w-3/4 mt-2.5 rounded animate-pulse bg-[#E7ECE9] dark:bg-[#202020]" />
        <div className="h-3 w-1/2 mt-1.5 rounded animate-pulse bg-[#E7ECE9] dark:bg-[#202020]" />
      </div>
    ))}
  </div>
);
