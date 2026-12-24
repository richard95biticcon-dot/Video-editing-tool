/** Models that run in this browser: free, private, no key. Each one downloads its model the first time it is used. */
import type { Appearance, Asset, FaceBox, FaceTrack, FlatSighting, Range, ShakeTrack, Sighting, ToldApart, Transcript, TranscriptWord } from '@cutroom/core';
import { ApiFailure } from '../lib/api';
import { clock } from '../lib/format';
import type { Work } from '../state/tasks';
import { faces, fastest, filmOf, listening, matte, once, pictures, seeing, speech, stillOf, things } from './run';
import type { Followed } from './reading';
import type { Snapped } from './snap';

export type WhisperSize = 'tiny' | 'base' | 'small';

function soundIn({ files, hasAudio, name }: Asset): string {
  const url = files.audio ?? files.original;
  if (!hasAudio || !url) throw new ApiFailure('silent', `"${name}" has no sound to listen to.`, 'Choose a video or sound file with speech in it.', 0);
  return url;
}

/** Word-timed transcript of a video or sound file. `language` is a code such as "en", or absent to detect it. */
export async function transcribeHere(asset: Asset, { language, size = 'base' }: { language?: string; size?: WhisperSize }, work: Work): Promise<Transcript> {
  const url = soundIn(asset);
  const found = await fastest('speech', work, (onCard) => once(speech(), work, ({ call }) => call('transcribe', [onCard, url, size, language], work.progress)));
  return { assetId: asset.id, provider: `local/whisper-${size}`, ...found };
}

/** Which voice says each of these words, by how the voices sound. `people` is how many speak, if somebody knows. Null when too little is said to tell. */
export const tellVoices = (asset: Asset, words: readonly TranscriptWord[], people: number | undefined, work: Work): Promise<ToldApart | null> =>
  once(listening('Telling the voices apart'), work, ({ call }) => call('voices', [soundIn(asset), words.map(({ text, start, end }) => ({ text, start, end })), people], work.progress));

/**
 * Cuts a product out of a plain backdrop. PNG with transparency, same size as the picture. `tolerance` goes from 1 to 100;
 * less or none finds the one that fits the picture.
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
    return call('save', [{ by: 'flat', options: tolerance && tolerance >= 1 ? { tolerance } : {} }, []]);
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
  return fastest('people', work, (onCard) => once(matte(), work, ({ call }) => call('matte', [onCard, full, proxy, part], work.progress)));
}

const cutsOf = ({ scenes }: Asset): readonly number[] => scenes ?? [];

/** Where somebody clicked, and in a video in the picture at which second. */
export interface Clicks {
  at: number;
  points: readonly CutPoint[];
}

/** The same for whatever was clicked on. In a long or difficult recording that can be in several of its pictures: each counts up to halfway to the next one. */
export async function matteThing(asset: Asset, clicks: readonly Clicks[], work: Work, part: Range = { start: 0, end: asset.duration }): Promise<Blob> {
  if (!clicks.length) throw new ApiFailure('no_points', 'Nothing was marked to be cut out.', 'Click on what should stay.', 0);
  for (const { at, points } of clicks) {
    if (at < part.start - 0.05 || at > part.end + 0.05) throw new ApiFailure('not_there', `There is a click in the picture at ${clock(at)}, but only ${clock(part.start)} to ${clock(part.end)} of the recording is cut out.`, 'Name the second of the recording, not that of the timeline.', 0);
    if (!points.some(({ keep }) => keep)) throw new ApiFailure('no_points', `In the picture at ${clock(at)} there are only clicks on what should go.`, 'Click there on what should stay as well.', 0);
  }
  return once(things(), work, ({ call }) => call('matte', [filmOf(asset), clicks, part, cutsOf(asset)], work.progress));
}

export interface Selecting {
  /** What would stay after these clicks, as a picture that covers the rest. Null when it was asked about others in the meantime. */
  look: (clicks: Clicks, told: (message: string) => void) => Promise<ImageBitmap | null>;
  /** Frees the memory. */
  end: () => void;
}

/** Shows what somebody clicks on, before anything is cut out. */
export function selecting(asset: Asset): Selecting {
  const { ask, end } = asset.kind === 'image' ? inPicture(asset) : inFilm(asset);
  let before: Promise<unknown> = Promise.resolve();
  let newest = 0;
  return {
    end,
    look: (clicks, told) => {
      const mine = ++newest;
      const found = before.then(() => (mine === newest ? ask(clicks, (_, message) => message && told(message)) : null));
      before = found.catch(() => {});
      return found;
    },
  };
}

type Ask = (clicks: Clicks, told: (share: number | null, message?: string) => void) => Promise<ImageBitmap>;

function inFilm(asset: Asset): { ask: Ask; end: () => void } {
  const { call, end } = things();
  return { end, ask: ({ at, points }, told) => call('select', [filmOf(asset), at, points], told) };
}

function inPicture(asset: Asset): { ask: Ask; end: () => void } {
  const { call, end } = pictures();
  const opened = call('open', [stillOf(asset)]);
  opened.catch(() => {});
  return { end, ask: ({ points }, told) => opened.then(() => call('select', [points], told)) };
}

/** Where faces are and how much each mouth moves, for reframing that follows whoever speaks. In a video only these parts are looked at. */
export async function findFaces(asset: Asset, work: Work, parts: Range[]): Promise<FaceTrack> {
  if (asset.kind === 'image') return fastest('faces', work, (onCard) => once(faces(), work, ({ call }) => call('still', [onCard, stillOf(asset)], work.progress)));
  const { full, proxy } = filmOf(asset);
  return fastest('faces', work, (onCard) => once(faces(), work, ({ call }) => call('film', [onCard, proxy ?? full, asset.duration, asset.scenes ?? [], parts], work.progress)));
}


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
