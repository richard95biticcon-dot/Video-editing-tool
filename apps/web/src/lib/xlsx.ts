/** Excel files (.xlsx) without a library: the cells as they are shown, and new rows in a sheet whose file otherwise stays as it was. */
import { ApiFailure } from './api';

/** Letters in one part of the file. A small file can unpack to something enormous. */
const MOST = 60_000_000;

const damaged = () => new ApiFailure('unsupported', 'This Excel file cannot be read.', 'Save it again as .xlsx or as CSV, or select its cells and paste them here.', 0);

// ---------------------------------------------------------------------------------------------------------------------
// The file is a ZIP archive

interface Part {
  name: string;
  /** As it lies in the archive. */
  body: Uint8Array<ArrayBuffer>;
  packed: boolean;
  size: number;
  crc: number;
}

const ENTRY = 0x04034b50;
const LISTED = 0x02014b50;
const END = 0x06054b50;

function partsOf(file: Uint8Array<ArrayBuffer>): Part[] {
  const view = new DataView(file.buffer, file.byteOffset, file.byteLength);
  // The list of contents is found from the end, where a remark of up to 64 KB may stand behind it.
  let end = file.length - 22;
  while (end >= 0 && view.getUint32(end, true) !== END) if (--end < file.length - 65_600) end = -1;
  if (end < 0) throw damaged();
  const parts: Part[] = [];
  let at = view.getUint32(end + 16, true);
  for (let left = view.getUint16(end + 10, true); left > 0; left--) {
    if (view.getUint32(at, true) !== LISTED) throw damaged();
    const [method, nameLength] = [view.getUint16(at + 10, true), view.getUint16(at + 28, true)];
    const local = view.getUint32(at + 42, true);
    const start = local + 30 + view.getUint16(local + 26, true) + view.getUint16(local + 28, true);
    const length = view.getUint32(at + 20, true);
    // Bit 0 of the flags says that it is locked with a password.
    if ((method !== 0 && method !== 8) || view.getUint16(at + 8, true) & 1 || start + length > file.length) throw damaged();
    parts.push({ name: new TextDecoder().decode(file.subarray(at + 46, at + 46 + nameLength)), body: file.subarray(start, start + length), packed: method === 8, size: view.getUint32(at + 24, true), crc: view.getUint32(at + 16, true) });
    at += 46 + nameLength + view.getUint16(at + 30, true) + view.getUint16(at + 32, true);
  }
  return parts;
}

async function textIn(part: Part): Promise<string> {
  const bytes = new Blob([part.body]).stream();
  const reader = (part.packed ? bytes.pipeThrough(new DecompressionStream('deflate-raw')) : bytes).pipeThrough(new TextDecoderStream()).getReader();
  let text = '';
  for (;;) {
    const { done, value } = await reader.read();
    if (done) return text;
    text += value;
    if (text.length > MOST) {
      await reader.cancel();
      throw new ApiFailure('unsupported', 'This Excel file holds more than can be read here.', 'Keep only the rows you need, and save it again.', 0);
    }
  }
}

function crcOf(bytes: Uint8Array): number {
  let crc = ~0;
  for (const byte of bytes) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit++) crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
  }
  return ~crc >>> 0;
}

/** The archive again. What did not change is taken over as it was packed. */
function archive(parts: readonly Part[]): Blob {
  const pieces: Uint8Array<ArrayBuffer>[] = [];
  const list: Uint8Array<ArrayBuffer>[] = [];
  let at = 0;
  const head = (length: number, write: (view: DataView) => void): Uint8Array<ArrayBuffer> => {
    const bytes = new Uint8Array(length);
    write(new DataView(bytes.buffer));
    return bytes;
  };
  for (const { name, body, packed, size, crc } of parts) {
    const letters = new TextEncoder().encode(name);
    /** What both places say about it: version 2.0, names in UTF-8, how it is packed, and the first day this kind of file knows. */
    const facts = (view: DataView, from: number) => {
      view.setUint16(from, 20, true);
      view.setUint16(from + 2, 0x0800, true);
      view.setUint16(from + 4, packed ? 8 : 0, true);
      view.setUint16(from + 8, 0x21, true);
      view.setUint32(from + 10, crc, true);
      view.setUint32(from + 14, body.length, true);
      view.setUint32(from + 18, size, true);
      view.setUint16(from + 22, letters.length, true);
    };
    pieces.push(head(30, (view) => (view.setUint32(0, ENTRY, true), facts(view, 4))), letters, body);
    const start = at;
    list.push(head(46, (view) => (view.setUint32(0, LISTED, true), view.setUint16(4, 20, true), facts(view, 6), view.setUint32(42, start, true))), letters);
    at += 30 + letters.length + body.length;
  }
  const length = list.reduce((sum, piece) => sum + piece.length, 0);
  const end = head(22, (view) => (view.setUint32(0, END, true), view.setUint16(8, parts.length, true), view.setUint16(10, parts.length, true), view.setUint32(12, length, true), view.setUint32(16, at, true)));
  return new Blob([...pieces, ...list, end], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
}

// ---------------------------------------------------------------------------------------------------------------------
// What is written in it

/** Made once for each name: a sheet has a hundred thousand cells. */
const patterns = (make: (name: string) => RegExp) => {
  const made = new Map<string, RegExp>();
  return (name: string): RegExp => made.get(name) ?? made.set(name, make(name)).get(name)!;
};
const elementOf = patterns((name) => new RegExp(`<((?:\\w+:)?)${name}(?=[\\s/>])([^>]*?)(?:/>|>([\\s\\S]*?)</\\1${name}\\s*>)`, 'g'));
const attributeOf = patterns((name) => new RegExp(`(?:^|\\s)(?:\\w+:)?${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`));

/** Elements by name, wherever they stand, with or without a prefix. `inner` is undefined for one that is empty. */
const elements = (xml: string, name: string): { attrs: string; inner: string | undefined; whole: string }[] =>
  [...xml.matchAll(elementOf(name))].map(([whole, , attrs, inner]) => ({ attrs: attrs!, inner, whole }));
const attribute = (attrs: string, name: string): string | undefined => {
  const found = attributeOf(name).exec(attrs);
  return found ? plain(found[1] ?? found[2]!) : undefined;
};

const NAMED: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
/** Excel writes signs that no XML may hold as "_x000D_". */
const plain = (text: string): string =>
  text.replace(/&(?:#x([0-9a-f]{1,6})|#(\d{1,7})|(\w+));/gi, (whole, hex?: string, decimal?: string, name?: string) => (name ? (NAMED[name] ?? whole) : String.fromCodePoint(Math.min(0x10ffff, hex ? parseInt(hex, 16) : Number(decimal))))).replace(/_x([0-9a-f]{4})_/gi, (_, code: string) => String.fromCharCode(parseInt(code, 16)));
const written = (text: string): string => text.replace(/(?![\t\n])[\p{Cc}\uFFFE\uFFFF]/gu, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** What is written in all pieces of a text. How a name is read aloud, as Japanese sheets have it, is left out. */
const wordsIn = (xml = ''): string => elements(xml.replace(/<((?:\w+:)?)rPh\b[\s\S]*?<\/\1rPh>/g, ''), 't').map(({ inner = '' }) => plain(inner)).join('');

/** "B" is the second column, 1. */
const columnOf = (place: string): number => [.../^[A-Z]*/.exec(place)![0]].reduce((sum, letter) => sum * 26 + letter.charCodeAt(0) - 64, 0) - 1;
const lettersOf = (column: number): string => (column < 26 ? '' : lettersOf(Math.floor(column / 26) - 1)) + String.fromCharCode(65 + (column % 26));

type Shown = 'number' | 'share' | 'date';
/** How each style shows its numbers. The numbers below 164 are formats that every program knows. */
function stylesIn(xml: string): Shown[] {
  const own = new Map(elements(xml, 'numFmt').map(({ attrs }) => [Number(attribute(attrs, 'numFmtId')), attribute(attrs, 'formatCode') ?? '']));
  return elements(elements(xml, 'cellXfs')[0]?.inner ?? '', 'xf').map(({ attrs }) => {
    const id = Number(attribute(attrs, 'numFmtId') ?? 0);
    const code = (own.get(id) ?? '').replace(/"[^"]*"|\\.|\[[^\]]*\]|general/gi, '');
    if (id === 9 || id === 10 || code.includes('%')) return 'share';
    return (id >= 14 && id <= 22) || (id >= 27 && id <= 36) || (id >= 45 && id <= 47) || (id >= 50 && id <= 58) || /[ydhs]|mm/i.test(code) ? 'date' : 'number';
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
  /**
   * The file again. Its first `keep` rows stay, all others go, and each of `rows` becomes a copy of row `like` in which the columns that are named hold this
   * text. Dates, amounts and choices from a list stay what they are in the copy.
   */
  write: (keep: number, like: number | null, rows: readonly ReadonlyMap<number, string>[]) => Blob;
}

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

    const sheets: { path: string; xml: string; lines: Line[]; filled: number }[] = [];
    for (const { attrs } of elements(workbook, 'sheet')) {
      if (/hidden/i.test(attribute(attrs, 'state') ?? '')) continue;
      const target = targets.get(attribute(attrs, 'id')) ?? '';
      const path = target.startsWith('/') ? target.slice(1) : `xl/${target}`;
      const xml = await read(path);
      const lines = linesOf(xml);
      sheets.push({ path, xml, lines, filled: lines.reduce((sum, line) => sum + line.cells.filter((c) => c.shown.trim()).length, 0) });
    }
    if (!sheets.length) throw damaged();
    const { path, xml, lines } = sheets.reduce((best, sheet) => (sheet.filled > best.filled ? sheet : best));
    return {
      rows: lines.map(({ cells }) => {
        const row: string[] = Array.from({ length: Math.min(16_384, (cells.at(-1)?.column ?? -1) + 1) }, () => '');
        for (const { column, shown } of cells) row[column] = shown.trim();
        return row;
      }),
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
        }));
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
