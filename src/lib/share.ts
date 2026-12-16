/**
 * @file src/lib/share.ts
 * @description Browser helpers to remember a real public HopPic origin and copy
 * share links reliably (including inside sandboxed iframes).
 */

import { isPublicProductionOrigin, normalizeOriginUrl } from '../shared/shareUrl';

const PUBLIC_SHARE_ORIGIN_KEY = 'hoppic_public_share_origin';

export function getSavedPublicShareOrigin(): string | null {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return null;
    const raw = window.localStorage.getItem(PUBLIC_SHARE_ORIGIN_KEY);
    if (!raw) return null;
    const normalized = normalizeOriginUrl(raw);
    return normalized && isPublicProductionOrigin(normalized) ? normalized : null;
  } catch {
    return null;
  }
}

export function savePublicShareOrigin(rawUrl: string | null | undefined): string | null {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return null;
    if (!rawUrl || !rawUrl.trim()) {
      window.localStorage.removeItem(PUBLIC_SHARE_ORIGIN_KEY);
      return null;
    }
    const normalized = normalizeOriginUrl(rawUrl);
    if (!normalized || !isPublicProductionOrigin(normalized)) {
      return null;
    }
    window.localStorage.setItem(PUBLIC_SHARE_ORIGIN_KEY, normalized);
    return normalized;
  } catch {
    return null;
  }
}

/**
 * Whenever the user visits HopPic on a real public URL (such as their deployed
 * Cloudflare Workers or custom domain), automatically remember it so any shares
 * triggered later also resolve to their real live domain instead of AI Studio.
 */
export function rememberLivePublicOrigin(): string | null {
  try {
    if (typeof window === 'undefined') return null;
    const current = window.location.origin;
    if (isPublicProductionOrigin(current)) {
      return savePublicShareOrigin(current) || current;
    }
    return getSavedPublicShareOrigin();
  } catch {
    return null;
  }
}

export async function copyTextToClipboard(text: string): Promise<boolean> {
  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fallback below (e.g. iframe clipboard permissions)
    }
  }
  try {
    if (typeof document === 'undefined') return false;
    const el = document.createElement('textarea');
    el.value = text;
    el.setAttribute('readonly', '');
    el.style.position = 'fixed';
    el.style.opacity = '0';
    el.style.pointerEvents = 'none';
    document.body.appendChild(el);
    el.focus();
    el.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(el);
    return ok;
  } catch {
    return false;
  }
}
