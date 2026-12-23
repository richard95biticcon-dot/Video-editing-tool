/** Formatting helpers shared by every feature. All of them accept ISO strings, timestamps or Date objects. */

export type DateInput = string | number | Date;

const LOCALE: string | undefined = undefined; // the member's browser locale

function toDate(input: DateInput): Date {
  return input instanceof Date ? input : new Date(input);
}

const numberFormat = new Intl.NumberFormat(LOCALE);
const compactFormat = new Intl.NumberFormat(LOCALE, { notation: 'compact', maximumFractionDigits: 1 });

/** 12840 -> "12,840" */
export function formatNumber(value: number): string {
  return numberFormat.format(value);
}

/** 12840 -> "12.8K". Use for counters where space is tight. */
export function formatCompactNumber(value: number): string {
  return compactFormat.format(value);
}

/** 0.4267 -> "43%" */
export function formatPercent(ratio: number, fractionDigits = 0): string {
  const safe = Number.isFinite(ratio) ? ratio : 0;
  return new Intl.NumberFormat(LOCALE, { style: 'percent', maximumFractionDigits: fractionDigits }).format(safe);
}

/** 49 -> "$49"; 49.5 -> "$49.50". `currency` is an ISO code such as CURRENCY from @guild/shared. */
export function formatMoney(amount: number, currency: string): string {
  return new Intl.NumberFormat(LOCALE, {
    style: 'currency',
    currency: currency.toUpperCase(),
    minimumFractionDigits: Number.isInteger(amount) ? 0 : 2,
  }).format(amount);
}

/** pluralize(1, 'lesson') -> "1 lesson"; pluralize(3, 'lesson') -> "3 lessons"; pluralize(2, 'reply', 'replies') */
export function pluralize(count: number, singular: string, plural = `${singular}s`): string {
  return `${formatNumber(count)} ${count === 1 ? singular : plural}`;
}

/** Reading or watching time: 8 -> "8 min", 95 -> "1 hr 35 min", 120 -> "2 hr" */
export function formatDuration(minutes: number): string {
  const total = Math.max(0, Math.round(minutes));
  if (total < 60) return `${total} min`;
  const hours = Math.floor(total / 60);
  const rest = total % 60;
  return rest === 0 ? `${hours} hr` : `${hours} hr ${rest} min`;
}

const relativeFormat = new Intl.RelativeTimeFormat(LOCALE, { numeric: 'auto' });

const UNITS: ReadonlyArray<[unit: Intl.RelativeTimeFormatUnit, seconds: number]> = [
  ['year', 365 * 24 * 3600],
  ['month', 30 * 24 * 3600],
  ['week', 7 * 24 * 3600],
  ['day', 24 * 3600],
  ['hour', 3600],
  ['minute', 60],
];

/** "just now", "5 minutes ago", "yesterday", "in 3 days", "last month" */
export function formatRelativeTime(input: DateInput, now: DateInput = Date.now()): string {
  const seconds = Math.round((toDate(input).getTime() - toDate(now).getTime()) / 1000);
  if (!Number.isFinite(seconds)) return '';
  const magnitude = Math.abs(seconds);
  if (magnitude < 45) return 'just now';
  for (const [unit, size] of UNITS) {
    if (magnitude >= size) return relativeFormat.format(Math.trunc(seconds / size), unit);
  }
  return relativeFormat.format(seconds < 0 ? -1 : 1, 'minute');
}

/** Compact relative time for dense lists: "now", "5m", "3h", "2d", "6w", then a short date. */
export function formatShortRelativeTime(input: DateInput, now: DateInput = Date.now()): string {
  const date = toDate(input);
  const seconds = Math.abs(Math.round((date.getTime() - toDate(now).getTime()) / 1000));
  if (!Number.isFinite(seconds)) return '';
  if (seconds < 45) return 'now';
  if (seconds < 3600) return `${Math.max(1, Math.round(seconds / 60))}m`;
  if (seconds < 24 * 3600) return `${Math.round(seconds / 3600)}h`;
  if (seconds < 7 * 24 * 3600) return `${Math.round(seconds / (24 * 3600))}d`;
  if (seconds < 8 * 7 * 24 * 3600) return `${Math.round(seconds / (7 * 24 * 3600))}w`;
  return formatDate(date, 'short');
}

/** "Mar 4, 2026" (medium), "Mar 4" (short, the year is added when it is not the current one), "March 4, 2026" (long) */
export function formatDate(input: DateInput, style: 'short' | 'medium' | 'long' = 'medium'): string {
  const date = toDate(input);
  if (Number.isNaN(date.getTime())) return '';
  if (style === 'short') {
    const sameYear = date.getFullYear() === new Date().getFullYear();
    return date.toLocaleDateString(LOCALE, { month: 'short', day: 'numeric', year: sameYear ? undefined : 'numeric' });
  }
  return date.toLocaleDateString(LOCALE, { month: style === 'long' ? 'long' : 'short', day: 'numeric', year: 'numeric' });
}

/** "3:30 PM" */
export function formatTime(input: DateInput): string {
  const date = toDate(input);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleTimeString(LOCALE, { hour: 'numeric', minute: '2-digit' });
}

/** "Mar 4, 2026, 3:30 PM" */
export function formatDateTime(input: DateInput): string {
  const date = toDate(input);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleString(LOCALE, { month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' });
}

/** "Ada Lovelace" -> "AL"; "ada" -> "A" */
export function initialsOf(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return '?';
  const first = [...(words[0] ?? '')][0] ?? '';
  const last = words.length > 1 ? ([...(words.at(-1) ?? '')][0] ?? '') : '';
  return (first + last).toUpperCase();
}

/** Stable 32-bit hash of a string (FNV-1a). Used for deterministic avatar colours. */
export function hashString(value: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < value.length; i += 1) {
    hash ^= value.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}
