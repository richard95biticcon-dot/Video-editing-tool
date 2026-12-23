import { allClips, makeAsset, makeProject, runCommand, type HistoryEntry, type Project, type SavedStep, type ShelfItem } from '@cutroom/core';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.hoisted(() => {
  // Just enough of a browser for the parts that listen to the window when they are loaded.
  Object.assign(globalThis, { window: globalThis, addEventListener() {}, FontFace: class {}, document: { hidden: false, addEventListener() {}, querySelector: () => null, fonts: { add() {}, delete() {} } }, location: { pathname: '/', search: '' }, localStorage: { getItem: () => null, setItem() {}, removeItem() {} } });
});
vi.mock('../lib/api', async (original) => ({ ...(await original<object>()), api: { saveProject: vi.fn(() => new Promise(() => {})), shelf: vi.fn(async () => []) } }));

const { useProjectStore, run, runByName, select, undo } = await import('../state/project');
const { useApp } = await import('../state/app');
const { useShelfStore } = await import('../shelf/store');
const { firstKey, giveNumber, onNumber, useMacroKeys } = await import('./keys');
const { nameFor, rowsOf, stepsOf, suggested } = await import('./rows');
const { carryOut, closeMacroWindow, doAgain, runMacro, useMacroWindow, whyNotAgain } = await import('./run');
const { repeatable } = await import('@cutroom/core');

const asset = (id: string, fields: object = {}) => makeAsset({ id, kind: 'video', name: `${id.slice(4)}.mp4`, duration: 20, width: 1920, height: 1080, hasAudio: false, ...fields });
let ids: string[] = [];

/** Three shots, four seconds each, and a song. */
function open(): void {
  let project: Project = makeProject('Kettle', 'edit');
  const step = (name: string, input: unknown) => {
    const { project: next, output } = runCommand(project, name, input);
    project = next;
    return output as { clipId: string };
  };
  step('add_assets', { assets: [asset('ast_one'), asset('ast_two'), asset('ast_three'), asset('ast_song', { kind: 'audio', name: 'song.mp3', hasVideo: false, hasAudio: true })] });
  ids = ['ast_one', 'ast_two', 'ast_three'].map((assetId, i) => step('add_clip', { assetId, at: i * 4, from: 5, duration: 4 }).clipId);
  ids.push(step('add_clip', { assetId: 'ast_song', at: 0, duration: 12, role: 'music' }).clipId);
  useProjectStore.setState({ status: 'ready', project, client: null, history: { past: [], future: [], nextId: 1 }, selection: [], transcripts: {}, focus: null });
  useApp.setState({ toasts: [] });
}
const clip = (id: string) => allClips(useProjectStore.getState().project!.sequences[useProjectStore.getState().project!.activeSequenceId]!).find((c) => c.clip.id === id)!.clip;
const past = (): HistoryEntry[] => useProjectStore.getState().history.past;
const said = () => useApp.getState().toasts.map((t) => [t.title, t.detail].filter(Boolean).join(' '));

beforeEach(() => {
  open();
  closeMacroWindow();
  useMacroKeys.setState({ numbers: {} });
});

describe('the last edit again', () => {
  it('is done on what is selected now, as one step to undo', () => {
    run('set_color', { clipIds: [ids[0]!], contrast: 0.3 });
    select([ids[1]!, ids[2]!]);
    expect(whyNotAgain()).toBeUndefined();
    doAgain();
    expect(ids.slice(0, 3).map((id) => clip(id).color.contrast)).toEqual([0.3, 0.3, 0.3]);
    expect(past().length).toBe(2);
    expect(said()).toEqual([`Done on 2 clips: ${past()[0]!.title}.`]);
    undo();
    expect(ids.slice(0, 3).map((id) => clip(id).color.contrast)).toEqual([0.3, 0, 0]);
  });

  it('can be done again after it was done again', () => {
    run('set_color', { clipIds: [ids[0]!], contrast: 0.3 });
    for (const id of [ids[1]!, ids[2]!]) {
      select([id]);
      doAgain();
    }
    expect(clip(ids[2]!).color.contrast).toBe(0.3);
  });

  it('says why not, and changes nothing', () => {
    doAgain();
    expect(said()[0]).toMatch(/^Nothing has been changed yet/);
    run('rename_project', { name: 'Mug' });
    expect(whyNotAgain()).toMatch(/not about clips/);
    run('set_color', { clipIds: [ids[0]!], contrast: 0.3 });
    const before = past().length;
    select([ids[3]!]);
    doAgain();
    expect(said().at(-1)).toMatch(/^Cannot be done here/);
    expect(past().length).toBe(before);
  });

  it('puts something new at the playhead and selects it', () => {
    run('add_text', { text: 'Two for $58', at: 1, duration: 2 });
    doAgain();
    const texts = allClips(useProjectStore.getState().project!.sequences[useProjectStore.getState().project!.activeSequenceId]!).filter((c) => c.clip.text);
    expect(texts.map((t) => t.clip.start).sort((a, b) => a - b)).toEqual([0, 30]);
    expect(useProjectStore.getState().selection).toEqual([texts.find((t) => t.clip.start === 0)!.clip.id]);
  });
});

describe('what does not suit every clip', () => {
  const steps: SavedStep[] = [{ name: 'set_color', input: { clipIds: ['⟦clip⟧'], contrast: 0.3 } }];
  it('is said in a window before anything changes', () => {
    carryOut({ title: 'Punchy', steps, clipIds: [ids[0]!, ids[3]!] });
    expect(useMacroWindow.getState().open).toMatchObject({ type: 'problems', tried: { problems: [{ clipId: ids[3] }] } });
    expect(past()).toEqual([]);
    expect(clip(ids[0]!).color.contrast).toBe(0);
  });
  it('is left out when the person wants the rest', () => {
    carryOut({ title: 'Punchy', steps, clipIds: [ids[0]!, ids[3]!] }, true);
    expect(clip(ids[0]!).color.contrast).toBe(0.3);
    expect(said()).toEqual(['Done as far as possible: Punchy.']);
  });
});

describe('the steps to choose from', () => {
  it('start with the newest ones on the same clip, and leave out what belongs to one place', () => {
    run('set_color', { clipIds: [ids[1]!], contrast: 0.1 });
    run('set_color', { clipIds: [ids[0]!], contrast: 0.3 });
    run('rename_project', { name: 'Mug' });
    run('trim_clip', { clipId: ids[0]!, end: 3 });
    const rows = rowsOf(past());
    expect(rows.map((r) => [r.on, r.why === null])).toEqual([['two.mp4', true], ['one.mp4', true], ['', false], ['one.mp4', true]]);
    const keys = suggested(rows);
    expect(keys).toEqual([rows[3]!.key, rows[1]!.key]);
    const { steps, why } = stepsOf(rows, new Set(keys));
    // In the order in which they were made, whatever the order of the ticks.
    expect(steps.map((s) => s.name)).toEqual(['set_color', 'trim_clip']);
    expect(why.size).toBe(0);
    expect(nameFor(steps)).toMatch(/^\w.* and \w/);
  });

  it('take a reply of the AI apart when it did different things to different clips', () => {
    const how = { actor: 'ai' as const, group: 'g1', groupTitle: 'Make it punchier' };
    runByName('set_color', { clipIds: [ids[0]!], contrast: 0.3 }, how);
    runByName('set_clip', { clipIds: [ids[1]!], opacity: 0.5 }, how);
    expect(rowsOf(past()).map((r) => [r.within, r.why, r.on, r.ai])).toEqual([['Make it punchier', null, 'one.mp4', true], ['Make it punchier', null, 'two.mp4', true]]);
    expect(repeatable(past()[0]!)).toHaveProperty('why');
  });
});

describe('macros', () => {
  const item = (id: string, steps: SavedStep[] = [], clientId?: string) => ({ id, kind: 'macro', name: id, content: { steps }, assets: [], files: 0, ...(clientId ? { clientId } : {}) }) as unknown as Extract<ShelfItem, { kind: 'macro' }>;

  it('run on the selected clips', async () => {
    select([ids[1]!]);
    await runMacro(item('shf_1', [{ name: 'set_color', input: { clipIds: ['⟦clip⟧'], contrast: 0.3 } }, { name: 'trim_clip', input: { clipId: '⟦clip⟧', endBy: -1 } }]));
    expect([clip(ids[1]!).color.contrast, clip(ids[1]!).duration]).toEqual([0.3, 90]);
    expect(past().map((e) => e.title)).toEqual(['Macro "shf_1"']);
  });

  it('get the first free key, hand it on when they are replaced, and lose it to another one', () => {
    const here = ['shf_1', 'shf_2', 'shf_3'].map((id) => item(id));
    firstKey('shf_1', undefined, here);
    firstKey('shf_2', undefined, here);
    expect(useMacroKeys.getState().numbers).toEqual({ shf_1: 1, shf_2: 2 });
    firstKey('shf_3', 'shf_1', here);
    expect(onNumber(here, 1)?.id).toBe('shf_3');
    giveNumber('shf_2', 1, here);
    expect(useMacroKeys.getState().numbers).toEqual({ shf_2: 1 });
    giveNumber('shf_2', null, here);
    expect(useMacroKeys.getState().numbers).toEqual({});
  });

  it('of two clients can have the same key, because no project offers both', () => {
    giveNumber('shf_halden', 1, [item('shf_halden')]);
    giveNumber('shf_osmo', 1, [item('shf_osmo')]);
    expect(useMacroKeys.getState().numbers).toEqual({ shf_halden: 1, shf_osmo: 1 });
    expect(onNumber([item('shf_osmo')], 1)?.id).toBe('shf_osmo');
  });
});

it('leaves the shelf alone until somebody asks', () => expect(useShelfStore.getState().items).toBeNull());
