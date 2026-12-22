/** Tables from elsewhere: a CSV file, or cells copied from a spreadsheet. */
import { ApiFailure } from './api';

export interface Table {
  columns: string[];
  /** Every row by the names of the columns. */
  rows: Record<string, string>[];
}

/** The mark most lines agree on. A comma inside of a sentence or a price does not come up equally often in all of them. */
function separatorOf(text: string): string {
  const lines = text.split('\n', 40).map((line) => line.replace(/"[^"]*"/g, ''));
  const agree = (mark: string): number => {
    const votes = new Map<number, number>();
    for (const n of lines.map((line) => line.split(mark).length)) if (n > 1) votes.set(n, (votes.get(n) ?? 0) + 1);
    return Math.max(0, ...votes.values());
  };
  return ['\t', ';', ','].reduce((best, mark) => (agree(mark) > agree(best) ? mark : best));
}

/** Splits into rows and cells. Quotes may hold separators and line breaks. Empty rows are left out. */
export function readCells(text: string): string[][] {
  const separator = separatorOf(text);
  const rows: string[][] = [[]];
  let cell = '';
  let quoted = false;
  const end = () => {
    rows.at(-1)!.push(cell.trim());
    cell = '';
  };
  for (let i = 0; i < text.length; i++) {
    const c = text[i]!;
    if (quoted) {
      if (c !== '"') cell += c;
      else if (text[i + 1] === '"') cell += text[++i];
      else quoted = false;
    } else if (c === '"' && !cell.trim()) quoted = true;
    else if (c === separator) end();
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      end();
      rows.push([]);
    } else if (c !== '\ufeff') cell += c;
  }
  end();
  return rows.filter((row) => row.some(Boolean));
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
