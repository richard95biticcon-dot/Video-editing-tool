import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { keepLogs } from './smoke-support.mjs';

let dir;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'guild-smoke-support-'));
});
afterEach(() => {
  rmSync(dir, { recursive: true, force: true });
});

function profile(name, files) {
  const path = join(dir, name);
  mkdirSync(join(path, 'logs'), { recursive: true });
  for (const [file, text] of Object.entries(files)) writeFileSync(join(path, 'logs', file), text);
  return path;
}

describe('keepLogs', () => {
  it('copies the logs of every profile so they outlive the profiles', () => {
    const first = profile('guild-desktop-smoke-a', { 'desktop.log': 'started', 'server.log': 'node:sqlite failed' });
    const second = profile('guild-desktop-smoke-b', { 'desktop.log': 'second' });
    const destination = join(dir, 'artifacts');

    const kept = keepLogs([first, second], destination);
    rmSync(first, { recursive: true });
    rmSync(second, { recursive: true });

    expect(kept.map((path) => basename(path))).toEqual(['guild-desktop-smoke-a', 'guild-desktop-smoke-b']);
    expect(readFileSync(join(destination, 'guild-desktop-smoke-a', 'server.log'), 'utf8')).toBe('node:sqlite failed');
    expect(readFileSync(join(destination, 'guild-desktop-smoke-b', 'desktop.log'), 'utf8')).toBe('second');
  });

  it('skips a profile that never wrote a log and creates nothing for it', () => {
    const empty = join(dir, 'guild-desktop-smoke-empty');
    mkdirSync(empty);
    const destination = join(dir, 'artifacts');
    expect(keepLogs([empty, join(dir, 'missing')], destination)).toEqual([]);
    expect(existsSync(destination)).toBe(false);
  });
});

describe('the smoke test and the CI job', () => {
  const smoke = readFileSync(new URL('./smoke.mjs', import.meta.url), 'utf8');
  const ci = readFileSync(new URL('../../../.github/workflows/ci.yml', import.meta.url), 'utf8');

  it('keeps the logs of a failed run before the profiles are deleted', () => {
    const keeps = smoke.indexOf('keepLogs(profiles');
    const deletes = smoke.indexOf('for (const dir of profiles) rmSync(');
    expect(keeps).toBeGreaterThan(-1);
    expect(deletes).toBeGreaterThan(keeps);
  });

  it('uploads the folder the smoke test keeps them in', () => {
    const folder = /GUILD_SMOKE_ARTIFACTS: (.+)$/m.exec(ci)?.[1];
    expect(folder).toBeTruthy();
    const upload = ci.slice(ci.indexOf("Keep the app's logs"));
    expect(upload).toContain(`path: ${folder}`);
    expect(ci).not.toContain('/tmp/guild-desktop-smoke-*/logs/');
  });
});
