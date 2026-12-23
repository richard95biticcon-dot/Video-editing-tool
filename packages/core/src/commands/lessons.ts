/** What the brand has learned, as an edit. It is not offered to the copilot, which can only ask whether something should be remembered. */
import { z } from 'zod';
import { LESSON_LENGTH, MOST_LESSONS } from '../lessons';
import { command } from './define';

export const lessonCommands = [
  command({
    name: 'set_learned', title: 'What the brand has learned', group: 'library', ai: false,
    description: 'Replaces the list of what the brand has learned from corrections and decisions of the person.',
    input: z.object({ learned: z.array(z.object({ id: z.string().min(1), text: z.string().trim().min(1).max(LESSON_LENGTH), at: z.number(), unasked: z.literal(true).optional() })).max(MOST_LESSONS) }),
    run(ctx, { learned }) {
      if (learned.length) ctx.project.brand.learned = learned.map(({ unasked, ...lesson }) => ({ ...lesson, ...(unasked ? { unasked } : {}) }));
      else delete ctx.project.brand.learned;
      return { count: learned.length };
    },
  }),
];
