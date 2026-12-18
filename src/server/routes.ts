/**
 * @file src/server/routes.ts
 * @description Express-to-Web-API bridge for HopPic Node.js server.
 * Delegates all API routes and Google OAuth 2.0 callbacks to the unified
 * runtime-agnostic handler in `src/server/webApi.ts`.
 */

import fs from 'node:fs';
import path from 'node:path';
import express, { type Request as ExpressRequest, type Response as ExpressResponse } from 'express';
import { externalScraper } from './externalScraper';
import { runWithRuntimeEnv, type RuntimeEnv } from './runtimeEnv';
import {
  ensureExternalSourceAccount,
  hydrateDatabaseFromSupabase,
  loadDb,
  saveDb,
  UPLOADS_DIR,
} from './store';
import { handleWebApiRequest, type WebApiPlatformAdapter } from './webApi';

const MAX_MULTIPART_BODY_BYTES = 60 * 1024 * 1024;

function getSafeUploadPath(fileName: string): string {
  const base = path.basename(fileName);
  return path.join(UPLOADS_DIR, base);
}

function createNodeWebAdapter(): WebApiPlatformAdapter {
  const env = process.env as unknown as RuntimeEnv;
  return {
    runtime: 'node',
    env,
    loadDb: async () => {
      await hydrateDatabaseFromSupabase(env);
      const db = loadDb();
      ensureExternalSourceAccount(db);
      return db;
    },
    saveDb: async (db) => {
      saveDb(db, env);
    },
    saveLocalUpload: async (fileName, bytes) => {
      fs.mkdirSync(UPLOADS_DIR, { recursive: true });
      const safeName = path.basename(fileName);
      fs.writeFileSync(getSafeUploadPath(safeName), bytes);
      return `/uploads/${safeName}`;
    },
    deleteLocalUpload: async (assetUrl) => {
      try {
        const diskPath = getSafeUploadPath(assetUrl);
        if (fs.existsSync(diskPath)) {
          fs.unlinkSync(diskPath);
        }
        if (fs.existsSync(diskPath)) {
          return { ok: false, error: 'File still exists on local disk after unlink verification.' };
        }
        return { ok: true };
      } catch (err) {
        return { ok: false, error: err instanceof Error ? err.message : 'Failed to delete local upload.' };
      }
    },
    readLocalUpload: async (safeFileName) => {
      const diskPath = getSafeUploadPath(safeFileName);
      if (!fs.existsSync(diskPath)) return null;
      const buf = fs.readFileSync(diskPath);
      return { bytes: new Uint8Array(buf), size: buf.byteLength };
    },
    getAndroidPackageSizeBytes: () => {
      const zipPath = path.resolve(process.cwd(), 'public', 'downloads', 'hoppic-android-app.zip');
      return fs.existsSync(zipPath) ? fs.statSync(zipPath).size : null;
    },
    getIosPackageSizeBytes: () => {
      const zipPath = path.resolve(process.cwd(), 'public', 'downloads', 'hoppic-ios-app.zip');
      return fs.existsSync(zipPath) ? fs.statSync(zipPath).size : null;
    },
    getScrapeStatus: async () => externalScraper.getStatus(),
    runScrapeBatch: async (_db, maxNewVideos) => externalScraper.runBatch(maxNewVideos || 150),
  };
}

async function readRawRequestBytes(req: ExpressRequest, maxBytes: number): Promise<Uint8Array> {
  const chunks: Buffer[] = [];
  let total = 0;
  for await (const chunk of req) {
    const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    total += buf.byteLength;
    if (total > maxBytes) {
      throw Object.assign(new Error('Upload payload exceeds maximum permitted size.'), { statusCode: 413 });
    }
    chunks.push(buf);
  }
  return new Uint8Array(Buffer.concat(chunks));
}

async function expressToWebRequest(req: ExpressRequest): Promise<Request> {
  const protoHeader = req.headers['x-forwarded-proto'];
  const proto =
    typeof protoHeader === 'string' && protoHeader.trim()
      ? protoHeader.split(',')[0].trim()
      : req.protocol || 'http';
  const forwardedHostHeader = req.headers['x-forwarded-host'];
  const host =
    typeof forwardedHostHeader === 'string' && forwardedHostHeader.trim()
      ? forwardedHostHeader.split(',')[0].trim()
      : req.headers.host || 'localhost:3000';
  const targetUrl = `${proto}://${host}${req.originalUrl || req.url}`;
  const method = (req.method || 'GET').toUpperCase();

  const headers = new Headers();
  for (const [key, value] of Object.entries(req.headers)) {
    if (value === undefined) continue;
    if (key.toLowerCase() === 'connection' || key.toLowerCase() === 'keep-alive') continue;
    if (Array.isArray(value)) {
      for (const item of value) headers.append(key, item);
    } else {
      headers.set(key, String(value));
    }
  }
  if (!headers.has('x-forwarded-for') && req.ip) {
    headers.set('x-forwarded-for', req.ip);
  }

  if (method === 'GET' || method === 'HEAD') {
    return new Request(targetUrl, { method, headers });
  }

  const contentType = (headers.get('content-type') || '').toLowerCase();
  if (contentType.includes('application/json') || req.readableEnded) {
    headers.delete('content-length');
    const rawBuf = (req as ExpressRequest & { rawBody?: Buffer }).rawBody;
    const serialized = rawBuf
      ? rawBuf.toString('utf8')
      : req.body && typeof req.body === 'object'
      ? JSON.stringify(req.body)
      : typeof req.body === 'string'
      ? req.body
      : '';
    return new Request(targetUrl, {
      method,
      headers,
      body: serialized,
    });
  }

  const declaredLen = Number(req.headers['content-length'] || 0);
  if (Number.isFinite(declaredLen) && declaredLen > MAX_MULTIPART_BODY_BYTES) {
    throw Object.assign(new Error('Upload payload exceeds 60MB transport ceiling.'), { statusCode: 413 });
  }

  const rawBytes = await readRawRequestBytes(req, MAX_MULTIPART_BODY_BYTES);
  headers.delete('content-length');
  const bodyCopy = new Uint8Array(rawBytes.byteLength);
  bodyCopy.set(rawBytes);
  return new Request(targetUrl, {
    method,
    headers,
    body: bodyCopy,
  });
}

async function sendWebResponseToExpress(webResponse: Response, res: ExpressResponse): Promise<void> {
  res.status(webResponse.status);

  const headersObj = webResponse.headers as Headers & { getSetCookie?: () => string[] };
  const setCookies = typeof headersObj.getSetCookie === 'function' ? headersObj.getSetCookie() : [];
  for (const cookie of setCookies) {
    res.append('Set-Cookie', cookie);
  }

  webResponse.headers.forEach((value, key) => {
    if (key.toLowerCase() === 'set-cookie') return;
    res.setHeader(key, value);
  });

  if (!webResponse.body) {
    res.end();
    return;
  }

  const reader = webResponse.body.getReader();
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value && value.byteLength > 0) {
        res.write(Buffer.from(value));
      }
    }
    res.end();
  } catch {
    res.end();
  }
}

async function dispatchThroughWebApi(req: ExpressRequest, res: ExpressResponse): Promise<void> {
  try {
    const adapter = createNodeWebAdapter();
    const webRequest = await expressToWebRequest(req);
    const webResponse = await runWithRuntimeEnv(adapter.env, () =>
      handleWebApiRequest(webRequest, adapter),
    );
    await sendWebResponseToExpress(webResponse, res);
  } catch (err) {
    const status = (err as { statusCode?: number })?.statusCode || 500;
    const message = err instanceof Error ? err.message : 'Internal server error.';
    if (!res.headersSent) {
      res.status(status).json({ error: message });
    } else {
      res.end();
    }
  }
}

export async function handleGoogleOAuthCallback(req: ExpressRequest, res: ExpressResponse): Promise<void> {
  await dispatchThroughWebApi(req, res);
}

export function createApiRouter(): express.Router {
  const router = express.Router();
  router.use((req: ExpressRequest, res: ExpressResponse) => {
    void dispatchThroughWebApi(req, res);
  });
  return router;
}
