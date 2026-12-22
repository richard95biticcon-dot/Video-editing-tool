import type { SpendSummary } from '@cutroom/core';
import { appendFileSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { tempDir } from '../testing';
import { SpendLedger, usd } from './spend';

const charge = { projectId: 'prj_1', provider: 'fal', modelId: 'fal/x', purpose: 'music', exact: false } as const;

async function open(path = join(tempDir('spend'), 'spend.jsonl'), { budget = null as number | null, pending = 0 } = {}) {
  const told: SpendSummary[] = [];
  const ledger = await SpendLedger.open(path, { budget: () => budget, pending: () => pending, changed: (s) => told.push(s) });
  return { path, ledger, told };
}

describe('the ledger', () => {
  it('adds up by day, month, service and project, in local time', async () => {
    const path = join(tempDir('spend'), 'spend.jsonl');
    const at = (month: number, day: number, hour: number) => new Date(2026, month, day, hour).getTime();
    const entries = [
      { ...charge, id: 'a', at: at(2, 31, 23), usd: 100 },
      { ...charge, id: 'b', at: at(3, 1, 0), usd: 1 },
      { ...charge, id: 'c', at: at(3, 14, 23), usd: 2, provider: 'openai' },
      { ...charge, id: 'd', at: at(3, 15, 0), usd: 4, projectId: 'prj_2' },
      { ...charge, id: 'e', at: at(3, 15, 11), usd: 8, projectId: null },
    ];
    writeFileSync(path, entries.map((e) => `${JSON.stringify(e)}\n`).join(''));
    const { ledger } = await open(path);
    expect(ledger.summary(new Date(2026, 3, 15, 12))).toEqual({ today: 12, month: 15, byProvider: { fal: 13, openai: 2 }, byProject: { prj_1: 3, prj_2: 4 }, monthlyBudget: null });
    expect(ledger.newest(2).map((e) => e.id)).toEqual(['e', 'd']);
  });

  it('writes one line per charge, tells about it, and reads it back', async () => {
    const { path, ledger, told } = await open();
    await Promise.all([ledger.record({ ...charge, usd: 0.1 }), ledger.record({ ...charge, usd: 0.2, jobId: 'job_1' }), ledger.record({ ...charge, usd: 0.3 })]);
    expect(readFileSync(path, 'utf8').trim().split('\n')).toHaveLength(3);
    expect(told.map((s) => Number(s.month.toFixed(4)))).toEqual([0.1, 0.3, 0.6]);
    expect(ledger.has('job_1')).toBe(true);
    expect(ledger.has('job_2')).toBe(false);
    expect((await open(path)).ledger.summary().month).toBeCloseTo(0.6);
  });

  it('counts a charge that is reported twice only once, also after a restart', async () => {
    const { path, ledger } = await open();
    await Promise.all([ledger.record({ ...charge, usd: 1 }, 'job_1-1'), ledger.record({ ...charge, usd: 1 }, 'job_1-1')]);
    const again = (await open(path)).ledger;
    await again.record({ ...charge, usd: 1 }, 'job_1-1');
    await again.record({ ...charge, usd: 1 }, 'job_1-2');
    expect(again.summary().month).toBe(2);
  });

  it('survives a line that a power cut broke off', async () => {
    const { path, ledger } = await open();
    await ledger.record({ ...charge, usd: 1 });
    appendFileSync(path, '{"id":"txn_x","at":17');
    const again = (await open(path)).ledger;
    await again.record({ ...charge, usd: 2 });
    expect((await open(path)).ledger.summary().month).toBe(3);
  });
});

describe('the monthly limit', () => {
  it('counts what was spent, what is still running, and what is asked for', async () => {
    const { ledger } = await open(undefined, { budget: 10, pending: 3 });
    await ledger.record({ ...charge, usd: 5 });
    expect(() => ledger.check(2)).not.toThrow();
    expect(() => ledger.check(2.01)).toThrow('This would pass your monthly limit of $10.00. You have used $5.00 this month and $3.00 in jobs that are still running, and this costs about $2.01.');
    expect(() => ledger.check(0)).not.toThrow();
  });

  it('is off when there is none, and blocks everything at zero', async () => {
    const none = (await open()).ledger;
    expect(() => none.check(1e6)).not.toThrow();
    const zero = (await open(undefined, { budget: 0 })).ledger;
    expect(() => zero.check(0.001)).toThrow('monthly limit of $0.00');
    expect(() => zero.check(0)).not.toThrow();
  });
});

it('writes amounts the way people read them', () => expect([0, 0.0042, 0.094, 0.1, 1.5, 1234].map(usd)).toEqual(['$0.00', '$0.004', '$0.094', '$0.10', '$1.50', '$1234.00']));
