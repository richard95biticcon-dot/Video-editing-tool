/** The opposite of a cut: clips that go on where the one before them ends become one again, together with what is linked to them. */
import { z } from 'zod';
import { seenWith } from '../splitScreen';
import { canBeOne, clipEnd, goesOnWith, joinClips, withPartners, type ClipLocation } from '../timeline';
import type { Clip, Sequence, Track } from '../types';
import { command, CommandError, type CommandContext } from './define';

/** How a clip looks, sounds and moves, apart from where it begins and ends. Two halves of one that was cut are the same. */
function settings(clip: Clip, from = 0): string {
  const order = new Map(clip.effects.map((e, i) => [e.id, String(i)]));
  const keys = Object.entries(clip.keyframes).map(([path, list]) => [path.replace(/^effects\.([^.]+)/, (_, id: string) => `effects.${order.get(id)}`), list.map(({ t, v, ease }) => [t + from, v, ease])]);
  const { fadeIn: _in, fadeOut: _out, ...audio } = clip.audio;
  return JSON.stringify([
    clip.fit, clip.transform, clip.crop, clip.opacity, clip.blend, clip.radius, clip.stroke, clip.shadow, clip.mask, clip.inside, clip.surface, clip.key, clip.backdrop, clip.color, clip.steady,
    clip.effects.map(({ id: _id, ...effect }) => effect), keys.sort(([a], [b]) => (a! < b! ? -1 : 1)), clip.motionLoop && [clip.motionLoop.id, clip.motionLoop.strength], audio,
  ]);
}

/** Whether somebody has switched one of them off, or silenced it. That is what a cut is often made for. */
const oneIsOff = (a: Clip, b: Clip): boolean => a.enabled !== b.enabled || a.audio.muted !== b.audio.muted;

const next = ({ track, clip }: ClipLocation): ClipLocation | undefined => {
  const index = track.clips.indexOf(clip) + 1;
  return track.clips[index] && { clip: track.clips[index], track, index };
};

/** The pictures that share a frame and those that follow, side by side. Null where one of them does not go on, because the others would lose it then. */
function picturesAcross(seq: Sequence, left: ClipLocation, right: ClipLocation): [ClipLocation, ClipLocation][] | null {
  const [before, after] = [left, right].map((at) => ((all) => (all.length > 1 ? all : [at]))(seenWith(seq, at.clip))) as [ClipLocation[], ClipLocation[]];
  const pairs = before.flatMap((at): [ClipLocation, ClipLocation][] => {
    const on = next(at);
    return on && after.some((other) => other.clip.id === on.clip.id) ? [[at, on]] : [];
  });
  return pairs.length === before.length && pairs.length === after.length ? pairs : null;
}

export interface Joined {
  /** Cuts that are gone, a picture and its sound counted once. */
  cuts: number;
  /** The clips that are left of those that were joined. */
  clipIds: string[];
  /** Names of clips of which the second half looked or sounded different, and does not any more. */
  changed: string[];
}

/** Joins those of these clips that can be one. With `alike` only where nobody has changed one of the halves since. A sound goes together only where its picture does. */
export function joinUp(ctx: CommandContext, seq: Sequence, ids: ReadonlySet<string>, alike = false): Joined {
  const [kept, changed] = [new Set<string>(), new Set<string>()];
  const cuts = new Set<number>();
  const fits = ([a, b]: [ClipLocation, ClipLocation]): boolean =>
    ids.has(a.clip.id) && ids.has(b.clip.id) && canBeOne(a.clip, b.clip, seq.fps) && !oneIsOff(a.clip, b.clip) && (!alike || settings(a.clip) === settings(b.clip, a.clip.duration));
  const join = ([a, b]: [ClipLocation, ClipLocation]): void => {
    if (settings(a.clip) !== settings(b.clip, a.clip.duration)) changed.add(a.clip.name);
    cuts.add(b.clip.start);
    // Whatever else belongs to the second one belongs to both now.
    const [link, old] = [a.clip.linkId ?? b.clip.linkId, b.clip.linkId];
    joinClips(a.track, a.clip, b.clip, seq.fps);
    if (link) a.clip.linkId = link;
    if (old && old !== link) for (const { clips } of seq.tracks) for (const c of clips) if (c.linkId === old) c.linkId = link!;
    kept.add(a.clip.id);
  };
  const pictured = (link: string | undefined): boolean => !!link && seq.tracks.some((t) => t.kind === 'video' && t.clips.some((c) => c.linkId === link));
  const along = (kind: Track['kind'], across: (left: ClipLocation, right: ClipLocation) => [ClipLocation, ClipLocation][] | null): void => {
    for (const track of seq.tracks.filter((t) => t.kind === kind && t.role !== 'captions' && ctx.canEdit(t))) {
      for (let i = 1; i < track.clips.length;) {
        const pairs = across({ track, clip: track.clips[i - 1]!, index: i - 1 }, { track, clip: track.clips[i]!, index: i });
        if (pairs?.every(fits)) pairs.forEach(join);
        else i++;
      }
    }
  };
  along('video', (left, right) => (goesOnWith(left.clip, right.clip, seq.fps) ? picturesAcross(seq, left, right) : null));
  along('audio', (left, right) => (left.clip.linkId === right.clip.linkId || (!pictured(left.clip.linkId) && !pictured(right.clip.linkId)) ? [[left, right]] : null));
  return { cuts: cuts.size, clipIds: [...kept].filter((id) => seq.tracks.some((t) => t.clips.some((c) => c.id === id))), changed: [...changed] };
}

export const joinCommands = [
  command({
    name: 'join_clips', title: 'Join clips', group: 'edit',
    description: 'Makes one clip again of clips that follow each other on a track where nothing is missing between them, as after a split: the opposite of split_clip. Linked sound is joined with its picture. The look, sound and animation of the first one go on in all of it.',
    input: z.object({ clipIds: z.array(z.string()).min(2).max(2000) }),
    run(ctx, { clipIds }) {
      const chosen = clipIds.map((id) => ctx.clip(id));
      const { cuts, clipIds: left, changed } = joinUp(ctx, ctx.seq, withPartners(ctx.seq, clipIds, false));
      if (!cuts) {
        const pairs = chosen.flatMap(({ clip, track }) => chosen.flatMap((other) => (other.track.id === track.id && clipEnd(clip) === other.clip.start ? [[clip, other.clip] as const] : [])));
        const why = !pairs.length ? 'They do not follow each other on one track.'
          : pairs.some(([a, b]) => canBeOne(a, b, ctx.fps) && oneIsOff(a, b)) ? 'One of them is switched off or silent, and the other is not.'
            : pairs.some(([a, b]) => goesOnWith(a, b, ctx.fps)) ? 'They play at different speeds, or belong to pictures that change there.' : 'Something was cut out between them, or they show different things.';
        throw new CommandError('These clips cannot be one.', `${why} Clips can be joined where one goes on with what the one before ended with, as after a split.`);
      }
      if (changed.length) ctx.note(`All of ${changed.length > 1 ? 'them look and sound' : `"${changed[0]}" looks and sounds`} like ${changed.length > 1 ? 'their' : 'its'} first part now.`);
      return { joined: cuts, clipIds: left };
    },
  }),
];
