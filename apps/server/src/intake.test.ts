import type { Asset, ImportResult, Job } from '@cutroom/core';
import { appendFileSync, createReadStream, existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { createServer, type RequestListener, type Server } from 'node:http';
import { createRequire } from 'node:module';
import type { AddressInfo } from 'node:net';
import { dirname, join } from 'node:path';
import { Readable } from 'node:stream';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { isFinished } from './jobs';
import { createSafeFetch } from './net';
import { createServices, type MediaServices } from './services';
import { beep, levels, make, numbered, phonePhoto, photoshop, pixel, tempDir, testConfig, times, u32, until } from './testing';

const dir = tempDir('intake');
const at = (...name: string[]) => {
  const path = join(dir, 'files', ...name);
  mkdirSync(dirname(path), { recursive: true });
  return path;
};

let services: MediaServices;
let web: Server;
let answer: RequestListener;
let site: string;
let projectId: string;
const film = at('film.mp4');
const song = at('song.mp3');

beforeAll(async () => {
  make(film, ...numbered(45), ...beep(0.5, 1.5), '-c:v', 'libx264', '-c:a', 'aac');
  make(song, ...beep(0, 1));
  web = createServer((request, response) => answer(request, response));
  await new Promise<void>((ready) => web.listen(0, '127.0.0.1', ready));
  const host = `127.0.0.1:${(web.address() as AddressInfo).port}`;
  site = `http://${host}`;
  services = await createServices(testConfig(join(dir, 'data')), { fetch: createSafeFetch({ allow: () => [host] }) });
  await services.open();
});
afterAll(async () => {
  web.closeAllConnections();
  web.close();
  await services.close();
});
beforeEach(async () => {
  projectId = (await services.projects.create({ name: 'Test', kind: 'edit' })).project.id;
});

const upload = (path: string, arrival: Partial<Parameters<MediaServices['intake']['upload']>[2]> = {}): Promise<ImportResult> => services.intake.upload(projectId, createReadStream(path), { name: path.split('/').at(-1)!, ...arrival });
const uploadText = (name: string, text: string) => services.intake.upload(projectId, Readable.from([Buffer.from(text)]), { name });
const asset = (id: string): Promise<Asset> => services.media.asset(projectId, id);
/** Waits until nothing is going on in the project any more. */
const settled = () => until(() => services.jobs.list(projectId).every((job) => isFinished(job.status)), 'all jobs to end', 25_000);
const leftovers = () => (existsSync(services.paths.project(projectId, 'incoming')) ? readdirSync(services.paths.project(projectId, 'incoming')) : []);
const stored = (id: string) => readdirSync(services.paths.asset(projectId, id)).sort();

describe('an upload', () => {
  it('is there at once and fills up step by step', async () => {
    const seen: string[] = [];
    const leave = services.events.subscribe((event) => {
      if (event.type !== 'asset' || event.projectId !== projectId) return;
      for (const file of Object.keys(event.asset.files)) if (!seen.includes(file)) seen.push(file);
    });
    const { assets: [first], bins, skipped } = await upload(film, { role: 'broll' });
    expect({ bins, skipped }).toEqual({ bins: [], skipped: [] });
    expect(first).toMatchObject({ name: 'film.mp4', kind: 'video', status: 'processing', role: 'broll', width: 160, height: 120, fps: 30, hasAudio: true, files: { original: `/media/${projectId}/${first!.id}/original.mp4` } });
    expect(first!.duration).toBeCloseTo(1.5, 1);
    await settled();
    leave();
    const done = await asset(first!.id);
    expect(done).toMatchObject({ status: 'ready', thumbs: { count: 3, width: 160, height: 120 }, silences: [[0, expect.closeTo(0.5, 1)]] });
    expect(done).not.toHaveProperty('error');
    expect(done.loudness).toBeLessThan(0);
    expect(stored(first!.id)).toEqual(['asset.json', 'audio.wav', 'original.mp4', 'peaks.bin', 'poster.jpg', 'proxy.mp4', 'thumbs.jpg']);
    // Quick things first: the picture and the waveform are there long before the copies.
    expect(seen.indexOf('poster')).toBeLessThan(seen.indexOf('proxy'));
    expect(readFileSync(services.paths.asset(projectId, first!.id, 'original.mp4')).equals(readFileSync(film))).toBe(true);
    expect(leftovers()).toEqual([]);
  });

  it.each([
    ['Résumé – 日本語 🎬.mp4', 'Résumé – 日本語 🎬.mp4'],
    ['../../../etc/passwd', 'passwd'],
    ['C:\\Users\\me\\clip.mp4', 'clip.mp4'],
    [`${'very long '.repeat(40)}.mp4`, `${'very long '.repeat(19)}very l.mp4`],
    [`${'x'.repeat(195)}🎬🎬.mp4`, `${'x'.repeat(195)}.mp4`],
    ['Cafe\u0301.mp4', 'Café.mp4'],
    ['\u0000\n', 'Untitled'],
  ])('keeps its name %j as %j, and never as a path', async (name, shown) => {
    const { assets: [first] } = await upload(song, { name });
    expect(first!.name).toBe(shown);
    expect(await services.media.file(projectId, first!.id, 'original')).toBe(services.paths.asset(projectId, first!.id, 'original.mp3'));
  });

  it('of a folder comes with bins that match, however many files arrive at once', async () => {
    const all = await Promise.all([['a.mp3', 'Shoot/Day 1'], ['b.mp3', 'Shoot/Day 1'], ['c.mp3', 'Shoot/Day 2'], ['d.mp3', 'Shoot']].map(([name, path]) => upload(song, { name: name!, path: path! })));
    const bins = new Map(all.flatMap((r) => r.bins).map((bin) => [bin.id, bin]));
    expect([...bins.values()].map((b) => b.name).sort()).toEqual(['Day 1', 'Day 2', 'Shoot']);
    const byName = (name: string) => [...bins.values()].find((b) => b.name === name)!;
    expect([byName('Day 1').parentId, byName('Day 2').parentId, byName('Shoot').parentId]).toEqual([byName('Shoot').id, byName('Shoot').id, null]);
    expect(all.map((r) => bins.get(r.assets[0]!.binId!)!.name)).toEqual(['Day 1', 'Day 1', 'Day 2', 'Shoot']);
    // The next drop of the same folder goes into the same bins, also once the project was saved with them.
    const { project, rev } = await services.projects.open(projectId);
    await services.projects.save(projectId, { rev, project });
    expect((await upload(song, { name: 'e.mp3', path: 'Shoot/Day 2/' })).bins.map((b) => b.id)).toEqual([byName('Shoot').id, byName('Day 2').id]);
    // Inside the bin that was open in the browser when it is dropped there.
    expect((await upload(song, { name: 'f.mp3', path: 'Extra', binId: byName('Day 1').id })).bins).toMatchObject([{ name: 'Extra', parentId: byName('Day 1').id }]);
  });

  it.each([['.DS_Store', '', /system/], ['Thumbs.db', '', /system/], ['._clip.mp4', '', /system/], ['clip.mp4.part', '', /unfinished/], ['~$notes.mp4', '', /unfinished/], ['clip.mp4', 'Shoot/.git', /hidden/]])('leaves %s out, with the reason', async (name, path, reason) => {
    expect(await upload(song, { name, path })).toEqual({ assets: [], bins: [], skipped: [{ name, reason: expect.stringMatching(reason) }] });
    expect(leftovers()).toEqual([]);
  });

  it('that is nothing usable leaves nothing behind but the reason', async () => {
    expect((await uploadText('empty.mp4', '')).skipped).toEqual([{ name: 'empty.mp4', reason: expect.stringMatching(/empty/) }]);
    expect((await uploadText('list.mp4', `ffconcat version 1.0\nfile '${film}'\n`)).skipped[0]!.reason).toMatch(/playlist/);
    expect((await uploadText('noise.mov', 'x\0'.repeat(9000))).skipped[0]!.reason).toMatch(/./);
    expect(leftovers()).toEqual([]);
    expect((await services.projects.open(projectId)).project.assets).toEqual({});
    expect(existsSync(services.paths.project(projectId, 'media'))).toBe(false);
  });

  it('that stops halfway leaves nothing behind either', async () => {
    const broken = Readable.from((async function* () {
      yield readFileSync(film).subarray(0, 3000);
      throw Object.assign(new Error('aborted'), { code: 'ECONNRESET' });
    })());
    await expect(services.intake.upload(projectId, broken, { name: 'film.mp4' })).rejects.toThrow();
    expect(leftovers()).toEqual([]);
  });

  it('of a photo from a phone or a Photoshop file gets a copy that browsers can show', async () => {
    const phone = await upload(phonePhoto(at('IMG_0042.HEIC'), { cols: 2, rows: 1, width: 200, height: 120, irot: 3, colours: ['0xc80000', '0x0000c8'] }));
    const solid = await upload(photoshop(at('poster.psd'), [200, 40, 10]));
    const clear = await upload(photoshop(at('bottle.psd'), [200, 40, 10, 255]));
    await settled();
    const ready = await Promise.all([phone, solid, clear].map(({ assets: [first] }) => asset(first!.id)));
    expect(ready).toMatchObject([
      { kind: 'image', status: 'ready', width: 120, height: 200, hasAlpha: false }, { kind: 'image', status: 'ready', width: 64, height: 40, hasAlpha: false }, { kind: 'image', status: 'ready', hasAlpha: true },
    ]);
    const colour = async ({ id }: Asset, file: 'mezzanine' | 'poster', x: number, y: number) => pixel(await services.media.file(projectId, id, file), x, y);
    const [top, bottom] = [await colour(ready[0]!, 'mezzanine', 60, 40), await colour(ready[0]!, 'poster', 60, 160)];
    expect(top[0] - top[2], 'red was on the left and is on top after the turn').toBeGreaterThan(150);
    expect(bottom[2] - bottom[0], 'blue is below').toBeGreaterThan(150);
    expect((await colour(ready[1]!, 'mezzanine', 32, 20))[0]).toBeGreaterThan(190);
    expect((await colour(ready[2]!, 'mezzanine', 8, 20))[3]).toBe(0);
    expect(await colour(ready[2]!, 'mezzanine', 56, 20)).toEqual([200, 40, 10, 255]);
  });

  it('of a look or a font is ready at once', async () => {
    const cube = `LUT_3D_SIZE 2\n${Array.from({ length: 8 }, (_, i) => `${i & 1} ${(i >> 1) & 1} ${(i >> 2) & 1}`).join('\n')}`;
    expect((await uploadText('Warm.cube', cube)).assets).toMatchObject([{ kind: 'lut', status: 'ready', name: 'Warm.cube', files: { original: expect.stringMatching(/original\.cube$/) } }]);
    const brand = createRequire(import.meta.url).resolve('@fontsource/montserrat/files/montserrat-latin-700-normal.woff2');
    expect((await upload(brand, { name: 'Brand.woff2' })).assets).toMatchObject([{ kind: 'font', status: 'ready', mime: 'font/woff2', font: { family: 'Montserrat', weight: 700, italic: false } }]);
    expect((await uploadText('Broken.woff2', `wOF2${'\0'.repeat(80)}`)).skipped).toEqual([{ name: 'Broken.woff2', reason: expect.stringMatching(/damaged/) }]);
  });
});

describe('subtitles', () => {
  const srt = '1\n00:00:00,200 --> 00:00:01,000\nHello there world\n\n2\n00:00:01,100 --> 00:00:01,400\nAgain\n';
  const words = async (id: string) => (await services.media.transcript(projectId, id))?.words.map((w) => w.text);

  it('become the transcript of the media with the same name, whichever comes first', async () => {
    const [text, video] = await Promise.all([uploadText('Interview.srt', srt), upload(film, { name: 'interview.mp4' })]);
    expect(text.assets[0]!.id).toBe(video.assets[0]!.id);
    expect(await asset(video.assets[0]!.id)).toMatchObject({ hasTranscript: true });
    expect(await words(video.assets[0]!.id)).toEqual(['Hello', 'there', 'world', 'Again']);
    const { words: timed } = (await services.media.transcript(projectId, video.assets[0]!.id))!;
    expect(timed[0]!.start).toBeCloseTo(0.2, 2);
    expect(timed[2]!.end).toBeLessThanOrEqual(1.0001);
    expect(timed[3]!.start).toBeCloseTo(1.1, 2);
  });

  it('also with the language in their name', async () => {
    const { assets: [sound] } = await upload(song, { name: 'talk.mp3' });
    expect((await uploadText('talk.en.vtt', `WEBVTT\n\n${srt.replaceAll(',', '.')}`)).assets).toMatchObject([{ id: sound!.id, hasTranscript: true }]);
  });

  it('without a partner say what they are for, and are used when it comes later', async () => {
    expect((await uploadText('later.srt', srt)).skipped).toEqual([{ name: 'later.srt', reason: expect.stringMatching(/same name.*"later"/) }]);
    const { assets: [video] } = await upload(film, { name: 'later.mp4' });
    expect(video!.hasTranscript).toBe(true);
    expect(await words(video!.id)).toContain('Again');
  });

  it('go to the recording they were chosen for whatever they are called, with who speaks, unless they cannot belong to it', async () => {
    const { assets: [video] } = await upload(film, { name: 'episode.mp4' });
    const give = (text: string) => services.intake.transcript(projectId, video!.id, Readable.from([Buffer.from(text)]));
    expect(await give(srt.replace('Hello', 'Maya: Hello').replace('Again', 'Tom: Again'))).toMatchObject({ id: video!.id, hasTranscript: true });
    expect((await services.media.transcript(projectId, video!.id))?.words.map((w) => `${w.speaker} ${w.text}`)).toEqual(['Maya Hello', 'Maya there', 'Maya world', 'Tom Again']);
    await expect(give('Only my notes.')).rejects.toMatchObject({ message: expect.stringMatching(/no lines with times/), hint: expect.stringMatching(/\.srt or \.vtt/) });
    await expect(give(srt.replaceAll('00:00:01', '00:41:01'))).rejects.toMatchObject({ message: expect.stringMatching(/until 41:01, but "episode\.mp4" ends at 0:0\d/) });
    // What was there before is still there after a file that does not fit.
    expect(await words(video!.id)).toContain('Again');
  });
});

describe('linking', () => {
  it('takes the finished half of a photo that the camera saved twice', async () => {
    const root = at('camera', 'x').slice(0, -2);
    mkdirSync(root, { recursive: true });
    make(join(root, 'DSC_1.jpg'), '-f', 'lavfi', '-i', 'color=red:s=1200x800', '-frames:v', '1');
    writeFileSync(join(root, 'DSC_1.RAF'), readFileSync(join(root, 'DSC_1.jpg')));
    // One that has no such half is shown by the picture inside.
    writeFileSync(join(root, 'DSC_2.RAF'), Buffer.concat([Buffer.from('FUJIFILMCCD-RAW'.padEnd(84, '\0'), 'latin1'), u32(100), Buffer.alloc(12), readFileSync(join(root, 'DSC_1.jpg'))]));
    const { assets, skipped } = await services.intake.link(projectId, root);
    expect(skipped).toEqual([{ name: 'DSC_1.RAF', reason: 'The finished photo of the same name lies beside it, and that one was taken.' }]);
    await settled();
    const raw = await asset(assets.find((a) => a.name === 'DSC_2.RAF')!.id);
    expect(raw).toMatchObject({ kind: 'image', status: 'ready', width: 1200, height: 800, linkedPath: join(root, 'DSC_2.RAF') });
    expect(pixel(await services.media.file(projectId, raw.id, 'mezzanine'), 600, 400)[0]).toBeGreaterThan(240);
  });

  it('takes a folder in without copying it, and never changes it', async () => {
    const root = at('shoot', 'x').slice(0, -2);
    for (const [name, from] of [['a.mp4', film], ['sub/b.mp3', song], ['sub/b.srt', null], ['.DS_Store', null], ['readme.txt', null]] as const) {
      mkdirSync(dirname(join(root, name)), { recursive: true });
      writeFileSync(join(root, name), from ? readFileSync(from) : name.endsWith('srt') ? '1\n00:00:00,000 --> 00:00:01,000\nHi\n' : 'plain text');
    }
    const before = readdirSync(root, { recursive: true }).sort().map((name) => `${name} ${statSync(join(root, String(name))).mtimeMs}`);
    const result = await services.intake.link(projectId, ` "${root}" `);
    expect(result.skipped.map((s) => s.name).sort()).toEqual(['.DS_Store']);
    expect(result.assets.find((a) => a.name === 'readme.txt')).toMatchObject({ kind: 'document', status: 'ready' });
    expect(result.bins.map((b) => b.name).sort()).toEqual(['shoot', 'sub']);
    const video = result.assets.find((a) => a.name === 'a.mp4')!;
    expect(video).toMatchObject({ linkedPath: join(root, 'a.mp4'), files: { original: expect.any(String) } });
    await settled();
    expect(await asset(result.assets.find((a) => a.name === 'b.mp3')!.id)).toMatchObject({ status: 'ready', hasTranscript: true });
    expect(await services.media.file(projectId, video.id, 'original')).toBe(join(root, 'a.mp4'));
    expect(stored(video.id)).toEqual(['asset.json', 'audio.wav', 'peaks.bin', 'poster.jpg', 'proxy.mp4', 'thumbs.jpg']);
    expect(readdirSync(root, { recursive: true }).sort().map((name) => `${name} ${statSync(join(root, String(name))).mtimeMs}`)).toEqual(before);
    // A second time there is nothing new.
    expect((await services.intake.link(projectId, root)).assets.filter((a) => a.id !== video.id && a.linkedPath?.endsWith('.mp4'))).toEqual([]);
    // Removing it from the project for good leaves the file of the person alone.
    await services.library.remove(projectId, video.id);
    expect(existsSync(join(root, 'a.mp4'))).toBe(true);
  });

  it('leaves out what a Mac keeps in folders that look like one file, and says what is only in iCloud', async () => {
    const root = at('Pictures', 'x').slice(0, -2);
    for (const name of ['Photos Library.photoslibrary/originals/0/A1.mp4', 'Holiday.app/clip.mp4', 'Editor.app/Contents/Resources/logo.mp4', 'Editor.app/Contents/Info.plist']) {
      mkdirSync(dirname(join(root, name)), { recursive: true });
      writeFileSync(join(root, name), name.endsWith('plist') ? '<plist/>' : readFileSync(film));
    }
    writeFileSync(join(root, '.IMG_0001.MOV.icloud'), 'bplist00');
    const { assets, skipped } = await services.intake.link(projectId, root);
    // A folder that is only named like a program is a folder.
    expect(assets.map((a) => a.name)).toEqual(['clip.mp4']);
    expect(Object.fromEntries(skipped.map((s) => [s.name, s.reason]))).toEqual({
      'Photos Library.photoslibrary': expect.stringMatching(/^This is the library of the Photos app\..+Export\.$/),
      'Editor.app': 'This is a program, not media.',
      'IMG_0001.MOV': expect.stringMatching(/^This file is only in iCloud\..+downloaded\.$/),
    });
    expect(await services.intake.link(projectId, join(root, 'Photos Library.photoslibrary'))).toMatchObject({ assets: [], skipped: [{ name: 'Photos Library.photoslibrary' }] });
    // Final Cut keeps the media of a timeline in its library, and a timeline may miss it.
    mkdirSync(join(root, 'Shop.fcpbundle/Original Media'), { recursive: true });
    writeFileSync(join(root, 'Shop.fcpbundle/Original Media/Take 1.mp4'), readFileSync(film));
    expect((await services.intake.look({ folder: root, names: ['Take 1.mp4'] })).files.map((f) => f.name)).toEqual(['Take 1.mp4']);
    await settled();
  });

  it('notices when a file has gone, come back or changed', async () => {
    const path = at('mine', 'talk.mp4');
    writeFileSync(path, readFileSync(film));
    const { assets: [linked] } = await services.intake.link(projectId, path);
    await settled();
    renameSync(path, `${path}.away`);
    expect((await services.projects.open(projectId)).project.assets[linked!.id]).toMatchObject({ status: 'offline', error: expect.stringContaining(path) });
    renameSync(`${path}.away`, path);
    const back = (await services.projects.open(projectId)).project.assets[linked!.id]!;
    expect(back.status).toBe('ready');
    expect(back).not.toHaveProperty('error');
    make(path, ...numbered(90), '-c:v', 'libx264');
    await services.projects.open(projectId);
    await settled();
    const changed = await asset(linked!.id);
    expect(changed).toMatchObject({ status: 'ready', hasAudio: false });
    expect(changed.duration).toBeCloseTo(3, 1);
    expect(changed.files.proxy).toMatch(/\?v=1$/);
    expect(levels(services.paths.asset(projectId, linked!.id, 'proxy.mp4'))).toHaveLength(90);
  });

  it('gives what is written on in a linked document as it is now', async () => {
    const path = at('mine', 'script.md');
    writeFileSync(path, '# Hook 1');
    const { assets: [linked] } = await services.intake.link(projectId, path);
    writeFileSync(path, '# Hook 1\nYour tea is cold.');
    await services.projects.open(projectId);
    expect(await until(async () => { const now = await asset(linked!.id); return now.sizeBytes === 26 && now; }, 'the new size')).toMatchObject({ status: 'ready', kind: 'document' });
    writeFileSync(at('mine', 'other.pdf'), '%PDF-1.7');
    await expect(services.importer.relink(projectId, linked!.id, film)).rejects.toMatchObject({ code: 'unsupported', message: 'This file is something else than "script.md".' });
    expect(await services.importer.relink(projectId, linked!.id, at('mine', 'other.pdf'))).toMatchObject({ status: 'ready', sizeBytes: 8 });
  });

  it('explains what is wrong with a path', async () => {
    await expect(services.intake.link(projectId, 'Movies/shoot')).rejects.toMatchObject({ code: 'invalid', message: expect.stringMatching(/full path/) });
    await expect(services.intake.link(projectId, '/nowhere/at/all')).rejects.toMatchObject({ code: 'not_found', status: 404 });
  });
});

describe('a file from the web', () => {
  const serve = (path: string, headers: Record<string, string> = {}): RequestListener => (_, response) => void response.writeHead(200, { 'content-length': statSync(path).size, ...headers }).end(readFileSync(path));

  it('shows up at once, downloads, and then goes through the import', async () => {
    answer = (request, response) => (request.url === '/go' ? void response.writeHead(302, { location: '/files/42' }).end() : serve(film, { 'content-type': 'video/mp4', 'content-disposition': "attachment; filename*=UTF-8''Kaffee%20f%C3%BCr%20alle.mp4" })(request, response));
    const { assets: [first] } = await services.intake.url(projectId, { url: ` ${site}/go `, role: 'reference' });
    expect(first).toMatchObject({ name: 'Kaffee für alle.mp4', kind: 'video', status: 'processing', role: 'reference', files: {} });
    await settled();
    expect(await asset(first!.id)).toMatchObject({ status: 'ready', width: 160, name: 'Kaffee für alle.mp4', role: 'reference' });
    expect(services.jobs.list(projectId).map((j) => [j.kind, j.status]).sort()).toEqual([['download', 'done'], ['import', 'done']]);
    expect(leftovers()).toEqual([]);
  });

  it.each<[what: string, listener: RequestListener, reason: RegExp]>([
    ['a web page', (_, r) => void r.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }).end('<html></html>'), /web page/],
    ['nothing', (_, r) => void r.writeHead(404).end(), /no file at that address/],
    ['a login', (_, r) => void r.writeHead(403).end(), /refused/],
  ])('is refused at once when the address holds %s', async (_, listener, reason) => {
    answer = listener;
    await expect(services.intake.url(projectId, { url: `${site}/x.mp4` })).rejects.toThrow(reason);
    expect((await services.projects.open(projectId)).project.assets).toEqual({});
  });

  it('may be a document', async () => {
    const paper = at('brief.pdf');
    writeFileSync(paper, '%PDF-1.7\n');
    answer = serve(paper, { 'content-type': 'application/pdf' });
    const { assets: [first] } = await services.intake.url(projectId, { url: `${site}/brief.pdf` });
    await settled();
    expect(await asset(first!.id)).toMatchObject({ kind: 'document', status: 'ready', name: 'brief.pdf', mime: 'application/pdf', files: { original: expect.stringMatching(/original\.pdf$/) } });
  });

  it('that turns out to be something else says so on the media itself', async () => {
    answer = serve(at('film.mp4').replace('film.mp4', 'fake.txt'), { 'content-type': 'video/mp4' });
    writeFileSync(at('fake.txt'), 'Not found, sorry');
    const { assets: [first] } = await services.intake.url(projectId, { url: `${site}/clip.mp4` });
    await until(async () => (await asset(first!.id)).status === 'error', 'the failure to show');
    expect((await asset(first!.id)).error).toMatch(/text file, not media/);
  });

  it('that broke off can be fetched again', async () => {
    let requests = 0;
    answer = (request, response) => {
      if (++requests > 1) return serve(song, { 'content-type': 'audio/mpeg' })(request, response);
      response.writeHead(200, { 'content-type': 'audio/mpeg', 'content-length': 1e6 });
      response.write(Buffer.alloc(5000), () => response.destroy());
    };
    const { assets: [first] } = await services.intake.url(projectId, { url: `${site}/song.mp3` });
    await settled();
    await until(async () => (await asset(first!.id)).status === 'error', 'the failure to show');
    expect((await asset(first!.id)).error).toMatch(/./);
    const [job] = services.jobs.list(projectId) as [Job];
    expect(job).toMatchObject({ kind: 'download', status: 'failed' });
    await services.jobs.retry(job.id);
    await until(async () => (await asset(first!.id)).status === 'ready', 'the second attempt');
    expect(await asset(first!.id)).not.toHaveProperty('error');
  });

  it('is fetched again from where the link leads now, not from where it led before', async () => {
    let turn = 0;
    answer = (request, response) => {
      if (request.url === '/share') return void response.writeHead(302, { location: `/once/${++turn}` }).end();
      if (request.url === '/once/2') return serve(song, { 'content-type': 'application/binary', 'content-disposition': 'attachment; filename="song.mp3"' })(request, response);
      response.writeHead(turn === 1 ? 200 : 404, { 'content-length': 1e6 });
      response.write(Buffer.alloc(5000), () => response.destroy());
    };
    const { assets: [first] } = await services.intake.url(projectId, { url: `${site}/share` });
    await until(async () => (await asset(first!.id)).status === 'error', 'the failure to show');
    await services.jobs.retry(services.jobs.list(projectId)[0]!.id);
    await until(async () => (await asset(first!.id)).status === 'ready', 'the second attempt');
  });

  it('of a podcast is chosen from its episodes first', async () => {
    const feed = `<rss><channel><title>The Halden Hour</title><item><title>Pans/pots, part 1</title><enclosure url="/audio/9f3a.mp3" type="audio/mpeg"/></item><item><title>Trap</title><enclosure url="http://127.0.0.1:9/x.mp3" type="audio/mpeg"/></item></channel></rss>`;
    answer = (request, response) => (request.url === '/feed.xml' ? void response.writeHead(200, { 'content-type': 'application/rss+xml' }).end(feed) : serve(song)(request, response));
    const listed = await services.intake.url(projectId, { url: `${site}/feed.xml` });
    expect(listed).toMatchObject({ assets: [], skipped: [{ name: 'The Halden Hour', reason: expect.stringMatching(/Choose/) }], feed: { episodes: [{ title: 'Pans/pots, part 1', url: `${site}/audio/9f3a.mp3` }, { title: 'Trap' }] } });
    expect((await services.projects.open(projectId)).project.assets).toEqual({});
    const [one, trap] = listed.feed!.episodes;
    const { assets: [first] } = await services.intake.url(projectId, { url: one!.url, name: 'Pans and pots, part 1' });
    expect(first).toMatchObject({ name: 'Pans and pots, part 1', kind: 'audio' });
    await settled();
    expect(await asset(first!.id)).toMatchObject({ status: 'ready', kind: 'audio' });
    await expect(services.intake.url(projectId, { url: trap!.url })).rejects.toMatchObject({ status: 403 });
  });
});

describe('a cut-out', () => {
  const matte = (name: string, frames: number) => make(at(name), '-f', 'lavfi', '-i', `nullsrc=s=160x120:r=30:d=${frames / 30},geq=lum='if(lt(X,80),16,235)':cb=128:cr=128,format=yuv420p`, '-c:v', 'libx264');

  it('shares the picture of its source and has its own transparency', async () => {
    const { assets: [source] } = await upload(film);
    await settled();
    const { assets: [cut] } = await services.intake.cutout(projectId, source!.id, createReadStream(matte('matte.mp4', 45)));
    expect(cut).toMatchObject({ name: 'film cut-out', status: 'ready', hasAlpha: true, role: 'cutout', width: 160, files: { proxy: expect.any(String), matte: expect.any(String), audio: expect.any(String) }, ai: { provider: 'local', sourceAssetIds: [source!.id] } });
    const folder = (name: string) => services.paths.asset(projectId, cut!.id, name);
    expect(await times(folder('matte.mp4'))).toEqual(await times(folder('proxy.mp4')));
    expect([pixel(folder('poster.png'), 20, 60)[3], pixel(folder('poster.png'), 140, 60)[3]]).toEqual([0, 255]);
    // Every one of its small pictures is see-through as well.
    expect(cut!.thumbs).toEqual((await asset(source!.id)).thumbs);
    expect([20, 140, 180, 300].map((x) => pixel(folder('thumbs.png'), x, 60)[3])).toEqual([0, 255, 0, 255]);
    // The source can go without taking the cut-out along.
    await services.library.remove(projectId, source!.id);
    expect(levels(folder('proxy.mp4'))).toHaveLength(45);
  });

  it('of a part is empty before and behind it, and shows that part in its small picture', async () => {
    const { assets: [source] } = await upload(film);
    await settled();
    const half = make(at('part.mp4'), '-f', 'lavfi', '-i', "nullsrc=s=160x120:r=30:d=1.5,geq=lum='if(lt(X,80)+lt(N,15)+gte(N,30),16,235)':cb=128:cr=128,select='eq(n,0)+gte(n,15)*lte(n,30)',format=yuv420p", '-fps_mode', 'vfr', '-c:v', 'libx264');
    expect(await times(half)).toHaveLength(17);
    const part = { from: 0.5, to: 1 };
    const { assets: [cut] } = await services.intake.cutout(projectId, source!.id, createReadStream(half), 'One moment', part);
    expect(cut).toMatchObject({ name: 'One moment', hasAlpha: true, duration: source!.duration, ai: { params: part, sourceAssetIds: [source!.id] } });
    const poster = services.paths.asset(projectId, cut!.id, 'poster.png');
    expect([pixel(poster, 20, 60)[3], pixel(poster, 140, 60)[3]]).toEqual([0, 255]);
    // Three small pictures at 0, 0.5 and 1 second: only the one in the middle shows something.
    expect([140, 300, 460].map((x) => pixel(services.paths.asset(projectId, cut!.id, 'thumbs.png'), x, 60)[3])).toEqual([0, 255, 0]);
    await expect(services.intake.cutout(projectId, source!.id, createReadStream(matte('long.mp4', 60)), undefined, part)).rejects.toThrow(/60 frames, but the video has 45/);
  });

  it('that does not fit is refused', async () => {
    const { assets: [source] } = await upload(film);
    await settled();
    await expect(services.intake.cutout(projectId, source!.id, createReadStream(matte('short.mp4', 40)))).rejects.toThrow(/40 frames, but the video has 45/);
    await expect(services.intake.cutout(projectId, source!.id, Readable.from([Buffer.from('nonsense')]))).rejects.toMatchObject({ code: 'invalid' });
    expect(leftovers()).toEqual([]);
  });
});

describe('a picture that was cut out in the browser', () => {
  it('knows what it was cut out of, and how', async () => {
    const clear = make(at('mug.png'), '-f', 'lavfi', '-i', 'color=c=black@0:s=80x60,format=rgba,drawbox=x=30:y=10:w=20:h=40:c=red@1:t=fill:replace=1', '-frames:v', '1');
    const { assets: [cut] } = await upload(clear, { role: 'cutout', cutOut: { of: 'ast_photo00001', model: 'local/magic-cut', points: '0.5,0.5' } });
    const ai = { provider: 'local', model: 'local/magic-cut', capability: 'remove-background', params: { points: '0.5,0.5' }, sourceAssetIds: ['ast_photo00001'] };
    expect(cut).toMatchObject({ kind: 'image', role: 'cutout', ai });
    await settled();
    expect(await asset(cut!.id)).toMatchObject({ status: 'ready', hasAlpha: true, ai });
  });
});

describe('when something goes wrong on the way', () => {
  it('a file that ends early is used as far as it goes, and says so', async () => {
    const whole = make(at('whole.mp4'), ...numbered(75), ...beep(0, 2.5), '-c:v', 'libx264', '-x264-params', 'keyint=10', '-c:a', 'aac', '-movflags', '+faststart');
    writeFileSync(at('cut.mp4'), readFileSync(whole).subarray(0, Math.floor(statSync(whole).size * 0.45)));
    const { assets: [first] } = await upload(at('cut.mp4'));
    await settled();
    const found = await asset(first!.id);
    expect(found).toMatchObject({ status: 'ready', files: { proxy: expect.any(String) }, error: expect.stringMatching(/ends early: only .* of 2\.5 seconds/) });
    expect(found.duration).toBeLessThan(2);
  });

  it('one step that fails leaves the rest usable, and trying again finishes it', async () => {
    const failing = vi.spyOn(services.convert, 'proxy').mockRejectedValueOnce(Object.assign(new Error('no space'), { code: 'ENOSPC' }));
    const { assets: [first] } = await upload(film);
    await settled();
    expect(failing).toHaveBeenCalledOnce();
    const half = await asset(first!.id);
    expect(half).toMatchObject({ status: 'ready', error: expect.stringMatching(/small copy.*disk is full.*Free some space/) });
    expect(half.files).toHaveProperty('peaks');
    expect(half.files).not.toHaveProperty('proxy');
    expect(await services.importer.retry(projectId, first!.id)).toMatchObject({ status: 'processing' });
    await settled();
    const whole = await asset(first!.id);
    expect(whole).toMatchObject({ status: 'ready', files: { proxy: expect.any(String), thumbs: expect.any(String) } });
    expect(whole).not.toHaveProperty('error');
    failing.mockRestore();
  });

  it('everything can be made again when nothing is missing', async () => {
    const { assets: [first] } = await upload(song);
    await settled();
    rmSync(services.paths.asset(projectId, first!.id, 'peaks.bin'));
    await services.importer.retry(projectId, first!.id);
    await settled();
    expect(stored(first!.id)).toContain('peaks.bin');
    expect((await asset(first!.id)).files.peaks).toMatch(/\?v=1$/);
  });

  it('a cancelled import can be finished later, by its job as well', async () => {
    const long = make(at('long.mp4'), ...numbered(75, 30, '1280x720'), '-c:v', 'libx264', '-preset', 'ultrafast');
    appendFileSync(long, Buffer.alloc(16));
    const { assets: [first] } = await upload(long);
    const [job] = services.jobs.list(projectId) as [Job];
    expect(await services.jobs.cancel(job.id)).toMatchObject({ status: 'cancelled' });
    await until(async () => /cancelled.*Try again/.test((await asset(first!.id)).error ?? ''), 'the import to be marked as cancelled');
    await services.jobs.retry(job.id);
    await until(async () => (await asset(first!.id)).status === 'processing', 'the second attempt to start');
    expect(await asset(first!.id)).not.toHaveProperty('error');
    await settled();
    const done = await asset(first!.id);
    expect(done).toMatchObject({ status: 'ready', files: { proxy: expect.any(String) } });
    expect(done).not.toHaveProperty('error');
    expect(stored(first!.id).filter((name) => name.includes('tmp'))).toEqual([]);
  });
});
