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
import { hydrateDatabaseFromSupabase, loadDb } from './src/server/store';
import type { RuntimeEnv } from './src/server/runtimeEnv';

const PORT = Number(process.env['PORT']) || 3000;

function resolvePublicBaseUrl(req: express.Request): string {
  try {
    const db = loadDb();
    if (db.config.publicAppUrl && /^https?:\/\//i.test(db.config.publicAppUrl)) {
      return db.config.publicAppUrl.replace(/\/+$/, '');
    }
  } catch {
    // fallback to request host
  }
  const proto = String(req.headers['x-forwarded-proto'] || req.protocol || 'https').split(',')[0].trim();
  const host = String(req.headers['x-forwarded-host'] || req.headers.host || `localhost:${PORT}`).split(',')[0].trim();
  return `${proto}://${host}`;
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function escapeHtmlAttr(value: string): string {
  return value.replace(/[^a-zA-Z0-9._-]/g, '').slice(0, 140);
}

async function startServer(): Promise<void> {
  const app = express();
  app.set('trust proxy', 1);

  app.use(
    express.json({
      limit: '2mb',
      verify: (req, _res, buf) => {
        (req as express.Request & { rawBody?: Buffer }).rawBody = buf;
      },
    }),
  );

  // Dynamic robots.txt for search engine crawlers
  app.get('/robots.txt', (req, res) => {
    const base = resolvePublicBaseUrl(req);
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=3600');
    res.send(
      [
        'User-agent: *',
        'Allow: /',
        'Disallow: /api/',
        'Disallow: /auth/callback',
        '',
        `Sitemap: ${base}/sitemap.xml`,
        '',
      ].join('\n'),
    );
  });

  // Dynamic XML sitemap listing public pages, communities, and top creators/videos
  app.get('/sitemap.xml', (req, res) => {
    const base = resolvePublicBaseUrl(req);
    const today = new Date().toISOString().slice(0, 10);
    const urls: Array<{ loc: string; lastmod: string; changefreq: string; priority: string }> = [
      { loc: `${base}/`, lastmod: today, changefreq: 'hourly', priority: '1.0' },
      { loc: `${base}/?tab=discover`, lastmod: today, changefreq: 'hourly', priority: '0.9' },
      { loc: `${base}/?tab=friends`, lastmod: today, changefreq: 'daily', priority: '0.8' },
      { loc: `${base}/?tab=store`, lastmod: today, changefreq: 'daily', priority: '0.8' },
      { loc: `${base}/?tab=live`, lastmod: today, changefreq: 'hourly', priority: '0.8' },
      { loc: `${base}/?tab=legal&doc=privacy`, lastmod: today, changefreq: 'monthly', priority: '0.5' },
      { loc: `${base}/?tab=legal&doc=terms`, lastmod: today, changefreq: 'monthly', priority: '0.5' },
      { loc: `${base}/?tab=legal&doc=guidelines`, lastmod: today, changefreq: 'monthly', priority: '0.5' },
      { loc: `${base}/?tab=legal&doc=security`, lastmod: today, changefreq: 'monthly', priority: '0.5' },
    ];
    try {
      const db = loadDb();
      for (const vid of db.videos.filter((v) => v.visibility === 'public' && !v.archivedAt).slice(0, 40)) {
        const mod = (vid.createdAt || today).slice(0, 10);
        urls.push({
          loc: `${base}/?v=${encodeURIComponent(vid.id)}`,
          lastmod: mod,
          changefreq: 'weekly',
          priority: '0.6',
        });
      }
      for (const u of db.users.filter((usr) => !usr.restrictionReason && usr.username).slice(0, 25)) {
        urls.push({
          loc: `${base}/?u=${encodeURIComponent(u.username)}`,
          lastmod: today,
          changefreq: 'weekly',
          priority: '0.5',
        });
      }
    } catch {
      // keep core routes
    }
    const xml = [
      '<?xml version="1.0" encoding="UTF-8"?>',
      '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
      ...urls.map(
        (u) =>
          `  <url><loc>${escapeXml(u.loc)}</loc><lastmod>${u.lastmod}</lastmod><changefreq>${u.changefreq}</changefreq><priority>${u.priority}</priority></url>`,
      ),
      '</urlset>',
    ].join('\n');
    res.setHeader('Content-Type', 'application/xml; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=3600');
    res.send(xml);
  });

  // Google OAuth 2.0 callback routes (with and without trailing slash)
  app.get(['/auth/callback', '/auth/callback/'], handleGoogleOAuthCallback);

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
      const extras: string[] = [`<link rel="canonical" href="${escapeXml(base)}/" />`, `<meta property="og:url" content="${escapeXml(base)}/" />`];
      if (db.config.googleSiteVerification) {
        extras.push(`<meta name="google-site-verification" content="${escapeHtmlAttr(db.config.googleSiteVerification)}" />`);
      }
      if (db.config.bingSiteVerification) {
        extras.push(`<meta name="msvalidate.01" content="${escapeHtmlAttr(db.config.bingSiteVerification)}" />`);
      }
      return html.replace('</head>', `    ${extras.join('\n    ')}\n  </head>`);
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
          if (base === 'index.html' || base === 'sw.js' || base === 'manifest.webmanifest') {
            res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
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
        externalScraper.ensureBackgroundScrapeStarted();
      });
  });
}

startServer().catch((err) => {
  console.error('Failed to start HopPic server:', err);
  process.exit(1);
});
