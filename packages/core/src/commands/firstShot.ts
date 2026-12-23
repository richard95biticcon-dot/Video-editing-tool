/** A new timeline takes shape and rate from its first shot, until somebody chooses them. Other editors do that, or ask. */
import { aspectOf, ASPECTS } from '../defaults';
import { allClips } from '../timeline';
import { fpsNear } from '../timelines/foreign';
import type { Asset, Sequence } from '../types';
import type { CommandContext } from './define';
import { refit } from './reshape';
import { conformFps } from './structure';

const even = (n: number): number => Math.round(n / 2) * 2;

/** The shape of a shot, in the sizes of this program. */
export function sizeFor({ width, height }: Pick<Asset, 'width' | 'height'>): { width: number; height: number } {
  const ratio = width / height;
  const known = Object.values(ASPECTS).find((a) => Math.abs(Math.log((a.width / a.height) / ratio)) < 0.01);
  if (known) return { width: known.width, height: known.height };
  return ratio > 1 ? { width: even(1080 * ratio), height: 1080 } : { width: 1080, height: even(1080 / ratio) };
}

/** Footage with 50 or 60 pictures per second gives half of them, which is plenty for a short video and exports twice as fast. */
const HALVES: Record<number, number> = { 50: 25, 59.94: 29.97, 60: 30 };
export function rateFor({ fps }: Pick<Asset, 'fps'>): number | undefined {
  const near = fpsNear(fps);
  const rate = near && (HALVES[near] ?? near);
  return rate && [23.976, 24, 25, 29.97, 30].includes(rate) ? rate : undefined;
}

/** `was`: the timeline before the edit that is being made. */
export function takeFirstShot(ctx: CommandContext, seq: Sequence, was: Sequence | undefined): void {
  if (!seq.asShot) return;
  const seen = allClips(seq).filter(({ track }) => track.kind === 'video').map(({ clip }) => clip);
  if (!seen.length) return;
  delete seq.asShot;
  const shot = seen.sort((a, b) => a.start - b.start).find((c) => c.kind === 'video');
  const asset = shot && ctx.project.assets[shot.assetId ?? ''];
  if (!asset?.width || !asset.height || (was && allClips(was).some(({ track }) => track.kind === 'video'))) return;
  const [before, size] = [{ width: seq.width, height: seq.height }, sizeFor(asset)];
  const [here, there] = [aspectOf(before.width, before.height), aspectOf(size.width, size.height)];
  if (ctx.actor === 'ai') {
    if (here !== there) ctx.note(`The frame is ${here} and this shot is ${there}, so a part of it is cut off. If nobody asked for ${here}, set_sequence gives the frame the shape of the shots.`);
    return;
  }
  Object.assign(seq, size);
  refit(ctx, seq, seen, before);
  conformFps(seq, rateFor(asset) ?? seq.fps);
}
