/** Separates people from the background of a video, frame by frame, and writes the result as a grey video. */
import type { Range } from '@cutroom/core';
import { ImageSegmenter, type ImageSegmenterResult } from '@mediapipe/tasks-vision';
import { Refusal, serve, type Tell } from './calls';
import { settle, windowAround, type Window } from './matte';
import { MatteFilm } from './matteFilm';
import { files, modelAt, ready } from './mediapipe';
import { loadModel } from './models';
import { CutFinder } from './video';

/** What the model looks at, and the copy on which edges and movement are judged. */
const VIEW = 256;
const SMALL = 480;
const WHOLE: Window = { x: 0, y: 0, w: 1, h: 1 };

/** The first one is better at hair, hands and what people hold, but without a graphics card it is twenty times slower. */
const MODELS = {
  GPU: 'image_segmenter/selfie_multiclass_256x256/float32/1/selfie_multiclass_256x256.tflite',
  CPU: 'image_segmenter/selfie_segmenter/float16/1/selfie_segmenter.tflite',
};

/** How much each point of the model's view belongs to somebody, 0..1. */
function personIn({ confidenceMasks }: ImageSegmenterResult): Float32Array {
  // With several classes the first one is the background. Hair, skin, clothes and the rest all belong to somebody.
  const first = confidenceMasks![0]!.getAsFloat32Array();
  const person = confidenceMasks!.length > 1 ? first.map((v) => 1 - v) : first.slice();
  for (const mask of confidenceMasks!) mask.close();
  return person;
}

const jobs = {
  matte: async (tell: Tell, onCard: boolean, full: string, proxy: string | undefined, part?: Range): Promise<Blob> => {
    const matte = await MatteFilm.open(full, proxy, SMALL, 4);
    const { w, h } = matte;
    const { model, awake } = await ready(onCard, async ({ delegate, canvas }) => ImageSegmenter.createFromOptions(files, {
      baseOptions: { modelAssetBuffer: await loadModel(modelAt(MODELS[delegate]), 'separating people', tell), delegate },
      canvas,
      runningMode: 'IMAGE',
      outputConfidenceMasks: true,
      outputCategoryMask: false,
    }), (segmenter, drawing) => {
      const person = personIn(segmenter.segment(drawing));
      // The larger model takes a drawn face for a picture on a wall, but the shirt never for the sky.
      return person[230 * VIEW + 128]! > person[20 * VIEW + 20]! + 0.1;
    });
    const view = new OffscreenCanvas(VIEW, VIEW).getContext('2d', { willReadFrequently: true })!;

    /** Who is in the frame, on the small copy. */
    const people = (small: OffscreenCanvas, window: Window): Float32Array => {
      view.drawImage(small, window.x * w, window.y * h, window.w * w, window.h * h, 0, 0, VIEW, VIEW);
      const person = personIn(model.segment(view.canvas));
      awake();
      const mask = new Float32Array(w * h);
      for (let y = 0; y < h; y++) {
        const v = (((y + 0.5) / h - window.y) / window.h) * VIEW - 0.5;
        if (v < -0.5 || v > VIEW - 0.5) continue;
        const y0 = Math.max(0, Math.min(VIEW - 2, Math.floor(v)));
        const ty = Math.min(1, Math.max(0, v - y0));
        for (let x = 0; x < w; x++) {
          const u = (((x + 0.5) / w - window.x) / window.w) * VIEW - 0.5;
          if (u < -0.5 || u > VIEW - 0.5) continue;
          const x0 = Math.max(0, Math.min(VIEW - 2, Math.floor(u)));
          const tx = Math.min(1, Math.max(0, u - x0));
          const i = y0 * VIEW + x0;
          mask[y * w + x] = (person[i]! * (1 - tx) + person[i + 1]! * tx) * (1 - ty) + (person[i + VIEW]! * (1 - tx) + person[i + VIEW + 1]! * tx) * ty;
        }
      }
      return mask;
    };

    const finder = new CutFinder();
    let window: Window | null = null;
    let before: Float32Array | undefined;
    let somebody = false;
    const film = await matte.write(part, ({ canvas }) => {
      if (finder.isCut(canvas)) [window, before] = [null, undefined];
      const seen = people(canvas, window ?? WHOLE);
      before = before ? settle(before, seen) : seen;
      somebody ||= before.some((v) => v > 0.5);
      window = windowAround(before, w, h, window);
      return before;
    }, (share) => tell.progress(share, 'Separating people from the background'));
    if (!somebody) throw new Refusal(`Nobody was found in this ${part ? 'part of the video' : 'video'}.`, 'This way knows people only. For a product or an animal, choose the one that takes what you click on.');
    return film;
  },
};

export type MatteJobs = typeof jobs;

serve(jobs);
