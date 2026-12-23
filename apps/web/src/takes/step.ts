/** Plays several videos at the same moment. The one that is heard leads as long as it lasts, because a sound must not be hurried. The others are kept beside it. */

export type Film = Pick<HTMLVideoElement, 'currentTime' | 'playbackRate' | 'muted' | 'paused' | 'ended' | 'seeking' | 'readyState' | 'play' | 'pause'>;

export interface Part {
  id: string;
  film: Film;
  /** Seconds of the file: where the comparison begins in it, and how much of it there is from there on. */
  from: number;
  length: number;
}

export interface Running {
  /** Seconds since the beginning of the comparison. */
  time: number;
  playing: boolean;
  waiting: boolean;
}

/** The last picture of a file is a little before its end. */
const LAST = 0.05;
/** So close to the right moment is right, in seconds. */
const CLOSE = 0.02;
/** Up to here a video catches up by running faster or slower. Further off it jumps. */
const FAR = 0.4;
/** Enough of a video is there to go on, as browsers count it. */
const READY = 3;
/** Milliseconds after which a start no longer waits for a video that does not get ready. */
const PATIENCE = 4000;
/** Shorter waits need not be shown. */
const NOTICED = 250;

export class InStep {
  private parts: Part[] = [];
  private heard: string | null = null;
  private loop = true;
  private running: Running = { time: 0, playing: false, waiting: false };
  /** When the start was asked for. Null once they run, and while they stand. */
  private since: number | null = null;
  /** Where each one was sent last. A file that ends sooner than it says never gets there, and is not sent again. */
  private readonly sent = new Map<Film, number>();

  constructor(private readonly tell: (running: Running) => void, private readonly clock = () => performance.now()) {}

  get length(): number {
    return Math.max(0, ...this.parts.map((p) => p.length));
  }

  /** Changes what is compared. It goes on where it was, as far as that is still there. */
  use(parts: Part[]): void {
    for (const { film } of this.parts) if (!parts.some((p) => p.film === film)) film.pause();
    this.parts = parts;
    this.sent.clear();
    this.listen(this.heard);
    this.seek(this.running.time);
  }

  /** Null: nothing is heard. */
  listen(id: string | null): void {
    this.heard = id;
    for (const part of this.parts) part.film.muted = part.id !== id;
  }

  repeat(loop: boolean): void {
    this.loop = loop;
  }

  seek(time: number): void {
    this.report({ time: Math.min(Math.max(0, time), Math.max(0, this.length - LAST)) });
    if (this.running.playing) this.start();
  }

  toggle(): void {
    if (this.running.playing) this.pause();
    else this.play();
  }

  play(): void {
    if (!this.parts.length) return;
    this.report({ playing: true, ...(this.running.time < this.length - LAST ? {} : { time: 0 }) });
    this.start();
  }

  pause(): void {
    this.hold();
    this.since = null;
    this.report({ playing: false, waiting: false });
  }

  /** Has to be called for every picture on the screen, also while nothing plays: then it brings all to the moment that was chosen last. */
  tick(): void {
    if (!this.running.playing) return void this.settle();
    if (this.since !== null) return this.begin(this.since);
    const lead = this.lead();
    if (lead?.film.ended) this.report({ time: Math.max(this.running.time, lead.length) });
    // Somebody else stopped it, such as a key on a headset.
    else if (lead?.film.paused) return this.pause();
    else if (lead) {
      lead.film.playbackRate = 1;
      this.report({ time: Math.max(this.running.time, lead.film.currentTime - lead.from) });
    }
    if (this.running.time >= this.length - LAST) return this.loop ? this.seek(0) : this.pause();
    for (const part of this.parts) if (part !== lead) this.follow(part);
  }

  private readonly goesOn = ({ length }: Part): boolean => this.running.time < length - LAST;

  private lead(): Part | undefined {
    const on = this.parts.filter(this.goesOn);
    return on.find((p) => p.id === this.heard) ?? on.sort((a, b) => b.length - a.length)[0];
  }

  /** Where a file should be now. One that is over stays on its last picture. */
  private placeOf({ from, length }: Part): number {
    return from + Math.min(this.running.time, Math.max(0, length - LAST));
  }

  private send(film: Film, place: number): void {
    this.sent.set(film, place);
    film.currentTime = place;
  }

  private hold(): void {
    for (const { film } of this.parts) {
      if (!film.paused) film.pause();
      film.playbackRate = 1;
    }
  }

  /** True when all show the moment. One that is still on its way somewhere is left alone until it is there. */
  private settle(): boolean {
    let done = true;
    for (const part of this.parts) {
      const place = this.placeOf(part);
      if (part.film.seeking) done = false;
      else if (Math.abs(part.film.currentTime - place) > CLOSE / 2 && this.sent.get(part.film) !== place) {
        this.send(part.film, place);
        done = false;
      }
    }
    return done;
  }

  private start(): void {
    this.hold();
    this.since = this.clock();
  }

  /** Nobody begins before all can. */
  private begin(since: number): void {
    const on = this.parts.filter(this.goesOn);
    const late = this.clock() - since;
    if (!(this.settle() && on.every((p) => p.film.readyState >= READY)) && late < PATIENCE) {
      if (late > NOTICED) this.report({ waiting: true });
      return;
    }
    this.since = null;
    this.report({ waiting: false });
    for (const { film } of on) this.run(film);
  }

  private follow(part: Part): void {
    const { film } = part;
    const place = this.placeOf(part);
    if (!this.goesOn(part)) {
      if (!film.paused) {
        film.pause();
        this.send(film, place);
      }
      return;
    }
    if (film.seeking || film.ended) return;
    if (film.paused) return this.run(film);
    const behind = place - film.currentTime;
    if (Math.abs(behind) > FAR) this.send(film, place);
    else film.playbackRate = Math.abs(behind) < CLOSE ? 1 : 1 + Math.min(0.5, Math.max(-0.5, behind * 2));
  }

  /** A start that is taken back before it happened is no mistake. */
  private run(film: Film): void {
    this.sent.delete(film);
    film.play().catch(() => {});
  }

  private report(change: Partial<Running>): void {
    const next = { ...this.running, ...change };
    if (next.time === this.running.time && next.playing === this.running.playing && next.waiting === this.running.waiting) return;
    this.running = next;
    this.tell(next);
  }
}
