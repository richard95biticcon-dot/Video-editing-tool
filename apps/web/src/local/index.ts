/** Models that run in this browser: free, private, no key. Each one downloads its model the first time it is used. */
import type { Appearance, Asset, FaceBox, FaceTrack, FlatSighting, Range, ShakeTrack, Sighting, Transcript } from '@cutroom/core';
import { ApiFailure } from '../lib/api';
import type { Work } from '../state/tasks';
import { faces, filmOf, matte, once, pictures, seeing, speech, stillOf } from './run';
import type { Followed } from './seeing.worker';
import type { Snapped } from './snap';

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

/** Separates people from the background of a video, or of a part of it. Returns a grayscale H.264 MP4 whose frames have the same times as the picture. */
export async function mattePerson(asset: Asset, work: Work, part?: Range): Promise<Blob> {
  const { full, proxy } = filmOf(asset);
  return once(matte(), work, ({ call }) => call('matte', [full, proxy, part], work.progress));
}

/** Where faces are and how much each mouth moves, for reframing that follows whoever speaks. In a video only these parts are looked at. */
export async function findFaces(asset: Asset, work: Work, parts: Range[]): Promise<FaceTrack> {
  if (asset.kind === 'image') return once(faces(), work, ({ call }) => call('still', [stillOf(asset)], work.progress));
  const { full, proxy } = filmOf(asset);
  return once(faces(), work, ({ call }) => call('film', [proxy ?? full, asset.duration, asset.scenes ?? [], parts], work.progress));
}

const cutsOf = ({ scenes }: Asset): readonly number[] => scenes ?? [];

/** Where something is in every frame of a stretch, from the moment it was marked back to the start and on to the end. */
export const followThing = (asset: Asset, mark: Sighting, stretch: Range, ways: { back: boolean; on: boolean }, work: Work): Promise<Followed> =>
  once(seeing(), work, ({ call }) => call('follow', [filmOf(asset), mark, stretch, cutsOf(asset), ways], work.progress));

/** The same for something flat, by its four corners. */
export const followFlatThing = (asset: Asset, mark: FlatSighting, stretch: Range, ways: { back: boolean; on: boolean }, work: Work): Promise<Followed<FlatSighting>> =>
  once(seeing(), work, ({ call }) => call('surface', [filmOf(asset), mark, stretch, cutsOf(asset), ways], work.progress));

/** Pulls four corners onto the edges next to them. `t` is in seconds of the file and does not matter for a still. */
export const snapToEdges = (asset: Asset, { t, at }: FlatSighting, work: Work): Promise<{ at: number[]; sides: Snapped['sides'] }> =>
  once(seeing(), work, ({ call }) => (asset.kind === 'image' ? call('snap', [{ full: stillOf(asset), proxy: undefined }, { t: null, at }]) : call('snap', [filmOf(asset), { t, at }])));

/** Where these people's faces are in every frame, from the looks at them that are there already. */
export const followFaces = (asset: Asset, people: Appearance[], work: Work): Promise<Sighting[][]> =>
  once(seeing(), work, ({ call }) => call('faces', [filmOf(asset), people, asset.faces!.interval, cutsOf(asset)], work.progress));

/** How the camera moved from frame to frame. */
export const measureShake = (asset: Asset, stretch: Range, work: Work): Promise<ShakeTrack> =>
  once(seeing(), work, ({ call }) => call('shake', [filmOf(asset), stretch, cutsOf(asset)], work.progress));

/** Little square pictures of faces, in the same order. `t` is in seconds of the file and does not matter for a still. */
export const facePictures = (asset: Asset, looks: { t: number; box: FaceBox }[], work: Work): Promise<Blob[]> =>
  asset.kind === 'image'
    ? once(seeing(), work, ({ call }) => call('portraits', [{ full: stillOf(asset), proxy: undefined }, looks.map(({ box }) => ({ t: null, box })), 112]))
    : once(seeing(), work, ({ call }) => call('portraits', [filmOf(asset), looks, 112], work.progress));

export { CutOutDialog, CutOutHost, openCutOut } from './cutout';
