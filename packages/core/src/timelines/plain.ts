/**
 * A timeline in the words that every editing program knows: cuts, places, sizes, turns, levels, speeds, titles. Whatever else moves or sounds here is said in
 * those words where they are enough, and named where they are not. Everything that is written for another program begins with this.
 */
import { busOf, gainOf, isTreated } from '../buses';
import { DEFAULT_TEXT_STYLE, defaultClipAudio, makeClip, makeSequence, makeTrack } from '../defaults';
import { sampleKeyframes } from '../ease';
import { makeLayer, visibleTracks } from '../evaluate';
import { clipSize, layerBox, refScale, type Size } from '../layout';
import { evenedAt } from '../levels';
import { motionPreset } from '../motion';
import { isGraded } from '../shelf';
import { talks } from '../sounds';
import { framesToSeconds } from '../time';
import { clipEnd, consumed, fitExtras, handles, heardTracks, positionOfSourceTime, roundOf, sequenceDuration, sourceSpan, sourceTimeAt, splitClip, transitionWindows, trimHead, trimTail, type TransitionWindow } from '../timeline';
import { makeTransition, transitionDef } from '../transitions';
import { SILENCE_DB, type Asset, type Clip, type Keyframe, type Marker, type Project, type Sequence, type TextContent, type Track, type Transition } from '../types';
import { clone } from '../util';

export interface Written {
  text: string;
  /** What the format cannot hold or this program did not write, each as a part of one sentence, so that nobody is surprised in the other one. */
  lost: string[];
}
/** Where a file lies, as an address. */
export type PathOf = (asset: Asset) => string;

/** The settings that other programs can move as well, and how far each may be from where it is here before anybody sees or hears it. */
export const MOVABLE: readonly (readonly [path: string, close: number, read: (clip: Clip) => number])[] = [
  ['transform.x', 0.0005, (c) => c.transform.x], ['transform.y', 0.0005, (c) => c.transform.y], ['transform.rotation', 0.05, (c) => c.transform.rotation],
  ['transform.scale', 0.001, (c) => c.transform.scale], ['transform.scaleX', 0.001, (c) => c.transform.scaleX], ['transform.scaleY', 0.001, (c) => c.transform.scaleY],
  ['crop.left', 0.0005, (c) => c.crop.left], ['crop.top', 0.0005, (c) => c.crop.top], ['crop.right', 0.0005, (c) => c.crop.right], ['crop.bottom', 0.0005, (c) => c.crop.bottom],
  ['opacity', 0.005, (c) => c.opacity], ['audio.volume', 0.2, (c) => c.audio.volume], ['audio.pan', 0.01, (c) => c.audio.pan],
];
const MOVING = new Set([...MOVABLE.map(([path]) => path), 'text.style.size']);
/** So many frames are looked at in one go. What goes up and down all the time would take too long otherwise. */
const STRETCH = 2000;

/** Places in a row of values, one for each frame, between which straight lines come as near to it as `close`. */
export function corners(values: readonly number[], close: number): number[] {
  const last = values.length - 1;
  const out = [0];
  const open: [from: number, to: number][] = [];
  for (let at = Math.floor(Math.max(0, last - 1) / STRETCH) * STRETCH; at >= 0; at -= STRETCH) if (last > at) open.push([at, Math.min(last, at + STRETCH)]);
  for (let part = open.pop(); part; part = open.pop()) {
    const [from, to] = part;
    const rise = (values[to]! - values[from]!) / (to - from);
    let [most, at] = [close, 0];
    for (let i = from + 1; i < to; i++) {
      const off = Math.abs(values[i]! - values[from]! - rise * (i - from));
      if (off > most) [most, at] = [off, i];
    }
    if (at) open.push([at, to], [from, at]);
    else out.push(to);
  }
  return out;
}

const ACCENT = /\*(?=\S)([^*]*[^*\s])\*/;
/** The words of a title without the stars around those that stand out, in the letters it is set in. */
export function wordsOf({ text, style }: TextContent): string {
  const words = text.replace(new RegExp(ACCENT, 'g'), '$1');
  return style.uppercase ? words.toUpperCase() : words;
}

/** About as large as a title is drawn. Only the browser knows it exactly, and here it only tells where the middle of one is that is held by another point. */
function roughSize({ text, width, style }: TextContent, canvas: Size): Size {
  const size = style.size * refScale(canvas);
  const [room, lines] = [width * canvas.width, text.split('\n').map((line) => line.length * size * 0.55)];
  return { width: Math.min(room, Math.max(...lines)), height: lines.reduce((sum, line) => sum + Math.max(1, Math.ceil(line / room)), 0) * size * style.lineHeight };
}

/** What a clip that goes round is elsewhere: one clip for each round. */
function rounds({ loop: _loop, ...clip }: Clip, asset: Asset | undefined, blend: number | undefined, fps: number): Clip[] {
  const loop = asset && roundOf(asset, { loop: blend });
  if (!loop) return [clip];
  const whole = { ...clip };
  const [first, last] = [clip.sourceIn, clip.sourceIn + sourceSpan(clip, fps)].map((at) => at / loop.round) as [number, number];
  const seams = Array.from({ length: Math.max(0, Math.ceil(last) - Math.floor(first) - 1) }, (_, i) => Math.round(positionOfSourceTime(whole, (Math.floor(first) + 1 + i) * loop.round, fps)));
  const track = makeTrack('audio', { clips: [clip] });
  for (const seam of seams.sort((a, b) => a - b)) splitClip(track, track.clips.at(-1)!, seam, fps, () => `${clip.id}-${track.clips.length + 1}`);
  for (const piece of track.clips) {
    // Where a frame begins, not its middle.
    const shows = (frame: number): number => sourceTimeAt(whole, frame - whole.start - 0.5, fps);
    const round = Math.floor(shows((piece.start + clipEnd(piece)) / 2) / loop.round);
    piece.sourceIn = Math.max(0, Math.min(shows(piece.start), shows(clipEnd(piece))) - round * loop.round);
  }
  return track.clips;
}

/**
 * Which second of its file a clip shows at some of its frames, between which it plays evenly. `from` and `to` can lie outside of it, but nothing shows more
 * than the `whole` file.
 */
export function moments(clip: Clip, from: number, to: number, fps: number, whole = Infinity): { at: number; shows: number }[] {
  const end = clip.sourceIn + sourceSpan(clip, fps);
  const shows = Array.from({ length: to - from + 1 }, (_, i) => Math.min(whole, Math.max(0, clip.reversed ? end - consumed(clip, from + i, fps) : clip.sourceIn + consumed(clip, from + i, fps))));
  let points = [0, to - from];
  // A clip with more speeds than these is a curve that nobody could work with by hand.
  for (let close = 0.25 / fps; close < 60; close *= 1.5) if ((points = corners(shows, close)).length <= 13) break;
  return points.map((i) => ({ at: from + i, shows: shows[i]! }));
}

/** The points of a row that matter between two frames, with its values at both of them. */
export function within(keys: readonly Keyframe[], from: number, to: number): Keyframe[] {
  const at = (t: number): Keyframe => ({ t, v: sampleKeyframes([...keys], t, 0), ease: 'linear' });
  return from >= to ? [at(from)] : [at(from), ...keys.filter(({ t }) => t > from && t < to), at(to)];
}

const OVERLAPPING = 'transitions that lie over each other (the later one is shorter there, or a plain cut)';
const TOO_SHORT = 'transitions that need more of a file than there is (they are shorter there, moved a little, or a plain cut)';
const LEFT_OUT: Partial<Record<Clip['kind'], string>> = { caption: 'captions (export the .srt as well)', card: 'graphics', shape: 'shapes', adjustment: 'adjustment layers' };

/** Whether the sound blends along with a transition. */
export const blendsSound = (type: string): boolean => !transitionDef(type)?.cutsSound;

export class Plain {
  /** What stays behind, each as a part of one sentence. */
  readonly lost = new Set<string>();
  private readonly made = new Map<string, Sequence>();
  private readonly used = new Set<string>();

  constructor(readonly project: Project) {}

  /** The file a clip shows, or the timeline. */
  asset = (clip: Pick<Clip, 'assetId'>): Asset | undefined => this.project.assets[clip.assetId ?? ''];
  inner = (clip: Pick<Clip, 'sequenceId'>): Sequence | undefined => {
    const seq = this.project.sequences[clip.sequenceId ?? ''];
    return seq && this.sequence(seq);
  };

  hasSound = (clip: Clip): boolean => !clip.audio.muted && (!!clip.sequenceId || !!this.asset(clip)?.hasAudio);

  /** Seconds of what a clip shows, unless it lasts as long as one likes. */
  secondsOf(clip: Clip): number | undefined {
    const inner = this.project.sequences[clip.sequenceId ?? ''];
    const asset = this.asset(clip);
    return inner ? framesToSeconds(sequenceDuration(inner), inner.fps) : asset && asset.kind !== 'image' && asset.duration ? asset.duration : undefined;
  }

  /** Frames before and after a clip that its file still has. */
  private spare(clip: Clip, fps: number): { head: number; tail: number } {
    const duration = this.secondsOf(clip);
    return duration === undefined ? { head: Infinity, tail: Infinity } : handles({ ...clip, kind: 'video' }, { kind: 'video', duration }, fps);
  }

  private readonly blends = new WeakMap<Track, TransitionWindow[]>();
  /** The transitions of a track that is finished. */
  windows(track: Track): TransitionWindow[] {
    const known = this.blends.get(track) ?? transitionWindows(track);
    this.blends.set(track, known);
    return known;
  }

  /** How many frames of a clip are seen or heard below the transitions beside it, before its first frame and after its last. */
  reach(track: Track, clip: Clip): { head: number; tail: number } {
    const [into, out] = [this.windows(track).find((w) => w.to === clip), this.windows(track).find((w) => w.from === clip)];
    return { head: into ? clip.start - into.start : 0, tail: out ? out.end - clipEnd(clip) : 0 };
  }

  /** The outermost timeline, which also has a colour behind it. */
  whole(seq: Sequence): Sequence {
    const plain = this.sequence(seq);
    const { bleep } = this.project;
    if (bleep?.on && bleep.words.some((w) => this.used.has(w.assetId))) this.lost.add('bleeps (the words can be heard there)');
    const length = sequenceDuration(plain);
    if (/^(#0{3,8}|black)$/i.test(seq.background) || !length) return plain;
    const behind = makeClip('solid', { id: 'background', name: 'Background', start: 0, duration: length, fill: seq.background });
    return { ...plain, tracks: [makeTrack('video', { id: 'behind', name: 'Background', clips: [behind] }), ...plain.tracks] };
  }

  private sequence(seq: Sequence): Sequence {
    const known = this.made.get(seq.id);
    if (known) return known;
    const { assets } = this.project;
    const [seen, heard] = [new Set(visibleTracks(seq)), new Set(heardTracks(seq, assets))];
    const plain = makeSequence({ id: seq.id, name: seq.name, width: seq.width, height: seq.height, fps: seq.fps, inPoint: seq.inPoint, outPoint: seq.outPoint, createdAt: 0, tracks: [], markers: seq.markers.map(named) });
    // A timeline that lies in itself comes back here and finds it empty.
    this.made.set(seq.id, plain);
    for (const track of seq.tracks) {
      const bus = busOf(seq, track, assets);
      const gain = seq.masterVolume <= SILENCE_DB ? -Infinity : gainOf(seq, track, assets) + seq.masterVolume;
      if (isTreated(bus) && track.clips.length) this.lost.add('what is done to the sound of groups');
      const windows = transitionWindows(track).filter((w) => w.from?.enabled !== false && w.to?.enabled !== false);
      const clips = track.clips.flatMap((clip) => {
        const [into, out] = [windows.find((w) => w.to === clip), windows.find((w) => w.from === clip)];
        const made = this.clip(clip, track, seq, { head: into ? into.end - into.start : 0, tail: out ? out.end - out.start : 0 }, gain, track.pan + bus.pan);
        if (!made) return [];
        // Everywhere else they go from one to the other at the same pace. That the usual ones are a little slower at both ends is hard to see, but not what somebody chose.
        const even = ({ transition, start, end }: TransitionWindow): Transition => ({ ...transition, ease: 'linear', duration: end - start });
        if ([into, out].some((w) => w && w.transition.ease !== 'inOut' && w.transition.ease !== 'linear')) this.lost.add('how some transitions run (evenly there)');
        if (into) made.transitionIn = even(into);
        if (out && !out.to) made.transitionOut = even(out);
        const pieces = rounds(made, this.asset(clip), clip.loop, seq.fps);
        if (pieces.length > 1 && clip.loop !== undefined) this.lost.add('sounds that go round (each round is a clip there, without the blend between them)');
        return pieces;
      });
      if (!clips.length) continue;
      const sounds = heard.has(track) && gain > -Infinity;
      if (sounds && track.duck.enabled && track.duck.amount > 0 && [...heard].some((t) => t !== track && t.clips.some((c) => talks(t, this.asset(c))))) this.lost.add('music that makes way for voices (it stays as loud there)');
      const next = makeTrack(track.kind, { id: track.id, name: track.name, ...(track.role ? { role: track.role } : {}), clips, hidden: track.kind === 'video' && !seen.has(track), muted: !sounds, locked: track.locked, duck: { ...track.duck, enabled: false } });
      this.settle(next, seq.fps);
      plain.tracks.push(next);
    }
    return plain;
  }

  /**
   * Lays every transition between two clips evenly over their cut and inside of what their files have, because nobody else holds a picture that is over.
   * Both clips are seen below a transition, so the picture stays the same when the cut moves to its middle.
   */
  private settle(track: Track, fps: number): void {
    let busy = 0;
    for (const { from, to, transition, start, end } of transitionWindows(track)) {
      if (!from || !to) {
        const [clip, which] = to ? [to, 'transitionIn'] as const : [from!, 'transitionOut'] as const;
        const length = end - Math.max(start, busy);
        if (length < transition.duration) this.lost.add(busy > start ? OVERLAPPING : TOO_SHORT);
        if (length < 1) delete clip[which];
        else clip[which] = { ...transition, duration: length };
        busy = Math.max(busy, end);
        continue;
      }
      const cut = to.start;
      const [first, last] = [Math.max(busy, from.start, cut - this.spare(to, fps).head), Math.min(clipEnd(to), cut + this.spare(from, fps).tail)];
      const room = Math.min(end - start, last - first);
      const at = Math.min(last - room, Math.max(first, start));
      if (room < transition.duration || at !== start) this.lost.add(busy > start ? OVERLAPPING : TOO_SHORT);
      if (room < 2) {
        delete to.transitionIn;
        continue;
      }
      const middle = at + Math.floor(room / 2);
      const length = Math.min(room, 2 * (middle - from.start), 2 * (clipEnd(to) - middle));
      trimTail(from, middle - cut, fps);
      trimHead(to, middle - cut, fps);
      to.transitionIn = { ...transition, duration: length, align: 'center' };
      busy = at + room;
    }
  }

  /**
   * The sound of a track as clips of a sound track. Where two pictures blend their sounds do as well, and where a picture comes out of nothing its sound
   * fades in. `counts` picks some of the clips; the others are not there for those beside them. `apart` is for programs in which sounds cannot blend into
   * each other: there they lie over each other for that time, and each has a fade.
   */
  sounds(track: Track, fps: number, { counts = () => true, apart = false }: { counts?: (clip: Clip) => boolean; apart?: boolean } = {}): Track {
    const heard = new Set(track.clips.filter((clip) => this.hasSound(clip) && counts(clip)));
    const windows = this.windows(track).filter((w) => !w.from || !w.to || blendsSound(w.transition.type));
    const clips = [...heard].map((clip) => {
      const { transitionIn: _in, transitionOut: _out, ...sound } = clone(clip);
      const made: Clip = { ...sound, kind: 'audio' };
      const [into, out] = [windows.find((w) => w.to === clip), windows.find((w) => w.from === clip)];
      const [joins, goesOn] = [!apart && !!into?.from && heard.has(into.from), !apart && !!out?.to && heard.has(out.to)];
      const { fadeIn, fadeOut } = clip.audio;
      if (into && !joins) trimHead(made, into.start - clip.start, fps);
      if (out && !goesOn) trimTail(made, out.end - clipEnd(clip), fps);
      const quiet = out && !goesOn ? Math.max(fadeOut, out.end - out.start) : fadeOut;
      // What fades in for as long as it lasts still ends quietly.
      Object.assign(made.audio, { fadeIn: Math.min(into && !joins ? Math.max(fadeIn, into.end - into.start) : fadeIn, Math.max(made.duration - quiet, Math.ceil(made.duration / 2))), fadeOut: quiet });
      if (into && joins) made.transitionIn = makeTransition('dissolve', into.end - into.start, { align: 'center', ...(into.transition.same ? { same: into.transition.same } : {}) });
      fitExtras(made);
      return made;
    });
    return makeTrack('audio', { id: track.id, name: track.name, ...(track.role ? { role: track.role } : {}), clips, muted: track.muted, locked: track.locked });
  }

  private clip(clip: Clip, track: Track, seq: Sequence, around: { head: number; tail: number }, gain: number, pan: number): Clip | null {
    const [asset, inner] = [this.asset(clip), this.project.sequences[clip.sequenceId ?? '']];
    const { kind } = clip;
    const missing = kind === 'sequence' ? !inner : (kind === 'video' || kind === 'image' || kind === 'audio') && !asset;
    // A small moving graphic is a timeline of shapes and letters.
    const left = missing ? (clip.pendingJobId ? 'clips that are still being made' : 'empty clips') : inner?.scene ? 'graphics' : LEFT_OUT[kind];
    if (left) {
      this.lost.add(left);
      return null;
    }
    if (inner) this.sequence(inner);
    if (asset) this.used.add(asset.id);
    if (kind !== 'audio') this.look(clip);
    if (kind === 'audio' || kind === 'sequence' || asset?.hasAudio) this.sound(clip);

    const natural = kind === 'text' ? roughSize(clip.text!, seq) : (inner ?? (asset?.width ? asset : null));
    const size = clipSize(clip, natural, seq);
    // Pulled out of shape: as large as it has to be to fill the frame, and then stretched.
    const [wide, high] = clip.fit === 'stretch' && natural ? [seq.width / natural.width, seq.height / natural.height] : [1, 1];
    const letters = clip.text?.style.size ?? 1;
    const level = (db: number): number => {
      if (db <= SILENCE_DB || gain === -Infinity) return SILENCE_DB;
      if (db + gain > 12.05) this.lost.add('levels above +12 dB (+12 dB there)');
      return Math.max(SILENCE_DB, Math.min(12, db + gain));
    };
    /** The clip as it is at one of its frames, held by its middle. */
    const at = (frame: number): Clip => {
      const { clip: now, motion } = makeLayer(clip, track, clip.start + frame, seq.fps);
      const box = layerBox({ clip: now, motion }, size, seq);
      const { transform: t, audio, text } = now;
      return {
        ...now, opacity: Math.min(1, Math.max(0, now.opacity * motion.opacity)),
        transform: { ...t, x: box.cx / seq.width - 0.5, y: box.cy / seq.height - 0.5, rotation: box.rotation, anchorX: 0.5, anchorY: 0.5, scale: t.scale * motion.scale * ((text?.style.size ?? 1) / letters), scaleX: (t.scaleX * wide) / Math.max(wide, high), scaleY: (t.scaleY * high) / Math.max(wide, high) },
        audio: { ...audio, volume: level(audio.volume + evenedAt(this.project.assets, clip, sourceTimeAt(clip, frame - 0.5, seq.fps))), pan: Math.min(1, Math.max(-1, audio.pan + pan)) },
      };
    };
    const { motionIn, motionOut, motionLoop, keyframes } = clip;
    const moves = !!(motionIn ?? motionOut ?? motionLoop ?? clip.audio.even) || Object.entries(keyframes).some(([path, keys]) => keys.length && MOVING.has(path));
    const first = at(0);
    const { sourceIn, speed, reversed, ramp, preservePitch, fill, enabled, name, start, duration, linkId, crop, blend, opacity, transform } = first;
    const { volume, pan: balance, channels, muted, fadeIn, fadeOut } = first.audio;
    return makeClip(kind, {
      id: clip.id, name, start, duration, enabled, sourceIn, speed, reversed, preservePitch, fit: clip.fit === 'stretch' ? 'cover' : clip.fit, transform, crop, opacity, blend,
      ...(asset ? { assetId: asset.id } : {}), ...(inner ? { sequenceId: inner.id } : {}), ...(ramp?.length ? { ramp: clone(ramp) } : {}), ...(fill ? { fill } : {}), ...(linkId ? { linkId } : {}),
      ...(clip.text ? { text: { text: clip.text.text, width: clip.text.width, style: clone(clip.text.style) } } : {}),
      // Nobody hears a picture that stands still.
      audio: { ...defaultClipAudio(), volume, pan: balance, channels, fadeIn, fadeOut, muted: muted || (speed === 0 && !ramp?.length) },
      keyframes: moves ? rowsOf(at, -around.head, duration + around.tail) : {},
    });
  }

  /** Names what the picture of a clip loses. */
  private look(clip: Clip): void {
    const lose = (when: unknown, what: string): void => void (when && this.lost.add(what));
    if (clip.text) {
      const { text, style: { stroke: edge, shadow: below, box, fillTo, tracking, lineHeight } } = clip.text;
      lose(edge.width || below.enabled || box.mode !== 'none' || fillTo || Math.abs(tracking) > 40 || Math.abs(lineHeight - DEFAULT_TEXT_STYLE.lineHeight) > 0.25 || ACCENT.test(text), 'outlines, shadows, boxes and highlighted words of titles');
    }
    const { radius, stroke, shadow, mask, key, color, effects, backdrop } = clip;
    lose(effects.some((e) => e.enabled) || (color.enabled && isGraded(color)), 'effects, looks and colour corrections');
    lose(mask.shape !== 'none' || clip.inside || key.enabled, 'masks and green screens');
    lose(clip.surface, 'clips that lie on something in the picture (they fill the frame there)');
    lose(clip.kind !== 'text' && (radius || stroke.width || shadow.enabled), 'round corners, borders and shadows of clips');
    lose(backdrop.type !== 'none', 'what fills the frame behind a smaller clip');
    lose(clip.steady?.enabled && clip.steady.assetId === clip.assetId, 'steadied shots (they shake there)');
    lose([clip.motionIn, clip.motionOut, clip.motionLoop].some((m) => ['blur', 'wipe', 'chars', 'words', 'drawn'].some((part) => part in (motionPreset(m?.id ?? '')?.at(0.5, 1) ?? {}))), 'movements that write, wipe or blur (the clip is simply there)');
  }

  private sound({ audio, kind }: Clip): void {
    const { eqLow, eqMid, eqHigh, highpass, compress, deEss, deHum, deReverb, deNoise } = audio;
    if (kind !== 'audio' && audio.muted) return;
    if ([eqLow, eqMid, eqHigh, highpass, compress, deEss, deHum, deReverb, deNoise].some(Boolean)) this.lost.add('repairs and tone of sounds');
    if (audio.channels === 'mono') this.lost.add('sounds mixed to mono');
  }
}

/** Keyframes with straight lines between them, for everything that moves within these frames. */
function rowsOf(at: (frame: number) => Clip, from: number, to: number): Record<string, Keyframe[]> {
  const rows = MOVABLE.map((): number[] => []);
  for (let frame = from; frame < to; frame++) {
    const clip = at(frame);
    MOVABLE.forEach(([, , read], i) => rows[i]!.push(read(clip)));
  }
  return Object.fromEntries(MOVABLE.flatMap(([path, close], row) => {
    const values = rows[row]!;
    if (values.every((v) => Math.abs(v - values[0]!) <= close)) return [];
    return [[path, corners(values, close).map((i): Keyframe => ({ t: from + i, v: values[i]!, ease: 'linear' }))]];
  }));
}

/** A marker with the words that people read on it. */
function named({ feedback, ...marker }: Marker): Marker {
  return { ...marker, name: feedback ? [feedback.by, feedback.text].filter(Boolean).join(': ') : marker.name || marker.kind };
}

/** Whether a transition is the same everywhere: a dissolve, or one through black or white. Of all others another program shows the nearest that it has. */
export const isUsual = ({ type, params }: Transition): boolean => type === 'dissolve' || (type === 'dip' && /^#(000000|ffffff)$/i.test(String(params.color)));

const TRANSITION_NAMES: Readonly<Record<string, string>> = {
  dissolve: 'Cross Dissolve', blur: 'Blur', smooth: 'Smooth Cut', luma: 'Gradient Wipe', wipe: 'Edge Wipe', iris: 'Iris', clock: 'Clock Wipe', doors: 'Barn Doors', push: 'Push', slide: 'Slide', zoom: 'Cross Zoom', spin: 'Spin', whip: 'Whip', flash: 'Flash', glitch: 'Glitch', burn: 'Light Burn', pixel: 'Pixelate',
};
/** What a transition is called in most programs. */
export function nameOf({ type, params }: Transition): string {
  if (type !== 'dip') return TRANSITION_NAMES[type] ?? TRANSITION_NAMES.dissolve!;
  const color = String(params.color).toLowerCase();
  return `Dip to ${color === '#000000' ? 'Black' : color === '#ffffff' ? 'White' : 'Color'}`;
}
