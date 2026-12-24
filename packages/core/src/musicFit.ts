/**
 * Cuts a piece of music to a length: it leaves out, or plays again, what lies between two places that sound alike, so that
 * its real ending comes last. Which places those are was found in the file; here the ones that add up are chosen.
 */
import { exactFps } from './time';
import { clearRange, clipEnd, positionOfSourceTime, sourceSpan } from './timeline';
import type { Asset, Clip, Project, Repeat, Repeats, Sequence, Track } from './types';

/** Where the music is left and where it carries on, seconds in the file. */
export interface Jump extends Pick<Repeat, 'likeness' | 'same'> {
  from: number;
  to: number;
  /** What it skips or plays again is whole bars, so nobody who counts along stumbles. */
  even: boolean;
}

export interface MusicFit {
  /** Where the music comes in, seconds in the file. */
  from: number;
  jumps: Jump[];
  /** Seconds of music until the last sound has died away, and until it is so quiet that it may stop. */
  length: number;
  least: number;
  /** How fast it has to run, times its own tempo. */
  pace: number;
  /** Seconds by which the ending is still early (more than 0) or late (less than 0). */
  over: number;
  /** What there is against it: 0 is a piece that has the right length anyway, below 1 is fine, above 2 can clearly be heard. */
  cost: number;
}

export interface FitAsk {
  /** Where the music comes in, seconds in the file. */
  from: number;
  /** How long it has to last. */
  seconds: number;
  /** What it costs to come in later instead. Left out: it keeps its beginning. */
  later?: number;
  /** How many answers. */
  ways?: number;
}

/** Music may run this much faster or slower. Radio stations do the same, and it goes unnoticed: it is a third of a semitone. */
export const GIVE = 0.02;
/** Beats played in one go, at least, so that the music is not chopped up. */
const RUN = 8;
/** A beat begins this many seconds before it is felt. */
export const LEAD = 0.02;
/** A silence at the end of a video that is shorter than this is only the music ringing out, seconds. */
export const RINGS_OUT = 0.5;

/** What speaks against a jump: fewer are better, and a change nobody hears is better. Half a bar more or less is a common turn in songs, a single beat is a stumble. */
const against = ({ likeness }: Repeat, beats: number, bar: number): number => 0.15 + 1.6 * (1 - likeness) + (beats % bar === 0 ? 0 : bar === 4 && beats % 2 === 0 ? 0.2 : 0.5);
/** What speaks against an ending that comes this many seconds early or late. */
const amiss = (seconds: number): number => (seconds > 0.02 ? 0.3 + 1.2 * seconds : 0);
/** What speaks against fading out the last chord while it still rings, given how much of its ringing is lost. */
const unrung = (share: number): number => 0.15 * Math.min(1, Math.max(0, share));
/** What speaks against another tempo: nothing at first. */
const strained = (pace: number): number => 0.25 * Math.max(0, (Math.abs(pace - 1) - 0.005) / (GIVE - 0.005));

/** Ways to play music for this many seconds so that it ends with its own ending. The best comes first, the others jump elsewhere. */
export function fitMusic(beats: readonly number[], repeats: Repeats, { from, seconds, later, ways = 1 }: FitAsk): MusicFit[] {
  const grid = beats.filter((t) => t < repeats.end);
  const first = grid.findIndex((t) => t >= from - LEAD);
  const whole = finish(repeats, from, seconds, [], 0);
  if (first < 0 || grid.length - first < 2) return [later === undefined || whole.over >= 0 ? whole : finish(repeats, repeats.end - seconds, seconds, [], later)];
  const last = grid.length - 1;
  const step = (grid[last]! - grid[first]!) / (last - first);
  const wanted = Math.round((seconds - (grid[first]! - from) - (repeats.end - grid[last]!)) / step);
  // Where the tempo wanders, the number of beats says less about the time they take.
  const spread = 6 + Math.ceil(Math.abs(wanted) * 0.03);
  const [low, high] = [Math.max(1, wanted - spread), Math.max(1, wanted + spread)];
  const one = nearest(grid, repeats.one);
  const starts = grid.map((_, p) => (p === first ? 0 : p > first && later !== undefined ? later + ((p - one) % repeats.bar ? 0.2 : 0) : Infinity));
  const moves = movesOf(grid, repeats);
  const found: MusicFit[] = whole.cost < 0.3 ? [whole] : [];
  const used: Route[] = found.map(() => ({ start: first, moves: [], cost: 0 }));
  while (found.length < ways) {
    const open = moves.filter((m) => !used.some((r) => r.moves.some((u) => Math.abs(u.i - m.i) < RUN && Math.abs(u.j - u.i) === Math.abs(m.j - m.i))));
    const fits = routes(starts.map((cost, p) => (used.some((r) => !r.moves.length && r.start === p) ? Infinity : cost)), open, low, high)
      .map((route) => ({ route, fit: finish(repeats, route.start === first ? from : grid[route.start]! - LEAD, seconds, route.moves, route.cost) }));
    const best = fits.reduce<(typeof fits)[number] | null>((a, b) => (!a || b.fit.cost < a.fit.cost ? b : a), null);
    if (!best) break;
    found.push(best.fit);
    used.push(best.route);
  }
  return found.length ? found.sort((a, b) => a.cost - b.cost) : [whole];
}

interface Move extends Jump {
  /** Beats, counted from the start of the file. */
  i: number;
  j: number;
  cost: number;
}

/** Every pair of places works both ways: on to the later one, and back to the earlier one. Before a beat at the very start there is no sound to blend into. */
function movesOf(grid: readonly number[], { bar, places }: Repeats): Move[] {
  return places.flatMap((place) => {
    const [i, j] = [nearest(grid, place.a), nearest(grid, place.b)];
    if (i === j || place.a < 0.1 || Math.abs(grid[i]! - place.a) > 0.1 || Math.abs(grid[j]! - place.b) > 0.1) return [];
    const { likeness, same, a, b } = place;
    const [cost, even] = [against(place, j - i, bar), (j - i) % bar === 0];
    return [{ i, j, from: a, to: b, likeness, same, even, cost }, { i: j, j: i, from: b, to: a, likeness, same, even, cost }];
  });
}

function nearest(grid: readonly number[], time: number): number {
  let [lo, hi] = [0, grid.length - 1];
  while (hi - lo > 1) {
    const middle = (lo + hi) >> 1;
    if (grid[middle]! <= time) lo = middle;
    else hi = middle;
  }
  return time - grid[lo]! <= grid[hi]! - time ? lo : hi;
}

function finish(repeats: Repeats, from: number, seconds: number, moves: readonly Jump[], cost: number): MusicFit {
  const skipped = moves.reduce((sum, m) => sum + m.to - m.from, 0);
  const [length, least] = [repeats.end - from - skipped, repeats.fades - from - skipped];
  const pace = Math.max(1 - GIVE, Math.min(1 + GIVE, seconds > length ? length / seconds : seconds < least ? least / seconds : 1));
  const over = seconds > length ? Math.max(0, seconds - length / pace) : seconds < least ? Math.min(0, seconds - least / pace) : 0;
  return { from, jumps: moves.map(({ from: a, to, likeness, same, even }) => ({ from: a, to, likeness, same, even })), length, least, pace, over, cost: cost + strained(pace) + amiss(Math.abs(over)) + unrung((length / pace - seconds) / Math.max(0.1, length - least)) };
}

interface Route {
  /** Beat at which the music comes in. */
  start: number;
  moves: Move[];
  cost: number;
}

/**
 * The best route to the last beat for every number of beats between `low` and `high`. `starts` says what it costs to come in at
 * each beat. Kept for each beat that is heard and each beat of the file: what it costs to be there with a whole run behind one
 * (`settled`), and to have just jumped there (`landed`).
 */
function routes(starts: readonly number[], moves: readonly Move[], low: number, high: number): Route[] {
  const beats = starts.length;
  const run = Math.max(3, Math.min(RUN, Math.floor(high / 3)));
  const cells = (high + 1) * beats;
  const settled = new Float32Array(cells).fill(Infinity);
  const landed = new Float32Array(cells).fill(Infinity);
  /** Whether the run behind one is just long enough, and which move led here. */
  const fresh = new Uint8Array(cells);
  const by = new Int32Array(cells).fill(-1);
  landed.set(starts);
  for (let k = 0; k <= high; k++) {
    const row = k * beats;
    for (let p = 0; p < beats; p++) {
      const on = k && p ? settled[row - beats + p - 1]! : Infinity;
      const after = k >= run && p >= run ? landed[row - run * beats + p - run]! : Infinity;
      settled[row + p] = Math.min(on, after);
      if (after < on) fresh[row + p] = 1;
    }
    for (const [index, { i, j, cost }] of moves.entries()) {
      const total = settled[row + i]! + cost;
      if (total >= landed[row + j]!) continue;
      landed[row + j] = total;
      by[row + j] = index;
    }
  }
  const out: Route[] = [];
  for (let k = low; k <= high; k++) {
    const cost = settled[k * beats + beats - 1]!;
    if (cost === Infinity) continue;
    const route: Move[] = [];
    let [at, p] = [k, beats - 1];
    for (;;) {
      while (!fresh[at * beats + p]) [at, p] = [at - 1, p - 1];
      [at, p] = [at - run, p - run];
      const move = moves[by[at * beats + p]!];
      if (!move) break;
      route.unshift(move);
      p = move.i;
    }
    out.push({ start: p, moves: route, cost });
  }
  return out;
}

// ---------------------------------------------------------------------------------------------------------------------
// Music on the timeline

/** Where the picture is over, or everything (but this music) when there is none. */
export function pictureEnd({ tracks }: Pick<Sequence, 'tracks'>, music?: Track): number {
  const last = (some: Track[]) => Math.max(0, ...some.flatMap((t) => t.clips.map(clipEnd)));
  return last(tracks.filter((t) => t.kind === 'video')) || last(tracks.filter((t) => t !== music));
}

/** The pieces of one song that follow each other without a gap, because it was cut to fit or laid end to end. */
export function musicRun({ clips }: Pick<Track, 'clips'>, clip: Clip): Clip[] {
  const at = clips.indexOf(clip);
  const joined = (a: Clip | undefined, b: Clip | undefined): boolean => !!a && !!b && a.kind === 'audio' && b.kind === 'audio' && a.assetId === b.assetId && clipEnd(a) === b.start;
  let [from, to] = [at, at];
  while (joined(clips[from - 1], clips[from])) from--;
  while (joined(clips[to], clips[to + 1])) to++;
  return clips.slice(from, to + 1);
}

/**
 * When a piece of music is over, given its last clip, in frames of the timeline. `own`: with its own ending. Otherwise it stops or
 * fades out somewhere in the middle.
 */
export function musicEnding(asset: Asset, last: Clip, fps: number): { at: number; own: boolean } {
  const { end, fades } = asset.repeats ?? { end: asset.duration, fades: asset.duration - 0.4 };
  const own = !last.reversed && last.sourceIn + sourceSpan(last, fps) >= fades - 0.05;
  return { own, at: Math.min(clipEnd(last), own ? Math.ceil(positionOfSourceTime(last, end, fps)) : Infinity) };
}

/**
 * Stops the music of a track at a frame. Where it came to its own ending until now, it would break off in the middle of the tune, so it fades out.
 * What was cut off before stays that way, because a video that loops may be meant to.
 */
export function stopMusic({ assets }: Pick<Project, 'assets'>, track: Track, at: number, fps: number, newId: () => string): void {
  const ends = (clip: Clip | undefined): boolean => {
    const asset = assets[clip?.assetId ?? ''];
    return !!asset && musicEnding(asset, clip!, fps).own;
  };
  const whole = ends(track.clips.at(-1));
  clearRange(track, at, Number.MAX_SAFE_INTEGER, fps, newId);
  const last = track.clips.at(-1);
  if (!whole || !last || clipEnd(last) < at || last.audio.fadeOut || ends(last)) return;
  last.audio.fadeOut = Math.min(Math.round(1.5 * exactFps(fps)), last.duration);
}

export type Heard = 'no' | 'hardly' | 'maybe';
/** Whether a listener notices that the music was cut. */
export const noticed = (likeness: number, wholeBars: boolean): Heard => (likeness < 0.65 || !wholeBars ? 'maybe' : likeness < 0.9 ? 'hardly' : 'no');

/** The places where a piece of music was cut, each by the clip that begins there. Null: a cut somebody made by hand. */
export function musicJoins({ repeats, beats = [] }: Asset, run: readonly Clip[], fps: number): { clip: Clip; heard: Heard | null }[] {
  return run.slice(1).flatMap((clip, i) => {
    const before = run[i]!;
    const at = before.sourceIn + sourceSpan(before, fps);
    const [low, high] = [Math.min(at, clip.sourceIn), Math.max(at, clip.sourceIn)];
    if (high - low < 1e-3) return [];
    const place = repeats?.places.find(({ a, b }) => Math.abs(high - low - (b - a)) < 1e-3 && Math.abs(a - low) < 0.1);
    return [{ clip, heard: place && beats.length ? noticed(place.likeness, (nearest(beats, place.b) - nearest(beats, place.a)) % repeats!.bar === 0) : null }];
  });
}
