/** Excel files (.xlsx) without a library: the cells as they are shown, and new rows in a sheet whose file otherwise stays as it was. */
import { ApiFailure } from './api';
import { attribute, elements, plain, written } from './xml';
import { archive, crcOf, partsOf, textIn } from './zip';

const damaged = () => new ApiFailure('unsupported', 'This Excel file cannot be read.', 'Save it again as .xlsx or as CSV, or select its cells and paste them here.', 0);

/** What is written in all pieces of a text. How a name is read aloud, as Japanese sheets have it, is left out. */
const wordsIn = (xml = ''): string => elements(xml.replace(/<((?:\w+:)?)rPh\b[\s\S]*?<\/\1rPh>/g, ''), 't').map(({ inner = '' }) => plain(inner)).join('');

/** "B" is the second column, 1. */
const columnOf = (place: string): number => [.../^[A-Z]*/.exec(place)![0]].reduce((sum, letter) => sum * 26 + letter.charCodeAt(0) - 64, 0) - 1;
const lettersOf = (column: number): string => (column < 26 ? '' : lettersOf(Math.floor(column / 26) - 1)) + String.fromCharCode(65 + (column % 26));

/** A number with its currency or unit, such as "€19.50" or "24 ml". */
interface Amount {
  before: string;
  after: string;
  /** Digits behind the point: always, and at most. */
  least: number;
  most: number;
  groups: boolean;
}
type Shown = 'number' | 'share' | 'date' | Amount;

/** Null when a format says nothing but how many digits there are. Those show as they are kept, so that nothing is lost. */
function amountIn(code: string): Amount | null {
  // Other formats for large numbers are left alone.
  if (/\[[<>=]/.test(code)) return null;
  const positive = /^(?:"[^"]*"|\\.|\[[^\]]*\]|[^;])*/s.exec(code)![0];
  let [before, digits, after] = ['', '', ''];
  for (const { groups } of positive.matchAll(/"(?<quoted>[^"]*)"|\\(?<single>.)|\[\$(?<money>[^\]-]*)[^\]]*\]|(?<unseen>\[[^\]]*\]|[_*].)|(?<places>[0#?][0#?.,]*)|(?<sign>.)/gsu)) {
    const { quoted, single, money, unseen, places, sign } = groups!;
    if (unseen) continue;
    if (places) {
      if (digits || /,(?:\.|$)/.test(places)) return null;
      digits = places;
    } else if (digits) after += quoted ?? single ?? money ?? sign;
    else before += quoted ?? single ?? money ?? sign;
  }
  const behind = digits.split('.')[1] ?? '';
  return digits && /[\p{L}\p{Sc}]/u.test(before + after) ? { before: before.trimStart(), after: after.trimEnd(), least: behind.replace(/[^0]/g, '').length, most: behind.length, groups: digits.includes(',') } : null;
}

/** Amounts in formats that every program knows and that a file does not have to spell out. */
const KNOWN: Record<number, string> = { 5: '$#,##0', 6: '$#,##0', 7: '$#,##0.00', 8: '$#,##0.00', 42: '$#,##0', 44: '$#,##0.00' };

/** How each style shows its numbers. The numbers below 164 are formats that every program knows. */
function stylesIn(xml: string): Shown[] {
  const own = new Map(elements(xml, 'numFmt').map(({ attrs }) => [Number(attribute(attrs, 'numFmtId')), attribute(attrs, 'formatCode') ?? '']));
  return elements(elements(xml, 'cellXfs')[0]?.inner ?? '', 'xf').map(({ attrs }) => {
    const id = Number(attribute(attrs, 'numFmtId') ?? 0);
    const code = (own.get(id) ?? '').replace(/"[^"]*"|\\.|\[[^\]]*\]|general/gi, '');
    if (id === 9 || id === 10 || code.includes('%')) return 'share';
    if ((id >= 14 && id <= 22) || (id >= 27 && id <= 36) || (id >= 45 && id <= 47) || (id >= 50 && id <= 58) || /[ydhs]|mm/i.test(code)) return 'date';
    return amountIn(own.get(id) ?? KNOWN[id] ?? '') ?? 'number';
  });
}

const DAY = 86_400_000;
/** Without the noise of numbers that are kept in twos: 0.0123 of 1 is 1.23 %, not 1.2300000000000002 %. */
const tidy = (value: number): string => String(Number(value.toPrecision(14)));

function numberShown(text: string, shown: Shown, from1904: boolean): string {
  const value = Number(text);
  if (!Number.isFinite(value)) return text;
  if (shown === 'share') return `${tidy(value * 100)}%`;
  if (shown === 'date' && value >= 0 && value < 2_958_466) {
    const [day, time] = new Date(Math.round(((from1904 ? 24_107 : 25_569) * -1 + value) * DAY / 1000) * 1000).toISOString().split('T') as [string, string];
    // Below one it is only a time.
    return value < 1 && value > 0 ? time.slice(0, 5) : time.startsWith('00:00:00') ? day : `${day} ${time.slice(0, 5)}`;
  }
  if (typeof shown === 'object') {
    // Commas and points as the person's own Excel has them.
    const digits = new Intl.NumberFormat(undefined, { minimumFractionDigits: shown.least, maximumFractionDigits: shown.most, useGrouping: shown.groups, numberingSystem: 'latn' }).format(Math.abs(value));
    return `${value < 0 ? '-' : ''}${shown.before}${digits}${shown.after}`;
  }
  // The number of an account is longer than what a number here can hold.
  return /^-?\d+$/.test(text) ? text : tidy(value);
}

interface Cell {
  column: number;
  shown: string;
  attrs: string;
  inner: string | undefined;
}
interface Line {
  attrs: string;
  cells: Cell[];
  whole: string;
}

export interface Book {
  /** The cells of the sheet with the most in it, as they are shown. Rows without anything are left out. */
  rows: string[][];
  /** The same of every sheet that is not hidden and has something in it. */
  sheets: { name: string; rows: string[][] }[];
  /**
   * The file again. Its first `keep` rows stay, all others go, and each of `rows` becomes a copy of row `like` in which the columns that are named hold this
   * text. Dates, amounts and choices from a list stay what they are in the copy.
   */
  write: (keep: number, like: number | null, rows: readonly ReadonlyMap<number, string>[]) => Blob;
}

const rowsOf = (lines: readonly Line[]): string[][] => lines.map(({ cells }) => {
  const row: string[] = Array.from({ length: Math.min(16_384, (cells.at(-1)?.column ?? -1) + 1) }, () => '');
  for (const { column, shown } of cells) row[column] = shown.trim();
  return row;
});

const LINKS = 'xl/_rels/workbook.xml.rels';
const KINDS = '[Content_Types].xml';

export async function readBook(file: Uint8Array<ArrayBuffer>): Promise<Book> {
  try {
    const parts = partsOf(file);
    const read = async (name: string): Promise<string> => {
      const part = parts.find((p) => p.name === name.replace(/^\//, ''));
      return part ? textIn(part) : '';
    };
    const [workbook, links] = [await read('xl/workbook.xml'), await read(LINKS)];
    const targets = new Map(elements(links, 'Relationship').map(({ attrs }) => [attribute(attrs, 'Id'), attribute(attrs, 'Target') ?? '']));
    const kinds = await read(KINDS);
    const from1904 = /^(?:1|true)$/.test(attribute(elements(workbook, 'workbookPr')[0]?.attrs ?? '', 'date1904') ?? '');
    const texts = elements(await read('xl/sharedStrings.xml'), 'si').map(({ inner }) => wordsIn(inner));
    const styles = stylesIn(await read('xl/styles.xml'));

    const shownIn = (attrs: string, inner = ''): string => {
      const type = attribute(attrs, 't');
      const value = plain(elements(inner, 'v')[0]?.inner ?? '');
      if (type === 's') return texts[Number(value)] ?? '';
      if (type === 'inlineStr') return wordsIn(inner);
      if (type === 'b') return value === '1' ? 'TRUE' : 'FALSE';
      if (type === 'e') return '';
      return type === 'str' || type === 'd' || !value ? value : numberShown(value, styles[Number(attribute(attrs, 's') ?? 0)] ?? 'number', from1904);
    };
    const linesOf = (xml: string): Line[] => elements(elements(xml, 'sheetData')[0]?.inner ?? '', 'row').flatMap(({ attrs, inner, whole }) => {
      let next = 0;
      const cells = elements(inner ?? '', 'c').map((cell): Cell => {
        const place = attribute(cell.attrs, 'r');
        const column = place ? columnOf(place) : next;
        next = column + 1;
        return { column, shown: shownIn(cell.attrs, cell.inner), attrs: cell.attrs, inner: cell.inner };
      });
      return cells.some((c) => c.shown.trim()) ? [{ attrs, cells, whole }] : [];
    });

    const sheets: { name: string; path: string; xml: string; lines: Line[]; filled: number }[] = [];
    for (const { attrs } of elements(workbook, 'sheet')) {
      if (/hidden/i.test(attribute(attrs, 'state') ?? '')) continue;
      const target = targets.get(attribute(attrs, 'id')) ?? '';
      const path = target.startsWith('/') ? target.slice(1) : `xl/${target}`;
      const xml = await read(path);
      const lines = linesOf(xml);
      sheets.push({ name: attribute(attrs, 'name') ?? '', path, xml, lines, filled: lines.reduce((sum, line) => sum + line.cells.filter((c) => c.shown.trim()).length, 0) });
    }
    if (!sheets.length) throw damaged();
    const { path, xml, lines } = sheets.reduce((best, sheet) => (sheet.filled > best.filled ? sheet : best));
    return {
      rows: rowsOf(lines),
      sheets: sheets.filter(({ filled }) => filled).map((sheet) => ({ name: sheet.name, rows: rowsOf(sheet.lines) })),
      write: (keep, like, rows) => {
        const changed = new Map([[path, refilled(xml, lines.slice(0, keep), like === null ? undefined : lines[like], rows)]]);
        // The order in which formulas are worked out names cells that may hold none any more. Without it a program finds out by itself.
        const order = parts.find((part) => part.name === 'xl/calcChain.xml');
        if (order) for (const [name, text, entry] of [[KINDS, kinds, 'Override'], [LINKS, links, 'Relationship']] as const) changed.set(name, elements(text, entry).filter(({ attrs }) => attrs.includes('calcChain.xml')).reduce((left, { whole }) => left.replace(whole, ''), text));
        return archive(parts.filter((part) => part !== order).map((part) => {
          const text = changed.get(part.name);
          if (text === undefined) return part;
          const body = new TextEncoder().encode(text);
          return { name: part.name, body, packed: false, size: body.length, crc: crcOf(body) };
        }), 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
      },
    };
  } catch (error) {
    // Whatever is wrong inside of it, a person can only do one thing about it.
    throw error instanceof ApiFailure ? error : damaged();
  }
}

/** The sheet with new rows below those that are kept. */
function refilled(xml: string, kept: readonly Line[], like: Line | undefined, rows: readonly ReadonlyMap<number, string>[]): string {
  const [, before, prefix] = /^([\s\S]*?)<((?:\w+:)?)sheetData(?=[\s/>])/.exec(xml)!;
  const data = elements(xml, 'sheetData')[0]!;
  const first = kept.reduce((most, line) => Math.max(most + 1, Number(attribute(line.attrs, 'r') ?? 0)), 0) + 1;
  const tag = (name: string) => `${prefix}${name}`;
  const without = (attrs: string, ...names: string[]) => names.reduce((left, name) => left.replace(new RegExp(`\\s+${name}\\s*=\\s*(?:"[^"]*"|'[^']*')`), ''), attrs).replace(/\/\s*$/, '');
  let last = Math.max(0, ...kept.flatMap((line) => line.cells.map((c) => c.column)));
  const made = rows.map((texts, i) => {
    const number = first + i;
    const old = new Map((like?.cells ?? []).map((c) => [c.column, c]));
    const cells = [...new Set([...old.keys(), ...texts.keys()])].sort((a, b) => a - b).map((column) => {
      last = Math.max(last, column);
      const cell = old.get(column);
      const place = ` r="${lettersOf(column)}${number}"`;
      const text = texts.get(column);
      // What a formula worked out stays. The formula itself would look at other cells from here.
      if (text === undefined) return `<${tag('c')}${place}${without(cell!.attrs, 'r')}>${(cell!.inner ?? '').replace(/<((?:\w+:)?)f(?=[\s/>])[^>]*?(?:\/>|>[\s\S]*?<\/\1f>)/g, '')}</${tag('c')}>`;
      const look = `${place}${cell ? without(cell.attrs, 'r', 't') : ''}`;
      return text ? `<${tag('c')}${look} t="inlineStr"><${tag('is')}><${tag('t')} xml:space="preserve">${written(text)}</${tag('t')}></${tag('is')}></${tag('c')}>` : `<${tag('c')}${look}/>`;
    });
    return `<${tag('row')} r="${number}"${without(like?.attrs ?? '', 'r', 'spans')}>${cells.join('')}</${tag('row')}>`;
  });
  const size = `ref="A1:${lettersOf(last)}${Math.max(1, first + rows.length - 1)}"`;
  return `${before!.replace(/(<(?:\w+:)?dimension\s+)ref="[^"]*"/, (_, start: string) => `${start}${size}`)}<${tag('sheetData')}>${kept.map((line) => line.whole).join('')}${made.join('')}</${tag('sheetData')}>${xml.slice(before!.length + data.whole.length)}`;
}
