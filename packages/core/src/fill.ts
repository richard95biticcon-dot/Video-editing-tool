/** Filling a timeline from a table: the {fields} in its texts, the pictures that change, and what a row puts in their place. */
import { wordsText } from './captions';
import { cardTexts } from './cards';
import { picturesOn, textsOn } from './readyScenes';
import type { Asset, Clip, Project, Sequence } from './types';

const FIELD = /\{([^{}\n]{1,60})\}/g;

/** "Product name", "product_name" and "PRODUCT NAME" are one field, however a spreadsheet spells it. */
export const fieldKey = (name: string): string => name.normalize('NFC').toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu, '') || name.trim().toLowerCase();

const namesIn = (text: string): string[] => [...text.matchAll(FIELD)].map((m) => m[1]!.trim()).filter(Boolean);

export interface Field {
  /** As it is written in the original. */
  name: string;
  kind: 'text' | 'picture';
  /** The clips it stands in. None when only the name or the text for the post uses it. */
  clipIds: string[];
}

const textsOf = (clip: Clip): string[] => [...(clip.text ? [clip.text.text] : []), ...(clip.caption ? [wordsText(clip.caption.words)] : []), ...(clip.card ? cardTexts(clip.card) : [])];

/** Everything in a timeline that a table can fill, in the order it is seen. With the project, also what is on its scenes. */
export function fieldsOf(seq: Sequence, project?: Pick<Project, 'sequences'>): Field[] {
  const fields = new Map<string, Field>();
  const add = (name: string, kind: Field['kind'], clipId?: string) => {
    const key = `${kind} ${fieldKey(name)}`;
    const field = fields.get(key) ?? { name, kind, clipIds: [] };
    if (clipId && !field.clipIds.includes(clipId)) field.clipIds.push(clipId);
    fields.set(key, field);
  };
  const clips = seq.tracks.flatMap((t) => t.clips).sort((a, b) => a.start - b.start);
  for (const clip of clips) {
    const onScene = project ? textsOn(project, clip).map((t) => t.text) : [];
    for (const text of [...textsOf(clip), ...onScene]) for (const name of namesIn(text)) add(name, 'text', clip.id);
    for (const { column } of project ? picturesOn(project, clip) : [clip]) if (column) add(column, 'picture', clip.id);
  }
  for (const text of [seq.name, ...Object.values(seq.posts ?? {}).flatMap((p) => [p.title, p.text])]) for (const name of namesIn(text)) add(name, 'text');
  return [...fields.values()];
}

/** The values of a row by field, so that spelling does not matter. */
export const readRow = (row: Readonly<Record<string, string>>): Map<string, string> => new Map(Object.entries(row).map(([name, value]) => [fieldKey(name), value.trim()]));

/** A text with the values of a row in it, and the fields that have none. */
export function writeRow(text: string, row: ReadonlyMap<string, string>): { text: string; missing: string[] } {
  const missing: string[] = [];
  const filled = text.replace(FIELD, (whole, name: string) => {
    if (!name.trim()) return whole;
    // Asterisks would colour what stands between them.
    const value = (row.get(fieldKey(name)) ?? '').replaceAll('*', '');
    if (!value) missing.push(name.trim());
    return value;
  });
  return { text: filled, missing };
}

/** The same for a text of several lines. A line that needs what the row does not have is left out, because half a sentence is worse than none. */
export function writeLines(text: string, row: ReadonlyMap<string, string>): { text: string; missing: string[] } {
  const lines = text.split('\n').map((line) => writeRow(line, row));
  return { text: lines.filter((l) => !l.missing.length).map((l) => l.text).join('\n'), missing: lines.flatMap((l) => l.missing) };
}

export const isAddress = (value: string): boolean => /^https?:\/\/\S+$/i.test(value.trim());

const stem = (name: string): string => name.toLowerCase().replace(/\.[a-z\d]{2,5}$/, '');

/** The picture or video a cell means: by its id, the address it came from, or its file name with or without the ending. */
export function pictureNamed(assets: Project['assets'], value: string): Asset | undefined {
  const wanted = value.trim();
  const all = Object.values(assets).filter((a) => a.kind === 'image' || a.kind === 'video');
  const byId = all.find((a) => a.id === wanted) ?? all.find((a) => a.rights?.url === wanted);
  // Two shops can both call a picture "main.jpg", so an address only stands for what was loaded from it.
  if (byId || isAddress(wanted) || !wanted) return byId;
  const file = wanted.split(/[\\/]/).at(-1)!.toLowerCase();
  return all.find((a) => a.name.toLowerCase() === file) ?? all.find((a) => stem(a.name) === stem(file));
}
