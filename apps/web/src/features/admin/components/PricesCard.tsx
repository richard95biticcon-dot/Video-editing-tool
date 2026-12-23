import { planFor } from '@guild/shared';
import type { PlanPrice, PriceCheck } from '@guild/shared/billing';
import { Alert, Badge, Card, CardHeader, ErrorState, SkeletonGroup, SkeletonText, formatDateTime, formatMoney } from '@/ui';
import { usePriceReport } from '../api.ts';

const money = (price: PlanPrice): string => formatMoney(price.amount, price.currency);

function state(check: PriceCheck): { label: string; tone: 'success' | 'warning' | 'neutral' | 'danger' } {
  if (!check.configured) return { label: 'Not on sale', tone: 'neutral' };
  if (!check.sellable) return { label: 'Off sale', tone: 'danger' };
  if (check.problems.length > 0) return { label: 'Needs attention', tone: 'warning' };
  return check.charged ? { label: 'Matches', tone: 'success' } : { label: 'Not read yet', tone: 'neutral' };
}

/**
 * The amounts the public pricing pages show (the list prices in PLANS) next to what Stripe charges for each
 * plan, so a difference between the two is never silent. The upgrade page always shows the Stripe amount.
 */
export function PricesCard() {
  const report = usePriceReport();

  return (
    <Card padding="lg">
      <CardHeader
        title="Prices"
        description="What the public pricing page shows for each plan, next to what Stripe charges. Members always see the Stripe amount on the upgrade page before they pay."
      />
      {report.isPending ? (
        <SkeletonGroup label="Loading prices">
          <SkeletonText lines={4} />
        </SkeletonGroup>
      ) : report.isError ? (
        <ErrorState error={report.error} onRetry={() => void report.refetch()} size="sm" />
      ) : (
        <>
          {!report.data.configured ? (
            <Alert tone="neutral" title="Card payments are not set up" className="mb-4">
              Nothing is charged, so the pricing and upgrade pages show the list prices built into the app. To sell a plan, create its price in Stripe and
              set the variable named next to it on the server. To change a list price, edit <code className="font-mono text-[0.8125rem]">packages/shared/src/plans.ts</code>{' '}
              and rebuild.
            </Alert>
          ) : report.data.prices.some((check) => check.problems.length > 0) ? (
            <Alert tone="warning" title="Some prices need your attention" className="mb-4">
              <ul className="grid list-disc gap-1.5 pl-5">
                {report.data.prices.flatMap((check) => check.problems.map((problem) => <li key={`${check.variable}:${problem}`}>{problem}</li>))}
              </ul>
            </Alert>
          ) : report.data.prices.every((check) => !check.configured || check.charged !== null) ? (
            <Alert tone="success" className="mb-4">
              Every plan on sale is charged exactly what the pricing page shows.
            </Alert>
          ) : null}

          <ul className="divide-y divide-line">
            {report.data.prices.map((check) => {
              const { label, tone } = state(check);
              return (
                <li key={check.variable} className="flex flex-wrap items-center gap-x-4 gap-y-1 py-2.5">
                  <div className="min-w-0 flex-1 basis-56">
                    <p className="text-sm font-medium text-fg">
                      {planFor(check.tier).name}, {check.interval === 'year' ? 'yearly' : 'monthly'}
                    </p>
                    <p className="font-mono text-xs break-all text-muted">{check.variable}</p>
                  </div>
                  <p className="text-sm text-muted">
                    Pricing page <span className="font-semibold text-fg tabular-nums">{money(check.list)}</span>
                    {check.configured ? (
                      <>
                        {' · '}Stripe <span className="font-semibold text-fg tabular-nums">{check.charged ? money(check.charged) : 'unknown'}</span>
                      </>
                    ) : null}
                  </p>
                  <Badge tone={tone}>{label}</Badge>
                </li>
              );
            })}
          </ul>
          {report.data.checkedAt ? <p className="mt-3 text-caption text-muted">Read from Stripe on {formatDateTime(report.data.checkedAt)}.</p> : null}
        </>
      )}
    </Card>
  );
}
