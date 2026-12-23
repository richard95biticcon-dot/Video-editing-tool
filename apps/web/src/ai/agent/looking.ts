/** Tools that let the copilot see: finished frames of timelines, or moments of media files. */
import { clipEnd, exactFps, quote, secondsToFrames, sequenceDuration, type Asset, type Sequence } from '@cutroom/core';
import { assetSheet, contactSheet } from '@cutroom/engine';
import { z } from 'zod';
import { mainColors } from '../../brandkit/colors';
import { bare, pairsOf } from '../../editor/trim/cut';
import { ApiFailure, mediaUrl } from '../../lib/api';
import { plural } from '../../lib/format';
import { colorAt } from '../../lib/pixels';
import { getProject, getSequence } from '../../state/project';
import { fileNumbers, frameNumbers } from '../colors';
import { pixelsOf } from '../frames';
import { anyClip, id, sequenceCalled, short, tool, type Answer } from './tool';

/** Big enough to read a caption, small enough that a sheet of twelve stays one ordinary picture. One of several sheets is less tall. */
const SHEET = 1500;
const ONE_OF_SEVERAL = 640;

/** As many columns as make the single pictures largest. */
export function grid(count: number, aspect: number, height = SHEET): { columns: number; cellWidth: number } {
  const wide = (columns: number) => Math.min(SHEET / columns, (height / Math.ceil(count / columns)) * aspect, 1000);
  const columns = Array.from({ length: count }, (_, i) => i + 1).reduce((best, c) => (wide(c) > wide(best) ? c : best), 1);
  return { columns, cellWidth: Math.round(wide(columns)) };
}

const listed = (times: readonly number[], numbers: readonly string[]): string => `\n${numbers.map((line, i) => `${times[i]!.toFixed(2)} s: ${line}.`).join('\n')}`;

/** The last picture before each of these clips and its first one, beside each other. */
async function cutsSheet(clipIds: readonly string[], signal: AbortSignal): Promise<Answer> {
  const { seq } = anyClip(clipIds[0]!);
  const pairs = clipIds.flatMap((clipId) => {
    const [pair] = pairsOf(seq, { kind: 'cut', clipId, where: 'start', side: 'both' });
    if (!pair) throw new ApiFailure('not_found', `There is no clip "${clipId}" on ${quote(seq.name)}, where the first one is.`, 'Look at the cuts of one sequence at a time.', 404);
    return pair[0].frame < 0 ? [] : [pair];
  });
  if (!pairs.length) throw new ApiFailure('invalid', 'The video begins with this clip, so there is no cut before it.', 'Give clips that follow another one.', 422);
  const { columns, cellWidth } = grid(pairs.length, (2 * seq.width) / seq.height);
  const project = bare({ ...getProject(), activeSequenceId: seq.id }, pairs);
  const picture = await contactSheet({ project, sequenceId: seq.id, mediaUrl, frames: pairs.flat().map((shot) => shot.frame), columns: columns * 2, cellWidth: Math.round(cellWidth / 2), signal });
  const names = pairs.map(([, { frame, clip }]) => `into "${short(clip!.name, 32)}" at ${(frame / exactFps(seq.fps)).toFixed(2)} s`);
  return { text: `Two pictures for each cut, the last before it and the first after it, without its transition: ${names.join(', ')}. Left to right, top to bottom.`, pictures: [picture], clipIds: [...clipIds], ...elsewhere(seq) };
}

const elsewhere = ({ id: sequenceId }: Sequence): { sequenceId?: string } => (sequenceId === getSequence().id ? {} : { sequenceId });

interface Stretch {
  at?: number[] | undefined;
  from?: number | undefined;
  to?: number | undefined;
  count: number;
}

/** The moments that were asked for, in something that lasts so many seconds. */
function momentsOf({ at, from = 0, to = Infinity, count }: Stretch, length: number): number[] {
  if (at?.length) return at.map((t) => Math.min(t, length));
  if (from >= length) throw new ApiFailure('invalid', `It lasts only ${length.toFixed(1)} s, so there is nothing from ${from} s on.`, undefined, 422);
  const stretch = Math.min(to, length) - from;
  return Array.from({ length: count }, (_, i) => from + (stretch * (i + 0.5)) / count);
}

interface Drawing {
  height: number;
  numbers: boolean;
  signal: AbortSignal;
}

interface Sheet {
  text: string;
  picture: Blob;
  at?: number;
}

async function fileSheet(asset: Asset, stretch: Stretch, { height, numbers, signal }: Drawing): Promise<Sheet> {
  const still = asset.kind === 'image';
  const times = still ? [0] : momentsOf(stretch, Math.max(0.01, asset.duration - 0.05));
  const picture = await assetSheet({ asset, mediaUrl, times, ...grid(times.length, asset.width / asset.height || 1, height), signal });
  const measured = numbers ? listed(times, await fileNumbers(asset, times, signal)) : '';
  return { text: `${asset.id} ${quote(asset.name)}${still ? `, ${asset.width}x${asset.height}` : ` at ${times.map((t) => t.toFixed(2)).join(', ')} s of its ${asset.duration.toFixed(1)} s`}.${measured}`, picture };
}

async function timelineSheet(seq: Sequence, stretch: Stretch, { height, numbers, signal }: Drawing): Promise<Sheet> {
  const fps = exactFps(seq.fps);
  const length = sequenceDuration(seq);
  if (!length) throw new ApiFailure('invalid', `The timeline ${quote(seq.name)} is empty, so there is nothing to look at.`, 'Look at media with assetIds.', 422);
  const frames = [...new Set(momentsOf(stretch, length / fps).map((t) => Math.min(length - 1, secondsToFrames(t, seq.fps))))];
  const times = frames.map((f) => f / fps);
  const picture = await contactSheet({ project: getProject(), sequenceId: seq.id, mediaUrl, frames, ...grid(frames.length, seq.width / seq.height, height), signal });
  const measured = numbers ? listed(times, await frameNumbers(seq.id, frames, signal)) : '';
  return { text: `${quote(seq.name)} (${seq.id}) at ${times.map((t) => t.toFixed(2)).join(', ')} s of its ${(length / fps).toFixed(1)} s.${measured}`, picture, at: times[0]! };
}

/** Pixels around a point that are averaged, and how wide the picture is for that. */
const AROUND = 3;
const MEASURED = 640;

export const lookingTools = [
  tool({
    name: 'look',
    description:
      'Shows you frames as pictures: of the open sequence, or of others without opening them (sequenceIds), exactly as they will be exported, with titles and captions; or of files in the library (assetIds), several at once. Give `at` for exact moments, or from/to and count to spread frames over a stretch. Use it to learn what footage shows, to choose the best moment, to place something beside a face or product, to compare versions, and to check your own work. With `numbers` it also measures brightness, colour cast, colourfulness and skin, to judge exposure and white balance and whether shots match.',
    input: z.object({
      sequenceIds: z.array(id).min(1).max(8).optional().describe('Left out: the open one.'),
      assetIds: z.array(id).min(1).max(10).optional().describe('Videos or images from the library. Times are then seconds in the file.'),
      clipId: id.optional().describe('Look at the stretch of its timeline this clip covers.'),
      at: z.array(z.number().min(0)).max(24).optional().describe('Seconds.'),
      from: z.number().min(0).optional(),
      to: z.number().min(0).optional(),
      count: z.number().int().min(1).max(24).optional().describe('How many frames of each between from and to. Left out: 9, or 3 to 5 for a clip and for each of several.'),
      cuts: z.array(id).min(1).max(12).optional().describe('Clip ids instead of times: shows the last picture before and the first picture of each of these clips side by side, to judge where a cut sits before and after trimming.'),
      numbers: z.boolean().default(false).describe('Also what every frame measures. On the timeline titles and captions count too, so give moments without them.'),
    }),
    title({ assetIds, sequenceIds, clipId, at, cuts }) {
      if (cuts) return cuts.length === 1 ? 'Looking at a cut' : `Looking at ${cuts.length} cuts`;
      if (assetIds) return assetIds.length === 1 ? `Looking at "${short(getProject().assets[assetIds[0]!]?.name ?? 'a file', 32)}"` : `Looking at ${assetIds.length} files`;
      if (clipId) return 'Looking at a clip';
      if (sequenceIds && sequenceIds.length > 1) return `Looking at ${plural(sequenceIds.length, 'video')}`;
      return at?.length === 1 ? `Looking at ${at[0]!.toFixed(1)} s` : 'Looking at the video';
    },
    async run({ assetIds = [], sequenceIds, clipId, at, from, to, count, cuts, numbers }, { signal }) {
      if (cuts) return cutsSheet(cuts, signal);
      const files = assetIds.map((assetId) => {
        const asset = getProject().assets[assetId];
        if (!asset) throw new ApiFailure('not_found', `There is no media "${assetId}".`, undefined, 404);
        return asset;
      });
      const covered = clipId === undefined ? undefined : anyClip(clipId);
      const seqs = covered ? [covered.seq] : sequenceIds ? sequenceIds.map(sequenceCalled) : files.length ? [] : [getSequence()];
      const several = files.length + seqs.length > 1;
      const drawing = { height: several ? ONE_OF_SEVERAL : SHEET, numbers, signal };
      const sheets: Sheet[] = [];
      // One after the other: each of them needs the graphics card for itself.
      for (const file of files) sheets.push(await fileSheet(file, { at, from, to, count: count ?? (several ? 4 : 9) }, drawing));
      for (const seq of seqs) {
        const edge = (frame: number | undefined) => (frame === undefined ? undefined : frame / exactFps(seq.fps));
        const stretch = { at, from: from ?? edge(covered?.clip.start), to: to ?? edge(covered && clipEnd(covered.clip)), count: count ?? (covered ? 3 : several ? 5 : 9) };
        sheets.push(await timelineSheet(seq, stretch, drawing));
      }
      const only = several ? undefined : seqs[0];
      return {
        text: `${sheets.map(({ text }, i) => (several ? `Picture ${i + 1}: ${text}` : text)).join('\n')} Left to right, top to bottom.`,
        pictures: sheets.map((s) => s.picture),
        ...(only ? { at: sheets[0]!.at!, ...elsewhere(only) } : {}),
        ...(covered ? { clipIds: [covered.clip.id] } : {}),
      };
    },
  }),
  tool({
    name: 'read_colors',
    description:
      'Reads the colours of a video, a picture, a logo or a product photo as they are in the file, before grading: at points you give, and the main ones of the whole frame. For the colours of a brand from its logo (set_brand), a colour that has to stay (set_color keep), a green screen (set_clip key), or what a product really looks like, from its own picture. Look at the file first to know where the thing is.',
    input: z.object({
      assetId: id,
      at: z.number().min(0).default(0).describe('Seconds in the file.'),
      points: z.array(z.object({ x: z.number().min(0).max(1), y: z.number().min(0).max(1) })).max(12).default([]).describe('Fractions of the picture from its top left corner, as look shows the file.'),
    }),
    title: ({ assetId }) => `Reading the colours of "${short(getProject().assets[assetId]?.name ?? 'a file', 32)}"`,
    async run({ assetId, at, points }, { signal }) {
      const asset = getProject().assets[assetId];
      if (!asset || (asset.kind !== 'video' && asset.kind !== 'image')) throw new ApiFailure('not_found', `There is no video or picture "${assetId}".`, undefined, 404);
      const [image] = await pixelsOf(asset, [asset.kind === 'image' ? 0 : Math.min(at, Math.max(0, asset.duration - 0.05))], { width: Math.min(MEASURED, asset.width || MEASURED), signal });
      const there = points.map((p) => `(${p.x}, ${p.y}): ${colorAt(image!, p.x, p.y, AROUND)}`);
      return `${there.length ? `${there.join('; ')}. ` : ''}Main colours, most of it first: ${mainColors(image!).join(', ')}.`;
    },
  }),
];
