import { makeAsset, type Asset } from '@cutroom/core';
import { copyFileSync, createReadStream, mkdirSync, renameSync, writeFileSync } from 'node:fs';
import fs from 'node:fs/promises';
import { syncBuiltinESMExports } from 'node:module';
import { dirname, join } from 'node:path';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { isFinished } from './jobs';
import { createServices, type MediaServices } from './services';
import { beep, make, numbered, tempDir, testConfig, until } from './testing';

const dir = tempDir('missing');
let count = 0;
let root = '';
const at = (...name: string[]) => {
  const path = join(root, ...name);
  mkdirSync(dirname(path), { recursive: true });
  return path;
};
const film = join(dir, 'film.mp4');
let services: MediaServices;
let projectId: string;

beforeAll(async () => {
  make(film, ...numbered(30), ...beep(0.2, 0.5), '-c:v', 'libx264', '-c:a', 'aac');
  services = await createServices(testConfig(join(dir, 'data')));
  await services.open();
});
afterAll(() => services.close());
beforeEach(async () => {
  root = join(dir, `files ${count++}`);
  projectId = (await services.projects.create({ name: 'Test', kind: 'edit' })).project.id;
});

const settled = () => until(() => services.jobs.list(projectId).every((job) => isFinished(job.status)), 'all jobs to end', 25_000);
const asset = (id: string): Promise<Asset> => services.media.asset(projectId, id);
const put = (...name: string[]): string => {
  const path = at(...name);
  copyFileSync(film, path);
  return path;
};
const XMEML = '<?xml version="1.0" encoding="UTF-8"?>\n<!DOCTYPE xmeml>\n<xmeml version="5"><sequence id="s"><name>Café</name></sequence></xmeml>';

describe('timelines of other programs', () => {
  it('are handed on as they are, and nothing is made from them', async () => {
    const path = at('Launch.xml');
    writeFileSync(path, XMEML);
    expect(await services.intake.link(projectId, path)).toEqual({ assets: [], bins: [], skipped: [], timelines: [{ name: 'Launch.xml', text: XMEML, path }] });
    writeFileSync(path, Buffer.from(`\ufeff${XMEML}`, 'utf16le'));
    expect((await services.intake.link(projectId, path)).timelines).toEqual([{ name: 'Launch.xml', text: XMEML, path }]);
  });

  it('come out of a folder together with its media, other papers do not', async () => {
    put('shoot', 'a.mp4');
    writeFileSync(at('shoot', 'cut.edl'), 'TITLE: CUT\nFCM: NON-DROP FRAME\n\n001  A001     V     C        01:00:00:00 01:00:01:00 00:00:00:00 00:00:01:00\n');
    writeFileSync(at('shoot', 'C0001M01.XML'), '<?xml version="1.0"?>\n<NonRealTimeMeta/>');
    writeFileSync(at('shoot', 'Film.fcpxmld', 'Info.fcpxml'), '<?xml version="1.0"?>\n<fcpxml version="1.10"/>');
    const { assets, skipped, timelines } = await services.intake.link(projectId, join(root, 'shoot'));
    expect(assets.map((a) => a.name)).toEqual(['a.mp4']);
    expect(skipped.map((s) => s.name)).toEqual(['C0001M01.XML']);
    expect(timelines!.map((t) => t.name).sort()).toEqual(['Film.fcpxmld', 'cut.edl']);
  });
});

describe('looking for files', () => {
  it('says which of them are where another program had them', async () => {
    const [here, folder] = [put('A 001.mp4'), dirname(put('sub', 'b.mp4'))];
    const paths = [join(root, 'gone.mov'), here, folder, 'A 001.mp4', '\\\\server\\share\\a.mov', '//server/share/a.mov', '/net/server/a.mov'];
    expect(await services.intake.look({ paths })).toEqual({ files: [{ name: 'A 001.mp4', path: here }] });
  });

  it('never asks another computer', async () => {
    const asked = vi.spyOn(fs, 'stat');
    syncBuiltinESMExports();
    await services.intake.look({ paths: ['\\\\203.0.113.7\\share\\a.mov', '//203.0.113.7/share/a.mov', '/net/203.0.113.7/a.mov', film] });
    expect(asked.mock.calls.map(([path]) => path)).toEqual([film]);
    asked.mockRestore();
    syncBuiltinESMExports();
  });

  it('finds them by name in a folder, in capitals or with another ending too', async () => {
    const found = [put('Raid', 'day 1', 'a001.MP4'), put('Raid', 'day 2', 'B002.mp4'), put('Raid', 'proxy', 'A001.mp4')];
    put('Raid', 'other.mp4');
    const { files, cutShort } = await services.intake.look({ folder: ` "${join(root, 'Raid')}" `, names: ['A001.mp4', 'b002.mov', 'C003.mov'] });
    expect(files.map((f) => f.path).sort()).toEqual(found.sort());
    expect(cutShort).toBeUndefined();
    await expect(services.intake.look({ folder: join(root, 'nowhere'), names: [] })).rejects.toMatchObject({ code: 'not_found', status: 404 });
    await expect(services.intake.look({ folder: 'Movies', names: [] })).rejects.toMatchObject({ code: 'invalid' });
  });
});

describe('a file that is not where it was', () => {
  it('is linked to its new place and keeps what was made from it', async () => {
    const path = put('talk.mp4');
    const { assets: [linked] } = await services.intake.link(projectId, path);
    await settled();
    await services.media.setTranscript(projectId, linked!.id, { assetId: linked!.id, language: 'en', provider: 'test', words: [{ text: 'Hi', start: 0, end: 0.2 }] });
    const before = await asset(linked!.id);
    const moved = at('elsewhere', 'talk one.mp4');
    renameSync(path, moved);
    expect((await services.projects.open(projectId)).project.assets[linked!.id]).toMatchObject({ status: 'offline', error: expect.stringContaining('"Find missing files"') });
    expect(await services.importer.relink(projectId, linked!.id, moved)).toEqual({ ...before, linkedPath: moved });
    expect(await services.media.file(projectId, linked!.id, 'original')).toBe(moved);
    expect(services.jobs.list(projectId)).toHaveLength(1);
    expect((await services.projects.open(projectId)).project.assets[linked!.id]).toMatchObject({ status: 'ready', hasTranscript: true });
  });

  it('is read anew when another file lies there', async () => {
    const { assets: [linked] } = await services.intake.link(projectId, put('talk.mp4'));
    await settled();
    const other = at('other.mp4');
    make(other, ...numbered(60), '-c:v', 'libx264');
    await services.importer.relink(projectId, linked!.id, other);
    await settled();
    const now = await asset(linked!.id);
    expect(now).toMatchObject({ status: 'ready', hasAudio: false, linkedPath: other });
    expect(now.duration).toBeCloseTo(2, 1);
  });

  it('goes into the folder of the library that is named with it', async () => {
    const { assets, bins } = await services.intake.link(projectId, put('A001.mp4'), 'Launch');
    const again = await services.intake.link(projectId, put('A002.mp4'), 'Launch');
    expect(bins).toEqual([{ id: assets[0]!.binId, name: 'Launch', parentId: null }]);
    expect(again.assets[0]!.binId).toBe(assets[0]!.binId);
  });

  it('stays as it is when the new place holds nothing that can be used', async () => {
    const { assets: [linked] } = await services.intake.link(projectId, put('talk.mp4'));
    await settled();
    const text = at('readme.txt');
    writeFileSync(text, 'Nothing to see');
    const before = await asset(linked!.id);
    await expect(services.importer.relink(projectId, linked!.id, text)).rejects.toThrow(/text file/);
    await expect(services.importer.relink(projectId, linked!.id, join(root, 'no.mp4'))).rejects.toMatchObject({ status: 404 });
    await expect(services.importer.relink(projectId, linked!.id, 'talk.mp4')).rejects.toMatchObject({ status: 404 });
    expect(await asset(linked!.id)).toEqual(before);
  });

  it('is refused for a copy, which has no place outside', async () => {
    const { assets: [copy] } = await services.intake.upload(projectId, createReadStream(film), { name: 'film.mp4' });
    await expect(services.importer.relink(projectId, copy!.id, film)).rejects.toMatchObject({ code: 'conflict' });
  });
});

it('keeps what a stand-in says when the project is opened again', async () => {
  const { project, rev } = await services.projects.open(projectId);
  const named = makeAsset({ id: 'ast_standin00001', kind: 'video', name: 'A001.mov', status: 'offline', error: 'Show the folder it is in.', linkedPath: '/Volumes/Raid/A001.mov' });
  const lost = makeAsset({ id: 'ast_lost00000001', kind: 'video', name: 'b.mov', status: 'ready', sizeBytes: 500 });
  await services.projects.save(projectId, { rev, project: { ...project, assets: { [named.id]: named, [lost.id]: lost } } });
  services.library.forget(projectId);
  const { assets } = (await services.projects.open(projectId)).project;
  expect(assets[named.id]).toMatchObject({ status: 'offline', error: 'Show the folder it is in.', linkedPath: '/Volumes/Raid/A001.mov' });
  expect(assets[lost.id]).toMatchObject({ status: 'offline', error: expect.stringMatching(/no longer in the project folder/) });
});
