import { clipEnd, makeAsset, makeProject, runCommand } from '@cutroom/core';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.hoisted(() => {
  Object.assign(globalThis, { window: globalThis, addEventListener() {}, FontFace: class {}, document: { hidden: false, addEventListener() {}, querySelector: () => null, fonts: { add() {}, delete() {} } }, location: { pathname: '/p/x/edit', search: '' }, history: {}, localStorage: { getItem: () => null, setItem() {}, removeItem() {} } });
});
vi.mock('../../../lib/events', () => ({ onServerEvent() {}, tellServer() {}, connect() {} }));

const { getProject, getSequence, run, undo, useProjectStore } = await import('../../../state/project');
const { currentFrame, seek } = await import('../../../state/transport');
const { setView, useView } = await import('../../../state/view');
const { reviewSequence } = await import('../../../review/check');
const { endWay, useWay } = await import('../../preview/way');
const { add } = await import('./apply');
const { ROUTE } = await import('./route');

const routes = () => getSequence().tracks.flatMap((t) => t.clips).filter((c) => c.shape?.route);
const HERE = [{ x: -0.3, y: 0.1 }, { x: 0.1, y: -0.2 }, { x: 0.3, y: 0 }];
/** The pen comes up after what is being waited for. */
const pen = async () => {
  for (let i = 0; i < 20 && useView.getState().overlay !== 'route'; i++) await Promise.resolve();
  return useView.getState().overlay;
};

beforeEach(() => {
  const { project } = runCommand(makeProject('Trip', 'edit'), 'add_assets', { assets: [makeAsset({ id: 'ast_map', kind: 'image', name: 'map.png', width: 1920, height: 1920 })] });
  useProjectStore.setState({ status: 'ready', project, client: null, history: { past: [], future: [], nextId: 1 }, selection: [], transcripts: {}, focus: null, inEditor: true });
  run('add_clip', { assetId: 'ast_map', duration: 12 });
});

describe('A route from the Elements panel', () => {
  it('waits for its places, goes to the playhead, and shows itself drawn', async () => {
    seek(60);
    const adding = add(ROUTE);
    expect(await pen()).toBe('route');
    expect(routes()).toEqual([]);
    endWay(HERE);
    await adding;
    const [clip] = routes();
    expect([clip!.start, clipEnd(clip!), clip!.shape!.route!.places.length]).toEqual([60, 210, 3]);
    expect(useView.getState().overlay).toBe('transform');
    expect(useProjectStore.getState().selection).toEqual([clip!.id]);
    expect(currentFrame(), 'the whole way can be seen').toBe(60 + clip!.motionIn!.duration);
    undo();
    expect(routes()).toEqual([]);
  });

  it('shows the picture of the moment it was dropped on', async () => {
    const adding = add(ROUTE, { at: 6, mode: 'place' });
    await pen();
    expect(currentFrame()).toBe(180);
    endWay(HERE);
    await adding;
    expect(routes()[0]!.start).toBe(180);
  });

  it('leaves nothing behind when somebody thinks better of it or takes another tool', async () => {
    for (const stop of [() => endWay(null), () => setView({ overlay: 'crop' })]) {
      const adding = add(ROUTE);
      await pen();
      useWay.setState({ places: HERE });
      stop();
      await adding;
      expect(routes()).toEqual([]);
      expect(useWay.getState().places).toEqual([]);
      setView({ overlay: 'transform' });
    }
  });

  it('is nothing the check warns of, in any shape of video', () => {
    for (const aspect of ['9:16', '16:9', '1:1']) {
      run('set_sequence', { aspect });
      const act = ((name: 'add_route', input: object) => run(name, input as never)!.output) as never;
      const [id] = ROUTE.build(act, { at: 1, seconds: ROUTE.seconds }, getProject(), []);
      const found = reviewSequence(getProject(), getSequence().id, {}).filter((f) => f.clipIds?.includes(id!));
      expect(found.map((f) => `${aspect} ${f.title}: ${f.detail}`)).toEqual([]);
      run('delete_clips', { clipIds: [id!] });
    }
  });
});
