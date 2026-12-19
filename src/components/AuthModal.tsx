import React from 'react';
import { RefreshCw, ShieldCheck, X } from 'lucide-react';
import { BrandLogo } from './BrandLogo';
import { useAuth } from '../context/AuthContext';
import { useI18n } from '../i18n/i18nContext';
import { safeAvatarUrl } from '../lib/sanitize';

interface AuthModalProps {
  open: boolean;
  onClose: () => void;
}

export const AuthModal: React.FC<AuthModalProps> = ({ open, onClose }) => {
  const {
    signInWithGoogle,
    isSigningIn,
    authError,
    isDeltaEnv,
    deltaUser,
    deltaAuthState,
    deltaAuthError,
    startDeltaAuth,
  } = useAuth();
  const { t } = useI18n();

  if (!open) return null;

  const handleSignIn = async () => {
    await signInWithGoogle();
    onClose();
  };

  const handleDeltaRetry = async () => {
    await startDeltaAuth();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-modal-title"
    >
      <div className="relative w-full max-w-md rounded-xl bg-[#FFFFFF] dark:bg-[#181818] border border-[#DDE4E0] dark:border-[#2A2A2A] p-7 sm:p-8 shadow-2xl">
        <button
          type="button"
          onClick={onClose}
          aria-label={t('action.close')}
          className="absolute top-4 end-4 p-2 rounded-lg text-[#3A5448] dark:text-[#B3B3B3] hover:bg-[#F4F6F5] dark:hover:bg-[#202020] transition-colors"
        >
          <X className="w-5 h-5" />
        </button>

        <BrandLogo variant="auth" className="mb-5" />

        <h2
          id="auth-modal-title"
          className="text-center font-display text-2xl font-bold text-[#081F16] dark:text-white"
        >
          {isDeltaEnv ? 'Delta Account' : t('auth.title')}
        </h2>
        <p className="mt-2 text-center text-sm text-[#3A5448] dark:text-[#B3B3B3] leading-relaxed">
          {isDeltaEnv
            ? 'Authenticate securely using your Delta Account inside the Mini App.'
            : t('auth.subtitle')}
        </p>

        {isDeltaEnv ? (
          <div className="mt-5 space-y-4">
            {deltaAuthState === 'authenticated' && deltaUser ? (
              <div className="rounded-lg border border-green-500/30 bg-green-500/10 p-4 text-center space-y-2">
                {safeAvatarUrl(deltaUser.avatar) ? (
                  <img
                    src={safeAvatarUrl(deltaUser.avatar)}
                    alt={deltaUser.username}
                    referrerPolicy="no-referrer"
                    className="w-14 h-14 mx-auto rounded-full object-cover border-2 border-[#FF7A00]"
                  />
                ) : (
                  <span className="w-14 h-14 mx-auto rounded-full bg-[#123D2A] dark:bg-[#202020] text-white text-lg font-bold flex items-center justify-center border-2 border-[#FF7A00]">
                    {(deltaUser.username || deltaUser.did || 'D').charAt(0).toUpperCase()}
                  </span>
                )}
                <div className="inline-flex items-center gap-1.5 text-sm font-semibold text-green-700 dark:text-green-400">
                  <ShieldCheck className="w-4 h-4" />
                  <span>Verified</span>
                </div>
                <p className="text-base font-bold text-[#081F16] dark:text-white">
                  {deltaUser.username}
                </p>
                <p className="text-xs font-mono text-[#3A5448] dark:text-[#B3B3B3]">
                  DID: {deltaUser.did}
                </p>
                {deltaUser.uid && (
                  <p className="text-xs font-mono text-[#3A5448] dark:text-[#B3B3B3]">
                    UID: {deltaUser.uid}
                  </p>
                )}
                {deltaUser.balance && (
                  <p className="text-xs font-mono text-[#3A5448] dark:text-[#B3B3B3]">
                    Balance: {deltaUser.balance}
                  </p>
                )}
              </div>
            ) : (
              <>
                {deltaAuthError && (
                  <div className="p-3 rounded-lg bg-red-500/10 border border-red-500/30 text-xs text-red-600 dark:text-red-300 leading-relaxed">
                    {deltaAuthError}
                  </div>
                )}
                <button
                  type="button"
                  disabled={deltaAuthState === 'authenticating'}
                  onClick={() => void handleDeltaRetry()}
                  className="w-full flex items-center justify-center gap-2.5 px-5 py-3 rounded-lg bg-[#FF7A00] hover:bg-[#E56D00] disabled:opacity-60 text-white font-semibold text-sm transition-colors"
                >
                  <RefreshCw className={`w-4 h-4 ${deltaAuthState === 'authenticating' ? 'animate-spin' : ''}`} />
                  {deltaAuthState === 'authenticating'
                    ? 'Verifying Delta Account...'
                    : deltaAuthState === 'idle'
                      ? 'Continue with Delta'
                      : 'Retry Delta Sign-In'}
                </button>
              </>
            )}
          </div>
        ) : (
          <>
            {authError && (
              <div className="mt-4 p-3 rounded-lg bg-red-500/10 border border-red-500/30 text-xs text-red-600 dark:text-red-300">
                {authError}
              </div>
            )}

            <button
              type="button"
              disabled={isSigningIn}
              onClick={handleSignIn}
              className="mt-6 w-full flex items-center justify-center gap-3 px-5 py-3 rounded-lg bg-[#FF7A00] hover:bg-[#E56D00] disabled:opacity-60 text-white font-semibold text-sm transition-colors"
            >
              <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                <path
                  fill="currentColor"
                  d="M21.35 11.1H12v2.92h5.35c-.24 1.4-1.56 4.1-5.35 4.1-3.22 0-5.84-2.67-5.84-5.95s2.62-5.95 5.84-5.95c1.83 0 3.06.78 3.76 1.45l2.56-2.47C16.69 3.69 14.56 2.8 12 2.8 6.92 2.8 2.8 6.92 2.8 12s4.12 9.2 9.2 9.2c5.31 0 8.83-3.73 8.83-8.98 0-.6-.06-1.06-.14-1.12Z"
                />
              </svg>
              {isSigningIn ? t('loading.app') : t('auth.googleBtn')}
            </button>
          </>
        )}

        <div className="mt-6 text-center space-y-1">
          <p className="font-display text-base sm:text-lg font-bold tracking-tight text-[#FF7A00]">
            Welcome to dFlix+
          </p>
          <p className="text-xs sm:text-sm font-medium text-[#3A5448] dark:text-white/85">
            Entertainment Without Limits.
          </p>
        </div>
      </div>
    </div>
  );
};
