/** What the panels work on and show: the selected clips, or else the clip under the playhead, and pictures of them. */
import { clipEnd, framesToSeconds, makeClip, makeProject, makeSequence, makeTrack, sourceTimeAt, type Asset, type Clip } from '@cutroom/core';
import { renderStills } from '@cutroom/engine';
import { useEffect, useMemo, useRef, useState } from 'react';
import { mediaUrl } from '../../lib/api';
import { toast } from '../../state/app';
import { getSequence, useProject, useSequence } from '../../state/project';
import { clipUnderPlayhead, currentFrame, useTransport } from '../../state/transport';
import { localFrame, useSelectedClips } from '../properties';
import type { Still } from './stage';

/** Clips that can be seen, so not sound. While the video plays the answer stays what it was. */
export function useSubjects(): Clip[] {
  const chosen = useSelectedClips();
  const tracks = useSequence((s) => s.tracks);
  const held = useRef('');
  const under = useTransport(({ playing }) => {
    if (chosen.length) return '';
    if (!playing) held.current = clipUnderPlayhead()?.id ?? '';
    return held.current;
  });
  return useMemo(() => (chosen.length ? chosen : tracks.flatMap((t) => t.clips.filter((c) => c.id === under))).filter((c) => c.kind !== 'audio'), [chosen, tracks, under]);
}

/** The layers that change everything below them at a frame. */
export const layersAt = (frame: number, tracks = getSequence().tracks): Clip[] =>
  tracks.flatMap((t) => t.clips.filter((c) => c.kind === 'adjustment' && c.start <= frame && clipEnd(c) > frame));

/** Those at the playhead. While the video plays the answer stays what it was. */
export function useLayers(): Clip[] {
  const tracks = useSequence((s) => s.tracks);
  const held = useRef('');
  const here = useTransport(({ playing }) => {
    if (!playing) held.current = layersAt(currentFrame(), tracks).map((c) => c.id).join();
    return held.current;
  });
  return useMemo(() => tracks.flatMap((t) => t.clips.filter((c) => here.split(',').includes(c.id))), [tracks, here]);
}

export function nothingChosen(): void {
  toast('Select a clip with a picture first.', { detail: 'Or put the playhead on one. You can also drag this onto a clip on the timeline.' });
}

/** Where something new goes that has no length of its own: over the marked range, or from the playhead on. In seconds. */
export function spot(seconds = 3): { at: number; duration: number } {
  const { inPoint, outPoint, fps } = getSequence();
  const from = inPoint ?? currentFrame();
  return { at: framesToSeconds(from, fps), duration: inPoint !== null && outPoint !== null && outPoint > inPoint ? framesToSeconds(outPoint - inPoint, fps) : seconds };
}

/** The long side of a still, in pixels: enough for the largest card on a sharp screen. */
const SIDE = 640;

async function frameOf(asset: Asset, seconds: number): Promise<ImageBitmap> {
  const { poster, original, proxy } = asset.files;
  if (asset.kind === 'video' && (proxy || original)) {
    const clip = makeClip('video', { id: 'still', assetId: asset.id, start: 0, duration: 1, sourceIn: seconds, speed: 0, fit: 'contain' });
    const { width = 16, height = 9 } = asset;
    const sequence = makeSequence({ id: 'still', width, height, tracks: [makeTrack('video', { id: 'track', clips: [clip] })] });
    const project = makeProject('Still', 'edit', { assets: { [asset.id]: asset }, sequences: { still: sequence }, activeSequenceId: 'still' });
    const size = { width: Math.round((SIDE * width) / Math.max(width, height)), height: Math.round((SIDE * height) / Math.max(width, height)) };
    const made = await renderStills({ project, sequenceId: 'still', mediaUrl, frames: [0], ...size, transparent: true }).catch(() => null);
    if (made?.[0]) return createImageBitmap(made[0]);
  }
  const url = poster ?? (asset.kind === 'image' ? original : undefined);
  if (!url) throw new Error('No picture');
  const response = await fetch(url);
  if (!response.ok) throw new Error(`Picture ${response.status}`);
  const picture = await createImageBitmap(await response.blob());
  if (Math.max(picture.width, picture.height) <= SIDE) return picture;
  const small = await createImageBitmap(picture, { resizeWidth: Math.round((SIDE * picture.width) / Math.max(picture.width, picture.height)), resizeQuality: 'high' });
  picture.close();
  return small;
}

const KEEP = 24;
const made = new Map<string, Promise<ImageBitmap>>();
/** One rendering per file and moment. A failed one is forgotten, so it can be tried again. */
function still(asset: Asset, seconds: number): Promise<ImageBitmap> {
  const key = `${asset.id} ${asset.status} ${seconds}`;
  let work = made.get(key);
  if (!work) {
    work = frameOf(asset, seconds);
    work.catch(() => made.delete(key));
    made.set(key, work);
    // Only forgotten, not closed: a card may still be showing it.
    if (made.size > KEEP) made.delete(made.keys().next().value!);
  }
  return work;
}

export type Moment = 'now' | 'first' | 'last';

/**
 * The picture a clip shows at the playhead, or at one of its ends. A drawn one stands in when the clip has none. Null until the
 * first one has loaded; after that the old one stays until the next is there.
 */
export function useStill(clip: Clip | undefined, moment: Moment, sample: () => Still): Still | null {
  const asset = useProject((p) => (clip?.assetId ? p.assets[clip.assetId] : undefined));
  const fps = useSequence((s) => s.fps);
  const seen = asset?.hasVideo || asset?.kind === 'image' ? asset : undefined;
  // Read once per clip, not with every step of the playhead.
  const seconds = useMemo(() => {
    if (!clip || seen?.kind !== 'video') return 0;
    const frame = moment === 'first' ? 0 : moment === 'last' ? clip.duration - 1 : localFrame(clip);
    return Math.round(sourceTimeAt(clip, frame, fps) * 10) / 10;
  }, [clip?.id, clip?.sourceIn, clip?.duration, seen?.kind, moment, fps]);
  const [loaded, setLoaded] = useState<Still | null>(null);
  useEffect(() => {
    if (!seen) return;
    let live = true;
    still(seen, seconds).catch(sample).then((picture) => live && setLoaded(picture));
    return () => {
      live = false;
    };
  }, [seen?.id, seen?.status, seconds, sample]);
  return seen ? loaded : sample();
}
