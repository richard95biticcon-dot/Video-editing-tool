import { emptyHistory, makeProject, runsAsAd } from '@cutroom/core';
import { beforeEach, expect, it, vi } from 'vitest';

vi.hoisted(() => {
  // Just enough of a browser for the parts that listen to the window when they are loaded.
  Object.assign(globalThis, { window: globalThis, addEventListener() {}, document: { hidden: false, addEventListener() {} }, location: { pathname: '/p/x/edit', search: '' }, history: {}, localStorage: { getItem: () => null, setItem() {}, removeItem() {} } });
});
vi.mock('../lib/events', () => ({ onServerEvent() {}, tellServer() {}, connect() {} }));

const { getProject, getSequence, run, undo, useProjectStore } = await import('../state/project');
const { closePosting, openPosting, openPostingFor, placesFor, shownPlaces, usePosting } = await import('./store');
const { addChapters, chaptersToAdd } = await import('./writing');
const { PLACES } = await import('./drafts');

const places = () => placesFor(getSequence()).map((p) => p.id);
const asAd = () => runsAsAd(getProject(), getSequence());

beforeEach(() => {
  useProjectStore.setState({ status: 'ready', project: makeProject('Night Shift', 'ad'), history: emptyHistory(), selection: [], transcripts: {}, focus: null });
  run('add_solid', { color: '#101010', at: 0, duration: 100, role: 'main' });
  closePosting();
});

it('opens the texts at the place that asked for one, and gives the video a text there', () => {
  // In a project for ads every video is one until somebody says something else.
  const { id } = getSequence();
  expect([asAd(), places().includes('podcast')]).toEqual([true, false]);
  openPostingFor('post', [id], 'podcast');
  expect([asAd(), usePosting.getState()]).toEqual([false, { sequenceId: id, place: 'podcast' }]);
  expect(places()).toContain('podcast');
  closePosting();
  openPosting(id);
  expect(usePosting.getState()).toEqual({ sequenceId: id, place: null });
  undo();
  expect(asAd()).toBe(true);
});

it('shows the place it was opened for, also when nobody has chosen that', () => {
  run('set_sequence', { runsAs: 'post' });
  const shown = (openedFor: string | null) => {
    const { places, others, guest } = shownPlaces(getProject(), getSequence(), { posts: ['tiktok', 'youtube'] }, openedFor);
    expect(places.length + others.length).toBe(PLACES.length);
    return [places.map((p) => p.id), guest];
  };
  expect(shown(null)).toEqual([['tiktok', 'youtube'], null]);
  expect(shown('linkedin')).toEqual([['tiktok', 'youtube', 'linkedin'], 'linkedin']);
  expect(shown('youtube')).toEqual([['tiktok', 'youtube'], null]);
});

it('offers the chapters for the show notes of a podcast until they stand there, and for nothing where a list says nothing', () => {
  const place = (id: string) => PLACES.find((p) => p.id === id)!;
  for (const [at, name] of [[0, 'Hello'], [20, 'Eleven bad months'], [50, 'The price']] as const) run('add_marker', { at, name, kind: 'chapter' });
  const list = chaptersToAdd(getSequence(), place('podcast'))!;
  expect(list.split('\n')).toEqual(['0:00 Hello', '0:20 Eleven bad months', '0:50 The price']);
  expect([chaptersToAdd(getSequence(), place('youtube')), chaptersToAdd(getSequence(), place('tiktok'))]).toEqual([list, null]);
  addChapters(getSequence(), place('podcast'), list);
  expect(getSequence().posts!.podcast).toEqual({ title: '', text: list });
  expect(chaptersToAdd(getSequence(), place('podcast'))).toBeNull();
});
