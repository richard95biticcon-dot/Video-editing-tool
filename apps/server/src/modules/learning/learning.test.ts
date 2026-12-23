import { readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { DomainEvents, Page, SearchHit } from '@guild/shared';
import type {
  BookmarkState,
  CompleteLessonResult,
  ContinueLearning,
  LearningPath,
  LessonDetail,
  LessonNote,
  LessonProgress,
  LessonSearchHit,
  LibraryOverview,
  MyLearningStats,
  PublicLearningStats,
  QuizResult,
  Recommendation,
  SavedBookmark,
  SavedNote,
  TrackDetail,
} from '@guild/shared/learning';
import { lessonRenames } from '@guild/shared/learning';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { type TestApp, type TestMember, FIXTURE, FIXTURE_CONTENT_DIR, createTestApp } from '../../testing.ts';
import learning from './index.ts';
import { LEARNING_PATHS } from './paths.ts';
import { plainText, searchTerms } from './search.ts';

const api = (lessonId: string, action = ''): string => `/api/learning/lessons/${lessonId}${action ? `/${action}` : ''}`;
const OFFERS = FIXTURE.lessons.filter((id) => id.startsWith('offers/'));
/** One wrong answer (question 1), two right: a pass at exactly the pass mark. */
const TWO_OF_THREE = [0, FIXTURE.quizAnswers[1], FIXTURE.quizAnswers[2]];
const ONE_OF_THREE = [0, 1, FIXTURE.quizAnswers[2]];

let t: TestApp;
beforeEach(() => {
  t = createTestApp({ modules: [learning] });
});
afterEach(async () => {
  await t.close();
});

/** Records every event of one kind that the module emits. */
function record<K extends keyof DomainEvents>(event: K): DomainEvents[K][] {
  const seen: DomainEvents[K][] = [];
  t.ctx.bus.on(event, (payload) => void seen.push(payload));
  return seen;
}

/** Gives a fixture lesson a new slug on disk the way an editor would: the curriculum entry, the file and its id. */
function renameLessonOnDisk(contentDir: string, trackId: string, from: string, to: string, formerSlugs?: unknown): void {
  const curriculumFile = join(contentDir, 'curriculum', `${trackId}.json`);
  const curriculum = JSON.parse(readFileSync(curriculumFile, 'utf8')) as { modules: { lessons: { slug: string; formerSlugs?: unknown }[] }[] };
  for (const entry of curriculum.modules.flatMap((module) => module.lessons)) {
    if (entry.slug !== from && entry.slug !== to) continue;
    entry.slug = to;
    if (formerSlugs !== undefined) entry.formerSlugs = formerSlugs;
  }
  writeFileSync(curriculumFile, JSON.stringify(curriculum, null, 2));
  if (from === to) return;
  const directory = join(contentDir, 'lessons', trackId);
  writeFileSync(join(directory, `${to}.md`), readFileSync(join(directory, `${from}.md`), 'utf8').replace(`id: "${trackId}/${from}"`, `id: "${trackId}/${to}"`));
  rmSync(join(directory, `${from}.md`));
}

async function completeAll(member: TestMember, lessonIds: readonly string[]): Promise<CompleteLessonResult[]> {
  const results: CompleteLessonResult[] = [];
  for (const lessonId of lessonIds) results.push((await member.post<CompleteLessonResult>(api(lessonId, 'complete'))).data);
  return results;
}

describe('library and tracks', () => {
  it('gives an overview of every track with the member’s progress, without any lessons', async () => {
    const ada = await t.signUp();
    ada.update({ settings: { interests: ['email-marketing'] } });
    await completeAll(ada, [FIXTURE.freeLesson]);
    await ada.post(api('offers/find-the-weakest-lever', 'start'));

    const res = await ada.get<LibraryOverview>('/api/learning/library');
    expect(res.status).toBe(200);
    expect(res.data.categories).toEqual([
      { id: 'offers-monetization', title: 'Offers & Monetization', tracks: 1 },
      { id: 'acquisition', title: 'Lead Generation & Traffic', tracks: 1 },
    ]);
    const [offers, email] = res.data.tracks;
    expect(offers).toMatchObject({
      id: 'offers',
      lessons: 4,
      levels: { beginner: 3, intermediate: 1, advanced: 0 },
      interest: false,
      progress: { lessons: 4, completed: 1, started: 1, percent: 25, completedAt: null },
    });
    expect(email).toMatchObject({ id: 'email-marketing', interest: true, progress: { completed: 0, started: 0, percent: 0 } });
    expect(res.data.totals).toMatchObject({ tracks: 2, lessons: 6, completedLessons: 1, completedTracks: 0 });
    // The overview is a list of tracks: no lesson, body or quiz travels with it.
    expect(res.text).not.toContain('offer-statement-basics');
    expect(res.text).not.toContain('The Core Idea');
  });

  it('describes a track: curriculum, modules, lesson states, locks and what is still being written', async () => {
    const free = await t.signUp();
    await completeAll(free, [FIXTURE.freeLesson]);
    await free.post(api('offers/find-the-weakest-lever', 'start'));

    const track = (await free.get<TrackDetail>('/api/learning/tracks/offers')).data;
    expect(track).toMatchObject({
      id: 'offers',
      title: 'Irresistible Offers',
      category: { id: 'offers-monetization', title: 'Offers & Monetization' },
      lessons: 4,
      progress: { lessons: 4, completed: 1, started: 1, percent: 25 },
    });
    expect(track.outcomes).toHaveLength(3);
    expect(track.overview).toContain('fixture curriculum');
    expect(track.thinkers).toHaveLength(2);
    expect(track.modules).toHaveLength(8);

    const [first, second] = track.modules;
    expect(first).toMatchObject({ number: 1, title: 'Offer Foundations', locked: false, requiredTier: 'free', completed: 1 });
    expect(first?.lessons.map((lesson) => [lesson.slug, lesson.state, lesson.locked])).toEqual([
      ['offer-statement-basics', 'completed', false],
      ['find-the-weakest-lever', 'started', false],
      ['proof-before-promise', 'available', false],
    ]);
    expect(first?.upcoming).toEqual(['Offer Foundations: Practice Session 4', 'Offer Foundations: Practice Session 5']);
    expect(second).toMatchObject({ number: 2, locked: true, requiredTier: 'pro' });
    expect(second?.lessons.map((lesson) => [lesson.slug, lesson.state, lesson.locked])).toEqual([['guarantee-you-can-afford', 'locked', true]]);
    // Resume at the lesson in progress order: the first open lesson that is not complete.
    expect(track.nextLesson?.id).toBe('offers/find-the-weakest-lever');
    // Lists never carry lesson bodies or quiz answers.
    const raw = JSON.stringify(track);
    expect(raw).not.toContain('The Core Idea');
    expect(raw).not.toContain('"answer"');

    const pro = await t.signUp({ tier: 'pro' });
    const forPro = (await pro.get<TrackDetail>('/api/learning/tracks/offers')).data;
    expect(forPro.modules[1]).toMatchObject({ locked: false });
    expect(forPro.modules[1]?.lessons[0]).toMatchObject({ state: 'available', locked: false });

    expect((await free.get('/api/learning/tracks/no-such-track')).error?.code).toBe('not_found');
  });
});

describe('lesson reader', () => {
  it('serves an open lesson with its body, the quiz without answers, neighbours and the member’s state', async () => {
    const ada = await t.signUp();
    const res = await ada.get<LessonDetail>(api('offers/find-the-weakest-lever'));
    expect(res.status).toBe(200);
    const detail = res.data;

    expect(detail.lesson).toMatchObject({ id: 'offers/find-the-weakest-lever', module: 1, order: 2, level: 'beginner', locked: false, state: 'available' });
    expect(detail.lesson.objectives).toHaveLength(3);
    expect(detail.lesson.buildsOn.length).toBeGreaterThan(0);
    expect(detail.track).toMatchObject({ id: 'offers', title: 'Irresistible Offers', moduleTitle: 'Offer Foundations', position: 2, lessons: 4 });
    expect(detail.body).toContain('## The Core Idea');
    expect(detail.body).not.toContain('## Quiz');

    expect(detail.quiz).toHaveLength(3);
    for (const question of detail.quiz ?? []) {
      expect(Object.keys(question).sort()).toEqual(['options', 'question']);
      expect(question.options).toHaveLength(4);
    }
    // Neither the correct options nor the explanations leave the server before the member answers.
    expect(res.text).not.toContain('"answer"');
    expect(res.text).not.toContain('"why"');
    expect(res.text).not.toContain('"explanation"');
    expect(detail.lastQuiz).toBeNull();

    expect(detail.previous?.id).toBe('offers/offer-statement-basics');
    expect(detail.next?.id).toBe('offers/proof-before-promise');
    expect(detail.progress).toEqual({
      state: 'available',
      startedAt: null,
      completedAt: null,
      quizBestScore: null,
      quizTotal: null,
      quizAttempts: 0,
      quizPassed: false,
    });
    expect(detail.bookmarked).toBe(false);
    expect(detail.note).toBeNull();

    // Reading is a GET: it never changes state.
    expect(t.ctx.stats.collect().learning?.lessonsStarted).toBe(0);
    const first = (await ada.get<LessonDetail>(api(FIXTURE.freeLesson))).data;
    expect(first.previous).toBeNull();
  });

  it('shows what a locked lesson covers, but never its body or quiz', async () => {
    const free = await t.signUp();
    const res = await free.get<LessonDetail>(api(FIXTURE.proLesson));
    expect(res.status).toBe(200);
    expect(res.data.lesson).toMatchObject({
      id: FIXTURE.proLesson,
      title: 'Design a Guarantee You Can Afford to Honor',
      locked: true,
      requiredTier: 'pro',
      state: 'locked',
    });
    expect(res.data.lesson.summary).toContain('affordable guarantee');
    expect(res.data.lesson.objectives).toHaveLength(3);
    expect(res.data.lesson.buildsOn.length).toBeGreaterThan(0);
    expect(res.data.body).toBeNull();
    expect(res.data.quiz).toBeNull();
    expect(res.data.lastQuiz).toBeNull();
    expect(res.text).not.toContain('The Core Idea');
    expect(res.data.previous?.id).toBe('offers/proof-before-promise');

    const pro = await t.signUp({ tier: 'pro' });
    const open = (await pro.get<LessonDetail>(api(FIXTURE.proLesson))).data;
    expect(open.lesson.locked).toBe(false);
    expect(open.body).toContain('## The Core Idea');
    expect(open.quiz).toHaveLength(3);
  });

  it('answers 401 to visitors and 404 for lessons that do not exist or are not written yet', async () => {
    const ada = await t.signUp();
    expect((await t.anon.get(api(FIXTURE.freeLesson))).status).toBe(401);
    expect((await t.anon.get('/api/learning/library')).error?.code).toBe('unauthorized');
    expect((await t.anon.get('/api/learning/tracks/offers')).status).toBe(401);
    expect((await t.anon.post(api(FIXTURE.freeLesson, 'complete'))).status).toBe(401);
    expect((await t.anon.post(api(FIXTURE.freeLesson, 'quiz'), { answers: [0, 0, 0] })).status).toBe(401);

    const missing = await ada.get(api('offers/no-such-lesson'));
    expect(missing.status).toBe(404);
    expect(missing.error?.message).toBe('Lesson not found');
    const planned = await ada.get(api(FIXTURE.plannedOnlyLesson));
    expect(planned.status).toBe(404);
    expect(planned.error?.message).toBe('This lesson is not published yet');
    // The fixture's broken draft is never served.
    expect((await ada.get(api('offers/draft-without-sections'))).status).toBe(404);
  });
});

describe('progress', () => {
  it('starts and completes a lesson, emitting lesson.completed with the right firstTime', async () => {
    const ada = await t.signUp();
    const completed = record('lesson.completed');
    const inbox = await ada.listen();

    const started = await ada.post<LessonProgress>(api(FIXTURE.freeLesson, 'start'));
    expect(started.data).toMatchObject({ state: 'started', completedAt: null });
    expect(started.data.startedAt).not.toBeNull();
    expect(completed).toEqual([]);

    const first = await ada.post<CompleteLessonResult>(api(FIXTURE.freeLesson, 'complete'));
    expect(first.data).toMatchObject({
      firstTime: true,
      trackCompleted: false,
      progress: { state: 'completed' },
      trackProgress: { lessons: 4, completed: 1, percent: 25 },
      next: { id: 'offers/find-the-weakest-lever' },
    });
    expect(await inbox.next('learning.progress')).toMatchObject({ data: { lessonId: FIXTURE.freeLesson, state: 'completed' } });

    const again = await ada.post<CompleteLessonResult>(api(FIXTURE.freeLesson, 'complete'));
    expect(again.data.firstTime).toBe(false);
    expect(again.data.progress.completedAt).toBe(first.data.progress.completedAt);

    expect(completed).toEqual([
      { userId: ada.id, lessonId: FIXTURE.freeLesson, trackId: 'offers', firstTime: true },
      { userId: ada.id, lessonId: FIXTURE.freeLesson, trackId: 'offers', firstTime: false },
    ]);

    // Completing without an explicit start works too, and each member has their own progress.
    const grace = await t.signUp();
    expect((await grace.post<CompleteLessonResult>(api(FIXTURE.freeLesson, 'complete'))).data.firstTime).toBe(true);
    expect((await grace.get<LessonDetail>(api('offers/find-the-weakest-lever'))).data.progress.state).toBe('available');
    expect((await ada.get<LessonDetail>(api(FIXTURE.freeLesson))).data.progress.state).toBe('completed');
  });

  it('refuses to start, complete or grade a lesson the plan does not include', async () => {
    const free = await t.signUp();
    const completed = record('lesson.completed');
    for (const action of ['start', 'complete'] as const) {
      const res = await free.post(api(FIXTURE.proLesson, action));
      expect(res.status).toBe(402);
      expect(res.error).toMatchObject({ code: 'upgrade_required', details: { requiredTier: 'pro' } });
    }
    const quiz = await free.post(api(FIXTURE.proLesson, 'quiz'), { answers: [...FIXTURE.quizAnswers] });
    expect(quiz.status).toBe(402);
    const note = await free.put(api(FIXTURE.proLesson, 'note'), { body: 'Sneaky' });
    expect(note.status).toBe(402);
    expect(completed).toEqual([]);
    expect(t.ctx.stats.collect().learning).toMatchObject({ lessonsStarted: 0, lessonsCompleted: 0 });

    expect((await free.post(api('offers/no-such-lesson', 'complete'))).status).toBe(404);
  });

  it('emits track.completed exactly once, when every published lesson of the track is complete', async () => {
    const pro = await t.signUp({ tier: 'pro' });
    const tracks = record('track.completed');

    const results = await completeAll(pro, OFFERS);
    expect(results.map((result) => result.trackCompleted)).toEqual([false, false, false, true]);
    expect(results.at(-1)).toMatchObject({ trackProgress: { lessons: 4, completed: 4, percent: 100 }, next: null });
    expect(results.at(-1)?.trackProgress.completedAt).not.toBeNull();
    expect(tracks).toEqual([{ userId: pro.id, trackId: 'offers' }]);

    // Completing a lesson again does not complete the track again.
    const repeat = await pro.post<CompleteLessonResult>(api(OFFERS[3] ?? '', 'complete'));
    expect(repeat.data).toMatchObject({ firstTime: false, trackCompleted: false });
    expect(tracks).toHaveLength(1);

    const library = (await pro.get<LibraryOverview>('/api/learning/library')).data;
    expect(library.totals).toMatchObject({ completedLessons: 4, completedTracks: 1 });
    expect(library.tracks[0]?.progress.completedAt).not.toBeNull();

    // A free member cannot finish the track: its second module is not theirs to open.
    const free = await t.signUp();
    const freeResults = await completeAll(free, OFFERS.slice(0, 3));
    expect(freeResults.every((result) => !result.trackCompleted)).toBe(true);
    expect(tracks).toHaveLength(1);
  });
});

describe('quiz', () => {
  it('grades on the server, explains every answer, keeps the best score and passes at 2 of 3', async () => {
    const ada = await t.signUp();
    const passed = record('quiz.passed');

    const failed = await ada.post<QuizResult>(api(FIXTURE.freeLesson, 'quiz'), { answers: ONE_OF_THREE });
    expect(failed.status).toBe(200);
    expect(failed.data).toMatchObject({ lessonId: FIXTURE.freeLesson, score: 1, total: 3, passed: false, firstPass: false, bestScore: 1, attempts: 1 });
    expect(failed.data.questions.map((question) => question.correct)).toEqual([false, false, true]);
    expect(failed.data.questions.map((question) => question.answer)).toEqual([...FIXTURE.quizAnswers]);
    expect(failed.data.questions[0]?.explanation).toContain('one failing part at a time');
    expect(failed.data.progress).toMatchObject({ state: 'started', quizBestScore: 1, quizTotal: 3, quizAttempts: 1, quizPassed: false });
    expect(passed).toEqual([]);

    const pass = await ada.post<QuizResult>(api(FIXTURE.freeLesson, 'quiz'), { answers: [...FIXTURE.quizAnswers] });
    expect(pass.data).toMatchObject({ score: 3, passed: true, firstPass: true, bestScore: 3, attempts: 2 });
    expect(pass.data.questions.every((question) => question.correct)).toBe(true);

    // A later, weaker pass keeps the best score and is not a first pass.
    const weaker = await ada.post<QuizResult>(api(FIXTURE.freeLesson, 'quiz'), { answers: TWO_OF_THREE });
    expect(weaker.data).toMatchObject({ score: 2, passed: true, firstPass: false, bestScore: 3, attempts: 3 });
    expect(weaker.data.progress).toMatchObject({ quizBestScore: 3, quizPassed: true });

    expect(passed).toEqual([
      { userId: ada.id, lessonId: FIXTURE.freeLesson, trackId: 'offers', score: 3, total: 3, firstTime: true },
      { userId: ada.id, lessonId: FIXTURE.freeLesson, trackId: 'offers', score: 2, total: 3, firstTime: false },
    ]);

    // Passing the quiz does not complete the lesson; the reader shows the latest attempt again.
    const detail = (await ada.get<LessonDetail>(api(FIXTURE.freeLesson))).data;
    expect(detail.progress).toMatchObject({ state: 'started', quizBestScore: 3, quizAttempts: 3, quizPassed: true });
    expect(detail.lesson.quizPassed).toBe(true);
    expect(detail.lastQuiz).toMatchObject({ score: 2, passed: true, firstPass: false, bestScore: 3 });
    expect(detail.lastQuiz?.questions.map((question) => question.selected)).toEqual(TWO_OF_THREE);
  });

  it('passes at exactly two correct answers on the first try', async () => {
    const ada = await t.signUp();
    const passed = record('quiz.passed');
    const res = await ada.post<QuizResult>(api(FIXTURE.freeLesson, 'quiz'), { answers: TWO_OF_THREE });
    expect(res.data).toMatchObject({ score: 2, total: 3, passed: true, firstPass: true });
    expect(passed).toEqual([{ userId: ada.id, lessonId: FIXTURE.freeLesson, trackId: 'offers', score: 2, total: 3, firstTime: true }]);
  });

  it('rejects answers that do not fit the quiz', async () => {
    const ada = await t.signUp();
    const short = await ada.post(api(FIXTURE.freeLesson, 'quiz'), { answers: [1, 0] });
    expect(short.status).toBe(400);
    expect(short.error?.details).toEqual([expect.objectContaining({ path: ['answers'], message: 'Answer all 3 questions' })]);

    const outOfRange = await ada.post(api(FIXTURE.freeLesson, 'quiz'), { answers: [1, 0, 4] });
    expect(outOfRange.status).toBe(400);
    expect(outOfRange.error?.details).toEqual([expect.objectContaining({ path: ['answers', 2] })]);

    for (const body of [{}, { answers: 'b' }, { answers: [1.5, 0, 3] }, { answers: [-1, 0, 3] }]) {
      expect((await ada.post(api(FIXTURE.freeLesson, 'quiz'), body)).error?.code).toBe('bad_request');
    }
    expect((await ada.get<LessonDetail>(api(FIXTURE.freeLesson))).data.progress.quizAttempts).toBe(0);
  });

  it('limits how fast quiz attempts can be made', async () => {
    await t.close();
    t = createTestApp({ modules: [learning], rateLimits: true });
    const ada = await t.signUp();
    let last = 200;
    for (let attempt = 0; attempt < 31; attempt++) {
      last = (await ada.post(api(FIXTURE.freeLesson, 'quiz'), { answers: ONE_OF_THREE })).status;
    }
    expect(last).toBe(429);
  });
});

describe('bookmarks and notes', () => {
  it('bookmarks and unbookmarks lessons, idempotently, and lists them newest first', async () => {
    const ada = await t.signUp();
    for (const lessonId of FIXTURE.lessons.slice(0, 3)) {
      expect((await ada.put<BookmarkState>(api(lessonId, 'bookmark'))).data).toEqual({ lessonId, bookmarked: true });
    }
    // Saving twice is not an error and does not duplicate; a locked lesson can be saved for later.
    expect((await ada.put(api(FIXTURE.lessons[0] ?? '', 'bookmark'))).status).toBe(200);
    expect((await ada.put<BookmarkState>(api(FIXTURE.proLesson, 'bookmark'))).data.bookmarked).toBe(true);
    expect((await ada.get<LessonDetail>(api(FIXTURE.proLesson))).data.bookmarked).toBe(true);

    const first = await ada.get<Page<SavedBookmark>>('/api/learning/bookmarks', { query: { limit: 3 } });
    expect(first.data.items.map((item) => item.lessonId)).toEqual([FIXTURE.proLesson, FIXTURE.lessons[2], FIXTURE.lessons[1]]);
    expect(first.data.items[0]?.lesson).toMatchObject({ trackTitle: 'Irresistible Offers', moduleTitle: 'Value and Proof', locked: true, state: 'locked' });
    expect(first.data.nextCursor).not.toBeNull();
    const second = await ada.get<Page<SavedBookmark>>('/api/learning/bookmarks', { query: { limit: 3, cursor: first.data.nextCursor ?? undefined } });
    expect(second.data.items.map((item) => item.lessonId)).toEqual([FIXTURE.lessons[0]]);
    expect(second.data.nextCursor).toBeNull();
    expect(JSON.stringify(first.data)).not.toContain('The Core Idea');

    expect((await ada.delete<BookmarkState>(api(FIXTURE.proLesson, 'bookmark'))).data).toEqual({ lessonId: FIXTURE.proLesson, bookmarked: false });
    expect((await ada.delete(api(FIXTURE.proLesson, 'bookmark'))).status).toBe(200);
    expect((await ada.get<Page<SavedBookmark>>('/api/learning/bookmarks')).data.items).toHaveLength(3);

    // Bookmarks are private, need a real lesson and a signed-in member.
    const grace = await t.signUp();
    expect((await grace.get<Page<SavedBookmark>>('/api/learning/bookmarks')).data.items).toEqual([]);
    expect((await grace.get<LessonDetail>(api(FIXTURE.lessons[0] ?? ''))).data.bookmarked).toBe(false);
    expect((await ada.put(api('offers/no-such-lesson', 'bookmark'))).status).toBe(404);
    expect((await t.anon.put(api(FIXTURE.freeLesson, 'bookmark'))).status).toBe(401);
    expect((await t.anon.get('/api/learning/bookmarks')).status).toBe(401);
    expect((await ada.get('/api/learning/bookmarks', { query: { cursor: 'not-a-cursor' } })).error?.code).toBe('bad_request');
  });

  it('keeps one private note per lesson', async () => {
    const ada = await t.signUp();
    const grace = await t.signUp();

    const saved = await ada.put<LessonNote>(api(FIXTURE.freeLesson, 'note'), { body: '  Try this on the pricing page.  ' });
    expect(saved.status).toBe(200);
    expect(saved.data).toMatchObject({ lessonId: FIXTURE.freeLesson, body: 'Try this on the pricing page.' });

    const updated = await ada.put<LessonNote>(api(FIXTURE.freeLesson, 'note'), { body: 'Second thoughts.' });
    expect(updated.data.body).toBe('Second thoughts.');
    expect(updated.data.createdAt).toBe(saved.data.createdAt);
    await ada.put(api('offers/find-the-weakest-lever', 'note'), { body: 'Another lesson, another note.' });

    expect((await ada.get<LessonDetail>(api(FIXTURE.freeLesson))).data.note?.body).toBe('Second thoughts.');
    const notes = (await ada.get<Page<SavedNote>>('/api/learning/notes')).data;
    expect(notes.items).toHaveLength(2);
    expect(notes.items.map((note) => note.lessonId).sort()).toEqual([FIXTURE.freeLesson, 'offers/find-the-weakest-lever'].sort());
    expect(notes.items.find((note) => note.lessonId === FIXTURE.freeLesson)).toMatchObject({
      body: 'Second thoughts.',
      lesson: { title: 'Write a One-Sentence Offer Statement Buyers Understand', trackTitle: 'Irresistible Offers' },
    });
    const paged = await ada.get<Page<SavedNote>>('/api/learning/notes', { query: { limit: 1 } });
    expect(paged.data.items).toHaveLength(1);
    const rest = await ada.get<Page<SavedNote>>('/api/learning/notes', { query: { limit: 1, cursor: paged.data.nextCursor ?? undefined } });
    expect(rest.data.items).toHaveLength(1);
    expect(rest.data.items[0]?.lessonId).not.toBe(paged.data.items[0]?.lessonId);
    expect(rest.data.nextCursor).toBeNull();

    // Another member sees nothing of it and cannot delete it.
    expect((await grace.get<LessonDetail>(api(FIXTURE.freeLesson))).data.note).toBeNull();
    expect((await grace.get<Page<SavedNote>>('/api/learning/notes')).data.items).toEqual([]);
    await grace.delete(api(FIXTURE.freeLesson, 'note'));
    expect((await ada.get<LessonDetail>(api(FIXTURE.freeLesson))).data.note?.body).toBe('Second thoughts.');

    const empty = await ada.put(api(FIXTURE.freeLesson, 'note'), { body: '   ' });
    expect(empty.status).toBe(400);
    expect(empty.error?.details).toEqual([expect.objectContaining({ path: ['body'] })]);
    expect((await ada.put(api(FIXTURE.freeLesson, 'note'), { body: 'x'.repeat(5001) })).status).toBe(400);
    expect((await t.anon.put(api(FIXTURE.freeLesson, 'note'), { body: 'Hello' })).status).toBe(401);
    expect((await t.anon.get('/api/learning/notes')).status).toBe(401);

    expect((await ada.delete(api(FIXTURE.freeLesson, 'note'))).status).toBe(200);
    expect((await ada.get<LessonDetail>(api(FIXTURE.freeLesson))).data.note).toBeNull();
  });
});

describe('continue learning, recommendations and paths', () => {
  it('suggests where to start, then resumes the lesson in progress, then moves to the next one', async () => {
    const ada = await t.signUp();
    ada.update({ settings: { interests: ['email-marketing'], weeklyGoal: 3 } });

    const fresh = (await ada.get<ContinueLearning>('/api/learning/continue')).data;
    expect(fresh).toMatchObject({ current: null, currentTrack: null, hasStarted: false, week: { goal: 3, completed: 0 } });
    expect(fresh.upNext[0]).toMatchObject({ id: 'email-marketing/welcome-email-first-win', trackTitle: 'Email Marketing' });

    await ada.post(api(FIXTURE.freeLesson, 'start'));
    const reading = (await ada.get<ContinueLearning>('/api/learning/continue')).data;
    expect(reading.current).toMatchObject({ id: FIXTURE.freeLesson, state: 'started', trackTitle: 'Irresistible Offers', moduleTitle: 'Offer Foundations' });
    expect(reading.currentTrack).toMatchObject({ id: 'offers', progress: { lessons: 4, completed: 0, started: 1 } });
    // What follows is only what the member can open: the pro lesson of module 2 is not offered.
    expect(reading.upNext.map((lesson) => lesson.id)).toEqual(['offers/find-the-weakest-lever', 'offers/proof-before-promise']);
    expect(reading.hasStarted).toBe(true);

    await completeAll(ada, [FIXTURE.freeLesson]);
    const next = (await ada.get<ContinueLearning>('/api/learning/continue')).data;
    expect(next.current?.id).toBe('offers/find-the-weakest-lever');
    expect(next.week).toEqual({ goal: 3, completed: 1 });
    expect(JSON.stringify(next)).not.toContain('The Core Idea');

    expect((await t.anon.get('/api/learning/continue')).status).toBe(401);
  });

  it('recommends from progress, interests and experience, and only lessons the plan opens', async () => {
    const ada = await t.signUp();
    ada.update({ settings: { interests: ['email-marketing'], experience: 'beginner' } });

    const cold = (await ada.get<Recommendation[]>('/api/learning/recommendations')).data;
    expect(cold.map((item) => [item.lesson.id, item.reason])).toEqual([
      ['email-marketing/welcome-email-first-win', 'interest'],
      [FIXTURE.freeLesson, 'level'],
    ]);
    expect(cold[0]?.why).toBe('Because you picked Email Marketing');

    await completeAll(ada, [FIXTURE.freeLesson]);
    const warm = (await ada.get<Recommendation[]>('/api/learning/recommendations')).data;
    expect(warm[0]).toMatchObject({ reason: 'in-progress', lesson: { id: 'offers/find-the-weakest-lever' }, why: 'Pick up where you left off in Irresistible Offers' });
    expect(warm.every((item) => !item.lesson.locked)).toBe(true);
    expect(warm.map((item) => item.lesson.id)).not.toContain(FIXTURE.freeLesson);

    // Once everything a free member can open is done, nothing is left to recommend.
    await completeAll(ada, ['offers/find-the-weakest-lever', 'offers/proof-before-promise', 'email-marketing/welcome-email-first-win']);
    expect((await ada.get<Recommendation[]>('/api/learning/recommendations')).data).toEqual([]);

    const plain = await t.signUp();
    const starters = (await plain.get<Recommendation[]>('/api/learning/recommendations', { query: { limit: 1 } })).data;
    expect(starters).toHaveLength(1);
    expect(starters[0]).toMatchObject({ reason: 'starter', lesson: { id: FIXTURE.freeLesson } });
    expect((await plain.get('/api/learning/recommendations', { query: { limit: 99 } })).status).toBe(400);
    expect((await t.anon.get('/api/learning/recommendations')).status).toBe(401);
  });

  it('defines eight learning paths as track and module references that resolve against the library', async () => {
    expect(LEARNING_PATHS).toHaveLength(8);
    expect(new Set(LEARNING_PATHS.map((path) => path.id)).size).toBe(8);
    for (const path of LEARNING_PATHS) {
      expect(path.steps.length).toBeGreaterThanOrEqual(4);
      expect(new Set(path.steps.map((step) => step.track)).size).toBeGreaterThanOrEqual(3);
      for (const step of path.steps) {
        expect(step.modules.length).toBeGreaterThan(0);
        expect(step.modules.every((module) => Number.isInteger(module) && module >= 1 && module <= 8)).toBe(true);
        expect(step.why.length).toBeGreaterThan(20);
      }
    }

    const free = await t.signUp();
    await completeAll(free, [FIXTURE.freeLesson]);
    const paths = (await free.get<LearningPath[]>('/api/learning/paths')).data;
    // Only paths with something published are listed; steps for unpublished tracks are left out.
    expect(paths.length).toBeGreaterThan(0);
    expect(paths.length).toBeLessThan(8);
    const first = paths.find((path) => path.id === 'first-customers');
    expect(first).toMatchObject({ title: 'Your First Customers', level: 'beginner', lessons: 4, completed: 1, percent: 25 });
    expect(first?.steps).toHaveLength(1);
    expect(first?.steps[0]).toMatchObject({
      trackId: 'offers',
      trackTitle: 'Irresistible Offers',
      modules: [
        { number: 1, title: 'Offer Foundations' },
        { number: 2, title: 'Value and Proof' },
      ],
      lessons: 4,
      completed: 1,
      locked: true,
      nextLesson: { id: 'offers/find-the-weakest-lever', locked: false },
    });
    expect(first?.nextLesson?.id).toBe('offers/find-the-weakest-lever');

    const pro = await t.signUp({ tier: 'pro' });
    const forPro = (await pro.get<LearningPath[]>('/api/learning/paths')).data;
    expect(forPro.find((path) => path.id === 'first-customers')?.steps[0]?.locked).toBe(false);
    expect((await t.anon.get('/api/learning/paths')).status).toBe(401);
  });
});

describe('search', () => {
  it('finds lessons by title, summary, tags and body, best match first', async () => {
    const pro = await t.signUp({ tier: 'pro' });

    const byTitle = (await pro.get<LessonSearchHit[]>('/api/search/lessons', { query: { q: 'guarantee' } })).data;
    expect(byTitle[0]).toMatchObject({
      kind: 'lesson',
      id: FIXTURE.proLesson,
      title: 'Design a Guarantee You Can Afford to Honor',
      subtitle: 'Irresistible Offers · Intermediate · ' + `${t.ctx.content.getLesson(FIXTURE.proLesson)?.minutes} min`,
      url: `/learn/${FIXTURE.proLesson}`,
      trackId: 'offers',
      level: 'intermediate',
      locked: false,
      state: 'available',
    });
    // Every hit is a SearchHit, whatever else it carries.
    for (const hit of byTitle as SearchHit[]) {
      expect(hit).toEqual(expect.objectContaining({ kind: expect.any(String), id: expect.any(String), title: expect.any(String), subtitle: expect.any(String), url: expect.any(String) }));
    }

    // A word that only appears in a body; the snippet shows the passage, without Markdown syntax.
    const byBody = (await pro.get<LessonSearchHit[]>('/api/search/lessons', { query: { q: 'Northside' } })).data;
    expect(byBody.map((hit) => hit.id)).toContain(FIXTURE.freeLesson);
    const hit = byBody.find((entry) => entry.id === FIXTURE.freeLesson);
    expect(hit?.snippet).toContain('Northside Bike Repair');
    expect(hit?.snippet).not.toMatch(/[*#|]/);

    const byTag = (await pro.get<LessonSearchHit[]>('/api/search/lessons', { query: { q: 'risk-reversal' } })).data;
    expect(byTag[0]?.id).toBe(FIXTURE.proLesson);

    // The last word may still be being typed, and stemming matches plurals.
    expect((await pro.get<LessonSearchHit[]>('/api/search/lessons', { query: { q: 'guaran' } })).data[0]?.id).toBe(FIXTURE.proLesson);
    expect((await pro.get<LessonSearchHit[]>('/api/search/lessons', { query: { q: 'newsletters' } })).data.map((entry) => entry.id)).toContain(
      'email-marketing/newsletter-one-idea-rule',
    );
    // Quiz content is not searchable: answers cannot be fished out through search.
    expect((await pro.get<LessonSearchHit[]>('/api/search/lessons', { query: { q: 'colleagues silently' } })).data.every((entry) => !entry.snippet.includes('fill in what is missing'))).toBe(true);
  });

  it('filters by track and level, finds tracks, and tolerates anything a member types', async () => {
    const pro = await t.signUp({ tier: 'pro' });
    const search = async (query: Record<string, string | number>) => (await pro.get<LessonSearchHit[]>('/api/search/lessons', { query })).data;

    const everywhere = await search({ q: 'measure' });
    expect(new Set(everywhere.map((hit) => hit.trackId))).toEqual(new Set(['offers', 'email-marketing']));
    const inEmail = await search({ q: 'measure', track: 'email-marketing' });
    expect(inEmail.length).toBeGreaterThan(0);
    expect(inEmail.every((hit) => hit.kind === 'lesson' && hit.trackId === 'email-marketing')).toBe(true);
    const intermediate = await search({ q: 'measure', level: 'intermediate' });
    expect(intermediate.map((hit) => hit.id).sort()).toEqual(['email-marketing/newsletter-one-idea-rule', FIXTURE.proLesson].sort());
    expect(await search({ q: 'measure', level: 'advanced' })).toEqual([]);
    expect(await search({ q: 'measure', limit: 2 })).toHaveLength(2);

    const tracks = await search({ q: 'email marketing' });
    expect(tracks[0]).toMatchObject({ kind: 'track', id: 'email-marketing', title: 'Email Marketing', url: '/learn/email-marketing', subtitle: 'Track · 2 lessons' });

    expect(await search({ q: '' })).toEqual([]);
    expect(await search({ q: 'a' })).toEqual([]);
    expect(await search({ q: 'zzzzqqqq' })).toEqual([]);
    for (const q of ['"unbalanced', 'AND OR NOT', 'title:offer*', '(((', '*', 'offer -statement', "it's NEAR(offer)"]) {
      expect((await pro.get('/api/search/lessons', { query: { q } })).status).toBe(200);
    }
    expect((await pro.get('/api/search/lessons', { query: { q: 'offer', level: 'expert' } })).status).toBe(400);
    expect((await pro.get('/api/search/lessons', { query: { q: 'x'.repeat(201) } })).status).toBe(400);
    expect((await t.anon.get('/api/search/lessons', { query: { q: 'offer' } })).status).toBe(401);
  });

  it('lists locked lessons without quoting their body', async () => {
    const free = await t.signUp();
    const body = t.ctx.content.getLesson(FIXTURE.proLesson)?.markdown ?? '';
    const hits = (await free.get<LessonSearchHit[]>('/api/search/lessons', { query: { q: 'guarantee' } })).data;
    const locked = hits.find((hit) => hit.id === FIXTURE.proLesson);
    expect(locked).toMatchObject({ locked: true, state: 'locked', snippet: t.ctx.content.getLesson(FIXTURE.proLesson)?.summary });
    expect(body).not.toContain(locked?.snippet ?? '');
  });

  it('rebuilds the index when the library reloads, and only then', async () => {
    await t.close();
    t = createTestApp({ modules: [learning], writableContent: true });
    const ada = await t.signUp();
    const find = async (q: string) => (await ada.get<LessonSearchHit[]>('/api/search/lessons', { query: { q } })).data.map((hit) => hit.id);
    const indexed = (): number => t.ctx.db.get<{ n: number }>('SELECT COUNT(*) AS n FROM learning_search')?.n ?? 0;
    expect(indexed()).toBe(FIXTURE.lessons.length);
    expect(await find('zeppelin')).toEqual([]);

    // A writer delivers a planned lesson.
    const planned = t.ctx.content.getTrack('offers')?.planned.find((lesson) => `offers/${lesson.slug}` === FIXTURE.plannedOnlyLesson);
    if (!planned) throw new Error('The fixture curriculum no longer plans this lesson');
    const source = readFileSync(join(FIXTURE_CONTENT_DIR, 'lessons', 'offers', 'offer-statement-basics.md'), 'utf8');
    writeFileSync(
      join(t.ctx.config.contentDir, 'lessons', 'offers', `${planned.slug}.md`),
      source
        .replace(`id: "${FIXTURE.freeLesson}"`, `id: "${FIXTURE.plannedOnlyLesson}"`)
        .replace(/^title: .*$/m, `title: ${JSON.stringify(planned.title)}`)
        .replace(/^order: .*$/m, `order: ${planned.order}`)
        .replace('Most marketing problems', 'Think of a zeppelin. Most marketing problems'),
    );
    expect(t.ctx.content.reload()).toMatchObject({ ok: true, lessons: FIXTURE.lessons.length + 1 });
    expect(indexed()).toBe(FIXTURE.lessons.length + 1);
    expect(await find('zeppelin')).toEqual([FIXTURE.plannedOnlyLesson]);
    expect((await ada.get<TrackDetail>('/api/learning/tracks/offers')).data.modules[0]?.upcoming).toEqual(['Offer Foundations: Practice Session 5']);

    // Restarting on the same database with the same library does not rebuild.
    const lines: string[] = [];
    const again = createTestApp({
      modules: [learning],
      dataDir: t.dataDir,
      contentDir: t.ctx.config.contentDir,
      logLevel: 'info',
      logSink: (_level, line) => void lines.push(line),
    });
    try {
      expect(lines.some((line) => line.includes('Lesson search index rebuilt'))).toBe(false);
      expect(again.ctx.db.get<{ n: number }>('SELECT COUNT(*) AS n FROM learning_search')?.n).toBe(FIXTURE.lessons.length + 1);
    } finally {
      await again.close();
    }
  });

  it('strips Markdown and query syntax', () => {
    expect(plainText('## The Core Idea\n\n**Bold** and *italic* with a [link](https://example.com).\n\n| A | B |\n| --- | --- |\n| 1 | 2 |\n\n- [x] done\n1. step')).toBe(
      'Bold and italic with a link. A B 1 2 done step',
    );
    expect(searchTerms('  "Offer" AND offer* (NEAR) émigré-2  ')).toEqual(['offer', 'and', 'near', 'émigré', '2']);
    expect(searchTerms('***')).toEqual([]);
    expect(plainText('### A smaller heading\n\nText')).toBe('A smaller heading Text');
  });
});

describe('stats and seed', () => {
  it('reports a member’s own stats, the public stats of any member and the platform counters', async () => {
    const ada = await t.signUp({ tier: 'pro' });
    const grace = await t.signUp();
    await completeAll(ada, OFFERS);
    await ada.post(api('email-marketing/welcome-email-first-win', 'start'));
    await ada.post(api(FIXTURE.freeLesson, 'quiz'), { answers: [...FIXTURE.quizAnswers] });
    await ada.post(api(FIXTURE.proLesson, 'quiz'), { answers: ONE_OF_THREE });
    await ada.put(api(FIXTURE.freeLesson, 'bookmark'));
    await ada.put(api(FIXTURE.freeLesson, 'note'), { body: 'Keep this.' });
    const minutes = OFFERS.reduce((sum, id) => sum + (t.ctx.content.getLesson(id)?.minutes ?? 0), 0);

    const mine = (await ada.get<MyLearningStats>('/api/learning/stats')).data;
    expect(mine).toEqual({
      userId: ada.id,
      lessonsCompleted: 4,
      lessonsInProgress: 1,
      tracksCompleted: 1,
      minutesLearned: minutes,
      quizzesPassed: 1,
      averageQuizScore: 67,
      bookmarks: 1,
      notes: 1,
      week: { goal: 5, completed: 4 },
    });

    // Any signed-in member may see the public numbers of another member, and nothing more.
    const seen = await grace.get<PublicLearningStats>(`/api/users/${ada.id}/learning-stats`);
    expect(seen.status).toBe(200);
    expect(seen.data).toEqual({ userId: ada.id, lessonsCompleted: 4, tracksCompleted: 1, minutesLearned: minutes });
    expect((await ada.get<PublicLearningStats>(`/api/users/${grace.id}/learning-stats`)).data).toEqual({
      userId: grace.id,
      lessonsCompleted: 0,
      tracksCompleted: 0,
      minutesLearned: 0,
    });

    expect((await t.anon.get(`/api/users/${ada.id}/learning-stats`)).status).toBe(401);
    expect((await t.anon.get('/api/learning/stats')).status).toBe(401);
    expect((await grace.get('/api/users/no-such-member/learning-stats')).status).toBe(404);
    ada.update({ status: 'suspended' });
    expect((await grace.get(`/api/users/${ada.id}/learning-stats`)).status).toBe(404);

    expect(t.ctx.stats.collect().learning).toEqual({
      lessonsStarted: 5,
      lessonsCompleted: 4,
      quizzesPassed: 1,
      tracksCompleted: 1,
      activeLearners7d: 1,
    });
  });

  it('seeds demo history for the demo members once, without emitting events', async () => {
    const leo = await t.signUp({ handle: 'leo_brandt', tier: 'pro' });
    const sam = await t.signUp({ handle: 'sam_whitfield' });
    const bystander = await t.signUp();
    leo.update({ settings: { interests: ['email-marketing'] } });
    const events = [...record('lesson.completed'), ...record('quiz.passed'), ...record('track.completed')];

    await learning.seed?.(t.ctx);
    const count = (table: string, userId: string): number =>
      t.ctx.db.get<{ n: number }>(`SELECT COUNT(*) AS n FROM ${table} WHERE user_id = ?`, userId)?.n ?? 0;
    const before = { progress: count('learning_progress', leo.id), notes: count('learning_notes', leo.id), bookmarks: count('learning_bookmarks', leo.id) };
    expect(before.progress).toBeGreaterThan(0);
    expect(before.notes).toBe(1);

    await learning.seed?.(t.ctx);
    expect({ progress: count('learning_progress', leo.id), notes: count('learning_notes', leo.id), bookmarks: count('learning_bookmarks', leo.id) }).toEqual(before);
    expect(count('learning_progress', bystander.id)).toBe(0);
    expect(events).toEqual([]);

    // The seeded history reads like real history through the API, and respects each member's plan.
    const stats = (await leo.get<MyLearningStats>('/api/learning/stats')).data;
    expect(stats.lessonsCompleted).toBeGreaterThan(0);
    expect(stats.minutesLearned).toBeGreaterThan(0);
    expect((await leo.get<Page<SavedNote>>('/api/learning/notes')).data.items[0]?.body).toMatch(/^Demo note:/);
    const samLessons = t.ctx.db.all<{ lesson_id: string }>('SELECT lesson_id FROM learning_progress WHERE user_id = ?', sam.id);
    expect(samLessons.length).toBeGreaterThan(0);
    expect(samLessons.every((row) => t.ctx.content.getLesson(row.lesson_id)?.module === 1)).toBe(true);
  });

  it('works for the browser client too: cookie plus the X-Guild-Client header', async () => {
    const ada = await t.signUp();
    expect((await ada.browser.post(api(FIXTURE.freeLesson, 'complete'))).status).toBe(200);
    expect((await ada.browser.put(api(FIXTURE.freeLesson, 'note'), { body: 'From the browser.' })).status).toBe(200);
    expect((await ada.browser.get<LibraryOverview>('/api/learning/library')).data.totals.completedLessons).toBe(1);
  });

  it('survives a lesson leaving the library after a member made progress on it', async () => {
    await t.close();
    t = createTestApp({ modules: [learning], writableContent: true });
    const ada = await t.signUp();
    await completeAll(ada, [FIXTURE.freeLesson]);
    await ada.post(api('offers/find-the-weakest-lever', 'start'));
    await ada.put(api('offers/find-the-weakest-lever', 'bookmark'));
    await ada.put(api('offers/find-the-weakest-lever', 'note'), { body: 'About to vanish.' });

    writeFileSync(join(t.ctx.config.contentDir, 'lessons', 'offers', 'find-the-weakest-lever.md'), 'half-written');
    expect(t.ctx.content.reload().ok).toBe(true);
    expect(t.ctx.content.getLesson('offers/find-the-weakest-lever')).toBeUndefined();

    expect((await ada.get<LibraryOverview>('/api/learning/library')).data.tracks[0]?.progress).toMatchObject({ lessons: 3, completed: 1, started: 0 });
    expect((await ada.get<ContinueLearning>('/api/learning/continue')).data.current?.id).toBe('offers/proof-before-promise');
    expect((await ada.get<Page<SavedBookmark>>('/api/learning/bookmarks')).data.items).toEqual([
      expect.objectContaining({ lessonId: 'offers/find-the-weakest-lever', lesson: null }),
    ]);
    expect((await ada.get<Page<SavedNote>>('/api/learning/notes')).data.items[0]).toMatchObject({ body: 'About to vanish.', lesson: null });
    expect((await ada.get<LessonSearchHit[]>('/api/search/lessons', { query: { q: 'weakest lever' } })).data.map((hit) => hit.id)).not.toContain(
      'offers/find-the-weakest-lever',
    );
    // What is gone can still be cleaned up.
    expect((await ada.delete(api('offers/find-the-weakest-lever', 'bookmark'))).status).toBe(200);
    expect((await ada.delete(api('offers/find-the-weakest-lever', 'note'))).status).toBe(200);
    expect((await ada.get<Page<SavedBookmark>>('/api/learning/bookmarks')).data.items).toEqual([]);
    expect((await ada.get<MyLearningStats>('/api/learning/stats')).data).toMatchObject({ lessonsCompleted: 1, lessonsInProgress: 1 });
  });
});

describe('a renamed lesson', () => {
  const OLD = FIXTURE.freeLesson;
  const NEW = 'offers/write-your-offer-statement';
  const slugOf = (lessonId: string): string => lessonId.split('/')[1] ?? '';
  let lines: string[];

  beforeEach(async () => {
    await t.close();
    lines = [];
    t = createTestApp({ modules: [learning], writableContent: true, logLevel: 'info', logSink: (_level, line) => void lines.push(line) });
  });

  it('keeps every member’s progress, quiz result, note and bookmark, and is not a first time again', async () => {
    const ada = await t.signUp();
    const grace = await t.signUp();
    await completeAll(ada, [OLD]);
    await ada.post(api(OLD, 'quiz'), { answers: FIXTURE.quizAnswers });
    await ada.put(api(OLD, 'note'), { body: 'Lead with the outcome.' });
    await ada.put(api(OLD, 'bookmark'));
    await grace.post(api(OLD, 'start'));
    const before = (await ada.get<MyLearningStats>('/api/learning/stats')).data;
    expect(before).toMatchObject({ lessonsCompleted: 1, quizzesPassed: 1, bookmarks: 1, notes: 1 });

    renameLessonOnDisk(t.ctx.config.contentDir, 'offers', slugOf(OLD), slugOf(NEW), [slugOf(OLD)]);
    expect(t.ctx.content.reload()).toMatchObject({ ok: true, lessons: FIXTURE.lessons.length });
    expect(lines.some((line) => line.includes('Renamed lessons kept their progress, notes and bookmarks') && line.includes('"progress":2'))).toBe(true);
    expect(lines.some((line) => line.includes('no longer in the library'))).toBe(false);

    // A link made before the rename still opens the lesson, under the id it has now.
    expect((await ada.get<LessonDetail>(api(OLD))).data.lesson.id).toBe(NEW);
    const detail = (await ada.get<LessonDetail>(api(NEW))).data;
    expect(detail.lesson).toMatchObject({ id: NEW, state: 'completed', quizPassed: true });
    expect(detail.lastQuiz).toMatchObject({ score: 3, passed: true, attempts: 1 });
    expect(detail.note).toMatchObject({ lessonId: NEW, body: 'Lead with the outcome.' });
    expect(detail.bookmarked).toBe(true);
    expect((await grace.get<LessonDetail>(api(NEW))).data.lesson.state).toBe('started');
    expect((await ada.get<TrackDetail>('/api/learning/tracks/offers')).data.progress).toMatchObject({ completed: 1, started: 0 });
    expect((await ada.get<Page<SavedBookmark>>('/api/learning/bookmarks')).data.items).toEqual([
      expect.objectContaining({ lessonId: NEW, lesson: expect.objectContaining({ id: NEW }) }),
    ]);
    expect((await ada.get<Page<SavedNote>>('/api/learning/notes')).data.items).toEqual([
      expect.objectContaining({ lessonId: NEW, body: 'Lead with the outcome.', lesson: expect.objectContaining({ id: NEW }) }),
    ]);

    // Doing it again is a revisit: nothing is announced as a first time, so nothing is paid or counted twice.
    const completions = record('lesson.completed');
    const passes = record('quiz.passed');
    expect((await ada.post<CompleteLessonResult>(api(NEW, 'complete'))).data.firstTime).toBe(false);
    expect((await ada.post<QuizResult>(api(NEW, 'quiz'), { answers: FIXTURE.quizAnswers })).data.firstPass).toBe(false);
    expect(completions).toEqual([{ userId: ada.id, lessonId: NEW, trackId: 'offers', firstTime: false }]);
    expect(passes).toEqual([expect.objectContaining({ lessonId: NEW, firstTime: false })]);
    expect((await ada.get<MyLearningStats>('/api/learning/stats')).data).toEqual(before);

    // A restart finds nothing left to move.
    lines.length = 0;
    const again = createTestApp({
      modules: [learning],
      dataDir: t.dataDir,
      contentDir: t.ctx.config.contentDir,
      logLevel: 'info',
      logSink: (_level, line) => void lines.push(line),
    });
    try {
      expect(lines.some((line) => line.includes('Renamed lessons kept'))).toBe(false);
      expect(again.ctx.db.get<{ n: number }>('SELECT COUNT(*) AS n FROM learning_progress WHERE lesson_id = ?', NEW)?.n).toBe(2);
    } finally {
      await again.close();
    }
  });

  it('tells the operator what a rename that was not declared costs, and repairs it once it is declared', async () => {
    const ada = await t.signUp();
    const grace = await t.signUp();
    await completeAll(ada, [OLD]);
    await ada.post(api(OLD, 'quiz'), { answers: TWO_OF_THREE });
    await ada.put(api(OLD, 'note'), { body: 'Written before the rename.' });
    await ada.put(api(OLD, 'bookmark'));
    await completeAll(grace, [OLD]);
    const firstCompletion = t.ctx.db.get<{ at: string }>('SELECT completed_at AS at FROM learning_progress WHERE user_id = ? AND lesson_id = ?', ada.id, OLD)?.at;

    renameLessonOnDisk(t.ctx.config.contentDir, 'offers', slugOf(OLD), slugOf(NEW));
    expect(t.ctx.content.reload().ok).toBe(true);
    const warning = lines.find((line) => line.includes('Lessons that members have progress on are no longer in the library'));
    expect(warning).toContain(`"listed":[{"lessonId":"${OLD}","members":2}]`);
    expect(warning).toContain('formerSlugs');
    expect(warning).toContain('earns its XP a second time');
    // Said once, when it happens: the next load has nothing new to report.
    lines.length = 0;
    expect(t.ctx.content.reload().ok).toBe(true);
    expect(lines.some((line) => line.includes('no longer in the library'))).toBe(false);

    // Meanwhile the renamed lesson is a new lesson to Ada: she does it again and saves it again.
    expect((await ada.get<LessonDetail>(api(NEW))).data).toMatchObject({ lesson: { state: 'available' }, note: null, bookmarked: false });
    expect((await ada.post<CompleteLessonResult>(api(NEW, 'complete'))).data.firstTime).toBe(true);
    await ada.post(api(NEW, 'quiz'), { answers: FIXTURE.quizAnswers });
    await ada.put(api(NEW, 'note'), { body: 'Written after the rename.' });
    await ada.put(api(NEW, 'bookmark'));
    expect((await ada.get<MyLearningStats>('/api/learning/stats')).data).toMatchObject({ lessonsCompleted: 2, quizzesPassed: 2 });

    // The operator declares the rename: one lesson again, with the best of both rows.
    renameLessonOnDisk(t.ctx.config.contentDir, 'offers', slugOf(NEW), slugOf(NEW), [slugOf(OLD)]);
    expect(t.ctx.content.reload().ok).toBe(true);
    const stats = (await ada.get<MyLearningStats>('/api/learning/stats')).data;
    expect(stats).toMatchObject({ lessonsCompleted: 1, quizzesPassed: 1, averageQuizScore: 100, bookmarks: 1 });
    expect(stats.minutesLearned).toBe(t.ctx.content.getLesson(NEW)?.minutes);
    const row = t.ctx.db.get<{ completed_at: string; quiz_attempts: number; quiz_best_score: number }>(
      'SELECT completed_at, quiz_attempts, quiz_best_score FROM learning_progress WHERE user_id = ? AND lesson_id = ?',
      ada.id,
      NEW,
    );
    expect(row).toEqual({ completed_at: firstCompletion, quiz_attempts: 2, quiz_best_score: 3 });
    expect(t.ctx.db.get<{ n: number }>('SELECT COUNT(*) AS n FROM learning_progress WHERE lesson_id = ?', OLD)?.n).toBe(0);
    expect((await grace.get<LessonDetail>(api(NEW))).data.lesson.state).toBe('completed');
    // Neither note is thrown away: the newer one is on the lesson, the older one stays in her saved notes.
    expect((await ada.get<LessonDetail>(api(NEW))).data.note?.body).toBe('Written after the rename.');
    expect((await ada.get<Page<SavedNote>>('/api/learning/notes')).data.items.map((note) => [note.lessonId, note.body, note.lesson?.id ?? null])).toEqual(
      expect.arrayContaining([
        [NEW, 'Written after the rename.', NEW],
        [OLD, 'Written before the rename.', null],
      ]),
    );
    expect((await ada.post<CompleteLessonResult>(api(NEW, 'complete'))).data.firstTime).toBe(false);
  });

  it('never moves progress away from a lesson that is still in the library', async () => {
    const ada = await t.signUp();
    await completeAll(ada, [OLD, 'offers/find-the-weakest-lever']);

    // A mistake in the curriculum: the "former" slug is a lesson that still exists.
    renameLessonOnDisk(t.ctx.config.contentDir, 'offers', 'find-the-weakest-lever', 'find-the-weakest-lever', [slugOf(OLD)]);
    expect(t.ctx.content.reload().ok).toBe(true);
    expect(lines.some((line) => line.includes('A lesson rename in the curriculum was ignored') && line.includes(`\\"${slugOf(OLD)}\\" is the slug of a lesson in this track`))).toBe(true);
    expect((await ada.get<LessonDetail>(api(OLD))).data.lesson.state).toBe('completed');
    expect((await ada.get<MyLearningStats>('/api/learning/stats')).data.lessonsCompleted).toBe(2);
  });

  it('reads the renames a curriculum declares and refuses the ones it cannot follow safely', () => {
    const tracks = [
      {
        id: 'offers',
        planned: [
          { slug: 'write-your-offer', formerSlugs: ['offer-basics', 'offer-statement'] },
          { slug: 'weakest-lever', formerSlugs: ['write-your-offer', 'offer-basics', 'Not A Slug', 7] },
          { slug: 'proof-first', formerSlugs: 'proof' },
          { slug: 'guarantees' },
        ],
      },
      { id: 'email', planned: [{ slug: 'welcome', formerSlugs: ['offer-basics'] }] },
    ];
    const { renames, problems } = lessonRenames(tracks);
    expect(renames).toEqual([
      { formerId: 'offers/offer-basics', lessonId: 'offers/write-your-offer', trackId: 'offers' },
      { formerId: 'offers/offer-statement', lessonId: 'offers/write-your-offer', trackId: 'offers' },
      // The same slug in another track is another lesson.
      { formerId: 'email/offer-basics', lessonId: 'email/welcome', trackId: 'email' },
    ]);
    expect(problems).toEqual([
      'content/curriculum/offers.json, lesson "weakest-lever": the former slug "write-your-offer" is the slug of a lesson in this track',
      'content/curriculum/offers.json, lesson "weakest-lever": the former slug "offer-basics" is already listed by lesson "write-your-offer"',
      'content/curriculum/offers.json, lesson "weakest-lever": the former slug "Not A Slug" is not a lowercase kebab-case slug',
      'content/curriculum/offers.json, lesson "weakest-lever": the former slug 7 is not a lowercase kebab-case slug',
      'content/curriculum/offers.json, lesson "proof-first": "formerSlugs" must be a list of slugs',
    ]);
    expect(lessonRenames(t.ctx.content.tracks)).toEqual({ renames: [], problems: [] });
  });
});
