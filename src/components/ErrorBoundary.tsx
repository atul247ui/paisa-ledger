import React from 'react';
import { getFirebaseUpgradeUrl } from '@/src/lib/firebase';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
  isQuotaError: boolean;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '', isQuotaError: false };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    const raw = error?.message || 'An unexpected error occurred.';
    const isQuotaError = raw.includes('Quota exceeded') || raw.includes('free tier database');
    let parsedMessage = raw;
    try {
      const json = JSON.parse(raw);
      if (json?.error) {
        parsedMessage = `${json.operationType || 'Operation'} failed: ${json.error}`;
      }
    } catch {
      // keep raw message
    }
    return {
      hasError: true,
      message: parsedMessage,
      isQuotaError,
    };
  }

  componentDidCatch(error: Error): void {
    console.error('Application ErrorBoundary:', error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#141916] flex items-center justify-center p-6">
          <div className="max-w-md w-full bg-[#1C221E] border border-[#2B352F] rounded-xl p-6 space-y-4">
            <h1 className="font-display text-lg font-semibold text-[#EFEAE0]">
              Something interrupted your workspace
            </h1>
            <p className="text-sm text-[#949D96] leading-relaxed">{this.state.message}</p>
            {this.state.isQuotaError && (
              <p className="text-xs text-[#949D96] leading-relaxed">
                Daily free-tier Firestore quota resets at midnight Pacific. View details in the{' '}
                <a
                  href={getFirebaseUpgradeUrl()}
                  target="_blank"
                  rel="noreferrer"
                  className="text-[#A5D882] underline font-medium"
                >
                  Firebase Console
                </a>
                .
              </p>
            )}
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-4 py-2 text-sm font-medium text-[#121A14] bg-[#9AD174] rounded-lg hover:bg-[#AEDB8D] transition-colors cursor-pointer"
            >
              Reload Page
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
