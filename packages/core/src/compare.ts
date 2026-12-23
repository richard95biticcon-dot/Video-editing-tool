/**
 * What sets two cuts of a video apart: a timeline and an earlier state of it, or two that were made from one another. Clips are found again by their id,
 * then by what they show, so a shot that was cut in two is still one shot. What only went along with a change before it is no difference of its own.
 */
import { wordsText } from './captions';
import { cardName, cardTexts } from './cards';
import { goAlong, mainTrack } from './closed';
import { conformFps } from './commands/structure';
import { filmOf, footprintOf, placesIn, storyOf, type Place } from './notes';
import { textsOn, type SceneText } from './readyScenes';
import { clockTime, exactFps } from './time';
import { allClips, clipEnd, findClip, frameOfSourceTime, positionOfSourceTime, sequenceDuration, sourceSpan } from './timeline';
import type { Clip, Project, Sequence, Track } from './types';
import { same, unlikeClips, unlikeFrames, unlikeTracks, type Seen } from './unlike';
import { clone } from './util';
import { sameShape } from './versions';

export type DifferenceKind = 'new' | 'gone' | 'moved' | 'trimmed' | 'swapped' | 'words' | 'look' | 'sound' | 'track' | 'frame';

/** Frames. */
export interface Moment {
  at: number;
  /** 0 on the side that does not have it. `at` is where it would be there. */
  duration: number;
}

/** A clip that shows what one of the earlier timeline showed, or a part of that. */
export interface Piece extends Omit<Seen, 'reshaped'> {
  id: string;
}

/** One step on the way back. `was` holds ids of clips in the earlier timeline, `is` those of today. */
export type Remedy =
  /** A stretch of the story is missing. It comes back with those clips that lost something in the same stretch. */
  | { type: 'bring'; from: Moment; to: number; was: string[] }
  /** The story has a stretch more. */
  | { type: 'cut'; from: Moment }
  /** Clips of the story stand elsewhere in it, or somewhere else altogether. */
  | { type: 'order'; was: string[]; is: string[] }
  /** Beside the story: something is missing, something is new, or it runs at another time. */
  | { type: 'put'; was: string; to: number }
  | { type: 'drop'; is: string[] }
  | { type: 'time'; was: string[]; is: string[]; to: number; head: number }
  /** Other seconds of the same file, another speed, or another file. */
  | { type: 'source'; was: string; is: string[] }
  /** Parts of a clip run at another speed. They keep the seconds they show. */
  | { type: 'pace'; was: string; is: string[] }
  | { type: 'words'; was: string; is: string }
  | { type: 'look'; was: string; is: Piece[]; fields: (keyof Clip)[]; sound: boolean }
  /** Everything on a scene. */
  | { type: 'scene'; was: string; is: string }
  /** All of a track, or how it is set. */
  | { type: 'lane'; was: string }
  | { type: 'unlane'; is: string }
  | { type: 'track'; was: string; is: string; fields: (keyof Track)[] }
  /** The background behind everything, or the sound groups. */
  | { type: 'frame' }
  | { type: 'buses' };

export interface Difference {
  /** Stays as long as the difference does, so that several can be taken back one after another. */
  id: string;
  kind: DifferenceKind;
  /** What it is about: a file, the words of a title, a track. */
  what: string;
  /** What happened to it, in words that go on after its name. */
  how: string;
  track: string;
  then: Moment;
  now: Moment;
  /** What came or went with it, such as the captions of a shot. */
  along: string[];
  /** The clips it is about in the timeline of today. */
  clipIds: string[];
  /** The way back, or why there is none. */
  back: Remedy[] | string;
}

export interface Comparison {
  /** In the order of the timeline of today. What is about all of it comes first. */
  differences: Difference[];
  /** Clips that stand at another time only because something before them changed. */
  carried: number;
  /** Seconds. */
  length: { then: number; now: number };
  /** By id: what a clip of the earlier timeline has become in the one of today. */
  became: Map<string, string[]>;
  /** The clips over and under the story that stand where they belong now, by their earlier id. */
  inPlace: ReadonlySet<string>;
  /** By their earlier id, from which frame to which the clips over and under the story would run had nothing changed but the story. */
  pushed: ReadonlyMap<string, readonly [number, number]>;
  /** Music of today that ends when the video does. */
  tails: string[];
}

interface Placed {
  track: Track;
  clip: Clip;
}

/** The parts of one thing, before and after. One side is empty when it is new or gone. */
interface Family {
  was: Placed[];
  is: Placed[];
}

type Range = [from: number, to: number];
type Assets = Pick<Project, 'assets' | 'sequences'>;

// ---------------------------------------------------------------------------------------------------------------------
// Which clip is which

const lengthOf = (ranges: readonly Range[]): number => ranges.reduce((sum, [from, to]) => sum + to - from, 0);

/** What is left of some ranges without others. */
function without(ranges: readonly Range[], others: readonly Range[]): Range[] {
  let left = [...ranges];
  for (const [from, to] of others) left = left.flatMap(([a, b]): Range[] => (to <= a || from >= b ? [[a, b]] : [[a, Math.max(a, from)], [Math.min(b, to), b]])).filter(([a, b]) => b > a);
  return left;
}

function grouped<T, K>(items: Iterable<T>, keyOf: (item: T) => K): Map<K, T[]> {
  const groups = new Map<K, T[]>();
  for (const item of items) {
    const group = groups.get(keyOf(item));
    if (group) group.push(item);
    else groups.set(keyOf(item), [item]);
  }
  return groups;
}

const common = (a: Range, b: Range): number => Math.max(0, Math.min(a[1], b[1]) - Math.max(a[0], b[0]));
const spanOf = ({ start, duration }: Pick<Clip, 'start' | 'duration'>): Range => [start, start + duration];
const byStart = (a: Placed, b: Placed): number => a.clip.start - b.clip.start;

/** What a clip is, apart from when and how it is shown. */
function contentOf(clip: Clip): string {
  if (clip.assetId || clip.sequenceId) return `${clip.kind === 'audio' ? 'sound' : filmOf(clip) ? 'film' : 'still'} ${clip.assetId ?? clip.sequenceId}`;
  if (clip.text) return `text ${clip.text.text}`;
  if (clip.caption) return `caption ${wordsText(clip.caption.words)}`;
  if (clip.card) return `card ${clip.card.template} ${JSON.stringify(clip.card.fields)}`;
  return `${clip.kind} ${clip.shape?.shape ?? clip.fill ?? ''}`;
}

/** Clips of which one can have taken the place of the other. */
const sortOf = (clip: Clip): string => (clip.kind === 'audio' ? 'sound' : clip.assetId || clip.sequenceId || clip.kind === 'solid' ? 'picture' : clip.kind);

/** The tracks of `then`, each with the one it is now. */
function pairTracks(then: Sequence, now: Sequence): Map<Track, Track> {
  const free = new Set(now.tracks);
  const pairs = new Map<Track, Track>();
  const pair = (was: Track, fits: (is: Track) => boolean) => {
    const is = [...free].find(fits);
    if (!is || pairs.has(was)) return;
    pairs.set(was, is);
    free.delete(is);
  };
  for (const was of then.tracks) pair(was, (is) => is.id === was.id);
  for (const was of then.tracks) pair(was, (is) => is.kind === was.kind && is.role === was.role);
  return pairs;
}

/** Frames between two clips. */
const apart = (a: Clip, b: Clip): number => Math.max(0, a.start - clipEnd(b), b.start - clipEnd(a));

class Matcher {
  readonly families: Family[] = [];
  private readonly left: Set<Placed>;
  private readonly free: Set<Placed>;

  constructor(then: Sequence, now: Sequence, private readonly tracks: ReadonlyMap<Track, Track>, private readonly place: (frame: number) => Place, private readonly fps: number) {
    // What stands in front of a title is made and kept in step by itself.
    const all = (seq: Sequence): Placed[] => allClips(seq).filter(({ clip }) => !clip.front).map(({ track, clip }) => ({ track, clip }));
    [this.left, this.free] = [new Set(all(then)), new Set(all(now))];
    const byId = new Map([...this.free].map((is) => [is.clip.id, is]));
    for (const was of [...this.left]) this.marry(was, byId.get(was.clip.id));
    this.sameContent();
    this.halves();
    this.samePlace();
    this.halves();
    for (const was of this.left) this.families.push({ was: [was], is: [] });
    for (const is of this.free) this.families.push({ was: [], is: [is] });
    for (const family of this.families) for (const side of [family.was, family.is]) side.sort(byStart);
  }

  private marry(was: Placed, is: Placed | undefined): void {
    if (!is || !this.left.has(was) || !this.free.has(is)) return;
    this.families.push({ was: [was], is: [is] });
    this.left.delete(was);
    this.free.delete(is);
  }

  private best(pairs: { was: Placed; is: Placed; cost: number }[]): void {
    for (const { was, is } of pairs.sort((a, b) => a.cost - b.cost)) this.marry(was, is);
  }

  range({ clip }: Placed): Range {
    return [clip.sourceIn, clip.sourceIn + sourceSpan(clip, this.fps)];
  }

  private sameContent(): void {
    const known = grouped(this.free, ({ clip }) => contentOf(clip));
    this.best([...this.left].flatMap((was) => {
      const { at } = this.place(was.clip.start);
      return (known.get(contentOf(was.clip)) ?? []).flatMap((is) => {
        const shared = filmOf(was.clip) && filmOf(is.clip) ? common(this.range(was), this.range(is)) * exactFps(this.fps) : 0;
        if (filmOf(was.clip) && !shared) return [];
        return [{ was, is, cost: (this.tracks.get(was.track) === is.track ? 0 : 1e7) + Math.abs(at - is.clip.start) - shared }];
      });
    }));
  }

  /** Another title or another shot where one was before. */
  private samePlace(): void {
    const known = grouped(this.free, ({ track }) => track);
    this.best([...this.left].flatMap((was) => {
      const { at } = this.place(was.clip.start);
      return (known.get(this.tracks.get(was.track)!) ?? []).flatMap((is) => {
        const shared = common([at, at + was.clip.duration], spanOf(is.clip));
        return sortOf(was.clip) === sortOf(is.clip) && shared * 2 >= Math.min(was.clip.duration, is.clip.duration) && shared ? [{ was, is, cost: -shared }] : [];
      });
    }));
  }

  /** A clip that was cut has one half with its id and one without. The same way round, clips that were joined. */
  private halves(): void {
    this.pieces('is', 'was');
    this.pieces('was', 'is');
  }

  private pieces(own: 'was' | 'is', other: 'was' | 'is'): void {
    const loose = own === 'is' ? this.free : this.left;
    const known = grouped(this.families, (family) => contentOf(family[other][0]!.clip));
    const captions = this.families.filter((family) => family[other][0]!.clip.caption);
    for (const piece of [...loose].sort(byStart)) {
      const { clip, track } = piece;
      const home = clip.caption ? captions.find((f) => this.saysMore(f, own, other, piece)) : this.wholeOf(known.get(contentOf(clip)) ?? [], own, other, piece);
      if (!home || (own === 'is' ? this.tracks.get(home.was[0]!.track) !== track : this.tracks.get(track) !== home.is[0]!.track)) continue;
      home[own].push(piece);
      loose.delete(piece);
    }
  }

  private wholeOf(families: readonly Family[], own: 'was' | 'is', other: 'was' | 'is', piece: Placed): Family | undefined {
    const film = filmOf(piece.clip);
    let best: { family: Family; cost: number } | undefined;
    for (const family of families) {
      const [has, whole] = film ? [family[own].map((p) => this.range(p)), family[other].map((p) => this.range(p))] : [family[own].map((p): Range => [0, p.clip.duration]), family[other].map((p): Range => [0, p.clip.duration])];
      const wanted: Range = film ? this.range(piece) : [0, piece.clip.duration];
      // Of a still, any part is as good as another as long as there is some left.
      const shared = film ? without(whole, has).reduce((sum, r) => sum + common(r, wanted), 0) : Math.min(lengthOf(whole) - lengthOf(has), lengthOf([wanted]));
      if (!shared || shared * 2 < lengthOf([wanted])) continue;
      // The same seconds can be in a video twice. A part belongs to the one that it stands beside.
      const cost = Math.min(...family[own].map((p) => apart(p.clip, piece.clip))) - shared * (film ? exactFps(this.fps) : 1);
      if (cost < (best?.cost ?? Infinity)) best = { family, cost };
    }
    return best?.family;
  }

  /** Whether a caption and the parts that are known already say together what is in the whole. */
  private saysMore(family: Family, own: 'was' | 'is', other: 'was' | 'is', piece: Placed): boolean {
    const parts = [...family[own], piece].sort(byStart);
    const at = parts.indexOf(piece);
    const beside = [parts[at - 1], parts[at + 1]].filter((p) => p !== undefined);
    if (beside.some((p) => p.track !== piece.track || common(spanOf(p.clip), spanOf(piece.clip)))) return false;
    // Without a word of its own, only its place says what it is a part of.
    if (!saidIn([piece], this.fps) && !beside.some((p) => clipEnd(p.clip) === piece.clip.start || clipEnd(piece.clip) === p.clip.start)) return false;
    return isRest(saidIn(parts, this.fps).split(' '), saidIn(family[other], this.fps).split(' '));
  }
}

/** What captions say while they are there. One that lost its beginning still has the words of it. */
const saidIn = (parts: readonly Placed[], fps: number): string => {
  const heard = ({ clip }: Placed) => (clip.caption?.words ?? []).filter((w) => w.start + w.end >= 0 && (w.start + w.end) / 2 < clip.duration / exactFps(fps));
  return parts.map((part) => wordsText(heard(part))).filter(Boolean).join(' ');
};

/** A clip of the story, and the frames of the earlier story that it shows. */
interface Shown extends Placed {
  family: Family;
  then: Range;
}

/** Those that kept their order, as many frames of them as possible. The others are the ones that were moved. */
function inOrder(shown: readonly Shown[]): Set<Shown> {
  // What did not even change its time is hardly the one that was moved.
  const worth = ({ clip, then }: Shown) => clip.duration * (clip.start === then[0] ? 3 : 1);
  const best = [...shown].sort((a, b) => a.then[0] - b.then[0]).map((entry) => ({ entry, own: worth(entry), weight: worth(entry), before: -1 }));
  best.forEach((next, i) => {
    for (let j = 0; j < i; j++) {
      const { entry, weight } = best[j]!;
      if (entry.clip.start >= next.entry.clip.start || weight + next.own <= next.weight) continue;
      Object.assign(next, { weight: weight + next.own, before: j });
    }
  });
  const kept = new Set<Shown>();
  let at = best.reduce((top, { weight }, i) => (top < 0 || weight > best[top]!.weight ? i : top), -1);
  for (; at >= 0; at = best[at]!.before) kept.add(best[at]!.entry);
  return kept;
}

// ---------------------------------------------------------------------------------------------------------------------
// What happened

const num = (n: number): string => String(Math.round(n * 10) / 10);
const quote = (text: string, max = 60): string => {
  const line = text.replace(/\*/g, '').replace(/\s+/g, ' ').trim();
  return `"${line.length > max ? `${line.slice(0, max).trim()}…` : line}"`;
};
const durationOf = (parts: readonly Placed[]): number => parts.reduce((sum, { clip }) => sum + clip.duration, 0);
const idsOf = (parts: readonly Placed[]): string[] => parts.map(({ clip }) => clip.id);
const momentOf = (parts: readonly Placed[]): Moment => ({ at: parts[0]!.clip.start, duration: clipEnd(parts.at(-1)!.clip) - parts[0]!.clip.start });
const spanOfTrack = ({ clips }: Track): Moment => ({ at: clips[0]?.start ?? 0, duration: clips.length ? clipEnd(clips.at(-1)!) - clips[0]!.start : 0 });
/** From this many clips on, a new track is one difference instead of one for each. */
const MANY = 6;
const LESS = { head: 'later', tail: 'earlier', middle: 'cut out of it' };
const MORE = { head: 'earlier', tail: 'later', middle: 'more in the middle', twice: 'shown twice' };
const IN_PIECES = 'It was cut into pieces since. Change them by hand.';
const paceOf = ({ ramp, speed, reversed }: Clip) => [ramp?.length ? ramp : speed, reversed];
function paceIn(was: Clip, is: Clip): string {
  if (was.reversed !== is.reversed) return is.reversed ? 'plays backwards' : 'plays forwards again';
  if (was.ramp?.length || is.ramp?.length) return 'has another speed curve';
  if (!is.speed) return 'is frozen';
  return `plays at ${num(is.speed * 100)}% instead of ${was.speed ? `${num(was.speed * 100)}%` : 'a still'}`;
}
const spanIn = ({ at, duration }: Moment): Range => [at, at + duration];
/** Whether some words are what is left of others. */
function isRest(words: readonly string[], all: readonly string[]): boolean {
  let next = 0;
  for (const word of all) if (word === words[next]) next++;
  return next === words.length;
}

/** What two clips show that hold a scene, as it was in one project and is in another: how it differs, and the second of it from which on that can be seen. */
function unlikeScenes([a, then]: [Clip, Sequence], [b, now]: [Clip, Sequence], earlier: Pick<Project, 'sequences'>, project: Assets): { kind: 'words' | 'look'; how: string; from: number } | null {
  const [old, fresh] = [textsOn(earlier, a), textsOn(project, b)];
  const others = (own: readonly SceneText[], than: readonly SceneText[]) => own.filter((t) => than.find((o) => o.key === t.key)?.text !== t.text);
  const [gone, come] = [others(old, fresh), others(fresh, old)];
  if (gone.length || come.length) {
    const [no, yes] = [gone, come].map((texts) => quote(texts.map((t) => t.text).join(', '))) as [string, string];
    const begin = (scene: Sequence, texts: readonly SceneText[]) => texts.map((t) => findClip(scene, t.pieceId)!.clip.start / exactFps(scene.fps));
    return { kind: 'words', how: !gone.length ? `also says ${yes}` : !come.length ? `does not say ${no} any more` : `says ${yes} instead of ${no}`, from: Math.min(...begin(then, gone), ...begin(now, come)) };
  }
  // Laid out for another shape, all of it looks a little different.
  const looks = sameShape(then, now) ? compare(then, now, project, then, earlier).differences.filter((d) => d.kind !== 'frame' || typeof d.back !== 'string') : [];
  return looks.length ? { kind: 'look', how: 'set differently', from: Math.min(...looks.map((d) => d.now.at)) / exactFps(now.fps) } : null;
}

/** From a second of a scene on, for as long as the clip lasts that shows it on a timeline. */
function momentOn(seq: Sequence, scene: Sequence, from: number): Moment | null {
  for (const { clip } of allClips(seq)) {
    const at = clip.sequenceId === scene.id ? frameOfSourceTime(clip, Math.max(clip.sourceIn, from), seq.fps) : null;
    if (at !== null && at < clipEnd(clip)) return { at, duration: clipEnd(clip) - at };
  }
  return null;
}

/** A stretch of the story that is gone, or that is new. */
interface Hole {
  span: Range;
  difference: Difference;
}

class Comparer {
  private readonly out: { difference: Difference; family: Family }[] = [];
  private readonly lost: Hole[] = [];
  private readonly gained: Hole[] = [];
  private families: Family[];
  private readonly tracks: Map<Track, Track>;
  /** Where the story of a frame is now. */
  private readonly place: (frame: number) => Place;
  private readonly matcher: Matcher;
  private readonly became: Map<string, string[]>;
  private readonly thenMain: Track | undefined;
  private readonly nowMain: Track | undefined;
  private readonly fps: number;
  /** The clips of the story that are in both, by family, and those of them that kept their order. */
  private readonly shown = new Map<Family, Shown[]>();
  private kept = new Set<Shown>();
  private readonly pushed: ReadonlyMap<string, Range>;
  private readonly inPlace = new Set<string>();
  private readonly tails: string[] = [];
  /** Scenes that were compared already. */
  private readonly met = new Set<string>();
  private carried = 0;

  /** `then` is at the rate of `now`. How it was before that is in `original`, and the scenes on it as they were in `earlier`. */
  constructor(private readonly then: Sequence, private readonly now: Sequence, private readonly project: Assets, private readonly original: Sequence, private readonly earlier: Pick<Project, 'sequences'>) {
    this.fps = now.fps;
    this.tracks = pairTracks(then, now);
    this.matcher = new Matcher(then, now, this.tracks, placesIn(footprintOf(then), now), this.fps);
    this.families = this.matcher.families;
    this.became = new Map(this.families.flatMap(({ was, is }) => was.map(({ clip }): [string, string[]] => [clip.id, idsOf(is)])));
    // Now that it is known which clip is which, stills are found as well.
    this.place = placesIn(storyOf(then), now, this.became);
    this.thenMain = mainTrack(then);
    this.nowMain = (this.thenMain && this.tracks.get(this.thenMain)) ?? mainTrack(now);
    this.pushed = this.makingRoom();
  }

  /** From where to where everything would be had only the story changed. Things get longer and shorter with their shots, and push one another aside. */
  private makingRoom(): Map<string, Range> {
    if (!this.thenMain || !this.nowMain) return new Map();
    const both = this.families.filter(({ was, is }) => was.length && is.length);
    const [left, earlier] = [new Set(both.flatMap(({ was }) => idsOf(was))), new Map(both.map(({ was, is }) => [is[0]!.clip.id, was[0]!.clip.id]))];
    const story = this.nowMain.clips.map((c) => ({ ...c, id: earlier.get(c.id) ?? c.id }));
    const seq = { ...this.then, tracks: this.then.tracks.map((t) => ({ ...t, clips: t === this.thenMain ? story : t.clips.filter((c) => left.has(c.id)).map((c) => (c.caption ? { ...c } : clone(c))) })) };
    goAlong(seq, this.then, () => true, { assets: this.project.assets, gaps: !this.now.closedUp, captions: true });
    return new Map(allClips(seq).map(({ clip }) => [clip.id, spanOf(clip)]));
  }

  run(): Comparison {
    const whole = [...this.frames(), ...this.lanes(), ...this.trackSettings()];
    const of = grouped(this.families, (f) => f.was[0]?.track === this.thenMain || f.is[0]?.track === this.nowMain);
    for (const family of of.get(true) ?? []) if (family.was[0]?.track === this.thenMain && family.is[0]?.track === this.nowMain) this.shown.set(family, this.shownBy(family));
    this.kept = inOrder([...this.shown.values()].flat());
    for (const family of of.get(true) ?? []) this.inStory(family);
    for (const family of of.get(false) ?? []) this.besideStory(family);
    for (const family of this.families) if (family.was.length && family.is.length) this.sameThing(family);
    this.linked();
    const rank = (d: Difference) => [d.now.at, d.then.at] as const;
    const differences = this.out.map(({ difference }) => difference).sort((a, b) => rank(a)[0] - rank(b)[0] || rank(a)[1] - rank(b)[1]);
    const seconds = (seq: Sequence) => sequenceDuration(seq) / exactFps(seq.fps);
    return { differences: [...whole, ...differences], carried: this.carried, length: { then: seconds(this.then), now: seconds(this.now) }, became: this.became, inPlace: this.inPlace, pushed: this.pushed, tails: this.tails };
  }

  private seconds(frames: number): string {
    const seconds = Math.abs(frames) / exactFps(this.fps);
    return seconds < 0.095 ? `${Math.abs(frames)} frame${Math.abs(frames) === 1 ? '' : 's'}` : `${num(seconds)} s`;
  }

  private nameOf(clip: Clip): string {
    if (clip.text) return quote(clip.text.text);
    if (clip.caption) return `Caption ${quote(wordsText(clip.caption.words))}`;
    if (clip.card) return cardName(clip.card);
    return this.project.assets[clip.assetId ?? '']?.name ?? this.project.sequences[clip.sequenceId ?? '']?.name ?? clip.name;
  }

  private add(kind: DifferenceKind, family: Family, how: string, then: Moment, now: Moment, back: Difference['back'], extra = ''): Difference {
    const { clip, track } = (family.is[0] ?? family.was[0])!;
    const difference: Difference = { id: `${kind}-${(family.was[0] ?? family.is[0])!.clip.id}${extra}`, kind, what: this.nameOf(clip), how, track: track.name, then, now, along: [], clipIds: idsOf(family.is), back: this.missing(family, kind) ?? back };
    this.out.push({ difference, family });
    return difference;
  }

  private missing({ was }: Family, kind: DifferenceKind): string | null {
    return kind === 'gone' || kind === 'swapped' || kind === 'trimmed' ? this.lacking(was) : null;
  }

  /** What would have to come back but cannot, because the library or the project does not have it any more. */
  private lacking(parts: readonly Placed[]): string | null {
    const gone = parts.find(({ clip }) => (clip.assetId && !this.project.assets[clip.assetId]) || (clip.sequenceId && !this.project.sequences[clip.sequenceId]));
    return gone ? `"${gone.clip.name}" is not in this project any more. ${gone.clip.sequenceId ? 'Bring back the whole version to get it.' : 'Import the file again, then put it there by hand.'}` : null;
  }

  /** Which frames of the earlier story the parts of a clip show. */
  private shownBy(family: Family): Shown[] {
    const { was, is } = family;
    return is.map((part, i) => {
      const { clip } = this.counterpart(was, part, i);
      const from = Math.min(clipEnd(clip) - 1, Math.max(clip.start, clip.start + this.headOf(clip, part.clip, is.slice(0, i))));
      return { ...part, family, then: [from, Math.min(clipEnd(clip), from + part.clip.duration)] };
    });
  }

  /** Where a frame of one story would be in the other: behind what came before it, as far as that is still there. */
  private seam(frame: number, own: 'then' | 'now'): number {
    const [mine, theirs] = own === 'then' ? [this.thenMain, this.nowMain] : [this.nowMain, this.thenMain];
    let [end, at] = [0, 0];
    for (const { clip, then } of this.kept) {
      const [here, there] = own === 'then' ? [then[1], clipEnd(clip)] : [clipEnd(clip), then[1]];
      if (here <= frame && here > end) [end, at] = [here, there];
    }
    const hole = frame - end - without([[end, frame]], without([[end, frame]], (mine?.clips ?? []).map(spanOf))).reduce((sum, [from, to]) => sum + to - from, 0);
    return hole > 0 && !theirs?.clips.some((c) => clipEnd(c) > at && c.start < at + hole) ? at + hole : at;
  }

  // -------------------------------------------------------------------------------------------------------------------
  // The main track

  private inStory(family: Family): void {
    const { was, is } = family;
    if (!is.length) {
      const from = momentOf(was);
      const to = this.seam(from.at, 'then');
      this.lost.push({ span: spanIn(from), difference: this.add('gone', family, 'is gone', from, { at: to, duration: 0 }, [{ type: 'bring', from, to, was: [] }]) });
    } else if (!was.length) {
      const from = momentOf(is);
      this.gained.push({ span: spanIn(from), difference: this.add('new', family, 'is new', { at: this.seam(from.at, 'now'), duration: 0 }, from, [{ type: 'cut', from }]) });
    } else {
      const shown = this.shown.get(family);
      if (!shown) this.add('moved', family, `moved from "${was[0]!.track.name}" to "${is[0]!.track.name}"`, momentOf(was), momentOf(is), [{ type: 'order', was: idsOf(was), is: idsOf(is) }]);
      else this.standing(family, shown);
      if (is[0]!.track === this.nowMain) this.length(family);
    }
  }

  private moved(then: number, now: number): string {
    const at = (frame: number) => clockTime(frame / exactFps(this.fps));
    return `moved from ${at(then)} to ${at(now)}`;
  }

  /** Whether the parts of a clip are still where they were in the story. */
  private standing(family: Family, shown: readonly Shown[]): void {
    const { was, is } = family;
    const loose = shown.filter((part) => !this.kept.has(part));
    if (loose.length === shown.length) this.add('moved', family, this.moved(was[0]!.clip.start, is[0]!.clip.start), momentOf(was), momentOf(is), [{ type: 'order', was: idsOf(was), is: idsOf(is) }]);
    else for (const { clip, track, then: [from, to] } of loose) {
      this.add('moved', { was, is: [{ clip, track }] }, `a part of it ${this.moved(from, clip.start)}`, { at: from, duration: to - from }, momentOf([{ clip, track }]), [{ type: 'order', was: idsOf(was), is: [clip.id] }], `-${clip.id}`);
    }
    for (const part of shown) if (this.kept.has(part) && part.clip.start !== part.then[0]) this.gap(part);
  }

  /** A clip that kept its place in the order, but has more or less nothing in front of it than it had. */
  private gap({ clip, track, family, then: [start] }: Shown): void {
    const before = (clips: readonly Clip[], frame: number) => frame - Math.max(0, ...clips.filter((c) => c.start < frame).map((c) => Math.min(frame, clipEnd(c))));
    const [hole, had] = [before(this.nowMain!.clips, clip.start), before(this.thenMain!.clips, start)];
    if (hole === had) return void this.carried++;
    const [now, then] = [momentOf([{ clip, track }]), { at: start, duration: clip.duration }];
    const part: Family = { was: family.was, is: [{ clip, track }] };
    if (hole > had) this.add('moved', part, `starts ${this.seconds(hole - had)} later, after a gap`, then, now, [{ type: 'cut', from: { at: clip.start - hole + had, duration: hole - had } }], `-gap-${clip.id}`);
    else this.add('moved', part, `the gap of ${this.seconds(had - hole)} before it is closed`, then, now, [{ type: 'bring', from: { at: start - had + hole, duration: had - hole }, to: clip.start, was: [] }], `-gap-${clip.id}`);
  }

  /** What was taken from a clip of the story, and what was added to it. */
  private length(family: Family): void {
    const { was, is } = family;
    if (this.otherSource(family)) return;
    if (!filmOf(was[0]!.clip)) {
      const longer = durationOf(is) - durationOf(was);
      if (!longer) return;
      const [then, now] = [momentOf(was), momentOf(is)];
      if (longer > 0) {
        const from = { at: now.at + now.duration - longer, duration: longer };
        this.gained.push({ span: spanIn(from), difference: this.add('trimmed', family, `stays ${this.seconds(longer)} longer`, then, now, [{ type: 'cut', from }]) });
      } else {
        // Cut out of the middle, it was cut in two there.
        const first = is.length > was.length ? was[0]!.clip.start + is[0]!.clip.duration : then.at + then.duration + longer;
        const from = { at: first, duration: -longer };
        this.lost.push({ span: spanIn(from), difference: this.add('trimmed', family, `stays ${this.seconds(longer)} shorter`, then, now, [{ type: 'bring', from, to: is.length > was.length ? clipEnd(is[0]!.clip) : now.at + now.duration, was: [] }]) });
      }
      return;
    }
    for (const { from, how, to, second } of this.parts(was, is, LESS)) {
      this.lost.push({ span: spanIn(from), difference: this.add('trimmed', family, how, from, { at: to, duration: 0 }, [{ type: 'bring', from, to, was: [] }], `-${second}`) });
    }
    for (const { from, how, to, second } of this.parts(is, was, MORE)) {
      this.gained.push({ span: spanIn(from), difference: this.add('trimmed', family, how, { at: to, duration: 0 }, from, [{ type: 'cut', from }], `+${second}`) });
    }
  }

  /** The stretches of a film that some clips show and others do not, and where they would be among those. */
  private parts(has: readonly Placed[], misses: readonly Placed[], { head, tail, middle, twice }: { head: string; tail: string; middle: string; twice?: string }): { from: Moment; how: string; to: number; second: number }[] {
    const [own, others] = [has.map((p) => this.matcher.range(p)), misses.map((p) => this.matcher.range(p))];
    const again = (range: Range, i: number) => without([range], [...without([range], own.slice(0, i)), ...without([range], others)]);
    return has.flatMap(({ clip }, i) => [...without([own[i]!], others), ...(twice ? again(own[i]!, i) : [])].flatMap(([a, b]) => {
      const [x, y] = [positionOfSourceTime(clip, a, this.fps), positionOfSourceTime(clip, b, this.fps)].sort((m, n) => m - n) as [number, number];
      // Half a frame is what rounding leaves behind.
      if (y - x < 0.75) return [];
      const from = { at: Math.round(x), duration: Math.max(1, Math.round(y) - Math.round(x)) };
      const near = 0.6 / exactFps(this.fps);
      const [below, above] = [misses.filter((_, i) => others[i]![1] <= a + near).at(clip.reversed ? 0 : -1), misses.filter((_, i) => others[i]![0] >= b - near).at(clip.reversed ? -1 : 0)];
      const [before, after] = clip.reversed ? [above, below] : [below, above];
      const long = this.seconds(from.duration);
      const known = misses.find((_, n) => common(others[n]!, [a, b]) > 1e-6);
      const how = known ? `${long} ${twice}` : !before ? `starts ${long} ${head}` : !after ? `ends ${long} ${tail}` : `${long} ${middle}`;
      return [{ from, how, to: known ? Math.round(positionOfSourceTime(known.clip, a, this.fps)) : before ? clipEnd(before.clip) : after!.clip.start, second: Math.round(a * 100) }];
    }));
  }

  /** Another file, another speed, or another part of the same length: whatever changes what a clip shows but not where it is. */
  private otherSource(family: Family): boolean {
    const { was, is } = family;
    const [a, b] = [was[0]!.clip, is[0]!.clip];
    const back: Difference['back'] = was.length === 1 && momentOf(is).duration === durationOf(is) ? [{ type: 'source', was: a.id, is: idsOf(is) }] : IN_PIECES;
    const say = (kind: DifferenceKind, how: string) => {
      this.add(kind, family, how, momentOf(was), momentOf(is), back);
      return true;
    };
    const file = (clip: Clip) => clip.assetId ?? clip.sequenceId ?? contentOf(clip);
    if (sortOf(a) === sortOf(b) && (sortOf(a) === 'picture' || sortOf(a) === 'sound') && file(a) !== file(b) && !this.scenes(a, b)) return say('swapped', a.assetId || a.sequenceId ? `is there instead of "${this.nameOf(a)}"` : 'is in the empty place');
    if (!filmOf(a) && !filmOf(b)) return false;
    if (was.length > 1 || is.length > 1) return this.paces(family);
    if (!same(paceOf(a), paceOf(b))) return say('trimmed', [paceIn(a, b), ...this.parts(was, is, LESS).map((p) => p.how), ...this.parts(is, was, MORE).map((p) => p.how)].join(', '));
    const later = b.sourceIn - a.sourceIn;
    if (a.duration !== b.duration || Math.abs(later) * exactFps(this.fps) < 0.6) return false;
    return say('trimmed', `shows a part ${this.seconds(Math.max(1, Math.round(Math.abs(later) * exactFps(this.fps))))} ${later > 0 ? 'later' : 'earlier'} in the file`);
  }

  /** Of a shot that was cut, some parts can run at another speed. What was taken from them or added is another matter. */
  private paces({ was, is }: Family): false {
    const other = is.map((part, i) => ({ part, old: this.counterpart(was, part, i) })).filter(({ part, old }) => !same(paceOf(old.clip), paceOf(part.clip)));
    for (const group of grouped(other, ({ part, old }) => `${old.clip.id} ${paceIn(old.clip, part.clip)}`).values()) {
      const { part, old } = group[0]!;
      const parts = group.map((g) => g.part);
      const canGo = filmOf(old.clip) && !old.clip.ramp?.length && parts.every(({ clip }) => filmOf(clip));
      this.add('trimmed', { was, is: parts }, `${parts.length < is.length ? 'a part of it ' : ''}${paceIn(old.clip, part.clip)}`, momentOf([old]), momentOf(parts), canGo ? [{ type: 'pace', was: old.clip.id, is: idsOf(parts) }] : IN_PIECES, `-pace-${part.clip.id}`);
    }
    return false;
  }

  // -------------------------------------------------------------------------------------------------------------------
  // Everything over and under it

  private besideStory(family: Family): void {
    const { was, is } = family;
    if (!is.length) {
      const from = momentOf(was);
      const hole = this.holeAround(this.lost, from, was[0]!.clip.caption ? 0.4 : 0.9);
      if (hole) {
        for (const other of this.lost) if (other === hole || common(other.span, spanIn(from))) this.wentWith(other, family, other === hole);
        return;
      }
      const to = this.place(from.at).at;
      this.add('gone', family, 'is gone', from, { at: to, duration: 0 }, was.map(({ clip }) => ({ type: 'put', was: clip.id, to: to + clip.start - from.at })));
    } else if (!was.length) {
      const now = momentOf(is);
      const hole = is[0]!.clip.caption && this.holeAround(this.gained, now, 0.4);
      if (!hole) return void this.add('new', family, 'is new', { at: this.seam(now.at, 'now'), duration: 0 }, now, [{ type: 'drop', is: idsOf(is) }]);
      hole.difference.along.push(this.nameOf(is[0]!.clip));
      if (typeof hole.difference.back !== 'string') hole.difference.back.unshift({ type: 'drop', is: idsOf(is) });
    } else this.timing(family);
  }

  /** The stretch that something came or went with. A caption goes with most of its words. */
  private holeAround(holes: readonly Hole[], moment: Moment, share = 0.9): Hole | undefined {
    const inside = ({ span }: Hole) => common(span, spanIn(moment));
    if (holes.reduce((sum, hole) => sum + inside(hole), 0) < moment.duration * share) return undefined;
    return holes.reduce((best, hole) => (inside(hole) > inside(best) ? hole : best));
  }

  /** It is gone because the shot below it is, and comes back with that. */
  private wentWith({ difference }: Hole, { was, is }: Family, named = !is.length): void {
    if (typeof difference.back === 'string') return;
    for (const step of difference.back) if (step.type === 'bring') step.was.push(...idsOf(was));
    if (named) difference.along.push(this.nameOf(was[0]!.clip));
  }

  /** Whether it runs at the time it should, now that the story below it may have moved. */
  private timing(family: Family): void {
    const { was, is } = family;
    const [then, now] = [momentOf(was), momentOf(is)];
    const [home, there] = [was[0]!.track, is[0]!.track];
    const swapped = this.otherSource(family);
    const at = this.place(then.at).at;
    const last = this.place(then.at + then.duration - 1);
    // It stayed where it was, it went along with the story as it is, or the story was cut below it and it was cut as well.
    const room = this.pushed.get(was[0]!.clip.id) ?? [at, at + then.duration];
    const wanted: Range[] = [spanIn(then), [at, at + then.duration], [at, last.at + (last.gone ? 0 : 1)], room];
    const fits = is.length === 1 && now.at === room[0] && now.at + now.duration === room[1];
    const off = ([from, to]: Range) => Math.abs(now.at - from) + Math.abs(now.at + now.duration - to);
    const [start, end] = wanted.reduce((best, next) => (off(next) < off(best) ? next : best));
    const near = was[0]!.clip.caption ? exactFps(this.fps) / 4 : 1;
    const shift = (by: number) => (Math.abs(by) > near ? by : 0);
    const [head, tail] = [shift(now.at - start), shift(now.at + now.duration - end)];
    // Parts that the story lost at the same moment went with it.
    const film = !swapped && filmOf(was[0]!.clip);
    const tails = this.runsOut(family);
    const pieces = (film ? this.parts(was, is, LESS) : []).filter(({ from }) => {
      if (tails && from.at + from.duration === then.at + then.duration) return false;
      const hole = this.holeAround(this.lost, from);
      if (hole) this.wentWith(hole, family);
      return !hole && !fits;
    });
    if (!film) for (const hole of this.lost) {
      const shared = common(hole.span, spanIn(then));
      if (shared && durationOf(was) - durationOf(is) >= shared) this.wentWith(hole, family);
    }
    const more = (film && !fits ? this.parts(is, was, MORE) : []).filter(({ from }) => !tails || from.at + from.duration !== now.at + now.duration);
    const said: string[] = [];
    // An insert into the story opens the clips over it as well.
    const holes = is.slice(1).map(({ clip }, i): Range => [clipEnd(is[i]!.clip), clip.start]).filter((hole) => hole[1] > hole[0] && !this.gained.some(({ span }) => common(span, hole) >= Math.max(hole[1] - hole[0], span[1] - span[0]) * 0.9));
    if (holes.length) said.push(`has a gap of ${this.seconds(lengthOf(holes))} in it`);
    const elsewhere = this.tracks.get(home) !== there;
    if (elsewhere) said.push(`moved from "${home.name}" to "${there.name}"`);
    if (film) {
      const trimmed = [...pieces, ...more].map((p) => p.how);
      // When only its start was trimmed, it starts later but did not move.
      const cut = pieces.find((p) => p.how.startsWith('starts'))?.from.duration ?? 0;
      const grown = more.find((p) => p.how.startsWith('starts'))?.from.duration ?? 0;
      if (shift(now.at - start - cut + grown)) said.push(this.moved(then.at, now.at));
      said.push(...trimmed);
    } else if (head && tail && Math.abs(head - tail) <= near) said.push(this.moved(then.at, now.at));
    else if (!holes.length) {
      if (head) said.push(`starts ${this.seconds(head)} ${head > 0 ? 'later' : 'earlier'}`);
      if (tail) said.push(`ends ${this.seconds(tail)} ${tail > 0 ? 'later' : 'earlier'}`);
    }
    const taken = elsewhere && said.length === 1 && this.tracks.get(home)?.clips.find((c) => common(spanOf(c), [start, start + then.duration]));
    if (taken) this.add('moved', family, said[0]!, then, now, `${this.nameOf(taken)} is in its place on "${home.name}" now. Move that first.`);
    else if (said.length) this.add(said[0]!.startsWith('moved') ? 'moved' : 'trimmed', family, said.join(', '), then, now, [{ type: 'time', was: idsOf(was), is: idsOf(is), to: start, head: film ? this.headOf(was[0]!.clip, is[0]!.clip, []) : head && !tail ? head : 0 }]);
    else {
      if (tails) this.tails.push(is.at(-1)!.clip.id);
      for (const id of idsOf(was)) this.inPlace.add(id);
      if (now.at !== then.at) this.carried++;
    }
  }

  /** Music that lasts as long as the video becomes shorter and longer with it. */
  private runsOut({ was, is }: Family): boolean {
    const over = (track: Track | undefined, parts: readonly Placed[]) => clipEnd(parts.at(-1)!.clip) - clipEnd(track?.clips.at(-1) ?? { start: 0, duration: 0 });
    const [then, now] = [over(this.thenMain, was), over(this.nowMain, is)];
    return was[0]!.track.role === 'music' && then >= 0 && (now === 0 || now === then);
  }

  // -------------------------------------------------------------------------------------------------------------------
  // Words and looks

  private sameThing(family: Family): void {
    const { was, is } = family;
    this.words(family);
    const reshaped = !sameShape(this.then, this.now);
    const groups = new Map<string, { kind: 'look' | 'sound'; how: string; back: Extract<Remedy, { type: 'look' }>; parts: Placed[] }>();
    is.forEach((part, i) => {
      const old = this.counterpart(was, part, i);
      const piece: Piece = { id: part.clip.id, head: this.headOf(old.clip, part.clip, was.length === 1 ? is.slice(0, i) : []), first: i === 0, last: i === is.length - 1 };
      const found = unlikeClips(old.clip, part.clip, { ...piece, reshaped });
      for (const kind of ['look', 'sound'] as const) {
        if (!found[kind].length) continue;
        const how = found[kind].map((u) => u.says).join(', ');
        const key = `${kind} ${old.clip.id} ${how}`;
        const group = groups.get(key);
        if (group) {
          group.back.is.push(piece);
          group.parts.push(part);
        } else groups.set(key, { kind, how, back: { type: 'look', was: old.clip.id, is: [piece], fields: [...new Set(found[kind].map((u) => u.field))], sound: kind === 'sound' }, parts: [part] });
      }
    });
    for (const { kind, how, back, parts } of groups.values()) this.add(kind, { was, is: parts }, how, momentOf(was), momentOf(parts), [back], parts[0] === is[0] ? '' : `-${parts[0]!.clip.id}`);
  }

  private counterpart(was: readonly Placed[], part: Placed, index: number): Placed {
    if (!filmOf(part.clip)) return was[Math.min(index, was.length - 1)]!;
    const shared = (old: Placed) => common(this.matcher.range(old), this.matcher.range(part));
    return was.reduce((best, old) => (shared(old) > shared(best) ? old : best));
  }

  /** Frames of the old clip before the first one of this. A still does not say, but the movement on it does. */
  private headOf(was: Clip, is: Clip, before: readonly Placed[]): number {
    if (filmOf(was) && filmOf(was) === filmOf(is)) {
      const seconds = is.reversed ? was.sourceIn + sourceSpan(was, this.fps) - is.sourceIn - sourceSpan(is, this.fps) : is.sourceIn - was.sourceIn;
      return Math.round(is.ramp?.length ? positionOfSourceTime(was, is.sourceIn, this.fps) - was.start : (seconds / (is.speed || 1)) * exactFps(this.fps));
    }
    const path = Object.keys(was.keyframes).find((p) => was.keyframes[p]!.length && is.keyframes[p]?.length === was.keyframes[p]!.length);
    if (path) return was.keyframes[path]![0]!.t - is.keyframes[path]![0]!.t;
    return durationOf(before);
  }

  private words(family: Family): void {
    const { was, is } = family;
    if (was[0]!.clip.caption) return this.spoken(family);
    if (was[0]!.clip.sequenceId) return this.onScene(family);
    is.forEach((part, i) => {
      const [{ clip: a }, { clip: b }] = [this.counterpart(was, part, i), part];
      const says = ({ text, card }: Clip): string | null => text?.text ?? (card ? cardTexts(card).join('\n') : null);
      const [old, fresh] = [says(a), says(b)];
      if (old === null || fresh === null) return;
      const [own, extra] = [{ was, is: [part] }, i ? `-${b.id}` : ''];
      if (old !== fresh) this.add('words', own, `says ${quote(fresh)} instead of ${quote(old)}`, momentOf(was), momentOf([part]), [{ type: 'words', was: a.id, is: b.id }], extra);
      else if (a.card && b.card && !same(a.card, b.card)) this.add('look', own, 'set differently', momentOf(was), momentOf([part]), [{ type: 'look', was: a.id, is: [{ id: b.id, head: 0, first: true, last: true }], fields: ['card'], sound: false }], `-card${extra}`);
    });
  }

  /** The scene that two clips show, then and now, when it is the same one or a copy that was made for another video. */
  private scenes(a: Clip, b: Clip): [then: Sequence, now: Sequence] | null {
    const [then, now] = [this.earlier.sequences[a.sequenceId ?? ''], this.project.sequences[b.sequenceId ?? '']];
    return then?.scene && now?.scene && (then.id === now.id || (then.scene.id === now.scene.id && then.name === now.name)) ? [then, now] : null;
  }

  /** A scene is a timeline of its own, but what stands on it belongs to the one piece that people see. */
  private onScene({ was, is }: Family): void {
    is.forEach((part, i) => {
      const [{ clip: a }, { clip: b }] = [this.counterpart(was, part, i), part];
      const [then, now] = this.scenes(a, b) ?? [];
      // Both halves of one that was cut show the same.
      if (!then || !now || then === now || this.met.has(`${then.id} ${now.id}`)) return;
      this.met.add(`${then.id} ${now.id}`);
      const found = unlikeScenes([a, then], [b, now], this.earlier, this.project);
      if (!found) return;
      const { kind, how, from } = found;
      const parts = is.filter(({ clip }) => clip.sequenceId === now.id);
      const back: Difference['back'] = sameShape(then, now) ? this.lacking(allClips(then)) ?? [{ type: 'scene', was: a.id, is: b.id }] : 'It was laid out for another shape. Change its words in the Inspector.';
      this.add(kind, { was, is: parts }, how, momentOn(this.then, then, from) ?? momentOf(was), momentOn(this.now, now, from) ?? momentOf(parts), back, `${kind === 'look' ? '-scene' : ''}${i ? `-${b.id}` : ''}`);
    });
  }

  /** Captions that were cut or joined still say the same together. */
  private spoken(family: Family): void {
    const { was, is } = family;
    const whole = was.length === 1 && is.length === 1;
    const [old, fresh] = [was, is].map((parts) => (whole ? wordsText(parts[0]!.clip.caption!.words) : saidIn(parts, this.fps))) as [string, string];
    if (old === fresh) return;
    const hole = isRest(fresh.split(' '), old.split(' ')) && this.lost.find(({ span }) => common(span, spanIn(momentOf(was))));
    if (hole) return this.wentWith(hole, family);
    this.add('words', family, `says ${quote(fresh)} instead of ${quote(old)}`, momentOf(was), momentOf(is), whole ? [{ type: 'words', was: was[0]!.clip.id, is: is[0]!.clip.id }] : [{ type: 'drop', is: idsOf(is) }, ...was.map(({ clip }): Remedy => ({ type: 'put', was: clip.id, to: this.place(clip.start).at }))]);
  }

  // -------------------------------------------------------------------------------------------------------------------
  // What belongs together

  /** The detached sound of a picture goes with it: one difference, not two. */
  private linked(): void {
    const partsOf = ({ was, is }: Family) => [...is, ...was];
    const isPicture = (family: Family) => partsOf(family)[0]!.clip.kind !== 'audio';
    for (const entry of [...this.out]) {
      const { difference: own, family } = entry;
      const links = new Set(partsOf(family).flatMap(({ clip }) => clip.linkId ?? []));
      if (!links.size || isPicture(family) || own.kind === 'look' || own.kind === 'sound') continue;
      const lead = (kind: DifferenceKind) => this.out.find((o) => o.difference.kind === kind && isPicture(o.family) && partsOf(o.family).some(({ clip }) => clip.linkId && links.has(clip.linkId)));
      const detached = own.kind === 'new' ? lead('sound') : undefined;
      const picture = lead(own.kind) ?? detached;
      if (!picture || typeof picture.difference.back === 'string' || typeof own.back === 'string') continue;
      if (picture === detached) picture.difference.how = `its sound is on "${own.track}" now`;
      else picture.difference.along.push('its sound');
      // What is taken away goes before the story closes up, or it would be found somewhere else.
      if (own.kind === 'new') picture.difference.back.unshift(...own.back);
      else picture.difference.back.push(...own.back);
      this.out.splice(this.out.indexOf(entry), 1);
    }
  }

  private frames(): Difference[] {
    const all = (seq: Sequence): Moment => ({ at: 0, duration: sequenceDuration(seq) });
    return unlikeFrames(this.original, this.now).map(({ says, field }): Difference => ({
      id: `frame-${field}`, kind: 'frame', what: 'The whole video', how: says, track: '', then: all(this.then), now: all(this.now), along: [], clipIds: [],
      back: field === 'background' ? [{ type: 'frame' }] : field === 'buses' ? [{ type: 'buses' }] : 'Every clip was fitted to it. Change it in the Inspector, under Frame.',
    }));
  }

  /** Tracks that are gone or were emptied, or that are new, with so much on them that one line says more than all of its clips. */
  private lanes(): Difference[] {
    const pairs = new Map([...this.tracks].map(([was, is]) => [is, was]));
    const much = (t: Track) => t.role === 'captions' || t.clips.length > MANY;
    const gone = this.then.tracks.filter((t) => t !== this.thenMain && (!this.tracks.has(t) || (much(t) && !this.tracks.get(t)!.clips.length)));
    const fresh = this.now.tracks.filter((t) => t !== this.nowMain && much(t) && !pairs.get(t)?.clips.length);
    const [lost, added] = [new Set(gone), new Set(fresh)];
    const alone = (track: Track, side: 'was' | 'is') => this.families.filter((f) => f[side][0]?.track === track && !f[side === 'was' ? 'is' : 'was'].length);
    const lane = (track: Track, side: 'was' | 'is'): Difference[] => {
      const clips = alone(track, side).length;
      if (!clips) return [];
      const [here, nowhere] = [spanOfTrack(track), { at: spanOfTrack(track).at, duration: 0 }];
      return [{
        id: `lane-${track.id}`, kind: side === 'was' ? 'gone' : 'new', what: `Track "${track.name}"`, how: `is ${side === 'was' ? 'gone' : 'new'}, with ${clips} clip${clips === 1 ? '' : 's'}`, track: track.name,
        then: side === 'was' ? here : nowhere, now: side === 'was' ? nowhere : here, along: [], clipIds: side === 'was' ? [] : track.clips.map((c) => c.id), back: [side === 'was' ? { type: 'lane', was: track.id } : { type: 'unlane', is: track.id }],
      }];
    };
    const out = [...gone.flatMap((t) => lane(t, 'was')), ...fresh.flatMap((t) => lane(t, 'is'))];
    this.families = this.families.filter(({ was, is }) => !(is.length ? !was.length && added.has(is[0]!.track) : lost.has(was[0]!.track)));
    return out;
  }

  private trackSettings(): Difference[] {
    return [...this.tracks].flatMap(([was, is]): Difference[] => {
      const found = unlikeTracks(was, is, !sameShape(this.then, this.now)).filter(({ field }) => field !== 'captionStyle' || (was.clips.length && is.clips.length));
      if (!found.length) return [];
      return [{ id: `track-${was.id}`, kind: 'track', what: `Track "${is.name}"`, how: found.map((u) => u.says).join(', '), track: is.name, then: spanOfTrack(was), now: spanOfTrack(is), along: [], clipIds: [], back: [{ type: 'track', was: was.id, is: is.id, fields: found.map((u) => u.field) }] }];
    });
  }
}

/** A timeline at the frame rate of another one, so that their frames can be compared. */
export function atRate(seq: Sequence, fps: number): Sequence {
  if (seq.fps === fps) return seq;
  const copy = clone(seq);
  conformFps(copy, fps);
  return copy;
}

/** What is different in `now`, seen from `then`. All times are frames at the rate of `now`. `project` is the one of today, and `earlier` the one that `then` is from. */
export const compare = (then: Sequence, now: Sequence, project: Assets, original = then, earlier: Pick<Project, 'sequences'> = project): Comparison => new Comparer(atRate(then, now.fps), now, project, original, earlier).run();
