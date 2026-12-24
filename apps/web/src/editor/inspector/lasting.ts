/** How long the selected clips are there, as one number that somebody can type over. */
import { clipEnd, type Clip, type Project } from '@cutroom/core';
import type { Edit } from '../../state/project';
import { oneOfEach } from '../pairs';

/** Frames. Ends that are this close were meant to be at the same time. */
const TOGETHER = 2;

/** They all end at one time, such as the words, the logo and the colour of a closing card. */
export const endTogether = (clips: readonly Clip[]): boolean => clips.length > 1 && clips.every((c) => Math.abs(clipEnd(c) - clipEnd(clips[0]!)) <= TOGETHER);

const longestOf = (clips: readonly Clip[]): Clip => clips.reduce((longest, c) => (c.duration > longest.duration ? c : longest));

/** Frames: that of the longest when they end together, otherwise what all of them have in common, or null. */
export function lengthOf(clips: readonly Clip[]): number | null {
  const longest = longestOf(clips).duration;
  return endTogether(clips) || clips.every((c) => c.duration === longest) ? longest : null;
}

/** Clips that end together go on doing so. Others each get this length, and what lies in a row stays without gaps. */
export function lengthEdits(project: Project, clips: readonly Clip[], seconds: number, ripple: boolean): Edit[] {
  const trim = (clip: Clip, along: boolean, others: readonly Clip[] = []): Edit =>
    ({ name: 'trim_clip', input: { clipId: clip.id, lasts: seconds, ripple: along ? 'all' : 'none', ...(others.length ? { with: others.map((c) => c.id) } : {}) } });
  if (clips.length < 2 || endTogether(clips)) {
    const longest = longestOf(clips);
    return [trim(longest, ripple, clips.filter((c) => c !== longest))];
  }
  return oneOfEach(project, clips).map((clip) => trim(clip, true));
}
