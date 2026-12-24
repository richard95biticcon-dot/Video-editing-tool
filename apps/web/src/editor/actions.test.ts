import { clipEnd, makeAsset, makeProject, runCommand, type Project } from '@cutroom/core';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.hoisted(() => {
  Object.assign(globalThis, { window: globalThis, addEventListener() {}, FontFace: class {}, document: { hidden: false, addEventListener() {}, querySelector: () => null, fonts: { add() {}, delete() {} } }, location: { pathname: '/p/x/edit', search: '' }, history: {} });
});
vi.mock('../lib/events', () => ({ onServerEvent() {}, tellServer() {}, connect() {} }));

const { getProject, getSequence, run, select, setFocus, undo, useProjectStore } = await import('../state/project');
const { currentFrame, seek } = await import('../state/transport');
const { useApp } = await import('../state/app');
const { copy, cut, deleteTimeline, duplicate, extendToPlayhead, group, join, joinable, louder, nest, nudge, paste, remove, split, toggleEnabled, toggleLink, toggleMuted, trimToPlayhead, ungroup } = await import('./actions');

const main = () => getSequence().tracks.find((t) => t.role === 'main')!.clips.map((c) => [c.start, clipEnd(c)]);
const messages = () => useApp.getState().toasts.map((t) => t.title);
let title = '';

/** Two shots of four seconds with a title over the cut. */
beforeEach(() => {
  let project: Project = makeProject('Kettle', 'edit');
  const step = (name: string, input: unknown) => {
    const result = runCommand(project, name, input);
    ({ project } = result);
    return result.output as { clipId: string };
  };
  step('add_assets', { assets: [makeAsset({ id: 'ast_wide', kind: 'video', name: 'wide.mp4', duration: 60, hasAudio: false })] });
  for (const from of [10, 20]) step('add_clip', { assetId: 'ast_wide', from, to: from + 4 });
  title = step('add_text', { text: 'Only today', at: 1, duration: 5 }).clipId;
  useProjectStore.setState({ status: 'ready', project, client: null, history: { past: [], future: [], nextId: 1 }, selection: [], transcripts: {}, focus: null, inEditor: true });
  useApp.setState({ toasts: [] });
});

describe('cutting away up to the playhead', () => {
  it('means the footage when nothing is selected, also under a title', () => {
    seek(60);
    trimToPlayhead('start');
    expect(main()).toEqual([[0, 60], [60, 180]]);
    expect(currentFrame()).toBe(0);
    seek(100);
    trimToPlayhead('end');
    expect(main()).toEqual([[0, 60], [60, 100]]);
  });

  it('means what is selected, and what is there where no footage is', () => {
    select([title]);
    seek(60);
    trimToPlayhead('end');
    expect(main()).toEqual([[0, 120], [120, 240]]);
    expect(getSequence().tracks.flatMap((t) => t.clips).find((c) => c.id === title)).toMatchObject({ start: 30, duration: 30 });
    run('add_text', { text: 'After the end', at: 9, duration: 2 });
    select([]);
    seek(300);
    trimToPlayhead('end');
    expect(getSequence().tracks.flatMap((t) => t.clips).map(clipEnd)).toContain(300);
  });

  it('takes out what is marked with the same key, and one undo brings it back with its marks', () => {
    run('set_range', { in: 1, out: 3 });
    const { past } = useProjectStore.getState().history;
    remove(true);
    expect(main()).toEqual([[0, 30], [30, 60], [60, 180]]);
    expect([getSequence().inPoint, getSequence().outPoint]).toEqual([null, null]);
    expect(useProjectStore.getState().history.past).toHaveLength(past.length + 1);
    undo();
    expect(main()).toEqual([[0, 120], [120, 240]]);
    expect([getSequence().inPoint, getSequence().outPoint]).toEqual([30, 90]);
    run('set_range', { in: null, out: null });
    remove(true);
    expect(messages()).toEqual(['Select something to delete.']);
  });

  it('says so in numbers that can be read when there is nothing', () => {
    seek(400);
    split();
    expect(messages()).toEqual(['There is nothing to cut at 0:13.3.']);
  });
});

describe('making one clip again of one that was cut', () => {
  const shots = () => getSequence().tracks.find((t) => t.role === 'main')!.clips;

  it('needs only one of its parts, and leaves the cuts between different shots', () => {
    for (const at of [30, 60]) {
      seek(at);
      split(true);
    }
    expect(main()).toEqual([[0, 30], [30, 60], [60, 120], [120, 240]]);
    select([shots()[1]!.id]);
    join();
    expect(main()).toEqual([[0, 120], [120, 240]]);
    expect(useProjectStore.getState().selection).toEqual([shots()[0]!.id]);
    undo();
    // With several selected only those are meant.
    select(shots().slice(0, 2).map((c) => c.id));
    join();
    expect(main()).toEqual([[0, 60], [60, 120], [120, 240]]);
  });

  it('says why where there is nothing to join', () => {
    select([shots()[0]!.id]);
    expect(joinable()).toEqual([]);
    join();
    select(shots().map((c) => c.id));
    join();
    expect(messages()).toEqual(['Nothing was cut here.', 'These clips cannot be one.']);
    expect(main()).toEqual([[0, 120], [120, 240]]);
  });
});

describe('a point of an animation', () => {
  it('goes with Delete once it was clicked, and its clip stays', () => {
    run('set_keyframes', { clipId: title, path: 'opacity', keys: [{ t: 0, v: 0 }, { t: 1, v: 1 }] });
    const state = () => ({ points: getSequence().tracks.flatMap((t) => t.clips).find((c) => c.id === title)?.keyframes.opacity?.map((k) => k.t), focus: useProjectStore.getState().focus });
    select([title]);
    const point = { type: 'key' as const, clipId: title, path: 'opacity', t: 30 };
    setFocus(point);
    expect(useProjectStore.getState().selection).toEqual([title]);
    remove(false);
    expect(state()).toEqual({ points: [0], focus: null });
    // What is clicked next is what counts.
    setFocus({ ...point, t: 0 });
    select([title]);
    remove(false);
    expect(state().points).toBeUndefined();
    expect(getSequence().tracks.flatMap((t) => t.clips).some((c) => c.id === title)).toBe(false);
  });
});

describe('cutting a clip in several places', () => {
  const titles = () => getSequence().tracks.flatMap((t) => t.clips).filter((c) => c.text).map((c) => [c.start, clipEnd(c)]);

  it('means the same clip each time, and leaves what lies before the cut selected', () => {
    select([title]);
    seek(60);
    split();
    seek(90);
    split();
    // The footage and everything else stay whole.
    expect([main(), titles()]).toEqual([[[0, 120], [120, 240]], [[30, 60], [60, 90], [90, 180]]]);
    remove(false);
    expect(titles()).toEqual([[30, 60], [90, 180]]);
  });

  it('does nothing twice at the same place, and does not go on into another shot', () => {
    const [first] = getSequence().tracks.find((t) => t.role === 'main')!.clips;
    select([first!.id]);
    seek(60);
    split();
    split();
    expect(messages()).toEqual(['There is nothing to cut at 0:02.0.']);
    expect(titles()).toEqual([[30, 180]]);
    // Nothing that is selected lies here, so every track is cut.
    seek(150);
    split();
    expect([main(), titles()]).toEqual([[[0, 60], [60, 120], [120, 150], [150, 240]], [[30, 150], [150, 180]]]);
  });
});

describe('a shot and the sound beside it', () => {
  const spans = (role: string) => getSequence().tracks.find((t) => t.role === role)?.clips.map((c) => [c.start, clipEnd(c)]) ?? [];
  const all = () => getSequence().tracks.flatMap((t) => t.clips);
  let [shot, sound] = ['', ''];
  beforeEach(() => {
    run('add_assets', { assets: [makeAsset({ id: 'ast_talk', kind: 'video', name: 'talk.mp4', duration: 60, hasAudio: true })] });
    shot = run('add_clip', { assetId: 'ast_talk', from: 5, to: 9, mode: 'append' })!.output.clipId;
    run('detach_audio', { clipId: shot });
    sound = all().find((c) => c.kind === 'audio')!.id;
  });

  it('are hidden together, and only the sound falls silent, so nothing is heard twice', () => {
    const audio = () => [shot, sound].map((id) => all().find((c) => c.id === id)!.audio.muted);
    select([shot, sound]);
    toggleMuted();
    expect(audio()).toEqual([true, true]);
    toggleMuted();
    expect(audio()).toEqual([true, false]);
    toggleEnabled();
    expect([shot, sound].map((id) => all().find((c) => c.id === id)!.enabled)).toEqual([false, false]);
  });

  it('get louder where they are heard, by one step in the history for a row of presses', () => {
    const volume = () => [shot, sound].map((id) => all().find((c) => c.id === id)!.audio.volume);
    select([shot, sound]);
    const before = useProjectStore.getState().history.past.length;
    for (const by of [1, 1, -1]) louder(by);
    expect([volume(), useProjectStore.getState().history.past.length - before]).toEqual([[0, 1], 1]);
    select([title]);
    louder(1);
    expect(messages()).toEqual(['Nothing is heard here. Select a clip with sound first.']);
  });

  it('are released from each other with the key that ties clips, and tied again', () => {
    const tied = () => new Set([shot, sound].map((id) => all().find((c) => c.id === id)!.linkId)).size === 1 && !!all().find((c) => c.id === shot)!.linkId;
    select([shot, sound]);
    toggleLink();
    expect(tied()).toBe(false);
    toggleLink();
    expect(tied()).toBe(true);
  });

  it('lose a cough: the sound is cut in two places and its middle goes, while the picture runs on', () => {
    select([sound], 'replace', true);
    for (const at of [270, 285]) {
      seek(at);
      split();
    }
    expect([spans('voice'), main().at(-1)]).toEqual([[[240, 270], [270, 285], [285, 360]], [240, 360]]);
    remove(true);
    expect([spans('voice'), main().at(-1)]).toEqual([[[240, 270], [285, 360]], [240, 360]]);
  });

  it('go out of step by a frame when only one of them is nudged', () => {
    select([sound], 'replace', true);
    nudge(1);
    expect([spans('voice'), main().at(-1)]).toEqual([[[241, 361]], [240, 360]]);
    select([shot, sound]);
    nudge(2);
    expect([spans('voice'), main().at(-1)]).toEqual([[[243, 363]], [242, 362]]);
  });

  it('get a J cut from the key that brings an edge to the playhead', () => {
    select([shot], 'replace', true);
    seek(252);
    extendToPlayhead();
    expect([main().slice(-2), spans('voice')]).toEqual([[[120, 252], [252, 360]], [[240, 360]]]);
    // Cut away up to the playhead, the picture leaves its place open, because the sound is still there.
    seek(264);
    trimToPlayhead('start');
    expect([main().slice(-2), spans('voice'), currentFrame()]).toEqual([[[120, 252], [264, 360]], [[240, 360]], 264]);
  });
});

describe('one of two shots that share the frame', () => {
  const all = () => getSequence().tracks.flatMap((t) => t.clips);
  const films = () => all().filter((c) => c.kind === 'video').map((c) => [c.name, c.start, clipEnd(c), c.transform.y]);
  let [upper, lower] = ['', ''];
  /** Alone on the timeline, each in its half. */
  beforeEach(() => {
    run('add_assets', { assets: ['talk', 'hands'].map((id) => makeAsset({ id, kind: 'video', name: id, duration: 60, width: 1080, height: 1920, hasAudio: true })) });
    run('delete_clips', { clipIds: all().map((c) => c.id) });
    [upper, lower] = ['talk', 'hands'].map((assetId, i) => run('add_clip', { assetId, from: 0, to: 4, at: 0, role: i ? 'broll' : 'main' })!.output.clipId) as [string, string];
    run('split_screen', { clipIds: [upper, lower], layout: 'stack' });
  });

  it('is copied and pasted by itself, and fills the frame there', () => {
    select([lower]);
    copy();
    expect(messages().at(-1)).toBe('Clip copied.');
    seek(120);
    paste();
    expect(films().filter(([, start]) => start === 120)).toEqual([['hands', 120, 240, 0]]);
    expect(all().filter((c) => c.kind === 'video')).toHaveLength(3);
  });

  it('is cut out with the other one left in the whole frame, and comes back alone', () => {
    for (const [id, name, other] of [[upper, 'talk', 'hands'], [lower, 'hands', 'talk']] as const) {
      select([id]);
      cut();
      expect(films(), name).toEqual([[other, 0, 120, 0]]);
      seek(120);
      paste();
      expect(films(), name).toEqual(expect.arrayContaining([[other, 0, 120, 0], [name, 120, 240, 0]]));
      undo();
      undo();
    }
  });

  it('is duplicated without the other, and both of them with the frame they share', () => {
    select([lower]);
    duplicate();
    expect([films().length, films().filter(([name]) => name === 'hands').map((f) => f[3])]).toEqual([3, expect.arrayContaining([0])]);
    undo();
    select([upper, lower]);
    duplicate();
    const copies = useProjectStore.getState().selection.map((id) => all().find((c) => c.id === id)!);
    expect(copies.map((c) => [c.name, Math.sign(c.transform.y)]).sort()).toEqual([['hands', expect.any(Number)], ['talk', expect.any(Number)]]);
    expect(new Set(copies.map((c) => c.linkId)).size).toBe(1);
    expect(copies[0]!.linkId).not.toBe(all().find((c) => c.id === upper)!.linkId);
  });
});

it('makes a group of what is selected, takes it apart, and folds it into one clip', () => {
  const of = (id: string) => getSequence().tracks.flatMap((t) => t.clips).find((c) => c.id === id);
  const [first] = getSequence().tracks.find((t) => t.role === 'main')!.clips;
  select([title]);
  group();
  ungroup();
  expect(messages()).toEqual(['Select two clips or more to group them.', 'Select a clip of a group first.']);
  select([title, first!.id]);
  group();
  expect([of(title)!.groupId, messages().at(-1)]).toEqual([of(first!.id)!.groupId, '2 clips are one group now. They are selected and moved together.']);
  ungroup();
  expect(of(title)!.groupId).toBeUndefined();
  nest();
  expect([of(title), getSequence().tracks.flatMap((t) => t.clips).map((c) => c.name)]).toEqual([undefined, expect.arrayContaining(['Nested clips'])]);
  // What comes next is meant for the new clip.
  expect(useProjectStore.getState().selection.map((id) => of(id)?.name)).toEqual(['Nested clips']);
});

it('says which timeline was deleted, and brings it back', () => {
  const [first] = Object.keys(getProject().sequences);
  const { sequenceId } = run('create_sequence', { name: 'Clip 5' })!.output;
  deleteTimeline(sequenceId);
  const { title: said, detail, action } = useApp.getState().toasts.at(-1)!;
  expect([said, detail]).toEqual(['"Clip 5" is deleted.', `"${getProject().sequences[first!]!.name}" is open now.`]);
  action!.run();
  expect(getSequence()).toMatchObject({ id: sequenceId, name: 'Clip 5' });
});
