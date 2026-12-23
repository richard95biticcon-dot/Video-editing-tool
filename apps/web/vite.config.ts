import { fileURLToPath } from 'node:url';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import type { Plugin } from 'vite';
import { defineConfig } from 'vitest/config';
// A relative import (not '@guild/shared') so Vite bundles it into the config instead of asking Node to load TypeScript.
import { BRAND } from '../../packages/shared/src/brand.ts';
import { serviceWorker } from './src/platform/tooling/sw-plugin.ts';

const API_TARGET = process.env.GUILD_API_TARGET ?? 'http://localhost:8787';

/** Canvas colours of the two themes (see src/styles/tokens.css); used before any CSS has loaded. */
const CANVAS_LIGHT = '#faf8f4';

/**
 * The web app manifest, generated from BRAND so the product name lives in one place.
 * Served at /manifest.webmanifest by the dev server and written to the build output.
 */
function webManifest(): Plugin {
  const manifest = JSON.stringify(
    {
      id: '/',
      name: BRAND.name,
      short_name: BRAND.shortName,
      description: BRAND.tagline,
      start_url: '/home',
      scope: '/',
      lang: 'en',
      dir: 'ltr',
      display: 'standalone',
      display_override: ['standalone', 'minimal-ui'],
      // Opening the installed app, a shortcut or a captured link reuses the window that is already open.
      launch_handler: { client_mode: ['navigate-existing', 'auto'] },
      orientation: 'any',
      background_color: CANVAS_LIGHT,
      theme_color: BRAND.themeColor,
      categories: ['education', 'business', 'social'],
      icons: [
        { src: '/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
        { src: '/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
        { src: '/icon-maskable-192.png', sizes: '192x192', type: 'image/png', purpose: 'maskable' },
        { src: '/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        { src: '/favicon.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any' },
      ],
      shortcuts: [
        {
          name: 'Library',
          description: 'Browse tracks and continue a lesson',
          url: '/learn',
          icons: [{ src: '/shortcut-learn.png', sizes: '192x192', type: 'image/png' }],
        },
        {
          name: 'Community',
          description: 'See what members are discussing',
          url: '/community',
          icons: [{ src: '/shortcut-community.png', sizes: '192x192', type: 'image/png' }],
        },
        {
          name: 'AI coach',
          description: 'Ask the coach about your marketing',
          url: '/coach',
          icons: [{ src: '/shortcut-coach.png', sizes: '192x192', type: 'image/png' }],
        },
      ],
      prefer_related_applications: false,
    },
    null,
    2,
  );
  return {
    name: 'guild:web-manifest',
    configureServer(server) {
      server.middlewares.use('/manifest.webmanifest', (_req, res) => {
        res.setHeader('Content-Type', 'application/manifest+json; charset=utf-8');
        res.end(manifest);
      });
    },
    generateBundle() {
      this.emitFile({ type: 'asset', fileName: 'manifest.webmanifest', source: manifest });
    },
    transformIndexHtml(html) {
      return html.replaceAll('%BRAND_NAME%', BRAND.name).replaceAll('%BRAND_THEME_COLOR%', BRAND.themeColor);
    },
  };
}

export default defineConfig({
  plugins: [react(), tailwindcss(), webManifest(), serviceWorker()],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  server: {
    port: 5173,
    proxy: {
      '/api': {
        target: API_TARGET,
        // Keep the browser's Host header: the server accepts state-changing requests whose Origin matches the
        // Host, so the dev server works on any port, not only the default one.
        changeOrigin: false,
        // The realtime stream (GET /api/stream) and AI responses are server-sent events:
        // they must reach the browser chunk by chunk, so never let a proxy hop buffer or transform them.
        configure(proxy) {
          proxy.on('proxyReq', (proxyReq, req) => {
            if (req.headers.accept?.includes('text/event-stream')) {
              proxyReq.setHeader('accept-encoding', 'identity');
            }
          });
          proxy.on('proxyRes', (proxyRes) => {
            const type = String(proxyRes.headers['content-type'] ?? '');
            if (type.includes('text/event-stream')) {
              proxyRes.headers['cache-control'] = 'no-cache, no-transform';
              proxyRes.headers['x-accel-buffering'] = 'no';
              delete proxyRes.headers['content-length'];
            }
          });
        },
      },
    },
  },
  build: {
    target: 'es2022',
    sourcemap: false,
    chunkSizeWarningLimit: 600,
    rolldownOptions: {
      output: {
        // Long-lived vendor chunks: a release that only changes app code leaves these cached.
        codeSplitting: {
          groups: [
            { name: 'react', test: /node_modules[\\/](react|react-dom|scheduler|react-router|react-router-dom)[\\/]/, priority: 30 },
            { name: 'data', test: /node_modules[\\/](@tanstack|zod)[\\/]/, priority: 20 },
          ],
        },
      },
    },
  },
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
    include: ['src/**/*.test.{ts,tsx}'],
    css: false,
    restoreMocks: true,
  },
});
