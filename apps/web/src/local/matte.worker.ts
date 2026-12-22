/** Separates people from the background of a video, frame by frame, and writes the result as a grey video. */
import { ImageSegmenter } from '@mediapipe/tasks-vision';
import { BufferTarget, Mp4OutputFormat, Output, QUALITY_HIGH, VideoSample, VideoSampleSink, VideoSampleSource } from 'mediabunny';
import { Refusal, serve, type Tell } from './calls';
import { applyLines, linesOf, settle, windowAround, type Window } from './matte';
import { fastest, files, modelAt } from './mediapipe';
import { loadModel } from './models';
import { CutFinder, openFilm } from './video';

/** What the model looks at, and the copy on which edges and movement are judged. */
const VIEW = 256;
const SMALL = 480;
/** The server's own mattes are not larger either. */
const SHORTEST = 1080;
const WHOLE: Window = { x: 0, y: 0, w: 1, h: 1 };

/** The first one is better at hair, hands and what people hold, but without a graphics card it is twenty times slower. */
const MODELS = {
  GPU: 'image_segmenter/selfie_multiclass_256x256/float32/1/selfie_multiclass_256x256.tflite',
  CPU: 'image_segmenter/selfie_segmenter/float16/1/selfie_segmenter.tflite',
};

const even = (v: number): number => Math.max(2, Math.round(v / 2) * 2);

const jobs = {
  /** Reads `full`, or `proxy` when the two do not hold the same number of frames. */
  matte: async (tell: Tell, full: string, proxy: string | undefined): Promise<Blob> => {
    let film = await openFilm(full);
    let { packetCount: frames } = await film.track.computePacketStats();
    if (proxy && proxy !== full) {
      const copy = await openFilm(proxy);
      const { packetCount } = await copy.track.computePacketStats();
      // The server compares with its preview copy. A camera file may hold frames that no player shows.
      if (packetCount !== frames) [film, frames] = [copy, packetCount];
    }
    const delegate = fastest();
    const segmenter = await ImageSegmenter.createFromOptions(files, {
      baseOptions: { modelAssetBuffer: await loadModel(modelAt(MODELS[delegate]), 'separating people', tell), delegate },
      runningMode: 'IMAGE',
      outputConfidenceMasks: true,
      outputCategoryMask: false,
    });

    const { displayWidth, displayHeight } = film.track;
    const scale = Math.min(1, SHORTEST / Math.min(displayWidth, displayHeight));
    const [width, height] = [even(displayWidth * scale), even(displayHeight * scale)];
    const w = Math.min(SMALL, width);
    const h = Math.max(2, Math.round((w * height) / width));
    const view = new OffscreenCanvas(VIEW, VIEW).getContext('2d', { willReadFrequently: true })!;
    const small = new OffscreenCanvas(w, h).getContext('2d', { willReadFrequently: true })!;
    const large = new OffscreenCanvas(width, height).getContext('2d', { willReadFrequently: true })!;

    const output = new Output({ format: new Mp4OutputFormat({ fastStart: 'in-memory' }), target: new BufferTarget() });
    const source = new VideoSampleSource({ codec: 'avc', bitrate: QUALITY_HIGH, keyFrameInterval: 0.5 });
    output.addVideoTrack(source);
    await output.start();

    /** Who is in the frame, on the small copy. */
    const people = (window: Window): Float32Array => {
      view.drawImage(small.canvas, window.x * w, window.y * h, window.w * w, window.h * h, 0, 0, VIEW, VIEW);
      const { confidenceMasks } = segmenter.segment(view.canvas);
      // With several classes the first one is the background. Hair, skin, clothes and the rest all belong to somebody.
      const first = confidenceMasks![0]!.getAsFloat32Array();
      const person = confidenceMasks!.length > 1 ? first.map((v) => 1 - v) : first;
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
      for (const one of confidenceMasks!) one.close();
      return mask;
    };

    let planes = new Uint8Array(0);
    /** Brightness in full size. Straight from the decoder where that is possible, which saves a trip through a canvas. */
    const lightOf = async (sample: VideoSample): Promise<{ luma: Uint8Array; stride: number }> => {
      if (sample.rotation === 0 && !sample.flip && (sample.format === 'I420' || sample.format === 'NV12') && sample.displayWidth === width && sample.displayHeight === height && sample.visibleRect.width === width) {
        const size = sample.allocationSize();
        if (planes.length < size) planes = new Uint8Array(size);
        const [first] = await sample.copyTo(planes);
        return { luma: planes.subarray(first!.offset), stride: first!.stride };
      }
      sample.draw(large, 0, 0, width, height);
      const { data } = large.getImageData(0, 0, width, height);
      const luma = new Uint8Array(width * height);
      for (let i = 0, k = 0; i < luma.length; i++, k += 4) luma[i] = (54 * data[k]! + 183 * data[k + 1]! + 19 * data[k + 2]!) >> 8;
      return { luma, stride: width };
    };

    const finder = new CutFinder();
    let window: Window | null = null;
    let before: Float32Array | undefined;
    let done = 0;
    for await (const sample of new VideoSampleSink(film.track).samples()) {
      sample.draw(small, 0, 0, w, h);
      if (finder.isCut(small.canvas)) [window, before] = [null, undefined];
      const seen = people(window ?? WHOLE);
      const mask = before ? settle(before, seen) : seen;
      before = mask;
      const around = windowAround(mask, w, h, window);
      const { luma, stride } = await lightOf(sample);
      // The small copy of the brightness has to match the large one, so it is taken from it.
      const light = new Float32Array(w * h);
      for (let y = 0; y < h; y++) {
        const row = Math.min(height - 1, Math.floor(((y + 0.5) * height) / h)) * stride;
        for (let x = 0; x < w; x++) light[y * w + x] = luma[row + Math.min(width - 1, Math.floor(((x + 0.5) * width) / w))]! / 255;
      }
      const picture = new Uint8Array((width * height * 3) / 2).fill(128);
      applyLines(linesOf(mask, light, w, h, 4, 0.06), luma, stride, width, height, picture);
      const { timestamp, duration } = sample;
      sample.close();
      const grey = new VideoSample(picture, { format: 'I420', codedWidth: width, codedHeight: height, timestamp: Math.max(0, timestamp), duration, colorSpace: { primaries: 'bt709', transfer: 'bt709', matrix: 'bt709', fullRange: false } });
      await source.add(grey);
      grey.close();
      window = around;
      tell.progress(Math.min(1, ++done / frames), 'Separating people from the background');
    }
    if (!done) throw new Refusal('This video has no frames.', 'Import it again.');
    await output.finalize();
    return new Blob([output.target.buffer!], { type: 'video/mp4' });
  },
};

export type MatteJobs = typeof jobs;

serve(jobs);
