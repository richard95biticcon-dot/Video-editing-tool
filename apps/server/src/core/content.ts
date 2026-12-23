import { type FSWatcher, existsSync, watch } from 'node:fs';
import { join } from 'node:path';
import { type ContentProblem, type LoadedLesson, type LoadedTrack, type TrackCategory, loadContent } from '@guild/content/node';
import type { Catalog } from '@guild/shared';
import { nowIso } from './ids.ts';
import type { Logger } from './logger.ts';

export type { ContentProblem, LoadedLesson, LoadedTrack, TrackCategory } from '@guild/content/node';
export type { Curriculum, CurriculumLesson, CurriculumModule, Level, PlannedLesson, QuizQuestion } from '@guild/content';

export interface ContentTotals {
  tracks: number;
  lessons: number;
  minutes: number;
}

/**
 * The lesson library, held in memory. Only lessons that pass validation are in it.
 * Every property reflects the latest successful load; never cache them across requests —
 * read them from `ctx.content` each time, or subscribe with `onReload`.
 */
export interface ContentService {
  readonly categories: TrackCategory[];
  /** every track of tracks.json, in order, with its curriculum (if valid), planned lessons and published lessons */
  readonly tracks: LoadedTrack[];
  /** every published lesson, track by track, in reading order */
  readonly lessons: LoadedLesson[];
  /** files that failed validation in the latest load */
  readonly problems: ContentProblem[];
  readonly totals: ContentTotals;
  /** increases by one on every successful reload — a cheap cache key */
  readonly revision: number;
  readonly loadedAt: string;
  /** Lesson by id ("<track>/<slug>"). */
  getLesson(id: string): LoadedLesson | undefined;
  getTrack(id: string): LoadedTrack | undefined;
  /** Published lessons of one track in reading order (empty for an unknown track). */
  lessonsOfTrack(trackId: string): LoadedLesson[];
  /** The public overview served by GET /api/catalog. */
  catalog(): Catalog;
  /**
   * Reads the library from disk again. If the directory is unreadable (for example tracks.json is being
   * rewritten) the previous library stays in place and the failure is reported in the result.
   */
  reload(): { ok: boolean; tracks: number; lessons: number; problems: number; error: string | null };
  /** Calls `listener` after every successful reload (not for the initial load). Returns an unsubscribe function. */
  onReload(listener: () => void): () => void;
}

interface Snapshot {
  categories: TrackCategory[];
  tracks: LoadedTrack[];
  lessons: LoadedLesson[];
  problems: ContentProblem[];
  lessonsById: Map<string, LoadedLesson>;
  tracksById: Map<string, LoadedTrack>;
  totals: ContentTotals;
  catalog: Catalog;
  loadedAt: string;
}

function snapshotOf(loaded: ReturnType<typeof loadContent>): Snapshot {
  const lessonsById = new Map(loaded.lessons.map((lesson) => [lesson.id, lesson]));
  const tracksById = new Map(loaded.tracks.map((track) => [track.id, track]));
  const catalogTracks = loaded.tracks.map((track) => ({
    id: track.id,
    title: track.title,
    category: track.category,
    tagline: track.tagline,
    thinkers: track.thinkers ?? [],
    lessons: track.lessons.length,
    minutes: track.lessons.reduce((sum, lesson) => sum + lesson.minutes, 0),
  }));
  const totals: ContentTotals = {
    tracks: loaded.tracks.length,
    lessons: loaded.lessons.length,
    minutes: catalogTracks.reduce((sum, track) => sum + track.minutes, 0),
  };
  return {
    categories: loaded.categories,
    tracks: loaded.tracks,
    lessons: loaded.lessons,
    problems: loaded.problems,
    lessonsById,
    tracksById,
    totals,
    catalog: {
      categories: loaded.categories.map((category) => ({ id: category.id, title: category.title })),
      tracks: catalogTracks,
      totals,
    },
    loadedAt: nowIso(),
  };
}

const EMPTY = { categories: [], tracks: [], lessons: [], problems: [] } satisfies ReturnType<typeof loadContent>;

function readLibrary(contentDir: string): { loaded: ReturnType<typeof loadContent>; error: string | null } {
  try {
    const loaded = loadContent(contentDir);
    if (!Array.isArray(loaded.tracks) || !Array.isArray(loaded.categories)) {
      return { loaded: EMPTY, error: 'tracks.json must contain "categories" and "tracks" lists' };
    }
    return { loaded, error: null };
  } catch (err) {
    return { loaded: EMPTY, error: err instanceof Error ? err.message : String(err) };
  }
}

export interface ContentServiceHandle extends ContentService {
  stop(): void;
}

const WATCH_DEBOUNCE_MS = 1500;

export function createContentService(contentDir: string, log: Logger, options: { watch?: boolean } = {}): ContentServiceHandle {
  const listeners = new Set<() => void>();
  let revision = 1;

  const first = readLibrary(contentDir);
  let snapshot = snapshotOf(first.loaded);
  if (first.error) {
    // An empty library is a valid state (first run, or the writers have not delivered yet): start anyway.
    snapshot.problems = [{ file: join(contentDir, 'tracks.json'), errors: [first.error] }];
    log.warn('The lesson library could not be read; starting with an empty library', { contentDir, error: first.error });
  } else {
    log.info('Lesson library loaded', {
      tracks: snapshot.totals.tracks,
      lessons: snapshot.totals.lessons,
      problems: snapshot.problems.length,
    });
  }

  const service: ContentServiceHandle = {
    get categories() {
      return snapshot.categories;
    },
    get tracks() {
      return snapshot.tracks;
    },
    get lessons() {
      return snapshot.lessons;
    },
    get problems() {
      return snapshot.problems;
    },
    get totals() {
      return snapshot.totals;
    },
    get revision() {
      return revision;
    },
    get loadedAt() {
      return snapshot.loadedAt;
    },
    getLesson: (id) => snapshot.lessonsById.get(id),
    getTrack: (id) => snapshot.tracksById.get(id),
    lessonsOfTrack: (trackId) => snapshot.tracksById.get(trackId)?.lessons ?? [],
    catalog: () => snapshot.catalog,
    reload() {
      const next = readLibrary(contentDir);
      if (next.error) {
        log.warn('Reloading the lesson library failed; keeping the previous one', { error: next.error });
        return {
          ok: false,
          tracks: snapshot.totals.tracks,
          lessons: snapshot.totals.lessons,
          problems: snapshot.problems.length,
          error: next.error,
        };
      }
      snapshot = snapshotOf(next.loaded);
      revision += 1;
      log.info('Lesson library reloaded', {
        tracks: snapshot.totals.tracks,
        lessons: snapshot.totals.lessons,
        problems: snapshot.problems.length,
      });
      for (const listener of [...listeners]) {
        try {
          listener();
        } catch (err) {
          log.error('A content reload listener failed', { error: err });
        }
      }
      return { ok: true, tracks: snapshot.totals.tracks, lessons: snapshot.totals.lessons, problems: snapshot.problems.length, error: null };
    },
    onReload(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    stop() {
      if (timer) clearTimeout(timer);
      timer = null;
      watcher?.close();
      watcher = null;
      listeners.clear();
    },
  };

  let watcher: FSWatcher | null = null;
  let timer: ReturnType<typeof setTimeout> | null = null;
  if (options.watch && existsSync(contentDir)) {
    try {
      watcher = watch(contentDir, { recursive: true }, () => {
        if (timer) clearTimeout(timer);
        timer = setTimeout(() => {
          timer = null;
          service.reload();
        }, WATCH_DEBOUNCE_MS);
        timer.unref();
      });
      watcher.unref();
      watcher.on('error', (err) => log.warn('The content watcher stopped', { error: err }));
    } catch (err) {
      log.warn('Watching the content directory is not available on this system', { error: err });
    }
  }

  return service;
}
