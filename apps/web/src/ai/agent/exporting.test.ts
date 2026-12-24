import type { Job, Settings } from '@cutroom/core';
import { beforeEach, expect, it, vi } from 'vitest';
import { Film } from '../../review/testing';

vi.hoisted(() => {
  Object.assign(globalThis, {
    window: globalThis, addEventListener() {}, FontFace: class {}, document: { hidden: false, addEventListener() {}, querySelector: () => null, fonts: { add() {}, delete() {} } }, location: { pathname: '/', search: '' },
    history: { pushState() {}, replaceState() {} }, localStorage: { getItem: () => null, setItem() {}, removeItem() {} },
  });
});
vi.mock('../../lib/events', () => ({ onServerEvent() {}, tellServer() {}, connect() {} }));
const started = vi.hoisted(() => vi.fn());
vi.mock('../../export/queue', async (original) => ({ ...(await original<object>()), startExports: started }));

const { api } = await import('../../lib/api');
const { keepPattern } = await import('../../export/form');
const { useApp } = await import('../../state/app');
const { useProjectStore } = await import('../../state/project');
const { call } = await import('./toolbox');
type Hands = import('./tool').Hands;

const hands: Hands = { signal: new AbortController().signal, how: { actor: 'ai' }, approve: async () => true, propose: async () => ({ yes: true }), held: () => false, startOver: () => true, edit: () => ({ output: null, notes: [] }) };
const film = Film.finished('clip');
const there = (...names: string[]) => vi.spyOn(api, 'exports').mockResolvedValue(names.map((fileName, i) => ({ id: `job_${i}`, projectId: film.project.id, kind: 'export', status: 'done', fileName }) as Job));
const names = () => started.mock.calls.at(-1)?.[0].map((order: { name: string }) => order.name);

beforeEach(() => {
  started.mockClear();
  film.run('set_sequence', { name: 'A' });
  useProjectStore.setState({ status: 'ready', project: film.project, client: null });
  useApp.setState({ settings: { ffmpeg: { version: '8', encoders: ['libx264', 'aac'] } } as Settings });
  keepPattern(film.project.id, null);
});

it('names files as the person does in this project', async () => {
  there();
  keepPattern(film.project.id, 'BRSK_JAN_{sequence}_v1');
  await call('export_video', {}, hands);
  expect(names()).toEqual(['BRSK_JAN_A_v1']);
  await call('export_video', { name: 'Final' }, hands);
  expect(names()).toEqual(['Final']);
});

it('does not write a version that is there already, and says which one is next', async () => {
  there('BRSK_JAN_A_v1.mp4');
  keepPattern(film.project.id, 'BRSK_JAN_{sequence}_v1');
  await expect(call('export_video', {}, hands)).rejects.toMatchObject({ code: 'conflict', hint: expect.stringContaining('"BRSK_JAN_{sequence}_v2"') });
  expect(started).not.toHaveBeenCalled();
});

it('says that a name without a version gets a number', async () => {
  there('A.mp4');
  expect((await call('export_video', {}, hands)).text).toContain('There is a file called A.mp4 already');
  expect(names()).toEqual(['A']);
});
