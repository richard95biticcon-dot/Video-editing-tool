import { emptyHistory, makeAsset, makeProject, type Job } from '@cutroom/core';
import { expect, it, vi } from 'vitest';

vi.hoisted(() => {
  // Just enough of a browser for the parts that listen to the window when they are loaded.
  Object.assign(globalThis, { window: globalThis, addEventListener() {}, document: { hidden: false, addEventListener() {} }, location: { pathname: '/', search: '' }, history: { pushState() {}, replaceState() {} } });
});
vi.mock('../lib/events', () => ({ onServerEvent() {}, tellServer() {}, connect() {} }));

const { jobDone, setJobs, useApp } = await import('./app');
const { getProject, importAssets, mergeAsset, useProjectStore } = await import('./project');
const { expectNumber, numbered, quietJobs } = await import('./tasks');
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
