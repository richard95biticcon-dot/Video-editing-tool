import type { Clip, Job, ModelInfo } from '@cutroom/core';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Made } from '../ai/generate';

vi.hoisted(() => {
  Object.assign(globalThis, { window: globalThis, addEventListener() {}, FontFace: class {}, document: { hidden: false, addEventListener() {}, querySelector: () => null, fonts: { add() {}, delete() {} } }, location: { pathname: '/p/x/edit', search: '' }, history: { pushState() {}, replaceState() {} }, localStorage: { getItem: () => null, setItem() {}, removeItem() {} } });
});
vi.mock('../lib/events', () => ({ onServerEvent() {}, tellServer() {}, connect() {} }));

const { emptyHistory, findClip, makeAsset, makeProject } = await import('@cutroom/core');
const { useApp } = await import('../state/app');
const { beginGesture, finishGesture, getProject, getSequence, run, settleJob, undo, useProjectStore } = await import('../state/project');
const { chooseTake, chooseWhole, giveVersion, joinVersions } = await import('./clip');

const video = (id: string, fields: object = {}) => makeAsset({ id, kind: 'video', name: `${id}.mp4`, duration: 8, width: 1080, height: 1920, status: 'ready', hasAudio: true, ...fields });
const ordered = (id: string, jobId: string) => video(id, { status: 'processing', duration: 0, ai: { provider: 'x', model: 'x/one', capability: 'text-to-video', prompt: 'A cup of coffee', jobId } });
const FILES = [video('talk'), video('other'), video('sharper'), video('piece', { duration: 3 }), video('across', { width: 1920, height: 1080 }), video('painted', { duration: 3 }), ordered('one', 'job_1'), ordered('two', 'job_2')];

beforeEach(() => {
  const project = makeProject('Test', 'edit', { assets: Object.fromEntries(FILES.map((f) => [f.id, f])) });
  useProjectStore.setState({ status: 'ready', project, history: emptyHistory(), transcripts: {}, selection: [] });
  useApp.setState({ jobs: {} });
});
const clip = (id: string): Clip => findClip(getSequence(), id)!.clip;
const place = (assetId: string): string => run('add_clip', { assetId, at: 0, from: 2, to: 5 })!.output.clipId;
const takes = (id: string) => clip(id).takes?.map((t) => t.assetId);

describe('a version that was made for a clip', () => {
  it('goes in, and stays with the clip when that is taken back', () => {
    const id = place('talk');
    expect(giveVersion(id, 'talk', 'sharper')).toBe('shown');
    expect([clip(id).assetId, clip(id).sourceIn, takes(id)]).toEqual(['sharper', 2, ['talk', 'sharper']]);
    undo();
    expect([clip(id).assetId, clip(id).sourceIn, takes(id)]).toEqual(['talk', 2, ['talk', 'sharper']]);
    // What only the seconds that are seen were sent for begins with them.
    expect(giveVersion(id, 'talk', 'piece')).toBe('shown');
    expect([clip(id).assetId, clip(id).sourceIn, takes(id)]).toEqual(['piece', 0, ['talk', 'sharper', 'piece']]);
  });

  it('leaves alone what was chosen in the meantime', () => {
    const id = place('talk');
    run('keep_take', { assetId: 'other', clipIds: [id] });
    expect(giveVersion(id, 'talk', 'sharper')).toBe('kept');
    expect([clip(id).assetId, takes(id)]).toEqual(['other', ['talk', 'other', 'sharper']]);
  });

  it('does not go into a clip that is gone or shows something else', () => {
    const id = place('talk');
    run('replace_media', { clipIds: [id], assetId: 'other' });
    expect(giveVersion(id, 'talk', 'sharper')).toBeNull();
    run('delete_clips', { clipIds: [id] });
    expect(giveVersion(id, 'other', 'sharper')).toBeNull();
  });
});

describe('a clip on a timeline that is not open', () => {
  it('gets its version there, and the other timeline stays open', () => {
    const id = place('across');
    run('set_clip', { clipIds: [id], fit: 'cover', x: 0.1 });
    const { id: first } = getSequence();
    run('create_sequence', { name: 'Other', aspect: '1:1', activate: true });
    const there = () => findClip(getProject().sequences[first]!, id)!.clip;
    expect(giveVersion(id, 'across', 'painted', { whole: true })).toBe('shown');
    expect([there().assetId, there().transform.x, getSequence().name]).toEqual(['painted', 0, 'Other']);
    chooseTake(id, 'across');
    expect([there().assetId, getSequence().name]).toEqual(['across', 'Other']);
  });
});

describe('a version that was painted to fill the frame', () => {
  /** A film that lies across an upright frame: closer, off the middle, cut and moving. */
  const across = (): string => {
    const id = place('across');
    run('set_clip', { clipIds: [id], fit: 'cover', x: 0.1, scale: 1.4, crop: { left: 0.2 } });
    run('set_keyframes', { clipId: id, path: 'transform.scale', keys: [{ t: 0, v: 1.4 }, { t: 2, v: 2 }] });
    run('set_keyframes', { clipId: id, path: 'opacity', keys: [{ t: 0, v: 0 }, { t: 1, v: 1 }] });
    return id;
  };
  const lies = (id: string) => [clip(id).assetId, clip(id).transform.x, clip(id).transform.scale, clip(id).crop.left, Object.keys(clip(id).keyframes).sort()];
  const BEFORE = ['across', 0.1, 1.4, 0.2, ['opacity', 'transform.scale']];
  const WHOLE = ['painted', 0, 1, 0, ['opacity']];

  it('is seen whole, and one step takes it back', () => {
    const id = across();
    expect(lies(id)).toEqual(BEFORE);
    expect(giveVersion(id, 'across', 'painted', { whole: true })).toBe('shown');
    expect(lies(id)).toEqual(WHOLE);
    undo();
    expect([lies(id), takes(id)]).toEqual([BEFORE, ['across', 'painted']]);
    expect(chooseWhole(id, 'painted')).toBe(true);
    expect(lies(id)).toEqual(WHOLE);
  });

  it('is taken back with everything else the copilot did', () => {
    const id = across();
    giveVersion(id, 'across', 'painted', { whole: true, group: 'reply', groupTitle: 'Fill the frame' });
    run('set_clip', { clipIds: [id], radius: 20 }, { group: 'reply', groupTitle: 'Fill the frame' });
    expect(lies(id)).toEqual(WHOLE);
    undo();
    expect([lies(id), takes(id)]).toEqual([BEFORE, ['across', 'painted']]);
  });

  it('leaves the frame alone when somebody chose another take', () => {
    const id = across();
    run('keep_take', { assetId: 'other', clipIds: [id] });
    expect(giveVersion(id, 'across', 'painted', { whole: true })).toBe('kept');
    expect(lies(id)).toEqual(['other', ...BEFORE.slice(1)]);
  });
});

describe('several versions that were ordered at once', () => {
  const made = (jobId: string, assetId: string): Made => {
    const asset = getProject().assets[assetId]!;
    return { jobId, asset, estimate: { model: {} as ModelInfo, usd: 0, explain: '' }, done: Promise.resolve(asset), all: Promise.resolve([asset]) };
  };
  const job = (id: string, status: Job['status'], assetId?: string) => ({ id, status, kind: 'generate', projectId: getProject().id, title: id, ...(assetId ? { assetId } : {}) }) as unknown as Job;
  const finish = (id: string, assetId: string) => {
    useProjectStore.setState(({ project }) => ({ project: { ...project!, assets: { ...project!.assets, [assetId]: { ...project!.assets[assetId]!, status: 'ready', duration: 6 } } } }));
    const news = job(id, 'done', assetId);
    useApp.setState((s) => ({ jobs: { ...s.jobs, [id]: news } }));
    settleJob(news);
  };
  const waiting = (): string => {
    const id = run('add_placeholder', { kind: 'video', at: 0, duration: 4, jobId: 'job_1', name: 'Coffee' })!.output.clipId;
    joinVersions(id, [made('job_1', 'one'), made('job_2', 'two')]);
    return id;
  };

  it('stay with the clip that keeps their place', () => {
    const id = waiting();
    expect(takes(id)).toEqual(['one', 'two']);
    finish('job_1', 'one');
    expect([clip(id).assetId, clip(id).pendingJobId]).toEqual(['one', undefined]);
    finish('job_2', 'two');
    expect(run('next_take', { clipIds: [id] })!.output.switched).toMatchObject([{ assetId: 'two', take: 2, of: 2 }]);
  });

  it('gives the place to one that is ready when the first could not be made', () => {
    const id = waiting();
    finish('job_2', 'two');
    expect(clip(id).pendingJobId).toBe('job_1');
    settleJob(job('job_1', 'failed'));
    expect([clip(id).assetId, clip(id).pendingJobId]).toEqual(['two', undefined]);
  });

  it('takes one that comes later when the first could not be made, and never disturbs a drag', () => {
    const id = waiting();
    settleJob(job('job_1', 'failed'));
    expect([clip(id).assetId, clip(id).pendingJobId]).toEqual([undefined, 'job_2']);
    beginGesture();
    finish('job_2', 'two');
    expect(clip(id).pendingJobId).toBe('job_2');
    finishGesture();
    expect([clip(id).assetId, clip(id).pendingJobId]).toEqual(['two', undefined]);
  });
});
