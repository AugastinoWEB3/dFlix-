import React, { useEffect, useState, useRef } from 'react';
import {
  Home,
  Film,
  Tv,
  Video,
  Newspaper,
  Bookmark,
  Search,
  Bell,
  Settings,
  Shield,
  Crown,
  LogOut,
  Menu,
  X,
  User as UserIcon,
} from 'lucide-react';
import { BrandLogo } from './BrandLogo';
import { useAuth } from '../context/AuthContext';
import { useI18n } from '../i18n/i18nContext';
import { safeUrl } from '../lib/sanitize';
import type { AppRoute } from '../types';

interface LayoutProps {
  route: AppRoute;
  onNavigate: (route: AppRoute) => void;
  unreadCount: number;
  onOpenAuth: () => void;
  children: React.ReactNode;
}

export const Layout: React.FC<LayoutProps> = ({
  route,
  onNavigate,
  unreadCount,
  onOpenAuth,
  children,
}) => {
  const {
    user,
    profile,
    deltaUser,
    isDeltaEnv,
    canAccessAdminStudio,
    effectiveDisplayName,
    logout,
  } = useAuth();
  const hasActiveAccount = Boolean(user || deltaUser);
  const headerAvatarUrl =
    isDeltaEnv && deltaUser
      ? safeUrl(deltaUser.avatar || profile?.photoURL || user?.photoURL || '')
      : safeUrl(profile?.photoURL || user?.photoURL || '');
  const { t } = useI18n();
  const [scrolled, setScrolled] = useState(false);
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    const onClickOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setUserMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', onClickOutside);
    return () => document.removeEventListener('mousedown', onClickOutside);
  }, []);

  const navItems: { key: AppRoute['page']; label: string; route: AppRoute }[] = [
    { key: 'home', label: t('nav.home'), route: { page: 'home' } },
    { key: 'movies', label: t('nav.movies'), route: { page: 'movies' } },
    { key: 'series', label: t('nav.series'), route: { page: 'series' } },
    { key: 'videos', label: t('nav.videos'), route: { page: 'videos' } },
    { key: 'news', label: t('nav.news'), route: { page: 'news' } },
    { key: 'my-list', label: t('nav.myList'), route: { page: 'my-list' } },
  ];

  const isNavActive = (key: AppRoute['page']): boolean => {
    if (route.page === key) return true;
    if (key === 'movies' && route.page === 'movie-detail') return true;
    if (key === 'series' && route.page === 'series-detail') return true;
    if (key === 'videos' && route.page === 'video-detail') return true;
    if (key === 'news' && route.page === 'news-detail') return true;
    return false;
  };

  const isHeroOverlay = route.page === 'home' && !scrolled;

  return (
    <div className="min-h-screen flex flex-col bg-[#FFFFFF] dark:bg-[#0B0B0B] text-[#081F16] dark:text-white transition-colors duration-200">
      {/* Top Navigation Bar — clean 3-zone contract */}
      <header
        className={`fixed top-0 inset-x-0 z-40 h-16 transition-colors duration-200 ${
          isHeroOverlay
            ? 'bg-gradient-to-b from-[#04110C]/85 via-[#04110C]/45 dark:from-[#0B0B0B]/90 dark:via-[#0B0B0B]/45 to-transparent border-b border-transparent'
            : 'bg-[#FFFFFF]/95 dark:bg-[#0B0B0B]/95 backdrop-blur-md border-b border-[#DDE4E0] dark:border-[#2A2A2A]/70'
        }`}
      >
        <div className="max-w-[1440px] mx-auto h-full px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-6 lg:gap-8">
          {/* Zone 1: Official Brand Logo */}
          <button
            type="button"
            onClick={() => onNavigate({ page: 'home' })}
            className="focus-visible:outline-none shrink-0"
            aria-label="dFlix+ Home"
          >
            <span className={isHeroOverlay ? '[&_.text-\\[\\#081F16\\]]:text-white' : ''}>
              <BrandLogo variant="header" />
            </span>
          </button>

          {/* Zone 2: Clean Single-Line Nav Links */}
          <nav
            aria-label="Primary"
            className="hidden md:flex items-center gap-5 lg:gap-7 overflow-x-auto rail-scroll"
          >
            {navItems.map((item) => {
              const active = isNavActive(item.key);
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => onNavigate(item.route)}
                  className={`relative py-1 text-sm font-medium whitespace-nowrap shrink-0 transition-colors ${
                    active
                      ? 'text-[#FF7A00]'
                      : isHeroOverlay
                        ? 'text-white/90 hover:text-white'
                        : 'text-[#3A5448] dark:text-[#B3B3B3] hover:text-[#081F16] dark:hover:text-white'
                  }`}
                >
                  {item.label}
                  {active && (
                    <span className="absolute -bottom-0.5 inset-x-0 h-0.5 bg-[#FF7A00] rounded-full" />
                  )}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: Primary User Action Zone */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <button
              type="button"
              onClick={() => onNavigate({ page: 'search' })}
              aria-label={t('nav.search')}
              className={`p-2 rounded-lg transition-colors shrink-0 ${
                route.page === 'search'
                  ? 'text-[#FF7A00] bg-[#FF7A00]/10'
                  : isHeroOverlay
                    ? 'text-white/90 hover:bg-white/10'
                    : 'text-[#3A5448] dark:text-[#B3B3B3] hover:bg-[#F4F6F5] dark:hover:bg-[#202020]'
              }`}
            >
              <Search className="w-5 h-5" />
            </button>

            <button
              type="button"
              onClick={() => onNavigate({ page: 'notifications' })}
              aria-label={t('nav.notifications')}
              className={`relative p-2 rounded-lg transition-colors shrink-0 ${
                route.page === 'notifications'
                  ? 'text-[#FF7A00] bg-[#FF7A00]/10'
                  : isHeroOverlay
                    ? 'text-white/90 hover:bg-white/10'
                    : 'text-[#3A5448] dark:text-[#B3B3B3] hover:bg-[#F4F6F5] dark:hover:bg-[#202020]'
              }`}
            >
              <Bell className="w-5 h-5" />
              {unreadCount > 0 && (
                <span className="absolute top-1 end-1 min-w-[16px] h-4 px-1 rounded-full bg-[#FF7A00] text-white font-mono text-[10px] font-semibold flex items-center justify-center tabular-nums">
                  {unreadCount > 9 ? '9+' : unreadCount}
                </span>
              )}
            </button>

            {hasActiveAccount ? (
              <div className="relative" ref={menuRef}>
                <button
                  type="button"
                  onClick={() => setUserMenuOpen((prev) => !prev)}
                  aria-label={t('nav.profile')}
                  className="flex items-center gap-2 p-1 rounded-lg hover:bg-black/5 dark:hover:bg-white/10 transition-colors shrink-0"
                >
                  {headerAvatarUrl ? (
                    <img
                      src={headerAvatarUrl}
                      alt={effectiveDisplayName}
                      referrerPolicy="no-referrer"
                      className="w-8 h-8 rounded-full object-cover border border-[#FF7A00]/60"
                    />
                  ) : (
                    <span className="w-8 h-8 rounded-full bg-[#123D2A] dark:bg-[#202020] text-white text-xs font-semibold flex items-center justify-center border border-[#FF7A00]/60">
                      {(effectiveDisplayName || user?.email || 'U').charAt(0).toUpperCase()}
                    </span>
                  )}
                </button>

                {userMenuOpen && (
                  <div className="absolute end-0 mt-2 w-60 rounded-xl bg-[#FFFFFF] dark:bg-[#181818] border border-[#DDE4E0] dark:border-[#2A2A2A] shadow-xl py-1.5 z-50">
                    <div className="px-4 py-2.5 border-b border-[#DDE4E0] dark:border-[#2A2A2A]">
                      <p className="text-sm font-semibold text-[#081F16] dark:text-white truncate">
                        {effectiveDisplayName}
                      </p>
                      <p className="text-xs text-[#3A5448] dark:text-[#B3B3B3] truncate font-mono">
                        {isDeltaEnv && deltaUser ? `DID: ${deltaUser.did}` : user?.email}
                      </p>
                      {profile?.vipStatus && profile.vipStatus !== 'none' && profile.vipStatus !== 'expired' && (
                        <p className="mt-1 inline-flex items-center gap-1 text-[11px] font-semibold text-[#FF7A00]">
                          <Crown className="w-3 h-3" />
                          {t('vip.statusActive')}
                        </p>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setUserMenuOpen(false);
                        onNavigate({ page: 'my-list' });
                      }}
                      className="w-full px-4 py-2.5 text-sm text-start flex items-center gap-2.5 hover:bg-[#F4F6F5] dark:hover:bg-[#202020] transition-colors"
                    >
                      <Bookmark className="w-4 h-4 text-[#FF7A00]" />
                      {t('nav.myList')}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setUserMenuOpen(false);
                        onNavigate({ page: 'vip' });
                      }}
                      className="w-full px-4 py-2.5 text-sm text-start flex items-center gap-2.5 hover:bg-[#F4F6F5] dark:hover:bg-[#202020] transition-colors"
                    >
                      <Crown className="w-4 h-4 text-[#FF7A00]" />
                      {t('nav.vip')}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setUserMenuOpen(false);
                        onNavigate({ page: 'settings' });
                      }}
                      className="w-full px-4 py-2.5 text-sm text-start flex items-center gap-2.5 hover:bg-[#F4F6F5] dark:hover:bg-[#202020] transition-colors"
                    >
                      <Settings className="w-4 h-4 text-[#FF7A00]" />
                      {t('nav.settings')}
                    </button>
                    {canAccessAdminStudio && (
                      <button
                        type="button"
                        onClick={() => {
                          setUserMenuOpen(false);
                          onNavigate({ page: 'admin', section: 'overview' });
                        }}
                        className="w-full px-4 py-2.5 text-sm text-start font-medium text-[#FF7A00] flex items-center gap-2.5 hover:bg-[#FF7A00]/10 transition-colors border-t border-[#DDE4E0] dark:border-[#2A2A2A] mt-1"
                      >
                        <Shield className="w-4 h-4" />
                        {t('admin.title')}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={async () => {
                        setUserMenuOpen(false);
                        await logout();
                      }}
                      className="w-full px-4 py-2.5 text-sm text-start flex items-center gap-2.5 text-red-600 dark:text-red-400 hover:bg-red-500/10 transition-colors border-t border-[#DDE4E0] dark:border-[#2A2A2A] mt-1"
                    >
                      <LogOut className="w-4 h-4" />
                      {t('nav.signOut')}
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => onNavigate({ page: 'settings' })}
                  aria-label={t('nav.settings')}
                  className={`hidden sm:inline-flex p-2 rounded-lg transition-colors ${
                    isHeroOverlay
                      ? 'text-white/90 hover:bg-white/10'
                      : 'text-[#3A5448] dark:text-[#B3B3B3] hover:bg-[#F4F6F5] dark:hover:bg-[#202020]'
                  }`}
                >
                  <Settings className="w-5 h-5" />
                </button>
                <button
                  type="button"
                  onClick={onOpenAuth}
                  className="px-4 py-2 rounded-lg bg-[#FF7A00] hover:bg-[#E56D00] text-white text-sm font-semibold whitespace-nowrap shrink-0 transition-colors"
                >
                  {t('nav.signIn')}
                </button>
              </div>
            )}
          </div>
        </div>
      </header>

      {/* Main Content Viewport */}
      <main className={`flex-1 pb-20 md:pb-0 ${route.page === 'home' ? '' : 'pt-16'}`}>
        {children}
      </main>

      {/* Clean Minimal Footer (desktop & scrolled mobile) */}
      <footer className="hidden md:block border-t border-[#DDE4E0] dark:border-[#2A2A2A]/70 bg-[#F4F6F5] dark:bg-[#111111] mt-16">
        <div className="max-w-[1440px] mx-auto px-6 lg:px-8 py-10 flex flex-col lg:flex-row items-start lg:items-center justify-between gap-6">
          <div className="space-y-2">
            <BrandLogo variant="footer" />
            <p className="text-xs text-[#3A5448] dark:text-[#B3B3B3] max-w-md">
              {t('home.welcomeTag')} · Movies, TV Series, Videos &amp; News.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-xs text-[#3A5448] dark:text-[#B3B3B3]">
            <button type="button" onClick={() => onNavigate({ page: 'movies' })} className="hover:text-[#FF7A00] transition-colors">
              {t('nav.movies')}
            </button>
            <button type="button" onClick={() => onNavigate({ page: 'series' })} className="hover:text-[#FF7A00] transition-colors">
              {t('nav.series')}
            </button>
            <button type="button" onClick={() => onNavigate({ page: 'videos' })} className="hover:text-[#FF7A00] transition-colors">
              {t('nav.videos')}
            </button>
            <button type="button" onClick={() => onNavigate({ page: 'news' })} className="hover:text-[#FF7A00] transition-colors">
              {t('nav.news')}
            </button>
            <button type="button" onClick={() => onNavigate({ page: 'vip' })} className="hover:text-[#FF7A00] transition-colors">
              {t('nav.vip')}
            </button>
            <button type="button" onClick={() => onNavigate({ page: 'settings', tab: 'about' })} className="hover:text-[#FF7A00] transition-colors">
              {t('settings.about')}
            </button>
            <button type="button" onClick={() => onNavigate({ page: 'settings', tab: 'terms' })} className="hover:text-[#FF7A00] transition-colors">
              {t('settings.terms')}
            </button>
            <button type="button" onClick={() => onNavigate({ page: 'settings', tab: 'privacyPolicy' })} className="hover:text-[#FF7A00] transition-colors">
              {t('settings.privacyPolicy')}
            </button>
            {canAccessAdminStudio && (
              <button
                type="button"
                onClick={() => onNavigate({ page: 'admin', section: 'overview' })}
                className="text-[#FF7A00] font-semibold hover:underline"
              >
                {t('admin.title')}
              </button>
            )}
          </div>
        </div>
        <div className="border-t border-[#DDE4E0] dark:border-[#2A2A2A]/40">
          <div className="max-w-[1440px] mx-auto px-6 lg:px-8 py-4 text-xs text-[#3A5448] dark:text-[#B3B3B3] flex items-center justify-between">
            <span>&copy; {new Date().getFullYear()} dFlix+. All rights reserved.</span>
          </div>
        </div>
      </footer>

      {/* Mobile Bottom Navigation Bar (compact height <= 15% mobile viewport) */}
      <nav
        aria-label="Mobile navigation"
        className="md:hidden fixed bottom-0 inset-x-0 z-40 bg-[#FFFFFF]/95 dark:bg-[#111111]/95 backdrop-blur-md border-t border-[#DDE4E0] dark:border-[#2A2A2A] safe-bottom"
      >
        <div className="grid grid-cols-5 h-14">
          {[
            { key: 'home' as const, label: t('nav.home'), icon: Home, target: { page: 'home' } as AppRoute },
            { key: 'movies' as const, label: t('nav.movies'), icon: Film, target: { page: 'movies' } as AppRoute },
            { key: 'series' as const, label: t('nav.series'), icon: Tv, target: { page: 'series' } as AppRoute },
            { key: 'news' as const, label: t('nav.news'), icon: Newspaper, target: { page: 'news' } as AppRoute },
          ].map((item) => {
            const active = isNavActive(item.key);
            const Icon = item.icon;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => {
                  setMobileDrawerOpen(false);
                  onNavigate(item.target);
                }}
                className={`flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium transition-colors ${
                  active ? 'text-[#FF7A00]' : 'text-[#3A5448] dark:text-[#B3B3B3]'
                }`}
              >
                <Icon className="w-5 h-5" />
                <span className="truncate max-w-[64px]">{item.label}</span>
              </button>
            );
          })}
          <button
            type="button"
            onClick={() => setMobileDrawerOpen(true)}
            className={`flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium transition-colors ${
              mobileDrawerOpen || route.page === 'videos' || route.page === 'my-list' || route.page === 'settings'
                ? 'text-[#FF7A00]'
                : 'text-[#3A5448] dark:text-[#B3B3B3]'
            }`}
          >
            <Menu className="w-5 h-5" />
            <span>{t('nav.more')}</span>
          </button>
        </div>
      </nav>

      {/* Mobile "More" Drawer */}
      {mobileDrawerOpen && (
        <div className="md:hidden fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-end">
          <div className="w-full rounded-t-2xl bg-[#FFFFFF] dark:bg-[#181818] border-t border-[#DDE4E0] dark:border-[#2A2A2A] p-5 pb-8 space-y-1">
            <div className="flex items-center justify-between pb-3 mb-2 border-b border-[#DDE4E0] dark:border-[#2A2A2A]">
              <BrandLogo variant="header" />
              <button
                type="button"
                onClick={() => setMobileDrawerOpen(false)}
                aria-label={t('action.close')}
                className="p-2 rounded-lg hover:bg-[#F4F6F5] dark:hover:bg-[#202020]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            {[
              { label: t('nav.videos'), icon: Video, target: { page: 'videos' } as AppRoute },
              { label: t('nav.myList'), icon: Bookmark, target: { page: 'my-list' } as AppRoute },
              { label: t('nav.search'), icon: Search, target: { page: 'search' } as AppRoute },
              { label: t('nav.notifications'), icon: Bell, target: { page: 'notifications' } as AppRoute },
              { label: t('nav.vip'), icon: Crown, target: { page: 'vip' } as AppRoute },
              { label: t('nav.settings'), icon: Settings, target: { page: 'settings' } as AppRoute },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.label}
                  type="button"
                  onClick={() => {
                    setMobileDrawerOpen(false);
                    onNavigate(item.target);
                  }}
                  className="w-full flex items-center gap-3 px-3 py-3 rounded-lg text-sm font-medium hover:bg-[#F4F6F5] dark:hover:bg-[#202020] transition-colors"
                >
                  <Icon className="w-5 h-5 text-[#FF7A00]" />
                  {item.label}
                </button>
              );
            })}
            {canAccessAdminStudio && (
              <button
                type="button"
                onClick={() => {
                  setMobileDrawerOpen(false);
                  onNavigate({ page: 'admin', section: 'overview' });
                }}
                className="w-full flex items-center gap-3 px-3 py-3 rounded-lg text-sm font-semibold text-[#FF7A00] hover:bg-[#FF7A00]/10 transition-colors"
              >
                <Shield className="w-5 h-5" />
                {t('admin.title')}
              </button>
            )}
            <div className="pt-2 border-t border-[#DDE4E0] dark:border-[#2A2A2A]">
              {hasActiveAccount ? (
                <button
                  type="button"
                  onClick={async () => {
                    setMobileDrawerOpen(false);
                    await logout();
                  }}
                  className="w-full flex items-center gap-3 px-3 py-3 rounded-lg text-sm font-medium text-red-600 dark:text-red-400"
                >
                  <LogOut className="w-5 h-5" />
                  {t('nav.signOut')}
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setMobileDrawerOpen(false);
                    onOpenAuth();
                  }}
                  className="w-full flex items-center justify-center gap-2 px-4 py-3 rounded-lg bg-[#FF7A00] text-white text-sm font-semibold"
                >
                  <UserIcon className="w-4 h-4" />
                  {t('nav.signIn')}
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
