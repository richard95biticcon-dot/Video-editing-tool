/** The way between a file and the timeline: which moment a frame shows, where a moment is used, and the place a four-point edit fills. */
import { allClips, clipEnd, exactFps, frameOfSourceTime, mainTrack, positionOfSourceTime, sourceTimeAt, type Clip, type Sequence, type Track } from '@cutroom/core';

/** The clip a person sees or hears at a frame and that comes from a file or another sequence: the selected one, else the topmost picture, else a sound. */
export function shownAt(seq: Sequence, frame: number, selection: readonly string[]): Clip | null {
  const here = allClips(seq).filter(({ clip }) => (clip.assetId || clip.sequenceId) && clip.start <= frame && clipEnd(clip) > frame);
  const chosen = here.find(({ clip }) => selection.includes(clip.id));
  const seen = here.filter(({ clip, track }) => clip.enabled && !track.hidden && track.kind === 'video' && !clip.front);
  return (chosen ?? seen.at(-1) ?? here[0])?.clip ?? null;
}

/** Seconds in the file at a frame of the timeline. */
export const momentAt = (clip: Clip, frame: number, fps: number): number => sourceTimeAt(clip, frame - clip.start, fps);

/** Where the timeline shows a moment of a file, as near to the playhead as possible. Without a time, as for a picture, any part of the clip will do. */
export function nearestUse(seq: Sequence, assetId: string, seconds: number | null, playhead: number): { clip: Clip; frame: number } | null {
  let best: { clip: Clip; frame: number } | null = null;
  // Picture and sound of one shot are equally near. The picture is what a person looks for.
  const clips = allClips(seq).filter(({ clip }) => clip.assetId === assetId).sort((a, b) => Number(a.track.kind === 'audio') - Number(b.track.kind === 'audio'));
  for (const { clip } of clips) {
    if (seconds !== null && frameOfSourceTime(clip, seconds, seq.fps) === null) continue;
    const at = seconds === null ? playhead : Math.floor(positionOfSourceTime(clip, seconds, seq.fps) + 1e-6);
    const frame = Math.max(clip.start, Math.min(clipEnd(clip) - 1, at));
    if (!best || Math.abs(frame - playhead) < Math.abs(best.frame - playhead)) best = { clip, frame };
  }
  return best;
}

/** A stretch of the timeline that a file can be fitted into. */
export interface Slot {
  start: number;
  end: number;
  /** Undefined lets the edit pick a track that suits the file. */
  trackId?: string;
  what: 'range' | 'gap' | 'clip';
}

const slotIn = (track: Track, start: number, end: number, what: Slot['what']): Slot => ({ start, end, trackId: track.id, what });

/** The hole in a track at a frame. After its last clip a track is open, which is no hole. */
export function gapAt(track: Track, frame: number): Slot | null {
  const after = track.clips.find((c) => c.start > frame);
  const before = track.clips.findLast((c) => c.start <= frame);
  if (!after || (before && clipEnd(before) > frame)) return null;
  return slotIn(track, before ? clipEnd(before) : 0, after.start, 'gap');
}

/** What a file fills that is let go over a track: the marked range when that is where the pointer is, else the clip or the hole there. */
export function slotOn({ inPoint, outPoint }: Pick<Sequence, 'inPoint' | 'outPoint'>, track: Track, frame: number): Slot | null {
  if (inPoint !== null && outPoint !== null && frame >= inPoint && frame < outPoint) return slotIn(track, inPoint, outPoint, 'range');
  const clip = track.clips.find((c) => c.start <= frame && clipEnd(c) > frame);
  return clip ? slotIn(track, clip.start, clipEnd(clip), 'clip') : gapAt(track, frame);
}

/** The track that receives new clips of a kind: the one marked for it, else the main track for pictures. */
export const receiving = (seq: Sequence, kind: Track['kind']): Track | undefined => seq.tracks.find((t) => t.kind === kind && t.target && !t.locked) ?? (kind === 'video' ? mainTrack(seq) : undefined);

/** What a four-point edit fills: the marked range, else the hole at the playhead, else the one selected clip. */
export function slotFor(seq: Sequence, kind: Track['kind'], playhead: number, selection: readonly string[]): Slot | null {
  const { inPoint, outPoint } = seq;
  if (inPoint !== null && outPoint !== null && outPoint > inPoint) return { start: inPoint, end: outPoint, what: 'range' };
  const track = receiving(seq, kind);
  const gap = track && gapAt(track, playhead);
  if (gap) return gap;
  const chosen = allClips(seq).filter(({ clip, track: t }) => selection.includes(clip.id) && t.kind === kind && t.role !== 'captions');
  return chosen.length === 1 ? slotIn(chosen[0]!.track, chosen[0]!.clip.start, clipEnd(chosen[0]!.clip), 'clip') : null;
}

const PLACES: Record<Slot['what'], string> = { range: 'the marked range', gap: 'the gap', clip: 'the clip' };

/** "the gap of 2.40 s, at 1.25x speed". `seconds` is the length of the footage, null for a picture. */
export function fitWords(slot: Slot, seconds: number | null, fps: number): string {
  const length = (slot.end - slot.start) / exactFps(fps);
  const speed = seconds === null ? 1 : seconds / length;
  return `${PLACES[slot.what]} of ${length.toFixed(length < 10 ? 2 : 1)} s${seconds === null ? '' : Math.abs(speed - 1) < 0.005 ? ', at its own speed' : `, at ${speed.toFixed(2)}x speed`}`;
}
