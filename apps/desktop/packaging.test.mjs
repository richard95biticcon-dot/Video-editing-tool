import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { normalizeServerUrl } from './src/main/connection.ts';
import {
  SIGNING_VARIABLES,
  createBuilderConfig,
  dropEmptyEnv,
  localEditionInputs,
  parseBuildInfo,
  resolveAppId,
  resolveBuildInfo,
  resolveEdition,
} from './packaging.mjs';

const brand = { name: 'Marketers Guild', legalName: 'Marketers Guild', supportEmail: 'support@marketersguild.community' };
const info = (env = {}, argv = []) => resolveBuildInfo({ env, argv, normalizeServerUrl });
const config = (build, env = {}) => createBuilderConfig({ build, env, brand, year: 2026 });

describe('which edition is built', () => {
  it('is the community edition unless the local one is asked for by name', () => {
    expect(resolveEdition({ env: {} })).toBe('community');
    expect(resolveEdition({ env: { GUILD_DESKTOP_EDITION: '' } })).toBe('community');
    expect(resolveEdition({ env: { GUILD_DESKTOP_EDITION: 'local' } })).toBe('local');
    expect(resolveEdition({ env: {}, argv: ['--edition=local'] })).toBe('local');
    expect(resolveEdition({ env: { GUILD_DESKTOP_EDITION: 'local' }, argv: ['--edition=community'] })).toBe('community');
  });

  it('refuses an edition it does not know instead of guessing', () => {
    expect(() => resolveEdition({ env: { GUILD_DESKTOP_EDITION: 'standalone' } })).toThrow(/Unknown desktop edition "standalone"/);
    expect(() => resolveEdition({ env: {}, argv: ['--edition=1'] })).toThrow(/Unknown desktop edition/);
  });

  it('ties a community build to one community, by the same address rules the app applies', () => {
    expect(info()).toEqual({ edition: 'community', serverUrl: null });
    expect(info({ GUILD_DESKTOP_SERVER_URL: '' })).toEqual({ edition: 'community', serverUrl: null });
    expect(info({ GUILD_DESKTOP_SERVER_URL: ' guild.example.com/login ' })).toEqual({ edition: 'community', serverUrl: 'https://guild.example.com' });
    expect(() => info({ GUILD_DESKTOP_SERVER_URL: 'http://guild.example.com' })).toThrow(/not usable.*https/);
    expect(() => info({ GUILD_DESKTOP_SERVER_URL: 'guild.example.com' }, ['--edition=local'])).toThrow(/Unset it to build the local edition/);
  });

  it('reads back what the build wrote, and nothing else', () => {
    expect(parseBuildInfo('{"edition":"community","serverUrl":"https://guild.example.com"}')).toEqual({
      edition: 'community',
      serverUrl: 'https://guild.example.com',
    });
    expect(parseBuildInfo('{"edition":"local","serverUrl":null}')).toEqual({ edition: 'local', serverUrl: null });
    expect(() => parseBuildInfo('{"edition":"everything"}')).toThrow(/no known edition/);
    expect(() => parseBuildInfo('{}')).toThrow(/no known edition/);
  });
});

describe('what an installer contains', () => {
  it('ships no server, no web build and no lessons in the community edition', () => {
    for (const build of [info(), info({ GUILD_DESKTOP_SERVER_URL: 'guild.example.com' })]) {
      const built = config(build);
      expect(built.extraResources).toEqual([]);
      expect(built.files).toEqual(['dist/**', 'package.json', '!node_modules']);
      expect(JSON.stringify(built)).not.toMatch(/content|lessons|server\.mjs/);
    }
  });

  it('ships them in the local edition, under a name and a folder that say so', () => {
    const built = config(info({}, ['--edition=local']));
    expect(built.extraResources.map((entry) => entry.to)).toEqual(['server/server.mjs', 'web', 'content']);
    expect(built.artifactName).toMatch(/^marketers-guild-local-/);
    expect(built.directories.output).toBe('release/local');
    expect(config(info()).artifactName).toMatch(/^marketers-guild-\$\{version\}/);
    expect(config(info()).directories.output).toBe('release');
  });

  it('names the three product builds the local edition needs', () => {
    expect(localEditionInputs({}).map((input) => input.path)).toEqual(['../server/dist/server.mjs', '../web/dist/index.html', '../../content/tracks.json']);
    expect(localEditionInputs({ GUILD_DESKTOP_CONTENT_DIR: '/srv/content' })[2].path).toBe('/srv/content/tracks.json');
  });

  it('is what the scripts and the packaging entry point use', () => {
    const scripts = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')).scripts;
    // Everything a member could be handed is built without the flag; the flag appears only in the *:local scripts.
    for (const [name, command] of Object.entries(scripts)) {
      const local = /--edition=local/.test(command);
      expect(local, name).toBe(name.endsWith(':local') || name === 'dev');
    }
    expect(readFileSync(new URL('./electron-builder.config.mjs', import.meta.url), 'utf8')).toMatch(/createBuilderConfig\(/);
  });
});

describe('the application id', () => {
  it('falls back to the derived id when GUILD_APP_ID is unset or empty (an undefined CI variable is "")', () => {
    expect(resolveAppId({}, 'marketers-guild')).toBe('community.marketersguild.desktop');
    expect(resolveAppId({ GUILD_APP_ID: '' }, 'marketers-guild')).toBe('community.marketersguild.desktop');
    expect(resolveAppId({ GUILD_APP_ID: '   ' }, 'marketers-guild')).toBe('community.marketersguild.desktop');
    expect(config(info(), { GUILD_APP_ID: '' }).appId).toBe('community.marketersguild.desktop');
  });

  it('uses the configured id and fails the build on one an operating system would not accept', () => {
    expect(resolveAppId({ GUILD_APP_ID: ' com.example.guild.desktop ' }, 'x')).toBe('com.example.guild.desktop');
    for (const bad of ['com.electron.@guild/desktop', 'guild', 'com..guild', '.com.guild', 'com.example.guild desktop']) {
      expect(() => resolveAppId({ GUILD_APP_ID: bad }, 'x'), bad).toThrow(/reverse-domain identifier/);
    }
  });
});

describe('signing variables', () => {
  it('removes the ones that are set but empty, so an absent secret is absent', () => {
    const env = { CSC_LINK: '', CSC_KEY_PASSWORD: '', WIN_CSC_LINK: '  ', APPLE_ID: 'someone@example.com', PATH: '' };
    expect(dropEmptyEnv(env).sort()).toEqual(['CSC_KEY_PASSWORD', 'CSC_LINK', 'WIN_CSC_LINK']);
    expect(env).toEqual({ APPLE_ID: 'someone@example.com', PATH: '' });
    expect('CSC_LINK' in env).toBe(false);
  });

  it('covers every secret the installers workflow passes', () => {
    const workflow = readFileSync(new URL('../../.github/workflows/desktop.yml', import.meta.url), 'utf8');
    const passed = [...workflow.matchAll(/^\s+([A-Z_]+): \$\{\{ secrets\.[A-Z_]+ \}\}/gm)].map((match) => match[1]);
    expect(passed.length).toBeGreaterThan(0);
    for (const name of passed) expect(SIGNING_VARIABLES, name).toContain(name);
  });
});
