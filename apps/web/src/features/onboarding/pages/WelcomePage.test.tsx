import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { storage } from '@/lib/storage.ts';
import { fail, makeUser, ok, requestsTo } from '@/test/utils.tsx';
import { wizardStepKey } from '../lib/wizard.ts';
import { CATALOG, mockMemberApi, renderMemberPage } from '../test/fixtures.tsx';
import WelcomePage from './WelcomePage.tsx';

const ROUTES = [
  { path: '/home', element: <p>home page</p> },
  { path: '/learn/:trackId', element: <p>track page</p> },
  { path: '/upgrade', element: <p>upgrade page</p> },
];

function renderWizard() {
  return renderMemberPage(<WelcomePage />, { path: '/welcome', routes: ROUTES });
}

const stepHeading = (name: RegExp | string) => screen.findByRole('heading', { level: 1, name });
const next = () => userEvent.click(screen.getByRole('button', { name: 'Continue' }));

describe('the welcome wizard', () => {
  it('walks a new member through every step, saving each one, and ends on their first track', async () => {
    const newcomer = makeUser({ id: 'u_new', name: 'Ada Lovelace', onboarded: false });
    const { fetchMock, server } = mockMemberApi(newcomer);
    const { router } = renderWizard();

    // 1. Goal and experience
    expect(await stepHeading(/Welcome, Ada\. What should marketing do for you\?/)).toBeInTheDocument();
    expect(screen.getByText('Step 1 of 5')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('radio', { name: /Win my first customers/ }));
    await userEvent.type(screen.getByLabelText(/In your own words/), 'ten clients by March');
    await userEvent.click(screen.getByRole('radio', { name: /New to marketing/ }));
    await next();

    // 2. Interests, picked by category from the catalog
    const interests = await stepHeading('Which topics pull you in?');
    expect(interests).toHaveFocus();
    expect(requestsTo(fetchMock, 'PATCH /api/me')[0]?.body).toEqual({
      settings: { experience: 'beginner' },
      business: { goals: 'Win my first customers: ten clients by March' },
    });
    for (const category of CATALOG.categories) expect(screen.getByRole('group', { name: new RegExp(category.title) })).toBeInTheDocument();
    const offers = screen.getByRole('button', { name: 'Irresistible Offers' });
    expect(offers).toHaveAttribute('aria-pressed', 'false');
    await userEvent.click(offers);
    expect(offers).toHaveAttribute('aria-pressed', 'true');
    await userEvent.click(screen.getByRole('button', { name: 'Pick all of Copy & Persuasion' }));
    expect(screen.getByText('3 picked')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Email Marketing' }));
    expect(screen.getByText('2 picked')).toBeInTheDocument();
    await next();

    // 3. Business profile: optional, and it says what it is for
    await stepHeading('Tell us about your business');
    expect(requestsTo(fetchMock, 'PATCH /api/me')[1]?.body).toEqual({ settings: { interests: ['offers', 'copywriting'] } });
    expect(screen.getByText(/All of this is optional/)).toBeInTheDocument();
    expect(screen.getByText(/gives the AI coach the context/)).toBeInTheDocument();
    await userEvent.type(screen.getByLabelText(/Business or project name/), '  Northside Physio ');
    await userEvent.selectOptions(screen.getByLabelText(/Stage/), 'first-customers');
    await next();

    // 4. Weekly goal, with field validation; Enter submits the step
    await stepHeading('How much can you commit to each week?');
    expect(requestsTo(fetchMock, 'PATCH /api/me')[2]?.body).toEqual({
      business: { businessName: 'Northside Physio', industry: '', audience: '', offer: '', stage: 'first-customers' },
    });
    expect(screen.getByText(/A lesson is about 8 minutes of reading/)).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: /Committed: 5 lessons a week/ })).toBeChecked();
    await userEvent.click(screen.getByRole('radio', { name: /My own number/ }));
    const goal = screen.getByRole('textbox', { name: 'Lessons per week' });
    await userEvent.clear(goal);
    await userEvent.type(goal, '0{Enter}');
    expect(await screen.findByText('Choose at least 1 lesson a week')).toBeInTheDocument();
    expect(goal).toHaveAttribute('aria-invalid', 'true');
    expect(goal).toHaveFocus();
    expect(requestsTo(fetchMock, 'PATCH /api/me')).toHaveLength(3);
    await userEvent.clear(goal);
    await userEvent.type(goal, '4{Enter}');

    // 5. The plan: recommended tracks and the first lesson
    await stepHeading('Your starting plan');
    expect(requestsTo(fetchMock, 'PATCH /api/me')[3]?.body).toEqual({ settings: { weeklyGoal: 4 } });
    const answers = screen.getByRole('list', { name: 'Your answers' });
    expect(within(answers).getAllByRole('listitem').map((item) => item.textContent)).toEqual(['Goal: win my first customers', '4 lessons a week', '2 tracks picked']);
    const plan = screen.getAllByRole('heading', { level: 2 }).map((heading) => heading.textContent);
    expect(plan).toEqual(['Irresistible Offers', 'Direct-Response Copywriting', 'The Lead Generation Engine']);
    expect(screen.getByText(/Opens Irresistible Offers/)).toBeInTheDocument();
    expect(server.current().onboarded).toBe(false);

    await userEvent.click(screen.getByRole('button', { name: 'Start your first lesson' }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/learn/offers'));
    expect(requestsTo(fetchMock, 'PATCH /api/me')[4]?.body).toEqual({ onboarded: true });
    expect(server.current()).toMatchObject({
      onboarded: true,
      settings: { experience: 'beginner', interests: ['offers', 'copywriting'], weeklyGoal: 4 },
      business: { businessName: 'Northside Physio', stage: 'first-customers', goals: 'Win my first customers: ten clients by March' },
    });
    expect(storage.get(wizardStepKey('u_new'), null)).toBeNull();
  });

  it('resumes on the step the member left, with the answers already saved on the account', async () => {
    const returning = makeUser({
      id: 'u_back',
      onboarded: false,
      business: { businessName: 'Northside Physio', industry: 'Physiotherapy', audience: '', offer: '', stage: 'growing', goals: 'Get more leads and traffic' },
    });
    mockMemberApi(returning);
    storage.set(wizardStepKey('u_back'), 2);
    renderWizard();

    expect(await stepHeading('Tell us about your business')).toBeInTheDocument();
    expect(screen.getByText('Step 3 of 5')).toBeInTheDocument();
    expect(screen.getByLabelText(/Business or project name/)).toHaveValue('Northside Physio');
    expect(screen.getByLabelText(/Stage/)).toHaveValue('growing');

    // Earlier steps stay reachable, and show what was chosen there.
    await userEvent.click(screen.getByRole('button', { name: /Go back to step 1: Goal/ }));
    await stepHeading(/What should marketing do for you/);
    expect(screen.getByRole('radio', { name: /Get more leads and traffic/ })).toBeChecked();
  });

  it('lets a member skip a step without saving it, and go back', async () => {
    const { fetchMock } = mockMemberApi(makeUser({ onboarded: false }));
    renderWizard();

    await stepHeading(/What should marketing do for you/);
    expect(screen.queryByRole('button', { name: 'Back' })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Skip this step' }));
    await stepHeading('Which topics pull you in?');
    await userEvent.click(screen.getByRole('button', { name: 'Skip this step' }));
    await stepHeading('Tell us about your business');
    expect(requestsTo(fetchMock, 'PATCH /api/me')).toHaveLength(0);

    await userEvent.click(screen.getByRole('button', { name: 'Back' }));
    await stepHeading('Which topics pull you in?');
  });

  it('skips the whole setup: marks onboarding as done and opens the dashboard', async () => {
    const { fetchMock } = mockMemberApi(makeUser({ id: 'u_skip', onboarded: false }));
    const { router } = renderWizard();

    await userEvent.click(await screen.findByRole('button', { name: 'Skip to my dashboard' }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/home'));
    expect(requestsTo(fetchMock, 'PATCH /api/me').map((request) => request.body)).toEqual([{ onboarded: true }]);
  });

  it('lets a member who already finished leave without changing anything', async () => {
    const { fetchMock } = mockMemberApi(makeUser({ onboarded: true }));
    const { router } = renderWizard();

    await userEvent.click(await screen.findByRole('button', { name: 'Back to my dashboard' }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/home'));
    expect(requestsTo(fetchMock, 'PATCH /api/me')).toHaveLength(0);
  });

  it('stays on the step and says why when saving fails', async () => {
    mockMemberApi(makeUser({ onboarded: false }), { 'PATCH /api/me': fail(500, 'internal', 'The server could not save that. Please try again.') });
    renderWizard();

    await stepHeading(/What should marketing do for you/);
    await next();
    expect(await screen.findByRole('alert')).toHaveTextContent('The server could not save that. Please try again.');
    expect(screen.getByText('Step 1 of 5')).toBeInTheDocument();
  });

  it('shows the server\'s complaint next to the business field it is about', async () => {
    const user = makeUser({ id: 'u_biz', onboarded: false });
    mockMemberApi(user, {
      'PATCH /api/me': fail(400, 'bad_request', 'business.audience: Too long', [{ path: ['business', 'audience'], message: 'Use 400 characters or fewer', code: 'too_big' }]),
    });
    storage.set(wizardStepKey('u_biz'), 2);
    renderWizard();

    await stepHeading('Tell us about your business');
    await next();
    const audience = screen.getByLabelText(/Who you sell to/);
    await waitFor(() => expect(audience).toHaveAttribute('aria-invalid', 'true'));
    expect(screen.getByText('Use 400 characters or fewer')).toBeInTheDocument();
    expect(audience).toHaveFocus();
  });

  it('keeps working when the library cannot be loaded', async () => {
    const user = makeUser({ id: 'u_offline', onboarded: false });
    mockMemberApi(user, { 'GET /api/catalog': fail(404, 'not_found', 'The catalog is not available') });
    storage.set(wizardStepKey('u_offline'), 1);
    const { router } = renderWizard();

    await stepHeading('Which topics pull you in?');
    expect(await screen.findByText('The tracks could not load')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Skip this step' }));
    await userEvent.click(await screen.findByRole('button', { name: 'Skip this step' }));
    await userEvent.click(await screen.findByRole('button', { name: 'Skip this step' }));

    await stepHeading('Your starting plan');
    expect(screen.getByText('Your recommendations could not load')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Go to my dashboard' }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/home'));
  });

  it('says so when the library has nothing to recommend yet', async () => {
    const user = makeUser({ id: 'u_empty', onboarded: false });
    mockMemberApi(user, { 'GET /api/catalog': ok({ categories: [], tracks: [], totals: { tracks: 0, lessons: 0, minutes: 0 } }) });
    storage.set(wizardStepKey('u_empty'), 4);
    renderWizard();

    await stepHeading('Your starting plan');
    expect(await screen.findByText('The library is still being stocked')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Start your first lesson' })).not.toBeInTheDocument();
  });

  it('offers the paid plan a visitor chose on the pricing page before joining', async () => {
    const user = makeUser({ id: 'u_pro', onboarded: false, tier: 'free' });
    const { fetchMock } = mockMemberApi(user);
    storage.set(wizardStepKey('u_pro'), 4);
    storage.set('onboarding.planIntent', 'pro');
    const { router } = renderWizard();

    await stepHeading('Your starting plan');
    expect(screen.getByText('You were looking at Pro')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Finish and see Pro' }));
    await waitFor(() => expect(router.state.location.pathname + router.state.location.search).toBe('/upgrade?plan=pro'));
    expect(requestsTo(fetchMock, 'PATCH /api/me').map((request) => request.body)).toEqual([{ onboarded: true }]);
    expect(storage.get('onboarding.planIntent', null)).toBeNull();
  });
});
