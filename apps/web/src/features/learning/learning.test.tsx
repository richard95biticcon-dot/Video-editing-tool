import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { BRAND, type SearchHit } from '@guild/shared';
import type {
  ContinueLearning as ContinueLearningData,
  LearningPath,
  LessonCard,
  LessonDetail,
  LessonProgress,
  LessonSearchHit,
  LessonSummary,
  LibraryOverview,
  QuizResult,
  TrackDetail,
  TrackSummary,
} from '@guild/shared/learning';
import { realtime } from '@/lib/realtime.ts';
import { fail, makeUser, mockApi, ok, renderApp, requestsTo, type MockRoute } from '@/test/utils.tsx';
import { splitSections } from './lesson/sections.ts';
import LessonPage from './pages/LessonPage.tsx';
import LibraryPage from './pages/LibraryPage.tsx';
import PathsPage from './pages/PathsPage.tsx';
import SavedPage from './pages/SavedPage.tsx';
import SearchPage from './pages/SearchPage.tsx';
import TrackPage from './pages/TrackPage.tsx';
import ContinueLearning from './widgets/ContinueLearning.tsx';
import UserLearningStats from './widgets/UserLearningStats.tsx';

// The slots below the lesson belong to other features; the reader only has to mount them with the right props.
vi.mock('@/features/ai/LessonCoach.tsx', () => ({
  default: ({ lessonId, lessonTitle }: { lessonId: string; lessonTitle: string }) => <div data-testid="coach-slot">{`${lessonId}|${lessonTitle}`}</div>,
}));
vi.mock('@/features/community/LessonDiscussion.tsx', () => ({
  default: ({ lessonId, lessonTitle }: { lessonId: string; lessonTitle: string }) => <div data-testid="discussion-slot">{`${lessonId}|${lessonTitle}`}</div>,
}));

// --- fixtures --------------------------------------------------------------------------------------------------

function makeLesson(overrides: Partial<LessonSummary> = {}): LessonSummary {
  return {
    id: 'offers/offer-statement-basics',
    trackId: 'offers',
    slug: 'offer-statement-basics',
    title: 'Write a One-Sentence Offer Statement',
    module: 1,
    order: 1,
    level: 'beginner',
    summary: 'Make one clear improvement this week, and measure whether it worked.',
    minutes: 6,
    locked: false,
    requiredTier: 'free',
    state: 'available',
    quizPassed: false,
    ...overrides,
  };
}

const makeCard = (overrides: Partial<LessonCard> = {}): LessonCard => ({
  ...makeLesson(),
  trackTitle: 'Irresistible Offers',
  moduleTitle: 'Offer Foundations',
  ...overrides,
});

function makeTrackSummary(overrides: Partial<TrackSummary> = {}): TrackSummary {
  return {
    id: 'offers',
    title: 'Irresistible Offers',
    category: 'offers-monetization',
    tagline: 'Build offers people are glad to say yes to.',
    thinkers: ['Alex Hormozi — $100M Offers', 'Dan Kennedy — Magnetic Marketing'],
    lessons: 40,
    minutes: 240,
    levels: { beginner: 15, intermediate: 15, advanced: 10 },
    interest: false,
    progress: { lessons: 40, completed: 0, started: 0, percent: 0, completedAt: null },
    ...overrides,
  };
}

const LIBRARY: LibraryOverview = {
  categories: [
    { id: 'offers-monetization', title: 'Offers & Monetization', tracks: 1 },
    { id: 'acquisition', title: 'Lead Generation & Traffic', tracks: 2 },
  ],
  tracks: [
    makeTrackSummary({ progress: { lessons: 40, completed: 10, started: 1, percent: 25, completedAt: null } }),
    makeTrackSummary({
      id: 'email-marketing',
      title: 'Email Marketing',
      category: 'acquisition',
      tagline: 'Turn a list into a relationship that sells.',
      thinkers: ['Common email practice: the welcome sequence'],
      interest: true,
    }),
    makeTrackSummary({
      id: 'seo',
      title: 'SEO & AI Search Visibility',
      category: 'acquisition',
      tagline: 'Be found by people who are already looking.',
      thinkers: [],
      levels: { beginner: 20, intermediate: 20, advanced: 0 },
    }),
  ],
  totals: { tracks: 3, lessons: 120, minutes: 720, completedLessons: 10, completedTracks: 0 },
};

const BODY = [
  '## The Core Idea',
  '',
  'Most marketing problems are clarity problems in disguise.',
  '',
  '## How to Apply It',
  '',
  '1. **Write the first version quickly.**',
  '2. Run the four tests.',
  '',
  '## Action Step',
  '',
  'Set a timer for fifteen minutes.',
].join('\n');

const NO_PROGRESS: LessonProgress = {
  state: 'available',
  startedAt: null,
  completedAt: null,
  quizBestScore: null,
  quizTotal: null,
  quizAttempts: 0,
  quizPassed: false,
};

function makeDetail(overrides: Partial<LessonDetail> = {}): LessonDetail {
  return {
    lesson: {
      ...makeLesson(),
      objectives: ['Explain what an offer statement is', 'Create a first offer statement', 'Choose one number to watch'],
      buildsOn: ['Alex Hormozi — $100M Offers: the value equation'],
      tags: ['offers', 'messaging'],
      updated: '2026-12',
      wordCount: 900,
    },
    track: { id: 'offers', title: 'Irresistible Offers', thinkers: [], moduleTitle: 'Offer Foundations', position: 1, lessons: 40 },
    body: BODY,
    quiz: [
      { question: 'What should you do next?', options: ['Start over', 'Rewrite the vague part', 'Add a promise', 'Ask for a vote'] },
      { question: 'When should you choose the number?', options: ['Before you change anything', 'Afterwards', 'If it fails', 'Whenever'] },
      { question: 'Why is an outsider a better tester?', options: ['More critical', 'Less busy', 'Cares more', 'Lacks the context'] },
    ],
    lastQuiz: null,
    previous: null,
    next: makeLesson({ id: 'offers/find-the-weakest-lever', slug: 'find-the-weakest-lever', title: 'Find the Weakest Lever', order: 2 }),
    progress: NO_PROGRESS,
    bookmarked: false,
    note: null,
    ...overrides,
  };
}

const STARTED: LessonProgress = { ...NO_PROGRESS, state: 'started', startedAt: '2026-12-20T10:00:00.000Z' };

function makeQuizResult(selected: number[]): QuizResult {
  const answers = [1, 0, 3];
  const questions = selected.map((choice, index) => ({
    selected: choice,
    answer: answers[index] ?? 0,
    correct: choice === answers[index],
    explanation: `Reason ${index + 1}.`,
  }));
  const score = questions.filter((question) => question.correct).length;
  return {
    lessonId: 'offers/offer-statement-basics',
    score,
    total: 3,
    passed: score >= 2,
    firstPass: score >= 2,
    bestScore: score,
    attempts: 1,
    questions,
    progress: { ...STARTED, quizBestScore: score, quizTotal: 3, quizAttempts: 1, quizPassed: score >= 2 },
  };
}

const LESSON_URL = '/api/learning/lessons/offers/offer-statement-basics';

function mockLesson(detail: LessonDetail, extra: Record<string, MockRoute> = {}) {
  return mockApi({
    'GET /api/auth/me': ok(makeUser()),
    [`GET ${LESSON_URL}`]: ok(detail),
    [`POST ${LESSON_URL}/start`]: ok(STARTED),
    ...extra,
  });
}

const renderLesson = () => renderApp(<LessonPage />, { path: '/learn/offers/offer-statement-basics', route: '/learn/:trackId/:lessonSlug' });

// --- tests -----------------------------------------------------------------------------------------------------

describe('splitSections', () => {
  it('splits a lesson at its second-level headings and gives each a unique id', () => {
    const sections = splitSections(`Intro line.\n\n${BODY}\n\n## Action Step\n\nAgain.`);
    expect(sections.map((section) => [section.id, section.title])).toEqual([
      ['section-introduction', ''],
      ['section-the-core-idea', 'The Core Idea'],
      ['section-how-to-apply-it', 'How to Apply It'],
      ['section-action-step', 'Action Step'],
      ['section-action-step-2', 'Action Step'],
    ]);
    expect(sections[2]?.markdown).toContain('1. **Write the first version quickly.**');
    expect(sections[2]?.markdown).not.toContain('##');
  });

  it('leaves headings inside code fences alone', () => {
    const sections = splitSections('## One\n\n```md\n## Not a heading\n```\n\n### Smaller\n\ntext');
    expect(sections).toHaveLength(1);
    expect(sections[0]?.markdown).toContain('## Not a heading');
    expect(sections[0]?.markdown).toContain('### Smaller');
  });
});

describe('LibraryPage', () => {
  const mockLibrary = (extra: Record<string, MockRoute> = {}) =>
    mockApi({ 'GET /api/auth/me': ok(makeUser()), 'GET /api/learning/library': ok(LIBRARY), ...extra });

  it('shows tracks by category with progress, and what is in progress first', async () => {
    mockLibrary();
    renderApp(<LibraryPage />, { path: '/learn' });

    expect(await screen.findByRole('heading', { level: 1, name: 'Library' })).toBeInTheDocument();
    expect(await screen.findByText(/120 lessons in 3 tracks/)).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 2, name: 'Pick up where you left off' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 2, name: 'Offers & Monetization' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 2, name: 'Lead Generation & Traffic' })).toBeInTheDocument();

    const [progress] = screen.getAllByRole('progressbar', { name: 'Progress in Irresistible Offers' });
    expect(progress).toHaveAttribute('aria-valuetext', '10 of 40 done');
    expect(screen.getByText('Your interest')).toBeInTheDocument();
    expect(screen.getAllByText(/Builds on Alex Hormozi, Dan Kennedy/).length).toBeGreaterThan(0);
    expect(screen.getAllByRole('link', { name: /Email Marketing/ })[0]).toHaveAttribute('href', '/learn/email-marketing');
    // The credit notice goes wherever the names appear.
    expect(screen.getByText(new RegExp(BRAND.independenceNotice.slice(0, 40)))).toBeInTheDocument();
  });

  it('filters by category and by level', async () => {
    mockLibrary();
    const user = userEvent.setup();
    renderApp(<LibraryPage />, { path: '/learn' });

    await user.click(await screen.findByRole('button', { name: 'Lead Generation & Traffic' }));
    expect(screen.queryByRole('heading', { level: 3, name: 'Irresistible Offers' })).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 3, name: 'Email Marketing' })).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('2 tracks match');

    await user.click(screen.getByRole('radio', { name: 'Advanced' }));
    // The SEO fixture has no advanced lessons.
    expect(screen.queryByRole('heading', { level: 3, name: 'SEO & AI Search Visibility' })).not.toBeInTheDocument();
    expect(screen.getByText('10 advanced lessons of 40')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Email Marketing/ })).toHaveAttribute('href', '/learn/email-marketing?level=advanced');

    await user.click(screen.getByRole('button', { name: 'Clear' }));
    expect(screen.getByRole('heading', { level: 3, name: 'SEO & AI Search Visibility' })).toBeInTheDocument();
  });

  it('searches tracks as you type and lists matching lessons from the server', async () => {
    const hits: LessonSearchHit[] = [
      {
        kind: 'lesson',
        id: 'email-marketing/welcome-email-first-win',
        title: 'Send a Welcome Email That Delivers a First Win',
        subtitle: 'Email Marketing · Beginner · 6 min',
        url: '/learn/email-marketing/welcome-email-first-win',
        trackId: 'email-marketing',
        trackTitle: 'Email Marketing',
        snippet: 'A welcome email …',
        level: 'beginner',
        minutes: 6,
        locked: false,
        state: 'available',
      },
    ];
    const fetchMock = mockLibrary({ 'GET /api/search/lessons': ok(hits) });
    const user = userEvent.setup();
    renderApp(<LibraryPage />, { path: '/learn' });

    await user.type(await screen.findByRole('searchbox', { name: 'Search the library' }), 'email');
    expect(await screen.findByRole('link', { name: /Send a Welcome Email/ })).toHaveAttribute('href', '/learn/email-marketing/welcome-email-first-win');
    await waitFor(() => expect(screen.queryByRole('heading', { level: 3, name: 'Irresistible Offers' })).not.toBeInTheDocument());
    expect(screen.getByRole('heading', { level: 3, name: 'Email Marketing' })).toBeInTheDocument();
    expect(requestsTo(fetchMock, 'GET /api/search/lessons').at(-1)?.url.searchParams.get('q')).toBe('email');
    expect(screen.getByRole('link', { name: 'All results' })).toHaveAttribute('href', '/search?q=email');
  });

  it('handles an empty library and a failed request', async () => {
    mockApi({
      'GET /api/auth/me': ok(makeUser()),
      'GET /api/learning/library': ok({ categories: [], tracks: [], totals: { tracks: 0, lessons: 0, minutes: 0, completedLessons: 0, completedTracks: 0 } }),
    });
    const first = renderApp(<LibraryPage />, { path: '/learn' });
    expect(await screen.findByText('The library is being stocked')).toBeInTheDocument();
    first.unmount();

    mockApi({ 'GET /api/auth/me': ok(makeUser()), 'GET /api/learning/library': fail(403, 'forbidden', 'Not for you') });
    renderApp(<LibraryPage />, { path: '/learn' });
    expect(await screen.findByRole('alert')).toHaveTextContent('Not for you');
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument();
  });
});

describe('TrackPage', () => {
  const TRACK: TrackDetail = {
    id: 'offers',
    title: 'Irresistible Offers',
    category: { id: 'offers-monetization', title: 'Offers & Monetization' },
    tagline: 'Build offers people are glad to say yes to.',
    scope: 'Designing the offer itself.',
    thinkers: ['Alex Hormozi — $100M Offers'],
    overview: 'How to design the offer itself.',
    outcomes: ['Diagnose which part of an offer is weak', 'Choose a guarantee you can afford'],
    lessons: 3,
    minutes: 18,
    interest: true,
    progress: { lessons: 3, completed: 1, started: 0, percent: 33, completedAt: null },
    modules: [
      {
        number: 1,
        title: 'Offer Foundations',
        description: 'The foundations of an offer.',
        locked: false,
        requiredTier: 'free',
        lessons: [makeLesson({ state: 'completed' }), makeLesson({ id: 'offers/find-the-weakest-lever', slug: 'find-the-weakest-lever', title: 'Find the Weakest Lever', order: 2 })],
        completed: 1,
        minutes: 12,
        upcoming: ['Offer Foundations: Practice Session 4'],
      },
      {
        number: 2,
        title: 'Value and Proof',
        description: 'Proof and guarantees.',
        locked: true,
        requiredTier: 'pro',
        lessons: [
          makeLesson({
            id: 'offers/guarantee-you-can-afford',
            slug: 'guarantee-you-can-afford',
            title: 'Design a Guarantee You Can Afford',
            module: 2,
            level: 'intermediate',
            locked: true,
            requiredTier: 'pro',
            state: 'locked',
          }),
        ],
        completed: 0,
        minutes: 6,
        upcoming: [],
      },
    ],
    nextLesson: makeLesson({ id: 'offers/find-the-weakest-lever', slug: 'find-the-weakest-lever', title: 'Find the Weakest Lever', order: 2 }),
  };

  const renderTrack = (path = '/learn/offers') => renderApp(<TrackPage />, { path, route: '/learn/:trackId' });

  it('shows the hero, outcomes, progress, credits and a module accordion with lock badges', async () => {
    mockApi({ 'GET /api/auth/me': ok(makeUser()), 'GET /api/learning/tracks/offers': ok(TRACK) });
    const user = userEvent.setup();
    renderTrack();

    expect(await screen.findByRole('heading', { level: 1, name: 'Irresistible Offers' })).toBeInTheDocument();
    expect(screen.getByText('Build offers people are glad to say yes to.')).toBeInTheDocument();
    expect(screen.getByText('Diagnose which part of an offer is weak')).toBeInTheDocument();
    expect(screen.getByText('Alex Hormozi — $100M Offers')).toBeInTheDocument();
    expect(screen.getByText(new RegExp(BRAND.independenceNotice.slice(0, 40)))).toBeInTheDocument();
    expect(screen.getByRole('progressbar', { name: 'Progress in Irresistible Offers' })).toHaveAttribute('aria-valuenow', '1');
    expect(screen.getByRole('link', { name: 'Continue' })).toHaveAttribute('href', '/learn/offers/find-the-weakest-lever');

    // The module the member resumes in is open; the others are closed until asked for.
    const first = screen.getByRole('button', { name: /Module 1.*Offer Foundations/ });
    const second = screen.getByRole('button', { name: /Module 2.*Value and Proof/ });
    expect(first).toHaveAttribute('aria-expanded', 'true');
    expect(second).toHaveAttribute('aria-expanded', 'false');
    expect(within(second).getByText('Pro')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Completed.*Write a One-Sentence Offer Statement/ })).toHaveAttribute('href', '/learn/offers/offer-statement-basics');
    expect(screen.getByText('Offer Foundations: Practice Session 4')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /Design a Guarantee/ })).not.toBeInTheDocument();

    await user.click(second);
    expect(second).toHaveAttribute('aria-expanded', 'true');
    // A locked lesson is still a link: its page says what it covers.
    expect(screen.getByRole('link', { name: /Locked.*Design a Guarantee You Can Afford/ })).toHaveAttribute('href', '/learn/offers/guarantee-you-can-afford');

    // Both modules are open now, so the toggle offers to close them.
    await user.click(screen.getByRole('button', { name: 'Collapse all' }));
    expect(first).toHaveAttribute('aria-expanded', 'false');
    await user.click(screen.getByRole('button', { name: 'Expand all' }));
    expect(first).toHaveAttribute('aria-expanded', 'true');
    expect(second).toHaveAttribute('aria-expanded', 'true');

    // A free member is told how to open the rest.
    expect(screen.getByRole('link', { name: 'See plans' })).toHaveAttribute('href', '/upgrade?plan=pro');
  });

  it('filters lessons by level from the URL and does not sell an upgrade to a member who has one', async () => {
    mockApi({
      'GET /api/auth/me': ok(makeUser({ tier: 'pro' })),
      'GET /api/learning/tracks/offers': ok({ ...TRACK, modules: TRACK.modules.map((module) => ({ ...module, locked: false })) }),
    });
    renderTrack('/learn/offers?level=intermediate');

    expect(await screen.findByRole('link', { name: /Design a Guarantee You Can Afford/ })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Module 1/ })).not.toBeInTheDocument();
    expect(screen.getByRole('radio', { name: 'Intermediate' })).toBeChecked();
    expect(screen.queryByRole('link', { name: 'See plans' })).not.toBeInTheDocument();
  });

  it('says so when the track does not exist', async () => {
    mockApi({ 'GET /api/auth/me': ok(makeUser()), 'GET /api/learning/tracks/nope': fail(404, 'not_found', 'Track not found') });
    renderTrack('/learn/nope');
    expect(await screen.findByRole('heading', { level: 1, name: 'Track not found' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Browse the library' })).toHaveAttribute('href', '/learn');
  });
});

describe('LessonPage', () => {
  it('renders the reader: header, objectives, numbered sections, credits, neighbours and both slots', async () => {
    const fetchMock = mockLesson(makeDetail());
    renderLesson();

    expect(await screen.findByRole('heading', { level: 1, name: 'Write a One-Sentence Offer Statement' })).toBeInTheDocument();
    expect(screen.getByText('Module 1: Offer Foundations · Lesson 1 of 40')).toBeInTheDocument();
    expect(screen.getByText('Updated December 2026')).toBeInTheDocument();
    expect(screen.getByText('Explain what an offer statement is')).toBeInTheDocument();

    expect(await screen.findByRole('heading', { level: 2, name: 'The Core Idea' })).toHaveAttribute('id', 'section-the-core-idea');
    expect(screen.getByRole('heading', { level: 2, name: 'Action Step' })).toBeInTheDocument();
    expect(await screen.findByText('Most marketing problems are clarity problems in disguise.')).toBeInTheDocument();
    expect(screen.getByRole('progressbar', { name: 'Reading progress' })).toBeInTheDocument();
    expect(screen.getAllByRole('navigation', { name: 'In this lesson' }).length).toBeGreaterThan(0);

    const credits = screen.getByRole('complementary', { name: 'This lesson builds on' });
    expect(within(credits).getByText('Alex Hormozi — $100M Offers: the value equation')).toBeInTheDocument();
    expect(within(credits).getByText(new RegExp(BRAND.independenceNotice.slice(0, 40)))).toBeInTheDocument();

    expect(screen.getByRole('link', { name: /Next.*Find the Weakest Lever/ })).toHaveAttribute('href', '/learn/offers/find-the-weakest-lever');
    expect(screen.getByTestId('coach-slot')).toHaveTextContent('offers/offer-statement-basics|Write a One-Sentence Offer Statement');
    expect(screen.getByTestId('discussion-slot')).toHaveTextContent('offers/offer-statement-basics|Write a One-Sentence Offer Statement');

    // Opening the lesson starts it, once.
    await waitFor(() => expect(requestsTo(fetchMock, `POST ${LESSON_URL}/start`)).toHaveLength(1));
  });

  it('grades the quiz on the server and shows which answers were right, and why', async () => {
    const fetchMock = mockLesson(makeDetail(), { [`POST ${LESSON_URL}/quiz`]: ({ body }) => ok(makeQuizResult((body as { answers: number[] }).answers)) });
    const user = userEvent.setup();
    renderLesson();

    const check = await screen.findByRole('button', { name: 'Check answers' });
    expect(check).toBeDisabled();
    const q1 = screen.getByRole('group', { name: /Question 1 of 3/ });
    await user.click(within(q1).getByRole('radio', { name: /Start over/ }));
    await user.click(within(screen.getByRole('group', { name: /Question 2 of 3/ })).getByRole('radio', { name: /Before you change anything/ }));
    expect(screen.getByText('2 of 3 answered')).toBeInTheDocument();
    await user.click(within(screen.getByRole('group', { name: /Question 3 of 3/ })).getByRole('radio', { name: /Lacks the context/ }));
    expect(check).toBeEnabled();
    await user.click(check);

    expect(await screen.findByText('Passed: 2 of 3 correct')).toBeInTheDocument();
    expect(requestsTo(fetchMock, `POST ${LESSON_URL}/quiz`)[0]?.body).toEqual({ answers: [0, 0, 3] });
    // Per-question feedback: the right option is marked, the wrong choice is marked, and each has its reason.
    const graded = screen.getByRole('group', { name: /Question 1 of 3/ });
    expect(within(graded).getByText('Not quite')).toBeInTheDocument();
    expect(within(graded).getByText('(correct answer)')).toBeInTheDocument();
    expect(within(graded).getByText('(your answer)')).toBeInTheDocument();
    expect(within(graded).getByText('Reason 1.')).toBeInTheDocument();
    expect(within(screen.getByRole('group', { name: /Question 2 of 3/ })).getByText('Correct')).toBeInTheDocument();
    expect(within(graded).getAllByRole('radio').every((radio) => (radio as HTMLInputElement).disabled)).toBe(true);
    expect(screen.getByText('Quiz passed')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Try again' }));
    expect(screen.getByRole('button', { name: 'Check answers' })).toBeDisabled();
    expect(screen.queryByText('Reason 1.')).not.toBeInTheDocument();
  });

  it('shows the last graded attempt again, and a failed attempt asks for another try', async () => {
    mockLesson(makeDetail({ lastQuiz: makeQuizResult([0, 1, 3].map((_, index) => (index === 2 ? 3 : 2))) }));
    renderLesson();
    expect(await screen.findByText('Not yet: 1 of 3 correct')).toBeInTheDocument();
    expect(screen.getByText(/You need 2 of 3/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument();
  });

  it('marks the lesson complete and offers the next one', async () => {
    const completed: LessonProgress = { ...STARTED, state: 'completed', completedAt: new Date().toISOString() };
    const fetchMock = mockLesson(makeDetail(), {
      [`POST ${LESSON_URL}/complete`]: ok({
        progress: completed,
        firstTime: true,
        trackCompleted: false,
        trackProgress: { lessons: 40, completed: 1, started: 0, percent: 3, completedAt: null },
        next: null,
      }),
    });
    const user = userEvent.setup();
    renderLesson();

    await user.click(await screen.findByRole('button', { name: 'Mark complete' }));
    expect(await screen.findByRole('region', { name: 'Lesson complete' })).toBeInTheDocument();
    expect(requestsTo(fetchMock, `POST ${LESSON_URL}/complete`)).toHaveLength(1);
    expect(screen.getByRole('link', { name: 'Next lesson' })).toHaveAttribute('href', '/learn/offers/find-the-weakest-lever');
    expect(screen.getByText('1 of 40 in Irresistible Offers')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Mark complete' })).not.toBeInTheDocument();
  });

  it('bookmarks from the button and from the keyboard, and saves a private note', async () => {
    const fetchMock = mockLesson(makeDetail(), {
      [`PUT ${LESSON_URL}/bookmark`]: ok({ lessonId: 'offers/offer-statement-basics', bookmarked: true }),
      [`DELETE ${LESSON_URL}/bookmark`]: ok({ lessonId: 'offers/offer-statement-basics', bookmarked: false }),
      [`PUT ${LESSON_URL}/note`]: ({ body }) =>
        ok({ lessonId: 'offers/offer-statement-basics', body: (body as { body: string }).body, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() }),
    });
    const user = userEvent.setup();
    renderLesson();

    const button = await screen.findByRole('button', { name: 'Bookmark' });
    expect(button).toHaveAttribute('aria-pressed', 'false');
    await user.click(button);
    expect(await screen.findByRole('button', { name: 'Bookmarked' })).toHaveAttribute('aria-pressed', 'true');
    expect(requestsTo(fetchMock, `PUT ${LESSON_URL}/bookmark`)).toHaveLength(1);

    // "B" toggles it back; shortcuts do nothing while typing.
    screen.getByRole('button', { name: 'Bookmarked' }).blur();
    await user.keyboard('b');
    await waitFor(() => expect(requestsTo(fetchMock, `DELETE ${LESSON_URL}/bookmark`)).toHaveLength(1));

    const note = screen.getByRole('textbox', { name: /Your private note/ });
    await user.type(note, 'Try this on the pricing page, maybe.');
    expect(requestsTo(fetchMock, `PUT ${LESSON_URL}/bookmark`)).toHaveLength(1);
    await user.click(screen.getByRole('button', { name: 'Save note' }));
    await waitFor(() => expect(requestsTo(fetchMock, `PUT ${LESSON_URL}/note`).at(-1)?.body).toEqual({ body: 'Try this on the pricing page, maybe.' }));
    const noteSection = screen.getByRole('region', { name: 'Your note' });
    expect(await within(noteSection).findByText(/^Saved/)).toBeInTheDocument();
    expect(within(noteSection).getByRole('button', { name: 'Delete' })).toBeInTheDocument();

    await user.click(note);
    await user.keyboard('?');
    expect(screen.queryByRole('dialog', { name: 'Keyboard shortcuts' })).not.toBeInTheDocument();
    note.blur();
    await user.keyboard('?');
    expect(await screen.findByRole('dialog', { name: 'Keyboard shortcuts' })).toBeInTheDocument();
  });

  it('does not download the lesson again when the server echoes the member’s own changes', async () => {
    const lessonId = 'offers/offer-statement-basics';
    const fetchMock = mockLesson(makeDetail({ progress: STARTED }), {
      [`PUT ${LESSON_URL}/bookmark`]: ok({ lessonId, bookmarked: true }),
      [`PUT ${LESSON_URL}/note`]: ({ body }) => ok({ lessonId, body: (body as { body: string }).body, createdAt: '2026-12-20T10:00:00.000Z', updatedAt: '2026-12-20T10:00:00.000Z' }),
      [`POST ${LESSON_URL}/complete`]: ok({
        progress: { ...STARTED, state: 'completed', completedAt: '2026-12-20T10:05:00.000Z' },
        firstTime: true,
        trackCompleted: false,
        trackProgress: { lessons: 40, completed: 1, started: 0, percent: 3, completedAt: null },
        next: null,
      }),
    });
    const downloads = (): number => requestsTo(fetchMock, `GET ${LESSON_URL}`).length;
    const push = (type: string, data: unknown) => act(() => realtime.dispatch({ type, data }));
    /** Lets a refetch that was triggered get as far as the network before requests are counted. */
    const settle = () => act(() => new Promise<void>((resolve) => setTimeout(resolve, 20)));
    const user = userEvent.setup();
    renderLesson();

    // The member saves a note, bookmarks and completes; the server tells every stream of theirs, this tab included.
    await user.type(await screen.findByRole('textbox', { name: /Your private note/ }), 'Lead with the outcome.');
    await user.click(screen.getByRole('button', { name: 'Save note' }));
    await within(screen.getByRole('region', { name: 'Your note' })).findByText(/^Saved/);
    push('learning.saved', { lessonId, note: true });
    await user.click(screen.getByRole('button', { name: 'Bookmark' }));
    await waitFor(() => expect(requestsTo(fetchMock, `PUT ${LESSON_URL}/bookmark`)).toHaveLength(1));
    push('learning.saved', { lessonId, bookmarked: true });
    await user.click(screen.getByRole('button', { name: 'Mark complete' }));
    await screen.findByRole('region', { name: 'Lesson complete' });
    push('learning.progress', { lessonId, trackId: 'offers', state: 'completed', trackCompleted: false });
    await settle();
    expect(downloads()).toBe(1);

    // Changes made in another tab still arrive. A bookmark and progress elsewhere in the track need no download...
    push('learning.saved', { lessonId, bookmarked: false });
    expect(await screen.findByRole('button', { name: 'Bookmark' })).toHaveAttribute('aria-pressed', 'false');
    push('learning.progress', { lessonId: 'offers/find-the-weakest-lever', trackId: 'offers', state: 'completed' });
    push('learning.saved', { lessonId: 'offers/find-the-weakest-lever', note: true });
    await settle();
    expect(downloads()).toBe(1);
    // ...a note written elsewhere on this lesson, or progress on it, does.
    push('learning.saved', { lessonId, note: true });
    await waitFor(() => expect(downloads()).toBe(2));
    push('learning.progress', { lessonId, trackId: 'offers', state: 'quiz-passed' });
    await waitFor(() => expect(downloads()).toBe(3));
  });

  it('follows a link made before the lesson was renamed to the address it has now', async () => {
    const renamed = makeDetail();
    renamed.lesson = { ...renamed.lesson, id: 'offers/write-your-offer-statement', slug: 'write-your-offer-statement' };
    mockApi({
      'GET /api/auth/me': ok(makeUser()),
      [`GET ${LESSON_URL}`]: ok(renamed),
      'GET /api/learning/lessons/offers/write-your-offer-statement': ok(renamed),
      'POST /api/learning/lessons/offers/write-your-offer-statement/start': ok(STARTED),
    });
    const { router } = renderLesson();
    expect(await screen.findByRole('heading', { level: 1, name: 'Write a One-Sentence Offer Statement' })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/learn/offers/write-your-offer-statement');
    expect(screen.getByTestId('discussion-slot')).toHaveTextContent('offers/write-your-offer-statement|');
  });

  it('sells a locked lesson with what it covers, and never asks for its body or quiz', async () => {
    const locked = makeDetail({ body: null, quiz: null, progress: { ...NO_PROGRESS, state: 'locked' } });
    locked.lesson = { ...locked.lesson, locked: true, requiredTier: 'pro', state: 'locked' };
    const fetchMock = mockLesson(locked);
    renderLesson();

    expect(await screen.findByRole('heading', { level: 1, name: 'Write a One-Sentence Offer Statement' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 2, name: 'What this lesson covers' })).toBeInTheDocument();
    expect(screen.getByText('Create a first offer statement')).toBeInTheDocument();
    expect(screen.getByText('Alex Hormozi — $100M Offers: the value equation')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'This lesson is part of Pro' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'See plans' })).toHaveAttribute('href', '/upgrade?plan=pro');
    expect(screen.getByRole('link', { name: 'compare the plans' })).toHaveAttribute('href', '/upgrade');
    expect(screen.getByRole('button', { name: 'Save for later' })).toBeInTheDocument();

    expect(screen.queryByRole('button', { name: 'Check answers' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Mark complete' })).not.toBeInTheDocument();
    expect(screen.queryByTestId('coach-slot')).not.toBeInTheDocument();
    expect(screen.queryByRole('progressbar', { name: 'Reading progress' })).not.toBeInTheDocument();
    expect(requestsTo(fetchMock, `POST ${LESSON_URL}/start`)).toHaveLength(0);
  });

  it('explains a lesson that is planned but not written, and one that does not exist', async () => {
    mockApi({ 'GET /api/auth/me': ok(makeUser()), [`GET ${LESSON_URL}`]: fail(404, 'not_found', 'This lesson is not published yet') });
    const first = renderLesson();
    expect(await screen.findByRole('heading', { level: 1, name: 'This lesson is still being written' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Back to the track' })).toHaveAttribute('href', '/learn/offers');
    first.unmount();

    mockApi({ 'GET /api/auth/me': ok(makeUser()), [`GET ${LESSON_URL}`]: fail(404, 'not_found', 'Lesson not found') });
    renderLesson();
    expect(await screen.findByRole('heading', { level: 1, name: 'Lesson not found' })).toBeInTheDocument();
  });
});

describe('SearchPage', () => {
  const LESSON_HITS: LessonSearchHit[] = [
    {
      kind: 'track',
      id: 'offers',
      title: 'Irresistible Offers',
      subtitle: 'Track · 40 lessons',
      url: '/learn/offers',
      trackId: 'offers',
      trackTitle: 'Irresistible Offers',
      snippet: 'Build offers people are glad to say yes to.',
      level: null,
      minutes: 240,
      locked: false,
      state: null,
    },
    {
      kind: 'lesson',
      id: 'offers/guarantee-you-can-afford',
      title: 'Design a Guarantee You Can Afford',
      subtitle: 'Irresistible Offers · Intermediate · 6 min',
      url: '/learn/offers/guarantee-you-can-afford',
      trackId: 'offers',
      trackTitle: 'Irresistible Offers',
      snippet: 'A guarantee makes the offer safer to accept.',
      level: 'intermediate',
      minutes: 6,
      locked: true,
      state: 'locked',
    },
  ];
  const COMMUNITY_HITS: SearchHit[] = [{ kind: 'post', id: 'p1', title: 'My offer teardown', subtitle: 'in Wins · by Ada', url: '/community/post/p1' }];
  const base = { 'GET /api/auth/me': ok(makeUser()), 'GET /api/catalog': ok({ categories: [], tracks: [], totals: { tracks: 0, lessons: 0, minutes: 0 } }) };

  it('merges lesson results with community results', async () => {
    const fetchMock = mockApi({ ...base, 'GET /api/search/lessons': ok(LESSON_HITS), 'GET /api/search/community': ok(COMMUNITY_HITS) });
    renderApp(<SearchPage />, { path: '/search?q=offer' });

    expect(await screen.findByRole('heading', { level: 1, name: 'Search' })).toBeInTheDocument();
    expect(screen.getByRole('searchbox', { name: 'Search' })).toHaveValue('offer');
    const lessonLink = await screen.findByRole('link', { name: /Design a Guarantee You Can Afford/ });
    expect(lessonLink).toHaveAttribute('href', '/learn/offers/guarantee-you-can-afford');
    expect(within(lessonLink).getByText('Locked', { selector: 'span:not(.sr-only)' })).toBeInTheDocument();
    expect(within(lessonLink).getByText('offer', { selector: 'mark' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Irresistible Offers.*Track · 40 lessons/ })).toHaveAttribute('href', '/learn/offers');
    expect(await screen.findByRole('link', { name: /My offer teardown/ })).toHaveAttribute('href', '/community/post/p1');
    expect(screen.getByRole('heading', { level: 2, name: 'Community' })).toBeInTheDocument();
    expect(requestsTo(fetchMock, 'GET /api/search/community')[0]?.url.searchParams.get('q')).toBe('offer');
  });

  it('degrades gracefully when community search is missing or failing', async () => {
    mockApi({ ...base, 'GET /api/search/lessons': ok(LESSON_HITS) });
    const first = renderApp(<SearchPage />, { path: '/search?q=offer' });
    expect(await screen.findByRole('link', { name: /Design a Guarantee You Can Afford/ })).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByRole('heading', { level: 2, name: 'Community' })).not.toBeInTheDocument());
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    first.unmount();

    mockApi({ ...base, 'GET /api/search/lessons': ok(LESSON_HITS), 'GET /api/search/community': fail(500, 'internal', 'Boom') });
    renderApp(<SearchPage />, { path: '/search?q=offer' });
    expect(await screen.findByRole('link', { name: /Design a Guarantee You Can Afford/ })).toBeInTheDocument();
    expect(await screen.findByText('Community results are not available right now.')).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('prompts before a query, reports nothing found, and sends the filters', async () => {
    const fetchMock = mockApi({ ...base, 'GET /api/search/lessons': ok([]), 'GET /api/search/community': ok([]) });
    const user = userEvent.setup();
    const { router } = renderApp(<SearchPage />, { path: '/search' });

    expect(await screen.findByText('Search the whole guild')).toBeInTheDocument();
    expect(requestsTo(fetchMock, 'GET /api/search/lessons')).toHaveLength(0);

    await user.type(screen.getByRole('searchbox', { name: 'Search' }), 'zzzz{Enter}');
    expect(await screen.findByText('Nothing found for “zzzz”')).toBeInTheDocument();
    expect(router.state.location.search).toBe('?q=zzzz');

    await user.selectOptions(screen.getByRole('combobox', { name: 'Level' }), 'advanced');
    await waitFor(() => expect(requestsTo(fetchMock, 'GET /api/search/lessons').at(-1)?.url.searchParams.get('level')).toBe('advanced'));
    expect(await screen.findByRole('button', { name: 'Search all tracks and levels' })).toBeInTheDocument();
  });
});

describe('SavedPage', () => {
  it('lists bookmarks and notes, and removes a bookmark', async () => {
    const fetchMock = mockApi({
      'GET /api/auth/me': ok(makeUser()),
      'GET /api/learning/stats': ok({
        userId: 'u_test',
        lessonsCompleted: 0,
        tracksCompleted: 0,
        minutesLearned: 0,
        lessonsInProgress: 0,
        quizzesPassed: 0,
        averageQuizScore: null,
        bookmarks: 2,
        notes: 1,
        week: { goal: 5, completed: 0 },
      }),
      'GET /api/learning/bookmarks': ok({
        items: [
          { lessonId: 'offers/offer-statement-basics', createdAt: '2026-12-20T10:00:00.000Z', lesson: makeCard() },
          { lessonId: 'offers/a-lesson-that-left', createdAt: '2026-12-19T10:00:00.000Z', lesson: null },
        ],
        nextCursor: null,
      }),
      'GET /api/learning/notes': ok({
        items: [
          {
            lessonId: 'offers/offer-statement-basics',
            body: 'Try this on the pricing page.',
            createdAt: '2026-12-20T10:00:00.000Z',
            updatedAt: '2026-12-21T10:00:00.000Z',
            lesson: makeCard(),
          },
        ],
        nextCursor: null,
      }),
      [`DELETE ${LESSON_URL}/bookmark`]: ok({ lessonId: 'offers/offer-statement-basics', bookmarked: false }),
    });
    const user = userEvent.setup();
    renderApp(<SavedPage />, { path: '/saved' });

    expect(await screen.findByRole('heading', { level: 1, name: 'Saved' })).toBeInTheDocument();
    expect(await screen.findByRole('link', { name: /Write a One-Sentence Offer Statement/ })).toHaveAttribute('href', '/learn/offers/offer-statement-basics');
    expect(screen.getByText('This lesson is no longer in the library.')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Remove the bookmark on Write a One-Sentence Offer Statement' }));
    await waitFor(() => expect(requestsTo(fetchMock, `DELETE ${LESSON_URL}/bookmark`)).toHaveLength(1));
    expect(await screen.findByText('Bookmark removed')).toBeInTheDocument();

    await user.click(screen.getByRole('tab', { name: /Notes/ }));
    expect(await screen.findByText('Try this on the pricing page.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Edit' })).toHaveAttribute('href', '/learn/offers/offer-statement-basics#lesson-note');
    await user.click(screen.getByRole('button', { name: 'Delete the note on Write a One-Sentence Offer Statement' }));
    expect(await screen.findByRole('dialog', { name: 'Delete this note?' })).toBeInTheDocument();
  });

  it('has an empty state for each tab', async () => {
    mockApi({
      'GET /api/auth/me': ok(makeUser()),
      'GET /api/learning/bookmarks': ok({ items: [], nextCursor: null }),
      'GET /api/learning/notes': ok({ items: [], nextCursor: null }),
    });
    renderApp(<SavedPage />, { path: '/saved?tab=notes' });
    expect(await screen.findByText('No notes yet')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('tab', { name: /Bookmarks/ }));
    expect(await screen.findByText('No bookmarks yet')).toBeInTheDocument();
  });
});

describe('PathsPage', () => {
  it('shows each path with its progress and its route across tracks', async () => {
    const next = makeLesson({ id: 'offers/find-the-weakest-lever', slug: 'find-the-weakest-lever', title: 'Find the Weakest Lever', order: 2 });
    const path: LearningPath = {
      id: 'first-customers',
      title: 'Your First Customers',
      tagline: 'From an idea to people paying you.',
      description: 'The shortest honest route to a first handful of customers.',
      audience: 'New founders',
      level: 'beginner',
      steps: [
        {
          trackId: 'offers',
          trackTitle: 'Irresistible Offers',
          modules: [
            { number: 1, title: 'Offer Foundations' },
            { number: 2, title: 'Value and Proof' },
          ],
          why: 'Turn what you do into an offer a stranger can understand.',
          lessons: 10,
          completed: 1,
          minutes: 60,
          locked: true,
          nextLesson: next,
        },
      ],
      lessons: 10,
      completed: 1,
      minutes: 60,
      percent: 10,
      nextLesson: next,
    };
    mockApi({ 'GET /api/auth/me': ok(makeUser()), 'GET /api/learning/paths': ok([path]) });
    renderApp(<PathsPage />, { path: '/learn/paths' });

    expect(await screen.findByRole('heading', { level: 1, name: 'Learning paths' })).toBeInTheDocument();
    const card = await screen.findByRole('article', { name: 'Your First Customers' });
    expect(within(card).getByRole('progressbar')).toHaveAttribute('aria-valuetext', '1 of 10 lessons');
    expect(within(card).getByRole('link', { name: 'Continue path' })).toHaveAttribute('href', '/learn/offers/find-the-weakest-lever');
    // A path that is under way shows its route without being asked.
    expect(within(card).getByRole('button', { name: 'Hide the route' })).toHaveAttribute('aria-expanded', 'true');
    expect(within(card).getByRole('link', { name: 'Irresistible Offers' })).toHaveAttribute('href', '/learn/offers#module-1');
    expect(within(card).getByText('Modules 1 to 2: Offer Foundations · Value and Proof')).toBeInTheDocument();
    expect(within(card).getByRole('link', { name: 'Continue here' })).toHaveAttribute('href', '/learn/offers/find-the-weakest-lever');
  });
});

describe('widgets', () => {
  it('ContinueLearning resumes the lesson in progress and shows the weekly goal', async () => {
    const data: ContinueLearningData = {
      current: makeCard({ state: 'started' }),
      currentTrack: { id: 'offers', title: 'Irresistible Offers', progress: { lessons: 40, completed: 4, started: 1, percent: 10, completedAt: null } },
      upNext: [makeCard({ id: 'offers/find-the-weakest-lever', slug: 'find-the-weakest-lever', title: 'Find the Weakest Lever', order: 2 })],
      week: { goal: 5, completed: 2 },
      hasStarted: true,
    };
    mockApi({ 'GET /api/auth/me': ok(makeUser()), 'GET /api/learning/continue': ok(data) });
    renderApp(<ContinueLearning />);

    expect(await screen.findByRole('heading', { name: 'Continue learning' })).toBeInTheDocument();
    expect(await screen.findByRole('link', { name: 'Resume' })).toHaveAttribute('href', '/learn/offers/offer-statement-basics');
    expect(screen.getByRole('progressbar', { name: 'Progress in Irresistible Offers' })).toHaveAttribute('aria-valuetext', '4 of 40 lessons in this track');
    expect(screen.getByRole('progressbar', { name: 'This week' })).toHaveAttribute('aria-valuetext', '2 of 5 lessons');
    expect(screen.getByRole('link', { name: /Find the Weakest Lever/ })).toHaveAttribute('href', '/learn/offers/find-the-weakest-lever');
  });

  it('ContinueLearning suggests a first lesson to a new member, and survives a failure', async () => {
    const data: ContinueLearningData = { current: null, currentTrack: null, upNext: [makeCard()], week: { goal: 5, completed: 0 }, hasStarted: false };
    mockApi({ 'GET /api/auth/me': ok(makeUser()), 'GET /api/learning/continue': ok(data) });
    const first = renderApp(<ContinueLearning />);
    expect(await screen.findByRole('heading', { name: 'Start learning' })).toBeInTheDocument();
    expect(await screen.findByText('A good place to start')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Start lesson' })).toHaveAttribute('href', '/learn/offers/offer-statement-basics');
    first.unmount();

    mockApi({ 'GET /api/auth/me': ok(makeUser()), 'GET /api/learning/continue': fail(403, 'forbidden', 'Nope') });
    renderApp(<ContinueLearning />);
    expect(await screen.findByText('Your lessons could not load')).toBeInTheDocument();
  });

  it('UserLearningStats shows the public numbers of a member, or an empty state', async () => {
    mockApi({
      'GET /api/auth/me': ok(makeUser()),
      'GET /api/users/u_42/learning-stats': ok({ userId: 'u_42', lessonsCompleted: 12, tracksCompleted: 1, minutesLearned: 95 }),
      'GET /api/users/u_new/learning-stats': ok({ userId: 'u_new', lessonsCompleted: 0, tracksCompleted: 0, minutesLearned: 0 }),
    });
    const first = renderApp(<UserLearningStats userId="u_42" />);
    expect(await screen.findByText('Lessons completed')).toBeInTheDocument();
    expect(screen.getByText('12')).toBeInTheDocument();
    expect(screen.getByText('Track completed')).toBeInTheDocument();
    expect(screen.getByText('1 hr 35 min')).toBeInTheDocument();
    first.unmount();

    renderApp(<UserLearningStats userId="u_new" />);
    expect(await screen.findByText('No learning activity to show yet')).toBeInTheDocument();
  });
});
