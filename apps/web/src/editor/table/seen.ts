/** Which columns a pattern shows already. Most people design the first version with the words and the picture of one of their rows. */
import { isSamePicture, pictureNamed, type Project } from '@cutroom/core';
import { besideColumns, numberIn, pricesIn } from '../../lib/amounts';
import type { Table } from '../../lib/table';

export interface Seen {
  /** The row that it shows, from 0. Null when it shows none of them as it is. */
  row: number | null;
  /** Texts with columns in place of the values of that row, by their id. */
  texts: Map<string, string>;
  /** The column of each picture, by its file. */
  pictures: Map<string, string>;
  /** The amount that was only guessed to be the price, and the text it stood in. */
  guessed?: { value: string; text: string; column: string };
}

/** Rows further down are not looked at: nobody designs with number 201. */
const MOST = 200;
const capitals = (text: string): boolean => /\p{L}/u.test(text) && text === text.toUpperCase();

/** What the columns for names and prices are called in the tables of shops. The last word of a longer name says it: "Variant Price". */
const NAMES = /(^|\s)(product|item|article|name|title|produkt|artikel|bezeichnung|titel|produktname|artikelname|produit|nom|titre|producto|artículo|nombre|título|prodotto|articolo|nome|titolo|produto|artigo)$/iu;
/** What tells the rows apart in a table without names, such as that of one drink in five flavours. */
const KINDS = /(^|\s)(flavou?r|variant|variety|model|scent|sorte|geschmack|variante|modell|duft|saveur|goût|modèle|parfum|sabor|aroma|modelo|gusto|modello|profumo)$/iu;
const PRICES = /(^|\s)(price|preis|verkaufspreis|prix|precio|prezzo|preço|prijs|pris|cena)$/iu;
const PICTURES = /(^|[\s_-])(photo|picture|image|img|bild|foto|abbildung|imagen|immagine|imagem|afbeelding|zdjęcie)(s|er)?([\s_-](src|url|link|file|name))?$/iu;
/** Words that somebody still has to write, such as "[Price]". */
const BLANK = /\[([^\][{}\n]{2,40})\]/g;

/** So many words beside an amount are still about the amount: "Now only", "Today for". */
const FEW = 3;

const literally = (text: string): string => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s+');
const [BEFORE, AFTER] = ['(?<![\\p{L}\\p{N}]|\\d[.,])', '(?![\\p{L}\\p{N}]|[.,]\\d)'];
/** How a value stands in a text as a whole. */
function standing(value: string): string {
  const literal = literally(value);
  const [, before = '', amount, after = ''] = /^(\p{Sc}\s?)?(\d[\d.,]*[.,]\d\d)(\s?\p{Sc})?$/u.exec(value) ?? [];
  // With its cents an amount is one also without the currency: "3.49 a can" for "$3.49". Beside another currency it is another price.
  if (amount) return before || after ? `(?<!\\p{Sc}\\s?)${BEFORE}(?:${literally(before)})?${literally(amount)}(?:${literally(after)})?${AFTER}(?!\\s?\\p{Sc})` : `${BEFORE}${literal}${AFTER}`;
  // Any other bare number can be anything. Beside a currency or a percent sign it is what the column says.
  return /^[\d.,\s]+$/.test(value) ? `(?<=\\p{Sc}\\s?)${literal}${AFTER}|${BEFORE}${literal}(?=\\s?[%\\p{Sc}])` : `${BEFORE}${literal}${AFTER}`;
}

/** A text with a column wherever a value stands in it as a whole: "€39" in "Only €39", and not in "€39.50". A price never takes the place of what one saves. */
function withColumn(text: string, value: string, column: string): string {
  const there = new RegExp(standing(value), 'giu');
  return besideColumns(text, PRICES.test(column.trim()), (part) => part.replace(there, (found) => (capitals(found) && !capitals(value) ? found : `{${column}}`)));
}

type Value = { column: string; value: string };
/** The longest value first, so that "Halden 24" is the product and not its size. */
const filledIn = (text: string, values: readonly Value[]): string => [...values].sort((a, b) => b.value.length - a.value.length).reduce((now, { column, value }) => withColumn(now, value, column), text);

/**
 * What a pattern shows of the rows of a table. Where no row is about the same thing, the names of the columns say where its product, its price and its
 * picture belong. Null when neither finds anything.
 */
export function columnsSeen(
  lines: readonly { id: string; text: string }[], pictureIds: readonly string[], { columns, rows }: Table, assets: Project['assets'], { product = '', logo = null }: { product?: string; logo?: string | null } = {},
): Seen | null {
  const usable = columns.filter((c) => /^[^{}\n]{1,60}$/.test(c));
  // What is the same in every row stays as it is anyway.
  const telling = usable.filter((c) => rows.some((r) => r[c] !== rows[0]![c]));
  let best: Seen = { row: null, texts: new Map(), pictures: new Map() };
  let most: string[] = [];
  rows.slice(0, MOST).forEach((cells, row) => {
    const values = telling.map((column) => ({ column, value: (cells[column] ?? '').trim() })).filter(({ value }) => (value.match(/[\p{L}\p{N}\p{Sc}]/gu) ?? []).length > 1);
    const texts = new Map(lines.flatMap(({ id, text }) => {
      const filled = filledIn(text, values);
      return filled === text ? [] : [[id, filled]];
    }));
    const pictures = new Map(pictureIds.flatMap((id) => {
      // Mostly the pattern shows what was cut out of the photo that the table names.
      const column = values.find(({ value }) => [pictureNamed(assets, value)].some((named) => named && isSamePicture(assets, named, assets[id]!)))?.column;
      return column ? [[id, column]] : [];
    }));
    const used = telling.filter((column) => [...pictures.values()].includes(column) || [...texts.values()].some((text) => text.includes(`{${column}}`)));
    if (used.length > most.length) [best, most] = [{ row, texts, pictures }, used];
  });

  const called = (what: RegExp, among = telling): string | undefined => among.filter((c) => what.test(c.trim())).sort((a, b) => a.length - b.length)[0];
  const priced = called(PRICES);
  // Beside bare numbers, as a shop exports them, the pattern keeps its currency.
  const bare = priced !== undefined && rows.every((r) => /^[\d.,\s]*$/.test(r[priced] ?? ''));
  const amounts = lines.flatMap(({ text }) => pricesIn(text).map((amount) => ({ ...amount, text })));
  const now = best.row === null || priced === undefined ? undefined : rows[best.row]![priced];
  // Where the row of this product says another price, a longer text can be about another thing.
  const fits = amounts.every(({ value, before, words }) => !before && (now === undefined || numberIn(value) === numberIn(now) || words <= FEW));
  // With two prices in it nobody knows which one is meant.
  const price = fits && new Set(amounts.map((a) => a.value)).size === 1 ? amounts[0]! : null;
  const guesses = [
    { column: called(NAMES), value: product.trim() },
    { column: priced, value: price ? (bare ? price.value.replace(/[\p{Sc}\s]/gu, '') : price.value) : '' },
  ].filter((g): g is Value => g.column !== undefined && g.value !== '' && !most.includes(g.column));
  const isGuessed = price && guesses.some((g) => g.column === priced);
  for (const { id, text } of lines) {
    const before = best.texts.get(id) ?? text;
    const filled = filledIn(before, guesses);
    // A row that says something else there is not what the pattern shows.
    if (filled !== before) best = { ...best, row: null, texts: new Map([...best.texts, [id, filled]]), ...(isGuessed && { guessed: { value: price.value, text: price.text, column: priced! } }) };
  }

  /** A blank asks for the column that is called the same, or that is what the blank is about. */
  const askedFor = (words: string) => usable.find((c) => c.trim().toLowerCase() === words.toLowerCase()) ?? [[NAMES, KINDS], [PRICES]].find(([what]) => what!.test(words))?.flatMap((what) => called(what, usable) ?? [])[0];
  for (const { id, text } of lines) {
    const now = best.texts.get(id) ?? text;
    const filled = now.replace(BLANK, (blank, words: string) => { const column = askedFor(words.trim()); return column ? `{${column}}` : blank; });
    if (filled !== now) best = { ...best, row: null, texts: new Map([...best.texts, [id, filled]]) };
  }

  // The only picture beside the logo is that of the product. Many shops name their photos after what is on them.
  const [shown, ...more] = pictureIds.filter((id) => id !== logo && assets[id]!.kind === 'image' && assets[id]!.role !== 'logo');
  const names = (c: string) => rows.slice(0, MOST).filter((r) => pictureNamed(assets, r[c] ?? '')).length;
  const pictured = shown && !more.length && !best.pictures.size ? (called(PICTURES) ?? telling.find((c) => names(c) > Math.min(rows.length, MOST) / 2)) : undefined;
  if (pictured) best = { ...best, row: null, pictures: new Map([[shown!, pictured]]) };
  return best.texts.size || best.pictures.size ? best : null;
}
