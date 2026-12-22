import type { Job } from '@cutroom/core';
import { mkdir, readdir, readFile } from 'node:fs/promises';
import { setTimeout as wait } from 'node:timers/promises';
import { beforeEach, describe, expect, it } from 'vitest';
import { ServerError, type JobHandler } from './contracts';
import { JobQueue } from './jobs';
import { Paths } from './paths';
import { recorder, tempDir, until } from './testing';

const projectId = 'prj_test000001';
let paths: Paths;
beforeEach(async () => {
  paths = new Paths(tempDir('jobs'));
  await mkdir(paths.project(projectId), { recursive: true });
});

const fields = { projectId, kind: 'generate' as const, title: 'Test' };
const handler = <S>(run: JobHandler<S>['run'], more: Partial<JobHandler<S>> = {}): JobHandler<S> => ({ concurrency: 1, onRestart: () => 'resume', run, ...more });

async function queue(run: JobHandler<any>['run'], more?: Partial<JobHandler<any>>) {
  const { hub, events } = recorder();
  const jobs = new JobQueue(paths, hub);
  jobs.register('generate', handler(run, more));
  await jobs.load();
  await jobs.open();
  const ended = (id: string) => until(() => (['done', 'failed', 'cancelled', 'unknown'].includes(jobs.get(id)?.status ?? '') ? jobs.get(id) : null), `job ${id}`, 5000);
  return { jobs, events, ended };
}
const onDisk = async (id: string) => JSON.parse(await readFile(paths.job(projectId, id), 'utf8')) as { job: Job; state: unknown };

describe('running', () => {
  it('keeps to the limit, in order, and records the result', async () => {
    const order: string[] = [];
    let now = 0;
    let most = 0;
    const { jobs, ended } = await queue(async ({ job }) => {
      most = Math.max(most, ++now);
      order.push(job.title);
      await wait(15);
      now--;
      return { costUsd: 0.5 };
    }, { concurrency: 2 });
    const started: Job[] = [];
    for (const title of ['a', 'b', 'c', 'd', 'e']) started.push(await jobs.start({ ...fields, title }, {}));
    for (const job of started) expect(await ended(job.id)).toMatchObject({ status: 'done', progress: 1, costUsd: 0.5 });
    expect(most).toBe(2);
    // Two run at a time, so neighbours may reach their first line in either order.
    expect(order.every((title, i) => Math.abs('abcde'.indexOf(title) - i) <= 1), order.join()).toBe(true);
    // It is written down a moment after it is known.
    await until(async () => (await onDisk(started[4]!.id)).job.status === 'done', 'the record on disk');
    expect(jobs.list(projectId).map((j) => j.title)).toEqual(['e', 'd', 'c', 'b', 'a']);
    expect(jobs.list('prj_other00001')).toEqual([]);
  });

  it('has saved state on disk before save() resolves', async () => {
    const { jobs, ended } = await queue(async (ctx) => {
      await ctx.save({ requestId: 'r1' });
      expect((await onDisk(ctx.job.id)).state).toEqual({ requestId: 'r1' });
      expect(ctx.state).toEqual({ requestId: 'r1' });
    });
    expect((await ended((await jobs.start(fields, {})).id)).error).toBeUndefined();
  });

  it('tells about progress a few times a second, not on every step', async () => {
    const { jobs, events, ended } = await queue(async (ctx) => {
      for (let i = 0; i <= 100; i++) {
        ctx.progress(i / 50, `step ${i}`);
        await wait(5);
      }
    });
    const { id } = await jobs.start(fields, {});
    await ended(id);
    const progress = events.flatMap((e) => (e.type === 'job' && e.job.message ? [e.job] : []));
    expect(progress.length).toBeGreaterThan(1);
    expect(progress.length).toBeLessThan(10);
    expect(progress.at(-1)!.progress).toBeLessThanOrEqual(1);
    expect(jobs.get(id)!.message).toBeUndefined();
  });

  it('records failures with their hint and never hides an unknown outcome', async () => {
    const { jobs, ended } = await queue(async ({ job }) => {
      throw job.title === 'paid' ? new ServerError('unknown', 'The connection dropped.') : new ServerError('vendor', 'No.', 'Do this.');
    });
    expect(await ended((await jobs.start(fields, {})).id)).toMatchObject({ status: 'failed', error: { code: 'vendor', message: 'No.', hint: 'Do this.' } });
    expect(await ended((await jobs.start({ ...fields, title: 'paid' }, {})).id)).toMatchObject({ status: 'unknown', error: { code: 'unknown' } });
  });

  it('refuses projects that do not exist and ids that are not ids', async () => {
    const { jobs } = await queue(async () => {});
    await expect(jobs.start({ ...fields, projectId: 'prj_missing001' }, {})).rejects.toMatchObject({ code: 'not_found' });
    await expect(jobs.start({ ...fields, projectId: '../../etc' }, {})).rejects.toMatchObject({ code: 'not_found' });
  });
});

describe('people', () => {
  const untilStopped: JobHandler<unknown>['run'] = ({ signal }) => new Promise((_, fail) => signal.addEventListener('abort', () => fail(signal.reason)));

  it('cancels running and waiting jobs, and moves on', async () => {
    const { jobs, ended } = await queue(async (ctx) => (ctx.job.title === 'quick' ? undefined : untilStopped(ctx)));
    const a = await jobs.start(fields, {});
    const b = await jobs.start(fields, {});
    const c = await jobs.start({ ...fields, title: 'quick' }, {});
    expect((await jobs.cancel(b.id)).status).toBe('cancelled');
    expect((await jobs.cancel(a.id)).status).toBe('cancelled');
    expect((await ended(c.id)).status).toBe('done');
    await expect(jobs.cancel(c.id)).rejects.toMatchObject({ code: 'conflict' });
  });

  it('keeps a result that arrives after the cancel, and an unknown outcome stays unknown', async () => {
    const { jobs } = await queue(async (ctx) => {
      await Promise.resolve(untilStopped(ctx)).catch(() => {});
      if (ctx.job.title === 'unsure') throw new ServerError('unknown', 'Dropped.');
      return ctx.job.title === 'paid' ? { costUsd: 2 } : undefined;
    });
    for (const [title, status] of [['paid', 'done'], ['unsure', 'unknown'], ['nothing', 'cancelled']] as const) {
      const job = await jobs.start({ ...fields, title }, {});
      await until(async () => (await onDisk(job.id)).job.status === 'running', 'running');
      await wait(20);
      expect((await jobs.cancel(job.id)).status, title).toBe(status);
    }
  });

  it('never starts a job that is cancelled at the last moment', async () => {
    let ran = 0;
    const { jobs } = await queue(async () => void ran++);
    const job = await jobs.start(fields, {});
    expect(jobs.get(job.id)!.status).toBe('running');
    expect((await jobs.cancel(job.id)).status).toBe('cancelled');
    expect(ran).toBe(0);
  });

  it('retries with the saved state, and dismisses', async () => {
    let tries = 0;
    const { jobs, events, ended } = await queue(async (ctx) => {
      if (++tries === 1) {
        await ctx.save({ seen: true });
        throw new Error('boom');
      }
      return { message: JSON.stringify(ctx.state) };
    });
    const { id } = await jobs.start(fields, {});
    expect((await ended(id)).status).toBe('failed');
    await jobs.retry(id);
    expect(await ended(id)).toMatchObject({ status: 'done', message: '{"seen":true}' });
    expect(jobs.get(id)!.error).toBeUndefined();
    await expect(jobs.retry(id)).rejects.toMatchObject({ code: 'conflict' });
    await jobs.dismiss(id);
    expect(events.at(-1)).toEqual({ type: 'job-removed', jobId: id });
    expect(jobs.get(id)).toBeUndefined();
    expect(await readdir(paths.project(projectId, 'jobs'))).toEqual([]);
    await expect(jobs.dismiss(id)).rejects.toMatchObject({ code: 'not_found' });
  });

  it('keeps finished exports listed after they are dismissed', async () => {
    const { jobs } = await queue(async () => {});
    jobs.register('export', handler(async () => ({ fileName: 'Ad.mp4' })));
    const { id } = await jobs.start({ ...fields, kind: 'export' }, {});
    await until(() => jobs.get(id)?.status === 'done', 'export');
    await jobs.dismiss(id);
    expect(jobs.list()).toEqual([]);
    expect(jobs.exports(projectId)).toMatchObject([{ id, fileName: 'Ad.mp4' }]);
    const again = new JobQueue(paths, recorder().hub);
    await again.load();
    expect(again.list()).toEqual([]);
    expect(again.exports(projectId)).toHaveLength(1);
  });
});

describe('restart', () => {
  it('asks the handler what to do with what was running, and runs what was waiting', async () => {
    const before = await queue(async (ctx) => {
      await ctx.save({ step: 7 });
      await new Promise(() => {});
    }, { concurrency: 3 });
    const running: Job[] = [];
    for (const title of ['resume', 'fail', 'unknown', 'waiting']) running.push(await before.jobs.start({ ...fields, title }, {}));
    await until(async () => (await onDisk(running[2]!.id)).job.status === 'running' && JSON.stringify((await onDisk(running[2]!.id)).state).includes('7'), 'three running');

    const ran: string[] = [];
    const after = await queue(async (ctx) => void ran.push(`${ctx.job.title} ${JSON.stringify(ctx.state)}`), { onRestart: (job) => job.title as 'resume' });
    expect(await after.ended(running[0]!.id)).toMatchObject({ status: 'done' });
    expect(await after.ended(running[1]!.id)).toMatchObject({ status: 'failed', error: { code: 'interrupted' } });
    expect(await after.ended(running[2]!.id)).toMatchObject({ status: 'unknown', error: { code: 'unknown' } });
    expect(await after.ended(running[3]!.id)).toMatchObject({ status: 'done' });
    expect(ran).toEqual(['resume {"step":7}', 'waiting {}']);
  });

  it('leaves running jobs marked as running when it closes, and lets them tell closing from cancelling', async () => {
    const reasons: Record<string, string | undefined> = {};
    const { jobs } = await queue(({ job, signal }) => new Promise((_, fail) => signal.addEventListener('abort', () => {
      reasons[job.title] = (signal.reason as { code?: string }).code;
      fail(signal.reason);
    })), { concurrency: 2 });
    const started = { cancelled: await jobs.start({ ...fields, title: 'cancelled' }, {}), closed: await jobs.start({ ...fields, title: 'closed' }, {}) };
    for (const { id } of Object.values(started)) await until(async () => (await onDisk(id)).job.status === 'running', 'running');
    await wait(20);
    await jobs.cancel(started.cancelled.id);
    await jobs.close();
    expect(reasons.closed).toBe('closing');
    expect(reasons.cancelled).not.toBe('closing');
    expect((await onDisk(started.closed.id)).job.status).toBe('running');
    expect((await onDisk(started.cancelled.id)).job.status).toBe('cancelled');
  });
});
