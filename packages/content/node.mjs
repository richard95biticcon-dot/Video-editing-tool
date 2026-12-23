// @ts-check
/** Node-only helpers that read the content directory from disk. */
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { parseLesson, plannedLessons, validateCurriculum, validateLesson } from './index.mjs';

/** @param {string} contentDir */
export function readTracks(contentDir) {
  return JSON.parse(readFileSync(join(contentDir, 'tracks.json'), 'utf8'));
}

/**
 * @param {string} contentDir
 * @param {string} trackId
 * @returns {{ curriculum: any | null, errors: string[], exists: boolean }}
 */
export function readCurriculum(contentDir, trackId) {
  const file = join(contentDir, 'curriculum', `${trackId}.json`);
  if (!existsSync(file)) return { curriculum: null, errors: [], exists: false };
  try {
    const curriculum = JSON.parse(readFileSync(file, 'utf8'));
    const errors = validateCurriculum(curriculum, trackId);
    return { curriculum: errors.length ? null : curriculum, errors, exists: true };
  } catch (err) {
    return { curriculum: null, errors: [`invalid JSON: ${/** @type {Error} */ (err).message}`], exists: true };
  }
}

/**
 * @param {string} contentDir
 * @param {string} trackId
 * @returns {string[]} absolute paths of the lesson markdown files of one track
 */
export function listLessonFiles(contentDir, trackId) {
  const dir = join(contentDir, 'lessons', trackId);
  if (!existsSync(dir)) return [];
  return readdirSync(dir)
    .filter((f) => f.endsWith('.md'))
    .sort()
    .map((f) => join(dir, f));
}

/**
 * Reads and validates one lesson file.
 * @param {string} file absolute path
 * @param {{ trackIds?: Iterable<string>, curriculum?: any }} [opts]
 */
export function readLesson(file, opts = {}) {
  const parts = file.replace(/\\/g, '/').split('/');
  const relPath = parts.slice(-2).join('/');
  const parsed = parseLesson(readFileSync(file, 'utf8'));
  const errors = validateLesson(parsed, { relPath, trackIds: opts.trackIds, curriculum: opts.curriculum });
  const m = parsed.meta;
  return {
    file,
    errors,
    lesson: {
      id: String(m.id ?? relPath.replace(/\.md$/, '')),
      track: String(m.track ?? parts[parts.length - 2]),
      slug: String(m.id ?? '').split('/')[1] ?? parts[parts.length - 1].replace(/\.md$/, ''),
      title: String(m.title ?? ''),
      module: Number(m.module ?? 0),
      order: Number(m.order ?? 0),
      level: String(m.level ?? ''),
      summary: String(m.summary ?? ''),
      objectives: Array.isArray(m.objectives) ? m.objectives.map(String) : [],
      buildsOn: Array.isArray(m.builds_on) ? m.builds_on.map(String) : [],
      tags: Array.isArray(m.tags) ? m.tags.map(String) : [],
      updated: String(m.updated ?? ''),
      minutes: parsed.minutes,
      wordCount: parsed.wordCount,
      markdown: parsed.markdown,
      quiz: parsed.quiz,
    },
  };
}

/**
 * Loads one track: its curriculum and every lesson file. Invalid lessons are left out of `lessons` and
 * reported in `problems`. A caller that must stay responsive (a server reloading the library while it serves
 * requests) loads track by track and yields in between; `loadContent` does all of them in one go.
 * @param {string} contentDir
 * @param {any} track one entry of tracks.json
 * @param {Iterable<string>} trackIds
 */
export function loadTrack(contentDir, track, trackIds) {
  /** @type {{ file: string, errors: string[] }[]} */
  const problems = [];
  const cur = readCurriculum(contentDir, track.id);
  if (cur.errors.length) problems.push({ file: join(contentDir, 'curriculum', `${track.id}.json`), errors: cur.errors });
  /** @type {ReturnType<typeof readLesson>['lesson'][]} */
  const lessons = [];
  for (const file of listLessonFiles(contentDir, track.id)) {
    try {
      const res = readLesson(file, { trackIds, curriculum: cur.curriculum ?? undefined });
      if (res.errors.length) problems.push({ file, errors: res.errors });
      else lessons.push(res.lesson);
    } catch (err) {
      problems.push({ file, errors: [`unreadable: ${/** @type {Error} */ (err).message}`] });
    }
  }
  lessons.sort((a, b) => a.module - b.module || a.order - b.order || a.slug.localeCompare(b.slug));
  return {
    track: {
      ...track,
      curriculum: cur.curriculum,
      planned: cur.curriculum ? plannedLessons(cur.curriculum) : [],
      lessons,
    },
    problems,
  };
}

/**
 * Loads the whole library. Invalid lessons are left out of `lessons` and reported in `problems`,
 * so the app never serves a broken lesson.
 * @param {string} contentDir
 */
export function loadContent(contentDir) {
  const { categories, tracks } = readTracks(contentDir);
  const trackIds = tracks.map((/** @type {any} */ t) => t.id);
  /** @type {{ file: string, errors: string[] }[]} */
  const problems = [];
  /** @type {ReturnType<typeof readLesson>['lesson'][]} */
  const lessons = [];
  const outTracks = tracks.map((/** @type {any} */ track) => {
    const loaded = loadTrack(contentDir, track, trackIds);
    problems.push(...loaded.problems);
    lessons.push(...loaded.track.lessons);
    return loaded.track;
  });
  return { categories, tracks: outTracks, lessons, problems };
}
