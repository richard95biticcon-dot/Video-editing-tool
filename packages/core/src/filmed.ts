/** Lines filmed with their sound: the picture and the voice of a hook or beat are one and the same file. */
import type { Capability } from './api';
import type { Range } from './transcripts';
import type { Asset, ScriptBeat } from './types';

type Take = Pick<ScriptBeat, 'assetId' | 'sourceIn' | 'sourceOut' | 'sourceNext' | 'voAssetId' | 'voPart'>;

/** Picture and voice are the same moment of one file. Another part of that file can lie over the picture as its voice as well. */
export const isSpokenInShot = ({ assetId, voAssetId, voPart }: Pick<Take, 'assetId' | 'voAssetId' | 'voPart'>): boolean => assetId !== null && assetId === voAssetId && voPart?.assetId !== assetId;

/** The footage in which the line itself is spoken, or null. It keeps its sound, and no voice is laid over it. */
export function spokenShot(take: Pick<Take, 'assetId' | 'voAssetId' | 'voPart'>, assets: Readonly<Record<string, Asset>>): Asset | null {
  const asset = isSpokenInShot(take) ? assets[take.assetId!] : undefined;
  return asset?.kind === 'video' && asset.hasAudio && asset.duration > 0 && (asset.status === 'ready' || asset.status === 'processing') ? asset : null;
}

/** The film of a presenter who was made for a line. It says that line itself, and only its own sound fits the lips. */
export const bringsVoice = ({ kind, hasAudio, ai }: Pick<Asset, 'kind' | 'hasAudio' | 'ai'>): boolean => kind === 'video' && hasAudio && ai?.capability === ('avatar' satisfies Capability);

/**
 * How long such a shot is shown: until its line has been said and `tail` seconds more, as far as the file goes, or up to the next words in
 * it. Never longer, because a picture without sound can be slowed down or shown again to fill a beat, and speech cannot.
 */
export function spokenSeconds({ sourceIn, sourceOut, sourceNext }: Pick<Take, 'sourceIn' | 'sourceOut' | 'sourceNext'>, { duration }: Pick<Asset, 'duration'>, tail: number, least: number): number {
  const from = Math.min(sourceIn, Math.max(0, duration - 0.5));
  const end = sourceOut ?? duration;
  return Math.min(duration - from, (sourceNext ? Math.max(end, sourceNext) : duration) - from, Math.max(end - from + tail, least));
}

/** What is heard of a recording that lies over the picture as the voice of a line. */
export function voicePart({ voPart }: Pick<Take, 'voPart'>, { id, duration }: Pick<Asset, 'id' | 'duration'>): Range {
  const part = voPart?.assetId === id && voPart.start < duration ? voPart : null;
  return { start: part?.start ?? 0, end: Math.min(part?.end ?? duration, duration) };
}
