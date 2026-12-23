import { defineConfig } from '@playwright/test';

/**
 * End-to-end tests of the production build: `npm run build && npm run e2e`.
 *
 * Two projects, a desktop window and a phone, each against its own server (e2e/server.mjs): the production
 * bundle on a dedicated port, with a fresh temporary database and the fixture library in e2e/fixtures/content.
 * The suite never reads content/ or data/.
 *
 * Every project starts with its `first-run` journey (the very first account, which becomes the admin). The
 * other journeys depend on it, sign up their own members and do not depend on each other. The `last-run`
 * journey closes registration, so it runs after all of them.
 */
const basePort = Number(process.env.E2E_PORT ?? 8791);

const targets = [
  {
    name: 'desktop',
    port: basePort,
    use: { browserName: 'chromium', viewport: { width: 1440, height: 900 } },
  },
  {
    name: 'phone',
    port: basePort + 1,
    use: { browserName: 'chromium', viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 },
  },
] as const;

const FIRST_RUN = /first-run\.setup\.ts$/;
// Changes who may sign up, so it runs when every other journey of the project has finished.
const LAST_RUN = /last-run\.teardown\.ts$/;
// Pictures of every screen for a person to look at: only when asked (E2E_SCREENSHOTS=1).
const SCREENS = /screens\.spec\.ts$/;
const skipped = process.env.E2E_SCREENSHOTS ? [FIRST_RUN, LAST_RUN] : [FIRST_RUN, LAST_RUN, SCREENS];

export default defineConfig({
  testDir: './e2e/tests',
  outputDir: './e2e/test-results',
  // Files run side by side (each signs up its own members); the tests inside one file run in order.
  fullyParallel: false,
  workers: process.env.E2E_WORKERS ? Number(process.env.E2E_WORKERS) : 2,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  timeout: 60_000,
  expect: { timeout: 10_000 },
  reporter: process.env.CI ? [['list'], ['html', { outputFolder: './e2e/playwright-report', open: 'never' }]] : [['list']],
  use: {
    trace: 'off',
    screenshot: 'only-on-failure',
    locale: 'en-US',
    timezoneId: 'UTC',
    colorScheme: 'light',
    actionTimeout: 15_000,
    // The installed app answers some reads from its service worker cache. These journeys are about the live
    // product, so the worker is off everywhere except in pwa.spec.ts, which is about the worker.
    serviceWorkers: 'block',
  },
  projects: targets.flatMap((target) => {
    const use = { ...target.use, baseURL: `http://localhost:${target.port}` };
    return [
      { name: `${target.name}:first-run`, testMatch: FIRST_RUN, teardown: `${target.name}:last-run`, use },
      { name: target.name, testIgnore: skipped, dependencies: [`${target.name}:first-run`], use },
      { name: `${target.name}:last-run`, testMatch: LAST_RUN, use },
    ];
  }),
  webServer: targets.map((target) => ({
    command: 'node e2e/server.mjs',
    url: `http://localhost:${target.port}/api/health`,
    reuseExistingServer: false,
    timeout: 60_000,
    // SIGTERM lets the server close its database and delete its temporary folder.
    gracefulShutdown: { signal: 'SIGTERM' as const, timeout: 5_000 },
    stdout: 'ignore' as const,
    stderr: 'pipe' as const,
    env: { E2E_PORT: String(target.port) },
  })),
});
