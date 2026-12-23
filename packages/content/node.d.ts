import type { Curriculum, Level, PlannedLesson, QuizQuestion } from './index.js';

export interface TrackCategory {
  id: string;
  title: string;
}

export interface TrackDefinition {
  id: string;
  title: string;
  category: string;
  tagline: string;
  scope: string;
  thinkers: string[];
}

export interface LoadedLesson {
  /** "<track>/<slug>" */
  id: string;
  track: string;
  slug: string;
  title: string;
  module: number;
  order: number;
  level: Level;
  summary: string;
  objectives: string[];
  buildsOn: string[];
  tags: string[];
  updated: string;
  minutes: number;
  wordCount: number;
  /** lesson body as markdown, without the quiz */
  markdown: string;
  quiz: QuizQuestion[];
}

export interface LoadedTrack extends TrackDefinition {
  curriculum: Curriculum | null;
  planned: PlannedLesson[];
  lessons: LoadedLesson[];
}

export interface ContentProblem {
  file: string;
  errors: string[];
}

export function readTracks(contentDir: string): { categories: TrackCategory[]; tracks: TrackDefinition[] };
export function readCurriculum(
  contentDir: string,
  trackId: string,
): { curriculum: Curriculum | null; errors: string[]; exists: boolean };
export function listLessonFiles(contentDir: string, trackId: string): string[];
export function readLesson(
  file: string,
  opts?: { trackIds?: Iterable<string>; curriculum?: Curriculum },
): { file: string; errors: string[]; lesson: LoadedLesson };
/** One track with its curriculum and valid lessons; `loadContent` is this for every track of tracks.json. */
export function loadTrack(
  contentDir: string,
  track: TrackDefinition,
  trackIds: Iterable<string>,
): { track: LoadedTrack; problems: ContentProblem[] };
export function loadContent(contentDir: string): {
  categories: TrackCategory[];
  tracks: LoadedTrack[];
  lessons: LoadedLesson[];
  problems: ContentProblem[];
};
