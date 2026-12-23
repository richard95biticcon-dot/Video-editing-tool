/** Deep copy for plain data. Also works on immer drafts, which structuredClone refuses. */
export const clone = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T;

/** The way words are compared, without capitals, accents and quotation marks: "Café" is found by "cafe". */
export const plain = (text: string): string => text.toLowerCase().normalize('NFD').replace(/[\p{M}’'"“”]/gu, '');

/** Where the first of these values lies that is above `value`. They are in order, and it is their number when none is. */
export function firstAbove(values: readonly number[], value: number): number {
  let [lo, hi] = [0, values.length];
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (values[mid]! > value) hi = mid;
    else lo = mid + 1;
  }
  return lo;
}
