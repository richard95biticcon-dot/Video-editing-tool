import { makeAsset, makeProject, runCommand, type Job, type Project } from '@cutroom/core';
import type { Player } from '@cutroom/engine';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

const page = vi.hoisted(() => {
  const listeners: Record<string, (() => void)[]> = {};
  const target = { addEventListener: (type: string, listener: () => void) => void (listeners[type] ??= []).push(listener) };
  const page = { listeners, dialog: false, watching: false, locked: false, now: 0 };
  Object.assign(globalThis, {
    window: globalThis, ...target, FontFace: class {}, location: { pathname: '/', search: '' }, localStorage: { getItem: () => null, setItem() {}, removeItem() {} },
    document: { hidden: false, ...target, querySelector: () => (page.dialog ? {} : null), querySelectorAll: () => (page.watching ? [{ paused: false }] : []), fonts: { add() {}, delete() {} } },
  });
  Object.defineProperty(globalThis.navigator, 'locks', { value: { request: (_name: string, _options: unknown, work: (lock: object | null) => unknown) => Promise.resolve(work(page.locked ? null : {})) } });
  return page;
});
/** A graphics card that needs `cost` for every frame, and a server that keeps the films. */
const world = vi.hoisted(() => ({ cost: 100, drawn: [] as { frame: number; width: number }[], missing: new Set<number>(), refuses: null as Error | null, lines: [] as { key: string; frames: number; open: boolean; done: boolean }[], there: new Set<string>(), asked: [] as string[][] }));
vi.mock('../lib/events', () => ({ onServerEvent() {}, tellServer() {}, connect() {} }));
vi.mock('@cutroom/engine', () => ({
  openDarkroom: ({ width }: { width: number }) => ({
    async *develop(frames: number[]) {
      for (const frame of frames) {
        await new Promise((resolve) => setTimeout(resolve, world.cost));
        if (world.missing.has(frame)) throw new Error('A picture is missing.');
        world.drawn.push({ frame, width });
        yield new Uint8Array(4);
      }
    },
    dispose() {},
  }),
}));
vi.mock('../lib/frameLine', () => ({
  FrameLine: {
    open: async (path: string) => {
      if (world.refuses) throw world.refuses;
      const line = { key: /films\/(\w+)/.exec(path)![1]!, frames: 0, open: true, done: false };
      world.lines.push(line);
      return { write: async () => void line.frames++, end: async () => void (line.done = true), close: () => void (line.open = false) };
    },
  },
}));

const { api, ApiFailure } = await import('../lib/api');
const { useApp } = await import('../state/app');
const { useProjectStore } = await import('../state/project');
const { attachPlayer, useTransport } = await import('../state/transport');
const { setView } = await import('../state/view');
const { drawNow, startFilms } = await import('./maker');
const { filmsOf, loseFilm, playedAt, useFilms, useTried } = await import('./state');

vi.spyOn(api, 'films').mockImplementation(async (_id, keys) => {
  world.asked.push(keys);
  return { ready: keys.filter((key) => world.there.has(key)) };
});
const film = makeAsset({ id: 'ast_film', kind: 'video', name: 'film.mp4', duration: 60, width: 1920, height: 1080, hasAudio: true, files: { original: '/film.mp4' } });
let made = 0;
/** Six seconds with an effect on them: three sections of two seconds. */
function heavy(): Project {
  let project = makeProject(`Heavy ${made++}`, 'edit');
  const step = (name: string, input: unknown) => {
    const result = runCommand(project, name, input);
    project = result.project;
    return result.output as { clipId: string };
  };
  step('add_assets', { assets: [film] });
  const { clipId } = step('add_clip', { assetId: film.id, at: 0, from: 0, to: 6 });
  step('add_effect', { clipIds: [clipId], type: 'glow' });
  step('set_clip', { clipIds: [clipId], x: made / 1000 });
  return project;
}
const change = (name: string, input: unknown) => useProjectStore.setState({ project: runCommand(useProjectStore.getState().project!, name, input).project });
const clipId = () => Object.values(useProjectStore.getState().project!.sequences)[0]!.tracks.flatMap((t) => t.clips)[0]!.id;
const touch = () => page.listeners.pointermove!.forEach((listener) => listener());
const pass = (seconds: number) => vi.advanceTimersByTimeAsync(seconds * 1000);
const ready = () => useFilms.getState().sections.map((s) => (useFilms.getState().ready.has(s.key) ? 1 : 0)).join('');
const said: string[] = [];
useApp.subscribe(({ toasts }, before) => void said.push(...toasts.filter((t) => !before.toasts.includes(t)).map((t) => t.title)));
const job = (fields: Partial<Job>): Job => ({ id: 'job_1', projectId: 'prj_a', kind: 'export', title: '', status: 'running', progress: 0.2, createdAt: 1, updatedAt: 1, ...fields });
const size = { width: 300, height: 540 };

let stop = () => {};
beforeAll(() => {
  vi.useFakeTimers();
  attachPlayer({ load() {}, setFilms() {}, seek() {}, setVolume() {}, on: () => () => {}, size } as unknown as Player);
});
beforeEach(async () => {
  stop();
  Object.assign(page, { dialog: false, watching: false, locked: false });
  Object.assign(world, { cost: 100, refuses: null });
  for (const list of [world.drawn, world.lines, world.asked, said]) list.length = 0;
  for (const set of [world.missing, world.there]) set.clear();
  useApp.setState({ jobs: {}, toasts: [] });
  useTried.setState({ tried: {} });
  useTransport.setState({ playing: false, frame: 0 });
  setView({ drawAhead: true });
  useProjectStore.setState({ status: 'ready', project: heavy() });
  stop = startFilms();
  await pass(0);
});

describe('while nobody touches anything', () => {
  it('draws what takes too long, and leaves alone what plays by itself', async () => {
    await pass(2.5);
    expect(world.drawn).toHaveLength(0);
    await pass(60);
    expect([ready(), world.lines.map((l) => l.frames), world.lines.every((l) => l.done)]).toEqual(['111', [60, 60, 60], true]);
    // Tried as large as it is on screen, and drawn as large as it is.
    expect([...new Set(world.drawn.map((d) => d.width))]).toEqual([300, 1080]);

    useProjectStore.setState({ project: heavy() });
    world.cost = 10;
    world.lines.length = 0;
    await pass(60);
    expect([ready(), world.lines.length, Object.values(useTried.getState().tried).at(-1)?.light]).toEqual(['000', 0, true]);
  });

  it('stops at once when somebody does something, and lets go when that takes longer', async () => {
    await pass(10);
    const [line] = world.lines;
    expect(line!.open && line!.frames > 5).toBe(true);
    const { frames } = line!;
    for (let i = 0; i < 20; i++) {
      touch();
      await pass(0.2);
    }
    expect([line!.frames - frames < 2, line!.open]).toEqual([true, true]);
    await pass(4);
    expect(line!.frames).toBeGreaterThan(frames + 5);
    for (let i = 0; i < 60; i++) {
      touch();
      await pass(0.2);
    }
    expect([line!.open, line!.done, ready()]).toEqual([false, false, '000']);
    await pass(60);
    expect(ready()).toBe('111');
  });

  it('leaves the computer to what plays, is exported, is watched or recorded elsewhere, and to other windows', async () => {
    const holds = async (what: string, on: () => void, off: () => void) => {
      on();
      await pass(30);
      expect(world.drawn.length, what).toBe(0);
      off();
    };
    await holds('playing', () => useTransport.setState({ playing: true }), () => useTransport.setState({ playing: false }));
    await holds('an export', () => useApp.setState({ jobs: { job_1: job({}) } }), () => useApp.setState({ jobs: {} }));
    await holds('work of this window', () => useApp.setState({ jobs: { here_9: job({ id: 'here_9', kind: 'generate' }) } }), () => useApp.setState({ jobs: {} }));
    await holds('a window in front', () => (page.dialog = true), () => (page.dialog = false));
    await holds('a film', () => (page.watching = true), () => (page.watching = false));
    await holds('another window that draws', () => (page.locked = true), () => (page.locked = false));
    await holds('switched off', () => setView({ drawAhead: false }), () => setView({ drawAhead: true }));
    // An export that nobody draws and something that a vendor makes take nothing away.
    useApp.setState({ jobs: { job_1: job({ idle: true }), job_2: job({ id: 'job_2', kind: 'generate' }) } });
    await pass(60);
    expect(ready()).toBe('111');
  });

  it('does not finish what has changed, and keeps what has not', async () => {
    await pass(60);
    const before = world.lines.length;
    change('trim_clip', { clipId: clipId(), endBy: -1, ripple: 'none' });
    await pass(1);
    // Five seconds are left: the third section is shorter now.
    expect(ready()).toBe('110');
    await pass(5);
    const line = world.lines.at(-1)!;
    expect([world.lines.length, line.open]).toEqual([before + 1, true]);
    change('set_clip', { clipIds: [clipId()], scale: 1.2 });
    await pass(1);
    expect([line.open, line.done, ready()]).toEqual([false, false, '000']);
  });

  it('gives up on a section that cannot be drawn, not on the others', async () => {
    world.missing.add(70);
    await pass(60);
    expect([ready(), useFilms.getState().stuck.size]).toEqual(['101', 1]);
    const { length } = world.drawn;
    await pass(60);
    expect(world.drawn.length).toBe(length);
  });

  it('does not draw again what another window has drawn meanwhile', async () => {
    const { sections } = useFilms.getState();
    world.there.add(sections[1]!.key);
    await pass(60);
    expect([ready(), world.lines.map((l) => l.key)]).toEqual(['111', [sections[0]!.key, sections[2]!.key]]);
  });

  it('waits a minute when the server has trouble', async () => {
    world.refuses = new ApiFailure('offline', 'The app is not running.', undefined, 0);
    await pass(30);
    world.refuses = null;
    const tries = world.drawn.length;
    await pass(20);
    expect([world.drawn.length - tries, ready(), useFilms.getState().stuck.size]).toEqual([0, '000', 0]);
    await pass(100);
    expect(ready()).toBe('111');
  });
});

it('draws everything at once when somebody asks for it, also while they work', async () => {
  setView({ drawAhead: false });
  drawNow();
  for (let i = 0; i < 300 && ready() !== '111'; i++) {
    touch();
    await pass(0.2);
  }
  await pass(1);
  expect([ready(), said]).toEqual(['111', ['Every section plays smoothly now.']]);
  drawNow();
  await pass(1);
  expect(said.at(-1)).toBe('Every section plays smoothly.');
  change('set_clip', { clipIds: [clipId()], scale: 1.5 });
  world.missing.add(10);
  drawNow();
  await pass(60);
  expect([ready(), said.at(-1)]).toEqual(['011', '1 section cannot be drawn ahead and may stutter.']);
});

describe('films', () => {
  it('are asked for once, and played at their places', async () => {
    const { project, sections } = useFilms.getState();
    expect(world.asked).toEqual([sections.map((s) => s.key)]);
    expect(filmsOf(project!)).toEqual([]);
    world.there.add(sections[1]!.key);
    // Another window has drawn one.
    page.listeners.visibilitychange!.forEach((listener) => listener());
    await pass(0);
    expect(filmsOf(project!)).toEqual([{ from: 60, to: 120, url: `/api/projects/${project!.id}/films/${sections[1]!.key}` }]);
    expect(playedAt(60)).toEqual(sections[1]);
    expect(playedAt(1000)).toBeUndefined();
    // Each project has its own, even where they look the same.
    expect(filmsOf({ ...project!, id: 'prj_other' })).toEqual([]);
  });

  it('are drawn again when they are gone, but not twice by the same window', async () => {
    const { sections, projectId } = useFilms.getState();
    const { key } = sections[0]!;
    useFilms.setState({ ready: new Set([key]) });
    loseFilm(`/api/projects/${projectId}/films/${key}`);
    expect(ready()).toBe('000');
    await pass(60);
    expect(ready()).toBe('111');
    const { length } = world.lines;
    loseFilm(`/api/projects/${projectId}/films/${key}`);
    await pass(60);
    expect([ready(), world.lines.length, useFilms.getState().stuck.has(key)]).toEqual(['011', length, true]);
  });
});
