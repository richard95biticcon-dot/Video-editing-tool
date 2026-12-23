/** Reads the frames of a film as small grey pictures, forwards and backwards, with a word about every cut between them. */
import type { Range, Sighting } from '@cutroom/core';
import { VideoSampleSink } from 'mediabunny';
import { Refusal, type Tell } from './calls';
import type { Frame as Shown, Loss } from './chase';
import { glance, greyOf, isCut, pyramid, type Grey, type Pyramid } from './flow';
import { tonesOf, type Tones } from './tint';
import { openFilm, type Film } from './video';

/** The original of a video and the server's small copy of it, whose frames have the same times. */
export interface Copies {
  full: string;
  proxy: string | undefined;
}

export interface Frame {
  t: number;
  picture: Pyramid;
  sight: Float32Array;
  tones: Tones | undefined;
}

type Read = { t: number; grey: Grey; tones: Tones | undefined };

const LEVELS = 4;
/** Seconds that are read at once on the way back. */
const PIECE = 1;

/** The small copy opens and decodes everywhere, so the original only has to come in when something is too small in it. */
export async function open({ full, proxy }: Copies, enough: (film: Film) => boolean = () => true): Promise<Film> {
  if (!proxy) return openFilm(full);
  const small = await openFilm(proxy);
  if (proxy === full || enough(small)) return small;
  return openFilm(full).catch(() => small);
}

export class Reader {
  readonly width: number;
  readonly height: number;
  private readonly context: OffscreenCanvasRenderingContext2D;

  /** `cuts` are the moments the server found at which another shot begins. */
  constructor(
    private readonly film: Film,
    long: number,
    private readonly cuts: readonly number[],
    private readonly colours = false,
  ) {
    const { displayWidth, displayHeight } = film.track;
    const scale = Math.min(1, long / Math.max(displayWidth, displayHeight));
    [this.width, this.height] = [Math.round(displayWidth * scale), Math.round(displayHeight * scale)];
    this.context = new OffscreenCanvas(this.width, this.height).getContext('2d', { willReadFrequently: true })!;
    this.context.imageSmoothingQuality = 'medium';
  }

  private async *greys(start: number, end: number): AsyncGenerator<Read> {
    const { width, height, context, colours } = this;
    for await (const sample of new VideoSampleSink(this.film.track).samples(start, end)) {
      sample.draw(context, 0, 0, width, height);
      const t = sample.timestamp;
      sample.close();
      const picture = context.getImageData(0, 0, width, height);
      yield { t, grey: greyOf(picture), tones: colours ? tonesOf(picture) : undefined };
    }
  }

  /** From the frame that is on screen at `start` to the last one that begins before `end`. */
  async *forwards(start: number, end: number): AsyncGenerator<Frame> {
    for await (const read of this.greys(start, end)) yield frameOf(read);
  }

  /** The other way round. A film can only be read forwards, so this takes one short piece after the other. */
  async *backwards(start: number, end: number): AsyncGenerator<Frame> {
    for (let to = end, from = end; from > start; ) {
      from = Math.max(start, to - PIECE);
      const piece: Read[] = [];
      for await (const read of this.greys(from, to)) if (read.t < to) piece.push(read);
      for (const read of piece.reverse()) yield frameOf(read);
      to = piece.length ? piece[piece.length - 1]!.t : from;
    }
  }

  /** Whether the server found a cut between two frames that follow each other. */
  known(a: Frame, b: Frame): boolean {
    const [first, second] = [Math.min(a.t, b.t), Math.max(a.t, b.t)];
    return this.cuts.some((cut) => cut > first + 2e-3 && cut <= second + 2e-3);
  }

  cut = (a: Frame, b: Frame): boolean => this.known(a, b) || isCut(a.sight, b.sight);
}

const frameOf = ({ t, grey, tones }: Read): Frame => {
  const picture = pyramid(grey, LEVELS);
  return { t, picture, sight: glance(picture), tones };
};

/** Frames with a word about every cut between them. */
export async function* shown(frames: AsyncGenerator<Frame>, reader: Reader, seen: (t: number) => void): AsyncGenerator<Shown> {
  let before: Frame | undefined;
  for await (const { t, picture, sight, tones } of frames) {
    seen(t);
    const now = { t, picture, sight, tones };
    const cut = !before ? undefined : reader.known(before, now) ? ('sure' as const) : isCut(before.sight, sight) ? ('maybe' as const) : undefined;
    yield { t, picture, ...(tones ? { tones } : {}), ...(cut ? { cut } : {}) };
    before = now;
  }
}

export interface Followed<Seen = Sighting> {
  /** Unbroken stretches from the first to the last. */
  runs: Seen[][];
  lost: Loss[];
  /** Where nothing says any more that it is still the same thing. Seconds of the file. */
  unsure: Range[];
}

export const refusal = () => new Refusal('This part of the video has no frames.', 'Import the file again if it plays elsewhere.');

/** Follows something from a moment on to the end and back to the start, as far as asked, and puts the two together in the order of time. */
export async function bothWays<Seen extends { t: number }>(
  tell: Tell, reader: Reader, t: number, { start, end }: Range, ways: { back: boolean; on: boolean }, work: (frames: AsyncIterable<Shown>) => Promise<Followed<Seen>>, seen: (t: number) => void = () => {},
): Promise<Followed<Seen>> {
  const spans = [ways.on ? end - t : 0, ways.back ? t - start : 0].map((s) => Math.max(0, s));
  const total = spans[0]! + spans[1]! || 1;
  const told = (before: number) => (now: number) => {
    seen(now);
    tell.progress(Math.min(1, (before + Math.abs(now - t)) / total), 'Following it');
  };
  const on = await work(shown(reader.forwards(t, ways.on ? end : t + 1e-6), reader, told(0)));
  const first = on.runs[0]?.[0];
  if (!first) throw refusal();
  // It starts from the marked frame again, and only then goes back.
  const back = ways.back && first.t > start ? await work(shown(reader.backwards(start, first.t + 1e-6), reader, told(spans[0]!))) : { runs: [[first]], lost: [], unsure: [] };
  const [near = [], ...far] = back.runs.map((run) => [...run].reverse());
  return {
    runs: [...far.reverse(), [...near.slice(0, -1), ...on.runs[0]!], ...on.runs.slice(1)], lost: [...back.lost.reverse(), ...on.lost], unsure: [...back.unsure.reverse(), ...on.unsure],
  };
}
