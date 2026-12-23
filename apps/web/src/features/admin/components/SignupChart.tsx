import { useMemo, useState } from 'react';
import type { SignupDay } from '@guild/shared/admin';
import { cn } from '@/lib/cn.ts';
import { Button, formatNumber, pluralize } from '@/ui';

interface Bucket {
  /** stable key: the first day of the bucket */
  key: string;
  label: string;
  count: number;
}

const dayFormat = new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric', timeZone: 'UTC' });
/** Days arrive as UTC calendar days ("2026-03-04"); format them in UTC so the label never slips a day. */
const formatDay = (date: string): string => dayFormat.format(new Date(`${date}T00:00:00.000Z`));

/** Daily bars up to about six weeks; longer ranges are summed into weeks so each bar stays wide enough to read. */
function toBuckets(days: ReadonlyArray<SignupDay>): { buckets: Bucket[]; unit: 'day' | 'week' } {
  if (days.length <= 45) return { unit: 'day', buckets: days.map((day) => ({ key: day.date, label: formatDay(day.date), count: day.count })) };
  const buckets: Bucket[] = [];
  // Count back from today, so the most recent week is always a whole one.
  for (let end = days.length; end > 0; end -= 7) {
    const week = days.slice(Math.max(0, end - 7), end);
    const first = week[0];
    const last = week[week.length - 1];
    if (!first || !last) continue;
    buckets.unshift({
      key: first.date,
      label: first.date === last.date ? formatDay(first.date) : `${formatDay(first.date)} to ${formatDay(last.date)}`,
      count: week.reduce((sum, day) => sum + day.count, 0),
    });
  }
  return { unit: 'week', buckets };
}

/** The top of the value axis: a round number at or above the largest bar, and never below 4 so small counts get whole ticks. */
function axisMax(largest: number): number {
  if (largest <= 4) return 4;
  const magnitude = 10 ** Math.floor(Math.log10(largest));
  for (const step of [1, 2, 5, 10]) if (largest <= step * magnitude) return step * magnitude;
  return 10 * magnitude;
}

/**
 * Sign-ups over time as one series of columns. Pointing at (or tapping) a column shows its exact value; the
 * same numbers are available as a table for keyboard and screen-reader users.
 */
export function SignupChart({ days }: { days: ReadonlyArray<SignupDay> }) {
  const { buckets, unit } = useMemo(() => toBuckets(days), [days]);
  const [active, setActive] = useState<number | null>(null);
  const [asTable, setAsTable] = useState(false);

  const total = buckets.reduce((sum, bucket) => sum + bucket.count, 0);
  const peak = buckets.reduce<Bucket | null>((best, bucket) => (best === null || bucket.count > best.count ? bucket : best), null);
  const top = axisMax(peak?.count ?? 0);
  const ticks = [top, top / 2, 0];
  const activeBucket = active === null ? null : (buckets[active] ?? null);
  const summary =
    total === 0
      ? `No sign-ups in this period.`
      : `${pluralize(total, 'sign-up')} in this period${peak ? `, the most in one ${unit} was ${formatNumber(peak.count)} (${peak.label})` : ''}.`;

  const first = buckets[0];
  const middle = buckets[Math.floor((buckets.length - 1) / 2)];
  const last = buckets[buckets.length - 1];

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-muted">{unit === 'week' ? 'New members per week' : 'New members per day'}</p>
        <Button variant="ghost" size="sm" aria-pressed={asTable} onClick={() => setAsTable((value) => !value)}>
          {asTable ? 'Show as chart' : 'Show as table'}
        </Button>
      </div>

      {asTable ? (
        <div role="region" aria-label="Sign-ups as a table" tabIndex={0} className="max-h-64 overflow-y-auto rounded-lg border border-line">
          <table className="w-full text-sm">
            <thead className="sticky top-0 bg-wash text-left text-xs text-muted">
              <tr>
                <th scope="col" className="px-3 py-2 font-semibold">
                  {unit === 'week' ? 'Week' : 'Day'}
                </th>
                <th scope="col" className="px-3 py-2 text-right font-semibold">
                  Sign-ups
                </th>
              </tr>
            </thead>
            <tbody>
              {buckets.map((bucket) => (
                <tr key={bucket.key} className="border-t border-line">
                  <th scope="row" className="px-3 py-1.5 text-left font-normal text-fg">
                    {bucket.label}
                  </th>
                  <td className="px-3 py-1.5 text-right text-fg tabular-nums">{formatNumber(bucket.count)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="flex gap-2">
          {/* Value axis: three clean ticks, in the muted text ink. */}
          <div className="flex h-40 w-7 shrink-0 flex-col justify-between text-right text-[0.6875rem] leading-none text-faint tabular-nums" aria-hidden="true">
            {ticks.map((tick) => (
              <span key={tick} className="first:-translate-y-1/2 last:translate-y-1/2">
                {formatNumber(tick)}
              </span>
            ))}
          </div>
          <div className="min-w-0 flex-1">
            <div role="img" aria-label={summary} className="relative h-40" onPointerLeave={() => setActive(null)}>
              {/* Hairline grid behind the columns; the bottom one is the baseline every column grows from. */}
              <div className="absolute inset-0 flex flex-col justify-between" aria-hidden="true">
                {ticks.map((tick) => (
                  <span key={tick} className={cn('h-px w-full', tick === 0 ? 'bg-line-strong' : 'bg-line')} />
                ))}
              </div>
              <div className="absolute inset-0 flex items-stretch">
                {buckets.map((bucket, index) => (
                  // The whole slot is the hover target, which is far easier to hit than a thin column.
                  <div
                    key={bucket.key}
                    className="flex min-w-0 flex-1 items-end justify-center px-px"
                    onPointerEnter={() => setActive(index)}
                    onPointerDown={() => setActive(index)}
                  >
                    <div
                      className={cn(
                        'w-full max-w-6 rounded-t-xs bg-viz-1 transition-opacity duration-(--duration-fast)',
                        active !== null && active !== index && 'opacity-45',
                      )}
                      style={{ height: bucket.count === 0 ? 0 : `max(3px, ${(bucket.count / top) * 100}%)` }}
                    />
                  </div>
                ))}
              </div>
              {activeBucket && active !== null ? (
                <div
                  className={cn(
                    'pointer-events-none absolute -top-2 z-10 -translate-y-full rounded-md border border-line bg-raised px-2.5 py-1.5 text-xs whitespace-nowrap shadow-md',
                    active < buckets.length / 3 ? 'translate-x-0' : active > (buckets.length * 2) / 3 ? '-translate-x-full' : '-translate-x-1/2',
                  )}
                  style={{ left: `${((active + 0.5) / buckets.length) * 100}%` }}
                >
                  <span className="font-semibold text-fg">{pluralize(activeBucket.count, 'sign-up')}</span>
                  <span className="ml-1.5 text-muted">{activeBucket.label}</span>
                </div>
              ) : null}
            </div>
            <div className="mt-2 flex justify-between text-[0.6875rem] text-faint" aria-hidden="true">
              <span>{first?.label.split(' to ')[0]}</span>
              {buckets.length > 2 ? <span>{middle?.label.split(' to ')[0]}</span> : null}
              {buckets.length > 1 ? <span>{last?.label.split(' to ').at(-1)}</span> : null}
            </div>
          </div>
        </div>
      )}
      <p className="mt-3 text-sm text-muted">{summary}</p>
    </div>
  );
}
