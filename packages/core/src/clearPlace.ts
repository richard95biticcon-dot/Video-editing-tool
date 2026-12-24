/** Where something can stand in the frame for as long as it is shown: clear of faces, words, the product and what the apps draw over a video. */
import { overlap, roughBox, upright } from './boxes';
import { clipAtFrame, halfway } from './evaluate';
import type { Box } from './layout';
import { lookedAt } from './photos';
import { areaFor } from './safe';
import { AIR, AWAY, covering, freeHeight, photoBehind, SEEN, shownPart, thingsAt, type InFrame, type Kind, type Moment } from './standing';
import { exactFps } from './time';
import type { Clip, Project, Sequence } from './types';

type Where = Pick<Project, 'assets' | 'sequences' | 'brand' | 'kind' | 'ad' | 'clip'>;

/** What is to be placed: from when, for how long (frames), and its size in pixels of the frame. */
export interface Wanted {
  start: number;
  duration: number;
  cx: number;
  width: number;
  height: number;
}

/** So many times at most it is looked what is there, and at least so often in a second. */
const MOST = 12;
const PER_SECOND = 2;

function looksAt(seq: Sequence, { start, duration }: Pick<Wanted, 'start' | 'duration'>): number[] {
  const looks = Math.max(1, Math.min(MOST, Math.ceil((duration / exactFps(seq.fps)) * PER_SECOND)));
  return Array.from({ length: looks }, (_, i) => start + Math.floor(((i + 0.5) / looks) * duration));
}

/** What stands in the frame while something is shown there, and how large that is itself. */
export function momentsOf(project: Where, seq: Sequence, wanted: Wanted, except: ReadonlySet<string>, kinds: readonly Kind[] = SEEN): Moment[] {
  const { width, height } = wanted;
  return looksAt(seq, wanted).map((frame) => ({ things: thingsAt(project, seq, frame, { except, kinds }), size: { width, height: height + 2 * AIR * seq.height }, weight: 1 }));
}

/** The same, and what a photo behind it shows then. That is no fault either, there are only better places, and nobody can say so of a film. */
const allMoments = (project: Where, seq: Sequence, wanted: Wanted, except: ReadonlySet<string>): Moment[] => {
  const frames = looksAt(seq, wanted);
  return momentsOf(project, seq, wanted, except, [...SEEN, 'hair']).map((moment, i) => {
    const photo = photoBehind(project, seq, frames[i]!);
    return { ...moment, hides: photo ? lookedAt(photo.clip, photo.asset, seq).hides : undefined };
  });
};

const tidy = (v: number): number => Math.round(v * 1000) / 1000;

/** The height nearest to `wish` at which it covers as little as possible. Heights are fractions of the frame from its middle, like those of a clip. */
export const clearPlace = (project: Where, seq: Sequence, wanted: Wanted, wish: number, except: ReadonlySet<string> = new Set()): number =>
  spotFor(project, seq, wanted, wish, [wanted.cx], except).y;

/** The same, and in a wide frame also at its sides, when it covers less there. */
export const clearSpot = (project: Where, seq: Sequence, wanted: Wanted, wish: number, except: ReadonlySet<string> = new Set()): { x: number; y: number } => {
  const area = areaFor(project, seq);
  const half = wanted.width / 2 + SIDE * seq.width;
  const sides = seq.width > seq.height * 1.2 ? [(area?.left ?? 0) * seq.width + half, (1 - (area?.right ?? 0)) * seq.width - half] : [];
  return spotFor(project, seq, wanted, wish, [wanted.cx, ...sides], except);
};

/** The first of these columns is where one expects it. Another has to be this much better. */
const BESIDE = 0.02;
/** Between something at the side of the frame and its edge, as a part of the width. */
const SIDE = 0.04;

function spotFor(project: Where, seq: Sequence, wanted: Wanted, wish: number, columns: readonly number[], except: ReadonlySet<string>): { x: number; y: number } {
  const [area, half] = [areaFor(project, seq), wanted.height / 2];
  const [from, to] = [(area?.top ?? 0) * seq.height + half, (1 - (area?.bottom ?? 0)) * seq.height - half];
  const placed = (cx: number, cy: number) => ({ x: tidy(cx / seq.width - 0.5), y: tidy(cy / seq.height - 0.5) });
  if (from >= to) return placed(columns[0]!, (from + to) / 2);
  const inside = Math.min(to, Math.max(from, (0.5 + wish) * seq.height));
  const moments = allMoments(project, seq, wanted, except);
  const tried = columns.map((cx, i) => {
    const cy = freeHeight(moments, { wish: inside, from, to, cx }, seq);
    return { cx, cy, cost: covering(moments, cx, cy) + (AWAY * Math.abs(cy - inside)) / seq.height + (i ? BESIDE : 0) };
  });
  const { cx, cy } = tried.reduce((best, one) => (one.cost < best.cost - 1e-6 ? one : best));
  return placed(cx, cy);
}

/** Two things whose edges only touch are not in each other's way. */
const TOUCH = 0.03;

/** The first of these places at which it covers as little as possible. They are given as the middle of the thing, in fractions of the frame from its middle. */
export function clearestOf<P extends { x: number; y: number }>(project: Where, seq: Sequence, wanted: Omit<Wanted, 'cx'>, places: readonly P[], except: ReadonlySet<string> = new Set()): P {
  const moments = momentsOf(project, seq, { ...wanted, cx: 0 }, except);
  const tried = places.map((place) => ({ place, on: Math.max(0, covering(moments, (0.5 + place.x) * seq.width, (0.5 + place.y) * seq.height) - TOUCH) }));
  return tried.reduce((best, one) => (one.on < best.on ? one : best)).place;
}

/** How much of the time something spends on top of what should be seen, 0 to 1, when it stands at this height. */
export const inTheWay = (project: Where, seq: Sequence, wanted: Wanted, y: number, except: ReadonlySet<string> = new Set()): number =>
  covering(momentsOf(project, seq, wanted, except), wanted.cx, (0.5 + y) * seq.height);

/** A difference in how much of something is covered that can be seen. */
export const COVERS_MORE = 0.05;

/** How badly things that belong together stand where they are now, 0 to 1: on what should be seen, and on what a photo behind them shows. */
export function standsBadly(project: Where, seq: Sequence, clips: readonly Clip[]): number {
  const taken = takenByAll(project, seq, clips);
  return taken ? covering(allMoments(project, seq, taken, new Set(clips.map((c) => c.id))), taken.cx, (0.5 + taken.y) * seq.height) : 0;
}

/** Where a clip is seen, without the empty edges of a cut-out. */
function seenAs(project: Where, seq: Sequence, clip: Clip): Box | null {
  const box = clip.kind === 'image' ? shownPart(project, seq, clip) : roughBox(project, seq, clip);
  return box && upright(box);
}

/** What a clip that is there already takes up. For one that moves, halfway through its time. Null for one without a size. */
export function takenBy(project: Where, seq: Sequence, clip: Clip): (Wanted & { y: number }) | null {
  const box = seenAs(project, seq, halfway(clip));
  if (!box) return null;
  const { cx, cy, width, height } = box;
  return { start: clip.start, duration: clip.duration, cx, width, height, y: cy / seq.height - 0.5 };
}

/** What several clips take up as one thing. */
export function takenByAll(project: Where, seq: Sequence, clips: readonly Clip[]): (Wanted & { y: number }) | null {
  const all = clips.flatMap((clip) => takenBy(project, seq, clip) ?? []);
  if (all.length < 2) return all[0] ?? null;
  const [from, to] = [Math.min(...all.map((a) => a.start)), Math.max(...all.map((a) => a.start + a.duration))];
  const [left, right] = [Math.min(...all.map((a) => a.cx - a.width / 2)), Math.max(...all.map((a) => a.cx + a.width / 2))];
  const half = (a: { height: number }) => a.height / seq.height / 2;
  const [top, bottom] = [Math.min(...all.map((a) => a.y - half(a))), Math.max(...all.map((a) => a.y + half(a)))];
  return { start: from, duration: to - from, cx: (left + right) / 2, width: right - left, height: (bottom - top) * seq.height, y: (top + bottom) / 2 };
}

/** Eyes, nose and mouth, from the forehead to the lips. One line of text hides the eyes, although that is a small part of a face. */
const FEATURES = [[0.3, 0.55], [0.55, 0.78], [0.78, 1]] as const;
const partsOf = ({ what, box }: InFrame): Box[] =>
  (what === 'face' ? FEATURES.map(([from, to]) => ({ ...box, cy: box.cy + ((from + to) / 2 - 0.5) * box.height, height: (to - from) * box.height })) : [box]);

/** How much a clip hides of things of this kind: the most of any of them, or of the eyes, the nose or the mouth of a face, and for how much of its time. */
export function coveredBy(project: Where, seq: Sequence, clip: Clip, kinds: readonly Kind[]): { share: number; time: number } {
  const area = ({ width, height }: Box) => width * height;
  const hidden = (part: Box, box: Box) => (overlap(part, box) * Math.min(area(part), area(box))) / area(part);
  const moments = looksAt(seq, clip).map((frame) => {
    const box = seenAs(project, seq, clipAtFrame(clip, frame - clip.start));
    return box ? Math.max(0, ...thingsAt(project, seq, frame, { kinds, except: new Set([clip.id]) }).flatMap(partsOf).map((part) => hidden(part, box))) : 0;
  });
  const hit = moments.filter((share) => share > 0.02);
  return { share: Math.max(0, ...hit), time: hit.length / moments.length };
}
