/**
 * Opens the app in Chromium without a window, prints every error of the page, and saves a picture in .work/shots.
 *
 *   npm run look -- timeline /p/prj_edit/edit                                 a picture
 *   npm run look -- timeline /p/prj_edit/edit tools/standin/tries/timeline.mjs   after clicking around
 *
 * BASE is the address (http://127.0.0.1:5190), SIZE the window (1440x900), FLAGS more switches for Chromium. A try is
 * `export default async (page, shot) => { … }`, where `shot(name)` saves another picture.
 *
 * A computer without a camera can pretend to have one:
 *   FLAGS="--use-fake-device-for-media-stream --use-fake-ui-for-media-stream" npm run look -- record /p/prj_edit/edit tools/standin/tries/record.mjs
 *
 * This Chromium reaches nothing but this computer, so that looking at a page never fetches a model. OUTSIDE=1 lets it out.
 */
import { execSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

function playwright() {
  const require = createRequire(import.meta.url);
  for (const paths of [undefined, [execSync('npm root -g').toString().trim()]]) {
    try {
      return require(require.resolve('playwright', paths && { paths }));
    } catch {
      // Not there. Try the next place.
    }
  }
  throw new Error('This needs Playwright: npm install -g playwright && npx playwright install chromium');
}

const [name = 'shot', path = '/', script] = process.argv.slice(2);
const base = process.env.BASE ?? 'http://127.0.0.1:5190';
const [width, height] = (process.env.SIZE ?? '1440x900').split('x').map(Number);
const shots = join(dirname(fileURLToPath(import.meta.url)), '.work/shots');
mkdirSync(shots, { recursive: true });

const browser = await playwright().chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--autoplay-policy=no-user-gesture-required', ...(process.env.FLAGS ?? '').split(/\s+/).filter(Boolean)] });
const page = await browser.newPage({ viewport: { width, height } });
const problems: string[] = [];
const outside = (url: URL): boolean => /^(https?|wss?):$/.test(url.protocol) && url.hostname !== '127.0.0.1';
if (!process.env.OUTSIDE) await page.route(outside, (route: { abort(): Promise<void> }) => route.abort());
page.setDefaultTimeout(4000);
// The first visit after a start waits for Vite to prepare everything.
page.setDefaultNavigationTimeout(40000);
page.on('pageerror', (e: Error) => problems.push(`page error: ${e.message}\n${(e.stack ?? '').split('\n').slice(1, 4).join('\n')}`));
page.on('console', (m: { type(): string; text(): string }) => (m.type() === 'error' || m.type() === 'warning') && problems.push(`${m.type()}: ${m.text().slice(0, 400)}`));
page.on('response', (r: { status(): number; url(): string }) => r.status() >= 400 && problems.push(`${r.status()} ${r.url()}`));
page.on('requestfailed', (r: { url(): string }) => problems.push(`failed: ${r.url()}`));
const shot = (file: string) => page.screenshot({ path: join(shots, `${file}.png`) });
await page.goto(base + path, { waitUntil: 'networkidle' }).catch((e: Error) => problems.push(e.message));
await page.waitForTimeout(500);
if (script) await (await import(pathToFileURL(resolve(script)).href)).default(page, shot).catch((e: Error) => problems.push(`script: ${e.message.split('\n')[0]}`));
await shot(name);
console.log(problems.length ? problems.join('\n') : 'no problems', `\n${join(shots, `${name}.png`)}`);
await browser.close();
