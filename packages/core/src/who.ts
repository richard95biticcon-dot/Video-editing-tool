/**
 * Whose face is whose in a recording. Nobody is recognised by their looks: the transcript says who speaks, and the same camera shows the same people
 * at the same places, so what is known about one shot counts for all that were filmed like it. What somebody pointed out goes before everything else.
 */
import { isDraft, original } from 'immer';
import { common, hides, roughBox, upright } from './boxes';
import type { Transcripts } from './commands/define';
import { clipAtFrame } from './evaluate';
import { APART, lookNear, seated } from './floor';
import { SLIP } from './glimpses';
import type { Box } from './layout';
import { STILL } from './motion';
import { pictureOnCanvas, spotOnCanvas } from './picture';
import { isNumbered, sameName } from './speakers';
import { clipEnd, sourceTimeAt } from './timeline';
import { ranWith, sameMoment } from './together';
import { correctedWords, mergeRanges, type Range } from './transcripts';
import type { Asset, FaceBox, FaceTrack, Project, Sequence, TranscriptWord } from './types';
import { firstAbove } from './util';

type Spoken = Pick<TranscriptWord, 'start' | 'end' | 'speaker'>;
type Filmed = Pick<Asset, 'faces' | 'scenes' | 'duration'>;

/** How it is known whose face it is: somebody said so, the voice and the picture say so, or it is only likely. */
export type By = 'told' | 'heard' | 'guess';

export interface AnglePerson {
  /** Where their face is at the second `at` of the angle. Fractions of the picture, x and y in the middle of the face. */
  x: number;
  y: number;
  w: number;
  h: number;
  /** Null while nobody can tell, and with `by` "told" for somebody whose voice is never heard. */
  name: string | null;
  by: By | null;
}

/** One way in which the recording is filmed, such as the wide shot or a close-up, that is cut to again and again. */
export interface Angle {
  /** Its shots in seconds of the file. */
  shots: Range[];
  /** From left to right. */
  people: AnglePerson[];
  /** A second of the file at which all of them are seen, as far as that ever happens. */
  at: number;
}

/** A face that somebody pointed at: who it is, where, and at which second of the file. An empty name is somebody who never speaks. */
export interface Pointed {
  name: string;
  t: number;
  x: number;
  y: number;
}

/** One of the faces in `angles`. `shot` is the start of the only shot it counts for, among people who are filmed alike. */
export interface FaceOf {
  angle: number;
  person: number;
  shot: number | null;
}

export interface Who {
  angles: Angle[];
  /** The names of the faces that a look at the recording found, in their order: see `names` in floor.ts. */
  names: (look: number) => readonly (string | undefined)[];
  /** The face that somebody means by a place in the picture at a second of the file. */
  faceAt: (point: Pick<Pointed, 't' | 'x' | 'y'>) => FaceOf | null;
  /** The one person whom a camera shows from beginning to end while others show somebody else, and about where their face is. */
  always?: { name: string; x: number; y: number };
}

/** A shot as it was looked at. */
interface Shot extends Range {
  /** The numbers of the looks at it, and for each of them the place of every face in its setup, or -1. */
  looks: number[];
  at: number[][];
}

interface Setup {
  shots: Shot[];
  places: FaceBox[];
}

// ---------------------------------------------------------------------------------------------------------------------
// Which shots are filmed alike

const middle = (values: number[]): number => values.sort((a, b) => a - b)[Math.floor(values.length / 2)]!;

/** Whether two faces are at the same place, for people who lean back and forth, and equally far away from the camera. */
const alike = (a: FaceBox, b: FaceBox): boolean => {
  const [w, h] = [(a.w + b.w) / 2, (a.h + b.h) / 2];
  return Math.abs(a.x - b.x) < Math.max(0.6 * w, 0.06) && Math.abs(a.y - b.y) < Math.max(0.6 * h, 0.1) && Math.abs(Math.log(a.h / b.h)) < Math.log(1.4);
};

/** For every face of the first the one of the second that it is, or -1. */
const matched = (faces: readonly FaceBox[], places: readonly FaceBox[]): number[] => {
  const free = new Set(places.keys());
  return faces.map((face) => {
    const [best] = [...free].filter((p) => alike(face, places[p]!)).sort((p, q) => Math.abs(face.x - places[p]!.x) - Math.abs(face.x - places[q]!.x));
    if (best === undefined) return -1;
    free.delete(best);
    return best;
  });
};

/** The people of one shot who are there for a good part of it, and which face of which look is whose. */
function peopleOf({ interval, samples }: FaceTrack, looks: readonly number[]): { faces: FaceBox[]; at: number[][] } {
  const boxes = looks.map((i) => ({ boxes: samples[i]! }));
  const { seats, at } = seated(boxes, interval);
  const steady = seats.flatMap(({ seen }, s) => (seen * 3 >= looks.length ? [s] : []));
  const faces = steady.map((s): FaceBox => {
    const own = boxes.flatMap((look, i) => look.boxes.filter((_, b) => at[i]![b] === s));
    const usual = (key: 'x' | 'y' | 'w' | 'h') => middle(own.map((box) => box[key]));
    return { x: usual('x'), y: usual('y'), w: usual('w'), h: usual('h') };
  });
  return { faces, at: at.map((row) => row.map((s) => steady.indexOf(s))) };
}

/** Puts shots together that show the same people at the same places. */
function setupsOf(track: FaceTrack, scenes: readonly number[], duration: number): Setup[] {
  const setups: Setup[] = [];
  for (const [i, start] of [0, ...scenes].entries()) {
    const end = scenes[i] ?? duration;
    const first = Math.ceil(start / track.interval);
    const looks = Array.from({ length: Math.max(0, Math.ceil(end / track.interval) - first) }, (_, k) => first + k).filter((k) => track.samples[k]?.length);
    const { faces, at } = peopleOf(track, looks);
    if (!faces.length) continue;
    // A face that is turned away for a whole shot is missed, so one of the two may know somebody whom the other does not.
    const fits = ({ places }: Setup) => matched(faces, places).filter((p) => p >= 0).length === Math.min(faces.length, places.length);
    let angle = setups.findIndex((setup) => setup.places.length === faces.length && fits(setup));
    if (angle < 0) angle = setups.findIndex(fits);
    if (angle < 0) angle = setups.push({ shots: [], places: [] }) - 1;
    const setup = setups[angle]!;
    const places = matched(faces, setup.places).map((place, f) => (place < 0 ? setup.places.push(faces[f]!) - 1 : place));
    setup.shots.push({ start, end, looks, at: at.map((row) => row.map((f) => places[f] ?? -1)) });
  }
  return setups;
}

const before = new WeakMap<FaceTrack, { scenes: readonly number[]; found: Setup[] }>();
/** The faces of a long recording are worked through once and not with every edit. */
function setupsIn(faces: FaceTrack, scenes: readonly number[], duration: number): Setup[] {
  const last = before.get(faces);
  if (last?.scenes === scenes) return last.found;
  const found = setupsOf(faces, scenes, duration);
  before.set(faces, { scenes, found });
  return found;
}

/** The look that shows all of them, from the middle of the longest shot: at its ends somebody may still be moving. */
function bestSeen({ shots, places }: Setup, samples: FaceTrack['samples']): number {
  const all = shots.map((s) => s.looks.filter((look) => samples[look]!.length >= places.length)).reduce((a, b) => (b.length > a.length ? b : a));
  return all[all.length >> 1] ?? shots[0]!.looks[0]!;
}

/** Where they are then. Whoever is not seen at that moment has their usual place. */
function placesAt({ shots, places }: Setup, samples: FaceTrack['samples'], look: number): FaceBox[] {
  const { looks, at } = shots.find((s) => s.looks.includes(look))!;
  const row = at[looks.indexOf(look)]!;
  return places.map((usual, p) => samples[look]![row.indexOf(p)] ?? usual);
}

/** Points further than this from every face mean none of them. */
const BESIDE = 0.15;

function faceIn(setups: readonly Setup[], { interval, samples }: FaceTrack, { t, x, y }: Pick<Pointed, 't' | 'x' | 'y'>): { shot: Shot; place: number } | null {
  const shot = setups.flatMap((s) => s.shots).find((s) => t >= s.start - interval && t < s.end);
  if (!shot) return null;
  const i = shot.looks.reduce((best, look, k) => (Math.abs(look * interval - t) < Math.abs(shot.looks[best]! * interval - t) ? k : best), 0);
  const [near] = samples[shot.looks[i]!]!.map((box, b) => ({ place: shot.at[i]![b]!, away: Math.hypot(box.x - x, box.y - y) })).filter((f) => f.place >= 0).sort((a, b) => a.away - b.away);
  return near && near.away < BESIDE ? { shot, place: near.place } : null;
}

// ---------------------------------------------------------------------------------------------------------------------
// Who is who in them

/** A word counts for the looks this many seconds around it. */
const NEAR = 0.1;
/** Seconds somebody has to speak in a recording, and the share of all that is said, to be one of those it is about. */
const [HEARD, SHARE] = [2, 0.02];
/** The share of what is said in the pictures of somebody alone that has to be theirs. SOME is enough when it is by MORE than in the pictures of the others. */
const [MOSTLY, SOME, MORE] = [0.6, 0.3, 0.2];
/** The share that says of a single shot whose it is, and the part of the shots that have to be somebody else's before each is looked at by itself. */
const [CLEARLY, OFTEN] = [0.8, 0.2];
/** How much more a mouth has to move than the others while a voice is heard, and in how many looks. */
const [MOVES, LOOKS] = [0.03, 5];
/** People who are filmed alone sit to the side they look away from, by at least this much of the picture's width. */
const ASIDE = 0.04;

type Named = Pick<AnglePerson, 'name' | 'by'>;

/** A setup with a name for each place, as far as they are known. */
interface Cast {
  setup: Setup;
  row: (Named | undefined)[];
  /** Others are filmed in just the same way, so what is said about a face counts for its own shot only. */
  apart?: true;
}

type Voices = ReadonlyMap<string, number>;

/** Seconds of speech by whoever says it, within some shots in order. */
function spokenIn(words: readonly Spoken[], shots: readonly Range[]): Voices {
  const out = new Map<string, number>();
  let from = 0;
  for (const { start, end } of shots) {
    while (from < words.length && words[from]!.end <= start) from++;
    for (let i = from; i < words.length && words[i]!.start < end; i++) {
      const { speaker, ...word } = words[i]!;
      if (speaker) out.set(speaker, (out.get(speaker) ?? 0) + Math.max(0, Math.min(end, word.end) - Math.max(start, word.start)));
    }
  }
  return out;
}

const secondsOf = (spoken: Voices): number => [...spoken.values()].reduce((sum, v) => sum + v, 0);
const shareOf = (spoken: Voices, name: string): number => (spoken.get(name) ?? 0) / (secondsOf(spoken) || 1);

/** The people of a recording, in no order: everybody who says more than a remark. */
export function mainVoices(words: readonly Spoken[]): string[] {
  const spoken = spokenIn(words, [{ start: 0, end: Infinity }]);
  return [...spoken].filter(([name, seconds]) => seconds >= HEARD && shareOf(spoken, name) >= SHARE).map(([name]) => name);
}

/** Who has the greatest share of what is said, when it is at least this much. */
function talksMost(spoken: Voices, least: number): string | null {
  const [most] = [...spoken].sort((a, b) => b[1] - a[1]);
  return most && most[1] >= HEARD && shareOf(spoken, most[0]) >= least ? most[0] : null;
}

/** Whose picture it is although others may talk in it as well: who listens is filmed too, but the one who is seen is heard more than in the pictures of the others. */
function talksMore(here: Voices, elsewhere: Voices): string | null {
  if (secondsOf(elsewhere) < HEARD) return null;
  const [most] = [...here].filter(([name, seconds]) => seconds >= HEARD && shareOf(here, name) >= SOME).map(([name]) => ({ name, more: shareOf(here, name) - shareOf(elsewhere, name) })).sort((a, b) => b.more - a.more);
  return most && most.more >= MORE ? most.name : null;
}

/** Calls that show whoever speaks have the same picture of everybody. Null when it is one person in all of the shots. */
function shotByShot({ shots, places }: Setup, words: readonly Spoken[], told: ReadonlyMap<Shot, string>): Cast[] | null {
  const by = new Map<string | null, Shot[]>();
  for (const shot of shots) {
    const name = told.get(shot) ?? talksMost(spokenIn(words, [shot]), CLEARLY);
    by.set(name, [...(by.get(name) ?? []), shot]);
  }
  const known = [...by].filter(([name]) => name !== null);
  const least = Math.max(2, known.reduce((sum, [, own]) => sum + own.length, 0) * OFTEN);
  if (known.filter(([, own]) => own.length >= least).length < 2) return null;
  return [...by].map(([name, own]) => ({ setup: { shots: own, places }, row: [name === null ? undefined : { name: name || null, by: own.every((shot) => told.has(shot)) ? 'told' : 'heard' }], apart: true }));
}

/** Whose voices are heard at every look at which somebody speaks. */
function voicesByLook(words: readonly Spoken[], interval: number): Map<number, Set<string>> {
  const out = new Map<number, Set<string>>();
  for (const { start, end, speaker } of words) {
    if (!speaker) continue;
    for (let i = Math.max(0, Math.ceil((start - NEAR) / interval)); i <= (end + NEAR) / interval; i++) out.set(i, (out.get(i) ?? new Set()).add(speaker));
  }
  return out;
}

interface Mouth {
  place: number;
  name: string;
  /** How much more it moves with this voice than with the others. */
  more: number;
}

/** Tells the people in one picture by whose mouth moves when, also somebody who is alone in it. The surest comes first. */
function byMouths({ shots, places }: Setup, samples: FaceTrack['samples'], heard: ReadonlyMap<number, ReadonlySet<string>>, least = MOVES): Mouth[] {
  const sums = new Map<string, { of: number[]; looks: number }>();
  for (const { looks, at } of shots) {
    looks.forEach((look, i) => {
      const [voice, another] = heard.get(look) ?? [];
      if (voice === undefined || another !== undefined) return;
      const talk = places.map(() => 0);
      samples[look]!.forEach((box, b) => at[i]![b]! >= 0 && (talk[at[i]![b]!] = box.talk ?? 0));
      const all = talk.reduce((sum, v) => sum + v, 0);
      const entry = sums.get(voice) ?? { of: places.map(() => 0), looks: 0 };
      talk.forEach((v, p) => (entry.of[p]! += v - (all - v) / Math.max(1, places.length - 1)));
      entry.looks++;
      sums.set(voice, entry);
    });
  }
  const usual = [...sums].filter(([, { looks }]) => looks >= LOOKS).map(([name, { of, looks }]) => ({ name, of: of.map((v) => v / looks) }));
  // There is no other mouth to compare this one with, only other voices.
  if (places.length < 2 && usual.length < 2) return [];
  return usual.flatMap(({ name, of }) => {
    const others = usual.filter((u) => u.name !== name);
    return of.map((own, place) => ({ name, place, more: own - (others.length ? others.reduce((sum, u) => sum + u.of[place]!, 0) / others.length : 0) }));
  }).filter(({ more }) => more >= least).sort((a, b) => b.more - a.more);
}

/** The places of two people who sit apart, from left to right. */
const leftAndRight = ({ places: [a, b, more] }: Setup): [number, number] | null => (a && b && !more && Math.abs(a.x - b.x) >= APART ? (a.x < b.x ? [0, 1] : [1, 0]) : null);

/**
 * Of two people, who sits on the left. Filmed from the same side of the table, whoever is on the left in the wide picture is left of the middle in
 * their own one as well, because they look to the right.
 */
function onTheLeft(cast: readonly Cast[], [a, b]: readonly string[]): string | null {
  for (const { setup, row } of cast) {
    const pair = leftAndRight(setup);
    if (pair && row[0]?.name && row[1]?.name) return row[pair[0]]!.name;
  }
  const aside = (name: string) => {
    const xs = cast.flatMap(({ setup: { shots, places }, row }) => (places.length === 1 && row[0]?.name === name ? shots.map(() => places[0]!.x - 0.5) : []));
    return xs.reduce((sum, x) => sum + x, 0) / (xs.length || 1);
  };
  const [first, second] = [aside(a!), aside(b!)];
  return Math.min(first, second) <= -ASIDE && Math.max(first, second) >= ASIDE ? (first < second ? a! : b!) : null;
}

/** What is known about a camera because others ran beside it. */
export interface Beside {
  /** Whom it shows, as somebody said when the cameras were cut. Empty for everybody, left out while nobody has said it. */
  shows?: readonly string[] | undefined;
  /** Whom it probably shows when it shows one person. */
  likely: () => string | null;
}

/** One shot from the beginning to the end. */
const NO_CUTS: readonly number[] = [];
/** Where a face probably is as long as nobody has looked for it. */
const MIDDLE = { x: 0.5, y: 0.45 };

/** `words` name whoever speaks the way the project calls them. */
export function whoIsWho({ faces, scenes, duration }: Filmed, words: readonly Spoken[], pointed: readonly Pointed[] = [], beside?: Beside): Who {
  // Without knowing where the camera changes, two people who take turns in the picture would be one. One of several cameras is left running.
  const cuts = scenes ?? (beside && NO_CUTS);
  const shows = beside?.shows ?? [];
  if (!faces || !cuts) return { angles: [], names: () => [], faceAt: () => null, ...(shows.length === 1 && !cuts?.length ? { always: { name: shows[0]!, ...MIDDLE } } : {}) };
  const { interval, samples } = faces;
  const setups = setupsIn(faces, cuts, duration);
  const told = pointed.flatMap(({ name, ...point }) => {
    const face = faceIn(setups, faces, point);
    return face ? [{ ...face, name }] : [];
  });
  const voices = mainVoices(words);
  const heard = voices.length > 1 ? voicesByLook(words, interval) : null;
  // It films the same people whoever speaks, so how much somebody says beside their picture means nothing.
  const running = beside && !cuts.length ? beside : null;
  const able = shows.length ? voices.filter((v) => shows.includes(v)) : voices;
  const alone = setups.filter((s) => s.places.length === 1).map((setup) => ({ setup, spoken: spokenIn(words, setup.shots) }));

  const cast = setups.flatMap((setup): Cast[] => {
    const row: Cast['row'] = setup.places.map(() => undefined);
    const own = told.filter(({ shot }) => setup.shots.includes(shot));
    for (const { place, name } of own) {
      // Nobody is in a picture twice.
      if (name) row.forEach((who, p) => who?.name === name && (row[p] = undefined));
      row[place] = { name: name || null, by: 'told' };
    }
    if (row.length === 1 && shows.length === 1) row[0] ??= { name: shows[0]!, by: 'told' };
    if (!heard) return [{ setup, row }];
    if (row.length === 1 && running) {
      const [mouth] = byMouths(setup, samples, heard, MOVES / 3);
      const sure = mouth && mouth.more >= MOVES;
      const name = sure ? mouth.name : running.likely();
      // Not when the mouth moves with another voice, however little.
      if (name && (!mouth || mouth.name === name)) row[0] ??= { name, by: sure ? 'heard' : 'guess' };
      return [{ setup, row }];
    }
    if (row.length === 1) {
      const { spoken } = alone.find((a) => a.setup === setup)!;
      const more = talksMore(spoken, alone.reduce((sum, a) => (a.setup === setup ? sum : new Map([...sum, ...[...a.spoken].map(([name, v]) => [name, v + (sum.get(name) ?? 0)] as const)])), new Map<string, number>()));
      const parts = more ? null : shotByShot(setup, words, new Map(own.map(({ shot, name }) => [shot, name])));
      if (parts) return parts;
      const name = more ?? talksMost(spoken, MOSTLY);
      if (!row[0] && name) row[0] = { name, by: 'heard' };
      return [{ setup, row }];
    }
    const free = () => able.filter((v) => !row.some((who) => who?.name === v));
    for (const { place, name } of byMouths(setup, samples, heard)) if (!row[place] && free().includes(name)) row[place] = { name, by: 'heard' };
    // Whoever is left over has the face that is left over.
    const [open, left] = [row.flatMap((who, p) => (who ? [] : [p])), free()];
    if (row.filter((who) => !who || who.name).length === able.length && open.length === 1 && left.length === 1) row[open[0]!] = { name: left[0]!, by: own.length ? 'told' : 'heard' };
    return [{ setup, row }];
  });

  const left = voices.length === 2 ? onTheLeft(cast, voices) : null;
  for (const { setup, row } of left ? cast.filter((c) => !c.apart && !c.row.some(Boolean)) : []) {
    const right = voices.find((v) => v !== left)!;
    const pair = leftAndRight(setup);
    const aside = setup.places[0]!.x - 0.5;
    if (pair) pair.forEach((place, i) => (row[place] = { name: i ? right : left, by: 'guess' }));
    else if (row.length === 1 && Math.abs(aside) >= ASIDE) row[0] = { name: aside < 0 ? left : right, by: 'guess' };
  }

  const order = cast.map(({ setup: { places } }) => [...places.keys()].sort((p, q) => places[p]!.x - places[q]!.x));
  const shots = cast.flatMap((c) => c.setup.shots.map((shot) => ({ shot, row: c.row }))).sort((a, b) => a.shot.start - b.shot.start);
  const starts = shots.map(({ shot }) => shot.start);
  const [only, another] = cast;
  const [face, second] = only?.setup.places ?? [];
  const name = only ? only.row[0]?.name : shows.length === 1 && shows[0];
  return {
    ...(running && name && !another && !second ? { always: { name, ...(face ? { x: face.x, y: face.y } : MIDDLE) } } : {}),
    angles: cast.map(({ setup, row }, a) => {
      const look = bestSeen(setup, samples);
      const seen = placesAt(setup, samples, look);
      const people = order[a]!.map((p) => ({ x: seen[p]!.x, y: seen[p]!.y, w: seen[p]!.w, h: seen[p]!.h, ...(row[p] ?? { name: null, by: null }) }));
      return { shots: setup.shots.map(({ start, end }) => ({ start, end })), at: look * interval, people };
    }),
    names: (look) => {
      const here = shots[firstAbove(starts, look * interval + 1e-6) - 1];
      const i = here ? firstAbove(here.shot.looks, look) - 1 : -1;
      return here?.shot.looks[i] === look ? here.shot.at[i]!.map((place) => here.row[place] && (here.row[place].name ?? '')) : [];
    },
    faceAt: (point) => {
      const face = faceIn(setups, faces, point);
      const angle = face ? cast.findIndex((c) => c.setup.shots.includes(face.shot)) : -1;
      return angle < 0 ? null : { angle, person: order[angle]!.indexOf(face!.place), shot: cast[angle]!.apart ? face!.shot.start : null };
    },
  };
}

/** Who is who in few words: angle by angle with one second at which it is seen, the faces from left to right. */
export const castOf = ({ angles }: Who) => angles.map(({ shots, people, at }) => ({
  at: Math.round(at * 10) / 10, shots: shots.length,
  faces: people.map(({ x, y, name, by }) => ({ x: Math.round(x * 100) / 100, y: Math.round(y * 100) / 100, name: name ?? (by ? 'somebody who never speaks' : 'not known'), ...(by ? { by } : {}) })),
}));

/** Seconds for which nobody minds another face at the start of a clip. */
const UNNOTICED = 0.7;

export interface ListenerFirst {
  seen: string[];
  /** Somebody who is not in the picture. */
  speaks: string;
  /** The second of the file at which the camera goes somewhere else, or somebody in the picture begins to speak. */
  until: number;
}

/** Who only listens in the picture with which a stretch of a recording begins. Null when whoever speaks is there, and when that is not known for sure. */
export function listenerFirst({ angles }: Who, words: readonly Spoken[], { start, end }: Range): ListenerFirst | null {
  const at = start + SLIP;
  for (const { shots, people } of angles) {
    const shot = shots.find((s) => s.start <= at && s.end > at);
    if (!shot) continue;
    const seen = people.flatMap((p) => p.name ?? []);
    if (!seen.length || people.some(({ by }) => by !== 'told' && by !== 'heard')) return null;
    const said = words.filter((w) => w.end > at && w.start < Math.min(shot.end, end));
    const speaks = said[0]?.speaker;
    const until = Math.min(shot.end, end, said.find((w) => w.speaker && seen.includes(w.speaker))?.start ?? Infinity);
    return speaks && until - start >= UNNOTICED ? { seen, speaks, until } : null;
  }
  return null;
}

type Known = Pick<Project, 'assets' | 'brand' | 'fixes' | 'people' | 'voices' | 'knownFaces' | 'together'>;

/**
 * What was said while a recording ran, on its own clock. A camera often has no words of its own, or they do not say who speaks: then the recording that
 * ran beside it and tells the voices apart speaks for it.
 */
export function saidDuring(project: Known, assetId: string, transcripts: Transcripts): readonly Spoken[] {
  const wordsOf = (id: string) => correctedWords(project, id, transcripts[id]?.words ?? []);
  const own = wordsOf(assetId);
  if (mainVoices(own).length > 1) return own;
  const event = ranWith(project, assetId);
  const here = event.find((r) => r.assetId === assetId);
  const [best] = event.flatMap((r) => (r === here ? [] : [{ r, words: wordsOf(r.assetId) }])).filter(({ words }) => mainVoices(words).length > 1).sort((a, b) => b.words.length - a.words.length);
  return here && best ? best.words.map((w) => ({ ...w, start: sameMoment(best.r, here, w.start), end: sameMoment(best.r, here, w.end) })) : own;
}

const partsOf = (name: string): string[] => name.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter((part) => part.length > 1);
/** Whose name is in the name of a file, when it is that of one person: "B-cam Tom.mp4". */
export function namedIn(file: string, people: readonly string[]): string | null {
  const parts = new Set(partsOf(file));
  const [one, another] = people.filter((name) => !isNumbered(name) && partsOf(name).some((part) => parts.has(part)));
  return one && !another ? one : null;
}

/** Who is who in a recording of a project, with everything that was said and pointed out in it, and what is known from the cameras that ran beside it. */
export const whoIsIn = (project: Known, assetId: string, transcripts: Transcripts): Who => lookedInto(project, assetId, transcripts, true);

function lookedInto(project: Known, assetId: string, transcripts: Transcripts, askOthers: boolean): Who {
  const found = project.assets[assetId];
  // Inside an edit, reading thousands of faces through the draft would take seconds.
  const asset = found && isDraft(found) ? original(found)! : found;
  const pointed = (project.knownFaces?.[assetId] ?? []).flatMap(({ person, ...at }) => (person && !project.people?.[person] ? [] : [{ ...at, name: person ? project.people![person]!.name : '' }]));
  const words = saidDuring(project, assetId, transcripts);
  const event = ranWith(project, assetId);
  const others = event.filter((r) => r.assetId !== assetId && project.assets[r.assetId]?.kind === 'video');
  if (!asset || !others.length) return whoIsWho(asset ?? { duration: 0 }, words, pointed);
  const heard = [...new Set(words.flatMap((w) => w.speaker ?? []))];
  const said = event.find((r) => r.assetId === assetId)?.shows ?? [];
  const shows = said.flatMap((name) => heard.find((h) => sameName(h, name)) ?? []);
  // Of several people, the one whom no other camera has for itself.
  const leftOver = () => {
    const taken = others.map((r) => lookedInto(project, r.assetId, transcripts, false).always?.name);
    const [one, another] = mainVoices(words).filter((name) => !taken.includes(name));
    return one && !another ? one : null;
  };
  // Names that nobody is heard by any more say nothing.
  return whoIsWho(asset, words, pointed, { shows: shows.length === said.length ? shows : [], likely: () => namedIn(asset.name, heard) ?? (askOthers ? leftOver() : null) });
}

const holds = ({ cx, cy, width, height }: Box, x: number, y: number): boolean => Math.abs(x - cx) < width / 2 && Math.abs(y - cy) < height / 2;

/** A face that can be seen in the frame, in its pixels. */
export interface Shown {
  /** Undefined for one that nobody knows, and empty for somebody who never speaks. */
  name: string | undefined;
  /** The middle of the face. */
  x: number;
  y: number;
  /** The picture it is in, as far as that lies in the frame. */
  window: Box;
}

/** Answers whose faces can be seen at a frame of a timeline. What is cut off or lies behind something else is not seen. */
export function shownAt(project: Known & Pick<Project, 'sequences'>, seq: Sequence, transcripts: Transcripts): (frame: number) => Shown[] {
  const casts = new Map<string, Who>();
  const castIn = (id: string) => casts.get(id) ?? casts.set(id, whoIsIn(project, id, transcripts)).get(id)!;
  const videos = seq.tracks.filter((t) => t.kind === 'video' && !t.hidden).reverse();
  return (frame) => {
    const [seen, over]: [Shown[], Box[]] = [[], []];
    for (const whole of videos.flatMap((t) => t.clips.find((c) => c.enabled && c.start <= frame && clipEnd(c) > frame) ?? [])) {
      const clip = clipAtFrame(whole, frame - whole.start);
      const box = roughBox(project, seq, clip);
      const asset = project.assets[whole.assetId ?? ''];
      if (box && whole.kind === 'video' && asset) {
        const { names, always } = castIn(asset.id);
        const look = asset.faces?.samples.length ? lookNear(asset, sourceTimeAt(whole, frame - whole.start, seq.fps)) : -1;
        const found = (look < 0 ? [] : names(look)).map((name, i) => ({ ...asset.faces!.samples[look]![i]!, name }));
        const map = pictureOnCanvas({ clip, motion: STILL, sourceTime: 0 }, asset, seq);
        const window = common(upright(box), { cx: seq.width / 2, cy: seq.height / 2, width: seq.width, height: seq.height, rotation: 0 });
        // Whoever has a camera to themselves is there as well where nobody looked, or while they turn their head away.
        for (const { x, y, name } of found.length || !always ? found : [always]) {
          const at = spotOnCanvas(map, { x, y, width: 0, height: 0, turn: 0 });
          if (window && holds(window, at.cx, at.cy) && !over.some((o) => holds(o, at.cx, at.cy))) seen.push({ name, x: at.cx, y: at.cy, window });
        }
      }
      // Words with a box around them only cover a part of somebody, and may be the label with their name.
      if (box && !clip.text && hides(clip, project.assets)) over.push(upright(box));
    }
    return seen;
  };
}

// ---------------------------------------------------------------------------------------------------------------------
// Where to look

/** Seconds of each part that is looked at, and how many of them are enough to know a recording. */
const [PART, PARTS] = [1.6, 36];

/** The parts of a recording that tell the most about who is who: one voice is heard for a while, in as many shots as possible. */
export function tellingParts({ scenes = [], duration }: Pick<Filmed, 'scenes' | 'duration'>, words: readonly Spoken[]): Range[] {
  const turns: (Range & { speaker: string })[] = [];
  for (const { speaker, start, end } of words) {
    const last = turns.at(-1);
    if (speaker && last?.speaker === speaker && start - last.end < 1) last.end = Math.max(end, last.end);
    else if (speaker) turns.push({ speaker, start: Math.max(start, last?.end ?? 0), end });
  }
  const edges = [0, ...scenes, duration];
  const inShots = edges.slice(1).map((end, i) => turns.flatMap((t) => {
    const part = { start: Math.max(edges[i]!, t.start), end: Math.min(end, t.end) };
    return part.end - part.start >= 1 ? [part] : [];
  }).sort((a, b) => b.end - b.start - (a.end - a.start))).filter((parts) => parts.length);
  // Evenly from all of the recording, so that a camera that is seldom used has its place too.
  const every = Math.max(1, inShots.length / PARTS);
  const chosen = Array.from({ length: Math.min(PARTS, inShots.length) }, (_, i) => inShots[Math.floor(i * every)]!);
  const parts: Range[] = [];
  for (let round = 0; parts.length < PARTS && chosen.some((shot) => shot[round]); round++) parts.push(...chosen.flatMap((shot) => shot[round] ?? []).slice(0, PARTS - parts.length));
  return mergeRanges(parts.map(({ start, end }) => {
    const spare = Math.max(0, end - start - PART) / 2;
    return { start: start + spare, end: end - spare };
  }));
}
