/**
 * Numbers the way people write them: "€1.2K", "3 out of 4", "12,5 %". A chart has to know what they are worth beside each
 * other, and still shows them as they were written. Lines and pasted cells become the rows of a chart here.
 */
import { decimalMark, readCells } from '../cells';
import type { CardFields } from './fields';

export interface Figure {
  /** As it was written. */
  text: string;
  /** What it is worth beside others: "1.2K" is 1200, "3 out of 4" is 75, and lengths of time are in seconds. */
  value: number;
  /** What it counts, for telling whether two of them can be compared. Empty when it does not say. */
  unit: string;
  /** How much of a whole it is, 0 to 1. Null when it is not a part of anything. */
  share: number | null;
  /** The number the digits make, and how it is written. */
  digits: number;
  places: number;
  point: string;
  group: string;
  /** What stands before and after the digits. */
  lead: string;
  tail: string;
}

/** Words that change what a number is worth. */
const WORTH = new Map(([
  [1e3, '', 'k thousand tsd tausend'], [1e6, '', 'm mn mio million millions millionen'], [1e9, '', 'b bn billion billions mrd milliarde milliarden'],
  [0.001, 'time', 'ms'], [1, 'time', 's sec secs second seconds sek sekunde sekunden'], [60, 'time', 'min mins minute minutes minuten'], [3600, 'time', 'h hr hrs hour hours std stunde stunden'],
  [86_400, 'time', 'd day days tag tage'], [604_800, 'time', 'week weeks woche wochen'], [2_629_800, 'time', 'month months monat monate'], [31_557_600, 'time', 'y yr yrs year years jahr jahre'],
] as const).flatMap(([factor, unit, words]) => words.split(' ').map((word) => [word, { factor, unit }] as const)));

const MONEY = '(?:(?:US|CA|AU|NZ|HK|R)?[$€£¥₹]|(?:USD|EUR|GBP|CHF|JPY|CAD|AUD|SEK|NOK|DKK|PLN|INR|BRL|kr)\\b\\.?)';
const DIGITS = "\\d+(?:[.,'’\\u00a0\\u202f]\\d+)*";
const OF = '(?:\\s?/\\s?|\\s(?:out of|of|in|von|aus)\\s)\\d+';
const SIGN = `\\s?(?:[%‰°×]|x(?!\\p{L})|${MONEY})`;
const WORD = "[\\p{L}²³][\\p{L}\\p{M}²³/.'’-]*";

/** A cell with nothing in it but a number and what it counts. Brackets are around blanks that have to be filled in. */
const CELL = new RegExp(`^\\s*([[(]?[~≈<>≤≥#]?\\s?[+\\-−–]?\\s?${MONEY}?\\s?[+\\-−–]?)(\\d{1,3}(?: \\d{3})+(?:[.,]\\d+)?|${DIGITS})((?:${OF})?(?:${SIGN})?(?:\\s?/?${WORD}(?:\\s${WORD}){0,3})?[\\])]?)\\s*$`, 'iu');

/** In a line of text a sign belongs to the number only when it touches it. Otherwise it is a dash. */
const FIGURE = `[~≈<>≤≥]?[+\\-−–]?(?:${MONEY}\\s?)?[+\\-−–]?${DIGITS}(?:${OF})?(?:${SIGN})?`;
const COUNTS = `(?:\\s?(?:${[...WORTH.keys()].join('|')})(?!\\p{L}))?`;
const AT_END = new RegExp(`^(.*?)(?:^|[\\s:=])(\\(?)(${FIGURE}(?:\\s?/?${WORD})?)(\\)?)$`, 'iu');
const AT_START = new RegExp(`^(${FIGURE}${COUNTS})(?:\\s*[:=,]\\s*|\\s+(?:[–—-]\\s+)?)(\\S.*)$`, 'iu');
const INSIDE = new RegExp(`^(.*?)(?:^|[\\s:=(])(${FIGURE}${COUNTS})(?=[\\s,;:.)]|$)(.*)$`, 'iu');

/** Numbers that belong together, such as those of one column: one of them can give away what a comma means in all of them. Null for anything else. */
export function readFigures(cells: readonly string[]): (Figure | null)[] {
  const split = cells.map((cell) => CELL.exec(cell));
  const point = decimalMark(split.flatMap((parts) => parts?.[2] ?? []));
  return cells.map((text, i) => {
    const [, lead, number, tail] = split[i] ?? [];
    return lead === undefined || !number || tail === undefined ? null : figure(text.trim(), lead, number, tail, point);
  });
}
export const readFigure = (text: string): Figure | null => readFigures([text])[0]!;

function figure(text: string, lead: string, number: string, tail: string, mark: string | null): Figure | null {
  const at = mark ? number.lastIndexOf(mark) : -1;
  const [whole, part] = at < 0 ? [number, ''] : [number.slice(0, at), number.slice(at + 1)];
  const digits = Number(`${whole.replace(/\D/g, '')}.${part || 0}`);
  const of = Number(/^\D*(\d+)/.exec(tail)?.[1] ?? 0);
  // "24/7" is not a part of anything.
  if (of && digits > of) return null;
  const share = of ? digits / of : tail.trimStart().startsWith('%') ? digits / 100 : null;
  // "5/month" are five, not months.
  const { factor = 1, unit = '' } = WORTH.get(/^\s?(\p{L}+)/u.exec(tail)?.[1]!.toLowerCase() ?? '') ?? {};
  const counts = tail.toLowerCase().replace(/^\s?\p{L}+/u, (word) => (WORTH.has(word.trim()) ? '' : word)).replace(/[^\p{L}$€£¥₹°×/ ]/gu, '').trim();
  const money = new RegExp(MONEY, 'iu').exec(lead)?.[0] ?? '';
  return {
    text, digits, share, lead, tail, places: part.length, point: part ? mark! : '', group: /\D/.exec(whole)?.[0] ?? '',
    value: (/[-−–]/.test(lead) ? -1 : 1) * (share === null ? digits * factor : share * 100),
    unit: share === null ? unit || money.toLowerCase() || counts : '%',
  };
}

/** A number on its way up from nothing, written like the number it ends as. Nothing counts up to one. */
export function counted({ text, lead, tail, digits, places, point, group }: Figure, share: number): string {
  if (share >= 1 || (!places && digits <= 1)) return text;
  const [whole = '', part = ''] = (digits * share).toFixed(places).split('.');
  return `${lead}${whole.replace(/\B(?=(\d{3})+$)/g, group)}${point}${part}${tail}`;
}

// ---------------------------------------------------------------------------------------------------------------------
// Rows

export interface ChartRow {
  label: string;
  /** The one that matters. */
  picked: boolean;
  /** One for each column of numbers. Null where nothing was written: for a line that is a gap. */
  figures: (Figure | null)[];
}

export interface Chart {
  /** The columns of numbers. Without a first row that names them, their names are empty. */
  columns: { name: string; picked: boolean }[];
  rows: ChartRow[];
  /** Lines without any number. */
  left: string[];
}

const starred = (text: string): boolean => text.includes('*');
const tidy = (text: string): string => text.replace(/\*/g, '').replace(/\s+/g, ' ').replace(/^[\s:=,;|–—-]+|[\s:=,;|–—-]+$/g, '');
const isYear = (text: string): boolean => /^(?:19|20)\d\d$/.test(text.trim());

/** "Ours 62%", "62% said yes" and "Ours: 62% (of 214)" as what it is about and its number. */
function splitLine(line: string): [label: string, number: string] | null {
  const text = line.replace(/\*/g, '').replace(/^\s*[-•·–]\s+/, '').trim();
  const [end, start] = [AT_END.exec(text), AT_START.exec(text)];
  // "12 mugs" is a number of mugs. "Week 1 120" is the number of a week.
  if (end && Boolean(end[2]) === Boolean(end[4]) && (end[1] || !start)) return [tidy(end[1]!), end[3]!];
  if (start) return [tidy(start[2]!), start[1]!];
  const inside = INSIDE.exec(text);
  return inside && [tidy(`${tidy(inside[1]!)} ${inside[3]!.replace(/^[\s,;:]+/, '')}`), inside[2]!];
}

/** Whether every comma stands between two cells. In "Revenue 1,234" it does not, and in "2024,120" it does. */
function hasCommas(lines: string[]): boolean {
  if (lines.length < 2) return false;
  return lines.every((line, i) => {
    const [first = '', ...rest] = line.split(',');
    return rest.length > 0 && (!i || rest.every((cell) => !cell.trim() || CELL.test(cell))) && (isYear(first) || !/\d$/.test(first.trim()) || /^\s*\D/.test(rest[0]!));
  });
}

function fromCells(cells: string[][]): Chart {
  const width = Math.max(...cells.map((row) => row.length));
  const column = (at: number) => cells.map((row) => (row[at] ?? '').replace(/\*/g, '').trim());
  const all = Array.from({ length: width }, (_, at) => {
    const texts = column(at);
    const filled = texts.filter(Boolean).length;
    return { at, texts, number: filled > 0 && texts.filter((text) => CELL.test(text)).length >= filled / 2 };
  });
  const [head, only] = cells as [string[], string[] | undefined];
  const across = all.filter(({ texts }) => texts[0] && texts[1] && CELL.test(texts[1]));
  // One row of numbers under a row of names is a chart that lies on its side.
  if (cells.length === 2 && across.length > 1 && across.every(({ texts }) => !CELL.test(texts[0]!) || isYear(texts[0]!))) {
    const figures = readFigures(across.map(({ texts }) => texts[1]!));
    return { columns: [{ name: '', picked: false }], left: [], rows: across.map(({ at, texts }, i) => ({ label: tidy(texts[0]!), picked: starred(head[at]!) || starred(only![at]!), figures: [figures[i]!] })) };
  }
  const names = all.find((c) => !c.number && c.texts.some(Boolean)) ?? all[0]!;
  const after = all.filter((c) => c.number && c.at > names.at);
  const numbers = after.length ? after : all.filter((c) => c.number && c.at < names.at);
  const isHead = cells.length > 1 && (numbers.every(({ texts }) => !CELL.test(texts[0]!)) || (numbers.length > 1 && numbers.every(({ texts }) => isYear(texts[0]!) && !isYear(texts[1]!))));
  const body = cells.slice(isHead ? 1 : 0);
  const read = numbers.map(({ at }) => readFigures(body.map((row) => (row[at] ?? '').replace(/\*/g, ''))));
  const lines = body.map((row, i): ChartRow => ({ label: tidy(row[names.at] ?? ''), picked: row.some(starred), figures: read.map((figures) => figures[i]!) }));
  const has = (row: ChartRow) => row.figures.some(Boolean);
  // A month in which nothing was measured keeps its place between two others.
  const between = (i: number) => numbers.every(({ at }) => !body[i]![at]) && lines.slice(0, i).some(has) && lines.slice(i).some(has);
  return {
    columns: numbers.map(({ at, texts }) => ({ name: isHead ? tidy(texts[0]!) : '', picked: isHead && starred(head[at] ?? '') })),
    rows: lines.filter((row, i) => has(row) || between(i)), left: lines.filter((row, i) => !has(row) && !between(i)).map((row) => row.label),
  };
}

function fromLines(lines: string[]): Chart {
  const split = lines.map(splitLine);
  const figures = readFigures(split.map((parts) => parts?.[1] ?? ''));
  const rows = lines.map((line, i): ChartRow => ({ label: split[i]?.[0] ?? tidy(line), picked: starred(line), figures: [figures[i]!] }));
  return { columns: [{ name: '', picked: false }], rows: rows.filter((row) => row.figures[0]), left: rows.filter((row) => !row.figures[0]).map((row) => row.label) };
}

/** What was typed line by line, or pasted from a spreadsheet or a CSV file. */
export function readChart(text: string): Chart {
  const lines = text.split(/\r\n?|\n/).filter((line) => line.trim());
  const cells = /\t|;|"/.test(text) || hasCommas(lines) ? readCells(text) : [];
  return cells.some((row) => row.length > 1) ? fromCells(cells) : fromLines(lines);
}

const charts = new WeakMap<CardFields, Chart>();
/** The rows of a chart. Every frame asks for them. */
export function chartOf(card: CardFields): Chart {
  let chart = charts.get(card);
  if (!chart) charts.set(card, (chart = readChart(card.text('data'))));
  return chart;
}

/** What bars and rings are made of: the rows with a number in the first column. */
export const partsOf = (card: CardFields): { label: string; picked: boolean; figure: Figure }[] =>
  chartOf(card).rows.flatMap(({ label, picked, figures: [figure] }) => (figure ? [{ label, picked, figure }] : []));

// ---------------------------------------------------------------------------------------------------------------------
// What a chart cannot show

/** A ring with more parts than this cannot be read at a glance, and neither can more lines than that. */
const MOST = { parts: 6, lines: 3 };

const quoted = (texts: string[]): string => texts.map((text) => `"${text}"`).join(texts.length > 2 ? ', ' : ' and ');

/** What of the numbers is not shown, or would be misleading, and what to do about it. Null when all is well. */
export function chartTrouble(card: CardFields, kind: 'bars' | 'line' | 'ring'): string | null {
  const { columns, rows, left: unread } = chartOf(card);
  const figures = kind === 'line' ? rows.flatMap((row) => row.figures.slice(0, MOST.lines).flatMap((figure) => figure ?? [])) : partsOf(card).map((part) => part.figure);
  const left = [...unread, ...(kind === 'line' ? [] : rows.filter((row) => !row.figures[0]).map((row) => row.label))].filter(Boolean);
  if (!figures.length) return 'It needs numbers: a name and a number on every line, for example "Ours 62%".';
  const units = [...new Map(figures.filter((f) => f.unit).map((f) => [f.unit, f.text])).values()];
  if (units.length > 1) return `${quoted(units.slice(0, 2))} are different things, so their sizes say nothing beside each other. Give all numbers the same unit.`;
  if (kind === 'ring') {
    const whole = figures.reduce((sum, f) => sum + (f.share ?? 0), 0);
    if (figures.some((f) => f.value < 0)) return 'A ring shows parts of a whole, and one of these is less than nothing. Use a bar chart.';
    if (figures.length === 1 && figures[0]!.share === null) return `Say of how many: "62%" or "3 out of 4". On its own, "${figures[0]!.text}" is a counting number.`;
    if (whole > 1.005) return `Together these are ${Math.round(whole * 100)}%, more than a whole. Use a bar chart when people could give several answers.`;
    if (figures.length > MOST.parts) return 'More than six parts are hard to tell apart in a ring. Put the small ones together, or use a bar chart.';
  }
  if (kind === 'line' && rows.length < 2) return 'A line needs at least two numbers, one below the other.';
  if (kind === 'line' ? columns.length > MOST.lines : columns.length > 1) return kind === 'line' ? 'Only the first three columns of numbers are shown.' : `Only ${columns[0]!.name ? `"${columns[0]!.name}"` : 'the first column of numbers'} is shown. A line chart can show several.`;
  return left.length ? `There is no number in ${quoted(left.slice(0, 2))}, so ${left.length > 1 ? 'those lines are' : 'that line is'} left out.` : null;
}

/** The columns a line chart draws, and which of them is the one that matters. */
export function linesOf(card: CardFields): { name: string; at: number; picked: boolean }[] {
  const columns = chartOf(card).columns.slice(0, MOST.lines);
  const first = Math.max(0, columns.findIndex((c) => c.picked));
  return columns.map(({ name }, at) => ({ name, at, picked: at === first }));
}

/** How much of the ring each part takes, 0 to 1. Shares that do not make a whole leave the rest of it empty. */
export function ringParts(card: CardFields): number[] {
  const figures = partsOf(card).map((part) => part.figure);
  const shares = figures.every((f) => f.share !== null) ? figures.map((f) => f.share!) : figures.map((f) => Math.max(0, f.value));
  const sum = shares.reduce((a, b) => a + b, 0) || 1;
  return sum > 1 || figures.some((f) => f.share === null) ? shares.map((share) => share / sum) : shares;
}
