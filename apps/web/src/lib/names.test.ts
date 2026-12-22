import { expect, it } from 'vitest';
import { shortNames } from './names';

it('drops what all names begin with, and never a whole name', () => {
  expect(shortNames(['Pan · PAS · H1 · 9:16', 'Pan · PAS · H1 · 1:1', 'Pan · PAS · H2 · 9:16'])).toEqual(['H1 · 9:16', 'H1 · 1:1', 'H2 · 9:16']);
  expect(shortNames(['Summer ad', 'Summer ad · Berlin', 'Summer ad · Rome'])).toEqual(['Summer ad', 'Summer ad · Berlin', 'Summer ad · Rome']);
  expect(shortNames(['Pan · H1', 'Tea · H1'])).toEqual(['Pan · H1', 'Tea · H1']);
  expect(shortNames(['Pan · PAS · H1'])).toEqual(['Pan · PAS · H1']);
  expect(shortNames([])).toEqual([]);
});
