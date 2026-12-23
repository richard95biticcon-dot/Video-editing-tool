/** Cuts out of a film whatever was clicked on in one of its pictures, and writes the result as a grey film. */
import type { Range } from '@cutroom/core';
import { VideoSampleSink } from 'mediabunny';
import { clock } from '../lib/format';
import { Refusal, serve, type Tell } from './calls';
import { chase } from './chase';
import type { Clicks, CutPoint } from './index';
import { MatteFilm } from './matteFilm';
import { coverOf, type Mask } from './object';
import { areaOf, clicksIn, type Area } from './outline';
import type { Picture } from './pixels';
import { bothWays, open, Reader, refusal, type Copies } from './reading';
import { selectIn } from './select';
import { Following, reaches } from './thing';
import { Tracker, type Place } from './tracker';
import type { Film } from './video';

/** Seconds. The two copies of a film round the times of their frames differently. */
const HAIR = 2e-3;
/** Pixels along the longer side: of the copy on which is judged what belongs to it, of the one in which it is followed, and of what the model is shown. */
const [SMALL, LONG, VIEW] = [854, 640, 1024];

const WHOLE = { x: 0, y: 0, width: 1, height: 1 };

/** Shows the model a part of a frame, given in shares of it. Clicks are shares of that part. */
async function pictureOf({ track }: Film, t: number, part: Area, tell: Tell): Promise<(clicks: readonly CutPoint[]) => Mask> {
  const sample = await new VideoSampleSink(track).getSample(t + HAIR);
  if (!sample) throw refusal();
  const [x, y, w, h] = [part.x * track.displayWidth, part.y * track.displayHeight, part.width * track.displayWidth, part.height * track.displayHeight];
  const scale = Math.min(1, VIEW / Math.max(w, h));
  const canvas = new OffscreenCanvas(Math.max(1, Math.round(w * scale)), Math.max(1, Math.round(h * scale)));
  sample.draw(canvas.getContext('2d')!, x, y, w, h, 0, 0, canvas.width, canvas.height);
  sample.close();
  return selectIn(canvas.transferToImageBitmap(), tell);
}

/** Says that a thing is too plain to be followed by what is in it. */
const PLAIN = Symbol('plain');

/** The frame that is shown while somebody clicks. */
let shown: { t: number; look: (clicks: readonly CutPoint[]) => Mask } | undefined;

const jobs = {
  /** What lies under the clicks in the frame at `t`: a picture that covers everything else. Asked about the same frame again it answers much sooner. */
  select: async (tell: Tell, copies: Copies, t: number, points: readonly CutPoint[]): Promise<ImageBitmap> => {
    if (shown?.t !== t) shown = { t, look: await pictureOf(await open(copies), t, WHOLE, tell) };
    return tell.give(await coverOf(shown.look(points)));
  },

  /** Whatever lies under the clicks in these pictures of the film. Outside of the part the grey film is empty. */
  matte: async (tell: Tell, copies: Copies, clicked: readonly Clicks[], part: Range, cuts: readonly number[]): Promise<Blob> => {
    const matte = await MatteFilm.open(copies.full, copies.proxy, SMALL, 2);
    const reader = new Reader(await open(copies), LONG, cuts, true);
    const times = await matte.times(part);
    const frameAt = (t: number) => frameIn(times, t);
    const inFrame = new Map<number, CutPoint[]>();
    for (const { at, points } of clicked) inFrame.set(frameAt(at), [...(inFrame.get(frameAt(at)) ?? []), ...points]);
    const frames = [...inFrame.keys()].sort((a, b) => a - b);
    const shots = cuts.map((cut) => times.findIndex((t) => t + HAIR >= cut)).filter((i) => i > 0);

    const parts: { from: number; following: Following }[] = [];
    for (const [k, [from, to]] of reaches(frames, times.length, shots).entries()) {
      const told = (share: number | null, message?: string) => tell.progress(share === null ? null : (0.75 * (from + share * (to - from + 1))) / times.length, message);
      const clicks = { first: frames[k]! - from, points: inFrame.get(frames[k]!)! };
      parts.push({ from, following: await follow({ ...tell, progress: told }, matte, reader, times.slice(from, to + 1), clicks, shots.map((i) => i - from)) });
    }
    const { w, h } = matte;
    const maskOf = (small: OffscreenCanvasRenderingContext2D, t: number) => {
      const i = frameAt(t);
      const { from, following } = parts.findLast((p) => p.from <= i)!;
      return following.mask(i - from, small.getImageData(0, 0, w, h)) ?? new Float32Array(w * h);
    };
    return matte.write(part, maskOf, (share) => tell.progress(0.75 + share * 0.25, 'Cutting it out'));
  },
};

const frameIn = (times: readonly number[], t: number): number => Math.max(0, times.findLastIndex((time) => time <= t + HAIR));

/** Goes with a thing from the frame in which it was clicked on to both ends of a stretch of the film, given by the times of its frames. */
async function follow(tell: Tell, matte: MatteFilm, reader: Reader, times: readonly number[], { first, points }: { first: number; points: readonly CutPoint[] }, shots: readonly number[]): Promise<Following> {
  const { w: width, h: height, film } = matte;
  const quiet = { ...tell, progress: () => {} };
  const [at, last] = [times[first]!, times[times.length - 1]!];
  tell.progress(null, 'Looking at what you clicked on');
  const seen = (await pictureOf(film, at, WHOLE, tell))(points);
  const box = areaOf(seen.data, seen.width, seen.height);
  if (!box) throw new Refusal(`Nothing was found where you clicked in the picture at ${clock(at)}.`, 'Click in the middle of the thing.');

  // Where it goes, roughly.
  const [kx, ky] = [reader.width / seen.width, reader.height / seen.height];
  const mark: Place = { x: (box.x + 0.5 + box.width / 2) * kx - 0.5, y: (box.y + 0.5 + box.height / 2) * ky - 0.5, width: box.width * kx, height: box.height * ky, turn: 0 };
  const followed = { ...tell, progress: (share: number | null, message?: string) => tell.progress(share && share * 0.13, message) };
  const { runs, lost } = await bothWays(followed, reader, at + HAIR, { start: times[0]!, end: last + 2 * HAIR }, { back: true, on: true }, async (frames) => {
    let begins = at;
    return chase(frames, mark, ({ t, picture }) => {
      begins = t;
      if (!Tracker.canFollow(picture, mark)) throw PLAIN;
    }).catch((reason) => {
      if (reason !== PLAIN) throw reason;
      return { runs: [[{ t: begins, place: mark }]], lost: [], unsure: [] };
    });
  });
  const [bx, by] = [width / reader.width, height / reader.height];
  const chased: (Place | null)[] = times.map(() => null);
  for (const { t, place: p } of runs.flat()) chased[frameIn(times, t)] = { x: (p.x + 0.5) * bx - 0.5, y: (p.y + 0.5) * by - 0.5, width: p.width * bx, height: p.height * by, turn: p.turn };
  // Nothing goes on into another shot, whether that begins with the next frame or, on the way back, with the one before.
  const walls = new Set([...lost.filter(({ why }) => why === 'cut').map(({ t }) => frameIn(times, t)), ...shots.map((i) => (i > first ? i : i - 1))]);

  // How it looks on the way.
  const sink = new VideoSampleSink(film.track);
  const small = new OffscreenCanvas(width, height).getContext('2d', { willReadFrequently: true })!;
  const read = async (from: number, to: number): Promise<Picture[]> => {
    const pictures: Picture[] = [];
    for await (const sample of sink.samplesAtTimestamps(times.slice(from, to + 1).map((t) => t + HAIR))) {
      sample!.draw(small, 0, 0, width, height);
      sample!.close();
      pictures.push(small.getImageData(0, 0, width, height));
    }
    return pictures;
  };
  const fps = (times.length - 1) / (last - times[0]!) || 30;
  const look = async (i: number, area: Area, clicks: readonly CutPoint[]) =>
    (await pictureOf(film, times[i]!, { x: (area.x + 0.5) / width, y: (area.y + 0.5) / height, width: area.width / width, height: area.height / height }, quiet))(clicksIn(clicks, area));
  const following = new Following({ width, height, read, look }, { places: chased, cuts: walls, fps, first, clicks: points.map(({ x, y, keep }) => ({ x: x * width - 0.5, y: y * height - 0.5, keep })) });
  await following.go(seen, (share) => tell.progress(0.13 + 0.87 * share, 'Finding its edges'));
  return following;
}

export type ThingJobs = typeof jobs;

serve(jobs);
