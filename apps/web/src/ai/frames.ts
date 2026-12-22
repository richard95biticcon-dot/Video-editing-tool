/** Small pictures of a file at some moments, as plain pixels, for whatever measures or looks at them. */
import { makeClip, makeProject, makeSequence, makeTrack, type Asset, type Clip } from '@cutroom/core';
import { renderPixels } from '@cutroom/engine';
import { mediaUrl } from '../lib/api';
import { getProject } from '../state/project';

interface Options {
  /** In pixels. The height follows from the shape of the file. */
  width: number;
  /** What a clip does to its picture. What it crops or keys away is not in these pictures either. */
  shown?: Partial<Clip>;
  signal?: AbortSignal | undefined;
}

export function pixelsOf(asset: Asset, times: readonly number[], { width, shown = {}, signal }: Options): Promise<ImageData[]> {
  const clips = times.map((sourceIn, i) => makeClip(asset.kind === 'image' ? 'image' : 'video', { ...shown, id: `moment${i}`, start: i, duration: 1, assetId: asset.id, sourceIn, speed: 0, fit: 'cover' }));
  const seq = makeSequence({ width: asset.width || 1280, height: asset.height || 720, tracks: [makeTrack('video', { clips })] });
  const project = makeProject(asset.name, 'edit', { assets: getProject().assets, sequences: { [seq.id]: seq }, activeSequenceId: seq.id });
  return renderPixels({ project, sequenceId: seq.id, mediaUrl, width, frames: clips.map((c) => c.start), transparent: true, ...(signal ? { signal } : {}) });
}
