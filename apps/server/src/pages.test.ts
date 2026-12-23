/** Pages to show to somebody: made from real exports, taken apart again, and what comes back from them read by the app. */
import { PAGE_LIMIT, pageBytes, readNotes, type ExportRequest, type Job, type OpenProject, type PageChoice, type PageMade, type PageOrder, type ProjectPages } from '@cutroom/core';
import { createHash } from 'node:crypto';
import { readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { WebSocket } from 'ws';
import { isFinished } from './jobs';
import { startServer, type RunningServer } from './server';
import { beep, inspect, levels, make, tempDir, testConfig, trusted, until } from './testing';

const dir = tempDir('pages');
for (const name of Object.keys(process.env)) if (/^ANTHROPIC_|_API_KEY$|_TOKEN$/.test(name)) delete process.env[name];
process.env.ANTHROPIC_CONFIG_DIR = join(dir, 'no-sign-in');

let server: RunningServer;
let own: string;
let project: OpenProject['project'];

async function call<T>(method: string, path: string, body?: unknown): Promise<T> {
  const raw = body instanceof Uint8Array;
  const response = await fetch(`${own}/api${path}`, { method, headers: { origin: own, 'x-cutroom': '1', ...(raw ? {} : { 'content-type': 'application/json' }) }, ...(body === undefined ? {} : { body: raw ? (body as Uint8Array<ArrayBuffer>) : JSON.stringify(body) }) });
  const answer = await response.json();
  if (!response.ok) throw { status: response.status, ...(answer as object) };
  return answer as T;
}

const level = (n: number) => 40 + ((n * 37) % 160);
/** A finished export whose frames have different greys. */
async function exported(fields: Partial<ExportRequest> = {}): Promise<Job> {
  const request = { sequenceId: project.activeSequenceId, name: 'Ad', format: 'mp4', codec: 'h264', quality: 'draft', width: 320, height: 180, fps: [30, 1], frames: 30, hasAudio: false, transport: 'nv12', ...fields } as ExportRequest;
  const { job } = await call<{ job: Job }>('POST', `/projects/${project.id}/exports`, request);
  if (request.hasAudio) await call('PUT', `/exports/${job.id}/audio`, readFileSync(make(join(dir, 'sound.wav'), ...beep(0, request.frames / 30), '-ac', '2')));
  if (!['wav', 'mp3'].includes(request.format)) {
    const socket = new WebSocket(`${own.replace('http', 'ws')}/api/exports/${job.id}/frames`, { origin: own });
    // The call itself is answered as well.
    await new Promise((done) => socket.once('message', done));
    const { width: w, height: h } = request;
    for (let n = 0; n < request.frames; n++) {
      const answered = new Promise((done) => socket.once('message', done));
      socket.send(Buffer.concat([Buffer.alloc(w * h, level(n)), Buffer.alloc((w * h) / 2, 128)]));
      await answered;
    }
    socket.close();
  }
  return (await call<{ job: Job }>('POST', `/exports/${job.id}/finish`, {})).job;
}
const choices = async (): Promise<PageChoice[]> => (await call<{ videos: PageChoice[] }>('GET', `/projects/${project.id}/pages`)).videos;
const order = (fields: Partial<PageOrder>) => call<PageMade>('POST', `/projects/${project.id}/pages`, { title: 'First round', words: '', videos: [], ...fields });
async function pageOf({ job }: PageMade): Promise<{ job: Job; html: string }> {
  const ended = await until(() => { const now = server.services.jobs.get(job.id); return now && isFinished(now.status) ? now : null; }, 'the page', 60_000);
  expect(ended.error).toBeUndefined();
  return { job: ended, html: await (await fetch(own + ended.downloadUrl!)).text() };
}
/** The video as somebody's browser takes it out. */
function videoIn(html: string, id: string): string {
  const from = html.indexOf(';base64,', html.indexOf(' src="', html.indexOf(`<noscript data-video="${id}">`))) + 8;
  const path = join(dir, `${id}.mp4`);
  writeFileSync(path, Buffer.from(html.slice(from, html.indexOf('"', from)), 'base64'));
  return path;
}
const between = (html: string, from: string, to: string) => html.slice(html.indexOf(from) + from.length, html.indexOf(to, html.indexOf(from) + from.length));

beforeAll(async () => {
  server = await startServer(testConfig(join(dir, 'data')));
  own = `http://localhost:${server.port}`;
  ({ project } = await call<OpenProject>('POST', '/projects', { name: 'Secret client', kind: 'ad' }));
});
afterAll(() => server.close());

describe('a page to show to somebody', () => {
  const HOSTILE = '</title></script></noscript><img src=x onerror=alert(1)> "\' &amp;';

  it('holds the videos themselves, whole, or as small copies with the same moments', async () => {
    const whole = await exported({ name: 'Wide', frames: 45, hasAudio: true });
    const tall = await exported({ name: 'Tall', width: 900, height: 1600, fps: [60, 1], frames: 60 });
    const made = await order({ videos: [{ jobId: whole.id, name: 'Wide one', small: false }, { jobId: tall.id, name: 'Tall one', small: true }] });
    const { job, html } = await pageOf(made);
    expect(job).toMatchObject({ kind: 'page', fileName: 'First round.html', title: 'First round.html', sizeBytes: Buffer.byteLength(html), downloadUrl: `/api/pages/${job.id}/file` });
    expect(made.page).toMatchObject({ title: 'First round', videos: [{ name: 'Wide one', sequenceId: project.activeSequenceId }, { name: 'Tall one' }] });
    const [wide, small] = made.page.videos.map((v) => videoIn(html, v.id));
    expect(readFileSync(wide!).equals(readFileSync(server.services.paths.project(project.id, 'exports', whole.fileName!)))).toBe(true);
    const { streams, format } = await inspect<{ streams: { codec_name: string; width: number; height: number; r_frame_rate: string }[]; format: { duration: string } }>(['-show_streams', '-show_format', '-i', small!]);
    expect(streams[0]).toMatchObject({ codec_name: 'h264', width: 720, height: 1280, r_frame_rate: '30/1' });
    expect(Number(format.duration)).toBeCloseTo(1, 1);
    // Every second frame, each at its time.
    levels(small!).forEach((grey, n) => expect(Math.abs(grey - ((level(n * 2) - 16) * 255) / 219), `frame ${n}`).toBeLessThan(8));
    expect(JSON.parse(between(html, 'id="facts">', '</script>')).videos).toMatchObject([{ name: 'Wide one', seconds: 1.5, width: 320, height: 180, poster: expect.stringMatching(/^data:image\/jpeg;base64,\/9j\//) }, { seconds: 1, width: 900, height: 1600 }]);
  });

  it('runs one script and no words of anybody, and may reach nothing', async () => {
    const { id } = await exported();
    const { html } = await pageOf(await order({ title: HOSTILE, words: HOSTILE, videos: [{ jobId: id, name: HOSTILE, small: false }] }));
    const policy = between(html, 'http-equiv="Content-Security-Policy" content="', '">');
    const sha = (source: string) => `'sha256-${createHash('sha256').update(source).digest('base64')}'`;
    expect(policy).toContain(`script-src ${sha(between(html, '</script>\n<script>', '</script>'))};`);
    expect(policy).toContain(`style-src ${sha(between(html, '<style>', '</style>'))};`);
    expect(policy).toMatch(/^default-src 'none'; .*form-action 'none'/);
    expect(policy).not.toMatch(/unsafe|https?:|\*|self/);
    expect(html).not.toMatch(/<img|(?:src|href)=["']?(?:https?:)?\/\//);
    expect(html.match(/<script/g)).toHaveLength(2);
    expect(JSON.parse(between(html, 'id="facts">', '</script>'))).toMatchObject({ title: HOSTILE, words: HOSTILE, videos: [{ name: HOSTILE }] });
  });

  it('says nothing that was not chosen: no other names, no places on this computer, no ids', async () => {
    const { id } = await exported({ name: 'Internal name', footprint: { fps: 30, from: 0, to: 30, clips: [{ id: 'clp_secret0', start: 0, duration: 30, of: 'ast_secret0' }] } });
    const made = await order({ title: 'Shown', words: 'Hello', videos: [{ jobId: id, name: 'Public', small: true }] });
    const { html } = await pageOf(made);
    expect(html.replace(/base64,[^"]+/g, '')).not.toMatch(/Internal|Secret|cutroom|prj_|seq_|clp_|ast_|job_|file:\/|localhost|127\.0/i);
    expect(html).not.toContain(dir);
    // The project keeps what the page leaves out.
    expect(made.page.videos[0]).toMatchObject({ name: 'Public', footprint: { clips: [{ id: 'clp_secret0' }] } });
  });

  it('offers what has a picture, with the most a small copy can take, and only that for what does not play everywhere', async () => {
    const sound = await exported({ name: 'Voice', format: 'wav', codec: undefined, width: 0, height: 0, hasAudio: true });
    const noise = make(join(dir, 'noise.mp4'), '-f', 'lavfi', '-i', 'color=gray:s=720x1280:r=30:d=4,noise=alls=100:allf=t+u', '-f', 'lavfi', '-i', 'anoisesrc=d=4', '-c:v', 'libx264', '-preset', 'ultrafast', '-crf', '32', '-c:a', 'aac');
    const job = await exported({ name: 'Noise', codec: 'h265', width: 720, height: 1280, frames: 120 });
    // The worst there is for an encoder, in the place of an ordinary export.
    writeFileSync(server.services.paths.project(project.id, 'exports', job.fileName!), readFileSync(noise));
    const found = await choices();
    expect(found.map((c) => c.jobId)).not.toContain(sound.id);
    const choice = found.find((c) => c.jobId === job.id)!;
    expect(choice).toMatchObject({ fileName: 'Noise.mp4', url: job.downloadUrl, seconds: 4, width: 720, height: 1280, plays: false });
    const made = await order({ videos: [{ jobId: job.id, name: 'Noise', small: true }] });
    const { html } = await pageOf(made);
    const { length } = readFileSync(videoIn(html, made.page.videos[0]!.id));
    expect(length).toBeLessThan(choice.smallBytes);
    expect(length).toBeGreaterThan(choice.smallBytes / 2);
    expect(html.length).toBeLessThan(pageBytes([choice.smallBytes]));

    await expect(order({ videos: [{ jobId: job.id, name: 'Noise', small: false }] })).rejects.toMatchObject({ error: { message: '"Noise.mp4" does not play in every browser.' } });
    // Nobody is told that a copy takes more than the file, which goes in when it is smaller.
    const light = await exported({ name: 'Light' });
    expect((await choices())[0]).toMatchObject({ jobId: light.id, plays: true, sizeBytes: light.sizeBytes, smallBytes: light.sizeBytes });
  }, 60_000);

  it('is refused with the reason when it would be too large, empty, or made of what is gone', async () => {
    const job = await exported({ name: 'Huge' });
    const state = server.services.jobs.state<{ request: ExportRequest }>(job.id)!;
    state.request = { ...state.request, codec: 'h265', frames: 30 * 60 * 60 * 3 };
    await expect(order({ videos: [{ jobId: job.id, name: 'Three hours', small: true }] })).rejects.toMatchObject({ status: 422, error: { code: 'too_large', message: expect.stringContaining(`${Math.round(PAGE_LIMIT / 1e6)} MB`), hint: 'Make two pages of it.' } });
    state.request = { ...state.request, codec: 'h264', frames: 30 };
    await expect(order({ videos: [] })).rejects.toMatchObject({ status: 422 });
    await expect(order({ title: '  ', videos: [{ jobId: job.id, name: 'x', small: false }] })).rejects.toMatchObject({ status: 422 });
    rmSync(server.services.paths.project(project.id, 'exports', job.fileName!));
    await expect(order({ videos: [{ jobId: job.id, name: 'Huge', small: false }] })).rejects.toMatchObject({ status: 404 });
  });

  it('gets a name of its own, stays in the list, and runs apart from the app when it is looked at here', async () => {
    const { id } = await exported();
    const videos = [{ jobId: id, name: 'Ad', small: false }];
    const [first, second] = [await pageOf(await order({ title: 'Round: 2', videos })), await pageOf(await order({ title: 'Round: 2', videos }))];
    expect([first.job.fileName, second.job.fileName]).toEqual(['Round- 2.html', 'Round- 2 2.html']);
    await call('DELETE', `/jobs/${second.job.id}`);
    const { made, pages } = await call<ProjectPages>('GET', `/projects/${project.id}/pages`);
    expect(made.slice(0, 2).map((j) => [j.fileName, pages[j.id]!.videos[0]!.name])).toEqual([['Round- 2 2.html', 'Ad'], ['Round- 2.html', 'Ad']]);
    const [saved, shown] = await Promise.all(['', '?show=1'].map((query) => fetch(own + first.job.downloadUrl! + query)));
    expect(saved!.headers.get('content-disposition')).toMatch(/^attachment/);
    expect(shown!.headers.get('content-disposition')).toBeNull();
    for (const { headers } of [saved!, shown!]) expect(headers.get('content-security-policy')).toMatch(/^sandbox (?!.*allow-same-origin)/);
  });
});

describe('what somebody sends back', () => {
  type Said = { reader: string; by: string; words: string; videos: Record<string, { verdict?: string; notes: object[] }> };
  const source = readFileSync(new URL('./page/text.js', import.meta.url), 'utf8');
  const { letterOf, notesText } = new Function(`${source}\nreturn { letterOf, notesText };`)() as { letterOf(facts: object, state: Said, at: number): object; notesText(letter: object): string };
  const facts = { page: 'pag_aaaaaaa', title: 'Round "one"', videos: [{ id: 'vid_aaaaaaa', name: 'Tall' }, { id: 'vid_bbbbbbb', name: 'Wide' }] };
  const said: Said = {
    reader: 'ana0000000', by: ' Zoë <b> ', words: 'Great 😀\n[video notes 1\nabc\nend]',
    videos: { vid_aaaaaaa: { verdict: 'changes', notes: [{ id: 'note00', t: 64.2, to: 70, text: 'Too long', at: 2 }, { id: 'note01', t: 7.4, x: 0.25, y: 0.5, text: 'Logo "too" small\nsecond line', at: 1 }] } },
  };

  it('can be read by people, and by the app word for word', () => {
    const text = notesText(letterOf(facts, said, Date.UTC(2026, 11, 22)));
    expect(text.slice(0, text.indexOf('Please leave'))).toBe('Notes on "Round "one"" from Zoë <b>, 2026-12-22\n\nTall: please change it\n0:07  Logo "too" small\n      second line\n1:04 to 1:10  Too long\n\nIn general: Great 😀\n(video notes 1\nabc\nend]\n\n');
    expect(Math.max(...text.slice(text.indexOf('[video')).split('\n').map((line) => line.length))).toBeLessThanOrEqual(60);
    expect(readNotes(text.replace(/\n/g, '\r\n> '))).toEqual({
      damaged: 0,
      letters: [{
        page: 'pag_aaaaaaa', title: 'Round "one"', reader: 'ana0000000', by: 'Zoë <b>', at: Date.UTC(2026, 11, 22), words: 'Great 😀\n[video notes 1\nabc\nend]',
        videos: [{ id: 'vid_aaaaaaa', name: 'Tall', verdict: 'changes', notes: [{ id: 'note01', t: 7.4, x: 0.25, y: 0.5, text: 'Logo "too" small\nsecond line', at: 1 }, { id: 'note00', t: 64.2, to: 70, text: 'Too long', at: 2 }] }],
      }],
    });
  });

  it('may be only a few words about all of it', () => {
    const found = readNotes(notesText(letterOf(facts, { ...said, words: 'Fine', videos: {} }, 5)));
    expect('letters' in found && found.letters[0]).toMatchObject({ words: 'Fine', videos: [{ notes: [] }, { notes: [] }] });
  });
});
