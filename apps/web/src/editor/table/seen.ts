/** Which columns a pattern shows already. Most people design the first version with the words and the picture of one of their rows. */
import { pictureNamed, type Project } from '@cutroom/core';
import type { Table } from '../../lib/table';

export interface Seen {
  /** The row that it shows, from 0. */
  row: number;
  /** Texts with columns in place of the values of that row, by their id. */
  texts: Map<string, string>;
  /** The column of each picture, by its file. */
  pictures: Map<string, string>;
}

/** Rows further down are not looked at: nobody designs with number 201. */
const MOST = 200;
const isField = /^\{[^{}\n]{1,60}\}$/;
const capitals = (text: string): boolean => /\p{L}/u.test(text) && text === text.toUpperCase();

/** A text with a column wherever a value stands in it as a whole: "€39" in "Only €39", and not in "€39.50". */
function withColumn(text: string, value: string, column: string): string {
  const literal = value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s+');
  const [before, after] = ['(?<![\\p{L}\\p{N}]|\\d[.,])', '(?![\\p{L}\\p{N}]|[.,]\\d)'];
  // A bare number can be anything. Beside a currency or a percent sign it is what the column says.
  const there = new RegExp(/^[\d.,\s]+$/.test(value) ? `(?<=\\p{Sc}\\s?)${literal}${after}|${before}${literal}(?=\\s?[%\\p{Sc}])` : `${before}${literal}${after}`, 'giu');
  return text.split(/(\{[^{}\n]{1,60}\})/).map((part) => (isField.test(part) ? part : part.replace(there, (found) => (capitals(found) && !capitals(value) ? found : `{${column}}`)))).join('');
}

/** Null when no row says what the pattern shows. */
export function columnsSeen(lines: readonly { id: string; text: string }[], pictureIds: readonly string[], { columns, rows }: Table, assets: Project['assets']): Seen | null {
  // What is the same in every row stays as it is anyway.
  const telling = columns.filter((c) => /^[^{}\n]{1,60}$/.test(c) && rows.some((r) => r[c] !== rows[0]![c]));
  let best: Seen | null = null;
  let most = 0;
  rows.slice(0, MOST).forEach((cells, row) => {
    // The longest first, so that "Halden 24" is the product and not its size.
    const values = telling.map((column) => ({ column, value: (cells[column] ?? '').trim() })).filter(({ value }) => (value.match(/[\p{L}\p{N}\p{Sc}]/gu) ?? []).length > 1).sort((a, b) => b.value.length - a.value.length);
    const texts = new Map(lines.flatMap(({ id, text }) => {
      const filled = values.reduce((now, { column, value }) => withColumn(now, value, column), text);
      return filled === text ? [] : [[id, filled]];
    }));
    const pictures = new Map(pictureIds.flatMap((id) => {
      const column = values.find(({ value }) => pictureNamed(assets, value)?.id === id)?.column;
      return column ? [[id, column]] : [];
    }));
    const used = values.filter(({ column }) => [...pictures.values()].includes(column) || [...texts.values()].some((text) => text.includes(`{${column}}`))).length;
    if (used > most) [best, most] = [{ row, texts, pictures }, used];
  });
  return best;
}
