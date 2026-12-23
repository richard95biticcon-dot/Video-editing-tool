/** Tools that let the copilot see: finished frames of the timeline, or moments of a media file. */
import { clipEnd, exactFps, findClip, secondsToFrames, sequenceDuration, timecode, type Asset, type Project } from '@cutroom/core';
import { assetSheet, contactSheet } from '@cutroom/engine';
import { z } from 'zod';
import { mainColors } from '../../brandkit/colors';
import { bare, pairsOf } from '../../editor/trim/cut';
import { ApiFailure, mediaUrl } from '../../lib/api';
import { colorAt } from '../../lib/pixels';
import { getProject, getSequence } from '../../state/project';
import { fileNumbers, frameNumbers } from '../colors';
import { pixelsOf } from '../frames';
import { id, short, tool, type Answer } from './tool';

/** Big enough to read a caption, small enough that a sheet of twelve stays one ordinary picture. */
const SHEET = 1500;

/** As many columns as make the sheet roughly square, and cells that fill it. */
export function grid(count: number, aspect: number): { columns: number; cellWidth: number } {
  const columns = Math.min(count, Math.max(1, Math.round(Math.sqrt(count / aspect))));
  const rows = Math.ceil(count / columns);
  return { columns, cellWidth: Math.round(Math.min(SHEET / columns, (SHEET / rows) * aspect, 1000)) };
}

const spread = (from: number, to: number, count: number): number[] => Array.from({ length: count }, (_, i) => from + ((to - from) * (i + 0.5)) / count);

const listed = (times: readonly number[], numbers: readonly string[]): string => `\n${numbers.map((line, i) => `${times[i]!.toFixed(2)} s: ${line}.`).join('\n')}`;

/** The last picture before each of these clips and its first one, beside each other. */
async function cutsSheet(clipIds: readonly string[], signal: AbortSignal): Promise<Answer> {
  const seq = getSequence();
  const pairs = clipIds.flatMap((clipId) => {
    const [pair] = pairsOf(seq, { kind: 'cut', clipId, where: 'start', side: 'both' });
    if (!pair) throw new ApiFailure('not_found', `There is no clip "${clipId}" on the open sequence.`, undefined, 404);
    return pair[0].frame < 0 ? [] : [pair];
  });
  if (!pairs.length) throw new ApiFailure('invalid', 'The video begins with this clip, so there is no cut before it.', 'Give clips that follow another one.', 422);
  const { columns, cellWidth } = grid(pairs.length, (2 * seq.width) / seq.height);
  const picture = await contactSheet({ project: bare(getProject(), pairs), sequenceId: seq.id, mediaUrl, frames: pairs.flat().map((shot) => shot.frame), columns: columns * 2, cellWidth: Math.round(cellWidth / 2), signal });
  const names = pairs.map(([, { frame, clip }]) => `into "${short(clip!.name, 32)}" at ${(frame / exactFps(seq.fps)).toFixed(2)} s`);
  return { text: `Two pictures for each cut, the last before it and the first after it, without its transition: ${names.join(', ')}. Left to right, top to bottom.`, pictures: [picture], clipIds: [...clipIds] };
}

/** Pixels around a point that are averaged, and how wide the picture is for that. */
const AROUND = 3;
const MEASURED = 640;

export const lookingTools = [
  tool({
    name: 'look',
    description:
      'Shows you frames as pictures. Of the open sequence, exactly as they will be exported, with titles and captions; or of one media file with assetId. Give `at` for exact moments, or from/to and count to spread frames over a stretch. Use it to learn what footage shows, to choose the best moment, to place something beside a face or product, and to check your own work. With `numbers` it also measures brightness, colour cast, colourfulness and skin, to judge exposure and white balance and whether shots match.',
    input: z.object({
      assetId: id.optional().describe('A video or image from the library. Times are then seconds in that file.'),
      clipId: id.optional().describe('Look at the stretch of the timeline this clip covers.'),
      at: z.array(z.number().min(0)).max(24).optional().describe('Seconds.'),
      from: z.number().min(0).optional(),
      to: z.number().min(0).optional(),
      count: z.number().int().min(1).max(24).optional().describe('How many frames between from and to. Left out: 9, or 3 for a clip.'),
      cuts: z.array(id).min(1).max(12).optional().describe('Clip ids instead of times: shows the last picture before and the first picture of each of these clips side by side, to judge where a cut sits before and after trimming.'),
      numbers: z.boolean().default(false).describe('Also what every frame measures. On the timeline titles and captions count too, so give moments without them.'),
    }),
    title({ assetId, clipId, at, cuts }) {
      if (cuts) return cuts.length === 1 ? 'Looking at a cut' : `Looking at ${cuts.length} cuts`;
      if (assetId) return `Looking at "${short(getProject().assets[assetId]?.name ?? 'a file', 32)}"`;
      if (clipId) return 'Looking at a clip';
      return at?.length === 1 ? `Looking at ${at[0]!.toFixed(1)} s` : 'Looking at the video';
    },
    async run({ assetId, clipId, at, from, to, count = clipId ? 3 : 9, cuts, numbers }, { signal }) {
      if (cuts) return cutsSheet(cuts, signal);
      const project = getProject();
      if (assetId) {
        const asset = project.assets[assetId];
        if (!asset) throw new ApiFailure('not_found', `There is no media "${assetId}".`, undefined, 404);
        const times = asset.kind === 'image' ? [0] : (at?.length ? at : spread(from ?? 0, Math.min(to ?? asset.duration, asset.duration), count)).map((t) => Math.min(t, Math.max(0, asset.duration - 0.05)));
        const picture = await assetSheet({ asset, mediaUrl, times, ...grid(times.length, asset.width / asset.height || 1), signal });
        const measured = numbers ? listed(times, await fileNumbers(asset, times, signal)) : '';
        return { text: (asset.kind === 'image' ? `"${asset.name}", ${asset.width}x${asset.height}.` : `"${asset.name}" at ${times.map((t) => t.toFixed(1)).join(', ')} s, left to right, top to bottom.`) + measured, pictures: [picture] };
      }
      const seq = getSequence();
      const fps = exactFps(seq.fps);
      const length = sequenceDuration(seq);
      if (!length) throw new ApiFailure('invalid', 'The timeline is empty, so there is nothing to look at.', 'Look at media with assetId.', 422);
      const clip = clipId ? findClip(seq, clipId)?.clip : undefined;
      if (clipId && !clip) throw new ApiFailure('not_found', `There is no clip "${clipId}" on the open sequence.`, undefined, 404);
      const start = from ?? (clip ? clip.start / fps : 0);
      const end = to ?? (clip ? clipEnd(clip) / fps : length / fps);
      const times = at?.length ? at : spread(start, Math.min(end, length / fps), count);
      const frames = [...new Set(times.map((t) => Math.min(length - 1, secondsToFrames(t, seq.fps))))];
      const picture = await contactSheet({ project, sequenceId: seq.id, mediaUrl, frames, ...grid(frames.length, seq.width / seq.height), signal });
      const measured = numbers ? listed(frames.map((f) => f / fps), await frameNumbers(frames, signal)) : '';
      return { text: `"${seq.name}" at ${frames.map((f) => `${(f / fps).toFixed(2)} s (${timecode(f, seq.fps)})`).join(', ')}, left to right, top to bottom.${measured}`, pictures: [picture], at: frames[0]! / fps, ...(clip ? { clipIds: [clip.id] } : {}) };
    },
  }),
  tool({
    name: 'read_colors',
    description:
      'Reads colours of a video or picture as they are in the file, before grading: at points you give, and the main ones of the whole frame. For a colour that has to stay (set_color keep), a green screen (set_clip key), or what a product really looks like, from its own picture. Look at the file first to know where the thing is.',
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
