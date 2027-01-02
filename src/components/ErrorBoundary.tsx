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
      <div className="flex min-h-[100dvh] w-full items-center justify-center bg-[#121315] p-6 text-[#F5F6F7]">
        <div className="w-full max-w-md rounded-2xl border border-white/10 bg-[#18191C] p-6 shadow-2xl">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-white/10 text-[#F5F6F7]">
              <ShieldAlert className="h-6 w-6" />
            </div>
            <div>
              <h1 className="text-base font-bold text-[#F5F6F7]">HopPic needs a quick reload</h1>
              <p className="text-xs text-[#9EA3AE]">Your world. One swipe away.</p>
            </div>
          </div>

          <p className="mt-4 rounded-lg border border-white/10 bg-[#121315] p-3 text-xs leading-relaxed text-[#9EA3AE] break-words">
            {this.state.errorMessage}
          </p>

          <div className="mt-5 flex flex-col gap-2.5 sm:flex-row">
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-lg bg-[#F5F6F7] px-4 text-sm font-semibold text-[#121315] hover:bg-white"
            >
              <RefreshCw className="h-4 w-4" />
              <span>Reload App</span>
            </button>
            <button
              type="button"
              onClick={() => void clearHopPicCachesAndReload()}
              className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-lg border border-white/15 bg-[#121315] px-4 text-sm font-medium text-[#F5F6F7] hover:bg-[#23262B]"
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
