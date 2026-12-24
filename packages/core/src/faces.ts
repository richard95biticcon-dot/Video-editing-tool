/** Which parts of a video were searched for faces. Long recordings are only searched where somebody needs it. All times are seconds of the file. */
import { SLIP } from './glimpses';
import { sourceSpan } from './timeline';
import { mergeRanges, subtractRanges, type Range } from './transcripts';
import type { Asset, Clip, ClipCandidate, FaceTrack, Project } from './types';

/** What a clip shows of its file. */
export const clipSource = (clip: Clip, fps: number): Range => ({ start: clip.sourceIn, end: clip.sourceIn + sourceSpan(clip, fps) });

/** A stretch with some seconds before and after it, but nothing of another shot that would only flash up there. */
export const withRoom = ({ start, end }: Range, before: number, after: number, scenes: readonly number[]): Range => ({
  start: scenes.findLast((at) => at > start - before && at <= start + SLIP) ?? start - before,
  end: scenes.find((at) => at >= end - SLIP && at < end + after) ?? end + after,
});

/**
 * What a clip made from this moment shows of the recording: the teaser first, then the moment, each with a little room around the words. `scenes`
 * are the seconds at which the camera changes.
 */
export const momentRanges = ({ start, end, opening }: Pick<ClipCandidate, 'start' | 'end' | 'opening'>, scenes: readonly number[] = []): Range[] =>
  [...(opening ? [withRoom(opening, 0.04, 0.1, scenes)] : []), withRoom({ start, end }, 0.06, 0.18, scenes)];

/** As many as can be made into clips at once. */
export const MOST_CLIPS = 40;

/** The moments to make clips of: those that are named. Otherwise the ones that somebody has kept, or every suggestion where none was kept. */
export function momentsToMake({ clip: { candidates } }: Pick<Project, 'clip'>, named?: readonly string[]): readonly string[] {
  const open = (status: ClipCandidate['status']) => candidates.filter((c) => c.status === status).map((c) => c.id);
  const kept = open('kept');
  return named ?? (kept.length ? kept : open('suggested')).slice(0, MOST_CLIPS);
}

/** The parts of these ranges nobody has looked at yet. With `mouths`, a look that did not watch the mouth of somebody who is alone does not count. */
export function unseen({ kind, duration, faces }: Pick<Asset, 'kind' | 'duration' | 'faces'>, needed: readonly Range[], mouths = false): Range[] {
  const wanted = mergeRanges(needed.map(({ start, end }) => ({ start: Math.max(0, start), end: Math.min(duration, end) })));
  if (!faces) return wanted;
  const seen = mouths ? (faces.mouths ?? []) : faces.ranges;
  if (kind === 'image' || !seen) return [];
  return subtractRanges(wanted, seen).filter((r) => r.end - r.start > faces.interval);
}

export const facesKnown = (asset: Asset, needed: readonly Range[]): boolean => asset.faces !== undefined && !unseen(asset, needed).length;

/** Puts what was found now together with what is known already. */
export function addFaces(known: FaceTrack | undefined, found: FaceTrack, duration: number): FaceTrack {
  const { interval, ranges } = found;
  if (!ranges) return found;
  const before = known?.interval === interval ? known : undefined;
  if (before && !before.ranges && !found.mouths) return before;
  const all = mergeRanges([...(before ? (before.ranges ?? [{ start: 0, end: duration }]) : []), ...ranges]);
  const mouths = mergeRanges([...(before?.mouths ?? []), ...(found.mouths ?? [])]);
  const looked = (at: number) => ranges.some((r) => at >= r.start - interval && at <= r.end + interval);
  const samples = Array.from({ length: Math.max(before?.samples.length ?? 0, found.samples.length) }, (_, i) =>
    (looked(i * interval) && found.samples[i]?.length ? found.samples[i] : before?.samples[i]) ?? []);
  const everything = all.length === 1 && all[0]!.start <= interval && all[0]!.end >= duration - interval;
  return { interval, samples, ...(everything ? {} : { ranges: all }), ...(mouths.length ? { mouths } : {}) };
}

/** What is known about a part of a file, for one that holds only this part. */
export function facesIn({ interval, samples, ranges, mouths }: FaceTrack, { start, end }: Range): FaceTrack {
  const first = Math.round(start / interval);
  const inside = (parts: readonly Range[] | undefined) => parts?.flatMap((r) => (r.end > start && r.start < end ? [{ start: Math.max(start, r.start) - start, end: Math.min(end, r.end) - start }] : []));
  const [seen, watched] = [inside(ranges), inside(mouths)];
  return { interval, samples: samples.slice(first, first + Math.ceil((end - start) / interval) + 1), ...(seen && { ranges: seen }), ...(watched && { mouths: watched }) };
}
