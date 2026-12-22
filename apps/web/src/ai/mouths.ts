/** Pictures of somebody whose mouth says something else than the voice under them, and which footage to send so that it matches. */
import { clipEnd, exactFps, findClip, mergeRanges, sourceTimeAt, subtractRanges, visibleTracks, withPartners, type Clip, type Project, type Range, type Track } from '@cutroom/core';
import { fillsFrame } from '../review/rules/picture';

export interface Mouth {
  /** The clip with the picture, and the one with the voice. */
  clipId: string;
  voiceId: string;
  /** Timeline seconds in which it can be seen. */
  at: number;
  duration: number;
  /** Where the voice is by then, which is where it is in the new footage as well, and how fast both play. */
  from: number;
  speed: number;
  /** Seconds of the footage to send, so that its first moment belongs to the first moment of the voice. */
  footage: { from: number; to: number };
}

/** A little more than what is shown, so that the last frame exists. */
const SPARE = 0.2;

/** `clipIds` names the pictures. Without them: what is linked to the voice, or else the main track. Parts behind b-roll are left out. */
export function mouthsUnder(project: Project, voiceId: string, clipIds?: readonly string[]): Mouth[] {
  const seq = project.sequences[project.activeSequenceId]!;
  const voice = findClip(seq, voiceId)?.clip;
  if (!voice?.assetId) return [];
  const rate = exactFps(seq.fps);
  const tracks = visibleTracks(seq);
  const linked = withPartners(seq, [voiceId], false);
  const videos = tracks.flatMap((track) => track.clips.filter((c) => c.kind === 'video' && c.enabled).map((clip) => ({ clip, track })));
  const own = videos.filter(({ clip }) => (clipIds ? clipIds.includes(clip.id) : linked.has(clip.id)));
  return (own.length || clipIds ? own : videos.filter(({ track }) => track.role === 'main')).flatMap(({ clip, track }): Mouth[] => {
    const asset = project.assets[clip.assetId ?? ''];
    const seen = inSight(project, tracks, track, clip, { start: Math.max(clip.start, voice.start), end: Math.min(clipEnd(clip), clipEnd(voice)) });
    if (!asset || !seen) return [];
    const [at, duration] = [seen.start / rate, (seen.end - seen.start) / rate];
    const from = voice.sourceIn + (at - voice.start / rate) * voice.speed;
    const first = Math.max(0, sourceTimeAt(clip, seen.start - clip.start, seq.fps) - from);
    return [{ clipId: clip.id, voiceId, at, duration, from, speed: voice.speed, footage: { from: first, to: Math.min(asset.duration, first + from + duration * voice.speed + SPARE) } }];
  });
}

/** From the first to the last frame of a stretch in which a clip is not covered. Null when it never shows. */
function inSight(project: Project, tracks: readonly Track[], own: Track, clip: Clip, stretch: Range): Range | null {
  if (stretch.end <= stretch.start) return null;
  const above = tracks.slice(tracks.indexOf(own) + 1).flatMap((track) => track.clips.filter((c) => c.enabled && c.id !== clip.id && fillsFrame({ clip: c }, { project })));
  const parts = subtractRanges([stretch], mergeRanges(above.map((c) => ({ start: c.start, end: clipEnd(c) }))));
  return parts.length ? { start: parts[0]!.start, end: parts.at(-1)!.end } : null;
}
