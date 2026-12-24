/** A new sound for what clips play: a voice cleaned or changed into another one, or a recording split into voice, music and effects. */
import { allClips, findClip, heardWith, soundsOf, sourceSpan, type Asset, type Clip, type Project, type Sequence } from '@cutroom/core';
import { getProject, run, runTogether, timelineWith, type RunOptions } from '../state/project';
import { giveVersion } from '../takes/clip';

/** Where the voice of a clip is heard: in the clip itself, or in the sound beside its picture. */
export function voiceClip(project: Pick<Project, 'assets' | 'together'>, seq: Sequence, clip: Clip): Clip {
  if (clip.kind === 'audio') return clip;
  const sounds = clip.audio.muted ? heardWith(project, seq, clip) : [];
  return (sounds.find(({ track }) => track.role === 'voice') ?? sounds[0])?.clip ?? clip;
}

/** Seconds of a file. */
export interface Stretch {
  from: number;
  to: number;
}
export const stretchOf = (clips: readonly Clip[], fps: number): Stretch => ({ from: Math.min(...clips.map((c) => c.sourceIn)), to: Math.max(...clips.map((c) => c.sourceIn + sourceSpan(c, fps))) });

const plays = (clip: Clip, assetId: string): boolean => clip.assetId === assetId && clip.enabled && (clip.kind === 'audio' || clip.kind === 'video');
/** Every clip that shows a film. */
export const filmsOf = (seq: Sequence, assetId: string): Clip[] => allClips(seq).flatMap(({ clip }) => (clip.kind === 'video' && clip.assetId === assetId ? [clip] : []));
/** Every clip in which a file is heard. A picture whose sound was taken off it is muted, and that sound is here in its place. */
export const clipsHeardWith = (seq: Sequence, assetId: string): Clip[] => allClips(seq).flatMap(({ clip }) => (plays(clip, assetId) && !clip.audio.muted ? [clip] : []));
/** Every clip of a recording, wherever its sound lies by now and whatever became of that. Pictures stand for the sounds that belong to them. */
export function clipsOf(seq: Sequence, assets: Project['assets'], assetId: string): Clip[] {
  const own = allClips(seq).flatMap(({ clip }) => (plays(clip, assetId) ? [clip] : []));
  const films = own.filter((c) => c.kind === 'video' && (!c.audio.muted || soundsOf(seq, assets, c).length > 0));
  const linked = new Set(films.map((c) => c.linkId));
  return [...films, ...own.filter((c) => c.kind === 'audio' && !c.audio.muted && !(c.linkId && linked.has(c.linkId)))];
}

/**
 * What something new is for: one clip, or whatever plays this stretch of the recording on a timeline once it is there. More cuts may have been made
 * until then, and another timeline opened.
 */
export type For = { clipId: string } | (Stretch & { fps: number; on: string });
export const timelineFor = (where: For): Sequence | undefined => ('clipId' in where ? timelineWith(where.clipId) : getProject().sequences[where.on]);

const EDGE = 0.05;
export const clipsFor = (where: For, find: (seq: Sequence) => Clip[]): string[] => ('clipId' in where ? [where.clipId] : find(getProject().sequences[where.on]!).flatMap((clip) => {
  const { from, to } = stretchOf([clip], where.fps);
  return from >= where.from - EDGE && to <= where.to + EDGE ? [clip.id] : [];
}));

export interface Given {
  /** The clips it went to. */
  clipIds: string[];
  /** Whether one of them plays it. Otherwise somebody chose another take in the meantime. */
  shown: boolean;
}

/**
 * Lets clips be heard with a voice that was made from the one heard in them before. The sound of a video goes onto a track of its own first, so that the
 * picture keeps its original. Null when they are gone or have another sound by now.
 */
export function giveSound(where: For, before: string, made: string, title: string, how: RunOptions = {}): Given | null {
  const given: Given = { clipIds: [], shown: false };
  const on = timelineFor(where)?.id;
  if (!on) return null;
  const give = (options: RunOptions) => {
    for (const id of clipsFor(where, (seq) => clipsHeardWith(seq, before))) {
      const project = getProject();
      const seq = project.sequences[on]!;
      const clip = findClip(seq, id)?.clip;
      const heard = clip && voiceClip(project, seq, clip);
      const own = heard?.kind === 'audio' ? heard.id : heard?.assetId === before && run('detach_audio', { clipId: id }, { ...options, on })?.output.clipId;
      const done = own && giveVersion(own, before, made, options);
      if (!own || !done) continue;
      given.clipIds.push(own);
      given.shown ||= done === 'shown';
    }
  };
  if (how.group) give(how);
  else if (!runTogether(title, give)) return null;
  return given.clipIds.length ? given : null;
}

/** Puts the parts of a recording under its clips and says on which tracks they are. Null when these show something else by now. */
export function giveParts(where: For, before: string, parts: readonly Asset[], how: RunOptions = {}): { clipIds: string[]; tracks: string[] } | null {
  const assetIds = parts.map((p) => p.id);
  const laid = { clipIds: [] as string[], tracks: new Set<string>() };
  const on = timelineFor(where)?.id;
  if (!on) return null;
  const lay = (options: RunOptions) => {
    for (const clipId of clipsFor(where, (seq) => clipsOf(seq, getProject().assets, before))) {
      if (findClip(getProject().sequences[on]!, clipId)?.clip.assetId !== before) continue;
      const done = run('lay_parts', { clipId, assetIds }, { ...options, on })?.output;
      laid.clipIds.push(...(done?.clipIds ?? []));
      done?.parts.forEach((p) => laid.tracks.add(p.track));
    }
  };
  if (how.group) lay(how);
  else if (!runTogether('Split voice, music and effects', lay)) return null;
  return laid.clipIds.length ? { clipIds: laid.clipIds, tracks: [...laid.tracks] } : null;
}
