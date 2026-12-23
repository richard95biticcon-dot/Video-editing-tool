import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { BRAND, PLANS } from '@guild/shared';
import { storage } from '@/lib/storage.ts';
import { fail, makeConfig, makeUser, mockApi, ok, renderApp, requestsTo } from '@/test/utils.tsx';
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

  it('describes the community, the events and the notifications as they work, with plan details taken from PLANS', async () => {
    mockVisitor({ 'GET /api/config': ok(makeConfig({ features: { ai: true, billing: true }, supportEmail: 'help@guild.example' })) });
    renderApp(<LandingPage />, { path: '/' });
    await screen.findByRole('heading', { level: 1 });

    // Not every space comes with Pro (one is for Elite), and events are not Pro-only: each says who it is open to.
    expect(screen.queryByText(/all member spaces and direct messages come\s+with Pro/)).not.toBeInTheDocument();
    expect(screen.queryByText(/Included with Pro/)).not.toBeInTheDocument();
    expect(screen.getByText(/The team can reserve a space for\s+Pro or Elite members, and starting a direct conversation needs\s+Pro; everyone can reply/)).toBeInTheDocument();
    expect(screen.getByText(/Each event says which plans it is open\s+to/)).toBeInTheDocument();
    // All four tools, by their real names, and the way to use them without Pro.
    expect(screen.getByText(/Pro adds dedicated tools \(\s*Offer Grader, Hook Lab, Copy Critique and .+\); with your own API key they work on any plan/)).toBeInTheDocument();

    const answerTo = (question: string) => screen.getByText(question).closest('details') as HTMLElement;
    expect(within(answerTo('Is it really free to start?')).getAllByRole('listitem').map((item) => item.textContent)).toEqual(PLANS[0]?.features);
    expect(within(answerTo('What do I get when I upgrade?')).getAllByRole('listitem').map((item) => item.textContent)).toEqual(
      PLANS.filter((plan) => plan.tier !== 'free').flatMap((plan) => plan.features),
    );
    expect(within(answerTo('Will it email me or send notifications?')).getByText(/No email, and no push notifications/)).toBeInTheDocument();
    const account = answerTo('What if I forget my password, or want to leave?');
    expect(within(account).getByText(/a one-time link that an admin of the community issues/)).toBeInTheDocument();
    expect(await within(account).findByRole('link', { name: 'help@guild.example' })).toHaveAttribute('href', 'mailto:help@guild.example');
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
    // Every feature line is PLANS' own wording: on the cards, and again in the answers about the paid plans.
    for (const plan of PLANS) for (const feature of plan.features) expect(screen.getAllByText(feature).length).toBeGreaterThan(0);
    for (const plan of PLANS.filter((candidate) => candidate.tier !== 'free')) {
      const answer = screen.getByText(`What does ${plan.name} include?`).closest('details') as HTMLElement;
      expect(within(answer).getAllByRole('listitem').map((item) => item.textContent)).toEqual(plan.features);
    }

    await userEvent.click(screen.getByRole('radio', { name: 'Pay yearly, save 20%' }));
    expect(screen.getByText('$39')).toBeInTheDocument();
    expect(screen.getByText('$119')).toBeInTheDocument();
    expect(screen.getByText('$468 billed once a year, 20% less than paying monthly.')).toBeInTheDocument();

    // The comparison states the rules the server enforces, not promises: nothing that no plan delivers is listed.
    const table = screen.getByRole('table', { name: 'What each plan opens' });
    const row = (name: string) => within(within(table).getByRole('row', { name: new RegExp(`^${name}`) })).getAllByRole('cell').map((cell) => cell.textContent);
    expect(row('Lessons in every track')).toEqual(['Module 1', 'All', 'All']);
    expect(row('AI coach credits every month')).toEqual(['25', '600', '3,000']);
    expect(row('AI coach on your own API key')).toEqual(['Yes', 'Yes', 'Yes']);
    expect(row('AI tools')).toEqual(['Own key only', 'Included', 'Included']);
    expect(row('Direct messages')).toEqual(['Reply only', 'Start and reply', 'Start and reply']);
    expect(row('Open community spaces and live events')).toEqual(['Yes', 'Yes', 'Yes']);
    expect(row('Spaces and events the team reserves for a plan')).toEqual(['None', 'Pro', 'Pro and Elite']);
    expect(within(table).getAllByRole('row')).toHaveLength(8);
    for (const gone of [/Early access/, /Priority feedback/, /roundtables/]) expect(within(table).queryByText(gone)).not.toBeInTheDocument();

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

  const LEGAL = [
    ['Terms of Service', <TermsPage key="terms" />, 'terms'],
    ['Privacy Policy', <PrivacyPage key="privacy" />, 'privacy'],
  ] as const;

  it.each(LEGAL)('shows the %s the operator published', async (name, page, doc) => {
    const fetchMock = mockVisitor({
      [`GET /api/legal/${doc}`]: ok({
        markdown: `# ${name} of Example Ltd\n\nThese are **our** words.\n\n## Refunds\n\nWithin 14 days.\n\n\`\`\`\n# not a heading\n\`\`\``,
        updatedAt: '2026-11-03T09:00:00.000Z',
      }),
    });
    renderApp(page, { path: `/${doc}` });

    expect(await screen.findByRole('heading', { level: 1, name })).toBeInTheDocument();
    expect(await screen.findByText('Within 14 days.')).toBeInTheDocument();
    expect(screen.getByText('our').tagName).toBe('STRONG');
    // The page owns the one <h1>: the document's headings sit below it.
    expect(document.querySelectorAll('h1')).toHaveLength(1);
    expect(screen.getByRole('heading', { level: 2, name: `${name} of Example Ltd` })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 3, name: 'Refunds' })).toBeInTheDocument();
    expect(screen.getByText(/# not a heading/)).toBeInTheDocument();
    expect(screen.getByText(/Last updated Nov 3, 2026/)).toBeInTheDocument();
    expect(requestsTo(fetchMock, `GET /api/legal/${doc}`)).toHaveLength(1);
    // Nothing of the old operator checklist is shown to the public.
    for (const gone of [/template/i, /To be written/, /You need to supply/, /For the operator/, /brand\.ts/]) expect(screen.queryByText(gone)).not.toBeInTheDocument();
  });

  it.each(LEGAL)('says only that the %s is not published yet when the operator has none', async (name, page, doc) => {
    mockVisitor({
      'GET /api/config': ok(makeConfig({ supportEmail: 'help@guild.example' })),
      [`GET /api/legal/${doc}`]: fail(404, 'not_found', 'This document has not been published'),
    });
    renderApp(page, { path: `/${doc}` });

    expect(await screen.findByRole('heading', { level: 1, name })).toBeInTheDocument();
    expect(await screen.findByRole('heading', { level: 2, name: 'Not published yet' })).toBeInTheDocument();
    expect(screen.getByText(new RegExp(`The operator of this community has not published its ${name} yet`))).toBeInTheDocument();
    expect(await screen.findByRole('link', { name: 'help@guild.example' })).toHaveAttribute('href', 'mailto:help@guild.example');
    for (const gone of [/template/i, /To be written/, /You need to supply/, /What must be supplied before launch/, /lawyer/]) {
      expect(screen.queryByText(gone)).not.toBeInTheDocument();
    }
    expect(document.querySelectorAll('h1')).toHaveLength(1);
  });

  it('offers a retry when a legal document cannot be loaded', async () => {
    let answer = fail(500, 'internal', 'Something went wrong');
    mockVisitor({ 'GET /api/legal/terms': () => answer.clone() });
    renderApp(<TermsPage />, { path: '/terms' });

    expect(await screen.findByText('The Terms of Service could not load', undefined, { timeout: 5000 })).toBeInTheDocument();
    expect(screen.queryByText('Not published yet')).not.toBeInTheDocument();
    answer = ok({ markdown: 'Now it is here.', updatedAt: '2026-11-03T09:00:00.000Z' });
    await userEvent.click(screen.getByRole('button', { name: /Try again|Retry/ }));
    expect(await screen.findByText('Now it is here.')).toBeInTheDocument();
  });
});
