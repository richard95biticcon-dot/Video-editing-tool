/** Whether the sound of a shot that lies on a track of its own is heard at the moment it is seen, and how far a clip went along the timeline. */
import { exactFps } from './time';
import { allClips, clipEnd } from './timeline';
import type { Clip, Sequence } from './types';
import { grouped, once } from './util';

export const isStill = (clip: Clip): boolean => (clip.kind !== 'video' && clip.kind !== 'audio' && clip.kind !== 'sequence') || !(clip.ramp?.length || clip.speed);

export const sameClip = (a: Clip, b: Clip): boolean => a.start === b.start && a.duration === b.duration && a.sourceIn === b.sourceIn;

/** Where the first moment of a file would be if the clip showed all of it. Trimming leaves that alone. Null when it changes speed on the way. */
const origin = (clip: Clip, fps: number): number | null => (isStill(clip) || clip.reversed || clip.ramp?.length ? null : clip.start - (clip.sourceIn / clip.speed) * exactFps(fps));

/** How far what a clip shows went along the timeline, whatever was cut off or added at its ends. Undefined when there is no telling. */
export function shiftOf(before: Clip, after: Clip, fps: number): number | undefined {
  if (sameClip({ ...after, start: before.start }, before)) return after.start - before.start;
  const [from, to] = [origin(before, fps), origin(after, fps)];
  return from === null || to === null || before.speed !== after.speed || before.assetId !== after.assetId ? undefined : Math.round(to - from);
}

/**
 * What of the sounds that are linked to a shot is heard at the moment it is seen. Words from in front of a passage that was cut out can be left without
 * their picture: they are heard while somebody else is seen, and the shot goes on with what comes after them.
 */
export function heardInStep(shot: Clip, linked: readonly Clip[], fps: number): Clip[] {
  const beside = grouped(linked.filter((s) => s.start < clipEnd(shot) && clipEnd(s) > shot.start), (s) => s.assetId);
  return linked.filter((s) => {
    const same = beside.get(s.assetId);
    return !same || same.includes(s) || same.some((b) => Math.abs(shiftOf(b, s, fps) ?? 0) <= 1);
  });
}

/** What is heard of the shots of a sequence on tracks of their own. */
export const soundsBeside = (seq: Sequence): Clip[] => seq.tracks.flatMap((t) => (t.kind === 'audio' && t.role !== 'music' ? t.clips.filter((c) => c.linkId) : []));

/** Words that are heard in front of their shot, or behind it, and are not in step with it, by their ids, with what is. */
const leftWords = once((seq: Sequence): ReadonlyMap<string, { behind: boolean; own: readonly Clip[] }> => {
  const linked = grouped(soundsBeside(seq), (s) => s.linkId);
  return new Map((seq.tracks.find((t) => t.role === 'main')?.clips ?? []).flatMap((shot) => {
    const sounds = shot.linkId ? (linked.get(shot.linkId) ?? []) : [];
    if (sounds.length < 2) return [];
    const own = heardInStep(shot, sounds, seq.fps);
    return own.length ? sounds.filter((s) => !own.includes(s)).map((s) => [s.id, { behind: s.start > shot.start, own }] as const) : [];
  }));
});

/** Frames by which such words are nearer to their shot, or further from it, because an edit changed what lies between them. They stay right beside what is left. */
export function besideWhatIsLeft(seq: Sequence, before: Sequence): ReadonlyMap<string, number> {
  const words = leftWords(before);
  if (!words.size) return new Map();
  const now = new Map(soundsBeside(seq).map((s) => [s.id, s]));
  return new Map([...words].map(([id, { behind, own }]) => {
    const edge = (clips: readonly Clip[]) => (behind ? Math.max(...clips.map(clipEnd)) : Math.min(...clips.map((c) => c.start)));
    const left = own.flatMap((was) => {
      const is = now.get(was.id);
      return is ? [{ ...is, start: is.start - (shiftOf(was, is, before.fps) ?? 0) }] : [];
    });
    return [id, left.length ? edge(left) - edge(own) : 0];
  }));
}

/** By how many frames the sound of a shot is heard later than it was recorded with its picture, for those where it is. Below 0 it is heard sooner. */
export function outOfStep(seq: Sequence): Map<string, number> {
  const clips = allClips(seq).flatMap(({ clip }) => (clip.linkId ? [clip] : []));
  const shots = grouped(clips.filter((c) => c.kind === 'video'), (c) => c.linkId);
  const isSeen = (sound: Clip): boolean => (shots.get(sound.linkId) ?? []).some((shot) => shot.start < clipEnd(sound) && clipEnd(shot) > sound.start);
  const seen = new Set(clips.flatMap((c) => (c.kind === 'audio' && isSeen(c) ? [`${c.linkId} ${c.assetId}`] : [])));
  return new Map(clips.flatMap((clip) => {
    const linked = clip.kind === 'audio' ? (shots.get(clip.linkId) ?? []) : [];
    // Words from in front of a passage that was cut out can be heard while somebody else is seen. Their shot goes on with what comes after it.
    if (!linked.length || (seen.has(`${clip.linkId} ${clip.assetId}`) && !isSeen(clip))) return [];
    // Among shots that share the frame, a sound belongs to that of its own recording, or to the one it fits.
    const own = linked.filter((shot) => shot.assetId === clip.assetId);
    const by = (own.length ? own : linked).flatMap((shot) => shiftOf(shot, clip, seq.fps) ?? []).sort((a, b) => Math.abs(a) - Math.abs(b))[0];
    return by ? [[clip.id, by] as const] : [];
  }));
}
