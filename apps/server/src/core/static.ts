import { readFile, stat } from 'node:fs/promises';
import { extname, join, normalize, sep } from 'node:path';
import { BRAND } from '@guild/shared';
import type { Config } from './config.ts';
import type { AppContext, AppMiddleware } from './http.ts';

const MIME: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.map': 'application/json; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.avif': 'image/avif',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.wasm': 'application/wasm',
};

const IMMUTABLE = 'public, max-age=31536000, immutable';
const REVALIDATE = 'no-cache';
const SHORT = 'public, max-age=3600';

/** Vite puts content-hashed files under /assets; those can be cached forever. */
const isHashedAsset = (path: string): boolean => path.startsWith('/assets/');

/** Files that must be revalidated on every load so a new release reaches members immediately. */
const mustRevalidate = (path: string): boolean =>
  path.endsWith('.html') ||
  path.endsWith('.webmanifest') ||
  /^\/(sw|service-worker|registerSW|theme-init)\.js$/.test(path) ||
  /^\/workbox-[\w-]+\.js$/.test(path);

const cacheControlFor = (path: string): string => (isHashedAsset(path) ? IMMUTABLE : mustRevalidate(path) ? REVALIDATE : SHORT);

const escapeHtml = (value: string): string => value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

function missingBuildPage(config: Config): string {
  const hint = config.isProduction
    ? 'Run <code>npm run build</code> and restart the server, or point <code>WEB_DIST</code> at an existing build.'
    : 'For development run <code>npm run dev</code> and open <a href="http://localhost:5173">http://localhost:5173</a>. To serve the app from here, run <code>npm run build</code>.';
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(BRAND.name)} - web app not built</title>
<style>
body{font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;margin:0;min-height:100vh;display:grid;place-items:center;background:#f8fafc;color:#0f172a}
main{max-width:34rem;padding:2rem;line-height:1.6}
h1{font-size:1.35rem;margin:0 0 .5rem}
code{background:#e2e8f0;border-radius:.25rem;padding:.1rem .35rem;font-size:.92em}
p{margin:.5rem 0}
.muted{color:#475569;font-size:.9rem}
</style>
</head>
<body>
<main>
<h1>The API is running, but the web app has not been built yet</h1>
<p>${hint}</p>
<p class="muted">Looked for <code>${escapeHtml(join(config.webDist, 'index.html'))}</code>. The API is available under <code>/api</code> (try <code>/api/health</code>).</p>
</main>
</body>
</html>`;
}

interface FileInfo {
  path: string;
  size: number;
  etag: string;
}

async function fileInfo(path: string): Promise<FileInfo | null> {
  try {
    const info = await stat(path);
    if (!info.isFile()) return null;
    return { path, size: info.size, etag: `W/"${info.size.toString(16)}-${Math.floor(info.mtimeMs).toString(16)}"` };
  } catch {
    return null;
  }
}

async function sendFile(c: AppContext, file: FileInfo, urlPath: string, cacheControl: string): Promise<Response> {
  const headers = new Headers({
    'Content-Type': MIME[extname(urlPath).toLowerCase()] ?? 'application/octet-stream',
    'Cache-Control': cacheControl,
    ETag: file.etag,
  });
  if (c.req.header('if-none-match') === file.etag) return new Response(null, { status: 304, headers });
  if (c.req.method === 'HEAD') {
    headers.set('Content-Length', String(file.size));
    return new Response(null, { status: 200, headers });
  }
  const body = await readFile(file.path);
  headers.set('Content-Length', String(body.byteLength));
  return new Response(body, { status: 200, headers });
}

/**
 * Serves the built web app: real files first, then index.html for any other page URL so client-side
 * routes survive a reload. Requests under /api never reach it.
 */
export function staticFiles(config: Config): AppMiddleware {
  const root = normalize(config.webDist);

  return async (c, next) => {
    if (c.req.method !== 'GET' && c.req.method !== 'HEAD') return next();

    let urlPath: string;
    try {
      urlPath = decodeURIComponent(c.req.path);
    } catch {
      return c.text('Bad request', 400);
    }
    if (urlPath.includes('\0')) return c.text('Bad request', 400);

    // Resolve inside the build directory only; anything that escapes it is treated as not found.
    const candidate = normalize(join(root, urlPath));
    const inside = candidate === root || candidate.startsWith(root + sep);
    const hiddenSegment = urlPath.split('/').some((segment) => segment.startsWith('.') && segment !== '.well-known');

    if (inside && !hiddenSegment && urlPath !== '/' && !urlPath.endsWith('/')) {
      const file = await fileInfo(candidate);
      if (file) return sendFile(c, file, urlPath, cacheControlFor(urlPath));
    }

    // A URL that names a file (has an extension) and does not exist is a real 404, not a page.
    if (extname(urlPath) !== '' && !urlPath.endsWith('.html')) {
      return c.text('Not found', 404, { 'Cache-Control': 'no-store' });
    }

    const index = await fileInfo(join(root, 'index.html'));
    if (!index) {
      return c.html(missingBuildPage(config), 503, { 'Cache-Control': 'no-store', 'Retry-After': '30' });
    }
    return sendFile(c, index, '/index.html', REVALIDATE);
  };
}
