/** Which files show or play the same thing. Works on a few numbers per file that survive another size, another encoder and a little more light. */
import type { Asset, Peaks } from '@cutroom/core';

/** One picture in short: where it gets lighter or darker, and what colour its parts have. */
export interface Mark {
  /** -1, 0 or 1 for every step to the right and down in a grid of 9 by 9. */
  steps: Int8Array;
  /** How far red and blue are from green in 3 by 3 parts. */
  tint: Float32Array;
  /** How light it is from 0 to 1 in many small parts, for things as small as a line of text. */
  grey: Float32Array;
  /** Share of steps where anything changes. A black or plain picture has none and looks like any other of its kind. */
  detail: number;
}

const SIDE = 9;
const FINE = 24;
/** A smaller step is noise. */
const NOISE = 4 / 255;

type Pixels = Pick<ImageData, 'data' | 'width' | 'height'>;

/** The average colour of every part of a picture that is split into `side` by `side`. See-through pixels count as grey. */
function averages({ data, width, height }: Pixels, side: number): Float32Array {
  const out = new Float32Array(side * side * 3);
  for (let row = 0; row < side; row++) for (let col = 0; col < side; col++) {
    const [x0, x1, y0, y1] = [col, col + 1, row, row + 1].map((n, i) => Math.floor((n / side) * (i < 2 ? width : height))) as [number, number, number, number];
    let [r, g, b, n] = [0, 0, 0, 0];
    for (let y = y0; y < Math.max(y1, y0 + 1); y++) for (let x = x0; x < Math.max(x1, x0 + 1); x++) {
      const i = (y * width + x) * 4;
      const a = data[i + 3]! / 255;
      r += data[i]! * a + 128 * (1 - a);
      g += data[i + 1]! * a + 128 * (1 - a);
      b += data[i + 2]! * a + 128 * (1 - a);
      n++;
    }
    out.set([r / n, g / n, b / n], (row * side + col) * 3);
  }
  return out;
}

const greyOf = (colours: Float32Array): Float32Array => Float32Array.from({ length: colours.length / 3 }, (_, i) => (0.299 * colours[i * 3]! + 0.587 * colours[i * 3 + 1]! + 0.114 * colours[i * 3 + 2]!) / 255);

export function markOf(picture: Pixels): Mark {
  const coarse = greyOf(averages(picture, SIDE));
  const steps = new Int8Array(2 * SIDE * (SIDE - 1));
  let at = 0;
  const step = (a: number, b: number): void => { steps[at++] = coarse[b]! - coarse[a]! > NOISE ? 1 : coarse[a]! - coarse[b]! > NOISE ? -1 : 0; };
  for (let i = 0; i < SIDE; i++) for (let j = 0; j < SIDE - 1; j++) {
    step(i * SIDE + j, i * SIDE + j + 1);
    step(j * SIDE + i, (j + 1) * SIDE + i);
  }
  const parts = averages(picture, 3);
  const tint = Float32Array.from({ length: 18 }, (_, i) => (parts[Math.floor(i / 2) * 3 + (i % 2) * 2]! - parts[Math.floor(i / 2) * 3 + 1]!) / 255);
  return { steps, tint, grey: greyOf(averages(picture, FINE)), detail: steps.reduce((n, s) => n + Math.abs(s), 0) / steps.length };
}

const distance = (a: ArrayLike<number>, b: ArrayLike<number>): number => { let sum = 0; for (let i = 0; i < a.length; i++) sum += Math.abs(a[i]! - b[i]!); return sum / a.length; };

/** The largest change of one small part, once the light of the whole picture is evened out. A line of text makes one, another encoder does not. */
export function change(a: Mark, b: Mark): number {
  const mean = (grey: Float32Array): number => grey.reduce((sum, v) => sum + v, 0) / grey.length;
  const shift = mean(a.grey) - mean(b.grey);
  return a.grey.reduce((most, v, i) => Math.max(most, Math.abs(v - b.grey[i]! - shift)), 0);
}

/** 0 for the same picture, around 1 for two that have nothing to do with each other. */
export function apart(a: Mark, b: Mark): number {
  // Without shapes, only the light and the colour are left to compare. A few words on black are not the same as black.
  if (Math.max(a.detail, b.detail) < 0.08) return Math.min(1, (distance(a.grey, b.grey) + distance(a.tint, b.tint)) * 12 + change(a, b) * 2);
  return Math.min(1, distance(a.steps, b.steps) * 1.6 + distance(a.tint, b.tint) * 4);
}

const SAME = 0.12;
const ALIKE = 0.34;
/** Measured on footage: another size, encoder or frame rate changes a small part by up to 0.02, a line of small print by 0.07 and a stronger look by 0.1. */
const UNTOUCHED = 0.045;
const SAME_SOUND = 0.04;

/** What is known about a file: some of its pictures, and how loud it is over time. */
export interface Look {
  asset: Asset;
  /** At the same shares of its length for every file. Each has the pictures right before and after that moment, because files with the same content are rarely equally long to the frame. */
  marks: Mark[][];
  /** 64 numbers from 0 to 1. Missing when there is nothing to hear. */
  loudness?: number[];
}

/** How loud a sound is in 64 equal parts, the loudest being 1. */
export function outline({ data }: Pick<Peaks, 'data'>): number[] {
  const levels = Array.from({ length: 64 }, (_, i) => {
    let loudest = 0;
    for (let at = Math.floor((i / 64) * data.length); at < Math.floor(((i + 1) / 64) * data.length); at++) loudest = Math.max(loudest, data[at]!);
    return loudest;
  });
  const most = Math.max(...levels) || 1;
  return levels.map((l) => l / most);
}

/** The same file, the same content in another file, or nearly the same: another take, or a version with something changed. */
export type Relation = 'copy' | 'same' | 'alike';

/** What the second file is to the first. Null when they have nothing to do with each other. */
export function relation(a: Look, b: Look): Relation | null {
  if (a.asset.kind !== b.asset.kind) return null;
  const long = Math.max(a.asset.duration, b.asset.duration);
  const equallyLong = Math.abs(a.asset.duration - b.asset.duration) <= Math.max(0.12, long * 0.01);
  const sameSound = a.loudness && b.loudness ? distance(a.loudness, b.loudness) < SAME_SOUND : a.loudness === b.loudness;
  const twice = a.asset.sizeBytes === b.asset.sizeBytes ? 'copy' : 'same';
  if (a.asset.kind === 'audio') return a.loudness && equallyLong && sameSound ? twice : null;
  if (!a.marks.length || a.marks.length !== b.marks.length) return null;
  const shape = (asset: Asset): number => asset.width / asset.height || 1;
  const sameShape = Math.abs(Math.log(shape(a.asset) / shape(b.asset))) < 0.03;
  if (!sameShape) return null;
  const nearest = (measure: (x: Mark, y: Mark) => number) => (these: Mark[], i: number): number => Math.min(...these.flatMap((x) => b.marks[i]!.map((y) => measure(x, y))));
  const far = a.marks.map(nearest(apart)).sort((x, y) => x - y);
  const middle = far[Math.floor(far.length / 2)]!;
  if (equallyLong && sameSound && middle < SAME && far.at(-1)! < ALIKE && a.marks.every((these, i) => nearest(change)(these, i) < UNTOUCHED)) return twice;
  // Two pictures of one thing are nothing to clear up: products are photographed from every side.
  return a.asset.kind === 'video' && middle < ALIKE ? 'alike' : null;
}

export interface Group {
  /** The best one first. */
  members: { id: string; is: Relation | null }[];
}

/** Which of several files with the same content one would keep: what is in use, what somebody marked, then the better picture. */
const better = (used: ReadonlySet<string>) => ({ asset: a }: Look, { asset: b }: Look): number =>
  Number(used.has(b.id)) - Number(used.has(a.id))
  || Number(b.favorite ?? false) - Number(a.favorite ?? false)
  || b.width * b.height - a.width * a.height
  || (Math.abs(a.duration - b.duration) > 0.12 ? b.duration - a.duration : 0)
  || b.sizeBytes - a.sizeBytes
  || a.createdAt - b.createdAt;

/** Files that belong together, each with what it is to the one worth keeping. A file is in one group at most. Those with a file that is there twice come first. */
export function groupAlike(looks: readonly Look[], used: ReadonlySet<string>): Group[] {
  const groups: { head: Look; members: Group['members'] }[] = [];
  for (const look of [...looks].sort(better(used))) {
    const fitting = groups.map((group) => ({ group, is: relation(group.head, look) })).filter((g) => g.is);
    const best = fitting.find((g) => g.is !== 'alike') ?? fitting[0];
    if (best) best.group.members.push({ id: look.asset.id, is: best.is });
    else groups.push({ head: look, members: [{ id: look.asset.id, is: null }] });
  }
  const again = ({ members }: Group): boolean => members.some((m) => m.is === 'copy' || m.is === 'same');
  return groups.filter((g) => g.members.length > 1).map(({ members }) => ({ members })).sort((a, b) => Number(again(b)) - Number(again(a)));
}
