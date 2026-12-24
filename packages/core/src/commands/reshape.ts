/** Fits what was laid out for one shape of frame into another: the same part of a shot stays in the middle, and texts stay in the clear. */
import { holdOnPicture, holdTogether } from '../asOne';
import { holdBehind } from '../behind';
import { cardSize, refitCard, stickerOf } from '../cards';
import { clearSpot, COVERS_MORE, standsBadly, takenByAll } from '../clearPlace';
import { ACROSS, refitMark } from '../drawn';
import { clipSource, facesKnown } from '../faces';
import { scenesOf, type Scene } from '../floor';
import { labelsAmong, seatLabels } from '../labels';
import { fitSize } from '../layout';
import { goWithIt, wayOfWhatMoves } from '../moving';
import { coverOverflow } from '../reframe';
import { captionWish, clearHeight, putCaptions, seatCaptions, wishIn } from '../captionSeat';
import { areaFor, captionHeight, keepSafe } from '../safe';
import { captionsOf } from '../seams';
import type { Asset, Clip, Project, Sequence } from '../types';
import { sameShape } from '../versions';
import type { CommandContext } from './define';
import { follow } from './framing';
import { textHeight } from './graphics';
import { refitScene } from './readyScenes';
import { onLines, refitParts, standsAsPut } from './seam';
import { placeSound } from './soundPicture';
import { holdSeats } from './stage';

type Frame = Pick<Sequence, 'width' | 'height'>;

const AXES = ['x', 'y'] as const;

/** Who is to be seen in a recording, decided for all of its clips on a track together. */
function scenesOn(seq: Sequence): (clip: Clip, asset: Asset) => Scene[] {
  const known = new Map<string, Scene[]>();
  return (clip, asset) => {
    const track = seq.tracks.find((t) => t.clips.some((c) => c.id === clip.id))!;
    const key = `${track.id} ${asset.id}`;
    if (!known.has(key)) known.set(key, scenesOf(track.clips.filter((c) => c.kind === 'video' && c.assetId === asset.id), asset, seq.fps));
    return known.get(key)!;
  };
}

/** Strips beside a picture that are thinner than this look like a mistake, as parts of the frame: beside one shown whole, and beside one that somebody enlarged, which is cut off already. */
const STRIPS = { whole: 0.035, enlarged: 0.08 };

/**
 * A picture that goes from one side of the frame to the other without filling it, on a blurred copy of itself for example. One that somebody enlarged is
 * as large as before, but no larger than it takes to fill the frame, and thin strips are filled in any case.
 */
function refill({ transform, keyframes, crop }: Clip, asset: Asset, seq: Sequence, was: Frame): void {
  if (Object.values(crop).some((side) => side > 0) || transform.scaleX !== 1 || transform.scaleY !== 1 || !asset.width || !asset.height) return;
  const [before, now] = [was, seq].map((frame) => {
    const { width, height } = fitSize('contain', asset, frame);
    return { x: width / frame.width, y: height / frame.height, wide: width / Math.min(frame.width, frame.height) };
  }) as [{ x: number; y: number; wide: number }, { x: number; y: number; wide: number }];
  const zoom = Math.max(...(keyframes['transform.scale']?.map((k) => k.v) ?? [transform.scale]));
  const enlarged = zoom > 1.02;
  if (zoom < ACROSS) return;
  /** How much larger than whole a picture has to be to leave nothing of the frame free. */
  const [filled, fills] = [1 / Math.min(before.x, before.y), 1 / Math.min(now.x, now.y)];
  let next = !enlarged ? zoom : zoom > filled - 0.01 ? (fills * zoom) / filled : Math.min(fills, (zoom * before.wide) / now.wide);
  if (next < fills && (1 - next / fills) / 2 < (enlarged ? STRIPS.enlarged : STRIPS.whole)) next = fills;
  if (Math.abs(next / zoom - 1) < 0.001 && !enlarged) return;
  const by = next / zoom;
  transform.scale = Math.round(transform.scale * by * 10000) / 10000;
  for (const key of keyframes['transform.scale'] ?? []) key.v *= by;
  for (const axis of AXES) {
    const [had, has] = [before[axis] * zoom, now[axis] * next];
    // Where it is cut off the same part stays in the middle, and where there is room beside it, it stays as near to the edge.
    const limit = Math.abs(1 - has) / 2;
    const same = (v: number) => Math.round(Math.min(limit, Math.max(-limit, had > 1 ? (has > 1 ? (v * has) / had : 0) : has > 1 ? v : (v * (1 - has)) / Math.max(0.001, 1 - had))) * 10000) / 10000;
    transform[axis] = same(transform[axis]);
    for (const key of keyframes[`transform.${axis}`] ?? []) key.v = same(key.v);
  }
}

/** Footage that fills the frame is cut off at other sides now. Pictures inside the frame keep their place in it. */
function recrop(clip: Clip, asset: Asset, seq: Sequence, was: Frame, scenes: ReturnType<typeof scenesOn>): void {
  const { scale: zoom, rotation } = clip.transform;
  if (clip.fit === 'contain' && !rotation) refill(clip, asset, seq, was);
  if (clip.fit !== 'cover' || zoom < 1 || rotation) return;
  const [before, now] = [coverOverflow(asset, was, zoom), coverOverflow(asset, seq, zoom)];
  // Where the old shape showed more than the new one does, nobody has decided yet what to follow.
  const tighter = AXES.some((axis) => now[axis] > before[axis] + 0.02);
  if (tighter && clip.kind === 'video' && facesKnown(asset, [clipSource(clip, seq.fps)])) {
    follow(clip, asset, seq, scenes(clip, asset), zoom);
    return;
  }
  const way = tighter && clip.kind === 'video' ? wayOfWhatMoves(clip, asset, seq, zoom) : null;
  if (way) return goWithIt(clip, way);
  for (const axis of AXES) {
    const limit = Math.max(0, (now[axis] - 1) / 2);
    const same = (v: number) => Math.round(Math.min(limit, Math.max(-limit, (v * now[axis]) / before[axis])) * 10000) / 10000;
    clip.transform[axis] = same(clip.transform[axis]);
    for (const key of clip.keyframes[`transform.${axis}`] ?? []) key.v = same(key.v);
  }
}

/** A place that is this much better than the one something had is worth leaving that, although it was no better in the other shape. */
const MUCH_BETTER = 0.2;

const stays = ({ keyframes }: Clip): boolean => AXES.every((axis) => !keyframes[`transform.${axis}`]?.length);

/** Left between the edge of the frame and what would have hung over it, as a part of the width. */
const EDGE = 0.02;
/** How far something hangs over the left edge of the frame, below zero, or over the right one, as a part of the width. */
function hangsOver(project: Project, seq: Sequence, clips: readonly Clip[]): number {
  const taken = takenByAll(project, seq, clips);
  if (!taken || taken.width > seq.width) return 0;
  return (Math.min(0, taken.cx - taken.width / 2) + Math.max(0, taken.cx + taken.width / 2 - seq.width)) / seq.width;
}

/**
 * Titles and graphics lie on more in one shape than in the other: a photo shows another part of itself there, and everything takes up more of a lower
 * or a narrower frame. What comes back finds another place for them then, one for each group. Stickers belong on what they are on.
 */
function holdClear(project: Project, seq: Sequence, groups: readonly (readonly Clip[])[], was: Frame): () => void {
  const free = groups.filter((group) => group.every((c) => c.enabled && !c.text?.pin && stays(c)) && group.some((c) => c.text || (c.card && !stickerOf(c.card.template))));
  const old = { ...seq, width: was.width, height: was.height };
  const before = free.map((group) => ({ group, on: standsBadly(project, old, group), whole: !hangsOver(project, old, group) }));
  return () => {
    for (const { group, on, whole } of before) {
      const over = whole ? hangsOver(project, seq, group) : 0;
      if (over) for (const { transform } of group) transform.x -= over + Math.sign(over) * EDGE;
      const [taken, now] = [takenByAll(project, seq, group), standsBadly(project, seq, group)];
      if (!taken || now <= COVERS_MORE) continue;
      const to = clearSpot(project, seq, taken, taken.y, new Set(group.map((c) => c.id)));
      const there = group.map((clip) => ({ ...clip, transform: { ...clip.transform, x: clip.transform.x + to.x - (taken.cx / seq.width - 0.5), y: clip.transform.y + to.y - taken.y } }));
      if (now > on + COVERS_MORE || now - standsBadly(project, seq, there) > MUCH_BETTER) group.forEach((clip, i) => { clip.transform = there[i]!.transform; });
    }
  };
}

/** What stands together, but for what the app has put in its place itself: arranged cards, headlines, words between two pictures, the names of people. */
function heldTogether({ project, transcripts }: CommandContext, seq: Sequence, clips: readonly Clip[], was: Frame): ReturnType<typeof holdTogether> {
  const old = { ...seq, width: was.width, height: was.height };
  const [names, lines] = [new Set(labelsAmong(project, seq, transcripts, clips).map(({ clip }) => clip.id)), onLines(project, seq, was)];
  return holdTogether(project, seq, clips.filter((c) => !names.has(c.id) && !lines.has(c.id) && !standsAsPut(project, old, c)), was);
}

/**
 * `clips` lie on `seq`, whose frame had the shape `was` when they were arranged. With `captionsThere` the captions have a height for the new shape
 * already, which somebody may have given them.
 */
export function refit(ctx: CommandContext, seq: Sequence, clips: readonly Clip[], was: Frame, captionsThere = false): void {
  if (sameShape(was, seq)) return;
  const area = areaFor(ctx.project, seq);
  const { held, settle: settleSeats } = holdSeats(ctx.project, seq, was);
  const loose = clips.filter((c) => !held.has(c.id));
  const { groups, settle: settleGroups } = heldTogether(ctx, seq, loose, was);
  const grouped = new Set(groups.flat().map((c) => c.id));
  const settleClear = holdClear(ctx.project, seq, [...groups, ...loose.filter((c) => !grouped.has(c.id)).map((c) => [c])], was);
  const [low, atRight] = [clips.filter((c) => c.transform.y > 0 && stays(c)), new Set(clips.filter((c) => c.transform.x > 0.05).map((c) => c.id))];
  const settle = refitParts(ctx, seq, clips, was);
  const settleFront = holdBehind(ctx.project, seq);
  const among = new Set(clips.map((c) => c.id));
  const titles = clips.filter((c) => (c.text || c.card) && !held.has(c.id) && !grouped.has(c.id)).map((clip) => ({ clip, goes: holdOnPicture(ctx.project, seq, clip, among, was) }));
  const captions = captionsOf(seq);
  const style = captions?.captionStyle;
  const wished = captions && captionWish(ctx.project, captionsThere ? seq : { ...seq, ...was }, captions);
  const scenes = scenesOn(seq);
  const stood = style?.y ?? 0;
  const wish = style && (captionsThere ? wished ?? stood : wishIn(seq, was, style, wished ?? stood));
  if (typeof wished === 'number') putCaptions(captions!, wish!, clearHeight(ctx.project, seq, style!, wish));
  else if (style) style.y = clearHeight(ctx.project, seq, style, wish);
  for (const clip of clips) {
    if (held.has(clip.id) || grouped.has(clip.id)) continue;
    const asset = clip.assetId ? ctx.project.assets[clip.assetId] : undefined;
    if (asset && (clip.kind === 'video' || clip.kind === 'image')) recrop(clip, asset, seq, was, scenes);
    if (clip.card) clip.card = refitCard(clip.card, was, seq);
    refitMark(clip, was, seq);
  }
  for (const { clip, goes } of titles) {
    if (clip.keyframes['transform.y']) continue;
    const height = clip.card ? (cardSize(clip.card, seq).height * clip.transform.scale) / seq.height : textHeight(clip, seq);
    const y = keepSafe(goes(clip.transform.y), height, area);
    // What stood above the captions still does. They have moved, and a line of text takes up more of a lower frame.
    const floor = style && clip.transform.y < stood ? style.y - captionHeight(style, seq) / 2 - 0.015 - height / 2 : y;
    clip.transform.y = Math.round(Math.max(Math.min(y, floor), keepSafe(-1, height, area)) * 10000) / 10000;
  }
  settle();
  settleFront(ctx);
  for (const clip of clips) refitScene(ctx, seq, clip, was);
  seatCaptions(ctx.project, seq);
  settleSeats(settleGroups());
  settleClear();
  // The names of people stand in the lower third of every shape, on the side they were on.
  seatLabels(ctx.project, seq, labelsAmong(ctx.project, seq, ctx.transcripts, low).map((l) => ({ ...l, right: l.right || atRight.has(l.clip.id) })));
  // A picture shown whole above a sound wave shares the room with it, and that is another room now.
  const wave = clips.find((c) => c.card?.template === 'wave');
  const [back, ...others] = seq.tracks.find((t) => t.role === 'main')?.clips ?? [];
  if (wave && back?.kind === 'image' && back.fit === 'contain' && !others.length && ![wave, back].some((c) => c.keyframes['transform.y'])) {
    placeSound(ctx.project, seq, { headline: clips.find((c) => c.text && c.beat === 'hook') ?? null, captions: style ?? null, back, wave });
  }
}
