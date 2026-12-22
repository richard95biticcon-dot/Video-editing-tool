import { makeAsset, makeId, SCHEMA_VERSION, type Asset, type Project } from '@cutroom/core';
import { existsSync, readdirSync, readFileSync, rmSync, truncateSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Library, type AssetRecord } from './library';
import { Paths } from './paths';
import { KEEP_TRASH_MS, Projects, thin } from './projects';
import { recorder, tempDir } from './testing';

const HOUR = 3_600_000;
const DAY = 24 * HOUR;

let paths: Paths;
let events: ReturnType<typeof recorder>['events'];
let library: Library;
let projects: Projects;
let stopped: string[];

/** What a restart of the server does: everything is read from the disk again. */
function restart(): void {
  const { hub, events: heard } = recorder();
  events = heard;
  library = new Library(paths, hub);
  stopped = [];
  projects = new Projects(paths, library, { wake: async () => {}, stop: async (_, id) => void stopped.push(id), jobs: () => [], dropJobs: async () => {} });
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-05-01T12:00:00') });
  vi.spyOn(console, 'warn').mockImplementation(() => {});
  paths = new Paths(tempDir('projects'));
  restart();
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

const later = (ms: number) => vi.setSystemTime(Date.now() + ms);

/** Puts a finished import into the media folder, as if it had just arrived. */
async function arrive(projectId: string, fields: Partial<Asset> = {}, extra: Partial<AssetRecord> = {}): Promise<Asset> {
  const asset = makeAsset({ kind: 'video', name: 'clip.mp4', duration: 4, width: 640, height: 360, sizeBytes: 5, mime: 'video/mp4', ...fields });
  await library.add(projectId, { asset, files: { original: 'original.mp4', poster: 'poster.jpg' }, edition: 0, ...extra });
  for (const name of ['original.mp4', 'poster.jpg']) writeFileSync(paths.asset(projectId, asset.id, name), name);
  return library.asset(projectId, await library.find(projectId, asset.id));
}

const withAsset = (project: Project, asset: Asset): Project => ({ ...project, assets: { ...project.assets, [asset.id]: asset } });
const without = (project: Project, id: string): Project => ({ ...project, assets: Object.fromEntries(Object.entries(project.assets).filter(([key]) => key !== id)) });
const isThere = (projectId: string, assetId: string) => existsSync(paths.asset(projectId, assetId, 'original.mp4'));
const documentOf = (projectId: string) => paths.project(projectId, 'project.json');

async function created(): Promise<Project> {
  return (await projects.create({ name: 'Launch', kind: 'ad' })).project;
}

describe('saving', () => {
  it('counts up, and survives a restart', async () => {
    const project = await created();
    expect(await projects.save(project.id, { rev: 1, project: { ...project, name: 'Launch video' } })).toEqual({ rev: 2 });
    restart();
    expect(await projects.open(project.id)).toMatchObject({ rev: 2, project: { name: 'Launch video' }, jobs: [] });
    expect(readdirSync(paths.project(project.id)).filter((name) => name.includes('tmp'))).toEqual([]);
  });

  it('refuses a save that is based on an older version', async () => {
    const project = await created();
    await projects.save(project.id, { rev: 1, project: { ...project, name: 'From window A' } });
    await expect(projects.save(project.id, { rev: 1, project: { ...project, name: 'From window B' } })).rejects.toMatchObject({ code: 'conflict', status: 409 });
    expect((await projects.open(project.id)).project.name).toBe('From window A');
  });

  it('accepts the same save twice, because the first answer may have got lost', async () => {
    const project = await created();
    const save = () => projects.save(project.id, { rev: 1, project: structuredClone({ ...project, name: 'Once' }) });
    expect(await save()).toEqual({ rev: 2 });
    expect(await save()).toEqual({ rev: 2 });
  });

  it('saves one after the other when several arrive at once', async () => {
    const project = await created();
    const all = await Promise.allSettled([1, 1, 1].map((rev, i) => projects.save(project.id, { rev, project: { ...project, name: `Save ${i}` } })));
    expect(all.map((r) => r.status)).toEqual(['fulfilled', 'rejected', 'rejected']);
  });

  it.each<[what: string, change: (p: Project) => unknown]>([
    ['nothing', () => null],
    ['another project', (p) => ({ ...p, id: 'prj_someoneelse' })],
    ['no timelines', (p) => ({ ...p, sequences: undefined })],
    ['an open timeline that is not there', (p) => ({ ...p, activeSequenceId: 'seq_gone000000' })],
    ['a timeline without tracks', (p) => ({ ...p, sequences: { [p.activeSequenceId]: { ...p.sequences[p.activeSequenceId], tracks: null } } })],
    ['media whose id is a path', (p) => ({ ...p, assets: { '../../x': { id: '../../x' } } })],
  ])('refuses %s and keeps what it has', async (_, change) => {
    const project = await created();
    const before = readFileSync(documentOf(project.id), 'utf8');
    await expect(projects.save(project.id, { rev: 1, project: change(project) as Project })).rejects.toMatchObject({ code: 'invalid', status: 422 });
    expect(readFileSync(documentOf(project.id), 'utf8')).toBe(before);
  });
});

describe('opening', () => {
  it('takes facts from the files and names from the person', async () => {
    const project = await created();
    const asset = await arrive(project.id, { status: 'processing', role: 'broll', tags: ['old'] });
    // The browser saves what it knew at this moment, and has changed some of it.
    const { role: _role, ...edited } = { ...asset, name: 'Hero shot', tags: ['new'], favorite: true, duration: 999, status: 'processing' as const };
    await projects.save(project.id, { rev: 1, project: withAsset(project, edited) });
    await library.change(project.id, asset.id, (r) => void Object.assign(r.asset, { status: 'ready', loudness: -14, silences: [[0, 1]] }));
    // News about the file already carries the new name.
    expect(events.filter((e) => e.type === 'asset').at(-1)).toMatchObject({ asset: { name: 'Hero shot', tags: ['new'], status: 'ready' } });
    restart();
    const opened = (await projects.open(project.id)).project.assets[asset.id]!;
    expect(opened).toMatchObject({ name: 'Hero shot', tags: ['new'], favorite: true, duration: 4, status: 'ready', loudness: -14, files: { original: `/media/${project.id}/${asset.id}/original.mp4` } });
    expect(opened).not.toHaveProperty('role');
  });

  it('adds media that finished while the browser was closed, in its folder', async () => {
    const project = await created();
    const bin = { id: makeId('bin'), name: 'Day 1', parentId: null };
    const asset = await arrive(project.id, { binId: bin.id }, { bins: [bin] });
    restart();
    const opened = await projects.open(project.id);
    expect(opened.project.assets[asset.id]).toMatchObject({ name: 'clip.mp4', binId: bin.id });
    expect(opened.project.bins).toEqual({ [bin.id]: bin });
    // What the copilot and the vendors get to see is the same.
    expect((await projects.current(project.id)).assets).toHaveProperty(asset.id);
  });

  it('marks media whose files are gone instead of failing', async () => {
    const project = await created();
    await projects.save(project.id, { rev: 1, project: withAsset(project, makeAsset({ kind: 'video', name: 'lost.mp4' })) });
    expect(Object.values((await projects.open(project.id)).project.assets)).toMatchObject([{ name: 'lost.mp4', status: 'offline', files: {}, error: expect.stringMatching(/Import it again/) }]);
  });

  it('says so when there is no such project', async () => {
    await expect(projects.open('prj_nothere0001')).rejects.toMatchObject({ code: 'not_found', status: 404 });
    await expect(projects.open('../../etc')).rejects.toMatchObject({ code: 'not_found', status: 404 });
  });
});

describe('the trash', () => {
  /** A project with one asset that is saved in it. */
  async function withMedia() {
    const project = await created();
    const asset = await arrive(project.id);
    const full = withAsset((await projects.open(project.id)).project, asset);
    const { rev } = await projects.save(project.id, { rev: 1, project: full });
    return { id: project.id, asset, full, rev };
  }

  it('keeps removed media, and gives it back untouched when the removal is undone', async () => {
    const { id, asset, full, rev } = await withMedia();
    const removed = await projects.save(id, { rev, project: without(full, asset.id) });
    expect(stopped).toEqual([asset.id]);
    expect((await library.find(id, asset.id)).trashedAt).toBe(Date.now());
    expect((await projects.open(id)).project.assets).toEqual({});
    await projects.save(id, { rev: removed.rev, project: full });
    expect((await library.find(id, asset.id)).trashedAt).toBeUndefined();
    expect((await projects.open(id)).project.assets[asset.id]).toEqual(asset);
    expect(isThere(id, asset.id)).toBe(true);
  });

  it('leaves media alone that a window has never heard of', async () => {
    const project = await created();
    // Arrives after the window opened the project, and the news has not reached it yet when it saves.
    const asset = await arrive(project.id);
    await projects.save(project.id, { rev: 1, project });
    expect((await library.find(project.id, asset.id)).trashedAt).toBeUndefined();
    expect((await projects.open(project.id)).project.assets).toHaveProperty(asset.id);
  });

  it('notices the removal of media that was added when the project was opened', async () => {
    const project = await created();
    const asset = await arrive(project.id);
    const opened = await projects.open(project.id);
    expect(opened.project.assets).toHaveProperty(asset.id);
    await projects.save(project.id, { rev: 1, project: without(opened.project, asset.id) });
    expect((await library.find(project.id, asset.id)).trashedAt).toBe(Date.now());
  });

  it('deletes after seven days, never earlier', async () => {
    const { id, asset, full, rev } = await withMedia();
    await projects.save(id, { rev, project: without(full, asset.id) });
    later(KEEP_TRASH_MS - 1000);
    await projects.purge();
    expect(isThere(id, asset.id)).toBe(true);
    later(DAY);
    restart();
    await projects.purge();
    expect(isThere(id, asset.id)).toBe(false);
    expect(existsSync(paths.asset(id, asset.id))).toBe(false);
  });

  it('keeps media that a version of the last seven days still uses', async () => {
    const { id, asset, full, rev } = await withMedia();
    const gone = await projects.save(id, { rev, project: without(full, asset.id) });
    // Brought back and removed again on day six: the version in between is a backup of that day.
    later(6 * DAY);
    const back = await projects.save(id, { rev: gone.rev, project: full });
    later(HOUR);
    const again = await projects.save(id, { rev: back.rev, project: without(full, asset.id) });
    const trashedAt = (await library.find(id, asset.id)).trashedAt!;
    await library.change(id, asset.id, (r) => void (r.trashedAt = trashedAt - 8 * DAY));
    await projects.purge();
    expect(isThere(id, asset.id)).toBe(true);
    later(8 * DAY);
    await projects.save(id, { rev: again.rev, project: without(full, asset.id) });
    await projects.purge();
    expect(isThere(id, asset.id)).toBe(false);
  });

  it('deletes nothing while a version cannot be read', async () => {
    const { id, asset, full, rev } = await withMedia();
    await projects.save(id, { rev, project: without(full, asset.id) });
    later(8 * DAY);
    writeFileSync(paths.project(id, 'history', `${Date.now()}-9.json`), '{"half');
    const failed = vi.spyOn(console, 'error').mockImplementation(() => {});
    await projects.purge();
    expect(failed).toHaveBeenCalled();
    expect(isThere(id, asset.id)).toBe(true);
  });

  it('never touches media in use, however old', async () => {
    const { id, asset } = await withMedia();
    later(400 * DAY);
    await projects.purge();
    expect(isThere(id, asset.id)).toBe(true);
  });
});

describe('earlier versions', () => {
  it('are kept every two minutes and before every break, and can be brought back with their media', async () => {
    const project = await created();
    const asset = await arrive(project.id);
    let { rev } = await projects.save(project.id, { rev: 1, project: withAsset({ ...project, name: 'before lunch' }, asset) });
    const save = async (name: string) => void ({ rev } = await projects.save(project.id, { rev, project: { ...project, name } }));
    later(HOUR);
    for (let second = 0; second <= 300; second += 10) {
      later(10_000);
      await save(`${second} s`);
    }
    const versions = await projects.backups(project.id);
    const names = versions.map(({ id }) => JSON.parse(readFileSync(paths.project(project.id, 'history', `${id}.json`), 'utf8')).project.name);
    expect(names).toEqual(['240 s', '120 s', '0 s', 'before lunch', 'Launch']);
    expect((await library.find(project.id, asset.id)).trashedAt).toBeDefined();

    const restored = await projects.restore(project.id, versions[3]!.id);
    expect(restored).toMatchObject({ rev: rev + 1, project: { name: 'before lunch', assets: { [asset.id]: { status: 'ready' } } } });
    // The way back from a restore made by mistake.
    const newest = (await projects.backups(project.id))[0]!;
    expect((await projects.restore(project.id, newest.id)).project.name).toBe('300 s');
    await expect(projects.restore(project.id, '../../project')).rejects.toMatchObject({ code: 'not_found' });
    await expect(projects.restore(project.id, '1700000000000-3')).rejects.toMatchObject({ code: 'not_found' });
  });

  it('thin out with age, but always about twenty stay', () => {
    const now = Date.now();
    let list: { id: string; savedAt: number; sizeBytes: number }[] = [];
    // Three weeks of work, a version every two minutes for four hours a day.
    for (let day = 21; day >= 0; day--) for (let minute = 240; minute >= 0; minute -= 2) {
      const savedAt = now - day * DAY - minute * 60_000;
      list.push({ id: String(savedAt), savedAt, sizeBytes: 1 });
      const drop = new Set(thin(list, savedAt).map((b) => b.id));
      list = list.filter((b) => !drop.has(b.id));
    }
    expect(list).toHaveLength(20);
    const ages = list.map((b) => (now - b.savedAt) / HOUR).sort((a, b) => a - b);
    expect(ages[0]).toBe(0);
    expect(ages.filter((h) => h <= 1).length).toBeGreaterThanOrEqual(4);
    expect(ages.filter((h) => h <= 48).length).toBeGreaterThanOrEqual(8);
    expect(ages.at(-1)).toBeGreaterThan(14 * 24);
  });
});

describe('versions with a name', () => {
  /** A project that has gone through a few states, each saved minutes after the one before. */
  async function worked(names: string[]) {
    const project = await created();
    let rev = 1;
    const save = async (change: Partial<Project>, minutes = 3) => {
      later(minutes * 60_000);
      ({ rev } = await projects.save(project.id, { rev, project: { ...project, ...change } }));
    };
    for (const name of names) await save({ name });
    return { id: project.id, project, save };
  }

  it('are listed with the others, once, and survive a restart', async () => {
    const { id, save } = await worked(['One', 'Two']);
    const version = await projects.saveVersion(id, { name: 'For the client', note: 'Without the price' });
    expect(version).toMatchObject({ name: 'For the client', note: 'Without the price', savedAt: Date.now() });
    await save({ name: 'Three' });
    await save({ name: 'Four' });
    restart();
    const list = await projects.backups(id);
    expect(list.map((b) => b.name)).toEqual([undefined, 'For the client', undefined, undefined]);
    expect((await projects.restore(id, version.id)).project.name).toBe('Two');
  });

  it('are never cleaned up, however much is saved afterwards', async () => {
    const { id, save } = await worked(['One']);
    const first = await projects.saveVersion(id, { name: 'First cut' });
    await save({ name: 'Two' });
    const second = await projects.saveVersion(id, { name: 'Second cut' });
    for (let i = 0; i < 60; i++) await save({ name: `State ${i}` });
    later(400 * DAY);
    await projects.purge();
    const list = await projects.backups(id);
    expect(list.filter((b) => b.name).map((b) => b.id)).toEqual([second.id, first.id]);
    expect(list.filter((b) => !b.name)).toHaveLength(20);
    // Losing the name does not make one fair game for the clean-up.
    writeFileSync(paths.project(id, 'versions', `${first.id}.name.json`), '{"na');
    for (let i = 0; i < 30; i++) await save({ name: `Later ${i}` });
    expect((await projects.backups(id)).filter((b) => b.name).map((b) => b.name)).toEqual(['Second cut', 'Saved version']);
  });

  it('two of the same state are two versions', async () => {
    const { id } = await worked([]);
    await projects.saveVersion(id, { name: 'A' });
    later(1000);
    await projects.saveVersion(id, { name: 'B' });
    expect((await projects.backups(id)).map((b) => b.name)).toEqual(['B', 'A']);
  });

  it('can be named later, renamed and deleted', async () => {
    const { id, save } = await worked(['One', 'Two', 'Three']);
    const before = (await projects.backups(id))[0]!;
    const kept = await projects.nameVersion(id, before.id, { name: 'The good one' });
    expect(kept).toEqual({ ...before, name: 'The good one' });
    await projects.nameVersion(id, before.id, { name: 'The best one', note: 'Calmer music' });
    await projects.nameVersion(id, before.id, { name: 'The best one' });
    const list = await projects.backups(id);
    expect(list[0]).toEqual({ ...before, name: 'The best one' });
    expect(list).toHaveLength(3);
    await projects.deleteVersion(id, before.id);
    await expect(projects.deleteVersion(id, before.id)).rejects.toMatchObject({ code: 'not_found' });
    // The one the app kept by itself is still there, until it gets old.
    expect((await projects.backups(id))[0]).toEqual(before);
    for (let i = 0; i < 40; i++) await save({ name: `State ${i}` });
    expect((await projects.backups(id)).some((b) => b.id === before.id)).toBe(false);
    for (const bad of ['../../project', '1700000000000-3', '']) await expect(projects.nameVersion(id, bad, { name: 'x' }), bad).rejects.toMatchObject({ code: 'not_found' });
  });

  it('keep their media for as long as they are there', async () => {
    const { id, project, save } = await worked([]);
    const asset = await arrive(id);
    await save({ assets: { [asset.id]: asset } });
    const version = await projects.saveVersion(id, { name: 'With the shot' });
    await save({ assets: {} });
    later(30 * DAY);
    await save({ name: 'A month later' });
    await projects.purge();
    expect(isThere(id, asset.id)).toBe(true);
    await projects.deleteVersion(id, version.id);
    for (let i = 0; i < 40; i++) await save({ name: `State ${i}`, assets: {} });
    later(8 * DAY);
    await projects.purge();
    expect(isThere(project.id, asset.id)).toBe(false);
  });

  it('can be looked at without anything changing', async () => {
    const { id, save } = await worked([]);
    const old = await arrive(id, { name: 'old.mp4' });
    await save({ name: 'Then', assets: { [old.id]: old } });
    const version = await projects.saveVersion(id, { name: 'Then' });
    const fresh = await arrive(id, { name: 'new.mp4' });
    await save({ name: 'Now', assets: { [fresh.id]: fresh } });
    const before = [await projects.open(id), readFileSync(documentOf(id), 'utf8'), await projects.backups(id)];
    const seen = await projects.look(id, version.id);
    // Its media is in the trash by now and still plays. What came later is not in it.
    expect(seen).toMatchObject({ name: 'Then', assets: { [old.id]: { status: 'ready', files: { original: expect.stringContaining(old.id) } } } });
    expect(Object.keys(seen.assets)).toEqual([old.id]);
    expect([await projects.open(id), readFileSync(documentOf(id), 'utf8'), await projects.backups(id)]).toEqual(before);
    expect((await library.find(id, old.id)).trashedAt).toBeDefined();
  });

  it('can be opened as a project of their own', async () => {
    const { id, save } = await worked([]);
    const old = await arrive(id, { name: 'old.mp4' });
    await save({ name: 'Then', assets: { [old.id]: old } });
    const version = await projects.saveVersion(id, { name: 'Client cut' });
    const fresh = await arrive(id, { name: 'new.mp4' });
    await save({ name: 'Kettle', assets: { [fresh.id]: fresh } });
    const copy = await projects.duplicate(id, version.id);
    expect(copy.project).toMatchObject({ name: 'Kettle (Client cut)', assets: { [old.id]: { name: 'old.mp4', status: 'ready' } } });
    expect(Object.keys(copy.project.assets)).toEqual([old.id]);
    expect((await library.find(copy.project.id, old.id)).trashedAt).toBeUndefined();
    expect((await projects.open(id)).project.name).toBe('Kettle');
    later(30 * DAY);
    await projects.remove(id);
    await projects.purge();
    restart();
    expect(isThere(copy.project.id, old.id)).toBe(true);
    expect((await projects.open(copy.project.id)).project.assets).toHaveProperty(old.id);
    await expect(projects.duplicate(copy.project.id, '1700000000000-3')).rejects.toMatchObject({ code: 'not_found' });
    expect(await projects.list()).toHaveLength(1);
  });

  it('bring the project back when its document is damaged', async () => {
    const { id } = await worked([]);
    await projects.saveVersion(id, { name: 'Safe' });
    truncateSync(documentOf(id), 50);
    restart();
    expect((await projects.open(id)).project.name).toBe('Launch');
  });
});

describe('damage', () => {
  async function saved(names: string[]) {
    const project = await created();
    let rev = 1;
    for (const name of names) {
      later(3 * 60_000);
      ({ rev } = await projects.save(project.id, { rev, project: { ...project, name } }));
    }
    return { id: project.id, rev };
  }

  it('falls back to the newest version that can be read', async () => {
    const { id } = await saved(['One', 'Two', 'Three']);
    truncateSync(documentOf(id), 100);
    const [newest] = await projects.backups(id);
    truncateSync(paths.project(id, 'history', `${newest!.id}.json`), 50);
    restart();
    expect(await projects.list()).toMatchObject([{ id, name: 'One' }]);
    const opened = await projects.open(id);
    expect(opened.project.name).toBe('One');
    expect(readdirSync(paths.project(id)).some((name) => name.startsWith('project.json.damaged-'))).toBe(true);
    // And work goes on.
    await projects.save(id, { rev: opened.rev, project: { ...opened.project, name: 'Four' } });
    restart();
    expect((await projects.open(id)).project.name).toBe('Four');
  });

  it('does the same when the document is gone altogether', async () => {
    const { id } = await saved(['One', 'Two']);
    rmSync(documentOf(id));
    restart();
    expect((await projects.open(id)).project.name).toBe('One');
  });

  it('says where everything is when no version is left', async () => {
    const { id } = await saved([]);
    writeFileSync(documentOf(id), '');
    restart();
    await expect(projects.open(id)).rejects.toMatchObject({ code: 'damaged', hint: expect.stringContaining(documentOf(id)) });
    expect(await projects.list()).toMatchObject([{ id, name: 'Damaged project' }]);
  });

  it('leaves a project alone that a newer Cutroom has saved', async () => {
    const { id } = await saved(['One', 'Two']);
    const text = readFileSync(documentOf(id), 'utf8').replace(`"schema":${SCHEMA_VERSION}`, `"schema":${SCHEMA_VERSION + 1}`);
    writeFileSync(documentOf(id), text);
    restart();
    await expect(projects.open(id)).rejects.toMatchObject({ code: 'newer', message: expect.stringMatching(/newer version/) });
    expect(readFileSync(documentOf(id), 'utf8')).toBe(text);
  });

  it('of the notes about one file does not take the others down, nor the file itself', async () => {
    const project = await created();
    const [broken, fine] = [await arrive(project.id), await arrive(project.id)];
    writeFileSync(paths.asset(project.id, broken.id, 'asset.json'), '{"asset":');
    restart();
    expect(Object.keys((await projects.open(project.id)).project.assets)).toEqual([fine.id]);
    expect(isThere(project.id, broken.id)).toBe(true);
  });
});

describe('whole projects', () => {
  it('are listed newest first with a picture', async () => {
    const first = await created();
    later(1000);
    const second = (await projects.create({ name: '  ', kind: 'edit' })).project;
    later(1000);
    const asset = await arrive(first.id);
    await projects.save(first.id, { rev: 1, project: withAsset(first, asset) });
    writeFileSync(join(paths.projects, '.DS_Store'), '');
    expect(await projects.list()).toMatchObject([
      { id: first.id, name: 'Launch', kind: 'ad', assetCount: 1, sequenceCount: 1, posterUrl: `/media/${first.id}/${asset.id}/poster.jpg` },
      { id: second.id, name: 'Untitled', assetCount: 0, posterUrl: null },
    ]);
  });

  it('are copied with media of their own', async () => {
    const project = await created();
    const asset = await arrive(project.id, { name: 'talk.mp4' });
    await projects.save(project.id, { rev: 1, project: withAsset(project, asset) });
    writeFileSync(paths.asset(project.id, asset.id, 'transcript.json'), '{"words":[]}');
    const copy = await projects.duplicate(project.id);
    expect(copy).toMatchObject({ rev: 1, project: { name: 'Launch copy', assets: { [asset.id]: { name: 'talk.mp4', files: { original: `/media/${copy.project.id}/${asset.id}/original.mp4` } } } } });
    expect(copy.project.id).not.toBe(project.id);
    expect(readFileSync(paths.asset(copy.project.id, asset.id, 'transcript.json'), 'utf8')).toBe('{"words":[]}');
    await projects.remove(project.id);
    expect(existsSync(paths.project(project.id))).toBe(false);
    expect(isThere(copy.project.id, asset.id)).toBe(true);
    expect((await projects.list()).map((p) => p.id)).toEqual([copy.project.id]);
    await expect(projects.remove(project.id)).rejects.toMatchObject({ code: 'not_found' });
  });
});
