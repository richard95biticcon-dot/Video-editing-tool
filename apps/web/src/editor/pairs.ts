/** A shot and the sound that was taken off it are two clips on the timeline, and one thing to whoever selects them. */
import { allClips, originOf, soundsOf, withPartners, type Clip, type Project } from '@cutroom/core';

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
  const beside = (clip: Clip): Clip[] =>
    clip.kind === 'video' && clip.audio.muted && clip.linkId ? (linked.get(clip.linkId) ?? []).filter((c) => recording(c) === recording(clip) && (!apart || place.has(c.id))) : [];
  const sounds = new Map(chosen.map((clip) => [clip, beside(clip)]));
  const theirs = new Set([...sounds.values()].flat());
  const clips = chosen.filter((clip) => !theirs.has(clip));
  return { clips, heard: clips.map((clip) => (sounds.get(clip)!.length ? sounds.get(clip)! : hasSound(project, clip) ? [clip] : [])) };
}

/** What a click on a clip selects: it and what it is linked to. But whoever cut the sound of a shot into parts means one of them. */
export function pickedWith(project: Project, clip: Clip): { ids: string[]; apart: boolean } {
  const seq = project.sequences[project.activeSequenceId]!;
  const part = clip.kind === 'audio' && !clip.groupId && soundsOf(seq, project.assets, clip).length > 0;
  return { ids: part ? [clip.id] : [...withPartners(seq, [clip.id])], apart: part };
}
