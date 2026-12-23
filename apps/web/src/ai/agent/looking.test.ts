import { allClips, makeAsset, makeProject, runCommand, type Project } from '@cutroom/core';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.hoisted(() => {
  Object.assign(globalThis, { window: globalThis, addEventListener() {}, FontFace: class {}, document: { hidden: false, addEventListener() {}, querySelector: () => null, fonts: { add() {}, delete() {} } }, location: { pathname: '/', search: '' }, localStorage: { getItem: () => null, setItem() {}, removeItem() {} } });
});
interface Sheet {
  project: Project;
  sequenceId: string;
  frames: number[];
  times: number[];
  columns: number;
  cellWidth: number;
}
/** Left half orange, right half white. */
const HALVES = { width: 80, height: 40, data: Uint8ClampedArray.from({ length: 80 * 40 * 4 }, (_, i) => (Math.floor(i / 4) % 80 < 40 ? [232, 98, 44, 255] : [255, 255, 255, 255])[i % 4]!) };
const { assetSheet, contactSheet, renderPixels } = vi.hoisted(() => ({ assetSheet: vi.fn(async (_: Sheet) => new Blob()), contactSheet: vi.fn(async (_: Sheet) => new Blob()), renderPixels: vi.fn() }));
vi.mock('@cutroom/engine', async (original) => ({ ...(await original<typeof import('@cutroom/engine')>()), assetSheet, contactSheet, renderPixels }));

const { getProject, run, useProjectStore } = await import('../../state/project');
const { grid, lookingTools } = await import('./looking');

interface Tool<T> {
  input: { parse: (input: unknown) => unknown };
  run: (input: unknown, hands: { signal: AbortSignal }) => Promise<T>;
}
const [look, readColors] = lookingTools as unknown as [Tool<{ text: string; pictures: Blob[]; clipIds?: string[]; sequenceId?: string; at?: number }>, Tool<string>];
const see = async (input: unknown) => look.run(look.input.parse(input), { signal: new AbortController().signal });
const ask = (cuts: string[]) => see({ cuts });
const clipsOf = (project: Project) => allClips(project.sequences[project.activeSequenceId]!).map((c) => c.clip);

let ids: string[] = [];
beforeEach(() => {
  contactSheet.mockClear();
  assetSheet.mockClear();
  let project: Project = makeProject('Kettle', 'edit');
  const step = (name: string, input: unknown) => {
    const result = runCommand(project, name, input);
    ({ project } = result);
    return result.output as { clipId: string };
  };
  step('add_assets', { assets: [makeAsset({ id: 'ast_wide', kind: 'video', name: 'wide.mp4', duration: 60, width: 1920, height: 1080 })] });
  ids = [10, 20, 30].map((from) => step('add_clip', { assetId: 'ast_wide', from, to: from + 4 }).clipId);
  step('set_transition', { clipIds: ids.slice(1), type: 'dissolve' });
  useProjectStore.setState({ status: 'ready', project, client: null });
});

it('shows both sides of every cut beside each other, without its transition', async () => {
  const { text } = await ask(ids);
  const { project, frames, columns } = contactSheet.mock.calls[0]![0];
  // Nothing comes before the first clip.
  expect(frames).toEqual([119, 120, 239, 240]);
  expect(columns % 2).toBe(0);
  expect(clipsOf(project).filter((clip) => clip.transitionIn)).toEqual([]);
  expect(text).toContain('into "wide.mp4" at 4.00 s, into "wide.mp4" at 8.00 s');
});

it('says what is wrong with a clip that has no cut before it, or is not there', async () => {
  await expect(ask([ids[0]!])).rejects.toThrow('The video begins with this clip');
  await expect(ask(['clp_gone'])).rejects.toThrow('There is no clip "clp_gone"');
});

describe('looking at moments', () => {
  /** A shorter copy of the video, which is not open. */
  const shorter = (): string => {
    const { activeSequenceId } = getProject();
    const { sequenceId } = run('duplicate_sequence', { name: 'Short' })!.output;
    run('delete_ranges', { ranges: [{ start: 4, end: 12 }] });
    run('activate_sequence', { sequenceId: activeSequenceId });
    return sequenceId;
  };
  const drawn = (nth = 0) => contactSheet.mock.calls[nth]![0];
  const seconds = (nth = 0) => drawn(nth).frames.map((f) => f / 30);

  it('spreads them over what is there, and takes the last picture for a moment that comes later', async () => {
    const { text } = await see({ count: 3 });
    expect(seconds()).toEqual([2, 6, 10]);
    expect(text).toContain('at 2.00, 6.00, 10.00 s of its 12.0 s.');
    await see({ at: [5, 99] });
    expect(drawn(1).frames).toEqual([150, 359]);
    await see({ from: 10, to: 99, count: 1 });
    expect(seconds(2)).toEqual([11]);
  });

  it('says how long a video is when nothing is there to be seen', async () => {
    await expect(see({ from: 12.5 })).rejects.toThrow('It lasts only 12.0 s, so there is nothing from 12.5 s on.');
    await expect(see({ assetIds: ['ast_wide'], from: 80 })).rejects.toThrow('It lasts only 60.0 s');
  });

  it('shows several videos and files in one go, one picture and one line for each, and opens none', async () => {
    const short = shorter();
    const { activeSequenceId } = getProject();
    const { text, pictures, ...rest } = await see({ sequenceIds: [activeSequenceId, short], assetIds: ['ast_wide'], at: [1] });
    expect(pictures).toHaveLength(3);
    expect(text.split('\n').map((line) => line.replace(/ at .*/, ''))).toEqual(['Picture 1: ast_wide "wide.mp4"', `Picture 2: "${getProject().sequences[activeSequenceId]!.name}" (${activeSequenceId})`, `Picture 3: "Short" (${short})`]);
    expect(contactSheet.mock.calls.map(([sheet]) => sheet.sequenceId)).toEqual([activeSequenceId, short]);
    expect(getProject().activeSequenceId).toBe(activeSequenceId);
    // There is no one place the person could be led to.
    expect(rest).toEqual({});
  });

  it('finds a clip wherever it is, and leads the person there', async () => {
    const short = shorter();
    const [clip] = allClips(getProject().sequences[short]!).map((c) => c.clip);
    const { sequenceId, clipIds, at } = await see({ clipId: clip!.id });
    expect(drawn().sequenceId).toBe(short);
    expect(seconds()).toEqual([20, 60, 100].map((f) => f / 30));
    expect({ sequenceId, clipIds, at }).toEqual({ sequenceId: short, clipIds: [clip!.id], at: 20 / 30 });
    // On the open one nobody has to be led anywhere.
    expect(await see({ clipId: ids[1] })).not.toHaveProperty('sequenceId');
    expect(seconds(1)).toEqual([140, 180, 220].map((f) => f / 30));
  });

  it('makes the single pictures as large as they can be', () => {
    expect(grid(1, 9 / 16)).toEqual({ columns: 1, cellWidth: 844 });
    expect(grid(9, 9 / 16)).toEqual({ columns: 5, cellWidth: 300 });
    expect(grid(9, 16 / 9)).toEqual({ columns: 2, cellWidth: 533 });
    // Tall ones stand beside each other when a sheet is low.
    expect(grid(5, 9 / 16, 640)).toEqual({ columns: 5, cellWidth: 300 });
  });
});

it('reads colours as they are in the file, at a point and of the whole picture', async () => {
  renderPixels.mockResolvedValue([HALVES]);
  const text = await readColors.run(readColors.input.parse({ assetId: 'ast_wide', at: 3, points: [{ x: 0.2, y: 0.5 }, { x: 1, y: 0 }] }), { signal: new AbortController().signal });
  expect(text).toBe('(0.2, 0.5): #e8622c; (1, 0): #ffffff. Main colours, most of it first: #e8622c, #ffffff.');
  const { project } = renderPixels.mock.calls[0]![0] as Sheet;
  expect(clipsOf(project)).toMatchObject([{ assetId: 'ast_wide', sourceIn: 3, effects: [] }]);
  await expect(readColors.run(readColors.input.parse({ assetId: 'ast_gone' }), { signal: new AbortController().signal })).rejects.toThrow('There is no video or picture "ast_gone"');
});
