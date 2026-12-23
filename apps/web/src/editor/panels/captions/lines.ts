/** Finding the captions of a sequence. */
import type { Sequence, Track } from '@cutroom/core';

export const captionTrack = (seq: Sequence): Track | undefined => {
  const tracks = seq.tracks.filter((t) => t.role === 'captions');
  return tracks.find((t) => t.clips.length) ?? tracks[0];
};
