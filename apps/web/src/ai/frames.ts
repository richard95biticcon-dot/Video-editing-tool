/** Pictures of a file at some moments: small ones as plain pixels, for whatever measures or looks at them, and whole ones for the library. */
import { makeClip, makeProject, makeSequence, makeTrack, type Asset, type Clip } from '@cutroom/core';
import { renderPixels, renderStills } from '@cutroom/engine';
import { bareName } from '../editor/inspector/requests';
import { ApiFailure, mediaUrl } from '../lib/api';
import { getProject } from '../state/project';
import { importFiles, whenUsable } from '../state/uploads';

interface Options {
  /** In pixels. The height follows from the shape of the file. */
  width: number;
  /** What a clip does to its picture. What it crops or keys away is not in these pictures either. */
  shown?: Partial<Clip>;
  signal?: AbortSignal | undefined;
}

/** One frame for each moment. */
function moments(asset: Asset, times: readonly number[], { width, shown = {}, signal }: Options): Parameters<typeof renderStills>[0] {
  const clips = times.map((sourceIn, i) => makeClip(asset.kind === 'image' ? 'image' : 'video', { ...shown, id: `moment${i}`, start: i, duration: 1, assetId: asset.id, sourceIn, speed: 0, fit: 'cover' }));
  const seq = makeSequence({ width: asset.width || 1280, height: asset.height || 720, tracks: [makeTrack('video', { clips })] });
  const project = makeProject(asset.name, 'edit', { assets: getProject().assets, sequences: { [seq.id]: seq }, activeSequenceId: seq.id });
  return { project, sequenceId: seq.id, mediaUrl, width, frames: clips.map((c) => c.start), transparent: true, ...(signal ? { signal } : {}) };
}

export const pixelsOf = (asset: Asset, times: readonly number[], options: Options): Promise<ImageData[]> => renderPixels(moments(asset, times, options));

/** By file and moment, so that a second try does not fill the library with the same pictures. */
const kept = new Map<string, string>();

/** Puts what a video shows at some moments into the library, as large as it is. They lie beside the video. */
export async function keepPictures(asset: Asset, times: readonly number[], signal?: AbortSignal): Promise<Asset[]> {
  const known = (time: number): Asset | undefined => getProject().assets[kept.get(`${asset.id} ${time}`) ?? ''];
  const missing = times.filter((time) => !known(time));
  const blobs = missing.length ? await renderStills(moments(asset, missing, { width: asset.width, signal })) : [];
  signal?.throwIfAborted();
  const files = blobs.map((blob, i) => ({ file: new File([blob], `${bareName(asset.name)} at ${missing[i]!.toFixed(2)} s.png`, { type: 'image/png' }) }));
  const made = await importFiles(files, { role: 'reference', binId: asset.binId });
  if (made.length < missing.length) throw new ApiFailure('browser', 'The pictures from the video could not be saved.', 'Nothing was started and nothing was paid.', 0);
  missing.forEach((time, i) => kept.set(`${asset.id} ${time}`, made[i]!.id));
  return Promise.all(times.map((time) => whenUsable(known(time)!.id, signal)));
}
