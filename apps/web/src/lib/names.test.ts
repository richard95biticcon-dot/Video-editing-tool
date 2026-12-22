import { expect, it } from 'vitest';
import { differences, inOrder, shortNames } from './names';

it('drops what all names begin with, and never a whole name', () => {
  expect(shortNames(['Pan · PAS · H1 · 9:16', 'Pan · PAS · H1 · 1:1', 'Pan · PAS · H2 · 9:16'])).toEqual(['H1 · 9:16', 'H1 · 1:1', 'H2 · 9:16']);
  expect(shortNames(['Summer ad', 'Summer ad · Berlin', 'Summer ad · Rome'])).toEqual(['Summer ad', 'Summer ad · Berlin', 'Summer ad · Rome']);
  expect(shortNames(['Pan · H1', 'Tea · H1'])).toEqual(['Pan · H1', 'Tea · H1']);
  expect(shortNames(['Pan · PAS · H1'])).toEqual(['Pan · PAS · H1']);
  // One that has nothing in common with the others does not make them long. Two products with the same hooks do.
  expect(shortNames(['Spring', 'Pan · PAS · H1', 'Pan · PAS · H2'])).toEqual(['Spring', 'H1', 'H2']);
  expect(shortNames(['Pan · H1', 'Pan · H2', 'Tea · H1', 'Tea · H2'])).toEqual(['Pan · H1', 'Pan · H2', 'Tea · H1', 'Tea · H2']);
  expect(shortNames([])).toEqual([]);
});

it('gives only what tells names apart', () => {
  expect(differences(['Pan · PAS · H1 · 9:16', 'Pan · PAS · H2 · 9:16'])).toEqual(['H1', 'H2']);
  expect(differences(['Pan · H1 · 9:16', 'Pan · H2 · 1:1'])).toEqual(['H1 · 9:16', 'H2 · 1:1']);
  expect(differences(['Clip 1', 'Clip 2'])).toEqual(['Clip 1', 'Clip 2']);
});

it('puts names in the order of hooks, shapes and copies', () => {
  const names = ['Pan · H1 · 9:16', 'Pan · H1 · 9:16 · Halden 24', 'Pan · H1 · 1:1', 'Pan · H2 · 9:16', 'Pan · H2 · 9:16 v2', 'Pan · H10 · 9:16'];
  expect([...names].reverse().sort(inOrder)).toEqual(names);
});
