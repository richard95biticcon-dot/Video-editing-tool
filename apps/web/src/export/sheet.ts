/** A table of finished videos for whoever posts or uploads them: a row for each file, with what it shows and what is written beside it. */
import { aspectOf, closingWords, exactFps, sequenceDuration, writeCells, type Project, type Sequence } from '@cutroom/core';
import { toTell } from '../review/audit';
import { postsOf } from './posts';

export interface Listed {
  fileName: string;
  /** Undefined when its timeline was deleted since. */
  seq: Sequence | undefined;
  /** What was measured in the file. */
  width?: number | undefined;
  height?: number | undefined;
  seconds?: number | undefined;
}

type Row = Record<string, string | undefined>;

/** What went into an ad, by the names people see in the studio. */
function planOf({ ad, brand }: Project, { variant }: Sequence): Row {
  if (!variant) return {};
  const [hook, script] = [ad.hooks.find((h) => h.id === variant.hookId), ad.scripts.find((s) => s.id === variant.scriptId)];
  const angle = ad.angles.find((a) => a.id === (variant.angleId ?? script?.angleId ?? hook?.angleId));
  const last = script?.beats.at(-1);
  return {
    Hook: hook && (hook.verbal.trim() || hook.onScreen.trim()), Angle: angle?.title, Script: script?.title,
    Button: script && last && closingWords(last, script, { product: ad.product, brand }).button,
  };
}

function rowOf(project: Project, { fileName, seq, width, height, seconds }: Listed): Row {
  const [wide, tall] = [width ?? seq?.width, height ?? seq?.height];
  const long = seconds ?? (seq && sequenceDuration(seq) / exactFps(seq.fps));
  const { credits, ai } = seq ? toTell(project, seq) : {};
  return {
    File: fileName, Name: seq?.name, Seconds: long?.toFixed(1), Shape: wide && tall ? aspectOf(wide, tall) : undefined,
    ...(seq && {
      ...planOf(project, seq),
      ...Object.fromEntries(postsOf(seq).flatMap(({ name, title, text }) => [[`${name}, title`, title], [`${name}, text`, text]])),
    }),
    Credits: credits, 'Made with AI': ai,
  };
}

/** The text of a CSV file. Columns in which nothing stands are left out. */
export function sheetOf(project: Project, files: readonly Listed[]): string {
  const rows = files.map((file) => rowOf(project, file));
  const columns = [...new Set(rows.flatMap((row) => Object.keys(row)))].filter((name) => rows.some((row) => row[name]));
  // Without this mark Excel takes letters such as é for something else.
  return `\ufeff${writeCells([columns, ...rows.map((row) => columns.map((name) => row[name] ?? ''))])}`;
}
