import type { Clip, ModelInfo, ModelParam } from '@cutroom/core';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.hoisted(() => {
  Object.assign(globalThis, { window: globalThis, addEventListener() {}, FontFace: class {}, document: { hidden: false, addEventListener() {}, querySelector: () => null, fonts: { add() {}, delete() {} } }, location: { pathname: '/p/x/edit', search: '' }, history: { pushState() {}, replaceState() {} }, localStorage: { getItem: () => null, setItem() {}, removeItem() {} } });
});
vi.mock('../lib/events', () => ({ onServerEvent() {}, tellServer() {}, connect() {} }));

const { emptyHistory, findClip, makeAsset, makeProject } = await import('@cutroom/core');
const { getProject, getSequence, run, undo, useProjectStore } = await import('../state/project');
const { layNext, nextFrom, nextRequest, nextSettings } = await import('./onward');

const video = (id: string, fields: object = {}) => makeAsset({ id, kind: 'video', name: `${id}.mp4`, duration: 20, width: 1080, height: 1920, status: 'ready', hasAudio: true, role: 'broll', ...fields });
const FILES = [
  video('desk', { role: 'talking-head', rights: { source: 'ours' } }), video('window'), video('made', { duration: 5 }),
  makeAsset({ id: 'voice', kind: 'audio', name: 'voice.mp3', duration: 4, status: 'ready', hasAudio: true, role: 'voiceover' }), makeAsset({ id: 'bottle', kind: 'image', name: 'bottle.png', width: 1200, height: 1200, status: 'ready', role: 'product' }),
];
const JOB = { jobId: 'job_1' };

beforeEach(() => {
  const project = makeProject('Test', 'edit', { assets: Object.fromEntries(FILES.map((f) => [f.id, f])) });
  useProjectStore.setState({ status: 'ready', project, history: emptyHistory(), transcripts: {}, selection: [] });
});
const place = (assetId: string, at: number, more: object = {}): string => run('add_clip', { assetId, at, from: 2, to: 5, ...more })!.output.clipId;
const clip = (id: string): Clip => findClip(getSequence(), id)!.clip;
const main = () => findClip(getSequence(), first)!.track.clips.map((c) => [c.name, c.start / 30, c.duration / 30, c.assetId ?? 'waiting']);
let first = '';

describe('what is asked for', () => {
  const select = (key: string, ...options: (string | number)[]): ModelParam => ({ key, label: key, type: 'select', default: options[0]!, options: options.map((value) => ({ value, label: String(value) })) });
  const model: ModelInfo = {
    id: 'm', provider: 'fal', capability: 'image-to-video', name: 'M', about: '', tier: 'best', needsPrompt: false, inputs: { required: ['image'], optional: ['endImage'] }, price: null, available: true,
    params: [{ key: 'seconds', label: 'Length', type: 'number', min: 2, max: 30, step: 1, default: 5 }, select('resolution', '720p', '1080p', '4k'), { key: 'audio', label: 'With sound', type: 'toggle', default: true }],
  };

  it('leaves the sound on where it has time of its own and nobody goes on speaking', () => {
    first = place('desk', 0);
    place('window', 3);
    const settings = (way: 'room' | 'cover') => nextSettings(model, nextFrom(getProject(), getSequence(), first, { way, seconds: 2, arrives: true })!, getSequence());
    expect(settings('room')).toEqual({ seconds: 3, resolution: '1080p' });
    expect(settings('cover')).toMatchObject({ audio: false });
    // A voice that runs on over the cut would have to talk over whatever is heard in the new shot.
    run('add_clip', { assetId: 'voice', at: 2 });
    expect(settings('room')).toMatchObject({ audio: false });
  });

  it('is footage of the same kind only when it stays within one kind', () => {
    first = place('desk', 0);
    const second = place('window', 3);
    const picture = place('bottle', 6);
    const asked = (id: string, arrives: boolean) => nextRequest(nextFrom(getProject(), getSequence(), id, { way: 'room', seconds: 2, arrives })!, getProject().assets);
    expect(asked(first, true)).toMatchObject({ name: 'desk to window', role: 'broll', later: { inputs: ['image', 'endImage'] } });
    expect(asked(first, false)).toMatchObject({ name: 'desk, longer', role: 'talking-head', later: { inputs: ['image'], width: 1080, height: 1920 } });
    expect(asked(second, true)).toMatchObject({ name: 'window to bottle', role: 'broll' });
    expect(asked(picture, false)).toMatchObject({ name: 'bottle, longer', role: 'broll' });
  });
});

describe('where it goes', () => {
  const lay = (id: string, wish: Parameters<typeof nextFrom>[3], asset?: string) => {
    const next = nextFrom(getProject(), getSequence(), id, wish)!;
    return () => layNext(next, { ...JOB, ...(asset ? { asset: getProject().assets[asset]! } : {}) } as Parameters<typeof layNext>[1], { capability: 'image-to-video', modelId: 'm', name: 'desk to window', params: { seconds: 3 } });
  };

  it('holds its place behind the clip while it is made, and one undo takes it back', () => {
    first = place('desk', 0);
    place('window', 3);
    expect(lay(first, { way: 'room', seconds: 2, arrives: true })()).not.toBeNull();
    expect(main()).toEqual([['desk.mp4', 0, 3, 'desk'], ['desk to window', 3, 2, 'waiting'], ['window.mp4', 5, 3, 'window']]);
    undo();
    expect(main()).toEqual([['desk.mp4', 0, 3, 'desk'], ['window.mp4', 3, 3, 'window']]);
  });

  it('follows its clip, and gives up when that is gone or something else came between', () => {
    first = place('desk', 0);
    const second = place('window', 3);
    const go = lay(first, { way: 'room', seconds: 2, arrives: true });
    run('trim_clip', { clipId: first, endBy: -1, ripple: 'all' });
    expect(go()).not.toBeNull();
    expect(main().map((c) => c[1])).toEqual([0, 2, 4]);
    undo();
    run('move_clips', { clipIds: [second], by: 4 });
    expect(go()).toBeNull();
  });

  it('films the end of a transition only when the pictures are there, and tells whose they are', () => {
    first = place('desk', 0, { from: 15, to: 20 });
    const second = place('window', 5);
    run('set_transition', { clipIds: [second], type: 'dissolve', seconds: 1 });
    expect(lay(first, { way: 'blend' }, 'made')()).not.toBeNull();
    const [left, end, right] = findClip(getSequence(), first)!.track.clips;
    expect([left!.duration, end!.start, end!.assetId, right!.start]).toEqual([135, 135, 'made', 150]);
    expect(clip(second).transitionIn?.type).toBe('dissolve');
    expect(getProject().assets.made).toMatchObject({ rights: { source: 'ours' }, syntheticPerson: true });
  });
});
