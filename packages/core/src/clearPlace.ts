/** Where something can stand in the frame for as long as it is shown: clear of faces, words, the product and what the apps draw over a video. */
import { overlap, roughBox, upright } from './boxes';
import { clipAtFrame, halfway } from './evaluate';
import type { Box } from './layout';
import { areaFor } from './safe';
import { AIR, covering, freeHeight, SEEN, shownPart, thingsAt, type InFrame, type Kind, type Moment } from './standing';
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

function momentsOf(project: Where, seq: Sequence, wanted: Wanted, except: ReadonlySet<string>, kinds: readonly Kind[] = SEEN): Moment[] {
  const { width, height } = wanted;
  return looksAt(seq, wanted).map((frame) => ({ things: thingsAt(project, seq, frame, { except, kinds }), size: { width, height: height + 2 * AIR * seq.height }, weight: 1 }));
}

/** The height nearest to `wish` at which it covers as little as possible. Heights are fractions of the frame from its middle, like those of a clip. */
export function clearPlace(project: Where, seq: Sequence, wanted: Wanted, wish: number, except: ReadonlySet<string> = new Set()): number {
  const [area, half] = [areaFor(project, seq), wanted.height / 2];
  const [from, to] = [(area?.top ?? 0) * seq.height + half, (1 - (area?.bottom ?? 0)) * seq.height - half];
  if (from >= to) return Math.round(((from + to) / 2 / seq.height - 0.5) * 1000) / 1000;
  const inside = Math.min(to, Math.max(from, (0.5 + wish) * seq.height));
  return Math.round((freeHeight(momentsOf(project, seq, wanted, except, [...SEEN, 'hair']), { wish: inside, from, to, cx: wanted.cx }, seq) / seq.height - 0.5) * 1000) / 1000;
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
