import { beforeEach, describe, expect, it } from 'vitest';
import { InStep, type Film, type Part, type Running } from './step';

/** A video whose time only goes on when the test says so. */
class Reel implements Film {
  playbackRate = 1;
  muted = false;
  paused = true;
  ended = false;
  seeking = false;
  readyState = 4;
  jumps = 0;
  private at = 0;
  constructor(readonly duration: number) {}
  get currentTime() { return this.at; }
  set currentTime(to: number) {
    this.at = Math.min(to, this.duration);
    this.ended = false;
    this.seeking = true;
    this.jumps++;
  }
  play() { this.paused = false; return Promise.resolve(); }
  pause() { this.paused = true; }
  pass(seconds: number) {
    if (this.seeking) this.seeking = false;
    else if (!this.paused) this.at = Math.min(this.duration, this.at + seconds * this.playbackRate);
    if (!this.paused && this.at === this.duration) this.ended = this.paused = true;
  }
}

let now: number;
let state: Running;
let step: InStep;
let reels: Record<string, Reel>;
const TICK = 1 / 60;

function open(lengths: Record<string, number>, parts: Record<string, Partial<Part>> = {}): void {
  reels = Object.fromEntries(Object.entries(lengths).map(([id, length]) => [id, new Reel(length)]));
  step.use(Object.entries(reels).map(([id, film]) => ({ id, film, from: 0, length: film.duration, ...parts[id] })));
}
function wait(seconds: number, each: () => void = () => {}): void {
  for (let i = 0; i < Math.round(seconds / TICK); i++) {
    now += TICK * 1000;
    for (const reel of Object.values(reels)) reel.pass(TICK);
    each();
    step.tick();
  }
}
const times = () => Object.fromEntries(Object.entries(reels).map(([id, reel]) => [id, Math.round(reel.currentTime * 10) / 10]));

beforeEach(() => {
  now = 0;
  state = { time: 0, playing: false, waiting: false };
  step = new InStep((running) => { state = running; }, () => now);
});

describe('videos in step', () => {
  it('shows the same moment while nothing plays, each from its own beginning', () => {
    open({ a: 8, b: 20 }, { a: { from: 1, length: 3 }, b: { from: 9, length: 3 } });
    step.seek(2);
    wait(0.1);
    expect(times()).toEqual({ a: 3, b: 11 });
    expect(reels.a!.jumps).toBeLessThanOrEqual(2);
  });

  it('begins when all are ready, and says so when that takes a while', () => {
    open({ a: 8, b: 8 });
    reels.b!.readyState = 1;
    step.play();
    wait(1);
    expect([reels.a!.paused, reels.b!.paused, state.waiting]).toEqual([true, true, true]);
    reels.b!.readyState = 4;
    wait(1);
    expect(state).toMatchObject({ playing: true, waiting: false });
    expect(reels.a!.currentTime).toBeCloseTo(reels.b!.currentTime, 2);
    expect(state.time).toBeGreaterThan(0.9);
  });

  it('starts without one that never gets ready', () => {
    open({ a: 8, b: 8 });
    reels.b!.readyState = 0;
    step.play();
    wait(5);
    expect(state.waiting).toBe(false);
    expect(reels.a!.paused).toBe(false);
  });

  it('lets the one that is heard lead, and brings the others to it', () => {
    open({ a: 8, b: 8, c: 8 });
    step.listen('b');
    expect(Object.values(reels).map((r) => r.muted)).toEqual([true, false, true]);
    step.play();
    wait(1);
    // One falls a little behind, another one far.
    let at = 0;
    wait(0.5, () => { if (at++ < 12) reels.a!.currentTime -= TICK; reels.a!.seeking = false; });
    expect(reels.a!.playbackRate).toBeGreaterThan(1);
    reels.c!.currentTime = 0;
    wait(1.5);
    expect(reels.a!.currentTime).toBeCloseTo(reels.b!.currentTime, 1);
    expect(reels.c!.currentTime).toBeCloseTo(reels.b!.currentTime, 1);
    expect([reels.b!.jumps, reels.b!.playbackRate]).toEqual([0, 1]);
  });

  it('keeps a short one on its last picture until the longest is over, then begins again', () => {
    open({ a: 2, b: 4 });
    step.listen('a');
    step.play();
    wait(3);
    expect([reels.a!.paused, reels.b!.paused]).toEqual([true, false]);
    expect(reels.a!.currentTime).toBeCloseTo(1.95, 1);
    expect(state.time).toBeCloseTo(3, 0);
    wait(1.5);
    expect(state.playing).toBe(true);
    expect(state.time).toBeLessThan(1);
    expect(reels.a!.paused).toBe(false);
    step.repeat(false);
    wait(5);
    expect(state.playing).toBe(false);
    expect(state.time).toBeGreaterThan(3.9);
    step.play();
    wait(0.5);
    expect(state.time).toBeLessThan(0.6);
  });

  it('goes on past a file that ends sooner than it says', () => {
    open({ a: 3.8, b: 6 }, { a: { length: 4 } });
    step.listen('a');
    step.play();
    wait(5);
    expect(state.time).toBeCloseTo(5, 0);
    step.pause();
    wait(0.5);
    const { jumps } = reels.a!;
    wait(1);
    expect(reels.a!.jumps).toBe(jumps);
  });

  it('stops all when the browser stops the one that leads', () => {
    open({ a: 8, b: 8 });
    step.listen('a');
    step.play();
    wait(1);
    reels.a!.pause();
    wait(0.1);
    expect([state.playing, reels.b!.paused]).toEqual([false, true]);
    expect(reels.a!.currentTime).toBeCloseTo(reels.b!.currentTime, 2);
  });

  it('goes on with what is left when one is taken away', () => {
    open({ a: 8, b: 3 });
    step.seek(6);
    const { b } = reels as { b: Reel };
    b.paused = false;
    step.use([{ id: 'b', film: b, from: 0, length: 3 }]);
    expect(state.time).toBeCloseTo(2.95, 2);
    step.use([]);
    expect([b.paused, step.length]).toEqual([true, 0]);
    step.toggle();
    expect(state.playing).toBe(false);
  });
});
