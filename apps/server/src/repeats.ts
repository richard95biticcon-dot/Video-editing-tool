/**
 * Finds places in a piece of music that sound alike, so that a song can be made shorter or longer where nobody hears it: what
 * follows the one can follow the other as well. Every beat is described by how loud each pitch is in its four quarters. Two
 * places are as alike as the beats around them. Where a bar begins it is enough that the same instruments play, because there
 * the harmony changes anyway. How far two places are apart is then measured to a fraction of a sample.
 */
import { Fft, type Repeat, type Repeats } from '@cutroom/core';
import { setImmediate as breathe } from 'node:timers/promises';
import { SAMPLE_RATE, samples } from './sound';

/** Every second sample is enough: 12 kHz of sound. */
const RATE = SAMPLE_RATE / 2;
/** A sixth of a second: long enough to tell neighbouring keys of a piano apart. */
const WINDOW = 4096;
const QUARTERS = 4;
/** Longer pieces than this are recordings of a concert, not a song. Seconds. */
export const LONGEST = 1200;

/** From these pitches on: bass drum and bass, then every key of the piano, then cymbals and air. */
const EDGES = [40, 65, 100, 150, ...Array.from({ length: 41 }, (_, i) => 207.65 * 2 ** ((i - 0.5) / 12)), 2700, 3500, 4500, 6000, 8000, 11_000];
const BANDS = EDGES.length - 1;
/** Bands 4 to 43 are the keys of the piano: they tell of harmony and tune. The others carry the drums. */
const [KEYS, KEYS_END] = [4, 44];
/** Neighbouring keys taken together say which instruments play, whatever they play. */
const GROUP = 5;
const GROUPS = (KEYS_END - KEYS) / GROUP;
/** The bands of the drums are few, so each of them counts for more than a key, and a group for as many keys as it has. */
const DRUM = 3;

/** Decibels between two bands beyond which they are simply different. */
const APART = 18;
/** Beats on each side of a place that have to sound alike. The nearest count most. */
const AROUND = 4;
/** Decibels of difference that nobody hears, and that make another song of it. */
const [SAME, OTHER] = [0.8, 8];
/** The most a change of harmony at the start of a bar counts for, and in the middle of one. */
const [AT_BAR, AT_HALF] = [0.78, 0.66];

/** Places at least this alike are worth knowing. */
const LEAST = 0.45;
const PER_DISTANCE = 3;
const MOST = 360;

export async function findRepeats(path: string, beats: readonly number[], signal?: AbortSignal): Promise<Repeats | null> {
  const sound = await listen(path, signal);
  const extent = ending(sound);
  if (!extent) return null;
  const grid = beats.filter((t) => t < extent.end - 0.1);
  if (grid.length < 4 * AROUND) return { ...extent, bar: 4, one: 0, places: [] };
  const { alike, bar, one } = await compare(await describe(sound, grid, extent.end, signal), grid.length, signal);
  const places: Repeat[] = [];
  for (const { i, j, likeness } of choose(alike, grid.length, bar)) {
    const { shift, same } = align(sound, grid[i]!, grid[j]!);
    places.push({ a: grid[i]!, b: Math.round((grid[j]! + shift) * 1e5) / 1e5, likeness: Math.round(likeness * 100) / 100, same: Math.round(same * 100) / 100 });
    if (places.length % 32 === 0) await pause(signal);
  }
  return { ...extent, bar, one: grid[one]!, places };
}

/** Both ears together, at half the rate. */
async function listen(path: string, signal?: AbortSignal): Promise<Float32Array> {
  const pieces: Float32Array[] = [];
  let length = 0;
  for await (const chunk of samples(path, signal)) {
    const piece = new Float32Array(chunk.length >> 2);
    for (let i = 0, at = 0; i < piece.length; i++, at += 4) piece[i] = (chunk[at]! + chunk[at + 1]! + chunk[at + 2]! + chunk[at + 3]!) / 131_072;
    pieces.push(piece);
    length += piece.length;
  }
  const all = new Float32Array(length);
  pieces.reduce((at, piece) => (all.set(piece, at), at + piece.length), 0);
  return all;
}

/** Where the last sound has died away, and from where on it is so quiet that nobody misses the rest. */
function ending(sound: Float32Array): { fades: number; end: number } | null {
  const step = RATE / 50;
  const levels: number[] = [];
  for (let at = 0; at < sound.length; at += step) {
    let sum = 0;
    const to = Math.min(sound.length, at + step);
    for (let i = at; i < to; i++) sum += sound[i]! ** 2;
    levels.push(10 * Math.log10(1e-12 + sum / (to - at)));
  }
  const loud = [...levels].sort((a, b) => a - b)[Math.floor(levels.length * 0.95)] ?? -120;
  if (loud < -70) return null;
  const last = (below: number) => Math.min(sound.length / RATE, (levels.findLastIndex((level) => level > loud - below) + 1) / 50);
  return { fades: last(20), end: last(50) };
}

/** How loud each band is in every quarter of every beat, in decibels. What is far below the rest of the moment is not heard and counts as silence. */
async function describe(sound: Float32Array, beats: readonly number[], end: number, signal?: AbortSignal): Promise<Float32Array> {
  const fft = new Fft(WINDOW);
  const [re, im] = [new Float64Array(WINDOW), new Float64Array(WINDOW)];
  const hann = Float64Array.from({ length: WINDOW }, (_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / WINDOW));
  const bins = EDGES.map((hz) => (hz * WINDOW) / RATE);
  const out = new Float32Array(beats.length * QUARTERS * BANDS);
  for (let q = 0; q < beats.length * QUARTERS; q++) {
    const beat = Math.floor(q / QUARTERS);
    const from = beats[beat]!;
    const middle = from + (((q % QUARTERS) + 0.5) / QUARTERS) * ((beats[beat + 1] ?? Math.min(end, 2 * from - (beats[beat - 1] ?? from - 0.5))) - from);
    const start = Math.round(middle * RATE) - WINDOW / 2;
    for (let i = 0; i < WINDOW; i++) {
      re[i] = (sound[start + i] ?? 0) * hann[i]!;
      im[i] = 0;
    }
    fft.run(re, im);
    let loudest = 0;
    for (let b = 0; b < BANDS; b++) {
      let power = 0;
      // Bins on an edge belong to both sides in part, so that the narrow bands at the bottom are not empty.
      for (let k = Math.floor(bins[b]!); k <= bins[b + 1]!; k++) power += (re[k]! ** 2 + im[k]! ** 2) * Math.max(0, Math.min(k + 1, bins[b + 1]!) - Math.max(k, bins[b]!));
      out[q * BANDS + b] = power;
      loudest = Math.max(loudest, power);
    }
    const floor = Math.max(loudest * 1e-4, 1e-3);
    for (let b = 0; b < BANDS; b++) out[q * BANDS + b] = 10 * Math.log10(out[q * BANDS + b]! + floor);
    if (q % 64 === 63) await pause(signal);
  }
  return out;
}

async function pause(signal?: AbortSignal): Promise<void> {
  await breathe();
  signal?.throwIfAborted();
}

interface Compared {
  /** 0 to 1 for beat i carrying on at beat j, kept at i * n + j with i < j. */
  alike: Float32Array;
  bar: number;
  /** The first beat that begins a bar. */
  one: number;
}

async function compare(bands: Float32Array, n: number, signal?: AbortSignal): Promise<Compared> {
  const size = QUARTERS * BANDS;
  const groups = grouped(bands, n);
  /** Decibels between two beats: in every pitch, and in who plays. */
  const [apart, others] = [new Float32Array(n * n), new Float32Array(n * n)];
  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      let [drums, keys, players] = [0, 0, 0];
      for (let q = 0; q < QUARTERS; q++) {
        const [a, c] = [i * size + q * BANDS, j * size + q * BANDS];
        for (let b = 0; b < BANDS; b++) {
          const by = Math.min(APART, Math.abs(bands[a + b]! - bands[c + b]!));
          if (b >= KEYS && b < KEYS_END) keys += by;
          else drums += by;
        }
      }
      for (let g = 0; g < GROUPS; g++) players += Math.min(APART, Math.abs(groups[i * GROUPS + g]! - groups[j * GROUPS + g]!));
      const [struck, pitches] = [DRUM * (BANDS - KEYS_END + KEYS), KEYS_END - KEYS];
      apart[i * n + j] = ((DRUM * drums + keys) / QUARTERS) / (struck + pitches);
      others[i * n + j] = ((DRUM * drums) / QUARTERS + GROUP * players) / (struck + pitches);
    }
    if (i % 16 === 15) await pause(signal);
  }
  const alike = around(apart, n);
  const bar = barOf(alike, n);
  const one = downbeat(bands, n, bar);
  const players = around(others, n);
  for (let i = one; i < n; i += bar) {
    for (let j = i + bar / (bar === 4 ? 2 : 1); j < n; j += bar === 4 ? 2 : bar) alike[i * n + j] = Math.max(alike[i * n + j]!, players[i * n + j]! * ((j - i) % bar ? AT_HALF : AT_BAR));
  }
  return { alike, bar, one };
}

/** The keys of each beat in groups, in decibels. */
function grouped(bands: Float32Array, n: number): Float32Array {
  const out = new Float32Array(n * GROUPS);
  for (let i = 0; i < n; i++) {
    for (let g = 0; g < GROUPS; g++) {
      let power = 0;
      for (let q = 0; q < QUARTERS; q++) for (let k = 0; k < GROUP; k++) power += 10 ** (bands[(i * QUARTERS + q) * BANDS + KEYS + g * GROUP + k]! / 10);
      out[i * GROUPS + g] = 10 * Math.log10(power / QUARTERS);
    }
  }
  return out;
}

/** From decibels between single beats to how alike the music is around them. */
function around(apart: Float32Array, n: number): Float32Array {
  const out = new Float32Array(n * n);
  for (let i = 2; i < n - 1; i++) {
    for (let j = i + 1; j < n - 1; j++) {
      let [sum, weight] = [0, 0];
      for (let k = -Math.min(AROUND, i); k < Math.min(AROUND, n - j); k++) {
        const w = AROUND + 0.5 - Math.abs(k + 0.5);
        sum += w * apart[(i + k) * n + j + k]!;
        weight += w;
      }
      out[i * n + j] = Math.max(0, Math.min(1, 1 - (sum / weight - SAME) / (OTHER - SAME)));
    }
  }
  return out;
}

/** Three or four beats: the music comes back after whole bars more than after anything else. */
function barOf(alike: Float32Array, n: number): number {
  const after = (beats: number): number => {
    let sum = 0;
    for (let i = 0; i + beats < n; i++) sum += alike[i * n + i + beats]!;
    return sum / Math.max(1, n - beats);
  };
  const [three, four] = [[3, 6, 9, 15, 18, 21], [4, 8, 16, 20, 28, 32]].map((all) => all.reduce((sum, beats) => sum + after(beats), 0));
  return three! > four! * 1.05 ? 3 : 4;
}

/** The first beat of a bar is where the harmony changes: what sounded for two beats is followed by something else for two beats. */
function downbeat(bands: Float32Array, n: number, bar: number): number {
  const span = 2 * QUARTERS;
  /** Loudness of a key over two beats. */
  const over = (from: number, b: number): number => {
    let power = 0;
    for (let q = from; q < from + span; q++) power += 10 ** (bands[q * BANDS + b]! / 10);
    return 10 * Math.log10(power / span);
  };
  const changes = Array.from({ length: bar }, () => ({ sum: 0, count: 0 }));
  for (let i = 2; i < n - 1; i++) {
    const at = changes[i % bar]!;
    for (let b = 1; b < KEYS_END; b++) at.sum += Math.min(APART, Math.abs(over(i * QUARTERS, b) - over(i * QUARTERS - span, b)));
    at.count++;
  }
  const means = changes.map(({ sum, count }) => sum / Math.max(1, count));
  return means.indexOf(Math.max(...means));
}

interface Pair {
  i: number;
  j: number;
  likeness: number;
}

/** For every distance the few best places, a bar and more apart from each other. */
function choose(alike: Float32Array, n: number, bar: number): Pair[] {
  const found: (Pair & { worth: number })[] = [];
  for (let distance = 2; distance < n; distance++) {
    const all = Array.from({ length: n - distance }, (_, i) => ({ i, j: i + distance, likeness: alike[i * n + i + distance]! })).filter((p) => p.likeness >= LEAST).sort((a, b) => b.likeness - a.likeness);
    const picked: Pair[] = [];
    for (const pair of all) {
      if (picked.length === PER_DISTANCE) break;
      if (picked.some((p) => Math.abs(p.i - pair.i) < bar * 2)) continue;
      picked.push(pair);
      found.push({ ...pair, worth: pair.likeness + (distance % bar ? 0 : 0.15) - 0.1 * (picked.length - 1) });
    }
  }
  return found.sort((a, b) => b.worth - a.worth).slice(0, MOST).sort((a, b) => a.i - b.i || a.j - b.j);
}

/** Seconds either place may lie off its beat. */
const OFF = 0.012;
/** Samples taken together in the first, coarse search. */
const COARSE = 8;

/** How far the second place has to move so that both run in step, and how much they are the same sound there. */
function align(sound: Float32Array, a: number, b: number): { shift: number; same: number } {
  const reach = Math.ceil((OFF * RATE) / COARSE) * COARSE;
  const length = Math.round((0.5 * RATE) / COARSE) * COARSE;
  const [from, to] = [Math.round(a * RATE), Math.round(b * RATE)];
  const before = Math.round(0.15 * RATE);
  const one = cut(sound, from - before, length);
  const two = cut(sound, to - before - reach, length + 2 * reach);
  // Pitches repeat every few milliseconds, so of two that fit equally well the nearer one is meant.
  const rough = best(thin(one), thin(two), 0, (2 * reach) / COARSE, (s) => (0.1 * Math.abs(s - reach / COARSE)) / (reach / COARSE)) * COARSE;
  const top = best(one, two, Math.max(1, rough - COARSE), Math.min(2 * reach - 1, rough + COARSE));
  const [l, middle, r] = [top - 1, top, top + 1].map((s) => likeness(one, two, s)) as [number, number, number];
  const bend = l - 2 * middle + r;
  const fraction = bend < 0 ? Math.max(-0.5, Math.min(0.5, (0.5 * (l - r)) / bend)) : 0;
  const same = Math.max(0, middle);
  return { shift: same > 0.4 ? (to - from + top - reach + fraction) / RATE - (b - a) : 0, same };
}

function cut(sound: Float32Array, from: number, length: number): Float32Array {
  const out = new Float32Array(length);
  const start = Math.max(0, from);
  out.set(sound.subarray(start, Math.max(start, from + length)), start - from);
  return out;
}

const thin = (sound: Float32Array): Float32Array =>
  Float32Array.from({ length: sound.length / COARSE }, (_, i) => {
    let sum = 0;
    for (let k = 0; k < COARSE; k++) sum += sound[i * COARSE + k]!;
    return sum;
  });

/** The shift between two bounds at which `one` lies best on `two`. */
function best(one: Float32Array, two: Float32Array, from: number, to: number, doubt?: (shift: number) => number): number {
  let [shift, most] = [from, -Infinity];
  for (let s = from; s <= to; s++) {
    const value = likeness(one, two, s) - (doubt?.(s) ?? 0);
    if (value > most) [shift, most] = [s, value];
  }
  return shift;
}

/** 1 when both waves are the same apart from their loudness, 0 when they have nothing in common. */
function likeness(one: Float32Array, two: Float32Array, shift: number): number {
  let xy = 0;
  let xx = 1e-9;
  let yy = 1e-9;
  for (let i = 0, k = shift; i < one.length; i++, k++) {
    const x = one[i]!;
    const y = two[k]!;
    xy += x * y;
    xx += x * x;
    yy += y * y;
  }
  return xy / Math.sqrt(xx * yy);
}
