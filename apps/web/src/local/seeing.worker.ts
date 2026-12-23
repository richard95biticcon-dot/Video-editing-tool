/** Looks at every frame of a stretch of film: follows what was marked, goes along with faces, and measures how the camera shook. */
import { isSurface, mergeRanges, packShake, type Appearance, type FaceBox, type FlatSighting, type Quad, type Range, type ShakeTrack, type Sighting } from '@cutroom/core';
import { CanvasSink } from 'mediabunny';
import { Refusal, serve, type Tell } from './calls';
import { chase } from './chase';
import { greyOf, type Grey } from './flow';
import { Plane, meanSide } from './plane';
import { followFlat } from './planeFilm';
import { bothWays, open, Reader, refusal, type Copies, type Followed, type Frame } from './reading';
import { ShakeMeter } from './shake';
import { snapQuad, type Snapped } from './snap';
import { Tracker, type Place } from './tracker';
import { Trails } from './trails';
import { openFilm, type Film } from './video';

/** Pixels along the longer side. Movement is found to a small part of one of them. */
const LONG = 640;
/** Things smaller than this are looked at in a larger picture, up to the longest one that is still quick. */
const SHORT = 72;
const LONGEST = 1600;
/** What lies on something flat has to fit on it to a part of a pixel, so that is looked at in more detail. */
const FLAT = 1280;

/** Four corners as fractions of the picture, and where they are among its pixels. */
type Room = { width: number; height: number };
const quadIn = (at: readonly number[], { width, height }: Room): Quad => [0, 2, 4, 6].map((i) => [at[i]! * width - 0.5, at[i + 1]! * height - 0.5]) as unknown as Quad;
const shares = (quad: Quad, { width, height }: Room): number[] => quad.flatMap(([x, y]) => [(x + 0.5) / width, (y + 0.5) / height]);

/** The original, where it can be read, because the small copy blurs the edges. */
async function sharp({ full, proxy }: Copies, at: readonly number[], cuts: readonly number[] = []): Promise<Reader> {
  const film = await openFilm(full).catch((error: unknown) => {
    if (!proxy || proxy === full) throw error;
    return openFilm(proxy);
  });
  const { displayWidth: width, displayHeight: height } = film.track;
  const small = meanSide(quadIn(at, { width, height }));
  return new Reader(film, Math.min(LONGEST, Math.max(FLAT, (Math.max(width, height) * SHORT) / Math.max(1, small))), cuts);
}

const jobs = {
  /** `mark` says what and where in the frame at its time. `ways` says whether to go back to the start of the range, on to its end, or both. */
  follow: async (tell: Tell, copies: Copies, mark: Sighting, stretch: Range, cuts: readonly number[], ways: { back: boolean; on: boolean }): Promise<Followed> => {
    const short = ({ track }: Film) => Math.min(mark.width * track.displayWidth, mark.height * track.displayHeight);
    const film = await open(copies, (small) => short(small) >= SHORT / 2);
    const { displayWidth, displayHeight } = film.track;
    const reader = new Reader(film, Math.min(LONGEST, Math.max(LONG, (Math.max(displayWidth, displayHeight) * SHORT) / Math.max(1, short(film)))), cuts, true);
    const { width, height } = reader;
    const place = { x: mark.x * width - 0.5, y: mark.y * height - 0.5, width: mark.width * width, height: mark.height * height, turn: (mark.turn * Math.PI) / 180 };
    const { runs, ...rest } = await bothWays(tell, reader, mark.t, stretch, ways, (frames) => chase(frames, place, ({ picture }) => {
      if (!Tracker.canFollow(picture, place)) throw new Refusal('There is nothing in the box to hold on to.', 'Draw it around something with edges or detail, or make it larger.');
    }));
    const sighting = ({ t, place }: { t: number; place: Place }): Sighting => ({
      t, x: (place.x + 0.5) / width, y: (place.y + 0.5) / height, width: place.width / width, height: place.height / height, turn: (place.turn * 180) / Math.PI,
    });
    return { runs: runs.map((run) => run.map(sighting)), ...rest };
  },

  /** The same for something flat with its four corners, exactly enough to lay something else on it. */
  surface: async (tell: Tell, copies: Copies, mark: FlatSighting, stretch: Range, cuts: readonly number[], ways: { back: boolean; on: boolean }): Promise<Followed<FlatSighting>> => {
    const reader = await sharp(copies, mark.at, cuts);
    const quad = quadIn(mark.at, reader);
    const { runs, ...rest } = await bothWays(tell, reader, mark.t, stretch, ways, (frames) => followFlat(frames, quad, ({ picture }) => {
      if (!Plane.canFollow(picture, quad)) throw new Refusal('There is nothing on or around it to hold on to.', 'Put the corners on something with edges that can be seen, at a moment when it is sharp.');
    }));
    return { runs: runs.map((run) => run.map(({ t, quad: now }) => ({ t, at: shares(now, reader) }))), ...rest };
  },

  /** Pulls four corners onto the edges next to them. Without a time it is a still. */
  snap: async (_tell: Tell, copies: Copies, { t, at }: { t: number | null; at: readonly number[] }): Promise<{ at: number[]; sides: Snapped['sides'] }> => {
    const pull = (grey: Grey) => {
      const quad = quadIn(at, grey);
      const { quad: next, sides } = snapQuad(grey, quad, Math.min(40, Math.max(5, 0.1 * meanSide(quad))));
      return { at: isSurface(next) ? shares(next, grey) : [...at], sides };
    };
    if (t !== null) {
      for await (const { picture } of (await sharp(copies, at)).forwards(t, t + 1e-6)) return pull(picture[0]!);
      throw refusal();
    }
    const still = await createImageBitmap(await (await fetch(copies.full)).blob());
    const scale = Math.min(1, LONGEST / Math.max(still.width, still.height));
    const [width, height] = [Math.round(still.width * scale), Math.round(still.height * scale)];
    const context = new OffscreenCanvas(width, height).getContext('2d')!;
    context.drawImage(still, 0, 0, width, height);
    return pull(greyOf(context.getImageData(0, 0, width, height)));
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
