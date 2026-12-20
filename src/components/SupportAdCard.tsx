import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AlertCircle, CheckCircle2, Loader2, PlayCircle } from 'lucide-react';
import {
  isDeltaRewardedAdSupported,
  resolveDeltaRewardedAdAppId,
} from '../services/deltaAuthService';
import type { DeltaRewardedAdConfig } from '../types';

type AdUiPhase = 'idle' | 'loading' | 'showing' | 'rewarded' | 'error';

interface ActiveAdSession {
  requestId: number;
  clicked: boolean;
  rewardReceived: boolean;
}

// Module-level guard prevents overlapping rewarded ad requests even if Home remounts
let nextAdRequestId = 1;
let globalActiveAdSession: ActiveAdSession | null = null;
const processedRewardRequestIds = new Set<number>();

// Application-level telemetry only (NOT an official settlement or user reward ledger)
const adSessionTelemetry = {
  shownCount: 0,
  clickedCount: 0,
  rewardCallbackCount: 0,
};

const AD_WATCHDOG_TIMEOUT_MS = 90_000;

interface SupportAdCardProps {
  config?: DeltaRewardedAdConfig | null;
}

export const SupportAdCard: React.FC<SupportAdCardProps> = ({ config }) => {
  const [sdkReady, setSdkReady] = useState<boolean>(() => isDeltaRewardedAdSupported());
  const [phase, setPhase] = useState<AdUiPhase>(() =>
    globalActiveAdSession ? 'loading' : 'idle'
  );
  const [feedback, setFeedback] = useState<string>('');
  const mountedRef = useRef(true);
  const watchdogTimerRef = useRef<number | null>(null);
  const resetFeedbackTimerRef = useRef<number | null>(null);

  const clearWatchdog = useCallback(() => {
    if (watchdogTimerRef.current !== null) {
      window.clearTimeout(watchdogTimerRef.current);
      watchdogTimerRef.current = null;
    }
  }, []);

  const clearFeedbackTimer = useCallback(() => {
    if (resetFeedbackTimerRef.current !== null) {
      window.clearTimeout(resetFeedbackTimerRef.current);
      resetFeedbackTimerRef.current = null;
    }
  }, []);

  const finishAdSession = useCallback(
    (requestId: number) => {
      if (globalActiveAdSession?.requestId === requestId) {
        globalActiveAdSession = null;
      }
      clearWatchdog();
    },
    [clearWatchdog]
  );

  // Detect late-injected window.delta SDK via the official deltaReady event + short fallback checks
  useEffect(() => {
    mountedRef.current = true;
    const syncAvailability = () => {
      if (mountedRef.current) {
        setSdkReady(isDeltaRewardedAdSupported());
      }
    };

    syncAvailability();
    window.addEventListener('deltaReady', syncAvailability);
    const t1 = window.setTimeout(syncAvailability, 600);
    const t2 = window.setTimeout(syncAvailability, 1800);

    return () => {
      mountedRef.current = false;
      window.removeEventListener('deltaReady', syncAvailability);
      window.clearTimeout(t1);
      window.clearTimeout(t2);
      clearWatchdog();
      clearFeedbackTimer();
    };
  }, [clearFeedbackTimer, clearWatchdog]);

  const handleWatchAd = useCallback(async () => {
    if (!isDeltaRewardedAdSupported() || typeof window.delta?.showAdPlusReward !== 'function') {
      setSdkReady(false);
      setPhase('error');
      setFeedback('Rewarded ads are only available inside the Delta Mini App.');
      return;
    }

    if (globalActiveAdSession !== null) {
      return;
    }

    clearFeedbackTimer();
    clearWatchdog();

    const requestId = nextAdRequestId++;
    const session: ActiveAdSession = {
      requestId,
      clicked: false,
      rewardReceived: false,
    };
    globalActiveAdSession = session;

    setPhase('loading');
    setFeedback('');

    const showFriendlyError = (msg: string) => {
      if (!mountedRef.current) return;
      setPhase('error');
      setFeedback(msg);
      clearFeedbackTimer();
      resetFeedbackTimerRef.current = window.setTimeout(() => {
        if (mountedRef.current && globalActiveAdSession === null) {
          setPhase('idle');
          setFeedback('');
        }
      }, 6000);
    };

    // Safety timeout prevents permanent loading state if the host WebView never calls onClose/onError
    watchdogTimerRef.current = window.setTimeout(() => {
      if (globalActiveAdSession?.requestId === requestId) {
        finishAdSession(requestId);
        showFriendlyError('Advertisement timed out. Please try again later.');
      }
    }, AD_WATCHDOG_TIMEOUT_MS);

    try {
      const dappId = await resolveDeltaRewardedAdAppId(config?.appId);

      // Guard in case component unmounted or session was cleared while awaiting AppId
      if (globalActiveAdSession?.requestId !== requestId) {
        return;
      }

      if (typeof window.delta?.showAdPlusReward !== 'function') {
        finishAdSession(requestId);
        showFriendlyError('Rewarded ads are currently unavailable in this Delta session.');
        return;
      }

      // Register the official documented adPlusListener callbacks BEFORE calling showAdPlusReward
      window.delta.adPlusListener = {
        onShow() {
          if (globalActiveAdSession?.requestId !== requestId) return;
          adSessionTelemetry.shownCount += 1;
          if (mountedRef.current) {
            setPhase('showing');
            setFeedback('');
          }
        },
        onClick() {
          if (globalActiveAdSession?.requestId !== requestId) return;
          if (!session.clicked) {
            session.clicked = true;
            adSessionTelemetry.clickedCount += 1;
          }
          // Click is NOT treated as ad completion or a reward
        },
        onClose() {
          if (globalActiveAdSession?.requestId !== requestId) return;
          const gotReward = session.rewardReceived;
          finishAdSession(requestId);
          if (!mountedRef.current) return;
          if (gotReward) {
            setPhase('rewarded');
            setFeedback('Thank you for supporting dFlix+!');
            clearFeedbackTimer();
            resetFeedbackTimerRef.current = window.setTimeout(() => {
              if (mountedRef.current && globalActiveAdSession === null) {
                setPhase('idle');
                setFeedback('');
              }
            }, 6000);
          } else {
            // Closing early never claims a reward was earned
            setPhase('idle');
            setFeedback('');
          }
        },
        onError(_errorCode, errorMessage) {
          if (globalActiveAdSession?.requestId !== requestId) return;
          finishAdSession(requestId);
          const cleanDetail =
            typeof errorMessage === 'string' && errorMessage.trim().length > 0 && errorMessage.trim().length <= 120
              ? ` (${errorMessage.trim()})`
              : '';
          showFriendlyError(
            `No advertisement is available right now. Please try again later.${cleanDetail}`
          );
        },
        onReward(_amount) {
          // Only handle reward callback for the active request and deduplicate duplicate firings
          if (globalActiveAdSession?.requestId !== requestId) return;
          if (processedRewardRequestIds.has(requestId)) return;
          processedRewardRequestIds.add(requestId);
          session.rewardReceived = true;

          // Keep bounded telemetry set
          if (processedRewardRequestIds.size > 200) {
            const oldest = processedRewardRequestIds.values().next().value;
            if (typeof oldest === 'number') {
              processedRewardRequestIds.delete(oldest);
            }
          }

          // Frontend callback telemetry only; all Delta USCT points belong strictly to the dFlix+ DApp.
          // Do NOT credit individual users or display any user USCT balance.
          adSessionTelemetry.rewardCallbackCount += 1;

          if (mountedRef.current) {
            setPhase('rewarded');
            setFeedback('Thank you for supporting dFlix+!');
          }
        },
      };

      const maybePromise = window.delta.showAdPlusReward(dappId);
      if (maybePromise && typeof (maybePromise as Promise<unknown>).catch === 'function') {
        (maybePromise as Promise<unknown>).catch(() => {
          if (globalActiveAdSession?.requestId !== requestId) return;
          finishAdSession(requestId);
          showFriendlyError('Unable to open the advertisement right now. Please try again later.');
        });
      }
    } catch {
      if (globalActiveAdSession?.requestId === requestId) {
        finishAdSession(requestId);
      }
      showFriendlyError('Unable to open the advertisement right now. Please try again later.');
    }
  }, [clearFeedbackTimer, clearWatchdog, config?.appId, finishAdSession]);

  const isEnabled = config ? config.enabled && config.showOnHome : true;

  // Hide cleanly outside the supported Delta Mini App environment or when disabled in Admin Studio
  if (!sdkReady || !isEnabled) {
    return null;
  }

  const isBusy = phase === 'loading' || phase === 'showing';

  return (
    <section
      aria-label="Support dFlix+"
      className="rounded-xl border border-[#DDE4E0] dark:border-[#2A2A2A] bg-[#FFFFFF] dark:bg-[#181818] p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-sm"
    >
      <div className="min-w-0 space-y-1">
        <div className="flex items-center gap-2">
          <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-[#FF7A00]/15 text-[#FF7A00] shrink-0">
            <PlayCircle className="w-4 h-4" />
          </span>
          <h2 className="font-display text-base sm:text-lg font-bold text-[#081F16] dark:text-white leading-tight">
            Support dFlix+
          </h2>
        </div>
        <p className="text-xs sm:text-sm text-[#3A5448] dark:text-[#B3B3B3] leading-relaxed sm:ps-10">
          Watch a rewarded advertisement and support the growth of dFlix+.
        </p>
        {feedback && (
          <p
            role="status"
            aria-live="polite"
            className={`text-xs font-medium flex items-center gap-1.5 sm:ps-10 pt-0.5 ${
              phase === 'rewarded'
                ? 'text-emerald-700 dark:text-emerald-400'
                : 'text-red-600 dark:text-red-400'
            }`}
          >
            {phase === 'rewarded' ? (
              <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
            ) : (
              <AlertCircle className="w-3.5 h-3.5 shrink-0" />
            )}
            <span>{feedback}</span>
          </p>
        )}
      </div>

      <button
        type="button"
        disabled={isBusy}
        onClick={() => void handleWatchAd()}
        className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg bg-[#FF7A00] hover:bg-[#E56D00] text-white text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap shrink-0 disabled:opacity-70 disabled:cursor-not-allowed"
      >
        {isBusy ? (
          <>
            <Loader2 className="w-4 h-4 animate-spin shrink-0" />
            <span>{phase === 'showing' ? 'Ad Playing...' : 'Loading Ad...'}</span>
          </>
        ) : (
          <>
            <PlayCircle className="w-4 h-4 shrink-0" />
            <span>Watch Ad</span>
          </>
        )}
      </button>
    </section>
  );
};
