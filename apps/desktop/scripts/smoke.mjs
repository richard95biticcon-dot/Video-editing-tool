// End-to-end smoke test of the desktop app, driven by Playwright. It compiles the shell itself, once per edition:
//
//   npm run smoke -w @guild/desktop                 (on Linux without a display: xvfb-run -a npm run smoke -w @guild/desktop)
//   node scripts/smoke.mjs --edition=community      only the edition members install (needs the product build too:
//   node scripts/smoke.mjs --edition=local          the community it connects to is a real server started here)
//   node scripts/smoke.mjs --screenshots=<folder>   keep screenshots of every screen
//
// It needs the product builds ("npm run build" in the repository root), or GUILD_DESKTOP_SERVER_BUNDLE /
// GUILD_DESKTOP_WEB_DIST / GUILD_DESKTOP_CONTENT_DIR pointing at them. Every run uses fresh temporary profiles
// and deletes them. When a run fails, the app's logs are kept first, in GUILD_SMOKE_ARTIFACTS (default: a
// "guild-desktop-smoke-logs" folder in the temporary directory); the path is printed.
//
// What it proves:
//   Community edition (the default build, the one handed to members)
//   1. first run       the window asks for the community's address and offers nothing else; a bad address is refused
//   2. a client only   --standalone starts nothing: no server, no database, no library on the computer
//   3. hosted          the community's sign-in screen in the hardened window; "cannot connect" for an unreachable one
//   4. built for one   with GUILD_DESKTOP_SERVER_URL the app opens that community directly, with nothing to change
//   Local edition (--edition=local, the owner's own copy)
//   5. first run       the connection window offers "this computer"; choosing it starts the product
//   6. standalone      node:sqlite works in Electron's Node, the embedded server answers /api/health on a random
//                      loopback port, the window shows the sign-in screen through app://guild, requests and
//                      server-sent events pass through the protocol; one account, then registration is closed
//   7. hardening       no Node in the page, no new windows, no navigation away, a minimal bridge
//   8. persistence     a second launch (another port) is still signed in, and the window state file exists
//   9. hosted          --server-url shows a remote server
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { createRequire } from 'node:module';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { _electron as electron } from '@playwright/test';
import { keepLogs } from './smoke-support.mjs';

const appDir = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const repo = resolve(appDir, '..', '..');
const electronPath = createRequire(import.meta.url)('electron');
const option = (name) => process.argv.find((arg) => arg.startsWith(`--${name}=`))?.slice(name.length + 3);
const screenshots = option('screenshots') ? resolve(option('screenshots')) : null;
if (screenshots) mkdirSync(screenshots, { recursive: true });
const only = option('edition') ?? 'all';
if (!['all', 'community', 'local'].includes(only)) {
  console.error(`--edition must be "community" or "local", got "${only}".`);
  process.exit(1);
}

const profiles = [];
function profile() {
  const dir = mkdtempSync(join(tmpdir(), 'guild-desktop-smoke-'));
  profiles.push(dir);
  return dir;
}

/** Compiles the shell as one edition. The caller's own GUILD_DESKTOP_* build settings never leak into a test build. */
function buildShell(edition, serverUrl = '') {
  execFileSync(process.execPath, [join(appDir, 'build.mjs'), `--edition=${edition}`], {
    cwd: appDir,
    env: { ...process.env, GUILD_DESKTOP_SERVER_URL: serverUrl },
    stdio: ['ignore', 'ignore', 'inherit'],
  });
}

const buildInfo = () => JSON.parse(readFileSync(join(appDir, 'dist', 'build-info.json'), 'utf8'));

/**
 * A community for the community edition to connect to: the production server bundle on a loopback port, with a
 * throwaway database, started in this process (the same bundle and options a hosted installation runs with).
 */
async function startCommunity() {
  const bundle = resolve(process.env.GUILD_DESKTOP_SERVER_BUNDLE ?? join(repo, 'apps', 'server', 'dist', 'server.mjs'));
  const webDist = resolve(process.env.GUILD_DESKTOP_WEB_DIST ?? join(repo, 'apps', 'web', 'dist'));
  const contentDir = resolve(process.env.GUILD_DESKTOP_CONTENT_DIR ?? join(repo, 'content'));
  if (!existsSync(bundle) || !existsSync(join(webDist, 'index.html'))) {
    throw new Error('The smoke test needs the product build. Run "npm run build" in the repository root first.');
  }
  const port = await closedPort();
  const { startServer } = await import(pathToFileURL(bundle).href);
  const running = await startServer({
    processEnv: {},
    env: 'production',
    appSecret: randomBytes(48).toString('base64'),
    host: '127.0.0.1',
    port,
    publicUrl: `http://127.0.0.1:${port}`,
    dataDir: join(profile(), 'data'),
    contentDir,
    webDist,
    logLevel: 'warn',
  });
  return { url: `http://127.0.0.1:${port}`, lessons: running.ctx.content.totals.lessons, stop: () => running.stop() };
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

/** Every window of the app: sandboxed, isolated, without Node or <webview>. */
async function assertHardened(app) {
  const prefs = await app.evaluate(({ BrowserWindow }) =>
    BrowserWindow.getAllWindows().map((window) => {
      const p = window.webContents.getLastWebPreferences();
      return { sandbox: p.sandbox, contextIsolation: p.contextIsolation, nodeIntegration: p.nodeIntegration, webviewTag: p.webviewTag, webSecurity: p.webSecurity };
    }),
  );
  assert.ok(prefs.length > 0);
  for (const p of prefs) assert.deepEqual(p, { sandbox: true, contextIsolation: true, nodeIntegration: false, webviewTag: false, webSecurity: true });
}

function step(name) {
  console.log(`\n# ${name}`);
}
const pass = (message) => console.log(`  ok  ${message}`);

let failed = false;
const open = [];
/** Servers started by this script, stopped whatever happens. */
const stops = [];
try {
  if (only !== 'local') {
    // =================================================================================================
    // The community edition: what "npm run dist" packages and what members are handed.
    // =================================================================================================
    buildShell('community');
    assert.deepEqual(buildInfo(), { edition: 'community', serverUrl: null });
    const community = await startCommunity();
    stops.push(community.stop);

    step('Community edition: first run');
    const clientProfile = profile();
    const client = await launch(clientProfile);
    open.push(client);
    const ask = await windowAt(client, /^app:\/\/shell\/connect\.html/);
    await ask.getByRole('heading', { level: 1, name: /^Welcome to / }).waitFor();
    assert.equal(client.windows().length, 1, 'only the connection window is open on first run');
    await ask.getByLabel('Community address').waitFor();
    assert.equal(await ask.getByRole('radio').count(), 0, 'there is no choice of where to run');
    assert.equal(await ask.getByText('Use it on this computer').isVisible(), false, '"Use it on this computer" is not offered');
    pass('the first window asks for the community address and offers nothing else');
    await shot(ask, 'community-1-first-run');

    await ask.getByLabel('Community address').fill('http://guild.example.com');
    await ask.getByRole('button', { name: 'Continue' }).click();
    await ask.getByText('Use an https:// address.').waitFor();
    pass('a plain-http public address is refused');
    await ask.getByLabel('Community address').fill(`127.0.0.1:${await closedPort()}`);
    await ask.getByRole('button', { name: 'Continue' }).click();
    await ask.getByText('Could not reach that address.').waitFor();
    pass('an address nobody answers at is refused');

    // The page itself cannot ask for "this computer" either: the main process refuses it.
    const refused = await ask.evaluate(() => globalThis.guildConnect.save({ mode: 'standalone' }));
    assert.deepEqual(refused, { ok: false, message: 'This app connects to a community. Enter its address.' });
    pass('a request to run on this computer is refused by the main process');

    await ask.getByLabel('Community address').fill(community.url);
    await ask.getByRole('button', { name: 'Continue' }).click();

    step('Community edition: connected');
    const member = await windowAt(client, new RegExp(`^${community.url}/login`));
    await member.getByRole('button', { name: /sign in|log in/i }).first().waitFor();
    pass(`the window shows the community's sign-in screen at ${member.url()}`);
    await shot(member, 'community-2-login');
    const clientBridge = await member.evaluate(() => ({
      keys: Object.keys(globalThis.guildDesktop ?? {}).sort(),
      mode: globalThis.guildDesktop?.mode,
      serverUrl: globalThis.guildDesktop?.serverUrl,
      node: typeof globalThis.require !== 'undefined' || typeof globalThis.process !== 'undefined',
    }));
    assert.deepEqual(clientBridge, {
      keys: ['mode', 'openConnectionSettings', 'platform', 'retry', 'serverUrl', 'version'],
      mode: 'hosted',
      serverUrl: community.url,
      node: false,
    });
    await assertHardened(client);
    pass('the page has no Node access and the windows are sandboxed');

    const clientLog = readFileSync(join(clientProfile, 'logs', 'desktop.log'), 'utf8');
    assert.match(clientLog, /community edition/);
    assert.doesNotMatch(clientLog, /Local server listening/, 'no server was started on this computer');
    assert.equal(existsSync(join(clientProfile, 'data')), false, 'no database or library was written to this computer');
    assert.deepEqual(JSON.parse(readFileSync(join(clientProfile, 'desktop-settings.json'), 'utf8')).connection, { mode: 'hosted', serverUrl: community.url });
    pass('nothing runs or is stored locally: the lessons come from the community, for the account that signs in');

    await member.evaluate(() => globalThis.guildDesktop.openConnectionSettings());
    const change = await windowAt(client, /^app:\/\/shell\/connect\.html/);
    await change.getByRole('heading', { level: 1, name: 'Connection' }).waitFor();
    assert.equal(await change.getByLabel('Community address').inputValue(), community.url);
    assert.equal(await change.getByRole('radio').count(), 0);
    pass('the connection window shows the current community and still offers no local mode');
    // The click closes the window, so the click itself may be reported as interrupted.
    await Promise.all([change.waitForEvent('close'), change.getByRole('button', { name: 'Cancel' }).click().catch(() => undefined)]);
    await client.close();
    open.pop();

    step('Community edition: --standalone');
    const switchedProfile = profile();
    const switched = await launch(switchedProfile, '--standalone');
    open.push(switched);
    const stillAsks = await windowAt(switched, /^app:\/\/shell\/connect\.html/);
    await stillAsks.getByLabel('Community address').waitFor();
    assert.match(readFileSync(join(switchedProfile, 'logs', 'desktop.log'), 'utf8'), /Ignoring --standalone/);
    assert.equal(existsSync(join(switchedProfile, 'data')), false);
    pass('the switch is ignored: the app asks for a community and starts no server');
    await switched.close();
    open.pop();

    step('Community edition: an unreachable community');
    const nobody = `127.0.0.1:${await closedPort()}`;
    const unreachable = await launch(profile(), `--server-url=http://${nobody}`);
    open.push(unreachable);
    const errorPage = await windowAt(unreachable, /^app:\/\/shell\/error\.html/);
    await errorPage.getByRole('heading', { level: 1, name: `Cannot reach ${nobody}` }).waitFor();
    await errorPage.getByRole('button', { name: 'Try again' }).waitFor();
    await errorPage.getByRole('button', { name: 'Connection settings' }).waitFor();
    pass('the "cannot connect" screen is shown');
    await shot(errorPage, 'community-3-cannot-connect');
    await unreachable.close();
    open.pop();

    step('Community edition built for one community (GUILD_DESKTOP_SERVER_URL)');
    buildShell('community', community.url);
    assert.deepEqual(buildInfo(), { edition: 'community', serverUrl: community.url });
    const pinnedProfile = profile();
    const pinned = await launch(pinnedProfile);
    open.push(pinned);
    const direct = await windowAt(pinned, new RegExp(`^${community.url}/login`));
    await direct.getByRole('button', { name: /sign in|log in/i }).first().waitFor();
    assert.equal(pinned.windows().length, 1, 'no connection window on first run');
    pass(`the first run opens the community directly at ${direct.url()}`);
    const pinnedBridge = await direct.evaluate(() => Object.keys(globalThis.guildDesktop ?? {}).sort());
    assert.deepEqual(pinnedBridge, ['mode', 'platform', 'retry', 'serverUrl', 'version'], 'the page cannot open connection settings');
    const menuLabels = await pinned.evaluate(({ Menu }) => {
      const labels = [];
      const walk = (menu) => {
        for (const item of menu.items) {
          labels.push(item.label);
          if (item.submenu) walk(item.submenu);
        }
      };
      walk(Menu.getApplicationMenu());
      return labels;
    });
    assert.ok(menuLabels.includes('Library'), 'the menu is the app\'s own');
    assert.equal(menuLabels.some((label) => /^Connection/.test(label)), false, 'the menu has no "Connection…" item');
    assert.equal(existsSync(join(pinnedProfile, 'data')), false);
    pass('there is no connection window, menu item or bridge function: the app belongs to that community');
    await pinned.close();
    open.pop();

    await community.stop();
    stops.pop();

    // The community is down: the same build has nowhere else to go, and says so without offering one.
    const down = await launch(pinnedProfile);
    open.push(down);
    const downPage = await windowAt(down, /^app:\/\/shell\/error\.html/);
    await downPage.getByRole('heading', { level: 1, name: `Cannot reach ${new URL(community.url).host}` }).waitFor();
    await downPage.getByRole('button', { name: 'Try again' }).waitFor();
    assert.equal(await downPage.getByRole('button', { name: 'Connection settings' }).count(), 0, 'no connection settings to offer');
    pass('when that community cannot be reached, the app offers to try again and nothing else');
    await down.close();
    open.pop();
  }

  if (only !== 'community') {
    // =================================================================================================
    // The local edition: built only with --edition=local, for the owner's own computer.
    // =================================================================================================
    buildShell('local');
    assert.deepEqual(buildInfo(), { edition: 'local', serverUrl: null });

    step('Local edition: first run');
    const firstProfile = profile();
    const first = await launch(firstProfile);
    open.push(first);
    const connect = await windowAt(first, /^app:\/\/shell\/connect\.html/);
    await connect.getByRole('heading', { level: 1, name: /^Welcome to / }).waitFor();
    assert.equal(first.windows().length, 1, 'only the connection window is open on first run');
    assert.equal(await connect.getByRole('radio').count(), 2, 'this computer, or a community');
    pass('the connection window is the first thing shown and offers this computer or a community');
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
    step('Local edition: standalone');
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

    const second = await main.evaluate(async () => {
      const response = await fetch('/api/auth/register', {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-guild-client': 'web' },
        body: JSON.stringify({ name: 'Someone Else', email: 'else@example.com', password: 'correct-horse-battery-staple' }),
      });
      const config = await (await fetch('/api/config')).json();
      return { status: response.status, registrationOpen: config.data.registrationOpen };
    });
    assert.deepEqual(second, { status: 403, registrationOpen: false }, 'a second account cannot be created');
    pass('single user: once the first account exists, registration is closed');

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
    step('Local edition: hardening');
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

    await assertHardened(first);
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
    // The one permission the product gets besides the clipboard and full screen: it backs the member's opt-in
    // "System notifications" switch (src/main/security.ts).
    const notifications = await main.evaluate(() => Notification.requestPermission());
    assert.equal(notifications, 'granted');
    pass('location is refused; system notifications are available to the product for the member to switch on');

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
    step('Local edition: second launch');
    const stored = JSON.parse(readFileSync(join(firstProfile, 'desktop-settings.json'), 'utf8'));
    assert.deepEqual(stored.connection, { mode: 'standalone' });
    assert.ok(stored.window?.width > 0, 'the window size was saved');
    pass(`settings were saved: ${JSON.stringify(stored)}`);

    const relaunched = await launch(firstProfile);
    open.push(relaunched);
    const again = await windowAt(relaunched, /^app:\/\/guild\/(home|welcome|learn)/);
    const secondLog = readFileSync(join(firstProfile, 'logs', 'desktop.log'), 'utf8');
    const ports = [...secondLog.matchAll(/Local server listening on http:\/\/127\.0\.0\.1:(\d+)/g)].map((match) => match[1]);
    assert.equal(ports.length, 2);
    pass(`no first-run window; still signed in at ${again.url()} although the port changed (${ports.join(' -> ')})`);

    // ---------------------------------------------------------------------------------------------------
    step('Local edition: hosted');
    const hostedUrl = `http://127.0.0.1:${ports[1]}`;
    // The embedded server of the app that is still running serves as the "community" here.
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

    await relaunched.close();
    open.splice(open.indexOf(relaunched), 1);
  }
} catch (error) {
  failed = true;
  console.error(`\nFAILED: ${error instanceof Error ? error.stack : error}`);
} finally {
  for (const app of open) await app.close().catch(() => undefined);
  for (const stop of stops) await stop().catch(() => undefined);
  if (failed) {
    // The logs explain a failure (the embedded server's log above all): keep them before the profiles go.
    const artifacts = resolve(process.env.GUILD_SMOKE_ARTIFACTS ?? join(tmpdir(), 'guild-desktop-smoke-logs'));
    const kept = keepLogs(profiles, artifacts);
    console.error(kept.length > 0 ? `\nThe app's logs were kept in:\n${kept.map((path) => `  ${path}`).join('\n')}` : '\nThe app wrote no logs.');
  }
  for (const dir of profiles) rmSync(dir, { recursive: true, force: true });
  // Leave dist/ as the default build, whatever was tested last.
  try {
    buildShell('community');
  } catch {
    failed = true;
    console.error('\nCould not restore the default build of the shell.');
  }
}

console.log(failed ? '\nSmoke test failed.' : '\nSmoke test passed.');
process.exit(failed ? 1 : 0);
