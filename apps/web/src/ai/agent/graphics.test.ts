import { emptyHistory, makeAsset, makeProject, sceneParts } from '@cutroom/core';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.hoisted(() => {
  Object.assign(globalThis, { window: globalThis, addEventListener() {}, FontFace: class {}, document: { hidden: false, addEventListener() {}, querySelector: () => null, fonts: { add() {}, delete() {} } }, location: { pathname: '/p/x/edit', search: '' }, history: { pushState() {}, replaceState() {} }, localStorage: { getItem: () => null, setItem() {}, removeItem() {} } });
});
vi.mock('../../lib/events', () => ({ onServerEvent() {}, tellServer() {}, connect() {} }));
const { contactSheet } = vi.hoisted(() => ({ contactSheet: vi.fn(async (_: { frames: number[] }) => new Blob(['a picture'])) }));
vi.mock('@cutroom/engine', async (original) => ({ ...(await original<object>()), contactSheet }));

const { getProject, getSequence, run, runByName, undo, useProjectStore } = await import('../../state/project');
const { stagesOf } = await import('./graphics');
const { call, titleOf } = await import('./toolbox');
type Hands = import('./tool').Hands;

const hands = (held = false): Hands => ({
  signal: new AbortController().signal, how: { actor: 'ai' }, approve: async () => true, propose: async () => ({ yes: true }), held: () => held, startOver: () => true,
  edit: (name, input) => runByName(name, input, { actor: 'ai' }),
});
const clips = () => getSequence().tracks.flatMap((t) => t.clips);
const STEPS = {
  name: 'Two steps', at: 1, duration: 5,
  elements: [
    { name: 'Card', shape: 'rect', y: -0.1, width: 0.8, height: 0.24, fill: '#101820', radius: 40 },
    { name: 'One', text: 'Heat it up', pin: 'left', x: -0.34, y: -0.15, style: { size: 64 } },
    { name: 'Two', text: 'Wipe it clean', pin: 'left', x: -0.34, y: -0.145, at: 1.5, style: { size: 64 } },
  ],
};

beforeEach(() => {
  contactSheet.mockClear();
  const project = makeProject('Launch', 'edit');
  useProjectStore.setState({ status: 'ready', project: { ...project, assets: { ast_wide: makeAsset({ id: 'ast_wide', kind: 'video', name: 'wide.mp4', duration: 60, width: 1920, height: 1080, hasAudio: true }) } }, client: null, history: emptyHistory(), transcripts: {}, selection: [], focus: null });
  run('set_sequence', { aspect: '9:16' });
  run('add_clip', { assetId: 'ast_wide', at: 0, duration: 10 });
});

describe('make_scene', () => {
  it('builds it as one clip, says what is wrong and shows it stage by stage', async () => {
    const answer = await call('make_scene', STEPS, hands());
    const clip = clips().find((c) => c.kind === 'sequence')!;
    expect(answer).toMatchObject({ clipIds: [clip.id], at: 1, pictures: [expect.any(Blob)] });
    expect(clip).toMatchObject({ start: 30, duration: 150, name: 'Two steps', origin: 'ai' });
    expect(answer.text).toContain(`It is clip ${clip.id}, from 1.00 s to 6.00 s.`);
    expect(answer.text).toContain('"Heat it up" and "Wipe it clean" on "Two steps" are in the same place at the same time.');
    expect(answer.text).toMatch(/clear of captions and buttons between x -0\.\d\d to 0\.\d\d and y -0\.3\d to 0\.30\./);
    // At the beginning, before the second line comes, and at the end.
    expect(contactSheet.mock.calls[0]![0].frames).toEqual([39, 74, 171]);
  });

  it('corrects only what it is given, in the same clip', async () => {
    const scene = (await call('make_scene', STEPS, hands())).clipIds![0]!;
    const before = sceneParts(getProject().sequences[clips().find((c) => c.id === scene)!.sequenceId!]!);
    const answer = await call('make_scene', { scene, at: 4, elements: [{ ...STEPS.elements[2]!, y: -0.05 }] }, hands());
    const after = sceneParts(getProject().sequences[clips().find((c) => c.id === scene)!.sequenceId!]!);
    expect(answer.text).toContain('The check finds nothing wrong with it.');
    expect(answer.text).toContain('A scene that is there stays where it is.');
    expect(answer.clipIds).toEqual([scene]);
    expect([...after.keys()]).toEqual(['Card', 'One', 'Two']);
    expect(after.get('One')!.clip).toEqual(before.get('One')!.clip);
    expect(after.get('Two')!.clip.transform.y).toBe(-0.05);
    expect(clips().filter((c) => c.kind === 'sequence')).toHaveLength(1);
    await call('make_scene', { scene, remove: ['Two'] }, hands());
    expect([...sceneParts(getProject().sequences[clips().find((c) => c.id === scene)!.sequenceId!]!).keys()]).toEqual(['Card', 'One']);
    for (let i = 0; i < 3; i++) undo();
    expect(clips()).toHaveLength(1);
  });

  it('says what was wrong with the call, and changes nothing then', async () => {
    const [headline] = [{ name: 'Headline', text: 'Hello' }];
    await expect(call('make_scene', { elements: [headline] }, hands())).rejects.toThrow('A new scene needs a time');
    await expect(call('make_scene', { at: 1, elements: [{ ...headline, colour: '#ffffff' }] }, hands())).rejects.toThrow('Unrecognized key: "colour"');
    await expect(call('make_scene', { at: 1, elements: [{ ...headline, shape: 'rect' }] }, hands())).rejects.toThrow('"Headline" has text and shape.');
    await expect(call('make_scene', { at: 1, elements: [headline] }, hands(true))).rejects.toThrow('wants to see a plan');
    expect(clips()).toHaveLength(1);
    expect(titleOf('make_scene', STEPS)).toBe('Building "Two steps"');
  });
});

describe('find_numbers', () => {
  const said = 'So we asked them all again. 78 percent of people sleep better after a week. The price went from 40 dollars to 25 dollars.';
  const words = said.split(' ').map((text, i) => ({ text, start: 0.4 * i, end: 0.4 * i + 0.35 }));
  /** Each number with what is said about it, and its chart as the copilot gets it. */
  const found = async () => {
    const lines = (await call('find_numbers', {}, hands())).text.split('\n');
    return lines.flatMap((line, i) => (line.startsWith('At ') ? [{ about: line, card: JSON.parse(lines[i + 1]!) as Record<string, unknown> }] : []));
  };

  it('gives a chart for every number, and says which of them are there already', async () => {
    expect((await call('find_numbers', {}, hands())).text).toContain('Not everything that is heard here has a transcript yet');
    useProjectStore.setState({ transcripts: { ast_wide: { assetId: 'ast_wide', language: 'en', provider: 'test', words } } });
    const [share, price] = await found();
    expect(share).toMatchObject({ about: expect.stringContaining('78 percent'), card: { template: 'ring' } });
    expect(price).toMatchObject({ about: expect.stringContaining('from 40 dollars to 25 dollars'), card: { template: 'bars' } });
    expect(share!.about + price!.about).not.toContain('already');

    const { clipId } = run('add_card', share!.card as never)!.output as { clipId: string };
    const there = async () => (await found()).map(({ about }) => /Has a chart already: (\S+)\./.exec(about)?.[1]);
    expect(await there()).toEqual([clipId, undefined]);
    // It is still the same one when somebody writes something else on it, and when it comes a little later.
    run('move_clips', { clipIds: [clipId], by: 0.3 });
    expect(await there()).toEqual([clipId, undefined]);
    undo();
    run('set_card', { clipIds: [clipId], fields: { value: '4 of 5', label: 'sleep better' } });
    expect(await there()).toEqual([clipId, undefined]);
    // Somewhere else it says nothing about this moment.
    run('move_clips', { clipIds: [clipId], to: 9 });
    expect(await there()).toEqual([undefined, undefined]);
  });
});

describe('sign_off', () => {
  it('names what closes the video, also when that is left to the app', () => {
    expect([titleOf('sign_off', { way: 'calm' }), titleOf('sign_off', { way: 'calm', arrives: 'cover' })]).toEqual([expect.stringMatching(/^Ending with the logo: /), expect.stringMatching(/^Ending with the cover: /)]);
    run('add_assets', { assets: [makeAsset({ id: 'ast_cover', kind: 'image', name: 'cover.png', width: 1400, height: 1400 })], bins: [] });
    run('set_brand', { show: { name: 'Night Shift', by: 'Mara', artAssetId: 'ast_cover' } });
    expect(titleOf('sign_off', { way: 'calm' })).toMatch(/^Ending with the cover: /);
  });
});

describe('when to look at what builds itself up', () => {
  it('waits until everything of a stage has arrived', () => {
    expect(stagesOf([0, 5], 5)).toEqual([0.3, 4.7]);
    expect(stagesOf([0, 0.2, 0.4, 0.6, 3, 5], 5)).toEqual([0.3, 2.95, 4.7]);
    expect(stagesOf([0, 0.5, 2], 2)).toEqual([0.45, 1.7]);
  });

  it('chooses from many, and never leaves out the end', () => {
    const all = stagesOf(Array.from({ length: 20 }, (_, i) => i), 20);
    expect(all).toHaveLength(6);
    expect([all[0], all.at(-1)]).toEqual([0.3, 19.7]);
  });

  it('manages with something very short', () => {
    expect(stagesOf([0], 0.5)).toEqual([0.2]);
  });
});
