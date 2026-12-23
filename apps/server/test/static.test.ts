import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { BRAND } from '@guild/shared';
import { afterEach, describe, expect, it } from 'vitest';
import { type TestApp, createTestApp } from '../src/testing.ts';

let t: TestApp;
afterEach(async () => {
  await t?.close();
});

const INDEX = '<!doctype html><html><head><title>app</title></head><body><div id="root"></div><script type="module" src="/assets/index-abc123.js"></script></body></html>';

/** Writes a minimal web build into the test app's WEB_DIST. */
function writeBuild(app: TestApp): void {
  const dist = app.ctx.config.webDist;
  mkdirSync(join(dist, 'assets'), { recursive: true });
  writeFileSync(join(dist, 'index.html'), INDEX);
  writeFileSync(join(dist, 'assets', 'index-abc123.js'), 'console.log("app");'.repeat(200));
  writeFileSync(join(dist, 'assets', 'index-abc123.css'), 'body{margin:0}');
  writeFileSync(join(dist, 'sw.js'), 'self.addEventListener("fetch", () => {});');
  writeFileSync(join(dist, 'manifest.webmanifest'), '{"name":"app"}');
  writeFileSync(join(dist, 'favicon.svg'), '<svg xmlns="http://www.w3.org/2000/svg"/>');
  writeFileSync(join(dist, '.env'), 'SECRET=1');
  writeFileSync(join(app.dataDir, 'private.txt'), 'outside the build');
}

describe('static hosting', () => {
  it('explains what to do when the web build is missing', async () => {
    t = createTestApp();
    const res = await t.anon.raw('GET', '/');
    const html = await res.text();
    expect(res.status).toBe(503);
    expect(res.headers.get('content-type')).toContain('text/html');
    expect(html).toContain('the web app has not been built yet');
    expect(html).toContain('npm run build');
    expect(html).toContain(BRAND.name);
    // the API keeps working
    expect((await t.anon.get('/api/health')).status).toBe(200);
  });

  it('picks up a build made after the server started', async () => {
    t = createTestApp();
    expect((await t.anon.raw('GET', '/')).status).toBe(503);
    writeBuild(t);
    expect((await t.anon.raw('GET', '/')).status).toBe(200);
  });

  it('serves index.html without caching and with the app content security policy', async () => {
    t = createTestApp();
    writeBuild(t);
    const res = await t.anon.raw('GET', '/');
    expect(res.status).toBe(200);
    expect(await res.text()).toBe(INDEX);
    expect(res.headers.get('content-type')).toBe('text/html; charset=utf-8');
    expect(res.headers.get('cache-control')).toBe('no-cache');
    const csp = res.headers.get('content-security-policy') ?? '';
    expect(csp).toContain("default-src 'self'");
    expect(csp).toContain("script-src 'self'");
    expect(csp).toContain("frame-ancestors 'none'");
    expect(csp).toContain("object-src 'none'");
    expect(csp).not.toContain("script-src 'self' 'unsafe-inline'");
    expect(res.headers.get('x-content-type-options')).toBe('nosniff');
    expect(res.headers.get('referrer-policy')).toBe('strict-origin-when-cross-origin');
  });

  it('lets modules extend the content security policy', async () => {
    t = createTestApp();
    writeBuild(t);
    t.ctx.csp.allow('script-src', 'https://js.stripe.com');
    t.ctx.csp.allow('frame-src', 'https://js.stripe.com');
    const csp = (await t.anon.raw('GET', '/')).headers.get('content-security-policy') ?? '';
    expect(csp).toContain("script-src 'self' https://js.stripe.com");
    expect(csp).toContain("frame-src 'self' https://js.stripe.com");
    expect(() => t.ctx.csp.allow('script-src', "'self'; default-src *")).toThrow();
  });

  it('caches hashed assets forever and revalidates the service worker and manifest', async () => {
    t = createTestApp();
    writeBuild(t);
    const js = await t.anon.raw('GET', '/assets/index-abc123.js');
    expect(js.status).toBe(200);
    expect(js.headers.get('content-type')).toBe('text/javascript; charset=utf-8');
    expect(js.headers.get('cache-control')).toBe('public, max-age=31536000, immutable');
    expect((await t.anon.raw('GET', '/assets/index-abc123.css')).headers.get('content-type')).toBe('text/css; charset=utf-8');

    const sw = await t.anon.raw('GET', '/sw.js');
    expect(sw.status).toBe(200);
    expect(sw.headers.get('cache-control')).toBe('no-cache');
    const manifest = await t.anon.raw('GET', '/manifest.webmanifest');
    expect(manifest.headers.get('cache-control')).toBe('no-cache');
    expect(manifest.headers.get('content-type')).toContain('application/manifest+json');
    expect((await t.anon.raw('GET', '/favicon.svg')).headers.get('cache-control')).toBe('public, max-age=3600');
  });

  it('compresses large text assets when the client accepts it', async () => {
    t = createTestApp();
    writeBuild(t);
    const res = await t.anon.raw('GET', '/assets/index-abc123.js', { headers: { 'Accept-Encoding': 'gzip' } });
    expect(res.headers.get('content-encoding')).toBe('gzip');
    expect(res.headers.get('vary')).toContain('Accept-Encoding');
  });

  it('answers conditional requests with 304', async () => {
    t = createTestApp();
    writeBuild(t);
    const first = await t.anon.raw('GET', '/assets/index-abc123.js');
    const etag = first.headers.get('etag') ?? '';
    expect(etag).not.toBe('');
    const second = await t.anon.raw('GET', '/assets/index-abc123.js', { headers: { 'If-None-Match': etag } });
    expect(second.status).toBe(304);
    expect(await second.text()).toBe('');
  });

  it('falls back to index.html for client-side routes, on GET and HEAD', async () => {
    t = createTestApp();
    writeBuild(t);
    for (const path of ['/learn/offers/offer-statement-basics', '/community', '/u/ada_l', '/settings/']) {
      const res = await t.anon.raw('GET', path);
      expect(res.status, path).toBe(200);
      expect(await res.text()).toBe(INDEX);
      expect(res.headers.get('cache-control')).toBe('no-cache');
    }
    const head = await t.anon.raw('HEAD', '/community');
    expect(head.status).toBe(200);
    expect(await head.text()).toBe('');
  });

  it('returns 404 for missing files instead of the app shell', async () => {
    t = createTestApp();
    writeBuild(t);
    for (const path of ['/assets/missing-123.js', '/robots.txt', '/images/logo.png']) {
      const res = await t.anon.raw('GET', path);
      expect(res.status, path).toBe(404);
      expect(await res.text()).toBe('Not found');
    }
  });

  it('never serves files outside the build directory or hidden files', async () => {
    t = createTestApp();
    writeBuild(t);
    for (const path of ['/../private.txt', '/%2e%2e/private.txt', '/assets/../../private.txt', '/..%2fprivate.txt', '/.env']) {
      const res = await t.app.request(`http://localhost${path}`);
      const body = await res.text();
      expect(body, path).not.toContain('outside the build');
      expect(body, path).not.toContain('SECRET=1');
    }
  });

  it('does not answer non-GET requests or /api paths with the app shell', async () => {
    t = createTestApp();
    writeBuild(t);
    expect((await t.anon.raw('POST', '/community')).status).toBe(404);
    const api = await t.anon.get('/api/unknown');
    expect(api.status).toBe(404);
    expect(api.error?.code).toBe('not_found');
    expect((await t.anon.get('/api')).error?.code).toBe('not_found');
  });
});
