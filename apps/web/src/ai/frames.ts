/**
 * Pictures of a file at some moments, or of a track the way it is seen: small ones as plain pixels, for whatever measures or looks at them, and whole
 * ones for the library.
 */
import { exactFps, makeClip, makeProject, makeSequence, makeTrack, type Asset, type Clip, type Track } from '@cutroom/core';
import { contactSheet, renderPixels, renderStills } from '@cutroom/engine';
import { bareName } from '../editor/inspector/requests';
import { ApiFailure, mediaUrl } from '../lib/api';
import { getProject, getSequence } from '../state/project';
import { importFiles, whenUsable } from '../state/uploads';

type Scene = Parameters<typeof renderStills>[0];

interface Options {
  /** In pixels. The height follows from the shape of the file, or of the video. */
  width: number;
  /** What a clip does to its picture. What it crops or keys away is not in these pictures either. */
  shown?: Partial<Clip>;
  signal?: AbortSignal | undefined;
}

/** One frame for each moment. */
function moments(asset: Asset, times: readonly number[], { width, shown = {}, signal }: Options): Scene {
  const clips = times.map((sourceIn, i) => makeClip(asset.kind === 'image' ? 'image' : 'video', { ...shown, id: `moment${i}`, start: i, duration: 1, assetId: asset.id, sourceIn, speed: 0, fit: 'cover' }));
  const seq = makeSequence({ width: asset.width || 1280, height: asset.height || 720, tracks: [makeTrack('video', { clips })] });
  const project = makeProject(asset.name, 'edit', { assets: getProject().assets, sequences: { [seq.id]: seq }, activeSequenceId: seq.id });
  return { project, sequenceId: seq.id, mediaUrl, width, frames: clips.map((c) => c.start), transparent: true, ...(signal ? { signal } : {}) };
}

export const pixelsOf = (asset: Asset, times: readonly number[], options: Options): Promise<ImageData[]> => renderPixels(moments(asset, times, options));

/** A track of the open timeline on its own. What lies over it and under it is not in the pictures. */
function alone(track: Track, frames: readonly number[], { width, signal }: Omit<Options, 'shown'>): Scene {
  const [project, seq] = [getProject(), getSequence()];
  const only = { ...seq, tracks: [{ ...track, hidden: false, solo: false }] };
  return { project: { ...project, sequences: { ...project.sequences, [seq.id]: only } }, sequenceId: seq.id, mediaUrl, width, frames: [...frames], ...(signal ? { signal } : {}) };
}

export const pixelsAlone = (track: Track, frames: readonly number[], options: Omit<Options, 'shown'>): Promise<ImageData[]> => renderPixels(alone(track, frames, options));

/** The same side by side on one picture, each as wide as asked for, for Claude to look at. */
export const sheetAlone = (track: Track, frames: readonly number[], options: Omit<Options, 'shown'>): Promise<Blob> => contactSheet({ ...alone(track, frames, options), columns: frames.length, cellWidth: options.width });

/** By what is in them, so that a second try does not fill the library with the same pictures. */
const kept = new Map<string, string>();

interface Kept {
  /** Says what is in the picture. */
  key: string;
  name: string;
  binId: string | null;
}

/** Puts pictures into the library, except for those that are there already. `draw` makes the ones with these numbers. */
async function keep(pictures: readonly Kept[], draw: (missing: number[]) => Scene, signal?: AbortSignal): Promise<Asset[]> {
  const known = ({ key }: Kept): Asset | undefined => getProject().assets[kept.get(key) ?? ''];
  const missing = pictures.flatMap((picture, i) => (known(picture) ? [] : i));
  const blobs = missing.length ? await renderStills(draw(missing)) : [];
  signal?.throwIfAborted();
  const files = blobs.map((blob, i) => ({ file: new File([blob], `${pictures[missing[i]!]!.name}.png`, { type: 'image/png' }) }));
  const made = await importFiles(files, { role: 'reference', binId: pictures[0]!.binId });
  if (made.length < missing.length) throw new ApiFailure('browser', 'The pictures from the video could not be saved.', 'Nothing was started and nothing was paid.', 0);
  missing.forEach((which, i) => kept.set(pictures[which]!.key, made[i]!.id));
  // A service only gets files that the server has finished with.
  return Promise.all(pictures.map((picture) => whenUsable(known(picture)!.id, signal, ({ status }) => status === 'ready')));
}

/** Puts what a video shows at some moments into the library, as large as it is. They lie beside the video. */
export const keepPictures = (asset: Asset, times: readonly number[], signal?: AbortSignal): Promise<Asset[]> =>
  keep(times.map((time) => ({ key: `${asset.id} ${time}`, name: `${bareName(asset.name)} at ${time.toFixed(2)} s`, binId: asset.binId })), (missing) => moments(asset, missing.map((i) => times[i]!), { width: asset.width, signal }), signal);

/** The same for what a track of the open timeline shows, in the size of the video. */
export function keepSeen(track: Track, frames: readonly number[], name: string, binId: string | null, signal?: AbortSignal): Promise<Asset[]> {
  const { fps, width, height, background } = getSequence();
  const at = (frame: number) => track.clips.find((c) => frame >= c.start && frame < c.start + c.duration);
  const pictures = frames.map((frame) => ({ key: JSON.stringify([frame, width, height, background, at(frame)]), name: `${name} at ${(frame / exactFps(fps)).toFixed(2)} s`, binId }));
  return keep(pictures, (missing) => alone(track, missing.map((i) => frames[i]!), { width, signal }), signal);
}
