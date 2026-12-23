/** Cuts out of a film whatever was clicked on in one of its pictures, and writes the result as a grey film. */
import type { Range } from '@cutroom/core';
import { VideoSampleSink } from 'mediabunny';
import { Refusal, serve, type Tell } from './calls';
import { chase } from './chase';
import type { CutPoint } from './index';
import { MatteFilm } from './matteFilm';
import type { Mask } from './object';
import { areaOf, clicksIn, type Area } from './outline';
import type { Picture } from './pixels';
import { bothWays, open, Reader, refusal, type Copies } from './reading';
import { selectIn } from './select';
import { Following } from './thing';
import { Tracker, type Place } from './tracker';
import type { Film } from './video';

/** Pixels along the longer side: of the copy on which is judged what belongs to it, of the one in which it is followed, and of what the model is shown. */
const [SMALL, LONG, VIEW] = [854, 640, 1024];

/** Looks at frames of a film. An area is in pixels of a copy `width` by `height`. */
function lookingAt(film: Film, width: number, height: number, tell: Tell) {
  const { displayWidth, displayHeight } = film.track;
  const sink = new VideoSampleSink(film.track);
  return async (t: number, area: Area, clicks: readonly CutPoint[]): Promise<Mask> => {
    const sample = await sink.getSample(t);
    if (!sample) throw refusal();
    const [x, y, w, h] = [((area.x + 0.5) / width) * displayWidth, ((area.y + 0.5) / height) * displayHeight, (area.width / width) * displayWidth, (area.height / height) * displayHeight];
    const scale = Math.min(1, VIEW / Math.max(w, h));
    const canvas = new OffscreenCanvas(Math.max(1, Math.round(w * scale)), Math.max(1, Math.round(h * scale)));
    sample.draw(canvas.getContext('2d')!, x, y, w, h, 0, 0, canvas.width, canvas.height);
    sample.close();
    return (await selectIn(canvas.transferToImageBitmap(), tell))(clicksIn(clicks, area));
  };
}

const jobs = {
  /** What lies under the clicks in the frame at `t`: a picture that covers everything else. */
  select: async (tell: Tell, copies: Copies, t: number, points: readonly CutPoint[]): Promise<ImageBitmap> => {
    const film = await open(copies);
    const { width, height, data } = await lookingAt(film, 1, 1, tell)(t, { x: -0.5, y: -0.5, width: 1, height: 1 }, points.map(({ x, y, keep }) => ({ x: x - 0.5, y: y - 0.5, keep })));
    const cover = new ImageData(width, height);
    data.forEach((v, i) => (cover.data[i * 4 + 3] = Math.round((1 - v) * 255)));
    return createImageBitmap(cover);
  },

  /** `points` were clicked in the frame at `at`. Outside of the part the grey film is empty. */
  matte: async (tell: Tell, copies: Copies, at: number, points: readonly CutPoint[], part: Range, cuts: readonly number[]): Promise<Blob> => {
    const matte = await MatteFilm.open(copies.full, copies.proxy, SMALL, 2);
    const { w: width, h: height, film } = matte;
    const lookAt = lookingAt(film, width, height, tell);
    const clicks = points.map(({ x, y, keep }) => ({ x: x * width - 0.5, y: y * height - 0.5, keep }));

    tell.progress(null, 'Looking at what you clicked on');
    const seen = await lookAt(at, { x: -0.5, y: -0.5, width, height }, clicks);
    const box = areaOf(seen.data, seen.width, seen.height);
    if (!box) throw new Refusal('Nothing was found where you clicked.', 'Click in the middle of the thing.');

    // Where it goes, roughly.
    const reader = new Reader(await open(copies), LONG, cuts, true);
    const [kx, ky] = [reader.width / seen.width, reader.height / seen.height];
    const mark: Place = { x: (box.x + 0.5 + box.width / 2) * kx - 0.5, y: (box.y + 0.5 + box.height / 2) * ky - 0.5, width: box.width * kx, height: box.height * ky, turn: 0 };
    const times: number[] = [];
    const followed = { ...tell, progress: (share: number | null, message?: string) => tell.progress(share && share * 0.1, message) };
    const { runs, lost } = await bothWays(followed, reader, at, part, { back: true, on: true }, (frames) => chase(frames, mark, ({ picture }) => {
      if (!Tracker.canFollow(picture, mark)) throw new Refusal('There is nothing in it to hold on to.', 'Choose a moment at which it is sharp.');
    }), (t) => times.push(t));
    const all = [...new Set(times)].sort((a, b) => a - b);
    const frames = new Map(all.map((t, i) => [t, i]));
    const [bx, by] = [width / reader.width, height / reader.height];
    const chased: (Place | null)[] = all.map(() => null);
    for (const { t, place: p } of runs.flat()) chased[frames.get(t)!] = { x: (p.x + 0.5) * bx - 0.5, y: (p.y + 0.5) * by - 0.5, width: p.width * bx, height: p.height * by, turn: p.turn };

    // How it looks on the way.
    const sink = new VideoSampleSink(film.track);
    const small = new OffscreenCanvas(width, height).getContext('2d', { willReadFrequently: true })!;
    const read = async (from: number, to: number): Promise<Picture[]> => {
      const pictures: Picture[] = [];
      for await (const sample of sink.samplesAtTimestamps(all.slice(from, to + 1))) {
        sample!.draw(small, 0, 0, width, height);
        sample!.close();
        pictures.push(small.getImageData(0, 0, width, height));
      }
      return pictures;
    };
    const fps = (all.length - 1) / Math.max(1e-3, all[all.length - 1]! - all[0]!);
    const first = chased.reduce((best, place, i) => (place && Math.abs(all[i]! - at) < Math.abs(all[best]! - at) ? i : best), chased.findIndex(Boolean));
    const following = new Following({ width, height, read, look: (i, area, some) => lookAt(all[i]!, area, some) }, { places: chased, cuts: new Set(lost.filter(({ why }) => why === 'cut').map(({ t }) => frames.get(t)!)), fps, first, clicks });
    await following.go(seen, (share) => tell.progress(0.1 + 0.65 * share, 'Finding its edges'));

    let i = 0;
    return matte.write(part, (context, t) => {
      while (i + 1 < all.length && Math.abs(all[i + 1]! - t) <= Math.abs(all[i]! - t)) i++;
      return following.mask(i, context.getImageData(0, 0, width, height)) ?? new Float32Array(width * height);
    }, (share) => tell.progress(0.75 + share * 0.25, 'Cutting it out'));
  },
};

export type ThingJobs = typeof jobs;

serve(jobs);
