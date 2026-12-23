import { emptyHistory, makeAsset, makeProject, type Asset } from '@cutroom/core';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { MakeRequest } from './generate';

vi.hoisted(() => {
  Object.assign(globalThis, { window: globalThis, addEventListener() {}, FontFace: class {}, document: { hidden: false, addEventListener() {}, querySelector: () => null, fonts: { add() {}, delete() {} } }, location: { pathname: '/p/x/edit', search: '' }, history: { pushState() {}, replaceState() {} }, localStorage: { getItem: () => null, setItem() {}, removeItem() {} } });
});
vi.mock('../lib/events', () => ({ onServerEvent() {}, tellServer() {}, connect() {} }));
const { makeMany } = vi.hoisted(() => ({ makeMany: vi.fn() }));
vi.mock('./generate', async (original) => ({ ...(await original<object>()), makeMany }));

const { api } = await import('../lib/api');
const { useProjectStore } = await import('../state/project');
const { awaitTranscripts, ensureTranscripts } = await import('./actions');

const file = (id: string, fields: Partial<Asset> = {}): Asset => makeAsset({ id, kind: 'video', name: `${id}.mp4`, duration: 9, status: 'ready', hasAudio: true, ...fields });
const change = (id: string, fields: Partial<Asset>) => useProjectStore.setState(({ project }) => ({ project: { ...project!, assets: { ...project!.assets, [id]: { ...project!.assets[id]!, ...fields } } } }));
const ordered = () => (makeMany.mock.calls as [string, MakeRequest[]][]).flatMap(([, requests]) => requests.map((r) => r.inputs!.audio));
const known = () => Object.keys(useProjectStore.getState().transcripts);
const moment = () => new Promise((resolve) => { setTimeout(resolve, 20); });

beforeEach(() => {
  vi.restoreAllMocks();
  makeMany.mockReset().mockImplementation(async (_: string, requests: MakeRequest[]) => requests.map(() => ({ status: 'fulfilled', value: { done: Promise.resolve() } })));
  vi.spyOn(api, 'transcript').mockImplementation(async (_project, assetId) => ({ assetId, language: 'en', provider: 'x', words: [{ text: 'Yes.', start: 1, end: 2 }] }));
  const files = [file('written', { hasTranscript: true }), file('unheard'), file('silent', { hasAudio: false }), file('coming', { status: 'processing', hasAudio: false, duration: 0 }), file('broken', { status: 'uploading', hasAudio: false })];
  useProjectStore.setState({ status: 'ready', project: makeProject('Test', 'edit', { assets: Object.fromEntries(files.map((f) => [f.id, f])) }), history: emptyHistory(), transcripts: {}, selection: [], client: null });
});

describe('the words of a recording', () => {
  it('are fetched when they are written already, and nobody pays for them again', async () => {
    await awaitTranscripts(['written', 'unheard', 'gone']);
    expect(known()).toEqual(['written']);
    expect(await ensureTranscripts(['written', 'silent'])).toBe(true);
    expect(makeMany).not.toHaveBeenCalled();
  });

  it('are ordered once a file that is still being imported is there as a whole', async () => {
    const going = ensureTranscripts(['coming', 'unheard']);
    await moment();
    // Until then it looks as if nothing could be heard in it.
    expect(makeMany).not.toHaveBeenCalled();
    change('coming', { status: 'ready', hasAudio: true, duration: 9 });
    expect(await going).toBe(true);
    expect(ordered()).toEqual(['coming', 'unheard']);
  });

  it('are not waited for when the file cannot be read, or the person stops', async () => {
    const failing = ensureTranscripts(['broken']);
    await moment();
    change('broken', { status: 'error', error: 'The file is damaged.' });
    await expect(failing).rejects.toThrow('The file is damaged.');
    const stop = new AbortController();
    const stopped = ensureTranscripts(['coming'], { signal: stop.signal });
    stop.abort();
    await expect(stopped).rejects.toMatchObject({ name: 'AbortError' });
    expect(makeMany).not.toHaveBeenCalled();
  });
});
