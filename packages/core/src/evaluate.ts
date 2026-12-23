/**
 * Works out what is on screen at a frame. Pure, so the preview, the exporter, thumbnails and the AI's "look at the
 * edit" tool cannot disagree about anything except resolution.
 */
import { cardPictures } from './cards/table';
import { ease, sampleKeyframes } from './ease';
import { trackAbove } from './inside';
import { motionState, type MotionState } from './motion';
import { floorFrame, framesToSeconds } from './time';
import { clipAt, clipEnd, sequenceDuration, sourceTimeAt, transitionWindows, type TransitionWindow } from './timeline';
import type { Clip, Project, Sequence, Track, Transition } from './types';

export interface Layer {
  clip: Clip;
  track: Track;
  /** 0-based inside the clip; outside 0..duration-1 while a transition borrows handle frames. */
  frame: number;
  /** Seconds since the clip's first frame, for effects that evolve over time. */
  time: number;
  /** Seconds in the source, for video and nested sequences. */
  sourceTime: number;
  motion: MotionState;
  /** What this one is seen through, because its clip says so. It is not in the scene by itself. */
  within?: SceneItem;
}

export type SceneItem =
  | { type: 'layer'; layer: Layer }
  | { type: 'transition'; from: Layer | null; to: Layer | null; transition: Transition; /** Eased, 0..1. */ progress: number };

export interface Scene {
  width: number;
  height: number;
  fps: number;
  frame: number;
  background: string;
  /** Bottom to top. */
  items: SceneItem[];
}

function setIn(target: Record<string, unknown>, path: string[], value: number): void {
  let node = target;
  for (let i = 0; i < path.length - 1; i++) {
    const key = path[i]!;
    const child = node[key];
    if (child === null || typeof child !== 'object') return;
    const copy = (Array.isArray(child) ? [...child] : { ...child }) as Record<string, unknown>;
    node[key] = copy;
    node = copy;
  }
  node[path[path.length - 1]!] = value;
}

function getIn(target: unknown, path: string[]): unknown {
  let node = target;
  for (const key of path) {
    if (node === null || typeof node !== 'object') return undefined;
    node = (node as Record<string, unknown>)[key];
  }
  return node;
}

/** Applies keyframes, returning a clip whose numbers are the values at this frame. The input is never modified. */
export function clipAtFrame(clip: Clip, frame: number): Clip {
  const paths = Object.keys(clip.keyframes);
  if (!paths.length) return clip;
  const out = { ...clip } as Clip;
  for (const path of paths) {
    const keys = clip.keyframes[path];
    if (!keys?.length) continue;
    if (path.startsWith('effects.')) {
      const [, id, param] = path.split('.');
      out.effects = out.effects.map((e) => (e.id === id && param ? { ...e, params: { ...e.params, [param]: sampleKeyframes(keys, frame, Number(e.params[param]) || 0) } } : e));
      continue;
    }
    const parts = path.split('.');
    const base = getIn(clip, parts);
    if (typeof base !== 'number') continue;
    setIn(out as unknown as Record<string, unknown>, parts, sampleKeyframes(keys, frame, base));
  }
  return out;
}

/** A clip as it is in the middle of its time. */
export const halfway = (clip: Clip): Clip => clipAtFrame(clip, Math.floor(clip.duration / 2));

export function makeLayer(clip: Clip, track: Track, timelineFrame: number, fps: number): Layer {
  const frame = timelineFrame - clip.start;
  const inside = Math.min(clip.duration - 1, Math.max(0, frame));
  const { into, length } = clip.front ?? { into: 0, length: clip.duration };
  return {
    clip: clipAtFrame(clip, frame),
    track,
    frame,
    time: framesToSeconds(frame + into, fps),
    sourceTime: sourceTimeAt(clip, frame, fps),
    motion: motionState(clip.front ? { ...clip, duration: length } : clip, inside + into, fps),
  };
}

// Transition windows only change when a track changes, and immer gives every changed track a new identity.
const windowCache = new WeakMap<Track, TransitionWindow[]>();
function windowsFor(track: Track): TransitionWindow[] {
  let windows = windowCache.get(track);
  if (!windows) windowCache.set(track, (windows = transitionWindows(track)));
  return windows;
}

/** Tracks whose picture is shown, honouring hide and solo. */
export function visibleTracks(seq: Sequence): Track[] {
  const video = seq.tracks.filter((t) => t.kind === 'video' && !t.hidden);
  return video.some((t) => t.solo) ? video.filter((t) => t.solo) : video;
}

const layersOf = (item: SceneItem): Layer[] => (item.type === 'layer' ? [item.layer] : [item.from, item.to]).filter((l) => l !== null);

/** Takes layers out of the scene that something on the track right below them is seen through, and hangs them onto that. */
function lookThrough(seq: Sequence, items: SceneItem[]): void {
  for (let i = items.length - 2; i >= 0; i--) {
    const seen = layersOf(items[i]!).filter((l) => l.clip.inside);
    const above = items[i + 1]!;
    if (!seen.length || trackAbove(seq, seen[0]!.track)?.id !== layersOf(above)[0]?.track.id) continue;
    for (const layer of seen) layer.within = above;
    items.splice(i + 1, 1);
  }
}

export function evaluateScene(seq: Sequence, frame: number): Scene {
  const items: SceneItem[] = [];
  for (const track of visibleTracks(seq)) {
    const window = windowsFor(track).find((w) => frame >= w.start && frame < w.end);
    if (window && window.from?.enabled !== false && window.to?.enabled !== false) {
      const raw = (frame - window.start + 1) / (window.end - window.start + 1);
      items.push({
        type: 'transition',
        from: window.from && makeLayer(window.from, track, frame, seq.fps),
        to: window.to && makeLayer(window.to, track, frame, seq.fps),
        transition: window.transition,
        progress: Math.min(1, Math.max(0, ease(window.transition.ease, raw))),
      });
      continue;
    }
    const clip = clipAt(track, frame);
    if (clip?.enabled) items.push({ type: 'layer', layer: makeLayer(clip, track, frame, seq.fps) });
  }
  lookThrough(seq, items);
  return { width: seq.width, height: seq.height, fps: seq.fps, frame, background: seq.background, items };
}

export interface MediaNeed {
  assetId: string;
  clipId: string;
  /** Seconds in the source. */
  time: number;
  kind: 'video' | 'image';
}

/** Every picture a frame needs, including inside nested sequences. The renderer waits for these before it draws. */
export function mediaNeeds(project: Project, seq: Sequence, frame: number, depth = 0): MediaNeed[] {
  if (depth > 8) return [];
  const needs: MediaNeed[] = [];
  const all = (item: SceneItem): Layer[] => layersOf(item).flatMap((l) => (l.within ? [l, ...all(l.within)] : [l]));
  for (const item of evaluateScene(seq, frame).items) {
    for (const layer of all(item)) {
      const { clip } = layer;
      if ((clip.kind === 'video' || clip.kind === 'image') && clip.assetId) {
        needs.push({ assetId: clip.assetId, clipId: clip.id, time: layer.sourceTime, kind: clip.kind });
      } else if (clip.card) {
        for (const assetId of cardPictures(clip.card)) if (project.assets[assetId]) needs.push({ assetId, clipId: clip.id, time: 0, kind: 'image' });
      } else if (clip.kind === 'sequence' && clip.sequenceId) {
        const nested = project.sequences[clip.sequenceId];
        if (nested) needs.push(...mediaNeeds(project, nested, nestedFrame(layer, nested), depth + 1));
      }
    }
  }
  return needs;
}

export function nestedFrame(layer: Pick<Layer, 'sourceTime'>, nested: Sequence): number {
  const frame = Math.max(0, floorFrame(layer.sourceTime, nested.fps));
  return nested.scene ? Math.min(frame, Math.max(0, sequenceDuration(nested) - 1)) : frame;
}

/** Clips whose picture will be needed soon, so decoders can be warmed before the cut arrives. */
export function upcomingClips(seq: Sequence, frame: number, ahead: number): Clip[] {
  return visibleTracks(seq).flatMap((t) => t.clips.filter((c) => c.enabled && c.start > frame && c.start <= frame + ahead && clipEnd(c) > frame));
}
