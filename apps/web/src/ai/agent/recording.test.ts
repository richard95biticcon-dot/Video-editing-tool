import { emptyHistory, makeProject, type ServerEvent, type WindowMessage } from '@cutroom/core';
import { beforeEach, expect, it, vi } from 'vitest';

const wires = vi.hoisted(() => ({ hear: [] as ((event: unknown) => void)[], said: [] as unknown[] }));
vi.hoisted(() => {
  // Just enough of a browser for the parts that listen to the window when they are loaded.
  Object.assign(globalThis, { window: globalThis, addEventListener() {}, document: { hidden: false, addEventListener() {} }, location: { pathname: '/', search: '' }, history: { pushState() {}, replaceState() {} }, localStorage: { getItem: () => null, setItem() {}, removeItem() {} } });
});
vi.mock('../../lib/events', () => ({ onServerEvent: (hear: (event: unknown) => void) => wires.hear.push(hear), tellServer: (message: unknown) => wires.said.push(message), connect() {} }));

const { useProjectStore } = await import('../../state/project');
const { closeRecorder, isRecorderOpen } = await import('../../record/open');
const { getRecord } = await import('../../record/store');
await import('./outside');

const publish = (event: ServerEvent) => wires.hear.forEach((hear) => hear(event));
const said = <T extends WindowMessage['type']>(type: T) => (wires.said as WindowMessage[]).filter((m): m is Extract<WindowMessage, { type: T }> => m.type === type);
const film = (input: unknown) => publish({ type: 'outside-call', callId: 'c1', client: 'Claude Code', name: 'open_recorder', input });

beforeEach(() => {
  wires.said.length = 0;
  useProjectStore.setState({ status: 'ready', project: makeProject('Launch', 'ad'), history: emptyHistory(), transcripts: {}, selection: [], focus: null });
});

it('opens the window, says that the person is needed, and answers when they are done', async () => {
  film({ words: 'Your pan is lying to you.' });
  await vi.waitFor(() => expect(isRecorderOpen()).toBe(true));
  // No light goes on beside a camera because a program somewhere wanted it.
  expect(getRecord()).toMatchObject({ waiting: true, order: { openedBy: 'Claude Code' } });
  expect(said('waiting').at(-1)?.what).toMatch(/only they can press Record/);
  expect(said('answer')).toEqual([]);
  closeRecorder();
  await vi.waitFor(() => expect(said('answer')[0]?.answer).toEqual({ text: expect.stringMatching(/without keeping a take/) }));
});
it('names a card that does not exist instead of opening the window', async () => {
  film({ cardIds: ['hook_gone'] });
  await vi.waitFor(() => expect(said('answer')[0]?.answer).toMatchObject({ failed: true, text: expect.stringMatching(/hook_gone.*get_studio/) }));
  expect(isRecorderOpen()).toBe(false);
});
