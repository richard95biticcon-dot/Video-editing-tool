import { allClips, makeAsset, makeProject, runCommand, type Project } from '@cutroom/core';
import { beforeEach, expect, it, vi } from 'vitest';

vi.hoisted(() => {
  Object.assign(globalThis, { window: globalThis, addEventListener() {}, FontFace: class {}, document: { hidden: false, addEventListener() {}, querySelector: () => null, fonts: { add() {}, delete() {} } }, location: { pathname: '/', search: '' }, localStorage: { getItem: () => null, setItem() {}, removeItem() {} } });
});
interface Sheet {
  project: Project;
  frames: number[];
  columns: number;
}
/** Left half orange, right half white. */
const HALVES = { width: 80, height: 40, data: Uint8ClampedArray.from({ length: 80 * 40 * 4 }, (_, i) => (Math.floor(i / 4) % 80 < 40 ? [232, 98, 44, 255] : [255, 255, 255, 255])[i % 4]!) };
const { contactSheet, renderPixels } = vi.hoisted(() => ({ contactSheet: vi.fn(async (_: Sheet) => new Blob()), renderPixels: vi.fn() }));
vi.mock('@cutroom/engine', async (original) => ({ ...(await original<typeof import('@cutroom/engine')>()), contactSheet, renderPixels }));

const { useProjectStore } = await import('../../state/project');
const { lookingTools } = await import('./looking');

interface Tool<T> {
  input: { parse: (input: unknown) => unknown };
  run: (input: unknown, hands: { signal: AbortSignal }) => Promise<T>;
}
const [look, readColors] = lookingTools as unknown as [Tool<{ text: string; clipIds?: string[] }>, Tool<string>];
const ask = (cuts: string[]) => look.run(look.input.parse({ cuts }), { signal: new AbortController().signal });
const clipsOf = (project: Project) => allClips(project.sequences[project.activeSequenceId]!).map((c) => c.clip);

let ids: string[] = [];
beforeEach(() => {
  contactSheet.mockClear();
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

it('reads colours as they are in the file, at a point and of the whole picture', async () => {
  renderPixels.mockResolvedValue([HALVES]);
  const text = await readColors.run(readColors.input.parse({ assetId: 'ast_wide', at: 3, points: [{ x: 0.2, y: 0.5 }, { x: 1, y: 0 }] }), { signal: new AbortController().signal });
  expect(text).toBe('(0.2, 0.5): #e8622c; (1, 0): #ffffff. Main colours, most of it first: #e8622c, #ffffff.');
  const { project } = renderPixels.mock.calls[0]![0] as Sheet;
  expect(clipsOf(project)).toMatchObject([{ assetId: 'ast_wide', sourceIn: 3, effects: [] }]);
  await expect(readColors.run(readColors.input.parse({ assetId: 'ast_gone' }), { signal: new AbortController().signal })).rejects.toThrow('There is no video or picture "ast_gone"');
});
