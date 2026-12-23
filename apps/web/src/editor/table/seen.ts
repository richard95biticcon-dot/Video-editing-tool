/** Which columns a pattern shows already. Most people design the first version with the words and the picture of one of their rows. */
import { pictureNamed, type Project } from '@cutroom/core';
import type { Table } from '../../lib/table';

export interface Seen {
  /** The row that it shows, from 0. Null when it shows none of them as it is. */
  row: number | null;
  /** Texts with columns in place of the values of that row, by their id. */
  texts: Map<string, string>;
  /** The column of each picture, by its file. */
  pictures: Map<string, string>;
}

/** Rows further down are not looked at: nobody designs with number 201. */
const MOST = 200;
const isField = /^\{[^{}\n]{1,60}\}$/;
const capitals = (text: string): boolean => /\p{L}/u.test(text) && text === text.toUpperCase();

/** What the columns for names and prices are called in the tables of shops. The last word of a longer name says it: "Variant Price". */
const NAMES = /(^|\s)(product|item|article|name|title|produkt|artikel|bezeichnung|titel|produktname|artikelname|produit|nom|titre|producto|artículo|nombre|título|prodotto|articolo|nome|titolo|produto|artigo)$/iu;
const PRICES = /(^|\s)(price|preis|verkaufspreis|prix|precio|prezzo|preço|prijs|pris|cena)$/iu;
const PRICE = /\p{Sc}\s?\d[\d.,]*\d|\p{Sc}\s?\d|\d[\d.,]*\s?\p{Sc}/gu;

/** A text with a column wherever a value stands in it as a whole: "€39" in "Only €39", and not in "€39.50". */
function withColumn(text: string, value: string, column: string): string {
  const literal = value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s+');
  const [before, after] = ['(?<![\\p{L}\\p{N}]|\\d[.,])', '(?![\\p{L}\\p{N}]|[.,]\\d)'];
  // A bare number can be anything. Beside a currency or a percent sign it is what the column says.
  const there = new RegExp(/^[\d.,\s]+$/.test(value) ? `(?<=\\p{Sc}\\s?)${literal}${after}|${before}${literal}(?=\\s?[%\\p{Sc}])` : `${before}${literal}${after}`, 'giu');
  return text.split(/(\{[^{}\n]{1,60}\})/).map((part) => (isField.test(part) ? part : part.replace(there, (found) => (capitals(found) && !capitals(value) ? found : `{${column}}`)))).join('');
}

type Value = { column: string; value: string };
/** The longest value first, so that "Halden 24" is the product and not its size. */
const filledIn = (text: string, values: readonly Value[]): string => [...values].sort((a, b) => b.value.length - a.value.length).reduce((now, { column, value }) => withColumn(now, value, column), text);

/**
 * What a pattern shows of the rows of a table. Where no row is about the same thing, the names of the columns say where its product and its price
 * belong. Null when neither finds anything.
 */
export function columnsSeen(lines: readonly { id: string; text: string }[], pictureIds: readonly string[], { columns, rows }: Table, assets: Project['assets'], product = ''): Seen | null {
  // What is the same in every row stays as it is anyway.
  const telling = columns.filter((c) => /^[^{}\n]{1,60}$/.test(c) && rows.some((r) => r[c] !== rows[0]![c]));
  let best: Seen = { row: null, texts: new Map(), pictures: new Map() };
  let most: string[] = [];
  rows.slice(0, MOST).forEach((cells, row) => {
    const values = telling.map((column) => ({ column, value: (cells[column] ?? '').trim() })).filter(({ value }) => (value.match(/[\p{L}\p{N}\p{Sc}]/gu) ?? []).length > 1);
    const texts = new Map(lines.flatMap(({ id, text }) => {
      const filled = filledIn(text, values);
      return filled === text ? [] : [[id, filled]];
    }));
    const pictures = new Map(pictureIds.flatMap((id) => {
      const column = values.find(({ value }) => pictureNamed(assets, value)?.id === id)?.column;
      return column ? [[id, column]] : [];
    }));
    const used = telling.filter((column) => [...pictures.values()].includes(column) || [...texts.values()].some((text) => text.includes(`{${column}}`)));
    if (used.length > most.length) [best, most] = [{ row, texts, pictures }, used];
  });

  const [price = '', ...others] = new Set(lines.flatMap(({ text }) => text.match(PRICE) ?? []));
  const called = (what: RegExp): string | undefined => telling.filter((c) => what.test(c.trim())).sort((a, b) => a.length - b.length)[0];
  const priced = called(PRICES);
  // Beside bare numbers, as a shop exports them, the pattern keeps its currency.
  const bare = priced !== undefined && rows.every((r) => /^[\d.,\s]*$/.test(r[priced] ?? ''));
  const guesses = [
    { column: called(NAMES), value: product.trim() },
    // With two prices in it nobody knows which one is meant.
    { column: priced, value: others.length ? '' : bare ? price.replace(/[\p{Sc}\s]/gu, '') : price },
  ].filter((g): g is Value => g.column !== undefined && g.value !== '' && !most.includes(g.column));
  for (const { id, text } of lines) {
    const now = best.texts.get(id) ?? text;
    const filled = filledIn(now, guesses);
    // A row that says something else there is not what the pattern shows.
    if (filled !== now) best = { ...best, row: null, texts: new Map([...best.texts, [id, filled]]) };
  }
  return best.texts.size || best.pictures.size ? best : null;
}
