/**
 * Reading and changing one property of the selected clips, whatever it belongs to. An animated property gets a keyframe
 * at the playhead, a path that follows something moves as a whole or from the playhead on, and a fixed one simply changes.
 * The inspector, the handles on the picture and the scopes all go through here.
 */
import { animatable, defaultClipAudio, exactFps, findClip, goesAlong, isFollowed, sampleKeyframes, type Clip, type CommandInput, type EaseName, type Sequence } from '@cutroom/core';
import { useMemo } from 'react';
import { endLive, getSequence, liveEdit, runEdits, useProjectStore, useSequence, type Edit } from '../state/project';
import { currentFrame, useTransport } from '../state/transport';
import { meant, type Meant } from './pairs';
import { useCorrections } from './preview/mark';

type Value = number | string | boolean | null;

const nest = (keys: string[], value: unknown): Record<string, unknown> => ({ [keys[0]!]: keys.length > 1 ? nest(keys.slice(1), value) : value });

/** Turns a property path into the command that sets it. */
export function setProperty(clipIds: string[], path: string, value: Value): Edit {
  const [head, ...rest] = path.split('.') as [string, ...string[]];
  switch (head) {
    case 'transform':
      return { name: 'set_clip', input: { clipIds, ...nest(rest, value) } as CommandInput<'set_clip'> };
    case 'color':
      return { name: 'set_color', input: { clipIds, ...nest(rest, value) } as CommandInput<'set_color'> };
    case 'audio':
      return { name: 'set_audio', input: { clipIds, ...nest(rest, value) } as CommandInput<'set_audio'> };
    case 'text':
      return { name: 'set_text', input: { clipIds, ...nest(rest, value) } as CommandInput<'set_text'> };
    case 'shape':
      if (rest[0] === 'route') return { name: 'set_route', input: { clipIds, ...nest(rest.slice(1), value) } as CommandInput<'set_route'> };
      return { name: 'set_shape', input: { clipIds, ...nest(rest, value) } as CommandInput<'set_shape'> };
    case 'card':
      return { name: 'set_card', input: { clipIds, ...nest(rest, value) } as CommandInput<'set_card'> };
    case 'effects':
      return { name: 'set_effect', input: { clipId: clipIds[0]!, effectId: rest[0]!, params: { [rest[1]!]: value } } as CommandInput<'set_effect'> };
    default:
      return { name: 'set_clip', input: { clipIds, ...nest([head, ...rest], value) } as CommandInput<'set_clip'> };
  }
}

/** Frame inside the clip where a change should be keyed: the playhead, held to the clip's own range. */
export const localFrame = (clip: Clip, at = currentFrame()): number => Math.min(clip.duration - 1, Math.max(0, at - clip.start));

/** The edits for one new value, minding which of the clips are animated. */
export function propertyEdits(clipIds: string[], path: string, value: Value, seq: Sequence = getSequence()): Edit[] {
  const fps = exactFps(seq.fps);
  const slipped = useCorrections.getState().onwards ? { onwards: true } : {};
  const fixed: string[] = [];
  const edits: Edit[] = [];
  for (const id of clipIds) {
    const clip = findClip(seq, id)?.clip;
    if (!clip) continue;
    if (typeof value === 'number' && clip.keyframes[path]?.length) {
      const t = localFrame(clip);
      const here = clip.keyframes[path].find((k) => k.t === t);
      edits.push(isFollowed(clip.keyframes[path])
        ? { name: 'shift_path', input: { clipId: id, path, t: t / fps, v: value, ...slipped } }
        : { name: 'set_keyframes', input: { clipId: id, path, mode: 'merge', keys: [{ t: t / fps, v: value, ease: here?.ease ?? 'inOut' }] } });
    } else if (typeof value === 'number' && slipped.onwards && goesAlong(clip, path)) {
      edits.push({ name: 'shift_path', input: { clipId: id, path, t: localFrame(clip) / fps, v: value, ...slipped } });
    } else fixed.push(id);
  }
  if (fixed.length) edits.push(setProperty(fixed, path, value));
  return edits;
}

const NEW_AUDIO: Record<string, unknown> = { ...defaultClipAudio() };

/** Like readProperty in core, but for choices and colours too. */
export function readAny(clip: Clip, path: string): Value | undefined {
  if (path.startsWith('effects.')) {
    const [, id, key] = path.split('.');
    return clip.effects.find((e) => e.id === id)?.params[key!];
  }
  let node: unknown = clip;
  for (const key of path.split('.')) {
    if (node === null || typeof node !== 'object') return undefined;
    node = (node as Record<string, unknown>)[key];
  }
  // A clip made before a setting of the sound existed has it as a new clip does.
  if (node === undefined && path.startsWith('audio.')) node = NEW_AUDIO[path.slice(6)];
  return node as Value | undefined;
}

/** What a property is right now, with animation applied. */
export function valueNow(clip: Clip, path: string, at = currentFrame()): Value | undefined {
  const base = readAny(clip, path);
  const keys = clip.keyframes[path];
  return keys?.length && typeof base === 'number' ? sampleKeyframes(keys, localFrame(clip, at), base) : base;
}

export interface Property<T extends Value = number> {
  /** Null when the selected clips disagree. */
  value: T | null;
  /** Live change: many in a row make one undo step. */
  set: (value: T) => void;
  /** Ends that undo step. */
  done: () => void;
  canAnimate: boolean;
  animated: boolean;
  /** A keyframe sits exactly at the playhead. */
  keyHere: boolean;
  toggleKey: () => void;
  /** Frames on the timeline. */
  previousKey: number | null;
  nextKey: number | null;
  clear: () => void;
}

/** One property of the given clips, kept current while the playhead moves over its animation. */
export function useProperty<T extends Value = number>(clips: Clip[], path: string): Property<T> {
  const animated = clips.some((c) => c.keyframes[path]?.length);
  // Only animated properties need to follow the playhead; everything else would re-render for nothing.
  const frame = useTransport((s) => (animated ? s.frame : 0));
  const fps = useSequence((s) => exactFps(s.fps));
  return useMemo(() => {
    const first = clips[0];
    const values = clips.map((c) => valueNow(c, path, frame) as T | undefined);
    const same = values.every((v) => v === values[0]);
    const ids = clips.map((c) => c.id);
    const key = `${path} ${ids.join()}`;
    const canAnimate = !!first && clips.length === 1 && !!animatable(first, path);
    const keys = first?.keyframes[path] ?? [];
    const at = first ? localFrame(first, frame) : 0;
    const here = animated && !!first && frame >= first.start ? keys.find((k) => k.t === at) : undefined;
    const before = keys.findLast((k) => k.t < at);
    const after = keys.find((k) => k.t > at);
    return {
      value: same ? (values[0] ?? null) : null,
      set: (value: T) => liveEdit(key, propertyEdits(ids, path, value)),
      done: endLive,
      canAnimate,
      animated,
      keyHere: !!here,
      previousKey: before && first ? first.start + before.t : null,
      nextKey: after && first ? first.start + after.t : null,
      toggleKey: () => {
        if (!first) return;
        const t = localFrame(first);
        const current = first.keyframes[path] ?? [];
        if (current.some((k) => k.t === t)) runEdits('Remove keyframe', [{ name: 'remove_keyframes', input: { clipId: first.id, path, at: t / fps } }]);
        else runEdits('Add keyframe', [{ name: 'set_keyframes', input: { clipId: first.id, path, mode: 'merge', keys: [{ t: t / fps, v: Number(valueNow(first, path)), ease: 'inOut' as EaseName }] } }]);
      },
      clear: () => {
        if (first) runEdits('Remove animation', [{ name: 'remove_keyframes', input: { clipId: first.id, path, hold: localFrame(first) / fps } }]);
      },
    } satisfies Property<T>;
  }, [clips, path, frame, fps, animated]);
}

const NOTHING: Meant = { clips: [], heard: [] };
/** The selected clips, and what is heard of each. It only changes when one of them does. */
export function useMeant(): Meant {
  const project = useProjectStore((s) => s.project);
  const selection = useProjectStore((s) => s.selection);
  const apart = useProjectStore((s) => s.apart);
  const [seq, assets] = [project?.sequences[project.activeSequenceId], project?.assets];
  return useMemo(() => (project && selection.length ? meant(project, selection, apart) : NOTHING), [seq, assets, selection, apart]);
}

export const useSelectedClips = (): Clip[] => useMeant().clips;
