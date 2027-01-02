import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import App from './App.tsx';
import { ErrorBoundary, clearHopPicCachesAndReload } from './components/ErrorBoundary.tsx';
import { checkForNewBuildAndReload, stripVersionQueryParam } from './lib/appVersion.ts';
import './index.css';

declare const __HOPPIC_BUILD_ID__: string;
const CURRENT_BUILD_ID = typeof __HOPPIC_BUILD_ID__ === 'string' ? __HOPPIC_BUILD_ID__ : 'dev';

stripVersionQueryParam();

const RECOVERY_GUARD_KEY = 'hoppic_chunk_recovery_at';

function triggerGuardedAssetRecovery(): void {
  try {
    const last = Number(window.sessionStorage.getItem(RECOVERY_GUARD_KEY) || '0');
    if (Date.now() - last < 15_000) {
      return;
    }
    window.sessionStorage.setItem(RECOVERY_GUARD_KEY, String(Date.now()));
  } catch {
    // Continue even if sessionStorage is disabled
  }
  void clearHopPicCachesAndReload();
}

function isChunkOrAssetLoadError(reasonOrEvent: unknown): boolean {
  const text =
    reasonOrEvent instanceof Error
      ? reasonOrEvent.message
      : typeof reasonOrEvent === 'string'
      ? reasonOrEvent
      : '';
  return /Failed to fetch dynamically imported module|Importing a module script failed|Loading chunk|ChunkLoadError|Unable to preload CSS/i.test(
    text,
  );
}

window.addEventListener('vite:preloadError', (event) => {
  event.preventDefault();
  triggerGuardedAssetRecovery();
});

window.addEventListener('unhandledrejection', (event) => {
  if (isChunkOrAssetLoadError(event.reason)) {
    event.preventDefault();
    triggerGuardedAssetRecovery();
  }
});

const isAndroidWebView =
  typeof navigator !== 'undefined' && /HopPicAndroid/i.test(navigator.userAgent || '');

if (isAndroidWebView && typeof document !== 'undefined') {
  document.documentElement.classList.add('hp-android-webview');
}

// Clean up legacy dev SWs and disable SW inside the native Android WebView shell
// to prevent stale Workbox chunk deadlocks or reload loops that produce a blank screen.
if ((import.meta.env.DEV || isAndroidWebView) && 'serviceWorker' in navigator) {
  void navigator.serviceWorker
    .getRegistrations()
    .then((regs) => {
      if (regs.length === 0) return;
      return Promise.all(regs.map((r) => r.unregister())).then(() => {
        if ('caches' in window) {
          return caches.keys().then((keys) => Promise.all(keys.map((k) => caches.delete(k))));
        }
      });
    })
    .catch(() => {});
} else if (import.meta.env.PROD) {
  const runFreshnessCheck = () => {
    void checkForNewBuildAndReload(CURRENT_BUILD_ID);
  };

  // Check immediately on boot, whenever the user returns to the tab, and every 60s
  runFreshnessCheck();
  window.addEventListener('focus', runFreshnessCheck);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') {
      runFreshnessCheck();
    }
  });
  window.setInterval(runFreshnessCheck, 60_000);

  if ('serviceWorker' in navigator) {
    let refreshing = false;
    const hadController = Boolean(navigator.serviceWorker.controller);
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (!hadController || refreshing) return;
      refreshing = true;
      window.location.reload();
    });

    const updateSW = registerSW({
      immediate: true,
      onRegisteredSW(_swUrl, reg) {
        if (!reg) return;
        const pingUpdate = () => {
          void reg.update().catch(() => {});
        };
        window.addEventListener('focus', pingUpdate);
        document.addEventListener('visibilitychange', () => {
          if (document.visibilityState === 'visible') pingUpdate();
        });
        window.setInterval(pingUpdate, 60_000);
      },
      onNeedRefresh() {
        void updateSW(true);
      },
      onRegisterError(err) {
        console.warn('[HopPic PWA] Service worker registration skipped:', err);
      },
    });
  }
}

const rootEl = document.getElementById('root');
if (!rootEl) {
  throw new Error('Root element #root not found in document.');
}

createRoot(rootEl).render(
  <StrictMode>
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  </StrictMode>,
);
