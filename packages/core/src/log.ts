/**
 * Who did what in a project, and when. It is a short list that is saved with the project. The undo, which holds the changes themselves, stays in the
 * browser and only for some days. A step that was taken back is not on it: the list says how the project became what it is.
 */
import type { History, HistoryEntry } from './history';
import type { LogLine } from './types';

/** Older lines than these are forgotten. */
export const LOG_LIMIT = 400;
/** The same thing done again within this time belongs to the same line, in milliseconds. */
const SOON = 5 * 60_000;

/** One line of text, whatever was in it. */
function short(text: string, most: number): string {
  const line = text.replace(/\s+/g, ' ').trim();
  return line.length > most ? `${line.slice(0, most - 1).trimEnd()}…` : line;
}
const titleFrom = (text: string): string => short(text, 160).replace(/^./, (c) => c.toUpperCase());
const nameFrom = (text: string): string => short(text, 60);

/** In the undo the name of another assistant stands in front of what it did. Here it has a place of its own. */
export function asLine({ at, title, actor, by, count, where }: Pick<HistoryEntry, keyof LogLine>): LogLine {
  const plain = by && title.startsWith(`${by}: `) ? title.slice(by.length + 2) : title;
  return { at, title: titleFrom(plain), actor, ...(by ? { by: nameFrom(by) } : {}), ...(count && count > 1 ? { count } : {}), ...(where ? { where: nameFrom(where) } : {}) };
}

/** Moving something ten times in a row is one thing that was done, not ten. */
function joined(lines: readonly LogLine[]): LogLine[] {
  const all: LogLine[] = [];
  for (const line of lines) {
    const last = all.at(-1);
    if (last && last.title === line.title && last.actor === line.actor && last.by === line.by && last.where === line.where && line.at - last.at < SOON) all[all.length - 1] = { ...line, count: (last.count ?? 1) + (line.count ?? 1) };
    else all.push(line);
  }
  return all;
}

/** What is saved with the project, the newest last. */
export const logOf = ({ before = [], past }: Pick<History, 'before' | 'past'>): LogLine[] => joined([...before, ...past.map(asLine)]).slice(-LOG_LIMIT);

/** The lines of a project that is opened. It may come from somebody else, so what makes no sense is left out. */
export function readLog(log: unknown): LogLine[] {
  if (!Array.isArray(log)) return [];
  return log.slice(-LOG_LIMIT).flatMap((line: Partial<LogLine> | null) => {
    const { at, title, actor, by, count, where } = line ?? {};
    if (typeof at !== 'number' || Number.isNaN(new Date(at).getTime()) || typeof title !== 'string' || (actor !== 'human' && actor !== 'ai')) return [];
    return [{ at, title: titleFrom(title), actor, ...(typeof by === 'string' && by.trim() ? { by: nameFrom(by) } : {}), ...(Number.isInteger(count) && count! > 1 ? { count: count! } : {}), ...(typeof where === 'string' && where.trim() ? { where: nameFrom(where) } : {}) }];
  });
}

/** An AI without a name is a function of the app that a person started, such as finding the moments of a recording. */
export const whoDid = ({ actor, by }: Pick<LogLine, 'actor' | 'by'>): string => (actor === 'human' ? 'By hand' : (by ?? 'AI'));

/** The list as a text for a file, day by day. */
export function printLog(name: string, lines: readonly LogLine[]): string {
  const days = new Map<string, string[]>();
  for (const line of lines) {
    const when = new Date(line.at);
    const day = when.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
    const time = when.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
    days.set(day, [...(days.get(day) ?? []), `${time}  ${whoDid(line)}: ${line.title}${line.where ? `, on ${line.where}` : ''}${line.count ? ` (${line.count} changes)` : ''}`]);
  }
  return `${[`${name}: who did what`, ...[...days].map(([day, rows]) => `${day}\n${rows.join('\n')}`)].join('\n\n')}\n`;
}
