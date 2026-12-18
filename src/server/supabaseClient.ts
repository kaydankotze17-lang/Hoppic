/**
 * @file src/server/supabaseClient.ts
 * @description Worker-safe Supabase PostgREST + Storage client using Web Standard fetch.
 * Automatically persists platform state WITHOUT requiring manual SQL schema creation:
 *   1. Uses `hoppic_platform_state` table when present.
 *   2. If the table does not exist yet, automatically creates and uses a PRIVATE
 *      Supabase Storage bucket (`hoppic-state`, `public: false`) to persist
 *      `primary.json` using only `SUPABASE_URL` + `SUPABASE_SERVICE_ROLE_KEY`.
 * Strictly keeps SUPABASE_SERVICE_ROLE_KEY server-side only.
 */

import { getEnvVar, type RuntimeEnv } from './runtimeEnv';

export interface SupabaseServerConfig {
  url: string;
  serviceRoleKey: string;
}

const PRIVATE_STATE_BUCKET = 'hoppic-state';
const PRIVATE_STATE_PATH = 'primary.json';

type PersistenceMode = 'table' | 'private_bucket';
const detectedModeByOrigin = new Map<string, PersistenceMode>();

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
  statePersistenceMode: PersistenceMode | 'local_only';
  missingKeys: string[];
} {
  const origin = normalizeSupabaseOrigin(getEnvVar('VITE_SUPABASE_URL', env));
  const hasUrl = Boolean(origin);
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
    statePersistenceMode:
      hasUrl && hasServiceRoleKey
        ? detectedModeByOrigin.get(origin) || 'private_bucket'
        : 'local_only',
    missingKeys,
  };
}

function buildSupabaseHeaders(cfg: SupabaseServerConfig, extra?: Record<string, string>): Headers {
  const headers = new Headers(extra || {});
  headers.set('apikey', cfg.serviceRoleKey);
  headers.set('Authorization', `Bearer ${cfg.serviceRoleKey}`);
  return headers;
}

function isMissingTableResponse(status: number, bodyText: string): boolean {
  if (status === 404) return true;
  if (/PGRST205|does not exist|Could not find the table|relation .* not found/i.test(bodyText)) {
    return true;
  }
  return false;
}

async function ensureSupabaseBucket(
  cfg: SupabaseServerConfig,
  bucket: string,
  isPublic: boolean,
): Promise<boolean> {
  try {
    const createResp = await fetch(`${cfg.url}/storage/v1/bucket`, {
      method: 'POST',
      headers: buildSupabaseHeaders(cfg, { 'Content-Type': 'application/json' }),
      body: JSON.stringify({
        id: bucket,
        name: bucket,
        public: isPublic,
      }),
    });
    if (createResp.ok || createResp.status === 409) {
      return true;
    }
    const errTxt = await createResp.text().catch(() => '');
    if (/already exists|Duplicate/i.test(errTxt)) {
      return true;
    }
    return false;
  } catch {
    return false;
  }
}

async function ensureSupabasePublicBucket(
  cfg: SupabaseServerConfig,
  bucket: string,
): Promise<boolean> {
  return ensureSupabaseBucket(cfg, bucket, true);
}

async function loadStateFromPrivateBucket<T>(
  cfg: SupabaseServerConfig,
): Promise<{ ok: true; state: T | null } | { ok: false; error: string }> {
  const resp = await fetch(
    `${cfg.url}/storage/v1/object/${encodeURIComponent(PRIVATE_STATE_BUCKET)}/${PRIVATE_STATE_PATH}`,
    {
      method: 'GET',
      headers: buildSupabaseHeaders(cfg, { Accept: 'application/json', 'Cache-Control': 'no-cache' }),
    },
  );
  if (resp.status === 404 || resp.status === 400) {
    const txt = await resp.text().catch(() => '');
    if (/not found|NoSuchKey|Bucket not found|Object not found/i.test(txt) || resp.status === 404) {
      await ensureSupabaseBucket(cfg, PRIVATE_STATE_BUCKET, false);
      return { ok: true, state: null };
    }
    return { ok: false, error: `Supabase private state read failed (${resp.status}): ${txt.slice(0, 140)}` };
  }
  if (!resp.ok) {
    const txt = await resp.text().catch(() => '');
    return { ok: false, error: `Supabase private state read failed (${resp.status}): ${txt.slice(0, 140)}` };
  }
  const text = await resp.text();
  if (!text.trim()) return { ok: true, state: null };
  try {
    const parsed = JSON.parse(text) as { state?: T } | T;
    if (parsed && typeof parsed === 'object' && 'state' in (parsed as Record<string, unknown>)) {
      return { ok: true, state: ((parsed as { state?: T }).state ?? null) as T | null };
    }
    return { ok: true, state: parsed as T };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? `Invalid state JSON: ${err.message}` : 'Invalid state JSON.',
    };
  }
}

async function saveStateToPrivateBucket<T>(
  cfg: SupabaseServerConfig,
  state: T,
): Promise<{ ok: boolean; error?: string }> {
  const payload = JSON.stringify({
    id: 'primary',
    updated_at: new Date().toISOString(),
    state,
  });

  const attempt = () =>
    fetch(
      `${cfg.url}/storage/v1/object/${encodeURIComponent(PRIVATE_STATE_BUCKET)}/${PRIVATE_STATE_PATH}`,
      {
        method: 'POST',
        headers: buildSupabaseHeaders(cfg, {
          'Content-Type': 'application/json',
          'x-upsert': 'true',
        }),
        body: payload,
      },
    );

  let resp = await attempt();
  if (!resp.ok) {
    const txt = await resp.text().catch(() => '');
    if (resp.status === 404 || /bucket|not found/i.test(txt)) {
      const created = await ensureSupabaseBucket(cfg, PRIVATE_STATE_BUCKET, false);
      if (created) {
        resp = await attempt();
      } else {
        return {
          ok: false,
          error: `Could not auto-create private state bucket "${PRIVATE_STATE_BUCKET}" (${resp.status}).`,
        };
      }
    } else {
      return {
        ok: false,
        error: `Supabase private state save failed (${resp.status}): ${txt.slice(0, 140)}`,
      };
    }
  }
  if (!resp.ok) {
    const retryTxt = await resp.text().catch(() => '');
    return {
      ok: false,
      error: `Supabase private state save failed (${resp.status}): ${retryTxt.slice(0, 140)}`,
    };
  }
  return { ok: true };
}

export async function ensureSupabaseReady(env?: RuntimeEnv): Promise<{
  configured: boolean;
  mode: PersistenceMode | 'local_only';
  ok: boolean;
  detail: string;
}> {
  const cfg = getSupabaseServerConfig(env);
  if (!cfg) {
    return {
      configured: false,
      mode: 'local_only',
      ok: true,
      detail: 'Supabase credentials not found; using local JSON persistence.',
    };
  }
  // Ensure media bucket exists automatically
  await ensureSupabasePublicBucket(cfg, getSupabaseStorageBucket(env));

  // Probe PostgREST table first; if missing, auto-provision private state bucket (zero SQL required)
  try {
    const probe = await fetch(
      `${cfg.url}/rest/v1/hoppic_platform_state?id=eq.primary&select=id&limit=1`,
      {
        method: 'GET',
        headers: buildSupabaseHeaders(cfg, { Accept: 'application/json' }),
      },
    );
    if (probe.ok) {
      detectedModeByOrigin.set(cfg.url, 'table');
      return {
        configured: true,
        mode: 'table',
        ok: true,
        detail: 'Supabase table hoppic_platform_state connected.',
      };
    }
    const errTxt = await probe.text().catch(() => '');
    if (isMissingTableResponse(probe.status, errTxt)) {
      const bucketOk = await ensureSupabaseBucket(cfg, PRIVATE_STATE_BUCKET, false);
      detectedModeByOrigin.set(cfg.url, 'private_bucket');
      return {
        configured: true,
        mode: 'private_bucket',
        ok: bucketOk,
        detail: bucketOk
          ? `Auto-provisioned private Supabase storage bucket "${PRIVATE_STATE_BUCKET}" (zero manual SQL needed).`
          : `Could not auto-create private bucket "${PRIVATE_STATE_BUCKET}".`,
      };
    }
    return {
      configured: true,
      mode: 'private_bucket',
      ok: false,
      detail: `Supabase check returned ${probe.status}: ${errTxt.slice(0, 120)}`,
    };
  } catch (err) {
    return {
      configured: true,
      mode: 'private_bucket',
      ok: false,
      detail: err instanceof Error ? err.message : 'Unable to reach Supabase.',
    };
  }
}

export async function loadPlatformStateFromSupabase<T>(
  env?: RuntimeEnv,
): Promise<{ ok: true; state: T | null; mode: PersistenceMode } | { ok: false; error: string }> {
  const cfg = getSupabaseServerConfig(env);
  if (!cfg) {
    return { ok: false, error: 'Supabase URL or service-role key not configured.' };
  }

  try {
    const knownMode = detectedModeByOrigin.get(cfg.url);
    if (knownMode === 'private_bucket') {
      const bucketRes = await loadStateFromPrivateBucket<T>(cfg);
      if (!bucketRes.ok) return bucketRes;
      return { ...bucketRes, mode: 'private_bucket' };
    }

    const resp = await fetch(
      `${cfg.url}/rest/v1/hoppic_platform_state?id=eq.primary&select=state&limit=1`,
      {
        method: 'GET',
        headers: buildSupabaseHeaders(cfg, { Accept: 'application/json' }),
      },
    );
    if (!resp.ok) {
      const txt = await resp.text().catch(() => '');
      if (isMissingTableResponse(resp.status, txt)) {
        // Zero-SQL fallback: transparently auto-create/use private Supabase storage bucket
        detectedModeByOrigin.set(cfg.url, 'private_bucket');
        const bucketRes = await loadStateFromPrivateBucket<T>(cfg);
        if (!bucketRes.ok) return bucketRes;
        return { ...bucketRes, mode: 'private_bucket' };
      }
      return { ok: false, error: `Supabase state read failed (${resp.status}): ${txt.slice(0, 140)}` };
    }
    detectedModeByOrigin.set(cfg.url, 'table');
    const rows = (await resp.json()) as Array<{ state?: T }>;
    return { ok: true, state: rows[0]?.state ?? null, mode: 'table' };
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
): Promise<{ ok: boolean; mode?: PersistenceMode; error?: string }> {
  const cfg = getSupabaseServerConfig(env);
  if (!cfg) {
    return { ok: false, error: 'Supabase URL or service-role key not configured.' };
  }

  try {
    const knownMode = detectedModeByOrigin.get(cfg.url);
    if (knownMode === 'private_bucket') {
      const bucketRes = await saveStateToPrivateBucket(cfg, state);
      return { ...bucketRes, mode: 'private_bucket' };
    }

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
      if (isMissingTableResponse(resp.status, txt)) {
        detectedModeByOrigin.set(cfg.url, 'private_bucket');
        const bucketRes = await saveStateToPrivateBucket(cfg, state);
        return { ...bucketRes, mode: 'private_bucket' };
      }
      return { ok: false, error: `Supabase state save failed (${resp.status}): ${txt.slice(0, 140)}` };
    }
    detectedModeByOrigin.set(cfg.url, 'table');
    return { ok: true, mode: 'table' };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Unable to persist state to Supabase.',
    };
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
