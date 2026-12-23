import { clipEnd, makeAsset, makeProject, runCommand, type Project } from '@cutroom/core';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.hoisted(() => {
  Object.assign(globalThis, { window: globalThis, addEventListener() {}, FontFace: class {}, document: { hidden: false, addEventListener() {}, querySelector: () => null, fonts: { add() {}, delete() {} } }, location: { pathname: '/p/x/edit', search: '' }, history: {} });
});
vi.mock('../lib/events', () => ({ onServerEvent() {}, tellServer() {}, connect() {} }));

const { getProject, getSequence, run, select, useProjectStore } = await import('../state/project');
const { currentFrame, seek } = await import('../state/transport');
const { useApp } = await import('../state/app');
const { deleteTimeline, split, trimToPlayhead } = await import('./actions');

const main = () => getSequence().tracks.find((t) => t.role === 'main')!.clips.map((c) => [c.start, clipEnd(c)]);
const messages = () => useApp.getState().toasts.map((t) => t.title);
let title = '';

/** Two shots of four seconds with a title over the cut. */
beforeEach(() => {
  let project: Project = makeProject('Kettle', 'edit');
  const step = (name: string, input: unknown) => {
    const result = runCommand(project, name, input);
    ({ project } = result);
    return result.output as { clipId: string };
  };
  step('add_assets', { assets: [makeAsset({ id: 'ast_wide', kind: 'video', name: 'wide.mp4', duration: 60, hasAudio: false })] });
  for (const from of [10, 20]) step('add_clip', { assetId: 'ast_wide', from, to: from + 4 });
  title = step('add_text', { text: 'Only today', at: 1, duration: 5 }).clipId;
  useProjectStore.setState({ status: 'ready', project, client: null, history: { past: [], future: [], nextId: 1 }, selection: [], transcripts: {}, focus: null, inEditor: true });
  useApp.setState({ toasts: [] });
});

describe('cutting away up to the playhead', () => {
  it('means the footage when nothing is selected, also under a title', () => {
    seek(60);
    trimToPlayhead('start');
    expect(main()).toEqual([[0, 60], [60, 180]]);
    expect(currentFrame()).toBe(0);
    seek(100);
    trimToPlayhead('end');
    expect(main()).toEqual([[0, 60], [60, 100]]);
  });

  it('means what is selected, and what is there where no footage is', () => {
    select([title]);
    seek(60);
    trimToPlayhead('end');
    expect(main()).toEqual([[0, 120], [120, 240]]);
    expect(getSequence().tracks.flatMap((t) => t.clips).find((c) => c.id === title)).toMatchObject({ start: 30, duration: 30 });
    run('add_text', { text: 'After the end', at: 9, duration: 2 });
    select([]);
    seek(300);
    trimToPlayhead('end');
    expect(getSequence().tracks.flatMap((t) => t.clips).map(clipEnd)).toContain(300);
  });

  it('says so in numbers that can be read when there is nothing', () => {
    seek(400);
    split();
    expect(messages()).toEqual(['There is nothing to cut at 13.333 s.']);
  });
});

it('says which timeline was deleted, and brings it back', () => {
  const [first] = Object.keys(getProject().sequences);
  const { sequenceId } = run('create_sequence', { name: 'Clip 5' })!.output;
  deleteTimeline(sequenceId);
  const { title: said, detail, action } = useApp.getState().toasts.at(-1)!;
  expect([said, detail]).toEqual(['"Clip 5" is deleted.', `"${getProject().sequences[first!]!.name}" is open now.`]);
  action!.run();
  expect(getSequence()).toMatchObject({ id: sequenceId, name: 'Clip 5' });
});
