import { emptyHistory, makeAsset, makeProject, type Asset, type FlatSighting, type Range } from '@cutroom/core';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.hoisted(() => {
  // Just enough of a browser for the parts that listen to the window when they are loaded.
  Object.assign(globalThis, { window: globalThis, addEventListener() {}, document: { hidden: false, addEventListener() {} }, location: { pathname: '/', search: '' }, history: { pushState() {}, replaceState() {} } });
});
vi.mock('../lib/events', () => ({ onServerEvent() {}, tellServer() {}, connect() {} }));
vi.mock('../state/tasks', () => ({ runTask: (_: object, work: (w: object) => unknown) => ({ done: Promise.resolve(work({ progress() {} })) }) }));

/** The phone in the film, from the top left clockwise, as fractions of the film's own picture. It goes to the right by a tenth of it in every second. */
const phone = (t: number): number[] => [0.3, 0.2, 0.4, 0.25, 0.41, 0.7, 0.29, 0.65].map((v, i) => (i % 2 ? v : v + 0.1 * t));
const seen = vi.hoisted(() => ({ mark: undefined as unknown, sides: [true, true, true, true] }));
vi.mock('../local', () => ({
  followFlatThing: (_: Asset, mark: FlatSighting, { start, end }: Range) => {
    seen.mark = mark;
    return Promise.resolve({ runs: [Array.from({ length: Math.round((end - start) * 30) }, (_, i) => ({ t: start + i / 30, at: phone(start + i / 30) }))], lost: [], unsure: [] });
  },
  snapToEdges: (_: Asset, mark: FlatSighting) => {
    seen.mark = mark;
    // The picture that is on screen at that time began a little earlier.
    return Promise.resolve({ at: phone(Math.floor(mark.t * 30) / 30), sides: seen.sides });
  },
  followThing() {}, followFaces() {}, measureShake() {}, findFaces() {}, facePictures() {}, cameraIn() {},
}));

const { useProjectStore, getSequence, run } = await import('../state/project');
const { cornersAt, followSurface, groundOf, layAbove, layDown, letGo, snapCorners } = await import('./surfaces');
const { seeingTools } = await import('./agent/seeing');
const { allClips, findClip, isFollowed } = await import('@cutroom/core');

const clip = (id: string) => findClip(getSequence(), id)!.clip;
const there = (id: string) => allClips(getSequence()).find((c) => c.clip.id === id)!;
/** Where the corners are on the frame, as fractions from the top left. The film fills it. */
const placed = (id: string, frame: number) => cornersAt(there(id), frame)!.flatMap(({ x, y }) => [x + 0.5, y + 0.5]);
const close = (a: readonly number[], b: readonly number[]) => a.forEach((v, i) => expect(v).toBeCloseTo(b[i]!, 3));
let shot = '';

beforeEach(() => {
  const assets = {
    ast_film: makeAsset({ id: 'ast_film', kind: 'video', name: 'hands.mp4', duration: 10, width: 1920, height: 1080, fps: 30 }),
    ast_app: makeAsset({ id: 'ast_app', kind: 'image', name: 'app.png', width: 1080, height: 2340 }),
    ast_demo: makeAsset({ id: 'ast_demo', kind: 'video', name: 'demo.mp4', duration: 2, width: 1080, height: 2340, fps: 60 }),
  };
  seen.sides = [true, true, true, true];
  useProjectStore.setState({ status: 'ready', project: makeProject('Launch', 'edit', { assets }), history: emptyHistory(), transcripts: {}, selection: [], focus: null });
  run('set_sequence', { width: 1920, height: 1080, fps: 30 }, { strict: true });
  shot = run('add_clip', { assetId: 'ast_film', at: 2, from: 0, to: 4 }, { strict: true })!.output.clipId;
});

describe('putting something on a screen in some footage', () => {
  it('goes right above it for as long as it is seen, in one step', () => {
    const steps = () => useProjectStore.getState().history.past.length;
    const before = steps();
    const app = layAbove(shot, 'ast_app')!;
    expect(steps()).toBe(before + 1);
    expect(clip(app)).toMatchObject({ start: 60, duration: 120, surface: { aspect: expect.closeTo(1080 / 2340, 3) } });
    const [left, top, , , right, bottom] = placed(app, 60);
    expect([(left! + right!) / 2, (top! + bottom!) / 2]).toEqual([expect.closeTo(0.5, 6), expect.closeTo(0.5, 6)]);
    expect(groundOf(app, 60)?.clip.id).toBe(shot);
  });

  it('takes a track of its own between two that are taken, and is as long as it can be', () => {
    run('add_clip', { assetId: 'ast_app', at: 3, duration: 1, role: 'broll' }, { strict: true });
    const demo = layAbove(shot, 'ast_demo')!;
    const order = getSequence().tracks.filter((t) => t.kind === 'video' && t.clips.length).map((t) => t.clips.map((c) => c.name).join());
    expect(order).toEqual(['hands.mp4', 'demo.mp4', 'app.png']);
    expect(clip(demo)).toMatchObject({ duration: 60, audio: { muted: true } });
  });
});

describe('staying on it', () => {
  it('is where it was marked at that moment, and where the thing goes after it', async () => {
    const app = layAbove(shot, 'ast_app')!;
    expect(await snapCorners(app, 90)).toEqual([true, true, true, true]);
    close(placed(app, 90), phone(1));
    const done = await followSurface(app, 90);
    expect(done).toMatchObject({ clipIds: [app], from: 2, to: 6, lost: [] });
    close((seen.mark as FlatSighting).at, phone(1));
    for (const frame of [60, 90, 131, 179]) close(placed(app, frame), phone((frame - 60) / 30));
    letGo(app, 120);
    expect(isFollowed(clip(app).keyframes['surface.corners.0.x'])).toBe(false);
    close(placed(app, 70), phone(2));
  });

  it('keeps left and right apart in footage that is shown mirrored', async () => {
    run('set_clip', { clipIds: [shot], flipX: true }, { strict: true });
    const app = layAbove(shot, 'ast_app')!;
    seen.sides = [true, false, true, true];
    // The right side in the film is the left one in the picture.
    expect(await snapCorners(app, 90)).toEqual([true, true, true, false]);
    const mirrored = (at: readonly number[]) => [1, 0, 3, 2].flatMap((i) => [1 - at[i * 2]!, at[i * 2 + 1]!]);
    close(placed(app, 90), mirrored(phone(1)));
    await followSurface(app, 90);
    for (const frame of [60, 131]) close(placed(app, frame), mirrored(phone((frame - 60) / 30)));
  });

  it('needs something under it', async () => {
    const alone = run('add_clip', { assetId: 'ast_app', at: 8, duration: 1, role: 'broll' }, { strict: true })!.output.clipId;
    layDown(alone, 0.46);
    expect(groundOf(alone, 245)).toBeNull();
    await expect(snapCorners(alone, 245)).rejects.toThrow('no video or picture under it');
  });
});

describe('the copilot', () => {
  const lay = seeingTools.find((t) => t.name === 'lay_on_thing')!;
  const corners = { topLeft: { x: -0.11, y: -0.3 }, topRight: { x: 0.01, y: -0.25 }, bottomRight: { x: 0.01, y: 0.21 }, bottomLeft: { x: -0.11, y: 0.15 } };
  const work = { how: { group: 'reply', groupTitle: 'Reply', strict: true }, signal: new AbortController().signal } as never;

  it('says what was found and gives the screen its shape', async () => {
    const app = run('add_clip', { assetId: 'ast_app', at: 2, duration: 4, role: 'broll' }, { strict: true })!.output.clipId;
    seen.sides = [true, true, false, true];
    const said = (await lay.run(lay.input.parse({ clipId: app, at: 3, ...corners, aspect: 0.46, radius: 130, keep: 'shine' }), work)) as { text: string };
    expect(said.text).toMatch(/^No clear edge on the bottom.* It stays on it from 2\.00 s to 6\.00 s\./);
    expect(clip(app)).toMatchObject({ radius: 130, blend: 'screen', surface: { aspect: 0.46 } });
    close(placed(app, 131), phone((131 - 60) / 30));
  });

  it('names a moment that makes sense when it was given a wrong one', async () => {
    const app = run('add_clip', { assetId: 'ast_app', at: 2, duration: 4, role: 'broll' }, { strict: true })!.output.clipId;
    await expect(lay.run(lay.input.parse({ clipId: app, at: 9, ...corners }), work)).rejects.toThrow('from 2.00 s to 6.00 s');
  });
});
