import { canAccessLesson } from '@guild/shared';
import { type ContinueLearning, LESSON_LEVEL_LABELS, type LessonCard, type LessonLevel, type Recommendation } from '@guild/shared/learning';
import type { ContentService, LoadedLesson, LoadedTrack, User } from '../../core/index.ts';
import type { ProgressMap, Store } from './store.ts';
import { firstOpenLesson, isTrackComplete, toLessonCard, trackProgress } from './views.ts';

/** Monday 00:00 UTC of the week `now` falls in. */
export function weekStartIso(now: Date = new Date()): string {
  const start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  start.setUTCDate(start.getUTCDate() - ((start.getUTCDay() + 6) % 7));
  return start.toISOString();
}

/** Levels worth suggesting to a member of each experience, best first. */
const LEVELS_FOR: Record<string, LessonLevel[]> = {
  beginner: ['beginner'],
  intermediate: ['intermediate', 'beginner'],
  advanced: ['advanced', 'intermediate'],
};

/** Tracks reordered so consecutive ones come from different categories: the first of each, then the second of each... */
function spreadByCategory(tracks: LoadedTrack[]): LoadedTrack[] {
  const queues = new Map<string, LoadedTrack[]>();
  for (const track of tracks) queues.set(track.category, [...(queues.get(track.category) ?? []), track]);
  const out: LoadedTrack[] = [];
  for (let round = 0; out.length < tracks.length; round++) {
    for (const queue of queues.values()) {
      const track = queue[round];
      if (track) out.push(track);
    }
  }
  return out;
}

const MAX_IN_PROGRESS = 2;
const MAX_RELATED = 2;

/**
 * What to learn next, most relevant first:
 *   1. tracks the member is in the middle of
 *   2. tracks they picked as interests (settings)
 *   3. other tracks in the categories they have been learning in
 *   4. lessons at the level of their experience (settings)
 *   5. starting points across the library
 * Only lessons the member's plan opens are suggested, one per track.
 */
export function recommend(content: ContentService, user: User, rows: ProgressMap, limit: number): Recommendation[] {
  const out: Recommendation[] = [];
  const usedTracks = new Set<string>();

  const candidateOf = (track: LoadedTrack): LoadedLesson | undefined => firstOpenLesson(user.tier, track.lessons, rows);
  const add = (track: LoadedTrack, reason: Recommendation['reason'], why: string, lesson = candidateOf(track)): boolean => {
    if (out.length >= limit || usedTracks.has(track.id) || !lesson) return false;
    usedTracks.add(track.id);
    out.push({ lesson: toLessonCard(content, user.tier, lesson, rows.get(lesson.id)), reason, why });
    return true;
  };

  // 1. In progress, most recently active first.
  const lastActivity = new Map<string, string>();
  for (const row of rows.values()) {
    const at = row.completed_at && row.completed_at > row.last_viewed_at ? row.completed_at : row.last_viewed_at;
    if (at > (lastActivity.get(row.track_id) ?? '')) lastActivity.set(row.track_id, at);
  }
  const active = [...lastActivity.entries()]
    .sort((a, b) => b[1].localeCompare(a[1]))
    .map(([trackId]) => content.getTrack(trackId))
    .filter((track): track is LoadedTrack => track !== undefined);
  let inProgress = 0;
  for (const track of active) {
    if (inProgress >= MAX_IN_PROGRESS) break;
    if (isTrackComplete(track.lessons, rows)) continue;
    if (add(track, 'in-progress', `Pick up where you left off in ${track.title}`)) inProgress += 1;
  }

  // 2. Interests, in the order the member chose them.
  for (const trackId of user.settings.interests) {
    const track = content.getTrack(trackId);
    if (track) add(track, 'interest', `Because you picked ${track.title}`);
  }

  // 3. Related: the same categories as the tracks the member has been active in.
  const activeCategories = new Map<string, LoadedTrack>();
  for (const track of active) if (!activeCategories.has(track.category)) activeCategories.set(track.category, track);
  let related = 0;
  for (const track of content.tracks) {
    if (related >= MAX_RELATED) break;
    const source = activeCategories.get(track.category);
    if (!source || source.id === track.id) continue;
    if (add(track, 'related', `Goes well with ${source.title}`)) related += 1;
  }

  // The rest of the library, one category at a time, so suggestions show its breadth instead of its first shelf.
  const spread = spreadByCategory(content.tracks);

  // 4. A lesson at the member's level.
  for (const level of LEVELS_FOR[user.settings.experience] ?? []) {
    for (const track of spread) {
      const lesson = candidateOf(track);
      if (lesson?.level === level) add(track, 'level', `${LESSON_LEVEL_LABELS[level]} level, matched to your experience`, lesson);
    }
  }

  // 5. Starting points.
  for (const track of spread) add(track, 'starter', 'A good place to start');

  return out;
}

const UP_NEXT = 3;

/** The lesson to resume and what follows it. */
export function continueLearning(content: ContentService, store: Store, user: User): ContinueLearning {
  const rows = store.progress.forUser(user.id);
  const week = { goal: user.settings.weeklyGoal, completed: store.progress.completedSince(user.id, weekStartIso()) };
  const card = (lesson: LoadedLesson): LessonCard => toLessonCard(content, user.tier, lesson, rows.get(lesson.id));
  const open = (lesson: LoadedLesson | undefined): lesson is LoadedLesson => lesson !== undefined && canAccessLesson(user.tier, lesson);

  // The latest lesson the member opened and did not finish...
  let current = store.progress
    .recent(user.id, 50)
    .filter((row) => !row.completed_at)
    .map((row) => content.getLesson(row.lesson_id))
    .find(open);

  // ...or the next open lesson after the one they finished last.
  if (!current) {
    const last = store.progress.latestCompleted(user.id);
    const lessons = last ? content.lessonsOfTrack(last.track_id) : [];
    const index = lessons.findIndex((lesson) => lesson.id === last?.lesson_id);
    if (lessons.length > 0) current = firstOpenLesson(user.tier, lessons, rows, index + 1);
  }

  if (!current) {
    return {
      current: null,
      currentTrack: null,
      upNext: recommend(content, user, rows, UP_NEXT).map((item) => item.lesson),
      week,
      hasStarted: rows.size > 0,
    };
  }

  const track = content.getTrack(current.track);
  const lessons = content.lessonsOfTrack(current.track);
  const position = lessons.findIndex((lesson) => lesson.id === current.id);
  const upNext = lessons
    .slice(position + 1)
    .filter((lesson) => open(lesson) && !rows.get(lesson.id)?.completed_at)
    .slice(0, UP_NEXT);

  return {
    current: card(current),
    currentTrack: track
      ? { id: track.id, title: track.title, progress: trackProgress(lessons, rows, store.tracks.completion(user.id, track.id)) }
      : null,
    upNext: upNext.map(card),
    week,
    hasStarted: true,
  };
}
