import type { Asset, TranscriptWord } from '@cutroom/core';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.hoisted(() => {
  Object.assign(globalThis, { window: globalThis, addEventListener() {}, FontFace: class {}, document: { hidden: false, addEventListener() {}, querySelector: () => null, fonts: { add() {}, delete() {} } }, location: { pathname: '/p/x/ads', search: '' }, history: { pushState() {}, replaceState() {} }, localStorage: { getItem: () => null, setItem() {}, removeItem() {} } });
});
vi.mock('../../lib/events', () => ({ onServerEvent() {}, tellServer() {}, connect() {} }));
const [askForStructure, ensureTranscripts, measure] = vi.hoisted(() => [vi.fn(), vi.fn(), vi.fn()]);
vi.mock('./writer/structure', () => ({ askForStructure }));
vi.mock('../../ai/actions', async (load) => ({ ...(await load<object>()), ensureTranscripts, measure }));

const { emptyHistory, makeAsset, makeProject } = await import('@cutroom/core');
const { ROLE_CRAFT } = await import('@cutroom/core/marketing');
const { getProject, undo, useProjectStore } = await import('../../state/project');
const { borrowStructure, setRole, useDoubts } = await import('./borrow');

const words: TranscriptWord[] = 'Stop scrubbing your pan. Eggs stick every single morning. Then I found this one. Just watch it slide. Tap below and try it at home.'
  .split(' ').map((text, i) => ({ text, start: i * 0.6, end: i * 0.6 + 0.5 }));
const video = (id: string, fields: Partial<Asset> = {}) => makeAsset({ id, kind: 'video', name: `${id}.mp4`, duration: 17, width: 1080, height: 1920, status: 'ready', hasAudio: true, scenes: [2.4, 5.4], ...fields });

beforeEach(() => {
  vi.clearAllMocks();
  ensureTranscripts.mockResolvedValue(true);
  const files = [video('theirs'), video('raw', { scenes: undefined as never }), video('lecture', { duration: 900 }), makeAsset({ id: 'song', kind: 'audio', name: 'song.mp3', duration: 20, status: 'ready' })];
  const project = makeProject('Test', 'ad', { assets: Object.fromEntries(files.map((f) => [f.id, f])) });
  useProjectStore.setState({ status: 'ready', project, history: emptyHistory(), transcripts: { theirs: { assetId: 'theirs', language: 'en-US', words } as never }, selection: [] });
  measure.mockImplementation(async (id: string) => ({ ...getProject().assets[id], scenes: [4] }));
});
const structures = () => getProject().ad.structures ?? [];

describe('taking over how an ad is built', () => {
  it('works without Claude, says how sure it is, and is one step', async () => {
    const found = await borrowStructure('theirs', { by: 'library' });
    expect(structures()).toHaveLength(1);
    expect(structures()[0]).toMatchObject({ id: found!.structureId, from: { assetId: 'theirs', seconds: 17 } });
    expect(structures()[0]!.beats.map((b) => b.role)).toEqual(['hook', 'problem', 'turn', 'demo', 'cta']);
    expect(found!.doubt).toMatch(/Check/);
    expect(useDoubts.getState()[found!.structureId]).toBe(found!.doubt);
    expect(getProject().assets.theirs!.role).toBe('reference');
    undo();
    expect(structures()).toEqual([]);
    expect(getProject().assets.theirs!.role).toBeUndefined();
  });

  it('takes what Claude has read, and its own guess when that is one beat', async () => {
    const beat = { role: 'hook', seconds: 5, counted: { shots: 1, words: 4 }, name: 'An order', goal: '', vo: '', overlay: '', shots: [] };
    askForStructure.mockResolvedValue({ name: 'Order and answer', beats: [beat, { ...beat, role: 'demo', seconds: 12, name: 'The answer' }] });
    const found = await borrowStructure('theirs', { by: 'claude' });
    expect(found!.doubt).toBeNull();
    expect(structures()[0]).toMatchObject({ name: 'Order and answer', beats: [{ name: 'An order', goal: ROLE_CRAFT.hook.goal }, { name: 'The answer' }] });
    askForStructure.mockResolvedValue({ beats: [beat] });
    expect((await borrowStructure('theirs', { by: 'claude' }))!.doubt).toBeTruthy();
    expect(structures()[0]!.beats).toHaveLength(5);
  });

  it('says that it understood no word when the ad is not in English', async () => {
    useProjectStore.setState({ transcripts: { theirs: { assetId: 'theirs', language: 'de', words } as never } });
    expect((await borrowStructure('theirs', { by: 'library' }))!.doubt).toMatch(/not in English/);
    useProjectStore.setState({ transcripts: {} });
    expect((await borrowStructure('raw', { by: 'library' }))!.doubt).toMatch(/Nobody speaks/);
    expect(measure).toHaveBeenCalledWith('raw', ['scenes'], undefined);
  });

  it('keeps nothing when the price was too high, and refuses what is no ad', async () => {
    ensureTranscripts.mockResolvedValue(false);
    expect(await borrowStructure('theirs', { by: 'library' })).toBeNull();
    expect(structures()).toEqual([]);
    await expect(borrowStructure('lecture', { by: 'library' })).rejects.toThrow(/15:00/);
    await expect(borrowStructure('song', { by: 'library' })).rejects.toThrow(/video/);
  });
});

describe('putting a beat right', () => {
  it('changes what came with its role, and leaves what was read', async () => {
    const beat = { role: 'hook', seconds: 5, counted: { shots: 1, words: 4 }, name: '', goal: '', vo: '', overlay: '', shots: [] };
    askForStructure.mockResolvedValue({ name: 'Two parts', beats: [beat, { ...beat, role: 'proof', seconds: 12, goal: 'Shows it once more.' }] });
    await borrowStructure('theirs', { by: 'claude' });
    setRole(structures()[0]!, 1, 'demo');
    expect(structures()).toHaveLength(1);
    expect(structures()[0]).toMatchObject({ name: 'Two parts', from: { assetId: 'theirs', seconds: 17 } });
    expect(structures()[0]!.beats[1]).toEqual({ role: 'demo', ...ROLE_CRAFT.demo, goal: 'Shows it once more.', share: 12 / 17, counted: { shots: 1, words: 4 } });
  });
});
