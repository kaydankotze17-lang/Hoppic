/**
 * @file server.ts
 * @description Main Express entry point for HopPic.
 */

import 'dotenv/config';
import express from 'express';
import path from 'node:path';
import { createServer as createViteServer } from 'vite';
import { externalScraper } from './src/server/externalScraper';
import { createApiRouter, handleGoogleOAuthCallback } from './src/server/routes';
import { hydrateDatabaseFromSupabase } from './src/server/store';
import type { RuntimeEnv } from './src/server/runtimeEnv';

const PORT = Number(process.env['PORT']) || 3000;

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

  if (process.env['NODE_ENV'] === 'production') {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(
      express.static(distDir, {
        setHeaders: (res, filePath) => {
          const base = path.basename(filePath);
          if (base === 'index.html' || base === 'sw.js' || base === 'manifest.webmanifest') {
            res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
          }
        },
      }),
    );
    app.get(/.*/, (_req, res) => {
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
      res.sendFile(path.join(distDir, 'index.html'));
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
