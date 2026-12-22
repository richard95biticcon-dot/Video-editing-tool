/**
 * Faces are looked for a few times a second. This fills in the frames between: the points in a face say how it moved, and
 * every look puts right what adds up. One look earlier and later than it was found, too, because a face does not wait to be
 * looked at before it comes in.
 */
import type { Appearance, Sighting } from '@cutroom/core';
import { moved, type Pyramid } from './flow';
import { moveOf, type Place } from './tracker';

interface Frame {
  t: number;
  picture: Pyramid;
  /** The first of another shot. */
  cut: boolean;
}

interface Way {
  /** How far it went since the first frame, and how much it grew, by its points alone. */
  t: number;
  x: number;
  y: number;
  grown: number;
}

/** Points in one face are enough at this number, and faces beyond this many are followed along straight lines. */
const POINTS = 32;
const MOST_FACES = 6;
/** Seconds over which looks are averaged. Each of them trembles, and lags behind when the face is quick. */
const STEADY = 0.8;

/** Everything about the box of a face at a moment between two looks, along a straight line. */
function onLine(seen: Appearance['seen'], t: number): { x: number; y: number; w: number; h: number } {
  const next = seen.findIndex((s) => s.t > t);
  if (next === 0) return seen[0]!.box;
  if (next < 0) return seen[seen.length - 1]!.box;
  const [a, b] = [seen[next - 1]!, seen[next]!];
  const p = (t - a.t) / (b.t - a.t);
  const mix = (key: 'x' | 'y' | 'w' | 'h') => a.box[key] + (b.box[key] - a.box[key]) * p;
  return { x: mix('x'), y: mix('y'), w: mix('w'), h: mix('h') };
}

export class Trails {
  private readonly ways: Way[][];
  /** Where each face lies beside its way, in pixels, by the looks so far. */
  private readonly beside: { x: number; y: number }[];
  /** The last frames, for going back from where a face was found first. */
  private recent: Frame[] = [];

  /** `every` is the time between two looks. */
  constructor(
    private readonly people: readonly Appearance[],
    private readonly every: number,
  ) {
    this.ways = people.map(() => []);
    this.beside = people.map(() => ({ x: 0, y: 0 }));
  }

  /** Frames have to come in order, without gaps while anybody is there. */
  add(frame: Frame): void {
    if (frame.cut) this.recent = [];
    const before = this.recent[this.recent.length - 1];
    this.recent = [...this.recent.filter((f) => f.t > frame.t - this.every - 0.02), frame];
    const here = this.people.flatMap(({ seen }, i) => (frame.t >= seen[0]!.t - 1e-3 && frame.t <= seen[seen.length - 1]!.t + this.every ? [i] : []));
    here.forEach((i, order) => {
      const way = this.ways[i]!;
      const last = way[way.length - 1];
      if (!last) this.begin(i, frame, order < MOST_FACES);
      // Whoever was gone at a cut does not come back after it.
      else if (before && last.t === before.t) way.push(this.step(i, last, before, frame, order < MOST_FACES));
    });
  }

  /** From the first look back through the frames before it. */
  private begin(i: number, first: Frame, closely: boolean): void {
    const { width, height } = first.picture[0]!;
    const { x, y } = this.people[i]!.seen[0]!.box;
    this.beside[i] = { x: x * width, y: y * height };
    const way: Way[] = [{ t: first.t, x: 0, y: 0, grown: 0 }];
    for (let k = this.recent.length - 2; k >= 0; k--) way.unshift(this.step(i, way[0]!, this.recent[k + 1]!, this.recent[k]!, closely));
    this.ways[i] = way;
  }

  private step(i: number, last: Way, from: Frame, to: Frame, closely: boolean): Way {
    const { seen } = this.people[i]!;
    const { width, height } = from.picture[0]!;
    const [a, b] = [onLine(seen, from.t), onLine(seen, to.t)];
    const line = { x: (b.x - a.x) * width, y: (b.y - a.y) * height };
    const beside = this.beside[i]!;
    let { x, y } = last;
    // Before the first look and after the last one there is nothing to learn from.
    if (from.t >= seen[0]!.t && from.t <= seen[seen.length - 1]!.t) {
      const off = { x: a.x * width - x - beside.x, y: a.y * height - y - beside.y };
      // The looks tremble, so each of them counts a little. Far off, the way has lost the face and goes on from them.
      if (Math.hypot(off.x, off.y) > a.w * width * 0.8) [x, y] = [x + off.x, y + off.y];
      else [beside.x, beside.y] = [beside.x + off.x * 0.08, beside.y + off.y * 0.08];
    }
    const place: Place = { x: x + beside.x, y: y + beside.y, width: a.w * width, height: a.h * height, turn: 0 };
    const found = closely ? moveOf(from.picture, to.picture, place, { guess: line, most: POINTS }) : null;
    if (!found || found.sure < 0.3) return { t: to.t, x: x + line.x, y: y + line.y, grown: last.grown + Math.log(b.w / a.w) };
    const now = moved(found.move, place);
    return { t: to.t, x: x + now.x - place.x, y: y + now.y - place.y, grown: last.grown + Math.log(Math.hypot(found.move.a, found.move.b)) };
  }

  /** Where everybody was in every frame, in fractions of the picture. */
  finish({ width, height }: { width: number; height: number }): Sighting[][] {
    return this.people.map(({ seen }, i) => {
      const way = this.ways[i]!;
      const at = (t: number): Way => way.reduce((best, now) => (Math.abs(now.t - t) < Math.abs(best.t - t) ? now : best), way[0]!);
      // What lies between a look and the way only changes slowly: the rest of it is the trembling of the looks.
      const off = seen.filter((s) => way.length && s.t >= way[0]!.t - 1e-3 && s.t <= way[way.length - 1]!.t + 1e-3).map(({ t, box }) => {
        const w = at(t);
        return { t, box: { x: box.x * width - w.x, y: box.y * height - w.y, w: Math.log(box.w) - w.grown, h: Math.log(box.h) - w.grown } };
      });
      if (!off.length) return [];
      const calm = off.map(({ t }) => {
        const near = off.map((o) => ({ box: o.box, weight: Math.exp(-(((o.t - t) / STEADY) ** 2) / 2) })).filter(({ weight }) => weight > 0.02);
        const total = near.reduce((sum, { weight }) => sum + weight, 0);
        const mean = (key: 'x' | 'y' | 'w' | 'h') => near.reduce((sum, { weight, box }) => sum + weight * box[key], 0) / total;
        return { t, box: { x: mean('x'), y: mean('y'), w: mean('w'), h: mean('h') } };
      });
      return way.map((w) => {
        const o = onLine(calm, w.t);
        return { t: w.t, x: (w.x + o.x) / width, y: (w.y + o.y) / height, width: Math.exp(o.w + w.grown), height: Math.exp(o.h + w.grown), turn: 0 };
      });
    });
  }
}
