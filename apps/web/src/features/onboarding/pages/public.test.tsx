import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { BRAND, PLANS } from '@guild/shared';
import { storage } from '@/lib/storage.ts';
import { fail, makeConfig, makeUser, mockApi, ok, renderApp } from '@/test/utils.tsx';
import { CATALOG } from '../test/fixtures.tsx';
import GuidelinesPage from './GuidelinesPage.tsx';
import LandingPage from './LandingPage.tsx';
import PricingPage from './PricingPage.tsx';
import PrivacyPage from './PrivacyPage.tsx';
import SourcesPage from './SourcesPage.tsx';
import TermsPage from './TermsPage.tsx';

const SIGNED_OUT = fail(401, 'unauthorized', 'Sign in to continue');

function mockVisitor(overrides: Parameters<typeof mockApi>[0] = {}) {
  return mockApi({
    'GET /api/auth/me': SIGNED_OUT,
    'GET /api/config': ok(makeConfig({ features: { ai: true, billing: true }, library: { tracks: 5, lessons: 130 } })),
    'GET /api/catalog': ok(CATALOG),
    ...overrides,
  });
}

describe('the landing page', () => {
  it('sells the product with the library\'s real numbers and one primary call to action', async () => {
    mockVisitor();
    renderApp(<LandingPage />, { path: '/' });

    expect(await screen.findByRole('heading', { level: 1, name: /Learn what the best marketers worked out/ })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Join free' })).toHaveAttribute('href', '/register');

    // The numbers are the catalog's: 130 lessons, 5 tracks, 1,040 minutes (17 hours), 6 people credited.
    const stats = (await screen.findByText('Hours of reading')).closest('dl') as HTMLElement;
    await waitFor(() => expect(within(stats).getByText('130')).toBeInTheDocument());
    expect([...stats.querySelectorAll('dt')].map((term) => `${term.textContent}: ${term.nextElementSibling?.textContent}`)).toEqual([
      'Lessons: 130',
      'Tracks: 5',
      'Hours of reading: 17',
      'Thinkers credited: 6',
    ]);
    expect(screen.getByRole('heading', { name: /130 lessons in 5 tracks/ })).toBeInTheDocument();
    expect(screen.getByText(/About 8 minutes to read/)).toBeInTheDocument();

    // The mechanism, in order.
    const steps = screen.getByRole('region', { name: /Four steps/ });
    expect(within(steps).getAllByRole('heading', { level: 3 }).map((heading) => heading.textContent)).toEqual([
      'Learn the baseline',
      'Get the upgrade',
      'Apply it with the AI coach',
      'Get feedback from peers',
    ]);

    // Track categories and their tracks, from the catalog.
    const inside = screen.getByRole('region', { name: /130 lessons in 5 tracks/ });
    for (const category of CATALOG.categories) expect(within(inside).getByRole('heading', { name: category.title })).toBeInTheDocument();
    expect(within(inside).getByText('2 tracks · 60 lessons')).toBeInTheDocument();
    expect(within(inside).getByText('Irresistible Offers')).toBeInTheDocument();

    // The coach, the community, the plans and the questions.
    expect(screen.getByRole('heading', { name: 'Connect your own API credits' })).toBeInTheDocument();
    expect(screen.getByText(/25 on Explorer, 600 on Pro and 3,000 on Elite/)).toBeInTheDocument();
    expect(screen.queryByText('Shared credits are not switched on here yet')).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Read the community guidelines' })).toHaveAttribute('href', '/guidelines');
    const plans = screen.getByRole('region', { name: /Start free/ });
    expect(within(plans).getAllByRole('heading', { level: 3 }).map((heading) => heading.textContent)).toEqual(PLANS.map((plan) => plan.name));
    expect(within(plans).getByText('$49')).toBeInTheDocument();
    expect(screen.getByText('Is it really free to start?')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Create your free account' })).toHaveAttribute('href', '/register');

    // The independence notice belongs to the footer of the public layout; the page does not repeat it.
    expect(screen.queryByText(BRAND.independenceNotice)).not.toBeInTheDocument();
    expect(document.querySelectorAll('h1')).toHaveLength(1);
  });

  it('remembers a paid plan chosen before signing up', async () => {
    mockVisitor();
    renderApp(<LandingPage />, { path: '/', routes: [{ path: '/register', element: <p>sign-up page</p> }] });

    await userEvent.click(await screen.findByRole('link', { name: 'Get started with Pro' }));
    expect(await screen.findByText('sign-up page')).toBeInTheDocument();
    expect(storage.get('onboarding.planIntent', null)).toBe('pro');
  });

  it('still makes its case when the catalog cannot be loaded, using the config numbers', async () => {
    mockVisitor({ 'GET /api/catalog': fail(404, 'not_found', 'The catalog is not available') });
    renderApp(<LandingPage />, { path: '/' });

    expect(await screen.findByText('The library overview could not load')).toBeInTheDocument();
    const stats = screen.getByText('Lessons').closest('dl') as HTMLElement;
    expect([...stats.querySelectorAll('dt')].map((term) => term.textContent)).toEqual(['Lessons', 'Tracks']);
    expect(within(stats).getByText('130')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Join free' })).toBeInTheDocument();
  });

  it('claims no numbers while the library is empty', async () => {
    mockVisitor({
      'GET /api/config': ok(makeConfig({ library: { tracks: 0, lessons: 0 } })),
      'GET /api/catalog': ok({ categories: [], tracks: [], totals: { tracks: 0, lessons: 0, minutes: 0 } }),
    });
    renderApp(<LandingPage />, { path: '/' });

    expect(await screen.findByText('The library is being stocked')).toBeInTheDocument();
    expect(screen.queryByText('Lessons')).not.toBeInTheDocument();
    expect(screen.getByText(/a library of short lessons, an AI coach/)).toBeInTheDocument();
  });

  it('adapts to closed sign-ups, invitations and a community without a shared AI account', async () => {
    mockVisitor({ 'GET /api/config': ok(makeConfig({ registrationOpen: false, features: { ai: false, billing: false } })) });
    const closed = renderApp(<LandingPage />, { path: '/' });
    expect(await screen.findByText(/New memberships are closed right now/)).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Join free' })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Create your free account' })).not.toBeInTheDocument();
    expect(screen.getByText('Shared credits are not switched on here yet')).toBeInTheDocument();
    closed.unmount();

    mockVisitor({ 'GET /api/config': ok(makeConfig({ inviteOnly: true })) });
    renderApp(<LandingPage />, { path: '/' });
    expect(await screen.findByRole('link', { name: 'Join with your invite' })).toHaveAttribute('href', '/register');
  });

  it('sends a signed-in member to their dashboard', async () => {
    mockVisitor({ 'GET /api/auth/me': ok(makeUser()) });
    const { router } = renderApp(<LandingPage />, { path: '/', routes: [{ path: '/home', element: <p>home page</p> }] });
    await waitFor(() => expect(router.state.location.pathname).toBe('/home'));
  });
});

describe('/pricing', () => {
  it('compares the plans from PLANS, monthly and yearly', async () => {
    mockVisitor();
    renderApp(<PricingPage />, { path: '/pricing' });

    expect(await screen.findByRole('heading', { level: 1, name: /Start free/ })).toBeInTheDocument();
    expect(screen.getAllByRole('heading', { level: 2 }).slice(0, 3).map((heading) => heading.textContent)).toEqual(PLANS.map((plan) => plan.name));
    expect(screen.getByText('$49')).toBeInTheDocument();
    expect(screen.getByText('$149')).toBeInTheDocument();
    for (const plan of PLANS) for (const feature of plan.features) expect(screen.getAllByText(feature).length).toBeGreaterThan(0);

    await userEvent.click(screen.getByRole('radio', { name: 'Pay yearly, save 20%' }));
    expect(screen.getByText('$39')).toBeInTheDocument();
    expect(screen.getByText('$119')).toBeInTheDocument();
    expect(screen.getByText('$468 billed once a year, 20% less than paying monthly.')).toBeInTheDocument();

    const table = screen.getByRole('table', { name: 'What each plan includes' });
    const row = (name: string) => within(within(table).getByRole('row', { name: new RegExp(`^${name}`) })).getAllByRole('cell').map((cell) => cell.textContent);
    expect(row('Lessons in every track')).toEqual(['Module 1', 'All', 'All']);
    expect(row('Coach credits every month')).toEqual(['25', '600', '3,000']);
    expect(row('Connect your own AI key')).toEqual(['Included', 'Included', 'Included']);
    expect(row('Live events and workshops')).toEqual(['Not included', 'Included', 'Included']);
    expect(row('Early access to new tracks')).toEqual(['Not included', 'Not included', 'Included']);

    expect(screen.getByRole('link', { name: 'Start on Explorer' })).toHaveAttribute('href', '/register');
    expect(screen.queryByText('Card payments are not switched on here yet')).not.toBeInTheDocument();
  });

  it('shows a member their plan and the way up', async () => {
    mockVisitor({ 'GET /api/auth/me': ok(makeUser({ tier: 'pro' })), 'GET /api/config': ok(makeConfig()) });
    renderApp(<PricingPage />, { path: '/pricing' });

    expect(await screen.findByText('Your plan')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Upgrade to Elite' })).toHaveAttribute('href', '/upgrade?plan=elite');
    expect(screen.getByRole('link', { name: 'Manage your plan' })).toHaveAttribute('href', '/settings/billing');
    expect(screen.getByText('Card payments are not switched on here yet')).toBeInTheDocument();
  });
});

describe('/sources', () => {
  it('credits the people and works each track builds on, with the independence notice', async () => {
    mockVisitor();
    renderApp(<SourcesPage />, { path: '/sources' });

    expect(await screen.findByRole('heading', { level: 1, name: /Standing on named shoulders/ })).toBeInTheDocument();
    expect(screen.getByText(BRAND.independenceNotice)).toBeInTheDocument();

    const offers = await screen.findByRole('list', { name: 'Irresistible Offers builds on' });
    expect(within(offers).getAllByRole('listitem').map((item) => item.textContent)).toEqual(['Alex Hormozi · $100M Offers', 'Dan Kennedy · Magnetic Marketing']);
    for (const category of CATALOG.categories) expect(screen.getByRole('heading', { level: 3, name: category.title })).toBeInTheDocument();

    const everyone = screen.getByRole('region', { name: 'Everyone credited, A to Z' });
    expect(within(everyone).getByText('6 people and traditions, with the number of tracks that build on each.')).toBeInTheDocument();
    expect(within(everyone).getByText('Dan Kennedy').parentElement).toHaveTextContent('Dan Kennedy2 tracks');

    await userEvent.type(screen.getByRole('searchbox', { name: /Find a person, a book or a track/ }), 'godin');
    expect(screen.getByText('1 track of 5 shown.')).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 4, name: 'Email Marketing' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { level: 4, name: 'Irresistible Offers' })).not.toBeInTheDocument();

    await userEvent.type(screen.getByRole('searchbox'), 'zzz');
    expect(screen.getByText('Nothing matches that search')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Clear the search' }));
    expect(screen.getByRole('heading', { level: 4, name: 'Irresistible Offers' })).toBeInTheDocument();
  });

  it('handles a failed load with a way to retry', async () => {
    let attempts = 0;
    mockVisitor({
      'GET /api/catalog': () => {
        attempts += 1;
        return attempts === 1 ? fail(404, 'not_found', 'The catalog is not available') : ok(CATALOG);
      },
    });
    renderApp(<SourcesPage />, { path: '/sources' });

    expect(await screen.findByText('The credits could not load')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByRole('heading', { level: 4, name: 'Irresistible Offers' })).toBeInTheDocument();
  });
});

describe('guidelines and legal pages', () => {
  it('publishes real community guidelines', async () => {
    mockVisitor();
    renderApp(<GuidelinesPage />, { path: '/guidelines' });

    expect(await screen.findByRole('heading', { level: 1, name: /A place to get better, together/ })).toBeInTheDocument();
    for (const title of ['The short version', 'Do not pitch people who did not ask', 'Share real work and honest numbers', 'What happens when something goes wrong']) {
      expect(screen.getByRole('heading', { level: 2, name: title })).toBeInTheDocument();
    }
    expect(screen.getAllByRole('link', { name: BRAND.supportEmail })[0]).toHaveAttribute('href', `mailto:${BRAND.supportEmail}`);
  });

  it.each([
    ['Terms of Service', <TermsPage key="terms" />, 'Plans, payment and renewal'],
    ['Privacy Policy', <PrivacyPage key="privacy" />, 'Who it is shared with'],
  ])('labels the %s as a template and tells the operator what to supply', async (name, page, section) => {
    mockVisitor();
    renderApp(page, { path: '/legal' });

    expect(await screen.findByRole('heading', { level: 1, name })).toBeInTheDocument();
    expect(screen.getByText(`This is a template, not the final ${name}`)).toBeInTheDocument();
    expect(screen.getByText(/Nothing on this page is a legal term/)).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 2, name: 'What must be supplied before launch' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 3, name: section })).toBeInTheDocument();
    expect(screen.getAllByText('To be written').length).toBeGreaterThan(5);
    expect(screen.getAllByText('You need to supply').length).toBeGreaterThan(5);
  });
});
