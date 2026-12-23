/** Repairs of footage on this computer: what a file has had done to it, which version of it a wish comes down to, and what is still to be made. */
import { clipSize, clipSource, exactFps, type Asset, type Clip, type Range, type Size } from '@cutroom/core';
import type { MakeRequest } from '../ai/generate';
import { bareName } from '../editor/inspector/requests';

type Files = Readonly<Record<string, Asset>>;
export type Strength = 'light' | 'normal' | 'strong';
export type Way = 'follow' | 'blend';

export interface Repairs {
  /** Lamps and screens that pulse, or that leave bands in the picture. */
  light?: true;
  noise?: Strength;
  /** Pictures in between, for slow motion. */
  smooth?: Way;
}
export type Step = keyof Repairs;
/** Null takes a repair back. What is left out stays as it is. */
export type Change = { [S in Step]?: Repairs[S] | null };

/** Noise is easier to tell from movement in steady light, and pictures in between are made of clean ones, so that there are fewer to clean. */
const STEPS: readonly Step[] = ['light', 'noise', 'smooth'];
const MODELS: Record<Step, string> = { light: 'local/steady-light', noise: 'local/less-noise', smooth: 'local/smooth-motion' };
const NAMES: Record<Step, string> = { light: 'steady light', noise: 'less noise', smooth: 'smooth' };
/** The most pictures that are made out of one, and what that has to come close to. */
const [MOST, NEARLY] = [8, 0.95];

// ---------------------------------------------------------------------------------------------------------------------
// Versions

export interface Version {
  file: Asset;
  /** The footage as it was before any repair. */
  root: Asset;
  /** Second of it at which this file begins. */
  at: number;
  done: Repairs;
}

export function versionOf(file: Asset, assets: Files): Version {
  const { ai } = file;
  const step = STEPS.find((s) => MODELS[s] === ai?.model);
  const before = step && assets[ai!.sourceAssetIds?.[0] ?? ''];
  if (!step || !before) return { file, root: file, at: 0, done: {} };
  const { root, at, done } = versionOf(before, assets);
  const { from = 0, strength, way } = ai!.params ?? {};
  return { file, root, at: at + Number(from), done: { ...done, [step]: step === 'light' ? true : step === 'noise' ? strength : way } };
}

export function wishOf(done: Repairs, change: Change): Repairs {
  return Object.fromEntries(STEPS.flatMap((step) => {
    const value = change[step] === undefined ? done[step] : change[step];
    return value ? [[step, value]] : [];
  })) as Repairs;
}

export const same = (a: Repairs, b: Repairs): boolean => STEPS.every((step) => a[step] === b[step]);
/** What is new about a version. One that has the same repairs as before had the last of them done again. */
export const newIn = (before: Repairs, after: Repairs): Step | undefined =>
  STEPS.find((step) => after[step] && after[step] !== before[step]) ?? (same(before, after) ? STEPS.findLast((step) => after[step]) : undefined);

/** Shorter than a picture of most footage. */
const SLACK = 0.05;
export const covers = ({ at, file }: Pick<Version, 'at' | 'file'>, { start, end }: Range): boolean => at <= start + SLACK && at + file.duration >= end - SLACK;

/** What a clip shows, in seconds of the footage before any repair. */
export function shownOf(clip: Clip, { at }: Pick<Version, 'at'>, fps: number): Range {
  const { start, end } = clipSource(clip, fps);
  return { start: at + start, end: at + end };
}

// ---------------------------------------------------------------------------------------------------------------------
// Slow motion

/** Pictures a second a file needs to have, so that a clip has a new one for every picture of the video. */
export function rateFor({ speed, ramp }: Pick<Clip, 'speed' | 'ramp'>, fps: number): number {
  const slowest = ramp?.length ? Math.min(...ramp.map((p) => p.speed)) : speed;
  return slowest > 0 && slowest < 1 ? exactFps(fps) / slowest : 0;
}

/** Whether a clip plays so slowly that its pictures stand for longer than those around it. */
export const stutters = (clip: Pick<Clip, 'speed' | 'ramp'>, file: Pick<Asset, 'fps'>, fps: number): boolean => file.fps > 0 && rateFor(clip, fps) > file.fps * 1.2;

const factorFor = (rate: number, fps: number): number => Math.min(MOST, Math.max(2, Math.ceil(rate / fps - (1 - NEARLY))));

// ---------------------------------------------------------------------------------------------------------------------
// What is to be made

export interface Placed {
  clip: Clip;
  version: Version;
}

/** A stretch of some footage that is repaired in one go. */
export interface Part {
  clipIds: string[];
  /** What the clips show, in seconds of the footage before any repair. */
  shown: Range;
  /** The same with a little more on both sides, so that the edges of the clips can still be moved afterwards. */
  made: Range;
  /** Pictures a second that are needed. 0: as many as there are. */
  rate: number;
}

const ROOM = 1;
/** Above this share all of a file is done, which leaves one version of it instead of several. */
const MOSTLY = 0.8;

/** The parts of one piece of footage that these clips show. Parts that would touch are one. */
export function partsOf(places: readonly Placed[], { duration }: Asset, fps: number): Part[] {
  const parts: Part[] = [];
  for (const { clip, shown } of places.map(({ clip, version }) => ({ clip, shown: shownOf(clip, version, fps) })).sort((a, b) => a.shown.start - b.shown.start)) {
    const made = { start: Math.max(0, shown.start - ROOM), end: Math.min(duration, shown.end + ROOM) };
    const last = parts.at(-1);
    const rate = rateFor(clip, fps);
    if (last && made.start <= last.made.end) {
      last.clipIds.push(clip.id);
      last.shown.end = Math.max(last.shown.end, shown.end);
      last.made.end = Math.max(last.made.end, made.end);
      last.rate = Math.max(last.rate, rate);
    } else parts.push({ clipIds: [clip.id], shown: { ...shown }, made, rate });
  }
  if (parts.reduce((sum, { made }) => sum + made.end - made.start, 0) < duration * MOSTLY) return parts;
  return [{ clipIds: parts.flatMap((p) => p.clipIds), shown: { start: parts[0]!.shown.start, end: Math.max(...parts.map((p) => p.shown.end)) }, made: { start: 0, end: duration }, rate: Math.max(...parts.map((p) => p.rate)) }];
}

export interface Route {
  /** What to go on from, or what was wished for when no steps are left. */
  from: Version;
  steps: Step[];
}

/** The shortest way to a version of these seconds with exactly these repairs. The footage itself always is one to begin with. */
export function routeTo(versions: readonly Version[], wish: Repairs, { shown, rate }: Pick<Part, 'shown' | 'rate'>): Route {
  const routes = versions.flatMap((from): Route[] => {
    const { done, file, root } = from;
    if (!covers(from, shown) || STEPS.some((step) => done[step] && done[step] !== wish[step])) return [];
    const steps = STEPS.filter((step) => wish[step] && !done[step]);
    // Nothing is added to pictures in between, and more of them are made from the filmed ones again.
    return done.smooth && (steps.length || file.fps < Math.min(rate, root.fps * MOST) * NEARLY) ? [] : [{ from, steps }];
  });
  return routes.sort((a, b) => a.steps.length - b.steps.length || b.from.file.duration - a.from.file.duration)[0]!;
}

/** The moment a picture begins, a hair early. Times are cut to a thousandth on the way, and one that came too late would skip the picture. */
const ontoPicture = (seconds: number, fps: number): number => (fps ? Math.floor((Math.floor(seconds * fps + 1e-6) / fps) * 1000) / 1000 : seconds);

/** Which seconds of a file to repair. Nothing: all of it. */
export function cut({ at, file }: Pick<Version, 'at' | 'file'>, { start, end }: Range): { from?: number; to?: number } {
  const [from, to] = [Math.max(0, start - at), Math.min(file.duration, end - at)];
  if (from < SLACK && to > file.duration - SLACK) return {};
  return { from: ontoPicture(from, file.fps), to: Math.round(to * 1000) / 1000 };
}

/** Larger pictures than the clips can show would only take longer. */
export function sizeFor(clips: readonly Clip[], root: Asset, canvas: Size): 'full' | '1080p' {
  const long = Math.max(root.width, root.height);
  if (long <= 1920 || clips.some((c) => c.fit === 'none')) return 'full';
  const largest = Math.max(...clips.map((clip) => {
    const { scale, scaleX, scaleY } = clip.transform;
    return (clipSize(clip, root, canvas).width / root.width) * Math.max(scaleX, scaleY) * Math.max(scale, ...(clip.keyframes['transform.scale'] ?? []).map((k) => k.v));
  }));
  return long * largest <= 1920 * 1.02 ? '1080p' : 'full';
}

/** "Interview, steady light, less noise" */
const nameOf = (root: Asset, wish: Repairs, steps: readonly Step[]): string => [bareName(root.name), ...STEPS.filter((step) => steps.includes(step) && wish[step]).map((step) => NAMES[step])].join(', ');

/** One step on the way: `from` with this done to it as well. */
export function requestFor(step: Step, from: Version, wish: Repairs, { made, rate }: Pick<Part, 'made' | 'rate'>, size: 'full' | '1080p'): MakeRequest {
  const { file, root, done } = from;
  const settings: NonNullable<MakeRequest['params']> = step === 'noise' ? { strength: wish.noise! } : step === 'smooth' ? { way: wish.smooth!, factor: factorFor(rate, file.fps) } : {};
  return {
    capability: 'repair-video', modelId: MODELS[step], name: nameOf(root, wish, [...STEPS.filter((s) => done[s]), step]), ...(root.role ? { role: root.role } : {}), binId: root.binId, tags: root.tags,
    inputs: { video: file.id }, params: { ...cut(from, made), ...settings, size },
  };
}

/** Why some footage cannot be repaired, or null. */
export function whyNot(file: Pick<Asset, 'status' | 'hasAlpha' | 'loops' | 'name'>): string | null {
  if (file.status !== 'ready') return `"${file.name}" is not ready yet.`;
  if (file.hasAlpha) return 'This was cut out. Repair the footage first, and cut it out afterwards.';
  return file.loops ? 'This is a moving picture that goes round and round, not footage.' : null;
}
