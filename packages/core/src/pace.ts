/**
 * How often the picture of a video changes, and whether it does so on the beat: of a finished film, whose cuts were found in it, and of a
 * timeline, so that the two can be compared.
 */
import { overlap } from './boxes';
import { makeLayer, visibleTracks } from './evaluate';
import { clipSize, croppedBox, layerBox, type Box, type Size } from './layout';
import { exactFps } from './time';
import { clipAt, clipEnd, positionOfSourceTime, sequenceDuration, sourceSpan } from './timeline';
import type { Clip, ClipKind, Project, Sequence, Track } from './types';

type Files = Pick<Project, 'assets' | 'sequences'>;

/** What can fill a frame. */
const PICTURES: ReadonlySet<ClipKind> = new Set(['video', 'image', 'sequence', 'solid']);

/** What somebody sees at a frame: the highest clip that fills at least half of it. */
export interface Seen {
  clip: Clip;
  track: Track;
  box: Box;
  /** Which of the shots of its own file it is. */
  shot: number;
}

/** Seconds of its source at which the picture changes inside a clip. */
function cutsWithin(files: Files, { assetId, sequenceId }: Clip, depth: number): readonly number[] {
  const nested = files.sequences[sequenceId ?? ''];
  return nested && depth < 4 ? shotCuts(files, nested, depth + 1).map((frame) => frame / exactFps(nested.fps)) : (files.assets[assetId ?? '']?.scenes ?? []);
}

export function seenAt(files: Files, seq: Sequence, frame: number, depth = 0): Seen | null {
  const whole: Box = { cx: seq.width / 2, cy: seq.height / 2, width: seq.width, height: seq.height, rotation: 0 };
  for (const track of visibleTracks(seq).reverse()) {
    const clip = clipAt(track, frame);
    if (!clip?.enabled || !PICTURES.has(clip.kind) || clip.blend !== 'normal' || clip.opacity < 0.5) continue;
    const layer = makeLayer(clip, track, frame, seq.fps);
    const source = files.sequences[clip.sequenceId ?? ''] ?? files.assets[clip.assetId ?? ''];
    const box = croppedBox(layerBox(layer, clipSize(layer.clip, source ? { width: source.width, height: source.height } : null, seq), seq), layer.clip.crop);
    const share = Math.min(1, Math.abs(box.width * box.height) / (whole.width * whole.height)) * overlap(box, whole);
    if (share >= 0.5) return { clip, track, box, shot: cutsWithin(files, clip, depth).filter((at) => at <= layer.sourceTime).length };
  }
  return null;
}

/** Whether two of them show the same thing from equally far away. A jump in time alone looks like a hiccup and not like another shot, and no cut finder takes it for one. */
export function sameShot(a: Seen, b: Seen, { width, height }: Size): boolean {
  if (a.clip.kind !== b.clip.kind || a.clip.assetId !== b.clip.assetId || a.clip.sequenceId !== b.clip.sequenceId || a.clip.fill !== b.clip.fill || a.shot !== b.shot) return false;
  const closer = Math.log(a.box.width / b.box.width);
  // Mirrored, the width is below 0, and the logarithm of what is left is no number.
  return Math.abs(closer) < 0.06 && Math.abs(a.box.cx - b.box.cx) < 0.06 * width && Math.abs(a.box.cy - b.box.cy) < 0.06 * height && Math.abs(a.box.rotation - b.box.rotation) < 4;
}

/** The frames of a timeline at which somebody who watches it sees another shot. */
export function shotCuts(files: Files, seq: Sequence, depth = 0): number[] {
  const end = sequenceDuration(seq);
  const edges = visibleTracks(seq).flatMap((track) => track.clips.filter((c) => c.enabled && PICTURES.has(c.kind)).flatMap((clip) => {
    const inside = cutsWithin(files, clip, depth).filter((at) => at > clip.sourceIn && at < clip.sourceIn + sourceSpan(clip, seq.fps));
    return [clip.start, clipEnd(clip), ...inside.map((at) => Math.round(positionOfSourceTime(clip, at, seq.fps)))];
  }));
  return [...new Set(edges)].filter((at) => at > 0 && at < end).sort((a, b) => a - b).filter((at) => {
    const [before, after] = [seenAt(files, seq, at - 1, depth), seenAt(files, seq, at, depth)];
    return before && after ? !sameShot(before, after, seq) : before !== after;
  });
}

export interface Pace {
  shots: number;
  perMinute: number;
  /** Seconds that half of the shots are shorter than. */
  usual: number;
}

/** From cuts and a length in seconds. */
export function paceOf(cuts: readonly number[], seconds: number): Pace {
  const edges = [0, ...cuts, seconds];
  const lengths = edges.slice(1).map((end, i) => end - edges[i]!).sort((a, b) => a - b);
  const middle = (lengths.length - 1) / 2;
  return { shots: lengths.length, perMinute: seconds ? (60 * lengths.length) / seconds : 0, usual: (lengths[Math.floor(middle)]! + lengths[Math.ceil(middle)]!) / 2 };
}

/** Seconds from a beat at which a cut still looks as if it were on it: about two frames. */
const ON_BEAT = 0.07;

export interface OnBeat {
  /** Cuts that are on a beat, of all there are. */
  on: number;
  of: number;
  /** They keep to every beat, to every second or to every fourth. Null when they do not care about the music. */
  every: 1 | 2 | 4 | null;
}

/** Whether a film is cut to its music, from its cuts and beats in seconds. Null when there are too few of them to tell. */
export function rhythmOf(cuts: readonly number[], beats: readonly number[]): OnBeat | null {
  if (cuts.length < 3 || beats.length < 4) return null;
  const nearest = cuts.map((cut) => beats.reduce((best, beat, i) => (Math.abs(beat - cut) < Math.abs(beats[best]! - cut) ? i : best), 0));
  const on = nearest.filter((beat, i) => Math.abs(beats[beat]! - cuts[i]!) <= ON_BEAT);
  // To fast music, a good part of all cuts is on a beat without anybody wanting it.
  const chance = (2 * ON_BEAT * (beats.length - 1)) / (beats.at(-1)! - beats[0]!);
  const meant = on.length >= Math.max(0.6, Math.min(0.9, 1.7 * chance)) * cuts.length;
  const steps = on.slice(1).map((beat, i) => beat - on[i]!);
  const every = ([4, 2] as const).find((n) => steps.filter((step) => step % n === 0).length >= 0.8 * steps.length) ?? 1;
  return { on: on.length, of: cuts.length, every: meant ? every : null };
}
