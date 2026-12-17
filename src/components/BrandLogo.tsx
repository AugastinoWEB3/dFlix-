import React from 'react';
import { BRAND_ASSETS } from '../types';

interface BrandLogoProps {
  variant?: 'header' | 'splash' | 'auth' | 'admin' | 'loader' | 'footer';
  className?: string;
}

/**
 * Displays the official uploaded dFlix+ logo verbatim without redrawing,
 * recoloring, or distorting its aspect ratio.
 */
export const BrandLogo: React.FC<BrandLogoProps> = ({ variant = 'header', className = '' }) => {
  if (variant === 'splash') {
    return (
      <div className={`flex flex-col items-center justify-center ${className}`}>
        <div className="w-36 h-36 sm:w-44 sm:h-44 rounded-2xl overflow-hidden bg-[#111214] shadow-2xl border border-[#242424]">
          <img
            src={BRAND_ASSETS.logo}
            alt="dFlix+"
            className="w-full h-full object-contain"
          />
        </div>
      </div>
    );
  }

  if (variant === 'auth') {
    return (
      <div className={`flex flex-col items-center ${className}`}>
        <div className="w-24 h-24 rounded-xl overflow-hidden bg-[#111214] border border-[#1B5138]/50 dark:border-[#2A2A2A]">
          <img
            src={BRAND_ASSETS.logo}
            alt="dFlix+"
            className="w-full h-full object-contain"
          />
        </div>
      </div>
    );
  }

  if (variant === 'loader') {
    return (
      <div className={`w-16 h-16 rounded-xl overflow-hidden bg-[#111214] border border-[#FF7A00]/40 ${className}`}>
        <img
          src={BRAND_ASSETS.logo}
          alt="dFlix+"
          className="w-full h-full object-contain"
        />
      </div>
    );
  }

  const sizeClass =
    variant === 'admin'
      ? 'w-9 h-9 rounded-lg'
      : variant === 'footer'
        ? 'w-9 h-9 rounded-lg'
        : 'w-9 h-9 sm:w-10 sm:h-10 rounded-lg';

  return (
    <span className={`inline-flex items-center gap-2.5 whitespace-nowrap shrink-0 select-none ${className}`}>
      <span className={`${sizeClass} overflow-hidden bg-[#111214] shrink-0 block border border-white/10`}>
        <img
          src={BRAND_ASSETS.logo}
          alt="dFlix+ logo"
          className="w-full h-full object-contain"
        />
      </span>
      <span className="font-display font-bold text-xl tracking-tight leading-none">
        <span className="text-[#081F16] dark:text-white">dFlix</span>
        <span className="text-[#FF7A00]">+</span>
      </span>
    </span>
  );
};
