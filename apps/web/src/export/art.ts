/** The cover of a show, the way it goes into a sound file. */
import { makeClip, makeProject, makeSequence, makeTrack, type Asset } from '@cutroom/core';
import { mediaUrl } from '../lib/api';

/** Hosts turn away files with a larger picture in them, and the app that plays the episode takes the large one from the feed. */
const MOST_BYTES = 300_000;
/** Pixels to a side and quality, the best first. */
const TRIES = [[1400, 0.9], [1400, 0.75], [1000, 0.8], [700, 0.75]] as const;
const SIDE = TRIES[0][0];

/** The middle of a picture as a square JPG. */
export async function artPicture(art: Asset, signal: AbortSignal): Promise<Blob> {
  const { renderStills } = await import('@cutroom/engine');
  const clip = makeClip('image', { id: 'art', assetId: art.id, start: 0, duration: 1, fit: 'cover' });
  const sequence = makeSequence({ id: 'art', width: SIDE, height: SIDE, background: '#ffffff', tracks: [makeTrack('video', { id: 'track', clips: [clip] })] });
  const project = makeProject('Art', 'edit', { assets: { [art.id]: art }, sequences: { art: sequence }, activeSequenceId: 'art' });
  const [drawn] = await renderStills({ project, sequenceId: 'art', mediaUrl, frames: [0], width: SIDE, height: SIDE, type: 'image/png', signal });
  const picture = await createImageBitmap(drawn!);
  let jpg = drawn!;
  for (const [side, quality] of TRIES) {
    const canvas = new OffscreenCanvas(side, side);
    const g = canvas.getContext('2d')!;
    g.imageSmoothingQuality = 'high';
    g.drawImage(picture, 0, 0, side, side);
    jpg = await canvas.convertToBlob({ type: 'image/jpeg', quality });
    if (jpg.size <= MOST_BYTES) break;
  }
  picture.close();
  return jpg;
}
