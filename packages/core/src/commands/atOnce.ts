/** What several cameras filmed at the same moment, in one frame. The sound, and the place of everything on the timeline, stay as they are. */
import { seatCaptions } from '../captionSeat';
import { makeClip } from '../defaults';
import { GLIMPSE } from '../glimpses';
import { labelsAmong, seatLabels } from '../labels';
import { aimOf, changedSplit, exchange, fillFrame, MOST_AT_ONCE, pictureSize, seenWith, splitOf, splitsIn, type Aim, type SplitLook } from '../splitScreen';
import { partOf } from '../pieces';
import { clipEnd, insertClip, isFree, removeClip, untie, allClips, type ClipLocation } from '../timeline';
import { alongside, knownMatch } from '../together';
import type { Area, Asset, Clip, Track } from '../types';
import { clone } from '../util';
import { cutLinked, keepSound, onPicture, ownEffects, usualColors } from './cameraClips';
import { CommandError, type CommandContext } from './define';
import { frameOthers } from './framing';
import { joinUp } from './join';
import { holdWords } from './seam';
import { goingWith, shareFrame, type Row, type Shared } from './shareFrame';

/** The shots that are seen at one time, from the first part of the frame to the last. One that has the frame for itself is alone. */
export type Frame = ClipLocation[];

/** The frames in which these clips are, in time. */
export function framesOf(ctx: CommandContext, clipIds: readonly string[]): Frame[] {
  const { project, seq } = ctx;
  const frames = new Map<string, Frame>();
  for (const id of clipIds) {
    const place = ctx.clip(id);
    const parts = splitOf(project, seq, id)?.parts ?? seenWith(seq, place.clip);
    const frame = parts.length > 1 ? parts : [place];
    frames.set(frame.map((at) => at.clip.id).sort().join(), frame);
  }
  return [...frames.values()].sort((a, b) => a[0]!.clip.start - b[0]!.clip.start);
}

const lowest = ({ seq }: CommandContext, frame: Frame): ClipLocation => {
  const row = (at: ClipLocation): number => seq.tracks.findIndex((t) => t.id === at.track.id);
  return frame.reduce((a, b) => (row(b) < row(a) ? b : a));
};

/** The one of the shots in a frame that was filmed together with a camera. */
export const filmedWith = ({ project }: CommandContext, frame: Frame, camera: Asset): ClipLocation | undefined =>
  frame.find(({ clip }) => clip.kind === 'video' && clip.assetId && knownMatch(project, clip.assetId, camera.id));

/** What of a clip lies between two frames. What a cut would leave of it for less than a moment would only flash up, so it goes along. */
export function within(ctx: CommandContext, clip: Clip, start: number, end: number): [number, number] {
  const brief = ctx.frames(GLIMPSE);
  return [start - clip.start < brief ? clip.start : start, clipEnd(clip) - end < brief ? clipEnd(clip) : end];
}

/** When a camera ran during a frame: its first frame, and the one after its last. Null when it did not, or only for a moment that would flash up. */
export function ranDuring(ctx: CommandContext, frame: Frame, camera: Asset, start = 0, end = Infinity): [number, number] | null {
  const at = filmedWith(ctx, frame, camera);
  const there = at && alongside(at.clip, at.clip, knownMatch(ctx.project, at.clip.assetId!, camera.id)!, camera.duration, ctx.fps);
  if (!there) return null;
  const [begins, ends] = within(ctx, at.clip, start, end);
  const [from, to] = [Math.max(begins, there.start), Math.min(ends, clipEnd(there))];
  return to - from < Math.max(1, Math.min(ctx.frames(GLIMPSE), ends - begins)) ? null : [from, to];
}

/** The part of a frame between two of its frames, cut off from what comes before and after with everything that is linked to it. */
export function cutOut(ctx: CommandContext, frame: Frame, [from, to]: readonly [number, number]): Frame {
  // Those that nobody has named lie on tracks of their own.
  for (const { track } of frame) ctx.assertEditable(track);
  const at = lowest(ctx, frame);
  if (to < clipEnd(at.clip)) cutLinked(ctx, at, to);
  if (from <= at.clip.start) return frame;
  const right = cutLinked(ctx, at, from);
  // Whatever lay beside it was cut there too, and goes on with the new link.
  const rest = seenWith(ctx.seq, right);
  return frame.map((old) => rest.find((one) => one.track.id === old.track.id) ?? (old === at ? ctx.clip(right.id) : old));
}

interface Piece {
  clip: Clip;
  frame: Frame;
}

/** The pieces that can be on one track, the lowest frames first: of two that are there at the same time, one lies over the other with everything beside it. */
function oneByOne(ctx: CommandContext, pieces: readonly Piece[]): Piece[][] {
  const row = ({ frame }: Piece): number => { const { id } = lowest(ctx, frame).track; return ctx.seq.tracks.findIndex((t) => t.id === id); };
  const rows: Piece[][] = [];
  for (const piece of [...pieces].sort((a, b) => row(a) - row(b) || a.clip.start - b.clip.start)) {
    const free = rows.find((those) => those.every(({ clip }) => clipEnd(clip) <= piece.clip.start || clip.start >= clipEnd(piece.clip)));
    if (free) free.push(piece);
    else rows.push([piece]);
  }
  return rows;
}

/** A track for pictures that lie right over others and below whatever covers those. */
function laneOver(ctx: CommandContext, clips: readonly Piece[]): Track {
  const { tracks } = ctx.seq;
  const rows = clips.map(({ clip, frame }) => {
    const own = new Set(frame.map((at) => at.clip.id));
    const from = tracks.indexOf(lowest(ctx, frame).track) + 1;
    const cover = tracks.slice(from).findIndex((t) => t.kind === 'video' && t.clips.some((c) => !own.has(c.id) && c.start < clipEnd(clip) && clipEnd(c) > clip.start));
    return { from, to: cover < 0 ? tracks.length : from + cover };
  });
  const [from, to] = [Math.max(...rows.map((r) => r.from)), Math.min(...rows.map((r) => r.to))];
  const free = tracks.slice(from, Math.max(from, to)).find((t) => t.kind === 'video' && (t.role === 'broll' || !t.role) && ctx.canEdit(t) && clips.every(({ clip }) => isFree(t, clip.start, clipEnd(clip))));
  if (free) return free;
  const track = ctx.newTrack('video', { role: 'broll' });
  tracks.splice(from, 0, track);
  return track;
}

/** What a camera filmed during a shot, silent, in the colours that it has on this timeline. */
function filmed(ctx: CommandContext, camera: Asset, beside: Clip, usual: ReturnType<typeof usualColors>): Clip | null {
  const color = usual(camera.id);
  const like = ctx.seq.tracks.flatMap((t) => (t.kind === 'video' ? t.clips.filter((c) => c.assetId === camera.id) : []))
    .sort((a, b) => Math.abs(a.start - beside.start) - Math.abs(b.start - beside.start))[0];
  const plain = makeClip('video', { id: ctx.clipId(), name: camera.name, assetId: camera.id, start: beside.start, duration: 1, origin: ctx.actor, ...(color && { color }) });
  if (like) {
    Object.assign(plain, clone({ effects: like.effects, key: like.key }));
    Object.assign(plain.transform, { flipX: like.transform.flipX, flipY: like.transform.flipY });
    ownEffects(ctx, plain);
  }
  const clip = alongside(beside, plain, knownMatch(ctx.project, beside.assetId!, camera.id)!, camera.duration, ctx.fps);
  if (!clip) return null;
  clip.audio.muted = true;
  return onPicture(clip, camera);
}

const camerasIn = (frame: Frame): Set<string | undefined> => new Set(frame.map((at) => at.clip.assetId));

/** What clips showed in their parts of a frame before. */
type Parts = Map<string, NonNullable<Row['was']>>;

/** Lets two shots change places, with what they showed in their parts. */
function changePlaces(ctx: CommandContext, one: Clip, two: Clip, was: Parts): void {
  const [mine, theirs] = [was.get(one.id), was.get(two.id)];
  exchange(one, two);
  ctx.exchanged.add(one.id).add(two.id);
  for (const [{ id }, now] of [[one, theirs], [two, mine]] as const) {
    if (now) was.set(id, now);
    else was.delete(id);
  }
}

/** Lets every track show the same camera from one frame to the next, so that nothing is cut where nobody wanted a cut. */
function sameRows(ctx: CommandContext, frames: readonly Frame[], was: Parts): void {
  frames.slice(1).forEach((frame, i) => {
    const [before, cameras] = [frames[i]!, camerasIn(frame)];
    if (clipEnd(before[0]!.clip) !== frame[0]!.clip.start || cameras.size !== frame.length || cameras.size !== before.length || [...camerasIn(before)].some((id) => !cameras.has(id))) return;
    for (const { clip: led, track } of before) {
      const [here, other] = [frame.findIndex((at) => at.track.id === track.id), frame.findIndex((at) => at.clip.assetId === led.assetId)];
      if (here < 0 || here === other) continue;
      const [one, two] = [frame[here]!, frame[other]!];
      changePlaces(ctx, one.clip, two.clip, was);
      // The order of the parts is that of the cameras, whichever clip shows them.
      [frame[here], frame[other]] = [two, one];
    }
  });
}

/** Takes cameras out of a frame. What is heard of them stays, and so does the lowest place, which the story goes along. */
function leaveOut(ctx: CommandContext, frame: Frame, cameras: ReadonlySet<string>, was: Parts): void {
  const [stay, go] = [frame.filter(({ clip }) => !cameras.has(clip.assetId ?? '')), frame.filter(({ clip }) => cameras.has(clip.assetId ?? ''))];
  if (!stay.length || !go.length) return;
  if (stay.length === 1) return void frame.splice(0, frame.length, ctx.clip(showOnly(ctx, frame, stay[0]!).id));
  for (const { clip } of go) keepHeard(ctx, clip);
  const base = lowest(ctx, frame);
  if (go.includes(base)) {
    const heir = lowest(ctx, stay);
    changePlaces(ctx, base.clip, heir.clip, was);
    [stay[stay.indexOf(heir)], go[go.indexOf(base)]] = [base, heir];
  }
  for (const { clip } of go) removeClip(ctx.clip(clip.id).track, clip.id);
  frame.splice(0, frame.length, ...stay);
}

const WHOLE: Area = { x: 0, y: 0, width: 1, height: 1 };

/** The look that shared frames with so many shots have near a place, so that all of them look alike. */
function lookNear({ project, seq }: CommandContext, at: number, count: number): { look: SplitLook; count: number } | null {
  const near = splitsIn(project, seq).filter((s) => s.look).sort((a, b) => Math.abs(a.parts[0]!.clip.start - at) - Math.abs(b.parts[0]!.clip.start - at));
  const like = near.find((s) => s.parts.length === count);
  return like ? { look: like.look!, count } : null;
}

interface Wishes {
  /** Ids of the cameras in the order of the parts. */
  order?: readonly string[];
  wanted?: Partial<SplitLook>;
  /** What to show of a camera, where somebody has said so. */
  spots?: ReadonlyMap<string, Aim>;
  /** Ids of cameras that are not to be seen in these frames any more. */
  without?: ReadonlySet<string>;
  /** Decides who is heard. Without it, whatever was heard is heard. */
  hear?: ((clips: readonly Clip[]) => void) | undefined;
}

export interface Beside {
  /** The clips that show these cameras now, the new ones among them. */
  shown: string[];
  /** Those that show the middle of their picture, because nobody has looked for faces in it yet. */
  middle: string[];
  /** The names of cameras that did not run, each with the shots during which that was. */
  missing: Map<string, Set<string>>;
  splits: Shared[];
  /** Everything that is seen in these frames now. */
  seen: string[];
}

/**
 * Lets cameras be seen beside whatever is shown in these frames. Those that are there keep their place in the order, unless `order` says which camera is
 * the first and which the last. Where nothing was taken out between two frames that show the same, they become one.
 */
export function showBeside(ctx: CommandContext, frames: readonly Frame[], cameras: readonly Asset[], { order, wanted = {}, spots, without, hear }: Wishes = {}): Beside {
  const { project, seq } = ctx;
  const canvas = { width: seq.width, height: seq.height };
  const settle = holdWords(project, seq);
  const missing: Beside['missing'] = new Map();
  const had = frames.map((frame) => (frame.length > 1 ? splitOf(project, seq, frame[0]!.clip.id) : null));
  const all: Frame[] = frames.map((frame) => [...frame]);
  const was: Parts = new Map(had.flatMap((split) => (split?.parts ?? []).map(({ clip }, i) => {
    const size = pictureSize(project, clip)!;
    return [clip.id, { aim: aimOf(clip, size, canvas), area: partOf(clip, size, canvas), small: split!.look?.layout === 'corner' && split!.look.shape === 'own' && i > 0 }] as const;
  })));
  if (without) for (const frame of all) leaveOut(ctx, frame, without, was);
  const usual = usualColors(seq);
  for (const camera of cameras) {
    const pieces = all.flatMap((frame) => {
      if (frame.some(({ clip }) => clip.assetId === camera.id)) return [];
      if (frame.length >= MOST_AT_ONCE) throw new CommandError(`${frame.length} shots share the frame at ${ctx.at(frame[0]!.clip.start)} already.`, 'More would be too small to look at. Take one of them out first.');
      const at = filmedWith(ctx, frame, camera);
      const clip = at && ranDuring(ctx, frame, camera) ? filmed(ctx, camera, at.clip, usual) : null;
      if (clip) return [{ clip, frame }];
      missing.set(camera.name, (missing.get(camera.name) ?? new Set()).add(frame[0]!.clip.name));
      return [];
    });
    for (const row of oneByOne(ctx, pieces)) {
      const track = laneOver(ctx, row);
      for (const { clip, frame } of row) {
        clip.linkId = lowest(ctx, frame).clip.linkId ??= ctx.newId('lnk');
        insertClip(track, clip);
        frame.push(ctx.clip(clip.id));
      }
    }
  }
  if (order) for (const frame of all) frame.sort((a, b) => order.indexOf(a.clip.assetId!) - order.indexOf(b.clip.assetId!));
  sameRows(ctx, all, was);

  // What goes on from one frame to the next stays where it is in its part, as the frame that somebody has arranged shows it, or the longest.
  const aims = new Map<string, Aim>();
  const run = new Map<number, number>();
  all.forEach((frame, i) => run.set(i, i && clipEnd(all[i - 1]![0]!.clip) === frame[0]!.clip.start ? run.get(i - 1)! : i));
  const splits: Shared[] = [];
  const places = all.map((_, i) => i).filter((i) => all[i]!.length > 1).sort((a, b) => run.get(a)! - run.get(b)! || Number(!!had[b]) - Number(!!had[a]) || all[b]![0]!.clip.duration - all[a]![0]!.clip.duration);
  for (const i of places) {
    const [frame, split] = [all[i]!, had[i]];
    const rows = frame.map(({ clip }): Row => {
      const own = was.get(clip.id);
      const aim = spots?.get(clip.assetId ?? '') ?? own?.aim ?? aims.get(`${run.get(i)} ${clip.assetId}`);
      return { pieces: [clip.id], ...(aim && { was: { ...(own ?? { area: WHOLE, small: false }), aim } }) };
    });
    const like = split?.look ? { look: split.look, count: split.parts.length } : lookNear(ctx, frame[0]!.clip.start, frame.length);
    const done = shareFrame(ctx, seq, rows, (count) => changedSplit(like?.look ?? null, like?.count ?? count, count, canvas, wanted));
    splits.push(...done);
    for (const { shots } of done) for (const { clip } of shots) if (!aims.has(`${run.get(i)} ${clip.assetId}`)) aims.set(`${run.get(i)} ${clip.assetId}`, aimOf(clip, pictureSize(project, clip)!, canvas));
  }

  hear?.(splits.flatMap((s) => s.shots.map((shot) => shot.clip)));
  const clips = () => splits.flatMap((s) => s.shots.map((shot) => shot.clip)).filter((clip) => seq.tracks.some((t) => t.clips.some((c) => c.id === clip.id)));
  joinUp(ctx, seq, new Set(clips().flatMap((clip) => [clip.id, ...goingWith(ctx, seq, clip).map((s) => s.clip.id)])), true);
  const left = [...clips(), ...all.flatMap((frame, i) => (frame.length === 1 && frames[i]!.length > 1 ? [frame[0]!.clip] : []))];
  settle();
  const names = labelsAmong(project, seq, ctx.transcripts, seq.tracks.flatMap((t) => (t.kind === 'video' && ctx.canEdit(t) ? t.clips.filter((c) => c.text && left.some((l) => l.start <= c.start + c.duration / 2 && clipEnd(l) > c.start + c.duration / 2)) : [])));
  seatLabels(project, seq, names);
  seatCaptions(project, seq);
  const wanting = new Set(cameras.map((c) => c.id));
  const seen = left.filter((clip) => clip.kind === 'video' && clip.assetId);
  return { shown: left.filter((c) => wanting.has(c.assetId ?? '')).map((c) => c.id), middle: frameOthers(ctx, seen, new Set()).map((c) => c.id), missing, splits: splits.filter((s) => s.shots.every((shot) => left.includes(shot.clip))), seen: left.map((c) => c.id) };
}

/** Where the sound of a picture is heard, it goes on a track of its own, so that the picture can go. */
const keepHeard = (ctx: CommandContext, clip: Clip): void => {
  if (!clip.audio.muted && ctx.project.assets[clip.assetId ?? '']?.hasAudio) keepSound(ctx, clip);
};

/** Lets one of the shots in a frame fill it, at the place of the lowest one, and takes the others out. What is heard of them stays. Gives the clip that is left. */
export function showOnly(ctx: CommandContext, frame: Frame, one: ClipLocation): Clip {
  const { seq, project } = ctx;
  const base = lowest(ctx, frame);
  for (const { clip } of frame) keepHeard(ctx, clip);
  if (one !== base) {
    exchange(base.clip, one.clip);
    ctx.exchanged.add(base.clip.id);
  }
  const others = frame.filter((at) => at !== base);
  for (const { clip } of others) removeClip(ctx.clip(clip.id).track, clip.id);
  untie(allClips(seq).map((at) => at.clip), [base.clip.linkId]);
  fillFrame(base.clip, pictureSize(project, base.clip)!, { width: seq.width, height: seq.height });
  return base.clip;
}

export const listed = (names: readonly string[]): string => (names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names.at(-1)}` : (names[0] ?? ''));

/** Says where a camera cannot be seen, because it was off then. */
export const sayMissing = (ctx: CommandContext, missing: Beside['missing']): void => {
  for (const [name, shots] of missing) ctx.note(`"${name}" did not run during ${listed([...shots].map((shot) => `"${shot}"`))}, so that part stayed.`);
};

/** What somebody has to do where a new picture shows its middle. For people the page looks for faces by itself, and frames the shot when it is done. */
export const lookFor = (ctx: CommandContext, middle: readonly string[]): void => {
  if (middle.length && ctx.actor === 'ai') ctx.note(`Nobody has looked yet for faces in what these show now, so they show the middle of the picture: ${middle.join(', ')}. analyze_media with "people" looks for them, auto_reframe then moves the picture to them.`);
};
