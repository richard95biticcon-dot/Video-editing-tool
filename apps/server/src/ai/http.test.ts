import { readFileSync, writeFileSync } from 'node:fs';
import { createServer, type IncomingMessage, type RequestListener, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { join } from 'node:path';
import { buffer } from 'node:stream/consumers';
import { afterEach, describe, expect, it } from 'vitest';
import { ServerError } from '../contracts';
import { exists } from '../files';
import { tempDir } from '../testing';
import { VendorError, VendorHttp, readProblem, troubleOf, vendorError, vendorUrl, type VendorSite } from './http';
import { NoAnswer, NotSent, exchange, fileBody, form, json } from './wire';

const site: VendorSite = { id: 'fal', name: 'fal', dashboard: 'fal.ai/dashboard' };
const KEY = 'secret-key-0001';
const open: Server[] = [];

async function serve(answer: RequestListener, port = 0): Promise<string> {
  const server = createServer(answer);
  await new Promise<void>((resolve) => server.listen(port, '127.0.0.1', resolve));
  open.push(server);
  return `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
}

/** Answers with these, one after the other, and counts what arrived. A number is a status, null hangs up. */
async function script(...answers: (number | null | 'silence' | { status: number; body?: unknown; headers?: Record<string, string> })[]) {
  const seen: { what: string; headers: IncomingMessage['headers']; body: Buffer }[] = [];
  const url = await serve((request, response) => {
    void buffer(request).then((body) => {
      seen.push({ what: `${request.method} ${request.url}`, headers: request.headers, body });
      const next = answers[Math.min(seen.length, answers.length) - 1]!;
      if (next === null) return request.socket.destroy();
      if (next === 'silence') return;
      const { status, body: said = { ok: true }, headers = {} } = typeof next === 'number' ? { status: next } : next;
      response.writeHead(status, headers).end(typeof said === 'string' ? said : JSON.stringify(said));
    });
  });
  process.env.CUTROOM_FAL_URL = url;
  return { url, seen };
}

const connect = (url: string, signal?: AbortSignal) => new VendorHttp({ site, bases: [url], headers: { authorization: `Key ${KEY}` }, redact: (text) => text.replaceAll(KEY, '[key hidden]'), signal });
const failure = async (work: Promise<unknown>): Promise<ServerError> => work.then(() => Promise.reject(new Error('It worked, and it should not have.')), (error: unknown) => error as ServerError);

afterEach(() => {
  delete process.env.CUTROOM_FAL_URL;
  delete process.env.CUTROOM_VENDORS_URL;
  for (const server of open.splice(0)) {
    server.close();
    server.closeAllConnections();
  }
});

describe('one exchange', () => {
  it('knows when nothing was sent', async () => {
    const url = await serve(() => {});
    open[0]!.close();
    await expect(exchange({ method: 'POST', url, body: json({}) })).rejects.toThrow(new NotSent('the connection was refused'));
    await expect(exchange({ method: 'POST', url: 'http://nowhere.invalid', body: json({}) })).rejects.toBeInstanceOf(NotSent);
    // A server that does not speak TLS: the request itself never leaves.
    const plain = await serve(() => {});
    await expect(exchange({ method: 'POST', url: plain.replace('http:', 'https:'), body: json({}) })).rejects.toBeInstanceOf(NotSent);
  });

  it('knows when the outcome is open', async () => {
    const hangsUp = await serve((request) => void request.once('data', () => request.socket.destroy()));
    await expect(exchange({ method: 'POST', url: hangsUp, body: json({ a: 1 }) })).rejects.toBeInstanceOf(NoAnswer);
    const silent = await serve(() => {});
    await expect(exchange({ method: 'POST', url: silent, body: json({}), timeoutMs: 150 })).rejects.toThrow(/no answer within/);
    const cut = await serve((_request, response) => {
      response.writeHead(200, { 'content-length': 100 });
      response.write('half', () => response.destroy());
    });
    await expect(exchange({ method: 'POST', url: cut, body: json({}) })).rejects.toBeInstanceOf(NoAnswer);
  });

  it('stops at once when it is told to, with the reason it was given', async () => {
    const url = await serve(() => {});
    const stop = new AbortController();
    const running = exchange({ method: 'GET', url, signal: stop.signal });
    setTimeout(() => stop.abort(new ServerError('cancelled', 'Cancelled.')), 50);
    expect(await failure(running)).toMatchObject({ code: 'cancelled' });
    expect(await failure(exchange({ method: 'GET', url, signal: stop.signal }))).toMatchObject({ code: 'cancelled' });
  });

  it('writes only good answers to the file', async () => {
    const path = join(tempDir('wire'), 'out.bin');
    const { url } = await script(500, { status: 200, body: 'the film' });
    expect(await exchange({ method: 'GET', url, saveTo: path })).toMatchObject({ status: 500, body: Buffer.from('{"ok":true}') });
    expect(await exists(path)).toBe(false);
    await exchange({ method: 'GET', url, saveTo: path });
    expect(readFileSync(path, 'utf8')).toBe('the film');
  });

  it('sends forms and parts of files with their exact size', async () => {
    const path = join(tempDir('form'), 'we"ird.txt');
    writeFileSync(path, '0123456789');
    const { url, seen } = await script(200);
    await exchange({ method: 'PUT', url, body: await fileBody(path, 'text/plain', 3, 7) });
    expect(seen[0]).toMatchObject({ body: Buffer.from('3456'), headers: { 'content-length': '4', 'content-type': 'text/plain' } });
    await exchange({ method: 'POST', url, body: await form([['prompt', 'Ünï'], ['image', { path, type: 'text/plain' }]]) });
    const { headers, body } = seen[1]!;
    expect(Number(headers['content-length'])).toBe(body.length);
    const received = await new Response(body, { headers: { 'content-type': headers['content-type']! } }).formData();
    expect(received.get('prompt')).toBe('Ünï');
    expect(await (received.get('image') as File).text()).toBe('0123456789');
    expect((received.get('image') as File).name).toBe('we_ird.txt');
  });
});

describe('a paid request', () => {
  const pay = (url: string, more = {}) => connect(url).submit('/generate', { body: json({ prompt: 'a pan' }), ...more });

  it.each([
    ['a server error', [500]],
    ['a gateway that gave up', [{ status: 502, body: '<html>Bad gateway</html>' }]],
    ['"unavailable"', [503]],
    ['a connection that broke', [null]],
  ])('is sent once and its outcome is unknown after %s', async (_what, answers) => {
    const { url, seen } = await script(...(answers as [number]), 200);
    expect(await failure(pay(url))).toMatchObject({ code: 'unknown', message: expect.stringMatching(/fal .*may have been started and charged/), hint: expect.stringContaining('fal.ai/dashboard') });
    expect(seen).toHaveLength(1);
  });

  it('is sent once when no answer comes in time', async () => {
    const { url, seen } = await script('silence');
    expect(await failure(pay(url, { timeoutMs: 200 }))).toMatchObject({ code: 'unknown', message: expect.stringMatching(/no answer within/) });
    expect(seen).toHaveLength(1);
  });

  it.each([
    [400, { detail: 'Bad prompt' }, 'input'],
    [401, { detail: 'No' }, 'key'],
    [402, {}, 'credit'],
    [403, { detail: 'User is locked. Reason: Exhausted balance. Top up your balance at fal.ai/dashboard/billing.' }, 'credit'],
    [422, { detail: [{ loc: ['body', 'prompt'], msg: 'Too long', type: 'value_error' }] }, 'input'],
    [429, { error: { code: 'insufficient_quota', message: 'You exceeded your current quota' } }, 'credit'],
  ])('is not repeated after a clear no (%s)', async (status, body, trouble) => {
    const { url, seen } = await script({ status, body }, 200);
    const error = await failure(pay(url));
    expect(error).toBeInstanceOf(VendorError);
    expect(error).toMatchObject({ trouble, over: true });
    expect(seen).toHaveLength(1);
  });

  it('is repeated while the vendor is busy, and then gives up', async () => {
    const busy = { status: 429, body: { error: { type: 'rate_limit_error', message: 'Slow down' } }, headers: { 'retry-after': '2' } };
    const first = await script(busy, busy, 200);
    const waits: string[] = [];
    expect((await pay(first.url, { waiting: (m: string) => waits.push(m) })).ok).toBe(true);
    expect(first.seen).toHaveLength(3);
    expect(waits).toEqual(['fal is busy, trying again in 2 s', 'fal is busy, trying again in 2 s']);
    const second = await script(busy);
    expect(await failure(pay(second.url))).toMatchObject({ code: 'busy' });
    expect(second.seen).toHaveLength(4);
  });

  it('does not wait for a vendor that asks for more than a minute', async () => {
    const { url, seen } = await script({ status: 429, headers: { 'retry-after': '3600' } }, 200);
    expect(await failure(pay(url))).toMatchObject({ code: 'busy' });
    expect(seen).toHaveLength(1);
  });

  it('is repeated when it never left this computer', async () => {
    const { url } = await script(200);
    const { port } = new URL(url);
    open.pop()!.close();
    let arrived = 0;
    setTimeout(() => void serve((_request, response) => (arrived++, response.end('{}')), Number(port)), 30);
    expect((await pay(url)).ok).toBe(true);
    expect(arrived).toBe(1);
  });

  it('says that a second try is safe where the vendor recognises it', async () => {
    const { url } = await script(500, { status: 409, body: { error: { code: 'request_in_progress' } } });
    expect(await failure(pay(url, { replays: true }))).toMatchObject({ code: 'unknown', hint: expect.stringContaining('does not charge twice') });
    expect(await failure(pay(url, { replays: true }))).toMatchObject({ code: 'unknown', message: expect.stringContaining('still busy with the first attempt') });
  });

  it('never shows the key, even when the vendor repeats it', async () => {
    const { url } = await script({ status: 401, body: { detail: `Invalid key ${KEY}` } });
    const error = await failure(pay(url));
    expect(JSON.stringify([error.message, error.hint])).not.toContain(KEY);
    expect(error.message).toContain('[key hidden]');
  });
});

describe('a free request', () => {
  it('is repeated through short trouble', async () => {
    const { url, seen } = await script(500, null, { status: 429, headers: { 'retry-after': '1' } }, { status: 200, body: { status: 'DONE' } });
    expect(await connect(url).get('/status')).toEqual({ status: 'DONE' });
    expect(seen).toHaveLength(4);
  });

  it('gives up after four tries without calling the job lost', async () => {
    const { url, seen } = await script(503);
    expect(await failure(connect(url).get('/status'))).toMatchObject({ code: 'vendor', message: 'fal cannot be reached at the moment: it answers with an error (503).' });
    expect(seen).toHaveLength(4);
  });

  it('does not treat a bad key as the end of the job', async () => {
    const { url } = await script(401);
    expect(await failure(connect(url).get('/status'))).toMatchObject({ code: 'no_key', over: false });
    const other = await script(404);
    expect(await failure(connect(other.url).get('/status'))).toMatchObject({ over: true });
  });
});

describe('the key', () => {
  it('goes to the vendor and nowhere else', async () => {
    const other = await script(200);
    const { url, seen } = await script(200);
    await connect(url).get('/me', { page: 2 });
    expect(seen[0]).toMatchObject({ what: 'GET /me?page=2', headers: { authorization: `Key ${KEY}` } });
    expect(await failure(connect(url).get(`${other.url}/steal`))).toMatchObject({ message: expect.stringContaining('not its own') });
    expect(other.seen).toHaveLength(0);
  });

  it('stays behind when a download leads elsewhere, and on addresses signed for one file', async () => {
    const files = await script({ status: 200, body: 'film' });
    const { url, seen } = await script({ status: 302, headers: { location: '/again' } }, { status: 302, headers: { location: `${files.url}/film.mp4` } }, 200);
    const path = join(tempDir('save'), 'film.mp4');
    await connect(url).save('/result', path);
    expect(readFileSync(path, 'utf8')).toBe('film');
    expect(seen.map((s) => s.headers.authorization)).toEqual([`Key ${KEY}`, `Key ${KEY}`]);
    expect(files.seen[0]!.headers.authorization).toBeUndefined();
    await connect(url).give(`${url}/upload`, json({}));
    expect(seen[2]!.headers.authorization).toBeUndefined();
    expect(await failure((async () => connect(url).give('http://10.0.0.1/upload', json({})))())).toMatchObject({ message: expect.stringContaining('not its own') });
  });
});

describe('what went wrong', () => {
  it.each([
    [{ detail: 'Invalid key' }, '', 'Invalid key'],
    [{ detail: [{ loc: ['body', 'duration'], msg: 'Input should be 5 or 10', type: 'literal_error' }, { loc: ['body', 'prompt'], msg: 'Field required', type: 'missing' }] }, 'literal_error missing', 'duration: Input should be 5 or 10; prompt: Field required'],
    [{ detail: { status: 'quota_exceeded', message: 'This request exceeds your quota.' } }, 'quota_exceeded', 'This request exceeds your quota.'],
    [{ error: { message: 'Bad', type: 'invalid_request_error', param: null, code: 'moderation_blocked' } }, 'moderation_blocked invalid_request_error', 'Bad'],
    [{ error: { code: 429, message: 'Quota', status: 'RESOURCE_EXHAUSTED' } }, 'RESOURCE_EXHAUSTED', 'Quota'],
    [{ error: { code: 'resolution_not_allowed', message: 'Upgrade' } }, 'resolution_not_allowed', 'Upgrade'],
    [{ error: 'Wrong key' }, '', 'Wrong key'],
    ['[ERROR 400] Invalid or missing API key', '', '[ERROR 400] Invalid or missing API key'],
    ['<html><h1>502 Bad Gateway</h1></html>', '', ''],
    [null, '', ''],
  ])('is read from every shape of error (%j)', (body, code, text) => expect(readProblem(body)).toEqual({ code, text }));

  it.each([
    [401, 'quota_exceeded', '', 'credit'],
    [400, '', '[ERROR 400] Invalid or missing API key', 'key'],
    [400, 'INVALID_ARGUMENT', 'API key not valid. Please pass a valid API key.', 'key'],
    [400, 'resolution_not_allowed', 'Upgrade your plan', 'plan'],
    [400, 'moderation_blocked', '', 'refused'],
    [422, 'content_policy_violation', 'The content could not be processed because it was flagged by a content checker.', 'refused'],
    [429, 'RESOURCE_EXHAUSTED', 'You exceeded your current quota', 'busy'],
    [404, '', 'Path not found', 'gone'],
    [418, '', '', 'other'],
  ])('is sorted by code, words and status (%i %s %s)', (status, code, text, trouble) => expect(troubleOf(status, code, text)).toBe(trouble));

  it('is told in plain words, with what to do and what the vendor said', () => {
    for (const trouble of ['key', 'plan', 'credit', 'refused', 'busy', 'input', 'gone', 'other'] as const) {
      const { message, hint } = vendorError(site, trouble, 'Their words.', 400);
      expect(message).toMatch(/^[^.]*fal[^.]*\..* fal said: “Their words\.”$/);
      expect(hint).toMatch(/\.$/);
    }
    expect(vendorError(site, 'busy', 'You exceeded your current quota').message).toMatch(/^fal takes no more requests from your account/);
    expect(vendorError(site, 'input', 'x'.repeat(5000)).message.length).toBeLessThan(400);
  });
});

it('can point every vendor at a stand-in', () => {
  expect(vendorUrl('fal', 'https://queue.fal.run', '/queue')).toBe('https://queue.fal.run');
  process.env.CUTROOM_VENDORS_URL = 'http://127.0.0.1:1/';
  expect(vendorUrl('fal', 'https://queue.fal.run', '/queue')).toBe('http://127.0.0.1:1/fal/queue');
  process.env.CUTROOM_FAL_URL = 'http://127.0.0.1:2/x/';
  expect(vendorUrl('fal', 'https://queue.fal.run', '/queue')).toBe('http://127.0.0.1:2/x/queue');
});
