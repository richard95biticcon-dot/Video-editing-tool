/** Models that run in this browser: free, private, no key. Each one downloads its model the first time it is used. */
import type { Asset, FaceTrack, Transcript } from '@cutroom/core';
import type { Work } from '../state/tasks';

const missing = (): never => {
  throw new Error('This is not built yet.');
};

export type WhisperSize = 'tiny' | 'base' | 'small';

/** Word-timed transcript of a video or sound file. `language` is a code such as "en", or absent to detect it. */
export async function transcribeHere(_asset: Asset, _options: { language?: string; size?: WhisperSize }, _work: Work): Promise<Transcript> {
  return missing();
}

/** Cuts a product out of a plain backdrop. PNG with transparency, same size as the picture. */
export async function cutOutFlat(_asset: Asset, _options: { tolerance?: number }, _work: Work): Promise<Blob> {
  return missing();
}

export interface CutPoint {
  /** 0..1 in the picture. */
  x: number;
  y: number;
  keep: boolean;
}

/** Cuts out whatever the points lie on. PNG with transparency, same size as the picture. */
export async function cutOutObject(_asset: Asset, _points: CutPoint[], _work: Work): Promise<Blob> {
  return missing();
}

/** Separates people from the background of a video. Returns a grayscale H.264 MP4 whose frames have the same times as the picture. */
export async function mattePerson(_asset: Asset, _work: Work): Promise<Blob> {
  return missing();
}

/** Where faces are and how much each mouth moves, for reframing that follows whoever speaks. Works on videos and stills. */
export async function findFaces(_asset: Asset, _work: Work): Promise<FaceTrack> {
  return missing();
}
