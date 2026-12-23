/**
 * The eight parts every lesson has, in reading order. The names and what each part must do come from
 * the library's own writing standard (content/LESSON_FORMAT.md), so the public pages describe the
 * product exactly as it is.
 */
export const LESSON_PARTS: ReadonlyArray<{ name: string; job: string }> = [
  { name: 'The Core Idea', job: 'The single idea, and why it matters. No warm-up.' },
  { name: 'The Baseline', job: 'What the original thinker teaches, explained accurately and credited.' },
  { name: 'The Upgrade', job: 'The improved version. This is the reason the lesson exists.' },
  { name: 'How to Apply It', job: 'Concrete steps you can follow today.' },
  { name: 'Worked Example', job: 'One realistic business taken through the steps.' },
  { name: 'Common Mistakes', job: 'What goes wrong, and what to do instead.' },
  { name: 'Action Step', job: 'One 15-minute task that produces something you can use.' },
  { name: 'Quiz', job: 'Three questions that test judgment, not trivia.' },
];

/** Minutes the action step of a lesson is written to take. */
export const ACTION_STEP_MINUTES = 15;
