import React from 'react';
import { RefreshCw, RotateCcw, ShieldAlert } from 'lucide-react';

interface ErrorBoundaryProps {
  children: React.ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

export async function clearHopPicCachesAndReload(): Promise<void> {
  try {
    if ('serviceWorker' in navigator) {
      const regs = await navigator.serviceWorker.getRegistrations();
      await Promise.all(regs.map((reg) => reg.unregister()));
    }
    if ('caches' in window) {
      const keys = await window.caches.keys();
      await Promise.all(keys.map((key) => window.caches.delete(key)));
    }
  } catch {
    // Proceed to hard reload even if browser restricts SW/CacheStorage API
  }
  window.location.reload();
}

export class ErrorBoundary extends React.Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false, errorMessage: '' };
  }

  static getDerivedStateFromError(error: unknown): ErrorBoundaryState {
    const message =
      error instanceof Error && error.message
        ? error.message
        : 'An unexpected rendering issue interrupted HopPic.';
    return {
      hasError: true,
      errorMessage: message,
    };
  }

  componentDidCatch(error: unknown, info: React.ErrorInfo): void {
    console.error('[HopPic ErrorBoundary]', error, info.componentStack);
  }

  render(): React.ReactNode {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <div className="flex min-h-[100dvh] w-full items-center justify-center bg-[#202124] p-6 text-[#E8EAED]">
        <div className="w-full max-w-md rounded-2xl border border-[#3C4043] bg-[#303134] p-6 shadow-2xl">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-amber-500/15 text-amber-300">
              <ShieldAlert className="h-6 w-6" />
            </div>
            <div>
              <h1 className="text-base font-bold text-[#E8EAED]">HopPic needs a quick reload</h1>
              <p className="text-xs text-[#BDC1C6]">Your world. One swipe away.</p>
            </div>
          </div>

          <p className="mt-4 rounded-lg border border-[#3C4043] bg-[#202124] p-3 text-xs leading-relaxed text-[#BDC1C6] break-words">
            {this.state.errorMessage}
          </p>

          <div className="mt-5 flex flex-col gap-2.5 sm:flex-row">
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-lg bg-[#E8EAED] px-4 text-sm font-semibold text-[#202124] hover:bg-white"
            >
              <RefreshCw className="h-4 w-4" />
              <span>Reload App</span>
            </button>
            <button
              type="button"
              onClick={() => void clearHopPicCachesAndReload()}
              className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-lg border border-[#5F6368] bg-[#202124] px-4 text-sm font-medium text-[#E8EAED] hover:bg-[#3C4043]"
            >
              <RotateCcw className="h-4 w-4" />
              <span>Reset App Cache</span>
            </button>
          </div>
        </div>
      </div>
    );
  }
}
