import { makeAsset, makeProject, makeSequence, type FreeSound, type ImportResult } from '@cutroom/core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.hoisted(() => {
  // Just enough of a browser for the parts that listen to the window when they are loaded.
  Object.assign(globalThis, {
    window: globalThis, addEventListener() {}, document: { hidden: false, addEventListener() {} }, location: { pathname: '/', search: '' }, history: { pushState() {}, replaceState() {} },
    localStorage: { getItem: () => null, setItem() {} },
  });
});
vi.mock('../lib/events', () => ({ onServerEvent() {}, tellServer() {}, connect() {} }));

const { api, ApiFailure } = await import('../lib/api');
const { useApp } = await import('../state/app');
const { getProject, getSequence, run, useProjectStore } = await import('../state/project');
const { bring, look, search, useFree } = await import('./free');
const { place } = await import('./place');

const sound = (id: string, title = id): FreeSound => ({ id, title, author: 'Nia', source: 'Jamendo', seconds: 20, previewUrl: '', pageUrl: `https://example.com/${id}`, license: 'CC BY 4.0', credit: true, genres: [] });
const fetched = (id: string, seconds: number): ImportResult => {
  const asset = makeAsset({ id: `ast_${id}`, kind: 'audio', name: id, duration: seconds, hasAudio: true });
  return { assets: [{ ...asset, status: 'ready', rights: { source: 'Jamendo', url: `https://example.com/${id}`, license: 'CC BY 4.0', author: 'Nia' } }], bins: [], skipped: [] };
};
const heard = (role: string) => getSequence().tracks.filter((t) => t.role === role).flatMap((t) => t.clips);
const lastToast = () => useApp.getState().toasts.at(-1)!;

beforeEach(() => {
  const project = makeProject('Test', 'edit');
  Object.assign(project, { sequences: { seq_1: makeSequence({ id: 'seq_1' }), seq_2: makeSequence({ id: 'seq_2' }) }, activeSequenceId: 'seq_1' });
  useProjectStore.setState({ project });
  run('add_solid', { color: '#101010', at: 0, duration: 30 });
  useApp.setState({ toasts: [] });
});
afterEach(() => vi.restoreAllMocks());

describe('searching', () => {
  it('shows the answer to the last question, also when an earlier one comes later', async () => {
    const answers = new Map<string, (items: FreeSound[]) => void>();
    vi.spyOn(api, 'freeSounds').mockImplementation((words) => new Promise((resolve) => answers.set(words, (items) => resolve({ items, page: 1, more: false }))));
    look('music', { text: 'calm' });
    look('music', { text: ' upbeat ' });
    answers.get('upbeat')!([sound('b')]);
    answers.get('calm')!([sound('a')]);
    await vi.waitFor(() => expect(useFree.getState().music).toMatchObject({ busy: false, asked: 'upbeat' }));
    expect(useFree.getState().music.items.map((i) => i.id)).toEqual(['b']);
    expect(useFree.getState().sfx.items).toEqual([]);
  });

  it('adds the next page and keeps what is there when that fails', async () => {
    const ask = vi.spyOn(api, 'freeSounds').mockResolvedValueOnce({ items: [sound('a'), sound('b')], page: 1, more: true }).mockResolvedValueOnce({ items: [sound('b'), sound('c')], page: 2, more: true });
    look('sfx', { text: 'door', credit: 'none' });
    await vi.waitFor(() => expect(useFree.getState().sfx.busy).toBe(false));
    await search('sfx', 2);
    expect(useFree.getState().sfx.items.map((i) => i.id)).toEqual(['a', 'b', 'c']);
    expect(ask).toHaveBeenLastCalledWith('door', 'sfx', 'none', 2);
    ask.mockRejectedValueOnce(new ApiFailure('provider', 'The free sounds cannot be reached at the moment.', undefined, 502));
    await search('sfx', 3);
    expect(useFree.getState().sfx).toMatchObject({ page: 2, busy: false, error: { message: 'The free sounds cannot be reached at the moment.' } });
    expect(useFree.getState().sfx.items).toHaveLength(3);
  });
});

describe('taking', () => {
  it('fetches a sound once, and once more only when it did not arrive', async () => {
    const get = vi.spyOn(api, 'importSound').mockResolvedValue(fetched('a', 20));
    const [one, two] = await Promise.all([bring(sound('a'), 'music'), bring(sound('a'), 'music')]);
    expect([one.id, two.id, (await bring(sound('a'), 'sfx')).id]).toEqual(['ast_a', 'ast_a', 'ast_a']);
    expect(get).toHaveBeenCalledTimes(1);
    const project = getProject();
    useProjectStore.setState({ project: { ...project, assets: { ast_a: { ...project.assets.ast_a!, status: 'error' } } } });
    get.mockResolvedValue({ ...fetched('a', 20), assets: [{ ...fetched('a', 20).assets[0]!, id: 'ast_again' }] });
    expect((await bring(sound('a'), 'music')).id).toBe('ast_again');
    expect(useFree.getState().coming).toEqual([]);
  });

  it('puts music under the video and says when it ends too early', async () => {
    vi.spyOn(api, 'importSound').mockResolvedValue(fetched('a', 20));
    await place(sound('a'), 'music');
    expect(heard('music')).toMatchObject([{ assetId: 'ast_a', start: 0 }]);
    expect(lastToast()).toMatchObject({ title: '"a" is under the video.', detail: 'It is over 10 seconds before the video.', action: { label: 'Make it long enough' } });
  });

  it('offers to take out the music that was there', async () => {
    vi.spyOn(api, 'importSound').mockImplementation(async (_, id) => fetched(id, 60));
    await place(sound('a'), 'music');
    await place(sound('b'), 'music');
    expect(heard('music').map((c) => c.assetId).sort()).toEqual(['ast_a', 'ast_b']);
    lastToast().action!.run();
    expect(heard('music').map((c) => c.assetId)).toEqual(['ast_b']);
  });

  it('puts a sound where it was dropped, quieter than a voice', async () => {
    vi.spyOn(api, 'importSound').mockResolvedValue(fetched('ding', 1));
    await place(sound('ding'), 'sfx', { at: 4, mode: 'place' });
    expect(heard('sfx')).toMatchObject([{ assetId: 'ast_ding', start: 120, audio: { volume: -8 } }]);
  });

  it('leaves another timeline alone that was opened meanwhile, and says where the sound is', async () => {
    let arrive = (_: ImportResult): void => {};
    vi.spyOn(api, 'importSound').mockReturnValue(new Promise((resolve) => (arrive = resolve)));
    const done = place(sound('a'), 'music');
    run('activate_sequence', { sequenceId: 'seq_2' });
    arrive(fetched('a', 20));
    await done;
    expect(Object.values(getProject().sequences).flatMap((s) => s.tracks.filter((t) => t.role === 'music').flatMap((t) => t.clips))).toEqual([]);
    expect(lastToast()).toMatchObject({ title: '"a" is in your library.' });
  });
});
