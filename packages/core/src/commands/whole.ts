/** Films shown whole in a frame of another shape, on a blurred copy of themselves: upright ones in a wide video, wide ones in an upright one. */
import { z } from 'zod';
import { coverOverflow } from '../reframe';
import type { Asset, Clip, Project, Sequence } from '../types';
import { command, CommandError } from './define';

/** Less than this share of a picture left is a hard cut: of an upright film in a wide frame it is a third. */
const ENOUGH = 0.6;

/** How much of a picture is in sight when it fills the frame. */
export function shareInSight(asset: Pick<Asset, 'width' | 'height'>, frame: Pick<Sequence, 'width' | 'height'>): number {
  const { x, y } = coverOverflow(asset, frame);
  return 1 / (x * y);
}

const pictureOf = ({ assets }: Project, clip: Clip): Asset | undefined => {
  const asset = clip.assetId ? assets[clip.assetId] : undefined;
  return asset && (clip.kind === 'video' || clip.kind === 'image') && asset.width && asset.height ? asset : undefined;
};

/** One that was cut to a part, turned, made small or put onto something was laid out by somebody. */
const plain = ({ crop, transform, front, surface, inside }: Clip): boolean => transform.scale >= 1 && !transform.rotation && !front && !surface && !inside && !Object.values(crop).some(Boolean);

/** What has quite another shape than the frame and is meant to take up all of it. */
const offShape = (project: Project, frame: Sequence, clip: Clip): Asset | undefined => {
  const asset = plain(clip) ? pictureOf(project, clip) : undefined;
  return asset && shareInSight(asset, frame) < ENOUGH ? asset : undefined;
};

const cutHard = (project: Project, frame: Sequence, clips: readonly Clip[]): Clip[] => clips.filter((c) => c.fit === 'cover' && offShape(project, frame, c));
const shownSo = (project: Project, frame: Sequence, clips: readonly Clip[]): Clip[] => clips.filter((c) => c.fit === 'contain' && (c.backdrop.type === 'blur' || offShape(project, frame, c)?.hasAlpha));

/** Shots that fill the frame and lose most of their picture at its edges by that. */
export const cutOffShots = (project: Project, seq: Sequence): Clip[] => cutHard(project, seq, seq.tracks.flatMap((t) => (t.hidden ? [] : t.clips)));

function show(project: Project, clip: Clip, whole: boolean): void {
  const { transform, keyframes } = clip;
  // A place in a frame that cut it off means nothing now. Growing slowly still looks the same.
  for (const key of ['x', 'y'] as const) {
    delete keyframes[`transform.${key}`];
    transform[key] = 0;
  }
  Object.assign(transform, { scale: keyframes['transform.scale']?.[0]?.v ?? 1, scaleX: 1, scaleY: 1 });
  clip.fit = whole ? 'contain' : 'cover';
  // A copy behind somebody who was cut out would cover the picture they stand in front of.
  clip.backdrop = whole && !pictureOf(project, clip)?.hasAlpha ? { ...clip.backdrop, type: 'blur', blur: 70, dim: 0.3 } : { ...clip.backdrop, type: 'none' };
}

/** The files that a timeline shows whole. A version of it that is made again from its original goes on doing so. */
export const shownWhole = (project: Project, seq: Sequence): ReadonlySet<string> => new Set(shownSo(project, seq, seq.tracks.flatMap((t) => t.clips)).map((c) => c.assetId!));
export function keepWhole(project: Project, seq: Sequence, clips: readonly Clip[], files: ReadonlySet<string>): void {
  for (const clip of cutHard(project, seq, clips)) if (files.has(clip.assetId!)) show(project, clip, true);
}

export const wholeCommands = [
  command({
    name: 'show_whole', title: 'Show films whole', group: 'clip',
    description: 'Shows films and pictures whole instead of cut off at the edges, on a blurred copy of themselves that fills the rest of the frame. The usual way to put upright phone footage into a wide video. With whole false they fill the frame again.',
    input: z.object({ clipIds: z.array(z.string()).min(1).optional().describe('Omit for all of which less than about two thirds are in sight.'), whole: z.boolean().default(true) }),
    run(ctx, { clipIds, whole }) {
      const { project, seq } = ctx;
      const open = ctx.editableTracks().flatMap((t) => t.clips);
      const clips = (clipIds?.map((id) => ctx.clip(id).clip) ?? (whole ? cutHard : shownSo)(project, seq, open)).filter((c) => pictureOf(project, c));
      if (!clips.length) {
        if (clipIds) throw new CommandError('Only a film or a picture can be shown whole.', 'Choose clips that come from one.');
        throw new CommandError(whole ? 'Every shot here shows most of its picture already.' : 'No shot here lies on a blurred copy of itself.', 'Choose the clips it is about.');
      }
      for (const clip of clips) show(project, clip, whole);
      return { clipIds: clips.map((c) => c.id) };
    },
  }),
];
