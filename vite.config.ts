import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

const BUILD_ID =
  process.env.HOPPIC_BUILD_ID ||
  new Date().toISOString().replace(/[-:.TZ]/g, '').slice(0, 14);

export default defineConfig(({ command }) => {
  const runtimeBuildId = command === 'build' ? BUILD_ID : 'dev';

  return {
    define: {
      __HOPPIC_BUILD_ID__: JSON.stringify(runtimeBuildId),
    },
    build: {
      target: 'es2022',
      cssCodeSplit: true,
      chunkSizeWarningLimit: 900,
      rollupOptions: {
        output: {
          manualChunks(id) {
            if (!id.includes('node_modules')) return undefined;
            if (id.includes('/react/') || id.includes('/react-dom/') || id.includes('/scheduler/')) {
              return 'react-vendor';
            }
            if (id.includes('lucide-react')) {
              return 'icons-vendor';
            }
            return undefined;
          },
        },
      },
    },
    plugins: [
      react(),
      tailwindcss(),
      VitePWA({
        registerType: 'autoUpdate',
        includeAssets: ['icon.svg', 'apple-touch-icon.png'],
        manifest: {
          id: '/',
          name: 'HopPic',
          short_name: 'HopPic',
          description: 'Your world. One swipe away. Short-form vertical video platform and communities.',
          theme_color: '#121315',
          background_color: '#121315',
          display: 'standalone',
          orientation: 'portrait-primary',
          start_url: '/',
          scope: '/',
          icons: [
            {
              src: '/pwa-192x192.png',
              sizes: '192x192',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: '/pwa-512x512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: '/pwa-maskable-512x512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'maskable',
            },
          ],
        },
        workbox: {
          cleanupOutdatedCaches: true,
          skipWaiting: true,
          clientsClaim: true,
          // Only precache static icons/manifest — NEVER precache index.html or 3MB+ of JS/CSS
          // chunks so deploys appear on the very first load instead of requiring 10+ reloads.
          globPatterns: ['icon.svg', 'apple-touch-icon.png', 'pwa-*.png', 'manifest.webmanifest'],
          globIgnores: ['**/node_modules/**/*', 'downloads/**', 'assets/aistudio/**'],
          navigateFallback: null,
          runtimeCaching: [
            {
              urlPattern: ({ url }) =>
                url.pathname.startsWith('/api/') ||
                url.pathname.startsWith('/auth/') ||
                url.pathname.startsWith('/downloads/') ||
                url.pathname === '/version.json' ||
                url.pathname === '/manifest.webmanifest',
              handler: 'NetworkOnly',
            },
            {
              urlPattern: ({ request, url }) =>
                request.mode === 'navigate' || url.pathname === '/' || url.pathname === '/index.html',
              handler: 'NetworkFirst',
              options: {
                cacheName: 'hoppic-html',
                networkTimeoutSeconds: 3,
                expiration: {
                  maxEntries: 5,
                  maxAgeSeconds: 60 * 60,
                },
              },
            },
            {
              urlPattern: ({ url }) => url.pathname.startsWith('/assets/'),
              handler: 'CacheFirst',
              options: {
                cacheName: 'hoppic-hashed-assets',
                expiration: {
                  maxEntries: 150,
                  maxAgeSeconds: 60 * 60 * 24 * 30,
                },
              },
            },
          ],
        },
        devOptions: {
          enabled: false,
        },
      }),
      // Injects the exact build ID into index.html and emits dist/version.json so clients
      // detect newly deployed versions instantly and reload once cleanly.
      {
        name: 'hoppic-version-manifest',
        apply: 'build',
        transformIndexHtml(html) {
          return html.replace(
            '</head>',
            `    <meta name="hoppic-build" content="${runtimeBuildId}" />\n  </head>`,
          );
        },
        closeBundle(error?: Error): void {
          if (error) return;
          const distDir = path.resolve(__dirname, 'dist');
          if (fs.existsSync(distDir)) {
            fs.writeFileSync(
              path.join(distDir, 'version.json'),
              JSON.stringify(
                { buildId: runtimeBuildId, builtAt: new Date().toISOString() },
                null,
                2,
              ),
              'utf8',
            );
          }
        },
      },
      // Copies src/assets into dist/ so root-relative URLs like
      // "/src/assets/images/..." (e.g. generate_image output) still resolve
      // in production builds. Do not remove.
      {
        name: 'copy-unbundled-src-assets',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const distDir = path.resolve(__dirname, 'dist');
          const srcAssets = path.resolve(__dirname, 'src/assets');
          const distAssets = path.resolve(distDir, 'src/assets');
          if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, { recursive: true, force: true });
          }
        },
      },
    ],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
