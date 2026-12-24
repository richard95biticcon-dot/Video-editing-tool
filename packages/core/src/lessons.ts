/**
 * What a brand has learned: a sentence for each thing somebody corrected or decided. Every request to Claude reads them as rules, so only a
 * person puts one here. What came along with a file waits until somebody has agreed to it.
 */
import type { BrandKit, Lesson, Project } from './types';
import { plain } from './util';

export const LESSON_LENGTH = 240;
/** Each one is read with every request, and nobody keeps an overview of more. */
export const MOST_LESSONS = 60;

type Has = { learned?: Lesson[] | undefined } | null | undefined;

const words = (text: string): string => plain(text).replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
/** "Never say cheap" and "never say "cheap"." are one rule. */
export const sameLesson = (a: string, b: string): boolean => words(a) === words(b);

/** Those that hold: first what is kept for the client, then what only this brand kit knows. */
export function lessonsOf(brand: Pick<BrandKit, 'learned'>, client: Has): Lesson[] {
  const own = client?.learned ?? [];
  return [...own, ...(brand.learned ?? []).filter((l) => !own.some((o) => sameLesson(o.text, l.text)))].filter((l) => !l.unasked);
}

/** Why a sentence cannot be put on the list, or null. `except` is the one it takes the place of. */
export function refusesLesson(list: readonly Lesson[], text: string, except?: string): string | null {
  const others = list.filter((l) => l.id !== except);
  if (!words(text)) return 'Write down what should hold first.';
  if (others.some((l) => sameLesson(l.text, text))) return 'It is on the list already.';
  return others.length >= MOST_LESSONS ? `There are ${MOST_LESSONS} already, which is the most. Remove one that no longer matters.` : null;
}

/** The list with this one on it. One with the same id is replaced and stays where it is. */
export const withLesson = (list: readonly Lesson[], lesson: Lesson): Lesson[] => (list.some((l) => l.id === lesson.id) ? list.map((l) => (l.id === lesson.id ? lesson : l)) : [...list, lesson]);

/** The list with all of these on it that can be learned. `known` holds what counts already, wherever it is kept, so that nothing is on it twice. */
export const withLessons = (list: readonly Lesson[], texts: readonly string[], known: readonly Lesson[], made: (text: string) => Lesson): Lesson[] =>
  texts.reduce<Lesson[]>((all, text) => (refusesLesson([...known.filter((l) => !all.includes(l)), ...all], text) ? all : [...all, made(text)]), [...list]);

/** As the start of a request to Claude. Empty when there is nothing to say. */
export function describeLessons(lessons: readonly Lesson[]): string {
  if (!lessons.length) return '';
  // On one line each, and without a way to end the block early.
  const lines = lessons.map(({ text }) => `- ${text.replace(/\s+/g, ' ').replace(/</g, '‹').trim()}`);
  return `<house_rules>\nWhat the person corrected or decided earlier about this brand. Keep to it in everything that is written, cut or designed for it:\n${lines.join('\n')}\nIf the request asks for something else, the request wins.\n</house_rules>`;
}

/** For a project that arrives as a file: somebody else may have written its rules, so none of them holds until a person here says so. */
export const unasked = <P extends Pick<Project, 'brand'>>(project: P): P => {
  const { learned } = project.brand;
  return learned ? { ...project, brand: { ...project.brand, learned: learned.map((l) => ({ ...l, unasked: true as const })) } } : project;
};
