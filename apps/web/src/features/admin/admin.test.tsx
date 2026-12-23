import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { BRAND, type Me, type Page, type PublicConfig, type SiteSettings } from '@guild/shared';
import type { AdminMember, AdminMemberDetail, AdminOverview, AuditEntry, ContentHealth, PlatformSettings, Report } from '@guild/shared/admin';
import type { AdminMembership, InviteCode, PriceReport } from '@guild/shared/billing';
import { RequireAuth } from '@/lib/auth.tsx';
import { setPublicUrl } from '@/lib/links.ts';
import { fail, makeConfig, makeUser, mockApi, ok, renderApp, requestsTo, type MockRoute } from '@/test/utils.tsx';
import { humanize } from './labels.ts';
import AdminPage from './pages/AdminPage.tsx';

const page = <T,>(items: T[]): Page<T> => ({ items, nextCursor: null });

function makeMember(overrides: Partial<AdminMember> = {}): AdminMember {
  return {
    id: 'u_grace',
    email: 'grace@example.com',
    handle: 'grace',
    name: 'Grace Hopper',
    avatarUrl: null,
    role: 'member',
    tier: 'free',
    status: 'active',
    xp: 120,
    level: 2,
    aiCredits: 25,
    onboarded: true,
    createdAt: '2026-02-01T10:00:00.000Z',
    lastSeenAt: null,
    ...overrides,
  };
}

function makeReport(overrides: Partial<Report> = {}): Report {
  return {
    id: 'r1',
    targetType: 'post',
    targetId: 'p1',
    targetUser: null,
    reason: 'This is an advert for a crypto scheme',
    status: 'open',
    reporter: { id: 'u_ada', name: 'Ada Lovelace', handle: 'ada', avatarUrl: null },
    reportsOnTarget: 2,
    openOnTarget: 2,
    note: '',
    action: null,
    closedBy: null,
    closedAt: null,
    createdAt: '2026-03-01T10:00:00.000Z',
    ...overrides,
  };
}

const SETTINGS: PlatformSettings = {
  registration: { mode: 'open', configured: 'open', overridden: false },
  features: { ai: false, billing: false },
  server: { version: '0.1.0', environment: 'production', publicUrl: 'http://localhost:8787', publicUrlConfigured: false, standalone: false, adminEmail: null },
};

const OVERVIEW: AdminOverview = {
  generatedAt: '2026-03-10T10:00:00.000Z',
  members: { total: 40, byTier: { free: 30, pro: 8, elite: 2 }, byRole: { member: 37, moderator: 2, admin: 1 }, suspended: 1, closed: 4, onboarded: 35, activeLast7Days: 20, online: 3 },
  signups: [
    { date: '2026-03-04', count: 0 },
    { date: '2026-03-05', count: 2 },
    { date: '2026-03-06', count: 5 },
    { date: '2026-03-07', count: 1 },
    { date: '2026-03-08', count: 0 },
    { date: '2026-03-09', count: 3 },
    { date: '2026-03-10', count: 1 },
  ],
  signupTotals: { current: 12, previous: 6 },
  stats: {
    members: { total: 40 },
    billing: { activeSubscriptions: 7, paymentIssues: 1 },
    admin: { openReports: 2 },
    broken: {},
  },
  reports: { open: 2, resolved: 5, dismissed: 1 },
  platform: { version: '0.1.0', registration: 'invite', features: { ai: true, billing: false }, contentProblems: 3 },
};

/** Mounts the admin console at a path, the way the router does: inside the shell, behind the sign-in check. */
function renderAdmin(path: string, user: Me, routes: Record<string, MockRoute> = {}) {
  const fetchMock = mockApi({
    'GET /api/auth/me': ok(user),
    'GET /api/admin/reports/counts': ok({ open: 2, resolved: 5, dismissed: 1 }),
    ...routes,
  });
  const view = renderApp(
    <RequireAuth>
      <AdminPage />
    </RequireAuth>,
    { path, route: '/admin/*' },
  );
  return { fetchMock, ...view, user: userEvent.setup() };
}

const admin = makeUser({ id: 'u_boss', name: 'Boss', role: 'admin', tier: 'elite' });
const moderator = makeUser({ id: 'u_mod', name: 'Mo', role: 'moderator' });

describe('admin console', () => {
  it('gives moderators the moderation queue and nothing else', async () => {
    const { router } = renderAdmin('/admin', moderator, { 'GET /api/admin/reports': ok(page<Report>([])) });

    expect(await screen.findByRole('heading', { level: 1, name: 'Moderation' })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/admin/moderation');
    const nav = screen.getByRole('navigation', { name: 'Admin sections' });
    expect(within(nav).getAllByRole('link').map((link) => link.textContent)).toEqual(['Moderation2']);
    expect(await screen.findByText('The queue is clear')).toBeInTheDocument();

    await router.navigate('/admin/members');
    expect(await screen.findByText('This section is for admins')).toBeInTheDocument();
    await router.navigate('/admin/nowhere');
    expect(await screen.findByText('There is no such admin page')).toBeInTheDocument();
  });

  it('shows admins the overview: headline numbers, sign-ups as chart or table, and every module counter', async () => {
    const { fetchMock, user } = renderAdmin('/admin', admin, { 'GET /api/admin/overview': ok(OVERVIEW) });

    expect(await screen.findByRole('heading', { level: 1, name: 'Overview' })).toBeInTheDocument();
    const nav = screen.getByRole('navigation', { name: 'Admin sections' });
    expect(within(nav).getAllByRole('link').map((link) => link.textContent?.replace(/\d+$/, ''))).toEqual([
      'Overview',
      'Members',
      'Moderation',
      'Invites',
      'Content',
      'Settings',
      'Audit log',
    ]);
    expect(within(nav).getByRole('link', { name: /Overview/ })).toHaveAttribute('aria-current', 'page');

    expect(await screen.findByText('3 online now')).toBeInTheDocument();
    expect(screen.getByText('25% of all members')).toBeInTheDocument();
    expect(screen.getByText(/12 new members in the last 30 days\. 100% more than in the 30 days before \(6\)\./)).toBeInTheDocument();
    expect(screen.getByRole('img', { name: /12 sign-ups in this period, the most in one day was 5 \(Mar 6\)/ })).toBeInTheDocument();
    expect(screen.getByText('Invite only')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Show as table' }));
    const table = within(screen.getByRole('region', { name: 'Sign-ups as a table' }));
    expect(table.getAllByRole('row')).toHaveLength(8);
    expect(table.getByRole('row', { name: 'Mar 6 5' })).toBeInTheDocument();

    expect(screen.getByRole('heading', { name: 'Billing' })).toBeInTheDocument();
    expect(screen.getByText('Active subscriptions')).toBeInTheDocument();
    expect(screen.getByText('Payment issues')).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Broken' })).not.toBeInTheDocument();

    await user.click(screen.getByRole('radio', { name: '7 days' }));
    await waitFor(() => expect(requestsTo(fetchMock, 'GET /api/admin/overview').map((request) => request.url.searchParams.get('days'))).toEqual(['30', '7']));
  });

  it('humanizes counter names', () => {
    expect(humanize('activeSubscriptions')).toBe('Active subscriptions');
    expect(humanize('joinedLast7Days')).toBe('Joined last 7 days');
    expect(humanize('first-customers')).toBe('First customers');
    // Abbreviations keep their capitals, and a "tier" is a plan everywhere a member or an admin reads it.
    expect(humanize('xpAwarded')).toBe('XP awarded');
    expect(humanize('rsvps')).toBe('RSVPs');
    expect(humanize('activeLearners7d')).toBe('Active learners 7 days');
    expect(humanize('member_tier_changed')).toBe('Member plan changed');
  });

  it('lists members in a table with a pinned name column, searches, and changes a plan after confirmation', async () => {
    const grace = makeMember();
    const { fetchMock, user } = renderAdmin('/admin/members', admin, {
      'GET /api/admin/members': ({ url }) => ok(page(url.searchParams.get('q') === 'nobody' ? [] : [grace, makeMember({ id: 'u_boss', name: 'Boss', handle: 'boss', email: 'boss@example.com', role: 'admin', tier: 'elite' })])),
      'PATCH /api/admin/members/u_grace/tier': ({ body }) => ok({ ...grace, ...(body as object) }),
    });

    const table = await screen.findByRole('table', { name: 'Members' });
    expect(within(table).getByRole('rowheader', { name: /Grace Hopper/ })).toHaveClass('sticky');
    expect(within(table).getByRole('link', { name: /Grace Hopper/ })).toHaveAttribute('href', '/admin/members/u_grace');
    expect(within(table).getByText('grace@example.com')).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Members' })).toHaveAttribute('tabindex', '0');

    await user.click(screen.getByRole('button', { name: 'Actions for Grace Hopper' }));
    await user.click(await screen.findByRole('menuitemradio', { name: 'Pro' }));
    const dialog = await screen.findByRole('dialog', { name: 'Move Grace Hopper to Pro?' });
    expect(within(dialog).getByText(/without being charged/)).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: 'Change plan' }));
    expect(await screen.findByText('Grace Hopper is now on Pro')).toBeInTheDocument();
    expect(requestsTo(fetchMock, 'PATCH /api/admin/members/u_grace/tier')[0]?.body).toEqual({ tier: 'pro' });

    // An admin cannot change their own role or suspend themself from the menu.
    await user.click(screen.getByRole('button', { name: 'Actions for Boss' }));
    expect(await screen.findByRole('menuitem', { name: 'Sign out everywhere' })).toBeInTheDocument();
    expect(screen.queryByRole('menuitem', { name: 'Suspend' })).not.toBeInTheDocument();
    expect(screen.queryByRole('menuitemradio', { name: 'Moderator' })).not.toBeInTheDocument();
    await user.keyboard('{Escape}');

    await user.selectOptions(screen.getByLabelText('Plan'), 'elite');
    await waitFor(() => expect(requestsTo(fetchMock, 'GET /api/admin/members').at(-1)?.url.searchParams.get('tier')).toBe('elite'));
    await user.type(screen.getByLabelText('Search members'), 'nobody');
    expect(await screen.findByText('No members match these filters')).toBeInTheDocument();
    expect(requestsTo(fetchMock, 'GET /api/admin/members').at(-1)?.url.searchParams.get('q')).toBe('nobody');
  });

  it('opens one member: plan, devices and history, and grants a plan with an end date', async () => {
    const detail: AdminMemberDetail = {
      ...makeMember({ aiCredits: 40 }),
      headline: 'Compiler person',
      bio: '',
      streak: 3,
      business: { businessName: 'COBOL Works', industry: '', audience: '', offer: '', stage: 'growing', goals: '' },
      sessions: [{ id: 's1', userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 14_0) Chrome/130.0 Safari/537.36', createdAt: '2026-03-01T10:00:00.000Z', lastUsedAt: '2026-03-09T10:00:00.000Z', expiresAt: '2026-04-01T10:00:00.000Z', current: false }],
      reports: { against: 2, openAgainst: 1, filed: 0 },
      history: [{ id: 'e1', actor: null, actorName: 'Boss', action: 'admin.member_role_changed', targetType: 'user', targetId: 'u_grace', summary: 'Changed the role of Grace Hopper (@grace) from moderator to member', createdAt: '2026-03-05T10:00:00.000Z' }],
    };
    const membership: AdminMembership = {
      userId: 'u_grace',
      membership: {
        tier: 'free',
        source: 'free',
        subscription: null,
        grants: [],
        renewsAt: null,
        endsAt: null,
        tierAfterEnd: null,
        paymentIssue: false,
        billing: {
          configured: false,
          prices: { pro: { month: false, year: false }, elite: { month: false, year: false } },
          amounts: { pro: { month: { amount: 49, currency: 'usd' }, year: { amount: 468, currency: 'usd' } }, elite: { month: { amount: 149, currency: 'usd' }, year: { amount: 1428, currency: 'usd' } } },
          portal: false,
        },
      },
      subscriptions: [],
      grants: [],
    };
    let stored = membership;
    const { fetchMock, user } = renderAdmin('/admin/members/u_grace', admin, {
      'GET /api/admin/members/u_grace': ok(detail),
      'GET /api/billing/members/u_grace': () => ok(stored),
      'POST /api/billing/grants': ({ body }) => {
        const input = body as { tier: 'elite'; endsAt: string; note: string };
        stored = {
          ...membership,
          membership: { ...membership.membership, tier: input.tier, source: 'grant', endsAt: input.endsAt, tierAfterEnd: 'free' },
          grants: [{ id: 'g1', tier: input.tier, source: 'admin', endsAt: input.endsAt, createdAt: '2026-03-10T10:00:00.000Z', note: input.note, grantedBy: { id: 'u_boss', name: 'Boss', handle: 'boss' }, code: null, revokedAt: null, active: true }],
        };
        return ok(stored);
      },
    });

    expect(await screen.findByRole('heading', { level: 2, name: 'Grace Hopper' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'All members' })).toHaveAttribute('href', '/admin/members');
    expect(screen.getByText('Chrome on macOS')).toBeInTheDocument();
    expect(screen.getByText('Changed the role of Grace Hopper (@grace) from moderator to member')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: '1 open' })).toHaveAttribute('href', '/admin/moderation');
    expect(screen.getByText('COBOL Works')).toBeInTheDocument();
    expect(await screen.findByText('No plan has been granted to this member.')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Grant a plan' }));
    const dialog = await screen.findByRole('dialog', { name: 'Grant a plan to Grace Hopper' });
    await user.selectOptions(within(dialog).getByLabelText('Plan'), 'elite');
    await user.type(within(dialog).getByLabelText(/Last day/), '2099-12-31');
    await user.type(within(dialog).getByLabelText(/^Note/), 'Conference speaker');
    await user.click(within(dialog).getByRole('button', { name: 'Grant plan' }));

    expect(await screen.findByText('Grace Hopper now has Elite')).toBeInTheDocument();
    const sent = requestsTo(fetchMock, 'POST /api/billing/grants')[0]?.body as { userId: string; tier: string; endsAt: string; note: string };
    expect(sent).toMatchObject({ userId: 'u_grace', tier: 'elite', note: 'Conference speaker' });
    expect(new Date(sent.endsAt).getFullYear()).toBeGreaterThanOrEqual(2099);
    expect(await screen.findByText('In force')).toBeInTheDocument();
    expect(screen.getByText(/“Conference speaker”/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Revoke' })).toBeInTheDocument();
  });

  const DETAIL: AdminMemberDetail = {
    ...makeMember(),
    headline: '',
    bio: '',
    streak: 0,
    business: { businessName: '', industry: '', audience: '', offer: '', stage: '', goals: '' },
    sessions: [],
    reports: { against: 0, openAgainst: 0, filed: 0 },
    history: [],
  };

  it('creates a one-time password reset link for the admin to pass on, and corrects an email address', async () => {
    let detail = DETAIL;
    const { fetchMock, user } = renderAdmin('/admin/members/u_grace', admin, {
      'GET /api/admin/members/u_grace': () => ok(detail),
      'POST /api/users/u_grace/password-reset': ok({ url: 'https://guild.test/reset/tok_0123456789abcdefghij', expiresAt: '2026-03-11T10:00:00.000Z' }),
      'PATCH /api/users/u_grace/email': ({ body }) => {
        const { email } = body as { email: string };
        if (email === 'taken@example.com') return fail(409, 'conflict', 'An account with this email already exists', { field: 'email', fields: { email: 'An account with this email already exists' } });
        detail = { ...detail, email };
        return ok({ id: 'u_grace', handle: 'grace', name: 'Grace Hopper' });
      },
    });

    const card = (await screen.findByRole('heading', { name: 'Sign-in and account' })).closest<HTMLElement>('div[class*="rounded"]') ?? document.body;
    expect(within(card).getByText('grace@example.com')).toBeInTheDocument();
    // The product sends no email, and says so where the link is made.
    expect(within(card).getByText(/The product does not send email, so you pass the link on yourself\. It works once, for 24 hours/)).toBeInTheDocument();

    await user.click(within(card).getByRole('button', { name: 'Create password reset link' }));
    const linkDialog = await screen.findByRole('dialog', { name: 'Password reset link for Grace Hopper' });
    expect(within(linkDialog).getByLabelText('One-time link')).toHaveValue('https://guild.test/reset/tok_0123456789abcdefghij');
    expect(within(linkDialog).getByLabelText('One-time link')).toHaveAttribute('readonly');
    expect(within(linkDialog).getByRole('button', { name: 'Copy link' })).toBeInTheDocument();
    expect(within(linkDialog).getByText(/^Works once, until .*2026/)).toBeInTheDocument();
    expect(within(linkDialog).getByText(/every device signed in to the account is signed out/)).toBeInTheDocument();
    expect(requestsTo(fetchMock, 'POST /api/users/u_grace/password-reset')).toHaveLength(1);
    await user.click(within(linkDialog).getByRole('button', { name: 'Done' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());

    await user.click(within(card).getByRole('button', { name: 'Change email' }));
    const emailDialog = await screen.findByRole('dialog', { name: 'Change the email address of Grace Hopper' });
    const field = within(emailDialog).getByLabelText('New email address');
    expect(field).toHaveValue('grace@example.com');
    await user.clear(field);
    await user.type(field, 'not an address');
    await user.click(within(emailDialog).getByRole('button', { name: 'Change email' }));
    expect(await within(emailDialog).findByText('Enter a valid email address')).toBeInTheDocument();
    expect(requestsTo(fetchMock, 'PATCH /api/users/u_grace/email')).toHaveLength(0);

    await user.clear(field);
    await user.type(field, 'taken@example.com');
    await user.click(within(emailDialog).getByRole('button', { name: 'Change email' }));
    expect(await within(emailDialog).findByText('An account with this email already exists')).toBeInTheDocument();

    await user.clear(field);
    await user.type(field, 'Grace.Hopper@Example.com');
    await user.click(within(emailDialog).getByRole('button', { name: 'Change email' }));
    expect(await screen.findByText('Grace Hopper now signs in with grace.hopper@example.com')).toBeInTheDocument();
    expect(requestsTo(fetchMock, 'PATCH /api/users/u_grace/email').at(-1)?.body).toEqual({ email: 'grace.hopper@example.com' });
    expect(await within(card).findByText('grace.hopper@example.com')).toBeInTheDocument();

    // What closing an account does, for the admin who is asked about it.
    expect(within(card).getByText(/Only the member can close their account/)).toBeInTheDocument();
    expect(within(card).getByText(/A card subscription is cancelled at once/)).toBeInTheDocument();
    expect(within(card).getByText(/It cannot be undone/)).toBeInTheDocument();
  });

  it('shows an account its owner closed as a record that cannot be changed', async () => {
    renderAdmin('/admin/members/u_grace', admin, {
      'GET /api/admin/members/u_grace': ok({ ...DETAIL, name: 'Deleted member', handle: 'deleted_abc', email: 'deleted_u_grace@deleted.invalid', status: 'deleted' }),
    });

    expect(await screen.findByText('The owner closed this account')).toBeInTheDocument();
    expect(screen.getByText('Closed')).toBeInTheDocument();
    expect(screen.getByText('The name, handle and email address were erased')).toBeInTheDocument();
    expect(screen.queryByText(/deleted\.invalid/)).not.toBeInTheDocument();
    for (const name of ['Change plan', 'Change role', 'Suspend', 'Reinstate', 'Grant a plan', 'Create password reset link', 'Change email', 'View profile']) {
      expect(screen.queryByRole('button', { name })).not.toBeInTheDocument();
      expect(screen.queryByRole('link', { name })).not.toBeInTheDocument();
    }
  });

  it('warns on the overview about what still has to be set before launch, and links to where the AI key is connected', async () => {
    const config: PublicConfig = makeConfig({ features: { ai: false, billing: true }, publicUrl: null, supportEmail: BRAND.supportEmail, legal: { terms: false, privacy: true } });
    renderAdmin('/admin', admin, {
      'GET /api/config': ok(config),
      'GET /api/admin/overview': ok({
        ...OVERVIEW,
        stats: { ...OVERVIEW.stats, billing: { activeSubscriptions: 7, paymentIssues: 1, pricesNeedingAttention: 1 } },
        platform: { ...OVERVIEW.platform, features: { ai: false, billing: true } },
      }),
    });

    const notice = (await screen.findByText('Before you open the doors')).closest<HTMLElement>('[role="status"]') ?? document.body;
    expect(within(notice).getByText(`Members are told to write to ${BRAND.supportEmail} for help, a placeholder that reaches nobody. Set your support address.`)).toBeInTheDocument();
    expect(within(notice).getByText('Terms is not published, and card payments are switched on. Publish before you take payments.')).toBeInTheDocument();
    expect(within(notice).getByText(/does not know its public address \(PUBLIC_URL\)/)).toBeInTheDocument();
    expect(within(notice).getByText(/A Stripe price differs from the pricing page/)).toBeInTheDocument();
    expect(within(notice).getByRole('link', { name: /Open settings/ })).toHaveAttribute('href', '/admin/settings');

    // "Not connected" comes with the place to connect it.
    expect(screen.getByText('Not connected')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Connect an API key' })).toHaveAttribute('href', '/settings/ai');
    expect(screen.getByText('Closed by members')).toBeInTheDocument();
  });

  it('says nothing about launch when everything is in place', async () => {
    const config: PublicConfig = makeConfig({ publicUrl: 'https://guild.test', supportEmail: 'help@guild.test', legal: { terms: true, privacy: true } });
    renderAdmin('/admin', admin, { 'GET /api/config': ok(config), 'GET /api/admin/overview': ok(OVERVIEW) });
    expect(await screen.findByText('3 online now')).toBeInTheDocument();
    expect(screen.queryByText('Before you open the doors')).not.toBeInTheDocument();
    // The AI connection is in place, so there is nothing to connect.
    expect(screen.queryByRole('link', { name: 'Connect an API key' })).not.toBeInTheDocument();
  });

  it('lets the operator set the support address and publish the Terms from Markdown, with a preview', async () => {
    let site: SiteSettings = { supportEmail: BRAND.supportEmail, terms: '', privacy: '# Privacy\n\nWe keep little.', termsUpdatedAt: null, privacyUpdatedAt: '2026-03-01T10:00:00.000Z' };
    const { fetchMock, user } = renderAdmin('/admin/settings', admin, {
      'GET /api/admin/settings': ok(SETTINGS),
      'GET /api/admin/announcements': ok(page([])),
      'GET /api/config': ok(makeConfig({ features: { ai: false, billing: true }, publicUrl: null, supportEmail: BRAND.supportEmail, legal: { terms: false, privacy: true } })),
      'GET /api/site': () => ok(site),
      'PUT /api/site': ({ body }) => {
        const patch = body as Partial<Pick<SiteSettings, 'supportEmail' | 'terms' | 'privacy'>>;
        site = {
          ...site,
          ...patch,
          supportEmail: patch.supportEmail === '' ? BRAND.supportEmail : (patch.supportEmail ?? site.supportEmail),
          termsUpdatedAt: patch.terms === undefined ? site.termsUpdatedAt : patch.terms === '' ? null : '2026-03-10T12:00:00.000Z',
        };
        return ok(site);
      },
    });

    // The placeholder address is called what it is.
    expect(await screen.findByText('No support address is set')).toBeInTheDocument();
    expect(screen.getByText(new RegExp(`members are told to write to ${BRAND.supportEmail.replace('.', '\\.')}, a placeholder that reaches nobody`))).toBeInTheDocument();
    const address = screen.getByLabelText('Email address');
    expect(address).toHaveValue('');
    await user.type(address, 'not-an-address');
    await user.click(screen.getByRole('button', { name: 'Save address' }));
    expect(await screen.findByText('Enter a valid email address')).toBeInTheDocument();
    expect(requestsTo(fetchMock, 'PUT /api/site')).toHaveLength(0);
    await user.clear(address);
    await user.type(address, 'help@guild.test');
    await user.click(screen.getByRole('button', { name: 'Save address' }));
    expect(await screen.findByText('Members are now told to write to help@guild.test')).toBeInTheDocument();
    expect(requestsTo(fetchMock, 'PUT /api/site')[0]?.body).toEqual({ supportEmail: 'help@guild.test' });
    await waitFor(() => expect(screen.queryByText('No support address is set')).not.toBeInTheDocument());

    // Terms: not published, and payments are on, so the card says what is at stake.
    const terms = (await screen.findByRole('heading', { name: 'Terms' })).closest<HTMLElement>('div[class*="rounded"]') ?? document.body;
    expect(within(terms).getByText('Not published yet.')).toBeInTheDocument();
    expect(within(terms).getByText('Card payments are switched on. Publish the Terms before you take payments.')).toBeInTheDocument();
    expect(within(terms).getByRole('button', { name: 'Publish terms' })).toBeDisabled();

    await user.type(within(terms).getByLabelText('Terms in Markdown'), '# House rules{Enter}{Enter}Be kind. Pay on time.');
    await user.click(within(terms).getByRole('radio', { name: 'Preview' }));
    // As on the public page, the document's own headings sit below the page title: the page keeps one h1.
    expect(await within(terms).findByRole('heading', { level: 2, name: 'House rules' })).toBeInTheDocument();
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
    expect(within(terms).getByText('Be kind. Pay on time.')).toBeInTheDocument();
    expect(within(terms).getByText('You have changes that are not saved.')).toBeInTheDocument();

    await user.click(within(terms).getByRole('button', { name: 'Publish terms' }));
    expect(await screen.findByText('Terms published')).toBeInTheDocument();
    expect(requestsTo(fetchMock, 'PUT /api/site')[1]?.body).toEqual({ terms: '# House rules\n\nBe kind. Pay on time.' });
    expect(await within(terms).findByText(/^Published\. Last changed .*2026/)).toBeInTheDocument();
    expect(within(terms).getByRole('link', { name: /Open the public page/ })).toHaveAttribute('href', '/terms');
    expect(within(terms).getByRole('button', { name: 'Save changes' })).toBeDisabled();

    // The Privacy policy was published earlier and can be taken down again, after a confirmation.
    const privacy = screen.getByRole('heading', { name: 'Privacy policy' }).closest<HTMLElement>('div[class*="rounded"]') ?? document.body;
    expect(within(privacy).getByLabelText('Privacy policy in Markdown')).toHaveValue('# Privacy\n\nWe keep little.');
    await user.click(within(privacy).getByRole('button', { name: 'Unpublish' }));
    const confirm = await screen.findByRole('dialog', { name: 'Unpublish the Privacy policy?' });
    await user.click(within(confirm).getByRole('button', { name: 'Unpublish' }));
    await waitFor(() => expect(requestsTo(fetchMock, 'PUT /api/site')[2]?.body).toEqual({ privacy: '' }));
  });

  it('compares the pricing page with what Stripe charges, and says where the AI key is connected', async () => {
    const report: PriceReport = {
      configured: true,
      checkedAt: '2026-03-10T10:00:00.000Z',
      prices: [
        { tier: 'pro', interval: 'month', variable: 'STRIPE_PRICE_PRO_MONTHLY', configured: true, list: { amount: 49, currency: 'usd' }, charged: { amount: 59, currency: 'usd' }, sellable: true, problems: ['Stripe charges $59 a month for Pro, but the public pricing pages show the list price of $49.'] },
        { tier: 'pro', interval: 'year', variable: 'STRIPE_PRICE_PRO_YEARLY', configured: true, list: { amount: 468, currency: 'usd' }, charged: { amount: 468, currency: 'usd' }, sellable: true, problems: [] },
        { tier: 'elite', interval: 'month', variable: 'STRIPE_PRICE_ELITE_MONTHLY', configured: true, list: { amount: 149, currency: 'usd' }, charged: null, sellable: false, problems: ['Stripe has no price with the id in STRIPE_PRICE_ELITE_MONTHLY.'] },
        { tier: 'elite', interval: 'year', variable: 'STRIPE_PRICE_ELITE_YEARLY', configured: false, list: { amount: 1428, currency: 'usd' }, charged: null, sellable: false, problems: [] },
      ],
    };
    renderAdmin('/admin/settings', admin, {
      'GET /api/admin/settings': ok(SETTINGS),
      'GET /api/admin/announcements': ok(page([])),
      'GET /api/billing/prices': ok(report),
    });

    const prices = (await screen.findByRole('heading', { name: 'Prices' })).closest<HTMLElement>('div[class*="rounded"]') ?? document.body;
    expect(await within(prices).findByText('Some prices need your attention')).toBeInTheDocument();
    expect(within(prices).getByText('Stripe charges $59 a month for Pro, but the public pricing pages show the list price of $49.')).toBeInTheDocument();
    const rows = within(prices).getAllByRole('listitem').filter((item) => /STRIPE_PRICE_/.test(item.textContent ?? '') && !/Stripe (charges|has no)/.test(item.textContent ?? ''));
    expect(rows.map((row) => row.textContent?.replace(/\s+/g, ' ').trim())).toEqual([
      'Pro, monthlySTRIPE_PRICE_PRO_MONTHLYPricing page $49 · Stripe $59Needs attention',
      'Pro, yearlySTRIPE_PRICE_PRO_YEARLYPricing page $468 · Stripe $468Matches',
      'Elite, monthlySTRIPE_PRICE_ELITE_MONTHLYPricing page $149 · Stripe unknownOff sale',
      'Elite, yearlySTRIPE_PRICE_ELITE_YEARLYPricing page $1,428Not on sale',
    ]);

    // The AI connection is not an environment value: the console says where it is set.
    const server = screen.getByRole('heading', { name: 'This server' }).closest<HTMLElement>('div[class*="rounded"]') ?? document.body;
    expect(within(server).getByText(/the AI connection is set in the app/)).toBeInTheDocument();
    expect(within(server).queryByText(/These values come from the server's environment/)).not.toBeInTheDocument();
    expect(within(server).getByRole('link', { name: 'Connect an API key' })).toHaveAttribute('href', '/settings/ai');
    expect(within(server).getByText(/“Community connection” card/)).toBeInTheDocument();
  });

  it('shows a reported post, resolves a report with a note, and removes content through the community API', async () => {
    let queue = [makeReport(), makeReport({ id: 'r2', targetType: 'comment', targetId: 'c9', reason: 'Insulting reply', reportsOnTarget: 1, openOnTarget: 1 })];
    const { fetchMock, user } = renderAdmin('/admin/moderation', moderator, {
      'GET /api/admin/reports': () => ok(page(queue)),
      'GET /api/posts/p1': ok({ id: 'p1', title: 'Get rich with my coin', body: 'Send me your savings.', author: { id: 'u_x', name: 'Mallory', handle: 'mallory' } }),
      'POST /api/admin/reports/r1/resolve': () => {
        queue = queue.filter((report) => report.id !== 'r1');
        return ok(makeReport({ status: 'resolved' }));
      },
      'GET /api/comments/c9': ok({ id: 'c9', postId: 'p7', body: 'You are a fool.', author: { id: 'u_y', name: 'Trent', handle: 'trent' } }),
      'DELETE /api/comments/c9': ok({}),
      'POST /api/admin/reports/r2/resolve': () => {
        queue = queue.filter((report) => report.id !== 'r2');
        return ok(makeReport({ id: 'r2', status: 'resolved' }));
      },
    });

    expect(await screen.findByText('This is an advert for a crypto scheme')).toBeInTheDocument();
    expect(await screen.findByText('Get rich with my coin')).toBeInTheDocument();
    expect(screen.getByText('by Mallory (@mallory)')).toBeInTheDocument();
    expect(screen.getByText('2 reports about this')).toBeInTheDocument();
    expect(screen.getAllByText('Reported by Ada Lovelace (@ada)')).toHaveLength(2);

    const postReport = screen.getByRole('article', { name: 'Report about a post' });
    await user.click(within(postReport).getByRole('button', { name: 'Resolve' }));
    const dialog = await screen.findByRole('dialog', { name: 'Resolve this report' });
    await user.selectOptions(within(dialog).getByLabelText('What was done'), 'member_warned');
    await user.type(within(dialog).getByLabelText(/Note for the team/), 'Talked to the author');
    expect(within(dialog).getByRole('checkbox', { name: 'Also close the other open report about this' })).toBeChecked();
    await user.click(within(dialog).getByRole('button', { name: 'Resolve report' }));
    expect(await screen.findByText('Report resolved')).toBeInTheDocument();
    expect(requestsTo(fetchMock, 'POST /api/admin/reports/r1/resolve')[0]?.body).toEqual({ note: 'Talked to the author', action: 'member_warned', applyToTarget: true });
    await waitFor(() => expect(screen.queryByText('This is an advert for a crypto scheme')).not.toBeInTheDocument());

    const commentReport = screen.getByRole('article', { name: 'Report about a comment' });
    expect(await within(commentReport).findByText('You are a fool.')).toBeInTheDocument();
    expect(within(commentReport).getByText('Comment by Trent (@trent)')).toBeInTheDocument();
    expect(within(commentReport).getByRole('link', { name: /Open the discussion/ })).toHaveAttribute('href', '/community/post/p7');
    await user.click(within(commentReport).getByRole('button', { name: 'Remove comment' }));
    const confirm = await screen.findByRole('dialog', { name: 'Remove this comment?' });
    await user.click(within(confirm).getByRole('button', { name: 'Remove and resolve' }));
    expect(await screen.findByText('Comment removed and report resolved')).toBeInTheDocument();
    expect(requestsTo(fetchMock, 'DELETE /api/comments/c9')).toHaveLength(1);
    expect(requestsTo(fetchMock, 'POST /api/admin/reports/r2/resolve')[0]?.body).toMatchObject({ action: 'content_removed', applyToTarget: true });
    expect(await screen.findByText('The queue is clear')).toBeInTheDocument();
  });

  it('keeps suspending a reported member for admins, and says when a reported post is gone', async () => {
    const aboutMember = makeReport({
      id: 'r3',
      targetType: 'user',
      targetId: 'u_troll',
      targetUser: { id: 'u_troll', name: 'Troll', handle: 'troll', avatarUrl: null, status: 'active', role: 'member' },
      reportsOnTarget: 1,
      openOnTarget: 1,
    });
    renderAdmin('/admin/moderation', moderator, {
      'GET /api/admin/reports': ok(page([aboutMember, makeReport({ id: 'r4', targetId: 'gone' })])),
      'GET /api/posts/gone': fail(404, 'not_found', 'Post not found'),
    });

    expect(await screen.findByText(/This post no longer exists/)).toBeInTheDocument();
    const memberReport = screen.getByRole('article', { name: 'Report about a member' });
    expect(within(memberReport).getByRole('link', { name: 'View profile' })).toHaveAttribute('href', '/u/troll');
    expect(within(memberReport).queryByRole('button', { name: 'Suspend member' })).not.toBeInTheDocument();
  });

  it('creates an invite code and shows what the server says about a bad one', async () => {
    const existing: InviteCode = {
      id: 'c1',
      code: 'GUILD-ABCD-EFGH',
      tier: 'free',
      durationDays: null,
      maxUses: 10,
      uses: 3,
      expiresAt: null,
      note: 'Podcast listeners',
      status: 'active',
      createdBy: { id: 'u_boss', name: 'Boss', handle: 'boss' },
      createdAt: '2026-03-01T10:00:00.000Z',
    };
    const { fetchMock, user } = renderAdmin('/admin/invites', admin, {
      'GET /api/admin/settings': ok({ ...SETTINGS, registration: { mode: 'invite', configured: 'open', overridden: true } }),
      'GET /api/billing/codes': ok(page([existing])),
      'POST /api/billing/codes': ({ body }) => {
        const input = body as { code?: string };
        if (input.code === 'GUILD-ABCD-EFGH') return fail(409, 'conflict', 'That code already exists', { field: 'code', fields: { code: 'That code already exists' } });
        return ok({ ...existing, id: 'c2', code: input.code ?? 'GUILD-NEW1-NEW2', tier: 'pro', durationDays: 30, uses: 0, note: '' });
      },
    });

    const table = await screen.findByRole('table', { name: 'Invite and upgrade codes' });
    expect(within(table).getByRole('rowheader', { name: 'GUILD-ABCD-EFGH' })).toBeInTheDocument();
    expect(within(table).getByText('3 of 10')).toBeInTheDocument();
    expect(within(table).getByText('Invitation only')).toBeInTheDocument();
    expect(await screen.findByText(/Nobody can join without one of these codes/)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'New code' }));
    const dialog = await screen.findByRole('dialog', { name: 'New code' });
    await user.type(within(dialog).getByLabelText(/^Code/), 'guild-abcd-efgh');
    await user.selectOptions(within(dialog).getByLabelText('What it gives'), 'pro');
    await user.type(within(dialog).getByLabelText(/Plan lasts/), '30');
    await user.type(within(dialog).getByLabelText(/Number of uses/), '2.5');
    await user.click(within(dialog).getByRole('button', { name: 'Create code' }));
    expect(await within(dialog).findByText('Enter a whole number, or leave it empty')).toBeInTheDocument();
    expect(requestsTo(fetchMock, 'POST /api/billing/codes')).toHaveLength(0);

    await user.clear(within(dialog).getByLabelText(/Number of uses/));
    await user.click(within(dialog).getByRole('button', { name: 'Create code' }));
    expect(await within(dialog).findByText('That code already exists')).toBeInTheDocument();

    await user.clear(within(dialog).getByLabelText(/^Code/));
    await user.click(within(dialog).getByRole('button', { name: 'Create code' }));
    expect(await screen.findByText('Code GUILD-NEW1-NEW2 created')).toBeInTheDocument();
    expect(requestsTo(fetchMock, 'POST /api/billing/codes').map((request) => request.body)).toEqual([
      { code: 'GUILD-ABCD-EFGH', tier: 'pro', durationDays: 30, maxUses: null, expiresAt: null, note: '' },
      { tier: 'pro', durationDays: 30, maxUses: null, expiresAt: null, note: '' },
    ]);
  });

  it("copies an invite link on the community's public address, not the address of the window", async () => {
    const code: InviteCode = {
      id: 'c1',
      code: 'GUILD-ABCD-EFGH',
      tier: 'free',
      durationDays: null,
      maxUses: 10,
      uses: 0,
      expiresAt: null,
      note: '',
      status: 'active',
      createdBy: { id: 'u_boss', name: 'Boss', handle: 'boss' },
      createdAt: '2026-03-01T10:00:00.000Z',
    };
    // What the desktop and mobile apps see: an operator who set PUBLIC_URL, and a window whose own address is internal.
    setPublicUrl('https://guild.example.com/');
    try {
      const { user } = renderAdmin('/admin/invites', admin, { 'GET /api/admin/settings': ok(SETTINGS), 'GET /api/billing/codes': ok(page([code])) });
      await user.click(await screen.findByRole('button', { name: 'Actions for GUILD-ABCD-EFGH' }));
      await user.click(screen.getByRole('menuitem', { name: 'Copy invite link' }));
      expect(await screen.findByText('Invite link copied')).toBeInTheDocument();
      expect(await navigator.clipboard.readText()).toBe('https://guild.example.com/register?invite=GUILD-ABCD-EFGH');
    } finally {
      setPublicUrl(null);
    }
  });

  it('changes who can join and sends an announcement only after a review', async () => {
    const { fetchMock, user } = renderAdmin('/admin/settings', admin, {
      'GET /api/admin/settings': ok(SETTINGS),
      'GET /api/admin/announcements': ok(page([])),
      'PUT /api/admin/settings/registration': ({ body }) => ok({ ...SETTINGS, registration: { mode: (body as { mode: 'invite' }).mode, configured: 'open', overridden: true } }),
      'POST /api/admin/announcements': ({ body }) => ok({ id: 'a1', ...(body as object), audience: 12, createdBy: null, createdAt: '2026-03-10T10:00:00.000Z' }),
    });

    expect(await screen.findByRole('radio', { name: /Open to everyone/ })).toBeChecked();
    expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled();
    expect(screen.getByText(/PUBLIC_URL is not set/)).toBeInTheDocument();

    await user.click(screen.getByRole('radio', { name: /Invite only/ }));
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(await screen.findByText('Registration is now invite only')).toBeInTheDocument();
    expect(requestsTo(fetchMock, 'PUT /api/admin/settings/registration')[0]?.body).toEqual({ mode: 'invite' });
    expect(await screen.findByRole('button', { name: /Use the server default/ })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Review and send' }));
    expect(await screen.findByText('Give the announcement a title')).toBeInTheDocument();
    expect(screen.getByText('Write the announcement')).toBeInTheDocument();
    expect(requestsTo(fetchMock, 'POST /api/admin/announcements')).toHaveLength(0);

    await user.type(screen.getByLabelText(/^Title/), 'New track is live');
    await user.type(screen.getByLabelText(/^Message/), 'Positioning is out today.');
    await user.type(screen.getByLabelText(/^Link/), 'javascript:alert(1)');
    await user.click(screen.getByRole('button', { name: 'Review and send' }));
    expect(await screen.findByText(/Use a path such as \/events/)).toBeInTheDocument();
    await user.clear(screen.getByLabelText(/^Link/));
    await user.type(screen.getByLabelText(/^Link/), '/learn');
    await user.selectOptions(screen.getByLabelText('Who receives it'), 'pro');
    await user.click(screen.getByRole('button', { name: 'Review and send' }));

    const confirm = await screen.findByRole('dialog', { name: 'Send this announcement?' });
    expect(within(confirm).getByText(/goes to Pro members and above right away/)).toBeInTheDocument();
    await user.click(within(confirm).getByRole('button', { name: 'Send announcement' }));
    expect(await screen.findByText('Announcement sent')).toBeInTheDocument();
    expect(screen.getByText('It went to 12 members.')).toBeInTheDocument();
    expect(requestsTo(fetchMock, 'POST /api/admin/announcements')[0]?.body).toEqual({ title: 'New track is live', body: 'Positioning is out today.', link: '/learn', minTier: 'pro' });
    expect(screen.getByLabelText(/^Title/)).toHaveValue('');
  });

  it('reports content health and reloads the library', async () => {
    const health: ContentHealth = {
      loadedAt: '2026-03-10T10:00:00.000Z',
      revision: 1,
      totals: { tracks: 1, lessons: 4, minutes: 32, planned: 40 },
      tracks: [{ id: 'offers', title: 'Offers', category: 'offers-monetization', hasCurriculum: true, planned: 40, published: 4, missing: 36, freeLessons: 3, minutes: 32 }],
      problems: [{ file: 'lessons/offers/draft.md', errors: ['Missing the "Try it" section'] }],
      problemCount: 1,
    };
    const { fetchMock, user } = renderAdmin('/admin/content', admin, {
      'GET /api/admin/content': ok(health),
      'POST /api/admin/content/reload': ok({ ok: true, tracks: 1, lessons: 5, problems: 0, error: null }),
    });

    expect(await screen.findByText('lessons/offers/draft.md')).toBeInTheDocument();
    expect(screen.getByText('Missing the "Try it" section')).toBeInTheDocument();
    const table = screen.getByRole('table', { name: 'Lessons per track' });
    expect(within(table).getByRole('rowheader', { name: /Offers/ })).toBeInTheDocument();
    expect(within(table).getByText('36')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Reload library' }));
    expect(await screen.findByText('Library reloaded')).toBeInTheDocument();
    expect(screen.getByText('5 lessons in 1 track.')).toBeInTheDocument();
    await waitFor(() => expect(requestsTo(fetchMock, 'GET /api/admin/content').length).toBeGreaterThan(1));
  });

  it('lists the audit log and filters it by area', async () => {
    const entry: AuditEntry = {
      id: 'e1',
      actor: { id: 'u_boss', name: 'Boss', handle: 'boss', avatarUrl: null },
      actorName: 'Boss',
      action: 'admin.member_suspended',
      targetType: 'user',
      targetId: 'u_grace',
      summary: 'Suspended Grace Hopper (@grace): Spam',
      createdAt: '2026-03-10T10:00:00.000Z',
    };
    const { fetchMock, user } = renderAdmin('/admin/audit', admin, {
      'GET /api/admin/audit': ({ url }) => ok(page(url.searchParams.get('action') === 'billing.' ? [] : [entry])),
    });

    expect(await screen.findByText('Suspended Grace Hopper (@grace): Spam')).toBeInTheDocument();
    expect(screen.getByText('Member suspended')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Open member' })).toHaveAttribute('href', '/admin/members/u_grace');

    await user.selectOptions(screen.getByLabelText('Area'), 'billing.');
    expect(await screen.findByText('Nothing in the log matches')).toBeInTheDocument();
    expect(requestsTo(fetchMock, 'GET /api/admin/audit').at(-1)?.url.searchParams.get('action')).toBe('billing.');
  });

  it('shows an error with a retry when a section cannot load', async () => {
    renderAdmin('/admin/audit', admin, { 'GET /api/admin/audit': fail(403, 'forbidden', 'This needs the admin role') });
    expect(await screen.findByText('This needs the admin role')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /try again/i })).toBeInTheDocument();
  });
});
