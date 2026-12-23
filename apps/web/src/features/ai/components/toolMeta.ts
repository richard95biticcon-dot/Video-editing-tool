import { ListChecks, Magnet, PenLine, Scale, type LucideIcon } from 'lucide-react';
import type { AiToolId } from '@guild/shared/ai';

export const TOOL_ICONS: Record<AiToolId, LucideIcon> = {
  'offer-grader': Scale,
  'hook-lab': Magnet,
  'copy-critique': PenLine,
  'lesson-action-plan': ListChecks,
};

/** What each result contains, for the empty state next to the form. */
export const TOOL_RESULT_HINTS: Record<AiToolId, string> = {
  'offer-grader': 'A score for each of the four value levers, the one lever holding the offer back, fixes in order and a rewritten offer.',
  'hook-lab': 'Hooks grouped by the angle they take, the one to test first and a way to test it.',
  'copy-critique': 'A verdict, notes tied to the exact lines they are about, and a full rewrite.',
  'lesson-action-plan': 'A goal, a measure of success, ordered steps with time estimates and the first thing to do today.',
};
