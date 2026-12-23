/**
 * Membership rules. A member's plan is the highest of what they are entitled to right now:
 * a paid subscription that is in good standing, and any grants in force (given by an admin, unlocked by a code,
 * or adopted from a plan that was set outside billing). When an entitlement ends, the member moves to the
 * highest one that is left, or to the free plan. Every change goes through `ctx.users.setTier`.
 */
import { type Tier, BRAND, planFor, tierRank } from '@guild/shared';
import {
  type AdminGrant,
  type AdminMembership,
  type AdminSubscription,
  type BillingAvailability,
  type BillingInterval,
  type CodeListStatus,
  type CodeRedemption,
  type CodeStatus,
  type GrantSource,
  type InviteCode,
  type Membership,
  type MembershipGrant,
  type MembershipSource,
  type MembershipSubscription,
  type PaidTier,
  type PlanPrice,
  type PriceReport,
  type StaffRef,
  type SubscriptionStatus,
  BILLING_INTERVALS,
  ENTITLING_SUBSCRIPTION_STATUSES,
  PAID_TIERS,
  SUBSCRIPTION_STATUSES,
} from '@guild/shared/billing';
import { randomInt } from 'node:crypto';
import { type Ctx, type Logger, type User, AppError, isoFromNow, newId, nowIso } from '../../core/index.ts';
import { type PriceSlot, createPriceBook } from './prices.ts';
import { type StripeClient, type StripeSubscription, periodEndOf, priceIdOf } from './stripe.ts';

const DAY_MS = 24 * 60 * 60 * 1000;
const HOUR_MS = 60 * 60 * 1000;
/**
 * How long a sign-up keeps a use of its invite code reserved while the account is being created. Long enough
 * for the slowest password hash, short enough that a sign-up that failed gives the use back almost at once.
 */
const CODE_HOLD_MS = 2 * 60_000;
const ENTITLING_SQL = ENTITLING_SUBSCRIPTION_STATUSES.map((status) => `'${status}'`).join(', ');

export interface SubscriptionRow {
  id: string;
  user_id: string;
  stripe_subscription_id: string;
  stripe_customer_id: string;
  price_id: string;
  tier: PaidTier;
  interval: BillingInterval;
  status: SubscriptionStatus;
  current_period_end: string | null;
  cancel_at: string | null;
  cancel_at_period_end: number;
  payment_failed_at: string | null;
  ended_at: string | null;
  provider_event_at: number;
  checked_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface GrantRow {
  id: string;
  user_id: string;
  tier: PaidTier;
  source: GrantSource;
  code_id: string | null;
  granted_by: string | null;
  note: string;
  ends_at: string | null;
  ended_at: string | null;
  revoked_at: string | null;
  created_at: string;
}

export interface CodeRow {
  id: string;
  code: string;
  tier: Tier;
  duration_days: number | null;
  max_uses: number | null;
  uses: number;
  expires_at: string | null;
  note: string;
  disabled_at: string | null;
  created_by: string | null;
  created_at: string;
}

const SUBSCRIPTION_COLUMNS =
  'id, user_id, stripe_subscription_id, stripe_customer_id, price_id, tier, interval, status, current_period_end, cancel_at, ' +
  'cancel_at_period_end, payment_failed_at, ended_at, provider_event_at, checked_at, created_at, updated_at';
const GRANT_COLUMNS = 'id, user_id, tier, source, code_id, granted_by, note, ends_at, ended_at, revoked_at, created_at';
const CODE_COLUMNS = 'id, code, tier, duration_days, max_uses, uses, expires_at, note, disabled_at, created_by, created_at';

/** Something that entitles a member to a paid plan. */
interface Entitlement {
  tier: PaidTier;
  kind: 'subscription' | GrantSource;
  /** when it is scheduled to end; null when no end is scheduled */
  endsAtMs: number | null;
}

/** Why a code cannot be used; the caller words the message for its audience (a visitor joining, or a member). */
export type CodeProblem = 'unknown' | 'disabled' | 'expired' | 'used_up';

export interface PlanChoice {
  tier: PaidTier;
  interval: BillingInterval;
}

const iso = (ms: number): string => new Date(ms).toISOString();
const isoOfSeconds = (seconds: number | null | undefined): string | null => (typeof seconds === 'number' ? iso(seconds * 1000) : null);
const isEntitling = (status: string): boolean => (ENTITLING_SUBSCRIPTION_STATUSES as readonly string[]).includes(status);
const higher = (a: Tier, b: Tier): Tier => (tierRank(a) >= tierRank(b) ? a : b);

export function codeStatusOf(row: Pick<CodeRow, 'disabled_at' | 'expires_at' | 'max_uses' | 'uses'>, nowMs: number = Date.now()): CodeStatus {
  if (row.disabled_at !== null) return 'disabled';
  if (row.expires_at !== null && Date.parse(row.expires_at) <= nowMs) return 'expired';
  if (row.max_uses !== null && row.uses >= row.max_uses) return 'used_up';
  return 'active';
}

/** No look-alike characters (0/O, 1/I/L), so a code survives being read out or typed from a screenshot. */
const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

export type BillingService = ReturnType<typeof createBillingService>;

/** How a webhook about a subscription relates to what is already stored for it. */
export type EventOrder = 'first' | 'newer' | 'same_second' | 'older';

export function createBillingService(ctx: Ctx, log: Logger, stripe: StripeClient | null = null) {
  const { db, users, config, realtime, bus } = ctx;

  // -------------------------------------------------------------------------
  // Prices
  // -------------------------------------------------------------------------

  const priceTable = (): PriceSlot[] => [
    { priceId: config.stripe.prices.proMonthly, tier: 'pro', interval: 'month', variable: 'STRIPE_PRICE_PRO_MONTHLY' },
    { priceId: config.stripe.prices.proYearly, tier: 'pro', interval: 'year', variable: 'STRIPE_PRICE_PRO_YEARLY' },
    { priceId: config.stripe.prices.eliteMonthly, tier: 'elite', interval: 'month', variable: 'STRIPE_PRICE_ELITE_MONTHLY' },
    { priceId: config.stripe.prices.eliteYearly, tier: 'elite', interval: 'year', variable: 'STRIPE_PRICE_ELITE_YEARLY' },
  ];

  /** The amounts Stripe charges for those prices, read from Stripe itself. */
  const priceBook = createPriceBook(priceTable, stripe, log);

  const priceFor = (tier: PaidTier, interval: BillingInterval): string | null =>
    priceTable().find((entry) => entry.tier === tier && entry.interval === interval)?.priceId ?? null;

  const planOfPrice = (priceId: string | null): PlanChoice | null => {
    if (!priceId) return null;
    const entry = priceTable().find((candidate) => candidate.priceId === priceId);
    return entry ? { tier: entry.tier, interval: entry.interval } : null;
  };

  /** Card payments can be taken: there is a secret key and at least one price to sell. */
  const isConfigured = (): boolean => config.stripe.secretKey !== null && priceTable().some((entry) => entry.priceId !== null);

  // -------------------------------------------------------------------------
  // Customers
  // -------------------------------------------------------------------------

  const customerIdOf = (userId: string): string | null =>
    db.get<{ stripe_customer_id: string }>('SELECT stripe_customer_id FROM billing_customers WHERE user_id = ?', userId)?.stripe_customer_id ?? null;

  const userIdOfCustomer = (customerId: string): string | null =>
    db.get<{ user_id: string }>('SELECT user_id FROM billing_customers WHERE stripe_customer_id = ?', customerId)?.user_id ?? null;

  const linkCustomer = (userId: string, customerId: string): void => {
    const owner = userIdOfCustomer(customerId);
    if (owner === userId) return;
    if (owner !== null) {
      log.warn('A billing customer is already linked to another member; keeping the existing link', { userId, owner });
      return;
    }
    db.run(
      `INSERT INTO billing_customers (user_id, stripe_customer_id, created_at) VALUES (?, ?, ?)
       ON CONFLICT (user_id) DO UPDATE SET stripe_customer_id = excluded.stripe_customer_id`,
      userId,
      customerId,
      nowIso(),
    );
  };

  // -------------------------------------------------------------------------
  // Entitlements
  // -------------------------------------------------------------------------

  const subscriptionsOf = (userId: string): SubscriptionRow[] =>
    db.all<SubscriptionRow>(`SELECT ${SUBSCRIPTION_COLUMNS} FROM billing_subscriptions WHERE user_id = ? ORDER BY id DESC`, userId);

  const activeGrantsOf = (userId: string, atIso: string): GrantRow[] =>
    db.all<GrantRow>(
      `SELECT ${GRANT_COLUMNS} FROM billing_grants
        WHERE user_id = ? AND revoked_at IS NULL AND (ends_at IS NULL OR ends_at > ?)
        ORDER BY id DESC`,
      userId,
      atIso,
    );

  /** When a subscription is scheduled to stop (the member cancelled); null while it keeps renewing. */
  const scheduledEndOf = (row: SubscriptionRow): string | null => row.cancel_at ?? (row.cancel_at_period_end === 1 ? row.current_period_end : null);

  /**
   * What the member is entitled to at `atMs`. With `projected`, a cancelled subscription counts only until its
   * scheduled end (for answering "what happens next"); without it, a subscription counts until the provider
   * reports that it ended, so a late webhook never takes a paid plan away early.
   */
  const entitlementsOf = (userId: string, atMs: number, projected: boolean): Entitlement[] => {
    const out: Entitlement[] = [];
    for (const row of subscriptionsOf(userId)) {
      if (!isEntitling(row.status)) continue;
      const end = scheduledEndOf(row);
      const endsAtMs = end === null ? null : Date.parse(end);
      if (projected && endsAtMs !== null && endsAtMs <= atMs) continue;
      out.push({ tier: row.tier, kind: 'subscription', endsAtMs });
    }
    for (const row of activeGrantsOf(userId, iso(atMs))) {
      out.push({ tier: row.tier, kind: row.source, endsAtMs: row.ends_at === null ? null : Date.parse(row.ends_at) });
    }
    return out;
  };

  const entitledTier = (userId: string, atMs: number = Date.now(), projected = false): Tier =>
    entitlementsOf(userId, atMs, projected).reduce<Tier>((best, entitlement) => higher(best, entitlement.tier), 'free');

  // True while this module itself is changing a tier, so its own `tier.changed` is not mistaken for an outside one.
  let applying = false;
  const isApplying = (): boolean => applying;

  /** Moves the member to the plan they are entitled to. Returns the member (unchanged when nothing had to move). */
  const reconcile = (userId: string, reason: string): User | null => {
    const user = users.getById(userId);
    if (!user) return null;
    const entitled = entitledTier(userId);
    if (entitled === user.tier) return user;
    // Moving up tops the balance up to the new plan's monthly allowance; moving down leaves unspent credits alone.
    const aiCredits = tierRank(entitled) > tierRank(user.tier) ? Math.max(user.aiCredits, planFor(entitled).monthlyAiCredits) : undefined;
    applying = true;
    try {
      const updated = users.setTier(userId, entitled, { source: 'billing', aiCredits });
      log.info('membership changed', { userId, from: user.tier, to: entitled, reason });
      if (updated.aiCredits !== user.aiCredits) {
        const plan = planFor(entitled);
        bus.emit('credits.adjusted', {
          userId,
          delta: updated.aiCredits - user.aiCredits,
          balance: updated.aiCredits,
          reason: 'plan_change',
          note: `Plan changed to ${plan.name}: topped up to ${plan.monthlyAiCredits.toLocaleString('en-US')}`,
        });
      }
      return updated;
    } finally {
      applying = false;
    }
  };

  const notify = (userId: string): void => realtime.publish(userId, { type: 'billing.updated', data: {} });

  const insertGrant = (grant: {
    userId: string;
    tier: PaidTier;
    source: GrantSource;
    endsAt: string | null;
    note: string;
    codeId?: string | null;
    grantedBy?: string | null;
  }): string => {
    const id = newId();
    db.run(
      `INSERT INTO billing_grants (id, user_id, tier, source, code_id, granted_by, note, ends_at, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      id,
      grant.userId,
      grant.tier,
      grant.source,
      grant.codeId ?? null,
      grant.grantedBy ?? null,
      grant.note,
      grant.endsAt,
      nowIso(),
    );
    return id;
  };

  const hasRecords = (userId: string): boolean =>
    db.get('SELECT 1 AS found FROM billing_grants WHERE user_id = ? LIMIT 1', userId) !== undefined ||
    db.get('SELECT 1 AS found FROM billing_subscriptions WHERE user_id = ? LIMIT 1', userId) !== undefined;

  /**
   * A member can hold a paid plan that billing never recorded (the owner's account, a plan set before this
   * module existed). Before billing writes its first record for such a member, that plan is written down as an
   * open-ended grant, so a later, shorter entitlement ending never drops them below where they started.
   */
  const adoptBaseline = (userId: string): void => {
    if (hasRecords(userId)) return;
    const user = users.getById(userId);
    if (!user || user.tier === 'free') return;
    insertGrant({ userId, tier: user.tier, source: 'external', endsAt: null, note: 'The plan this member held before billing kept records' });
  };

  /**
   * Someone outside billing set the member's plan (an admin in the console, a script). Billing follows: the
   * grants in force are closed and, unless a subscription already covers the new plan, one open-ended grant
   * records it, so the next billing event does not undo the decision.
   */
  const adoptExternalChange = (userId: string, to: Tier, by: 'admin' | 'external'): void => {
    db.transaction(() => {
      const now = nowIso();
      db.run('UPDATE billing_grants SET revoked_at = ? WHERE user_id = ? AND revoked_at IS NULL AND (ends_at IS NULL OR ends_at > ?)', now, userId, now);
      if (to === 'free') return;
      const covered = subscriptionsOf(userId).some((row) => isEntitling(row.status) && tierRank(row.tier) >= tierRank(to));
      if (covered) return;
      insertGrant({
        userId,
        tier: to,
        source: by,
        endsAt: null,
        note: by === 'admin' ? 'Plan set in the admin console' : 'Plan set outside billing',
      });
    });
    notify(userId);
  };

  /** Closes the member's grants whose end date has passed and moves them to what is left. */
  const expireDue = (userId: string): boolean => {
    const now = nowIso();
    const ended = db.run(
      `UPDATE billing_grants SET ended_at = ?
        WHERE user_id = ? AND ends_at IS NOT NULL AND ends_at <= ? AND ended_at IS NULL AND revoked_at IS NULL`,
      now,
      userId,
      now,
    ).changes;
    if (ended === 0) return false;
    reconcile(userId, 'grant ended');
    notify(userId);
    return true;
  };

  /** Runs on a timer: every member with a grant that just ended is moved to the plan they still have. */
  const sweepExpiredGrants = (): number => {
    const due = db.all<{ user_id: string }>(
      `SELECT DISTINCT user_id FROM billing_grants
        WHERE ends_at IS NOT NULL AND ends_at <= ? AND ended_at IS NULL AND revoked_at IS NULL
        LIMIT 500`,
      nowIso(),
    );
    let moved = 0;
    for (const { user_id } of due) if (expireDue(user_id)) moved += 1;
    return moved;
  };

  // -------------------------------------------------------------------------
  // Subscriptions
  // -------------------------------------------------------------------------

  const subscriptionByStripeId = (stripeSubscriptionId: string): SubscriptionRow | undefined =>
    db.get<SubscriptionRow>(`SELECT ${SUBSCRIPTION_COLUMNS} FROM billing_subscriptions WHERE stripe_subscription_id = ?`, stripeSubscriptionId);

  const entitlingSubscriptionOf = (userId: string): SubscriptionRow | undefined => subscriptionsOf(userId).find((row) => isEntitling(row.status));

  /**
   * Where an event created at `eventAt` (unix seconds) stands against what is stored for the subscription.
   * The provider stamps events to the second and delivers them in no particular order, so two events of the
   * same second cannot be put in order: the caller must then ask the provider for the current state instead of
   * trusting either payload.
   */
  const orderOf = (stripeSubscriptionId: string, eventAt: number): EventOrder => {
    const existing = subscriptionByStripeId(stripeSubscriptionId);
    if (!existing) return 'first';
    if (eventAt < existing.provider_event_at) return 'older';
    return eventAt === existing.provider_event_at ? 'same_second' : 'newer';
  };

  /**
   * Writes down what the provider says about a subscription and moves the member accordingly.
   * `eventAt` (unix seconds) orders updates: one older than what is stored is ignored, because webhooks
   * can arrive out of order. Applying the same state twice changes nothing.
   */
  const applySubscription = (subscription: StripeSubscription, eventAt: number, hintedUserId?: string): { applied: boolean; userId: string | null } => {
    const existing = subscriptionByStripeId(subscription.id);
    const metadataUserId = subscription.metadata.userId;
    const userId =
      existing?.user_id ??
      (hintedUserId && users.getById(hintedUserId) ? hintedUserId : null) ??
      (metadataUserId && users.getById(metadataUserId) ? metadataUserId : null) ??
      userIdOfCustomer(subscription.customer);
    if (!userId) {
      log.warn('Ignoring a subscription that belongs to no known member', { subscription: subscription.id });
      return { applied: false, userId: null };
    }
    if (existing && eventAt < existing.provider_event_at) return { applied: false, userId };

    const metadataTier = PAID_TIERS.find((tier) => tier === subscription.metadata.tier);
    const metadataInterval = BILLING_INTERVALS.find((interval) => interval === subscription.metadata.interval);
    const priceId = priceIdOf(subscription);
    const plan: PlanChoice | null =
      planOfPrice(priceId) ??
      (existing ? { tier: existing.tier, interval: existing.interval } : null) ??
      (metadataTier && metadataInterval ? { tier: metadataTier, interval: metadataInterval } : null);
    if (!plan) {
      log.warn('Ignoring a subscription whose price matches no configured plan', { subscription: subscription.id, priceId });
      return { applied: false, userId };
    }

    const status: SubscriptionStatus = SUBSCRIPTION_STATUSES.find((known) => known === subscription.status) ?? 'incomplete';
    if (status !== subscription.status) log.warn('Unknown subscription status treated as incomplete', { status: subscription.status });
    const now = nowIso();
    const entitling = isEntitling(status);

    db.transaction(() => {
      // Before the first record of any kind: a subscription that is still incomplete must not cost the
      // member a plan they already held.
      adoptBaseline(userId);
      db.run(
        `INSERT INTO billing_subscriptions (
           id, user_id, stripe_subscription_id, stripe_customer_id, price_id, tier, interval, status, current_period_end,
           cancel_at, cancel_at_period_end, ended_at, provider_event_at, checked_at, created_at, updated_at
         ) VALUES (
           :id, :userId, :stripeId, :customerId, :priceId, :tier, :interval, :status, :periodEnd,
           :cancelAt, :cancelAtPeriodEnd, :endedAt, :eventAt, :now, :startedAt, :now
         )
         ON CONFLICT (stripe_subscription_id) DO UPDATE SET
           stripe_customer_id = excluded.stripe_customer_id,
           price_id = excluded.price_id,
           tier = excluded.tier,
           interval = excluded.interval,
           status = excluded.status,
           current_period_end = COALESCE(excluded.current_period_end, current_period_end),
           cancel_at = excluded.cancel_at,
           cancel_at_period_end = excluded.cancel_at_period_end,
           ended_at = excluded.ended_at,
           payment_failed_at = CASE WHEN excluded.ended_at IS NULL THEN payment_failed_at ELSE NULL END,
           provider_event_at = excluded.provider_event_at,
           checked_at = excluded.checked_at,
           updated_at = excluded.updated_at`,
        {
          id: newId(),
          userId,
          stripeId: subscription.id,
          customerId: subscription.customer,
          priceId: priceId ?? '',
          tier: plan.tier,
          interval: plan.interval,
          status,
          periodEnd: isoOfSeconds(periodEndOf(subscription)),
          cancelAt: isoOfSeconds(subscription.cancel_at),
          cancelAtPeriodEnd: subscription.cancel_at_period_end === true || typeof subscription.cancel_at === 'number',
          endedAt: entitling ? null : (isoOfSeconds(subscription.ended_at) ?? now),
          eventAt,
          now,
          startedAt: isoOfSeconds(subscription.start_date ?? subscription.created) ?? now,
        },
      );
      linkCustomer(userId, subscription.customer);
    });

    reconcile(userId, `subscription ${status}`);
    notify(userId);
    return { applied: true, userId };
  };

  /** The provider no longer knows this subscription: treat it as ended. */
  const endMissingSubscription = (row: SubscriptionRow): void => {
    const now = nowIso();
    db.run(
      `UPDATE billing_subscriptions SET status = 'canceled', ended_at = ?, payment_failed_at = NULL, checked_at = ?, updated_at = ? WHERE id = ?`,
      now,
      now,
      now,
      row.id,
    );
    reconcile(row.user_id, 'subscription no longer exists');
    notify(row.user_id);
  };

  /**
   * Subscriptions the provider should be asked about, because a webhook may have been lost: one whose paid
   * period ended a while ago without any word, and one that has sat at "waiting for the first payment" for a
   * while (the provider either activates it or lets it expire within a day, so silence means a missed event).
   */
  const staleSubscriptions = (limit: number): SubscriptionRow[] =>
    db.all<SubscriptionRow>(
      `SELECT ${SUBSCRIPTION_COLUMNS} FROM billing_subscriptions
        WHERE (status IN (${ENTITLING_SQL}) AND current_period_end IS NOT NULL AND current_period_end < :periodEndedBefore
               AND (checked_at IS NULL OR checked_at < :entitlingCheckedBefore))
           OR (status = 'incomplete' AND created_at > :incompleteSince
               AND (checked_at IS NULL OR checked_at < :incompleteCheckedBefore))
        ORDER BY COALESCE(checked_at, ''), id LIMIT :limit`,
      {
        periodEndedBefore: isoFromNow(-DAY_MS),
        entitlingCheckedBefore: isoFromNow(-6 * HOUR_MS),
        incompleteSince: isoFromNow(-2 * DAY_MS),
        incompleteCheckedBefore: isoFromNow(-10 * 60_000),
        limit,
      },
    );

  /**
   * Subscriptions that would keep charging a member who can no longer sign in: a suspended member's
   * subscription that still renews, and any live subscription of a closed account.
   */
  const subscriptionsToStop = (limit: number): (SubscriptionRow & { user_status: string })[] =>
    db.all<SubscriptionRow & { user_status: string }>(
      `SELECT ${SUBSCRIPTION_COLUMNS.split(', ')
        .map((column) => `s.${column}`)
        .join(', ')}, u.status AS user_status
         FROM billing_subscriptions s JOIN users u ON u.id = s.user_id
        WHERE s.status IN (${ENTITLING_SQL}) AND u.status <> 'active'
          AND (u.status = 'deleted' OR (s.cancel_at_period_end = 0 AND s.cancel_at IS NULL))
        ORDER BY s.id LIMIT ?`,
      limit,
    );

  const markChecked = (row: SubscriptionRow): void => {
    db.run('UPDATE billing_subscriptions SET checked_at = ? WHERE id = ?', nowIso(), row.id);
  };

  const resolveSubscription = (stripeSubscriptionId: string | null, customerId: string | null): SubscriptionRow | undefined => {
    if (stripeSubscriptionId) {
      const row = subscriptionByStripeId(stripeSubscriptionId);
      if (row) return row;
    }
    const userId = customerId ? userIdOfCustomer(customerId) : null;
    return userId ? entitlingSubscriptionOf(userId) : undefined;
  };

  /** A renewal payment failed. The plan stays while the provider retries; the member is told to fix the card. */
  const recordPaymentFailure = (stripeSubscriptionId: string | null, customerId: string | null): string | null => {
    const row = resolveSubscription(stripeSubscriptionId, customerId);
    if (!row) return null;
    db.run('UPDATE billing_subscriptions SET payment_failed_at = COALESCE(payment_failed_at, ?), updated_at = ? WHERE id = ?', nowIso(), nowIso(), row.id);
    realtime.publish(row.user_id, { type: 'billing.payment_failed', data: {} });
    notify(row.user_id);
    return row.user_id;
  };

  /**
   * A payment went through: clear any failure. AI credits are not refilled here: the AI module tops every
   * member up to their plan's allowance at the start of each calendar month, which is the date members are shown.
   */
  const recordPayment = (stripeSubscriptionId: string | null, customerId: string | null): string | null => {
    const row = resolveSubscription(stripeSubscriptionId, customerId);
    if (!row) return null;
    if (row.payment_failed_at !== null) db.run('UPDATE billing_subscriptions SET payment_failed_at = NULL, updated_at = ? WHERE id = ?', nowIso(), row.id);
    notify(row.user_id);
    return row.user_id;
  };

  // -------------------------------------------------------------------------
  // API shapes
  // -------------------------------------------------------------------------

  const toSubscription = (row: SubscriptionRow): MembershipSubscription => ({
    id: row.id,
    tier: row.tier,
    interval: row.interval,
    status: row.status,
    currentPeriodEnd: row.current_period_end,
    cancelAtPeriodEnd: row.cancel_at_period_end === 1,
    paymentFailed: isEntitling(row.status) && (row.payment_failed_at !== null || row.status === 'past_due'),
    startedAt: row.created_at,
  });

  const toGrant = (row: GrantRow): MembershipGrant => ({ id: row.id, tier: row.tier, source: row.source, endsAt: row.ends_at, createdAt: row.created_at });

  /** The plan and billing period can be bought right now: payments are set up and its price is fit to sell. */
  const canSell = (tier: PaidTier, interval: BillingInterval): boolean => isConfigured() && priceBook.sellable(tier, interval);

  /** What the plan cards show: the amount Stripe charges for what can be bought, the list price for what cannot. */
  const amountFor = (tier: PaidTier, interval: BillingInterval): PlanPrice | null =>
    canSell(tier, interval) ? priceBook.charged(tier, interval) : priceBook.listPrice(tier, interval);

  const availabilityFor = (userId: string): BillingAvailability => ({
    configured: isConfigured(),
    prices: {
      pro: { month: canSell('pro', 'month'), year: canSell('pro', 'year') },
      elite: { month: canSell('elite', 'month'), year: canSell('elite', 'year') },
    },
    amounts: {
      pro: { month: amountFor('pro', 'month'), year: amountFor('pro', 'year') },
      elite: { month: amountFor('elite', 'month'), year: amountFor('elite', 'year') },
    },
    portal: config.stripe.secretKey !== null && customerIdOf(userId) !== null,
  });

  const membershipOf = (user: User): Membership => {
    const now = Date.now();
    const subscriptions = subscriptionsOf(user.id);
    const current = subscriptions.find((row) => isEntitling(row.status)) ?? subscriptions[0] ?? null;
    const grants = activeGrantsOf(user.id, iso(now)).sort((a, b) => tierRank(b.tier) - tierRank(a.tier));

    // What holds the member at their current plan (or above it).
    const holding = entitlementsOf(user.id, now, false).filter((entitlement) => tierRank(entitlement.tier) >= tierRank(user.tier));
    let source: MembershipSource;
    if (user.tier === 'free') source = 'free';
    else if (holding.some((entitlement) => entitlement.kind === 'subscription')) source = 'subscription';
    else if (holding.some((entitlement) => entitlement.kind === 'admin')) source = 'grant';
    else if (holding.some((entitlement) => entitlement.kind === 'code')) source = 'code';
    else source = 'included';

    let endsAt: string | null = null;
    let tierAfterEnd: Tier | null = null;
    if (user.tier !== 'free' && holding.length > 0) {
      const ends = holding.map((entitlement) => entitlement.endsAtMs);
      if (ends.every((end): end is number => end !== null)) {
        const last = Math.max(...ends);
        endsAt = iso(last);
        tierAfterEnd = entitledTier(user.id, last, true);
      }
    }

    const renews =
      current !== null && isEntitling(current.status) && scheduledEndOf(current) === null && tierRank(current.tier) >= tierRank(user.tier)
        ? current.current_period_end
        : null;

    return {
      tier: user.tier,
      source,
      subscription: current ? toSubscription(current) : null,
      grants: grants.map(toGrant),
      renewsAt: renews,
      endsAt,
      tierAfterEnd,
      paymentIssue: current !== null && toSubscription(current).paymentFailed,
      billing: availabilityFor(user.id),
    };
  };

  const staffRefs = (ids: Iterable<string | null>): Map<string, StaffRef> => {
    const wanted = [...ids].filter((id): id is string => id !== null);
    const out = new Map<string, StaffRef>();
    for (const [id, user] of users.getMany(wanted)) out.set(id, { id, name: user.name, handle: user.handle });
    return out;
  };

  const adminMembershipOf = (user: User): AdminMembership => {
    const nowIsoValue = nowIso();
    const grantRows = db.all<GrantRow & { code: string | null }>(
      `SELECT g.id, g.user_id, g.tier, g.source, g.code_id, g.granted_by, g.note, g.ends_at, g.ended_at, g.revoked_at, g.created_at, c.code AS code
         FROM billing_grants g LEFT JOIN billing_codes c ON c.id = g.code_id
        WHERE g.user_id = ? ORDER BY g.id DESC LIMIT 100`,
      user.id,
    );
    const staff = staffRefs(grantRows.map((row) => row.granted_by));
    const grants: AdminGrant[] = grantRows.map((row) => ({
      ...toGrant(row),
      note: row.note,
      grantedBy: row.granted_by ? (staff.get(row.granted_by) ?? null) : null,
      code: row.code,
      revokedAt: row.revoked_at,
      active: row.revoked_at === null && (row.ends_at === null || row.ends_at > nowIsoValue),
    }));
    const subscriptions: AdminSubscription[] = subscriptionsOf(user.id).map((row) => ({
      ...toSubscription(row),
      stripeSubscriptionId: row.stripe_subscription_id,
      stripeCustomerId: row.stripe_customer_id,
      endedAt: row.ended_at,
    }));
    return { userId: user.id, membership: membershipOf(user), subscriptions, grants };
  };

  // -------------------------------------------------------------------------
  // Grants
  // -------------------------------------------------------------------------

  const createGrant = (input: { userId: string; tier: PaidTier; endsAt: string | null; note: string; grantedBy: string }): string => {
    const id = db.transaction(() => {
      adoptBaseline(input.userId);
      return insertGrant({ ...input, source: 'admin' });
    });
    reconcile(input.userId, 'grant by an admin');
    notify(input.userId);
    return id;
  };

  const grantById = (id: string): GrantRow | undefined => db.get<GrantRow>(`SELECT ${GRANT_COLUMNS} FROM billing_grants WHERE id = ?`, id);

  const revokeGrant = (row: GrantRow): void => {
    db.run('UPDATE billing_grants SET revoked_at = ? WHERE id = ? AND revoked_at IS NULL', nowIso(), row.id);
    reconcile(row.user_id, 'grant revoked');
    notify(row.user_id);
  };

  // -------------------------------------------------------------------------
  // Codes
  // -------------------------------------------------------------------------

  const codeById = (id: string): CodeRow | undefined => db.get<CodeRow>(`SELECT ${CODE_COLUMNS} FROM billing_codes WHERE id = ?`, id);

  const codeByText = (text: string): CodeRow | undefined => {
    const normalized = text.trim().toUpperCase();
    if (normalized === '' || normalized.length > 64) return undefined;
    return db.get<CodeRow>(`SELECT ${CODE_COLUMNS} FROM billing_codes WHERE code = ?`, normalized);
  };

  /** The code if it can be used right now, otherwise why not. */
  const usableCode = (text: string): { code: CodeRow } | { problem: CodeProblem } => {
    const row = codeByText(text);
    if (!row) return { problem: 'unknown' };
    const status = codeStatusOf(row);
    return status === 'active' ? { code: row } : { problem: status };
  };

  /**
   * Reserves one use of a code for a sign-up that is about to create its account. The check and the
   * reservation are one step, so however many people sign up with a code at the same moment, no more of them
   * get past this than the code has uses left. The use is counted for good by `redeemCode`; a sign-up that
   * fails afterwards simply never redeems, and its reservation lapses.
   */
  const holdCode = (code: CodeRow): { holdId: string } | { problem: Exclude<CodeProblem, 'unknown'> } =>
    db.transaction(() => {
      const now = nowIso();
      db.run('DELETE FROM billing_code_holds WHERE expires_at <= ?', now);
      const row = codeById(code.id);
      if (!row) return { problem: 'disabled' as const };
      const status = codeStatusOf(row);
      if (status !== 'active') return { problem: status };
      if (row.max_uses !== null) {
        const held = db.get<{ n: number }>('SELECT COUNT(*) AS n FROM billing_code_holds WHERE code_id = ?', row.id)?.n ?? 0;
        if (row.uses + held >= row.max_uses) return { problem: 'used_up' as const };
      }
      const holdId = newId();
      db.run('INSERT INTO billing_code_holds (id, code_id, expires_at, created_at) VALUES (?, ?, ?, ?)', holdId, row.id, isoFromNow(CODE_HOLD_MS), now);
      return { holdId };
    });

  const hasRedeemed = (codeId: string, userId: string): boolean =>
    db.get('SELECT 1 AS found FROM billing_code_redemptions WHERE code_id = ? AND user_id = ?', codeId, userId) !== undefined;

  /** True when the member already holds `tier` (or better) with no end in sight, so a code for it would be wasted. */
  const holdsForGood = (user: User, tier: PaidTier): boolean => {
    // A plan billing has no record of (the owner's account) is held for good as well.
    if (!hasRecords(user.id)) return tierRank(user.tier) >= tierRank(tier);
    return entitlementsOf(user.id, Date.now(), false).some((entitlement) => tierRank(entitlement.tier) >= tierRank(tier) && entitlement.endsAtMs === null);
  };

  /**
   * Uses a code for a member: counts the use (never past the limit, even when two people race for the last
   * one), remembers who used it and, for a code that carries a plan, grants that plan. Time-limited codes
   * stack: a second code starts where the member's current time-limited access ends. `holdId` is the
   * reservation a sign-up made with `holdCode`; uses reserved by other sign-ups are left for them.
   */
  const redeemCode = (
    code: CodeRow,
    userId: string,
    context: CodeRedemption['context'],
    holdId: string | null = null,
  ): { tier: PaidTier; endsAt: string | null } | null => {
    const granted = db.transaction(() => {
      const now = nowIso();
      if (holdId !== null) db.run('DELETE FROM billing_code_holds WHERE id = ?', holdId);
      const counted = db.run(
        `UPDATE billing_codes SET uses = uses + 1
          WHERE id = :id AND disabled_at IS NULL AND (expires_at IS NULL OR expires_at > :now)
            AND (max_uses IS NULL
                 OR uses + (SELECT COUNT(*) FROM billing_code_holds WHERE code_id = :id AND expires_at > :now) < max_uses)`,
        { id: code.id, now },
      );
      if (counted.changes === 0) throw AppError.conflict('That code has just run out of uses');
      const recorded = db.run(
        'INSERT OR IGNORE INTO billing_code_redemptions (id, code_id, user_id, context, created_at) VALUES (?, ?, ?, ?, ?)',
        newId(),
        code.id,
        userId,
        context,
        now,
      );
      if (recorded.changes === 0) throw AppError.conflict('You have already used this code');
      if (code.tier === 'free') return null;

      adoptBaseline(userId);
      let endsAt: string | null = null;
      if (code.duration_days !== null) {
        const tier = code.tier;
        const runningUntil = activeGrantsOf(userId, now)
          .filter((grant) => grant.ends_at !== null && tierRank(grant.tier) >= tierRank(tier))
          .reduce((latest, grant) => Math.max(latest, Date.parse(grant.ends_at ?? now)), Date.now());
        endsAt = iso(runningUntil + code.duration_days * DAY_MS);
      }
      insertGrant({ userId, tier: code.tier, source: 'code', endsAt, note: `Code ${code.code}`, codeId: code.id });
      return { tier: code.tier, endsAt };
    });
    if (granted) {
      reconcile(userId, `code ${code.code}`);
      notify(userId);
    }
    return granted;
  };

  const generateCode = (): string => {
    const prefix = BRAND.shortName.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8) || 'JOIN';
    for (let attempt = 0; attempt < 20; attempt++) {
      let body = '';
      for (let i = 0; i < 8; i++) body += CODE_ALPHABET[randomInt(CODE_ALPHABET.length)];
      const candidate = `${prefix}-${body.slice(0, 4)}-${body.slice(4)}`;
      if (!codeByText(candidate)) return candidate;
    }
    throw new Error('Could not generate a unique code');
  };

  const createCode = (input: {
    code?: string;
    tier: Tier;
    durationDays: number | null;
    maxUses: number | null;
    expiresAt: string | null;
    note: string;
    createdBy: string | null;
  }): CodeRow => {
    const code = input.code ?? generateCode();
    const id = newId();
    const inserted = db.run(
      `INSERT OR IGNORE INTO billing_codes (id, code, tier, duration_days, max_uses, expires_at, note, created_by, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      id,
      code,
      input.tier,
      // A plain invitation grants no plan, so it has nothing to time-limit.
      input.tier === 'free' ? null : input.durationDays,
      input.maxUses,
      input.expiresAt,
      input.note,
      input.createdBy,
      nowIso(),
    );
    if (inserted.changes === 0) throw AppError.fieldConflict('code', 'That code already exists');
    const row = codeById(id);
    if (!row) throw new Error('The new code could not be read back');
    return row;
  };

  const updateCode = (row: CodeRow, patch: { disabled?: boolean; maxUses?: number | null; expiresAt?: string | null; note?: string }): CodeRow => {
    db.run(
      'UPDATE billing_codes SET disabled_at = ?, max_uses = ?, expires_at = ?, note = ? WHERE id = ?',
      patch.disabled === undefined ? row.disabled_at : patch.disabled ? (row.disabled_at ?? nowIso()) : null,
      patch.maxUses === undefined ? row.max_uses : patch.maxUses,
      patch.expiresAt === undefined ? row.expires_at : patch.expiresAt,
      patch.note ?? row.note,
      row.id,
    );
    return codeById(row.id) ?? row;
  };

  const deleteCode = (row: CodeRow): void => {
    db.run('DELETE FROM billing_codes WHERE id = ?', row.id);
  };

  const toInviteCodes = (rows: CodeRow[]): InviteCode[] => {
    const staff = staffRefs(rows.map((row) => row.created_by));
    return rows.map((row) => ({
      id: row.id,
      code: row.code,
      tier: row.tier,
      durationDays: row.duration_days,
      maxUses: row.max_uses,
      uses: row.uses,
      expiresAt: row.expires_at,
      note: row.note,
      status: codeStatusOf(row),
      createdBy: row.created_by ? (staff.get(row.created_by) ?? null) : null,
      createdAt: row.created_at,
    }));
  };

  const STATUS_FILTERS: Record<CodeListStatus, string> = {
    all: '1 = 1',
    active: 'disabled_at IS NULL AND (expires_at IS NULL OR expires_at > :now) AND (max_uses IS NULL OR uses < max_uses)',
    disabled: 'disabled_at IS NOT NULL',
    expired: 'disabled_at IS NULL AND expires_at IS NOT NULL AND expires_at <= :now',
    used_up: 'disabled_at IS NULL AND (expires_at IS NULL OR expires_at > :now) AND max_uses IS NOT NULL AND uses >= max_uses',
  };

  const listCodes = (filter: { status: CodeListStatus; q: string; before: string | null; limit: number }): CodeRow[] =>
    db.all<CodeRow>(
      `SELECT ${CODE_COLUMNS} FROM billing_codes
        WHERE (${STATUS_FILTERS[filter.status]})
          AND (:q = '' OR instr(code, upper(:q)) > 0 OR instr(lower(note), lower(:q)) > 0)
          AND (:before IS NULL OR id < :before)
          AND :now IS NOT NULL
        ORDER BY id DESC LIMIT :limit`,
      { q: filter.q, before: filter.before, now: nowIso(), limit: filter.limit },
    );

  const redemptionsOf = (codeId: string): CodeRedemption[] => {
    const rows = db.all<{ id: string; user_id: string | null; context: CodeRedemption['context']; created_at: string }>(
      'SELECT id, user_id, context, created_at FROM billing_code_redemptions WHERE code_id = ? ORDER BY id DESC LIMIT 200',
      codeId,
    );
    const people = staffRefs(rows.map((row) => row.user_id));
    return rows.map((row) => ({
      id: row.id,
      user: row.user_id ? (people.get(row.user_id) ?? null) : null,
      context: row.context,
      redeemedAt: row.created_at,
    }));
  };

  // -------------------------------------------------------------------------
  // Counters for the admin overview
  // -------------------------------------------------------------------------

  const counters = (): Record<string, number> => {
    const now = nowIso();
    const count = (sql: string, ...params: string[]): number => db.get<{ n: number }>(sql, ...params)?.n ?? 0;
    return {
      activeSubscriptions: count(`SELECT COUNT(*) AS n FROM billing_subscriptions WHERE status IN (${ENTITLING_SQL})`),
      paymentIssues: count(
        `SELECT COUNT(*) AS n FROM billing_subscriptions WHERE status IN (${ENTITLING_SQL}) AND (payment_failed_at IS NOT NULL OR status = 'past_due')`,
      ),
      activeGrants: count('SELECT COUNT(*) AS n FROM billing_grants WHERE revoked_at IS NULL AND (ends_at IS NULL OR ends_at > ?)', now),
      activeCodes: count(
        'SELECT COUNT(*) AS n FROM billing_codes WHERE disabled_at IS NULL AND (expires_at IS NULL OR expires_at > ?) AND (max_uses IS NULL OR uses < max_uses)',
        now,
      ),
      codeRedemptions: count('SELECT COUNT(*) AS n FROM billing_code_redemptions'),
      // Configured prices that disagree with the pricing pages or cannot be sold; see GET /api/billing/prices.
      pricesNeedingAttention: priceBook.problemCount(),
    };
  };

  const priceReport = (): PriceReport => priceBook.report(isConfigured());

  return {
    isConfigured,
    priceFor,
    canSell,
    pricesReady: priceBook.ready,
    priceReport,
    orderOf,
    subscriptionsToStop,
    holdCode,
    customerIdOf,
    linkCustomer,
    isApplying,
    adoptExternalChange,
    expireDue,
    sweepExpiredGrants,
    subscriptionByStripeId,
    entitlingSubscriptionOf,
    applySubscription,
    endMissingSubscription,
    staleSubscriptions,
    markChecked,
    recordPaymentFailure,
    recordPayment,
    membershipOf,
    adminMembershipOf,
    createGrant,
    grantById,
    revokeGrant,
    codeById,
    usableCode,
    hasRedeemed,
    holdsForGood,
    redeemCode,
    createCode,
    updateCode,
    deleteCode,
    toInviteCodes,
    listCodes,
    redemptionsOf,
    counters,
  };
}
