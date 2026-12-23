/** Putting one timeline of the project inside another. */
import { exactFps, makeClip, makeSequence, makeTrack, sequenceDuration, type Project, type Sequence } from '@cutroom/core';

/** Whether a sequence contains another one, at any depth. A sequence contains itself. */
export function holds(sequences: Project['sequences'], id: string, wanted: string, seen: ReadonlySet<string> = new Set()): boolean {
  if (id === wanted) return true;
  if (seen.has(id)) return false;
  return (sequences[id]?.tracks ?? []).some((t) => t.clips.some((c) => c.sequenceId && holds(sequences, c.sequenceId, wanted, new Set([...seen, id]))));
}

/** The sequences that can go into the open one. Small moving graphics lie in one already, and their clip can be copied. */
export const nestable = ({ sequences, activeSequenceId }: Pick<Project, 'sequences' | 'activeSequenceId'>): Sequence[] => Object.values(sequences).filter((s) => !s.scene && sequenceDuration(s) > 0 && !holds(sequences, s.id, activeSequenceId));

/** What has to be pasted so that a sequence lies in the open one as a single clip. The track keeps the id of the one it should land on. */
export function asClip(inner: Sequence, open: Sequence, trackId = 'nested'): Sequence {
  const duration = Math.max(1, Math.round((sequenceDuration(inner) / exactFps(inner.fps)) * exactFps(open.fps)));
  const clip = makeClip('sequence', { id: 'nested', name: inner.name, sequenceId: inner.id, start: 0, duration });
  return makeSequence({ id: 'nested', width: open.width, height: open.height, fps: open.fps, tracks: [makeTrack('video', { id: trackId, role: 'broll', clips: [clip] })] });
}
