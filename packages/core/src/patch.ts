/**
 * What an edit has changed, for undo: as few and as small patches as possible. The project before and the one after share everything that stayed the
 * same, so only what differs is looked at. Rows of things with an id, such as clips, are compared by it: one clip taken out of an hour of talk is one
 * patch, and thousands behind it moving up are a second one.
 */
import { freeze } from 'immer';
import { firstAbove } from './util';

export type Path = readonly (string | number)[];
export type Patch =
  | { op: 'set'; path: Path; value: unknown }
  | { op: 'unset'; path: Path }
  /** In a row: from `at` on, `out` things leave and those of `put` take their place. */
  | { op: 'splice'; path: Path; at: number; out: number; put: readonly unknown[] }
  /** In a row: `by` is added to this field of every thing from `from` up to `to`. */
  | { op: 'shift'; path: Path; from: number; to: number; field: string; by: number };

type Thing = Record<string | number, unknown>;
type Row = readonly (Thing & { id: string })[];

const isObject = (value: unknown): value is object => typeof value === 'object' && value !== null;
const isThing = (value: unknown): value is Thing => isObject(value) && !Array.isArray(value);
/** Every thing has an id, and each a different one. */
const isRow = (values: readonly unknown[]): values is Row => new Set(values.flatMap((v) => (isThing(v) && typeof v.id === 'string' ? [v.id] : []))).size === values.length;

/** Of these places the longest run that only goes up, as indexes: this is what has stayed, and everything else was moved past it. A place below 0 is none. */
function rising(places: readonly number[]): number[] {
  // For every length of a run the index it ends with, at the lowest place that is possible.
  const [ends, tops]: [number[], number[]] = [[], []];
  const before = places.map((place, i) => {
    if (place < 0) return -1;
    const length = firstAbove(tops, place);
    [ends[length], tops[length]] = [i, place];
    return ends[length - 1] ?? -1;
  });
  const run: number[] = [];
  for (let i = ends.at(-1) ?? -1; i >= 0; i = before[i]!) run.push(i);
  return run.reverse();
}

/** What leads from one project to the other, and what leads back. */
export function patchesBetween(before: object, after: object): readonly [patches: Patch[], inverse: Patch[]] {
  const [patches, inverse]: [Patch[], Patch[]] = [[], []];

  /** Of two different values under the same name `noted` is asked first. It says true when it has made patches of them itself. */
  function things(was: Thing, is: Thing, there: Path, back: Path, noted?: (key: string, was: unknown, is: unknown) => boolean): void {
    let common = 0;
    for (const key of Object.keys(is)) {
      const [a, b] = [was[key], is[key]];
      if (a === b && a !== undefined) common++;
      else if (Object.hasOwn(was, key)) {
        common++;
        if (!noted?.(key, a, b)) differ(a, b, [...there, key], [...back, key]);
      } else {
        patches.push({ op: 'set', path: [...there, key], value: b });
        inverse.push({ op: 'unset', path: [...back, key] });
      }
    }
    const old = Object.keys(was);
    if (common === old.length) return;
    for (const key of old) {
      if (Object.hasOwn(is, key)) continue;
      patches.push({ op: 'unset', path: [...there, key] });
      inverse.push({ op: 'set', path: [...back, key], value: was[key] });
    }
  }

  function rows(was: Row, is: Row, there: Path, back: Path): void {
    const places = new Map(was.map((one, i) => [one.id, i]));
    const stayed = rising(is.map(({ id }) => places.get(id) ?? -1)).map((to) => ({ from: places.get(is[to]!.id)!, to }));
    // First whatever came and went, so that everything has its final place for the rest.
    let [from, to] = [0, 0];
    for (const next of [...stayed, { from: was.length, to: is.length }]) {
      const [gone, come] = [was.slice(from, next.from), is.slice(to, next.to)];
      if (gone.length || come.length) {
        patches.push({ op: 'splice', path: there, at: to, out: gone.length, put: come });
        inverse.push({ op: 'splice', path: back, at: from, out: come.length, put: gone });
      }
      [from, to] = [next.from + 1, next.to + 1];
    }
    const moving = new Map<string, { from: number; to: number; count: number; by: number }>();
    const moved = (field: string): void => {
      const { from, to, count, by } = moving.get(field)!;
      moving.delete(field);
      if (count === 1) differ(was[from]![field], is[to]![field], [...there, to, field], [...back, from, field]);
      else {
        patches.push({ op: 'shift', path: there, from: to, to: to + count, field, by });
        inverse.push({ op: 'shift', path: back, from, to: from + count, field, by: -by });
      }
    };
    for (const { from, to } of stayed) {
      if (was[from] === is[to]) continue;
      things(was[from]!, is[to]!, [...there, to], [...back, from], (key, a, b) => {
        // Only what can be added and taken away again without a trace.
        if (typeof a !== 'number' || typeof b !== 'number' || a + (b - a) !== b || b - (b - a) !== a) return false;
        const run = moving.get(key);
        if (run && run.by === b - a && run.from + run.count === from && run.to + run.count === to) run.count++;
        else {
          if (run) moved(key);
          moving.set(key, { from, to, count: 1, by: b - a });
        }
        return true;
      });
    }
    for (const field of [...moving.keys()]) moved(field);
  }

  function differ(was: unknown, is: unknown, there: Path, back: Path): void {
    if (Object.is(was, is)) return;
    if (isThing(was) && isThing(is)) return things(was, is, there, back);
    if (Array.isArray(was) && Array.isArray(is)) {
      if (was.length && is.length && isRow(was) && isRow(is)) return rows(was, is, there, back);
      if (JSON.stringify(was) === JSON.stringify(is)) return;
    }
    patches.push({ op: 'set', path: there, value: is });
    inverse.push({ op: 'set', path: back, value: was });
  }

  differ(before, after, [], []);
  return [patches, inverse];
}

/** The project with these patches. What they do not touch stays the very same, so nobody has to draw it or work it out again. */
export function withPatches<T extends object>(project: T, patches: readonly Patch[]): T {
  const own = new Set<unknown>();
  const copied = (value: unknown, path: Path): Thing => {
    if (own.has(value)) return value as Thing;
    if (!isObject(value)) throw new Error(`There is nothing at ${path.join('/')} to change.`);
    const copy = Array.isArray(value) ? [...(value as unknown[])] : { ...value };
    own.add(copy);
    return copy as Thing;
  };
  const next = copied(project, []);
  const at = (path: Path): Thing => path.reduce<Thing>((parent, key) => (parent[key] = copied(parent[key], path)) as Thing, next);
  for (const patch of patches) {
    const { path } = patch;
    if (patch.op === 'splice') (at(path) as unknown as unknown[]).splice(patch.at, patch.out, ...patch.put.map((one) => freeze(one, true)));
    else if (patch.op === 'shift') {
      const row = at(path);
      for (let i = patch.from; i < patch.to; i++) ((row[i] = copied(row[i], path))[patch.field] as number) += patch.by;
    }
    else if (patch.op === 'set') at(path.slice(0, -1))[path.at(-1)!] = freeze(patch.value, true);
    else delete at(path.slice(0, -1))[path.at(-1)!];
  }
  for (const copy of own) Object.freeze(copy);
  return next as T;
}
