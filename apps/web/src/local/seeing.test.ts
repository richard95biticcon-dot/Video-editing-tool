import { describe, expect, it } from 'vitest';
import { glance, isCut } from './flow';
import { ShakeMeter } from './shake';
import { frameOf, texture } from './testing';
import { Tracker, type Place } from './tracker';
import { Trails } from './trails';

const [W, H] = [320, 180];
const scene = (x: number, y: number): number => texture(x, y, 7);

/** An oval with its own pattern on it, in front of a scene. `over` lies in front of both. */
const thing = (at: Place, i: number, over: (x: number, y: number) => number | null = () => null) => {
  const [c, s] = [Math.cos(at.turn), Math.sin(at.turn)];
  return frameOf(W, H, (x, y) => {
    const [dx, dy] = [x - at.x, y - at.y];
    const [u, v] = [(c * dx + s * dy) / (at.width / 2), (c * dy - s * dx) / (at.height / 2)];
    return over(x, y) ?? (u * u + v * v < 1 ? texture(u * 30 + 500, v * 30 + 500, 3) : scene(x, y));
  }, i);
};

/** Follows for some frames. Says how far off it was at worst, and when it was lost. */
function follow(at: (i: number) => Place, frames: number, over?: (x: number, y: number, i: number) => number | null) {
  const film = (i: number) => thing(at(i), i, over && ((x, y) => over(x, y, i)));
  const tracker = new Tracker(film(0), at(0));
  const worst = { pixels: 0, size: 0, degrees: 0 };
  for (let i = 1; i < frames; i++) {
    const [found, real] = [tracker.next(film(i)), at(i)];
    if (!found) return { worst, lost: { i, why: tracker.lost }, tracker };
    worst.pixels = Math.max(worst.pixels, Math.hypot(found.x - real.x, found.y - real.y));
    worst.size = Math.max(worst.size, Math.abs(found.width / real.width - 1));
    worst.degrees = Math.max(worst.degrees, (Math.abs(found.turn - real.turn) * 180) / Math.PI);
  }
  return { worst, tracker };
}

describe('following a thing', () => {
  it('stays within a third of a pixel while it moves, grows and turns', () => {
    const { worst, lost } = follow((i) => ({ x: 150 + 60 * Math.sin(i / 9), y: 90 + 25 * Math.cos(i / 7) - 25, width: 60 + 0.4 * i, height: 70 + 0.47 * i, turn: 0.4 * Math.sin(i / 12) }), 45);
    expect(lost).toBeUndefined();
    expect(worst.pixels).toBeLessThan(0.33);
    expect(worst.size).toBeLessThan(0.02);
    expect(worst.degrees).toBeLessThan(1);
  });

  it('is not carried off by something that passes in front', () => {
    const { worst, lost } = follow((i) => ({ x: 120 + i, y: 90, width: 70, height: 80, turn: 0 }), 40, (x, y, i) => (Math.abs(x - (260 - i * 8)) < 7 ? texture(x + i * 8, y, 40) : null));
    expect(lost).toBeUndefined();
    expect(worst.pixels).toBeLessThan(1.5);
  });

  it('stops when the thing is covered, before it is wrong', () => {
    const { worst, lost, tracker } = follow((i) => ({ x: 120 + i, y: 90, width: 70, height: 80, turn: 0 }), 40, (x, y, i) => (Math.abs(x - (330 - i * 8)) < 70 ? texture(x + i * 8, y, 40) : null));
    expect(lost!.why).toBe('covered');
    expect(worst.pixels).toBeLessThan(3);
    // The rest of it is covered in the next moments. Until then it goes on as it was.
    const rest = tracker.leaving(60);
    expect(rest).toHaveLength(12);
    expect(Math.abs(rest[11]!.x - (120 + lost!.i + 11))).toBeLessThan(12);
  });

  it('does not mistake what stops in front of it, or a plain wall, for the thing', () => {
    const still = { x: 150, y: 90, width: 70, height: 80, turn: 0 };
    const guest = follow(() => still, 50, (x, y, i) => (x > 260 - Math.min(110, i * 5) ? texture(x + Math.min(110, i * 5), y, 40) : null));
    expect(guest.lost).toBeUndefined();
    expect(guest.worst.pixels).toBeLessThan(1);
    const wall = follow((i) => ({ ...still, x: 100 + 1.5 * i }), 60, (x) => (x > 160 ? 118 : null));
    expect(wall.lost!.why).toBe('covered');
    // Most of it is behind the wall by then.
    expect(100 + 1.5 * wall.lost!.i).toBeGreaterThan(160);
    expect(wall.worst.pixels).toBeLessThan(6);
  });

  it('goes on to the edge with what leaves the picture', () => {
    const { lost, tracker } = follow((i) => ({ x: 220 + 4 * i, y: 90, width: 60, height: 70, turn: 0 }), 60);
    expect(lost!.why).toBe('left');
    // At x = 350 the last of it is gone.
    const gone = lost!.i - 1 + tracker.leaving(60).length;
    expect(Math.abs(220 + 4 * gone - 350)).toBeLessThan(10);
  });

  it('says so when there is nothing to hold on to', () => {
    const plain = frameOf(W, H, () => 128, 1);
    expect(Tracker.canFollow(plain, { x: 100, y: 90, width: 60, height: 60, turn: 0 })).toBe(false);
    expect(Tracker.canFollow(frameOf(W, H, scene, 1), { x: 100, y: 90, width: 60, height: 60, turn: 0 })).toBe(true);
  });
});

it('measures the camera, not the person who walks past', () => {
  const camera = (i: number) => ({ x: 5 * Math.sin(i * 0.9) + i * 0.5, y: 4 * Math.cos(i * 1.1), turn: 0.015 * Math.sin(i * 0.7) });
  const meter = new ShakeMeter();
  for (let i = 0; i < 24; i++) {
    const c = camera(i);
    const [co, si] = [Math.cos(c.turn), Math.sin(c.turn)];
    const step = meter.next(frameOf(W, H, (x, y) => {
      if (Math.hypot((x - 60 - i * 8) / 45, (y - 120) / 90) < 1) return texture(x - i * 8, y, 60);
      const [dx, dy] = [x - (W - 1) / 2 - c.x, y - (H - 1) / 2 - c.y];
      return scene(co * dx + si * dy + 1000, co * dy - si * dx + 1000);
    }, i));
    if (!i) continue;
    const b = camera(i - 1);
    const d = c.turn - b.turn;
    // The point in the middle of the last frame, as it lies in this one.
    expect(Math.abs(step.x * W - (c.x - Math.cos(d) * b.x + Math.sin(d) * b.y))).toBeLessThan(0.15);
    expect(Math.abs(step.y * H - (c.y - Math.sin(d) * b.x - Math.cos(d) * b.y))).toBeLessThan(0.15);
    expect(Math.abs(step.turn - (d * 180) / Math.PI)).toBeLessThan(0.08);
  }
});

it('stays on a quick face between two looks, and is there a little before the first', () => {
  const face = (t: number): Place => ({ x: 160 + 65 * Math.sin(t * 3), y: 90 + 10 * Math.sin(t * 5), width: 44, height: 56, turn: 0 });
  const every = 0.2;
  const box = (t: number) => { const { x, y, width, height } = face(t); return { x: x / W, y: y / H, w: width / W, h: height / H }; };
  const seen = [2, 3, 4, 5, 6].map((i) => ({ t: i * every, box: box(i * every) }));
  const trails = new Trails([{ seen }], every);
  for (let i = 0; i < 45; i++) trails.add({ t: i / 30, picture: thing(face(i / 30), i), cut: false });
  const [run] = trails.finish({ width: W, height: H });
  expect(run![0]!.t).toBeCloseTo(0.2, 1);
  expect(run!.at(-1)!.t).toBeCloseTo(1.4, 1);
  const off = run!.map((s) => Math.hypot(s.x * W - face(s.t).x, s.y * H - face(s.t).y));
  expect(Math.max(...off)).toBeLessThan(3);
});

it('knows another shot from a quick pan', () => {
  const [a, b, c] = [scene, (x: number, y: number) => scene(x + 60, y), (x: number, y: number) => 255 - scene(x, y) * 0.4].map((f, i) => glance(frameOf(W, H, f, i)));
  expect(isCut(a!, b!)).toBe(false);
  expect(isCut(a!, c!)).toBe(true);
});
