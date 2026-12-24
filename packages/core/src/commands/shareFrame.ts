/** Lets shots share the frame: cut to the time in which they are there together, linked, and each in its part of it. */
import { linkedTo, soundsOf } from '../alternates';
import { comeAndGo, exchange, fillFrame, firstAim, layOutSplit, MOST_AT_ONCE, pictureSize, roomForSmall, shapeOf, splitAreas, standsAlone, type Aim, type SplitLook } from '../splitScreen';
import { allClips, clipEnd, findClip, insertClip, isFree, splitClip, untie, withPartners, type ClipLocation } from '../timeline';
import { heardWith } from '../together';
import type { Area, Clip, Sequence, Track } from '../types';
import { CommandError, type CommandContext } from './define';

/** One shot: the clips that show pieces of it, and what it showed in its part when it shared the frame already. */
export interface Row {
  pieces: string[];
  was?: { aim: Aim; area: Area; small: boolean };
}

/** Shots that share the frame in one stretch of time, by their parts. */
export interface Shared {
  look: SplitLook;
  shots: { clip: Clip; row: Row }[];
}

const isDuring = (shot: Clip) => ({ clip }: ClipLocation): boolean => clip.start < clipEnd(shot) && clipEnd(clip) > shot.start;

/** What is heard with a shot. What a recorder took down beside it only counts where the shot is, because others that share the frame may have gone from there. */
export const heardThere = ({ project }: CommandContext, seq: Sequence, shot: Clip): ClipLocation[] => {
  const own = soundsOf(seq, project.assets, shot);
  return own.length ? own : heardWith(project, seq, shot).filter(isDuring(shot));
};

/** All the sounds that go where a shot goes: its own, and what else is linked to it and heard while it is there, such as a microphone beside the camera. */
export const goingWith = (ctx: CommandContext, seq: Sequence, shot: Clip): ClipLocation[] => {
  const own = heardThere(ctx, seq, shot);
  return [...own, ...linkedTo(seq, shot).filter((at) => at.clip.kind === 'audio' && isDuring(shot)(at) && !own.some((o) => o.clip.id === at.clip.id))];
};

/** Ties a clip to nothing but these sounds. */
export function byItself(seq: Sequence, clip: Clip, sounds: readonly ClipLocation[], newId: CommandContext['newId']): void {
  const { linkId } = clip;
  if (!linkId) return;
  const own = [clip, ...sounds.map((s) => s.clip)];
  if (!allClips(seq).some(({ clip: c }) => c.linkId === linkId && !own.some((o) => o.id === c.id))) return;
  const link = own.length > 1 ? newId('lnk') : undefined;
  for (const one of own) {
    if (link) one.linkId = link;
    else delete one.linkId;
  }
  untie(allClips(seq).map((c) => c.clip), [linkId]);
}

/** Cuts shots where another one of them begins or ends, so that in every stretch the same ones are there from its first frame to its last. */
function cutApart(ctx: CommandContext, seq: Sequence, rows: readonly Row[]): void {
  const rowOf = new Map(rows.flatMap((row) => row.pieces.map((id) => [id, row] as const)));
  const clips = (): Clip[] => [...rowOf.keys()].map((id) => findClip(seq, id)!.clip);
  const edges = new Set(clips().flatMap((c) => [c.start, clipEnd(c)]));
  for (const edge of [...edges].sort((a, b) => a - b)) {
    const across = clips().filter((c) => c.start < edge && clipEnd(c) > edge).map((c) => c.id);
    const linked = withPartners(seq, across, false);
    for (const track of across.length ? seq.tracks.filter((t) => ctx.canEdit(t)) : []) {
      for (const clip of track.clips.filter((c) => linked.has(c.id))) {
        const right = splitClip(track, clip, edge, seq.fps, ctx.clipId);
        const row = right && rowOf.get(clip.id);
        if (!row) continue;
        row.pieces.push(right.id);
        rowOf.set(right.id, row);
      }
    }
  }
}

/**
 * Lets shots share the frame in every stretch in which several of them are there. One that shared it before and is alone now fills it again. The first
 * row has the first part. Without a look they stay where they lie.
 */
export function shareFrame(ctx: CommandContext, seq: Sequence, rows: readonly Row[], lookFor: (count: number) => SplitLook | null): Shared[] {
  const { project } = ctx;
  const canvas = { width: seq.width, height: seq.height };
  cutApart(ctx, seq, rows);
  const stretches = new Map<string, { at: ClipLocation; row: Row }[]>();
  for (const row of rows) {
    for (const id of row.pieces) {
      const at = findClip(seq, id)!;
      const key = `${at.clip.start} ${at.clip.duration}`;
      stretches.set(key, [...(stretches.get(key) ?? []), { at, row }]);
    }
  }
  const crowded = [...stretches.values()].find((group) => group.length > MOST_AT_ONCE);
  if (crowded) throw new CommandError(`${crowded.length} shots are there at once at ${ctx.at(crowded[0]!.at.clip.start)}, and more than ${MOST_AT_ONCE} are too small to look at.`, 'Take fewer of them.');
  const done: Shared[] = [];
  const links = new Set<string>();
  for (const group of [...stretches.values()].sort((a, b) => a[0]!.at.clip.start - b[0]!.at.clip.start)) {
    const sizes = group.map(({ at }) => pictureSize(project, at.clip)!);
    if (group.length === 1) {
      const [{ at: { clip }, row }] = group as [(typeof group)[number]];
      if (row.was && !standsAlone(clip, sizes[0]!, canvas)) fillFrame(clip, sizes[0]!, canvas, row.was.aim);
      byItself(seq, clip, goingWith(ctx, seq, clip), ctx.newId);
      continue;
    }
    // What is there at another time moves and is cut by itself.
    const link = group.map(({ at }) => at.clip.linkId).find((id) => id && !links.has(id)) ?? ctx.newId('lnk');
    links.add(link);
    const sounds = group.flatMap(({ at }) => goingWith(ctx, seq, at.clip).map((s) => s.clip));
    for (const clip of [...group.map(({ at }) => at.clip), ...sounds]) clip.linkId = link;

    const look = lookFor(group.length);
    if (!look) continue;
    const row = ({ at }: { at: ClipLocation }): number => seq.tracks.findIndex((t) => t.id === at.track.id);
    const lowest = group.reduce((a, b) => (row(b) < row(a) ? b : a));
    // The large one lies below the small ones. It comes down to that place, and whatever lies over that place stays over it.
    if (look.layout === 'corner' && lowest !== group[0]) {
      const [large, ids] = [group[0]!, [group[0]!.at.clip.id, lowest.at.clip.id]];
      exchange(large.at.clip, lowest.at.clip);
      ctx.exchanged.add(lowest.at.clip.id);
      [large.at, lowest.at] = [lowest.at, large.at];
      for (const { pieces } of [large.row, lowest.row]) pieces.forEach((id, i) => ids.includes(id) && (pieces[i] = ids.find((other) => other !== id)!));
    }
    const shapes = group.map(({ row: { was } }, i) => (was?.small ? shapeOf(was.area, canvas) : sizes[i]!.width / sizes[i]!.height));
    const areas = splitAreas(look, group.length, canvas, { shapes, room: roomForSmall(project, seq), now: group.map(({ row: { was } }) => (was?.small ? was.area : undefined)) });
    const shots = group.map(({ at: { clip }, row: { was } }, i) => ({ clip, size: sizes[i]!, aim: was?.aim ?? firstAim(project, seq, clip, sizes[i]!, areas[i]!) }));
    layOutSplit(look, shots, areas, canvas, look.layout === 'corner' ? shots[0]!.clip : lowest.at.clip);
    comeAndGo(seq, group.map((g) => g.at), look.layout === 'corner' ? group[0]!.at : lowest.at);
    done.push({ look, shots: group.map(({ at: { clip }, row: shown }) => ({ clip, row: shown })) });
  }
  return done;
}

/** Directly in front of a track and of what else is there at that time, under titles. */
export function putAbove(ctx: CommandContext, below: Track, clip: Clip): void {
  const { tracks } = ctx.seq;
  const [row, end] = [tracks.indexOf(below) + 1, clipEnd(clip)];
  const free = tracks.slice(row).find((t) => t.kind === 'video' && (t.role === 'broll' || !t.role) && ctx.canEdit(t) && isFree(t, clip.start, end));
  if (!free) tracks.splice(row, 0, ctx.newTrack('video', { role: 'broll' }));
  insertClip(free ?? tracks[row]!, clip);
}
