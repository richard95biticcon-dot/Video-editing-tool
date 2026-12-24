/**
 * The list of what the brand has learned. In a project for a client it is kept with the client, so that every project for them knows it. Without
 * one it is in the brand kit of the project.
 */
import { describeLessons, lessonsOf, makeId, refusesLesson, sameLesson, withLesson, withLessons, type Lesson } from '@cutroom/core';
import { api, ApiFailure } from '../lib/api';
import { getProject, run, useProjectStore, type RunOptions } from '../state/project';

export type Keeper = 'client' | 'kit';

const listOf = (keeper: Keeper): Lesson[] => (keeper === 'client' ? useProjectStore.getState().client?.learned : getProject().brand.learned) ?? [];
/** Where a new one goes. */
const keeperNow = (): Keeper => (useProjectStore.getState().client ? 'client' : 'kit');

/** Those that hold in the open project. */
export function lessonsNow(): Lesson[] {
  const { project, client } = useProjectStore.getState();
  return project ? lessonsOf(project.brand, client) : [];
}
/** Whether a sentence is one of them, for something on the screen. */
export const useHolds = (text: string): boolean => useProjectStore(({ project, client }) => project !== null && lessonsOf(project.brand, client).some((l) => sameLesson(l.text, text)));
/** At the start of every request to Claude. */
export const houseRules = (): string => describeLessons(lessonsNow());

async function write(keeper: Keeper, learned: Lesson[], options?: RunOptions): Promise<void> {
  if (keeper === 'kit') {
    run('set_learned', { learned }, options);
    return;
  }
  const changed = await api.changeClient(useProjectStore.getState().client!.id, { learned });
  // The server tells every window, but whoever asks Claude next must not be faster than that.
  useProjectStore.setState(({ client }) => (client?.id === changed.id ? { client: changed } : {}));
}

/** The one with these words, wherever it is kept. */
const known = (text: string): { keeper: Keeper; lesson: Lesson } | undefined => (['client', 'kit'] as const).flatMap((keeper) => listOf(keeper).filter((l) => sameLesson(l.text, text)).map((lesson) => ({ keeper, lesson })))[0];

/** Why this cannot be learned, or null. `instead` holds the words of the one it takes the place of. */
export const refuses = (text: string, instead?: string): string | null => refusesLesson(lessonsNow(), text, instead && known(instead)?.lesson.id);

/** Puts one on the list, or in the place of another. */
export async function teach(text: string, instead?: string): Promise<void> {
  const old = instead ? known(instead) : undefined;
  const refused = refusesLesson(lessonsNow(), text, old?.lesson.id);
  if (refused) throw new ApiFailure('invalid', refused, undefined, 422);
  const keeper = old?.keeper ?? keeperNow();
  await write(keeper, withLesson(listOf(keeper), { id: old?.lesson.id ?? makeId('les'), text: text.trim(), at: Date.now() }));
}

/** Puts several on it in one go, and leaves out what it cannot take. In a project that keeps them itself this belongs to the edits of `options`. */
export async function teachAll(texts: readonly string[], options?: RunOptions): Promise<void> {
  const keeper = keeperNow();
  const before = listOf(keeper);
  const learned = withLessons(before, texts, lessonsNow(), (text) => ({ id: makeId('les'), text: text.trim(), at: Date.now() }));
  if (learned.length > before.length) await write(keeper, learned, options);
}

/** Other words for one of them. This is also how somebody agrees to one that came with a file. */
export const reword = (keeper: Keeper, { id }: Lesson, text: string): Promise<void> => write(keeper, withLesson(listOf(keeper), { id, text: text.trim(), at: Date.now() }));
export const forget = (keeper: Keeper, id: string): Promise<void> => write(keeper, listOf(keeper).filter((l) => l.id !== id));
export async function forgetWords(text: string): Promise<void> {
  const found = known(text);
  if (found) await forget(found.keeper, found.lesson.id);
}
/** Puts one back that was just removed. */
export const putBack = (keeper: Keeper, lesson: Lesson, index: number): Promise<void> => write(keeper, [...listOf(keeper).filter((l) => l.id !== lesson.id)].toSpliced(index, 0, lesson));
