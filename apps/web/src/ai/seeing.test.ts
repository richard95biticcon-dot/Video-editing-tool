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
/** What the worker answers: where it was seen, and what went wrong on the way. */
const seen = (runs: Sighting[][], more: object = {}) => ({ runs, lost: [], unsure: [], ...more });
const looked = vi.hoisted(() => ({ mark: undefined as unknown, stretch: undefined as unknown, ways: undefined as unknown, answer: undefined as unknown }));
vi.mock('../local', () => ({
  followThing: (_: Asset, mark: Sighting, stretch: Range, ways: object) => {
    Object.assign(looked, { mark, stretch, ways });
    return Promise.resolve(looked.answer);
  },
  followFaces() {}, measureShake() {}, findFaces() {},
}));

const { useProjectStore, getSequence, run } = await import('../state/project');
const { follow, followRest, lastSeen, lostWords } = await import('./seeing');
const { findClip, hiddenBetween } = await import('@cutroom/core');

const clip = (id: string) => findClip(getSequence(), id)!.clip;
/** The middle of what was filmed, on the frame, when all of it is shown: 1280 by 720 in 1920 by 1080. */
const boxAt = (t: number) => ({ cx: truth(t).x * 1920, cy: truth(t).y * 1080, width: 192, height: 216, rotation: 0 });
let shot = '';

beforeEach(() => {
  const asset = makeAsset({ id: 'ast_film', kind: 'video', name: 'street.mp4', duration: 10, width: 1280, height: 720, fps: 30 });
  useProjectStore.setState({ status: 'ready', project: makeProject('Launch', 'edit', { assets: { ast_film: asset } }), history: emptyHistory(), transcripts: {}, selection: [], focus: null });
  run('set_sequence', { width: 1920, height: 1080, fps: 30 }, { strict: true });
  shot = run('add_clip', { assetId: 'ast_film', at: 2, from: 0, to: 3 }, { strict: true })!.output.clipId;
  looked.answer = seen([film(0, 3)]);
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

  it('looks at the film only while the sticker is on screen, and at the moment it was marked', async () => {
    const sticker = run('add_text', { text: 'Here', at: 3, duration: 1, in: null, out: null }, { strict: true })!.output as { clipId: string };
    const pin = { for: 'pin' as const, clipIds: [sticker.clipId], size: false, turn: false };
    looked.answer = seen([film(1, 2)]);
    expect(await follow({ clipId: shot, frame: 100, box: boxAt(1.5) }, pin)).toMatchObject({ from: 3, to: 4 });
    expect(looked.stretch).toEqual({ start: expect.closeTo(1, 9), end: expect.closeTo(2, 9) });
    looked.answer = seen([film(0.5, 2)]);
    expect(await follow({ clipId: shot, frame: 75, box: boxAt(0.5) }, pin)).toMatchObject({ from: 3, to: 4 });
    expect(looked.stretch).toEqual({ start: expect.closeTo(0.5, 9), end: expect.closeTo(2, 9) });
    // Backwards, the same second of the timeline lies elsewhere in the film.
    run('set_speed', { clipId: shot, reversed: true }, { strict: true });
    await follow({ clipId: shot, frame: 100, box: boxAt(1.5) }, pin);
    expect(looked.stretch).toEqual({ start: expect.closeTo(1, 9), end: expect.closeTo(2, 9) });
  });

  it('turns the ways round in a clip that runs backwards, and says on the timeline where it was lost', async () => {
    run('set_speed', { clipId: shot, reversed: true }, { strict: true });
    looked.answer = seen([film(1, 3)], { lost: [{ t: 1, why: 'covered' }] });
    const done = await follow({ clipId: shot, frame: 60, box: boxAt(2.96) }, { for: 'hide' }, { back: false, on: true });
    expect(looked.ways).toEqual({ back: true, on: false });
    // The clip begins with second 3 of the film. Second 1 comes 2 seconds later.
    expect(done!.lost).toEqual([{ at: expect.closeTo(4, 5), why: 'covered', before: false }]);
    expect(lostWords(done!)).toBe('From 0:04.0: it is covered or looks too different.');
  });

  it('hides nothing while the thing is covered, and goes on when it comes back', async () => {
    looked.answer = seen([film(0, 1), film(2, 3)], { lost: [{ t: 1, why: 'covered', back: 2 }] });
    const done = (await follow({ clipId: shot, frame: 75, box: boxAt(0.5) }, { for: 'hide' }))!;
    expect(lostWords(done)).toBe('From 0:03.0 to 0:04.0: it is covered or looks too different.');
    const strength = (frame: number) => clipAtFrame(clip(shot), frame).effects.find((e) => e.id === done.effectId)!.params;
    expect(strength(15)).not.toEqual(strength(45));
    expect(strength(75).strength).toBe(strength(15).strength);
    // It is back, so nobody has to look at anything.
    expect(getSequence().markers).toEqual([]);
  });

  it('leaves a note where it may be something else by now, in the same step', async () => {
    looked.answer = seen([film(0, 3)], { unsure: [{ start: 1.5, end: 2.2 }] });
    const steps = () => useProjectStore.getState().history.past.length;
    const before = steps();
    const done = (await follow({ clipId: shot, frame: 75, box: boxAt(0.5) }, { for: 'hide' }))!;
    expect(steps()).toBe(before + 1);
    expect(getSequence().markers).toMatchObject([{ at: 105, kind: 'todo', name: 'Look here: does the blur still fit?' }]);
    expect(lostWords(done)).toBe('At 0:03.5 it no longer looks like what was marked. See whether it still fits there.');
    // Following it once more replaces the note, and does not add another.
    looked.answer = seen([film(0, 3)], { lost: [{ t: 2, why: 'covered' }] });
    await follow({ clipId: shot, frame: 75, box: boxAt(0.5) }, { for: 'hide', effectId: done.effectId! });
    expect(getSequence().markers).toMatchObject([{ at: 120, name: 'Look here: the blur ends, because it was lost.' }]);
  });

  it('offers the box again where the thing was seen last', async () => {
    looked.answer = seen([film(0, 1)], { lost: [{ t: 1, why: 'covered' }] });
    const { effectId } = (await follow({ clipId: shot, frame: 75, box: boxAt(0.5) }, { for: 'hide' }))!;
    const box = lastSeen(shot, effectId!, 140)!;
    const last = boxAt(29 / 30);
    for (const key of ['cx', 'cy', 'width', 'height'] as const) expect(Math.abs(box[key] - last[key])).toBeLessThan(3);
  });

  it('follows the rest of a clip that was made longer at both ends, as one step', async () => {
    run('trim_clip', { clipId: shot, start: 3, end: 4 }, { strict: true });
    looked.answer = seen([film(1, 2)]);
    const { effectId } = (await follow({ clipId: shot, frame: 105, box: boxAt(1.5) }, { for: 'hide' }))!;
    const steps = () => useProjectStore.getState().history.past.length;
    run('trim_clip', { clipId: shot, start: 2, end: 5 }, { strict: true });
    const before = steps();
    looked.answer = seen([film(0, 3)]);
    await followRest(shot, effectId!);
    expect(steps()).toBe(before + 1);
    expect(hiddenBetween(clip(shot), effectId!)).toEqual({ from: 0, to: 90, before: false, after: false });
  });

  it('starts into the new part from where it was last, turned as it was then', async () => {
    const turned = (from: number, to: number) => film(from, to).map((s) => ({ ...s, turn: 10 * s.t }));
    looked.answer = seen([turned(0, 3)]);
    const { effectId } = (await follow({ clipId: shot, frame: 90, box: boxAt(1) }, { for: 'hide' }))!;
    run('trim_clip', { clipId: shot, end: 6 }, { strict: true });
    looked.answer = seen([turned(3, 4)]);
    expect(await followRest(shot, effectId!)).toMatchObject({ from: 5, to: 6 });
    expect(looked.ways).toEqual({ back: false, on: true });
    const mark = looked.mark as Sighting;
    expect(mark.t).toBeCloseTo(3 - 0.5 / 30, 6);
    for (const [key, real] of Object.entries({ ...truth(3 - 1 / 30), turn: 10 * (3 - 1 / 30) })) expect(Math.abs(mark[key as keyof Sighting] - real), key).toBeLessThan(key === 'turn' ? 0.5 : 0.003);
    // Nothing is left to follow.
    looked.mark = undefined;
    expect(await followRest(shot, effectId!)).toBeNull();
    expect(looked.mark).toBeUndefined();
  });

  it('goes on with a correction as a correction', async () => {
    looked.answer = seen([film(0, 3)]);
    const { effectId } = (await follow({ clipId: shot, frame: 90, box: boxAt(1) }, { for: 'correct', exposure: 0.4, outside: true }))!;
    run('trim_clip', { clipId: shot, end: 6 }, { strict: true });
    looked.answer = seen([film(3, 4)]);
    expect(await followRest(shot, effectId!)).toMatchObject({ from: 5, to: 6 });
    expect(clip(shot).effects).toMatchObject([{ id: effectId, type: 'local-color', params: { exposure: 0.4, outside: true } }]);
  });

  it('does not look at sound or at what is gone', async () => {
    await expect(follow({ clipId: 'clp_gone', frame: 0, box: boxAt(0) }, { for: 'hide' })).rejects.toThrow(/no longer on the timeline/);
  });
});
