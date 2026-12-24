/**
 * What stands together in the picture stays together in a frame of another shape: the parts of a closing card that somebody laid out by hand, a title and
 * the line below it, words on their label. All of it keeps its size and its places among each other, and goes to its new place as one. Where there is no
 * room for that, the gaps get smaller first, and then everything does.
 */
import { hides, roughBox } from './boxes';
import { refitCard, stickerOf } from './cards';
import { takenBy } from './clearPlace';
import { ACROSS, drawsItself, keepShapeSize } from './drawn';
import { clipAtFrame } from './evaluate';
import { fitSize, refScale, type Size } from './layout';
import { captionsDuring, clearOf } from './readyScenes';
import { isLogo } from './standing';
import { clipEnd } from './timeline';
import type { Clip, Project, Sequence } from './types';

/** Reference pixels from the middle of the frame, y down. */
interface Edges {
  left: number;
  right: number;
  top: number;
  bottom: number;
}
interface Part extends Edges {
  clip: Clip;
}

/** Everything that goes to its new place together, and where that was. */
interface Layout extends Edges {
  parts: Part[];
  /** It has a colour card to itself. Over a picture it belongs to what can be seen there. */
  card: boolean;
  start: number;
  duration: number;
  side: 'above' | 'below';
  /** What was free where it stood. */
  had: Edges;
  /** Where something over a picture goes, see `holdOnPicture`. */
  onPicture: (y: number) => number;
}

/** Over a picture, things no further from each other than this belong together. */
const NEAR = 60;
/** On a card everything does. There, with more than this between them, it is the room between them that gets smaller or larger. */
const BLOCK = 200;
/** Gaps are not made smaller than this before the things are. */
const TIGHT = 40;
/** Between anything and the side of the frame. */
const SIDE = 72;
/** What came out smaller than this is rather arranged anew, when it was arranged once. */
const SMALLEST = 0.75;
/** So far from the middle of its room, as a part of that, it still stands in the middle. */
const MIDDLE = 0.1;

const inPixels = (frame: Size): Size => ({ width: frame.width / refScale(frame), height: frame.height / refScale(frame) });
const sum = (all: readonly number[]): number => all.reduce((so, n) => so + n, 0);
const tidy = (v: number): number => Math.round(v * 10000) / 10000;
const clamp = (v: number, from: number, to: number): number => Math.min(Math.max(v, from), Math.max(from, to));

function edgesOf(project: Project, seq: Sequence, clip: Clip): Edges | null {
  const taken = takenBy(project, seq, clip);
  if (!taken) return null;
  const ref = refScale(seq);
  const [x, y, wide, tall] = [(taken.cx - seq.width / 2) / ref, (taken.y * seq.height) / ref, taken.width / ref / 2, taken.height / ref / 2];
  return { left: x - wide, right: x + wide, top: y - tall, bottom: y + tall };
}

const around = (parts: readonly Edges[]): Edges => ({
  left: Math.min(...parts.map((p) => p.left)), right: Math.max(...parts.map((p) => p.right)), top: Math.min(...parts.map((p) => p.top)), bottom: Math.max(...parts.map((p) => p.bottom)),
});

/** A sticker or a mark drawn by hand. It is on something, and may as well be on what the picture shows. */
const isMark = ({ card, shape }: Clip): boolean => !!stickerOf(card?.template) || (!!shape && drawsItself(shape.shape));

/** Whether something stands in the frame, and is no part of the picture and of nothing else that takes care of it. */
function standsFree(project: Project, clip: Clip, { left, right, top, bottom }: Edges, frame: Size): boolean {
  const { kind, enabled, text, card, shape, surface, inside, front, behind, fit } = clip;
  if (!enabled || surface || inside || front || behind?.length || text?.pin || card?.template === 'wave' || shape?.shape === 'progress' || shape?.shape === 'route') return false;
  const [wide, tall] = [right - left >= ACROSS * frame.width, bottom - top >= ACROSS * frame.height];
  if (text || card || shape) return !(wide && tall);
  return (kind === 'image' || kind === 'video') && fit !== 'stretch' && (!wide || isLogo(clip, project)) && !tall;
}

const halfwayOf = ({ start, duration }: Clip): number => start + Math.floor(duration / 2);

/** What lies under something halfway through its time: a colour that fills the frame, which makes it a card, or a picture that goes from one side of it to the other. */
function groundOf(project: Project, seq: Sequence, clip: Clip): { clip: Clip; card: boolean } | null {
  const frame = halfwayOf(clip);
  const below = seq.tracks.slice(0, seq.tracks.findIndex((t) => t.clips.some((c) => c.id === clip.id))).filter((t) => t.kind === 'video' && !t.hidden);
  for (const { clips } of below.reverse()) {
    const ground = clips.find((c) => c.enabled && c.start <= frame && clipEnd(c) > frame);
    const box = ground && !ground.text && !ground.card && hides(ground, project.assets) ? roughBox(project, seq, ground) : null;
    if (!ground || !box) continue;
    const [across, down] = [box.width >= ACROSS * seq.width, box.height >= ACROSS * seq.height];
    const card = ground.kind === 'solid' || !!ground.shape;
    if (card ? across && down : across || down) return { clip: ground, card };
  }
  return null;
}

/**
 * Something over a picture goes as high in a frame of another shape as it was. Where a film does not get lower with the frame it goes further out, so that
 * a title above a head stays above it. What a photo shows is known, and `clearPlace.ts` goes by that. For one of `among`, before they are fitted. What
 * comes back takes the old height after that and gives the new one, both as parts of the frame from its middle.
 */
export function holdOnPicture(project: Project, seq: Sequence, clip: Clip, among: ReadonlySet<string>, was: Size): (y: number) => number {
  const picture = (at: Sequence, ground: Clip) => {
    const box = roughBox(project, at, clipAtFrame(ground, halfwayOf(clip) - ground.start));
    return box && { y: box.cy / at.height - 0.5, height: box.height / at.height };
  };
  const old = { ...seq, width: was.width, height: was.height };
  const ground = groundOf(project, old, clip);
  const known = ground?.clip.kind === 'image' && !!project.assets[ground.clip.assetId ?? '']?.tones?.busy;
  const before = ground && !ground.card && !known && among.has(ground.clip.id) ? picture(old, ground.clip) : null;
  if (!ground || !before) return (y) => y;
  return (y) => {
    const now = picture(seq, ground.clip);
    const there = now ? now.y + ((y - before.y) * now.height) / before.height : y;
    return there * y > 0 && Math.abs(there) > Math.abs(y) ? there : y;
  };
}

const timesShared = (a: Clip, b: Clip): boolean => Math.min(clipEnd(a), clipEnd(b)) - Math.max(a.start, b.start) >= Math.min(a.duration, b.duration) / 2;

/** Whether two things over a picture stand on, below or beside each other. */
function standTogether(a: Part, b: Part): boolean {
  const [across, down] = [Math.min(a.right, b.right) - Math.max(a.left, b.left), Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top)];
  const [wide, tall] = [Math.min(a.right - a.left, b.right - b.left), Math.min(a.bottom - a.top, b.bottom - b.top)];
  if (isMark(a.clip) || isMark(b.clip)) return across >= wide / 2 && down >= -TIGHT / 2;
  return (across >= wide / 4 && down >= -NEAR) || (down >= tall / 2 && across >= -NEAR);
}

function layoutsOf(project: Project, seq: Sequence, parts: readonly Part[], onPicture: (clip: Clip) => Layout['onPicture']): Layout[] {
  const placed = parts.toSorted((a, b) => a.clip.start - b.clip.start).map((part) => {
    const captions = captionsDuring(seq, part.clip);
    const above = !captions || (part.top + part.bottom) / 2 < captions.y * inPixels(seq).height;
    const ground = groundOf(project, seq, part.clip);
    return { part, card: ground?.card ? ground.clip.id : undefined, side: above ? 'above' as const : 'below' as const };
  });
  const first = placed.map((_, i) => i);
  const root = (i: number): number => (first[i] === i ? i : (first[i] = root(first[i]!)));
  placed.forEach((a, i) => {
    for (let j = i + 1; j < placed.length && placed[j]!.part.clip.start < clipEnd(a.part.clip); j++) {
      const b = placed[j]!;
      if (a.card !== b.card || a.side !== b.side || !timesShared(a.part.clip, b.part.clip) || !(a.card || standTogether(a.part, b.part))) continue;
      first[root(j)] = root(i);
    }
  });
  const groups = new Map<number, typeof placed>();
  placed.forEach((one, i) => groups.set(root(i), [...(groups.get(root(i)) ?? []), one]));
  return [...groups.values()].filter((group) => group.length > 1).map((group) => {
    const together = group.map((g) => g.part);
    const [start, end] = [Math.min(...together.map((p) => p.clip.start)), Math.max(...together.map((p) => clipEnd(p.clip)))];
    const time = { start, duration: end - start };
    return { ...around(together), ...time, parts: together, card: !!group[0]!.card, side: group[0]!.side, had: clearOf(project, seq, time, seq, group[0]!.side), onPicture: onPicture(together[0]!.clip) };
  });
}

/** Makes something larger or smaller around its middle. What goes across the frame goes on doing so. */
function grow({ transform, keyframes, shape }: Clip, by: number, across = false): void {
  if (Math.abs(by - 1) < 0.0005) return;
  if (across && shape) shape.height *= by;
  else transform.scale = tidy(transform.scale * by);
  for (const key of keyframes[across ? 'shape.height' : 'transform.scale'] ?? []) key.v *= by;
}

function moveBy({ transform, keyframes }: Clip, x: number, y: number): void {
  for (const [axis, by] of [['x', x], ['y', y]] as const) {
    transform[axis] = tidy(transform[axis] + by);
    for (const key of keyframes[`transform.${axis}`] ?? []) key.v = tidy(key.v + by);
  }
}

/** As large as it was, in reference pixels. Most measures are fractions of the frame. */
function keepSize(project: Project, clip: Clip, was: Size, now: Size): void {
  const [before, after] = [inPixels(was), inPixels(now)];
  const { text, card, shape, fit } = clip;
  if (text) {
    text.width = tidy(Math.min(1, (text.width * before.width) / after.width));
    if (text.room) text.room.height = tidy(Math.min(1, (text.room.height * before.height) / after.height));
  } else if (card) clip.card = refitCard(card, was, now);
  else if (shape) keepShapeSize(clip, was, now);
  else {
    const asset = project.assets[clip.assetId ?? ''];
    if (asset?.width && asset.height) grow(clip, fitSize(fit, asset, before).width / fitSize(fit, asset, after).width);
  }
}

interface Row extends Edges {
  parts: Part[];
}

/** What stands beside each other or on each other is a row. */
function rowsOf(parts: readonly Part[]): Row[] {
  const rows: Row[] = [];
  for (const part of parts.toSorted((a, b) => a.top - b.top)) {
    const last = rows.at(-1);
    if (last && part.top < last.bottom - 2) Object.assign(last, around([last, part]), { parts: [...last.parts, part] });
    else rows.push({ parts: [part], left: part.left, right: part.right, top: part.top, bottom: part.bottom });
  }
  return rows;
}

const gapsIn = (rows: readonly Edges[]): number[] => rows.slice(1).map((row, i) => row.top - rows[i]!.bottom);

/** Puts things below each other, each as near to its wish as the others and the room allow. `least` is what has to stay free after each. */
function pack(things: readonly { wish: number; height: number }[], least: readonly number[], from: number, to: number): number[] {
  const tops: number[] = [];
  let next = from;
  things.forEach(({ wish, height }, i) => {
    tops[i] = Math.max(wish, next);
    next = tops[i]! + height + (least[i] ?? 0);
  });
  next = to;
  for (let i = things.length - 1; i >= 0; i--) {
    tops[i] = Math.min(tops[i]!, next - things[i]!.height);
    next = tops[i]! - (least[i - 1] ?? 0);
  }
  return tops;
}

/** Puts everything where it belongs in this frame. False when it would come out too small, and everything on it was arranged by the app once. */
function layOut(project: Project, seq: Sequence, layout: Layout, was: Size): boolean {
  const { parts, card, start, duration, side, had, onPicture } = layout;
  const [before, frame] = [inPixels(was), inPixels(seq)];
  const lower = (before.height - frame.height) / 2;
  const clear = clearOf(project, seq, { start, duration }, seq, side);
  // What somebody put closer to an edge than the apps leave free may be as close to it here.
  const top = layout.top < had.top ? Math.min(clear.top, layout.top + lower) : clear.top;
  const bottom = layout.bottom > had.bottom ? Math.max(clear.bottom, layout.bottom - lower) : clear.bottom;
  const across = new Set(parts.filter((p) => p.right - p.left >= ACROSS * before.width && !isLogo(p.clip, project)));
  const [left, right] = across.size === parts.length ? [0, 0] : [Math.min(...parts.filter((p) => !across.has(p)).map((p) => p.left)), Math.max(...parts.filter((p) => !across.has(p)).map((p) => p.right))];
  const half = frame.width / 2 - clamp(before.width / 2 - Math.max(-left, right), 0, SIDE);

  const rows = rowsOf(parts);
  const gaps = gapsIn(rows);
  const tight = gaps.map((gap) => Math.min(gap, TIGHT));
  const scale = Math.min(1, (2 * half) / Math.max(1, right - left), (bottom - top) / (sum(rows.map((r) => r.bottom - r.top)) + sum(tight)));
  if (scale < SMALLEST && parts.every(({ clip }) => clip.seat)) return false;

  for (const part of parts) {
    keepSize(project, part.clip, was, seq);
    grow(part.clip, scale, across.has(part));
  }

  // Runs of rows close to each other, by the index of the first and the one after the last.
  const starts = rows.flatMap((_, i) => (i === 0 || gaps[i - 1]! > BLOCK ? [i] : []));
  const blocks = starts.map((from, i) => ({ from, to: starts[i + 1] ?? rows.length }));
  const heights = rows.map((row) => {
    const edges = row.parts.length === 1 ? edgesOf(project, seq, row.parts[0]!.clip) : null;
    return edges ? edges.bottom - edges.top : (row.bottom - row.top) * scale;
  });
  const middleOf = { room: (had.top + had.bottom) / 2, all: (layout.top + layout.bottom) / 2 };
  const off = (middleOf.all - middleOf.room) / (had.bottom - had.top);
  const inMiddle = Math.abs(off) <= MIDDLE;
  /** Where the middle of something goes. In the middle of the frame people put a card without a look at the apps, else it is the room between those that counts. */
  const goes = (y: number): number => {
    if (!card) return onPicture(y / before.height) * frame.height;
    if (!inMiddle && Math.abs(middleOf.all) < 0.03 * before.height) return (y * frame.height) / before.height;
    if (y < had.top) return y + lower;
    if (y > had.bottom) return y - lower;
    if (inMiddle && blocks.length === 1) return (clear.top + clear.bottom) / 2;
    return clear.top + ((y - had.top) / (had.bottom - had.top)) * (clear.bottom - clear.top);
  };
  const tall = blocks.map(({ from, to }) => sum(heights.slice(from, to)) + sum(gaps.slice(from, to - 1)) * scale);
  const wishes = blocks.map(({ from, to }, i) => goes((rows[from]!.top + rows[to - 1]!.bottom) / 2) - tall[i]! / 2);
  const between = blocks.slice(1).map(({ from }) => tight[from - 1]! * scale);
  const tops = sum(tall) + sum(between) <= bottom - top
    ? pack(blocks.map((_, i) => ({ wish: wishes[i]!, height: tall[i]! })), between, top, bottom).flatMap((at, i) => {
      const { from, to } = blocks[i]!;
      return rows.slice(from, to).map((_, j) => at + sum(heights.slice(from, from + j)) + sum(gaps.slice(from, from + j)) * scale);
    })
    : pack(rows.map((row, i) => {
      const block = blocks.findIndex(({ to }) => i < to);
      return { wish: wishes[block]! + (row.top - rows[blocks[block]!.from]!.top) * scale, height: heights[i]! };
    }), tight.map((gap) => gap * scale), top, bottom);

  const centre = (left + right) / 2;
  const reach = Math.max(0, half - ((right - left) / 2) * scale);
  const x = Math.abs(centre) < 0.02 * before.width ? centre * scale : clamp((centre * frame.width) / before.width, -reach, reach);
  rows.forEach((row, i) => {
    for (const part of row.parts) {
      const now = edgesOf(project, seq, part.clip)!;
      const to = {
        x: across.has(part) ? (((part.left + part.right) / 2) * frame.width) / before.width : x + ((part.left + part.right) / 2 - centre) * scale,
        y: tops[i]! + (row.parts.length === 1 ? heights[i]! / 2 : ((part.top + part.bottom) / 2 - row.top) * scale),
      };
      moveBy(part.clip, (to.x - (now.left + now.right) / 2) / frame.width, (to.y - (now.top + now.bottom) / 2) / frame.height);
    }
  });
  return true;
}

/**
 * For changes that fit clips into another frame than it `was` made for: call it before, and `settle` after. Says what stands together, which `settle` takes
 * care of. That returns the clips it left alone, because their card has to be arranged anew.
 */
export function holdTogether(project: Project, seq: Sequence, clips: readonly Clip[], was: Size): { groups: Clip[][]; settle: () => ReadonlySet<string> } {
  const old = { ...seq, width: was.width, height: was.height };
  const hidden = new Set(seq.tracks.flatMap((t) => (t.hidden ? t.clips.map((c) => c.id) : [])));
  const parts = clips.flatMap((clip): Part[] => {
    if (hidden.has(clip.id) || clip.kind === 'audio' || clip.caption) return [];
    const edges = edgesOf(project, old, clip);
    return edges && standsFree(project, clip, edges, inPixels(was)) ? [{ clip, ...edges }] : [];
  });
  const among = new Set(clips.map((c) => c.id));
  const layouts = layoutsOf(project, old, parts, (clip) => holdOnPicture(project, seq, clip, among, was));
  return {
    groups: layouts.map((l) => l.parts.map((p) => p.clip)),
    settle: () => new Set(layouts.flatMap((layout) => (layOut(project, seq, layout, was) ? [] : layout.parts.map((p) => p.clip.id)))),
  };
}
