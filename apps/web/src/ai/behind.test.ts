import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.hoisted(() => {
  Object.assign(globalThis, { window: globalThis, addEventListener() {}, FontFace: class {}, document: { hidden: false, addEventListener() {}, querySelector: () => null, fonts: { add() {}, delete() {} } }, location: { pathname: '/p/x/edit', search: '' }, history: { pushState() {}, replaceState() {} }, localStorage: { getItem: () => null, setItem() {}, removeItem() {} } });
});
vi.mock('../lib/events', () => ({ onServerEvent() {}, tellServer() {}, connect() {} }));

const { emptyHistory, makeAsset, makeProject } = await import('@cutroom/core');
const { useApp } = await import('../state/app');
const { getProject, getSequence, run, useProjectStore } = await import('../state/project');
const { clicksBelow, cutsFor, withModel } = await import('./behind');

const film = (id: string) => makeAsset({ id, kind: 'video', name: `${id}.mp4`, duration: 60, width: 1080, height: 1920, fps: 30, status: 'ready' });
const model = (id: string, capability: string, points?: string) => ({ id, capability, provider: 'local', name: id, about: '', tier: 'standard', available: true, inBrowser: true, needsPrompt: false, params: points === undefined ? [] : [{ key: 'points', default: points }], price: null, free: true, inputs: { required: [], optional: [] } });
const click = (at: number, x = 0, y = 0, keep = true) => ({ at, x, y, keep });

let title: string;
beforeEach(() => {
  const photo = makeAsset({ id: 'photo', kind: 'image', name: 'photo.png', width: 1080, height: 1920, status: 'ready' });
  useProjectStore.setState({ status: 'ready', project: makeProject('Test', 'edit', { assets: { mug: film('mug'), cat: film('cat'), photo } }), history: emptyHistory(), transcripts: {}, selection: [] });
  useApp.setState({
    jobs: {}, toasts: [],
    models: [model('local/person-matte', 'remove-video-background'), model('local/thing-matte', 'remove-video-background', ''), model('local/flat-background', 'remove-background'), model('local/magic-cut', 'remove-background', '0.5,0.5')] as never,
  });
  run('add_clip', { assetId: 'mug', at: 0, from: 10, to: 12 });
  run('add_clip', { assetId: 'cat', at: 2, from: 20, to: 22 });
  run('add_clip', { assetId: 'photo', at: 4, duration: 2 });
  run('add_clip', { assetId: 'mug', at: 6, from: 40, to: 42 });
  title = run('add_text', { text: 'WOW', at: 0, duration: 8 })!.output.clipId;
});
const cuts = (how = {}) => cutsFor(getProject(), getSequence(), title, how).map(({ of, range, request }) => [of.id, range && Math.round(range.start), request.modelId, request.params?.points]);

describe('words behind something that somebody clicked on', () => {
  it('finds what lies below the title there, in the picture of its file', () => {
    expect(clicksBelow(title, [click(1), click(1, 0.25, -0.25, false), click(3), click(5), click(6.5)])).toEqual({
      mug: '11.0167: 0.5,0.5; -0.75,0.25 | 40.5167: 0.5,0.5', cat: '21.0167: 0.5,0.5', photo: '0.5,0.5',
    });
    expect(() => clicksBelow(title, [click(1), click(9)])).toThrow('No picture lies below that title at 9 s.');
  });

  it('cuts out every file with the clicks that lie in its part', () => {
    const clicked = clicksBelow(title, [click(1), click(3), click(5), click(6.5)]);
    expect(cuts({ clicked })).toEqual([
      ['mug', 10, 'local/thing-matte', '11.0167: 0.5,0.5'], ['cat', 20, 'local/thing-matte', '21.0167: 0.5,0.5'], ['photo', null, 'local/magic-cut', '0.5,0.5'], ['mug', 40, 'local/thing-matte', '40.5167: 0.5,0.5'],
    ]);
  });

  it('leaves the rest to the models that find it by themselves', () => {
    expect(cuts({ clicked: clicksBelow(title, [click(3)]) }).map(([id, , by]) => [id, by])).toEqual([['mug', 'local/person-matte'], ['cat', 'local/thing-matte'], ['photo', 'local/flat-background'], ['mug', 'local/person-matte']]);
    expect(cuts(withModel('local/thing-matte')).map(([, , by]) => by)).toEqual(['local/thing-matte', 'local/thing-matte', 'local/flat-background', 'local/thing-matte']);
  });
});
