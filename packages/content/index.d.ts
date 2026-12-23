export type Level = 'beginner' | 'intermediate' | 'advanced';

export const LEVELS: Level[];
export const MODULES_PER_TRACK: number;
export const LESSONS_PER_MODULE: number;
export const LESSONS_PER_TRACK: number;
export const REQUIRED_SECTIONS: string[];
export const QUIZ_QUESTIONS: number;
export const QUIZ_OPTIONS: number;
export const MIN_WORDS: number;
export const MAX_WORDS: number;
export const SLUG_RE: RegExp;

export interface QuizQuestion {
  question: string;
  options: string[];
  /** index of the correct option */
  answer: number;
  why: string;
}

export interface LessonSection {
  title: string;
  content: string;
  /** word count of `content`, set by parseLesson for every section except the quiz */
  words?: number;
}

export interface ParsedLesson {
  meta: Record<string, unknown>;
  /** lesson body as markdown, without the quiz section */
  markdown: string;
  preamble: string;
  hasH1: boolean;
  unclosedFence: boolean;
  sections: LessonSection[];
  quiz: QuizQuestion[];
  wordCount: number;
  minutes: number;
  errors: string[];
}

export interface CurriculumLesson {
  slug: string;
  title: string;
  level: Level;
  objective: string;
  baseline: string;
  upgrade: string;
  /** Slugs this lesson had before it was renamed; members' progress, notes and XP follow them to the current slug. */
  formerSlugs?: string[];
}

export interface CurriculumModule {
  number: number;
  title: string;
  description: string;
  lessons: CurriculumLesson[];
}

export interface Curriculum {
  track: string;
  overview: string;
  outcomes: string[];
  modules: CurriculumModule[];
}

export interface PlannedLesson extends CurriculumLesson {
  module: number;
  order: number;
}

export function parseFrontmatter(text: string): { meta: Record<string, unknown>; body: string; errors: string[] };
export function splitSections(body: string): { preamble: string; hasH1: boolean; unclosedFence: boolean; sections: LessonSection[] };
export function parseQuiz(content: string, errors?: string[]): QuizQuestion[];
export function countWords(markdown: string): number;
export function parseLesson(text: string): ParsedLesson;
export function validateLesson(
  lesson: ParsedLesson,
  opts?: { relPath?: string; trackIds?: Iterable<string>; curriculum?: Curriculum },
): string[];
export function validateCurriculum(cur: unknown, trackId: string): string[];
/** The author's check of the "formerSlugs" of renamed lessons; the loader ignores a mistaken one instead of failing. */
export function validateFormerSlugs(cur: unknown): string[];
export function plannedLessons(cur: Curriculum): PlannedLesson[];
