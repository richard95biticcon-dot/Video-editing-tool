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
const { contactSheet } = vi.hoisted(() => ({ contactSheet: vi.fn(async (_: Sheet) => new Blob()) }));
vi.mock('@cutroom/engine', async (original) => ({ ...(await original<typeof import('@cutroom/engine')>()), contactSheet }));

const { useProjectStore } = await import('../../state/project');
const { lookingTools } = await import('./looking');

const [look] = lookingTools as unknown as [{ input: { parse: (input: unknown) => unknown }; run: (input: unknown, hands: { signal: AbortSignal }) => Promise<{ text: string; clipIds?: string[] }> }];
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
