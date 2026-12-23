/**
 * A new timeline takes its shape from its first shot, until somebody chooses one. Other editors do that, or ask. It stays as it is when most of the
 * footage in the library has the shape it has already, as when the first shot of an upright reel is the only wide one. The rate is always the one of
 * most of the footage, because nobody sees which one a single shot brought along.
 */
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

/** Films and how much there is of each, in frames or in seconds. */
type Footage = readonly (readonly [film: Asset, amount: number])[];

/** One of the films that most of the footage is like. One long recording counts more than five short films beside it, and the first wins a tie. */
function usual(footage: Footage, trait: (film: Asset) => string | number | undefined): Asset | undefined {
  const groups = new Map<string | number, { film: Asset; amount: number }>();
  for (const [film, amount] of footage) {
    const is = trait(film);
    if (is === undefined) continue;
    const group = groups.get(is);
    if (group) group.amount += amount;
    else groups.set(is, { film, amount });
  }
  let most: { film: Asset; amount: number } | undefined;
  for (const group of groups.values()) if (!most || group.amount > most.amount) most = group;
  return most?.film;
}

const shapeOf = (film: Asset): string => Object.values(sizeFor(film)).join('x');
const isFootage = ({ kind, width, height, role }: Asset): boolean => kind === 'video' && width > 0 && height > 0 && role !== 'reference' && role !== 'export';

/** `was`: the timeline before the edit that is being made. */
export function takeFirstShot(ctx: CommandContext, seq: Sequence, was: Sequence | undefined): void {
  if (!seq.asShot) return;
  const seen = allClips(seq).filter(({ track }) => track.kind === 'video').map(({ clip }) => clip);
  if (!seen.length) return;
  delete seq.asShot;
  const { assets } = ctx.project;
  const laid = seen.sort((a, b) => a.start - b.start).flatMap((c): Footage => {
    const film = c.kind === 'video' ? assets[c.assetId ?? ''] : undefined;
    return film?.width && film.height ? [[film, c.duration]] : [];
  });
  const first = laid[0]?.[0];
  if (!first || (was && allClips(was).some(({ track }) => track.kind === 'video'))) return;
  // Which of several shots comes first says nothing about the video, and neither does the first of a whole folder.
  const several = laid.some(([film]) => film.id !== first.id);
  const footage: Footage = several ? laid : [[first, first.duration], ...Object.values(assets).filter((a) => a.id !== first.id && isFootage(a)).map((a) => [a, a.duration] as const)];
  const before = { width: seq.width, height: seq.height };
  const most = sizeFor(usual(footage, shapeOf) ?? first);
  const size = several || (most.width === before.width && most.height === before.height) ? most : sizeFor(first);
  conformFps(seq, rateFor(usual(footage, (film) => Math.round(rateFor(film) ?? 0) || undefined) ?? first) ?? seq.fps);
  const [here, there] = [aspectOf(before.width, before.height), aspectOf(size.width, size.height)];
  if (ctx.actor === 'ai') {
    if (here !== there) ctx.note(`The frame is ${here} and ${several ? 'most of these shots are' : 'this shot is'} ${there}, so a part of ${several ? 'them' : 'it'} is cut off. If nobody asked for ${here}, set_sequence gives the frame the shape of the shots.`);
    return;
  }
  Object.assign(seq, size);
  refit(ctx, seq, seen, before);
}
