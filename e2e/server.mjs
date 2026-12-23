// The server the end-to-end tests run against: the production bundle (apps/server/dist/server.mjs) hosting the
// production web build, with a throwaway database and the small fixture library. Started by Playwright.
//
//   npm run build && npm run e2e
//
// It never touches data/ or content/, ignores .env, and listens on 127.0.0.1:E2E_PORT (default 8791).
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const bundle = join(root, 'apps/server/dist/server.mjs');
const webDist = join(root, 'apps/web/dist');
if (!existsSync(bundle) || !existsSync(join(webDist, 'index.html'))) {
  console.error('The end-to-end tests run against the production build. Run "npm run build" first.');
  process.exit(1);
}

const port = Number(process.env.E2E_PORT ?? 8791);
const dataDir = mkdtempSync(join(tmpdir(), 'guild-e2e-'));
const { startServer } = await import(pathToFileURL(bundle).href);
const running = await startServer({
  processEnv: {},
  standalone: true,
  host: '127.0.0.1',
  port,
  publicUrl: `http://localhost:${port}`,
  dataDir,
  contentDir: join(root, 'apps/server/test/fixtures/content'),
  webDist,
  rateLimits: false,
  logLevel: 'warn',
});

let stopping = false;
async function stop() {
  if (stopping) return;
  stopping = true;
  await running.stop().catch(() => {});
  rmSync(dataDir, { recursive: true, force: true });
  process.exit(0);
}
process.on('SIGTERM', stop);
process.on('SIGINT', stop);
