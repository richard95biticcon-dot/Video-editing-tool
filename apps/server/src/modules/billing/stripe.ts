/**
 * The Stripe REST API, spoken with plain `fetch` (no SDK, so the server bundle stays dependency-free), and the
 * verification of webhook signatures with node:crypto.
 */
import { createHmac, timingSafeEqual } from 'node:crypto';
import { z } from 'zod';

export const STRIPE_API_BASE = 'https://api.stripe.com/v1';
/** How far a webhook's timestamp may be from this server's clock, in seconds (Stripe's own default). */
export const SIGNATURE_TOLERANCE_SECONDS = 300;
const REQUEST_TIMEOUT_MS = 20_000;

// ---------------------------------------------------------------------------
// Webhook signatures
// ---------------------------------------------------------------------------

export type SignatureFailure = 'missing' | 'malformed' | 'stale' | 'mismatch';

export type SignatureCheck = { valid: true } | { valid: false; reason: SignatureFailure };

/**
 * Checks a `Stripe-Signature` header (`t=<unix seconds>,v1=<hex hmac>[,v1=...]`) against the raw request body.
 * The signed text is `<t>.<raw body>`, keyed with the endpoint's signing secret (HMAC-SHA256). Every `v1`
 * candidate is compared in constant time, and a timestamp outside the tolerance is refused so a captured
 * request cannot be replayed later.
 */
export function verifyStripeSignature(
  rawBody: string,
  header: string | undefined,
  secret: string,
  nowMs: number = Date.now(),
  toleranceSeconds: number = SIGNATURE_TOLERANCE_SECONDS,
): SignatureCheck {
  if (!header) return { valid: false, reason: 'missing' };

  let timestamp: string | null = null;
  const candidates: string[] = [];
  for (const part of header.split(',')) {
    const separator = part.indexOf('=');
    if (separator === -1) continue;
    const key = part.slice(0, separator).trim();
    const value = part.slice(separator + 1).trim();
    if (key === 't') timestamp = value;
    else if (key === 'v1') candidates.push(value);
  }
  if (timestamp === null || !/^\d{1,12}$/.test(timestamp) || candidates.length === 0) return { valid: false, reason: 'malformed' };

  const expected = createHmac('sha256', secret).update(`${timestamp}.${rawBody}`, 'utf8').digest();
  let matched = false;
  for (const candidate of candidates) {
    if (!/^[0-9a-f]{64}$/i.test(candidate)) continue;
    // Both buffers are 32 bytes here, which timingSafeEqual requires. Keep checking the rest either way,
    // so the time taken does not depend on which candidate matched.
    if (timingSafeEqual(expected, Buffer.from(candidate, 'hex'))) matched = true;
  }
  if (!matched) return { valid: false, reason: 'mismatch' };

  if (Math.abs(Math.floor(nowMs / 1000) - Number(timestamp)) > toleranceSeconds) return { valid: false, reason: 'stale' };
  return { valid: true };
}

// ---------------------------------------------------------------------------
// Objects (only the fields this server reads)
// ---------------------------------------------------------------------------

/** An "expandable" reference: Stripe sends either the id or the whole object. */
const RefSchema = z.union([z.string(), z.object({ id: z.string() })]).transform((value) => (typeof value === 'string' ? value : value.id));

const MetadataSchema = z
  .record(z.string(), z.string())
  .nullish()
  .transform((value) => value ?? {});

export const StripeEventSchema = z.object({
  id: z.string().min(1).max(255),
  type: z.string().min(1).max(100),
  /** unix seconds */
  created: z.number().int().nonnegative(),
  data: z.object({ object: z.unknown() }),
});
export type StripeEvent = z.infer<typeof StripeEventSchema>;

export const StripeSubscriptionSchema = z.object({
  id: z.string().min(1),
  customer: RefSchema,
  status: z.string(),
  cancel_at_period_end: z.boolean().nullish(),
  cancel_at: z.number().nullish(),
  ended_at: z.number().nullish(),
  /** on the subscription itself in older API versions, on each item in newer ones */
  current_period_end: z.number().nullish(),
  start_date: z.number().nullish(),
  created: z.number().nullish(),
  metadata: MetadataSchema,
  items: z
    .object({
      data: z.array(
        z.object({
          current_period_end: z.number().nullish(),
          price: z.object({ id: z.string() }).nullish(),
        }),
      ),
    })
    .nullish(),
});
export type StripeSubscription = z.infer<typeof StripeSubscriptionSchema>;

export const StripeCheckoutSessionSchema = z.object({
  id: z.string().min(1),
  url: z.string().nullish(),
  mode: z.string().nullish(),
  status: z.string().nullish(),
  client_reference_id: z.string().nullish(),
  customer: RefSchema.nullish(),
  subscription: RefSchema.nullish(),
  metadata: MetadataSchema,
});
export type StripeCheckoutSession = z.infer<typeof StripeCheckoutSessionSchema>;

export const StripeInvoiceSchema = z.object({
  id: z.string().nullish(),
  customer: RefSchema.nullish(),
  billing_reason: z.string().nullish(),
  /** older API versions */
  subscription: RefSchema.nullish(),
  /** newer API versions */
  parent: z
    .object({ subscription_details: z.object({ subscription: RefSchema.nullish() }).nullish() })
    .nullish(),
});
export type StripeInvoice = z.infer<typeof StripeInvoiceSchema>;

const StripePortalSessionSchema = z.object({ url: z.string() });

export const StripePriceSchema = z.object({
  id: z.string().min(1),
  active: z.boolean().nullish(),
  currency: z.string().min(3).max(3),
  /** in the currency's smallest unit; null for a price that is not one fixed amount (tiered or metered) */
  unit_amount: z.number().nullish(),
  recurring: z.object({ interval: z.string(), interval_count: z.number().nullish() }).nullish(),
});
export type StripePrice = z.infer<typeof StripePriceSchema>;

/** Currencies Stripe counts in whole units: their `unit_amount` is already the amount a buyer reads. */
const ZERO_DECIMAL_CURRENCIES = new Set(['bif', 'clp', 'djf', 'gnf', 'jpy', 'kmf', 'krw', 'mga', 'pyg', 'rwf', 'ugx', 'vnd', 'vuv', 'xaf', 'xof', 'xpf']);

/** A price's amount in whole currency units (4900 cents -> 49), or null when it is not one fixed amount. */
export function amountOfPrice(price: StripePrice): number | null {
  if (typeof price.unit_amount !== 'number') return null;
  return ZERO_DECIMAL_CURRENCIES.has(price.currency.toLowerCase()) ? price.unit_amount : price.unit_amount / 100;
}

/** The subscription an invoice belongs to, wherever this API version keeps it. */
export const subscriptionIdOfInvoice = (invoice: StripeInvoice): string | null =>
  invoice.subscription ?? invoice.parent?.subscription_details?.subscription ?? null;

/** End of the paid period in unix seconds, wherever this API version keeps it. */
export function periodEndOf(subscription: StripeSubscription): number | null {
  if (typeof subscription.current_period_end === 'number') return subscription.current_period_end;
  const ends = (subscription.items?.data ?? []).map((item) => item.current_period_end).filter((value): value is number => typeof value === 'number');
  return ends.length > 0 ? Math.max(...ends) : null;
}

export const priceIdOf = (subscription: StripeSubscription): string | null => subscription.items?.data[0]?.price?.id ?? null;

// ---------------------------------------------------------------------------
// Client
// ---------------------------------------------------------------------------

/** A request Stripe answered with an error, or that never got an answer (`status` 0). Never carries the key. */
export class StripeApiError extends Error {
  readonly status: number;
  readonly type: string | null;
  readonly code: string | null;

  constructor(message: string, status: number, type: string | null = null, code: string | null = null) {
    super(message);
    this.name = 'StripeApiError';
    this.status = status;
    this.type = type;
    this.code = code;
  }

  /** The object the request named does not exist (or belongs to another account). */
  get notFound(): boolean {
    return this.status === 404 || this.code === 'resource_missing';
  }
}

type FormValue = string | number | boolean | null | undefined | FormValue[] | { [key: string]: FormValue };

/** Stripe's form encoding: nested objects and lists become bracketed keys (`line_items[0][price]=...`). */
export function encodeForm(params: Record<string, FormValue>): string {
  const out = new URLSearchParams();
  const walk = (key: string, value: FormValue): void => {
    if (value === null || value === undefined) return;
    if (Array.isArray(value)) value.forEach((item, index) => walk(`${key}[${index}]`, item));
    else if (typeof value === 'object') for (const [child, inner] of Object.entries(value)) walk(`${key}[${child}]`, inner);
    else out.append(key, String(value));
  };
  for (const [key, value] of Object.entries(params)) walk(key, value);
  return out.toString();
}

export interface CheckoutSessionParams {
  priceId: string;
  userId: string;
  /** an existing customer to bill; otherwise Stripe creates one for `email` */
  customerId: string | null;
  email: string;
  successUrl: string;
  cancelUrl: string;
  /** copied onto the session and the subscription, so later events can be traced back to the member */
  metadata: Record<string, string>;
}

export interface StripeClient {
  createCheckoutSession(params: CheckoutSessionParams): Promise<StripeCheckoutSession>;
  retrieveCheckoutSession(id: string): Promise<StripeCheckoutSession>;
  createPortalSession(customerId: string, returnUrl: string): Promise<{ url: string }>;
  retrieveSubscription(id: string): Promise<StripeSubscription>;
  /** Stops the subscription from renewing: it stays active until the end of the period that is paid for. */
  stopRenewal(id: string): Promise<StripeSubscription>;
  /** Ends the subscription now. Nothing further is charged; Stripe makes no refund by itself. */
  cancelSubscription(id: string): Promise<StripeSubscription>;
  retrievePrice(id: string): Promise<StripePrice>;
}

const ErrorBodySchema = z.object({
  error: z.object({ message: z.string().nullish(), type: z.string().nullish(), code: z.string().nullish() }),
});

export function createStripeClient(secretKey: string): StripeClient {
  const request = async <S extends z.ZodType>(method: 'GET' | 'POST' | 'DELETE', path: string, schema: S, form?: Record<string, FormValue>): Promise<z.output<S>> => {
    let response: Response;
    try {
      response = await fetch(`${STRIPE_API_BASE}${path}`, {
        method,
        headers: {
          Authorization: `Bearer ${secretKey}`,
          Accept: 'application/json',
          ...(form ? { 'Content-Type': 'application/x-www-form-urlencoded' } : {}),
        },
        body: form ? encodeForm(form) : undefined,
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });
    } catch (err) {
      // Deliberately not chained to the cause: a fetch error can echo request details.
      throw new StripeApiError(err instanceof Error && err.name === 'TimeoutError' ? 'The payment provider did not answer in time' : 'The payment provider could not be reached', 0);
    }

    let body: unknown;
    try {
      body = await response.json();
    } catch {
      body = null;
    }
    if (!response.ok) {
      const parsed = ErrorBodySchema.safeParse(body);
      const error = parsed.success ? parsed.data.error : null;
      throw new StripeApiError(error?.message ?? `The payment provider answered with status ${response.status}`, response.status, error?.type ?? null, error?.code ?? null);
    }
    const parsed = schema.safeParse(body);
    if (!parsed.success) throw new StripeApiError('The payment provider sent an answer this server does not understand', response.status);
    return parsed.data;
  };

  return {
    createCheckoutSession(params) {
      return request('POST', '/checkout/sessions', StripeCheckoutSessionSchema, {
        mode: 'subscription',
        line_items: [{ price: params.priceId, quantity: 1 }],
        success_url: params.successUrl,
        cancel_url: params.cancelUrl,
        client_reference_id: params.userId,
        ...(params.customerId ? { customer: params.customerId } : { customer_email: params.email }),
        allow_promotion_codes: true,
        metadata: params.metadata,
        subscription_data: { metadata: params.metadata },
      });
    },
    retrieveCheckoutSession(id) {
      return request('GET', `/checkout/sessions/${encodeURIComponent(id)}`, StripeCheckoutSessionSchema);
    },
    createPortalSession(customerId, returnUrl) {
      return request('POST', '/billing_portal/sessions', StripePortalSessionSchema, { customer: customerId, return_url: returnUrl });
    },
    retrieveSubscription(id) {
      return request('GET', `/subscriptions/${encodeURIComponent(id)}`, StripeSubscriptionSchema);
    },
    stopRenewal(id) {
      return request('POST', `/subscriptions/${encodeURIComponent(id)}`, StripeSubscriptionSchema, { cancel_at_period_end: true });
    },
    cancelSubscription(id) {
      return request('DELETE', `/subscriptions/${encodeURIComponent(id)}`, StripeSubscriptionSchema);
    },
    retrievePrice(id) {
      return request('GET', `/prices/${encodeURIComponent(id)}`, StripePriceSchema);
    },
  };
}
