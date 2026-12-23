import { exactFps, makeAsset, makeClip, type Asset, type Clip } from '@cutroom/core';
import { describe, expect, it } from 'vitest';
import { covers, cut, newIn, partsOf, rateFor, requestFor, routeTo, shownOf, sizeFor, stutters, versionOf, whyNot, wishOf, type Repairs, type Version } from './plan';

const film = makeAsset({ id: 'film', kind: 'video', name: 'Interview.mov', duration: 60, width: 1920, height: 1080, fps: 30, role: 'talking-head', binId: 'bin', tags: ['day one'] });
const made = (id: string, from: string, model: string, params: object = {}, fields: Partial<Asset> = {}): Asset =>
  makeAsset({ ...film, id, name: id, ai: { provider: 'local', model: `local/${model}`, capability: 'repair-video', params: { ...params }, sourceAssetIds: [from] }, ...fields });
const files = (...list: Asset[]): Record<string, Asset> => Object.fromEntries([film, ...list].map((a) => [a.id, a]));
/** A clip of these seconds of a file at 30 pictures a second. */
const clip = (from: number, to: number, fields: Partial<Clip> = {}): Clip => makeClip('video', { id: `${from}`, start: 0, duration: Math.round(((to - from) * 30) / (fields.speed ?? 1)), assetId: 'film', sourceIn: from, ...fields });
const plain: Version = { file: film, root: film, at: 0, done: {} };

describe('what was done to a file', () => {
  const light = made('light', 'film', 'steady-light', { from: 10, to: 40 }, { duration: 30 });
  const clean = made('clean', 'light', 'less-noise', { from: 5, to: 15, strength: 'strong' }, { duration: 10 });
  const slow = made('slow', 'clean', 'smooth-motion', { from: 0, to: 0, factor: 4, way: 'blend' }, { duration: 10, fps: 120 });

  it('is found step by step, with the second of the footage at which it begins', () => {
    expect(versionOf(slow, files(light, clean, slow))).toMatchObject({ root: { id: 'film' }, at: 15, done: { light: true, noise: 'strong', smooth: 'blend' } });
    expect(versionOf(film, files())).toEqual(plain);
  });
  it('begins anew where the file before is gone, or where something else was made of it', () => {
    expect(versionOf(slow, { slow })).toMatchObject({ root: { id: 'slow' }, at: 0, done: {} });
    const restyled = makeAsset({ ...film, id: 'restyled', ai: { provider: 'fal', model: 'fal/restyle', capability: 'edit-video', sourceAssetIds: ['clean'] } });
    expect(versionOf(restyled, files(light, clean, restyled))).toMatchObject({ root: { id: 'restyled' }, done: {} });
  });
});

describe('a wish', () => {
  it('changes what it names and keeps the rest', () => {
    expect(wishOf({ noise: 'light', light: true }, { noise: 'strong' })).toEqual({ light: true, noise: 'strong' });
    expect(wishOf({ noise: 'light', light: true }, { noise: null })).toEqual({ light: true });
    expect(wishOf({}, { smooth: 'follow', noise: null })).toEqual({ smooth: 'follow' });
  });
  it('is known by what is new in it', () => {
    expect(newIn({}, { light: true, noise: 'light' })).toBe('light');
    expect(newIn({ light: true }, { light: true, noise: 'light' })).toBe('noise');
    expect(newIn({ noise: 'light' }, {})).toBeUndefined();
    // Slowed down further, so there have to be more pictures in between.
    expect(newIn({ noise: 'light', smooth: 'follow' }, { noise: 'light', smooth: 'follow' })).toBe('smooth');
  });
});

describe('the parts that are repaired', () => {
  const parts = (...clips: Clip[]) => partsOf(clips.map((c) => ({ clip: c, version: plain })), film, 30);

  it('have room for moving the edges of the clips, inside the file', () => {
    expect(parts(clip(10, 12), clip(0.5, 3))).toEqual([
      { clipIds: ['0.5'], shown: { start: 0.5, end: 3 }, made: { start: 0, end: 4 }, rate: 0 }, { clipIds: ['10'], shown: { start: 10, end: 12 }, made: { start: 9, end: 13 }, rate: 0 },
    ]);
  });
  it('are one where they would touch', () => {
    expect(parts(clip(10, 12), clip(13, 20), clip(11, 11.5))).toMatchObject([{ clipIds: ['10', '11', '13'], shown: { start: 10, end: 20 }, made: { start: 9, end: 21 } }]);
  });
  it('are the whole file when that is hardly more', () => {
    expect(parts(clip(2, 30), clip(34, 56))).toMatchObject([{ clipIds: ['2', '34'], made: { start: 0, end: 60 } }]);
  });
  it('are told in seconds of the footage, whatever version the clips show', () => {
    const version: Version = { file: { ...film, id: 'part', duration: 20 }, root: film, at: 30, done: { light: true } };
    expect(shownOf(clip(2, 5), version, 30)).toEqual({ start: 32, end: 35 });
    expect(partsOf([{ clip: clip(2, 5), version }], film, 30)[0]!.made).toEqual({ start: 31, end: 36 });
  });
});

describe('the way to a version', () => {
  const version = (id: string, at: number, duration: number, done: Repairs, fps = 30): Version => ({ file: { ...film, id, duration, fps }, root: film, at, done });
  const part = { shown: { start: 20, end: 25 }, rate: 0 };
  const to = (wish: Repairs, versions: Version[] = [], where = part) => {
    const { from, steps } = routeTo([plain, ...versions], wish, where);
    return [from.file.id, ...steps];
  };

  it('evens out the light first and works out pictures in between last', () => {
    expect(to({ smooth: 'follow', noise: 'normal', light: true })).toEqual(['film', 'light', 'noise', 'smooth']);
  });
  it('goes on from what is there, as long as it holds these seconds and nothing that was not asked for', () => {
    expect(to({ light: true, noise: 'light' }, [version('light', 10, 20, { light: true })])).toEqual(['light', 'noise']);
    expect(to({ light: true, noise: 'light' }, [version('light', 10, 12, { light: true })])).toEqual(['film', 'light', 'noise']);
    expect(to({ noise: 'light' }, [version('light', 10, 20, { light: true })])).toEqual(['film', 'noise']);
    expect(to({ noise: 'light' }, [version('strong', 0, 60, { noise: 'strong' })])).toEqual(['film', 'noise']);
  });
  it('has no steps when it was made before, or nothing is left to do', () => {
    expect(to({ noise: 'light' }, [version('short', 18, 9, { noise: 'light' }), version('long', 0, 60, { noise: 'light' })])).toEqual(['long']);
    expect(to({}, [version('light', 0, 60, { light: true })])).toEqual(['film']);
  });
  it('adds nothing to pictures in between, and makes more of them from the filmed ones', () => {
    const slow = version('slow', 18, 9, { smooth: 'follow' }, 60);
    const [half, quarter] = [{ ...part, rate: 60 }, { ...part, rate: 120 }];
    expect(to({ smooth: 'follow' }, [slow], half)).toEqual(['slow']);
    expect(to({ smooth: 'follow' }, [slow], quarter)).toEqual(['film', 'smooth']);
    expect(to({ smooth: 'follow', noise: 'light' }, [slow], half)).toEqual(['film', 'noise', 'smooth']);
    // Eight for each filmed one is the most there can be, however slow it is.
    expect(to({ smooth: 'follow' }, [version('most', 18, 9, { smooth: 'follow' }, 240)], { ...part, rate: 900 })).toEqual(['most']);
  });
});

describe('slow motion', () => {
  it('needs more pictures the slower it is, at the slowest place of a ramp', () => {
    expect(rateFor(clip(0, 5, { speed: 0.25 }), 30)).toBe(120);
    expect(rateFor(clip(0, 5), 30)).toBe(0);
    expect(rateFor({ speed: 1, ramp: [{ t: 0, speed: 2 }, { t: 30, speed: 0.5 }] }, 30)).toBe(60);
    // It stands still on purpose.
    expect(rateFor({ speed: 0 }, 30)).toBe(0);
  });
  it('stutters only when the footage has too few pictures for it', () => {
    expect(stutters({ speed: 0.5 }, { fps: 30 }, 30)).toBe(true);
    expect(stutters({ speed: 0.5 }, { fps: 60 }, 30)).toBe(false);
    expect(stutters({ speed: 0.9 }, { fps: 30 }, 30)).toBe(false);
    expect(stutters({ speed: 1 }, { fps: 24 }, 30)).toBe(false);
  });
  it('asks for as many pictures as it takes, two to eight for each', () => {
    const factor = (speed: number) => requestFor('smooth', plain, { smooth: 'follow' }, { made: { start: 0, end: 5 }, rate: rateFor({ speed }, 30) }, 'full').params!.factor;
    expect([0.5, 0.4, 0.25, 0.1, 0.8].map(factor)).toEqual([2, 3, 4, 8, 2]);
  });
});

describe('what the server is asked for', () => {
  it('is one repair of a stretch, with a name that says what was done', () => {
    const light: Version = { file: { ...film, id: 'light', duration: 30 }, root: film, at: 10, done: { light: true } };
    expect(requestFor('noise', light, { light: true, noise: 'strong', smooth: 'follow' }, { made: { start: 12, end: 20 }, rate: 60 }, '1080p')).toEqual({
      capability: 'repair-video', modelId: 'local/less-noise', name: 'Interview, steady light, less noise', role: 'talking-head', binId: 'bin', tags: ['day one'], inputs: { video: 'light' }, params: { from: 2, to: 10, strength: 'strong', size: '1080p' },
    });
    expect(requestFor('light', plain, { light: true }, { made: { start: 0, end: 60 }, rate: 0 }, 'full').params).toEqual({ size: 'full' });
  });

  it('begins with a certain picture, whatever a file counts', () => {
    for (const rate of [23.976, 24, 25, 29.97, 30, 50, 59.94, 60, 120]) {
      const fps = exactFps(rate);
      for (let start = 1; start < 400; start += 7.77) {
        const { from } = cut({ at: 0, file: { ...film, duration: 500, fps } }, { start, end: 450 });
        // The server cuts off after the thousandths and takes the first picture that begins there or later.
        const first = Math.ceil((Math.floor(from! * 1000) / 1000) * fps - 1e-6);
        expect(first).toBe(Math.floor(start * fps + 1e-6));
        expect(first / fps - from!).toBeLessThan(0.0011);
      }
    }
  });

  it('is no larger than what can be seen', () => {
    const big = { ...film, width: 3840, height: 2160 };
    const canvas = { width: 1920, height: 1080 };
    expect(sizeFor([clip(0, 5)], big, canvas)).toBe('1080p');
    expect(sizeFor([clip(0, 5), clip(5, 9, { transform: { ...clip(0, 1).transform, scale: 1.5 } })], big, canvas)).toBe('full');
    expect(sizeFor([clip(0, 5, { keyframes: { 'transform.scale': [{ t: 0, v: 1, ease: 'linear' }, { t: 30, v: 1.3, ease: 'linear' }] } })], big, canvas)).toBe('full');
    // An upright frame shows a third of a wide picture, so all of its pixels count.
    expect(sizeFor([clip(0, 5)], big, { width: 1080, height: 1920 })).toBe('full');
    expect(sizeFor([clip(0, 5)], film, { width: 1080, height: 1920 })).toBe('full');
  });
});

it('covers a clip up to a picture', () => {
  const half = { at: 10, file: { ...film, duration: 5 } };
  expect([[10, 15], [9.97, 15.03], [9.5, 12], [12, 16]].map(([start, end]) => covers(half, { start: start!, end: end! }))).toEqual([true, true, false, false]);
});

it('leaves out what is not footage', () => {
  expect(whyNot(film)).toBeNull();
  expect(whyNot({ ...film, status: 'processing' })).toContain('not ready');
  expect(whyNot({ ...film, hasAlpha: true })).toContain('cut out');
  expect(whyNot({ ...film, loops: true })).toContain('round');
});
