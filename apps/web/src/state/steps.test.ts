import { makeProject, orphans, type Project } from '@cutroom/core';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.hoisted(() => {
  Object.assign(globalThis, {
    window: globalThis, addEventListener() {}, location: { pathname: '/p/x/edit', search: '' }, history: { pushState() {}, replaceState() {} },
    document: { hidden: false, visibilityState: 'visible', addEventListener() {}, querySelector: () => null },
  });
});
vi.mock('../lib/events', () => ({ onServerEvent() {}, tellServer() {}, connect() {} }));

// As much of the browser's database as is used here. It outlives the page.
type Row = { key: (string | number)[]; value: unknown };
type Stores = Record<string, { keyPath?: string; rows: Map<string, Row> }>;
interface Request { result?: unknown; onsuccess?: () => void; onupgradeneeded?: () => void }
const within = (key: Row['key'], wanted: unknown) => (wanted instanceof Range ? key[0] === wanted.first : JSON.stringify(key) === JSON.stringify([wanted].flat()));
class Range { constructor(readonly first: unknown) {} }
const later = () => new Promise<void>((resolve) => setImmediate(resolve));

let databases: Record<string, Stores> = {};
let written: unknown[] = [];
let running = Promise.resolve();

function transaction(stores: Stores) {
  const jobs: (() => void)[] = [];
  const ask = (work: () => unknown): Request => {
    const request: Request = {};
    jobs.push(() => {
      request.result = work();
      request.onsuccess?.();
    });
    return request;
  };
  const open: { oncomplete?: () => void; objectStore: (name: string) => object } = {
    objectStore: (name) => {
      const { rows, keyPath } = stores[name]!;
      const all = (wanted?: unknown) => [...rows].filter(([, { key }]) => wanted === undefined || within(key, wanted));
      return {
        get: (key: unknown) => ask(() => structuredClone(all(key)[0]?.[1].value)),
        getAll: (wanted?: unknown) => ask(() => structuredClone(all(wanted).map(([, { value }]) => value))),
        delete: (wanted: unknown) => ask(() => all(wanted).forEach(([id]) => rows.delete(id))),
        put: (value: Record<string, unknown>, own?: Row['key']) => {
          const key = own ?? [value[keyPath!] as string];
          written.push(key);
          const copy = structuredClone(value);
          return ask(() => rows.set(JSON.stringify(key), { key, value: copy }));
        },
      };
    },
  };
  // One after the other, each until nothing more is asked for.
  running = running.then(async () => {
    for (await later(); jobs.length; await later()) jobs.shift()!();
    open.oncomplete?.();
  });
  return open;
}
const browser = {
  indexedDB: {
    open(name: string) {
      const fresh = !databases[name];
      const stores = (databases[name] ??= {});
      const result = { createObjectStore: (store: string, { keyPath }: { keyPath?: string } = {}) => (stores[store] = { rows: new Map(), ...(keyPath ? { keyPath } : {}) }), transaction: () => transaction(stores) };
      const request: Request = { result };
      setImmediate(() => {
        if (fresh) request.onupgradeneeded?.();
        request.onsuccess?.();
      });
      return request;
    },
  },
  IDBKeyRange: { bound: ([first]: unknown[]) => new Range(first) },
};

const copy = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T;
let disk: { project: Project; rev: number };

/** The app as it is after the page was loaded. */
async function load() {
  vi.resetModules();
  const [{ api, ApiFailure }, project, { forgetSteps }] = [await import('../lib/api'), await import('./project'), await import('./steps')];
  vi.spyOn(api, 'openProject').mockImplementation(async () => ({ ...copy(disk), jobs: [] }));
  vi.spyOn(api, 'saveProject').mockImplementation(async (sent, rev) => {
    // The page of an earlier test may still have been about to save its own project.
    if (sent.id !== disk.project.id || rev !== disk.rev) throw new ApiFailure('conflict', 'This project was changed in another window.', undefined, 409);
    disk = { project: copy(sent), rev: rev + 1 };
    return { rev: disk.rev };
  });
  await project.openProject(disk.project.id);
  const history = () => project.useProjectStore.getState().history;
  return {
    ...project, forgetSteps, history,
    texts: () => project.getSequence().tracks.flatMap((t) => t.clips.flatMap((c) => c.text?.text ?? [])),
    steps: () => history().past.map((step) => step.title),
    async save() {
      await project.saveNow();
      for (let i = 0; i < 5; i++) await later().then(() => running);
    },
  };
}

beforeEach(() => {
  Object.assign(globalThis, browser);
  databases = {};
  written = [];
  disk = { project: copy(makeProject('Spring', 'edit')), rev: 1 };
});

describe('undo after the page was loaded again', () => {
  it('goes on where it was, in both directions', async () => {
    const before = await load();
    for (const text of ['One', 'Two', 'Three']) before.run('add_text', { text, at: 0, duration: 2 });
    before.undoHere();
    await before.save();
    const now = await load();
    expect([now.texts(), now.steps(), now.history().future.length]).toEqual([['One', 'Two'], before.steps(), 1]);
    now.redoHere();
    now.undoHere();
    now.undoHere();
    now.undoHere();
    expect(now.texts()).toEqual([]);
    now.redoHere();
    expect(now.texts()).toEqual(['One']);
  });

  it('knows what came before as lines, each of them once', async () => {
    disk.project.log = [{ at: 5, title: 'Long ago', actor: 'human' }];
    const before = await load();
    before.run('add_text', { text: 'One', at: 0, duration: 2 });
    await before.save();
    const { past, before: lines, forgot } = (await load()).history();
    expect([past.length, lines?.map(({ title }) => title), forgot]).toEqual([1, ['Long ago'], true]);
  });

  it('counts what is done now as new steps', async () => {
    const before = await load();
    before.runTogether('First', (how) => before.run('add_text', { text: 'One', at: 0, duration: 2 }, how));
    await before.save();
    const now = await load();
    now.runTogether('Second', (how) => now.run('add_text', { text: 'Two', at: 0, duration: 2 }, how));
    expect(now.steps()).toEqual(['First', 'Second']);
    expect(new Set(now.history().past.map(({ id }) => id)).size).toBe(2);
    await now.save();
    expect((await load()).steps()).toEqual(['First', 'Second']);
  });

  it('can bring a scene back whose clip was deleted', async () => {
    const before = await load();
    const { clipId } = before.run('add_ready_scene', { scene: 'name', at: 0 })!.output as { clipId: string };
    before.run('delete_clips', { clipIds: [clipId] });
    await before.save();
    const now = await load();
    now.undoHere();
    expect(now.getSequence().tracks.flatMap((t) => t.clips.map((c) => c.id))).toContain(clipId);
    expect(orphans(now.getProject())).toBe(0);
  });

  it('starts anew when the project is not as it was any more, or the steps are of another day', async () => {
    const before = await load();
    before.run('add_text', { text: 'One', at: 0, duration: 2 });
    await before.save();
    disk = { ...disk, rev: disk.rev + 1 };
    expect((await load()).history()).toMatchObject({ past: [], before: [{ title: before.steps()[0] }] });
    disk = { ...disk, rev: disk.rev - 1 };
    expect((await load()).steps()).toHaveLength(1);
    const inAWeek = Date.now() + 7 * 86_400_000;
    vi.spyOn(Date, 'now').mockReturnValue(inAWeek);
    expect((await load()).steps()).toEqual([]);
    vi.mocked(Date.now).mockRestore();
    expect((await load()).steps(), 'they were thrown away').toEqual([]);
  });
});

it('waits for them while the page is busy with something else, and not for a browser that never answers', async () => {
  const before = await load();
  before.run('add_text', { text: 'One', at: 0, duration: 2 });
  await before.save();
  vi.useFakeTimers({ toFake: ['setTimeout'] });
  const found = (await import('./steps')).takeSteps(disk.project, disk.rev);
  vi.advanceTimersByTime(60_000);
  expect((await found)?.past).toHaveLength(1);
  vi.resetModules();
  Object.assign(globalThis, { indexedDB: { open: () => ({}) } });
  const never = (await import('./steps')).takeSteps(disk.project, disk.rev);
  await vi.advanceTimersByTimeAsync(2100);
  expect(await never).toBeNull();
  vi.useRealTimers();
});

it('writes only what is new, and everything when another window has written since', async () => {
  const [one, other] = [await load(), await load()];
  const steps = () => written.splice(0).filter((key) => (key as unknown[]).length === 2).length;
  for (const text of ['One', 'Two']) {
    one.run('add_text', { text, at: 0, duration: 2 });
    await one.save();
    expect(steps()).toBe(1);
  }
  one.undoHere();
  one.run('add_text', { text: 'Three', at: 0, duration: 2 });
  await one.save();
  expect([steps(), one.texts()]).toEqual([1, ['One', 'Three']]);
  // The other window takes over what this one has saved, and has only its own steps.
  other.run('set_brand', { name: 'Theirs' });
  await other.save();
  expect(steps()).toBe(1);
  one.run('add_text', { text: 'Four', at: 0, duration: 2 });
  await one.save();
  expect([one.useProjectStore.getState().save, steps()]).toEqual(['saved', 3]);
  const now = await load();
  now.undoHere();
  now.undoHere();
  expect([now.texts(), now.getProject().brand.name]).toEqual([['One'], 'Theirs']);
});

it('forgets the steps of a project that was deleted, and does without where the browser keeps nothing', async () => {
  const one = await load();
  one.run('add_text', { text: 'Secret', at: 0, duration: 2 });
  await one.save();
  expect(JSON.stringify([...databases['cutroom-steps']!.steps!.rows])).toContain('Secret');
  await one.forgetSteps(disk.project.id);
  expect(Object.values(databases['cutroom-steps']!).map(({ rows }) => rows.size)).toEqual([0, 0]);
  Object.assign(globalThis, { indexedDB: undefined });
  const now = await load();
  expect([now.texts(), now.steps()]).toEqual([['Secret'], []]);
  now.run('add_text', { text: 'More', at: 0, duration: 2 });
  await now.save();
  expect(now.useProjectStore.getState().save).toBe('saved');
});
