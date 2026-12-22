/** Turns faces found in single frames into people that keep their place in the list, and says whose mouth is moving. */
import type { FaceBox } from '@cutroom/core';

/** One face in one frame. `open` says how far the mouth is open, 0..1, when it was looked at. */
export interface Face {
  x: number;
  y: number;
  w: number;
  h: number;
  score: number;
  open?: number;
}

/** Two boxes are the same face when they cover each other by this much of both. */
const SAME = 0.35;

export function overlap(a: Face, b: Face): number {
  const w = Math.min(a.x + a.w / 2, b.x + b.w / 2) - Math.max(a.x - a.w / 2, b.x - b.w / 2);
  const h = Math.min(a.y + a.h / 2, b.y + b.h / 2) - Math.max(a.y - a.h / 2, b.y - b.h / 2);
  const shared = Math.max(0, w) * Math.max(0, h);
  return shared / (a.w * a.h + b.w * b.h - shared || 1);
}

/** The same face is often found in the whole frame and again in a part of it. The surest find of each stays. */
export function distinct(faces: readonly Face[]): Face[] {
  const kept: Face[] = [];
  for (const face of [...faces].sort((a, b) => b.score - a.score)) if (kept.every((other) => overlap(face, other) < SAME)) kept.push(face);
  return kept;
}

interface Person {
  /** By sample. */
  faces: Map<number, Face>;
  last: number;
}

/** A face may be missed for this many samples and still be the same person. */
const PATIENCE = 3;

/** Follows everybody through one shot, from sample `from` up to but not including `to`. */
function follow(samples: readonly Face[][], from: number, to: number): Person[] {
  const people: Person[] = [];
  for (let i = from; i < to; i++) {
    const free = new Set(samples[i]!);
    const near = people
      .filter((p) => i - p.last <= PATIENCE)
      .flatMap((person) => {
        const { x, y, w, h } = person.faces.get(person.last)!;
        return [...free].map((face) => ({ person, face, off: Math.hypot((face.x - x) / Math.max(w, face.w), (face.y - y) / Math.max(h, face.h)) + Math.abs(Math.log(face.w / w)) }));
      })
      .filter(({ off }) => off < 1.2)
      .sort((a, b) => a.off - b.off);
    for (const { person, face } of near) {
      if (person.last === i || !free.has(face)) continue;
      free.delete(face);
      person.faces.set(i, face);
      person.last = i;
    }
    for (const face of free) people.push({ faces: new Map([[i, face]]), last: i });
  }
  // Something seen only once in a longer shot was a pattern on the wall.
  return people.filter((p) => p.faces.size > 1 || to - from < 3);
}

/** Fills the samples in between where the face was missed, along a straight line. */
function filled({ faces, last }: Person): Map<number, Face> {
  const out = new Map(faces);
  let before = [...faces.keys()][0]!;
  for (let i = before + 1; i <= last; i++) {
    if (!faces.has(i)) continue;
    const [a, b] = [faces.get(before)!, faces.get(i)!];
    for (let k = before + 1; k < i; k++) {
      const t = (k - before) / (i - before);
      const mix = (key: 'x' | 'y' | 'w' | 'h') => a[key] + (b[key] - a[key]) * t;
      out.set(k, { x: mix('x'), y: mix('y'), w: mix('w'), h: mix('h'), score: 0 });
    }
    before = i;
  }
  return out;
}

const round = (v: number): number => Math.round(v * 10_000) / 10_000;

/** `cuts` holds the samples at which a new shot begins. Within a shot everybody keeps their place, largest first. */
export function trackFaces(samples: readonly Face[][], cuts: readonly number[]): FaceBox[][] {
  const out: FaceBox[][] = samples.map(() => []);
  const starts = [...new Set([0, ...cuts])].filter((i) => i < samples.length).sort((a, b) => a - b);
  starts.forEach((from, s) => {
    const to = starts[s + 1] ?? samples.length;
    const people = follow(samples, from, to).map(filled);
    const size = (faces: Map<number, Face>) => [...faces.values()].reduce((sum, f) => sum + f.w * f.h, 0) / (to - from);
    people.sort((a, b) => size(b) - size(a));
    for (const faces of people) {
      for (const [i, face] of faces) {
        // A talking mouth opens and closes all the time. An open one that stays open, as in a smile, says nothing.
        const near = [i - 2, i - 1, i, i + 1, i + 2].map((k) => faces.get(k)?.open);
        const moves = near.slice(1).flatMap((open, k) => (open === undefined || near[k] === undefined ? [] : [Math.abs(open - near[k]!)]));
        const talk = moves.length ? Math.min(1, Math.max(0, (moves.reduce((sum, m) => sum + m, 0) / moves.length - 0.01) * 5)) : undefined;
        // The mean of three samples takes the trembling out of a box.
        const around = [faces.get(i - 1), face, faces.get(i + 1)].filter((f) => f !== undefined);
        const mean = (key: 'x' | 'y' | 'w' | 'h') => round(around.length === 3 ? around.reduce((sum, f) => sum + f[key], 0) / 3 : face[key]);
        out[i]!.push({ x: mean('x'), y: mean('y'), w: mean('w'), h: mean('h'), ...(talk === undefined ? {} : { talk: round(talk) }) });
      }
    }
  });
  return out;
}
