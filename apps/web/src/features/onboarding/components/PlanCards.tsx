import type { ReactNode } from 'react';
import { Check, Sparkles } from 'lucide-react';
import { CURRENCY, PLANS, tierRank, type Me, type Plan, type PublicConfig } from '@guild/shared';
import { cn } from '@/lib/cn.ts';
import { Badge, Button, formatMoney, formatPercent } from '@/ui';
import { rememberPlanIntent } from '../lib/wizard.ts';

export type BillingPeriod = 'monthly' | 'yearly';

/** The share of a year's monthly payments that paying yearly saves (0.2 is "save 20%"); 0 for the free plan. */
export function yearlySaving(plan: Plan): number {
  const twelveMonths = plan.priceMonthly * 12;
  if (twelveMonths <= 0 || plan.priceYearly >= twelveMonths) return 0;
  return 1 - plan.priceYearly / twelveMonths;
}

/** The one saving every paid plan shares, or null when they differ (then each card states its own). */
export function sharedYearlySaving(): number | null {
  const savings = PLANS.filter((plan) => plan.priceMonthly > 0).map((plan) => Math.round(yearlySaving(plan) * 100));
  const first = savings[0];
  return first !== undefined && first > 0 && savings.every((saving) => saving === first) ? first / 100 : null;
}

export interface PlanAction {
  label: string;
  to: string;
  /** Remember the plan so the end of onboarding can offer it again. */
  remember?: boolean;
}

/**
 * Where a plan's button leads. Everyone starts on the free plan, so a visitor is sent to sign-up
 * (a paid choice is remembered and offered again at the end of onboarding); a member is sent to the
 * upgrade or billing page. Null means there is nothing to do (it is the member's current plan, or
 * sign-ups are closed).
 */
export function planAction(plan: Plan, user: Me | null, config: PublicConfig | undefined): PlanAction | null {
  if (user) {
    if (plan.tier === user.tier) return null;
    if (tierRank(plan.tier) > tierRank(user.tier)) return { label: `Upgrade to ${plan.name}`, to: `/upgrade?plan=${plan.tier}` };
    return { label: 'Manage your plan', to: '/settings/billing' };
  }
  if (config && !config.registrationOpen) return null;
  if (plan.tier === 'free') return { label: config?.inviteOnly ? 'Join with an invite' : `Start on ${plan.name}`, to: '/register' };
  return { label: `Get started with ${plan.name}`, to: '/register', remember: true };
}

function Price({ plan, period }: { plan: Plan; period: BillingPeriod }) {
  if (plan.priceMonthly === 0) {
    return (
      <>
        <p className="mt-5 flex items-baseline gap-2">
          <span className="font-display text-5xl font-semibold tracking-tight">Free</span>
        </p>
        <p className="mt-1 min-h-5 text-caption text-muted">For as long as you like. No card needed.</p>
      </>
    );
  }
  const yearly = period === 'yearly';
  const perMonth = yearly ? plan.priceYearly / 12 : plan.priceMonthly;
  const saving = yearlySaving(plan);
  return (
    <>
      <p className="mt-5 flex items-baseline gap-2">
        <span className="font-display text-5xl font-semibold tracking-tight tabular-nums">{formatMoney(perMonth, CURRENCY)}</span>
        <span className="text-sm text-muted">per month</span>
      </p>
      <p className="mt-1 min-h-5 text-caption text-muted">
        {yearly
          ? `${formatMoney(plan.priceYearly, CURRENCY)} billed once a year${saving > 0 ? `, ${formatPercent(saving)} less than paying monthly` : ''}.`
          : saving > 0
            ? `Or ${formatMoney(plan.priceYearly, CURRENCY)} a year, ${formatPercent(saving)} less.`
            : 'Billed monthly.'}
      </p>
    </>
  );
}

export interface PlanCardsProps {
  period: BillingPeriod;
  user: Me | null;
  config: PublicConfig | undefined;
  /** Heading level of the plan names: 3 inside a titled section, 2 when the cards are the page. */
  headingLevel?: 2 | 3;
  /** Rendered under the features of every card. */
  footer?: (plan: Plan) => ReactNode;
}

/** The plans, straight from PLANS in @guild/shared: name, price, AI credits, features and the right next step. */
export function PlanCards({ period, user, config, headingLevel = 3, footer }: PlanCardsProps) {
  const Heading = `h${headingLevel}` as 'h2' | 'h3';
  return (
    <ul className="grid gap-5 lg:grid-cols-3 lg:items-stretch">
      {PLANS.map((plan) => {
        const action = planAction(plan, user, config);
        const current = user?.tier === plan.tier;
        const highlighted = plan.highlighted === true;
        return (
          <li
            key={plan.tier}
            className={cn(
              'relative flex flex-col rounded-2xl border bg-surface p-6 shadow-xs sm:p-7',
              highlighted ? 'border-brand shadow-md ring-1 ring-brand' : 'border-line',
            )}
          >
            <div className="flex items-center justify-between gap-3">
              <Heading className="text-heading text-fg">{plan.name}</Heading>
              {current ? (
                <Badge tone="success" icon={Check}>
                  Your plan
                </Badge>
              ) : highlighted ? (
                <Badge tone="brand" variant="solid" icon={Sparkles}>
                  The full membership
                </Badge>
              ) : null}
            </div>
            <p className="mt-1.5 text-sm text-muted">{plan.tagline}</p>
            <Price plan={plan} period={period} />
            <ul className="mt-6 flex flex-1 flex-col gap-2.5 border-t border-line pt-5">
              {plan.features.map((feature) => (
                <li key={feature} className="flex items-start gap-2.5 text-[0.9375rem] text-fg">
                  <Check className="mt-0.5 size-4 shrink-0 text-success-text" aria-hidden="true" />
                  {feature}
                </li>
              ))}
            </ul>
            {footer ? footer(plan) : null}
            {action ? (
              <Button
                to={action.to}
                variant={highlighted ? 'primary' : 'secondary'}
                size="lg"
                fullWidth
                className="mt-6"
                onClick={action.remember ? () => rememberPlanIntent(plan.tier) : undefined}
              >
                {action.label}
              </Button>
            ) : current ? (
              <Button to="/settings/billing" variant="ghost" size="lg" fullWidth className="mt-6">
                Manage billing
              </Button>
            ) : null}
          </li>
        );
      })}
    </ul>
  );
}
