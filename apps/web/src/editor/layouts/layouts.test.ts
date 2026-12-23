import { beforeEach, expect, it, vi } from 'vitest';

const broughtIntoView = vi.hoisted(() => {
  const asked: string[] = [];
  // Just enough of a browser for the parts that listen to the window when they are loaded.
  Object.assign(globalThis, { window: globalThis, innerWidth: 1440, innerHeight: 900, addEventListener() {}, requestAnimationFrame: (run: () => void) => run(), FontFace: class {}, document: { hidden: false, addEventListener() {}, querySelector: (part: string) => ({ scrollIntoView: () => asked.push(part) }), fonts: { add() {}, delete() {} } }, location: { pathname: '/', search: '' }, history: { pushState() {}, replaceState() {} }, localStorage: { getItem: () => null, setItem() {}, removeItem() {} } });
  return asked;
});
vi.mock('../../lib/events', () => ({ onServerEvent() {}, tellServer() {}, connect() {} }));

const { ACTIONS } = await import('../../keys/catalog');
const { setView, useView } = await import('../../state/view');
const { useApp } = await import('../../state/app');
const { useAudio, setAudio } = await import('../panels/audio/store');
const { READY } = await import('./ready');
const { arrangement, chooseLayout, chooseOwn, deleteLayout, goBack, isMoved, layoutCalled, OWN_KEYS, renameLayout, saveLayout, useLayouts, wrongName } = await import('./store');

const start = useView.getInitialState();
beforeEach(() => {
  useView.setState(start, true);
  useLayouts.setState({ own: [], current: null, before: null });
  useApp.setState({ toasts: [] });
  setAudio({ tab: 'music' });
  broughtIntoView.length = 0;
});
const own = () => useLayouts.getState().own;

it('leaves room for the picture in both windows, whatever is chosen', () => {
  for (const room of [{ width: 1440, height: 900 }, { width: 1280, height: 720 }]) {
    for (const { id, arrange } of READY) {
      const { leftOpen, leftWidth, rightOpen, rightWidth, timelineHeight, notes, scopes } = arrange(room);
      const beside = room.width - 60 - (leftOpen ? leftWidth : 0) - (rightOpen ? rightWidth : 44) - (notes || scopes.length ? 260 : 0);
      expect(beside, `${id} at ${room.width}`).toBeGreaterThanOrEqual(380);
      expect(room.height - 44 - timelineHeight, `${id} at ${room.height}`).toBeGreaterThanOrEqual(300);
    }
  }
});

it('has a key for each', () => {
  const ids = [...READY.map((l) => `edit.layout-${l.id}`), ...Array.from({ length: OWN_KEYS }, (_, i) => `edit.layout-own-${i + 1}`)];
  expect(ACTIONS.filter((a) => a.group === 'Layouts').map((a) => a.id)).toEqual(ids);
});

it('opens the page of a panel too, and brings back what was arranged by hand', () => {
  setView({ leftTab: 'elements', leftWidth: 411 });
  chooseLayout('sound');
  expect(useView.getState()).toMatchObject({ leftTab: 'audio', leftOpen: true });
  expect(useAudio.getState().tab).toBe('mixer');
  expect(broughtIntoView).toEqual(['[data-fold="sound"]']);
  chooseLayout('review');
  expect(useView.getState()).toMatchObject({ leftOpen: false, rightOpen: false, notes: true });
  // Two layouts later it is still what was made by hand that comes back, and not the layout in between.
  goBack();
  expect(useView.getState()).toMatchObject({ leftTab: 'elements', leftWidth: 411, leftOpen: true, rightOpen: true, notes: false });
  goBack();
  expect(useView.getState().notes).toBe(true);
});

it('knows when somebody has moved something since', () => {
  chooseLayout('cut');
  expect(isMoved()).toBe(false);
  setView({ rightWidth: 500 });
  expect(isMoved()).toBe(true);
  chooseLayout('cut');
  expect(useView.getState().rightWidth).not.toBe(500);
  goBack();
  expect(useView.getState().rightWidth).toBe(500);
});

it('keeps own ones with a key that stays theirs', () => {
  for (const name of ['One', 'Two', 'Three']) saveLayout(name);
  deleteLayout(own()[0]!.id);
  expect(own().map((l) => [l.name, l.slot])).toEqual([['Two', 2], ['Three', 3]]);
  setView({ leftWidth: 500 });
  saveLayout('Four');
  expect(own().map((l) => [l.name, l.slot])).toEqual([['Four', 1], ['Two', 2], ['Three', 3]]);
  // The one that was deleted comes back with another key, because its own is taken.
  useApp.getState().toasts.at(-1)!.action!.run();
  expect(own().map((l) => [l.name, l.slot])).toEqual([['Four', 1], ['Two', 2], ['Three', 3], ['One', 4]]);
  chooseOwn(2);
  expect(useView.getState().leftWidth).toBe(340);
  chooseOwn(1);
  expect(useView.getState().leftWidth).toBe(500);
});

it('replaces one of the same name, and says which names cannot be', () => {
  const { id } = saveLayout('Podcast');
  setView({ leftWidth: 480 });
  saveLayout(' podcast ');
  expect(own()).toEqual([{ id, name: 'podcast', slot: 1, view: arrangement() }]);
  saveLayout('Ads');
  expect(wrongName('  ')).toMatch(/name first/);
  expect(wrongName('colour')).toMatch(/comes with the app/);
  expect(wrongName('Ads')).toBeNull();
  expect(wrongName('ads', id)).toMatch(/Another/);
  renameLayout(id, 'Interviews');
  expect(own()[0]!.name).toBe('Interviews');
  expect(['interviews', 'Words and captions', 'review', 'Podcast'].map(layoutCalled)).toEqual([id, 'words', 'review', undefined]);
});

it('says what to do when a key has no layout yet', () => {
  chooseOwn(3);
  expect(useApp.getState().toasts[0]!.title).toMatch(/no layout 3/);
});

it('opens the right panel for whoever turns to one of its pages', () => {
  chooseLayout('review');
  setView({ rightTab: 'copilot' });
  expect(useView.getState().rightOpen).toBe(true);
});
