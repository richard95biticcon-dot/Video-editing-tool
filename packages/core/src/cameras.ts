/**
 * Which camera is on screen when several filmed the same talk: whoever speaks, a wide view now and then, and never a hurry.
 * All times are seconds on the clock that the recordings share.
 */
import { speakers } from './floor';
import { GLIMPSE } from './glimpses';
import { byteToPeak, type Peaks } from './peaks';
import { exactFps } from './time';
import type { Range } from './transcripts';
import type { Asset, FaceBox, FaceTrack, Ran } from './types';

export interface Speaking extends Range {
  who: string;
}

export interface View extends Range {
  assetId: string;
  /** The people it shows. */
  who: string[];
  /** It shows everybody. */
  wide: boolean;
}

export interface Shot extends Range {
  assetId: string;
}

const RATES = [23.976, 24, 25, 29.97, 30, 50, 59.94, 60] as const;

/** The frame of a cut from these cameras: the shape and the frame rate of the one with the most picture. Null when none of them has one. */
export function frameLike(cameras: readonly Pick<Asset, 'width' | 'height' | 'fps'>[]): { width: number; height: number; fps?: number } | null {
  const [largest] = [...cameras].sort((a, b) => b.width * b.height - a.width * a.height);
  if (!largest?.width) return null;
  const even = (side: number) => Math.round((side * 1080) / Math.min(largest.width, largest.height) / 2) * 2;
  const fps = RATES.reduce<number>((best, rate) => (Math.abs(exactFps(rate) - largest.fps) < Math.abs(exactFps(best) - largest.fps) ? rate : best), RATES[0]);
  return { width: even(largest.width), height: even(largest.height), ...(largest.fps ? { fps } : {}) };
}

// ---------------------------------------------------------------------------------------------------------------------
// Who speaks

/** Pauses up to this many seconds do not end somebody's turn. */
const BREATH = 1.5;

function joined(turns: Speaking[]): Speaking[] {
  const out: Speaking[] = [];
  for (const turn of turns) {
    const last = out.at(-1);
    if (last && last.who === turn.who && turn.start - last.end <= BREATH) last.end = Math.max(last.end, turn.end);
    else out.push({ ...turn });
  }
  return out;
}

export const turnsByWords = (words: readonly (Range & { speaker?: string })[]): Speaking[] =>
  joined(words.flatMap(({ start, end, speaker }) => (speaker ? [{ who: speaker, start, end }] : [])));

/** How loud a recording is from moment to moment, in dB, with one value every `step` seconds of the shared clock. */
export function levelsOf({ data, bucket, sampleRate }: Peaks, { at, pace }: Pick<Ran, 'at' | 'pace'>, { start, end }: Range, step: number): Float32Array {
  return Float32Array.from({ length: Math.max(0, Math.round((end - start) / step)) }, (_, i) => {
    const second = (start + i * step - at) / pace;
    return Math.max(-90, 20 * Math.log10(byteToPeak(data[Math.round((second * sampleRate) / bucket)] ?? 0)));
  });
}

/** dB below somebody's loudest speech from which on their microphone counts as silent. */
const SILENT = 24;
/** Seconds that levels are averaged over, and that another voice has to stay louder before it takes over. */
const [SMOOTH, STAYS] = [0.3, 0.25];

/**
 * Who is loudest on a microphone of their own. Every microphone is measured by how loud its own person gets, because one is
 * set higher than another and each of them hears the others too. Levels are in dB, one every `step` seconds.
 */
export function turnsByMicrophone(microphones: readonly { who: string; level: Float32Array }[], step: number): Speaking[] {
  const reach = Math.round(SMOOTH / 2 / step);
  const relative = microphones.map(({ level }) => {
    const sums = new Float64Array(level.length + 1);
    level.forEach((db, i) => (sums[i + 1] = sums[i]! + 10 ** (db / 10)));
    const smooth = level.map((_, i) => {
      const [a, b] = [Math.max(0, i - reach), Math.min(level.length, i + reach + 1)];
      return 10 * Math.log10((sums[b]! - sums[a]!) / (b - a) + 1e-12);
    });
    // Somebody may say little, so only the loudest moments are sure to be their own.
    const loudest = Float32Array.from(smooth).sort()[Math.floor(smooth.length * 0.995)] ?? 0;
    return smooth.map((db) => db - loudest);
  });
  const length = Math.max(0, ...relative.map((r) => r.length));
  const heard: Speaking[] = [];
  let [current, candidate, since] = [-1, -1, 0];
  const say = (who: number, from: number, to: number) => who >= 0 && to > from && heard.push({ who: microphones[who]!.who, start: from * step, end: to * step });
  let from = 0;
  for (let i = 0; i <= length; i++) {
    let best = -1;
    for (let m = 0; i < length && m < relative.length; m++) {
      const db = relative[m]![i] ?? -Infinity;
      if (db > -SILENT && (best < 0 || db > relative[best]![i]!)) best = m;
    }
    if (best !== candidate) [candidate, since] = [best, i];
    if (candidate === current || (i < length && (i - since) * step < STAYS)) continue;
    say(current, from, Math.min(since, length));
    [current, from] = [candidate, since];
  }
  return joined(heard);
}

/** Seconds between two looks at the mouths of all cameras. */
const LOOK = 0.2;
/** Seconds that a mouth goes on moving when somebody talks. A smile is over before that. And how much of it there has to be to know how they talk. */
const [TALKS, KNOWN] = [2, 3];
/** How far a mouth moves on average while its person talks, and up to where it is only the trembling of the picture. */
const [CLEARLY, STILL] = [0.2, 0.01];

/** How many times further each mouth would have to move to be seen as clearly as others. 1 for those that are, and for people who only listen. */
const faintness = (moves: readonly number[][]): number[] => moves.map((row) => {
  const own: number[] = [];
  for (let i = 0, from = 0; i <= row.length; i++) {
    // While nobody's moves more.
    if (i < row.length && row[i]! > STILL && moves.every((other) => other[i]! <= row[i]!)) continue;
    if ((i - from) * LOOK >= TALKS) own.push(...row.slice(from, i));
    from = i + 1;
  }
  return own.length * LOOK < KNOWN ? 1 : Math.max(1, CLEARLY / own.sort((a, b) => a - b)[own.length >> 1]!);
});

/**
 * Whose mouth moves, from cameras that show one person each. Every mouth is measured by how far it moves while it talks, because under a beard, or with
 * somebody who mumbles, that is a quarter of what others do.
 */
export function turnsByMouths(cameras: readonly { who: string; faces: FaceTrack; at: number; pace: number }[], { start, end }: Range): Speaking[] {
  const looks = Array.from({ length: Math.max(0, Math.ceil((end - start) / LOOK)) }, (_, i) => start + i * LOOK);
  const moves = cameras.map(({ faces, at, pace }) => {
    const talk = looks.map((second) => Math.max(0, ...(faces.samples[Math.round((second - at) / pace / faces.interval)] ?? []).map((b) => b.talk ?? 0)));
    // Between two syllables it is closed, so what counts is the second around each look.
    return talk.map((_, i) => talk.slice(Math.max(0, i - 2), i + 3).reduce((sum, v, _k, all) => sum + v / all.length, 0));
  });
  const more = faintness(moves);
  // Told apart by where they sit, so everybody gets a place of their own.
  const samples = looks.map((_, i) => ({ cut: false, boxes: moves.map((row, seat): FaceBox => ({ x: seat, y: 0, w: 1, h: 1, talk: row[i]! * more[seat]! })) }));
  const who = speakers(samples, LOOK);
  return joined(who.flatMap((seat, i) => (seat === null ? [] : [{ who: cameras[seat]!.who, start: start + i * LOOK, end: start + (i + 1) * LOOK }])));
}

// ---------------------------------------------------------------------------------------------------------------------
// Where to cut

/** Finds the best moment for a cut within a range: between two words, where it is quietest. `level` is in dB, one every `step` seconds. */
export function calmest(level: Float32Array, step: number, words: readonly Range[]): (range: Range) => number {
  const inWord = (at: number): boolean => {
    let [lo, hi] = [0, words.length];
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (words[mid]!.start <= at) lo = mid + 1;
      else hi = mid;
    }
    // Words of two people can overlap.
    return words.slice(Math.max(0, lo - 4), lo).some((w) => at > w.start + 0.02 && at < w.end - 0.02);
  };
  const quiet = (i: number) => (level[i - 2] ?? -90) + (level[i - 1] ?? -90) + 2 * (level[i] ?? -90) + (level[i + 1] ?? -90) + (level[i + 2] ?? -90);
  return ({ start, end }) => {
    const middle = (start + end) / 2;
    let [best, cost] = [middle, Infinity];
    for (let i = Math.ceil(start / step); i <= Math.floor(end / step); i++) {
      const at = i * step;
      const now = quiet(i) / 6 + (inWord(at) ? 40 : 0) + Math.abs(at - middle);
      if (now < cost) [best, cost] = [at, now];
    }
    return best;
  };
}

// ---------------------------------------------------------------------------------------------------------------------
// Shots

export interface Rhythm {
  /** Seconds. No shot is shorter when it can be avoided. */
  shortest: number;
  /** Seconds between two wide views. 0 for none, except where nobody else can be shown. */
  wideEvery: number;
}

/** Seconds: a remark shorter than this gets no picture of its own. */
const REMARK = 1;
/** Seconds that a wide view stays. */
const WIDE = 4;

const covers = (view: Range, { start, end }: Range): boolean => view.start <= start + 0.02 && view.end >= end - 0.02;
const lasts = ({ start, end }: Range): number => end - start;

const merged = (shots: Shot[]): Shot[] => shots.reduce<Shot[]>((out, shot) => {
  const last = out.at(-1);
  if (last && last.assetId === shot.assetId && Math.abs(last.end - shot.start) < 0.001) last.end = shot.end;
  else out.push({ ...shot });
  return out;
}, []);

/**
 * Everybody in one frame where no camera shows everybody, as in a talk between two places: the closest view of each of them, side by side. Null when one
 * view would do, or when they are too many to look at. Its name is that of all its cameras.
 */
export function sideBySide(views: readonly View[], most: number): View | null {
  const people = [...new Set(views.flatMap((v) => v.who))];
  const closest = people.map((who) => views.filter((v) => v.who.includes(who)).sort((a, b) => a.who.length - b.who.length || lasts(b) - lasts(a))[0]!);
  const seen = views.filter((v) => closest.includes(v));
  const both = { start: Math.max(...seen.map((v) => v.start)), end: Math.min(...seen.map((v) => v.end)) };
  return seen.length > 1 && seen.length <= most && both.end > both.start ? { assetId: seen.map((v) => v.assetId).join(' '), who: people, wide: true, ...both } : null;
}

/** The cameras of a shot, one by one. */
export const camerasOfShot = ({ assetId, ...time }: Shot): Shot & { beside?: string[] } => {
  const [first, ...beside] = assetId.split(' ');
  return { assetId: first!, ...time, ...(beside.length ? { beside } : {}) };
};

/** What can be seen for a while in place of a view: the closest other picture of whoever says most of it, or that of everybody. */
export function otherView(views: readonly View[], turns: readonly Speaking[], assetId: string, part: Range): string | undefined {
  const share = (t: Range) => Math.min(t.end, part.end) - Math.max(t.start, part.start);
  const most = turns.reduce<Speaking | null>((best, t) => (share(t) > (best ? share(best) : 0) ? t : best), null);
  const there = views.filter((v) => v.assetId !== assetId && covers(v, part) && (v.wide || (most && v.who.includes(most.who))));
  return there.sort((a, b) => Number(a.wide) - Number(b.wide) || a.who.length - b.who.length)[0]?.assetId;
}

/** `jumps` are the moments, in order, at which a part of the talk is missing. */
export function decideShots(views: readonly View[], turns: readonly Speaking[], range: Range, { shortest, wideEvery }: Rhythm, calm: (range: Range) => number, jumps: readonly number[] = []): Shot[] {
  const viewOf = (assetId: string): View => views.find((v) => v.assetId === assetId)!;
  const wides = views.filter((v) => v.wide);
  const long = turns.filter((t) => lasts(t) >= REMARK);
  // Where nobody says more than a remark, the longest one is what it is about.
  const said = long.length ? long : turns.filter((t) => t.end > range.start && t.start < range.end).sort((a, b) => lasts(b) - lasts(a)).slice(0, 1);
  // A cut in the talk is the best moment for another camera.
  const rest = (room: Range): number => jumps.find((at) => at >= room.start && at <= room.end) ?? calm(room);

  // Who is to be seen from one moment to the next. A view that did not run all of the time is replaced where it is missing.
  const edges = [...new Set([range.start, range.end, ...said.map((t) => t.start), ...views.flatMap((v) => [v.start, v.end])])].filter((e) => e >= range.start && e <= range.end).sort((a, b) => a - b);
  let last: View | undefined;
  let shots = merged(edges.slice(0, -1).flatMap((start, i): Shot[] => {
    const part = { start, end: edges[i + 1]! };
    const turn = said.findLast((t) => t.start <= start + 0.001) ?? said[0];
    const there = views.filter((v) => covers(v, part));
    const close = there.filter((v) => !v.wide && turn && v.who.includes(turn.who)).sort((a, b) => a.who.length - b.who.length)[0];
    last = close ?? there.find((v) => v.wide) ?? there.find((v) => v === last) ?? there[0];
    return last ? [{ assetId: last.assetId, ...part }] : [];
  }));

  // Where the talk goes back and forth faster than anybody can look, everybody is shown, or the picture stays.
  for (let i = 0; i < shots.length; ) {
    if (lasts(shots[i]!) >= shortest || shots.length === 1) {
      i++;
      continue;
    }
    let end = i;
    while (end + 1 < shots.length && lasts(shots[end + 1]!) < shortest) end++;
    const run = { start: shots[i]!.start, end: shots[end]!.end };
    const wide = wides.find((v) => covers(v, run));
    if (wide && end > i && lasts(run) >= shortest) shots.splice(i, end - i + 1, { assetId: wide.assetId, ...run });
    else {
      const [before, after] = [shots[i - 1], shots[i + 1]];
      if (before && covers(viewOf(before.assetId), { start: before.start, end: shots[i]!.end })) before.end = shots[i]!.end;
      else if (after && covers(viewOf(after.assetId), { start: shots[i]!.start, end: after.end })) after.start = shots[i]!.start;
      else {
        i++;
        continue;
      }
      shots.splice(i, 1);
    }
    shots = merged(shots);
    i = 0;
  }

  // The cut comes in the pause before the first word rather than on it.
  for (let i = 1; i < shots.length; i++) {
    const [before, after] = [shots[i - 1]!, shots[i]!];
    const [a, b] = [viewOf(before.assetId), viewOf(after.assetId)];
    const room = { start: Math.max(before.start + shortest, after.start - 0.6, b.start), end: Math.min(after.end - shortest, after.start + 0.1, a.end) };
    if (Math.abs(before.end - after.start) < 0.001 && room.end > room.start) before.end = after.start = rest(room);
  }

  if (jumps.length) shots = withoutJumps(shots, jumps, shortest, (assetId, part) => otherView(views, turns, assetId, part), rest);

  return wideEvery > 0 ? withWideViews(shots, wides, Math.max(WIDE, shortest), shortest, wideEvery, rest) : shots;
}

/** Where a part of the talk is missing and the same camera goes on, whoever speaks jumps. Another picture hides that, and makes way again after a while. */
function withoutJumps(shots: readonly Shot[], jumps: readonly number[], shortest: number, instead: (assetId: string, part: Range) => string | undefined, calm: (range: Range) => number): Shot[] {
  const out: Shot[] = [];
  const show = (assetId: string, part: Range): void => {
    const last = out.at(-1);
    if (last?.assetId === assetId && last.end === part.start) last.end = part.end;
    else out.push({ assetId, ...part });
  };
  for (const { assetId, start: from, end: to } of shots) {
    const places = [from, ...jumps.filter((at) => at > from && at < to), to];
    for (const [i, start] of places.slice(0, -1).entries()) {
      const [end, last] = [places[i + 1]!, out.at(-1)];
      // Right after a change of camera nobody has seen yet how they sat before.
      const goesOn = jumps.includes(start) && last?.assetId === assetId && last.end === start && lasts(last) >= GLIMPSE;
      const other = goesOn && end - start >= REMARK ? instead(assetId, { start, end }) : undefined;
      const back = !other ? start : end - start < WIDE + shortest ? end : calm({ start: start + WIDE - 1, end: start + WIDE });
      if (other) show(other, { start, end: back });
      if (back < end) show(assetId, { start: back, end });
    }
  }
  return out;
}

/** Shows everybody at the beginning and every now and then, inside shots that are long enough for it. */
function withWideViews(shots: Shot[], wides: View[], length: number, shortest: number, every: number, calm: (range: Range) => number): Shot[] {
  const out: Shot[] = [];
  let next = shots[0]?.start ?? 0;
  for (const shot of shots) {
    if (wides.some((v) => v.assetId === shot.assetId)) {
      next = shot.end + every;
      out.push(shot);
      continue;
    }
    let rest = { ...shot };
    for (;;) {
      const first = !out.length;
      // Not right after a cut: it would look as if it had been a mistake.
      const wanted = first ? rest.start : Math.max(next, rest.start + shortest);
      const from = first ? rest.start : calm({ start: Math.max(rest.start + shortest, wanted - 2), end: wanted + 2 });
      if (next > rest.end || from + length + shortest + 1.5 > rest.end) break;
      const to = calm({ start: from + Math.max(shortest, length - 0.5), end: from + length + 1.5 });
      const wide = wides.find((v) => covers(v, { start: from, end: to }));
      if (!wide) break;
      if (from > rest.start) out.push({ ...rest, end: from });
      out.push({ assetId: wide.assetId, start: from, end: to });
      rest = { ...rest, start: to };
      next = to + every;
    }
    out.push(rest);
  }
  return out;
}
