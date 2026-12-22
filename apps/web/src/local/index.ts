/** Models that run in this browser: free, private, no key. Each one downloads its model the first time it is used. */
import type { Asset, FaceTrack, Range, Transcript } from '@cutroom/core';
import { ApiFailure } from '../lib/api';
import type { Work } from '../state/tasks';
import { faces, filmOf, matte, once, pictures, speech, stillOf } from './run';

export type WhisperSize = 'tiny' | 'base' | 'small';

/** Word-timed transcript of a video or sound file. `language` is a code such as "en", or absent to detect it. */
export async function transcribeHere(asset: Asset, { language, size = 'base' }: { language?: string; size?: WhisperSize }, work: Work): Promise<Transcript> {
  const url = asset.files.audio ?? asset.files.original;
  if (!asset.hasAudio || !url) throw new ApiFailure('silent', `"${asset.name}" has no sound to transcribe.`, 'Choose a video or sound file with speech in it.', 0);
  const found = await once(speech(), work, ({ call }) => call('transcribe', [url, size, language], work.progress));
  return { assetId: asset.id, provider: `local/whisper-${size}`, ...found };
}

/**
 * Cuts a product out of a plain backdrop. PNG with transparency, same size as the picture. `tolerance` goes from 1 to 100;
 * 0 or none finds the one that fits the picture.
 */
export async function cutOutFlat(asset: Asset, { tolerance }: { tolerance?: number }, work: Work): Promise<Blob> {
  const url = stillOf(asset);
  return once(pictures(), work, async ({ call }) => {
    work.progress(0.05, 'Reading the picture');
    await call('open', [url]);
    work.progress(0.2, 'Looking at the backdrop');
    const { problem } = await call('study', []);
    if (problem) throw new ApiFailure('not_plain', problem.message, problem.hint, 0);
    work.progress(0.6, 'Cutting out');
    return call('save', [{ by: 'flat', options: tolerance ? { tolerance } : {} }, []]);
  });
}

export interface CutPoint {
  /** 0..1 in the picture. */
  x: number;
  y: number;
  keep: boolean;
}

/** Cuts out whatever the points lie on. PNG with transparency, same size as the picture. */
export async function cutOutObject(asset: Asset, points: CutPoint[], work: Work): Promise<Blob> {
  const url = stillOf(asset);
  if (!points.some(({ keep }) => keep)) throw new ApiFailure('no_points', 'Nothing was marked to be cut out.', 'Click on what should stay.', 0);
  return once(pictures(), work, async ({ call }) => {
    work.progress(null, 'Reading the picture');
    await call('open', [url]);
    return call('save', [{ by: 'points', points }, []], work.progress);
  });
}

/** Separates people from the background of a video. Returns a grayscale H.264 MP4 whose frames have the same times as the picture. */
export async function mattePerson(asset: Asset, work: Work): Promise<Blob> {
  const { full, proxy } = filmOf(asset);
  return once(matte(), work, ({ call }) => call('matte', [full, proxy], work.progress));
}

/** Where faces are and how much each mouth moves, for reframing that follows whoever speaks. In a video only these parts are looked at. */
export async function findFaces(asset: Asset, work: Work, parts: Range[]): Promise<FaceTrack> {
  if (asset.kind === 'image') return once(faces(), work, ({ call }) => call('still', [stillOf(asset)], work.progress));
  const { full, proxy } = filmOf(asset);
  return once(faces(), work, ({ call }) => call('film', [proxy ?? full, asset.duration, asset.scenes ?? [], parts], work.progress));
}

export { CutOutDialog, CutOutHost, openCutOut } from './cutout';
