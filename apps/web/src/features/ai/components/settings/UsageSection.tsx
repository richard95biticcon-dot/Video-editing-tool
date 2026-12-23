import { useState } from 'react';
import type { AiUsageDay, AiUsageSummary } from '@guild/shared/ai';
import { AI_TOOLS } from '@guild/shared/ai';
import { Button, Card, ErrorState, Section, SegmentedControl, Skeleton, SkeletonGroup, cn, formatCompactNumber, formatDate, formatNumber } from '@/ui';
import { useAiUsage } from '../../api.ts';
import { unit } from '../format.ts';

type Metric = 'credits' | 'requests';

const FEATURE_NAMES: Record<string, string> = {
  coach: 'Coach',
  lesson_coach: 'Lesson coach',
  ...Object.fromEntries(AI_TOOLS.map((tool) => [tool.id, tool.name])),
};

const DAYS = 30;

const dayLabel = (date: string): string => formatDate(`${date}T12:00:00Z`, 'short');

function describe(day: AiUsageDay): string {
  return `${dayLabel(day.date)}: ${formatNumber(day.credits)} ${unit(day.credits, 'credit')}, ${formatNumber(day.requests)} ${unit(day.requests, 'request')}`;
}

/**
 * One series over time, so: a plain bar per day in a single colour, anchored to the baseline. Hovering,
 * touching or dragging across the bars reads out the day; the same numbers are available as a table.
 */
function UsageChart({ days, metric }: { days: AiUsageDay[]; metric: Metric }) {
  const [active, setActive] = useState<number | null>(null);
  const max = Math.max(1, ...days.map((day) => day[metric]));
  const focused = active !== null ? days[active] : undefined;
  const first = days[0];
  const last = days.at(-1);
  const middle = days[Math.floor(days.length / 2)];
  const total = days.reduce((sum, day) => sum + day[metric], 0);

  return (
    <figure>
      <figcaption className="flex min-h-10 flex-wrap items-baseline justify-between gap-x-4 text-caption text-muted" aria-live="off">
        <span>{focused ? describe(focused) : `Last ${days.length} days: ${formatNumber(total)} ${metric === 'credits' ? unit(total, 'credit') : unit(total, 'request')}`}</span>
        <span className="tabular-nums text-faint">Peak {formatNumber(max === 1 && total === 0 ? 0 : max)} a day</span>
      </figcaption>
      <div
        role="img"
        aria-label={`${metric === 'credits' ? 'Credits spent' : 'Requests'} per day over the last ${days.length} days. Total ${formatNumber(total)}. The table below has every value.`}
        className="relative mt-1 flex h-36 items-end gap-0.5 border-b border-line-strong"
        onPointerLeave={() => setActive(null)}
      >
        {/* A recessive guide at the peak value. */}
        <span aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 border-t border-dashed border-line" />
        {days.map((day, index) => {
          const value = day[metric];
          return (
            <div
              key={day.date}
              // The whole column is the hit target, not just the mark.
              onPointerEnter={() => setActive(index)}
              onPointerDown={() => setActive(index)}
              className="flex h-full min-w-0 flex-1 items-end"
            >
              <div
                className={cn('w-full rounded-t-[4px] bg-viz-1 transition-opacity duration-(--duration-fast)', active !== null && active !== index && 'opacity-40')}
                style={{ height: value > 0 ? `max(3px, ${(value / max) * 100}%)` : 0 }}
              />
            </div>
          );
        })}
      </div>
      <div className="mt-1.5 flex justify-between text-caption text-faint" aria-hidden="true">
        <span>{first ? dayLabel(first.date) : ''}</span>
        <span>{middle ? dayLabel(middle.date) : ''}</span>
        <span>{last ? dayLabel(last.date) : ''}</span>
      </div>
    </figure>
  );
}

function UsageTable({ days }: { days: AiUsageDay[] }) {
  const used = days.filter((day) => day.requests > 0).reverse();
  if (used.length === 0) return <p className="text-[0.9375rem] text-muted">No AI requests in this period.</p>;
  return (
    <div className="max-h-72 overflow-auto rounded-lg border border-line">
      <table className="w-full text-left text-[0.9375rem]">
        <caption className="sr-only">AI use per day, most recent first. Days without use are left out.</caption>
        <thead className="sticky top-0 bg-wash text-caption text-muted">
          <tr>
            <th scope="col" className="px-3 py-2 font-semibold">
              Day
            </th>
            <th scope="col" className="px-3 py-2 text-right font-semibold">
              Requests
            </th>
            <th scope="col" className="px-3 py-2 text-right font-semibold">
              Credits
            </th>
            <th scope="col" className="hidden px-3 py-2 text-right font-semibold sm:table-cell">
              Tokens in
            </th>
            <th scope="col" className="hidden px-3 py-2 text-right font-semibold sm:table-cell">
              Tokens out
            </th>
          </tr>
        </thead>
        <tbody className="tabular-nums">
          {used.map((day) => (
            <tr key={day.date} className="border-t border-line">
              <th scope="row" className="px-3 py-2 font-medium text-fg">
                {dayLabel(day.date)}
              </th>
              <td className="px-3 py-2 text-right">{formatNumber(day.requests)}</td>
              <td className="px-3 py-2 text-right">{formatNumber(day.credits)}</td>
              <td className="hidden px-3 py-2 text-right sm:table-cell">{formatNumber(day.inputTokens)}</td>
              <td className="hidden px-3 py-2 text-right sm:table-cell">{formatNumber(day.outputTokens)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Stat({ label, value, detail }: { label: string; value: string; detail?: string }) {
  return (
    <div className="min-w-0">
      <p className="text-caption text-muted">{label}</p>
      <p className="font-display text-heading text-fg tabular-nums">{value}</p>
      {detail ? <p className="text-caption text-faint">{detail}</p> : null}
    </div>
  );
}

function UsageBody({ usage }: { usage: AiUsageSummary }) {
  // On an own key nothing costs credits, so requests are the measure that shows anything.
  const [metric, setMetric] = useState<Metric>(usage.totals.credits === 0 && usage.totals.requests > 0 ? 'requests' : 'credits');
  const [table, setTable] = useState(false);
  const { totals } = usage;

  return (
    <div className="flex flex-col gap-5">
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
        <Stat label="Requests" value={formatNumber(totals.requests)} detail={totals.ownKeyRequests > 0 ? `${formatNumber(totals.ownKeyRequests)} on your own key` : undefined} />
        <Stat label="Credits spent" value={formatNumber(totals.credits)} />
        <Stat label="Tokens" value={formatCompactNumber(totals.inputTokens + totals.outputTokens)} detail={`${formatCompactNumber(totals.inputTokens)} in, ${formatCompactNumber(totals.outputTokens)} out`} />
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <SegmentedControl
          label="What the chart shows"
          size="sm"
          value={metric}
          onValueChange={setMetric}
          options={[
            { value: 'credits', label: 'Credits' },
            { value: 'requests', label: 'Requests' },
          ]}
        />
        <Button variant="ghost" size="sm" onClick={() => setTable((current) => !current)} aria-expanded={table}>
          {table ? 'Hide the table' : 'Show as a table'}
        </Button>
      </div>
      <UsageChart days={usage.days} metric={metric} />
      {table ? <UsageTable days={usage.days} /> : null}

      {usage.byFeature.length > 0 ? (
        <div>
          <h3 className="text-sm font-semibold text-fg">Where it went</h3>
          <ul className="mt-2 flex flex-col divide-y divide-line">
            {usage.byFeature.map((entry) => (
              <li key={entry.feature} className="flex items-baseline justify-between gap-3 py-2 text-[0.9375rem]">
                <span className="min-w-0 truncate text-fg">{FEATURE_NAMES[entry.feature] ?? entry.feature}</span>
                <span className="shrink-0 text-muted tabular-nums">
                  {formatNumber(entry.requests)} {unit(entry.requests, 'request')} · {formatNumber(entry.credits)} {unit(entry.credits, 'credit')}
                </span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  );
}

/** Usage by day for the last 30 days, with totals and a split by feature. */
export function UsageSection() {
  const usage = useAiUsage(DAYS);
  return (
    <Section title="Your usage" description={`The last ${DAYS} days, in UTC days.`}>
      <Card>
        {usage.isPending ? (
          <SkeletonGroup label="Loading your usage" className="flex flex-col gap-4">
            <Skeleton className="h-12 w-2/3" />
            <Skeleton className="h-36" />
          </SkeletonGroup>
        ) : usage.isError ? (
          <ErrorState size="sm" error={usage.error} onRetry={() => void usage.refetch()} />
        ) : (
          <UsageBody usage={usage.data} />
        )}
      </Card>
    </Section>
  );
}
