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

/** Words that have to stand on the picture of every video, such as what is in a product. */
export interface RequiredLine {
  id: string;
  text: string;
  /** How long people have to be able to read them. */
  seconds: number;
}

const EVERYWHERE = /\b(?:in|on) (?:every|all|each) (?:the )?(?:videos?|ads?|films?|clips?|spots?)\b|\b(?:every|all|each) (?:the )?(?:videos?|ads?|films?|clips?|spots?) (?:must|has to|have to|needs? to|should|shows?|carr(?:y|ies))\b|\balways (?:show|include|add|put)\b|\b(?:must|has to|have to|needs? to) be (?:readable|legible|visible|seen|shown)\b/i;
const FORBIDDEN = /\b(?:never|not|no|don'?t)\b/i;
const QUOTED = /["“„]([^"“”„]+)["“”]/g;
const COUNTED = ['one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'];
const LASTS = new RegExp(`(\\d+(?:[.,]\\d+)?|\\b(?:${COUNTED.join('|')}))\\s*(?:full\\s+)?(?:s|secs?|seconds?)\\b`, 'i');
/** Fewer words are a name, and the rule says how to write it. */
const LEAST_WORDS = 3;

/** What the rules quote word for word and want to see in every video. */
export const requiredLines = (lessons: readonly Lesson[]): RequiredLine[] => lessons.flatMap(({ id, text }) => {
  const rule = text.replace(QUOTED, '""');
  if (!EVERYWHERE.test(rule) || FORBIDDEN.test(rule.split('""')[0]!)) return [];
  const count = LASTS.exec(rule)?.[1]?.toLowerCase() ?? 'two';
  const seconds = COUNTED.indexOf(count) + 1 || Number(count.replace(',', '.'));
  return [...text.matchAll(QUOTED)].map(([, said]) => said!.trim()).filter((said) => words(said).split(' ').length >= LEAST_WORDS).map((said, i) => ({ id: i ? `${id}-${i + 1}` : id, text: said, seconds }));
});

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
