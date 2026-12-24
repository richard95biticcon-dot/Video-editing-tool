import { emptyHistory, makeAsset, makeProject, type Asset, type Transcript } from '@cutroom/core';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.hoisted(() => {
  // Just enough of a browser for the parts that listen to the window when they are loaded.
  Object.assign(globalThis, {
    window: globalThis, addEventListener() {}, document: { hidden: false, addEventListener() {} }, location: { pathname: '/', search: '' }, history: { pushState() {}, replaceState() {} },
    localStorage: { getItem: () => null, setItem() {}, removeItem() {} },
  });
});
vi.mock('../../../lib/events', () => ({ onServerEvent() {}, tellServer() {}, connect() {} }));

const { useApp } = await import('../../../state/app');
const { getProject, run, undo, useProjectStore } = await import('../../../state/project');
const { isUsed, lacksTakes, putTakes, recordings, useListening } = await import('./recorded');
const { cardOfBeat, cardOfHook, findCard, onlyRead } = await import('./card');

const heard = (assetId: string, ...lines: [number, string][]): Transcript =>
  ({ assetId, language: 'en', provider: 'test', words: lines.flatMap(([at, line]) => line.split(' ').map((text, i) => ({ text, start: at + i * 0.25, end: at + i * 0.25 + 0.2 }))) });
const file = (id: string, more: Partial<Asset> = {}): Asset => makeAsset({ id, kind: 'video', name: `${id}.mp4`, status: 'ready', duration: 60, hasAudio: true, role: 'talking-head', ...more });

const LINES = ['Your egg sticks to the pan again.', 'This pan lets go of everything.', 'Nobody has said this one yet.'];
const TAKES = heard('ast_a', [2, LINES[0]!], [6, LINES[1]!], [12, 'This um pan lets go of everything.']);

function open(assets: Asset[], transcripts: Transcript[], lines = LINES): void {
  const project = { ...makeProject('Test', 'ad'), assets: Object.fromEntries(assets.map((a) => [a.id, a])) };
  useProjectStore.setState({ status: 'ready', project, history: emptyHistory(), transcripts: Object.fromEntries(transcripts.map((t) => [t.assetId, t])) });
  run('add_script', { title: 'A', beats: lines.map((vo, i) => ({ role: i ? 'demo' : 'problem', name: `Beat ${i + 1}`, vo, seconds: 3 })) });
  useApp.setState({ toasts: [] });
}
const beats = () => getProject().ad.scripts[0]!.beats;
const said = () => useApp.getState().toasts.at(-1);

describe('finding takes from the storyboard', () => {
  beforeEach(() => void useListening.setState({ open: false }));

  it('puts them on the cards in one step and says which line is missing', () => {
    open([file('ast_a')], [TAKES]);
    putTakes();
    expect(beats().map((b) => b.assetId)).toEqual(['ast_a', 'ast_a', null]);
    expect(said()).toMatchObject({ title: '2 lines have their take.', detail: 'Not found: Beat 3. Other takes of a line are listed when you open its card.' });
    undo();
    expect(beats().map((b) => b.assetId)).toEqual([null, null, null]);
  });

  it('leaves a take alone that was chosen by hand', () => {
    open([file('ast_a')], [TAKES]);
    putTakes();
    run('set_beat', { scriptId: getProject().ad.scripts[0]!.id, beatId: beats()[1]!.id, sourceIn: 11.92, sourceOut: 14 });
    putTakes();
    expect(beats()[1]!.sourceIn).toBe(11.92);
    expect(said()).toMatchObject({ title: 'Every line that was recorded has its take already.' });
    expect(said()!.action).toBeUndefined();
  });

  it('keeps a voice, names its line, and gives it the take only when asked', () => {
    open([file('ast_a'), file('ast_v', { kind: 'audio', role: 'voiceover', duration: 3, ai: { provider: 'test', model: 'test', capability: 'voiceover', createdAt: 1 } as never })], [TAKES]);
    run('set_beat', { scriptId: getProject().ad.scripts[0]!.id, beatId: beats()[0]!.id, voAssetId: 'ast_v' });
    putTakes();
    expect(beats().map((b) => b.voAssetId)).toEqual(['ast_v', 'ast_a', null]);
    expect(said()).toMatchObject({ detail: expect.stringContaining('Beat 1 keeps the voice it has.'), action: { label: 'Use the take there too' } });
    said()!.action!.run();
    expect(beats().map((b) => b.voAssetId)).toEqual(['ast_a', 'ast_a', null]);
    expect(isUsed(cardOfBeat(getProject().ad.scripts[0]!, beats()[0]!), { assetId: 'ast_a', start: 1.92, end: 4, text: '', fit: 1, why: '' })).toBe(true);
  });

  it('asks to listen first when no recording has its words, and offers it for the rest', () => {
    open([file('ast_a')], []);
    putTakes();
    expect(useListening.getState().open).toBe(true);
    open([file('ast_a'), file('ast_b')], [TAKES]);
    putTakes();
    expect(said()!.action!.label).toBe('Listen to 1 more recording');
  });
});

it('says what is missing before anything can be found', () => {
  open([], []);
  const { project, transcripts } = useProjectStore.getState();
  expect(lacksTakes(project!, transcripts, null)).toContain('Nobody says anything');
  expect(lacksTakes({ ...project!, ad: { ...project!.ad, scripts: [] } }, transcripts, null)).toContain('Write the script first');
  open([file('ast_a')], []);
  expect(lacksTakes(getProject(), {}, null)).toBeNull();
});

it('asks nobody to pay for listening to b-roll, to music or to silence', () => {
  const assets = [file('ast_a'), file('ast_b', { role: 'broll' }), file('ast_m', { kind: 'audio', role: 'music' }), file('ast_q', { silences: [[0, 60]] }), file('ast_p', { status: 'processing' })];
  expect(recordings(Object.fromEntries(assets.map((a) => [a.id, a])), {}).unheard.map((a) => a.id)).toEqual(['ast_a']);
});

it('knows a script in which nobody speaks: its hooks are read, and there is no take to look for', () => {
  open([file('ast_a'), file('ast_v', { kind: 'audio', role: 'voiceover', duration: 3 })], [TAKES]);
  const { id: scriptId } = getProject().ad.scripts[0]!;
  for (const { id: beatId } of beats()) run('set_beat', { scriptId, beatId, vo: '', overlay: 'Look at this' });
  const hookId = run('add_hooks', { hooks: [{ verbal: LINES[0]!, onScreen: 'again?', picked: true }] })!.output.hooks[0]!.id;
  run('set_hook', { hookId, voAssetId: 'ast_v' });
  const { ad } = getProject();
  expect(onlyRead(ad)).toBe(true);
  expect(cardOfHook(ad, ad.hooks[0]!, true)).toMatchObject({ quiet: true, vo: '', overlay: LINES[0], voAssetId: null });
  expect(findCard(hookId, true)!.vo).toBe('');
  expect(findCard(hookId)).toMatchObject({ quiet: false, vo: LINES[0], voAssetId: 'ast_v' });
  expect(cardOfBeat(ad.scripts[0]!, beats()[1]!)).toMatchObject({ quiet: true, overlay: 'Look at this' });
  expect(lacksTakes(getProject(), useProjectStore.getState().transcripts, scriptId)).toContain('Nobody speaks in this script');
  run('set_beat', { scriptId, beatId: beats()[1]!.id, vo: LINES[1]! });
  expect(onlyRead(getProject().ad)).toBe(false);
  expect(lacksTakes(getProject(), useProjectStore.getState().transcripts, scriptId)).toBeNull();
});
