/**
 * @file server.ts
 * @description Main Express entry point for HopPic.
 */

import 'dotenv/config';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { createServer as createViteServer } from 'vite';
import { externalScraper } from './src/server/externalScraper';
import { createApiRouter, handleGoogleOAuthCallback } from './src/server/routes';
import {
  buildRobotsTxt,
  buildSitemapXml,
  extractVerificationToken,
  injectSeoIntoHtml,
  resolveSeoBaseUrl,
} from './src/server/seoHelpers';
import { hydrateDatabaseFromSupabase, loadDb } from './src/server/store';
import type { RuntimeEnv } from './src/server/runtimeEnv';

const PORT = Number(process.env['PORT']) || 3000;

function resolvePublicBaseUrl(req: express.Request): string {
  const proto = String(req.headers['x-forwarded-proto'] || req.protocol || 'https').split(',')[0].trim();
  const host = String(req.headers['x-forwarded-host'] || req.headers.host || `localhost:${PORT}`).split(',')[0].trim();
  const fallback = `${proto}://${host}`;
  try {
    const db = loadDb();
    return resolveSeoBaseUrl(fallback, db.config.publicAppUrl);
  } catch {
    return fallback;
  }
}

async function startServer(): Promise<void> {
  const app = express();
  app.set('trust proxy', 1);

  app.use(
    express.json({
      limit: '12mb',
      verify: (req, _res, buf) => {
        (req as express.Request & { rawBody?: Buffer }).rawBody = buf;
      },
    }),
  );

  // Dynamic robots.txt for search engine crawlers
  app.get('/robots.txt', (req, res) => {
    const base = resolvePublicBaseUrl(req);
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=300');
    res.send(buildRobotsTxt(base));
  });

  // Dynamic XML sitemap listing public pages, communities, and top creators/videos
  app.get('/sitemap.xml', (req, res) => {
    const base = resolvePublicBaseUrl(req);
    let db = null;
    try {
      db = loadDb();
    } catch {
      // keep core routes
    }
    res.setHeader('Content-Type', 'application/xml; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=300');
    res.send(buildSitemapXml(base, db));
  });

  // Google OAuth 2.0 start & callback routes (with and without trailing slash)
  app.get(
    ['/auth/google/start', '/auth/google/start/', '/auth/callback', '/auth/callback/'],
    handleGoogleOAuthCallback,
  );

  // Mount HopPic API routes
  app.use('/api', createApiRouter());

  // Serve real user-uploaded videos with explicit byte-range support for mid-video seeking & buffering
  app.use(
    '/uploads',
    express.static(path.resolve(process.cwd(), 'public', 'uploads'), {
      setHeaders: (res) => {
        res.setHeader('Accept-Ranges', 'bytes');
        res.setHeader('Cache-Control', 'public, max-age=86400');
      },
    }),
  );
  // Serve native Android app package downloads
  app.use('/downloads', express.static(path.resolve(process.cwd(), 'public', 'downloads')));

  const injectSeoTags = (html: string, req: express.Request): string => {
    try {
      const db = loadDb();
      const base = resolvePublicBaseUrl(req);
      return injectSeoIntoHtml(html, {
        baseUrl: base,
        googleSiteVerification:
          extractVerificationToken(db.config.googleSiteVerification) ||
          extractVerificationToken(process.env['GOOGLE_SITE_VERIFICATION']),
        bingSiteVerification:
          extractVerificationToken(db.config.bingSiteVerification) ||
          extractVerificationToken(process.env['BING_SITE_VERIFICATION']),
      });
    } catch {
      return html;
    }
  };

  if (process.env['NODE_ENV'] === 'production') {
    const distDir = path.resolve(process.cwd(), 'dist');
    const indexPath = path.join(distDir, 'index.html');
    app.use(
      express.static(distDir, {
        index: false,
        setHeaders: (res, filePath) => {
          const base = path.basename(filePath);
          const normalized = filePath.replace(/\\/g, '/');
          if (
            base === 'index.html' ||
            base === 'sw.js' ||
            base === 'registerSW.js' ||
            base === 'version.json' ||
            base === 'manifest.webmanifest' ||
            base === 'manifest.json' ||
            /^workbox-[^/]+\.js$/i.test(base)
          ) {
            res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
          } else if (normalized.includes('/assets/')) {
            res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
          }
        },
      }),
    );
    app.get(/.*/, (req, res) => {
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
      try {
        const rawHtml = fs.readFileSync(indexPath, 'utf8');
        res.setHeader('Content-Type', 'text/html; charset=utf-8');
        res.send(injectSeoTags(rawHtml, req));
      } catch {
        res.sendFile(indexPath);
      }
    });
  } else {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`HopPic server running on http://localhost:${PORT}`);
    void hydrateDatabaseFromSupabase(process.env as unknown as RuntimeEnv)
      .catch((err) => console.warn('[HopPic Persistence] Startup hydrate error:', err))
      .finally(() => {
        let lastCacheBump = 0;
        externalScraper.setOnBatchAdded(() => {
          const now = Date.now();
          if (now - lastCacheBump >= 5000) {
            lastCacheBump = now;
            void import('./src/server/catalogCache')
              .then((m) => m.invalidateCatalogCache())
              .catch(() => {});
          }
        });
        externalScraper.ensureBackgroundScrapeStarted();
      });
  });
}

startServer().catch((err) => {
  console.error('Failed to start HopPic server:', err);
  process.exit(1);
});
