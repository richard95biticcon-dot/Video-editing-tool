import { emptyHistory, makeProject } from '@cutroom/core';
import { beforeEach, expect, it, vi } from 'vitest';

vi.hoisted(() => {
  // Just enough of a browser for the parts that listen to the window when they are loaded.
  Object.assign(globalThis, { window: globalThis, addEventListener() {}, document: { hidden: false, addEventListener() {} }, location: { pathname: '/p/x/edit', search: '' }, history: {}, localStorage: { getItem: () => null, setItem() {}, removeItem() {} } });
});
vi.mock('../lib/events', () => ({ onServerEvent() {}, tellServer() {}, connect() {} }));

const { getSequence, run, select, useProjectStore } = await import('../state/project');
const { useApp } = await import('../state/app');
const { closeWording, openWording, useWording } = await import('./store');
const { tellStillWritten } = await import('./telling');

const asked = () => { const { open, find, replace } = useWording.getState(); return [open, find, replace]; };
const messages = () => useApp.getState().toasts.map((t) => t.title);

beforeEach(() => {
  useProjectStore.setState({ status: 'ready', project: makeProject('Brisk', 'ad'), history: emptyHistory(), selection: [], transcripts: {}, focus: null });
  useWording.setState({ open: false, find: '', replace: '' });
  useApp.setState({ toasts: [] });
  run('add_solid', { color: '#101010', at: 0, duration: 20, role: 'main' });
});

it('looks for the words of the title that is selected, and else for what was looked for last', () => {
  openWording();
  expect(asked()).toEqual([true, '', '']);
  const { output: { clipId } } = run('add_text', { text: 'Four cans\nfor *$12.90*', at: 0, duration: 2 })!;
  select([clipId]);
  openWording();
  expect(asked()).toEqual([true, 'Four cans for $12.90', '']);
  useWording.setState({ find: '$12.90', replace: '$13.50' });
  closeWording();
  select([]);
  openWording();
  expect(asked()).toEqual([true, '$12.90', '$13.50']);
  // With something else to look for, nothing is left of what was to stand there.
  openWording('Cold brew');
  expect(asked()).toEqual([true, 'Cold brew', '']);
  openWording('$12.90', '$14');
  expect(asked()).toEqual([true, '$12.90', '$14']);
});

it('tells where the old price is still written once the product has a new one', () => {
  run('add_text', { text: 'Four cans for $12.90', at: 0, duration: 2 });
  run('set_product', { price: '$13.50', offer: 'A pack for $12.90' });
  tellStillWritten('$12.90', '$12.90');
  tellStillWritten('', '$13.50');
  tellStillWritten('$12.90', '');
  tellStillWritten('$99', '$13.50');
  expect(messages()).toEqual([]);
  tellStillWritten('$12.90 ', '$13.50');
  expect(messages()).toEqual(['"$12.90" is still written in 2 places.']);
  const [told] = useApp.getState().toasts;
  expect(told!.detail).toBe(`${getSequence().name} and Product.`);
  told!.action!.run();
  expect(asked()).toEqual([true, '$12.90', '$13.50']);
});
