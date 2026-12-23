import { describe, expect, it } from 'vitest';
import type { Mask } from './object';
import { apart, type Area } from './outline';
import type { Picture } from './pixels';
import { texture } from './testing';
import { Following, reaches, type Way } from './thing';
import type { Place } from './tracker';

const [WIDTH, HEIGHT, FRAMES, FPS] = [232, 132, 36, 20];
const SIZE = 84;

interface Shot {
  /** Pixels by which the thing gets wider until the end. */
  grows?: number;
  /** A bar of the colour of the thing that passes in front of it, by the column of its middle. */
  bar?: (i: number) => number | null;
  /** Frames in which something hides it. */
  hidden?: readonly [number, number];
  /** Frames in which the tracker does not know where it is. */
  unknown?: readonly [number, number];
}

/** An orange thing with a dark belly that moves to the right in front of something green. */
function film({ grows = 0, bar = () => null, hidden, unknown }: Shot = {}) {
  const lies = (range: readonly [number, number] | undefined, i: number) => !!range && i >= range[0] && i <= range[1];
  const at = (i: number): Place => ({ x: 56 + i * 2, y: 66 + 8 * Math.sin(i / 9), width: SIZE, height: SIZE, turn: 0 });
  const isBar = (i: number, x: number) => {
    const middle = bar(i);
    return middle !== null && Math.abs(x - middle) < 7;
  };
  const isThing = (i: number, x: number, y: number) => {
    const place = at(i);
    return !lies(hidden, i) && ((x - place.x) / (SIZE / 2 + (grows * i) / FRAMES)) ** 2 + ((y - place.y) / (SIZE / 2)) ** 2 < 1;
  };
  const known = new Map<number, Picture>();
  const draw = (i: number): Picture => {
    const data = new Uint8ClampedArray(WIDTH * HEIGHT * 4);
    const place = at(i);
    for (let y = 0; y < HEIGHT; y++) {
      for (let x = 0; x < WIDTH; x++) {
        const [thing, front] = [isThing(i, x, y), isBar(i, x)];
        const light = thing ? texture(x - place.x + 300, y - place.y + 300, 5) : texture(x, y, 9);
        const colour = front ? [214, 132, 62] : thing ? (y > place.y + 8 ? [60, 30, 90] : [150 + light / 4, 90 + light / 6, 30]) : [20, 60 + light / 3, 50];
        data.set([...colour, 255], (y * WIDTH + x) * 4);
      }
    }
    return { width: WIDTH, height: HEIGHT, data };
  };
  const picture = (i: number): Picture => known.get(i) ?? known.set(i, draw(i)).get(i)!;
  const truth = (i: number): Float32Array => Float32Array.from({ length: WIDTH * HEIGHT }, (_, k) => (isThing(i, k % WIDTH, Math.floor(k / WIDTH)) && !isBar(i, k % WIDTH) ? 1 : 0));
  const places = Array.from({ length: FRAMES }, (_, i) => (lies(hidden, i) || lies(unknown, i) ? null : at(i)));
  return { picture, truth, places, isBar, isThing };
}

const pieceOf = (area: Area, is: (x: number, y: number) => boolean): Mask => {
  const [width, height] = [Math.round(area.width), Math.round(area.height)];
  return { width, height, data: Float32Array.from({ length: width * height }, (_, k) => (is(Math.round(area.x + 0.5) + (k % width), Math.round(area.y + 0.5) + Math.floor(k / width)) ? 1 : 0)) };
};

/** Follows it from a frame, with something that finds the outline in one picture, and says how much is wrong in every frame. */
async function follow(shot: Shot, first: number, see: (i: number, area: Area) => Mask, cuts: ReadonlySet<number> = new Set()) {
  const { picture, truth, places } = film(shot);
  const looks: number[] = [];
  const way: Way = { places, cuts, fps: FPS, first, clicks: [] };
  const following = new Following({
    width: WIDTH, height: HEIGHT, read: async (from, to) => Array.from({ length: to - from + 1 }, (_, k) => picture(from + k)),
    look: async (i, area) => {
      looks.push(i);
      return see(i, area);
    },
  }, way);
  const told: number[] = [];
  await following.go({ width: WIDTH, height: HEIGHT, data: truth(first) }, (share) => told.push(share));
  const masks = places.map((_, i) => following.mask(i, picture(i)));
  return { looks, told, masks, wrong: masks.map((mask, i) => (mask ? apart(mask, truth(i)) : truth(i).some(Boolean) ? 1 : 0)) };
}

const worst = (wrong: readonly number[]): number => Math.max(...wrong);

describe('following an outline', () => {
  it('needs few looks at something that only moves', async () => {
    const { isThing } = film();
    const { looks, wrong, told } = await follow({}, 0, (i, area) => pieceOf(area, (x, y) => isThing(i, x, y)));
    expect(worst(wrong)).toBeLessThan(0.06);
    expect(looks.length).toBeLessThan(8);
    expect(told.at(-1)).toBeCloseTo(1, 1);
  });

  it('goes to both ends from the frame that was clicked', async () => {
    const shot = { grows: 20 };
    const { isThing } = film(shot);
    const { looks, wrong } = await follow(shot, 18, (i, area) => pieceOf(area, (x, y) => isThing(i, x, y)));
    expect(worst(wrong)).toBeLessThan(0.07);
    expect([Math.min(...looks), Math.max(...looks)]).toEqual([0, FRAMES - 1]);
  });

  it('does not believe a look that finds nothing where everything is as before', async () => {
    const { isThing } = film();
    const { wrong } = await follow({}, 0, (i, area) => pieceOf(area, (x, y) => i !== 26 && isThing(i, x, y)));
    expect(worst(wrong)).toBeLessThan(0.06);
  });

  it('is not led astray by something of the same colour that passes in front of it', async () => {
    const shot = { bar: (i: number) => (i > 5 && i < 29 ? 215 - i * 6 : null) };
    const { isThing, isBar } = film(shot);
    const { wrong } = await follow(shot, 0, (i, area) => pieceOf(area, (x, y) => isThing(i, x, y) && !isBar(i, x)));
    // Between two looks the gap is a little out of step with the bar.
    expect(worst(wrong)).toBeLessThan(0.2);
    expect(wrong.at(-1)).toBeLessThan(0.06);
  });

  it('finds it again after something hid it', async () => {
    const shot: Shot = { hidden: [12, 22] };
    const { isThing } = film(shot);
    const { masks, wrong } = await follow(shot, 5, (i, area) => pieceOf(area, (x, y) => isThing(i, x, y)));
    expect(masks.slice(12, 23).every((mask) => mask === null)).toBe(true);
    expect(worst(wrong)).toBeLessThan(0.08);
  });

  it('goes on by the colours where the tracker gives up', async () => {
    const shot: Shot = { unknown: [20, 35] };
    const { isThing } = film(shot);
    const { wrong } = await follow(shot, 0, (i, area) => pieceOf(area, (x, y) => isThing(i, x, y)));
    expect(worst(wrong)).toBeLessThan(0.08);
  });

  it('does not go on into another shot', async () => {
    const shot: Shot = { unknown: [24, 35] };
    const { isThing } = film(shot);
    const { masks } = await follow(shot, 0, (i, area) => pieceOf(area, (x, y) => isThing(i, x, y)), new Set([24]));
    expect(masks.map((mask, i) => (mask ? i : -1)).filter((i) => i >= 24)).toEqual([]);
  });
});

describe('a picture in which somebody clicked on it', () => {
  it('speaks for the frames up to halfway to the next one, and for all of them when it is alone', () => {
    expect(reaches([5], 20, [])).toEqual([[0, 19]]);
    expect(reaches([10, 50, 90], 100, [])).toEqual([[0, 29], [30, 69], [70, 99]]);
    expect(reaches([10, 11], 20, [])).toEqual([[0, 10], [11, 19]]);
  });

  it('speaks for no frame beyond a cut that another one lies behind', () => {
    expect(reaches([10, 50], 100, [40])).toEqual([[0, 39], [40, 99]]);
    expect(reaches([10, 50], 100, [50])).toEqual([[0, 49], [50, 99]]);
    // A cut that has nobody behind it changes nothing here: nothing is followed across it anyway.
    expect(reaches([10, 50], 100, [5, 70])).toEqual([[0, 29], [30, 99]]);
  });
});
