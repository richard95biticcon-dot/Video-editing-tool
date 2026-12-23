/** How long every beat lasts once an ad is built, so that lengths can be shown before building. */
import { speakingSeconds, spokenSeconds, spokenShot, voicePart, type AdHook, type AdScript, type AdWorkspace, type Asset } from '@cutroom/core';

export interface BeatTime {
  id: string;
  start: number;
  seconds: number;
  /** What is said in this beat, with the hook's words in the first one. */
  vo: string;
  /** The recording that is heard, once it is usable. */
  voAssetId: string | null;
}

const usable = (asset: Asset | undefined): asset is Asset => !!asset && (asset.status === 'ready' || asset.status === 'processing') && asset.duration > 0;

/** Follows the builder: a recording decides, a hook without one gets the time it takes to say, everything else is as planned. */
export function beatTimes(ad: Pick<AdWorkspace, 'voice'>, assets: Record<string, Asset>, script: Pick<AdScript, 'beats'>, hook: Pick<AdHook, 'verbal' | 'assetId' | 'sourceIn' | 'sourceOut' | 'sourceNext' | 'voAssetId' | 'voPart'> | null): BeatTime[] {
  let at = 0;
  return script.beats.map((beat, i) => {
    const swap = i === 0 && hook;
    const vo = swap ? hook.verbal : beat.vo;
    const voice = assets[(swap ? hook.voAssetId : beat.voAssetId) ?? ''];
    const heard = usable(voice);
    const planned = swap ? Math.max(beat.seconds, speakingSeconds(vo, ad.voice.speed) + 0.3) : beat.seconds;
    const [tail, least] = [i === script.beats.length - 1 ? 0.6 : 0.1, beat.role === 'cta' ? 1.8 : 0.5];
    const shot = spokenShot(swap || beat, assets);
    const part = heard ? voicePart(swap || beat, voice) : null;
    const seconds = shot ? spokenSeconds(swap || beat, shot, tail, least) : Math.max(part ? part.end - part.start + tail : planned, least);
    const start = at;
    at += seconds;
    return { id: beat.id, start, seconds, vo, voAssetId: heard ? voice.id : null };
  });
}

export const totalSeconds = (times: BeatTime[]): number => times.reduce((sum, t) => sum + t.seconds, 0);
