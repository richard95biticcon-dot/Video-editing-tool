/** Tools that let the copilot see: finished frames of the timeline, or moments of a media file. */
import { clipEnd, exactFps, findClip, secondsToFrames, sequenceDuration, timecode, type Asset, type Project } from '@cutroom/core';
import { assetSheet, contactSheet } from '@cutroom/engine';
import { z } from 'zod';
import { ApiFailure, mediaUrl } from '../../lib/api';
import { getProject, getSequence } from '../../state/project';
import { fileNumbers, frameNumbers } from '../colors';
import { id, short, tool } from './tool';

/** Big enough to read a caption, small enough that a sheet of twelve stays one ordinary picture. */
const SHEET = 1500;

/** As many columns as make the sheet roughly square, and cells that fill it. */
function grid(count: number, aspect: number): { columns: number; cellWidth: number } {
  const columns = Math.min(count, Math.max(1, Math.round(Math.sqrt(count / aspect))));
  const rows = Math.ceil(count / columns);
  return { columns, cellWidth: Math.round(Math.min(SHEET / columns, (SHEET / rows) * aspect, 1000)) };
}

const spread = (from: number, to: number, count: number): number[] => Array.from({ length: count }, (_, i) => from + ((to - from) * (i + 0.5)) / count);

const listed = (times: readonly number[], numbers: readonly string[]): string => `\n${numbers.map((line, i) => `${times[i]!.toFixed(2)} s: ${line}.`).join('\n')}`;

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
      numbers: z.boolean().default(false).describe('Also what every frame measures. On the timeline titles and captions count too, so give moments without them.'),
    }),
    title({ assetId, clipId, at }) {
      if (assetId) return `Looking at "${short(getProject().assets[assetId]?.name ?? 'a file', 32)}"`;
      if (clipId) return 'Looking at a clip';
      return at?.length === 1 ? `Looking at ${at[0]!.toFixed(1)} s` : 'Looking at the video';
    },
    async run({ assetId, clipId, at, from, to, count = clipId ? 3 : 9, numbers }, { signal }) {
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
];
