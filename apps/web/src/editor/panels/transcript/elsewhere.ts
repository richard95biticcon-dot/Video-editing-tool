/** A sentence that was cut out of one video can still be said in others: in the clips of an episode, in every version of an ad. */
import { saidOn, type Said } from '@cutroom/core';
import { list, plural } from '../../../lib/format';
import { showError, toast } from '../../../state/app';
import { getProject, run, undo, useProjectStore } from '../../../state/project';

/** Fewer words, such as an "um" or a "you know", are cut out for the sound of it and not for what they say. */
const TELLING = 4;

const wordsOf = (said: readonly Said[]): number => said.reduce((sum, { from, to }) => sum + to - from + 1, 0);

interface Saying {
  /** The names of the timelines on which this is heard. The open one comes last, as "this one". */
  names: string[];
  /** On so many of them it cannot be cut out, because the film or the voice is locked. */
  locked: number;
}

export function videosSaying(said: readonly Said[]): Saying {
  const project = getProject();
  if (Object.keys(project.sequences).length < 2) return { names: [], locked: 0 };
  const found = saidOn(project, said, useProjectStore.getState().transcripts);
  const [here, others] = [found.filter(({ seq }) => seq.id === project.activeSequenceId), found.filter(({ seq }) => seq.id !== project.activeSequenceId)];
  return { names: [...others.map(({ seq }) => seq.name), ...here.map(() => 'this one')], locked: found.filter((f) => f.held).length };
}

const some = (names: readonly string[]): string => list(names.length > 5 ? [...names.slice(0, 4), `${names.length - 4} more`] : names);

/** Out of every video at once. */
export function cutEverywhere(said: readonly Said[]): boolean {
  try {
    const { output: { timelines = [] }, notes } = run('cut_words', { words: [...said], everywhere: true }, { strict: true })!;
    const names = timelines.map((t) => t.name);
    const detail = [names.length > 1 && `${some(names)}.`, ...notes].filter(Boolean).join(' ');
    toast(`Cut out of ${names.length === 1 ? `"${names[0]!}"` : plural(names.length, 'video')}.`, { tone: 'ok', ...(detail && { detail }), action: { label: 'Undo', run: undo } });
    return true;
  } catch (error) {
    showError(error);
    return false;
  }
}

/** After a sentence was cut out: where else it is still said, with a way to cut it out there too. False when there is nothing to tell. */
export function tellStillSaid(said: readonly Said[]): boolean {
  const { names, locked } = wordsOf(said) < TELLING ? { names: [], locked: 0 } : videosSaying(said);
  if (!names.length) return false;
  const [only] = names;
  const why = !locked ? '' : locked < names.length ? `The film or the voice is locked in ${locked} of them.` : `The film or the voice is locked there. Unlock it to cut that out as well.`;
  const detail = [names.length > 1 && `${some(names)}.`, why].filter(Boolean).join(' ');
  toast(names.length > 1 ? `Cut out here. It is still said in ${plural(names.length, 'other video')}.` : only === 'this one' ? 'Cut out, but it is said once more in this video.' : `Cut out here. It is still said in "${only!}".`, {
    ...(detail && { detail }), life: 14_000,
    ...(locked < names.length && { action: { label: names.length === 1 && only !== 'this one' ? 'Cut it out there too' : 'Cut it out everywhere', run: () => cutEverywhere(said) } }),
  });
  return true;
}
