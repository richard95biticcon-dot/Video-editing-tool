// Checks the installable-app behaviour of a running production build in a real browser (Playwright's Chromium):
//
//   node apps/web/src/platform/tooling/verify-pwa.mjs --serve [--content=<library folder>]
//   node apps/web/src/platform/tooling/verify-pwa.mjs --url=http://localhost:8787 [--lesson=/learn/<track>/<slug>]
//                                                     [--web-dist=apps/web/dist] [--screenshots=<folder>]
//
// --serve starts the production build itself (apps/server/dist/server.mjs hosting apps/web/dist, after
// "npm run build") on a free loopback port with a throw-away database, and stops it afterwards. This is what
// CI runs. With --url it checks a server that is already running; it registers a throw-away member there, so
// point it at a development or test instance.
//
//   manifest      served, complete, and every icon it names exists with the stated size
//   offline       the service worker takes control on the first visit; with the network cut, a reload still
//                 opens the app, the member is still signed in, and a lesson that was opened is still readable;
//                 the same lesson also opens when the connection drops while the app is open (no reload)
//   privacy       nothing but lesson and library reads is stored; signing out empties the store, also on a
//                 hard-reloaded page, which the worker does not control
//   updates       (with --web-dist) after a new build, the "new version" prompt appears and applying it reloads
//                 the page under the new worker
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { appendFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { chromium } from '@playwright/test';

const option = (name) => process.argv.find((arg) => arg.startsWith(`--${name}=`))?.slice(name.length + 3);
const serve = process.argv.includes('--serve');
if (serve === Boolean(option('url'))) {
  console.error(
    'Usage: node verify-pwa.mjs --serve [--content=<folder>] | --url=http://localhost:8787  [--lesson=/learn/<track>/<slug>] [--web-dist=<folder>] [--screenshots=<folder>]',
  );
  process.exit(2);
}

/** The throw-away member this check signs up. */
const email = `pwa-check-${Date.now()}@example.com`;
const repo = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..', '..', '..', '..');

/** A free loopback port: bound once to learn the number, then released. */
const freePort = () =>
  new Promise((done, fail) => {
    const probe = createServer();
    probe.once('error', fail);
    probe.listen(0, '127.0.0.1', () => {
      const { port } = probe.address();
      probe.close(() => done(port));
    });
  });

/** --serve: the production build on a free port, as a hosted community runs it, with nothing kept afterwards. */
async function startBuiltServer() {
  const bundle = join(repo, 'apps', 'server', 'dist', 'server.mjs');
  const builtWeb = join(repo, 'apps', 'web', 'dist');
  if (!existsSync(bundle) || !existsSync(join(builtWeb, 'index.html'))) {
    console.error('--serve checks the production build. Run "npm run build" first.');
    process.exit(2);
  }
  const workDir = mkdtempSync(join(tmpdir(), 'guild-pwa-check-'));
  const port = await freePort();
  const { startServer } = await import(pathToFileURL(bundle).href);
  const running = await startServer({
    // No environment and no .env: only what is listed here.
    processEnv: {},
    env: 'production',
    appSecret: randomBytes(48).toString('base64'),
    host: '127.0.0.1',
    port,
    publicUrl: `http://localhost:${port}`,
    dataDir: join(workDir, 'data'),
    contentDir: resolve(option('content') ?? join(repo, 'content')),
    webDist: builtWeb,
    // A hosted server lets only its owner create the first account: that is this check's member.
    adminEmail: email,
    logLevel: 'warn',
  });
  return {
    url: `http://localhost:${port}`,
    async stop() {
      await running.stop().catch(() => undefined);
      rmSync(workDir, { recursive: true, force: true });
    },
  };
}

const served = serve ? await startBuiltServer() : null;
const base = served ? served.url : option('url').replace(/\/+$/, '');
const webDist = option('web-dist') ? resolve(option('web-dist')) : null;
const screenshots = option('screenshots') ? resolve(option('screenshots')) : null;
if (screenshots) mkdirSync(screenshots, { recursive: true });

const pass = (message) => console.log(`  ok  ${message}`);
const step = (name) => console.log(`\n# ${name}`);

/** Goes to another page of the app the way a link does: inside the running app, without loading a document. */
const navigateInApp = (page, path) =>
  page.evaluate((target) => {
    window.history.pushState(null, '', target);
    window.dispatchEvent(new PopStateEvent('popstate', { state: null }));
  }, path);

const storedApiReads = (page) =>
  page.evaluate(async () => ((await caches.has('guild-api-v1')) ? (await (await caches.open('guild-api-v1')).keys()).length : 0));

/** Width and height of a PNG, from its header. */
function pngSize(buffer) {
  return { width: buffer.readUInt32BE(16), height: buffer.readUInt32BE(20) };
}

const browser = await chromium.launch();
let failed = false;
try {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const page = await context.newPage();
  const shot = async (name) => {
    if (screenshots) await page.screenshot({ path: join(screenshots, `${name}.png`) });
  };

  // ------------------------------------------------------------------------------------------------------
  step('Manifest and icons');
  const manifestResponse = await context.request.get(`${base}/manifest.webmanifest`);
  assert.equal(manifestResponse.status(), 200);
  assert.match(manifestResponse.headers()['content-type'], /application\/manifest\+json/);
  const manifest = await manifestResponse.json();
  for (const field of ['name', 'short_name', 'start_url', 'scope', 'theme_color', 'background_color']) assert.ok(manifest[field], `manifest.${field}`);
  assert.equal(manifest.display, 'standalone');
  assert.ok(manifest.shortcuts.length >= 3, 'shortcuts');
  const icons = [...manifest.icons, ...manifest.shortcuts.flatMap((shortcut) => shortcut.icons ?? [])];
  assert.ok(manifest.icons.some((icon) => icon.purpose === 'maskable' && icon.sizes === '512x512'), 'a 512px maskable icon');
  assert.ok(manifest.icons.some((icon) => icon.purpose === 'any' && icon.sizes === '192x192'), 'a 192px icon');
  for (const icon of icons) {
    const response = await context.request.get(base + icon.src);
    assert.equal(response.status(), 200, icon.src);
    if (icon.type === 'image/png') {
      const { width, height } = pngSize(await response.body());
      assert.equal(`${width}x${height}`, icon.sizes, `${icon.src} is ${width}x${height}`);
    }
  }
  pass(`"${manifest.name}": standalone display, ${manifest.icons.length} icons and ${manifest.shortcuts.length} shortcuts, every image exists at its stated size`);
  for (const file of ['/favicon.svg', '/favicon.ico', '/apple-touch-icon.png']) {
    assert.equal((await context.request.get(base + file)).status(), 200, file);
  }
  const worker = await context.request.get(`${base}/sw.js`);
  assert.equal(worker.status(), 200);
  assert.equal(worker.headers()['cache-control'], 'no-cache', 'sw.js is always revalidated');
  pass('favicon, apple-touch-icon and /sw.js are served; sw.js is never cached by HTTP');

  // ------------------------------------------------------------------------------------------------------
  step('Offline');
  const registered = await context.request.post(`${base}/api/auth/register`, {
    headers: { 'X-Guild-Client': 'web' },
    data: { name: 'PWA Check', email, password: 'correct-horse-battery-staple' },
  });
  assert.equal(registered.status(), 201, `registration: ${await registered.text()}`);
  await context.request.patch(`${base}/api/me`, { headers: { 'X-Guild-Client': 'web' }, data: { onboarded: true } });

  await page.goto(`${base}/home`);
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.waitForFunction(() => navigator.serviceWorker.controller !== null);
  pass('the service worker controls the page on the first visit, without a reload');

  // A lesson to open: the one named on the command line, or the first one linked from the first track that has any.
  let lessonPath = option('lesson');
  if (!lessonPath) {
    const catalog = (await (await context.request.get(`${base}/api/catalog`)).json()).data;
    const track = catalog.tracks.find((candidate) => candidate.lessons > 0);
    assert.ok(track, 'the library has at least one published lesson');
    await page.goto(`${base}/learn/${track.id}`);
    const link = page.locator(`a[href^="/learn/${track.id}/"]`).first();
    await link.waitFor();
    lessonPath = await link.getAttribute('href');
  }

  await page.goto(base + lessonPath);
  const heading = page.getByRole('heading', { level: 1 });
  await heading.waitFor();
  const title = (await heading.innerText()).trim();
  // (Not "network idle": the realtime stream keeps a connection open for as long as the member is signed in.)
  await page.waitForFunction(async () => (await (await caches.open('guild-api-v1')).keys()).some((request) => request.url.includes('/api/learning/')));
  await shot('1-lesson-online');

  await context.setOffline(true);
  await page.reload();
  await page.getByRole('heading', { level: 1, name: title }).waitFor({ timeout: 20_000 });
  assert.equal(new URL(page.url()).pathname, lessonPath, 'still on the lesson, not sent to the sign-in screen');
  pass(`offline reload of ${lessonPath}: the app opens, the member is still signed in, "${title}" is readable`);
  await shot('2-lesson-offline');

  await page.goto(`${base}/learn`);
  await page.getByRole('heading', { level: 1 }).waitFor();
  assert.equal(new URL(page.url()).pathname, '/learn');
  pass('offline navigation to another page of the app works');
  await context.setOffline(false);

  // The connection drops while the app is open. The browser then reports "offline" to the page, and a query
  // that may only run online would never be sent at all, so the worker could not answer it. Start from a page
  // that has never loaded the lesson in this document.
  await page.goto(`${base}/home`);
  await page.getByRole('heading', { level: 1 }).first().waitFor();
  await page.waitForFunction(() => navigator.serviceWorker.controller !== null);
  await context.setOffline(true);
  await page.waitForFunction(() => navigator.onLine === false);
  await navigateInApp(page, lessonPath);
  await page.getByRole('heading', { level: 1, name: title }).waitFor({ timeout: 20_000 });
  pass(`the connection drops while the app is open: "${title}" still opens, without a reload`);
  await shot('3-lesson-after-going-offline');
  await context.setOffline(false);

  // ------------------------------------------------------------------------------------------------------
  step('What is stored');
  const stored = await page.evaluate(async () => {
    const result = {};
    for (const name of await caches.keys()) result[name] = (await (await caches.open(name)).keys()).map((request) => new URL(request.url).pathname);
    return result;
  });
  const apiPaths = stored['guild-api-v1'] ?? [];
  assert.ok(apiPaths.length > 0, 'lesson reads are stored');
  for (const path of apiPaths) assert.match(path, /^\/api\/(learning\/|search\/lessons|catalog$|config$)/, `${path} may be stored`);
  assert.ok(stored['guild-precache-v1'].includes('/index.html'), 'the app shell is stored');
  assert.ok(stored['guild-precache-v1'].every((path) => !path.startsWith('/api/')));
  pass(`stored API reads (${apiPaths.length}) are lesson and library data only: no session, no member record, no messages, no AI`);

  await page.goto(`${base}/home`);
  await page.evaluate(() => fetch('/api/auth/logout', { method: 'POST', headers: { 'X-Guild-Client': 'web' } }));
  await page.waitForFunction(async () => !(await caches.has('guild-api-v1')) || (await (await caches.open('guild-api-v1')).keys()).length === 0);
  pass('signing out empties the stored lesson data');

  // A hard reload (Ctrl/Cmd+Shift+R) leaves the page outside the worker's control for the rest of its life:
  // its requests, a sign-out included, go past the worker. What was kept for the member must go all the same.
  const signedIn = await context.request.post(`${base}/api/auth/login`, {
    headers: { 'X-Guild-Client': 'web' },
    data: { email, password: 'correct-horse-battery-staple' },
  });
  assert.equal(signedIn.status(), 200, `signing in again: ${await signedIn.text()}`);
  await page.goto(base + lessonPath);
  await page.getByRole('heading', { level: 1, name: title }).waitFor();
  await page.waitForFunction(async () => (await caches.has('guild-api-v1')) && (await (await caches.open('guild-api-v1')).keys()).some((request) => request.url.includes('/api/learning/')));
  const devtools = await context.newCDPSession(page);
  await Promise.all([page.waitForEvent('load'), devtools.send('Page.reload', { ignoreCache: true })]);
  await page.getByRole('heading', { level: 1, name: title }).waitFor();
  assert.equal(await page.evaluate(() => navigator.serviceWorker.controller), null, 'a hard-reloaded page is not controlled by the worker');
  assert.ok((await storedApiReads(page)) > 0, 'the lesson data of the member is still stored at this point');
  await navigateInApp(page, '/settings/account');
  await page.getByRole('button', { name: 'Sign out' }).click();
  await page.waitForURL(/\/login/);
  await page.waitForFunction(async () => !(await caches.has('guild-api-v1')) || (await (await caches.open('guild-api-v1')).keys()).length === 0);
  assert.equal(await page.evaluate(() => navigator.serviceWorker.controller), null, 'the sign-out happened on the uncontrolled page');
  pass('signing out on a hard-reloaded page, which the worker does not control, empties the stored lesson data too');

  // ------------------------------------------------------------------------------------------------------
  if (webDist) {
    step('Updates');
    await page.goto(`${base}/login`);
    await page.waitForFunction(() => navigator.serviceWorker.controller !== null);
    const before = (await (await context.request.get(`${base}/sw.js`)).text()).split('\n')[0];

    // A new build: change the shell and rebuild the worker, exactly as "vite build" does.
    const indexFile = join(webDist, 'index.html');
    const original = readFileSync(indexFile, 'utf8');
    try {
      appendFileSync(indexFile, `\n<!-- verify-pwa ${Date.now()} -->\n`);
      const { buildServiceWorker } = await import('./sw-plugin.ts');
      await buildServiceWorker(webDist);
      const after = (await (await context.request.get(`${base}/sw.js`)).text()).split('\n')[0];
      assert.notEqual(after, before, 'a changed build produces a different worker');

      // What the hourly check and the return to the foreground do.
      await page.evaluate(async () => (await navigator.serviceWorker.getRegistration())?.update());
      const prompt = page.getByRole('status', { name: 'App update' });
      await prompt.waitFor({ timeout: 20_000 });
      await prompt.getByText(/A new version of .* is ready/).waitFor();
      pass('a new build is announced: "A new version is ready"');
      await shot('4-update-prompt');

      const reloaded = page.waitForEvent('load');
      await prompt.getByRole('button', { name: 'Update now' }).click();
      await reloaded;
      await page.waitForFunction(() => navigator.serviceWorker.controller !== null);
      const waiting = await page.evaluate(async () => Boolean((await navigator.serviceWorker.getRegistration())?.waiting));
      assert.equal(waiting, false, 'no worker is left waiting');
      const shell = await page.evaluate(async () => (await fetch('/index.html')).text());
      assert.match(shell, /verify-pwa/, 'the page now gets the new shell');
      await page.waitForTimeout(500);
      assert.equal(await page.getByRole('status', { name: 'App update' }).count(), 0, 'the prompt is gone after the update');
      pass('"Update now" switches to the new worker, reloads once, and serves the new build');
    } finally {
      writeFileSync(indexFile, original);
      const { buildServiceWorker } = await import('./sw-plugin.ts');
      await buildServiceWorker(webDist);
    }
  }
} catch (error) {
  failed = true;
  console.error(`\nFAILED: ${error instanceof Error ? error.stack : error}`);
} finally {
  await browser.close();
  await served?.stop();
}
console.log(failed ? '\nPWA check failed.' : '\nPWA check passed.');
process.exit(failed ? 1 : 0);
