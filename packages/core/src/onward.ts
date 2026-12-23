/**
 * A new shot that goes on from the last picture of another one: up to the first picture of the next, for as long as it is wanted, or only for the
 * pictures that a transition lacks.
 */
import { clipAtFrame } from './evaluate';
import { motionState } from './motion';
import type { Mend } from './repair';
import { exactFps, secondsToFrames } from './time';
import { clipEnd, findClip, handles, transitionWindows, type TransitionWindow } from './timeline';
import type { Clip, Project, Sequence, Track } from './types';
import { same } from './unlike';
import { sameShape } from './versions';

/**
 * Where it gets its place from. "room": what comes later moves along. "cover": it lies over what is there. "blend": it takes over for the last pictures
 * before a transition, which then has moving ones to blend from.
 */
export type Way = 'room' | 'cover' | 'blend';

export interface Wish {
  way: Way;
  /** How long it is seen. With "blend" the transition says so. */
  seconds?: number | undefined;
  /** Whether it ends with the first picture of the next clip. That one has to touch this one. */
  arrives?: boolean | undefined;
}

/** What has to be filmed and where it goes. All of it in seconds but the two pictures. */
export interface Onward extends Pick<Mend, 'at' | 'duration' | 'seconds' | 'lead'> {
  /** Frames of the timeline, because they belong to two clips: the picture it goes on from, and the one it arrives at. Null when it may end as it likes. */
  first: number;
  last: number | null;
}

/** The clip that begins right where another one ends. */
export function touching(track: Track, clip: Clip): Clip | undefined {
  const next = track.clips[track.clips.findIndex((c) => c.id === clip.id) + 1];
  return next?.start === clipEnd(clip) ? next : undefined;
}

export const blendAfter = (track: Track, clip: Clip): TransitionWindow | undefined => transitionWindows(track).find((w) => w.from?.id === clip.id && w.to);

/** Over the end of one clip and the start of the next, half and half where both are long enough. At least one picture of each stays, and a transition there is covered. */
function across(clip: Clip, next: Clip, length: number, window: TransitionWindow | undefined): [start: number, end: number] {
  const cut = next.start;
  const most = { before: clip.duration - 1, after: next.duration - 1 };
  const before = Math.min(most.before, Math.max(window ? cut - window.start : 0, length >> 1, length - most.after));
  const after = Math.min(most.after, Math.max(window ? window.end - cut : 0, length - before));
  return [cut - before, cut + after];
}

/** The last pictures of a clip that a transition to the next one begins with. It cannot last longer than the clip it blends from. */
function blended(clip: Clip, { transition, start, end }: TransitionWindow): [start: number, end: number] {
  const length = transition.align === 'center' ? Math.ceil((end - start) / 2) : end - start;
  return [clipEnd(clip) - Math.min(length, clip.duration - 1), clipEnd(clip)];
}

/** Null when there is no place for it: nothing to arrive at, no transition to film for, or no picture left to go on from. */
export function onwardFrom(seq: Sequence, clipId: string, { way, seconds = 0, arrives = false }: Wish): Onward | null {
  const { clip, track } = findClip(seq, clipId) ?? {};
  if (!clip || !track) return null;
  const cut = clipEnd(clip);
  const next = touching(track, clip);
  const window = next && blendAfter(track, clip);
  // For so long a transition still needs pictures of what stands before it.
  const behind = !arrives && way !== 'cover' && window ? window.end - cut : 0;
  if ((arrives && !next) || (way === 'blend' && !behind)) return null;
  const length = Math.max(1, secondsToFrames(seconds, seq.fps));
  const [start, end] = way === 'blend' ? blended(clip, window!) : way === 'cover' && arrives ? across(clip, next!, length, window) : [cut, cut + length];
  if (end <= start) return null;
  const rate = exactFps(seq.fps);
  return { at: start / rate, duration: (end - start) / rate, first: start - 1, last: !arrives ? null : way === 'room' ? cut : end, seconds: (end - start + 1 + (arrives ? 1 : behind)) / rate, lead: 1 / rate };
}

/** For how many frames of a transition the clip before it and the one after it stand still, because their files have nothing more to show there. */
export function heldIn({ from, to, start, end }: TransitionWindow, { assets }: Pick<Project, 'assets'>, fps: number): { before: number; after: number } {
  if (!from || !to) return { before: 0, after: 0 };
  const room = (clip: Clip) => handles(clip, assets[clip.assetId ?? ''], fps);
  return { before: Math.max(0, end - to.start - room(from).tail), after: Math.max(0, to.start - start - room(to).head) };
}

// ---------------------------------------------------------------------------------------------------------------------
// What it looks like

/** A clip as it looks at one of its frames, with nothing moving any more. */
export function stillOf(clip: Clip, frame: number): Clip {
  const { motionIn: _in, motionOut: _out, motionLoop, ...look } = clipAtFrame(clip, frame);
  const { x, y, scale, rotation, opacity } = motionState({ duration: clip.duration, ...(motionLoop ? { motionLoop } : {}) }, frame);
  const { transform: t } = look;
  return { ...look, keyframes: {}, opacity: look.opacity * opacity, transform: { ...t, x: t.x + x, y: t.y + y, scale: t.scale * scale, rotation: t.rotation + rotation } };
}

/** Everything that can be set on new footage just as it is set on the old. */
const LOOK = ['fit', 'transform', 'crop', 'opacity', 'blend', 'radius', 'stroke', 'shadow', 'mask', 'inside', 'surface', 'key', 'backdrop', 'color'] as const satisfies (keyof Clip)[];

const alike = (a: Clip, b: Clip): boolean => LOOK.every((field) => same(a[field], b[field])) && same(a.effects.map((e) => ({ ...e, id: '' })), b.effects.map((e) => ({ ...e, id: '' })));

/**
 * The look a new shot can take over from the clip it goes on from. Its two pictures then come out of the files as they are, and what was set on the
 * clip is set on the shot as well. Null when the picture it arrives at looks different, or a file is shown in a way that cannot be taken over. The
 * pictures are then taken the way they are seen, and the shot fills the frame.
 */
export function lookToKeep({ assets }: Pick<Project, 'assets'>, seq: Sequence, clipId: string, { first, last }: Pick<Onward, 'first' | 'last'>): Clip | null {
  const { clip, track } = findClip(seq, clipId) ?? {};
  const next = clip && track && last !== null ? touching(track, clip) : undefined;
  if (!clip || (last !== null && !next)) return null;
  const pictureOf = ({ assetId, kind, steady }: Clip) => {
    const asset = (kind === 'video' || kind === 'image') && !steady?.enabled ? assets[assetId ?? ''] : undefined;
    return asset?.width && asset.height && !asset.hasAlpha ? asset : undefined;
  };
  const [from, to] = [pictureOf(clip), next && pictureOf(next)];
  // How far a pan has come depends on how much of the picture lies outside the frame, so it cannot be set on another one.
  if ([clip, ...(next ? [next] : [])].some((c) => motionState(c, 0).pan)) return null;
  const look = stillOf(clip, first - clip.start);
  if (!from || (next && !(to && sameShape(from, to) && alike(look, stillOf(next, last! - next.start))))) return null;
  return look;
}
