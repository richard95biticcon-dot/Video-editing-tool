import { makeProject, runCommand, type CommandInput } from '@cutroom/core';
import { beforeEach, expect, it, vi } from 'vitest';

const page = vi.hoisted(() => {
  const page = { kept: {} as Record<string, string>, ends: [] as (() => void)[], next: [] as (() => void)[] };
  Object.assign(globalThis, {
    window: globalThis, addEventListener: (type: string, work: () => void) => type === 'pagehide' && page.ends.push(work), removeEventListener() {}, FontFace: class {},
    document: { hidden: false, visibilityState: 'visible', addEventListener() {}, querySelector: () => null, fonts: { add() {}, delete() {} } }, location: { pathname: '/p/x/edit', search: '' }, history: {},
    localStorage: { getItem: (name: string) => page.kept[name] ?? null, setItem: (name: string, value: string) => { page.kept[name] = value; }, removeItem() {} },
    requestAnimationFrame: (work: () => void) => page.next.push(work),
  });
  return page;
});
vi.mock('../../lib/events', () => ({ onServerEvent() {}, tellServer() {}, connect() {} }));

const text = (seconds: number): CommandInput<'add_text'> => ({ text: 'Hi', at: 0, duration: seconds });
const start = makeProject('Test', 'edit');
const first = start.activeSequenceId;
const { project: long } = runCommand(start, 'add_text', text(60));
const { project, output } = runCommand(long, 'create_sequence', { name: 'Second', aspect: '9:16', activate: false });
const second = (output as { sequenceId: string }).sequenceId;

/** The app after the page was loaded, with a timeline 1000 pixels wide beside the names of the tracks. */
async function load() {
  vi.resetModules();
  const [view, { useView }, { HEADER }, store, transport] = [await import('./view'), await import('../../state/view'), await import('./geometry'), await import('../../state/project'), await import('../../state/transport')];
  const element = { scrollLeft: 0, scrollTop: 0, clientWidth: 1000 + HEADER, addEventListener() {}, removeEventListener() {}, getBoundingClientRect: () => ({ left: 100, right: 1100 + HEADER, top: 0, bottom: 300 }) };
  const letGo = view.attachScroller(element as unknown as HTMLElement);
  store.useProjectStore.setState({ status: 'ready', project });
  // What the timeline does when the zoom has changed, and when another one is opened.
  const drawn = () => { view.settleZoom(); view.noteSight(); };
  useView.subscribe((now, before) => now.zoom !== before.zoom && drawn());
  const open = (id: string) => {
    store.run('activate_sequence', { sequenceId: id });
    view.showSight();
    for (const work of page.next.splice(0)) work();
  };
  return { ...view, ...store, seek: transport.seek, useView, element, letGo, open, sight: () => ({ zoom: useView.getState().zoom, left: element.scrollLeft, top: element.scrollTop }) };
}

beforeEach(() => {
  page.kept = {};
  page.ends = [];
});

it('shows a timeline the way it was left, also after the page was loaded again', async () => {
  const one = await load();
  one.open(first);
  expect(one.sight().zoom, 'all of it').toBeCloseTo(920 / 60);
  one.useView.setState({ zoom: 100 });
  Object.assign(one.element, { scrollLeft: 1500, scrollTop: 40 });
  one.noteSight();
  one.seek(600);
  one.open(second);
  expect(one.sight()).toMatchObject({ left: 0, top: 0 });
  one.open(first);
  expect(one.sight()).toEqual({ zoom: 100, left: 1500, top: 40 });
  for (const end of page.ends) end();
  const now = await load();
  now.open(first);
  expect(now.sight()).toEqual({ zoom: 100, left: 1500, top: 40 });
});

it('is not fooled by what is in sight before the timeline is drawn', async () => {
  const one = await load();
  one.open(first);
  one.useView.setState({ zoom: 100 });
  one.element.scrollLeft = 1500;
  one.noteSight();
  one.seek(600);
  // A look at a studio: the timeline goes, and comes back at its beginning.
  one.letGo();
  one.element.scrollLeft = 0;
  one.attachScroller(one.element as unknown as HTMLElement);
  one.noteSight();
  one.open(first);
  expect(one.sight()).toMatchObject({ zoom: 100, left: 1500 });
});

it('shows all of one that has become another since, and the moment somebody came for', async () => {
  const one = await load();
  one.open(first);
  one.useView.setState({ zoom: 100 });
  one.noteSight();
  one.open(second);
  one.run('add_text', { ...text(20) });
  one.open(first);
  one.seek(30 * 50);
  one.open(first);
  expect([one.sight().zoom, one.sight().left], 'the playhead at 50 seconds').toEqual([100, 5000 - 800]);
  one.run('add_text', { ...text(120) });
  one.open(first);
  expect(one.sight().zoom).toBeCloseTo(920 / 120);
});
