export function bytes(n: number): string {
  if (n < 1000) return `${n} B`;
  const units = ['KB', 'MB', 'GB', 'TB'];
  let value = n;
  let unit = -1;
  while (value >= 1000 && unit < units.length - 1) {
    value /= 1000;
    unit++;
  }
  return `${value < 10 ? value.toFixed(1) : Math.round(value)} ${units[unit]}`;
}

/** 0:07, 12:30, 1:02:03 */
export function clock(seconds: number): string {
  const s = Math.max(0, Math.round(seconds));
  const p = (n: number) => String(n).padStart(2, '0');
  return s >= 3600 ? `${Math.floor(s / 3600)}:${p(Math.floor(s / 60) % 60)}:${p(s % 60)}` : `${Math.floor(s / 60)}:${p(s % 60)}`;
}

export function money(usd: number): string {
  if (usd === 0) return '$0';
  if (usd < 0.01) return 'under 1¢';
  if (usd < 1) return `${Math.round(usd * 100)}¢`;
  return `$${usd.toFixed(2)}`;
}

export function ago(at: number, now = Date.now()): string {
  const minutes = Math.round((now - at) / 60000);
  if (minutes < 1) return 'just now';
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours} h ago`;
  const days = Math.round(hours / 24);
  if (days < 14) return days === 1 ? 'yesterday' : `${days} days ago`;
  return new Date(at).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
}

/** When something was filmed, 12 Dec, 10:15, from what the clock said there. The year only when it is another one. */
export function moment(at: string, now = new Date()): string {
  const [day = '', time] = at.split('T');
  const date = new Date(`${day}T00:00:00`);
  const on = date.toLocaleDateString(undefined, { day: 'numeric', month: 'short', ...(date.getFullYear() === now.getFullYear() ? {} : { year: 'numeric' }) });
  return time ? `${on}, ${time.slice(0, 5)}` : on;
}

/** How fast something plays: 50%, or 12.5% where a round number would be another speed. */
export const speedText = (speed: number): string => `${Number((speed * 100).toFixed(1))}%`;

export const plural = (n: number, one: string, many = `${one}s`): string => `${n.toLocaleString('en')} ${n === 1 ? one : many}`;

/** Every one of so many things: both, all 3 */
export const allOf = (n: number): string => (n === 2 ? 'both' : `all ${n.toLocaleString('en')}`);

/** Pan, lid and handle */
export const list = (names: readonly string[], last: 'and' | 'or' = 'and'): string => names.join(', ').replace(/, ([^,]*)$/, ` ${last} $1`);

export function cx(...names: (string | false | null | undefined)[]): string {
  return names.filter(Boolean).join(' ');
}
