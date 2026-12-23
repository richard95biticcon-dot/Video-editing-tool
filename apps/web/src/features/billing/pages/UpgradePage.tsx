import { useEffect, useRef, useState } from 'react';
import { Check, CreditCard, Sparkles, Ticket } from 'lucide-react';
import { Link, useSearchParams } from 'react-router-dom';
import { BRAND, FREE_MODULES, PLANS, type Plan, tierRank } from '@guild/shared';
import { AI_CREDITS_RULE } from '@guild/shared/ai';
import { type BillingAvailability, type BillingInterval, type Membership, PAID_TIERS, isPaidTier } from '@guild/shared/billing';
import { errorMessage } from '@/lib/api.ts';
import { useMe } from '@/lib/auth.tsx';
import { cn } from '@/lib/cn.ts';
import { useConfig } from '@/lib/config.ts';
import {
  Alert,
  Badge,
  Button,
  Card,
  ErrorState,
  PageHeader,
  Section,
  SegmentedControl,
  Skeleton,
  SkeletonGroup,
  formatDate,
  formatMoney,
  formatNumber,
  formatPercent,
  useToast,
} from '@/ui';
import { useCheckout, useMembership, usePortal } from '../api.ts';
import { planName } from '../copy.ts';

type Amounts = BillingAvailability['amounts'];

/**
 * The largest share a member saves by paying yearly instead of twelve monthly payments, across the paid plans.
 * Worked out from the amounts on the cards, so the claim always matches what is shown.
 */
function bestYearlySaving(amounts: Amounts): number {
  return PAID_TIERS.reduce((best, tier) => {
    const { month, year } = amounts[tier];
    if (!month || !year || month.currency !== year.currency) return best;
    const twelveMonths = month.amount * 12;
    return twelveMonths > 0 && year.amount < twelveMonths ? Math.max(best, 1 - year.amount / twelveMonths) : best;
  }, 0);
}

/**
 * The price on a plan card. The amounts come from the server: for a plan that can be bought they are the ones
 * the payment provider charges, so this is never a figure the checkout could contradict.
 */
function PlanPrice({ plan, interval, amounts }: { plan: Plan; interval: BillingInterval; amounts: Amounts }) {
  if (!isPaidTier(plan.tier)) {
    return (
      <p className="mt-5">
        <span className="font-display text-4xl font-semibold text-fg">Free</span>
        <span className="mt-1 block text-sm text-muted">No card needed, for as long as you like.</span>
      </p>
    );
  }
  const yearly = interval === 'year';
  const price = amounts[plan.tier][interval];
  if (!price) {
    return (
      <p className="mt-5">
        <span className="font-display text-2xl font-semibold text-fg">Price shown at checkout</span>
        <span className="mt-1 block text-sm text-muted">
          The payment provider could not be asked for this price just now. The checkout page shows the exact amount before you pay.
        </span>
      </p>
    );
  }
  const yearlyPrice = amounts[plan.tier].year;
  return (
    <p className="mt-5">
      <span className="font-display text-4xl font-semibold text-fg">{formatMoney(price.amount, price.currency)}</span>
      <span className="ml-1.5 text-sm text-muted">{yearly ? 'a year' : 'a month'}</span>
      <span className="mt-1 block text-sm text-muted">
        {yearly
          ? `Works out to ${formatMoney(Math.round((price.amount / 12) * 100) / 100, price.currency)} a month, paid once a year.`
          : yearlyPrice
            ? `Or ${formatMoney(yearlyPrice.amount, yearlyPrice.currency)} a year with yearly billing.`
            : 'Billed every month.'}
      </span>
    </p>
  );
}

interface PlanActionProps {
  plan: Plan;
  interval: BillingInterval;
  membership: Membership;
  busy: boolean;
  onCheckout: () => void;
  onPortal: () => void;
  portalBusy: boolean;
}

/** What the member can do about one plan, given the plan they are on and whether it can be bought here. */
function PlanAction({ plan, interval, membership, busy, onCheckout, onPortal, portalBusy }: PlanActionProps) {
  const current = membership.tier === plan.tier;
  if (current) {
    return (
      <Button variant="secondary" fullWidth disabled>
        Your current plan
      </Button>
    );
  }

  const subscribed = membership.source === 'subscription' && membership.billing.portal;
  if (!isPaidTier(plan.tier)) {
    // The free plan is where a paid plan ends; there is nothing to buy.
    return (
      <p className="text-sm text-muted">
        {subscribed
          ? 'To go back to the free plan, cancel your subscription in the billing portal. You keep your paid plan until the period you paid for ends.'
          : membership.endsAt
            ? `You return to this plan on ${formatDate(membership.endsAt, 'long')}, unless you renew.`
            : 'Always available to every member.'}
      </p>
    );
  }

  if (subscribed) {
    return (
      <>
        <Button variant="secondary" fullWidth icon={CreditCard} loading={portalBusy} onClick={onPortal}>
          Switch in the billing portal
        </Button>
        <p className="mt-2 text-caption text-muted">You already have a subscription. Plan changes happen in the portal, so you are never billed twice.</p>
      </>
    );
  }

  const sellable = membership.billing.prices[plan.tier][interval];
  if (!sellable) {
    const other: BillingInterval = interval === 'year' ? 'month' : 'year';
    const otherSellable = membership.billing.prices[plan.tier][other];
    return (
      <>
        <Button variant="secondary" fullWidth disabled>
          Not available to buy yet
        </Button>
        <p className="mt-2 text-caption text-muted">
          {otherSellable
            ? `${plan.name} can be bought with ${other === 'year' ? 'yearly' : 'monthly'} billing. Switch the billing period above.`
            : membership.billing.configured
              ? `${plan.name} has not been put on sale here yet.`
              : 'Card payments are not switched on here. An upgrade code from the team still works.'}
        </p>
      </>
    );
  }

  const upgrade = tierRank(plan.tier) > tierRank(membership.tier);
  return (
    <>
      <Button variant={plan.highlighted ? 'primary' : 'inverse'} fullWidth loading={busy} onClick={onCheckout}>
        {upgrade ? `Upgrade to ${plan.name}` : `Subscribe to ${plan.name}`}
      </Button>
      <p className="mt-2 text-caption text-muted">You pay on the payment provider’s secure checkout page, which shows the total before you confirm.</p>
    </>
  );
}

function PlansSkeleton() {
  return (
    <SkeletonGroup label="Loading plans" className="grid gap-4 lg:grid-cols-3">
      {PLANS.map((plan) => (
        <Card key={plan.tier} padding="lg">
          <Skeleton className="h-6 w-28" />
          <Skeleton className="mt-3 h-4 w-48" />
          <Skeleton className="mt-6 h-10 w-32" />
          <Skeleton className="mt-6 h-11 w-full rounded-full" />
          <div className="mt-6 grid gap-3">
            {plan.features.map((feature) => (
              <Skeleton key={feature} className="h-4 w-full" />
            ))}
          </div>
        </Card>
      ))}
    </SkeletonGroup>
  );
}

/** /upgrade — compare the plans built from PLANS and start a checkout, when checkout exists on this server. */
export default function UpgradePage() {
  const me = useMe();
  const supportEmail = useConfig().data?.supportEmail ?? BRAND.supportEmail;
  const toast = useToast();
  const membership = useMembership();
  const checkout = useCheckout();
  const portal = usePortal();
  const [params, setParams] = useSearchParams();
  const [interval, setBillingInterval] = useState<BillingInterval>('month');

  const wanted = PLANS.find((plan) => plan.tier === params.get('plan'))?.tier ?? null;
  const cancelled = params.get('checkout') === 'cancelled';
  const wantedCard = useRef<HTMLLIElement | null>(null);
  const loaded = membership.isSuccess;
  useEffect(() => {
    // Arriving from a locked feature ("/upgrade?plan=pro"): bring that plan into view.
    if (loaded && wanted) wantedCard.current?.scrollIntoView?.({ block: 'center', behavior: 'smooth' });
  }, [loaded, wanted]);

  const saving = membership.data ? bestYearlySaving(membership.data.billing.amounts) : 0;
  const selling = membership.data?.billing.configured === true;
  const startCheckout = (plan: Plan): void => {
    if (!isPaidTier(plan.tier)) return;
    checkout.mutate({ tier: plan.tier, interval }, { onError: (error) => toast.error('Checkout did not start', errorMessage(error)) });
  };
  const openPortal = (): void => portal.mutate(undefined, { onError: (error) => toast.error('The billing portal did not open', errorMessage(error)) });

  return (
    <>
      <PageHeader
        eyebrow="Membership"
        title="Choose your plan"
        description={`Every plan includes module ${FREE_MODULES} of every track and the community. Paid plans open the whole library.`}
      >
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <SegmentedControl<BillingInterval>
            label="Billing period"
            value={interval}
            onValueChange={setBillingInterval}
            options={[
              { value: 'month', label: 'Monthly' },
              { value: 'year', label: 'Yearly' },
            ]}
          />
          {saving > 0 ? <p className="text-sm text-muted">Yearly billing saves up to {formatPercent(saving)}.</p> : null}
        </div>
      </PageHeader>

      <div className="mb-6 grid gap-3 empty:hidden">
        {cancelled ? (
          <Alert tone="info" title="Checkout was cancelled" onDismiss={() => setParams(wanted ? { plan: wanted } : {}, { replace: true })}>
            You left the checkout before paying, so nothing was charged and your plan has not changed.
          </Alert>
        ) : null}
        {membership.data?.paymentIssue ? (
          <Alert tone="danger" title="Your last payment did not go through" actions={<Button to="/settings/billing" size="sm" variant="secondary">Open billing settings</Button>}>
            Update your payment method to keep {planName(membership.data.tier)}.
          </Alert>
        ) : null}
        {membership.data && !membership.data.billing.configured ? (
          <Alert
            tone="warning"
            title="Plans cannot be bought here yet"
            actions={
              <Button to="/settings/billing" size="sm" variant="secondary" icon={Ticket}>
                Redeem a code
              </Button>
            }
          >
            <p>
              Card payments are not switched on for this community, so nothing on this page will charge you. If the team gave you an upgrade code, redeem
              it in your billing settings. Otherwise write to{' '}
              <a className="font-semibold underline underline-offset-2" href={`mailto:${supportEmail}`}>
                {supportEmail}
              </a>
              .
            </p>
            {me.role === 'admin' ? (
              <p className="mt-2">
                You are an admin: to take payments, set <code className="font-mono text-[0.8125rem]">STRIPE_SECRET_KEY</code>,{' '}
                <code className="font-mono text-[0.8125rem]">STRIPE_WEBHOOK_SECRET</code> and the <code className="font-mono text-[0.8125rem]">STRIPE_PRICE_…</code>{' '}
                variables on the server and restart it. The variables are described in <code className="font-mono text-[0.8125rem]">.env.example</code>.
              </p>
            ) : null}
          </Alert>
        ) : null}
      </div>

      {membership.isPending ? (
        <PlansSkeleton />
      ) : membership.isError ? (
        <ErrorState error={membership.error} onRetry={() => void membership.refetch()} />
      ) : (
        <ul className="grid list-none gap-4 lg:grid-cols-3 lg:items-start">
          {PLANS.map((plan) => {
            const current = membership.data.tier === plan.tier;
            const headingId = `plan-${plan.tier}`;
            return (
              <li key={plan.tier} ref={wanted === plan.tier ? wantedCard : undefined}>
                <Card
                  as="article"
                  aria-labelledby={headingId}
                  variant={plan.highlighted ? 'raised' : 'surface'}
                  padding="lg"
                  className={cn('relative flex h-full flex-col', plan.highlighted && 'border-brand/40', wanted === plan.tier && 'ring-2 ring-brand')}
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 id={headingId} className="text-heading text-fg">
                      {plan.name}
                    </h2>
                    {current ? <Badge tone="success">Current plan</Badge> : null}
                    {plan.highlighted && !current ? (
                      <Badge tone="brand" icon={Sparkles}>
                        Recommended
                      </Badge>
                    ) : null}
                  </div>
                  <p className="mt-1.5 text-sm text-muted">{plan.tagline}</p>
                  <PlanPrice plan={plan} interval={interval} amounts={membership.data.billing.amounts} />

                  <div className="mt-6">
                    <PlanAction
                      plan={plan}
                      interval={interval}
                      membership={membership.data}
                      busy={(checkout.isPending || checkout.isSuccess) && checkout.variables?.tier === plan.tier}
                      onCheckout={() => startCheckout(plan)}
                      onPortal={openPortal}
                      portalBusy={portal.isPending || portal.isSuccess}
                    />
                  </div>

                  <p className="mt-6 text-eyebrow text-faint">What you get</p>
                  <ul className="mt-3 grid gap-2.5">
                    {plan.features.map((feature) => (
                      <li key={feature} className="flex items-start gap-2.5 text-[0.9375rem] text-fg">
                        <Check className="mt-0.5 size-4 shrink-0 text-success-text" aria-hidden="true" />
                        {feature}
                      </li>
                    ))}
                  </ul>
                </Card>
              </li>
            );
          })}
        </ul>
      )}

      <Section title="Before you decide">
        <Card variant="sunken" padding="lg">
          <ul className="grid gap-3 text-[0.9375rem] text-fg sm:grid-cols-2">
            {selling ? (
              <li>
                <strong className="font-semibold">The price here is the price at checkout.</strong> The amounts on this page are read from the payment
                provider that takes the payment. Tax, where it applies, and any promotion code are added on the checkout page, before you confirm.
              </li>
            ) : (
              <li>
                <strong className="font-semibold">Nothing on this page can charge you.</strong> Card payments are not switched on for this community, so
                the amounts above are the plans’ list prices and no button here takes a payment.
              </li>
            )}
            <li>
              <strong className="font-semibold">Cancel whenever you like.</strong> A cancelled subscription keeps its plan until the end of the period
              you paid for, then your account moves to {planName('free')}.
            </li>
            <li>
              <strong className="font-semibold">AI credits come with every plan.</strong> {PLANS.filter((plan) => plan.priceMonthly > 0)
                .map((plan) => `${plan.name} includes ${formatNumber(plan.monthlyAiCredits)}`)
                .join(', ')}{' '}
              a month. {AI_CREDITS_RULE} Connecting your own AI key removes the limit on any plan.
            </li>
            <li>
              <strong className="font-semibold">Changing plans only changes what you can open.</strong> An upgrade, a downgrade or a cancellation never
              deletes your account or anything you made.
            </li>
          </ul>
        </Card>
        {me.role === 'admin' ? (
          <Alert tone="info" title="Only admins see this note" className="mt-4">
            {selling ? (
              <>
                Members are shown the amounts of the Stripe prices this server is configured with. The public pricing page shows the list prices built into
                the app.{' '}
              </>
            ) : (
              <>
                The amounts above are the list prices built into the app; set your own before launch. Once the{' '}
                <code className="font-mono text-[0.8125rem]">STRIPE_PRICE_…</code> variables are set, this page shows the amounts of those Stripe prices
                instead.{' '}
              </>
            )}
            <Link to="/admin/settings" className="font-semibold underline underline-offset-2">
              Admin, Settings
            </Link>{' '}
            compares the two and warns when they differ.
          </Alert>
        ) : null}
      </Section>
    </>
  );
}
