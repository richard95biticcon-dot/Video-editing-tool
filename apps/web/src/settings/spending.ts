/** The sums and names behind the spending page. */
import type { Capability, ProviderId, SpendEntry } from '@cutroom/core';

export interface Share {
  id: string;
  name: string;
  usd: number;
}

/** Dearest first. The small ones at the end are put together. */
export function sharesOf(amounts: Record<string, number | undefined>, nameOf: (id: string) => string, most = 6): Share[] {
  const all = Object.entries(amounts).map(([id, usd = 0]) => ({ id, name: nameOf(id), usd })).filter((s) => s.usd > 0).sort((a, b) => b.usd - a.usd);
  if (all.length <= most) return all;
  const rest = all.slice(most - 1);
  return [...all.slice(0, most - 1), { id: 'rest', name: `${rest.length} others`, usd: rest.reduce((sum, s) => sum + s.usd, 0) }];
}

const STUDIOS: [prefix: string, name: string][] = [['ads-', 'Ads'], ['clip-', 'Clips']];

/** "text-to-video" is "Video", "clip-moments" is "Clips: moments", "stock-ideas" is "Stock ideas". */
export function purposeName(purpose: string, capabilities: Record<Capability, string>): string {
  const known = capabilities[purpose as Capability];
  if (known) return known;
  const studio = STUDIOS.find(([prefix]) => purpose.startsWith(prefix));
  const words = (studio ? purpose.slice(studio[0].length) : purpose).replace(/[-_]+/g, ' ').trim();
  return studio ? `${studio[1]}: ${words}` : words.replace(/^./, (first) => first.toUpperCase());
}

export type Level = 'ok' | 'close' | 'over';
export const levelOf = (spent: number, limit: number): Level => (spent >= limit ? 'over' : spent >= limit * 0.8 ? 'close' : 'ok');

/** One charge, or several for the same thing shortly after each other, such as the answers in one conversation. */
export interface Line extends Omit<SpendEntry, 'jobId'> {
  count: number;
}

const ONE_SITTING_MS = 30 * 60_000;

export function linesOf(newestFirst: SpendEntry[]): Line[] {
  const lines: Line[] = [];
  for (const { jobId, ...entry } of newestFirst) {
    const last = lines.at(-1);
    const joins = last && !jobId && last.purpose === entry.purpose && last.projectId === entry.projectId && last.modelId === entry.modelId && last.at - entry.at < ONE_SITTING_MS;
    if (joins) Object.assign(last, { usd: last.usd + entry.usd, count: last.count + 1, exact: last.exact && entry.exact });
    else lines.push({ ...entry, count: 1 });
  }
  return lines;
}

export interface Month {
  /** What was spent on each day, from the first to the last of the month. Null: not known, or still to come. */
  days: (number | null)[];
  /** The first day that is known, when the list of charges does not reach back to the beginning. */
  since: number | null;
}

/** The server sends only the newest charges. When they are not all of this month, the day at the cut and those before it are unknown. */
export function monthOf(entries: SpendEntry[], total: number, now: Date): Month {
  const start = new Date(now.getFullYear(), now.getMonth(), 1).getTime();
  const known = entries.filter((e) => e.at >= start);
  const complete = total - known.reduce((sum, e) => sum + e.usd, 0) < 0.005;
  const since = complete || !known.length ? 1 : new Date(Math.min(...known.map((e) => e.at))).getDate() + 1;
  const length = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
  const days = Array.from({ length }, (_, i): number | null => (i + 1 < since || i + 1 > now.getDate() ? null : 0));
  for (const { at, usd } of known) {
    const i = new Date(at).getDate() - 1;
    if (days[i] !== null) days[i] = days[i]! + usd;
  }
  return { days, since: since > 1 ? since : null };
}

/** The next round amount: 1, 2 or 5 with zeros. */
export function roundUp(amount: number): number {
  const unit = 10 ** Math.floor(Math.log10(amount));
  return [1, 2, 5, 10].map((n) => n * unit).find((n) => n >= amount * 0.999)!;
}

export const companyName = (id: ProviderId, providers: { id: ProviderId; name: string }[]): string => providers.find((p) => p.id === id)?.name ?? 'Built in';
