import type { ProviderId } from '@cutroom/core';
import { describe, expect, it } from 'vitest';
import { fitParams, quote } from './ask';
import { CAPABILITIES, MODELS, VENDORS, findModel, listModels, pickModel } from './catalog';
import type { Ask } from './model';

const only = (...connected: ProviderId[]) => (provider: ProviderId) => provider === 'local' || connected.includes(provider);
const everything = () => true;

describe('the catalog', () => {
  it.each(MODELS.map((m) => [m.id, m] as const))('%s is complete', (_id, model) => {
    const { id, provider, about, params, price, limits, inputs } = model;
    expect(id.startsWith(`${provider}/`)).toBe(true);
    expect(about.length).toBeGreaterThan(20);
    expect(about.length).toBeLessThan(260);
    expect(new Set(params.map((p) => p.key)).size).toBe(params.length);
    for (const { key, type, default: value, options, min, max } of params) {
      expect(key).toMatch(/^[a-zA-Z]+$/);
      if (type === 'select') expect(options!.map((o) => o.value)).toContain(value);
      if (type === 'number') {
        expect(value).toBeGreaterThanOrEqual(min!);
        expect(value).toBeLessThanOrEqual(max!);
      }
      if (type === 'toggle') expect(typeof value).toBe('boolean');
    }
    if (price) expect(price.usd).toBeGreaterThan(0);
    expect(price !== null || model.free || limits !== null).toBe(true);
    if (inputs.optional.includes('references') || inputs.required.includes('references')) expect(inputs.maxReferences).toBeGreaterThan(0);
    // Everything runs somewhere: here, in the browser, or behind a route of its own.
    expect([Boolean(model.run), Boolean(model.listen), Boolean(model.inBrowser), model.capability === 'clone-voice'].filter(Boolean)).toHaveLength(1);
    expect(JSON.parse(JSON.stringify(model))).toMatchObject({ id });
  });

  it('has every id once', () => expect(new Set(MODELS.map((m) => m.id)).size).toBe(MODELS.length));

  it('offers a few choices for everything, the best first', () => {
    for (const capability of CAPABILITIES) {
      const list = listModels(everything, capability);
      expect(list.length, capability).toBeGreaterThan(0);
      for (const { id } of VENDORS) expect(list.filter((m) => m.provider === id).length, `${capability} at ${id}`).toBeLessThanOrEqual(4);
      expect(list[0]!.isDefault, capability).toBe(true);
      const lastDefault = list.findLastIndex((m) => m.isDefault);
      expect(list.slice(0, lastDefault + 1).every((m) => m.isDefault), capability).toBe(true);
    }
  });

  it('gives each vendor an address for people, for keys and for reading its bill', () => {
    for (const { id, keyUrl, dashboard, unlocks, env, slots } of VENDORS.filter((v) => v.id !== 'local')) {
      expect(keyUrl, id).toMatch(/^https:\/\//);
      expect(dashboard, id).toBeTruthy();
      expect(unlocks, id).toBeTruthy();
      expect(env.length, id).toBeGreaterThan(0);
      expect(slots, id).toBeGreaterThan(0);
    }
  });

  it('says what can be used right now', () => {
    const list = listModels(only('openai'));
    expect(list.filter((m) => m.available).every((m) => m.provider === 'openai' || m.provider === 'local')).toBe(true);
    expect(list.filter((m) => m.provider === 'openai').every((m) => m.available)).toBe(true);
  });

  it('can name a price for the ordinary settings of every model that has one', () => {
    for (const model of MODELS) {
      const inputs = { references: [], image: { width: 1000, height: 1000 }, video: { width: 1080, height: 1920, duration: 10, fps: 30 }, audio: { duration: 10 } } as unknown as Ask['inputs'];
      const { usd, explain } = quote({ model, prompt: 'x'.repeat(200), params: fitParams(model), inputs, length: 10, vocabulary: [] });
      if (model.free) expect(usd, model.id).toBe(0);
      else if (model.price) expect(usd, model.id).toBeGreaterThan(0);
      else expect(usd, model.id).toBeNull();
      expect(usd ?? 0, model.id).toBeLessThan(10);
      expect(explain, model.id).toMatch(/\.$/);
    }
  });
});

describe('picking a model', () => {
  it('takes what was asked for, then the favourite, then the best that can run', () => {
    expect(pickModel('voiceover', 'local/scratch-voice', 'elevenlabs/eleven_v4', everything).id).toBe('local/scratch-voice');
    expect(pickModel('voiceover', undefined, 'elevenlabs/eleven_v4', everything).id).toBe('elevenlabs/eleven_v4');
    expect(pickModel('voiceover', undefined, 'elevenlabs/eleven_v4', only('google')).id).toBe('google/gemini-3.8-flash-tts');
    expect(pickModel('voiceover', undefined, undefined, everything).id).toBe('elevenlabs/eleven_multilingual_v2');
    expect(pickModel('voiceover', undefined, undefined, only()).id).toBe('local/scratch-voice');
  });

  it('takes one that the length of the recording fits, unless somebody named one', () => {
    const erase = (seconds: number, wanted?: string, favourite?: string) => pickModel('erase-from-video', wanted, favourite, only('fal'), seconds).id;
    expect(erase(4)).toBe('fal/bria-video-eraser');
    expect(erase(12)).toBe('fal/kling-v4-erase');
    expect(erase(4, undefined, 'fal/kling-v4-erase')).toBe('fal/kling-v4-erase');
    expect(erase(12, undefined, 'fal/bria-video-eraser')).toBe('fal/kling-v4-erase');
    expect(erase(12, 'fal/bria-video-eraser')).toBe('fal/bria-video-eraser');
    // Nothing takes it: the one that takes the longest says how long that is.
    expect(erase(90)).toBe('fal/kling-v4-erase');
    expect(pickModel('outpaint-video', undefined, undefined, only('fal'), 25).id).toBe('fal/ltx-2.3-reframe');
  });

  it('does not pick one that only the browser can run', () => {
    expect(pickModel('remove-background', undefined, undefined, only('fal')).id).toBe('fal/bria-cutout');
    // Nothing fits: the first one is returned, and what is missing is said later.
    expect(pickModel('remove-background', undefined, undefined, only()).id).toBe('fal/bria-cutout');
  });

  it('takes one that its service would refuse only when nothing else is left or somebody names it', () => {
    const gone = (...ids: string[]) => (id: string) => (ids.includes(id) ? 'fal.ai no longer offers this model.' : undefined);
    const pick = (wanted?: string, favourite?: string, ...ids: string[]) => pickModel('text-to-video', wanted, favourite, only('fal'), 0, gone(...ids)).id;
    expect(pick()).toBe('fal/kling-v4-text-to-video');
    const next = pick(undefined, undefined, 'fal/kling-v4-text-to-video');
    expect(next).not.toBe('fal/kling-v4-text-to-video');
    expect(pick(undefined, 'fal/kling-v4-text-to-video', 'fal/kling-v4-text-to-video')).toBe(next);
    expect(pick('fal/kling-v4-text-to-video', undefined, 'fal/kling-v4-text-to-video')).toBe('fal/kling-v4-text-to-video');
    expect(pick(undefined, undefined, ...MODELS.map((m) => m.id))).toBe('fal/kling-v4-text-to-video');
    expect(listModels(only('fal'), 'text-to-video', gone(next)).filter((m) => m.trouble).map((m) => m.id)).toEqual([next]);
  });

  it('explains a model that does not fit', () => {
    expect(() => pickModel('music', 'elevenlabs/eleven_v4', undefined, everything)).toThrow('Eleven v4 cannot do this.');
    expect(() => pickModel('music', 'suno/v9', undefined, everything)).toThrow('There is no model called “suno/v9”.');
  });
});

it('finds models that jobs of earlier days may still name', () => expect(findModel('fal/kling-v4-text-to-video')?.name).toBe('Kling 4'));
