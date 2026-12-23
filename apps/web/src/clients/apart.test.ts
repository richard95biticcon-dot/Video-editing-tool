/**
 * Whatever is sent to Claude for one client never holds anything of another. The browser is the real one here, down to the requests it makes.
 * The server is made up, but offers what may be used by the rule of the real one, and only when it is told which project asks.
 */
import { emptyBrand, emptyHistory, emptyProduct, fits, makeAsset, makeProject, type Client, type Project, type ServerEvent, type ShelfItem, type Transcript, type Voice } from '@cutroom/core';
import { beforeEach, expect, it, vi } from 'vitest';

const wires = vi.hoisted(() => ({ hear: [] as ((event: unknown) => void)[] }));
vi.hoisted(() => {
  const kept = new Map<string, string>();
  // Just enough of a browser for the parts that listen to the window when they are loaded.
  Object.assign(globalThis, {
    window: globalThis, addEventListener() {}, FontFace: class {}, document: { hidden: false, addEventListener() {}, querySelector: () => null, fonts: { add() {}, delete() {} } }, location: { pathname: '/', search: '' }, history: { pushState() {}, replaceState() {} },
    localStorage: { getItem: (key: string) => kept.get(key) ?? null, setItem: (key: string, value: string) => void kept.set(key, value), removeItem: (key: string) => void kept.delete(key) },
  });
});
vi.mock('../lib/events', () => ({ onServerEvent: (hear: (event: unknown) => void) => wires.hear.push(hear), tellServer() {}, connect() {} }));
const publish = (event: ServerEvent) => wires.hear.forEach((hear) => hear(event));

/** Stands in everything that belongs to one of the two. */
const SECRET = 'Osmolino';
const clientOf = (name: string, id: string): Client => ({ id, name, color: 'blue', note: `${name} never wants music.`, learned: [{ id: `les_${id}`, text: `${name} is never cheap.`, at: 1 }], createdAt: 1, updatedAt: 1 });
const [halden, osmo] = [clientOf('Halden', 'cli_halden'), clientOf(SECRET, 'cli_osmo')];

const saved = (kind: ShelfItem['kind'], name: string, clientId: string | undefined, content: unknown): ShelfItem => ({ id: `shf_${kind}${name}`, kind, name, note: `Note on ${name}`, ...(clientId ? { clientId } : {}), createdAt: 1, updatedAt: 1, pictureUrl: null, files: 0, sizeBytes: 0, assets: [], content, facts: { seconds: 3, clips: 2, width: 1080, height: 1920, places: 0, project: 'ad' } }) as unknown as ShelfItem;
const keptFor = (name: string, clientId: string | undefined): ShelfItem[] => [
  saved('brand', `${name} kit`, clientId, { ...emptyBrand(), name }), saved('product', `${name} thing`, clientId, { ...emptyProduct(), name: `${name} thing`, offer: `${name} offer` }),
  saved('piece', `${name} end card`, clientId, null), saved('template', `${name} story`, clientId, null), saved('look', `${name} look`, clientId, {}),
];
const shelf = [...keptFor('Halden', halden.id), ...keptFor(SECRET, osmo.id), saved('look', 'House look', undefined, {}), saved('brand', `Old ${SECRET}`, undefined, emptyBrand())];
const voice = (name: string): Voice => ({ id: `voice-${name}`, provider: 'elevenlabs', name, about: 'copied', labels: {}, previewUrl: null }) as unknown as Voice;
const voices: [Voice, string | null][] = [[voice('Halden founder'), halden.id], [voice(`${SECRET} founder`), osmo.id], [voice('Sarah'), null]];

const about = (id: string, name: string): Project => {
  const spoken = makeAsset({ id: `ast_${name.toLowerCase()}`, kind: 'video', name: `${name} talk.mp4`, duration: 9, status: 'ready', hasTranscript: true });
  const project = { ...makeProject(`${name} spring`, 'ad', { assets: { [spoken.id]: spoken } }), id };
  return { ...project, brand: { ...emptyBrand(), name, tone: `like ${name}` }, ad: { ...project.ad, product: { ...emptyProduct(), name: `${name} thing` } } };
};
const projects = new Map<string, { project: Project; client: Client | null }>();

/** What Claude answers, one after the other. A call is written as its name and what it hands over, and nothing at all means that it declines. */
let script: ([tool: string, input: unknown] | string)[][] = [];
const asked: string[] = [];
const replying = (blocks: ([string, unknown] | string)[]): Response => {
  const calls = blocks.some((b) => typeof b !== 'string');
  const events: object[] = [
    { type: 'message_start', message: { id: 'msg', type: 'message', role: 'assistant', model: 'claude', content: [], stop_reason: null, stop_sequence: null, usage: { input_tokens: 1, output_tokens: 1 } } },
    ...blocks.flatMap((block, index): object[] => typeof block === 'string'
      ? [{ type: 'content_block_start', index, content_block: { type: 'text', text: '' } }, { type: 'content_block_delta', index, delta: { type: 'text_delta', text: block } }, { type: 'content_block_stop', index }]
      : [{ type: 'content_block_start', index, content_block: { type: 'tool_use', id: `call_${asked.length}_${index}`, name: block[0], input: {} } }, { type: 'content_block_delta', index, delta: { type: 'input_json_delta', partial_json: JSON.stringify(block[1]) } }, { type: 'content_block_stop', index }]),
    { type: 'message_delta', delta: { stop_reason: calls ? 'tool_use' : blocks.length ? 'end_turn' : 'refusal', stop_sequence: null }, usage: { output_tokens: 9 } }, { type: 'message_stop' },
  ];
  return new Response(events.map((e) => `${JSON.stringify(e)}\n`).join(''));
};
vi.stubGlobal('fetch', async (path: string, { method, body }: RequestInit) => {
  const { pathname, searchParams } = new URL(path, 'http://here');
  const [, , first, second, third] = pathname.split('/');
  const of = projects.get(searchParams.get('project') ?? '')?.client?.id ?? null;
  const known = searchParams.has('project');
  if (pathname === '/api/ai/claude') {
    asked.push(String(body));
    return replying(script.shift() ?? ['Done.']);
  }
  if (first === 'clients' && method === 'PUT') {
    const entry = [...projects.values()].find((p) => p.client?.id === second)!;
    entry.client = { ...entry.client!, ...JSON.parse(String(body)) };
    return Response.json(entry.client);
  }
  if (first === 'shelf') return Response.json(shelf.filter((item) => !known || fits(item, of)));
  if (pathname === '/api/ai/voices') return Response.json(voices.filter(([, whose]) => !known || !whose || whose === of).map(([v]) => v));
  if (first === 'projects' && method === 'GET' && !third) return Response.json({ project: projects.get(second!)!.project, rev: 1, jobs: [], client: projects.get(second!)!.client ?? undefined });
  if (third === 'assets') return Response.json({ assetId: pathname.split('/')[5]!, language: 'en', provider: 'fixture', words: `${projects.get(second!)!.project.brand.name} is what we say here`.split(' ').map((text, i) => ({ text, start: i, end: i + 0.9 })) } satisfies Transcript);
  return Response.json(first === 'spend' ? { entries: [] } : { rev: 2 });
});

const { openProject, closeProject, useProjectStore } = await import('../state/project');
const { useApp } = await import('../state/app');
const { answerLesson, send, useChat } = await import('../ai/agent/chat');
const { getProject } = await import('../state/project');
const { useShelfStore, readShelf } = await import('../shelf/store');
const { setText, useText } = await import('../editor/panels/text/store');
const { setStock, thinkOfSearches, useStock } = await import('../editor/panels/media/stockSearch');
const { useReading } = await import('../studios/ads/reading');
const { useProposals } = await import('../studios/ads/flow');
const { askForAngles } = await import('../studios/ads/writer/angles');
const { useDraft } = await import('../state/view');
const { setElements, useElements } = await import('../editor/panels/elements/store');
const { useNotes } = await import('../notes/store');
const { setMedia, useMedia } = await import('../editor/panels/media/store');
const { closeRecorder, record } = await import('../record/open');
const { choose, useChoices } = await import('../record/store');

const finished = () => vi.waitFor(() => expect(useChat.getState().busy).toBe(false), { timeout: 4000, interval: 3 });
/** Everything the copilot can find out about what is saved, and about voices. */
const LOOKS_AROUND: [string, unknown][] = [['get_shelf', {}], ['use_from_shelf', { name: 'something else' }], ['use_from_shelf', { name: 'kit', kind: 'brand' }], ['get_voices', {}], ['get_studio', {}]];

beforeEach(async () => {
  await closeProject();
  projects.clear();
  projects.set('prj_halden', { project: about('prj_halden', 'Halden'), client: halden });
  projects.set('prj_osmo', { project: about('prj_osmo', SECRET), client: osmo });
  projects.set('prj_free', { project: about('prj_free', 'Nobody'), client: null });
  useApp.setState({ toasts: [], models: [], settings: { providers: [{ id: 'anthropic', hasKey: true }], claudeModel: 'claude', defaults: {} } as never });
  asked.length = 0;
  script = [];
});

/** An afternoon of work for the client whose things must not be seen elsewhere. */
async function workForOsmo(id = 'prj_osmo'): Promise<void> {
  await openProject(id);
  script = [[...LOOKS_AROUND], [`The ${SECRET} kit is in use now.`]];
  send(`We are working for ${SECRET}`);
  await finished();
  expect(asked.join()).toContain(`${SECRET} founder`);
  setText({ words: `${SECRET}!`, about: SECRET, written: { [`${id} hook`]: [{ text: SECRET } as never] } });
  setStock({ text: SECRET, ideas: [SECRET], items: [{ id: SECRET } as never] });
  useReading.setState({ page: { title: SECRET } as never });
  useProposals.setState({ hok_1: { title: SECRET, drafts: [] } });
  useDraft.setState({ draft: { text: SECRET, send: false } });
  setElements({ line: `${SECRET} since 1904`, query: SECRET });
  setMedia({ query: SECRET, layout: 'list', dialog: { type: 'link', feeds: [{ title: SECRET } as never] } });
  useNotes.setState({ incoming: `${SECRET} wants it shorter` });
  record();
  choose({ text: `Hello from ${SECRET}` });
  closeRecorder();
}

it('knows nothing of the one client while it works for the other', async () => {
  await workForOsmo();
  // The text of the prompter is kept for the next visit.
  record();
  expect(useChoices.getState().text).toBe(`Hello from ${SECRET}`);
  closeRecorder();
  await openProject('prj_halden');
  record();
  expect(JSON.stringify([useText, useStock, useReading, useProposals, useDraft, useChat, useShelfStore, useElements, useNotes, useMedia, useChoices].map((store) => store.getState()))).not.toContain(SECRET);
  closeRecorder();
  // How somebody likes to look at files is not about a client.
  expect(useMedia.getState().layout).toBe('list');
  asked.length = 0;
  script = [[...LOOKS_AROUND], ['Done.'], ['{"searches":["steel bottle"]}'], ['{"angles":[]}']];
  send('What do we have for them?');
  await finished();
  await thinkOfSearches();
  await askForAngles({ project: getProject(), stage: 'problem', count: 1 }, { signal: new AbortController().signal, onAngle() {} });
  expect(asked.length).toBeGreaterThanOrEqual(4);
  const sent = asked.join();
  expect(sent).not.toContain(SECRET);
  // The copilot remembers it from its first message; every other request stands for itself.
  for (const request of asked) expect(request).toContain('Halden is never cheap.');
  // It is not because nothing was found: its own things are all there.
  for (const own of ['made for \\"Halden\\"', 'Halden never wants music', 'Halden kit', 'Halden end card', 'House look', 'Halden founder', 'Sarah']) expect(sent).toContain(own);
});

it('learns for the one client only', async () => {
  await openProject('prj_halden');
  script = [[['remember_for_brand', { rule: 'Always say "steel"', said: 'we always say steel' }]], ['Changed.'], ['Yes.']];
  send('No, we always say steel, not metal');
  await finished();
  const question = useChat.getState().items.find((item) => item.type === 'lesson')!;
  expect(question).toMatchObject({ rule: 'Always say "steel"', answer: 'open' });
  // Nobody has agreed yet.
  expect(useProjectStore.getState().client!.learned).toHaveLength(1);
  await answerLesson(question.id, 'Always say "steel", never "metal"');
  asked.length = 0;
  send('Anything else?');
  await finished();
  expect(asked[0]!.split('<house_rules>').at(-1)).toContain('- Halden is never cheap.\\n- Always say \\"steel\\", never \\"metal\\"\\n');

  await openProject('prj_osmo');
  asked.length = 0;
  send('What do you know?');
  await finished();
  const told = JSON.stringify((JSON.parse(asked[0]!) as { messages: unknown }).messages);
  expect(told).toContain(`${SECRET} is never cheap.`);
  expect(told).not.toMatch(/steel|Halden/);
});

it('is told again for whom the work is when Claude declined the first message', async () => {
  await openProject('prj_halden');
  script = [[], ['Done.']];
  send('Something it will not do');
  await finished();
  send('Then something else');
  await finished();
  expect(asked[1]).not.toContain('Something it will not do\"');
  for (const known of ['<client>', '<timeline>', '<house_rules>\\n']) expect(asked[1], known).toContain(known);
});

it('nor in a project for nobody in particular', async () => {
  await workForOsmo();
  await openProject('prj_free');
  asked.length = 0;
  script = [LOOKS_AROUND.filter(([name]) => name !== 'get_shelf'), ['Done.']];
  send('What do we have?');
  await finished();
  expect(asked.join()).toContain('Sarah');
  // One that was saved for no client is all that may say the name, because nobody ever said whose it is.
  expect(asked.join().replaceAll(`Old ${SECRET}`, '')).not.toContain(SECRET);
  expect((await readShelf()).map((item) => item.name)).toEqual(['House look', `Old ${SECRET}`]);
});

it('starts anew when a project is given to another client, and finds the old conversation again when it comes back', async () => {
  await workForOsmo();
  const { project } = projects.get('prj_osmo')!;
  // What the server does with a brand kit and a product is tested there.
  projects.set('prj_osmo', { client: halden, project: { ...project, name: 'Spring', brand: { ...emptyBrand(), name: 'Halden' }, assets: {}, ad: { ...project.ad, product: emptyProduct() } } });
  publish({ type: 'clients', projectId: 'prj_osmo', client: halden });
  await vi.waitFor(() => expect(useProjectStore.getState().project?.name).toBe('Spring'));
  expect(useProjectStore.getState()).toMatchObject({ client: halden, history: emptyHistory() });
  asked.length = 0;
  script = [[...LOOKS_AROUND], ['Done.']];
  send('Go on');
  await finished();
  expect(asked.join()).not.toContain(SECRET);

  projects.get('prj_osmo')!.client = osmo;
  publish({ type: 'clients', projectId: 'prj_osmo', client: osmo });
  await vi.waitFor(() => expect(JSON.stringify(useChat.getState().items)).toContain(`We are working for ${SECRET}`));
});

it('drops an answer about one that arrives when the other is open', async () => {
  await openProject('prj_osmo');
  const late = readShelf();
  await openProject('prj_halden');
  await late;
  expect(useShelfStore.getState().items ?? []).toEqual([]);
});
