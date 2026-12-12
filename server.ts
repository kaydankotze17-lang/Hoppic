/**
 * @file server.ts
 * @description Main Express entry point for HopPic Flow.
 *
 * Beginner Note:
 * In development, this server mounts Vite's middleware so React hot-compiles
 * on port 3000 alongside our `/api/*` backend routes. In production, it serves
 * the built static files from `/dist`.
 */

import 'dotenv/config';
import express from 'express';
import path from 'node:path';
import { createServer as createViteServer } from 'vite';
import { createApiRouter } from './src/server/routes';

const PORT = Number(process.env.PORT) || 3000;

async function startServer(): Promise<void> {
  const app = express();
  app.set('trust proxy', 1);

  // Parse JSON payloads cleanly with reasonable size cap
  app.use(express.json({ limit: '2mb' }));

  // Mount HopPic API routes
  app.use('/api', createApiRouter());

  // Serve uploaded user videos & curated demo videos cleanly with Range support
  app.use('/uploads', express.static(path.resolve(process.cwd(), 'public', 'uploads')));
  app.use('/demo-videos', express.static(path.resolve(process.cwd(), 'public', 'demo-videos')));

  if (process.env.NODE_ENV === 'production') {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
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
    console.log(`HopPic Flow server running on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start HopPic server:', err);
  process.exit(1);
});
