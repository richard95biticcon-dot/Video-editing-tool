/** Finds the small camera picture in a recording of a screen, a stream or a call, and remembers where it is. Free, in this browser. */
import { type Area, type Asset, type FaceBox, type Range } from '@cutroom/core';
import { ApiFailure } from '../lib/api';
import { findInset, steadyFace } from '../local/inset';
import { getProject, run, type RunOptions } from '../state/project';
import { runTask } from '../state/tasks';
import { ensureFaces } from './actions';
import { pixelsOf } from './frames';

/** Enough to tell what stays from what comes and goes. */
const LOOKS = 14;
const WIDTH = 480;

/** Moments spread evenly over these parts, as if they followed each other. */
export function spreadOver(parts: readonly Range[], count: number): number[] {
  const total = parts.reduce((sum, p) => sum + p.end - p.start, 0);
  return Array.from({ length: count }, (_, i) => {
    let left = (total * (i + 0.5)) / count;
    for (const { start, end } of parts) {
      if (left < end - start) return start + left;
      left -= end - start;
    }
    return parts.at(-1)?.end ?? 0;
  });
}

function facesAt({ faces }: Asset, times: readonly number[]): FaceBox | null {
  return faces ? steadyFace(times.map((t) => faces.samples[Math.round(t / faces.interval)] ?? [])) : null;
}

/** Null when there is none, or none that could be told apart. `parts` are the stretches of the recording that matter; without them, all of it. */
export async function findCamera(assetId: string, { parts, signal, run: how }: { parts?: Range[]; signal?: AbortSignal; run?: RunOptions } = {}): Promise<Area | null> {
  const assetOf = () => getProject().assets[assetId];
  const asset = assetOf();
  if (asset?.kind !== 'video' || !asset.width) throw new ApiFailure('not_video', `"${asset?.name ?? assetId}" is not a video.`, 'Choose a recording that shows a screen and a person.', 422);
  const times = spreadOver(parts?.length ? parts : [{ start: 0, end: asset.duration }], LOOKS);
  const looks = await runTask({ title: `Finding the camera picture in ${asset.name}`, kind: 'analyze', assetId, ...(signal ? { signal } : {}) }, async (work) => {
    work.progress(null, 'Looking at a few moments');
    return pixelsOf(asset, times, { width: Math.min(WIDTH, asset.width), signal: work.signal });
  }).done;
  let found = findInset(looks, facesAt(asset, times));
  if (!found) {
    // Edges alone were not enough, as in most games. Whose face stays in one place says more.
    await ensureFaces([assetId], signal, () => times.map((t) => ({ start: t, end: t + 0.2 })));
    const face = facesAt(assetOf() ?? asset, times);
    found = face && findInset(looks, face);
  }
  if (found) run('set_asset', { assetIds: [assetId], inset: found }, how);
  return found;
}
