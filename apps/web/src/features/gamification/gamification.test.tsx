import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import type { Page } from '@guild/shared';
import {
  ACTIVITY_WEEKS,
  BADGES,
  addUtcDays,
  levelProgress,
  utcWeekStart,
  type ActivityDay,
  type BadgeList,
  type EarnedBadge,
  type GamificationSummary,
  type Leaderboard,
  type LeaderboardEntry,
  type LeaderboardMember,
  type UserBadges,
  type XpEntry,
} from '@guild/shared/gamification';
import { RequireAuth } from '@/lib/auth.tsx';
import { realtime } from '@/lib/realtime.ts';
import { fail, makeUser, mockApi, ok, renderApp, requestsTo } from '@/test/utils.tsx';
import BadgeShelf from './BadgeShelf.tsx';
import XpChip from './XpChip.tsx';
import AchievementsPage from './pages/AchievementsPage.tsx';
import LeaderboardPage from './pages/LeaderboardPage.tsx';
import LeaderboardMini from './widgets/LeaderboardMini.tsx';
import ProgressSummary from './widgets/ProgressSummary.tsx';

const TODAY = '2027-03-10'; // a Wednesday
const ME = makeUser({ id: 'u_me', name: 'Ada Lovelace', handle: 'ada', xp: 50, level: 1, streak: 3 });

const earnedBadge = (id: string, earnedAt = '2027-03-09T09:00:00.000Z'): EarnedBadge => {
  const badge = BADGES.find((item) => item.id === id);
  if (!badge) throw new Error(`Unknown badge ${id}`);
  return { ...badge, earnedAt };
};

function makeSummary(overrides: Partial<GamificationSummary> = {}): GamificationSummary {
  const start = addUtcDays(utcWeekStart(TODAY), -7 * (ACTIVITY_WEEKS - 1));
  const days: ActivityDay[] = [];
  for (let day = start; day <= TODAY; day = addUtcDays(day, 1)) days.push({ date: day, lessons: 0, xp: 0 });
  for (const [offset, lessons] of [[0, 0], [1, 2], [2, 1], [3, 1]] as const) {
    const cell = days[days.length - 1 - offset];
    if (cell) Object.assign(cell, { lessons, xp: lessons * 50 });
  }
  return {
    xp: 50,
    level: levelProgress(50),
    streak: { current: 3, longest: 9, lastActiveDay: addUtcDays(TODAY, -1), activeToday: false },
    weeklyGoal: { goal: 5, completed: 3, reached: false, weekStart: '2027-03-08', weekEnd: '2027-03-14' },
    today: { date: TODAY, lessons: 0, xp: 0 },
    calendar: { start, end: TODAY, days },
    badges: { earned: 1, total: BADGES.length, latest: [earnedBadge('first-lesson')] },
    recentXp: [],
    ...overrides,
  };
}

function makeBadgeList(earnedIds: string[] = ['first-lesson', 'quiz-1']): BadgeList {
  const badges = BADGES.map((badge) => {
    const earned = earnedIds.includes(badge.id);
    const current = earned ? badge.threshold : Math.min(badge.threshold, 1);
    return { ...badge, earned, earnedAt: earned ? '2027-03-09T09:00:00.000Z' : null, progress: { current, target: badge.threshold, ratio: current / badge.threshold } };
  });
  return { badges, earned: earnedIds.length, total: badges.length };
}

const member = (id: string, name: string, level = 2): LeaderboardMember => ({ id, handle: name.toLowerCase(), name, headline: '', avatarUrl: null, level });
const entry = (rank: number, name: string, xp: number, isMe = false): LeaderboardEntry => ({ rank, xp, member: member(isMe ? ME.id : `u_${rank}`, name), isMe });

function makeBoard(overrides: Partial<Leaderboard> = {}): Leaderboard {
  return {
    period: 'week',
    startsAt: '2027-03-08T00:00:00.000Z',
    endsAt: '2027-03-15T00:00:00.000Z',
    entries: [entry(1, 'Grace', 400), entry(2, 'Linus', 320), entry(3, 'Margaret', 250), entry(4, 'Ada Lovelace', 220, true), entry(5, 'Dennis', 90)],
    me: { rank: 4, xp: 220, xpToNextRank: 31, member: member(ME.id, 'Ada Lovelace') },
    participants: 5,
    ...overrides,
  };
}

const xpEntry = (id: string, label: string, amount: number): XpEntry => ({ id, amount, reason: 'lesson', label, createdAt: '2027-03-09T09:00:00.000Z' });

describe('XpChip', () => {
  it('shows the streak and XP, and turns realtime XP into one toast and a live total', async () => {
    mockApi({ 'GET /api/auth/me': ok(ME) });
    renderApp(<XpChip />);
    const chip = await screen.findByRole('link', { name: /Level 1, 50 XP, 3-day streak/ });
    expect(chip).toHaveAttribute('href', '/achievements');

    act(() => {
      realtime.dispatch({ type: 'xp.awarded', data: { amount: 50, reason: 'lesson', label: 'Lesson completed', newXp: 100, newLevel: 2, leveledUp: true } });
      realtime.dispatch({ type: 'xp.awarded', data: { amount: 20, reason: 'quiz', label: 'Quiz passed', newXp: 120, newLevel: 2, leveledUp: false } });
    });

    expect(await screen.findByText('+70 XP')).toBeInTheDocument();
    expect(screen.getByText('Lesson completed · Quiz passed')).toBeInTheDocument();
    expect(screen.getAllByText('+70 XP')).toHaveLength(1);
    expect(screen.getByRole('link', { name: /Level 2, 120 XP/ })).toBeInTheDocument();
  });

  it('celebrates level-ups and new badges one at a time, without taking focus', async () => {
    mockApi({ 'GET /api/auth/me': ok(ME) });
    renderApp(<XpChip />);
    await screen.findByRole('link', { name: /Open achievements/ });

    act(() => {
      realtime.dispatch({ type: 'level.up', data: { level: 5, title: 'Practitioner', xp: 700 } });
      realtime.dispatch({ type: 'badge.earned', data: { badge: earnedBadge('streak-7') } });
    });

    const banner = await screen.findByText('Level up');
    const card = banner.closest('[role="status"]') as HTMLElement;
    expect(within(card).getByText('Level 5')).toBeInTheDocument();
    expect(within(card).getByText('You are now a level 5 Practitioner.')).toBeInTheDocument();
    expect(within(card).getByRole('link', { name: 'See your achievements' })).toHaveAttribute('href', '/achievements');
    expect(screen.getByTestId('confetti')).toBeInTheDocument();
    expect(document.body).toHaveFocus();
    expect(screen.queryByText('Full Week')).not.toBeInTheDocument();

    await userEvent.click(within(card).getByRole('button', { name: 'Dismiss' }));
    expect(await screen.findByText('New badge')).toBeInTheDocument();
    expect(screen.getByText('Full Week')).toBeInTheDocument();
    expect(screen.getByText('Learned seven days in a row.')).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Dismiss' }));
    expect(screen.queryByText('New badge')).not.toBeInTheDocument();
  });

  it('leaves the confetti out when the member prefers reduced motion', async () => {
    vi.stubGlobal('matchMedia', (query: string) => ({
      matches: query.includes('prefers-reduced-motion'),
      media: query,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
    }));
    mockApi({ 'GET /api/auth/me': ok(ME) });
    renderApp(<XpChip />);
    await screen.findByRole('link', { name: /Open achievements/ });

    act(() => realtime.dispatch({ type: 'badge.earned', data: { badge: earnedBadge('first-lesson') } }));
    expect(await screen.findByText('First Step')).toBeInTheDocument();
    expect(screen.queryByTestId('confetti')).not.toBeInTheDocument();
  });

  it('announces a reached weekly goal and ignores malformed messages', async () => {
    mockApi({ 'GET /api/auth/me': ok(ME) });
    renderApp(<XpChip />);
    await screen.findByRole('link', { name: /Open achievements/ });

    act(() => {
      realtime.dispatch({ type: 'xp.awarded', data: null });
      realtime.dispatch({ type: 'level.up', data: {} });
      realtime.dispatch({ type: 'badge.earned', data: {} });
      realtime.dispatch({ type: 'gamification.goal.reached', data: { goal: 5, completed: 5 } });
    });
    expect(await screen.findByText('Weekly goal reached')).toBeInTheDocument();
    expect(screen.getByText('5 of 5 lessons this week.')).toBeInTheDocument();
    expect(screen.queryByText('Level up')).not.toBeInTheDocument();
    expect(screen.queryByText('New badge')).not.toBeInTheDocument();
  });
});

describe('ProgressSummary', () => {
  it('shows the level ring, XP to the next level, the streak and the weekly goal', async () => {
    mockApi({ 'GET /api/auth/me': ok(ME), 'GET /api/gamification/me': ok(makeSummary()) });
    renderApp(<RequireAuth><ProgressSummary /></RequireAuth>);

    expect(await screen.findByRole('heading', { name: 'Your progress' })).toBeInTheDocument();
    expect(screen.getByRole('progressbar', { name: /Level 1: 50 of 100 XP towards level 2/ })).toBeInTheDocument();
    expect(screen.getByText('Apprentice')).toBeInTheDocument();
    expect(screen.getByText('50 XP to level 2')).toBeInTheDocument();
    expect(screen.getByText('3 days in a row')).toBeInTheDocument();
    expect(await screen.findByText('3 of 5 lessons this week')).toBeInTheDocument();
    expect(screen.getByRole('progressbar', { name: 'Weekly goal' })).toHaveAttribute('aria-valuenow', '3');
  });

  it('keeps level and streak on screen when the summary fails, and offers a retry', async () => {
    let attempts = 0;
    mockApi({
      'GET /api/auth/me': ok(ME),
      'GET /api/gamification/me': () => {
        attempts += 1;
        return attempts === 1 ? fail(404, 'not_found', 'Not found') : ok(makeSummary({ weeklyGoal: { goal: 5, completed: 5, reached: true, weekStart: '2027-03-08', weekEnd: '2027-03-14' } }));
      },
    });
    renderApp(<RequireAuth><ProgressSummary /></RequireAuth>);

    expect(await screen.findByText(/could not be loaded/)).toBeInTheDocument();
    expect(screen.getByText('50 XP to level 2')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByText('Goal reached: 5 lessons this week')).toBeInTheDocument();
  });
});

describe('LeaderboardMini', () => {
  it('lists the top of the week and the member when they are further down', async () => {
    const fetchMock = mockApi({
      'GET /api/auth/me': ok(ME),
      'GET /api/gamification/leaderboard': ok(
        makeBoard({ entries: [entry(1, 'Grace', 400), entry(2, 'Linus', 320)], me: { rank: 7, xp: 40, xpToNextRank: 11, member: member(ME.id, 'Ada Lovelace') }, participants: 9 }),
      ),
    });
    renderApp(<LeaderboardMini />);

    expect(await screen.findByRole('link', { name: 'Grace' })).toHaveAttribute('href', '/u/grace');
    expect(screen.getAllByRole('listitem')).toHaveLength(2);
    expect(screen.getByRole('link', { name: 'Ada Lovelace' })).toBeInTheDocument();
    expect(screen.getByText('You')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'See all' })).toHaveAttribute('href', '/leaderboard');
    const request = requestsTo(fetchMock, 'GET /api/gamification/leaderboard')[0];
    expect(request?.url.searchParams.get('period')).toBe('week');
    expect(request?.url.searchParams.get('limit')).toBe('5');
  });

  it('has an empty state and an error state under its heading', async () => {
    mockApi({ 'GET /api/auth/me': ok(ME), 'GET /api/gamification/leaderboard': ok(makeBoard({ entries: [], participants: 0, me: { rank: null, xp: 0, xpToNextRank: null, member: member(ME.id, 'Ada Lovelace') } })) });
    const first = renderApp(<LeaderboardMini />);
    expect(await screen.findByText('Nobody is on the board yet this week')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Leaderboard' })).toBeInTheDocument();
    first.unmount();

    mockApi({ 'GET /api/auth/me': ok(ME), 'GET /api/gamification/leaderboard': fail(403, 'forbidden', 'Not allowed here') });
    renderApp(<LeaderboardMini />);
    expect(await screen.findByText('Not allowed here')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Leaderboard' })).toBeInTheDocument();
  });
});

describe('BadgeShelf', () => {
  it('shows what a member earned and opens the story of a badge', async () => {
    const badges: UserBadges = { userId: 'u_other', earned: [earnedBadge('streak-7'), earnedBadge('first-lesson')], total: BADGES.length };
    mockApi({ 'GET /api/auth/me': ok(ME), 'GET /api/users/u_other/badges': ok(badges) });
    renderApp(<BadgeShelf userId="u_other" />);

    expect(await screen.findByText(`2 of ${BADGES.length} earned`)).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'See all' })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: /Full Week, earned/ }));
    const dialog = await screen.findByRole('dialog', { name: 'Full Week' });
    expect(within(dialog).getByText('Learned seven days in a row.')).toBeInTheDocument();
    expect(within(dialog).getByText(/^Earned on/)).toBeInTheDocument();
    await userEvent.click(within(dialog).getByRole('button', { name: 'Done' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });

  it('invites the member themself to earn a first badge, and stays neutral on other profiles', async () => {
    mockApi({
      'GET /api/auth/me': ok(ME),
      'GET /api/users/u_me/badges': ok({ userId: 'u_me', earned: [], total: BADGES.length } satisfies UserBadges),
      'GET /api/users/u_other/badges': ok({ userId: 'u_other', earned: [], total: BADGES.length } satisfies UserBadges),
    });
    const own = renderApp(<BadgeShelf userId="u_me" />);
    expect(await screen.findByText('Your first completed lesson earns the first one.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'See all' })).toHaveAttribute('href', '/achievements');
    own.unmount();

    renderApp(<BadgeShelf userId="u_other" />);
    expect(await screen.findByText('Badges earned for milestones appear here.')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Find a lesson' })).not.toBeInTheDocument();
  });
});

describe('LeaderboardPage', () => {
  it('shows the podium, the rest of the board and the pinned own row, and switches period', async () => {
    const fetchMock = mockApi({
      'GET /api/auth/me': ok(ME),
      'GET /api/gamification/leaderboard': ({ url }) =>
        url.searchParams.get('period') === 'month'
          ? ok(makeBoard({ period: 'month', startsAt: '2027-03-01T00:00:00.000Z', endsAt: '2027-04-01T00:00:00.000Z', entries: [entry(1, 'Ada Lovelace', 900, true)], me: { rank: 1, xp: 900, xpToNextRank: null, member: member(ME.id, 'Ada Lovelace') }, participants: 1 }))
          : ok(makeBoard()),
    });
    const { router } = renderApp(<LeaderboardPage />, { path: '/leaderboard' });

    expect(await screen.findByRole('heading', { level: 1, name: 'Leaderboard' })).toBeInTheDocument();
    const podium = await screen.findByRole('list', { name: 'Top three' });
    expect(within(podium).getAllByRole('listitem').map((item) => within(item).getByRole('link').textContent)).toEqual(['Grace', 'Linus', 'Margaret']);
    expect(screen.getByText(/Mar 8 – Mar 14 \(UTC\) · 5 members on the board/)).toBeInTheDocument();

    const pinned = screen.getByRole('region', { name: 'Your position' });
    expect(within(pinned).getByText('Ada Lovelace')).toBeInTheDocument();
    expect(within(pinned).getByText('31 XP to move up one place.')).toBeInTheDocument();
    // The member's row in the board itself is marked too.
    expect(screen.getAllByText('You').length).toBeGreaterThanOrEqual(2);
    expect(screen.getByRole('link', { name: 'Dennis' })).toHaveAttribute('href', '/u/dennis');

    expect(screen.getByRole('radio', { name: 'This week' })).toBeChecked();
    await userEvent.click(screen.getByRole('radio', { name: 'This month' }));
    expect(await screen.findByText('You are in first place.')).toBeInTheDocument();
    expect(router.state.location.search).toBe('?period=month');
    expect(screen.queryByRole('list', { name: 'Top three' })).not.toBeInTheDocument();
    expect(requestsTo(fetchMock, 'GET /api/gamification/leaderboard').map((request) => request.url.searchParams.get('period'))).toEqual(['week', 'month']);
  });

  it('opens on the period in the address, invites an unranked member and handles an empty board', async () => {
    let empty = false;
    const unranked = { rank: null, xp: 0, xpToNextRank: null, member: member(ME.id, 'Ada Lovelace') };
    mockApi({
      'GET /api/auth/me': ok(ME),
      'GET /api/gamification/leaderboard': () =>
        ok(makeBoard({ period: 'all', startsAt: null, endsAt: null, me: unranked, ...(empty ? { entries: [], participants: 0 } : { entries: [entry(1, 'Grace', 400)], participants: 1 }) })),
    });
    const first = renderApp(<LeaderboardPage />, { path: '/leaderboard?period=all' });
    expect(await screen.findByRole('heading', { name: 'You are not on this board yet' })).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: 'All time' })).toBeChecked();
    expect(screen.queryByRole('region', { name: 'Your position' })).not.toBeInTheDocument();
    expect(screen.getByText('1 member on the board')).toBeInTheDocument();
    first.unmount();

    empty = true;
    renderApp(<LeaderboardPage />, { path: '/leaderboard?period=all' });
    expect(await screen.findByText('The board is empty')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Find a lesson' })).toHaveAttribute('href', '/learn');
  });

  it('reports a failure and retries', async () => {
    let attempts = 0;
    mockApi({
      'GET /api/auth/me': ok(ME),
      'GET /api/gamification/leaderboard': () => {
        attempts += 1;
        return attempts === 1 ? fail(429, 'rate_limited', 'Please wait a moment.') : ok(makeBoard());
      },
    });
    renderApp(<LeaderboardPage />, { path: '/leaderboard' });
    expect(await screen.findByText('Please wait a moment.')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByRole('list', { name: 'Top three' })).toBeInTheDocument();
  });
});

describe('AchievementsPage', () => {
  const pageOne: Page<XpEntry> = { items: [xpEntry('x3', 'Quiz passed', 20), xpEntry('x2', 'Lesson completed', 50)], nextCursor: 'cursor-1' };
  const pageTwo: Page<XpEntry> = { items: [xpEntry('x1', 'Profile set up', 50)], nextCursor: null };

  const mockPage = () =>
    mockApi({
      'GET /api/auth/me': ok(ME),
      'GET /api/gamification/me': ok(makeSummary()),
      'GET /api/gamification/badges': ok(makeBadgeList()),
      'GET /api/gamification/xp': ({ url }) => ok(url.searchParams.get('cursor') === 'cursor-1' ? pageTwo : pageOne),
    });

  it('shows level, streak, weekly goal and the activity calendar under one heading', async () => {
    mockPage();
    renderApp(<AchievementsPage />, { path: '/achievements' });

    expect(await screen.findByRole('heading', { level: 2, name: 'Level' })).toBeInTheDocument();
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
    expect(screen.getByText('50 XP in total')).toBeInTheDocument();
    expect(screen.getByRole('progressbar', { name: 'To level 2' })).toHaveAttribute('aria-valuetext', '50 XP to go');

    expect(screen.getByText('A lesson today makes it 4.')).toBeInTheDocument();
    expect(screen.getByText('Longest streak: 9 days')).toBeInTheDocument();
    expect(within(screen.getByRole('list', { name: 'The last seven days' })).getAllByRole('listitem')).toHaveLength(7);

    expect(screen.getByRole('progressbar', { name: 'Weekly goal: 3 of 5 lessons' })).toBeInTheDocument();
    expect(screen.getByText('2 to go')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Change your goal' })).toHaveAttribute('href', '/settings/learning');

    const calendar = screen.getByRole('table', { name: /Lessons completed per day/ });
    expect(within(calendar).getAllByRole('columnheader')).toHaveLength(ACTIVITY_WEEKS);
    expect(within(calendar).getAllByRole('rowheader').map((cell) => cell.textContent?.slice(0, 6))).toEqual(['Monday', 'Tuesda', 'Wednes', 'Thursd', 'Friday', 'Saturd', 'Sunday']);
    expect(within(calendar).getByText('Tuesday, March 9: 2 lessons, 100 XP')).toBeInTheDocument();
    expect(within(calendar).getByText('Wednesday, March 10: no activity')).toBeInTheDocument();
    expect(calendar.querySelectorAll('[data-level]')).toHaveLength((ACTIVITY_WEEKS - 1) * 7 + 3);
    const totals = screen.getAllByRole('definition').map((item) => item.textContent);
    expect(totals).toEqual(['4', '3', '200']);
  });

  it('lists every badge with its state, filters them and explains a locked one', async () => {
    mockPage();
    renderApp(<AchievementsPage />, { path: '/achievements' });

    expect(await screen.findByText(`2 of ${BADGES.length} earned`)).toBeInTheDocument();
    for (const title of ['Learning', 'Streaks', 'Tracks', 'Quiz mastery', 'Community', 'Membership']) {
      expect(screen.getByRole('heading', { level: 3, name: title })).toBeInTheDocument();
    }
    expect(screen.getAllByRole('button', { name: /Show details$/ })).toHaveLength(BADGES.length);
    expect(screen.getByRole('button', { name: /^First Step: earned/ })).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Finding Your Feet: locked, 1 of 10. Show details' }));
    const dialog = await screen.findByRole('dialog', { name: 'Finding Your Feet' });
    expect(within(dialog).getByText('Complete 10 lessons.')).toBeInTheDocument();
    expect(within(dialog).getByRole('progressbar', { name: 'Progress' })).toHaveAttribute('aria-valuetext', '1 of 10');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Done' }));

    await userEvent.click(screen.getByRole('radio', { name: 'Earned 2' }));
    expect(screen.getAllByRole('button', { name: /Show details$/ })).toHaveLength(2);
    expect(screen.queryByRole('heading', { level: 3, name: 'Streaks' })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('radio', { name: `Locked ${BADGES.length - 2}` }));
    expect(screen.getAllByRole('button', { name: /Show details$/ })).toHaveLength(BADGES.length - 2);
  });

  it('pages through the XP history and explains the rules', async () => {
    mockPage();
    renderApp(<AchievementsPage />, { path: '/achievements' });

    expect(await screen.findByText('Quiz passed')).toBeInTheDocument();
    expect(screen.getByText('+20 XP')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Show older XP' }));
    expect(await screen.findByText('Profile set up')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Show older XP' })).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'How XP works' }));
    const rules = await screen.findByRole('dialog', { name: 'How XP works' });
    expect(within(rules).getByRole('rowheader', { name: /Lesson completed/ })).toBeInTheDocument();
    expect(within(rules).getByRole('rowheader', { name: /Post shared.*Counts up to 3 times a day/ })).toBeInTheDocument();
    expect(within(rules).getByText(/follow UTC/)).toBeInTheDocument();
  });

  it('shows separate error and empty states', async () => {
    mockApi({
      'GET /api/auth/me': ok(ME),
      'GET /api/gamification/me': fail(403, 'forbidden', 'Progress is unavailable'),
      'GET /api/gamification/badges': ok(makeBadgeList([])),
      'GET /api/gamification/xp': ok({ items: [], nextCursor: null } satisfies Page<XpEntry>),
    });
    renderApp(<AchievementsPage />, { path: '/achievements' });

    expect(await screen.findByText('Your progress could not load')).toBeInTheDocument();
    expect(screen.getByText('Progress is unavailable')).toBeInTheDocument();
    expect(await screen.findByText('No XP yet')).toBeInTheDocument();
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);

    await userEvent.click(await screen.findByRole('radio', { name: 'Earned 0' }));
    expect(screen.getByText('No badges yet')).toBeInTheDocument();
  });
});
