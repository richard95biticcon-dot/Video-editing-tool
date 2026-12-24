/** Looks for faces in a still or, five times a second, in a video, and watches the mouths. Of somebody who is alone as well: another camera can show whom they talk to. */
import { FaceDetector, FaceLandmarker } from '@mediapipe/tasks-vision';
import type { FaceTrack, Range } from '@cutroom/core';
import { CanvasSink } from 'mediabunny';
import { Refusal, serve, type Tell } from './calls';
import { files, modelAt, ready } from './mediapipe';
import { loadModel } from './models';
import { distinct, trackFaces, type Face } from './track';
import { CutFinder, openFilm } from './video';

const EVERY = 0.2;
const LONGEST = 960;
/** Mouths of more people than this are not watched. */
const MOUTHS = 4;

type Look = (frame: OffscreenCanvas) => Face[];

async function start(tell: Tell, onCard: boolean): Promise<Look> {
  const what = 'finding faces';
  const detector = await ready(onCard, async ({ delegate, canvas }) => FaceDetector.createFromOptions(files, {
    baseOptions: { modelAssetBuffer: await loadModel(modelAt('face_detector/blaze_face_full_range/float16/1/blaze_face_full_range.tflite'), what, tell), delegate },
    canvas,
    runningMode: 'IMAGE',
    minDetectionConfidence: 0.55,
  }), (model, drawing) => model.detect(drawing).detections.length > 0);
  const mouths = await ready(onCard, async ({ delegate, canvas }) => FaceLandmarker.createFromOptions(files, {
    baseOptions: { modelAssetBuffer: await loadModel(modelAt('face_landmarker/face_landmarker/float16/1/face_landmarker.task'), what, tell), delegate },
    canvas,
    runningMode: 'IMAGE',
    outputFaceBlendshapes: true,
  }), (model, drawing) => model.detect(drawing).faceBlendshapes.length > 0);
  const part = new OffscreenCanvas(1, 1);
  const cut = (frame: OffscreenCanvas, x: number, y: number, size: number, to: number) => {
    part.width = part.height = to;
    part.getContext('2d')!.drawImage(frame, x, y, size, size, 0, 0, to, to);
    return part;
  };

  return (frame) => {
    const { width, height } = frame;
    const found = (image: OffscreenCanvas, left: number, top: number): Face[] =>
      detector.model.detect(image).detections.flatMap(({ boundingBox: box, categories }) =>
        box ? [{ x: (left + box.originX + box.width / 2) / width, y: (top + box.originY + box.height / 2) / height, w: box.width / width, h: box.height / height, score: categories[0]?.score ?? 0 }] : [],
      );
    // The model sees a small square. Looking at overlapping squares as well finds faces that are small in a wide picture.
    const side = Math.min(width, height);
    const spare = Math.max(width, height) - side;
    const squares = spare < side * 0.1 ? [] : [0, spare / 2, spare].flatMap((at) => found(cut(frame, width > height ? at : 0, width > height ? 0 : at, side, side), width > height ? at : 0, width > height ? 0 : at));
    const faces = distinct([...found(frame, 0, 0), ...squares]).sort((a, b) => b.w * b.h - a.w * a.h);
    for (const face of faces.slice(0, MOUTHS)) {
      const size = 1.6 * Math.max(face.w * width, face.h * height);
      const [shape] = mouths.model.detect(cut(frame, face.x * width - size / 2, face.y * height - size / 2, size, 256)).faceBlendshapes;
      const open = shape?.categories.find((c) => c.categoryName === 'jawOpen')?.score;
      if (open !== undefined) face.open = open;
    }
    detector.awake();
    mouths.awake();
    return faces;
  };
}

const jobs = {
  still: async (tell: Tell, onCard: boolean, url: string): Promise<FaceTrack> => {
    const response = await fetch(url);
    const bitmap = await createImageBitmap(await response.blob()).catch(() => {
      throw new Refusal('Your browser cannot open this picture.', 'Save it as PNG or JPEG and import it again.');
    });
    const scale = Math.min(1, LONGEST / Math.max(bitmap.width, bitmap.height));
    const frame = new OffscreenCanvas(Math.round(bitmap.width * scale), Math.round(bitmap.height * scale));
    frame.getContext('2d')!.drawImage(bitmap, 0, 0, frame.width, frame.height);
    const look = await start(tell, onCard);
    return { interval: 1, samples: trackFaces([look(frame)], []) };
  },

  /** `scenes` holds the cuts the server found, `ranges` the parts to look at, in order and apart from each other. Both in seconds. */
  film: async (tell: Tell, onCard: boolean, url: string, duration: number, scenes: readonly number[], ranges: Range[]): Promise<FaceTrack> => {
    const film = await openFilm(url);
    const look = await start(tell, onCard);
    const count = Math.max(1, Math.ceil(duration / EVERY));
    const { displayWidth: width, displayHeight: height } = film.track;
    const scale = Math.min(1, LONGEST / Math.max(width, height));
    const sink = new CanvasSink(film.track, { width: Math.round(width * scale), height: Math.round(height * scale), fit: 'fill', poolSize: 1 });
    const cuts = new Set(scenes.map((at) => Math.ceil(at / EVERY)));
    const finder = new CutFinder();
    const samples: Face[][] = Array.from({ length: count }, () => []);
    const places = [...new Set(ranges.flatMap(({ start, end }) => {
      const [first, last] = [Math.max(0, Math.floor(start / EVERY)), Math.min(count - 1, Math.ceil(end / EVERY))];
      // Nobody walks from one part into the next.
      cuts.add(first).add(last + 1);
      return Array.from({ length: last - first + 1 }, (_, i) => first + i);
    }))];
    // Some films begin a moment after zero. Until then the first frame is on screen.
    const times = places.map((i) => Math.min(film.end - 0.001, Math.max(film.start, i * EVERY)));
    let done = 0;
    for await (const shot of sink.canvasesAtTimestamps(times)) {
      const place = places[done++]!;
      if (shot && finder.isCut(shot.canvas)) cuts.add(place);
      if (shot) samples[place] = look(shot.canvas as OffscreenCanvas);
      tell.progress(done / places.length, 'Looking for faces');
    }
    return { interval: EVERY, samples: trackFaces(samples, [...cuts]), ranges, mouths: ranges };
  },
};

export type FaceJobs = typeof jobs;

serve(jobs);
