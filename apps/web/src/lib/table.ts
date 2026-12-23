/** Tables from elsewhere: a CSV file, or cells copied from a spreadsheet. */
import { readCells } from '@cutroom/core';
import { ApiFailure } from './api';

export interface Table {
  columns: string[];
  /** Every row by the names of the columns. */
  rows: Record<string, string>[];
}

/** The first row names the columns. Columns without a name, and names that come up twice, get one of their own. */
export function readTable(text: string): Table {
  const [head = [], ...body] = readCells(text);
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

/** The text of a file. Excel saves CSV in the old code page of the computer, and Google Ads exports in UTF-16. */
export async function readTextFile(file: Blob): Promise<string> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  const starts = (...first: number[]) => first.every((byte, i) => bytes[i] === byte);
  if (starts(0x50, 0x4b) || starts(0xd0, 0xcf)) throw new ApiFailure('unsupported', 'That is a spreadsheet, not a CSV file.', 'Save it as CSV, or select its cells and paste them here.', 0);
  if (starts(0xff, 0xfe)) return new TextDecoder('utf-16le').decode(bytes);
  if (starts(0xfe, 0xff)) return new TextDecoder('utf-16be').decode(bytes);
  if (bytes.includes(0)) throw new ApiFailure('unsupported', 'That is not a table.', 'It takes a CSV file, or cells pasted from a spreadsheet.', 0);
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder('windows-1252').decode(bytes);
  }
}
