/** Taking a layered file apart and putting its pictures on the timeline. The window and the copilot use the same. */
import { exactFps, type Asset, type ImportResult } from '@cutroom/core';
import { api } from '../../../../lib/api';
import { getProject, getSequence, run, select } from '../../../../state/project';
import { currentFrame } from '../../../../state/transport';
import { takeIn } from '../actions';

const AT_ONCE = 3;

export const hasLayers = ({ mime, status }: Asset): boolean => mime === 'image/psd' && status !== 'error' && status !== 'offline';

/** A picture of a layer that was taken out before is as good as a new one. */
const known = (fileId: string, order: number): Asset | undefined =>
  Object.values(getProject().assets).find((a) => a.layer?.fileId === fileId && a.layer.order === order && a.status !== 'error' && a.status !== 'offline');

export interface TakenApart {
  /** In the order that was asked for. */
  assetIds: string[];
  skipped: ImportResult['skipped'];
}

/** Makes layers pictures of the project. What came out before an error or a stop stays. */
export async function takeLayers(file: Asset, layers: readonly number[], { signal, onDone }: { signal: AbortSignal; onDone?: (done: number) => void }): Promise<TakenApart> {
  const projectId = getProject().id;
  const made = new Map<number, string>();
  const skipped: TakenApart['skipped'] = [];
  const waiting = [...layers];
  let done = 0;
  await Promise.all(Array.from({ length: AT_ONCE }, async () => {
    for (let id = waiting.shift(); id !== undefined; id = waiting.shift()) {
      signal.throwIfAborted();
      let picture = known(file.id, id);
      if (!picture) {
        const result = await api.takeLayer(projectId, file.id, id, signal);
        takeIn(result, file.binId);
        skipped.push(...result.skipped);
        picture = result.assets[0];
      }
      if (picture) made.set(id, picture.id);
      onDone?.(++done);
    }
  }));
  return { assetIds: layers.flatMap((id) => made.get(id) ?? []), skipped };
}

export type Fit = 'contain' | 'cover';

/** Puts them on the timeline at the playhead, as they lie in the design. The clips, or null when it could not be done. */
export function placeLayers(assetIds: string[], fit: Fit = 'contain'): string[] | null {
  const placed = run('place_layers', { assetIds, at: currentFrame() / exactFps(getSequence().fps), fit });
  if (!placed) return null;
  select(placed.output.clipIds);
  return placed.output.clipIds;
}
