/** Tables from elsewhere: a CSV or Excel file, or cells copied from a spreadsheet. */
import { readCells, separatorOf, writeCells } from '@cutroom/core';
import { ApiFailure } from './api';
import { readBook } from './xlsx';

export interface Table {
  columns: string[];
  /** Every row by the names of the columns. */
  rows: Record<string, string>[];
}

/** A number, a price, a colour, an address or a file: what stands in a column, and is never the name of one. */
const VALUE = /^[^\p{L}]*\d[^\p{L}]*$|^https?:|^www\.|\.\w{3,4}$/iu;
/** Which row names the columns. Above the table itself many sheets have a line about it: "Price list, valid from 1 January". */
export function headAt(rows: readonly (readonly string[])[]): number {
  const filled = rows.map((row) => row.filter((cell) => cell.trim()));
  const width = Math.max(0, ...filled.map((row) => row.length));
  const at = filled.findIndex((row) => row.length > 1 && row.length >= width * 0.6);
  return at > 0 && at < rows.length - 1 && !filled[at]!.some((cell) => VALUE.test(cell.trim())) ? at : 0;
}

/** Columns without a name, and names that come up twice, get one of their own. */
export function readTable(text: string): Table {
  const cells = readCells(text);
  const [head = [], ...body] = cells.slice(headAt(cells));
  const filled = Array.from({ length: Math.max(0, head.length, ...body.map((r) => r.length)) }, (_, i) => i).filter((i) => head[i] || body.some((r) => r[i]));
  const columns: string[] = [];
  for (const i of filled) {
    const name = head[i] || `Column ${i + 1}`;
    let own = name;
    for (let n = 2; columns.includes(own); n++) own = `${name} ${n}`;
    columns.push(own);
  }
  return { columns, rows: body.map((row) => Object.fromEntries(columns.map((column, i) => [column, row[filled[i]!] ?? '']))) };
}

/** The endings of files that can hold a table, for choosing one. */
export const TABLES = '.csv,.tsv,.txt,.xlsx,text/csv';

/** Whether a document is a table. A plain text can hold one, but mostly it is a letter. */
export const isTable = (name: string): boolean => /\.(csv|tsv|xlsx)$/i.test(name);

export const isBook = (bytes: Uint8Array): boolean => bytes[0] === 0x50 && bytes[1] === 0x4b;

/** The text of a file, for an Excel file what a CSV file of it would hold. */
export async function readTextFile(file: Blob): Promise<string> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  return isBook(bytes) ? writeCells((await readBook(bytes)).rows) : lettersIn(bytes);
}

/** A sheet that is handed back with other rows, in the kind of file it came in. */
export interface Sheet {
  /** The name of its file. Empty for cells that were pasted. */
  name: string;
  rows: string[][];
  /** Its first `keep` rows stay, all others go, and each of `rows` is a copy of row `like` in which the columns that are named hold this text. */
  write: (keep: number, like: number | null, rows: readonly ReadonlyMap<number, string>[]) => Blob;
}

export async function readSheet(file: File): Promise<Sheet> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  return { name: file.name, ...(isBook(bytes) ? await readBook(bytes) : cellsOf(lettersIn(bytes), wayOf(bytes))) };
}

/** Cells copied out of a spreadsheet become a file that every program opens. */
export const pastedSheet = (text: string): Sheet => ({ name: '', ...cellsOf(text, MARKED, ',') });

type Way = (text: string) => Uint8Array<ArrayBuffer>;
const utf8: Way = (text) => new TextEncoder().encode(text);
/** Without this mark Excel takes letters such as é for something else. */
const MARKED: Way = (text) => utf8(`\ufeff${text}`);
const utf16 = (little: boolean): Way => (text) => {
  const view = new DataView(new ArrayBuffer(2 * text.length + 2));
  [0xfeff, ...Array.from({ length: text.length }, (_, i) => text.charCodeAt(i))].forEach((letter, i) => view.setUint16(2 * i, letter, little));
  return new Uint8Array(view.buffer);
};

/** How the letters of a file are written. The old code pages lack most signs, so what came in one goes out in UTF-8. */
function wayOf(bytes: Uint8Array): Way {
  if (bytes[0] === 0xff && bytes[1] === 0xfe) return utf16(true);
  if (bytes[0] === 0xfe && bytes[1] === 0xff) return utf16(false);
  const marked = bytes[0] === 0xef && bytes[1] === 0xbb;
  return !marked && isUtf8(bytes) ? utf8 : MARKED;
}

function cellsOf(text: string, way: Way, separator = separatorOf(text)): Pick<Sheet, 'rows' | 'write'> {
  const all = readCells(text);
  const width = Math.max(0, ...all.map((row) => row.length));
  return {
    rows: all,
    write: (keep, like, rows) => {
      const made = rows.map((texts) => Array.from({ length: Math.max(width, ...[...texts.keys()].map((c) => c + 1)) }, (_, column) => texts.get(column) ?? (like === null ? '' : (all[like]![column] ?? ''))));
      return new Blob([way(`${writeCells([...all.slice(0, keep), ...made], { separator, exact: true })}\r\n`)], { type: 'text/csv' });
    },
  };
}

function isUtf8(bytes: Uint8Array): boolean {
  try {
    new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    return true;
  } catch {
    return false;
  }
}

/** Excel saves CSV in the old code page of the computer, and Google Ads exports in UTF-16. */
export function lettersIn(bytes: Uint8Array): string {
  const starts = (...first: number[]) => first.every((byte, i) => bytes[i] === byte);
  if (starts(0xd0, 0xcf)) throw new ApiFailure('unsupported', 'That is an Excel file of the old kind.', 'Save it as .xlsx or CSV, or select its cells and paste them here.', 0);
  if (starts(0xff, 0xfe)) return new TextDecoder('utf-16le').decode(bytes);
  if (starts(0xfe, 0xff)) return new TextDecoder('utf-16be').decode(bytes);
  if (bytes.includes(0)) throw new ApiFailure('unsupported', 'That is not a table.', 'It takes a CSV or Excel file, or cells pasted from a spreadsheet.', 0);
  return new TextDecoder(isUtf8(bytes) ? 'utf-8' : 'windows-1252').decode(bytes);
}
