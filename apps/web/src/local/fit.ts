/** Lays the outline of a thing exactly where the picture has it: by which colours the thing has, and which there are around it. */
import { solveEquations } from '@cutroom/core';
import type { Shape } from './outline';
import type { Picture } from './pixels';
import type { Place } from './tracker';

/** Steps of brightness and of each of the two colour differences, and how many levels one of those takes. */
const [LIGHT, TINT, STEP] = [16, 32, 5];
const COLOURS = LIGHT * TINT * TINT;

const tint = (v: number): number => Math.min(TINT - 1, Math.max(0, Math.round(v / STEP) + TINT / 2));

/** `k` is where the four values of a pixel begin. */
function colourAt(data: ArrayLike<number>, k: number): number {
  const light = 0.299 * data[k]! + 0.587 * data[k + 1]! + 0.114 * data[k + 2]!;
  return (Math.min(LIGHT - 1, (light * LIGHT) >> 8) * TINT + tint((data[k + 2]! - light) * 0.564)) * TINT + tint((data[k]! - light) * 0.713);
}

/** What is next to a colour counts for it as well: no two pictures have exactly the same. */
function spread(counts: Float32Array): Float32Array {
  let from = counts;
  for (const step of [1, TINT, TINT * TINT]) {
    const to = new Float32Array(COLOURS);
    const length = step === TINT * TINT ? LIGHT : TINT;
    for (let i = 0; i < COLOURS; i++) {
      const at = Math.floor(i / step) % length;
      to[i] = from[i]! * 0.5 + (at > 0 ? from[i - step]! : from[i]!) * 0.25 + (at < length - 1 ? from[i + step]! : from[i]!) * 0.25;
    }
    from = to;
  }
  return from;
}

export class Palette {
  /** For every colour how likely it belongs to the thing, 0..1, and 0.5 where nobody knows. */
  private readonly likely: Float32Array;

  /** `depth` says for every pixel how deep in the thing it is. Around it is what lies within `reach` pixels. */
  constructor(picture: Picture, depth: Float32Array, reach: number) {
    const [own, other] = [new Float32Array(COLOURS), new Float32Array(COLOURS)];
    let [inside, around] = [0, 0];
    depth.forEach((d, i) => {
      if (d > 1.5) {
        own[colourAt(picture.data, i * 4)]!++;
        inside++;
      } else if (d < -2 && d > -reach) {
        other[colourAt(picture.data, i * 4)]!++;
        around++;
      }
    });
    const [a, b] = [spread(own), spread(other)];
    const few = 2e-5;
    this.likely = a.map((v, i) => (v / Math.max(1, inside) + few) / (v / Math.max(1, inside) + b[i]! / Math.max(1, around) + 2 * few));
  }

  /** For every pixel of a picture by its number, how likely it belongs to the thing. */
  in({ data }: Picture): (i: number) => number {
    return (i) => this.likely[colourAt(data, i * 4)]!;
  }
}

/** Pixels over which the edge is looked for, from far to near. */
export const FAR = [7, 7, 5, 5, 3.5, 3.5, 2.5, 2.5, 1.8, 1.8, 1.5, 1.5];
export const NEAR = [2.5, 2.5, 1.8, 1.8, 1.5, 1.5];
/** So many places are looked at, which is plenty for four numbers. */
const PLACES = 20_000;

const limit = (v: number, most: number): number => Math.max(-most, Math.min(most, v));

/**
 * Moves, scales and turns the place of an outline until its inside holds the colours of the thing and its outside those around it. `belongs` says
 * for every pixel how likely it is a part of the thing. What speaks for neither does not count.
 */
export function fitTo(shape: Shape, start: Place, belongs: (i: number) => number, width: number, height: number, widths: readonly number[] = FAR): Place {
  let place = start;
  const size = Math.max(6, Math.sqrt(start.width * start.height));
  for (const soft of widths) {
    const { left, top, right, bottom } = shape.within(place, width, height);
    const step = Math.max(1, Math.floor(Math.sqrt(((right - left) * (bottom - top)) / PLACES)));
    const [columns, rows] = [Math.floor((right - left) / step) + 1, Math.floor((bottom - top) / step) + 1];
    const depth = shape.grid(place, left, top, step, columns, rows);
    const sums = new Float64Array(14);
    let total = 0;
    for (let row = 1; row < rows - 1; row++) {
      const y = top + row * step;
      for (let column = 1, i = row * columns + 1; column < columns - 1; column++, i++) {
        const d = depth[i]!;
        if (d > 3 * soft || d < -3 * soft) continue;
        const x = left + column * step;
        const likely = belongs(y * width + x);
        const sure = Math.abs(2 * likely - 1);
        if (sure < 0.2) continue;
        const inside = 1 / (1 + Math.exp((-2 * d) / soft));
        const steep = (2 / soft) * inside * (1 - inside);
        const [gx, gy] = [(depth[i + 1]! - depth[i - 1]!) / (2 * step), (depth[i + columns]! - depth[i - columns]!) / (2 * step)];
        const [rx, ry] = [(x - place.x) / size, (y - place.y) / size];
        const [a, b, c, e] = [-steep * gx, -steep * gy, -steep * (gx * rx + gy * ry), -steep * (gy * rx - gx * ry)];
        const miss = sure * ((likely > 0.5 ? 1 : 0) - inside);
        sums[0]! += sure * a * a;
        sums[1]! += sure * a * b;
        sums[2]! += sure * a * c;
        sums[3]! += sure * a * e;
        sums[4]! += miss * a;
        sums[5]! += sure * b * b;
        sums[6]! += sure * b * c;
        sums[7]! += sure * b * e;
        sums[8]! += miss * b;
        sums[9]! += sure * c * c;
        sums[10]! += sure * c * e;
        sums[11]! += miss * c;
        sums[12]! += sure * e * e;
        sums[13]! += miss * e;
        total += sure * steep * steep;
      }
    }
    if (total < 1e-3) return start;
    // What the colours say little about stays as it is.
    const [still, stiff] = [0.005 * total, 0.02 * total];
    const [aa, ab, ac, ae, am, bb, bc, be, bm, cc, ce, cm, ee, em] = sums as unknown as number[];
    const [mx = 0, my = 0, grow = 0, turn = 0] = solveEquations([
      [aa! + still, ab!, ac!, ae!, am!],
      [ab!, bb! + still, bc!, be!, bm!],
      [ac!, bc!, cc! + stiff, ce!, cm!],
      [ae!, be!, ce!, ee! + stiff, em!],
    ]);
    const larger = Math.exp(limit(grow / size, 0.05));
    place = { x: place.x + limit(mx, 1.5 * soft), y: place.y + limit(my, 1.5 * soft), width: place.width * larger, height: place.height * larger, turn: place.turn + limit(turn / size, 0.1) };
  }
  return place;
}
