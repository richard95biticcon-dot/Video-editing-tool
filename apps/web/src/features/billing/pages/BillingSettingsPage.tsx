import { useEffect, useRef, useState, type ReactNode } from 'react';
import { CreditCard, Sparkles } from 'lucide-react';
import { useSearchParams } from 'react-router-dom';
import { BRAND, planFor } from '@guild/shared';
import type { Membership } from '@guild/shared/billing';
import { errorMessage } from '@/lib/api.ts';
import { useMe } from '@/lib/auth.tsx';
import { useConfig } from '@/lib/config.ts';
import { Alert, Badge, Button, Card, ErrorState, Section, Skeleton, SkeletonGroup, SkeletonText, formatDate, formatNumber, useToast } from '@/ui';
import { useConfirmCheckout, useMembership, usePortal } from '../api.ts';
import { RedeemCodeForm } from '../components/RedeemCodeForm.tsx';
import { INTERVAL_LABELS, describeMembership, planName } from '../copy.ts';

const STATUS_LABELS: Record<NonNullable<Membership['subscription']>['status'], string> = {
  active: 'Active',
  trialing: 'In trial',
  past_due: 'Payment overdue',
  canceled: 'Ended',
  unpaid: 'Ended, unpaid',
  incomplete: 'Waiting for the first payment',
  incomplete_expired: 'First payment never completed',
  paused: 'Paused',
};

const SOURCE_BADGES: Record<Membership['source'], string> = {
  free: 'Free plan',
  subscription: 'Subscription',
  grant: 'Granted by the team',
  code: 'Unlocked with a code',
  included: 'Included',
};

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-4 py-2.5">
      <dt className="text-sm text-muted">{label}</dt>
      <dd className="text-right text-sm font-medium text-fg">{children}</dd>
    </div>
  );
}

type CheckoutReturn = { state: 'idle' } | { state: 'confirming' } | { state: 'done'; membership: Membership } | { state: 'failed'; message: string };

/**
 * Coming back from Stripe Checkout (`?checkout=success&session_id=...`): ask the server to read the result,
 * so the plan shows at once instead of whenever the webhook arrives. The query string is removed afterwards,
 * which keeps a reload from confirming again.
 */
function useCheckoutReturn(): CheckoutReturn {
  const [params, setParams] = useSearchParams();
  const confirm = useConfirmCheckout();
  const [result, setResult] = useState<CheckoutReturn>({ state: 'idle' });
  const handled = useRef(false);
  const sessionId = params.get('checkout') === 'success' ? params.get('session_id') : null;
  const { mutate } = confirm;

  useEffect(() => {
    if (!sessionId || handled.current) return;
    handled.current = true;
    setResult({ state: 'confirming' });
    mutate(sessionId, {
      onSuccess: (membership) => setResult({ state: 'done', membership }),
      onError: (error) => setResult({ state: 'failed', message: errorMessage(error) }),
      onSettled: () => setParams({}, { replace: true }),
    });
  }, [sessionId, mutate, setParams]);

  return result;
}

function PlanSkeleton() {
  return (
    <SkeletonGroup label="Loading your plan">
      <Card padding="lg">
        <Skeleton className="h-7 w-32" />
        <SkeletonText lines={2} className="mt-4" />
        <Skeleton className="mt-6 h-10 w-40 rounded-full" />
      </Card>
    </SkeletonGroup>
  );
}

/** /settings/billing — the current plan, when it renews or ends, the billing portal and code redemption. */
export default function BillingSettingsPage() {
  const me = useMe();
  const supportEmail = useConfig().data?.supportEmail ?? BRAND.supportEmail;
  const toast = useToast();
  const membership = useMembership();
  const portal = usePortal();
  const checkoutReturn = useCheckoutReturn();
  const openPortal = (): void => portal.mutate(undefined, { onError: (error) => toast.error('The billing portal did not open', errorMessage(error)) });

  const data = membership.data;
  const plan = planFor(data?.tier ?? me.tier);
  const subscription = data?.subscription ?? null;
  const subscriptionCounts = data?.source === 'subscription' && subscription !== null;

  return (
    <>
      <div className="mb-6 grid gap-3 empty:hidden">
        {checkoutReturn.state === 'confirming' ? (
          <Alert tone="info" title="Confirming your payment">
            One moment while we check with the payment provider.
          </Alert>
        ) : null}
        {checkoutReturn.state === 'done' ? (
          checkoutReturn.membership.source === 'subscription' ? (
            <Alert tone="success" title={`You are on ${planName(checkoutReturn.membership.tier)}`}>
              Thank you. Your payment went through and everything in {planName(checkoutReturn.membership.tier)} is open now.
            </Alert>
          ) : (
            <Alert tone="info" title="Your payment is still being processed">
              The payment provider has not confirmed it yet. Your plan changes by itself as soon as it does, usually within a minute.
            </Alert>
          )
        ) : null}
        {checkoutReturn.state === 'failed' ? (
          <Alert tone="warning" title="We could not confirm the checkout just now">
            {checkoutReturn.message} If you completed the payment, your plan updates by itself once the payment provider confirms it.
          </Alert>
        ) : null}
      </div>

      <Section title="Your plan" description="What your membership includes right now and what happens next.">
        {membership.isPending ? (
          <PlanSkeleton />
        ) : membership.isError || !data ? (
          <ErrorState error={membership.error} onRetry={() => void membership.refetch()} size="sm" />
        ) : (
          <Card padding="lg">
            {data.paymentIssue ? (
              <Alert tone="danger" title="Your last payment did not go through" className="mb-5">
                Update your payment method under “Manage billing” to keep {plan.name}. The payment provider tries again for a few days before the
                subscription ends.
              </Alert>
            ) : null}
            <div className="flex flex-wrap items-center gap-2.5">
              <p className="font-display text-2xl font-semibold text-fg">{plan.name}</p>
              <Badge tone={data.tier === 'free' ? 'neutral' : 'gold'} icon={data.tier === 'free' ? undefined : Sparkles}>
                {SOURCE_BADGES[data.source]}
              </Badge>
            </div>
            <p className="mt-2 max-w-prose text-[0.9375rem] text-muted">{describeMembership(data)}</p>

            <dl className="mt-5 divide-y divide-line border-y border-line">
              {subscriptionCounts ? (
                <>
                  <Fact label="Subscription">{STATUS_LABELS[subscription.status]}</Fact>
                  <Fact label="Billing period">{INTERVAL_LABELS[subscription.interval]}</Fact>
                </>
              ) : null}
              {data.renewsAt ? <Fact label="Renews on">{formatDate(data.renewsAt, 'long')}</Fact> : null}
              {data.endsAt ? <Fact label="Ends on">{formatDate(data.endsAt, 'long')}</Fact> : null}
              {data.endsAt && data.tierAfterEnd ? <Fact label="Then you are on">{planName(data.tierAfterEnd)}</Fact> : null}
              <Fact label="AI coach credits">
                {formatNumber(me.aiCredits)} left · {plan.name} includes {formatNumber(plan.monthlyAiCredits)} a month
              </Fact>
            </dl>

            <div className="mt-5 flex flex-wrap gap-2.5">
              {data.billing.portal ? (
                <Button icon={CreditCard} loading={portal.isPending || portal.isSuccess} onClick={openPortal}>
                  Manage billing
                </Button>
              ) : null}
              <Button to="/upgrade" variant={data.billing.portal ? 'secondary' : 'primary'}>
                {data.tier === 'free' ? 'See plans' : 'Compare plans'}
              </Button>
            </div>
            {data.billing.portal ? (
              <p className="mt-3 text-caption text-muted">
                “Manage billing” opens the payment provider’s secure portal, where you change your card, download invoices, switch plans or cancel.
              </p>
            ) : null}
          </Card>
        )}
      </Section>

      <Section title="Redeem a code" description="Enter an upgrade code from the team to unlock a plan without paying by card.">
        <Card padding="lg">
          <RedeemCodeForm />
        </Card>
      </Section>

      {data && !data.billing.configured ? (
        <Section title="Paying by card">
          <Alert tone="neutral" title="Card payments are not switched on here">
            This community has not connected a payment provider, so plans cannot be bought with a card yet and nothing here will charge you. A code from
            the team unlocks a plan in the meantime. Questions go to{' '}
            <a className="font-semibold underline underline-offset-2" href={`mailto:${supportEmail}`}>
              {supportEmail}
            </a>
            .
          </Alert>
        </Section>
      ) : null}
    </>
  );
}
