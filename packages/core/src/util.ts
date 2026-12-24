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

/** Parts a row of so many things where it costs the least. `priceOf` is what those from `first` up to `to` cost together, null when they are too many, as more would be too. One alone always has a price. */
export function partWell(count: number, priceOf: (first: number, to: number) => number | null): [first: number, to: number][] {
  const [best, from] = [[0], [0]];
  for (let to = 1; to <= count; to++) {
    best[to] = Infinity;
    for (let first = to - 1; first >= 0; first--) {
      const price = priceOf(first, to);
      if (price === null) break;
      if (best[first]! + price < best[to]!) [best[to], from[to]] = [best[first]! + price, first];
    }
  }
  const parts: [number, number][] = [];
  for (let to = count; to > 0; to = from[to]!) parts.unshift([from[to]!, to]);
  return parts;
}

/** 128 bits of a text: enough to tell apart whatever a person will ever make. */
export function digest(text: string): string {
  let [a, b, c, d] = [0xdeadbeef, 0x41c6ce57, 0x9e3779b9, 0x85ebca6b];
  for (let i = 0; i < text.length; i++) {
    const char = text.charCodeAt(i);
    a = Math.imul(a ^ char, 2654435761);
    b = Math.imul(b ^ char, 1597334677);
    c = Math.imul(c ^ char, 2246822519);
    d = Math.imul(d ^ char, 3266489917);
  }
  // Every bit of one part has to matter for the others.
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(c ^ (c >>> 13), 3266489909);
  c = Math.imul(c ^ (c >>> 16), 2246822507) ^ Math.imul(d ^ (d >>> 13), 3266489909);
  d = Math.imul(d ^ (d >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return [a, b, c, d].map((part) => (part >>> 0).toString(36).padStart(7, '0')).join('');
}

/** Everything that changes gets a new identity, so what is known about one object is worked out once. */
export function once<K extends object, V>(work: (of: K) => V): (of: K) => V {
  const known = new WeakMap<K, V>();
  return (of) => {
    let found = known.get(of);
    if (found === undefined) known.set(of, (found = work(of)));
    return found;
  };
}

/** Things that have something in common, in the order in which they come. */
export function grouped<T, K>(items: Iterable<T>, keyOf: (item: T) => K): Map<K, T[]> {
  const groups = new Map<K, T[]>();
  for (const item of items) {
    const group = groups.get(keyOf(item));
    if (group) group.push(item);
    else groups.set(keyOf(item), [item]);
  }
  return groups;
}
