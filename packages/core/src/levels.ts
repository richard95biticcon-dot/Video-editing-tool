/**
 * How loud the passages of a recording are: somebody speaks up, leans back or gets carried away, and one sentence is louder than the next. One volume
 * for the whole recording cannot even that out. So it is worked out once for the file how far each passage is off, and a clip that is `even` plays it
 * without that.
 */
import { KEEPS_SOUND, stepBack } from './alternates';
import { clipSource } from './faces';
import { exactFps } from './time';
import { sentences } from './transcripts';
import type { Asset, Clip, Project, SpokenLevel, TranscriptWord } from './types';

/** Seconds without a word that end a line. */
const PAUSE = 0.3;
/** Decibels. Lines that are closer to each other are one passage, and what is off by less than `HEARD` stays as it was recorded. */
const SAME = 1.5;
const HEARD = 1;
/** The most a passage is turned up, because the room gets louder with it, and the most it is turned down. */
const [UP, DOWN] = [10, 15];
/** A word or two that somebody throws in are meant to be quieter: seconds, and the most they are turned up. */
const ASIDE = { seconds: 0.8, up: 3 };
/** Seconds in which the level changes between two words when there is no pause. */
const TURN = 0.05;

interface Line {
  start: number;
  end: number;
  /** LUFS while something is said, and for how many seconds that is. */
  loud: number;
  seconds: number;
}

const total = (list: readonly number[]): number => list.reduce((a, b) => a + b, 0);
const lufs = (power: number): number => -0.691 + 10 * Math.log10(power);

const both = (a: Line, b: Line): Line => ({
  start: a.start, end: Math.max(a.end, b.end), seconds: a.seconds + b.seconds,
  loud: 10 * Math.log10((10 ** (a.loud / 10) * a.seconds + 10 ** (b.loud / 10) * b.seconds) / (a.seconds + b.seconds)),
});

/** What is said, line by line, with how loud each is without the gaps between its words. */
function linesOf(words: readonly TranscriptWord[], power: readonly number[], step: number): Line[] {
  const lines: Line[] = [];
  for (const { start, end } of sentences([...words].sort((a, b) => a.start - b.start), { pause: PAUSE })) {
    const first = Math.floor(start / step);
    const heard = power.slice(first, Math.max(first + 1, Math.ceil(end / step)));
    const spoken = heard.filter((p) => p > total(heard) / heard.length / 10);
    const loud = lufs(total(spoken) / spoken.length);
    if (!(loud > -70)) continue;
    const line = { start, end, loud, seconds: spoken.length * step };
    const last = lines.at(-1);
    // Two people at the same time cannot be told apart by how loud it is.
    if (last && start < last.end - TURN) lines[lines.length - 1] = both(last, line);
    else lines.push(line);
  }
  return lines;
}

/** Neighbours that are about as loud as each other become one, the most alike first. */
function joined(lines: Line[]): Line[] {
  const list = [...lines];
  for (;;) {
    let [at, least] = [0, SAME];
    for (let i = 1; i < list.length; i++) {
      const apart = Math.abs(list[i]!.loud - list[i - 1]!.loud);
      if (apart < least) [at, least] = [i, apart];
    }
    if (!at) return list;
    list.splice(at - 1, 2, both(list[at - 1]!, list[at]!));
  }
}

/** The loudness that half of what is said stays under. */
function usual(lines: readonly Line[]): number {
  const half = total(lines.map((l) => l.seconds)) / 2;
  let so = 0;
  return [...lines].sort((a, b) => a.loud - b.loud).find((l) => (so += l.seconds) >= half)!.loud;
}

/** Where the level goes from one line to the next: in the pause between them, or in the quietest moment there is when nobody draws breath. */
function turn(a: Line, b: Line, power: readonly number[], step: number): [from: number, to: number] {
  if (b.start - a.end >= 4 * TURN) return [a.end + TURN, b.start - TURN];
  const wide = Math.max(1, Math.round(TURN / step));
  const at = (seconds: number) => Math.max(0, Math.round(seconds / step));
  let [best, least] = [0, Infinity];
  for (let i = at(Math.min(a.end, b.start) - 2 * TURN); i <= at(Math.max(a.end, b.start) + TURN); i++) {
    const sound = total(power.slice(i, i + wide));
    if (sound < least) [best, least] = [i, sound];
  }
  return [best * step, (best + wide) * step];
}

const round = (seconds: number): number => Math.round(seconds * 100) / 100;

/** How loud the passages of a recording are, from its words and its power as an ear weighs it, every `step` seconds. Empty when it is even. */
export function findLevels(words: readonly TranscriptWord[], power: readonly number[], step: number): SpokenLevel[] {
  const lines = joined(linesOf(words, power, step));
  if (!lines.length) return [];
  const level = usual(lines);
  const off = lines.map(({ loud, seconds }) => {
    const by = level - loud;
    return Math.abs(by) < HEARD ? 0 : Math.round(Math.max(-DOWN, Math.min(seconds < ASIDE.seconds ? ASIDE.up : UP, by)) * 10) / 10;
  });
  if (!off.some(Boolean)) return [];
  const levels: SpokenLevel[] = [];
  lines.forEach((line, i) => {
    const last = levels.at(-1);
    if (last && last.by === off[i]) return void (last.to = round(line.end));
    const [from, to] = last ? turn(lines[i - 1]!, line, power, step) : [0, line.start];
    if (last) last.to = round(from);
    levels.push({ from: round(to), to: round(line.end), by: off[i]! });
  });
  return levels;
}

/** Decibels that even out one moment of the file. Between two passages the level goes in a straight line. */
export function evenBy(levels: readonly SpokenLevel[], second: number): number {
  let [low, high] = [0, levels.length - 1];
  while (low < high) {
    const middle = (low + high) >> 1;
    if (levels[middle]!.to < second) low = middle + 1;
    else high = middle;
  }
  const [last, next] = [levels[low - 1], levels[low]];
  if (!next) return 0;
  return last && second < next.from ? last.by + ((next.by - last.by) * (second - last.to)) / (next.from - last.to) : next.by;
}

/** The recording a file has its sound from, and the second of it at which the file begins. A version that only looks different sounds like what it was made from. */
export function heardFrom(assets: Project['assets'], file: Asset): { recording: Asset; from: number } {
  const seen = new Set<string>();
  let [recording, from] = [file, 0];
  for (;;) {
    seen.add(recording.id);
    const step = KEEPS_SOUND.has(recording.ai?.capability ?? '') ? stepBack(recording) : null;
    const before = step && assets[step.id];
    if (!before || seen.has(before.id)) return { recording, from };
    [recording, from] = [before, from + step.from];
  }
}

/** Decibels that a clip adds to its recording at a second of the file, because its passages are to be equally loud. */
export function evenedAt(assets: Project['assets'], { audio, assetId = '' }: Pick<Clip, 'audio' | 'assetId'>, second: number): number {
  const levels = audio.even && assets[assetId] ? spokenLevels(assets, assets[assetId]) : undefined;
  return levels ? evenBy(levels, second) : 0;
}

/** LUFS of a recording once its passages are equally loud. As a whole it measures as loud as its loudest ones make it. */
export function evenedLoudness(loudness: number, levels: readonly SpokenLevel[] = []): number {
  const seconds = total(levels.map((l) => l.to - l.from));
  return seconds ? loudness - 10 * Math.log10(total(levels.map((l) => (l.to - l.from) * 10 ** (-l.by / 10))) / seconds) : loudness;
}

/** LUFS of a recording the way a clip plays it, before anybody turned the clip up or down. Undefined while it was not measured. */
export function playedLoudness(assets: Project['assets'], { audio, assetId = '' }: Pick<Clip, 'audio' | 'assetId'>): number | undefined {
  const file = assets[assetId];
  return file?.loudness === undefined ? undefined : evenedLoudness(file.loudness, audio.even ? spokenLevels(assets, file) : undefined);
}

/** Seconds of one voice in which somebody would notice that it gets louder and quieter. */
const LONG = 15;

/** The recordings that are heard for that long in these clips. */
export function heardLong(assets: Project['assets'], clips: readonly Clip[], fps: number): Asset[] {
  const seconds = new Map<Asset, number>();
  for (const { assetId = '', duration } of clips) if (assets[assetId]) seconds.set(assets[assetId], (seconds.get(assets[assetId]) ?? 0) + duration / exactFps(fps));
  return [...seconds].flatMap(([asset, heard]) => (heard >= LONG ? asset : []));
}

/** What stands out in these clips: how many passages of their recordings, how many of those are louder than the rest, and by how many decibels at most. */
export function unevenIn(assets: Project['assets'], clips: readonly Clip[], fps: number): { passages: number; louder: number; most: number; files: Asset[] } {
  const found = new Map<SpokenLevel, Asset>();
  for (const clip of clips) {
    const file = assets[clip.assetId ?? ''];
    const { start, end } = clipSource(clip, fps);
    const { recording, from } = file ? heardFrom(assets, file) : { recording: undefined, from: 0 };
    for (const level of recording?.levels ?? []) if (level.by && level.from < end + from - TURN && level.to > start + from + TURN) found.set(level, recording!);
  }
  const by = [...found.keys()].map((l) => l.by);
  return { passages: by.length, louder: by.filter((v) => v < 0).length, most: Math.max(0, ...by.map(Math.abs)), files: [...new Set(found.values())] };
}

/** Kept, so that the same file has the same list each time it is asked for. */
const parts = new WeakMap<SpokenLevel[], Map<number, readonly SpokenLevel[]>>();

/** How loud the passages of a file are, in its own seconds. Undefined while nobody has listened. */
export function spokenLevels(assets: Project['assets'], file: Asset): readonly SpokenLevel[] | undefined {
  const { recording: { levels }, from } = heardFrom(assets, file);
  if (!levels || !from) return levels;
  const known = parts.get(levels) ?? new Map<number, readonly SpokenLevel[]>();
  parts.set(levels, known);
  const part = known.get(from) ?? levels.map((l) => ({ ...l, from: l.from - from, to: l.to - from }));
  known.set(from, part);
  return part;
}
