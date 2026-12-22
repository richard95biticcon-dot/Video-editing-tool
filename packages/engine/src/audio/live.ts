/** Plays the mix of a sequence while it is being edited, and tells the player what the listener hears right now. */
import type { Project } from '@cutroom/core';
import type { MediaUrl } from '../contract';
import { Mixer } from './mixer';
import { RATE, SoundLibrary, stereo, type Sound, type Stereo } from './sound';
import { Speakers, type Deck } from './speakers';
import { Stretched } from './stretch';
import { QUANTUM } from './voice';

/** Sound waits this long in the device's queue. Changes jump the queue, so this only guards against a busy page. */
const QUEUE = 0.4 * RATE;
/** Pieces that have to be ready before playback starts. */
const PRIME = 6;
/** With this much sound in the queue, the page gets a turn whenever mixing took so many milliseconds. */
const SAFE = 10 * QUANTUM;
const SLICE_MS = 8;
/** Samples of warning the device needs to swap a piece that it is about to play. */
const LEAD = 0.015 * RATE;
/** Files are fetched this far ahead. */
const FETCH = 3 * RATE;
/** Faster than this nobody can follow the words. */
const FASTEST = 4;
const RAMP = 96;
/** A scrub plays this many pieces from where the playhead is, and lets each be heard for a moment before the next. */
const SCRUB = 8;
const SCRUB_EVERY_MS = 45;

/** Positions on the timeline in samples. */
export interface Course {
  at: number;
  /** Negative runs backwards. */
  rate: number;
  /** Plays up to here, or down to `from`. */
  from: number;
  to: number;
  loop: boolean;
}

export interface Peaks {
  left: number;
  right: number;
  tracks: Record<string, number>;
}

/** One stretch without a jump. */
interface Leg {
  /** Where in the stream it begins, and how many samples it lasts. */
  start: number;
  length: number;
  at: number;
  sound: Sound | null;
}

/** The mix from a certain sample on. */
const shifted = (sound: Sound, by: number): Sound => ({ load: (from, to) => sound.load(from + by, to + by), read: (from, count, out) => sound.read(from + by, count, out) });

const loudest = (side: Float32Array): number => side.reduce((peak, x) => Math.max(peak, Math.abs(x)), 0);

/** Holds sums above full scale down, so a loud preview does not crackle. The export has a finer limiter. */
class Guard {
  /** Level at the start of each piece. */
  private readonly levels = new Map<number, number>();

  apply(index: number, piece: Stereo, next: Stereo): void {
    const most = (s: Stereo) => Math.min(1, 0.89 / Math.max(1e-6, loudest(s.left), loudest(s.right)));
    const from = this.levels.get(index) ?? most(piece);
    const to = Math.min(most(piece), most(next), from + (1 - from) * 0.07);
    this.levels.set(index + 1, to);
    this.levels.delete(index - 200);
    if (from === 1 && to === 1) return;
    for (let i = 0; i < QUANTUM; i++) {
      const level = from + ((to - from) * i) / QUANTUM;
      piece.left[i]! *= level;
      piece.right[i]! *= level;
    }
  }
}

/** One go of playback, from pressing play to the next jump. */
export class Run {
  private deck: Deck | null = null;
  private readonly legs: Leg[] = [];
  private readonly raw = new Map<number, Stereo>();
  private readonly guard = new Guard();
  private readonly peaks = new Map<number, Peaks>();
  /** Next piece for the device, and the one where a changed mix takes over. */
  private next = 0;
  private seam = -1;
  private started = false;
  private busy = false;
  private stopped = false;
  private measured = 0;

  constructor(
    private readonly mixer: Mixer,
    private course: Course,
    deck: Promise<Deck>,
    private readonly tick: () => void,
  ) {
    void deck.then((ready) => {
      if (this.stopped) return ready.stop();
      this.deck = ready;
      this.pump();
      this.tick();
    });
  }

  /** Enough sound is waiting to start without a gap. */
  get primed(): boolean {
    return this.deck !== null && (this.next >= PRIME || (this.next > 0 && !this.leg(this.next * QUANTUM)));
  }

  /** Playback stands still because sound is missing. */
  get dry(): boolean {
    return this.started && this.deck!.dry;
  }

  get lost(): boolean {
    return this.started && this.deck!.lost;
  }

  go(running: boolean): void {
    this.started = true;
    this.deck!.run(running);
  }

  /** Where on the timeline the listener is at a moment of `performance.now()`, and whether that is the end. */
  position(time: number): { at: number; over: boolean } {
    const heard = this.started ? this.deck!.heard(time) : 0;
    const leg = this.legs.findLast((l) => l.start <= heard);
    if (!leg) return { at: this.course.at, over: false };
    while (this.legs.length > 1 && this.legs[1]!.start < heard - RATE) this.legs.shift();
    const into = Math.min(leg.length, heard - leg.start);
    return { at: leg.at + into * this.course.rate, over: into >= leg.length && !this.course.loop };
  }

  /** Keeps the device supplied. */
  pump(): void {
    const { deck } = this;
    if (!deck || this.busy || this.stopped) return;
    const began = performance.now();
    while (this.next * QUANTUM < deck.taken + QUEUE) {
      const start = this.next * QUANTUM;
      if (start > deck.taken + SAFE && performance.now() - began > SLICE_MS) return;
      const leg = this.leg(start);
      if (!leg) return deck.end(this.next);
      if (this.next % 64 === 0) leg.sound?.load(start - leg.start, Math.min(leg.length, start - leg.start + FETCH));
      const job = this.load(start, start + 2 * QUANTUM);
      if (job) {
        this.busy = true;
        const again = () => {
          this.busy = false;
          this.pump();
          this.tick();
        };
        void job.then(again, again);
        return;
      }
      const piece = this.piece(this.next);
      this.guard.apply(this.next, piece, this.piece(this.next + 1));
      this.raw.delete(this.next);
      deck.write(this.next, piece, this.next === this.seam);
      this.next++;
    }
  }

  /** Playback ends or turns somewhere else now. */
  bound(from: number, to: number, loop: boolean): void {
    const { course } = this;
    if (course.from === from && course.to === to && course.loop === loop) return;
    this.course = { ...course, from, to, loop };
    this.renew();
  }

  /** The sound changed: everything the device has not played yet is made again. */
  renew(): void {
    if (this.stopped) return;
    const first = this.started ? Math.floor((this.deck!.taken + LEAD) / QUANTUM) + 1 : 0;
    const leg = this.legs.findLast((l) => l.start <= first * QUANTUM);
    if (leg) {
      this.legs.splice(this.legs.indexOf(leg) + 1);
      leg.length = this.length(leg.at);
    }
    this.raw.clear();
    if (first < this.next) {
      this.next = first;
      this.seam = first;
    }
    this.pump();
  }

  /** Highest peaks heard since the last call. */
  levels(): Peaks {
    const out: Peaks = { left: 0, right: 0, tracks: {} };
    const now = this.started ? Math.floor(this.deck!.heard(performance.now()) / QUANTUM) : 0;
    for (let i = this.measured; i <= now; i++) {
      const piece = this.peaks.get(i);
      if (!piece) continue;
      out.left = Math.max(out.left, piece.left);
      out.right = Math.max(out.right, piece.right);
      for (const [track, peak] of Object.entries(piece.tracks)) out.tracks[track] = Math.max(out.tracks[track] ?? 0, peak);
    }
    this.measured = now;
    for (const i of this.peaks.keys()) if (i < now) this.peaks.delete(i);
    return out;
  }

  stop(): void {
    this.stopped = true;
    this.deck?.stop();
  }

  /** Samples from a place on the timeline to where the course turns or ends. */
  private length(at: number): number {
    const { rate, from, to } = this.course;
    return Math.max(0, Math.ceil(rate > 0 ? (to - at) / rate : (at - from) / -rate));
  }

  /** The leg that covers a sample of the stream, or null after the end. */
  private leg(position: number): Leg | null {
    const { at, rate, from, to, loop } = this.course;
    for (;;) {
      const last = this.legs.at(-1);
      if (last && position < last.start + last.length) return this.legs.findLast((l) => l.start <= position) ?? null;
      if (last && (!loop || to <= from)) return null;
      const begin = !last ? at : rate > 0 ? from : to;
      const source = shifted(this.mixer, begin);
      const sound = rate === 1 ? source : rate > 0 && rate <= FASTEST ? new Stretched(source, (i) => i * rate) : null;
      this.legs.push({ start: last ? last.start + last.length : 0, length: this.length(begin), at: begin, sound });
      if (!last && this.legs[0]!.length === 0 && !loop) return null;
    }
  }

  /** Calls `visit` for each leg that takes part in from..to. */
  private walk(from: number, to: number, visit: (leg: Leg, into: number, count: number, offset: number) => void): void {
    for (let i = from; i < to; ) {
      const leg = this.leg(i);
      if (!leg) return;
      const into = i - leg.start;
      const count = Math.min(to - i, leg.length - into);
      visit(leg, into, count, i - from);
      i += count;
    }
  }

  private load(from: number, to: number): Promise<unknown> | null {
    const jobs: Promise<unknown>[] = [];
    this.walk(from, to, (leg, into, count) => {
      const job = leg.sound?.load(into, into + count);
      if (job) jobs.push(job);
    });
    return jobs.length ? Promise.all(jobs) : null;
  }

  private piece(index: number): Stereo {
    const known = this.raw.get(index);
    if (known) return known;
    const out = stereo(QUANTUM);
    const tracks: Record<string, number> = {};
    this.walk(index * QUANTUM, (index + 1) * QUANTUM, (leg, into, count, offset) => {
      if (!leg.sound) return;
      const part = { left: out.left.subarray(offset, offset + count), right: out.right.subarray(offset, offset + count) };
      leg.sound.read(into, count, part);
      // Where the course jumps or ends, the sound does not.
      for (let i = 0; i < count; i++) {
        const edge = Math.min(leg === this.legs[0] ? RAMP : into + i, leg.length - into - i);
        if (edge >= RAMP) continue;
        part.left[i]! *= edge / RAMP;
        part.right[i]! *= edge / RAMP;
      }
      for (const [track, peak] of this.mixer.quantum(Math.floor((leg.at + into * this.course.rate) / QUANTUM)).peaks) tracks[track] = peak;
    });
    this.raw.set(index, out);
    this.peaks.set(index, { left: loudest(out.left), right: loudest(out.right), tracks });
    this.peaks.delete(index - 1000);
    return out;
  }
}

export interface LiveSoundOptions {
  mediaUrl: MediaUrl;
  onProblem: (assetId: string, message: string) => void;
  /** Called often while something plays, and whenever sound that was missing has arrived. */
  onTick: () => void;
}

export class LiveSound {
  private readonly mixer: Mixer;
  private readonly speakers: Speakers;
  private run: Run | null = null;
  private snippet: Run | null = null;
  private wanted: number | null = null;
  private scrubbedAt = 0;
  private timer: ReturnType<typeof setTimeout> | undefined;

  constructor(private readonly options: LiveSoundOptions) {
    const onRecovered = () => {
      this.mixer.forget();
      this.run?.renew();
    };
    this.mixer = new Mixer(new SoundLibrary({ mediaUrl: options.mediaUrl, strict: false, onProblem: options.onProblem, onRecovered }));
    this.speakers = new Speakers(() => {
      this.run?.pump();
      this.snippet?.pump();
      options.onTick();
    });
  }

  /** Follows the project. What is playing changes within a tenth of a second. */
  load(project: Project, sequenceId: string): void {
    if (this.mixer.update(project, sequenceId)) this.run?.renew();
  }

  /** Fetches the sound around a place, so playing from there starts at once. */
  prepare(at: number): void {
    void this.mixer.load(at, at + FETCH / 2);
  }

  /** Gets ready to play. It starts when `go(true)` is called on the result. */
  start(course: Course): Run {
    this.stop();
    this.run = new Run(this.mixer, course, this.speakers.start(), this.options.onTick);
    return this.run;
  }

  stop(): void {
    clearTimeout(this.timer);
    this.wanted = null;
    this.snippet?.stop();
    this.snippet = null;
    this.run?.stop();
    this.run = null;
  }

  /** Lets a scrap of sound be heard where the playhead is being dragged. The newest place wins. */
  scrub(at: number): void {
    this.wanted = at;
    clearTimeout(this.timer);
    this.timer = setTimeout(() => void this.sound(at), Math.max(0, this.scrubbedAt + SCRUB_EVERY_MS - performance.now()));
  }

  setVolume(volume: number): void {
    this.speakers.setVolume(volume);
  }

  dispose(): void {
    this.stop();
    this.speakers.dispose();
  }

  private async sound(at: number): Promise<void> {
    const to = at + SCRUB * QUANTUM;
    await this.mixer.load(at, to);
    if (this.wanted !== at) return;
    this.scrubbedAt = performance.now();
    this.snippet?.stop();
    const snippet = new Run(this.mixer, { at, rate: 1, from: at, to, loop: false }, this.speakers.start(), () => {
      if (snippet.primed && snippet === this.snippet) snippet.go(true);
    });
    this.snippet = snippet;
  }
}
