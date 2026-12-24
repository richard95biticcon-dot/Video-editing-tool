/** Clips that go between others: the place they leave closes, and where they come in room is made for them. */
import { mainTrack } from '../closed';
import { allClips, clipEnd, closeGap, insertClip, linkBefore, openGap, removeClip, splitClip, withPartners } from '../timeline';
import type { Clip, Track } from '../types';
import { laneLike } from './cameraClips';
import { CommandError, type CommandContext } from './define';
import { goesOn } from './room';

export interface Move {
  from: Track;
  dest: Track;
  /** A copy of the clip, at its old place. */
  clip: Clip;
}

/** So many frames say nothing on their own, in the picture or in the sound. */
const SCRAP = 2;

const isIn = (plan: readonly Move[], { id }: Clip): boolean => plan.some((m) => m.clip.id === id);
const crosses = (clip: Clip, frame: number): boolean => clip.start < frame && clipEnd(clip) > frame;
const together = (a: Clip, b: Clip): boolean => a.start < clipEnd(b) && clipEnd(a) > b.start;
const first = (moves: readonly Move[]): Move => moves.reduce((lead, m) => (m.clip.start < lead.clip.start ? m : lead));

/** The story, when something in it moves, comes in or leaves. */
const storyOf = (ctx: CommandContext, plan: readonly Move[]): Track | undefined => (ctx.following(plan.flatMap((m) => [m.from, m.dest]), 'all') === 'along' ? mainTrack(ctx.seq) : undefined);

/** Those that others make room for. A sound can begin and end at other moments than its picture, and a title lies somewhere over it: they go along afterwards. */
function leading(plan: readonly Move[], story: Track | undefined): readonly Move[] {
  if (story) return plan.filter((m) => m.from.id === story.id || m.dest.id === story.id);
  const pictures = plan.filter((m) => m.from.kind === 'video');
  return pictures.length ? pictures : plan;
}

/**
 * The frame at which they come in, counted while everything is where it was. A cut right beside it is what was meant, and where the sound begins first
 * also one between the two.
 */
function landing(plan: readonly Move[], own: readonly Move[], by: number): number {
  const { clip: { start }, dest } = first(own);
  const at = Math.max(0, start + by);
  const early = start - Math.min(...plan.map((m) => m.clip.start));
  const cuts = [0, ...dest.clips.flatMap((c) => (isIn(plan, c) ? [] : [c.start, clipEnd(c)]))].filter((cut) => cut <= at + SCRAP && cut >= at - Math.max(early, SCRAP));
  return cuts.length ? cuts.reduce((best, cut) => (Math.abs(cut - at) < Math.abs(best - at) ? cut : best)) : at;
}

export interface Cut {
  at: number;
  clipIds: string[];
}

/**
 * What has to be cut in two before clips can go into the middle of another one: that one, and all footage that is seen and heard there with it. A title,
 * the music and what somebody says over the pictures go on. Null when they go to a cut.
 */
export function cutFirst(ctx: CommandContext, plan: readonly Move[], by: number): Cut | null {
  const { seq } = ctx;
  const story = storyOf(ctx, plan);
  const own = leading(plan, story);
  const at = landing(plan, own, by);
  const under = first(own).dest.clips.find((c) => crosses(c, at) && !isIn(plan, c));
  if (!under) return null;
  const partners = withPartners(seq, [under.id], false);
  const isLong = (clip: Clip) => at - clip.start > SCRAP && clipEnd(clip) - at > SCRAP;
  const seenWith = (sound: Clip) => allClips(seq).some(({ clip }) => clip.kind !== 'audio' && clip.linkId === sound.linkId && together(clip, sound));
  const footage = (track: Track, clip: Clip) => (track.kind === 'video' ? track.role !== 'captions' && goesOn(ctx, track, clip, 1) === null : !!clip.linkId && clip.loop === undefined && track.role !== 'music' && seenWith(clip));
  return { at, clipIds: ctx.editableTracks().flatMap((track) => track.clips.filter((c) => isLong(c) && !isIn(plan, c) && (partners.has(c.id) || (!!story && footage(track, c)))).map((c) => c.id)) };
}

/** Cuts these at a frame. A sound that is heard before or after its picture as well stays tied to it only where the two are together. */
export function cutThere(ctx: CommandContext, { at, clipIds }: Cut): void {
  const halves = clipIds.map((id) => {
    const { clip, track } = ctx.clip(id);
    return { link: clip.linkId, parts: [clip, splitClip(track, clip, at, ctx.fps, ctx.clipId)!] };
  });
  const pictures = allClips(ctx.seq).filter(({ clip }) => clip.kind !== 'audio' && clip.linkId);
  for (const { link, parts } of halves) {
    for (const part of link && parts[0]!.kind === 'audio' ? parts : []) {
      const picture = pictures.find(({ clip }) => linkBefore(clip, ctx.clipId) === link && together(clip, part));
      if (picture) part.linkId = picture.clip.linkId!;
      else delete part.linkId;
    }
  }
}

/** `by`: frames, counted while everything is where it was. */
export function moveIn(ctx: CommandContext, plan: readonly Move[], by: number): void {
  const { seq } = ctx;
  const story = storyOf(ctx, plan);
  const own = leading(plan, story);
  const { clip: { start: from }, dest: home } = first(own);
  let start = landing(plan, own, by);
  const rows = story ? [] : [...new Set(own.flatMap((m) => [m.from, m.dest]))];
  const was = new Map(rows.flatMap((t) => t.clips.map((c) => [c.id, c.start])));
  ctx.along.add(seq.id);
  for (const m of own) removeClip(m.from, m.clip.id);
  for (const m of [...own].sort((a, b) => b.clip.start - a.clip.start)) {
    // On a track of its own everything belongs to a moment, and stays there when one of them goes into the story.
    if (m.from.id !== m.dest.id && m.from.role !== 'main') continue;
    closeGap([m.from], clipEnd(m.clip), m.clip.duration);
    if (m.from.id === home.id && m.clip.start < start) start -= Math.min(m.clip.duration, start - m.clip.start);
  }
  openGap([...new Set(own.map((m) => m.dest))], start, Math.max(...own.map((m) => clipEnd(m.clip))) - from, ctx.fps, ctx.clipId);
  for (const { dest, clip } of own) {
    clip.start += start - from;
    insertClip(dest, clip);
  }
  for (const track of rows) for (const clip of track.clips) if (was.has(clip.id) && was.get(clip.id) !== clip.start && !isIn(plan, clip)) holdsNobody(ctx, track, clip);
  if (story && !own.some((m) => m.dest.id === story.id)) for (const m of plan) if (m.from.kind === 'audio') leaveStory(ctx, m.from, m.clip, start - from, own.map((o) => o.clip));
}

/** What is seen or heard together with a picture on another track cannot make room for something: only one of the two would. */
function holdsNobody(ctx: CommandContext, track: Track, clip: Clip): void {
  const picture = clip.linkId && ctx.seq.tracks.some((t) => t.id !== track.id && t.kind === 'video' && t.clips.some((c) => c.linkId === clip.linkId));
  if (picture) throw new CommandError(`"${clip.name}" on "${track.name}" belongs to a picture on another track, so it cannot make room there.`, ctx.actor === 'ai' ? 'Use mode "place" with another track.' : 'Put it on another track.');
}

/**
 * The sound of a shot that lies over the story from now on would be in the way of what is said there. It goes to a track where nothing is heard at that
 * time, once everything behind the shot has moved up.
 */
function leaveStory(ctx: CommandContext, home: Track, clip: Clip, by: number, gone: readonly Clip[]): void {
  const start = Math.max(0, clip.start + by);
  /** Where a sound is then. It goes by what it is mostly heard under. */
  const then = (c: Clip): number => c.start - gone.reduce((sum, shot) => sum + (clipEnd(shot) - by <= c.start + c.duration / 2 ? shot.duration : 0), 0);
  const isFree = (track: Track) => track.clips.every((c) => c.id === clip.id || then(c) + c.duration <= start || then(c) >= start + clip.duration);
  if (isFree(home)) return;
  const track = laneLike(ctx, ctx.seq, home, isFree);
  removeClip(home, clip.id);
  insertClip(track, { ...clip, start });
}
