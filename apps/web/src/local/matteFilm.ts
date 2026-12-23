/** Writes what stays of a film as a grey film of the same size, frame for frame: white stays, black goes. */
import type { Range } from '@cutroom/core';
import { BufferTarget, EncodedPacketSink, Mp4OutputFormat, Output, QUALITY_HIGH, VideoSample, VideoSampleSink, VideoSampleSource } from 'mediabunny';
import { Refusal } from './calls';
import { applyLines, linesOf } from './matte';
import { openFilm, type Film } from './video';

/** The server's own mattes are not larger either. */
const SHORTEST = 1080;
const COLOURS = { primaries: 'bt709', transfer: 'bt709', matrix: 'bt709', fullRange: false } as const;

const even = (v: number): number => Math.max(2, Math.round(v / 2) * 2);

export class MatteFilm {
  /** Of the small copy on which is decided what stays. */
  readonly w: number;
  readonly h: number;
  /** Of the grey film. */
  private readonly width: number;
  private readonly height: number;
  private planes = new Uint8Array(0);
  private large: OffscreenCanvasRenderingContext2D | undefined;

  private constructor(readonly film: Film, private readonly count: number, small: number, private readonly r: number) {
    const { displayWidth, displayHeight } = film.track;
    const scale = Math.min(1, SHORTEST / Math.min(displayWidth, displayHeight));
    [this.width, this.height] = [even(displayWidth * scale), even(displayHeight * scale)];
    this.w = Math.min(small, this.width);
    this.h = Math.max(2, Math.round((this.w * this.height) / this.width));
  }

  /**
   * Reads `full`, or `proxy` when the two do not hold the same number of frames: the server compares with that, and a camera file may hold frames that
   * no player shows. The small copy is `small` pixels wide, and the edges of its masks are up to `r` of them off those of the picture.
   */
  static async open(full: string, proxy: string | undefined, small: number, r: number): Promise<MatteFilm> {
    const film = await openFilm(full);
    const { packetCount } = await film.track.computePacketStats();
    if (proxy && proxy !== full) {
      const copy = await openFilm(proxy);
      const { packetCount: shown } = await copy.track.computePacketStats();
      if (shown !== packetCount) return new MatteFilm(copy, shown, small, r);
    }
    return new MatteFilm(film, packetCount, small, r);
  }

  /** The times of all frames of a part, in their order. */
  async times({ start, end }: Range): Promise<number[]> {
    const all: number[] = [];
    for await (const { timestamp } of new EncodedPacketSink(this.film.track).packets(undefined, undefined, { metadataOnly: true })) all.push(timestamp);
    all.sort((a, b) => a - b);
    const first = Math.max(0, all.findLastIndex((t) => t <= start));
    return all.slice(first).filter((t) => t < end);
  }

  /**
   * Asks for the mask of every frame, 0..1 on the small copy, and gives it the exact edges of the picture. With a part only that is looked at, and one empty
   * picture stands for all that comes before it, and one for the rest: a clip of a long recording would take hours otherwise.
   */
  async write(part: Range | undefined, maskOf: (small: OffscreenCanvasRenderingContext2D, t: number) => Float32Array | Promise<Float32Array>, told: (share: number) => void): Promise<Blob> {
    const { film, w, h, width, height } = this;
    const small = new OffscreenCanvas(w, h).getContext('2d', { willReadFrequently: true })!;
    const output = new Output({ format: new Mp4OutputFormat({ fastStart: 'in-memory' }), target: new BufferTarget() });
    const source = new VideoSampleSource({ codec: 'avc', bitrate: QUALITY_HIGH, keyFrameInterval: 0.5 });
    output.addVideoTrack(source);
    await output.start();

    const add = async (picture: Uint8Array, timestamp: number, duration: number): Promise<void> => {
      const grey = new VideoSample(picture, { format: 'I420', codedWidth: width, codedHeight: height, timestamp, duration, colorSpace: COLOURS });
      await source.add(grey);
      grey.close();
    };
    const blank = () => new Uint8Array((width * height * 3) / 2).fill(128);
    const empty = async (from: number, to: number) => {
      if (to - from >= 1e-3) await add(blank().fill(16, 0, width * height), from, to - from);
    };

    const frames = part ? Math.max(1, (this.count * (part.end - part.start)) / Math.max(0.01, film.end)) : this.count;
    let [done, reached] = [0, 0];
    for await (const sample of new VideoSampleSink(film.track).samples(part?.start, part?.end)) {
      const { timestamp, duration } = sample;
      if (part && !done) await empty(0, timestamp);
      sample.draw(small, 0, 0, w, h);
      const mask = await maskOf(small, timestamp);
      const { luma, stride } = await this.lightOf(sample);
      sample.close();
      // The small copy of the brightness has to match the large one, so it is taken from it.
      const light = new Float32Array(w * h);
      for (let y = 0; y < h; y++) {
        const row = Math.min(height - 1, Math.floor(((y + 0.5) * height) / h)) * stride;
        for (let x = 0; x < w; x++) light[y * w + x] = luma[row + Math.min(width - 1, Math.floor(((x + 0.5) * width) / w))]! / 255;
      }
      const picture = blank();
      applyLines(linesOf(mask, light, w, h, this.r, 0.06), luma, stride, width, height, picture);
      await add(picture, Math.max(0, timestamp), duration);
      reached = timestamp + duration;
      told(Math.min(1, ++done / frames));
    }
    if (!done) throw new Refusal(part ? 'This part of the video has no frames.' : 'This video has no frames.', 'Import it again.');
    if (part) await empty(reached, film.end);
    await output.finalize();
    return new Blob([output.target.buffer!], { type: 'video/mp4' });
  }

  /** Brightness in full size. Straight from the decoder where that is possible, which saves a trip through a canvas. */
  private async lightOf(sample: VideoSample): Promise<{ luma: Uint8Array; stride: number }> {
    const { width, height } = this;
    if (sample.rotation === 0 && !sample.flip && (sample.format === 'I420' || sample.format === 'NV12') && sample.displayWidth === width && sample.displayHeight === height && sample.visibleRect.width === width) {
      const size = sample.allocationSize();
      if (this.planes.length < size) this.planes = new Uint8Array(size);
      const [first] = await sample.copyTo(this.planes);
      return { luma: this.planes.subarray(first!.offset), stride: first!.stride };
    }
    this.large ??= new OffscreenCanvas(width, height).getContext('2d', { willReadFrequently: true })!;
    sample.draw(this.large, 0, 0, width, height);
    const { data } = this.large.getImageData(0, 0, width, height);
    const luma = new Uint8Array(width * height);
    for (let i = 0, k = 0; i < luma.length; i++, k += 4) luma[i] = (54 * data[k]! + 183 * data[k + 1]! + 19 * data[k + 2]!) >> 8;
    return { luma, stride: width };
  }
}
