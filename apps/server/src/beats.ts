/**
 * Finds the beat of music: how much new sound starts at each moment, how often that repeats, and the series of beats
 * that fits both best. Steady music is then put on an even grid, which is more exact than any single beat.
 */
import { SAMPLE_RATE, samples } from './sound';

/** Every second sample is enough: beats are heard far below 12 kHz. */
const RATE = SAMPLE_RATE / 2;
const WINDOW = 1024;
const HOP = 240;
const PER_SECOND = RATE / HOP;
const BANDS = 32;
const [SLOWEST, FASTEST] = [60, 200];

export interface Beats {
  bpm: number;
  /** Seconds. */
  beats: number[];
  /** How much goes on from each beat to the next, 0 to 100. */
  drive: number[];
}

export async function findBeats(path: string, signal?: AbortSignal): Promise<Beats | null> {
  const heard = await onsets(path, signal);
  const { strength } = heard;
  if (strength.length < 4 * PER_SECOND) return null;
  const period = tempo(strength);
  if (!period) return null;
  const found = track(strength, period);
  if (found.length < 4) return null;
  const { bpm, beats } = grid(found, strength.length / PER_SECOND);
  return { bpm, beats, drive: driveOf(heard, beats) };
}

/** Decibels below the loudest beats at which nothing goes on any more. */
const QUIET = 24;

/** Half of it is how loud the music is next to its loudest beats, half how much new sound begins: a held chord can be as loud as drums. */
function driveOf({ power, rises }: Heard, beats: readonly number[]): number[] {
  const last = power.length / PER_SECOND;
  const over = (values: readonly number[]) => beats.map((beat, i) => {
    const [from, to] = [Math.floor(beat * PER_SECOND), Math.ceil((beats[i + 1] ?? last) * PER_SECOND)];
    const part = values.slice(from, Math.max(from + 1, to));
    return part.reduce((sum, v) => sum + v, 0) / Math.max(1, part.length);
  });
  const most = (values: readonly number[]) => [...values].sort((a, b) => a - b)[Math.floor(0.95 * (values.length - 1))]! || 1;
  const [levels, starts] = [over(power), over(rises)];
  const [loudest, busiest] = [most(levels), most(starts)];
  const within = (value: number) => Math.min(1, Math.max(0, value));
  return beats.map((_, i) => Math.round(50 * within(1 + (10 * Math.log10(levels[i]! / loudest + 1e-9)) / QUIET) + 50 * within(starts[i]! / busiest)));
}

/** What is heard every 10 ms. */
interface Heard {
  /** How much new sound begins, next to the half second around it. */
  strength: Float32Array;
  /** The same as it is. */
  rises: number[];
  power: number[];
}

/** How much louder each frequency band became compared with 10 ms before, summed, with the slow swell taken out. */
async function onsets(path: string, signal?: AbortSignal): Promise<Heard> {
  const window = Float64Array.from({ length: WINDOW }, (_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / WINDOW));
  const edges = Array.from({ length: BANDS + 1 }, (_, i) => Math.round(2 + (WINDOW / 2 - 3) * ((40 ** (i / BANDS) - 1) / 39)));
  const flux: number[] = [];
  const loud: number[] = [];
  const [re, im] = [new Float64Array(WINDOW), new Float64Array(WINDOW)];
  let before: Float64Array | null = null;
  let held = new Float64Array(0);
  for await (const chunk of samples(path, signal)) {
    const next = new Float64Array(held.length + Math.floor(chunk.length / 4));
    next.set(held);
    for (let i = held.length, at = 0; i < next.length; i++, at += 4) next[i] = (chunk[at]! + chunk[at + 1]! + chunk[at + 2]! + chunk[at + 3]!) / 131_072;
    let start = 0;
    for (; start + WINDOW <= next.length; start += HOP) {
      for (let i = 0; i < WINDOW; i++) {
        re[i] = next[start + i]! * window[i]!;
        im[i] = 0;
      }
      fft(re, im);
      const bands = new Float64Array(BANDS);
      let [rise, all] = [0, 0];
      for (let b = 0; b < BANDS; b++) {
        let power = 0;
        const [from, to] = [edges[b]!, Math.max(edges[b]! + 1, edges[b + 1]!)];
        for (let k = from; k < to; k++) power += re[k]! * re[k]! + im[k]! * im[k]!;
        all += power;
        bands[b] = Math.log10(1e-3 + power / (to - from));
        if (before) rise += Math.max(0, bands[b]! - before[b]!);
      }
      flux.push(rise);
      loud.push(all);
      before = bands;
    }
    held = next.slice(start);
  }
  // Only what stands out from the half second around it counts.
  const half = Math.round(PER_SECOND / 4);
  const sums = [0];
  for (const value of flux) sums.push(sums.at(-1)! + value);
  const out = Float32Array.from(flux, (value, i) => {
    const [a, b] = [Math.max(0, i - half), Math.min(flux.length, i + half + 1)];
    return Math.max(0, value - (sums[b]! - sums[a]!) / (b - a));
  });
  const spread = Math.sqrt(out.reduce((s, v) => s + v * v, 0) / Math.max(1, out.length)) || 1;
  return { strength: out.map((v) => v / spread), rises: flux, power: loud };
}

/** Frames per beat with fractions, or null when nothing repeats. People tap along at around 120, which settles half and double time. */
function tempo(strength: Float32Array): number | null {
  const longest = Math.ceil((60 / SLOWEST) * PER_SECOND) * 4;
  const mean = strength.reduce((s, v) => s + v, 0) / strength.length;
  // Widened, because a repeat rarely falls exactly on a frame.
  const level = soften(soften(strength)).map((v) => v - mean);
  const total = level.reduce((s, v) => s + v * v, 0) / level.length;
  const alike = Array.from({ length: Math.min(longest + 2, level.length - 1) }, (_, lag) => {
    let sum = 0;
    for (let i = lag; i < level.length; i++) sum += level[i]! * level[i - lag]!;
    return sum / (level.length - lag) / total;
  });
  const at = (lag: number) => {
    const i = Math.floor(lag);
    return (alike[i] ?? 0) + ((alike[i + 1] ?? 0) - (alike[i] ?? 0)) * (lag - i);
  };
  let [best, period] = [0, 0];
  for (let bpm = SLOWEST; bpm <= FASTEST; bpm *= 1.002) {
    const lag = (60 / bpm) * PER_SECOND;
    const favour = Math.exp(-0.5 * (Math.log2(bpm / 120) / 0.9) ** 2);
    const score = favour * (at(lag) + 0.5 * at(2 * lag) + 0.25 * at(4 * lag));
    if (score > best) [best, period] = [score, lag];
  }
  if (best < 0.35) return null;
  // Straight rhythms also repeat every one and a half beats. Then nothing happens halfway, but a lot at a third and two thirds.
  const strong = 0.6 * at(period);
  if (period / 1.5 >= (60 / FASTEST) * PER_SECOND && at(period / 2) < strong / 2 && at(period / 3) > strong && at((period * 2) / 3) > strong) return period / 1.5;
  return period;
}

const soften = (values: Float32Array): Float32Array => values.map((v, i) => 0.25 * (values[i - 1] ?? 0) + 0.5 * v + 0.25 * (values[i + 1] ?? 0));

/** The chain of moments that are both strong and one period apart. */
function track(strength: Float32Array, period: number): number[] {
  const smooth = soften(strength);
  const score = new Float64Array(smooth.length);
  const from = new Int32Array(smooth.length).fill(-1);
  const strict = 100;
  for (let i = 0; i < smooth.length; i++) {
    let [best, link] = [0, -1];
    for (let j = Math.max(0, Math.round(i - period * 2)); j <= i - period / 2; j++) {
      const value = score[j]! - strict * Math.log((i - j) / period) ** 2 * 0.1;
      if (value > best) [best, link] = [value, j];
    }
    score[i] = smooth[i]! + best;
    from[i] = link;
  }
  let end = score.length - 1;
  for (let i = Math.max(0, Math.floor(score.length - period)); i < score.length; i++) if (score[i]! > score[end]!) end = i;
  const chain: number[] = [];
  for (let i = end; i >= 0; i = from[i]!) chain.unshift(i);
  // A frame describes the window around its middle, and a sound is noticed when it enters that window.
  return chain.map((i) => centre(smooth, i) / PER_SECOND + LAG);
}

/** The top of a peak between two frames. */
function centre(values: Float32Array, i: number): number {
  const [a, b, c] = [values[i - 1] ?? 0, values[i]!, values[i + 1] ?? 0];
  const bend = a - 2 * b + c;
  return bend < 0 ? i + Math.max(-0.5, Math.min(0.5, (0.5 * (a - c)) / bend)) : i;
}

/** From the start of a frame to where a click inside it makes the biggest difference. Measured on click tracks. */
const LAG = (0.7 * WINDOW) / RATE;

function grid(beats: number[], duration: number): Pick<Beats, 'bpm' | 'beats'> {
  const n = beats.length;
  // Fitted a second time without the beats that were far off, such as those guessed in a quiet intro.
  let keep = beats.map((time, i) => ({ time, i }));
  let [step, start] = [0, 0];
  for (let round = 0; round < 2; round++) {
    const [mi, mt] = [keep.reduce((s, k) => s + k.i, 0) / keep.length, keep.reduce((s, k) => s + k.time, 0) / keep.length];
    step = keep.reduce((s, k) => s + (k.i - mi) * (k.time - mt), 0) / keep.reduce((s, k) => s + (k.i - mi) ** 2, 0);
    start = mt - step * mi;
    const near = keep.filter((k) => Math.abs(k.time - start - step * k.i) < 0.05);
    if (near.length >= n / 2) keep = near;
  }
  const off = keep.reduce((s, k) => s + Math.abs(k.time - start - step * k.i), 0) / keep.length;
  const steady = keep.length >= n * 0.8 && off < 0.02;
  const bpm = steady ? 60 / step : (60 * (n - 1)) / (beats[n - 1]! - beats[0]!);
  const times = steady ? Array.from({ length: Math.ceil((duration - (start % step)) / step) }, (_, i) => (start % step) + i * step) : beats;
  return { bpm: Math.round(bpm * 10) / 10, beats: times.filter((t) => t >= 0 && t < duration).map((t) => Math.round(t * 1000) / 1000) };
}

const half = WINDOW / 2;
const COS = Float64Array.from({ length: half }, (_, i) => Math.cos((-2 * Math.PI * i) / WINDOW));
const SIN = Float64Array.from({ length: half }, (_, i) => Math.sin((-2 * Math.PI * i) / WINDOW));

/** In place. Plain variables instead of pairs: this inner loop runs tens of millions of times per song. */
function fft(re: Float64Array, im: Float64Array): void {
  for (let i = 1, j = 0; i < WINDOW; i++) {
    let bit = WINDOW >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) {
      const x = re[i]!;
      re[i] = re[j]!;
      re[j] = x;
      const y = im[i]!;
      im[i] = im[j]!;
      im[j] = y;
    }
  }
  for (let size = 2; size <= WINDOW; size *= 2) {
    const step = WINDOW / size;
    const middle = size / 2;
    for (let at = 0; at < WINDOW; at += size) {
      for (let k = 0; k < middle; k++) {
        const a = at + k;
        const b = a + middle;
        const c = COS[k * step]!;
        const s = SIN[k * step]!;
        const x = re[b]! * c - im[b]! * s;
        const y = re[b]! * s + im[b]! * c;
        re[b] = re[a]! - x;
        im[b] = im[a]! - y;
        re[a] = re[a]! + x;
        im[a] = im[a]! + y;
      }
    }
  }
}
