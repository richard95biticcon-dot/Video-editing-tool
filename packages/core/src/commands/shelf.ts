/** Puts something from the shelf on the timeline. Styles, looks and effects need nothing of their own: they go through the edits that set them. */
import { z } from 'zod';
import type { Sequence } from '../types';
import { clone } from '../util';
import { command, invoke } from './define';
import { dropScenes } from './scenes';
import { at } from './schemas';
import { copySequence, structureCommands } from './structure';

const sequence = z.custom<Sequence>((value) => typeof value === 'object' && value !== null && Array.isArray((value as Sequence).tracks));
const paste = structureCommands.find((c) => c.name === 'paste_clips')!;

export const shelfCommands = [
  command({
    name: 'add_piece', title: 'Add saved piece', group: 'edit', ai: false,
    description: 'Puts a saved piece on the open sequence as one group: its clips, and copies of the sequences nested in it.',
    input: z.object({ from: sequence, sequences: z.record(z.string(), sequence).default({}), at, mode: z.enum(['place', 'insert', 'overwrite']).default('place') }),
    run(ctx, input) {
      // Copies, so that changing one of two uses of a piece leaves the other alone.
      const copies = new Map(Object.entries(input.sequences).map(([id, source]) => [id, copySequence(source, ctx.newId, ctx.now)]));
      const from = clone(input.from);
      for (const seq of [from, ...copies.values()]) for (const { clips } of seq.tracks) for (const clip of clips) if (clip.sequenceId) clip.sequenceId = copies.get(clip.sequenceId)?.id ?? clip.sequenceId;
      for (const copy of copies.values()) ctx.project.sequences[copy.id] = copy;
      const { newClipIds } = invoke(ctx, paste as never, { from, at: input.at, mode: input.mode } as never) as { newClipIds: string[] };
      if (newClipIds.length > 1) {
        const groupId = ctx.newId('grp');
        for (const id of newClipIds) ctx.clip(id).clip.groupId = groupId;
      }
      // In a frame of another shape, scenes were laid out as new ones.
      dropScenes(ctx, [...copies.values()].map((copy) => copy.id));
      return { newClipIds };
    },
  }),
];
