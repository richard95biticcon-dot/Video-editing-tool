import { ACTIVITY_WEEKS, addUtcDays, type ActivityCalendar as ActivityCalendarData, type ActivityDay } from '@guild/shared/gamification';
import { cn } from '@/lib/cn.ts';
import { formatNumber, pluralize } from '@/ui';

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'] as const;
const WEEKDAY_NAMES = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'] as const;

/** Days are UTC days, so they are formatted in UTC too: the cell for "2027-03-10" always reads March 10. */
const formatDay = (day: string, options: Intl.DateTimeFormatOptions): string =>
  new Date(`${day}T00:00:00.000Z`).toLocaleDateString(undefined, { timeZone: 'UTC', ...options });

/** 0 (nothing) to 4 (a big day). A day with XP but no lesson (community activity) still shows as active. */
function intensity(day: ActivityDay): 0 | 1 | 2 | 3 | 4 {
  if (day.lessons >= 4) return 4;
  if (day.lessons === 3) return 3;
  if (day.lessons === 2) return 2;
  if (day.lessons === 1 || day.xp > 0) return 1;
  return 0;
}

const LEVELS = ['bg-fg/8', 'bg-brand/30', 'bg-brand/55', 'bg-brand/80', 'bg-brand'] as const;

function describe(day: ActivityDay): string {
  const date = formatDay(day.date, { weekday: 'long', month: 'long', day: 'numeric' });
  if (day.lessons === 0 && day.xp === 0) return `${date}: no activity`;
  const parts: string[] = [];
  if (day.lessons > 0) parts.push(pluralize(day.lessons, 'lesson'));
  if (day.xp > 0) parts.push(`${formatNumber(day.xp)} XP`);
  return `${date}: ${parts.join(', ')}`;
}

export interface ActivityCalendarProps {
  calendar: ActivityCalendarData;
  className?: string;
}

/**
 * The last twelve weeks as a grid: one column per week (Monday to Sunday), one cell per day, darker for more
 * lessons. It is a real table, so a screen reader can walk it by week and by weekday.
 */
export function ActivityCalendar({ calendar, className }: ActivityCalendarProps) {
  const byDate = new Map(calendar.days.map((day) => [day.date, day]));
  const weeks = Array.from({ length: ACTIVITY_WEEKS }, (_, index) => addUtcDays(calendar.start, index * 7));
  const activeDays = calendar.days.filter((day) => intensity(day) > 0).length;
  const lessons = calendar.days.reduce((sum, day) => sum + day.lessons, 0);
  const xp = calendar.days.reduce((sum, day) => sum + day.xp, 0);
  const totals = [
    { label: 'Lessons', value: lessons },
    { label: 'Active days', value: activeDays },
    { label: 'XP earned', value: xp },
  ];

  return (
    <div className={cn('flex flex-col gap-5 lg:flex-row lg:items-center lg:gap-10', className)}>
      <div className="min-w-0 flex-1 lg:max-w-lg">
        <table className="w-full max-w-lg table-fixed border-separate border-spacing-[3px] sm:border-spacing-1">
          <caption className="sr-only">Lessons completed per day over the last {ACTIVITY_WEEKS} weeks</caption>
          <thead>
            <tr>
              <td className="w-8" />
              {weeks.map((weekStart, index) => {
                const month = formatDay(weekStart, { month: 'short' });
                const previous = index > 0 ? formatDay(weeks[index - 1] ?? weekStart, { month: 'short' }) : null;
                return (
                  <th key={weekStart} scope="col" className="h-4 p-0 text-left align-bottom text-[0.625rem] leading-none font-medium text-faint">
                    <span className="sr-only">Week of {formatDay(weekStart, { month: 'long', day: 'numeric' })}</span>
                    {month !== previous ? (
                      <span aria-hidden="true" className="block w-0 whitespace-nowrap">
                        {month}
                      </span>
                    ) : null}
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {WEEKDAYS.map((weekday, row) => (
              <tr key={weekday}>
                <th scope="row" className="p-0 pr-1 text-left text-[0.625rem] leading-none font-medium text-faint">
                  <span className="sr-only">{WEEKDAY_NAMES[row]}</span>
                  {row % 2 === 0 ? <span aria-hidden="true">{weekday}</span> : null}
                </th>
                {weeks.map((weekStart) => {
                  const date = addUtcDays(weekStart, row);
                  const day = byDate.get(date);
                  // Days of the current week that have not happened yet.
                  if (!day) return <td key={date} className="p-0" />;
                  const label = describe(day);
                  return (
                    <td key={date} className="p-0">
                      <span
                        title={label}
                        data-level={intensity(day)}
                        className={cn(
                          'block aspect-square w-full rounded-[4px]',
                          LEVELS[intensity(day)],
                          date === calendar.end && 'ring-2 ring-fg/45 ring-offset-1 ring-offset-surface',
                        )}
                      />
                      <span className="sr-only">{label}</span>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
        <p className="mt-3 flex max-w-lg items-center justify-end gap-1 text-caption text-muted" aria-hidden="true">
          Less
          {LEVELS.map((level) => (
            <span key={level} className={cn('size-3 rounded-[3px]', level)} />
          ))}
          More
        </p>
      </div>
      <dl className="grid grid-cols-3 gap-3 border-t border-line pt-4 lg:w-44 lg:grid-cols-1 lg:gap-5 lg:border-t-0 lg:border-l lg:pt-0 lg:pl-10">
        {totals.map((total) => (
          <div key={total.label} className="flex flex-col-reverse">
            <dt className="text-caption text-muted">{total.label}</dt>
            <dd className="font-display text-2xl leading-tight font-semibold tabular-nums">{formatNumber(total.value)}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
