import { type FSWatcher, existsSync, watch } from 'node:fs';
import { join } from 'node:path';
import { type ContentProblem, type LoadedLesson, type LoadedTrack, type TrackCategory, loadContent, loadTrack, readTracks } from '@guild/content/node';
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
   *
   * This blocks the process for as long as the whole library takes to parse (a few hundred milliseconds for
   * 1,900 lessons): fine in a script or a test, not in a request handler — use `reloadAsync` there.
   */
  reload(): ContentReloadOutcome;
  /**
   * The same reload, done one track at a time with a pause for the event loop between tracks, so requests and
   * realtime heartbeats keep flowing while it runs. Calls that arrive while a reload is running share the
   * next one: at most one runs at a time.
   */
  reloadAsync(): Promise<ContentReloadOutcome>;
  /** Calls `listener` after every successful reload (not for the initial load). Returns an unsubscribe function. */
  onReload(listener: () => void): () => void;
}

export interface ContentReloadOutcome {
  ok: boolean;
  tracks: number;
  lessons: number;
  problems: number;
  error: string | null;
}

type Loaded = ReturnType<typeof loadContent>;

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

function snapshotOf(loaded: Loaded): Snapshot {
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

const EMPTY = { categories: [], tracks: [], lessons: [], problems: [] } satisfies Loaded;
const BAD_INDEX = 'tracks.json must contain "categories" and "tracks" lists';

function readLibrary(contentDir: string): { loaded: Loaded; error: string | null } {
  try {
    const loaded = loadContent(contentDir);
    if (!Array.isArray(loaded.tracks) || !Array.isArray(loaded.categories)) return { loaded: EMPTY, error: BAD_INDEX };
    return { loaded, error: null };
  } catch (err) {
    return { loaded: EMPTY, error: err instanceof Error ? err.message : String(err) };
  }
}

const nextTick = (): Promise<void> => new Promise((resolve) => setImmediate(resolve));

/** `readLibrary` in slices: one track, then everything else that is waiting on the event loop, then the next track. */
async function readLibraryInSlices(contentDir: string): Promise<{ loaded: Loaded; error: string | null }> {
  try {
    const index = readTracks(contentDir);
    if (!Array.isArray(index.tracks) || !Array.isArray(index.categories)) return { loaded: EMPTY, error: BAD_INDEX };
    const trackIds = index.tracks.map((track) => track.id);
    const loaded: Loaded = { categories: index.categories, tracks: [], lessons: [], problems: [] };
    for (const definition of index.tracks) {
      const { track, problems } = loadTrack(contentDir, definition, trackIds);
      loaded.tracks.push(track);
      loaded.lessons.push(...track.lessons);
      loaded.problems.push(...problems);
      await nextTick();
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

  /** Puts a freshly read library in place (or keeps the previous one when the read failed) and tells the listeners. */
  const adopt = (next: { loaded: Loaded; error: string | null }): ContentReloadOutcome => {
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
  };

  let stopped = false;
  let running: Promise<ContentReloadOutcome> | null = null;
  let queued: Promise<ContentReloadOutcome> | null = null;
  const run = async (): Promise<ContentReloadOutcome> => {
    try {
      const next = await readLibraryInSlices(contentDir);
      // The app closed while the files were being read: there is nobody left to tell.
      if (stopped) return { ok: false, tracks: snapshot.totals.tracks, lessons: snapshot.totals.lessons, problems: snapshot.problems.length, error: 'The server is shutting down' };
      return adopt(next);
    } finally {
      running = null;
    }
  };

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
    reload: () => adopt(readLibrary(contentDir)),
    reloadAsync() {
      if (queued) return queued;
      if (!running) {
        running = run();
        return running;
      }
      // One is running and may already have read the files that changed since: line up one more behind it,
      // shared by everyone who asks in the meantime.
      const startNext = (): Promise<ContentReloadOutcome> => {
        queued = null;
        running = run();
        return running;
      };
      queued = running.then(startNext, startNext);
      return queued;
    },
    onReload(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    stop() {
      stopped = true;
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
          void service.reloadAsync();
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
