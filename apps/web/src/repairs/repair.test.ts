import type { Asset, Job, ModelInfo } from '@cutroom/core';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { MakeRequest } from '../ai/generate';

vi.hoisted(() => {
  Object.assign(globalThis, { window: globalThis, addEventListener() {}, FontFace: class {}, document: { hidden: false, addEventListener() {}, querySelector: () => null, fonts: { add() {}, delete() {} } }, location: { pathname: '/p/x/edit', search: '' }, history: { pushState() {}, replaceState() {} }, localStorage: { getItem: () => null, setItem() {}, removeItem() {} } });
});
vi.mock('../lib/events', () => ({ onServerEvent() {}, tellServer() {}, connect() {} }));

interface Order extends MakeRequest {
  /** The file is known then. Still "processing", it cannot be read yet. */
  finish(status?: Asset['status']): Promise<void>;
  fail(): Promise<void>;
}
const orders: Order[] = [];
const cancelled: string[] = [];
vi.mock('../state/tasks', () => ({ callOff: async (id: string) => void cancelled.push(id) }));
vi.mock('../ai/generate', () => ({ make: (request: MakeRequest) => Promise.resolve(order(request)) }));

const { ApiFailure } = await import('../lib/api');
const { emptyHistory, findClip, makeAsset, makeProject } = await import('@cutroom/core');
const { useApp } = await import('../state/app');
const { getProject, getSequence, run, undo, useProjectStore } = await import('../state/project');
const { repair, stopRepair } = await import('./repair');

const film = makeAsset({ id: 'film', kind: 'video', name: 'Night.mov', duration: 60, width: 1920, height: 1080, fps: 30, status: 'ready', hasAudio: true });
const enter = (asset: Asset) => useProjectStore.setState(({ project }) => ({ project: { ...project!, assets: { ...project!.assets, [asset.id]: asset } } }));
const settle = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

/** Stands for the server: a file that is there once the test says so. */
function order(request: MakeRequest) {
  const id = `made_${orders.length + 1}`;
  const source = getProject().assets[request.inputs!.video!]!;
  const { from = 0, to = 0 } = request.params as { from?: number; to?: number };
  const file = makeAsset({ ...source, id, name: request.name!, duration: (to || source.duration) - from, fps: source.fps * Number(request.params!.factor ?? 1), ai: { provider: 'local', model: request.modelId!, capability: request.capability, params: request.params!, sourceAssetIds: [source.id], jobId: `job_${id}` } });
  const job = (status: Job['status']) => useApp.setState(({ jobs }) => ({ jobs: { ...jobs, [`job_${id}`]: { id: `job_${id}`, status } as Job } }));
  let [resolve, reject]: [(made: Asset) => void, (reason: Error) => void] = [() => {}, () => {}];
  const done = new Promise<Asset>((yes, no) => { [resolve, reject] = [yes, no]; });
  job('running');
  orders.push({
    ...request,
    finish: (status = 'ready') => { enter({ ...file, status }); job('done'); resolve({ ...file, status }); return settle(); },
    fail: () => { job('failed'); reject(new ApiFailure('ffmpeg', 'It broke.', undefined, 0)); return settle(); },
  });
  return { jobId: `job_${id}`, asset: { ...file, status: 'processing' }, estimate: { model: {} as ModelInfo, usd: 0, explain: '' }, done };
}

beforeEach(() => {
  orders.length = cancelled.length = 0;
  useProjectStore.setState({ status: 'ready', project: makeProject('Test', 'edit', { assets: { film } }), history: emptyHistory(), transcripts: {}, selection: [] });
  useApp.setState({ jobs: {}, toasts: [] });
});
const place = (at: number, from: number, to: number): string => run('add_clip', { assetId: 'film', at, from, to })!.output.clipId;
const shown = (id: string) => {
  const { assetId, sourceIn } = findClip(getSequence(), id)!.clip;
  return [assetId, Math.round(sourceIn * 100) / 100];
};
const said = () => useApp.getState().toasts.map((t) => `${t.title} ${t.detail ?? ''}`.trim());

describe('repairing footage', () => {
  it('makes what the clips show, one step after the other, and swaps it in as one edit', async () => {
    const [a, b] = [place(0, 10, 12), place(5, 30, 33)];
    const [started] = repair([a, b], { noise: 'normal', light: true });
    await settle();
    expect(started).toMatchObject({ atOnce: false, clips: 2, seconds: 9 });
    expect(orders.map((o) => [o.modelId, o.inputs!.video, o.params!.from, o.params!.to])).toEqual([['local/steady-light', 'film', 9, 13], ['local/steady-light', 'film', 29, 34]]);
    await orders[0]!.finish();
    expect(shown(a)).toEqual(['film', 10]);
    expect(orders[2]).toMatchObject({ modelId: 'local/less-noise', inputs: { video: 'made_1' }, name: 'Night, steady light, less noise', params: { strength: 'normal' }, binId: 'bin_repaired' });
    expect(Object.values(getProject().bins)).toEqual([{ id: 'bin_repaired', name: 'Repaired', parentId: null }]);
    await orders[1]!.finish();
    await orders[2]!.finish();
    await orders[3]!.finish();
    expect(await started!.done).toBe(2);
    expect([shown(a), shown(b)]).toEqual([['made_3', 1], ['made_4', 1]]);
    expect(said()).toEqual(['The light in "Night.mov" is steady now. 2 clips show it.']);
    undo();
    expect([shown(a), shown(b)]).toEqual([['film', 10], ['film', 30]]);
  });

  it('reads a file for the next step only when it has arrived completely', async () => {
    const id = place(0, 10, 12);
    repair([id], { noise: 'normal', light: true });
    await settle();
    await orders[0]!.finish('processing');
    expect(orders).toHaveLength(1);
    await orders[0]!.finish();
    expect(orders[1]).toMatchObject({ modelId: 'local/less-noise', inputs: { video: 'made_1' } });
    // The last one can be shown before that.
    await orders[1]!.finish('processing');
    expect(shown(id)).toEqual(['made_2', 1]);
  });

  it('takes back a version that is still being read in, and goes on from it once all of it is there', async () => {
    const id = place(0, 10, 12);
    repair([id], { light: true });
    await settle();
    await orders[0]!.finish('processing');
    expect(shown(id)).toEqual(['made_1', 1]);
    repair([id], { light: null });
    expect(shown(id)).toEqual(['film', 10]);
    repair([id], { light: true, noise: 'normal' });
    await settle();
    expect(orders).toHaveLength(1);
    await orders[0]!.finish();
    expect(orders[1]).toMatchObject({ modelId: 'local/less-noise', inputs: { video: 'made_1' } });
  });

  it('takes it back at once, and shows it again without making it again', async () => {
    const id = place(0, 10, 12);
    repair([id], { noise: 'strong' });
    await settle();
    await orders[0]!.finish();
    expect(repair([id], { noise: null })[0]).toMatchObject({ atOnce: true });
    expect(shown(id)).toEqual(['film', 10]);
    repair([id], { noise: 'strong' });
    expect([shown(id), orders.length]).toEqual([['made_1', 1], 1]);
  });

  it('puts back exactly what was there before', async () => {
    const [a, b] = [place(0, 10, 12), place(5, 30, 33)];
    repair([a], { noise: 'light' });
    await settle();
    await orders[0]!.finish();
    repair([a, b], { noise: 'strong' });
    await settle();
    for (const o of orders.slice(1)) await o.finish();
    expect([shown(a)[0], shown(b)[0]]).toEqual(['made_2', 'made_3']);
    useApp.getState().toasts.at(-1)!.action!.run();
    expect([shown(a)[0], shown(b)[0]]).toEqual(['made_1', 'film']);
  });

  it('does not start again what is on its way, and gives up what nobody wants any more', async () => {
    const [a, b] = [place(0, 10, 12), place(5, 30, 33)];
    const [first] = repair([a, b], { noise: 'normal' });
    await settle();
    expect(repair([a], { noise: 'normal' })).toEqual([first]);
    // Only one of the two gets something else, so the other one still waits for its own.
    repair([a], { noise: 'light' });
    await settle();
    expect([cancelled, orders.length]).toEqual([[], 3]);
    repair([b], { noise: null });
    expect(cancelled).toEqual(['job_made_1', 'job_made_2']);
    for (const o of orders) await o.finish();
    expect([shown(a), shown(b)]).toEqual([['made_3', 1], ['film', 30]]);
    expect(await first!.done).toBe(0);
  });

  it('adds to what is on its way for a clip', async () => {
    const id = place(0, 10, 12);
    repair([id], { noise: 'normal' });
    await settle();
    repair([id], { light: true });
    await settle();
    expect([cancelled, orders.at(-1)!.modelId]).toEqual([['job_made_1'], 'local/steady-light']);
    await orders[1]!.finish();
    await orders[2]!.finish();
    expect(getProject().assets[shown(id)[0]!]!.name).toBe('Night, steady light, less noise');
  });

  it('leaves clips alone that show something else, or more than was repaired', async () => {
    const [a, b, c] = [place(0, 10, 12), place(5, 30, 33), place(10, 50, 52)];
    const [started] = repair([a, b, c], { noise: 'normal' });
    await settle();
    enter(makeAsset({ ...film, id: 'other' }));
    run('replace_media', { clipIds: [a], assetId: 'other' });
    run('trim_clip', { clipId: b, end: 10 });
    for (const o of orders) await o.finish();
    expect(await started!.done).toBe(1);
    expect([shown(a)[0], shown(b)[0], shown(c)[0]]).toEqual(['other', 'film', 'made_3']);
    expect(said()).toEqual(['"Night.mov" has less noise now. 1 clip shows it. 2 more have changed meanwhile and stay as they are.']);
  });

  it('swaps on the timeline it was made for, and stays on the one that is open', async () => {
    const id = place(0, 10, 12);
    const home = getProject().activeSequenceId;
    const [started] = repair([id], { noise: 'normal' });
    await settle();
    const other = run('create_sequence', { name: 'Other' })!.output.sequenceId;
    expect(getProject().activeSequenceId).toBe(other);
    await orders[0]!.finish();
    expect(await started!.done).toBe(1);
    expect(getProject().activeSequenceId).toBe(other);
    expect(findClip(getProject().sequences[home]!, id)!.clip.assetId).toBe('made_1');
  });

  it('stops everything when one part does not work, without saying it twice', async () => {
    const [a, b] = [place(0, 10, 12), place(5, 30, 33)];
    const [started] = repair([a, b], { noise: 'normal' });
    await settle();
    await orders[0]!.fail();
    expect(await started!.done).toBe(0);
    expect([cancelled, said(), shown(b)[0]]).toEqual([['job_made_2'], [], 'film']);
  });

  it('is over when it is stopped, or another project is opened', async () => {
    const id = place(0, 10, 12);
    const [started] = repair([id], { noise: 'normal', light: true });
    await settle();
    useProjectStore.setState({ project: makeProject('Next', 'edit', {}) });
    await orders[0]!.finish();
    expect([await started!.done, orders.length, said()]).toEqual([0, 1, []]);
    stopRepair(99);
  });

  it('says why something cannot be repaired', () => {
    const id = run('add_text', { text: 'Hello', at: 0 })!.output.clipId;
    expect(() => repair([id], { noise: 'light' })).toThrow('None of these clips shows footage');
    const clip = place(0, 10, 12);
    enter({ ...film, hasAlpha: true });
    expect(() => repair([clip], { noise: 'light' })).toThrow('cut out');
  });
});
