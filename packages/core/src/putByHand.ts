/**
 * Where somebody has put things in a timeline that the app has made: a price further down in the square version, another part of a shot. It is noted
 * after every edit (built.ts). When the timeline is made anew from its original or from the plan, what is still in it is put there again.
 */
import { unstarred } from './accents';
import { captionWish } from './captionSeat';
import { clipSource } from './faces';
import { musicRun } from './musicFit';
import { captionsOf } from './seams';
import { exactFps } from './time';
import type { Clip, Keyframe, Layout, Project, Put, Sequence, Track } from './types';
import { clone } from './util';

/** The fields that say so. What moves along one of them belongs to it. */
const FIELDS: Record<Layout, readonly string[]> = {
  place: ['transform.x', 'transform.y', 'text.pin', 'text.style.align'],
  size: [
    'transform.scale', 'transform.scaleX', 'transform.scaleY', 'transform.rotation', 'text.width', 'text.style.size', 'text.style.lineHeight', 'text.room',
    'card.width', 'shape.width', 'shape.height',
  ],
  view: ['fit', 'crop', 'backdrop'],
  shown: ['enabled'],
};
const LAYOUTS = Object.keys(FIELDS) as Layout[];
const ALL = Object.values(FIELDS).flat();

type Fields = Record<string, unknown>;
/** The object that holds a field, and the name it has there. */
function holderOf(clip: Clip, path: string): [Fields | undefined, string] {
  const names = path.split('.');
  const name = names.pop()!;
  return [names.reduce<Fields | undefined>((at, key) => at?.[key] as Fields | undefined, clip as unknown as Fields), name];
}
function read(clip: Clip, path: string): unknown {
  const [holder, name] = holderOf(clip, path);
  return holder?.[name];
}
function write(clip: Clip, path: string, value: unknown): void {
  const [holder, name] = holderOf(clip, path);
  if (!holder) return;
  if (value === undefined) delete holder[name];
  else holder[name] = value;
}

const under = (path: string, fields: readonly string[]): boolean => fields.some((field) => path === field || path.startsWith(`${field}.`));
const movesOf = ({ keyframes }: Clip, fields: readonly string[]): [string, Keyframe[]][] => Object.entries(keyframes).filter(([path]) => under(path, fields));

const inOneLine = (text: string): string => text.replace(/\s+/g, ' ').trim();
/** How many words there are in each line, for lines that somebody has broken in another place. */
const lines = ({ text }: Clip): string => (text?.text.split('\n') ?? []).map((line) => inOneLine(line).split(' ').length).join();

type Paths = ReadonlySet<string>;
const NONE: Paths = new Set();
const layoutOf = (clip: Clip, layout: Layout, but: Paths): string => {
  const fields = FIELDS[layout].filter((path) => !but.has(path));
  return JSON.stringify([fields.map((path) => read(clip, path)), movesOf(clip, fields)]);
};
const linesMoved = (a: Clip, b: Clip): boolean => !!a.text && !!b.text && inOneLine(a.text.text) === inOneLine(b.text.text) && lines(a) !== lines(b);
const differsIn = (a: Clip, b: Clip, layout: Layout, but: Paths): boolean => layoutOf(a, layout, but) !== layoutOf(b, layout, but) || (layout === 'size' && linesMoved(a, b));

/** Which of them an edit has changed. */
export const layoutsChanged = (old: Clip, clip: Clip): Layout[] => LAYOUTS.filter((layout) => differsIn(old, clip, layout, NONE));
/** The same without what the app does by itself. */
export const layoutsChosen = (old: Clip, clip: Clip): Layout[] => LAYOUTS.filter((layout) => differsIn(old, clip, layout, byTheApp(clip)));

const near = (a: number | undefined, b: number | undefined): boolean => a === undefined || b === undefined || Math.abs(a - b) < 0.0005;
/** What the app has decided by itself about a clip: where it stands on a card that was arranged and how large it is there, and how high a headline stands. */
function byTheApp({ seat, headlineAt, transform: { x, y, scale }, text, card, keyframes }: Clip): Paths {
  if (!seat) return headlineAt !== undefined && Math.abs(headlineAt - y) < 0.002 ? new Set(['transform.y']) : NONE;
  const inPlace = near(seat.x, x) && near(seat.y, y) && !keyframes['transform.x'] && !keyframes['transform.y'];
  return new Set([
    ...(inPlace ? ['transform.x', 'transform.y', 'backdrop'] : []),
    ...(near(seat.scale, scale) && !keyframes['transform.scale'] ? ['transform.scale'] : []),
    ...(near(seat.size, text?.style.size) ? ['text.style.size'] : []),
    ...(near(seat.width, text?.width ?? card?.width) ? ['text.width', 'card.width'] : []),
  ]);
}
/** The same for captions, which make way for faces by themselves. */
export const captionsByTheApp = (project: Project, seq: Sequence, track: Track): boolean => !track.captionSeat?.kept && captionWish(project, seq, track) !== null;

/** What a clip shows and how it looks, whenever it is seen, wherever it stands and however large it is. As a text to compare. */
export function apartFromLayout({ start: _start, duration: _length, sourceIn: _from, column: _column, seat: _seat, headlineAt: _height, ...rest }: Clip): string {
  const clip = clone(rest) as Clip;
  for (const path of ALL) write(clip, path, undefined);
  for (const [path] of movesOf(clip, ALL)) delete clip.keyframes[path];
  if (clip.text) {
    // Only copies that are filled from a table have a pattern.
    delete clip.text.pattern;
    clip.text.text = inOneLine(clip.text.text);
  }
  return JSON.stringify(clip);
}

/** The same for the captions of a track: how high they stand, and how large they are. */
export const captionLayouts = ({ captionStyle: old }: Track, { captionStyle: style }: Track): Layout[] => (!old || !style ? [] : [
  ...(old.y === style.y ? [] : ['place' as const]), ...(old.size === style.size && old.width === style.width ? [] : ['size' as const]),
]);

// ---------------------------------------------------------------------------------------------------------------------
// Put there again

interface Spot { clip: Clip; role: Track['role']; seconds: number; source: { start: number; end: number } | null }
type Key = (spot: Spot) => string | null;

/** Seconds. Something with other words by now is still the same thing when it has the same look and stands about where it was. */
const ABOUT = 3;
/** The same with another look. */
const RIGHT_THERE = 1;

const isPicture = ({ kind, assetId }: Clip): boolean => assetId !== undefined && (kind === 'video' || kind === 'image');

/** What it is: the same words, the same file. */
function whatIs({ clip: { text, caption, card, shape, assetId, sequenceId, name, kind, fill } }: Spot): string {
  if (caption) return `caption ${caption.words.map((w) => w.text).join(' ').toLowerCase()}`;
  if (text) return `text ${unstarred(inOneLine(text.text)).toLowerCase()}`;
  if (card) return `card ${card.template} ${JSON.stringify(card.fields)}`;
  if (shape) return `shape ${shape.shape} ${shape.fill}`;
  if (assetId) return `${kind === 'audio' ? 'heard' : 'seen'} ${assetId}`;
  return sequenceId ? `scene ${name}` : `${kind} ${fill}`;
}
/** What it is for: the same kind of thing in the same part of the story. Another shot needs another part of the picture, so only pictures within the frame count. */
function whatFor({ clip: { text, card, shape, kind, beat, fit }, role }: Spot, looks: boolean): string | null {
  if (text) return `text ${beat} ${looks ? [text.style.font, text.style.weight, text.style.fill, text.style.box.mode].join() : ''}`;
  if (card) return `card ${beat} ${card.template}`;
  if (shape) return `shape ${beat} ${shape.shape}`;
  if (kind === 'audio') return role === 'music' ? 'music' : null;
  return kind === 'image' && fit === 'contain' ? `picture ${beat}` : null;
}

/** Finds the clips of a timeline that was made anew which are what these were before, by the ids of those. */
function successors(old: Sequence, next: Sequence, fresh: ReadonlySet<string>): Map<string, Clip> {
  const spots = (seq: Sequence, counts: (clip: Clip) => boolean): Spot[] => seq.tracks.flatMap((track) => track.clips.filter(counts).map((clip) => ({
    clip, role: track.role, seconds: clip.start / exactFps(seq.fps), source: clip.kind === 'video' && clip.assetId ? clipSource(clip, seq.fps) : null,
  })));
  const still = new Set(next.tracks.flatMap((t) => t.clips.map((c) => c.id)));
  const [here, there] = [spots(old, (c) => !still.has(c.id)), spots(next, (c) => fresh.has(c.id))];
  const [found, taken] = [new Map<string, Clip>(), new Set<string>()];
  const apart = (a: Spot, b: Spot): number => {
    if (a.source && b.source) return Math.min(a.source.end, b.source.end) > Math.max(a.source.start, b.source.start) ? Math.abs(a.source.start - b.source.start) : Infinity;
    return Math.abs(a.seconds - b.seconds) + (a.role === b.role ? 0 : ABOUT);
  };
  const pair = (keyOf: Key, far: number) => {
    const byKey = new Map<string, Spot[]>();
    for (const spot of there) {
      const key = taken.has(spot.clip.id) ? null : keyOf(spot);
      if (key !== null) byKey.set(key, [...(byKey.get(key) ?? []), spot]);
    }
    const pairs = here.filter((a) => !found.has(a.clip.id)).flatMap((a) => (byKey.get(keyOf(a) ?? '') ?? []).flatMap((b) => (apart(a, b) <= far ? [{ a, b, by: apart(a, b) }] : [])));
    for (const { a, b } of pairs.sort((p, q) => p.by - q.by)) {
      if (found.has(a.clip.id) || taken.has(b.clip.id)) continue;
      found.set(a.clip.id, b.clip);
      taken.add(b.clip.id);
    }
  };
  pair(whatIs, Number.MAX_VALUE);
  pair((spot) => whatFor(spot, true), ABOUT);
  pair((spot) => whatFor(spot, false), RIGHT_THERE);
  return found;
}

/** Gives a clip the place, the size or the part of the picture that another one has, but for some fields. False where that means nothing to it. */
function lay(from: Clip, to: Clip, layout: Layout, fps: number, but: Paths): boolean {
  const fields = FIELDS[layout].filter((path) => !but.has(path));
  const moves = movesOf(from, fields);
  // A path through a shot belongs to its pictures, which may begin earlier or later now.
  const by = from.kind === 'video' ? Math.round(((from.sourceIn - to.sourceIn) / (from.speed || 1)) * exactFps(fps)) : 0;
  if (moves.length && (from.speed !== to.speed || from.ramp || to.ramp || (from.reversed || to.reversed) && by)) return false;
  for (const path of fields) {
    const value = read(from, path);
    write(to, path, value === undefined ? value : clone(value));
  }
  for (const [path] of movesOf(to, fields)) delete to.keyframes[path];
  for (const [path, keys] of moves) to.keyframes[path] = keys.map((key) => ({ ...key, t: key.t + by }));
  if (layout === 'size' && from.text && to.text && inOneLine(from.text.text) === inOneLine(to.text.text)) to.text.text = from.text.text;
  return true;
}

/** What is new in a timeline that was made anew. */
export interface Anew {
  fresh: readonly Clip[];
  /** What is known of where somebody has put these things in the timeline they come from, by the ids they have now. */
  theirs: Readonly<Record<string, Put>>;
  /** That one has the same frame, so its places are places here as well. */
  sameFrame: boolean;
}

/**
 * `next` is `old` made anew. Puts what somebody has put somewhere in the old one there again, unless it was put somewhere else in the timeline it comes
 * from after that, and notes it on the new one. Gives the ids of these things.
 */
export function putAgain(project: Project, old: Sequence, next: Sequence, { fresh, theirs, sameFrame }: Anew): Set<string> {
  const [clips, tracks] = [new Map(old.tracks.flatMap((t) => t.clips.map((c) => [c.id, c]))), new Map(old.tracks.map((t) => [t.id, t]))];
  const there = new Set(next.tracks.flatMap((t) => [t.id, ...t.clips.map((c) => c.id)]));
  const put: Record<string, Put> = Object.fromEntries(Object.entries({ ...old.put, ...(sameFrame ? theirs : {}) }).filter(([id]) => there.has(id)));
  const after = old.put && fresh.length ? successors(old, next, new Set(fresh.map((c) => c.id))) : new Map<string, Clip>();
  const captions = fresh.length ? captionsOf(next) : undefined;
  const again = new Set<string>();
  /** What still holds: it was not changed in the same way where it comes from since. */
  const holding = (how: Put, id: string): Layout[] => LAYOUTS.filter((layout) => (how[layout] ?? 0) > (theirs[id]?.[layout] ?? 0));
  const note = (id: string, how: Put, layouts: readonly Layout[]) => {
    const { taken: _elsewhere, ...known } = (sameFrame && theirs[id]) || {};
    if (layouts.length) {
      again.add(id);
      put[id] = { ...known, ...Object.fromEntries(layouts.map((layout) => [layout, how[layout]])), ...(how.taken ? { taken: true } : {}) };
    } else if (!sameFrame || !theirs[id]) delete put[id];
  };
  for (const [id, how] of Object.entries(old.put ?? {})) {
    const [track, from, to] = [tracks.get(id), clips.get(id), after.get(id)];
    if (track?.captionStyle && captions) {
      // Where they only made way for something they do so again.
      const layouts = holding(how, captions.id).filter((layout) => layout !== 'place' || !captionsByTheApp(project, old, track));
      if (layouts.includes('place')) {
        captions.captionStyle!.y = track.captionStyle.y;
        if (track.captionSeat) captions.captionSeat = clone(track.captionSeat);
        else delete captions.captionSeat;
      }
      if (layouts.includes('size')) Object.assign(captions.captionStyle!, { size: track.captionStyle.size, width: track.captionStyle.width });
      note(captions.id, how, layouts);
    }
    if (!from || !to) continue;
    // What the app has found a place for by itself it does again.
    const own = (to.seat ?? to.headlineAt) === undefined ? NONE : byTheApp(from);
    const wanted = holding(how, to.id).filter((layout) => !FIELDS[layout].some((path) => own.has(path)) || differsIn(from, to, layout, own));
    // Which part of a picture is seen is one thing with its place and its size.
    const layouts = isPicture(from) && wanted.some((l) => l !== 'shown') ? [...new Set<Layout>([...wanted, 'place', 'size', 'view'])] : wanted;
    if (layouts.includes('place') && from.seat && !to.seat) to.seat = clone(from.seat);
    const done = layouts.filter((layout) => lay(from, to, layout, next.fps, own));
    note(to.id, how, wanted.filter((layout) => done.includes(layout)));
  }
  // A song that was silenced may be there in more pieces now.
  const known = new Set([...after.values()].map((c) => c.id));
  for (const track of next.tracks) {
    const off = track.role === 'music' ? track.clips.filter((c) => !c.enabled && again.has(c.id)) : [];
    for (const piece of off.flatMap((c) => musicRun(track, c))) if (!known.has(piece.id)) piece.enabled = false;
  }
  if (Object.keys(put).length) next.put = put;
  else delete next.put;
  return again;
}
