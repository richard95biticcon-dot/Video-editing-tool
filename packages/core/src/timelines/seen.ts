/** For tests: what is seen and heard at a frame, in a way that two timelines can be compared which hold the same in different clips. */
import { gainOf, busOf } from '../buses';
import { evaluateScene, nestedFrame, type Layer } from '../evaluate';
import { clipSize, layerBox, refScale } from '../layout';
import { evenedAt } from '../levels';
import { exactFps, framesToSeconds } from '../time';
import { clipEnd, heardTracks, momentIn, roundOf, sequenceDuration, sourceTimeAt, transitionWindows } from '../timeline';
import { sampleKeyframes } from '../ease';
import { SILENCE_DB, type Asset, type Clip, type Project, type Sequence } from '../types';
import { blendsSound, wordsOf } from './plain';

export interface Seen {
  what: string;
  /** Seconds in the file, and how far they move on from one frame to the next. */
  time: number;
  pace: number;
  /** After so many seconds it begins again. */
  round: number;
  x: number;
  y: number;
  width: number;
  height: number;
  turn: number;
  opacity: number;
  crop: string;
  blend: string;
  /** Which transition it is in, on which side of it, how far that is, and how many frames it takes. */
  via: string;
  through: number;
  over: number;
  inside?: Seen[];
}

export interface Heard {
  what: string;
  time: number;
  pace: number;
  round: number;
  level: number;
  pan: number;
  channels: string;
}

const paceOf = (clip: Clip, t: number, fps: number): number => Math.abs(sourceTimeAt(clip, t + 1, fps) - sourceTimeAt(clip, t, fps));
/** What goes round is back at its beginning after each round. */
const moment = (asset: Asset | undefined, time: number, clip: Clip): number => (asset ? momentIn(asset, time, clip) : time);

export function seenAt(project: Project, seq: Sequence, frame: number): Seen[] {
  const one = (layer: Layer, via = '', through = 0, over = 1): Seen => {
    const { clip, sourceTime } = layer;
    const [asset, inner] = [project.assets[clip.assetId ?? ''], project.sequences[clip.sequenceId ?? '']];
    const box = layerBox(layer, clipSize(clip, clip.text ? { width: 0, height: clip.text.style.size * refScale(seq) } : inner ?? (asset?.width ? asset : null), seq), seq);
    const round = (value: number): number => Math.round(value * 10) / 10 + 0;
    return {
      what: clip.text ? `"${wordsOf(clip.text)}" ${clip.text.style.fill}` : clip.fill && !clip.assetId ? `colour ${clip.fill.toLowerCase()}` : inner ? 'timeline' : clip.assetId ?? clip.kind,
      time: asset?.kind === 'video' || inner ? moment(asset, sourceTime, clip) : 0, pace: asset?.kind === 'video' || inner ? paceOf(clip, layer.frame, seq.fps) : 0, round: asset ? (roundOf(asset, clip)?.round ?? 0) : 0, x: round(box.cx), y: round(box.cy), width: round(box.width * (clip.transform.flipX ? -1 : 1)), height: round(box.height * (clip.transform.flipY ? -1 : 1)), turn: round(box.rotation),
      opacity: Math.round(Math.min(1, clip.opacity * layer.motion.opacity) * 100) / 100, crop: Object.values(clip.crop).map((side) => Math.round(side * 200) / 200).join(' '), blend: clip.blend, via, through, over, ...(inner ? { inside: seenAt(project, inner, nestedFrame(layer, inner)) } : {}),
    };
  };
  return evaluateScene(seq, frame).items.flatMap((item) => {
    if (item.type === 'layer') return [one(item.layer)];
    const { type, params, duration } = item.transition;
    return [item.from, item.to].flatMap((layer, i) => (layer ? [one(layer, `${type}${params.color ?? ''} ${i ? 'coming' : 'leaving'}`, item.progress, duration)] : []));
  }).filter((seen) => seen.opacity > 0);
}

export function heardAt(project: Project, seq: Sequence, frame: number, louder = 0, side = 0): Heard[] {
  const out: Heard[] = [];
  const part = (at: number): number => 20 * Math.log10(Math.max(1e-6, Math.sin((Math.min(1, Math.max(0, at)) * Math.PI) / 2)));
  for (const track of heardTracks(seq, project.assets)) {
    const windows = transitionWindows(track).filter((w) => w.from?.enabled !== false && w.to?.enabled !== false && (!w.from || !w.to || blendsSound(w.transition.type)));
    const level = gainOf(seq, track, project.assets) + (seq.masterVolume <= SILENCE_DB ? -Infinity : seq.masterVolume) + louder;
    for (const clip of track.clips) {
      const [into, out_] = [windows.find((w) => w.to === clip), windows.find((w) => w.from === clip)];
      const [start, end] = [into?.start ?? clip.start, out_?.end ?? clipEnd(clip)];
      const [asset, inner] = [project.assets[clip.assetId ?? ''], project.sequences[clip.sequenceId ?? '']];
      const frozen = !clip.ramp?.length && !clip.speed;
      if (frame < start || frame >= end || !clip.enabled || clip.audio.muted || frozen || !(inner || asset?.hasAudio)) continue;
      const [t, { audio, keyframes }] = [frame - clip.start, clip];
      // In the middle of the frame, as with the fades.
      const value = (path: string, fallback: number): number => sampleKeyframes(keyframes[path], t + 0.5, fallback);
      const volume = value('audio.volume', audio.volume) + evenedAt(project.assets, clip, sourceTimeAt(clip, t, seq.fps));
      const db = level + (volume <= SILENCE_DB ? -Infinity : volume) + (into ? part((frame + 0.5 - into.start) / (into.end - into.start)) : 0) + (out_ ? part((out_.end - frame - 0.5) / (out_.end - out_.start)) : 0)
        + (audio.fadeIn ? part((t + 0.5) / audio.fadeIn) : 0) + (audio.fadeOut ? part((clip.duration - t - 0.5) / audio.fadeOut) : 0);
      const pan = value('audio.pan', audio.pan) + track.pan + busOf(seq, track, project.assets).pan + side;
      const time = sourceTimeAt(clip, t, seq.fps);
      if (inner) out.push(...heardAt(project, inner, Math.floor(time * exactFps(inner.fps) + 1e-6), db, pan));
      else if (db > -45 && (time < asset!.duration - 0.001 || roundOf(asset!, clip))) out.push({ what: asset!.id, time: moment(asset, time, clip), pace: paceOf(clip, t, seq.fps), round: roundOf(asset!, clip)?.round ?? 0, level: Math.round(db * 10) / 10 + 0, pan: Math.round(Math.min(1, Math.max(-1, pan)) * 100) / 100 + 0, channels: audio.channels });
    }
  }
  return out.sort((a, b) => a.what.localeCompare(b.what) || a.time - b.time);
}

/** Of some sounds the one that is most like this one. Two of one file can come from nearly the same moment of it. */
function likeness(one: Heard, among: readonly Heard[]): Heard | undefined {
  const far = (other: Heard): number => Math.abs(other.time - one.time) * 10 + Math.abs(other.level - one.level) + Math.abs(other.pan - one.pan) * 10;
  return among.filter(({ what, time }) => what === one.what && Math.abs(time - one.time) < 0.5 + 4 * one.pace).sort((a, b) => far(a) - far(b))[0];
}
/** So loud is what is not there. */
const SILENT = -99;

export interface Leeway {
  /** Frames of the timeline, in which a faster clip gets further. */
  time?: number;
  /** So many frames may anything come too early or too late, and transitions be longer or shorter. */
  frames?: number;
  pixels?: number;
  level?: number;
  /** Things that are not compared. */
  except?: (keyof Seen | keyof Heard)[];
}

/** Where two timelines are not the same, frame by frame. */
export function differences([was, before]: readonly [Project, Sequence], [is, after]: readonly [Project, Sequence], { time = 1.05, frames = 0, pixels = 2, level = 1, except = [] }: Leeway = {}, step = 1): string[] {
  const near: Record<string, number> = { pace: Infinity, round: Infinity, over: Infinity, x: pixels, y: pixels, width: pixels, height: pixels, turn: 0.2, opacity: 0.015 };
  const same = (a: unknown, b: unknown, by = 0): boolean => (typeof a === 'number' && typeof b === 'number' ? Math.abs(a - b) <= by : a === b);
  const sameTime = (one: Seen | Heard, other: Seen | Heard): boolean => {
    const [off, round] = [Math.abs(one.time - other.time), Math.max(one.round, other.round)];
    return Math.min(off, Math.abs(off - round)) <= time * Math.max(one.pace, 1 / exactFps(before.fps)) + 1e-6;
  };
  const pictures = (a: readonly Seen[], b: readonly Seen[], where: string): string[] => {
    if (a.length !== b.length) return [`${where}: ${JSON.stringify(a)} became ${JSON.stringify(b)}`];
    return a.flatMap((one, i) => (Object.keys(one) as (keyof Seen)[]).flatMap((key) => {
      const [value, other] = [one[key], b[i]![key]];
      if (except.includes(key)) return [];
      if (key === 'inside') return pictures(one.inside!, b[i]!.inside ?? [], `${where} inside`);
      const fits = key === 'time' ? sameTime(one, b[i]!) : same(value, other, key === 'through' ? 0.005 + (frames * 1.05) / one.over : near[key]);
      return fits ? [] : [`${where}: ${key} of ${one.what} was ${String(value)} and is ${String(other)}`];
    }));
  };
  /** With `around`, what is heard a little earlier and later, a sound is right when it is as loud as it is somewhere between those. */
  const sounds = (a: readonly Heard[], b: readonly Heard[], around: readonly Heard[][], where: string): string[] => {
    const left = [...b];
    const inside = (value: number, values: readonly number[], by: number): boolean => value >= Math.min(...values) - by && value <= Math.max(...values) + by;
    const wrong = a.flatMap((one) => {
      const other = likeness(one, left);
      if (other) left.splice(left.indexOf(other), 1);
      const beside = around.map((there) => likeness(one, there));
      const right = inside(other?.level ?? SILENT, [one.level, ...beside.map((s) => s?.level ?? SILENT)], level)
        && (!other || (sameTime(one, other) && inside(other.pan, [one.pan, ...beside.map((s) => s?.pan ?? one.pan)], 0.021) && (except.includes('channels') || one.channels === other.channels)));
      return right ? [] : [`${where}: ${JSON.stringify(one)} became ${JSON.stringify(other)}`];
    });
    return [...wrong, ...left.filter((extra) => !around.some((there) => (likeness(extra, there)?.level ?? SILENT) > extra.level - level)).map((extra) => `${where}: there is also ${JSON.stringify(extra)}`)];
  };
  const length = Math.max(sequenceDuration(before), sequenceDuration(after));
  return Array.from({ length: Math.ceil(length / step) }, (_, i) => i * step).flatMap((frame) => {
    const at = `${frame} (${Math.round(framesToSeconds(frame, before.fps) * 100) / 100} s)`;
    const [shown, beside] = [seenAt(is, after, frame), frames ? [frame - frames, frame + frames].filter((f) => f >= 0) : []];
    const seen = pictures(seenAt(was, before, frame), shown, `seen at ${at}`);
    const late = seen.length > 0 && beside.some((f) => !pictures(seenAt(was, before, f), shown, '').length);
    return [...(late ? [] : seen), ...sounds(heardAt(was, before, frame), heardAt(is, after, frame), beside.map((f) => heardAt(was, before, f)), `heard at ${at}`)];
  });
}

/** Only for reading failures: what lies where. */
export const outline = (seq: Sequence): string[] => seq.tracks.flatMap((t) => t.clips.map((c: Clip) => `${t.name || t.kind}: ${c.kind} "${c.name}" ${c.start}-${clipEnd(c)}`));
