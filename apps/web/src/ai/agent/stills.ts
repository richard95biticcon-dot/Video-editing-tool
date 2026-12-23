/** Keeping frames, so that later ones can be compared with them and clips matched to them. The person finds them under the preview. */
import { exactFps, secondsToFrames, sequenceDuration } from '@cutroom/core';
import { z } from 'zod';
import { keepFrame } from '../../editor/preview/still';
import { ApiFailure } from '../../lib/api';
import { getSequence } from '../../state/project';
import { currentFrame } from '../../state/transport';
import { tool } from './tool';

export const stillTools = [
  tool({
    name: 'keep_still',
    changes: true,
    description: 'Keeps frames of the open sequence as reference stills: pictures in the library that later frames are compared with and clips are matched to. Keep one before you change a look the person liked, or of the shot that others should look like. After that match_color with likeAssetId gives clips its colours, show with stillId lays it over the preview for the person, and look with assetId shows it to you.',
    input: z.object({ at: z.array(z.number().min(0)).min(1).max(12).optional().describe('Seconds on the timeline. Left out: the frame at the playhead.') }),
    title: ({ at }) => (at && at.length > 1 ? `Keeping ${at.length} stills` : 'Keeping a still'),
    async run({ at }, { signal }) {
      const seq = getSequence();
      const last = sequenceDuration(seq) - 1;
      if (last < 0) throw new ApiFailure('invalid', 'The timeline is empty, so there is no frame to keep.', 'A picture of the library can be kept with set_asset and still: true.', 422);
      const frames = [...new Set((at?.map((t) => secondsToFrames(t, seq.fps)) ?? [currentFrame()]).map((frame) => Math.min(last, frame)))];
      const kept: string[] = [];
      for (const frame of frames) {
        signal.throwIfAborted();
        const made = await keepFrame(frame);
        if (!made) throw new ApiFailure('conflict', 'Another project was opened in the meantime.', 'The frames that were kept are in the project they were taken from.', 409);
        kept.push(`${made.id} at ${(frame / exactFps(seq.fps)).toFixed(2)} s`);
      }
      return { text: `Kept: ${kept.join(', ')}.`, at: frames[0]! / exactFps(seq.fps) };
    },
  }),
];
