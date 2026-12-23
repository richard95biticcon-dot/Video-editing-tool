/** Small pictures of a thing, always upright and of the same size. Side by side they tell where something else is to be seen: it turned, or something passes in front of it. */
import { boxMean, type Picture } from './pixels';
import type { Place } from './tracker';

/** Dots along each side, and how far they reach beyond the box of the thing. */
const [SIDE, REACH] = [48, 1.3];
const DOTS = SIDE * SIDE;
/** Levels of a colour from which on two dots do not show the same. */
const OTHER = 32;
/** Levels by which one has to fit better than the other to count nearly three times as much, and the most that a single dot can say. */
const [DECIDES, LOUDEST] = [2.5, 20];

/** Red, green and blue of every dot, and NaN for those beyond the picture. */
export type Portrait = Float32Array;

export function portraitOf({ width, height, data }: Picture, place: Place): Portrait {
  const [right, down] = [(place.width * REACH) / SIDE, (place.height * REACH) / SIDE];
  const [cos, sin] = [Math.cos(place.turn), Math.sin(place.turn)];
  const out = new Float32Array(DOTS * 3).fill(NaN);
  for (let i = 0; i < DOTS; i++) {
    let [r, g, b, seen] = [0, 0, 0, 0];
    for (let k = 0; k < 9; k++) {
      const u = ((i % SIDE) + (0.5 + (k % 3)) / 3 - SIDE / 2) * right;
      const v = (Math.floor(i / SIDE) + (0.5 + Math.floor(k / 3)) / 3 - SIDE / 2) * down;
      const [x, y] = [Math.round(place.x + cos * u - sin * v), Math.round(place.y + sin * u + cos * v)];
      if (x < 0 || y < 0 || x >= width || y >= height) continue;
      const at = (y * width + x) * 4;
      r += data[at]!;
      g += data[at + 1]!;
      b += data[at + 2]!;
      seen++;
    }
    if (seen) out.set([r / seen, g / seen, b / seen], i * 3);
  }
  return out;
}

/** The dot at a place of the picture, or -1 beyond them. */
export function dotAt(place: Place, x: number, y: number): number {
  const [cos, sin] = [Math.cos(place.turn), Math.sin(place.turn)];
  const [dx, dy] = [x - place.x, y - place.y];
  const column = Math.floor(((cos * dx + sin * dy) * SIDE) / (place.width * REACH) + SIDE / 2);
  const row = Math.floor(((cos * dy - sin * dx) * SIDE) / (place.height * REACH) + SIDE / 2);
  return column < 0 || row < 0 || column >= SIDE || row >= SIDE ? -1 : row * SIDE + column;
}

/** Where the dots of a place lie, to ask something else about them. */
export function dotsOf(place: Place, belongs: (x: number, y: number) => boolean): Uint8Array {
  const [cos, sin] = [Math.cos(place.turn), Math.sin(place.turn)];
  return Uint8Array.from({ length: DOTS }, (_, i) => {
    const [u, v] = [((((i % SIDE) + 0.5) / SIDE - 0.5) * place.width * REACH), (((Math.floor(i / SIDE) + 0.5) / SIDE - 0.5) * place.height * REACH)];
    return belongs(place.x + cos * u - sin * v, place.y + sin * u + cos * v) ? 1 : 0;
  });
}

/** By how much the light changed: the middle one of all differences, for each colour. */
function shift(now: Portrait, then: Portrait, which: Uint8Array): number[] {
  return [0, 1, 2].map((c) => {
    const all: number[] = [];
    for (let i = 0; i < DOTS; i++) {
      const d = now[i * 3 + c]! - then[i * 3 + c]!;
      if (which[i] && d === d) all.push(d);
    }
    all.sort((a, b) => a - b);
    return all[all.length >> 1] ?? 0;
  });
}

/** By how much the colour of every dot differs from the closest one that an earlier portrait has there or right beside it. Zero where one of them has nothing to say. */
function differences(now: Portrait, then: Portrait, own: Uint8Array): Float32Array {
  const [r, g, b] = shift(now, then, own) as [number, number, number];
  const out = new Float32Array(DOTS);
  for (let i = 0; i < DOTS; i++) {
    const [nr, ng, nb] = [now[i * 3]! - r, now[i * 3 + 1]! - g, now[i * 3 + 2]! - b];
    if (nr !== nr) continue;
    const [column, row] = [i % SIDE, Math.floor(i / SIDE)];
    let least = 255;
    for (let y = Math.max(0, row - 1); y <= Math.min(SIDE - 1, row + 1); y++) {
      for (let x = Math.max(0, column - 1); x <= Math.min(SIDE - 1, column + 1); x++) {
        const at = (y * SIDE + x) * 3;
        // Beyond the edge of the earlier picture anything may have been.
        const d = then[at] === then[at] ? Math.max(Math.abs(then[at]! - nr), Math.abs(then[at + 1]! - ng), Math.abs(then[at + 2]! - nb)) : 0;
        if (d < least) least = d;
      }
    }
    out[i] = least;
  }
  return out;
}

/** The dots that show something that none of the earlier portraits has there. The light is judged by those that are its `own`. */
export function strangeIn(now: Portrait, earlier: readonly Portrait[], own: Uint8Array): Uint8Array {
  const all = earlier.map((then) => differences(now, then, own));
  return Uint8Array.from({ length: DOTS }, (_, i) => (all.every((d) => d[i]! > OTHER) ? 1 : 0));
}

/** The dots with several strange ones close by: whatever is seen there may go on beside the thing. */
export const nearStrange = (dots: Uint8Array): Uint8Array => Uint8Array.from(boxMean(Float32Array.from(dots), SIDE, SIDE, 3), (v) => (v > 0.1 ? 1 : 0));

/** How much the second of two earlier portraits has to say about every dot: `share` where both show the same as now, and more the better it fits than the first. */
export function leanOf(now: Portrait, first: Portrait, second: Portrait, own: Uint8Array, share: number): Float32Array {
  const [a, b] = [differences(now, first, own), differences(now, second, own)];
  const odds = Math.log(share / (1 - share));
  // A single dot may look the same either way. Those around it know more, as long as none of them speaks too loud.
  const better = boxMean(a.map((d, i) => Math.max(-LOUDEST, Math.min(LOUDEST, d - b[i]!))), SIDE, SIDE, 2);
  return better.map((v) => 1 / (1 + Math.exp(-v / DECIDES - odds)));
}

/** What `lean` says at a place of the picture, going smoothly from one dot to the next. */
export function leanAt(lean: Float32Array, place: Place): (x: number, y: number) => number {
  const [cos, sin] = [Math.cos(place.turn), Math.sin(place.turn)];
  const [across, down] = [SIDE / (place.width * REACH), SIDE / (place.height * REACH)];
  const within = (v: number) => (v < 0 ? 0 : v > SIDE - 1.001 ? SIDE - 1.001 : v);
  return (x, y) => {
    const [dx, dy] = [x - place.x, y - place.y];
    const [u, v] = [within((cos * dx + sin * dy) * across + SIDE / 2 - 0.5), within((cos * dy - sin * dx) * down + SIDE / 2 - 0.5)];
    const [column, row] = [u | 0, v | 0];
    const [fx, fy] = [u - column, v - row];
    const i = row * SIDE + column;
    return (lean[i]! * (1 - fx) + lean[i + 1]! * fx) * (1 - fy) + (lean[i + SIDE]! * (1 - fx) + lean[i + SIDE + 1]! * fx) * fy;
  };
}

/** How much of what is its own is among some dots. */
export const shareOf = (some: Uint8Array, own: Uint8Array): number => some.reduce((n, v, i) => n + v * own[i]!, 0) / Math.max(1, own.reduce((n, v) => n + v, 0));
