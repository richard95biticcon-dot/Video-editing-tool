/**
 * Turns music down while somebody speaks. It looks at the recordings themselves instead of reacting to what is playing,
 * so it can start before the first word, and gives the same result wherever playback begins.
 */
import type { Ducking } from '@cutroom/core';
import { fromDb } from './filters';
import { RATE } from './sound';
import type { Voice } from './voice';

/** Speech is judged in steps of 10 ms. */
const STEP = RATE / 100;
const PAGE = 100;
/** Below this, heard in the mix, a sound is background and nothing makes way for it. */
const AUDIBLE = fromDb(-42);
/** Speech is this far below the average loudness of its recording at most, apart from pauses. */
const RANGE_DB = 14;
/** Average loudness of a recording that has not been measured. */
const USUAL_DB = -26;
/** Seconds: a click or a lip smack is shorter, a breath between sentences is no pause, and words may ring out. */
const SHORTEST = 0.06;
const BREATH = 0.3;
const HOLD = 0.12;

export interface Talker {
  voice: Voice;
  /** Volume of its track. */
  level: number;
}

export class Ducker {
  /** One second each: how far the music is down, 0..1, every 10 ms. */
  private readonly pages = new Map<number, Float32Array>();
  /** Steps on either side of a page that decide what happens in it. */
  private readonly margin: number;

  constructor(
    readonly settings: Ducking,
    readonly talkers: Talker[],
  ) {
    this.margin = Math.ceil((BREATH + HOLD + settings.attack + settings.release + SHORTEST) * 100) + 1;
  }

  load(from: number, to: number): Promise<unknown> | null {
    const jobs: Promise<unknown>[] = [];
    for (let page = Math.floor(from / RATE); page * RATE < to; page++) {
      if (this.pages.has(page)) continue;
      for (const { voice } of this.talkers) {
        const job = voice.loadPlain((page * PAGE - this.margin) * STEP, ((page + 1) * PAGE + this.margin) * STEP);
        if (job) jobs.push(job);
      }
    }
    return jobs.length ? Promise.all(jobs) : null;
  }

  /** Factor for the music at a sample of the timeline. */
  level(n: number): number {
    const index = Math.floor(n / RATE);
    let page = this.pages.get(index);
    if (!page) this.pages.set(index, (page = this.shape(index)));
    const x = (n - index * RATE) / STEP;
    const i = Math.floor(x);
    const down = page[i]! + (page[i + 1]! - page[i]!) * (x - i);
    return down ? fromDb(-this.settings.amount * down) : 1;
  }

  private shape(index: number): Float32Array {
    const { attack, release } = this.settings;
    const first = index * PAGE - this.margin;
    const talk = this.talk(first, PAGE + 2 * this.margin);
    return Float32Array.from({ length: PAGE + 1 }, (_, i) => {
      const t = (index * PAGE + i) / 100;
      let down = 0;
      for (const { from, to } of talk) {
        const rise = attack > 0 ? (t - from + attack) / attack : t >= from ? 1 : 0;
        const fall = release > 0 ? (to + HOLD + release - t) / release : t <= to + HOLD ? 1 : 0;
        down = Math.max(down, Math.min(1, rise, fall));
      }
      return down;
    });
  }

  /** Stretches of speech in seconds, with the pauses for breath filled in. */
  private talk(first: number, steps: number): { from: number; to: number }[] {
    const runs: { from: number; to: number }[] = [];
    let from = -1;
    for (let i = 0; i <= steps; i++) {
      const speaking = i < steps && this.speaks((first + i) * STEP);
      if (speaking && from < 0) from = i;
      if (speaking || from < 0) continue;
      if (i - from >= SHORTEST * 100) runs.push({ from: (first + from) / 100, to: (first + i) / 100 });
      from = -1;
    }
    const pause = BREATH + this.settings.attack + this.settings.release;
    const out: { from: number; to: number }[] = [];
    for (const run of runs) {
      const last = out.at(-1);
      if (last && run.from - last.to <= pause) last.to = run.to;
      else out.push(run);
    }
    return out;
  }

  private speaks(n: number): boolean {
    return this.talkers.some(({ voice, level }) => {
      if (n + STEP <= voice.begin || n >= voice.end) return false;
      const heard = level * voice.level(n + STEP / 2);
      if (!heard) return false;
      const loud = Math.sqrt(voice.power(n, STEP));
      return loud * heard > AUDIBLE && loud > fromDb((voice.measured.loudness ?? USUAL_DB) - RANGE_DB);
    });
  }
}
