import type { Job } from '@cutroom/core';
import { chmodSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Awake } from './awake';
import { EventHub } from './events';

const LINGER = 150;
const export1: Job = { id: 'job_one', projectId: 'prj_1', kind: 'export', title: 'Film', status: 'running', progress: 0, createdAt: 1, updatedAt: 1 };

/** Stands for caffeinate: writes down what it was asked for, and stays until it is told to go. */
const PROGRAM = `#!/bin/sh
echo "on $*" >> "$0.log"
trap 'echo off >> "$0.log"; exit' TERM
while :; do sleep 0.02; done
`;

describe.skipIf(process.platform === 'win32')('a computer that stays awake', () => {
  let dir: string;
  let program: string;
  let awake: Awake;
  let events: EventHub;
  let jobs: Job[];
  const log = () => (existsSync(`${program}.log`) ? readFileSync(`${program}.log`, 'utf8').trim().split('\n') : []);
  const tell = (job: Partial<Job>) => {
    jobs = [{ ...export1, ...job }];
    events.publish({ type: 'job', job: jobs[0]! });
  };
  const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'cutroom-awake-'));
    program = join(dir, 'caffeinate');
    writeFileSync(program, PROGRAM);
    chmodSync(program, 0o755);
    events = new EventHub();
    awake = new Awake(events, () => jobs, program, LINGER);
  });
  afterEach(() => {
    awake.close();
    rmSync(dir, { recursive: true, force: true });
  });

  it('is held once while an export runs, and let go when it is done', async () => {
    tell({ progress: 0.1 });
    tell({ progress: 0.2 });
    // It ends by itself when this process is gone, even after a crash.
    await vi.waitFor(() => expect(log()).toEqual([`on -i -w ${process.pid}`]));
    tell({ status: 'done', progress: 1 });
    await vi.waitFor(() => expect(log()).toEqual([`on -i -w ${process.pid}`, 'off']));
  });

  it('stays held from one export to the next, and while there is no news of one that runs', async () => {
    tell({});
    await vi.waitFor(() => expect(log()).toHaveLength(1));
    tell({ status: 'done' });
    await pause(LINGER / 3);
    tell({ id: 'job_two' });
    await pause(LINGER * 3);
    expect(log()).toHaveLength(1);
  });

  it('may sleep while an export waits for a window, and during other work', async () => {
    tell({ idle: true });
    tell({ status: 'queued' });
    tell({ kind: 'import' });
    await pause(LINGER);
    expect(log()).toEqual([]);
  });

  it('does without where the program is missing', async () => {
    const said = vi.spyOn(console, 'error').mockImplementation(() => {});
    const without = new Awake(events, () => jobs, join(dir, 'nothing'), LINGER);
    tell({});
    await vi.waitFor(() => expect(said).toHaveBeenCalledOnce());
    expect(said.mock.calls[0]![0]).toContain('may fall asleep');
    without.close();
    said.mockRestore();
  });
});
