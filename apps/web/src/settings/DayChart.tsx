/** One column per day of this month. The list of charges below it holds the same amounts as text. */
import type { SpendEntry, SpendSummary } from '@cutroom/core';
import { useMemo, useState, type KeyboardEvent } from 'react';
import { money } from '../lib/format';
import css from './settings.module.css';
import { monthOf, roundUp } from './spending';

/** Days with a number under them. */
const isNamed = (day: number): boolean => day % 7 === 1;
const scale = (usd: number): string => money(usd).replace('.00', '');

export function DayChart({ entries, spend }: { entries: SpendEntry[]; spend: SpendSummary }) {
  const { days, since, today } = useMemo(() => {
    const now = new Date();
    return { ...monthOf(entries, spend.month, now), today: now };
  }, [entries, spend.month]);
  const [active, setActive] = useState<number | null>(null);
  const last = today.getDate();
  const amounts = days.map((usd, i) => (i + 1 === last ? spend.today : usd));
  const most = Math.max(...amounts.map((usd) => usd ?? 0));
  const top = most > 0 ? roundUp(most) : 1;
  // Today's sum comes with the summary, so it is known even when the list ends today.
  const first = Math.min(since ?? 1, last);
  const dateOf = (day: number) => new Date(today.getFullYear(), today.getMonth(), day).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'long' });
  const move = (event: KeyboardEvent) => {
    const day = { ArrowLeft: (active ?? last) - 1, ArrowRight: (active ?? first - 1) + 1, Home: first, End: last }[event.key];
    if (day === undefined) return;
    event.preventDefault();
    setActive(Math.min(last, Math.max(first, day)));
  };
  if (first === last) return null;
  return (
    <section>
      <h4>Spent per day in {today.toLocaleDateString(undefined, { month: 'long' })}</h4>
      <div className={css.chart}>
        <span>{scale(top)}</span>
        <span>{scale(top / 2)}</span>
        <div
          className={css.plot} tabIndex={0} role="group" aria-label={`Spent per day this month, ${money(most)} at most. Use the arrow keys to go through the days.`}
          onKeyDown={move} onFocus={() => setActive((day) => day ?? last)} onBlur={() => setActive(null)} onPointerLeave={() => setActive(null)}
        >
          {amounts.map((usd, i) => (
            <span key={i} data-active={active === i + 1 || undefined} data-unknown={i + 1 < first || undefined} onPointerEnter={() => setActive(usd === null ? null : i + 1)}>
              {usd ? <i style={{ height: `max(2px, ${(usd / top) * 100}%)` }} /> : null}
              {isNamed(i + 1) && <small>{i + 1}</small>}
            </span>
          ))}
          {active !== null && (
            <p style={{ left: `clamp(64px, ${((active - 0.5) / days.length) * 100}%, calc(100% - 64px))`, bottom: `min(${((amounts[active - 1] ?? 0) / top) * 100}% + 6px, 100% - 20px)` }} aria-live="polite">
              <b>{money(amounts[active - 1] ?? 0)}</b>{active === last ? 'Today' : dateOf(active)}
            </p>
          )}
        </div>
      </div>
      {since !== null && <p className={css.note}>The days before {dateOf(first)} are left out, because only the newest charges are kept at hand. The sums above count all of them.</p>}
    </section>
  );
}
