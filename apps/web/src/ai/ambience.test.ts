import type { Clip, ModelInfo, ModelParam } from '@cutroom/core';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.hoisted(() => {
  Object.assign(globalThis, { window: globalThis, addEventListener() {}, FontFace: class {}, document: { hidden: false, addEventListener() {}, querySelector: () => null, fonts: { add() {}, delete() {} } }, location: { pathname: '/p/x/edit', search: '' }, history: { pushState() {}, replaceState() {} }, localStorage: { getItem: () => null, setItem() {}, removeItem() {} } });
});
vi.mock('../lib/events', () => ({ onServerEvent() {}, tellServer() {}, connect() {} }));

const { emptyHistory, findClip, makeAsset, makeProject } = await import('@cutroom/core');
const { getSequence, run, useProjectStore } = await import('../state/project');
const { backgroundRequest, backgroundSettings, layUnder, looksAt, lyingUnder, makesBackground, ownBackground } = await import('./ambience');

const FILES = [
  makeAsset({ id: 'desk', kind: 'video', name: 'desk.mp4', duration: 60, width: 1080, height: 1920, status: 'ready', hasAudio: true }),
  makeAsset({ id: 'bottle', kind: 'image', name: 'bottle.png', width: 1200, height: 1200, status: 'ready' }),
  makeAsset({ id: 'rain', kind: 'audio', name: 'rain.wav', duration: 8, status: 'ready', hasAudio: true, role: 'sfx', loudness: -30 }),
  makeAsset({ id: 'street', kind: 'audio', name: 'street.wav', duration: 6, status: 'ready', hasAudio: true, role: 'sfx' }),
];

beforeEach(() => {
  const project = makeProject('Test', 'edit', { assets: Object.fromEntries(FILES.map((f) => [f.id, f])) });
  useProjectStore.setState({ status: 'ready', project, history: emptyHistory(), transcripts: {}, selection: [] });
});
const place = (at: number, seconds: number, assetId = 'desk'): string => run('add_clip', { assetId, at, duration: seconds })!.output.clipId;
const clips = (...ids: string[]): Clip[] => ids.map((id) => findClip(getSequence(), id)!.clip);

describe('what is asked for', () => {
  const number = (min: number, max: number): ModelParam => ({ key: 'seconds', label: 'Length', type: 'number', min, max, step: 1, default: 5 });
  const model = (fields: Partial<ModelInfo> = {}): ModelInfo => ({
    id: 'm', provider: 'elevenlabs', capability: 'sound-effect', name: 'M', about: '', tier: 'best', needsPrompt: true, inputs: { required: [], optional: [] }, price: null, available: true, params: [number(0.5, 30)], ...fields,
  });

  it('is a second longer than its shots, but never so short that it repeats at once or so long that it only costs more', () => {
    const settings = (seconds: number, m = model()) => backgroundSettings(m, clips(place(0, seconds)), 30);
    expect(settings(10)).toEqual({ seconds: 11 });
    expect(settings(2)).toEqual({ seconds: 6 });
    expect(settings(50)).toEqual({ seconds: 20 });
    expect(settings(50, model({ params: [number(1, 12)] })), 'as much as the model can').toEqual({ seconds: 12 });
  });

  it('asks for a sound without a seam where the model can make one', () => {
    const loop: ModelParam = { key: 'loop', label: 'Seamless', type: 'toggle', default: false };
    expect(backgroundSettings(model({ params: [number(0.5, 30), loop] }), clips(place(0, 10)), 30)).toEqual({ seconds: 11, loop: true });
  });

  it('leaves out models that have no use for words, or need a video', () => {
    expect(makesBackground(model())).toBe(true);
    expect(makesBackground(model({ needsPrompt: false }))).toBe(false);
    expect(makesBackground(model({ inputs: { required: ['video'], optional: [] } }))).toBe(false);
  });

  it('is called after what is heard in it', () => {
    expect(backgroundRequest('Light rain on leaves. Even throughout.')).toEqual({ capability: 'sound-effect', name: 'Light rain on leaves', role: 'sfx' });
    expect(backgroundRequest('Light rain on leaves.', 'Rain').name).toBe('Rain');
  });
});

describe('what is looked at', () => {
  const frames = (...ids: string[]) => [...looksAt(getSequence(), clips(...ids)).values()];

  it('is one that moves twice, a picture once, and of many shots four that are spread out', () => {
    expect(frames(place(0, 4))).toEqual([[30, 90]]);
    expect(frames(place(10, 4, 'bottle'))).toEqual([[360]]);
    const many = Array.from({ length: 8 }, (_, i) => place(20 + i, 1));
    expect(frames(...many)).toEqual([[615, 675, 735, 795]]);
    expect(frames(...many.toReversed()), 'in the order of the timeline').toEqual([[615, 675, 735, 795]]);
  });
});

describe('where it goes', () => {
  it('knows whether what lies there is for these shots alone', () => {
    const [one, two, three] = [place(0, 3), place(3, 3), place(6, 3)];
    const under = (...ids: string[]) => lyingUnder(getSequence(), clips(...ids));
    expect(under(one)).toBeNull();
    const clipId = layUnder([one, two], { assetId: 'rain' });
    expect(under(one, two)).toMatchObject({ clip: { id: clipId }, fit: 'exactly' });
    expect(under(two)).toMatchObject({ clip: { id: clipId }, fit: 'longer' });
    expect(under(two, three)).toMatchObject({ clip: { id: clipId }, fit: 'partly' });
    // The one that was meant for exactly these shots comes first, whatever else lies there.
    layUnder([three], { making: { jobId: 'job_1', name: 'Sea' } });
    expect(under(three)).toMatchObject({ clip: { name: 'Sea' }, fit: 'exactly' });
    expect([ownBackground(getSequence(), clips(one, two))?.id, ownBackground(getSequence(), clips(three)), ownBackground(getSequence(), [])]).toEqual([clipId, null, null]);
  });

  it('is another take of what lies under exactly these shots, and only takes the place of a longer one', () => {
    const [one, two] = [place(0, 3), place(3, 3)];
    const both = layUnder([one, two], { assetId: 'rain' })!;
    expect(layUnder([one, two], { assetId: 'street', volume: -25 })).toBe(both);
    expect(clips(both)).toMatchObject([{ assetId: 'street', takes: [{ assetId: 'rain' }, { assetId: 'street' }], audio: { volume: -25 } }]);
    const second = layUnder([two], { assetId: 'rain' })!;
    expect(second).not.toBe(both);
    expect(clips(both, second)).toMatchObject([{ start: 0, duration: 90 }, { start: 90, duration: 90, assetId: 'rain' }]);
  });

  it('lies under the shots that are left, and nowhere when they are all gone', () => {
    const [one, two] = [place(0, 3), place(3, 3)];
    run('delete_clips', { clipIds: [one], ripple: 'none' });
    const laid = layUnder([one, two], { assetId: 'rain', volume: -20 })!;
    expect(clips(laid)).toMatchObject([{ start: 90, duration: 90, audio: { volume: -20 } }]);
    run('delete_clips', { clipIds: [two], ripple: 'none' });
    expect(layUnder([one, two], { making: { jobId: 'job_1', name: 'Rain' } })).toBeNull();
  });
});
