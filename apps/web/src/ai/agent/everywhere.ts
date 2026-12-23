/** A tool for the same edits on several timelines, without opening one after the other. */
import { checkedInput } from '@cutroom/core';
import { z } from 'zod';
import { ApiFailure } from '../../lib/api';
import { plural } from '../../lib/format';
import { editCalled, editEach, meant } from './edits';
import { id, sequenceCalled, tool } from './tool';

export const everywhereTools = [
  tool({
    name: 'edit_sequences',
    changes: true,
    description:
      'Makes the same edits on several sequences at once: all clips, all ads, every version. For captions, titles, colours, music, pace, shape and whatever else should be the same in each of them. Opens none of them. Leave out ids of clips and tracks, which every sequence has its own of: an edit with clipIds works by itself on any sequence, and on several at once. What was changed in one ad goes into the others with update_versions, and the look of one finished clip into the others with hand_on_look.',
    input: z.object({
      sequenceIds: z.array(id).min(1).max(60),
      edits: z.array(z.object({ name: z.string().describe('Of the edit, such as set_caption_style.'), input: z.record(z.string(), z.unknown()).describe('What that tool takes.') })).min(1).max(12).describe('In this order on each of them.'),
    }),
    title: ({ sequenceIds }) => `Changing ${plural(sequenceIds.length, 'timeline')}`,
    async run({ sequenceIds, edits }, hands) {
      const seqs = [...new Set(sequenceIds)].map(sequenceCalled);
      const steps = edits.map(({ name, input }) => {
        const def = editCalled(name);
        if (!def) throw new ApiFailure('invalid', `"${name}" is none of the edits of a timeline.`, 'Call other tools by themselves.', 422);
        checkedInput(def, meant(def.input, input));
        return { def, input };
      });
      return editEach(seqs.map((seq) => ({ seq, steps })), hands);
    },
  }),
];
