import { readFileSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { tempDir } from '../testing';
import { HIDDEN, KeyStore, cleanKey } from './keys';

const NAMES = { fal: ['FAL_KEY'], google: ['GEMINI_API_KEY', 'GOOGLE_API_KEY'], openai: ['OPENAI_API_KEY'] };

describe('a pasted key', () => {
  it.each([
    ['  sk-abcdefgh1234\n', 'sk-abcdefgh1234'],
    ['FAL_KEY=abc12345:def67890', 'abc12345:def67890'],
    ['OPENAI_API_KEY = "sk-abcdefgh"', 'sk-abcdefgh'],
    ["'sk-abcdefgh'", 'sk-abcdefgh'],
    ['Bearer sk-abcdefgh', 'sk-abcdefgh'],
  ])('is cleaned: %j', (pasted, key) => expect(cleanKey(pasted)).toBe(key));

  it.each([['two words here', /space/], ['short', /too short/], ['sk-•••••••••1234', /characters a key never has/], ['', /never has/]])('is refused with a reason: %j', (pasted, why) => expect(() => cleanKey(pasted)).toThrow(why));
});

describe('the key store', () => {
  it('keeps keys in a file only this user can read', async () => {
    const dir = tempDir('keys');
    const store = await KeyStore.open(dir, NAMES, {});
    expect(store.status('fal')).toEqual({ hasKey: false, source: null, last4: null });
    await store.set('fal', 'abcdefgh:0123456789');
    const path = join(dir, 'secrets.json');
    expect(statSync(path).mode & 0o777).toBe(0o600);
    expect(store.status('fal')).toEqual({ hasKey: true, source: 'saved', last4: '6789' });
    expect((await KeyStore.open(dir, NAMES, {})).get('fal')).toBe('abcdefgh:0123456789');
    await store.set('fal', null);
    expect(store.get('fal')).toBeNull();
    expect(readFileSync(path, 'utf8')).not.toContain('0123456789');
  });

  it('tightens a file that others could read', async () => {
    const dir = tempDir('keys');
    writeFileSync(join(dir, 'secrets.json'), '{"fal":"abcdefgh:0123456789"}', { mode: 0o644 });
    const store = await KeyStore.open(dir, NAMES, {});
    await store.set('openai', 'sk-0123456789');
    expect(statSync(join(dir, 'secrets.json')).mode & 0o777).toBe(0o600);
    expect(store.get('fal')).toBe('abcdefgh:0123456789');
  });

  it('reads the environment, and a saved key wins', async () => {
    const env = { GOOGLE_API_KEY: ' from-google-name ', FAL_KEY: '' };
    const store = await KeyStore.open(tempDir('keys'), NAMES, env);
    expect(store.get('google')).toBe('from-google-name');
    expect(store.get('fal')).toBeNull();
    expect(store.status('google')).toEqual({ hasKey: true, source: 'environment', last4: 'name' });
    Object.assign(env, { GEMINI_API_KEY: 'from-gemini-name' });
    expect(store.get('google')).toBe('from-gemini-name');
    await store.set('google', 'saved-in-the-app');
    expect(store.get('google')).toBe('saved-in-the-app');
    await store.set('google', null);
    expect(store.get('google')).toBe('from-gemini-name');
  });

  it('shows no part of a short key', async () => {
    const store = await KeyStore.open(tempDir('keys'), NAMES, {});
    await store.set('fal', '12345678');
    expect(store.status('fal').last4).toBeNull();
  });

  it('knows which key its company turned down, until another one is there or it is taken after all', async () => {
    const store = await KeyStore.open(tempDir('keys'), NAMES, {});
    let told = 0;
    store.onVerdict = () => void told++;
    await store.set('fal', 'the-first-key-1111');
    store.judged('fal', 'the-first-key-1111', false);
    store.judged('fal', 'the-first-key-1111', false);
    expect(store.status('fal')).toMatchObject({ hasKey: true, refused: true });
    expect(told).toBe(1);
    await store.set('fal', 'the-second-key-2222');
    expect(store.status('fal')).not.toHaveProperty('refused');
    // Work that began with the old key comes back late.
    store.judged('fal', 'the-first-key-1111', false);
    expect(store.status('fal')).not.toHaveProperty('refused');
    store.judged('fal', 'the-second-key-2222', false);
    store.judged('fal', 'the-second-key-2222', true);
    expect(store.status('fal')).not.toHaveProperty('refused');
    expect(told).toBe(3);
  });

  it('removes every known key from a text, in halves and escaped too', async () => {
    const store = await KeyStore.open(tempDir('keys'), NAMES, { OPENAI_API_KEY: 'sk-environment-1' });
    await store.set('fal', 'first+half/1:second-half-2');
    const said = 'first+half/1:second-half-2 and second-half-2 and first%2Bhalf%2F1%3Asecond-half-2 and sk-environment-1, but not this';
    expect(store.redact(said)).toBe(`${HIDDEN} and ${HIDDEN} and ${HIDDEN} and ${HIDDEN}, but not this`);
  });
});
