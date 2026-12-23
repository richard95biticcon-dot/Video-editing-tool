import { allClips, makeAsset, makeProject, runCommand, type Asset, type Clip, type Project } from '@cutroom/core';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const read = vi.hoisted(() => {
  Object.assign(globalThis, { window: globalThis, addEventListener() {}, FontFace: class {}, document: { hidden: false, addEventListener() {}, querySelector: () => null, fonts: { add() {}, delete() {} } }, location: { pathname: '/', search: '' }, localStorage: { getItem: () => null, setItem() {}, removeItem() {} } });
  return { files: [] as string[] };
});
vi.mock('../../lib/events', () => ({ onServerEvent() {}, tellServer() {}, connect() {} }));
/** Every file is a grey ramp, so nothing has to be drawn. */
vi.mock('../../ai/frames', () => ({ pixelsOf: async ({ id }: Asset) => {
  read.files.push(id);
  return [{ data: Uint8ClampedArray.from({ length: 1600 }, (_, i) => (i % 4 === 3 ? 255 : 40 + Math.floor(i / 4) / 4)), width: 20, height: 20 }];
} }));
vi.mock('@cutroom/engine', async (original) => ({ ...(await original<object>()), renderPixels: async () => [{ data: new Uint8ClampedArray(1600).fill(255), width: 20, height: 20 }], renderStills: async () => [new Blob(['png'])] }));

const { api } = await import('../../lib/api');
const { getProject, getSequence, undo, useProjectStore } = await import('../../state/project');
const { seek } = await import('../../state/transport');
const { keepFrame } = await import('../preview/still');
const { matchable, matchToStill } = await import('./match');
const { closeStills, flipStill, keepStill, openStills, setLine, stillIn, useStills } = await import('./store');

const picture = (id: string, createdAt: number, fields: Partial<Asset> = {}) => makeAsset({ id, kind: 'image', name: `${id}.png`, width: 1080, height: 1920, createdAt, ...fields });
const open = (project: Project): void => useProjectStore.setState({ project, client: null, selection: [] });
const state = () => useStills.getState();
const TONES = { tones: [0.3, 0.35, 0.4, 0.5, 0.6, 0.7, 0.8, 0.85, 0.9], casts: [[0, 0], [0, 0], [0, 0]] as [number, number][], colour: 0.1 };

const clipOf = (kind: Clip['kind']): Clip => allClips(getSequence()).find(({ clip }) => clip.kind === kind)!.clip;

beforeEach(() => {
  let project = makeProject('Kettle', 'edit', { assets: {
    ast_shot: makeAsset({ id: 'ast_shot', kind: 'video', name: 'shot.mp4', duration: 20, width: 1080, height: 1920, hasVideo: true }),
    ast_song: makeAsset({ id: 'ast_song', kind: 'audio', name: 'song.mp3', duration: 20, hasAudio: true }),
    old: picture('old', 1, { still: { colors: TONES } }), plain: picture('plain', 2), late: picture('late', 3, { still: {} }),
  } });
  for (const [name, input] of [['add_clip', { assetId: 'ast_shot', at: 0, duration: 4 }], ['add_text', { text: 'Half the price', at: 0, duration: 2 }], ['add_clip', { assetId: 'ast_song', at: 0, duration: 8 }]] as const) project = runCommand(project, name, input).project;
  open(project);
  closeStills();
  useStills.setState({ assetId: null, on: true });
  read.files.length = 0;
});
const kindsOf = (clips: ReturnType<typeof matchable>) => clips.map((c) => c.kind);

describe('what is compared', () => {
  it('is the newest still, until somebody chooses another picture', () => {
    expect(stillIn(getProject(), null)?.id).toBe('late');
    expect(stillIn(getProject(), 'plain')?.id).toBe('plain');
    expect(stillIn(getProject(), 'deleted')?.id).toBe('late');
    expect(stillIn({ assets: {} }, null)).toBeUndefined();
  });
  it('opens with the key, and then comes and goes while the row stays', () => {
    flipStill();
    expect(state()).toMatchObject({ open: true, on: true, assetId: 'late' });
    flipStill();
    expect(state()).toMatchObject({ open: true, on: false });
    flipStill();
    expect(state()).toMatchObject({ open: true, on: true });
    flipStill();
    closeStills();
    flipStill();
    expect(state()).toMatchObject({ open: true, on: true });
  });
  it('stays the same when a newer frame is kept', async () => {
    openStills();
    vi.spyOn(api, 'upload').mockResolvedValue({ assets: [picture('new', 9)], bins: [], skipped: [] });
    await keepFrame(12);
    expect(stillIn(getProject(), state().assetId)?.id).toBe('late');
    expect(stillIn(getProject(), null)?.id).toBe('new');
  });
  it('goes on to the next one when the still is taken out, which can be undone', () => {
    openStills('late');
    keepStill('late', false);
    expect(getProject().assets.late!.still).toBeUndefined();
    expect(state().assetId).toBe('old');
    undo();
    expect(getProject().assets.late!.still).toEqual({});
    keepStill('plain', true);
    expect(state()).toMatchObject({ on: true, assetId: 'plain' });
  });
  it('is gone with the project it belongs to', () => {
    openStills('old');
    setLine(7);
    expect(state().line).toBe(1);
    open(makeProject('Another client', 'edit'));
    expect(state()).toEqual(useStills.getInitialState());
  });
});

describe('a kept frame', () => {
  it('knows its place and what its footage measured, and is no footage itself', async () => {
    const upload = vi.spyOn(api, 'upload').mockResolvedValue({ assets: [picture('new', 9)], bins: [], skipped: [] });
    await keepFrame(45);
    expect(upload).toHaveBeenLastCalledWith(getProject().id, expect.any(Blob), 'Sequence 1 00-00-01-15.png', { role: 'reference' });
    expect(getProject().assets.new!.still).toMatchObject({ sequenceId: getSequence().id, frame: 45, colors: { colour: 0 } });
  });
  it('never lands in a project that was opened while it was being saved', async () => {
    let done = (_: { assets: Asset[]; bins: []; skipped: [] }): void => {};
    vi.spyOn(api, 'upload').mockReturnValue(new Promise((resolve) => (done = resolve)));
    const saving = keepFrame(45);
    await vi.waitFor(() => expect(api.upload).toHaveBeenCalled());
    const other = makeProject('Another client', 'edit');
    open(other);
    done({ assets: [picture('new', 9)], bins: [], skipped: [] });
    expect(await saving).toBeNull();
    expect(getProject()).toBe(other);
  });
});

describe('matching to a still', () => {
  it('works on the selected shots, or on the one that is seen', () => {
    const seq = getSequence();
    expect(kindsOf(matchable(seq, 0, []))).toEqual(['video']);
    expect(kindsOf(matchable(seq, 0, [clipOf('text').id, clipOf('video').id, clipOf('audio').id]))).toEqual(['video']);
    expect(kindsOf(matchable(seq, 0, [clipOf('text').id]))).toEqual([]);
    // Only the song goes on there.
    expect(kindsOf(matchable(seq, 200, []))).toEqual([]);
  });
  it('goes by what the footage measured, not by the picture with its titles, and is one step back', async () => {
    seek(0);
    openStills('old');
    const before = clipOf('video').color;
    await matchToStill();
    expect(read.files).toEqual(['ast_shot']);
    expect(clipOf('video').color.exposure).toBeGreaterThan(0.1);
    undo();
    expect(clipOf('video').color).toEqual(before);
    openStills('plain');
    await matchToStill();
    expect(read.files).toContain('plain');
  });
});
