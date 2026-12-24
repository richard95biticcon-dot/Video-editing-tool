/**
 * A shot and the sound that was taken off it are two clips on the timeline, and one thing to whoever selects them. Shots that share the frame are
 * linked as well, and each of them is a thing of its own that takes the others along through time.
 */
import { allClips, findClip, linkedPictures, originOf, ownShot, soundsOf, withPartners, type Clip, type Project, type Sequence } from '@cutroom/core';

export const hasSound = ({ assets, sequences }: Project, { kind, assetId = '', sequenceId = '' }: Clip): boolean => (kind === 'sequence' ? !sequences[sequenceId]?.scene : !!assets[assetId]?.hasAudio);

export interface Meant {
  /** The selected clips, the first one first. The sound of a shot that is selected too goes without saying. */
  clips: Clip[];
  /** What is heard of each of them: the clips beside it that carry its sound, or it itself. */
  heard: Clip[][];
}

/** `apart`: they were picked with Alt, so what they are linked to is not meant. */
export function meant(project: Project, ids: readonly string[], apart: boolean): Meant {
  const { assets } = project;
  const seq = project.sequences[project.activeSequenceId]!;
  const place = new Map(ids.map((id, i) => [id, i]));
  const chosen: Clip[] = [];
  const linked = new Map<string, Clip[]>();
  for (const { clip } of allClips(seq)) {
    if (place.has(clip.id)) chosen.push(clip);
    if (clip.kind === 'audio' && clip.linkId) linked.set(clip.linkId, [...(linked.get(clip.linkId) ?? []), clip]);
  }
  chosen.sort((a, b) => place.get(a.id)! - place.get(b.id)!);
  const recording = ({ assetId = '' }: Clip) => assets[assetId] && originOf(assets, assets[assetId]).id;
  const beside = (clip: Clip): Clip[] => {
    const sounds = clip.kind === 'video' && clip.audio.muted ? linked.get(clip.linkId ?? '') : undefined;
    if (!sounds) return [];
    // Two moments of one recording can share the frame, and each of them has a sound of its own.
    const own = sharing(seq).has(clip.id) ? soundsOf(seq, assets, clip).map((s) => s.clip) : sounds.filter((c) => recording(c) === recording(clip));
    return own.filter((c) => !apart || place.has(c.id));
  };
  const sounds = new Map(chosen.map((clip) => [clip, beside(clip)]));
  const theirs = new Set([...sounds.values()].flat());
  const clips = chosen.filter((clip) => !theirs.has(clip));
  return { clips, heard: clips.map((clip) => (sounds.get(clip)!.length ? sounds.get(clip)! : hasSound(project, clip) ? [clip] : [])) };
}

/** What a click on a clip selects: it and what it is linked to. But whoever cut the sound of a shot into parts means one of them, and one of the shots in a frame is one shot. */
export function pickedWith(project: Project, clip: Clip): { ids: string[]; apart: boolean } {
  const seq = project.sequences[project.activeSequenceId]!;
  const part = clip.kind === 'audio' && !clip.groupId && soundsOf(seq, project.assets, clip).length > 0;
  return { ids: part ? [clip.id] : [...(clip.groupId ? withPartners(seq, [clip.id]) : ownShot(project, seq, clip))], apart: part };
}

/** What duplicate_clips is given for these. Of shots that share the frame only those are copied that are among them. */
export const toCopy = (project: Project, seq: Sequence, ids: readonly string[]): { clipIds: string[]; alone?: true } =>
  (alongside(seq, ids).length ? { clipIds: [...withOwn(project, seq, ids)], alone: true } : { clipIds: [...ids] });

/** One clip of every shot, for whatever takes its sound along by itself. */
export function oneOfEach(project: Project, clips: readonly Clip[]): Clip[] {
  const seq = project.sequences[project.activeSequenceId]!;
  const done = new Set<string>();
  return clips.filter((clip) => {
    if (done.has(clip.id)) return false;
    for (const id of ownShot(project, seq, clip)) done.add(id);
    return true;
  });
}

// ---------------------------------------------------------------------------------------------------------------------
// Pictures in one frame

const frames = new WeakMap<Sequence, Map<string, Clip[]>>();

/** For every picture that is linked to others and there at the same moment: all of them, from the lowest up. */
export function sharing(seq: Sequence): Map<string, Clip[]> {
  const known = frames.get(seq);
  if (known) return known;
  const found = new Map(linkedPictures(seq).flatMap((places) => places.map(({ clip }) => [clip.id, places.map((p) => p.clip)] as const)));
  frames.set(seq, found);
  return found;
}

/** The pictures that go along when these are moved or cut, though nobody has selected them. */
export function alongside(seq: Sequence, ids: readonly string[]): string[] {
  const [shared, named] = [sharing(seq), new Set(ids)];
  return shared.size ? ids.flatMap((id) => (shared.get(id) ?? []).flatMap((c) => (named.has(c.id) ? [] : [c.id]))) : [];
}

/** These clips with everything that belongs to them. Of shots that share the frame only those of which something is among these. */
export function withOwn(project: Project, seq: Sequence, ids: readonly string[]): Set<string> {
  const [all, named] = [withPartners(seq, ids), new Set(ids)];
  for (const id of [...all]) {
    const { clip } = findClip(seq, id)!;
    if (!named.has(id) && clip.linkId && !clip.groupId && ![...ownShot(project, seq, clip)].some((own) => named.has(own))) all.delete(id);
  }
  return all;
}
