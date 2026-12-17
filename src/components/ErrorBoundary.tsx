import React from 'react';
import { AlertTriangle, RefreshCw, ExternalLink } from 'lucide-react';
import { BRAND_ASSETS } from '../types';
import { getQuotaUpgradeUrl } from '../lib/firebase';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
  isQuota: boolean;
  isPermission: boolean;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, ErrorBoundaryState> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '', isQuota: false, isPermission: false };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    const raw = error?.message || 'Unexpected application error.';
    const lower = raw.toLowerCase();
    const isQuota = lower.includes('quota exceeded');
    const isPermission = lower.includes('permission') || lower.includes('insufficient');
    let friendly = raw;
    try {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed.error === 'string') {
        friendly = `${parsed.error}${parsed.path ? ` (${parsed.operationType} on ${parsed.path})` : ''}`;
      }
    } catch {
      // Not JSON formatted
    }
    return {
      hasError: true,
      message: friendly,
      isQuota,
      isPermission,
    };
  }

  componentDidCatch(error: Error): void {
    console.error('dFlix+ ErrorBoundary caught:', error);
  }

  render() {
    if (!this.state.hasError) return this.props.children;
    return (
      <div className="min-h-screen flex items-center justify-center p-6 bg-[#FFFFFF] dark:bg-[#0B0B0B] text-[#081F16] dark:text-white">
        <div className="max-w-lg w-full border border-[#DDE4E0] dark:border-[#2A2A2A] bg-[#F4F6F5] dark:bg-[#181818] rounded-xl p-8 text-center">
          <img
            src={BRAND_ASSETS.logo}
            alt="dFlix+"
            className="w-16 h-16 mx-auto mb-5 rounded-lg object-contain bg-[#111214]"
          />
          <div className="inline-flex items-center justify-center w-10 h-10 rounded-full bg-[#FF7A00]/15 text-[#FF7A00] mb-4">
            <AlertTriangle className="w-5 h-5" />
          </div>
          <h1 className="text-xl font-bold mb-2">
            {this.state.isQuota
              ? 'Daily Database Quota Reached'
              : this.state.isPermission
                ? 'Access Permission Denied'
                : 'Something Went Wrong'}
          </h1>
          <p className="text-sm text-[#3A5448] dark:text-[#B3B3B3] mb-5 break-words">
            {this.state.isQuota
              ? 'Free daily Firestore read/write limits reset at midnight Pacific time. Detailed limits are available under the Spark plan column for Cloud Firestore Enterprise.'
              : this.state.message}
          </p>
          <div className="flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => {
                this.setState({ hasError: false, message: '', isQuota: false, isPermission: false });
                window.location.reload();
              }}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#FF7A00] hover:bg-[#E56D00] text-white text-sm font-semibold transition-colors"
            >
              <RefreshCw className="w-4 h-4" />
              Reload App
            </button>
            {this.state.isQuota && (
              <a
                href={getQuotaUpgradeUrl()}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border border-[#1B5138] dark:border-[#2A2A2A] text-sm font-medium hover:bg-[#1B5138]/20 dark:hover:bg-[#202020] transition-colors"
              >
                Open Firebase Console
                <ExternalLink className="w-4 h-4" />
              </a>
            )}
          </div>
        </div>
      </div>
    );
  }
}
