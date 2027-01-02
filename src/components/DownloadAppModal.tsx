/**
 * @file src/components/DownloadAppModal.tsx
 * @description Shown when web users tap Screen Share (app-only feature) or want to download
 * HopPic for their device. Highlights the auto-detected OS package uploaded via Dev Station
 * and provides a scrollable list of every other platform package if detection was wrong.
 */

import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Download,
  ExternalLink,
  Laptop,
  Monitor,
  Smartphone,
  X,
} from 'lucide-react';
import { detectDevicePlatform, type HopPicDevicePlatform } from '../lib/nativeApp';
import type { AppDistributionInfo, AppInstallerEntry } from '../shared/types';
import { formatFileSizeLabel } from '../shared/videoRules';

interface DownloadAppModalProps {
  open: boolean;
  reason?: string;
  onClose: () => void;
}

const PLATFORM_LABELS: Record<HopPicDevicePlatform, { name: string; ext: string; icon: 'mobile' | 'desktop' }> = {
  android: { name: 'Android', ext: 'APK Package', icon: 'mobile' },
  ios: { name: 'iOS (iPhone / iPad)', ext: 'iOS Package (.ipa / .zip)', icon: 'mobile' },
  windows: { name: 'Windows', ext: 'Desktop (.exe / .msi)', icon: 'desktop' },
  macos: { name: 'macOS', ext: 'Desktop (.dmg)', icon: 'desktop' },
  linux: { name: 'Linux', ext: 'AppImage / .deb', icon: 'desktop' },
};

export const DownloadAppModal: React.FC<DownloadAppModalProps> = ({
  open,
  reason = 'Screen sharing is only available in the HopPic App.',
  onClose,
}) => {
  const [appInfo, setAppInfo] = useState<AppDistributionInfo | null>(null);
  const detected = useMemo(() => detectDevicePlatform(), []);

  useEffect(() => {
    if (!open) return;
    fetch('/api/apps')
      .then((r) => (r.ok ? r.json() : null))
      .then((data: AppDistributionInfo | null) => {
        if (data?.apps) setAppInfo(data);
      })
      .catch(() => {});
  }, [open]);

  const orderedEntries: AppInstallerEntry[] = useMemo(() => {
    const list = (appInfo?.apps || []).filter((a) => a.platform !== 'web');
    return [...list].sort((a, b) => {
      if (a.platform === detected) return -1;
      if (b.platform === detected) return 1;
      if (a.available !== b.available) return a.available ? -1 : 1;
      return 0;
    });
  }, [appInfo, detected]);

  if (!open) return null;

  const recommended = orderedEntries.find((a) => a.platform === detected) || null;
  const others = orderedEntries.filter((a) => a.platform !== detected);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Download HopPic App"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-[170] flex items-end justify-center bg-black/65 p-0 backdrop-blur-lg sm:items-center sm:p-4"
    >
      <div className="hp-glass-modal hp-modal-in flex max-h-[85dvh] w-full max-w-md flex-col overflow-hidden rounded-t-3xl border text-[var(--hp-text)] sm:rounded-3xl">
        <div className="flex items-start justify-between gap-3 border-b border-[var(--hp-glass-border)] p-5">
          <div>
            <h2 className="text-lg font-extrabold tracking-tight">Download the HopPic App</h2>
            <p className="mt-1 text-xs leading-relaxed text-[var(--hp-muted)]">{reason}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close download modal"
            className="hp-glass-btn flex h-9 w-9 shrink-0 items-center justify-center rounded-full border text-[var(--hp-muted)] hover:text-[var(--hp-text)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {/* Auto-detected device highlight */}
          {recommended && (
            <div className="hp-glass-card rounded-2xl border border-[var(--hp-glass-border-strong)] p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-semibold text-[var(--hp-text)]">
                  <CheckCircle2 className="h-4 w-4" />
                  <span>Detected for your device</span>
                </div>
                <span className="font-mono text-[11px] text-[var(--hp-muted)]">v{recommended.version}</span>
              </div>
              <div className="flex items-center gap-3">
                <span className="hp-glass-chip flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border text-[var(--hp-text)]">
                  {PLATFORM_LABELS[detected].icon === 'mobile' ? (
                    <Smartphone className="h-5 w-5" />
                  ) : (
                    <Monitor className="h-5 w-5" />
                  )}
                </span>
                <div className="min-w-0">
                  <div className="text-sm font-bold text-[var(--hp-text)]">{recommended.name}</div>
                  <div className="text-xs text-[var(--hp-muted)]">
                    {recommended.packageLabel}
                    {recommended.sizeBytes ? ` · ${formatFileSizeLabel(recommended.sizeBytes)}` : ''}
                  </div>
                </div>
              </div>
              {recommended.available && recommended.downloadUrl ? (
                <a
                  href={recommended.downloadUrl}
                  download={recommended.fileName || undefined}
                  target={recommended.downloadUrl.startsWith('https://') ? '_blank' : undefined}
                  rel={recommended.downloadUrl.startsWith('https://') ? 'noopener noreferrer' : undefined}
                  className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-[var(--hp-accent)] px-4 text-sm font-semibold text-[var(--hp-accent-text)] transition hover:opacity-90"
                >
                  <Download className="h-4 w-4" />
                  <span>Download for {PLATFORM_LABELS[detected].name}</span>
                  {recommended.downloadUrl.startsWith('https://') && <ExternalLink className="h-3.5 w-3.5" />}
                </a>
              ) : (
                <p className="text-xs text-[var(--hp-warn-text)]">
                  Build not uploaded yet for {PLATFORM_LABELS[detected].name}. Pick another device below or check back soon.
                </p>
              )}
            </div>
          )}

          {/* Wrong device? Scrollable full list */}
          <div className="space-y-2">
            <div className="text-xs font-semibold text-[var(--hp-muted)]">
              Wrong device? Choose another platform
            </div>
            <div className="hp-glass-card divide-y divide-[var(--hp-glass-border)] rounded-2xl border">
              {others.map((app) => {
                const plat = app.platform as HopPicDevicePlatform;
                const meta = PLATFORM_LABELS[plat] || { name: app.name, ext: app.packageLabel, icon: 'desktop' };
                const isExternal = Boolean(app.downloadUrl?.startsWith('https://'));
                return (
                  <div key={app.platform} className="flex items-center justify-between gap-3 p-3.5">
                    <div className="flex min-w-0 items-center gap-3">
                      <span className="hp-glass-btn flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border text-[var(--hp-muted)]">
                        {meta.icon === 'mobile' ? <Smartphone className="h-4 w-4" /> : <Laptop className="h-4 w-4" />}
                      </span>
                      <div className="min-w-0">
                        <div className="truncate text-xs font-bold text-[var(--hp-text)]">{app.name}</div>
                        <div className="truncate text-[11px] text-[var(--hp-muted)]">
                          {app.packageLabel} · v{app.version}
                        </div>
                      </div>
                    </div>
                    {app.available && app.downloadUrl ? (
                      <a
                        href={app.downloadUrl}
                        download={!isExternal ? app.fileName || undefined : undefined}
                        target={isExternal ? '_blank' : undefined}
                        rel={isExternal ? 'noopener noreferrer' : undefined}
                        className="hp-glass-btn inline-flex min-h-[34px] shrink-0 items-center gap-1 rounded-lg border px-3 text-xs font-semibold text-[var(--hp-text)]"
                      >
                        <Download className="h-3.5 w-3.5" />
                        <span>Get</span>
                      </a>
                    ) : (
                      <span className="shrink-0 text-[11px] text-[var(--hp-muted)]">Soon</span>
                    )}
                  </div>
                );
              })}
              {orderedEntries.length === 0 && (
                <div className="p-4 text-center text-xs text-[var(--hp-muted)]">
                  Loading available app packages...
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
