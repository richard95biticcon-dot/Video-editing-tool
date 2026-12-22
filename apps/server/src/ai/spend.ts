/** What was paid, one line per charge in spend.jsonl. Lines are only ever added. */
import { appendFile, readFile } from 'node:fs/promises';
import { makeId, type SpendEntry, type SpendSummary } from '@cutroom/core';
import { ServerError, type Spend } from '../contracts';

export interface SpendOptions {
  budget(): number | null;
  /** What unfinished jobs are expected to cost, so ten jobs started together cannot pass the limit together. */
  pending(exceptJobId?: string): number;
  changed(summary: SpendSummary): void;
}

export const usd = (amount: number): string => `$${amount.toFixed(amount !== 0 && Math.abs(amount) < 0.1 ? 3 : 2)}`;

const isEntry = (value: unknown): value is SpendEntry => {
  const entry = value as Partial<SpendEntry> | null;
  return typeof entry?.at === 'number' && typeof entry.usd === 'number' && typeof entry.provider === 'string';
};

export class SpendLedger implements Spend {
  private queue: Promise<unknown> = Promise.resolve();

  private constructor(
    private readonly path: string,
    private readonly entries: SpendEntry[],
    private readonly options: SpendOptions,
  ) {}

  static async open(path: string, options: SpendOptions): Promise<SpendLedger> {
    const text = await readFile(path, 'utf8').catch((error: NodeJS.ErrnoException) => {
      if (error.code === 'ENOENT') return '';
      throw error;
    });
    const entries = text.split('\n').flatMap((line) => {
      try {
        const entry: unknown = JSON.parse(line);
        return isEntry(entry) ? [entry] : [];
      } catch {
        return []; // Blank, or the last line of a write that a power cut stopped.
      }
    });
    if (text && !text.endsWith('\n')) await appendFile(path, '\n');
    return new SpendLedger(path, entries, options);
  }

  /** Pass an id when the same charge could be reported twice, for example by a job that carries on after a restart. */
  record(entry: Omit<SpendEntry, 'id' | 'at'>, id: string = makeId('txn')): Promise<void> {
    const done = this.queue.then(async () => {
      if (this.entries.some((known) => known.id === id)) return;
      const full: SpendEntry = { id, at: Date.now(), ...entry };
      await appendFile(this.path, `${JSON.stringify(full)}\n`);
      this.entries.push(full);
      this.options.changed(this.summary());
    });
    this.queue = done.catch(() => {});
    return done;
  }

  /** `jobId` names the job that asks, when it is already among the unfinished ones. */
  check(amount: number, jobId?: string): void {
    const budget = this.options.budget();
    if (budget === null || amount <= 0) return;
    const { month } = this.summary();
    const pending = this.options.pending(jobId);
    if (month + pending + amount <= budget) return;
    const running = pending > 0 ? ` and ${usd(pending)} in jobs that are still running` : '';
    throw new ServerError(
      'budget',
      `This would pass your monthly limit of ${usd(budget)}. You have used ${usd(month)} this month${running}, and this costs about ${usd(amount)}.`,
      'Raise the monthly limit in Settings, or pick a cheaper model.',
      402,
    );
  }

  /** Providers and projects are counted over the current month, like the limit they are compared with. */
  summary(now = new Date()): SpendSummary {
    const day = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    const start = new Date(now.getFullYear(), now.getMonth(), 1).getTime();
    const out: SpendSummary = { today: 0, month: 0, byProvider: {}, byProject: {}, monthlyBudget: this.options.budget() };
    for (const entry of this.entries) {
      if (entry.at < start) continue;
      out.month += entry.usd;
      if (entry.at >= day) out.today += entry.usd;
      out.byProvider[entry.provider] = (out.byProvider[entry.provider] ?? 0) + entry.usd;
      if (entry.projectId) out.byProject[entry.projectId] = (out.byProject[entry.projectId] ?? 0) + entry.usd;
    }
    return out;
  }

  /** Whether a job has already been paid for. What it does from then on costs nothing more. */
  has(jobId: string): boolean {
    return this.entries.some((entry) => entry.jobId === jobId);
  }

  newest(count: number): SpendEntry[] {
    return this.entries.slice(-count).reverse();
  }
}
