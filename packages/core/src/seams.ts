/** Captions on the line where two pictures meet: two people above each other, or a camera above its screen. */
import { captionPreset } from './captions';
import type { Size } from './layout';
import { seamOf } from './pieces';
import { captionHeight, keepSafe, safeArea, targetPlatforms } from './safe';
import { exactFps } from './time';
import { clipEnd } from './timeline';
import type { CaptionStyle, Clip, Project, Sequence, Track } from './types';

type Media = Pick<Project, 'assets'>;

export interface Seam {
  /** Frames from and to which two pictures meet there. */
  start: number;
  end: number;
  /** Counted like the position of a clip. */
  line: number;
}

/** The lines on which two pictures meet, one above the other. */
export function seams({ assets }: Media, seq: Sequence, canvas: Size): Seam[] {
  const main = seq.tracks.find((t) => t.role === 'main' && t.clips.length) ?? seq.tracks.find((t) => t.kind === 'video');
  return (main?.clips ?? []).flatMap((clip) => {
    const asset = assets[clip.assetId ?? ''];
    const line = asset?.width && asset.height ? seamOf(clip, asset, canvas) : null;
    return line === null ? [] : [{ start: clip.start, end: clip.start + clip.duration, line }];
  });
}

export const near = (a: number, b: number): boolean => Math.abs(a - b) < 0.012;

/** Where captions stand that begin at a line. */
export const under = (line: number, style: CaptionStyle, canvas: Size): number => Math.round((line + captionHeight(style, canvas) / 2) * 1000) / 1000;

/** Where the captions of this style stand when nothing else is in the way, clear of the app's own buttons. */
export const usualPlace = (project: Project, seq: Sequence, style: CaptionStyle): number =>
  Math.round(keepSafe(captionPreset(style.preset).y, captionHeight(style, seq), safeArea(seq, targetPlatforms(project))) * 1000) / 1000;

export const captionsOf = (seq: Sequence): Track | undefined => seq.tracks.find((t) => t.captionStyle && t.clips.some((c) => c.caption));

/** The line that is there for most of a clip. */
export const lineAt = (lines: readonly Seam[], { start, duration }: Clip): number | undefined =>
  lines.find((l) => Math.min(l.end, start + duration) - Math.max(l.start, start) > duration / 2)?.line;

/** Ends captions that are only held until the next one where one picture becomes two, or two become one: there they would stand on a face. */
function endWithPicture(track: Track, lines: readonly Seam[], fps: number): void {
  const edges = lines.flatMap((l) => [l.start, l.end]);
  const changes = edges.filter((edge) => edges.indexOf(edge) === edges.lastIndexOf(edge));
  for (const clip of track.clips) {
    const last = clip.caption?.words.at(-1);
    const change = last && changes.find((at) => at > clip.start && at < clipEnd(clip));
    if (change && last.end * exactFps(fps) <= change - clip.start + 1) clip.duration = change - clip.start;
  }
}

/**
 * Puts captions on the line for as long as two pictures are shown: anywhere else they would cover a face. Where all of them stand on
 * one line, the place they share is moved, unless somebody has `chosen` it.
 */
export function seatCaptions(project: Media, seq: Sequence, chosen = false): void {
  const track = captionsOf(seq);
  const lines = seams(project, seq, seq);
  if (!track || !lines.length) return;
  endWithPicture(track, lines, seq.fps);
  const shared = track.captionStyle!;
  const spots = track.clips.flatMap((clip) => (clip.caption ? [{ style: clip.caption.style, line: lineAt(lines, clip) }] : []));
  const first = spots[0]!.line;
  if (first !== undefined && spots.every(({ line }) => line !== undefined && near(line, first))) {
    if (chosen) return;
    shared.y = under(first, shared, seq);
    for (const { style } of spots) delete style.y;
  } else for (const { style, line } of spots) if (line !== undefined) style.y = under(line, { ...shared, ...style }, seq);
}

/** Takes captions off the lines they were put on, back to where the others are. */
export function freeCaptions(project: Project, seq: Sequence): void {
  const track = captionsOf(seq);
  const lines = seams(project, seq, seq);
  if (!track || !lines.length) return;
  const shared = track.captionStyle!;
  const seated = (style: CaptionStyle, line: number | undefined) => line !== undefined && near(style.y, under(line, style, seq));
  for (const clip of track.clips) if (clip.caption?.style.y !== undefined && seated({ ...shared, ...clip.caption.style }, lineAt(lines, clip))) delete clip.caption.style.y;
  if (seated(shared, lines[0]!.line)) shared.y = usualPlace(project, seq, shared);
}
