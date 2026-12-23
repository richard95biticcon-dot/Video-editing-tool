/** Tools for doing earlier edits again on other clips, and for keeping several of them as a macro. Only edits can be repeated, so nothing here ever costs money. */
import { allClips, needsClips, rehearse, repeatable, stepWords, type SavedStep } from '@cutroom/core';
import { z } from 'zod';
import { ApiFailure } from '../../lib/api';
import { plural } from '../../lib/format';
import { firstKey, macrosHere, printedKey } from '../../macros';
import { rowsOf, stepsOf, type Row } from '../../macros/rows';
import { macroDraft, putOnShelf } from '../../shelf/actions';
import { savedAs } from '../../shelf/store';
import { getProject, getSequence, takeOver, useProjectStore } from '../../state/project';
import { material } from '../claude';
import { id, tool, type Answer, type Hands } from './tool';

const history = () => useProjectStore.getState().history.past;
const editIds = z.array(z.string().min(1).max(40)).min(1).max(100);

/** All of the steps on all of the clips, or nothing and the reasons. */
export function doSteps(title: string, steps: readonly SavedStep[], clipIds: readonly string[], { how }: Hands, at?: number): Answer {
  if (needsClips(steps, at) && !clipIds.length) throw new ApiFailure('invalid', 'Say which clips it should be done on: clipIds is missing.', undefined, 422);
  const tried = rehearse(getProject(), steps, clipIds, { actor: 'ai', transcripts: useProjectStore.getState().transcripts }, at);
  if (tried.problems.length) {
    const reasons = tried.problems.slice(0, 12).map(({ step, clipId, why }) => `${stepWords(step).title}${clipId ? ` on ${clipId}` : ''}: ${why}`);
    throw new ApiFailure('invalid', `Nothing was changed, because not every step suits every clip. ${reasons.join(' ')}`, 'Call it again without the clips it does not suit, or make the change with the edit itself.', 422);
  }
  if (!tried.patches.length) return { text: 'Nothing changed: those clips have all of it already.' };
  const known = new Set(allClips(getSequence()).map(({ clip }) => clip.id));
  takeOver(title, tried, how);
  const added = allClips(getSequence()).flatMap(({ clip }) => (known.has(clip.id) ? [] : [clip.id]));
  return { text: [`Done: ${plural(steps.length, 'step')}${clipIds.length ? ` on ${plural(clipIds.length, 'clip')}` : ''}.${added.length ? ` New clips: ${added.join(', ')}.` : ''}`, ...tried.notes.map((note) => `Note: ${note}`)].join('\n'), clipIds: [...clipIds, ...added] };
}

function chosen(edits: readonly string[]): { rows: Row[]; steps: SavedStep[] } {
  const rows = rowsOf(history());
  const missing = edits.filter((key) => !rows.some((row) => row.key === key));
  if (missing.length) throw new ApiFailure('not_found', `There is no edit ${missing.join(', ')}.`, 'get_last_edits lists them.', 404);
  const { steps, why } = stepsOf(rows, new Set(edits));
  if (why.size) throw new ApiFailure('invalid', [...why].map(([key, reason]) => `${key} cannot be done anywhere else: ${reason}`).join(' '), 'Leave those out.', 422);
  return { rows, steps };
}

export const macroTools = [
  tool({
    name: 'get_last_edits',
    description: 'Lists the last edits of this project, by the person and by you, with their settings, the clips they were made on, and whether they can be done again on other clips. Call it when the person says "do the same to these", "like I just did" or "make a macro of that".',
    input: z.object({ count: z.number().int().min(1).max(100).default(30) }),
    title: () => 'Looking at the last edits',
    run({ count }) {
      const rows = rowsOf(history()).slice(-count);
      if (!rows.length) return 'Nothing has been edited since this project was opened.';
      return material('last edits', rows.map((row) => `${row.key}: ${row.title}${row.detail ? ` (${row.detail})` : ''}${row.on ? `, on ${row.on}` : ''}${row.ai ? ', by you' : ''}${row.why ? `. Only for where it was made: ${row.why}` : ''}`).join('\n'));
    },
  }),

  tool({
    name: 'repeat_edits',
    description: 'Does earlier edits again, with the same settings, on other clips of the open sequence: the last one, or those from get_last_edits in the order they were made. Trims are repeated as the same length, moments as the same time after the start of a clip. Either all of it is done or nothing, and then it says which clip it does not suit and why. Only edits can be repeated, never something that was generated.',
    input: z.object({
      clipIds: z.array(id).max(500).default([]).describe('Where to do it. May stay empty for edits that are about the whole sequence.'),
      edits: editIds.optional().describe('Ids from get_last_edits. Left out: the newest edit that you did not make for this request.'),
    }),
    changes: true,
    title: ({ edits, clipIds }) => `Doing ${edits && edits.length > 1 ? plural(edits.length, 'edit') : 'an edit'} again${clipIds.length ? ` on ${plural(clipIds.length, 'clip')}` : ''}`,
    run({ clipIds, edits }, hands) {
      if (edits) return doSteps('The same again', chosen(edits).steps, clipIds, hands);
      const last = history().filter((entry) => !entry.group || entry.group !== hands.how.group).at(-1);
      if (!last) throw new ApiFailure('not_found', 'There is no earlier edit to repeat.', undefined, 404);
      const found = repeatable(last);
      if ('why' in found) throw new ApiFailure('invalid', `The last edit was "${last.title}". ${found.why}`, 'get_last_edits lists the ones before.', 422);
      return doSteps(`${last.title}, again`, found.steps, clipIds, hands);
    },
  }),

  tool({
    name: 'save_macro',
    description: 'Keeps several earlier edits under a name as a macro, so that the person can run them again on any clip, in any project, with a key, from the menu of a clip or from the search. Only when they ask for it. Make the edits on one clip first, then save those. use_from_shelf runs one.',
    input: z.object({
      name: z.string().trim().min(1).max(120).describe('Short, the way the person would look for it.'), edits: editIds.describe('Ids from get_last_edits. They run in the order they were made.'),
      note: z.string().max(2000).optional().describe('What it is good for, in their words.'), replace: z.boolean().optional().describe('Takes the place of the one with this name. Only if they said so.'),
    }),
    title: ({ name }) => `Saving the macro "${name}"`,
    async run({ name, edits, note = '', replace = false }) {
      const { steps } = chosen(edits);
      const { client } = useProjectStore.getState();
      const old = replace ? savedAs('macro', name, client?.id ?? null) : undefined;
      const item = await putOnShelf(macroDraft(name, { steps }), { name, note, replace });
      firstKey(item.id, old?.id, macrosHere());
      const key = printedKey(item.id);
      return `Saved as the macro "${item.name}" with ${plural(steps.length, 'step')}${client ? ` for ${client.name}` : ''}. They can run it from the menu of a clip${key ? `, with ${key}` : ''} or from the search.`;
    },
  }),
];
