/**
 * Which colours a thing has that are not around it. When a head turns or a hand closes, nothing looks as it did and the points
 * in it slide round to the other side, but hair stays hair and skin stays skin. So the colours say where all of it is.
 */
import type { Picture } from './pixels';
import type { Place } from './tracker';

/** Which colour each place of a picture has, at half its size. */
export interface Tones {
  width: number;
  height: number;
  data: Int16Array;
}

/** Squares around the place that are looked at, in halves of its size: it reaches from -1 to 1. */
const REACH = 2.3;
const GRID = 80;
const STEP = (2 * REACH) / GRID;
/** How far beside the place it may be, in squares. */
const FAR = 12;
const SIZES = [0.84, 0.92, 1, 1.08, 1.16];

/** Brightness in 8 steps, and 16 of each of the two colour differences. */
const COLOURS = 8 * 16 * 16;

interface Pattern {
  at: Int32Array;
  weight: Float32Array;
}

/** An oval that counts for it, and the ring around it that counts against it. */
const pattern = (size: number): Pattern => {
  const half = Math.ceil((1.6 * size) / STEP);
  let [inside, around] = [0, 0];
  const cells: { at: number; r: number }[] = [];
  for (let y = -half; y <= half; y++) {
    for (let x = -half; x <= half; x++) {
      const r = (Math.hypot(x, y) * STEP) / size;
      if (r > 1.6 || (r > 1 && r < 1.12)) continue;
      cells.push({ at: y * GRID + x, r });
      if (r <= 1) inside += 1 - 0.5 * r * r;
      else around++;
    }
  }
  return { at: Int32Array.from(cells, (c) => c.at), weight: Float32Array.from(cells, ({ r }) => (r <= 1 ? (1 - 0.5 * r * r) / inside : -1 / around)) };
};
const PATTERNS = SIZES.map(pattern);

const MIDDLE = (GRID / 2) * GRID + GRID / 2;
const RADIUS = Float32Array.from({ length: GRID * GRID }, (_, i) => Math.hypot((i % GRID) - GRID / 2, Math.floor(i / GRID) - GRID / 2) * STEP);

/** Where the colours have it, seen from a place: in halves of its size, and how much larger. `sure` says how well it stands out from what is around it. */
interface Spotted {
  x: number;
  y: number;
  size: number;
  sure: number;
}

export class Tint {
  private readonly own = new Float32Array(COLOURS);
  private readonly other = new Float32Array(COLOURS);
  /** What the colours say about the place that was marked. People mark roughly, and that stays as it was meant. */
  private readonly marked: Spotted;

  constructor(tones: Tones, place: Place) {
    const colours = coloursAround(tones, place);
    this.learn(colours, 1, 1);
    this.marked = this.find(colours);
  }

  /** Whether it has colours of its own. A grey car in front of a grey street has none. */
  get useful(): boolean {
    return this.marked.sure > 0.25 && Math.abs(this.marked.x) < 0.45 && Math.abs(this.marked.y) < 0.45;
  }

  /** By how much a place has to move and grow for its colours to lie in it as they did in the marked one. `sure` is 1 when they stand out as they did there. */
  look(tones: Tones, place: Place): Spotted {
    const [found, marked] = [this.find(coloursAround(tones, place)), this.marked];
    return { x: found.x - marked.x, y: found.y - marked.y, size: found.size / marked.size, sure: found.sure / marked.sure };
  }

  /** What is around it changes as it moves. What it has itself only does so slowly. */
  keep(tones: Tones, place: Place, own: boolean): void {
    this.learn(coloursAround(tones, place), own ? 0.02 : 0, 0.1);
  }

  private learn(colours: Int16Array, own: number, other: number): void {
    const add = (list: Float32Array, share: number, wanted: (r: number) => boolean) => {
      if (!share) return;
      const now = new Float32Array(COLOURS);
      let count = 0;
      colours.forEach((c, i) => {
        if (c < 0 || !wanted(RADIUS[i]!)) return;
        now[c]!++;
        count++;
      });
      if (!count) return;
      const spread = blurred(now);
      for (let c = 0; c < COLOURS; c++) list[c]! += (spread[c]! / count - list[c]!) * share;
    };
    add(this.own, own, (r) => r < 0.85);
    add(this.other, other, (r) => r > 1.2 && r < 1.9);
  }

  private find(colours: Int16Array): Spotted {
    const { own, other } = this;
    const likely = Float32Array.from(colours, (c) => (c < 0 ? 0 : (own[c]! + 2e-5) / (own[c]! + other[c]! + 4e-5)));
    const rate = (size: number, x: number, y: number): number => {
      const { at, weight } = PATTERNS[size]!;
      const middle = MIDDLE + y * GRID + x;
      let sum = 0;
      for (let i = 0; i < at.length; i++) sum += likely[middle + at[i]!]! * weight[i]!;
      return sum;
    };
    let best = { size: 2, x: 0, y: 0, sure: rate(2, 0, 0) };
    const attempt = (size: number, x: number, y: number) => {
      if (size < 0 || size >= SIZES.length || Math.abs(x) > FAR || Math.abs(y) > FAR) return;
      const sure = rate(size, x, y);
      if (sure > best.sure) best = { size, x, y, sure };
    };
    for (let y = -FAR; y <= FAR; y += 3) for (let x = -FAR; x <= FAR; x += 3) attempt(2, x, y);
    for (let round = 0; round < 6; round++) {
      const { size, x, y, sure } = best;
      for (const [s, dx, dy] of [[0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1], [1, 0, 0], [-1, 0, 0]] as const) attempt(size + s, x + dx, y + dy);
      if (best.sure === sure) break;
    }
    // Between the squares and the sizes by a parabola through the neighbours.
    const between = (less: number, more: number): number => {
      const bend = 2 * best.sure - less - more;
      return bend > 1e-6 ? Math.max(-0.5, Math.min(0.5, (more - less) / 2 / bend)) : 0;
    };
    const { size, x, y, sure } = best;
    const inner = Math.abs(x) < FAR && Math.abs(y) < FAR;
    const dx = inner ? between(rate(size, x - 1, y), rate(size, x + 1, y)) : 0;
    const dy = inner ? between(rate(size, x, y - 1), rate(size, x, y + 1)) : 0;
    const ds = size > 0 && size < SIZES.length - 1 ? between(rate(size - 1, x, y), rate(size + 1, x, y)) : 0;
    return { x: (x + dx) * STEP, y: (y + dy) * STEP, size: SIZES[size]! + ds * 0.08, sure };
  }
}

const step = (v: number, most: number): number => (v < 0 ? 0 : v > most ? most : v | 0);

export function tonesOf({ width, height, data }: Picture): Tones {
  const [w, h] = [width >> 1, height >> 1];
  const out = new Int16Array(w * h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const [up, down] = [(y * 2 * width + x * 2) * 4, ((y * 2 + 1) * width + x * 2) * 4];
      const sum = (c: number) => data[up + c]! + data[up + 4 + c]! + data[down + c]! + data[down + 4 + c]!;
      const [r, g, b] = [sum(0), sum(1), sum(2)];
      const light = step((0.299 * r + 0.587 * g + 0.114 * b) / 128, 7);
      const blue = step((-0.169 * r - 0.331 * g + 0.5 * b + 256) / 32, 15);
      const red = step((0.5 * r - 0.419 * g - 0.081 * b + 256) / 32, 15);
      out[y * w + x] = light * 256 + blue * 16 + red;
    }
  }
  return { width: w, height: h, data: out };
}

/** The colour in every square around a place, or -1 outside the picture. */
function coloursAround({ width, height, data }: Tones, place: Place): Int16Array {
  const [c, s] = [Math.cos(place.turn), Math.sin(place.turn)];
  const [hw, hh] = [(place.width / 2) * STEP, (place.height / 2) * STEP];
  const out = new Int16Array(GRID * GRID).fill(-1);
  for (let row = 0; row < GRID; row++) {
    for (let col = 0; col < GRID; col++) {
      const [dx, dy] = [(col - GRID / 2) * hw, (row - GRID / 2) * hh];
      const [x, y] = [Math.floor((place.x + c * dx - s * dy + 0.5) / 2), Math.floor((place.y + s * dx + c * dy + 0.5) / 2)];
      if (x >= 0 && y >= 0 && x < width && y < height) out[row * GRID + col] = data[y * width + x]!;
    }
  }
  return out;
}

/** Colours next to each other are nearly the same one. */
function blurred(count: Float32Array): Float32Array {
  let from = count;
  for (const [step, size] of [[1, 16], [16, 16], [256, 8]] as const) {
    const to = new Float32Array(COLOURS);
    for (let c = 0; c < COLOURS; c++) {
      const at = Math.floor(c / step) % size;
      to[c] = from[c]! * 0.5 + (from[at ? c - step : c]! + from[at < size - 1 ? c + step : c]!) * 0.25;
    }
    from = to;
  }
  return from;
}
