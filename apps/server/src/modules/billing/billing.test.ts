import { createHmac } from 'node:crypto';
import { type AuthResult, type DomainEvents, type Page, type PublicConfig, PLANS } from '@guild/shared';
import type { AdminMembership, BillingRedirect, CodeRedemption, InviteCode, Membership, PriceReport, RedeemResult, WebhookAck } from '@guild/shared/billing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { type TestApp, type TestAppOptions, type TestMember, TEST_PASSWORD, createTestApp } from '../../testing.ts';
import billing from './index.ts';
import { encodeForm, verifyStripeSignature } from './stripe.ts';

const WEBHOOK_SECRET = 'whsec_test_secret';
const STRIPE: NonNullable<TestAppOptions['stripe']> = {
  secretKey: 'sk_test_123',
  webhookSecret: WEBHOOK_SECRET,
  prices: { proMonthly: 'price_pro_month', proYearly: 'price_pro_year', eliteMonthly: 'price_elite_month' },
};
const DAY = 24 * 60 * 60;
const nowSeconds = (): number => Math.floor(Date.now() / 1000);

let t: TestApp;
beforeEach(() => {
  // No test may reach a real third party: a request nobody stubbed fails loudly instead of leaving the machine.
  vi.stubGlobal('fetch', async (input: string | URL | Request) => {
    throw new Error(`Unexpected outbound request to ${typeof input === 'string' || input instanceof URL ? String(input) : input.url}`);
  });
});
afterEach(async () => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  await t.close();
});

// --- a stand-in for api.stripe.com ---------------------------------------------------------------------------

interface StripeCall {
  method: string;
  path: string;
  authorization: string | null;
  form: URLSearchParams;
}

type StripeRoute = (call: StripeCall) => { status?: number; body: unknown };

const price = (id: string, unitAmount: number, interval: 'month' | 'year', overrides: Record<string, unknown> = {}) => ({
  id,
  object: 'price',
  active: true,
  currency: 'usd',
  unit_amount: unitAmount,
  recurring: { interval, interval_count: 1 },
  ...overrides,
});

/** The Stripe prices behind STRIPE, charging exactly the list prices in PLANS. */
const LIST_PRICES: Record<string, ReturnType<typeof price>> = {
  price_pro_month: price('price_pro_month', 4900, 'month'),
  price_pro_year: price('price_pro_year', 46800, 'year'),
  price_elite_month: price('price_elite_month', 14900, 'month'),
};

/**
 * `calls` lists what the server asked Stripe, except the price lookups this stand-in answers by itself (the
 * server reads each configured price once, whenever it first needs the amounts); those are in `priceLookups`.
 */
function mockStripe(routes: Record<string, StripeRoute>) {
  const calls: StripeCall[] = [];
  const priceLookups: string[] = [];
  const handler = vi.fn(async (input: string | URL | Request, init: RequestInit = {}): Promise<Response> => {
    const url = new URL(typeof input === 'string' || input instanceof URL ? String(input) : input.url);
    if (url.origin !== 'https://api.stripe.com') throw new Error(`Unexpected outbound request to ${url.origin}`);
    const call: StripeCall = {
      method: (init.method ?? 'GET').toUpperCase(),
      path: url.pathname.replace(/^\/v1/, ''),
      authorization: new Headers(init.headers).get('authorization'),
      form: new URLSearchParams(typeof init.body === 'string' ? init.body : ''),
    };
    const route = routes[`${call.method} ${call.path}`];
    const listed = call.method === 'GET' && !route ? LIST_PRICES[call.path.replace(/^\/prices\//, '')] : undefined;
    if (listed) {
      priceLookups.push(listed.id);
      return Response.json(listed);
    }
    calls.push(call);
    if (!route) {
      return Response.json({ error: { type: 'invalid_request_error', code: 'resource_missing', message: `No such object: ${call.path}` } }, { status: 404 });
    }
    const { status = 200, body } = route(call);
    return Response.json(body, { status });
  });
  vi.stubGlobal('fetch', handler);
  return { calls, priceLookups, handler };
}

function subscription(overrides: Record<string, unknown> = {}) {
  return {
    id: 'sub_1',
    object: 'subscription',
    customer: 'cus_1',
    status: 'active',
    cancel_at_period_end: false,
    cancel_at: null,
    ended_at: null,
    current_period_end: nowSeconds() + 30 * DAY,
    start_date: nowSeconds(),
    metadata: {},
    items: { data: [{ price: { id: 'price_pro_month' } }] },
    ...overrides,
  };
}

let eventCounter = 0;
function stripeEvent(type: string, object: unknown, overrides: { id?: string; created?: number } = {}) {
  eventCounter += 1;
  return { id: overrides.id ?? `evt_${eventCounter}`, object: 'event', type, created: overrides.created ?? nowSeconds(), data: { object } };
}

function signature(body: string, secret: string = WEBHOOK_SECRET, timestamp: number = nowSeconds()): string {
  return `t=${timestamp},v1=${createHmac('sha256', secret).update(`${timestamp}.${body}`).digest('hex')}`;
}

function deliver(event: unknown, header?: string) {
  const body = JSON.stringify(event);
  return t.anon.request<WebhookAck>('POST', '/api/billing/webhook', { body, headers: { 'Stripe-Signature': header ?? signature(body) } });
}

function tierEvents(): DomainEvents['tier.changed'][] {
  const seen: DomainEvents['tier.changed'][] = [];
  t.ctx.bus.on('tier.changed', (payload) => void seen.push(payload));
  return seen;
}

/** A member who subscribed to Pro through a completed checkout. */
async function subscribe(member: TestMember, overrides: Record<string, unknown> = {}) {
  const res = await deliver(stripeEvent('customer.subscription.created', subscription({ metadata: { userId: member.id, tier: 'pro', interval: 'month' }, ...overrides })));
  expect(res.status).toBe(200);
}

const membershipOf = async (member: TestMember): Promise<Membership> => (await member.get<Membership>('/api/billing/membership')).data;

// --- tests ---------------------------------------------------------------------------------------------------

describe('when Stripe is not configured', () => {
  it('answers billing_not_configured on every payment endpoint and never pretends a payment happened', async () => {
    t = createTestApp({ modules: [billing] });
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    const ada = await t.signUp();

    expect((await t.anon.get<PublicConfig>('/api/config')).data.features.billing).toBe(false);

    const attempts = [
      await ada.post('/api/billing/checkout', { tier: 'pro', interval: 'month' }),
      await ada.post('/api/billing/checkout/confirm', { sessionId: 'cs_test_12345678' }),
      await ada.post('/api/billing/portal'),
      await t.anon.request('POST', '/api/billing/webhook', { body: '{}', headers: { 'Stripe-Signature': signature('{}') } }),
    ];
    for (const res of attempts) {
      expect(res.status).toBe(503);
      expect(res.error?.code).toBe('billing_not_configured');
    }
    expect(fetchMock).not.toHaveBeenCalled();

    const membership = await membershipOf(ada);
    expect(membership).toMatchObject({ tier: 'free', source: 'free', subscription: null, renewsAt: null, endsAt: null, paymentIssue: false });
    expect(membership.billing).toEqual({
      configured: false,
      prices: { pro: { month: false, year: false }, elite: { month: false, year: false } },
      // Nothing can be bought, so the cards show the list prices from PLANS.
      amounts: {
        pro: { month: { amount: 49, currency: 'usd' }, year: { amount: 468, currency: 'usd' } },
        elite: { month: { amount: 149, currency: 'usd' }, year: { amount: 1428, currency: 'usd' } },
      },
      portal: false,
    });
    expect(ada.fresh().tier).toBe('free');
  });

  it('is not configured by a secret key alone: there has to be a price to sell', async () => {
    t = createTestApp({ modules: [billing], stripe: { secretKey: 'sk_test_123' } });
    const ada = await t.signUp();
    expect(t.ctx.features.get('billing')).toBe(false);
    expect((await ada.post('/api/billing/checkout', { tier: 'pro' })).error?.code).toBe('billing_not_configured');
  });
});

describe('checkout and the customer portal', () => {
  it('creates a Stripe Checkout session for the chosen plan with plain form-encoded REST calls', async () => {
    t = createTestApp({ modules: [billing], stripe: STRIPE, publicUrl: 'https://guild.example.com' });
    const stripe = mockStripe({
      'POST /checkout/sessions': () => ({ body: { id: 'cs_test_1', url: 'https://checkout.stripe.com/c/pay/cs_test_1' } }),
    });
    const ada = await t.signUp({ email: 'ada@example.com' });

    expect((await t.anon.get<PublicConfig>('/api/config')).data.features.billing).toBe(true);
    const res = await ada.post<BillingRedirect>('/api/billing/checkout', { tier: 'pro', interval: 'year' });
    expect(res.data).toEqual({ url: 'https://checkout.stripe.com/c/pay/cs_test_1' });

    expect(stripe.calls).toHaveLength(1);
    const call = stripe.calls[0] as StripeCall;
    expect(call.authorization).toBe('Bearer sk_test_123');
    expect(Object.fromEntries(call.form)).toEqual({
      mode: 'subscription',
      'line_items[0][price]': 'price_pro_year',
      'line_items[0][quantity]': '1',
      success_url: 'https://guild.example.com/settings/billing?checkout=success&session_id={CHECKOUT_SESSION_ID}',
      cancel_url: 'https://guild.example.com/upgrade?checkout=cancelled&plan=pro',
      client_reference_id: ada.id,
      customer_email: 'ada@example.com',
      allow_promotion_codes: 'true',
      'metadata[userId]': ada.id,
      'metadata[tier]': 'pro',
      'metadata[interval]': 'year',
      'subscription_data[metadata][userId]': ada.id,
      'subscription_data[metadata][tier]': 'pro',
      'subscription_data[metadata][interval]': 'year',
    });
    // Starting a checkout is not a payment: the plan only changes when Stripe confirms it.
    expect(ada.fresh().tier).toBe('free');
  });

  it('validates the plan, needs a signed-in member and refuses plans without a price', async () => {
    t = createTestApp({ modules: [billing], stripe: STRIPE });
    const stripe = mockStripe({});
    const ada = await t.signUp();

    expect((await t.anon.post('/api/billing/checkout', { tier: 'pro' })).status).toBe(401);
    expect((await t.anon.post('/api/billing/portal')).status).toBe(401);
    expect((await t.anon.get('/api/billing/membership')).status).toBe(401);
    expect((await t.anon.post('/api/billing/redeem', { code: 'X' })).status).toBe(401);

    const invalid = await ada.post('/api/billing/checkout', { tier: 'free' });
    expect(invalid.status).toBe(400);
    expect(invalid.error?.details).toMatchObject([{ path: ['tier'] }]);

    const unpriced = await ada.post('/api/billing/checkout', { tier: 'elite', interval: 'year' });
    expect(unpriced.status).toBe(503);
    expect(unpriced.error?.code).toBe('billing_not_configured');
    expect(stripe.calls).toHaveLength(0);

    const membership = await membershipOf(ada);
    expect(membership.billing.prices).toEqual({ pro: { month: true, year: true }, elite: { month: true, year: false } });
  });

  it('reports a provider failure without leaking details, and refuses a second subscription', async () => {
    t = createTestApp({ modules: [billing], stripe: STRIPE });
    mockStripe({
      'POST /checkout/sessions': () => ({ status: 401, body: { error: { type: 'invalid_request_error', message: 'Invalid API Key provided: sk_test_***123' } } }),
    });
    const ada = await t.signUp();
    const failed = await ada.post('/api/billing/checkout', { tier: 'pro' });
    expect(failed.status).toBe(500);
    expect(failed.error?.code).toBe('internal');
    expect(failed.text).not.toContain('sk_test');
    expect(failed.error?.message).toMatch(/Nothing was charged/);

    await subscribe(ada);
    const again = await ada.post('/api/billing/checkout', { tier: 'elite' });
    expect(again.status).toBe(409);
    expect(again.error?.message).toMatch(/already have a subscription/);
  });

  it('opens the customer portal only for a member with a billing account', async () => {
    t = createTestApp({ modules: [billing], stripe: STRIPE });
    const stripe = mockStripe({
      'POST /billing_portal/sessions': () => ({ body: { id: 'bps_1', url: 'https://billing.stripe.com/p/session/bps_1' } }),
    });
    const ada = await t.signUp();
    const grace = await t.signUp();

    const none = await ada.post('/api/billing/portal');
    expect(none.status).toBe(409);
    expect(stripe.calls).toHaveLength(0);

    await subscribe(ada, { customer: 'cus_ada' });
    expect((await membershipOf(ada)).billing.portal).toBe(true);
    expect((await ada.post<BillingRedirect>('/api/billing/portal')).data.url).toBe('https://billing.stripe.com/p/session/bps_1');
    expect(Object.fromEntries((stripe.calls[0] as StripeCall).form)).toEqual({ customer: 'cus_ada', return_url: 'http://localhost/settings/billing' });

    // Another member cannot reach Ada's billing account.
    expect((await grace.post('/api/billing/portal')).status).toBe(409);
  });

  it('confirms a finished checkout for its owner and hides other members sessions', async () => {
    t = createTestApp({ modules: [billing], stripe: STRIPE });
    const ada = await t.signUp({ aiCredits: 5 });
    const grace = await t.signUp();
    mockStripe({
      'GET /checkout/sessions/cs_test_ada12345': () => ({
        body: { id: 'cs_test_ada12345', mode: 'subscription', status: 'complete', client_reference_id: ada.id, customer: 'cus_ada', subscription: 'sub_ada' },
      }),
      'GET /subscriptions/sub_ada': () => ({ body: subscription({ id: 'sub_ada', customer: 'cus_ada', items: { data: [{ price: { id: 'price_elite_month' } }] } }) }),
    });

    const stranger = await grace.post('/api/billing/checkout/confirm', { sessionId: 'cs_test_ada12345' });
    expect(stranger.status).toBe(404);
    expect(grace.fresh().tier).toBe('free');
    expect((await ada.post('/api/billing/checkout/confirm', { sessionId: 'cs_test_unknown1' })).status).toBe(404);

    const confirmed = await ada.post<Membership>('/api/billing/checkout/confirm', { sessionId: 'cs_test_ada12345' });
    expect(confirmed.data).toMatchObject({ tier: 'elite', source: 'subscription', subscription: { tier: 'elite', interval: 'month', status: 'active' } });
    // Billing moves the plan and leaves the AI credits to the AI module (it hears `tier.changed`).
    expect(ada.fresh()).toMatchObject({ tier: 'elite', aiCredits: 5 });
  });
});

describe('webhook signature', () => {
  it('accepts only a fresh signature made with the endpoint secret over the raw body', async () => {
    t = createTestApp({ modules: [billing], stripe: STRIPE });
    mockStripe({});
    const event = stripeEvent('customer.created', { id: 'cus_1' });
    const body = JSON.stringify(event);
    const post = (headers: Record<string, string>, sent: string = body) => t.anon.request<WebhookAck>('POST', '/api/billing/webhook', { body: sent, headers });

    expect((await post({})).status).toBe(400);
    expect((await post({ 'Stripe-Signature': 'nonsense' })).status).toBe(400);
    expect((await post({ 'Stripe-Signature': signature(body, 'whsec_someone_else') })).status).toBe(400);
    expect((await post({ 'Stripe-Signature': signature(body, WEBHOOK_SECRET, nowSeconds() - 3600) })).status).toBe(400);
    // The same signature over different bytes (even only whitespace) does not verify.
    expect((await post({ 'Stripe-Signature': signature(body) }, `${body} `)).status).toBe(400);
    expect(t.ctx.db.get<{ n: number }>('SELECT COUNT(*) AS n FROM billing_events')?.n).toBe(0);

    const accepted = await post({ 'Stripe-Signature': signature(body) });
    expect(accepted.status).toBe(200);
    expect(accepted.data).toEqual({ received: true, duplicate: false });
    // During a secret rotation Stripe sends several v1 signatures: one good one is enough.
    const rotated = JSON.stringify(stripeEvent('customer.created', { id: 'cus_2' }));
    const header = `${signature(rotated, 'whsec_old')},v1=${signature(rotated).split('v1=')[1]}`;
    expect((await post({ 'Stripe-Signature': header }, rotated)).status).toBe(200);
  });

  it('verifies in constant time over the candidates and reports why a signature failed', () => {
    t = createTestApp({ modules: [] });
    const body = '{"id":"evt_1"}';
    const now = 1_800_000_000_000;
    const at = Math.floor(now / 1000);
    const good = `t=${at},v1=${createHmac('sha256', 'whsec').update(`${at}.${body}`).digest('hex')}`;

    expect(verifyStripeSignature(body, good, 'whsec', now)).toEqual({ valid: true });
    expect(verifyStripeSignature(body, good, 'whsec', now + 299_000)).toEqual({ valid: true });
    expect(verifyStripeSignature(body, good, 'whsec', now + 301_000)).toEqual({ valid: false, reason: 'stale' });
    expect(verifyStripeSignature(body, good, 'whsec', now - 301_000)).toEqual({ valid: false, reason: 'stale' });
    expect(verifyStripeSignature(body, undefined, 'whsec', now)).toEqual({ valid: false, reason: 'missing' });
    expect(verifyStripeSignature(body, `t=${at}`, 'whsec', now)).toEqual({ valid: false, reason: 'malformed' });
    expect(verifyStripeSignature(body, `t=${at},v1=abc`, 'whsec', now)).toEqual({ valid: false, reason: 'mismatch' });
    expect(verifyStripeSignature(`${body}x`, good, 'whsec', now)).toEqual({ valid: false, reason: 'mismatch' });
    expect(verifyStripeSignature(body, good, 'other', now)).toEqual({ valid: false, reason: 'mismatch' });
    expect(encodeForm({ a: 1, b: { c: [true, 'x y'] }, skipped: null })).toBe('a=1&b%5Bc%5D%5B0%5D=true&b%5Bc%5D%5B1%5D=x+y');
  });
});

describe('subscription lifecycle', () => {
  it('upgrades on checkout completion, exactly once, through ctx.users with a tier.changed event', async () => {
    t = createTestApp({ modules: [billing], stripe: STRIPE });
    const ada = await t.signUp({ aiCredits: 10 });
    const stripe = mockStripe({
      'GET /subscriptions/sub_ada': () => ({ body: subscription({ id: 'sub_ada', customer: 'cus_ada' }) }),
    });
    const changes = tierEvents();
    const inbox = await ada.listen();

    const completed = stripeEvent('checkout.session.completed', {
      id: 'cs_test_1',
      mode: 'subscription',
      status: 'complete',
      client_reference_id: ada.id,
      customer: 'cus_ada',
      subscription: 'sub_ada',
    });
    const first = await deliver(completed);
    expect(first.data).toEqual({ received: true, duplicate: false });
    expect(ada.fresh()).toMatchObject({ tier: 'pro', aiCredits: 10 });
    expect(changes).toEqual([{ userId: ada.id, from: 'free', to: 'pro', source: 'billing' }]);
    expect((await inbox.next('billing.updated')).type).toBe('billing.updated');

    // Stripe retries deliveries: the same event id is acknowledged and skipped.
    const second = await deliver(completed);
    expect(second.data).toEqual({ received: true, duplicate: true });
    expect(stripe.calls).toHaveLength(1);
    expect(changes).toHaveLength(1);
    expect(t.ctx.db.get<{ n: number }>('SELECT COUNT(*) AS n FROM billing_subscriptions')?.n).toBe(1);

    const membership = await membershipOf(ada);
    expect(membership).toMatchObject({
      tier: 'pro',
      source: 'subscription',
      endsAt: null,
      tierAfterEnd: null,
      paymentIssue: false,
      subscription: { tier: 'pro', interval: 'month', status: 'active', cancelAtPeriodEnd: false, paymentFailed: false },
    });
    expect(membership.renewsAt).toBe(membership.subscription?.currentPeriodEnd);
    expect(Date.parse(membership.renewsAt ?? '')).toBeGreaterThan(Date.now());
    expect(t.ctx.stats.collect().billing).toMatchObject({ activeSubscriptions: 1, paymentIssues: 0 });
  });

  it('retries later when the provider cannot be reached while handling an event', async () => {
    t = createTestApp({ modules: [billing], stripe: STRIPE });
    const ada = await t.signUp();
    let down = true;
    mockStripe({
      'GET /subscriptions/sub_ada': () => (down ? { status: 503, body: { error: { message: 'Service unavailable' } } } : { body: subscription({ id: 'sub_ada' }) }),
    });
    const completed = stripeEvent('checkout.session.completed', {
      id: 'cs_test_1',
      mode: 'subscription',
      status: 'complete',
      client_reference_id: ada.id,
      customer: 'cus_1',
      subscription: 'sub_ada',
    });

    expect((await deliver(completed)).status).toBe(500);
    expect(ada.fresh().tier).toBe('free');
    down = false;
    expect((await deliver(completed)).data).toEqual({ received: true, duplicate: false });
    expect(ada.fresh().tier).toBe('pro');
  });

  it('follows plan changes, cancellation at period end and the final cancellation', async () => {
    t = createTestApp({ modules: [billing], stripe: STRIPE });
    mockStripe({});
    const ada = await t.signUp();
    const changes = tierEvents();
    const periodEnd = nowSeconds() + 20 * DAY;
    await subscribe(ada, { current_period_end: periodEnd });
    expect(ada.fresh().tier).toBe('pro');

    // Switched to Elite in the portal: newer API versions report the period on the item.
    await deliver(
      stripeEvent('customer.subscription.updated', subscription({ current_period_end: undefined, items: { data: [{ current_period_end: periodEnd, price: { id: 'price_elite_month' } }] } })),
    );
    expect(ada.fresh().tier).toBe('elite');

    await deliver(stripeEvent('customer.subscription.updated', subscription({ cancel_at_period_end: true, current_period_end: periodEnd, items: { data: [{ price: { id: 'price_elite_month' } }] } })));
    const cancelling = await membershipOf(ada);
    expect(cancelling).toMatchObject({ tier: 'elite', source: 'subscription', renewsAt: null, tierAfterEnd: 'free', subscription: { cancelAtPeriodEnd: true } });
    expect(cancelling.endsAt).toBe(new Date(periodEnd * 1000).toISOString());
    expect(ada.fresh().tier).toBe('elite');

    await deliver(stripeEvent('customer.subscription.deleted', subscription({ status: 'canceled', ended_at: nowSeconds(), items: { data: [{ price: { id: 'price_elite_month' } }] } })));
    expect(ada.fresh().tier).toBe('free');
    expect(changes.map((change) => `${change.from}>${change.to}:${change.source}`)).toEqual(['free>pro:billing', 'pro>elite:billing', 'elite>free:billing']);

    const ended = await membershipOf(ada);
    expect(ended).toMatchObject({ tier: 'free', source: 'free', renewsAt: null, endsAt: null, subscription: { status: 'canceled' } });
    expect(t.ctx.stats.collect().billing).toMatchObject({ activeSubscriptions: 0 });
  });

  it('ignores an event that is older than what is already stored', async () => {
    t = createTestApp({ modules: [billing], stripe: STRIPE });
    mockStripe({});
    const ada = await t.signUp();
    const at = nowSeconds();
    await deliver(stripeEvent('customer.subscription.deleted', subscription({ status: 'canceled', metadata: { userId: ada.id } }), { created: at }));
    expect(ada.fresh().tier).toBe('free');

    // The "created" event of the same subscription arrives late.
    const late = await deliver(stripeEvent('customer.subscription.created', subscription({ status: 'active', metadata: { userId: ada.id } }), { created: at - 60 }));
    expect(late.status).toBe(200);
    expect(ada.fresh().tier).toBe('free');
    expect((await membershipOf(ada)).subscription?.status).toBe('canceled');
  });

  it('asks the provider when two events of the same second cannot be ordered, instead of letting a stale one win', async () => {
    t = createTestApp({ modules: [billing], stripe: STRIPE });
    const ada = await t.signUp();
    let reachable = true;
    const stripe = mockStripe({
      // What is true at the provider: the first payment went through.
      'GET /subscriptions/sub_1': () => (reachable ? { body: subscription({ status: 'active' }) } : { status: 503, body: { error: { message: 'Service unavailable' } } }),
    });
    const at = nowSeconds();
    const mine = { metadata: { userId: ada.id, tier: 'pro', interval: 'month' } };

    // A checkout produces "created" (still incomplete) and "updated" (active) within the same second,
    // and they arrive in the wrong order.
    await deliver(stripeEvent('customer.subscription.updated', subscription({ status: 'active', ...mine }), { created: at }));
    expect(ada.fresh().tier).toBe('pro');
    const stale = stripeEvent('customer.subscription.created', subscription({ status: 'incomplete', ...mine }), { created: at });

    // While the provider cannot be asked, the stale event is not applied; it is left for the retry.
    reachable = false;
    expect((await deliver(stale)).status).toBe(500);
    expect(ada.fresh().tier).toBe('pro');

    reachable = true;
    expect((await deliver(stale)).data).toEqual({ received: true, duplicate: false });
    expect(ada.fresh().tier).toBe('pro');
    expect(await membershipOf(ada)).toMatchObject({ tier: 'pro', source: 'subscription', subscription: { status: 'active' } });
    expect(stripe.calls.map((call) => `${call.method} ${call.path}`)).toEqual(['GET /subscriptions/sub_1', 'GET /subscriptions/sub_1']);

    // The other way round the answer is the same: the provider's state, not the payload's.
    await deliver(stripeEvent('customer.subscription.deleted', subscription({ status: 'canceled', ...mine }), { created: at }));
    expect(ada.fresh().tier).toBe('pro');
  });

  it('checks again on a subscription that stays at "waiting for the first payment", in case the webhook was lost', async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
    t = createTestApp({ modules: [billing], stripe: STRIPE });
    const stripe = mockStripe({ 'GET /subscriptions/sub_slow': () => ({ body: subscription({ id: 'sub_slow', status: 'active' }) }) });
    const ada = await t.signUp();
    await subscribe(ada, { id: 'sub_slow', status: 'incomplete' });
    expect(ada.fresh().tier).toBe('free');

    // Just stored: not asked about yet.
    vi.advanceTimersByTime(60_000);
    await Promise.resolve();
    expect(stripe.calls).toHaveLength(0);

    t.ctx.db.run('UPDATE billing_subscriptions SET checked_at = ?', new Date(Date.now() - 11 * 60_000).toISOString());
    vi.advanceTimersByTime(60_000);
    await vi.waitFor(() => expect(ada.fresh().tier).toBe('pro'));
    expect(stripe.calls.map((call) => `${call.method} ${call.path}`)).toEqual(['GET /subscriptions/sub_slow']);
  });

  it('keeps the plan through a failed payment, flags it, and clears the flag when the invoice is paid', async () => {
    t = createTestApp({ modules: [billing], stripe: STRIPE });
    mockStripe({});
    const ada = await t.signUp();
    await subscribe(ada, { id: 'sub_ada', customer: 'cus_ada' });
    const inbox = await ada.listen();
    ada.update({ aiCredits: 40 });

    await deliver(stripeEvent('invoice.payment_failed', { id: 'in_1', customer: 'cus_ada', subscription: 'sub_ada', billing_reason: 'subscription_cycle' }));
    expect((await inbox.next('billing.payment_failed')).type).toBe('billing.payment_failed');
    expect(ada.fresh().tier).toBe('pro');
    expect(await membershipOf(ada)).toMatchObject({ tier: 'pro', paymentIssue: true, subscription: { paymentFailed: true } });
    expect(t.ctx.stats.collect().billing).toMatchObject({ paymentIssues: 1 });

    // Newer API versions name the subscription under invoice.parent.
    await deliver(
      stripeEvent('invoice.paid', { id: 'in_2', customer: 'cus_ada', billing_reason: 'subscription_cycle', parent: { subscription_details: { subscription: 'sub_ada' } } }),
    );
    expect(await membershipOf(ada)).toMatchObject({ tier: 'pro', paymentIssue: false });
    // A paid invoice does not touch AI credits: the monthly top-up belongs to the AI module.
    expect(ada.fresh().aiCredits).toBe(40);

    // When the provider gives up, the subscription ends and the member moves to the free plan.
    await deliver(stripeEvent('customer.subscription.updated', subscription({ id: 'sub_ada', customer: 'cus_ada', status: 'unpaid' })));
    expect(ada.fresh().tier).toBe('free');
  });

  it('acknowledges events it does not handle and subscriptions it cannot attribute', async () => {
    t = createTestApp({ modules: [billing], stripe: STRIPE });
    mockStripe({});
    const ada = await t.signUp();
    expect((await deliver(stripeEvent('charge.succeeded', { id: 'ch_1' }))).data.duplicate).toBe(false);
    expect((await deliver(stripeEvent('customer.subscription.created', subscription({ customer: 'cus_unknown' })))).status).toBe(200);
    expect((await deliver(stripeEvent('customer.subscription.created', subscription({ metadata: { userId: ada.id }, items: { data: [{ price: { id: 'price_other' } }] } })))).status).toBe(200);
    expect(ada.fresh().tier).toBe('free');
    expect(t.ctx.db.get<{ n: number }>('SELECT COUNT(*) AS n FROM billing_subscriptions')?.n).toBe(0);
  });

  it('asks the provider about a subscription whose period ended without any word, and ends it if it is gone', async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
    t = createTestApp({ modules: [billing], stripe: STRIPE });
    const stripe = mockStripe({});
    const ada = await t.signUp();
    await subscribe(ada, { id: 'sub_lost', current_period_end: nowSeconds() - 3 * DAY });
    expect(ada.fresh().tier).toBe('pro');
    t.ctx.db.run('UPDATE billing_subscriptions SET checked_at = NULL');

    vi.advanceTimersByTime(60_000);
    await vi.waitFor(() => expect(ada.fresh().tier).toBe('free'));
    expect(stripe.calls.map((call) => `${call.method} ${call.path}`)).toEqual(['GET /subscriptions/sub_lost']);
  });
});

describe('members who can no longer sign in', () => {
  const auditLog = (): DomainEvents['admin.action'][] => {
    const seen: DomainEvents['admin.action'][] = [];
    t.ctx.bus.on('admin.action', (entry) => void seen.push(entry));
    return seen;
  };

  it('stops a suspended member from being charged again, and says so in the audit log', async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
    t = createTestApp({ modules: [billing], stripe: STRIPE });
    const periodEnd = nowSeconds() + 20 * DAY;
    const stripe = mockStripe({
      'POST /subscriptions/sub_ada': () => ({ body: subscription({ id: 'sub_ada', customer: 'cus_ada', cancel_at_period_end: true, current_period_end: periodEnd }) }),
    });
    const ada = await t.signUp({ name: 'Ada Lovelace', handle: 'ada' });
    const grace = await t.signUp();
    await subscribe(ada, { id: 'sub_ada', customer: 'cus_ada', current_period_end: periodEnd });
    await subscribe(grace, { id: 'sub_grace', customer: 'cus_grace', metadata: { userId: grace.id, tier: 'pro', interval: 'month' } });
    const audit = auditLog();

    // Members in good standing are left alone.
    vi.advanceTimersByTime(60_000);
    await Promise.resolve();
    expect(stripe.calls).toHaveLength(0);

    ada.update({ status: 'suspended' });
    vi.advanceTimersByTime(60_000);
    await vi.waitFor(() => expect(audit).toHaveLength(1));

    expect(stripe.calls.map((call) => `${call.method} ${call.path}`)).toEqual(['POST /subscriptions/sub_ada']);
    expect(Object.fromEntries((stripe.calls[0] as StripeCall).form)).toEqual({ cancel_at_period_end: 'true' });
    expect(audit[0]).toMatchObject({ actorId: null, action: 'billing.subscription_renewal_stopped', targetType: 'user', targetId: ada.id });
    expect(audit[0]?.summary).toContain('Ada Lovelace (@ada)');
    // The period they paid for is theirs: the plan stays until it ends, and it is not renewed.
    const row = t.ctx.db.get<{ status: string; cancel_at_period_end: number }>('SELECT status, cancel_at_period_end FROM billing_subscriptions WHERE user_id = ?', ada.id);
    expect(row).toEqual({ status: 'active', cancel_at_period_end: 1 });
    expect(ada.fresh().tier).toBe('pro');

    // Done once: the next sweeps have nothing left to stop.
    vi.advanceTimersByTime(120_000);
    await Promise.resolve();
    expect(stripe.calls).toHaveLength(1);
    expect(audit).toHaveLength(1);
  });

  it('cancels the subscription of a closed account at once', async () => {
    t = createTestApp({ modules: [billing], stripe: STRIPE });
    const stripe = mockStripe({
      'DELETE /subscriptions/sub_ada': () => ({ body: subscription({ id: 'sub_ada', customer: 'cus_ada', status: 'canceled', ended_at: nowSeconds() }) }),
    });
    const ada = await t.signUp();
    await subscribe(ada, { id: 'sub_ada', customer: 'cus_ada' });
    const audit = auditLog();

    t.ctx.users.close(ada.id);
    await t.settled();

    expect(stripe.calls.map((call) => `${call.method} ${call.path}`)).toEqual(['DELETE /subscriptions/sub_ada']);
    expect(audit).toMatchObject([{ actorId: null, action: 'billing.subscription_cancelled', targetType: 'user', targetId: ada.id }]);
    expect(t.ctx.db.get<{ status: string }>('SELECT status FROM billing_subscriptions WHERE user_id = ?', ada.id)?.status).toBe('canceled');
    expect(t.ctx.stats.collect().billing).toMatchObject({ activeSubscriptions: 0 });
  });

  it('tells the team when the provider refuses, and keeps trying without repeating itself', async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval', 'Date'] });
    t = createTestApp({ modules: [billing], stripe: STRIPE });
    let down = true;
    const stripe = mockStripe({
      'POST /subscriptions/sub_ada': () =>
        down ? { status: 500, body: { error: { message: 'Something went wrong' } } } : { body: subscription({ id: 'sub_ada', cancel_at_period_end: true }) },
    });
    const ada = await t.signUp();
    await subscribe(ada, { id: 'sub_ada' });
    const audit = auditLog();
    ada.update({ status: 'suspended' });

    await vi.advanceTimersByTimeAsync(60_000);
    await vi.waitFor(() => expect(audit).toHaveLength(1));
    expect(audit[0]).toMatchObject({ action: 'billing.subscription_stop_failed', targetId: ada.id });
    expect(audit[0]?.summary).toContain('cancel subscription sub_ada in the Stripe dashboard');

    // Not hammered every minute, and not reported twice.
    await vi.advanceTimersByTimeAsync(5 * 60_000);
    expect(stripe.calls).toHaveLength(1);
    expect(audit).toHaveLength(1);

    down = false;
    await vi.advanceTimersByTimeAsync(6 * 60_000);
    await vi.waitFor(() => expect(audit).toHaveLength(2));
    expect(audit[1]).toMatchObject({ action: 'billing.subscription_renewal_stopped' });
    expect(stripe.calls).toHaveLength(2);
  });
});

describe('the price a member is shown is the price they are charged', () => {
  it('shows the amounts Stripe charges, reads each price once, and reports where they differ from the list prices', async () => {
    t = createTestApp({ modules: [billing], stripe: STRIPE });
    const stripe = mockStripe({
      // Pro monthly was put on sale at 59 in Stripe; the pricing pages say 49.
      'GET /prices/price_pro_month': () => ({ body: price('price_pro_month', 5900, 'month') }),
    });
    const admin = await t.signUp({ role: 'admin' });
    const ada = await t.signUp();

    const membership = await membershipOf(ada);
    expect(membership.billing.prices).toEqual({ pro: { month: true, year: true }, elite: { month: true, year: false } });
    expect(membership.billing.amounts).toEqual({
      pro: { month: { amount: 59, currency: 'usd' }, year: { amount: 468, currency: 'usd' } },
      // Elite yearly has no Stripe price: it cannot be bought, so the card shows the list price.
      elite: { month: { amount: 149, currency: 'usd' }, year: { amount: 1428, currency: 'usd' } },
    });
    await membershipOf(ada);
    expect(stripe.calls.map((call) => call.path)).toEqual(['/prices/price_pro_month']);
    expect(stripe.priceLookups.sort()).toEqual(['price_elite_month', 'price_pro_year']);

    expect((await ada.get('/api/billing/prices')).status).toBe(403);
    expect((await t.anon.get('/api/billing/prices')).status).toBe(401);
    const report = (await admin.get<PriceReport>('/api/billing/prices')).data;
    expect(report.configured).toBe(true);
    expect(report.checkedAt).not.toBeNull();
    const byVariable = Object.fromEntries(report.prices.map((entry) => [entry.variable, entry]));
    expect(byVariable.STRIPE_PRICE_PRO_MONTHLY).toMatchObject({ configured: true, sellable: true, list: { amount: 49, currency: 'usd' }, charged: { amount: 59, currency: 'usd' } });
    expect(byVariable.STRIPE_PRICE_PRO_MONTHLY?.problems.join(' ')).toMatch(/Stripe charges \$59 a month for Pro, but the public pricing pages show the list price of \$49/);
    expect(byVariable.STRIPE_PRICE_PRO_YEARLY).toMatchObject({ sellable: true, charged: { amount: 468, currency: 'usd' }, problems: [] });
    expect(byVariable.STRIPE_PRICE_ELITE_YEARLY).toMatchObject({ configured: false, sellable: false, charged: null, problems: [] });
    expect(t.ctx.stats.collect().billing).toMatchObject({ pricesNeedingAttention: 1 });
  });

  it('keeps a price off sale when Stripe would bill it differently from what the plan card says', async () => {
    const warnings: string[] = [];
    t = createTestApp({ modules: [billing], stripe: STRIPE, logLevel: 'warn', logSink: (_level, line) => void warnings.push(line) });
    const stripe = mockStripe({
      // The yearly variable names a price that bills every month.
      'GET /prices/price_pro_year': () => ({ body: price('price_pro_year', 4900, 'month') }),
      // The Elite price id belongs to another Stripe account.
      'GET /prices/price_elite_month': () => ({ status: 404, body: { error: { type: 'invalid_request_error', code: 'resource_missing', message: 'No such price' } } }),
      'POST /checkout/sessions': () => ({ body: { id: 'cs_test_1', url: 'https://checkout.stripe.com/c/pay/cs_test_1' } }),
    });
    const admin = await t.signUp({ role: 'admin' });
    const ada = await t.signUp();

    for (const plan of [{ tier: 'pro', interval: 'year' }, { tier: 'elite', interval: 'month' }]) {
      const refused = await ada.post('/api/billing/checkout', plan);
      expect(refused.status).toBe(503);
      expect(refused.error?.message).toMatch(/cannot be bought here yet\. Nothing was charged\./);
    }
    expect(stripe.calls.filter((call) => call.path === '/checkout/sessions')).toHaveLength(0);
    expect((await ada.post<BillingRedirect>('/api/billing/checkout', { tier: 'pro', interval: 'month' })).data.url).toMatch(/^https:\/\/checkout\.stripe\.com\//);

    const membership = await membershipOf(ada);
    expect(membership.billing.prices).toEqual({ pro: { month: true, year: false }, elite: { month: false, year: false } });

    const report = (await admin.get<PriceReport>('/api/billing/prices')).data;
    const problems = Object.fromEntries(report.prices.map((entry) => [entry.variable, entry.problems.join(' ')]));
    expect(problems.STRIPE_PRICE_PRO_YEARLY).toMatch(/bills every month, but it is set as the yearly price/);
    expect(problems.STRIPE_PRICE_ELITE_MONTHLY).toMatch(/Stripe has no price with the id in STRIPE_PRICE_ELITE_MONTHLY/);
    expect(problems.STRIPE_PRICE_PRO_MONTHLY).toBe('');
    // The disagreement is in the server log too, once.
    expect(warnings.filter((line) => line.includes('STRIPE_PRICE_PRO_YEARLY') && line.includes('bills every month'))).toHaveLength(1);
  });

  it('shows no figure rather than a guess while Stripe cannot be reached, and reads the price later', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    t = createTestApp({ modules: [billing], stripe: STRIPE });
    let down = true;
    mockStripe({
      'GET /prices/price_pro_month': () => (down ? { status: 503, body: { error: { message: 'Service unavailable' } } } : { body: price('price_pro_month', 4900, 'month') }),
    });
    const ada = await t.signUp();

    const first = await membershipOf(ada);
    expect(first.billing.prices.pro.month).toBe(true);
    expect(first.billing.amounts.pro.month).toBeNull();
    expect(first.billing.amounts.pro.year).toEqual({ amount: 468, currency: 'usd' });

    down = false;
    vi.setSystemTime(Date.now() + 61_000);
    expect((await membershipOf(ada)).billing.amounts.pro.month).toEqual({ amount: 49, currency: 'usd' });
  });
});

describe('what the plans promise', () => {
  it('lists only things the product enforces: credit allowances that match, and nothing that was never built', () => {
    for (const plan of PLANS) {
      const credits = plan.features.find((feature) => /AI coach credits/.test(feature));
      expect(credits).toBe(`${plan.monthlyAiCredits.toLocaleString('en-US')} AI coach credits every month`);
      for (const feature of plan.features) expect(feature).not.toMatch(/early access|priority feedback|roundtables/i);
    }
  });
});

describe('codes', () => {
  it('lets admins manage codes and keeps everyone else out', async () => {
    t = createTestApp({ modules: [billing] });
    const admin = await t.signUp({ role: 'admin' });
    const moderator = await t.signUp({ role: 'moderator' });
    const member = await t.signUp();
    const audit: DomainEvents['admin.action'][] = [];
    t.ctx.bus.on('admin.action', (entry) => void audit.push(entry));

    for (const client of [member, moderator]) {
      expect((await client.get('/api/billing/codes')).status).toBe(403);
      expect((await client.post('/api/billing/codes', { tier: 'pro' })).status).toBe(403);
      expect((await client.patch('/api/billing/codes/x', { disabled: true })).status).toBe(403);
      expect((await client.delete('/api/billing/codes/x')).status).toBe(403);
      expect((await client.get('/api/billing/codes/x/redemptions')).status).toBe(403);
      expect((await client.get(`/api/billing/members/${member.id}`)).status).toBe(403);
      expect((await client.post('/api/billing/grants', { userId: member.id, tier: 'pro' })).status).toBe(403);
      expect((await client.delete('/api/billing/grants/x')).status).toBe(403);
    }
    expect((await t.anon.get('/api/billing/codes')).status).toBe(401);

    const generated = await admin.post<InviteCode>('/api/billing/codes', {});
    expect(generated.status).toBe(201);
    expect(generated.data).toMatchObject({ tier: 'free', durationDays: null, maxUses: null, uses: 0, expiresAt: null, status: 'active', createdBy: { id: admin.id } });
    expect(generated.data.code).toMatch(/^GUILD-[A-Z2-9]{4}-[A-Z2-9]{4}$/);

    const named = await admin.post<InviteCode>('/api/billing/codes', { code: 'launch-pro', tier: 'pro', durationDays: 30, maxUses: 2, note: 'Launch week' });
    expect(named.data).toMatchObject({ code: 'LAUNCH-PRO', tier: 'pro', durationDays: 30, maxUses: 2, note: 'Launch week' });
    const taken = await admin.post('/api/billing/codes', { code: 'LAUNCH-PRO' });
    expect(taken.status).toBe(409);
    expect(taken.error?.details).toMatchObject({ field: 'code' });

    const invalid = await admin.post('/api/billing/codes', { code: 'no', maxUses: 0, expiresAt: '2001-01-01T00:00:00.000Z' });
    expect(invalid.status).toBe(400);
    expect((invalid.error?.details as { path: string[] }[]).map((issue) => issue.path[0]).sort()).toEqual(['code', 'expiresAt', 'maxUses']);

    const disabled = await admin.patch<InviteCode>(`/api/billing/codes/${named.data.id}`, { disabled: true });
    expect(disabled.data.status).toBe('disabled');
    const list = await admin.get<Page<InviteCode>>('/api/billing/codes', { query: { status: 'active' } });
    expect(list.data.items.map((code) => code.code)).toEqual([generated.data.code]);
    expect((await admin.get<Page<InviteCode>>('/api/billing/codes', { query: { q: 'launch' } })).data.items).toHaveLength(1);
    const paged = await admin.get<Page<InviteCode>>('/api/billing/codes', { query: { limit: 1 } });
    expect(paged.data.items).toHaveLength(1);
    expect(paged.data.nextCursor).not.toBeNull();
    const rest = await admin.get<Page<InviteCode>>('/api/billing/codes', { query: { limit: 1, cursor: paged.data.nextCursor ?? '' } });
    expect(rest.data.items.map((code) => code.code)).toEqual([generated.data.code]);
    expect(rest.data.nextCursor).toBeNull();

    expect((await admin.delete(`/api/billing/codes/${generated.data.id}`)).status).toBe(200);
    expect((await admin.delete(`/api/billing/codes/${generated.data.id}`)).status).toBe(404);
    expect(audit.map((entry) => entry.action)).toEqual(['billing.code_created', 'billing.code_created', 'billing.code_updated', 'billing.code_deleted']);
    expect(audit.every((entry) => entry.actorId === admin.id)).toBe(true);
  });

  it('lets a member redeem an upgrade code once, with field errors for codes that cannot be used', async () => {
    t = createTestApp({ modules: [billing] });
    const admin = await t.signUp({ role: 'admin' });
    const ada = await t.signUp({ aiCredits: 3 });
    const grace = await t.signUp();
    const cy = await t.signUp();
    const changes = tierEvents();

    const pro = (await admin.post<InviteCode>('/api/billing/codes', { code: 'PRO-30', tier: 'pro', durationDays: 30, maxUses: 2 })).data;
    await admin.post('/api/billing/codes', { code: 'JOIN-US', tier: 'free' });
    const old = (await admin.post<InviteCode>('/api/billing/codes', { code: 'OLD-CODE', tier: 'pro' })).data;
    t.ctx.db.run('UPDATE billing_codes SET expires_at = ? WHERE id = ?', new Date(Date.now() - 1000).toISOString(), old.id);

    const redeemed = await ada.post<RedeemResult>('/api/billing/redeem', { code: ' pro-30 ' });
    expect(redeemed.status).toBe(200);
    expect(redeemed.data.granted.tier).toBe('pro');
    const endsAt = Date.parse(redeemed.data.granted.endsAt ?? '');
    expect(Math.round((endsAt - Date.now()) / (DAY * 1000))).toBe(30);
    expect(redeemed.data.membership).toMatchObject({ tier: 'pro', source: 'code', tierAfterEnd: 'free', endsAt: redeemed.data.granted.endsAt });
    expect(ada.fresh()).toMatchObject({ tier: 'pro', aiCredits: 3 });
    expect(changes).toEqual([{ userId: ada.id, from: 'free', to: 'pro', source: 'billing' }]);

    const again = await ada.post('/api/billing/redeem', { code: 'PRO-30' });
    expect(again.status).toBe(409);
    expect(again.error?.details).toMatchObject({ fields: { code: 'You have already used this code' } });

    for (const [code, message] of [
      ['NOPE-NOPE', /not valid/],
      ['OLD-CODE', /expired/],
      ['JOIN-US', /invitation to join/],
    ] as const) {
      const res = await grace.post('/api/billing/redeem', { code });
      expect(res.status).toBe(400);
      expect(res.error?.details).toMatchObject([{ path: ['code'] }]);
      expect(res.error?.message).toMatch(message);
    }
    expect((await grace.post('/api/billing/redeem', {})).status).toBe(400);
    expect(grace.fresh().tier).toBe('free');

    // The second and last use goes to Grace; Cy finds the code used up.
    expect((await grace.post('/api/billing/redeem', { code: 'PRO-30' })).status).toBe(200);
    const late = await cy.post('/api/billing/redeem', { code: 'PRO-30' });
    expect(late.status).toBe(400);
    expect(late.error?.message).toMatch(/no uses left/);
    expect(cy.fresh().tier).toBe('free');

    const codes = await admin.get<Page<InviteCode>>('/api/billing/codes', { query: { status: 'used_up' } });
    expect(codes.data.items).toMatchObject([{ code: 'PRO-30', uses: 2, status: 'used_up' }]);
    const redemptions = await admin.get<CodeRedemption[]>(`/api/billing/codes/${pro.id}/redemptions`);
    expect(redemptions.data.map((entry) => [entry.user?.id, entry.context])).toEqual([
      [grace.id, 'redeem'],
      [ada.id, 'redeem'],
    ]);
    const used = await admin.delete(`/api/billing/codes/${pro.id}`);
    expect(used.status).toBe(409);
    expect(t.ctx.stats.collect().billing).toMatchObject({ activeGrants: 2, codeRedemptions: 2 });
  });

  it('does not spend a code on a member who already holds the plan for good, and stacks time-limited codes', async () => {
    t = createTestApp({ modules: [billing], stripe: STRIPE });
    mockStripe({});
    const admin = await t.signUp({ role: 'admin' });
    const subscriber = await t.signUp();
    const owner = await t.signUp({ tier: 'elite' });
    const ada = await t.signUp();
    await admin.post('/api/billing/codes', { code: 'PRO-A', tier: 'pro', durationDays: 10 });
    await admin.post('/api/billing/codes', { code: 'PRO-B', tier: 'pro', durationDays: 10 });
    await subscribe(subscriber);

    for (const member of [subscriber, owner]) {
      const res = await member.post('/api/billing/redeem', { code: 'PRO-A' });
      expect(res.status).toBe(409);
      expect(res.error?.message).toMatch(/already includes/);
    }
    expect(owner.fresh().tier).toBe('elite');

    await ada.post('/api/billing/redeem', { code: 'PRO-A' });
    const second = await ada.post<RedeemResult>('/api/billing/redeem', { code: 'PRO-B' });
    const days = (Date.parse(second.data.granted.endsAt ?? '') - Date.now()) / (DAY * 1000);
    expect(Math.round(days)).toBe(20);
    expect(second.data.membership.endsAt).toBe(second.data.granted.endsAt);
  });

  it('satisfies invite-only registration and grants the plan a code carries', async () => {
    t = createTestApp({ modules: [billing], registration: 'invite' });
    const admin = await t.signUp({ role: 'admin' });
    await admin.post('/api/billing/codes', { code: 'COME-IN', tier: 'free', maxUses: 1 });
    await admin.post('/api/billing/codes', { code: 'VIP-ELITE', tier: 'elite', durationDays: 7 });
    const off = (await admin.post<InviteCode>('/api/billing/codes', { code: 'SWITCHED-OFF' })).data;
    await admin.patch(`/api/billing/codes/${off.id}`, { disabled: true });
    const join = (email: string, inviteCode?: string) =>
      t.anon.post<AuthResult>('/api/auth/register', { email, password: TEST_PASSWORD, name: 'New Member', inviteCode });

    for (const code of [undefined, 'WRONG']) {
      const refused = await join('a@example.com', code);
      expect(refused.status).toBe(403);
      expect(refused.error?.message).toBe('A valid invite code is needed to join');
    }
    const disabled = await join('a@example.com', 'SWITCHED-OFF');
    expect(disabled.status).toBe(403);
    expect(disabled.error?.message).toBe('That invite code is not valid');
    expect(t.ctx.users.getByEmail('a@example.com')).toBeNull();

    const invited = await join('a@example.com', 'come-in');
    expect(invited.status).toBe(201);
    expect(invited.data.user.tier).toBe('free');
    const usedUp = await join('b@example.com', 'COME-IN');
    expect(usedUp.status).toBe(403);
    expect(usedUp.error?.message).toBe('That invite code has no uses left');

    const vip = await join('c@example.com', 'VIP-ELITE');
    expect(vip.status).toBe(201);
    const member = t.ctx.users.getByEmail('c@example.com');
    expect(member).toMatchObject({ tier: 'elite' });
    const membership = (await t.client({ Authorization: `Bearer ${vip.data.token}` }).get<Membership>('/api/billing/membership')).data;
    expect(membership).toMatchObject({ tier: 'elite', source: 'code', tierAfterEnd: 'free' });

    const codes = (await admin.get<Page<InviteCode>>('/api/billing/codes')).data.items;
    expect(Object.fromEntries(codes.map((code) => [code.code, code.uses]))).toEqual({ 'COME-IN': 1, 'VIP-ELITE': 1, 'SWITCHED-OFF': 0 });
    const redemptions = await admin.get<CodeRedemption[]>(`/api/billing/codes/${codes.find((code) => code.code === 'VIP-ELITE')?.id}/redemptions`);
    expect(redemptions.data).toMatchObject([{ context: 'registration', user: { id: member?.id } }]);
  });

  it('never admits more sign-ups than a code has uses, however many arrive at the same moment', async () => {
    t = createTestApp({ modules: [billing], registration: 'invite' });
    const admin = await t.signUp({ role: 'admin' });
    const code = (await admin.post<InviteCode>('/api/billing/codes', { code: 'ONE-SEAT', tier: 'pro', maxUses: 1 })).data;
    const join = (email: string) => t.anon.post<AuthResult>('/api/auth/register', { email, password: TEST_PASSWORD, name: 'New Member', inviteCode: 'ONE-SEAT' });

    const attempts = await Promise.all(['a', 'b', 'c', 'd', 'e', 'f'].map((name) => join(`${name}@example.com`)));
    const joined = attempts.filter((res) => res.status === 201);
    const refused = attempts.filter((res) => res.status !== 201);
    expect(joined).toHaveLength(1);
    expect(refused).toHaveLength(5);
    for (const res of refused) {
      expect(res.status).toBe(403);
      expect(res.error?.message).toBe('That invite code has no uses left');
    }
    // One invitation, one new member, and they are told about the plan the code gave them straight away.
    expect(t.ctx.users.count()).toBe(2);
    expect(joined[0]?.data.user).toMatchObject({ tier: 'pro' });
    expect((await admin.get<Page<InviteCode>>('/api/billing/codes')).data.items).toMatchObject([{ id: code.id, uses: 1, status: 'used_up' }]);
    expect(t.ctx.db.get<{ n: number }>('SELECT COUNT(*) AS n FROM billing_code_holds')?.n).toBe(0);
  });

  it('gives the use back when the sign-up does not go through', async () => {
    t = createTestApp({ modules: [billing], registration: 'invite' });
    const admin = await t.signUp({ role: 'admin', email: 'owner@example.com' });
    await admin.post('/api/billing/codes', { code: 'ONE-SEAT', maxUses: 1 });
    const join = (body: Record<string, string>) => t.anon.post<AuthResult>('/api/auth/register', { password: TEST_PASSWORD, name: 'New Member', inviteCode: 'ONE-SEAT', ...body });

    // An address that already has an account is refused by the core; the code is not spent on it.
    expect((await join({ email: 'owner@example.com' })).status).toBe(409);
    expect((await join({ email: 'a@example.com', handle: admin.handle })).status).toBe(409);
    expect(t.ctx.db.get<{ n: number }>('SELECT COUNT(*) AS n FROM billing_code_holds')?.n).toBe(0);

    // A sign-up that reserved the use and then died (the server stopped mid-request) blocks the code only briefly.
    const { id } = t.ctx.db.get<{ id: string }>("SELECT id FROM billing_codes WHERE code = 'ONE-SEAT'") ?? { id: '' };
    t.ctx.db.run('INSERT INTO billing_code_holds (id, code_id, expires_at, created_at) VALUES (?, ?, ?, ?)', 'abandoned', id, new Date(Date.now() + 60_000).toISOString(), new Date().toISOString());
    const waiting = await join({ email: 'a@example.com' });
    expect(waiting.status).toBe(403);
    expect(waiting.error?.message).toBe('That invite code has no uses left');
    // A member cannot take the reserved use through the redeem form either.
    const ada = await t.signUp();
    await admin.post('/api/billing/codes', { code: 'PRO-SEAT', tier: 'pro', maxUses: 1 });
    const proSeat = t.ctx.db.get<{ id: string }>("SELECT id FROM billing_codes WHERE code = 'PRO-SEAT'")?.id ?? '';
    t.ctx.db.run('INSERT INTO billing_code_holds (id, code_id, expires_at, created_at) VALUES (?, ?, ?, ?)', 'reserved', proSeat, new Date(Date.now() + 60_000).toISOString(), new Date().toISOString());
    expect((await ada.post('/api/billing/redeem', { code: 'PRO-SEAT' })).status).toBe(409);
    expect(ada.fresh().tier).toBe('free');

    t.ctx.db.run('UPDATE billing_code_holds SET expires_at = ?', new Date(Date.now() - 1000).toISOString());
    expect((await join({ email: 'a@example.com' })).status).toBe(201);
    expect((await ada.post('/api/billing/redeem', { code: 'PRO-SEAT' })).status).toBe(200);
  });

  it('refuses a code that can no longer be used even when registration is open, and leaves unknown codes to other guards', async () => {
    t = createTestApp({ modules: [billing] });
    const admin = await t.signUp({ role: 'admin' });
    const old = (await admin.post<InviteCode>('/api/billing/codes', { code: 'LAST-YEAR', tier: 'pro' })).data;
    t.ctx.db.run('UPDATE billing_codes SET expires_at = ? WHERE id = ?', new Date(Date.now() - 1000).toISOString(), old.id);
    const join = (inviteCode?: string) => t.anon.post<AuthResult>('/api/auth/register', { email: 'a@example.com', password: TEST_PASSWORD, name: 'A', inviteCode });

    const expired = await join('LAST-YEAR');
    expect(expired.status).toBe(403);
    expect(expired.error?.message).toBe('That invite code has expired');

    // Another module's guard may know this code; billing neither accepts nor refuses it.
    let asked = 0;
    t.ctx.registrationGuards.push(({ input }) => {
      if (input.inviteCode === 'PARTNER') asked += 1;
    });
    const joined = await join('PARTNER');
    expect(joined.status).toBe(201);
    expect(joined.data.user.tier).toBe('free');
    expect(asked).toBe(1);
  });
});

describe('manual grants and automatic downgrade', () => {
  it('grants a plan with an end date and moves the member back when it ends', async () => {
    t = createTestApp({ modules: [billing] });
    const admin = await t.signUp({ role: 'admin' });
    const ada = await t.signUp();
    const changes = tierEvents();
    const audit: DomainEvents['admin.action'][] = [];
    t.ctx.bus.on('admin.action', (entry) => void audit.push(entry));
    const endsAt = new Date(Date.now() + 14 * DAY * 1000).toISOString();

    const past = await admin.post('/api/billing/grants', { userId: ada.id, tier: 'pro', endsAt: '2020-01-01T00:00:00.000Z' });
    expect(past.status).toBe(400);
    expect(past.error?.details).toMatchObject([{ path: ['endsAt'], message: 'Choose a date in the future' }]);
    expect((await admin.post('/api/billing/grants', { userId: 'nobody', tier: 'pro' })).status).toBe(404);

    const granted = await admin.post<AdminMembership>('/api/billing/grants', { userId: ada.id, tier: 'pro', endsAt, note: 'Conference speaker' });
    expect(granted.status).toBe(201);
    expect(granted.data.membership).toMatchObject({ tier: 'pro', source: 'grant', endsAt, tierAfterEnd: 'free' });
    expect(granted.data.grants).toMatchObject([{ tier: 'pro', source: 'admin', note: 'Conference speaker', active: true, grantedBy: { id: admin.id }, endsAt }]);
    expect(ada.fresh().tier).toBe('pro');
    // The member sees the grant, but not the admin's note.
    const mine = await membershipOf(ada);
    expect(mine.grants).toEqual([{ id: granted.data.grants[0]?.id, tier: 'pro', source: 'admin', endsAt, createdAt: granted.data.grants[0]?.createdAt }]);
    expect(audit).toMatchObject([{ actorId: admin.id, action: 'billing.grant_created', targetType: 'user', targetId: ada.id }]);

    // Time passes: the grant's end date is now behind us.
    t.ctx.db.run('UPDATE billing_grants SET ends_at = ? WHERE user_id = ?', new Date(Date.now() - 1000).toISOString(), ada.id);
    expect(await membershipOf(ada)).toMatchObject({ tier: 'free', source: 'free', grants: [], endsAt: null });
    expect(ada.fresh().tier).toBe('free');
    expect(changes.map((change) => `${change.from}>${change.to}:${change.source}`)).toEqual(['free>pro:billing', 'pro>free:billing']);
    const history = await admin.get<AdminMembership>(`/api/billing/members/${ada.id}`);
    expect(history.data.grants).toMatchObject([{ active: false, revokedAt: null }]);
  });

  it('downgrades on a timer, without the member having to look', async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
    t = createTestApp({ modules: [billing] });
    const admin = await t.signUp({ role: 'admin' });
    const ada = await t.signUp();
    await admin.post('/api/billing/grants', { userId: ada.id, tier: 'elite', endsAt: new Date(Date.now() + DAY * 1000).toISOString() });
    expect(ada.fresh().tier).toBe('elite');

    vi.advanceTimersByTime(60_000);
    expect(ada.fresh().tier).toBe('elite');
    t.ctx.db.run('UPDATE billing_grants SET ends_at = ? WHERE user_id = ?', new Date(Date.now() - 1000).toISOString(), ada.id);
    vi.advanceTimersByTime(60_000);
    expect(ada.fresh().tier).toBe('free');
  });

  it('falls back to what is left: a subscription, or the plan held before billing kept records', async () => {
    t = createTestApp({ modules: [billing], stripe: STRIPE });
    mockStripe({});
    const admin = await t.signUp({ role: 'admin' });
    const subscriber = await t.signUp();
    const owner = await t.signUp({ tier: 'pro' });
    await subscribe(subscriber);

    for (const member of [subscriber, owner]) {
      const res = await admin.post<AdminMembership>('/api/billing/grants', { userId: member.id, tier: 'elite', endsAt: new Date(Date.now() + DAY * 1000).toISOString() });
      expect(res.data.membership).toMatchObject({ tier: 'elite', source: 'grant', tierAfterEnd: 'pro' });
      const grantId = res.data.grants[0]?.id ?? '';
      const revoked = await admin.delete<AdminMembership>(`/api/billing/grants/${grantId}`);
      expect(revoked.data.membership.tier).toBe('pro');
      expect(member.fresh().tier).toBe('pro');
      expect((await admin.delete(`/api/billing/grants/${grantId}`)).status).toBe(409);
    }
    expect((await membershipOf(subscriber)).source).toBe('subscription');
    expect((await membershipOf(owner)).source).toBe('included');
    expect((await admin.delete('/api/billing/grants/missing')).status).toBe(404);
  });

  it('follows a plan that was set outside billing instead of undoing it', async () => {
    t = createTestApp({ modules: [billing] });
    const admin = await t.signUp({ role: 'admin' });
    const ada = await t.signUp();
    await admin.post('/api/billing/grants', { userId: ada.id, tier: 'pro', endsAt: new Date(Date.now() + DAY * 1000).toISOString() });

    // The admin console sets Elite directly through ctx.users (source "admin").
    t.ctx.users.setTier(ada.id, 'elite', { source: 'admin' });
    const elite = await membershipOf(ada);
    expect(elite).toMatchObject({ tier: 'elite', source: 'grant', endsAt: null });
    expect(elite.grants).toMatchObject([{ tier: 'elite', source: 'admin', endsAt: null }]);

    // Set back to free: every grant is closed, so nothing lifts the member up again later.
    t.ctx.users.setTier(ada.id, 'free', { source: 'admin' });
    expect(await membershipOf(ada)).toMatchObject({ tier: 'free', source: 'free', grants: [] });
    t.ctx.db.run('UPDATE billing_grants SET ends_at = ? WHERE ends_at IS NOT NULL', new Date(Date.now() - 1000).toISOString());
    expect((await membershipOf(ada)).tier).toBe('free');
  });
});

describe('seed', () => {
  it('creates clearly labelled demo codes and is safe to run twice', async () => {
    t = createTestApp({ modules: [billing] });
    const admin = await t.signUp({ role: 'admin', email: 'admin@demo.example.com' });
    const leo = await t.signUp({ email: 'leo@demo.example.com', tier: 'pro' });
    const sam = await t.signUp({ email: 'sam@demo.example.com' });

    await billing.seed?.(t.ctx);
    await billing.seed?.(t.ctx);

    const codes = (await admin.get<Page<InviteCode>>('/api/billing/codes')).data.items;
    expect(codes.map((code) => code.code).sort()).toEqual(['DEMO-ELITE-7', 'DEMO-EXPIRED', 'DEMO-PRO-30', 'DEMO-WELCOME']);
    expect(codes.every((code) => code.note.startsWith('Demo code created by the seed command'))).toBe(true);
    expect(codes.find((code) => code.code === 'DEMO-EXPIRED')?.status).toBe('expired');
    expect(codes.find((code) => code.code === 'DEMO-WELCOME')?.uses).toBe(1);

    expect(leo.fresh().tier).toBe('pro');
    expect(sam.fresh().tier).toBe('free');
    const membership = await membershipOf(leo);
    expect(membership).toMatchObject({ tier: 'pro', source: 'grant', tierAfterEnd: 'free' });
    expect(membership.grants).toHaveLength(1);
  });
});
