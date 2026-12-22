/** Looks at every frame of a stretch of film: follows what was marked, goes along with faces, and measures how the camera shook. */
import { mergeRanges, packShake, type Appearance, type FaceBox, type Range, type ShakeTrack, type Sighting } from '@cutroom/core';
import { CanvasSink, VideoSampleSink } from 'mediabunny';
import { Refusal, serve, type Tell } from './calls';
import { chase, type Chased, type Frame as Shown, type Loss } from './chase';
import { glance, greyOf, isCut, pyramid, type Grey, type Pyramid } from './flow';
import { ShakeMeter } from './shake';
import { tonesOf, type Tones } from './tint';
import { Tracker, type Place } from './tracker';
import { Trails } from './trails';
import { openFilm, type Film } from './video';

/** The original of a video and the server's small copy of it, whose frames have the same times. */
export interface Copies {
  full: string;
  proxy: string | undefined;
}

export interface Followed {
  /** Unbroken stretches from the first to the last. */
  runs: Sighting[][];
  lost: Loss[];
  /** Where nothing says any more that it is still the same thing. Seconds of the file. */
  unsure: Range[];
}

interface Frame {
  t: number;
  picture: Pyramid;
  sight: Float32Array;
  tones: Tones | undefined;
}

type Read = { t: number; grey: Grey; tones: Tones | undefined };

/** Pixels along the longer side. Movement is found to a small part of one of them. */
const LONG = 640;
/** Things smaller than this are looked at in a larger picture, up to the longest one that is still quick. */
const SHORT = 72;
const LONGEST = 1600;
const LEVELS = 4;
/** Seconds that are read at once on the way back. */
const PIECE = 1;

const refusal = () => new Refusal('This part of the video has no frames.', 'Import the file again if it plays elsewhere.');

/** The small copy opens and decodes everywhere, so the original only has to come in when something is too small in it. */
async function open({ full, proxy }: Copies, enough: (film: Film) => boolean = () => true): Promise<Film> {
  if (!proxy) return openFilm(full);
  const small = await openFilm(proxy);
  if (proxy === full || enough(small)) return small;
  return openFilm(full).catch(() => small);
}

class Reader {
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

/** Follows what was marked in the first of these frames. */
async function followIn(frames: AsyncGenerator<Frame>, reader: Reader, mark: Omit<Sighting, 't'>, seen: (t: number) => void): Promise<Chased> {
  const { width, height } = reader;
  async function* shown(): AsyncGenerator<Shown> {
    let before: Frame | undefined;
    for await (const { t, picture, sight, tones } of frames) {
      seen(t);
      const now = { t, picture, sight, tones };
      const cut = !before ? undefined : reader.known(before, now) ? ('sure' as const) : isCut(before.sight, sight) ? ('maybe' as const) : undefined;
      yield { t, picture, ...(tones ? { tones } : {}), ...(cut ? { cut } : {}) };
      before = now;
    }
  }
  const place = { x: mark.x * width - 0.5, y: mark.y * height - 0.5, width: mark.width * width, height: mark.height * height, turn: (mark.turn * Math.PI) / 180 };
  return chase(shown(), place, ({ picture }) => {
    if (!Tracker.canFollow(picture, place)) throw new Refusal('There is nothing in the box to hold on to.', 'Draw it around something with edges or detail, or make it larger.');
  });
}

const jobs = {
  /** `mark` says what and where in the frame at its time. `ways` says whether to go back to the start of the range, on to its end, or both. */
  follow: async (tell: Tell, copies: Copies, mark: Sighting, { start, end }: Range, cuts: readonly number[], ways: { back: boolean; on: boolean }): Promise<Followed> => {
    const short = ({ track }: Film) => Math.min(mark.width * track.displayWidth, mark.height * track.displayHeight);
    const film = await open(copies, (small) => short(small) >= SHORT / 2);
    const { displayWidth, displayHeight } = film.track;
    const long = Math.max(displayWidth, displayHeight);
    const reader = new Reader(film, Math.min(LONGEST, Math.max(LONG, (long * SHORT) / Math.max(1, short(film)))), cuts, true);
    const spans = [ways.on ? end - mark.t : 0, ways.back ? mark.t - start : 0].map((s) => Math.max(0, s));
    const total = spans[0]! + spans[1]! || 1;
    const told = (before: number) => (t: number) => tell.progress(Math.min(1, (before + Math.abs(t - mark.t)) / total), 'Following it');
    const on = await followIn(reader.forwards(mark.t, ways.on ? end : mark.t + 1e-6), reader, mark, told(0));
    const first = on.runs[0]?.[0];
    if (!first) throw refusal();
    // It starts from the marked frame again, and only then goes back.
    const back = ways.back && first.t > start ? await followIn(reader.backwards(start, first.t + 1e-6), reader, mark, told(spans[0]!)) : { runs: [[first]], lost: [], unsure: [] };
    const [near = [], ...far] = back.runs.map((run) => [...run].reverse());
    const sighting = ({ t, place }: { t: number; place: Place }): Sighting => ({
      t, x: (place.x + 0.5) / reader.width, y: (place.y + 0.5) / reader.height, width: place.width / reader.width, height: place.height / reader.height, turn: (place.turn * 180) / Math.PI,
    });
    return {
      runs: [...far.reverse(), [...near.slice(0, -1), ...on.runs[0]!], ...on.runs.slice(1)].map((run) => run.map(sighting)),
      lost: [...back.lost.reverse(), ...on.lost], unsure: [...back.unsure.reverse(), ...on.unsure],
    };
  },

  shake: async (tell: Tell, copies: Copies, { start, end }: Range, cuts: readonly number[]): Promise<ShakeTrack> => {
    const film = await open(copies);
    const reader = new Reader(film, LONG, cuts);
    const meter = new ShakeMeter();
    const frames: { t: number; x: number; y: number; turn: number; cut: boolean }[] = [];
    let before: Frame | undefined;
    for await (const frame of reader.forwards(start, end)) {
      const cut = before !== undefined && reader.cut(before, frame);
      frames.push({ t: frame.t, ...meter.next(frame.picture, cut), cut });
      before = frame;
      tell.progress(Math.min(1, (frame.t - start) / (end - start)), 'Measuring the shake');
    }
    if (frames.length < 2) throw refusal();
    return packShake(film.track.displayWidth / film.track.displayHeight, frames);
  },

  /** Where these people's faces are in every frame, when they were looked for only once in `every` seconds. */
  faces: async (tell: Tell, copies: Copies, people: readonly Appearance[], every: number, cuts: readonly number[]): Promise<Sighting[][]> => {
    const film = await open(copies);
    const reader = new Reader(film, LONG, cuts);
    const trails = new Trails(people, every);
    const spans = mergeRanges(people.map(({ seen }) => ({ start: Math.max(film.start, seen[0]!.t - every), end: Math.min(film.end, seen[seen.length - 1]!.t + every) })));
    const total = spans.reduce((sum, s) => sum + s.end - s.start, 0);
    let done = 0;
    for (const { start, end } of spans) {
      let before: Frame | undefined;
      for await (const frame of reader.forwards(start, end)) {
        trails.add({ t: frame.t, picture: frame.picture, cut: !before || reader.cut(before, frame) });
        before = frame;
        tell.progress(Math.min(1, (done + frame.t - start) / total), 'Following the faces');
      }
      done += end - start;
    }
    return trails.finish(reader);
  },

  /** A small square picture of each of these faces. Without a time it is a still. */
  portraits: async (tell: Tell, { full, proxy }: Copies, looks: readonly { t: number | null; box: FaceBox }[], side: number): Promise<Blob[]> => {
    const context = new OffscreenCanvas(side, side).getContext('2d')!;
    context.imageSmoothingQuality = 'medium';
    const cut = (from: CanvasImageSource, width: number, height: number, { x, y, w, h }: FaceBox) => {
      const size = 1.7 * Math.max(w * width, h * height);
      context.fillRect(0, 0, side, side);
      context.drawImage(from, x * width - size / 2, y * height - size / 2, size, size, 0, 0, side, side);
      return context.canvas.convertToBlob({ type: 'image/jpeg', quality: 0.85 });
    };
    if (looks.every(({ t }) => t === null)) {
      const still = await createImageBitmap(await (await fetch(full)).blob());
      return Promise.all(looks.map(({ box }) => cut(still, still.width, still.height, box)));
    }
    const film = await openFilm(proxy ?? full);
    const order = looks.map((look, i) => ({ ...look, i })).sort((a, b) => a.t! - b.t!);
    const out: Blob[] = [];
    let k = 0;
    for await (const shot of new CanvasSink(film.track, { poolSize: 1 }).canvasesAtTimestamps(order.map(({ t }) => Math.min(film.end - 1e-3, Math.max(film.start, t!))))) {
      const { box, i } = order[k++]!;
      if (shot) out[i] = await cut(shot.canvas, shot.canvas.width, shot.canvas.height, box);
      tell.progress(k / order.length, 'Taking pictures of the faces');
    }
    return out;
  },
};

export type SeeingJobs = typeof jobs;

serve(jobs);
