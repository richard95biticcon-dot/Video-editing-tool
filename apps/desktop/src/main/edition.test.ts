import { describe, expect, it } from 'vitest';
import { BUILD, type BuildInfo, canChangeConnection, hasLocalServer, isConnectionAllowed, startupConnection } from './edition.ts';

const community: BuildInfo = { edition: 'community', serverUrl: null };
const pinned: BuildInfo = { edition: 'community', serverUrl: 'https://guild.example.com' };
const local: BuildInfo = { edition: 'local', serverUrl: null };

const start = (build: BuildInfo, input: Partial<Parameters<typeof startupConnection>[0]> = {}) =>
  startupConnection({ build, serverUrlSwitch: null, standaloneSwitch: false, stored: null, ...input });

describe('the edition a build is', () => {
  it('is the community edition unless the build says otherwise', () => {
    expect(BUILD).toEqual({ edition: 'community', serverUrl: null });
  });

  it('only gives the local edition a server on this computer', () => {
    expect(hasLocalServer(community)).toBe(false);
    expect(hasLocalServer(pinned)).toBe(false);
    expect(hasLocalServer(local)).toBe(true);
  });

  it('offers no connection settings in a build that belongs to one community', () => {
    expect(canChangeConnection(community)).toBe(true);
    expect(canChangeConnection(local)).toBe(true);
    expect(canChangeConnection(pinned)).toBe(false);
  });

  it('refuses "this computer" outside the local edition, and other communities in a build tied to one', () => {
    expect(isConnectionAllowed(community, { mode: 'standalone' })).toBe(false);
    expect(isConnectionAllowed(pinned, { mode: 'standalone' })).toBe(false);
    expect(isConnectionAllowed(local, { mode: 'standalone' })).toBe(true);
    expect(isConnectionAllowed(community, { mode: 'hosted', serverUrl: 'https://other.example.com' })).toBe(true);
    expect(isConnectionAllowed(pinned, { mode: 'hosted', serverUrl: 'https://guild.example.com' })).toBe(true);
    expect(isConnectionAllowed(pinned, { mode: 'hosted', serverUrl: 'https://other.example.com' })).toBe(false);
  });
});

describe('startupConnection', () => {
  it('asks for the community on the first run of the community edition', () => {
    expect(start(community)).toEqual({ connection: null, notes: [] });
  });

  it('never runs on this computer in the community edition, whatever the switch or the stored choice says', () => {
    const switched = start(community, { standaloneSwitch: true });
    expect(switched.connection).toBeNull();
    expect(switched.notes.join(' ')).toMatch(/Ignoring --standalone/);

    const stored = start(community, { stored: { mode: 'standalone' } });
    expect(stored.connection).toBeNull();
    expect(stored.notes).toHaveLength(1);

    expect(start(pinned, { standaloneSwitch: true, stored: { mode: 'standalone' } }).connection).toEqual({
      mode: 'hosted',
      serverUrl: 'https://guild.example.com',
    });
  });

  it('opens the community a build is tied to without asking, ignoring an older stored choice', () => {
    expect(start(pinned)).toEqual({ connection: { mode: 'hosted', serverUrl: 'https://guild.example.com' }, notes: [] });
    expect(start(pinned, { stored: { mode: 'hosted', serverUrl: 'https://other.example.com' } }).connection).toEqual({
      mode: 'hosted',
      serverUrl: 'https://guild.example.com',
    });
  });

  it('keeps the stored community in the community edition', () => {
    const stored = { mode: 'hosted', serverUrl: 'https://guild.example.com' } as const;
    expect(start(community, { stored })).toEqual({ connection: stored, notes: [] });
  });

  it('lets the local edition run on this computer: by choice, by switch, never by default', () => {
    expect(start(local)).toEqual({ connection: null, notes: [] });
    expect(start(local, { stored: { mode: 'standalone' } }).connection).toEqual({ mode: 'standalone' });
    expect(start(local, { standaloneSwitch: true }).connection).toEqual({ mode: 'standalone' });
  });

  it('follows --server-url for one run in every edition and reports an unusable one', () => {
    for (const build of [community, pinned, local]) {
      expect(start(build, { serverUrlSwitch: '127.0.0.1:8787' }).connection).toEqual({ mode: 'hosted', serverUrl: 'http://127.0.0.1:8787' });
    }
    const bad = start(community, { serverUrlSwitch: 'http://guild.example.com', stored: { mode: 'hosted', serverUrl: 'https://guild.example.com' } });
    expect(bad.connection).toEqual({ mode: 'hosted', serverUrl: 'https://guild.example.com' });
    expect(bad.notes.join(' ')).toMatch(/Ignoring --server-url: Use an https/);
  });
});
