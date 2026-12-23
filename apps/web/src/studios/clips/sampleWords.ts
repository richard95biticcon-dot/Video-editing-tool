/** Letters that a line of a sample holds at a size at which the look can still be told. */
const LINE = 13;
/** The first words of a headline on two lines, as many as can be read in a sample. Where it can, it does not end on a little word such as "the". */
export function beginning(headline: string): string {
  const all = headline.replace(/\*/g, '').trim().split(/\s+/);
  if (all.length < 2) return all[0] || 'What it\nis about';
  const lines = (n: number): [string, string] => {
    const cuts = all.slice(1, n).map((_, i): [string, string] => [all.slice(0, i + 1).join(' '), all.slice(i + 1, n).join(' ')]);
    return cuts.sort((a, b) => Math.abs(a[0].length - a[1].length) - Math.abs(b[0].length - b[1].length))[0]!;
  };
  const fits = all.flatMap((_, i) => (i > 1 && lines(i + 1).every((line) => line.length <= LINE) ? i + 1 : [])).reverse();
  return lines(fits.find((n) => n === all.length || all[n - 1]!.length > 3) ?? fits[0] ?? 2).join('\n');
}
