import { type Page, planFor } from '@guild/shared';
import {
  type AdminMembership,
  type BillingRedirect,
  type CodeRedemption,
  type InviteCode,
  type Membership,
  type PriceReport,
  type RedeemResult,
  type WebhookAck,
  CODE_LIST_STATUSES,
  CheckoutSchema,
  ConfirmCheckoutSchema,
  CreateCodeSchema,
  CreateGrantSchema,
  RedeemCodeSchema,
  UpdateCodeSchema,
} from '@guild/shared/billing';
import { z } from 'zod';
import {
  type Ctx,
  AppError,
  PageQuerySchema,
  authUser,
  decodeCursor,
  defineModule,
  isoFromNow,
  newId,
  nowIso,
  ok,
  parseBody,
  parseQuery,
  requireAuth,
  requireRole,
  toPage,
  validate,
} from '../../core/index.ts';
import { type BillingService, type CodeProblem, createBillingService } from './service.ts';
import {
  type StripeEvent,
  StripeApiError,
  StripeCheckoutSessionSchema,
  StripeEventSchema,
  StripeInvoiceSchema,
  StripeSubscriptionSchema,
  createStripeClient,
  subscriptionIdOfInvoice,
  verifyStripeSignature,
} from './stripe.ts';

const DAY_MS = 24 * 60 * 60 * 1000;
const SWEEP_MS = 60_000;
/** Processed webhook ids are kept this long; the provider stops retrying an event after a few days. */
const EVENT_RETENTION_MS = 30 * DAY_MS;

// One service per app: the seed hook reuses the instance `register` created.
const services = new WeakMap<Ctx, BillingService>();

/** Shown next to the invite field of the sign-up form (the form looks for the word "invite"). */
const INVITE_MESSAGES: Record<Exclude<CodeProblem, 'unknown'>, string> = {
  disabled: 'That invite code is not valid',
  expired: 'That invite code has expired',
  used_up: 'That invite code has no uses left',
};

/** A disabled code looks exactly like one that never existed. */
const REDEEM_MESSAGES: Record<CodeProblem, string> = {
  unknown: 'That code is not valid. Check it for typos and try again.',
  disabled: 'That code is not valid. Check it for typos and try again.',
  expired: 'That code has expired',
  used_up: 'That code has no uses left',
};

/** A refusal that belongs to one field, in the shape the web forms show next to it. */
const fieldError = (field: string, message: string): AppError =>
  AppError.badRequest(`${field}: ${message}`, [{ path: [field], message, code: 'custom' }]);

const notConfigured = (message = 'Card payments are not set up on this server yet. Nothing was charged.'): AppError =>
  new AppError('billing_not_configured', message);

const toIso = (value: string | null): string | null => (value === null ? null : new Date(value).toISOString());

export default defineModule({
  name: 'billing',

  migrations: [
    {
      id: 'billing-001-init',
      sql: `
        CREATE TABLE billing_customers (
          user_id            TEXT PRIMARY KEY REFERENCES users (id) ON DELETE CASCADE,
          stripe_customer_id TEXT NOT NULL UNIQUE,
          created_at         TEXT NOT NULL
        );

        CREATE TABLE billing_subscriptions (
          id                     TEXT PRIMARY KEY,
          user_id                TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
          stripe_subscription_id TEXT NOT NULL UNIQUE,
          stripe_customer_id     TEXT NOT NULL,
          price_id               TEXT NOT NULL DEFAULT '',
          tier                   TEXT NOT NULL CHECK (tier IN ('pro', 'elite')),
          interval               TEXT NOT NULL CHECK (interval IN ('month', 'year')),
          status                 TEXT NOT NULL,
          current_period_end     TEXT,
          cancel_at              TEXT,
          cancel_at_period_end   INTEGER NOT NULL DEFAULT 0 CHECK (cancel_at_period_end IN (0, 1)),
          payment_failed_at      TEXT,
          ended_at               TEXT,
          provider_event_at      INTEGER NOT NULL DEFAULT 0,
          checked_at             TEXT,
          created_at             TEXT NOT NULL,
          updated_at             TEXT NOT NULL
        );
        CREATE INDEX billing_subscriptions_by_user ON billing_subscriptions (user_id, id);
        CREATE INDEX billing_subscriptions_by_status ON billing_subscriptions (status, current_period_end);

        CREATE TABLE billing_codes (
          id            TEXT PRIMARY KEY,
          code          TEXT NOT NULL UNIQUE,
          tier          TEXT NOT NULL CHECK (tier IN ('free', 'pro', 'elite')),
          duration_days INTEGER CHECK (duration_days IS NULL OR duration_days > 0),
          max_uses      INTEGER CHECK (max_uses IS NULL OR max_uses > 0),
          uses          INTEGER NOT NULL DEFAULT 0 CHECK (uses >= 0),
          expires_at    TEXT,
          note          TEXT NOT NULL DEFAULT '',
          disabled_at   TEXT,
          created_by    TEXT REFERENCES users (id) ON DELETE SET NULL,
          created_at    TEXT NOT NULL
        );

        CREATE TABLE billing_code_redemptions (
          id         TEXT PRIMARY KEY,
          code_id    TEXT NOT NULL REFERENCES billing_codes (id) ON DELETE CASCADE,
          user_id    TEXT REFERENCES users (id) ON DELETE SET NULL,
          context    TEXT NOT NULL CHECK (context IN ('registration', 'redeem')),
          created_at TEXT NOT NULL,
          UNIQUE (code_id, user_id)
        );
        CREATE INDEX billing_code_redemptions_by_user ON billing_code_redemptions (user_id);

        CREATE TABLE billing_grants (
          id         TEXT PRIMARY KEY,
          user_id    TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
          tier       TEXT NOT NULL CHECK (tier IN ('pro', 'elite')),
          source     TEXT NOT NULL CHECK (source IN ('admin', 'code', 'external')),
          code_id    TEXT REFERENCES billing_codes (id) ON DELETE SET NULL,
          granted_by TEXT REFERENCES users (id) ON DELETE SET NULL,
          note       TEXT NOT NULL DEFAULT '',
          ends_at    TEXT,
          ended_at   TEXT,
          revoked_at TEXT,
          created_at TEXT NOT NULL
        );
        CREATE INDEX billing_grants_by_user ON billing_grants (user_id, id);
        CREATE INDEX billing_grants_due ON billing_grants (ends_at) WHERE ends_at IS NOT NULL AND ended_at IS NULL AND revoked_at IS NULL;

        CREATE TABLE billing_events (
          id          TEXT PRIMARY KEY,
          type        TEXT NOT NULL,
          received_at TEXT NOT NULL
        );
        CREATE INDEX billing_events_received_at ON billing_events (received_at);
      `,
    },
    {
      // A use of a code that a sign-up has reserved while its account is being created (see holdCode).
      id: 'billing-002-code-holds',
      sql: `
        CREATE TABLE billing_code_holds (
          id         TEXT PRIMARY KEY,
          code_id    TEXT NOT NULL REFERENCES billing_codes (id) ON DELETE CASCADE,
          expires_at TEXT NOT NULL,
          created_at TEXT NOT NULL
        );
        CREATE INDEX billing_code_holds_by_code ON billing_code_holds (code_id, expires_at);
      `,
    },
  ],

  register(app, ctx) {
    const { db, bus, users, config } = ctx;
    const log = ctx.log.child('billing');
    const stripe = config.stripe.secretKey ? createStripeClient(config.stripe.secretKey) : null;
    const service = createBillingService(ctx, log, stripe);
    services.set(ctx, service);

    const webhookSecret = config.stripe.webhookSecret;

    ctx.features.set('billing', () => service.isConfigured());
    ctx.stats.register('billing', () => service.counters());

    const requireStripe = () => {
      if (!stripe || !service.isConfigured()) throw notConfigured();
      return stripe;
    };

    /** Turns a failed call to the payment provider into an answer for the member; the details go to the log only. */
    const providerFailure = (err: unknown, doing: string): unknown => {
      if (!(err instanceof StripeApiError)) return err;
      log.error(`The payment provider failed while ${doing}`, { status: err.status, type: err.type, code: err.code, message: err.message });
      return new AppError('internal', 'The payment provider could not complete this right now. Nothing was charged. Please try again in a moment.');
    };

    const audit = (actorId: string | null, action: string, targetType: string, targetId: string, summary: string): void => {
      bus.emit('admin.action', { actorId, action: `billing.${action}`, targetType, targetId, summary });
    };

    // -----------------------------------------------------------------------
    // Outside changes, sign-ups and expiry
    // -----------------------------------------------------------------------

    bus.on('tier.changed', ({ userId, to, source }) => {
      if (service.isApplying()) return;
      service.adoptExternalChange(userId, to, source === 'admin' ? 'admin' : 'external');
    });

    ctx.registrationGuards.push(({ input }) => {
      const text = input.inviteCode?.trim();
      if (!text) return;
      const found = service.usableCode(text);
      if ('problem' in found) {
        // A code this module has never heard of may belong to another guard: it is neither accepted nor
        // refused here. In invite mode the sign-up then fails for want of an accepted invite.
        if (found.problem === 'unknown') return;
        throw AppError.forbidden(INVITE_MESSAGES[found.problem]);
      }
      const { code } = found;

      // The account is created after this guard returns, and hashing the password takes a moment. A use of
      // the code is therefore reserved here, in the same step that checks the limit: sign-ups that arrive
      // together cannot all see the code as unused. A sign-up the core is about to refuse anyway (the email
      // or handle is taken) reserves nothing, so a typo does not lock a single-use code for two minutes.
      const doomed = users.getByEmail(input.email) !== null || (input.handle !== undefined && !users.isHandleAvailable(input.handle));
      let holdId: string | null = null;
      if (!doomed) {
        const held = service.holdCode(code);
        if ('problem' in held) throw AppError.forbidden(INVITE_MESSAGES[held.problem]);
        holdId = held.holdId;
      }
      return {
        inviteAccepted: true,
        onRegistered: (user) => {
          service.redeemCode(code, user.id, 'registration', holdId);
        },
      };
    });

    let ticks = 0;
    let refreshing = false;
    const refreshStaleSubscriptions = async (): Promise<void> => {
      if (!stripe || refreshing) return;
      refreshing = true;
      try {
        for (const row of service.staleSubscriptions(5)) {
          service.markChecked(row);
          try {
            const subscription = await stripe.retrieveSubscription(row.stripe_subscription_id);
            service.applySubscription(subscription, Math.floor(Date.now() / 1000), row.user_id);
          } catch (err) {
            if (err instanceof StripeApiError && err.notFound) service.endMissingSubscription(row);
            else log.warn('Could not refresh a subscription from the payment provider', { subscription: row.id, error: err });
          }
        }
      } finally {
        refreshing = false;
      }
    };

    // A member who is suspended or whose account is closed cannot sign in, so they cannot reach the billing
    // portal to cancel. Their subscription must not keep charging them: a suspended member's subscription is
    // set to end with the period already paid for, a closed account's subscription is cancelled at once.
    // This works from the stored state rather than from an event, so it also covers a suspension made while
    // the provider was unreachable or the server was restarting.
    const STOP_RETRY_MS = 10 * 60_000;
    const stopRetryAt = new Map<string, number>();
    let stopping = false;
    const stopBillingForLockedOutMembers = async (): Promise<void> => {
      if (!stripe || stopping) return;
      stopping = true;
      try {
        for (const row of service.subscriptionsToStop(20)) {
          if ((stopRetryAt.get(row.id) ?? 0) > Date.now()) continue;
          const closed = row.user_status === 'deleted';
          const member = users.getById(row.user_id);
          const who = closed || !member ? 'a closed account' : `${member.name} (@${member.handle})`;
          const plan = planFor(row.tier).name;
          try {
            const updated = closed ? await stripe.cancelSubscription(row.stripe_subscription_id) : await stripe.stopRenewal(row.stripe_subscription_id);
            service.applySubscription(updated, Math.floor(Date.now() / 1000), row.user_id);
            // Believe the stored result, not the request: an answer that leaves the subscription charging is a failure.
            if (service.subscriptionsToStop(1000).some((pending) => pending.id === row.id)) {
              throw new StripeApiError('The payment provider answered, but the subscription would still be charged', 200);
            }
            stopRetryAt.delete(row.id);
            audit(
              null,
              closed ? 'subscription_cancelled' : 'subscription_renewal_stopped',
              'user',
              row.user_id,
              closed
                ? `Cancelled the ${plan} subscription of ${who} because the account was closed. Nothing further is charged.`
                : `Stopped the ${plan} subscription of ${who} from renewing because the account is suspended. It ends with the period already paid for; a refund, if one is due, is made in Stripe.`,
            );
            log.info('subscription stopped for a member who cannot sign in', { userId: row.user_id, closed });
          } catch (err) {
            if (err instanceof StripeApiError && err.notFound) {
              service.endMissingSubscription(row);
              continue;
            }
            log.error('Could not stop the subscription of a member who cannot sign in', { userId: row.user_id, subscription: row.id, error: err });
            if (!stopRetryAt.has(row.id)) {
              audit(
                null,
                'subscription_stop_failed',
                'user',
                row.user_id,
                `Could not stop the ${plan} subscription of ${who}, whose account is ${closed ? 'closed' : 'suspended'}: the payment provider did not accept the request. ` +
                  `The server keeps trying; until it succeeds, cancel subscription ${row.stripe_subscription_id} in the Stripe dashboard.`,
              );
            }
            stopRetryAt.set(row.id, Date.now() + STOP_RETRY_MS);
          }
        }
      } finally {
        stopping = false;
      }
    };
    const stopBillingSoon = (): void => {
      stopBillingForLockedOutMembers().catch((err: unknown) => log.warn('Stopping subscriptions failed', { error: err }));
    };
    // Closing an account is announced, so it is handled at once; a suspension is picked up by the next sweep.
    bus.on('user.deleted', () => stopBillingForLockedOutMembers());
    const sweeper = setInterval(() => {
      try {
        service.sweepExpiredGrants();
        ticks += 1;
        if (ticks % 60 === 0) db.run('DELETE FROM billing_events WHERE received_at < ?', isoFromNow(-EVENT_RETENTION_MS));
      } catch (err) {
        log.error('The membership sweep failed', { error: err });
      }
      refreshStaleSubscriptions().catch((err: unknown) => log.warn('Refreshing subscriptions failed', { error: err }));
      stopBillingSoon();
    }, SWEEP_MS);
    sweeper.unref();
    ctx.onClose(() => clearInterval(sweeper));

    // -----------------------------------------------------------------------
    // Members
    // -----------------------------------------------------------------------

    app.get('/api/billing/membership', requireAuth, async (c) => {
      const me = authUser(c);
      // The amounts on the plan cards are the ones the payment provider charges: read them before answering.
      await service.pricesReady();
      // A grant that ended a moment ago is applied now rather than at the next sweep, so this answer is exact.
      const user = service.expireDue(me.id) ? (users.getById(me.id) ?? me) : me;
      const body: Membership = service.membershipOf(user);
      return ok(c, body);
    });

    app.post(
      '/api/billing/checkout',
      requireAuth,
      ctx.rateLimit({ name: 'billing.checkout', limit: 10, windowMs: 10 * 60_000, message: 'Too many checkout attempts. Please wait a few minutes and try again.' }),
      async (c) => {
        const me = authUser(c);
        const input = await parseBody(c, CheckoutSchema);
        const client = requireStripe();
        const plan = planFor(input.tier);
        const priceId = service.priceFor(input.tier, input.interval);
        // A price that would bill differently from what the plan card says (another schedule, an archived or
        // unknown price) is not sold: the member must be charged what they were shown.
        await service.pricesReady();
        if (!priceId || !service.canSell(input.tier, input.interval)) {
          throw notConfigured(`${plan.name} with ${input.interval === 'year' ? 'yearly' : 'monthly'} billing cannot be bought here yet. Nothing was charged.`);
        }
        if (service.entitlingSubscriptionOf(me.id)) {
          throw AppError.conflict('You already have a subscription. Use "Manage billing" to change or cancel it.');
        }

        const metadata = { userId: me.id, tier: input.tier, interval: input.interval };
        let session;
        try {
          session = await client.createCheckoutSession({
            priceId,
            userId: me.id,
            customerId: service.customerIdOf(me.id),
            email: me.email,
            successUrl: `${config.publicUrl}/settings/billing?checkout=success&session_id={CHECKOUT_SESSION_ID}`,
            cancelUrl: `${config.publicUrl}/upgrade?checkout=cancelled&plan=${input.tier}`,
            metadata,
          });
        } catch (err) {
          throw providerFailure(err, 'starting a checkout');
        }
        if (!session.url || !session.url.startsWith('https://')) {
          log.error('The payment provider returned a checkout session without a usable address', { session: session.id });
          throw new AppError('internal', 'The payment provider could not start the checkout. Nothing was charged. Please try again in a moment.');
        }
        log.info('checkout started', { userId: me.id, tier: input.tier, interval: input.interval });
        const body: BillingRedirect = { url: session.url };
        return ok(c, body);
      },
    );

    app.post(
      '/api/billing/checkout/confirm',
      requireAuth,
      ctx.rateLimit({ name: 'billing.confirm', limit: 30, windowMs: 10 * 60_000 }),
      async (c) => {
        const me = authUser(c);
        const { sessionId } = await parseBody(c, ConfirmCheckoutSchema);
        const client = requireStripe();
        try {
          const session = await client.retrieveCheckoutSession(sessionId);
          // Someone else's session (or none at all) is simply "not found".
          if (session.client_reference_id !== me.id) throw AppError.notFound('That checkout session was not found');
          if (session.status === 'complete' && session.subscription) {
            if (session.customer) service.linkCustomer(me.id, session.customer);
            const subscription = await client.retrieveSubscription(session.subscription);
            service.applySubscription(subscription, Math.floor(Date.now() / 1000), me.id);
          }
        } catch (err) {
          if (err instanceof StripeApiError && err.notFound) throw AppError.notFound('That checkout session was not found');
          throw providerFailure(err, 'confirming a checkout');
        }
        const body: Membership = service.membershipOf(users.getById(me.id) ?? me);
        return ok(c, body);
      },
    );

    app.post(
      '/api/billing/portal',
      requireAuth,
      ctx.rateLimit({ name: 'billing.portal', limit: 20, windowMs: 10 * 60_000 }),
      async (c) => {
        const me = authUser(c);
        if (!stripe) throw notConfigured();
        const customerId = service.customerIdOf(me.id);
        if (!customerId) throw AppError.conflict('There is no billing account to manage yet. One is created the first time you subscribe.');
        try {
          const session = await stripe.createPortalSession(customerId, `${config.publicUrl}/settings/billing`);
          if (!session.url.startsWith('https://')) throw new StripeApiError('The portal session has no usable address', 200);
          const body: BillingRedirect = { url: session.url };
          return ok(c, body);
        } catch (err) {
          throw providerFailure(err, 'opening the billing portal');
        }
      },
    );

    app.post(
      '/api/billing/redeem',
      requireAuth,
      ctx.rateLimit({ name: 'billing.redeem', limit: 10, windowMs: 60 * 60_000, message: 'Too many code attempts. Please try again in an hour.' }),
      async (c) => {
        const me = authUser(c);
        const input = await parseBody(c, RedeemCodeSchema);
        const found = service.usableCode(input.code);
        if ('problem' in found) throw fieldError('code', REDEEM_MESSAGES[found.problem]);
        const { code } = found;
        if (code.tier === 'free') throw fieldError('code', 'That code is an invitation to join. It does not change your plan.');
        if (service.hasRedeemed(code.id, me.id)) throw AppError.fieldConflict('code', 'You have already used this code');

        service.expireDue(me.id);
        const current = users.getById(me.id) ?? me;
        if (service.holdsForGood(current, code.tier)) {
          throw AppError.fieldConflict('code', `Your plan already includes everything ${planFor(code.tier).name} unlocks, so the code was not used.`);
        }

        const granted = service.redeemCode(code, me.id, 'redeem');
        if (!granted) throw fieldError('code', 'That code does not change your plan');
        log.info('code redeemed', { userId: me.id, codeId: code.id, tier: granted.tier });
        const body: RedeemResult = { membership: service.membershipOf(users.getById(me.id) ?? current), granted };
        return ok(c, body);
      },
    );

    // -----------------------------------------------------------------------
    // Stripe webhook
    // -----------------------------------------------------------------------

    const handleEvent = async (event: StripeEvent): Promise<void> => {
      switch (event.type) {
        case 'checkout.session.completed':
        case 'checkout.session.async_payment_succeeded': {
          const session = validate(StripeCheckoutSessionSchema, event.data.object);
          if (session.mode !== 'subscription' || !stripe) return;
          const userId = session.client_reference_id ?? session.metadata.userId ?? null;
          if (!userId || !users.getById(userId)) {
            log.warn('Ignoring a completed checkout that names no known member', { session: session.id });
            return;
          }
          if (session.customer) service.linkCustomer(userId, session.customer);
          if (!session.subscription) return;
          // The session only names the subscription; its plan, status and period come from the provider.
          const subscription = await stripe.retrieveSubscription(session.subscription);
          service.applySubscription(subscription, event.created, userId);
          return;
        }
        case 'customer.subscription.created':
        case 'customer.subscription.updated':
        case 'customer.subscription.deleted':
        case 'customer.subscription.paused':
        case 'customer.subscription.resumed': {
          const reported = validate(StripeSubscriptionSchema, event.data.object);
          const order = service.orderOf(reported.id, event.created);
          if (order === 'older') return;
          if (order === 'same_second' && stripe) {
            // Events carry a timestamp to the second and arrive in any order, so this one and the one already
            // stored cannot be put in order. Neither payload is trusted: the provider says what is true now.
            // A failure here is thrown, the event stays unprocessed and the provider delivers it again.
            let current = reported;
            try {
              current = await stripe.retrieveSubscription(reported.id);
            } catch (err) {
              if (!(err instanceof StripeApiError && err.notFound)) throw err;
            }
            service.applySubscription(current, event.created);
            return;
          }
          service.applySubscription(reported, event.created);
          return;
        }
        case 'invoice.payment_failed': {
          const invoice = validate(StripeInvoiceSchema, event.data.object);
          const userId = service.recordPaymentFailure(subscriptionIdOfInvoice(invoice), invoice.customer ?? null);
          if (userId) log.warn('a subscription payment failed', { userId });
          return;
        }
        case 'invoice.paid':
        case 'invoice.payment_succeeded': {
          const invoice = validate(StripeInvoiceSchema, event.data.object);
          service.recordPayment(subscriptionIdOfInvoice(invoice), invoice.customer ?? null);
          return;
        }
        default:
          // Every other event type is acknowledged and ignored.
          return;
      }
    };

    app.post('/api/billing/webhook', async (c) => {
      if (!stripe || !webhookSecret) throw notConfigured('Payment webhooks are not set up on this server');

      // The signature covers the exact bytes that were sent: verify the raw text before parsing anything.
      const raw = await c.req.text();
      const check = verifyStripeSignature(raw, c.req.header('stripe-signature'), webhookSecret);
      if (!check.valid) {
        log.warn('Refused a webhook with a bad signature', { reason: check.reason });
        throw AppError.badRequest('The webhook signature is not valid');
      }

      let parsed: unknown;
      try {
        parsed = JSON.parse(raw);
      } catch {
        throw AppError.badRequest('The webhook body is not valid JSON');
      }
      const event = validate(StripeEventSchema, parsed);

      if (db.get('SELECT 1 AS found FROM billing_events WHERE id = ?', event.id)) {
        const duplicate: WebhookAck = { received: true, duplicate: true };
        return ok(c, duplicate);
      }
      try {
        await handleEvent(event);
      } catch (err) {
        // Not recorded as processed, so the provider's retry gets another chance.
        throw providerFailure(err, `handling the ${event.type} webhook`);
      }
      db.run('INSERT OR IGNORE INTO billing_events (id, type, received_at) VALUES (?, ?, ?)', event.id, event.type, nowIso());
      const ack: WebhookAck = { received: true, duplicate: false };
      return ok(c, ack);
    });

    // -----------------------------------------------------------------------
    // Admin: codes
    // -----------------------------------------------------------------------

    const CodeListSchema = PageQuerySchema.extend({
      status: z.enum(CODE_LIST_STATUSES).default('all'),
      q: z.string().trim().max(64).default(''),
    });

    const requireCode = (id: string) => {
      const row = service.codeById(id);
      if (!row) throw AppError.notFound('Code not found');
      return row;
    };

    const describeCode = (code: InviteCode): string => {
      const grants = code.tier === 'free' ? 'an invitation' : `${planFor(code.tier).name}${code.durationDays ? ` for ${code.durationDays} days` : ''}`;
      return `${code.code} (${grants})`;
    };

    app.get('/api/billing/codes', requireRole('admin'), (c) => {
      const query = parseQuery(c, CodeListSchema);
      const before = decodeCursor(query.cursor, z.object({ id: z.string() }))?.id ?? null;
      const rows = service.listCodes({ status: query.status, q: query.q, before, limit: query.limit + 1 });
      const page = toPage(rows, query.limit, (last) => ({ id: last.id }));
      const body: Page<InviteCode> = { items: service.toInviteCodes(page.items), nextCursor: page.nextCursor };
      return ok(c, body);
    });

    app.post('/api/billing/codes', requireRole('admin'), async (c) => {
      const me = authUser(c);
      const input = await parseBody(c, CreateCodeSchema);
      const row = service.createCode({ ...input, expiresAt: toIso(input.expiresAt), createdBy: me.id });
      const [code] = service.toInviteCodes([row]);
      if (!code) throw new Error('The new code could not be read back');
      audit(me.id, 'code_created', 'code', row.id, `Created the code ${describeCode(code)}`);
      return ok(c, code, 201);
    });

    app.patch('/api/billing/codes/:id', requireRole('admin'), async (c) => {
      const me = authUser(c);
      const row = requireCode(c.req.param('id'));
      const input = await parseBody(c, UpdateCodeSchema);
      const updated = service.updateCode(row, { ...input, expiresAt: input.expiresAt === undefined ? undefined : toIso(input.expiresAt) });
      const [code] = service.toInviteCodes([updated]);
      if (!code) throw new Error('The code could not be read back');
      const what = input.disabled === true ? 'Disabled' : input.disabled === false ? 'Enabled' : 'Updated';
      audit(me.id, 'code_updated', 'code', row.id, `${what} the code ${row.code}`);
      return ok(c, code);
    });

    app.delete('/api/billing/codes/:id', requireRole('admin'), (c) => {
      const me = authUser(c);
      const row = requireCode(c.req.param('id'));
      // A used code is part of members' history: it can be disabled, not erased.
      if (row.uses > 0) throw AppError.conflict('This code has been used, so it cannot be deleted. Disable it instead.');
      service.deleteCode(row);
      audit(me.id, 'code_deleted', 'code', row.id, `Deleted the unused code ${row.code}`);
      return ok(c, {});
    });

    app.get('/api/billing/codes/:id/redemptions', requireRole('admin'), (c) => {
      const row = requireCode(c.req.param('id'));
      const body: CodeRedemption[] = service.redemptionsOf(row.id);
      return ok(c, body);
    });

    // -----------------------------------------------------------------------
    // Admin: one member's membership and manual grants
    // -----------------------------------------------------------------------

    const requireMember = (id: string) => {
      const user = users.getById(id);
      if (!user) throw AppError.notFound('Member not found');
      return user;
    };

    // What the plan cards show against what Stripe charges, with every disagreement spelled out.
    app.get('/api/billing/prices', requireRole('admin'), async (c) => {
      await service.pricesReady();
      const body: PriceReport = service.priceReport();
      return ok(c, body);
    });

    app.get('/api/billing/members/:userId', requireRole('admin'), async (c) => {
      const member = requireMember(c.req.param('userId'));
      await service.pricesReady();
      service.expireDue(member.id);
      const body: AdminMembership = service.adminMembershipOf(requireMember(member.id));
      return ok(c, body);
    });

    app.post('/api/billing/grants', requireRole('admin'), async (c) => {
      const me = authUser(c);
      const input = await parseBody(c, CreateGrantSchema);
      const member = requireMember(input.userId);
      const endsAt = toIso(input.endsAt);
      const grantId = service.createGrant({ userId: member.id, tier: input.tier, endsAt, note: input.note, grantedBy: me.id });
      audit(
        me.id,
        'grant_created',
        'user',
        member.id,
        `Granted ${planFor(input.tier).name} to ${member.name} (@${member.handle}) ${endsAt ? `until ${endsAt.slice(0, 10)}` : 'with no end date'}`,
      );
      log.info('grant created', { grantId, userId: member.id, tier: input.tier, by: me.id });
      const body: AdminMembership = service.adminMembershipOf(requireMember(member.id));
      return ok(c, body, 201);
    });

    app.delete('/api/billing/grants/:id', requireRole('admin'), (c) => {
      const me = authUser(c);
      const grant = service.grantById(c.req.param('id'));
      if (!grant) throw AppError.notFound('Grant not found');
      if (grant.revoked_at !== null) throw AppError.conflict('This grant was already revoked');
      service.revokeGrant(grant);
      const member = requireMember(grant.user_id);
      audit(me.id, 'grant_revoked', 'user', member.id, `Revoked a ${planFor(grant.tier).name} grant from ${member.name} (@${member.handle})`);
      const body: AdminMembership = service.adminMembershipOf(requireMember(member.id));
      return ok(c, body);
    });
  },

  /** Demo codes and one demo grant, so the admin console and the billing page have something to show. */
  seed(ctx) {
    const service = services.get(ctx);
    if (!service) throw new Error('The billing module is not registered');
    const { db, users } = ctx;
    const admin = db.get<{ id: string }>("SELECT id FROM users WHERE role = 'admin' ORDER BY id LIMIT 1");
    const exists = (code: string): boolean => db.get('SELECT 1 AS found FROM billing_codes WHERE code = ?', code) !== undefined;
    const demoNote = (what: string): string => `Demo code created by the seed command: ${what}`;

    const demoCodes = [
      { code: 'DEMO-WELCOME', tier: 'free' as const, durationDays: null, maxUses: null, expiresAt: null, note: demoNote('a plain invitation') },
      { code: 'DEMO-PRO-30', tier: 'pro' as const, durationDays: 30, maxUses: 25, expiresAt: isoFromNow(90 * DAY_MS), note: demoNote('Pro for 30 days') },
      { code: 'DEMO-ELITE-7', tier: 'elite' as const, durationDays: 7, maxUses: 5, expiresAt: null, note: demoNote('Elite for a week') },
      { code: 'DEMO-EXPIRED', tier: 'pro' as const, durationDays: 14, maxUses: 10, expiresAt: isoFromNow(-7 * DAY_MS), note: demoNote('an expired code') },
    ];
    for (const demo of demoCodes) {
      if (!exists(demo.code)) service.createCode({ ...demo, createdBy: admin?.id ?? null });
    }

    // One demo member joined with the invitation, so the code shows a use.
    const invited = users.getByEmail('sam@demo.example.com');
    const welcome = service.usableCode('DEMO-WELCOME');
    if (invited && 'code' in welcome && !service.hasRedeemed(welcome.code.id, invited.id)) {
      service.redeemCode(welcome.code, invited.id, 'registration');
    }

    // One demo Pro member holds the plan through a time-limited grant, so an end date shows on their billing page.
    const granted = users.getByEmail('leo@demo.example.com');
    if (granted && granted.tier === 'pro' && !db.get('SELECT 1 AS found FROM billing_grants WHERE user_id = ?', granted.id)) {
      db.run(
        `INSERT INTO billing_grants (id, user_id, tier, source, granted_by, note, ends_at, created_at)
         VALUES (?, ?, 'pro', 'admin', ?, ?, ?, ?)`,
        newId(),
        granted.id,
        admin?.id ?? null,
        'Demo grant created by the seed command',
        isoFromNow(21 * DAY_MS),
        nowIso(),
      );
    }
  },
});
