/** Jumps inside one shot: two clips of a recording that touch and do not go on with each other. */
import { motionPreset } from './motion';
import { clipEnd, sourceSpan } from './timeline';
import type { Asset, Clip, Track } from './types';

export interface Jump {
  from: Clip;
  to: Clip;
  /** Seconds of the recording between the two. Below zero where the second one goes back. */
  missing: number;
  /** Null while it is seen, 'smooth' when it was hidden this way. Any other transition was somebody's choice and stays. */
  hidden: string | null;
}

/** Seconds of the recording. After longer than this people sit differently, and gliding from one to the other looks odd. */
export const NEAR = 30;
/** Seconds of the recording. When less is missing, such as a breath or a filler word, people still sit as they did, and another camera would only be restless. */
export const MOVED = 1;

/** Those that can be smoothed, or are smooth already. */
export const smoothable = (jumps: Jump[]): Jump[] => jumps.filter(({ hidden }) => hidden === null || hidden === 'smooth');

/** How large a clip shows its recording, compared with others of it. */
const closeness = ({ transform, motionLoop }: Clip): number => transform.scale * ((motionLoop?.id === 'punch-in' && motionPreset('punch-in')!.at(0, motionLoop.strength ?? 1).scale) || 1);

/**
 * The jumps on a track that are seen as jumps. A cut to another shot of the same file is none, one with a change of size
 * reads as a change of camera, and one that goes back is there on purpose unless `back` asks for those too. `within` is how much may be missing.
 */
export function jumpsOn(track: Track, assets: Record<string, Asset>, fps: number, within = NEAR, back = false): Jump[] {
  return track.clips.flatMap((to, i) => {
    const from = track.clips[i - 1];
    if (!from || clipEnd(from) !== to.start || from.assetId !== to.assetId || !to.assetId) return [];
    if ([from, to].some((c) => c.kind !== 'video' || !c.enabled || c.reversed || c.speed === 0)) return [];
    const [end, start] = [from.sourceIn + sourceSpan(from, fps), to.sourceIn];
    const missing = start - end;
    const far = back ? Math.abs(missing) : missing;
    if (far * fps < 1.5 || far > within || Math.abs(closeness(from) / closeness(to) - 1) > 0.03) return [];
    if (assets[to.assetId]?.scenes?.some((cut) => cut > Math.min(end, start) && cut < Math.max(end, start))) return [];
    return [{ from, to, missing, hidden: to.transitionIn?.type ?? null }];
  });
}
