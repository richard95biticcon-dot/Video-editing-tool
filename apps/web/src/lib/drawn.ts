/** What pictures of timelines are drawn from, so that one can be kept until something on it changes. */
import type { Project, Sequence } from '@cutroom/core';

type Tracks = Sequence['tracks'];

/** The tracks of a timeline, then those of the timelines in it, such as scenes. Each is the same object until something on it changes. */
export function drawnFrom({ sequences }: Pick<Project, 'sequences'>, tracks: Tracks): Tracks[] {
  const all = new Set([tracks]);
  // What is added on the way is gone through as well.
  for (const some of all) for (const track of some) for (const clip of track.clips) {
    const inner = sequences[clip.sequenceId ?? ''];
    if (inner) all.add(inner.tracks);
  }
  return [...all];
}

/** By tracks, because a timeline also changes when somebody types the text that goes with it. */
export function keptPictures<T>(): { get: (from: Tracks[]) => T | undefined; set: (from: Tracks[], picture: T) => void } {
  const kept = new WeakMap<Tracks, { from: Tracks[]; picture: T }>();
  return {
    get(from) {
      const last = from[0] && kept.get(from[0]);
      return last?.from.every((tracks, i) => tracks === from[i]) ? last.picture : undefined;
    },
    set: (from, picture) => void (from[0] && kept.set(from[0], { from, picture })),
  };
}
