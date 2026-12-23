/** Who is on screen while people in one picture talk: whoever has the floor, both while they talk to each other, and never a hurry. */
import { exactFps } from './time';
import { clipEnd, positionOfSourceTime, sourceSpan, sourceTimeAt } from './timeline';
import type { Asset, Clip, FaceBox } from './types';
import { firstAbove } from './util';

/** What was found at one moment. The moments of a row are evenly spaced. */
export interface Look {
  boxes: readonly FaceBox[];
  /** Another picture was seen just before: another shot, or something else on the timeline. */
  cut: boolean;
  /** Something was cut out of the recording right here, so the picture jumps anyway. */
  jump?: boolean;
  /** Not the time for showing two. */
  alone?: boolean;
  /** Whose voices are heard, where the transcript says it. */
  heard?: readonly string[];
  /** Whose faces these are, in the order of the boxes. Empty for somebody whose voice is never heard, left out where nobody knows. */
  names?: readonly (string | undefined)[];
}

export interface Choice {
  /** Two people are shown while they talk to each other, or in every shot in which two are there. */
  both?: boolean | 'always';
  /** Not whoever talks, but this one: 1 is the second most prominent person, and so on. */
  only?: number;
}

/** People this far apart, as a share of the width, can each have a picture of their own. */
export const APART = 0.15;

/** What a second costs in which somebody talks who is not on screen, and one in which two are shown, each of them small, though only one talks. */
const UNSEEN = 1.6;
const SMALL = 0.4;
/** What a second costs in which only one is shown although two are wanted all the time. Less than one with an empty half, so that nobody has it for long. */
const LONELY = 0.5;
/** What it costs to show somebody else. Against a second unseen, it says how long a remark has to be before the picture goes along. */
const CHANGE = 1.1;
const AT_A_JUMP = 0.8;
/** More than anything else could. */
const NEVER = 1000;
/** What it costs to begin with somebody far in the background. */
const MINOR = 0.3;
/** Seconds somebody has to be there to get half of the picture. */
const STAYS = 2;
/** More people than this are not told apart by who talks: it is a crowd. */
const MOST = 5;

const ramp = (value: number, from: number, to: number): number => Math.min(1, Math.max(0, (value - from) / (to - from)));

/** How sure it is that each of these people talks. Listeners smile and nod, so a mouth counts for less beside one that moves far more. */
function talking(boxes: readonly FaceBox[]): number[] {
  const most = Math.max(0, ...boxes.map((b) => b.talk ?? 0));
  return boxes.map(({ talk = 0 }) => (most ? ramp(talk, 0.04, 0.14) * ramp(talk / most, 0.25, 0.65) : 0));
}

interface Seat {
  x: number;
  y: number;
  /** The last look at which somebody sat there. */
  last: number;
  /** How much of the picture their face takes up, added up over all looks, and at how many it was seen. */
  size: number;
  seen: number;
}

/** Tells the people of one shot apart by where they are. `at` holds the seat of every face at every look. */
export function seated(looks: readonly Pick<Look, 'boxes'>[], every: number): { seats: Seat[]; at: number[][] } {
  const seats: Seat[] = [];
  const at = looks.map(({ boxes }, i) => {
    const places: number[] = boxes.map(() => -1);
    const pairs = boxes.flatMap((box, b) => seats.flatMap((seat, s) => {
      const away = Math.hypot(seat.x - box.x, seat.y - box.y);
      // Somebody who was not seen for a while can have gone further. The only one there is always the same.
      const reach = 0.14 + Math.min(0.2, (i - seat.last - 1) * every * 0.15);
      return away < reach || (boxes.length === 1 && seats.length === 1) ? [{ b, s, away }] : [];
    }));
    const taken = new Set<number>();
    for (const { b, s } of pairs.sort((p, q) => p.away - q.away)) {
      if (places[b]! >= 0 || taken.has(s)) continue;
      places[b] = s;
      taken.add(s);
    }
    boxes.forEach((box, b) => {
      if (places[b]! < 0) places[b] = seats.push({ x: box.x, y: box.y, last: i, size: 0, seen: 0 }) - 1;
      const seat = seats[places[b]!]!;
      Object.assign(seat, { x: box.x, y: box.y, last: i, size: seat.size + box.w * box.h, seen: seat.seen + 1 });
    });
    return places;
  });
  return { seats, at };
}

/** How much more a mouth moves while its own voice is heard, at the least. */
const OWN = 0.02;
/** What a moving mouth counts for while the voice that belongs to it is not heard. */
const SILENT = 0.15;

/** Which seat each voice comes from: the one that is known to be theirs, or the one whose mouth moves more with it than with the others. */
function seatsOfVoices(looks: readonly Look[], at: readonly number[][], people: readonly number[]): Map<number, string> {
  const voices = [...new Set(looks.flatMap((l) => l.heard ?? []))];
  const out = new Map<number, string>();
  looks.forEach(({ names }, i) => names?.forEach((name, b) => name !== undefined && out.set(at[i]![b]!, name)));
  if (voices.length < 2) return out;
  const moves = (seat: number, voice: string, own: boolean) => {
    const seen = looks.flatMap(({ boxes, heard }, i) => (heard?.length && heard.includes(voice) === own ? boxes.flatMap((box, b) => (at[i]![b] === seat ? (box.talk ?? 0) : [])) : []));
    return seen.length ? seen.reduce((sum, v) => sum + v, 0) / seen.length : 0;
  };
  const pairs = voices.flatMap((voice) => people.map((seat) => ({ voice, seat, more: moves(seat, voice, true) - moves(seat, voice, false) })));
  const taken = new Set<string>(out.values());
  for (const { voice, seat, more } of pairs.sort((a, b) => b.more - a.more)) {
    if (more < OWN || taken.has(voice) || out.has(seat)) continue;
    out.set(seat, voice);
    taken.add(voice);
  }
  return out;
}

/** For one shot, the seats that are shown at every look. Weighs all ways through it at once, so what comes later counts as well. */
function throughShot(looks: readonly Look[], every: number, { both, only }: Choice): { at: number[][]; shown: number[][] } {
  const { seats, at } = seated(looks, every);
  const people = seats.map((_, i) => i).sort((a, b) => seats[b]!.size - seats[a]!.size).slice(0, only ? undefined : MOST);
  if (!people.length) return { at, shown: looks.map(() => []) };
  const middle = (seat: number) => {
    const xs = looks.flatMap(({ boxes }, i) => boxes.flatMap((box, b) => (at[i]![b] === seat ? box.x : [])));
    return xs.reduce((sum, x) => sum + x, 0) / xs.length;
  };
  // A shot that is on the timeline for a moment only shows two as well when nothing else is wanted.
  const stay = both === 'always' ? Math.min(STAYS, (looks.length * every) / 2) : STAYS;
  const steady = both ? people.filter((p) => seats[p]!.seen * every >= stay - 1e-6).map((seat) => ({ seat, x: middle(seat) })).sort((a, b) => a.x - b.x) : [];
  const pairs = steady.flatMap((a, i) => steady.slice(i + 1).flatMap((b) => (b.x - a.x >= APART ? [[a.seat, b.seat]] : [])));
  const always = both === 'always' && pairs.length > 0;
  const choices = only ? [[people[Math.min(only, people.length - 1)]!]] : [...people.map((p) => [p]), ...pairs];

  const voices = seatsOfVoices(looks, at, people);

  let costs = choices.map((who) => (1 - Math.max(...who.map((p) => seats[p]!.size)) / seats[people[0]!]!.size) * MINOR);
  const from = looks.map(({ boxes, jump, alone, heard }, i) => {
    const sure = new Map(talking(boxes).map((v, b) => {
      const seat = at[i]![b]!;
      const voice = voices.get(seat);
      return [seat, voice === undefined || !heard ? v : heard.includes(voice) ? 1 : v * SILENT];
    }));
    const [cheapest, change] = [costs.indexOf(Math.min(...costs)), i ? (jump ? AT_A_JUMP : CHANGE) : Infinity];
    const before = choices.map((_, c) => (costs[c]! <= costs[cheapest]! + change ? c : cheapest));
    costs = choices.map((who, c) => {
      const unseen = people.reduce((sum, p) => (who.includes(p) ? sum : sum + (sure.get(p) ?? 0)), 0);
      const gone = who.filter((p) => !sure.has(p)).length / who.length;
      const size = always ? (who.length < 2 ? LONELY : 0) : who.length < 2 ? 0 : SMALL * (alone ? NEVER : 1 - Math.min(...who.map((p) => sure.get(p) ?? 0)));
      return costs[before[c]!]! + (before[c] === c ? 0 : change) + every * (UNSEEN * (unseen + gone) + size);
    });
    return before;
  });
  let now = costs.indexOf(Math.min(...costs));
  const shown: number[][] = [];
  for (let i = looks.length - 1; i >= 0; i--) {
    shown[i] = choices[now]!;
    now = from[i]![now]!;
  }
  return { at, shown };
}

export interface Shown {
  /** The same for as long as the picture stays with the same people. */
  key: string;
  /** How many they are. */
  people: number;
  /** Where they are among the faces of that moment, from left to right. Somebody who is not seen right then is left out. */
  at: number[];
}

/** Who is shown at every look. */
export function whoIsShown(looks: readonly Look[], every: number, choice: Choice = {}): Shown[] {
  const out: Shown[] = [];
  for (let from = 0; from < looks.length; ) {
    let to = from + 1;
    while (to < looks.length && !looks[to]!.cut) to++;
    const { at, shown } = throughShot(looks.slice(from, to), every, choice);
    shown.forEach((who, i) => out.push({ key: `${from}:${who.join('+')}`, people: who.length, at: who.map((seat) => at[i]!.indexOf(seat)).filter((b) => b >= 0) }));
    from = to;
  }
  return out;
}

/** Who has the floor at every look, as a position among the faces of that moment. Null in shots in which nobody talks, and while they are out of sight. */
export function speakers(looks: readonly Look[], every: number): (number | null)[] {
  const shown = whoIsShown(looks, every);
  const talks = new Set(shown.flatMap(({ key, at }, i) => (at.some((b) => talking(looks[i]!.boxes)[b]! > 0.5) ? key : [])));
  return shown.map(({ key, at }) => (talks.has(key) ? (at[0] ?? null) : null));
}

// ---------------------------------------------------------------------------------------------------------------------
// On a timeline

/** A stretch of the timeline that shows the same people. Frames. */
export interface Scene {
  start: number;
  end: number;
  people: number;
  /** Where their faces are, from left to right, at every look in between. */
  seen: { frame: number; faces: FaceBox[] }[];
}

/** `begins` is the frame with which another shot begins, which lies a little before the first look at it. `look` is its number in the recording. */
type TimedLook = Look & { frame: number; begins: number; look: number };

/** The number of the look at a recording that is nearest to a second of it, within the same shot: one from before or after it shows somebody else. */
export function lookNear({ faces, scenes = [] }: Pick<Asset, 'faces' | 'scenes'>, time: number): number {
  const { interval, samples } = faces!;
  const next = firstAbove(scenes, time);
  const nearest = Math.min(Math.round(time / interval), Math.ceil((scenes[next] ?? Infinity) / interval) - 1);
  return Math.min(samples.length - 1, Math.max(nearest, Math.ceil((scenes[next - 1] ?? 0) / interval)));
}

/** Looks at clips of one recording, in the order in which they are seen, as often as its faces were looked for. */
function looksAt(row: readonly Clip[], asset: Asset, fps: number): { step: number; looks: TimedLook[] } {
  const { scenes = [] } = asset;
  const { interval, samples } = asset.faces!;
  const step = Math.max(1, Math.round(interval * exactFps(fps)));
  const looks = row.flatMap((clip, i) => {
    const before = row[i - 1];
    const joined = before && clipEnd(before) === clip.start;
    let last = joined ? sourceTimeAt(before, before.duration - 1, fps) : sourceTimeAt(clip, 0, fps);
    return Array.from({ length: Math.ceil(clip.duration / step) }, (_, k): TimedLook => {
      const frame = clip.start + k * step;
      const time = sourceTimeAt(clip, k * step, fps);
      const shot = scenes[firstAbove(scenes, Math.min(last, time))] ?? Infinity;
      const cut = shot <= Math.max(last, time);
      const look = lookNear(asset, time);
      last = time;
      return {
        frame, look, begins: cut ? Math.min(frame, Math.ceil(positionOfSourceTime(clip, shot, fps) - 0.5)) : frame,
        boxes: samples[look] ?? [], cut: cut || (!k && !joined),
        jump: !k && !!joined && Math.abs(clip.sourceIn - before.sourceIn - sourceSpan(before, fps)) * fps > 1.5,
      };
    });
  });
  return { step, looks };
}

/** What else is known about the timeline, by its frames. */
export interface Around {
  /** Moves a change to where it is noticed least, such as the rest before a word. */
  calm?: (frame: number) => number;
  /** Whether two people have no room there. */
  alone?: (frame: number) => boolean;
  /** Whose voices are heard. */
  heard?: (frame: number) => string[];
  /** Whose faces were found at a look at the recording, by its number: see who.ts. */
  names?: (look: number) => readonly (string | undefined)[];
}

/** What clips of one recording show from one moment to the next. */
export function scenesOf(row: readonly Clip[], asset: Asset, fps: number, choice: Choice & Around = {}): Scene[] {
  if (!asset.faces?.samples.length || !row.length) return [];
  const { step, looks } = looksAt(row, asset, fps);
  for (const look of looks) {
    if (choice.alone) look.alone = choice.alone(look.frame);
    if (choice.heard) look.heard = choice.heard(look.frame);
    if (choice.names) look.names = choice.names(look.look);
  }
  const shown = whoIsShown(looks, step / exactFps(fps), choice);
  const starts = shown.flatMap(({ key }, i) => (key === shown[i - 1]?.key ? [] : [i]));
  const [least, over] = [Math.round(exactFps(fps)), clipEnd(row[row.length - 1]!)];
  let last = -Infinity;
  const edges = starts.map((i, k) => {
    const { frame, begins, cut } = looks[i]!;
    const next = looks[starts[k + 1] ?? -1]?.frame ?? over;
    const calm = cut ? begins : (choice.calm?.(frame) ?? frame);
    // A calmer place is no gain when it leaves nothing of what comes before or after it.
    last = cut || (calm - last >= least && next - calm >= least) ? calm : frame;
    return last;
  });
  let from = 0;
  return starts.map((first, k) => {
    const [start, end] = [edges[k]!, edges[k + 1] ?? over];
    while (looks[from + 1] && looks[from + 1]!.frame <= start) from++;
    let to = from;
    while (looks[to] && looks[to]!.frame < end) to++;
    const { key, people, at } = shown[first]!;
    // Around a change that was moved, those who are shown are looked for where they were last.
    let places = at.map((b) => looks[first]!.boxes[b]!);
    const seen = looks.slice(from, to).map(({ frame, boxes }, i) => {
      const here = shown[from + i]!;
      const faces = here.key === key ? here.at.map((b) => boxes[b]!) : places.flatMap((p) => boxes.find((b) => Math.hypot(b.x - p.x, b.y - p.y) < 0.14) ?? []);
      if (faces.length === people) places = faces;
      return { frame: Math.max(start, frame), faces };
    });
    return { start, end, people, seen };
  });
}
