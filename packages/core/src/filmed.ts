/** Lines filmed with their sound: the picture and the voice of a hook or beat are one and the same file. */
import type { Asset, ScriptBeat } from './types';

type Take = Pick<ScriptBeat, 'assetId' | 'sourceIn' | 'sourceOut' | 'voAssetId'>;

/** The footage in which the line itself is spoken, or null. It keeps its sound, and no voice is laid over it. */
export function spokenShot({ assetId, voAssetId }: Pick<Take, 'assetId' | 'voAssetId'>, assets: Readonly<Record<string, Asset>>): Asset | null {
  const asset = assetId && assetId === voAssetId ? assets[assetId] : undefined;
  return asset?.kind === 'video' && asset.hasAudio && asset.duration > 0 && (asset.status === 'ready' || asset.status === 'processing') ? asset : null;
}

/**
 * How long such a shot is shown: until its line has been said and `tail` seconds more, as far as the file goes. Never longer,
 * because a picture without sound can be slowed down or shown again to fill a beat, and speech cannot.
 */
export function spokenSeconds({ sourceIn, sourceOut }: Pick<Take, 'sourceIn' | 'sourceOut'>, { duration }: Pick<Asset, 'duration'>, tail: number, least: number): number {
  const from = Math.min(sourceIn, Math.max(0, duration - 0.5));
  return Math.min(duration - from, Math.max((sourceOut ?? duration) - from + tail, least));
}
