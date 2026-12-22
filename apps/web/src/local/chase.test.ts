import { describe, expect, it } from 'vitest';
import { chase, type Frame } from './chase';
import { greyOf, pyramid } from './flow';
import type { Picture } from './pixels';
import { texture } from './testing';
import { tonesOf } from './tint';
import type { Place } from './tracker';

const [W, H] = [320, 180];
type Colour = readonly [number, number, number];
const [SKIN, GRASS, WALL]: Colour[] = [[1.25, 0.8, 0.6], [0.6, 1.05, 0.5], [0.75, 0.85, 1.1]];

/** A film in colour: something oval in front of a meadow. `look` is which side of it is seen, `over` lies in front of both. */
function filmed(at: (i: number) => Place, frames: number, { look = () => 0, over = () => false, shot = () => 0 }: { look?: (i: number) => number; over?: (x: number, i: number) => boolean; shot?: (i: number) => number } = {}) {
  const picture = (i: number): Picture => {
    const data = new Uint8ClampedArray(W * H * 4);
    const place = at(i);
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const [u, v] = [(x - place.x) / (place.width / 2), (y - place.y) / (place.height / 2)];
        const [light, colour] = over(x, i) ? [texture(x, y, 40), WALL!] : u * u + v * v < 1 ? [texture(u * 30 + 500 + look(i), v * 30 + 500, 3), SKIN!] : [texture(x + shot(i) * 900, y, 7), GRASS!];
        for (let c = 0; c < 3; c++) data[(y * W + x) * 4 + c] = light * colour[c]!;
      }
    }
    return { width: W, height: H, data } as Picture;
  };
  return async function* (): AsyncGenerator<Frame> {
    for (let i = 0; i < frames; i++) {
      const shown = picture(i);
      yield { t: i / 30, picture: pyramid(greyOf(shown as ImageData), 4), tones: tonesOf(shown), ...(i && shot(i) !== shot(i - 1) ? { cut: 'sure' as const } : {}) };
    }
  };
}

const walk = (i: number): Place => ({ x: 70 + 2 * i, y: 90, width: 56, height: 66, turn: 0 });
const off = (runs: { t: number; place: Place }[][], at: (i: number) => Place, from = 0, to = Infinity) =>
  Math.max(...runs.flat().map(({ t, place }) => ({ i: Math.round(t * 30), place })).filter(({ i }) => i >= from && i <= to).map(({ i, place }) => Math.hypot(place.x - at(i).x, place.y - at(i).y)));

describe('following through a film', () => {
  it('stays with something that turns until another side of it is seen', async () => {
    const at = (i: number): Place => ({ x: 120 + 20 * Math.sin(i / 14), y: 90, width: 56, height: 66, turn: 0 });
    // Its surface slides past, as it does on a head. The points alone would go with it.
    const { runs, lost } = await chase(filmed(at, 70, { look: (i) => Math.min(40, Math.max(0, i - 10) * 0.9) })(), at(0));
    expect(lost).toEqual([]);
    expect(runs).toHaveLength(1);
    expect(off(runs, at)).toBeLessThan(14);
    expect(off(runs, at, 60)).toBeLessThan(7);
  });

  it('finds it again when it comes out from behind something', async () => {
    const past = (i: number): Place => ({ ...walk(i), x: 40 + 2 * i });
    const { runs, lost, unsure } = await chase(filmed(past, 120, { over: (x) => x > 80 && x < 200 })(), past(0));
    expect(lost).toEqual([{ t: expect.any(Number), why: 'covered', back: expect.any(Number) }]);
    expect(runs).toHaveLength(2);
    // Until the last of it is behind the wall, and again from when the first of it comes out.
    expect(runs[0]!.at(-1)!.t).toBeGreaterThan(34 / 30);
    expect(runs[1]![0]!.t).toBeLessThan(67 / 30);
    expect(off([runs[1]!], past, 95)).toBeLessThan(2);
    expect(unsure).toEqual([]);
  });

  it('goes straight on behind something narrow', async () => {
    const { runs, lost } = await chase(filmed(walk, 90, { over: (x) => x > 130 && x < 190 })(), walk(0));
    expect(lost).toEqual([]);
    expect(runs).toHaveLength(1);
    expect(off(runs, walk, 65)).toBeLessThan(2);
  });

  it('does not go on into another shot, and takes nothing there for it', async () => {
    const { runs, lost } = await chase(filmed((i) => (i < 20 ? walk(i) : { ...walk(i), x: -200 }), 60, { shot: (i) => (i < 20 ? 0 : 1) })(), walk(0));
    expect(lost).toEqual([{ t: 20 / 30, why: 'cut' }]);
    expect(runs).toHaveLength(1);
    expect(runs[0]!.at(-1)!.t).toBeCloseTo(19 / 30, 6);
  });

  it('is there again when the film cuts back to it', async () => {
    const at = (i: number): Place => (i < 20 || i >= 45 ? { ...walk(0), x: 120 } : { ...walk(0), x: -200 });
    const { runs, lost } = await chase(filmed(at, 80, { shot: (i) => (i < 20 || i >= 45 ? 0 : 1) })(), at(0));
    expect(lost).toEqual([{ t: 20 / 30, why: 'cut', back: 45 / 30 }]);
    expect(runs.map((run) => [Math.round(run[0]!.t * 30), Math.round(run.at(-1)!.t * 30)])).toEqual([[0, 19], [45, 79]]);
    expect(off(runs, at)).toBeLessThan(1);
  });

  it('says from when on nothing speaks for it any more', async () => {
    const at = (i: number): Place => ({ ...walk(0), x: 150 + 10 * Math.sin(i / 20) });
    const turning = filmed(at, 60, { look: (i) => Math.min(60, Math.max(0, i - 10) * 2) });
    // With its colours there is no doubt. Without them nobody can say whether another side of it is seen, or something else.
    expect((await chase(turning(), at(0))).unsure).toEqual([]);
    const grey = async function* () {
      for await (const { t, picture } of turning()) yield { t, picture };
    };
    const { unsure } = await chase(grey(), at(0));
    expect(unsure).toEqual([{ start: expect.any(Number), end: 59 / 30 }]);
    expect(unsure[0]!.start).toBeGreaterThan(10 / 30);
    expect(unsure[0]!.start).toBeLessThan(35 / 30);
  });

  it('takes a flash for no cut, unless there was a doubt before', async () => {
    const at = (i: number): Place => ({ ...walk(0), x: 150 + 10 * Math.sin(i / 20) });
    const flash = (film: () => AsyncGenerator<Frame>, colours: boolean) => async function* () {
      for await (const { tones, ...frame } of film()) yield { ...frame, ...(colours ? { tones: tones! } : {}), ...(frame.t === 30 / 30 ? { cut: 'maybe' as const } : {}) };
    };
    expect((await chase(flash(filmed(at, 36), true)(), at(0))).lost).toEqual([]);
    const turning = filmed(at, 36, { look: (i) => Math.max(0, i - 5) * 2 });
    expect((await chase(flash(turning, false)(), at(0))).lost).toEqual([{ t: 1, why: 'cut' }]);
  });

  it('writes the same down when the film runs backwards', async () => {
    const film = filmed(walk, 40);
    const backwards = async function* () {
      for await (const frame of film()) yield { ...frame, t: 2 - frame.t };
    };
    const { runs } = await chase(backwards(), walk(0));
    expect(runs[0]!.map(({ t }) => t)).toEqual(Array.from({ length: 40 }, (_, i) => 2 - i / 30));
  });
});
