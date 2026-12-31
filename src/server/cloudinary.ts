/**
 * @file src/server/cloudinary.ts
 * @description Worker-safe Cloudinary Free-Tier signed upload, deletion, and
 * responsive mobile URL delivery adapter using Web Standard fetch and SubtleCrypto.
 */

import { getEnvVar, type RuntimeEnv } from './runtimeEnv';

export interface CloudinaryConfig {
  cloudName: string;
  apiKey: string;
  apiSecret: string;
}

export function parseCloudinaryUrl(rawUrl: string): CloudinaryConfig | null {
  const cleaned = rawUrl.trim();
  if (!cleaned) return null;
  // Format: cloudinary://<api_key>:<api_secret>@<cloud_name>
  const match = cleaned.match(/^cloudinary:\/\/([^:@/\s]+):([^@/\s]+)@([^/\s?#]+)/i);
  if (!match) return null;
  const apiKey = decodeURIComponent(match[1]).trim();
  const apiSecret = decodeURIComponent(match[2]).trim();
  const cloudName = decodeURIComponent(match[3]).trim();
  if (!apiKey || !apiSecret || !cloudName) return null;
  if (
    cloudName.startsWith('REPLACE_') ||
    apiKey.startsWith('REPLACE_') ||
    apiSecret.startsWith('REPLACE_')
  ) {
    return null;
  }
  return { cloudName, apiKey, apiSecret };
}

export function getCloudinaryConfig(env?: RuntimeEnv): CloudinaryConfig | null {
  const urlParsed = parseCloudinaryUrl(getEnvVar('CLOUDINARY_URL', env));
  const cloudName = getEnvVar('CLOUDINARY_CLOUD_NAME', env).trim() || urlParsed?.cloudName || '';
  const apiKey = getEnvVar('CLOUDINARY_API_KEY', env).trim() || urlParsed?.apiKey || '';
  const apiSecret = getEnvVar('CLOUDINARY_API_SECRET', env).trim() || urlParsed?.apiSecret || '';
  if (!cloudName || !apiKey || !apiSecret) return null;
  if (
    cloudName.startsWith('REPLACE_') ||
    apiKey.startsWith('REPLACE_') ||
    apiSecret.startsWith('REPLACE_')
  ) {
    return null;
  }
  return { cloudName, apiKey, apiSecret };
}

export function isCloudinaryConfigured(env?: RuntimeEnv): boolean {
  return getCloudinaryConfig(env) !== null;
}

export function getCloudinaryDiagnostics(env?: RuntimeEnv): {
  configured: boolean;
  source: 'split_vars' | 'cloudinary_url' | 'none';
  missingKeys: string[];
} {
  const urlCfg = parseCloudinaryUrl(getEnvVar('CLOUDINARY_URL', env));
  const hasSplitName = Boolean(getEnvVar('CLOUDINARY_CLOUD_NAME', env).trim());
  const hasSplitKey = Boolean(getEnvVar('CLOUDINARY_API_KEY', env).trim());
  const hasSplitSecret = Boolean(getEnvVar('CLOUDINARY_API_SECRET', env).trim());
  const cfg = getCloudinaryConfig(env);
  if (cfg) {
    return {
      configured: true,
      source: hasSplitName && hasSplitKey && hasSplitSecret ? 'split_vars' : 'cloudinary_url',
      missingKeys: [],
    };
  }
  const missingKeys: string[] = [];
  if (!hasSplitName && !urlCfg?.cloudName) missingKeys.push('CLOUDINARY_CLOUD_NAME');
  if (!hasSplitKey && !urlCfg?.apiKey) missingKeys.push('CLOUDINARY_API_KEY');
  if (!hasSplitSecret && !urlCfg?.apiSecret) missingKeys.push('CLOUDINARY_API_SECRET');
  return {
    configured: false,
    source: 'none',
    missingKeys,
  };
}

export async function signCloudinaryParams(
  params: Record<string, string | number>,
  apiSecret: string,
): Promise<string> {
  const sorted = Object.keys(params)
    .filter((k) => params[k] !== undefined && params[k] !== '' && k !== 'file' && k !== 'api_key')
    .sort()
    .map((k) => `${k}=${params[k]}`)
    .join('&');
  const payload = `${sorted}${apiSecret}`;
  const bytes = new TextEncoder().encode(payload);
  const digest = await crypto.subtle.digest('SHA-1', bytes);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export function toOptimizedCloudinaryUrl(url: string, kind: 'video' | 'image' = 'image'): string {
  if (!url || !url.includes('res.cloudinary.com') || !url.includes('/upload/')) {
    return url;
  }
  if (url.includes('/upload/f_auto')) return url;
  const transform = kind === 'video' ? 'f_auto:video,q_auto:best' : 'f_auto,q_auto:good';
  return url.replace('/upload/', `/upload/${transform}/`);
}

export async function uploadToCloudinary(
  options: {
    bytes: Uint8Array;
    mimeType: string;
    fileName: string;
    folder?: string;
    resourceType?: 'video' | 'image' | 'auto';
  },
  env?: RuntimeEnv,
): Promise<
  | { ok: true; secureUrl: string; publicId: string; bytes: number }
  | { ok: false; error: string }
> {
  const cfg = getCloudinaryConfig(env);
  if (!cfg) {
    return { ok: false, error: 'Cloudinary credentials not configured.' };
  }

  const timestamp = Math.floor(Date.now() / 1000);
  const folder = options.folder || 'hoppic/videos';
  const resourceType = options.resourceType || 'video';
  const signature = await signCloudinaryParams({ folder, timestamp }, cfg.apiSecret);

  const form = new FormData();
  const safeCopy = new Uint8Array(options.bytes.byteLength);
  safeCopy.set(options.bytes);
  form.append('file', new Blob([safeCopy], { type: options.mimeType }), options.fileName);
  form.append('api_key', cfg.apiKey);
  form.append('timestamp', String(timestamp));
  form.append('folder', folder);
  form.append('signature', signature);

  try {
    const resp = await fetch(
      `https://api.cloudinary.com/v1_1/${encodeURIComponent(cfg.cloudName)}/${resourceType}/upload`,
      {
        method: 'POST',
        body: form,
      },
    );
    const json = (await resp.json().catch(() => ({}))) as {
      secure_url?: string;
      public_id?: string;
      bytes?: number;
      error?: { message?: string };
    };
    if (!resp.ok || !json.secure_url || !json.public_id) {
      return {
        ok: false,
        error: json.error?.message || `Cloudinary upload failed (${resp.status}).`,
      };
    }
    return {
      ok: true,
      secureUrl: json.secure_url,
      publicId: json.public_id,
      bytes: typeof json.bytes === 'number' ? json.bytes : options.bytes.byteLength,
    };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Unable to reach Cloudinary upload API.',
    };
  }
}

export function extractCloudinaryPublicId(assetUrl: string): string | null {
  try {
    const parsed = new URL(assetUrl);
    if (!parsed.hostname.endsWith('cloudinary.com')) return null;
    const match = parsed.pathname.match(/\/upload\/(?:[^/]+\/)*?v\d+\/(.+?)\.[a-z0-9]+$/i);
    if (!match?.[1]) return null;
    return decodeURIComponent(match[1]);
  } catch {
    return null;
  }
}

export async function destroyCloudinaryAsset(
  options: { assetUrl: string; resourceType?: 'video' | 'image' },
  env?: RuntimeEnv,
): Promise<{ ok: boolean; error?: string }> {
  const cfg = getCloudinaryConfig(env);
  if (!cfg) return { ok: false, error: 'Cloudinary not configured.' };
  const publicId = extractCloudinaryPublicId(options.assetUrl);
  if (!publicId) return { ok: false, error: 'Could not extract Cloudinary public_id.' };

  const timestamp = Math.floor(Date.now() / 1000);
  const resourceType = options.resourceType || (options.assetUrl.includes('/video/') ? 'video' : 'image');
  const signature = await signCloudinaryParams({ public_id: publicId, timestamp }, cfg.apiSecret);

  const form = new FormData();
  form.append('public_id', publicId);
  form.append('api_key', cfg.apiKey);
  form.append('timestamp', String(timestamp));
  form.append('signature', signature);

  try {
    const resp = await fetch(
      `https://api.cloudinary.com/v1_1/${encodeURIComponent(cfg.cloudName)}/${resourceType}/destroy`,
      { method: 'POST', body: form },
    );
    const json = (await resp.json().catch(() => ({}))) as { result?: string; error?: { message?: string } };
    if (!resp.ok || (json.result !== 'ok' && json.result !== 'not found')) {
      return { ok: false, error: json.error?.message || `Destroy failed (${resp.status}).` };
    }
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Cloudinary delete error.' };
  }
}
