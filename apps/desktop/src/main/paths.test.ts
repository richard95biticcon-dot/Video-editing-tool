import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { missingResource, resolveResources } from './paths.ts';

let dir: string;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'guild-paths-'));
});
afterEach(() => {
  rmSync(dir, { recursive: true, force: true });
});

describe('resolveResources', () => {
  it('uses the resources folder of a packaged app and ignores the environment', () => {
    const resources = resolveResources({
      packaged: true,
      resourcesPath: '/opt/Guild/resources',
      appDir: '/opt/Guild/resources/app.asar',
      env: { GUILD_DESKTOP_SERVER_BUNDLE: '/tmp/evil.mjs' },
    });
    expect(resources).toEqual({
      serverBundle: join('/opt/Guild/resources', 'server', 'server.mjs'),
      webDist: join('/opt/Guild/resources', 'web'),
      contentDir: join('/opt/Guild/resources', 'content'),
    });
  });

  it('uses the builds of the checkout otherwise, each overridable', () => {
    const appDir = join(dir, 'apps', 'desktop');
    expect(resolveResources({ packaged: false, resourcesPath: '', appDir, env: {} })).toEqual({
      serverBundle: join(dir, 'apps', 'server', 'dist', 'server.mjs'),
      webDist: join(dir, 'apps', 'web', 'dist'),
      contentDir: join(dir, 'content'),
    });
    expect(resolveResources({ packaged: false, resourcesPath: '', appDir, env: { GUILD_DESKTOP_CONTENT_DIR: 'fixtures/content' } }).contentDir).toBe(
      resolve('fixtures/content'),
    );
  });
});

describe('missingResource', () => {
  it('names the first missing piece and how to fix it', () => {
    const resources = { serverBundle: join(dir, 'server.mjs'), webDist: join(dir, 'web'), contentDir: join(dir, 'content') };
    expect(missingResource(resources, false)).toMatch(/The server is missing .*npm run build/);
    writeFileSync(resources.serverBundle, '');
    expect(missingResource(resources, true)).toMatch(/interface is missing .*install the app again/);
    mkdirSync(resources.webDist);
    writeFileSync(join(resources.webDist, 'index.html'), '');
    expect(missingResource(resources, false)).toMatch(/lesson library is missing/);
    mkdirSync(resources.contentDir);
    writeFileSync(join(resources.contentDir, 'tracks.json'), '[]');
    expect(missingResource(resources, false)).toBeNull();
  });
});
