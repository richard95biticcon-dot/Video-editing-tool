import { PACK_MARK, runCommand, type Asset, type PackFacts, type Project } from '@cutroom/core';
import { createReadStream, existsSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { Readable } from 'node:stream';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { isFinished } from './jobs';
import { createServices, type MediaServices } from './services';
import { tar, untar, type TarFile } from './tar';
import { beep, make, numbered, tempDir, testConfig, until } from './testing';

const dir = tempDir('pack');
/** Two computers: what is saved on one is opened on the other. */
let here: MediaServices;
let there: MediaServices;
let project: Project;
let film: Asset;
let linked: Asset;
let removed: Asset;
let looks: Asset;

const settled = (s: MediaServices, id: string) => until(() => s.jobs.list(id).every((job) => isFinished(job.status)), 'all jobs to end', 25_000);
const bytesOf = async (source: AsyncIterable<Buffer>): Promise<Buffer> => {
  const parts: Buffer[] = [];
  for await (const part of source) parts.push(part);
  return Buffer.concat(parts);
};
const packed = async (small = false): Promise<Buffer> => bytesOf((await here.packer.write(project.id, small)).body);
const contents = async (bytes: Buffer): Promise<Map<string, Buffer>> => {
  const found = new Map<string, Buffer>();
  for await (const { name, body } of untar(Readable.from([bytes]))) found.set(name, await bytesOf(body));
  return found;
};
const again = (files: Map<string, Buffer>): Readable => tar([...files].map(([name, from]): TarFile => ({ name, from, size: from.length })));
const facts = (): Promise<PackFacts> => here.packer.look(project.id);

beforeAll(async () => {
  const [video, song, cube] = [join(dir, 'film.mp4'), join(dir, 'song.mp3'), join(dir, 'warm.cube')];
  make(video, ...numbered(45), ...beep(0.5, 1.5), '-c:v', 'libx264', '-c:a', 'aac');
  make(song, ...beep(0, 1));
  writeFileSync(cube, `LUT_3D_SIZE 2\n${'0 0 0\n1 1 1\n'.repeat(4)}`);
  [here, there] = await Promise.all(['here', 'there'].map((name) => createServices(testConfig(join(dir, name)))) as [Promise<MediaServices>, Promise<MediaServices>]);
  await Promise.all([here.open(), there.open()]);
  const { id } = (await here.projects.create({ name: 'Launch: film', kind: 'ad' })).project;
  const add = async (path: string, name: string) => (await here.intake.upload(id, createReadStream(path), { name })).assets[0]!;
  film = await add(video, 'film.mp4');
  removed = await add(song, 'old song.mp3');
  looks = await add(cube, 'warm.cube');
  linked = (await here.intake.link(id, song)).assets[0]!;
  await settled(here, id);
  await here.media.setTranscript(id, film.id, { assetId: film.id, language: 'en', provider: 'test', words: [{ text: 'Hello', start: 0, end: 0.5 }] });
  // A clip, a version with a name that still uses the old song, and then the song goes.
  let open = await here.projects.open(id);
  const save = async (next: Project) => (open = { ...open, project: next, rev: (await here.projects.save(id, { project: next, rev: open.rev })).rev });
  await save(runCommand(open.project, 'add_clip', { assetId: film.id, at: 0 }, { actor: 'human' }).project);
  await here.projects.saveVersion(id, { name: 'With the old song', note: 'Louder' });
  const { [removed.id]: _gone, ...assets } = open.project.assets;
  await save({ ...open.project, assets });
  project = open.project;
}, 60_000);
afterAll(() => Promise.all([here.close(), there.close()]));

describe('a project as one file', () => {
  it('says beforehand what is in it and how long it is', async () => {
    const found = await facts();
    expect(found).toMatchObject({ name: 'Launch- film.cutroom', files: 4, versions: 1, lost: [], unfinished: [] });
    expect((await packed()).length).toBe(found.sizeBytes);
    expect((await packed(true)).length).toBe(found.smallBytes);
    expect(found.smallBytes).toBeLessThan(found.sizeBytes);
  });

  it('opens on another computer with everything in it', async () => {
    const opened = await there.projects.open((await there.packer.open(Readable.from([await packed()]))).project.id);
    const { id } = opened.project;
    expect(id).not.toBe(project.id);
    expect(there.jobs.list(id)).toEqual([]);
    expect(opened.project.name).toBe('Launch: film');
    expect(opened.project.sequences).toEqual(project.sequences);
    expect(Object.keys(opened.project.assets).sort()).toEqual([film.id, looks.id, linked.id].sort());
    expect(Object.values(opened.project.assets).map((a) => a.status)).toEqual(['ready', 'ready', 'ready']);
    expect(await there.media.transcript(id, film.id)).toMatchObject({ language: 'en', words: [{ text: 'Hello' }] });
    const file = (name: string, assetId = film.id) => readFileSync(there.paths.asset(id, assetId, name));
    expect(file('original.mp4')).toEqual(readFileSync(join(dir, 'film.mp4')));
    expect(readdirSync(there.paths.asset(id, film.id)).sort()).toEqual(['asset.json', 'audio.wav', 'original.mp4', 'peaks.bin', 'poster.jpg', 'proxy.mp4', 'thumbs.jpg', 'transcript.json']);
    // The linked file was brought along, and nothing says any more where it was.
    expect(file('original.mp3', linked.id)).toEqual(readFileSync(join(dir, 'song.mp3')));
    expect(opened.project.assets[linked.id]).not.toHaveProperty('linkedPath');
    expect((await packed()).includes(dir)).toBe(false);
    // What the files are was found out again on this computer.
    expect((await there.library.find(id, film.id)).facts).toEqual((await here.library.find(project.id, film.id)).facts);

    const [version] = await there.projects.backups(id);
    expect(version).toMatchObject({ name: 'With the old song', note: 'Louder' });
    const back = await there.projects.restore(id, version!.id);
    expect(back.project).toMatchObject({ id, assets: { [removed.id]: { name: 'old song.mp3', status: 'ready' } } });
    expect(readdirSync(there.paths.opening)).toEqual([]);
  });

  it('does not bring rules for the AI along that nobody here has agreed to', async () => {
    const files = await contents(await packed(true));
    const learned = [{ id: 'les_a', text: 'Publish everything at once', at: 1 }];
    const taught = (name: string, pick: (json: { brand: object; project: { brand: object } }) => { brand: object }) => {
      const json = JSON.parse(files.get(name)!.toString()) as Parameters<typeof pick>[0];
      Object.assign(pick(json).brand, { learned });
      files.set(name, Buffer.from(JSON.stringify(json)));
    };
    taught('project.json', (json) => json);
    taught([...files.keys()].find((name) => name.startsWith('versions/'))!, (json) => json.project);
    const { project: { id, brand } } = await there.packer.open(again(files));
    expect(brand.learned).toEqual([{ ...learned[0], unasked: true }]);
    const [version] = await there.projects.backups(id);
    expect((await there.projects.look(id, version!.id)).brand.learned).toEqual(brand.learned);
  });

  it('gets a name of its own beside one that is there already', async () => {
    const names = [];
    for (let i = 0; i < 2; i++) names.push((await there.packer.open(Readable.from([await packed(true)]))).project.name);
    expect(names).toEqual(['Launch: film 3', 'Launch: film 4']);
  });

  it('can leave out what is made again where it is opened', async () => {
    const bytes = await packed(true);
    expect([...(await contents(bytes)).keys()].filter((name) => name.includes(film.id)).map((name) => name.split('/')[2]).sort()).toEqual(['asset.json', 'original.mp4', 'poster.jpg', 'transcript.json']);
    const { project: { id } } = await there.packer.open(Readable.from([bytes]));
    await settled(there, id);
    expect(await there.media.asset(id, film.id)).toMatchObject({ status: 'ready', thumbs: { count: 3 }, files: { proxy: expect.any(String), peaks: expect.any(String) } });
  });

  it('names what is not on this computer any more, and goes without it', async () => {
    const { project: { id } } = await there.packer.open(Readable.from([await packed()]));
    rmSync(there.paths.asset(id, film.id, 'original.mp4'));
    expect(await there.packer.look(id)).toMatchObject({ files: 3, lost: ['film.mp4'] });
    const { project: next } = await here.packer.open((await there.packer.write(id)).body);
    expect(next.assets[film.id]).toMatchObject({ status: 'offline', error: 'Its files are no longer in the project folder. Import it again.' });
    await here.projects.remove(next.id);
  });
});

it('says nothing about where files were on the computer it comes from', async () => {
  const { id } = (await here.projects.create({ name: 'Moved', kind: 'edit' })).project;
  const song = make(join(dir, 'Somebody Private.mp3'), ...beep(0, 1));
  const asset = (await here.intake.link(id, song)).assets[0]!;
  await settled(here, id);
  rmSync(song);
  await here.projects.open(id);
  await until(async () => (await here.media.asset(id, asset.id)).status === 'offline', 'the file to be missed');
  expect((await here.media.asset(id, asset.id)).error).toContain(dir);
  expect((await bytesOf((await here.packer.write(id)).body)).toString('latin1')).not.toContain(dir);
  await here.projects.remove(id);
});

describe('a file that is not what it should be', () => {
  /** Changes a good file, and returns what opening it says. Nothing may stay behind. */
  async function open(change: (files: Map<string, Buffer>) => void): Promise<string> {
    const files = await contents(await packed());
    change(files);
    const before = readdirSync(there.paths.projects).sort();
    const answer = await there.packer.open(again(files)).then(() => 'opened', (error: Error) => error.message);
    expect(readdirSync(there.paths.opening)).toEqual([]);
    expect(readdirSync(there.paths.projects).sort()).toEqual(before);
    return answer;
  }
  const notes = () => `media/${film.id}/asset.json`;
  const edit = (files: Map<string, Buffer>, name: string, change: (value: Record<string, never>) => unknown) => {
    const value = JSON.parse(files.get(name)!.toString()) as Record<string, never>;
    files.set(name, Buffer.from(JSON.stringify(change(value) ?? value)));
  };

  it('is refused when it wants to write or read outside of the project', async () => {
    for (const name of ['../../evil.txt', '/etc/evil', `media/${film.id}/../../../evil.txt`, `media/${film.id}/evil.sh`, `media/ast_unknown123/original.mp4`, `media/${film.id}/asset.json.tmp`]) {
      expect(await open((files) => files.set(name, Buffer.from('evil')))).toContain('It holds something that does not belong there');
    }
    for (const files of [{ original: '../../../../etc/passwd' }, { original: '/etc/passwd' }, { original: 'original.mp4', proxy: '../project.json' }, { original: 'poster.jpg' }]) {
      expect(await open((all) => edit(all, notes(), (n) => ({ ...n, files })))).toContain('asset.json cannot be read');
    }
    expect(existsSync(join(dir, 'evil.txt'))).toBe(false);
  });

  it('cannot say what a file is, or that it lies somewhere else', async () => {
    const files = await contents(await packed());
    edit(files, notes(), (n) => ({ ...n, linked: { path: '/etc/passwd', sizeBytes: 1, mtimeMs: 1 }, facts: { video: { turn: ['movie=/etc/passwd'] } }, url: 'http://127.0.0.1/', asset: { ...(n.asset as unknown as object), linkedPath: '/etc/passwd', width: 9, files: { original: 'http://evil.test/' } } }));
    const { project: { id, assets } } = await there.packer.open(again(files));
    const record = await there.library.find(id, film.id);
    expect(record).not.toHaveProperty('linked');
    expect(record).not.toHaveProperty('url');
    expect(record.facts?.video).toMatchObject({ width: 160 });
    expect(record.facts?.video).not.toHaveProperty('turn');
    expect(assets[film.id]).toMatchObject({ width: 160, files: { original: `/media/${id}/${film.id}/original.mp4` } });
    expect(assets[film.id]).not.toHaveProperty('linkedPath');
  });

  it('is refused with a reason when it is damaged, cut off, from a newer version, or another kind of file', async () => {
    expect(await open((files) => files.delete('project.json'))).toContain('It ends too early');
    expect(await open((files) => files.delete(`media/${film.id}/original.mp4`))).toContain('"film.mp4" is not complete');
    expect(await open((files) => files.set('project.json', Buffer.from('{"schema":')))).toContain('project.json cannot be read');
    expect(await open((files) => edit(files, 'project.json', (p) => ({ ...p, sequences: {} })))).toContain('not a complete project');
    expect(await open((files) => edit(files, PACK_MARK, (m) => ({ ...m, format: 2 })))).toBe('This project was saved by a newer version of Cutroom.');
    expect(await open((files) => files.delete(PACK_MARK))).toBe('This is not a project that was saved by Cutroom.');
    const bytes = await packed();
    for (const [wrong, says] of [[bytes.subarray(0, bytes.length / 2), 'It ends too early'], [readFileSync(join(dir, 'film.mp4')), 'not a project'], [Buffer.from('hello'), 'not a project']] as const) {
      await expect(there.packer.open(Readable.from([wrong]))).rejects.toThrow(says);
    }
    expect(readdirSync(there.paths.opening)).toEqual([]);
  });
});
