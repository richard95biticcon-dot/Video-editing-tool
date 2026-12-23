import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import type { PublicUser } from '@guild/shared';
import { fail, makeUser, ok, requestsTo } from '@/test/utils.tsx';
import { mockMemberApi, renderMemberPage } from '../test/fixtures.tsx';
import AccountSettingsPage from './AccountSettingsPage.tsx';
import AppearanceSettingsPage from './AppearanceSettingsPage.tsx';
import LearningSettingsPage from './LearningSettingsPage.tsx';
import ProfileSettingsPage from './ProfileSettingsPage.tsx';

const ada = makeUser({ id: 'u_ada', name: 'Ada Lovelace', handle: 'ada', headline: 'Analyst', aiCredits: 25 });

const grace: PublicUser = {
  id: 'u_grace',
  handle: 'grace',
  name: 'Grace Hopper',
  headline: '',
  bio: '',
  avatarUrl: null,
  role: 'member',
  tier: 'pro',
  xp: 0,
  level: 1,
  streak: 0,
  joinedAt: '2026-01-01T00:00:00.000Z',
};

describe('/settings/profile', () => {
  it('validates the handle while it is typed: format first, then whether it is free', async () => {
    mockMemberApi(ada, {
      'GET /api/users/grace': ok(grace),
      'GET /api/users/ada_l': fail(404, 'not_found', 'Member not found'),
    });
    renderMemberPage(<ProfileSettingsPage />, { path: '/settings/profile' });

    const handle = await screen.findByLabelText(/Handle/);
    expect(handle).toHaveValue('ada');
    expect(screen.getByRole('button', { name: 'Save profile' })).toBeDisabled();

    await userEvent.clear(handle);
    await userEvent.type(handle, 'a!');
    expect(screen.getByText('Use only lowercase letters, numbers and underscores')).toBeInTheDocument();
    expect(handle).toHaveAttribute('aria-invalid', 'true');

    await userEvent.clear(handle);
    await userEvent.type(handle, 'ab');
    expect(screen.getByText('Use at least 3 characters')).toBeInTheDocument();

    await userEvent.clear(handle);
    await userEvent.type(handle, '@Grace');
    expect(handle).toHaveValue('grace');
    expect(await screen.findByText('That handle is already taken')).toBeInTheDocument();

    await userEvent.clear(handle);
    await userEvent.type(handle, 'Ada L');
    expect(handle).toHaveValue('ada_l');
    expect(await screen.findByText('@ada_l is available.')).toBeInTheDocument();
    expect(handle).not.toHaveAttribute('aria-invalid', 'true');
  });

  it('saves only what changed and confirms it', async () => {
    const { fetchMock, server } = mockMemberApi(ada, { 'GET /api/users/ada_l': fail(404, 'not_found', 'Member not found') });
    renderMemberPage(<ProfileSettingsPage />, { path: '/settings/profile' });

    const handle = await screen.findByLabelText(/Handle/);
    await userEvent.clear(handle);
    await userEvent.type(handle, 'ada_l');
    const headline = screen.getByLabelText(/Headline/);
    await userEvent.clear(headline);
    await userEvent.type(headline, 'Engine programmer');
    await userEvent.type(screen.getByLabelText(/Picture link/), 'https://example.com/ada.png');
    await userEvent.click(screen.getByRole('button', { name: 'Save profile' }));

    expect(await screen.findByText('Profile saved')).toBeInTheDocument();
    expect(requestsTo(fetchMock, 'PATCH /api/me').map((request) => request.body)).toEqual([
      { handle: 'ada_l', headline: 'Engine programmer', avatarUrl: 'https://example.com/ada.png' },
    ]);
    expect(server.current().handle).toBe('ada_l');
    await waitFor(() => expect(screen.getByRole('button', { name: 'Save profile' })).toBeDisabled());
    expect(screen.getByRole('link', { name: /View your public profile/ })).toHaveAttribute('href', '/u/ada_l');
  });

  it('blocks an invalid form, shows every problem and focuses the first one', async () => {
    const { fetchMock } = mockMemberApi(ada);
    renderMemberPage(<ProfileSettingsPage />, { path: '/settings/profile' });

    const name = await screen.findByLabelText(/^Name/);
    await userEvent.clear(name);
    await userEvent.type(screen.getByLabelText(/Picture link/), 'http://example.com/ada.png');
    await userEvent.click(screen.getByRole('button', { name: 'Save profile' }));

    expect(screen.getByText('Enter your name')).toBeInTheDocument();
    expect(screen.getByText('Use a link that starts with https://')).toBeInTheDocument();
    await waitFor(() => expect(name).toHaveFocus());
    expect(requestsTo(fetchMock, 'PATCH /api/me')).toHaveLength(0);

    await userEvent.click(screen.getByRole('button', { name: 'Discard' }));
    expect(name).toHaveValue('Ada Lovelace');
    expect(screen.queryByText('Enter your name')).not.toBeInTheDocument();
  });

  it('puts a handle the server refuses next to the field', async () => {
    mockMemberApi(ada, {
      'GET /api/users/admin': fail(404, 'not_found', 'Member not found'),
      'PATCH /api/me': fail(409, 'conflict', 'That handle is reserved', { field: 'handle', fields: { handle: 'That handle is reserved' } }),
    });
    renderMemberPage(<ProfileSettingsPage />, { path: '/settings/profile' });

    const handle = await screen.findByLabelText(/Handle/);
    await userEvent.clear(handle);
    await userEvent.type(handle, 'admin');
    await screen.findByText('@admin is available.');
    await userEvent.click(screen.getByRole('button', { name: 'Save profile' }));

    expect(await screen.findByText('That handle is reserved')).toBeInTheDocument();
    await waitFor(() => expect(handle).toHaveFocus());
  });

  it('links to the settings other teams own', async () => {
    mockMemberApi(ada);
    renderMemberPage(<ProfileSettingsPage />, { path: '/settings/profile' });

    const hub = await screen.findByRole('region', { name: 'More settings' });
    expect(within(hub).getByRole('link', { name: /AI coach/ })).toHaveAttribute('href', '/settings/ai');
    expect(within(hub).getByRole('link', { name: /Plan and billing/ })).toHaveAttribute('href', '/settings/billing');
    expect(within(hub).getByText(/25 credits left/)).toBeInTheDocument();
    expect(within(hub).getByText('You are on the Explorer plan.')).toBeInTheDocument();
  });
});

describe('/settings/account', () => {
  it('shows the email and validates a password change before sending it', async () => {
    const { fetchMock } = mockMemberApi(ada, { 'POST /api/me/password': ok({}) });
    renderMemberPage(<AccountSettingsPage />, { path: '/settings/account' });

    expect(await screen.findByLabelText('Email address')).toHaveValue('ada@example.com');
    expect(screen.getByLabelText('Email address')).toHaveAttribute('readonly');

    const current = screen.getByLabelText('Current password');
    const fresh = screen.getByLabelText('New password');
    const repeat = screen.getByLabelText('Repeat the new password');
    const submit = screen.getByRole('button', { name: 'Change password' });
    expect(submit).toBeDisabled();

    await userEvent.type(current, 'old-secret-1');
    await userEvent.type(fresh, 'short');
    await userEvent.type(repeat, 'different');
    await userEvent.click(submit);
    expect(screen.getByText('Use at least 8 characters')).toBeInTheDocument();
    expect(screen.getByText('The two passwords do not match')).toBeInTheDocument();
    await waitFor(() => expect(fresh).toHaveFocus());
    expect(requestsTo(fetchMock, 'POST /api/me/password')).toHaveLength(0);

    await userEvent.clear(fresh);
    await userEvent.type(fresh, 'new-secret-22');
    await userEvent.clear(repeat);
    await userEvent.type(repeat, 'new-secret-22{Enter}');

    expect(await screen.findByText('Password changed')).toBeInTheDocument();
    expect(requestsTo(fetchMock, 'POST /api/me/password').map((request) => request.body)).toEqual([{ currentPassword: 'old-secret-1', newPassword: 'new-secret-22' }]);
    expect(current).toHaveValue('');
    expect(fresh).toHaveValue('');
  });

  it('reports a wrong current password on that field', async () => {
    mockMemberApi(ada, {
      'POST /api/me/password': fail(400, 'bad_request', 'currentPassword: That is not your current password', [
        { path: ['currentPassword'], message: 'That is not your current password', code: 'custom' },
      ]),
    });
    renderMemberPage(<AccountSettingsPage />, { path: '/settings/account' });

    await userEvent.type(await screen.findByLabelText('Current password'), 'wrong-secret');
    await userEvent.type(screen.getByLabelText('New password'), 'new-secret-22');
    await userEvent.type(screen.getByLabelText('Repeat the new password'), 'new-secret-22');
    await userEvent.click(screen.getByRole('button', { name: 'Change password' }));

    expect(await screen.findByText('That is not your current password')).toBeInTheDocument();
    await waitFor(() => expect(screen.getByLabelText('Current password')).toHaveFocus());
    expect(screen.getByLabelText('New password')).toHaveValue('new-secret-22');
  });

  it('signs out and lands on the sign-in screen', async () => {
    const { fetchMock } = mockMemberApi(ada, { 'POST /api/auth/logout': ok({}) });
    const { router } = renderMemberPage(<AccountSettingsPage />, { path: '/settings/account', routes: [{ path: '/login', element: <p>sign-in page</p> }] });

    await userEvent.click(await screen.findByRole('button', { name: 'Sign out' }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/login'));
    expect(requestsTo(fetchMock, 'POST /api/auth/logout')).toHaveLength(1);
  });
});

describe('/settings/appearance', () => {
  it('switches the theme straight away', async () => {
    mockMemberApi(ada);
    renderMemberPage(<AppearanceSettingsPage />, { path: '/settings/appearance' });

    expect(await screen.findByRole('radio', { name: /Match my device/ })).toBeChecked();
    await userEvent.click(screen.getByRole('radio', { name: /^Dark/ }));
    await waitFor(() => expect(document.documentElement.dataset.theme).toBe('dark'));
    expect(screen.getByText('You are seeing the dark theme.')).toBeInTheDocument();

    await userEvent.click(screen.getByRole('radio', { name: /^Light/ }));
    await waitFor(() => expect(document.documentElement.dataset.theme).toBe('light'));
  });
});

describe('/settings/learning', () => {
  it('saves the weekly goal and experience, and refuses a goal out of range', async () => {
    const { fetchMock } = mockMemberApi(ada);
    renderMemberPage(<LearningSettingsPage />, { path: '/settings/learning' });

    const pace = await screen.findByRole('region', { name: 'Weekly goal' });
    const save = within(pace).getByRole('button', { name: 'Save goal' });
    expect(save).toBeDisabled();

    await userEvent.click(within(pace).getByRole('radio', { name: /My own number/ }));
    const goal = within(pace).getByRole('textbox', { name: 'Lessons per week' });
    await userEvent.clear(goal);
    await userEvent.type(goal, '99');
    await userEvent.click(save);
    expect(within(pace).getByText('Choose 50 lessons a week or fewer')).toBeInTheDocument();
    expect(requestsTo(fetchMock, 'PATCH /api/me')).toHaveLength(0);

    await userEvent.click(within(pace).getByRole('radio', { name: /Daily: 7 lessons a week/ }));
    await userEvent.click(within(pace).getByRole('radio', { name: /Practising/ }));
    await userEvent.click(save);
    expect(await screen.findByText('Learning pace saved')).toBeInTheDocument();
    expect(requestsTo(fetchMock, 'PATCH /api/me').map((request) => request.body)).toEqual([{ settings: { weeklyGoal: 7, experience: 'intermediate' } }]);
  });

  it('saves interests picked from the catalog', async () => {
    const { fetchMock } = mockMemberApi(makeUser({ ...ada, settings: { ...ada.settings, interests: ['offers'] } }));
    renderMemberPage(<LearningSettingsPage />, { path: '/settings/learning' });

    const interests = await screen.findByRole('region', { name: 'Interests' });
    const offers = await within(interests).findByRole('button', { name: 'Irresistible Offers' });
    expect(offers).toHaveAttribute('aria-pressed', 'true');
    await userEvent.click(offers);
    await userEvent.click(within(interests).getByRole('button', { name: 'Email Marketing' }));
    await userEvent.click(within(interests).getByRole('button', { name: 'Save interests' }));

    expect(await screen.findByText('Interests saved')).toBeInTheDocument();
    expect(requestsTo(fetchMock, 'PATCH /api/me').map((request) => request.body)).toEqual([{ settings: { interests: ['email-marketing'] } }]);
  });

  it('saves the business profile, trimmed, and explains what it is for', async () => {
    const { fetchMock, server } = mockMemberApi(ada);
    renderMemberPage(<LearningSettingsPage />, { path: '/settings/learning' });

    const business = await screen.findByRole('region', { name: 'Business profile' });
    expect(within(business).getByText(/Optional, and private to you/)).toBeInTheDocument();
    await userEvent.type(within(business).getByLabelText(/Who you sell to/), ' Runners over 40 ');
    await userEvent.type(within(business).getByLabelText(/Your goal/), 'Fill the programme every month');
    await userEvent.click(within(business).getByRole('button', { name: 'Save business profile' }));

    expect(await screen.findByText('Business profile saved')).toBeInTheDocument();
    expect(requestsTo(fetchMock, 'PATCH /api/me').map((request) => request.body)).toEqual([
      { business: { businessName: '', industry: '', audience: 'Runners over 40', offer: '', stage: '', goals: 'Fill the programme every month' } },
    ]);
    expect(server.current().business.audience).toBe('Runners over 40');
    expect(screen.getByRole('link', { name: 'Run setup again' })).toHaveAttribute('href', '/welcome');
  });
});
