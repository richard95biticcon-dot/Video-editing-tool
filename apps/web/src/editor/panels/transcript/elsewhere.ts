/** A sentence that was cut out of one video can still be said in others: in the clips of an episode, in every version of an ad. */
import { saidOn, type Said } from '@cutroom/core';
import { list, plural } from '../../../lib/format';
import { toast } from '../../../state/app';
import { getProject, run, undo, useProjectStore } from '../../../state/project';

/** Fewer words, such as an "um" or a "you know", are cut out for the sound of it and not for what they say. */
const TELLING = 4;

const wordsOf = (said: readonly Said[]): number => said.reduce((sum, { from, to }) => sum + to - from + 1, 0);

/** The names of the timelines on which this is heard. The open one comes last, as "this one". */
export function videosSaying(said: readonly Said[]): string[] {
  const project = getProject();
  if (Object.keys(project.sequences).length < 2) return [];
  const found = saidOn(project, said, useProjectStore.getState().transcripts).map(({ seq }) => seq);
  return [...found.filter((s) => s.id !== project.activeSequenceId).map((s) => s.name), ...found.filter((s) => s.id === project.activeSequenceId).map(() => 'this one')];
}

const some = (names: readonly string[]): string => list(names.length > 5 ? [...names.slice(0, 4), `${names.length - 4} more`] : names);

/** Out of every video at once. */
export function cutEverywhere(said: readonly Said[]): boolean {
  const done = run('cut_words', { words: [...said], everywhere: true });
  if (!done) return false;
  const names = (done.output.timelines ?? []).map((t) => t.name);
  toast(`Cut out of ${names.length === 1 ? `"${names[0]!}"` : plural(names.length, 'video')}.`, { tone: 'ok', ...(names.length > 1 ? { detail: `${some(names)}.` } : {}), action: { label: 'Undo', run: undo } });
  return true;
}

/** After a sentence was cut out: where else it is still said, with a way to cut it out there too. False when there is nothing to tell. */
export function tellStillSaid(said: readonly Said[]): boolean {
  const names = wordsOf(said) < TELLING ? [] : videosSaying(said);
  if (!names.length) return false;
  const [only] = names;
  toast(names.length > 1 ? `Cut out here. It is still said in ${plural(names.length, 'other video')}.` : only === 'this one' ? 'Cut out, but it is said once more in this video.' : `Cut out here. It is still said in "${only!}".`, {
    ...(names.length > 1 ? { detail: `${some(names)}.` } : {}), life: 14_000, action: { label: names.length === 1 && only !== 'this one' ? 'Cut it out there too' : 'Cut it out everywhere', run: () => cutEverywhere(said) },
  });
  return true;
}
