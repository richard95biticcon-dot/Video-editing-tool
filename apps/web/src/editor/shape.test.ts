import { emptyHistory, makeAsset, startProject } from '@cutroom/core';
import { beforeEach, expect, it, vi } from 'vitest';

vi.hoisted(() => {
  Object.assign(globalThis, { window: globalThis, addEventListener() {}, document: { hidden: false, addEventListener() {} }, location: { pathname: '/', search: '' }, history: { pushState() {}, replaceState() {} }, localStorage: { getItem: () => null, setItem() {} } });
});
vi.mock('../lib/events', () => ({ onServerEvent() {}, tellServer() {}, connect() {} }));

const { useApp } = await import('../state/app');
const { getProject, getSequence, run, useProjectStore } = await import('../state/project');
const { copyInShape, cutOffIn, reshape } = await import('./shape');

const film = (id: string, width: number, height: number) => makeAsset({ id, kind: 'video', name: `${id}.mov`, duration: 20, width, height, fps: 30, status: 'ready' });
const said = () => useApp.getState().toasts.at(-1)!;
const whole = () => getSequence().tracks.flatMap((t) => t.clips).filter((c) => c.fit === 'contain' && c.backdrop.type === 'blur').length;

function filmed(...assetIds: string[]): void {
  run('set_sequence', { aspect: '9:16' }, { strict: true });
  for (const assetId of assetIds) run('add_clip', { assetId, to: 2, mode: 'append' }, { strict: true });
  useApp.setState({ toasts: [] });
}

beforeEach(() => {
  useApp.setState({ toasts: [] });
  useProjectStore.setState({ status: 'ready', project: { ...startProject('edit'), assets: { tall: film('tall', 1080, 1920), wide: film('wide', 3840, 2160) } }, history: emptyHistory() });
});

it('offers upright films whole in a wide copy, and leaves the first one alone', () => {
  filmed('tall', 'tall', 'wide');
  const { id: first } = getSequence();
  copyInShape('16:9');
  expect(said()).toMatchObject({ title: 'This is the 16:9 version.', detail: '2 shots show only 32% of their picture. The one it was made from stays as it is.', action: { label: 'Show them whole' } });
  // The offer is about this version, whatever is open by then.
  const { id: wide } = getSequence();
  run('activate_sequence', { sequenceId: first });
  said().action!.run();
  expect(whole()).toBe(0);
  run('activate_sequence', { sequenceId: wide });
  expect(whole()).toBe(2);
  expect(cutOffIn(getProject(), getSequence())).toBeNull();
});

it('offers to follow people where wide films stand in an upright frame', () => {
  filmed('wide', 'tall');
  expect(cutOffIn(getProject(), getSequence())).toEqual({ shots: 1, percent: 32, tall: false });
  reshape('4:5');
  expect(said()).toMatchObject({ title: 'The frame is 4:5 now.', action: { label: 'Follow people' } });
  expect(said().detail).toMatch(/^One shot shows only 45% of its picture\./);
});

it('says nothing about footage where there is none', () => {
  run('add_text', { text: 'Hello', at: 0, duration: 2 });
  useApp.setState({ toasts: [] });
  reshape('16:9');
  expect(useApp.getState().toasts).toEqual([]);
  copyInShape('1:1');
  expect(said().action).toBeUndefined();
});
