/**
 * Assistants outside of the app, such as Claude Code, work here with the copilot's tools. The server passes their calls on and
 * this answers them. The person sees who is at work, can stop it, takes everything back in one step, and is the one who
 * answers when something costs money.
 */
import type { OutsideAnswer, OutsideStatus, ServerEvent } from '@cutroom/core';
import { create } from 'zustand';
import { z } from 'zod';
import { api, ApiFailure } from '../../lib/api';
import { toBase64 } from '../../lib/base64';
import { onServerEvent, tellServer } from '../../lib/events';
import { go, projectPath, type Mode } from '../../lib/router';
import { getProject, runByName, undoGroup, useProjectStore } from '../../state/project';
import type { Approve, PriceLine } from '../generate';
import { abilityNews, clientBlock, editorBlock, NOTHING_SEEN, outsideGuide, rulesNews, seenAfter, timelineNews } from './prompt';
import { inSentences, planFirst, type Answer, type Hands } from './tool';
import { call, outsideTools, titleOf } from './toolbox';

interface Question {
  title: string;
  lines: PriceLine[];
  /** What it has already spent without asking. */
  before: number;
  answer: (yes: boolean) => void;
}

interface Outside {
  /** Null until the server has told. */
  status: OutsideStatus | null;
  /** Who works here, or did last. */
  client: string;
  calls: { id: string; title: string }[];
  /** The name in the history for everything done since it last looked around. */
  group: string;
  /** From the first call until a while after the last. */
  shown: boolean;
  question: Question | null;
}

export const useOutside = create<Outside>(() => ({ status: null, client: '', calls: [], group: '', shown: false, question: null }));
const get = useOutside.getState;
const set = useOutside.setState;

// ---------------------------------------------------------------------------------------------------------------------
// Being there

const openProjectId = (): string | null => {
  const { status, project } = useProjectStore.getState();
  return status === 'ready' && project ? project.id : null;
};

function announce(withTools = false): void {
  if (get().status?.on) tellServer({ type: 'window', projectId: openProjectId(), ...(withTools ? { tools: [LOOK_AROUND, ...outsideTools()] } : {}) });
}

function learn(status: OutsideStatus): void {
  const before = get().status;
  set({ status });
  if (status.on && !before?.on) announce(true);
}

export async function allowOutside(on: boolean): Promise<void> {
  learn(await api.allowOutside(on));
}

onServerEvent((event) => {
  // Connected, perhaps to a server that was started again and has not heard of this window.
  if (event.type === 'hello') {
    set({ status: null });
    api.outside().then(learn, () => {});
  } else if (event.type === 'outside') learn(event.status);
  else if (event.type === 'outside-call') void answer(event);
  else if (event.type === 'outside-stop') running.get(event.callId)?.abort(new DOMException('Stopped', 'AbortError'));
});
let told: string | null = null;
useProjectStore.subscribe(() => {
  const id = openProjectId();
  if (id === told) return;
  told = id;
  seen = NOTHING_SEEN;
  announce();
});
window.addEventListener('focus', () => announce());

// ---------------------------------------------------------------------------------------------------------------------
// Working

/** Without a look around in between, a new request is told from the last one by the time that has passed. */
const PAUSE_MS = 180_000;
/** How long the sign stays after the last call. */
const LINGER_MS = 12_000;
/** After Stop, calls are refused until there were none for this long: by then it has understood and asked the person. */
const QUIET_MS = 10_000;

const running = new Map<string, AbortController>();
let seen = NOTHING_SEEN;
let lastAt = 0;
/** Small things it made without asking count together until it rests, or the person says yes to a price. */
let tab = { usd: 0 };
let refusedAt = 0;
let linger: ReturnType<typeof setTimeout> | undefined;

function isRefused(): boolean {
  if (!refusedAt) return false;
  const quiet = Date.now() - refusedAt > QUIET_MS;
  refusedAt = quiet ? 0 : Date.now();
  return !quiet;
}

/** The person has had enough. */
export function stopOutside(): void {
  refusedAt = Date.now();
  for (const stop of running.values()) stop.abort(new DOMException('Stopped', 'AbortError'));
}

export const undoOutside = (): boolean => undoGroup(get().group);
export const hideOutside = (): void => set({ shown: false });

/** Prices wait in line: the person answers them one by one. */
let questions: Promise<unknown> = Promise.resolve();
function askPerson(callId: string, title: string, lines: PriceLine[], before: number, signal: AbortSignal): Promise<boolean> {
  const turn = questions.then(() => new Promise<boolean>((resolve) => {
    if (signal.aborted) return resolve(false);
    const answer = (yes: boolean) => {
      signal.removeEventListener('abort', no);
      set({ question: null });
      tellServer({ type: 'waiting', callId, what: null });
      resolve(yes);
    };
    const no = () => answer(false);
    signal.addEventListener('abort', no, { once: true });
    set({ question: { title, lines, before, answer }, shown: true });
    tellServer({ type: 'waiting', callId, what: `the Cutroom window asks whether "${title}" may be made, with its price` });
  }));
  questions = turn;
  return turn;
}

const lookingAround = z.object({ guide: z.boolean().optional() }).strict();
const LOOK_AROUND = {
  name: 'get_editor', title: 'Look at the project', reads: true,
  description: 'Says how things are now: the open project and sequence with its whole timeline, the playhead, what the person has selected, the library, and what can be made. Call it first for every new request. With guide: true it also explains how to work here, which you need once per conversation before the first change.',
  input_schema: { type: 'object', properties: { guide: { type: 'boolean', description: 'Also explain the units, the order of work and the craft.' } }, additionalProperties: false },
};

function lookAround(input: unknown): string {
  const { guide } = lookingAround.parse(input ?? {});
  set({ group: `out${Date.now()}` });
  const { seen: now, text: timeline } = timelineNews(NOTHING_SEEN);
  seen = now;
  return [guide ? outsideGuide(getProject().kind) : '', clientBlock(), rulesNews('').text, editorBlock({ timeline, abilities: abilityNews('').text, stopped: false, planFirst: false })].filter(Boolean).join('\n\n');
}

const opening = z.object({ projectId: z.string(), screen: z.enum(['edit', 'ads', 'clips']) });
function openHere(input: unknown): Promise<string> {
  const { projectId, screen } = opening.parse(input);
  go(projectPath(projectId, screen satisfies Mode));
  return new Promise((resolve, reject) => {
    const check = () => {
      const { status, error } = useProjectStore.getState();
      if (openProjectId() === projectId) finish(() => resolve('The project is open. Go on with get_editor.'));
      else if (status === 'error') finish(() => reject(error ?? new Error('The project could not be opened.')));
    };
    const finish = (end: () => void) => {
      unsubscribe();
      end();
    };
    const unsubscribe = useProjectStore.subscribe(check);
    // The page changes first; until then the store still speaks of the project before.
    setTimeout(check);
  });
}

async function perform(callId: string, client: string, name: string, input: unknown, signal: AbortSignal): Promise<Answer> {
  if (name === 'open_project') return { text: await openHere(input) };
  if (!openProjectId()) throw new ApiFailure('not_found', 'No project is open.', 'Call list_projects, then open_project or create_project.', 404);
  if (name === LOOK_AROUND.name) return { text: lookAround(input) };
  const rested = Date.now() - lastAt > PAUSE_MS;
  if (!get().group || rested) set({ group: `out${Date.now()}` });
  if (rested) tab = { usd: 0 };
  const { group } = get();
  const how = { actor: 'ai' as const, by: client, group, groupTitle: `${client}: ${titleOf(name, input).replace(/^./, (c) => c.toLowerCase())}`, strict: true };
  const hands: Hands = {
    signal, how,
    edit: (command, data, on) => runByName(command, data, { ...how, ...(on ? { on } : {}) }),
    approve: Object.assign<Approve, Pick<Approve, 'tab'>>((title, lines, before = 0) => askPerson(callId, title.replace(/^./, (c) => c.toUpperCase()), lines, before, signal), { tab }),
    propose: () => Promise.reject(planFirst()),
    outside: { client, waitsFor: (what) => tellServer({ type: 'waiting', callId, what }) },
    held: () => false,
    startOver: () => undoGroup(group),
  };
  const result = await call(name, input, hands);
  seen = seenAfter(seen, name, input);
  if (!seen.all.size) return result;
  // An edit may have moved other clips. It is told what is different, so that it does not have to ask.
  const news = timelineNews(seen);
  seen = news.seen;
  return news.text ? { ...result, text: `${result.text}\n\n${news.text}` } : result;
}

async function answer({ callId, client, name, input }: Extract<ServerEvent, { type: 'outside-call' }>): Promise<void> {
  const stop = new AbortController();
  running.set(callId, stop);
  clearTimeout(linger);
  set((s) => ({ client, shown: true, calls: [...s.calls, { id: callId, title: name === LOOK_AROUND.name ? LOOK_AROUND.title : name === 'open_project' ? 'Opening a project' : titleOf(name, input) }] }));
  let reply: OutsideAnswer;
  try {
    if (isRefused()) stop.abort(new DOMException('Stopped', 'AbortError'));
    stop.signal.throwIfAborted();
    const { text, pictures = [] } = await perform(callId, client, name, input, stop.signal);
    reply = { text, ...(pictures.length ? { pictures: await Promise.all(pictures.map(async (p) => ({ type: p.type, data: await toBase64(p) }))) } : {}) };
  } catch (error) {
    reply = { failed: true, text: stop.signal.aborted ? 'The person pressed Stop in Cutroom. Do nothing more there, and ask them what they want instead.' : inSentences(error as Partial<ApiFailure>) };
  }
  tellServer({ type: 'answer', callId, answer: reply });
  running.delete(callId);
  lastAt = Date.now();
  set((s) => ({ calls: s.calls.filter((c) => c.id !== callId) }));
  if (!running.size) linger = setTimeout(hideOutside, LINGER_MS);
}
