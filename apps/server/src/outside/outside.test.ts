/** Another assistant at work: through the real program it starts, the real server, and a window that is played by the test. */
import type { OfferedTool, OutsideStatus, ProjectSummary, ServerEvent, WindowMessage } from '@cutroom/core';
import { spawn, type ChildProcessWithoutNullStreams } from 'node:child_process';
import { readFileSync, statSync } from 'node:fs';
import { request } from 'node:http';
import { join } from 'node:path';
import { createInterface } from 'node:readline';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { WebSocket } from 'ws';
import { ROOT } from '../config';
import { startServer, type RunningServer } from '../server';
import { tempDir, testConfig, until } from '../testing';
import { INSTRUCTIONS } from './tools';

const dir = tempDir('outside');
for (const name of Object.keys(process.env)) if (/^ANTHROPIC_|_API_KEY$|_TOKEN$/.test(name)) delete process.env[name];
process.env.ANTHROPIC_CONFIG_DIR = join(dir, 'no-sign-in');

const dataDir = join(dir, 'data');
const file = join(dataDir, 'outside.json');
const opened: string[] = [];
let server: RunningServer;

const headers = () => ({ origin: `http://localhost:${server.port}`, 'x-cutroom': '1', 'content-type': 'application/json' });
const turn = async (on: boolean) => (await (await fetch(`${server.url}/api/outside`, { method: 'PUT', headers: headers(), body: JSON.stringify({ on }) })).json()) as OutsideStatus;

const TOOLS: OfferedTool[] = [
  { name: 'get_editor', title: 'Look at the project', description: 'Says what is open.', input_schema: { type: 'object', properties: {} }, reads: true },
  { name: 'add_text', title: 'Add text', description: 'Adds a title.', input_schema: { type: 'object', properties: { text: { type: 'string' } } } },
];

type Call = Extract<ServerEvent, { type: 'outside-call' }>;

/** A window that answers calls the way the test wants. */
async function openWindow(projectId: string | null, act: (call: Call, say: (message: WindowMessage) => void) => void) {
  const socket = new WebSocket(`ws://localhost:${server.port}/api/events`, { headers: { origin: `http://localhost:${server.port}` } });
  const events: ServerEvent[] = [];
  const say = (message: WindowMessage) => socket.send(JSON.stringify(message));
  socket.on('message', (data) => {
    const event = JSON.parse(String(data)) as ServerEvent;
    events.push(event);
    if (event.type === 'outside-call') act(event, say);
  });
  await new Promise((done) => socket.once('open', done));
  say({ type: 'window', projectId, tools: TOOLS });
  await until(() => readFileSync(file, 'utf8').includes('Look at the project'), 'the tools to be saved');
  return { events, say, close: () => new Promise<void>((done) => socket.once('close', () => done()).close()) };
}

const echo = (call: Call, say: (message: WindowMessage) => void) => say({ type: 'answer', callId: call.callId, answer: { text: `${call.client} asked for ${call.name} ${JSON.stringify(call.input)}` } });

/** The program as Claude Code runs it: lines in, lines out. */
class Assistant {
  private readonly program: ChildProcessWithoutNullStreams;
  private readonly waiting = new Map<number, (reply: Reply) => void>();
  readonly stray: string[] = [];
  private id = 0;

  constructor() {
    this.program = spawn(process.execPath, [join(ROOT, 'scripts/mcp.mjs')], { env: { ...process.env, CUTROOM_DATA: dataDir } });
    createInterface({ input: this.program.stdout }).on('line', (line) => {
      const reply = JSON.parse(line) as Reply;
      const take = this.waiting.get(reply.id);
      if (take) take(reply);
      else this.stray.push(line);
    });
    this.program.stderr.on('data', (text) => this.stray.push(String(text)));
  }

  send(message: object): void {
    this.program.stdin.write(`${JSON.stringify({ jsonrpc: '2.0', ...message })}\n`);
  }

  ask(method: string, params: object = {}): { id: number; reply: Promise<Reply> } {
    const id = ++this.id;
    const reply = new Promise<Reply>((resolve) => this.waiting.set(id, resolve));
    this.send({ id, method, params });
    return { id, reply };
  }

  async call(name: string, input: object = {}): Promise<{ text: string; failed: boolean; content: { type: string; text?: string; data?: string; mimeType?: string }[] }> {
    const { result } = await this.ask('tools/call', { name, arguments: input }).reply;
    return { text: result.content[0].text, failed: result.isError === true, content: result.content };
  }

  /** Resolves with the exit code. */
  leave(): Promise<number | null> {
    const gone = new Promise<number | null>((done) => this.program.once('exit', done));
    this.program.stdin.end();
    return gone;
  }
}
interface Reply { id: number; result?: any; error?: { code: number; message: string } }

let assistant: Assistant;

beforeAll(async () => {
  server = await startServer(testConfig(dataDir), { patienceMs: 400, openBrowser: (url) => (opened.push(url), true) });
  assistant = new Assistant();
}, 20_000);
afterAll(async () => {
  await assistant.leave();
  await server.close();
});

describe('the connection', () => {
  it('says hello the way every client understands, and turns down newer greetings politely', async () => {
    expect((await assistant.ask('server/discover').reply).error).toMatchObject({ code: -32601 });
    const { result } = await assistant.ask('initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'claude-code', version: '2' } }).reply;
    expect(result).toMatchObject({ protocolVersion: '2025-06-18', capabilities: { tools: {} }, serverInfo: { name: 'cutroom' }, instructions: INSTRUCTIONS });
    // Older clients cut it off there.
    expect(INSTRUCTIONS.length).toBeLessThan(2000);
    assistant.send({ method: 'notifications/initialized' });
    expect((await assistant.ask('ping').reply).result).toEqual({});
    expect((await assistant.ask('initialize', { protocolVersion: '1999-01-01' }).reply).result.protocolVersion).toBe('2025-11-25');
    expect((await assistant.ask('resources/list').reply).error).toMatchObject({ code: -32601 });
    await assistant.ask('initialize', { protocolVersion: '2025-06-18', clientInfo: { name: 'claude-code' } }).reply;
  });

  it('is of no use until the person allows it', async () => {
    const { result } = await assistant.ask('tools/list').reply;
    expect(result.tools.map((t: { name: string }) => t.name)).toEqual(['list_projects', 'open_project', 'create_project', 'wait']);
    expect(await assistant.call('list_projects')).toMatchObject({ failed: true, text: expect.stringContaining('Settings, Other assistants') });
    expect(await turn(true)).toMatchObject({ on: true, command: { program: process.execPath, env: { CUTROOM_DATA: dataDir } } });
    expect(await assistant.call('list_projects')).toMatchObject({ failed: false, text: expect.stringContaining('no projects yet') });
  });

  it('keeps its token in a file only this user can read, and changes it when it is switched on again', async () => {
    const token = () => (JSON.parse(readFileSync(file, 'utf8')) as { token: string }).token;
    const before = token();
    if (process.platform !== 'win32') expect(statSync(file).mode & 0o077).toBe(0);
    await turn(true);
    expect(token()).toBe(before);
    await turn(false);
    await turn(true);
    expect(token()).not.toBe(before);
    expect((await assistant.call('list_projects')).failed).toBe(false);
  });
});

describe('nobody else gets in', () => {
  const knock = (extra: Record<string, string>) => new Promise<number>((done, failed) => {
    const { token } = JSON.parse(readFileSync(file, 'utf8')) as { token: string };
    const sent = request({ host: '127.0.0.1', port: server.port, path: '/outside/call', method: 'POST', headers: { host: `127.0.0.1:${server.port}`, 'content-type': 'application/json', authorization: `Bearer ${token}`, ...extra } }, (r) => done(r.resume().statusCode!));
    sent.on('error', failed).end(JSON.stringify({ client: 'x', name: 'list_projects', input: {} }));
  });

  it('without the token, from a web page, or under another name', async () => {
    expect(await knock({})).toBe(200);
    expect(await knock({ authorization: 'Bearer nothing' })).toBe(401);
    expect(await knock({ authorization: '' })).toBe(401);
    expect(await knock({ origin: 'https://evil.example' })).toBe(403);
    expect(await knock({ origin: `http://localhost:${server.port}` })).toBe(403);
    expect(await knock({ 'sec-fetch-site': 'cross-site' })).toBe(403);
    expect(await knock({ host: `evil.example:${server.port}` })).toBe(403);
  });
});

describe('work', () => {
  beforeEach(async () => void (await turn(true)));

  it('opens a window for a new project, and then uses the tools of that window', async () => {
    opened.length = 0;
    const making = assistant.call('create_project', { name: 'Launch', kind: 'ad' });
    const [address] = await until(() => (opened.length ? opened : null), 'the browser to be asked');
    const projectId = /\/p\/(prj_\w+)\/ads$/.exec(address!)![1]!;
    const window = await openWindow(projectId, echo);
    expect(await making).toMatchObject({ failed: false, text: expect.stringContaining(projectId) });
    expect((await assistant.call('list_projects')).text).toContain(`${projectId} "Launch" (ads)`);
    expect((await assistant.call('list_projects')).text).toContain('OPEN NOW');

    const { result } = await assistant.ask('tools/list').reply;
    expect(result.tools.find((t: { name: string }) => t.name === 'add_text')).toEqual({
      name: 'add_text', title: 'Add text', description: 'Adds a title.', inputSchema: TOOLS[1]!.input_schema, annotations: { title: 'Add text', readOnlyHint: false, destructiveHint: false },
    });
    expect(await assistant.call('add_text', { text: 'Hi' })).toMatchObject({ failed: false, text: 'Claude Code asked for add_text {"text":"Hi"}' });
    const status = (await (await fetch(`${server.url}/api/outside`, { headers: headers() })).json()) as OutsideStatus;
    expect(status.last?.client).toBe('Claude Code');
    await window.close();
  });

  it('asks the window that was in front last', async () => {
    const [{ id }] = (await server.services.projects.list()) as [ProjectSummary];
    const first = await openWindow(id, (call, say) => say({ type: 'answer', callId: call.callId, answer: { text: 'first' } }));
    const second = await openWindow(id, (call, say) => say({ type: 'answer', callId: call.callId, answer: { text: 'second' } }));
    expect((await assistant.call('get_editor')).text).toBe('second');
    first.say({ type: 'window', projectId: id });
    await until(async () => (await assistant.call('get_editor')).text === 'first', 'the other window');
    await first.close();
    await until(async () => (await assistant.call('get_editor')).text === 'second', 'the window that is left');
    await second.close();
    await until(async () => (await assistant.call('get_editor')).text.includes('No Cutroom window is open'), 'no window');
  });

  it('passes on pictures and failures', async () => {
    const window = await openWindow('prj_x', (call, say) => say({ type: 'answer', callId: call.callId, answer: call.name === 'look' ? { text: 'Two frames.', pictures: [{ type: 'image/jpeg', data: 'AAAA' }] } : { text: 'There is no clip "clp_9".', failed: true } }));
    expect((await assistant.call('look')).content).toEqual([{ type: 'text', text: 'Two frames.' }, { type: 'image', data: 'AAAA', mimeType: 'image/jpeg' }]);
    expect(await assistant.call('delete_clips')).toMatchObject({ failed: true, text: 'There is no clip "clp_9".' });
    await window.close();
  });

  it('answers slow work in time, says what it waits for, and hands over the result later', async () => {
    let finish = () => {};
    const window = await openWindow('prj_x', (call, say) => {
      say({ type: 'waiting', callId: call.callId, what: 'a price has to be agreed to in the Cutroom window' });
      finish = () => say({ type: 'answer', callId: call.callId, answer: { text: 'Made 5 pictures.' } });
    });
    const first = await assistant.call('generate');
    expect(first).toMatchObject({ failed: false, text: expect.stringContaining('a price has to be agreed to') });
    const callId = /"(call_\w+)"/.exec(first.text)![1]!;
    const second = assistant.call('wait', { callId });
    finish();
    expect(await second).toMatchObject({ failed: false, text: 'Made 5 pictures.' });
    expect((await assistant.call('wait', { callId })).failed).toBe(true);
    await window.close();
  });

  it('stops the work when the assistant gives up on it', async () => {
    const window = await openWindow('prj_x', () => {});
    const { id, reply } = assistant.ask('tools/call', { name: 'transcribe', arguments: {} });
    await until(() => window.events.some((e) => e.type === 'outside-call'), 'the call');
    assistant.send({ method: 'notifications/cancelled', params: { requestId: id } });
    await until(() => window.events.some((e) => e.type === 'outside-stop'), 'the stop');
    expect((await reply).result).toMatchObject({ isError: true });
    await window.close();
  });

  it('says so when the window goes away in the middle, or the person switches it off', async () => {
    const window = await openWindow('prj_x', () => {});
    const lost = assistant.call('look');
    await until(() => window.events.some((e) => e.type === 'outside-call'), 'the call');
    await window.close();
    expect(await lost).toMatchObject({ failed: true, text: expect.stringContaining('closed or loaded again') });

    const other = await openWindow('prj_x', () => {});
    const refused = assistant.call('look');
    await until(() => other.events.some((e) => e.type === 'outside-call'), 'the call');
    await turn(false);
    expect(await refused).toMatchObject({ failed: true, text: expect.stringContaining('switched off') });
    await other.close();
  });
});

it('ends when the assistant does, and never says anything else on its output', async () => {
  const other = new Assistant();
  expect((await other.ask('ping').reply).result).toEqual({});
  expect(await other.leave()).toBe(0);
  expect([...other.stray, ...assistant.stray]).toEqual([]);
});
