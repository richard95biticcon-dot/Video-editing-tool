/** Turns where something was seen in a film into points in time on a clip, few enough to be changed by hand. */
import type { CommandContext } from './commands/define';
import { sampleKeyframes } from './ease';
import { PLACED } from './effects';
import { makeLayer } from './evaluate';
import { clipSize, type Size } from './layout';
import { applyMap, chainMaps, pictureInBox, pictureOnCanvas, spotOnCanvas, type Spot } from './picture';
import { readProperty, writeProperty } from './properties';
import { exactFps } from './time';
import { aspectSeen, quadOf } from './surface';
import { consumed, sourceSpan, sourceTimeAt } from './timeline';
import type { Clip, Keyframe, Track } from './types';

/** Where something was in one frame. `t` is when that frame begins, in seconds of the file. */
export interface Sighting extends Spot {
  t: number;
}

/** An unbroken stretch, one sighting after the other. */
export type Run = readonly Sighting[];

/** Values of one frame, or null while there is nothing to see. */
type Moments = (readonly number[] | null)[];

const SAME = 1e-3;
/** Sightings closer than this are frames, and a frame stays on screen until the next one. Further apart they are samples to go between. */
const FRAME = 0.07;

const spotKeys = ['x', 'y', 'width', 'height', 'turn'] as const;
const between = (a: Sighting, b: Sighting, p: number): Spot => Object.fromEntries(spotKeys.map((key) => [key, a[key] + (b[key] - a[key]) * p])) as unknown as Spot;

/** What was seen at a moment of the file, or null when it was out of sight. */
function seenAt<T extends { t: number }, R>(runs: readonly (readonly T[])[], time: number, mix: (a: T, b: T, p: number) => R): T | R | null {
  for (const run of runs) {
    const [first, last] = [run[0]!, run[run.length - 1]!];
    const length = run.length > 1 ? Math.min(FRAME, (last.t - first.t) / (run.length - 1)) : FRAME;
    if (time < first.t - SAME || time >= last.t + length - SAME) continue;
    let i = 0;
    while (i < run.length - 1 && run[i + 1]!.t <= time + SAME) i++;
    const [a, b] = [run[i]!, run[i + 1]];
    return b && b.t - a.t > FRAME ? mix(a, b, Math.min(1, Math.max(0, (time - a.t) / (b.t - a.t)))) : a;
  }
  return null;
}

export const sightingAt = (runs: readonly Run[], time: number): Spot | null => seenAt(runs, time, between);

/** The same for every frame of a clip. */
export const spotsOf = (clip: Clip, runs: readonly Run[], fps: number): (Spot | null)[] =>
  Array.from({ length: clip.duration }, (_, frame) => (clip.kind === 'image' ? (runs[0]?.[0] ?? null) : sightingAt(runs, sourceTimeAt(clip, frame, fps))));

/**
 * The frames that are enough to say how values change, when lines between them may be off by the tolerance. All values of a
 * moment share their frames, so that a point in time can be moved as a whole.
 */
function corners(values: readonly (readonly number[])[], tolerance: readonly number[]): number[] {
  const kept = new Set([0, values.length - 1]);
  const open: [number, number][] = [[0, values.length - 1]];
  while (open.length) {
    const [a, b] = open.pop()!;
    const [from, to] = [values[a]!, values[b]!];
    let [worst, at] = [1, -1];
    for (let i = a + 1; i < b; i++) {
      const p = (i - a) / (b - a);
      for (let c = 0; c < tolerance.length; c++) {
        const off = Math.abs(values[i]![c]! - from[c]! - (to[c]! - from[c]!) * p) / tolerance[c]!;
        if (off > worst) [worst, at] = [off, i];
      }
    }
    if (at < 0) continue;
    kept.add(at);
    open.push([a, at], [at, b]);
  }
  return [...kept].sort((a, b) => a - b);
}

const round = (v: number): number => Math.round(v * 1e5) / 1e5;

/** Values of a clip at rest, and their points in time. */
export interface Path {
  base: number[];
  keys: Keyframe[][];
}

/**
 * Points in time for values that are known at every frame from `first` on. While nothing is seen, the values in `gone` are 0
 * and the others stay as they were. A value that never changes gets no points. When none does, the first one has two, which
 * say from when to when somebody looked.
 */
export function keysFor(moments: Moments, tolerance: readonly number[], gone: ReadonlySet<number> = new Set(), first = 0): Path {
  const keys: Keyframe[][] = tolerance.map(() => []);
  const vanish = (i: number) => gone.forEach((c) => keys[c]!.push({ t: first + i, v: 0, ease: 'hold' }));
  let base: readonly number[] | undefined;
  for (let start = 0; start < moments.length; start++) {
    if (!moments[start]) continue;
    let end = start;
    while (moments[end + 1]) end++;
    const seen = moments.slice(start, end + 1) as (readonly number[])[];
    base ??= seen[0]!;
    if (start > 0 && !keys[0]!.length) vanish(0);
    for (const i of corners(seen, tolerance)) {
      const ease = start + i === end && end < moments.length - 1 ? 'hold' : 'linear';
      seen[i]!.forEach((v, c) => keys[c]!.push({ t: first + start + i, v: round(v), ease }));
    }
    if (end < moments.length - 1) vanish(end + 1);
    start = end;
  }
  const rest = (base ?? tolerance.map(() => 0)).map(round);
  const moving = keys.map((list, c) => (list.some((k) => Math.abs(k.v - list[0]!.v) > tolerance[c]!) ? list : []));
  if (moments.length > 1 && !moving.some((list) => list.length)) moving[0] = [first, first + moments.length - 1].map((t) => ({ t, v: rest[0]!, ease: 'linear' }));
  return { base: rest, keys: moving };
}

/** Lays what was seen now over what is there already. A new stretch counts for its own frames only. */
export const overlay = (before: Moments, now: Moments): Moments => now.map((moment, i) => moment ?? before[i] ?? null);

/** Reads values back from their points in time, for every frame or for the ones given. Null where one of the values in `gone` is 0. */
export function momentsOf(clip: Clip, paths: readonly string[], gone: ReadonlySet<number> = new Set(), frames: readonly number[] = Array.from({ length: clip.duration }, (_, i) => i)): Moments {
  const base = paths.map((path) => readProperty(clip, path) ?? 0);
  return frames.map((frame) => {
    const values = paths.map((path, c) => sampleKeyframes(clip.keyframes[path], frame, base[c]!));
    return values.some((v, c) => gone.has(c) && v <= 0) ? null : values;
  });
}

/** The same, with null for the frames in which nothing was seen: before the first point, behind one that is held, and after the last. */
export function foundMoments(clip: Clip, paths: readonly string[]): Moments {
  const keys = paths.map((path) => clip.keyframes[path]).find((list) => list?.length) ?? [];
  const found = new Set(keys.flatMap((key, i) => {
    const next = keys[i + 1]?.t;
    if (next !== undefined && key.ease !== 'hold') return Array.from({ length: next - key.t }, (_, k) => key.t + k);
    return key.seen ? [key.t] : [];
  }));
  return momentsOf(clip, paths).map((moment, i) => (found.has(i) ? moment : null));
}

/** How much larger than the thing itself a place to hide or to cut out is, so that its edge is covered as well. */
export const ROOMY = 1.15;
export const grown = <S extends Spot>(spot: S, by: number): S => ({ ...spot, width: spot.width * by, height: spot.height * by });

/** Where a mask has to be so that it lies on the spots: masks are measured in what is left of the clip after cropping. */
export function maskMoments(clip: Clip, track: Track, spots: readonly (Spot | null)[], natural: Size | null, canvas: Size, fps: number): Moments {
  return spots.map((spot, frame) => {
    if (!spot) return null;
    const { clip: now, sourceTime } = makeLayer(clip, track, clip.start + frame, fps);
    const { width, height } = clipSize(now, natural, canvas);
    const box = spotOnCanvas(chainMaps(pictureInBox(now, sourceTime), { x: [width, 0, 0], y: [0, height, 0] }), spot);
    const { left, top, right, bottom } = now.crop;
    const [wide, tall] = [Math.max(0.01, 1 - left - right), Math.max(0.01, 1 - top - bottom)];
    return [(box.cx / width - left) / wide, (box.cy / height - top) / tall, box.width / width / wide, box.height / height / tall, box.rotation];
  });
}

/** Evens out the small jitter of measuring, which nobody sees on a blur but everybody on a word. Never across a gap. */
function calmed(moments: Moments, sigmas: readonly number[]): Moments {
  return moments.map((moment, i) => moment && moment.map((_, c) => {
    const sigma = sigmas[c]!;
    let [sum, total] = [0, 0];
    // As far on one side as on the other, so that the ends stay where they are.
    for (let r = 0; r <= Math.ceil(sigma * 2.5) && moments[i - r] && moments[i + r]; r++) {
      const w = Math.exp(-(r * r) / (2 * sigma * sigma)) * (r ? 1 : 0.5);
      sum += w * (moments[i - r]![c]! + moments[i + r]![c]!);
      total += 2 * w;
    }
    return sum / total;
  }));
}

/** Position, scale and rotation. */
export const ALONG = ['transform.x', 'transform.y', 'transform.scale', 'transform.rotation'] as const;

/** Whether a property goes along with something, or belongs to a place or a mask that does and never had to change itself. */
export const goesAlong = (clip: Clip, path: string): boolean => [MASK, ALONG].some((paths: readonly string[]) => paths.includes(path) && paths.some((p) => isFollowed(clip.keyframes[p])));

/**
 * How another clip has to move to stay in the same place on the thing that was followed. It is taken to be in the right place
 * at `at`, a frame of the timeline. Null for the frames in which the thing is not seen.
 */
export function alongMoments(target: Clip, followed: { clip: Clip; track: Track; spots: readonly (Spot | null)[]; natural: Size | null }, at: number, along: { size: boolean; turn: boolean }, canvas: Size, fps: number): Moments {
  const { clip, track, spots, natural } = followed;
  const places = calmed(spots.map((spot, frame) => {
    if (!spot) return null;
    const box = spotOnCanvas(pictureOnCanvas(makeLayer(clip, track, clip.start + frame, fps), natural, canvas), spot);
    return [box.cx, box.cy, Math.sqrt(Math.max(1, box.width * box.height)), box.rotation];
  }), [1.5, 1.5, 4, 4]);
  const known = places.flatMap((place, i) => (place ? [i] : []));
  if (!known.length) return Array.from({ length: target.duration }, () => null);
  const wanted = at - clip.start;
  const [x0, y0, size0, turn0] = places[known.reduce((a, b) => (Math.abs(b - wanted) < Math.abs(a - wanted) ? b : a))]! as [number, number, number, number];
  const [restX, restY, scale, rotation] = momentsOf(target, ALONG, new Set(), [at - target.start])[0] as [number, number, number, number];
  const [awayX, awayY] = [(0.5 + restX) * canvas.width - x0, (0.5 + restY) * canvas.height - y0];
  return Array.from({ length: target.duration }, (_, i) => {
    const place = places[target.start + i - clip.start];
    if (!place) return null;
    const [x, y, size, turn] = place as [number, number, number, number];
    // What comes closer pushes its label away, or the label would soon lie on top of it.
    const k = size / size0;
    const by = along.turn ? turn - turn0 : 0;
    const [c, s] = [k * Math.cos((by * Math.PI) / 180), k * Math.sin((by * Math.PI) / 180)];
    return [(x + c * awayX - s * awayY) / canvas.width - 0.5, (y + s * awayX + c * awayY) / canvas.height - 0.5, along.size ? scale * k : scale, rotation + by];
  });
}

// ---------------------------------------------------------------------------------------------------------------------
// Something flat

/** The four corners of something flat in one frame, from its top left clockwise: x and y of each, as fractions of the filmed picture. */
export interface FlatSighting {
  t: number;
  at: readonly number[];
}

export const CORNERS = [0, 1, 2, 3].flatMap((i) => [`surface.corners.${i}.x`, `surface.corners.${i}.y`]);

/** Where the corners of a clip have to be so that it stays on something flat in the footage. Null for the frames in which that is not seen. */
export function surfaceMoments(target: Clip, { clip, track, runs, natural }: { clip: Clip; track: Track; runs: readonly (readonly FlatSighting[])[]; natural: Size | null }, canvas: Size, fps: number): Moments {
  const places = calmed(Array.from({ length: clip.duration }, (_, frame) => {
    const seen = clip.kind === 'image' ? runs[0]?.[0] : seenAt(runs, sourceTimeAt(clip, frame, fps), (a, b, p) => ({ t: a.t, at: a.at.map((v, i) => v + (b.at[i]! - v) * p) }));
    if (!seen) return null;
    const map = pictureOnCanvas(makeLayer(clip, track, clip.start + frame, fps), natural, canvas);
    return [0, 2, 4, 6].flatMap((i) => {
      const [x, y] = applyMap(map, seen.at[i]!, seen.at[i + 1]!);
      return [x / canvas.width - 0.5, y / canvas.height - 0.5];
    });
  }), CORNERS.map(() => 1));
  return Array.from({ length: target.duration }, (_, i) => places[target.start + i - clip.start] ?? null);
}

/** So many moments of a path say what there is to say about the shape of a thing. */
const VIEWS = 16;

/** The shape of what a clip lies on as its corners show it: at all moments where it was followed, and else in the one place it has. */
export function shapeSeen(clip: Clip, canvas: Size): number {
  const found = CORNERS.some((path) => isFollowed(clip.keyframes[path])) ? foundMoments(clip, CORNERS).filter((moment) => moment !== null) : [];
  const count = Math.min(VIEWS, found.length);
  const views = Array.from({ length: count }, (_, i) => found[Math.floor(((i + 0.5) / count) * found.length)]!);
  const places = views.length ? views.map((at) => [0, 2, 4, 6].map((i) => ({ x: at[i]!, y: at[i + 1]! }))) : [clip.surface!.corners];
  return Math.min(10, Math.max(0.1, aspectSeen(places.map((corners) => quadOf(corners, canvas)), canvas)));
}

/** Whether the shape was worked out that way, and not chosen. */
export const isAsSeen = (clip: Clip, canvas: Size): boolean => Math.abs(clip.surface!.aspect / shapeSeen(clip, canvas) - 1) < 0.005;

/** Gives a clip the values and the points in time that were worked out for these properties, and takes the ones it had. */
export function putKeys(clip: Clip, paths: readonly string[], { base, keys }: Path, seen = true): void {
  paths.forEach((path, c) => {
    writeProperty(clip, path, base[c]!);
    if (keys[c]!.length) clip.keyframes[path] = keys[c]!.map((key) => (seen ? { ...key, seen } : key));
    else delete clip.keyframes[path];
  });
}

/** Whether a path was found by following something. By hand it is then moved as a whole, so that it stays the same path. */
export const isFollowed = (keys: readonly Keyframe[] | undefined): boolean => keys !== undefined && keys.length > 1 && keys.filter((k) => k.seen).length > keys.length / 2;

/** How far lines between points may be off: fractions of the picture, and degrees. */
export const PLACE = 0.0012;
export const TURN = 0.4;

export const MASK = ['mask.x', 'mask.y', 'mask.width', 'mask.height', 'mask.rotation'] as const;
export const spotPaths = (effectId: string): string[] => spotKeys.map((key) => `effects.${effectId}.${key}`);
/** Width and height: where they are 0, a place is hidden. */
export const SIZES: ReadonlySet<number> = new Set([2, 3]);
export const TOLERANCE = [PLACE, PLACE, PLACE * 2, PLACE * 2, TURN];
/** For a path that is worked out from another one. This can happen many times, and each time adds what it is off. */
const FINE = TOLERANCE.map((v) => v / 6);
/** Frames at an end of a clip in which nothing moves far. */
const SLACK = 2;

/** The first whole number from `lo` on for which something holds, when it holds for all that come after it. */
function firstWhere(lo: number, hi: number, holds: (i: number) => boolean): number {
  while (lo < hi) {
    const mid = Math.floor((lo + hi) / 2);
    if (holds(mid)) hi = mid;
    else lo = mid + 1;
  }
  return lo;
}

/** The first and last frame for which a path is known. Out of sight counts as known. Both may lie outside the clip. */
function reach(clip: Clip, paths: readonly string[]): { first: number; last: number } | null {
  const lists = paths.flatMap((path) => (clip.keyframes[path]?.length ? [clip.keyframes[path]!] : []));
  if (!lists.length) return null;
  const [first, last] = [Math.min(...lists.map((keys) => keys[0]!.t)), Math.max(...lists.map((keys) => keys[keys.length - 1]!.t))];
  const sizes = [...SIZES].map((c) => clip.keyframes[paths[c]!] ?? []);
  return { first: sizes.some((keys) => keys[0]?.v === 0) ? Math.min(0, first) : first, last: sizes.some((keys) => keys[keys.length - 1]?.v === 0) ? Math.max(clip.duration - 1, last) : last };
}

/**
 * A path with a new stretch in it, which counts for its own frames only. Film that nobody has looked at stays that way, on a
 * side where the new stretch does not reach further than what was known.
 */
export function addStretch(clip: Clip, paths: readonly string[], now: Moments): Path {
  const whole = { first: 0, last: clip.duration - 1 };
  const known = (paths.some((path) => isFollowed(clip.keyframes[path])) && reach(clip, paths)) || whole;
  const seen = seenBetween(now) ?? known;
  const [first, last] = [seen.first < known.first ? 0 : known.first, seen.last > known.last ? whole.last : known.last];
  const frames = Array.from({ length: last - first + 1 }, (_, i) => first + i);
  const old = momentsOf(clip, paths, SIZES, frames);
  return keysFor(frames.map((frame, i) => now[frame] ?? (frame < known.first || frame > known.last ? null : old[i]!)), TOLERANCE, SIZES, first);
}

/** More frames than any clip has, in either direction. */
const FAR = 1e8;

/**
 * Keeps what follows something in the picture on the same moments of the film after a clip got another speed, direction or
 * starting point. What lies outside the clip now is kept as well, for when it is shown again. Other animation belongs to the
 * clip, not to its film, and stays where it is.
 */
export function keepOnFilm({ project, fps }: Pick<CommandContext, 'project' | 'fps'>, clip: Clip, before: Clip): void {
  if (!(sourceSpan(before, fps) > 0 && sourceSpan(clip, fps) > 0)) return;
  // A mask that was moved by hand follows something when it goes both ways. One that only slides or grows is how the clip comes in.
  const moves = (paths: readonly string[]) => (clip.keyframes[paths[0]!]?.length && clip.keyframes[paths[1]!]?.length) || paths.some((path) => isFollowed(clip.keyframes[path]));
  const followers = [MASK, ...clip.effects.filter((e) => PLACED.has(e.type)).map((e) => spotPaths(e.id))].filter(moves);
  const film = exactFps((clip.sequenceId ? project.sequences[clip.sequenceId]?.fps : project.assets[clip.assetId ?? '']?.fps) || fps);
  /** Seconds of the film in the middle of a frame, and which frame of the film that is. Counted the way the clip ran before, so that both rise. */
  const way = before.reversed ? -1 : 1;
  const time = (of: Clip, frame: number) => {
    const into = consumed(of, frame + 0.5, fps);
    return way * (of.sourceIn + (of.reversed ? sourceSpan(of, fps) - into : into));
  };
  const shown = (of: Clip, frame: number) => way * Math.floor(way * time(of, frame) * film + 1e-3);
  const turned = clip.reversed === before.reversed ? 1 : -1;
  const slipped = turned > 0 && clip.speed === before.speed && !clip.ramp?.length && !before.ramp?.length ? ((time(clip, 0) - time(before, 0)) / clip.speed) * exactFps(fps) : NaN;
  if (Math.abs(slipped - Math.round(slipped)) < 0.01) {
    for (const path of followers.flat()) for (const key of clip.keyframes[path] ?? []) key.t -= Math.round(slipped);
    return;
  }
  const step = (of: Clip) => sourceSpan(of, fps) / of.duration;
  for (const paths of followers) {
    const { first, last } = reach(before, paths)!;
    const known = Array.from({ length: last - first + 1 }, (_, i) => shown(before, first + i));
    // All frames that show that stretch now, whether they are in the clip or not. Its ends are taken to the nearest frame, or every change would make it shorter.
    const near = Math.max(step(before), step(clip)) / 2;
    const from = firstWhere(-FAR, FAR, (i) => time(clip, turned * i) >= time(before, first) - near);
    const to = firstWhere(from, FAR, (i) => time(clip, turned * i) > time(before, last) + near) - 1;
    const start = turned > 0 ? from : -to;
    // The frame in which the clip showed the same before, or a place between two when it ran faster and left that one out.
    const old = Array.from({ length: to - from + 1 }, (_, i) => {
      const wanted = shown(clip, start + i);
      const next = firstWhere(0, known.length, (k) => known[k]! >= wanted);
      if (!next || next === known.length || known[next] === wanted) return first + Math.min(next, known.length - 1);
      return first + next - (known[next]! - wanted) / (known[next]! - known[next - 1]!);
    });
    const moments = momentsOf(before, paths, SIZES, old);
    if (!moments.some(Boolean)) continue;
    putKeys(clip, paths, keysFor(moments, FINE, SIZES, start), paths.some((path) => isFollowed(before.keyframes[path])));
  }
}

export interface Hidden {
  /** Frames of the clip. `to` is the first one after it. */
  from: number;
  to: number;
  /** Whether the clip goes on there with film that nobody looked at, because it was made longer afterwards. The place does not move there, whatever is in it. */
  before: boolean;
  after: boolean;
}

/** When a place in a clip is hidden. */
export function hiddenBetween(clip: Clip, effectId: string): Hidden {
  const paths = spotPaths(effectId);
  const [end, sizes, known] = [clip.duration, clip.keyframes[paths[2]!] ?? [], reach(clip, paths)];
  const [first, last] = [sizes.findIndex((k) => k.v > 0), sizes.findLastIndex((k) => k.v > 0)];
  const inside = (frame: number) => Math.min(end, Math.max(0, frame));
  // Points that were set by hand say themselves what happens before and after them.
  const followed = known && paths.some((path) => isFollowed(clip.keyframes[path]));
  const [before, after] = followed ? [known.first > SLACK, known.last < end - 1 - SLACK] : [false, false];
  return {
    from: before ? inside(known!.first) : first > 0 ? inside(sizes[first]!.t) : 0,
    to: after ? inside(known!.last + 1) : last >= 0 && sizes[last + 1] ? inside(sizes[last + 1]!.t) : end,
    before, after,
  };
}

/** When something is first and last seen, in frames of the clip. */
export function seenBetween(moments: Moments): { first: number; last: number } | null {
  const first = moments.findIndex(Boolean);
  return first < 0 ? null : { first, last: moments.findLastIndex(Boolean) };
}
