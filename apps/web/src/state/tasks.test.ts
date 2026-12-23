import { emptyHistory, makeProject } from '@cutroom/core';
import { beforeEach, expect, it, vi } from 'vitest';

vi.hoisted(() => {
  // Just enough of a browser for the parts that listen to the window when they are loaded.
  Object.assign(globalThis, { window: globalThis, addEventListener() {}, document: { hidden: false, addEventListener() {} }, location: { pathname: '/', search: '' }, history: { pushState() {}, replaceState() {} } });
});
vi.mock('../lib/events', () => ({ onServerEvent() {}, tellServer() {}, connect() {} }));

const { useApp } = await import('./app');
const { useProjectStore } = await import('./project');
const { runTask, shortWork, workFor } = await import('./tasks');

const settled = () => new Promise((resolve) => setTimeout(resolve));
/** Work that goes on until somebody ends it, and does not care about being stopped. */
function start(title: string, long = false, signal?: AbortSignal) {
  let end = () => {};
  const { jobId, done } = runTask({ title, kind: long ? 'export' : 'analyze', long, ...(signal ? { signal } : {}) }, () => new Promise<string>((resolve) => { end = () => resolve(title); }));
  done.catch(() => {});
  return { done, end: () => { end(); return settled(); }, says: () => { const { status, message } = useApp.getState().jobs[jobId]!; return message ? `${status}. ${message}` : status; } };
}

beforeEach(() => useProjectStore.setState({ status: 'ready', project: makeProject('Test', 'ad'), history: emptyHistory() }));

it('lets nothing that takes a moment wait for a film', async () => {
  const film = start('Ad 1.mp4', true);
  const people = start('Finding people in pan.mp4');
  await settled();
  expect([film.says(), people.says()]).toEqual(['running', 'running']);
  // The film rests until then.
  const { title, done } = shortWork()!;
  await people.end();
  await done;
  await expect(people.done).resolves.toBe(title);
  expect([film.says(), shortWork()]).toEqual(['running', null]);
  await film.end();
});

it('does the rest one after the other, and says what each one waits for', async () => {
  const [one, two, three] = [start('Ad 1.mp4', true), start('Ad 2.mp4', true), start('Ad 3.mp4', true)];
  await settled();
  expect([one.says(), two.says(), three.says()]).toEqual(['running', 'queued. Waits for: Ad 1.mp4', 'queued. Waits for: Ad 1.mp4, then 1 more']);
  await one.end();
  expect([one.says(), two.says(), three.says()]).toEqual(['done', 'running', 'queued. Waits for: Ad 2.mp4']);
  await two.end();
  await three.end();
  expect(three.says()).toBe('done');
});

it('takes what is stopped out of the line at once, and starts the next only when the last has wound down', async () => {
  const [first, second] = [new AbortController(), new AbortController()];
  const [one, two, three] = [start('One', false, first.signal), start('Two', false, second.signal), start('Three')];
  await settled();
  expect(workFor(second.signal)).toMatchObject({ title: 'Two', status: 'queued' });
  second.abort(new Error('Stopped'));
  await expect(two.done).rejects.toThrow('Stopped');
  expect([workFor(second.signal), two.says().split('.')[0], three.says()]).toEqual([undefined, 'cancelled', 'queued. Waits for: One']);
  first.abort(new Error('Stopped'));
  await expect(one.done).rejects.toThrow('Stopped');
  expect(three.says()).toBe('queued. Waits for: One');
  await one.end();
  expect(three.says()).toBe('running');
  await three.end();
});
