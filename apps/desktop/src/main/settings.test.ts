import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { SettingsStore, parseSettings } from './settings.ts';

let dir: string;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'guild-settings-'));
});
afterEach(() => {
  rmSync(dir, { recursive: true, force: true });
});

describe('parseSettings', () => {
  it('reads a stored choice and window', () => {
    expect(parseSettings('{"connection":{"mode":"hosted","serverUrl":"https://guild.example.com"},"window":{"width":1200,"height":800,"x":10,"y":20,"maximized":true}}')).toEqual({
      connection: { mode: 'hosted', serverUrl: 'https://guild.example.com' },
      window: { width: 1200, height: 800, x: 10, y: 20, maximized: true },
    });
    expect(parseSettings('{"connection":{"mode":"standalone","extra":1}}')).toEqual({ connection: { mode: 'standalone' }, window: null });
  });

  it('treats anything malformed as not set', () => {
    const empty = { connection: null, window: null };
    expect(parseSettings('')).toEqual(empty);
    expect(parseSettings('{not json')).toEqual(empty);
    expect(parseSettings('[]')).toEqual(empty);
    expect(parseSettings('{"connection":{"mode":"hosted"}}')).toEqual(empty);
    expect(parseSettings('{"connection":{"mode":"hosted","serverUrl":"javascript:alert(1)"}}')).toEqual(empty);
    expect(parseSettings('{"connection":{"mode":"hosted","serverUrl":"https://guild.example.com/path"}}')).toEqual(empty);
    expect(parseSettings('{"window":{"width":"wide","height":800}}')).toEqual(empty);
    expect(parseSettings('{"window":{"width":1200,"height":800,"x":"left"}}').window).toEqual({ width: 1200, height: 800, maximized: false });
  });
});

describe('SettingsStore', () => {
  it('starts empty, saves atomically and reads back', () => {
    const file = join(dir, 'nested', 'desktop-settings.json');
    const store = new SettingsStore(file);
    expect(store.get()).toEqual({ connection: null, window: null });

    store.update({ connection: { mode: 'standalone' } });
    store.update({ window: { width: 1000, height: 700, maximized: false } });
    expect(JSON.parse(readFileSync(file, 'utf8'))).toEqual({ connection: { mode: 'standalone' }, window: { width: 1000, height: 700, maximized: false } });
    expect(readdirSync(join(dir, 'nested'))).toEqual(['desktop-settings.json']);

    expect(new SettingsStore(file).get().connection).toEqual({ mode: 'standalone' });
  });

  it('survives a corrupted file', () => {
    const file = join(dir, 'desktop-settings.json');
    writeFileSync(file, '{"connection":');
    const store = new SettingsStore(file);
    expect(store.get()).toEqual({ connection: null, window: null });
    store.update({ connection: { mode: 'standalone' } });
    expect(new SettingsStore(file).get().connection).toEqual({ mode: 'standalone' });
  });
});
