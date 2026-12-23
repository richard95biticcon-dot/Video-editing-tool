/**
 * Shots on the beat of a song: how long each of them is seen, which part of it, and how fast it plays. Quiet music gets long shots, full music short
 * ones, and where the music changes there is always a cut. The edit makes exactly what is planned here, so it can be shown before.
 */
import { beatsOn } from './beats';
import { exactFps, secondsToFrames } from './time';
import { clipEnd, filledPart } from './timeline';
import type { Asset, Project, Track } from './types';

export const MONTAGE_PACES = ['calm', 'music', 'fast'] as const;
export type MontagePace = (typeof MONTAGE_PACES)[number];

/** Seconds a shot is seen where the music is quiet, and where it is full. */
const SEEN: Record<MontagePace, readonly [quiet: number, full: number]> = { calm: [5, 2.5], music: [4, 1], fast: [2, 0.5] };
/** Seconds. In less nobody sees what a shot shows. */
const LEAST = 0.38;
/** How full music counts that is alike from start to end, or that nobody has measured. */
const STEADY = 0.75;
/** Seconds at both ends of a film in which somebody presses the button. */
const BUTTON = 0.3;
/** Who films three pictures or more for each one of the video wants slow motion. Twice as many is how some phones film everything. */
const SLOW = 0.34;
/** From this many seconds on, slow motion is a quarter of the speed, before that half of it. */
const LONG = 1.9;

export interface Pulse {
  /** Frame of the timeline. */
  at: number;
  /** How much goes on in the music there, 0 to 1. Null when that was not measured. */
  drive: number | null;
  /** A bar begins here. */
  one: boolean;
}

export interface Stretch {
  from: number;
  to: number;
}

/** A film or a picture that is to be seen, and which seconds of it when somebody chose them. */
export interface MontageShot {
  assetId: string;
  from?: number | undefined;
  to?: number | undefined;
}

export interface MontageAsk {
  shots: readonly MontageShot[];
  /** Frames of the timeline: where the first shot begins, and what the last one does not go beyond. */
  start: number;
  end: number;
  /** Goes on until the end: shots come back with another part of them. Otherwise each is seen once. */
  fill: boolean;
  pace: MontagePace;
  /** Beats for every shot, whatever the music does. */
  beats?: number | undefined;
  /** Films with many pictures a second play in slow motion. */
  slow: boolean;
}

export interface MontageCut {
  /** Which of the shots it is, counted from 0. */
  shot: number;
  assetId: string;
  /** Frames of the timeline. */
  start: number;
  end: number;
  /** Second of the file. */
  from: number;
  speed: number;
}

export interface MontagePlan {
  cuts: MontageCut[];
  /** Shots that found no place, because the music was over or they are shorter than a beat. */
  left: number[];
}

const within = (value: number): number => Math.min(1, Math.max(0, value));
const middle = (values: readonly number[]): number => [...values].sort((a, b) => a - b)[values.length >> 1] ?? 0;
const mean = (values: readonly number[]): number => values.reduce((sum, v) => sum + v, 0) / Math.max(1, values.length);

/** The beats of the music on a track, in order. */
export function pulsesOn({ assets }: Pick<Project, 'assets'>, track: Pick<Track, 'clips'>, fps: number): Pulse[] {
  const all = track.clips.flatMap((clip): Pulse[] => {
    const asset = assets[clip.assetId ?? ''];
    if (!asset?.beats?.length || clip.speed <= 0) return [];
    return beatsOn(clip, asset, fps).flatMap(({ at: second, index, nth }) => {
      const at = clip.start + secondsToFrames((second - clip.sourceIn) / clip.speed, fps);
      const level = asset.drive?.[index];
      return at >= clip.start && at < clipEnd(clip) ? [{ at, drive: level === undefined ? null : level / 100, one: nth % (asset.repeats?.bar ?? 4) === 0 }] : [];
    });
  });
  // Two pieces of a song can meet on a beat, which belongs to both.
  return all.sort((a, b) => a.at - b.at).filter((pulse, i, list) => !i || pulse.at - list[i - 1]!.at > 2);
}

interface Bar extends Stretch {
  /** The beats in it, without the one it begins with. */
  beats: number[];
  drive: number | null;
}

function barsOf(pulses: readonly Pulse[], { start, end }: Pick<MontageAsk, 'start' | 'end'>, least: number): Bar[] {
  const inside = pulses.filter((p) => p.at >= start + least && p.at <= end - least);
  const edges = [start, ...inside.filter((p) => p.one).map((p) => p.at), end];
  const bars = edges.slice(1).map((to, i): Bar => {
    const from = edges[i]!;
    const drives = pulses.filter((p) => p.at >= from - 1 && p.at < to - 1).flatMap((p) => p.drive ?? []);
    return { from, to, beats: inside.flatMap((p) => (p.at > from && p.at < to ? p.at : [])), drive: drives.length ? mean(drives) : null };
  });
  // A piece of a bar at either end goes with the whole one beside it.
  const join = (a: Bar, b: Bar): Bar => ({ from: a.from, to: b.to, beats: [...a.beats, b.from, ...b.beats], drive: a.to - a.from > b.to - b.from ? a.drive : b.drive });
  const isPiece = (bar: Bar, beside: Bar) => bar.to - bar.from < 0.6 * (beside.to - beside.from);
  if (bars.length > 1 && isPiece(bars[0]!, bars[1]!)) bars.splice(0, 2, join(bars[0]!, bars[1]!));
  if (bars.length > 1 && isPiece(bars.at(-1)!, bars.at(-2)!)) bars.splice(-2, 2, join(bars.at(-2)!, bars.at(-1)!));
  return bars;
}

/** How full the music is in every bar: 0 as in its quietest parts, 1 as in its fullest. */
function fullness(bars: readonly Bar[], drives: readonly number[]): number[] {
  const sorted = [...drives].sort((a, b) => a - b);
  const [low, high] = [0.1, 0.9].map((part) => sorted[Math.floor(part * (sorted.length - 1))] ?? 0) as [number, number];
  return bars.map(({ drive }) => (drive === null || high - low < 0.15 ? STEADY : within((drive - low) / (high - low))));
}

interface Place extends Stretch {
  /** The beats in it, where it can end sooner. */
  beats: number[];
}

/** Cuts bars of `count` beats into places for shots. `beat`: seconds between two beats. */
function placesIn(bars: readonly Bar[], full: readonly number[], pace: MontagePace, beat: number, count: number): Place[] {
  const [quiet, loud] = SEEN[pace];
  const lengths = (count === 3 ? [1, 3, 6, 12] : [1, 2, 4, 8, 16]).filter((n) => n * beat >= LEAST);
  const wanted = full.map((f) => {
    const seconds = quiet * (loud / quiet) ** f;
    return lengths.reduce((best, n) => (Math.abs(Math.log((n * beat) / seconds)) < Math.abs(Math.log((best * beat) / seconds)) ? n : best));
  });
  // One bar that differs from those around it is a fill of the drums and no change of the music.
  const each = wanted.map((n, i) => (i && i < wanted.length - 1 && wanted[i - 1] === wanted[i + 1] ? wanted[i - 1]! : n));
  const places: Place[] = [];
  let row = 0;
  for (let i = 0; i < bars.length; ) {
    const n = each[i]!;
    row = i && each[i - 1] === n ? row + 1 : 1;
    if (n >= count) {
      const last = Math.min(bars.length, i + n / count);
      let j = i + 1;
      while (j < last && each[j] === n) j++;
      const run = bars.slice(i, j);
      places.push({ from: run[0]!.from, to: run.at(-1)!.to, beats: run.flatMap((bar, k) => [...(k ? [bar.from] : []), ...bar.beats]) });
      i = j;
      continue;
    }
    const { from, to, beats } = bars[i]!;
    // At the very beginning an odd beat goes with the first shot. Every fourth bar in a row ends twice as fast, as a drummer would play it.
    const isCut = (k: number) => (i ? k + 1 : beats.length - k) % n === 0 || (n === 2 && lengths[0] === 1 && row % 4 === 0 && k === count - 2);
    const edges = [from, ...beats.filter((_, k) => isCut(k)), to];
    places.push(...edges.slice(1).map((end, k) => ({ from: edges[k]!, to: end, beats: beats.filter((at) => at > edges[k]! && at < end) })));
    i++;
  }
  return places;
}

/** One shot for so many beats, counted from the first one, whatever the bars do. */
function placesEvery(pulses: readonly Pulse[], { start, end }: Pick<MontageAsk, 'start' | 'end'>, least: number, n: number): Place[] {
  const beats = pulses.filter((p) => p.at >= start + least && p.at <= end - least).map((p) => p.at);
  const edges = [start, ...beats.filter((_, k) => (k + 1) % n === 0), end];
  return edges.slice(1).map((to, k) => ({ from: edges[k]!, to, beats: beats.filter((at) => at > edges[k]! && at < to) }));
}

/** What of a shot can be seen: the seconds somebody chose or marked, else all of it. */
function partsOf(asset: Asset, { from, to }: MontageShot): { parts: Stretch[]; marked: boolean } {
  const { start, end } = filledPart(asset);
  if (from !== undefined || to !== undefined) return { parts: [{ from: Math.max(start, from ?? start), to: Math.min(end, to ?? end) }], marked: true };
  if (asset.subclips?.length) return { parts: asset.subclips.map((s) => ({ from: s.in, to: Math.min(end, s.out) })), marked: true };
  return { parts: [{ from: start, to: end }], marked: false };
}

const overlapOf = (a: Stretch, taken: readonly Stretch[]): number => taken.reduce((sum, b) => sum + Math.max(0, Math.min(a.to, b.to) - Math.max(a.from, b.from)), 0) / Math.max(1e-6, a.to - a.from);

/** How much the seconds of a file are worth seeing, 0 to 1. */
function worthOf({ worth }: Asset, { from, to }: Stretch): number {
  if (!worth?.scores.length) return 0.5;
  const last = worth.scores.length - 1;
  const first = Math.min(last, Math.floor(from / worth.step));
  const scores = worth.scores.slice(first, Math.max(first, Math.min(last, Math.ceil(to / worth.step) - 1)) + 1);
  // One bad moment spoils a shot.
  return (0.7 * mean(scores) + 0.3 * Math.min(...scores)) / 100;
}

/** The stretches of a film that are worth most, best first, and how much, 0 to 100. Empty while nobody has looked through it. */
export function bestStretches(asset: Asset, seconds = 2, most = 5): (Stretch & { score: number })[] {
  const { worth, duration } = asset;
  if (!worth) return [];
  const long = Math.min(seconds, duration);
  const all = Array.from({ length: Math.floor((duration - long) / worth.step + 1e-6) + 1 }, (_, i) => ({ from: i * worth.step, to: i * worth.step + long }))
    .map((part) => ({ ...part, score: Math.round(100 * worthOf(asset, part)) })).sort((a, b) => b.score - a.score || a.from - b.from);
  return all.reduce<(Stretch & { score: number })[]>((best, part) => (best.length < most && !overlapOf(part, best) ? [...best, part] : best), []);
}

/** Which seconds of a shot are seen, and which share of them was seen before. A marked part begins where it was marked. */
function bestPart(asset: Asset, shot: MontageShot, seconds: number, taken: readonly Stretch[]): { from: number; again: number } {
  const { parts, marked } = partsOf(asset, shot);
  const starts = parts.flatMap(({ from, to }) => {
    const last = Math.max(from, to - seconds);
    const step = Math.max(0.1, (last - from) / 2000);
    const all = marked ? [from, ...taken.map((t) => t.to).filter((at) => at > from && at <= last), last] : Array.from({ length: Math.floor((last - from) / step + 1e-6) + 1 }, (_, i) => from + i * step);
    return all.map((at) => ({ from: at, beyond: at + seconds > to + 0.05 ? 1 : 0 }));
  });
  const { duration, scenes, worth } = asset;
  const rated = starts.map(({ from, beyond }, i) => {
    const part = { from, to: from + seconds };
    const across = scenes?.some((cut) => cut > part.from + 0.05 && cut < part.to - 0.05) ? 1 : 0;
    const shaken = (from < BUTTON ? 0.1 : 0) + (part.to > duration - BUTTON ? 0.1 : 0);
    const liked = marked ? -0.001 * i : worthOf(asset, part) - shaken - (worth ? 0.02 : 0.2) * (Math.abs(from + seconds / 2 - duration / 2) / Math.max(1, duration));
    const again = overlapOf(part, taken);
    return { from, again, points: liked - across - beyond - 2 * again };
  });
  const best = rated.reduce((a, b) => (b.points > a.points + 1e-9 ? b : a));
  return { from: Math.round(Math.max(0, best.from) * 1000) / 1000, again: best.again };
}

interface Fit {
  from: number;
  speed: number;
  /** Frames it can fill at most. */
  frames: number;
  again: number;
}

/** How a shot would be seen for so many frames. */
function fitOf(asset: Asset, shot: MontageShot, frames: number, rate: number, slow: boolean, taken: readonly Stretch[]): Fit {
  if (asset.kind === 'image' || asset.loops) return { from: 0, speed: 1, frames, again: taken.length ? 1 : 0 };
  const seconds = frames / rate;
  const room = Math.max(...partsOf(asset, shot).parts.map(({ from, to }) => to - from));
  // Slower than this, pictures of the film would have to be shown twice.
  const slowest = asset.fps > rate * 1.05 ? rate / asset.fps : 1;
  const wanted = slow && slowest <= SLOW ? Math.max(slowest, seconds >= LONG ? 0.25 : 0.5) : 1;
  const speed = room < seconds * wanted ? Math.max(slowest, Math.floor((room / seconds) * 100) / 100) : wanted;
  const able = Math.min(frames, Math.floor((room / speed) * rate + 1e-6));
  return { ...bestPart(asset, shot, (able / rate) * speed, taken), speed, frames: able };
}

export function planMontage({ assets }: Pick<Project, 'assets'>, track: Pick<Track, 'clips'>, ask: MontageAsk, fps: number): MontagePlan {
  const rate = exactFps(fps);
  const least = LEAST * rate;
  const pulses = pulsesOn({ assets }, track, fps);
  const songs = [...new Set(track.clips.map((c) => c.assetId ?? ''))].flatMap((id) => (assets[id]?.beats ? assets[id] : []));
  const places = ask.beats
    ? placesEvery(pulses, ask, least, ask.beats)
    : fitted(barsOf(pulses, ask, least));
  function fitted(bars: Bar[]): Place[] {
    const beat = middle(pulses.slice(1).map((p, i) => p.at - pulses[i]!.at)) / rate;
    return placesIn(bars, fullness(bars, songs.flatMap((song) => song.drive ?? []).map((d) => d / 100)), ask.pace, beat, songs.find((song) => song.repeats)?.repeats?.bar ?? 4);
  }

  const seen = ask.shots.map((): Stretch[] => []);
  const cuts: MontageCut[] = [];
  const tooShort = new Set<number>();
  let turn = 0;
  while (places.length) {
    const place = places[0]!;
    const frames = place.to - place.from;
    const open = ask.shots.map((_, k) => (turn + k) % ask.shots.length).filter((i) => !tooShort.has(i) && (ask.fill || !seen[i]!.length));
    const others = open.length > 1 ? open.filter((i) => i !== cuts.at(-1)?.shot) : open;
    if (!others.length) break;
    const fit = (i: number) => fitOf(assets[ask.shots[i]!.assetId]!, ask.shots[i]!, frames, rate, ask.slow, seen[i]!);
    // Everything is seen once, in order. After that, what still has something new to show for that long comes first.
    let next = others.find((i) => !seen[i]!.length);
    if (next === undefined) {
      const rated = others.map((i) => ({ i, ...fit(i) }));
      const points = (r: (typeof rated)[number]) => r.frames / frames - r.again;
      next = (rated.find((r) => r.frames >= frames && r.again < 0.1) ?? rated.reduce((a, b) => (points(b) > points(a) ? b : a))).i;
    }
    const { from, speed, frames: able } = fit(next);
    // A film that is too short for its place ends on the last beat it reaches, and the next one takes the rest.
    const end = able >= frames ? place.to : place.beats.findLast((at) => at <= place.from + able);
    if (end === undefined) {
      tooShort.add(next);
      continue;
    }
    cuts.push({ shot: next, assetId: ask.shots[next]!.assetId, start: place.from, end, from, speed });
    seen[next]!.push({ from, to: from + ((end - place.from) / rate) * speed });
    if (end < place.to) places[0] = { from: end, to: place.to, beats: place.beats.filter((at) => at > end) };
    else places.shift();
    turn = next + 1;
  }
  return { cuts, left: seen.flatMap((parts, i) => (parts.length ? [] : [i])) };
}
