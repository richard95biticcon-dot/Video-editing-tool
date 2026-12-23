import { allClips, makeAsset, makeProject, runCommand, type Project, type SaveToShelfBody } from '@cutroom/core';
import { beforeEach, expect, it, vi } from 'vitest';

vi.hoisted(() => {
  Object.assign(globalThis, { window: globalThis, addEventListener() {}, FontFace: class {}, document: { hidden: false, addEventListener() {}, querySelector: () => null, fonts: { add() {}, delete() {} } }, location: { pathname: '/', search: '' }, localStorage: { getItem: () => null, setItem() {}, removeItem() {} } });
});
const { saveToShelf } = vi.hoisted(() => ({ saveToShelf: vi.fn() }));
vi.mock('../../lib/api', async (original) => {
  const real = await original<typeof import('../../lib/api')>();
  return { ...real, api: { ...real.api, saveToShelf, saveProject: async () => ({ rev: 2, savedAt: 1 }), shelf: async () => [] } };
});

const { run, runByName, undo, useProjectStore } = await import('../../state/project');
const { macroTools } = await import('./macros');
type Hands = import('./tool').Hands;

const how = { actor: 'ai' as const, group: 'reply', groupTitle: 'Make it punchier', strict: true };
const hands = { how, signal: new AbortController().signal, edit: (name: string, input: unknown) => runByName(name, input, how) } as unknown as Hands;
const call = async (name: string, input: object): Promise<string> => {
  const found = macroTools.find((t) => t.name === name)!;
  const answer = await found.run(found.input.parse(input), hands);
  return typeof answer === 'string' ? answer : answer.text;
};

let ids: string[] = [];
const clips = () => allClips(Object.values(useProjectStore.getState().project!.sequences)[0]!).map((c) => c.clip);
const contrast = () => ids.map((id) => clips().find((c) => c.id === id)!.color.contrast);

beforeEach(() => {
  let project: Project = makeProject('Kettle', 'edit');
  const step = (name: string, input: unknown) => {
    const result = runCommand(project, name, input);
    ({ project } = result);
    return result.output as { clipId: string };
  };
  step('add_assets', { assets: [makeAsset({ id: 'ast_one', kind: 'video', name: 'one.mp4', duration: 20, hasAudio: false }), makeAsset({ id: 'ast_song', kind: 'audio', name: 'song.mp3', duration: 20 })] });
  ids = [0, 4, 8].map((at) => step('add_clip', { assetId: 'ast_one', at, from: 5, duration: 4 }).clipId);
  ids.push(step('add_clip', { assetId: 'ast_song', at: 0, duration: 12, role: 'music' }).clipId);
  useProjectStore.setState({ status: 'ready', project, client: null, history: { past: [], future: [], nextId: 1 }, selection: [], transcripts: {}, focus: null });
  saveToShelf.mockReset().mockImplementation(async (body: SaveToShelfBody) => ({ ...body, id: 'shf_new', files: 0 }));
});

it('repeats the last edit of the person, not what this reply has done itself', async () => {
  run('set_color', { clipIds: [ids[0]!], contrast: 0.3 });
  runByName('set_clip', { clipIds: [ids[1]!], opacity: 0.5 }, how);
  expect(await call('repeat_edits', { clipIds: [ids[1], ids[2]] })).toMatch(/^Done: 1 step on 2 clips/);
  expect(contrast()).toEqual([0.3, 0.3, 0.3, 0]);
  // All of the reply is one step to undo.
  undo();
  expect(contrast()).toEqual([0.3, 0, 0, 0]);
  expect(clips().find((c) => c.id === ids[1])!.opacity).toBe(1);
});

it('does all of it or nothing, and says which clip it does not suit', async () => {
  run('set_color', { clipIds: [ids[0]!], contrast: 0.3 });
  await expect(call('repeat_edits', { clipIds: [ids[1], ids[3]] })).rejects.toThrow(new RegExp(`Nothing was changed.*${ids[3]}`));
  expect(contrast()).toEqual([0.3, 0, 0, 0]);
  await expect(call('repeat_edits', { clipIds: [] })).rejects.toThrow(/clipIds is missing/);
  await expect(call('repeat_edits', { clipIds: [ids[1]], edits: ['77'] })).rejects.toThrow(/no edit 77/);
});

it('lists the last edits as material, and keeps those it is told as a macro', async () => {
  run('set_color', { clipIds: [ids[0]!], contrast: 0.3 });
  run('rename_project', { name: 'Mug' });
  run('trim_clip', { clipId: ids[0]!, end: 3 });
  const list = await call('get_last_edits', {});
  expect(list).toMatch(/^<material source="last edits">/);
  expect(list).toMatch(/1: Colour \(contrast 0\.3\), on one\.mp4\n2: .*Only for where it was made.*\n3: Trim \(end by -1 s\), on one\.mp4/);
  await expect(call('save_macro', { name: 'Punchy', edits: ['1', '2'] })).rejects.toThrow(/2 cannot be done anywhere else/);
  expect(await call('save_macro', { name: 'Punchy', edits: ['3', '1'] })).toMatch(/^Saved as the macro "Punchy" with 2 steps/);
  const [[body]] = saveToShelf.mock.calls as [[SaveToShelfBody & { kind: 'macro' }]];
  expect(body.content.steps.map((s) => s.name)).toEqual(['set_color', 'trim_clip']);
  expect(JSON.stringify(body.content)).not.toContain(ids[0]);
});
