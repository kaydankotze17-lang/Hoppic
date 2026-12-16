/**
 * @file src/server/supabaseClient.ts
 * @description Worker-safe Supabase PostgREST + Storage client using Web Standard fetch.
 * Strictly keeps SUPABASE_SERVICE_ROLE_KEY server-side only.
 */

import { getEnvVar, type RuntimeEnv } from './runtimeEnv';

export interface SupabaseServerConfig {
  url: string;
  serviceRoleKey: string;
}

export function normalizeSupabaseOrigin(rawUrl: string): string {
  const trimmed = rawUrl.trim().replace(/\/+$/, '');
  if (!trimmed) return '';
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:' && parsed.hostname !== 'localhost') return '';
    return parsed.origin;
  } catch {
    return '';
  }
}

export function getSupabaseStorageBucket(env?: RuntimeEnv): string {
  const configured = getEnvVar('SUPABASE_STORAGE_BUCKET', env).trim();
  return configured || 'hoppic-media';
}

export function getSupabaseServerConfig(env?: RuntimeEnv): SupabaseServerConfig | null {
  const url = normalizeSupabaseOrigin(getEnvVar('VITE_SUPABASE_URL', env));
  const serviceRoleKey = getEnvVar('SUPABASE_SERVICE_ROLE_KEY', env).trim();
  if (!url || !serviceRoleKey) return null;
  return { url, serviceRoleKey };
}

export function isSupabaseConfigured(env?: RuntimeEnv): boolean {
  return getSupabaseServerConfig(env) !== null;
}

export function getSupabaseDiagnostics(env?: RuntimeEnv): {
  configured: boolean;
  hasUrl: boolean;
  hasAnonKey: boolean;
  hasServiceRoleKey: boolean;
  bucket: string;
  missingKeys: string[];
} {
  const hasUrl = Boolean(normalizeSupabaseOrigin(getEnvVar('VITE_SUPABASE_URL', env)));
  const hasAnonKey = Boolean(getEnvVar('VITE_SUPABASE_ANON_KEY', env).trim());
  const hasServiceRoleKey = Boolean(getEnvVar('SUPABASE_SERVICE_ROLE_KEY', env).trim());
  const missingKeys: string[] = [];
  if (!hasUrl) missingKeys.push('SUPABASE_URL (or VITE_SUPABASE_URL)');
  if (!hasServiceRoleKey) missingKeys.push('SUPABASE_SERVICE_ROLE_KEY');
  return {
    configured: hasUrl && hasServiceRoleKey,
    hasUrl,
    hasAnonKey,
    hasServiceRoleKey,
    bucket: getSupabaseStorageBucket(env),
    missingKeys,
  };
}

function buildSupabaseHeaders(cfg: SupabaseServerConfig, extra?: Record<string, string>): Headers {
  const headers = new Headers(extra || {});
  headers.set('apikey', cfg.serviceRoleKey);
  headers.set('Authorization', `Bearer ${cfg.serviceRoleKey}`);
  return headers;
}

export async function loadPlatformStateFromSupabase<T>(
  env?: RuntimeEnv,
): Promise<{ ok: true; state: T | null } | { ok: false; error: string }> {
  const cfg = getSupabaseServerConfig(env);
  if (!cfg) {
    return { ok: false, error: 'Supabase URL or service-role key not configured.' };
  }

  try {
    const resp = await fetch(
      `${cfg.url}/rest/v1/hoppic_platform_state?id=eq.primary&select=state&limit=1`,
      {
        method: 'GET',
        headers: buildSupabaseHeaders(cfg, { Accept: 'application/json' }),
      },
    );
    if (!resp.ok) {
      const txt = await resp.text().catch(() => '');
      return { ok: false, error: `Supabase state read failed (${resp.status}): ${txt.slice(0, 140)}` };
    }
    const rows = (await resp.json()) as Array<{ state?: T }>;
    return { ok: true, state: rows[0]?.state ?? null };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Unable to connect to Supabase.',
    };
  }
}

export async function savePlatformStateToSupabase<T>(
  state: T,
  env?: RuntimeEnv,
): Promise<{ ok: boolean; error?: string }> {
  const cfg = getSupabaseServerConfig(env);
  if (!cfg) {
    return { ok: false, error: 'Supabase URL or service-role key not configured.' };
  }

  try {
    const resp = await fetch(`${cfg.url}/rest/v1/hoppic_platform_state`, {
      method: 'POST',
      headers: buildSupabaseHeaders(cfg, {
        'Content-Type': 'application/json',
        Prefer: 'resolution=merge-duplicates,return=minimal',
      }),
      body: JSON.stringify({
        id: 'primary',
        state,
        updated_at: new Date().toISOString(),
      }),
    });
    if (!resp.ok) {
      const txt = await resp.text().catch(() => '');
      return { ok: false, error: `Supabase state save failed (${resp.status}): ${txt.slice(0, 140)}` };
    }
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Unable to persist state to Supabase.',
    };
  }
}

async function ensureSupabasePublicBucket(
  cfg: SupabaseServerConfig,
  bucket: string,
): Promise<boolean> {
  try {
    const createResp = await fetch(`${cfg.url}/storage/v1/bucket`, {
      method: 'POST',
      headers: buildSupabaseHeaders(cfg, { 'Content-Type': 'application/json' }),
      body: JSON.stringify({
        id: bucket,
        name: bucket,
        public: true,
      }),
    });
    if (createResp.ok || createResp.status === 409) {
      return true;
    }
    return false;
  } catch {
    return false;
  }
}

export async function uploadToSupabaseStorage(
  options: {
    bucket?: string;
    objectPath: string;
    bytes: Uint8Array;
    contentType: string;
  },
  env?: RuntimeEnv,
): Promise<{ ok: true; publicUrl: string } | { ok: false; error: string }> {
  const cfg = getSupabaseServerConfig(env);
  if (!cfg) {
    const diag = getSupabaseDiagnostics(env);
    return {
      ok: false,
      error: `Supabase storage credentials incomplete (${diag.missingKeys.join(', ')} missing).`,
    };
  }
  const bucket = options.bucket || getSupabaseStorageBucket(env);
  const cleanPath = options.objectPath.replace(/^\/+/, '');
  const copy = new Uint8Array(options.bytes.byteLength);
  copy.set(options.bytes);

  const attemptUpload = () =>
    fetch(`${cfg.url}/storage/v1/object/${encodeURIComponent(bucket)}/${cleanPath}`, {
      method: 'POST',
      headers: buildSupabaseHeaders(cfg, {
        'Content-Type': options.contentType,
        'x-upsert': 'true',
      }),
      body: copy,
    });

  try {
    let resp = await attemptUpload();
    if (!resp.ok) {
      const firstErrTxt = await resp.text().catch(() => '');
      const bucketMissing =
        resp.status === 404 ||
        /bucket/i.test(firstErrTxt) ||
        /not\s*found/i.test(firstErrTxt);
      if (bucketMissing) {
        const created = await ensureSupabasePublicBucket(cfg, bucket);
        if (created) {
          resp = await attemptUpload();
        } else {
          return {
            ok: false,
            error: `Supabase bucket "${bucket}" was missing and could not be auto-created (${resp.status}): ${firstErrTxt.slice(0, 140)}`,
          };
        }
      } else {
        return {
          ok: false,
          error: `Supabase upload failed (${resp.status}): ${firstErrTxt.slice(0, 140)}`,
        };
      }
    }
    if (!resp.ok) {
      const retryTxt = await resp.text().catch(() => '');
      return {
        ok: false,
        error: `Supabase upload failed (${resp.status}): ${retryTxt.slice(0, 140)}`,
      };
    }
    const publicUrl = `${cfg.url}/storage/v1/object/public/${encodeURIComponent(bucket)}/${cleanPath}`;
    return { ok: true, publicUrl };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Unable to upload to Supabase Storage.',
    };
  }
}

export async function deleteFromSupabaseStorage(
  options: { assetUrl: string; bucket?: string },
  env?: RuntimeEnv,
): Promise<{ ok: boolean; error?: string }> {
  const cfg = getSupabaseServerConfig(env);
  if (!cfg) return { ok: false, error: 'Supabase not configured.' };
  const bucket = options.bucket || getSupabaseStorageBucket(env);
  const marker = `/storage/v1/object/public/${bucket}/`;
  const idx = options.assetUrl.indexOf(marker);
  if (idx === -1) return { ok: false, error: 'Not a matching Supabase Storage URL.' };
  const objectPath = options.assetUrl.slice(idx + marker.length);
  if (!objectPath) return { ok: false, error: 'Missing object path.' };

  try {
    const resp = await fetch(
      `${cfg.url}/storage/v1/object/${encodeURIComponent(bucket)}/${objectPath}`,
      {
        method: 'DELETE',
        headers: buildSupabaseHeaders(cfg),
      },
    );
    if (!resp.ok && resp.status !== 404) {
      return { ok: false, error: `Supabase delete failed (${resp.status}).` };
    }
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Supabase delete error.' };
  }
}
