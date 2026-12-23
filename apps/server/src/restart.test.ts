/** What happens to unfinished work when the server ends, in order or all of a sudden. */
import type { Asset, ExportAck, ExportLeft, Job, JobKind, OpenProject } from '@cutroom/core';
import { execFileSync, spawn, type ChildProcess } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { WebSocket } from 'ws';
import { ROOT } from './config';
import { ServerError, type JobHandler } from './contracts';
import { isFinished } from './jobs';
import { createServices, type MediaServices } from './services';
import { levels, make, numbered, tempDir, testConfig, tools, until } from './testing';

const dir = tempDir('restart');

describe('media reserved for a job', () => {
  let services: MediaServices;
  let data: string;
  let count = 0;
  async function start(handler: Partial<JobHandler<unknown>> = {}): Promise<void> {
    services = await createServices(testConfig(data));
    services.jobs.register('generate', { concurrency: 1, onRestart: () => 'fail', run: () => new Promise(() => {}), ...handler });
    await services.open();
  }
  /** Reserves media for a new job, as a paid generation does before it calls the vendor. */
  async function generate(): Promise<{ job: Job; asset: Asset; projectId: string }> {
    const { project } = await services.projects.create({ name: 'Test', kind: 'ad' });
    const asset = await services.media.reserve(project.id, { kind: 'video', name: 'Hook 1' });
    const job = await services.jobs.start({ projectId: project.id, kind: 'generate' as JobKind, title: 'Making "Hook 1"', assetId: asset.id }, {});
    return { job, asset, projectId: project.id };
  }
  const running = (id: string) => until(() => services.jobs.get(id)?.status === 'running', 'the job to start');
  const failed = (projectId: string, id: string) => until(async () => {
    const asset = await services.media.asset(projectId, id);
    return asset.status === 'error' ? asset : null;
  }, 'the media to be marked as failed');

  afterEach(() => services.close());

  it.each([
    ['unknown', /not certain whether it went through.*Check your account/],
    ['fail', /closed before this finished.*Start it again/],
  ] as const)('is marked as failed when the job is found as "%s" at the next start', async (onRestart, reason) => {
    data = join(dir, `reserved${count++}`);
    await start();
    const { job, asset, projectId } = await generate();
    await running(job.id);
    await services.close();
    expect(JSON.parse(readFileSync(services.paths.job(projectId, job.id), 'utf8')).job.status).toBe('running');

    const heard: Asset[] = [];
    services = await createServices(testConfig(data));
    services.events.subscribe((event) => void (event.type === 'asset' && heard.push(event.asset)));
    services.jobs.register('generate', { concurrency: 1, onRestart: () => onRestart, run: async () => {} });
    await services.open();
    expect(await failed(projectId, asset.id)).toMatchObject({ name: 'Hook 1', error: expect.stringMatching(reason) });
    await until(() => heard.length > 0, 'the news to go out');
    expect(heard).toMatchObject([{ id: asset.id, status: 'error' }]);
    expect((await services.projects.open(projectId)).project.assets[asset.id]!.status).toBe('error');
  });

  it('is marked when the job fails or is cancelled, and is busy again when the job is repeated', async () => {
    data = join(dir, `reserved${count++}`);
    let attempt = 0;
    await start({ run: async ({ signal }) => {
      if (++attempt === 1) throw new ServerError('vendor', 'The vendor is out of order.', 'Try again later.');
      await new Promise((_, stop) => signal.addEventListener('abort', () => stop(signal.reason)));
    } });
    const { job, asset, projectId } = await generate();
    expect((await failed(projectId, asset.id)).error).toBe('The vendor is out of order. Try again later.');
    await services.jobs.retry(job.id);
    await until(async () => (await services.media.asset(projectId, asset.id)).status === 'processing', 'the media to be busy again');
    expect(await services.media.asset(projectId, asset.id)).not.toHaveProperty('error');
    await services.jobs.cancel(job.id);
    expect((await failed(projectId, asset.id)).error).toMatch(/cancelled/);
  });

  it('is left alone when the job goes on after a restart, or has already delivered', async () => {
    data = join(dir, `reserved${count++}`);
    await start();
    const { job, asset, projectId } = await generate();
    await running(job.id);
    await services.close();
    const file = make(join(dir, 'made.mp4'), ...numbered(10), '-c:v', 'libx264');
    await start({ onRestart: () => 'resume', run: async ({ job: { assetId } }) => {
      await services.media.fulfil(projectId, assetId!, { path: file }, { ai: { provider: 'fal', model: 'test', capability: 'text-to-video' } });
      throw new ServerError('vendor', 'A later step failed.');
    } });
    await until(async () => (await services.media.asset(projectId, asset.id)).status === 'ready', 'the file to be used');
    expect(services.jobs.get(job.id)).toMatchObject({ status: 'failed' });
    expect(await services.media.asset(projectId, asset.id)).toMatchObject({ status: 'ready', ai: { model: 'test' }, width: 160 });
  });
});

describe('a real server that is killed', () => {
  const servers: ChildProcess[] = [];
  afterEach(() => servers.splice(0).forEach((child) => child.kill('SIGKILL')));

  /** Starts the program itself, without any keys or sign-ins of this computer. */
  async function launch(data: string): Promise<{ child: ChildProcess; url: string; stop(signal: NodeJS.Signals): Promise<void> }> {
    const home = join(dir, 'home');
    mkdirSync(home, { recursive: true });
    const child = spawn(process.execPath, ['--import', 'tsx', join(ROOT, 'apps/server/src/index.ts')], {
      cwd: ROOT, stdio: ['ignore', 'pipe', 'pipe'],
      env: { PATH: process.env.PATH, HOME: home, USERPROFILE: home, ANTHROPIC_CONFIG_DIR: join(home, 'none'), CUTROOM_DATA: data, CUTROOM_PORT: '0', FFMPEG_PATH: tools.ffmpeg!, FFPROBE_PATH: tools.ffprobe! },
    });
    servers.push(child);
    let output = '';
    for (const stream of [child.stdout!, child.stderr!]) stream.on('data', (text) => (output += text));
    const url = await until(() => {
      if (child.exitCode) throw new Error(output);
      return /server is running at (http:\S+)/.exec(output)?.[1];
    }, 'the server to start');
    return { child, url, stop: (signal) => new Promise((done) => void child.once('exit', () => done()).kill(signal)) };
  }
  const call = async <T>(url: string, path: string, method = 'GET', body?: unknown): Promise<T> => {
    const raw = body instanceof Uint8Array;
    const response = await fetch(`${url}/api${path}`, { method, headers: { 'x-cutroom': '1', origin: url, ...(raw ? {} : { 'content-type': 'application/json' }) }, ...(body === undefined ? {} : { body: raw ? (body as Uint8Array<ArrayBuffer>) : JSON.stringify(body) }) });
    if (!response.ok) throw new Error(`${path}: ${await response.text()}`);
    return (await response.json()) as T;
  };

  it('continues imports where they stopped, and loses nothing', async () => {
    const data = join(dir, 'killed');
    // Long enough to be caught in the middle of its copy.
    const film = make(join(dir, 'long.mp4'), '-f', 'lavfi', '-i', 'testsrc2=s=1280x720:r=30:d=12', '-c:v', 'libx264', '-preset', 'ultrafast');
    const first = await launch(data);
    const { project } = await call<OpenProject>(first.url, '/projects', 'POST', { name: 'Test', kind: 'edit' });
    const { assets: [asset] } = await call<{ assets: Asset[] }>(first.url, `/projects/${project.id}/assets?name=long.mp4`, 'POST', readFileSync(film));
    const folder = join(data, 'projects', project.id, 'media', asset!.id);
    await call(first.url, `/projects/${project.id}`, 'PUT', { rev: 1, project: { ...project, name: 'Saved before', assets: { [asset!.id]: asset } } });
    const { job: exporting } = await call<{ job: Job }>(first.url, `/projects/${project.id}/exports`, 'POST', { sequenceId: project.activeSequenceId, name: 'Ad', format: 'mp4', codec: 'h264', quality: 'draft', width: 160, height: 120, fps: [30, 1], frames: 30, hasAudio: false, transport: 'nv12' });
    await until(() => readdirSync(folder).some((name) => /^proxy\.mp4\..*tmp$/.test(name)), 'the small copy to be under way');
    await first.stop('SIGKILL');
    expect(readdirSync(folder)).not.toContain('proxy.mp4');

    const second = await launch(data);
    const opened = await call<OpenProject>(second.url, `/projects/${project.id}`);
    expect(opened).toMatchObject({ rev: 2, project: { name: 'Saved before', assets: { [asset!.id]: { name: 'long.mp4', status: 'processing' } } } });
    // Frames come from a browser that is gone, and nothing says how another one could draw the rest.
    expect(opened.jobs.find((j) => j.id === exporting.id)).toMatchObject({ status: 'failed', error: { code: 'interrupted', hint: 'Start it again.' } });
    expect(existsSync(join(data, 'projects', project.id, 'exporting'))).toBe(false);
    const done = await until(async () => {
      const { project: now, jobs } = await call<OpenProject>(second.url, `/projects/${project.id}`);
      return jobs.every((j) => isFinished(j.status)) && now.assets[asset!.id]!.status === 'ready' ? now.assets[asset!.id]! : null;
    }, 'the import to finish', 25_000);
    expect(done).toMatchObject({ files: { proxy: expect.any(String), thumbs: expect.any(String) }, thumbs: { count: 24 } });
    expect(done).not.toHaveProperty('error');
    expect(readdirSync(folder).sort()).toEqual(['asset.json', 'original.mp4', 'poster.jpg', 'proxy.mp4', 'thumbs.jpg']);
    expect(levels(join(folder, 'proxy.mp4'))).toHaveLength(360);
    // No encoder of the first server is still at work.
    if (process.platform !== 'win32') expect(execFileSync('ps', ['-eo', 'args']).toString().split('\n').filter((line) => line.includes(folder))).toEqual([]);
    await second.stop('SIGTERM');
    expect(existsSync(join(data, 'server.lock'))).toBe(false);
  }, 60_000);

  it('goes on with an export that has an order, from the last stretch that is complete', async () => {
    const data = join(dir, 'exporting');
    const [frame, frames] = [Buffer.alloc((160 * 120 * 3) / 2, 128), 100];
    /** Sends frames one by one, as fast as they are answered. */
    const draw = async (url: string, id: string, from: number, to: number) => {
      const socket = new WebSocket(`${url.replace('http', 'ws')}/api/exports/${id}/frames?from=${from}`, { origin: url });
      socket.on('error', () => {});
      await new Promise<void>((all, failed) => {
        socket.on('open', () => socket.send(frame)).on('close', () => failed(new Error('closed'))).on('message', (text) => {
          const { received, error } = JSON.parse(String(text)) as ExportAck;
          if (error) failed(new Error(error.message));
          else if (received === to) all();
          else socket.send(frame);
        });
      });
    };
    const first = await launch(data);
    const { project } = await call<OpenProject>(first.url, '/projects', 'POST', { name: 'Test', kind: 'edit' });
    // A stretch has 30 frames at this speed.
    const { job } = await call<{ job: Job }>(first.url, `/projects/${project.id}/exports`, 'POST', { sequenceId: project.activeSequenceId, name: 'Ad', format: 'mp4', codec: 'h264', quality: 'draft', width: 160, height: 120, fps: [5, 1], frames, hasAudio: false, transport: 'nv12', order: { words: 'as it was' } });
    await draw(first.url, job.id, 0, 75);
    await first.stop('SIGKILL');

    const second = await launch(data);
    const left = await call<ExportLeft>(second.url, `/exports/${job.id}/carry-on`, 'POST', {});
    expect(left).toMatchObject({ order: { words: 'as it was' }, kept: 60 });
    await draw(second.url, job.id, left.kept, frames);
    const done = await until(async () => (await call<OpenProject>(second.url, `/projects/${project.id}`)).jobs.find((j) => j.id === job.id && j.status === 'done'), 'the file to be made');
    expect(levels(join(data, 'projects', project.id, 'exports', done.fileName!))).toHaveLength(frames);
    await second.stop('SIGTERM');
  }, 60_000);

  it('starts again although the notes of the last one say it is still running', async () => {
    const data = join(dir, 'locked');
    const first = await launch(data);
    await first.stop('SIGKILL');
    expect(existsSync(join(data, 'server.lock'))).toBe(true);
    // The number may belong to any other program by now.
    writeFileSync(join(data, 'server.lock'), JSON.stringify({ pid: process.pid, port: 1 }));
    const second = await launch(data);
    await expect(call(second.url, '/health')).resolves.toMatchObject({ app: 'cutroom' });
    await expect(launch(data)).rejects.toThrow(/already running at http:\/\/localhost:\d+/);
    await second.stop('SIGINT');
    rmSync(data, { recursive: true });
  }, 60_000);
});
