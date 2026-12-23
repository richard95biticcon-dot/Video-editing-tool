import { describe, expect, it } from 'vitest';
import { describeClip } from '../describe';
import { clipAtFrame, makeLayer } from '../evaluate';
import { hiddenBetween, isFollowed, keysFor, sightingAt, spotPaths, type Sighting } from '../follow';
import { sampleKeyframes } from '../ease';
import { croppedBox, clipSize, layerBox } from '../layout';
import { applyMap, pictureOnCanvas, spotOnCanvas, type Spot } from '../picture';
import { readProperty } from '../properties';
import { packShake } from '../steady';
import { sourceTimeAt } from '../timeline';
import type { Clip } from '../types';
import { clone } from '../util';
import { Editor } from './testing';

const FPS = 30;
/** Something that wanders through the picture, grows and turns. */
const truth = (t: number): Spot => ({ x: 0.5 + 0.2 * Math.sin(t * 1.3), y: 0.45 + 0.1 * Math.cos(t * 0.9), width: 0.1 + 0.02 * t, height: 0.15 + 0.03 * t, turn: 8 * t });
const film = (from: number, to: number, at = truth): Sighting[] => Array.from({ length: Math.round((to - from) * FPS) }, (_, i) => ({ t: from + i / FPS, ...at(from + i / FPS) }));

/** 4 seconds of the wide file, from second 2 of it on. The frame is 9:16. */
function start(input: object = {}): { ed: Editor; id: string } {
  const ed = new Editor();
  const { clipId } = ed.run('add_clip', { assetId: 'ast_wide', from: 2, to: 6, ...input });
  return { ed, id: clipId };
}
const shownTime = (clip: Clip, frame: number): number => Math.floor(sourceTimeAt(clip, frame, FPS) * FPS + 1e-6) / FPS;
const spotAt = (clip: Clip, id: string, frame: number): number[] => {
  const { params } = clipAtFrame(clip, frame).effects.find((e) => e.id === id)!;
  return ['x', 'y', 'width', 'height', 'turn'].map((key) => Number(params[key]));
};
/** The largest distance between the blur and the thing from a second of the film on, in fractions of the picture. */
function worst(clip: Clip, id: string, from = 0): number {
  let most = 0;
  for (let f = 0; f < clip.duration; f++) {
    if (shownTime(clip, f) < from) continue;
    const [x, y] = spotAt(clip, id, f) as [number, number];
    const real = truth(shownTime(clip, f));
    most = Math.max(most, Math.abs(x - real.x), Math.abs(y - real.y));
  }
  return most;
}

describe('points in time', () => {
  it('needs two for a straight line, and stays within the tolerance on a curve', () => {
    const line = Array.from({ length: 100 }, (_, i) => [i / 100, 0.5]);
    const { keys } = keysFor(line, [0.001, 0.001]);
    expect(keys[0]).toHaveLength(2);
    expect(keys[1]).toHaveLength(0);
    const curve = Array.from({ length: 100 }, (_, i) => [Math.sin(i / 30), Math.cos(i / 20)]);
    const bent = keysFor(curve, [0.01, 0.01]).keys;
    expect(bent[0]!.length).toBeLessThan(25);
    expect(bent[0]!.map((k) => k.t)).toEqual(bent[1]!.map((k) => k.t));
    curve.forEach((values, f) => values.forEach((v, c) => expect(Math.abs(sampleKeyframes(bent[c], f, 0) - v)).toBeLessThan(0.0101)));
  });

  it('hides exactly the frames in which nothing was seen', () => {
    const moments = Array.from({ length: 50 }, (_, i) => (i >= 10 && i < 20) || (i >= 30 && i < 45) ? [i / 50, 0.2] : null);
    const { keys } = keysFor(moments, [0.001, 0.001], new Set([1]));
    moments.forEach((m, f) => expect(sampleKeyframes(keys[1], f, 9) > 0, `frame ${f}`).toBe(m !== null));
    // The place does not wander off while it is hidden.
    expect(sampleKeyframes(keys[0], 25, 9)).toBeCloseTo(19 / 50, 6);
  });

  it('shows a frame until the next one, and goes between samples that lie further apart', () => {
    const run = [0, 0.04, 0.08].map((t) => ({ t, x: t * 10, y: 0, width: 1, height: 1, turn: 0 }));
    expect(sightingAt([run], 0.06)?.x).toBeCloseTo(0.4, 6);
    expect(sightingAt([run], 0.11)?.x).toBeCloseTo(0.8, 6);
    expect(sightingAt([run], 0.13)).toBeNull();
    const samples = [0, 0.2].map((t) => ({ t, x: t * 10, y: 0, width: 1, height: 1, turn: 0 }));
    expect(sightingAt([samples], 0.05)?.x).toBeCloseTo(0.5, 6);
  });
});

describe('hiding something that moves', () => {
  it('stays on it, with points that a person can still handle', () => {
    const { ed, id } = start();
    const made = ed.run<{ effectId: string; from: number; to: number; points: number }>('hide_spot', { clipId: id, runs: [film(0, 8)], grow: 1 });
    expect(made).toMatchObject({ from: 0, to: 4 });
    expect(made.points).toBeLessThan(30);
    expect(worst(ed.clip(id), made.effectId)).toBeLessThan(0.0015);
    expect(ed.clip(id).keyframes[`effects.${made.effectId}.x`]!.map((k) => k.t)).toEqual(ed.clip(id).keyframes[`effects.${made.effectId}.width`]!.map((k) => k.t));
  });

  it('stays on it when the clip is trimmed, split, slipped, sped up, ramped and reversed', () => {
    const { ed, id } = start();
    const { effectId } = ed.run<{ effectId: string }>('hide_spot', { clipId: id, runs: [film(0, 12)], grow: 1 });
    ed.run('set_speed', { clipId: id, speed: 2 });
    expect(worst(ed.clip(id), effectId), 'faster').toBeLessThan(0.004);
    // What was left out at twice the speed comes back on a line between its neighbours. Only the very first frame has none.
    ed.run('set_speed', { clipId: id, speed: 0.5 });
    expect(worst(ed.clip(id), effectId, 2.03), 'slower').toBeLessThan(0.003);
    ed.run('set_speed', { clipId: id, speed: 1, reversed: true });
    expect(worst(ed.clip(id), effectId, 2.03), 'reversed').toBeLessThan(0.004);
    ed.run('set_speed', { clipId: id, reversed: false, ramp: 'hero' });
    expect(worst(ed.clip(id), effectId), 'ramped').toBeLessThan(0.005);
  });

  it('keeps to the film when another part of it is shown', () => {
    const { ed, id } = start();
    const { effectId } = ed.run<{ effectId: string }>('hide_spot', { clipId: id, runs: [film(2, 6)], grow: 1 });
    ed.run('slip_clip', { clipId: id, by: 0.5 });
    const clip = ed.clip(id);
    for (let f = 0; f < 100; f++) expect(Math.abs(spotAt(clip, effectId, f)[0]! - truth(shownTime(clip, f)).x)).toBeLessThan(0.003);
  });

  it('knows its whole path again after the film was moved away under the clip and back', () => {
    const { ed, id } = start();
    const { effectId } = ed.run<{ effectId: string }>('hide_spot', { clipId: id, runs: [film(2, 6)], grow: 1 });
    const before = clone(ed.clip(id).keyframes);
    for (const by of [1, -2, 1]) ed.run('slip_clip', { clipId: id, by });
    expect(ed.clip(id).keyframes).toEqual(before);
    // At this speed a slip is no whole number of frames, so the points have to be worked out again every time.
    ed.run('set_speed', { clipId: id, speed: 1.7, reversed: true });
    for (const by of [0.4, 1.3, -0.5]) ed.run('slip_clip', { clipId: id, by });
    expect(hiddenBetween(ed.clip(id), effectId)).toMatchObject({ before: true });
    for (const by of [-1, -0.7, 0.5]) ed.run('slip_clip', { clipId: id, by });
    expect(hiddenBetween(ed.clip(id), effectId)).toMatchObject({ before: false, after: false });
    expect(worst(ed.clip(id), effectId)).toBeLessThan(0.01);
  });

  it('says where nobody looked when the clip is made longer', () => {
    const { ed, id } = start({ at: 3 });
    const { effectId } = ed.run<{ effectId: string }>('hide_spot', { clipId: id, runs: [film(0, 12)], grow: 1 });
    const now = () => hiddenBetween(ed.clip(id), effectId);
    const known = { before: false, after: false };
    expect(now()).toEqual({ from: 0, to: 120, ...known });
    ed.run('trim_clip', { clipId: id, start: 4, end: 5 });
    expect(now()).toEqual({ from: 0, to: 30, ...known });
    ed.run('trim_clip', { clipId: id, start: 1, end: 8 });
    expect(now()).toEqual({ from: 60, to: 180, before: true, after: true });
    // Going on at the end leaves nothing standing where it was before, and says nothing about the start.
    ed.run('hide_spot', { clipId: id, runs: [film(6, 6.5)], effectId, grow: 1 });
    expect(now()).toEqual({ from: 60, to: 195, before: true, after: false });
    ed.run('hide_spot', { clipId: id, runs: [film(0, 2)], effectId, grow: 1 });
    expect(now()).toEqual({ from: 0, to: 195, ...known });
    const clip = ed.clip(id);
    for (let f = 0; f < 195; f++) expect(Math.abs(spotAt(clip, effectId, f)[0]! - truth(shownTime(clip, f)).x), `frame ${f}`).toBeLessThan(0.003);
  });

  it('does not ask for more where it was lost or was set by hand', () => {
    const { ed, id } = start();
    const lost = ed.run<{ effectId: string }>('hide_spot', { clipId: id, runs: [film(3, 5)], grow: 1 }).effectId;
    ed.run('trim_clip', { clipId: id, end: 6 });
    expect(hiddenBetween(ed.clip(id), lost)).toEqual({ from: 30, to: 90, before: false, after: false });
    const [{ effectId }] = ed.run<{ added: [{ effectId: string }] }>('add_effect', { clipIds: [id], type: 'spot' }).added;
    const all = { from: 0, to: 180, before: false, after: false };
    expect(hiddenBetween(ed.clip(id), effectId)).toEqual(all);
    ed.run('set_keyframes', { clipId: id, path: `effects.${effectId}.x`, keys: [{ t: 1, v: 0.2 }, { t: 2, v: 0.6 }] });
    expect(hiddenBetween(ed.clip(id), effectId)).toEqual(all);
  });

  it('goes along with what only moves sideways, and remembers how far it looked at what stands still', () => {
    const sideways = (t: number): Spot => ({ x: 0.2 + 0.1 * (t - 2) ** 1.5, y: 0.5, width: 0.1, height: 0.1, turn: 0 });
    const { ed, id } = start();
    const { effectId } = ed.run<{ effectId: string }>('hide_spot', { clipId: id, runs: [film(2, 8, sideways)], grow: 1 });
    expect(ed.clip(id).keyframes[`effects.${effectId}.y`]).toBeUndefined();
    ed.run('set_speed', { clipId: id, speed: 2 });
    const fast = ed.clip(id);
    for (let f = 0; f < fast.duration; f++) expect(Math.abs(spotAt(fast, effectId, f)[0]! - sideways(shownTime(fast, f)).x)).toBeLessThan(0.003);

    const parked = start();
    const still = parked.ed.run<{ effectId: string }>('hide_spot', { clipId: parked.id, runs: [film(2, 8, () => sideways(2))] }).effectId;
    parked.ed.run('trim_clip', { clipId: parked.id, end: 6 });
    expect(hiddenBetween(parked.ed.clip(parked.id), still)).toMatchObject({ from: 0, to: 120, after: true });
  });

  it('stays where it is in a frozen frame', () => {
    const { ed, id } = start();
    const { effectId } = ed.run<{ effectId: string }>('hide_spot', { clipId: id, runs: [film(0, 8)], grow: 1 });
    const frozen = ed.clip(ed.run('freeze_frame', { clipId: id, at: 2 }).clipId);
    expect(frozen.effects[0]!.params.x).toBeCloseTo(truth(4).x, 2);
    expect(frozen.effects.some((e) => e.id === effectId || e.type === 'spot')).toBe(true);
  });

  it('goes on from where it was lost, and hides nothing in between', () => {
    const { ed, id } = start();
    const { effectId } = ed.run<{ effectId: string }>('hide_spot', { clipId: id, runs: [film(2, 3)], style: 'pixels', grow: 1 });
    expect(spotAt(ed.clip(id), effectId, 60)[2]).toBe(0);
    ed.run('hide_spot', { clipId: id, runs: [film(4, 6)], effectId, grow: 1 });
    const clip = ed.clip(id);
    expect(clip.effects).toHaveLength(1);
    expect(clip.effects[0]!.params.style).toBe('pixels');
    for (let f = 0; f < 120; f++) expect(spotAt(clip, effectId, f)[2]! > 0, `frame ${f}`).toBe(f < 30 || f >= 60);
    expect(Math.abs(spotAt(clip, effectId, 90)[0]! - truth(5).x)).toBeLessThan(0.003);
  });

  it('corrects a place in the same way, starting from nothing but what was asked for', () => {
    const { ed, id } = start();
    const { effectId } = ed.run<{ effectId: string }>('correct_spot', { clipId: id, runs: [film(0, 12)], grow: 1, exposure: 0.5, outside: true });
    expect(ed.clip(id).effects[0]).toMatchObject({ id: effectId, type: 'local-color', params: { exposure: 0.5, contrast: 0, outside: true, shape: 'oval' } });
    ed.run('set_speed', { clipId: id, speed: 2 });
    expect(worst(ed.clip(id), effectId), 'faster').toBeLessThan(0.004);
    ed.run('trim_clip', { clipId: id, end: 1 });
    ed.run('correct_spot', { clipId: id, runs: [film(3, 3.5)], effectId, grow: 1 });
    expect(ed.clip(id).effects).toHaveLength(1);
    expect(ed.clip(id).effects[0]!.params.exposure).toBe(0.5);
    expect(() => ed.run('hide_spot', { clipId: id, runs: [film(3, 3.5)], effectId })).toThrow(/no longer there/);
  });

  it('is one step to undo, and says so when the clip does not show it', () => {
    const { ed, id } = start();
    const before = JSON.stringify(ed.project);
    expect(() => ed.run('hide_spot', { clipId: id, runs: [film(20, 21)] })).toThrow(/not in the part/);
    expect(JSON.stringify(ed.project)).toBe(before);
  });
});

const seqSize = (ed: Editor) => ({ width: ed.seq.width, height: ed.seq.height });
const WIDE = { width: 1920, height: 1080 };

describe('moving a whole path', () => {
  it('moves and resizes what follows without changing its shape, and hidden stays hidden', () => {
    const { ed, id } = start();
    const { effectId } = ed.run<{ effectId: string }>('hide_spot', { clipId: id, runs: [film(2.5, 5)], grow: 1 });
    const before = [0, 30, 60].map((f) => spotAt(ed.clip(id), effectId, f));
    ed.run('shift_path', { clipId: id, path: `effects.${effectId}.y`, t: 1, v: before[1]![1]! - 0.05 });
    ed.run('shift_path', { clipId: id, path: `effects.${effectId}.width`, t: 2, v: before[2]![2]! * 2 });
    const after = [0, 30, 60].map((f) => spotAt(ed.clip(id), effectId, f));
    expect(after.map(([, y]) => y)).toEqual(before.map(([, y]) => expect.closeTo(y! - 0.05, 6)));
    expect(after.map(([, , width]) => width)).toEqual(before.map(([, , width]) => expect.closeTo(width! * 2, 6)));
    expect(after[0]![2]).toBe(0);
    // Before second 0.5 it is out of sight, and out of sight has no size to start from.
    expect(() => ed.run('shift_path', { clipId: id, path: `effects.${effectId}.width`, t: 0, v: 0.5 })).toThrow(/nothing to resize/);
    expect(() => ed.run('shift_path', { clipId: id, path: 'transform.x', t: 0, v: 0.5 })).toThrow(/is not animated/);
  });
});

describe('something that slipped', () => {
  it('is put right from a moment on, and what comes before stays as it was', () => {
    const { ed, id } = start();
    const upright = (t: number): Spot => ({ ...truth(t), turn: 0 });
    ed.run('follow_with_mask', { clipId: id, runs: [film(0, 8, upright)], grow: 1 });
    const at = (path: string, frame: number) => sampleKeyframes(ed.clip(id).keyframes[path], frame, readProperty(ed.clip(id), path)!);
    const before = [0, 58, 59, 60, 61, 90].map((f) => at('mask.x', f));
    ed.run('shift_path', { clipId: id, path: 'mask.x', t: 2, v: before[3]! + 0.1, onwards: true });
    expect([0, 58, 59, 60, 61, 90].map((f) => at('mask.x', f))).toEqual(before.map((x, i) => expect.closeTo(i < 3 ? x : x + 0.1, 3)));
    expect(isFollowed(ed.clip(id).keyframes['mask.x'])).toBe(true);
    // Its rotation stood still until now, and only gets the two points that say when it changed.
    expect(ed.clip(id).keyframes['mask.rotation']).toBeUndefined();
    ed.run('shift_path', { clipId: id, path: 'mask.rotation', t: 2, v: 20, onwards: true });
    expect([0, 59, 60, 90].map((f) => at('mask.rotation', f))).toEqual([0, 0, 20, 20]);
    // Going on from there keeps what was right before.
    ed.run('follow_with_mask', { clipId: id, runs: [film(4, 8, upright)], grow: 1, goOn: true });
    expect([0, 58, 59].map((f) => at('mask.x', f))).toEqual(before.slice(0, 3).map((x) => expect.closeTo(x, 2)));
  });
});

describe('a mask that follows', () => {
  it('lies on the thing in a cropped, mirrored and zoomed clip', () => {
    const { ed, id } = start();
    ed.run('set_clip', { clipIds: [id], crop: { left: 0.1, right: 0.2, top: 0.05 }, flipX: true, scale: 1.3, x: 0.1 });
    ed.run('follow_with_mask', { clipId: id, runs: [film(0, 8)], grow: 1 });
    const { track } = { track: ed.track('main') };
    for (const frame of [0, 37, 80, 119]) {
      const layer = makeLayer(ed.clip(id), track, frame, FPS);
      const thing = spotOnCanvas(pictureOnCanvas(layer, WIDE, seqSize(ed)), truth(shownTime(ed.clip(id), frame)));
      const box = croppedBox(layerBox(layer, clipSize(layer.clip, WIDE, seqSize(ed)), seqSize(ed)), layer.clip.crop);
      const { mask } = layer.clip;
      expect(box.cx + (mask.x - 0.5) * box.width).toBeCloseTo(thing.cx, -1);
      expect(box.cy + (mask.y - 0.5) * box.height).toBeCloseTo(thing.cy, -1);
      expect(Math.abs(mask.width * box.width - thing.width)).toBeLessThan(12);
      expect(mask.rotation).toBeCloseTo(-truth(shownTime(ed.clip(id), frame)).turn, 0);
    }
  });
});

describe('a title that is pinned', () => {
  const pinned = (options: object, transform: object = {}) => {
    const { ed, id } = start();
    if (Object.keys(transform).length) ed.run('set_clip', { clipIds: [id], ...transform });
    const text = ed.run('add_text', { text: 'Here', at: 0.5, duration: 3 }).clipId;
    ed.run('set_clip', { clipIds: [text], x: 0.2, y: -0.1 });
    ed.run('pin_clips', { clipId: id, runs: [film(0, 8)], clipIds: [text], at: 1.5, ...options });
    const place = (frame: number) => {
      const spot = spotOnCanvas(pictureOnCanvas(makeLayer(ed.clip(id), ed.track('main'), frame, FPS), WIDE, seqSize(ed)), truth(shownTime(ed.clip(id), frame)));
      const now = clipAtFrame(ed.clip(text), frame - ed.clip(text).start).transform;
      return { spot, now, x: (0.5 + now.x) * ed.seq.width, y: (0.5 + now.y) * ed.seq.height };
    };
    return { ed, text, place };
  };

  it('stays beside the same part of it, and is where it was put at the moment it was put there', () => {
    const { place } = pinned({}, { scale: 1.2 });
    const at = place(45);
    expect(at.now.x).toBeCloseTo(0.2, 2);
    for (const frame of [15, 30, 70, 100]) {
      const { spot, x, y, now } = place(frame);
      const closer = Math.sqrt((spot.width * spot.height) / (at.spot.width * at.spot.height));
      expect(Math.abs(x - spot.cx - (at.x - at.spot.cx) * closer)).toBeLessThan(4);
      expect(Math.abs(y - spot.cy - (at.y - at.spot.cy) * closer)).toBeLessThan(4);
      expect(now.scale).toBe(1);
    }
  });

  it('grows and turns with it when asked', () => {
    const { place } = pinned({ size: true, turn: true });
    const [a, b] = [place(45), place(100)];
    const k = b.spot.width / a.spot.width;
    expect(b.now.scale / a.now.scale).toBeCloseTo(k, 1);
    expect(b.now.rotation - a.now.rotation).toBeCloseTo(b.spot.rotation - a.spot.rotation, 0);
    expect(Math.hypot(b.x - b.spot.cx, b.y - b.spot.cy) / Math.hypot(a.x - a.spot.cx, a.y - a.spot.cy)).toBeCloseTo(k, 1);
  });

  it('refuses sound and the footage itself', () => {
    const { ed, id } = start();
    expect(() => ed.run('pin_clips', { clipId: id, runs: [film(0, 8)], clipIds: [id], at: 1 })).toThrow(/Only titles/);
  });
});

describe('steadying a clip', () => {
  const hand = (amount: number) => packShake(16 / 9, Array.from({ length: 240 }, (_, i) => ({ t: i / 30, x: i ? amount * (Math.sin(i * 1.4) - Math.sin((i - 1) * 1.4)) : 0, y: 0, turn: 0 })));

  it('zooms in as far as needed, and says when it did less than asked', () => {
    const { ed, id } = start();
    const calm = ed.run<{ steadied: { zoom: number; strength: number }[] }>('set_steady', { clipIds: [id], shake: hand(0.01) }).steadied[0]!;
    expect(calm.zoom).toBeGreaterThan(1.015);
    expect(calm.zoom).toBeLessThan(1.04);
    expect(ed.lastNotes).toEqual([]);
    const wild = ed.run<{ steadied: { zoom: number; strength: number }[] }>('set_steady', { clipIds: [id], shake: hand(0.25), strength: 1 }).steadied[0]!;
    expect(wild.strength).toBeLessThan(1);
    expect(ed.lastNotes[0]).toMatch(/shakes too much/);
  });

  it('remembers what was measured when only the strength changes, and forgets it on request', () => {
    const { ed, id } = start();
    expect(() => ed.run('set_steady', { clipIds: [id], strength: 0.3 })).toThrow(/not measured/);
    ed.run('set_steady', { clipIds: [id], shake: hand(0.01) });
    ed.run('set_steady', { clipIds: [id], strength: 0.3 });
    expect(ed.clip(id).steady).toMatchObject({ strength: 0.3, enabled: true });
    ed.run('set_steady', { clipIds: [id], enabled: false });
    expect(ed.clip(id).steady).toMatchObject({ strength: 0.3, enabled: false });
    ed.run('set_steady', { clipIds: [id], remove: true });
    expect(ed.clip(id).steady).toBeUndefined();
  });

  it('is told to the AI in a line, not in thousands of numbers', () => {
    const { ed, id } = start();
    ed.run('set_steady', { clipIds: [id], shake: hand(0.01) });
    ed.run('hide_spot', { clipId: id, runs: [film(2, 6, (t) => ({ ...truth(t), x: 0.5 + 0.2 * Math.sin(t * 9), y: 0.5 + 0.2 * Math.cos(t * 7) }))] });
    expect(JSON.stringify(describeClip(ed.clip(id), FPS)).length).toBeLessThan(1200);
    expect(describeClip(ed.clip(id), FPS).steady).toMatchObject({ on: true, strength: 0.5 });
  });

  it('keeps a blur on its thing, because places are measured in the film as it was filmed', () => {
    const { ed, id } = start();
    const { effectId } = ed.run<{ effectId: string }>('hide_spot', { clipId: id, runs: [film(0, 8)], grow: 1 });
    const before = spotAt(ed.clip(id), effectId, 40);
    ed.run('set_steady', { clipIds: [id], shake: hand(0.02) });
    expect(spotAt(ed.clip(id), effectId, 40)).toEqual(before);
    const layer = makeLayer(ed.clip(id), ed.track('main'), 40, FPS);
    const map = pictureOnCanvas(layer, WIDE, seqSize(ed));
    const plain = pictureOnCanvas({ ...layer, clip: { ...layer.clip, steady: undefined } as unknown as Clip }, WIDE, seqSize(ed));
    expect(applyMap(map, 0.5, 0.5)[0]).not.toBeCloseTo(applyMap(plain, 0.5, 0.5)[0], 0);
  });
});

it('names the paths of a hidden place in the order the values are kept', () => {
  expect(spotPaths('fx_1')).toEqual(['x', 'y', 'width', 'height', 'turn'].map((key) => `effects.fx_1.${key}`));
});
