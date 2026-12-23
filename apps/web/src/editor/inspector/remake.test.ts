import type { Asset, Clip } from '@cutroom/core';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.hoisted(() => {
  Object.assign(globalThis, { window: globalThis, requestAnimationFrame: () => 0, addEventListener() {}, FontFace: class {}, document: { hidden: false, addEventListener() {}, querySelector: () => null, fonts: { add() {}, delete() {} } }, location: { pathname: '/p/x/edit', search: '' }, history: { pushState() {}, replaceState() {} }, localStorage: { getItem: () => null, setItem() {}, removeItem() {} } });
});
vi.mock('../../lib/events', () => ({ onServerEvent() {}, tellServer() {}, connect() {} }));

const { emptyHistory, findClip, makeAsset, makeProject } = await import('@cutroom/core');
const { useApp } = await import('../../state/app');
const { getProject, getSequence, importAssets, run, undo, useProjectStore } = await import('../../state/project');
const { voiceClip } = await import('../../ai/newSound');
const { layParts, lineAround, swapSound } = await import('./remake');

const talk = makeAsset({ id: 'talk', kind: 'video', name: 'talk.mp4', duration: 20, width: 1080, height: 1920, status: 'ready', hasAudio: true });
/** Seconds 2 to 5 of it are what the clip plays, and what was sent. */
const made = (id: string, capability: string, fields: Partial<Asset> = {}): Asset =>
  makeAsset({ id, kind: 'audio', name: id, duration: 3, status: 'ready', hasAudio: true, role: 'voiceover', ai: { provider: 'fal', model: 'x', capability, params: { from: 2, to: 5 }, sourceAssetIds: ['talk'] }, ...fields });
const clean = made('clean', 'clean-voice');
const other = made('other', 'change-voice', { ai: { provider: 'fal', model: 'x', capability: 'change-voice', params: { from: 0, to: 3 }, sourceAssetIds: ['clean'] } });
const parts = [made('voice', 'split-sound'), made('music', 'split-sound', { role: 'music' }), made('street', 'split-sound', { role: 'sfx' })];

beforeEach(() => {
  const project = makeProject('Test', 'edit', { assets: Object.fromEntries([talk, clean, other, ...parts].map((f) => [f.id, f])) });
  useProjectStore.setState({ status: 'ready', project, history: emptyHistory(), transcripts: {}, selection: [] });
  useApp.setState({ jobs: {}, toasts: [] });
});
const place = (): string => run('add_clip', { assetId: 'talk', at: 0, from: 2, to: 5 })!.output.clipId;
const clip = (id: string): Clip => findClip(getSequence(), id)!.clip;
const sounds = () => getSequence().tracks.flatMap((track) => track.clips.filter((c) => c.kind === 'audio').map((c) => [c.assetId, track.name, c.sourceIn]));
const said = () => useApp.getState().toasts.at(-1);

describe('a voice that was made for a clip', () => {
  it('gets a track of its own beside the picture, and one press puts back what was there', () => {
    const id = place();
    swapSound({ clipId: id }, talk, clean, 'clean-voice');
    expect([sounds(), clip(id).audio.muted, said()?.title]).toEqual([[['clean', 'Voice', 0]], true, 'The clean voice is in.']);
    said()!.action!.run();
    expect([sounds(), clip(id).audio.muted]).toEqual([[], false]);
  });

  it('is changed further where it is heard by now', () => {
    const id = place();
    swapSound({ clipId: id }, talk, clean, 'clean-voice');
    const heard = voiceClip(getSequence(), getProject().assets, clip(id));
    expect(heard.assetId).toBe('clean');
    swapSound({ clipId: id }, clean, other, 'change-voice');
    expect(sounds()).toEqual([['other', 'Voice', 0]]);
    expect(clip(heard.id).takes!.map((t) => t.assetId)).toEqual(['talk', 'clean', 'other']);
    // Everything that came later stays when only the voice goes back.
    const back = said()!.action!;
    run('set_audio', { clipIds: [heard.id], volume: -3 });
    back.run();
    expect([sounds(), clip(heard.id).audio.volume]).toEqual([[['clean', 'Voice', 0]], -3]);
  });

  it('stays in the library when the clip has another sound by now, or is gone', () => {
    const id = place();
    swapSound({ clipId: id }, clean, other, 'change-voice');
    expect([sounds(), said()?.title]).toEqual([[], '"other" is in your library.']);
    run('delete_clips', { clipIds: [id] });
    swapSound({ clipId: id }, talk, clean, 'clean-voice');
    expect([sounds(), said()?.title]).toEqual([[], '"clean" is in your library.']);
  });

  it('waits as one more take when somebody chose another one', () => {
    const id = place();
    swapSound({ clipId: id }, talk, clean, 'clean-voice');
    const heard = voiceClip(getSequence(), getProject().assets, clip(id));
    run('keep_take', { assetId: 'talk', clipIds: [heard.id] });
    swapSound({ clipId: id }, clean, other, 'change-voice');
    expect([sounds()[0]![0], said()?.title]).toEqual(['talk', '"other" is ready.']);
    said()!.action!.run();
    expect(sounds()[0]![0]).toBe('other');
  });
});

describe('a recording that is cut into several clips', () => {
  /** Plays seconds 2 to 3, 4 to 5 and 9 to 10. The first two are inside of what was sent. */
  const cut = (): string[] => [2, 4, 9].map((from, i) => run('add_clip', { assetId: 'talk', at: i, from, to: from + 1 })!.output.clipId);
  const sent = () => ({ from: 2, to: 5, fps: 30, on: getSequence().id });

  it('gets one voice in all of them, each from its own second', () => {
    const ids = cut();
    swapSound(sent(), talk, clean, 'clean-voice');
    expect(sounds()).toEqual([['clean', 'Voice', 0], ['clean', 'Voice', 2]]);
    expect(ids.map((id) => clip(id).audio.muted)).toEqual([true, true, false]);
    expect(said()?.detail).toContain('All 2 clips of this recording play it.');
    undo();
    expect(sounds()).toEqual([]);
  });

  it('gets it where it is cut by the time it is there, and all of them go back together', () => {
    const id = place();
    run('split_clip', { at: 1, clipIds: [id] });
    swapSound(sent(), talk, clean, 'clean-voice');
    expect(sounds()).toEqual([['clean', 'Voice', 0], ['clean', 'Voice', 1]]);
    const back = said()!.action!;
    run('set_clip', { clipIds: [id], name: 'Opening' });
    back.run();
    expect(sounds()).toEqual([['talk', 'Voice', 2], ['talk', 'Voice', 3]]);
  });

  it('keeps its parts on the same tracks under every clip', () => {
    cut();
    layParts(sent(), talk, parts);
    expect(sounds()).toEqual([['voice', 'Voice', 0], ['voice', 'Voice', 2], ['music', 'Music 2', 0], ['music', 'Music 2', 2], ['street', 'SFX', 0], ['street', 'SFX', 2]]);
    undo();
    expect(sounds()).toEqual([]);
  });

  it('is split where its sound was taken off the picture as well, but not twice', () => {
    const [first] = cut();
    run('detach_audio', { clipId: first! });
    layParts(sent(), talk, parts.slice(0, 2));
    expect(sounds()).toEqual([['voice', 'Voice', 0], ['voice', 'Voice', 2], ['music', 'Music 2', 0], ['music', 'Music 2', 2]]);
  });
});

describe('a line around what was cut out', () => {
  const person = makeAsset({ id: 'person', kind: 'video', name: 'person.webm', duration: 20, width: 1080, height: 1920, hasAlpha: true, status: 'ready', ai: { provider: 'local', model: 'local/person-matte', capability: 'remove-video-background', params: { from: 1, to: 6 }, sourceAssetIds: ['talk'] } });
  const films = (id = getSequence().id) => getProject().sequences[id]!.tracks.flatMap((t) => t.clips.flatMap((c) => (c.kind === 'video' ? [c.assetId] : [])));
  beforeEach(() => importAssets([person], []));

  it('lies over the clip and is what its settings are for now, until one press takes it off', () => {
    const id = place();
    lineAround(id, person);
    expect(films()).toEqual(['talk', 'person']);
    const [line] = useProjectStore.getState().selection;
    expect([clip(line!).assetId, clip(line!).stroke.width]).toEqual(['person', 14]);
    run('set_clip', { clipIds: [id], name: 'Opening' });
    said()!.action!.run();
    expect(films()).toEqual(['talk']);
  });

  it('goes where its clip is, also when another timeline is open by then', () => {
    const id = place();
    const there = getSequence();
    run('create_sequence', { name: 'Other', aspect: '1:1', activate: true });
    lineAround(id, person);
    expect([films(there.id), films(), useProjectStore.getState().selection]).toEqual([['talk', 'person'], [], []]);
    expect(said()?.detail).toContain(`The clip is on "${there.name}".`);
  });

  it('leaves the cut-out in the library when its clip is gone', () => {
    const id = place();
    run('delete_clips', { clipIds: [id] });
    lineAround(id, person);
    expect([films(), said()?.title]).toEqual([[], '"person.webm" is in your library.']);
  });
});

describe('another timeline that was opened meanwhile', () => {
  /** What is heard on the timeline the work was started on, while a new one is open. */
  const leave = () => {
    const { id, name } = getSequence();
    run('create_sequence', { name: 'Other', aspect: '1:1', activate: true });
    const there = () => getProject().sequences[id]!.tracks.flatMap((t) => t.clips.flatMap((c) => (c.kind === 'audio' ? [c.assetId] : [])));
    return { name, there };
  };

  it('stays open and as it is, and the voice goes where its clip is', () => {
    const clipId = place();
    const { name, there } = leave();
    swapSound({ clipId }, talk, clean, 'clean-voice');
    expect([there(), sounds(), getSequence().name]).toEqual([['clean'], [], 'Other']);
    expect(said()).toMatchObject({ title: 'The clean voice is in.', detail: expect.stringContaining(`The clip is on "${name}".`) });
    run('add_text', { text: 'Since then', at: 0 });
    said()!.action!.run();
    expect([there(), getSequence().name]).toEqual([['talk'], 'Other']);
  });

  it('does not get what was made for all clips of a recording', () => {
    place();
    const { id: on } = getSequence();
    const { there } = leave();
    place();
    layParts({ from: 2, to: 5, fps: 30, on }, talk, parts);
    expect([there(), sounds()]).toEqual([['voice', 'music', 'street'], []]);
    run('delete_sequence', { sequenceId: on });
    layParts({ from: 2, to: 5, fps: 30, on }, talk, parts);
    expect([sounds(), said()?.title]).toEqual([[], 'The parts of "talk.mp4" are in your library.']);
  });
});

describe('the parts of a recording', () => {
  it('lie under the clip, each on a track of its own, and go in one step', () => {
    const id = place();
    layParts({ clipId: id }, talk, parts);
    // The first music track goes down for every word, and this music was mixed under the words already.
    expect(sounds()).toEqual([['voice', 'Voice', 0], ['music', 'Music 2', 0], ['street', 'SFX', 0]]);
    expect(said()?.detail).toBe('They are on the tracks Voice, Music 2 and SFX. Turn one down or off, and the others stay.');
    undo();
    expect([sounds(), clip(id).audio.muted]).toEqual([[], false]);
  });

  it('says so when there was only one', () => {
    layParts({ clipId: place() }, talk, parts.slice(0, 1));
    expect(said()?.title).toBe('Only one part was found: "voice".');
  });

  it('stay in the library when the clip shows something else by now', () => {
    const id = place();
    run('replace_media', { clipIds: [id], assetId: 'clean' });
    run('delete_clips', { clipIds: [id] });
    layParts({ clipId: id }, talk, parts);
    expect([sounds(), said()?.title]).toEqual([[], 'The parts of "talk.mp4" are in your library.']);
  });
});
