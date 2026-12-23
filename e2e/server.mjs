// The server the end-to-end tests run against: the production bundle (apps/server/dist/server.mjs) hosting the
// production web build, with a throwaway database and the small fixture library in e2e/fixtures/content.
// Playwright starts one per project (see playwright.config.ts), each on its own port with its own database.
//
//   npm run build && npm run e2e
//
// It never touches data/ or content/, ignores .env, and listens on 127.0.0.1:E2E_PORT.
import { randomBytes } from 'node:crypto';
import { cpSync, existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '..');
const bundle = join(root, 'apps/server/dist/server.mjs');
const webDist = join(root, 'apps/web/dist');
if (!existsSync(bundle) || !existsSync(join(webDist, 'index.html'))) {
  console.error('The end-to-end tests run against the production build. Run "npm run build" first.');
  process.exit(1);
}

const port = Number(process.env.E2E_PORT ?? 8791);
if (!Number.isInteger(port) || port <= 0) {
  console.error(`E2E_PORT must be a port number, got "${process.env.E2E_PORT}".`);
  process.exit(1);
}

// Everything the server writes goes into one temporary folder, removed when it stops. The fixture library is
// copied there too, so a test run can never change a file in the repository.
const workDir = mkdtempSync(join(tmpdir(), 'guild-e2e-'));
const dataDir = join(workDir, 'data');
const contentDir = join(workDir, 'content');
cpSync(join(here, 'fixtures/content'), contentDir, { recursive: true });

const { startServer } = await import(pathToFileURL(bundle).href);
const running = await startServer({
  // No environment and no .env: the suite must see "AI not connected" and "billing not configured".
  processEnv: {},
  // A hosted production install, not the desktop app's single-user mode: a real secret and a public address.
  appSecret: randomBytes(48).toString('base64'),
  host: '127.0.0.1',
  port,
  publicUrl: `http://localhost:${port}`,
  // A hosted server does not hand the admin role to whoever registers first: it is claimed with ADMIN_EMAIL
  // (the owner's address, OWNER.email in support/app.ts) or with the setup code from the server log.
  adminEmail: 'olive@example.com',
  dataDir,
  contentDir,
  webDist,
  // One address signs up dozens of members in a minute; the limits themselves are covered by the API tests.
  rateLimits: false,
  // Password hashing at production cost takes most of a second per sign-in; the suite signs in constantly.
  scryptCost: 1024,
  logLevel: process.env.E2E_LOG_LEVEL ?? 'warn',
});

let stopping = false;
async function stop() {
  if (stopping) return;
  stopping = true;
  await running.stop().catch(() => {});
  rmSync(workDir, { recursive: true, force: true });
  process.exit(0);
}
process.on('SIGTERM', stop);
process.on('SIGINT', stop);
