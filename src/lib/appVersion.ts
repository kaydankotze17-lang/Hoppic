/**
 * @file src/lib/appVersion.ts
 * @description Instant deploy-detection & cache-busting helper so visitors see new HopPic
 * deployments on their very first load or tab focus instead of reloading 10+ times.
 */

export const VERSION_RELOAD_GUARD_KEY = 'hoppic_version_reload_at';
export const VERSION_RELOAD_COOLDOWN_MS = 30_000;

export interface VersionReloadCheckInput {
  currentBuildId: string;
  remoteBuildId: string;
  lastAttemptAtMs: number;
  nowMs: number;
  cooldownMs?: number;
}

export function isValidBuildId(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    value.trim().length >= 4 &&
    value.trim().length <= 64 &&
    /^[a-zA-Z0-9._-]+$/.test(value.trim())
  );
}

export function shouldTriggerVersionReload(input: VersionReloadCheckInput): boolean {
  const {
    currentBuildId,
    remoteBuildId,
    lastAttemptAtMs,
    nowMs,
    cooldownMs = VERSION_RELOAD_COOLDOWN_MS,
  } = input;

  if (!isValidBuildId(currentBuildId) || !isValidBuildId(remoteBuildId)) {
    return false;
  }
  if (currentBuildId.trim() === remoteBuildId.trim()) {
    return false;
  }
  if (Number.isFinite(lastAttemptAtMs) && lastAttemptAtMs > 0 && nowMs - lastAttemptAtMs < cooldownMs) {
    return false;
  }
  return true;
}

export async function clearLegacyAppCaches(): Promise<void> {
  try {
    if (typeof window !== 'undefined' && 'caches' in window) {
      const keys = await window.caches.keys();
      await Promise.all(keys.map((k) => window.caches.delete(k)));
    }
  } catch {
    // Ignore CacheStorage errors in restricted browser contexts
  }
  try {
    if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
      const regs = await navigator.serviceWorker.getRegistrations();
      await Promise.all(regs.map((r) => r.update().catch(() => undefined)));
    }
  } catch {
    // Ignore SW errors
  }
}

let activeCheckInFlight = false;

export async function checkForNewBuildAndReload(currentBuildId: string): Promise<boolean> {
  if (typeof window === 'undefined' || activeCheckInFlight || !isValidBuildId(currentBuildId)) {
    return false;
  }
  if (currentBuildId === 'dev') {
    return false;
  }

  activeCheckInFlight = true;
  try {
    const res = await fetch(`/version.json?t=${Date.now()}`, {
      cache: 'no-store',
      credentials: 'same-origin',
      headers: { Accept: 'application/json' },
    });
    if (!res.ok) return false;

    const payload = (await res.json().catch(() => null)) as { buildId?: unknown } | null;
    const remoteBuildId = payload?.buildId;
    if (!isValidBuildId(remoteBuildId)) return false;

    let lastAttemptAtMs = 0;
    try {
      lastAttemptAtMs = Number(window.sessionStorage.getItem(VERSION_RELOAD_GUARD_KEY) || '0');
    } catch {
      lastAttemptAtMs = 0;
    }

    if (
      !shouldTriggerVersionReload({
        currentBuildId,
        remoteBuildId,
        lastAttemptAtMs,
        nowMs: Date.now(),
      })
    ) {
      return false;
    }

    try {
      window.sessionStorage.setItem(VERSION_RELOAD_GUARD_KEY, String(Date.now()));
    } catch {
      // Proceed even if sessionStorage is unavailable
    }

    await clearLegacyAppCaches();

    // Force a fresh navigation bypassing any stale HTTP cache layer
    const url = new URL(window.location.href);
    url.searchParams.set('_v', remoteBuildId);
    window.location.replace(url.toString());
    return true;
  } catch {
    return false;
  } finally {
    activeCheckInFlight = false;
  }
}

export function stripVersionQueryParam(): void {
  if (typeof window === 'undefined') return;
  try {
    const url = new URL(window.location.href);
    if (url.searchParams.has('_v')) {
      url.searchParams.delete('_v');
      window.history.replaceState(window.history.state, '', `${url.pathname}${url.search}${url.hash}`);
    }
  } catch {
    // Ignore history API errors
  }
}
