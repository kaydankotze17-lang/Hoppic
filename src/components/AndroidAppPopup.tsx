import React, { useEffect, useMemo, useState } from 'react';
import { CheckCircle2, Download, ExternalLink, Globe, ShieldCheck, Smartphone, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import type { AppDistributionInfo, AppInstallerEntry, VisitorPlatform } from '../shared/types';
import { detectVisitorPlatform, formatFileSizeLabel } from '../shared/videoRules';
import { HopPicLogo } from './HopPicLogo';

interface AndroidAppPopupProps {
  modalOpen: boolean;
  onOpenModal: () => void;
  onCloseModal: () => void;
  suppressBannerOnMobile?: boolean;
}

const DISMISS_KEY = 'hoppic_app_popup_dismissed';
const POPUP_DELAY_MS = 25_000;

export const AndroidAppPopup: React.FC<AndroidAppPopupProps> = ({
  modalOpen,
  onOpenModal,
  onCloseModal,
  suppressBannerOnMobile = false,
}) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [dismissed, setDismissed] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem(DISMISS_KEY) === 'true';
    } catch {
      return false;
    }
  });
  const [delayElapsed, setDelayElapsed] = useState(false);
  const [appInfo, setAppInfo] = useState<AppDistributionInfo | null>(null);
  const [installNotice, setInstallNotice] = useState<string | null>(null);

  const visitorPlatform: VisitorPlatform = useMemo(() => {
    if (typeof navigator === 'undefined') return 'other';
    return detectVisitorPlatform(navigator.userAgent);
  }, []);

  const isNativeWrapper = useMemo(() => {
    if (typeof navigator === 'undefined') return false;
    return /HopPicAndroid|HopPicIOS|\bElectron\//i.test(navigator.userAgent || '');
  }, []);

  // Wait before offering the app-promotion popup (skip when already inside a native/desktop app)
  useEffect(() => {
    if (dismissed || isInstalled || isNativeWrapper) return;
    const timer = window.setTimeout(() => {
      setDelayElapsed(true);
    }, POPUP_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, [dismissed, isInstalled, isNativeWrapper]);

  useEffect(() => {
    if (!modalOpen && (!delayElapsed || dismissed)) return;
    fetch('/api/apps')
      .then((r) => (r.ok ? r.json() : null))
      .then((data: AppDistributionInfo | null) => {
        if (data?.apps) setAppInfo(data);
      })
      .catch(() => {});
  }, [modalOpen, delayElapsed, dismissed]);

  function handleDismissBanner() {
    setDismissed(true);
    try {
      window.localStorage.setItem(DISMISS_KEY, 'true');
    } catch {
      // ignore storage errors
    }
  }

  async function handleInstallNow() {
    setInstallNotice(null);
    if (isInstallable) {
      const ok = await install();
      if (ok) {
        setInstallNotice('HopPic was added to your device.');
        handleDismissBanner();
      }
      return;
    }
    setInstallNotice(
      isIOS
        ? 'In Safari on iPhone or iPad, tap Share and choose Add to Home Screen.'
        : visitorPlatform === 'android'
        ? 'In Chrome on Android, open the browser menu and tap Install app (or Add to Home screen).'
        : 'In Chrome or Edge on desktop, click the install icon in the address bar to install HopPic.',
    );
  }

  const availableApps: AppInstallerEntry[] = useMemo(() => {
    if (!appInfo) return [];
    return appInfo.apps.filter((app) => app.available);
  }, [appInfo]);

  const upcomingPlatforms: AppInstallerEntry[] = useMemo(() => {
    if (!appInfo) return [];
    return appInfo.apps.filter((app) => !app.available);
  }, [appInfo]);

  // Tailor popup copy honestly to the user's current platform and released installers
  const platformPrompt = useMemo(() => {
    const matchedNative = appInfo?.apps.find(
      (a) => a.platform === visitorPlatform && a.available && a.downloadUrl,
    );
    if (visitorPlatform === 'android') {
      return {
        title: matchedNative ? `Get ${matchedNative.name}` : 'Get the HopPic Android App',
        description:
          'Download the native HopPic Android package. It syncs automatically whenever HopPic web updates.',
      };
    }
    if (visitorPlatform === 'ios') {
      return {
        title: matchedNative ? `Get ${matchedNative.name}` : 'Get HopPic for iOS',
        description:
          'Download the native iOS app package or add HopPic to your Home Screen — always synced automatically with web updates.',
      };
    }
    return {
      title: 'Get HopPic on Every Device',
      description:
        'Download official Android APK, iOS IPA, Windows, macOS, and Linux builds published via GitHub Releases.',
    };
  }, [appInfo, visitorPlatform]);

  // Never interrupt viewing with an unsolicited timer popup; the app download modal
  // stays one click away in the sidebar footer and Settings.
  const showTimedPopup = false;

  return (
    <>
      {showTimedPopup && (
        <aside
          role="region"
          aria-label="HopPic App Download Invite"
          className={`fixed right-3 bottom-[calc(70px+env(safe-area-inset-bottom,0px))] left-3 z-30 mx-auto max-w-sm rounded-xl border border-[var(--hp-border-strong)] bg-[var(--hp-surface)] p-4 text-[var(--hp-text)] shadow-2xl lg:left-[16.5rem] lg:right-auto lg:bottom-5 lg:mx-0${suppressBannerOnMobile ? ' hidden lg:block' : ''}`}
        >
          <div className="flex items-start gap-3">
            <HopPicLogo size="md" variant="badge" />
            <div className="min-w-0 flex-1">
              <div className="flex items-start justify-between gap-2">
                <h2 className="text-sm font-semibold text-[var(--hp-text)]">
                  {platformPrompt.title}
                </h2>
                <button
                  type="button"
                  onClick={handleDismissBanner}
                  aria-label="Dismiss app promotion popup"
                  className="-mt-1 -mr-1 flex h-7 w-7 items-center justify-center rounded-md text-[var(--hp-muted)] hover:bg-[var(--hp-surface-2)] hover:text-[var(--hp-text)]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <p className="mt-1 text-xs leading-relaxed text-[var(--hp-muted)]">
                {platformPrompt.description}
              </p>
              <div className="mt-3 flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    handleDismissBanner();
                    onOpenModal();
                  }}
                  className="min-h-[36px] rounded-lg bg-[var(--hp-accent)] px-3.5 text-xs font-semibold text-[var(--hp-accent-text)] hover:opacity-90"
                >
                  Download
                </button>
                <button
                  type="button"
                  onClick={handleDismissBanner}
                  className="min-h-[36px] rounded-lg border border-[var(--hp-border)] bg-[var(--hp-bg)] px-3 text-xs font-medium text-[var(--hp-muted)] hover:text-[var(--hp-text)]"
                >
                  Maybe later
                </button>
              </div>
            </div>
          </div>
        </aside>
      )}

      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-labelledby="hoppic-apps-dialog-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) onCloseModal();
          }}
        >
          <div className="max-h-[88dvh] w-full max-w-lg overflow-y-auto rounded-xl border border-[var(--hp-border)] bg-[var(--hp-surface)] p-6 text-[var(--hp-text)] shadow-2xl">
            <div className="flex items-start justify-between gap-3 border-b border-[var(--hp-border)] pb-4">
              <div className="flex items-center gap-3">
                <HopPicLogo size="md" variant="badge" />
                <div>
                  <h2 id="hoppic-apps-dialog-title" className="text-lg font-semibold">
                    Official HopPic Apps
                  </h2>
                  <p className="mt-0.5 flex items-center gap-1.5 text-xs text-[var(--hp-muted)]">
                    <ShieldCheck className="h-3.5 w-3.5 text-[var(--hp-brand)]" />
                    <span>
                      {appInfo?.officialSource || 'HopPic Official Distribution'} · v{appInfo?.version || '1.1.0'} · Auto-OTA Sync
                    </span>
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={onCloseModal}
                aria-label="Close app downloads modal"
                className="flex h-9 w-9 items-center justify-center rounded-lg border border-[var(--hp-border)] text-[var(--hp-muted)] hover:text-[var(--hp-text)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 space-y-3 text-sm">
              {/* Available Releases Only */}
              {availableApps.map((app) => {
                if (app.platform === 'web') {
                  return (
                    <div
                      key={app.platform}
                      className="rounded-xl border border-[var(--hp-border)] bg-[var(--hp-bg)] p-4 space-y-2.5"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2 font-semibold text-[var(--hp-text)]">
                          <Globe className="h-4 w-4 text-[var(--hp-brand)]" />
                          <span>{app.name}</span>
                        </div>
                        <span className="font-mono-nums text-[11px] text-[var(--hp-muted)]">
                          v{app.version} · {app.releaseDate}
                        </span>
                      </div>
                      <p className="text-xs leading-relaxed text-[var(--hp-muted)]">{app.note}</p>
                      <button
                        type="button"
                        onClick={handleInstallNow}
                        className="inline-flex min-h-[42px] w-full items-center justify-center gap-2 rounded-lg bg-[var(--hp-accent)] px-4 text-xs font-semibold text-[var(--hp-accent-text)] hover:opacity-90"
                      >
                        <Smartphone className="h-4 w-4" />
                        {isInstallable ? 'Install HopPic App Now' : 'Show Browser Install Steps'}
                      </button>
                    </div>
                  );
                }

                const isExternal = Boolean(app.downloadUrl?.startsWith('https://'));
                return (
                  <div
                    key={app.platform}
                    className="rounded-xl border border-[var(--hp-border)] bg-[var(--hp-bg)] p-4 space-y-2.5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2 font-semibold text-[var(--hp-text)]">
                        <Smartphone className="h-4 w-4 text-[var(--hp-brand)]" />
                        <span>{app.name}</span>
                      </div>
                      <span className="font-mono-nums text-[11px] text-[var(--hp-muted)]">
                        v{app.version} · {formatFileSizeLabel(app.sizeBytes)} · {app.releaseDate}
                      </span>
                    </div>
                    <p className="text-xs leading-relaxed text-[var(--hp-muted)]">
                      {app.packageLabel} — {app.note}
                    </p>
                    {app.downloadUrl && (
                      <a
                        href={app.downloadUrl}
                        download={!isExternal ? app.fileName || undefined : undefined}
                        target={isExternal ? '_blank' : undefined}
                        rel={isExternal ? 'noopener noreferrer' : undefined}
                        className="inline-flex min-h-[42px] w-full items-center justify-center gap-2 rounded-lg border border-[var(--hp-border-strong)] bg-[var(--hp-surface)] px-4 text-xs font-semibold text-[var(--hp-text)] hover:bg-[var(--hp-surface-2)]"
                      >
                        <Download className="h-4 w-4" />
                        <span>Download {app.packageLabel}</span>
                        {isExternal && <ExternalLink className="h-3.5 w-3.5" />}
                      </a>
                    )}
                  </div>
                );
              })}

              {installNotice && (
                <div className="flex items-start gap-2 rounded-lg border border-[var(--hp-border-strong)] bg-[var(--hp-bg)] px-3.5 py-3 text-xs text-[var(--hp-text)]">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[var(--hp-brand)]" />
                  <span>{installNotice}</span>
                </div>
              )}

              {upcomingPlatforms.length > 0 && (
                <div className="rounded-xl border border-[var(--hp-border)] bg-[var(--hp-bg)] p-3.5 text-xs text-[var(--hp-muted)]">
                  <div className="font-semibold text-[var(--hp-text)]">
                    Upcoming Native Releases (In Progress)
                  </div>
                  <p className="mt-1 leading-relaxed">
                    {upcomingPlatforms.map((p) => p.name.replace('HopPic for ', '')).join(', ')} native packages are
                    planned and only appear as downloads once officially signed and published.
                  </p>
                </div>
              )}
            </div>

            <div className="mt-5 flex justify-end">
              <button
                type="button"
                onClick={onCloseModal}
                className="min-h-[40px] rounded-lg border border-[var(--hp-border)] px-4 text-xs font-medium text-[var(--hp-muted)] hover:text-[var(--hp-text)]"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
