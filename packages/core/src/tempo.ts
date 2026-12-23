/** How fast a whole video plays, compared with its recordings. */
import { mainTrack } from './closed';
import type { Clip, Sequence } from './types';

/**
 * The speed most of the footage plays at, 1 when it is as fast as it was recorded. One shot in slow motion does not change it. Null when nothing on
 * the timeline has a speed.
 */
export function tempoOf(seq: Sequence): number | null {
  const spoken = seq.tracks.filter((t) => t.role === 'voice');
  for (const tracks of [[mainTrack(seq)], spoken, seq.tracks.filter((t) => t.role !== 'music' && t.role !== 'sfx')]) {
    const lasts = new Map<number, number>();
    for (const clip of tracks.flatMap((t) => t?.clips ?? [])) if (hasPace(clip)) lasts.set(clip.speed, (lasts.get(clip.speed) ?? 0) + clip.duration);
    const [most] = [...lasts].sort((a, b) => b[1] - a[1]);
    if (most) return most[0];
  }
  return null;
}

const hasPace = (clip: Clip): boolean => (clip.kind === 'video' || clip.kind === 'audio') && clip.speed > 0 && !clip.ramp?.length && clip.loop === undefined;
