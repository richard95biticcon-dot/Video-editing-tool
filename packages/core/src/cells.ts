/** Cells and numbers of tables: a CSV file, or what was copied out of a spreadsheet. */

/** The mark most lines agree on. A comma inside of a sentence or a price does not come up equally often in all of them. */
export function separatorOf(text: string): string {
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

/** A spreadsheet would work these out instead of showing them: "-20% today", "=", "@handle". A number is no such thing. */
const LIKE_A_FORMULA = /^(?:[=@+]|-(?![\d.,]+$))/;

/** Rows and cells as the text of a CSV file. `exact` is for one that another program takes in, where a space in front would count. */
export const writeCells = (rows: readonly (readonly string[])[], { separator = ',', exact = false } = {}): string =>
  rows.map((row) => row.map((cell) => {
    const shown = !exact && LIKE_A_FORMULA.test(cell) ? ` ${cell}` : cell;
    return /[",;\t\r\n]/.test(shown) ? `"${shown.replaceAll('"', '""')}"` : shown;
  }).join(separator)).join('\r\n');

/** The mark in front of the decimals. One that is followed by anything but three digits gives it away. Null when none does. */
export function decimalMark(cells: readonly string[]): '.' | ',' | null {
  let votes = 0;
  for (const cell of cells) {
    const [, mark, after] = /([.,])(\d+)\D*$/.exec(cell) ?? [];
    if (!mark || !after || cell.split(mark).length > 2) continue;
    const both = cell.includes(mark === '.' ? ',' : '.');
    if (both || after.length !== 3 || /^\D*0[.,]/.test(cell)) votes += mark === '.' ? 1 : -1;
  }
  return votes > 0 ? '.' : votes < 0 ? ',' : null;
}
