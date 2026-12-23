import { allClips, clipEnd, makeAsset, makeProject, runCommand, type Project } from '@cutroom/core';
import type { Player, PlayerState } from '@cutroom/engine';
import { beforeEach, expect, it, vi } from 'vitest';

vi.hoisted(() => {
  Object.assign(globalThis, { window: globalThis, addEventListener() {}, FontFace: class {}, document: { hidden: false, addEventListener() {}, querySelector: () => null, fonts: { add() {}, delete() {} } }, location: { pathname: '/', search: '' }, localStorage: { getItem: () => null, setItem() {}, removeItem() {} } });
});
vi.mock('../../lib/events', () => ({ onServerEvent() {}, tellServer() {}, connect() {} }));

const { select, undo, useProjectStore } = await import('../../state/project');
const { attachPlayer, seek, setLoop, togglePlay, useTransport } = await import('../../state/transport');
const { useApp } = await import('../../state/app');
const { bringTogether, closeTrim, endPassing, nextSide, openNearest, openTrim, putHere, runOn, setSide, showPassing, stepCut, trimBy, trimming, useTrim, watchCut } = await import('./store');

/** A player whose time only passes when the test says so. */
function fakePlayer() {
  const listeners: Record<string, ((value: never) => void)[]> = {};
  const emit = (event: string, value: unknown) => (listeners[event] ?? []).forEach((listener) => (listener as (value: unknown) => void)(value));
  let state: PlayerState = { playing: false, waiting: false, rate: 1, loop: false };
  const change = (next: Partial<PlayerState>) => emit('state', (state = { ...state, ...next }));
  const fake = {
    loaded: null as Project | null,
    range: null as { from?: number; to?: number } | null,
    load: (project: Project) => void (fake.loaded = project),
    play: (range: { from?: number; to?: number }) => {
      fake.range = range;
      change({ playing: true });
      fake.at(range.from!);
    },
    pause: () => state.playing && change({ playing: false }),
    seek() {},
    setRate: (rate: number) => change({ rate }),
    setLoop: (loop: boolean) => change({ loop }),
    setVolume() {},
    setFilms() {},
    dispose() {},
    on: (event: string, listener: (value: never) => void) => {
      (listeners[event] ??= []).push(listener);
      return () => {};
    },
    at: (frame: number) => emit('frame', frame),
  };
  return fake;
}
const player = fakePlayer();
attachPlayer(player as unknown as Player);

let ids: string[] = [];
const clips = () => allClips(Object.values(useProjectStore.getState().project!.sequences)[0]!).map((c) => c.clip);
const spans = () => ids.map((id) => clips().find((c) => c.id === id)!).map((c) => [c.start, clipEnd(c)]);
const toasts = () => useApp.getState().toasts.map((t) => t.title);
const steps = () => useProjectStore.getState().history.past.length;
/** What a stopped player still has to do is done right after. */
const settled = () => Promise.resolve();
const START = [[0, 120], [120, 240], [240, 360]];

beforeEach(() => {
  closeTrim();
  let project: Project = makeProject('Kettle', 'edit');
  const step = (name: string, input: unknown) => {
    const result = runCommand(project, name, input);
    ({ project } = result);
    return result.output as { clipId: string };
  };
  step('add_assets', { assets: [makeAsset({ id: 'ast_wide', kind: 'video', name: 'wide.mp4', duration: 60, hasAudio: false })] });
  ids = [10, 20, 30].map((from) => step('add_clip', { assetId: 'ast_wide', from, to: from + 4 }).clipId);
  useProjectStore.setState({ status: 'ready', project, client: null, history: { past: [], future: [], nextId: 1 }, selection: [], transcripts: {}, focus: null });
  useApp.setState({ toasts: [] });
  setLoop(false);
  seek(130);
});

it('opens the cut nearest to the playhead, with its clip selected and the playhead on it', () => {
  openNearest();
  expect(useTrim.getState().open!.subject).toEqual({ kind: 'cut', clipId: ids[1], where: 'start', side: 'both' });
  expect(useProjectStore.getState().selection).toEqual([ids[1]]);
  expect(useTransport.getState().frame).toBe(120);
});

it('moves the cut by frames, as one step to undo, and follows it', () => {
  openNearest();
  trimBy(5);
  trimBy(1);
  expect(spans()).toEqual([[0, 126], [126, 240], [240, 360]]);
  expect([steps(), useTransport.getState().frame]).toEqual([1, 126]);
  // The other side is another decision.
  nextSide();
  trimBy(-6);
  expect(spans()).toEqual([[0, 120], [120, 234], [234, 354]]);
  expect(steps()).toBe(2);
  undo();
  undo();
  expect(spans()).toEqual(START);
  expect([trimming(), useTransport.getState().frame]).toEqual([true, 120]);
});

it('moves only the picture of a shot that is heard, and brings it back to its sound', () => {
  const project = useProjectStore.getState().project!;
  useProjectStore.setState({ project: { ...project, assets: { ast_wide: { ...project.assets['ast_wide']!, hasAudio: true } } } });
  openNearest();
  const sides = [0, 1, 2, 3].map(() => {
    nextSide();
    return useTrim.getState().open!.subject;
  }).map((subject) => (subject as { side: string }).side);
  expect(sides).toEqual(['before', 'after', 'alone', 'both']);
  setSide('alone');
  trimBy(8);
  const sounds = () => clips().filter((c) => c.kind === 'audio').map((c) => [c.start, clipEnd(c)]);
  expect([spans(), sounds()]).toEqual([[[0, 128], [128, 240], [240, 360]], [[0, 120], [120, 240]]]);
  bringTogether();
  expect(spans()).toEqual(START);
  // Now there is nothing to bring together.
  const had = steps();
  bringTogether();
  expect(steps()).toBe(had);
});

it('puts the cut where a clip is stopped', () => {
  openNearest();
  runOn(1);
  expect(player.range).toEqual({ from: 120, to: 240 - 1 });
  expect(player.loaded).not.toBe(useProjectStore.getState().project);
  player.at(129);
  expect(useTrim.getState()).toMatchObject({ playing: 'before', by: 10 });
  expect(spans()).toEqual(START);
  putHere();
  expect(spans()).toEqual([[0, 130], [130, 240], [240, 360]]);
  expect(useTrim.getState()).toMatchObject({ playing: null, by: 0 });
  expect(player.loaded).toBe(useProjectStore.getState().project);
  expect(useTransport.getState()).toMatchObject({ playing: false, rate: 1, frame: 130 });
});

it('goes faster with every press, and turns round', () => {
  openNearest();
  const rates = [1, 1, 1, -1, -1].map((direction) => {
    runOn(direction as 1 | -1);
    return useTransport.getState().rate;
  });
  expect(rates).toEqual([1, 2, 4, -1, -2]);
});

it('takes the pause button for "here" as well', async () => {
  openNearest();
  runOn(-1);
  expect(useTrim.getState()).toMatchObject({ playing: 'after', by: -1 });
  player.at(110);
  togglePlay();
  await settled();
  expect(spans()).toEqual([[0, 110], [110, 240], [240, 360]]);
});

it('changes nothing when the clip runs out, and says so', async () => {
  openNearest();
  runOn(1);
  player.at(238);
  player.pause();
  await settled();
  expect(spans()).toEqual(START);
  expect(toasts()).toEqual(['The clip ran out before you stopped it, so the cut stayed where it was.']);
  // Backwards the player would go on to the start of the video.
  runOn(-1);
  player.at(0);
  await settled();
  expect([useTrim.getState().playing, useTransport.getState().playing, trimming()]).toEqual([null, false, true]);
  expect(spans()).toEqual(START);
});

it('leaves everything as it was when it is closed while a clip runs, and the loop too', () => {
  setLoop(true);
  openNearest();
  runOn(1);
  expect(useTransport.getState().loop).toBe(false);
  player.at(150);
  closeTrim();
  expect(spans()).toEqual(START);
  expect(useTransport.getState()).toMatchObject({ loop: true, playing: false, frame: 120 });
  expect(steps()).toBe(0);
});

it('plays around the cut and comes back to it', async () => {
  openNearest();
  watchCut();
  expect(player.range).toEqual({ from: 75, to: 165 });
  expect(useTrim.getState().playing).toBe('around');
  player.at(165);
  player.pause();
  await settled();
  expect([useTrim.getState().playing, trimming(), useTransport.getState().frame]).toEqual([null, true, 120]);
});

it('goes from cut to cut and says where the last one is', () => {
  openNearest();
  stepCut(1);
  expect(useTrim.getState().open!.subject).toMatchObject({ clipId: ids[2], where: 'start', side: 'both' });
  stepCut(1);
  expect(useTrim.getState().open!.subject).toMatchObject({ clipId: ids[2], where: 'end', side: 'before' });
  stepCut(1);
  expect(toasts()).toEqual(['This is the last cut on this track.']);
});

it('closes when somebody looks at something else', () => {
  const closed = (what: () => void): boolean => {
    openNearest();
    expect(trimming()).toBe(true);
    what();
    return !trimming();
  };
  expect(closed(() => seek(20))).toBe(true);
  expect(closed(() => togglePlay())).toBe(true);
  player.pause();
  seek(130);
  expect(closed(() => select([ids[2]!]))).toBe(true);
  // The clip before the cut belongs to it.
  seek(130);
  select([]);
  expect(closed(() => select([ids[0]!]))).toBe(false);
  seek(130);
  expect(closed(() => useProjectStore.setState({ project: null }))).toBe(true);
});

it('shows a drag for as long as it lasts, with the clips as they were', () => {
  openTrim({ clipId: ids[1]!, where: 'start' });
  showPassing({ kind: 'slip', clipId: ids[2]! });
  expect([...useTrim.getState().passing!.then.keys()]).toEqual([ids[1], ids[2]]);
  endPassing();
  expect(useTrim.getState().passing).toBeNull();
  expect(trimming()).toBe(true);
});
