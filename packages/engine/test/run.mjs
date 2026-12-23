/**
 * Runs in-browser tests in headless Chromium: node packages/engine/test/run.mjs [suite …] [--shots dir]. Without a name all of them run.
 * A suite is packages/engine/test/<suite>.ts. It registers tests with `test(name, fn)` from ./harness.ts.
 * Files under packages/engine/test/media/ are served at /media-files/ with range support.
 */
import { createRequire } from 'node:module';
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execSync } from 'node:child_process';
import { createServer } from 'vite';

const here = dirname(fileURLToPath(import.meta.url));
const named = process.argv.slice(2).filter((a, i, all) => !a.startsWith('--') && !all[i - 1]?.startsWith('--'));
const isSuite = (file) => file.endsWith('.ts') && /^\s*test\(/m.test(readFileSync(join(here, file), 'utf8'));
const suites = named.length ? named : readdirSync(here).filter(isSuite).map((file) => file.slice(0, -3));
const shotsAt = process.argv.indexOf('--shots');
const shots = shotsAt > 0 ? resolve(process.argv[shotsAt + 1]) : null;
if (shots) mkdirSync(shots, { recursive: true });

function playwright() {
  const require = createRequire(import.meta.url);
  for (const from of [undefined, execSync('npm root -g').toString().trim()]) {
    try {
      return require(require.resolve('playwright', from ? { paths: [from] } : undefined));
    } catch {}
  }
  console.error('These tests need Playwright: npm install -g playwright && npx playwright install chromium');
  process.exit(2);
}

const server = await createServer({
  root: here,
  configFile: false,
  logLevel: 'error',
  cacheDir: join(here, '../node_modules/.vite-test-' + (named[0] ?? 'all')),
  server: { port: 0, host: '127.0.0.1', fs: { allow: [resolve(here, '../../..')] }, hmr: false, watch: null },
  // All of them by name: one that is only found while a suite loads makes Vite start over, and the suite never arrives.
  optimizeDeps: { include: ['mediabunny', 'immer', 'zod'] },
});
await server.listen();
const base = `http://127.0.0.1:${server.httpServer.address().port}`;
const browser = await playwright().chromium.launch({
  args: ['--enable-unsafe-swiftshader', '--use-gl=angle', '--use-angle=swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'],
});
let failed = 0;
for (const suite of suites) {
  if (!existsSync(join(here, `${suite}.ts`))) {
    console.error(`No suite ${suite}.ts`);
    failed++;
    continue;
  }
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  page.on('console', (m) => (m.type() === 'error' || m.type() === 'warning' ? console.log(`  [${m.type()}] ${m.text()}`) : m.text().startsWith('::') ? console.log(m.text().slice(2)) : null));
  page.on('pageerror', (e) => console.log(`  [pageerror] ${e.stack ?? e}`));
  await page.exposeFunction('__saveShot', (name, base64) => {
    if (shots) writeFileSync(join(shots, name), Buffer.from(base64, 'base64'));
  });
  await page.goto(`${base}/page.html?suite=${suite}`);
  const result = await page.waitForFunction(() => globalThis.__result, null, { timeout: Number(process.env.SUITE_TIMEOUT ?? 240_000) }).then((h) => h.jsonValue());
  console.log(`${suite}: ${result.passed} passed, ${result.failed} failed`);
  failed += result.failed;
  await page.close();
}
await browser.close();
await server.close();
process.exit(failed ? 1 : 0);
