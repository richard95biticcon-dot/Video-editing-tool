import type { Asset, ImportResult, Presenter, ProductPage, ProviderId, Settings, StockItem, Voice } from '@cutroom/core';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { tempDir } from '../testing';
import { HIDDEN } from './keys';
import { KEYS, openLab, samples, type Lab } from './testing';

const TESTED = Object.keys(KEYS) as (keyof typeof KEYS)[];
let lab: Lab;
let voice: Asset;
beforeAll(async () => {
  lab = await openLab();
  voice = await lab.add(samples.sound(tempDir('routes'), 15), { kind: 'audio', name: 'Voice.mp3' });
});
afterAll(() => lab.close());

const stateOf = async (id: ProviderId) => (await lab.api<Settings>('GET', '/settings')).providers.find((p) => p.id === id)!;

describe('keys', () => {
  it('are shown by their last characters only', async () => {
    const { providers, ffmpeg } = await lab.api<Settings>('GET', '/settings');
    expect(providers.map((p) => p.id).sort()).toEqual([...TESTED].sort());
    for (const { id, hasKey, source, last4 } of providers) expect([hasKey, source, last4], id).toEqual([true, 'saved', KEYS[id as keyof typeof KEYS].slice(-4)]);
    expect(ffmpeg?.encoders).toContain('libx264');
  });

  it.each(TESTED)('can be tested for free: %s', async (id) => {
    expect(await lab.api('POST', `/settings/keys/${id}/test`)).toMatchObject({ ok: true, message: expect.stringMatching(/\.$/) });
    await lab.api('PUT', `/settings/keys/${id}`, { key: 'bad-key-of-mine:0001' });
    const { ok, message } = await lab.api<{ ok: boolean; message: string }>('POST', `/settings/keys/${id}/test`);
    expect(ok).toBe(false);
    expect(message).toContain('did not accept the key');
    expect(message.replace(HIDDEN, '')).not.toContain('bad-key-of-mine');
    expect(message).not.toContain('Open Settings');
    expect(await stateOf(id)).toMatchObject({ hasKey: true, refused: true });
    await lab.api('PUT', `/settings/keys/${id}`, { key: null });
    expect(await lab.api('POST', `/settings/keys/${id}/test`)).toMatchObject({ ok: false, message: expect.stringContaining('Settings') });
    await lab.api('PUT', `/settings/keys/${id}`, { key: KEYS[id] });
    expect(await stateOf(id)).not.toHaveProperty('refused');
    expect((await lab.spend()).month).toBe(0);
  });

  it('are refused for a service that does not exist', async () => {
    await expect(lab.api('PUT', '/settings/keys/midjourney', { key: 'x'.repeat(20) })).rejects.toMatchObject({ code: 'not_found' });
    await expect(lab.api('PUT', '/settings/keys/fal', { key: 'two words' })).rejects.toMatchObject({ code: 'invalid' });
  });
});

describe('voices', () => {
  it('come from every connected service, or from one', async () => {
    const all = await lab.api<Voice[]>('GET', '/ai/voices');
    expect(new Set(all.map((v) => v.provider))).toEqual(new Set<ProviderId>(['elevenlabs', 'fal', 'google', 'heygen']));
    const own = await lab.api<Voice[]>('GET', '/ai/voices?provider=elevenlabs');
    expect(own.length).toBeGreaterThan(1);
    expect(own.every((v) => v.provider === 'elevenlabs' && v.id && v.name)).toBe(true);
  });

  it('of this computer are there for whoever asks for them, and can be heard', async () => {
    const own = await lab.api<Voice[]>('GET', '/ai/voices?provider=local');
    expect(own.length).toBeGreaterThan(1);
    const sounds = await Promise.all(own.slice(0, 2).map(async ({ previewUrl }) => Buffer.from(await (await lab.request('GET', previewUrl!.replace('/api', ''))).arrayBuffer())));
    expect(sounds.every((wav) => wav.subarray(0, 4).toString() === 'RIFF' && wav.length > 50_000)).toBe(true);
    expect(sounds[0]!.equals(sounds[1]!)).toBe(false);
    await expect(lab.api('GET', '/ai/voices/sample?voice=nobody')).rejects.toMatchObject({ code: 'not_found' });
  });

  it('can be copied from a recording, with the owner’s consent', async () => {
    const body = { projectId: lab.projectId, name: 'Ana', assetIds: [voice.id] };
    await expect(lab.api('POST', '/ai/voices', body)).rejects.toMatchObject({ code: 'invalid', message: expect.stringContaining('agrees') });
    const made = await lab.api<Voice>('POST', '/ai/voices', { ...body, consent: true });
    expect(made).toMatchObject({ provider: 'elevenlabs', name: 'Ana' });
    expect((await lab.api<Voice[]>('GET', '/ai/voices?provider=elevenlabs')).map((v) => v.id)).toContain(made.id);
  });

  it('are copied from what one person says, where others speak in the recording as well', async () => {
    const body = { projectId: lab.projectId, name: 'Ana', assetIds: [voice.id], consent: true };
    await expect(lab.api('POST', '/ai/voices', { ...body, parts: { [voice.id]: [[0, 3], [5, 9.5]] } })).rejects.toMatchObject({ message: expect.stringContaining('too short') });
    await lab.api<Voice>('POST', '/ai/voices', { ...body, parts: { [voice.id]: [[0, 6], [8, 14]] } });
    const sent = JSON.stringify(lab.mock.seen.findLast((s) => s.what.endsWith('/voices/add'))!.body);
    // 16 kB for every second.
    expect(Number(/\d{5,}/.exec(sent)![0]) / 16_000).toBeCloseTo(12, 0);
  });

  it('have presenters beside them', async () => {
    const presenters = await lab.api<Presenter[]>('GET', '/ai/avatars');
    expect(presenters.length).toBeGreaterThan(50);
    expect(presenters.every((p) => p.id && p.name)).toBe(true);
  });
});

describe('stock', () => {
  it.each(['video', 'image'] as const)('is found at both libraries and brought into the project: %s', async (kind) => {
    const { items, more } = await lab.api<{ items: StockItem[]; more: boolean }>('GET', `/stock?q=pan&kind=${kind}&aspect=9:16&page=1`);
    expect(more).toBe(true);
    expect(new Set(items.map((i) => i.provider))).toEqual(new Set(['pexels', 'pixabay']));
    for (const provider of ['pexels', 'pixabay'] as const) {
      const item = items.find((i) => i.provider === provider)!;
      const { assets } = await lab.api<ImportResult>('POST', `/projects/${lab.projectId}/assets/stock`, { item });
      const asset = await lab.ready(assets[0]!.id);
      expect(asset).toMatchObject({ kind, status: 'ready', rights: { source: expect.stringMatching(/Pexels|Pixabay/), url: expect.stringMatching(/^https?:/) } });
    }
  });
});

it('reads a product page', async () => {
  const page = await lab.api<ProductPage>('POST', '/ai/product-page', { url: `${lab.mock.url}/shop/products/steel-pan` });
  expect(page).toMatchObject({ title: expect.any(String), price: expect.stringMatching(/\d/), rating: expect.anything() });
  expect(page.images.length).toBeGreaterThan(0);
  expect(page.reviews.length).toBeGreaterThan(0);
  await expect(lab.api('POST', '/ai/product-page', { url: 'http://169.254.169.254/latest/meta-data' })).rejects.toMatchObject({ code: expect.any(String), message: expect.any(String) });
});

it('sends models that run in the browser back to the browser', async () => {
  await expect(lab.generate({ capability: 'transcribe', modelId: 'local/whisper', inputs: { audio: voice.id } })).rejects.toMatchObject({ code: 'unsupported', message: 'Whisper in your browser runs in the browser, not on the server.' });
  await expect(lab.generate({ capability: 'clone-voice' })).rejects.toMatchObject({ code: 'unsupported' });
});

it('says what a request needs before it costs anything', async () => {
  await lab.api('PUT', '/settings/keys/fal', { key: null });
  expect(await lab.api('POST', '/ai/estimate', { projectId: lab.projectId, capability: 'text-to-video', modelId: 'fal/kling-v4-text-to-video', prompt: 'a pan' })).toMatchObject({ usd: expect.closeTo(1.175), blocked: { code: 'no_key', hint: expect.stringContaining('Settings') } });
  await expect(lab.generate({ capability: 'text-to-video', modelId: 'fal/kling-v4-text-to-video', prompt: 'a pan' })).rejects.toMatchObject({ code: 'no_key' });
  await expect(lab.api('POST', '/ai/generate', { projectId: lab.projectId, capability: 'telepathy' })).rejects.toMatchObject({ code: 'invalid' });
});

it('prices pictures that are still to be made, and starts nothing without them', async () => {
  const request = { projectId: lab.projectId, capability: 'image-to-video', modelId: 'fal/kling-v4-image-to-video', later: { inputs: ['image', 'endImage'], width: 1280, height: 720 } };
  expect(await lab.api('POST', '/ai/estimate', request)).toMatchObject({ usd: expect.closeTo(1.175) });
  await expect(lab.api('POST', '/ai/generate', request)).rejects.toMatchObject({ code: 'invalid', message: 'Kling 4 needs a picture.' });
});
