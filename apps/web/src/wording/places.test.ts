import type { WrittenPlace } from '@cutroom/core';
import { expect, it } from 'vitest';
import { groupsOf, shownAs, whatIs } from './places';

const place = (kind: WrittenPlace['kind'], more: Partial<WrittenPlace> = {}): WrittenPlace => ({ id: `${kind}/x`, kind, text: 'Only $12', count: 1, ...more });

it('sorts the places by the videos they are in, and then by what these are made from', () => {
  const sequences = { a: { name: 'A 9:16' }, b: { name: 'B 9:16' } } as never;
  const groups = groupsOf({ sequences }, [place('title', { sequenceId: 'b' }), place('caption', { sequenceId: 'b' }), place('post', { sequenceId: 'a' }), place('product'), place('script'), place('product')]);
  expect(groups.map((g) => [g.title, g.sequenceId, g.places.length])).toEqual([['B 9:16', 'b', 2], ['A 9:16', 'a', 1], ['Product', undefined, 2], ['Scripts', undefined, 1]]);
});

it('says what a place is', () => {
  expect(whatIs(place('title'))).toBe('Title');
  expect(whatIs(place('post', { of: 'tiktok' }))).toBe('TikTok post');
  expect(whatIs(place('post', { of: 'gone' }))).toBe('Post');
  expect(whatIs(place('product', { of: 'price' }))).toBe('Price');
  expect(whatIs(place('script', { of: 'Story of a can' }))).toBe('Story of a can');
  expect(whatIs(place('script', { of: '' }))).toBe('Script');
});

it('shows a text on one line, from shortly before the words that were found', () => {
  expect(shownAs('Four cans\nfor *$12*', '$12', '')).toEqual(['Four cans for ', '$12', '']);
  expect(shownAs('We thought about it for a very long time and now it is $12 a can', '$12', '')).toEqual(['… a very long time and now it is ', '$12', ' a can']);
  expect(shownAs('Halden Pro and Halden', 'Halden', 'Halden Pro')).toEqual(['Halden Pro and ', 'Halden', '']);
  expect(shownAs('A sentence that says nothing of what was looked for here', '$12', '')).toEqual(['A sentence that says nothing of what was looked for here']);
});
