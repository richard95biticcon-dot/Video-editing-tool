/** Says so when a new timeline has taken the shape of its first shot. Many videos made here are upright, however they were filmed. */
import { aspectOf } from '@cutroom/core';
import { toast } from '../state/app';
import { run, useProjectStore } from '../state/project';

/** Watches until the returned function is called. */
export function watchFirstShot(): () => void {
  return useProjectStore.subscribe(({ project }, { project: before }) => {
    if (!project || project === before || project.id !== before?.id) return;
    const was = before.sequences[project.activeSequenceId];
    const seq = project.sequences[project.activeSequenceId]!;
    // Somebody who chooses the shape in the settings changes no track.
    if (!was?.asShot || seq.asShot || seq.tracks === was.tracks) return;
    const [then, now] = [aspectOf(was.width, was.height), aspectOf(seq.width, seq.height)];
    if (then === now) return;
    toast(`The video is ${now} now, like its first shot.`, {
      detail: `${seq.width} × ${seq.height}, ${seq.fps} frames per second.`,
      action: { label: `Keep it ${then}`, run: () => void run('set_sequence', { sequenceId: seq.id, aspect: then }) },
    });
  });
}
