/**
 * What each plan costs, as the payment provider will charge it.
 *
 * The plan cards on the public pages show the list prices in PLANS. The amount a member actually pays is the
 * Stripe price named by a STRIPE_PRICE_… variable, so the two can drift apart. This reads the configured prices
 * from Stripe (once per price: a Stripe price never changes its amount), gives the upgrade page the amounts that
 * will be charged, keeps a price that would bill differently from what the page says off sale, and tells the
 * operator about every disagreement.
 */
import { CURRENCY, planFor } from '@guild/shared';
import type { BillingInterval, PaidTier, PlanPrice, PriceCheck, PriceReport } from '@guild/shared/billing';
import { type Logger, nowIso } from '../../core/index.ts';
import { type StripeClient, type StripePrice, StripeApiError, amountOfPrice } from './stripe.ts';

export interface PriceSlot {
  tier: PaidTier;
  interval: BillingInterval;
  /** the server variable that names the price */
  variable: string;
  priceId: string | null;
}

type Lookup = { state: 'known'; price: StripePrice } | { state: 'missing' } | { state: 'unreachable'; retryAt: number };

/** How long a request waits for the first answer from Stripe before it answers without the amounts. */
const FIRST_LOAD_WAIT_MS = 3000;
/** After Stripe could not be reached, the next attempt waits this long. */
const RETRY_MS = 60_000;

const money = (price: PlanPrice): string =>
  new Intl.NumberFormat('en-US', { style: 'currency', currency: price.currency.toUpperCase(), minimumFractionDigits: Number.isInteger(price.amount) ? 0 : 2 }).format(
    price.amount,
  );

const period = (interval: BillingInterval): string => (interval === 'year' ? 'a year' : 'a month');

export type PriceBook = ReturnType<typeof createPriceBook>;

export function createPriceBook(slots: () => PriceSlot[], stripe: StripeClient | null, log: Logger) {
  const lookups = new Map<string, Lookup>();
  const warned = new Set<string>();
  let checkedAt: string | null = null;
  let loading: Promise<void> | null = null;

  const listPrice = (tier: PaidTier, interval: BillingInterval): PlanPrice => {
    const plan = planFor(tier);
    return { amount: interval === 'year' ? plan.priceYearly : plan.priceMonthly, currency: CURRENCY };
  };

  const due = (now: number): string[] => {
    const ids = new Set<string>();
    for (const slot of slots()) {
      if (!slot.priceId) continue;
      const lookup = lookups.get(slot.priceId);
      if (!lookup || (lookup.state === 'unreachable' && lookup.retryAt <= now)) ids.add(slot.priceId);
    }
    return [...ids];
  };

  const check = (slot: PriceSlot): PriceCheck => {
    const list = listPrice(slot.tier, slot.interval);
    const base = { tier: slot.tier, interval: slot.interval, variable: slot.variable, list };
    if (!slot.priceId) return { ...base, configured: false, charged: null, sellable: false, problems: [] };

    const lookup = lookups.get(slot.priceId);
    if (!lookup || lookup.state === 'unreachable') {
      return {
        ...base,
        configured: true,
        charged: null,
        sellable: true,
        problems: lookup ? ['Stripe could not be reached to read this price, so the upgrade page shows no amount for it. The server tries again by itself.'] : [],
      };
    }
    if (lookup.state === 'missing') {
      return {
        ...base,
        configured: true,
        charged: null,
        sellable: false,
        problems: [`Stripe has no price with the id in ${slot.variable}. Check that it belongs to the same Stripe account and mode (test or live) as the secret key. It is off sale until this is fixed.`],
      };
    }

    const { price } = lookup;
    const amount = amountOfPrice(price);
    const charged: PlanPrice | null = amount === null ? null : { amount, currency: price.currency.toLowerCase() };
    const problems: string[] = [];
    let sellable = true;

    const every = price.recurring?.interval_count ?? 1;
    if (!price.recurring) {
      sellable = false;
      problems.push(`The Stripe price in ${slot.variable} is a one-time price, not a subscription. It is off sale until the variable names a recurring price.`);
    } else if (price.recurring.interval !== slot.interval || every !== 1) {
      sellable = false;
      problems.push(
        `The Stripe price in ${slot.variable} bills every ${every === 1 ? '' : `${every} `}${price.recurring.interval}${every === 1 ? '' : 's'}, but it is set as the ${slot.interval === 'year' ? 'yearly' : 'monthly'} price. It is off sale until this is fixed.`,
      );
    }
    if (price.active === false) {
      sellable = false;
      problems.push(`The Stripe price in ${slot.variable} is archived, so Stripe would refuse the checkout. It is off sale until the variable names an active price.`);
    }
    if (charged === null) {
      problems.push(`The Stripe price in ${slot.variable} is not one fixed amount, so the upgrade page cannot show a figure for it. Members see the amount on the checkout page only.`);
    } else if (sellable && (charged.amount !== list.amount || charged.currency !== list.currency)) {
      problems.push(
        `Stripe charges ${money(charged)} ${period(slot.interval)} for ${planFor(slot.tier).name}, but the public pricing pages show the list price of ${money(list)}. ` +
          'The upgrade page shows the Stripe amount. Make the two agree: change the Stripe price, or the list price in packages/shared/src/plans.ts.',
      );
    }
    return { ...base, configured: true, charged, sellable, problems };
  };

  const load = (): Promise<void> => {
    if (loading) return loading;
    const ids = stripe ? due(Date.now()) : [];
    if (!stripe || ids.length === 0) return Promise.resolve();
    loading = (async () => {
      await Promise.all(
        ids.map(async (id) => {
          try {
            lookups.set(id, { state: 'known', price: await stripe.retrievePrice(id) });
          } catch (err) {
            if (err instanceof StripeApiError && err.notFound) {
              lookups.set(id, { state: 'missing' });
            } else {
              lookups.set(id, { state: 'unreachable', retryAt: Date.now() + RETRY_MS });
              log.warn('Could not read a price from the payment provider', { error: err });
            }
          }
        }),
      );
      checkedAt = nowIso();
      // Said once per problem, so a disagreement between the pricing pages and Stripe is never silent.
      for (const slot of slots()) {
        for (const problem of check(slot).problems) {
          if (warned.has(problem)) continue;
          warned.add(problem);
          log.warn(problem, { variable: slot.variable });
        }
      }
    })().finally(() => {
      loading = null;
    });
    return loading;
  };

  return {
    /**
     * Makes sure the configured prices have been read, waiting a short while for the first answer. Call it
     * before answering with prices; it never throws and returns at once when there is nothing to read.
     */
    async ready(waitMs: number = FIRST_LOAD_WAIT_MS): Promise<void> {
      const pending = load();
      let timer: NodeJS.Timeout | undefined;
      await Promise.race([
        pending,
        new Promise<void>((resolve) => {
          timer = setTimeout(resolve, waitMs);
          timer.unref();
        }),
      ]);
      clearTimeout(timer);
    },

    /** False only for a price that is known to be wrong for its slot; one that has not been read yet can be sold. */
    sellable(tier: PaidTier, interval: BillingInterval): boolean {
      const slot = slots().find((candidate) => candidate.tier === tier && candidate.interval === interval);
      return slot !== undefined && check(slot).sellable;
    },

    /** What to show for a plan and period that can be bought: the amount Stripe charges, or null while unknown. */
    charged(tier: PaidTier, interval: BillingInterval): PlanPrice | null {
      const slot = slots().find((candidate) => candidate.tier === tier && candidate.interval === interval);
      return slot ? check(slot).charged : null;
    },

    listPrice,

    report(configured: boolean): PriceReport {
      return { configured, checkedAt, prices: slots().map(check) };
    },

    /** How many configured prices need the operator's attention, from what has been read so far. */
    problemCount(): number {
      return slots().reduce((sum, slot) => sum + (check(slot).problems.length > 0 ? 1 : 0), 0);
    },
  };
}
