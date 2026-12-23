import { makeAsset, type Asset, type Mend, type ModelInfo, type ModelParam } from '@cutroom/core';
import { describe, expect, it } from 'vitest';
import { canMend, handedOn, mendRequest, mendSettings, pace, sharpnessOf, wordsOf } from './mends';

const select = (key: string, ...options: (string | number)[]): ModelParam => ({ key, label: key, type: 'select', default: options[0]!, options: options.map((value) => ({ value, label: String(value) })) });
const model = (optional: ModelInfo['inputs']['optional'], ...params: ModelParam[]): ModelInfo => ({
  id: 'm', provider: 'fal', capability: 'image-to-video', name: 'M', about: '', tier: 'best', needsPrompt: false, inputs: { required: ['image'], optional }, price: null, available: true, params,
});
const SECONDS: ModelParam = { key: 'seconds', label: 'Length', type: 'number', min: 3, max: 30, step: 1, default: 5 };
const mend: Mend = { at: 4, duration: 1.4, first: 3.98, last: 5.4, seconds: 1.47, lead: 0.03 };
const wide = { width: 1920, height: 1080 };

describe('a model for a new shot', () => {
  it('takes an end picture, and the shape of the footage', () => {
    expect(canMend(model([]), wide)).toBe(false);
    expect(canMend(model(['endImage']), { width: 1000, height: 1250 })).toBe(true);
    const shaped = model(['endImage'], select('aspect', '9:16', '16:9'));
    expect(canMend(shaped, wide)).toBe(true);
    expect(canMend(shaped, { width: 1080, height: 1920 })).toBe(true);
    // Somebody cropped a few lines away.
    expect(canMend(shaped, { width: 1920, height: 1072 })).toBe(true);
    expect(canMend(shaped, { width: 1000, height: 1250 })).toBe(false);
  });

  it('is asked for as little as covers the place, as sharp as its surroundings and without sound', () => {
    const kling = model(['endImage'], SECONDS, select('resolution', '720p', '1080p', '4k'));
    expect(mendSettings(kling, wide, mend, 1080)).toEqual({ seconds: 3, resolution: '1080p' });
    expect(mendSettings(kling, wide, { ...mend, seconds: 7.2 }, 720)).toEqual({ seconds: 8, resolution: '720p' });
    expect(mendSettings(kling, wide, mend, 4320)).toMatchObject({ resolution: '4k' });
    const veo = model(['endImage'], select('aspect', '9:16', '16:9'), select('seconds', 4, 6, 8), { key: 'audio', label: 'With sound', type: 'toggle', default: true });
    expect(mendSettings(veo, wide, { ...mend, seconds: 5 }, 1080)).toEqual({ aspect: '16:9', seconds: 6, audio: false });
    expect(mendSettings(veo, wide, { ...mend, seconds: 20 }, 1080)).toMatchObject({ seconds: 8 });
  });

  it('needs no more sharpness than the footage has or the video shows', () => {
    expect(sharpnessOf({ width: 3840, height: 2160 }, { width: 1080, height: 1920 })).toBe(1080);
    expect(sharpnessOf({ width: 640, height: 360 }, wide)).toBe(360);
  });

  it('says when it will play faster or slower than it was made', () => {
    expect(pace({ params: { seconds: 5 } }, mend)).toBe('It is made 5 seconds long and plays faster here, so that it arrives in time.');
    expect(pace({ params: { seconds: 8 } }, { ...mend, seconds: 12.5 })).toBe('It is made 8 seconds long and plays slower here, so that it lasts long enough.');
    // Cut off at the end of the clip, so there is no hurry.
    expect(pace({ params: { seconds: 5 } }, { ...mend, last: null })).toBeNull();
    expect(pace({ params: { seconds: 3 } }, { ...mend, seconds: 3.05 })).toBeNull();
    expect(pace({}, mend)).toBeNull();
  });
});

describe('what is known about the footage', () => {
  const footage = (fields: Partial<Asset> = {}): Asset => makeAsset({ kind: 'video', name: 'talk.mp4', binId: 'bin', ...wide, ...fields });
  const made = (id: string, capability: string, fields: object = {}): Asset => footage({ id, ai: { provider: 'fal', model: 'm', capability, ...fields } });

  it('goes into the request, with pictures that are only taken later', () => {
    expect(mendRequest(footage({ role: 'talking-head' }), mend)).toEqual({ capability: 'image-to-video', name: 'talk, mended', role: 'talking-head', binId: 'bin', later: { inputs: ['image', 'endImage'], ...wide } });
    expect(mendRequest(footage(), { ...mend, last: null })).toMatchObject({ role: 'broll', later: { inputs: ['image'] } });
  });

  it('offers the words that made it, also after it was changed', () => {
    const first = made('a', 'text-to-video', { prompt: 'A hand lifts a pan' });
    const sharper = made('b', 'upscale-video', { sourceAssetIds: ['a'] });
    const changed = made('c', 'edit-video', { prompt: 'Make it night', sourceAssetIds: ['gone', 'still', 'b'] });
    const assets = { a: first, b: sharper, c: changed, still: makeAsset({ id: 'still', kind: 'image', name: 'a.png' }) };
    expect([first, sharper, changed].map((asset) => wordsOf(asset, assets))).toEqual(Array(3).fill('A hand lifts a pan'));
    expect(wordsOf(footage({ description: 'Ana at her desk' }), assets)).toBe('Ana at her desk');
    expect(wordsOf(footage(), assets)).toBe('');
  });

  it('is said about the new shot as well', () => {
    const rights = { source: 'Pexels', limits: 'No resale' };
    expect(handedOn(footage({ rights }))).toEqual({ rights });
    expect(handedOn(footage({ syntheticPerson: true }))).toEqual({ syntheticPerson: true });
    // Somebody real is seen doing what they never did.
    expect(handedOn(footage({ role: 'talking-head' }))).toEqual({ syntheticPerson: true });
    expect(handedOn(footage({ faces: { interval: 1, samples: [[], [{ x: 0, y: 0, width: 0.2, height: 0.2 }]] } as unknown as Asset['faces'] }))).toEqual({ syntheticPerson: true });
    expect(handedOn(footage({ faces: { interval: 1, samples: [[]] } as unknown as Asset['faces'] }))).toEqual({});
  });
});
