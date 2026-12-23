/** What opening a timeline of another program would bring, worked out before anything changes, and how it is said. */
import { CommandError, compareTimelines, exactFps, FORMAT_NAMES, otherCutOf, readTimelines, runCommand, sequenceDuration, type Difference, type FoundMedia, type Lost, type OpenedTimelines, type Project, type Sequence, type TimelineFile } from '@cutroom/core';
import { clock, plural } from '../lib/format';

/** The rates a timeline can have. */
export const RATES = [23.976, 24, 25, 29.97, 30, 50, 59.94, 60] as const;
export type Rate = (typeof RATES)[number];

export interface Order {
  file: TimelineFile;
  fps?: Rate | undefined;
  /** Which of the timelines in the file. */
  only?: string[] | undefined;
  /** The file in the library for a file of the timeline, by what the timeline calls it. Null: none of them. */
  media: Record<string, string | null>;
}

export const inputOf = ({ file: { name, text }, fps, only, media }: Order) => ({ name, text, media, ...(fps ? { fps } : {}), ...(only ? { only } : {}) });

/** The new timelines, and the project with them. */
export interface Made {
  made: Sequence[];
  after: Project;
}
export type Outcome = (Made & { opened: OpenedTimelines }) | { problem: string; hint?: string | undefined };

export function outcomeOf(project: Project, order: Order): Outcome {
  try {
    const result = runCommand(project, 'open_timeline', inputOf(order));
    const opened = result.output as OpenedTimelines;
    return { opened, after: result.project, made: opened.sequenceIds.map((id) => result.project.sequences[id]!) };
  } catch (error) {
    if (!(error instanceof CommandError)) throw error;
    return { problem: error.message, hint: error.hint };
  }
}

export interface AnotherCut {
  /** A timeline that was here before. */
  of: Sequence;
  seq: Sequence;
  differences: Difference[];
}

/** The first of them that is another cut of a timeline here, as when somebody hands one back, and what they changed in it. */
export function anotherCut(before: Project, { made, after }: Made): AnotherCut | null {
  for (const seq of made) {
    const of = otherCutOf(seq, before);
    if (of) return { of, seq, differences: compareTimelines(of, seq, after, before).comparison.differences };
  }
  return null;
}

/** "12 clips on 5 tracks, 1:24 · 1920 × 1080, 25 fps" */
export function factsOf(seq: Sequence): string {
  const clips = seq.tracks.reduce((sum, t) => sum + t.clips.length, 0);
  return `${plural(clips, 'clip')} on ${plural(seq.tracks.filter((t) => t.clips.length).length, 'track')}, ${clock(sequenceDuration(seq) / exactFps(seq.fps))} · ${seq.width} × ${seq.height}, ${seq.fps} fps`;
}

/** Where it was: the first clips by name, and how many more there are. */
export function placesOf({ count, at }: Lost): string {
  if (!at.length) return count > 1 ? `${count} times` : '';
  const more = count - at.length;
  return `${at.map(({ name, second }) => `"${name}" at ${clock(second)}`).join(', ')}${more > 0 ? ` and ${more} more` : ''}`;
}

export const stayMissing = (files: number): string => (files === 1 ? '1 file stays missing. Its clips keep their places until you find it.' : `${files.toLocaleString('en')} files stay missing. Their clips keep their places until you find them.`);

/** What the readers do not look at, so that nobody takes its silence for an answer. */
export const NOT_LOOKED_AT = 'Colour labels, notes about scenes and settings for exports are not looked at.';

/** The list for a mail or a file, with everything that somebody has to put right by hand. */
export function lostAsText({ name, text }: TimelineFile, { lost, media }: Pick<OpenedTimelines, 'lost' | 'media'>): string {
  const missing = media.filter((m) => m.missing);
  const doubtful = media.filter((m) => m.doubt);
  const part = (title: string, lines: string[]): string => (lines.length ? `${title}\n${lines.map((line) => `- ${line}`).join('\n')}` : '');
  return `${[
    `${name} (${FORMAT_NAMES[readTimelines(name, text).format]})`,
    part('Left out or different here', lost.map((l) => [`${l.what}: ${l.now}`, placesOf(l)].filter(Boolean).join('. '))),
    part('Files that are missing', missing.map(({ name, path }) => (path ? `${name}, which was at ${path}` : name))),
    part('Files to look at', doubtful.map(({ name, doubt }) => `${name}: ${doubt}`)),
    NOT_LOOKED_AT,
  ].filter(Boolean).join('\n\n')}\n`;
}

/** What turned up only when the files were here: it was not on the screen when somebody said "open". */
export function newsIn(before: OpenedTimelines, after: OpenedTimelines): Set<string> {
  const seen = new Set([...before.lost.map((l) => `${l.what} ${l.now}`), ...before.media.map((m) => `${m.key} ${m.doubt}`)]);
  return new Set([...after.lost.map((l) => `${l.what} ${l.now}`), ...after.media.filter((m) => m.doubt).map((m) => `${m.key} ${m.doubt}`)].filter((line) => !seen.has(line)));
}

export type Whereabouts = 'here' | 'there' | 'nowhere';
/** In the library, on this computer, or neither. */
export const whereabouts = ({ key, missing }: FoundMedia, there: Readonly<Record<string, string>>): Whereabouts => (!missing ? 'here' : there[key] ? 'there' : 'nowhere');
