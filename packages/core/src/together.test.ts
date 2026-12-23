import { describe, expect, it } from 'vitest';
import { makeClip } from './defaults';
import { sourceTimeAt } from './timeline';
import { alongside, knownMatch, noteTogether, ranWith, sameMoment } from './together';
import type { Asset, Project } from './types';

const project = (): Pick<Project, 'together' | 'assets'> => ({ assets: Object.fromEntries(['a', 'b', 'c', 'd'].map((id) => [id, { id } as Asset])) });
let count = 0;
const newId = () => `evt_${++count}`;

describe('what ran together', () => {
  it('can be asked from every recording, also over a third one', () => {
    const p = project();
    noteTogether(p, 'a', 'b', { offset: 5, pace: 1.001 }, newId);
    noteTogether(p, 'b', 'c', { offset: -2, pace: 1 }, newId);
    expect(p.together).toHaveLength(1);
    // c began two of b's seconds before b did.
    const [ac, ca] = [knownMatch(p, 'a', 'c')!, knownMatch(p, 'c', 'a')!];
    expect(ac.offset).toBeCloseTo(5 - 2 * 1.001, 9);
    expect(ca.offset).toBeCloseTo(-(5 - 2 * 1.001) / 1.001, 9);
    const of = (id: string) => ranWith(p, 'a').find((r) => r.assetId === id)!;
    expect(sameMoment(of('c'), of('b'), sameMoment(of('b'), of('c'), 12))).toBeCloseTo(12, 9);
    expect(knownMatch(p, 'a', 'd')).toBeNull();
  });

  it('moves the older notes along when two groups become one', () => {
    const p = project();
    noteTogether(p, 'a', 'b', { offset: 3, pace: 1 }, newId);
    noteTogether(p, 'c', 'd', { offset: 7, pace: 1 }, newId);
    noteTogether(p, 'b', 'd', { offset: 1, pace: 1 }, newId);
    expect(p.together).toHaveLength(1);
    expect(knownMatch(p, 'a', 'c')!.offset).toBeCloseTo(3 + 1 - 7, 9);
  });

  it('knows a repaired version by the recording it was made from', () => {
    const p = project();
    const repaired = (id: string, from: string, at: number): void => void (p.assets[id] = { id, ai: { provider: 'local', capability: 'repair-video', sourceAssetIds: [from], params: { from: at } } } as unknown as Asset);
    noteTogether(p, 'a', 'b', { offset: 5, pace: 1.001 }, newId);
    repaired('a2', 'a', 10);
    repaired('c2', 'c', 4);
    // Second 0 of c2 is second 6 of a2, so second 4 of c is second 16 of a.
    noteTogether(p, 'a2', 'c2', { offset: 6, pace: 1 }, newId);
    noteTogether(p, 'c', 'c2', { offset: 4, pace: 1 }, newId);
    expect(p.together).toHaveLength(1);
    expect(knownMatch(p, 'a', 'c')!.offset).toBeCloseTo(12, 9);
    expect(knownMatch(p, 'a2', 'c')!.offset).toBeCloseTo(2, 9);
    expect(knownMatch(p, 'c2', 'b')!.offset).toBeCloseTo(-11, 9);
    // The version alone still stands for the recording when that is gone.
    delete p.assets['a'];
    expect(ranWith(p, 'a2').map((r) => r.assetId)).toEqual(['a2', 'b', 'c']);
  });

  it('forgets a recording that left the library', () => {
    const p = project();
    noteTogether(p, 'a', 'b', { offset: 3, pace: 1 }, newId);
    delete p.assets['b'];
    expect(ranWith(p, 'a').map((r) => r.assetId)).toEqual(['a']);
  });
});

describe('alongside', () => {
  const clip = (fields: object) => makeClip('video', { id: 'clip', assetId: 'a', start: 100, duration: 300, sourceIn: 20, ...fields });
  const like = makeClip('audio', { id: 'sound', assetId: 'b', start: 0, duration: 1 });

  it('takes over speed, direction and speed ramps', () => {
    for (const fields of [{ speed: 2 }, { reversed: true }, { ramp: [{ t: 0, speed: 0.5 }, { t: 5, speed: 2 }] }]) {
      const under = clip(fields);
      const sound = alongside(under, like, { offset: 4.5, pace: 1 }, 1000, 30)!;
      for (const t of [0, 77, 299]) expect(sourceTimeAt(sound, t, 30) + 4.5).toBeCloseTo(sourceTimeAt(under, t, 30), 4);
    }
  });

  it('is never more than a few milliseconds off, whatever the clocks do', () => {
    for (const pace of [1, 1.00001, 0.9995, 1.0004]) {
      const under = clip({ duration: 30 * 600, sourceIn: 3000 });
      const sound = alongside(under, like, { offset: 11, pace }, 10_000, 30)!;
      for (const t of [0, 9000, 17_999]) expect(Math.abs(11 + pace * sourceTimeAt(sound, t, 30) - sourceTimeAt(under, t, 30))).toBeLessThan(0.0051);
    }
  });

  it('does not lose a frame to a clock that is a little off', () => {
    const sound = alongside(clip({ sourceIn: 11 }), like, { offset: 11, pace: 1.0001 }, 10_000, 30)!;
    expect([sound.start, sound.duration, sound.sourceIn]).toEqual([100, 300, 0]);
  });

  it('ends where the file does', () => {
    const sound = alongside(clip({}), like, { offset: 22, pace: 1 }, 5, 30)!;
    // The clip shows 20 to 30, the other one ran from 22 to 27.
    expect([sound.start, sound.duration, sound.sourceIn]).toEqual([160, 150, 0]);
    expect(alongside(clip({}), like, { offset: 40, pace: 1 }, 5, 30)).toBeNull();
  });
});
