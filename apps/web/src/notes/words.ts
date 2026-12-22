/** What is said about notes: who wrote them, when they apply, and what became of those that came back. */
import { clockTime, exactFps, remarksOf, sameCut, type Feedback, type Footprint, type Marker, type Project, type Sequence, type Taken, type Verdict } from '@cutroom/core';
import { clock, plural } from '../lib/format';

export const writerOf = ({ by, ai }: Pick<Feedback, 'by' | 'ai'>): string => by || (ai ? 'Copilot' : 'You');

/** "Ana, Ben and Cleo" */
export function named(names: string[]): string {
  const all = [...new Set(names)];
  return all.length < 2 ? (all[0] ?? '') : `${all.slice(0, -1).join(', ')} and ${all.at(-1)}`;
}

/** Seconds, with "to" for a stretch. */
export function placeOf({ at, duration }: Pick<Marker, 'at' | 'duration'>, fps: number): string {
  const rate = exactFps(fps);
  return duration ? `${clock(at / rate)} to ${clock((at + duration) / rate)}` : clock(at / rate);
}

/** Whether a note is about what can be seen at this frame. A single moment counts for a second, or nobody would see it while the video plays. */
export const isAt = ({ at, duration }: Pick<Marker, 'at' | 'duration'>, frame: number, fps: number): boolean => frame >= at && frame < at + Math.max(duration, Math.round(exactFps(fps)));

/** What a note is about, with the playhead moved to this frame: from its moment to there, or only one moment again. Null when that changes nothing. */
export function reachedBy({ at, duration }: Pick<Marker, 'at' | 'duration'>, frame: number): Pick<Marker, 'at' | 'duration'> | null {
  if (frame > at) return frame - at + 1 === duration ? null : { at, duration: frame - at + 1 };
  if (frame < at) return { at: frame, duration: at + Math.max(1, duration) - frame };
  return duration ? { at, duration: 0 } : null;
}

/** What there is to know about where a note stands, when that is not where the person saw it. */
export function strayed({ at, feedback }: Marker, fps: number): string | null {
  const { by, seen, gone } = feedback!;
  if (gone) return 'What this is about is no longer in the video. It stood here.';
  if (seen === undefined || Math.abs(at / exactFps(fps) - seen) < 0.5) return null;
  return `At ${clock(seen)} in the file ${by || 'they'} watched.`;
}

export interface Told {
  title: string;
  detail?: string;
}

const about = (n: number, one: string, many: string): string => (n === 1 ? one : many.replace('#', String(n)));

/** What happened with the notes that came back. */
export function report({ added, changed, known, moved, gone, left }: Taken, by: string[]): Told {
  const who = named(by);
  const title = added ? `${plural(added, 'note')} from ${who} added.` : changed ? `${who} changed ${plural(changed, 'note')}.` : known ? 'You have these notes already.' : `The answer from ${who} is in the project.`;
  const detail = [
    added && changed ? about(changed, 'One that you had was written anew.', '# that you had were written anew.') : '',
    (added || changed) && known ? about(known, 'One was here already.', '# were here already.') : '',
    moved ? about(moved, 'One stands at another time than in the file, because the cut has changed since.', '# stand at another time than in the file, because the cut has changed since.') : '',
    gone ? about(gone, 'One is about something that is no longer in the video.', '# are about something that is no longer in the video.') : '',
    left ? about(left, 'One was left out.', '# were left out.') : '',
  ].filter(Boolean).join(' ');
  return { title, ...(detail ? { detail } : {}) };
}

/** What a verdict was given on, when the project knows it. */
function watched(project: Pick<Project, 'pages'>, seq: Sequence, { pageId }: Verdict): Footprint | undefined {
  return project.pages?.[pageId]?.videos.find((v) => v.sequenceId === seq.id)?.footprint;
}

/** An approval is about the video that was watched, not about what became of it since. */
export function changedSince(project: Pick<Project, 'pages'>, seq: Sequence, verdict: Verdict): boolean {
  const then = watched(project, seq, verdict);
  return then !== undefined && !sameCut(then, seq);
}

/** All notes of a timeline to put into a mail, with what was answered. */
export function asText(seq: Sequence): string {
  const rate = exactFps(seq.fps);
  return [seq.name, ...remarksOf(seq).flatMap(({ at, feedback }) => {
    const { text, done, answers = [] } = feedback!;
    return ['', `${clockTime(at / rate, 0)}  ${writerOf(feedback!)}: ${text}${done ? ' (done)' : ''}`, ...answers.map((a) => `      ${writerOf(a)}: ${a.text}`)];
  })].join('\n');
}
