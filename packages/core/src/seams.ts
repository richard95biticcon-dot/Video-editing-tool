/** The line where two pictures meet: two people above each other, or a camera above its screen. */
import type { Size } from './layout';
import { seamOf } from './pieces';
import { captionHeight } from './safe';
import { lineAcross, linkedPictures } from './splitScreen';
import { exactFps } from './time';
import { clipEnd } from './timeline';
import type { CaptionStyle, Clip, Project, Sequence, Track } from './types';

type Media = Pick<Project, 'assets' | 'sequences'>;

export interface Seam {
  /** Frames from and to which two pictures meet there. */
  start: number;
  end: number;
  /** Counted like the position of a clip. */
  line: number;
}

/** The lines on which two pictures meet, one above the other. */
export function seams(project: Media, seq: Sequence, canvas: Size): Seam[] {
  const main = seq.tracks.find((t) => t.role === 'main' && t.clips.length) ?? seq.tracks.find((t) => t.kind === 'video');
  const shared = new Map(linkedPictures(seq).filter((places) => places.some((at) => at.clip.assetId !== places[0]!.clip.assetId)).flatMap((places) => places.map((at) => [at.clip.id, places] as const)));
  return (main?.clips ?? []).flatMap((clip) => {
    const [asset, places] = [project.assets[clip.assetId ?? ''], shared.get(clip.id)];
    const line = places ? lineAcross(project, places, canvas) : asset?.width && asset.height ? seamOf(clip, asset, canvas) : null;
    return line === null ? [] : [{ start: clip.start, end: clip.start + clip.duration, line }];
  });
}

export const near = (a: number, b: number): boolean => Math.abs(a - b) < 0.012;

/** Where captions stand that begin at a line. */
export const under = (line: number, style: CaptionStyle, canvas: Size): number => Math.round((line + captionHeight(style, canvas) / 2) * 1000) / 1000;

export const captionsOf = (seq: Sequence): Track | undefined => seq.tracks.find((t) => t.captionStyle && t.clips.some((c) => c.caption));

/** The line that is there for most of a clip. */
export const lineAt = (lines: readonly Seam[], { start, duration }: Pick<Clip, 'start' | 'duration'>): number | undefined =>
  lines.find((l) => Math.min(l.end, start + duration) - Math.max(l.start, start) > duration / 2)?.line;

/** Ends captions that are only held until the next one where one picture becomes two, or two become one: there they would stand on a face. */
export function endWithPicture(track: Track, lines: readonly Seam[], fps: number): void {
  const edges = lines.flatMap((l) => [l.start, l.end]);
  const changes = edges.filter((edge) => edges.indexOf(edge) === edges.lastIndexOf(edge));
  for (const clip of track.clips) {
    const last = clip.caption?.words.at(-1);
    const change = last && changes.find((at) => at > clip.start && at < clipEnd(clip));
    if (change && last.end * exactFps(fps) <= change - clip.start + 1) clip.duration = change - clip.start;
  }
}
