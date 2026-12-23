/** For edits that build one thing from several clips lying on each other. */
import { clipEnd, isFree } from '../timeline';
import { editCommands } from './edit';
import { graphicsCommands } from './graphics';
import { lookCommands } from './look';
import type { CommandContext } from './define';

/** One edit out of a list of them, with its own input and result. */
export const named = <T extends { name: string }, N extends T['name']>(from: readonly T[], name: N) => from.find((c) => c.name === name) as Extract<T, { name: N }>;

export const addClip = named(editCommands, 'add_clip');
export const linkClips = named(editCommands, 'link_clips');
export const setClip = named(lookCommands, 'set_clip');
export const setMotion = named(lookCommands, 'set_motion');
export const setKeyframes = named(lookCommands, 'set_keyframes');
export const addSolid = named(graphicsCommands, 'add_solid');
export const addShape = named(graphicsCommands, 'add_shape');
export const addText = named(graphicsCommands, 'add_text');

/**
 * Gives a track to one piece after the other, each above the one before and all of them above what is on the picture
 * in these seconds already. Captions stay on top.
 */
export function pile(ctx: CommandContext, from: number, to: number): (at: number, duration: number) => string {
  const { tracks } = ctx.seq;
  const [first, last] = [ctx.frames(from), ctx.frames(to)];
  let row = tracks.findLastIndex((t) => t.kind === 'video' && t.role !== 'captions' && t.clips.some((c) => c.start < last && clipEnd(c) > first));
  return (at, duration) => {
    const start = ctx.frames(at);
    const end = start + Math.max(1, ctx.frames(duration));
    const free = tracks.findIndex((t, i) => i > row && t.kind === 'video' && t.role === 'overlay' && ctx.canEdit(t) && isFree(t, start, end));
    row = free >= 0 ? free : 1 + Math.max(row, tracks.findLastIndex((t) => t.kind === 'video' && t.role !== 'captions'));
    if (free < 0) tracks.splice(row, 0, ctx.newTrack('video', { role: 'overlay' }));
    return tracks[row]!.id;
  };
}
