/** Reads videos in a worker. */
import { ALL_FORMATS, Input, UrlSource, type InputVideoTrack } from 'mediabunny';
import { Refusal } from './calls';

export interface Film {
  input: Input;
  track: InputVideoTrack;
  /** Seconds. */
  start: number;
  end: number;
}

export async function openFilm(url: string): Promise<Film> {
  const input = new Input({ source: new UrlSource(url), formats: ALL_FORMATS });
  const track = await input.getPrimaryVideoTrack().catch(() => null);
  if (!track) throw new Refusal('The video could not be read.', 'Check that the window running the app is still open, or import the file again.');
  if (!(await track.canDecode())) throw new Refusal('Your browser cannot play this video.', 'Wait until its preview copy is ready, or convert it to H.264 and import it again.');
  return { input, track, start: await track.getFirstTimestamp(), end: await track.computeDuration() };
}

/** A tiny grey copy of a frame, to notice cuts. */
export class CutFinder {
  private readonly context = new OffscreenCanvas(16, 9).getContext('2d', { willReadFrequently: true })!;
  private before: Float32Array | undefined;

  /** Whether this frame shows something else than the one before. */
  isCut(frame: CanvasImageSource): boolean {
    this.context.drawImage(frame, 0, 0, 16, 9);
    const { data } = this.context.getImageData(0, 0, 16, 9);
    const now = Float32Array.from({ length: 144 }, (_, i) => (data[i * 4]! + data[i * 4 + 1]! + data[i * 4 + 2]!) / 3);
    const { before } = this;
    this.before = now;
    return !!before && now.reduce((sum, v, i) => sum + Math.abs(v - before[i]!), 0) / 144 > 28;
  }
}
