/** Ads in which nobody speaks: what stands in the picture is all there is to read. */
import { isSpokenInShot } from './filmed';
import { speakingSeconds } from './transcripts';
import type { AdHook, ScriptBeat } from './types';

/** A script without a line that is spoken or recorded, but with words in the picture. */
export const isSilent = ({ beats }: { beats: readonly Pick<ScriptBeat, 'vo' | 'overlay' | 'voAssetId'>[] }): boolean =>
  beats.some((b) => b.overlay.trim()) && beats.every((b) => !b.vo.trim() && !b.voAssetId);

/** Seconds it takes to notice that something is written in a picture, and to read each word of it. */
const [NOTICE, A_WORD] = [0.8, 0.35];

/** Seconds it takes to notice words in a picture and read them. */
export function readingSeconds(text: string): number {
  const words = text.split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w)).length;
  return words ? Math.max(2, NOTICE + words * A_WORD) : 0;
}

/** How many words can be read in that time. */
export const readableWords = (seconds: number): number => Math.max(0, Math.floor((seconds - NOTICE) / A_WORD + 1e-6));

/** What stands in the picture for a hook that nobody says: its line, not the few words that go beside a voice. */
export const lineToRead = ({ verbal, onScreen }: Pick<AdHook, 'verbal' | 'onScreen'>): string => (verbal.trim() ? verbal : onScreen);

type Opening = Pick<AdHook, 'verbal' | 'onScreen' | 'voAssetId' | 'voPart' | 'assetId'>;
type Words = Pick<ScriptBeat, 'vo' | 'overlay' | 'voAssetId'> & { voPart: NonNullable<ScriptBeat['voPart']> | null };

/** What a hook says and shows in front of a script. Where nobody speaks its line is read, unless it was filmed with somebody saying it. */
export const wordsOfHook = (hook: Opening, silent: boolean): Words =>
  (silent && !isSpokenInShot(hook)
    ? { vo: '', overlay: lineToRead(hook), voAssetId: null, voPart: null }
    : { vo: hook.verbal, overlay: hook.onScreen, voAssetId: hook.voAssetId, voPart: hook.voPart ?? null });

/** What is planned for the first beat with a hook in it. The script gave it the time its own opening needs, and another one may take longer. */
export const openingSeconds = (planned: number, { vo, overlay }: Pick<Words, 'vo' | 'overlay'>, speed: number): number =>
  Math.max(planned, vo.trim() ? speakingSeconds(vo, speed) + 0.3 : readingSeconds(overlay));
