import { clipAtFrame, emptyHistory, makeAsset, makeProject, type Asset, type Range, type Sighting } from '@cutroom/core';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.hoisted(() => {
  // Just enough of a browser for the parts that listen to the window when they are loaded.
  Object.assign(globalThis, { window: globalThis, addEventListener() {}, document: { hidden: false, addEventListener() {} }, location: { pathname: '/', search: '' }, history: { pushState() {}, replaceState() {} } });
});
vi.mock('../lib/events', () => ({ onServerEvent() {}, tellServer() {}, connect() {} }));
vi.mock('../state/tasks', () => ({ runTask: (_: object, work: (w: object) => unknown) => ({ done: Promise.resolve(work({ progress() {} })) }) }));

/** Somewhere else in every frame of the film, and never at the same speed. */
const truth = (t: number) => ({ x: 0.2 + 0.05 * t * t, y: 0.4 + 0.06 * t, width: 0.1, height: 0.2, turn: 0 });
const film = (from: number, to: number): Sighting[] => Array.from({ length: Math.round((to - from) * 30) }, (_, i) => ({ t: from + i / 30, ...truth(from + i / 30) }));
const looked = vi.hoisted(() => ({ mark: undefined as unknown, stretch: undefined as unknown, ways: undefined as unknown, answer: undefined as unknown }));
vi.mock('../local', () => ({
  followThing: (_: Asset, mark: Sighting, stretch: Range, ways: object) => {
    Object.assign(looked, { mark, stretch, ways });
    return Promise.resolve(looked.answer);
  },
  followFaces() {}, measureShake() {}, findFaces() {},
}));

const { useProjectStore, getSequence, run } = await import('../state/project');
const { follow, lastSeen, lostWords } = await import('./seeing');
const { findClip } = await import('@cutroom/core');

const clip = (id: string) => findClip(getSequence(), id)!.clip;
/** The middle of what was filmed, on the frame, when all of it is shown: 1280 by 720 in 1920 by 1080. */
const boxAt = (t: number) => ({ cx: truth(t).x * 1920, cy: truth(t).y * 1080, width: 192, height: 216, rotation: 0 });
let shot = '';

beforeEach(() => {
  const asset = makeAsset({ id: 'ast_film', kind: 'video', name: 'street.mp4', duration: 10, width: 1280, height: 720, fps: 30 });
  useProjectStore.setState({ status: 'ready', project: makeProject('Launch', 'edit', { assets: { ast_film: asset } }), history: emptyHistory(), transcripts: {}, selection: [], focus: null });
  run('set_sequence', { width: 1920, height: 1080, fps: 30 }, { strict: true });
  shot = run('add_clip', { assetId: 'ast_film', at: 2, from: 0, to: 3 }, { strict: true })!.output.clipId;
  looked.answer = { run: film(0, 3) };
});

describe('following something', () => {
  it('shows the worker what was marked, in the film and not on the timeline', async () => {
    await follow({ clipId: shot, frame: 90, box: boxAt(1) }, { for: 'hide' });
    expect(looked.stretch).toEqual({ start: 0, end: 3 });
    expect((looked.mark as Sighting).t).toBeCloseTo(1 + 0.5 / 30, 6);
    expect((looked.mark as Sighting).x).toBeCloseTo(truth(1).x, 6);
    expect((looked.mark as Sighting).height).toBeCloseTo(0.2, 6);
  });

  it('leaves a sticker exactly where it was at the moment it was marked', async () => {
    const sticker = run('add_text', { text: 'Here', at: 2, duration: 3, x: 0.1, y: -0.2, in: null, out: null }, { strict: true })!.output as { clipId: string };
    const done = await follow({ clipId: shot, frame: 120, box: boxAt(2) }, { for: 'pin', clipIds: [sticker.clipId], size: false, turn: false });
    expect(done).toMatchObject({ clipIds: [sticker.clipId], from: 2, to: 5, lost: [] });
    const { x, y } = clipAtFrame(clip(sticker.clipId), 60).transform;
    // Moving one frame late would be 13 pixels here.
    expect(Math.abs(x - 0.1) * 1920).toBeLessThan(1.5);
    expect(Math.abs(y + 0.2) * 1080).toBeLessThan(1.5);
  });

  it('turns the ways round in a clip that runs backwards, and says on the timeline where it was lost', async () => {
    run('set_speed', { clipId: shot, reversed: true }, { strict: true });
    looked.answer = { run: film(1, 3), before: { t: 1, why: 'covered' } };
    const done = await follow({ clipId: shot, frame: 60, box: boxAt(2.96) }, { for: 'hide' }, { back: false, on: true });
    expect(looked.ways).toEqual({ back: true, on: false });
    // The clip begins with second 3 of the film. Second 1 comes 2 seconds later.
    expect(done!.lost).toEqual([{ at: expect.closeTo(4, 5), why: 'covered', before: false }]);
    expect(lostWords(done!)).toBe('From 0:04.0: it is covered or looks too different.');
  });

  it('offers the box again where the thing was seen last', async () => {
    looked.answer = { run: film(0, 1), after: { t: 1, why: 'covered' } };
    const { effectId } = (await follow({ clipId: shot, frame: 75, box: boxAt(0.5) }, { for: 'hide' }))!;
    const box = lastSeen(shot, effectId!, 140)!;
    const last = boxAt(29 / 30);
    for (const key of ['cx', 'cy', 'width', 'height'] as const) expect(Math.abs(box[key] - last[key])).toBeLessThan(3);
  });

  it('does not look at sound or at what is gone', async () => {
    await expect(follow({ clipId: 'clp_gone', frame: 0, box: boxAt(0) }, { for: 'hide' })).rejects.toThrow(/no longer on the timeline/);
  });
});
