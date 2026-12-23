import { emptyHistory, makeAsset, makeProject, type Job } from '@cutroom/core';
import { expect, it, vi } from 'vitest';

vi.hoisted(() => {
  // Just enough of a browser for the parts that listen to the window when they are loaded.
  Object.assign(globalThis, { window: globalThis, addEventListener() {}, document: { hidden: false, addEventListener() {} }, location: { pathname: '/', search: '' }, history: { pushState() {}, replaceState() {} } });
});
vi.mock('../lib/events', () => ({ onServerEvent() {}, tellServer() {}, connect() {} }));

const { jobDone, setJobs, useApp } = await import('./app');
const { getProject, importAssets, mergeAsset, useProjectStore } = await import('./project');
const { api } = await import('../lib/api');
const { callOff, expectNumber, numbered, quietJobs } = await import('./tasks');
const { whenUsable } = await import('./uploads');

const job = (status: Job['status'], updatedAt: number): Job => ({ id: 'j1', projectId: 'p1', kind: 'generate', title: 'Voice', status, progress: null, createdAt: 1, updatedAt });

it('a slow answer does not turn a finished job back into a running one', async () => {
  setJobs([job('running', 10)]);
  setJobs([job('done', 20)]);
  setJobs([job('running', 12)]);
  expect(useApp.getState().jobs.j1!.status).toBe('done');
  await expect(jobDone('j1')).resolves.toMatchObject({ status: 'done' });
  // Started again by hand.
  setJobs([job('queued', 30)]);
  expect(useApp.getState().jobs.j1!.status).toBe('queued');
});

it('nor a finished file into one that is still being read', async () => {
  useProjectStore.setState({ status: 'ready', project: makeProject('Test', 'edit'), history: emptyHistory() });
  const early = makeAsset({ id: 'ast_1', kind: 'audio', name: 'Voice', status: 'processing', duration: 0 });
  mergeAsset({ ...early, status: 'ready', duration: 4 });
  importAssets([{ ...early, rights: { source: 'example.com' } }], []);
  expect(getProject().assets.ast_1).toMatchObject({ status: 'ready', duration: 4, rights: { source: 'example.com' } });
  await expect(whenUsable('ast_1')).resolves.toMatchObject({ duration: 4 });
});

it('waits for a font and a document only until they are there: they have no length', async () => {
  const early = makeAsset({ id: 'ast_1', kind: 'document', name: 'brief.docx', status: 'processing' });
  useProjectStore.setState({ status: 'ready', project: makeProject('Test', 'ad', { assets: { ast_1: early, ast_2: { ...early, id: 'ast_2', kind: 'font', status: 'ready' } } }), history: emptyHistory() });
  await expect(whenUsable('ast_2')).resolves.toMatchObject({ kind: 'font' });
  const waited = whenUsable('ast_1');
  mergeAsset({ ...early, status: 'ready' });
  await expect(waited).resolves.toMatchObject({ name: 'brief.docx' });
});

it('leaves nothing behind of work that was called off, unless it had come to something', async () => {
  const early = makeAsset({ id: 'ast_1', kind: 'video', name: 'Less noise', status: 'processing', duration: 0 });
  const begin = () => {
    useProjectStore.setState({ status: 'ready', project: makeProject('Test', 'edit', { assets: { ast_1: early } }), history: emptyHistory() });
    useApp.setState({ jobs: { j1: { ...job('running', 10), assetId: 'ast_1' } } });
  };
  const dismissed = vi.spyOn(api, 'dismissJob').mockResolvedValue(undefined);
  vi.spyOn(api, 'cancelJob').mockResolvedValue({ job: job('cancelled', 20) });
  begin();
  const gone = callOff('j1');
  mergeAsset({ ...early, status: 'error', error: 'This was cancelled.' });
  await gone;
  expect([getProject().assets, dismissed.mock.calls, useProjectStore.getState().history.past]).toEqual([{}, [['j1']], []]);
  begin();
  const kept = callOff('j1');
  mergeAsset({ ...early, status: 'ready', duration: 4 });
  await kept;
  expect([Object.keys(getProject().assets), dismissed.mock.calls.length]).toEqual([['ast_1'], 1]);
});

it('waits with the news about a job until it is known whether somebody wants to hear it', async () => {
  let answer = (_: { id: string }) => {};
  const started = expectNumber(new Promise<{ id: string }>((resolve) => { answer = resolve; })).then(({ id }) => quietJobs.add(id));
  let known = false;
  const told = numbered().then(() => { known = quietJobs.has('j9'); });
  await new Promise((resolve) => setTimeout(resolve, 5));
  expect(known).toBe(false);
  answer({ id: 'j9' });
  await Promise.all([started, told]);
  expect(known).toBe(true);
  // With nothing on its way there is nothing to wait for.
  await numbered();
});
