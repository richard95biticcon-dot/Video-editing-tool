import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

/**
 * The files that deliver the product (the CI workflow and the compose file) refer to scripts, folders and
 * settings elsewhere in the repository. Nothing runs them here, so these tests keep the references true.
 */
/** apps/web/src/platform/tooling/<this file>: the repository root is five folders up. */
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..', '..', '..', '..');
const repo = (path: string): string => join(root, path);
const read = (path: string): string => readFileSync(repo(path), 'utf8');

describe('the end-to-end step of CI', () => {
  const ci = read('.github/workflows/ci.yml');
  const scripts = (JSON.parse(read('package.json')) as { scripts: Record<string, string> }).scripts;
  const config = read('playwright.config.ts');

  it('calls a script that exists and a Playwright configuration that exists', () => {
    expect(ci).toMatch(/run: npm run e2e\n/);
    const e2e = scripts.e2e ?? '';
    expect(e2e).toMatch(/^playwright test\b/);
    // With no --config, Playwright reads playwright.config.ts next to package.json; a named one must exist too.
    const named = /--config[= ](\S+)/.exec(e2e)?.[1];
    expect(existsSync(repo(named ?? 'playwright.config.ts'))).toBe(true);

    const testDir = /testDir: '\.\/([^']+)'/.exec(config)?.[1];
    expect(testDir).toBeTruthy();
    expect(readdirSync(repo(testDir as string)).some((file) => file.endsWith('.spec.ts'))).toBe(true);
    // The server Playwright starts for the suite.
    const server = /command: 'node ([^']+)'/.exec(config)?.[1];
    expect(existsSync(repo(server as string))).toBe(true);
  });

  it('builds the product first and installs the one browser the suite uses', () => {
    const build = ci.indexOf('run: npm run build');
    const install = ci.indexOf('run: npx playwright install --with-deps chromium');
    const run = ci.indexOf('run: npm run e2e');
    expect(build).toBeGreaterThan(-1);
    expect(install).toBeGreaterThan(build);
    expect(run).toBeGreaterThan(install);

    const browsers = new Set([...config.matchAll(/browserName: '([a-z]+)'/g)].map((match) => match[1]));
    expect([...browsers]).toEqual(['chromium']);
  });

  it('checks the installed app in a real browser against the build, with a script and a library that exist', () => {
    const command = /run: node (\S+verify-pwa\.mjs) --serve --content=(\S+)\n/.exec(ci);
    expect(command).not.toBeNull();
    const [, script, library] = command as RegExpExecArray;
    expect(ci.indexOf(script as string)).toBeGreaterThan(ci.indexOf('run: npm run build'));
    expect(existsSync(repo(script as string))).toBe(true);
    expect(existsSync(repo(`${library}/tracks.json`))).toBe(true);
  });

  it('keeps the report from where the suite writes it', () => {
    const outputDir = /outputDir: '\.\/([^']+)'/.exec(config)?.[1];
    const report = /outputFolder: '\.\/([^']+)'/.exec(config)?.[1];
    expect(outputDir).toBeTruthy();
    expect(report).toBeTruthy();
    const upload = ci.slice(ci.indexOf('Keep the Playwright report'), ci.indexOf('\n  desktop:'));
    const paths = [...upload.matchAll(/^\s{12}(\S+)$/gm)].map((match) => match[1]);
    expect(paths.sort()).toEqual([`${report}/`, `${outputDir}/`].sort());
  });
});

describe('docker-compose.yml', () => {
  const compose = read('docker-compose.yml');
  const setting = (name: string): string => new RegExp(`^\\s+${name}: (.*)$`, 'm').exec(compose)?.[1] ?? '';

  it('refuses to start without the address members use, instead of assuming a local trial', () => {
    // A loopback default would reach the server as an explicit PUBLIC_URL: session cookies lose their Secure
    // flag, HSTS is not sent, and the server's own "PUBLIC_URL is not set" warning stays silent.
    expect(setting('PUBLIC_URL')).toMatch(/^\$\{PUBLIC_URL:\?[^}]+\}$/);
    expect(compose).not.toMatch(/PUBLIC_URL:-/);
    expect(setting('PUBLIC_URL')).toMatch(/https:\/\//);
  });

  it('refuses to start without the secret, too', () => {
    expect(setting('APP_SECRET')).toMatch(/^\$\{APP_SECRET:\?[^}]+\}$/);
  });
});
