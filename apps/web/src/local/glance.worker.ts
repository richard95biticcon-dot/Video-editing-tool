/** Looks at small pictures of a video for its cover: how sharp and how calm they are, and who looks out of them with open eyes. */
import { FaceLandmarker, type FaceLandmarkerResult } from '@mediapipe/tasks-vision';
import { glanceAt, type CoverFace, type Glance } from '@cutroom/core';
import { Refusal, serve, type Tell } from './calls';
import { files, modelAt, ready } from './mediapipe';
import { loadModel } from './models';

/** More people than this are a crowd, and nobody's eyes decide any more. */
const PEOPLE = 4;
/** The most that is handed to the model, in pixels a side. */
const LARGEST = 768;
/** Points of the model's face: the tip of the nose, and where the face ends on either side. */
const [NOSE, ONE_SIDE, OTHER_SIDE] = [1, 234, 454];

type Look = (picture: OffscreenCanvas) => CoverFace[];

const clamp = (v: number): number => Math.min(1, Math.max(0, v));

/** The faces in a square of a picture, as fractions of the whole picture. */
function facesOf({ faceLandmarks, faceBlendshapes }: FaceLandmarkerResult, { x, y, side }: Square, { width, height }: OffscreenCanvas): CoverFace[] {
  return faceLandmarks.flatMap((points, i) => {
    const [xs, ys] = [points.map((p) => p.x), points.map((p) => p.y)];
    const [left, top, right, bottom] = [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
    // What sticks out of its square is seen better in another one, and all of it in the largest.
    if (side < Math.max(width, height) && (left < 0 || top < 0 || right > 1 || bottom > 1)) return [];
    const shut = (faceBlendshapes[i]?.categories ?? []).filter((c) => /^eyeBlink/.test(c.categoryName));
    const [nose, a, b] = [points[NOSE]!.x, points[ONE_SIDE]!.x, points[OTHER_SIDE]!.x];
    return {
      x: (x + left * side) / width, y: (y + top * side) / height, width: ((right - left) * side) / width, height: ((bottom - top) * side) / height,
      turned: clamp(Math.abs((2 * (nose - a)) / (b - a || 1e-6) - 1)),
      ...(shut.length ? { eyes: clamp(1 - shut.reduce((sum, c) => sum + c.score, 0) / shut.length) } : {}),
    };
  });
}

interface Square {
  x: number;
  y: number;
  side: number;
}

/** The model sees a small square. In the whole picture it finds large faces, in overlapping squares also smaller ones. */
function squares({ width, height }: OffscreenCanvas): Square[] {
  const [short, long] = [Math.min(width, height), Math.max(width, height)];
  const whole = { x: (width - long) / 2, y: (height - long) / 2, side: long };
  const spare = long - short;
  return spare < short * 0.1 ? [whole] : [whole, ...[0, spare / 2, spare].map((at) => (width > height ? { x: at, y: 0, side: short } : { x: 0, y: at, side: short }))];
}

/** The same face is found in several squares. The one that shows it largest knows most about its eyes. */
function distinct(faces: CoverFace[]): CoverFace[] {
  const kept: CoverFace[] = [];
  const middle = (f: CoverFace) => ({ x: f.x + f.width / 2, y: f.y + f.height / 2 });
  for (const face of faces) {
    const { x, y } = middle(face);
    if (kept.every((other) => Math.hypot((x - middle(other).x) / Math.max(face.width, other.width), (y - middle(other).y) / Math.max(face.height, other.height)) > 0.5)) kept.push(face);
  }
  return kept.sort((a, b) => b.width * b.height - a.width * a.height).slice(0, PEOPLE);
}

async function start(tell: Tell, onCard: boolean): Promise<Look> {
  const { model, awake } = await ready(onCard, async ({ delegate, canvas }) => FaceLandmarker.createFromOptions(files, {
    baseOptions: { modelAssetBuffer: await loadModel(modelAt('face_landmarker/face_landmarker/float16/1/face_landmarker.task'), 'finding faces', tell), delegate },
    canvas,
    runningMode: 'IMAGE',
    numFaces: PEOPLE,
    outputFaceBlendshapes: true,
  }), (finder, drawing) => finder.detect(drawing).faceBlendshapes.length > 0);
  const part = new OffscreenCanvas(1, 1);
  return (picture) => distinct(squares(picture).sort((a, b) => a.side - b.side).flatMap((square) => {
    // A new size also wipes the canvas.
    part.width = part.height = Math.round(Math.min(square.side, LARGEST));
    part.getContext('2d')!.drawImage(picture, square.x, square.y, square.side, square.side, 0, 0, part.width, part.height);
    const found = facesOf(model.detect(part), square, picture);
    awake();
    return found;
  }));
}

let look: Look | null = null;
const canvas = new OffscreenCanvas(1, 1);

const jobs = {
  /** Gets the model for faces. Answers why, when that is not possible: a cover can be chosen without it. */
  prepare: async (tell: Tell, onCard: boolean): Promise<string | null> => {
    try {
      look = await start(tell, onCard);
      return null;
    } catch (error) {
      // Without the graphics card it may be possible.
      if (onCard && !(error instanceof Refusal)) throw error;
      return error instanceof Error ? error.message : String(error);
    }
  },

  look: (_tell: Tell, pictures: readonly ImageData[]): { glance: Glance; faces: CoverFace[] }[] =>
    pictures.map((picture) => {
      canvas.width = picture.width;
      canvas.height = picture.height;
      canvas.getContext('2d', { willReadFrequently: true })!.putImageData(picture, 0, 0);
      return { glance: glanceAt(picture), faces: look?.(canvas) ?? [] };
    }),
};

export type GlanceJobs = typeof jobs;

serve(jobs);
