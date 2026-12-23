import { useSyncExternalStore } from 'react';
import { formatDateTime, formatRelativeTime, formatShortRelativeTime, type DateInput } from './format.ts';

// One shared minute ticker for every <RelativeTime> on the page.
const listeners = new Set<() => void>();
let timer: ReturnType<typeof setInterval> | null = null;
let tick = 0;

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  timer ??= setInterval(() => {
    tick += 1;
    listeners.forEach((l) => l());
  }, 30_000);
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0 && timer) {
      clearInterval(timer);
      timer = null;
    }
  };
}

export interface RelativeTimeProps {
  date: DateInput;
  /** "5m" instead of "5 minutes ago". */
  short?: boolean;
  className?: string;
}

/** A <time> element that reads "5 minutes ago", stays current, and shows the exact moment on hover. */
export function RelativeTime({ date, short = false, className }: RelativeTimeProps) {
  useSyncExternalStore(subscribe, () => tick, () => 0);
  const value = date instanceof Date ? date : new Date(date);
  if (Number.isNaN(value.getTime())) return null;
  return (
    <time dateTime={value.toISOString()} title={formatDateTime(value)} className={className}>
      {short ? formatShortRelativeTime(value) : formatRelativeTime(value)}
    </time>
  );
}
