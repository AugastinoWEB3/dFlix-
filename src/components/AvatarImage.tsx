import React, { useEffect, useState } from 'react';
import { safeAvatarUrl } from '../lib/sanitize';

interface AvatarImageProps {
  src?: string | null;
  alt: string;
  fallbackText?: string;
  className?: string;
  fallbackClassName?: string;
}

/**
 * Renders a validated profile avatar image with automatic fallback to an initial-letter
 * badge if unavailable or if image decoding fails. Resets error state whenever `src` changes
 * so asynchronously loaded or refreshed Delta account avatars always display cleanly.
 */
export const AvatarImage: React.FC<AvatarImageProps> = ({
  src,
  alt,
  fallbackText,
  className = 'w-8 h-8 rounded-full object-cover border border-[#FF7A00]/60',
  fallbackClassName = 'w-8 h-8 rounded-full bg-[#123D2A] dark:bg-[#202020] text-white text-xs font-semibold flex items-center justify-center border border-[#FF7A00]/60',
}) => {
  const safeSrc = safeAvatarUrl(src);
  const [failedSrc, setFailedSrc] = useState<string | null>(null);

  useEffect(() => {
    if (failedSrc && failedSrc !== safeSrc) {
      setFailedSrc(null);
    }
  }, [failedSrc, safeSrc]);

  if (safeSrc && failedSrc !== safeSrc) {
    return (
      <img
        src={safeSrc}
        alt={alt}
        referrerPolicy="no-referrer"
        onError={() => setFailedSrc(safeSrc)}
        className={className}
      />
    );
  }

  const initial = (fallbackText || alt || 'D').trim().charAt(0).toUpperCase() || 'D';
  return (
    <span className={fallbackClassName} aria-hidden="true">
      {initial}
    </span>
  );
};
