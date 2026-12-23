/**
 * The picture of an export, written in stretches of a few seconds. Each is a file of its own, which gets its name once it is complete, so
 * whatever breaks off costs no more than the stretch that was open. An export that was never disturbed is written in the same stretches.
 */
import { createHash } from 'node:crypto';
import { readdir, rm } from 'node:fs/promises';
import { join } from 'node:path';
import type { Writable } from 'node:stream';
import { ServerError } from './contracts';
import type { Ffmpeg } from './ffmpeg';
import { moveWhole, tempPath, writeAtomic } from './files';

export interface Film {
  folder: string;
  /** Frames of the whole film, and of one stretch. */
  frames: number;
  step: number;
  /** Frames per second. */
  rate: number;
  /** For ffmpeg, which reads the frames from its standard input, and the ending of the files it writes. */
  args: string[];
  ending: string;
  /** Of ffmpeg. */
  version: string;
}

interface Running {
  stdin: Writable;
  ended: Promise<void>;
  kill(): void;
  temp: string;
}

const PREFIX = 'stretch-';
export const overtaken = (): ServerError => new ServerError('conflict', 'Another window has drawn more of this export in the meantime.', 'Carry on with it again.', 409);

/** Resolves when the encoder has taken it, which is what keeps memory flat. */
export async function writeFrame({ stdin, ended }: Pick<Running, 'stdin' | 'ended'>, frame: Buffer): Promise<void> {
  await Promise.race([new Promise<void>((resolve, reject) => stdin.write(frame, (error) => (error ? reject(error) : resolve()))), ended]).catch(async (error) => {
    // A closed pipe says nothing; how the encoder ended does.
    await ended;
    throw error;
  });
}

export class Stretches {
  /** Frames that were taken, also those of a stretch that is not complete. */
  taken = 0;
  /** Frames that are written for good. */
  kept = 0;
  private current: Running | null = null;
  /** Encoders that work on the end of their stretch. */
  private readonly ending: Promise<void>[] = [];
  private readonly prefix: string;

  /** `fail` hears of a stretch that could not be written to its end after all of its frames were taken. */
  constructor(private readonly film: Film, private readonly ffmpeg: Ffmpeg, private readonly signal: AbortSignal, private readonly fail: (error: unknown) => void) {
    // What another ffmpeg has written, or this one with other options, cannot be joined with the rest. It is not found under this name.
    this.prefix = `${PREFIX}${createHash('sha256').update([film.version, ...film.args].join(' ')).digest('hex').slice(0, 8)}`;
  }

  get complete(): boolean {
    return this.taken === this.film.frames;
  }

  /** Finds what was written before the server was started again. */
  async recall(): Promise<void> {
    const there = new Set(await readdir(this.film.folder));
    let count = 0;
    while (this.until(count) < this.film.frames && there.has(this.name(count))) count++;
    await this.keepFirst(count);
  }

  /** Makes ready for the frames from this one on. That is the first one that is missing, or 0 to draw all of them again. */
  async goOn(from: number): Promise<void> {
    await this.leave();
    if (from === 0) return this.keepFirst(0);
    if (from !== this.kept) throw overtaken();
  }

  async write(frame: Buffer): Promise<void> {
    this.current ??= await this.begin();
    await writeFrame(this.current, frame);
    this.taken++;
    if (this.complete || this.taken % this.film.step === 0) this.end(this.current);
  }

  /** Gives up the stretch that is not complete, because the rest of it is not coming. */
  async leave(): Promise<void> {
    const { current } = this;
    this.current = null;
    if (current) {
      current.kill();
      await current.ended.catch(() => {});
      await rm(current.temp, { force: true });
    }
    await this.settled();
    this.taken = this.kept;
  }

  /** Resolves when every stretch that has all of its frames is on the disk, or has failed. */
  async settled(): Promise<void> {
    await Promise.allSettled(this.ending);
  }

  /** Writes down where each stretch lies in the film, for joining them. Counted from the beginning, so that rounding never adds up. */
  async list(): Promise<string> {
    const at = (count: number): number => Math.round((this.until(count) / this.film.rate) * 1e6);
    const count = Math.ceil(this.film.frames / this.film.step);
    const lines = Array.from({ length: count }, (_, i) => `file ${this.name(i)}\nduration ${((at(i + 1) - at(i)) / 1e6).toFixed(6)}`);
    const path = join(this.film.folder, 'stretches.txt');
    await writeAtomic(path, ['ffconcat version 1.0', ...lines, ''].join('\n'));
    return path;
  }

  private async begin(): Promise<Running> {
    // One may begin while the last one ends, which saves the wait. More at once would only take turns.
    while (this.ending.length > 1) await Promise.race(this.ending);
    const temp = tempPath(join(this.film.folder, this.name(this.taken / this.film.step)));
    return { ...this.ffmpeg.feed([...this.film.args, temp], { signal: this.signal }), temp };
  }

  private end({ stdin, ended, temp }: Running): void {
    const { taken } = this;
    const before = this.ending.at(-1);
    this.current = null;
    stdin.end();
    const done = (async () => {
      await ended;
      await before;
      await moveWhole(temp, join(this.film.folder, this.name(Math.ceil(taken / this.film.step) - 1)));
      this.kept = taken;
    })();
    this.ending.push(done);
    done.catch(this.fail).finally(() => this.ending.splice(this.ending.indexOf(done), 1));
  }

  /** Removes all others, and what was left half written. */
  private async keepFirst(count: number): Promise<void> {
    const wanted = new Set(Array.from({ length: count }, (_, i) => this.name(i)));
    for (const name of await readdir(this.film.folder)) if (name.startsWith(PREFIX) && !wanted.has(name)) await rm(join(this.film.folder, name), { force: true });
    this.taken = this.kept = this.until(count);
  }

  /** Frames of the first stretches. */
  private until(count: number): number {
    return Math.min(this.film.frames, count * this.film.step);
  }

  /** Says which frames are in it. */
  private name(index: number): string {
    return `${[this.prefix, ...[index, index + 1].map((count) => String(this.until(count)).padStart(8, '0'))].join('-')}.${this.film.ending}`;
  }
}
