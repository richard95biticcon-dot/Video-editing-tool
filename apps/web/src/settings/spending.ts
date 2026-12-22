/** The sums and names behind the spending page. */
import type { Capability, ProviderId, SpendEntry } from '@cutroom/core';

export interface Share {
  id: string;
  name: string;
  usd: number;
}

/** Largest first. What rounds to nothing is left out, and the small ones at the end are put together. */
export function sharesOf(amounts: Record<string, number | undefined>, nameOf: (id: string) => string, most = 6): Share[] {
  const all = Object.entries(amounts).map(([id, usd = 0]) => ({ id, name: nameOf(id), usd })).filter((s) => s.usd > 0).sort((a, b) => b.usd - a.usd);
  if (all.length <= most) return all;
  const rest = all.slice(most - 1);
  return [...all.slice(0, most - 1), { id: 'rest', name: `${rest.length} others`, usd: rest.reduce((sum, s) => sum + s.usd, 0) }];
}

/** What Claude was asked to do, where a job with a capability has no name for it. */
const PURPOSES: Record<string, string> = { copilot: 'Copilot' };

/** "text-to-video" is "Video", "find-moments" is "Find moments". */
export function purposeName(purpose: string, capabilities: Record<Capability, string>): string {
  const known = capabilities[purpose as Capability] ?? PURPOSES[purpose];
  const words = purpose.replace(/[-_:]+/g, ' ').trim();
  return known ?? (words ? words[0]!.toUpperCase() + words.slice(1) : 'Something');
}

export type Level = 'ok' | 'close' | 'over';
export const levelOf = (spent: number, limit: number): Level => (spent >= limit ? 'over' : spent >= limit * 0.8 ? 'close' : 'ok');

/** Consecutive charges for the same thing, such as the many small answers of one conversation, read better as one line. */
export interface Line extends Pick<SpendEntry, 'at' | 'projectId' | 'modelId' | 'purpose' | 'usd' | 'exact'> {
  provider: ProviderId;
  id: string;
  count: number;
}

const SAME_SITTING_MS = 30 * 60_000;

export function linesOf(entries: SpendEntry[]): Line[] {
  const lines: Line[] = [];
  for (const entry of entries) {
    const last = lines.at(-1);
    const joins = last && !entry.jobId && last.purpose === entry.purpose && last.projectId === entry.projectId && last.modelId === entry.modelId && last.at - entry.at < SAME_SITTING_MS;
    if (joins) Object.assign(last, { usd: last.usd + entry.usd, count: last.count + 1, exact: last.exact && entry.exact });
    else lines.push({ id: entry.id, at: entry.at, projectId: entry.projectId, provider: entry.provider, modelId: entry.modelId, purpose: entry.purpose, usd: entry.usd, exact: entry.exact, count: 1 });
  }
  return lines;
}
