// End-to-end smoke test of the desktop app, driven by Playwright:
//
//   npm run smoke -w @guild/desktop                 (on Linux without a display: xvfb-run -a npm run smoke -w @guild/desktop)
//   node scripts/smoke.mjs --screenshots=<folder>   keep screenshots of every screen
//
// It needs the product builds the app embeds ("npm run build" in the repository root), or
// GUILD_DESKTOP_SERVER_BUNDLE / GUILD_DESKTOP_WEB_DIST / GUILD_DESKTOP_CONTENT_DIR pointing at them.
// Every run uses fresh temporary profiles and leaves nothing behind.
//
// What it proves:
//   1. first run       the connection window opens, refuses a bad address, and "use this computer" starts the product
//   2. standalone      node:sqlite works in Electron's Node, the embedded server answers /api/health on a random
//                      loopback port, the window shows the sign-in screen through app://guild, requests and
//                      server-sent events pass through the protocol
//   3. hardening       no Node in the page, no new windows, no navigation away, a minimal bridge
//   4. persistence     a second launch (another port) is still signed in, and the window state file exists
//   5. hosted          --server-url shows a remote server; an unreachable one shows the "cannot connect" screen
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { createRequire } from 'node:module';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { _electron as electron } from '@playwright/test';

const appDir = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const electronPath = createRequire(import.meta.url)('electron');
const screenshotArg = process.argv.find((arg) => arg.startsWith('--screenshots='));
const screenshots = screenshotArg ? resolve(screenshotArg.slice('--screenshots='.length)) : null;
if (screenshots) mkdirSync(screenshots, { recursive: true });

const profiles = [];
function profile() {
  const dir = mkdtempSync(join(tmpdir(), 'guild-desktop-smoke-'));
  profiles.push(dir);
  return dir;
}

/**
 * Chromium's OS sandbox cannot start as root (containers) and is blocked on some CI images; pass --no-sandbox
 * there, or set GUILD_DESKTOP_NO_SANDBOX=1. The app's own hardening is what is under test either way.
 */
const noSandbox = process.env.GUILD_DESKTOP_NO_SANDBOX === '1' || (process.platform === 'linux' && process.getuid?.() === 0);
const sandboxFlags = noSandbox ? ['--no-sandbox'] : [];

function launch(userData, ...flags) {
  return electron.launch({
    executablePath: electronPath,
    args: [...sandboxFlags, appDir, `--user-data-dir=${userData}`, ...flags],
    env: { ...process.env, GUILD_DESKTOP_DISABLE_GPU: '1' },
    timeout: 60_000,
  });
}

async function shot(page, name) {
  if (screenshots) await page.screenshot({ path: join(screenshots, `${name}.png`) });
}

async function windowAt(app, pattern) {
  const deadline = Date.now() + 45_000;
  for (;;) {
    for (const page of app.windows()) {
      if (pattern.test(page.url())) return page;
    }
    if (Date.now() > deadline) throw new Error(`No window reached ${pattern}; open: ${app.windows().map((page) => page.url()).join(', ')}`);
    await new Promise((done) => setTimeout(done, 100));
  }
}

/** A loopback port nothing listens on: bound once to learn a free number, then released. */
function closedPort() {
  return new Promise((done, fail) => {
    const probe = createServer();
    probe.once('error', fail);
    probe.listen(0, '127.0.0.1', () => {
      const { port } = probe.address();
      probe.close(() => done(port));
    });
  });
}

function step(name) {
  console.log(`\n# ${name}`);
}
const pass = (message) => console.log(`  ok  ${message}`);

let failed = false;
const open = [];
try {
  // ---------------------------------------------------------------------------------------------------
  step('First run');
  const firstProfile = profile();
  const first = await launch(firstProfile);
  open.push(first);
  const connect = await windowAt(first, /^app:\/\/shell\/connect\.html/);
  await connect.getByRole('heading', { level: 1, name: /^Welcome to / }).waitFor();
  assert.equal(first.windows().length, 1, 'only the connection window is open on first run');
  pass('the connection window is the first thing shown');
  await shot(connect, '1-first-run');

  await connect.getByRole('radio', { name: /Connect to a community/ }).check();
  await connect.getByLabel('Community address').fill('http://guild.example.com');
  await connect.getByRole('button', { name: 'Continue' }).click();
  await connect.getByText('Use an https:// address.').waitFor();
  pass('a plain-http public address is refused');
  await connect.getByLabel('Community address').fill(`127.0.0.1:${await closedPort()}`);
  await connect.getByRole('button', { name: 'Continue' }).click();
  await connect.getByText('Could not reach that address.').waitFor();
  pass('an address nobody answers at is refused');
  await shot(connect, '2-first-run-bad-address');

  await connect.getByRole('radio', { name: /Use it on this computer/ }).check();
  await connect.getByRole('button', { name: 'Continue' }).click();

  // ---------------------------------------------------------------------------------------------------
  step('Standalone');
  const main = await windowAt(first, /^app:\/\/guild\/login/);
  await main.getByRole('button', { name: /sign in|log in/i }).first().waitFor();
  pass(`the window shows the sign-in screen at ${main.url()}`);
  await shot(main, '3-standalone-login');

  const log = readFileSync(join(firstProfile, 'logs', 'desktop.log'), 'utf8');
  const runtime = /Electron (\S+), Node (\S+),/.exec(log);
  const listening = /Local server listening on (http:\/\/127\.0\.0\.1:(\d+)) \((\d+) lessons/.exec(log);
  assert.ok(listening, `the log reports the local server:\n${log}`);
  const [, localUrl, port, lessons] = listening;
  assert.notEqual(port, '8787', 'the port is chosen by the system');
  pass(`Electron ${runtime?.[1]} with Node ${runtime?.[2]}: embedded server on ${localUrl}, ${lessons} lessons loaded`);

  const health = await (await fetch(`${localUrl}/api/health`)).json();
  assert.equal(health.ok, true);
  assert.equal(health.data.status, 'ok');
  pass(`GET ${localUrl}/api/health -> ${JSON.stringify(health.data)}`);
  assert.ok(existsSync(join(firstProfile, 'data', 'guild.sqlite')), 'the database is in the user data folder');
  pass('the database (node:sqlite) is in the user data folder');

  const viaProtocol = await main.evaluate(async () => (await fetch('/api/health')).json());
  assert.equal(viaProtocol.data.status, 'ok');
  pass('the page reaches the API through app://guild');

  const csp = await main.evaluate(async () => (await fetch('/login')).headers.get('content-security-policy'));
  assert.match(csp ?? '', /script-src 'self'/);
  pass("the server's Content-Security-Policy reaches the window");

  // Register through the API exactly as the web app does, keep the bearer token where the web app keeps it.
  const account = await main.evaluate(async () => {
    const response = await fetch('/api/auth/register', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-guild-client': 'web' },
      body: JSON.stringify({ name: 'Smoke Test', email: 'smoke@example.com', password: 'correct-horse-battery-staple' }),
    });
    const body = await response.json();
    if (body.ok) localStorage.setItem('guild.auth.token', JSON.stringify(body.data.token));
    return { status: response.status, role: body.data?.user?.role, error: body.error };
  });
  assert.equal(account.status, 201, `registration works: ${JSON.stringify(account)}`);
  assert.equal(account.role, 'admin', 'the first account on this computer is the admin');
  pass('a write passes the CSRF check through the protocol; the first account is the admin');

  const firstEvent = await main.evaluate(async () => {
    const token = JSON.parse(localStorage.getItem('guild.auth.token'));
    const response = await fetch('/api/stream', { headers: { accept: 'text/event-stream', authorization: `Bearer ${token}` } });
    const reader = response.body.getReader();
    const { value } = await reader.read();
    await reader.cancel();
    return { type: response.headers.get('content-type'), chunk: new TextDecoder().decode(value) };
  });
  assert.match(firstEvent.type ?? '', /text\/event-stream/);
  assert.match(firstEvent.chunk, /stream\.ready/);
  pass('server-sent events stream through the protocol (realtime, AI answers)');

  await main.reload();
  await main.waitForURL(/^app:\/\/guild\/(home|welcome)/);
  pass(`signed in after a reload: ${main.url()}`);
  await shot(main, '4-standalone-signed-in');

  // ---------------------------------------------------------------------------------------------------
  step('Hardening');
  const page = await main.evaluate(() => ({
    node: typeof globalThis.require !== 'undefined' || typeof globalThis.process !== 'undefined' || typeof globalThis.Buffer !== 'undefined',
    bridge: Object.keys(globalThis.guildDesktop ?? {}).sort(),
    mode: globalThis.guildDesktop?.mode,
    platform: document.documentElement.dataset.platform,
  }));
  assert.equal(page.node, false, 'no Node globals in the page');
  assert.deepEqual(page.bridge, ['mode', 'openConnectionSettings', 'platform', 'retry', 'version']);
  assert.equal(page.mode, 'standalone');
  assert.equal(page.platform, 'electron');
  pass('the page has no Node access; the bridge is version, mode, platform and two requests');

  const prefs = await first.evaluate(({ BrowserWindow }) =>
    BrowserWindow.getAllWindows().map((window) => {
      const p = window.webContents.getLastWebPreferences();
      return { sandbox: p.sandbox, contextIsolation: p.contextIsolation, nodeIntegration: p.nodeIntegration, webviewTag: p.webviewTag, webSecurity: p.webSecurity };
    }),
  );
  for (const p of prefs) assert.deepEqual(p, { sandbox: true, contextIsolation: true, nodeIntegration: false, webviewTag: false, webSecurity: true });
  pass('sandbox, context isolation and web security are on; node integration and <webview> are off');

  // External links must not open in the app. Record instead of really opening a browser.
  await first.evaluate(({ shell }) => {
    globalThis.__opened = [];
    shell.openExternal = async (url) => void globalThis.__opened.push(url);
  });
  await main.evaluate(() => {
    window.open('https://example.com/from-window-open');
    window.location.href = 'https://example.org/from-navigation';
  });
  await new Promise((done) => setTimeout(done, 800));
  assert.equal(first.windows().length, 1, 'window.open creates no window');
  assert.match(main.url(), /^app:\/\/guild\//, 'the window did not leave the app');
  const opened = await first.evaluate(() => globalThis.__opened);
  assert.deepEqual(opened.sort(), ['https://example.com/from-window-open', 'https://example.org/from-navigation']);
  pass('window.open and navigation to another site go to the system browser, not the window');

  await main.evaluate(() => {
    window.location.href = 'file:///etc/passwd';
  });
  await new Promise((done) => setTimeout(done, 400));
  assert.match(main.url(), /^app:\/\/guild\//);
  assert.equal((await first.evaluate(() => globalThis.__opened)).length, 2, 'file: links are refused outright');
  pass('file: URLs are refused');

  const location = await main.evaluate(
    () => new Promise((done) => navigator.geolocation.getCurrentPosition(() => done('granted'), (error) => done(error.code), { timeout: 5000 })),
  );
  assert.equal(location, 1, 'geolocation answers PERMISSION_DENIED');
  const notifications = await main.evaluate(() => Notification.requestPermission());
  assert.equal(notifications, 'denied');
  pass('permission requests (location, notifications) are refused');

  // Menu > Go navigates without a reload.
  await main.evaluate(() => (window.__sameDocument = true));
  await first.evaluate(({ Menu }) => {
    const go = Menu.getApplicationMenu().items.find((item) => item.label.replace('&', '') === 'Go');
    go.submenu.items.find((item) => item.label === 'Library').click();
  });
  await main.waitForURL(/^app:\/\/guild\/learn/);
  assert.equal(await main.evaluate(() => window.__sameDocument), true);
  pass('Menu > Go > Library navigates inside the app without reloading');

  await first.close();
  open.pop();

  // ---------------------------------------------------------------------------------------------------
  step('Second launch');
  const stored = JSON.parse(readFileSync(join(firstProfile, 'desktop-settings.json'), 'utf8'));
  assert.deepEqual(stored.connection, { mode: 'standalone' });
  assert.ok(stored.window?.width > 0, 'the window size was saved');
  pass(`settings were saved: ${JSON.stringify(stored)}`);

  const second = await launch(firstProfile);
  open.push(second);
  const again = await windowAt(second, /^app:\/\/guild\/(home|welcome|learn)/);
  const secondLog = readFileSync(join(firstProfile, 'logs', 'desktop.log'), 'utf8');
  const ports = [...secondLog.matchAll(/Local server listening on http:\/\/127\.0\.0\.1:(\d+)/g)].map((match) => match[1]);
  assert.equal(ports.length, 2);
  pass(`no first-run window; still signed in at ${again.url()} although the port changed (${ports.join(' -> ')})`);

  // ---------------------------------------------------------------------------------------------------
  step('Hosted');
  const hostedUrl = `http://127.0.0.1:${ports[1]}`;
  const hosted = await launch(profile(), `--server-url=${hostedUrl}`);
  open.push(hosted);
  const remote = await windowAt(hosted, new RegExp(`^${hostedUrl}/login`));
  await remote.getByRole('button', { name: /sign in|log in/i }).first().waitFor();
  const bridge = await remote.evaluate(() => ({ mode: globalThis.guildDesktop.mode, serverUrl: globalThis.guildDesktop.serverUrl }));
  assert.deepEqual(bridge, { mode: 'hosted', serverUrl: hostedUrl });
  pass(`--server-url shows the hosted server's sign-in screen at ${remote.url()}`);
  await shot(remote, '5-hosted-login');

  await remote.evaluate(() => globalThis.guildDesktop.openConnectionSettings());
  const settingsWindow = await windowAt(hosted, /^app:\/\/shell\/connect\.html/);
  await settingsWindow.getByRole('heading', { level: 1, name: 'Connection' }).waitFor();
  assert.equal(await settingsWindow.getByRole('radio', { name: /Connect to a community/ }).isChecked(), true);
  assert.equal(await settingsWindow.getByLabel('Community address').inputValue(), hostedUrl);
  pass('the connection window opens from the app with the current choice selected');
  await shot(settingsWindow, '6-connection-settings');
  // The click closes the window, so the click itself may be reported as interrupted.
  await Promise.all([settingsWindow.waitForEvent('close'), settingsWindow.getByRole('button', { name: 'Cancel' }).click().catch(() => undefined)]);
  assert.match(remote.url(), new RegExp(`^${hostedUrl}/`), 'cancelling changes nothing');
  await hosted.close();
  open.pop();

  const nobody = `127.0.0.1:${await closedPort()}`;
  const unreachable = await launch(profile(), `--server-url=http://${nobody}`);
  open.push(unreachable);
  const errorPage = await windowAt(unreachable, /^app:\/\/shell\/error\.html/);
  await errorPage.getByRole('heading', { level: 1, name: `Cannot reach ${nobody}` }).waitFor();
  await errorPage.getByRole('button', { name: 'Try again' }).waitFor();
  pass('an unreachable community shows the "cannot connect" screen');
  await shot(errorPage, '7-cannot-connect');
} catch (error) {
  failed = true;
  console.error(`\nFAILED: ${error instanceof Error ? error.stack : error}`);
} finally {
  for (const app of open) await app.close().catch(() => undefined);
  for (const dir of profiles) rmSync(dir, { recursive: true, force: true });
}

console.log(failed ? '\nSmoke test failed.' : '\nSmoke test passed.');
process.exit(failed ? 1 : 0);
