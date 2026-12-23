import { expect, it } from 'vitest';
import { sorted } from './kinds';

const sounds = (...names: string[]) => names.map((value) => ({ value, label: value.toUpperCase() }));

it('puts sounds together by what they are for, and only those for cuts can go on all of them', () => {
  const groups = sorted(sounds('ding', 'click', 'whoosh', 'success'));
  expect(groups.map((g) => [g.title, g.cuts, g.sounds.map((s) => s.value)])).toEqual([['On cuts', true, ['whoosh', 'click']], ['For things', false, ['ding']], ['For a mood', false, ['success']]]);
});

it('leaves none out, also one that nobody has sorted', () => {
  const all = sounds('pop', 'yodel', 'riser');
  expect(sorted(all).flatMap((g) => g.sounds).sort((a, b) => a.value.localeCompare(b.value))).toEqual([...all].sort((a, b) => a.value.localeCompare(b.value)));
  expect(sorted([])).toEqual([]);
});
