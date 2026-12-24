/** What a table does to a timeline, row by row, before anything is made. Everything here works on copies. */
import { clipEnd, CommandError, fieldKey, hasField, isAddress, isColor, pictureLike, pictureNamed, picturesOn, runCommand, type Asset, type Clip, type Field, type Project, type Sequence } from '@cutroom/core';
import { shortNames } from '../../lib/names';
import type { Table } from '../../lib/table';

type Cells = Record<string, string>;

export interface Match {
  field: Field;
  /** The column that fills it, "" when it stays empty on purpose, null while nobody knows. */
  column: string | null;
}

/** Finds a column for every field: by hand, by the same name, or by the only name that holds it, such as "Price (USD)" for {price}. */
export function matchFields(fields: readonly Field[], columns: readonly string[], byHand: Readonly<Record<string, string>>): Match[] {
  return fields.map((field) => {
    const key = fieldKey(field.name);
    const wanted = byHand[key];
    if (wanted === '' || (wanted !== undefined && columns.includes(wanted))) return { field, column: wanted };
    const same = columns.find((c) => c === field.name) ?? columns.find((c) => fieldKey(c) === key);
    const near = columns.filter((c) => fieldKey(c).includes(key) || key.includes(fieldKey(c)));
    return { field, column: same ?? (near.length === 1 && key.length > 2 && fieldKey(near[0]!).length > 2 ? near[0]! : null) };
  });
}

/** Whether the pattern has a column of this table in it already. Those of a table that was there before say nothing about this one. */
export const isAbout = (fields: readonly Field[], columns: readonly string[]): boolean => matchFields(fields, columns, {}).some(({ column }) => column !== null);

/**
 * What the versions are called when nobody says it: by the text that comes first, or, where rows have the same there or only a number, by the first
 * column that tells them apart. Null when none does, or when the name of the pattern has a column in it.
 */
export function usualName(pattern: string, matches: readonly Match[], { columns, rows }: Table): string | null {
  const tells = (column: string) => /^[^{}\n]{1,60}$/.test(column) && rows.every((r) => /\p{L}/u.test(r[column] ?? '') && !isAddress(r[column]!) && !isColor(r[column]!)) && new Set(rows.map((r) => r[column])).size === rows.length;
  const first = (matches.find((m) => m.field.kind === 'text') ?? matches[0])?.column;
  const column = [...(first ? [first] : []), ...columns].find(tells);
  return column && !hasField(pattern) ? `${pattern} · {${column}}` : null;
}

/** Rows by what is their own. Usually they are called after the pattern, with their product behind it. */
export const rowNames = (pattern: string, names: readonly string[]): string[] => shortNames(names.map((name) => (name.startsWith(`${pattern} · `) ? name.slice(pattern.length + 3) : name)));

/** The way the edit `fill_table` wants to be told about columns. */
export const columnsOf = (matches: readonly Match[]): Record<string, string> => Object.fromEntries(matches.flatMap(({ field, column }) => (column === null ? [] : [[field.name, column]])));

export interface Filled {
  /** Place in the table, from 0. */
  index: number;
  name: string;
  /** The project as it would be, for drawing it. Null when this row cannot be made. */
  paper: { project: Project; sequenceId: string } | null;
  /** What the row lacks, e.g. `has no price, so "Only {price}" is left out`. */
  gaps: string[];
  problem: string | null;
  /** Made earlier, with the same values. */
  there: boolean;
}

/** The same ids every time, so that a picture is only drawn again when something in it has changed. */
function paperIds(): () => string {
  let n = 0;
  return () => `paper_${++n}`;
}

export function fillRow(project: Project, seq: Sequence, cells: Cells, index: number, matches: readonly Match[], name: string): Filled {
  const nothing = { index, name: Object.values(cells).find(Boolean) ?? '', paper: null, gaps: [], there: false };
  if (!matches.some(({ column }) => column && cells[column])) return { ...nothing, problem: 'has nothing that goes into this one' };
  try {
    const { project: next, output } = runCommand(project, 'fill_table', { sequenceId: seq.id, rows: [cells], columns: columnsOf(matches), ...(name.trim() ? { name: name.trim() } : {}) }, { newId: paperIds(), now: 0 });
    const [made] = (output as { sequences: { sequenceId: string; name: string; gaps?: string[] }[] }).sequences;
    const row = JSON.stringify(next.sequences[made!.sequenceId]!.row);
    const there = Object.values(project.sequences).some((s) => s.madeFrom === seq.id && JSON.stringify(s.row) === row);
    return { index, name: made!.name, paper: { project: next, sequenceId: made!.sequenceId }, gaps: made!.gaps ?? [], problem: null, there };
  } catch (error) {
    if (!(error instanceof CommandError)) throw error;
    return { ...nothing, problem: `cannot be made. ${error.message.replace(/^Row 1: /, '')}` };
  }
}

/** Pictures the table asks for and the library does not have. */
export function missingPictures({ assets }: Pick<Project, 'assets'>, rows: readonly Cells[], matches: readonly Match[]): { files: string[]; addresses: string[] } {
  const wanted = matches.flatMap(({ field, column }) => (field.kind === 'picture' && column ? rows.map((r) => r[column] ?? '') : []));
  const missing = [...new Set(wanted)].filter((value) => value && !pictureNamed(assets, value));
  return { files: missing.filter((v) => !isAddress(v)), addresses: missing.filter(isAddress) };
}

/** Photos of the table that would bring their background along, where the pattern shows something that was cut out. */
export function uncutPictures({ assets, sequences }: Pick<Project, 'assets' | 'sequences'>, seq: Sequence, rows: readonly Cells[], matches: readonly Match[]): Asset[] {
  const free = seq.tracks.flatMap((t) => t.clips).flatMap((clip) => picturesOn({ sequences }, clip)).filter((c) => c.column && assets[c.assetId ?? '']?.hasAlpha);
  const wanted = free.flatMap(({ assetId, column }) => {
    const from = matches.find(({ field }) => field.kind === 'picture' && fieldKey(field.name) === fieldKey(column!))?.column;
    return from ? rows.flatMap((r) => [pictureNamed(assets, r[from] ?? '')].flatMap((named) => (named ? [pictureLike(assets, assets[assetId!], named)] : []))) : [];
  });
  return [...new Set(wanted)].filter((a) => !a.hasAlpha);
}

/** Columns that hold nothing but colours. */
export const colorColumns = (columns: readonly string[], rows: readonly Cells[]): string[] => columns.filter((c) => rows.some((r) => r[c]) && rows.every((r) => !r[c] || isColor(r[c])));

/** The frame that shows the most of what the table fills: the middle of a clip, when nothing moves in or out. On a scene one thing comes after the other, and all of it is there later. */
export function bestFrame({ tracks }: Pick<Sequence, 'tracks'>, fields: readonly Field[]): number {
  const ids = new Set(fields.flatMap((f) => f.clipIds));
  const clips = tracks.flatMap((t) => t.clips).filter((c) => ids.has(c.id));
  const whole = (clip: Clip) => Math.floor(clip.start + clip.duration * (clip.sequenceId ? 0.8 : 0.5));
  const seen = (frame: number) => clips.filter((c) => c.start <= frame && clipEnd(c) > frame).length;
  return clips.map(whole).sort((a, b) => seen(b) - seen(a) || a - b)[0] ?? 0;
}
