import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { BRAND, PLANS } from '@guild/shared';
import type { Membership } from '@guild/shared/billing';
import { RequireAuth } from '@/lib/auth.tsx';
import { fail, makeConfig, makeUser, mockApi, ok, renderApp, requestsTo } from '@/test/utils.tsx';
import { leaveTo } from './navigate.ts';
import BillingSettingsPage from './pages/BillingSettingsPage.tsx';
import UpgradePage from './pages/UpgradePage.tsx';

vi.mock('./navigate.ts', () => ({ leaveTo: vi.fn() }));

beforeEach(() => {
  vi.mocked(leaveTo).mockClear();
});

function makeMembership(overrides: Partial<Membership> = {}): Membership {
  return {
    tier: 'free',
    source: 'free',
    subscription: null,
    grants: [],
    renewsAt: null,
    endsAt: null,
    tierAfterEnd: null,
    paymentIssue: false,
    billing: { configured: false, prices: { pro: { month: false, year: false }, elite: { month: false, year: false } }, amounts: LIST_AMOUNTS, portal: false },
    ...overrides,
  };
}

/** What the server sends when nothing differs from the list prices in PLANS. */
const LIST_AMOUNTS: Membership['billing']['amounts'] = {
  pro: { month: { amount: 49, currency: 'usd' }, year: { amount: 468, currency: 'usd' } },
  elite: { month: { amount: 149, currency: 'usd' }, year: { amount: 1428, currency: 'usd' } },
};

const SELLING: Membership['billing'] = {
  configured: true,
  prices: { pro: { month: true, year: true }, elite: { month: true, year: false } },
  amounts: LIST_AMOUNTS,
  portal: false,
};

// Pages render inside the authenticated shell, where the member is always known.
const upgradePage = (
  <RequireAuth>
    <UpgradePage />
  </RequireAuth>
);
const billingPage = (
  <RequireAuth>
    <BillingSettingsPage />
  </RequireAuth>
);

const planCard = (name: string): HTMLElement => screen.getByRole('article', { name });

describe('/upgrade', () => {
  it('shows every plan from PLANS and says plainly that nothing can be bought when payments are off', async () => {
    const fetchMock = mockApi({
      'GET /api/auth/me': ok(makeUser()),
      'GET /api/billing/membership': ok(makeMembership()),
    });
    renderApp(upgradePage, { path: '/upgrade' });

    expect(await screen.findByRole('heading', { level: 1, name: 'Choose your plan' })).toBeInTheDocument();
    for (const plan of PLANS) {
      const card = await screen.findByRole('article', { name: plan.name });
      for (const feature of plan.features) expect(within(card).getByText(feature)).toBeInTheDocument();
    }
    expect(within(planCard('Explorer')).getByText('Current plan')).toBeInTheDocument();
    expect(within(planCard('Pro')).getByText('$49')).toBeInTheDocument();
    expect(within(planCard('Elite')).getByText('$149')).toBeInTheDocument();

    const notice = screen.getByText('Plans cannot be bought here yet').closest<HTMLElement>('[role="status"]');
    expect(within(notice ?? document.body).getByText(/nothing on this page will charge you/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: BRAND.supportEmail })).toHaveAttribute('href', `mailto:${BRAND.supportEmail}`);
    expect(screen.getByRole('link', { name: 'Redeem a code' })).toHaveAttribute('href', '/settings/billing');
    // Server set-up instructions are for admins only.
    expect(screen.queryByText(/STRIPE_SECRET_KEY/)).not.toBeInTheDocument();

    for (const name of ['Pro', 'Elite']) {
      expect(within(planCard(name)).getByRole('button', { name: 'Not available to buy yet' })).toBeDisabled();
    }
    // A buyer is never told the prices are provisional; they are told, truthfully, that nothing here charges them.
    expect(screen.queryByText(/placeholder/i)).not.toBeInTheDocument();
    expect(screen.getByText('Nothing on this page can charge you.')).toBeInTheDocument();
    expect(screen.queryByText('Only admins see this note')).not.toBeInTheDocument();
    expect(requestsTo(fetchMock, 'POST /api/billing/checkout')).toHaveLength(0);
  });

  it('shows the amounts the payment provider charges, and says where they come from', async () => {
    mockApi({
      'GET /api/auth/me': ok(makeUser()),
      // The operator sells Pro at 59 a month and 590 a year in Stripe; Elite monthly could not be read just now.
      'GET /api/billing/membership': ok(
        makeMembership({
          billing: {
            ...SELLING,
            amounts: {
              pro: { month: { amount: 59, currency: 'usd' }, year: { amount: 590, currency: 'usd' } },
              elite: { month: null, year: { amount: 1428, currency: 'usd' } },
            },
          },
        }),
      ),
    });
    const user = userEvent.setup();
    renderApp(upgradePage, { path: '/upgrade' });

    const pro = await screen.findByRole('article', { name: 'Pro' });
    expect(within(pro).getByText('$59')).toBeInTheDocument();
    expect(within(pro).getByText('Or $590 a year with yearly billing.')).toBeInTheDocument();
    expect(within(pro).queryByText('$49')).not.toBeInTheDocument();
    // No figure is better than a guess: the card says the amount is on the checkout page.
    expect(within(planCard('Elite')).getByText('Price shown at checkout')).toBeInTheDocument();
    expect(within(planCard('Elite')).queryByText('$149')).not.toBeInTheDocument();
    expect(within(planCard('Elite')).getByRole('button', { name: 'Upgrade to Elite' })).toBeEnabled();

    expect(screen.getByText('The price here is the price at checkout.')).toBeInTheDocument();
    expect(screen.queryByText(/placeholder/i)).not.toBeInTheDocument();
    // The saving is worked out from the amounts on the cards: 590 against twelve times 59.
    expect(screen.getByText('Yearly billing saves up to 17%.')).toBeInTheDocument();

    await user.click(screen.getByRole('radio', { name: 'Yearly' }));
    expect(within(planCard('Pro')).getByText('$590')).toBeInTheDocument();
    expect(within(planCard('Pro')).getByText(/Works out to \$49\.17 a month/)).toBeInTheDocument();
  });

  it('tells an admin how to switch payments on', async () => {
    mockApi({
      'GET /api/auth/me': ok(makeUser({ role: 'admin', tier: 'elite' })),
      'GET /api/billing/membership': ok(makeMembership({ tier: 'elite', source: 'included' })),
    });
    renderApp(upgradePage, { path: '/upgrade' });
    expect(await screen.findByText(/STRIPE_SECRET_KEY/)).toBeInTheDocument();
    expect(within(planCard('Elite')).getByRole('button', { name: 'Your current plan' })).toBeDisabled();
    // Where the amounts come from is the operator's business: only an admin is told, with a way to check them.
    const note = screen.getByText('Only admins see this note').closest<HTMLElement>('[role="status"]');
    expect(within(note ?? document.body).getByText(/list prices built into the app; set your own before launch/)).toBeInTheDocument();
    expect(within(note ?? document.body).getByRole('link', { name: 'Admin, Settings' })).toHaveAttribute('href', '/admin/settings');
  });

  it('reads the support address from the site settings', async () => {
    mockApi({
      'GET /api/auth/me': ok(makeUser()),
      'GET /api/config': ok(makeConfig({ supportEmail: 'help@guild.test' })),
      'GET /api/billing/membership': ok(makeMembership()),
    });
    renderApp(upgradePage, { path: '/upgrade' });
    expect(await screen.findByRole('link', { name: 'help@guild.test' })).toHaveAttribute('href', 'mailto:help@guild.test');
    expect(screen.queryByRole('link', { name: BRAND.supportEmail })).not.toBeInTheDocument();
  });

  it('starts a checkout for the chosen plan and billing period, and leaves for the payment page', async () => {
    const fetchMock = mockApi({
      'GET /api/auth/me': ok(makeUser()),
      'GET /api/billing/membership': ok(makeMembership({ billing: SELLING })),
      'POST /api/billing/checkout': ok({ url: 'https://checkout.stripe.com/c/pay/cs_test_1' }),
    });
    const user = userEvent.setup();
    renderApp(upgradePage, { path: '/upgrade?plan=pro' });

    await screen.findByRole('article', { name: 'Pro' });
    expect(screen.queryByText('Plans cannot be bought here yet')).not.toBeInTheDocument();

    await user.click(screen.getByRole('radio', { name: 'Yearly' }));
    expect(within(planCard('Pro')).getByText('$468')).toBeInTheDocument();
    expect(within(planCard('Pro')).getByText(/Works out to \$39 a month/)).toBeInTheDocument();
    // Elite has no yearly price on this server.
    expect(within(planCard('Elite')).getByRole('button', { name: 'Not available to buy yet' })).toBeDisabled();
    expect(within(planCard('Elite')).getByText(/can be bought with monthly billing/)).toBeInTheDocument();

    await user.click(within(planCard('Pro')).getByRole('button', { name: 'Upgrade to Pro' }));
    await waitFor(() => expect(leaveTo).toHaveBeenCalledWith('https://checkout.stripe.com/c/pay/cs_test_1'));
    expect(requestsTo(fetchMock, 'POST /api/billing/checkout')[0]?.body).toEqual({ tier: 'pro', interval: 'year' });
  });

  it('reports a checkout that could not start and stays on the page', async () => {
    mockApi({
      'GET /api/auth/me': ok(makeUser()),
      'GET /api/billing/membership': ok(makeMembership({ billing: SELLING })),
      'POST /api/billing/checkout': fail(503, 'billing_not_configured', 'Card payments are not set up on this server yet. Nothing was charged.'),
    });
    const user = userEvent.setup();
    renderApp(upgradePage, { path: '/upgrade?checkout=cancelled' });

    expect(await screen.findByText('Checkout was cancelled')).toBeInTheDocument();
    await user.click(within(await screen.findByRole('article', { name: 'Elite' })).getByRole('button', { name: 'Upgrade to Elite' }));
    expect(await screen.findByText('Checkout did not start')).toBeInTheDocument();
    expect(screen.getByText('Card payments are not set up on this server yet. Nothing was charged.')).toBeInTheDocument();
    expect(leaveTo).not.toHaveBeenCalled();
  });

  it('sends a subscriber to the billing portal instead of a second checkout', async () => {
    const fetchMock = mockApi({
      'GET /api/auth/me': ok(makeUser({ tier: 'pro' })),
      'GET /api/billing/membership': ok(
        makeMembership({
          tier: 'pro',
          source: 'subscription',
          renewsAt: '2030-05-01T00:00:00.000Z',
          subscription: {
            id: 's1',
            tier: 'pro',
            interval: 'month',
            status: 'active',
            currentPeriodEnd: '2030-05-01T00:00:00.000Z',
            cancelAtPeriodEnd: false,
            paymentFailed: false,
            startedAt: '2030-04-01T00:00:00.000Z',
          },
          billing: { ...SELLING, portal: true },
        }),
      ),
      'POST /api/billing/portal': ok({ url: 'https://billing.stripe.com/p/session/1' }),
    });
    const user = userEvent.setup();
    renderApp(upgradePage, { path: '/upgrade' });

    const elite = await screen.findByRole('article', { name: 'Elite' });
    expect(within(elite).queryByRole('button', { name: /Upgrade/ })).not.toBeInTheDocument();
    await user.click(within(elite).getByRole('button', { name: 'Switch in the billing portal' }));
    await waitFor(() => expect(leaveTo).toHaveBeenCalledWith('https://billing.stripe.com/p/session/1'));
    expect(requestsTo(fetchMock, 'POST /api/billing/checkout')).toHaveLength(0);
  });

  it('offers a retry when the plan cannot be loaded', async () => {
    mockApi({
      'GET /api/auth/me': ok(makeUser()),
      'GET /api/billing/membership': fail(403, 'forbidden', 'Not allowed'),
    });
    renderApp(upgradePage, { path: '/upgrade' });
    expect(await screen.findByRole('button', { name: /try again/i })).toBeInTheDocument();
  });
});

describe('/settings/billing', () => {
  it('shows the plan, when it ends, and redeems a code', async () => {
    let membership = makeMembership();
    const fetchMock = mockApi({
      'GET /api/auth/me': () => ok(makeUser({ tier: membership.tier, aiCredits: membership.tier === 'pro' ? 600 : 25 })),
      'GET /api/billing/membership': () => ok(membership),
      'POST /api/billing/redeem': ({ body }) => {
        if ((body as { code: string }).code !== 'PRO-30') {
          return fail(400, 'bad_request', 'code: That code is not valid. Check it for typos and try again.', [
            { path: ['code'], message: 'That code is not valid. Check it for typos and try again.', code: 'custom' },
          ]);
        }
        membership = makeMembership({
          tier: 'pro',
          source: 'code',
          endsAt: '2030-06-15T12:00:00.000Z',
          tierAfterEnd: 'free',
          grants: [{ id: 'g1', tier: 'pro', source: 'code', endsAt: '2030-06-15T12:00:00.000Z', createdAt: '2030-05-16T12:00:00.000Z' }],
        });
        return ok({ membership, granted: { tier: 'pro', endsAt: '2030-06-15T12:00:00.000Z' } });
      },
    });
    const user = userEvent.setup();
    renderApp(billingPage, { path: '/settings/billing' });

    expect(await screen.findByText(/You are on the free plan/)).toBeInTheDocument();
    expect(screen.queryByRole('heading', { level: 1 })).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'See plans' })).toHaveAttribute('href', '/upgrade');
    expect(screen.queryByRole('button', { name: 'Manage billing' })).not.toBeInTheDocument();
    expect(screen.getByText('Card payments are not switched on here')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Redeem code' }));
    expect(await screen.findByText('Enter your code')).toBeInTheDocument();
    expect(requestsTo(fetchMock, 'POST /api/billing/redeem')).toHaveLength(0);

    const field = screen.getByLabelText('Code');
    await user.type(field, 'typo');
    await user.click(screen.getByRole('button', { name: 'Redeem code' }));
    expect(await screen.findByText('That code is not valid. Check it for typos and try again.')).toBeInTheDocument();
    expect(field).toHaveAttribute('aria-invalid', 'true');

    await user.clear(field);
    await user.type(field, 'pro-30');
    await user.click(screen.getByRole('button', { name: 'Redeem code' }));
    expect(await screen.findByText('Pro unlocked')).toBeInTheDocument();
    expect(await screen.findByText(/You unlocked Pro with a code/)).toBeInTheDocument();
    expect(screen.getByText('Ends on')).toBeInTheDocument();
    expect(screen.getByText('Then you are on')).toBeInTheDocument();
    expect(field).toHaveValue('');
    expect(requestsTo(fetchMock, 'POST /api/billing/redeem').map((request) => request.body)).toEqual([{ code: 'TYPO' }, { code: 'PRO-30' }]);
  });

  it('shows a subscription with its renewal date, a payment problem, and opens the portal', async () => {
    mockApi({
      'GET /api/auth/me': ok(makeUser({ tier: 'elite', aiCredits: 1200 })),
      'GET /api/billing/membership': ok(
        makeMembership({
          tier: 'elite',
          source: 'subscription',
          renewsAt: '2030-05-01T00:00:00.000Z',
          paymentIssue: true,
          subscription: {
            id: 's1',
            tier: 'elite',
            interval: 'year',
            status: 'past_due',
            currentPeriodEnd: '2030-05-01T00:00:00.000Z',
            cancelAtPeriodEnd: false,
            paymentFailed: true,
            startedAt: '2029-05-01T00:00:00.000Z',
          },
          billing: { ...SELLING, portal: true },
        }),
      ),
      'POST /api/billing/portal': ok({ url: 'https://billing.stripe.com/p/session/2' }),
    });
    const user = userEvent.setup();
    renderApp(billingPage, { path: '/settings/billing' });

    expect(await screen.findByText(/Elite, billed yearly\. It renews on/)).toBeInTheDocument();
    expect(screen.getByText('Your last payment did not go through')).toBeInTheDocument();
    expect(screen.getByText('Payment overdue')).toBeInTheDocument();
    expect(screen.getByText('Yearly')).toBeInTheDocument();
    expect(screen.getByText(/1,200 left · Elite includes 3,000 a month/)).toBeInTheDocument();
    expect(screen.queryByText('Card payments are not switched on here')).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Manage billing' }));
    await waitFor(() => expect(leaveTo).toHaveBeenCalledWith('https://billing.stripe.com/p/session/2'));
  });

  it('confirms a checkout the member just returned from, once', async () => {
    const paid = makeMembership({ tier: 'pro', source: 'subscription', renewsAt: '2030-05-01T00:00:00.000Z', billing: { ...SELLING, portal: true } });
    const fetchMock = mockApi({
      'GET /api/auth/me': ok(makeUser({ tier: 'pro' })),
      'GET /api/billing/membership': ok(paid),
      'POST /api/billing/checkout/confirm': ok(paid),
    });
    const { router } = renderApp(billingPage, { path: '/settings/billing?checkout=success&session_id=cs_test_42' });

    expect(await screen.findByText('You are on Pro')).toBeInTheDocument();
    expect(requestsTo(fetchMock, 'POST /api/billing/checkout/confirm').map((request) => request.body)).toEqual([{ sessionId: 'cs_test_42' }]);
    await waitFor(() => expect(router.state.location.search).toBe(''));
  });
});
