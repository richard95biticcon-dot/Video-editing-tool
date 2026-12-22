import { expect, it } from 'vitest';
import { idle, nextLine, notYet, wanted, type Feed, type Line, type Order } from './store';

const line = (id: string, filmed = false): Line => ({ id, name: id, text: 'Hello.', scene: '', filmed });
const order = (...lines: Line[]): Order => ({ title: 'Film', lines });

it('goes on with the next line that was not filmed, and comes back to those that were skipped', () => {
  const lines = order(line('a'), line('b', true), line('c'), line('d'));
  expect(nextLine({ order: lines, lineId: 'a', kept: {} })?.id).toBe('c');
  expect(nextLine({ order: lines, lineId: 'd', kept: {} })?.id).toBe('a');
  expect(nextLine({ order: lines, lineId: 'c', kept: { d: { takes: 1, saving: 0 }, a: { takes: 0, saving: 1 } } })).toBeNull();
});
it('has no next line for a plain recording or a single line', () => {
  expect(nextLine({ order: { title: 'Record' }, lineId: null, kept: {} })).toBeNull();
  expect(nextLine({ order: order(line('a')), lineId: 'a', kept: {} })).toBeNull();
});
it('records camera and screen at once only where two files are welcome', () => {
  expect(wanted({ title: 'Record', both: true }, 'both')).toEqual(['screen', 'camera']);
  expect(wanted(order(line('a')), 'both')).toEqual(['camera']);
  expect(wanted(order(line('a')), 'screen')).toEqual(['screen']);
});
it('does not begin before everything that is wanted is there', () => {
  const { feeds: off } = idle();
  const [on, asking, trouble] = (['on', 'asking', 'trouble'] as const).map((state): Feed => ({ state, stream: null, trouble: null }));
  const both: Order = { title: 'Record', both: true };
  expect(notYet({ order: both, feeds: off }, 'camera')).toMatch(/camera is not on/);
  expect(notYet({ order: both, feeds: { ...off, camera: on! } }, 'both')).toMatch(/what to show/);
  expect(notYet({ order: both, feeds: { ...off, camera: on!, microphone: asking! } }, 'camera')).toMatch(/Waiting for the microphone/);
  expect(notYet({ order: both, feeds: { ...off, camera: on!, microphone: trouble! } }, 'camera')).toMatch(/does not work/);
  // Without a microphone is a choice.
  expect(notYet({ order: both, feeds: { ...off, camera: on! } }, 'camera')).toBeNull();
});
