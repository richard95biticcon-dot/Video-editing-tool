import { useState } from 'react';
import { ArrowRight } from 'lucide-react';
import { Link } from 'react-router-dom';
import { PLANS, TIERS, type PublicConfig } from '@guild/shared';
import { OVERVIEW_RANGES, type AdminOverview, type OverviewRange } from '@guild/shared/admin';
import { useConfig } from '@/lib/config.ts';
import { Alert, Badge, Card, CardHeader, ErrorState, ProgressBar, Section, SegmentedControl, Skeleton, SkeletonGroup, formatNumber, formatPercent, pluralize } from '@/ui';
import { useOverview } from '../../api.ts';
import { SignupChart } from '../../components/SignupChart.tsx';
import { REGISTRATION_LABELS, humanize } from '../../labels.ts';

/** Stats groups with a friendlier name than their key. Any other group shows under its humanized key. */
const GROUP_TITLES: Record<string, string> = {
  members: 'Members',
  library: 'Library',
  learning: 'Learning',
  community: 'Community',
  messaging: 'Messages and events',
  gamification: 'Progress and rewards',
  ai: 'AI coach',
  billing: 'Billing',
  admin: 'Moderation and admin',
};

function StatTile({ label, value, hint, to }: { label: string; value: string; hint?: string; to?: string }) {
  const body = (
    <>
      <p className="text-sm text-muted">{label}</p>
      <p className="mt-1 font-display text-3xl font-semibold text-fg tabular-nums">{value}</p>
      {hint ? <p className="mt-1 text-caption text-muted">{hint}</p> : null}
    </>
  );
  return to ? (
    <Card to={to} padding="md" className="block">
      {body}
    </Card>
  ) : (
    <Card padding="md">{body}</Card>
  );
}

/** How this period's sign-ups compare with the period of the same length before it, in words. */
function comparison(totals: AdminOverview['signupTotals'], days: OverviewRange): string {
  const { current, previous } = totals;
  if (previous === 0) return current === 0 ? `None in the ${days} days before either.` : `There were none in the ${days} days before.`;
  if (current === previous) return `The same as in the ${days} days before.`;
  const change = Math.abs(current - previous) / previous;
  return `${formatPercent(change)} ${current > previous ? 'more' : 'fewer'} than in the ${days} days before (${formatNumber(previous)}).`;
}

/**
 * What still stands between this installation and real members, from the public configuration and the
 * overview. Empty when there is nothing left to do.
 */
function launchChecks(config: PublicConfig | undefined, overview: AdminOverview): string[] {
  const checks: string[] = [];
  if (!config) return checks;
  const selling = overview.platform.features.billing;
  if (config.supportEmail.endsWith('@example.com')) {
    checks.push(`Members are told to write to ${config.supportEmail} for help, a placeholder that reaches nobody. Set your support address.`);
  }
  const missing = [config.legal.terms ? null : 'Terms', config.legal.privacy ? null : 'Privacy policy'].filter((name): name is string => name !== null);
  if (missing.length > 0) {
    checks.push(
      `${missing.join(' and ')} ${missing.length === 1 ? 'is' : 'are'} not published${selling ? ', and card payments are switched on. Publish before you take payments' : ''}.`,
    );
  }
  if (config.publicUrl === null) checks.push('The server does not know its public address (PUBLIC_URL), so links that members copy may not open for others.');
  if ((overview.stats.billing?.pricesNeedingAttention ?? 0) > 0) checks.push('A Stripe price differs from the pricing page or cannot be sold. See “Prices” in the settings.');
  return checks;
}

function OverviewSkeleton() {
  return (
    <SkeletonGroup label="Loading the overview">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[0, 1, 2, 3].map((index) => (
          <Card key={index} padding="md">
            <Skeleton className="h-4 w-24" />
            <Skeleton className="mt-3 h-8 w-16" />
          </Card>
        ))}
      </div>
      <Card padding="lg" className="mt-4">
        <Skeleton className="h-5 w-40" />
        <Skeleton className="mt-5 h-40 w-full" />
      </Card>
    </SkeletonGroup>
  );
}

export default function OverviewSection() {
  const [days, setDays] = useState<OverviewRange>(30);
  const overview = useOverview(days);
  const config = useConfig();

  if (overview.isPending) return <OverviewSkeleton />;
  if (overview.isError) return <ErrorState error={overview.error} onRetry={() => void overview.refetch()} />;

  const { members, signups, signupTotals, stats, reports, platform } = overview.data;
  const paid = members.byTier.pro + members.byTier.elite;
  // The headline tiles already show the member counts; the remaining groups are each module's own counters.
  const groups = Object.entries(stats).filter(([name, counters]) => name !== 'members' && Object.keys(counters).length > 0);
  const checks = launchChecks(config.data, overview.data);

  return (
    <>
      {checks.length > 0 ? (
        <Alert
          tone="warning"
          title="Before you open the doors"
          className="mb-4"
          actions={
            <Link to="/admin/settings" className="touch-target inline-flex min-h-9 items-center gap-1 text-sm font-semibold underline underline-offset-2">
              Open settings <ArrowRight className="size-4" aria-hidden="true" />
            </Link>
          }
        >
          <ul className="grid list-disc gap-1.5 pl-5">
            {checks.map((check) => (
              <li key={check}>{check}</li>
            ))}
          </ul>
        </Alert>
      ) : null}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatTile label="Members" value={formatNumber(members.total)} hint={`${formatNumber(members.online)} online now`} to="/admin/members" />
        <StatTile label="Active in the last 7 days" value={formatNumber(members.activeLast7Days)} hint={members.total > 0 ? `${formatPercent(members.activeLast7Days / members.total)} of all members` : undefined} />
        <StatTile label="On a paid plan" value={formatNumber(paid)} hint={members.total > 0 ? `${formatPercent(paid / members.total)} of all members` : undefined} />
        <StatTile label="Open reports" value={formatNumber(reports.open)} hint={reports.open === 0 ? 'The queue is clear' : 'Waiting for a moderator'} to="/admin/moderation" />
      </div>

      <Card padding="lg" className="mt-4">
        <CardHeader
          title="Sign-ups"
          description={`${pluralize(signupTotals.current, 'new member')} in the last ${days} days. ${comparison(signupTotals, days)}`}
          className="flex-col sm:flex-row"
          action={
            <SegmentedControl<`${OverviewRange}`>
              label="Period"
              size="sm"
              value={`${days}`}
              onValueChange={(value) => setDays(Number(value) as OverviewRange)}
              options={OVERVIEW_RANGES.map((range) => ({ value: `${range}` as const, label: `${range} days` }))}
            />
          }
        />
        <SignupChart days={signups} />
      </Card>

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <Card padding="lg">
          <CardHeader title="Members by plan" description="Where every account stands today." />
          <div className="grid gap-4">
            {TIERS.map((tier) => {
              const plan = PLANS.find((candidate) => candidate.tier === tier);
              const count = members.byTier[tier];
              return (
                <ProgressBar
                  key={tier}
                  label={plan?.name ?? tier}
                  value={count}
                  max={Math.max(members.total, 1)}
                  valueText={`${formatNumber(count)} · ${formatPercent(members.total > 0 ? count / members.total : 0)}`}
                  tone={tier === 'free' ? 'brand' : 'gold'}
                />
              );
            })}
          </div>
          <dl className="mt-5 grid grid-cols-2 gap-3 border-t border-line pt-4 text-sm sm:grid-cols-4">
            <div>
              <dt className="text-muted">Finished setup</dt>
              <dd className="font-semibold text-fg tabular-nums">{formatNumber(members.onboarded)}</dd>
            </div>
            <div>
              <dt className="text-muted">Suspended</dt>
              <dd className="font-semibold text-fg tabular-nums">{formatNumber(members.suspended)}</dd>
            </div>
            <div>
              <dt className="text-muted">Closed by members</dt>
              <dd className="font-semibold text-fg tabular-nums">{formatNumber(members.closed)}</dd>
            </div>
            <div>
              <dt className="text-muted">Team</dt>
              <dd className="font-semibold text-fg tabular-nums">{formatNumber(members.byRole.admin + members.byRole.moderator)}</dd>
            </div>
          </dl>
        </Card>

        <Card padding="lg">
          <CardHeader title="Platform" description={`Version ${platform.version}`} />
          <ul className="divide-y divide-line text-sm">
            <li className="flex items-center justify-between gap-3 py-2.5">
              <span className="text-muted">Registration</span>
              <Badge tone={platform.registration === 'open' ? 'success' : platform.registration === 'invite' ? 'info' : 'warning'}>
                {REGISTRATION_LABELS[platform.registration]}
              </Badge>
            </li>
            <li className="flex items-center justify-between gap-3 py-2.5">
              <span className="text-muted">Card payments</span>
              <Badge tone={platform.features.billing ? 'success' : 'neutral'}>{platform.features.billing ? 'Switched on' : 'Not set up'}</Badge>
            </li>
            <li className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 py-2.5">
              <span className="text-muted">Platform AI connection</span>
              <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
                {platform.features.ai ? null : (
                  <Link to="/settings/ai" className="touch-target inline-flex min-h-9 items-center font-semibold text-brand-text hover:underline">
                    Connect an API key
                  </Link>
                )}
                <Badge tone={platform.features.ai ? 'success' : 'neutral'}>{platform.features.ai ? 'Connected' : 'Not connected'}</Badge>
              </span>
            </li>
            <li className="flex items-center justify-between gap-3 py-2.5">
              <span className="text-muted">Lesson files with problems</span>
              <Badge tone={platform.contentProblems === 0 ? 'success' : 'warning'}>{formatNumber(platform.contentProblems)}</Badge>
            </li>
          </ul>
          <div className="mt-4 flex flex-wrap gap-x-5 gap-y-2 text-sm font-semibold">
            <Link to="/admin/settings" className="touch-target inline-flex min-h-9 items-center gap-1 text-brand-text hover:underline">
              Settings <ArrowRight className="size-4" aria-hidden="true" />
            </Link>
            <Link to="/admin/content" className="touch-target inline-flex min-h-9 items-center gap-1 text-brand-text hover:underline">
              Content health <ArrowRight className="size-4" aria-hidden="true" />
            </Link>
          </div>
        </Card>
      </div>

      {groups.length > 0 ? (
        <Section title="Activity by area" description="Counters reported by each part of the platform.">
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {groups.map(([name, counters]) => (
              <Card key={name} padding="md">
                <h3 className="text-subheading text-fg">{GROUP_TITLES[name] ?? humanize(name)}</h3>
                <dl className="mt-3 grid gap-2 text-sm">
                  {Object.entries(counters).map(([key, value]) => (
                    <div key={key} className="flex items-baseline justify-between gap-3">
                      <dt className="text-muted">{humanize(key)}</dt>
                      <dd className="font-semibold text-fg tabular-nums">{formatNumber(value)}</dd>
                    </div>
                  ))}
                </dl>
              </Card>
            ))}
          </div>
        </Section>
      ) : null}
    </>
  );
}
