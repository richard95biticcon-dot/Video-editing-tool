/**
 * What a reader makes of a timeline from another program. Its clips are ordinary clips already, only that `assetId` names a file the way the other
 * program does and that all ids are made up. The edit `open_timeline` turns that into a part of the project.
 */
import { CommandError } from '../commands/define';
import { DEFAULT_TEXT_STYLE, makeClip, makeSequence, makeTrack } from '../defaults';
import { exactFps, framesToSeconds, secondsToFrames } from '../time';
import { clipEnd, sortTrack, trimHead } from '../timeline';
import { makeTransition } from '../transitions';
import { SILENCE_DB, type BlendMode, type Clip, type Marker, type Sequence, type TextStyle, type Track, type Transition } from '../types';

export type TimelineFormat = 'xmeml' | 'fcpxml' | 'otio' | 'edl';

export interface ForeignMedia {
  /** What clips call it. */
  key: string;
  name: string;
  /** What it may be called as well: the tape it was on, a name somebody gave the clip. */
  others?: string[];
  /** Where the other program had it. */
  path?: string;
  kind: 'video' | 'audio' | 'image';
  hasVideo: boolean;
  hasAudio: boolean;
  /** Seconds. */
  duration?: number;
  fps?: number;
  width?: number;
  height?: number;
  /** The timecode of its first picture, in seconds. */
  startsAt?: number;
  /** Its clips say where they begin by timecode, and the file does not say with which one the footage starts. */
  byTimecode?: true;
}

/** Something that is not in the new timeline the way it was in the old one. */
export interface Lost {
  what: string;
  /** What there is instead. */
  now: string;
  count: number;
  /** The first of the clips it was on, with the second where they begin. */
  at: { name: string; second: number }[];
}

export interface ForeignTimelines {
  format: TimelineFormat;
  media: ForeignMedia[];
  /** All timelines in the file, those that lie in others among them. */
  sequences: Sequence[];
  /** Ids of the timelines that only are there because another one shows them. */
  inside: string[];
  /** Ids of the timelines whose size nobody wrote down. */
  unsized: string[];
  /** Nothing in the file says how many pictures a second it means, so this is a guess. */
  guessedFps?: true;
  lost: Lost[];
}

/** Longer than any timeline. A broken number must not make one that nobody can scroll through. */
const LONGEST = 100 * 3600;
const MOST_CLIPS = 30_000;
const MOST_TIMELINES = 1000;
const MOST_MARKERS = 5000;
const MOST_LINES = 200;
/** So many timelines can lie in each other. */
const DEEPEST = 12;

/** Names come from strangers: one line, not endless, without signs that turn the writing around. */
export const tidyName = (name: string | undefined, instead = ''): string => (name ?? '').replace(/[\p{Cc}\p{Cf}]+/gu, ' ').replace(/\s+/g, ' ').trim().slice(0, 160) || instead;

/** The place a file had, out of an address such as file://localhost/Volumes/My%20Disk/a.mov. */
export function pathFrom(address: string): string {
  const [whole, bare] = /^file:\/\/(?:localhost(?=\/))?(.*)$/is.exec(address.trim()) ?? [];
  if (whole === undefined || bare === undefined) return address.trim();
  let path = bare;
  try {
    path = decodeURIComponent(bare);
  } catch {
    // It was written down without the signs that an address needs.
  }
  return path.replace(/^\/(?=[a-z]:)/i, '');
}

export const fileNameOf = (path: string): string => path.split(/[\\/]/).filter(Boolean).at(-1) ?? '';

/** Files that stand still. A GIF can move, and the file itself says so once it is here. */
const PICTURE = /\.(png|jpe?g|tiff?|psd|bmp|webp|hei[cf]|avif|tga|exr|dpx|svg|ai|eps)$/i;
const SOUND = /\.(wav|mp3|m4a|aac|aiff?|flac|ogg|opus|wma|caf|bwf|ac3)$/i;

/** What a file is, by its ending or else by what a timeline takes from it. */
export const kindOf = (name: string, seen: boolean): ForeignMedia['kind'] => (PICTURE.test(name) ? 'image' : SOUND.test(name) || !seen ? 'audio' : 'video');

const RATES = [23.976, 24, 25, 29.97, 30, 47.952, 48, 50, 59.94, 60, 100, 119.88, 120];

/** A rate the way this program writes it: 23.976 for 24000/1001 and for a rounded 23.98. */
export function fpsNear(value: number | undefined): number | undefined {
  if (!value || !(value >= 1 && value <= 1000)) return undefined;
  return RATES.find((rate) => Math.abs(exactFps(rate) - value) < 0.005) ?? Math.round(value * 1000) / 1000;
}

export const decibels = (gain: number): number => heldLevel(gain > 0 ? 20 * Math.log10(gain) : SILENCE_DB);
export const heldLevel = (db: number): number => Math.round(Math.min(12, Math.max(SILENCE_DB, db)) * 100) / 100;

const part = (value: number): string => Math.round(Math.min(1, Math.max(0, value)) * 255).toString(16).padStart(2, '0');
/** A colour from parts between 0 and 1. */
export const colorOf = (r: number, g: number, b: number, a = 1): string => `#${part(r)}${part(g)}${part(b)}${a < 1 ? part(a) : ''}`;

/** The parts of a colour the way it is written here. Anything else counts as black, as it does in the picture. */
export function partsOf(color: string | undefined): [r: number, g: number, b: number, a: number] {
  const found = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})?$/i.exec(color ?? '');
  const [r = 0, g = 0, b = 0, a = 1] = found ? found.slice(1).filter(Boolean).map((two) => parseInt(two, 16) / 255) : [];
  return [r, g, b, a];
}

/** Counts what does not come along, so that nothing disappears without a word. */
export class Losses {
  private readonly all = new Map<string, Lost>();

  constructor(known: readonly Lost[] = []) {
    for (const lost of known) this.all.set(`${lost.what}\n${lost.now}`, { ...lost, at: [...lost.at] });
  }

  add(what: string, now: string, clip?: Pick<Clip, 'name' | 'start'>, fps = 30): void {
    const known = this.all.size < MOST_LINES || this.all.has(`${what}\n${now}`);
    const [thing, instead] = known ? [what, now] : ['Other things, too many to name them all', 'left out'];
    const key = `${thing}\n${instead}`;
    const entry = this.all.get(key) ?? { what: thing, now: instead, count: 0, at: [] };
    entry.count++;
    if (clip && entry.at.length < 5) entry.at.push({ name: clip.name, second: Math.round(framesToSeconds(clip.start, fps) * 100) / 100 });
    this.all.set(key, entry);
  }

  get list(): Lost[] {
    return [...this.all.values()];
  }
}

/** Collects what a reader finds. */
export class Reading {
  readonly media = new Map<string, ForeignMedia>();
  readonly sequences: Sequence[] = [];
  readonly inside = new Set<string>();
  readonly unsized = new Set<string>();
  private readonly losses = new Losses();
  private readonly known = new Map<string, Sequence>();
  private ids = 0;
  private clips = 0;

  constructor(private readonly format: TimelineFormat) {}

  id(prefix: string): string {
    return `${prefix}_${++this.ids}`;
  }

  lose(...lost: Parameters<Losses['add']>): void {
    this.losses.add(...lost);
  }

  sequence(fields: Pick<Sequence, 'id' | 'name' | 'width' | 'height' | 'fps'>): Sequence {
    if (this.sequences.length >= MOST_TIMELINES) throw new CommandError(`There are more than ${MOST_TIMELINES.toLocaleString('en-US')} timelines in this file, so it was not read.`, 'Export only the timeline you want to go on with, not the whole project.');
    const seq = makeSequence({ ...fields, name: tidyName(fields.name, 'Timeline'), tracks: [], createdAt: 0 });
    this.sequences.push(seq);
    this.known.set(seq.id, seq);
    return seq;
  }

  timeline(id: string | undefined): Sequence | undefined {
    return this.known.get(id ?? '');
  }

  track(kind: Track['kind'], fields: Partial<Track> = {}): Track {
    return makeTrack(kind, { name: '', ...fields, id: this.id('trk') });
  }

  clip(kind: Clip['kind'], fields: Partial<Clip> & Pick<Clip, 'name' | 'start' | 'duration'>): Clip {
    if (++this.clips > MOST_CLIPS) throw new CommandError(`There are more than ${MOST_CLIPS.toLocaleString('en-US')} clips in this file, so it was not read.`, 'Export only the timeline you want to go on with, not the whole project.');
    return makeClip(kind, { ...fields, name: tidyName(fields.name, kind === 'text' ? 'Title' : 'Clip'), id: this.id('clp') });
  }

  /** Words on the picture, which are its name as well. Whatever is not known about them looks like a plain title here. */
  title(text: string, style: Partial<TextStyle>, fields: Partial<Clip> & Pick<Clip, 'start' | 'duration'>): Clip {
    const words = text.replace(/\r\n?|\u2028/g, '\n').replace(/[^\S\n]+/g, ' ').trim().slice(0, 1000);
    return this.clip('text', { ...fields, name: words.replace(/\s+/g, ' ').slice(0, 60), text: { text: words, width: 0.9, style: { ...DEFAULT_TEXT_STYLE, shadow: { ...DEFAULT_TEXT_STYLE.shadow, enabled: false }, weight: 400, tracking: 0, lineHeight: 1.2, ...style } } });
  }

  marker(seq: Sequence, at: number, duration: number, name: string | undefined, color?: string, kind: Marker['kind'] = 'note'): void {
    if (!(at >= 0 && at <= LONGEST * seq.fps) || seq.markers.length >= MOST_MARKERS) return this.lose('A marker outside of the timeline or beyond the first 5,000', 'left out', { name: tidyName(name, 'Marker'), start: Math.max(0, at || 0) }, seq.fps);
    seq.markers.push({ id: this.id('mrk'), at, duration: Math.max(0, duration), name: tidyName(name).slice(0, 300), color: color ?? (kind === 'chapter' ? '#9b8cff' : '#5aa9ff'), kind });
  }

  /**
   * Puts clips on a track the way a track has to be: in order, on whole frames and never over each other. Where a file has them lie over each other all
   * the same, the later one gives way.
   */
  lay(seq: Sequence, track: Track, clips: readonly Clip[]): void {
    const longest = LONGEST * seq.fps;
    for (const clip of clips) {
      if (!Number.isInteger(clip.start) || !Number.isInteger(clip.duration)) throw new CommandError('This file has clips in places that are no numbers.', 'Export it again from the program it comes from.');
      if (!(clip.sourceIn >= 0 && clip.sourceIn < 1e8)) clip.sourceIn = 0;
      if (!Number.isFinite(clip.speed)) clip.speed = 1;
      if (clip.ramp?.some(({ t, speed }) => !Number.isFinite(t) || !Number.isFinite(speed))) delete clip.ramp;
      if (clip.start < 0) {
        if (clip.duration + clip.start >= 1) trimHead(clip, -clip.start, seq.fps);
        else clip.duration = 0;
      }
      if (clip.duration < 1) this.lose('A clip without any length', 'left out', clip, seq.fps);
      else if (clipEnd(clip) > longest) this.lose('A clip that lies later than hour 100', 'left out', clip, seq.fps);
      else track.clips.push(clip);
    }
    sortTrack(track);
    let end = 0;
    track.clips = track.clips.filter((clip) => {
      const over = end - clip.start;
      if (over > 0) {
        this.lose('A clip that lies under the one before it on the same track', over < clip.duration ? 'begins where that one ends' : 'left out', clip, seq.fps);
        if (over >= clip.duration) return false;
        trimHead(clip, over, seq.fps);
        delete clip.transitionIn;
      }
      end = clipEnd(clip);
      return true;
    });
    if (track.clips.length) seq.tracks.push(track);
  }

  /** What the reader has found. Timelines that would lie in themselves are taken out of each other first. */
  done(more: Pick<ForeignTimelines, 'guessedFps'> = {}): ForeignTimelines {
    this.untangle();
    for (const seq of this.sequences) seq.markers.sort((a, b) => a.at - b.at);
    if (!this.sequences.some((s) => s.tracks.some((t) => t.clips.length))) throw new CommandError('There is no timeline with clips in this file.', 'Open the timeline in the other program and export that one.');
    return { format: this.format, media: [...this.media.values()], sequences: this.sequences, inside: [...this.inside], unsized: [...this.unsized], ...more, lost: this.losses.list };
  }

  /**
   * Takes out what would show itself, and what unfolds into so many timelines in timelines that no computer could draw it: ten in each of ten are quickly
   * written down.
   */
  private untangle(): void {
    const sizes = new Map<string, { clips: number; depth: number } | null>();
    const visit = (seq: Sequence): { clips: number; depth: number } => {
      sizes.set(seq.id, null);
      const size = { clips: 0, depth: 1 };
      for (const track of seq.tracks) {
        track.clips = track.clips.filter((clip) => {
          if (clip.kind !== 'sequence') {
            size.clips++;
            return true;
          }
          const inner = this.timeline(clip.sequenceId);
          const its = inner && (sizes.has(inner.id) ? sizes.get(inner.id) : visit(inner));
          const why = !inner ? 'A nested timeline that is not in the file' : !its ? 'A timeline that lies in itself' : size.clips + its.clips > MOST_CLIPS || its.depth >= DEEPEST ? 'A timeline with too many others in it' : null;
          if (why) this.lose(why, 'left out', clip, seq.fps);
          else Object.assign(size, { clips: size.clips + its!.clips, depth: Math.max(size.depth, its!.depth + 1) });
          return !why;
        });
      }
      sizes.set(seq.id, size);
      return size;
    };
    for (const seq of this.sequences) if (!sizes.has(seq.id)) visit(seq);
  }
}

/** The transitions of other programs by their names. The first that fits counts. */
const TRANSITIONS_LIKE: [RegExp, string, Record<string, string>?][] = [
  [/clock/, 'clock'], [/iris|circle|oval|diamond/, 'iris'], [/barn|door|split/, 'doors'], [/gradient|luma/, 'luma'], [/wipe|band/, 'wipe'], [/push/, 'push'], [/slide|cover|swap/, 'slide'],
  [/(dip|fade).*white/, 'dip', { color: '#ffffff' }], [/dip|fade (to|from|through)|fade.?in.?fade.?out/, 'dip'],
  [/morph|flow|smooth cut/, 'smooth'], [/zoom/, 'zoom'], [/spin|rotat/, 'spin'], [/whip|swish/, 'whip'], [/blur|defocus/, 'blur'], [/flash|bloom|lens flare/, 'flash'], [/glitch|digital|static/, 'glitch'], [/burn|light leak/, 'burn'], [/pixel|mosaic/, 'pixel'],
];
const PLAIN = /^(smpte_)?(video |audio )?(cross ?)?(dissolve|fade)( ?\([^)]*\))?$/;

/** The transition here that comes closest to one with that name, and whether it is the same. */
function transitionLike(name: string): { type: string; params: Record<string, string>; same: boolean } {
  const plain = name.toLowerCase().trim();
  const found = PLAIN.test(plain) ? undefined : TRANSITIONS_LIKE.find(([words]) => words.test(plain));
  return { type: found?.[1] ?? 'dissolve', params: found?.[2] ?? {}, same: PLAIN.test(plain) || /^(dip to (black|white)|cross (dissolve|fade).*|constant (power|gain)|exponential fade)$/.test(plain) };
}

/** A transition that covers the frames from `start` to `end` around a cut. */
export function transitionAround(reading: Reading, name: string | undefined, cut: number, start: number, end: number, clip: Clip, fps: number): Transition {
  const { type, params, same } = transitionLike(name ?? 'dissolve');
  const [before, after] = [cut - start, end - cut];
  const align = Math.abs(before - after) <= 1 ? 'center' : before < after ? 'start' : 'end';
  // On a sound every one is a blend.
  if (!same && clip.kind !== 'audio') reading.lose(`Transition "${tidyName(name)}"`, `the nearest one here, "${type}"`, clip, fps);
  if (align !== 'center' && Math.min(before, after) > 1) reading.lose('A transition that lies unevenly over its cut', 'lies on one side of it', clip, fps);
  // At constant gain, for two sounds that are the same wave, as after a cut in a song.
  const even = clip.kind === 'audio' && /constant gain|\( ?0 ?db\)/i.test(name ?? '');
  return makeTransition(clip.kind === 'audio' ? 'dissolve' : type, Math.max(1, end - start), { align, ease: 'linear', params, ...(even ? { same: 1 } : {}) });
}

/** By their names. Final Cut Pro 7 wrote "texturize" for the one it called Overlay. */
const BLENDS: Record<string, BlendMode> = {
  add: 'add', 'linear dodge': 'add', 'linear dodge (add)': 'add', additive: 'add', plus: 'add', subtract: 'subtract', difference: 'difference', multiply: 'multiply', screen: 'screen', overlay: 'overlay', texturize: 'overlay',
  hardlight: 'hard-light', 'hard light': 'hard-light', softlight: 'soft-light', 'soft light': 'soft-light', darken: 'darken', lighten: 'lighten', exclusion: 'exclusion', exclude: 'exclusion',
  'color burn': 'color-burn', 'color dodge': 'color-dodge', hue: 'hue', saturation: 'saturation', color: 'color', luminosity: 'luminosity',
};

export function setBlend(reading: Reading, clip: Clip, mode: string | undefined, fps: number): void {
  const name = mode?.toLowerCase().trim();
  if (!name || name === 'normal') return;
  const blend = BLENDS[name];
  if (blend) clip.blend = blend;
  else reading.lose(`Blend mode "${tidyName(mode)}"`, 'the clip covers what is below it', clip, fps);
}

/** A position in a file in frames of the timeline. */
export const framesIn = (seconds: number, seq: Pick<Sequence, 'fps'>): number => secondsToFrames(seconds, seq.fps);

/** Clips that belong together get the same link, whichever of them names the other. */
export function linkUp(reading: Reading, pairs: Iterable<readonly [Clip, Clip]>): void {
  const leader = new Map<Clip, Clip>();
  const first = (clip: Clip): Clip => {
    let at = clip;
    for (let next = leader.get(at); next && next !== at; next = leader.get(at)) at = next;
    return at;
  };
  for (const [a, b] of pairs) {
    const [x, y] = [first(a), first(b)];
    if (x === y) continue;
    leader.set(y, x);
    leader.set(x, x);
  }
  const links = new Map<Clip, string>();
  for (const clip of leader.keys()) {
    const head = first(clip);
    const link = links.get(head) ?? reading.id('lnk');
    links.set(head, link);
    clip.linkId = link;
  }
}
