/** Building blocks for sound that is made in code. */
import { setImmediate as nextTurn } from 'node:timers/promises';
import { RATE } from './wav';

/** Two channels of samples. Both can be the same array when a sound sits in the middle. */
export interface Track {
  left: Float32Array;
  right: Float32Array;
}

export const samples = (seconds: number): number => Math.max(1, Math.round(seconds * RATE));
export const stereo = (length: number): Track => ({ left: new Float32Array(length), right: new Float32Array(length) });
export const mono = (length: number, make: (i: number, t: number) => number): Track => {
  const out = new Float32Array(length);
  for (let i = 0; i < length; i++) out[i] = make(i, i / RATE);
  return { left: out, right: out };
};

export type Random = () => number;
/** 0..1. The same seed gives the same numbers, so a sound can be made again. */
export function random(seed: number): Random {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let x = Math.imul(state ^ (state >>> 15), 1 | state);
    x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x;
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
}
export const between = (rng: Random, low: number, high: number): number => low + (high - low) * rng();

export const TAU = 2 * Math.PI;
/** Falls to 37% after `time` seconds. */
export const fall = (t: number, time: number): number => (t < 0 ? 0 : Math.exp(-t / time));
/** Rises from 0 to 1 without a corner. A sound that starts at full level begins with a click. */
export const rise = (t: number, time: number): number => (t >= time ? 1 : t <= 0 ? 0 : 0.5 - 0.5 * Math.cos((Math.PI * t) / time));

/** Low, band and high pass at once. Can be retuned while it runs, which most simple filters do not survive. */
export class Filter {
  low = 0;
  band = 0;
  high = 0;
  private g = 0;
  private k = 0;
  private a = 0;
  private s1 = 0;
  private s2 = 0;

  constructor(hz: number, q = Math.SQRT1_2) {
    this.tune(hz, q);
  }

  tune(hz: number, q?: number): void {
    this.g = Math.tan((Math.PI * Math.max(5, Math.min(hz, RATE * 0.45))) / RATE);
    if (q) this.k = 1 / q;
    this.a = 1 / (1 + this.g * (this.g + this.k));
  }

  run(x: number): this {
    this.high = (x - (this.g + this.k) * this.s1 - this.s2) * this.a;
    const band = this.g * this.high + this.s1;
    this.low = this.g * band + this.s2;
    this.s1 = this.g * this.high + band;
    this.s2 = this.g * band + this.low;
    this.band = band * this.k;
    return this;
  }
}

/** A saw wave without the harsh mirror tones that a plain ramp would have. */
export class Saw {
  constructor(private phase = 0) {}

  next(hz: number): number {
    const step = hz / RATE;
    this.phase += step;
    if (this.phase >= 1) this.phase -= 1;
    const p = this.phase;
    let out = 2 * p - 1;
    if (p < step) out -= 2 * (p / step) - (p / step) ** 2 - 1;
    else if (p > 1 - step) out -= ((p - 1) / step) ** 2 + (2 * (p - 1)) / step + 1;
    return out;
  }
}

export function add(into: Track, from: Track, at: number, gain = 1, pan = 0): void {
  const [l, r] = sides(gain, pan);
  const end = Math.min(from.left.length, into.left.length - at);
  for (let i = Math.max(0, -at); i < end; i++) {
    into.left[at + i]! += from.left[i]! * l;
    into.right[at + i]! += from.right[i]! * r;
  }
}

/** Equal loudness wherever the sound sits, from -1 (left) to 1 (right). */
export const sides = (gain: number, pan: number): [number, number] => {
  const angle = ((pan + 1) * Math.PI) / 4;
  return [gain * Math.SQRT2 * Math.cos(angle), gain * Math.SQRT2 * Math.sin(angle)];
};

export const db = (value: number): number => 10 ** (value / 20);

const COMBS = [1557, 1617, 1491, 1422, 1277, 1356, 1188, 1116];
const DIFFUSERS = [225, 556, 441, 341];
/** The right side is a little larger, which is what makes the room wide. */
const SPREAD = 23;

/** A small room, after the classic Schroeder design. */
export class Room {
  private readonly channels = [0, SPREAD].map((extra) => ({
    combs: COMBS.map((n) => ({ line: new Float32Array(Math.round((n + extra) * (RATE / 44_100))), at: 0, dull: 0 })),
    diffusers: DIFFUSERS.map((n) => ({ line: new Float32Array(Math.round((n + extra) * (RATE / 44_100))), at: 0 })),
  }));

  /** `size` 0..1 sets how long it rings, `soft` 0..1 how quickly the bright part goes. */
  constructor(private readonly size: number, private readonly soft: number) {}

  /** Replaces the sound with its echo. */
  run({ left, right }: Track): void {
    const back = 0.7 + this.size * 0.28;
    this.channels.forEach(({ combs, diffusers }, side) => {
      const line = side ? right : left;
      for (let i = 0; i < line.length; i++) {
        const input = line[i]! * 0.03;
        let sum = 0;
        for (const comb of combs) {
          const out = comb.line[comb.at]!;
          comb.dull = out * (1 - this.soft) + comb.dull * this.soft;
          comb.line[comb.at] = input + comb.dull * back;
          if (++comb.at === comb.line.length) comb.at = 0;
          sum += out;
        }
        for (const d of diffusers) {
          const out = d.line[d.at]!;
          d.line[d.at] = sum + out * 0.5;
          if (++d.at === d.line.length) d.at = 0;
          sum = out - sum;
        }
        line[i] = sum;
      }
    });
  }
}

/** Lets other work happen in between, because rendering would otherwise stop the whole server for its duration. */
export function breather(everyMs = 12): () => Promise<void> {
  let last = performance.now();
  return async () => {
    if (performance.now() - last < everyMs) return;
    await nextTurn();
    last = performance.now();
  };
}
