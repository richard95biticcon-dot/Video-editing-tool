/** Places a transition can sit: where two clips touch, and the open ends of a clip. */
import { clipEnd, findClip, type Clip, type Sequence, type Track, type Transition } from '@cutroom/core';
import type { Focus } from '../../../state/project';

export interface Cut {
  /** The clip that carries the transition. */
  clipId: string;
  where: 'start' | 'end';
  /** Frame on the timeline. */
  at: number;
  track: Track;
  before: Clip | null;
  after: Clip | null;
}

export const transitionOf = ({ where, before, after }: Cut): Transition | undefined => (where === 'start' ? after?.transitionIn : before?.transitionOut);
export const joined = (cut: Cut): boolean => cut.before !== null && cut.after !== null;
export const sameCut = (a: Cut, b: Cut): boolean => a.clipId === b.clipId && a.where === b.where;

/** Captions follow the words and locked tracks stay as they are. */
export const picturesOf = (seq: Sequence): Track[] => seq.tracks.filter((t) => t.kind === 'video' && t.role !== 'captions' && !t.locked);

/** One end of a clip. When the next clip starts right there the cut belongs to that one. */
export function edgeOf(track: Track, index: number, where: 'start' | 'end'): Cut {
  const clip = track.clips[index]!;
  const next = track.clips[index + 1];
  if (where === 'end') return next?.start === clipEnd(clip) ? edgeOf(track, index + 1, 'start') : { clipId: clip.id, where, at: clipEnd(clip), track, before: clip, after: null };
  const previous = track.clips[index - 1];
  return { clipId: clip.id, where, at: clip.start, track, before: previous && clipEnd(previous) === clip.start ? previous : null, after: clip };
}

/** Every place on a track, from left to right. */
export const placesOf = (track: Track): Cut[] => track.clips.flatMap((_, i) => {
  const end = edgeOf(track, i, 'end');
  return end.where === 'end' ? [edgeOf(track, i, 'start'), end] : [edgeOf(track, i, 'start')];
});

export const cutsOf = (track: Track): Cut[] => placesOf(track).filter(joined);

/** Frames by which a playhead may miss a cut and still stand on it. */
const ON_IT = 1;

/**
 * The cut a person means: the selected one, else the nearer end of the selected clip, else the cut closest to the playhead.
 * `since` is where the playhead was when that was selected. Whoever has put it onto another cut since then means that one.
 */
export function currentCut(seq: Sequence, focus: Focus, selection: string[], frame: number, since = frame): Cut | null {
  const nearest = (cuts: Cut[]): Cut | null => cuts.reduce<Cut | null>((best, cut) => (!best || Math.abs(cut.at - frame) < Math.abs(best.at - frame) ? cut : best), null);
  const under = (cuts: Cut[]): Cut | null => nearest(cuts.filter((cut) => Math.abs(cut.at - frame) <= ON_IT));
  const tracks = picturesOf(seq);
  const moved = (track: Track, own: Cut[]): Cut | null => (frame === since || under(own) ? null : (under(cutsOf(track)) ?? under(tracks.flatMap(cutsOf))));
  if (focus?.type === 'transition') {
    const found = findClip(seq, focus.clipId);
    if (found && tracks.includes(found.track)) {
      const own = edgeOf(found.track, found.index, focus.where);
      return moved(found.track, [own]) ?? own;
    }
  }
  const chosen = selection.map((id) => findClip(seq, id)).find((found) => found && tracks.includes(found.track));
  if (!chosen) return nearest(tracks.flatMap(cutsOf));
  const ends = [edgeOf(chosen.track, chosen.index, 'start'), edgeOf(chosen.track, chosen.index, 'end')];
  // A real cut is what people mean, even at the first clip of a video where the playhead rests on the open start.
  return moved(chosen.track, ends) ?? nearest(ends.some(joined) ? ends.filter(joined) : ends);
}

/** The cuts between several selected clips, or where each of them begins when they do not touch. */
export function selectedCuts(seq: Sequence, selection: string[]): Cut[] {
  const tracks = picturesOf(seq);
  const starts = tracks.flatMap((track) => track.clips.flatMap((clip, i) => (selection.includes(clip.id) ? [edgeOf(track, i, 'start')] : [])));
  const between = starts.filter((cut) => cut.before && selection.includes(cut.before.id));
  return between.length ? between : starts;
}
