/** How the rules word what they found. */

/** Text as people see it: one line, without the marks for emphasis. */
export const plain = (text: string): string => text.replace(/\*([^*]+)\*/g, '$1').replace(/\s+/g, ' ').trim();

export function quote(text: string, max = 48): string {
  const line = plain(text);
  return `"${line.length > max ? `${line.slice(0, max - 1).trimEnd()}…` : line}"`;
}

/** "a", "a and b", "a, b and 4 more" */
export function listed(items: string[], max = 3): string {
  const all = [...new Set(items)];
  const named = all.length > max ? all.slice(0, max - 1) : all;
  const last = all.length > max ? `${all.length - named.length} more` : named.pop()!;
  return named.length ? `${named.join(', ')} and ${last}` : last;
}

/** Lengths people can picture: "0.4 seconds", "12 seconds", "3 minutes". */
export function lasts(seconds: number): string {
  if (seconds >= 120) return `${Math.round(seconds / 6) / 10} minutes`;
  const value = seconds < 10 ? Number(seconds.toFixed(1)) : Math.round(seconds);
  return `${value} ${value === 1 ? 'second' : 'seconds'}`;
}
