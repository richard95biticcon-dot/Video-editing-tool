import { fromSquare, inverted, project, type Pair, type Quad } from '@cutroom/core';
import { describe, expect, it } from 'vitest';
import type { Frame } from './chase';
import { sample, type Grey } from './flow';
import { believable } from './plane';
import { followFlat, type Flat } from './planeFilm';
import { snapQuad } from './snap';
import { frameOf, texture } from './testing';

const [W, H] = [480, 270];

/** The same cloth everywhere, painted once: these films have many frames. */
const cloths = new Map<number, Grey>();
function cloth(seed: number): (x: number, y: number) => number {
  const [width, height] = [760, 420];
  const painted = cloths.get(seed) ?? { width, height, data: Float32Array.from({ length: width * height }, (_, i) => texture(i % width, Math.floor(i / width), seed)) };
  cloths.set(seed, painted);
  return (x, y) => sample(painted, x + 60, y + 60);
}
const [room, skin, print] = [cloth(5), cloth(77), cloth(9)];

interface Shot {
  /** Where the screen is in a frame. */
  at: (i: number) => Quad;
  /** What it shows at a place on it, 0 to 1 both ways. Dark and empty when left out. */
  shows?: (u: number, v: number, i: number) => number;
  /** Something in front of it. */
  over?: (x: number, y: number, i: number) => boolean;
  light?: (i: number) => number;
  /** Width of the frame around it, as a share of it. */
  rim?: number;
}

/** A phone with a grey rim in front of a room that moves in another way. */
function picture({ at, shows = () => 22, over = () => false, light = () => 1, rim = 0.06 }: Shot, i: number) {
  const back = inverted(fromSquare(at(i)));
  const see = (x: number, y: number): number => {
    if (over(x, y, i)) return skin(x, y);
    const [u, v] = project(back, x, y);
    if (u >= 0 && u <= 1 && v >= 0 && v <= 1) return shows(u, v, i);
    return u >= -rim && u <= 1 + rim && v >= -rim && v <= 1 + rim ? 150 : room(x + i * 1.5, y);
  };
  // Two looks into each pixel, as a camera has soft edges.
  return frameOf(W, H, (x, y) => light(i) * 0.5 * (see(x - 0.25, y - 0.25) + see(x + 0.25, y + 0.25)), i);
}

async function* film(shot: Shot, frames: number, cut?: number): AsyncGenerator<Frame> {
  for (let i = 0; i < frames; i++) yield { t: i / 30, picture: picture(shot, i), ...(i === cut ? { cut: 'sure' as const } : {}) };
}

const REST: Quad = [[180, 60], [260, 52], [268, 205], [184, 212]];
const moved = (quad: Quad, dx: number, dy: number, size = 1, turn = 0): Quad => {
  const [cx, cy] = [quad.reduce((s, p) => s + p[0], 0) / 4, quad.reduce((s, p) => s + p[1], 0) / 4];
  const [c, s] = [size * Math.cos(turn), size * Math.sin(turn)];
  return quad.map(([x, y]): Pair => [cx + dx + c * (x - cx) - s * (y - cy), cy + dy + s * (x - cx) + c * (y - cy)]) as unknown as Quad;
};
/** Pixels by which the worst corner is off, of those that can be seen. */
const off = (a: Quad, b: Quad) => Math.max(0, ...a.map((p, i) => (b[i]![0] < W ? Math.hypot(p[0] - b[i]![0], p[1] - b[i]![1]) : 0)));
const worst = ({ runs }: Flat, at: Shot['at']) => Math.max(...runs.flat().map(({ t, quad }) => off(quad, at(Math.round(t * 30)))));

/** A hand that holds it: slides, turns, comes closer and tilts, all at once. */
const held = (i: number): Quad => {
  const quad = moved(REST, 45 * Math.sin(i / 11), 14 * Math.sin(i / 7), 1 + 0.22 * Math.sin(i / 17), 0.12 * Math.sin(i / 13));
  const lean = 9 * Math.sin(i / 19);
  return [[quad[0][0] + lean, quad[0][1]], quad[1], [quad[2][0], quad[2][1] - lean], quad[3]];
};
const still = () => REST;

describe('corners that were marked roughly', () => {
  const rough: Quad = [[176, 66], [265, 49], [264, 199], [189, 216]];

  it('are pulled onto the edges next to them', () => {
    const { quad, sides } = snapQuad(picture({ at: still }, 0)[0]!, rough, 12);
    expect(off(rough, REST)).toBeGreaterThan(5);
    expect(sides).toEqual([true, true, true, true]);
    expect(off(quad, REST)).toBeLessThan(0.6);
  });

  it('go to the faint edge they are near, and not to the clear one around it', () => {
    // Dark glass in a frame that is hardly lighter, a bright rim around that, and a room behind it.
    const back = inverted(fromSquare(REST));
    const phone = frameOf(W, H, (x, y) => {
      const [u, v] = project(back, x, y);
      const out = Math.max(-u, u - 1, (-v * 1.8), (v - 1) * 1.8);
      return out < 0 ? 24 + 20 * u * v : out < 0.07 ? 52 : out < 0.1 ? 170 : room(x, y);
    }, 0)[0]!;
    const near = snapQuad(phone, rough.map(([x, y], i) => [x + (REST[i]![0] - x) * 0.6, y + (REST[i]![1] - y) * 0.6]) as unknown as Quad, 12);
    expect(near.sides).toEqual([true, true, true, true]);
    expect(off(near.quad, REST)).toBeLessThan(1);
    // Marked around the rim, that is what is meant: one of its two edges.
    const rim = [[-0.1, -0.1 / 1.8], [1.1, -0.1 / 1.8], [1.1, 1 + 0.1 / 1.8], [-0.1, 1 + 0.1 / 1.8]].map(([u, v]) => project(fromSquare(REST), u!, v!)) as unknown as Quad;
    const around = snapQuad(phone, rim.map(([x, y], i) => [x + (i % 2 ? 1.5 : -1.5), y + 1]) as unknown as Quad, 12).quad;
    expect(off(around, rim)).toBeLessThan(4);
    expect(off(around, REST)).toBeGreaterThan(8);
  });

  it('stay where they are when there is no edge', () => {
    const wall = frameOf(W, H, () => 90, 0)[0]!;
    expect(snapQuad(wall, rough, 12)).toEqual({ quad: rough, sides: [false, false, false, false] });
  });
});

describe('a shape that something flat can have', () => {
  const sliver: Quad = [[173, 525], [270, 418], [238, 454], [201, 495]];
  const leaning: Quad = [[100, 40], [300, 110], [300, 150], [100, 220]];

  it('is no line, and has no end that is several times larger, unless it was marked like that', () => {
    for (let i = 0; i < 60; i += 7) expect(believable(held(i), held(0))).toBe(true);
    expect(believable(sliver, REST)).toBe(false);
    expect(believable(leaning, REST)).toBe(false);
    expect(believable(leaning, leaning)).toBe(true);
    expect(believable(sliver, sliver)).toBe(true);
  });
});

// Painting and searching whole films takes a while, and much longer when everything else is tested at the same time.
describe('a flat thing in a film', { timeout: 120_000 }, () => {
  it('is followed by its edges alone when it shows nothing', async () => {
    const flat = await followFlat(film({ at: held }, 30), held(0));
    expect(flat.lost).toEqual([]);
    expect(flat.runs[0]).toHaveLength(30);
    expect(worst(flat, held)).toBeLessThan(0.8);
  });

  it('is not carried away by what a screen shows', async () => {
    const shows = (u: number, v: number, i: number) => print(u * 80, v * 160 + i * 3);
    const flat = await followFlat(film({ at: held, shows }, 30), held(0));
    expect(flat.lost).toEqual([]);
    expect(worst(flat, held)).toBeLessThan(1.5);
  });

  it('holds on to a poster without a rim, and to what gets darker', async () => {
    const shows = (u: number, v: number) => print(u * 120, v * 200);
    const flat = await followFlat(film({ at: held, shows, rim: 0, light: (i) => 1 - 0.4 * (i / 30) }, 30), held(0));
    expect(flat.lost).toEqual([]);
    expect(worst(flat, held)).toBeLessThan(1.2);
  });

  it('is still found under fingers', async () => {
    const over = (x: number, y: number, i: number) => x > held(i)[1][0] - 14 && y > 110 && y < 170;
    const flat = await followFlat(film({ at: held, over }, 24), held(0));
    expect(flat.lost).toEqual([]);
    expect(worst(flat, held)).toBeLessThan(1);
  });

  it('goes on behind a hand that passes in front of it', async () => {
    const at = (i: number) => moved(REST, i * 0.5, 0);
    const flat = await followFlat(film({ at, over: (x, _y, i) => i >= 12 && i < 22 && x > 120 && x < 330 }, 28), at(0));
    expect(flat.lost).toEqual([]);
    expect(flat.unsure).toHaveLength(1);
    expect(worst(flat, at)).toBeLessThan(0.6);
  });

  it('says from when on it is out of the picture', async () => {
    const out = (i: number) => moved(REST, i * 14, 0);
    const left = await followFlat(film({ at: out }, 26), out(0));
    expect(left.lost).toEqual([{ t: expect.any(Number), why: 'left' }]);
    expect(left.lost[0]!.t * 30).toBeGreaterThan(18);
    expect(left.lost[0]!.t * 30).toBeLessThan(23);
    expect(worst(left, out)).toBeLessThan(1.5);
  });

  it('is found again when what was in front of it has gone', async () => {
    const behind = await followFlat(film({ at: still, over: (x, _y, i) => i >= 6 && i < 23 && x > 120 && x < 330 }, 31), REST);
    expect(behind.lost).toMatchObject([{ t: 6 / 30, why: 'covered' }]);
    expect(behind.runs).toHaveLength(2);
    expect(behind.lost[0]!.back! * 30).toBeGreaterThanOrEqual(23);
    expect(behind.lost[0]!.back! * 30).toBeLessThan(26);
  });

  it('is lost when it turns until only its edge is seen, whatever lies there then', async () => {
    const turning = (i: number): Quad => REST.map(([x, y]) => [224 + (x - 224) * Math.max(0.01, 1 - i / 20), y]) as unknown as Quad;
    const flat = await followFlat(film({ at: turning }, 40), REST);
    expect(flat.lost).toMatchObject([{ why: 'covered' }]);
    expect(flat.lost[0]!.t * 30).toBeGreaterThan(14);
    expect(flat.lost[0]!.t * 30).toBeLessThan(21);
    expect(worst({ ...flat, runs: flat.runs.slice(0, 1) }, turning)).toBeLessThan(4);
  });

  it('ends at a cut', async () => {
    const cut = await followFlat(film({ at: (i) => (i < 6 ? REST : moved(REST, 900, 0)) }, 12, 6), REST);
    expect(cut.lost).toEqual([{ t: 6 / 30, why: 'cut' }]);
  });
});
