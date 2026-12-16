/**
 * @file src/server/bunnyStorage.ts
 * @description Worker-compatible Bunny.net Edge Storage & Pull Zone CDN uploader.
 * Bunny.net requires NO credit card (14-day free trial + PayPal / Crypto prepaid top-ups),
 * making it ideal for creators/operators without a credit card.
 */

import { getEnvVar, type RuntimeEnv } from './runtimeEnv';

const DEFAULT_BUNNY_STORAGE_ORIGIN = 'https://storage.bunnycdn.com';

export interface BunnyStorageConfig {
  storageZone: string;
  apiKey: string;
  pullZoneUrl: string;
  storageOrigin: string;
}

export function normalizeBunnyPullZoneUrl(raw: string): string {
  const clean = raw.trim().replace(/\/+$/, '');
  if (!clean) return '';
  if (/^https?:\/\//i.test(clean)) {
    try {
      const parsed = new URL(clean);
      if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
        return `https://${parsed.host}${parsed.pathname.replace(/\/+$/, '')}`;
      }
    } catch {
      return '';
    }
    return '';
  }
  // Allow entering bare pull zone subdomain like "hoppic-cdn"
  const safeSubdomain = clean.replace(/[^a-zA-Z0-9.-]/g, '');
  if (!safeSubdomain) return '';
  return safeSubdomain.includes('.')
    ? `https://${safeSubdomain}`
    : `https://${safeSubdomain}.b-cdn.net`;
}

export function normalizeBunnyStorageOrigin(raw: string): string {
  const clean = raw.trim().replace(/\/+$/, '');
  if (!clean) return DEFAULT_BUNNY_STORAGE_ORIGIN;
  if (/^https?:\/\//i.test(clean)) {
    try {
      const parsed = new URL(clean);
      if (parsed.protocol === 'https:' && parsed.hostname.toLowerCase().endsWith('.bunnycdn.com')) {
        return `${parsed.protocol}//${parsed.host}`;
      }
    } catch {
      return DEFAULT_BUNNY_STORAGE_ORIGIN;
    }
    return DEFAULT_BUNNY_STORAGE_ORIGIN;
  }
  const region = clean.toLowerCase().replace(/[^a-z0-9-]/g, '');
  return region ? `https://${region}.storage.bunnycdn.com` : DEFAULT_BUNNY_STORAGE_ORIGIN;
}

export function getBunnyConfig(env?: RuntimeEnv): BunnyStorageConfig | null {
  const storageZone = getEnvVar('BUNNY_STORAGE_ZONE', env).trim().replace(/^\/+|\/+$/g, '');
  const apiKey = getEnvVar('BUNNY_STORAGE_API_KEY', env).trim();
  const pullZoneUrl = normalizeBunnyPullZoneUrl(getEnvVar('BUNNY_PULL_ZONE_URL', env));
  if (!storageZone || !apiKey || !pullZoneUrl) {
    return null;
  }
  const storageOrigin = normalizeBunnyStorageOrigin(getEnvVar('BUNNY_STORAGE_ENDPOINT', env));
  return {
    storageZone,
    apiKey,
    pullZoneUrl,
    storageOrigin,
  };
}

export function isBunnyConfigured(env?: RuntimeEnv): boolean {
  return getBunnyConfig(env) !== null;
}

export function getBunnyDiagnostics(env?: RuntimeEnv): {
  configured: boolean;
  hasStorageZone: boolean;
  hasApiKey: boolean;
  hasPullZoneUrl: boolean;
  missingKeys: string[];
} {
  const hasStorageZone = Boolean(getEnvVar('BUNNY_STORAGE_ZONE', env).trim());
  const hasApiKey = Boolean(getEnvVar('BUNNY_STORAGE_API_KEY', env).trim());
  const hasPullZoneUrl = Boolean(normalizeBunnyPullZoneUrl(getEnvVar('BUNNY_PULL_ZONE_URL', env)));
  const missingKeys: string[] = [];
  if (!hasStorageZone) missingKeys.push('BUNNY_STORAGE_ZONE');
  if (!hasApiKey) missingKeys.push('BUNNY_STORAGE_API_KEY');
  if (!hasPullZoneUrl) missingKeys.push('BUNNY_PULL_ZONE_URL');
  return {
    configured: hasStorageZone && hasApiKey && hasPullZoneUrl,
    hasStorageZone,
    hasApiKey,
    hasPullZoneUrl,
    missingKeys,
  };
}

export async function uploadToBunnyStorage(
  options: {
    objectPath: string;
    bytes: Uint8Array;
    contentType: string;
  },
  env?: RuntimeEnv,
): Promise<{ ok: true; publicUrl: string } | { ok: false; error: string }> {
  const cfg = getBunnyConfig(env);
  if (!cfg) {
    return {
      ok: false,
      error: 'Bunny.net Storage is not configured (set BUNNY_STORAGE_ZONE, BUNNY_STORAGE_API_KEY, and BUNNY_PULL_ZONE_URL).',
    };
  }

  const safePath = options.objectPath
    .split('/')
    .filter((seg) => seg && seg !== '.' && seg !== '..')
    .map((seg) => encodeURIComponent(seg))
    .join('/');
  if (!safePath) {
    return { ok: false, error: 'Invalid Bunny.net object path.' };
  }

  const uploadEndpoint = `${cfg.storageOrigin}/${encodeURIComponent(cfg.storageZone)}/${safePath}`;
  const binaryCopy = new Uint8Array(options.bytes.byteLength);
  binaryCopy.set(options.bytes);

  try {
    const resp = await fetch(uploadEndpoint, {
      method: 'PUT',
      headers: {
        AccessKey: cfg.apiKey,
        'Content-Type': options.contentType || 'application/octet-stream',
      },
      body: binaryCopy,
    });
    if (!resp.ok) {
      const errText = await resp.text().catch(() => '');
      return {
        ok: false,
        error: `Bunny.net upload error (${resp.status})${errText ? `: ${errText.slice(0, 140)}` : '.'}`,
      };
    }
    return {
      ok: true,
      publicUrl: `${cfg.pullZoneUrl}/${safePath}`,
    };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Unable to reach Bunny.net Storage API.',
    };
  }
}
