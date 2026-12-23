/** The conversation with a Claude whose replies are written here. The rest is the real one, down to the requests, and the page can be loaded again. */
import { emptyHistory, type Project } from '@cutroom/core';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.hoisted(() => {
  const kept = new Map<string, string>();
  Object.assign(globalThis, {
    window: globalThis, addEventListener() {}, FontFace: class {}, document: { hidden: false, addEventListener() {}, querySelector: () => null, fonts: { add() {}, delete() {} } }, location: { pathname: '/', search: '' }, history: { pushState() {}, replaceState() {} },
    localStorage: { getItem: (key: string) => kept.get(key) ?? null, setItem: (key: string, value: string) => void kept.set(key, value), removeItem: (key: string) => void kept.delete(key), clear: () => kept.clear() },
  });
});
vi.mock('../../lib/events', () => ({ onServerEvent() {}, tellServer() {}, connect() {} }));

type Call = [tool: string, input: unknown];
type Reply = (Call | string)[] | 'broken' | 'never';
interface Asked { system: unknown; tools: unknown; messages: { role: string; content: string | { type: string; text?: string; content?: string | { type: string; text?: string }[] }[] }[] }

let script: Reply[] = [];
const asked: Asked[] = [];
const said = (blocks: (Call | string)[]): Response => {
  const calls = blocks.some((b) => typeof b !== 'string');
  const events: object[] = [
    { type: 'message_start', message: { id: 'msg', type: 'message', role: 'assistant', model: 'claude', content: [], stop_reason: null, stop_sequence: null, usage: { input_tokens: 1, output_tokens: 1 } } },
    ...blocks.flatMap((block, index): object[] => typeof block === 'string'
      ? [{ type: 'content_block_start', index, content_block: { type: 'text', text: '' } }, { type: 'content_block_delta', index, delta: { type: 'text_delta', text: block } }, { type: 'content_block_stop', index }]
      : [{ type: 'content_block_start', index, content_block: { type: 'tool_use', id: `call_${asked.length}_${index}`, name: block[0], input: {} } }, { type: 'content_block_delta', index, delta: { type: 'input_json_delta', partial_json: JSON.stringify(block[1]) } }, { type: 'content_block_stop', index }]),
    { type: 'message_delta', delta: { stop_reason: calls ? 'tool_use' : 'end_turn', stop_sequence: null }, usage: { output_tokens: 9 } }, { type: 'message_stop' },
  ];
  return new Response(events.map((e) => `${JSON.stringify(e)}\n`).join(''));
};
vi.stubGlobal('fetch', async (path: string, { body }: RequestInit) => {
  const { pathname } = new URL(path, 'http://here');
  if (pathname !== '/api/ai/claude') return Response.json(pathname.includes('spend') ? { entries: [] } : { rev: 2 });
  asked.push(JSON.parse(String(body)) as Asked);
  const reply = script.shift() ?? ['Done.'];
  if (reply === 'never') return new Promise<Response>(() => {});
  return reply === 'broken' ? Response.json({ error: { code: 'offline', message: 'Claude cannot be reached.', hint: 'Try again in a minute.' } }, { status: 502 }) : said(reply);
});

const { Film } = await import('../../review/testing');
let film = Film.finished();
let [first, second] = ['', ''];
let project: Project;

/** The page as it is after it was loaded: it knows the project and what is kept on this computer, and nothing else. */
async function loadPage() {
  vi.resetModules();
  const { useProjectStore } = await import('../../state/project');
  const { useApp } = await import('../../state/app');
  const chat = await import('./chat');
  useApp.setState({ models: [], settings: { providers: [{ id: 'anthropic', name: 'Claude', hasKey: true }], claudeModel: 'claude', defaults: {} } as never });
  useProjectStore.setState({ status: 'ready', project, history: emptyHistory(), transcripts: film.transcripts as never, selection: [], client: null });
  const { getState: now } = chat.useChat;
  return {
    ...chat, useApp, now,
    store: useProjectStore,
    done: () => vi.waitFor(() => expect(now().busy).toBe(false), { timeout: 4000, interval: 3 }),
    kinds: () => now().items.map((item) => item.type),
  };
}
type Page = Awaited<ReturnType<typeof loadPage>>;
let page: Page;
const ask = async (text: string, ...replies: Reply[]) => {
  script = replies;
  page.send(text);
  await page.done();
};

const texts = ({ content }: Asked['messages'][number]): string[] =>
  typeof content === 'string' ? [content] : content.flatMap((b) => (typeof b.content === 'string' ? [b.content] : (b.content ?? [b]).flatMap((c) => c.text ?? [])));
/** The newest message of a request, with the results of calls in it. */
const newest = (nth = -1): string => texts(asked.at(nth)!.messages.at(-1)!).join('\n');

beforeEach(async () => {
  localStorage.clear();
  asked.length = 0;
  film = Film.finished();
  first = film.seq.id;
  film.run('duplicate_sequence', { name: 'Second hook' });
  second = film.seq.id;
  film.run('activate_sequence', { sequenceId: first });
  ({ project } = film);
  page = await loadPage();
});
const title = (sequenceId: string) => project.sequences[sequenceId]!.tracks.flatMap((t) => t.clips).find((c) => c.text?.text.includes('burning'))!;

describe('what Claude is told', () => {
  it('is only ever added to', async () => {
    await ask('Another title', [['set_text', { clipIds: [title(first).id], text: 'No more eggs' }]], ['Done.']);
    page.useApp.setState((s) => ({ settings: { ...s.settings!, askAbove: 3 } }));
    await ask('And louder', [['look', { sequenceId: 'nowhere' }], ['get_timeline', {}]], ['Done.']);
    expect(asked).toHaveLength(4);
    asked.slice(1).forEach((request, i) => {
      const before = asked[i]!;
      expect([request.system, request.tools]).toEqual([before.system, before.tools]);
      expect(request.messages.slice(0, before.messages.length)).toEqual(before.messages);
    });
  });

  it('names what can be made once, and again when that is different', async () => {
    await ask('Hello');
    await ask('And now?');
    expect(newest(0)).toContain('They are asked before anything that costs money.');
    expect(newest(1)).not.toContain('anything that costs money');
    page.useApp.setState((s) => ({ settings: { ...s.settings!, askAbove: 3 } }));
    await ask('Go on');
    expect(newest()).toContain('What you make in one go for up to $3 altogether starts without asking them.');
  });

  it('holds the day with every message, so that yesterday means something', async () => {
    vi.useFakeTimers({ now: new Date(2026, 11, 23, 9, 5), toFake: ['Date'] });
    await ask('Hello');
    vi.setSystemTime(new Date(2026, 11, 24, 18, 30));
    await ask('Now for Christmas');
    vi.useRealTimers();
    expect(newest(0)).toMatch(/It is Wednesday,? 23 December 2026 at 09:05\./);
    expect(newest(1)).toMatch(/It is Thursday,? 24 December 2026 at 18:30\./);
  });

  it('names a timeline that is not open when an edit changed something on it, once it has read it', async () => {
    const edit = (text: string): Call => ['set_text', { clipIds: [title(second).id], text }];
    await ask('The title of the second one', [edit('No more eggs')], [['get_timeline', { sequenceId: second }]], [edit('Eggs for all')], ['Done.']);
    // The answer says where it was, but lines of a timeline it has never seen mean nothing to it.
    expect(newest(1)).toContain(`On ${second} "Second hook", which is not open:`);
    expect(newest(1)).not.toContain('<timeline_changes>');
    expect(newest(3)).toMatch(new RegExp(`<timeline_changes>[\\s\\S]*On ${second} "Second hook", which is not open:\n[^\n]*\n[^\n]*Eggs for all`));
    expect(page.store.getState().project!.activeSequenceId).toBe(first);
    expect(page.now().items.find((item) => item.type === 'step')).toMatchObject({ state: 'ok', sequenceId: second, clipIds: [title(second).id] });
  });

  it('is told in plain words to the person when a call did not fit', async () => {
    await ask('Fade it', [['set_text', { clipIds: [title(first).id], words: 7 }], ['set_text', { clipIds: ['clp_gone'], text: 'x' }]], ['Done.']);
    const steps = page.now().items.flatMap((item) => (item.type === 'step' ? [item] : []));
    expect(steps.map((s) => [s.state, s.problem])).toEqual([['failed', 'The first try did not fit, so it tries again in another way.'], ['failed', expect.not.stringContaining('clp_')]]);
    expect(newest()).toContain('words');
  });
});

describe('what the person sees while it works', () => {
  it('says how far a thing is that is waited for', async () => {
    const shot = (fields: object) => page.useApp.setState({ jobs: { job_shot: { id: 'job_shot', projectId: project.id, kind: 'generate', title: 'Desk, morning', status: 'running', progress: 0.4, createdAt: 1, updatedAt: 1, ...fields } as never } });
    shot({});
    script = [[['wait_for_media', {}]]];
    page.send('Is the shot there?');
    await vi.waitFor(() => expect(page.now().doing).toBe('Waiting for media, 40%'));
    shot({ status: 'done', progress: 1 });
    await page.done();
    expect(newest()).toContain('"Desk, morning": ready');
    expect(page.now().doing).toBeNull();
  });
});

describe('a reply that broke off', () => {
  it('leaves its buttons in reach when something was changed before', async () => {
    await ask('Another title', [['set_text', { clipIds: [title(first).id], text: 'No more eggs' }]], 'broken');
    expect(page.kinds()).toEqual(['person', 'step', 'changes', 'trouble']);
    page.resume();
    await page.done();
    expect(page.kinds()).toEqual(['person', 'step', 'changes', 'text']);
    expect(asked[2]!.messages).toEqual(asked[1]!.messages);
  });

  it('asks whether to go on after a long stretch of work', async () => {
    await ask('Many things', ...Array.from({ length: 40 }, (_, i): Reply => [['set_text', { clipIds: [title(first).id], text: `Try ${i}` }]]));
    expect(page.kinds().slice(-2)).toEqual(['changes', 'pause']);
  });

  it('because the page was loaded again says so, and goes on with what was asked without doing it twice', async () => {
    script = [[['set_text', { clipIds: [title(first).id], text: 'No more eggs' }]], 'never'];
    page.send('Another title and music, please');
    await vi.waitFor(() => expect(asked).toHaveLength(2));
    page.send('and hurry');
    ({ project } = page.store.getState() as { project: Project });
    page = await loadPage();
    expect(page.now()).toMatchObject({ busy: false });
    expect(page.now().items.at(-1)).toMatchObject({ type: 'pause', cut: true });
    script = [['Now with music.']];
    page.resume();
    await page.done();
    const told = newest();
    expect(told.indexOf('Another title and music, please')).toBeLessThan(told.indexOf('<begun>'));
    expect(told).toMatch(/<begun>[\s\S]*\(You did: Edit text\)|<begun>[\s\S]*\(You did: [^)]*\)/);
    expect(told).toContain('<timeline>');
    expect(page.kinds()).toEqual(['person', 'step', 'text']);
    // It was finished this time.
    page = await loadPage();
    expect(page.kinds()).toEqual(['person', 'step', 'text']);
  });

  it('in the middle of several calls tells Claude which were done and which not, so that nothing is made or paid for twice', async () => {
    page.useApp.setState({ jobs: { job_shot: { id: 'job_shot', projectId: project.id, kind: 'generate', title: 'Desk, morning', status: 'running', progress: 0.4, createdAt: 1, updatedAt: 1 } as never } });
    script = [[['set_text', { clipIds: [title(first).id], text: 'No more eggs' }], ['wait_for_media', {}], ['get_library', {}]]];
    page.send('Another title, and wait for the shot');
    await vi.waitFor(() => expect(page.now().doing).toBe('Waiting for media, 40%'));
    ({ project } = page.store.getState() as { project: Project });
    page = await loadPage();
    expect(page.now().items.map((item) => (item.type === 'step' ? item.state : item.type))).toEqual(['person', 'ok', 'stopped', 'stopped', 'pause']);
    page.resume();
    await page.done();
    expect(newest()).toMatch(/<begun>\n[^\n]*\n\(You did: [^\n]*\)\n\(Not finished: Waiting for media\)\n\(Not finished: [^\n]*\)\n<\/begun>/);
  });

  it('is known to Claude when the person writes something else instead', async () => {
    script = ['never'];
    page.send('Make it shorter');
    page = await loadPage();
    await ask('No, leave it. Which one is better?');
    expect(newest()).toMatch(/<earlier_chat>[\s\S]*Person: Make it shorter\n\(You were interrupted here, before you were done\.\)\n<\/earlier_chat>/);
    expect(newest()).not.toContain('<begun>');
  });
});
