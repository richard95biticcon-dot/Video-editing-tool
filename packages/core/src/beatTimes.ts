/** How long every beat of a script lasts in the finished ad, so that it can be said before anything is built. */
import { spokenSeconds, spokenShot, voicePart } from './filmed';
import { speakingSeconds } from './transcripts';
import type { AdHook, AdWorkspace, Asset, ScriptBeat } from './types';

export interface BeatTime {
  id: string;
  start: number;
  seconds: number;
  /** A recording of the line, or the shot it was filmed in, decides how long it takes. What was planned counts again when that is gone. */
  recorded: boolean;
  /** What is said in this beat, with the hook's words in the first one. */
  vo: string;
  /** The recording that is heard, once it is usable. */
  voAssetId: string | null;
}

const usable = (asset: Asset | undefined): asset is Asset => !!asset && (asset.status === 'ready' || asset.status === 'processing') && asset.duration > 0;

type Line = Pick<ScriptBeat, 'role' | 'seconds' | 'vo' | 'voAssetId' | 'voPart' | 'assetId' | 'sourceIn' | 'sourceOut' | 'sourceNext'>;
type Opening = Pick<AdHook, 'verbal' | 'voAssetId' | 'voPart' | 'assetId' | 'sourceIn' | 'sourceOut' | 'sourceNext'>;

/**
 * Follows the builder: a recording decides, a hook without one gets the time it takes to say, everything else is as planned.
 * `hook` stands in the place of the line. After the last one the picture stays a moment longer.
 */
export function lineTime(ad: Pick<AdWorkspace, 'voice'>, assets: Readonly<Record<string, Asset>>, beat: Line, hook: Opening | null = null, last = false): Pick<BeatTime, 'seconds' | 'recorded' | 'vo' | 'voAssetId'> {
  const vo = hook ? hook.verbal : beat.vo;
  const take = hook ?? beat;
  const voice = assets[take.voAssetId ?? ''];
  const heard = usable(voice);
  const planned = hook ? Math.max(beat.seconds, speakingSeconds(vo, ad.voice.speed) + 0.3) : beat.seconds;
  const [tail, least] = [last ? 0.6 : 0.1, beat.role === 'cta' ? 1.8 : 0.5];
  const shot = spokenShot(take, assets);
  const part = heard ? voicePart(take, voice) : null;
  const seconds = shot ? spokenSeconds(take, shot, tail, least) : Math.max(part ? part.end - part.start + tail : planned, least);
  return { seconds, recorded: !!shot || heard, vo, voAssetId: heard ? voice.id : null };
}

/** The lines of a script one after the other. A hook takes the place of the first. */
export function beatTimes(ad: Pick<AdWorkspace, 'voice'>, assets: Readonly<Record<string, Asset>>, { beats }: { beats: readonly (Line & Pick<ScriptBeat, 'id'>)[] }, hook: Opening | null): BeatTime[] {
  let at = 0;
  return beats.map((beat, i) => {
    const time = { id: beat.id, start: at, ...lineTime(ad, assets, beat, i ? null : hook, i === beats.length - 1) };
    at += time.seconds;
    return time;
  });
}

export const totalSeconds = (times: readonly Pick<BeatTime, 'seconds'>[]): number => times.reduce((sum, t) => sum + t.seconds, 0);
