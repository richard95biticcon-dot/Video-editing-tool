/**
 * Installability: the manifest and its icons, the service worker, and what the worker is for: a lesson the
 * member has opened can be read again without a connection, while everything live stays live.
 */
import { LIBRARY, expect, test } from '../support/app.ts';

test.use({ serviceWorkers: 'allow' });

interface Manifest {
  name: string;
  short_name: string;
  start_url: string;
  scope: string;
  display: string;
  theme_color: string;
  background_color: string;
  icons: { src: string; sizes: string; type: string; purpose?: string }[];
  shortcuts?: { name: string; url: string; icons?: { src: string }[] }[];
}

test('the page links a manifest that makes the app installable, and every icon it names exists', async ({ app }) => {
  const page = await app.visitor();
  await page.goto('/');
  const href = await page.locator('link[rel="manifest"]').getAttribute('href');
  expect(href).toBe('/manifest.webmanifest');
  await expect(page.locator('meta[name="theme-color"]')).toHaveAttribute('content', /^#[0-9a-f]{6}$/i);
  await expect(page.locator('meta[name="viewport"]')).toHaveAttribute('content', /width=device-width/);
  await expect(page.locator('link[rel="apple-touch-icon"]')).toHaveCount(1);

  const response = await page.request.get(href as string);
  expect(response.status()).toBe(200);
  expect(response.headers()['content-type']).toMatch(/manifest\+json|application\/json/);
  const manifest = (await response.json()) as Manifest;
  expect(manifest.name.length).toBeGreaterThan(0);
  expect(manifest.short_name.length).toBeLessThanOrEqual(12);
  expect(manifest).toMatchObject({ start_url: '/home', scope: '/', display: 'standalone' });
  expect(manifest.theme_color).toMatch(/^#[0-9a-f]{6}$/i);

  // What a browser asks for before it offers to install: a 192px and a 512px PNG, and a maskable one.
  const sizes = manifest.icons.filter((icon) => icon.type === 'image/png').map((icon) => icon.sizes);
  expect(sizes).toEqual(expect.arrayContaining(['192x192', '512x512']));
  expect(manifest.icons.some((icon) => icon.purpose === 'maskable')).toBe(true);
  const files = [...manifest.icons.map((icon) => icon.src), ...(manifest.shortcuts ?? []).flatMap((shortcut) => (shortcut.icons ?? []).map((icon) => icon.src))];
  for (const file of [...files, '/apple-touch-icon.png', '/favicon.ico']) {
    const icon = await page.request.get(file);
    expect(icon.status(), file).toBe(200);
    expect(icon.headers()['content-type'], file).toMatch(/^image\//);
    expect((await icon.body()).byteLength, file).toBeGreaterThan(100);
  }
  for (const shortcut of manifest.shortcuts ?? []) {
    expect(shortcut.url.startsWith('/'), `${shortcut.name} stays inside the app`).toBe(true);
  }
});

test('the service worker is served fresh, takes control, and keeps an opened lesson readable offline', async ({ app }) => {
  const member = await app.member({ name: 'Opal' });
  const page = await member.page();

  await test.step('the worker file is never cached by the browser, so updates reach members', async () => {
    const worker = await page.request.get('/sw.js');
    expect(worker.status()).toBe(200);
    expect(worker.headers()['content-type']).toContain('javascript');
    expect(worker.headers()['cache-control']).toMatch(/no-cache|no-store|max-age=0/);
    const index = await page.request.get('/');
    expect(index.headers()['cache-control']).toMatch(/no-cache|no-store|max-age=0/);
  });

  await test.step('it registers and controls the page', async () => {
    await page.goto('/home');
    await expect(page.getByRole('heading', { level: 1 })).toContainText('Opal');
    const scope = await page.evaluate(async () => (await navigator.serviceWorker.ready).scope);
    expect(new URL(scope).pathname).toBe('/');
    await expect.poll(() => page.evaluate(() => navigator.serviceWorker.controller?.state ?? null), { timeout: 20_000 }).toBe('activated');
  });

  await test.step('with the worker in control, the app still shows live data', async () => {
    await page.goto(LIBRARY.free.path);
    await expect(page.getByRole('heading', { level: 1, name: LIBRARY.free.title })).toBeVisible();
    await expect(page.getByRole('heading', { level: 2, name: 'The Core Idea' })).toBeVisible();
    await page.getByRole('button', { name: 'Mark complete' }).click();
    await expect(page.getByRole('region', { name: 'Lesson complete' })).toBeVisible();
    await page.reload();
    await expect(page.getByRole('region', { name: 'Lesson complete' })).toBeVisible();
    await page.goto('/home');
    await expect(page.getByText('1 of 5 lessons this week')).toBeVisible();
  });

  await test.step('offline, the app opens and the lesson is still there', async () => {
    await page.context().setOffline(true);
    await page.goto(LIBRARY.free.path);
    await expect(page.getByRole('heading', { level: 1, name: LIBRARY.free.title })).toBeVisible();
    await expect(page.getByRole('heading', { level: 2, name: 'The Core Idea' })).toBeVisible();
    // The app says it is offline instead of pretending.
    await expect(page.getByText(/offline/i).first()).toBeVisible();
    await page.context().setOffline(false);
  });

  await test.step('signing out removes what was kept for this member', async () => {
    await page.goto('/settings/account');
    await page.getByRole('button', { name: 'Sign out' }).click();
    await expect(page).toHaveURL(/\/login/);
    const kept = await page.evaluate(async (path) => {
      const names = await caches.keys();
      for (const name of names) {
        const cache = await caches.open(name);
        const hit = (await cache.keys()).find((request) => new URL(request.url).pathname.startsWith('/api/') && request.url.includes(path));
        if (hit) return hit.url;
      }
      return null;
    }, LIBRARY.free.id);
    expect(kept, 'no lesson response stays in the cache after sign-out').toBeNull();
  });
});
