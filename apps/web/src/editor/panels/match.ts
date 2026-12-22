/** Whether every word is found somewhere in these texts. An empty search finds everything. */
export function matches(query: string, ...texts: (string | undefined)[]): boolean {
  const all = texts.join(' ').toLowerCase();
  return query.toLowerCase().split(/\s+/).every((word) => all.includes(word));
}
