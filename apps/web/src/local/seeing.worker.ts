/** Looks at every frame of a stretch of film: follows what was marked, goes along with faces, and measures how the camera shook. */
import { mergeRanges, packShake, type Appearance, type FaceBox, type Range, type ShakeTrack, type Sighting } from '@cutroom/core';
import { CanvasSink, VideoSampleSink } from 'mediabunny';
import { Refusal, serve, type Tell } from './calls';
import { glance, greyOf, isCut, pyramid, type Grey, type Pyramid } from './flow';
import type { Picture } from './pixels';
import { ShakeMeter } from './shake';
import { Tracker, type Lost, type Place } from './tracker';
import { Trails } from './trails';
import { openFilm, type Film } from './video';

/** The original of a video and the server's small copy of it, whose frames have the same times. */
export interface Copies {
  full: string;
  proxy: string | undefined;
}

/** Why something could not be followed any further, and when: seconds of the file. */
export interface End {
  t: number;
  why: Lost | 'cut';
}

export interface Followed {
  run: Sighting[];
  before?: End;
  after?: End;
}

interface Frame {
  t: number;
  picture: Pyramid;
  sight: Float32Array;
}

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
  ) {
    const { displayWidth, displayHeight } = film.track;
    const scale = Math.min(1, long / Math.max(displayWidth, displayHeight));
    [this.width, this.height] = [Math.round(displayWidth * scale), Math.round(displayHeight * scale)];
    this.context = new OffscreenCanvas(this.width, this.height).getContext('2d', { willReadFrequently: true })!;
    this.context.imageSmoothingQuality = 'medium';
  }

  private async *greys(start: number, end: number): AsyncGenerator<{ t: number; grey: Grey }> {
    const { width, height, context } = this;
    for await (const sample of new VideoSampleSink(this.film.track).samples(start, end)) {
      sample.draw(context, 0, 0, width, height);
      const t = sample.timestamp;
      sample.close();
      yield { t, grey: greyOf(context.getImageData(0, 0, width, height)) };
    }
  }

  /** From the frame that is on screen at `start` to the last one that begins before `end`. */
  async *forwards(start: number, end: number): AsyncGenerator<Frame> {
    for await (const { t, grey } of this.greys(start, end)) yield frameOf(t, grey);
  }

  /** The other way round. A film can only be read forwards, so this takes one short piece after the other. */
  async *backwards(start: number, end: number): AsyncGenerator<Frame> {
    for (let to = end, from = end; from > start; ) {
      from = Math.max(start, to - PIECE);
      const piece: { t: number; grey: Grey }[] = [];
      for await (const read of this.greys(from, to)) if (read.t < to) piece.push(read);
      for (const { t, grey } of piece.reverse()) yield frameOf(t, grey);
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

const frameOf = (t: number, grey: Grey): Frame => {
  const picture = pyramid(grey, LEVELS);
  return { t, picture, sight: glance(picture) };
};

/** Follows from the first of these frames on, until they end or it is lost. */
async function chase(frames: AsyncGenerator<Frame>, reader: Reader, mark: Omit<Sighting, 't'>, seen: (t: number) => void): Promise<{ run: Sighting[]; end?: End }> {
  const { width, height } = reader;
  const run: Sighting[] = [];
  const note = (t: number, place: Place) => run.push({ t, x: (place.x + 0.5) / width, y: (place.y + 0.5) / height, width: place.width / width, height: place.height / height, turn: (place.turn * 180) / Math.PI });
  let tracker: Tracker | undefined;
  let before: Frame | undefined;
  let leaving: Place[] | undefined;
  let end: End | undefined;
  for await (const frame of frames) {
    seen(frame.t);
    if (!tracker || !before) {
      const place = { x: mark.x * width - 0.5, y: mark.y * height - 0.5, width: mark.width * width, height: mark.height * height, turn: (mark.turn * Math.PI) / 180 };
      if (!Tracker.canFollow(frame.picture, place)) throw new Refusal('There is nothing in the box to hold on to.', 'Draw it around something with edges or detail, or make it larger.');
      tracker = new Tracker(frame.picture, place);
      note(frame.t, place);
    } else if (leaving) {
      const place = leaving.shift();
      if (!place || reader.cut(before, frame)) break;
      note(frame.t, place);
    } else {
      const place = reader.known(before, frame) ? null : tracker.next(frame.picture);
      if (place) note(frame.t, place);
      else {
        end = { t: frame.t, why: reader.cut(before, frame) ? 'cut' : tracker.lost! };
        leaving = end.why === 'left' ? tracker.leaving(60) : [];
        const next = leaving.shift();
        if (!next) break;
        note(frame.t, next);
      }
    }
    before = frame;
  }
  return { run, ...(end ? { end } : {}) };
}

const jobs = {
  /** `mark` says what and where in the frame at its time. `ways` says whether to go back to the start of the range, on to its end, or both. */
  follow: async (tell: Tell, copies: Copies, mark: Sighting, { start, end }: Range, cuts: readonly number[], ways: { back: boolean; on: boolean }): Promise<Followed> => {
    const short = ({ track }: Film) => Math.min(mark.width * track.displayWidth, mark.height * track.displayHeight);
    const film = await open(copies, (small) => short(small) >= SHORT / 2);
    const { displayWidth, displayHeight } = film.track;
    const long = Math.max(displayWidth, displayHeight);
    const reader = new Reader(film, Math.min(LONGEST, Math.max(LONG, (long * SHORT) / Math.max(1, short(film)))), cuts);
    const spans = [ways.on ? end - mark.t : 0, ways.back ? mark.t - start : 0].map((s) => Math.max(0, s));
    const total = spans[0]! + spans[1]! || 1;
    const told = (before: number) => (t: number) => tell.progress(Math.min(1, (before + Math.abs(t - mark.t)) / total), 'Following it');
    const on = await chase(reader.forwards(mark.t, ways.on ? end : mark.t + 1e-6), reader, mark, told(0));
    const [first] = on.run;
    if (!first) throw refusal();
    if (!ways.back || first.t <= start) return { run: on.run, ...(on.end ? { after: on.end } : {}) };
    // It starts from the marked frame again, and only then goes back.
    const back = await chase(reader.backwards(start, first.t + 1e-6), reader, mark, told(spans[0]!));
    return { run: [...back.run.slice(1).reverse(), ...on.run], ...(back.end ? { before: back.end } : {}), ...(on.end ? { after: on.end } : {}) };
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

  /** Small copies of frames in their own colours, for measuring them. Without times it is a still. */
  pictures: async (tell: Tell, { full, proxy }: Copies, times: readonly number[] | null, long: number): Promise<Picture[]> => {
    const small = (from: CanvasImageSource, width: number, height: number): Picture => {
      const scale = Math.min(1, long / Math.max(width, height));
      const canvas = new OffscreenCanvas(Math.max(1, Math.round(width * scale)), Math.max(1, Math.round(height * scale)));
      const context = canvas.getContext('2d', { willReadFrequently: true })!;
      context.imageSmoothingQuality = 'medium';
      context.drawImage(from, 0, 0, canvas.width, canvas.height);
      const { data } = context.getImageData(0, 0, canvas.width, canvas.height);
      return tell.give({ width: canvas.width, height: canvas.height, data }, data.buffer);
    };
    if (!times) {
      const still = await createImageBitmap(await (await fetch(full)).blob());
      return [small(still, still.width, still.height)];
    }
    const film = await openFilm(proxy ?? full);
    const out: Picture[] = [];
    const wanted = [...times].sort((a, b) => a - b).map((t) => Math.min(film.end - 1e-3, Math.max(film.start, t)));
    for await (const shot of new CanvasSink(film.track, { poolSize: 1 }).canvasesAtTimestamps(wanted)) {
      if (shot) out.push(small(shot.canvas, shot.canvas.width, shot.canvas.height));
      tell.progress(out.length / wanted.length, 'Looking at the picture');
    }
    if (!out.length) throw refusal();
    return out;
  },
};

export type SeeingJobs = typeof jobs;

serve(jobs);
