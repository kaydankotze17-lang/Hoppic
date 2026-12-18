/**
 * @file src/shared/shareUrl.ts
 * @description Runtime-agnostic helpers for building HopPic share URLs using the
 * user's actual current or configured public domain rather than AI Studio preview links.
 */

export function isAiStudioOrigin(rawUrl: string | null | undefined): boolean {
  if (!rawUrl) return false;
  try {
    const parsed = new URL(rawUrl.trim());
    const host = parsed.hostname.toLowerCase();
    return (
      host === 'aistudio.google.com' ||
      host.endsWith('.aistudio.google.com') ||
      /^ais-(?:dev|pre)-[a-z0-9-]+\..*run\.app$/i.test(host) ||
      host.endsWith('.run.app') && host.startsWith('ais-')
    );
  } catch {
    return false;
  }
}

export function isLoopbackOrigin(rawUrl: string | null | undefined): boolean {
  if (!rawUrl) return false;
  try {
    const { hostname } = new URL(rawUrl.trim());
    const host = hostname.toLowerCase();
    return host === 'localhost' || host === '127.0.0.1' || host === '0.0.0.0' || host === '[::1]';
  } catch {
    return false;
  }
}

export function normalizeOriginUrl(rawUrl: string | null | undefined): string {
  if (!rawUrl || typeof rawUrl !== 'string') return '';
  let trimmed = rawUrl.trim();
  if (!trimmed) return '';
  if (!/^https?:\/\//i.test(trimmed) && /^[a-z0-9.-]+\.[a-z]{2,}(:\d+)?(\/.*)?$/i.test(trimmed)) {
    trimmed = `https://${trimmed}`;
  }
  const upper = trimmed.toUpperCase();
  if (
    upper.includes('MY_APP_URL') ||
    upper.includes('SET_') ||
    upper.includes('REPLACE_') ||
    upper.includes('YOUR_')
  ) {
    return '';
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return '';
    return parsed.origin;
  } catch {
    return '';
  }
}

export function isPublicProductionOrigin(rawUrl: string | null | undefined): boolean {
  const origin = normalizeOriginUrl(rawUrl);
  if (!origin) return false;
  return !isAiStudioOrigin(origin) && !isLoopbackOrigin(origin);
}

export interface ResolveShareOriginOptions {
  currentOrigin?: string | null;
  configuredPublicUrl?: string | null;
  envAppUrl?: string | null;
  savedShareOrigin?: string | null;
}

/**
 * Resolves the best origin to embed in shared HopPic links:
 * 1. If the viewer is currently on a real public site (e.g. Cloudflare Workers or custom domain),
 *    always use that live `currentOrigin`.
 * 2. Otherwise (e.g. previewing inside AI Studio or localhost), prefer any non-AI-Studio
 *    configured `configuredPublicUrl` / saved `savedShareOrigin` / `envAppUrl`.
 * 3. Fall back to `currentOrigin` or `envAppUrl` if no live domain is configured yet.
 */
export function resolveShareOrigin(options: ResolveShareOriginOptions): string {
  const current = normalizeOriginUrl(options.currentOrigin);
  const configured = normalizeOriginUrl(options.configuredPublicUrl);
  const saved = normalizeOriginUrl(options.savedShareOrigin);
  const envUrl = normalizeOriginUrl(options.envAppUrl);

  if (current && isPublicProductionOrigin(current)) {
    return current;
  }

  if (configured && isPublicProductionOrigin(configured)) {
    return configured;
  }

  if (saved && isPublicProductionOrigin(saved)) {
    return saved;
  }

  if (envUrl && isPublicProductionOrigin(envUrl)) {
    return envUrl;
  }

  return current || configured || saved || envUrl || 'http://localhost:3000';
}

export function buildHopPicShareUrl(
  params: { videoId?: string; creatorId?: string; soundTitle?: string; liveId?: string },
  options: ResolveShareOriginOptions,
): string {
  const origin = resolveShareOrigin(options);
  const search = new URLSearchParams();
  if (params.videoId) search.set('video', params.videoId);
  if (params.creatorId) search.set('creator', params.creatorId);
  if (params.soundTitle) search.set('sound', params.soundTitle);
  if (params.liveId) search.set('live', params.liveId);
  const qs = search.toString();
  return qs ? `${origin}/?${qs}` : `${origin}/`;
}
