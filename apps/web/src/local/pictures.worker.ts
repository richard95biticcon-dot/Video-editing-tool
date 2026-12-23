/** Cuts things out of one still picture at a time, away from the page so that stays smooth. */
import { Refusal, serve, type Tell } from './calls';
import { cutFlat, decide, problemWith, study, type FlatOptions, type Problem, type Study } from './flat';
import type { CutPoint } from './index';
import { coverOf, cutObject, type Mask } from './object';
import { shrink, studyFactor, type Picture } from './pixels';
import { drawStroke, type Stroke } from './strokes';

export type How = { by: 'flat'; options: FlatOptions } | { by: 'points'; points: readonly CutPoint[] };

interface Open {
  source: ImageBitmap;
  picture: Picture;
  small: Picture;
  study?: Study;
  select?: (points: readonly CutPoint[]) => Mask;
  /** The last answer of the model, so that saving does not ask again. */
  answer?: { points: string; mask: Mask };
}

let open: Open | undefined;

function current(): Open {
  if (!open) throw new Error('No picture is open.');
  return open;
}

async function load(url: string): Promise<ImageBitmap> {
  const response = await fetch(url).catch(() => undefined);
  if (!response?.ok) throw new Refusal('The picture could not be read.', 'Check that the window running the app is still open, then try again.', 'offline');
  return createImageBitmap(await response.blob()).catch(() => {
    throw new Refusal('Your browser cannot open this picture.', 'Save it as PNG or JPEG and import it again.');
  });
}

const studied = (at: Open, tell: Tell): Study => {
  if (!at.study) tell.progress(null, 'Looking at the backdrop');
  return (at.study ??= study(at.picture));
};

async function maskOf(at: Open, points: readonly CutPoint[], tell: Tell): Promise<Mask> {
  const key = JSON.stringify(points);
  if (at.answer?.points !== key) {
    at.select ??= await (await import('./select')).selectIn(at.source, tell);
    at.answer = { points: key, mask: at.select(points) };
  }
  return at.answer.mask;
}

/** The cutout in the size of `picture`, which is either the whole picture or the small copy for the preview. */
async function cut(at: Open, how: How, picture: Picture, tell: Tell): Promise<Picture> {
  if (how.by === 'points') return cutObject(picture, await maskOf(at, how.points, tell));
  const found = studied(at, tell);
  return cutFlat(picture, picture === at.picture ? found : { ...found, factor: 1 }, how.options);
}

const jobs = {
  open: async (_tell: Tell, url: string): Promise<{ width: number; height: number }> => {
    const source = await load(url);
    const { width, height } = source;
    const context = new OffscreenCanvas(width, height).getContext('2d', { willReadFrequently: true })!;
    context.drawImage(source, 0, 0);
    const picture = { width, height, data: context.getImageData(0, 0, width, height).data };
    open?.source.close();
    open = { source, picture, small: shrink(picture, studyFactor(width, height)) };
    return { width, height };
  },

  /** Whether this picture has a plain backdrop, and the tolerance that fits it. */
  study: (tell: Tell): { tolerance: number; problem: Problem | null } => {
    const found = studied(current(), tell);
    return { tolerance: found.tolerance, problem: problemWith(found, decide(found)) };
  },

  /** What lies under the clicks: a picture that covers everything else. */
  select: async (tell: Tell, points: readonly CutPoint[]): Promise<ImageBitmap> => tell.give(await coverOf(await maskOf(current(), points, tell))),

  preview: async (tell: Tell, how: How): Promise<ImageBitmap> => {
    const at = current();
    const { width, height, data } = await cut(at, how, at.small, tell);
    const bitmap = await createImageBitmap(new ImageData(data as Uint8ClampedArray<ArrayBuffer>, width, height));
    return tell.give(bitmap, bitmap);
  },

  save: async (tell: Tell, how: How, strokes: readonly Stroke[]): Promise<Blob> => {
    const at = current();
    const { width, height, data } = await cut(at, how, at.picture, tell);
    tell.progress(null, 'Saving');
    const canvas = new OffscreenCanvas(width, height);
    const context = canvas.getContext('2d')!;
    context.putImageData(new ImageData(data as Uint8ClampedArray<ArrayBuffer>, width, height), 0, 0);
    for (const stroke of strokes) drawStroke(context, at.source, stroke);
    return canvas.convertToBlob({ type: 'image/png' });
  },
};

export type PictureJobs = typeof jobs;

serve(jobs);
