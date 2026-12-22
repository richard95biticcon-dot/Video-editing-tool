/** Tools for getting around: showing the person something, switching screens, taking everything back. */
import { findClip, secondsToFrames } from '@cutroom/core';
import { z } from 'zod';
import { ApiFailure } from '../../lib/api';
import { go, projectPath } from '../../lib/router';
import { getProject, getSequence, run, select } from '../../state/project';
import { seek } from '../../state/transport';
import { openExport, showInLibrary } from '../../state/view';
import { id, tool } from './tool';

export const aroundTools = [
  tool({
    name: 'show',
    description: 'Shows the person something in the app: moves the playhead, selects clips, opens a sequence, points out a file in the library, or switches between the timeline (edit) and the studios (ads, clips). Changes nothing in the video.',
    input: z.object({
      sequenceId: id.optional(),
      at: z.number().min(0).optional().describe('Seconds on the timeline.'),
      clipIds: z.array(id).max(50).optional(),
      assetId: id.optional(),
      screen: z.enum(['edit', 'ads', 'clips']).optional(),
    }),
    title: ({ screen, clipIds, assetId }) => (assetId ? 'Pointing out a file' : clipIds?.length ? 'Selecting clips' : screen ? 'Switching screens' : 'Moving to the right place'),
    run({ sequenceId, at, clipIds, assetId, screen }) {
      if (sequenceId && sequenceId !== getSequence().id) run('activate_sequence', { sequenceId }, { actor: 'ai', strict: true });
      const seq = getSequence();
      const missing = clipIds?.find((clipId) => !findClip(seq, clipId));
      if (missing) throw new ApiFailure('not_found', `There is no clip "${missing}" on the open sequence.`, undefined, 404);
      if (screen) go(projectPath(getProject().id, screen));
      if (clipIds) select(clipIds);
      if (at !== undefined) seek(secondsToFrames(at, seq.fps));
      else if (clipIds?.length) seek(findClip(seq, clipIds[0]!)!.clip.start);
      if (assetId) {
        if (!getProject().assets[assetId]) throw new ApiFailure('not_found', `There is no media "${assetId}".`, undefined, 404);
        showInLibrary(assetId);
      }
      return { text: 'Shown.', ...(clipIds ? { clipIds } : {}), ...(at === undefined ? {} : { at }) };
    },
  }),

  tool({
    name: 'open_export',
    description: 'Opens the export window for the person, for the open sequence or for several at once. They choose the settings and start it; you cannot export by yourself.',
    input: z.object({ sequenceIds: z.array(id).max(200).optional() }),
    title: () => 'Opening the export window',
    run({ sequenceIds }) {
      const { sequences } = getProject();
      const missing = sequenceIds?.find((s) => !sequences[s]);
      if (missing) throw new ApiFailure('not_found', `There is no sequence "${missing}".`, undefined, 404);
      openExport(sequenceIds);
      return 'The export window is open.';
    },
  }),

  tool({
    name: 'start_over',
    description: 'Takes back everything you changed since the last message of the person, all at once. Use it when an approach did not work and you want to begin again from how it was.',
    input: z.object({}),
    title: () => 'Taking my changes back',
    run: (_, { startOver }) => (startOver() ? 'Everything you changed in this reply is undone.' : 'There is nothing to take back, or the person has edited since, so it was left alone.'),
  }),
];
