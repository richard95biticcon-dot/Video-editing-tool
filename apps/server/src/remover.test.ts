/** Deleting exports and pages: what goes, and above all what never does. */
import type { ExportRequest, ImportResult, Job, OpenProject, PageMade, ProjectPages, RemovedExports, ServerEvent } from '@cutroom/core';
import { existsSync, linkSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, statSync, symlinkSync, utimesSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, beforeEach, expect, it } from 'vitest';
import { WebSocket } from 'ws';
import { isFinished } from './jobs';
import { startServer, type RunningServer } from './server';
import { tempDir, testConfig, until } from './testing';

const dir = tempDir('remover');
for (const name of Object.keys(process.env)) if (/^ANTHROPIC_|_API_KEY$|_TOKEN$/.test(name)) delete process.env[name];
process.env.ANTHROPIC_CONFIG_DIR = join(dir, 'no-sign-in');

const [W, H, FRAMES] = [96, 64, 5];
const CAPTIONS = '1\n00:00:00,000 --> 00:00:00,900\nBuy now, café\n';

let server: RunningServer;
let own: string;
let project: OpenProject['project'];

async function call<T>(method: string, path: string, body?: unknown): Promise<T> {
  const raw = body instanceof Uint8Array;
  const response = await fetch(`${own}/api${path}`, { method, headers: { origin: own, 'x-cutroom': '1', ...(raw ? {} : { 'content-type': 'application/json' }) }, ...(body === undefined ? {} : { body: raw ? (body as Uint8Array<ArrayBuffer>) : JSON.stringify(body) }) });
  const answer = await response.json();
  if (!response.ok) throw answer;
  return answer as T;
}
const ask = (fields: Partial<ExportRequest> = {}) => call<{ job: Job }>('POST', `/projects/${project.id}/exports`, { sequenceId: project.activeSequenceId, name: 'Ad', format: 'mp4', codec: 'h264', quality: 'draft', width: W, height: H, fps: [FRAMES, 1], frames: FRAMES, hasAudio: false, transport: 'nv12', ...fields });
async function exported(fields?: Partial<ExportRequest>): Promise<Job> {
  const { job } = await ask(fields);
  if (fields?.cover) await call('PUT', `/exports/${job.id}/cover`, Buffer.from('a picture'));
  const socket = new WebSocket(`${own.replace('http', 'ws')}/api/exports/${job.id}/frames`, { origin: own });
  await new Promise((opened) => socket.once('open', opened));
  for (let n = 0; n < FRAMES; n++) socket.send(Buffer.alloc(W * H * 1.5, 40 + n * 20));
  const { job: done } = await call<{ job: Job }>('POST', `/exports/${job.id}/finish`, {});
  socket.close();
  return done;
}
const remove = (...jobs: { id: string }[]) => call<RemovedExports>('POST', `/projects/${project.id}/exports/remove`, { jobIds: jobs.map((j) => j.id) });
const listed = async () => (await call<Job[]>('GET', `/projects/${project.id}/exports`)).map((j) => j.id);
const at = (...rest: string[]) => server.services.paths.project(project.id, ...rest);
const files = () => readdirSync(at('exports')).sort();

beforeAll(async () => {
  server = await startServer(testConfig(join(dir, 'data')));
  own = `http://localhost:${server.port}`;
});
beforeEach(async () => {
  ({ project } = await call<OpenProject>('POST', '/projects', { name: 'Test', kind: 'ad' }));
});
afterAll(() => server.close());

it('deletes an export with what lies beside it, tells every window, and knows nothing of it any more', async () => {
  const [job, other] = [await exported({ subtitles: CAPTIONS, cover: true }), await exported()];
  expect(files()).toEqual(['Ad 2.mp4', 'Ad.jpg', 'Ad.mp4', 'Ad.srt']);
  const size = ['Ad.jpg', 'Ad.mp4', 'Ad.srt'].reduce((sum, name) => sum + statSync(at('exports', name)).size, 0);
  // Taken off the list of jobs, as a window does it once a file is there.
  await call('DELETE', `/jobs/${job.id}`);
  const told: ServerEvent[] = [];
  const leave = server.services.events.subscribe((event) => void told.push(event));
  expect(await remove(job)).toEqual({ removed: [job.id], left: [], freed: size });
  leave();
  expect(told).toEqual([{ type: 'job-removed', jobId: job.id }]);
  expect(files()).toEqual(['Ad 2.mp4']);
  expect(await listed()).toEqual([other.id]);
  expect(existsSync(server.services.paths.job(project.id, job.id))).toBe(false);
  // Another window that still shows it.
  expect(await remove(job)).toEqual({ removed: [job.id], left: [], freed: 0 });
  expect((await exported()).fileName).toBe('Ad.mp4');
});

it.each<[what: string, change: (path: string) => void]>([
  ['longer', (path) => writeFileSync(path, 'x', { flag: 'a' })],
  ['as long, but written later', (path) => { const later = statSync(path).mtimeMs / 1000 + 60; utimesSync(path, later, later); }],
  ['an older one of the same length', (path) => { const before = statSync(path).mtimeMs / 1000 - 86_400; utimesSync(path, before, before); }],
  ['a folder', (path) => { rmSync(path); mkdirSync(path); }],
])('never touches a file that is not as it was exported: %s', async (_, change) => {
  const job = await exported({ subtitles: CAPTIONS, cover: true });
  change(at('exports', 'Ad.mp4'));
  expect(await remove(job)).toEqual({ removed: [], left: [{ jobId: job.id, fileName: 'Ad.mp4', reason: expect.stringMatching(/not as it was exported/) }], freed: 0 });
  expect(files()).toEqual(['Ad.jpg', 'Ad.mp4', 'Ad.srt']);
  expect(await listed()).toEqual([job.id]);
});

it('keeps captions that somebody has corrected, and says so', async () => {
  const job = await exported({ subtitles: CAPTIONS, cover: true });
  const corrected = CAPTIONS.replace('now', 'yes');
  writeFileSync(at('exports', 'Ad.srt'), corrected);
  const later = Date.now() / 1000 + 60;
  utimesSync(at('exports', 'Ad.srt'), later, later);
  expect(await remove(job)).toMatchObject({ removed: [job.id], left: [{ jobId: job.id, fileName: 'Ad.srt' }] });
  expect(files()).toEqual(['Ad.srt']);
  expect(readFileSync(at('exports', 'Ad.srt')).toString()).toBe(corrected);
});

it('keeps what a project plays as footage, until it does not any more', async () => {
  const job = await exported();
  const { project: user } = await call<OpenProject>('POST', '/projects', { name: 'Best of', kind: 'edit' });
  const { assets: [asset] } = await call<ImportResult>('POST', `/projects/${user.id}/assets/link`, { path: at('exports', 'Ad.mp4') });
  expect(await remove(job)).toMatchObject({ removed: [], left: [{ fileName: 'Ad.mp4', reason: expect.stringContaining('"Best of"') }] });
  expect(files()).toEqual(['Ad.mp4']);
  await server.services.library.change(user.id, asset!.id, (record) => void (record.trashedAt = Date.now()));
  expect((await remove(job)).removed).toEqual([job.id]);
});

it('knows its footage again when it was reached another way', async () => {
  const job = await exported();
  const { project: user } = await call<OpenProject>('POST', '/projects', { name: 'Best of', kind: 'edit' });
  const [byFolder, byFile] = [join(dir, `way-${job.id}`), join(dir, `way-${job.id}.mp4`)];
  symlinkSync(at('exports'), byFolder);
  linkSync(at('exports', 'Ad.mp4'), byFile);
  for (const path of [join(byFolder, 'Ad.mp4'), byFile]) {
    const { assets: [asset] } = await call<ImportResult>('POST', `/projects/${user.id}/assets/link`, { path });
    // A project from before links were followed, or from another program, names it the way it was reached.
    await server.services.library.change(user.id, asset!.id, (record) => void (record.linked!.path = path));
    expect((await remove(job)).left, path).toMatchObject([{ fileName: 'Ad.mp4', reason: expect.stringContaining('"Best of"') }]);
    await server.services.library.change(user.id, asset!.id, (record) => void (record.trashedAt = Date.now()));
  }
  expect((await remove(job)).removed).toEqual([job.id]);
});

it('keeps an export while a page is being made of it, and what was in a page after that is deleted', async () => {
  const job = await exported({ frames: FRAMES });
  const page = await call<PageMade>('POST', `/projects/${project.id}/pages`, { title: 'First round', words: '', videos: [{ jobId: job.id, name: 'Ad', small: false }] });
  expect((await remove(job)).left).toMatchObject([{ reason: expect.stringMatching(/page .* is being made of it/) }]);
  expect((await remove(page.job)).left).toMatchObject([{ reason: expect.stringMatching(/not a finished file/) }]);
  await until(() => isFinished(server.services.jobs.get(page.job.id)!.status), 'the page');
  expect(files()).toEqual(['Ad.mp4', 'First round.html']);
  expect(await remove(page.job, job)).toMatchObject({ removed: [page.job.id, job.id], left: [] });
  expect(files()).toEqual([]);
  // It went out to somebody, whose notes may still come.
  expect(await call<ProjectPages>('GET', `/projects/${project.id}/pages`)).toEqual({ videos: [], made: [], pages: { [page.job.id]: page.page } });
});

it('leaves what is still being exported to the button that cancels it', async () => {
  const { job } = await ask();
  expect(await remove(job)).toMatchObject({ removed: [], left: [{ jobId: job.id, fileName: 'Ad.mp4', reason: expect.stringMatching(/Cancel it/) }] });
  await call('POST', `/jobs/${job.id}/cancel`, {});
});

it('does not take a new file for an old one that had its name', async () => {
  const [gone, moved] = [await exported(), await exported({ name: 'Moved' })];
  rmSync(at('exports', 'Ad.mp4'));
  renameSync(at('exports', 'Moved.mp4'), at('Moved elsewhere.mp4'));
  // The clock of the disk, and with it the time by which files are told apart, may be two seconds off.
  await new Promise((resolve) => setTimeout(resolve, 2_100));
  const job = await exported();
  expect(job.fileName).toBe('Ad.mp4');
  expect(await listed()).toEqual([job.id]);
  expect(await remove(gone, moved)).toMatchObject({ removed: [moved.id], left: [{ jobId: gone.id }], freed: 0 });
  expect(files()).toEqual(['Ad.mp4']);
  expect(existsSync(at('Moved elsewhere.mp4'))).toBe(true);
});
