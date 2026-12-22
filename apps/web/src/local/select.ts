/** Finds the whole thing that a click lies on. Runs in a worker; the model looks at the picture once and then answers clicks quickly. */
import { InteractiveSegmenter, type BrushMode } from '@mediapipe/tasks-vision';
import type { Tell } from './calls';
import type { CutPoint } from './index';
import { files, modelAt } from './mediapipe';
import { loadModel } from './models';
import type { Mask } from './object';

/** The library's own names for these are missing from its script. */
const KEEP = 1 as BrushMode;
const LEAVE_OUT = 2 as BrushMode;
/** The model works on a small copy anyway. */
const LONGEST = 1024;

let segmenter: InteractiveSegmenter | undefined;

export async function selectIn(source: ImageBitmap, tell: Tell): Promise<(points: readonly CutPoint[]) => Mask> {
  segmenter ??= await InteractiveSegmenter.createFromOptions(files, {
    baseOptions: { modelAssetBuffer: await loadModel(modelAt('interactive_segmenter_v2/magic_touch/int8/1/interactive_segmentation.task'), 'click to select', tell), delegate: 'CPU' },
  });
  tell.progress(null, 'Looking at the picture');
  const scale = Math.min(1, LONGEST / Math.max(source.width, source.height));
  const canvas = new OffscreenCanvas(Math.max(1, Math.round(source.width * scale)), Math.max(1, Math.round(source.height * scale)));
  const context = canvas.getContext('2d')!;
  // See-through parts would otherwise be black, which the model takes for an object.
  context.fillStyle = '#808080';
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(source, 0, 0, canvas.width, canvas.height);
  const { data } = context.getImageData(0, 0, canvas.width, canvas.height);
  segmenter.setImage(new ImageData(data, canvas.width, canvas.height));
  const eye = segmenter;
  return (points) => {
    const mask = eye.segment(points.map(({ x, y, keep }) => ({ brushMode: keep ? KEEP : LEAVE_OUT, point: [{ x, y }], isCompleted: true })));
    const { width, height } = mask;
    const result = { width, height, data: mask.getAsFloat32Array().slice() };
    mask.close();
    return result;
  };
}
