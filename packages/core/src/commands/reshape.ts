/** Fits what was laid out for one shape of frame into another: the same part of a shot stays in the middle, and texts stay in the clear. */
import { holdBehind } from '../behind';
import { cardSize, refitCard } from '../cards';
import { refitMark } from '../drawn';
import { clipSource, facesKnown } from '../faces';
import { scenesOf, type Scene } from '../floor';
import { coverOverflow } from '../reframe';
import { captionWish, clearHeight, putCaptions, seatCaptions, wishIn } from '../captionSeat';
import { areaFor, captionHeight, keepSafe } from '../safe';
import { captionsOf } from '../seams';
import type { Asset, Clip, Sequence } from '../types';
import { sameShape } from '../versions';
import type { CommandContext } from './define';
import { follow } from './framing';
import { textHeight } from './graphics';
import { refitScene } from './readyScenes';
import { refitParts } from './seam';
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

/** Footage that fills the frame is cut off at other sides now. Pictures inside the frame keep their place in it. */
function recrop(clip: Clip, asset: Asset, seq: Sequence, was: Frame, scenes: ReturnType<typeof scenesOn>): void {
  const { scale: zoom, rotation } = clip.transform;
  if (clip.fit !== 'cover' || zoom < 1 || rotation) return;
  const [before, now] = [coverOverflow(asset, was, zoom), coverOverflow(asset, seq, zoom)];
  // Where the old shape showed more than the new one does, nobody has decided yet what to follow.
  const tighter = AXES.some((axis) => now[axis] > before[axis] + 0.02);
  if (tighter && clip.kind === 'video' && facesKnown(asset, [clipSource(clip, seq.fps)])) {
    follow(clip, asset, seq, scenes(clip, asset), zoom);
    return;
  }
  for (const axis of AXES) {
    const limit = Math.max(0, (now[axis] - 1) / 2);
    const same = (v: number) => Math.round(Math.min(limit, Math.max(-limit, (v * now[axis]) / before[axis])) * 10000) / 10000;
    clip.transform[axis] = same(clip.transform[axis]);
    for (const key of clip.keyframes[`transform.${axis}`] ?? []) key.v = same(key.v);
  }
}

/** `clips` lie on `seq`, whose frame had the shape `was` when they were arranged. */
export function refit(ctx: CommandContext, seq: Sequence, clips: readonly Clip[], was: Frame): void {
  if (sameShape(was, seq)) return;
  const area = areaFor(ctx.project, seq);
  const { held, settle: settleSeats } = holdSeats(ctx.project, seq);
  const settle = refitParts(ctx, seq, clips, was);
  const settleFront = holdBehind(ctx.project, seq);
  const captions = captionsOf(seq);
  const style = captions?.captionStyle;
  const wished = captions && captionWish(ctx.project, { ...seq, ...was }, captions);
  const scenes = scenesOn(seq);
  const wish = style && wishIn(seq, was, style, wished ?? style.y);
  if (typeof wished === 'number') putCaptions(captions!, wish!, clearHeight(ctx.project, seq, style!, wish));
  else if (style) style.y = clearHeight(ctx.project, seq, style, wish);
  for (const clip of clips) {
    if (held.has(clip.id)) continue;
    const asset = clip.assetId ? ctx.project.assets[clip.assetId] : undefined;
    if (asset && (clip.kind === 'video' || clip.kind === 'image')) recrop(clip, asset, seq, was, scenes);
    if (clip.card) clip.card = refitCard(clip.card, was, seq);
    refitMark(clip, was, seq);
    if (!(clip.text || clip.card) || clip.keyframes['transform.y']) continue;
    const height = clip.card ? (cardSize(clip.card, seq).height * clip.transform.scale) / seq.height : textHeight(clip, seq);
    const y = keepSafe(clip.transform.y, height, area);
    // A line of text takes up more of a lower frame, so it could reach into the captions below it.
    const floor = style && clip.transform.y < style.y ? style.y - captionHeight(style, seq) / 2 - 0.015 - height / 2 : y;
    clip.transform.y = Math.round(Math.max(Math.min(y, floor), keepSafe(-1, height, area)) * 10000) / 10000;
  }
  settle();
  settleFront(ctx);
  for (const clip of clips) refitScene(ctx, seq, clip, was);
  seatCaptions(ctx.project, seq);
  settleSeats();
  // A picture shown whole above a sound wave shares the room with it, and that is another room now.
  const wave = clips.find((c) => c.card?.template === 'wave');
  const [back, ...others] = seq.tracks.find((t) => t.role === 'main')?.clips ?? [];
  if (wave && back?.kind === 'image' && back.fit === 'contain' && !others.length && ![wave, back].some((c) => c.keyframes['transform.y'])) {
    placeSound(ctx.project, seq, { headline: clips.find((c) => c.text && c.beat === 'hook') ?? null, captions: style ?? null, back, wave });
  }
}
