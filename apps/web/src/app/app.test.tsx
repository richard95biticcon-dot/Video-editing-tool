import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { RouterProvider, createMemoryRouter, type RouteObject } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { BRAND, type Me } from '@guild/shared';
import { AppProviders, fail, makeConfig, makeUser, mockApi, ok } from '@/test/utils.tsx';
import { features } from './registry.ts';
import { buildRoutes } from './router.tsx';

function allPaths(routes: RouteObject[]): string[] {
  return routes.flatMap((route) => [...(route.path ? [route.path] : []), ...allPaths(route.children ?? [])]);
}

function renderAt(path: string, user: Me | null) {
  mockApi({
    'GET /api/auth/me': user ? ok(user) : fail(401, 'unauthorized', 'Sign in to continue'),
    'GET /api/config': ok(makeConfig()),
    'PATCH /api/me': ({ body }) => ok({ ...(user ?? makeUser()), ...(body as Partial<Me>) }),
  });
  const router = createMemoryRouter(buildRoutes(), { initialEntries: [path] });
  render(
    <AppProviders>
      <RouterProvider router={router} />
    </AppProviders>,
  );
  return router;
}

describe('route tree', () => {
  it('contains every route of the product', () => {
    const paths = new Set(allPaths(buildRoutes()));
    const required = [
      '/login', '/register', '/reset/:token', '/home', '/me',
      // onboarding
      '/', '/pricing', '/terms', '/privacy', '/guidelines', '/sources', '/welcome',
      '/settings', '/settings/profile', '/settings/account', '/settings/appearance', '/settings/learning',
      // learning
      '/learn', '/learn/paths', '/learn/:trackId', '/learn/:trackId/:lessonSlug', '/search', '/saved',
      // community
      '/community', '/community/s/:spaceSlug', '/community/post/:postId', '/members', '/u/:handle',
      // messaging
      '/messages', '/messages/:conversationId', '/notifications', '/events', '/events/:eventId',
      // gamification
      '/leaderboard', '/achievements',
      // ai
      '/coach', '/coach/:conversationId', '/tools', '/tools/:toolId', '/settings/ai',
      // billing
      '/upgrade', '/settings/billing',
      // admin
      '/admin', '/admin/*',
    ];
    expect(required.filter((path) => !paths.has(path))).toEqual([]);
  });

  it('registers each path once', () => {
    const paths = allPaths(buildRoutes()).filter((path) => path !== '*');
    const duplicates = paths.filter((path, index) => paths.indexOf(path) !== index);
    expect(duplicates).toEqual([]);
  });

  it('composes eight features that all follow the contract', () => {
    expect(features).toHaveLength(8);
    for (const feature of features) {
      expect(Array.isArray(feature.routes)).toBe(true);
      for (const item of feature.nav ?? []) expect(item.to.startsWith('/')).toBe(true);
    }
  });

  it('ships every slot component as a default export', async () => {
    const slots = await Promise.all([
      import('@/features/learning/widgets/ContinueLearning.tsx'),
      import('@/features/learning/widgets/UserLearningStats.tsx'),
      import('@/features/gamification/widgets/ProgressSummary.tsx'),
      import('@/features/gamification/widgets/LeaderboardMini.tsx'),
      import('@/features/gamification/XpChip.tsx'),
      import('@/features/gamification/BadgeShelf.tsx'),
      import('@/features/community/widgets/LatestPosts.tsx'),
      import('@/features/community/LessonDiscussion.tsx'),
      import('@/features/messaging/NotificationBell.tsx'),
      import('@/features/messaging/widgets/UpcomingEvents.tsx'),
      import('@/features/ai/LessonCoach.tsx'),
      import('@/features/ai/widgets/CoachPrompt.tsx'),
      import('@/platform/InstallPrompt.tsx'),
    ]);
    for (const slot of slots) expect(typeof slot.default).toBe('function');
    const platform = await import('@/platform/index.ts');
    expect(typeof platform.initPlatform).toBe('function');
  });
});

describe('the app, end to end with a mocked API', () => {
  it('shows a member their dashboard inside the shell, with grouped navigation and no admin link', async () => {
    renderAt('/home', makeUser({ name: 'Ada Lovelace', role: 'member' }));
    expect(await screen.findByRole('heading', { level: 1, name: /Ada/ })).toBeInTheDocument();
    await waitFor(() => expect(document.title).toBe(`Home · ${BRAND.name}`));

    const sidebar = screen.getAllByRole('navigation', { name: 'Main' })[0] as HTMLElement;
    for (const label of ['Home', 'Library', 'Feed', 'Messages', 'AI coach', 'Leaderboard']) {
      expect(within(sidebar).getByRole('link', { name: label })).toBeInTheDocument();
    }
    expect(within(sidebar).queryByRole('link', { name: 'Admin' })).not.toBeInTheDocument();
    expect(within(sidebar).getByRole('link', { name: 'Home' })).toHaveAttribute('aria-current', 'page');

    const tabs = screen.getAllByRole('navigation', { name: 'Main' })[1] as HTMLElement;
    expect(within(tabs).getAllByRole('link').map((link) => link.textContent)).toEqual(['Home', 'Learn', 'Community', 'Coach', 'Me']);
    expect(screen.getByRole('search')).toBeInTheDocument();
    for (const title of ['Continue learning', 'Your progress', 'Ask the coach', 'From the community', 'Upcoming events', 'Leaderboard']) {
      expect(await screen.findByRole('heading', { name: title })).toBeInTheDocument();
    }
  });

  it('offers the admin area to moderators and keeps members out of it', async () => {
    const first = renderAt('/home', makeUser({ role: 'moderator' }));
    const sidebar = (await screen.findAllByRole('navigation', { name: 'Main' }))[0] as HTMLElement;
    expect(within(sidebar).getByRole('link', { name: 'Admin' })).toBeInTheDocument();
    first.dispose();
  });

  it('keeps members out of /admin', async () => {
    renderAt('/admin/users', makeUser({ role: 'member' }));
    expect(await screen.findByText('This area is for the team')).toBeInTheDocument();
  });

  it('sends a signed-out visitor from an app page to sign-in, and shows them the public start page', async () => {
    const router = renderAt('/community', null);
    expect(await screen.findByRole('heading', { name: 'Welcome back.' })).toBeInTheDocument();
    expect(router.state.location.pathname + router.state.location.search).toBe('/login?next=%2Fcommunity');

    await router.navigate('/');
    expect(await screen.findByRole('link', { name: 'Join free' })).toHaveAttribute('href', '/register');
    expect(screen.getByText(BRAND.independenceNotice)).toBeInTheDocument();
  });

  it('opens /home instead of the start page for a signed-in visitor', async () => {
    const router = renderAt('/', makeUser());
    await waitFor(() => expect(router.state.location.pathname).toBe('/home'));
  });

  it('frames settings with tabs contributed by several features', async () => {
    const router = renderAt('/settings', makeUser());
    await waitFor(() => expect(router.state.location.pathname).toBe('/settings/profile'));
    const tabs = await screen.findByRole('navigation', { name: 'Settings sections' });
    expect(within(tabs).getAllByRole('link').map((link) => link.textContent)).toEqual(['Profile', 'Account', 'Appearance', 'Learning', 'AI', 'Billing']);
    await waitFor(() => expect(within(tabs).getByRole('link', { name: 'Profile' })).toHaveAttribute('aria-current', 'page'));
  });

  it('signs out from the avatar menu', async () => {
    const router = renderAt('/home', makeUser());
    await userEvent.click(await screen.findByRole('button', { name: /Account menu/ }));
    await userEvent.click(screen.getByRole('menuitem', { name: 'Sign out' }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/login'));
    expect(router.state.location.search).toBe('');
  });

  it('nudges a member who skipped onboarding, and runs the welcome step', async () => {
    const router = renderAt('/home', makeUser({ onboarded: false }));
    expect(await screen.findByText('Finish setting up your account')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('link', { name: 'Continue setup' }));
    await userEvent.click(await screen.findByRole('button', { name: /dashboard/i }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/home'));
    await waitFor(() => expect(screen.queryByText('Finish setting up your account')).not.toBeInTheDocument());
  });

  it('has a not-found page for unknown addresses', async () => {
    renderAt('/definitely/not/here', null);
    expect(await screen.findByRole('heading', { name: 'This page does not exist' })).toBeInTheDocument();
    await waitFor(() => expect(document.title).toBe(`Page not found · ${BRAND.name}`));
  });

  it('renders the whole component gallery in both themes', async () => {
    renderAt('/dev/ui', null);
    expect(await screen.findByRole('heading', { level: 1, name: 'UI gallery' }, { timeout: 5000 })).toBeInTheDocument();
    expect(screen.getAllByTestId('specimen-light').length).toBeGreaterThan(20);
    expect(screen.getAllByTestId('specimen-dark')).toHaveLength(screen.getAllByTestId('specimen-light').length);
    // The Markdown renderer is a lazy chunk: wait for both specimens (light and dark), not just the first.
    await waitFor(() => expect(screen.getAllByRole('heading', { name: 'The value equation' })).toHaveLength(2), { timeout: 5000 });
  });
});
