import { makeAsset, makeProject, type Feed, type ImportResult } from '@cutroom/core';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

vi.hoisted(() => {
  // Just enough of a browser for the parts that listen to the window when they are loaded.
  Object.assign(globalThis, { window: globalThis, addEventListener() {}, document: { hidden: false, addEventListener() {} }, location: { pathname: '/', search: '' }, history: { pushState() {}, replaceState() {} } });
});
vi.mock('../../../lib/events', () => ({ onServerEvent() {}, tellServer() {}, connect() {} }));

const { api, ApiFailure } = await import('../../../lib/api');
const { getProject, useProjectStore } = await import('../../../state/project');
const { importFromWeb, PodcastFound } = await import('../../../state/uploads');
const { addEpisodes, addLines } = await import('./actions');

const feed: Feed = { title: 'The Halden Hour', episodes: [{ title: 'Pans/pots', url: 'https://cdn.example.com/1.mp3' }, { title: 'Gone', url: 'https://cdn.example.com/2.mp3' }, { title: 'Three', url: 'https://cdn.example.com/3.mp3' }] };
const arrived = (id: string, name: string): ImportResult => ({ assets: [makeAsset({ id, kind: 'audio', name })], bins: [], skipped: [] });

beforeEach(() => useProjectStore.setState({ project: makeProject('Test', 'edit') }));
afterEach(() => vi.restoreAllMocks());

it('adds links and paths, and keeps podcasts apart until an episode is chosen', async () => {
  const url = vi.spyOn(api, 'importUrl').mockImplementation(async (_, { url }) => (url.endsWith('.xml') ? { assets: [], bins: [], skipped: [{ name: feed.title, reason: 'Choose.' }], feed } : arrived('ast_web', 'web')));
  const path = vi.spyOn(api, 'linkPath').mockRejectedValue(new ApiFailure('not_found', 'There is nothing at /nowhere.', 'Check the path.', 404));
  const done = await addLines(['https://example.com/show.xml', 'www.dropbox.com/s/ab/clip.mp3?dl=0', '/nowhere'], null);
  expect(done).toEqual({ assetIds: ['ast_web'], feeds: [feed], failed: [{ line: '/nowhere', reason: 'There is nothing at /nowhere. Check the path.' }] });
  expect(url.mock.calls.map(([, { url }]) => url)).toEqual(['https://example.com/show.xml', 'https://www.dropbox.com/s/ab/clip.mp3?dl=0']);
  expect(path).toHaveBeenCalledTimes(1);
  expect(Object.keys(getProject().assets)).toEqual(['ast_web']);
});

it('downloads episodes under their own name, says where they are from, and goes on when one fails', async () => {
  vi.spyOn(api, 'importUrl').mockImplementation(async (_, { url, name }) => {
    if (name === 'Gone') throw new ApiFailure('not_found', 'There is no file at that address.', undefined, 404);
    return arrived(`ast_${url.at(-5)}`, name!);
  });
  const done = await addEpisodes(feed, feed.episodes, null);
  expect(done).toMatchObject({ assetIds: ['ast_1', 'ast_3'], failed: [{ line: 'Gone', reason: 'There is no file at that address.' }], feeds: [] });
  expect(Object.values(getProject().assets).map(({ name, rights }) => [name, rights])).toEqual([
    ['Pans pots', { source: 'The Halden Hour', url: 'https://cdn.example.com/1.mp3' }], ['Three', { source: 'The Halden Hour', url: 'https://cdn.example.com/3.mp3' }],
  ]);
});

it('knows which of two episodes with the same name failed', async () => {
  const [gone, good] = ['https://cdn.example.com/1.mp3', 'https://cdn.example.com/2.mp3'];
  vi.spyOn(api, 'importUrl').mockImplementation(async (_, { url }) => {
    if (url === gone) throw new ApiFailure('not_found', 'There is no file at that address.', undefined, 404);
    return arrived('ast_2', 'Trailer');
  });
  const { failed } = await addEpisodes(feed, [{ title: 'Trailer', url: gone }, { title: 'Trailer', url: good }], null);
  expect(failed.map(({ url }) => url)).toEqual([gone]);
});

it('says what failed when no window is left to say it, with a long address cut short', async () => {
  const { useApp } = await import('../../../state/app');
  const { tellFailed } = await import('./actions');
  tellFailed([]);
  expect(useApp.getState().toasts).toEqual([]);
  tellFailed([{ line: `https://www.dropbox.com/scl/fi/${'a'.repeat(200)}`, reason: 'It is gone.' }, { line: 'Two', reason: 'Too large.' }]);
  const { title, detail } = useApp.getState().toasts[0]!;
  expect(title).toBe('2 files could not be added.');
  expect(detail).toMatch(/^https:\/\/www\.dropbox\.com\/scl\/fi\/a+…: It is gone\.$/);
  expect(detail!.length).toBeLessThan(80);
});

it('hands a podcast on to whoever asked for one file', async () => {
  vi.spyOn(api, 'importUrl').mockResolvedValue({ assets: [], bins: [], skipped: [{ name: feed.title, reason: 'Choose.' }], feed });
  const problem = await importFromWeb({ url: 'https://example.com/show.xml' }).catch((error) => error);
  expect(problem).toBeInstanceOf(PodcastFound);
  expect(problem.feed).toBe(feed);
});
