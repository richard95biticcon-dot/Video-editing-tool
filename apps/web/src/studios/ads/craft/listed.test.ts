import type { AdHook } from '@cutroom/core';
import { expect, it } from 'vitest';
import { listed } from './listed';

const hook = (id: string, picked = false) => ({ id, picked }) as AdHook;
const ids = (list: AdHook[]) => list.map((h) => h.id);

it('shows new hooks in front whatever the filter says, until somebody chooses again', () => {
  const old = [hook('a', true), hook('b')];
  const inTest = (h: AdHook) => h.picked;
  expect(listed(old, null, inTest)).toEqual({ fresh: [], rest: [old[0]] });
  const now = [...old, hook('c'), hook('d', true)];
  const { fresh, rest } = listed(now, new Set(ids(old)), inTest);
  expect([ids(fresh), ids(rest)]).toEqual([['c', 'd'], ['a']]);
  expect(ids(listed(now, new Set(ids(now)), inTest).rest)).toEqual(['a', 'd']);
});
