/** Cuts a few frames beside a change of camera. What is left between the two only flashes up, such as somebody else's face for a single frame. */
import type { Transcripts } from './commands/define';
import { visibleTracks } from './evaluate';
import { exactFps } from './time';
import { clipEnd, positionOfSourceTime, sourceSpan } from './timeline';
import { clipsHeard, type Range } from './transcripts';
import type { Clip, ClipKind, Project, Sequence, Track } from './types';

/** Seconds a picture has to stay for people to take it in. */
export const GLIMPSE = 0.5;
/** The times of words are not more exact than this. */
export const SLIP = 0.04;

const PICTURES: ReadonlySet<ClipKind> = new Set(['video', 'image', 'sequence']);

const isPicture = ({ kind }: Clip): boolean => PICTURES.has(kind);

/** The frames with which another picture begins: where clips begin and end, and where the camera changes in a recording. In order. */
export function shotStarts(project: Pick<Project, 'assets'>, seq: Sequence, counts: (clip: Clip, track: Track) => boolean = isPicture): number[] {
  const starts = visibleTracks(seq).flatMap((track) => track.clips.filter((c) => c.enabled && counts(c, track)).flatMap((clip) => {
    const inside = (project.assets[clip.assetId ?? '']?.scenes ?? []).filter((at) => at > clip.sourceIn && at < clip.sourceIn + sourceSpan(clip, seq.fps));
    // A frame shows the middle of the time it stands for.
    return [clip.start, clipEnd(clip), ...inside.map((at) => Math.ceil(positionOfSourceTime(clip, at, seq.fps) - 0.5))];
  }));
  return [...new Set(starts)].sort((a, b) => a - b);
}

/**
 * Moves the ends of what is about to be cut out on to the change of picture right beside them, unless something is heard in between. Timeline
 * seconds. With `reactions`, laughs are cut out too and hold nothing back. A picture that is seen for `enough` seconds stays.
 */
export function withoutGlimpses(project: Pick<Project, 'assets'>, seq: Sequence, transcripts: Transcripts, ranges: readonly Range[], reactions = false, enough = GLIMPSE): Range[] {
  const rate = exactFps(seq.fps);
  const starts = shotStarts(project, seq).map((frame) => frame / rate);
  const heard = clipsHeard(project, seq, transcripts).flatMap(({ speech, loud }) => [...speech, ...(reactions ? [] : loud)]);
  const canGo = (from: number, to: number) => to - from < enough && !heard.some((h) => h.end > from + SLIP && h.start < to - SLIP);
  return ranges.map(({ start, end }) => {
    const before = starts.findLast((at) => at <= start) ?? -Infinity;
    const after = starts.find((at) => at >= end) ?? Infinity;
    return { start: canGo(before, start) ? before : start, end: canGo(end, after) ? after : end };
  });
}
