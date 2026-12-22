/** Empty places on the timeline, for example those of a template that was saved without its media. */
import { allClips, clipEnd, findClip, isEmptyPlace, sourceSpan, type Clip, type Sequence, type Track } from '@cutroom/core';
import { plural } from '../lib/format';
import { toast } from '../state/app';
import { getProject, getSequence, run, runTogether, select } from '../state/project';

/** One that something is being made for is taken. */
const isFree = (clip: Clip): boolean => isEmptyPlace(clip) && !clip.pendingJobId;

export const placeAt = (track: Track, frame: number): Clip | undefined => track.clips.find((c) => c.start <= frame && clipEnd(c) > frame && isFree(c));

/**
 * The empty places in the order they are filled: this one, those after it, then those before it. Places with one name want the same shot,
 * which was cut into pieces, so they belong together.
 */
export function shotsFrom(seq: Sequence, place: Clip): Clip[][] {
  const { kind } = findClip(seq, place.id)!.track;
  const free = allClips(seq).filter(({ clip, track }) => clip.id === place.id || (track.kind === kind && !track.locked && isFree(clip))).map(({ clip }) => clip).sort((a, b) => a.start - b.start);
  const names = [...new Set(free.map((clip) => clip.name))];
  const first = names.indexOf(place.name);
  return [...names.slice(first), ...names.slice(0, first)].map((name) => free.filter((clip) => clip.name === name));
}

/** Puts files into empty places, one shot after the other, starting with this one. */
export function fillPlaces(place: Clip, assetIds: readonly string[], from = 0): void {
  const seq = getSequence();
  const { assets } = getProject();
  const sound = findClip(seq, place.id)!.track.kind === 'audio';
  const files = assetIds.map((id) => assets[id]!).filter((asset) => (asset.kind === 'audio') === sound);
  const shots = shotsFrom(seq, place).slice(0, files.length);
  const notes = new Set<string>();
  const done = runTogether(shots.length > 1 ? `Fill ${shots.length} places` : `Fill "${place.name}"`, (options) => shots.forEach((pieces, i) => {
    const file = files[i]!;
    let at = from;
    for (const piece of pieces) {
      const span = sourceSpan(piece, seq.fps);
      // Each piece goes on where the one before it stopped, and starts over when the file is used up.
      if (at + span > file.duration) at = from;
      for (const note of run('replace_media', { clipIds: [piece.id], assetId: file.id, from: at }, options).notes) notes.add(note);
      at += span;
    }
  }));
  if (!done) return;
  select([place.id]);
  for (const note of notes) toast(note);
  const left = files.length - shots.length;
  if (left > 0) toast(`${plural(left, 'file')} found no empty place.`, { detail: 'You find them in the media library.' });
}
