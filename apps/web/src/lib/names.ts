import { ASPECTS } from '@cutroom/core';

/** Without the beginning they all share, but never without a whole name. */
function trimmed(names: readonly string[]): string[] {
  const parts = names.map((name) => name.split(' · '));
  let shared = 0;
  while (parts.length > 1 && parts.every((p) => p.length > shared + 1 && p[shared] === parts[0]![shared])) shared++;
  return parts.map((p) => p.slice(shared).join(' · '));
}

/** Names without what goes without saying: "H1 · 9:16" instead of "Halden pan ads · Pan that lasts · H1 · 9:16". */
export function shortNames(names: readonly string[]): string[] {
  const products = names.map((name) => name.split(' · ')[0]!);
  const short = [...names];
  for (const product of new Set(products)) {
    const kin = names.flatMap((_, i) => (products[i] === product ? [i] : []));
    trimmed(kin.map((i) => names[i]!)).forEach((name, n) => { short[kin[n]!] = name; });
  }
  // Two products with the same hooks would look alike.
  return new Set(short).size === new Set(names).size ? short : trimmed(names);
}

const collator = new Intl.Collator('en', { numeric: true });
const shapes = Object.keys(ASPECTS);
const rank = (name: string): string => name.replace(/\b\d{1,2}:\d{1,2}\b/g, (shape) => String(shapes.indexOf(shape)));
/** H2 before H10, the usual shape before the others, and a copy behind its original. */
export const inOrder = (a: string, b: string): number => collator.compare(rank(a), rank(b));

/** Only what tells names apart: "H1" and "H2" for "Pan · H1 · 9:16" and "Pan · H2 · 9:16". */
export function differences(names: readonly string[]): string[] {
  const turned = (name: string) => name.split(' · ').reverse().join(' · ');
  return trimmed(trimmed(names).map(turned)).map(turned);
}
