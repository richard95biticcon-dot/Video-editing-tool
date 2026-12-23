import { z } from 'zod';
import { TIERS, type Tier } from './core.ts';

/**
 * Membership and billing contract.
 *
 * Member endpoints
 *   GET    /api/billing/membership                               -> Membership
 *   POST   /api/billing/checkout          CheckoutInput          -> BillingRedirect   (Stripe Checkout)
 *   POST   /api/billing/checkout/confirm  ConfirmCheckoutInput   -> Membership        (after returning from Checkout)
 *   POST   /api/billing/portal                                   -> BillingRedirect   (Stripe customer portal)
 *   POST   /api/billing/redeem            RedeemCodeInput        -> RedeemResult
 *
 * Stripe
 *   POST   /api/billing/webhook           raw Stripe event, verified by its signature -> WebhookAck
 *
 * Admin endpoints (role: admin)
 *   GET    /api/billing/codes             CodeListQuery          -> Page<InviteCode>
 *   POST   /api/billing/codes             CreateCodeInput        -> InviteCode
 *   PATCH  /api/billing/codes/:id         UpdateCodeInput        -> InviteCode
 *   DELETE /api/billing/codes/:id                                -> { }               (only a code nobody has used)
 *   GET    /api/billing/codes/:id/redemptions                    -> CodeRedemption[]
 *   GET    /api/billing/members/:userId                          -> AdminMembership
 *   POST   /api/billing/grants            CreateGrantInput       -> AdminMembership
 *   DELETE /api/billing/grants/:id                               -> AdminMembership
 *
 * When Stripe is not configured, checkout, confirm, portal and the webhook answer `billing_not_configured`
 * (503). Codes and grants work without Stripe. Every tier change is announced as `tier.changed`.
 *
 * A member who cannot sign in cannot cancel, so the server does it: within a minute of a suspension the
 * member's subscription is set to end with the period already paid for, and the subscription of a closed
 * account (`user.deleted`) is cancelled at once. Both are written to the audit log, as is a failure to do so.
 */

// ---------------------------------------------------------------------------
// Plans that can be bought
// ---------------------------------------------------------------------------

export const PAID_TIERS = ['pro', 'elite'] as const;
export type PaidTier = (typeof PAID_TIERS)[number];

export const BILLING_INTERVALS = ['month', 'year'] as const;
export type BillingInterval = (typeof BILLING_INTERVALS)[number];

export const isPaidTier = (tier: Tier): tier is PaidTier => tier !== 'free';

export const CheckoutSchema = z.object({
  tier: z.enum(PAID_TIERS, 'Choose the Pro or the Elite plan'),
  interval: z.enum(BILLING_INTERVALS, 'Choose monthly or yearly billing').default('month'),
});
export type CheckoutInput = z.input<typeof CheckoutSchema>;

export const ConfirmCheckoutSchema = z.object({
  sessionId: z.string().trim().min(8, 'That checkout session is not valid').max(200, 'That checkout session is not valid'),
});
export type ConfirmCheckoutInput = z.input<typeof ConfirmCheckoutSchema>;

/** A page on the payment provider to send the member to. */
export interface BillingRedirect {
  url: string;
}

export interface WebhookAck {
  received: true;
  /** true when this event id had been processed before and was skipped */
  duplicate: boolean;
}

// ---------------------------------------------------------------------------
// Membership
// ---------------------------------------------------------------------------

export const SUBSCRIPTION_STATUSES = [
  'incomplete',
  'incomplete_expired',
  'trialing',
  'active',
  'past_due',
  'canceled',
  'unpaid',
  'paused',
] as const;
export type SubscriptionStatus = (typeof SUBSCRIPTION_STATUSES)[number];

/** Statuses during which the member keeps the plan they pay for (`past_due` is the provider's retry window). */
export const ENTITLING_SUBSCRIPTION_STATUSES: ReadonlyArray<SubscriptionStatus> = ['trialing', 'active', 'past_due'];

export interface MembershipSubscription {
  id: string;
  tier: PaidTier;
  interval: BillingInterval;
  status: SubscriptionStatus;
  /** end of the period that is paid for; null until the provider reports it */
  currentPeriodEnd: string | null;
  /** the member cancelled: the plan stays until `currentPeriodEnd` and is not renewed */
  cancelAtPeriodEnd: boolean;
  /** the latest payment attempt failed and has not been recovered yet */
  paymentFailed: boolean;
  startedAt: string;
}

/** Where a grant came from: an admin, a redeemed code, or a plan that was set outside billing. */
export const GRANT_SOURCES = ['admin', 'code', 'external'] as const;
export type GrantSource = (typeof GRANT_SOURCES)[number];

export interface MembershipGrant {
  id: string;
  tier: PaidTier;
  source: GrantSource;
  /** null when the grant has no end date */
  endsAt: string | null;
  createdAt: string;
}

/**
 * What the member's current plan rests on:
 * `free` no paid plan, `subscription` a paid subscription, `grant` given by an admin, `code` a redeemed code,
 * `included` set on the account itself (for example the owner of the platform).
 */
export type MembershipSource = 'free' | 'subscription' | 'grant' | 'code' | 'included';

/** An amount of money as a buyer reads it: whole currency units (49, or 39.5) and a lower-case ISO currency code. */
export interface PlanPrice {
  amount: number;
  currency: string;
}

export interface BillingAvailability {
  /** card payments are set up on this server */
  configured: boolean;
  /** which plan and billing period combinations can be bought right now */
  prices: Record<PaidTier, Record<BillingInterval, boolean>>;
  /**
   * What to show as the price of each plan and billing period. For a combination that can be bought it is the
   * amount the payment provider charges, read from the provider itself, or null while that could not be read
   * (show no figure then). For one that cannot be bought it is the list price from PLANS.
   */
  amounts: Record<PaidTier, Record<BillingInterval, PlanPrice | null>>;
  /** the member has a billing account that can be managed in the customer portal */
  portal: boolean;
}

export interface Membership {
  tier: Tier;
  source: MembershipSource;
  /** the subscription that matters right now: the active one, otherwise the most recent */
  subscription: MembershipSubscription | null;
  /** grants that are in force, highest plan first */
  grants: MembershipGrant[];
  /** when the subscription renews; null when it does not */
  renewsAt: string | null;
  /** when the current plan ends; null when no end is scheduled */
  endsAt: string | null;
  /** the plan the member moves to at `endsAt`; null when `endsAt` is null */
  tierAfterEnd: Tier | null;
  /** a payment failed and access is at risk until the payment method is fixed */
  paymentIssue: boolean;
  billing: BillingAvailability;
}

// ---------------------------------------------------------------------------
// Invite and upgrade codes
// ---------------------------------------------------------------------------

export const CODE_RE = /^[A-Z0-9](?:[A-Z0-9-]{2,38})[A-Z0-9]$/;

/** Codes are case-insensitive: they are stored and compared in upper case. */
export const CodeSchema = z
  .string()
  .trim()
  .toUpperCase()
  .regex(CODE_RE, 'Use 4-40 letters, numbers or dashes');

export const RedeemCodeSchema = z.object({
  code: z.string().trim().toUpperCase().min(1, 'Enter your code').max(64, 'That code is not valid'),
});
export type RedeemCodeInput = z.input<typeof RedeemCodeSchema>;

export interface RedeemResult {
  membership: Membership;
  granted: { tier: PaidTier; endsAt: string | null };
}

export const CODE_STATUSES = ['active', 'disabled', 'expired', 'used_up'] as const;
export type CodeStatus = (typeof CODE_STATUSES)[number];

export interface StaffRef {
  id: string;
  name: string;
  handle: string;
}

export interface InviteCode {
  id: string;
  code: string;
  /** the plan the code grants; `free` is a plain invitation that lets someone join without changing their plan */
  tier: Tier;
  /** how many days the granted plan lasts; null means it has no end date */
  durationDays: number | null;
  /** null means unlimited */
  maxUses: number | null;
  uses: number;
  /** after this moment the code can no longer be used; null means it never expires */
  expiresAt: string | null;
  note: string;
  status: CodeStatus;
  createdBy: StaffRef | null;
  createdAt: string;
}

const FutureDateSchema = z.iso
  .datetime({ offset: true, error: 'Use a valid date' })
  .refine((value) => Date.parse(value) > Date.now(), 'Choose a date in the future');

export const CreateCodeSchema = z.object({
  /** generated when omitted */
  code: CodeSchema.optional(),
  tier: z.enum(TIERS, 'Choose what the code grants').default('free'),
  durationDays: z.number('Enter a number of days').int('Use whole days').min(1, 'Use at least 1 day').max(3650, 'Use 3,650 days or fewer').nullable().default(null),
  maxUses: z.number('Enter a number').int('Use a whole number').min(1, 'Allow at least 1 use').max(100_000, 'Use 100,000 or fewer').nullable().default(null),
  expiresAt: FutureDateSchema.nullable().default(null),
  note: z.string().trim().max(200, 'Use 200 characters or fewer').default(''),
});
export type CreateCodeInput = z.input<typeof CreateCodeSchema>;

export const UpdateCodeSchema = z.object({
  disabled: z.boolean().optional(),
  maxUses: z.number('Enter a number').int('Use a whole number').min(1, 'Allow at least 1 use').max(100_000, 'Use 100,000 or fewer').nullable().optional(),
  expiresAt: FutureDateSchema.nullable().optional(),
  note: z.string().trim().max(200, 'Use 200 characters or fewer').optional(),
});
export type UpdateCodeInput = z.input<typeof UpdateCodeSchema>;

export const CODE_LIST_STATUSES = ['all', ...CODE_STATUSES] as const;
export type CodeListStatus = (typeof CODE_LIST_STATUSES)[number];

export interface CodeListQuery {
  status?: CodeListStatus;
  /** matches the code or its note */
  q?: string;
  cursor?: string;
  limit?: number;
}

export interface CodeRedemption {
  id: string;
  user: StaffRef | null;
  /** `registration` when the code was used to join, `redeem` when an existing member entered it */
  context: 'registration' | 'redeem';
  redeemedAt: string;
}

// ---------------------------------------------------------------------------
// Admin: one member's membership, manual grants
// ---------------------------------------------------------------------------

export const CreateGrantSchema = z.object({
  userId: z.string().trim().min(1, 'Choose a member').max(64),
  tier: z.enum(PAID_TIERS, 'Choose the Pro or the Elite plan'),
  /** null grants the plan without an end date */
  endsAt: FutureDateSchema.nullable().default(null),
  note: z.string().trim().max(300, 'Use 300 characters or fewer').default(''),
});
export type CreateGrantInput = z.input<typeof CreateGrantSchema>;

export interface AdminGrant extends MembershipGrant {
  note: string;
  grantedBy: StaffRef | null;
  /** the code that produced the grant, when `source` is `code` */
  code: string | null;
  revokedAt: string | null;
  /** in force right now */
  active: boolean;
}

export interface AdminSubscription extends MembershipSubscription {
  /** the provider's ids, for looking the subscription up in the Stripe dashboard */
  stripeSubscriptionId: string;
  stripeCustomerId: string;
  endedAt: string | null;
}

export interface AdminMembership {
  userId: string;
  membership: Membership;
  /** every subscription the member has had, newest first */
  subscriptions: AdminSubscription[];
  /** every grant, newest first, including ended and revoked ones */
  grants: AdminGrant[];
}

// ---------------------------------------------------------------------------
// Admin: the prices members are shown against the prices they are charged
// ---------------------------------------------------------------------------

export interface PriceCheck {
  tier: PaidTier;
  interval: BillingInterval;
  /** the server variable that names the Stripe price, e.g. STRIPE_PRICE_PRO_MONTHLY */
  variable: string;
  /** a Stripe price id is set for this plan and billing period */
  configured: boolean;
  /** the list price from PLANS, which the public pricing pages show */
  list: PlanPrice;
  /** what Stripe charges; null when no price is set or it could not be read */
  charged: PlanPrice | null;
  /** false when the price is set but must not be sold as it is (it could not be found, or bills on another schedule) */
  sellable: boolean;
  /** plain sentences for the operator; empty when the list price and the charged price agree */
  problems: string[];
}

export interface PriceReport {
  /** card payments are set up on this server */
  configured: boolean;
  /** when the prices were last read from Stripe; null when they have not been read (or there is nothing to read) */
  checkedAt: string | null;
  prices: PriceCheck[];
}
