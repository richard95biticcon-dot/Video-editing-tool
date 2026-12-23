import { describe, expect, it } from 'vitest';
import { Editor } from './commands/testing';
import { makeAsset, makeClip } from './defaults';
import { goWithIt, wayOfWhatMoves } from './moving';
import type { Asset, Clip } from './types';

const UPRIGHT = { width: 1080, height: 1920, fps: 30 };
const WIDE = { width: 1920, height: 1080, fps: 30 };
/** A film in which something is seen at these places, one for every quarter of a second. */
const film = (along: (number | null)[], size: Partial<Asset> = { width: 1920, height: 1080 }): Asset =>
  makeAsset({ id: 'film', kind: 'video', name: 'film.mp4', duration: along.length / 4, fps: 30, ...size, worth: { step: 0.25, scores: along.map(() => 50), along } });
const all = (asset: Asset, fields: Partial<Clip> = {}): Clip => makeClip('video', { id: 'clp', assetId: 'film', start: 0, duration: Math.round(asset.duration * 30), ...fields });
const repeat = <T>(count: number, value: (i: number) => T): T[] => Array.from({ length: count }, (_, i) => value(i));

describe('what moves in a film', () => {
  it('is in the middle of the frame, which stands still while it stays about there', () => {
    const asset = film(repeat(16, (i) => 30 + (i % 3)));
    const way = wayOfWhatMoves(all(asset), asset, UPRIGHT)!;
    expect(way.axis).toBe('x');
    expect(way.from).toBe(way.to);
    // Seen at 31 %, in a picture 3.16 times as wide as the frame.
    expect(way.from).toBeCloseTo(0.6, 1);
  });

  it('is followed in one straight move when it goes far, and never past the edge of the picture', () => {
    const asset = film(repeat(16, (i) => 10 + i * 5));
    const clip = all(asset);
    const way = wayOfWhatMoves(clip, asset, UPRIGHT)!;
    expect([way.from, way.to].map(Math.sign)).toEqual([1, -1]);
    expect(way.from).toBeLessThanOrEqual((1920 / 1080 / (1080 / 1920) - 1) / 2 + 1e-4);
    goWithIt(clip, way);
    expect(clip.keyframes['transform.x']).toEqual([{ t: 0, v: way.from, ease: 'linear' }, { t: 119, v: way.to, ease: 'linear' }]);
    expect(clip.transform).toMatchObject({ x: way.from, y: 0 });
    // Backwards, the frame goes the other way.
    expect(wayOfWhatMoves(all(asset, { reversed: true }), asset, UPRIGHT)).toMatchObject({ from: expect.closeTo(way.to, 1), to: expect.closeTo(way.from, 1) });
  });

  it('is looked for in the seconds that a clip shows, however fast it plays', () => {
    const asset = film([...repeat(8, () => 20), ...repeat(8, () => 80)]);
    const side = (fields: Partial<Clip>) => Math.sign(wayOfWhatMoves(all(asset, fields), asset, UPRIGHT)!.from);
    expect([side({ sourceIn: 0, duration: 45 }), side({ sourceIn: 2.5, duration: 45 }), side({ sourceIn: 2.5, duration: 90, speed: 0.5 })]).toEqual([1, -1, -1]);
  });

  it('counts when it was missed a few times, or taken for something else', () => {
    const asset = film(repeat(16, (i) => (i % 5 === 1 ? null : i % 7 === 3 ? 90 : 25)));
    expect(wayOfWhatMoves(all(asset), asset, UPRIGHT)!.from).toBeCloseTo(0.79, 1);
  });

  it('is where it was a moment before when it stands still in the clip, but not across a cut in the film', () => {
    const asset = film([...repeat(12, () => 20), ...repeat(8, () => null)]);
    const resting = all(asset, { sourceIn: 3.25, duration: 45 });
    expect(wayOfWhatMoves(resting, asset, UPRIGHT)!.from).toBeCloseTo(0.95, 1);
    expect(wayOfWhatMoves(resting, { ...asset, scenes: [3.1] }, UPRIGHT)).toBeNull();
  });

  it('does not count when it is hardly seen, or now here and now there, or when all of the picture is in the frame', () => {
    const odd = film(repeat(16, (i) => (i % 3 ? null : 20)));
    const jumping = film(repeat(16, (i) => (i % 2 ? 15 : 85)));
    const still = film(repeat(16, () => null));
    expect([odd, jumping, still].map((asset) => wayOfWhatMoves(all(asset), asset, UPRIGHT))).toEqual([null, null, null]);
    const plain = film(repeat(16, () => 20));
    expect(wayOfWhatMoves(all(plain), plain, WIDE)).toBeNull();
    expect(wayOfWhatMoves(all(plain), { ...plain, worth: { step: 0.25, scores: [50] } }, UPRIGHT)).toBeNull();
  });

  it('is kept in a wide frame by moving an upright film up', () => {
    const asset = film(repeat(16, () => 75), { width: 1080, height: 1920 });
    expect(wayOfWhatMoves(all(asset), asset, WIDE)).toMatchObject({ axis: 'y', from: expect.closeTo(-0.79, 1) });
  });
});

describe('a shot', () => {
  const editor = (asset: Asset): Editor => {
    const e = new Editor();
    e.project = { ...e.project, assets: { ...e.project.assets, film: asset } };
    return e;
  };
  const faces = { interval: 0.25, samples: repeat(16, () => []) };

  it('goes with what moves where nobody is seen, and with people where they are', () => {
    const asset = film(repeat(16, () => 20));
    const e = editor({ ...asset, faces });
    e.run('add_clip', { assetId: 'film', at: 0, fit: 'cover' });
    e.run('auto_reframe', {});
    expect(e.track('main').clips[0]!.transform.x).toBeCloseTo(0.95, 1);
    const f = editor({ ...asset, faces: { ...faces, samples: repeat(16, () => [{ x: 0.7, y: 0.4, w: 0.1, h: 0.17 }]) } });
    f.run('add_clip', { assetId: 'film', at: 0, fit: 'cover' });
    f.run('auto_reframe', {});
    expect(f.track('main').clips[0]!.transform.x).toBeCloseTo(-0.63, 1);
    expect([e.lastNotes, f.lastNotes]).toEqual([[], []]);
  });

  it('shows its middle where there is neither, and says so', () => {
    const e = editor({ ...film(repeat(16, () => null)), faces });
    const { clipId } = e.run<{ clipId: string }>('add_clip', { assetId: 'film', at: 0, fit: 'cover' });
    e.run('auto_reframe', {});
    expect(e.track('main').clips[0]!.transform.x).toBe(0);
    expect(e.lastNotes).toEqual(['"film.mp4" shows its middle, because no face is seen in it and nothing stands out by moving. Select it and drag the picture to choose another part.']);
    e.run('auto_reframe', {}, { actor: 'ai' });
    expect(e.lastNotes[0]).toContain(`${clipId} shows its middle`);
  });

  it('that is made for a frame of another shape keeps in sight what moves', () => {
    const e = editor(film(repeat(16, () => 75), { width: 1080, height: 1920 }));
    e.run('add_clip', { assetId: 'film', at: 0, fit: 'cover' });
    e.run('duplicate_sequence', { aspect: '16:9' });
    expect(e.track('main').clips[0]!.transform.y).toBeCloseTo(-0.79, 1);
  });
});
