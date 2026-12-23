/** Fits what was laid out for one shape of frame into another: the same part of a shot stays in the middle, and texts stay in the clear. */
import { holdBehind } from '../behind';
import { cardSize, refitCard } from '../cards';
import { refitMark } from '../drawn';
import { clipSource, facesKnown } from '../faces';
import { coverOverflow, reframe } from '../reframe';
import { captionHeight, keepSafe, safeArea, targetPlatforms } from '../safe';
import type { Asset, Clip, Sequence } from '../types';
import { sameShape } from '../versions';
import type { CommandContext } from './define';
import { textHeight } from './graphics';
import { refitScene } from './readyScenes';
import { refitParts } from './seam';
import { placeSound } from './soundPicture';

type Frame = Pick<Sequence, 'width' | 'height'>;

const AXES = ['x', 'y'] as const;

/** Footage that fills the frame is cut off at other sides now. Pictures inside the frame keep their place in it. */
function recrop(clip: Clip, asset: Asset, seq: Sequence, was: Frame): void {
  const { scale: zoom, rotation } = clip.transform;
  if (clip.fit !== 'cover' || zoom < 1 || rotation) return;
  const [before, now] = [coverOverflow(asset, was, zoom), coverOverflow(asset, seq, zoom)];
  // Where the old shape showed more than the new one does, nobody has decided yet what to follow.
  const tighter = AXES.some((axis) => now[axis] > before[axis] + 0.02);
  if (tighter && clip.kind === 'video' && facesKnown(asset, [clipSource(clip, seq.fps)])) {
    const keys = reframe(clip, asset, seq, { zoom });
    for (const axis of AXES) {
      delete clip.keyframes[`transform.${axis}`];
      clip.transform[axis] = keys[axis][0]!.v;
      if (keys[axis].length > 1) clip.keyframes[`transform.${axis}`] = keys[axis];
    }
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
  const area = safeArea(seq, targetPlatforms(ctx.project));
  const settle = refitParts(ctx, seq, clips, was);
  const settleFront = holdBehind(ctx.project, seq);
  const captions = seq.tracks.find((t) => t.captionStyle && t.clips.some((c) => c.caption));
  const style = captions?.captionStyle;
  if (style) style.y = Math.round(keepSafe(style.y, captionHeight(style, seq), area) * 1000) / 1000;
  for (const clip of clips) {
    const asset = clip.assetId ? ctx.project.assets[clip.assetId] : undefined;
    if (asset && (clip.kind === 'video' || clip.kind === 'image')) recrop(clip, asset, seq, was);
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
  // A picture shown whole above a sound wave shares the room with it, and that is another room now.
  const wave = clips.find((c) => c.card?.template === 'wave');
  const [back, ...others] = seq.tracks.find((t) => t.role === 'main')?.clips ?? [];
  if (wave && back?.kind === 'image' && back.fit === 'contain' && !others.length && ![wave, back].some((c) => c.keyframes['transform.y'])) {
    placeSound(ctx.project, seq, { headline: clips.find((c) => c.text && c.beat === 'hook') ?? null, captions: style ?? null, back, wave });
  }
}
