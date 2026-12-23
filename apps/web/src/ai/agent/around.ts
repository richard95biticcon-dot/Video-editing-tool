/** Tools between Claude and the person: a plan to agree on, showing something, switching screens, taking everything back. */
import { findClip, secondsToFrames } from '@cutroom/core';
import { z } from 'zod';
import { READY } from '../../editor/layouts/ready';
import { chooseLayout, layoutCalled, useLayouts } from '../../editor/layouts/store';
import { showSource } from '../../editor/sourceLink';
import { openAccountSheet } from '../../export/filling';
import { closeStills, openStills } from '../../editor/stills/store';
import { ApiFailure } from '../../lib/api';
import { go, projectPath } from '../../lib/router';
import { getProject, getSequence, run, select } from '../../state/project';
import { seek } from '../../state/transport';
import { openExport, showInLibrary } from '../../state/view';
import { id, tool, type Plan } from './tool';

export const aroundTools = [
  tool({
    name: 'propose_plan',
    description: 'Shows the person a short plan and waits for their yes. Call it when the <editor> block says they want a plan first, once you have read and looked enough to be specific. Also call it before work that would throw away much of what they made. Otherwise just do what was asked.',
    input: z.object({
      title: z.string().min(1).max(80).describe('What they will have at the end, e.g. "A 20 second version with a stronger opening".'),
      steps: z.array(z.string().min(1).max(240)).min(1).max(12).describe('What you will change, in order, one plain sentence each. Name moments as [12.4s] and say what goes, what stays and what you make.'),
      cost: z.string().max(120).optional().describe('What generated media will roughly cost, if there is any.'),
    }),
    title: () => 'Showing you the plan',
    async run(plan, { propose }) {
      const { yes, wish } = await propose(plan as Plan);
      if (yes) return 'They agreed. Carry out the plan now.';
      return wish ? `They have not agreed yet. They answered:\n${wish}` : 'They said no to this plan. Change nothing. Ask in one sentence what they would like instead, and end your reply.';
    },
  }),

  tool({
    name: 'show',
    description: 'Shows the person something in the app: moves the playhead, selects clips, opens a sequence, points out a file in the library, lays a still over the preview, arranges the panels, or switches between the timeline (edit) and the studios (ads, clips). Changes nothing in the video.',
    input: z.object({
      sequenceId: id.optional(),
      at: z.number().min(0).optional().describe('Seconds on the timeline.'),
      clipIds: z.array(id).max(50).optional(),
      assetId: id.optional(),
      sourceAt: z.number().min(0).optional().describe('With assetId: opens the file in the source viewer at this second of the file, for "show me the original of this shot" or "where in the recording is that".'),
      stillId: id.nullable().optional().describe('A reference still or another picture of the library: lays it over the left half of the preview with a line to drag, so that the person can compare it with the frame at the playhead as it is now. null takes it away.'),
      screen: z.enum(['edit', 'ads', 'clips']).optional(),
      layout: z.string().max(60).optional().describe('Arranges the panels of the editor: cut, words, colour, sound or review, or the name of a layout the person saved. Only when they ask for it.'),
    }),
    title: ({ screen, clipIds, assetId, stillId, layout }) => (stillId ? 'Laying a still over the preview' : assetId ? 'Pointing out a file' : clipIds?.length ? 'Selecting clips' : layout ? 'Arranging the panels' : screen ? 'Switching screens' : 'Moving to the right place'),
    run({ sequenceId, at, clipIds, assetId, sourceAt, stillId, screen, layout }) {
      const arranged = layout && layoutCalled(layout);
      if (layout && !arranged) throw new ApiFailure('not_found', `There is no layout "${layout}".`, `There is: ${[...READY.map((l) => l.id), ...useLayouts.getState().own.map((l) => l.name)].join(', ')}.`, 404);
      if (stillId && getProject().assets[stillId]?.kind !== 'image') throw new ApiFailure('not_found', `There is no picture "${stillId}" in the library.`, 'keep_still makes one of a frame, and get_library lists those that are there.', 404);
      if (sequenceId && sequenceId !== getSequence().id) run('activate_sequence', { sequenceId }, { actor: 'ai', strict: true });
      const seq = getSequence();
      const missing = clipIds?.find((clipId) => !findClip(seq, clipId));
      if (missing) throw new ApiFailure('not_found', `There is no clip "${missing}" on the open sequence.`, undefined, 404);
      if (screen || arranged) go(projectPath(getProject().id, screen ?? 'edit'));
      if (arranged) chooseLayout(arranged);
      if (clipIds) select(clipIds);
      if (at !== undefined) seek(secondsToFrames(at, seq.fps));
      else if (clipIds?.length) seek(findClip(seq, clipIds[0]!)!.clip.start);
      if (assetId) {
        const asset = getProject().assets[assetId];
        if (!asset) throw new ApiFailure('not_found', `There is no media "${assetId}".`, undefined, 404);
        if (sourceAt === undefined || asset.status !== 'ready' || !['video', 'audio', 'image'].includes(asset.kind)) showInLibrary(assetId);
        else {
          go(projectPath(getProject().id, 'edit'));
          showSource(assetId, Math.min(sourceAt, asset.duration));
        }
      }
      if (stillId === null) closeStills();
      else if (stillId) {
        go(projectPath(getProject().id, 'edit'));
        openStills(stillId);
      }
      return { text: 'Shown.', ...(clipIds ? { clipIds } : {}), ...(at === undefined ? {} : { at }) };
    },
  }),

  tool({
    name: 'open_export',
    description: 'Opens the export window for the person, for the open sequence or for several at once. They choose the settings and start it. To write a file yourself when they ask for one, use export_video.',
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
    name: 'open_account_sheet',
    description: 'Opens the page on which finished ads are put into the sheet of an ad account (Meta, TikTok and others), to import many of them there at once. The person brings the sheet that their account exported, with one ad in it that is set up the way they want. Names, texts, addresses and videos are filled in, and the new ads start paused. Export the ads first, and write their post texts with set_sequence. Nothing here can send ads to an account by itself.',
    input: z.object({}),
    title: () => 'Opening the page for the ad account',
    run() {
      openAccountSheet();
      return 'The page is open. The person drops the sheet of their account there and saves it with the new ads.';
    },
  }),

  tool({
    name: 'start_over',
    description: 'Takes back everything you changed since the last message of the person, all at once. Use it when an approach did not work and you want to begin again from how it was.',
    input: z.object({}),
    title: () => 'Taking my changes back',
    run: (_, { startOver }) => (startOver() ? 'Everything you changed for this request is undone.' : 'There is nothing to take back, or the person has edited since, so it was left alone.'),
  }),
];
