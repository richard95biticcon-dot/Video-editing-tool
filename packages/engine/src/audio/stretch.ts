/**
 * Plays a sound at another speed. The clip says how much source has gone by at each moment; `Resampled` follows that
 * like a tape machine, `Stretched` keeps the pitch by laying short grains of the original over each other (WSOLA).
 */
import { stereo, type Sound, type Stereo } from './sound';

/** Samples of source consumed after `i` samples of output. */
export type Travel = (i: number) => number;

/** Zero crossings on each side of the interpolation kernel, and table steps between two of them. */
const LOBES = 16;
const STEPS = 256;

const kernel = Float32Array.from({ length: LOBES * STEPS + 2 }, (_, i) => {
  const x = i / STEPS;
  if (x >= LOBES) return 0;
  const window = 0.42 + 0.5 * Math.cos((Math.PI * x) / LOBES) + 0.08 * Math.cos((2 * Math.PI * x) / LOBES);
  return x === 0 ? 1 : (Math.sin(Math.PI * x) / (Math.PI * x)) * window;
});

/** Travel is followed in straight pieces of this many samples. */
const PIECE = 64;

export class Scratch {
  private buffer = stereo(0);

  take(length: number): Stereo {
    if (this.buffer.left.length < length) this.buffer = stereo(Math.ceil(length * 1.5));
    return this.buffer;
  }
}

export class Resampled implements Sound {
  private readonly scratch = new Scratch();

  constructor(
    private readonly source: Sound,
    private readonly travel: Travel,
  ) {}

  load(from: number, to: number): Promise<unknown> | null {
    const reach = this.reach(from, to);
    return this.source.load(reach.from, reach.to);
  }

  read(from: number, count: number, out: Stereo): void {
    const reach = this.reach(from, from + count);
    const input = this.scratch.take(reach.to - reach.from);
    this.source.read(reach.from, reach.to - reach.from, input);
    for (let i = 0; i < count; i += PIECE) {
      const length = Math.min(PIECE, count - i);
      const start = this.travel(from + i);
      const step = (this.travel(from + i + length) - start) / length;
      this.interpolate(input, start - reach.from, step, out, i, length);
    }
  }

  private reach(from: number, to: number): { from: number; to: number } {
    const [a, b] = [this.travel(from), this.travel(to)];
    const margin = Math.ceil(LOBES * Math.max(1, ((b - a) / Math.max(1, to - from)) * 1.5)) + 2;
    return { from: Math.floor(a) - margin, to: Math.ceil(b) + margin };
  }

  /** Sounds played faster would reach above what 48 kHz can carry, so the kernel gets wider and takes the top off. */
  private interpolate(input: Stereo, start: number, step: number, out: Stereo, at: number, length: number): void {
    const scale = Math.min(1, 1 / Math.max(step, 1e-6));
    const half = LOBES / scale;
    const { left, right } = input;
    for (let i = 0; i < length; i++) {
      const position = start + step * i;
      const last = Math.floor(position + half);
      let l = 0;
      let r = 0;
      for (let k = Math.ceil(position - half); k <= last; k++) {
        const x = Math.abs(position - k) * scale * STEPS;
        const j = Math.floor(x);
        const w = kernel[j]! + (kernel[j + 1]! - kernel[j]!) * (x - j);
        l += (left[k] ?? 0) * w;
        r += (right[k] ?? 0) * w;
      }
      out.left[at + i] = l * scale;
      out.right[at + i] = r * scale;
    }
  }
}

/** Half a grain: 20 ms. Two grains always overlap and their windows add up to one. */
const HOP = 960;
/** How far a grain may move to line up with the one before it. Enough for one period of a deep voice. */
const SEARCH = 720;
const COARSE = 6;
const window = Float32Array.from({ length: HOP }, (_, i) => 0.5 - 0.5 * Math.cos((Math.PI * (i + 0.5)) / HOP));
/** Grains after which the choice of a first one no longer matters to the ear. */
const RUN_UP = 3;

export class Stretched implements Sound {
  private readonly scratch = new Scratch();
  /** Middle of each grain in the source, and that of the grain it was fitted to. Mixing a moment again gives the same sound. */
  private readonly grains = new Map<number, { at: number; after: number }>();

  constructor(
    private readonly source: Sound,
    private readonly travel: Travel,
  ) {}

  load(from: number, to: number): Promise<unknown> | null {
    const [first, last] = [Math.floor(from / HOP) - RUN_UP, Math.floor(to / HOP) + 1];
    return this.source.load(Math.floor(this.travel(first * HOP)) - 2 * HOP - SEARCH, Math.ceil(this.travel(last * HOP)) + 2 * HOP + SEARCH);
  }

  read(from: number, count: number, out: Stereo): void {
    out.left.fill(0, 0, count);
    out.right.fill(0, 0, count);
    for (let k = Math.floor(from / HOP); k * HOP < from + count; k++) {
      this.lay(k, 1, from, count, out);
      this.lay(k + 1, 0, from, count, out);
    }
  }

  /** Adds the half of grain `k` that covers the output from grain `k - 1 + half` to the next. */
  private lay(k: number, half: 0 | 1, from: number, count: number, out: Stereo): void {
    const begin = (k - 1 + half) * HOP;
    const first = Math.max(0, begin - from);
    const last = Math.min(count, begin + HOP - from);
    const input = this.scratch.take(HOP);
    const offset = from + first - begin;
    this.source.read(this.grain(k) - (1 - half) * HOP + offset, last - first, input);
    for (let i = first, j = 0; i < last; i++, j++) {
      const w = half ? 1 - window[offset + j]! : window[offset + j]!;
      out.left[i]! += input.left[j]! * w;
      out.right[i]! += input.right[j]! * w;
    }
  }

  private grain(k: number): number {
    const known = this.grains.get(k);
    const before = this.grains.get(k - 1);
    if (known && (!before || known.after === before.at)) return known.at;
    if (!before) {
      // A start in the middle: take a few steps before it, so the grains have settled when they are heard.
      this.grains.set(k - RUN_UP, { at: Math.round(this.travel((k - RUN_UP) * HOP)), after: NaN });
      for (let j = k - RUN_UP + 1; j < k; j++) this.fit(j);
    }
    const at = this.fit(k);
    for (const old of this.grains.keys()) {
      if (this.grains.size <= 400) break;
      this.grains.delete(old);
    }
    return at;
  }

  /** Finds the place near the wanted one where the new grain continues the wave of the grain before it. */
  private fit(k: number): number {
    const wanted = Math.round(this.travel(k * HOP));
    const after = this.grains.get(k - 1)!.at;
    const tail = this.mono(after, HOP);
    const area = this.mono(wanted - HOP - SEARCH, HOP + 2 * SEARCH);
    const likeness = (shift: number, step: number): number => {
      let product = 0;
      let energy = 1e-9;
      for (let i = 0; i < HOP; i += step) {
        const b = area[SEARCH + shift + i]!;
        product += tail[i]! * b;
        energy += b * b;
      }
      return product / Math.sqrt(energy);
    };
    let best = 0;
    let score = likeness(0, 4);
    for (let shift = -SEARCH; shift <= SEARCH; shift += COARSE) {
      const s = likeness(shift, 4);
      if (s > score) [best, score] = [shift, s];
    }
    const near = best;
    score = -Infinity;
    for (let shift = Math.max(-SEARCH, near - COARSE); shift <= Math.min(SEARCH, near + COARSE); shift++) {
      const s = likeness(shift, 2);
      if (s > score) [best, score] = [shift, s];
    }
    this.grains.set(k, { at: wanted + best, after });
    return wanted + best;
  }

  private mono(from: number, count: number): Float32Array {
    const input = stereo(count);
    this.source.read(from, count, input);
    for (let i = 0; i < count; i++) input.left[i]! += input.right[i]!;
    return input.left;
  }
}
