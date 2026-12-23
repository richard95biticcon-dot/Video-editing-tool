import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import LoginPage from '@/app/auth/LoginPage.tsx';
import RegisterPage from '@/app/auth/RegisterPage.tsx';
import { fail, makeConfig, makeUser, mockApi, ok, renderApp, requestsTo } from '@/test/utils.tsx';
import { getAuthToken } from './api.ts';
import { RequireAuth, RequireRole, RequireTier, postAuthPath, safeNextPath, useAuth, useMe } from './auth.tsx';
import { realtime } from './realtime.ts';

const SIGNED_OUT = fail(401, 'unauthorized', 'Sign in to continue');

function Probe() {
  const { status, user, logout } = useAuth();
  return (
    <div>
      <p>status: {status}</p>
      <p>user: {user?.name ?? 'nobody'}</p>
      <button type="button" onClick={() => void logout()}>
        Sign out
      </button>
    </div>
  );
}

function Greeting() {
  const me = useMe();
  return <p>Hello {me.name}</p>;
}

const landings = [
  { path: '/home', element: <p>home page</p> },
  { path: '/welcome', element: <p>welcome page</p> },
  { path: '/learn/offers', element: <p>offers track</p> },
];

describe('AuthProvider', () => {
  it('starts loading, then reports an anonymous visitor when the server answers 401', async () => {
    mockApi({ 'GET /api/auth/me': SIGNED_OUT });
    renderApp(<Probe />);
    expect(screen.getByText('status: loading')).toBeInTheDocument();
    expect(await screen.findByText('status: anonymous')).toBeInTheDocument();
    expect(screen.getByText('user: nobody')).toBeInTheDocument();
  });

  it('restores the signed-in member from the session', async () => {
    mockApi({ 'GET /api/auth/me': ok(makeUser({ name: 'Grace Hopper' })) });
    renderApp(<Probe />);
    expect(await screen.findByText('status: authenticated')).toBeInTheDocument();
    expect(screen.getByText('user: Grace Hopper')).toBeInTheDocument();
  });

  it('reads the member again when the server says their account changed (me.updated)', async () => {
    let xp = 0;
    const fetchMock = mockApi({ 'GET /api/auth/me': () => ok(makeUser({ name: `Grace with ${xp} XP` })) });
    renderApp(<Probe />);
    expect(await screen.findByText('user: Grace with 0 XP')).toBeInTheDocument();

    xp = 40; // another module awarded XP on the server
    realtime.dispatch({ type: 'me.updated', data: {} });

    expect(await screen.findByText('user: Grace with 40 XP')).toBeInTheDocument();
    expect(requestsTo(fetchMock, 'GET /api/auth/me')).toHaveLength(2);
  });

  it('signs out locally even when the server cannot be reached', async () => {
    mockApi({ 'GET /api/auth/me': ok(makeUser()), 'POST /api/auth/logout': fail(500, 'internal', 'Down') });
    renderApp(<Probe />);
    await screen.findByText('status: authenticated');
    await userEvent.click(screen.getByRole('button', { name: 'Sign out' }));
    expect(await screen.findByText('status: anonymous')).toBeInTheDocument();
  });

  it('does not let the surviving cookie sign anyone back in after an offline sign-out', async () => {
    // The device is offline: the sign-out request never reaches the server, so the httpOnly cookie stays valid.
    let online = false;
    const fetchMock = mockApi({
      'GET /api/auth/me': ok(makeUser()),
      'POST /api/auth/logout': () => (online ? ok({}) : Promise.reject(new TypeError('Failed to fetch'))),
    });
    const first = renderApp(<Probe />);
    await screen.findByText('status: authenticated');
    await userEvent.click(screen.getByRole('button', { name: 'Sign out' }));
    await screen.findByText('status: anonymous');
    first.unmount();

    // The app is opened again, still offline: nobody is signed in, and the server was not asked who is.
    const asked = requestsTo(fetchMock, 'GET /api/auth/me').length;
    const second = renderApp(<Probe />);
    expect(await screen.findByText('status: anonymous')).toBeInTheDocument();
    expect(requestsTo(fetchMock, 'GET /api/auth/me')).toHaveLength(asked);
    second.unmount();

    // Online again: the sign-out is delivered before anything else, and only then is the session trusted.
    online = true;
    fetchMock.mockClear();
    renderApp(<Probe />);
    await waitFor(() => expect(requestsTo(fetchMock, 'GET /api/auth/me')).toHaveLength(1));
    const order = fetchMock.mock.calls.map(([input, init]) => `${init?.method ?? 'GET'} ${new URL(String(input), 'http://localhost').pathname}`);
    expect(order.slice(0, 2)).toEqual(['POST /api/auth/logout', 'GET /api/auth/me']);
    expect(localStorage.getItem('guild.auth.pendingSignOut')).toBeNull();
  });

  it('ends the bearer session of a native shell that signed out offline, once it is online', async () => {
    window.Capacitor = { isNativePlatform: () => true };
    const { setAuthToken } = await import('./api.ts');
    setAuthToken('device-token-1234567890');
    let online = false;
    const fetchMock = mockApi({
      'GET /api/auth/me': ({ headers }) => (headers.get('Authorization') ? ok(makeUser()) : SIGNED_OUT),
      'POST /api/auth/logout': () => (online ? ok({}) : Promise.reject(new TypeError('Failed to fetch'))),
    });
    const first = renderApp(<Probe />);
    await screen.findByText('status: authenticated');
    await userEvent.click(screen.getByRole('button', { name: 'Sign out' }));
    await screen.findByText('status: anonymous');
    expect(getAuthToken()).toBeNull();
    first.unmount();

    online = true;
    fetchMock.mockClear();
    renderApp(<Probe />);
    await waitFor(() => expect(requestsTo(fetchMock, 'GET /api/auth/me')).toHaveLength(1));
    // The token left the device at sign-out, yet the server is still told which session to end.
    expect(requestsTo(fetchMock, 'POST /api/auth/logout')[0]?.headers.get('Authorization')).toBe('Bearer device-token-1234567890');
    expect(await screen.findByText('status: anonymous')).toBeInTheDocument();
  });

  it('drops the member when any request reports that the session ended', async () => {
    const { api } = await import('./api.ts');
    mockApi({ 'GET /api/auth/me': ok(makeUser()), 'GET /api/community/posts': SIGNED_OUT });
    renderApp(<Probe />);
    await screen.findByText('status: authenticated');
    await api.get('/community/posts').catch(() => undefined);
    expect(await screen.findByText('status: anonymous')).toBeInTheDocument();
  });
});

describe('guards', () => {
  it('RequireAuth sends a signed-out visitor to /login and remembers where they were going', async () => {
    mockApi({ 'GET /api/auth/me': SIGNED_OUT });
    const { router } = renderApp(
      <RequireAuth>
        <p>secret</p>
      </RequireAuth>,
      { path: '/learn/offers?tab=lessons', routes: [{ path: '/login', element: <p>login page</p> }] },
    );
    expect(await screen.findByText('login page')).toBeInTheDocument();
    expect(screen.queryByText('secret')).not.toBeInTheDocument();
    expect(router.state.location.pathname + router.state.location.search).toBe(`/login?next=${encodeURIComponent('/learn/offers?tab=lessons')}`);
  });

  it('RequireAuth renders its children for a member and offers a retry when the server is unreachable', async () => {
    mockApi({ 'GET /api/auth/me': ok(makeUser()) });
    const view = renderApp(
      <RequireAuth>
        <Greeting />
      </RequireAuth>,
    );
    expect(await screen.findByText('Hello Ada Lovelace')).toBeInTheDocument();
    view.unmount();

    mockApi({ 'GET /api/auth/me': fail(403, 'forbidden', 'Blocked by a proxy') });
    renderApp(
      <RequireAuth>
        <Greeting />
      </RequireAuth>,
    );
    expect(await screen.findByText('We could not reach the server')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument();
  });

  it('RequireRole hides a page from members below the role', async () => {
    mockApi({ 'GET /api/auth/me': ok(makeUser({ role: 'member' })) });
    const view = renderApp(
      <RequireAuth>
        <RequireRole role="moderator">
          <p>admin tools</p>
        </RequireRole>
      </RequireAuth>,
    );
    expect(await screen.findByText('This area is for the team')).toBeInTheDocument();
    expect(screen.queryByText('admin tools')).not.toBeInTheDocument();
    view.unmount();

    mockApi({ 'GET /api/auth/me': ok(makeUser({ role: 'admin' })) });
    renderApp(
      <RequireAuth>
        <RequireRole role="moderator">
          <p>admin tools</p>
        </RequireRole>
      </RequireAuth>,
    );
    expect(await screen.findByText('admin tools')).toBeInTheDocument();
  });

  it('RequireTier shows an upgrade prompt that links to /upgrade, and the content once the tier is high enough', async () => {
    mockApi({ 'GET /api/auth/me': ok(makeUser({ tier: 'free' })) });
    const view = renderApp(
      <RequireAuth>
        <RequireTier tier="pro" feature="Live events">
          <p>event stream</p>
        </RequireTier>
      </RequireAuth>,
    );
    expect(await screen.findByRole('heading', { name: 'Live events are part of Pro' })).toBeInTheDocument();
    expect(screen.queryByText('event stream')).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'See plans' })).toHaveAttribute('href', '/upgrade?plan=pro');
    view.unmount();

    mockApi({ 'GET /api/auth/me': ok(makeUser({ tier: 'elite' })) });
    renderApp(
      <RequireAuth>
        <RequireTier tier="pro">
          <p>event stream</p>
        </RequireTier>
      </RequireAuth>,
    );
    expect(await screen.findByText('event stream')).toBeInTheDocument();
  });

  it('only accepts same-app paths as a return address', () => {
    expect(safeNextPath('/learn/offers?x=1#top')).toBe('/learn/offers?x=1#top');
    expect(safeNextPath('https://evil.example')).toBeNull();
    expect(safeNextPath('//evil.example')).toBeNull();
    expect(safeNextPath('/\\evil.example')).toBeNull();
    expect(safeNextPath('/login?next=/home')).toBeNull();
    expect(safeNextPath('/register')).toBeNull();
    expect(safeNextPath(null)).toBeNull();
  });

  it('sends members who are not onboarded to /welcome and everyone else to their destination or /home', () => {
    expect(postAuthPath({ onboarded: false }, '/learn')).toBe('/welcome');
    expect(postAuthPath({ onboarded: true }, '/learn')).toBe('/learn');
    expect(postAuthPath({ onboarded: true }, 'https://evil.example')).toBe('/home');
    expect(postAuthPath({ onboarded: true })).toBe('/home');
  });
});

describe('sign-in screen', () => {
  it('validates the fields before calling the server', async () => {
    const fetchMock = mockApi({ 'GET /api/auth/me': SIGNED_OUT, 'GET /api/config': ok(makeConfig()) });
    renderApp(<LoginPage />, { path: '/login' });
    await userEvent.click(await screen.findByRole('button', { name: 'Sign in' }));
    expect(screen.getByText('Enter your email address')).toBeInTheDocument();
    expect(screen.getByText('Enter your password')).toBeInTheDocument();
    expect(screen.getByLabelText('Email')).toHaveAttribute('aria-invalid', 'true');
    expect(requestsTo(fetchMock, 'POST /api/auth/login')).toHaveLength(0);

    await userEvent.type(screen.getByLabelText('Email'), 'not-an-email');
    await userEvent.click(screen.getByRole('button', { name: 'Sign in' }));
    expect(screen.getByText('That does not look like an email address')).toBeInTheDocument();
  });

  it('signs an onboarded member in and opens /home', async () => {
    const user = makeUser({ onboarded: true });
    const fetchMock = mockApi({
      'GET /api/auth/me': SIGNED_OUT,
      'GET /api/config': ok(makeConfig()),
      'POST /api/auth/login': ok({ user, token: 'tok_web' }),
    });
    renderApp(<LoginPage />, { path: '/login', routes: landings });
    await userEvent.type(await screen.findByLabelText('Email'), '  Ada@Example.com ');
    await userEvent.type(screen.getByLabelText('Password'), 'correct horse');
    await userEvent.click(screen.getByRole('button', { name: 'Sign in' }));

    expect(await screen.findByText('home page')).toBeInTheDocument();
    expect(requestsTo(fetchMock, 'POST /api/auth/login')[0]?.body).toEqual({ email: 'ada@example.com', password: 'correct horse' });
    // Browsers rely on the httpOnly cookie: the token is not kept.
    expect(getAuthToken()).toBeNull();
  });

  it('sends a member who has not finished onboarding to /welcome, whatever ?next says', async () => {
    mockApi({
      'GET /api/auth/me': SIGNED_OUT,
      'GET /api/config': ok(makeConfig()),
      'POST /api/auth/login': ok({ user: makeUser({ onboarded: false }), token: 't' }),
    });
    renderApp(<LoginPage />, { path: '/login?next=%2Flearn%2Foffers', routes: landings });
    await userEvent.type(await screen.findByLabelText('Email'), 'ada@example.com');
    await userEvent.type(screen.getByLabelText('Password'), 'correct horse');
    await userEvent.click(screen.getByRole('button', { name: 'Sign in' }));
    expect(await screen.findByText('welcome page')).toBeInTheDocument();
  });

  it('returns an onboarded member to the page they were sent from', async () => {
    mockApi({
      'GET /api/auth/me': SIGNED_OUT,
      'GET /api/config': ok(makeConfig()),
      'POST /api/auth/login': ok({ user: makeUser(), token: 't' }),
    });
    renderApp(<LoginPage />, { path: '/login?next=%2Flearn%2Foffers', routes: landings });
    await userEvent.type(await screen.findByLabelText('Email'), 'ada@example.com');
    await userEvent.type(screen.getByLabelText('Password'), 'correct horse');
    await userEvent.click(screen.getByRole('button', { name: 'Sign in' }));
    expect(await screen.findByText('offers track')).toBeInTheDocument();
  });

  it('shows the server message for wrong credentials and lets the member try again', async () => {
    mockApi({
      'GET /api/auth/me': SIGNED_OUT,
      'GET /api/config': ok(makeConfig()),
      'POST /api/auth/login': fail(401, 'unauthorized', 'Incorrect email or password'),
    });
    renderApp(<LoginPage />, { path: '/login', routes: landings });
    await userEvent.type(await screen.findByLabelText('Email'), 'ada@example.com');
    await userEvent.type(screen.getByLabelText('Password'), 'wrong');
    await userEvent.click(screen.getByRole('button', { name: 'Sign in' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Incorrect email or password');
    await waitFor(() => expect(screen.getByRole('button', { name: 'Sign in' })).toBeEnabled());
  });

  it('keeps the session token when running in a native shell', async () => {
    window.guildDesktop = { apiUrl: 'http://127.0.0.1:48211' };
    mockApi({
      'GET /api/auth/me': SIGNED_OUT,
      'GET /api/config': ok(makeConfig()),
      'POST /api/auth/login': ok({ user: makeUser(), token: 'tok_native' }),
    });
    renderApp(<LoginPage />, { path: '/login', routes: landings });
    await userEvent.type(await screen.findByLabelText('Email'), 'ada@example.com');
    await userEvent.type(screen.getByLabelText('Password'), 'correct horse');
    await userEvent.click(screen.getByRole('button', { name: 'Sign in' }));
    await screen.findByText('home page');
    expect(getAuthToken()).toBe('tok_native');
  });

  it('skips the screen for a visitor who is already signed in', async () => {
    mockApi({ 'GET /api/auth/me': ok(makeUser()), 'GET /api/config': ok(makeConfig()) });
    renderApp(<LoginPage />, { path: '/login', routes: landings });
    expect(await screen.findByText('home page')).toBeInTheDocument();
  });
});

describe('sign-up screen', () => {
  it('has no invite field when registration is open, and creates the account', async () => {
    const fetchMock = mockApi({
      'GET /api/auth/me': SIGNED_OUT,
      'GET /api/config': ok(makeConfig()),
      'POST /api/auth/register': ok({ user: makeUser({ onboarded: false }), token: 't' }),
    });
    renderApp(<RegisterPage />, { path: '/register', routes: landings });
    await userEvent.type(await screen.findByLabelText('Name'), 'Ada Lovelace');
    expect(screen.queryByLabelText('Invite code')).not.toBeInTheDocument();
    await userEvent.type(screen.getByLabelText('Email'), 'ada@example.com');
    await userEvent.type(screen.getByLabelText('Password'), 'correct horse');
    await userEvent.click(screen.getByRole('button', { name: 'Create account' }));

    expect(await screen.findByText('welcome page')).toBeInTheDocument();
    expect(requestsTo(fetchMock, 'POST /api/auth/register')[0]?.body).toEqual({ name: 'Ada Lovelace', email: 'ada@example.com', password: 'correct horse' });
  });

  it('asks for an invite code when the platform is invite-only, prefilled from the link', async () => {
    const fetchMock = mockApi({
      'GET /api/auth/me': SIGNED_OUT,
      'GET /api/config': ok(makeConfig({ inviteOnly: true })),
      'POST /api/auth/register': ok({ user: makeUser({ onboarded: false }), token: 't' }),
    });
    renderApp(<RegisterPage />, { path: '/register?invite=GUILD-42', routes: landings });
    const invite = await screen.findByLabelText('Invite code');
    expect(invite).toHaveValue('GUILD-42');

    await userEvent.clear(invite);
    await userEvent.type(screen.getByLabelText('Name'), 'Ada Lovelace');
    await userEvent.type(screen.getByLabelText('Email'), 'ada@example.com');
    await userEvent.type(screen.getByLabelText('Password'), 'correct horse');
    await userEvent.click(screen.getByRole('button', { name: 'Create account' }));
    expect(screen.getByText('Enter the invite code you were given')).toBeInTheDocument();
    expect(requestsTo(fetchMock, 'POST /api/auth/register')).toHaveLength(0);

    await userEvent.type(invite, 'GUILD-42');
    await userEvent.click(screen.getByRole('button', { name: 'Create account' }));
    await screen.findByText('welcome page');
    expect(requestsTo(fetchMock, 'POST /api/auth/register')[0]?.body).toMatchObject({ inviteCode: 'GUILD-42' });
  });

  it('shows the code from an invite link when anyone may join, as an optional field that is sent along', async () => {
    const fetchMock = mockApi({
      'GET /api/auth/me': SIGNED_OUT,
      'GET /api/config': ok(makeConfig()),
      'POST /api/auth/register': ok({ user: makeUser({ onboarded: false }), token: 't' }),
    });
    renderApp(<RegisterPage />, { path: '/register?invite=GIFT-PRO', routes: landings });
    const invite = await screen.findByRole('textbox', { name: /^Invite code/ });
    expect(invite).toHaveValue('GIFT-PRO');
    expect(screen.getByText(/If the code comes with a plan/)).toBeInTheDocument();

    await userEvent.type(screen.getByLabelText('Name'), 'Ada Lovelace');
    await userEvent.type(screen.getByLabelText('Email'), 'ada@example.com');
    await userEvent.type(screen.getByLabelText('Password'), 'correct horse');
    await userEvent.click(screen.getByRole('button', { name: 'Create account' }));
    await screen.findByText('welcome page');
    expect(requestsTo(fetchMock, 'POST /api/auth/register')[0]?.body).toMatchObject({ inviteCode: 'GIFT-PRO' });
  });

  it('puts server-side validation and conflicts next to the right field', async () => {
    let attempt = 0;
    mockApi({
      'GET /api/auth/me': SIGNED_OUT,
      'GET /api/config': ok(makeConfig()),
      'POST /api/auth/register': () => {
        attempt += 1;
        return attempt === 1
          ? fail(400, 'bad_request', 'password: Use at least 8 characters', [{ path: ['password'], message: 'Use at least 8 characters' }])
          : fail(409, 'conflict', 'An account with this email already exists', { field: 'email', fields: { email: 'An account with this email already exists' } });
      },
    });
    renderApp(<RegisterPage />, { path: '/register', routes: landings });
    await userEvent.type(await screen.findByLabelText('Name'), 'Ada Lovelace');
    await userEvent.type(screen.getByLabelText('Email'), 'ada@example.com');
    await userEvent.type(screen.getByLabelText('Password'), 'correct horse');
    await userEvent.click(screen.getByRole('button', { name: 'Create account' }));
    expect(await screen.findByText('Use at least 8 characters')).toBeInTheDocument();
    expect(screen.getByLabelText('Password')).toHaveAttribute('aria-invalid', 'true');

    await waitFor(() => expect(screen.getByRole('button', { name: 'Create account' })).toBeEnabled());
    await userEvent.click(screen.getByRole('button', { name: 'Create account' }));
    expect(await screen.findByText('An account with this email already exists')).toBeInTheDocument();
    expect(screen.getByLabelText('Email')).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByLabelText('Email')).toHaveAccessibleDescription('An account with this email already exists');
  });

  it('explains that registration is closed instead of showing the form', async () => {
    mockApi({ 'GET /api/auth/me': SIGNED_OUT, 'GET /api/config': ok(makeConfig({ registrationOpen: false })) });
    renderApp(<RegisterPage />, { path: '/register' });
    expect(await screen.findByText('New memberships are closed right now')).toBeInTheDocument();
    expect(screen.queryByLabelText('Email')).not.toBeInTheDocument();
  });
});
