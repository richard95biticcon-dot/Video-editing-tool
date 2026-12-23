/** Keeps a Mac from falling asleep while a file is being exported, so that one can be left alone overnight. */
import type { Job } from '@cutroom/core';
import { spawn, type ChildProcess } from 'node:child_process';
import type { EventHub } from './events';

/** Comes with macOS. The other systems have nothing of the kind that is always there. */
const CAFFEINATE = process.platform === 'darwin' ? '/usr/bin/caffeinate' : null;
/** Between two exports in line, and while a page is loaded again, nothing runs for a moment. */
const LINGER_MS = 20_000;

/** One that waits for a window does not count: nobody may come for days. */
const isRunning = (job: Job): boolean => job.kind === 'export' && job.status === 'running' && !job.idle;

export class Awake {
  private guard: ChildProcess | undefined;
  private timer: NodeJS.Timeout | undefined;

  constructor(events: EventHub, private readonly jobs: () => Job[], private readonly program: string | null = CAFFEINATE, private readonly lingerMs = LINGER_MS) {
    if (program) events.subscribe((event) => event.type === 'job' && isRunning(event.job) && this.hold());
  }

  close(): void {
    clearTimeout(this.timer);
    this.guard?.kill();
    this.guard = undefined;
  }

  private hold(): void {
    clearTimeout(this.timer);
    // Some work goes on for minutes without any news.
    this.timer = setTimeout(() => (this.jobs().some(isRunning) ? this.hold() : this.close()), this.lingerMs).unref();
    if (this.guard) return;
    // -i keeps the computer from falling asleep, though not the screen. -w ends it together with this server, however that ends.
    this.guard = spawn(this.program!, ['-i', '-w', String(process.pid)], { stdio: 'ignore' }).on('error', ({ message }) => console.error(`This computer may fall asleep during the export, because caffeinate did not start: ${message}`));
    this.guard.unref();
  }
}
