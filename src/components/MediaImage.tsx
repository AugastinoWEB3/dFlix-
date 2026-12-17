import React, { useState } from 'react';
import { Film, Tv, Video, Newspaper } from 'lucide-react';
import { safeUrl } from '../lib/sanitize';

interface MediaImageProps {
  src?: string | null;
  alt: string;
  className?: string;
  fallbackType?: 'movie' | 'series' | 'video' | 'news' | 'promo';
  fallbackTitle?: string;
  priority?: boolean;
}

export const MediaImage: React.FC<MediaImageProps> = ({
  src,
  alt,
  className = '',
  fallbackType = 'movie',
  fallbackTitle,
  priority = false,
}) => {
  const [failed, setFailed] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const validSrc = safeUrl(src);

  if (!validSrc || failed) {
    const Icon =
      fallbackType === 'series'
        ? Tv
        : fallbackType === 'video'
          ? Video
          : fallbackType === 'news'
            ? Newspaper
            : Film;
    return (
      <div
        className={`flex flex-col items-center justify-center p-4 text-center bg-gradient-to-br from-[#123D2A] via-[#0C2B1E] to-[#081F16] dark:from-[#202020] dark:via-[#181818] dark:to-[#111111] text-white ${className}`}
        role="img"
        aria-label={alt}
      >
        <Icon className="w-8 h-8 text-[#FF7A00]/80 mb-2 shrink-0" />
        {fallbackTitle && (
          <span className="font-display text-xs sm:text-sm font-semibold text-white/90 line-clamp-2 max-w-[18ch]">
            {fallbackTitle}
          </span>
        )}
      </div>
    );
  }

  return (
    <div className={`relative overflow-hidden bg-[#0C2B1E] dark:bg-[#181818] ${className}`}>
      {!loaded && (
        <div className="absolute inset-0 animate-pulse bg-[#123D2A]/70 dark:bg-[#202020]" aria-hidden="true" />
      )}
      <img
        src={validSrc}
        alt={alt}
        loading={priority ? 'eager' : 'lazy'}
        decoding="async"
        referrerPolicy="no-referrer"
        onLoad={() => setLoaded(true)}
        onError={() => setFailed(true)}
        className={`w-full h-full object-cover transition-opacity duration-300 ${loaded ? 'opacity-100' : 'opacity-0'}`}
      />
    </div>
  );
};
