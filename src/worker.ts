/**
 * @file src/worker.ts
 * @description Cloudflare Workers production entry point for HopPic.
 * Serves the built Vite frontend via `[assets]` binding and routes `/api/*` +
 * `/auth/callback*` through the runtime-agnostic Web API router backed by
 * Supabase persistence and Cloudinary / Supabase cardless media storage.
 */

import {
  extractBearerToken,
  parseCookieHeader,
  SESSION_COOKIE_NAME,
  verifySignedSessionCookie,
} from './server/auth';
import { getEnvVar, runWithRuntimeEnv, type RuntimeEnv } from './server/runtimeEnv';
import { runBoundedWorkerScrapeBatch, syncScrapeCountsFromVideos } from './server/scraperCore';
import { ensureSeedExternalVideos } from './shared/seedExternalVideos';
import {
  createCleanInitialDatabase,
  ensureExternalSourceAccount,
  normalizeExistingDb,
  type StoredDatabase,
} from './server/storeCore';
import {
  isSupabaseConfigured,
  loadPlatformStateFromSupabase,
  savePlatformStateToSupabase,
} from './server/supabaseClient';
import {
  buildRobotsTxt,
  buildSitemapXml,
  extractVerificationToken,
  injectSeoIntoHtml,
  resolveSeoBaseUrl,
} from './server/seoHelpers';
import { handleWebApiRequest, type WebApiPlatformAdapter } from './server/webApi';

interface WorkerAssetsBinding {
  fetch: (input: Request | URL | string, init?: RequestInit) => Promise<Response>;
}

export interface WorkerEnv extends RuntimeEnv {
  ASSETS?: WorkerAssetsBinding;
}

interface ExecutionCtxLike {
  waitUntil?: (promise: Promise<unknown>) => void;
}

const CACHE_TTL_MS = 4000;
const WARMUP_RETRY_COOLDOWN_MS = 5 * 60 * 1000;
let cachedDb: StoredDatabase | null = null;
let cachedAtMs = 0;
let warmupInFlight = false;
let lastWarmupAttemptMs = 0;

function ensureWorkerFeedSeed(db: StoredDatabase): number {
  const account = ensureExternalSourceAccount(db);
  const added = ensureSeedExternalVideos(
    db,
    {
      id: account.id,
      username: account.username,
      displayName: account.displayName,
      avatarUrl: account.avatarUrl || '',
    },
    20,
  );
  if (added > 0) {
    syncScrapeCountsFromVideos(db);
  }
  return added;
}

function withSecurityHeaders(response: Response, extra?: Record<string, string>): Response {
  const headers = new Headers(response.headers);
  headers.set('X-Content-Type-Options', 'nosniff');
  headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');
  headers.set('X-Frame-Options', 'SAMEORIGIN');
  if (extra) {
    for (const [k, v] of Object.entries(extra)) {
      headers.set(k, v);
    }
  }
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

function isNoStoreStaticPath(pathname: string, contentType: string): boolean {
  if (contentType.includes('text/html')) return true;
  if (
    pathname === '/' ||
    pathname === '/index.html' ||
    pathname === '/sw.js' ||
    pathname === '/registerSW.js' ||
    pathname === '/version.json' ||
    pathname === '/manifest.webmanifest' ||
    pathname === '/manifest.json'
  ) {
    return true;
  }
  if (/^\/workbox-[^/]+\.js$/i.test(pathname)) return true;
  return false;
}

async function loadWorkerDatabase(env: WorkerEnv, forceFresh = false): Promise<StoredDatabase> {
  const now = Date.now();
  if (!forceFresh && cachedDb && now - cachedAtMs < CACHE_TTL_MS) {
    ensureWorkerFeedSeed(cachedDb);
    return cachedDb;
  }

  if (!isSupabaseConfigured(env)) {
    if (!cachedDb) {
      const initial = createCleanInitialDatabase(0, env);
      ensureWorkerFeedSeed(initial);
      cachedDb = initial;
    } else {
      ensureWorkerFeedSeed(cachedDb);
    }
    cachedAtMs = now;
    return cachedDb;
  }

  const loaded = await loadPlatformStateFromSupabase<StoredDatabase>(env);
  if (!loaded.ok) {
    throw new Error(loaded.error);
  }

  let db: StoredDatabase;
  if (!loaded.state) {
    db = createCleanInitialDatabase(0, env);
    ensureWorkerFeedSeed(db);
    await savePlatformStateToSupabase(db, env);
  } else {
    db = normalizeExistingDb(loaded.state, env);
    const seededCount = ensureWorkerFeedSeed(db);
    if (seededCount > 0) {
      // Persist asynchronously so read requests never block on Supabase write latency
      void savePlatformStateToSupabase(db, env).catch((err) => {
        console.warn('[HopPic Worker] Seed persistence deferred:', err);
      });
    }
  }

  cachedDb = db;
  cachedAtMs = now;
  return db;
}

async function loadWorkerDatabaseSafe(
  env: WorkerEnv,
  forceFresh = false,
): Promise<StoredDatabase | null> {
  try {
    return await loadWorkerDatabase(env, forceFresh);
  } catch (err) {
    console.warn('[HopPic Worker] SEO DB lookup fallback:', err);
    return cachedDb;
  }
}

async function saveWorkerDatabase(db: StoredDatabase, env: WorkerEnv): Promise<void> {
  cachedDb = db;
  cachedAtMs = Date.now();
  if (!isSupabaseConfigured(env)) {
    return;
  }
  const saved = await savePlatformStateToSupabase(db, env);
  if (!saved.ok) {
    throw new Error(saved.error || 'Failed to persist datastore snapshot to Supabase.');
  }
}

export default {
  async fetch(request: Request, env: WorkerEnv, ctx?: ExecutionCtxLike): Promise<Response> {
    const url = new URL(request.url);
    const pathname = url.pathname;

    // 1. Route API and Google OAuth 2.0 start/callback requests through unified Web API handler
    if (
      pathname === '/api' ||
      pathname.startsWith('/api/') ||
      pathname === '/auth/callback' ||
      pathname === '/auth/callback/' ||
      pathname === '/auth/google/start' ||
      pathname === '/auth/google/start/'
    ) {
      return runWithRuntimeEnv(env, async () => {
        const isMutation = ['POST', 'PUT', 'PATCH', 'DELETE'].includes(request.method.toUpperCase());
        const adapter: WebApiPlatformAdapter = {
          runtime: 'worker',
          env,
          loadDb: async () => {
            let db = await loadWorkerDatabase(env, isMutation);
            if (!isMutation && isSupabaseConfigured(env)) {
              const cookies = parseCookieHeader(request.headers.get('cookie'));
              const rawToken =
                cookies[SESSION_COOKIE_NAME] || extractBearerToken(request.headers.get('authorization'));
              const presentedSessionId = verifySignedSessionCookie(rawToken, env);
              if (presentedSessionId && !db.sessions.some((s) => s.id === presentedSessionId)) {
                db = await loadWorkerDatabase(env, true);
              }
            }
            const nowMs = Date.now();
            if (
              pathname === '/api/feed' &&
              !warmupInFlight &&
              db.videos.length < 300 &&
              nowMs - lastWarmupAttemptMs >= WARMUP_RETRY_COOLDOWN_MS
            ) {
              warmupInFlight = true;
              lastWarmupAttemptMs = nowMs;
              const warmTask = runBoundedWorkerScrapeBatch(db, 40)
                .then(() => saveWorkerDatabase(db, env))
                .catch((err) => {
                  console.warn('[HopPic Worker] Background external feed expansion skipped:', err);
                })
                .finally(() => {
                  warmupInFlight = false;
                });
              if (ctx?.waitUntil) {
                ctx.waitUntil(warmTask);
              }
            }
            return db;
          },
          saveDb: (db) => saveWorkerDatabase(db, env),
          getScrapeStatus: async (db) => ({ ...syncScrapeCountsFromVideos(db) }),
          runScrapeBatch: async (db, maxNewVideos) => {
            const status = await runBoundedWorkerScrapeBatch(db, maxNewVideos || 80);
            return status;
          },
        };

        const response = await handleWebApiRequest(request, adapter);
        return withSecurityHeaders(response);
      });
    }

    // 2. Dynamic robots.txt and sitemap.xml for Google / Bing crawlers on workers.dev or custom domains
    if (pathname === '/robots.txt') {
      const db = await loadWorkerDatabaseSafe(env, false);
      const base = resolveSeoBaseUrl(url.origin, db?.config.publicAppUrl);
      return withSecurityHeaders(
        new Response(buildRobotsTxt(base), {
          status: 200,
          headers: {
            'Content-Type': 'text/plain; charset=utf-8',
            'Cache-Control': 'public, max-age=300',
          },
        }),
      );
    }

    if (pathname === '/sitemap.xml') {
      const db = await loadWorkerDatabaseSafe(env, false);
      const base = resolveSeoBaseUrl(url.origin, db?.config.publicAppUrl);
      return withSecurityHeaders(
        new Response(buildSitemapXml(base, db), {
          status: 200,
          headers: {
            'Content-Type': 'application/xml; charset=utf-8',
            'Cache-Control': 'public, max-age=300',
          },
        }),
      );
    }

    // 3. Reject unhosted legacy /uploads/ calls cleanly if static assets do not provide them
    if (pathname.startsWith('/uploads/')) {
      return withSecurityHeaders(
        new Response(
          JSON.stringify({
            error:
              'Local /uploads storage is unavailable on Cloudflare Workers. Configure Cloudinary or Supabase Storage.',
          }),
          {
            status: 404,
            headers: {
              'Content-Type': 'application/json; charset=utf-8',
              'Cache-Control': 'no-store',
            },
          },
        ),
      );
    }

    // 4. Serve built Vite SPA & static files from Workers Assets binding
    if (!env.ASSETS || typeof env.ASSETS.fetch !== 'function') {
      return withSecurityHeaders(
        new Response(
          `HopPic static asset binding (ASSETS) is missing in ${getEnvVar('HOPPIC_ENVIRONMENT', env) || 'worker'}.`,
          {
            status: 500,
            headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' },
          },
        ),
      );
    }

    const assetResp = await env.ASSETS.fetch(request);
    const contentType = assetResp.headers.get('content-type') || '';

    // Inject canonical, og:url & Google/Bing verification meta tags directly into raw HTML
    // so Search Console verifies ownership without needing JavaScript execution.
    if (contentType.includes('text/html') && assetResp.status === 200) {
      const isEntryHtml = pathname === '/' || pathname === '/index.html';
      const db = await loadWorkerDatabaseSafe(env, isEntryHtml);
      const base = resolveSeoBaseUrl(url.origin, db?.config.publicAppUrl);
      const googleSiteVerification =
        extractVerificationToken(db?.config.googleSiteVerification) ||
        extractVerificationToken(getEnvVar('GOOGLE_SITE_VERIFICATION', env));
      const bingSiteVerification =
        extractVerificationToken(db?.config.bingSiteVerification) ||
        extractVerificationToken(getEnvVar('BING_SITE_VERIFICATION', env));

      const headers = new Headers(assetResp.headers);
      headers.delete('content-length');
      headers.delete('content-encoding');
      headers.delete('etag');
      headers.set('Cache-Control', 'no-store, no-cache, must-revalidate');

      if (request.method.toUpperCase() === 'HEAD') {
        return withSecurityHeaders(new Response(null, { status: 200, headers }));
      }

      const rawHtml = await assetResp.text();
      const injectedHtml = injectSeoIntoHtml(rawHtml, {
        baseUrl: base,
        googleSiteVerification,
        bingSiteVerification,
      });
      return withSecurityHeaders(
        new Response(injectedHtml, {
          status: assetResp.status,
          statusText: assetResp.statusText,
          headers,
        }),
      );
    }

    if (isNoStoreStaticPath(pathname, contentType)) {
      return withSecurityHeaders(assetResp, {
        'Cache-Control': 'no-store, no-cache, must-revalidate',
      });
    }

    if (pathname.startsWith('/assets/')) {
      return withSecurityHeaders(assetResp, {
        'Cache-Control': 'public, max-age=31536000, immutable',
      });
    }

    return withSecurityHeaders(assetResp);
  },
};
