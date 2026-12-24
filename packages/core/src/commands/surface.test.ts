import { describe, expect, it } from 'vitest';
import { describeSequence } from '../describe';
import { evaluateScene } from '../evaluate';
import { CORNERS, isFollowed } from '../follow';
import { aspectSeen, fromSquare, inverted, isSurface, project, quadOf, type Quad } from '../surface';
import type { FramePoint } from '../types';
import { Editor } from './testing';

/** Corners of a flat thing of this shape, turned and seen by a camera, as pixels of the canvas. */
function filmed(aspect: number, { turn, tip, lens, away }: { turn: number; tip: number; lens: number; away: number }, canvas = { width: 1920, height: 1080 }): Quad {
  const [ct, st, cp, sp] = [Math.cos(turn), Math.sin(turn), Math.cos(tip), Math.sin(tip)];
  return [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([u, v]) => {
    const [x, y] = [(u! * aspect) / 2, v! / 2];
    const [x1, z1] = [x * ct, -x * st];
    const [y2, z2] = [y * cp - z1 * sp, y * sp + z1 * cp];
    const deep = away + z2;
    return [canvas.width / 2 + (lens * x1) / deep, canvas.height / 2 + (lens * y2) / deep];
  }) as unknown as Quad;
}

describe('something flat, seen at an angle', () => {
  it('goes there and back', () => {
    const quad = filmed(0.5, { turn: 0.6, tip: 0.3, lens: 1500, away: 2 });
    const there = fromSquare(quad);
    [[0, 0], [1, 0], [1, 1], [0, 1]].forEach(([x, y], i) => project(there, x!, y!).forEach((v, c) => expect(v).toBeCloseTo(quad[i]![c]!, 6)));
    const [x, y] = project(there, 0.3, 0.8);
    project(inverted(there), x, y).forEach((v, c) => expect(v).toBeCloseTo([0.3, 0.8][c]!, 9));
  });

  it('gives away what shape it has', () => {
    const canvas = { width: 1920, height: 1080 };
    const off = (quads: Quad[], aspect: number) => Math.abs(aspectSeen(quads, canvas) / aspect - 1);
    expect(off([filmed(0.46, { turn: 0.7, tip: 0.4, lens: 1700, away: 2 })], 0.46)).toBeLessThan(0.01);
    expect(off([filmed(1.6, { turn: 0.5, tip: -0.5, lens: 2600, away: 3 })], 1.6)).toBeLessThan(0.01);
    expect(off([[[100, 100], [300, 100], [300, 500], [100, 500]]], 0.5)).toBeLessThan(1e-6);
    // Turned one way only, the picture does not say how strong the lens was, and half a pixel says something wrong. Any usual lens comes close.
    const [a, b, c, d] = filmed(0.46, { turn: 0.31, tip: 0.002, lens: 1900, away: 2.5 });
    for (const by of [-0.6, 0, 0.6]) expect(off([[[a[0], a[1] + by], b, [c[0] + by, c[1]], d]], 0.46)).toBeLessThan(0.03);
  });

  it('gives away its shape better when it is seen turning, also when one look at it went wrong', () => {
    const canvas = { width: 1920, height: 1080 };
    // Through a long lens from far away, where one look takes it for something else.
    const views = [0, 1, 2, 3, 4, 5, 6].map((i) => filmed(0.46, { turn: 0.9 * Math.sin(i), tip: 0.4 * Math.cos(i * 1.3), lens: 5200, away: 6 }));
    const [first] = views;
    expect(Math.abs(aspectSeen(views, canvas) / 0.46 - 1)).toBeLessThan(0.02);
    expect(Math.abs(aspectSeen([...views, [first![0], [first![1][0] + 90, first![1][1]], first![2], first![3]]], canvas) / 0.46 - 1)).toBeLessThan(0.03);
  });

  it('needs four corners that go around clockwise', () => {
    expect(isSurface([[0, 0], [10, 0], [10, 10], [0, 10]])).toBe(true);
    expect(isSurface([[0, 0], [0, 10], [10, 10], [10, 0]])).toBe(false);
    expect(isSurface([[0, 0], [10, 10], [10, 0], [0, 10]])).toBe(false);
    expect(isSurface([[0, 0], [5, 0], [10, 0], [0, 10]])).toBe(false);
  });
});

const corners = { topLeft: { x: -0.2, y: -0.3 }, topRight: { x: 0.1, y: -0.35 }, bottomRight: { x: 0.12, y: 0.3 }, bottomLeft: { x: -0.18, y: 0.25 } };
const list = Object.values(corners);
const flat = (points: FramePoint[]) => points.flatMap(({ x, y }) => [x + 0.5, y + 0.5]);

function phone() {
  const e = new Editor();
  const film = e.run('add_clip', { assetId: 'ast_wide', at: 0, duration: 4 }).clipId;
  e.run('set_sequence', { aspect: '16:9' });
  const app = e.run('add_clip', { assetId: 'ast_tall', at: 1, duration: 2, role: 'broll' }).clipId;
  return { e, film, app };
}

const seen = (e: Editor, id: string, frame: number): FramePoint[] => evaluateScene(e.seq, frame).items.flatMap((i) => (i.type === 'layer' && i.layer.clip.id === id ? [i.layer.clip.surface!.corners] : []))[0]!;

describe('clips on something in the picture', () => {
  it('fill the surface, whatever place they had in the frame before', () => {
    const { e, app } = phone();
    e.run('set_clip', { clipIds: [app], x: 0.3, y: 0.2, scale: 0.4 });
    e.run('put_on_surface', { clipId: app, corners });
    expect(e.clip(app)).toMatchObject({ surface: { corners: list }, transform: { x: 0, y: 0, scale: 1 } });
    expect(e.clip(app).surface!.aspect).toBeCloseTo(aspectSeen([quadOf(list, e.seq)], e.seq), 9);
    expect(describeSequence(e.project, e.seq)).toContain('lies on a surface in the picture');
    // Moved inside of the screen afterwards, it stays moved when only the corners change.
    e.run('set_clip', { clipIds: [app], y: 0.1 });
    e.run('put_on_surface', { clipId: app, corners: { ...corners, topLeft: { x: -0.25, y: -0.3 } }, aspect: 0.46 });
    expect(e.clip(app)).toMatchObject({ transform: { y: 0.1 }, surface: { aspect: 0.46 } });
    e.run('put_on_surface', { clipId: app, off: true });
    expect(e.clip(app).surface).toBeUndefined();
  });

  it('say so when the corners make no sense', () => {
    const { e, app } = phone();
    expect(() => e.run('put_on_surface', { clipId: app })).toThrow('where the surface is');
    expect(() => e.run('put_on_surface', { clipId: app, corners: { ...corners, topLeft: corners.topRight, topRight: corners.topLeft } })).toThrow('not a surface');
  });

  it('go along with it, also when the footage is shown larger and moved', () => {
    const { e, film, app } = phone();
    e.run('put_on_surface', { clipId: app, corners });
    e.run('set_clip', { clipIds: [film], scale: 1.5, x: 0.1 });
    const shifted = (by: number) => flat(list).map((v, i) => (i % 2 ? v : v + by));
    // It moves to the right by a tenth of the picture in every second.
    e.run('follow_surface', { clipId: film, onto: app, runs: [Array.from({ length: 120 }, (_, i) => ({ t: i / 30, at: shifted(i / 300) }))] });
    const clip = e.clip(app);
    expect(isFollowed(clip.keyframes[CORNERS[0]!])).toBe(true);
    // Up and down nothing moves, so there is nothing to keep.
    expect(clip.keyframes[CORNERS[1]!]).toBeUndefined();
    const at = (frame: number) => seen(e, app, frame);
    for (const frame of [30, 47, 89]) {
      expect(at(frame)[0]!.x).toBeCloseTo((-0.2 + frame / 300) * 1.5 + 0.1, 3);
      expect(at(frame)[2]!.y).toBeCloseTo(0.3 * 1.5, 3);
    }
  });

  it('keep what was found before when it goes on from later', () => {
    const { e, film, app } = phone();
    e.run('put_on_surface', { clipId: app, corners });
    const still = (from: number, to: number, by: number) => Array.from({ length: to - from }, (_, i) => ({ t: (from + i) / 30, at: flat(list).map((v) => v + by) }));
    e.run('follow_surface', { clipId: film, onto: app, runs: [still(0, 60, 0)] });
    e.run('follow_surface', { clipId: film, onto: app, runs: [still(75, 120, 0.05)], goOn: true });
    const xs = (frame: number) => seen(e, app, frame)[0]!.x;
    expect(xs(40)).toBeCloseTo(-0.2, 4);
    expect(xs(80)).toBeCloseTo(-0.15, 4);
    expect(() => e.run('follow_surface', { clipId: film, onto: app, runs: [still(0, 20, 0)] })).toThrow('not on screen');
  });

  it('can be put right at one moment for all of them', () => {
    const { e, film, app } = phone();
    e.run('put_on_surface', { clipId: app, corners });
    const free = e.clip(app).surface!.aspect;
    e.run('move_corners', { clipId: app, at: 1, corners: { ...corners, topRight: { x: 0.2, y: -0.4 } } });
    expect(e.clip(app).surface!.corners[1]).toEqual({ x: 0.2, y: -0.4 });
    expect(e.clip(app).surface!.aspect).not.toBeCloseTo(free, 3);
    e.run('put_on_surface', { clipId: app, corners, aspect: 0.46 });
    e.run('move_corners', { clipId: app, at: 1, corners: { ...corners, topRight: { x: 0.2, y: -0.4 } } });
    expect(e.clip(app).surface!.aspect).toBe(0.46);

    // It comes twice as close within the four seconds, and one corner was marked too far out.
    e.run('put_on_surface', { clipId: app, corners });
    const closer = (i: number) => ({ t: i / 30, at: flat(list).map((v) => 0.5 + (v - 0.5) * (1 + i / 120)) });
    e.run('follow_surface', { clipId: film, onto: app, runs: [Array.from({ length: 120 }, (_, i) => closer(i))] });
    const before = [30, 89].map((frame) => seen(e, app, frame));
    const [now] = before as [FramePoint[], FramePoint[]];
    e.run('move_corners', { clipId: app, at: 1, corners: { topLeft: now[0]!, topRight: now[1]!, bottomRight: now[2]!, bottomLeft: { x: now[3]!.x + 0.02, y: now[3]!.y } } });
    const [first, last] = [30, 89].map((frame) => seen(e, app, frame)) as [FramePoint[], FramePoint[]];
    expect(first[3]!.x - now[3]!.x).toBeCloseTo(0.02, 3);
    expect(last[3]!.x - before[1]![3]!.x).toBeCloseTo((0.02 * (1 + 89 / 120)) / (1 + 30 / 120), 3);
    expect(last[1]!.x).toBeCloseTo(before[1]![1]!.x, 3);
    expect(isFollowed(e.clip(app).keyframes[CORNERS[0]!])).toBe(true);
  });

  it('can be put somewhere else only where nothing was seen, or from a moment on', () => {
    const { e, film, app } = phone();
    e.run('put_on_surface', { clipId: app, corners });
    const path = (from: number, to: number) => Array.from({ length: to - from }, (_, i) => ({ t: (from + i) / 30, at: flat(list).map((v, c) => (c % 2 ? v : v + (from + i) / 600)) }));
    // The clip begins at 30. Something is in the way from 60 to 74.
    e.run('follow_surface', { clipId: film, onto: app, runs: [path(30, 60), path(75, 90)] });
    const xs = (frame: number) => seen(e, app, frame)[0]!.x;
    const right = (frame: number) => -0.2 + frame / 600;
    expect(xs(70)).toBeCloseTo(right(59), 3);
    const there = { ...corners, topLeft: { x: -0.3, y: -0.4 } };
    // Twice: the second time it still knows that nothing was seen there.
    for (const at of [66 / 30, 61 / 30]) e.run('move_corners', { clipId: app, at, corners: there });
    for (const frame of [60, 66, 74]) expect(xs(frame)).toBeCloseTo(-0.3, 4);
    for (const frame of [30, 45, 59, 75, 89]) expect(xs(frame)).toBeCloseTo(right(frame), 3);
    // Followed again from there, the rest of the path is kept.
    e.run('follow_surface', { clipId: film, onto: app, runs: [path(66, 75)], goOn: true });
    for (const frame of [45, 68, 80]) expect(xs(frame)).toBeCloseTo(right(frame), 3);

    // From there on only: what comes later goes along with the thing as before, or is not kept.
    const before = e.project;
    e.run('move_corners', { clipId: app, at: 80 / 30, corners: there, onwards: true });
    for (const frame of [45, 79]) expect(xs(frame)).toBeCloseTo(right(frame), 3);
    for (const frame of [80, 89]) expect(xs(frame)).toBeCloseTo(-0.3 + (frame - 80) / 600, 3);
    e.project = before;
    e.run('move_corners', { clipId: app, at: 80 / 30, corners: there, onwards: true, forget: true });
    for (const frame of [45, 79]) expect(xs(frame)).toBeCloseTo(right(frame), 3);
    for (const frame of [80, 89]) expect(xs(frame)).toBeCloseTo(-0.3, 4);
  });

  it('animated by hand get a point in time where they are moved', () => {
    const { e, app } = phone();
    e.run('put_on_surface', { clipId: app, corners });
    e.run('set_keyframes', { clipId: app, path: CORNERS[0]!, keys: [{ t: 0, v: -0.2 }, { t: 1, v: -0.1 }] });
    e.run('move_corners', { clipId: app, at: 1.5, corners: { ...corners, topLeft: { x: -0.3, y: -0.3 }, topRight: { x: 0.15, y: -0.35 } } });
    expect(e.clip(app).keyframes[CORNERS[0]!]!.map(({ t, v }) => [t, v])).toEqual([[0, -0.2], [15, -0.3], [30, -0.1]]);
    expect(e.clip(app).keyframes[CORNERS[2]!]).toBeUndefined();
    expect(e.clip(app).surface!.corners[1]!.x).toBe(0.15);
  });
});
