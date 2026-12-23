import { getProject, run, type RunOptions } from '../state/project';
import { showsPeople } from './consent';

/** A picture that somebody uses as a person is filed as one. So it is offered again, and asked about wherever it goes. */
export function asPerson(assetId: string, options?: RunOptions): void {
  const asset = getProject().assets[assetId];
  if (asset && !showsPeople(asset)) run('set_asset', { assetIds: [assetId], role: 'talking-head' }, options);
}
