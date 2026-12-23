/** The lines of a video as they stand in the window: which there are, whether their translation fits, and how they go to a translator elsewhere and come back. */
import { exactFps, linesToDub, paceFor, readTranslation, secondsToSay, spokenLines, writtenOn, type DubLine, type Project, type Sequence, type Transcripts, type Written } from '@cutroom/core';
import { isLong, type Wording } from '../../ai/translate';

export interface LineRow extends Wording {
  /** Finds the translation again after a cut, also when lines before it are gone. */
  key: string;
  /** Seconds on the timeline. Something that is written stands wherever it stands. */
  at?: number;
  until?: number;
  line?: DubLine;
  written?: Written;
  /** What is said now, and how fast it plays, on a timeline that is translated already. */
  now?: string;
  speed?: number;
}

const numbered = (rows: readonly Omit<LineRow, 'id'>[]): LineRow[] => rows.map((row, i) => ({ ...row, id: String(i + 1) }));

/** What is said in the row with this key. Nothing for one that is written. */
export const saidIn = (key: string): string | undefined => /^said \d+ ([\s\S]*)$/.exec(key)?.[1];

/** Everything that is said and written on a timeline. */
export function rowsOf(project: Project, seq: Sequence, transcripts: Transcripts): LineRow[] {
  const seen = new Map<string, number>();
  const keyOf = (kind: string, text: string): string => {
    const nth = (seen.get(kind + text) ?? 0) + 1;
    seen.set(kind + text, nth);
    return `${kind} ${nth} ${text}`;
  };
  return numbered([
    ...linesToDub(project, seq, transcripts).map((line) => {
      const { text, speaker, at, until, latest } = line;
      return { key: keyOf('said', text), text, at, until, room: latest - at, line, ...(speaker ? { speaker } : {}) };
    }),
    ...writtenOn(seq, project).map((written) => ({ key: keyOf('written', written.text), text: written.text, written })),
  ]);
}

/**
 * The lines of a timeline that is translated already. The room of each is given for a voice that speaks as fast as people do on average. Its own voice
 * may be slower or faster, which is known by now.
 */
export function rowsSpoken(seq: Sequence): LineRow[] {
  const rate = exactFps(seq.fps);
  return numbered(spokenLines(seq).map(({ clip, line, room }) => {
    const [at, length] = [clip.start / rate, clip.duration / rate];
    const slower = (length * clip.speed) / Math.max(0.1, secondsToSay(line.text));
    return { key: clip.id, text: line.original, now: line.text, speed: clip.speed, at, until: at + length, room: room / slower, ...(line.speaker ? { speaker: line.speaker } : {}) };
  }));
}

/** Texts by the numbers of their rows, as the translator knows them, and by the keys under which they are kept. */
export const byKey = (rows: readonly LineRow[], texts: ReadonlyMap<string, string>): Record<string, string> => Object.fromEntries(rows.flatMap(({ id, key }) => (texts.has(id) ? [[key, texts.get(id)!]] : [])));
export const byId = (rows: readonly LineRow[], texts: Record<string, string>): Map<string, string> => new Map(rows.flatMap(({ id, key }) => (texts[key] === undefined ? [] : [[id, texts[key]!]])));

export interface Fit {
  /** "over" is more than speed alone can do. */
  is: 'fine' | 'hurried' | 'over';
  pace: number;
}

/** Whether these words can be said in the time of a line. The words it says now were measured, all others are guessed by their length. */
export function fitOf(row: LineRow, text: string): Fit {
  if (row.room === undefined || !text.trim()) return { is: 'fine', pace: 1 };
  const pace = paceFor(secondsToSay(text), row.room);
  return { is: !isLong(text, row) ? 'fine' : pace >= paceFor(Infinity, 1) ? 'over' : 'hurried', pace: Math.round(pace * 10) / 10 };
}

/** A line break inside a title, where every row is one line. */
const BREAK = ' / ';

/** The lines for a translator elsewhere, with a number in front that brings each translation back to its place. */
export const asList = (rows: readonly LineRow[]): string => rows.map((row) => `${row.id}. ${row.text.replace(/\s*\n\s*/g, BREAK)}`).join('\n');

/** The translation by the keys of its rows. Null when nobody can tell what belongs where. */
export function fromList(rows: readonly LineRow[], pasted: string): Record<string, string> | null {
  const found = readTranslation(pasted, rows.length);
  return found && Object.fromEntries([...found].map(([number, text]) => {
    const row = rows[number - 1]!;
    return [row.key, row.text.includes('\n') ? text.replaceAll(BREAK, '\n') : text];
  }));
}
