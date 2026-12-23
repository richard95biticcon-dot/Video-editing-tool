/**
 * The studios show the open timeline, so that the editor and the copilot work on the same one. When none of theirs is open, they open one by
 * themselves. Whoever leaves without having chosen or changed anything there finds the timeline from before in the editor.
 */
import { useEffect } from 'react';
import { run, useProjectStore } from '../state/project';

/** `last` is the newest edit when it began: with another one, there was work. */
let visit: { from: string; to: string; last: number | undefined } | null = null;

const newest = (): number | undefined => useProjectStore.getState().history.past.at(-1)?.id;

export function beginVisit(to: string): void {
  const { project } = useProjectStore.getState();
  const from = project?.sequences[project.activeSequenceId];
  if (!from) return;
  // Nobody misses the empty timeline of a new project.
  visit = from.tracks.some((t) => t.clips.length) ? { from: from.id, to, last: newest() } : null;
  run('activate_sequence', { sequenceId: to });
}

export function endVisit(): void {
  const { project } = useProjectStore.getState();
  const [was, last] = [visit, newest()];
  visit = null;
  if (was && project?.sequences[was.from] && project.activeSequenceId === was.to && last === was.last) run('activate_sequence', { sequenceId: was.from });
}

/** Opens the timeline that a person has picked in a studio. It stays open when they leave. */
export function openTimeline(sequenceId: string): void {
  visit = null;
  if (useProjectStore.getState().project?.activeSequenceId !== sequenceId) run('activate_sequence', { sequenceId });
}

/** For the step of a studio that shows the open timeline: `sequenceId` is what to show when none of its own is open. */
export function useVisit(sequenceId: string | undefined): void {
  useEffect(() => {
    if (sequenceId) beginVisit(sequenceId);
  }, [sequenceId]);
  useEffect(() => endVisit, []);
}
